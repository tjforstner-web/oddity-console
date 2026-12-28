# A126 — ARIA semantics audit in the release gate

Status: milestone branch only
(`milestone/a126-aria-semantics`, from `aecc76c`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime and physical-device behaviour remain owner
item A8, unproven.

## What was added

- `tools/aria-semantics-audit.js` — deterministic,
  offline, pure-Node, read-only audit over every HTML
  page under `site/`. Runnable standalone
  (`node tools/aria-semantics-audit.js [--root DIR]
  [--json]`, exit 0 clean / 1 findings / 2 usage
  error). It tokenizes markup in the A87/A100/A122/A124
  shape (comments and script/style bodies stripped,
  first attribute wins, entity-decoded values,
  textarea/title raw text, SVG/MathML foreign content
  skipped), builds an element tree with implicit native
  roles, and judges whether the aria markup on each
  element means anything.
- `tools/release-audit.js` — wired in as the
  `aria-semantics` check with a summary line, following
  the A87/A100/A118/A120/A122/A124 pattern. Findings
  carry page + rule + counts only; attribute values,
  ids, and labels are never echoed.
- `tests/a126-aria-semantics-audit.test.js` —
  real-tree pins plus seeded mutation tests (temp
  fixture trees); every one of the 17 rules is caught
  by name with exact counts, the known-legacy pins are
  proven exact and marker-scoped in both directions,
  a comprehensive clean aria page stays clean, and a
  sentinel-value page proves findings never echo
  values. The real `site/` is never mutated by tests.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No
  compiled file was hand-edited; no Barrow reference
  added; public JSON still sig-001–003 only. The
  milestone register, morning review, and deploy-prep
  doc were not edited.

## Why

A87 judged accessible naming routes for native buttons
and form controls and explicitly left aria reference
validity outside those routes out of scope. A122 left
aria-* semantics beyond A87 naming out of scope. A124
judged general attribute applicability and counted
aria-* attributes without judging them, naming aria
applicability semantics a separate surface. That is
the defect class here: an aria attribute or role a
browser or assistive technology ignores, cannot parse,
or cannot resolve silently does nothing, so the
author's intent — a name, a state, a live region, a
controlled element, a widget pattern — is not in
effect while the markup reads as if it were. A126
owns exactly that surface, 17 rules:

- `unknown-aria-attribute` / `unknown-role`: an aria-*
  attribute outside the known-attribute table (53
  attributes, ARIA 1.2 plus the shipped 1.3 braille
  additions) or a role token outside the known-role
  table (85 concrete roles), including near-miss
  spellings, an empty `role=""`, and a bogus fallback
  token even when a known token follows it. A new
  legitimate attribute or role fails closed until
  classified — the A104/A124 unknown shape.
- `abstract-role`: abstract roles (`widget`,
  `composite`, `structure`, `section`, `landmark`,
  `range`, …) used in markup.
- `aria-value-invalid`: enumerated, token-list,
  integer, and numeric aria values outside their
  grammars (`aria-live` outside off/polite/assertive,
  `aria-expanded` outside true/false/undefined,
  `aria-relevant` tokens outside additions/removals/
  text/all with `all` standing alone, `aria-level`
  below 1, a non-numeric `aria-valuenow`, an empty
  `aria-description`/`aria-roledescription`). Token
  values are ASCII case-insensitive and trimmed, as in
  browsers. `aria-value-range`: `aria-valuemin` above
  `aria-valuemax`, or `aria-valuenow` outside the
  declared range.
- `redundant-role`: an explicit role identical to the
  implicit native role (`role="navigation"` on `nav`,
  `role="button"` on `button`, …). Explicit
  `presentation`/`none` on an `img` with empty alt is
  exempt: it is the A87 decorative marker.
- `aria-attribute-inapplicable`: a non-global aria
  attribute on an element whose effective role
  (explicit role, else implicit native role from ARIA
  in HTML — input type states, select shape, named
  section/form landmarks, scoped header/footer) does
  not support it: `aria-pressed` only on button,
  `aria-checked` only on the checkable roles,
  `aria-expanded` only on the expandable roles,
  `aria-selected` only on the selectable roles,
  `aria-sort` only on columnheader/rowheader, the
  `aria-value*` family only on the range roles, and
  so on. Global aria attributes (`aria-label`,
  `aria-hidden`, `aria-live`, `aria-controls`,
  `aria-current`, `aria-haspopup`, …) apply
  everywhere except where the next two rules restrict
  them.
- `naming-prohibited`: a non-empty `aria-label` or
  `aria-labelledby` on a role where naming is
  prohibited (generic, paragraph, presentation, none,
  caption, code, deletion, emphasis, insertion,
  strong, subscript, superscript, time) — a plain
  `div`/`span`/`p` with `aria-label` is not named.
  `aria-label-empty`: `aria-label` present but empty
  or whitespace-only.
- `aria-reference-dangling` / `aria-reference-empty`:
  every IDREF(S) aria attribute (`aria-labelledby`,
  `aria-describedby`, `aria-controls`, `aria-owns`,
  `aria-activedescendant`, `aria-details`,
  `aria-errormessage`, `aria-flowto`) on every element
  resolved against the page's ids, counted per missing
  reference occurrence; an empty reference attribute
  is a defect (`aria-activedescendant=""` excepted:
  empty there means no active descendant). A87 only
  judged `aria-labelledby` as a naming route for
  buttons and controls.
- `aria-hidden-focusable`: a focusable element (link
  with href, button, non-hidden input, select,
  textarea, summary, iframe, audio/video with
  controls, contenteditable, `tabindex >= 0`) inside
  an `aria-hidden="true"` subtree, itself included —
  keyboard-focusable while hidden from assistive
  technology. Subtrees under `hidden` or `inert` are
  exempt (the scanner drawer's closed state is
  `hidden`, so it is clean), as are disabled controls
  and `tabindex="-1"`.
- `presentation-conflict`: `role="presentation"`/
  `"none"` on a focusable or natively interactive
  element, or carrying `aria-label`/`aria-labelledby`
  or another global aria attribute besides
  `aria-hidden` — the presentation role is ignored in
  those cases.
- `role-required-property`: an explicit widget role
  missing a required aria property (checkbox/switch/
  radio/menuitemcheckbox/menuitemradio without
  `aria-checked`, option/tab without `aria-selected`,
  slider/meter/scrollbar without the `aria-value*`
  trio, spinbutton without `aria-valuenow`, scrollbar
  without `aria-controls`, combobox without
  `aria-expanded`/`aria-controls`). Native elements
  carry these states natively and are not judged.
- `role-required-name`: an explicit role that
  requires an accessible name (button, link, checkbox,
  radio, switch, tab, menuitem family, option, img,
  slider, combobox, textbox, searchbox, spinbutton,
  listbox, tree, grid, dialog family, …) with no name
  from `aria-label`, resolving `aria-labelledby`, a
  native label route, `alt` on a native img, or text
  content where the role takes its name from content.
  A87 owns native button/control naming.
- `role-required-children`: an explicit container
  role with no descendant in a required owned role
  (menu/menubar without the menuitem family, listbox
  without option, tree without treeitem, grid/table/
  treegrid without row, row without the cell family,
  tablist without tab, radiogroup without radio, list
  without listitem, feed without article), counting
  descendants through generic/presentation wrappers.
  Native containers (`ul`, `table`, `select`) are not
  judged; their content model is A100's surface.
- `landmark-label-duplicate`: two landmarks of the
  same role (banner, complementary, contentinfo,
  form, main, navigation, region, search) carrying the
  same non-empty accessible name, so they cannot be
  told apart. Landmarks under `hidden`/`inert`/
  `aria-hidden` are excluded (the research page's
  hidden mobile nav sharing the desktop nav's name is
  therefore clean). Unnamed landmarks are not judged.

Not judged, by design: attributes and roles on custom
elements (tag name containing `-`), counted only, as
in A124 — they may use element internals. SVG/MathML
foreign content is skipped, as in A87/A100/A122/A124,
so aria inside inline SVG is out of scope.

## Measured real tree (aecc76c): 16 pinned, else clean

- 21 pages, 3199 elements, 262 aria attributes (11
  distinct: label, hidden, labelledby, expanded, live,
  haspopup, current, controls, pressed, describedby,
  relevant), 35 role attributes (6 distinct roles:
  status, menu, group, note, alert, log), 70 IDREF(S)
  references (8 dangling), 12 `aria-hidden="true"`
  elements outside foreign content, 26 live regions,
  135 landmarks, 151 foreign (SVG/MathML) elements
  skipped, 0 custom elements.
- Exactly 16 defects, all pinned as known-legacy in
  the tool, marker-scoped so synthetic shell pages at
  the same paths do not trip a stale-pin finding and a
  markerless page is judged unpinned. Pin shrinkage,
  growth, or any new class is a finding, never
  re-pinned to pass:
  - The seven compiled legacy SSR pages (annexation,
    disclosure, faq, gallery, log, projects, story
    directory pages) each carry one dangling
    `aria-controls` reference: the search toggle
    controls an element id that does not exist on the
    page. Compiled output with no source in this repo,
    never hand-edited; marker-scoped to the compiled
    pages' `data-precedence` attribute.
  - `site/research/index.html` carries one statically
    dangling `aria-labelledby` on its sheet dialog;
    the referenced heading is created by
    `site/research/js/views.js` when the sheet opens,
    so it resolves at runtime but not in static
    markup. Pinned, marker-scoped to the sheet dialog.
    Runtime resolution itself is unproven by this
    audit.
  - Eight hand-written pages (404, disclosure, faq,
    gallery, log, projects, story, updates `.html`
    pages) each carry one follow menu with
    `role="menu"` whose two links have no `menuitem`
    role (`role-required-children`), marker-scoped to
    the follow-menu markup. Fixing it — menuitem
    roles, or dropping the menu role and
    `aria-haspopup="true"` for a disclosure pattern —
    is an owner cleanup with its CACHE_VERSION bump
    and the A124 attribute-count pins updated together;
    not changed here, so zero `site/` bytes changed.
- Everything else is clean: no unknown aria attribute
  or role, no invalid value, no inapplicable
  non-global aria attribute, no naming-prohibited or
  empty label, no focusable element inside a
  non-hidden `aria-hidden` subtree, no presentation
  conflict, no explicit widget missing a required
  property, name, or owned role beyond the pinned
  menus, and no same-role landmarks sharing a name.

## Limits

Static markup only, a hand-rolled tokenizer, not a
spec-complete parser. The role/attribute tables are a
defensible local subset of ARIA, not the spec itself:
an attribute or role absent from the tables fails
closed as unknown until classified, and a table entry
could in principle be narrower than a future spec
addition. Implicit native roles follow ARIA in HTML
for the elements these pages use. No DOM is built, so
JS-set aria attributes, JS-created elements (including
the research sheet heading its pin records), shadow
DOM, custom-element internals, keyboard interaction,
focus management, APG pattern completeness beyond
required owned roles, contrast, screen-reader
behaviour, and physical-device behaviour (owner item
A8) are invisible and unproven. `<template>` and
`<noscript>` contents are audited as markup, as in
the earlier audits, although template contents are
inert until cloned. Same-model tooling is not
independent verification; integration is not
intelligence; no rating claim follows.

## Verification

```
node tools/aria-semantics-audit.js
node --test tests/a126-aria-semantics-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/aria-semantics-audit.js`,
`tools/release-audit.js`,
`tests/a126-aria-semantics-audit.test.js`, and this
doc. No `site/` bytes, no deploy, no publication.
