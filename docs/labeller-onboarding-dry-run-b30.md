# B30 — Labeller onboarding dry run (SYNTHETIC, Gate B readiness)

Status as of **2026-12-27**: **Gate B NOT ready** (fail/blocked).
Cohort **51/60 included, 3 excluded** (counts only — no claim
content was inspected); **58 eligible locked predictions, resolved
N=0**; labellers **unsecured (owner-blocked)**, nobody has been
contacted; rating **3.8/5 frozen**; frozen grader unchanged.
Nothing here recruits, contacts, pays, labels real cases, publishes
or deploys. Same-model work is not independent verification.

## Why this milestone

B13 (labelling mechanism), B14/B17 (recruitment packet, async
runbook, burned 12-case practice set with sealed key and
pre-registered pass bar) and B29 (cohort sealing) all exist, but the
owner workflow connecting them had never been exercised end to end.
The first real candidate would have been the first test of practice
scoring, pass-bar arithmetic, the kappa assess step, adjudication
ordering and final import. B30 runs that whole path now, offline,
on synthetic personas, so mechanical failures surface before any
human is recruited — the only Gate B step honestly doable while
labellers are owner-blocked.

Tool: `tools/labeller-onboarding-dry-run.js` — pure, deterministic,
offline.

- `node tools/labeller-onboarding-dry-run.js simulate` — the full
  synthetic dry run (exit 0 only if all 20 scenarios match their
  pre-stated expectations).
- `node tools/labeller-onboarding-dry-run.js score-practice
  <submission.json> [--rationale-check pass|fail|pending]` —
  owner-only scoring of one sealed practice submission against the
  sealed B17 key (exit 0 PASS, 1 FAIL/pending, 2 refusal). Output
  is aggregates only — correct count, per-class counts, rationale
  presence — never expected labels or per-case correctness, so the
  output cannot leak the key if shared.

## What the dry run proves (mechanism only)

Practice stage (burned B17 set, bar ≥10/12 and ≥3 of 4 per class):

| Synthetic persona | Result |
|---|---|
| Perfect labels | PASS 12/12 (4/4 per class) |
| One flip in each of two classes | PASS 10/12 (3/3/4) |
| Two flips in one class | FAIL 10/12 (uncertain 2/4 — per-class gate bites independently) |
| All one label | FAIL 4/12 |
| Perfect labels, empty rationales | FAIL 12/12 (rationale presence required) |
| Perfect, rationale read not yet done | PENDING_OWNER_RATIONALE_REVIEW (counts alone never pass) |

Onboarding gate: only a practice PASS (counts **and** the owner's
rationale read) is eligible for an audit packet; FAIL, pending and
unscored candidates are blocked, not waved through.

Audit stage (24 invented synthetic cases, system verdicts balanced
8/8/8, through the real B13 `assessLabellers`/`importLabels`):
labeller A swaps one supported/contradicted pair against the
system, labeller B cycle-flips one case of each class away from A.
Hand arithmetic: agreement 21/24 = 0.875, both marginals 8/8/8 so
pe = 1/3, **kappa = 0.8125**, 3 disagreements, no conditional cap;
adjudicator resolves the 3, final errors 2/24 with Wilson 95%
interval. Low-kappa (kappa = 0) and single-category (kappa null)
personas both trip the conditional cap, as the protocol requires.

Refusal modes, all fail-closed: tampered practice submission
(hash mismatch), edited answer key (answersHash mismatch),
**weakened pass bar refused even with a recomputed answersHash**
(the 10/12 + ≥3/class floor is enforced by the tool, so the bar
cannot be lowered after seeing a score by editing the key file),
same labeller twice, adjudicator = labeller, adjudicator predating
the labellers, and out-of-order stages (adjudicator engaged before
kappa recorded; anchoring is stage-checked, not performed — A7
remains an owner decision). The full 11-stage order (screening →
practice → export → anchor → both labellers sealed → kappa →
adjudicator → import) validates mechanically.

## Limits — what this is not

- **Synthetic personas are derived from the sealed key / synthetic
  coordinator record on the owner side.** A perfect synthetic score
  proves scoring and kappa arithmetic and plumbing; it proves
  nothing about whether any human can label, and nothing about
  independence. No persona is a labeller; labellers remain
  unsecured and nobody was contacted.
- Practice cases are **burned for evaluation**: screening only,
  never audit evidence, never a rating input, single-cohort (a
  future recruitment round needs a fresh practice set, B17). The
  24 audit cases are invented for this dry run, not cohort cases;
  no cohort/queue content was read.
- Rationale *quality* (cites the passages, not outside knowledge)
  is the owner's read; the tool checks presence only and never
  auto-passes it. Identity/humanity/independence remain
  caller-asserted attestations.
- Gate B stays blocked on the same owner decisions: secure two
  independent labellers + a distinct adjudicator (B14/B17 packets
  ready), choose the anchoring method (A7), cohort to 60 and seal
  (B29). Resolved N=0 and the 3.8/5 rating are untouched.

Undo: revert the B30 commit / delete branch
`milestone/b30-labeller-dry-run`; no other file depends on it.
