# Native Intelligence Traceability Register

Rating frozen **3.8/5**. Statuses: NOT STARTED, IN DESIGN, IN DEVELOPMENT,
IMPLEMENTED — UNVERIFIED, VERIFIED, BLOCKED, FAILED. Only independently
demonstrated requirements may be VERIFIED; same-model auditor review is
documented evidence, not independent corroboration.

| ID | Requirement | Implementation | Acceptance test | Status | Evidence / limitation |
|---|---|---|---|---|---|
| NIC-01 | Native reasoning without AI | competitive-engine.js | competitive-engine.test.js | IMPLEMENTED — UNVERIFIED | Local deterministic; resolved-record accuracy unknown; headline p uncalibrated |
| NIC-02 | Persistent shared memory, restart | native-store.js, unknowns, ledger | native-store.test.js | IMPLEMENTED — UNVERIFIED | Mechanism tested; physical-device/live unverified |
| NIC-03 | Investigation: counter/independence | CE research plan, root collapse | competitive-engine.test.js | IMPLEMENTED — UNVERIFIED | Provenance partly self-asserted; no retrieval at scale |
| NIC-04 | Learning improves held-out performance | learning.js, aci.js | shared-learning/aci tests | BLOCKED | Last real-record learning FAIL stands; cohort 45/60, resolved N=0 |
| NIC-05 | Autonomous authorized execution + recovery | runtime.js, native-browsing.js | runtime/native-browsing tests | IMPLEMENTED — UNVERIFIED | Owner-enabled; closed-browser/live re-verification pending |
| NIC-06 | Knowledge integrity externally anchored | prediction-ledger.js hash chain | prediction-ledger.test.js | BLOCKED | Self-attested only; no external timestamp/signature anchor |
| NIC-07 | AI optional, offline native core | native-intelligence.js gate | native-intelligence tests | IMPLEMENTED — UNVERIFIED | Disable-AI mechanism; local-model mode not demonstrated |
| NIC-08 | Self-improvement frozen benchmark | native-intelligence gate, CE benchmark | avx-unified-master.test.js | BLOCKED | No qualifying held-out win vs fixed+sham on real records |
| NIC-09 | Auditor can reject | process record | AVX_M45 report | IMPLEMENTED — UNVERIFIED | Auditor rejected 9c07859; defects fixed; same-model limit disclosed |
| NIC-10 | No simulated-intelligence claims | UI/docs disclosures | charter tests | IMPLEMENTED — UNVERIFIED | Synthetic/operator-coded limits stated in product/docs |
| NIC-11 | 4.5 evidence gates | cohort, ledger, labelling protocol | prediction-ledger tests | BLOCKED | Resolved N=0; cohort 45/60; labellers/adjudicator unsecured |
| NIC-12 | No downgrade | this register + charter | avx-unified-master.test.js | IMPLEMENTED — UNVERIFIED | No enforcement mechanism beyond tests/review; owner authorization required by directive |
| PRIS-01 | No known critical defects at release | holistic gates | full suite + browser | FAILED | Known defects remain (React #418, unanchored ledger, duplicate routes); not pristine, not release-ready |
| SIG-01 | Signals import integrity | intelligence.js mergeImportedSignals | avx-unified-master.test.js | IMPLEMENTED — UNVERIFIED | Duplicate ids rejected; published never persisted locally; browser rerun required |
| INIT-01 | Panel init isolation | intelligence.js init steps | avx-unified-master.test.js | IMPLEMENTED — UNVERIFIED | Failures surfaced; signals load continues |
| COMP-01 | Competitive benchmark honesty | CE benchmark vs fixed/sham | avx-unified-master.test.js | IMPLEMENTED — UNVERIFIED | Synthetic only; no superiority claim |
| LEARN-01 | Learning layers 1–5 measurable | aci/learning/resilience | aci/shared-learning tests | IN DEVELOPMENT | Layers documented; compounding unproven |
| STRAT-01 | Catch-up vs Hermes/Letta/Perplexity/Elicit | STRATEGIC-INTELLIGENCE-DOCTRINE.md | avx-unified-master.test.js | IN DEVELOPMENT | Documented-at-best comparisons; no head-to-head run |

| ASC-01 | Backup + tested restore, corruption detection | stewardship.js | stewardship.test.js | IMPLEMENTED — UNVERIFIED | Sandbox restore test; owner-approved restore; hashes tamper-evidence only |
| ASC-02 | Self-criticism downgrade-only | stewardship.js selfCriticize | stewardship.test.js | IMPLEMENTED — UNVERIFIED | Leakage/stale/no-counter-search challenged; survival is not proof |
| ASC-03 | Least-privilege, protected scopes undelegable | stewardship.js grantAuthority | stewardship.test.js | IMPLEMENTED — UNVERIFIED | Owner+readiness+expiry; local self-asserted records |
| ASC-04 | Resource budgets, cost per verified result | stewardship.js assessResources | stewardship.test.js | IMPLEMENTED — UNVERIFIED | Zero-verified spend flagged |
| ASC-05 | Reversibility: revoke, rollback snapshot | stewardship.js | stewardship.test.js | IMPLEMENTED — UNVERIFIED | Owner revocation; restore returns rollback |
| ASC-06 | Incident fail-safe suspend/close discipline | stewardship.js declare/closeIncident | stewardship.test.js | IMPLEMENTED — UNVERIFIED | Close needs corrective action + recurrence test + owner |
| ASC-07 | Stewardship acceptance, no self-VERIFIED | stewardship.js acceptanceGate | stewardship.test.js | BLOCKED | Independent auditor not secured; same-model caps at UNVERIFIED |

Dependencies: cohort completion, prediction resolutions (2027), independent
human labelling + reproduction, external anchoring decision, physical-device
UAT, owner deploy decision. A status rises only with new evidence.
