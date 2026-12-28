# A130 — Focus/tabindex semantics audit in the release gate

Status: milestone branch only
(`milestone/a130-focus-audit`, from `f4a810a`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime, keyboard, screen-reader, and physical-device
behaviour remain owner item A8, unproven.

## What was added

- `tools/focus-semantics-audit.js` — deterministic,
  offline, pure-Node, read-only audit over every HTML
  page under `site/`. Runnable standalone
  (`node tools/focus-semantics-audit.js [--root DIR]
  [--json]`, exit 0 clean / 1 findings / 2 usage
  error). It tokenizes markup in the
  A87/A122/A124/A126/A128 shape (comments and
  script/style bodies stripped, first attribute wins,
  entity-decoded values, textarea/title raw text,
  SVG/MathML foreign content skipped), builds an
  element tree with ancestor-inclusive hidden /
  aria-hidden state, and judges tabindex values and
  focus coherence.
- `tools/release-audit.js` — wired in as the
  `focus-semantics` check with a summary line,
  following the A87/A122/A124/A126/A128 pattern.
  Findings carry page + rule + counts only; attribute
  values, ids, class names, link text, and hrefs are
  never echoed.
- `tests/a130-focus-semantics-audit.test.js` —
  real-tree pins plus seeded mutation tests (temp
  fixture trees and `auditPage`); every one of the 21
  rules is caught by name with exact counts, most as
  the sole violation on the page so no rule
  double-counts another, the known-legacy pins are
  proven exact and marker-scoped in both directions,
  clean drawer/roving/region/skip-link shapes stay
  clean, and a sentinel-value page proves findings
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
A87 owns accessible naming, duplicate ids, and heading
order; it never judged tab order. A100 owns
interactive-content nesting. A122 owns form/input
semantics, including autofocus duplicates among form
controls (input/select/textarea/button) and autofocus
on a hidden input. A124 owns whether attributes apply
at all (tabindex/accesskey are global, counted without
judging values; autofocus applicability is its table).
A126 owns aria semantics, including focusable elements
inside aria-hidden subtrees (native focusables and
tabindex ≥ 0, exempting hidden/inert subtrees, disabled
controls, and tabindex="-1"). None of them judged
tabindex values, whether explicit focus intent survives
the hidden/inert/inline-display patterns detectable
statically, accesskey grammar or collisions, autofocus
coherence beyond form controls, contenteditable values,
the boolean-attribute trap on hidden/inert, or
skip-link target resolution — where browsers fail
silently: a positive tabindex quietly reorders the
whole page's tab sequence, an invalid tabindex is
dropped to the default, a skip link to a non-focusable
target moves nothing in some browsers, and
hidden="false" still hides. A130 owns exactly that
surface, 21 rules, with ownership split so no defect
is double-counted against A122/A126:

- `tabindex-invalid`: a tabindex that is not an integer
  (trimmed, optional sign, digits only) — browsers drop
  it to the default. `tabindex-positive`: tabindex > 0,
  a house rule — it jumps the element ahead of the
  whole document-order tab sequence.
  `tabindex-negative-excess`: tabindex < -1, a house
  rule — only -1 (programmatic focus) is written;
  browsers clamp the rest to -1, hiding drift.
  `tabindex-redundant`: tabindex="0" on an element
  already tabbable natively. `tabindex-on-disabled`: a
  valid tabindex on a disabled
  button/input/select/textarea/fieldset/optgroup/
  option, where it is ignored.
- `interactive-removed-from-tab-order`: a natively
  interactive element (a/area with href, button, input
  not type=hidden, select, textarea, summary, iframe,
  audio/video with controls, contenteditable) with
  tabindex="-1" — pointer-reachable, keyboard-removed.
  Exempt: disabled, hidden-subtree, and
  aria-hidden-subtree elements (removal is the point
  there), roving-tabindex widget roles (tab, menuitem
  family, option, radio, treeitem, gridcell), and skip
  links (owned by `skip-link-not-tabbable`).
  `noninteractive-tab-stop`: tabindex="0" on an element
  that is not natively interactive, carries no
  interactive role, and is not a named region/group
  (the scrollable-region pattern) — a tab stop that
  does nothing.
- `focus-intent-in-hidden-subtree`: explicit focus
  intent — valid tabindex ≥ 0 or a non-empty accesskey
  — on an element in a hidden subtree (the element or
  an ancestor carrying hidden, inert, or an inline
  style whose last display declaration is `none` or
  whose last visibility declaration is
  `hidden`/`collapse`), counted once per element.
  Native focusables inside a hidden subtree are not a
  defect by themselves: the closed-drawer pattern
  toggles hidden at runtime, and the real home page's
  scanner drawer is exactly that shape. Class-based
  hiding is not judged — resolving it needs the
  cascade, and responsive utility classes (hidden below
  a breakpoint, shown above it) are legitimate.
  `aria-hidden-focus-intent`: tabindex="-1" or a
  non-empty accesskey into an aria-hidden="true"
  subtree that is not otherwise hidden and not
  disabled — programmatic focus or a keyboard shortcut
  into content hidden from assistive technology. A126
  owns native focusables and tabindex ≥ 0 there, so an
  accesskey on a natively focusable element is A126's
  finding, not repeated.
- `accesskey-invalid`: empty, a repeated token, or a
  token that is not exactly one Unicode code point,
  once per element. `accesskey-duplicate`: the same
  token (ASCII case-insensitive) claimed by more than
  one element, per excess claim.
- `autofocus-duplicate`: autofocus excess beyond what
  A122 already counts — total autofocus minus the
  larger of 1 and the form-control count, when
  positive — so a control plus a contenteditable
  autofocus is caught without double-reporting the
  two-control case A122 owns. `autofocus-incoherent`:
  autofocus on a disabled element or in a hidden
  subtree, judged only where autofocus applies
  (button/input/select/textarea/contenteditable;
  applicability elsewhere is A124), excluding input
  type=hidden (A122) and aria-hidden subtrees (A126).
- Skip links (an `<a>` whose class carries a skip token
  or whose text begins with "skip"):
  `skip-link-target-missing` (href not a same-page
  fragment, empty fragment, or fragment resolving to no
  id), `skip-link-target-not-focusable` (target exists
  but has no valid tabindex and is not natively
  interactive — a house rule, the target carries
  tabindex="-1" so activating the link actually moves
  focus in every browser), `skip-link-not-first` (a
  tabbable skip link preceded by a tabbable non-skip
  element), `skip-link-not-tabbable` (tabindex="-1" or
  in a hidden subtree; an aria-hidden skip link is
  A126's), `skip-link-duplicate` (each beyond the
  first). Skip-link absence is not judged — the scope
  is coherence where a skip link exists, and the
  real-tree inventory is pinned in the tests.
- `contenteditable-invalid`: a value outside "",
  "true", "false", "plaintext-only" — browsers fall
  back to editable, so a mistyped "false" leaves the
  element editable and tabbable.
  `hidden-value-invalid`: a hidden value outside "",
  "hidden", "until-found" — hidden="false" still
  hides. `inert-value-invalid`: an inert value neither
  "" nor "inert" (the A122 boolean-attribute
  convention) — inert="false" still inerts.

Global focus attributes on custom elements are judged
(tabindex/accesskey/autofocus/contenteditable/hidden/
inert are host-element semantics in the light DOM,
unlike the component-internal attributes A124/A126
count only); a custom element is never natively
interactive here. SVG/MathML foreign content is
skipped, as in the earlier audits.

## Measured real tree (f4a810a): 7 pinned, else clean

- 21 pages, 3199 elements, 7 tabindex attributes (all
  -1: five `<main id="content">` skip targets, one h3,
  one p on the intelligence page), 556 tabbable, 7
  programmatic-focusable, 582 natively interactive, 12
  skip links, 12 hidden attributes, 0 accesskey, 0
  autofocus, 0 inert, 0 contenteditable, 0 inline
  display/visibility styles, 151 foreign (SVG/MathML)
  elements skipped, 0 custom elements.
- Exactly 7 defects, one on each compiled legacy
  directory page, pinned as known-legacy in the tool,
  marker-scoped to the compiled skip anchor's
  `focus:not-sr-only` utility class so synthetic shell
  pages at the same paths do not trip a stale-pin
  finding and a markerless page is judged unpinned.
  Pin shrinkage, growth, or any new class is a finding,
  never re-pinned to pass:
  - `site/annexation/index.html`,
    `site/disclosure/index.html`, `site/faq/index.html`,
    `site/gallery/index.html`, `site/log/index.html`,
    `site/projects/index.html`,
    `site/story/index.html`: each skip link targets a
    `<div id="content">` with no tabindex
    (`skip-link-target-not-focusable` 1 each). Compiled
    React SSR output with no source in this repo, never
    hand-edited; fixing it — tabindex="-1" on the
    target, or a `<main tabindex="-1">` as the five
    hand-written pages already have — is an owner
    cleanup at the source/rebuild; not changed here, so
    zero `site/` bytes changed.
- The five hand-written skip links (home, intelligence,
  research, domains, domains/crypto) target a
  `<main id="content" tabindex="-1">`, are first in tab
  order, and are clean. The other nine pages (404, the
  scanner stub, and the seven compiled `.html` twins)
  carry no skip link; absence is counted, not judged.
- Everything else is clean: no positive, invalid,
  redundant, or on-disabled tabindex, no interactive
  element removed from the tab order, no
  noninteractive tab stop, no focus intent defeated by
  a hidden subtree or aimed into an aria-hidden
  subtree, no accesskey or autofocus defect, no
  dangling or misplaced skip link, and no
  contenteditable/hidden/inert value trap. The home
  page's hidden, aria-hidden scanner drawer full of
  native controls is the legitimate closed-drawer
  pattern and is not flagged.

## Limits

Static markup only, a hand-rolled tokenizer, not a
spec-complete parser. No DOM is built and no CSS
cascade is resolved, so JS-created or JS-repaired
focusables, runtime hidden/inert toggling, class- or
stylesheet-based hiding (including responsive utility
classes and sr-only patterns), shadow DOM,
custom-element internals, actual tab order, focus
visibility, keyboard behaviour, screen-reader
announcement, and physical-device behaviour (owner
item A8) are invisible and unproven. A disabled
fieldset barring descendant controls is not modelled
(only an element's own disabled attribute).
`<template>` and `<noscript>` contents are audited as
markup, as in the earlier audits, although template
contents are inert until cloned. The no-positive-
tabindex, tabindex-only-0/-1, no-redundant-tabindex,
and focusable-skip-target rules are house rules
stricter than the HTML minimum, named as such in the
tool header. Same-model tooling is not independent
verification; integration is not intelligence; no
rating claim follows.

## Verification

```
node tools/focus-semantics-audit.js
node --test tests/a130-focus-semantics-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/focus-semantics-audit.js`,
`tools/release-audit.js`,
`tests/a130-focus-semantics-audit.test.js`, and this
doc. No `site/` bytes, no deploy, no publication.
