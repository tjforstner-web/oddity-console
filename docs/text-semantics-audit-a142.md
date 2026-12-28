# A142 — Inline text-semantics audit in the release gate

Status: milestone branch only
(`milestone/a142-text-semantics`, from `ceee14e`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Runtime, keyboard, screen-reader, and physical-device
behaviour remain owner item A8, unproven.

## What was added

- `tools/text-semantics-audit.js` — deterministic,
  offline, pure-Node, read-only audit over every HTML
  page under `site/`. Runnable standalone
  (`node tools/text-semantics-audit.js [--root DIR]
  [--json]`, exit 0 clean / 1 findings / 2 usage
  error). It tokenizes markup in the
  A87/A122/A124/A126/A128/A130/A138/A140 shape
  (comments and script/style bodies stripped, first
  attribute wins, entity-decoded values, textarea/title
  raw text, SVG/MathML foreign content skipped), builds
  an element tree with ordered descendant text and
  ancestor-inclusive hidden / aria-hidden / lang state,
  and judges inline semantics.
- `tools/release-audit.js` — wired in as the
  `text-semantics` check with a summary line, following
  the A87/A122/A124/A126/A128/A130/A132/A134/A136/
  A138/A140 pattern. Findings carry page + rule + counts
  only; text, datetime/cite/lang values, titles, and
  attribute values are never echoed.
- `tests/a142-text-semantics-audit.test.js` — real-tree
  pins plus seeded mutation tests (temp fixture trees
  and `auditPage`); every one of the 32 rules is caught
  by name with exact counts as the sole violation on the
  page so no rule double-counts another, clean
  datetime/abbr/address/quote/data/meter/progress/
  output/dfn/inline/lang shapes stay clean, hidden and
  aria-hidden emptiness stays exempt, and a
  sentinel-value page proves findings never echo values.
  The real `site/` is never mutated by tests.
- No shared-fixture maintenance was needed: the A62/A96
  clean fixtures already satisfy the new gate, so no
  assertion was changed or weakened.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No compiled
  file was hand-edited; no Barrow reference added;
  public JSON still sig-001–003 only. The milestone
  register, morning review, and deploy-prep doc were not
  edited.

## Why

Coverage was checked against the existing gate first.
A87 owns `<html lang>` presence, title, heading order,
img alt, and native control naming. A100 owns tag
balance and interactive nesting. A122 owns form-control
semantics including `output[for]` resolution and
labelable-element naming (meter/output included), so
A142 adds no naming or `output[for]` rule. A124 owns
attribute applicability — which elements may carry
datetime/cite/value/min/max/low/high/optimum at all —
so A142 judges only values where the attribute belongs.
A126 owns aria grammars and roles, A130 focus coherence,
A132 list semantics, A138 landmarks, A140 what a link is
called. None of them judged inline text semantics:
whether a `<time datetime>` parses and agrees with its
text, whether an `<abbr>` carries its expansion, whether
`<address>` holds only contact information, whether a
blockquote/q cite is a URL, whether `<data>` carries its
machine value, whether meter/progress numbers cohere,
whether a term is defined twice, whether
mark/sub/sup/kbd/samp/var/code and the emphasis family
are empty or redundantly nested, whether `<u>`
masquerades as a link, whether `<cite>` holds a raw URL,
or whether an inline lang change is a valid,
non-redundant language tag. That is the defect class
here: markup that announces the wrong thing, or nothing,
to assistive technology and machine readers while the
visual page looks correct. A142 owns exactly that
surface, 32 rules, split so no defect is double-counted:

- Time: `time-datetime-invalid` (datetime on
  time/ins/del that is not a valid HTML date/time string
  — month, date, yearless date, time, local/global
  datetime, week, duration — with real calendar ranges
  including leap years), `time-text-not-datetime` (a
  `<time>` with no datetime whose text is not itself a
  date/time string; free prose needs the attribute),
  `time-datetime-text-mismatch` (valid datetime whose
  date disagrees with an ISO date in the text, or whose
  year disagrees with a bare-year text), `time-empty`.
- Abbreviation: `abbr-title-missing` (house rule; the
  expansion is spec-optional), `abbr-title-redundant`,
  `abbr-empty`.
- Address: `address-empty`,
  `address-forbidden-descendant` (heading/sectioning
  content, header, footer, or nested address, per the
  content model).
- Quotation: `cite-url-invalid` (cite on
  blockquote/q/ins/del that is empty,
  whitespace-carrying, or a javascript:/data:/vbscript:
  scheme; absence of cite is legitimate),
  `blockquote-empty`, `q-empty`, `q-manual-quote-marks`
  (house rule: quote marks the browser also supplies).
- Machine values: `data-value-missing` (spec-required),
  `data-empty`, `data-value-text-mismatch` (both plain
  numbers, disagreeing); `meter-value-invalid`
  (non-numeric value/min/max/low/high/optimum, per
  attribute) and `meter-range-incoherent` (numbers that
  do not cohere under the spec defaults min 0, max 1,
  value 0, low = min, high = max, optimum = midpoint);
  `progress-value-invalid` (non-numeric value/max or
  non-positive max) and `progress-range-incoherent`
  (value outside [0, max]; an absent value is the
  legitimate indeterminate shape); `output-empty`
  (house rule; naming and `output[for]` stay A122's).
- Definitions: `dfn-empty`, `dfn-nested`,
  `dfn-duplicate-definition` (per term — dfn title when
  present, else text — the extra definitions).
- Inline family: `inline-semantic-empty` (empty
  mark/sub/sup/kbd/samp/var/code/em/strong/b/i/u/s/
  small/cite/ins/del outside hidden and aria-hidden
  subtrees, where an empty `<i>` is the legitimate
  decorative-icon shape), `emphasis-redundant-nesting`
  (house rule: em/strong/b/i whose same-tag parent's
  whole text is its own; partial nesting is legitimate),
  `underline-link-confusion` (house rule: `<u>` inside a
  link or a link inside `<u>`), `cite-text-is-url`
  (house rule: cite names a work's title, not its
  address).
- Language: `lang-invalid` (non-empty lang on a
  non-`<html>` element that is not a well-formed BCP 47
  tag under a simplified grammar; empty lang means
  unknown and is exempt, `<html lang>` presence is
  A87's), `lang-redundant` (house rule: identical to the
  nearest ancestor lang), `lang-xml-mismatch`,
  `bdo-dir-invalid` (dir missing or neither ltr nor
  rtl).

Grammar and coherence rules judge hidden elements too —
a machine-readable datetime is wrong even in a closed
drawer — while the emptiness family exempts hidden and
aria-hidden subtrees. Custom elements are counted, not
judged, as in A124/A126/A138/A140. SVG/MathML foreign
content is skipped; A136 owns the inline SVG surface.
`<ruby>`/`<rt>`/`<rp>`, `<pre>`, and `<wbr>`/`<bdi>`
beyond inventory counts are not judged: no defensible
static rule beyond the content models A100 owns.

## Measured real tree (ceee14e): clean, zero pinned

- 21 pages, 3199 elements, 82 em/strong (80 strong, 2
  em), 20 b/i/u/s/small (19 small, 1 aria-hidden empty
  icon `<i>`), 13 code, 1 blockquote (no cite, which is
  legitimate), 1 q (no cite, no manual quote marks), 8
  wbr, 0 time, 0 ins/del, 0 abbr, 0 address, 0 cite
  attributes, 0 data, 0 meter, 0 progress, 0 output, 0
  dfn, 0 mark/sub/sup, 0 cite elements, 0 bdi/bdo, 0
  inline lang, lang on `<html>` on all 21 pages, 2
  hidden inline emptiness-exempt, 151 foreign elements
  skipped, 0 custom elements. The element and foreign
  counts match A140 exactly.
- No defects, so `KNOWN_LEGACY` is empty and every
  future defect is a finding; nothing was pinned to
  pass. The pin machinery is kept in the A140 shape so a
  future deliberate pin binds marker-scoped and exact in
  both directions. Zero `site/` bytes changed.

## Limits

Static markup only, a hand-rolled tokenizer in the
A87/A122/A124/A126/A128/A130/A138/A140 shape, not a
spec-complete parser. No DOM is built and no CSS cascade
is resolved, so JS-created or JS-filled inline elements
(a script-filled output reads empty here), runtime
hidden/aria-hidden toggling, class- or stylesheet-based
hiding, shadow DOM, custom-element internals, whether an
abbr expansion is correct, whether a datetime is the
right day beyond text agreement, whether emphasis is
deserved, language detection against the actual text (a
lang tag is checked for shape and redundancy, never
against the words), screen-reader announcement of
time/abbr/meter/progress, and physical-device behaviour
(owner item A8) are invisible and unproven. The BCP 47
check is a simplified grammar, not the IANA registry: a
well-formed but unregistered tag passes, and
grandfathered tags beyond x-/i- private shapes may fail.
`<template>` and `<noscript>` contents are audited as
markup, as in the earlier audits, although template
contents are inert until cloned. Same-model tooling is
not independent verification; integration is not
intelligence; no rating claim follows.

## Verification

```
node tools/text-semantics-audit.js
node --test tests/a142-text-semantics-audit.test.js
node tools/release-audit.js
node --test tests/*.test.js
```

Undo: revert the milestone commit; it touches only
`tools/text-semantics-audit.js`, `tools/release-audit.js`,
`tests/a142-text-semantics-audit.test.js`, and this doc.
No `site/` bytes, no deploy, no publication.
