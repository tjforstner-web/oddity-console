# A116 — Font-loading static audit in the release gate

Status: milestone branch only
(`milestone/a116-font-audit`, from `43a91a7`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Rendering and physical-device text behaviour remain
owner item A8, unproven.

## What was added

- `tools/font-loading-audit.js` — deterministic, offline,
  pure-Node, read-only audit over `site/`: every HTML
  page, CSS file, inline `<style>` block, and shipped
  font file. Runnable standalone
  (`node tools/font-loading-audit.js [--root DIR] [--json]`,
  exit 0 clean / 1 findings / 2 usage error). It reuses
  A110's page scanner, CSP parser and reference
  classifier, and A102's inline-style extraction.
- `tools/release-audit.js` — wired in as the
  `font-loading` check with a summary line, following
  the A100/A102/A104/A106/A108/A110/A112/A114 pattern.
  Findings carry path + rule + counts only; URLs, hrefs,
  family names and CSP tokens are never echoed.
- `tests/a116-font-loading-audit.test.js` — real-tree
  pins plus seeded mutation tests (temp fixture trees);
  every one of the 32 rules is caught by name with exact
  counts. The real `site/` is never mutated by tests.
- Earlier audits' synthetic fixtures brought up to
  this gate rather than weakening it: the A87/A94/A96/
  A98/A100/A102/A104 fixture CSPs now declare
  `font-src 'none'` (those fixtures load no
  `@font-face` CSS; an allowed-but-unused font source
  is a finding), A102's inline-style fixture carries
  the matching `style-src` hash, and A92's fixture
  `@font-face` is complete (family, `format()` hint,
  `font-display`, referencing stack) over a
  woff2-header-valid font file, with `font-src 'none'`
  on its stylesheet-less 404/scanner-stub pages.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No compiled
  file was hand-edited; no Barrow reference added.

## Why

A102 owns generic CSS `url()`/`@import` classification
(external/data:/scheme targets are findings there
because CSP is `'self'`-only) and A110 owns
resource-hint loading mechanics (preload `as`
coherence, `as=font` crossorigin, preconnect origin
form and dangling origins). A92 marks referenced/
orphan assets, A106 owns image/media magic (font files
are not media there), A108 excludes font binaries from
text checks by extension, and A37/A40 pin the exact CSP
text in tests without deriving a consequence from it.
So a `@font-face` with a missing or unknown
`font-display`, a `format()` hint lying about its file,
a `src` resolving to a missing or non-font target, a
duplicate face identity, a Google Fonts stylesheet
whose family/display parameters are malformed or whose
preconnect pair is missing or wrongly CORS-flagged, a
`font-src`/`style-src` that blocks the fonts/styles a
page actually loads (or allows origins it never uses),
a font preload nothing uses, a font stack with no
generic fallback, a stack naming a family nothing
loads, or a shipped font file whose magic bytes lie
about its extension would all ship green. A116 owns
exactly that surface.

Font policy is fail-closed and site-specific: the only
approved external font stylesheet is Google Fonts
(https, the `css`/`css2` endpoints, family/display/text
parameters in the documented grammar, `display` always
declared); `@font-face` srcs are local files only;
every `@font-face` declares a known `font-display`;
every font stack carries a generic family; a stack
family must be `@font-face`-defined in CSS the page
loads, Google-requested by that page, generic, or in
the explicit `KNOWN_LOCAL_FAMILIES` list in the tool
(a stack name is not a download — CSP `font-src`
governs `@font-face` loads, not locally installed
fonts — but an unlisted name is indistinguishable from
a typo, so additions are reviewed changes; the list
includes the family the compiled pages load from
Google Fonts, which the hand-written pages naming it
in a stack can only ever match locally, under
`font-src 'none'`). CSP `font-src`/`style-src` must
allow exactly the font/style origins each page uses,
with no wildcard or scheme sources. Generic position
in a stack is deliberately not a rule: `system-ui`/
`ui-*` generics legitimately head stacks, and
per-character fallback makes even a named family after
a terminal generic reachable for missing glyphs;
duplicate families in one stack are the sound defect.

## Measured real tree (43a91a7): clean, no pins

- 21 pages, 11 CSS files (0 unloaded), 0 inline
  `<style>` blocks.
- 47 stylesheet links: 40 local, 7 Google Fonts (one on
  each compiled legacy page, 3 families each,
  `display=swap`), each with the correct preconnect
  pair — stylesheet origin plain, font origin
  crossorigin (14 preconnects total). 0 font preloads.
- 71 `@font-face` rules (67 in `css/fonts.css` across
  4 families with unicode-range subsets, 4 in
  `research/css/fonts.css` across 3 families), every
  `src` a local woff2 with a matching `format()` hint,
  every `font-display` swap, all 71 srcs resolving to
  the 23 shipped woff2 files (684212 bytes, magic and
  declared length exact, no duplicate content, none
  unreferenced).
- 88 judged font stacks, all with a generic fallback,
  0 unresolved `var()`; 18 referenced families, 12 of
  them known-local, the rest defined or
  Google-requested on every page that references them.
- CSP: `font-src 'self'` on the 9 pages loading local
  `@font-face` CSS, the Google font origin only on the
  7 compiled pages, `'none'` on the 5 pages loading no
  `@font-face` CSS; `style-src 'self'` on 13 pages,
  `'self'` plus the Google stylesheet origin on the
  7 compiled pages, `'none'` on the scanner stub. No
  blocked, broad, or unused font/style source anywhere.
- Clean under all 32 rules, compiled legacy pages and
  hashed bundles included, so the known-legacy pin set
  is empty (the A102 shape). Any defect appearing in a
  compiled page or bundle later is a new-class finding,
  never hand-edited around; pinning one would be an
  owner decision recorded in the tool with its exact
  per-file count.

## Limits

Static only — no font or stylesheet is fetched, so
Google Fonts liveness, the CSS it would return for a
given UA, and whether its unicode-range subsets cover
the page text are unverified; rendering, swap/fallback
timing, synthetic bold/italic, and physical-device
behaviour (owner item A8) are unproven. CSS parsing is
a hand-rolled tokenizer, not a spec-complete parser:
`var()` resolution is same-source and depth-bounded
(an unresolvable `var()` stack is counted, not judged),
cascade/specificity/media evaluation are not modelled,
font stacks in `style=` attributes and JS-injected
fonts (FontFace API, `document.fonts`) are invisible,
and `@import` font loading is A102/A49's surface, not
re-judged here. Family-name comparison is
case/whitespace-normalized only; a
`KNOWN_LOCAL_FAMILIES` name is a classification, not
proof the font is installed anywhere. Font magic
checks are header truth; glyph/table validity inside
the font is not decoded. Same-model tooling is not
independent verification; integration is not
intelligence; no rating claim follows.
