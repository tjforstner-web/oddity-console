# ApexVoidX Experience Loop

**Status snapshot:** 2026-12-28  
**Branch:** `integration/recovery-2026-12-28`  
**Purpose:** describe the verified claim-learning loop, distinguish specialist ledgers, and prevent documentation from overstating integration.

## Canonical claim path

1. **Capture — Oddity Scanner.** A claim-check filing creates a Vault entry. The frozen grader produces the initial estimate. Evidence Foundation records the claim and explicitly leaves uncaptured sources, passages, and counter-searches unknown. ACI stores a structural investigation signature and hashes; HODE stores a decision trace. ACI is advisory and does not change the grade.
2. **Owner outcome — Oddity Intelligence.** The owner marks the Vault entry held, failed, or reset. `OddityLearning.recordOutcome` first saves the Vault and calibration state. It then finds the matching ACI investigation by exact record ID. It sends the original score and observed outcome to ACI, or retracts the ACI outcome on reset. It does not create an ACI outcome when no matching investigation exists.
3. **Learning — ACI.** ACI derives outcome signals and labels from the retained investigation and owner-marked result. A corrected outcome replaces the prior outcome and triggers strategy-support re-evaluation. Retraction removes the outcome and re-evaluates affected applied strategies.
4. **Validation — ACI cycle.** After a successfully saved non-null outcome, the Intelligence UI runs the ACI cycle. It uses retained labelled cases, requires sufficient training and fresh holdout data, compares candidate behavior with fixed and sham policies, and applies only strategies that pass its gates. Insufficient data defers application. Harm monitoring and outcome retraction can revert strategies.
5. **Reuse — next investigation.** The Scanner asks ACI for a plan using structural features. Verified eligible lessons may alter the recommended investigative action. ACI does not supply a probability grade, publish a claim, or bypass the owner.

## Persistence and separation of responsibilities

- Vault and calibration: `oddity-intelligence-vault-v1` and `oddity-learning-v1`.
- ACI experience: `apexvoidx.aci.v1`. Claim/context identity is retained as hashes in ACI events, not copied claim text.
- Evidence Foundation: structured claim/evidence record; it does not turn missing source capture into corroboration.
- HODE: evidence-to-decision trace and cross-mission analysis.
- Native Browsing: separate append-only operational evidence/task ledger with pre-registered task predictions and task-only outcome metrics. Those metrics are not claim grades or governed claim Brier.
- CLR: separate advisory resilience/learning ledger. It is currently initialized and persisted by the Intelligence page, including a daily session event and historical lessons. It is not yet the single event bus for every Scanner, Vault, and Native Browsing operation.
- Native Store, prediction ledger, stewardship, competitive engine, and unknowns register remain specialist modules with their own data contracts. Their presence on the Intelligence page does not by itself prove that every module participates in one shared learning loop.

## Verified in this integration

- The Scanner records an ACI investigation for claim-check filings.
- Vault outcome marking now synchronizes to the matching ACI investigation from the shared learning API.
- A correction replaces the matching ACI outcome; reset retracts it.
- The Intelligence UI delegates synchronization to the shared learning API and starts the advisory ACI cycle after a saved non-null outcome.
- Regression coverage exercises capture, correction, and retraction across a fresh ACI store reload.
- GitHub Actions on this branch reports 185/185 Node tests passing and the ACI hash-manifest check passing.

## Remaining work before claiming a fully unified platform

1. **Native Browsing → experience review:** define which operational task events should become reusable lessons, preserve task-only metric boundaries, and avoid turning fetch volume or task status into claim truth.
2. **CLR integration:** determine whether CLR should receive a minimal, redacted event projection from Scanner/Vault/Native Browsing or remain a separate resilience ledger. Do not create duplicate copies of claim text or outcomes.
3. **Native Store relationship:** decide whether it is a user-facing case notebook, a separate evidence store, or a migration source. Do not silently merge its records into ACI.
4. **Browser verification:** test real desktop/mobile interactions, storage quota failures, reload/restart persistence, import/export, and reset/flip behavior. Node tests do not establish browser correctness.
5. **Release review:** resolve any remaining architecture/security issues and obtain owner approval before marking the PR ready, merging to `main`, or deploying to `gh-pages`.

## Invariants

- The grader formula and frozen 3.8/5 benchmark are unchanged.
- ACI actions are advisory; they do not alter the initial grade, confidence, or publication state.
- Synthetic/controlled tests are not evidence of real-world learning improvement.
- No automatic publication, production deployment, strategy promotion outside ACI's own validated policy gates, or owner-authority transfer is implied.
- Missing data remains unknown. Imported or restored state remains subject to the modules' quarantine and validation rules.
