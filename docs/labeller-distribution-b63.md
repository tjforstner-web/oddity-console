# B63 — Synthetic labeller packet distribution / receipt dry run

Status as of **2026-12-28**: **Gate B FAIL/BLOCKED**. Cohort
**51/60 included, 3 excluded**, queue **60** (counts only — no
claim content was inspected); **resolved predictions N=0**;
independent labellers **unsecured** (owner route/pay decision
pending), nobody has been contacted, nothing spent, **no real
packet created**; rating **3.8/5 frozen**; frozen grader
unchanged. Best verdict **SYNTHETIC-ONLY**; `verified`,
`independenceProven`, `labellersSecured`, `gatePass` and
`ratingChange` are pinned false. Same-model work is
IMPLEMENTED-UNVERIFIED, not independent verification. Nothing
here recruits, contacts, pays, labels, publishes or deploys.

Tool: `tools/labeller-distribution-dry-run.js` — pure,
deterministic, offline, synthetic-only. CLI:
`node tools/labeller-distribution-dry-run.js simulate`
(exit 0 only if all 35 scenarios match their pre-stated
expectations; there is deliberately no file-input mode —
synthetic packets are generated in-code and the tool reads no
files at all).

## Why this milestone

B13 (labelling mechanism), B14/B17 (recruitment packet, async
runbook), B30 (labeller onboarding dry run), B43 (cohort
sealing dry run) and B61 (cohort arm-execution dry run) exist,
but the **distribution step between sealing and labelling** had
never been rehearsed: a sealed packet manifest becomes two
per-labeller blind variants, is dispatched, acknowledged,
returned by a deadline — or voided and replaced. That is where
a variant quietly carrying labels/arms/grades, both labellers
receiving the identical case order, a dispatch with no
acknowledgement chain, an overdue packet silently substituted,
or a replacement engaged after partial labels came back would
corrupt a real Gate B read before labelling even starts. B63
validates that step now, fail-closed, on synthetic packets, so
mechanical failures surface before any human is recruited.

## What it validates

- **Sealed packet manifest, hashes/counts only.** Case count
  inside the cohort frame (48–84; floor refused even resealed),
  `caseSetHash` and `manifestHash` recomputed. Any
  content-bearing field (claim/passage/labels/arms/grades/…)
  anywhere in the packet is refused whole, value never echoed.
- **Exactly two labellers + distinct adjudicator**, all pairwise
  distinct from intake/scorer/tuner/owner. Role collisions are
  refused even resealed.
- **Per-labeller blind variants.** Case order is shuffled per
  labeller by a recorded seed; `seedHash` binds the seed and
  the owner-side validator recomputes the shuffle from it, so a
  tampered order is refused even fully resealed. Same case set
  is proven by `caseSetHash` equality with the manifest.
  Orders must differ between labellers and from the canonical
  order; `blind=true`, `includesLabels/Arms/Grades=false` are
  floors — weakened blindness is refused even resealed.
- **Dispatch receipt + acknowledgement hash chain.** Events are
  seq-contiguous, timestamp-monotonic, `prevHash`-chained from
  the manifest hash, every `eventHash` recomputed. An
  acknowledgement must bind the exact dispatch receipt hash;
  return requires prior acknowledgement and exactly the full
  case count plus a sealed submission hash (hash only — labels
  never enter this record). A short return is a partial return,
  never silently completed.
- **Return deadline + overdue surfacing, never
  auto-substitute.** Dispatch carries an ack deadline (1h–72h
  window) and a return deadline (48h–14d window); weakened
  windows are refused even resealed. An active packet past its
  return deadline at `asOf` surfaces as
  `OVERDUE_ESCALATE_OWNER`; the `autoSubstituteOnOverdue`
  policy floor cannot be weakened.
- **Replacement protocol** (stricter than B14 §6, per B63
  spec): replacement is allowed **only before any labels
  returned** — a partial return by the departing labeller, or a
  full return by the other labeller, makes void/replacement
  refused/escalated to the owner. The prior packet must be
  voided and accounted (reason code, owner authorization hash,
  `packetAccounted=true`, zero labels at void) and the
  replacement — a fresh person distinct from every role —
  receives a **fresh blind packet** (new seed, new order, same
  case set). Reusing the voided packet, seed, order or person
  is refused.
- **Exact partition accounting:** `dispatched = returned +
  voided + active`, with acknowledged/overdue counted exactly.
  A claimed partition that disagrees yields
  `FAIL-DISCREPANCY` with both numbers, never hidden.

Hand-verified fixtures (independent recomputation in the test,
via `node:crypto` over manually built canonical strings):
seed `b63-synthetic-seed-one` → seedHash
`75a897ac…b4b116`; 60-case set → caseSetHash `b17dd77c…e2bb4e8b`
(identical for manifest and both variants); that seed's shuffle
starts `case-052, case-039, case-009` with orderHash
`2e126a9c…cb596f74`. Partition hand-checks: happy walk
dispatched 2 = returned 2 + voided 0 + active 0; replacement
walk dispatched 3 = returned 2 + voided 1 + active 0,
acknowledged 3.

## Limits — what this is not

- **Synthetic mechanism only.** No real packet was created,
  nobody was contacted, and no labeller is secured. This proves
  distribution/receipt mechanics and arithmetic; it proves
  nothing about human labelling skill or independence.
  Identity/humanity/independence of any future real labeller
  remain caller-asserted.
- The seed is recorded owner-side so the shuffle can be
  recomputed. A consistent rewrite of the whole packet
  including the manifest anchor is undetectable inside one
  packet — external anchoring (A7) remains an owner decision
  and is not performed here.
- Overdue surfacing is as-of the packet timestamp; real
  delivery/acknowledgement evidence depends on the owner's
  chosen channel (B14/B17), which is undecided.
- Gate B stays blocked on the same owner decisions: secure two
  independent labellers + a distinct adjudicator (route/pay),
  cohort to 60 and seal, anchoring method. Resolved N=0 and
  the 3.8/5 rating are untouched; this cannot move them.

Undo: revert the B63 commit / delete branch
`milestone/b63-labeller-distribution`; no other file depends
on it.
