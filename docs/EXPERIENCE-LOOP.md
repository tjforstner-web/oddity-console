# ApexVoidX Experience Loop

**Status snapshot:** 2026-12-28  
**Branch:** `integration/recovery-2026-12-28`  
**Purpose:** describe the verified claim-learning loop, distinguish specialist ledgers, and prevent documentation from overstating integration. This adapter is not the canonical Learning Kernel required by the [APEXVOIDX Learning Ownership Contract](APEXVOIDX-LEARNING-OWNERSHIP.md).

## Canonical claim path

1. **Capture — Oddity Scanner.** Before each valid Scanner operation, the shared CLR ledger retrieves related operational lessons and records a preflight; this is advisory and does not change the selected mode or grade. After local history is saved, a redacted completion event records mode and result count without query text. A claim-check filing creates a Vault entry. The frozen grader produces the initial estimate. Evidence Foundation records the claim and explicitly leaves uncaptured sources, passages, and counter-searches unknown. ACI stores a structural investigation signature and hashes; HODE stores a decision trace. For claim-check mode, the shared `prepareOperation()` coordinator obtains CLR retrieval and the ACI structural plan together. The bounded ACI lesson IDs/actions/similarity and plan reason are retained in the Vault record. ACI is advisory and does not change the grade.
2. **Owner outcome — Oddity Intelligence.** The owner marks the Vault entry held, failed, or reset. `OddityLearning.recordOutcome` first saves the Vault and calibration state. It then finds the matching ACI investigation by exact record ID. It sends the original score and observed outcome to ACI, or retracts the ACI outcome on reset. It does not create an ACI outcome when no matching investigation exists.
3. **Learning — ACI.** ACI derives outcome signals and labels from the retained investigation and owner-marked result. A corrected outcome replaces the prior outcome and triggers strategy-support re-evaluation. Retraction removes the outcome and re-evaluates affected applied strategies.
4. **Validation — ACI cycle.** After a successfully saved non-null outcome, the Intelligence UI runs the ACI cycle. It uses retained labelled cases, requires sufficient training and fresh holdout data, compares candidate behavior with fixed and sham policies, and applies only strategies that pass its gates. Insufficient data defers application. Harm monitoring and outcome retraction can revert strategies.
5. **Reuse — next investigation.** The Scanner asks ACI for a plan using structural features. Verified eligible lessons may alter the recommended investigative action. ACI does not supply a probability grade, publish a claim, or bypass the owner.

## Persistence and separation of responsibilities

- Vault and calibration: `oddity-intelligence-vault-v1` and `oddity-learning-v1`.
- ACI experience: `apexvoidx.aci.v1`. Claim/context identity is retained as hashes in ACI events, not copied claim text.
- Evidence Foundation: structured claim/evidence record; it does not turn missing source capture into corroboration.
- HODE: evidence-to-decision trace and cross-mission analysis.
- Native Browsing: separate append-only operational evidence/task ledger with pre-registered task predictions and task-only outcome metrics. Those metrics are not claim grades or governed claim Brier. Its pinned source file remains unchanged by this integration.
- CLR: the shared advisory resilience/operational ledger. `experience-bridge.js` receives redacted Scanner completions, Native Store intake metadata, Vault outcomes, and Native Browsing finalization events, then persists them through one chain- and pin-verified path. Scanner query text, claim text, source URLs, and evidence passages are omitted. Native Store claim/evidence content remains in its own store. Native Browsing summaries are read only after its own migration and hash-chain verification succeed, with matching event ledger length and status; its pinned source remains unchanged. Vault outcomes, Scanner completions, Native Store intake, and Native Browsing task summaries use `outcome: neutral`; sanitized module exceptions and storage-write failures use `failure`, while input-validation failures remain neutral. This avoids treating claim truth or task status as platform success. CLR session initialization and event writes now share the same recoverable transaction path; the Intelligence UI no longer writes the ledger directly. A bounded 300-event browser-local pending queue retains events when CLR is unavailable and retries with stable event-ID deduplication. Capture results distinguish `committed`, `queued`, `rejected`, and `quarantined`; full/corrupt queue health is shown in the Intelligence panel. Event envelopes preserve specialist record/source references without copying claim bodies.
- The bridge also accepts a redacted development/bug-audit event (`apexvoidx-development-task-recorded`) with bounded task ID/type/status/test counts/source reference. This is an adapter contract only; no private GitHub/CI emitter is connected yet.
- Native Store, prediction ledger, stewardship, competitive engine, and unknowns register remain specialist modules with their own data contracts. Their presence on the Intelligence page does not by itself prove that every module participates in one shared learning loop.

## Verified in this integration

- The Scanner records an ACI investigation for claim-check filings.
- Vault outcome marking now synchronizes to the matching ACI investigation from the shared learning API.
- A correction replaces the matching ACI outcome; reset retracts it.
- The Intelligence UI delegates synchronization to the shared learning API and starts the advisory ACI cycle after a saved non-null outcome.
- Redacted Scanner completion and sanitized component failures, Native Store intake, Vault outcomes, and verified Native Browsing summaries are projected into the existing CLR ledger; Scanner retrieves related CLR lessons before each valid operation. For claim-check operations, the shared `prepareOperation()` coordinator requests CLR retrieval and ACI's structural plan together. It returns bounded ACI plan metadata and matched lesson IDs, which are retained in the Vault record, without mutating ACI; the Scanner retains its direct ACI fallback if the coordinator is unavailable. Other Scanner modes perform CLR-only preflight. Scanner validation failures are recorded neutrally; component exceptions and storage-write failures are recorded as failures without raw error text. The pinned Native Browsing source remains byte-identical to its production counterpart.
- Intelligence session initialization and all bridge writes use the same recoverable CLR transaction owner; interrupted two-key writes replay from a verified pending envelope.
- CLR persistence verifies its chain and pinned head before appending; corrupt/forked state is preserved in quarantine rather than overwritten. A pending transaction envelope makes interrupted two-key local-storage writes recoverable on the next operation.
- Regression coverage exercises ACI capture/correction/retraction, shared CLR/ACI preflight and failure isolation, redacted Scanner and Native Store event capture, sanitized component failures, bounded queue retention/retry/deduplication/full rejection/quarantine, development/bug-audit event validation, Native Browsing chain verification, CLR tamper quarantine, interrupted-write recovery, and single-writer session initialization. Repository-wide JavaScript module syntax and JSON parsing checks also pass.
- GitHub Actions on the latest verified source/test commit reports 214/214 Node tests passing and the ACI hash-manifest check passing.

## Remaining work before claiming a fully unified platform

1. **Browser verification:** test real desktop/mobile interactions, the Vault and Native Browsing event wiring, storage quota failures, reload/restart persistence, import/export, and reset/flip behavior. Node tests do not establish browser correctness.
2. **External development/audit events:** the bridge now accepts a bounded development/bug-audit event, but GitHub development tasks, code reviews, bug scans, and CI outcomes are not yet automatically emitted into the browser-local CLR queue. Define and test a private, owner-controlled emitter before claiming every development operation is learned.
3. **Native Store relationship:** decide whether it is a user-facing case notebook, a separate evidence store, or a migration source. Do not silently merge its records into ACI or CLR.
4. **Experience retrieval:** determine whether and how validated operational CLR lessons should be applied beyond retrieval-before-operation, with measurable safeguards and without duplicating ACI claim-policy learning or treating operational metrics as claim truth.
5. **Real-world validation:** measure learning transfer, evidence coverage, error reduction, and resource savings on properly held-out real tasks. Synthetic tests are mechanism checks only.
6. **Release review:** resolve remaining architecture/security issues and obtain owner approval before marking the PR ready, merging to `main`, or deploying to `gh-pages`.

## Invariants

- The grader formula and frozen 3.8/5 benchmark are unchanged.
- ACI actions are advisory; they do not alter the initial grade, confidence, or publication state.
- Synthetic/controlled tests are not evidence of real-world learning improvement.
- No automatic publication, production deployment, strategy promotion outside ACI's own validated policy gates, or owner-authority transfer is implied.
- Missing data remains unknown. Imported or restored state remains subject to the modules' quarantine and validation rules.
