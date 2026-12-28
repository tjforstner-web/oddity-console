# B31 — Unified prediction-ledger inventory and 58-vs-54 reconciliation

Status: **IMPLEMENTED-UNVERIFIED** (same-model work; zero VERIFIED
rows until independently checked). Rating remains **3.8/5 frozen**.
Nothing here locks, resolves, scores, publishes, deploys or changes
frozen scoring. Ledger records stay workspace-only and are not
committed; this doc carries counts, ids, dates and hash prefixes
only — no proposition or claim content.

Tool: `tools/ledger-inventory.js` (pure Node, read-only,
deterministic, fail-closed). It verifies chains with the existing
`site/assets/prediction-ledger.js` `verifyLedger` (no reimplemented
hash rules), resolves cross-file linkage by anchor/head hash,
detects duplicate ids/hashes/propositions across files (by
normalized-proposition hash), and refuses unreadable/malformed
files, broken chains, missing predecessors, `prevLedgerHead`
mismatches and duplicates (`ok:false`, exit 1, eligible/resolved
counts null — never a reported zero). Proposition text is never
printed. Resolved N is 0 unless a resolutions map is supplied, in
which case the existing `scoreResolved` rules decide what counts.

## 1. Inventory of `prediction-ledger*.json` (read-only, 2026-12-28)

All five files in `~/workspace/oddity-intelligence/`:

| File | Records | Anchor | Head prefix | Locked range (UTC) | Deadline range (UTC) |
|---|---:|---|---|---|---|
| `prediction-ledger-2026-12-26.json` | 5 | GENESIS | `f8b44e4e748b1c7b` | 2026-12-27T00:05:32.721Z | 2027-01-18T15:00:00Z – 2027-03-31T23:59:00Z |
| `prediction-ledger-b16-2026-12-27.json` | 13 | `f8b44e4e748b1c7b` | `e3391af01fcc941f` | 2026-12-27T09:03:54.822Z | 2027-01-06T12:00:00Z – 2027-03-15T23:59:00Z |
| `prediction-ledger-b20-2026-12-27.json` | 14 | `e3391af01fcc941f` | `1d55806610ebb678` | 2026-12-27T09:24:21.917Z | 2027-04-12T04:00:00Z – 2027-06-30T23:59:00Z |
| `prediction-ledger-b22-2026-12-27.json` | 14 | `1d55806610ebb678` | `3a39353064896821` | 2026-12-27T09:45:50.385Z | 2027-04-25T23:59:00Z – 2027-06-30T23:59:00Z |
| `prediction-ledger-b23-2026-12-27.json` | 8 | `3a39353064896821` | `19cbf15b4ca6bd70` | 2026-12-27T09:52:12.623Z | 2027-04-21T23:59:00Z – 2027-06-30T23:59:00Z |

(Each file's records share one `lockedAt` instant, so the lock
range is a single timestamp per file.)

Reconciliation of overlaps:

- The files are **disjoint tranches of one chain**, not supersets:
  5 + 13 + 14 + 14 + 8 = **54 records**, each file's first
  `prevHash` (and `prevLedgerHead`, where present) equals the
  previous file's head hash, in the order above. Input order does
  not matter; the tool resolves the chain by hash linkage.
- Concatenated in chain order, `verifyLedger` is **ok: 54 records,
  0 errors, 0 warnings, 0 legacy claim ids**, head prefix
  `19cbf15b4ca6bd70`. Verified standalone, tranches 2–5 each fail
  only on the record-0 `prevHash` break expected of a continuation
  — that is linkage evidence, not tampering.
- **0 duplicate ids, 0 duplicate record hashes, 0 duplicate
  propositions** across files (54 unique of each). All 54 records
  status `locked`; none carries an outcome. **Resolved N=0.**
- Next deadline in these files: **2027-01-06T12:00:00Z**; deadline
  range overall 2027-01-06 – 2027-06-30.

## 2. Where the other 4 are — and why "58 eligible" is mis-composed

The 4 prior predictions counted in repo docs (B15/B18/B21/B24/B26)
are **not doc-only**: they exist, hash-bound, in a different
workspace ledger with a different schema —
`~/workspace/oddity-intelligence/resolution-ledger-2026-12-17/ledger.json`
(`resolution-ledger-v1`, 5 predictions, audit chain 6 entries).
Read-only recomputation with that ledger's own engine
(`resolution-engine.mjs` `deserialize` + `verifyAudit`, run from
the workspace, not committed): locked hashes recompute, audit
chain verifies, Brier N=0. Its `lockedHash` binds
id/claim/score/gradedAt/dueAt/test/brierEligible — but the schema
has **no comparator probability and no tie/void rules**, so these
records cannot be scored by `scoreResolved` or counted toward a
"beating locked comparators" gate as they stand, and the B31 tool
refuses the file (no `records` array) rather than miscounting it.

| Id | `brierEligible` in source | Graded (UTC) | Due (UTC) | Check (UTC) | lockedHash prefix | Counted in docs' 58? |
|---|---|---|---|---|---|---|
| `UK-warmest-2026` | **false** | 2026-12-17T17:24:00Z | 2027-01-31T23:59:59Z | 2027-01-05T17:59:20Z | `526087ab471d0a35` | yes |
| `S1` | true | 2026-12-17T17:48:07Z | 2027-02-28T23:59:59Z | 2027-03-01T17:59:20Z | `8a1e10b3fa5e39ea` | yes |
| `S3` | true | 2026-12-17T17:48:07Z | 2027-03-17T23:59:59Z | 2027-03-18T16:59:20Z | `40ec0c42503d97a0` | yes |
| `S4` | true | 2026-12-17T17:48:07Z | 2027-03-17T23:59:59Z | 2027-03-18T16:59:20Z | `c865b1e18d70a66b` | yes |
| `Mission003` | true | 2026-12-17T01:18:00Z | 2028-02-29T23:59:59Z | 2028-03-01T17:59:20Z | `2af6cf96ce8e5aa8` | **no** |

All 5 are status `pending`, outcome null: **resolved N=0** here too.

The gap, plainly: docs' "58 eligible locked" = 54 + the first 4
rows. But the source record marks `UK-warmest-2026`
`brierEligible:false`, and a fifth prior record, `Mission003`
(`brierEligible:true`, due 2028), is omitted with no rationale
recorded in the repo docs searched. So the total 58 is
coincidentally also the count of hash-bound eligible records
(54 + S1 + S3 + S4 + Mission003), but with a **different
composition and due profile** than the docs state. Counting an
ineligible record toward gate supply while omitting an eligible
one is exactly the kind of quiet denominator drift the ledger
exists to prevent. Only hash-bound records whose source marks
them eligible should count toward gate20/gate50.

> **B35 correction (2026-12-28):** monthly counts below mix
> deadline/check bases for S1 (due 2027-02-28, check 2027-03-01);
> consistent deadline-month bucketing is in
> `docs/gate-b-calendar-b35.md`. Historical text preserved below.

## 3. Corrected gate arithmetic (counts/dates only)

Eligible supply due Jan–Jun 2027 is **57**, not 58
(54 prediction-ledger + S1/S3/S4; `Mission003` is eligible but
due 2028-02-29, outside the window; `UK-warmest-2026` check
2027-01-05 remains a scheduled check to execute and report, but
its outcome is not gate-countable):

- Monthly eligible due: Jan 9, Feb 4, Mar 8, Apr 6, May 13,
  Jun 17 = 57. Next eligible deadline **2027-01-06T12:00:00Z**
  (the 2027-01-05 check is the ineligible prior record).
- **gate20**: resolved 0/20. Earliest possible 20th eligible
  resolution is still **2027-03-18** (cumulative eligible due 18
  by 2027-03-15, 20 by 2027-03-18) — but now only with **0**
  voids/ties among the first 20, where B26 allowed ≤1. One void
  pushes the earliest 20th to 2027-03-31 (21 due).
- **gate50**: resolved 0/50. Void buffer within the Jan–Jun 2027
  window is **57 − 50 = 7**, not 8 (4 within the 54 files alone).
  Earliest possible 50th eligible resolution is **2027-06-23**
  (49 due by 2027-06-22, 50 by 2027-06-23), 0 voids assumed —
  one day later than B26's 2027-06-22.
- `Mission003` (due 2028-02-29) is eligible supply beyond the
  window; it does not rescue a Jan–Jun 2027 gate50 shortfall on
  any 2027 timeline.
- S1/S3/S4 still lack comparator probabilities and tie/void
  rules in their source schema. Before any of them resolves, an
  owner decision must fix how they score against a comparator
  (or exclude them from comparator gates) — defined **before**
  outcomes are known, never reconstructed after. Transcribing
  them into the prediction ledger now would mint new hashes and
  a new `lockedAt`; it must not be backdated or represented as
  the original lock.

## 4. Limits and undo

- Inventory proves chain integrity and counts as of the files
  read; it proves no prediction accurate, no check executed, no
  gate met. The hash chain remains unanchored (owner decision A7
  pending), so it is tamper-evident only against the recorded
  head prefix above.
- The prior-ledger recomputation used workspace code outside the
  repo; the B31 tool deliberately does not parse that schema.
  Unifying the two schemas is a separate, owner-gated decision.
- Correlation caveats in B18/B20/B22/B23 still govern: 57
  eligible due is not 57 independent bets.
- Not pushed, not deployed, nothing published. Undo: revert the
  B31 commit / delete branch `milestone/b31-ledger-inventory`;
  no other file depends on it.
