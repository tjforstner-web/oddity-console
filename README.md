# ApexVoidX™ — Oddity Console

ApexVoidX is an independent, model-agnostic **Intelligence Efficiency Engine**: it helps people investigate, preserve and evaluate evidence, and make more reliable decisions with less unnecessary work. Its governing method is to define claims precisely, trace evidence and provenance, seek independent support and contradiction, preserve uncertainty, and evaluate outcomes without manufacturing certainty. AI providers are optional, replaceable reasoning interfaces. The native `NullAdapter` is the offline default; a bounded `ModelAdapter` wrapper enforces registration, AI/egress permissions, per-request owner approval, bounded input and timeout, and result trust labels. **No concrete external provider or trusted local runtime is connected.** Provider output remains untrusted candidate material and cannot become evidence, change a grade, or publish a record. ApexVoidX owns its canonical operational memory and evidence records independently of any AI provider. Oddity Console is ApexVoidX's public-facing web experience and research record.

The static site source is `site/`; GitHub Pages serves the root of the `gh-pages` branch. The documented publishing model mirrors `site/` to `gh-pages` with no build step. This repository includes capabilities at different maturity levels; documentation or a user interface does not by itself prove production readiness or real-world effectiveness.

## Homepage scanner

The homepage at `site/index.html` contains the Oddity Scanner drawer. `site/assets/console.js` implements its five modes, local telemetry, status-log lookup, and browser-local history. History can be exported to or imported from JSON and cleared from the drawer.

X modes create public X search links; they do not scrape X or claim access to private data. Copycat checks compare text only with the bundled `site/data/status-log.json` records. Neither feature verifies tokens, contracts, or investment claims. **$STILLCOMP has not launched and no contract exists.**

The old `/scanner/` URL redirects to the integrated homepage. Its previous standalone scanner scripts are no longer part of the site.

## Oddity Intelligence (Beta)

The dedicated `site/intelligence/` page displays Signals, Narratives, and Watchlist entries loaded from `site/data/intelligence-signals.json`. `site/assets/intelligence.js` validates and renders the JSON using text nodes; `site/assets/intelligence.css` extends the existing console styles. Entries are research observations, not verified claims or financial advice.

Use the Intelligence page's Add Signal form to capture a topic, observation, source URL, strength, category, and tags. New records default to Draft / unpublished and are stored in this browser's localStorage. Promote to Published is also a local change. Export JSON to review and replace `site/data/intelligence-signals.json` when ready to publish; importing JSON merges records into the local collection. GitHub Pages cannot write back to repository files from a visitor's browser.

## APEXVOIDX-owned learning

The native `site/assets/learning-kernel.js` (ALK v2) owns a browser-local index of bounded, redacted operational experience records. It requires no AI provider, API key, network connection, or paid service. The shared `experience-bridge.js` writes each captured experience to this kernel before attempting its secondary CLR operational-ledger projection. Scanner preflight can retrieve prior experience observations and advisory prevention guidance from the native APEXVOIDX learning-governance ledger, separately from legacy CLR lessons and ACI claim-investigation policies. ACI investigation references and owner-labelled outcome corrections/retractions are indexed only after the ACI store is reloaded and checked; HODE decision references are indexed only after the decision is found in the saved Vault entry and its SHA-256 trace is re-verified.

The Intelligence workspace also provides a manual, browser-local development/audit capture form for bounded owner-reported task metadata; those entries are not automatically attested by GitHub Actions. The form can optionally record an owner-confirmed application of an existing validated/approved native APEXVOIDX lesson or legacy CLR lesson to a resolved same-component task outcome; native lesson applications are retained in native governance, legacy applications remain in CLR, and ALK indexes bounded metadata. Repeated identical task references are deduplicated, and changed outcomes are never overwritten: the separate correction form requires an owner-confirmed reason and appends an auditable correction record. A second owner control can retract proposed, validated or approved native lessons; retracted lessons immediately disappear from guidance retrieval while their history remains intact. These records are operational feedback, not independent claim verification or lesson promotion. The separate native `site/assets/learning-governance.js` ledger owns new operational prevention lessons independently of CLR and all AI providers. Governance v2 uses a new browser-storage key; v1 data remains byte-for-byte in its original key and is read without destructive migration. The first new write creates a v2 append-only chain. Lessons are proposed only from retained ALK failure/near-failure observations from the same component. The internal comparison gate recomputes raw caller-supplied treatment/control outcomes (at least eight unique cases per arm, no case-ID replay, minimum 0.15 improvement); failed attempts are retained. Caller-supplied outcomes are not independently authenticated, and this gate is not proof of causality, statistical significance, or real-world transfer. Explicit owner approval is required before a lesson is labelled approved. Validated/approved guidance is advisory; task application requires explicit owner confirmation, matching component, and a resolved success/failure outcome.

The Intelligence page supports separate JSON export/restore for native lesson history and ALK experience events. On another browser profile, restore the matching ALK Experience Index first, then import the lesson history so its source references can be verified. Imports preserve local history prefixes and refuse rollback/divergent histories. Backups remain local unless the owner explicitly exports them.

The Learning Kernel exposes a mediated, read-only provider context projection. Remote provider reads require AI-call, kernel-memory-read and explicit egress authorization; caller-supplied `local: true` or other locality hints do not bypass egress. Universal Runtime defaults to the exact offline `NullAdapter` (no network and no memory access). The bounded `ModelAdapter` wrapper requires a registered provider, AI and egress grants, and per-request owner approval; it rechecks registration and grants after asynchronous approval, during an active request, and immediately before accepting a result. Revocation requests cancellation and rejects the result, but cancellation is best-effort. Provider output remains untrusted and has no grading or publication effect. No concrete external model or trusted host-attested local runtime is connected. The wrapper is same-origin page code, not a sandbox against compromised first-party JavaScript; independent isolation review and real provider substitution remain release gates.

This is the first operational layer, **not yet the complete learning system**. ACI, CLR, HODE, Vault/calibration, and Native Browsing retain their specialist records and scoring semantics. Not every specialist store, external development task, code review, or CI event is yet connected through a common lifecycle. The Intelligence page has separate export/import controls for ALK operational experience and the native lesson-governance ledger; specialist source records must still be backed up separately. When restoring on a new browser profile, restore the matching ALK Experience Index first, then import native lesson history so its source-event references can be re-verified. Both histories are browser-profile-local until explicitly exported. The index is browser-profile-local. ALK v2 uses HODE's native offline SHA-256 hash chain for tamper evidence; it is not a digital signature or proof of truth. Legacy v1 data is left untouched under its old key. No provider owns or stores APEXVOIDX canonical learning. The service worker caches only a bounded set of same-origin static shell resources so the core pages can reopen offline; user memory remains in localStorage/IndexedDB and external API responses are never cached.

## Site files

| Path | Purpose |
|---|---|
| `site/index.html` | Homepage, hero, scanner drawer, and navigation |
| `site/assets/console.css` | Homepage and scanner styles |
| `site/assets/console.js` | Navigation, scanner modes, telemetry, and history |
| `site/assets/learning-kernel.js` | Provider-independent APEXVOIDX operational experience index (ALK v2) |
| `site/assets/evidence-foundation.js`, `site/assets/scanner-evidence-capture.js`, `site/assets/evidence-graph.js` | Validated claim/evidence capture, provenance graph and explicit uncertainty |
| `site/assets/vault-event-store.js` | Append-only local Vault event persistence for the core claim workflow |
| `site/assets/native-store.js`, `site/assets/native-store-ui.js` | Offline-native investigation records, SHA-256 integrity and owner-controlled recovery (Experimental) |
| `site/assets/native-evaluation.js`, `site/assets/model-adapter.js` | Independent-evaluation protocol and optional, permission-gated model adapter contract (Experimental) |
| `site/assets/learning-governance.js` | Versioned append-only APEXVOIDX native operational lesson proposals, validation, owner approval, owner retraction, application recording/correction |
| `site/assets/experience-bridge.js`, `site/assets/resilience.js` | Redacted event capture, local queue/recovery, and specialist CLR projection |
| `site/assets/github-ci-import.js` | Owner-clicked, tokenless read-only import of up to 20 completed public GitHub Actions run summaries into local ALK memory |
| `site/assets/offline-shell.js`, `site/sw.js` | Bounded, same-origin static shell cache for root, Scanner and Intelligence offline reopen; user data and external API responses excluded |
| `site/data/status-log.json` | Searchable public status-log records |
| `site/intelligence/` | Oddity Intelligence (Beta) research workspace |
| `site/domains/` | Domain-independent research domains overview |
| `site/data/intelligence-signals.json` | JSON-backed Signals, Narratives, and Watchlist entries |
| `site/assets/intelligence.js`, `site/assets/intelligence.css` | Intelligence data rendering and page styles |
| `site/assets/competitive-engine.js`, `site/assets/unknowns-register.js` | Claim/evidence analysis and explicit unknown tracking |
| `site/assets/prediction-ledger.js`, `site/assets/stewardship.js` | Lock-before-resolution records and owner-governed continuity safeguards |
| `site/scanner/index.html` | Redirect to the homepage scanner |
| `site/media/` | ApexVoidX marks and hero art |
| `site/log/`, `site/story/`, `site/disclosure/`, `site/faq/`, `site/projects/` | Static site sections |
| `site/` | Complete static publish artifact |

## Quick product demo

See [docs/DEMO.md](docs/DEMO.md) for a five-minute local **Claim → Evidence → Grade → Vault** walkthrough. It uses an owner-inspected public source and exact passage, keeps source authentication limits visible, and does not claim factual verification, real-world learning improvement, or production deployment.

## Run locally

Node.js 22 or newer is required. From PowerShell or a terminal:

```powershell
npm ci
npm run dev
```

Open `http://127.0.0.1:8080/`. To use another port in PowerShell: `$env:PORT=8081; npm run dev`. The included server serves only the `site/` directory and includes traversal, symlink, method, and MIME handling.

## Preview and checks

From the repository root:

```sh
python3 -m http.server 8080 --directory site
```

Open <http://localhost:8080/>. The scanner loads its status data from the relative path `data/status-log.json`.

Run the existing story-counter check with `node scripts/test-counter.mjs`. Check scanner JavaScript syntax with `node --check site/assets/console.js` and validate the status data with `python3 -m json.tool site/data/status-log.json`.

## Development toolchain and CI

The repository uses Node.js 22 or newer for development and automated tests. The default local version line is 26 (see `.nvmrc`). CI runs the full Node test suite on Node.js 22, 24, and 26; these are supported LTS release lines at the time of this update. The browser acceptance workflow uses Node.js 26 and a lockfile-pinned Playwright dependency.

From the repository root:

```sh
npm ci
npm test
npx playwright install chromium
npm run test:browser
```

The browser acceptance test serves the candidate `site/` directory locally and uses isolated browser storage and synthetic fixtures. It does not publish the site or write to the owner's browser profile. GitHub Actions dependencies are pinned to immutable commit SHAs, and Dependabot checks npm and GitHub Actions updates weekly. Review update pull requests and require the full regression/browser checks before merging. The candidate source is verified separately by `SOURCE-SHA256SUMS`; the existing `SHA256SUMS` remains the immutable manifest for the currently released `gh-pages` specialist assets. This lets development changes be tested without silently changing the production baseline.

## Publishing

`site/` is the canonical source. To update the current GitHub Pages deployment, mirror its contents to the root of `gh-pages` and confirm the Pages build-and-deployment Actions run succeeds. Keep the two trees in sync; the repository-root `index.html` is not the Pages entry point.

Never publish private keys, recovery phrases, or full user wallet addresses. Do not promise token prices or returns. Optional asset-related research is informational only, not investment advice; individual projects may lack durable utility, and buyers may lose their entire purchase.
