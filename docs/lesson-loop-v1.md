# Lesson Loop v1 (Step 2, 2026-12-28, NOT deployed)
Track B ledger: **NOT RUN — synthetic mechanism check only (18/35 against a programmed 32/35 gate); real sealed held-out experiment not yet executed.**

Rating frozen **3.8/5**. Frozen grader unchanged. No deploy, publish,
push to main/gh-pages, or publication-gate change. Synthetic results are
mechanism only and never a learning claim.

## Architecture map (verified base 643374c)

Two lesson authorities exist and stay distinct; v1 adds no third:

- **ACI** (`site/assets/aci.js`, key `apexvoidx.aci.v1`) owns structural
  policy learning: Scanner (`console.js`) plans + `captureInvestigation`
  (persist result checked/surfaced), Intelligence outcome marking
  (`intelligence.js`) calls `captureOutcome`/`retractOutcome` +
  `runCycle` (persist verdict surfaced, never masked by re-persist).
  ACI lessons are support-only candidates; `lessonHeldOutValidated`
  returns false unconditionally and candidate lessons never escalate a
  plan. **That cap is not lifted in v1.**
- **CLR** (`site/assets/resilience.js`, keys `apexvoidx-clr-ledger-v1`
  + `apexvoidx-clr-pin-v1` + redundant sentinel
  `apexvoidx-clr-sentinel-v1`) owns the operational learning ledger:
  hash-chained events, governed lessons
  (recorded -> proposed -> validated -> approved), retrieval before
  operation, measured application. Advisory only:
  score/confidence/publication effect always `none`; production change
  always refused without separate owner authorization. Caller-supplied
  validation cases cap at candidate/unverified (stage stays proposed;
  approval/application-as-prevention unreachable from caller cases).
  Only report-backed historical lessons carry stage validated; owner
  approval requires `owner === true` exactly.
- `learning.js` owns Vault/verdict outcomes (CAS writers, corrupt !=
  empty, quarantine). `learning-experiment.js` is the pre-registered
  experiment harness (caller-asserted labels, verdict capped
  unverified; synthetic can never verify). `native-store.js` /
  `unknowns-register.js` are record/unknown stores with CAS +
  numbered byte-exact quarantine. None of these is a lesson authority
  and v1 does not make them one.

Experience-to-outcome pathways before v1: Scanner grade -> ACI plan ->
capture -> Vault file; outcome mark -> Vault recordOutcome -> ACI
captureOutcome -> runCycle -> candidate strategies tested vs fixed +
sham on fresh held-out labelled cases. CLR was panel-only:
`renderResilience` restored the ledger, seeded historical lessons,
captured one session event/day, and wrote ledger+pin on every render
with persist failure swallowed. No production caller used
`beginOperation`/`recordApplication`.

## What v1 implements (CLR operational loop)

Loop: Experience -> Capture -> Candidate Lesson -> Retrieval ->
Application -> Outcome -> Evaluation -> Retain / Revise / Quarantine /
Reject, inside the CLR ledger and its existing stage vocabulary.
Disposition is an evaluation field, not a new stage; a candidate
lesson never becomes validated by application outcomes, caller
booleans, or its own evaluation (no self-promotion/self-validation).

- `captureEpisode`: operational experience with provenance
  (source identity, timestamps, evidence refs), evidence class
  (`synthetic` / `simulated` / `independently-observed` /
  `caller-asserted`), confidence, uncertainty, contradictions,
  and observed facts. Asserted verified/approved/validated
  fields are dropped. Every non-`caller-asserted` class
  requires a valid mechanism token: `independently-observed`
  is module-internal only, and the public
  `syntheticMechanismToken` labels synthetic/simulated only
  and refuses mechanism source identities, so it cannot label
  a record mechanism-sourced. Bare caller strings (including
  bare `synthetic`/`simulated` with an arbitrary
  `sourceIdentity`) downgrade to `caller-asserted` with the
  declaration preserved (`declaredEvidenceClass` /
  `declaredSourceIdentity`). Import downgrades all three
  classes likewise (unkeyed bytes cannot prove provenance;
  historical report-backed lessons excepted), so no
  token-honoured class survives a storage round-trip as
  effective evidence. The intelligence operation hook
  therefore records declared independently-observed /
  effective caller-asserted; only the CLR store's own
  persist-failure capture is mechanism-observed in
  production code. A supplied episode/application timestamp
  must be parseable and not more than one day in the future
  (the event-chain bound); invalid/far-future is refused or
  dropped with disclosure, never silently rewritten to now
  or preserved as garbage.
- `proposeLessonFromEpisode`: candidate lesson derived only from a
  recorded failure/near-failure episode, via a closed failure-class
  catalogue with closed prescription actions (first class:
  persistence-result-unchecked -> check persist result, verify
  read-back, surface failure, retry transient once, escalate
  unrecovered, preserve evidence). Caller lesson text/validation is
  never accepted here. Repeat episodes support the same candidate;
  contradictions accumulate.
- Retrieval: `retrieve` returns validated/approved lessons by
  default; candidates only when explicitly requested and labelled
  candidate-unverified. `beginOperation` sets `applyPrevention` only
  from validated/approved lessons; candidate matches (including
  their prevention text) are withheld unless `includeCandidates`
  is set, then reported separately as advisory guards and never
  drive prevention.
- `recordLessonApplication`: application + outcome for candidate or
  governed lessons, labelled by stage/evidence class, with material
  actions taken vs baseline, contradictions, and provenance.
  Idempotent: a repeated application (same `idempotencyKey`,
  or exact same content without a key) records once; a reused
  key with a different context/outcome is refused. Callers
  recording genuinely distinct identical operations supply
  distinct keys (the production hook does, per operation).
  Legacy `recordApplication` (validated/approved only) carries
  the same idempotency. Import dedupes exact duplicate
  applications, repeated keys and duplicate support ids, and
  discloses every drop in `importReport`; candidate-lesson
  support ids must resolve to episodes present in the import
  — ghost support drops, orphan applications (candidate with
  no resolving support) drop, a `retained` disposition is not
  conferred, and confidence recomputes from what remains.
  Retrying the same failed CLR persist (same reason against
  the same stored baseline) mints one failure episode, not
  one per retry.
- `evaluateLesson`: disposition computed from recorded application
  outcomes (retain / revise / quarantine / reject) only at or
  above a defined minimum of **3 decisive (success+failure)
  applications** (`MIN_EVALUATION_APPLICATIONS`); below that
  it returns `insufficient-evidence` and writes no disposition,
  so the production hook evaluating after every application
  can never auto-quarantine on a single failure and the loop
  accumulates. At/above the minimum: reject on failures >= 3
  dominating successes, quarantine only on repeated failure
  dominating successes (failures >= 2 and > successes, or
  >= 2 contradictions with failures >= successes), revise on
  mixed outcomes, retain on >= 3 successes with no failures.
  An owner (`owner === true`) may direct
  revise/quarantine/reject at any count.
  Quarantined / rejected / revised disposition is sticky:
  re-evaluation never resurrects or loosens it (the only exits
  are owner-directed revise, superseding with a fresh candidate
  preserving support, and owner reject from quarantine).
  Quarantined / rejected / superseded lessons are excluded from
  retrieval and refuse applications/validation/approval. Stage
  never changes here.
- Real operation hook: Intelligence outcome marking retrieves CLR
  lessons before the ACI capture/cycle persistence operation, records
  the application outcome, captures a genuine episode + candidate
  lesson when ACI persistence actually fails, evaluates, and persists
  the CLR ledger with the result checked and surfaced
  same-interaction. The hook records only actions it actually
  performs (it checks the persist result and surfaces failure;
  it does not read back ACI storage, so it never claims
  `verify-readback`), carries a distinct idempotency key per
  operation, and surfaces a pin/sentinel-absent unverifiable
  load as a warning. Fault-isolated: CLR failure never blocks
  the Vault outcome, and is never silent.
- Writer hardening (`createLedgerStore`): Step 1 standard. Corrupt /
  pin-mismatched / rollback bytes are refused whole, left in place,
  copied byte-exact to numbered quarantine slots
  (`apexvoidx-clr-ledger-v1.corrupt[.2-.100]`, pin likewise; legacy
  `-quarantine` key preserved untouched), and quarantine is claimed
  only when the copy verifiably landed (rollback surfacing names
  the pin copy; no copy is claimed when no bytes exist). Corrupt
  pin fails closed (never trust). The pin binds exactly: length,
  head and lessons digest must all match the stored ledger at
  load (longer, shorter, forked or lesson-wiped state is refused
  whole; a ledger ahead of its pin is a partial write or rewrite,
  not an extension). New pins also carry the episodes digest;
  legacy pins without it load exact and are upgraded on the next
  persist, and a rival may not strip it. Writes are CAS on exact
  ledger+pin bytes under the cooperative writer lease when
  atomic-store is present, with merge-retry on rival writes and
  exact read-back verification. A redundant sentinel key
  (`apexvoidx-clr-sentinel-v1`, in the backup inventory with
  its quarantine slots) is CAS-written with every persist:
  ledger+pin cleared with the sentinel present loads as
  `sentinel-loss` (fail closed, sentinel quarantined
  byte-exact), pin absent with a matching sentinel verifies
  exactly, legacy state without a sentinel loads disclosed
  and gains one on the next persist, and a corrupt/mismatched
  or rival-deleted sentinel fails closed. Clearing **every**
  key including the sentinel remains indistinguishable from
  first run in principle; that empty load is disclosed as
  ambiguous and detection is never claimed. A rival write is pin-validated
  exact and must extend the baseline head before merging (event
  chains re-chained append-only, lesson accounting merged
  monotonically/restrictively, baseline lessons a rival wiped
  are restored by the merge and counted); an absent, shorter,
  forked or pin-mismatched rival fails closed with no rewrite.
  No write-on-render: the panel persists only when
  seeding/session capture actually changed state, and surfaces
  persist failure in the panel.
- `seedHistorical` no longer demotes an approved historical lesson or
  wipes its applications/attempts on reload; import restores an
  approved historical lesson only when the hash-chained approval
  event is present and matches the exact shape `approveLesson`
  appends (category/detail/component/tags/outcome/prevention/
  evidenceRef) — a forged title-only approval event restores
  nothing. Historical restore strips loop fields
  (failureClass/prescription/trigger/support/candidateValidation)
  and restores canonical catalogue content, so forged loop
  privilege cannot ride on a validated historical lesson.
- Retention is recomputed, never trusted (P2): the orphan and
  retained rules do not depend on the removable `failureClass`
  field — every non-historical lesson imports as a candidate, a
  candidate with no resolving failure-episode support keeps no
  applications and no retained disposition, and a claimed
  `retained` survives import/merge only when the canonical
  consistency-checked applications still meet the retain criteria
  (>= 3 successes, zero failures) with resolving support
  (historical lessons support-exempt). Inconsistent
  success/outcome pairs are rejected whole and counted, never
  normalized into a success; counting is canonical everywhere.
  Support is required at application and at evaluation for
  candidates, orphan candidates never retrieve as advisory
  guards, and a caller lesson cannot acquire support by id
  collision. Restrictive dispositions stay sticky.
- The Intelligence hook fails closed on ACI (P1): success is
  earned only by an executed capture/retract with
  `persisted === true` plus, on the capture path, a checked cycle
  with `ok`/`persisted === true`. Absent ACI module/method or an
  undefined persist verdict warns same-interaction and records
  through the failure-episode path, never as a success
  application (behavioural vm/DOM-stub regression tests click the
  real outcome buttons). A valid supplied application timestamp
  is preserved exactly (absent means now, invalid is refused);
  `occurredAt`/`candidateValidation` drops and every other import
  drop/demotion/truncation are counted or named in
  `importReport`, and sentinel quarantine key/error plus
  `emptyAmbiguous` are surfaced in both the hook warnings and
  the CLR panel.
- Caps are explicit: event/lesson/application caps refuse with a
  reason; retrieval-log and used-case-id pruning are counted on the
  record/status, never silent.

Provider-independent: no AI, fetch, or network in the loop.

## First experiment harness (Agent 3 evaluates independently)

`tools/lesson-loop-experiment.js` — isolated synthetic
fault-injection only; synthetic = mechanism only.

```
node tools/lesson-loop-experiment.js --smoke            # synthetic smoke cases
node tools/lesson-loop-experiment.js --cases cases.json # held-out cases supplied by evaluator
node tools/lesson-loop-experiment.js --cases cases.json --out rows.json
```

Case schema (one object per paired case):
`{id, kind: "fault"|"no-fault", fault, operation, recoverable,
escalationRequired, diagnosisClass}` where fault is one of
`none, quota-write, transient-quota, read-failed, silent-drop-write,
truncated-write, corrupt-existing, lease-held` and operation is
`capture-investigation | capture-outcome | run-cycle`.

Arms, paired on identical cases with fresh isolated storage per arm:
A = Step 1 baseline only (check persist result, surface warning);
B = candidate persistence lesson captured from a genuine reproduced
failure episode (real ACI capture against fault-injecting storage,
persist result + storage read-back observed; labelled synthetic),
retrieved before each operation from a freshly reloaded CLR ledger,
guard actions applied from the lesson prescription;
C = sham with equivalent retrieval of an unrelated candidate lesson
plus the Step 1 baseline check, no persistence guard actions. The
sham lesson's provenance is honestly construction, not a
reproduced failure. Arm B behaviour uses observed facts only
(persist verdict, read-back bytes, lease record), never the case
fault/recoverable ground truth: retry once on a diagnosed write
failure (transience tested by the retry) or an observed-expired
lease; an unexpired rival lease is never deleted or retried
against, it is diagnosed and escalated. Escalated-but-unrecovered
is recorded as a failure application outcome, never success.

Rubric is computed from observed response + final storage read-back,
never asserted: handled, false success, retrieval, material change
(actions beyond baseline), recovery, escalation, diagnosis, retry
appropriateness, no-fault behaviour. Gates exactly as
pre-registered (60 fault + 20 no-fault per arm), and
`lessonEffectDemonstrated` requires ALL of them: B handled
>= 54/60, B >= C + 12, McNemar exact p < 0.05 (B vs C paired
handled), zero false success, recovery >= 32/35 and >= C + 6,
escalation >= 23/25, retrieval >= 57/60 with sham retrieval
within 5pp, material change >= 18/60, diagnosis >= 48/60
(denominator reported), retry appropriateness (zero retries
without a write-failure/lease diagnosis, zero no-fault retries;
retries on ground-truth-unrecoverable cases reported alongside),
no-fault handled >= 19/20 with zero no-fault escalation. Ceiling
rule: sham handled >= 54/60 means no lesson effect demonstrated,
however B scores.

Honest smoke result after the review fixes (synthetic, not
held-out, not pre-registered evidence): A handled 6/60, B 60/60,
C 6/60, B no-fault 20/20, B diagnosed 54/54 observed failures,
B recovered 18/35 — lease-held cases diagnose + escalate and
never recover against an unexpired lease, so the recovery gate
fails and `lessonEffectDemonstrated` is false on smoke. That
drop is preserved, not tuned away.

Ceiling risk is real: Step 1 already checks persist results and
surfaces failures in the wired paths, so the baseline/sham may
ceiling. That outcome is a preserved negative result, not a reason
to weaken the baseline or sham.

## Limitations

- Candidate lessons are advisory guards; they do not drive prevention
  and are not validated. No held-out-validated operational lesson
  producer exists in v1.
- Hash chain / lessons digest are unkeyed tamper-evidence, not
  cryptography or provenance authentication. A fully consistent
  rewrite — including a fully shape-consistent forged approval
  event — is indistinguishable without an external anchor.
  Imported candidate applications/support are likewise unkeyed:
  retention recompute stops inconsistent or unsupported claims,
  not a fully self-consistent fabricated record, and a retained
  candidate remains advisory/unvalidated regardless.
- localStorage has no true atomic CAS; the lease is cooperative.
  The residual race window is the one atomic-store.js discloses.
- Whole-medium loss: the sentinel detects ledger+pin loss only
  while it survives. Clearing all storage keys (or a fresh
  browser/profile) is indistinguishable from first run; the
  empty load discloses that ambiguity instead of claiming
  detection. Pin deletion on a legacy ledger with no sentinel
  likewise remains first-load-unverifiable (disclosed, and
  surfaced by the operation hook), as does a fully consistent
  unkeyed rewrite of ledger+pin+sentinel together.
- Browser persistence is per-browser; physical-device and live-origin
  behaviour are untested. Nothing is deployed.
