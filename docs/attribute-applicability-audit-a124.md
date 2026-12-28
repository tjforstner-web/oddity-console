# A124 — Attribute-applicability audit in the release gate

Status: milestone branch only
(`milestone/a124-attr-applicability`, from `b5af5f3`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime and physical-device behaviour remain owner
item A8, unproven.

## What was added

- `tools/attribute-applicability-audit.js` —
  deterministic, offline, pure-Node, read-only audit
  over every HTML page under `site/`. Runnable
  standalone
  (`node tools/attribute-applicability-audit.js
  [--root DIR] [--json]`, exit 0 clean / 1 findings /
  2 usage error). It tokenizes markup in the
  A87/A100/A122 shape (comments and script/style
  bodies stripped, first attribute wins, entity-decoded
  values, textarea/title raw text, SVG/MathML foreign
  content skipped) and judges whether each attribute
  applies to that element at all.
- `tools/release-audit.js` — wired in as the
  `attribute-applicability` check with a summary line,
  following the A87/A100/A118/A120/A122 pattern.
  Findings carry page + rule + counts only; attribute
  values are never echoed.
- `tests/a124-attribute-applicability-audit.test.js` —
  real-tree pins plus seeded mutation tests (temp
  fixture trees); every one of the 114 rules is caught
  by name with exact counts, input type-state
  narrowing is mutated case by case, a comprehensive
  applicable-markup page stays clean, the known-legacy
  pin is proven exact and page-scoped in both
  directions, and a sentinel-value page proves
  findings never echo values. The real `site/` is
  never mutated by tests.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No
  compiled file was hand-edited; no Barrow reference
  added; public JSON still sig-001–003 only. The
  milestone register, morning review, and deploy-prep
  doc were not edited.

## Why

A122 judged form-control semantics and attribute
values where they apply, and explicitly left general
attribute applicability out of scope, noting
`autocomplete="off"` on five `<button>` elements and
one `<pre>` on the intelligence page, where browsers
ignore it, as a future applicability audit or an
owner-approved cleanup. That is the defect class here:
an attribute a browser ignores on that element — or,
for `<input>`, in that type state — silently does
nothing, so the author's intent (autofill off, a
constraint, a link target, a checked/selected
default) is not in effect while the markup reads as
if it were. A87 owns accessible naming, A100 tag
structure, A86 dangerous `href`/`src` schemes, A110
script loading, and the gate bans inline `on*`
handlers; none judged applicability. A124 owns
exactly that surface:

- One `<attribute>-inapplicable` rule per
  element-specific attribute in the tool's
  applicability table (113 attributes), encoding
  HTML-spec applicability from knowledge, no fetching:
  `autocomplete` only on `form`/`input`/`select`/
  `textarea`; `href` only on `a`/`area`/`base`/`link`;
  `src` only on `audio`/`embed`/`iframe`/`img`/
  `input`/`script`/`source`/`track`/`video`; `alt`
  only on `area`/`img`/`input`; `for` only on
  `label`/`output`; `colspan`/`rowspan` only on
  `td`/`th`; `selected` only on `option`; `open` only
  on `details`/`dialog`; `scope` only on `th`; and so
  on across form, media, table, metadata, and
  embedded-content attributes.
- Input type-state narrowing where the spec narrows
  it: `checked` only `checkbox`/`radio`;
  `src`/`alt`/`width`/`height`/`usemap` on `input`
  only in the `image` state; `accept`/`capture` only
  `file`; `multiple` only `email`/`file` (and
  `select`); `pattern`/`minlength`/`maxlength`/`size`
  only the text-like states
  (`text`/`search`/`url`/`tel`/`email`/`password`);
  `placeholder` those plus `number` (and `textarea`);
  `min`/`max`/`step` only
  `date`/`month`/`week`/`time`/`datetime-local`/
  `number`/`range` (`min`/`max` also `meter`, `max`
  also `progress`); `readonly` the text-like,
  date-family, and `number` states (and `textarea`);
  `required` those plus `checkbox`/`radio`/`file`
  (and `select`/`textarea`), not
  `hidden`/`range`/`color`/button states, which
  cannot be missing a value; `list` only the states
  with a datalist suggestion list;
  `formaction`/`formenctype`/`formmethod`/
  `formnovalidate`/`formtarget` only `button` and
  `submit`/`image` inputs;
  `popovertarget`/`popovertargetaction` only `button`
  and `button`/`reset`/`submit`/`image` inputs;
  `dirname` only `text`/`search` inputs and
  `textarea`. An absent or unknown input type is the
  `text` state, as in browsers (A122 flags the unknown
  type itself). `autofocus` also applies to any
  element with `contenteditable` not set to `"false"`.
- `unknown-attribute`: an attribute that is neither a
  known global attribute, nor `data-*`/`aria-*`, nor
  an `on*` handler (gate-owned), nor in the table, on
  a non-custom element. Browsers ignore it; obsolete
  presentational attributes (`align`, `bgcolor`,
  `border`, …) land here, and a new legitimate
  attribute fails closed until it is classified in the
  table or the global list — the A104 unknown-JSON
  shape.
- Not judged, by design: global attributes (including
  microdata and RDFa vocabularies, so `property` on
  `meta` is fine), `data-*` (author-defined), `aria-*`
  (A87 owns the naming routes it checks; aria
  applicability semantics are a separate surface),
  `on*` handlers (counted only; the gate owns them),
  and attributes on custom elements (tag name
  containing `-`), which may be component properties.
  SVG/MathML foreign content is skipped, as in
  A87/A100/A122.

## Measured real tree (b5af5f3): six pinned, else clean

- 21 pages, 3199 elements, 4182 attributes (67
  distinct): 2122 applicability-checked, 1721 global,
  77 `data-*`, 262 `aria-*`, 0 `on*`, 0
  custom-element; 151 foreign (SVG/MathML) elements
  skipped.
- Exactly 6 inapplicable attributes in the whole
  tree, all the A122-noted `autocomplete="off"` cases
  on `site/intelligence/index.html` (five `<button>`,
  one `<pre>`), pinned exactly as known-legacy in the
  tool. They are not changed here: removing them is an
  owner cleanup with its CACHE_VERSION bump, and pin
  shrinkage (cleanup without a pin update), growth, or
  any new class is a finding, never re-pinned to pass.
  The pin is marker-scoped to the human-audit panel
  markup it lives in, so a synthetic shell page at the
  same path (the release fixtures build one) does not
  trip a stale-pin finding, while the real panel page
  changing count still does; a markerless page at that
  path is judged unpinned, so the defect cannot hide
  there either.
- 0 unknown attributes. The seven compiled legacy
  pages are clean under these rules, so any defect
  appearing there later is a new-class finding, never
  hand-edited around.

## Limits

Static markup only, a hand-rolled tokenizer, not a
spec-complete parser. The applicability table is a
defensible local subset of the HTML attribute index,
not the index itself: an attribute absent from both
the table and the global list fails closed as unknown
until classified, and a table entry could in
principle be narrower than a future spec addition. No
DOM is built, so JS-set attributes, custom-element
property semantics, shadow DOM, and
runtime/physical-device behaviour (owner item A8) are
invisible and unproven. `<template>` and `<noscript>`
contents are audited as markup, as in A87/A100/A122,
although template contents are inert until cloned.
Attribute values are never judged here (A122 and
friends own values where they apply). Same-model
tooling is not independent verification; integration
is not intelligence; no rating claim follows.

## Verification

```
node tools/attribute-applicability-audit.js
node --test tests/a124-attribute-applicability-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/attribute-applicability-audit.js`,
`tools/release-audit.js`,
`tests/a124-attribute-applicability-audit.test.js`,
and this doc. No `site/` bytes, no deploy, no
publication.
