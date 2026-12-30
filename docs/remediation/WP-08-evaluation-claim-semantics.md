# WP-08 — Evaluation gate semantics decision

# WP-08 — Evaluation semantics

**Findings:** AVX-08, G-08  
**Decision:** OWNER DEFAULT APPLIED — subject to reversal on owner override.  
**Status:** Decision recorded; code/UI relabeling and source-attested holdout implementation pending.  
**Named verification owner:** ApexVoidX remediation agent.

## Decision record

**Options:** (1) retain “validated” labels for caller-supplied comparisons; (2) describe caller-supplied comparisons as internal gates and reserve stronger validation claims for source-attested cases plus independent holdout evidence.  
**Chosen path:** Option 2. No independent holdout is built in V1.

**Tradeoff:** Internal tests can still gate changes, but they cannot establish independent predictive validity or external generalization.

**User-facing label required:** “Internal caller-supplied comparison gate passed” (or equivalent exact qualification). Avoid “validated”, “independently validated”, “proven”, and similar claims absent independent source-attested holdout evidence. Preserve negative results and record case provenance.

## Remaining implementation

Relabel code/docs/UI and add tests for labels, caller-supplied case provenance, missing/invalid source attestations, holdout separation, and negative outcomes. This PR records the decision only; no runtime change or test is claimed.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored change; requires substantive human owner review.