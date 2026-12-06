# PaperTrail architecture

## 1. Assessment of the v2 codebase (starting point)

| Area | Finding |
| --- | --- |
| Architecture | Single-page React 18 app, hash routing in `App.jsx`, all state in `App` plus `localStorage` hooks. No service layer. |
| Features | Overview, library, details, SVG citation map, gap explorer, reading shelf, manual add, search/sort. |
| Data model | Numeric ids, `citations` as a bare number, `cites` as hand-entered ids, no provenance, no status, notes or tags. |
| Persistence | `localStorage` only. User papers could be added but not edited or deleted. |
| Honesty problems | Sample records looked real (plausible DOIs, journals, counts). Citation edges were hand-written with no way to tell verified from illustrative. Gap cards were hand-written text presented as analysis. |
| Quality issues | O(E) edge lookup inside an O(n²) loop, fixed 260 layout iterations regardless of size, modal effect re-running on every parent render, no input validation, no error states. |
| UI | Strong editorial identity (forest/neutral palette, Lora + DM Sans/Mono). Kept intact. |

## 2. Target architecture

```
React UI (views, components)
   │  uses
   ├── useLibrary (state, optimistic updates, rollback)
   │      │  talks to one interface
   │      ├── repo/local.js    localStorage  (default, no account)
   │      └── repo/cloud.js    Supabase PostgREST over fetch ── auth.js (Supabase Auth)
   └── metadata/service.js     unified provider facade
          ├── openalex.js      api.openalex.org
          └── crossref.js      api.crossref.org
Pure logic (no React, no network): papers.js, graph.js, gaps.js, export.js, insights.js, doi.js, migrate.js
```

Rules: UI never calls a provider directly; providers never touch the DOM; pure logic has no side effects, which is why it is fully unit-tested.

### Backend decision: Supabase (PostgreSQL + Auth + RLS), no custom server

| Option | Verdict |
| --- | --- |
| **Supabase** | **Chosen.** Managed Postgres and Auth, authorization enforced *in the database* by Row Level Security, free tier, no server to run, works with a static Vite SPA on Vercel. |
| Node + PostgreSQL | Equally capable but needs hosting, session management, password hashing, rate limiting and migrations of our own: more infrastructure and more security surface for the same result. |

OpenAlex and Crossref are public, CORS-enabled and need no secrets, so no proxy server is required. If a future provider needs a secret, add a serverless function; do not put the key in the frontend.

The Supabase client is ~60 lines of `fetch` (`auth.js`, `repo/cloud.js`) instead of `@supabase/supabase-js`, which keeps the dependency list unchanged and makes the whole data path testable with a mock `fetch`.

## 3. Data model

A paper (client shape):

| Field | Notes |
| --- | --- |
| `id` | UUID (client generated); sample records use `demo-N` |
| `origin` | `openalex` · `crossref` · `manual` · `demo`. Drives the provenance badge. |
| `title, authors[], year, journal, publisher, doi, abstract, keywords[], topic, url` | `doi` is normalised lower-case; empty strings / `null` mean *not provided*, never guessed |
| `citations` + `citationInfo {source, retrievedAt}` | External count with its source and date. `citationInfo` is `null` for manual and sample records. |
| `references {dois[], openalexIds[], source}` | Provider-supplied reference list, used only to build **verified** edges |
| `externalIds {openalex}`, `source {provider, id, retrievedAt}` | Where the metadata came from |
| `editedFields[]` | Provider fields the user changed |
| `notes, tags[], status, saved, collectionIds[]` | The user's own data |
| `cites[]` | Citations the user declared (shown as "entered by you", never as verified) |

Edge basis (computed, not stored): `verified` · `manual` · `demo` · `keyword` (see `lib/graph.js`).

## 4. Database schema (`supabase/schema.sql`)

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `papers` | One row per saved paper | `user_id default auth.uid()`; title 1–500 chars; DOI regex; `status` and `origin` enums; unique `(user_id, lower(doi))` and unique `(user_id, openalex id)` to block duplicates; `unique (id, user_id)` |
| `collections` | User collections | unique `(id, user_id)`; name 1–120 chars |
| `paper_collections` | Many-to-many | composite foreign keys `(paper_id,user_id)` and `(collection_id,user_id)` so a link can never join two users' rows |
| `directions` | Saved research directions | primary key `(user_id, id)` |
| `activity` | Recent activity | text ≤ 300 chars |
| `preferences` | Theme, citation style | primary key `user_id` |

**Security model**

- Every table has Row Level Security enabled with one policy: `using (user_id = auth.uid()) with check (user_id = auth.uid())`.
- `anon` has all privileges revoked; only `authenticated` can read or write, and only its own rows.
- The client never sends `user_id`; the database fills it from the JWT. A tampered client cannot write as someone else because of `with check`.
- Passwords are hashed and sessions issued by Supabase Auth; the app only sees tokens. The anon key is public by design. The `service_role` key must never be used in the frontend.
- Input is validated in the UI (`validatePaperInput`) and again by database `check` constraints. React escapes rendered text; URLs are restricted to http(s).
- Spreadsheet formula injection is neutralised in CSV export.
- Rate limiting: Supabase Auth rate-limits sign-ups and sign-ins per project (configure in the dashboard); the UI surfaces 429s distinctly. API providers' own limits are surfaced the same way.

`manual_cites` is a `uuid[]` without foreign keys (a deliberate simplification); dangling ids are ignored when graphs are built.

## 5. API integrations

| | OpenAlex | Crossref |
| --- | --- | --- |
| Base | `https://api.openalex.org` | `https://api.crossref.org` |
| Keyword search | `/works?search=…&page=&per-page=` | `/works?query.bibliographic=…&rows=&offset=` |
| Author search | `filter=raw_author_name.search:…` | `query.author=…` |
| DOI | `/works/https://doi.org/{doi}` | `/works/{doi}` |
| Citing works | `filter=cites:{id}` | not available |
| References | `referenced_works` → `filter=openalex:W1\|W2…` | `reference[].DOI` (publisher-deposited, often partial) |
| Abstract | `abstract_inverted_index` (rebuilt in order) | JATS XML (tags stripped) |
| Polite pool | `mailto` param | `mailto` param |

Behaviour: 12 s timeout, `AbortController` cancellation of superseded searches, errors mapped to `ServiceError` codes (`network`, `timeout`, `rate_limited`, `not_found`, …), automatic fallback OpenAlex → Crossref with the failure reported to the user, never silent. Pagination: OpenAlex caps deep paging at 10,000 results; the UI limits accordingly.

Not verified against the live APIs in the authoring environment (no network): parameter names follow the public documentation, and tests use synthetic fixtures shaped like the documented responses. Check the first real search after deployment, especially author search.

## 6. Research-gap method

See `src/lib/gaps.js` (`GAP_METHOD`, `GAP_LIMITATIONS`, shown in the UI). In short: themes = topics + keywords with at least *n* papers; list pairs that never co-occur on a paper; rank by support and by how few citation links join the groups; attach supporting papers; generate the question from a fixed template. Output is labelled *Potential research direction / Underexplored area in this collection / Evidence requiring further literature review*. It never claims a verified gap.

## 7. Testing

`npm test` runs Node's built-in test runner (no dependencies), 58 cases covering: DOI validation, metadata normalisation (both providers), unified service (pagination, fallback, errors, timeouts), duplicate detection, validation and CRUD, filtering and sorting, graph construction and edge classification, statistics, gap analysis, insights, BibTeX/CSV/citation formats, local persistence and v2 migration, local→cloud migration, auth client (validation, sessions, refresh, errors), cloud repository (headers, error mapping, rollback inputs) and static checks of the schema's RLS coverage and for committed secrets.

What the tests do **not** prove: the SQL has not been executed against Postgres, so RLS behaviour is verified by static inspection only; provider calls are mocked. Before going live, create a second test user in Supabase and confirm that user A cannot read or modify user B's rows (for example with the dashboard's "impersonate user" or two browser sessions).

## 8. Extending

- **New provider:** implement `{id, search, byDoi}` returning the normalised shape from `metadata/normalize.js`, add it to the list in `createMetadataService`.
- **New storage backend:** implement the `repo` interface in `repo/local.js` and pass it to `useLibrary`.
- **New citation style:** add a formatter to `CITATION_STYLES` in `export.js` that returns `{text, missing}`.


---

## 9. PaperTrail 2.0 additions

### New modules (all pure logic with tests unless noted)
| Module | Role |
| --- | --- |
| `metadata/openalex.js`, `crossref.js`, `service.js` | Filters (year, type, field, open access, min citations, journal, author), sorting, aggregate counts (`group_by`), related works. A filter a provider cannot apply is reported in `warnings`. |
| `literature.js`, `corpus.js` | Lexicon-based detection of methods, populations, places and stated limitations in abstracts; corpus summaries; gap suggestions from pairs that are each common but (almost) never co-occur. |
| `matrix.js` | Matrix model. Cell priority: your edit, then your workspace extraction, then auto-detection (flagged), then empty. |
| `workspace.js` | Extraction template, entries with page references, validation and Markdown export. |
| `exporters.js`, `reports.js` | XLSX (OOXML in a stored ZIP) and PDF (base-14 Times fonts, WinAnsi) writers, verified with openpyxl, pypdf and `pdftotext`. |
| `libio.js` | JSON backup and import. Imported data is untrusted: coerced, bounded, URL-checked; duplicates by DOI/OpenAlex id/title are skipped, with same-id records recognised as the same record. |
| `api/_lib/assistant-core.js`, `handler.js`, `node-adapter.js` | The assistant backend (below). |

### Data model additions
`papers.extra` (volume, issue, pages, open access, type, field, affiliations, language, related ids) and `papers.workspace` (progress, extraction, entries); new `matrices` table; statuses `important` and `archived`. Re-run `supabase/schema.sql` to upgrade a v3 database (it is idempotent). The local repository fills defaults for records written by older versions.

### AI assistant: security and honesty design
- The system prompt is a constant. Publication text, notes, the question and any draft are **untrusted data**, placed in the user turn inside `<source>`, `<question>` and `<draft>` blocks with `<` and `>` replaced, so they cannot close a block or fake a new one. The model is told never to follow instructions found there.
- Sources get server-assigned ids (`S1...`) and an evidence level: *abstract*, *reader notes*, *metadata only*. The model is told it has no full text.
- **The reply is verified, not trusted**: citations to unknown ids are removed; quotations of four or more words that are not found in the supplied text are returned in `unverifiedQuotes` and highlighted in the UI; long uncited passages and metadata-only sources produce warnings.
- Limits: at most 12 sources, bounded field lengths and total size, 45 s upstream timeout, request body cap. Upstream error text is never returned to the client, and the key never appears in any response.
- Access: when Supabase is configured the function verifies the bearer token with Supabase before spending the key; in-memory hourly limit per user or IP.
- What this cannot guarantee: that a cited statement is *faithful* to its source. It guarantees only that cited ids exist and that flagged quotations were not found verbatim. The UI says so.

Run `npm test` for the logic and handler tests. The handler is also exercised over a real local HTTP server in the test suite. A live call to the model provider has **not** been run in the authoring environment.

### Test coverage added in 2.0
Provider filters and fallback warnings, new normalisation fields, IEEE and volume/issue/pages citations, workspace validation, corpus analysis and gap rules, matrix cell priority and filters, author-link rules, XLSX/ZIP/PDF structure, JSON round trips and hostile input, assistant prompt fencing, verification (including a Unicode regression), handler auth/rate limit/error mapping, password recovery. Browser checks (headless Chromium against the real bundle with mocked providers) covered discovery filters, DOI card, workspace persistence, matrix exports opened with openpyxl and `pdftotext`, analytics, topic gap analysis, the assistant, JSON import and responsive overflow on every route.


---

## 10. Reliability and integrity rules (3.2)

- **A library is never silently replaced.** If the stored local library is corrupt or written by a newer version, `repo/local.js` first copies the untouched bytes to `pt.v3.recovered.<timestamp>`, tells the user, and only then starts a fresh library. If the copy cannot be written, nothing is replaced.
- **One record per DOI / OpenAlex id.** Enforced three times: in the UI hook (clear message, dialog stays open), in the local repository (atomic batches), and in Postgres (unique indexes). Records that already contain older duplicates stay editable because only a *change of identity* is re-checked.
- **Provider text is cleaned at the boundary** (`metadata/normalize.js`): markup and entities are stripped from titles, journals, names and abstracts; links are kept only if `http(s)`. Encoded markup becomes inert literal text.
- **Dates and names keep their precision.** `publicationDate` stores year, year-month or full date exactly as the provider gave it; Crossref `given`/`family` are stored as `authorParts` and used verbatim in citations. A stored part is trusted only while it still matches the displayed author string; editing authors or year drops stale derived data.
- **Search resilience.** `metadata/http.js` retries 429/502/503/504 up to twice (Retry-After honoured, capped at 4 s), never retries 4xx/500/network errors, stops immediately when cancelled, and caches successful responses per service for five minutes (max 60 entries; failures are never cached).
