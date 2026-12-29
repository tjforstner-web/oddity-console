# APEXVOIDX Lesson Loop v1 — Integration Specification

**Status:** design artifact / implementation-ready proposal  
**Branch:** `design/lesson-loop-v1-integration-2026-12-28`  
**Base:** `276b1a22c6313360d07a6ff73f34ca28062ecc80`  
**Release status:** isolated branch only; no merge, deployment, publication, score change, grader change, or browser-data migration is authorized by this artifact.

## 1. Objective

Connect the existing provider-independent experience index, lesson-governance lifecycle, and specialist ACI evaluation loop into one auditable operational learning lifecycle.

The target is **measurable operational improvement**, not more stored records, more agent activity, or a self-reported intelligence score. The loop must preserve source-of-truth boundaries, provenance, uncertainty, negative evidence, and owner authority.

## 2. Existing components and verified responsibilities

| Component | Existing responsibility | Boundary / limitation |
|---|---|---|
| `site/assets/learning-kernel.js` (ALK v2) | Provider-independent, browser-local operational experience index; normalized event capture; SHA-256 hash chain; advisory retrieval; export/import; provider read-only access. | Specialist stores remain authoritative. Hash chaining is tamper-evident, not a digital signature or proof of source truth. Retrieval explicitly labels matches as observations, not validated guidance. |
| `site/assets/learning-governance.js` | Append-only operational lesson lifecycle; proposal references 1–3 ALK events; validation compares treatment/control cases; owner approval; application records. | Validation cases are caller-supplied and recomputed locally; their provenance is not independently established by this module. Owner approval is separate from validation. |
| `site/assets/aci.js` | Specialist claim-policy learning: structural signatures, strategy development, holdout testing, harm monitoring, rollback, import/export and audit. | ACI's specialist scoring/evaluation remains separate and authoritative for its domain. Do not combine its scores with ALK or CLR records. The inspected `runCycle()` invokes `store.persist()` without checking or returning its result. |
| `site/assets/native-intelligence.js` | Self-improvement evidence gate and capability/loop-stage vocabulary. | It is a gate and evidence-recording surface, not proof that real-world improvement has occurred. |

## 3. Canonical lifecycle

1. **Experience occurs** — a real operation, investigation, development task, failure, near-failure, successful resolution, or controlled experiment.
2. **Capture** — the specialist component persists its authoritative record first. An ALK event references that record; ALK failure must be visible and must not silently erase the specialist record.
3. **Classify provenance** — every event and evaluation case carries an explicit origin class:
   - `real-operational`
   - `controlled-experiment`
   - `synthetic`
   - `simulated`
   - `self-generated`
   - `unknown`
4. **Retrieve** — ALK returns candidate observations with relevance and provenance. Retrieval is advisory; similarity is not validation.
5. **Propose lesson** — governance links the proposal to existing ALK event IDs and records root cause, correction, prevention, scope, limitations, and counter-evidence.
6. **Validate** — compare a predeclared treatment against a fixed baseline and a sham/control where applicable. Use disjoint, held-out case IDs and content hashes. Preserve exclusions and failures.
7. **Owner decision** — only Tyson may approve promotion for operational application. Validation does not itself authorize deployment or publication.
8. **Apply and observe** — record the exact approved lesson/version, component, task, exposure, and outcome. Record successes and failures, including no-effect and adverse effects.
9. **Review** — periodically test whether the lesson continues to help, harms, becomes stale, or no longer applies. Revoke/retire through an append-only event; never rewrite history.

## 4. Required event envelope

This is a proposed adapter contract, not a claim that every field is implemented today.

```js
{
  id: "stable-unique-event-id",
  category: "investigation | operation | development | failure | success | evaluation",
  title: "bounded human-readable description",
  detail: "redacted bounded context",
  component: "owning-specialist-module",
  relatedId: "authoritative-specialist-record-id",
  tags: [],
  provenance: {
    origin: "real-operational | controlled-experiment | synthetic | simulated | self-generated | unknown",
    sourceRef: "immutable source-record reference",
    capturedAt: "ISO-8601 timestamp",
    collector: "module/version",
    independence: "independent | same-system | unknown"
  },
  epistemic: "observed | reported | inferred | assumed | disputed | unknown",
  outcome: "success | failure | near-failure | no-effect | adverse | unresolved | neutral"
}
```

Rules:
- Do not store secrets, credentials, unnecessary personal data, or full unredacted user content in the shared index.
- Missing provenance remains `unknown`; do not infer it from labels.
- An ALK hash proves integrity of the stored sequence relative to its chain, not truth, authorship, or independence.
- Preserve source records in specialist stores; ALK stores bounded envelopes and references.
- Keep synthetic/self-generated evidence segregated from real-operational evaluation and never use it as independent ground truth.

## 5. Validation contract

Every validation run must persist a pre-registration record before execution:

- lesson ID and immutable lesson version;
- hypothesis and target metric;
- fixed baseline policy/version;
- treatment policy/version;
- sham/control definition where applicable;
- inclusion/exclusion criteria;
- case IDs and content hashes;
- provenance and independence class for each case;
- train/validation/holdout partition;
- minimum sample requirement and stopping rule;
- outcome direction, uncertainty interval, and adverse-effect guardrails;
- evaluator version and reproducible run reference.

The evaluator must reject:
- treatment/control overlap;
- duplicate case IDs or duplicate content across partitions;
- cases used to create or tune the candidate policy;
- unknown-provenance cases counted as independent real-world evidence;
- synthetic, simulated, or self-generated cases counted as real-world validation;
- caller-supplied success labels without source outcome records;
- a result that cannot be reproduced from retained inputs.

A failed, inconclusive, underpowered, or harmful result is a valid persisted result. It is not silently discarded or relabelled.

## 6. ACI persistence gate — immediate defect closure

The inspected ACI `runCycle(store, labelledCases)` currently calls `store.persist()` without checking its return value. This can allow a cycle summary to appear successful even when persistence failed.

Required behavior:
- Capture the persistence return value.
- Return an explicit `persisted` field and persistence reason.
- A failed persistence result must make the cycle incomplete/failed, not successful.
- Do not report candidate promotion/application as durable unless the authoritative store confirms persistence.
- Add failure-injection tests for false return, thrown exception, and read-back mismatch (where the store contract supports it).
- Preserve any in-memory computation result as non-durable diagnostic output; never imply it was committed.

Suggested contract:

```js
{
  ok: false,
  completed: false,
  persisted: false,
  persistence: { ok: false, reason: "..." },
  tests: [],
  deferred: [],
  durableState: "not-confirmed"
}
```

The exact shape should be reconciled with existing callers before implementation to avoid breaking consumers.

## 7. Acceptance tests

### Capture and provenance
- Each relevant specialist event can be referenced from ALK without replacing the specialist source record.
- Duplicate IDs with identical content are idempotent; duplicate IDs with different content are rejected.
- Missing provenance is retained as unknown.
- Synthetic/self-generated events remain visibly segregated.

### Retrieval
- Retrieval returns advisory observations only.
- It exposes source reference, provenance, epistemic status, age/staleness and component scope.
- Retrieval never changes lesson stage or policy state.

### Lesson governance
- Proposal requires existing source event IDs.
- Validation cannot rely solely on caller-asserted labels.
- Treatment/control and holdout partitions are disjoint by ID and content hash.
- Failed and inconclusive validations remain in the audit trail.
- Only explicit owner confirmation can approve a validated lesson.
- No code path autonomously deploys or publishes a lesson.

### Application and outcome
- Application records bind lesson version, component and task.
- Success, failure, near-failure, no-effect, adverse and unresolved outcomes are representable.
- An application is not treated as evidence of improvement until its outcome is resolved and sourced.
- Retiring a lesson preserves the original proposal, validation and application history.

### Durability and recovery
- Every persistence operation reports success/failure accurately.
- Failure injection proves that non-durable state is never described as committed.
- Corrupt data fails closed and is preserved for recovery; no automatic empty-store replacement.
- Import rejects rollback and divergent history.
- Browser tests use isolated test profiles/storage; never migrate or modify Tyson's real browser data as part of tests.

### Independence and improvement
- Compare against fixed baseline and sham/control, not only against the previous candidate.
- Evaluator and candidate must not share unexamined label-generation assumptions.
- Report sample size, exclusions, provenance, effect size, uncertainty and adverse outcomes.
- No claim of real-world improvement until held-out real-operational outcomes support it.
- No RSI/AGI/ASI/superiority claims are emitted by this milestone.

## 8. Work sequencing

**Parallel with Step 1 reconciliation**
1. Keep the Step 1 agent branch and this design branch separate.
2. Audit actual callers and consumers of ALK, governance and ACI APIs.
3. Map specialist source stores to event adapters; identify capture gaps.
4. Add contract tests for the ACI persistence gate and provenance separation.
5. Do not change frozen grader, scoring, benchmark records, `main`, `gh-pages`, or production browser data.

**After Step 1 reconciliation**
6. Rebase/reconcile only after both candidate histories are available and reviewed.
7. Implement adapters and persistence-result propagation in a dedicated integration branch.
8. Run Node tests, browser acceptance tests in isolated profiles, corruption/failure injection, and independent review.
9. Present evidence and unresolved gaps to Tyson. Owner approval remains required for merge, deployment, publication, or operational promotion.

## 9. Explicit non-goals

- No self-rewriting or self-deploying code.
- No autonomous policy promotion.
- No replacement of specialist stores with ALK.
- No combining incomparable scores or evidence classes.
- No model-provider dependency for canonical memory or governance.
- No change to frozen product rating (3.8/5), grader, scoring, or historical outcomes.
- No production deployment, publication, `main` merge, `gh-pages` update, paid service, credential change, or browser-data migration.

## 10. Evidence status

- **Source inspection:** confirmed against the named files at base commit `276b1a22c6313360d07a6ff73f34ca28062ecc80`.
- **Implementation of this specification:** not yet performed.
- **Automated tests of this specification:** not yet run; this document is a design artifact.
- **Independent verification:** not performed.
- **Real-world learning improvement:** not demonstrated by this artifact.
