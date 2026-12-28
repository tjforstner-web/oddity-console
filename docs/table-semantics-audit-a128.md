# A128 — Table semantics audit in the release gate

Status: milestone branch only
(`milestone/a128-table-audit`, from `206f766`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime, screen-reader, and physical-device behaviour
remain owner item A8, unproven.

## What was added

- `tools/table-semantics-audit.js` — deterministic,
  offline, pure-Node, read-only audit over every HTML
  page under `site/`. Runnable standalone
  (`node tools/table-semantics-audit.js [--root DIR]
  [--json]`, exit 0 clean / 1 findings / 2 usage
  error). It tokenizes markup in the
  A87/A100/A122/A124/A126 shape (comments and
  script/style bodies stripped, first attribute wins,
  entity-decoded values, textarea/title raw text,
  SVG/MathML foreign content skipped), honours implied
  end tags for table elements (a cell start closes an
  open cell, a row start closes cell and row, a section
  start closes cell, row, and section), builds an
  element tree, and judges native `<table>` semantics,
  including grid placement with colspan/rowspan
  occupancy in document order. Nested tables are
  separate scopes throughout.
- `tools/release-audit.js` — wired in as the
  `table-semantics` check with a summary line,
  following the A87/A100/A118/A120/A122/A124/A126
  pattern. Findings carry page + rule + counts only;
  attribute values, ids, captions, and cell content are
  never echoed.
- `tests/a128-table-semantics-audit.test.js` —
  real-tree pins plus seeded mutation tests (temp
  fixture trees and `auditPage`); every one of the 25
  rules is caught by name with exact counts, most as
  the sole violation on the page so no rule
  double-counts another, the known-legacy pin is proven
  exact and marker-scoped in both directions, clean
  data/layout/nested/spanned tables stay clean, and a
  sentinel-value page proves findings never echo
  values. The real `site/` is never mutated by tests.
- `tests/a100-html-structure-audit.test.js` — its
  optional-close fixture table was unnamed, unscoped,
  and ragged, which the new check correctly flags; the
  fixture now carries a caption, scoped header cells,
  and a second column, preserving the optional-close
  shape under test and the unchanged
  `findings == []` assertion. No assertion was weakened.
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
judged whether a data table is named or its header
cells associate. A100 owns tag balance and
optional-end-tag structure; a `<td>` outside a `<tr>`
or a `<thead>` after a `<tbody>` is balanced markup it
does not judge. A122 owns form/input semantics. A124
owns whether table attributes apply at all
(`colspan`/`rowspan`/`headers` only on `td`/`th`,
`scope` only on `th`, `span` only on `col`/`colgroup`)
and counted their values without judging them. A126
owns aria semantics (`aria-sort`/`aria-rowcount` value
grammars and role applicability, explicit
`role="table"`/`grid` required children) without
judging native table structure or whether aria grid
values agree with the native grid. None of them judged
the table content model or header association, where
browsers and assistive technology fail by silent
repair: foster parenting moves stray table children out
of the table, a dangling `headers` reference associates
a cell with nothing, an unscoped or empty header cell
announces as data, and a layout table carrying header
markup (or a data table stripped of it) reads as the
opposite of what it is. A128 owns exactly that surface,
for native `<table>` markup, 25 rules:

- `table-unnamed`: a data table (effective role not
  `presentation`/`none`) with no accessible name from a
  non-empty direct-child `<caption>`, a non-empty
  `aria-label`, or `aria-labelledby` resolving to
  existing ids with non-empty text. A `title` attribute
  is not a name here.
- `caption-invalid`: a caption whose parent is not a
  table, a caption that is not the first element child
  of its table, an empty caption, or each caption
  beyond the first in one table.
- `cell-parent-invalid` / `row-parent-invalid` /
  `section-parent-invalid`: `td`/`th` outside `tr`;
  `tr` outside table/thead/tbody/tfoot;
  thead/tbody/tfoot/colgroup outside `table`, or `col`
  outside `colgroup`. `table-child-invalid`: a direct
  element child of table/thead/tbody/tfoot/tr/colgroup
  outside that element's content model (script/template
  allowed in each), not double-counting the elements
  the parent rules already judge — browsers
  foster-parent the rest out of the table. A custom
  element in table position is judged here whatever it
  is, although custom-element attributes are counted,
  not judged, as in A124/A126.
- `section-order` / `section-count` / `section-empty` /
  `colgroup-invalid`: table sections out of
  content-model order (colgroup, thead, tbody/tr,
  tfoot; caption placement is `caption-invalid`), each
  thead/tfoot beyond the first, a thead/tbody/tfoot
  with no row, and a colgroup with neither `col`
  children nor `span`, or with both.
- `table-no-rows` / `row-no-cells` /
  `table-no-headers`: a table with no row in its own
  scope, a row with no cells, a data table with data
  cells but no `th` in its own scope.
- `header-scope-missing` / `header-scope-invalid`: a
  `th` in a data table with no `scope` — a house rule,
  scope is explicit and never left to position
  inference, the A122 explicit-button-type shape — or a
  scope value outside row/col/rowgroup/colgroup
  (trimmed, ASCII case-insensitive).
  `header-cell-empty`: a `th` with no text, image alt,
  or `aria-label` (the empty corner cell is not exempt;
  label it or make it a `td`). `header-abbr-empty`: an
  empty `abbr` attribute.
- `span-invalid`: `colspan`/`rowspan` on `td`/`th` or
  `span` on `col`/`colgroup` that is not a positive
  integer within the HTML clamping limits
  (colspan/span ≤ 1000, rowspan ≤ 65534). House rule:
  `rowspan="0"` (span to section end in HTML) is not
  accepted; write the explicit count.
- `headers-reference-invalid`: a `headers` attribute
  that is empty, repeats a token, or carries a token
  that does not resolve to a `th` in the same table
  scope — dangling, a non-`th` target, a `th` in
  another table, or the cell itself — counted per bad
  token occurrence. `duplicate-id-in-table`: an id
  repeated within one table scope (nearest ancestor
  table, the table itself included), counted per excess
  occurrence; A87 owns duplicate ids page-wide, this is
  the table-scoped subset that makes `headers`
  resolution ambiguous.
- `layout-role-incoherent`: a layout table
  (`role="presentation"`/`"none"` as first recognized
  role token) carrying data-table semantics — a
  caption, a `th`, scope/headers attributes, or an
  aria name — counted once per table; or
  `role="presentation"`/`"none"` on
  thead/tbody/tfoot/tr/td/th/caption/colgroup inside a
  data table, counted per element.
- `row-width-inconsistent`: a non-empty row whose
  effective grid width (cells placed with
  colspan/rowspan occupancy) is not the table's grid
  width — a ragged row. `cell-header-unassociated`: a
  `td` in a data table with header cells that no header
  covers — no valid `headers` reference, no `th` above
  it in an overlapping column with scope col/colgroup
  (or in the thead without a row scope), and no `th` to
  its left in its row with scope row/rowgroup (or as
  the row's first cell without a column scope). Exempt
  when the table has no `th` at all
  (`table-no-headers` is the root cause there).
- `aria-grid-mismatch`: an aria grid value that
  disagrees with the native grid — table
  `aria-rowcount`/`aria-colcount` against the actual
  row count / grid width (`-1`, unknown total, exempt),
  row or cell `aria-rowindex` against its row position,
  cell `aria-colindex` against its placed column, cell
  `aria-colspan`/`aria-rowspan` against the native span
  (default 1). A126 owns these attributes' grammars and
  applicability; values that do not parse as integers
  are A126's finding, skipped here.
  `sort-state-incoherent`: more than one `th` in one
  table carrying `aria-sort` other than `"none"`,
  counted as excess — a table has one sorted column.

Not judged, by design: attributes on custom elements,
counted only; SVG/MathML foreign content, skipped as
in the earlier audits, so a table inside inline SVG is
out of scope. Explicit `role="table"`/`"grid"` on
non-table elements is A126's surface. Obsolete table
attributes (`summary`, `cellpadding`, `align`, …) are
already unknown-attribute findings in A124 and are not
repeated.

## Measured real tree (206f766): 8 pinned, else clean

- 21 pages, 3199 elements, 2 tables (both data, 0
  layout), 1 caption, 4 sections, 13 rows, 55 cells (18
  header), 0 colgroups, 0 cols, 0 `headers` references,
  11 scope attributes, 0 span attributes, 151 foreign
  (SVG/MathML) elements skipped, 0 custom elements.
- Exactly 8 defects, all on one hand-written page,
  pinned as known-legacy in the tool, marker-scoped to
  the table's `t-table` class so synthetic shell pages
  at the same path do not trip a stale-pin finding and
  a markerless page is judged unpinned. Pin shrinkage,
  growth, or any new class is a finding, never re-pinned
  to pass:
  - `site/disclosure.html`: its transaction table has
    no caption and no aria name (`table-unnamed` 1) and
    its seven thead header cells carry no scope
    (`header-scope-missing` 7). Fixing it — a caption
    and `scope="col"` on the seven header cells — is an
    owner cleanup with its CACHE_VERSION bump and the
    A124 attribute-count pins updated together; not
    changed here, so zero `site/` bytes changed.
- The domains table (`site/domains/index.html`) is
  clean: caption present, every `th` scoped, row and
  column headers associate every data cell.
- Everything else is clean: no misplaced caption,
  cell, row, or section, no section order/count/
  emptiness defect, no empty header cell, no invalid
  span, no dangling `headers` reference, no duplicate
  id in table scope, no layout-role incoherence, no
  ragged row, no unassociated data cell, no aria grid
  mismatch, and no second sorted column.

## Limits

Static markup only, a hand-rolled tokenizer, not a
spec-complete parser. No DOM is built, so JS-created or
JS-repaired tables, shadow DOM, custom-element
internals, screen-reader announcement, and
physical-device behaviour (owner item A8) are invisible
and unproven. Implied end tags for table elements are
honoured, but there is no foster-parenting or
adoption-agency reconstruction: stray content is judged
where it is written, not where a browser would move it.
`<template>` and `<noscript>` contents are audited as
markup, as in the earlier audits, although template
contents are inert until cloned; a fragment root
directly inside `<template>` (a `<tr>` or `<td>`
awaiting clone into a table) is exempt from the parent
rules, since a fragment has no parent context. Header
association is the scope/headers model only; whether
the associated header text is meaningful is not judged.
The explicit-scope, named-table, and positive-span
rules are house rules stricter than the HTML minimum,
named as such in the tool header. Same-model tooling is
not independent verification; integration is not
intelligence; no rating claim follows.

## Verification

```
node tools/table-semantics-audit.js
node --test tests/a128-table-semantics-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/table-semantics-audit.js`,
`tools/release-audit.js`,
`tests/a128-table-semantics-audit.test.js`, the A100
fixture line in
`tests/a100-html-structure-audit.test.js`, and this
doc. No `site/` bytes, no deploy, no publication.
