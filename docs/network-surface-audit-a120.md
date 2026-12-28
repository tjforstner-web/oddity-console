# A120 — Network-surface audit in the release gate

Status: milestone branch only
(`avx/a120-network-surface`, from `3612fb8`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime network behaviour and physical-device behaviour
remain owner item A8, unproven.

## What was added

- `tools/network-surface-audit.js` — deterministic,
  offline, pure-Node, read-only audit over `site/`:
  every JS file (hand-written and compiled) and every
  inline script. Runnable standalone
  (`node tools/network-surface-audit.js [--root DIR]
  [--json]`, exit 0 clean / 1 findings / 2 usage
  error). It reuses A112's JS lexer and A110's page
  scanner, and resolves call-site targets by same-file
  constant propagation (bindings, concatenation,
  template prefixes, `new URL(...)`, ternary/fallback
  unions). Nothing is fetched.
- `tools/release-audit.js` — wired in as the
  `network-surface` check with a summary line,
  following the A100/A102/A104/A106/A108/A110/A112/
  A114/A116/A118 pattern. Findings carry path + rule +
  counts only; URLs and origins are never echoed
  (origins live in the tool's pin tables, which are
  the inventory).
- `tests/a120-network-surface-audit.test.js` —
  real-tree pins plus seeded mutation tests (temp
  fixture trees); every one of the 11 rules is caught
  by name with exact counts. The real `site/` is never
  mutated by tests.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No
  compiled file was hand-edited; no Barrow reference
  added; public JSON still sig-001–003 only.

## Why

A49 owns dangerous sinks and CSP, A37 pins
`connect-src` per page against the native-browsing
allowlist, A86 owns external anchor links, A110/A116
own script/font loading origins, A112 owns JS syntax
and the module graph, and A118 owns storage keys.
None of them inventories the network APIs the shipped
JS can call or the absolute-URL literals it carries.
So a `fetch`/`XMLHttpRequest`/`WebSocket`/
`EventSource`/`sendBeacon`/`importScripts`/`Worker`
call appearing in a module that never had one, a
service-worker registration outside the pinned
registrars, a call-site target resolving to a
non-allowlisted origin, a new absolute-URL origin
literal, growth in a pinned origin's literal count,
an allowlist edit in `native-browsing.js`, or a
compiled bundle gaining network access would all ship
green. A120 owns exactly that surface.

Legitimate externals, as discovered in the code: the
only runtime external fetching is native browsing
(`assets/native-browsing.js`), owner-enabled, fetching
exactly the six `POLICY.allowedOrigins` API origins
through a dynamic target (the source URL) re-checked
against the allowlist per redirect hop. Its source and
allowlist literals are pinned per origin, and the
`allowedOrigins` array itself is compared to the
pinned allowlist set (`allowlist-drift`), so widening
or narrowing it is a gate finding, never silent. The
two same-origin data fetches (`console.js` status log,
`intelligence.js` signals) and the service worker's
fetch-handler passthrough are pinned by module, API
kind, and target class. Service-worker registration is
pinned to `sw-register.js` (home) and
`native-browsing.js` (intelligence page), same-origin
targets only. Every other absolute-URL literal in
shipped JS (external post links, XML namespaces, font
origins in the compiled bundle, synthetic
`example.test` fixtures, legacy `invalid.example`
guards, the internal `apexvoidx://` locator scheme)
is inventoried and pinned per module per origin:
presence is not approval to fetch it — a call-site
target resolving to any non-allowlisted origin is a
finding even when that origin's literals are pinned
as links, and a literal allowlisted target is
unpinned everywhere today because the legitimate
allowlisted fetch is the dynamic, runtime-checked
one.

Pin shape (the A92/A118 ceiling/exact split): per
module, per API kind / target class / origin /
pattern / scheme counts are ceilings in the gate
(growth is a finding; a kind or origin with no pin is
a finding at any count) and exact totals are pinned
in the tests, so shrinkage also fails the suite and
forces a deliberate pin update. That is what lets
earlier audits' synthetic fixture stubs at pinned
paths stay clean while the real tree is pinned
exactly. Compiled bundles are count/pin only, never
hand-edited; a rebuilt bundle under a new hashed name
is treated as hand-written and fails closed until
pinned by reviewed change.

## Measured real tree (3612fb8): clean

- 63 JS files (53 hand-written, 10 compiled), 14
  inline scripts (none with a network surface), 6
  modules with an API surface, 13 with URL literals,
  16 pinned modules.
- API sites 15: fetch-call 4 (`console.js`,
  `intelligence.js`, `native-browsing.js`, `sw.js`),
  fetch-member 2 and fetch-ref 1 (compiled router
  bundle, count/pin only), sw-register 3
  (`sw-register.js` 1, `native-browsing.js` 2),
  service-worker-ref 5. XHR, XHR-open, WebSocket,
  EventSource, sendBeacon, importScripts, Worker,
  Request, RTCPeerConnection, WebTransport: all 0.
- Call-site targets: same-origin 5 (two data fetches,
  three SW registrations), dynamic 2 (native-browsing
  source fetch, SW fetch-handler passthrough),
  allowlisted 0, other 0, scheme 0.
- URL literals 95: allowlisted 13 (the six
  native-browsing origins — source + allowlist literal
  each, plus one extra Wikipedia page-link prefix),
  other 65, pattern 8 (URL-prefix and
  protocol-relative-pattern literals in the compiled
  bundle, `evidence-foundation.js`, and
  `native-browsing.js`), scheme 9 (compiled
  `javascript:`/`mailto:`/`tel:` guards and the
  internal `apexvoidx://` locator), same-origin 0.
  21 distinct origins (6 allowlisted, 15 other).
  API-name string literals 6 (service-worker feature
  detection ×5, SW fetch-event name ×1); credential
  URLs 0; allowlist array exactly the pinned six.

### Origin inventory (origin → referencing modules)

Allowlisted (native-browsing only, 13 literals):
`https://hn.algolia.com`,
`https://api.openalex.org`,
`https://api.crossref.org`,
`https://earthquake.usgs.gov`,
`https://en.wikipedia.org`,
`https://api.dexscreener.com`.

Other (65 literals, links/namespaces/fixtures/guards —
never fetch targets): `https://x.com` (console,
annexation/log/projects/routes bundles),
`https://solscan.io` (disclosure/projects bundles),
`https://pump.fun` (projects bundle),
`http://www.w3.org` (index bundle, research charts/
lib), `https://react.dev`, `http://localhost`,
`https://json-schema.org`, `http://json-schema.org`,
`https://preview.invalid`,
`https://fonts.googleapis.com`,
`https://fonts.gstatic.com` (all index bundle),
`https://primary.example.test`,
`https://report.example.test` (competitive-engine
synthetic fixtures), `https://example.test`
(domain-adapters synthetic fixtures),
`https://invalid.example` (native-browsing legacy
guards).

Observed classification, not changed here: the
compiled bundle carries font-origin literals although
A116 owns font loading from markup/CSS; the
`example.test`/`invalid.example` literals are
synthetic/legacy data, not endpoints. A120 pins the
current state so any change is deliberate, and makes
no site change.

## Limits

Static only — nothing is fetched and no browser runs,
so runtime network behaviour (redirects, CORS, CSP
enforcement, what a dynamic target actually resolves
to) and physical-device behaviour (owner item A8)
are unproven; CSP (A37/A49) and the native-browsing
runtime allowlist are the runtime backstops.
URL-literal inventory covers literals that start with
a scheme or `//` (plus template first segments); a
URL embedded mid-string, assembled by string surgery
the resolver cannot follow, or built from char codes
is invisible as a literal and surfaces, if at all, as
a dynamic call-site target pinned by count. Relative
literals are classified only in call-site target
position (everywhere else they are indistinguishable
from data paths). API detection is by identifier/
member name over A112's lexer: a renamed alias
(`const f = fetch` is a pinned fetch-ref; calling `f`
is invisible), a same-named local function, or
bracket access by concatenated name can evade or
over-count (fail-closed where counted). Inline scripts
are audited as their page; HTML href/src origins stay
A86/A110/A116's surface. Same-model tooling is not
independent verification; integration is not
intelligence; no rating claim follows.

## Verification

```
node tools/network-surface-audit.js
node --test tests/a120-network-surface-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/network-surface-audit.js`,
`tools/release-audit.js`,
`tests/a120-network-surface-audit.test.js`, and this
doc. No `site/` bytes, no deploy, no publication.
