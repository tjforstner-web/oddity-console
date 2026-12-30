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

Added tests/stewardship-secret-values.test.js and updated the existing stewardship/model-boundary tests. Coverage includes GitHub classic and fine-grained PATs, AWS access-key IDs, Google API keys, Slack tokens, Stripe keys, JWT-like values, bearer credentials, PEM private-key headers, nested values, non-disclosure in errors, benign examples, and the explicit heuristic limitation.

**Fresh fail-before baseline evidence:** test-only branch `verification/wp-06-secret-values-red-before-20261230`, commit `39d8b90f09e12c224853ef29050994ba6a6b2916`, based on frozen main. Node 22/24/26 all FAILED; ACI hash passed. Node 22: 384 tests, 375 pass, 3 fail, 6 TODO. The failures show that the baseline does not have the credential-value patterns and allows credential-shaped strings in ordinary fields.

**Pass-after evidence:** draft PR #51 head `f54dd06043bfaf6d4535531a9131debe34b3bf1e` passed Node 22/24/26, ACI hash and Chromium browser acceptance. Node 22: 384 tests, 378 pass, 0 fail, 6 TODO. Earlier candidate-head fail/pass logs are retained in workflow history but the fresh baseline branch above is the finding-specific red evidence. No local test pass is claimed.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.