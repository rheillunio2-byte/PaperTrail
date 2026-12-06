<p align="center">
  <img src="images/readme-hero.svg" alt="PaperTrail: Research, connected." width="860">
</p>

<p align="center">
  <b>A research workspace for collecting papers, mapping how they cite one another,<br>and exploring questions the literature may not have asked yet.</b>
</p>

<p align="center">
  <img alt="React 18" src="https://img.shields.io/badge/React-18-1f4d3a?style=flat-square&logo=react&logoColor=white">
  <img alt="Vite 5" src="https://img.shields.io/badge/Vite-5-1f4d3a?style=flat-square&logo=vite&logoColor=white">
  <img alt="Framer Motion" src="https://img.shields.io/badge/Framer%20Motion-animated-b95c35?style=flat-square&logo=framer&logoColor=white">
  <img alt="Optional Supabase backend" src="https://img.shields.io/badge/backend-optional%20Supabase-4a574f?style=flat-square">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-4a574f?style=flat-square">
</p>

<p align="center">
  <a href="#-features">Features</a> ·
  <a href="#-screenshots">Screenshots</a> ·
---

## 🔭 Overview

PaperTrail is a research workspace. Search **real publication records** (OpenAlex and Crossref), review the metadata, build a personal library, organise it into collections, track what you have read, explore how your papers cite one another, and surface *under-explored combinations of themes in your own collection* as prompts for further reading.

It works in two modes:

| Mode | What you need | Where your library lives |
| --- | --- | --- |
| **Local** (default) | nothing | this browser (`localStorage`) |
| **Cloud** | a free Supabase project | your account, synced across devices |

Live literature search works in both modes and needs no keys.

> **Data honesty is a design rule.** Metadata is never invented. Every record shows where it came from and when it was retrieved. Citation *counts* are labelled with their source and date and never create citation *links*. Papers marked **Sample** are illustrative and are not real publications. See [How the citation map works](#-how-the-citation-map-works).

## ✨ Features

**Discover**
- Search OpenAlex and Crossref by keywords, title only, topic, author, journal or DOI (rate limits are retried automatically with backoff; repeat searches are cached for five minutes), with year, type, field, open-access and minimum-citation filters, four sort orders, paging and abstract previews. Filters a source cannot apply are reported, never silently dropped.
- **DOI intelligence**: paste a DOI to see full metadata (affiliations, volume/issue/pages, open-access status), citations in **APA 7, MLA 9, Chicago and IEEE**, related publications, and save to your library.
- **Review before import**: every field, its source and retrieval date, and any duplicates are shown before anything is saved.

**Library and reading**
- Edit, delete (with undo), duplicate detection (same DOI or OpenAlex record is **blocked** everywhere, including edits; similar titles only warn), collections, tags, favorites, notes, bulk actions, pagination for large libraries, and statuses *To read / Currently reading / Completed / Important / Archived*.
- **Reading workspace**: progress, a structured extraction template (problem, objectives, questions, framework, design, participants, sampling, instruments, analysis, findings, strengths, limitations, recommendations, opportunities), highlights and quotations with page numbers. Export as Markdown, PDF or JSON.
- Provenance badges separate provider metadata, your own entries and sample records.

**Analysis**
- **Citation map**: verified links from provider reference lists, links you declare, sample links, plus clearly separate *shared keyword* and *shared author-name* links. Search in the network, filters, statistics, node panels with abstract preview, DOI, citation count and source link, and live exploration of references and citing works.
- **Gap Explorer 2.0**: enter a research topic; PaperTrail retrieves up to 120 real works, summarises topics, methods, populations, places, trends and limitations stated in abstracts, and suggests *possible research opportunities* (combinations that are common but rarely co-occur). Each shows supporting works, abstract evidence, years, template research questions and limitations. A separate tab analyses your own collection.
- **Literature review matrix**: custom columns, per-cell editing, filters by year or methodology, side-by-side comparison, cells that fill from your workspace or are clearly marked *auto-detected*. Export CSV, Excel, PDF or JSON.
- **Analytics**: your library by year, topic, author, method and citations, plus a topic explorer that shows works per year across *all* OpenAlex matches. Every chart states how many publications it covers and when the data was retrieved.

**AI research assistant (optional, server-side key)**
- Explain abstracts, summarise, extract objectives/methods/findings/limitations, compare sources, organise by theme, suggest questions and keywords, outline and draft a synthesis, and check your own draft against your sources.
- It sees only the publications you tick (title, authors, abstract, your notes). Answers cite `[S1]`-style source ids, label AI interpretations, and are **verified on the server**: unknown citations are removed, quotations not found in the supplied text are flagged, and uncited passages are reported. It never claims to have read a full paper.

**Export and backup**
- BibTeX, CSV, Excel, PDF reports (library, matrix, notes, gap reports) and a JSON backup that can be re-imported without creating duplicates.

**Accounts and polish**
- Optional Supabase accounts with row-level security, password recovery, and one-click upload of a local library. Dashboard with quick actions, currently reading, recently viewed/added, activity and frequently explored topics. Responsive layout, dark mode, keyboard navigation, reduced-motion support.

## 🖼 Screenshots

<table>
  <tr>
    <td width="50%"><b>Overview</b><br><img src="images/Overview.PNG" alt="Overview"></td>
    <td width="50%"><b>Research library</b><br><img src="images/Library.PNG" alt="Research library"></td>
  </tr>
  <tr>
    <td width="50%"><b>Citation map</b><br><img src="images/Citation%20Map.PNG" alt="Citation map"></td>
    <td width="50%"><b>Gap explorer</b><br><img src="images/Gap%20Explorer.PNG" alt="Gap explorer"></td>
  </tr>
  <tr>
    <td width="50%"><b>Reading shelf</b><br><img src="images/Reading%20Shelf.PNG" alt="Reading shelf"></td>
    <td width="50%"></td>
  </tr>
</table>


> The screenshots above show the original v2 interface; the visual identity is unchanged.

## 🕸 How the citation map works

Links come from three sources and are never mixed up:

| Line | Meaning |
| --- | --- |
| Solid green arrow | **Verified**: the citing paper's reference list, supplied by OpenAlex (matched by OpenAlex ID) or Crossref (matched by DOI), names the cited paper, and both are in your library. |
| Dashed terracotta arrow | **Entered by you**: you declared the citation in the paper form. Not verified. |
| Dotted grey arrow | **Sample**: illustrative link between sample records. |
| Faint dotted line | **Shared keywords** only. This is *not* a citation. |

A citation *count* (for example "128 citations") says how often a paper is cited, not by whom, so it never creates a link. If a provider has no reference list for a paper, nothing is drawn rather than guessed. Use **Explore connected publications** on a paper to fetch its references and citing works live from OpenAlex and import the ones you want.

## 🚀 Getting started

Requires **Node.js 20 or newer**. Run the commands in the folder that contains `package.json`.

```bash
git clone https://github.com/rheillunio2-byte/PaperTrail.git
cd PaperTrail            # then into the app folder that holds package.json
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`). Search works immediately; your library is stored in this browser.

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the automated tests (Node's built-in runner, no extra dependencies) |

### Optional: cloud accounts with Supabase

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste [`supabase/schema.sql`](PaperTrail/supabase/schema.sql) and run it. It creates the tables, constraints and row-level-security policies.
3. In **Authentication → Providers**, keep Email enabled. Decide whether to require email confirmation (the app handles both).
4. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Project Settings → API). Use the **anon** key only; never the `service_role` key.
5. Restart `npm run dev`. The account button in the top bar now offers sign-in and sign-up.

Optionally set `VITE_CONTACT_EMAIL` so OpenAlex and Crossref place your requests in their faster "polite" pools.

### Optional: AI research assistant

The assistant runs in a serverless function (`api/assistant.js`) so the key never reaches the browser.

1. Create an API key with your model provider (the function uses the Anthropic Messages API).
2. Add it to `.env.local` as `ANTHROPIC_API_KEY=...` (no `VITE_` prefix, so it is never bundled into client code). Optional: `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`), `ASSISTANT_RATE_LIMIT` (requests per hour per user/IP, default 30), `ASSISTANT_MAX_TOKENS` (default 1500).
3. `npm run dev` serves `/api/assistant` through a small Vite middleware, so no extra tooling is needed locally.
4. If Supabase is configured the assistant **requires sign-in** (the server verifies the user's token) to protect your key from abuse. Set `ASSISTANT_REQUIRE_AUTH=false` to disable that, or `true` to require sign-in explicitly. Also set `SUPABASE_URL` and `SUPABASE_ANON_KEY` as *server* variables on Vercel (the same values as the `VITE_` ones).

Without a key the rest of the app works and the Assistant page explains that it is not configured.

### Deploy to Vercel

1. Import the repository in Vercel and set the **Root Directory** to the folder containing `package.json`.
2. Framework preset: **Vite** (build `npm run build`, output `dist`). `vercel.json` adds security headers including a Content-Security-Policy.
3. Add environment variables under Project Settings → Environment Variables, then redeploy: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, optionally `VITE_CONTACT_EMAIL` (client) and, for the assistant, `ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` (server only). Re-run `supabase/schema.sql` once if you are upgrading from v3: it is safe to re-run and adds the new columns and the `matrices` table.
4. In Supabase, add your Vercel URL under **Authentication → URL Configuration** so confirmation and password-recovery emails link back to the site.

If you use a custom Supabase domain, add it to `connect-src` in `vercel.json`. Any static host works; the app is a plain SPA with hash routing.

## 🧰 Technology stack

React 18 · Vite 5 · Framer Motion · Lucide · custom CSS with design tokens · OpenAlex and Crossref REST APIs (called directly from the browser, no secrets) · optional Supabase (PostgreSQL, Auth, Row Level Security) over plain `fetch`, a Vercel serverless function for the AI assistant, and dependency-free XLSX and PDF writers.

Full design notes, the data model and the security model are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 🎨 Brand

Original SVG assets live in `public/brand/`:

| File | Use |
| --- | --- |
| `papertrail-logo.svg` | Full logo for light backgrounds (navigation, footer) |
| `papertrail-logo-light.svg` | Full logo for dark backgrounds (loading screen) |
| `papertrail-icon.svg` | Standalone symbol |
| `papertrail-favicon.svg` | Simplified tab icon that adapts to dark browser themes |

The symbol is a letter P drawn as a citation trail: nodes along a path, with a dotted trail continuing from the base. The wordmark is outlined from Lora SemiBold (SIL Open Font License), so no font is needed to display the logo.

Original illustrations used in the app are in `public/images/`. The animated graphics in this README live in `docs/`. They respect `prefers-reduced-motion` and show their final state when motion is reduced.


## 🗂 Project structure

```text
PaperTrail/                    (app folder)
├── api/                       serverless AI assistant (Vercel) + shared handler code
├── supabase/schema.sql        tables, constraints, RLS policies
├── public/                    brand SVGs and illustrations
├── src/
│   ├── App.jsx                routing, dialogs, wiring
│   ├── data/seed.js           clearly labelled SAMPLE records
│   ├── lib/
│   │   ├── metadata/          OpenAlex + Crossref clients, normalisation, unified service
│   │   ├── repo/              local + Supabase repositories (same interface)
│   │   ├── auth.js            Supabase Auth client
│   │   ├── papers.js          model, validation, duplicates, filtering
│   │   ├── graph.js           edge classification, layout, statistics
│   │   ├── gaps.js            collection-based gap analysis
│   │   ├── literature.js      corpus analysis and topic gap suggestions
│   │   ├── corpus.js          bounded retrieval of works for a topic
│   │   ├── matrix.js          literature review matrix model
│   │   ├── workspace.js       reading workspace and extraction template
│   │   ├── exporters.js       dependency-free XLSX and PDF writers
│   │   ├── reports.js         report/sheet builders
│   │   ├── libio.js           JSON backup and safe import
│   │   ├── assistant.js       browser client for the assistant
│   │   ├── export.js          BibTeX, CSV, citation styles
│   │   ├── insights.js        dashboard statistics
│   │   └── useLibrary.js      state with optimistic updates and rollback
│   ├── components/            UI building blocks and dialogs
│   ├── views/                 Overview, Library, Discover, Connections, Gaps, Shelf
│   ├── styles/                tokens.css, app.css, extra.css (new components, dark theme)
│   └── test/                  automated tests
├── .env.example
└── vercel.json
```

## ⚠️ Known limitations

- **Author names.** Crossref supplies given and family names, which are used exactly. OpenAlex supplies one display string, so surnames are inferred (particles such as *van der* and suffixes such as *Jr.* are kept together). Names written family-first (common in some regions) can still be misread; correct them in Edit and the citation follows.
- **Citation links depend on provider data.** OpenAlex exposes reference lists broadly; Crossref only when the publisher deposited them. Papers without that data have no verified links. Shared-author links match normalised names, which are not disambiguated, so they can join different people with the same name.
- **Gap analysis works on a sample.** The topic explorer analyses up to 120 retrieved works and only their titles, keywords and abstracts, using keyword patterns for methods, populations and places. It misses synonyms and can misread negation. A missing combination is a prompt to verify, never evidence of a gap.
- **Auto-detected matrix cells are heuristics.** They are always labelled and are meant to be checked or overwritten.
- **The assistant never sees full papers**, only metadata, abstracts and your notes, and its output is AI-generated. Server-side checks catch invented citations and many fabricated quotations, but cannot prove that every statement is correct. Always verify against the source.
- **Metadata can be wrong or incomplete** at the source. Citation counts differ between providers and change over time. Open-access status is only available from OpenAlex.
- **Citation formatting** produces plain text from available metadata. Italics and edge cases still need a manual check.
- **BibTeX import** supports the common subset; macros and `@string` are not supported. **JSON import** accepts only PaperTrail backups.
- **Hourly rate limiting** for the assistant is per server instance (serverless instances are ephemeral). For strict limits add a shared store such as Redis.
- **Cloud mode** keeps the session token in browser storage, standard for single-page apps using Supabase. No real-time collaboration or offline sync; failed cloud writes are rolled back and reported.
- **Not verified in the authoring environment** (no network access): live OpenAlex/Crossref/Anthropic/Supabase calls, `vite build`, and the SQL against a real database. Tests use mocks and synthetic fixtures; see `docs/ARCHITECTURE.md`.

## 🛣 Roadmap

- Semantic Scholar and arXiv providers behind the existing metadata service (Semantic Scholar was not added because it needs an API key for reliable rate limits)
- Full-text analysis of user-supplied PDFs
- PDF attachments and highlights
- Shared read-only collections
- Magic-link sign-in
- Browser-level end-to-end tests in CI

## ❓ FAQ

**Is my data sent anywhere?** Searches go to OpenAlex or Crossref. In local mode your library never leaves the browser. In cloud mode it is stored in your Supabase project, scoped to your account by row-level security.

**Why are there sample papers?** So a first-time visitor sees the interface populated. They are labelled **Sample**, are not real publications, and can be removed with one click.

**Can I use it without an account?** Yes. Everything except cross-device sync works locally.

## 🤝 Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## 📄 License

Released under the [MIT License](LICENSE).
