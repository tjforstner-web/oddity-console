# AVX-ASC-01 — Autonomous Stewardship Safeguards & Continuity

Permanent, binding, architecture-controlling. Rating frozen **3.8/5**;
this directive does not move it. Autonomy without accountability is
not excellence; responsibility without resilience is not stewardship.

Implementation: `site/assets/stewardship.js` (+ panel
`site/assets/stewardship-ui.js` on the Intelligence page).
Acceptance tests: `tests/stewardship.test.js`. Mechanism only until
independently verified on real records — no status here is VERIFIED
on same-model review.

## 1. Self-preservation & operational continuity
- `createBackup` — manifest with per-store counts + integrity hashes;
  refuses empty backups and secret-like fields (name-based detection,
  disclosed limit).
- `verifyBackup` / `detectCorruption` — recompute hashes; corruption,
  missing/unmanifested stores and count mismatches are reported,
  never silently repaired.
- `testRestore` — restoration is **tested** in an isolated sandbox
  (restored manifest must equal backup manifest), not merely asserted.
- `restoreBackup` — requires explicit owner approval; refuses a
  backup that fails verification (historical integrity is never
  sacrificed to make recovery appear successful); returns a rollback
  snapshot of current state.

## 2. Self-criticism & intellectual accountability
- `selfCriticize` — challenges missing counter-evidence search,
  unstated assumptions, stale/undated evidence, training/evaluation
  leakage (overlap case IDs), and <2 independent roots. It can only
  **downgrade** confidence; surviving it is not proof.

## 3. Security, privacy & trust
- Least privilege by construction: grantable scopes are an allowlist
  (`investigate`, `draft`, `test`, `backup`, `restore-test`,
  `monitor`, `propose-improvement`). Protected scopes — deploy,
  publish, spend, credentials, permissions, destroy-history,
  change-frozen-scoring — can **never** be delegated.
- The system cannot grant itself authority: grants require owner
  action plus substantive readiness evidence, and expire (30 days
  default).

## 4. Resource & operational intelligence
- `assessResources` — cost per **verified** result, budget flags for
  compute/storage/processing; resources consumed with zero verified
  results are flagged unsustainable.

## 5. Reversibility & authority control
- Every grant: defined scope, readiness evidence, expiry, owner
  revocation (`revokeAuthority`), incident suspension, audit via the
  grant record. Restore returns a rollback snapshot. Autonomy expands
  incrementally through demonstrated reliability only.

## 6. Incident response & fail-safe
- `declareIncident` — suspends all granted authority, preserves an
  evidence hash, status `contained`; nothing concealed.
- `closeIncident` — requires substantive corrective action, a passed
  recurrence test, and owner action to lift suspension.

## 7. Stewardship acceptance standard
- `acceptanceGate` — all seven criteria required or FAILED. The gate
  **never emits VERIFIED**: it cannot distinguish a real auditor from a
  self-asserted string, so VERIFIED status is awarded externally by a
  genuinely independent auditor, never self-awarded here.
- Auditor REJECT (same-model, 2026-12-26) and fixes: `checkAuthority`
  now fails closed (protected/unknown scopes, forged grants, garbage
  dates, revocation shadowing all deny); multi-incident suspension
  tracking (closing one incident cannot lift another's suspension);
  `detectCorruption` rejects empty/missing manifests; secret-key
  coverage expanded + snapshot-before-scan (getter TOCTOU closed);
  self-criticism validates confidence in [0,1], future-dated evidence
  and omitted leakage/root records downgrade; grant duration capped
  at 90 days; UI no longer fabricates an empty-store pass.
- Greater responsibility requires greater accountability. An increase
  in autonomy is justified only by independent evidence of reliable,
  secure, transparent, recoverable performance.

## Honest limits
Hashes are tamper-evidence (cyrb53), not cryptography or external
anchoring. Secret-field refusal is name-based. Authority/incident
records are local and self-asserted. Physical-device, live and
independent-auditor verification remain outstanding. Tyson retains
ultimate ownership and authority over protected decisions.

PROTECT WHAT YOU BUILD. CHALLENGE WHAT YOU BELIEVE. RECOVER WHAT
FAILS. EARN EVERY INCREASE IN AUTHORITY.


## V1 owner-assertion boundary

The stewardship and recovery APIs are browser-local. The legacy ownerApproved option passed to restoreBackup is a local workflow assertion only, not authenticated identity. A local boolean cannot distinguish the repository owner from another person or script able to operate the same browser profile. Backup verification and restore integrity checks do not authenticate the operator. V1 therefore labels these controls as “Owner assertion (local, not authenticated)” and makes no trusted authorization claim. A future authenticated identity boundary would require a separate design and review.
