# APEXVOIDX v1.0 — Definition of Done

**Status:** Adopted, frozen. This file is the authoritative v1.0 definition.
**Scope:** Provider-boundary milestone only. Not a production-readiness declaration.
**Note:** This file governs the provider-boundary milestone only and does not supersede or modify the 7-item release contract, which remains authoritative within its own scope.

A v1.0 finding is classified against this file. Nothing outside the five
acceptance conditions below reopens v1.0.

---

## Five required deliverables (bounded milestone)

| # | Deliverable | Acceptance evidence |
|---|-------------|---------------------|
| 1 | Host-classified locality | Forged `local: true` cannot bypass egress authorization. |
| 2 | Revocation invalidation | Replacement or removal invalidates prior authorization. |
| 3 | NullAdapter | Native operation works offline, without a provider, network, or key. |
| 4 | Failure-as-data | Unavailable, malformed, timeout, and offline conditions cannot corrupt canonical state or scoring. |
| 5 | Provider substitution | NullAdapter and MockAdapter can be swapped without changing call sites; output remains untrusted and attributable. |

### Binding clarifications

These constrain how the acceptance evidence in the table may be satisfied.
They do not add scope.

1. **Item 1 — assert the check ran, not just that the skip was avoided.**
   The test must observe the authorization decision (e.g. authorization hook
   invoked with expected arguments, or explicit denial for a non-loopback
   target). It is insufficient to prove only that the `local` flag was not
   consulted.

2. **Item 4 — equality, not judgment.** For each of the four failure modes
   (unavailable, malformed, timeout, offline), assert before/after hash
   equality of canonical memory, the evidence store, and scoring output.
   "Cannot corrupt" is not a test; hash comparison is.

3. **Item 2 — enumerate the runtime's revocation operations.** At minimum:
   re-registering the same provider id with a different endpoint; unregister;
   process restart. Proof of invalidation is required for each operation the
   runtime actually exposes, not for one path.

---

## Explicitly excluded from v1.0 (moved to v1.1)

- Independent held-out benchmark and learning-transfer proof.
- Exhaustive fail-closed security matrix.
- Full v1-to-v2 compatibility matrix.
- Broader provider integrations and framework expansion.
- Additional research experiments.

The existing 30-case benchmark is retained as an internal demonstration with
its limitations stated. It cannot support a learning-transfer claim.

---

## Hard-stop rule

When all five items pass on one exact integration commit:

- Required regression suites pass.
- Browser acceptance passes.
- Security tests pass.
- Evidence and source hashes are preserved.
- No unresolved v1 blocker remains.

**v1.0 is complete.**

Any subsequent finding must be classified as either:

- a demonstrated defect that violates one of the five acceptance conditions; or
- a v1.1 improvement.

A v1.1 improvement cannot reopen v1.0.

---

## Milestone vs. production

Passing these five items completes the **provider-boundary milestone**. It
does not establish production readiness and does not authorize release,
publication, or deployment. Production release requires separate release
authorization.

Milestone completion is not a release gate; the seven-gate release contract remains authoritative for release, and its exclusions remain in force.
