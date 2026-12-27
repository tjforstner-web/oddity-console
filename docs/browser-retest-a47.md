# A47 — Browser retest of A45 brand-mark derivative pages (2026-12-27)

Headless Chromium retest of the three A45 derivative pages
(intelligence, domains, domains/crypto) plus home. No deploy, no
publish, frozen grader untouched, rating 3.8/5 frozen. Same-model
retest — not independent verification.

## Method

- Branch `milestone/a47-browser-perf` from `0fd65fa` (suite 735/735).
- chrome-headless-shell 159.0.8154.112, CDP direct, no clicks at all
  (Native Browsing toggle never touched). `site/` served locally
  under `/oddity-console/` with gzip for text types and
  `cache-control: public, max-age=600` (GitHub-Pages-like).
- Desktop 1440×900 and phone 390×844 (mobile emulation, DSF 2):
  8 loads, fresh browser context per load (cold cache), network-idle
  wait, scroll-through for lazy images, back to top, screenshot.
  A second pass with cache disabled confirmed identical error counts.
- Evidence: workspace `oddity-intelligence/a47-browser-perf-2026-12-27/`
  (harness.mjs, results.json, results-cache-enabled.json, run logs,
  8 viewport screenshots + 6 brand crops).

## Results — no defects found, no source fix needed

All 8 loads: zero console errors/warnings, zero exceptions, zero
Log errors, zero failed requests, zero HTTP ≥400. No page horizontal
overflow (document scrollWidth 1425/1440 desktop — scrollbar —
390/390 phone). Screenshots visually inspected, desktop and phone:
all four pages render normally; the brand mark is crisp, not a
broken image.

Brand mark (intelligence/domains/crypto, both viewports):
`media/mark-144.jpg`, complete, natural 144×144, rendered 44×44 CSS
px. Home has no brand-mark `<img>` (text brand + `word-only.png`
wordmark, natural 744×153, renders).

Contained bleed, by design: home hero cover/orbs extend past the
viewport but `.design-hero{overflow:hidden}` clips them; the domains
table (min-width 560px) scrolls inside `.domains-table-wrap`
(`overflow-x:auto`) on phone. Document width never exceeds viewport.

## Transferred bytes vs A45 budgets

Encoded bytes actually transferred (CDP `encodedDataLength`, gzip
server, cache enabled, cold context; identical desktop/phone):

| Page | Transferred | A45 raw budget | A45 gzip-ish estimate | Requests |
|---|---|---|---|---|
| home | 338,162 | ≤610,000 | ~333,572 | 15 |
| intelligence | 433,683 | ≤1,600,000 | ~423,256 | 43–44 |
| domains | 18,110 | ≤52,000 | ~17,065 | 6 |
| domains/crypto | 18,013 | ≤52,000 | ~16,971 | 6 |

All inside budget. The small excess over the gzip-ish estimates is
response headers plus JS-fetched JSON the static audit did not count
(home `data/status-log.json` 5,452 B; intelligence
`data/intelligence-signals.json` 1,501 B). Home requests
`word-only.png` twice (`<img>` + CSS mask) but transfers it once —
the second request is a memory-cache hit because both resolve to the
same URL; with cache disabled (or `no-store`) it transfers twice
(455,946 B total), still inside the raw budget. Favicon is not
fetched by headless shell (known A42 behaviour); a real browser adds
`favicon.svg` (254 B).

## Regression pins

`tests/a47-browser-perf.test.js` (4 tests): derivative pages keep
mark-144.jpg and never mark.svg; home wordmark `<img>`/mask URLs stay
identical (single-transfer invariant); the two JS-fetched JSON files
exist and parse; hero/table overflow containment rules stay in place.

## Limits

Headless only — physical phone/desktop, real Chrome/Edge/Safari,
live GitHub Pages compression/caching and favicon fetch untested.
Localhost timings are not network timings and are not reported as
performance claims. Same-model retest, not independent verification.
