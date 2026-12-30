# APEXVOIDX v1.2 — honest algorithmic backbone

Status: opt-in evaluation scaffold candidate; not a v1.0 production release.
The module does not change the frozen grader, Native Store v1 integrity format,
3.8/5 benchmark, or protected production refs.

| Item | File/API | Falsification test | Status |
|---|---|---|---|
| M1 Brier | lib/algorithmic-backbone-v1.2.js — brierScore | perfect=0; over/underconfidence penalized; owner-entered refused | COMPUTED only with eligible independent outcomes; project cohort N=0 |
| M2 ECE | expectedCalibrationError | empty and owner-only => NOT_COMPUTABLE | NOT_COMPUTABLE — no independent outcome set |
| M3 nested group CV | nestedGroupCV | deliberately split group rejected | SCAFFOLDED_ONLY — no eligible cohort/model callbacks |
| M4 expanding temporal | temporalValidation | unaddressed temporality refused; optimism gap exposed | SCAFFOLDED_ONLY — no eligible temporal evaluation |
| M5 AMIE-style | mineRules | positive pattern confidence and negative candidate surfaced | SCAFFOLDED_ONLY — fixtures only; rules remain hypotheses |
| M6 RuDiK-style | negativeRuleCheck | contradiction is logged for owner review | SCAFFOLDED_ONLY — no adjudicated production graph |
| M7 anchor-first | anchorFirstHarness | baseline first; worse candidate => no improvement | SCAFFOLDED_ONLY — no shared-condition benchmark |

M1/M2 do not treat capture:owner-entered as independent observation. M3
provides group-preserving fold membership and confusion matrices but does not
fit models or certify nested tuning without a supplied evaluator. M4 requires
explicit temporality and reports the random-versus-expanding loss gap; the
seven Generalization Validity Map dimensions default to NOT_ASSESSED.
M5/M6 never promote mined rules or contradiction observations to verified
facts. M7 requires a recorded seed and evaluates the statistical anchor first.

All tests are mechanism/falsification tests on fixtures, not external
validation. Independent learning remains **N=0 / NOT VERIFIED**. No measured
improvement, efficiency saving, or ROI is claimed.
