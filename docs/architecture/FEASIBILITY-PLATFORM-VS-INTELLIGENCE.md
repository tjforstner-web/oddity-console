# Feasibility: working platform vs proven native intelligence

**Status: IMPLEMENTED — UNVERIFIED (same-model implementation and tests;
not independent corroboration, not owner-accepted).**
Branch-only work. Nothing deployed, nothing published, frozen grader
unchanged. Rating remains **3.8/5**; the **4.5 goal is not achieved**
and nothing in this milestone moves it.

This document exists because "is ApexVoidX feasible?" is two different
questions with two different evidence bars. Conflating them is how a
working demo gets sold as proven intelligence, or how an unproven
intelligence claim gets used to dismiss a platform that actually runs.
The two gates below are assessed separately, and neither substitutes
for the other.

## Gate 1 — working platform

Question: can one domain-agnostic record model carry a claim from
intake to a locked, reviewable, exportable record — in more than one
non-crypto domain — without changing the core per domain?

### Criteria and result

| # | Criterion | Result | Evidence |
|---|---|---|---|
| P1 | Versioned core schema for claim / evidence / assessment / prediction / resolution / review, domain-agnostic, with provenance, explicit unknowns, and explicit abstain fields | **Pass (as tested)** | `site/assets/core-schema.js` (`apexvoidx.core.v1`, 582 lines after auditor hardening). Unknown schema versions refused; abstaining assessment must have `headlineProbability === null` + named reasons; a core record can never carry `published: true`. |
| P2 | One non-crypto domain end-to-end adapter (economics official-statistics: CPI / policy-rate style) with `normalizeClaim` / `evidenceRequirements` / `resolutionSource` / `validate`, no network fabrication, fixtures labelled synthetic/hypothetical | **Pass (as tested)** | `economics-official-statistics` adapter in `site/assets/domain-adapters.js`. Fixtures carry `provenance.origin: "synthetic-fixture"`, `synthetic: true`, `example.test` URLs, "Hypothetical fixture" passages; the core schema refuses synthetic evidence wearing a real-looking URL. |
| P3 | A second adapter in a different domain proving schema reuse | **Pass (as tested)** | `science-measurement` adapter (temperature anomaly / seismic magnitude / CO₂ style). Both domains produce identical core claim/evidence record shapes and run the identical flow into one hash-chained ledger. |
| P4 | End-to-end flow: claim intake → evidence support/contra → CE assessment → Vault/CE store save → prediction-ledger lock (future resolution, locked comparator) → human review queue (approve / reject / request-evidence, nothing publishes, decision recorded, agent cannot self-approve) → export bundle JSON (vault + ledger + reviews) that validates and imports | **Pass (as tested)** | `site/assets/platform-flow.js` reuses the existing CE store and prediction ledger keys (no parallel stores). Bundle validates (core records + ledger hash chain + vault store validation + cross-references), imports into an empty store, re-import is idempotent, tampered bundles are refused. Review approval sets `published: false` and `publicationStatus: "unpublished"` — approval is not publication. |
| P5 | Minimal UI on the intelligence page: visible Vault / Ledger / review queue / metrics + export button, honest labels | **Pass (as tested, headless vm only)** | `#platform` section in `site/intelligence/index.html` + `site/assets/platform-ui.js`. Physical-device / real-browser visual check **not run** — blocked on owner preview/deploy authorization (register A8). |
| P6 | Honest metrics: counts, resolved N, Brier null when N=0, coverage/abstention, review-queue counts, cohort 45/60 labelled recorded-not-live, no accuracy claim | **Pass (as tested)** | `computeMetrics` in `platform-flow.js`; panel shows `Brier: null (N=0 — no accuracy claim)`, coverage/abstention from core assessments, review counts, `Cohort: 45/60 (minimum 48; recorded 2026-12-26, not live-read by this panel)`, rating line. |

Gate 1 verdict: **the platform path is feasible and demonstrated as a
mechanism** — one schema, two domains, governed stores reused, human
gate intact, export/import round-trip. This is a statement about
plumbing, not about whether the assessments are *right*.

### Measured cost of the second domain

Measured on the delivered files, not estimated:

- `core-schema.js`: 582 lines (written once; includes the auditor
  hardening below).
- `domain-adapters.js`: 489 lines total, of which the shared
  interface/registry/fixture/validation helpers are ~215 lines.
- Economics adapter section: **124 lines** (incl. section markers)
  plus a 16-line declarative spec.
- Science adapter section (the second domain): **127 lines** incl.
  markers plus an 18-line spec — i.e. adding a domain cost ~145
  lines of adapter code,
  **zero changes** to core schema, Competitive Engine, CE store,
  prediction ledger, platform flow, or UI, plus fixture/validation
  tests reusing the same harness (`runDomain` in
  `tests/feasibility-platform.test.js` runs both domains through the
  identical assertions).
- `platform-flow.js`: 1375 lines (flow + metrics + bundle integrity /
  atomic import).
- `platform-ui.js`: 161 lines.
- New tests: `tests/feasibility-platform.test.js` (schema, adapters,
  both-domain end-to-end, review refusals, bundle tamper, metrics,
  UI wiring + vm behaviour, this doc).

Interpretation, honestly bounded: a new *well-structured* domain
(official release / named dataset settles a numeric threshold) is
cheap because the schema was designed around that shape. (Line counts
re-measured after the auditor-hardening pass below; the original
delivery measured ~115 lines for the science section before the
shared validation hardening was factored into helpers + specs.) Domains
without a clean settler (contested narratives, legal outcomes,
multi-causal claims) will cost more — mostly in `resolutionSource`
and evidence-requirement design, not code volume — and some may not
fit a threshold/comparator shape at all. Two adapters prove reuse;
they do not prove universality.

### Auditor REJECT hardening (2026-12-27)

An independent-feasibility audit rejected the first delivery in five
areas; all were fixed with regression tests in
`tests/feasibility-platform.test.js` (same-model tests, still
UNVERIFIED):

- **Review identity:** reviewer/submitter ids are compared normalized
  (trim/case/whitespace), so the submitter cannot reappear as a
  "different" reviewer; `pending` is not a decision and a review
  cannot be re-decided to pending; pending reviews carry no decision
  artefacts.
- **Synthetic labelling:** evidence URLs are judged by parsed
  hostname (no userinfo, no substring tricks); example.* hosts and
  hypothetical-fixture markers require synthetic provenance and vice
  versa (relabel refused both directions, including claim/evidence/
  assessment/review/prediction cross-checks); locking a synthetic
  claim preserves the label in the ledger subject (`synthetic-*`),
  a hashed `synthetic` flag + label, and every ledger evidence
  entry — locking synthetic as real is refused.
- **Bundle integrity:** SHA-256 over the canonical form of all
  sections except the integrity block; all sections required,
  unknown sections refused; metrics are recomputed from bundle
  contents (re-hashing tampered metrics still fails); raw ledger
  records/resolutions are cross-checked field-by-field against
  their core counterparts; import plans every merge before writing
  and rolls back all keys on any failure (no partial import). The
  hash is tamper-evidence, not a signature.
- **Honest metrics/UI:** synthetic records are inventoried in
  `syntheticCounts` and excluded from real Brier/resolved-N/
  coverage/abstention; an invalid ledger is flagged
  `INVALID LEDGER` with Brier null; Brier at resolved N<20 carries
  an explicit small-N caveat in metrics and in the panel.
- **Adapters:** claim text must exactly match the canonical sentence
  its structured fields generate (unit, settler/resolution spec and
  claim-id binding likewise); domain mismatches, extra claim/input/
  domainFields fields, and non-string text fields are refused; id
  collisions at intake/lock are refused (identical re-intake stays
  idempotent); a named settler (jurisdiction, or dataset+baseline,
  plus period and future deadline) is required before locking;
  future `retrievedAt` is refused with or without an explicit clock.

None of this moves Gate 2: it hardens the recording plumbing, it is
not accuracy evidence. Rating remains **3.8/5**, 4.5 not achieved.

## Gate 2 — proven native intelligence

Question: has ApexVoidX *demonstrated* — on real, resolved,
independently labelled records — that its assessments/predictions
beat fixed and sham baselines, learn from outcomes, and generalise
across domains?

### Criteria and result

| # | Criterion | Result | Evidence / blocker |
|---|---|---|---|
| I1 | Resolved locked predictions with Brier vs locked comparator (≥20 for the 4.0 route) | **Fail / not yet** | Resolved **N=0**; Brier is **null**. 9 predictions locked (per register), resolutions time-blocked Jan–Mar 2027 (B4/B5). |
| I2 | Blind cohort scoring vs fixed + sham under pre-registered bars | **Blocked** | Cohort **45/60** recorded 2026-12-26 (minimum 48, target 60); intake/scoring incomplete (B2/B3). |
| I3 | Independent human labelling with reported kappa | **Blocked** | Two labellers + adjudicator not secured (B6, owner). |
| I4 | Learning that demonstrably improves on held-out real records | **Fail / unproven** | Prior real-world learning test failed (Dec 17 record); synthetic benchmarks (incl. this milestone's fixtures) never count. |
| I5 | Cross-domain accuracy (economics/science adapters on real claims) | **Not started** | This milestone's adapter runs are synthetic fixtures only. No real CPI/science claim has been assessed, locked, resolved and scored through the adapters. |
| I6 | Independent reproduction / external audit | **Blocked** | No external auditor has reproduced results from sealed records (B7). Same-model tests — including this milestone's — are not corroboration. |
| I7 | Rating reassessment to 4.0 / 4.5 | **Not achieved** | Rating frozen **3.8/5**. 4.5 requires the I1–I6 chain plus replication (≥50 resolved, calibrated) per the proposed criteria; none of that evidence exists yet. |

Gate 2 verdict: **proven native intelligence is not established.**
The platform can now *record* the evidence that would prove or
disprove it — locked before resolution, comparator attached, human
review recorded, exportable for an auditor — but recording capacity
is not demonstrated intelligence.

## What passes, fails, is blocked — one view

- **Passes (mechanism, as tested):** core schema validation; two
  domain adapters; end-to-end flow in both domains; Vault + ledger
  reuse with hash chains; human review queue with no-self-approve
  and no-publish; bundle export/validate/import/idempotence/tamper
  refusal; honest metrics (Brier null at N=0); UI panel wiring.
- **Fails / unproven:** real-world accuracy in any domain; learning
  improvement on real records; cross-domain generalisation;
  calibration; any rating above 3.8/5.
- **Blocked:** cohort completion + blind scoring (B2/B3, time/intake);
  prediction resolutions (B4/B5, calendar); independent labellers
  (B6, owner); external reproduction (B7, evidence); physical-device
  UI check (A8, owner authorization); deployment/publication (owner
  gate, not requested here).

## Risks and known gaps

1. **Fixture realism.** Synthetic passages are cleaner than real
   evidence (exact provenance, clear stance). Real captures will hit
   incomplete provenance, stance/passage mismatch and copied-source
   collapse far more often; abstention rates will be higher and
   coverage lower than the fixture flow suggests.
2. **Threshold-shaped bias.** Both adapters settle numeric thresholds
   against an official release. That is the easy shape. Claims
   without a settler need a different resolution design or must stay
   un-lockable — the flow already refuses to lock without a deadline
   and evidence, which is the correct failure mode.
3. **Backup inventory gap — closed by A17.** Platform
   claims/evidence/reviews live under `apexvoidx-platform-v1`, now in
   the stewardship backup inventory/allowlist (26 static known
   stores) together with its quarantine keys
   (`apexvoidx-platform-v1.corrupt`, `.corrupt.2`–`.100` discovered
   gap-tolerantly on collect, named by `backupAllowlist()` for
   restore, `.corrupt.1`/`.101` refused unknown). Corrupt platform
   bytes are quarantined byte-for-byte by platform-flow into a
   CAS-claimed slot and refused on load and on the write path;
   stewardship shape warnings mirror the platform loader's refusal
   criteria; export/inspect/CAS-restore/rollback round-trip and
   secret-scan refusal are tested
   (`tests/platform-backup-inventory-a17.test.js`, suite 456/456).
   Limits: manifest counts the platform object as 1 record, browser
   download/import not owner-tested, same-model tests UNVERIFIED.
4. **Review identity is a typed id.** The queue enforces human-kind +
   not-the-submitter (normalized id comparison) + recorded rationale,
   but identity is
   self-asserted in a local browser. That is proportionate for a
   local single-owner tool; it is not authentication, and must not
   be described as such.
5. **Local-only storage.** Everything lives in one browser's
   localStorage (CAS-guarded against rival tabs, with the documented
   check-then-write race window). No sync, no server, no anchoring —
   external timestamp anchoring remains register item A7 (blocked,
   owner method decision).
6. **Metric temptation.** Counts, coverage and queue numbers are
   activity, not quality. The panel labels them as such and keeps
   Brier null at N=0; any future "accuracy" display must be gated on
   resolved N and comparator, or it becomes the comfort-inflation
   this project has repeatedly had to correct.
7. **Same-model verification.** Implementation and tests are
   same-model work: **UNVERIFIED**. An independent auditor should
   re-run the flow, attempt bundle tampering and self-approval
   bypasses, and check the UI on real devices before Gate 1 is
   called verified.

## Bottom line

Feasible as a working platform: **yes, demonstrated as a mechanism**
across two non-crypto domains at a measured marginal cost of ~115
lines per additional well-structured domain. Proven as native
intelligence: **no** — resolved N=0, cohort incomplete, labelling and
reproduction blocked, rating **3.8/5**, **4.5 not achieved**. The
value of this milestone is that Gate 2's evidence can now be
collected through one governed path instead of ad-hoc records; the
evidence itself still has to arrive, resolve, and beat the baselines.
