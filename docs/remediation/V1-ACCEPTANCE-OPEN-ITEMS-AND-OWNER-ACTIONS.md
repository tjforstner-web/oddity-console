# APEXVOIDX V1 — Acceptance checklist, open-items appendix and owner actions

**Status:** REMEDIATION CANDIDATE — NOT TAGGED, NOT MERGED, NOT RELEASED.
**Snapshot date:** 2026-12-30.
**Baseline:** main 4c48b184315cb4ec7e65391bbd6368bd4ff16e3a; gh-pages dc01353a5c617ae98ab4ba8ed78247e050fd2539.
**Frozen rating:** 3.8/5 — unchanged.
**Production:** no remediation PR merged or deployed.

> **TURN N+8 SUPERSESSION NOTICE:** The owner-action numbering and G-07/G-10 acceptance statuses in this earlier snapshot are superseded by [V1-TURN-N+8-ACCEPTANCE-OWNER-ACTIONS.md](V1-TURN-N+8-ACCEPTANCE-OWNER-ACTIONS.md). Use that addendum as the current list. In particular, earlier OA-08 (live Netlify response headers) is now OA-02; current OA-08 is CLOSED as the F1 V1.1/V2 deferral. G-07 and G-10 are OWNER ACCEPTED as V1 closures while PR #61 and PR #60 remain draft/open for review and merge.

This is the working appendix intended to travel with a future V1 tag. It is not a declaration that V1 is complete. CI conclusions below refer to the exact tested heads stated, not to every later documentation tip.

## Work-package disposition

| Package | Finding scope | Current disposition | PR |
|---|---|---|---|
| WP-01 | AVX-03 | **BLOCKED — RULESET NOT VERIFIED**. main and gh-pages branch metadata unprotected; rulesets endpoint returned []; Netlify production deploy-context settings unavailable. No detector or fake enforcement added. | #58 |
| WP-02 | AVX-01, G-02 | Implemented on draft branch. Versioned full-record deterministic representation; explicit preview/apply/rollback migration. Guarantee is FNV-1a 32-bit non-cryptographic, precisely limited in docs; not RFC 8785 or adversarially secure. Node 22/24/26, ACI hash and Chromium passed on tested head 26a801219bac8ef18af8c3ea25245237a4ffc156. | #47 |
| WP-03 | AVX-02, G-01 | **SCOPED DEFERRAL**. Full browser-local writer inventory published; no complete cross-context lock/transaction implementation or no-lost-write claim. | #48 |
| WP-04 | AVX-04, G-03 | Source CSP alignment and cross-policy tests pass. Baseline-only branch ef18e8783efc86f4346c287eccd681418d537f1a failed two CSP assertions on Node22 (382 tests, 374 pass, 2 fail, 6 TODO). Implementation head a7a1456147263240e539bb50fb72141a6407ffe7 passed Node22/24/26, ACI and Chromium. Live production response headers and deploy contexts remain UNVERIFIED; AVX-11 scopes the wildcard allowlist risk. | #49 |
| WP-05 | AVX-05 | Provider-supplied locality no longer bypasses egress; localEngine/localVoice flags cannot attest locality. No actual model adapter connected. Baseline-only branch 21a04771710e05430dc9ddd22d7c765c125ffa12 failed five locality assertions on Node22 (383 tests, 372 pass, 5 fail, 6 TODO). Implementation head 4f0eb7ef96269e47924ee572df987d05db57e6a6 passed Node22/24/26, ACI and Chromium. | #50 |
| WP-06 | AVX-06, G-05 | Heuristic credential-value scanning added; field-name checks retained; values not echoed. Baseline-only branch 39d8b90f09e12c224853ef29050994ba6a6b2916 failed three scanner assertions on Node22 (384 tests, 375 pass, 3 fail, 6 TODO). Implementation head f54dd06043bfaf6d4535531a9131debe34b3bf1e passed Node22/24/26, ACI and Chromium. Scanner remains incomplete/heuristic. | #51 |
| WP-07 | AVX-07, G-04 | **OWNER DEFAULT APPLIED — subject to reversal on owner override.** V1 local owner assertion, not authenticated. Expanded implementation head 3a8b670205b28457aa6d2f5d42bf7a6a81eb7e33 passes Node22/24/26, ACI hash and Chromium (Node22: 384 tests, 378 pass, 0 fail, 6 TODO). Expanded baseline-only branch c78efa9560ffae307db357bee03177744d719f55 failed three disclosure tests on Node22 (384/375/3/6). Latest decision-record-only tip 6a78ff011984c1a509bc7169a86b85857ad7cad2 also passed Node22/24/26, ACI hash and Chromium. | #52 |
| WP-08 | AVX-08, G-08 | **OWNER DEFAULT APPLIED — subject to reversal on owner override.** Caller-supplied comparisons are internal gates only; independentHoldout and independentValidation are false; no stronger claim. Baseline-only branch 5b65b9703fdf95e00966e7e76652201a11d2b64f failed the new qualification test (Node22: 381 tests, 374 pass, 1 fail, 6 TODO). Implementation head 2b0ff1387e5bf5a2699f984b9f6d89888449ab91 passed Node22/24/26, ACI and Chromium. Latest documentation tip bd31739ee7eba7853cf02ec8088024b03a1c1a84 also passed Node 22/24/26, ACI hash and Chromium. No independent holdout is implemented. | #53 |
| WP-09 | AVX-09, G-06 | Owner-reported outcome separated from evidence metadata; execution assertion does not imply independent execution. Red-before baseline branch failed four new cases; implementation head 64500dc1f96a070744df738a99d715ddae87a3df passed Node22/24/26, ACI and Chromium. Latest doc-only head e65816dea2a09a815462d66517c35e34fa9bc553 also passed Node22/24/26, ACI and Chromium. References are not fetched or authenticated. | #54 |
| WP-10 | AVX-10 | **OWNER DEFAULT APPLIED — subject to reversal on owner override.** Repository remains public; no visibility change made; owner intent remains unconfirmed. | #55 |
| WP-11 | G-01–G-12 | Gap register, initial source-to-ALK matrix and local-only diagnostics constraints recorded. G-07 source coverage and G-10 health-report implementation remain open. | #56 |
| WP-12 | R-01–R-05 | **OWNER DEFAULT APPLIED — subject to reversal on owner override.** Retain branches, specialist stores and compatibility routes; no deletion, archival or consolidation. | #57 |
| New finding | AVX-11 — SUSPECTED, S2 | The WP-04 `api.github.com` connect-src addition is in a wildcard `/*` response-header CSP, broader than the Intelligence importer route. Scope expansion is source-confirmed; exploit/unexpected request not observed. Open risk record and least-privilege closure plan; see PR #59. | #59 |

All listed PRs are draft-only and target main at the pinned baseline. PR #58 records the WP-01 blocker. No PR is merged. A human owner must review all code and decision records before merge.

## Version 1 acceptance checklist

| Acceptance condition | Status | Evidence / remaining requirement |
|---|---|---|
| Baseline pinned | PASS | main and gh-pages SHAs listed above; baseline CI 5/5 passed. |
| Benchmark freeze preserved | PASS | Frozen 3.8/5 benchmark untouched. |
| AVX-01 integrity coverage | PASS ON DRAFT BRANCH | WP-02 full-field coverage and migration tests pass on tested head; FNV-1a limitation must remain explicit. |
| AVX-02 / no concurrent canonical-record loss | BLOCKED / OPEN | WP-03 cross-store transaction/lock contract and deterministic interleaving suite not implemented. |
| AVX-03 production release gate | BLOCKED — RULESET NOT VERIFIED | GitHub branches unprotected; repository rulesets []; Netlify production-only deploy rule not independently obtained. |
| AVX-04 CSP alignment | PASS ON DRAFT BRANCH; LIVE UNVERIFIED | Source policy and tests pass. Need deployed /intelligence/ response CSP headers and live runtime check. Related AVX-11 SUSPECTED S2 tracks wildcard allowlist scope expansion. |
| AVX-05 provider locality | PASS ON DRAFT BRANCH | Caller-controlled locality flags no longer bypass egress. No provider adapter exists or is claimed. |
| AVX-06 secret value scan | PASS ON DRAFT BRANCH | Heuristic scanner and synthetic tests pass; cannot detect all secrets. |
| AVX-07 owner authorization | OWNER DEFAULT APPLIED; IMPLEMENTATION PASS | Lesson, recovery, Native Store start-empty, stewardship restore, local signal promotion and strategy gates are labelled as unauthenticated local assertions. Expanded exact implementation head passed Node22/24/26, ACI and Chromium; latest doc-only tip 6a78ff011984c1a509bc7169a86b85857ad7cad2 also passed Node22/24/26, ACI and Chromium. |
| AVX-08 evaluation semantics | OWNER DEFAULT APPLIED | Internal caller-supplied comparison only; independent holdout not built. Baseline-only red test failed as expected; exact implementation/documentation head bd31739ee7eba7853cf02ec8088024b03a1c1a84 passed Node22/24/26, ACI and Chromium. |
| AVX-09 outcome provenance | PASS ON CURRENT DRAFT HEAD | Node22/24/26, ACI hash and Chromium pass on latest doc-updated head e65816dea2a09a815462d66517c35e34fa9bc553. No evidence source is fetched/authenticated. |
| AVX-10 visibility intent | OWNER DEFAULT APPLIED | Repository remains public. Owner intent is still unconfirmed; no visibility setting changed. |
| G-01 through G-12 | PARTIAL / OPEN ITEMS VISIBLE | G-01 remains open; G-07 and G-10 carry named scoped deferrals and closure plans; G-11 unverified; G-04/G-08/G-12 have explicit defaults; see gap map below. |
| R-01 through R-05 | OWNER DEFAULT APPLIED | Retained with rationale; no branches/stores/routes deleted or consolidated. |
| Reproducible full verification procedure | PARTIAL | Commands npm test and npm run test:browser established; CI logs are execution evidence. Not locally rerun in this environment. |
| Version tag, changelog, release notes | NOT CREATED | Changelog/release-note drafts exist, but no integrated final commit or V1 tag exists; OA-06 identifies the owner tag/release action after WP-01 and PR integration. |
| Protected production branch passes full CI | BLOCKED | WP-01 has not passed; main and gh-pages remain unprotected. No merge to production is allowed. |
| AVX-11 wildcard CSP scope | OPEN — SUSPECTED S2 | Site-wide `/*` response CSP permits api.github.com for all covered pages; no exploit observed. Needs least-privilege review and live validation (PR #59). |
| All S0–S2 findings remediated or formally decided | OPEN / PARTIAL | AVX-02 is deferred, AVX-03 is blocked, AVX-04 has live deployment evidence outstanding, and new AVX-11 remains suspected/open. No S0–S2 item is hidden or downgraded. |
| Every UNVERIFIED item visible with named owner and plan | PASS — DOCUMENTED | See open-items appendix and OWNER ACTION LIST; live Netlify headers, deploy contexts, cross-context concurrency, ALK coverage and health-report implementation remain explicitly open/deferred. |

## Gap register status

- **G-01:** OPEN. Cross-context serialization deferred in WP-03; complete writer inventory, async writer contract, two-context red/green tests and persistent-profile Chromium test required.
- **G-02:** PASS ON WP-02 DRAFT BRANCH. Material-field and nested tamper coverage; integrity primitive remains explicitly non-cryptographic.
- **G-03:** PASS ON WP-04 DRAFT BRANCH for committed policies; live response headers remain UNVERIFIED with OA-05.
- **G-04:** OWNER DEFAULT APPLIED. V1 local single-user owner assertions; not authenticated. No trusted identity boundary claimed.
- **G-05:** PASS ON WP-06 DRAFT BRANCH. Value-pattern heuristics and field-name scanning; false positives and false negatives remain possible.
- **G-06:** PASS ON WP-09 TESTED IMPLEMENTATION HEAD. Owner assertion separated from source-reference metadata; source verification remains absent.
- **G-07:** SCOPED DEFERRAL — coverage completeness not claimed. Named verification owner: ApexVoidX remediation agent. Closure plan: inventory every canonical operation entrypoint and ALK write path across Scanner, Vault, Native Browsing, ACI, HODE, CLR, governance, recovery, local development/audit capture, CI/connector import and backup/restore. For each path record source function, canonical owner, event type, provenance, result/negative outcome, retry/idempotence and any excluded path with rationale. Add deterministic success/failure/abort/recovery event tests and prove that raw user text and credentials are not copied. Run Node and Chromium tests on the exact branch.
- **G-08:** OWNER DEFAULT APPLIED. Caller-supplied comparisons are internal gates only. Source-attested cases plus independent holdout evidence are required before stronger claims; neither is built in V1.
- **G-09:** SCOPED LIMITATION. No claim of reasoning monitorability for disconnected models. Maintain a connected-adapter inventory; verify only actually connected adapter calls and attributed outputs. No provider adapter is currently connected.
- **G-10:** SCOPED DEFERRAL — runtime health report/export not implemented. Named verification owner: ApexVoidX remediation agent. Closure plan: implement a user-triggered, local-only report containing app/store health, schema/version, counts, chain/quarantine state and normalized test/error status only. Exclude raw records, claim text, evidence content, source URLs that may expose private research, credentials, cookies, tokens and storage bytes by default. No fetch/XHR/sendBeacon/telemetry. Add a preview and explicit export action; do not create a file until the user invokes export. Privacy tests must seed synthetic credentials/private text in every store, assert the default report omits them, assert no egress, and exercise partial-store failure.
- **G-11:** UNVERIFIED. Production /intelligence/ CSP headers and effective Netlify deploy-context configuration unavailable. OA-02/OA-05 below.
- **G-12:** OWNER DEFAULT APPLIED. V1 remains local/single-user; no hosted multi-tenant architecture or tenant-isolation claim.

## Open-items appendix

1. WP-01 is BLOCKED — RULESET NOT VERIFIED. No GitHub protection rule was changed; no detector has been faked.
2. WP-03 is deferred; cross-store multi-tab safety is not established.
3. WP-04 live production headers are not observed; source config and CI are not deployment proof.
4. WP-07 expanded fail-before branch c78efa9560ffae307db357bee03177744d719f55 failed three disclosure tests on the baseline; expanded implementation head 3a8b670205b28457aa6d2f5d42bf7a6a81eb7e33 passed Node22/24/26, ACI and Chromium. Latest decision-record-only tip 6a78ff011984c1a509bc7169a86b85857ad7cad2 also passed Node22/24/26, ACI hash and Chromium.
5. WP-08 baseline red and implementation green are recorded; latest doc-updated tip bd31739ee7eba7853cf02ec8088024b03a1c1a84 has Node 22/24/26, ACI hash and Chromium PASS. WP-09 latest documentation tip has passed its full CI matrix.
6. G-07 ALK source-to-event coverage carries a scoped deferral with a named verification owner and module-by-module closure plan; coverage is not claimed until the matrix and event tests are complete.
7. G-09 monitorability of disconnected AI reasoning remains outside V1 and is not claimed.
8. G-10 local health report/diagnostics carry a scoped deferral with a named verification owner and privacy-preserving implementation/test plan; no report/export capability is claimed.
9. G-11 live Netlify production headers and deploy-context settings remain unverified.
10. Repository visibility intent is unconfirmed; public default is retained without changing settings.
11. WP-02, WP-04–WP-09, and AVX-11 are draft PRs; owner review and WP-01 gate precede any merge. PRs share the same frozen baseline and must be rebased/reconciled in dependency order before merge.
12. The V1 changelog and release notes exist as clearly marked UNRELEASED drafts on WP-11. No Version 1 tag, integrated release candidate, main/gh-pages merge or production deployment was created. The available GitHub connector has no tag-creation operation; do not fabricate a tag or label the separate draft branches as a released version. No new data migration was run against owner records.
13. AVX-11 is OPEN — SUSPECTED S2. The wildcard CSP permits `https://api.github.com` for all pages covered by `for = "/*"`; only the Intelligence importer has a documented need. No unexpected request or exploit was observed. See PR #59. Named verification owner: ApexVoidX remediation agent; plan: evaluate constrained importer/data path and least-privilege CSP policy, add route-effective-policy tests and live-response verification.
14. V1 tag/release creation remains unperformed. The available GitHub connector exposes branch ref updates but no git tag/release creation operation. The owner must create the tag from the final, merged and approved release commit after WP-01, review and exact-head CI are complete; until then the release notes remain UNRELEASED.

## OWNER ACTION LIST

### Gate first

**OA-01 — Configure and evidence GitHub release rules.**
- Imperative: Open GitHub Repository → Settings → Rules → Rulesets and configure rulesets for both main and gh-pages.
- Closes: AVX-03 / WP-01 / acceptance condition 5.
- Required rules: require PR; at least one owner approval; require Node 22, Node 24, Node 26, ACI hash and Chromium browser acceptance; require conversation resolution; block force-push and deletion; disable administrator bypass.
- Return: exported ruleset JSON or screenshots showing all required rules for both branches.
- Agent next: independently read actual rulesets and branch state, compare every policy element, then add and test a CI detector. If administration read remains unavailable, retain BLOCKED status.
- Parallel work: WP-02–WP-12 remain draft-only; no production merge.

**OA-02 — Confirm Netlify production publishing is restricted to main.**
- Imperative: In Netlify, open Project apexvoidx → Site configuration → Build & deploy → Continuous deployment / Branches; confirm production branch main and disable production publishing from unprotected branch/deploy contexts.
- Closes: AVX-03 / WP-01 and G-11 deploy-context portion.
- Return: screenshot or redacted authenticated configuration export showing production branch and branch/deploy-context policies.
- Agent next: verify published policy and relate it to GitHub protected-branch evidence; only then can WP-01 progress.
- Parallel work: code remediation and tests continue on draft branches.

### Owner decisions

**OA-03 — Confirm repository visibility intent or override the applied default.**
- Imperative: State whether the current public GitHub repository is intentional, or provide an explicit instruction to change it later.
- Closes: AVX-10 intent-unknown portion.
- Evidence: written owner decision in this conversation.
- Agent next: record the decision; any future visibility change requires a separate authorized operation.
- Parallel work: repository remains public; no setting is changed.

**OA-04 — Perform substantive human review of the draft remediation PRs before any merge.**
- Imperative: Review PRs #47–#59, including each code diff, decision record and residual limitation; approve only after WP-01 is enforced and exact-head checks pass.
- Closes: owner-review requirement and AI-authored change review.
- Return: substantive GitHub review approvals and requested changes.
- Agent next: address review findings, reconcile/rebase PRs in dependency order, and rerun checks.
- Parallel work: no merge, production deploy, rating change or record migration occurs.

### Evidence only

**OA-05 — Provide live production CSP response evidence.**
- Imperative: Capture the deployed /intelligence/ response headers and CSP behavior using a redacted HAR or response-header capture; alternatively provide authenticated Netlify deployment details showing effective deployed headers.
- Closes: AVX-04 live verification / G-03 / G-11 header portion.
- Return: redacted response-header capture or HAR; remove cookies, authorization values and unrelated user data.
- Agent next: compare all active CSP headers and meta-policy intersection with the importer request origin, then record the live runtime outcome.
- Parallel work: source-level CSP fix and CI regressions remain on PR #49.

**OA-06 — Create the Version 1 tag and release after integration is approved.**
- Imperative: After WP-01 is independently verified, the remediation PRs are rebased/reconciled and merged through the enforced PR gate, exact-head checks pass, and substantive human reviews are complete, create the V1 tag from the final integrated release commit in GitHub Releases → Draft a new release. Do not tag the frozen baseline or any individual draft branch.
- Closes: Version tag, changelog and release-notes acceptance condition.
- Return: the created tag name, tagged commit SHA, and GitHub Release URL; attach the current acceptance/open-items appendix and honest release notes.
- Agent next: verify the tag points to the final integrated commit, confirm the appendix and changelog are included, and independently recheck the release metadata. The current connected GitHub tools have no tag/release creation action, so the owner must perform this dashboard step.
- Parallel work: draft PR reviews, CI and open-item verification continue; no release is implied until this action is complete.

No other item currently requires an owner-only action. WP-03, G-07, G-09 and G-10 are agent engineering/verification tasks and remain open independently of this list.

## Release guard

This appendix does not authorize deployment, publication, production promotion, record migration, provider activation, benchmark change, branch deletion, visibility change, PR merge or tag creation. The V1 tag cannot be created until the appendix is current, exact-head CI is reconciled, and owner gate/review steps are complete. WP-01 remains BLOCKED until independently verified.

---

AI-authored working appendix. Substantive human owner review required before merge or release.

## Turn N+3 addendum — 2026-12-30

This addendum supersedes earlier WP-03 concurrency wording and records the new evidence without changing the frozen benchmark or production branches.

### OWNER ACTION LIST — current

- **OA-01 — GitHub release gate:** WP-01 remains **BLOCKED — RULESET NOT VERIFIED**. An owner-ready ruleset JSON is prepared at `docs/remediation/WP-01-ruleset.json` on PR #58's branch, with a repository-wide `.github/CODEOWNERS`. It targets `main` and `gh-pages`; requires `Node.js 22 regression suite`, `Node.js 24 regression suite`, `Node.js 26 regression suite`, `aci-hash`, and `browser-smoke`; dismisses stale approvals; requires approval of the most recent reviewable push and Code Owner review; blocks force-push and deletion; and has no bypass actors. Do not apply until the owner has reviewed the exact ruleset and admin access is available.
- **OA-02 — Netlify production evidence:** obtain the deployed `/intelligence/` response headers and verify the effective CSP and deploy-context settings. Source tests do not prove live deployment.
- **OA-03 — WP-02 owner review:** review PR #47 and its explicit v1-accepts/v2-rejects AVX-01 demonstrations. FNV-1a 32-bit remains the V1 integrity primitive; no SHA-256 migration.
- **OA-04 — WP-03:** review the selected Design A decision record. Multi-tab concurrent writes are deliberately unsupported in V1; every non-writer tab must be read-only. Do not accept WP-03 until the complete writer/caller inventory is converted and all deterministic and persistent-profile Chromium tests pass on one exact head.
- **OA-05 — AVX-11:** retain as SUSPECTED S2; no action or severity change in this turn.
- **OA-06 — release/tag:** only after all work-package integration, WP-01 verification, and owner acceptance; no tag or release is authorized by this addendum.

### OPEN ITEMS APPENDIX — current

1. **WP-01:** ruleset prepared, not applied. The repository rulesets read returned an empty list. The gate remains blocked.
2. **WP-02:** both requested AVX-01 red/green demonstration tests are present in `tests/native-store-integrity-v2.test.js` on PR #47. They use the same `outcome.evidence` field: v1 verification remains VALID after tampering; migrated v2 verification becomes INVALID after the same tampering. PR #47 reports exact-head Node 22/24/26, ACI and Chromium PASS. Owner review remains pending.
3. **WP-03 residual risk:** “This design was chosen as the V1 concurrency model. It does not claim full safety under every browser configuration. Where navigator.locks is unavailable, writes fail closed and the UI surfaces read-only mode. This is recorded as a residual risk, not a solved problem. Any future claim of concurrency safety must cite the design and the tested browser matrix.” Design A is selected; implementation remains OPEN. The earlier shared-read/exclusive-transaction coordinator is not the selected runtime model.
4. **WP-04:** CSP test now checks the intersection of the Netlify response-header policy and Intelligence meta policy and cites W3C CSP Level 3 §8.1. Exact-head CI is pending at this addendum; live production headers remain unverified.
5. **WP-06:** secret-scanning documentation now cites OWASP ASVS 5.0 V8.2.2 Level 2. Pattern scanning remains heuristic and incomplete; exact-head CI is pending at this addendum.
6. **AVX-11:** unchanged — SUSPECTED S2, site-wide CSP allowlist scope expansion; no exploit observed. Retain the existing PR #59 record and least-privilege review requirement.
7. **G-07/G-10:** PRs #61/#60 remain draft candidates with scoped implementation boundaries; they do not close their respective work packages until owner review and exact-head acceptance.

### Updated acceptance checklist

| Condition | Turn N+3 status |
|---|---|
| WP-01 ruleset JSON + CODEOWNERS prepared | PREPARED; not applied; gate BLOCKED |
| WP-02 AVX-01 red-before/fix-after demonstrations | PRESENT; exact-head CI previously PASS; owner review pending |
| WP-03 Design A decision record | SELECTED; implementation NOT COMPLETE |
| WP-03 complete writer/caller conversion | OPEN |
| WP-03 deterministic tests | NOT ACCEPTED for Design A |
| WP-03 persistent-profile Chromium tests | NOT ACCEPTED for Design A |
| WP-04 normative CSP3 intersection test | COMMITTED; exact-head CI pending |
| WP-06 ASVS 5.0 V8.2.2 citation | COMMITTED; exact-head CI pending |
| AVX-11 | SUSPECTED S2; unchanged |
| Merge/deploy/publish/migrate/tag | NOT AUTHORIZED |

No Version 1 completion claim is made.


## Turn N+4 addendum — 2026-12-30

### F1 resilience clarification

**F1 is a pre-existing resilience/security finding, not a test-suite label and not the WP-03 AVX-02/G-01 concurrency finding.** In the repository's historical remediation track, F1 maps to the **historical-import collision trust-boundary bypass**: imported content colliding with a canonical historical ID could retain untrusted loop/candidate authority unless import sanitization and `seedHistorical()` restore canonical provenance. The isolated F1-only candidate is PR #8 (head `3833e6d38d231ecb9cf8b89001bdf770c33c9aca`); PR #7 is explicitly superseded because it accumulated F2–F4. PRs #9 and #10 are temporary red-on-revert verification branches, not integration candidates.

This is separate from the current WP ordering because it belongs to the earlier Step 2 / resilience-history branch (`step2/lesson-loop-v1-2026-12-28`), whereas WP-03 addresses cross-tab canonical storage concurrency on current `main`. The F1 candidate has not been merged into `main`; its old base and dependency/pin context require a separate reconciliation against current main before it can be accepted. “Production integration remains separate” means precisely that: the historical F1 code/test candidate is not integrated into the current production-bound mainline and must not be treated as deployed or as closing AVX-02/G-01.

**Disposition:** add F1 as a separate track in this appendix and in the finding-to-work-package map, not as a WP-03 subtask. Verification owner: ApexVoidX remediation agent for technical reconciliation; Tyson for acceptance/merge authorization. Current status: candidate exists (PR #8), red-on-revert evidence branches exist (#9/#10), current-main reconciliation and exact-head CI are NOT VERIFIED. F1 is not silently absorbed into the current V1 WP list. It remains an open historical resilience track pending explicit scope/reconciliation decision.

### WP-04 / WP-06 exact-head CI confirmation

- **WP-04 PR #49**, head `fbfd15947f11551f946825064e7fa2353d257516`: all listed check runs completed successfully. Node.js 22/24/26 regression suites, ACI hash and browser-smoke are PASS; Netlify redirect/header checks are PASS; Pages-changed is neutral. **WP-04 COMPLETE pending owner review**, with deployed /intelligence/ header capture still an owner evidence item (OA-02), not proven by source CI.
- **WP-06 PR #51**, head `cb32cbb319535cc240aaf0f8441eeddb85041d33`: all listed check runs completed successfully. Node.js 22/24/26 regression suites, ACI hash and browser-smoke are PASS; Netlify redirect/header checks are PASS; Pages-changed is neutral. **WP-06 COMPLETE pending owner review**, with heuristic detection limitations retained.

### WP-03 Design A implementation status — exact current evidence

PR #48 current head: `0f3314d3e3f7ffdab7a4c56a89ca38dc493d07a5`. CI is green for the coordinator foundation, but the PR body and source inventory explicitly say no canonical writer or caller is converted. The previous coordinator uses `avx:store:transaction` shared/exclusive transactions and WAL; it is **not** the selected Design A runtime. The Design A decision record is accepted as a design, not as implementation.

| Writer category | Primary caller surfaces recorded | Design A conversion |
|---|---|---|
| Native Store | `native-store-ui.js`, `recovery-package.js` | NOT CONVERTED |
| ALK | learning/experience bridge, import/export and recovery callers | NOT CONVERTED |
| Learning Governance | governance UI and experience/learning bridge | NOT CONVERTED |
| Vault event store | `learning.js`, `console.js`, `recovery-package.js` | NOT CONVERTED |
| CLR / calibration | learning/outcome correction, import and restore callers | NOT CONVERTED |
| Experience bridge | `console.js`, `intelligence.js` | NOT CONVERTED |
| ACI | `learning.js`, `console.js`, `intelligence.js` | NOT CONVERTED |
| Unknowns Register | `unknowns-register-ui.js` | NOT CONVERTED |
| Recovery package | Native Store, ALK, CLR, ACI, governance, Vault participants | NOT CONVERTED |
| Native Browsing | Native Browsing task/lease UI and execution callers | NOT CONVERTED |
| Prediction Ledger | `prediction-ledger-ui.js` and import/update callers | NOT CONVERTED |
| Research store | same-origin research UI/store callers | NOT CONVERTED |
| Scanner history | scanner UI and `scanner-history-transfer.js` | NOT CONVERTED |
| Intelligence signals | Intelligence signal UI and local draft/status callers | NOT CONVERTED |
| Specialist candidate stores | `possibility.js`, `superstructure.js`, `beyond-frontier.js`, `multiplication.js` and promotion callers | NOT CONVERTED |

This is 15 inventory categories, with four concrete specialist modules inside the final category (18 concrete module/store surfaces total). The list is exhaustive only for direct-write hits from the documented source scan; the transitive caller graph remains UNVERIFIED. Named verification owner for each unconverted row: **ApexVoidX remediation agent** (source/call-graph audit and conversion); **Tyson** (owner acceptance). No partial conversion is accepted.

**WP-03 test status:** Design A-specific deterministic tests: 0 accepted / 6 required not yet implemented against the selected lease model. Persistent-profile Chromium Design A tests: 0 accepted / 3 required not yet implemented against the selected lease model. The prior coordinator test suite and persistent-profile run are foundation-only evidence and do not count. No exact-head lost-write prevention claim is made.

### Integration plan — prepare only; do not execute until WP-03 closes

All candidate heads below are exact PR heads observed on 2026-12-30. These PRs remain isolated drafts; no merge or integration is authorized in this turn.

| Order | Candidate | Exact head | Finding(s) | Dependencies / conflict handling | Required regression after integration |
|---:|---|---|---|---|---|
| 1 | WP-05 PR #50 | `8ffd2340970ed91bfca73d64dba1abc77a32bc1c` | AVX-05 | Reconcile with WP-03 writer API first; overlaps WP-07 in `intelligence.js` and WP-09 only indirectly through shared runtime. Apply first among listed candidates to isolate provider-locality changes. | Node 22/24/26, ACI hash, browser-smoke; provider-locality, runtime and learning-kernel suites. |
| 2 | WP-07 PR #52 | `6a78ff011984c1a509bc7169a86b85857ad7cad2` | AVX-07, G-04 | Overlaps WP-08 in `intelligence.js`, `learning-governance.js`, `site/intelligence/index.html`, browser-smoke and docs. Merge/reconcile WP-07 first so WP-08 can layer gate semantics without reverting assertion disclosures. | Node 22/24/26, ACI hash, browser-smoke; owner-assertion, Native Store, recovery, stewardship and OIC suites. |
| 3 | WP-08 PR #53 | `bd31739ee7eba7853cf02ec8088024b03a1c1a84` | AVX-08, G-08 | Depends semantically on WP-07's explicit local-owner-assertion boundary; shared-file conflicts with WP-07 require manual three-way reconciliation. | Node 22/24/26, ACI hash, browser-smoke; learning-governance and evaluation-gate semantics suites; verify no independent-validation claim. |
| 4 | WP-09 PR #54 | `e65816dea2a09a815462d66517c35e34fa9bc553` | AVX-09, G-06 | Depends on WP-02's v2 full-record integrity implementation; its own documentation says it must be reconciled with WP-02. Overlaps WP-02 in `native-store.js` and `tests/native-store.test.js`. Apply after WP-02 is integrated/owner-approved and WP-03 API reconciliation is complete. | Node 22/24/26, ACI hash, browser-smoke; native-store integrity, provenance, correction, malformed-record and migration suites. |
| 5 | WP-10 PR #55 | `51448f7088e59f4202b9938a73686483e3552686` | AVX-10 | Documentation-only; no runtime dependency. Preserve the public-by-default owner-intent-unconfirmed label; do not change repository visibility. | Documentation/link checks, Node 22/24/26 and ACI hash to detect collateral changes. |
| 6 | WP-12 PR #57 | `99cb9715f1d8742bc4f1c4fcb1aa6211bb7aa21` | R-01–R-05 | Documentation-only retention decision; no deletion, archival, consolidation or refactor. Can follow WP-10, with WP-11 gap register cross-check. | Documentation/link checks, Node 22/24/26 and ACI hash; assert protected branches/stores/routes remain. |

**Known conflict set:** WP-05/WP-07 both edit `site/assets/intelligence.js`; WP-07/WP-08 overlap four shared files; WP-02/WP-09 overlap Native Store source/tests. Resolve by sequential cherry-pick/rebase and manual semantic reconciliation, never by blindly taking one side. WP-03 must close first and its new asynchronous writer contract must be applied to every candidate's affected writer/caller code before this integration sequence. PR #56 (WP-11) is the cross-cutting acceptance/gap register and should be refreshed after the candidate integration, not used as a substitute for implementation.

### Updated OWNER ACTION LIST

- **OA-01 — Apply WP-01 ruleset (highest leverage).** GitHub repository → Settings → Rules → Rulesets. Apply the prepared JSON from PR #58 only after owner review. Return the applied ruleset JSON plus a screenshot or API response proving enforcement and all five required checks are listed.
- **OA-02 — Verify Netlify production restrictions and live CSP.** Netlify → Site configuration → Build & deploy; capture deployed `/intelligence/` response headers in browser DevTools → Network. Return redacted screenshots and redacted header capture.
- **OA-03 — Review WP-02 PR #47.** Substantively review red/green demonstrations, v2 migration behavior and the documented FNV-1a 32-bit limitation. Approve or request changes.
- **OA-04 — Review WP-03 Design A record and implementation PR.** Implementation is not complete; review only the accepted decision record now, then the full implementation after exact-head tests.
- **OA-05 — AVX-11.** Retain SUSPECTED S2; no action required.
- **OA-06 — Review PRs #49 (WP-04), #51 (WP-06), #58 (WP-01 ruleset JSON), and #56 (WP-11 acceptance docs) after their exact-head CI results.** PRs #49/#51 are now green; WP-04/WP-06 are complete pending owner review.
- **OA-07 — Final release/tag authorization.** Deferred until WP-01 enforcement is verified, candidates are integrated and reviewed, and all release gates are satisfied.

### Updated acceptance checklist

| Requirement | Turn N+4 status |
|---|---|
| F1 resilience track clarified and mapped | CLARIFIED; separate historical import-trust track; current-main reconciliation open |
| WP-01 ruleset | PREPARED only; owner application/evidence outstanding |
| WP-02 | COMPLETE pending owner review of PR #47 |
| WP-03 Design A decision | ACCEPTED |
| WP-03 15-category / 18-module writer conversion | 0 converted; all 15 categories remain open |
| WP-03 deterministic Design A tests | 0/6 accepted; not yet implemented against Design A |
| WP-03 persistent-profile Chromium Design A tests | 0/3 accepted; not yet implemented against Design A |
| WP-04 | COMPLETE pending owner review; PR #49 exact-head CI green |
| WP-06 | COMPLETE pending owner review; PR #51 exact-head CI green |
| WP-05/07/08/09/10/12 | Isolated candidates; integration plan prepared only |
| AVX-11 | SUSPECTED S2; unchanged |
| WP-04 live CSP header verification | Owner evidence outstanding |
| WP-06 heuristic detection limitation | Retained and documented |
| Merge/deploy/publish/record migration/frozen benchmark changes | NOT AUTHORIZED |

No Version 1 completion claim is made.
