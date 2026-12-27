# B29 — Cohort completion + sealing readiness packet (counts only)

Status as of **2026-12-27**: cohort **51/60 included, 3 excluded**
(counts only — no claim content was inspected or is communicated
here); queue **60 draft-awaiting-Tyson** (the queue is not cohort
intake and closes no gap by itself); **9 more included** to target;
**58 eligible locked predictions, resolved N=0**; labellers
**unsecured (owner-blocked)**, nobody contacted; rating **3.8/5**
frozen. Nothing here intakes, labels, scores, publishes or deploys;
the frozen grader is unchanged. Same-model work is not independent
verification. This packet operationalizes the stop rule and blind
extension check already recorded in
`docs/independent-labelling-protocol.md`,
`docs/replication-preregistration-b19.md` (draft, owner-gated) and
`cohortReadiness` in `site/assets/prediction-ledger.js`; it changes
no threshold and approves nothing.

Tool: `tools/cohort-sealing-readiness.js` — pure, deterministic,
offline, **counts only**. Input is an allowlist (counts, role ids,
timestamps, sha256 hashes); any other field — claim text,
proposition, per-case labels, passages, grades, arm outputs — is
refused field by field, so content cannot be smuggled into a
counts-only packet. CLI:
`node tools/cohort-sealing-readiness.js assess <input.json>`
(exit 0 unless BLOCKED, 1 blocked, 2 usage/parse).

## 1. State machine (51 → 60 → sealing)

| State | Entry condition | Intake | Next |
|---|---|---|---|
| `INTAKE_OPEN_BELOW_MINIMUM` | included < 48 | consecutive only | reach 48 |
| `INTAKE_OPEN_MINIMUM_MET` | 48 ≤ included < 60 (**now: 51**) | consecutive only, 9 to target | stop at 60 |
| `STOPPED_AT_60_EXTENSION_CHECK_PENDING` | included = 60, no check yet | **stopped** | evaluator blind check |
| `STOPPED_AT_60_EXTENSION_TRIGGERED_AWAITING_AUTHORIZATION` | trigger met, no authorization record | **stopped** | owner decision |
| `STOPPED_AT_60_NO_EXTENSION_SEALING` | trigger not met | stopped for good | freeze + label + seal |
| `EXTENSION_AUTHORIZED_INTAKE` | trigger met + valid authorization, included < maxIncluded ≤ 84 | consecutive only to maxIncluded | stop again |
| `EXTENSION_COMPLETE_SEALING` | included = maxIncluded | stopped for good | freeze + label + seal |
| `SEALED_READY_FOR_ARMS` | labels sealed + kappa recorded, order valid | stopped | scorer runs arms |
| `BLOCKED` | any refusal below | stopped | written resolution first |

Checklist at the current state (51/60): continue consecutive
intake under the frozen eligibility rule, counts-only reporting,
claim content never to anyone tuning the system; **stop intake the
moment included reaches 60** — do not pre-collect extension cases;
secure two independent labellers + a distinct adjudicator (owner
decision, B14/B17 packets ready, nobody contacted by this packet);
at 60, freeze and hash the case list before anything else moves.

## 2. Stop rule enforcement

- Intake stops at **60 included**, unconditionally. Excluded cases
  do not count toward 60 and are never swapped post-hoc.
- included > 60 without a valid extension authorization =
  **BLOCKED** (over-intake; owner/protocol review; never
  retro-authorized by the tool, arms must not run).
- included above an authorized `maxIncluded`, or above the hard
  cap **84** under any authorization = **BLOCKED**.
- A second extension check is prohibited: one blind check at 60,
  one authorization, one extension. The check is invalid at any
  other count (earlier is not blind-complete; later means the stop
  rule already broke).

## 3. Blind extension check — inputs without claim content or labels

Run once, at exactly 60, by the **evaluator** (not intake, scorer
or tuner), **hashed before any arm output is seen**
(`armsSeenBeforeHash` must be false). Inputs are aggregate counts
only — no claim content, no per-case labels ever leave the
evaluator; only the trigger verdict is reported outward:

- `labelClassCounts`: count per label class, summing to 60.
- `subjectCounts`: count per subject category code, summing to 60.
- `evaluatorHeld: true`, `checkHash` (sha256 of the evaluator-held
  record), `hashedAt`.

**Trigger (pre-registered):** extend only if **any label class
count < 8** OR **any subject share > 60%** (strictly greater;
36/60 = 60% does not trigger, 37/60 does; a class of exactly 8
does not trigger, 7 does). Aggregate sums that do not account for
every included case exactly once are refused.

**Never self-authorize:** a met trigger authorizes nothing by
itself. Extension additionally requires an owner authorization
record naming the `ownerAuthorizer`, timestamped at/after the
hashed check, binding `extensionCheckHash` exactly, with
`maxIncluded` in (60, 84]. Authorization without a met trigger,
by the wrong person, before the hash, or past 84 is refused
whoever asks. The tool reports; the owner decides.

## 4. Sealing order (labels sealed before outputs)

Strict chain, every supplied pair checked, out-of-order refused:

1. `intakeStoppedAt` — intake stops (60, or maxIncluded).
2. `caseListFrozenAt` + `caseListFreezeHash` — population frozen.
3. Extension check `hashedAt` — blind, before arms exist.
4. `labelsSealedAt` + `labelsSealedHash` — each labeller submission
   sealed/hashed on receipt, anchored before assess.
5. `kappaRecordedAt` — raw agreement + kappa **pre-adjudication**
   (kappa < 0.40 or n < 20 caps any verdict at conditional).
6. `adjudicationSealedAt` — adjudicator engaged only after kappa,
   written reason per disagreement, sealed on receipt.
7. `armOutputsSeenAt` — **strictly after** every step above.
   Labels sealed before any arm output is seen, no exceptions;
   outputs seen with unsealed labels burns the cohort for arm
   comparison, and adjudication without recorded kappa is refused.

## 5. Roles separation

`intake != labeller != scorer != tuner`, pairwise, enforced on
named role ids: intake differs from both labellers, scorer, tuner
and evaluator; labeller1 != labeller2 (independence); neither
labeller scores or tunes; scorer != tuner; adjudicator distinct
from both labellers; evaluator (holds the extension counts)
distinct from intake/scorer/tuner; owner authorizer is never
intake/scorer/tuner authorizing their own run. Unnamed roles are
reported as unverified — labellers unsecured stays owner-blocked
until two labellers + adjudicator are actually secured. Agents,
AI and same-model reviewers are not labellers.

## 6. Failure modes (all fail closed, none silently repaired)

- **Over-intake / cap breach** (>60 unauthorized, >maxIncluded,
  >84): BLOCKED, arms must not run, no retro-authorization.
- **Content smuggling**: any non-allowlisted field refused;
  the packet cannot become a channel for claim content or labels.
- **Non-blind check**: check at ≠60, not evaluator-held, unhashed,
  or hashed after arm outputs seen — refused, trigger unevaluated.
- **Count mismatch**: aggregate label/subject counts not summing
  to included — refused; partial accounting never triggers.
- **Self-authorization**: trigger without owner record, wrong
  authorizer, pre-hash authorization, unbound hash, cap >84 —
  refused; intake stays stopped.
- **Sealing inversion**: arm outputs before labels sealed,
  adjudication before kappa, freeze after labelling — BLOCKED;
  burned cases are never re-used for tuning.
- **Role collision**: any prohibited same-person pair — BLOCKED
  until genuinely separate people hold the roles.
- **Early sealing** below 60: warned, not hidden — sealing freezes
  an incomplete cohort and must match pre-registered intent.
- **Queue substitution**: the 60-item draft queue is not intake;
  releasing queue items does not advance the cohort count.

## 7. Limits and undo

- Counts/role-ids/timestamps/hashes only; synthetic fixtures only
  in tests. A readiness state proves no label correct, no arm
  superior, no gate met; resolved N=0 and rating 3.8/5 untouched.
- Hash format and timestamp order are checked; hash *contents*
  (that a hash truly binds the sealed record) and anchoring
  receipts remain owner/evaluator verification (A7 decision open).
- Not pushed, not deployed, nothing published, nobody contacted.
  Undo: revert the B29 commit / delete branch
  `milestone/b29-cohort-sealing-readiness`; no other file depends
  on it.
