# A132 — List semantics audit in the release gate

Status: milestone branch only
(`milestone/a132-list-semantics`, from `31cb216`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime, screen-reader, and physical-device behaviour
remain owner item A8, unproven.

## What was added

- `tools/list-semantics-audit.js` — deterministic,
  offline, pure-Node, read-only audit over every HTML
  page under `site/`. Runnable standalone
  (`node tools/list-semantics-audit.js [--root DIR]
  [--json]`, exit 0 clean / 1 findings / 2 usage
  error). It tokenizes markup in the
  A87/A100/A122/A124/A126/A128 shape (comments and
  script/style bodies stripped, first attribute wins,
  entity-decoded values, textarea/title raw text,
  SVG/MathML foreign content skipped), honours implied
  end tags for list items (an `li` start closes an open
  `li`, a `dt`/`dd` start closes an open `dt`/`dd`,
  with address/div/p transparent as in the HTML
  parser), builds an element tree, and judges native
  list semantics.
- `tools/release-audit.js` — wired in as the
  `list-semantics` check with a summary line,
  following the A87/A100/A118/A120/A122/A124/A126/
  A128/A130 pattern. Findings carry page + rule +
  counts only; attribute values, ids, and item text
  are never echoed.
- `tests/a132-list-semantics-audit.test.js` —
  real-tree pins plus seeded mutation tests (temp
  fixture trees and `auditPage`); every one of the 22
  rules is caught by name with exact counts, most as
  the sole violation on the page so no rule
  double-counts another, the known-legacy pin is proven
  exact and marker-scoped in both directions, clean
  nested/ordered/menu/description/explicit-role lists
  stay clean, and a sentinel-value page proves findings
  never echo values. The real `site/` is never mutated
  by tests.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No
  compiled file was hand-edited; no Barrow reference
  added; public JSON still sig-001–003 only. The
  milestone register, morning review, and deploy-prep
  doc were not edited.

## Why

Coverage was checked against the existing gate first.
A87 owns accessible naming for buttons and controls,
duplicate ids page-wide, and heading order; it never
judged list structure. A100 owns tag balance and
optional-end-tag structure; an `<li>` outside a list
or a `<div>` inside a `<ul>` is balanced markup it
does not judge. A122 owns form/input semantics. A124
owns whether list attributes apply at all (`start` and
`reversed` only on `ol`, `value` on `li`, `type` on
`ol`) and counted their values without judging them.
A126 owns aria semantics (`aria-setsize`/
`aria-posinset`/`aria-level` integer grammars and role
applicability, redundant roles, explicit `role="list"`
required listitem children) without judging native
list structure or whether aria position values agree
with the native list. A128 owns native table
structure. None of them judged the list content model,
where browsers and assistive technology fail by silent
repair: an orphan `<li>` announces as a list of one or
as plain text, a nested list that is not inside an
`<li>` flattens into its parent list, a `<dd>` before
any `<dt>` defines nothing, and `reversed="false"`
still reverses the numbering. A132 owns exactly that
surface, for native `ul`/`ol`/`menu`/`li`/`dl`/`dt`/
`dd` markup, 22 rules:

- `li-parent-invalid`: an `li` whose parent is not
  ul/ol/menu. `list-child-invalid`: a direct element
  child of ul/ol/menu outside the content model (li,
  script, template), not double-counting nested lists
  or dt/dd, whose parent the term/definition rule
  judges; a custom element in list position is judged
  here whatever it is, although custom-element
  attributes are counted, not judged, as in
  A124/A126/A128. `nested-list-invalid`: a
  ul/ol/menu/dl that is a direct child of ul/ol/menu —
  a nested list belongs inside an `li`, or assistive
  technology flattens it into the parent list and the
  item counts and levels lie.
- `dl-child-invalid`: a direct element child of dl
  outside the content model (dt, dd, div, script,
  template), not double-counting li. A list directly
  inside dl is judged here, not as a nested list.
  `term-definition-parent-invalid`: a dt/dd whose
  parent is neither dl nor a div whose parent is dl.
  `dl-group-invalid`: a div group inside dl carrying a
  non-dt/dd/script/template child (per such child), or
  a div group with no dt/dd at all.
  `dl-order-invalid`: a dd with no preceding dt in its
  group (bare dl sequence or div group), per such dd.
  `dl-group-incomplete`: a dt run that ends with no dd
  following it, once per run/group.
- `list-empty`: a ul/ol/menu with no li child, or a dl
  with no dt/dd in its bare sequence or div groups
  (script/template children do not fill a list). House
  rule: an empty list announces as a list with nothing
  in it; a JS-populated list is pinned known-legacy,
  never silently exempt. `list-item-empty` /
  `term-definition-empty`: an li/dt/dd with no text,
  image alt, aria-label, or element child other than
  script/template. `dt-content-invalid`: a header,
  footer, hgroup, h1–h6, article, aside, nav, or
  section element whose nearest dt/dd ancestor is a dt.
  `list-text-invalid`: non-whitespace text directly
  inside ul/ol/menu/dl or a dl div group, once per
  container.
- `ol-start-invalid` / `li-value-invalid`: a start or
  value that is not an integer in the HTML grammar
  (optional minus, digits only, surrounding whitespace
  trimmed; a plus sign, fraction, or empty value falls
  back silently). `ol-type-invalid`: a type value
  outside 1/a/A/i/I, matched exactly (the keywords are
  case-sensitive and enumerated attributes are not
  trimmed). `ol-reversed-invalid`: a reversed value
  that is neither empty nor "reversed" — the
  boolean-attribute trap. `li-value-outside-ol`: an li
  value whose parent list is not ol, where it is
  ignored markup that reads as numbering. Duplicate
  ordinals from li value are legal and not judged.
- `list-role-incoherent`: an explicit list-family role
  contradicting the native structure, once per element
  — `role="list"` on li/dt/dd, `role="listitem"` on
  ul/ol/menu/dl/dt/dd, `role="listitem"` on any other
  element with no list ancestor (native ul/ol/menu/dl
  or explicit `role="list"`), or `role="term"`/
  `"definition"` swapped onto dd/dt or carried with no
  dl ancestor. A126 owns redundant roles and explicit
  `role="list"` required children; this owns the
  converse and the swaps.
- `aria-list-position-mismatch`: an aria-posinset/
  aria-setsize value disagreeing with the native list
  — posinset above a setsize other than -1 (unknown
  total, exempt), a setsize smaller than the rendered
  item count, a posinset repeated within one list,
  posinset values not strictly increasing in document
  order, or setsize values disagreeing within one
  list. A partial rendered set (setsize above the
  rendered count, posinset offset from 1) is the
  attributes' purpose and is not a defect. A126 owns
  the grammars and applicability; values that do not
  parse as in-range integers are A126's finding,
  skipped here, as in A128's aria grid coherence.
  `aria-list-position-incomplete`: an item carrying
  neither aria-posinset nor aria-setsize, or only one
  of the pair, when any item of the same list carries
  either — a house rule, position values covering only
  part of a list mix two numbering schemes.
  `aria-list-level-mismatch`: an aria-level on an li or
  explicit listitem that is not its list nesting depth.

Not judged, by design: attributes on custom elements,
counted only, except that a custom element in list
content-model position is still a content-model
finding, because the content model applies to it
whatever it is; SVG/MathML foreign content, skipped as
in the earlier audits, so a list inside inline SVG is
out of scope. Explicit `role="list"`/`"listitem"`
structure beyond the coherence above is A126's
surface. Obsolete list attributes (`compact`, li/ul
`type`, …) are already inapplicable/unknown-attribute
findings in A124 and are not repeated. Whether item
text is meaningful, and whether an ordered list should
be ordered, are not judged.

## Measured real tree (31cb216): 1 pinned, else clean

- 21 pages, 3199 elements, 23 lists (16 ul, 2 ol, 0
  menu, 5 dl), 78 items, 35 terms, 35 definitions, 35
  dl groups, 0 nested lists, 0 start/reversed/type/
  value attributes, 0 explicit role=list/listitem, 0
  aria-setsize/posinset/level attributes, 151 foreign
  (SVG/MathML) elements skipped, 0 custom elements.
- Exactly 1 defect, on a hand-written page, pinned as
  known-legacy in the tool, marker-scoped to the
  list's `search-results` id so synthetic shell pages
  at the same path do not trip a stale-pin finding and
  a markerless page is judged unpinned. Pin shrinkage,
  growth, or any new class is a finding, never
  re-pinned to pass:
  - `site/research/index.html`: its search-results
    `<ul>` is empty in static markup (`list-empty` 1);
    the research sheet script populates it at runtime,
    so it fills only after a search. Fixing it —
    removing the empty list from the static markup or
    rendering a placeholder item — is an owner cleanup
    with its CACHE_VERSION bump; not changed here, so
    zero `site/` bytes changed.
- The compiled legacy lists are clean: the log page's
  `ol` (14 items) and the disclosure page's `dl`
  (5 div-wrapped groups) need no pin, and no compiled
  file was hand-edited. The hand-written description
  lists (disclosure, homepage) are div-wrapped groups
  in dt-before-dd order throughout.
- Everything else is clean: no orphan li/dt/dd, no
  stray list or dl child, no nested list outside li,
  no dl group/order/completeness defect, no empty
  item, term, or definition, no heading or sectioning
  content inside dt, no stray list text, and no
  attribute-value, role, or aria position/level defect
  (the last three surfaces are unused in the tree and
  are mutation-tested only).

## Limits

Static markup only, a hand-rolled tokenizer, not a
spec-complete parser. No DOM is built, so JS-created
or JS-repaired lists (including the pinned
search-results list filling at runtime), shadow DOM,
custom-element internals, screen-reader announcement
of item counts and levels, and physical-device
behaviour (owner item A8) are invisible and unproven.
Implied end tags for li/dt/dd are honoured, but there
is no adoption-agency reconstruction: stray content is
judged where it is written, not where a browser would
move it. `<template>` and `<noscript>` contents are
audited as markup, as in the earlier audits, although
template contents are inert until cloned; a fragment
root directly inside `<template>` (an `<li>` or `<dt>`
awaiting clone into a list) is exempt from the parent
rules, since a fragment has no parent context. The
empty-list, empty-item, complete-aria-coverage, and
strict-integer rules are house rules stricter than the
HTML minimum, named as such in the tool header.
Same-model tooling is not independent verification;
integration is not intelligence; no rating claim
follows.

## Verification

```
node tools/list-semantics-audit.js
node --test tests/a132-list-semantics-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/list-semantics-audit.js`,
`tools/release-audit.js`,
`tests/a132-list-semantics-audit.test.js`, and this
doc. No `site/` bytes, no deploy, no publication.
