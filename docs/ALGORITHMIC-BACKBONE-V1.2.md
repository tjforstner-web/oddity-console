# APEXVOIDX v1.2 — honest algorithmic backbone

Status: opt-in evaluation scaffold candidate; not a v1.0 production release.
The module does not change the frozen grader, Native Store v1 integrity format,
3.8/5 benchmark, or protected production refs.

| Item | File/API | Falsification test | Status |
|---|---|---|---|
| M1 Brier | lib/algorithmic-backbone-v1.2.js — brierScore | `M1 Brier perfect, overconfident and underconfident`; `M1 refuses owner-entered outcomes` | NOT_COMPUTABLE — no eligible independent outcome set; project cohort N=0 |
| M2 ECE | expectedCalibrationError | `M2 ECE refuses empty and owner-only data`; `M2 ECE computes weighted calibration gap on independent data` | NOT_COMPUTABLE — no eligible independent outcome set |
| M3 nested group CV | nestedGroupCV | `M3 nested group folds and confusion matrices`; `M3 falsification rejects deliberately leaked group assignment` | SCAFFOLDED_ONLY — protocol/fixtures only; no model-selection evaluator or eligible cohort |
| M4 expanding temporal | temporalValidation | `M4 refuses generalization without temporality`; `M4 reports optimism gap and seven validity dimensions` | SCAFFOLDED_ONLY — no eligible temporal dataset or reproducible paired estimates |
| M5 AMIE-style | mineRules | `M5 mines known positive pattern with confidence`; `M5 surfaces negative rule candidate` | SCAFFOLDED_ONLY — fixtures only; rules remain hypotheses |
| M6 RuDiK-style | negativeRuleCheck | `M6 contradiction is owner-reviewable, not auto-resolved` | SCAFFOLDED_ONLY — no adjudicated production graph |
| M7 anchor-first | anchorFirstHarness / holtLinearForecast | `M7 Holt linear statistical anchor forecasts a linear trend`; `M7 built-in Holt baseline is scored before candidate predictions under shared conditions`; `M7 rejects an untyped baseline and requires an explicit statistical anchor`; `M7 baseline runs first and a worse candidate means no improvement` | SCAFFOLDED_ONLY — built-in Holt anchor and safeguards exist, but no eligible shared-condition external benchmark |

M1/M2 do not treat capture:owner-entered as independent observation. M3
provides group-preserving fold membership and confusion matrices but does not
fit models or certify nested tuning without a supplied evaluator. M4 requires
explicit temporality and reports the random-versus-expanding loss gap; the
seven Generalization Validity Map dimensions default to NOT_ASSESSED.
M5/M6 never promote mined rules or contradiction observations to verified
facts. M7 requires a recorded seed and an explicitly typed statistical anchor. A built-in Holt linear-trend forecast is available; a caller-supplied baseline must declare `baselineKind: statistical`. The harness evaluates that anchor before the candidate. The current fixture tests do not constitute an external shared-condition benchmark.

All tests are mechanism/falsification tests on fixtures, not external
validation. Independent learning remains **N=0 / NOT VERIFIED**. No measured
improvement, efficiency saving, or ROI is claimed.
