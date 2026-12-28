# A94 — Sitemap / robots / canonical consistency audit in the release gate

Status: IMPLEMENTED on branch `milestone/a94`, NOT deployed/published/pushed.
Rating 3.8/5 frozen; Gate A CONDITIONAL FAIL (A6 duplicate routes remain
owner-blocked), Gate B FAIL/BLOCKED unchanged. Frozen grader untouched.
Same-model work is not independent verification; integration is not
intelligence.

## What was added

`tools/release-audit.js` gains three fail-closed checks (named findings,
nonzero exit, counts/classes/paths only — canonical and robots values are
never echoed, since a query string could carry a secret):

- **`sitemap`** — every `site/sitemap.xml` loc is under the canonical base,
  unique, resolves to a file in `site/` (pre-existing), and now also:
  directory form only (trailing slash, never `.html`), no query/fragment,
  no duplicate resolved target file. Every indexable page — hand-written
  or compiled legacy — must be sitemap-listed or in
  `PINNED_SITEMAP_EXCLUSIONS` with a stated reason. A noindex page listed
  in the sitemap is a contradiction finding. A pinned page that becomes
  listed, or whose indexable/noindex classification changes, is a
  stale-pin finding, so the exclusion set cannot drift silently either way.
- **`robots`** — `site/robots.txt` must exist and carry exactly one
  `Sitemap:` directive naming exactly the canonical sitemap URL; a
  `Disallow: /` under `User-agent: *` contradicting the sitemap is a
  finding. Per page, more than one robots meta is ambiguous and fails.
- **`canonical`** — where a page carries `rel=canonical` it carries exactly
  one, absolute under the canonical base in sitemap (directory) form, no
  query/fragment, resolving to a file in `site/`, present verbatim in the
  sitemap, and either self-referential or the one pinned consolidation
  (`scanner/index.html` → home, the moved stub). An unpinned cross-page
  canonical is a finding. Absence of a canonical is not a finding
  ("where present" scope); the real tree's exact canonical count is
  pinned in the A94 tests instead.

The CLI summary and JSON gain: hand-written / compiled-legacy page counts,
indexable / noindex counts, sitemap-covered / pinned-excluded counts,
canonical link count, robots Sitemap directive count.

Older synthetic fixtures were brought up to the new gate, not weakened:
`tests/a62-release-audit.test.js` and `tests/a87-static-a11y-audit.test.js`
fixtures now ship a `robots.txt` with the canonical directive, and the
A92 scanner-stub fixture now carries the real stub's noindex meta and
home canonical.

## Real-tree findings (base 9454ad1)

**PASS, zero findings. No `site/` bytes changed**, so no service-worker
`CACHE_VERSION` bump is required (the A90 precache-hash pin is unaffected).

Measured state, pinned exactly in `tests/a94-sitemap-canonical-audit.test.js`:

| Measure | Count |
|---|---|
| HTML pages | 21 (14 hand-written, 7 compiled legacy) |
| Indexable / noindex | 19 / 2 (`research/`, `scanner/`) |
| Sitemap locs, all resolving, directory form | 11 |
| Pages sitemap-covered | 11 |
| Pages pinned-excluded | 10 |
| Canonical links | 5 (home, `intelligence/`, `domains/`, `domains/crypto/`, scanner→home) |
| Robots Sitemap directives | 1 (canonical URL) |

Pinned exclusions, with reasons in the tool: `404.html` (error page),
the six A6 `.html` twins (`disclosure.html`, `faq.html`, `gallery.html`,
`log.html`, `projects.html`, `story.html`), `updates.html` (no directory
twin; inclusion is an owner decision per the A29 pin),
`research/index.html` (noindex private workspace), and
`scanner/index.html` (noindex moved stub).

## A6 duplicate routes: pinned, not fixed

The six directory/`.html` pairs still both exist with different content;
the sitemap lists the directory form and the `.html` twins carry no
canonical. A94 freezes exactly that state: listing a `.html` form,
canonicalizing a twin to its directory form, or deleting either form
now fails the gate until the pins are updated in the same change as an
owner decision. No route was deleted, moved, redirected, or
canonicalized here, and no compiled/minified bundle was hand-edited.
The seven compiled legacy directory pages are pinned by list (the same
seven as the A87 known-legacy pins); any new page is treated as
hand-written and must be listed or pinned, fail-closed.

## Mutation tests

`tests/a94-sitemap-canonical-audit.test.js` (9 tests, temp fixtures only):
clean-fixture exact counts; sitemap ghost/`.html`-form/slashless/
duplicate/query locs; dropping a loc uncovers page + canonical; a new
indexable page must be listed or pinned while an unpinned noindex page
passes unlisted and fails listed; robots directive missing/wrong/
duplicated, missing file, blanket `Disallow: /`; canonical ghost,
`.html` form, relative, unpinned cross-page, query (marker withheld),
empty, duplicated; stale pins in both directions (classification flip,
consolidation removed/retargeted, pinned page listed, duplicate robots
meta); CLI summary line.

## Limits

- Static markup only: JS-injected robots/canonical tags, `X-Robots-Tag`
  response headers, and host redirect/rewrite rules are invisible to
  this audit. The compiled-legacy list is a pin, not provenance proof.
- Search-engine treatment (indexing, canonical selection, sitemap
  processing) is not verified; nothing was fetched and no browser ran.
- `Disallow` rules narrower than `/` are out of scope; only the blanket
  contradiction with the sitemap is gated.
- A pin for a page absent from the tree does not trip the gate
  (synthetic fixtures); the A94 real-tree test asserts every pinned
  page exists, which is what keeps that tolerance honest.
- Undo: delete the worktree/branch; nothing deployed.
