// Browser client for /api/assistant. Sends only the publications the user selected (metadata, abstract, own notes).
import { ServiceError } from './errors.js';

export const TASK_GROUPS = [
  ['Understand a publication', [['explain_abstract', 'Explain the abstract simply'], ['summarize', 'Summarize'], ['objectives', 'Research objectives'], ['methodology', 'Explain the methodology'], ['findings', 'Reported findings'], ['limitations', 'Stated limitations'], ['terminology', 'Explain technical terms']]],
  ['Literature review', [['compare', 'Compare selected'], ['compare_methods', 'Compare methodologies'], ['themes', 'Organise by theme'], ['trends', 'Trends across sources']]],
  ['Research planning', [['research_questions', 'Possible research questions'], ['keywords', 'Search keywords'], ['related_topics', 'Related topics'], ['outline', 'Literature review outline']]],
  ['Writing support', [['synthesis', 'Draft synthesis paragraph'], ['check_claims', 'Check a draft against sources']]],
];

/** Build the payload from library papers. Notes include the user's own extraction fields and notes, never other data. */
export function toSource(p) {
  const ex = Object.entries(p.workspace?.extraction || {}).filter(([, v]) => v && v.trim()).map(([k, v]) => `${k}: ${v.trim()}`).join('\n');
  const notes = [p.notes?.trim(), ex].filter(Boolean).join('\n');
  return { id: p.id, title: p.title, authors: p.authors || [], year: p.year ?? null, journal: p.journal || '', doi: p.doi || '', abstract: p.demo ? '' : p.abstract || '', notes };
}

export async function askAssistant({ task, question, draft, papers, token, fetchImpl = globalThis.fetch, signal }) {
  let res;
  try { res = await fetchImpl('/api/assistant', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ task, question, draft, sources: papers.map(toSource) }) }); }
  catch (e) { if (signal?.aborted) throw new ServiceError('Request cancelled.', { code: 'cancelled' }); throw new ServiceError('Could not reach the assistant. Check your connection.', { code: 'network', cause: e }); }
  let data = null; try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const code = data?.code || 'http'; const msg = data?.message || (res.status === 404 ? 'The assistant endpoint was not found. It needs the serverless function (see the README).' : `The assistant returned an error (${res.status}).`);
    throw new ServiceError(msg, { code: code === 'unauthorized' ? 'unauthorized' : code, status: res.status });
  }
  if (!data || typeof data.answer !== 'string') throw new ServiceError('The assistant returned an unexpected response.', { code: 'bad_response' });
  return data;
}
