# Step 1 — Honesty and Reliability Implementation Record

**Status:** Branch implementation in review; not released.  
**Authorized scope:** Step 1 only. Step 2 (Lesson Loop v1), self-generated-data training, code self-modification, merge, deployment and publication are not included in this authorization.

## Branch and protected baselines

- Repository: `tjforstner-web/oddity-console`
- Working branch: `fix/step1-honesty-reliability-2026-12-28`
- Starting point: `51f88bb2677237900a4c957c3aa6ddccea1aa507` (`main`)
- The frozen 3.8/5 benchmark and grader/scoring logic were not changed.
- `main` remains at the starting commit; `gh-pages` remains at `dc01353a5c617ae98ab4ba8ed78247e050fd2539`.
- No merge, production deployment or publication was performed.

## Implemented on the branch

### Evidence and verdict honesty

- Caller-labelled ACI holdout results can report a numerical threshold result but are marked `threshold-met-unverified`; this code cannot claim independent verification or auto-apply a strategy from those caller-supplied labels.
- ACI support-based lesson candidates are explicitly marked support-only and are not retrieved as independently validated guidance.
- Features present in more than 90% of resolved cases are excluded from candidate lesson signatures because they do not discriminate.
- Native-intelligence capability and improvement claims remain unverified when evidence references, labels and benchmark metadata are supplied by the caller without an independent provenance attestor.
- Legacy learning-module descriptions and Scanner guidance distinguish local/caller-supplied feedback from independently verified learning.

### Corruption and persistence safeguards

- Scanner history and Vault, legacy learning state, ACI, Native Store, Learning Kernel, Learning Governance, CLR and the Experience Bridge queue/journal have additional fail-closed checks.
- Corrupt bytes are preserved in unique archives before replacement can be considered. Known archive families are included in the unified preservation inventory and import path.
- The Native Store's legacy `.corrupt` marker is included in recovery exports and blocks ordinary access until an owner-confirmed recovery path clears it.
- Writes that can be checked now use read-back verification and a loaded-revision comparison; persistence failures are surfaced instead of being presented as successful saves.
- Unified Vault exports include recognized quarantine/corruption archives; imports preserve differing incoming archive bytes under unique names rather than overwriting an existing archive.
- The source manifest pins the shared storage-lease helper as well as the existing ACI-related assets.

### Owner-reviewed import conflicts

- Divergent Vault imports remain in append-only history.
- The owner can explicitly keep the current record or create a separate unresolved draft from a preserved incoming record.
- The imported outcome is retained as historical context only; it is not adopted as an active owner label. Neither action overwrites the existing record.
- Unresolved conflicts are counted and prioritized in the Vault review queue.

## Verification evidence

- GitHub Actions run for commit `70f19c2447499f1d995e7ad41ecc1b42fefb64e0`: Node.js 22, 24 and 26 regression jobs passed; ACI/source integrity job passed. Node.js 22 reported 296/296 tests passing.
- The subsequent schema-refusal changes and tests are on a newer branch head. Their latest GitHub Actions run must also pass before this implementation can be considered ready for review.
- Browser acceptance smoke / manual browser UAT on this feature branch has **not** been executed. It remains unverified.
- Agent council findings are still pending and must be reconciled independently before any release decision.

## Known limitations — not to be overstated

- Browser `localStorage` has no transactional compare-and-swap. The shared lease is cooperative; loaded-revision comparisons and read-back checks reduce stale-tab overwrites, but they do not prove exclusion against every possible interleaving or browser failure. Do not describe this as a formally atomic multi-tab transaction.
- ACI lessons and governance validations based on caller-supplied labels are not independently authenticated ground truth.
- The export's displayed 32-bit checksum is a non-cryptographic read-back comparison value, not an authenticity signature. Existing integrity hashes and hash chains are not external signatures or external anchoring.
- These reliability changes do not demonstrate RSI, ASI, self-training transfer, real-world learning improvement, predictive accuracy or ROI.
- Browser-local storage remains origin/browser-specific; complete cross-device persistence and account-backed synchronization are outside Step 1.

## Remaining release gates

1. Latest branch-head Node 22/24/26 and source-manifest checks pass.
2. Independent agent findings are received, reconciled and any overlapping edits reviewed.
3. Browser acceptance and manual recovery/concurrency checks are performed; failures are resolved or explicitly recorded.
4. Final diff and frozen-file integrity are checked against `main`.
5. Tyson separately authorizes any merge or release action.

Until those gates and the required owner approvals are complete, this branch is an unreleased candidate only.
