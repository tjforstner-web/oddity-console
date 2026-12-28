# B42 — Declared-cluster metadata sidecar validator (no real sidecar)

Status: **IMPLEMENTED-UNVERIFIED** (same-model work; same-model
agreement is not independent verification). Rating remains **3.8/5
frozen**; frozen grader/scoring unchanged; resolved N=0; Gate B
stays FAIL/BLOCKED. Nothing here locks, resolves, scores,
publishes or deploys, and no owner decision is made or recorded.
This doc carries counts, codes and schema only — no proposition or
claim content.

**No real sidecar exists, and none is created here.** B41
(`docs/prediction-cluster-audit-b41.md`) found declared clusters
and correlation links **UNKNOWN** — 0/64 documented-scorable
records carry cluster/link metadata (not zero, never inferred from
subject labels or prose), subject HHI 0.139160, due-month HHI
0.186523, macro share unknown from metadata. Assigning clusters to
real records is an owner/integrator decision: a classification
written now would be retrospective, and presenting it as a
declared-at-lock cluster would be post-hoc classification dressed
as prospective. This milestone builds only the validator a future
sidecar must pass, following the B37 comparator-sidecar pattern
(`tools/comparator-sidecar-attestation.js`). Until a real sidecar
is declared and passes, the B41 UNKNOWN stands exactly as
reported.

## 1. Why a sidecar

Hash-bound ledger records are never edited: inserting cluster
fields into a locked record would break its hash chain and rewrite
lock-time history. A declaration therefore lives outside the
ledger, in a sidecar file that binds to each record by id (and,
optionally but recommended, by full record hash) and states, per
record: cluster id, correlation links (record ids), macro flag,
declared-at timestamp, basis, and declarer role. The sidecar
stays workspace-only until the owner/integrator decides otherwise;
only its canonical SHA-256 and counts belong in any register.

## 2. Schema (`cluster-metadata-sidecar-v1`)

```json
{
  "schema": "cluster-metadata-sidecar-v1",
  "declarations": [
    {
      "recordId": "<record id>",
      "recordHash": "<full 64-hex record hash, optional>",
      "clusterId": "<lowercase slug>",
      "correlationLinks": ["<record id>", "..."],
      "macro": false,
      "declaredAt": "<strict ISO instant>",
      "basis": "prospective-at-lock | retrospective-disclosed",
      "declarerRole": "owner | integrator | agent"
    }
  ]
}
```

Strict schema: unknown fields anywhere are refused. Override
fields — `probability`, `comparator*`, `outcome`, `resolution`,
`status`, `eligible`, `scorable`, `gateCountable`, subject/domain,
proposition/claim text, dates — are refused with a specific
`declaration-override-field` code: a cluster sidecar can never
smuggle a probability, comparator, outcome or gate-countability
change past the ledger. Free-text rationale is also refused;
reasoning belongs in the lock docs and the register, not in a
machine-readable declaration, and no claim text is ever read into
the computation, printed or returned (record files are stripped
to id/`lockedAt`/`deadline`/`hash` on read).

## 3. Fail-closed rules

- **Identity:** unknown record ids and duplicate declarations
  refused; duplicate ids in the supplied record universe refuse
  the whole run. `--expect-records N` pins the universe size.
- **Links:** self-links, dangling links (unknown target), links
  to known-but-undeclared records, duplicate links within an
  entry, and cross-cluster links are refused. A cross-cluster
  link contradicts the cluster partition — merge the clusters or
  drop the link; the validator never merges silently.
  **Asymmetric links are refused**, not flagged-only and never
  silently symmetrized: correlation is symmetric, so A→B without
  B→A is an inconsistent declaration, and inventing the
  reciprocal edge would fabricate a declaration B never made.
  An empty `correlationLinks: []` is a declaration of no links;
  a missing field is refused (absent ≠ none).
- **Cluster ids:** lowercase slugs only. Reserved ids `unknown`,
  `none`, `independent`, `uncorrelated` are refused — absence of
  a cluster is UNKNOWN coverage, never a label asserting
  independence. A declared singleton uses its own cluster id.
  `clusterId: "macro"` with `macro: false` is inconsistent and
  refused; `macro: true` under another cluster id is allowed
  (the macro flag is an overlay dimension). `macro` must be a
  boolean; there is no "unknown" macro value inside a
  declaration — unknown macro is exactly the uncovered remainder.
- **Basis and timing:** `declaredAt` must be a strict ISO
  instant, not future-dated relative to `now`, and strictly
  before the record deadline where deadline metadata is supplied
  (classification at/after deadline could be outcome-informed).
  `prospective-at-lock` additionally requires `lockedAt`
  metadata and `declaredAt <= lockedAt`: a prospective claim
  without lock-time evidence is refused, never accepted on trust
  and never silently downgraded. `retrospective-disclosed`
  requires `declaredAt > lockedAt` where `lockedAt` is supplied
  (an at/before-lock timestamp mislabels the basis); where
  `lockedAt` is absent the ordering is counted
  ordering-unknown and the declaration stays retrospective — it
  is never upgraded. Output separates the bases
  (`byBasis`, `basisSummary` all-prospective /
  all-retrospective-disclosed / mixed), so a retrospective
  classification can never be reported as prospective.
- **Binding:** a supplied `recordHash` must be well-formed and
  match supplied record metadata; unverifiable or mismatched
  hashes are refused. Hash-bound vs id-only declarations are
  counted; `--require-record-hash` refuses id-only declarations.
  A real sidecar should be hash-bound and its canonical SHA-256
  anchored in the register at declaration time — `declaredAt`
  alone is self-asserted.
- **Coverage:** incomplete coverage is reported as an **UNKNOWN
  remainder** (`coverage.status: "partial-unknown"`,
  uncovered-unknown count and ids, cluster HHI / largest-cluster
  share / macro share all null), never as zero clusters, zero
  links or zero macro — the B41 rule. Declared-cluster counts
  are shown, but concentration is stated only under complete
  coverage. Form-valid partial coverage is `ok: true` as form
  only; it is not gate-usable concentration evidence.
  `--require-complete` makes incomplete coverage `ok: false`.
  An empty `declarations` array is refused outright.

## 4. Validator

```
node tools/cluster-metadata-sidecar.js \
  --sidecar <sidecar.json> [--expect-records N] \
  [--require-complete] [--require-record-hash] [--now <ISO>] \
  <records.json> [more...]
```

Exit 0 only when `ok: true`; exit 1 on refusal or any finding.
Output is counts-only: coverage status, valid/refused counts,
declared cluster histogram, HHI/largest share and macro share
(complete coverage only, else null), directed/undirected link
counts, asymmetric-link count, basis/role histograms, binding
strength, ordering-unknown count, covered and uncovered-unknown
ids, refused ids with finding codes, and the sidecar canonical
SHA-256. The tool only reads; it writes nothing and makes no
network calls.

## 5. What a passing sidecar would and would not prove

It would prove structural form: known/unique ids, symmetric
non-dangling links, consistent macro flags, basis/timestamp
ordering against supplied metadata, strict schema. It would
**not** prove a cluster assignment is true, that linked records
really are correlated, that unlinked records are independent, or
that a prospective declaration really was made at lock time
without an external timestamp anchor. It awards no gate credit
and no cap compliance: the B19 caps (no correlated cluster above
25% of resolved N, no domain above 50%) remain
**proposed-not-approved** and apply to the resolved set, which is
empty (resolved N=0). A complete retrospective sidecar would let
B41-style concentration be computed over declared clusters
labelled retrospective-disclosed — descriptive accounting, still
not independence, accuracy, or gate passage.

## 6. Tests, limits, undo

`tests/b42-cluster-sidecar.test.js` (9 tests, synthetic records
and sidecars only): complete retrospective validation with
hand-checked HHI/macro share; UNKNOWN-remainder partial coverage
and `--require-complete`; unknown/duplicate/override/reserved-id
refusals; self/dangling/duplicate/cross-cluster/asymmetric link
refusals; prospective vs retrospective basis/timing ordering
(including mislabelled bases); missing lock-time metadata
(prospective refused, retrospective counted ordering-unknown,
never upgraded); hash-binding strength; file input stripping
claim text; malformed-input refusal; no-text-echo and determinism
pins. Full-suite and release-audit results are in the milestone
report / commit message.

Limits: form, not truth (above). The validator trusts supplied
record metadata (ids, dates, hashes); run it alongside B36/B37/
B40/B41 for any gate report, never alone. No real sidecar was
created, no real record was classified, and B41's UNKNOWN is
unchanged by this milestone. Not pushed, not deployed, nothing
published. `MILESTONE-REGISTER.md` and deploy-prep were not
edited (integrator owns). Undo: delete worktree/branch
`milestone/b42-cluster-sidecar`.
