# A134 — Disclosure/dialog semantics audit in the release gate

Status: milestone branch only
(`milestone/a134-audit`, from `363841e`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime, screen-reader, and physical-device behaviour
remain owner item A8, unproven.

## What was added

- `tools/disclosure-dialog-audit.js` — deterministic,
  offline, pure-Node, read-only audit over every HTML
  page under `site/`. Runnable standalone
  (`node tools/disclosure-dialog-audit.js [--root DIR]
  [--json]`, exit 0 clean / 1 findings / 2 usage
  error). It tokenizes markup in the
  A87/A100/A122/A124/A126/A128/A132 shape (comments and
  script/style bodies stripped, first attribute wins,
  entity-decoded values, textarea/title raw text,
  SVG/MathML foreign content skipped), builds an
  element tree, and judges native disclosure/dialog
  semantics.
- `tools/release-audit.js` — wired in as the
  `disclosure-dialog` check with a summary line,
  following the A87/A100/A118/A120/A122/A124/A126/
  A128/A130/A132 pattern. Findings carry page + rule +
  counts only; attribute values, ids, and label text
  are never echoed.
- `tests/a134-disclosure-dialog-audit.test.js` —
  real-tree pins plus seeded mutation tests (temp
  fixture trees and `auditPage`); every one of the 27
  rules is caught by name with exact counts, most as
  the sole violation on the page so no rule
  double-counts another, the known-legacy pin is proven
  exact and marker-scoped in both directions, clean
  details/dialog/popover/invoker markup stays clean,
  and a sentinel-value page proves findings never echo
  values. The real `site/` is never mutated by tests.
- `tests/a100-html-structure-audit.test.js` — its
  synthetic clean fixture carried a `method="dialog"`
  form outside any dialog, which the new check now
  flags; the fixture form now sits inside a named
  dialog, following the A128 precedent of keeping
  earlier fixtures clean under a new gate check. The
  A100 assertions are unchanged.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No
  compiled file was hand-edited; no Barrow reference
  added; public JSON still sig-001–003 only. The
  milestone register, morning review, and deploy-prep
  doc were not edited.

## Why

The surface was chosen by inspecting `site/` first:
12 `details`/`summary` pairs (the hand-written FAQ),
1 `dialog` (the research sheet), and no
`time`/`data`/`meter`/`progress`/`output` markup at
all, so a disclosure/dialog audit judges real shipped
markup while a time/data/meter audit would have been
mutation-only. Coverage was checked against the
existing gate first. A87 owns accessible naming for
buttons and controls, duplicate ids page-wide, and
heading order; it never judged summary naming or
disclosure structure. A100 owns tag balance; a
`summary` outside `details` or a second `summary` is
balanced markup it does not judge. A122 owns the form
`method`/`formmethod` value grammar
(get/post/dialog) without judging whether a dialog
method sits inside a dialog it can close. A124 owns
whether disclosure attributes apply at all (`open`
only on details/dialog, `name` on details,
`popovertarget`/`popovertargetaction` on
button/input, `command`/`commandfor` on button,
`popover` as a global attribute) and counted their
values without judging them. A126 owns aria semantics
(`aria-expanded` grammar and applicability,
`aria-modal` only on dialog/alertdialog, redundant
roles such as `role="button"` on summary, dangling
`aria-labelledby` references) without judging whether
`aria-expanded` agrees with the native open state.
A130 owns focus semantics (summary is natively
tabbable) without judging what a summary contains.
None of them judged the native disclosure/dialog
content model, where browsers and assistive technology
fail by silent repair: a summary that is not the first
child of its details is not the disclosure control at
all, a second summary is inert text, an
exclusive-accordion name group with two open members
closes one on parse, `open="false"` still opens, a
`popovertarget` naming a non-popover does nothing when
clicked, and a form `method="dialog"` outside a dialog
submits nowhere. A134 owns exactly that surface, for
native `details`/`summary`/`dialog` markup, the
`popover` attribute and its invokers,
`command`/`commandfor` invokers, and dialog-method
forms, 27 rules:

- `summary-parent-invalid`: a summary whose parent is
  not details. `details-summary-missing`: a details
  with no summary child (house rule — the browser
  supplies a generic "Details" label that names
  nothing). `details-summary-multiple`: summary
  children beyond the first, per excess.
  `details-summary-position`: the first summary is not
  the details' first element child (script/template
  may precede it).
- `summary-empty`: a summary with no text, image alt,
  or non-empty aria-label/aria-labelledby — the
  control announces with no name (A87 owns `<button>`
  naming; summary naming is judged here).
  `summary-interactive-content`: an interactive element
  (a/area with href, button, details, embed, iframe,
  input, label, select, textarea, audio/video with
  controls, img with usemap) descended from a summary,
  per such element; heading content inside summary is
  explicitly allowed by HTML and not judged.
  `details-content-empty`: a details whose content
  beyond its summary carries no text, image alt, or
  interactive/media element (script/template and empty
  shell elements do not fill it; house rule).
- `details-open-invalid` / `dialog-open-invalid`: an
  open value neither empty nor "open" — the
  boolean-attribute trap. `details-name-empty`: an
  empty/whitespace name, which joins no exclusive
  accordion group. `details-name-multiple-open`: open
  members beyond the first in one non-empty name
  group, per excess (open presence counts whatever its
  value; the trap is its own finding).
- `dialog-empty`: a dialog carrying no text, image
  alt, or interactive/media element (house rule; a
  JS-populated shell is pinned known-legacy, never
  silently exempt). `dialog-name-missing`: a dialog
  with neither non-empty aria-label nor
  aria-labelledby (house rule; whether labelledby
  targets exist is A126's dangling-reference surface,
  title alone does not count as in A87).
- `popover-value-invalid`: a popover value outside
  "", auto, manual, hint, matched exactly after ASCII
  lowercasing (enumerated attributes are not trimmed;
  an invalid value falls back to manual, losing
  light-dismiss). `popover-empty`: an empty popover
  shell, as `dialog-empty` (house rule).
  `popovertarget-unresolved`: a popovertarget (empty
  included) naming no element id on the page.
  `popovertarget-not-popover`: a popovertarget
  resolving to an element with no popover attribute
  (duplicate ids resolve to the first element, as in
  browsers; the duplication is A87's).
  `popovertargetaction-invalid`: a value outside
  show/hide/toggle, empty included.
  `popovertargetaction-without-target`: an action with
  no popovertarget.
- `commandfor-unresolved`: a commandfor naming no
  element id. `command-value-invalid`: a command that
  is neither a known command (show-modal, close,
  request-close, show-popover, hide-popover,
  toggle-popover) nor a custom `--`-prefixed command.
  `command-target-mismatch`: a dialog command aimed at
  a non-dialog, or a popover command aimed at an
  element with no popover attribute (custom commands
  may target anything; an unresolved target is
  `commandfor-unresolved`, not double-counted).
  `command-without-target` /
  `commandfor-without-command`: the invoker pair split
  in half.
- `aria-expanded-mismatch`: an aria-expanded true/false
  on a summary disagreeing with its parent details
  open state; A126 owns the grammar, values other than
  true/false are its finding, skipped here.
  `disclosure-role-incoherent`: role="dialog"/
  "alertdialog" on details/summary, role="button" on
  details/dialog, or role="group" on summary/dialog,
  once per element; A126 owns redundant roles, and an
  explicit role="dialog" on a popover element is a
  legitimate pattern, not judged.
  `form-method-dialog-outside-dialog`: a form
  method="dialog" or submitter formmethod="dialog"
  with no dialog ancestor — there is no dialog to
  close; A122 owns the value grammar, and a form=
  association into a dialog is not modelled.

Not judged, by design: attributes on custom elements,
counted only, as in A124/A126/A132 (a custom element
may still be a popover/command target, judged by its
tag and popover attribute, because the invoker's
reference resolves to it whatever it is). SVG/MathML
foreign content is skipped, as in the earlier audits,
so disclosure markup inside inline SVG is out of
scope. Whether summary or dialog text is meaningful,
whether a dialog should be modal, and aria-modal
coherence with runtime `showModal()` state are not
judged; A126 owns aria-modal applicability. Obsolete
or inapplicable disclosure attributes are already A124
findings and are not repeated.

## Measured real tree (363841e): 1 pinned, else clean

- 21 pages, 3199 elements, 12 details, 12 summaries,
  1 dialog, 0 popovers, 1 open details, 0 open
  dialogs, 0 named details (0 name groups), 0
  popovertarget/popovertargetaction/command/commandfor
  attributes, 0 aria-expanded summaries, 0 dialog form
  methods, 0 role=dialog/alertdialog, 151 foreign
  (SVG/MathML) elements skipped, 0 custom elements.
- Exactly 1 defect, on a hand-written page, pinned as
  known-legacy in the tool, marker-scoped to the
  dialog's `sheet` id so synthetic shell pages at the
  same path do not trip a stale-pin finding and a
  markerless page is judged unpinned. Pin shrinkage,
  growth, or any new class is a finding, never
  re-pinned to pass:
  - `site/research/index.html`: its sheet `<dialog>` is
    empty in static markup (`dialog-empty` 1); the
    research sheet script populates it at runtime
    before showing it, the same JS-shell class as
    A132's pinned search-results list and A126's pinned
    dangling aria-labelledby on the same dialog.
    Rendering a static placeholder inside the dialog is
    an owner cleanup with its CACHE_VERSION bump; not
    changed here, so zero `site/` bytes changed.
- The hand-written FAQ disclosures are clean: 12
  details, every summary the first child with a text
  name, one open, no name groups, no interactive
  content inside any summary. No compiled legacy page
  carries details/summary/dialog markup at all, so no
  compiled defect needed pinning and no compiled file
  was hand-edited.
- Everything else is clean: no orphan or misplaced
  summary, no empty summary/details/dialog shell beyond
  the pin, no unnamed dialog (the sheet dialog carries
  aria-labelledby; its dangling target is A126's pin),
  and no open/name/popover/invoker/command/
  aria-expanded/role/form-method defect (those surfaces
  are unused in the tree and are mutation-tested only).

## Limits

Static markup only, a hand-rolled tokenizer, not a
spec-complete parser. No DOM is built, so JS-created
or JS-populated disclosure content (including the
pinned sheet dialog filling at runtime), runtime
open/popover/modal state, shadow DOM, custom-element
internals, keyboard and screen-reader announcement of
expanded state, and physical-device behaviour (owner
item A8) are invisible and unproven. There is no
adoption-agency or implied-end-tag reconstruction
beyond the tokenizer contract: stray content is judged
where it is written, not where a browser would move
it. `<template>` and `<noscript>` contents are audited
as markup, as in the earlier audits, although template
contents are inert until cloned; a fragment root
directly inside `<template>` (a `<summary>` awaiting
clone into a details) is exempt from the parent rule,
since a fragment has no parent context. A submitter
associated into a dialog by a form= attribute rather
than ancestry is judged by ancestry only. The
summary-required, no-empty-shell, and dialog-name
rules are house rules stricter than the HTML minimum,
named as such in the tool header. Same-model tooling
is not independent verification; integration is not
intelligence; no rating claim follows.

## Verification

```
node tools/disclosure-dialog-audit.js
node --test tests/a134-disclosure-dialog-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/disclosure-dialog-audit.js`,
`tools/release-audit.js`,
`tests/a134-disclosure-dialog-audit.test.js`,
`tests/a100-html-structure-audit.test.js` (fixture
only), and this doc. No `site/` bytes, no deploy, no
publication.
