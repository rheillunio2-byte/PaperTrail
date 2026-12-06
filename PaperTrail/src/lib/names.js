// Author-name handling for citations. Providers differ: Crossref gives given/family separately, OpenAlex only a display name.
// Where a structured name is known it is used as-is; otherwise a conservative heuristic splits "First Middle Last",
// keeping surname particles ("van der", "de la") and generational suffixes together. It never invents a name.

const PARTICLES = new Set(['van', 'von', 'der', 'den', 'de', 'del', 'della', 'di', 'da', 'dos', 'das', 'du', 'la', 'le', 'bin', 'ibn', 'al', 'el', 'ter', 'ten', 'op', 'het', 'zu', 'zur', 'st', 'st.']);
const SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i;
const ORG = /\b(consortium|collaboration|collaborators|group|organi[sz]ation|association|committee|university|institute|society|team|network|initiative|agency|department|ministry|council|commission|foundation|laboratory|centre|center|authority|bureau)\b/i;

export const isOrganisation = (name) => ORG.test(String(name || ''));

/** → {given, family, suffix?, literal?}. `literal` marks a single-string (organisation) name that must not be split. */
export function splitName(raw) {
  const n = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!n) return { given: '', family: '' };
  if (isOrganisation(n)) return { given: '', family: n, literal: true };
  if (n.includes(',')) {
    const [fam, ...rest] = n.split(',').map((x) => x.trim()); const out = { given: '', family: fam }; const tail = [];
    for (const r of rest) { if (SUFFIX.test(r)) out.suffix = r.replace(/\.?$/, '.'); else if (r) tail.push(r); }
    out.given = tail.join(' '); return out;
  }
  const toks = n.split(' '); let suffix;
  if (toks.length > 2 && SUFFIX.test(toks[toks.length - 1])) suffix = toks.pop().replace(/\.?$/, '.');
  if (toks.length === 1) return { given: '', family: toks[0], ...(suffix ? { suffix } : {}) };
  const family = [toks[toks.length - 1]]; let i = toks.length - 2;
  while (i >= 1 && PARTICLES.has(toks[i].toLowerCase())) { family.unshift(toks[i]); i--; }
  return { given: toks.slice(0, i + 1).join(' '), family: family.join(' '), ...(suffix ? { suffix } : {}) };
}

/** Structured authors of a paper. A stored `authorParts[i]` is trusted only while its `display` still equals `authors[i]`. */
export function authorPartsOf(p) {
  return (p.authors || []).map((name, i) => {
    const ap = p.authorParts?.[i];
    return ap && ap.display === name ? { given: ap.given || '', family: ap.family || '', ...(ap.literal ? { literal: true } : {}) } : splitName(name);
  });
}
