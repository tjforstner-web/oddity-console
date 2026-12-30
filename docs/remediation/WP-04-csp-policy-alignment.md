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

**Fail-before baseline evidence:** test-only branch `verification/wp-04-csp-red-before-20261230`, commit `ef18e8783efc86f4346c287eccd681418d537f1a`, was based directly on frozen main and added only `tests/csp-policy-alignment.test.js`. Node 22/24/26 all FAILED, as expected. Node 22 reported 382 tests, 374 pass, 2 fail, 6 TODO. The two assertions failed because the baseline site-wide response CSP did not permit the GitHub API importer origin.

**Pass-after evidence:** draft implementation head `a7a1456147263240e539bb50fb72141a6407ffe7` passed Node.js 22/24/26, ACI specialist-asset hash verification, and Chromium browser acceptance. Netlify Header/Redirect preview checks succeeded; Pages changed was neutral. Node 22 reported 382 tests, 376 pass, 0 fail, 6 TODO.

Local npm test and npm run test:browser were not run. Live production response headers remain UNVERIFIED; no production runtime CSP verification is claimed.

## Live production verification — UNVERIFIED

A successful Netlify preview header-processing check and committed netlify.toml do not prove the active production response headers. The connected tools do not expose authenticated production response headers or all deploy-context settings.

**Minimum evidence:** owner supplies a redacted HAR or response-header capture for the deployed /intelligence/ document showing all active Content-Security-Policy values; alternatively provide authenticated Netlify deploy details that show the effective header configuration and deployed commit. Redact cookies, authorization headers, and unrelated user data.  
**Verification owner:** repository/site owner supplies the capture; remediation agent compares active policies and verifies the importer path against the effective intersection.

No production runtime CSP verification is claimed.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.