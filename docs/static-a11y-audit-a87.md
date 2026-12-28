# A87 — Static accessibility audit in the release gate

`tools/static-a11y-audit.js` adds a fail-closed static accessibility
pass over every `site/` HTML page, wired into
`tools/release-audit.js` as the `static-a11y` check and runnable
standalone. Read-only, deterministic, offline; findings carry page
path + rule name + counts only, never attribute values or page
content. Rating stays 3.8/5; nothing here is deployment or
publication, and no rating claim follows from this work.

## Rules

| Rule | Verdict |
|---|---|
| `html-lang` | Exactly one `<html>` with a non-empty `lang` |
| `title` | Exactly one `<title>` with non-empty text |
| `meta-viewport` | Exactly one `<meta name="viewport">` with non-empty `content` |
| `img-alt-missing` | Every `<img>` carries an `alt` attribute |
| `img-empty-alt` | Empty/whitespace `alt` only with an explicit decorative marker: `aria-hidden="true"` or `role="presentation"`/`"none"` on the `<img>`, or an `aria-hidden="true"` ancestor |
| `duplicate-id` | No `id` value repeats on a page (count = occurrences beyond the first; `id=""` is not an id) |
| `heading-skip` | Heading level never increases by more than one over the previous heading — a finding, not a warning |
| `form-control-label` | Every `input`/`select`/`textarea` is named by `<label for=id>`, a wrapping `<label>`, non-empty `aria-label`, or `aria-labelledby` referencing ids that exist on the page. Placeholder/`title` alone do not count; `input[type=hidden]` is exempt; submit/button/reset may name via non-empty `value`, image via non-empty `alt` |
| `button-name` | Every `<button>` is named by non-empty text, a contained `<img>` with non-empty `alt`, non-empty `aria-label`, or resolvable `aria-labelledby`. `title` alone does not count |

Decisions, honestly stated:

- **Empty alt.** Bare `alt=""` is sufficient to mark a decorative
  image under WCAG. This codebase additionally requires the
  explicit marker so a forgotten alt cannot hide behind the
  decorative form — a stricter local convention that makes intent
  machine-checkable, not a claim that bare `alt=""` fails WCAG.
- **Heading skips are findings.** The one real-tree case was
  hand-written and fixable, so a warning class would only have
  preserved a known defect.
- Attribute parsing is browser-accurate where it matters: first
  attribute wins, values are character-reference decoded, quoted
  `>` cannot truncate a tag, and script/style/comment strings
  cannot pose as markup.

## Real tree at introduction (base `11f84f8`)

21 HTML pages, 30 images, 97 buttons, 94 form controls, 213
headings. `html-lang`, `title`, `meta-viewport`,
`img-alt-missing`, `duplicate-id`, `form-control-label`, and
`button-name` were already clean on every page. Five hand-written
defects were found and fixed in source:

- Bare `alt=""` brand marks (decorative, beside visible brand text
  inside an `aria-label`led link) on `site/intelligence/index.html`,
  `site/domains/index.html`, `site/domains/crypto/index.html`, and
  `site/research/index.html` gained `aria-hidden="true"`. The
  homepage cover image already sat inside an `aria-hidden`
  ancestor and needed no change. The exact-tag pins in the A45/A47
  tests were updated to the new tag; their intent (derivative
  brand mark, never the 760px original) is unchanged.
- `site/updates.html` jumped `h1` → `h3` for its 26 update
  entries. They are now `h2`, and `.update-item h3` in
  `site/css/styles.css` became `.update-item h2` with the former
  size/family/spacing restated, so the rendered appearance is
  unchanged. The A62 fixture pages and its two A86 `<img>`
  fixtures were made audit-clean (`lang`/`title`/viewport, real
  `alt`) so the mutation baseline stays a clean tree.

## Known-legacy pins

The seven compiled legacy SSR directory pages (React SSR output,
no source in this repo, never hand-edited — the A6 duplicate-route
class) each carry exactly one bare-`alt=""` brand mark:
`site/annexation/index.html`, `site/disclosure/index.html`,
`site/faq/index.html`, `site/gallery/index.html`,
`site/log/index.html`, `site/projects/index.html`, and
`site/story/index.html`. Those exact per-page counts are pinned in
`KNOWN_LEGACY`: matching counts report as
`a11yKnownLegacy: 7` in the release-audit summary, and any other
count — growth, shrinkage (stale pin), or a new rule class on
those pages — is a finding. The legacy defect can neither grow
nor silently change shape; removing it belongs to the A6 route
decision, not to hand-editing compiled output.

## Limits

Static markup only: no DOM, no JS-rendered content, no screen
reader, no focus order/visibility, contrast, keyboard behaviour,
or physical device. A8 physical UAT remains owner-blocked and
nothing here substitutes for it. First-heading level, multiple
`h1`, landmark structure, and `aria-*` reference validity outside
the naming rules are out of scope (A34 pins landmarks and heading
order on the two shell pages; `site/research/index.html` and the
`site/scanner/index.html` stub have no static headings). A
self-closing non-void tag is treated as closed, which can only
fail closed relative to browser parsing. Same-model tooling and
tests are not independent verification.

## Run / undo

```
node tools/static-a11y-audit.js      # standalone, exit 0/1/2
node tools/static-a11y-audit.js --json
node tools/release-audit.js          # includes static-a11y
node --test tests/a87-static-a11y-audit.test.js
```

Undo: revert the A87 commit on `milestone/a87-static-a11y-audit`
(tool, wiring, tests, doc, and the five source fixes); no grader,
scoring, or production state is involved.
