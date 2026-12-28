# A144 — Heading/sectioning semantics audit in the release gate

Status: milestone branch only
(`milestone/a144-heading-audit`, from `a8dd84b`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime, keyboard, screen-reader, and physical-device
behaviour remain owner item A8, unproven.

## What was added

- `tools/heading-sectioning-audit.js` — deterministic,
  offline, pure-Node, read-only audit over every HTML
  page under `site/`. Runnable standalone
  (`node tools/heading-sectioning-audit.js [--root DIR]
  [--json]`, exit 0 clean / 1 findings / 2 usage
  error). It tokenizes markup in the
  A87/A122/A124/A126/A128/A130/A138/A140/A142 shape
  (comments and script/style bodies stripped, first
  attribute wins, entity-decoded values, textarea/title
  raw text, SVG/MathML foreign content skipped), builds
  an element tree with ordered descendant text and
  ancestor-inclusive hidden / aria-hidden state, and
  judges the heading outline and sectioning coherence.
- `tools/release-audit.js` — wired in as the
  `heading-sectioning` check with a summary line,
  following the A87/A122/A124/A126/A128/A130/A132/
  A134/A136/A138/A140/A142 pattern. Findings carry page
  + rule + counts only; heading text, label text, ids,
  and attribute values are never echoed.
- `tests/a144-heading-sectioning-audit.test.js` —
  real-tree pins plus seeded mutation tests (temp
  fixture trees and `auditPage`); every one of the 26
  rules is caught by name with exact counts as the sole
  violation on the page so no rule double-counts
  another, clean outline/sectioning shapes stay clean,
  hidden headings stay exempt, shapes owned by
  A87/A126/A138/A142 stay clean here, the known-legacy
  pins are proven exact and marker-scoped in both
  directions, and a sentinel-value page proves findings
  never echo values. The real `site/` is never mutated
  by tests.
- `tests/a62-release-audit.test.js`,
  `tests/a92-asset-audit.test.js`, and
  `tests/a94-sitemap-canonical-audit.test.js` — shared
  clean-fixture maintenance only, following the
  A87/A96/A108/A110/A114/A140 precedent in those
  fixtures: their fixture pages now carry exactly one
  h1, as the new gate requires, so the clean baselines
  stay clean. No assertion was changed or weakened.
  (The A87/A96/A98/A100/A102/A104 release fixtures
  already carried an h1 per page.)
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No compiled
  file was hand-edited; no Barrow reference added;
  public JSON still sig-001–003 only. The milestone
  register, morning review, and deploy-prep doc were not
  edited.

## Why

Coverage was checked against the existing gate first.
A87 owns exactly one heading rule, `heading-skip`
(level increases by more than one), and its header
explicitly leaves first-heading level and multiple h1
out of scope. A100 owns tag balance and interactive
nesting. A126 owns aria grammars (including aria-level
below 1 and non-integer), unknown/abstract/redundant
roles, dangling aria references, and
presentation-conflict on focusable or aria-carrying
elements. A138 owns the landmark map: banner/main/
contentinfo counts and top-level placement,
navigation/complementary/region naming,
landmark-empty, and scoped header/footer
classification. A142 owns the address content model
(empty address, forbidden heading/sectioning
descendants). None of them judged the heading outline
itself — whether a page has exactly one h1, whether it
comes first and at page level, whether headings are
empty, duplicated, generic, hidden from assistive
technology, inside interactive content, holding block
content, or stripped of heading semantics — or
sectioning coherence: whether a section/article is
titled, whether sectioning content is empty, whether
header/footer nest inside header/footer, whether an
hgroup is well formed, or whether a sectioning
element's accessible name points at a heading or
merely repeats it. That is the defect class here: a
heading list that misdescribes the page to assistive
technology and machine readers while the visual page
looks correct. A144 owns exactly that surface, 26
rules, split so no defect is double-counted:

- Outline: `h1-missing` (no visible outline h1; house
  rule, exactly one h1 per page), `h1-multiple` (each
  extra outline h1), `h1-not-first-heading` (an h1
  exists but subheadings precede it),
  `h1-nested-in-sectioning` (visible h1 scoped inside
  article/aside/nav/section/footer/address or a
  sectioning root; house rule). The outline is visible
  native h1–h6 outside sectioning roots (blockquote,
  details, dialog, fieldset, figure, td), so a quoted
  h1 does not satisfy the page. A87's heading-skip is
  not repeated.
- Heading content: `heading-empty` (no text, img alt,
  or resolved name), `heading-aria-hidden` (sighted
  users get the heading, assistive technology does
  not), `heading-duplicate-text` (extra occurrences of
  one normalized text; house rule),
  `heading-generic-text` (whole text is a placeholder
  such as "Heading"; house rule),
  `heading-inside-interactive` (heading inside
  a[href]/button/role=button/link; a link inside a
  heading and a heading inside summary are legitimate),
  `heading-block-descendant` (block content inside a
  heading, per descendant),
  `heading-aria-level-mismatch` (integer aria-level
  contradicting the native level; grammar is A126's),
  `heading-role-removed` (role=presentation/none/
  generic stripping heading semantics — the silent case
  A126's presentation-conflict does not cover).
- Explicit role headings: `role-heading-empty`,
  `role-heading-level-missing` (silently defaults to
  level 2; house rule, state the level),
  `role-heading-level-out-of-range` (integer aria-level
  above 6; below 1/non-integer is A126's).
- Sectioning: `section-untitled` / `article-untitled`
  (visible non-empty section/article with no resolved
  accessible name and no belonging visible heading —
  a nested article's heading does not title its parent
  section; house rule), `sectioning-empty` (visible
  section/article with no text and no
  image/control/link descendant; empty nav/aside and
  top-level header/footer are A138's landmark-empty),
  `header-footer-nested` (header/footer inside
  header/footer; inside address is A142's),
  `header-footer-empty` (visible scoped header/footer
  with nothing in it; top-level empty
  banner/contentinfo is A138's).
- hgroup: `hgroup-without-heading`,
  `hgroup-multiple-headings` (each extra heading
  child), `hgroup-invalid-child` (element child neither
  h1–h6 nor p, per child).
- Sectioning names: `sectioning-label-not-heading`
  (section/article/aside aria-labelledby resolving to a
  non-heading; house rule; dangling references are
  A126's and suppress it),
  `sectioning-label-duplicates-heading` (aria-label
  merely repeating the belonging heading; house rule),
  `sectioning-role-removed` (section/article/aside/
  nav/header/footer with role=presentation/none/
  generic). Aside/nav naming stays A138's, so there is
  deliberately no aside/nav untitled rule, and no
  heading-in-address rule (A142's).

Definitions: a heading is visible when neither it nor
an ancestor carries hidden, inert, or inline
display:none / visibility:hidden|collapse (the
A130/A138 hidden-subtree definition; class-based
hiding is not judged), and it is not inside an
aria-hidden subtree. Hidden headings are counted, not
judged for outline/emptiness/duplication (the
closed-drawer pattern); content-model rules (inside
interactive, block descendant, header/footer nesting,
hgroup shape, aria-level mismatch, semantics-removing
roles) judge every element, hidden or not. A
section/article is titled by a resolved accessible
name (the A126/A138 resolution) or a visible
descendant heading whose nearest sectioning ancestor
is the element itself. Custom elements are counted,
not judged (their light-DOM descendants still are);
SVG/MathML foreign content is skipped (A136's
surface).

## Real-tree result (a8dd84b)

21 pages, 3199 elements, 213 headings (208 visible, 5
hidden, 0 aria-hidden, 0 in sectioning roots), 19 h1,
0 role=heading, 56 section, 62 article, 1 aside, 24
nav, 28 header, 21 footer, 0 address, 0 hgroup, 20
main, 0 search, 80 named sectioning elements, 151
foreign elements skipped, 0 custom elements.

10 known-legacy occurrences pinned exactly,
marker-scoped by exact page title, in both directions
(a vanished defect makes the pin stale and fails):

- `h1-missing: 1` on `site/research/index.html`
  (headings created by its runtime shell; static markup
  is heading-less) and `site/scanner/index.html` (the
  noindex moved stub).
- `h1-nested-in-sectioning: 1` on
  `site/domains/index.html`,
  `site/domains/crypto/index.html`, and
  `site/intelligence/index.html` (h1 scoped inside a
  hero section).
- `sectioning-label-duplicates-heading: 1` on
  `site/index.html`, `site/domains/index.html`, and
  `site/domains/crypto/index.html` (a section
  aria-label repeating its heading).
- `article-untitled: 1` on `site/gallery.html` (a
  placeholder article with text but no heading/name).
- `heading-duplicate-text: 1` on `site/updates.html`
  (one h2 text repeated verbatim across two entries).

Every other rule is clean on the measured tree. No
`site/` fix was made: pinning was preferred over
touching hand-written and compiled-legacy pages alike,
per the milestone instruction; unpinning any of these
is an owner-visible site change, not an audit change.

## Verification

```
node tools/heading-sectioning-audit.js
node --test tests/a144-heading-sectioning-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Results are recorded in the milestone report. Undo:
revert the milestone commit; it touches only
`tools/heading-sectioning-audit.js`,
`tools/release-audit.js`,
`tests/a144-heading-sectioning-audit.test.js`, the
shared clean fixtures in
`tests/a62-release-audit.test.js`,
`tests/a92-asset-audit.test.js`, and
`tests/a94-sitemap-canonical-audit.test.js`, and this
doc. No `site/` bytes, no deploy, no publication.

## Limits

Static markup only, a hand-rolled tokenizer in the
A87/A122/A124/A126/A128/A130/A138/A140/A142 shape, not
a spec-complete parser. No DOM is built and no CSS
cascade is resolved, so JS-created headings (the
research shell reads heading-less here), runtime
hidden/aria-hidden toggling, class- or
stylesheet-based hiding (including visually-hidden
heading classes, which read as visible outline
headings), shadow DOM, custom-element internals,
whether a heading text truly describes its section
beyond the generic/duplicate checks, whether heading
levels match the visual hierarchy, screen-reader
heading-list announcement, and physical-device
behaviour (owner item A8) are invisible and unproven.
`<template>` and `<noscript>` contents are audited as
markup, as in the earlier audits, although template
contents are inert until cloned. Same-model tooling is
not independent verification; integration is not
intelligence; no rating claim follows.
