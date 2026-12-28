# ApexVoidX Experience Loop

**Status snapshot:** 2026-12-28  
**Branch:** `integration/learning-lifecycle-2026-12-28`  
**Purpose:** describe the verified claim-learning loop, distinguish specialist ledgers, and prevent documentation from overstating integration. ALK v2 now provides the first APEXVOIDX-owned event-index layer; it is not yet the complete Learning Kernel lifecycle required by the [APEXVOIDX Learning Ownership Contract](APEXVOIDX-LEARNING-OWNERSHIP.md).

## APEXVOIDX-owned event index (ALK v2)

### Specialist references now indexed

- When Scanner files a claim-check, ACI's investigation capture must report `persisted === true` before a redacted reference event is sent to ALK. The event contains the record ID, allowed ACI action, and count of applied strategy IDs only; claim text, structural context and strategy content remain in ACI.
- HODE decision references are projected only after `verifyDecisionRecord()` confirms the SHA-256 trace. ALK receives the record/decision identifiers, trace digest, evidence-status and counter-evidence-status labels. Claim text, claim digest, source labels, source URLs and evidence passages are excluded.
- Both specialist reference events are neutral operational observations. They do not assert the claim was true, that the grade was correct, or that the underlying evidence was independently verified.
- The two source records remain authoritative in their specialist stores. ALK is a discoverable index and provenance trail, not a replacement ledger.

### Provider memory access boundary

- ALK exposes an explicit provider gateway, not the raw kernel object. It requires a provider registered in the native runtime, a live permission getter, AI-call permission, and kernel memory-read permission. Remote providers also require explicit data-egress permission; the runtime registry's `local: true` descriptor is required to bypass network egress.
- Reads return at most five redacted observations, labelled as observations and not validated guidance. Every successful read is recorded in ALK. The gateway has no provider write/delete/relabel/promote/publish/export capability.
- This is a native policy check for trusted in-app adapters. It is not a hardened process boundary against compromised same-origin code, and no live model adapter is currently connected. Switching/removing a real provider and testing its data boundary remains an acceptance requirement.



- `site/assets/learning-kernel.js` owns the shared local index of bounded operational experience envelopes. It has no AI-provider or network dependency. Specialist source records and policy remain in their domain-owned stores.
- The experience bridge commits a normalized event to ALK before attempting CLR projection. If CLR is unavailable, the ALK record is retained and the bounded bridge queue remains available for later CLR projection; retry is idempotent.
- Before Scanner operations, the shared coordinator retrieves ALK observations separately from CLR validated/approved operational lessons and ACI claim-investigation policy. ALK matches are labelled recorded observations and are never treated as validated guidance. Only validated/approved lessons from APEXVOIDX native governance or eligible legacy CLR lessons can be surfaced as advisory prevention guidance.
- The Intelligence resilience panel shows ALK event count, local chain health, and provider-independent / AI-not-required status. Owner-triggered export/import controls transfer the operational index only and refuse rollback/divergent histories; Vault, ACI, Native Browsing and other specialist records still need their own exports. Browser-local storage is scoped to the browser profile; it is not multi-device backup.
- A manual development/audit form records task type, result state, component label, test counts, and an optional commit/PR/issue reference. It deliberately has no free-text task-body/raw-log field, GitHub token, network call, or automatic GitHub Actions emitter. These local observations are separate from claim truth and remain neutral/operational metadata.
- The manual form can record explicit owner-confirmed application of an existing native APEXVOIDX or legacy CLR lesson, but only when the lesson is `validated` or `approved`, the task component matches the lesson component, and the outcome is resolved success/failure. Native applications are recorded in the native governance ledger; legacy applications remain in CLR. ALK indexes bounded references. Identical task/outcome entries are idempotent, and changed outcomes under one task reference are refused. These are owner-reported operational results, not independently verified claim outcomes.
- Intelligence session capture now commits the canonical ALK event before attempting the CLR projection. If CLR is unavailable, the ALK record remains and the CLR projection stays queued; the UI reports kernel and CLR health separately.
- ALK v2 uses HODE's native, offline SHA-256 implementation for its integrity chain. This makes tampering detectable, but does not provide a digital signature or prove event truth. The v2 store uses a new versioned key; any old v1 local data is left untouched and is not silently reinterpreted.


## Native operational lesson lifecycle

- `site/assets/learning-governance.js` is the authoritative owner of new APEXVOIDX operational lessons. It is separate from CLR, Vault/calibration, ACI and all AI providers. Records are stored browser-locally in `apexvoidx-learning-governance-v1` and use a bounded SHA-256 hash chain through HODE.
- Proposals must cite one to three existing ALK operational failure/near-failure observations from the same component. The source records must predate the proposal. Source IDs are retained; claim text, source passages, URLs and raw logs are not copied.
- The validation gate recomputes treatment/control success rates from raw, caller-supplied cases. Each arm requires at least eight unique case IDs; treatment/control IDs must be disjoint, case IDs cannot be reused across attempts, and the observed improvement must be at least 0.15. Failed attempts are preserved. This is an internal comparison gate only: the caller-supplied cases are not authenticated, and the threshold does not establish causality, statistical significance or real-world transfer.
- Explicit owner approval is a separate transition. Only validated/approved lessons are retrievable as advisory prevention guidance. No policy is silently applied to production or auto-promoted.
- A lesson application requires an explicit owner confirmation, matching task/lesson component, and resolved success/failure outcome. The task ID is idempotent; changed outcomes under the same task ID are refused instead of overwriting the first record.
- Native governance history supports integrity verification, quarantine, export/import with matching-history-prefix protection, and reload persistence. The chain detects accidental/partial tampering relative to the recorded hashes; it is not a digital signature or protection from malicious same-origin code. The Intelligence workspace provides an explicit local JSON backup for native lesson history. On a new browser profile, import the corresponding ALK Experience Index first so all lesson source references can be verified, then import governance history; rollback and divergent branches are refused.
- Cross-device sync/backup, independent case provenance, genuinely held-out validation from a controlled source, stale-lesson retirement, and universal adapters across every specialist module remain incomplete.

## Canonical claim path

1. **Capture — Oddity Scanner.** Before each valid Scanner operation, APEXVOIDX native governance retrieves relevant validated/approved prevention lessons and the specialist CLR ledger independently retrieves legacy operational lessons; both are advisory and do not change the selected mode or grade. After local history is saved, a redacted completion event records mode and result count without query text. A claim-check filing creates a Vault entry. The frozen grader produces the initial estimate. Evidence Foundation records the claim and explicitly leaves uncaptured sources, passages, and counter-searches unknown. ACI stores a structural investigation signature and hashes; HODE stores a decision trace. For claim-check mode, the shared `prepareOperation()` coordinator obtains native governance retrieval, CLR retrieval, ALK observations and the ACI structural plan together. The bounded ACI lesson IDs/actions/similarity and plan reason are retained in the Vault record. ACI is advisory and does not change the grade.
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
- The Intelligence workspace includes a manual local development/audit form that captures bounded owner-entered task type/status/test counts/component/source identifier metadata through the bridge. IDs and component labels are format-restricted; URLs and free text are rejected. This is not CI-attested and is not an automatic GitHub/CI emitter. No GitHub token or network access is used.
- Native Store, prediction ledger, stewardship, competitive engine, and unknowns register remain specialist modules with their own data contracts. Their presence on the Intelligence page does not by itself prove that every module participates in one shared learning loop.

## Verified in this integration

- The Scanner records an ACI investigation for claim-check filings. The bridge reloads the ACI specialist store and confirms the investigation ID/action/applied-strategy count before ALK accepts its metadata-only reference.
- The Scanner records HODE decision traces in the Vault. The bridge locates the corresponding saved Vault entry and independently re-runs HODE SHA-256 trace verification before indexing a metadata-only reference.
- Owner-entered ACI claim outcomes are indexed only after ACI persistence; corrections and retractions append separate neutral, owner-labelled events. The ACI store/audit is checked rather than trusting a caller's `persisted` boolean. These labels are not promoted to independently verified claim truth.
- Vault outcome marking now synchronizes to the matching ACI investigation from the shared learning API.
- A correction replaces the matching ACI outcome; reset retracts it.
- The Intelligence UI delegates synchronization to the shared learning API and starts the advisory ACI cycle after a saved non-null outcome.
- Redacted Scanner completion and sanitized component failures, Native Store intake, Vault outcomes, and verified Native Browsing summaries are projected into the existing CLR ledger; Scanner retrieves related CLR lessons before each valid operation. For claim-check operations, the shared `prepareOperation()` coordinator requests CLR retrieval and ACI's structural plan together. It returns bounded ACI plan metadata and matched lesson IDs, which are retained in the Vault record, without mutating ACI; the Scanner retains its direct ACI fallback if the coordinator is unavailable. Other Scanner modes perform CLR-only preflight. Scanner validation failures are recorded neutrally; component exceptions and storage-write failures are recorded as failures without raw error text. The pinned Native Browsing source remains byte-identical to its production counterpart.
- Intelligence session initialization and all bridge writes use the same recoverable CLR transaction owner; interrupted two-key writes replay from a verified pending envelope.
- CLR persistence verifies its chain and pinned head before appending; corrupt/forked state is preserved in quarantine rather than overwritten. A pending transaction envelope makes interrupted two-key local-storage writes recoverable on the next operation.
- Regression coverage exercises ACI capture/correction/retraction, shared CLR/ACI preflight and failure isolation, redacted Scanner and Native Store event capture, sanitized component failures, bounded queue retention/retry/deduplication/full rejection/quarantine, development/bug-audit event validation, Native Browsing chain verification, CLR tamper quarantine, interrupted-write recovery, and single-writer session initialization. Repository-wide JavaScript module syntax and JSON parsing checks also pass.
- GitHub Actions on follow-up integration commit `3c9b8b7c927db1de3d17939cc41c4d452230a2a3` passed **246/246 Node tests** and the specialist hash-manifest/production-copy job. These are automated tests; they do not establish browser end-to-end correctness or real-world learning improvement.

## Remaining work before claiming a fully unified platform

1. **Browser verification:** test real desktop/mobile interactions, the Vault and Native Browsing event wiring, storage quota failures, reload/restart persistence, import/export, and reset/flip behavior. Node tests do not establish browser correctness.
2. **External development/audit events:** a manual browser-local form now emits bounded development, bug-scan, bug-fix, security-audit, and performance metadata through the shared kernel/CLR bridge. Automated GitHub development-task, review, and CI outcome capture is still absent; do not claim universal development capture. A future private emitter must avoid embedding a browser-stored GitHub token or sending raw source/log data.
3. **Native Store relationship:** decide whether it is a user-facing case notebook, a separate evidence store, or a migration source. Do not silently merge its records into ACI or CLR.
4. **Experience retrieval/application:** ALK observations now retrieve before related Scanner work but remain contextual observations only. Determine how validated specialist lessons can be applied across relevant modules with inspectable provenance and reversible influence; do not duplicate ACI claim-policy learning or treat operational metrics as claim truth.
5. **Real-world validation:** measure learning transfer, evidence coverage, error reduction, and resource savings on properly held-out real tasks. Synthetic tests are mechanism checks only.
6. **Release review:** resolve remaining architecture/security issues and obtain owner approval before opening/merging the follow-up PR into `main` or deploying to `gh-pages`. The first consolidation PR is already merged into `main`; this follow-up branch is still development-only.

## Invariants

- The grader formula and frozen 3.8/5 benchmark are unchanged.
- ACI actions are advisory; they do not alter the initial grade, confidence, or publication state.
- Synthetic/controlled tests are not evidence of real-world learning improvement.
- No automatic publication, production deployment, strategy promotion outside ACI's own validated policy gates, or owner-authority transfer is implied.
- Missing data remains unknown. Imported or restored state remains subject to the modules' quarantine and validation rules.
