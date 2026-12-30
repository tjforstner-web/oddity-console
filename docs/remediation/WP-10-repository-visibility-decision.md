# WP-10 — Repository visibility decision record

# WP-10 — Repository visibility

**Finding:** AVX-10  
**Decision:** OWNER DEFAULT APPLIED — subject to reversal on owner override.  
**Status:** Decision recorded; no visibility change made.  
**Named verification owner:** Repository owner.

## Decision record

**Options:** change repository to private, or leave current visibility unchanged pending explicit owner direction.  
**Chosen path:** Leave the repository public. This follows the proposed default and does not mutate access or sharing settings.

**Tradeoff:** Public source exposure remains. Netlify project visibility is a separate control and must not be conflated with GitHub repository visibility.

**User-facing label:** “Repository visibility: Public (owner intent not confirmed).”

## Open item

Owner may override this default. The remediation agent will not change visibility without an explicit override. This decision does not establish that secrets or sensitive data are absent; WP-06 scanning remains separate.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.