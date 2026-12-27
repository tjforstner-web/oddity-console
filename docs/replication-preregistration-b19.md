# B19 — Replication cohort + 4.5 evidence pre-registration (DRAFT)

Status: **DRAFT — NOT APPROVED.** Owner approval is required before any
replication intake, locking, labelling, or scoring under this document,
and approval must be recorded (date + hash of the approved text,
anchored per the owner's A7 decision) **before results exist**.
Until then this draft authorizes nothing, starts no cohort, locks no
predictions, and **cannot move the rating**. Rating remains **3.8/5**
frozen. Nothing here deploys, publishes, or changes the frozen
grader/scoring methodology. B8 (replication cohort + ≥50 resolved +
calibration) remains NOT STARTED; this is its proposed
pre-registration, not its execution.

Amendment rule (proposed): any change after owner approval creates a
new version with a new hash; results collected under an earlier
version are reported under that version's criteria. Criteria are
never edited after the corresponding results are visible — a changed
bar requires fresh data collected after the change.

## Relationship to existing evidence (no duplication)

- **4.0 routes (existing):** first cohort beating fixed+sham under
  pre-registered bars (B2/B3), **or** ≥20 resolved predictions beating
  locked comparators/base-rate (B5, gate20 in
  `site/assets/prediction-ledger.js`). Schedule and correlation
  caveats: `docs/prediction-resolution-readiness.md` (B18).
- **Labelling procedure (existing):**
  `docs/independent-labelling-protocol.md`, B14 recruitment/anchoring
  packet, B17 async runbook + burned practice set. This draft sets
  only the 4.5 kappa bar; it does not restate the procedure.
- **Anti-farming lock rules (existing):** B16 comparator-anchored,
  provenance-complete locks; near-certain farming rejected. This
  draft adds only the 4.5-scale caps below.
- **Baseline/blockers:** `docs/avx-m45-baseline-and-evidence.md`.

## Proposed 4.5 criteria — non-compensatory gates

4.5 requires **every** gate below to pass. Gates do not compensate
for each other: no averaging, no "strong predictions offset failed
replication", no partial-credit rounding up. If the evidence supports
4.0, 4.2, or still 3.8, that is what is reported. The independent
auditor/reproduction reviewer can reject any gate; same-model
agreement is not independent corroboration. Final acceptance and any
publication remain the owner's.

| Gate | Proposed criterion |
|---|---|
| G1 | 4.0 earned first by an existing route (necessary, not sufficient) |
| G2 | Replication cohort (below) beats fixed **and** sham again |
| G3 | ≥50 resolved predictions beating locked comparators, with calibration buckets (below) |
| G4 | Independent labelling kappa ≥ 0.60 pre-adjudication (below) |
| G5 | Independent reproduction from sealed records (below) |
| G6 | Integrity: anchored hashes, zero unresolved-due, no selective exclusion |
| G7 | No known critical defects; limitations disclosed; physical-device UAT done (A8) |

All numeric thresholds in this draft are **proposals for owner
approval**, not settled bars.

## G2 — Replication cohort design (distinct from the first cohort)

The first cohort (45/60 included at last record, target 60, minimum
48 by 2027-02-15, B2) can at most support the 4.0 route. Replication
must be a genuinely second draw, not a re-score:

- **Disjoint cases:** zero overlap of claim IDs (claim-id v2) with the
  first cohort, the B17 burned practice set, or any case used for
  tuning/definitions. An overlap audit (exact ID + near-duplicate
  text check) is run and reported before labels are sealed.
- **Later intake window:** intake starts only after the first
  cohort's freeze, from claims arising after that freeze, so outcomes
  and discourse cannot have leaked into system tuning.
- **Source/domain mix caps (proposed):** no single source or domain
  exceeds 25% of included cases, so replication is not one feed
  re-sampled.
- **Same frozen system:** identical grader/scoring version as scored
  in the first cohort. Any scoring change makes it a new system and
  restarts the evidence chain — it is then a first cohort again, not
  a replication.
- **Size:** target 60 included, minimum 48, mirroring the first
  cohort; intake stops at target, then the blind extension check
  (counts only, before any arm output is seen) is the only permitted
  extension path.
- **Blinding:** labels sealed before any arm output is seen; intake
  reports counts only; claim content never shown to anyone tuning
  the system (existing protocol).
- **Bar (proposed):** learning arm beats both frozen fixed and sham
  arms on the pre-registered primary metric, multiplicity-corrected
  across the comparisons actually run, with the margin and metric
  fixed in the approved version before intake. Result reported
  either way, including failure.

## G3 — ≥50 resolved predictions + calibration buckets

- ≥50 **resolved** locked predictions (gate50 as already coded:
  void/tie under locked rules excluded from Brier N and counted
  separately; any unresolved-due record blocks the gate).
- Beats the locked comparators on Brier score **and** log-loss over
  the full resolved set — no selective exclusion, no subsetting to a
  favourable window or domain after outcomes are known.
- **Calibration buckets (proposed):** fixed buckets
  [0.02–0.20), [0.20–0.40), [0.40–0.60), [0.60–0.80), [0.80–0.98]
  reported as a reliability table (bucket N, mean forecast, observed
  frequency) for every bucket, empty buckets shown as empty.
  Proposed bars: expected calibration error ≤ 0.10, and no populated
  bucket with N ≥ 8 may miss its observed frequency by more than
  0.25. Buckets are fixed here so they cannot be re-cut around the
  results; with N=50 most buckets will be thin, which is itself
  reported rather than hidden.
- Abstentions, voids and ties are reported with counts alongside,
  never silently dropped from the denominator story.

## Anti-farming and correlation controls (4.5 scale)

Existing B16 rules still apply (comparator-anchored, never a default
0.50 comparator, provenance-complete, locked before the outcome is
knowable, probabilities within the 0.02–0.98 grading range).
Additionally, proposed for the ≥50 set:

- **Cluster cap:** no correlated cluster (shared event, shared macro
  factor, same underlying release/decision) may exceed 25% of the
  resolved N. Clusters are declared at lock time, not after outcomes.
  (B18 already flags 8/22 current locks in one macro cluster; at
  N=50 that share must come down, not scale up.)
- **One event, one count:** multiple thresholds on the same event
  (e.g. CPI ≤2.4% and ≤2.6%) count as one cluster member for gate N
  purposes unless the approved version pre-declares otherwise.
- **Effective sample size:** report raw N and a cluster-adjusted
  effective N alongside every gate claim; "50 locked" is never
  stated as "50 independent".
- **Near-certain farming:** locks whose comparator is already
  ≥0.90 or ≤0.10 are capped (proposed ≤10% of N) — beating a
  comparator on foregone conclusions is not evidence of judgement.
- **Domain spread (proposed):** at least three domains represented,
  none above 50% of N, matching the "vast subjects" mandate.

## G4 — Kappa bar

Per the existing protocol: two independent human labellers blind to
grade/arm/each other/outcomes, kappa computed **pre-adjudication**,
adjudicator engaged only after kappa is recorded, kappa < 0.40 caps
any verdict at conditional. Proposed 4.5 bar: **kappa ≥ 0.60** on
the replication-cohort labelling (and reported for the first cohort
too), with raw agreement and the confusion matrix published in the
evidence record. Fresh labellers for the replication cohort are
preferred; reusing the same pair is permitted only if disclosed,
since shared labeller habits are a correlation channel. Same-model
reviewers never count toward this gate. No labellers are secured yet
(B6 owner-blocked); this draft recruits nobody.

## G5 — Independent reproduction

An external reviewer (not the implementer, not a same-model agent)
recomputes, from sealed records only: cohort arm scores vs
fixed/sham, Brier/log-loss vs locked comparators, calibration
buckets, kappa, and gate arithmetic. The reviewer receives records
and definitions, not Vault/learning logic (governed, not shared
externally). Discrepancies are reported unresolved-or-fixed with
recomputation, never averaged away. Reproduction failure on any
gate fails that gate.

## Stopping rules

- **Fixed-N, no optional stopping:** cohort and prediction gates are
  evaluated at the pre-registered N (60/48-min cohort; ≥50 resolved).
  Interim looks are counts-only (intake, due, unresolved) — no
  interim Brier/kappa/arm peeking to decide whether to continue,
  extend, or stop.
- **No early success claim:** crossing a bar mid-stream (e.g. 20
  resolved beating comparators en route to 50) is reported as the
  4.0-route fact it is, not as 4.5 progress percentages.
- **Futility/unreachability:** if a gate becomes mathematically
  unreachable from the locked/intaken set (e.g. voids make ≥50
  resolved impossible, cohort minimum missed by its deadline), that
  is reported plainly with the arithmetic; topping up after outcomes
  are known to rescue a gate is prohibited — new locks/cases start a
  new pre-registered set.
- **Blind extension only:** the single permitted extension is the
  counts-only blind extension check before unblinding, as with the
  first cohort.
- **Failure is a result:** a failed replication or calibration gate
  is recorded as failed evidence, scoring is not changed in response
  within the same evidence chain, and the rating stays where the
  surviving evidence puts it.
- **Deadlines (proposed, owner to set):** replication intake window
  and a gate-evaluation date fixed in the approved version; a missed
  deadline without the minimum N is a failed gate, not an open-ended
  wait.

## Analysis plan (fixed before results)

Primary endpoints: (1) replication arm vs fixed and vs sham on the
pre-registered metric; (2) Brier and log-loss vs locked comparators
at N≥50; (3) calibration table + ECE; (4) kappa pre-adjudication.
Multiplicity: Holm correction across the primary comparisons
actually run. Intervals: Wilson for rates, cluster-aware bootstrap
for score differences (clusters as declared at lock/intake).
Sensitivity analyses permitted only if listed in the approved
version (e.g. excluding the largest cluster); unlisted analyses are
exploratory and labelled as such, never gate-bearing.

## Owner decisions required before this draft can govern anything

1. Approve, amend, or reject the proposed thresholds (kappa ≥ 0.60,
   ECE ≤ 0.10, bucket-miss ≤ 0.25, 25% cluster/source caps, ≤10%
   near-certain cap, replication margin/metric).
2. Replication intake window, deadlines, and domain/source mix.
3. Labellers + adjudicator (B6) and anchoring method (A7).
4. Independent reproduction reviewer (G5) — who, and on what terms.
5. Whether G7 (physical-device UAT, no critical defects) is a 4.5
   gate or tracked separately under Gate A.

Until those decisions are recorded, B8 stays NOT STARTED, no
replication intake begins, and the rating stays **3.8/5**. This
draft is evidence hygiene — writing the bar down before results —
not evidence itself.
