# WP-06 — Secret value-pattern detection

**Findings:** AVX-06, G-05  
**Status:** Heuristic value scanner and regression tests pass on draft PR #51 head 63a41cb06fcd4772d5cbcddeacb7e43c641dbab6.  
**Named verification owner:** ApexVoidX remediation agent.

## Change submitted

The existing sensitive-field-name scanner remains. It now also checks string values for common credential shapes: GitHub personal access tokens, AWS access key IDs, Google API keys, Slack tokens, Stripe secret keys, JWT-like values, bearer credentials, and PEM private-key headers.

The scanner reports only the data path and pattern category; it does not include the matched value in error messages. Nested objects and arrays are traversed. Existing backup refusal behavior is retained.

## False-positive handling and limits

Pattern matching is heuristic. Ordinary text and identifiers that do not match the supported shapes remain accepted; valid-looking credential strings may still be false positives. Owner review may be needed before backup. No scanner can guarantee detection of every secret, custom token, transformed/encoded value, or credential format. This scanner is not a substitute for a dedicated secret-management or repository scanning system.

## Regression evidence

Added tests/stewardship-secret-values.test.js and updated the existing stewardship/model-boundary tests. Coverage includes GitHub classic and fine-grained PATs, AWS access-key IDs, Google API keys, Slack tokens, Stripe keys, JWT-like values, bearer credentials, PEM private-key headers, nested values, non-disclosure in errors, benign examples, and the explicit heuristic limitation. Fail-before evidence: test-only commit f51558d9622d5e52f43e13c26d9715b9b8ee87da failed Node 22/24/26 because ordinary-field credential values were not detected. Pass-after evidence: PR head 63a41cb06fcd4772d5cbcddeacb7e43c641dbab6 passed Node 22, Node 24, Node 26, asset-hash verification, and Chromium browser acceptance. Node 22 log: 387 tests, 381 pass, 0 fail, 6 todo. No local test pass is claimed.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.