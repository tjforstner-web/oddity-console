# WP-02 — Native Store canonical integrity

**Findings:** AVX-01, G-02  
**Status:** Code and regression tests pass on the current draft branch; substantive human review and WP-01 merge gate remain open.  
**Named verification owner:** ApexVoidX remediation agent.  
**Baseline:** main 4c48b184315cb4ec7e65391bbd6368bd4ff16e3a; original Native Store blob 071cd5e625a76b60d4c11d97c547c2872d7e1777.

## Implemented on the PR branch

- New records use integrity representation version 2.
- The deterministic serialized representation includes every record field except the integrity value itself, including nested provenance/evidenceRefs, investigation, outcome, history, and recovery review metadata.
- Legacy v1 records remain readable under the exact old field subset so no existing record is rewritten on load.
- Added explicit preview/apply/rollback migration APIs. Apply requires an explicit owner confirmation and substantive review note; it saves the exact original serialized bytes in a separate local backup key, verifies the migrated bytes, and compensates by restoring the original bytes on write failure. Rollback is allowed only while the current store exactly matches the migration output.
- Added field-by-field tamper tests and migration preview/idempotence/rollback tests.

## Integrity guarantee and limitation

The retained primitive is FNV-1a 32-bit over a stable, recursively key-sorted JSON representation. It detects many accidental mutations across covered fields, but it is **not cryptographic**, collision-resistant, an authenticity signature, or protection against an actor who can edit both the record and its tag. The implementation does not claim RFC 8785 conformance or adversarial tamper resistance. Stronger authenticity requires a cryptographic digest/signature design and trusted key or verifier boundary; that is outside this implementation's guarantee.

## Verification

- Added `tests/native-store-integrity-v2.test.js`.
- Fail-before evidence: the regression-test-only commit `984a354ffee4ca1b52c7d8607a59f9dc6e65436c` failed Node 22/24/26 because the v2 migration API did not exist yet; the job log records `TypeError: ns.applyIntegrityMigration is not a function`.
- Fail-after evidence: commit `be0a0070c1dbc2d0189421719c5fa47d7831d413` passed Node 22, Node 24, Node 26, asset-hash verification, and Chromium browser acceptance. Node 22 log reports 384 tests, 378 pass, 0 fail, 6 todo; all four new AVX-01/G-02 tests are `ok`.
- Local execution of `npm test` and `npm run test:browser` was not possible because the runtime cannot resolve github.com for cloning and has no local checkout. GitHub Actions, not a local shell run, supplies the pass evidence.

## Remaining acceptance

This work package has passing automated regression evidence on PR head `be0a0070c1dbc2d0189421719c5fa47d7831d413`. It remains subject to substantive human review and release-gate verification. The migration is explicit and reversible, but the FNV-1a guarantee is only accidental-mutation detection, not adversarial security. No production merge or data migration has occurred.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored change; requires substantive human owner review.