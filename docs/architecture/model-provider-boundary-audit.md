# Model Provider Boundary Audit — ApexVoidX

Audit branch `agent/model-provider-boundary-audit`, base `integrate/a28-a29-b13`
@ `094f6fa8ddafbd64c90aee7d6380102adf7625ce`, 2026-12-29. Read-only audit;
proposal only. Nothing here is merged, deployed, or authorized for the active
development branch. Frozen grader and 3.8/5 benchmark untouched.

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
- No `package.json`, no dependency tree, no SDK. All shipped JS is
  dependency-free IIFE modules (`site/assets/*.js`, 50+ files).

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
`site/intelligence/index.html:7` `connect-src 'self'` + exactly those six
origins; `site/index.html:7`, `site/scanner/index.html:7` and other pages
`connect-src 'self'` only, `form-action 'none'`, `object-src 'none'`.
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
  grading (`site/assets/grader.js` — pure deterministic logic, no DOM, no
  network, CommonJS-exportable for tests), memory/evidence preservation
  (local stores), Core Loop: all run with zero provider because no provider
  code exists. Full suite 630/630 on base (coordinator-verified 2026-12-29);
  audit tests in `tests/model-provider-boundary.test.js` pin the
  no-provider/no-egress invariants so a future integration cannot silently
  break them.
- Offline: same-origin data fetches fail closed to local state; grading and
  Vault operations are local. (Browser offline behaviour itself UNVERIFIED —
  Chromium environment block; Node-level only.)

Unverified / absent:
- No adapter interface exists, so "replaceable" is **proposed, not
  demonstrated**. Provider switching, malformed-output handling, timeouts:
  no code path to test — marked todo in the test file, never fake-passed.
- Distinct labelling of reasoning classes is charter text; with no model
  output in the product, there is nothing yet to label in UI.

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
