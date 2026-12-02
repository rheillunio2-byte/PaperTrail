<div align="center">

# PermitPath

**Plan. Prepare. Register. Comply. Grow.**

A source-backed guide to Philippine business permits, registrations and renewals.

HTML5 · CSS3 · Vanilla JavaScript · No build step · No backend · MIT

</div>

> **PermitPath is a preparation guide, not a government agency and not a legal determination.** It cannot file anything for you or read live government systems. Always confirm current requirements with the issuing agency and your LGU.

<div align="center">
<img src="images/01-welcome.png" width="92%" alt="PermitPath welcome page"/>
</div>

## What it does

| Area | What you get |
|---|---|
| **Permit Finder** | A short conditional questionnaire (location, structure, industry, operations, food, hazards, employees, premises) that builds a roadmap. Every item shows **why** it appears and a confidence label (Commonly required, May apply, Confirm with agency). Edit answers and regenerate any time. |
| **Permit directory** | 46 records across DTI/SEC/CDA, LGU permits, BIR, BFP, health, DENR-EMB, FDA, DOH, DOT, LTFRB/LTO, education, financial regulators, NTC, SSS/PhilHealth/Pag-IBIG, DOLE and incentives (BMBE, BOI, PEZA). Each has a 16-part guide: overview, who needs it, documents, step timeline, fees and timing *only if officially published*, renewal, common mistakes, sources, last-verified date. |
| **Local guide** | Cagayan de Oro City, labeled separately from national rules. The structure supports adding more LGUs (`data/src/<lgu>.json`). |
| **Dashboard** | Profile, compliance journey, status breakdown, next steps, upcoming dates, expired items, document health, activity. Nothing is marked complete until *you* record it. |
| **Application tracker** | Create applications per permit with reference numbers, submission/follow-up/inspection/approval/expiry dates, notes, deficiencies and attached documents; archive when done. Clearly **user-maintained**. |
| **Document center and vault** | Searchable list of commonly requested documents (what it proves, where to get it, which permits ask for it), reusable checklist, and a private vault with upload, preview, category, expiry tracking and permit association. |
| **Renewals** | Official-vs-your-own reminder distinction, list and calendar views, custom lead times, `.ics` export, opt-in browser notifications. |
| **Ask Permit** | A **rule-based** guide (labeled as such, not an AI model) that answers from the permit records, cites official sources, says whether guidance is national or local, asks follow-ups and declines to guess. |
| **Global search** | Press `/` or `Ctrl/Cmd+K`. Searches permits, agencies, documents, industries and local guides with synonym matching. |
| **Design** | Forest/ivory/champagne identity, light and dark themes, staggered entrances, animated progress, `prefers-reduced-motion` support, keyboard-accessible modals, responsive down to phones. |

<div align="center">
<img src="images/02-dashboard.png" width="46%" alt="Dashboard"/> <img src="images/03-roadmap.png" width="46%" alt="Roadmap"/>
<img src="images/04-directory.png" width="46%" alt="Directory"/> <img src="images/05-permit-guide.png" width="46%" alt="Permit guide"/>
<img src="images/06-local-guide-cdo.png" width="46%" alt="Cagayan de Oro local guide"/> <img src="images/08-reminders-dark.png" width="46%" alt="Renewals, dark mode"/>
</div>

(Screenshots use the clearly labeled demo workspace.)

## Run it

No install is needed. It is a static site.

```bash
cd PermitPath
npx serve .          # or: python3 -m http.server 8000
```

Open the printed address. Opening `index.html` directly also works in most browsers; serving over HTTP is recommended (IndexedDB, notifications).

## Project structure

```
PermitPath/
  index.html          app shell, icon sprite, search palette, Ask Permit drawer
  app.js              router, navigation, theme, search UI, assistant UI
  styles.css          design system (tokens, components, motion, dark mode, print)
  js/
    logic.js          pure: statuses, reminders, progress, expiry (unit-tested)
    roadmap.js        pure: questions, conditional rules, roadmap generation
    search.js         pure: index, ranking, directory filters
    assistant.js      pure: rule-based answers with citations
    ics.js            pure: calendar export
    core.js           storage, IndexedDB file store, modal, toast, shared UI helpers
    views-*.js        page views (home/dashboard, wizard/roadmap, directory, manage)
  data/
    src/*.json        EDIT HERE: permits, agencies, documents, industries, cdo, SCHEMA.md
    build.mjs         merges src -> permits.js (browser) + permits.json (tests)
    permits.js        generated
  tests/              unit, end-to-end and link-check scripts
  vercel.json         headers for static hosting
```

## Permit data and source methodology

Read `data/src/SCHEMA.md` before editing data. Rules the data follows:

1. Official agency sources first (`.gov.ph`, agency sites). Blogs and commercial guides are not sources.
2. Fees, processing times, form numbers, exemptions and legal citations are **`null` unless an official page supports them**. Nothing is invented; the UI then says "Confirm current requirements with the issuing agency."
3. Every record carries `verification` (`verified` / `partial` / `unverified`), `lastVerified`, and a source list with a per-link status (`ok` / `unreachable` / `unverified`). The UI shows these.
4. Local rules live in separate LGU files and are never applied to other cities.

To update a permit: edit its JSON in `data/src/`, then `npm run build:data` (or `node data/build.mjs`). The build fails on duplicate ids, broken `related` links, records without sources, and documents that reference unknown permits.

**Current state of the data (generated 2026-11-30):** 46 permit records; 5 verified, 30 partly verified, 11 flagged unverified. Partly verified means the structure is well known but not every detail was confirmed on an official page. Treat all records as a starting point and verify with the agency.

## Testing

```bash
node data/build.mjs && node --test tests/unit.test.mjs     # 17 unit tests, no dependencies
npm i -D playwright && npx playwright install chromium      # once, for e2e
node tests/e2e.mjs                                          # 14 browser checks
node tests/check-links.mjs                                  # run locally: checks every source URL
```

Covered: data integrity, conditional rules (an online seller is not told it needs an ECC or wastewater permit; employer items appear only with employees), search, filters, reminders, ICS, assistant citations and refusals, all routes, wizard to roadmap, application create/persist, document upload/delete, demo-data separation, focus trap, theme persistence, mobile overflow and reduced motion.

## Privacy and storage

All data stays in your browser: `localStorage` for records, `IndexedDB` for uploaded files. **Nothing is uploaded and there is no cloud sync or login.** Clearing site data or switching browsers loses it. Use a private device for sensitive documents. Demo data lives in a separate namespace and is labeled everywhere.

## Deployment (Vercel)

Import the repo, and set **Root Directory** to `PermitPath`. Framework preset: *Other*. No build command, output directory `.`. No environment variables are required.

## Known limitations

- No government integration: application statuses are what you enter.
- No accounts, cloud storage or sync. A Supabase backend (auth, private storage with row-level security, per-user business profiles) is the natural next step; it would need `SUPABASE_URL` and `SUPABASE_ANON_KEY` configured and is intentionally not required today.
- Ask Permit is rule-based and limited to the permit records. It is not an AI model. A real model would need a server-side key and retrieval over these records with required citations.
- Only Cagayan de Oro City has a local guide. Its Citizen's Charter details, fees and processing times could not be confirmed from official pages and are marked as such.
- 11 records are flagged unverified and many official links were unreachable during research; each is marked in the UI. Run `check-links.mjs` periodically.
- Fonts load from Google Fonts; sample photos load from Unsplash. The app degrades gracefully if either is blocked.

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md). MIT licensed, see [LICENSE](LICENSE).
