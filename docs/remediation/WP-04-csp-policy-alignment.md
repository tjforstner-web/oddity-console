# WP-04 — CSP policy alignment and route-scoped importer permission

**Findings:** AVX-04, G-03, AVX-11.
**Status:** Draft source-level mitigation implemented; exact-head acceptance pending. Production response-header behavior remains UNVERIFIED.
**Verification owner:** Remediation agent for source and CI; repository/site owner supplies live Netlify evidence.

## Defect and security finding

The owner-triggered, credential-free GitHub Actions importer calls the pinned origin `https://api.github.com`. A restrictive response-header CSP and the Intelligence page meta CSP are both enforced; a page meta policy cannot loosen a restrictive response-header policy. The original WP-04 draft added the origin to the site-wide `for = "/*"` response policy. That corrected the importer permission but unnecessarily made the API origin available to scripts on every page covered by the wildcard. AVX-11 records this confirmed source-scope expansion and suspected S2 security impact; no exploit or unexpected request was observed.

## Route-scoped correction

The current draft `netlify.toml` now has two CSP-bearing header rules:

1. `for = "/intelligence/*"` is the more-specific rule and appears before the wildcard fallback. It includes the one additional origin required by the importer, preserves the same frame/content/referrer/permissions protections, and retains Intelligence revalidation.
2. `for = "/*"` is the site-wide fallback. Its `connect-src` omits `https://api.github.com`.

The Intelligence HTML meta CSP continues to include the pinned origin. The effective policy for that document must satisfy both the selected response CSP and the meta CSP. Other page routes select the wildcard fallback and do not receive the API allowlist.

The route policy intentionally repeats the security header values so the page-specific rule does not rely on inheriting those values from the fallback. The route-specific cache rule was consolidated into that same block.

Netlify documents custom headers in `netlify.toml` and wildcards within path segments: https://docs.netlify.com/manage/routing/headers/. Netlify support guidance on overlapping rules says they are not merged and describes the selected rule as the more-specific rule or the fallback; the specific rule is therefore placed ahead of `/*`: https://answers.netlify.com/t/behavior-for-overlapping-paths-in-custom-headers/124217. The support response is informal guidance, not a substitute for checking the effective headers on a deployed preview and production response.

## Regression coverage

`tests/csp-policy-alignment.test.js` now parses all Netlify header rules and the Intelligence meta policy, extracts the importer's concrete endpoint and checks:

- the Intelligence-specific CSP is before the fallback and permits the importer origin;
- the Intelligence response/meta policy intersection permits the import;
- the wildcard fallback does not contain `api.github.com` and selected non-Intelligence routes (`/`, `/research/`, `/log/`, `/disclosure/`, `/scanner/`) deny it;
- the route-specific policy differs from the fallback only by the one required `connect-src` origin; and
- the other security-header values and Intelligence cache revalidation remain intact.

These are source/configuration assertions. They do not independently prove which header Netlify serves on a live deployment.

## Live verification — still owner-blocked

A successful repository test or Netlify configuration preview does not establish the active production response headers or the current Netlify deploy-context configuration.

The owner must supply a redacted HAR or response-header capture for:
- `/` (or another non-Intelligence document), showing that the effective CSP excludes `https://api.github.com`; and
- `/intelligence/`, showing the effective response CSP allows the importer origin and that only one effective CSP header value is applied for this route.

Alternatively, provide authenticated Netlify deploy details that expose the deployed commit and effective header configuration. Redact cookies, authorization headers, tokens and unrelated user data.

## Release discipline

PR #49 remains OPEN and DRAFT. AVX-11 remains visible until the route-scoped mitigation has passed exact-head CI and the effective deployed response headers are independently checked. No merge to `main` or `gh-pages`, production deploy, publication, provider activation or V1 claim is authorized by this draft. WP-01 ruleset and Netlify publishing restrictions remain separate release gates. Human owner review is required.
