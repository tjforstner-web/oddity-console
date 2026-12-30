# APEXVOIDX ten-package hardening — implementation review

**Review date:** 2026-12-30  
**Candidate branch:** `hardening/ten-package-completion-2026-12-30`  
**Verified head:** `c847230784c192904f83d25ef4a638eef449a408`  
**Pull request:** #41 — open draft  
**Review classification:** implementation/self-review with exact-head automated evidence; **not an independent third-party audit**.

## Executive disposition

The isolated hardening branch implements and regression-tests the majority of the ten requested work packages. Exact-head Node, source-manifest and Chromium checks pass. It is not honest to describe the entire project as independently perfected or production-ready: the independent evaluator has no trusted verifier or real held-out cohort (N=0); real workflow efficiency/ROI is unmeasured; real-provider substitution and a hardened same-origin security boundary are not demonstrated; several hands-on device/profile/accessibility/quota checks remain open; and no independent final reviewer has signed off.

**Release decision: NOT_APPROVED.** Keep PR #41 draft. Do not merge to production, deploy, publish or activate a model provider on the strength of these automated results alone.

## Ten-package assessment

| # | Work package | Implementation status | Remaining evidence / blocker |
|---:|---|---|---|
| 1 | Native Store malformed-record recovery | Implemented; regression tests cover malformed nested provenance, hostile values, quarantine and safe recovery inspection. | Real-browser, cross-profile and independent review still required. |
| 2 | Full-record integrity v2 and safe migration | Implemented; canonical SHA-256 over serializable record fields; v1 remains readable; owner-confirmed export-first migration and exact rollback are tested. | SHA-256 is tamper evidence, not authenticity; a compromised same-origin script could rewrite both record and digest. |
| 3 | Append-only outcomes and timestamp validation | Implemented; strict timezone-qualified timestamps and append-only outcome corrections with prior evidence and reason. | Append-only API semantics are not an externally immutable medium. |
| 4 | Storage concurrency and quota safety | Official Native Store writes and integrity-checking exports use origin-wide Web Locks; append-only saves, partial-write rollback and archive-slot exhaustion have tests. | Direct same-origin storage writes can bypass Web Locks; unsupported-lock browsers fail closed; exhaustive physical quota exhaustion and multi-profile concurrency remain untested. |
| 5 | ApexVoice privacy and egress correction | Separate general, recognition and synthesis consent; exact browser voice identity; active recognition abort and speech cancellation; visible revocation status; browser error cleanup. | Chromium coverage uses deterministic fake speech APIs; physical microphone, OS speech stack, actual speech-vendor processing and voice quality are not tested. |
| 6 | Provider boundary and NullAdapter | NullAdapter is the actual Universal Runtime default (offline, no network, no memory access). ModelAdapter wrapper enforces registration, AI/egress grants, owner approval, bounded payloads, live post-approval revalidation, timeout and untrusted output labels. | No concrete provider or trusted local runtime is connected. One TODO remains for real external/local-provider substitution. The wrapper is not a hardened same-origin/XSS sandbox; trusted local attestation and independent security review remain required. |
| 7 | Native learning lifecycle | APEXVOIDX-owned hash-chained operational index; shared capture paths for important Scanner, Vault, Native Store, Native Browsing, component failures, development metadata and owner-triggered public CI/review observations; lazy module-load failure gap fixed. | Not every specialist transition or private/external development activity is universally captured or independently attested. |
| 8 | Independent learning and efficiency evaluation | Preregistered paired candidate/fixed/sham evaluation protocol; browser verifier injection refused; paired evidence/timestamp checks; separate verified-improvement, measured-no-improvement and not-verified outcomes. | No trusted external evaluator key/verifier and no eligible real held-out cohort: **N=0 / NOT VERIFIED**. Real decision-quality, time/cost savings and ROI are not measured. |
| 9 | Adversarial, browser, accessibility and device testing | Exact-head automated Node 22/24/26 and Chromium acceptance pass; candidate and released specialist hashes match their manifests. | Physical mobile, screen reader/assistive technology, second-profile recovery, real microphone/speech, and exhaustive real quota/archive exhaustion remain untested. |
| 10 | Independent final audit and release decision | Release register and blockers documented; production gate remains closed. | **Not complete:** this report is a self-review, not an independent audit. A separate reviewer must assess provider same-origin/XSS isolation, data recovery/concurrency, and evaluation trust boundaries before release. |

## Exact-head verification evidence

Latest verified branch head: `c847230784c192904f83d25ef4a638eef449a408`.

- Node/hash workflow [52713808953](https://github.com/tjforstner-web/oddity-console/actions/runs/52713808953): Node.js 22, 24 and 26 each report **415 total, 414 passed, 0 failed, 1 intentional TODO**; candidate and released specialist hash-manifest job PASS on this exact head.
- Chromium acceptance [52713808987](https://github.com/tjforstner-web/oddity-console/actions/runs/52713808987): PASS on this exact head, including the complete product smoke and ApexVoice/evaluator/provider-default privacy smoke.
- The sole provider TODO is actual substitution between a concrete external provider and a trusted local runtime. No provider has been approved or connected; this is intentionally unverified, not a fabricated pass.

## Protected production boundaries

- `main`: `ecbc6ef934981420a669d932a615f73c8cb05bd4` — unchanged.
- `gh-pages`: `dc01353a5c617ae98ab4ba8ed78247e050fd2539` — unchanged.
- Frozen grader formula and internal **3.8/5** benchmark: unchanged.
- No merge, deployment, publication or model-provider activation has occurred.
- PR #41 remains open and draft.

## Final decision

The engineering hardening candidate is **automated-regression verified within its declared scope**. The whole project is **not independently certified complete or production-ready**. Independent learning evidence (N=0), independent security review, real-provider substitution, real-workflow efficiency measurement and hands-on manual acceptance remain release gates. These cannot be converted into passes by additional synthetic tests or by this self-review.

**Release: NOT_APPROVED.**


## Adversarial follow-up — chronological integrity and trust-boundary clarification

A follow-up challenge patched three input-validation gaps on the isolated PR branch:

- New Native Store investigation steps and outcomes/corrections must be RFC-3339 valid and no earlier than the latest recorded history/outcome. Persistence-time append checks enforce the same chronological rule.
- Owner-reviewed recovery upgrades every output to full-record SHA-256 v2. Records sourced from v1 carry hashed metadata that v1 covered only limited fields and prior tampering status is unknown. Unknown future integrity versions are refused rather than downgraded. Recovery-review timestamps use strict calendar/timezone validation.
- The independent-evaluation packet validator rejects impossible calendar dates and timezone-less timestamps instead of relying on permissive Date.parse normalization.
- ModelAdapter snapshots its driver method and polls live provider/AI/egress grants during active requests. Revocation requests AbortController cancellation and returns refusal; cancellation is best-effort and cannot recall bytes already sent.

The browser acceptance suite exercises two Chromium tabs sharing one isolated browser context, competing writers under real Web Locks, and a post-mutation localStorage exception with exact rollback verification.

This is CI acceptance, not access to the owner's installed browser profile. Physical profile/device/accessibility/real quota tests, independent same-origin/XSS isolation review, trusted local runtime and real-provider substitution remain open. Real learning remains **N=0 / NOT VERIFIED**; release remains **NOT_APPROVED**.


## Final executable-head regression scan — 2026-12-30

The current source/test head `d1ada93a2a480dac45e6ce42fe44db1d53d72af4` passes Node.js 22/24/26, candidate + released SHA-256 manifest checks (run 52722830152), and full Chromium acceptance (run 52722830358). Node 22 reports 423 tests / 422 passed / 0 failed / 1 intentional TODO; the TODO is real-provider substitution, for which no concrete provider or trusted local runtime is connected. The Node matrix additionally exercises the documented `npm run dev` process start and homepage response.

Final automated browser evidence includes the live Scanner form and local Vault persistence/display, failed-storage NOT SAVED path, outcome/calibration controls, mobile keyboard/navigation, recovery and restore, module-load failure isolation, offline operational capture, Web Locks across two tabs, exact rollback after injected QuotaExceededError, and persistence across a close/reopen of a temporary disk-backed Chromium profile. No unexpected external data egress or uncaught browser page errors were reported.

This is automated candidate acceptance, not an independent penetration test or a manual review of the owner's Windows browser, mobile devices or assistive technology. Real-learning evaluation remains **N=0 / NOT VERIFIED**; trusted provider isolation, actual provider substitution, physical quota exhaustion, production response-header verification and independent final review remain open. Production release remains **NOT_APPROVED**.
