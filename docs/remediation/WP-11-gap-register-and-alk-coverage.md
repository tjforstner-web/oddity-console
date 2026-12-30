# WP-11 — Gap register, open-items appendix, and owner actions

**Findings:** G-01–G-12.  
**Status:** Register and scoped deferrals; no runtime changes in this package.  
**Named verification owner:** ApexVoidX remediation agent unless another owner is stated.

## Source-to-ALK coverage matrix

Completeness is UNVERIFIED; this is an initial inventory, not proof that every event path is captured.

| Source/event | Expected capture | Current evidence/status |
|---|---|---|
| User-entered development/bug/audit task | ALK canonical event, owner-entered provenance | Prior PR #42 narrative reports coverage; exact-current-main source audit required |
| Specialist module operation | ALK event with source module + outcome | UNVERIFIED; enumerate all specialist entry points |
| External connector/CI operation | ALK event with external source and result | UNVERIFIED; no complete source inventory |
| Failed/aborted operation | Negative/failure event retained | Partial prior evidence; exact-head regression required |
| Owner decision / promotion / rejection | Governance event linked to evidence | UNVERIFIED; inspect all paths |
| Backup/restore/recovery | Lifecycle event without copying secrets | UNVERIFIED; add lifecycle coverage tests |

## Gap disposition

- G-01 concurrency: scoped deferral in WP-03; no cross-context safety claim. Owner: remediation agent. Plan: all-store write-path inventory, async lock/IDB contract, deterministic two-context interleaving and recovery tests.
- G-02 tamper coverage: WP-02 v2 full-record representation and field tamper tests pass on PR branch. Legacy v1 records remain readable and require explicit owner review before migration because their prior tags did not cover several fields.
- G-03 CSP intersection: WP-04 source policy alignment and parser tests pass on PR branch. Live deployed response CSP remains UNVERIFIED; see OA-08.
- G-04 trusted owner identity: OWNER DEFAULT APPLIED — subject to reversal on owner override. V1 confirmations are local owner assertions, not authentication. Runtime/docs/UI relabeling remains pending in WP-07.
- G-05 secret value detection: WP-06 value-pattern scanner and regression tests are under final CI verification. Heuristic only; cannot detect every secret.
- G-06 outcome provenance: open; WP-09 source/evidence metadata and tests required.
- G-07 ALK capture completeness: **SCOPED IMPLEMENTATION AND EXACT-HEAD AUTOMATED ACCEPTANCE PASS — 2026-12-30; production/release gate remains separate.** The source-to-ALK map and explicit exclusions are recorded in docs/remediation/G07-ALK-SOURCE-COVERAGE.md. The isolated G-07 branch adds an Intelligence-only `alk-specialist-bridge.js` adapter, preserving the homepage's measured Core bundle budget. It captures bounded projections for lazy-module failures, Native Browsing task/failure outcomes, owner-recovery terminal outcomes, Native Store backup/restore, Scanner history, Vault claim filing and owner-labelled outcomes, Vault/governance transfers, GitHub CI importer failures, Unknowns Register, Prediction Ledger, Intelligence signals, and ODI/PEL/ACS/IME strategy-memory persistence. Accepted events pass through the Core Experience Bridge queue into ALK and CLR; CLR failures remain queued for retry. Vault claim filing is indexed only after the append-only journal commit, with a fixed neutral event and no claim/evidence/source text. Owner Recovery package validation and pre-restore safety-copy preparation remain read-only UI states because an ALK/CLR write there would mutate the exact stores the restore safety guard protects; only terminal restore outcomes are indexed. Native Store's distinct manual repair flow remains instrumented. Native Store slug IDs and free-form provenance are excluded. Source/writer inventory and explicit exclusions are documented. Exact head `04b1db27659323e492da7244168de506fd7bcdf7` passed Node 22/24/26 (387 tests, 381 pass, 0 fail, 6 intentional TODOs each), candidate source hash-manifest validation, Chromium browser acceptance, and responsive screenshot artifact upload. The separate Research Archive, ALK/CLR self-import/export, disconnected provider internals and the documented recovery preflight states remain out of scope. This is candidate-level engineering acceptance only; WP-01 remains BLOCKED — RULESET NOT VERIFIED.- G-08 independent holdout: OWNER DEFAULT APPLIED — subject to reversal on owner override. Caller-supplied comparisons are internal gates only; source-attested cases plus independent holdout are required before stronger claims.
- G-09 disconnected model monitorability: scoped limitation. No claim to monitor disconnected models. Owner: remediation agent. Plan: maintain adapter inventory and audit only connected invocation/output paths.
- G-10 local health report/diagnostic export: **AUTOMATED ACCEPTANCE PASS on draft PR #60; not merged or deployed.** The owner-triggered local diagnostics report is implemented on remediation/g10-local-diagnostics-20261230 with allowlisted, read-only store inspection, redacted preview, separate export consent, and tests for seeded private values, malformed/unavailable stores, no storage writes and no egress. Exact candidate head 898ea3d3c9288d38110a4ff66e8c993d1e233e49 passed Node 22/24/26 (386 tests, 380 passed, 0 failed, 6 intentional TODOs on each runtime), candidate source-manifest validation and Chromium browser acceptance. The report intentionally does not test storage writability or replay/repair the Vault projection. PR #60 remains draft; no merge, deployment or release gate closure is implied.
- G-11 live Netlify headers/deploy context: UNVERIFIED. Owner: repository owner supplies redacted HAR/headers or authenticated deploy-context details; remediation agent compares live CSP and publishing rules.
- G-12 hosted-data boundary: OWNER DEFAULT APPLIED — subject to reversal on owner override. V1 remains local/single-user; no hosted multi-tenant architecture is claimed.

## Open-items appendix — current state

### Release gate

- WP-01 / AVX-03 — BLOCKED — RULESET NOT VERIFIED. GitHub API branch metadata reports protected=false for both main and gh-pages; repository rulesets endpoint returned an empty list. Required rulesets are not present in the evidence available to the agent. Netlify production publishing restrictions and branch-deploy restrictions are not independently verified.
- Netlify production context — UNVERIFIED. A production artifact from main@4c48b18 was previously observed; this does not prove unprotected branch deploy contexts are disabled.

### Technical findings and packages

- WP-02 / AVX-01, G-02: v2 integrity covers all record fields except the integrity tag and uses FNV-1a 32-bit over recursively key-sorted JSON. It detects many accidental mutations but is not cryptographic, collision-resistant, or adversarial authenticity protection. Legacy v1 fields remain unauthenticated until explicit migration. Migration requires owner confirmation, a substantive review note, and explicit review of legacy-unprotected fields. No data migration has been run.
- WP-03 / AVX-02, G-01: scoped deferral; concurrent canonical-record loss remains UNVERIFIED.
- WP-04 / AVX-04, G-03: source policy and tests pass on PR branch. Site-wide CSP now permits the GitHub API origin already declared by the Intelligence importer; this broadens that origin to all pages covered by the wildcard response header and requires substantive human review. Live production headers/runtime remain UNVERIFIED.
- WP-05 / AVX-05: caller-supplied locality booleans are ignored; no host-attested local speech adapter exists in V1. Native/private-offline speech is denied even when callers assert localEngine=true or localVoice=true. Node and asset-hash checks pass; Chromium check is still running on the latest PR head.
- WP-06 / AVX-06, G-05: value-pattern scanner added; final CI verification is still running. It can produce false positives and cannot detect every secret.
- WP-07 / AVX-07, G-04: owner-assertion default recorded; code/docs/UI label changes and tests remain pending.
- WP-08 / AVX-08, G-08: internal caller-supplied comparison default recorded; honest runtime/docs/UI labels and tests remain pending.
- WP-09 / AVX-09, G-06: deferred; owner-reported default and evidence-reference validation remain unimplemented.
- WP-10 / AVX-10: repository remains public; owner intent unconfirmed. No visibility setting changed.
- WP-11 / G-01–G-12: register and scoped dispositions above; G-07 source inventory and G-10 local health report remain open.
- WP-12 / R-01–R-05: OWNER DEFAULT APPLIED — subject to reversal on owner override. Retain historical branches, specialist stores, compatibility pages, and large modules; no deletion or consolidation. Dependency/call-graph review is required before future modularization.

## Owner action list — regenerated

### Gate first

**OA-01 — Enforce GitHub rulesets.**
- Action: Create required rulesets for main and gh-pages in GitHub repository Settings → Rules → Rulesets, or grant the agent repository Administration read/write access so it can create them.
- Closes: AVX-03 / WP-01 and “Production branch protections enforced.”
- Required policy: PR required; at least one owner approval; all five baseline CI checks required; conversation resolution; block force pushes and deletions; no admin bypass; no direct push to gh-pages.
- Evidence: ruleset screenshots or API JSON showing each rule and target branch.
- Agent follow-up: independently inspect both rulesets, add a CI detector that fails when enforcement is absent, and test fail-before/pass-after.
- Parallel work: WP-02–WP-12 draft work continues.

**OA-02 — Restrict Netlify deploy contexts.**
- Action: In Netlify → Site configuration → Build & deploy → Branches/Deploy contexts, confirm production deploys only from protected main and disable branch deploy contexts that bypass the gate.
- Closes: WP-01 Netlify publishing precondition.
- Evidence: screenshot or authenticated configuration export showing production branch and branch-deploy restrictions.
- Agent follow-up: independently compare the settings with GitHub rulesets and record combined gate status.
- Parallel work: all non-gate remediation continues.

### Owner decisions — optional confirmation or override

**OA-03 — Confirm or override public repository visibility.**
- Finding: AVX-10.
- Action: Confirm “leave repository public” or explicitly direct a future visibility change.
- Path: GitHub repository Settings → General. Do not change visibility without explicit direction.
- Evidence: written confirmation or override.
- Agent follow-up: retain current state or prepare a separate owner-authorized change.
- Parallel work: technical remediation continues.

**OA-04 — Confirm or override the V1 owner-assertion model.**
- Finding: AVX-07 / G-04.
- Action: Confirm the single-user local default: owner confirmations are assertions, not authentication.
- Evidence: written confirmation or override.
- Agent follow-up: finish code/docs/UI labels and tests.
- Parallel work: other remediation continues.

**OA-05 — Confirm or override evaluation semantics.**
- Finding: AVX-08 / G-08.
- Action: Confirm caller-supplied comparisons remain internal gates and cannot be called independent validation without source-attested holdout evidence.
- Evidence: written confirmation or override.
- Agent follow-up: finish label changes and tests.
- Parallel work: other remediation continues.

**OA-06 — Confirm or override the single-user local boundary.**
- Finding: G-12.
- Action: Confirm V1 remains local/single-user with no hosted multi-tenant data architecture.
- Evidence: written confirmation or override.
- Agent follow-up: align docs, deployment assumptions, and acceptance language.
- Parallel work: other remediation continues.

**OA-07 — Confirm or override retention of historical branches, stores, and compatibility pages.**
- Findings: R-01–R-05.
- Action: Confirm retain-with-rationale default or identify a specific item for a separately scoped dependency review.
- Evidence: written confirmation or override; no deletion request inferred.
- Agent follow-up: preserve default or prepare a new review-only PR.
- Parallel work: other remediation continues.

### Evidence-only items and review

**OA-08 — Supply live Netlify response headers.**
- Finding: AVX-04 / G-03 / G-11.
- Action: Capture deployed /intelligence/ response headers (or a redacted HAR) showing effective Content-Security-Policy; redact cookies, authorization headers, and unrelated data.
- Evidence: redacted header capture or authenticated deploy details.
- Agent follow-up: verify live effective CSP and importer runtime behavior.
- Parallel work: remaining remediation continues.

**OA-09 — Substantively review and approve remediation PRs when ready.**
- Scope: PRs #47–#57; AI-authored changes.
- Action: Review each PR’s diff, tests, limitations, and data-migration behavior; approve only after substantive review and after WP-01 is enforced.
- Evidence: GitHub review approvals and requested changes.
- Agent follow-up: address feedback; do not merge without gate enforcement and required checks.
- Parallel work: draft remediation and verification continue.

**OA-10 — Review any proposed legacy-record migration before execution.**
- Finding: AVX-01 / G-02.
- Action: When choosing to migrate legacy records, inspect the preview’s unprotected-field list and provide explicit owner confirmation plus reviewedLegacyFields=true and a substantive review note.
- Evidence: migration preview and resulting migration ID/audit record; do not send record contents unnecessarily.
- Agent follow-up: verify migration package and rollback path; no migration is executed by this remediation PR.
- Parallel work: code/test remediation continues without changing existing records.

## Version 1 acceptance checklist — current

| Condition | Status | Evidence / blocker |
|---|---|---|
| Baseline pinned | PASS | main baseline 4c48b184315cb4ec7e65391bbd6368bd4ff16e3a |
| Benchmark freeze preserved | PASS | 3.8/5 benchmark untouched |
| All S0–S2 findings remediated or formally decided | UNVERIFIED | AVX-02 and AVX-09 open; AVX-07/08 labels/tests pending |
| G-01 through G-12 closed or scoped-deferred | PARTIAL | G-01, G-07, G-10 open; G-11 unverified |
| R-01 through R-05 resolved or accepted | PASS — OWNER DEFAULT APPLIED | Retain with rationale; no deletion |
| Production branch protections enforced | BLOCKED — RULESET NOT VERIFIED | Rulesets empty; branch protection false |
| No concurrent canonical-record loss | UNVERIFIED | WP-03 deferral |
| Deployed CSP and runtime verified | UNVERIFIED | Source tests pass; live headers unavailable |
| All claims accurately qualified | PARTIAL | WP-07–WP-09 labels/provenance work remains |
| Reproducible full verification procedure | PARTIAL | CI commands known; full release procedure and local run pending |
| Version tag, changelog, release notes | NOT STARTED | Do not tag while technical findings remain open |
| Protected production branch passes full CI | BLOCKED | WP-01 gate not enforced |

**Version 1 is not tagged or declared complete.** Refresh this appendix before any future tag.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.