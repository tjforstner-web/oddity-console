# APEXVOIDX™ Milestone Register

Binding execution model (Tyson, 2026-12-27): short measurable milestones, one
accountable owner each, explicit dependencies/blockers, objective acceptance
criteria, automated tests + reproducible evidence, clear pass/fail. Gate A
(Product & Integration) and Gate B (Native Intelligence & Learning) tracked
separately; neither substitutes for the other. Rating frozen **3.8/5** until
independent evidence supports reassessment. No milestone is VERIFIED by its
implementer; same-model review is not independent corroboration.

Baseline at register creation: branch `improve/competitive-engine-2026-12-26`
@ `2cce775`, suite 204/204, production `main c72a207` / `gh-pages 531dd56`
untouched, nothing deployed/published, frozen grader unchanged.

## Critical path

Gate B evidence (cohort → sealed labels → blind scoring; predictions →
executed resolutions) is time-bound and cannot be accelerated honestly.
Gate A defect milestones run concurrently so integration is not the bottleneck
when Gate B evidence arrives.

## Gate A — Product & Integration

| ID | Deliverable | Owner | Depends on | Acceptance criteria | Status |
|---|---|---|---|---|---|
| A1 | CE assessment persistence keyed by shared claim ID, append-only history, corrupt quarantine, export/import | CE specialist | claim-id (done) | New tests pass; full suite green; prior assessment never overwritten | IMPLEMENTED — UNVERIFIED (243/243 suite) |
| A2 | Void/tie prediction resolution bound to locked void/tie rule; excluded from Brier N, counted separately; selective voiding cannot pass gates | Ledger specialist | prediction ledger (done) | New + existing ledger tests pass; post-hoc void refused | IMPLEMENTED — UNVERIFIED (243/243 suite) |
| A3 | Wire A1 store into CE UI (save on analyse, history shown, corrupt state honest) | Integrator | A1 | Browser desktop+phone check; suite green | IMPLEMENTED — UNVERIFIED (254/254 suite incl. 11 CE-UI wiring tests; auditor defects fixed: quarantine wording branches on e.quarantineKey so a failed quarantine write is never reported as quarantined, and control chars/newlines in displayed claim + error text are collapsed against history line-spoofing, each with regression tests failing pre-fix; browser desktop+phone check NOT run — headless unavailable to implementer, physical untested) |
| A4 | Persisted/downloadable stewardship backup + import-restore | Stewardship specialist | stewardship (done) | Restore-from-file test; secret scan; suite green | IMPLEMENTED — UNVERIFIED (257/257 suite; auditor REJECT fixes: read-error export/rollback refusal + restorable-rollback proof, rollback captured before write and on failure with partial-overwrite wording, authenticity caveat + corrupt-raw/date/shape preview flags, expanded secret-string scan incl. __corruptRaw, duplicate-key/deep-nesting refusal, serialize snapshot TOCTOU guard; backup persists only once owner downloads/keeps file; hashes prove internal consistency only, not authenticity; browser download/import not owner-tested) |
| A5 | Cross-tab compare-and-swap / lease for governed stores | Integrator | atomic-store (done) | Two-writer conflict test; no silent clobber | IMPLEMENTED — UNVERIFIED (263/263 suite; auditor defects fixed: exact expected-string compare, snapshot revalidation narrowing the race window to snapshot-read→setItem, batch delete guard without removeItem, read failures returned incl. post-write with uncertainty flags, finite now/now+ttl validation, 1-hour lease TTL cap, fresh-time leaseStillHeld, null-prototype hashes; CAS + lease in atomic-store only at A5; wiring into governed stores done in A10; localStorage has no true atomic CAS — remaining race window documented in atomic-store header) |
| A6 | Legacy React #418 routes: static replacement or documented acceptance | Architect | owner route decision | No console #418 on legacy routes, or owner-accepted | BLOCKED (owner decision) |
| A7 | External ledger anchoring (timestamp proof) | Architect | owner method decision | Anchor verify test; backdating detectable | BLOCKED (owner decision) |
| A9 | Void/tie resolution UI wired to A2 (citation re-derived, post-hoc refused before save, voided/tied shown, never inflates Brier N); ruleAuthorizes forbidding-rule fix | Ledger specialist | A2 | UI + ledger tests; forbidding rules refused | IMPLEMENTED — UNVERIFIED (integrated suite 297/297; browser visual check not run) |
| A10 | Wire CAS/lease (A5) into governed stores (CE assessments, prediction ledger/resolutions) | Integrator | A5 | Two-writer conflict tests on real stores; no silent clobber | IMPLEMENTED — UNVERIFIED (334/334 integrated suite incl. 28 two-writer tests in tests/cas-wiring.test.js: CE save/import + quarantine slot CAS with bounded retry-merge, prediction lock/import/resolve CAS in UI with merge-or-explicit-refusal and honest conflict notes; auditor REJECT fixes: own-landed detection in CE save/import + prediction lock/resolution/import retry loops (rival merging after setItem no longer duplicates or falsely reports NOT locked/resolved/imported, incl. final-attempt verification), quarantine slot CAS/suffix on CE fallback path and prediction ledger/resolutions corrupt slots (never overwrite prior quarantine), prediction import erase-check null-prototype hash set + existing-chain verification; lease not used — CAS retry-merge chosen, localStorage has no true atomic CAS so the A5 check-then-write race window remains; browser visual check not run; rating unchanged 3.8/5) |
| A11 | CE assessment store in stewardship backup inventory + restore | Stewardship specialist | A3, A4 | Backup round-trip incl. CE store; suite green | IMPLEMENTED — UNVERIFIED (305/305 suite incl. 8 A11 tests; `apexvoidx-ce-assessments-v1` + `.corrupt` in KNOWN_STORES (23 static), numbered quarantine `.corrupt.2`–`.100` discovered gap-tolerantly on collect and named by `backupAllowlist()` for restore (`.corrupt.1`/`.101` refused unknown), quarantine bytes preserved raw byte-for-byte even when parseable, CE store in stewardship object-shape table with structural warning; round-trip proves CE load/hash-chain + append-after-restore and rollback; limits: manifest counts CE object as 1 record, non-CE `.corrupt` keys still parse-if-JSON on collect, browser download/import not owner-tested) |
| A12 | CAS wiring for unknowns-register + stewardship restore writes | Integrator | A10 | Two-writer tests; no silent clobber | IMPLEMENTED — UNVERIFIED (359/359 suite incl. 25 two-writer tests in tests/cas-wiring-a12.test.js: unknowns adapter save is CAS with bounded three-way retry-merge (baseline/ours/fresh; same-unknown rival change = explicit refusal, deletion refused, blind save append-merges, same-assessment cross-tab duplicates deduplicated), own-landed recognition incl. final attempt, corrupt/invalid/duplicate stored entries quarantined into CAS-claimed `.corrupt`/`.corrupt.2`–`.100` slots never overwriting prior quarantine, unknowns quarantine keys in backup inventory (24 static)/allowlist/collect raw preservation; stewardship restore executes via `restoreBackupToStorage` compareAndSwapAll against the exact pre-restore snapshot bytes that also produce the rollback (no retry-merge — rival write after snapshot = conflict-refused with nothing overwritten and preview kept for owner re-confirm; mid-batch rival = partial with rival bytes preserved; backup bytes already in place = own-landed verified, never false NOT restored; unreadable live store / CAS unavailable refuse pre-write); fallback re-read-compare when atomic-store absent for unknowns, restore refuses without CAS; limits: localStorage has no true atomic CAS so the check-then-write race window remains, prediction numbered quarantine slots still not in backup inventory, browser visual check not run; rating unchanged 3.8/5) |
| A13 | Claim-ID decimal preservation (5.5 percent != 55 percent) + migration honesty | CE specialist | claim-id | Opposite/decimal claims distinct; existing IDs disclosed | NOT STARTED |
| A8 | Physical-device UAT (phone/Chrome/Edge) | Owner + integrator | deploy/preview authorization | Owner-confirmed on real devices | BLOCKED (authorization) |

## Gate B — Native Intelligence & Learning

| ID | Deliverable | Owner | Depends on | Acceptance criteria | Status |
|---|---|---|---|---|---|
| B1 | Pre-registered learning-experiment harness: frozen baseline, fixed+sham, leakage refusal, retain/reject vs pre-registered bar, synthetic cannot verify | Learning specialist | ACI/learning (done) | New tests pass; post-hoc bar change refused | IMPLEMENTED — UNVERIFIED (243/243 suite) |
| B2 | Cohort intake 45/60 → 60, stop, blind extension check, sealed labels | Intake (counts only) | daily intake | 60 included or 48-min by 2027-02-15; chain verified | IN PROGRESS (45/60) |
| B3 | Blind cohort scoring vs fixed+sham under pre-registered bars | Evaluation specialist | B2, sealed labels | Multiplicity-corrected result reported either way | BLOCKED (B2) |
| B4 | Prediction resolutions via executed checks (9 locked, N=0) | Ledger specialist | calendar (Jan–Mar 2027) | Each resolution: executed check, source, hash-bound | BLOCKED (time) |
| B5 | ≥20 resolved predictions beating base-rate (4.0 route) | Evaluation specialist | B4 + more locks | Brier vs locked comparator, no selective exclusion | BLOCKED (B4) |
| B6 | Two independent human labellers + adjudicator, kappa reported | Owner to secure | owner | Kappa pre-adjudication; <0.40 caps conditional | BLOCKED (owner) |
| B7 | Independent reproduction review | External auditor | B3/B5 evidence | Auditor reproduces from sealed records | BLOCKED (evidence) |
| B8 | Replication cohort + ≥50 resolved + calibration (4.5 evidence) | Evaluation specialist | B3/B5 pass | Pre-registered criteria approved before results | NOT STARTED |

## Rules

- Independent milestones run concurrently in isolated file scopes; one writer
  per file; shared files serialized through the integrator.
- Complete + test + integrate a milestone before expanding its scope.
- Next unblocked milestone starts automatically; routine owner approval not
  required. Escalate only owner-controlled blockers (A6–A8, B6) or critical
  incidents.
- Acknowledgements are not completed work. A milestone is complete only with
  passing acceptance tests and recorded evidence; FAILED is reported as FAILED.
- No deploy, publish, frozen-scoring change, or rating change by implication.
