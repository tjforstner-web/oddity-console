# Independent labelling — recruitment & hash-anchoring packet (Milestone B14)

Status: **prep only.** No labellers are secured, nobody has been contacted,
and every template in this packet is unsent. This packet gives the owner
(Tyson) a complete checklist to secure two independent human labellers plus
a third distinct human adjudicator, and to anchor the B13/A31 hashes so the
labels, once they exist, are auditable. Until the owner completes it,
**B6 remains BLOCKED (owner)** and the external anchoring method choice
(**A7**) remains an owner decision. Rating remains 3.8/5; nothing in this
packet awards a rating, deploys anything, or sends any external
communication. Same-model reviewers do not count as labellers, and neither
do agents, the owner, or anyone who tuned the system on these cases.
Identity, humanness, independence and blindness recorded by the mechanism
are caller-asserted attestations; this packet is how the owner makes those
attestations true in fact, and it proves nothing by itself.

Mechanism this packet operates (already built, do not reimplement):
`site/assets/human-audit-labelling.js` (B13: blind packet, coordinator
record, seal, kappa pre-adjudication, Wilson error rate) wired into the
Intelligence page by `site/assets/human-audit-ui.js` (A31: owner-operated,
in-memory only panel). Protocol definitions live in
`docs/independent-labelling-protocol.md` and are frozen into every packet.

## 0. Owner decisions before anyone is approached

- [ ] **Purpose and sample fixed in writing:** which frozen case population,
  sample size or rate, and what verdict the labels will inform. Pre-register
  these before export. Note the mechanism's floors are caps, not
  sufficiency: n < 20 caps any verdict at conditional, kappa below 0.40
  caps any verdict at conditional, and a single-category result leaves
  kappa null (also capped). Choose n deliberately above the floor if the
  verdict matters; do not enlarge the sample after seeing labels.
- [ ] **Compensation decided by owner:** amount/basis, currency, payment
  route, and tax/contract paperwork if any. No spending is authorized by
  this packet; the owner approves any amount before it is offered.
  Compensation must not be contingent on, or depend on, which labels are
  given, agreement with the system, or agreement between labellers — pay
  for completed independent work, including "uncertain" labels.
- [ ] **Anchoring method chosen by owner (A7):** see §5. The packet works
  with any method; the choice, and any account/cost it needs, is the
  owner's. No method is selected or set up by this milestone.
- [ ] **Channels decided:** how packet/templates are delivered and returned
  (e.g. email attachment), and where returned files and anchor receipts are
  kept. Personal data (real names, contact details, payment details) is
  kept in the owner's private records only — never commit personal data,
  submissions with real identities, or the coordinator record to this repo.
  Submissions carry a pseudonymous labellerId (e.g. `labeller-a-2027`);
  the mapping to real people stays private with the owner.
- [ ] **Timeline and stop rules agreed with self:** response deadlines,
  what happens on withdrawal (§6), and the rule that a definition change
  after labelling starts burns the cases (§6) rather than editing them.

## 1. Who counts: eligibility and independence

All three people must be distinct humans, and each must pass every line:

- [ ] Not the owner, not an agent/AI, not a same-model reviewer.
- [ ] No role in building or tuning ApexVoidX/Oddity, and no prior exposure
  to the audit cases, system verdicts, grades, arms, or outcomes.
- [ ] No financial interest in ApexVoidX, its tokens, or a particular
  labelling outcome; no close personal/professional relationship with the
  owner that a sceptical reviewer would call a conflict. Disclose any
  borderline conflict in writing; when in doubt, pick someone else.
- [ ] The two labellers must not know each other's identity or labels, must
  not discuss the cases with each other or the adjudicator, and must label
  alone. The adjudicator must be a third distinct human, not a labeller
  re-hatted, and must not see either labeller's labels or rationales.
- [ ] Able to read the claim/evidence language carefully and follow the
  frozen definitions (`supported` / `contradicted` / `uncertain`, topic
  relevance alone is `uncertain`, negation flips stance, label only from
  the passages shown). Domain expertise is not required and outside
  knowledge must not be used; careful reading is the qualification.
- [ ] Willing to attest truthfully in the submission template:
  `human`, `independent`, `blind` all true — and to keep the packet
  confidential, not share it, and not look up the claims/outcomes.
- [ ] Must not use or delegate to an AI, LLM, agent, or another person for
  any part of the labelling. (Attested, and stated in the brief; the
  mechanism cannot detect it, which is why recruitment integrity matters.)
- [ ] Available to complete the full packet by the deadline, and (for the
  adjudicator) available after both labellers are in — the adjudicator is
  engaged only after kappa is recorded, never in parallel.

Where the owner might look (owner's choice, nobody contacted by this
packet): people already known to the owner who meet the independence lines
above, university/research communities, professional networks, or a paid
labelling/research-participant platform — provided the platform does not
route the work to AI or undisclosed subcontractors, and its terms allow
the confidentiality/blindness conditions. A platform's own quality scores
do not substitute for the screening in §2.

## 2. Screening and consent (before any packet exists for them)

Send screening questions only after the owner approves the exact text and
recipient. Suggested screening set (adapt, keep the substance):

1. Have you seen ApexVoidX/Oddity outputs, grades, or these claims before?
2. Do you have any financial or personal interest in the project or in a
   particular result? Please disclose anything borderline.
3. Can you label alone, without discussing with anyone and without using
   any AI tool, and keep the material confidential?
4. Can you complete [N] short claim/evidence judgements by [date], giving
   a brief written rationale for each?
5. Are you willing to be recorded under a pseudonymous ID, with your real
   identity held privately by the owner and disclosed only as agreed?

- [ ] Answers recorded privately; any disqualifying answer ends it there.
- [ ] **Consent agreed in writing** before work starts: task, deadline,
  compensation (not outcome-contingent), confidentiality, no-AI rule,
  blindness rules, pseudonymous ID and what may be published (aggregate
  kappa/error rate and pseudonymous IDs; real identity only with explicit
  permission), data retention/deletion, and the right to withdraw at any
  time (with §6 consequences explained). Keep the signed/agreed copy with
  the owner's private records, not in this repo.
- [ ] **Practice first:** each labeller and the adjudicator labels a small
  set of practice cases (written for training, never audit cases, never
  reused) using the frozen definitions, and the owner answers definition
  questions *on the practice cases only*. Anyone who cannot apply the
  definitions on practice cases is thanked and not used; definitions are
  not loosened to fit a labeller.
- [ ] Confirm each person has a way to open the packet JSON, fill the
  template JSON, and return it without altering its structure. If JSON
  editing is a barrier, the owner may provide a plain form that produces
  exactly the template fields — but the returned labels must still be the
  labeller's own, sealed as in §4, with no owner transcription edits.

## 3. Invitation and brief templates (unsent — owner sends, if at all)

The owner approves every message, recipient, and amount before anything is sent or offered.

Invitation (owner fills brackets, approves, and sends personally):

> Subject: Paid independent labelling task — [N] short judgements
>
> I'm looking for an independent human labeller for a research audit.
> You'd read [N] short claims, each with a few evidence passages, and
> label each one supported, contradicted, or uncertain using written
> definitions, with a brief rationale. It should take about [time].
> You would work alone, without AI tools, without discussing the cases,
> and without knowing what any system concluded — that blindness is the
> point of the audit. Pay is [amount/basis], for completing the work
> independently, regardless of which labels you give. Your name would be
> held privately; results are reported under a pseudonymous ID.
> If you're interested, I'll send a few screening questions first.

Labeller brief (sent with the packet, after consent):

> Label every case in the packet using only the passages shown and the
> definitions in the packet. Do not use outside knowledge, search for the
> claims, use any AI tool, or discuss the cases with anyone. Topic
> relevance alone is "uncertain"; a passage denying the claim contradicts
> it. Fill in your pseudonymous ID, the submission timestamp, the three
> attestations (only if true), and a label plus brief rationale for every
> case in the template, then return the completed template file by
> [date/channel]. If a definition seems ambiguous, label by your best
> plain reading and note the ambiguity in the rationale — do not ask for
> case-specific guidance, and definitions will not change mid-task.

Adjudicator brief (sent only at §4 step 7, after kappa is anchored):

> Two independent labellers disagreed on the cases listed in your
> template. You are not being shown their labels. For each listed case,
> label it from the packet passages and definitions alone, with a written
> reason (required, at least a sentence). Same rules: alone, no AI, no
> outside knowledge, no discussion. Return the completed template by
> [date/channel].

## 4. Blindness workflow using the A31 panel

The panel is owner-operated and in-memory only; it stores nothing, so the
owner copies every JSON out immediately and clears sensitive fields after.
Later steps need the saved JSON pasted back into the panel fields (packet
for templates; packet + coordinator + sealed submissions for assess/import;
the assess record JSON must be copied out before import overwrites the
record field, and each sealed submission copied out of the workspace
before the next seal).
Labellers and the adjudicator must not use the panel — they receive files
elsewhere and never see the Intelligence page audit section.

1. [ ] **Freeze inputs:** final case population, definitions (as frozen in
   the mechanism), sample size/rate, and a long random sample seed (panel requires at
   least 8 characters; use far more) the owner generates and records privately. The seed is recorded in the coordinator record
   and the seed must never be shared with, sent to, or given to labellers
   (case refs are deterministic hashes of seed + case id, so seed + guessed
   ids would unblind refs).
2. [ ] **Export:** in the A31 panel, paste cases, seed, and exactly one of
   sample size/rate; tick the export confirm; export. Check the output
   message for the provenance warning: provenance text (source/url/locator/
   passage) passes verbatim, so provenance can leak a verdict even though
   verdict fields are structurally absent — read every packet case's
   provenance and passages for verdict-like text before sending, and fix
   the *input cases* and re-export if any leak. Re-export means a new
   packetHash; only the final exported packet may be anchored/sent.
3. [ ] **Separate the halves:** send only the blind packet plus a blank labeller template to each labeller (generate the template in the panel
   from the packet, role `labeller`).
   The coordinator record must never be sent to labellers or the adjudicator, shown to them, or stored anywhere they can reach — it holds system verdicts and the ref→case mapping.
   Save packet and coordinator JSON as separate private files; clear the
   panel's sensitive fields.
4. [ ] **Anchor before sending:** anchor packetHash and coordinatorHash before the packet is sent to anyone (§5). Do not send first and anchor
   later — the anchor's value is proving the packet/coordinator existed in
   this exact form before labels were collected.
5. [ ] **Collect independently:** labellers return completed templates via
   the agreed channel, without contact with each other. On receipt of each
   one: save the received file untouched, hash the received file
   (`sha256sum`), then paste it into the panel workspace and seal it,
   producing its `submissionHash`. Anchor each submissionHash on receipt before assess is run (§5) — and before telling the other labeller
   anything. If sealing refuses (missing labels, attestations not true,
   wrong packet), return it to that labeller for completion without
   revealing anything about the other submission; never edit labels
   owner-side to make it seal.
6. [ ] **Assess (kappa pre-adjudication):** with both sealed submissions
   anchored, run Assess in the panel. Record the full output: n, raw
   agreement, kappa (or null single-category), verdict/conditional cap,
   disagreement refs. Kappa is computed pre-adjudication from the two
   labellers only; no system verdict or error rate is revealed at this
   stage, and the owner must not reveal them to anyone yet either.
7. [ ] **Anchor, then adjudicate:** anchor the assess record before the adjudicator is engaged (§5). Only then send the adjudicator the packet
   plus a disagreement-only template (panel role `adjudicator`, refs =
   exactly the disagreement refs; all-case adjudicator templates are
   refused by design) and the adjudicator brief. The adjudicator is
   engaged only after kappa is recorded and anchored, sees no labeller
   labels/rationales, and must give a written reason per disagreement.
   The adjudicator is engaged only after kappa is recorded and anchored.
   On receipt, hash the received file, seal in the panel, and anchor its
   submissionHash on receipt before import.
8. [ ] **Import and record:** tick the import confirm (identities are
   caller-asserted; no labellers are claimed secured or verified by the
   panel) and import. Record: pre-adjudication kappa/agreement/n and cap,
   adjudicated count, error rate over decided cases with Wilson 95%
   interval, abstentions counted separate (neither errors nor successes;
   no decided cases means error rate unknown, never zero), final labels
   record JSON copied out. Anchor the final import record (§5).
9. [ ] **Report honestly:** any report states n, raw agreement, kappa and
   whether the conditional cap applies, Wilson interval, abstentions,
   that identities/independence are owner-attested via §1–§2 (not proven
   by the mechanism), and that sampled cases only were audited. A kappa
   below 0.40 or n < 20 caps the verdict at conditional regardless of the
   error rate. Rating changes, if any, are a separate owner/auditor
   decision on the whole evidence — never an automatic output of import.

## 5. Hash anchoring steps

Why: B13 hashes are unkeyed. They detect edits that don't recompute every
affected hash consistently; someone holding a file could edit and reseal
it. Anchoring a hash somewhere auditable, at the time stated, is what
makes later backdating or silent replacement detectable. The anchor proves
a hash existed by a time; it does not prove the contents were true, the
labellers independent, or the timestamps inside submissions honest
(`submittedAt` is caller-asserted — the anchor receipt time is the
external evidence, so anchor promptly on receipt).

Rules for every anchor:

- **Hashes only.** Anchor hash strings (and minimal metadata: packetId,
  role, date) — never anchor coordinator or packet contents, labels,
  rationales, seed, case ids, or personal data anywhere public or
  third-party. The coordinator record in particular must never leave the
  owner's private storage.
- **Owner picks the method (A7 owner decision).** Candidate methods, none
  chosen or set up by this packet: (a) commit the hashes to a public git
  repository the owner controls (timestamp = commit/push time; contents
  are hashes only, so nothing confidential leaks); (b) an RFC 3161
  timestamp authority (signed timestamp token over the hash; keep the
  token + TSA certificate chain); (c) OpenTimestamps (calendar attestation
  later anchored in Bitcoin; keep the `.ots` proof and upgrade/verify it);
  (d) email the hashes to an independent party who retains them (weakest:
  relies on that party and mail headers). Whichever is chosen, the owner
  must be able to *verify* it later without trusting the owner's own
  files alone — test verification once on a dummy hash before real use.
- **Receipt record per anchor**, kept privately with the audit files:
  `{packetId, what, hash, anchoredAt (UTC), method, locator/proof file,
  verifiedAt, verifiedBy}`. Fill `verifiedAt` only after actually running
  the method's verification (e.g. recompute `sha256sum` of the saved file
  and compare; verify the timestamp token/proof against the hash; check
  the public commit contains exactly that hash). An anchor nobody has
  verified is a claim, not evidence.
- **Order is the substance.** Anchor at each step below, in this order,
  and do not proceed to the next step until the anchor receipt exists:
  1. anchor packetHash + coordinatorHash before the packet is sent (§4.4);
  2. anchor each labeller submissionHash on receipt, before assess (§4.5);
  3. anchor the assess record digest before the adjudicator is engaged (§4.7; hash the saved assess output/record file with `sha256sum` and anchor that digest);
  4. anchor the adjudicator submissionHash on receipt, before import;
  5. anchor the final import record digest after import (§4.8), together
     with a manifest digest listing every file above and its hash, so the
     whole set is bound as one auditable bundle.
- **Mismatch = stop.** If any file's recomputed hash differs from its
  anchored hash, stop, preserve both versions, and treat the affected
  labels as unusable until the discrepancy is explained in writing. Never
  re-anchor a changed file as if it were the original.

Worked micro-example (dummy values, method-agnostic): packet exported →
`packetHash=9f2c…`, `coordinatorHash=41ab…` → anchor
`B14 packet-… packetHash 9f2c… coordinatorHash 41ab…` via chosen method →
save receipt → verify → only then email packet + template to labellers.

## 6. Withdrawal, replacement, and burned cases

- Withdraws **before** seeing the packet: replace freely; re-screen and
  re-consent the replacement. No cases burned.
- Withdraws **after** seeing the packet, or is disqualified (AI use,
  collusion, conflict discovered): their partial/complete labels are
  discarded, never imported, and they must delete the packet. A
  replacement labeller labels the full packet from scratch (the packet
  itself is not burned for a fresh person who has not seen it, provided
  the departed labeller cannot brief them — if that cannot be assured,
  re-export a fresh sample with a new seed and re-anchor from §4.4).
- Adjudicator withdraws after seeing disagreement refs: replacement
  adjudicator gets the same disagreement-only template; kappa and the
  assess anchor are unchanged. If they saw labeller labels, the
  adjudication is void — but kappa stands; engage a fresh adjudicator
  blind, and record what happened.
- **Definitions change, packet leak, or coordinator exposure** to any
  labeller/adjudicator: stop. Those cases are burned for labelling
  purposes — never re-used for tuning and never re-labelled as if fresh.
  Definition review happens on practice/fresh cases, then a new packet
  from fresh cases, new anchors, and (if people were exposed) new people.
- Kappa below 0.40: verdict capped at conditional; do definition review
  and re-label on **fresh** cases only. Do not adjudicate harder, drop
  disagreeing cases, or re-run the same cases to chase a better kappa.

## 7. Owner completion checklist (the B6 unblock evidence)

B6 is unblocked only when the owner can tick every line with a private
record to show an auditor (records themselves stay private; hashes and
pseudonymous IDs are what get reported):

- [ ] Two labellers + one adjudicator screened (§2), consented, practiced,
  pseudonymous IDs assigned; conflicts checked; compensation agreed and
  not outcome-contingent.
- [ ] Anchoring method chosen (A7), dummy-hash verification test passed.
- [ ] Packet exported via A31 panel, provenance leak-checked, coordinator
  separated; packetHash + coordinatorHash anchored before sending, receipt
  verified.
- [ ] Both labeller submissions received independently, received-file
  hashes recorded, sealed, submissionHashes anchored on receipt.
- [ ] Assess run; kappa/agreement/n/cap recorded; assess record anchored
  before adjudicator engaged.
- [ ] Adjudicator submission (disagreements only, written reasons)
  received, sealed, anchored; import run; final record + manifest
  anchored; Wilson interval and abstentions recorded.
- [ ] Report written with §4.9 disclosures; rating left to separate
  owner/auditor decision.

Until then: no labellers are secured, B6 stays BLOCKED (owner), A7 stays
an owner decision, and the rating remains 3.8/5.
