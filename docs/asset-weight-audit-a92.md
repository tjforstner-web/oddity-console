# A92 — Shipped-asset weight + orphan audit in the release gate

Status: IMPLEMENTED on branch `milestone/a92-asset-audit`, NOT
deployed/published/pushed. Rating 3.8/5 frozen; Gate A CONDITIONAL
FAIL, Gate B FAIL/BLOCKED unchanged. Frozen grader untouched. No
`site/` bytes changed, so no service-worker cache-version bump is
needed. Same-model work is UNVERIFIED.

`tools/release-audit.js` gains `asset-weight` and `asset-orphan`
checks so the release gate itself fails closed on silent shipped
weight growth and new orphan files. Read-only, deterministic,
offline; findings carry paths + bytes only, never file contents.

## Measured tree (base `200bbeb`)

Every file under `site/` is inventoried: **156 files,
7,368,351 bytes** total. The per-file rows (path, bytes,
referenced, precached, reference-source classes) are in the
`assets` array of `node tools/release-audit.js --json`, sorted by
path; summary counters are printed by the human CLI.

| Class | Files | Bytes | Share |
|---|---:|---:|---:|
| Referenced, precached (SW shell) | 55 | 1,889,891 | 25.6% |
| Referenced, not precached | 93 | 4,583,925 | 62.2% |
| Unreferenced (pinned, below) | 8 | 894,535 | 12.1% |
| **Total** | **156** | **7,368,351** | 100% |

Largest files: `images/annexation-error-002.jpg` 444,179 B
(referenced, not precached), compiled bundle
`assets/index-sRGY22oi.js` 444,005 B (referenced, not precached;
never hand-edited), `images/annexation-error-004.jpg` 409,029 B,
`images/annexation-error-003.jpg` 407,109 B,
`research/data/seed.json` 308,825 B (unreferenced, below),
`media/status.svg` 298,449 B, `research/data/seed.js` 271,122 B.

By extension: JPG 15 files / 2,426,257 B; JS 63 / 2,347,843 B;
SVG 11 / 939,005 B; woff2 23 / 684,212 B; JSON 3 / 315,778 B;
HTML 21 / 286,488 B; PNG 6 / 191,104 B; CSS 11 / 176,539 B;
plus `sitemap.xml`, `robots.txt`, `.nojekyll` (0 B).
Heaviest directories: `images/` 19 files / 2,381,244 B,
`assets/` 60 / 2,051,823 B, `media/` 7 / 756,764 B,
`research/data/` 2 / 579,947 B, `fonts/` 19 / 501,284 B.

## What "referenced" means

A file is referenced when a local reference resolves to it from
any of: HTML `href`/`src`/`srcset`/`poster`, HTML meta content
under the canonical base (og:image etc.), inline-style `url()`,
CSS `url()`/`@import`, a path-like JS string literal, sitemap
`<loc>` entries, the service-worker precache list, a web app
manifest (`icons`/`start_url`; none is shipped today), the
`SHA256SUMS` manifest, or a `robots.txt` `Sitemap:` line — or it
is a platform entrypoint reached by convention (`.nojekyll`,
`robots.txt`, `sitemap.xml`, `sw.js`, `404.html`). Resolution
reuses the audit's existing `resolveLocal` (directory →
`index.html`, extensionless → `<name>.html` or
`<name>/index.html`, canonical-base aware).

Source-class coverage on the real tree (files marked by each):
html 112, js 68, sw-precache 55, css 26, html-meta 14,
sitemap 11, manifest 9, entrypoint 5, robots 1. Two files are
referenced only by JS literals and would look like orphans to a
markup-only scan: `assets/routes-hR26UboD.js` (dynamic chunk of
the compiled bundle) and `media/hero.svg` (path embedded in that
chunk). No file is referenced only by the SHA256SUMS manifest.

## Unreferenced set (pinned, classified, kept)

Eight files, 894,535 B, are shipped but referenced by nothing
above. They are pinned in `PINNED_UNREFERENCED` in
`tools/release-audit.js` with these classifications. **Nothing
was deleted, moved, or relinked** (owner no-delete rule);
removal or relinking is an owner decision.

| File | Bytes | Classification |
|---|---:|---|
| `research/data/seed.json` | 308,825 | Research source data. `research/data/seed.js` (the runtime copy the research page loads) is generated from it; the JSON itself is never fetched. Provenance value; keep or move out of `site/` only by owner decision. |
| `images/og-stillcomp.jpg` | 254,247 | Unreferenced og image. Current og:image metas point at `images/og-apexvoidx.jpg` / `cover-gem.jpg`. |
| `images/stillcomp-banner.jpg` | 213,926 | Unreferenced media. The gallery references `images/hero-stillcomp.jpg`, not this banner. |
| `images/apexvoidx-hero.jpg` | 69,529 | Unreferenced media. `images/apexvoidx-avatar.jpg` and `images/apexvoidx-banner.jpg` are referenced; this hero is not. |
| `images/stillcomp-avatar.jpg` | 42,497 | Unreferenced media. |
| `images/icon-192.png` | 4,277 | Icon variant with no web app manifest shipped (CSPs carry `manifest-src 'none'`), so nothing can reference it. |
| `scanner/index.html` | 898 | Legacy moved-stub, deliberate: `noindex`, canonical to the homepage scanner drawer, intentionally absent from the sitemap and unlinked. Keep. |
| `images/favicon-16.png` | 336 | Unreferenced icon variant (`favicon-32.png`, `apple-touch.png`, and the SVG favicons are referenced). |

If the owner ever approves pruning, the six unreferenced media/
icon files total 584,812 B (7.9% of shipped weight); the seed
JSON and scanner stub have stated reasons to stay. That decision
is not taken here.

## Gate rules

| Case | Verdict |
|---|---|
| Total `site/` bytes > 7,452,278 (pinned budget, re-pinned 2026-12-28 RSI Step 1) | `asset-weight` finding: total, budget, overage |
| Largest single file > 444,179 B (pinned budget) | `asset-weight` finding naming the file + bytes |
| Unreferenced file outside the pinned set | `asset-orphan` finding naming path + bytes |
| Pinned unreferenced file becomes referenced | `asset-orphan` stale-pin finding (update the pin in the same change) |
| CSS `url()`/`@import`, meta, `srcset`/`poster`, inline-style, web-manifest, or robots reference resolves to no file | `asset-weight` referenced-missing finding (path part only, query stripped) |
| HTML `href`/`src`, sitemap, precache, or SHA256SUMS reference to a missing file | Already named by `internal-link` / `sitemap` / `sw-precache` / `sha256sums`; not duplicated here |

Budgets are zero-headroom ceilings at the measured values: any
growth fails until a deliberate re-pin (constants + exact test
pins + this doc, same change, with the reason recorded) lands.
Never raise a ceiling just to make the audit pass. Shrinkage is
not a gate failure — removing weight is good — but the exact
totals, counts, and unreferenced set are pinned in
`tests/a92-asset-audit.test.js`, so silently deleting even a
pinned orphan fails the suite and forces a deliberate pin
update. Precached count/bytes (55 files, 1,973,816 B after RSI Step 1) are
reported and exact-pinned in the test; the precache list itself
stays exact-checked by the existing `sw-precache` check.

Mutation coverage (`tests/a92-asset-audit.test.js`, temp fixture
trees only, real `site/` never mutated): seeded oversized
referenced file, seeded over-total tree, seeded new orphan,
removal of an HTML-referenced asset, removal of CSS-only,
meta-only, and web-manifest-only referenced files, dropping the
JS literal that references a file, pinned-orphan present vs
relinked (stale pin), and findings never echoing file contents.
The pre-existing A62/A87 fixtures pass unchanged: their
`assets/aci.js` is manifest-pinned and `sw.js`/`sitemap.xml` are
entrypoints, so they carry no orphans.

## Limits

- Static/regex inventory. JS extraction is mark-only: a path-like
  string literal that resolves (relative to the script, the site
  root, or the parent directory) marks its target referenced;
  unresolved JS strings are never findings because page-relative
  bases are ambiguous. Runtime-concatenated paths can be missed
  (a live file could look orphaned and need pinning with its
  reason), and a literal that merely mentions a path can
  over-mark. A41 covers JS-constructed URLs.
- An extensionless HTML reference marks the `<name>.html`
  candidate first (`resolveLocal` order); a directory twin needs
  its own reference or sitemap entry to count as referenced.
- Fragment (`#id`) targets are not checked. External references
  are classified and never fetched. Byte counts are on-disk,
  uncompressed; wire weight (gzip/brotli, caching) is not
  measured — see A45 for page-weight budgets.
- Same-model tooling and tests are not independent verification;
  integration is not intelligence. Gate B remains FAIL/BLOCKED.

## Run / undo

```
node tools/release-audit.js          # human summary, exit 0/1/2
node tools/release-audit.js --json   # + per-file assets inventory
node --test tests/a92-asset-audit.test.js
```

Undo: revert the A92 commit on `milestone/a92-asset-audit`
(tool, tests, and this doc); no site bytes, grader, cache
version, or production state are involved.

## Re-pin 2026-12-28 (RSI Step 1, not deployed)

RSI Step 1 (honesty/reliability: supplied-label verdict demotion,
storage corrupt!=empty/CAS/quarantine/backup closure) changed
shipped JS/HTML/SW bytes with no file added or removed: still
156 files, total 7,368,351 -> **7,452,278 bytes** (+83,927),
precached 55 files 1,889,891 -> 1,973,816 bytes, largest file
unchanged (444,179). `ASSET_TOTAL_BUDGET_BYTES` in
tools/release-audit.js and the exact pins in
tests/a92-asset-audit.test.js were re-pinned to the new exact
measured total (zero headroom kept). The measured table above is
the original A92 snapshot and is kept as history.

## Re-pin 2026-12-28 (Step 1 reconciliation, not deployed)

Recon A/B/C merged plus integrator follow-ups changed shipped
JS/SW bytes with no file added or removed: still 156 files,
total 7,452,278 -> **7,473,943 bytes** (+21,665), precached
55 files 1,973,816 -> 1,995,467 bytes, largest file unchanged
(444,179). `ASSET_TOTAL_BUDGET_BYTES` and the exact pins were
re-pinned to the new exact measured total (zero headroom kept).

## Re-pin 2026-12-28 (adversarial-review caps, not deployed)

Fake-verified path caps in aci.js / native-intelligence(-ui).js /
resilience.js plus SW cache rsi1-v3 changed shipped JS/SW bytes
with no file added or removed: still 156 files, total
7,473,943 -> **7,478,179 bytes** (+4,236), precached 55 files
1,995,467 -> 1,999,703 bytes, largest file unchanged (444,179).
`ASSET_TOTAL_BUDGET_BYTES` and the exact pins were re-pinned to
the new exact measured total (zero headroom kept).

## Re-pin 2026-12-28 (Step 2 Lesson Loop v1, not deployed)

CLR operational lesson loop plus hardened CLR writer
(resilience.js, intelligence.js operation hook, atomic-store /
stewardship CLR quarantine inventory) and SW cache `step2-v1`
changed shipped JS/SW bytes with no file added or removed under
`site/`: still 156 files, total 7,478,179 -> **7,539,499 bytes**
(+61,320), precached 55 files 1,999,703 -> 2,061,024 bytes,
largest file unchanged (444,179). `ASSET_TOTAL_BUDGET_BYTES` and
the exact pins were re-pinned to the new exact measured total
(zero headroom kept). Synthetic mechanism only; no rating change.

## Re-pin 2026-12-28 (Step 2 review-blocker fixes, not deployed)

Exact-pin/rival-validation, mechanism-token evidence, sticky
disposition and candidate-gating fixes in resilience.js /
intelligence.js plus SW cache `step2-v2` changed shipped JS/SW
bytes with no file added or removed under `site/`: still 156
files, total 7,539,499 -> **7,549,116 bytes** (+9,617),
precached 55 files 2,061,024 -> 2,070,632 bytes, largest file
unchanged (444,179). `ASSET_TOTAL_BUDGET_BYTES` and the exact
pins were re-pinned to the new exact measured total (zero
headroom kept). Synthetic mechanism only; no rating change.

## Re-pin 2026-12-28 (Step 2 final-verification fixes, not deployed)

Evidence-token downgrade, evaluation thresholds, application
idempotency/dedupe, orphan/timestamp import validation and the
CLR redundant sentinel in resilience.js / intelligence.js /
atomic-store.js / stewardship.js plus SW cache `step2-v3`
changed shipped JS/SW bytes with no file added or removed under
`site/`: still 156 files, total 7,549,116 -> **7,571,966 bytes**
(+22,850), precached 55 files 2,070,632 -> 2,093,478 bytes,
largest file unchanged (444,179). `ASSET_TOTAL_BUDGET_BYTES` and
the exact pins were re-pinned to the new exact measured total
(zero headroom kept). Synthetic mechanism only; no rating change.

## Re-pin 2026-12-28 (Step 2 P1/P2/P3 blocking-defect fixes, not deployed)

Fail-closed ACI hook, retention recompute and import-disclosure
fixes in resilience.js / intelligence.js plus SW cache
`step2-v4` changed shipped JS/SW bytes with no file added or
removed under `site/`: still 156 files, total 7,571,966 ->
**7,590,920 bytes** (+18,954), precached 55 files 2,093,478 ->
2,112,426 bytes, largest file unchanged (444,179).
`ASSET_TOTAL_BUDGET_BYTES` and the exact pins were re-pinned to
the new exact measured total (zero headroom kept). Synthetic
mechanism only; no rating change.

## Re-pin 2026-12-29 (F1 historical lesson collision repair, not deployed)

Canonical historical lesson restoration in `resilience.js` adds 3,437 bytes with no file added or removed under `site/`: still 156 files, total 7,590,920 -> **7,594,357 bytes** (+3,437), precached 55 files 2,112,426 -> **2,115,863 bytes** (+3,437), largest file unchanged (444,179). `ASSET_TOTAL_BUDGET_BYTES`, the SHA-256 manifest and the service-worker precache/cache-version pins were updated together; zero headroom remains. Targeted regression tests are synthetic mechanism checks only; no rating change, merge, deploy or publication.

## Re-measure 2026-12-29 (scanner-history integrity)

The scanner-history repair adds 7,312 net bytes to the prior F1-pinned site tree (console.js 42,581 bytes after requiring CAS for quarantine writes). The exact inventory is now 156 files / 7,601,669 shipped bytes; 55 precached files / 2,123,175 bytes; the largest asset is unchanged. The asset ceiling and A92 exact pins are updated to the measured totals, not raised beyond the measured total. The service-worker version is step2-v6 because a precached shell asset changed.

## Final CAS-only scanner-history inventory 2026-12-29

The scanner quarantine allocator now uses bounded atomic compare-and-swap instead of enumerating `localStorage`. The shipped source tree is 156 files / **7,601,302 bytes**; the 55-file service-worker precache is **2,122,808 bytes**. The scanner asset is 42,175 bytes. This is 367 bytes below the preceding inventory. `ASSET_TOTAL_BUDGET_BYTES`, A92, A50, and A90 pins were updated to the exact measured source. The service-worker version remains `step2-v6`; this is a source correction within the same cache version only if the current release has not shipped. Production is unchanged.
