# WP-01 owner import and verification instructions

**Current state:** prepared ruleset only. It has not been imported or applied by this agent. Do not treat this file as proof of enforcement.

## Ruleset file

- Exact path: `docs/remediation/WP-01-ruleset.json`
- Format: standard JSON (`.json`), not JSONC.
- Comment stripping: not applicable; the file contains no JSON comments.

## Import

1. Open the repository: `tjforstner-web/oddity-console`.
2. Navigate to **Repository → Settings → Rules → Rulesets → New ruleset → Import a ruleset**.
3. Import `docs/remediation/WP-01-ruleset.json`.
4. Save the imported ruleset with enforcement set to **Active**.

## Required-check context mapping

The JSON uses the actual GitHub status-check job contexts emitted by the workflows:
- `Node.js 22 regression suite`
- `Node.js 24 regression suite`
- `Node.js 26 regression suite`
- `aci-hash` — the specialist asset hash manifest workflow's job
- `browser-smoke` — the Chromium browser acceptance workflow's job

The final two are job contexts, not the workflow display names. Selecting the workflow display title instead may not protect the intended job.

## Four visual confirmations required

After import, inspect the saved ruleset and confirm all four:

1. **Enforcement:** Active.
2. **Target branches:** both `main` and `gh-pages`.
3. **Required checks:** all five contexts above are selected.
4. **Bypass list:** no administrator bypass and no other bypass actor.

Please return screenshots that show the saved ruleset's enforcement, target branches, required checks, and complete bypass list. Redact unrelated private information, but do not crop out the policy values.

Once confirmed, send exactly:

**“WP-01 ruleset imported and visually confirmed: Active; main and gh-pages targeted; all five required checks selected; no administrator bypass. Screenshots attached.”**

WP-01 remains **APPLIED BY OWNER — PENDING VERIFICATION EVIDENCE** until those screenshots are reviewed. It is not PASS.


## Independent reviewer / Code Owner readiness

**Additional pre-activation check discovered by the ApexVoidX V1 Release Assurance Agent (2027-01-02):**

The candidate `.github/CODEOWNERS` currently contains only:

```
* @tjforstner-web
```

The prepared ruleset requires both one approving review and approval from a Code Owner. The current remediation pull requests, including WP-01 and WP-03, are authored by `@tjforstner-web`. GitHub does not permit pull-request authors to approve their own pull requests. A sole code owner who is also the PR author therefore cannot supply the required Code Owner approval for their own PR.

Before activating this ruleset, the owner must nominate at least one additional trusted human engineer (or a team with repository write permission) and include that reviewer/team in the appropriate `CODEOWNERS` entries. Do not invent a username, grant access without owner direction, or treat an AI agent/Copilot comment as the independent human review required by G-12. The second reviewer must have repository write permission and must be able to review the final post-push diff.

The reviewer topology is part of release-gate readiness and should be included in the owner's configuration screenshots / evidence. The current four visual confirmations below remain necessary; they are not sufficient until the Code Owner assignment is also viable for owner-authored pull requests.

Official GitHub references:
- [About code owners](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)
- [Approving a pull request with required reviews](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews)

