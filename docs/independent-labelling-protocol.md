# Independent labelling protocol (rating evidence)

Status: prep only. No labellers secured yet; same-model reviewers do not count.
Rating is never awarded by this protocol. Owner recruitment/anchoring
checklist: `docs/independent-labelling-recruitment-anchoring-packet.md`
(B14; templates unsent, nobody contacted, B6 still owner-blocked).
Async runbook, ranked labeller routes and the burned practice/calibration
set: `docs/independent-labelling-async-runbook-b17.md` (B17; prep only,
no labellers secured or contacted, no spend authorized).

## Roles
- Two independent human labellers, blind to system grade, arm, each other,
  and outcomes. One adjudicator, engaged only after kappa is recorded.
- Intake/cohort roles stay separated: claim content is never shown to anyone
  tuning the system; reports are counts only until labels are sealed.

## Fixed definitions (settle before labelling)
- Stance: supporting = passage, read plainly, increases probability the exact
  proposition is true; contradicting = decreases it; neutral = neither.
  Topic relevance alone is neutral. Negation flips stance.
- Evidence state, falsifiability, and priority use the written definitions in
  the evidence-foundation module; disagreements about definitions are logged,
  not resolved mid-labelling by changing definitions.

## Procedure
1. Freeze case list and resolution criteria; hash and timestamp the freeze.
2. Labellers label independently; submissions sealed/hashed on receipt.
3. Compute raw agreement + Cohen's kappa pre-adjudication
   (`labellingAgreement` in prediction-ledger.js). Kappa < 0.40 caps any
   verdict at conditional and triggers definition review before re-labelling
   on fresh cases (burned cases are never re-used for tuning).
4. Adjudicator resolves disagreements with written reasons, after kappa.
5. Independent reproduction reviewer recomputes scoring/Brier arithmetic
   from sealed records. Vault/learning logic stays governed, not shared.

## Mechanism (B13 + A31 panel, prep only — not deployed)
- `site/assets/human-audit-labelling.js` exports a deterministic
  (seeded) blind sample packet for three-role cases: claim + evidence
  passages/provenance only, no system/stage verdicts, grades, arm,
  outcomes, stance or actor identities; the coordinator record holding
  system verdicts is separate and never sent to labellers.
- Import validates two distinct labellers + a third distinct
  adjudicator, computes raw agreement + kappa pre-adjudication
  (recomputed on final import, never caller-supplied), requires the
  adjudicator to cover exactly the disagreements with written reasons
  after both labellers, and reports error rate over decided cases
  with a Wilson 95% interval, abstentions separate.
- Identity/humanity/independence are caller-asserted attestations.
  This mechanism secures no labellers and awards no rating.
- A31 wires the mechanism into the Intelligence page as an owner-operated,
  in-memory-only panel (export packet/coordinator, template/seal, assess
  kappa, import Wilson/abstain; nothing stored by the panel). Labellers
  and the adjudicator must not use the panel; the owner anchors
  packetHash/coordinatorHash before sending the packet, each
  submissionHash on receipt, the assess record before engaging the
  adjudicator, and the final record (B14 packet, §4–§5; anchoring method
  is the owner's A7 decision).

## Blockers
- Labellers + adjudicator not secured (owner decision / recruitment).
- Cohort must reach 60 included and stop before arms; labels sealed before
  any arm output is seen.
