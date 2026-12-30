# WP-11 — Gap register, ALK coverage, and local diagnostics plan

# WP-11 — Gap register and local diagnostics

**Findings:** G-01–G-12 (G-01–G-08 also tracked in primary work packages).  
**Status:** Register/deferral plan only; no runtime changes.  
**Named verification owner:** ApexVoidX remediation agent unless noted.

## Source-to-ALK coverage matrix (initial; completeness UNVERIFIED)

| Source/event | Expected capture | Current evidence/status |
|---|---|---|
| User-entered development/bug/audit task | ALK canonical event, provenance owner-entered | Prior PR #42 narrative reports coverage; recheck against current main required |
| Specialist module operation | ALK event with source module + outcome | UNVERIFIED; enumerate all specialist entry points |
| External connector/CI operation | ALK event with external source and result | UNVERIFIED; no complete source inventory |
| Failed/aborted operation | negative/failure event retained | Partial evidence in prior PR #42 narrative; exact-head regression required |
| Owner decision / promotion / rejection | governance event linked to evidence | UNVERIFIED; inspect all paths |
| Backup/restore/recovery | lifecycle event without copying secrets | UNVERIFIED |

## Gap disposition and plan

- G-01 concurrency: open; WP-03 tests + browser interleaving.
- G-02 tamper coverage: open; WP-02 field-by-field tests.
- G-03 CSP policy intersection: open; WP-04 parser test.
- G-04 trusted owner identity: OWNER DEFAULT APPLIED in WP-07; local assertions only, no authenticated boundary.
- G-05 secret value detection: open; WP-06 synthetic credential tests.
- G-06 outcome provenance: open; WP-09 source/evidence metadata tests.
- G-07 ALK capture completeness: open; complete source inventory and event coverage tests required.
- G-08 independent holdout: OWNER DEFAULT APPLIED in WP-08; stronger claims deferred until source-attested independent holdout exists.
- G-09 disconnected model monitorability: scoped limitation; no claim to monitor models that are not connected. Verification owner: remediation agent; plan: maintain adapter inventory and audit only connected paths.
- G-10 local health report/diagnostic export: open; define owner-triggered local-only report, exclude secrets/raw user content by default, add privacy tests.
- G-11 live Netlify headers/deploy: UNVERIFIED; owner supplies redacted HAR/header capture or authenticated deploy details; remediation agent compares live headers and CSP behavior.
- G-12 hosted boundary: OWNER DEFAULT APPLIED — V1 single-user local application; no hosted multi-tenant architecture.

## Diagnostic design constraints

A future health report must be owner-triggered, generated locally, omit credentials and raw user content by default, show store health/version/counts and test outcomes only, and export only after explicit user action. No telemetry, network upload, or background egress.

**Tests in this PR:** none; documentation-only. G-01–G-12 are not all closed by this register.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.