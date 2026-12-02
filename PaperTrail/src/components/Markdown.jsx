import React from 'react';

// Minimal, SAFE markdown renderer for assistant output: builds React elements (no raw HTML is ever injected).
// Supports headings, bullet/numbered lists, tables, bold/italic/code, [S#] citation chips and flags unverified quotations.
const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|\[S\d+(?:\s*,\s*S\d+)*\]|“[^”\n]{20,500}”|"[^"\n]{20,500}")/g;
function inline(text, ctx, keyBase) {
  return String(text).split(INLINE).filter((s) => s !== '').map((tok, i) => {
    const key = `${keyBase}-${i}`;
    if (/^\*\*[^*]+\*\*$/.test(tok)) return <strong key={key}>{tok.slice(2, -2)}</strong>;
    if (/^`[^`]+`$/.test(tok)) return <code key={key}>{tok.slice(1, -1)}</code>;
    if (/^\*[^*\s][^*]*\*$/.test(tok)) return <em key={key}>{tok.slice(1, -1)}</em>;
    if (/^\[S\d+/.test(tok)) return <span key={key} className="cite-group">{(tok.match(/S\d+/g) || []).map((id) => <button type="button" key={id} className="cite-chip" title={ctx.titles?.[id] || id} onClick={() => ctx.onCite?.(id)}>{id}</button>)}</span>;
    if (/^[“"]/.test(tok)) { const inner = tok.slice(1, -1).trim(); const bad = ctx.unverified?.some((q) => q.trim() === inner); return bad ? <mark key={key} className="unverified" title="This quotation could not be found in the supplied text. Treat as unverified.">{tok}</mark> : <q key={key} className="quote">{inner}</q>; }
    return tok;
  });
}
export default function Markdown({ text, onCite, titles, unverified }) {
  const ctx = { onCite, titles, unverified }; const lines = String(text || '').split('\n'); const out = []; let i = 0, k = 0;
  while (i < lines.length) {
    const ln = lines[i];
    if (!ln.trim()) { i++; continue; }
    const h = /^(#{1,4})\s+(.*)$/.exec(ln); if (h) { const L = Math.min(h[1].length + 2, 6); out.push(React.createElement(`h${L}`, { key: k++ }, inline(h[2], ctx, k))); i++; continue; }
    if (/^\s*---+\s*$/.test(ln)) { out.push(<hr key={k++} />); i++; continue; }
    if (/^\s*\|/.test(ln)) {
      const rows = []; while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(lines[i]); i++; }
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()); const body = rows.filter((r) => !/^\s*\|?[\s:|-]+\|?\s*$/.test(r) || !/-{2,}/.test(r)); const head = cells(body[0]); const rest = body.slice(1).map(cells);
      out.push(<div className="md-table" key={k++}><table><thead><tr>{head.map((c, j) => <th key={j}>{inline(c, ctx, `h${j}`)}</th>)}</tr></thead><tbody>{rest.map((r, a) => <tr key={a}>{r.map((c, j) => <td key={j}>{inline(c, ctx, `c${a}${j}`)}</td>)}</tr>)}</tbody></table></div>); continue;
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(ln)) {
      const ordered = /^\s*\d+[.)]/.test(ln); const items = []; while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, '')); i++; }
      const El = ordered ? 'ol' : 'ul'; out.push(<El key={k++}>{items.map((t, j) => <li key={j}>{inline(t, ctx, `l${j}`)}</li>)}</El>); continue;
    }
    const para = []; while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*\||\s*([-*•]|\d+[.)])\s+|\s*---+\s*$)/.test(lines[i])) { para.push(lines[i]); i++; }
    out.push(<p key={k++}>{inline(para.join(' '), ctx, `p${k}`)}</p>);
  }
  return <div className="md">{out}</div>;
}
