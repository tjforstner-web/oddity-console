# A45 — Performance / page-weight audit (2026-12-27)

Static audit of the hand-authored pages. No deploy, no publish, frozen
grader untouched, rating 3.8/5 frozen. Budgets/inventory pinned in
`tests/a45-performance.test.js`.

## Method and limits

- Page weight = HTML bytes + unique local assets referenced from HTML
  markup (`script`/`link`/`img`), uncompressed, as on disk. A
  "gzip-ish" figure gzips HTML/JS/CSS/SVG and counts JPEG/PNG as-is;
  it approximates wire weight but is **not** a network measurement —
  actual GitHub Pages/Netlify compression, caching, and timing were
  not measured, and no browser run was made for this milestone.
- CSS `url()` targets are excluded: the only one on these pages is
  `merged-preview.css`'s `word-only.png` mask — the same file the home
  `<img>` already loads, and no element on domains/crypto matches that
  selector, so it is not fetched there.
- OG/Twitter images, favicon variants, and JS-fetched data are not
  counted (favicon.svg is counted; it is a `<link>`).
- Site-wide context: `site/` is 7,325,955 B across 152 files before
  A45 (JS 2,312,186 B / 60 files; JPG 2,421,515 B / 14; SVG 939,005 B
  / 11; woff2 684,212 B / 23; CSS 176,473 B / 11; HTML 284,557 B / 21).
  Largest single files: `images/annexation-error-002.jpg` 444,179 B,
  `assets/index-sRGY22oi.js` 444,005 B (SSR bundle), the other two
  annexation posters (~409k/407k), `research/data/seed.json` 308,825 B,
  `media/status.svg` 298,449 B. None of those load on the three
  audited pages.

## Measured weights (after the A45 fix)

| Page | HTML | Assets | Total raw | Gzip-ish | Scripts | JS | CSS |
|---|---|---|---|---|---|---|---|
| `index.html` (home) | 43,597 | 13 | 577,082 | ~333,572 | 7, all `defer` | 270,988 | 30,495 (3 sheets) |
| `intelligence/index.html` | 50,246 | 41 | 1,521,061 | ~423,256 | 36, all `defer` | 1,435,316 | 30,503 (3 sheets) |
| `domains/index.html` | 7,593 | 6 | 45,457 | ~17,065 | 0 | 0 | 32,868 (4 sheets) |
| `domains/crypto/index.html` | 6,520 | 6 | 44,384 | ~16,971 | 0 | 0 | 32,868 (4 sheets) |

Before the fix: intelligence 1,645,964 B, domains 170,360 B, crypto
~169,287 B. Home unchanged.

Largest assets per page: home — `word-only.png` 117,761 B and
`cover-gem.jpg` 113,987 B (hero wordmark/cover, both preloaded, cover
`fetchpriority="high"`), then `assets/aci.js` 97,282 B. Intelligence —
`assets/native-browsing.js` 112,735 B, `assets/aci.js` 97,282 B,
`assets/resilience.js` 86,375 B; no single script dominates, the
weight is 36 deferred modules. Domains — `assets/merged-preview.css`
12,999 B is the largest asset after the fix.

Eager scripts: **none** on any audited page. Home and intelligence
scripts are all `defer` in `<head>`; domains/crypto have no scripts
at all (`script-src 'none'`). All audited `<img>`s carry
width/height/alt. No external scripts or stylesheets on these pages
(fonts are system/local; the Google Fonts stylesheet only loads on
the SSR directory pages).

## Safe fix implemented

The brand mark on intelligence/domains/crypto was `media/mark.svg`:
a 760×760 JPEG base64-wrapped in SVG, **129,666 B**, displayed at
44–48 CSS px (`.brand img` 44px; `width="48"`). It was 76% of the
domains page weight.

- Added `site/media/mark-144.jpg` (144×144 = 3× display size,
  4,742 B), derived by decoding the exact JPEG embedded in
  `mark.svg` and downscaling (Lanczos, quality 88, progressive).
  At 48px render size it differs from the original by RMSE ≈ 2.1/255
  per channel; side-by-side inspection at display size showed no
  visible difference. Same artwork, no redesign.
- The three hand-authored pages now reference it with
  `decoding="async"`; width/height/alt unchanged.
- Saving: **124,924 B per page** (−73% domains, −74% crypto,
  −7.6% intelligence), before compression; the SVG's base64 JPEG
  barely gzips (~96,940 B), so most of the saving is wire-real.
- `media/mark.svg` is **not** deleted or edited: the SSR directory
  pages preload/reference it and the hydration bundle
  (`assets/index-sRGY22oi.js`) embeds its path. Hand-editing SSR
  markup is the A42 head-link re-injection risk; shrinking those
  pages needs a source-level change in the SSR app, out of scope.
- `tests/a28-domains-shell.test.js` updated to pin the derivative
  instead of `mark.svg` on the two shells (same design-asset intent).

## Findings deliberately not "fixed" here

- **Intelligence JS (1.44 MB raw / ~396 KB gzipped, 36 deferred
  scripts).** Lazy-loading subsets (e.g. human-audit, prediction UI)
  would change module load order and DOMContentLoaded timing across
  interdependent globals; that is an architecture change needing
  browser verification per panel, not a safe reversible tweak.
  Pinned by budget instead (total ≤1.60 MB, JS ≤1.52 MB, count = 36,
  largest script ≤120 KB) so growth is a deliberate decision.
- **Home hero images (231,748 B combined, both preloaded).**
  Approved design assets; recompressing/resizing risks the locked
  look for at most tens of KB. Preload inventory pinned.
- **SSR directory pages** preload `mark.svg` (129,666 B at 44px) and,
  on annexation, three ~410–444 KB posters; the SSR bundle is
  444,005 B. Real weight, but generated markup + hydration — needs
  the SSR source, not hand edits. Recorded here for that work.
- **Legacy pages** (`faq.html`, `story.html`, etc.) load
  `js/main.js` + `js/counter.js` (4,410 B combined) eagerly at end of
  body, and `research/index.html` loads six eager scripts including
  `data/seed.js` (271,122 B) at end of body. End-of-body placement
  already avoids blocking first paint of content above them;
  adding `defer` changes execution timing relative to parsing and
  was not verified in a browser, so it was left alone.
- **Render-blocking CSS** is 3–4 sheets, ~30–33 KB raw (~9 KB
  gzipped) per audited page. Concatenating would churn the layered
  design-asset order other tests pin, for negligible gain.
- `sw.js` precached nothing at A45 time. Superseded by A50
  (2026-12-27): it now precaches the offline app shell (~1.85 MB
  raw, budget <2 MB pinned in tests/a50-offline-recovery.test.js)
  in the background after the intelligence page loads; page-weight
  budgets above are unchanged because precache is not render-path.

## Budgets pinned (tests/a45-performance.test.js)

Totals (raw): home ≤610,000; intelligence ≤1,600,000; domains and
crypto ≤52,000. JS: home ≤290,000, intelligence ≤1,520,000. Script
counts 7/36/0/0, zero eager, no external scripts. Brand derivative
≤8,192 B and exactly 144×144; original `mark.svg` still present.
Home preloads exactly `cover-gem.jpg` + `word-only.png`. Raising any
budget is a deliberate, reviewed edit.

## Re-measure 2026-12-28 (RSI Step 1, not deployed)

Storage/verdict hardening plus `atomic-store.js` now loaded
(deferred) on home: home total 682,838 (JS 376,475, 9 scripts,
largest aci.js 124,348); intelligence total 1,627,062 (JS
1,540,055, 38 scripts, largest aci.js 124,348); domains 45,653;
crypto 44,561. Budgets in tests/a45-performance.test.js raised
only to measured + ~2-3% headroom: home total ≤700,000, home JS
≤390,000, intelligence total ≤1,660,000, intelligence JS
≤1,580,000, largest ≤130,000 on home/intelligence. Domains/crypto
budgets unchanged. The A45 snapshot above is kept as history.
