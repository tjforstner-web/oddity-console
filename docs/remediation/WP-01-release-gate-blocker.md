# WP-01 — Release gate verification

**Finding:** AVX-03  
**Status:** **BLOCKED — RULESET NOT VERIFIED.**  
**Ruleset application:** Not performed by this agent. Owner import and visual confirmation remain required.  
**Ruleset JSON:** `docs/remediation/WP-01-ruleset.json` (standard JSON; syntax validated after correction).  
**Verification date:** 2026-12-30; detector rechecked 2026-12-31.

## Capability and live evidence

- The owner-created `wp01-ruleset-admin` fine-grained PAT was not used by this agent. The owner subsequently reported that it no longer appears in the active-token list and believes it was revoked. No token value was requested or exposed.
- The available GitHub connector supports ruleset GET requests but no ruleset write operation.
- A connector GET of `/repos/tjforstner-web/oddity-console/rulesets?per_page=100` returned `[]`. This is not positive proof of enforcement.
- The corrected WP-01 detector workflow completed run #6 (run ID `52877247820`) with a fail-closed failure: **expected exactly one named ruleset; found 0**.
- That run's log reported the built-in `GITHUB_TOKEN` permissions as **Contents: read** and **Metadata: read**. The detector did not find a named ruleset visible to that credential. This result does not establish whether the ruleset is absent or whether the credential's visibility is insufficient; it is not a PASS.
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

The last two entries are the exact job/status contexts emitted by the repository workflows; their workflow display names are not the status-check context. The ruleset also requires a pull request, one approval, stale-approval dismissal, review-thread resolution, deletion blocking, and non-fast-forward blocking. It additionally retains Code Owner review and most-recent-push approval. No bypass actor is configured in the prepared JSON.

## Owner import instructions

See `docs/remediation/WP-01-OWNER-IMPORT.md`. Import the JSON through:

**Repository → Settings → Rules → Rulesets → New ruleset → Import a ruleset**

After saving, the owner must visually confirm: (1) enforcement Active, (2) both target branches, (3) all five required job contexts selected, and (4) no administrator bypass or other bypass actor. Return screenshots showing those values. The exact confirmation sentence is included in the owner instructions.

## CI detector

**Implemented in this PR; live verification has failed closed and remains incomplete.**

- Script: `scripts/verify-wp01-ruleset.mjs`
- Workflow: `.github/workflows/wp01-protection-detector.yml`
- It queries the live rulesets collection and the intended ruleset detail endpoint using the workflow's `GITHUB_TOKEN`.
- It fails closed if credentials/context are missing, the API denies access, the named ruleset is absent or duplicated, enforcement is not active, either branch is missing, any required job context is missing, required rules are missing, or the bypass list is non-empty.
- The workflow uses the repository's built-in `GITHUB_TOKEN` with `contents: read`. GitHub Actions does not expose a supported `administration: read` permission in the workflow-level `permissions` map. Run #6 reported only Contents and Metadata read permissions and found zero named rulesets. The result is inconclusive as to absence versus credential visibility; it cannot verify enforcement.
- The first detector workflow revision failed before creating a job because it requested an unsupported workflow permission. That permission was removed in commit `d12de924faa0c0ec7e124cbcaf3564b44645a263`.
- No positive live-ruleset verification is claimed. A mocked/config-file test is not a substitute for the live API check.

## Remaining independent release-gate evidence

Netlify production branch and deploy-context settings must still be verified separately. Confirm production branch `main` and that production publishing cannot occur from unprotected branches or deploy contexts. GitHub ruleset verification alone does not satisfy the Netlify portion of WP-01.

## Owner action required

1. Import `docs/remediation/WP-01-ruleset.json` using the UI path above.
2. Visually confirm all four policy items and return the requested screenshots.
3. Provide redacted Netlify production-branch/deploy-context evidence.

**WP-01 is not PASS.** It remains **BLOCKED — RULESET NOT VERIFIED** until the owner evidence and independent verification are complete. No merge, deployment, or publication is authorized by this PR.


## TURN N+8 — V1 detector path decision

**V1 path selected: Path A — owner-supplied evidence; detector advisory-only.**

The Actions built-in `GITHUB_TOKEN` currently reports Contents: read and Metadata: read, not repository Administration: read. It cannot reliably inspect repository rulesets. Therefore the detector cannot become an enforceable CI gate with the current credential. Applying the ruleset in the GitHub UI does not grant the workflow token additional API visibility.

- The workflow has been downgraded to an advisory visibility check using `continue-on-error: true`. Its output remains useful diagnostic evidence, but it is not a required check, cannot prove enforcement, and cannot block or certify a release.
- V1 verification depends on owner-supplied screenshots of the actual saved ruleset: Active enforcement, both target branches, all five required check contexts, and no bypass actors. The screenshots must be reviewed against the prepared JSON and the branch/PR requirements.
- Netlify production branch and deploy-context restrictions remain a separate evidence requirement.
- **Path B — deferred to V1.1:** add a repository secret backed by a fine-grained token with repository Administration: read only, then restore automated live verification. This is optional and is not requested or assumed in V1.

**WP-01 remains BLOCKED — RULESET NOT VERIFIED.** It cannot be marked PASS until owner evidence is received and reviewed and the Netlify publishing restriction is independently evidenced. The advisory detector's green workflow status, if any, is not evidence of enforcement.
