# WP-07 — Owner assertion semantics

**Findings:** AVX-07, G-04  
**Decision:** OWNER DEFAULT APPLIED — subject to reversal on owner override.  
**Status:** Expanded compatibility-preserving disclosures cover lesson governance, owner recovery, Native Store start-empty, stewardship restore, local signal promotion, and candidate strategy-promotion gates. Exact implementation head `3a8b670205b28457aa6d2f5d42bf7a6a81eb7e33` passes Node 22/24/26, ACI hash, and Chromium browser acceptance.  
**Named verification owner:** ApexVoidX remediation agent.

## Decision record

**Options:** (1) build authenticated owner identity/trusted authorization; (2) define V1 as a single-user local application and label owner confirmations as local owner assertions.  
**Chosen path:** Option 2. No trusted authorization boundary is built in V1. A browser-local boolean is not authentication and must not be described as such.

**Tradeoff:** Keeps V1 local and dependency-light, but does not protect against a malicious script, browser profile compromise, or a user with local storage access. A local assertion remains useful as an explicit workflow acknowledgement, not as proof of who made it.

**User-facing label:** “Owner assertion (local, not authenticated)”. This applies across lesson approval/retraction/correction, recovery-package merge, Native Store start-empty, stewardship restore, local signal promotion and candidate strategy-promotion gates. Relevant interface labels/status messages, comments and API refusal text explicitly say that the checkbox/boolean is a local assertion and does not authenticate identity.

## Compatibility decision

The historical `ownerConfirmed` property remains in existing event payloads and call shapes so the append-only governance ledger and existing browser data are not silently rewritten. The existing function parameter and payload name `ownerConfirmed` is retained for call-site and serialized-ledger compatibility. Governance comments and refusal messages explicitly describe that boolean as a local assertion, not a trusted authorization boundary. The old serialized key is documented as a compatibility name only.

No server identity provider, signed session, secret, telemetry, or network dependency is added. The decision explicitly accepts the single-user local boundary for V1. Existing boolean names such as ownerConfirmed, ownerConfirmedEmpty and ownerApproved remain for compatibility and must not be described as identity proof.

## Regression evidence

Added and expanded `tests/owner-assertion-semantics.test.js`:
- checks lesson controls and status copy disclose local, unauthenticated owner assertions;
- checks recovery-package merge and Native Store start-empty disclosures;
- checks stewardship restore and its error copy do not imply authenticated identity;
- checks local signal promotion and candidate strategy gates use local-assertion wording;
- checks resilience status copy, local-restore guidance and specialist asset source disclosures;
- checks the governance compatibility field remains documented without claiming identity authentication;
- rejects new UI copy claiming authenticated owner identity.

Fail-before branch `verification/wp-07-owner-assertions-red-before-20261230`, baseline `4c48b184315cb4ec7e65391bbd6368bd4ff16e3a`, commit `43be7d04f340bb21a46e994f154df0808c23126b`: Node 22/24/26 all FAILED on the new visibility test. Node 22 reports 382 tests / 375 passed / 1 failed / 6 TODO; the failing assertion found the old unqualified approval label instead of “Owner assertion (local, not authenticated)”. ACI hash passed.

Earlier pass-after head `988cae1384bb7d8081521472913cdc06b047a6ca`: Node 22/24/26 PASS, ACI hash PASS, Chromium browser acceptance PASS. Node 22 reported 382 tests / 376 passed / 0 failed / 6 TODO. That head covered the first lesson-governance disclosure only. The current expanded test/source head is newer and has not yet returned its exact-head CI result; its ACI manifest includes refreshed hashes for superstructure.js and multiplication.js. No local test run is claimed.

## Remaining limitations

V1 does not authenticate the owner. This is a deliberate scope decision, not a security fix that closes the trusted-identity gap. G-04 remains a scoped limitation under the owner default; it must not be represented as an authentication capability. Owner may override this default later; reversal requires a follow-up PR and a separate trusted-identity design.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.