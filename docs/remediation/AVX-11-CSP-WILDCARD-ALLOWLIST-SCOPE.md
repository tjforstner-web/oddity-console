# AVX-11 — Site-wide CSP allowlist scope expansion

**Finding:** AVX-11 — **SUSPECTED, S2**
**Related work:** WP-04 / AVX-04 / G-03.
**Status:** OPEN — risk recorded; no further policy change made.
**Detection date:** 2026-12-30.
**Named verification owner:** ApexVoidX remediation agent; substantive risk review by repository owner.

## Evidence

On WP-04's draft branch `remediation/wp-04-csp-policy-alignment-20261230`:

- `netlify.toml` lines 16 and 22 define a response-header rule with `for = "/*"`, and its Content-Security-Policy `connect-src` includes `https://api.github.com`.
- `netlify.toml` also has a narrower `for = "/intelligence/*"` rule, but that rule only sets cache policy; it does not scope the CSP.
- `site/intelligence/index.html` has a meta CSP including the same GitHub API origin.
- `tests/csp-policy-alignment.test.js` asserts that the site-wide response policy and Intelligence meta policy permit the GitHub Actions importer request. It does not test whether the destination is restricted to the Intelligence route.

The policy-scope expansion is **confirmed** by the wildcard rule. The security impact is **suspected**, not observed: the additional destination is permitted for scripts on all pages covered by the response header, rather than only the page that needs it. No unexpected request, exploit or data exfiltration was observed. The new permission increases the set of cross-origin destinations available to same-origin scripts if a script is later compromised or a new code path is added.

## Why this was introduced

WP-04 aligned the site-wide response-header CSP with the existing owner-triggered, credential-free GitHub Actions importer. Because CSP policies intersect, the more permissive Intelligence meta policy could not relax the restrictive site-wide response header. Adding the origin to the wildcard header made the importer request possible at source/config level, but broadened the allowlist scope.

## Required review and mitigation plan

1. Review whether the importer can be redesigned to use a same-origin, owner-triggered, static or otherwise constrained data path without introducing secrets, telemetry or unapproved external egress.
2. If the importer must remain client-side, evaluate a deploy/header design that allows GitHub API only for the Intelligence document while preserving the site's other CSP restrictions. Do not assume that adding a permissive route-specific CSP loosens a matching restrictive wildcard response header; policies intersect.
3. Add an automated test that parses every matching Netlify header rule and computes the effective policy for both `/` and `/intelligence/`. It must assert that GitHub API is allowed only on the route that needs it if the final design supports such isolation.
4. Add Chromium tests that inspect effective CSP and assert no non-Intelligence page makes or is permitted to make GitHub API calls through an unexpected application path.
5. Capture live deployed response headers before claiming the mitigation is effective.

**Until this is resolved:** keep AVX-11 visible as SUSPECTED S2, preserve WP-04 importer functionality, and do not claim least-privilege route isolation. The current broader allowlist requires substantive human owner review before merge.

## Verification state

- Source evidence: confirmed from the committed draft configuration listed above.
- Unexpected request/exploit: not observed.
- Live deployed header scope: UNVERIFIED; owner supplies redacted HAR/response headers or authenticated Netlify deploy details.
- No local test run is claimed.
- No production CSP change beyond WP-04's draft has been made by this finding record.

---

**Pull request discipline:** Draft only. This finding supplements WP-04; it does not downgrade AVX-04 or close G-03. No merge to main/gh-pages until WP-01 is independently verified and human review is substantive. AI-authored.