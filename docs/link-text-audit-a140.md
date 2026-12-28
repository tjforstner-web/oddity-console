# A140 — Link-text / anchor semantics audit in the release gate

Status: milestone branch only
(`milestone/a140-link-text-audit`, from `9237c01`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime, keyboard, screen-reader, voice-control, and
physical-device behaviour remain owner item A8,
unproven.

## What was added

- `tools/link-text-audit.js` — deterministic, offline,
  pure-Node, read-only audit over every HTML page
  under `site/`. Runnable standalone
  (`node tools/link-text-audit.js [--root DIR]
  [--json]`, exit 0 clean / 1 findings / 2 usage
  error). It tokenizes markup in the
  A87/A122/A124/A126/A128/A130/A138 shape (comments
  and script/style bodies stripped, first attribute
  wins, entity-decoded values, textarea/title raw
  text, SVG/MathML foreign content skipped), builds
  an element tree with ordered descendant text,
  ancestor-inclusive hidden / aria-hidden /
  visually-hidden state, and a simplified accessible
  name per link (aria-label, else aria-labelledby
  resolution, else content text plus img alt, else
  title), and judges what each link is called.
- `tools/release-audit.js` — wired in as the
  `link-text` check with a summary line, following
  the A87/A122/A124/A126/A128/A130/A132/A134/A136/
  A138 pattern. Findings carry page + rule + counts
  only; link text, accessible names, hrefs, and
  attribute values are never echoed.
- `tests/a140-link-text-audit.test.js` — real-tree
  pins plus seeded mutation tests (temp fixture
  trees and `auditPage`); every one of the 25 rules
  is caught by name with exact counts, most as the
  sole violation on the page so no rule double-counts
  another, the known-legacy pins are proven exact
  and marker-scoped in both directions, clean
  named/warned/labelled/image-alt/hidden shapes stay
  clean, and a sentinel-value page proves findings
  never echo values. The real `site/` is never
  mutated by tests.
- `tests/a62-release-audit.test.js` and
  `tests/a96-meta-audit.test.js` — shared clean-fixture
  maintenance only, following the A87/A96/A108/A110/
  A114 precedent in those fixtures: the fixture
  `_blank` links now carry their new-tab warning and
  the seven compiled-legacy fixture links carry
  distinct names, so the clean baselines stay clean
  under the new gate. No assertion was changed or
  weakened.
- Zero `site/` bytes changed, so no CACHE_VERSION
  bump (A90) and no hash-pin update was required. No
  compiled file was hand-edited; no Barrow reference
  added; public JSON still sig-001–003 only. The
  milestone register, morning review, and deploy-prep
  doc were not edited.

## Why

Coverage was checked against the existing gate first.
A86 owns `target=_blank` rel tokens and
`javascript:`/`data:`/`vbscript:` href schemes, so
A140 counts dangerous-scheme links in the inventory
and deliberately adds no scheme rule of its own — a
second, weaker scheme check could only drift from
A86's normalization. A87 owns native button and
form-control naming, img alt presence, duplicate ids,
and heading order, but never judged an anchor's name.
A100 owns interactive content nested in
`<a>`/`<button>`. A126 owns aria grammars, dangling
aria references (including a link's
`aria-labelledby`), empty `aria-label`, and explicit
widget-role naming. A130 owns skip-link target
resolution/focusability/position and focus coherence;
A138 owns whether a skip link lands on main and
`aria-current` coherence in navigation. internal-link
owns whether a local href resolves to a file, but it
strips the fragment, so a same-page fragment naming
no element was invisible. A136 owns links inside
inline SVG. None of them judged what a link is
called: whether it has an accessible name at all,
whether that name is generic, a raw URL, or symbols
only, whether one name points at several destinations
on a page, whether an image link's alt says anything,
whether an `aria-label` contains the visible label
(label-in-name), whether `title` is doing the naming
or merely repeating it, whether a new-tab link warns
in its name, or whether the href itself is an empty,
fragment-only, query-only, or whitespace-carrying
placeholder. That is the defect class here: a link
list that misleads assistive-technology and
voice-control users while the visual page looks
correct. A140 owns exactly that surface, 25 rules,
with ownership split so no defect is double-counted:

- `link-unnamed`: a judged link (`<a>`/`<area>` with
  href, not hidden or aria-hidden) with no resolved
  accessible name. `image-link-unnamed`: the same for
  a link whose content is only image(s) with missing
  or empty alt and no aria/title rescue, split so the
  two never repeat each other. A dangling
  `aria-labelledby` leaves the link unnamed here; the
  reference itself stays A126's.
- `link-name-generic`: the whole name is a generic
  phrase (click here, here, more, read more, learn
  more, link, details, view, open, …) or begins with
  click/tap here. `link-name-symbol-only`: a name
  with no letter or digit. `link-name-is-url`: the
  name is a raw URL or the href value itself.
- `duplicate-link-name-different-href`: per accessible
  name (warning parenthetical and trailing arrow
  stripped) pointing at more than one distinct href
  on the page, the number of extra hrefs — one entry
  in a link list, several destinations.
  `same-href-same-text-different-name`: per
  destination-plus-visible-text pair carrying more
  than one accessible name, the extra names. The
  broad same-href count is deliberately inventory
  only (a logo, a nav item, and a footer item naming
  one home page is legitimate context), pinned exactly
  in the tests so drift still fails the suite.
- `href-empty`, `href-fragment-only` (exactly `#`),
  `href-query-only`, and `href-whitespace` (leading,
  trailing, or internal whitespace/control characters
  URL parsers silently strip). `fragment-target-missing`:
  a non-skip `#name` href where no element carries
  that id; skip targets are A130's, hash routes
  (`#/…`) and the special `#top` are exempt, and a
  fragment on another page's URL is not judged.
- `target-blank-without-warning`: a `target="_blank"`
  link whose name carries no new-tab/new-window/
  external warning (house rule, WCAG G201; the rel
  tokens are A86's). `warning-without-new-tab`: the
  lying converse. `target-blank-typo`: target `blank`,
  `new`, `_new`, `_tab`, or `_window` — a named
  context reused by every such link.
  `target-self-redundant`: `target="_self"` stated
  anyway (house rule).
- Image alt quality, only where the alt actually
  contributes to the name (an aria override exempts
  it): `image-link-alt-generic` (generic word or
  filename-like alt on an image-only link or
  `<area>`), `image-alt-redundant-phrase` ("image of
  …"), and `image-alt-redundant-with-link-text` (alt
  repeating the whole visible text).
- `label-in-name-mismatch`: an `aria-label` whose
  word sequence does not contain the visible text's
  (WCAG 2.5.3), punctuation stripped so a quoted
  visible label matches its unquoted label.
  `aria-label-redundant`: an `aria-label` repeating
  the visible text word for word (house rule).
  `title-only-name` and `title-redundant` (house
  rule). `mailto-link-name-mismatch` /
  `tel-link-name-mismatch`: a mailto/tel link whose
  name mentions neither the address/number nor a
  mail/call word (house rules).

Custom elements are counted, not judged, as in
A124/A126/A138. SVG/MathML foreign content is
skipped, as in the earlier audits; A136 owns the
inline SVG surface.

## Measured real tree (9237c01): 137 pinned, else clean

- 21 pages, 3199 elements, 379 anchors, 0 areas, 379
  links, all 379 judged (0 hidden, 0 aria-hidden) and
  all 379 named, 21 with `aria-label`, 0 with
  `aria-labelledby`, 0 with `title`, 0 image-only, 10
  images in links, 17 svg in links, 125 external /
  220 internal / 33 fragment / 1 hash-route / 0
  mailto / 0 tel / 0 other-scheme, 0 dangerous-scheme
  (A86-owned count), 124 `target=_blank` of which 16
  warned, 12 skip links, same-href multiple-names
  extra 50 (inventory), 12 duplicate-name groups, 3
  names over 100 chars, 151 foreign elements skipped,
  0 custom elements. The element and foreign counts
  match A138 exactly.
- Exactly 137 defects, all pinned as known-legacy in
  the tool, marker-scoped so synthetic shell pages at
  the same paths do not trip a stale-pin finding and
  a markerless page is judged unpinned (hand-written
  pages bind to their exact `<title>`, compiled
  legacy pages to the compiled skip anchor's
  `focus:not-sr-only` class, as in A130/A138). Pin
  shrinkage, growth, or any new class is a finding,
  never re-pinned to pass. They are real, pre-existing
  naming debt, pinned so the counts can only shrink
  deliberately; fixing them is owner copy work (and,
  on compiled pages, source/rebuild work), with zero
  `site/` bytes changed here:
  - `target-blank-without-warning` 108 across eleven
    pages (updates 29, disclosure 25, log 18, story
    12, projects 8, faq 5, annexation 3, projects/
    3, 404 2, gallery 2, disclosure/ 1). The compiled
    log page (14/14 warned) and the home page (2/2)
    already warn on every `_blank` link, which is the
    shape the fix follows.
  - `duplicate-link-name-different-href` 26 extra
    hrefs across five hand-written pages (log 13 — one
    "View on X" name for fourteen status destinations,
    the compiled twin already distinguishes them by
    `aria-label`; updates 7; disclosure 4; faq 1;
    home 1 — the last two are section names that also
    point at a merged homepage section).
  - `label-in-name-mismatch` 3: the home page's
    pinned-post link and the two domains brand links,
    whose `aria-label`s do not contain their visible
    labels.
- Everything else is clean: no unnamed or generic or
  symbol-only or URL name, no empty/fragment-only/
  query-only/whitespace href, every same-page fragment
  resolves, no target typo or redundant `_self`, no
  generic or redundant image alt, no redundant
  `aria-label` or `title`, and no mailto/tel link at
  all.

## Limits

Static markup only, a hand-rolled tokenizer in the
A87/A122/A124/A126/A128/A130/A138 shape, not a
spec-complete parser, and a simplified accessible-name
computation (no CSS-generated content, no shadow DOM,
no embedded-control values, no name-from-content
recursion into nested widgets). No DOM is built and
no CSS cascade is resolved, so JS-created or
JS-renamed links, runtime hidden/aria-hidden toggling,
class- or stylesheet-based hiding (including
responsive utility classes and visually-hidden classes
beyond the sr-only / visually-hidden /
screen-reader-only tokens), whether a name actually
describes its destination beyond the generic/URL/
symbol checks, cross-page name consistency, cross-page
fragment targets, external destination liveness (never
fetched), screen-reader link-list announcement,
voice-control targeting, and physical-device behaviour
(owner item A8) are invisible and unproven. Hrefs are
compared syntactically (trim, leading `./` stripped,
trailing `/index.html` folded), never resolved against
the page path, so `faq.html` and `faq/` stay distinct
destinations. The new-tab warning, redundant
aria-label/title/target, and mailto/tel coherence
rules are house rules stricter than the WCAG minimum,
named as such in the tool header. `<template>` and
`<noscript>` contents are audited as markup, as in
the earlier audits, although template contents are
inert until cloned. Same-model tooling is not
independent verification; integration is not
intelligence; no rating claim follows.

## Verification

```
node tools/link-text-audit.js
node --test tests/a140-link-text-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/link-text-audit.js`, `tools/release-audit.js`,
`tests/a140-link-text-audit.test.js`, the shared
clean fixtures in `tests/a62-release-audit.test.js`
and `tests/a96-meta-audit.test.js`, and this doc.
No `site/` bytes, no deploy, no publication.
