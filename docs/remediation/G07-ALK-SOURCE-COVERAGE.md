# G-07 — ALK source coverage and outcome map

**Status: IMPLEMENTED — EXACT-HEAD AUTOMATED ACCEPTANCE PASS (2026-12-30).** The bounded V1 source-to-ALK coverage scope is complete on this isolated candidate. The explicit exclusions below remain intentionally uncovered; this is not a claim of universal event capture or production readiness.

This inventory defines where the ApexVoidX Learning Kernel (ALK) receives operational observations. It is a source-to-event map, not a claim that every browser write, every third-party service, or every item in the separate Research Archive is observed.

## Capture contract

The specialist store or authoritative module remains the source of truth. An accepted bounded observation is placed on the Experience Bridge queue; the Core bridge verifies/captures it in ALK, then mirrors it into CLR with a stable evidence reference. Failed CLR commits remain queued for retry; the Learning Kernel remains the canonical operational index. The Intelligence-only adapter uses the active Core bridge capture path rather than a second independent writer. ALK receives component, fixed operation/category, outcome class, approved status vocabulary, and bounded counts/timestamps only. It must not receive claim/evidence text, prompts, source URLs, credentials, raw storage bytes, raw recovery packages, arbitrary exception messages, or user-entered content.

- **Success** means the emitting module reports that its own persistence/operation completed. It does not establish the truth of a claim, the quality of evidence, independent verification, or successful download to a user's external filesystem.
- **Failure** means an explicit operation/persistence failure or a recognized runtime/module failure.
- **Neutral** means a lifecycle observation, owner-aborted action, stop/refusal, or an owner-labelled outcome that ALK must not reinterpret as independently verified truth.
- ALK capture is best-effort. If ALK itself is unavailable, full, or corrupt, the specialist operation remains authoritative and the UI/queue reports the failure; ALK cannot create a trustworthy self-witness while its own persistence is unavailable.
- The candidate hash chain remains tamper-evident rather than cryptographic authentication. A successful projection is not an independent verifier.

## Source-to-ALK map

| Source / operation | Projection path | Outcome / boundaries |
|---|---|---|
| Scanner claim/scan operation | console.js → Core `experience-bridge.js` → ALK | Neutral operational observation with mode, timestamp and result count; no query or result text. |
| Scanner history import/export/clear | console.js → active Core Experience Bridge `capture()` call | Success/failure/aborted plus counts; history records remain in Scanner storage. |
| Native Store create | native-store-ui.js → apexvoidx-native-store-recorded-g07 → optional adapter | Neutral. Native Store ID (which contains a title slug) and free-form provenance source are intentionally omitted from ALK. |
| Native Store backup and recovery | native-store-ui.js → specialist operation events (native-store) | Export, raw preservation, recovery confirmation, package validation, restore preparation/commit, and start-empty are represented with counts/status only. |
| Vault claim filed and outcome | console.js commits claim-filed to the append-only Vault event store, then records a redacted `oddity-vault` event; learning.js emits owner-labelled outcome events | Filed claims are indexed only after the Vault journal commit, with a stable event ID and fixed operation description only; claim/evidence/source text stays in the Vault. Owner-labelled outcomes remain neutral; Vault stays authoritative. |
| Vault import/export | intelligence.js → specialist operation events (vault-store) | Verified export and import success/failure plus counts. Projection replay is not duplicated into ALK. |
| ACI investigation/outcome | Scanner → apexvoidx-aci-investigation-recorded / apexvoidx-aci-outcome-recorded | Action labels, counts and owner-entered outcome status only; ACI remains authoritative for claim-learning semantics. |
| HODE decision trace | Scanner → apexvoidx-hode-decision-recorded | Only verified trace/status metadata; original claim and evidence remain in their owner store. |
| Development, bug, audit, evaluation and operational tasks | Intelligence development/audit capture → Core `experience-bridge.js` → ALK | Owner-entered task metadata is bounded and redacted; this is not automatic ingestion of arbitrary source code, CI logs or credentials. |
| Component/module failures | Module loader, Native Browsing, Native Store and GitHub CI importer → apexvoidx-component-failure | Closed component-specific phase and failure-class allowlists; raw exception text and stack traces are excluded. Lazy Advanced/Experimental load failures now pass the bridge allowlist. |
| Native Browsing task completion/refusal/runner failure | native-browsing.js → apexvoidx-native-browsing-finalized-g07 and component-failure events → optional adapter | Final task status, action/evidence counts and normalized stop reason only; task content, evidence and URLs remain in Native Browsing. |
| Owner recovery-package operations | recovery-package.js → apexvoidx-recovery-operation-recorded | Logical/raw export, preservation export and terminal restore success/refusal are captured with fixed status and bounded counts; raw packages remain local. Validation and successful pre-restore safety-copy preparation are deliberately UI-only: writing to ALK/CLR at that point would mutate the state being validated/restored and can correctly trip the append-only rollback guard. |
| Learning governance | Native governance bridge methods plus Intelligence backup import/export events | Propose/validate/approve/retract/application events remain separately governed; export/import events contain counts only. |
| GitHub Actions run summaries | Owner-triggered github-ci-import.js → capture for each eligible public workflow run | Stable run IDs, branch/workflow/attempt/conclusion metadata only; no source, artifact, comment or log ingestion. Import request/capture failures now produce a redacted component-failure observation. |
| Unknowns Register | competitive-engine-ui.js → specialist operation events (unknowns-register) | Assess/resolve/export success/failure with counts only; propositions and evidence stay in its own store. |
| Prediction Ledger | prediction-ledger-ui.js → specialist operation events (prediction-ledger) | Lock/import/export success/failure with counts only; proposition, resolution, sources and evidence stay in the ledger. |
| Intelligence signals | intelligence.js → specialist operation events (intelligence-signals) | Draft-save/promote/import/export success/failure; owner-cancelled promotion is neutral; signal text and URLs stay in the signal store. |
| ODI / PEL / ACS / IME strategy memories | beyond-frontier.js, possibility.js, superstructure.js, multiplication.js persist functions → specialist operation events | Each storage commit reports save success/failure and record count only. Strategy candidates, prompts, evidence, lineage and representations remain in each specialist store. |

## Explicit exclusions and limits

1. **Owner Recovery preflight:** package validation and the successful safety-copy preparation are not written to ALK/CLR before a restore commit. The recovery package includes those stores; an ALK event at preflight would advance the target ledger before importing the source history, causing a legitimate rollback refusal or invalidating the safety-copy fingerprint. The UI reports these preflight states; only terminal restore success/refusal is indexed after the transaction. Native Store's separate repair workflow remains indexed because it restores the specialist Native Store data, not the whole managed recovery set.
2. **Separate Research Archive:** site/research/ is a distinct Experimental workspace with its own site/research/js/store.js and no Core Experience Bridge/ALK runtime. Its local records are deliberately not projected into Core ALK. No claim of coverage is made for that separate origin or store.
3. **ALK/CLR self-import/export:** ALK's own import/export changes its canonical ledger. A second event appended through a potentially stale in-memory kernel would be misleading and could create self-referential or ordering problems. The transfer's verified result is surfaced by the existing UI; no separate self-event is claimed.
4. **Unavailable/disconnected providers:** no external AI provider or trusted host-attested local model adapter is connected in this V1 candidate. Provider-internal operations are not monitorable; no coverage claim is made for a disconnected model.
5. **No recursive guarantee:** an event cannot be durably observed by ALK when ALK storage itself is unavailable, full or corrupt. Existing bridge queue and status paths can retain a retry/projection where available, but cannot replace independent backup or repair.
6. **Not every internal action is a separate event:** for example, Native Browsing emits a task-level completion/failure summary rather than copying every search/extract action into ALK. A source store's append-only record remains the detailed history.
7. **No automatic promotion or publication:** these observations do not change grades, confidence, publication, owner approval, strategy promotion or production state.

## Exact-head verification — PASS

Verified candidate head: `04b1db27659323e492da7244168de506fd7bcdf7`.

- Node 22: **387 tests, 381 passed, 0 failed, 6 intentional TODOs**.
- Node 24: **387 tests, 381 passed, 0 failed, 6 intentional TODOs**.
- Node 26: **387 tests, 381 passed, 0 failed, 6 intentional TODOs**.
- Candidate `SOURCE-SHA256SUMS` check: **PASS**.
- Chromium browser acceptance: **PASS**, including the homepage byte budget, lazy module failure, redacted specialist operations, committed Vault claim indexing, Native Store and Owner Recovery paths, transfers, and all four strategy-memory stores.
- Responsive before/after screenshot artifact upload: **PASS**.
- Source/writer reconciliation: reviewed the first-party Core/Advanced/Experimental local-storage owners and canonical operation entrypoints against this map; the Research Archive, ALK/CLR self-transfer, disconnected providers, and Owner Recovery preflight remain explicit exclusions rather than implied coverage.

**Candidate-level G-07 engineering scope is complete within these documented boundaries.** This does not authorize merge, deployment, production release, strategy promotion, provider activation, grader change, or benchmark change. WP-01 remains BLOCKED — RULESET NOT VERIFIED.
