# WP-02 — Native Store canonical integrity

**Findings:** AVX-01, G-02  
**Status:** Implementation and regression tests are on the draft branch. Full-field migration tests previously passed; an added WP-07 owner-assertion metadata regression is now queued for exact-head CI.  
**Named verification owner:** ApexVoidX remediation agent.  
**Baseline:** main 4c48b184315cb4ec7e65391bbd6368bd4ff16e3a; original Native Store blob 071cd5e625a76b60d4c11d97c547c2872d7e1777.

## Implemented on the PR branch

- New records use integrity representation version 2.
- The deterministic representation covers all record properties other than the integrity tag itself, including id, title, claim, createdAt, origin, aiUsed, complete nested provenance/evidenceRefs, investigation, outcome, history, integrity version/algorithm metadata, and recovery-review metadata.
- Legacy v1 records remain readable using the exact historical field subset. Loading legacy records does not rewrite them.
- Added explicit migration preview/apply/rollback APIs. Apply requires the legacy `ownerConfirmed` option (now explicitly defined as a local owner assertion, not authenticated identity) and a substantive review note; it stores the exact original serialized bytes in a separate local backup key, writes and verifies the v2 representation, and compensates by restoring the original bytes on write failure. The migration record includes `ownerAssertionAttribution: "local-owner-assertion-not-authenticated"`.
- Migration apply is idempotent: an all-v2 store returns an already-current result without rewriting. Rollback is accepted only while the active store still exactly matches the migration output, preventing it from overwriting later changes.
- No existing user data has been migrated by this PR; the migration is not run on load.

## Integrity guarantee and limitation

The retained primitive is FNV-1a 32-bit over stable, recursively key-sorted JSON. The representation is deterministic for the supported JSON data model, but it does **not** claim RFC 8785 conformance. The 32-bit non-cryptographic tag detects many accidental mutations across covered fields; it is not collision-resistant, an authenticity signature, or protection against an actor who can edit both a record and its tag. This PR does not claim adversarial tamper resistance. The exact guarantee is intentionally limited and visible in code/docs. A cryptographic digest/signature and trusted-key or external-verifier boundary would be a separate enhancement.

## Regression coverage

- tests/native-store-integrity-v2.test.js checks mutation of all requested material fields and nested values: id, title, claim, createdAt, origin, aiUsed, provenance source/locator/capturedAt/evidenceRefs, investigation status/steps, outcome result/evidence/recordedAt/executedCheck, and history entries/additions.
- The latest test-only addition also checks integrityVersion, integrityAlgorithm, and nested recoveryReview metadata.
- Migration tests cover legacy read compatibility, preview without write, local owner assertion disclosure/metadata, review of legacy unprotected fields, idempotence, apply, and exact-byte rollback. The existing `ownerConfirmed` option name is retained for compatibility; it is not an identity credential or trusted authorization boundary.

## Verification

- Fail-before evidence: regression-test-only commit 984a354ffee4ca1b52c7d8607a59f9dc6e65436c failed Node 22/24/26 because applyIntegrityMigration did not exist; the log records “ns.applyIntegrityMigration is not a function.”
- Earlier fail-after evidence: implementation head 0000368548aadb1c97debd6f3389fdc90144edea completed Node 22/24/26, ACI asset manifest, and Chromium browser acceptance successfully. Node 22 reported 384 tests, 378 passed, 0 failed, 6 TODO.
- Latest head 5ab8c7b6971efdc9906182d384ea605d73307408 adds tests for version/algorithm and nested recovery-review metadata; its Node 22/24/26 and ACI check runs were queued when this record was updated.
- Local npm test and npm run test:browser were not run; the execution environment could not resolve GitHub for a local checkout. Results cited here are GitHub Actions results only.

## Remaining acceptance

The new full-field regression set must pass on the latest PR head. The limited FNV-1a guarantee remains an explicit tradeoff for owner review. No production merge or data migration has occurred. Merge remains blocked until WP-01 is independently verified and substantive human owner review occurs.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.