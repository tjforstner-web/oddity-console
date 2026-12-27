# Independent labelling — async runbook and labeller routes (Milestone B17)

Status: **prep only.** No labellers are secured, nobody has been contacted,
nothing has been sent, and no spending is authorized by this document.
**B6 remains BLOCKED (owner)** until two independent human labellers plus a
third distinct human adjudicator are actually secured and the B14 packet is
completed; the anchoring method (**A7**) remains an owner decision;
rating remains 3.8/5. This runbook exists to make securing labellers a small,
asynchronous, owner-run task instead of a research project — legitimate
ways *around the friction* of the B6 blocker, never around independence
itself. It operates the existing mechanism (`site/assets/human-audit-labelling.js`,
B13) and owner panel (`site/assets/human-audit-ui.js`, A31) and the B14
recruitment/anchoring packet
(`docs/independent-labelling-recruitment-anchoring-packet.md`); where this
runbook and B14 overlap, B14's blindness and anchoring rules govern.

Shortcuts that are **not** routes, however convenient: the owner labelling
their own audit; agents, AI tools or same-model reviewers as labellers;
briefing a friend on the desired result; paying per label, per agreement
with the system, or per agreement between labellers; a platform that routes
work to AI or undisclosed subcontractors; reusing practice or benchmark
cases as audit evidence; lowering the screening bar after seeing a score.
Any of these voids the independence the labels exist to prove.

## 1. Practice / calibration set (screening, burned)

- Candidate-facing file: `docs/independent-labelling-practice-packet.json`.
  It is labelled PRACTICE in the file itself, wraps a standard B13 blind
  packet (so the A31 panel can generate its template and seal its
  submission exactly like an audit packet), and contains 12
  already-resolved public claims, each with two evidence passages. The
  passages are paraphrases of the public record, marked as paraphrases in
  every locator — they are not verbatim quotations, and the source/URL is
  the resolution authority for the owner's check.
- Owner-only file: `docs/independent-labelling-practice-answers.sealed.json`.
  **Never send the sealed answers to a candidate.** It holds the expected
  label, the skill each case tests, the public-record resolution, and why
  the passages give that label, bound to the packet by `packetHash` and
  sealed by `answersHash` (sha256 over the canonical unsigned record,
  prefix `b17-practice-answers:`), so the key cannot be quietly edited
  after a candidate is scored without the hash changing. The answer key is
  deliberately **not** hashed inside the candidate packet: with 12 cases
  and 3 labels, a candidate could brute-force a packet-carried answer hash.
- The set is **burned for evaluation**: practice labels are screening
  evidence only, never audit evidence, never a rating input, and these
  claims must never enter an audit sample, cohort or benchmark. It is
  balanced 4 supported / 4 contradicted / 4 uncertain, so labelling
  everything one way scores 4/12 and fails. The uncertain cases are the
  point of the exercise: insufficient quantity, conflicting estimates, and
  scope traps (tallest *of its time* is not tallest *ever*) where outside
  knowledge would give a different answer than the passages do.
- Pre-registered pass bar (in the sealed file, fixed before any candidate
  is scored): at least **10/12** exact labels, at least **3 of 4** in each
  label class, and every rationale citing the passages shown rather than
  outside knowledge. Do not lower the bar after seeing a score. A
  candidate who misses it is thanked and not used; definitions are not
  loosened to fit a labeller (B14 §2).
- Honest limit: the practice packet and its sealed answers live in this
  repo. A candidate who has read either file, or who is given the answers,
  is no longer screened by this set — ask about prior exposure in the
  conflict-of-interest screen (§4), send practice individually with a
  short return window, discuss only definition *types* after scoring
  (never hand over the sealed file), and treat the set as single-cohort:
  a future recruitment round needs a fresh practice set. Practice success
  proves only that a candidate can apply the frozen definitions to
  resolved claims; it proves nothing about their independence, which the
  screen and the blind workflow exist to establish.

## 2. Fallback routes, ranked

Ranking is by independence-per-owner-effort for a three-person task (two
labellers, one adjudicator). Routes may be mixed — labellers from
different routes collude less easily than labellers from the same circle —
and the adjudicator should be the most independent of the three. If a
route cannot produce eligible people, move to the next route; never lower
the eligibility bar to make a route work.

### Route 1 — Owner network (warm introductions, arm's length)

Ask people the owner already knows *of* — former colleagues, professional
contacts, community members — for introductions to careful readers who are
**not** close to the owner and have no stake in ApexVoidX. Fastest and
cheapest route, and identity is easiest to establish.

Independence risks: the highest social-conflict risk of the three routes.
A friend may label to please, may already have seen ApexVoidX outputs or
heard the owner discuss cases, and may talk to the other labeller if both
come from the same circle. Mitigations: no close personal/professional
relationships (B14 §1); recruit through one introduction step where
possible; labellers from different circles who do not know each other;
full conflict-of-interest screen (§4) with borderline cases rejected;
pseudonymous IDs; never tell any candidate what result is hoped for,
what the system concluded, or who else is labelling.

### Route 2 — Academic / community

University research-methods or statistics communities, library and
citizen-science groups, professional associations, and similar pools of
careful readers with no connection to the owner. Slowest route (weeks,
not days) but the strongest default independence, and a natural home for
the adjudicator.

Independence risks: institutional permission and ethics rules may apply
(especially if students are recruited through an instructor — participation
must be voluntary, never tied to grades or course credit in a way that
coerces, and any institutional approval the institution requires is the
owner's to obtain before approaching anyone); a research group may want
co-authorship or data access that conflicts with blindness/confidentiality;
community members may know each other. Mitigations: approach through the
community's own public channel with the owner's approved text; state
voluntariness, pseudonymity and confidentiality up front; screen for
prior exposure and mutual acquaintance exactly as in Route 1; agree in
writing what may be published (aggregate kappa/error rate, pseudonymous
IDs) before any packet exists.

### Route 3 — Paid labelling / research-participant platform (owner spend decision)

A commercial platform that supplies verified human participants for
asynchronous tasks. Fastest to scale and the only route that does not
depend on the owner's network, but it costs money: **any platform, fee or
amount is an owner spend decision, approved before anything is offered**,
and no platform is selected or contacted by this milestone.

Independence risks: the highest mechanism risk. Some platforms route work
to AI, bots or undisclosed subcontractors; participant pools can include
professional survey-takers who rush; platform quality scores measure
platform tasks, not these definitions; packet confidentiality depends on
platform terms; identity is platform-asserted. Mitigations: use only a
platform whose terms guarantee human participants, prohibit AI
subcontracting, and allow the confidentiality/blindness conditions; the
B17 practice set is the screening gate regardless of platform scores;
pay for completed independent work including "uncertain" labels, never
per agreement; keep the packet off any public task listing that would
expose cases; verify the returned templates seal cleanly in the A31 panel
before releasing payment, without editing labels owner-side.

## 3. Payment-free versus paid (owner decision)

| Option | What it looks like | Risks / notes |
|---|---|---|
| Payment-free (volunteer) | Careful readers give ~1-2 hours as a favour or for the interest; owner thanks them, shares aggregate results when published | Reciprocity bias in Route 1; higher dropout; screening burden must stay small and disclosed; never let gratitude become a hint about desired labels |
| Flat honorarium | Fixed amount per person for the full task (practice + audit packet), agreed in writing before work starts | Owner spend decision; pay even if labels are all "uncertain" or disagree with the system; decide in advance whether screened-out practice time is paid |
| Hourly | Owner-chosen rate × logged time, capped in advance | Time is self-reported; cap and rounding agreed up front; same not-contingent rule |
| Platform fee + participant pay | Route 3 total cost quoted by the platform | Owner spend decision; check what the fee buys (identity checks, replacement on dropout) and what it does not (independence, definition skill) |

Budget arithmetic (no rate is recommended here; the owner picks the rate):
total time ≈ 3 people × (practice 0.5 h + audit packet per §5) + adjudicator
reserve, plus platform fees if Route 3. Compensation must not be contingent
on which labels are given, agreement with the system, or agreement between
labellers. Currency, payment route and any tax/contract paperwork are the
owner's to settle before offering anything (B14 §0).

## 4. Conflict-of-interest screen (before any packet exists for them)

Send screening questions only after the owner approves the exact text and
recipient (B14 §2). Record answers privately; any disqualifying answer
ends it there. Re-ask the prior-exposure question again when the audit
packet is sent — exposure can change between screening and labelling.

1. Have you seen ApexVoidX/Oddity outputs, grades, signals or audit cases
   before — including this practice set or its answers, or the project
   repository? *(Prior exposure to audit cases or the practice key
   disqualifies; casual awareness of the project must be disclosed.)*
2. Do you have any financial interest in ApexVoidX, its tokens, or a
   particular labelling outcome? Any personal or professional relationship
   with the owner that could look like a conflict? Please disclose
   anything borderline. *(Undisclosed or close conflicts disqualify;
   when in doubt, pick someone else.)*
3. Do you know, or might you be able to identify or contact, anyone else
   who might be labelling for this audit? *(Labellers must not know each
   other; the adjudicator must be a third distinct person.)*
4. Can you label alone, asynchronously, without discussing the cases with
   anyone and without using any AI tool, search or outside knowledge —
   only the passages shown? *(No-AI and blindness are attestations the
   mechanism cannot verify; a hesitant answer disqualifies.)*
5. Can you complete the practice set (12 cases, about 20-30 minutes) and,
   if selected, the audit packet by the agreed deadline, with a brief
   written rationale per case, and return a completed template file?
6. Are you willing to be recorded under a pseudonymous ID, keep the packet
   confidential and delete it when told, and have aggregate results
   (kappa, error rate) reported without your real name unless you agree
   otherwise in writing?

Consent is agreed in writing before work starts (task, deadline,
compensation and its not-contingent basis, confidentiality, no-AI rule,
blindness, pseudonymous ID and publication terms, data retention/deletion,
right to withdraw with B14 §6 consequences). Signed/agreed copies and the
pseudonym-to-person mapping stay in the owner's private records, never in
this repo.

## 5. Time estimate (planning figures, not commitments)

Per-case audit labelling is reading a claim plus its passages and writing
a brief rationale: plan **2-4 minutes per case**.

| Task | Estimate |
|---|---|
| Screening + consent (per candidate) | 15-30 min of candidate time, mostly asynchronous |
| Practice set, 12 cases | 20-30 min per candidate |
| Audit packet, n=20 | about 40-80 min per labeller |
| Audit packet, n=30 | about 60-120 min per labeller |
| Audit packet, n=60 | about 2-4 hours per labeller; split into sessions only with the packet kept confidential between sessions |
| Adjudicator | disagreement count is unknown until assess; reserve 30-90 min, engaged only after kappa is anchored |
| Owner administration | about 2-4 hours total, spread asynchronously: screening, scoring practice, export/leak-check, anchoring, sealing, assess/import, reporting |

Calendar time depends on the route (Route 1: days; Route 2: weeks;
Route 3: days once the owner has approved spend and setup) and on
candidates' availability. Deadlines are agreed per person in writing;
one polite reminder is normal, content discussion is not. These are
estimates for planning the owner's decision, not promises about any
candidate.

## 6. Async remote labelling runbook

Everything is file-based and asynchronous; nobody needs a meeting, and
labellers and the adjudicator must not use the A31 panel or see the
Intelligence page audit section. The owner is the only operator.

0. **Owner decisions first** (B14 §0): route order, payment-free or paid
   (and amount/rate if paid), sample size n (above the n<20 conditional
   floor if the verdict matters), deadlines, delivery/return channel,
   retention/deletion terms, and the A7 anchoring method. Nothing is
   offered or sent before these are decided.
1. **Recruit by route** (§2) using owner-approved text only (B14 §3
   templates). Screen (§4), consent in writing, assign pseudonymous IDs
   (e.g. `labeller-a-2027`). Keep real identities private.
2. **Practice gate:** send each candidate the practice packet file plus a
   blank labeller template generated from its inner packet in the A31
   panel — never the sealed answers. Score against the sealed key and
   the pre-registered pass bar (§1). Answer definition questions on the
   practice cases only. Candidates who pass are eligible; passing is not
   a promise of selection, and practice results are never reported as
   audit evidence.
3. **Freeze and export the audit packet** in the A31 panel (B14 §4.1-4.2):
   frozen population, long random seed recorded privately and never
   shared with labellers, sample size/rate fixed before export.
   Leak-check every packet case's provenance and passages for
   verdict-like text; fix input cases and re-export if any leak. Only
   the final exported packet may be anchored or sent.
4. **Separate the halves:** the blind packet plus a blank labeller
   template go to each labeller; the coordinator record never leaves the
   owner's private storage. Use pseudonymous file names; the expected
   `packetHash` may be confirmed to each labeller in a separate message
   so they can verify they hold the same packet (it is not a secret).
5. **Anchor before sending** (§7). Do not send first and anchor later.
6. **Collect independently:** labellers return completed templates via
   the agreed channel, without contact with each other. On receipt of
   each: save the received file untouched, hash it (`sha256sum`), seal
   it in the panel, and anchor its `submissionHash` on receipt before
   assess and before telling the other labeller anything. If sealing
   refuses, return it to that labeller for completion without revealing
   anything about the other submission; never edit labels owner-side.
   If JSON editing is a barrier, a plain form producing exactly the
   template fields is acceptable (B14 §2); the labels must still be the
   labeller's own.
7. **Assess:** with both sealed submissions anchored, run Assess; record
   n, raw agreement, kappa pre-adjudication (or null single-category),
   conditional cap and disagreement refs. Reveal no system verdict or
   error rate to anyone at this stage.
8. **Anchor, then adjudicate:** anchor the assess record before the
   adjudicator is engaged. Only then send the adjudicator the packet
   plus a disagreement-only template and the adjudicator brief (B14 §3);
   written reason required per disagreement. On receipt, hash, seal and
   anchor the adjudicator `submissionHash` before import.
9. **Import and report honestly** (B14 §4.8-4.9): kappa/agreement/n and
   cap, adjudicated count, error rate over decided cases with Wilson 95%
   interval, abstentions separate, identities owner-attested not proven
   by the mechanism, sampled cases only. Kappa below 0.40 or n<20 caps
   any verdict at conditional. Rating changes are a separate
   owner/auditor decision, never an output of import.
10. **Close out:** tell each participant the task is complete, confirm
    packet deletion per the consent terms, retain anchor receipts and
    sealed records privately, and publish only what consent allows.

Failure handling follows B14 §6: withdrawal before seeing the packet
replaces freely; withdrawal or disqualification after seeing it discards
those labels and, if briefing a replacement cannot be ruled out, burns
the sample for a fresh export; definition change, packet leak or
coordinator exposure burns the cases; kappa below 0.40 means definition
review and fresh cases, never re-labelling the same cases to chase a
better kappa. Suspected AI use or collusion is handled on evidence, not
writing style alone: if established, the labels are discarded under
B14 §6 and the incident recorded; if not established, it is not alleged.

## 7. Hash anchoring order

Anchoring method is the owner's A7 decision (B14 §5: hashes only, never
contents; verify the method once on a dummy hash; keep a receipt per
anchor). The order is the substance — do not proceed to the next step
until the anchor receipt for the current step exists:

1. Anchor `packetHash` and `coordinatorHash` before the packet is sent to anyone.
2. Anchor each labeller `submissionHash` on receipt, before assess is run.
3. Anchor the assess record digest before the adjudicator is engaged.
4. Anchor the adjudicator `submissionHash` on receipt, before import.
5. Anchor the final import record digest after import, with a manifest
   digest binding every file in the bundle.

The practice set needs no anchoring for screening (its `answersHash`
already binds the key in-repo), but if the owner wants the practice
scores themselves auditable, anchor the practice `packetHash` and each
sealed practice `submissionHash` the same way, hashes only. A hash
mismatch at any step means stop, preserve both versions, and treat the
affected labels as unusable until explained in writing (B14 §5).

## 8. Owner decision checklist (the B6 unblock path)

- [ ] Route order chosen (§2); if Route 3, platform and spend approved.
- [ ] Payment-free or paid decided (§3), amount/rate and screened-out
      practice terms fixed, not-contingent basis in writing.
- [ ] Sample size n, deadlines, channel, retention terms fixed (§5-§6).
- [ ] Anchoring method chosen (A7) and dummy-hash verification passed.
- [ ] Candidates screened (§4), consented, practice-passed (§1),
      pseudonymous IDs assigned; adjudicator identified but not engaged
      until kappa is anchored.
- [ ] Runbook §6 followed in order; anchors §7 in order; report §6.9.

Until every line is ticked with private records to show an auditor:
no labellers are secured, nobody has been contacted by this milestone,
B6 stays BLOCKED (owner), A7 stays an owner decision, and the
rating remains 3.8/5.
