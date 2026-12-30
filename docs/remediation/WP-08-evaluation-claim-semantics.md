# WP-08 — Evaluation gate semantics

**Findings:** AVX-08, G-08  
**Decision:** OWNER DEFAULT APPLIED — subject to reversal on owner override.  
**Status:** Runtime labels and metadata, UI copy, documentation, and regression coverage pass on draft PR #53 head 2b0ff1387e5bf5a2699f984b9f6d89888449ab91.  
**Named verification owner:** ApexVoidX remediation agent.

## Decision record

**Options:** (1) retain “validated” user-facing labels for caller-supplied comparisons; (2) describe caller-supplied comparisons as internal gates and reserve stronger validation claims for source-attested cases plus independent holdout evidence.  
**Chosen path:** Option 2. No independent holdout is built into V1.

**Tradeoff:** The internal comparison can still serve as a deterministic workflow gate, but it cannot establish independent predictive validity, causal effect, statistical significance, or external generalization.

**User-facing label:** “Internal caller-supplied comparison gate passed.” Avoid “validated”, “independently validated”, “proven”, and equivalent stronger claims for this caller-supplied gate. Preserve negative results and their case IDs/provenance.

## Implemented on the PR branch

- Native governance retains the historical action and stage tokens `validated` for append-only ledger compatibility; records are not rewritten.
- The code header documents that this legacy stage means only “internal caller-supplied comparison gate passed”, not independent validation.
- Successful validation results explicitly return and persist:
  - `validationBasis: "internal-caller-supplied-comparison-gate"`
  - `independentHoldout: false`
  - `independentValidation: false`
  - `caseProvenance: "caller-supplied cases"`
- Native retrieval classification now says `APEXVOIDX-internal-caller-supplied-comparison-gate-passed-guidance`; it also retains the historical stage separately as `legacyStage`.
- The Intelligence interface and status text use “passed internal caller-supplied gate” and explicitly say cases were not independently sourced and no independent holdout was run.
- HTML option labels and README/experience-loop documentation qualify what native lessons mean. Legacy CLR status is described separately under its own historical semantics.
- No source-attestation or independent-holdout facility was invented. Stronger claims remain unavailable in V1 until those evidence mechanisms exist and are independently checked.

## Regression coverage

- Added tests assert that a successful internal comparison returns/persists the internal-gate basis, caller-supplied provenance, and explicit false values for independent holdout and independent validation.
- The retrieval class is asserted to use the qualified label while retaining the old stage token only as `legacyStage`.
- Updated browser smoke expectation for the user-visible application confirmation string.
- Existing negative validation attempts remain in the append-only ledger.

## Verification

- Fail-before branch `verification/wp-08-evaluation-gate-red-before-20261230`, baseline `4c48b184315cb4ec7e65391bbd6368bd4ff16e3a`, commit `5b65b9703fdf95e00966e7e76652201a11d2b64f`: Node 22/24/26 all FAILED on the new qualification test. Node 22 reports 381 tests / 374 passed / 1 failed / 6 TODO; the failed assertion shows the baseline result lacked the internal-gate basis. ACI hash passed.
- Pass-after head `2b0ff1387e5bf5a2699f984b9f6d89888449ab91`: Node 22/24/26 PASS, ACI hash PASS, Chromium browser acceptance PASS. Node 22 reports 381 tests / 375 passed / 0 failed / 6 TODO.
- No local npm test or browser test is claimed; the execution environment cannot resolve GitHub for a local checkout. Automated results cited are GitHub Actions only.

## Open limitations

- No independent source-attested holdout exists in V1. Stronger validation claims must remain unavailable.
- Existing historical ledger events/stage names are not rewritten; the user-facing presentation and new metadata qualify them.
- Local owner approval is a workflow assertion, not identity authentication (WP-07).
- No production merge, live policy promotion, or data migration occurred.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.