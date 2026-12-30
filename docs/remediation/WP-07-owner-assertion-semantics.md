# WP-07 — Single-user owner assertion semantics decision

# WP-07 — Owner assertion semantics

**Findings:** AVX-07, G-04  
**Decision:** OWNER DEFAULT APPLIED — subject to reversal on owner override.  
**Status:** Decision recorded; code/UI relabeling still pending.  
**Named verification owner:** ApexVoidX remediation agent.

## Decision record

**Options:** (1) build authenticated owner identity/trusted authorization; (2) define V1 as a single-user local application and label owner confirmations as local owner assertions.  
**Chosen path:** Option 2. No trusted authorization boundary is built in V1. A browser-local boolean is not authentication and must not be described as such.

**Tradeoff:** Keeps V1 local and dependency-light, but does not protect against a malicious script, browser profile compromise, or a user with local storage access.

**User-facing label required:** “Owner assertion (local, not authenticated)” wherever ownerConfirmed/ownerApproved/owner booleans are used. UI must explain that this is a workflow assertion, not identity verification.

## Remaining implementation

Update code comments, docs, and UI labels; add tests proving the label is visible and that no UI/API text claims authenticated owner identity. This PR records the decision only; no runtime label change or test is claimed.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored change; requires substantive human owner review.