# APEXVOIDX independent learning and efficiency evaluation protocol

**Protocol:** `apexvoidx-independent-evaluation-v1`  
**State at 2026-12-30:** implementation and synthetic unit tests only. No trusted external evaluator key or verifier is configured, and no eligible real held-out cohort has been provided. **Real evaluation N = 0; result = NOT VERIFIED.**

## Preregistration

Before collecting the evaluation dataset, an immutable, externally attested preregistration must identify the benchmark ID and SHA-256 hash, candidate/fixed/sham versions, candidate author, task domain, success criteria, resource metric/unit, minimum quality delta, minimum resource saving, sampling plan, exclusions, stopping rule, source adjudication, analysis version and evaluator. The preregistration timestamp must precede data collection. Each paired arm must cite the same independent evidence reference and resolution timestamp per case, while retaining a separate arm-specific success outcome, resource measurement and duration.

## Held-out design

Candidate, fixed baseline and sham control must be evaluated on the same minimum 20 independently resolved case IDs. Cases used for training, tuning, feature selection, policy selection or any previous development iteration must be excluded. Each arm/case has a binary adjudicated outcome, evidence reference, resolution timestamp, positive resource units and elapsed duration. Optional calibrated forecast probabilities support secondary Brier reporting.

## Pass rule

The candidate must exceed both fixed and sham success rates by at least the preregistered quality delta, with paired candidate-minus-control 95% Student-t-approximation lower bounds above zero (using the paired sample degrees of freedom). Its mean resource use must also be at least the preregistered saving fraction lower than both controls. Duration and Brier are reported but do not replace the primary gates. Both positive and negative results are retained.

## Trust boundary

The browser has no independent evaluator signing key. The browser-facing `createEvaluator()` never accepts a page-supplied verifier callback and refuses every packet until a trusted host verifier is implemented as a protected server-side integration. A synthetic verifier factory is exposed only from the Node/CommonJS test export, not from the browser global. A packet's self-reported `verified` flag, a boolean supplied as packet data, a model response, a reviewer comment, or caller-supplied scalar scores cannot satisfy this gate. The module issues an in-memory result capability tracked in a private `WeakSet`; `native-intelligence.js` accepts only that exact object, not a JSON-shaped copy.

The trusted verifier must validate evaluator/key independence and revocation, preregistration signature and timing, sealed dataset manifest/hash, held-out/training separation, blind arm mapping, same-case resolution evidence, source authenticity/adjudication, resource instrumentation and complete-packet signature. The verifier itself is not implemented/configured in this branch; the test verifier is a synthetic test double and is not proof of independent validation.

## Reporting and governance

Missing verifier, invalid signature, malformed/duplicated cases, cohort under 20, case overlap, nonpaired arms or incomplete measurements means **NOT VERIFIED**. A valid signed packet that does not clear both preregistered quality and efficiency gates yields **MEASURED NO IMPROVEMENT**; only a signed packet passing both gates yields **VERIFIED IMPROVEMENT**. Native Intelligence retains these as separate states; only verified improvement can satisfy the improvement acceptance gate. Reports must retain N, exclusions, hashes, evaluator/key ID, quality metrics, resource savings, duration, calibration, uncertainty and failed checks.

Nothing in this protocol changes the frozen 3.8/5 product benchmark, production/release state, permissions, memory promotion or publication. No automatic acceptance follows a passing numeric result.
