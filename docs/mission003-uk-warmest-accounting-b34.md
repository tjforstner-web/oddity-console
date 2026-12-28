# B34 — Mission003 / UK-warmest-2026 seed-scoring completeness

Status: **IMPLEMENTED-UNVERIFIED** (same-model work; zero VERIFIED
rows until independently checked — same-model agreement is not
independent verification). Rating remains **3.8/5 frozen**; frozen
grader and frozen scoring unchanged. Cohort remains **51/60**
(counts only, not recomputed here). **No owner decision is made or
recorded by this milestone**, nothing is locked, resolved, scored,
published, deployed or pushed, and no comparator or rule is
backdated. This doc carries ids, dates, counts and hash prefixes
only — no proposition or claim content. Real ledger records stay
workspace-only; the guard is exercised here on synthetic records.

B33 (`docs/seed-scoring-decision-b33.md`) decided the framing for
S1/S3/S4 and flagged two records as out of scope. B34 closes that
gap mechanically in `tools/seed-scoring-guard.js` so neither record
can be silently omitted from, or silently inflate, gate arithmetic.

## 1. The two records (B31, restated)

Both live in the workspace `resolution-ledger-v1` schema, whose
`lockedHash` binds id/claim/score/gradedAt/dueAt/test/brierEligible
and which has no comparator probability and no tie/void rules
(B31, `docs/ledger-inventory-b31.md` §2):

| Id | `brierEligible` | Graded (UTC) | Due (UTC) | Check (UTC) | lockedHash prefix |
|---|---|---|---|---|---|
| `Mission003` | **true** | 2026-12-17T01:18:00Z | 2028-02-29T23:59:59Z | 2028-03-01T17:59:20Z | `2af6cf96ce8e5aa8` |
| `UK-warmest-2026` | **false** | 2026-12-17T17:24:00Z | 2027-01-31T23:59:59Z | 2027-01-05T17:59:20Z | `526087ab471d0a35` |

Both are status pending, outcome null; **resolved N=0** everywhere.

- `Mission003` is eligible supply with the same defect as
  S1/S3/S4: eligible, but missing comparator/tie/void, so it
  cannot be scored by `scoreResolved` or counted toward a
  beats-comparator gate as it stands. It is due in 2028, outside
  every Jan–Jun 2027 gate window.
- `UK-warmest-2026` is already `brierEligible:false`: not
  gate-countable under any option. Its 2027-01-05 check still
  executes and reports descriptively; the outcome never enters
  Brier N, gate20 or gate50.

## 2. The defect before B34

The B31/B32/B33 prose arithmetic was correct (see §4), but the B33
guard did not enforce it: it never read `brierEligible`. Verified
on synthetic records shaped like the two above, before this
change:

- `Mission003` + `UK-warmest-2026` with no decision: **both
  refused** as if undecided (`refused: 2`). The ineligible record
  was indistinguishable from an eligible record awaiting an owner
  decision — exactly the pressure that could invite a spurious
  "decision" for a record that needs and allows none.
- A hypothetical `UK-warmest-2026` carrying complete
  comparator/tie/void fields was returned **scorable**, despite
  `brierEligible:false`. Ineligible supply could have inflated
  gate counts had fields ever been transcribed onto it.
- Reports had no eligibility partition, so a reader could not
  check from guard output alone that eligible + ineligible +
  unknown equals the input, or what may count toward gates today
  versus only after a valid owner decision.

## 3. Guard extension (what the tool now enforces)

`tools/seed-scoring-guard.js` — same CLI and decision options as
B33, plus eligibility accounting. Frozen grader/scoring untouched;
the guard still scores, resolves and locks nothing.

- **Eligibility comes from the record alone.**
  `brierEligible:false` → source-ineligible: accounted, never
  Brier-scorable, never gate-countable, even with complete
  comparator/tie/void fields. Any owner decision targeting it is
  refused — the flag is part of the locked record, exclusion
  needs no decision, and no decision may make it scorable.
  `brierEligible:true` → eligible (Mission003, S1/S3/S4: complete
  fields score as-is; missing fields are refused until a valid
  owner decision, exactly as B33).
- **No flag:** eligible only when comparator/tie/void locked
  fields are complete (the prediction-ledger schema, which
  carries no flag). An incomplete flagless record, or a
  non-boolean flag, has **unknown eligibility and is refused**;
  no owner decision can establish eligibility after the fact.
- **A decision must never set or flip `brierEligible`** — refused
  for any record, in addition to B33's no-override rules.
- **Exact partition in every report:**
  `scorable + owner-excluded + source-ineligible + refused =
  records`, with per-record `eligibility`, `category` and
  `deadline`, top-level `ineligible` ids, `counts.ineligible`,
  and a `gateAccounting` block: eligible / ineligible /
  eligibility-unknown, eligible scorable / owner-excluded /
  refused, `gateCountableNow`, `neverGateCountable`, and
  `gateCountableMaxAfterOwnerDecision` — an upper bound only if
  every refused eligible record later receives a valid
  prospective/fixed-0.50 owner decision before its deadline. The
  max is deadline-agnostic and is **not** supply; window
  arithmetic (§4) separates Mission003's 2028 deadline from the
  2027 gates. Exit 0 only when every record is accounted
  (scorable, owner-excluded or source-ineligible; none refused).
- Proposition/claim text is still never read for the report or
  printed.

## 4. Gate arithmetic — before / after (totals unchanged)

Verified against B31/B32/B33, not assumed: **66 eligible locked,
resolved N=0** = 62 prediction-ledger records (54 + 8 B32) +
S1/S3/S4 + Mission003; `UK-warmest-2026` excluded
(`brierEligible:false`). Eligible due Jan–Jun 2027 is 65
(Mission003 due 2028 is the 66th); 28 eligible due on/before
2027-03-17 including S1/S3/S4. B34 changes **no supply number**;
it makes the composition enforceable:

| Measure | Before B34 (guard) | After B34 (guard) |
|---|---|---|
| Records across both ledgers | 67, no partition | 67 = 62 scorable + 0 owner-excluded + 1 source-ineligible (UK) + 4 refused-undecided (S1/S3/S4, Mission003) |
| Eligible locked | 66 in prose only | 66 = 62 scorable + 0 owner-excluded + 4 refused; ineligible 1; unknown 0 |
| Gate-countable today | not reported | **62** (all due Jan–Jun 2027; 25 due on/before 2027-03-17) |
| Jan–Jun 2027 supply | 65 incl. undecided seeds | 62 countable now; max 65 only if S1/S3/S4 get a valid prospective/fixed decision |
| gate20 buffer (by 2027-03-17) | 8 counting seeds / 5 excluding | 5 countable now; 8 only under prospective/fixed seeds |
| gate50 buffer (Jan–Jun 2027) | 15 counting seeds / 12 excluding | 12 countable now; 15 only under prospective/fixed seeds |
| Mission003 | in the 66, out of scope | refused-undecided, deadline 2028-02-29 shown; affects only 2028 supply, never 2027 buffers under any option |
| UK-warmest-2026 | refused as if undecided; scorable if fields present | source-ineligible, accounted, never countable; 2027-01-05 check still executes/reports |
| Resolved N / rating | 0 / 3.8/5 frozen | 0 / 3.8/5 frozen (unchanged) |

If the owner excludes all four undecided eligible records, the
partition becomes 62 scorable + 4 owner-excluded + 1
source-ineligible + 0 refused and the guard exits 0, with buffers
5 (gate20) and 12 (gate50) as in B33 Option A. If the owner
instead records prospective comparators, the Jan–Jun max (65,
buffers 8/15) becomes countable only with B33 §3's anchoring and
disclosure mitigations, and Mission003 still adds nothing to
2027. Silence remains exclusion by refusal for all four.

## 5. Owner decision still required — Mission003 only

The B33 decision line covers S1/S3/S4 only and must not be read
as covering Mission003. Mission003 needs its own decision, on
the same options and for the same reasons (recommendation:
EXCLUDE, mirroring B33 Option A; prospective only with every
B33 §3 mitigation; fixed-0.50 not recommended for gate credit).
No decision is recorded here. Form (date = decision date):

```
B34 DECISION: Mission003 = EXCLUDE | PROSPECTIVE | FIXED-0.50 — Tyson, <YYYY-MM-DD>
```

Decide while the outcome is unknowable; the hard guard backstop
refuses any decision dated on/after **2028-02-29T23:59:59Z**, and
waiting until then would maximise the intervening-information
problem B33 §3 describes. `UK-warmest-2026` has no decision form:
none is needed and the guard refuses any.

## 6. Limits and undo

- Accounting completeness only: this proves no prediction
  accurate, executes no check, meets no gate, and moves no
  rating (3.8/5 frozen, resolved N=0, cohort 51/60 unchanged).
- The 62/65/28 supply figures are B32's published arithmetic
  restated; the guard was exercised on synthetic records, not
  run over the workspace ledger files in this milestone, and
  earliest gate dates must still be recomputed from the ledger
  at gate-reporting time. Correlation caveats (B32) still apply:
  66 locked is not 66 independent bets.
- Not pushed, not deployed, nothing published. Undo: revert the
  B34 commit / delete branch `milestone/b34-mission003-scoring`;
  no other file depends on it.
