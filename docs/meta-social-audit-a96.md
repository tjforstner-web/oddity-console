# A96 — Meta/social consistency audit in the release gate

Status: IMPLEMENTED-UNVERIFIED on branch `milestone/a96-meta-audit`,
NOT deployed/published/pushed. Rating 3.8/5 frozen; Gate A
CONDITIONAL FAIL, Gate B FAIL/BLOCKED unchanged. Frozen grader
untouched. Same-model work is not independent verification;
integration is not intelligence.

## What was added

`tools/release-audit.js` gains one fail-closed check, **`meta-social`**,
over every `site/` HTML page. Findings carry page + rule +
counts/lengths only — meta content values are never echoed (a value
could carry a secret). Rules:

- **Title** — exactly one non-empty `<title>` per page (opening-tag
  count must match closed elements, so an unclosed second title
  cannot hide).
- **Meta description** — present and non-empty on every indexable
  page, at most one anywhere. A noindex page without one must be
  the pinned exception (`PINNED_NO_DESCRIPTION`: the scanner moved
  stub); an unpinned noindex page without a description fails
  closed, and the pinned stub gaining a description or becoming
  indexable is a stale-pin finding.
- **Open Graph** — where any `og:*` tag exists, `og:title` +
  `og:description` + `og:type` are all-or-none, each exactly once
  and non-empty. The seven compiled legacy pages carry `og:title`
  as their only og tag; that shape is pinned exactly
  (`PINNED_META_LEGACY.ogIncompletePages`), never hand-edited, and
  any other shape at those paths is a stale-pin finding.
- **Twitter** — where any `twitter:*` tag exists, or og tags exist,
  exactly one non-empty `twitter:card` whose value is a known card
  type (`summary`, `summary_large_image`, `app`, `player`);
  `twitter:title`/`twitter:description` at most once each.
- **Duplicates** — titles or descriptions shared across pages
  (compared entity-decoded, whitespace-collapsed, case-folded) are
  findings, except the one pinned known-legacy group: the seven
  compiled pages share one title (normalized length 26) and one
  description (normalized length 103), pinned by exact page set +
  normalized length. Growth (an eighth page joining), shrinkage,
  or a value change fails; fixing all seven without updating the
  pin is a stale-pin finding.
- **Length sanity bounds** (normalized lengths): title-like fields
  (title, `og:title`, `twitter:title`) 3–70 chars; description-like
  fields (description, `og:description`, `twitter:description`)
  20–320 chars. These are emptiness/truncation sanity bounds, not
  an SEO prescription; the real tree sits well inside them
  (titles 15–52, descriptions 52–168, og descriptions ≤226).

The CLI summary and JSON gain: title/description counts, og pages
(complete vs pinned-incomplete), twitter pages/cards, and the three
pinned counts.

Older synthetic fixtures were brought up to the new gate, not
weakened: `tests/a62-…`, `tests/a87-…`, `tests/a92-…`, and
`tests/a94-…` fixture pages now carry unique titles + descriptions
(duplicate titles were previously shared by construction), the A92
fixture's `og:image`-only home page now carries the full og trio +
`twitter:card`, and the A92/A94 scanner-stub fixtures strip the
description to match the real pinned stub.

## Real-tree findings (base 78461ad)

**PASS, zero findings. No hand-written-page defect was found, so no
`site/` bytes changed** — the A90 service-worker precache-hash pin
is unaffected and no `CACHE_VERSION` bump is required. Nothing was
hand-edited in compiled pages; their defects are pinned:

| Measure | Count |
|---|---|
| HTML pages | 21 (14 hand-written, 7 compiled legacy) |
| Titles | 21 (exactly one per page, all non-empty, in bounds) |
| Meta descriptions | 20 (only the pinned noindex scanner stub lacks one) |
| Og pages | 19 = 12 complete hand-written + 7 pinned-incomplete compiled (`og:title` only) |
| Twitter cards | 19 (all `summary_large_image`, one per og page) |
| Pinned duplicate title group | 7 compiled pages, normalized length 26 |
| Pinned duplicate description group | 7 compiled pages, normalized length 103 |
| Hand-written defects found / fixed | 0 / 0 |
| Compiled legacy defects pinned | og-incomplete ×7 pages, duplicate title ×7, duplicate description ×7 |

The 2 pages with no og/twitter tags are the noindex pair
(`research/`, `scanner/`), which is consistent under the
all-or-none rule. Regenerating the compiled pages to fix their
meta would trip the stale-pin findings until `PINNED_META_LEGACY`
is updated in the same change — deliberate, so the fix lands as a
reviewed pin change, not silent drift.

## Mutation tests

`tests/a96-meta-audit.test.js` (10 tests, temp fixtures only):
real-tree exact counts + every pin asserted present; clean-fixture
exact counts; the exact pinned compiled-legacy shape passing
(including the A87 empty-alt pin those paths also carry); title
missing/doubled/empty/over-length (marker withheld); description
missing on indexable and on unpinned noindex, doubled, too short,
pinned stub gaining one; og partial trio, `og:image`-only, doubled
`og:title`, empty `og:type`; twitter card missing/doubled/invalid
value (marker withheld), doubled `twitter:title`; duplicate
title (case/whitespace-normalized) and duplicate description
(marker withheld); pinned-group growth to 8, shrinkage to 6,
value change at the same page set, and fix-all stale pins in all
three rules; CLI summary line + JSON counts.

## Limits

- Static markup only: meta tags injected by JS or served via
  response headers are invisible to this audit. The
  compiled-legacy list is a pin, not provenance proof.
- Duplicate detection is exact after normalization; near-duplicate
  titles/descriptions pass. Og/twitter image URLs, `og:url`
  correctness, and card rendering are out of scope (asset
  existence for local og:image references is A92's check).
- Search/social crawler treatment of any of this is not verified;
  nothing was fetched and no browser ran.
- A pin for a page absent from the tree does not trip the gate
  (synthetic fixtures); the A96 real-tree test asserts every
  pinned page exists, which is what keeps that tolerance honest.
- Undo: delete the worktree/branch; nothing deployed.
