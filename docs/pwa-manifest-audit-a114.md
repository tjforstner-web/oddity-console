# A114 — PWA / web-app-manifest + installability static audit in the release gate

Status: milestone branch only
(`milestone/a114-pwa-manifest-audit`, from `1acb18b`).
Not merged, not deployed, not published. Rating stays
3.8/5 (frozen); this is integration/mechanism work, not
intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.
Physical installability remains owner item A8, unproven.

## What was added

- `tools/pwa-manifest-audit.js` — deterministic, offline,
  pure-Node, read-only audit over `site/`: manifest
  inventory (by filename and by `rel=manifest` link),
  manifest member validation, and the icon/theme surface
  that exists today. Runnable standalone
  (`node tools/pwa-manifest-audit.js [--root DIR] [--json]`,
  exit 0 clean / 1 findings / 2 usage error). It reuses
  A110's page scanner, CSP parser and reference
  classifier, A104's strict JSON parser (duplicate keys
  are defects, not last-wins), and A106's media dimension
  reader.
- `tools/release-audit.js` — wired in as the
  `pwa-manifest` check with a summary line, following the
  A100/A102/A104/A106/A108/A110/A112 pattern. Findings
  carry path + rule + counts only; manifest values, URLs
  and colours are never echoed.
- `tests/a114-pwa-manifest-audit.test.js` — real-tree
  pins plus seeded mutation tests (temp fixture trees);
  every one of the 58 rules is caught by name with exact
  counts. The real `site/` is never mutated by tests.
- `tests/a92-asset-audit.test.js` — its synthetic fixture
  manifest was brought up to the new gate (complete valid
  manifest with real 192/512 PNG icons at their declared
  sizes), not weakened; the fixture previously shipped a
  two-member manifest with a 1×1 icon declaring 192×192.
- `tests/a96-meta-audit.test.js` — its compiled-legacy
  fixture pages now carry the exact A114 pinned shape
  (apple title/status metas, no apple-touch-icon), the
  same way they already carry the A87/A108/A110 pins.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No compiled
  file was hand-edited; no Barrow reference added.

## Why

A92 marks web-manifest `start_url`/icon references for
its referenced/orphan split and names an unparseable
manifest, but validates no member. A96 owns
title/description/og/twitter meta, not `theme-color` or
the `apple-mobile-web-app-*` family. A106 owns media
magic/structure/dimensions, not whether a declared icon
size matches the image it points at. A37/A40 pin the
exact CSP text (`manifest-src 'none'` today) but derive
no consequence from it. So a manifest shipped tomorrow
with a missing name, a `start_url` escaping the deployed
`/oddity-console/` base or sitting outside its scope, a
`display=browser` non-installable declaration, a
malformed theme/background colour, an icon whose
declared sizes lie about its pixels, a purpose typo, an
external or `javascript:`/`data:` URL member, or a
`rel=manifest` link the page CSP blocks would ship
green — as would theme-color or apple-touch-icon drift
between pages. A114 owns exactly that surface.

## Measured real tree (1acb18b): no manifest, pinned

**No web app manifest is shipped.** 0 manifest files (no
`.webmanifest`, no `manifest.json`, no `*manifest*.json`),
0 `rel=manifest` links on 21 pages, and
`manifest-src 'none'` in the CSP meta of all 21 pages.
The `images/icon-192.png` variant is pinned unreferenced
in A92 as "icon variant, no web manifest shipped". That
absence is a deliberate known state, pinned explicitly
as `PINNED_MANIFEST_ABSENCE` in the tool and surfaced in
every summary/CLI line as `pwaManifestAbsentPinned=1` —
never a silent pass. Adopting a manifest is a reviewed
change: the file must be linked from a page, satisfy
every member rule, the linking pages' CSP must stop
blocking it (`manifest-csp-blocked`), and the real-tree
pins in the A114 tests must be updated in the same
change. An unlinked manifest file, or a link to a
missing/external/scheme target, fails closed today.

What does exist is checked as shipped:

| Measure | Count |
|---|---|
| HTML pages | 21 |
| Manifest files / links / absence pinned | 0 / 0 / 1 |
| CSP `manifest-src` none/self/other pages | 21 / 0 / 0 |
| Icon links (rel=icon / apple-touch / mask) | 36 (28 / 8 / 0) on 20 pages |
| Distinct resolved icon targets | 5 |
| Declared icon sizes, all matching actual pixels | 8 (32×32 PNG) |
| Apple-touch icons | 8, all one 180×180 PNG target |
| Theme-color metas / pages / distinct values | 12 / 12 / 2 |
| Theme minority pages (pinned hand-written) | 3 (home, domains/, domains/crypto/) |
| Icon-without-theme / theme-without-icon pages | 8 / 0 |
| Apple title / status-bar / capable metas | 7 / 7 / 0 |
| Mobile capable / msapplication metas | 0 / 0 |
| Known-legacy pinned occurrences | 7 |

The theme-color split is modal value on 9 pages (seven
compiled legacy pages plus `intelligence/` and
`research/`) and a minority value on the 3 pinned
hand-written pages. A page joining the minority without
a pin, or introducing a third value, is a
`theme-color-inconsistent` finding; shrinkage of the
pinned split is caught by the exact real-tree counts in
the tests (the pinned pages are hand-written paths that
synthetic fixtures also use, so absence of the shape in
a fixture cannot stale-trip the gate — the test counts
keep that tolerance honest).

The seven compiled legacy pages carry
`apple-mobile-web-app-title` + `-status-bar-style` metas
but no apple-touch-icon. That shape is pinned exactly
in `KNOWN_LEGACY` as `apple-meta-without-icon` (1 per
page), never hand-edited; growth, shrinkage, or a fix
without a pin update is a stale-pin finding, and a
pinned page absent from the tree does not trip its pin
(synthetic fixtures), with the tests asserting every
pinned page exists in the real tree. No hand-written
defect requiring a `site/` change was found — the
partial icon/theme coverage (8 pages icon-without-theme,
the scanner stub with neither) is the measured known
state pinned by counts, and adding metas would change
browser-chrome appearance and precache hashes for no
installability gain while no manifest ships — so no
source fix was made.

## Manifest policy if one is ever shipped

Fail-closed and deliberately stricter than the spec
minimum, so adoption is one reviewed decision: `name`
and `short_name` both present (trimmed 1–100 / 1–30);
`start_url` present, resolving inside the deployed base
to a shipped page (exact / `.html` / `/index.html`);
`scope` (or the `start_url` directory default)
containing `start_url`; `display` present and
installable (`standalone`/`minimal-ui`/`fullscreen`;
`browser` is named separately as not-installable);
`theme_color` and `background_color` both present and
valid CSS colours (hex/rgb/hsl/named shape); `icons`
present with at least one raster icon actually covering
192×192 and one covering 512×512 (purpose
`any`/`maskable`; monochrome and SVG do not count);
every URL member local under `/oddity-console/` —
`related_applications` store URLs are the one documented
external exception, dangerous schemes fail everywhere;
unknown top-level members fail until classified in the
tool; a linking page's theme-color meta must agree with
`theme_color`; declared icon/screenshot sizes must match
actual image dimensions (raster exact, ICO declared size
must be an ICO entry, SVG `any` or its viewBox size).

## Rules

58 named rules, grouped: manifest link classes
(external/scheme/unresolved/duplicate), `manifest-unlinked`,
`manifest-csp-blocked`, JSON shape (invalid/duplicate-key/
unknown-member/member-type), name/short_name/start_url/
scope/id shape, URL classes (external/scheme/escapes-base/
invalid/unresolved/outside-scope), display
(invalid/not-installable/override-invalid), colour
(`manifest-color-invalid`, theme-meta mismatch), icons
(invalid/entry/sizes/purpose/type/type-mismatch/format/
unresolved/size-mismatch/coverage), theme-color
(invalid/duplicate/inconsistent), icon links
(external/scheme/unresolved/sizes/size-mismatch/type/
type-mismatch/format/duplicate), apple-touch
(format/size-invalid/inconsistent), apple metas
(invalid/without-icon), capable metas
(invalid/incoherent), `mask-icon-invalid`, and
msapplication (invalid/unresolved). Full rule text is in
the tool header.

## Limits

Static only: no browser ran, so install prompts,
maskable cropping, splash rendering and physical-device
behaviour (owner item A8) are unproven — and with no
manifest shipped the site is **not installable as a PWA
today**; this audit does not claim otherwise. Colour
validation is shape-only (hex/rgb/hsl/named;
lab/oklch/`color()` fail closed until classified), and
named-colour equivalence is string-normalized only
(`red` vs `#ff0000` read as different values). Icon
dimensions come from A106 header parsing; pixel data is
never decoded and SVG size truth is its viewBox. Exotic
manifest members (widgets, translations,
scope_extensions) are container-checked only. Meta/link
tags injected by JS or served via response headers are
invisible. Integration is not intelligence; no rating
claim follows.

## Undo

Revert the milestone commit (or drop the branch). The
change is additive tooling plus release-gate wiring and
one synthetic-fixture upgrade in the A92 tests; no
`site/` file, frozen grader, or production state is
touched, so undo has no shipped-byte consequences.
