# A102 — CSS audit in the release gate

Status: milestone branch only (`milestone/a102-css-audit`, from
`5cd650b`). Not merged, not deployed, not published. Rating
stays 3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is UNVERIFIED as
independent verification.

## What was added

- `tools/css-audit.js` — deterministic, offline, pure-Node,
  read-only CSS audit over every CSS file under `site/` plus
  inline `<style>` blocks in site HTML pages. Runnable
  standalone (`node tools/css-audit.js [--root DIR] [--json]`,
  exit 0 clean / 1 findings / 2 usage error).
- `tools/release-audit.js` — wired in as the `css` check with a
  summary line, following the A87/A100 pattern. Findings carry
  path + rule + counts only; selectors, declarations, and
  `url()`/`@import` values are never echoed (a query string
  could carry a secret).
- `tests/a102-css-audit.test.js` — real-tree pins plus seeded
  mutation tests; every rule is caught by name on a temp
  fixture tree. The real `site/` is never mutated by tests.
- Zero `site/` bytes changed: no defect was found, so no
  CACHE_VERSION bump / A90 hash-pin update was required, and
  the compiled bundles were not hand-edited (Dec 23 rule 6).

## Measured real tree (5cd650b)

11 CSS files (the task brief said 12; the tree has 11), 0
inline `<style>` blocks across the 21 HTML pages, 1,844
blocks, 77 `url()` references — all local and resolving —
0 `@import`, 0 `@charset`, 0 violations, empty known-legacy
pin set.

| file | blocks | url() |
| --- | ---: | ---: |
| `site/assets/console.css` | 140 | 0 |
| `site/assets/domains.css` | 19 | 0 |
| `site/assets/intelligence.css` | 131 | 0 |
| `site/assets/merged-preview.css` | 155 | 2 |
| `site/assets/p0-identity.css` | 54 | 0 |
| `site/assets/styles-Cj09lGWE.css` (compiled) | 417 | 2 |
| `site/css/fonts.css` | 67 | 67 |
| `site/css/styles.css` | 272 | 0 |
| `site/research/css/fonts.css` | 4 | 4 |
| `site/research/css/styles-Cj09lGWE.css` (compiled) | 417 | 2 |
| `site/research/css/workspace.css` | 168 | 0 |

The local `url()` targets are the self-hosted font files
(`css/fonts.css`, `research/css/fonts.css`), `../word-only.png`
(merged-preview), and `../media/gold-mask.svg` (both compiled
bundles); all resolve relative to their CSS file.

## Rules

Balance/emptiness (tokenizer-aware — braces, parens, brackets,
comments, and strings, so a brace inside a string or a `url()`
inside a comment is not code): `unbalanced-brace`,
`unbalanced-paren`, `unbalanced-bracket`,
`unterminated-comment`, `unterminated-string`, `empty-rule`
(comments/semicolons only still counts as empty).

`@charset`: `charset-position` (anywhere except the very
first bytes, optional BOM aside; any `@charset` in an inline
block, where browsers ignore it), `charset-duplicate`,
`charset-malformed`.

`@import`: `import-external` (http(s)/protocol-relative),
`import-position` (after any rule other than `@charset`,
`@import`, or an `@layer` statement; or nested in a block),
`import-malformed`, `import-unresolved` (local target
resolves to no file in `site/`).

`url()`: `url-external`, `url-data`, `url-dangerous-scheme`
(javascript:/vbscript:, read after CSS-escape decoding and
URL-parser normalization), `url-unknown-scheme` (blob:, file:,
…; fail-closed), `url-malformed` (empty, unquoted whitespace/
quotes/parens/controls, junk after a quoted target, missing
close), `url-unresolved` (local target missing, escaping
`site/`, or root-relative outside the `/oddity-console/` base;
resolved relative to the CSS file, or the page for inline
blocks). Fragment-only `url(#id)` is counted, not resolved,
not a finding. `inventory` fails closed on no CSS/inline
blocks or an unreadable file.

External/protocol-relative/`data:` references are findings,
not just classifications, because every shipped page's CSP is
`style-src`/`img-src`/`font-src 'self'` with no
`'unsafe-inline'`: such a reference is blocked at runtime and
can only be a defect or an unreviewed policy change.

## Overlap checked first

- A92 (asset-weight) already regex-extracts CSS `url()`/
  `@import` refs to mark referenced files and names missing
  local targets. Local resolution here intentionally overlaps:
  A92 resolves regex matches, A102 resolves tokenizer-confirmed
  references, so the two extractions check each other. A92's
  regex is comment/string-blind — a commented-out `@import`
  draws an A92 asset-weight finding that A102 correctly does
  not repeat (pinned by a mutation test; fixing A92's
  extraction is out of this milestone's scope).
- A49 (`tests/a49-security.test.js`) is stricter in one place
  and stays the authority: it bans `@import` outright in
  shipped CSS, so a local `@import` passing this gate floor
  still fails A49 until an owner decision relaxes it. A49's
  regex sees only http(s) `url()` and literal `@import`;
  protocol-relative, `data:`, and CSS-escaped forms evade it
  and are closed here.

## Known-legacy pins

Empty. Both compiled hashed bundles are clean under these
rules at baseline, so any defect appearing there later is a
new-class finding, never hand-edited around; pinning one
would be an owner decision recorded in `tools/css-audit.js`
with its exact per-file count (A87 shape). A stale pin (count
changed or vanished) is itself a finding.

## Limits

Hand-rolled static tokenizer, not a spec-complete CSS parser.
Selectors, property names, and declaration values are not
validated; a declaration a browser drops as invalid can pass.
Cascade, specificity, inheritance, media/supports evaluation,
computed style, and browser rendering are unproven — physical
device/browser verification is owner item A8. CSS injected or
rewritten by JS is invisible. An unclosed `<style>` element
is A100's `unclosed-tag`, not re-counted here.

## Verify / undo

```sh
node tools/css-audit.js
node tools/release-audit.js
node --test tests/a102-css-audit.test.js
node --test tests/*.test.js
```

Undo: revert the milestone commit (or delete the branch).
Nothing under `site/` changed, so no precache, CACHE_VERSION,
or hash-pin rollback is needed.
