# WP-04 — CSP policy alignment and live response verification

**Findings:** AVX-04, G-03  
**Status:** Source-level correction and committed regression tests pass on the current PR head; production response-header verification remains UNVERIFIED.  
**Named verification owner:** ApexVoidX remediation agent for source/tests; repository owner supplies live Netlify evidence.

## Confirmed source-level defect

The wildcard site-wide CSP in netlify.toml omitted https://api.github.com, while the Intelligence page meta CSP included it. The owner-triggered, credential-free GitHub Actions importer calls the GitHub API. A restrictive response-header CSP and a more permissive meta CSP intersect; the meta policy cannot loosen the response-header policy.

## Change submitted

- Added the importer's already-declared https://api.github.com origin to the site-wide connect-src list.
- Added tests/csp-policy-alignment.test.js. It parses the Netlify response-header CSP, Intelligence meta CSP, and importer's declared endpoint and asserts that both policies permit that required origin. The two policy checks are conjunctive, so the effective intersection must allow the importer request.
- Scope tradeoff: the wildcard response header now permits the same API origin to same-origin scripts on other pages covered by that header. This is a residual least-privilege expansion and is explicitly called out for human review.

## Verification

GitHub Actions for PR head 377bf19eebe1fa1dd98318e7ec4ceb476a20214c completed successfully:
- Node.js 22, 24 and 26 regression suites: PASS.
- ACI specialist-asset hash verification: PASS.
- Chromium browser acceptance: PASS.
- Netlify Header rules and Redirect rules preview checks: success.
- Pages changed check: neutral (not a required pass/fail test).
Node 22 log reports 382 tests, 376 pass, 0 fail, 6 TODO. Local npm test and npm run test:browser were not run.

## Live production verification — UNVERIFIED

A successful Netlify preview header-processing check and committed netlify.toml do not prove the active production response headers. The connected tools do not expose authenticated production response headers or all deploy-context settings.

**Minimum evidence:** owner supplies a redacted HAR or response-header capture for the deployed /intelligence/ document showing all active Content-Security-Policy values; alternatively provide authenticated Netlify deploy details that show the effective header configuration and deployed commit. Redact cookies, authorization headers, and unrelated user data.  
**Verification owner:** repository/site owner supplies the capture; remediation agent compares active policies and verifies the importer path against the effective intersection.

No production runtime CSP verification is claimed.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.