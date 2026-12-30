# WP-02 — Native Store canonical integrity

**Findings:** AVX-01, G-02  
**Status:** Implementation submitted in draft PR #47; GitHub Actions regression runs pending at this revision.  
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
- GitHub Actions on PR head `68c2e852bed27297f2d7553136abcdf312703ea8` had Node 22/24/26 suites in progress when this record was written; exact final conclusions are still pending.
- Local execution of `npm test` and `npm run test:browser` was not possible because the runtime cannot resolve github.com for cloning and has no local checkout. No local test pass is claimed.

## Remaining acceptance

This work package is not closed until all Node suites and browser acceptance complete successfully on the PR head, the exact results are recorded, and the migration/rollback behavior has been reviewed. No production merge or data migration has occurred.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored change; requires substantive human owner review.