# ApexVoidX Unified Integration Inventory

Branch `improve/competitive-engine-2026-12-26`, baseline `a2417f0` (local).
Production `main c72a207` / `gh-pages 531dd56` untouched. Rating **3.8/5 frozen**.
Integration completion ≠ intelligence completion. Gates assessed separately.

## Gate A — Product/system integration: IMPLEMENTED — UNVERIFIED
## Gate B — Native intelligence/learning: FAILED/BLOCKED (real-record learning FAIL stands; resolved N=0; cohort 45/60; no independent labellers/auditor)

## Engines (Intelligence page load order, all files present)
evidence-foundation, learning, aci, hode, beyond-frontier, superstructure,
multiplication, possibility, runtime, resilience, native-browsing,
intelligence (signals/vault UI), competitive-engine, unknowns-register,
competitive-engine-ui, prediction-ledger(+ui), native-intelligence(+ui),
native-store(+ui), stewardship(+ui). Home: grader (frozen), evidence-foundation,
learning, aci, hode, console, merged-preview.

## Authoritative stores (one owner each)
- Signals/vault: `oddity-intelligence-signals-v1` (intelligence.js)
- ACI: `apexvoidx.aci.v1` (aci.js; learning.js writes only via atomic mark path)
- Prediction ledger: `apexvoidx-prediction-ledger-v1` (self-attested, unanchored)
- Unknowns: `apexvoidx-unknowns-register-v1`
- CE assessments: `apexvoidx-ce-assessments-v1` (ce-assessment-store.js;
  quarantine `.corrupt`, `.corrupt.2`–`.100`) — in stewardship backup
  inventory since A11
- Platform: `apexvoidx-platform-v1` (platform-flow.js; quarantine
  `.corrupt`, `.corrupt.2`–`.100`) — in stewardship backup inventory
  since A17
- Learning-experiment: `apexvoidx-learning-experiment-store-v1`
  (learning-experiment.js envelope, read by evaluation-ui.js;
  quarantine `.corrupt`, `.corrupt.2`–`.100` preserved if present,
  no quarantine producer yet) — in stewardship backup inventory
  since A23
- Three-role pipeline: `apexvoidx-three-role-pipeline-v1`
  (three-role-store.js writer/reader over three-role.js envelope;
  quarantine `.corrupt`, `.corrupt.2`–`.100` produced byte-for-byte
  on corrupt/tampered load) — in stewardship backup inventory
  since A24 (30 static known stores + discovered quarantine)
- Native store: `apexvoidx.native-store.v1`
- Native browsing: `apexvoidx-native-browsing-v2`
- ODI/PEL/IME/ACS/CLR sub-stores inside learning/resilience/runtime modules —
  disclosed silo risk; no competing grader (grader.js frozen, CE is advisory
  uncalibrated evidence-balance, abstains; never writes grades).

## Known defects (release-blocking, disclosed)
React #418 legacy routes; duplicate routes; unanchored ledger; self-asserted
provenance/independence; lexical stance errors; ACI import multiplicity reset;
physical-device/live/external head-to-head untested; same-model audit only.

## Verification
Suite 193/193 at baseline. Integration test asserts script presence/order,
unique store ownership, Gate A/B separation. Synthetic results labelled
synthetic; they do not prove intelligence or move the rating.

## Auditor repair pass (same-model, not independent)
Fixed: native-store integrity now covers full record (forged outcome fails);
corrupt-load quarantine (refuse silent overwrite) for native store, unknowns,
prediction-ledger UI; unknowns import rejects missing/duplicate ids.
Remaining auditor defects disclosed: vault/ACI non-atomicity, ~11 siloed
stores/no shared claim ID, CE assessment ephemeral, stewardship backup covers
2 stores, ledger no in-product resolution UI, competing scores, hardcoded
native-intelligence panel, cross-tab last-writer-wins, init fragility.
Gate A CONDITIONAL FAIL, Gate B FAIL. Rating 3.8/5.

## Integration-defects + brand pass (2026-12-27, branch only)
Fixed: shared claim ID (`claim-id.js`, deterministic normalized-text
linkage across signals/predictions; paraphrase matching NOT claimed);
atomic multi-key writes with read-back + rollback (`atomic-store.js`,
wired into CLR ledger+pin, prediction ledger/resolutions; vault+ACI
mark path was already atomic in learning.js); prediction-ledger
resolution UI (append-only resolutions store, executed-check gated,
pre-deadline evidence required, locked record immutable); stewardship
backup now covers all 21 known stores (incl. quarantine/corrupt/lease) with present/missing/corrupt
named (was 2 stores).
Brand/domain: homepage + intelligence metadata/hero/proof now state
domain-independent intelligence, not a crypto project; crypto is one
supported domain, not identity. History/disclosure/design/functionality
preserved ($STILLCOMP notice, token disclosure, scanner crypto category).
Remaining: ~11 siloed stores (claim ID links, does not unify), CE
ephemeral, competing scores, cross-tab last-writer-wins, React #418,
unanchored ledger, physical/live untested. Gate A CONDITIONAL FAIL,
Gate B FAIL. Rating 3.8/5 frozen. Nothing deployed/published.
