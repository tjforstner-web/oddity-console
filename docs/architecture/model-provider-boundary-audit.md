# Model Provider Boundary Audit — ApexVoidX

Audit branch `agent/model-provider-boundary-audit`, prepared as audit-only PR #34.
The source snapshot is pinned to base `143182ba2c70dff7b1faca760c494481e72a6136`;
the PR adds audit evidence, documentation and tests only, not shipped `site/`
runtime code. This is an assessment of the present source tree, not a provider
security certification or permission to activate a provider. The separate #29–#33
product stack has since been merged into `main`; `gh-pages` remains unchanged.
The frozen grader formula and 3.8/5 benchmark remain untouched.

## Headline finding (demonstrated)

**The shipped application has no AI provider dependency at all.** No provider
SDK, no model endpoint, no API key handling for inference, no LLM call exists
in `site/`. ApexVoidX today is deterministic local computation plus six
allowlisted public data APIs. Provider independence is therefore currently
trivially satisfied — and completely untested as a boundary, because there is
no boundary yet: there is no adapter, no interface, and no code path where a
model could be inserted without new design. The risk is not present
dependence; it is that the first provider integration, done ad hoc, creates
the dependence this audit is meant to prevent.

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
  provider. On the rebased audit snapshot, the complete Node suite reports
  374 pass, 0 fail and 6 intentional TODOs (380 total). The six TODOs are
  proposed adapter behaviours, not successful tests. The demonstrated tests
  pin the current no-provider/no-inference-egress source invariants.
- Offline: same-origin data fetches fail closed to local state; grading and
  Vault operations are local. This audit agent's own manual browser-runtime
  verification was UNVERIFIED because Chromium startup was blocked. That is
  distinct from the product's separate GitHub Actions Chromium acceptance,
  which passed on the integrated main candidate; CI smoke is not manual
  cross-profile restore or provider-adapter runtime verification.

Unverified / absent:
- No adapter interface exists, so "replaceable" is **proposed, not
  demonstrated**. Provider switching, malformed-output handling, timeouts:
  no code path to test — marked todo in the test file, never fake-passed.
- Distinct labelling of reasoning classes is charter text; with no model
  output in the product, there is nothing yet to label in UI.
- A policy-only provider-access surface already exists in
  `site/assets/learning-kernel.js:293` (`createProviderAccess`) and
  `site/assets/runtime.js:1438-1470` (provider registry). It is not connected
  to a model adapter and this absence audit does not certify it as a hardened
  security boundary. `cleanProvider` accepts `local: true` from the supplied
  registry descriptor (`runtime.js:1444`); `createProviderAccess` trusts the
  registered descriptor's `local` flag (`learning-kernel.js:322`) and skips
  the external-egress authorization branch when it is true (`:343`). No
  provider currently calls this path, but a future adapter must never be
  allowed to self-assert that it is local. Registration and local-runtime
  attestation must be controlled by trusted host code, with explicit negative
  tests. That trust owner is not independently established by this audit.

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

Proposed insertion point (design, not built): a single optional adapter
behind the core, never inside grading/Vault/evidence paths.

```mermaid
flowchart LR
  Core[ApexVoidX core - owns memory, evidence, learning] -->|typed request, owner-approved scope| Adapter[ModelAdapter interface]
  Adapter --> Local[Local model runtime]
  Adapter --> Ext[External provider]
  Adapter --> Null[Null adapter - default, offline]
  Adapter -->|labelled, untrusted candidate output| Quarantine[Validation + provenance labelling]
  Quarantine -->|only via existing evidence gates| Core
```

## 4. Proposed adapter contract (proposal — requires owner approval to build)

```js
// ModelAdapter: the ONLY surface a provider may touch.
// Default implementation is NullAdapter (always available, offline).
{
  id: string,                 // e.g. "null", "local:<runtime>", "ext:<provider>"
  kind: "none" | "local" | "external",
  capabilities(): { tasks: string[], maxInputChars: number, offline: boolean },
  // Never throws into core paths. Resolves to a Result; failure is data.
  complete(request: {
    task: string,             // closed enum owned by ApexVoidX, not provider
    input: string,            // minimized, owner-scope-approved payload
    timeoutMs: number,        // hard cap enforced by caller via AbortSignal
    signal: AbortSignal
  }): Promise<
    | { ok: true, output: string, providerId: string, modelLabel: string,
        reasoningClass: "local-model" | "external-model" }
    | { ok: false, reason: "unavailable"|"timeout"|"malformed"|"refused"|"offline" }
  >
}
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
   changes only the adapter module + CSP line; zero core diffs. This is the
   acceptance criterion, encoded as todo tests until built.

## 5. Threat model (for any future provider integration)

| Threat | Current state | Required mitigation before integration |
|---|---|---|
| Vault/evidence exfiltration via prompts | Impossible: no egress path except 6 read APIs | Payload allowlist + owner scope approval; Vault/learning data classed non-egress |
| Provider output treated as evidence/native reasoning | No model output exists | Mandatory reasoning-class label; evidence gates; publication gate invariant |
| Prompt injection via captured web content | Capture is recorded-only, not fed to a model | Captured text is data, never instructions; adapter input framing + output validation |
| Credential leakage (key in storage/export) | Secret scan refuses key-like export (`stewardship.js:25`) | Session-scoped key, scan coverage test for the exact key format |
| Silent dependence / lock-in | None | NullAdapter default; substitution acceptance test; no provider types in core |
| Availability failure breaking Core Loop | Core has no provider call | Failure-as-data contract; offline test in CI |
| Retention/training on owner data by provider | No data sent | Provider terms review + owner decision recorded before enabling external kind |
| Cost runaway | No paid calls | Budget cap like Native Browsing; per-call accounting in ledger |

## 6. Weaknesses challenged (evidence-backed)

1. **No boundary exists to defend.** Independence today is absence, not
   architecture. First integration without the contract above creates
   dependence by default. (Inventory §1.)
2. **Charter labelling requirement is unimplemented in UI** because no model
   output exists — correct today, but the label plumbing should precede any
   provider, not follow it. (Charter:32-36.)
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
- Proposed (todo, reason stated): adapter unavailable/malformed/timeout/
  offline/switching behaviour — no adapter exists to test; these become
  real tests only if Tyson approves building the contract.

## Verdict

Provider independence: **demonstrated by absence, not yet by architecture.**
ApexVoidX owns its intelligence, memory, and learning today because nothing
external participates. The deliverable that protects that property is the
contract + pinned invariants above, adopted **before** any provider is
connected — not a refactor after.


## Addendum — ApexVoice privacy and egress hardening (2026-12-30)

- ApexVoice privacy hardening: browser recognition has no trusted local attestation and is denied unless both general data egress and separate voice-recognition egress are explicitly granted in Assisted/Hybrid/Autonomous mode. Remote synthesis needs general egress plus separate synthesis egress. Only an exact selected voice reported by the browser as `localService=true` is allowed without vendor egress. These grants default false, are cleared when entering Native or Private Offline, and revoke live recognition/synthesis.


## Addendum — provider boundary implementation on hardening branch (2026-12-30)

NullAdapter is the default and a permission/owner-approval-checked ModelAdapter wrapper is available without connecting a real provider. The Learning Kernel provider projection requires external egress; descriptor.local is not trusted. No local-model exemption is available until trusted host-side runtime attestation exists. The wrapper passes only bounded task/input data to a driver, never the kernel, Vault or canonical memory object. Output is untrusted external-model candidate material and has no grade/publication effect. This remains branch work pending current-head CI and independent review.
