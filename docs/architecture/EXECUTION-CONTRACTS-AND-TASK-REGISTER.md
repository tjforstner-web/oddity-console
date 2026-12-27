# ApexVoidX Accelerated Parallel Execution — Contracts & Task Register

Branch-only. Rating **3.8/5 frozen**. No deploy, publish, frozen-scoring
change, or test weakening. Same-model review is not independent
verification; only genuinely independent review may mark VERIFIED.

## Isolation contracts (parallel work must not collide)
1. One writer per file at a time; shared files (`site/index.html`,
   `site/intelligence/index.html`, `site/assets/intelligence.js`)
   are serialized through the coordinator.
2. Each parallel task owns: named files, a test file, acceptance
   criteria, rollback (revert its commit). No task edits another
   task's files without coordinator handoff.
3. Contracts between modules are explicit and tested:
   - Shared claim ID: `claimIdFor(normalizedText)` deterministic;
     paraphrase matching NOT claimed (`site/assets/claim-id.js`).
   - Atomic writes: snapshot → write → read-back → rollback on any
     failure; rollback failure reported (`site/assets/atomic-store.js`).
   - Prediction resolutions: append-only separate store, executed
     check required, locked record immutable.
   - Backup: all known stores inventoried; present/missing/corrupt
     named; restore tested in sandbox before any owner-approved restore.
   - Brand: domain-independent intelligence, not a crypto project;
     crypto supported, not identity; history/disclosure preserved.
4. Incremental integration: integrate one contract at a time, run
   targeted tests, then full suite; never batch untested changes.
5. Continuous tests: `node --test tests/*.test.js` after every
   integration step; a red suite blocks the next integration.
   Tests are never removed/weakened to pass; fixture strengthening
   must be disclosed in the commit/report.
6. Independent verification: auditor who did not implement tries to
   break the change; defects fixed or disclosed, never concealed.
   Gate A (integration) and Gate B (intelligence) assessed separately.

## Task register
| ID | Task | Status | Evidence |
|---|---|---|---|
| INT-01 | Vault/ACI atomicity | IMPLEMENTED — UNVERIFIED | learning.js mark path + atomic-store CLR/ledger; tests/integration-defects |
| INT-02 | Shared claim ID | IMPLEMENTED — UNVERIFIED | claim-id.js wired signals+predictions |
| INT-03 | Ledger resolution UI | IMPLEMENTED — UNVERIFIED | append-only resolutions, executed-check gate |
| INT-04 | Backup coverage (16 stores) | IMPLEMENTED — UNVERIFIED | collectStores + stewardship UI coverage |
| BRAND-01 | Domain-independent, not crypto | IMPLEMENTED — UNVERIFIED | homepage/intelligence metadata+hero+proof |
| INT-05 | Unify siloed stores | NOT STARTED | claim ID links only; disclosed |
| INT-06 | CE assessment persistence | NOT STARTED | ephemeral; disclosed |
| INT-07 | Cross-tab write safety | NOT STARTED | last-writer-wins; disclosed |
| GATE-A | Product integration | CONDITIONAL FAIL | defects above remain |
| GATE-B | Native intelligence/learning | FAIL/BLOCKED | resolved N=0, cohort 45/60, no independent labellers |

## Next executable tasks (priority order)
Cohort intake to 60 then stop + blind extension check; resolve
predictions only with executed checks; secure independent
labellers/auditor; CE persistence via shared claim ID; cross-tab
lease/version check; external ledger anchoring (owner decision).
