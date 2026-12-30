# Model Provider Boundary Audit — ApexVoidX

Audit branch `agent/model-provider-boundary-audit`, prepared as audit-only PR #34.
The source snapshot is pinned to base `143182ba2c70dff7b1faca760c494481e72a6136`;
the PR adds audit evidence, documentation and tests only, not shipped `site/`
runtime code. This is an assessment of the present source tree, not a provider
security certification or permission to activate a provider. The separate #29–#33
product stack has since been merged into `main`; `gh-pages` remains unchanged.
The frozen grader formula and 3.8/5 benchmark remain untouched.

## Headline finding (demonstrated)

**No concrete AI provider, SDK, inference endpoint or inference credential is connected.** The shipped app now has a bounded `NullAdapter` default and a permission/owner-approval-checked `ModelAdapter` wrapper; no model driver is installed or activated. Runtime exposes the exact NullAdapter as its default. This demonstrates a default-off, failure-as-data adapter boundary, but does not yet demonstrate real-provider substitution, trusted local-runtime attestation or isolation from compromised same-origin code. The risk is no longer “no adapter contract”; it is trusting a future provider driver or host integration without independent boundary review.

## 1. Dependency inventory (evidence)

### AI providers / SDKs / model-specific behaviour
- Grep of `site/`, `tests/`, `docs/`, `scripts/` for
  `openai|anthropic|claude|gpt-|gemini|llama|ollama|huggingface|mistral|cohere`
  returns **zero provider integrations**. Matches are only secret-pattern
  regexes: `site/assets/native-browsing.js:171,517-519` (redaction of
  token/api-key/bearer strings) and `site/assets/stewardship.js:21,25`
  (secret scan refusing export/import of key-like material, incl. `sk-…`).
- The repository has a `package.json` and locked development tooling (including
  Playwright for browser tests), but no AI-provider SDK dependency or model client.
  Shipped application modules are dependency-free IIFEs (`site/assets/*.js`,
  50+ files); no provider endpoint or inference call is present.

### Network egress (complete list)
Five `fetch` occurrences exist in shipped code: three application fetch
call sites plus two service-worker `self.fetch()` calls. Application:
1. `site/assets/console.js:80` — same-origin `data/status-log.json`.
2. `site/assets/intelligence.js:433` — same-origin
   `../data/intelligence-signals.json`.
3. `site/assets/native-browsing.js:1785` — allowlisted external APIs only.
Service worker (same-origin cache/fetch handling, not application-origin
egress and not AI-provider endpoints):
4. `site/sw.js:119` — `self.fetch(url.href, …)` GET, same-origin credentials.
5. `site/sw.js:216` — `self.fetch(request)` fetch-event passthrough.

Native Browsing allowlist (`site/assets/native-browsing.js:38-49`), six
public read-only APIs: HN Algolia, OpenAlex, Crossref, USGS, Wikipedia,
DexScreener. No credentials sent; owner-enabled, budget-capped, recorded-only
(per charter/register). CSP enforces the same boundary in the browser:
`site/intelligence/index.html:7` `connect-src 'self'` + those six Native Browsing origins +
`https://api.github.com` for the separate owner-triggered, tokenless public CI
summary import. `site/index.html:7`, `site/scanner/index.html:7` and other pages
use `connect-src 'self'` only; `form-action 'none'`, `object-src 'none'`.
No WebSocket/EventSource/sendBeacon anywhere in `site/`.

Residual egress: outbound **links** (x.com, solscan, pump.fun — user-clicked,
no data sent by the app) and Google Fonts references in some legacy pages
(`fonts.googleapis.com`/`gstatic` in HTML; note CSP `font-src 'self'` blocks
them on CSP-bearing pages — a pre-existing inconsistency, cosmetic).

### Data residence
18 asset modules use `localStorage`; memory/evidence/Vault/ledger state is
browser-local. No server, no account, no telemetry, no analytics. Export is
owner-initiated file download with secret scanning
(`site/assets/stewardship.js:21,25`).

## 2. AI-independence verification (demonstrated vs unverified)

Charter requirement (`docs/architecture/NATIVE-INTELLIGENCE-CHARTER.md:32-36`):
external/local AI optional interchangeable extension; native core must start,
retrieve, investigate supported workflows and recover with no provider
credentials and offline; deterministic/native/local-model/external-model
reasoning labelled distinctly.

Demonstrated on this base:
- Discovery (Native Browsing capture), Investigation (Scanner claim-check),
  grading (`site/assets/grader.js` — deterministic logic, no DOM or network),
  and memory/evidence preservation (local stores) operate without a model
  provider. The default NullAdapter returns `unavailable` as data, with no
  network or memory access, and is exposed by Universal Runtime. The wrapper
  tests require live provider registration, AI+egress grants, owner approval,
  bounded payloads, timeout/abort, untrusted output labels and no score or
  publication effect. These are mechanism/contract tests; no provider is active.
- Offline: same-origin data fetches fail closed to local state; grading and
  Vault operations are local. This audit agent's own manual browser-runtime
  verification was UNVERIFIED because Chromium startup was blocked. That is
  distinct from the product's separate GitHub Actions Chromium acceptance,
  which passed on the integrated main candidate; CI smoke is not manual
  cross-profile restore or provider-adapter runtime verification.

Unverified / absent:
- A bounded adapter interface exists: NullAdapter is the Runtime default;
  ModelAdapter requires a registered provider, AI permission, external-egress
  permission and exact owner approval for each request. Permissions and
  registration are rechecked immediately after async approval and before
  invoking the driver. Provider output is untrusted candidate material only.
- The current wrapper is a same-origin application boundary, not a hardened
  sandbox against XSS/compromised first-party code. It does not establish
  trusted local-model identity or a secure provider host. No concrete provider
  is connected; external/local provider substitution and host attestation
  remain unverified.
- The Learning Kernel's provider-access surface
  (`site/assets/learning-kernel.js` `createProviderAccess`) always requires
  explicit external egress and does not trust a descriptor `local` flag.
  This prevents a caller-declared local provider from bypassing the egress
  gate, but it is not a substitute for trusted host-side local-runtime
  attestation.

## 3. Architecture (current, demonstrated)

```mermaid
flowchart LR
  subgraph Browser["Owner browser (only runtime)"]
    UI[Intelligence / Scanner UI]
    Core[Deterministic core: grader, evidence foundation, ACI/CLR, learning]
    Store[(localStorage: Vault, memory, ledger, queue)]
    NB[Native Browsing - owner-enabled, budget-capped]
    UI --> Core --> Store
    NB --> Store
  end
  NB -->|allowlist + CSP connect-src| APIs[6 public read-only APIs]
  UI -.->|same-origin JSON only| Data[data/*.json]
  NoAI[AI provider: NONE] -.->|no path exists| Core
```

Implemented contract boundary (no provider connected): a single optional
adapter behind the native core, never inside grading/Vault/evidence paths.
The browser-facing Runtime exposes NullAdapter as its offline default; a
future owner-approved driver must be added only through the bounded wrapper.

```mermaid
flowchart LR
  Core[ApexVoidX core - owns memory, evidence, learning] -->|typed request, owner-approved scope| Adapter[ModelAdapter interface]
  Adapter --> Local[Local model runtime]
  Adapter --> Ext[External provider]
  Adapter --> Null[Null adapter - default, offline]
  Adapter -->|labelled, untrusted candidate output| Quarantine[Validation + provenance labelling]
  Quarantine -->|only via existing evidence gates| Core
```

## 4. Adapter contract (implemented boundary; real provider integration still requires approval)

```js
// ModelAdapter: the ONLY surface a provider may touch.
// Default implementation is NullAdapter (always available, offline).
{
  id: string,                 // "null" or an owner-approved provider ID
  kind: "none" | "external",  // no trusted local runtime is implemented
  capabilities: {
    tasks: string[], offline: boolean, network: boolean,
    memoryAccess: false
  },
  complete(request: {
    task: "summarize"|"challenge"|"explain"|"extract",
    input: string,            // bounded, minimized caller-provided text
    scope: "public"|"owner-approved",
    timeoutMs?: number
  }): Promise<Result>
}
// The wrapper sends only {task,input,timeoutMs,signal} to driver.complete.
// NullAdapter is the actual Universal Runtime default; ModelAdapter is
// optional and requires registration + AI/egress grants + owner approval
// for every request, with live grant/registration revalidation before call.
```

Contract rules:
1. **Null by default.** Core Loop, grading, Vault, evidence, memory never
   call the adapter; only explicitly owner-enabled assist features may.
2. **Output is untrusted candidate material.** It enters only through
   existing evidence/provenance gates, labelled `local-model` or
   `external-model`, never as native reasoning, never auto-published,
   never score-affecting without the frozen process.
3. **Failure is data, not exception.** Unavailable/timeout/malformed/offline
   degrade to the deterministic path with a visible label; no retry loops;
   no silent provider fallback (switching is an owner-visible event).
4. **Data minimization + egress consent.** External kind requires per-scope
   owner approval naming exactly what leaves the browser; Vault/learning
   internals never egress. CSP `connect-src` change is part of any such
   proposal and needs separate owner approval.
5. **No credentials in repo/browser storage by default.** If a provider
   needs a key, it is owner-entered, session-scoped, excluded from
   export/backup by the existing secret scan, and revocable.
6. **Substitution test:** swapping `ext:A` → `ext:B` → `local:X` → `null`
   must change only the adapter module + required CSP line; zero core diffs.
   The test remains TODO until a concrete provider and a trusted local runtime
   are approved and independently reviewed. No fake provider is used to claim
   substitution.

## 5. Threat model (for any future provider integration)

| Threat | Current state | Required mitigation before integration |
|---|---|---|
| Vault/evidence exfiltration via prompts | Impossible: no egress path except 6 read APIs | Payload allowlist + owner scope approval; Vault/learning data classed non-egress |
| Provider output treated as evidence/native reasoning | Wrapper labels external output untrusted; no provider connected | Retain mandatory reasoning-class label; evidence gates; publication gate invariant |
| Prompt injection via captured web content | Capture is recorded-only, not fed to a model | Captured text is data, never instructions; adapter input framing + output validation |
| Credential leakage (key in storage/export) | Secret scan refuses key-like export (`stewardship.js:25`) | Session-scoped key, scan coverage test for the exact key format |
| Silent dependence / lock-in | None | NullAdapter default; substitution acceptance test; no provider types in core |
| Availability failure breaking Core Loop | Core has no provider call | Failure-as-data contract; offline test in CI |
| Retention/training on owner data by provider | No data sent | Provider terms review + owner decision recorded before enabling external kind |
| Cost runaway | No paid calls | Budget cap like Native Browsing; per-call accounting in ledger |

## 6. Weaknesses challenged (evidence-backed)

1. **No real provider substitution or host isolation exists yet.** The default
   boundary and wrapper are implemented, but no actual provider driver, trusted
   local-runtime attestation or protection against compromised same-origin code
   has been independently verified.
2. **Charter labelling requirement is implemented in the wrapper contract.**
   Real UI display/integration of concrete model outputs remains future work
   because no provider is connected. (Charter:32-36.)
3. **CSP/font inconsistency:** legacy pages reference Google Fonts while CSP
   `font-src 'self'` blocks them — harmless, but shows egress surface is not
   yet machine-audited end-to-end. The audit test pins `connect-src`; font/
   img egress pinning is a suggested follow-up.
4. **Native Browsing is the de-facto external dependency** (6 APIs). It is
   allowlisted, credential-free, owner-gated — the right pattern, and the
   template the model adapter should copy. Its failure mode (API down) is
   recorded-only degradation, already the correct semantics.
5. **Browser-level offline/CSP behaviour UNVERIFIED** in this environment
   (Chromium startup block). Node tests pin source invariants, not runtime
   enforcement.

## 7. Acceptance tests

`tests/model-provider-boundary.test.js`:
- Demonstrated (must pass now): no provider endpoints/SDKs/keys in shipped
  code; exactly five fetch occurrences (3 application call sites with
  allowlisted/same-origin targets + 2 service-worker `self.fetch()` calls);
  CSP `connect-src` matches the Native Browsing allowlist; grader runs
  deterministically with no network/provider; secret scan pattern covers
  provider key shapes.
- Demonstrated: NullAdapter default/failure-as-data, Runtime wiring, malformed
  output rejection, timeout/abort/no retry, offline equivalence and untrusted
  external output labelling are active tests.
- Proposed (one TODO): real-provider substitution across an external provider
  and a trusted local runtime. No concrete provider has been owner-approved or
  connected; local-runtime attestation and provider terms are therefore still
  open.

## Verdict

Provider independence: **default/offline adapter boundary implemented; real
provider substitution not demonstrated.** ApexVoidX retains ownership of
canonical memory and learning; NullAdapter is the actual Runtime default.
ModelAdapter is permission- and owner-approval-gated, but it is not a security
sandbox against compromised same-origin code. No real provider is active.
The next integration step requires a separately approved provider, trusted
host-side identity/attestation, independent boundary review and held-out
substitution acceptance.


## Addendum — ApexVoice privacy and egress hardening (2026-12-30)

- ApexVoice privacy hardening: browser recognition has no trusted local attestation and is denied unless both general data egress and separate voice-recognition egress are explicitly granted in Assisted/Hybrid/Autonomous mode. Remote synthesis needs general egress plus separate synthesis egress. Only an exact selected voice reported by the browser as `localService=true` is allowed without vendor egress. These grants default false, are cleared when entering Native or Private Offline, and revoke live recognition/synthesis.


## Addendum — provider boundary implementation on hardening branch (2026-12-30)

NullAdapter is the default and a permission/owner-approval-checked ModelAdapter wrapper is available without connecting a real provider. The Learning Kernel provider projection requires external egress; descriptor.local is not trusted. No local-model exemption is available until trusted host-side runtime attestation exists. The wrapper passes only bounded task/input data to a driver, never the kernel, Vault or canonical memory object. Output is untrusted external-model candidate material and has no grade/publication effect. This remains branch work pending current-head CI and independent review.


## Hardening branch verification addendum — 2026-12-30

The isolated hardening branch now contains a real NullAdapter/ModelAdapter contract rather than the original proposed-only design. Universal Runtime exposes the exact NullAdapter as its default. Active provider-boundary tests cover live registration and grants, per-request owner approval, post-approval revocation recheck, malformed output, timeouts/abort, no retry, offline equivalence and untrusted output classification. Learning Kernel memory projections require explicit egress and ignore descriptor-local claims. No concrete provider is connected; real provider substitution is the one outstanding adapter TODO. The previous `c847230...` evidence is superseded. The current executable PR #41 head is `d1ada93a2a480dac45e6ce42fe44db1d53d72af4`; exact-head Node 22/24/26 and candidate/released hash manifests pass in run 52722830152 (Node 22: 423 total, 422 passed, 0 failed, 1 intentional real-provider-substitution TODO), and Chromium product acceptance passes in run 52722830358. This is not certification of a same-origin/XSS security sandbox or a trusted local-model runtime.


## Adversarial follow-up — in-flight revocation (2026-12-30)

The wrapper snapshots the configured driver method and polls live provider registration, AI permission and egress permission during an active request. Revocation aborts the provided signal and returns refusal. This is best-effort: a driver may ignore AbortSignal and data already transmitted cannot be recalled. The wrapper is still same-origin code, not a sandbox against compromised first-party JavaScript. A separately reviewed isolated provider boundary is still required; no real provider is connected.


## Same-origin surface challenge — 2026-12-30

A targeted static scan of the site JavaScript found one direct HTML sink in the legacy story counter (site/js/counter.js). Its current values were derived from fixed labels and numeric date calculations, not user-controlled input; the scan did not establish an exploitable injection path. The sink was nevertheless removed: the renderer now creates paragraph elements and assigns only textContent. A regression test asserts the renderer never writes innerHTML.

The lazy Intelligence module loader inserts scripts only from its fixed, source-controlled module allowlist; the requested file name is not sourced from page input. This is not a sandbox: those modules execute with the page's same-origin authority. The service-worker message handler limits caching to same-origin paths beneath its own scope and rejects query/hash URLs; this constrains cache targets but does not protect against already-compromised page JavaScript.

The Intelligence page's meta CSP blocks inline script/eval and objects, and restricts connection targets. frame-ancestors cannot be enforced from a meta CSP; deployment infrastructure must emit an HTTP CSP header (and preferably X-Content-Type-Options, Referrer-Policy, and Permissions-Policy) to prevent cross-origin framing and set response-wide policy. Current GitHub Pages hosting does not let this repository set arbitrary response headers. The external-provider driver remains same-origin JavaScript, not an isolated security principal. A separately hosted/isolated provider bridge and an independently tested host-header policy remain release blockers.


## Current exact-head status — 2026-12-30

The current executable source/test head is `d1ada93a2a480dac45e6ce42fe44db1d53d72af4`. Node 22/24/26 and candidate + released asset hash checks passed (run 52722830152); Chromium product acceptance passed (run 52722830358). The documented `npm run dev` entrypoint now has an executable startup/HTTP smoke test. The browser test confirms the core claim/evidence/grade/Vault path, failure messaging, Vault outcome interaction, two-tab locking, post-mutation write rollback and disk-backed temporary-profile restart.

No concrete AI provider is connected. ModelAdapter cancellation is best-effort and the wrapper remains same-origin JavaScript; it is not a hardened isolation boundary. Real learning remains **N=0 / NOT VERIFIED**. Physical device, owner's actual browser profile, screen-reader, actual quota exhaustion, provider and production HTTP response-header review remain release gates.
