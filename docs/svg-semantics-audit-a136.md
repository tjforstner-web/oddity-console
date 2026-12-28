# A136 — Inline SVG semantics audit in the release gate

Status: milestone branch only
(`milestone/a136-svg-audit`, from `a6a8155`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime, screen-reader, and physical-device behaviour
remain owner item A8, unproven.

## What was added

- `tools/svg-semantics-audit.js` — deterministic,
  offline, pure-Node, read-only audit over every HTML
  page under `site/`. Runnable standalone
  (`node tools/svg-semantics-audit.js [--root DIR]
  [--json]`, exit 0 clean / 1 findings / 2 usage
  error). It tokenizes markup in the
  A87/A100/A122/A124/A126/A128/A132/A134 shape (comments
  and script/style bodies stripped, first attribute
  wins, entity-decoded values, textarea/title raw
  text), builds an element tree including SVG foreign
  content, and judges inline SVG semantics.
- `tools/release-audit.js` — wired in as the
  `svg-semantics` check with a summary line, following
  the A87/A100/A118/A120/A122/A124/A126/A128/A130/
  A132/A134 pattern. Findings carry page + rule +
  counts only; attribute values, ids, and title text
  are never echoed.
- `tests/a136-svg-semantics-audit.test.js` — real-tree
  pins plus seeded mutation tests (temp fixture trees
  and `auditPage`); every one of the 33 rules is caught
  by name with exact counts, most as the sole violation
  on the page so no rule double-counts another, clean
  named/decorative/linked/referencing SVG stays clean,
  and a sentinel-value page proves findings never echo
  values. The real `site/` is never mutated by tests.
- `tests/a100-html-structure-audit.test.js` — its
  synthetic clean fixture carried an unnamed inline
  `<svg>`, which the new check now flags; the fixture
  svg is now `aria-hidden="true"`, following the A128/
  A134 precedent of keeping earlier fixtures clean
  under a new gate check. The A100 assertions are
  unchanged.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No
  compiled file was hand-edited; no Barrow reference
  added; public JSON still sig-001–003 only. The
  milestone register, morning review, and deploy-prep
  doc were not edited.

## Why

The surface was chosen by inspecting `site/` first: 49
inline `<svg>` elements (40 compiled lucide icons, 8
hand-written decorative marks, 1 hand-written hero
graphic), all decorative via `aria-hidden="true"`, and
every earlier semantics audit explicitly skips
SVG/MathML foreign content — so the inline SVG surface
was counted (A134's 151 skipped foreign elements) but
never judged. An unnamed `role="img"` icon, a
decorative icon still in the tab order, a `<use>`
pointing at a fragment that does not exist, a malformed
`viewBox`, or a `<script>` inside inline SVG all passed
the gate silently. Coverage was checked against the
existing gate first. A87 owns page-wide duplicate ids
(its tokenizer does not skip foreign content, so ids
inside SVG are already counted there — A136 does not
repeat that rule) and button/control naming. A100 owns
tag balance inside foreign content. A106 owns shipped
`.svg` *files* (inertness, viewBox dimensions); inline
SVG in HTML is a different surface it never reads.
A126/A130 own aria/focus semantics for HTML and skip
foreign content. A136 owns exactly the inline surface,
33 rules:

- Naming/decorative: `svg-name-missing` (non-decorative
  root with no aria-label, aria-labelledby, or
  first-child `<title>` name; house rule),
  `svg-role-img-name-missing` (role=img/graphics-symbol
  element with no name, split so the root case is not
  double-counted), `svg-decorative-named` (aria-hidden
  or presentation/none root carrying a dead name),
  `svg-role-incoherent` (root role outside img,
  presentation, none, group, graphics-document/symbol/
  object), `svg-role-unknown` (unrecognized role token
  inside SVG, fail-closed as in A126).
- Aria/focus coherence inside SVG, which A126/A130 skip
  as foreign content: `svg-aria-hidden-invalid`,
  `svg-aria-hidden-focusable` (keyboard-focusable
  element in an aria-hidden subtree, HTML ancestors
  included), `svg-presentation-focusable`,
  `svg-focusable-invalid` (outside true/false/auto),
  `svg-tabindex-invalid`, `svg-tabindex-positive`.
- Title/desc/id structure: `svg-title-desc-position`
  (title first child, desc first or immediately after
  title), `svg-title-desc-multiple` (per excess),
  `svg-title-desc-empty`, `svg-id-empty` (duplicate ids
  stay A87's).
- References: `svg-use-href-missing`,
  `svg-use-href-unresolved`,
  `svg-fragment-unresolved` (`url(#...)` in any
  attribute and `href="#..."` on non-use elements, per
  reference), `svg-aria-reference-unresolved` /
  `svg-aria-reference-empty` /
  `svg-aria-attribute-unknown` inside SVG (A126's
  tables, applied to the foreign content it skips).
- Grammar: `svg-viewbox-invalid` (not four numbers, or
  non-positive width/height numbers),
  `svg-dimension-invalid` (root width/height not `auto`
  and not a positive length/percentage; zero counted
  invalid, house rule),
  `svg-preserve-aspect-ratio-invalid`,
  `svg-xmlns-invalid`.
- Inertness, as A106 requires of shipped `.svg` files:
  `svg-script`, `svg-style-element` (house rule —
  styling belongs where A102 judges it),
  `svg-event-handler`, `svg-foreign-object` (it embeds
  HTML every semantics audit skips as foreign),
  `svg-javascript-href` (javascript:/vbscript:/
  data:text/html after browser URL normalization),
  `svg-external-ref` (use/image href neither fragment
  nor raster data: URL; an `<a>` page link is not a
  load and is not judged beyond the javascript: rule).
- `svg-link-name-missing` (SVG `<a href>` with no name
  source or text) and `svg-empty` (root with no element
  children and no text; house rule, a JS-populated
  shell would be pinned known-legacy, never exempt).

Not judged, by design: MathML content (counted only),
geometry/path data and presentation attributes,
width/height/viewBox on non-root elements, title/desc
that are not direct children of an svg root, whether a
name is meaningful, and duplicate ids (A87). One
cross-audit interaction is recorded, not changed: A87
counts every `<title>` element on a page, including one
inside inline SVG, toward its exactly-one-title rule,
so naming an inline svg with a `<title>` child
currently also needs an A87 change; aria-label/
aria-labelledby naming does not.

## Measured real tree (a6a8155): zero defects, zero pins

- 21 pages, 3199 HTML elements, 49 svg roots, 0 nested
  svg, 151 svg elements, 49 decorative roots, 0 named
  roots, 0 role=img/graphics-symbol elements, 0 titles,
  0 descs, 0 uses, 0 links, 0 images, 8 text elements,
  49 viewBoxes, 96 width/height attributes, 0 ids
  inside SVG, 0 fragment references, 49
  aria-hidden="true", 1 focusable attribute
  (`focusable="false"` on the hand-written hero
  graphic), 0 tabindex attributes, 0 MathML elements.
- The HTML-element and SVG-element counts cross-check
  exactly against A134's inventory of the same tree
  (3199 elements, 151 foreign elements skipped), and
  the tests pin that equality.
- Zero defects, so zero known-legacy pins: the compiled
  lucide icons and the hand-written decorative marks
  are already coherent (every root aria-hidden, every
  viewBox valid, every width/height positive, no
  script/style/handler/foreignObject/reference markup
  inside SVG), no compiled file was hand-edited, and
  zero `site/` bytes changed. The pin machinery is kept
  in the A124/A126/A128/A132/A134 shape so a future
  JS-shell or compiled defect is pinned exact and
  marker-scoped rather than silently exempted; pin
  shrinkage, growth, or any new class is a finding,
  never re-pinned to pass.
- The naming, title/desc, use/fragment/aria-reference,
  role, link, and inertness surfaces are unused in the
  current tree and are mutation-tested only; the
  decorative/viewBox/dimension surfaces are exercised
  by all 49 real roots.

## Limits

Static markup only, a hand-rolled tokenizer, not a
spec-complete parser. No DOM is built, so JS-created
or JS-populated SVG, runtime aria-hidden/focus state,
shadow DOM (including `<use>` shadow trees), CSS-based
hiding, keyboard and screen-reader announcement of
graphics, and physical-device behaviour (owner item
A8) are invisible and unproven. There is no
adoption-agency or implied-end-tag reconstruction
beyond the tokenizer contract: stray content is judged
where it is written, not where a browser would move it;
HTML integration points inside
foreignObject/desc/title are not modelled beyond the
foreignObject ban. `<template>` and `<noscript>`
contents are audited as markup, as in the earlier
audits, although template contents are inert until
cloned. The naming, no-empty-shell, no-style, positive-
dimension, and self-contained-reference rules are house
rules stricter than the SVG minimum, named as such in
the tool header. Same-model tooling is not independent
verification; integration is not intelligence; no
rating claim follows.

## Verification

```
node tools/svg-semantics-audit.js
node --test tests/a136-svg-semantics-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/svg-semantics-audit.js`, `tools/release-audit.js`,
`tests/a136-svg-semantics-audit.test.js`,
`tests/a100-html-structure-audit.test.js` (fixture
only), and this doc.
No `site/` bytes, no deploy, no publication.
