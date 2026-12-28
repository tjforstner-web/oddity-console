# A110 — Script/resource-loading audit in the release gate

Status: milestone branch only (`milestone/a110-script-loading`,
from `71b511e`). Not merged, not deployed, not published.
Rating stays 3.8/5 (frozen); this is integration/mechanism
work, not intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.

## What was added

- `tools/script-loading-audit.js` — deterministic, offline,
  pure-Node, read-only audit over every HTML page under
  `site/`: its `<script>` elements and resource-hint
  `<link>` elements. Runnable standalone
  (`node tools/script-loading-audit.js [--root DIR] [--json]`,
  exit 0 clean / 1 findings / 2 usage error).
- `tools/release-audit.js` — wired in as the
  `script-loading` check with a summary line, following the
  A87/A100/A102/A104/A106/A108 pattern. Findings carry
  page + rule + counts only; URLs, inline bodies, hashes,
  and CSP tokens are never echoed (a query string or inline
  body could carry a secret).
- `tests/a110-script-loading-audit.test.js` — real-tree
  pins plus seeded mutation tests on temp fixture trees;
  every one of the 36 rules is caught by name with exact
  counts. The real `site/` is never mutated by tests.
- One existing fixture updated because the gate now
  legitimately enforces the pinned legacy state: the A96
  synthetic compiled-legacy pages now carry the one
  render-blocking classic head script the real compiled
  pages carry (the head-link guard shape), matching the
  A110 known-legacy pin. No assertion was weakened.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No compiled
  file was hand-edited; no Barrow reference added.

## Why

The gate already proved adjacent facts — exactly one CSP
meta with no `unsafe-inline`/`unsafe-eval` (release-audit
`csp`), dangerous schemes (A86), JSON-LD shape (A98), tag
structure including duplicate attributes (A100), generic
href/src resolution (internal-link) — and A37 pins the
exact CSP text of every known page in tests. None of them
classify how scripts and resource hints actually load. An
external or duplicated script, an inline script whose CSP
hash no longer matches its body (the browser then silently
refuses to run it), a stale hash left behind by an edit,
async/defer/module/nomodule combinations browsers ignore,
a render-blocking head script, a preload whose `as` does
not match its target (fetched twice or not at all), a
modulepreload nothing imports, or a preconnect to an
origin the page never uses were all invisible to the gate.
A110 derives the expectation from each page's own markup
and CSP, so it still bites on a page no allowlist has
seen. Script/hint target resolution deliberately overlaps
internal-link (the A104 signals pattern) so the loading
consequence is named here even if the generic check is
ever narrowed.

## Scope

Every `.html` page under `site/`. Scripts are classified
classic / module / importmap / speculation-rules / data
block by `type`; resource hints are `rel=preload`,
`modulepreload`, `preconnect`, `dns-prefetch`
(`prefetch`/`prerender` are unapproved on this site and
fail closed until classified in the tool). Targets resolve
against `site/` with the deployed `/oddity-console/` base,
exactly as internal-link does. A modulepreload counts as
used only when reachable from the page's module scripts by
following basename mentions through local JS files; a
preload counts as used when a non-hint tag on the page
references its target or a stylesheet/script the page
loads mentions it by basename. A mention is not proof of
use (see Limits); absence of any mention is the dangling
signal provable statically. External script srcs fail
under site policy — zero third-party scripts, `script-src`
is `'self'` + hashes or `'none'` on every page (A37) — so
adopting one is a deliberate policy change to this audit,
not a silent CSP edit.

## Rules

`inventory` (no pages / unreadable), `unclosed-script`,
`external-script-src`, `script-src-scheme` (data:/blob:/
file:/…), `script-src-empty`, `script-src-unresolved`,
`script-target-not-js`, `script-type-inert-src` (src on a
data/importmap block: never executed),
`duplicate-script-src` and `duplicate-inline-script`
(count = extra loads), `inline-script-unhashed` (no
matching script-src hash/nonce; the browser refuses it),
`csp-hash-stale` (hash matching no inline body),
`csp-hash-duplicate`, `csp-script-src` (meta count,
duplicate directive, no effective script-src/default-src,
`'none'` combined with other tokens, local load the
policy does not allow), `csp-script-src-broad` (`*`,
`data:`, `blob:`, `http:`, `https:`, `filesystem:`),
`async-defer-conflict`, `inline-loading-attr`,
`module-defer`, `nomodule-incoherent`,
`render-blocking-head-script`, `crossorigin-invalid`,
`integrity-invalid`, `integrity-mismatch`,
`hint-rel-unapproved`, `hint-href-missing`,
`hint-outside-head`, `duplicate-hint` (preconnect keyed
also by crossorigin presence: one CORS and one non-CORS
connection to an origin is legitimate),
`hint-target-unresolved`, `hint-origin-form`
(preconnect/dns-prefetch must be a bare http(s) origin),
`hint-csp-mismatch` (external hint origin the governing
directive does not allow), `hint-crossorigin-incoherent`
(preconnect crossorigin state vs the origin's fetch mode;
crossorigin on dns-prefetch; `as=font` preload without
crossorigin), `preload-as-invalid`,
`preload-as-incoherent` (`as` vs `type` MIME category or
target extension category), `dangling-preload`,
`modulepreload-as-incoherent`, `dangling-modulepreload`,
`dangling-preconnect`.

## Measured real tree (71b511e)

21 pages, 98 script elements: 83 local src, 0 external,
14 inline executable, 1 inline data block (the home-page
JSON-LD, hash-pinned like every inline block). 7 module
scripts (the compiled bundle on each legacy page), 48
defer, 7 async (the module bundles), 0 nomodule. 54 head
scripts, 35 body classic scripts (legacy/research pages).
15 CSP hash tokens, all matching an inline body; all 14
inline executable blocks hash-matched, none stale or
duplicated.

45 resource hints, all in head, no duplicates: 15 preload
(all `as=image`, every target resolves and is used on its
page), 16 modulepreload (every target resolves and is
reachable from the page's module bundle), 14 preconnect,
0 dns-prefetch. Every preconnect is on the seven compiled
legacy pages and points at a Google Fonts origin the page
actually loads: `fonts.googleapis.com` (the stylesheet,
non-CORS, no crossorigin) and `fonts.gstatic.com` (the
font files, CORS, `crossorigin="anonymous"`) — the
fetch-mode coherence the audit checks is exactly the
shape the compiled pages already have. No integrity or
nomodule attributes anywhere; no hand-written source
defect was found, so no source fix was made.

One defect class found and pinned, not fixed:
`render-blocking-head-script`, 1 on each of the seven
compiled legacy SSR pages (`annexation/`, `disclosure/`,
`faq/`, `gallery/`, `log/`, `projects/`, `story/`) — the
head-link guard classic script in `<head>` (deliberate,
A42; the compiled pages are build output with no source
in this repo and are never hand-edited). All seven are
pinned exactly (page + rule + count 1) in the tool:
growth, shrinkage, or a fix without a pin update is a
stale-pin finding.

## Limits

Static markup only. Scripts/hints injected by JS, runtime
import maps, dynamic `import()` specifiers assembled from
variables, and response-header CSP are invisible. The
basename-mention usage/reachability checks can over-credit
a mention in a comment or string and miss a target built
by concatenation. Load order beyond the defer/async/
module/classic classification, actual fetch timing, cache
reuse of a preload or preconnect, and whether an inline
script's hash matches in a real browser are runtime
behaviour, unproven here; physical-device rendering and
timing are owner item A8. External targets are never
fetched, so their liveness, MIME type, and integrity are
unverified. Integration is not intelligence; no rating
claim follows.

## Undo

Revert the milestone commit (or drop the branch). The
change is additive tooling only; no `site/` file, frozen
grader, or production state is touched, so undo has no
shipped-byte consequences.
