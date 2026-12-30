# WP-06 — Secret value-pattern detection

**Findings:** AVX-06, G-05  
**Status:** Heuristic value scanner and regression tests submitted in draft PR #51; automated conclusions pending.  
**Named verification owner:** ApexVoidX remediation agent.

## Change submitted

The existing sensitive-field-name scanner remains. It now also checks string values for common credential shapes: GitHub personal access tokens, AWS access key IDs, Google API keys, Slack tokens, Stripe secret keys, JWT-like values, bearer credentials, and PEM private-key headers.

The scanner reports only the data path and pattern category; it does not include the matched value in error messages. Nested objects and arrays are traversed. Existing backup refusal behavior is retained.

## False-positive handling and limits

Pattern matching is heuristic. Ordinary text and identifiers that do not match the supported shapes remain accepted; valid-looking credential strings may still be false positives. Owner review may be needed before backup. No scanner can guarantee detection of every secret, custom token, transformed/encoded value, or credential format. This scanner is not a substitute for a dedicated secret-management or repository scanning system.

## Regression evidence

Added `tests/stewardship-secret-values.test.js` covering ordinary field names, nested values, synthetic credential patterns, value non-disclosure in errors, benign examples, and the explicit heuristic limitation. Fail-before and pass-after GitHub Actions conclusions are pending; no local test pass is claimed.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.