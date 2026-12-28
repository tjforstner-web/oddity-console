# B33 — S1/S3/S4 seed-scoring decision pack

Status: **DECISION PACK — owner decision required, none recorded yet.**
Same-model work, **IMPLEMENTED-UNVERIFIED**; zero VERIFIED rows until
independently checked. Rating remains **3.8/5 frozen**; frozen grader
unchanged. Nothing here locks, resolves, scores, publishes, deploys or
pushes. This pack exists so the decision is made **before** any seed
resolves, with the options and their gaming risks stated while the
outcomes are still unknown. No backdated transcription is permitted
under any option.

Guard tool: `tools/seed-scoring-guard.js` (pure Node, read-only,
deterministic, fail-closed). Until an owner decision is recorded in
the form in §6, it **refuses** resolution scoring of any record
lacking comparator/tie/void fields — which is exactly the seeds'
current state. If no decision is ever recorded, refusal (i.e.
exclusion by default) is what happens; silence cannot become consent
to score.

## 1. The records and the defect (B31, restated)

The three forward seeds graded 2026-12-17 live in the workspace
`resolution-ledger-v1` schema, whose `lockedHash` binds
id/claim/score/gradedAt/dueAt/test/brierEligible — but which has **no
comparator probability and no tie/void rules** (B31,
`docs/ledger-inventory-b31.md` §2):

| Id | Proposition (short) | p | Graded (UTC) | Due (UTC) | Check (UTC) | lockedHash prefix |
|---|---|---:|---|---|---|---|
| `S1` | BTC ≤ $35,000 USD by 2027-02-28 | 0.44 | 2026-12-17T17:48:07Z | 2027-02-28T23:59:59Z | 2027-03-01T17:59:20Z | `8a1e10b3fa5e39ea` |
| `S3` | MetaMask AI GA by 2027-03-17 | 0.44 | 2026-12-17T17:48:07Z | 2027-03-17T23:59:59Z | 2027-03-18T16:59:20Z | `40ec0c42503d97a0` |
| `S4` | MH370 wreckage found by 2027-03-17 | 0.49 | 2026-12-17T17:48:07Z | 2027-03-17T23:59:59Z | 2027-03-18T16:59:20Z | `c865b1e18d70a66b` |

All three are `brierEligible:true` in their source and status
pending, outcome null; **resolved N=0** everywhere. But
`prediction-ledger.js` `scoreResolved` scores engine probability
against a **locked comparator** and honours void/tie only when the
locked rule authorizes it. The seeds have none of those fields, so
as they stand they cannot be scored by that function or counted
toward a "beating locked comparators" gate (gate20/gate50), however
the source flag reads. Transcribing them into the prediction ledger
now would mint new hashes and a new `lockedAt`; representing that as
the original Dec 17 lock would be fabrication and is prohibited
(B31 §3).

Same defect, out of scope but flagged: `Mission003`
(`brierEligible:true`, due 2028-02-29) shares the schema and lacks
the same fields. This pack decides S1/S3/S4 only; Mission003 needs
the same decision before 2028 and must not be silently swept into
whatever is chosen here. (`UK-warmest-2026` is already
`brierEligible:false` and not gate-countable; its 2027-01-05 check
still executes and reports.) B34
(`docs/mission003-uk-warmest-accounting-b34.md`) now accounts both
records explicitly and fail-closed in the guard and gate
arithmetic; the Mission003 owner decision itself remains open
there, separate from the B33 line in §6.

Current supply context (B32): 66 eligible locked, 65 due Jan–Jun
2027 including S1/S3/S4; 28 due on/before 2027-03-17 (gate20 void
buffer 8 in that window); gate50 void buffer 15 in the Jan–Jun
window. The seeds are 3 of that supply — material, not decisive,
which is precisely why the honest option is affordable now.

## 2. Option A — Exclude from Brier N and comparator gates (recommended)

S1/S3/S4 never count toward Brier N, gate20 or gate50, and never
enter a beats-comparator calculation. Their scheduled checks still
execute on 2027-03-01 / 2027-03-18 and the outcomes are reported
descriptively (outcome vs the Dec 17 p, engine-only Brier shown
separately and labelled non-gate), so the record is preserved and
learned from without pretending a comparator existed.

- Pros: zero retro-fitting; the gate record stays exactly as
  pre-registered for every counted prediction; no discretionary
  number is introduced after the grade; simplest to audit — an
  outsider needs no trust in a Dec 28+ judgement call. Affordable:
  excluding the seeds leaves 62 eligible due Jan–Jun 2027, 25 due
  on/before 2027-03-17 (gate20 buffer 8 → 5) and gate50 buffer
  15 → 12 (B32 arithmetic minus 3). Earliest gate dates may slip by
  days and must be recomputed in gate reporting; no gate becomes
  unreachable in its window on supply alone.
- Cons: three genuine Dec 17 forecasts earn no gate credit even if
  they resolve well; the earliest-window supply shrinks; a critic
  could ask why `brierEligible:true` records were dropped — answer:
  the flag predates the comparator requirement and B31 documented
  the defect before any outcome was known, which is the opposite
  of post-hoc dropping.
- Anti-gaming: strongest. The decision is outcome-blind, symmetric
  (excluded whether they would have helped or hurt), and recorded
  before resolution. The only gaming vector would be excluding
  *complete* records later to dodge losses — the guard refuses
  owner decisions targeting records that already carry
  comparator/tie/void fields, so this precedent cannot be reused
  that way.

## 3. Option B — Prospective comparator locked now, with disclosure

Before any seed resolves, record for each seed a comparator
probability plus tie/void rules, derived from an externally anchored
source (market price, published base rate, model frequency — the
same standard B32 applied: "strongest citable benchmark found, never
a default 0.50"), hash/date-stamped at decision time, and disclosed
everywhere the seeds are reported as **prospective (Dec 28+), not
part of the original Dec 17 lock**. The original p (0.44/0.44/0.49)
is untouched. Gate reporting must additionally show a sensitivity
line: gates with and without the three seeds.

- Pros: preserves the full 65/28 supply and buffers; seeds can earn
  gate credit; comparator is still fixed before resolution, so the
  core pre-registration property (no fitting to the outcome) holds.
- Cons: the comparator is chosen ~11 days after the grade, with
  intervening information the Dec 17 grade did not have (BTC price
  path since Dec 17, any MetaMask/MH370 news). It is therefore not
  the comparator the forecast was made against, and the p-vs-
  comparator gap partly reflects information arrival, not edge.
  Every future reader must carry the disclosure; if the disclosure
  is ever dropped in a summary, the record becomes misleading.
  Requires real derivation work per seed to B32 standard.
- Anti-gaming: weakest link is comparator choice. Whoever picks the
  anchor knows p already: picking a comparator far above p makes
  "beating" it easy if the event does not happen; picking one at p
  makes it a coin flip. Mitigations, all mandatory if chosen:
  externally anchored source only (no discretionary number), source
  and retrieval date recorded in `comparatorDerivation`, derivation
  written before the number is compared against p in any gate
  projection, sensitivity reporting with/without seeds, and the
  guard's refusal of any decision dated on/after the deadline.
  Even mitigated, a sceptical auditor can reasonably discount these
  three; the rating case should never *depend* on them.

## 4. Option C — Score against fixed 0.50, with caveat (not recommended)

Treat the comparator as 0.50 for all three seeds (tie/void rules
still recorded prospectively), disclosed as a fixed-coin-flip
benchmark.

- Pros: no discretionary comparator to argue about; simple to
  explain; preserves supply like Option B.
- Cons / anti-gaming: 0.50 is a strawman here, and the arithmetic
  proves it. All three p sit below 0.50 (0.44, 0.44, 0.49), so the
  engine beats a 0.50 comparator exactly when the event does **not**
  happen (engine Brier 0.1936/0.1936/0.2401 vs 0.25) and loses when
  it does (0.3136/0.3136/0.2601 vs 0.25). These are low-base-rate
  events — a BTC crash to $35k, a specific product GA, wreckage
  found in a fixed window — so "predict no, beat the coin flip" is
  close to free credit, the base-rate farming B32's method
  explicitly rejects ("comparator is the strongest citable
  benchmark found, never a default 0.50"). A caveat label does not
  fix a biased benchmark; it only documents the bias. If this
  option were chosen, the seeds should still be excluded from any
  headline beats-comparator claim, which collapses it into a worse
  version of Option A.

## 5. Recommendation

**Option A — exclude S1/S3/S4 from Brier N and comparator gates,
report them descriptively.** The buffers B32 restored make the
honest option cheap (gate20 buffer 5, gate50 buffer 12 after
exclusion), and a gate record with three retro-fitted comparators
is worth less than a slightly smaller gate record nobody can
impugn — especially for a product whose claim is showing its
arithmetic and keeping score on itself. Option B is acceptable
only with every mitigation in §3 and only if the owner affirmatively
wants the seeds counted; Option C should not be used for gate
credit under any caveat wording.

Whichever option is chosen, it applies to all three seeds as a
class unless the owner explicitly splits them in the decision line;
per-seed cherry-picking after partial information arrives (e.g.
BTC moving toward $35k in January) is exactly what this pack exists
to prevent, so a split decision must be recorded now, in one line,
before any seed's outcome is knowable.

## 6. Owner decision form (one line)

Reply with exactly one line in this form (date = decision date):

```
B33 DECISION: S1/S3/S4 = EXCLUDE | PROSPECTIVE | FIXED-0.50 — Tyson, <YYYY-MM-DD>
```

Example (the recommendation): `B33 DECISION: S1/S3/S4 = EXCLUDE — Tyson, 2026-12-28`

That line is then transcribed into a decision record for the guard
(`decidedBy:"owner"`, `decidedAt`, `option`, `disclosure`, plus
`comparatorProbability`/`comparatorDerivation`/`tieRule`/`voidRule`
per seed for PROSPECTIVE, or `tieRule`/`voidRule` for FIXED-0.50).
An agent-entered line without the owner's words is not a decision;
the guard requires `decidedBy:"owner"` and this pack records that
the words must be Tyson's.

## 7. Deadlines

- **Decide now, while all three outcomes are unknowable.** Any seed
  can resolve early in substance — BTC can trade ≤ $35,000, MetaMask
  AI can reach GA, wreckage can be found — on any day before its
  deadline. Once an outcome has occurred or become known, Options B
  and C die for that seed and only exclusion remains honest.
- **Hard guard deadlines:** a decision dated on/after a seed's due
  instant is refused by the guard — S1 before
  **2027-02-28T23:59:59Z**, S3/S4 before **2027-03-17T23:59:59Z**.
  These are backstops, not targets; waiting until February to pick
  a comparator would maximise the intervening-information problem
  in §3.
- **Default if no decision:** exclusion by refusal. The checks still
  execute and report; the seeds simply never enter Brier N or the
  gates. No later decision can revive them after their deadlines.

## 8. Guard behaviour (what the tool enforces)

`tools/seed-scoring-guard.js` — `guardScoring(records, decisions)` /
CLI `--decision <file> <records.json>...`, exit 0 only when every
record is scorable or owner-excluded:

- Complete locked fields (comparator in [0.02, 0.98], substantive
  tie/void rules) → scorable as-is; any owner decision targeting
  such a record is refused (no override, no post-hoc exclusion).
- Missing fields + no decision → **refused**, missing fields named.
  This is S1/S3/S4 today.
- `exclude` → accounted, never Brier-scorable.
- `prospective-comparator` → requires comparator in band,
  substantive `comparatorDerivation`, tie/void rules for whichever
  are missing, disclosure, `decidedBy:"owner"`, `decidedAt` not
  future-dated and strictly before the deadline.
- `fixed-0.50` → comparator exactly 0.5, tie/void rules and
  disclosure as above.
- A decision may fill only missing fields; supplying a different
  value for a field the record carries is an override and refused.
  Duplicate ids/decisions, decisions for unknown ids and malformed
  input fail closed. Proposition/claim text is never printed.

## 9. Limits and undo

- This pack decides nothing by itself; it frames the owner's call
  and makes the no-decision default safe. It proves no prediction
  accurate and moves no rating (3.8/5 frozen, resolved N=0).
- Supply arithmetic after exclusion (62 / 25 / buffers 5 and 12) is
  B32's published arithmetic minus the three seeds; earliest gate
  dates under exclusion are **not** asserted here and must be
  recomputed from the ledger at gate-reporting time.
- Mission003's identical defect is flagged, not decided (§1);
  B34 accounts it and `UK-warmest-2026` in the guard without
  deciding either.
- Not pushed, not deployed, nothing published. Undo: revert the B33
  commit / delete branch `milestone/b33-seed-scoring`; no other
  file depends on it.
