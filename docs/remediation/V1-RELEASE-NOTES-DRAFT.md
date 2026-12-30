# APEXVOIDX V1 — Release notes draft (UNRELEASED)

**NOT RELEASED**

## Release status

APEXVOIDX V1 is being prepared as a documented remediation candidate. There is currently no V1 tag, no production merge, no production deployment, and no release authorization. All remediation changes remain in separate draft pull requests.

## What the candidate aims to establish

The remediation branches add stronger record-integrity coverage and explicit legacy migration controls; owner-reported outcome provenance; clearer owner-assertion and evaluation-gate labels; provider locality checks that do not trust caller flags; heuristic secret-value scanning; and aligned source-level CSP policies.

These are draft-branch changes tested by GitHub Actions on specified commit heads. They are not yet an integrated production release.

## Verification status

Selected draft heads have passed Node.js 22/24/26 regression suites, the ACI asset hash manifest and Chromium browser acceptance. Baseline-only red branches also demonstrate targeted fail-before behavior for WP-07, WP-08 and WP-09. These results do not replace final exact-head reruns after integration, nor substantive human review.

## Important limits

- Release gate: WP-01 is BLOCKED — RULESET NOT VERIFIED. The main and gh-pages branches are not currently protected by the required rules; repository rulesets were not found; Netlify production deploy-context policy is not independently verified.
- Concurrency: WP-03 remains a scoped deferral. Multi-tab safety across the complete local-store family is not established.
- Integrity: Native Store v2 uses FNV-1a 32-bit, a non-cryptographic change-detection tag. It is not an authenticity signature or adversarial-tamper guarantee.
- Evaluation: caller-supplied comparisons are internal gates only. There is no independent holdout or source-attested validation in V1.
- Providers: no concrete external model provider or trusted host-attested local model runtime is connected.
- Privacy and hosting: V1 defaults to single-user/local storage; no hosted multi-tenant guarantees are made.
- Deployment: live CSP response headers and Netlify branch/deploy-context restrictions remain unverified.
- CSP scope: AVX-11 is OPEN — SUSPECTED S2. The WP-04 allowlist currently permits api.github.com through a wildcard response-header policy for all covered paths, although the importer need is on Intelligence. No unexpected request or exploit is observed; see PR #59 for the least-privilege review plan.
- Learning capture: complete source-to-ALK coverage and local diagnostic export remain open.

## Owner review

The V1 candidate requires substantive human review of every AI-authored remediation PR, enforcement and independent verification of the release gate, and resolution or explicit owner-accepted deferral of every item in the attached acceptance/open-items appendix.

**No production release is available from this draft.**