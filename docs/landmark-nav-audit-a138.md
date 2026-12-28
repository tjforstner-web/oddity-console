# A138 — Landmark/navigation semantics audit in the release gate

Status: milestone branch only
(`milestone/a138-landmark-nav-audit`, from `39251db`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime, keyboard, screen-reader, and physical-device
behaviour remain owner item A8, unproven.

## What was added

- `tools/landmark-nav-audit.js` — deterministic,
  offline, pure-Node, read-only audit over every HTML
  page under `site/`. Runnable standalone
  (`node tools/landmark-nav-audit.js [--root DIR]
  [--json]`, exit 0 clean / 1 findings / 2 usage
  error). It tokenizes markup in the
  A87/A122/A124/A126/A128/A130 shape (comments and
  script/style bodies stripped, first attribute wins,
  entity-decoded values, textarea/title raw text,
  SVG/MathML foreign content skipped), builds an
  element tree with explicit-or-implicit landmark
  roles (reusing A126's implicit-role table, including
  header/footer scoping and named-section/form
  classification), ancestor-inclusive hidden /
  aria-hidden state, resolved accessible names, and
  subtree content facts, and judges the landmark map.
- `tools/release-audit.js` — wired in as the
  `landmark-nav` check with a summary line, following
  the A87/A122/A124/A126/A128/A130/A132/A134/A136
  pattern. Findings carry page + rule + counts only;
  attribute values, ids, class names, and accessible
  names are never echoed.
- `tests/a138-landmark-nav-audit.test.js` —
  real-tree pins plus seeded mutation tests (temp
  fixture trees and `auditPage`); every one of the 33
  rules is caught by name with exact counts, most as
  the sole violation on the page so no rule
  double-counts another, the known-legacy pins are
  proven exact and marker-scoped in both directions,
  clean scoped-header/named-region/breadcrumb/
  pagination/hidden-duplicate shapes stay clean, and
  a sentinel-value page proves findings never echo
  values. The real `site/` is never mutated by tests.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No
  compiled file was hand-edited; no Barrow reference
  added; public JSON still sig-001–003 only. The
  milestone register, morning review, and deploy-prep
  doc were not edited.

## Why

Coverage was checked against the existing gate first.
A87 owns accessible naming routes for native buttons
and form controls, duplicate ids, and heading order.
A100 owns tag balance and interactive nesting. A122
owns form/input semantics. A124 owns whether
attributes apply at all. A126 owns aria semantics —
unknown/redundant/abstract roles, aria value
grammars, dangling aria references (including a
landmark's `aria-labelledby`), naming-prohibited
roles, focusables inside `aria-hidden` subtrees, and
two same-role landmarks sharing one accessible name.
A130 owns tabindex/focus coherence and skip-link
target resolution, target focusability, tab-order
position, and duplication; its doc notes skip-link
absence is counted, not judged. A132 owns list
structure, including any list inside a breadcrumb.
None of them judged the landmark map itself: how many
banner/main/contentinfo landmarks a page exposes,
whether duplicated landmarks are named so they can be
told apart, whether top-level landmarks are nested
inside other landmarks or sectioning content, whether
a navigation landmark contains links, whether
breadcrumb/pagination navigation marks exactly one
current page in the right place, whether
`aria-current="page"` sits inside navigation at all,
or whether a skip link lands on the main landmark.
That is the defect class here: a landmark list that
misleads assistive-technology users while the visual
page looks correct. A138 owns exactly that surface,
33 rules, with ownership split so no defect is
double-counted against A126/A130:

- `main-missing`: visible landmarks exist but no
  visible main. Landmark absence alone is not a
  finding — the scanner moved stub legitimately
  carries no landmarks and the release fixtures build
  landmark-free shell pages, the same absence scope
  A130 chose for skip links — so the real-tree
  presence inventory (20/21 pages with
  main/banner/contentinfo/navigation) is pinned
  exactly in the tests instead, and losing a landmark
  from a real page fails the suite.
  `main-duplicate` / `banner-duplicate` /
  `contentinfo-duplicate`: each visible landmark of
  those roles beyond the first. Hidden duplicates are
  exempt (HTML allows extra mains when hidden; the
  research mobile nav pattern); aria-hidden ones are
  `landmark-aria-hidden` instead.
- `banner-not-top-level` / `contentinfo-not-top-level`:
  a visible banner/contentinfo with a landmark
  ancestor (inside its own role is the duplicate
  rule's). Native scoped header/footer are generic
  and never fire this; an explicit `role="banner"`
  inside sectioning content or another landmark does.
  `main-not-top-level`: a visible main with a landmark
  ancestor other than main, or inside
  article/aside/nav/section/header/footer.
  `nested-navigation`: navigation inside navigation.
  `landmark-inside-navigation`: a non-navigation
  landmark inside navigation — navigation contains
  links, not page regions. A nav inside the banner or
  inside main, a region inside main or another region,
  and an aside inside main are all clean.
- Naming: `navigation-unnamed` and
  `complementary-unnamed` are house rules — every
  visible nav/aside is named, so the landmark list is
  self-describing even when a second one appears.
  `region-unnamed` / `form-landmark-unnamed`: a
  visible region/form landmark whose name resolves
  empty (explicit role without a name, or a named
  section/form whose `aria-labelledby` resolves to
  empty text; the dangling reference itself is
  A126's, the resulting unnamed landmark is A138's).
  `search-unnamed-duplicate`: each unnamed search
  landmark when more than one is visible; a lone
  search landmark needs no name.
  `landmark-name-is-role-word`: the whole accessible
  name is the role word (navigation, banner, main,
  …), which assistive technology already announces.
  `landmark-name-duplicate-across-roles`: one name
  shared by landmarks of more than one role, counted
  per extra role; same-role sharing is A126's
  `landmark-label-duplicate`.
- `landmark-aria-hidden`: a landmark inside an
  `aria-hidden="true"` subtree that is not otherwise
  hidden — sighted users get the region, assistive
  technology does not (A126 owns focusables there).
  `landmark-empty`: a visible landmark with no
  descendant text and no descendant image/control/
  link; script-populated shells are pinned exactly,
  never assumed filled. `navigation-without-links`,
  `search-without-search-control` (no descendant
  `input type=search` / `role=searchbox`), and
  `form-landmark-without-controls` judge non-empty
  landmarks of those roles; empty ones are
  `landmark-empty`'s, not repeated.
- Breadcrumb/pagination navigation (detected by class
  token or accessible name): `breadcrumb-misnamed` /
  `pagination-misnamed` (named without the pattern
  word; unnamed is `navigation-unnamed`'s),
  `breadcrumb-current-missing` /
  `pagination-current-missing` (no descendant
  `aria-current="page"`), `breadcrumb-current-multiple`
  / `pagination-current-multiple` (each beyond the
  first), and `breadcrumb-current-not-last` (the
  single current item is followed by another link).
  `aria-current-duplicate-in-navigation`: each
  `aria-current="page"` beyond the first inside one
  ordinary nav; currents in different navs (a primary
  nav and a breadcrumb) are legitimate and clean.
  `aria-current-page-outside-navigation`: a
  current-page marker with no navigation landmark
  ancestor (house rule; value grammar is A126's).
- `skip-target-not-main`: a skip link whose fragment
  target exists but is not the main landmark. A130
  owns target existence, focusability, position, and
  duplication; landing on main is A138's, and a
  missing target is A130's only.
  `landmark-role-on-interactive`: an explicit landmark
  role on a natively interactive element.
  `landmark-order`: the first visible banner after
  the first visible main, or the first visible
  contentinfo before it — document order is the
  landmark reading order.

Custom elements are counted, not judged, as in
A124/A126. SVG/MathML foreign content is skipped, as
in the earlier audits; A136 owns the inline SVG
surface.

## Measured real tree (39251db): 10 pinned, else clean

- 21 pages, 3199 elements, 135 visible landmarks
  (banner 20, contentinfo 20, main 20, navigation 23,
  complementary 1, region 51, search 0, form 0),
  75 named / 60 unnamed (exactly the unnamed
  banner/contentinfo/main trio on 20 pages), 5 hidden
  landmarks, 0 aria-hidden landmarks, 0 explicit
  landmark roles, 28 headers (8 scoped), 21 footers
  (1 scoped), 24 nav elements (the hidden research
  mobile nav is the 24th), 1 aside, 20 main elements,
  56 sections (55 named; 51 visible regions, the rest
  hidden), 2 forms (0 named, so no form landmark),
  2 breadcrumb navs, 0 pagination navs, 16
  `aria-current="page"`, 12 skip links, 20/21 pages
  with main/banner/contentinfo/navigation, 151
  foreign elements skipped, 0 custom elements. The
  visible-landmark total matches A126's landmark
  count (135) exactly.
- Exactly 10 defects, all pinned as known-legacy in
  the tool, marker-scoped so synthetic shell pages at
  the same paths do not trip a stale-pin finding and
  a markerless page is judged unpinned. Pin
  shrinkage, growth, or any new class is a finding,
  never re-pinned to pass:
  - The seven compiled legacy directory pages
    (annexation, disclosure, faq, gallery, log,
    projects, story `index.html`) each carry a skip
    link landing on a `<div id="content">`, not a main
    landmark (`skip-target-not-main` 1 each; the same
    target is A130's pinned non-focusable case).
    Compiled React SSR output with no source in this
    repo, never hand-edited; fixing it — a
    `<main id="content">` as the five hand-written
    skip pages already have — is an owner cleanup at
    the source/rebuild, marker-scoped to the compiled
    skip anchor's `focus:not-sr-only` utility class,
    as in A130.
  - `site/research/index.html` carries three empty
    visible landmarks in static markup
    (`landmark-empty` 3): the main landmark and two
    navigation landmarks (desktop primary nav,
    sections tabbar), all populated by the research
    scripts at runtime. The hidden mobile nav is
    exempt as hidden. Marker-scoped to the tabbar
    class. Runtime population itself is unproven by
    this audit; owner cleanup, no `site/` bytes
    changed.
- The scanner moved stub carries no landmarks at all;
  absence is inventory-pinned in the tests, not a
  finding. Everything else is clean: exactly one
  banner/main/contentinfo on every landmark-bearing
  page, every navigation and the one complementary
  landmark named, no region/form/search naming
  defect, no role-word or cross-role duplicate name,
  no nested navigation or landmark inside navigation,
  both breadcrumb navs named with exactly one current
  page in last position, no duplicate or stray
  `aria-current="page"`, and banner/main/contentinfo
  in document order on every page.

## Limits

Static markup only, a hand-rolled tokenizer in the
A87/A122/A124/A126/A128/A130 shape, not a
spec-complete parser. No DOM is built and no CSS
cascade is resolved, so JS-created or JS-populated
landmarks (including the pinned research shells
filling at runtime), runtime hidden/aria-hidden
toggling, class- or stylesheet-based hiding
(including responsive utility classes), shadow DOM,
custom-element internals, whether an `aria-current`
link actually points at the page it sits on, name
meaning beyond the role-word and pattern-word checks,
screen-reader landmark announcement, and
physical-device behaviour (owner item A8) are
invisible and unproven. Landmark absence alone is
inventory-pinned in the tests, not a finding, so a
landmark-free shell page passes this check by design.
The always-named navigation/complementary,
pattern-word breadcrumb/pagination name,
current-page-inside-navigation, and skip-target-is-
main rules are house rules stricter than the ARIA
minimum, named as such in the tool header.
`<template>` and `<noscript>` contents are audited as
markup, as in the earlier audits, although template
contents are inert until cloned. Same-model tooling
is not independent verification; integration is not
intelligence; no rating claim follows.

## Verification

```
node tools/landmark-nav-audit.js
node --test tests/a138-landmark-nav-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/landmark-nav-audit.js`,
`tools/release-audit.js`,
`tests/a138-landmark-nav-audit.test.js`, and this
doc. No `site/` bytes, no deploy, no publication.
