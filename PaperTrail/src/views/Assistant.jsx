import React, { useMemo, useRef, useState } from 'react';
import { Sparkles, Copy, StickyNote, Download, Square, AlertTriangle, Info } from 'lucide-react';
import { ErrorNotice, Spinner } from '../components/ui.jsx';
import Markdown from '../components/Markdown.jsx';
import { TASK_GROUPS, askAssistant } from '../lib/assistant.js';
import { userMessage } from '../lib/errors.js';
import { authorLine } from '../lib/papers.js';
import { toPdf, downloadBytes, MIME } from '../lib/exporters.js';

const LEVEL = { abstract: 'Abstract', 'abstract and reader notes': 'Abstract + your notes', 'reader notes': 'Your notes only', 'metadata only': 'Metadata only' };
const levelOf = (p) => { const hasNotes = !!(p.notes?.trim() || Object.values(p.workspace?.extraction || {}).some((v) => v?.trim())); const abs = !p.demo && (p.abstract || '').length >= 80; return hasNotes ? (abs ? 'abstract and reader notes' : 'reader notes') : abs ? 'abstract' : 'metadata only'; };
const LABEL = Object.fromEntries(TASK_GROUPS.flatMap(([, ts]) => ts));

export default function Assistant({ papers, auth, session, onOpen, onAppendNote, notify, initialIds }) {
  const [sel, setSel] = useState(() => new Set(initialIds || [])); const [filter, setFilter] = useState(''); const [question, setQuestion] = useState(''); const [draft, setDraft] = useState('');
  const [state, setState] = useState({ loading: false, error: '', code: '', result: null, task: null }); const ctrl = useRef(null); const resultRef = useRef(null);
  const real = useMemo(() => papers.filter((p) => !p.demo), [papers]);
  const shown = real.filter((p) => !filter || `${p.title} ${authorLine(p)}`.toLowerCase().includes(filter.toLowerCase()));
  const chosen = real.filter((p) => sel.has(p.id));
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  async function run(task) {
    if (!chosen.length) return setState((s) => ({ ...s, error: 'Select at least one publication first.', code: 'bad_input' }));
    ctrl.current?.abort(); const c = new AbortController(); ctrl.current = c; setState({ loading: true, error: '', code: '', result: null, task });
    try {
      const token = session ? await auth.token() : undefined;
      const result = await askAssistant({ task, question, draft, papers: chosen, token, signal: c.signal });
      setState({ loading: false, error: '', code: '', result: { ...result, task }, task }); setTimeout(() => resultRef.current?.focus(), 50);
    } catch (e) { if (e.code === 'cancelled') return setState((s) => ({ ...s, loading: false })); setState({ loading: false, error: userMessage(e), code: e.code, result: null, task }); }
  }
  const r = state.result; const titles = r ? Object.fromEntries(r.sources.map((s) => [s.id, s.title])) : {};
  const byClient = r ? Object.fromEntries(r.sources.map((s) => [s.id, papers.find((p) => p.id === s.clientId)])) : {};
  const saveNote = (paperId) => { const header = `AI-assisted note (${LABEL[r.task] || r.task}, unverified), ${new Date().toISOString().slice(0, 10)}`; onAppendNote(paperId, `${header}\n${r.answer}`); };
  const pdf = () => downloadBytes('assistant-answer.pdf', toPdf({ title: LABEL[r.task] || 'Assistant answer', subtitle: 'AI-generated. Not verified research findings.', blocks: [{ type: 'note', text: `Sources used: ${r.sources.map((s) => `${s.id} ${s.title} (${LEVEL[s.level]})`).join('; ')}` }, ...(r.warnings.length ? [{ type: 'bullets', items: r.warnings }] : []), ...r.answer.split(/\n{2,}/).map((t) => ({ type: 'p', text: t.replace(/[#*`]/g, '') }))] }), MIME.pdf);

  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow"><span className="rule" />Research assistant</p><h1>Work with your sources</h1><p className="lede">Ask questions about the publications you choose. Answers cite the sources they use, label the assistant's own suggestions, and are checked against the text it was given.</p></header>
      <aside className="notice info" role="note"><Info size={18} aria-hidden="true" /><p><b>What the assistant can and cannot see.</b> Only the title, authors, abstract and your own notes for the publications you tick. It does not read full papers. Its output is AI-generated: verify it against the originals before using it in your work.</p></aside>
      <div className="assistant-layout">
        <section className="assistant-sources" aria-label="Choose publications">
          <h2>1. Choose publications <span className="muted small">({chosen.length} selected, up to 12)</span></h2>
          <label className="searchbox"><span className="sr-only">Filter publications</span><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter your library" /></label>
          {real.length === 0 ? <p className="muted small">Your library has no real publications yet. Add some from Discover. Sample records are not sent to the assistant.</p> : (
            <ul className="source-pick">{shown.map((p) => { const lv = levelOf(p); return (
              <li key={p.id}><label className="check"><input type="checkbox" checked={sel.has(p.id)} disabled={!sel.has(p.id) && sel.size >= 12} onChange={() => toggle(p.id)} /><span><b>{p.title}</b><small>{authorLine(p)} · {p.year ?? 'n.d.'}</small></span></label><span className={`ev-badge ev-${lv.replace(/ /g, '-')}`} title="What the assistant will be able to read">{LEVEL[lv]}</span></li>); })}</ul>)}
          {chosen.some((p) => levelOf(p) === 'metadata only') && <p className="notice warn small" role="status"><AlertTriangle size={14} aria-hidden="true" /> Some selected papers have no abstract. The assistant will say it cannot read them rather than guess.</p>}
        </section>
        <section className="assistant-main" aria-label="Ask">
          <h2>2. Choose a task</h2>
          {TASK_GROUPS.map(([group, tasks]) => <div key={group} className="task-group"><h3>{group}</h3><div className="chip-filter tight">{tasks.map(([id, label]) => <button type="button" key={id} disabled={state.loading} className={state.task === id && (state.loading || r) ? 'on' : ''} onClick={() => run(id)}>{label}</button>)}</div></div>)}
          <h2>Or ask your own question</h2>
          <label className="field">Question<textarea rows="2" maxLength={2000} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. Which of these papers used interviews, and what did they find?" /></label>
          <button type="button" className="btn btn-primary" disabled={state.loading || !question.trim()} onClick={() => run('ask')}><Sparkles size={15} />Ask</button>
          <label className="field">Draft text <span className="hint">for “Check a draft against sources”, up to 6,000 characters</span><textarea rows="4" maxLength={6000} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Paste a paragraph from your own writing" /></label>
          {state.loading && <p className="small" role="status"><Spinner label="Working" /> Working on “{LABEL[state.task] || 'your question'}”… <button type="button" className="link-btn" onClick={() => ctrl.current?.abort()}><Square size={12} />Cancel</button></p>}
          {state.error && (state.code === 'not_configured' ? <div className="notice info" role="status"><Info size={18} aria-hidden="true" /><p>{state.error} Everything else in PaperTrail works without it.</p></div> : <ErrorNotice onRetry={state.task ? () => run(state.task) : undefined}>{state.error}</ErrorNotice>)}
          {r && (
            <article className="ai-result" ref={resultRef} tabIndex={-1} aria-label="Assistant answer">
              <header><span className="ai-badge"><Sparkles size={13} aria-hidden="true" />AI-generated · not verified</span><h3>{LABEL[r.task] || 'Answer'}</h3></header>
              {r.warnings.length > 0 && <ul className="ai-warnings" role="alert">{r.warnings.map((w, i) => <li key={i}><AlertTriangle size={14} aria-hidden="true" />{w}</li>)}</ul>}
              <Markdown text={r.answer} titles={titles} unverified={r.unverifiedQuotes} onCite={(id) => { const p = byClient[id]; if (p) onOpen(p); }} />
              <footer>
                <p className="small"><b>Sources used.</b> {r.sources.map((s) => <span key={s.id} className={`src-used ${r.cited.includes(s.id) ? 'cited' : ''}`} title={s.title}>{s.id}: {s.title.slice(0, 48)}{s.title.length > 48 ? '…' : ''} <em>({LEVEL[s.level]}{r.cited.includes(s.id) ? '' : ', not cited'})</em></span>)}</p>
                <div className="modal-actions"><button type="button" className="btn btn-ghost btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(r.answer); notify('Answer copied'); } catch { notify('Could not copy', null, 'error'); } }}><Copy size={14} />Copy</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={pdf}><Download size={14} />PDF</button>
                  {chosen.length > 0 && <label className="select compact"><span><StickyNote size={14} aria-hidden="true" /> Save as note on</span><select value="" onChange={(e) => { if (e.target.value) { saveNote(e.target.value); notify('Saved as an AI-labelled note'); } }}><option value="">Choose paper…</option>{chosen.map((p) => <option key={p.id} value={p.id}>{p.title.slice(0, 50)}</option>)}</select></label>}</div>
                <p className="muted small">Interpretations are labelled “AI interpretation” or “Suggestion”. Quotations that could not be found in the supplied text are highlighted. Model: {r.model}.</p>
              </footer>
            </article>
          )}
        </section>
      </div>
    </div>
  );
}
