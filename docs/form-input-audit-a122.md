# A122 — Form/input semantics audit in the release gate

Status: milestone branch only
(`avx/a122-form-input`, from `4e6a5ab`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime validity, submission, autofill, and
physical-device behaviour remain owner item A8,
unproven.

## What was added

- `tools/form-input-audit.js` — deterministic, offline,
  pure-Node, read-only audit over every HTML page under
  `site/`. Runnable standalone
  (`node tools/form-input-audit.js [--root DIR]
  [--json]`, exit 0 clean / 1 findings / 2 usage
  error). It tokenizes markup in the A87/A100 shape
  (comments and script/style bodies stripped, first
  attribute wins, entity-decoded values, SVG/MathML
  foreign content skipped, a nested `<form>` treated as
  parser-ignored so its controls belong to the outer
  form) and judges control semantics only.
- `tools/release-audit.js` — wired in as the
  `form-input` check with a summary line, following the
  A87/A100/A118/A120 pattern. Findings carry page +
  rule + counts only; attribute values, ids, and names
  are never echoed.
- `tests/a122-form-input-audit.test.js` — real-tree
  pins plus seeded mutation tests (temp fixture trees);
  every one of the 30 rules is caught by name with
  exact counts, a comprehensive clean form stays
  clean, and a sentinel-value page proves findings
  never echo values. The real `site/` is never mutated
  by tests.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No
  compiled file was hand-edited; no Barrow reference
  added; public JSON still sig-001–003 only. The
  register and morning review were not edited.

## Why

A87 owns accessible naming (labelled controls, named
buttons) and duplicate ids; A100 owns nested forms,
form method values, `_blank` form targets, and
interactive nesting; A86 owns dangerous href/src
schemes; the gate bans inline `on*` handlers; A49
bans `<form action>` and CSP sets
`form-action 'none'`. None of them judged the
semantics of the controls themselves, and HTML's
failure mode there is silent fallback: an unknown
input type quietly becomes `text`, a `<button>` with
no type quietly becomes `submit`, a dangling
`label[for]` / `form=` / `list=` quietly associates
with nothing, `min > max`, a bad `step`, or an
uncompilable `pattern` quietly disables the declared
constraint, `required` + `disabled` quietly bars
validation, and `required="false"` quietly stays
true. Any of those would have shipped green. A122
owns exactly that surface:

- Types and submitters: known input types, explicit
  button type, `enctype` / `formenctype` /
  `formmethod` / target values, and `formaction`
  overrides banned for the same reason A49 bans form
  action.
- Associations: `label[for]` (including
  for-vs-wrapped mismatch and multi-control wrapping),
  `form=`, `list=`, and `output[for]` must resolve to
  the right kind of element; control ids must be
  referenceable (non-empty, no whitespace).
- Grouping: duplicate control names within one form
  owner (radio/checkbox groups excepted), multiple
  checked radios, select/option/optgroup structure,
  multiple selected options, duplicate option values.
  A name is never required and ownerless controls are
  out of scope: the shipped forms are JS-handled under
  `form-action 'none'` and most controls are JS-read
  panels.
- Constraints: numeric (`number`/`range`/`date`/
  `month`/`week`/`time`/`datetime-local`) min/max/
  step/value coherence including step-grid alignment,
  `minlength`/`maxlength` coherence against the
  default value, `rows`/`cols`/`size`/`wrap`,
  color/file default value format, `pattern`
  compilation under the `v` flag,
  `autocomplete` token grammar over the controlled
  autofill vocabulary, `inputmode`/`enterkeyhint`/
  `autocapitalize`/`spellcheck` vocabularies, file
  `accept`/`capture` grammar, required-but-barred
  controls, autofocus, fieldset/legend shape, and
  boolean-attribute values.

Observed classification, not changed here:
`autocomplete="off"` also appears on five `<button>`
elements and one `<pre>` on the intelligence page,
where browsers ignore it. General attribute
applicability (an attribute ignored on that element)
is a distinct HTML-validity surface and is out of
scope for A122; A122 judges the autocomplete token
value on `form`/`input`/`select`/`textarea` only. No
site bytes were changed to chase the ignored
attributes — a future applicability audit or an
owner-approved cleanup (with its CACHE_VERSION bump)
can take it deliberately.

## Measured real tree (4e6a5ab): clean

- 21 pages, 2 forms, 65 inputs (8 effective types:
  text, search, checkbox, file, number, range, url,
  datetime-local; 11 numeric, 5 file), 12 selects
  (50 options, 0 optgroups, 8 selected), 17 textareas,
  97 buttons, 91 labels, 0 fieldsets, 0 datalists,
  0 outputs.
- 94 controls (input/select/textarea), 20 form-owned;
  3 required, 2 disabled (both buttons), 1 readonly,
  0 checked, 18 autocomplete attributes on
  form/input/select/textarea (all `off`), 0 pattern
  attributes.
- Every button already carries an explicit type,
  including the seven compiled legacy pages
  (buttons only, all `type="button"`), so the
  known-legacy pin set is empty: any form/input defect
  appearing on a compiled page later is a new-class
  finding, never hand-edited around.

## Limits

Static markup only, a hand-rolled tokenizer, not a
spec-complete parser. No DOM is built, so JS-created
or JS-repaired controls, runtime value/validity
state, actual submission or autofill behaviour, and
physical-device behaviour (owner item A8) are
invisible and unproven. `<template>` contents are
audited as markup, as in A87/A100, although they are
inert until cloned. General attribute applicability
and `aria-*` semantics beyond A87's naming routes are
out of scope; date-family step alignment is not
judged; `minlength`/`maxlength`/`rows`/`cols`/`size`
require digits-only integers, a stricter local
convention than browser parsing (the A87
decorative-marker shape). Same-model tooling is not
independent verification; integration is not
intelligence; no rating claim follows.

## Verification

```
node tools/form-input-audit.js
node --test tests/a122-form-input-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/form-input-audit.js`, `tools/release-audit.js`,
`tests/a122-form-input-audit.test.js`, and this doc.
No `site/` bytes, no deploy, no publication.
