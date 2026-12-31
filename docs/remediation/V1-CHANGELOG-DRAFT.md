# APEXVOIDX V1 — Changelog draft (UNRELEASED)

**Release state:** DRAFT ONLY — no Version 1 tag exists and no production release is authorized.  
**Baseline:** main 4c48b184315cb4ec7e65391bbd6368bd4ff16e3a.  
**Benchmark:** frozen at 3.8/5; unchanged.  
**Audience:** internal release review.

This draft is maintained on remediation PR #56. It does not change a published changelog or imply that draft PRs have been merged.

## Proposed V1 remediation candidate

### Integrity and record handling
- Added a versioned full-record integrity representation to the Native Store draft, with explicit legacy compatibility and preview/apply/rollback migration controls.
- Guarantee limit: FNV-1a 32-bit over deterministic recursively key-sorted JSON; non-cryptographic, not RFC 8785 JCS, not collision-resistant, not a signature, and not adversarial-tamper protection.
- Added additive outcome provenance fields distinguishing owner-reported assertions from caller-supplied source references, capture timestamps, stance, freshness and verification status.

### Privacy and provider boundary
- Provider-supplied locality hints no longer bypass explicit egress authorization.
- Caller-controlled local speech flags are not treated as host locality attestations.
- No concrete external provider or trusted local runtime has been connected.

### Backup secret handling
- Added heuristic value-pattern checks for several common credential formats while retaining field-name scanning.
- Matched values are not echoed in diagnostic messages.
- Detection is incomplete and can produce false positives; this is not comprehensive secret scanning.

### Governance and evaluation semantics
- Owner confirmation controls are disclosed as local owner assertions, not authenticated identity.
- Caller-supplied treatment/control comparisons are described as internal gates only; independent holdout and source attestation are not available in V1.
- Historic append-only fields/stage names are retained for compatibility rather than silently rewriting user records.

### CSP
- The site-wide CSP was aligned with the existing credential-free GitHub importer origin.
- A new related finding AVX-11 (SUSPECTED, S2) was opened: the added api.github.com origin is permitted by a wildcard response-header rule for all pages, though the documented importer need is on Intelligence. Scope expansion is confirmed from source; no unexpected request/exploit was observed. PR #59 records the risk and least-privilege review plan.
- Live deployed response headers and Netlify deploy-context policy remain unverified pending owner-supplied evidence.

### Retention
- Historical branches, specialist stores and compatibility pages are retained. No branch/store/page was deleted, archived or consolidated.

## Automated verification observed on draft branches

The following are GitHub Actions results on exact PR heads, not local runs and not results on production main:

| Work package | Tested head | Node 22/24/26 | ACI hash | Chromium |
|---|---|---|---|---|
| WP-02 | 26a801219bac8ef18af8c3ea25245237a4ffc156 | PASS | PASS | PASS |
| WP-04 | 06395876ede699f01e166b5ae720d4648f8dddd5 | PASS | PASS | PASS |
| WP-05 | 8ffd2340970ed91bfca73d64dba1abc77a32bc1c | PASS | PASS | PASS |
| WP-06 | fadaf7be3048b6d12a5faf9bca82c354fb1d5b08 | PASS | PASS | PASS |
| WP-07 | 6a78ff011984c1a509bc7169a86b85857ad7cad2 | PASS | PASS | PASS |
| WP-08 | bd31739ee7eba7853cf02ec8088024b03a1c1a84 | PASS | PASS | PASS |
| WP-09 | e65816dea2a09a815462d66517c35e34fa9bc553 | PASS | PASS | PASS |

Red-before regression evidence:
- WP-04 baseline-only branch verification/wp-04-csp-red-before-20261230, commit ef18e8783efc86f4346c287eccd681418d537f1a: Node 22/24/26 failed two CSP-intersection assertions; Node22 382 tests / 374 pass / 2 fail / 6 TODO.
- WP-05 baseline-only branch verification/wp-05-provider-locality-red-before-20261230, commit 21a04771710e05430dc9ddd22d7c765c125ffa12: Node 22/24/26 failed five locality/egress assertions; Node22 383 tests / 372 pass / 5 fail / 6 TODO.
- WP-06 baseline-only branch verification/wp-06-secret-values-red-before-20261230, commit 39d8b90f09e12c224853ef29050994ba6a6b2916: Node 22/24/26 failed three credential-value scanning assertions; Node22 384 tests / 375 pass / 3 fail / 6 TODO.
- WP-07 initial baseline-only branch 43be7d04f340bb21a46e994f154df0808c23126: Node 22/24/26 failed the first lesson-owner disclosure test. Node 22: 382 tests / 375 passed / 1 failed / 6 TODO.
- WP-07 expanded baseline-only branch c78efa9560ffae307db357bee03177744d719f55: Node 22/24/26 failed three added recovery/Native Store/signal-promotion disclosure tests. Node 22: 384 tests / 375 passed / 3 failed / 6 TODO. Expanded implementation head 6a78ff011984c1a509bc7169a86b85857ad7cad2 passed Node22/24/26, ACI and Chromium.
- WP-08 baseline-only branch 5b65b9703fdf95e00966e7e76652201a11d2b64f: Node 22/24/26 failed the new evaluation qualification test. Node 22: 381 tests / 374 passed / 1 failed / 6 TODO.
- WP-09 baseline-only branch 5edfe899b7b86d9b77ba753de6552519611fc0e0: Node 22/24/26 failed four new provenance cases. Node 22: 384 tests / 374 passed / 4 failed / 6 TODO.

Commands confirmed in repository CI:
- npm test
- npm run test:browser

These commands were not locally re-executed by this agent in the current runtime.

## Not included / not claimed

- WP-01 release gate is BLOCKED — RULESET NOT VERIFIED. main and gh-pages report classic protection disabled; repository rulesets API returned an empty list; Netlify production deploy-context restrictions are unverified. No detector faked and no gate weakened.
- WP-03 cross-context write serialization is a scoped deferral; no no-lost-write guarantee across local stores.
- Live production CSP/header behavior remains unverified. AVX-11's wildcard allowlist scope remains an open suspected S2 risk pending least-privilege review.
- No independent source-attested holdout or real learning-improvement proof; real cohort evidence remains N=0 / NOT VERIFIED.
- No connected model provider, trusted host-local runtime attestation, or independent provider isolation review.
- G-07 full source-to-ALK coverage remains incomplete; G-10 local health report/diagnostic export is not implemented; G-11 live deploy/header evidence remains unverified.
- Repository visibility intent is unconfirmed; public default applied without changing visibility.
- Hosted multi-tenant architecture is out of scope; V1 default remains local/single-user.
- Production deployment, publication, spending, provider activation, branch deletion, historical consolidation and user-record migration are not authorized or performed.
- The benchmark rating was not increased and remains frozen at 3.8/5.

## Release prerequisites

1. Enforce and independently verify WP-01 for both main and gh-pages and verify Netlify production publishing is restricted to protected main.
2. Obtain exact-head CI PASS on every final PR head after all rebases/reconciliation.
3. Complete substantive human review of AI-authored changes.
4. Reconcile WP-02 integrity and WP-09 outcome provenance on one final integration candidate and rerun tamper tests.
5. Reconcile all other draft PRs in dependency order without bypassing production protection.
6. Keep the acceptance appendix and owner-action list attached to the release candidate and eventual tag.

**This is a release-notes draft, not a release. No Version 1 tag has been created.**