# B25 / A7 — External ledger anchoring: owner decision pack

Status: **decision pack only. No external anchoring has been
performed, nothing has been published or pushed, and no money has
been spent.** A7 remains **BLOCKED (owner decision)** until Tyson
picks a method (or a combination) and authorizes that specific act.

Context at writing: **58 eligible locked predictions, 54 of them in
workspace ledger files, resolved N=0; cohort 45/60 (counts only)**.
Rating remains **3.8/5**, frozen scoring unchanged. Anchoring, if
chosen, changes none of those numbers — it only makes the existing
record harder to rewrite undetectably.

> **Correction (2026-12-28, A70):** B31
> (`docs/ledger-inventory-b31.md`) corrected the composition behind
> "58 eligible locked": 54 chained records + S1/S3/S4 + `Mission003`
> (due 2028); the previously counted UK-warmest-2026 record is
> `brierEligible:false`. Jan–Jun 2027 eligible supply is **57, not
> 58** (gate50 buffer 7, earliest 50th 2027-06-23). The anchoring
> decision itself is unchanged, but any anchor manifest should
> cover both ledger schemas, not only the 54 chained records.
> Historical text below is unchanged.

## The problem anchoring solves (and its hard limit)

The prediction ledger is a hash chain: each record binds the
previous record's hash, and `verifyLedger` detects edits to a
record *relative to the rest of the presented chain*. But the chain
is self-attested. Whoever holds the files could rewrite every
record (probabilities, deadlines, `lockedAt` dates), recompute the
whole chain, and the rewritten ledger would verify cleanly. Nothing
outside ApexVoidX currently witnesses what the head hash was, or
when.

An external anchor fixes exactly one thing: it binds a manifest
hash (see below) to a time/source outside the owner's sole control,
so a later-presented ledger whose head does not match the anchored
manifest is detectably different from what existed **by the anchor
time**.

Hard limits, true of every option below:

- **No retroactive proof.** Anchoring today proves the 54-record
  head existed by today. It does *not* prove any record was locked
  on its claimed `lockedAt` date — the gap between claimed lock
  time and anchor time remains self-attested. Anchoring is
  therefore worth more the sooner it starts and the more often it
  repeats (each new tranche anchored promptly after locking).
- **Existence, not truth.** An anchor proves a hash existed by a
  time. It does not prove propositions were well-formed, evidence
  was real, comparators were honest, resolutions will be executed
  fairly, or the rating should move. Those stay separate gates.
- **Completeness is not automatic.** Anchoring one manifest does
  not prove there was no parallel/unanchored ledger, and a manifest
  could omit a ledger. Mitigations: anchor every tranche, include
  record counts, chain each manifest to the previous manifest hash
  (`previousManifestHash`), and keep the sequence public/complete
  so a missing link is visible. Even then, "no other ledger ever
  existed" is unprovable — only "this ledger, at this head, by this
  time" is.
- **The manifest must survive.** A hash alone, with the manifest
  and ledger records lost, proves nothing checkable. Anchor
  artifacts (manifest file, proof file, post URL, tag) become
  records to preserve with the same care as the ledgers.

## What would be anchored: the hash manifest

`tools/anchor-manifest.js` (new in B25, operator tooling — not
wired into the site, no UI, no network calls) builds a canonical
manifest from ledger **head hashes and record counts only**:

```json
{"entries":[{"headHash":"<64 hex>","ledgerId":"...","recordCount":54}],
 "kind":"ledger-head-hash-manifest","manifestHash":"<64 hex>",
 "previousManifestHash":null,"totalRecords":54,
 "version":"apexvoidx-anchor-manifest-v1"}
```

Properties (tested in `tests/b25-anchor-manifest.test.js`):

- **Deterministic:** entries sorted by `ledgerId`, canonical JSON
  serialization, no self-asserted timestamp (time is what the
  anchor supplies). Same heads ⇒ byte-identical manifest, every
  run, any input order.
- **No content leakage, enforced:** inputs are an allowlist
  (`ledgerId`, `headHash`, `recordCount`). An entry carrying a
  proposition, evidence, probability, or any extra field is
  *refused*, so pointing the tool at raw ledger records fails
  instead of mining them. The public digest line
  (`APEXVOIDX-ANCHOR v1 manifest=… ledgers=… records=… prev=…`)
  reveals only the manifest hash and counts.
- **Tamper-evident:** `verifyManifest` recomputes the manifest
  hash and, given current ledger heads, detects a changed head,
  changed count, added ledger, or omitted ledger.
- **Chained:** `previousManifestHash` links successive manifests.

Procedure when/if anchoring is authorized: (1) `verifyLedger` each
ledger — never anchor an unverified head; (2) generate the manifest
from heads + counts; (3) anchor the canonical bytes (or digest
line, per method); (4) preserve manifest + proof artifact; (5)
record method, date, and artifact location in the milestone
register. Steps 3–5 are the owner-authorized external act; B25
performs none of them.

## Options compared

Costs are as generally known at writing and **must be rechecked at
execution time**; no option below was executed or priced with a
vendor for this pack.

| | Git commit of manifest (pushed) | OpenTimestamps | Public post of digest | Signed git tag |
|---|---|---|---|---|
| Cost | $0 | $0 via public calendars (donation-funded) | $0 | $0 |
| Time evidence | Platform push/server records; commit dates themselves are author-set and forgeable | Bitcoin block time (proof upgrades from pending calendar attestation to block attestation, typically hours) | Platform post timestamp | None independent — signature time is signer's clock |
| Identity evidence | Account that pushed | None | Account that posted | Holder of the signing key |
| Trust placed in | Git host (history can be force-pushed/deleted; private repo = weak witness) | Bitcoin + calendar until proof is upgraded; upgraded proof verifies against block headers | Social platform (edit/delete/account compromise; screenshots are weak) | Key custody + prior public binding of key to owner |
| Public exposure | Manifest (hashes + counts + ledger ids) if repo public | Hash only, aggregated with others; calendar sees a salted hash | Digest line only (hash + counts) | Manifest in repo, as git commit |
| Ongoing burden | Push each tranche; protect branch/repo | Keep `.ots` proof; run upgrade step after confirmation | Keep post alive; archive URL | Key generation, backup, publication; revocation plan |
| Failure mode | History rewrite/deletion removes witness | Proof file lost, or never upgraded and calendars vanish | Post deleted/edited, account lost | Key lost/compromised; proves who, never when |

### 1. Git commit of the hash manifest (pushed to a public repo)

Commit the canonical manifest file and push. **Proves:** the
manifest was in that repository's history by the time the host
recorded the push, to anyone who can see the repo — *if* the repo
is public and history is not rewritten. **Does not prove:**
anything from the commit's author/committer dates (both are set
locally and can be arbitrary), and nothing at all if the commit is
never pushed or the repo is private (then the only witnesses are
collaborators). Force-push, repo deletion, or host failure can
remove the witness; mirrors/forks by others would strengthen it
but cannot be assumed. Reveals ledger ids and counts if public.
Note: whether any current ApexVoidX repo is public, and whether
manifest commits belong in it, are owner decisions — a push is a
publication act under the existing gates, not a side effect.

### 2. OpenTimestamps (Bitcoin-anchored, free calendars)

Stamp the manifest file with an OpenTimestamps client: the file is
hashed locally, a salted hash goes to public calendar servers,
which aggregate many hashes into a Merkle tree and commit the root
in a Bitcoin transaction. **Proves:** the manifest existed before
the Bitcoin block that attests it — verifiable by anyone with the
manifest + `.ots` proof against Bitcoin block headers, without
trusting ApexVoidX or (after upgrade) the calendars. **Does not
prove:** identity/authorship, or existence at the moment of
stamping — the initial proof is a *pending* calendar attestation
and only becomes block-attested after the calendar's transaction
confirms (typically hours) and the proof is upgraded; skipping the
upgrade leaves calendar trust in place. Costs nothing and needs no
wallet or account via the public calendars (they are
donation-funded infrastructure; terms/availability to recheck).
Privacy is the best of the four: only a salted hash leaves the
machine. Burden: install/run a client (or use the website — a
browser act requiring authorization), preserve the `.ots` file,
remember the upgrade step.

### 3. Public post of the digest line

Post `APEXVOIDX-ANCHOR v1 manifest=… ledgers=… records=… prev=…`
from an established account (e.g. @ApexVoidX). **Proves:** that
exact digest was public by the platform's timestamp for the post —
human-visible, immediately understandable, and hard to backdate
without platform collusion. **Does not prove:** anything if the
post is later deleted/edited or the account is compromised, and
the digest is only checkable while the manifest + ledgers are
preserved and eventually shown. Screenshots/reposts are weaker
than the live post; independent archives would strengthen it.
Reveals existence and record counts (arguably a feature: the count
commitment is public). This is a publication act — owner wording
and timing, per the human-publication gate.

### 4. Signed git tag

Sign a tag pointing at the manifest commit with a GPG/SSH key.
**Proves:** the holder of that private key vouched for exactly
that manifest — strong *who*, tamper-evident content. **Does not
prove:** *when* — the date inside a signed tag/commit is chosen by
the signer's machine, so a signed tag alone does not stop
backdating; it must be combined with a pushed repo, OpenTimestamps,
or a public post for time. Only as meaningful as the prior public
binding of the key to Tyson/ApexVoidX (publish the public key /
fingerprint through an established channel *before* any dispute),
and it adds key-custody risk: loss ends future signing, compromise
lets someone else sign as the project. No cost beyond setup.

### Not shortlisted

Direct Bitcoin transaction embedding the hash (spend + wallet
custody for no gain over OpenTimestamps aggregation) and RFC 3161
timestamp authorities (a trusted-third-party signature on time;
some free tiers exist, but adds a vendor trust decision the four
options above avoid). Either can be revisited if the owner wants
them priced properly.

## Recommendation (for owner decision, not executed)

**OpenTimestamps on the canonical manifest + public post of the
digest line, per tranche.** OpenTimestamps gives the strongest
time evidence at $0 with the least disclosure; the post gives a
human-visible, count-committing witness that does not depend on
anyone running verification tooling. Git commit of the manifest is
a reasonable third leg *if* a public repo home is approved.
Signed tags only become worth their key-custody burden if
authorship (not just timing) is ever disputed.

Cadence matters more than method: anchor each new lock tranche
promptly, chain `previousManifestHash`, and anchor again before
any resolution batch — so the anchored head always predates the
outcomes it will be scored against.

## Owner decisions needed

1. Method(s): OpenTimestamps / public post / git commit / signed
   tag / combination / none yet.
2. If public post: account, exact wording, timing (publication
   gate — Tyson's explicit approval).
3. If git commit: which repo, public or private, branch/path for
   manifests (push = publication decision).
4. If signed tag: key type, where the public key/fingerprint is
   published, custody/backup.
5. Cadence: per tranche, monthly, pre-resolution, or other.
6. Artifact custody: where manifest + proof files live long-term.

Until then: A7 stays BLOCKED (owner decision), the ledger remains
self-attested, and no claim of external anchoring may be made.
