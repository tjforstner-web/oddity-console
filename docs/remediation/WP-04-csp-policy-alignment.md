# WP-04 — CSP policy alignment and live response verification

# WP-04 — CSP policy alignment

**Findings:** AVX-04, G-03  
**Status:** DEFERRED — no policy changed.  
**Named verification owner:** ApexVoidX remediation agent; owner supplies live Netlify capture.

## Observed baseline

The site-wide Content-Security-Policy in netlify.toml does not include https://api.github.com, while the Intelligence page meta policy has a different connect-src list. CSP policies intersect; a meta policy cannot loosen a restrictive response header. This is a source-level discrepancy, not proof of a live runtime failure.

## Required remediation

Parse both policies in tests, compute their effective intersection, and compare it with the importer’s actual required requests. Align policies with least privilege. Add tests for both committed policy sources and actual request origins.

## Live verification plan

Capture the deployed /intelligence/ response headers and runtime request failures using a redacted HAR or authenticated Netlify deploy details. Do not infer deployed behavior from netlify.toml alone. Owner must provide redacted HAR/header capture or authenticated deploy metadata; remediation agent then verifies deployed headers and CSP console/network behavior.

**Tests in this PR:** none; documentation-only deferral. Live deployed CSP remains UNVERIFIED.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored change; requires substantive human owner review.