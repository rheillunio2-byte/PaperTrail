// DOI helpers. Validation is SYNTACTIC only: a well-formed DOI is not proof the record exists.
const DOI_RE = /^10\.\d{4,9}\/[^\s]+$/i;

/** Strip resolver prefixes / "doi:" labels / whitespace and lowercase (DOIs are case-insensitive). */
export function normalizeDoi(input) {
  if (typeof input !== 'string') return '';
  let s = input.trim();
  s = s.replace(/^(https?:\/\/)?(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  try { s = decodeURIComponent(s); } catch { /* keep raw */ }
  return s.trim().replace(/[.,;)\]]+$/, '').toLowerCase();
}

export const isValidDoi = (input) => DOI_RE.test(normalizeDoi(input));
export const doiUrl = (input) => (isValidDoi(input) ? `https://doi.org/${normalizeDoi(input)}` : null);
