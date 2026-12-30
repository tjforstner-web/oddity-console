# WP-06 — Secret value-pattern detection

# WP-06 — Secret value-pattern detection

**Findings:** AVX-06, G-05  
**Status:** DEFERRED — no executable code changed.  
**Named verification owner:** ApexVoidX remediation agent.

## Required remediation

Retain field-name scanning and add conservative value-pattern detection for common credential formats (for example bearer tokens, common cloud/API key prefixes, private-key PEM blocks, and high-entropy token-like strings). Avoid logging matched secret values. Report paths and match categories only. Document false positives, allow owner review/override without exposing values, and state that no scanner detects every secret.

## Verification plan

Add synthetic credentials in ordinary field names, negative benign fixtures, nested values, and false-positive fixtures. Verify backup refusal/redaction behavior does not leak matched values. Run npm test and browser tests.

**Tests in this PR:** none; documentation-only deferral. G-05 remains OPEN.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored change; requires substantive human owner review.