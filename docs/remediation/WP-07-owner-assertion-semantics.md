# WP-07 — Owner assertion semantics

**Findings:** AVX-07, G-04  
**Decision:** OWNER DEFAULT APPLIED — subject to reversal on owner override.  
**Status:** Compatibility-preserving code comments, Intelligence UI copy, and regression tests are on this draft branch. Node 22/24/26 and ACI hash passed on head 4600d50ab06ff8e4c09b216a57100d109845a94d; Chromium result is still pending.  
**Named verification owner:** ApexVoidX remediation agent.

## Decision record

**Options:** (1) build authenticated owner identity/trusted authorization; (2) define V1 as a single-user local application and label owner confirmations as local owner assertions.  
**Chosen path:** Option 2. No trusted authorization boundary is built in V1. A browser-local boolean is not authentication and must not be described as such.

**Tradeoff:** Keeps V1 local and dependency-light, but does not protect against a malicious script, browser profile compromise, or a user with local storage access. A local assertion remains useful as an explicit workflow acknowledgement, not as proof of who made it.

**User-facing label:** “Owner assertion (local, not authenticated)”. The Intelligence lesson approval, retraction, and outcome-correction controls now say that the checkbox is a local assertion and does not authenticate identity. Status messages repeat this limitation.

## Compatibility decision

The historical `ownerConfirmed` property remains in existing event payloads and call shapes so the append-only governance ledger and existing browser data are not silently rewritten. The existing function parameter and payload name `ownerConfirmed` is retained for call-site and serialized-ledger compatibility. Governance comments and refusal messages explicitly describe that boolean as a local assertion, not a trusted authorization boundary. The old serialized key is documented as a compatibility name only.

No server identity provider, signed session, secret, telemetry, or network dependency is added. The decision explicitly accepts the single-user local boundary for V1.

## Regression evidence

Added `tests/owner-assertion-semantics.test.js`:
- checks that the UI names the control “Owner assertion (local, not authenticated)”;
- checks that the copy explicitly states the checkbox does not authenticate identity;
- checks that governance source documents the local-only assertion and historical key compatibility;
- rejects new UI copy claiming authenticated owner identity.

Fail-before branch `verification/wp-07-owner-assertions-red-before-20261230`, baseline `4c48b184315cb4ec7e65391bbd6368bd4ff16e3a`, commit `43be7d04f340bb21a46e994f154df0808c23126b`: Node 22/24/26 all FAILED on the new visibility test. Node 22 reports 382 tests / 375 passed / 1 failed / 6 TODO; the failing assertion found the old unqualified approval label instead of “Owner assertion (local, not authenticated)”. ACI hash passed.

Pass-after head `988cae1384bb7d8081521472913cdc06b047a6ca`: Node 22/24/26 PASS, ACI hash PASS, Chromium browser acceptance PASS. Node 22 reports 382 tests / 376 passed / 0 failed / 6 TODO. No local test run is claimed.

## Remaining limitations

V1 does not authenticate the owner. This is a deliberate scope decision, not a security fix that closes the trusted-identity gap. G-04 remains a scoped limitation under the owner default; it must not be represented as an authentication capability. Owner may override this default later; reversal requires a follow-up PR and a separate trusted-identity design.

---

**Pull request discipline:** Draft only. No merge to main or gh-pages until WP-01 is independently verified. AI-authored; requires substantive human owner review.