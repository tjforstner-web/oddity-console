# APEXVOIDX v1.0 — known technical debt

This file records known limitations without expanding the v1.0 implementation scope. Existing detailed architecture and maturity notes remain authoritative in `README.md`, `ROADMAP.md`, `docs/EXPERIENCE-LOOP.md`, and `docs/INTEGRATION-REGISTER.md`.

1. **Native Store integrity v2 provides full-record SHA-256 tamper evidence, not authenticity.** New records use a deterministic canonical SHA-256 digest over all serializable record fields except the digest field itself. Legacy v1 records remain readable and may be upgraded only after the owner downloads and confirms an exact-state recovery export; failed post-write verification attempts an exact-string rollback. SHA-256 does not prove source truth or protect against compromised same-origin executable code that can rewrite both a record and its digest. Browser quota/rollback failure and same-origin threat boundaries remain separately tested limitations.
2. **Browser-local persistence is profile/device-local.** Native Store, ALK and other local records require explicit owner-managed export/restore and can be constrained by browser storage quota. Upgrade path: introduce separately reviewed storage adapters and backup/restore interoperability without removing local-first operation.
3. **Learning lifecycle integration is incomplete.** Specialist stores retain their own records and semantics; not every specialist transition, development task, code review or CI event is connected through one lifecycle. Upgrade path: add source-preserving specialist adapters and verify cross-module references before any lesson can be proposed.
4. **Learning validation is not independent real-world proof.** Some current lesson comparisons use caller-supplied outcomes; held-out provenance, independent case authentication and measured real-world transfer remain unverified. The hardening branch adds a separate preregistered evaluation protocol and protected browser trust boundary, but no trusted verifier/key or eligible real cohort exists (N=0). Upgrade path: connect an independently operated evaluator and introduce independently sourced held-out cases and pre-registered transfer evaluations.
5. **Provider integration and isolation are incomplete.** The isolated hardening branch implements the Runtime NullAdapter default and a bounded ModelAdapter wrapper with registration, AI/egress permissions, per-request owner approval, timeout/failure-as-data and post-approval permission revalidation. Learning Kernel provider memory access always requires egress and ignores caller-declared local status. No concrete provider is connected; trusted local-runtime attestation, independent same-origin/XSS boundary review and real provider substitution remain open.
6. **Development capture is only partially automated/attested.** Owner-triggered public GitHub Actions and review-metadata importers capture bounded neutral metadata; private CI, raw logs/artifacts, source diffs and full development-task provenance are not ingested or authenticated. Manual task capture remains owner-reported. Upgrade path: add least-privilege provenance-verifiable ingestion only after privacy/security review.

7. **Real-world intelligence-efficiency gains are not yet measured.** The current test suites establish bounded mechanisms and regression behavior; they do not establish independent user-level time savings, cost savings, improved decision quality or positive ROI against a real workflow baseline. Upgrade path: pre-register a real-use comparison with a defined baseline, representative cases, quality/safety guardrails and independently auditable outcome evidence before making measurable efficiency claims.

These limitations must remain visible in v1.0 documentation and release claims. Do not attempt to resolve them as opportunistic v1.0 work.

7. **Outcome history is append-only by API, not externally immutable.** Native Store corrections retain prior outcome/evidence snapshots and require a reason; SHA-256 v2 detects edits unless the local executable rewrites both data and digest.

8. **Cross-tab safety depends on the Web Locks API.** Official Native Store mutators now run inside one origin-wide exclusive writer lock; direct same-origin storage writes can still bypass it. Browsers without Web Locks fail closed for Native Store mutations.


## Hardening candidate status — 2026-12-30

The isolated hardening branch has passing exact-head regression and browser acceptance evidence: Node 22/24/26 each 415 total, 414 passed, 0 failed and 1 intentional TODO; Chromium browser acceptance and candidate source hash-manifest PASS on head `c847230784c192904f83d25ef4a638eef449a408` (Node/hash run 52713808953; browser run 52713808987). These are regression/mechanism results only. Independent evaluator verifier/key and real held-out cohort remain absent (N=0), real workflow efficiency/ROI is unmeasured, and the documented manual device/profile/accessibility/quota gates remain open. Draft PR #41 is not production release approval.


## Provider adapter implementation update — 2026-12-30

The earlier provider-boundary debt entry predates the implementation on the isolated hardening branch. Runtime now exposes the exact NullAdapter as its default; the bounded ModelAdapter wrapper requires registration, AI + egress permissions and per-request owner approval, then rechecks live grants/registration immediately before driver invocation. Provider memory projection always requires egress and ignores `descriptor.local`. No concrete model or local runtime is connected. Open work is trusted host-side local attestation, independent review of the same-origin/XSS boundary, real provider substitution tests and provider terms/cost/retention controls. Production refs and the frozen benchmark remain unchanged.


The sole adapter TODO is real-provider substitution across external and trusted local adapters. No concrete provider has been approved or connected; the NullAdapter/ModelAdapter contract behaviours are now actively tested.
