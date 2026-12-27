# AVX-M45 baseline, evidence register, and competitive position

Status: execution record. Rating remains **3.8/5** until independently
supported reassessment. Nothing here awards a rating, deploys, publishes,
or changes the frozen grader/scoring methodology.

## Verified baseline (2026-12-26)

- Production/main: `c72a207`; gh-pages: `531dd56` (verified by `ls-remote`).
- Improvement branch baseline: `improve/competitive-engine-2026-12-26`
  at `54b71b3`, clean tree before AVX-M45 edits.
- Test baseline: **151/151** (`node --test tests/*.test.js`).
- Frozen grader SHA-256:
  `543152154773aa67029b1e901f29f9060bccc8deb4514c225a9a77b113defa30`
  (identical on main and branch).
- Prediction ledger file (outside git): 5 new locked records, passage
  hashes recompute, chain verifies; plus 4 prior eligible predictions.
  **Resolved N=0.** Cohort: **45 included / 3 excluded**, target 60.
- Public signal JSON contains only sig-001–003.
- SSH: prior push failure was host-key verification. Root cause verified:
  no `ssh.github.com` entry in known_hosts and no SSH config. GitHub's
  published Ed25519 fingerprint
  `SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU`
  (https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints)
  matches the key used in a temporary verified known-hosts file;
  `git ls-remote` then succeeds through the proxy with the deploy key.
  Verification was not bypassed (`StrictHostKeyChecking=yes`).

## Evidence classes

- **Verified:** baseline hashes/counts above; ledger chain and passage
  hashes; test suites actually run; browser checks actually run.
- **Documented:** competitor capabilities from vendor/project docs.
- **Inferred:** ApexVoidX differentiation niche (locked predictions,
  copied-source collapse, provenance quarantine, abstention).
- **Assumed:** none relied on for completion claims.
- **Unknown:** real-world claim accuracy; learning improvement on resolved
  records; independent labeller agreement; physical-device behaviour;
  external head-to-head performance.
- **Disproven / not claimed:** synthetic benchmark as real-world accuracy;
  superiority over other AI; 4.5/5 achieved.

## Five pillars — current honest state

A. **Independent intelligence:** evidence decomposition, contradiction and
   independence checks, unknowns register, abstention. Retrieval is still
   limited (native browsing allowlisted APIs; no general web retrieval in
   the Competitive Engine). Not yet demonstrated on resolved real tasks.
B. **Continuous learning:** episodic/semantic/procedural machinery exists;
   storage is not learning. Last real-record learning result remains a
   failure until prospective cohort evidence supersedes it.
C. **Prediction/evidence integrity:** hash-chained ledger now wired into
   the Intelligence page with lock/export/import and verify-on-load;
   rehashed invalid records are refused; resolutions require an executed
   check with date and source. Resolved N=0; cohort 45/60.
D. **Technical excellence:** branch-only improvements with tests and
   browser checks; legacy React #418 routes, duplicate routes, eager lab
   scripts, and host-dependent headers remain disclosed defects.
E. **Competitive advancement:** see comparison below. No superiority claim.

## Competitive comparison (documented vs demonstrated)

| System | Documented | Demonstrated / independent evidence | Gap vs ApexVoidX |
|---|---|---|---|
| Hermes Agent | File memory, agent-written skills, session search | Mechanism ships; learning quality independently unmeasured | ApexVoidX lacks procedural skill-writing; Hermes lacks locked-prediction scoring |
| Letta | Tiered self-managed memory, sleep-time compute | MemGPT gains baseline-dependent; current evals largely first-party | ApexVoidX lacks tiered memory product; Letta lacks provenance quarantine/abstention core |
| Perplexity | Retrieval with inline citations at scale | Independent audits find material citation-support failures | ApexVoidX does not retrieve at scale; Perplexity does not collapse copied sources or keep score on locked claims |
| Elicit | Systematic-review search/screen/extract | Extraction validated in studies; screening sensitivity weaker independently | ApexVoidX lacks corpus search/extraction; Elicit lacks prediction calibration core |

Differentiation is architectural and inferred, not demonstrated superiority.
All four demonstrate working retrieval/memory/extraction loops with users;
ApexVoidX must close its loop with resolved predictions and cohort results.

## Specialist disagreement (preserved)

- Chief Investigator: branch is evidence hygiene, not yet intelligence;
  three probability systems must be reconciled on screen; ledger was dead
  code; CE probability overconfident without prior shrinkage.
- Auditor/Learning: agent outputs unverified; synthetic/operator-coded
  benchmarks cannot move rating; rehashed-invalid ledger defect required fix.
- Architect: do not hand-edit compiled legacy routes; source/generator
  absence blocks React #418 remediation; performance/security debt remains.
- Resolution this pass: ledger wired + hardened, unknowns persisted,
  atom coverage + single-root abstention, UI quality default corrected,
  reconciliation copy added. CE prior shrinkage is scoring-adjacent and is
  **not** implemented without explicit owner methodology approval.

## Blockers to 4.5

1. Resolved predictions: N=0 (time-bound; earliest resolutions Jan 2027).
2. Cohort 45/60; stop + blind extension check at 60; labels sealed.
3. Two independent human labellers + adjudicator not secured.
4. Independent reproduction review not yet performed.
5. Physical phone/Chrome/Edge, live deploy, external head-to-head untested.
6. Legacy React #418 / duplicate routes / eager scripts unresolved.

## Undo

Revert the AVX-M45 commit on `improve/competitive-engine-2026-12-26`.
Production main/gh-pages are untouched by this work.
