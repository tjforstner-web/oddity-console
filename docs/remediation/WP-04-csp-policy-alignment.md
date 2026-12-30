# WP-04 — CSP policy alignment and live response verification

**Findings:** AVX-04, G-03  
**Status:** Source policy fix and regression tests submitted; live deployed header verification remains UNVERIFIED.  
**Named verification owner:** ApexVoidX remediation agent for code/tests; repository owner supplies live Netlify evidence.

## Confirmed source-level defect

The site-wide response-header CSP in `netlify.toml` omitted `https://api.github.com`, while the Intelligence page meta CSP included it. The owner-triggered, credential-free GitHub Actions importer calls the public `https://api.github.com/repos/tjforstner-web/oddity-console/actions/runs?per_page=20` endpoint. A restrictive response-header policy and a more permissive meta policy intersect; the meta policy cannot loosen the response-header policy.

## Change submitted on this PR

- Added the importer’s already-declared `https://api.github.com` origin to the site-wide `connect-src` list.
- Added `tests/csp-policy-alignment.test.js` to parse the response-header policy, Intelligence meta policy, and importer endpoint, then assert that both policies allow the concrete importer origin.
- This does not add a new external destination to the Intelligence page's existing declared policy. It does make the same API origin available to same-origin scripts on other pages covered by the wildcard response header; that scope expansion is a residual least-privilege tradeoff and is called out for human review.

## Verification

The new regression test is expected to fail on the pre-fix branch because the site-wide response CSP lacks the importer origin. GitHub Actions for the test-only commit `04d1dff75a1312f00ab62c9f8cf2ff66d11c2b4e` and post-fix commit `0500d66fae72b34a5e215271ce7ff18171779e07` are still running at the time of this record; exact conclusions will be recorded after completion. No local test run is claimed.

## Live verification — UNVERIFIED

The GitHub/Netlify connector exposes Netlify Deploy Preview check results and deploy log URLs but not the effective production response headers or deploy-context publishing settings. Committed `netlify.toml` and a successful header-processing check do not prove the deployed response headers. A redacted HAR or response-header capture from `/intelligence/`, or authenticated Netlify deploy details showing the effective header configuration, is required.

**Minimum evidence:** capture the response headers for the deployed `/intelligence/` document and identify the active Content-Security-Policy value(s); redact cookies, authorization headers, and unrelated user data.  
**Verification owner:** repository owner supplies the capture; remediation agent compares the live effective CSP with the source and exercises the importer request path.

No claim is made that the production runtime CSP is verified.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.