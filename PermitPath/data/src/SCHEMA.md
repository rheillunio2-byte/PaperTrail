# PermitPath data schema (for research agents)

Output: ONE valid JSON file (UTF-8, no comments, no trailing commas) at the path you are given.
Today is 2026-11-30. Use this as `verified` date for anything you actually fetched today.

## Golden rules (data integrity — this is a government-info product)
1. Use WebFetch / WebSearch on OFFICIAL sources (.gov.ph and agency sites). Blogs/commercial guides are NOT sources.
2. A field is filled ONLY if an official page you actually read supports it. Otherwise: `null` (for fees/processing/exemptions/validity) or an honest generic statement + `"verification":"unverified"`.
3. NEVER invent: fees, processing times, form numbers, exemptions, document lists, legal citations. If unsure -> null / omit.
4. Stable, well-known structure (e.g. "DTI registers sole-proprietor business names, SEC registers corporations") may be written from general knowledge, but mark the entry's `verification` as "partial" unless an official page you read confirms it.
5. If an official URL fails to load, set that source's `"status":"unreachable"` and keep the URL (the URL must be one given in the brief or one you saw in a search result — never guess URLs).
6. Always include an LGU/agency disclaimer in `confirmNote`: "Confirm current requirements with the issuing agency." (or the LGU variant).
7. Write plain, clear English suitable for first-time Filipino entrepreneurs. No marketing fluff. Keep each string concise (steps: 1–2 sentences).
8. Do not paste long verbatim passages from websites; paraphrase.

## Permit record (array element)
{
  "id": "kebab-case-unique",
  "name": "Official name",
  "abbr": "Common name/abbreviation or null",
  "agencyId": "dti|sec|cda|bir|lgu|barangay|bfp|doh|fda|denr-emb|dole|sss|philhealth|pagibig|dot|ltfrb|lto|deped|ched|tesda|bsp|ic|ntc|boi|peza|dilg|dpwh|other",
  "agencyName": "Full agency/office name",
  "category": "entity|local|tax|safety|environment|industry|employer|incentive",
  "scope": "national|local",
  "label": "generally|conditional|industry|lgu|employer|optional",
  "industries": ["all"] or any of ["food","retail","manufacturing","healthcare","tourism","transport","education","finance","telecom","construction","services","online","agri"],
  "summary": "1–2 sentence plain-language summary",
  "overview": "What it is (2–4 sentences)",
  "purpose": "Why it is needed",
  "whoNeeds": "Who needs it (specific, never 'everyone' unless truly universal)",
  "exemptions": "string only if official source supports it, else null",
  "whenToApply": "Timing / sequence relative to other permits",
  "eligibility": "string or null",
  "documents": ["Document requirement strings — only those supported by sources; generic ones OK with 'typically' wording"],
  "whereToApply": "Office/portal",
  "officialUrl": "main official application/info URL or null",
  "steps": [{"title":"short","detail":"1–2 sentences"}],
  "assessment": "Assessment and payment notes or null",
  "inspection": "Inspection notes or null",
  "fees": "string ONLY if official source states it, else null",
  "processing": "string ONLY if officially published, else null",
  "validity": "string or null",
  "renewal": "Renewal rules or null",
  "commonMistakes": ["3–5 practical pitfalls (general guidance is OK)"],
  "laws": [{"title":"Law/regulation name","url":"official URL or null"}],
  "sources": [{"title":"Page title","url":"https://...","agency":"agency name","verified":"2026-11-30","status":"ok|unreachable|unverified"}],
  "verification": "verified|partial|unverified",
  "lastVerified": "2026-11-30",
  "confirmNote": "Confirm current requirements with the issuing agency.",
  "related": ["other permit ids"],
  "renewalCycle": {"type":"annual|fixed|none|varies","months":null,"note":"e.g. LGU business permits are typically renewed annually; schedule set by LGU"}  // only if supported; else {"type":"varies"}
}

At least 2 sources per permit where possible (the issuing agency page + one more).
`verification:"verified"` requires that you actually read an official page supporting the main steps/documents.
