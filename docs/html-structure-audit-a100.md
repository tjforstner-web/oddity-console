# A100 — HTML structure audit

Status: IMPLEMENTED-UNVERIFIED on branch
`milestone/a100-html-structure`, NOT deployed/published/pushed.
Rating 3.8/5 frozen; Gate A CONDITIONAL FAIL, Gate B
FAIL/BLOCKED unchanged. Frozen grader untouched. Same-model work
is not independent verification; integration is not intelligence.

## What was added

`tools/html-structure-audit.js` (standalone, A87 shape) wired
into `tools/release-audit.js` as the fail-closed
**`html-structure`** check over every `site/` HTML page.
Findings carry page + rule + counts only — attribute values and
page content are never echoed (a value could carry a secret).

Existing coverage was checked first and is not repeated:
duplicate ids and `html lang` are A87
(`tools/static-a11y-audit.js`); title/viewport are A87+A96;
dangerous href/src schemes and `_blank` anchor `rel` are A86;
JSON-LD closure is A98. A49 (`tests/a49-security.test.js`)
remains stricter in two places and stays the authority there:
it bans `<iframe>` outright and bans any form `action`, so this
audit adds only the gate floor beneath those bans (iframe
title; form method/target sanity).

Rules (count = defects of that class on the page):

- **doctype** — exactly one `<!DOCTYPE html>`, before any
  content (comments/whitespace aside), no legacy PUBLIC/SYSTEM
  identifiers (quirks-mode triggers).
- **duplicate-attribute** — an attribute name repeats on one tag
  (occurrences beyond the first; case-insensitive, including
  SVG camelCase adjustment, so `viewBox`/`viewbox` collide).
  Browsers keep the first value and drop the rest, so a repeat
  can hide the intended value from every first-wins check.
- **unclosed-tag / mismatched-close / stray-close** — tag
  balance with optional end tags honoured: `html, head, body,
  p, li, dt, dd, rp, rt, optgroup, option, thead, tbody, tfoot,
  tr, td, th, colgroup, caption` may be left open where the
  standard allows implied closure, and implied-close start tags
  (a block closing `<p>`, `<li>` closing `<li>`, a cell closing
  a cell, `<body>` closing `<head>`, a heading closing a
  heading, a new `<a>`/`<button>` closing an open one) pop them
  silently. A non-optional element forced shut by an ancestor
  end tag or an implied close counts as mismatched
  (`<div><span></div>` = 1); an end tag with nothing open —
  including void end tags (`</br>`) and `</p>` with no `<p>` —
  counts as stray; non-optional elements still open at EOF
  count as unclosed.
- **self-closing-non-void** — `<div/>` syntax on a non-void HTML
  element (browsers ignore the slash; the element stays open
  and is tracked as open, so a later forced close also counts
  as mismatched). Honoured in SVG/MathML foreign content.
- **nested-interactive** — interactive content inside `<a>` or
  `<button>`, which must not have interactive descendants: `a`,
  `button`, `input` (except `type=hidden`), `select`,
  `textarea`, `details`, `summary`, `label`, `iframe`, `embed`,
  `img[usemap]`, `audio`/`video[controls]`. Judged on source
  nesting, before the parser's implied close of an open
  `<a>`/`<button>`. One per offending descendant.
- **nested-form** — a `<form>` start tag while a form is open
  (parsers ignore the inner form; its controls belong to the
  outer form).
- **form-method-invalid** — a `method` value outside
  `get`/`post`/`dialog`. An absent method (or action) is not a
  finding: the shipped forms are JS-handled under CSP
  `form-action 'none'` and A49 bans form action outright, so
  requiring action/method would fail the correct tree.
- **form-blank-target** — `target=_blank` on a form whose `rel`
  lacks `noopener` or `noreferrer` (the A86 anchor rule, which
  explicitly left form targets out of scope).
- **iframe-title** — an `<iframe>` with no non-empty `title`.
- **root-structure** — a second `<head>` or `<body>` start tag
  (`<html>` count is A87's, not repeated).
- **malformed-markup** — bogus declarations (`<?...>`,
  `<!foo>`, CDATA in HTML content), end tags carrying
  attributes, attributes not separated by whitespace.
- **unterminated-markup** — a comment or tag running to EOF
  without its closing delimiter.

The release-audit CLI summary and JSON gain: elements, forms,
iframes, interactive elements, known-legacy pinned occurrences.

## Real-tree findings (base e1c5bd8)

**PASS, zero findings. No hand-written or compiled-legacy
defect was found, so no `site/` bytes changed** — the A90
service-worker precache-hash pin is unaffected and no
`CACHE_VERSION` bump is required. The known-legacy pin set is
empty; any defect appearing on a compiled page later is a
new-class finding, never hand-edited around:

| Measure | Count |
|---|---|
| HTML pages | 21 (14 hand-written, 7 compiled legacy) |
| Elements (start tags) | 3350 |
| Forms | 2 (`index.html` scanner form, `intelligence/index.html` signal form; both JS-handled, no action/method) |
| Iframes | 0 |
| Interactive elements | 685 |
| Compiled legacy violations | 0 across all 7 pages |
| Defects found / fixed | 0 / 0 |

## Mutation tests

`tests/a100-html-structure-audit.test.js` (11 tests, temp
fixtures only): real-tree exact counts + empty pin set +
compiled-legacy zero violations asserted; clean fixture exact
counts and valid form/iframe shapes passing; passing shapes
(optional closes across list/paragraph/definition-list/table/
select, SVG self-closing, raw-text/RCDATA/comment content not
markup, hidden input in button); duplicate attributes
(case-insensitive, SVG `viewBox`/`viewbox`, triple occurrence,
marker value withheld); mismatched (including non-optional
element above an implied close), stray (including `</br>` and
orphan `</p>`), unclosed at EOF, self-closing non-void plus its
forced close; nested interactive (`a` in `a`, `button` in `a`,
`a` in `button`, `input` in `button`, `button` in `button`);
nested form, invalid/empty method (marker withheld), `_blank`
form target with no/partial `rel`; iframe missing/empty title;
doctype missing/legacy-PUBLIC/second; malformed (processing
instruction, end-tag attributes, unseparated attributes),
unterminated comment/tag, second `<body>`; combined
counts-only finding shape with marker values withheld; CLI
summary lines (release gate + standalone) and JSON counts.

## Limits

- Static markup only, and a hand-rolled tokenizer, not a
  spec-complete HTML parser: no adoption-agency reconstruction
  beyond closing an open `<a>`/`<button>` when a new one
  starts, no table foster parenting, no
  active-formatting-element reconstruction, template contents
  checked only for balanced tags, foreign-content integration
  points limited to `foreignObject`/`desc`/`title` (SVG) and
  `annotation-xml` (MathML).
- `<noscript>` content is audited as markup (it is the no-JS
  fallback other agents read), although a scripting-enabled
  browser treats it as raw text; a defect only a no-JS reader
  would hit is still flagged, fail-closed.
- DOM built, moved, or repaired by JS is invisible; nothing was
  rendered and no browser ran. Content-model rules beyond the
  classes above (e.g. `<div>` inside `<ul>`, phrasing-content
  violations) are out of scope.
- A pin for a page absent from the tree does not trip the gate
  (synthetic fixtures); the real-tree test pins the exact
  counts, which is what keeps that tolerance honest. The
  stale-pin branch is unexercised while the pin set is empty.
- Undo: delete the worktree/branch; nothing deployed.
