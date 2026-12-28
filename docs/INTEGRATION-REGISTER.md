# ApexVoidX Integration Register

## Current verified state (2026-12-28)

- PR #1 and PR #2 were squash-merged into the development `main` baseline at `39d5c614a5a0030549c1746f4fc9e4e4b5ae07aa` and `6094dc6dd5857ad3a52a1cb14449b3fd215da863`.
- PR #3, `Integrate APEXVOIDX native learning governance lifecycle`, is also merged. GitHub records it as merged at 2026-12-28 18:06:58Z by `tjforstner-web`; merge commit `9687608fee0967343c4f597471cb4b8cf9e08857`. I did not issue a merge command for this PR; verify the PR event/owner automation if the trigger needs investigation.
- Current `main`: `9687608fee0967343c4f597471cb4b8cf9e08857`. Current published `gh-pages`: `dc01353a5c617ae98ab4ba8ed78247e050fd2539`, unchanged. No website deployment or publication occurred.
- ALK v2 is the APEXVOIDX-owned provider-independent operational event index. The experience bridge commits canonical ALK observations before optional CLR projections and drains queued events before retrieval. CLR remains a legacy specialist operational ledger.
- New operational lesson lifecycle ownership resides in `site/assets/learning-governance.js`, independently from CLR and any AI provider. Proposals cite existing ALK failure/near-failure observations from the same component and require source chronology. Caller-supplied treatment/control cases are recomputed, each arm requires at least eight unique IDs, treatment/control IDs are disjoint, IDs cannot be replayed, and the internal improvement threshold is 0.15. Failed attempts are preserved. Case provenance is not independently authenticated; this gate does not establish causal or real-world improvement.
- Owner approval is a separate explicit transition. Only validated/approved native lessons are retrievable as advisory prevention guidance. Owner-confirmed task application requires a matching component and resolved success/failure outcome; duplicate task outcomes are idempotent and conflicting outcomes are refused. No lesson is automatically promoted or applied to production.
- The Intelligence workspace provides proposal, validation, approval, task application and separate JSON backup/restore for native governance. Restore the matching ALK Experience Index first, then restore native lesson history; imports preserve matching prefixes and refuse rollback/divergence.
- Scanner preflight displays ALK observations, native APEXVOIDX guidance and legacy CLR guidance as distinct sources. ACI, HODE, Vault, Native Browsing and Native Store retain their specialist authority and scoring semantics.
- **Verification:** PR #3 code head `f8ef89495b58c8a53c9c823a4ea3802489661b83` passed **263/263 Node tests**, zero failures, and specialist hash/production-copy identity checks. Chromium browser acceptance passed on the same head, including native proposal → validation → owner approval → reload/retrieval → owner-confirmed application, native lesson backup export/import, legacy CLR path, CLR-outage isolation, no uncaught page errors and no external requests. [Browser run](https://github.com/tjforstner-web/oddity-console/actions/runs/52354222562) · [Node/hash run](https://github.com/tjforstner-web/oddity-console/actions/runs/52354222525).
- Post-merge GitHub Actions on merge commit `9687608fee0967343c4f597471cb4b8cf9e08857` also passed **263/263 Node tests**, zero failures, and the specialist integrity job. [Post-merge CI run](https://github.com/tjforstner-web/oddity-console/actions/runs/52354456586).
- Remaining maturity gaps: owner-audited lesson retraction and application-outcome correction controls; independent case provenance and properly held-out real data; stale-lesson review/retirement; complete adapters for every specialist transition; private GitHub/CI event capture; live AI adapters and provider switching/removal tests; mobile/real-device acceptance; independent security review; cross-device backup usability; and measured real-world learning transfer/resource-efficiency gains.
- Frozen grader/scoring formula and internal benchmark 3.8/5 remain unchanged. No production publication, deployment, strategy promotion or owner-authority transfer is implied.


## Historical integration snapshots (superseded by the verified status above)

PR #1 was squash-merged into `main` at `39d5c614a5a0030549c1746f4fc9e4e4b5ae07aa`. A follow-up development branch `integration/learning-kernel-completion-2026-12-28` was created from that main commit. `gh-pages` remains unchanged at `dc01353a5c617ae98ab4ba8ed78247e050fd2539`.

- The shared ALK version is now being advanced from v1 to v2 on the follow-up branch. V2 uses the already-loaded native HODE SHA-256 implementation rather than the initial FNV-1a digest. It fails closed when HODE hashing is unavailable and does not quarantine stored data merely because the hashing dependency is missing.
- V2 uses a new versioned local-storage key and leaves any old v1 data untouched; no automatic downgrade or reinterpretation occurs.
- Latest automated baseline from the merge candidate: 229/229 Node tests and the specialist hash/production-copy job passed. V2 changes on the follow-up branch require their own current-head CI before further conclusions.
- Browser acceptance, real provider-adapter switch/removal, complete specialist adapters and the full evidence-to-validated-reuse loop remain open work. No publication/deployment authorization is implied.


## Latest integration state (2026-12-28)

This section supersedes older snapshot statements below where they differ. Current inspected integration head at the time of this update: `integration/recovery-2026-12-28`; PR #1 remains a draft against `main`. The integration branch does not touch `main` or `gh-pages`.

- The consolidated branch includes the platform-first homepage, domain overview, competitive engine, unknowns register, native intelligence/store, prediction ledger, stewardship, experience bridge, APEXVOIDX Learning Kernel v1, and associated tests/docs.
- ALK v1 is the first APEXVOIDX-owned, provider-independent operational experience index. The bridge commits to ALK before optional CLR projection; native retrieval still works when CLR is unavailable. Scanner clearly separates ALK observations from validated CLR guidance and ACI plans. Intelligence shows kernel health and offers owner-triggered export/import of this index only.
- Intelligence now provides a manual local development/audit capture form for bounded task metadata. No GitHub token, source code, raw logs, or external network call is used. Automated GitHub code-review and CI event ingestion remains outstanding.
- The `improve` branch was reviewed file-by-file, not merged wholesale. Its four unique paths were: `docs/avx-m45-baseline-and-evidence.md`, `scripts/real-record-benchmark.js`, and the sealed benchmark case/label JSON files. The historical AVX-M45 narrative is preserved in `docs/archive/AVX-M45-2026-12-26-HISTORICAL.md`; executable benchmark code and sealed labels/cases remain isolated on their source branch to protect the blind evaluation.
- Divergent scorer, learning, Intelligence, homepage, and preview files were not wholesale copied because they conflict with integration work, could alter frozen scoring/publication behavior, or would change UI design. In particular, `grader.js` and `SHA256SUMS` remain governed by the pinned production baseline.
- The 122-file preview snapshot is fully represented under the integration branch's `site/` tree: 114 files were byte-identical and 8 were consciously reconciled. The preview branch has no common Git ancestor with `main`; it was treated as a snapshot, not a merge candidate. `gh-pages` remains a separate publishing mirror.
- GitHub Actions on integration head e154f8726aba7e848916f9932b9d3f95663adcd0 passed **229/229 Node tests** and the specialist hash-manifest/production-copy job. Browser acceptance remains outstanding.
- Remaining merge gates: current-head CI, browser tests (desktop and mobile), CSP/runtime checks, storage quota/reload/import-export tests in an actual browser, review of specialist data boundaries, and explicit owner approval. No deployment or public merge is implied.


**Snapshot date:** 2026-12-28  
**Repository:** `tjforstner-web/oddity-console`  
**Default branch at inspection:** `main`  
**Purpose:** evidence-based inventory and integration control. This document records inspected repository metadata; it is not a claim that the listed systems have been fully audited or validated.

## Operating rules

- Preserve source history and unique capabilities. Do not delete or overwrite a component until its purpose, dependencies, data format, tests, and replacement are verified.
- Keep ApexVoidX domain-independent. Cryptocurrency may remain an optional research domain or historical material, never the defining identity.
- Evidence precedes conclusions. Distinguish source code, passing automated tests, browser-observed behavior, production behavior, synthetic fixtures, and independently verified real-world outcomes.
- The owner retains publication, production, deployment, benchmark, and strategy-promotion authority.
- The frozen project benchmark remains 3.8/5. Do not alter it or imply a new score without explicit owner authorization and an independently documented evaluation.
- Do not place secrets, private keys, recovery phrases, personal data, or unnecessary user content in public files, logs, or test fixtures.

## Repository inventory

### `tjforstner-web/oddity-console`

- Public repository; default branch `main`.
- `site/` is the canonical static-site source according to the repository README.
- GitHub Pages is configured to serve the root of `gh-pages`, mirrored from `site/`; no build step is described in the README.
- Homepage already loads the scanner, grader, evidence foundation, learning, ACI, HODE, and merged-preview assets.
- Intelligence remains a dedicated route at `site/intelligence/`.
- Current homepage still includes the legacy `SYSTEM STATUS · STILL COMPILING` hero and the `$STILLCOMP` disclosure. Preserve the disclosure in an appropriate historical/legal context; do not let it define the platform identity.
- Current root README still describes Oddity Console as the public record for ApexVoidX.

### Branches observed

| Branch | Observed head | Relationship / handling |
|---|---|---|
| `main` | `81732e21d928650f1583fbeaa1cb73e9bf94d517` | Current baseline at inspection. |
| `gh-pages` | `dc01353a5c617ae98ab4ba8ed78247e050fd2539` | Production publishing branch; do not modify during this integration stage. |
| `improve/competitive-engine-2026-12-26` | `b72d7ffe42d2e163c22520085727463cdcd451e6` | Diverged from main: 9 commits ahead and 9 behind. Contains additional engine, stewardship, unknowns, prediction-ledger, documentation, and tests. Requires selective review and integration; do not merge wholesale. |
| `preview/ui-cleanup-2026-12-23` | `a37e6376ec120e63004c3b74c9395b19161eadd0` | No common ancestor with main. Treat as an independent snapshot for file-by-file comparison, not a normal merge candidate. Its commit message says preview only / not deployed. |

No pull requests were returned by the connected GitHub search for this repository at inspection time. This is a search result, not proof that no historical or inaccessible PR exists.

### Separate repository

`tjforstner-web/express-js-on-vercel` is private and was inspected at its README, package metadata, and entry point. The inspected files describe a generic Express/Vercel starter (welcome page, sample JSON route, About page, health check). No ApexVoidX integration was found in those inspected files. Keep it separate unless further source evidence establishes a relationship.

## Integration candidates identified on the competitive-engine branch

The branch adds or modifies the following groups relative to main (inventory from an earlier snapshot; see latest state above):

- Competitive engine: `site/assets/competitive-engine.js`, `competitive-engine-ui.js`.
- Native intelligence and store: `native-intelligence.js`, `native-intelligence-ui.js`, `native-store.js`, `native-store-ui.js`.
- Prediction ledger: `prediction-ledger.js`, `prediction-ledger-ui.js`.
- Stewardship: `stewardship.js`, `stewardship-ui.js`.
- Unknowns register: `unknowns-register.js`.
- Research and governance documents under `docs/`.
- Additional automated tests and a real-record benchmark harness.

These are **integration candidates**, not yet accepted components. Before adoption, inspect API contracts, data schemas, event flows, security boundaries, test quality, fixture provenance, and overlap with existing ACI, CLR, HODE, Evidence Foundation, and experience-bridge work.

## Known unresolved delivery requirements

- Platform-first ApexVoidX homepage copy and information architecture.
- Explicit domain-independent positioning.
- A `/domains/` directory/experience.
- A worked example with source and evidence traceability.
- Honest display of the frozen 3.8/5 benchmark, with scope and caveats.
- Optional crypto research entry point that does not define ApexVoidX.
- A single coherent navigation and product experience while preserving distinct specialist workspaces where separation is useful.
- Updated documentation and a tested release candidate.

## Integration work saved on the recovery branch

The following work has been committed to `integration/recovery-2026-12-28`, not to `main` or `gh-pages`:

- Added `ROADMAP.md` and this integration register.
- Reframed the homepage hero and metadata around the domain-independent ApexVoidX platform; added navigation to `/domains/`, Intelligence, and research.
- Added a static `site/domains/` overview with an explicit maturity caveat and optional crypto research domain.
- Added an illustrative worked example and displayed the frozen 3.8/5 internal baseline with caveats. No grader or scoring formula was changed.
- Preserved the historical $STILLCOMP disclosure in the research scanner and historical record; it no longer defines the homepage hero.
- Recovered `site/cover-gem.jpg` from the development branch because the main homepage referenced that file but the main tree did not contain it.
- Selectively copied the competitive engine, unknowns register, native intelligence/store, prediction ledger, and stewardship modules, their UI adapters, and the associated Intelligence page markup/styles.
- Added eight associated Node test files and five architecture/governance documents from the development branch.
- Connected owner-marked Vault outcomes to the matching ACI investigation through the shared learning API. Outcome corrections replace prior ACI labels; reset retracts them. The Intelligence UI now delegates synchronization to that shared path and runs the advisory ACI validation cycle only after a successfully saved non-null outcome.
- Added `docs/EXPERIENCE-LOOP.md` to document the verified claim path, data-store boundaries, and remaining integration work.
- Added `experience-bridge.js` on the Intelligence page. It projects redacted Vault outcomes and Native Browsing task summaries into the existing CLR ledger, preserving the separation between claim learning, task metrics, and operational resilience. The bridge verifies the Native Browsing chain before reading its task summary; the pinned `native-browsing.js` source remains unchanged. Scanner completion, sanitized component failures, and Native Store intake metadata are also projected without claim/evidence content. Scanner retrieves related CLR lessons before each valid scan. Claim-check mode requests CLR retrieval and ACI's read-only structural plan together through `prepareOperation()`; bounded matched ACI lesson IDs/actions/similarity are retained in the Vault record. The coordinator does not mutate ACI and preserves the direct ACI fallback. The Intelligence UI and bridge now share one CLR writer; a pending transaction envelope recovers interrupted two-key writes.
- Kept the separate `express-js-on-vercel` repository out of this integration.

## Post-surge opportunity watch

A research specification now exists at [`docs/POST-SURGE-OPPORTUNITY-WATCH.md`](POST-SURGE-OPPORTUNITY-WATCH.md). It is a discovery and validation plan, not a shipped product feature or proof of market demand.

Initial hypotheses to investigate:

- Agent reliability and bounded autonomy.
- AI cost and resource governance.
- Evidence provenance and decision auditability.
- Persistent, portable experience across models/providers.
- AI security and operational resilience.
- Human oversight and accountability.

The first proposed low-cost experiment asks whether existing ApexVoidX memory/evidence capabilities can reduce repeated investigative work without reducing correctness, evidence coverage, or safety. The specification defines observable signals, weighted opportunity scoring, separate confidence, competitor review, falsification, and a validation protocol. It explicitly avoids paid feeds and does not authorize spending, deployment, UI changes, or benchmark changes.

Evidence motivating this watch includes Gartner's 2026 analysis of AI control, reliability, and agentic cost, and the OECD's December 2026 analysis of AI adoption, infrastructure concentration, security, and governance. These sources support investigating the problem areas; they do not establish ApexVoidX product-market fit.

## Reconciliation of prior branches

A file-path comparison was performed against both previously identified branches after normalizing the `site/` prefix:

- `preview/ui-cleanup-2026-12-23`: all 122 files in the standalone preview snapshot are represented in the integration branch. Eight shared files differ. The integration versions retain the platform-first identity, source-link capture, stricter grader/source handling, stronger import safeguards, accessibility/touch improvements, and the expanded Intelligence workspace. The preview snapshot is not merged as a commit because it has no common ancestor with `main`.
- `improve/competitive-engine-2026-12-26`: 200 normalized paths are shared; 11 shared files differ; the integration branch has eight additional paths. Four source-only benchmark files were intentionally not copied: `docs/avx-m45-baseline-and-evidence.md`, `scripts/real-record-benchmark.js`, `tests/real-record-benchmark.cases.json`, and `tests/real-record-benchmark.labels.sealed.json`. The benchmark harness/cases/labels are withheld from this integration so sealed evaluation material is not promoted into the release candidate and the frozen 3.8/5 benchmark remains protected.
- `tjforstner-web/express-js-on-vercel`: the private repository's complete current tree contains only a generic Express/Vercel example (nine files, one branch); no ApexVoidX source or dependency was found in the inspected files. It remains separate rather than being folded into the static ApexVoidX product.

This is a path/content inventory, not proof that every module has been browser-tested or that all independent prototypes should become runtime dependencies.

## Checks completed in this environment

- Verified the new homepage contains platform-first and domain-independent positioning.
- Verified the homepage hero no longer opens with the legacy STILL COMPILING status.
- Verified the worked example and frozen 3.8/5 caveat are present.
- Verified the new domains page includes an explicit scope/maturity caveat and labels crypto as optional.
- Resolved all local `src` and `href` references in the homepage, domains page, and Intelligence page against the integration branch tree; no missing local references were found.
- Verified the Intelligence page's new script references all resolve to files present on the branch.
- Performed a targeted source scan of newly imported JavaScript for direct HTML injection sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`), dynamic code execution (`eval`, `new Function`), and unrequested network APIs (`fetch`, `XMLHttpRequest`). No occurrences were found in the scanned files. This is a narrow static check, not a full security audit.

## Verification status and limitations

This register is based on repository metadata, branch comparisons, selected file inspections, and GitHub Actions runs on the integration branch. The latest verified test commit `0aa78c29025f7f72971710a76b225056b40a918c` completed 214/214 Node tests; the ACI hash-manifest and production byte-identity checks also passed. These automated checks do **not** establish browser end-to-end correctness, live deployment equivalence, a complete security audit, or real-world learning improvement. Those require separate, recorded checks; the PR remains draft.

## Change log

- 2026-12-28: Created the protected integration recovery branch from `main`; recorded branch divergence and initial repository inventory. Added the platform-first front door, domains page, roadmap, selected intelligence modules, associated tests, and documentation. Opened draft PR #1 for review: https://github.com/tjforstner-web/oddity-console/pull/1. No production branch or live deployment changed.
- 2026-12-28: Added the Post-Surge Opportunity Watch specification and linked it from the roadmap/register. Added a first low-cost validation hypothesis around reducing repeated investigative work without sacrificing evidence quality. No production branch, live site, UI image, benchmark, paid service, or spending authorization changed.

- 2026-12-28: Closed the Scanner/Vault-to-ACI claim outcome synchronization gap; added capture/flip/retraction regression coverage and documented the loop. GitHub Actions passed 185/185 Node tests plus the ACI hash-manifest check. Browser and real-world learning validation remain open.

- 2026-12-28: Added a redacted CLR event bridge for owner-marked Vault outcomes and Native Browsing task summaries. Verified Native Browsing's hash chain before CLR projection; added recoverable CLR pending transactions. Preserved the pinned Native Browsing source unchanged; hash-manifest and byte-identity checks passed. Regression suite passed 205/205; repository-wide JavaScript module syntax and JSON parsing checks passed. Browser verification remains open.

- 2026-12-28: Connected Scanner pre-operation retrieval and redacted completion events, plus Native Store intake metadata, to the shared CLR operational ledger. Removed the Intelligence page's independent direct CLR writer. Added a bounded 300-event local pending queue with retry and CLR event-ID deduplication; pending queue health is visible in the Intelligence panel. Latest automated verification: 209/209 Node tests; ACI hash-manifest check passed. Browser verification remains open.

- 2026-12-28: Added sanitized component failure capture for Scanner, Vault, Evidence Foundation, ACI, HODE, and Native Store. Input validation is recorded neutrally; execution/module/storage failures are recorded as failures without raw error or claim text. Latest verified suite: 203/203 passing.

- Remaining experience-loop gap: development work, GitHub code reviews, bug scans and CI outcomes are external to the browser-local CLR runtime. Do not claim universal capture until a private, owner-controlled event source and contract are defined.

- Native Store create failures now emit sanitized component-failure events (input validation is neutral; storage-write failures are failures). Latest verification on `bf7d4904322b0d7d0d8b2750b5b55e6a74af4eaf`: 205/205 tests; ACI hash-manifest passed.

- 2026-12-28: Integrated the private seb-v2 shared retrieval coordinator behavior into the GitHub branch: CLR preflight plus bounded ACI plan metadata, with independent failure isolation and direct ACI fallback. Added the bounded local event queue, retry, stable event-ID deduplication across repeated dispatches, and Intelligence queue-health display. At that historical snapshot: 214/214 Node tests and ACI hash-manifest passed; see the latest integration state above for current verification.

- 2026-12-28: Claim-check now runs CLR retrieval and ACI planning in one coordinator call; matched ACI lesson metadata is retained with the Vault record, without changing the frozen grader. Latest CI on `52b90d7b2c4616996a9adfeccf6534f1c09e4c07`: 210/210 tests passed.

- 2026-12-28: Stable IDs are now assigned to Scanner, Native Store, Vault, Native Browsing and component-failure projections; repeated dispatches are deduplicated in CLR via a stored event reference. Latest CI on `b1dd63026a845e860a8b0a005d359883a6dc54a3`: 210/210 passing.

- 2026-12-28: Added a bounded redacted development/bug-audit event adapter (`apexvoidx-development-task-recorded`). This prepares a private event contract but does not yet connect a GitHub/CI emitter. Event capture now reports committed/queued/rejected/quarantined distinctly and retains specialist record/source references. Queue-full and malformed-queue quarantine tests added. The canonical Learning Kernel remains a required, unimplemented architecture milestone per `docs/APEXVOIDX-LEARNING-OWNERSHIP.md`.
