# WP-01 — Release gate verification

**Finding:** AVX-03  
**Status:** APPLIED BY OWNER — PENDING VERIFICATION EVIDENCE.  
**Ruleset application:** Not performed by this agent. Owner import is required.  
**Ruleset JSON:** `docs/remediation/WP-01-ruleset.json` (standard JSON; syntax validated after correction).  
**Verification date:** 2026-12-30.

## Capability and live evidence

- The session did not contain the owner-created `wp01-ruleset-admin` PAT. No token value was requested or exposed.
- The available GitHub connector supports ruleset GET requests but no ruleset write operation.
- A live GET of `/repos/tjforstner-web/oddity-console/rulesets?per_page=100` returned the raw response `[]`.
- The collection is therefore currently empty in the connector's view. No ruleset was applied by this agent.
- Earlier branch metadata reported `protected: false` for both `main` and `gh-pages`. This must be rechecked after owner import.
- Netlify production deploy-context configuration remains independently unverified.

## Ruleset configuration verification

The prepared JSON is standard JSON and parses successfully. It targets both `refs/heads/main` and `refs/heads/gh-pages`, sets enforcement to `active`, and has an empty `bypass_actors` array.

Required GitHub check contexts:
- `Node.js 22 regression suite`
- `Node.js 24 regression suite`
- `Node.js 26 regression suite`
- `aci-hash` — actual job context for the specialist asset hash manifest workflow.
- `browser-smoke` — actual job context for Chromium browser acceptance.

The last two entries are the exact job/status contexts emitted by the repository workflows; their workflow display names are not the status-check context. The ruleset also requires a pull request, one approval, stale-approval dismissal, review-thread resolution, deletion blocking, and non-fast-forward blocking. It additionally retains Code Owner review and most-recent-push approval. No bypass actor is configured.

## Owner import instructions

See `docs/remediation/WP-01-OWNER-IMPORT.md`. Import the JSON through:

**Repository → Settings → Rules → Rulesets → New ruleset → Import a ruleset**

After saving, the owner must visually confirm: (1) enforcement Active, (2) both target branches, (3) all five required job contexts selected, and (4) no administrator bypass or other bypass actor. Return screenshots showing those values. The exact confirmation sentence is included in the owner instructions.

## CI detector

**Implemented in this PR; live verification pending.**

- Script: `scripts/verify-wp01-ruleset.mjs`
- Workflow: `.github/workflows/wp01-protection-detector.yml`
- It queries the live rulesets collection and the intended ruleset detail endpoint using the workflow's `GITHUB_TOKEN`.
- It fails closed if credentials/context are missing, the API denies access, the named ruleset is absent or duplicated, enforcement is not active, either branch is missing, any required job context is missing, required rules are missing, or the bypass list is non-empty.
- The workflow uses the repository's built-in `GITHUB_TOKEN` with `contents: read`. GitHub Actions does not expose a supported `administration: read` permission in the workflow-level `permissions` map, so the built-in token cannot be elevated to read rulesets through YAML. If the API returns 403, the detector fails closed. The capability needed for a successful live read is a fine-grained credential with **repository Administration: read**; a repository secret could supply one only if the owner later explicitly chooses that route. No PAT or repository secret is requested or added now.
- The first detector workflow revision failed before creating a job because it requested an unsupported workflow permission. That permission was removed in commit d12de924faa0c0ec7e124cbcaf3564b44645a263. The corrected workflow is awaiting CI. The detector has not yet been verified against a live configured ruleset. Its CI result is pending; it is not evidence that protection is active.
- No positive live-ruleset verification is claimed. A mocked/config-file test is not a substitute for the live API check.

## Remaining independent release-gate evidence

Netlify production branch and deploy-context settings must still be verified separately. Confirm production branch `main` and that production publishing cannot occur from unprotected branches or deploy contexts. GitHub ruleset verification alone does not satisfy the Netlify portion of WP-01.

## Owner action required

1. Import `docs/remediation/WP-01-ruleset.json` using the UI path above.
2. Visually confirm all four policy items and return the requested screenshots.
3. Provide redacted Netlify production-branch/deploy-context evidence.

**WP-01 is not PASS.** It remains pending owner visual evidence and independent verification. No merge, deployment, or publication is authorized by this PR.
