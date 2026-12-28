# A98 — Structured-data / JSON-LD + hreflang/robots-meta audit

Status: IMPLEMENTED-UNVERIFIED on branch
`milestone/a98-structured-data`, NOT deployed/published/pushed.
Rating 3.8/5 frozen; Gate A CONDITIONAL FAIL, Gate B
FAIL/BLOCKED unchanged. Frozen grader untouched. Same-model work
is not independent verification; integration is not intelligence.

## What was added

`tools/release-audit.js` gains one fail-closed check,
**`structured-data`**, over every `site/` HTML page. Findings
carry page + rule + counts only — JSON-LD content, hreflang and
href values, and robots directives are never echoed (a value
could carry a secret). Rules:

- **JSON-LD** — every `application/ld+json` script block
  (parameters on the type tolerated; commented-out blocks do not
  count) must be closed, non-empty, and parse as JSON holding an
  object or a non-empty array of objects. The top level carries
  a non-empty `@context`; every node (top-level, array item, or
  `@graph` item) carries a non-empty `@type` string or array of
  non-empty strings. A `@graph` container may omit `@type` only
  when its `@graph` is a non-empty array of typed nodes.
  Exact-duplicate blocks on one page are findings. JSON-LD on a
  noindex page is a finding unless pinned in
  `PINNED_JSONLD_NOINDEX` (empty at A98; a pinned page that
  becomes indexable or loses its block is a stale-pin finding).
- **Hreflang** — where hreflang links exist (none at A98), each
  must be `rel=alternate` with a well-formed BCP 47-shaped value
  or `x-default`, unique per page (case-folded), with a
  fully-qualified https href. The set on a page must include a
  self-referential entry and must not sit on a noindex page. An
  alternate resolving inside `site/` must exist and the target
  page must link back (reciprocity); external alternates are
  shape-checked only, never fetched.
- **Robots meta** — generic `robots` and known bot-specific
  names (`googlebot`, `bingbot`, …; at most one per bot name)
  must be non-empty, duplicate-free, contradiction-free
  (`index+noindex`, `follow+nofollow`, `all+none/noindex/
  nofollow`, `none+index/follow`), and drawn only from the
  controlled vocabulary `ROBOTS_META_TOKENS` (`index`, `noindex`,
  `follow`, `nofollow`, `all`, `none`, `noarchive`, `nosnippet`,
  `noimageindex`, `notranslate`, `nocache`; obsolete `noodp`/
  `noydir` deliberately excluded so they fail closed).
  Parameterized forms are shape-checked: `max-snippet` /
  `max-video-preview` (`-1` or a non-negative integer),
  `max-image-preview` (`none|standard|large`),
  `unavailable_after` (`YYYY-MM-DD`, no space after the colon).
  A94 still owns the at-most-one generic robots meta count and
  the indexable/noindex classification this check consumes.

The CLI summary and JSON gain: JSON-LD blocks/pages/typed nodes,
pinned-noindex count, hreflang links/pages, robots and
bot-specific meta counts.

## Real-tree findings (base 3f641cd)

**PASS, zero findings. No hand-written or compiled-legacy defect
was found, so no `site/` bytes changed** — the A90
service-worker precache-hash pin is unaffected and no
`CACHE_VERSION` bump is required. Nothing was hand-edited in
compiled pages; they carry none of the audited markup, so any
JSON-LD/hreflang/robots-meta appearing there later is a
new-class finding, not silent drift:

| Measure | Count |
|---|---|
| HTML pages | 21 (14 hand-written, 7 compiled legacy) |
| JSON-LD blocks | 1, on `index.html` (indexable; `@type` WebSite, schema.org `@context`, 1 typed node) |
| JSON-LD on noindex pages | 0 (pin set empty) |
| Hreflang links | 0 on 0 pages |
| Robots metas | 6 = 4× `index,follow` (home, intelligence, domains, domains/crypto) + 2× `noindex,nofollow` (research, scanner) |
| Bot-specific robots metas | 0 |
| Compiled legacy JSON-LD/hreflang/robots-meta | 0 / 0 / 0 across all 7 pages |
| Defects found / fixed | 0 / 0 |

## Mutation tests

`tests/a98-structured-data-audit.test.js` (11 tests, temp
fixtures only): real-tree exact counts + empty pin set +
compiled-legacy zero-markup asserted; clean fixture (JSON-LD on
home, reciprocal hreflang pair with `x-default`, robots metas)
exact counts; passing shapes (`@graph` container, top-level
array, `@type` array, commented-out block ignored); JSON-LD
unparseable (marker withheld), empty, unclosed, scalar top
level, empty array, non-object node; missing `@context`,
missing/empty/array-empty `@type`, empty `@graph`, untyped
`@graph` item; duplicate block; JSON-LD on the noindex stub;
hreflang malformed value (marker withheld), missing
`rel=alternate`, duplicate value, relative and http hrefs;
missing self entry, hreflang on noindex, broken reciprocity,
alternate resolving to no file; robots unknown token (marker
withheld), contradictions, duplicate directive, empty content,
malformed parameter, obsolete `noodp`, in-shape parameterized
forms passing; bot-specific valid/duplicate/unknown-vocabulary;
CLI summary line + JSON counts.

## Limits

- Static markup only: JSON-LD or hreflang/robots tags injected
  by JS or served via response headers (e.g. `X-Robots-Tag`) are
  invisible. The compiled JS bundle contains an `ld+json`
  string; it is not markup and is out of scope.
- `@context`/`@type` semantics beyond presence and shape, node
  typing below `@graph`, and hreflang registry validity of a
  well-shaped tag are not verified. Hreflang reciprocity covers
  only alternates resolving inside `site/`.
- Search-engine/rich-result treatment of any of this is not
  verified; nothing was fetched and no browser ran.
- A pin for a page absent from the tree does not trip the gate
  (synthetic fixtures); the real-tree test pins the exact
  counts, which is what keeps that tolerance honest. The
  stale-pin branch is unexercised while the pin set is empty.
- Undo: delete the worktree/branch; nothing deployed.
