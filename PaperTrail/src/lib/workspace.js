// Reading workspace: structured extraction template, highlights / quotes / notes with page references, progress.
// Everything here is the USER'S OWN content; nothing is generated or inferred.
import { newId } from './papers.js';

export const EXTRACTION_SECTIONS = [
  { id: 'overview', label: 'Research overview', fields: [['problem', 'Research problem'], ['objectives', 'Objectives'], ['questions', 'Research questions'], ['framework', 'Theoretical framework']] },
  { id: 'method', label: 'Methodology', fields: [['design', 'Research design'], ['participants', 'Participants'], ['sampling', 'Sampling technique'], ['instruments', 'Instruments'], ['analysis', 'Data analysis']] },
  { id: 'results', label: 'Results', fields: [['findings', 'Major findings'], ['observations', 'Important observations']] },
  { id: 'evaluation', label: 'Research evaluation', fields: [['strengths', 'Strengths'], ['limitations', 'Limitations'], ['recommendations', 'Recommendations'], ['opportunities', 'Potential research opportunities']] },
];
export const EXTRACTION_KEYS = EXTRACTION_SECTIONS.flatMap((s) => s.fields.map(([k]) => k));
export const ENTRY_TYPES = { highlight: 'Highlight', quote: 'Key quotation', finding: 'Important finding', question: 'Research question', method: 'Methodology note', limitation: 'Limitation', note: 'Note' };
const MAX = { field: 4000, entry: 3000, comment: 1500, page: 20, entries: 300 };
// eslint-disable-next-line no-control-regex
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, n);

export const clampProgress = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0; };

export function setExtraction(ws, key, value) {
  if (!EXTRACTION_KEYS.includes(key)) return ws;
  return { ...ws, extraction: { ...ws.extraction, [key]: clean(value, MAX.field) } };
}
/** Validate and add an entry. Returns {ok, error, workspace}. Quotations require text; page is free text (e.g. "12" or "12-13"). */
export function addEntry(ws, { type = 'note', text, page = '', comment = '' }, { id = newId(), now = new Date() } = {}) {
  const t = clean(text, MAX.entry).trim();
  if (!t) return { ok: false, error: 'Write the text first.', workspace: ws };
  if (!ENTRY_TYPES[type]) return { ok: false, error: 'Unknown entry type.', workspace: ws };
  if (ws.entries.length >= MAX.entries) return { ok: false, error: `A paper can hold up to ${MAX.entries} entries.`, workspace: ws };
  const pg = clean(page, MAX.page).trim();
  if (pg && !/^[A-Za-z0-9ivxlcdm.\-–, ]+$/i.test(pg)) return { ok: false, error: 'Page numbers may contain digits, letters, dashes and commas only.', workspace: ws };
  return { ok: true, workspace: { ...ws, entries: [{ id, type, text: t, page: pg, comment: clean(comment, MAX.comment).trim(), at: now.toISOString() }, ...ws.entries] } };
}
export const removeEntry = (ws, id) => ({ ...ws, entries: ws.entries.filter((e) => e.id !== id) });
export const extractionProgress = (ws) => { const filled = EXTRACTION_KEYS.filter((k) => (ws.extraction[k] || '').trim()).length; return { filled, total: EXTRACTION_KEYS.length }; };

/** Markdown export of a paper's workspace, including the publication block. */
export function workspaceToMarkdown(p) {
  const ws = p.workspace; const L = [];
  L.push(`# ${p.title}`, '', `- **Authors:** ${(p.authors || []).join('; ') || 'Not available'}`, `- **Year:** ${p.year ?? 'Not available'}`, `- **DOI:** ${p.doi || 'Not available'}`, `- **Reading status:** ${p.status}  ·  **Progress:** ${ws.progress}%`, '');
  for (const s of EXTRACTION_SECTIONS) {
    L.push(`## ${s.label}`, '');
    for (const [k, label] of s.fields) L.push(`**${label}**`, '', (ws.extraction[k] || '').trim() || '_Not filled in_', '');
  }
  if (p.notes?.trim()) L.push('## Notes', '', p.notes.trim(), '');
  if (ws.entries.length) { L.push('## Highlights, quotations and annotations', ''); for (const e of [...ws.entries].reverse()) L.push(`- **${ENTRY_TYPES[e.type]}**${e.page ? ` (p. ${e.page})` : ''}: ${e.text}${e.comment ? `  \n  _My comment:_ ${e.comment}` : ''}`); L.push(''); }
  L.push('---', 'Written by the reader. Content above is the reader\'s own notes and extraction, not verified source data.');
  return L.join('\n');
}
