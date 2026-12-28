# A106 — Image/media asset audit in the release gate

Status: milestone branch only (`milestone/a106-media-audit`,
from `63b8941`). Not merged, not deployed, not published.
Rating stays 3.8/5 (frozen); this is integration/mechanism
work, not intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.

## What was added

- `tools/media-asset-audit.js` — deterministic, offline,
  pure-Node, read-only audit over every media file under
  `site/` (png/jpg/jpeg/gif/webp/svg/ico/avif/mp4/m4v/mov/
  webm). Runnable standalone
  (`node tools/media-asset-audit.js [--root DIR] [--json]`,
  exit 0 clean / 1 findings / 2 usage error).
- `tools/release-audit.js` — wired in as the `media-asset`
  check with a summary line, following the
  A87/A100/A102/A104 pattern, running after A92 so the
  referenced/unreferenced split is A92's classification
  tallied for the media subset (never a second reference
  scan; orphan findings stay A92's `asset-orphan` alone).
  Findings carry path + rule + counts only; attribute
  values and URLs are never echoed.
- `tests/a106-media-audit.test.js` — real-tree pins plus
  seeded mutation tests (tree-level on temp fixtures,
  rule-level in memory); every rule is caught by name. The
  real `site/` is never mutated by tests.
- Nine existing fixture trees updated because the gate now
  legitimately enforces media validity: a62/a87/a94/a96/
  a98/a100/a102/a104 fixtures had no media file at all
  (inventory anti-vacuity) and now carry one valid,
  JS-referenced `favicon.svg`; the a92 fixture's filler
  bytes (`Buffer.alloc` under `.jpg`/`.png`, a self-closing
  `<svg/>`) are now valid minimal JPEG/PNG/SVG bytes. No
  assertion was weakened.
- Zero `site/` bytes changed, so no CACHE_VERSION bump /
  hash-pin update was required. No compiled bundle was
  hand-edited; no Barrow reference added.

## Rules

`inventory` (no media files / unreadable), `zero-byte`,
`format-mismatch` (magic bytes vs extension, including a
media magic hiding under a non-media extension),
`truncated` (PNG chunk overrun/missing IEND, JPEG segment
overrun/no SOF/no EOI, GIF missing trailer, WebP RIFF size
past EOF, ICO entry overrun, BMFF box overrun/missing
ftyp, WebM missing DocType, SVG missing root/close),
`checksum-invalid` (PNG chunk CRC), `trailing-data` (bytes
after PNG IEND / JPEG EOI; count = bytes),
`dimension-invalid` (header dimensions missing, zero, or
> 100000 px; parsed from PNG IHDR, JPEG SOF, GIF header,
WebP VP8X/VP8L/VP8, ICO entries, SVG viewBox-or-size,
AVIF ispe), and SVG inertness: `svg-script`,
`svg-event-handler`, `svg-foreign-object`, `svg-doctype`
(DOCTYPE/ENTITY), `svg-javascript-href` (entity/whitespace
normalized), `svg-external-ref` (any href/src/style url()
that is not a `#fragment` or embedded data:image — local
files included, shipped SVG must be self-contained), and
`svg-embedded-data` (data: payload not a base64
data:image/(png|jpeg|gif|webp) whose decoded magic matches
the declared type).

## Measured real tree (63b8941)

32 media files, 3,556,366 bytes: 15 JPEG, 11 SVG, 6 PNG;
0 GIF/WebP/ICO/AVIF/MP4/WebM. All magic-matched, header
dimensions parsed 32/32, largest 444,179 bytes
(`images/annexation-error-002.jpg`, also A92's largest
shipped file). 8 embedded data:image payloads in SVG
(6 JPEG + 2 PNG wrappers under `media/` and
`research/media/`), all magic-matched. 3 duplicate-content
files (the `research/media/` copies of favicon/mark/
gold-mask). Referenced/unreferenced per A92: 26/6, all 6
unreferenced in A92's pinned set (apexvoidx-hero,
favicon-16, icon-192, og-stillcomp, stillcomp-avatar,
stillcomp-banner) — consistent, no new orphan claim.

One real defect class found and pinned, not fixed: two
JPEGs carry space (0x20) padding after EOI —
`images/apexvoidx-avatar.jpg` 2,764 bytes and
`images/stillcomp-avatar.jpg` 3,848 bytes (6,612 total).
Decoders ignore trailing padding, but trailing bytes are
exactly the polyglot/smuggling shape this audit names, and
the binaries are owner media assets rather than
hand-written source to rewrite in an audit milestone. They
are pinned exactly as known-legacy in the tool: growth,
shrinkage, or trimming without a pin update is a finding,
so the trim remains a deliberate owner decision. No other
defect was found in hand-written or compiled-referenced
media, so no source fix and no further pins were needed.

## Limits

Static header/structure checks only: pixel/scan data is
never decoded, so a valid header over corrupt image data
passes; rendering, colour, animation, and physical-device
display are owner item A8, unverified here. SVG checks are
tag-scoped regex, not an XML parser — a payload split
across entity-encoded tag syntax evades them (CSP
`img-src 'self'` is the runtime backstop, and `<img>`-loaded
SVG cannot script). Dimensions are header claims, not
rendered sizes. MP4/WebM carry no dimension parse (no such
files ship; AVIF ispe is parsed). Standalone runs report
the referenced split as unknown rather than re-deriving
A92's classification. Integration is not intelligence; no
rating claim follows.

## Undo

Revert the milestone commit (or drop the branch). The
change is additive tooling plus fixture media bytes; no
`site/` file, frozen grader, or production state is
touched, so undo has no shipped-byte consequences.
