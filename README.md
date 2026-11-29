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

- **Discover**: search OpenAlex and Crossref by keywords, author or DOI, with paging, abstract previews and automatic fallback between providers.
- **Review before import**: see every field, its source and retrieval date, and any duplicates before anything is saved.
- **Library**: edit, delete (with undo), advanced filters (year, topic, keyword, tag, status, source), five sort orders, collections, bulk actions, bookmarks, private notes, tags and reading status (To read / Reading / Completed).
- **Provenance everywhere**: badges separate provider-verified metadata, your own entries and sample records. Edited provider fields are recorded.
- **Citation map**: verified links from provider reference lists, links you declare yourself and sample links are drawn differently. Filters, network statistics, node panels with incoming and outgoing links, and on-demand exploration of references and citing works.
- **Gap explorer**: underrepresented theme combinations in *your* collection with supporting papers, an explanation of how each was produced, saved directions and a plain-language methodology and limitations section.
- **Export**: BibTeX and CSV (selection, filter, collection or everything), BibTeX import, citations in APA 7, MLA 9 and Chicago with missing fields called out, and real DOI links to share.
- **Insights**: dashboard statistics computed from your actual library, with external citation counts kept separate.
- **Accounts (optional)**: Supabase Auth, row-level security, cloud persistence and one-click upload of an existing local library.
- **Polish**: responsive layout, dark mode (system, light or dark), keyboard navigation, focus management, reduced-motion support, loading skeletons, empty and error states.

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

### Deploy to Vercel

1. Import the repository in Vercel and set the **Root Directory** to the folder containing `package.json`.
2. Framework preset: **Vite** (build `npm run build`, output `dist`). `vercel.json` adds security headers including a Content-Security-Policy.
3. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and optionally `VITE_CONTACT_EMAIL` under Project Settings → Environment Variables, then redeploy.
4. In Supabase, add your Vercel URL under **Authentication → URL Configuration** so confirmation emails link back to the site.

If you use a custom Supabase domain, add it to `connect-src` in `vercel.json`. Any static host works; the app is a plain SPA with hash routing.

## 🧰 Technology stack

React 18 · Vite 5 · Framer Motion · Lucide · custom CSS with design tokens · OpenAlex and Crossref REST APIs (called directly from the browser, no secrets) · optional Supabase (PostgreSQL, Auth, Row Level Security) over plain `fetch`, so no extra client dependency.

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

- **Citation links depend on provider data.** OpenAlex exposes reference lists broadly; Crossref only when the publisher deposited them. Papers without that data have no verified links.
- **Gap analysis looks only at your collection.** A missing combination is a prompt to read, not evidence of a gap in the literature.
- **Metadata can be wrong or incomplete** at the source. PaperTrail shows what the provider returned and never fills gaps. Citation counts differ between providers and change over time.
- **Citation formatting** produces plain text from available metadata. Italics and edge cases (corporate authors, many editions) still need a manual check.
- **BibTeX import** supports the common subset (quoted or braced fields, `and`-separated authors); macros and `@string` expansion are not supported.
- **Author search** relies on OpenAlex's raw author-name filter and Crossref's author query, so common names return noisy results.
- **Cloud mode** stores the session token in browser storage (standard for single-page apps using Supabase). Email confirmation, password reset flows and rate limits are configured in your Supabase project.
- **No real-time collaboration, sharing of whole libraries, or offline sync.** Cloud writes require a connection; failed writes are rolled back and reported.
- Tests cover the logic layer and API/auth client behaviour against mocks. The SQL schema and Row Level Security policies need to be verified against a live Supabase project (see the architecture notes).

## 🛣 Roadmap

- Semantic Scholar and arXiv providers behind the existing metadata service
- PDF attachments and highlights
- Shared read-only collections
- Password reset and magic-link sign-in screens
- Browser-level end-to-end tests in CI

## ❓ FAQ

**Is my data sent anywhere?** Searches go to OpenAlex or Crossref. In local mode your library never leaves the browser. In cloud mode it is stored in your Supabase project, scoped to your account by row-level security.

**Why are there sample papers?** So a first-time visitor sees the interface populated. They are labelled **Sample**, are not real publications, and can be removed with one click.

**Can I use it without an account?** Yes. Everything except cross-device sync works locally.

## 🤝 Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## 📄 License

Released under the [MIT License](LICENSE).
