# WP-12 — Historical retention and redundancy decisions

# WP-12 — Retention and redundancy

**Findings:** R-01–R-05  
**Decision:** OWNER DEFAULT APPLIED — subject to reversal on owner override.  
**Status:** Retention decision recorded; no branches, pages, stores, or compatibility routes deleted or consolidated.  
**Named verification owner:** ApexVoidX remediation agent.

## Decision record

**Options:** delete/archive branches and legacy routes; consolidate stores/modules; or retain until dependency and lifecycle evidence supports a safe change.  
**Chosen path:** Retain historical branches, specialist stores, and compatibility pages with rationale. No deletion, archive, or consolidation in V1.

**Tradeoff:** Preserves provenance and rollback options at the cost of branch sprawl and operational complexity.

## Finding dispositions

- R-01 (branch sprawl): retain all branches; no branch deletion. Inventory and ownership/last-use map before any future cleanup.
- R-02 (specialist stores): retain separation; map ownership, backup, restore, and cross-store lifecycle before consolidation.
- R-03 (ALK + CLR dual capture): retain canonical ALK plus CLR projection; test duplicate/idempotent capture and partial retry before any change.
- R-04 (historical routes/pages): retain compatibility paths; establish route references/dependencies before removal.
- R-05 (large multi-responsibility modules): no aesthetic refactor. Require dependency graph, call graph, and behavior-equivalence tests before modularization.

**Tests in this PR:** none; documentation-only decision. No redundancy is marked technically resolved.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.