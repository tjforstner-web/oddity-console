# APEXVOIDX V1 — Turn N+8 acceptance and owner-action correction

**Purpose:** Superseding addendum to the earlier acceptance/open-items appendix. This addendum corrects owner-acceptance status and the OA numbering for the current remediation continuation. It does not authorize merge, deployment, publication, migration, or release.

## Acceptance checklist corrections

| Item | Corrected V1 disposition | PR state |
|---|---|---|
| G-07 — ALK source coverage | **OWNER ACCEPTED as V1 closure**, within the exact coverage matrix, tests, boundaries and exclusions documented in PR #61. | PR #61 remains draft/open for substantive review and merge. |
| G-10 — local diagnostics | **OWNER ACCEPTED as V1 closure**, within the exact local-only, owner-triggered, privacy-safe scope documented in PR #60. | PR #60 remains draft/open for substantive review and merge. |

Owner acceptance is a scope/closure decision; it is not the same as PR merge, production integration, deployment, or release authorization. The checklist must not downgrade G-07 or G-10 to "draft only" merely because their PRs remain drafts.

PR #61's exact-head acceptance record states Node 22/24/26 PASS, candidate source hash PASS, Chromium PASS and responsive artifact PASS on `2de2855e07fe59bf10f12786a4c94c7948cc0010`. PR #60's exact-head acceptance record states Node 22/24/26 PASS, source hash PASS and Chromium PASS on `898ea3d3c9288d38110a4ff66e8c993d1e233e49`. Those remain candidate-branch results, not production results.

## OA-08 — CLOSED: F1 deferred

**OA-08 is CLOSED as a V1 scope decision.** F1 is deferred to V1.1/V2 as a separate historical-import resilience track, not a WP-03 task. Existing candidate work and red-on-revert evidence remain preserved for later reconciliation. This closure does not claim that the underlying F1 engineering issue has been fixed.

## WP-01 detector path decision

**V1 Path A selected:** owner-supplied GitHub screenshots are the evidence source; the built-in-GITHUB_TOKEN detector is advisory-only because it cannot read repository rulesets without Administration: read. The workflow may report inability to verify, but its status is not proof of enforcement and is not a required release check.

**Path B deferred to V1.1:** a repository secret backed by a fine-grained credential with repository Administration: read may enable automatic live verification. No new secret or token is requested in V1.

WP-01 remains **BLOCKED — RULESET NOT VERIFIED** until owner screenshots establish Active enforcement, both target branches, all five required job contexts, and no bypass actors, and Netlify production publishing restrictions are separately evidenced. Owner evidence must be reviewed. Under the accepted V1 Path A, configuration-based manual verification from the requested screenshots plus separate Netlify evidence is the accepted closure route; the detector limitation remains explicitly documented as residual V1 risk.

## Current OWNER ACTION LIST

### Gate and evidence

**OA-01 — Apply WP-01 ruleset from PR #58 via GitHub UI.**
- Status: **OWNER TO APPLY**. The temporary `wp01-ruleset-admin` token is reported absent from the active-token list and is treated as revoked; do not recreate it.
- Import `docs/remediation/WP-01-ruleset.json` using Repository → Settings → Rules → Rulesets → New ruleset → Import.
- Supply screenshots showing Active enforcement, `main` and `gh-pages`, all five required check contexts, and an empty bypass list/no administrator bypass.
- Path A is the V1 assumption. The detector is advisory-only.

**OA-02 — Verify Netlify publishing restrictions and deployed `/intelligence/` response headers.**
- Confirm production publishing is restricted to protected `main` and branch/deploy contexts cannot bypass the gate.
- Supply redacted deploy-context evidence and deployed Content-Security-Policy response headers/HAR.
- Do not expose cookies, authorization headers, credentials or unrelated personal data.

### Review and owner decisions

**OA-03 — Review PR #47 (WP-02).**
- Substantively review the FNV-1a limitation, v2 full-record coverage, migration preview/apply/rollback and original-byte preservation.
- PR remains draft pending owner review.

**OA-04 — Review Design A confirmation and eventual PR #48 implementation.**
- Design A is confirmed as the V1 direction.
- Review the full Native Store conversion only after exact-head deterministic and persistent-profile Chromium acceptance.
- PR #48 remains draft; no merge is authorized.

**OA-05 — Retain AVX-11 as SUSPECTED S2.**
- Preserve the suspected wildcard CSP scope-expansion finding.
- Do not downgrade or claim exploit evidence.

**OA-06 — Review PR #49 (WP-04) and PR #51 (WP-06).**
- Review their documented scope, exact-head CI evidence and limitations.
- Both remain draft/open pending substantive owner review.

**OA-07 — Confirm the four V1 owner defaults.**
- AVX-07: local owner assertion, not authentication.
- AVX-08: internal gate only, not independent validation.
- G-12: local/single-user V1.
- R-01 through R-05: retain historical branches, specialist stores and compatibility routes.
- Status: owner confirmation/override still requested; no stronger default is inferred.

**OA-08 — CLOSED: F1 deferred to V1.1/V2.**
- Separate historical-import resilience track; not a WP-03 item.
- Closure is a V1 scope decision, not a fix claim.

**OA-09 — WP-01 detector path.**
- Path A assumed for V1: accept the credential limitation, use owner screenshots and keep the detector advisory-only.
- Path B (Administration: read repository secret) deferred to V1.1.
- Owner may override Path A, but no secret is to be added without explicit direction.

**OA-10 — Final release/tag authorization.**
- Deferred until WP-01, all required technical gates, substantive review, integration and exact-head CI are complete.
- No V1 tag or release is authorized now.

## Open-items appendix

- **WP-01 / AVX-03:** BLOCKED — RULESET NOT VERIFIED. Owner UI application and evidence outstanding; Netlify publishing restriction evidence outstanding. Detector advisory-only.
- **WP-02 / AVX-01, G-02:** implemented candidate; PR #47 draft, owner review outstanding. FNV-1a remains non-cryptographic.
- **WP-03 / AVX-02, G-01:** OPEN. Design A selected. Old shared/exclusive coordinator deleted. Native Store and remaining 14 store categories not yet fully converted; no no-lost-write claim.
- **WP-04 / AVX-04, G-03:** candidate complete pending owner review; deployed response-header evidence outstanding. AVX-11 remains SUSPECTED S2.
- **WP-06 / AVX-06, G-05:** candidate complete pending owner review; heuristic limitations retained.
- **G-07:** OWNER ACCEPTED as V1 closure within PR #61's documented boundaries; PR draft/open for review and merge.
- **G-10:** OWNER ACCEPTED as V1 closure within PR #60's documented boundaries; PR draft/open for review and merge.
- **F1:** OA-08 CLOSED as a V1 scope decision; deferred to V1.1/V2. No fix claim.
- **AVX-11:** SUSPECTED S2; retain.
- **OA-07 four owner defaults:** written owner confirmation/override still requested.
- **OA-10:** final tag/release authorization deferred.

**Unchanged safeguards:** no merge to `main` or `gh-pages`, production push, deployment, publication, migration, benchmark change, V1 tag, or V1-complete claim is authorized by this addendum.


## TURN N+8 — WP-03 progress correction

The Native Store category is now **PARTIALLY CONVERTED**, not untouched: Design A readiness/bootstrap, election-bound adapter, Native Store UI mutation routing, and Recovery Package commit gating have been implemented on PR #48. It remains OPEN because exact-head CI, persistent-profile Design A acceptance, complete caller/bypass audit, and WAL journal integration are outstanding. The other 14 writer categories remain NOT CONVERTED.
