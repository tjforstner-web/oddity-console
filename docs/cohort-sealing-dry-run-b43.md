# B43 — Synthetic end-to-end cohort sealing dry run

Status as of **2026-12-28**: real cohort **51/60 included, 3
excluded** (counts only — no claim content was inspected, labelled
or is communicated here); 48-minimum met, **9 to target 60**,
earliest-60 bound 2026-12-29; **resolved predictions N=0**;
independent labellers **unsecured (owner-blocked)**, nobody
contacted, nothing spent; **B6/B3 remain blocked**; Gate B
**FAIL/BLOCKED**; rating **3.8/5** frozen. Nothing here intakes,
labels, scores, publishes or deploys anything real; the frozen
grader is unchanged. Same-model work is **UNVERIFIED**, not
independent verification.

Tool: `tools/cohort-sealing-dry-run.js` — deterministic, offline,
**synthetic-only**. CLI:
`node tools/cohort-sealing-dry-run.js simulate`
(exit 0 only if every scenario matches its expectation; there is
deliberately no file-input mode — synthetic cases are generated
in-code, and the tool reads no files at all).

## Why

B29 (sealing-readiness state machine), B30 (labeller onboarding
dry run) and B13 (human-audit labelling) each exist, but the full
chain had never been walked as one pipeline. The cohort may reach
60 within days; this proves the plumbing integrates **before**
real sealing, so ordering/mechanical failures surface now instead
of at the sealing moment.

## What it walks

1. **Intake counts reach 60 → intake stops.** Synthetic intake
   51 → 60 (B29 agrees: `INTAKE_OPEN_MINIMUM_MET`, 9 to target at
   51); the 61st case is refused, and a batch that would cross
   the cap is refused whole (nothing partially added).
2. **Blind extension check** from aggregate synthetic
   label/subject counts, hashed before any arm output,
   evaluator-held, verdict by B29's own trigger arithmetic.
   Trigger is strict: any label class **< 8** or any subject
   share **> 60%**. Boundaries proven: class exactly 8 and
   subject exactly 36/60 (60%) do **not** trigger; class 7 and
   subject 37/60 do.
3. **Extension never self-authorizes.** Trigger alone, missing
   authorization, authorization bound to the wrong check hash,
   `maxIncluded` 85 (> hard cap **84**), and authorization when
   not triggered are all refused. With a valid owner
   authorization bound to the check hash, intake extends to 72
   and stops again (73rd refused). Freezing while a triggered
   extension is undecided is refused — sealing waits for the
   owner.
4. **Two synthetic labellers label blind.** The B13 packet
   carries no system verdicts (checked structurally); neither
   submission is built from the other's labels; the same person
   in both labeller roles, or a separated-role holder
   (adjudicator/intake/scorer/tuner) labelling, is refused.
5. **Labels sealed** (combined hash over both sealed submissions
   + case-list freeze hash), then **kappa pre-adjudication** via
   B13 assess. Main walk: labeller 2 flips 6 of 60 (2 per class,
   marginals stay 20/20/20) → agreement 54/60 = 0.9, pe = 1/3,
   **kappa = 0.85** exactly, hand-verified in the test.
   Tampering with a sealed label fails hash verification whole.
6. **Adjudication sealed** only after kappa, adjudicator distinct
   from both labellers (6 disagreements resolved synthetically).
7. **Arm gating:** arm outputs are refused before label sealing,
   refused again after label sealing/kappa but before
   adjudication sealing, and released (synthetic counts only)
   only after adjudication sealing — cross-checked through B29's
   sealing-order validation (`SEALED_READY_FOR_ARMS`).
8. **Fail-closed discipline:** out-of-order stage calls, weakened
   bars via config (stop/floor/cap/kappa fields), content-bearing
   config or intake fields (claim/passage/labels/arm outputs),
   and non-synthetic intake are all refused, never repaired.

Output is counts, hashes, kappa arithmetic and scenario verdicts
only; synthetic claim/passage fixture strings stay in memory and
never appear in the report (asserted in tests).

## What this does NOT prove

This is a **synthetic plumbing proof only**. It proves **no human
skill**, no labeller independence (personas are constructed on the
owner side; blindness here is structural, not behavioural), no
accuracy and no learning. The real cohort is untouched; no real
claim was read, labelled, scored or run through any arm.
Labellers remain unsecured, **B6/B3 remain blocked**, resolved
N=0, Gate B stays FAIL/BLOCKED, and this **cannot move the
3.8/5 rating**. Seal-hash anchoring to an external receipt (A7)
is order-checked, not performed.

Real sealing still needs, in order: the cohort reaching 60 under
the frozen eligibility rule; the evaluator-held blind extension
check on real aggregate counts; an owner decision if triggered;
two secured independent labellers plus a distinct adjudicator;
then the exact stage order this dry run exercised.
