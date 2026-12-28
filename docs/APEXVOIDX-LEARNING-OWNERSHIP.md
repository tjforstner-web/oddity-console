# APEXVOIDX Learning Ownership Contract

**Status:** Required architecture; implementation is partial and not yet accepted as complete.  
**Applies to:** all APEXVOIDX native capabilities, specialist learning modules, and optional AI providers.  
**Owner:** APEXVOIDX application/runtime — never an external model or provider.

## Non-negotiable rule

APEXVOIDX owns its learning system. A model is a replaceable reasoning service, not the owner of memory, evidence, lessons, outcomes, policies, or learning history. Turning off, replacing, losing access to, or changing an AI provider must not erase, reset, hide, or transfer APEXVOIDX learning.

The native learning system must remain useful with no AI provider configured and with network access disabled.

## Ownership boundaries

1. **APEXVOIDX Learning Kernel (canonical owner to be completed).** Owns the common event contract, durable experience records, provenance, retention/deletion rules, retrieval interface, outcome links, export/import, integrity checks, and learning audit trail. It coordinates specialist modules without silently duplicating their authoritative records.
2. **Specialist native learners.** ACI owns its validated claim-investigation policy; CLR owns operational reliability lessons; HODE owns decision traces; Native Browsing owns its task evidence and task outcomes; Vault/calibration owns owner-entered claim outcomes. These remain APEXVOIDX-owned modules and retain their specialist contracts. The kernel indexes references and shared metadata; it must not turn operational success into claim truth or merge incompatible scoring systems.
3. **AI providers and agents.** May receive only the minimum authorized context and return attributed proposals. They do not own canonical memory, write directly to canonical stores, promote strategies, change scores, or publish. All provider-originated content is untrusted until the native kernel validates, labels, and commits it under explicit permissions.
4. **Owner.** Retains publication, production, benchmark, strategy-promotion, data-egress, and authority-transfer approval where those safeguards currently apply.

## Required lifecycle

Every in-scope operation must be representable through the same provider-independent lifecycle:

1. **Capture:** record a bounded event with stable identity, time, component, operation, outcome state, provenance, and links to specialist records. Store only the minimum data needed; redact secrets and sensitive content by default.
2. **Persist:** commit locally through a verified, recoverable transaction. Report queued, committed, rejected, or quarantined distinctly. Never report a queued event as a committed lesson.
3. **Retrieve:** before relevant work, query native APEXVOIDX memory using task/context features and return traceable record IDs, relevance, age, and epistemic status. A retrieval failure must be visible and must not silently invent a memory result.
4. **Apply:** distinguish factual evidence, prior outcomes, operational lessons, and candidate policies. Only validated and in-scope lessons may influence an operation. Advisory material must not silently change grading or publication.
5. **Outcome:** capture success, failure, near-failure, neutral, correction, retraction, and unresolved status without conflating task completion with external claim truth.
6. **Learn:** derive candidate lessons or policy changes with source event IDs and reproducible rationale. Preserve contradictions, negative evidence, and unknowns.
7. **Validate:** compare candidates against fixed baselines, sham controls where appropriate, and fresh held-out cases. Require minimum support, independence, leakage checks, harm checks, and reversibility. Insufficient evidence means defer, not promote.
8. **Reuse and audit:** show which prior records and validated policies affected an operation. Keep a reversible audit trail. Export/import must preserve provenance and fail closed on tampering.

## Provider-independence invariants

- The canonical learning store and its identifiers are created and controlled by APEXVOIDX.
- Native capture, retrieval, persistence, evaluation, export, and recovery work without an AI provider, API key, cloud account, or network.
- Provider adapters are stateless with respect to canonical APEXVOIDX memory. They may maintain transient request state, but it is not the system of record.
- Provider changes cannot change memory IDs, delete records, rewrite outcomes, reset learned policies, or bypass permissions.
- Provider output is labelled with provider/model/version and provenance, but is never automatically trusted as fact or as a validated lesson.
- A provider cannot directly invoke canonical memory writes. APEXVOIDX validates and commits all writes.
- AI memory-read, AI memory-write, AI learning, and data-egress permissions remain separate and explicit. AI permission is not required for native learning.
- No silent cloud sync, external training, or data egress is implied by using a provider.

## Data and safety invariants

- Preserve specialist source records and their own scoring semantics; use references and normalized event envelopes rather than lossy consolidation.
- Preserve unknowns, contradictions, failed attempts, corrections, retractions, and abstentions.
- Keep secrets, raw credentials, private keys, recovery phrases, and unnecessary source text out of operational learning events.
- Use bounded queues with visible health, retry, deduplication, and quarantine. Queue full or storage failure must be explicit; never silently discard an event.
- Integrity hashes are tamper-evidence, not proof of truth or cryptographic authenticity unless a cryptographic signature is actually used.
- Browser-local storage is not multi-device backup. Export/backup and restore must be tested and explained.
- No autonomous strategy promotion, publication, deployment, benchmark changes, or owner-authority transfer.

## Acceptance tests — all required before calling this implemented

1. Run the complete native capture → persistence → reload → retrieval → application → outcome → lesson candidate → held-out validation → reuse path with all AI providers absent.
2. Repeat with each supported provider adapter enabled; provider identity must not change canonical event IDs, ownership, or outcomes.
3. Switch providers and verify the same native records, provenance, lessons, and validated policies remain available.
4. Disable/remove all providers and verify native learning, export, import, integrity checks, retrieval, and evaluation still work.
5. Verify a provider cannot write, delete, relabel, promote, publish, or export memory without the corresponding APEXVOIDX permission and validation path.
6. Verify untrusted provider output is attributed, quarantined or marked as a proposal, and never treated as verified evidence by default.
7. Verify failure, near-failure, neutral, correction, retraction, unknown, and contradiction events survive reload and affect only the appropriate specialist learner.
8. Verify queue-full, quota, interrupted-write, corruption, rollback, duplicate, and restore cases preserve data and fail visibly.
9. Verify data export/import preserves IDs, provenance, specialist references, and validation status; imported privileged state is de-privileged until revalidated.
10. Verify held-out tests demonstrate improvement without leakage and report accuracy, coverage, abstention, harm, evidence quality, and resource use. Synthetic mechanism tests alone do not satisfy this gate.
11. Verify no provider is required for offline operation and no event leaves the device unless the owner explicitly authorizes the relevant egress.
12. Verify every learning influence on an operation is inspectable and reversible where policy permits.

## Current implementation assessment (2026-12-28)

**Foundation present:** native-first runtime with AI opt-in; ACI, CLR, HODE, Vault, and Native Browsing are application-side modules; a redacted experience bridge connects several operational events; ACI has outcome-driven candidate/holdout gates; CLR has local persistence, integrity checks, queue/retry, and retrieval.

**Not complete:** learning remains distributed among specialist stores; the bridge does not capture every development/review/CI operation; not every specialist module uses a common kernel interface; provider-independence has not been demonstrated by provider-switch/removal tests; complete cross-module capture/retrieval/application/outcome flow has not been demonstrated end to end; real-world transfer and resource savings remain unproven.

**Release gate:** do not describe the learning system as fully unified, autonomous, provider-independent in demonstrated operation, or proven to improve intelligence until every applicable acceptance test above passes. Keep the frozen 3.8/5 benchmark unchanged. This document does not authorize production deployment or publication.
