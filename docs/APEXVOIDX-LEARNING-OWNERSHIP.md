# APEXVOIDX Learning Ownership Contract

**Status:** Required architecture; implementation is partial and not yet accepted as complete.  
**Applies to:** all APEXVOIDX native capabilities, specialist learning modules, and optional AI providers.  
**Owner:** APEXVOIDX application/runtime — never an external model or provider.

## Non-negotiable rule

APEXVOIDX owns its learning system. A model is a replaceable reasoning service, not the owner of memory, evidence, lessons, outcomes, policies, or learning history. Turning off, replacing, losing access to, or changing an AI provider must not erase, reset, hide, or transfer APEXVOIDX learning.

The native learning system must remain useful with no AI provider configured and with network access disabled.

## Ownership boundaries

1. **APEXVOIDX Learning Kernel (first operational layer implemented; full kernel remains incomplete).** ALK v2 owns a browser-local, bounded, append-only index of redacted operational experience events, including IDs, timestamps, specialist references, provenance category, epistemic label, retrieval, integrity verification, export/import, deduplication, and quarantine. The bridge writes to this index before projecting to CLR. It coordinates specialist modules without replacing their authoritative records. Remaining kernel work includes complete specialist lifecycle adapters, cross-module candidate-lesson orchestration, consent/retention controls, real provider-adapter integration, and end-to-end validation.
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

## Current implementation assessment (2026-12-29)

**Implemented first layer — ALK v2:** `site/assets/learning-kernel.js` provides the APEXVOIDX-owned, AI/provider-independent operational experience index. It stores bounded redacted events locally, supports append-only prefix-preserving import/export, retrieval, duplicate detection, collision refusal, corruption quarantine, and an explicit operational-observation epistemic label. Storage is capped; it never silently evicts old records. Its SHA-256 hash chain is tamper-evident, not a digital signature or proof of truth. No AI provider or network is required by the kernel.

**Connected:** the shared experience bridge commits queued events to ALK before attempting the CLR projection. A CLR outage therefore does not prevent canonical event-index persistence, and Scanner can still retrieve native observations when CLR is unavailable. The CLR projection remains queued for retry. Scanner surfaces ALK observations separately from validated CLR prevention lessons and ACI structural policy; only validated/approved CLR lessons are displayed as operational guidance. ACI investigation references and owner-labelled outcomes/corrections/retractions are indexed only after the ACI store is reloaded and the matching specialist record/audit is checked. HODE decision references are indexed only after the decision is found in the saved Vault record and the SHA-256 trace is independently re-verified. These projections contain identifiers and bounded metadata only—not claim text, evidence passages, source URLs or claim digests—and remain neutral observations. The Intelligence workspace shows kernel health and provides owner-triggered index export/import with append-only-prefix and integrity checks. A manual local development/audit form emits bounded owner-entered task metadata through the same bridge; task ID, component and optional source reference accept identifier formats only, not URLs or arbitrary text. ACI, CLR, HODE, Vault/calibration, and Native Browsing still retain their specialist data and scoring semantics.

**Still incomplete:** ALK v2 is a common operational experience index, not yet the full canonical learning system specified by this contract. Selected Scanner, Vault, Native Store and Native Browsing event summaries plus ACI investigation/outcome and HODE trace references are indexed, but complete adapters for every specialist state transition and evidence lifecycle are not finished. GitHub Actions completed workflow-run summaries can now be imported into ALK by an explicit owner click using the public read-only API; no token, raw logs, artifacts or source files are fetched. Code-review conversations, review decisions, issue discussions, and other external development/bug-scan details are still not automatically emitted, so manual local capture remains necessary for those operations. APEXVOIDX retrieves ALK observations and applies eligible CLR/ACI specialist guidance in Scanner workflows, but cross-module candidate-lesson derivation, independent held-out validation and reusable improvement policies are not yet unified. Native operational lesson governance now supports explicit owner retraction and application-outcome correction in a versioned append-only history; this closes the basic rollback/correction control gap but does not independently validate the underlying case provenance. Governance v2 writes to a separate storage key and preserves existing v1 browser data unchanged. The provider gateway is permission-gated and read-only, but no live model adapter uses it yet, and same-origin page code is not a hard process-isolation boundary. Browser-level offline/reload/quota tests and real-world learning-transfer/resource-efficiency evidence remain outstanding. Local storage is browser-profile-specific and is not a multi-device backup.

**Release gate:** do not describe the learning system as fully unified, autonomous, proven provider-independent in all integrations, or proven to improve intelligence until the applicable acceptance tests above pass. Keep the frozen 3.8/5 benchmark unchanged. This document does not authorize production deployment or publication.


## V1 owner confirmation semantics

APEXVOIDX V1 is single-user and browser-profile-local. Owner confirmation booleans (including historic ownerConfirmed and ownerApproved fields) are local workflow assertions, not authentication, identity proof, or a trusted authorization boundary. Lesson approval/retraction/application, recovery merges, Native Store start-empty and local strategy/signal promotion use the existing local owner workflow; they must be described as assertions, not authenticated owner actions. Historic field names and stored events are retained for compatibility. No trusted identity provider or security boundary is implemented in V1.
