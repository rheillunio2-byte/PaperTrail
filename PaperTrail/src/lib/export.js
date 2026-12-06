// Exports (BibTeX, CSV), BibTeX import, and citation formatting (APA 7, MLA 9, Chicago author-date).
// Formatters never invent data: missing fields are reported via `missing` and rendered with an explicit marker.
import { isValidDoi, normalizeDoi } from './doi.js';
import { splitList } from './papers.js';
import { splitName, authorPartsOf } from './names.js';

const stripAccents = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

// ---------- author handling ----------
/** Kept for callers and tests: {given, family}. Prefer authorPartsOf(paper) when a paper is available. */
export function parseAuthor(name) { const { given, family } = splitName(name); return { given, family }; }
const initials = (given) => given.split(/[\s-]+/).filter(Boolean).map((g) => `${g[0].toUpperCase()}.`).join(' ');

// ---------- BibTeX ----------
const MONTH_WORDS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_TOKENS = new Map([...MONTH_WORDS.flatMap((w, i) => [[w, i + 1], [w.slice(0, 3), i + 1]]), ['sept', 9]]);
/** BibTeX month: macro (mar), full name (March) or number (3) → 1..12, else null. Only exact names/abbreviations are accepted. */
export function parseBibMonth(v) { const s = String(v ?? '').trim().toLowerCase().replace(/[{}.]/g, ''); if (/^\d{1,2}$/.test(s)) { const n = Number(s); return n >= 1 && n <= 12 ? n : null; } return MONTH_TOKENS.get(s) ?? null; }
const BIB_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const bibEscape = (s) => String(s ?? '').replace(/([&%$#_{}])/g, '\\$1').replace(/\n+/g, ' ');
export function bibKey(p, used = new Set()) {
  const fam = stripAccents(parseAuthor(p.authors?.[0]).family || 'anon').replace(/[^A-Za-z0-9]/g, '').toLowerCase() || 'anon';
  const word = stripAccents((p.title || '').split(/\s+/).find((w) => w.length > 3 && !/^(the|that|with|from|when|what)$/i.test(w)) || 'untitled').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
  let key = `${fam}${p.year || 'nd'}${word}`, i = 2; const base = key; while (used.has(key)) key = `${base}${String.fromCharCode(95 + i++)}`; used.add(key); return key;
}
export function toBibtex(papers) {
  const used = new Set();
  return papers.map((p) => {
    const f = [['title', `{${bibEscape(p.title)}}`], p.authors?.length ? ['author', `{${authorPartsOf(p).map((a) => (a.literal ? `{${bibEscape(a.family)}}` : a.given ? `${bibEscape(a.family)}${a.suffix ? `, ${a.suffix}` : ''}, ${bibEscape(a.given)}` : bibEscape(a.family))).join(' and ')}}`] : null,
      p.year ? ['year', `{${p.year}}`] : null, /^\d{4}-\d{2}/.test(p.publicationDate || '') && p.publicationDate.startsWith(String(p.year)) ? ['month', BIB_MONTHS[Number(p.publicationDate.slice(5, 7)) - 1]] : null, p.journal ? ['journal', `{${bibEscape(p.journal)}}`] : null, p.volume ? ['volume', `{${bibEscape(p.volume)}}`] : null, p.issue ? ['number', `{${bibEscape(p.issue)}}`] : null, p.pages ? ['pages', `{${bibEscape(p.pages.replace('–', '--'))}}`] : null, p.publisher ? ['publisher', `{${bibEscape(p.publisher)}}`] : null,
      p.doi ? ['doi', `{${p.doi}}`] : null, p.url ? ['url', `{${p.url}}`] : null, p.keywords?.length ? ['keywords', `{${bibEscape(p.keywords.join(', '))}}`] : null, p.abstract ? ['abstract', `{${bibEscape(p.abstract)}}`] : null].filter(Boolean);
    return `@${p.journal ? 'article' : 'misc'}{${bibKey(p, used)},\n${f.map(([k, v]) => `  ${k} = ${v}`).join(',\n')}\n}`;
  }).join('\n\n') + (papers.length ? '\n' : '');
}

/** Parse the common BibTeX subset: brace- or quote-delimited fields, nested braces, `and`-separated authors. Returns {entries, skipped}. */
export function parseBibtex(text) {
  const entries = []; let skipped = 0; const src = String(text || '');
  const re = /@(\w+)\s*[{(]\s*([^,\s]*)\s*,/g; let m;
  while ((m = re.exec(src))) {
    const type = m[1].toLowerCase(); if (['comment', 'string', 'preamble'].includes(type)) continue;
    let i = re.lastIndex; const fields = {};
    while (i < src.length) {
      while (/[\s,]/.test(src[i] || '')) i++;
      if (src[i] === '}' || src[i] === ')' || i >= src.length) break;
      const nm = /^([A-Za-z][\w-]*)\s*=\s*/.exec(src.slice(i)); if (!nm) { skipped++; break; }
      i += nm[0].length; let val = '';
      if (src[i] === '{') { let d = 0, j = i; for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (!d) break; } } val = src.slice(i + 1, j); i = j + 1; }
      else if (src[i] === '"') { let j = i + 1; while (j < src.length && !(src[j] === '"' && src[j - 1] !== '\\')) j++; val = src.slice(i + 1, j); i = j + 1; }
      else { const mm = /^[^,}\n]+/.exec(src.slice(i)); val = mm ? mm[0].trim() : ''; i += mm ? mm[0].length : 0; }
      fields[nm[1].toLowerCase()] = val.replace(/\\([&%$#_{}])/g, '$1').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
    }
    re.lastIndex = Math.max(i, re.lastIndex);
    if (!fields.title) { skipped++; continue; }
    const authors = fields.author ? fields.author.split(/\s+and\s+/i).map((a) => { const { given, family } = parseAuthor(a); return [given, family].filter(Boolean).join(' '); }).filter(Boolean) : [];
    const yr = parseInt(fields.year, 10);
    const mo = parseBibMonth(fields.month);
    entries.push({ publicationDate: Number.isInteger(yr) && mo ? `${yr}-${String(mo).padStart(2, '0')}` : '', title: fields.title, authors, year: Number.isInteger(yr) ? yr : '', journal: fields.journal || fields.booktitle || '', volume: fields.volume || '', issue: fields.number || '', pages: (fields.pages || '').replace(/--+/g, '–'), publisher: fields.publisher || '', doi: fields.doi && isValidDoi(fields.doi) ? normalizeDoi(fields.doi) : '', url: fields.url || '', keywords: splitList(fields.keywords || ''), abstract: fields.abstract || '' });
  }
  return { entries, skipped };
}

// ---------- CSV ----------
export const CSV_COLUMNS = ['title', 'authors', 'year', 'publication_date', 'journal', 'volume', 'issue', 'pages', 'publisher', 'doi', 'open_access', 'topic', 'keywords', 'tags', 'status', 'citations', 'citation_source', 'citations_retrieved', 'metadata_source', 'url', 'notes'];
const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; /* neutralise spreadsheet formula injection */ return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function toCsv(papers) {
  const rows = papers.map((p) => [p.title, (p.authors || []).join('; '), p.year ?? '', p.publicationDate || '', p.journal, p.volume || '', p.issue || '', p.pages || '', p.publisher, p.doi, p.openAccess ? (p.openAccess.isOa ? `open (${p.openAccess.status || 'status unknown'})` : 'closed') : '', p.topic, (p.keywords || []).join('; '), (p.tags || []).join('; '), p.status, p.citationInfo ? p.citations : '', p.citationInfo?.source || '', p.citationInfo?.retrievedAt || '', p.source?.provider || p.origin, p.url, p.notes]);
  return `${[CSV_COLUMNS, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

// ---------- citation styles ----------
const MISSING = '[missing]';
function parts(p) {
  const missing = []; const need = (ok, label) => { if (!ok) missing.push(label); };
  need(p.authors?.length, 'authors'); need(p.year, 'year'); need(p.journal, 'journal / source');
  return { missing, authors: authorPartsOf(p) };
}
const ensureDot = (s) => (/[.?!]$/.test(s) ? s : `${s}.`);
const doiTail = (p) => (p.doi ? ` https://doi.org/${normalizeDoi(p.doi)}` : '');

const vi = (p, tpl) => { const v = (p.volume || '').trim(), i = (p.issue || '').trim(); if (!v && !i) return ''; return tpl(v, i); };
const pg = (p) => (p.pages || '').trim();
export function formatApa(p) {
  const { missing, authors } = parts(p);
  const names = authors.map((a) => (a.given ? `${a.family}, ${initials(a.given)}` : a.family) + (a.suffix ? `, ${a.suffix}` : ''));
  const list = names.length === 0 ? '' : names.length === 1 ? names[0] : names.length <= 20 ? `${names.slice(0, -1).join(', ')}, & ${names[names.length - 1]}` : `${names.slice(0, 19).join(', ')}, … ${names[names.length - 1]}`;
  const src = [p.journal || null, vi(p, (v, i) => `${v}${i ? `(${i})` : ''}`) || null, pg(p) || null].filter(Boolean);
  const srcText = src.length ? `${src.join(', ')}.` : `${MISSING}.`;
  const text = `${list ? ensureDot(list) : MISSING} (${p.year || 'n.d.'}). ${ensureDot(p.title)} ${p.journal ? srcText : MISSING + '.'}${doiTail(p)}`.replace(/\s+\./g, '.').trim();
  return { text, missing };
}
export function formatMla(p) {
  const { missing, authors } = parts(p); let a = '';
  if (authors.length === 1) a = (authors[0].given ? `${authors[0].family}, ${authors[0].given}` : authors[0].family) + (authors[0].suffix ? `, ${authors[0].suffix}` : '');
  else if (authors.length === 2) a = `${[authors[0].family, authors[0].given].filter(Boolean).join(', ')}${authors[0].suffix ? `, ${authors[0].suffix}` : ''}, and ${[authors[1].given, authors[1].family].filter(Boolean).join(' ')}`;
  else if (authors.length > 2) a = `${[authors[0].family, authors[0].given].filter(Boolean).join(', ')}, et al`;
  const bits = [p.journal || null, p.volume ? `vol. ${p.volume}` : null, p.issue ? `no. ${p.issue}` : null, p.year ? `${p.year}` : 'n.d.', pg(p) ? `pp. ${pg(p)}` : null, p.doi ? `https://doi.org/${normalizeDoi(p.doi)}` : null].filter(Boolean);
  return { text: `${a ? ensureDot(a) : MISSING + '.'} “${ensureDot(p.title)}” ${bits.join(', ')}.`.replace(/\.\./g, '.'), missing };
}
export function formatChicago(p) {
  const { missing, authors } = parts(p); const n = authors.map((a, i) => (i === 0 ? (a.given ? `${a.family}, ${a.given}` : a.family) + (a.suffix ? `, ${a.suffix}` : '') : [a.given, a.family].filter(Boolean).join(' ') + (a.suffix ? ` ${a.suffix}` : '')));
  const list = n.length === 0 ? '' : n.length === 1 ? n[0] : n.length <= 10 ? `${n.slice(0, -1).join(', ')}, and ${n[n.length - 1]}` : `${n.slice(0, 7).join(', ')}, et al`;
  const vol = p.volume ? ` ${p.volume}${p.issue ? ` (${p.issue})` : ''}` : '';
  const src = p.journal ? `${p.journal}${vol}${pg(p) ? `: ${pg(p)}` : ''}.` : `${MISSING}.`;
  return { text: `${list ? ensureDot(list) : MISSING + '.'} ${p.year || 'n.d.'}. “${ensureDot(p.title)}” ${src}${doiTail(p)}`.replace(/\.\./g, '.').trim(), missing };
}
export function formatIeee(p) {
  const { missing, authors } = parts(p);
  const names = authors.map((a) => (a.given ? `${initials(a.given)} ${a.family}` : a.family) + (a.suffix ? ` ${a.suffix}` : ''));
  const list = names.length === 0 ? '' : names.length > 6 ? `${names[0]} et al.` : names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
  const bits = [p.journal || null, p.volume ? `vol. ${p.volume}` : null, p.issue ? `no. ${p.issue}` : null, pg(p) ? `pp. ${pg(p)}` : null, p.year ? `${p.year}` : 'n.d.', p.doi ? `doi: ${normalizeDoi(p.doi)}` : null].filter(Boolean);
  return { text: `${list || MISSING}, “${p.title},” ${bits.join(', ')}.`, missing };
}
export const CITATION_STYLES = { apa: ['APA 7th', formatApa], mla: ['MLA 9th', formatMla], chicago: ['Chicago (author-date)', formatChicago], ieee: ['IEEE', formatIeee] };
export const formatCitation = (p, style = 'apa') => (CITATION_STYLES[style] || CITATION_STYLES.apa)[1](p);

// ---------- browser download (UI only; not used by tests) ----------
export function downloadText(filename, text, mime = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A real, resolvable link for a paper, or null. We never construct links from unverified data. */
export function shareLink(p) {
  if (p.doi && isValidDoi(p.doi) && !p.demo) return `https://doi.org/${normalizeDoi(p.doi)}`;
  return p.url && !p.demo ? p.url : null;
}
