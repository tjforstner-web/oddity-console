# A66 — Safe queue-protection flagging (derived, counts only)

Status: implemented on branch, **not deployed/published**. Rating
**3.8/5 frozen**; frozen grader unchanged; production untouched.
Same-model work is not independent verification.

## The gap A64 left

A64 triage found the real 60-draft queue carries **no**
`cohortAccounted`/`exempt` flags, so 37 past-the-3-day-window
records read as expiry candidates. Archiving from that view could
orphan cohort records. But protection was never actually absent —
it is recorded elsewhere: the cohort intake ledger stores
`sha256(claim)` for every accounted record, and the Dec 22 expiry
policy exempts named ids / recommended picks. The prerequisite was
deriving protection from those sources of truth, safely.

## What it does

`tools/queue-protection.js` — pure, deterministic, offline:

```
node tools/queue-protection.js <queue.json> <intake-ledger.jsonl> \
  [--exempt-ids <ids.json|ids.txt>] \
  [--write-flagged-copy <new-path-outside-repo>]
```

- **Cohort protection** = `sha256(claim)` present in the intake
  ledger, after verifying the ledger's full hash chain (seq,
  prev-link, entry hash recomputed with the logger's canonical
  JSON). A broken/empty ledger is a refusal — partial protection
  that looks complete is worse than none.
- **Exempt protection** = id in the owner-supplied exempt list, or
  `recommendedPick === true` (the Dec 22 expiry-policy shape).
- **Never downgrade**: an existing `cohortAccounted`/`exempt` true
  flag is retained even if derivation does not reproduce it
  (counted `ownerFlagsRetained` for owner review); a false flag
  derivation contradicts is corrected (`falseFlagsCorrected`).
- **Counts only**: claim text, ids and hashes are read solely to
  match and never echoed (pinned by test).
- Dry-run by default. `--write-flagged-copy` writes a **new** file
  only: refuses an existing path, any input path, and anything
  inside this repo (queue data must never be committed); atomic
  temp+rename; changes nothing except adding true protection
  flags — status, claim and every other field preserved per record
  (pinned by test). The queue file read is never written.
- Apply refuses malformed records, duplicate ids, duplicate claim
  hashes, missing id/claim: ambiguous identity is an owner hygiene
  decision, not something to flag around.

## Real-queue dry run (2026-12-28, counts only)

Queue file sha256 unchanged by every run; **real queue untouched**
(no flagged copy kept — the verification copy was written to /tmp,
triaged, and deleted):

- 60 pending, 0 malformed/duplicate/missing identity, reconciles,
  `applySafe: true`.
- Ledger: 55 entries, chain verified, 54 claim hashes
  (51 included / 3 excluded), **all 54 matched in queue**,
  0 ledger hashes missing from queue.
- Exempt: 6 supplied, all 6 matched. Overlap cohort∩exempt: 3.
- **Protected 57/60, unprotected 3.** Flags to add: 60
  (54 cohort + 6 exempt). No false flags, no retained owner flags.
- A64 triage on the flagged copy: cohort 54, exempt 6,
  protection-flagged 57, **expiry candidates 0**.

## What this proves — and the DS-08 consequence

The 37 "candidates" were a flag-visibility artifact: every
past-window record is cohort-accounted or exempt, and the 3
unprotected records are undated (never auto-expire under the
Dec 22 policy). **Expiry cannot clear DS-08 at all** — candidates
0 against a net reduction of 11 needed. Clearing still requires
owner review/release (net ≥11) or an owner expiry-policy change.
This tool archives, releases, expires and publishes nothing; the
human-publication gate is unchanged. Protected is not a quality
or gate claim, and flagging does not advance the cohort (51/60)
or Gate B.

Applying flags to the real queue remains an owner-visible data
change: the safe path is `--write-flagged-copy`, owner review of
the counts, then swap under the queue lock with a backup — or
simply re-derive protection at read time with this tool before
any archival decision, leaving the queue file as-is.

## Tests

`tests/a66-queue-protection.test.js` (synthetic records only):
derived counts + no content/id/hash echo, broken-chain/empty/gap
ledger refusal, apply adds only true flags with all other fields
preserved and input untouched, A64 cross-check (protected records
leave the candidate count), ambiguous-identity apply refusal,
CLI dry-run writes nothing, flagged-copy new-outside-repo-only
refusals, doc/limit pins.
