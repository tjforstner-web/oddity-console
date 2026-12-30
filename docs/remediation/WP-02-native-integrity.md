# WP-02 — Native Store canonical integrity remediation

# WP-02 — Native Store canonical integrity

**Findings:** AVX-01, G-02  
**Status:** DEFERRED — no executable code changed.  
**Named verification owner:** ApexVoidX remediation agent.  
**Baseline:** main 4c48b184315cb4ec7e65391bbd6368bd4ff16e3a; Native Store blob 071cd5e625a76b60d4c11d97c547c2872d7e1777.

## Required remediation

Implement a versioned record-integrity envelope covering id, title, claim, createdAt, origin, full provenance including evidenceRefs, investigation, outcome, and history. Prefer RFC 8785 JCS plus SHA-256. If synchronous browser call sites prevent WebCrypto, do not silently substitute a weak hash; design and test an explicitly scoped primitive or convert verification call sites coherently.

Add an explicit migration preview/apply/rollback (or compensating restore), preserve original serialized records, make apply idempotent, and never rewrite records on load. Add field-by-field and nested tamper tests for every listed field.

## Why deferred

The repository cannot be cloned from this execution environment (DNS resolution for github.com failed); the GitHub connector can read/write repository files but does not provide a local working tree. No trustworthy local test execution is therefore possible. Submitting an unexecuted cryptographic implementation or migration against a large stateful store would risk corrupting canonical user records.

## Verification plan

1. Obtain a runnable checkout pinned to the baseline commit.
2. Add regression tests demonstrating current omitted-field tampering passes before the fix.
3. Implement versioned canonical representation and SHA-256; verify all material-field tampering fails.
4. Test legacy preview, idempotent apply, rollback/compensation, and byte-for-byte preservation of originals.
5. Run npm test and npm run test:browser locally and on the PR head; attach exact logs.

**Tests in this PR:** none; documentation-only deferral. AVX-01/G-02 remain OPEN, not fixed.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored change; requires substantive human owner review.