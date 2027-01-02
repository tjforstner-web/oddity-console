# AVX-11 — Site-wide CSP allowlist scope expansion

**Finding:** AVX-11 — **SUSPECTED, S2**
**Related work:** WP-04 / AVX-04 / G-03.
**Status:** OPEN — route-scoped source mitigation implemented separately in WP-04 PR #49; deployed response behavior remains unverified.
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

## Mitigation status and remaining verification

A route-scoped source mitigation has been implemented on the separate WP-04 branch:
- PR #49, branch `remediation/wp-04-csp-policy-alignment-20261230`.
- Draft implementation head with source CI pass: `d43a3c376998307b53f00ac3fc9b84e755f8f858`.
- The Intelligence-specific `/intelligence/*` CSP rule is placed before the `/*` fallback and carries the additional `https://api.github.com` permission.
- The wildcard fallback omits `api.github.com`.
- Regression tests assert the route-specific allowlist, fallback denial for non-Intelligence paths, preservation of the other security headers, and the Intelligence cache setting.
- Node 22/24/26, the ACI source-hash check and Chromium acceptance passed on the implementation head above. The later WP-04 evidence-doc commit has its own exact-head rerun underway.

This is source-level evidence only. Netlify's official custom-header documentation describes `[[headers]]` configuration and path wildcards but does not normatively explain all overlapping-rule precedence. Netlify support guidance states that overlapping paths resolve to the most-specific rule or fallback, rather than merging values: https://answers.netlify.com/t/behavior-for-overlapping-paths-in-custom-headers/124217. The config is structured accordingly, but the effective response headers must still be captured from an actual deploy preview and production before AVX-11 can be closed.

The finding remains SUSPECTED S2 until both of these independent checks are complete:
1. Capture the response headers from a Netlify deploy preview for `/` and `/intelligence/`; verify that the former excludes the GitHub API origin and the latter receives one selected route policy that permits the importer.
2. Capture the active production responses after owner-approved deployment, to ensure production matches the tested route-scoped configuration.

No unexpected request, exploit or exfiltration has been observed. No live policy change is claimed.

**Until this is resolved:** keep AVX-11 visible as SUSPECTED S2, preserve WP-04 importer functionality, and do not claim least-privilege route isolation. The current broader allowlist requires substantive human owner review before merge.

## Verification state

- Original wildcard source-scope expansion: confirmed on the WP-04 pre-mitigation draft.
- Route-scoped source mitigation: present on WP-04 PR #49 and source-tested on implementation head `d43a3c3`; latest documentation-bearing WP-04 head is being reverified before its final stamp.
- Unexpected request/exploit: not observed.
- Live deploy-preview and production header scope: UNVERIFIED; owner supplies redacted HAR/response headers or authenticated Netlify deploy details.
- PR #59 itself remains an evidence/finding record and does not change runtime CSP.

---

**Pull request discipline:** Draft only. This finding supplements WP-04; it does not downgrade AVX-04 or close G-03. No merge to main/gh-pages until WP-01 is independently verified and human review is substantive. AI-authored.