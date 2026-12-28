# B41 — Prediction cluster/concentration audit (counts/metadata only)

Status: **IMPLEMENTED-UNVERIFIED** (same-model work; same-model
agreement is not independent verification). Rating remains **3.8/5
frozen**; frozen grader/scoring unchanged. Nothing here locks,
resolves, scores, publishes, deploys or pushes, and no owner
decision is made or recorded. This doc carries counts and labels
only — no proposition or claim content; real ledger records stay
workspace-only and hash-bound records are never edited.

**Concentration metrics describe supply composition only. They do
NOT establish independence, accuracy, beating a comparator, or
gate passage.** Voids/ties never inflate supply or resolved N;
**resolved N=0**; locked != resolved != independent.

## 1. Method

`tools/prediction-cluster-audit.js` (pure, read-only, deterministic,
fail-closed) strips every record to metadata before computing:
id, dates, status/outcome/resolution, eligibility category/flags,
comparator probability/documented flag, subject/domain label,
declared cluster label (`correlationCluster`/`cluster`/`clusterId`/
`correlationGroup`) and declared correlation links
(`correlationLinks`/`linkedIds`/`correlatedWith`). Classification
and partition arithmetic are delegated to `tools/gate-b-calendar.js`
(B35/B40); the B36 flagged comparator-0.50 set is supplied
explicitly and pinned (`--expect-flagged 5`), never re-derived.
Two sets are audited: **documented scorable** (scorable minus
flagged, all deadlines) and **Option A supply** (B37 Option A:
documented scorable due Jan–Jun 2027 UTC, void/tie excluded).
Per set: counts by subject/domain and by due-month (deadline
month, UTC), largest-label share, Herfindahl index
HHI = sum(share^2), and effective number 1/HHI. Declared-cluster
concentration is computed only under complete cluster labelling;
declared-link components only when a link field exists. Absent
fields report **unknown** (null), never zero-by-assumption and
never inferred from subject labels or text. Internal arithmetic
(partition sums, count sums, HHI bounds, 1/HHI, component sums,
Option A <= documented) is asserted before any report is emitted;
inconsistency refuses with no partial output.

Caps cited are the **B19 draft proposals only**
(`docs/replication-preregistration-b19.md`, DRAFT — NOT APPROVED,
**proposed-not-approved**): no correlated cluster above 25% of
resolved N; no domain above 50% of N. They apply to the resolved
set, which is empty (resolved N=0), so locked-set shares below
are descriptive only — neither cap compliance nor cap breach is
asserted.

## 2. Real counts (read-only run, 2026-12-28)

Run over the seven workspace prediction-ledger tranche files
(69-record chain) plus the 5-record resolution ledger, B36
flagged ids supplied explicitly, snapshot at run time
2026-12-28T06:23:08Z. Ledger files were opened read-only; their
SHA-256 hashes were verified unchanged after the run and no real
ledger data is committed.

Partition reconciles with B40: **74 = 64 documented scorable +
5 flagged comparator-0.50 + 4 refused-undecided seeds + 1
source-ineligible** (owner-excluded 0); eligible 73; resolved
N=0; void/tie N=0. Documented scorable and Option A supply are
the same 64 records today (0 documented outside Jan–Jun 2027,
0 void/tie in window), so both sets report identically:

| Subject/domain label | Count | Share |
|---|---|---|
| sports | 15 | 23.4% |
| culture | 9 | 14.1% |
| politics | 9 | 14.1% |
| technology | 8 | 12.5% |
| money | 7 | 10.9% |
| health | 5 | 7.8% |
| science | 5 | 7.8% |
| business | 4 | 6.3% |
| economy | 2 | 3.1% |

9 distinct labels, 0 unknown. Largest label sports 15/64
(23.4%). Subject/domain **HHI 0.139160**, effective number of
labels **7.19**. Due-month counts Jan–Jun 2027: 7, 10, 11, 6,
13, 17 (reconciles with B40 Option A monthly); largest month
2027-06, 17/64 (26.6%); due-month **HHI 0.186523**, effective
number **5.36**. Eligibility category within both sets:
scorable 64.

## 3. What is unknown — the honest part

- **Declared clusters: unknown.** 0/64 records carry any cluster
  label field, so cluster HHI, largest-cluster share and
  cluster-adjusted effective N are **not stated**. Subject labels
  are not clusters: 15 sports-labelled records are not thereby
  one correlated cluster, and 9 culture-labelled records are not
  thereby independent.
- **Declared correlation links: unknown.** 0/64 records carry a
  correlation-link field, so declared link count and connected
  components are null — not zero. The lock docs (B16–B39) declare
  pairwise/cluster links in prose (shared tournaments, ceremonies,
  AI-race, launch-cadence, FDA-review and earnings factors), but
  that prose is not metadata and this audit does not parse it.
  Until links/clusters are declared in a machine-readable sidecar
  (without editing hash-bound records), independence cannot be
  audited from the ledger alone.
- **Macro share: unknown from metadata.** No subject/domain/
  cluster label says "macro" (macro-adjacent labels present are
  money 7 and economy 2, which are not the prose macro cluster).
  The lock docs declare a cumulative macro cluster of 11/73
  locked (B39 doc, 15.1% of eligible locked); that figure is
  **cited, not recomputed**, its denominator is eligible locked
  (not the 64 documented/Option A set), and it is not compared
  against the proposed cap as compliance.
- **Sports vs proposed cap:** sports subject share 15/64
  (23.4%) sits at-or-below the B19 proposed 25% cluster cap, and
  the largest subject share sits below the proposed 50% domain
  cap — both **proposed-not-approved**, cluster/resolved-set
  caps compared against a subject label on the locked set for
  description only. Gate reporting must recompute shares on the
  resolved set; with resolved N=0 there is nothing to comply
  with yet. Note the margin is thin: on a resolved set smaller
  than the locked set, the same 15 sports records could exceed
  25% if sports resolves disproportionately early.

## 4. Tests

`tests/b41-cluster-audit.test.js` (9 tests, synthetic metadata
fixtures only): hand-checked HHI/effective-N (4/2/2 of 8 ->
HHI 0.375, effective 2.666667; uniform and single-label bounds);
documented vs Option A set construction (flagged, seeds,
source-ineligible, void-in-window and outside-window excluded);
unknown cluster/correlation/macro reporting; declared-link
components with dedupe and partial coverage; declared-cluster
complete (HHI 5/9) vs partial; unknown-subject bucket;
counts-only pin (no proposition/rule text in output); fail-closed
arithmetic refusals (partition, count-sum, HHI, Option A >
documented) and input refusals (bad flagged set, unknown/self
links, conflicting labels, duplicates); determinism and
non-mutation. Full-suite and release-audit results are in the
milestone report / commit message.

## 5. Limits and undo

- Supply composition is not independence, accuracy or readiness:
  this audit executes no check, secures no labeller, meets no
  gate and moves no rating (3.8/5 frozen, resolved N=0). Gate B
  stays FAIL/BLOCKED on cohort completion, executed resolutions
  beating documented comparators, and independent labelling.
- The tool trusts supplied metadata classification and the
  supplied B36 flagged set; run B36 provenance, B37 sidecar (once
  a decision exists), B40 supply and this audit together for a
  gate report.
- Recommended follow-up (owner decision, not done here): a
  machine-readable cluster/link sidecar declared from the lock
  docs' prose, so cluster concentration and components become
  auditable instead of unknown. Hash-bound records must not be
  edited to add these fields.
- Not pushed, not deployed, nothing published.
  `MILESTONE-REGISTER.md` and `MORNING_REVIEW` were not edited
  (coordinator integrates). Undo: revert the B41 commit / delete
  branch `milestone/b41-cluster-audit`.
