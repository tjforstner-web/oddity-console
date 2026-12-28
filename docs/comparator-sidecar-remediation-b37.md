# B37 — Remediation plan for the 5 undocumented comparator-0.50 records

B36 (`docs/prediction-provenance-audit-b36.md`) audited the real
62-record chain: it verifies, resolved N=0, but the audit is
`ok:false` with **5 errors `comparator-default-050-undocumented`** on
the earliest records — locked records whose comparator is exactly
0.50 with no documented derivation or type. This doc is the
remediation plan; `tools/comparator-sidecar-attestation.js` is the
validator. Nothing here scores, resolves, publishes or deploys.
Rating remains **3.8/5** frozen; the frozen grader is untouched.
No claim content appears in this doc, the tool, or its output.

## The one hard rule: the ledger records are never edited

The 5 records are hash-bound in the prediction-ledger chain.
Editing one to insert a derivation would break its hash and every
`prevHash` after it, and — worse — would rewrite lock-time history
to look better documented than it was. That is exactly the failure
mode the ledger exists to prevent. Remediation therefore lives
**outside** the ledger, in a sidecar attestation file that binds to
each flagged record by id + full record hash and records an owner
decision. The sidecar contains derivation/evidence text, so it
stays workspace-only: never committed, never published. Only its
canonical SHA-256 (printed by the validator) and counts belong in
any register.

Equally important: **a valid sidecar does not make the B36 audit
pass.** The original records still carry an undocumented 0.50, B36
still reports the 5 errors, and both results must be reported
together. The sidecar is accounting and disclosure, not retroactive
documentation laundering. Until an owner decision is recorded, the
fail-closed default already applies: the 5 records are **not**
countable toward any "beating locked comparators" gate or
comparator delta.

## Owner decision options (per record; may differ across the 5)

### A. Exclude from comparator gate (`exclude-from-comparator-gate`) — recommended default

Accounted, never gate-countable, never in a comparator delta. The
record still resolves and its probability may be reported
descriptively, but it earns no comparator credit. Choose this
wherever no genuinely contemporaneous documentation exists. Cost:
5 fewer gate-supply records (buffers must be recomputed on that
basis, not on 62). This is the only option that needs no evidence
and makes no claim about the past.

### B. Contemporaneous-evidence attestation (`contemporaneous-evidence`) — only if truly contemporaneous

The owner attests that a derivation existed at lock time and
supplies it in the sidecar: explicit `comparatorType`, substantive
`comparatorDerivation`, and at least one evidence item (source,
http(s) URL, locator, passage + matching `passageSha256`) with
`retrievedAt` at or before the record's `lockedAt`. The decision
must be recorded after lock and strictly before the record
deadline. This is the only gate-countable option, and gate credit
remains an owner-policy decision, not something the validator
awards. Honesty limit: a `retrievedAt` written into a sidecar is
self-asserted. This option is only as strong as its anchor —
prefer evidence with an independently timestamped archive snapshot
from before lock; without one, treat B as weak and prefer A. The
validator enforces form, binding and timing; it cannot prove the
derivation was the actual basis at lock time, and a derivation
reconstructed now from memory is not contemporaneous evidence.

### C. Accept as disclosed fixed-0.50 strawman (`accept-disclosed-default`) — not recommended for gate credit

The owner explicitly accepts 0.50 as a fixed strawman comparator
(`strawmanAcknowledged: true`). The validator counts these in a
separate strawman-only bucket: never gate-countable, never mixed
with documented comparators, and any reporting must carry the
caveat that beating (or losing to) a coin-flip default is not
evidence against a market/base-rate benchmark — the same defect
B33 flagged for fixed-0.50 seed scoring.

### D. Prospective superseding lock — future milestone, not this tool

Lock a new prediction (new id) with a documented comparator before
the deadline, with the original excluded under option A so the
proposition is never double-counted. The new record counts only
from its own lock time — never backdated to the original. This
needs its own lock milestone plus a duplicate-proposition handling
decision (the chain's duplicate detection will flag the pair), so
the B37 validator refuses this option fail-closed rather than
half-supporting it.

### E. Do nothing

Equivalent to A for gate accounting (fail-closed refusal), but the
records stay unaccounted and every B36 run stays red with no
recorded reason. Strictly worse than recording A.

**Recommendation:** A for all 5 unless contemporaneous,
independently anchored documentation genuinely exists for a
specific record (then B for that record only). Not C for gate
credit. D only if gate supply after A is judged too thin, as a
separate prospective lock decision.

## Sidecar schema (`comparator-sidecar-attestation-v1`)

```json
{
  "schema": "comparator-sidecar-attestation-v1",
  "attestations": [
    {
      "recordId": "<flagged record id>",
      "recordHash": "<full 64-hex record hash>",
      "option": "exclude-from-comparator-gate",
      "decidedBy": "owner",
      "decidedAt": "<ISO, after lockedAt, before deadline>",
      "disclosure": "<substantive owner disclosure text>"
    }
  ]
}
```

Option B entries add `comparatorType` (slug, never `undocumented`
or `default`), `comparatorDerivation`, and `evidence` (items with
`source`, `url`/`canonicalUrl`, `retrievedAt`, `locator`,
`passage`, `passageSha256`). Option C entries add
`strawmanAcknowledged: true` and nothing else. The schema is
strict: unknown fields anywhere are refused, so override fields
such as `probability` or `comparatorProbability` cannot be
smuggled in; an attestation for a record B36 did not flag is
refused (locked fields govern); duplicates, hash mismatches,
backdated or post-deadline decisions, and non-owner decisions are
refused. Every flagged record needs exactly one valid attestation
or it stays unremediated and the validator exits 1.

## Validator

```
node tools/comparator-sidecar-attestation.js \
  --sidecar <sidecar.json> --expect-flagged 5 \
  <ledger.json> [more...]
```

Supply the full ledger chain (as for B36). `--expect-flagged 5`
pins the B36 flagged-set size so a different set can never be
remediated by accident. The flagged set is taken from the B36
audit, never from the sidecar. Chain failure or any other B36
error keeps `ok:false` — this tool remediates only the
undocumented-0.50 finding. Output is counts-only: flagged /
remediated / unremediated / refused counts, per-option histogram,
gate-countable vs excluded vs strawman-only counts, record ids,
12-char hash prefixes, finding codes, and the sidecar's canonical
SHA-256 for register anchoring. No proposition, derivation,
disclosure, passage, source or URL text is printed or returned.
The tool only reads; it writes nothing and makes no network calls.

## Integrator / owner steps

1. Owner records the decision, one line per record or one line for
   all 5, e.g.
   `B37 DECISION: 5 undocumented-0.50 records = EXCLUDE | CONTEMPORANEOUS-EVIDENCE | ACCEPT-STRAWMAN — Tyson, <YYYY-MM-DD>`
   (per-record mix: name the option per record id in the sidecar).
2. Build the sidecar workspace-only from that decision; run B36
   (expect the same 5 errors — unchanged by design), then run the
   B37 validator with `--expect-flagged 5` over the full chain.
3. Report both results together, with the sidecar canonical
   SHA-256 and the gate-supply recount under the chosen options.
   Never report B37 `ok:true` as "B36 fixed".
4. Any future scoring/gate code must consume the validator's
   partition (gate-countable / excluded / strawman-only /
   unremediated-refused) rather than re-deriving eligibility from
   the ledger alone.

## Limits

- Structural, not semantic: a substantive-looking derivation can
  still be wrong, and timing checks cannot prove contemporaneity
  without an independent timestamp anchor (option B).
- The validator binds a decision to records; it does not anchor
  the sidecar externally. Recording the canonical SHA-256 in the
  milestone register at decision time is the minimum anchor.
- Same-model tooling is not independent verification; a passing
  validator run is accounting hygiene, not evidence of predictive
  skill, and awards no rating.

Tests: `tests/b37-comparator-sidecar.test.js` (synthetic ledgers
and sidecars only, including hash mismatch, backdating,
post-deadline and override-field refusal, partial coverage, and
no-text-echo checks).
