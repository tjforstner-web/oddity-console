# B52 — Owner-decision deadline/blocker ledger validator

Status: **IMPLEMENTED-UNVERIFIED** (same-model work is not
independent verification; zero VERIFIED rows until independently
checked). Ledger verdict: **BLOCKED**; Gate A **BLOCKED** (A6/A7/
A8/A59 open); Gate B **FAIL/BLOCKED** with the seven B51 blockers
active. Rating **3.8/5** frozen; frozen grader/scoring unchanged;
**resolved N=0**; cohort 51/60; queue 60 pending; labellers
unsecured (owner-blocked). Nothing here decides anything for the
owner, locks, resolves, labels, scores, publishes, deploys,
pushes, contacts or spends: **nothing is resolved**, **nothing is
labelled**, **no labellers are contacted or claimed**, and
**no real content was opened** — every figure is counts/metadata
only, taken from the published B51/B49/B50/A88 accountings and the
owner checklist metadata. Earliest dates are **bounds, not
forecasts**. A consistent ledger is not a gate pass, not accuracy,
not learning and not native intelligence.

## 1. What it cross-checks

`tools/owner-decision-ledger.js` validates one structured ledger
snapshot of **14 items**: the seven Gate B blockers named by B51
(`docs/gate-b-crosscheck-b51.md`) plus the Gate A / owner items
A6 route/React #418, A7 ledger anchoring, A8 physical UAT, A59
browser download, deploy go/no-go, DS-08 option, A92 orphan
prune, A106 JPEG trim, B33/B34 seeds, B37 comparator and
labeller route/pay. DS-08, seeds, B37 and labellers are the same
items as four of the Gate B blockers, so each appears **once**,
mapped by `gateBBlockerId`, never double-counted.

Counts are delegated whole to B51's `crossCheckGateB` (reuse, not
re-derivation): partition **74 = 64** documented + 5 flagged + 4
refused seeds + 1 source-ineligible, eligible 73, resolved N=0,
gate20 buffer 8, gate50 buffer 14; cohort **51/60** included, 3
excluded, 54 intake, 48-minimum met, 9 to target; queue **60
pending**, **57 protected** / 3 unprotected, **expiry candidates
0**, DS-08 threshold 50. Ledger `asOf` must equal the counts
`asOf` (canonical **2026-12-28**), and every blocker B51 names
must be mapped to exactly the ledger item carrying that
`gateBBlockerId`. Count-derived `affectedCount` values (gate
gaps, flagged 5, seeds 4, cohort 9 to target, secured labellers
0, DS-08 net reduction 11) are cross-checked against those
counts; the remaining affected counts are pinned metadata
(A6 7 routes, A7 1 ledger, A8 3 device classes, A59 37 harness
assertions, deploy 1 successor decision, A92 8 files, A106 6,612
bytes).

Each item is classified **owner-only**, **agent-unblocked** or
**time-bound**, carries a deadline or an explicitly empty
deadline list with `deadlineKind: "none"` (an absent deadline is
never invented and silence is never consent), a
consequence-of-no-decision code whose text lives in the tool
registry (never supplied input), and earliest/latest bounds
where known, with `latestBound: null` meaning explicitly
unbounded/unknown.

| Item | Class | Deadline | Earliest / latest bound | Affected |
|---|---|---|---|---|
| `resolved-n-below-gate20` | time-bound | none (explicit) | **2027-03-13** / unbounded | gap 20 |
| `resolved-n-below-gate50` | time-bound | none (explicit) | **2027-06-03** / unbounded | gap 50 |
| `flagged-records-earn-no-gate-n` (B37) | owner-only | strictly before **2027-01-18T15:00:00Z** | — / — | 5 flagged |
| `refused-seeds-earn-no-gate-n` (B33/B34) | owner-only | before **2027-02-28**, **2027-03-17**, **2027-03-17**, **2028-02-29** | — / — | 4 seeds |
| `cohort-below-target` | time-bound | none (explicit) | **2026-12-29** / unbounded | 9 to target |
| `labellers-unsecured` (route/pay) | owner-only | none (explicit) | — / — | 0 secured |
| `queue-ds08-escalated` (DS-08 option) | owner-only | none (explicit) | — / — | net 11 |
| `a6-route-react418` | owner-only | none (explicit) | — / — | 7 routes |
| `a7-ledger-anchoring` | owner-only | none (explicit) | — / — | 1 ledger |
| `a8-physical-uat` | owner-only | none (explicit) | — / — | 3 device classes |
| `a59-browser-download` | owner-only | none (explicit) | — / — | 37 assertions |
| `deploy-go-no-go` | owner-only | none (explicit) | — / — | 1 decision |
| `a92-orphan-prune` | owner-only | none (explicit) | — / — | 8 files |
| `a106-jpeg-trim` | owner-only | none (explicit) | — / — | 6,612 bytes |

Hard clocks: the B37 decision for the first flagged record must
be recorded **strictly before 2027-01-18T15:00:00Z**, after which
only exclusion remains for that record; later per-record B37
deadlines are not in the counts-only record, so that item's
`deadlinesComplete` is `false` rather than guessed. Seed
decisions must precede each seed deadline — **2027-02-28**,
**2027-03-17** twice, **2028-02-29** — after which the
prospective/fixed options die for that seed. The cohort earliest
bound **2026-12-29** is a bound at the daily cap, not a
forecast; gate20 **2027-03-13** and gate50 **2027-06-03** are
earliest bounds under the current documented-only accounting,
also bounds, not forecasts. No other item has a known deadline:
12 of 14 items explicitly have none.

Consequences of no decision are carried per item in the registry
and echoed in the validator output: flagged/seeds earn no gate
N and their options expire as above; labellers unsecured keeps
Gate B FAIL/BLOCKED and the cohort unsealed, with nobody
contacted; the queue stays escalated with expiry candidates 0
unable to clear it; A6 keeps contained React #418 on 7 legacy
routes with the 6 duplicate pairs pinned; A7 leaves the ledger
self-attested with a growing anchoring gap; A8 leaves physical
behaviour UNVERIFIED; A59 stays BLOCKED at 0 assertions run;
deploy silence is not a go; A92's 8 pinned files (894,535 B) and
A106's 6,612 B of JPEG padding ship as-is with nothing deleted
or trimmed.

## 2. Canonical run and verdict

Real read-only run (`node tools/owner-decision-ledger.js
canonical`, current counts, writes nothing): ledger consistent,
verdict **BLOCKED**, Gate A **BLOCKED** (4 Gate A items open),
Gate B **FAIL/BLOCKED** (7 blockers active), rating 3.8/5.
Summary: **14 items, 11 owner-only, 0 agent-unblocked,
3 time-bound, 14 open, 0 decided, 2 with a deadline, 12 explicitly
with no deadline, 0 expired**. The zero is the honest finding:
no remaining item can be closed by an agent alone — every
closure is the owner's decision or the passage of time to a
bound. Next deadline: B37, **2027-01-18T15:00:00Z**, 21 days
from 2026-12-28; earliest seed deadline 62 days out; cohort
earliest bound 1 day out (bound, not a forecast); gate20 bound
75 days, gate50 bound 157 days.

Even a synthetic ledger with every item decided under a
hash-bound owner record and every count cleared earns only
**COUNTS-CONSISTENT-ONLY**, never a pass: counts/metadata cannot
prove label correctness, resolution quality, labeller
independence or physical-device behaviour. Any `claimedVerdict`
containing PASS is refused outright, as is a claimed verdict that
does not equal the derived one, and a `ratingFrozen` other than
3.8/5.

## 3. Input discipline (fail closed)

Input is a strict allowlist of counts, dates, enums, slugs and
one optional hash, checked field by field at every nesting
level. Any other field — claim, label, proposition, text,
passage, grade, source, name, anything — is refused whole and
its value is never echoed; the only arrays are the item list and
each item's deadline list (dates only, ascending, no per-record
content); free text cannot be smuggled through slug fields.
Refused, never silently repaired:

- inconsistent counts, via B51 (partition, cohort, queue,
  protection derivation, labeller shape, gate supply/buffers/
  bound order);
- registry drift: unknown, duplicate or missing items, or any
  change to an item's actor class, deadline kind/list/
  completeness, bounds, affected unit or consequence code —
  including reclassifying an owner-only item as agent-unblocked
  to make the ledger look closable;
- a deadline in the past presented as future (`deadlineState`
  is derived from `asOf`, never asserted; an honestly expired
  open item validates but is flagged expired and the verdict
  stays BLOCKED);
- an item marked decided without an owner-decision record hash
  (64-hex) and `decidedAt`, a decision dated after its deadline
  or after `asOf`, or an open item carrying a decision hash/date;
- an agent-unblocked item with no next milestone, or an
  owner-only/time-bound item naming an agent next milestone;
- counts that cleared an owner blocker with no recorded owner
  decision (flagged or refused seeds at 0, labellers secured, or
  queue below threshold while the corresponding item is still
  open). The converse is not an error: an exclusion decision
  leaves flagged/seed counts in the partition, and a labeller
  route/pay decision precedes anyone being secured;
- inverted bounds, a deadline hidden as `deadlineKind: "none"`,
  a no-deadline item claiming a deadline kind, non-integer or
  negative affected counts, and affected counts that disagree
  with the B51 counts or the pinned metadata.

```
node tools/owner-decision-ledger.js canonical
node tools/owner-decision-ledger.js check <ledger.json>
```

Exit 0 = ledger consistent (the verdict in the output may still
be BLOCKED — exit 0 is never a gate pass); 1 =
refused/inconsistent; 2 = usage/parse. The CLI has no write
mode; ledger/count files are never read except the one named,
and never committed.

## 4. Tests

`tests/b52-owner-decision-ledger.test.js` (synthetic mutation
fixtures only: canonical published counts/metadata, then
mutated): canonical ledger with the exact 14 items, 11/0/3
class split, seven mapped Gate B blockers, deadlines/bounds/
affected counts and next-deadline arithmetic; B51 count
mutations (partition/cohort/queue) refused through delegation;
content/label/claim fields refused at every level without
echoing values and free-text slug violations refused; deadline
in the past presented as future refused and honestly expired
flagged; decided without/with hash, post-deadline and
future-dated decisions; agent-unblocked without a next
milestone and owner-item reclassification; registry drift
(missing/duplicate/unknown item, deadline, consequence, actor,
bounds, seed-date list); cleared-without-decision cross-rules;
PASS claimed verdict refused and an all-decided/all-cleared
synthetic earning only COUNTS-CONSISTENT-ONLY; CLI exit codes
and no-write-mode source scan; this doc's pins.

## 5. Limits and undo

- Ledger consistency proves no prediction accurate, no label
  correct, no labeller independent, no device behaviour and no
  gate met. Bounds say when something *cannot* happen before;
  they assign no rate and no probability. Resolved N, the 3.8/5
  rating and the frozen grader are untouched; nothing is
  resolved, nothing is labelled, nobody is contacted, and no
  owner decision is made or implied by this milestone.
- The registry is a snapshot of the owner items known at
  2026-12-28: a genuinely new owner item, a newly known B37
  per-record deadline, or a changed pinned affected count
  requires a deliberate registry update in the same change, and
  the validator fails closed until then. Consequence text states
  the no-decision consequence at the canonical counts.
- A decision record hash proves only that a hash was supplied in
  the right shape before the deadline; verifying that the record
  behind it is genuinely the owner's stays with the owner's own
  record-keeping, exactly as counts cannot prove labeller
  independence.
- Not pushed, not deployed, nothing published; production
  untouched; zero `site/` change. Undo: revert the B52 commit /
  delete branch `milestone/b52-owner-deadlines`;
  `MILESTONE-REGISTER`, `MORNING_REVIEW` and deploy-prep docs
  were not edited (coordinator integrates).
