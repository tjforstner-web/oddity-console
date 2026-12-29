# A108 — Text-file encoding audit in the release gate

Status: milestone branch only (`milestone/a108-text-encoding`,
from `966fdf9`). Not merged, not deployed, not published.
Rating stays 3.8/5 (frozen); this is integration/mechanism
work, not intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.

## What was added

- `tools/text-encoding-audit.js` — deterministic, offline,
  pure-Node, read-only audit over every shipped text file
  under `site/`. Runnable standalone
  (`node tools/text-encoding-audit.js [--root DIR] [--json]`,
  exit 0 clean / 1 findings / 2 usage error).
- `tools/release-audit.js` — wired in as the `text-encoding`
  check with a summary line, following the
  A87/A100/A102/A104/A106 pattern. Findings carry path +
  rule + counts only; file content is never echoed (a
  shipped string literal could carry a secret).
- `tests/a108-text-encoding-audit.test.js` — real-tree pins
  plus seeded mutation tests (tree-level on temp fixtures,
  rule-level in memory); every rule is caught by name with
  exact counts. The real `site/` is never mutated by tests.
- One existing fixture updated because the gate now
  legitimately enforces the pinned legacy state: the A96
  synthetic compiled-legacy pages were newline-terminated,
  unlike the real compiled pages, and now omit the final
  newline to match the A108 known-legacy pin. No assertion
  was weakened.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No compiled
  file was hand-edited; no Barrow reference added.

## Why

Every other gate audit decodes shipped text as a UTF-8
string (`readFileSync(..., "utf8")`), which silently
replaces invalid UTF-8 with U+FFFD, strips a BOM, and is
blind to line-ending mixture, a missing final newline,
and NUL/control bytes. That whole defect class was
invisible to the gate. A104 owns JSON shape, A100 HTML
structure, A102 CSS tokens, A106 media magic/structure;
A108 owns byte-level text encoding only.

## Scope

Text extensions: `.html .css .js .json .txt .xml .svg
.md .webmanifest`, plus the extensionless `.nojekyll`
platform marker. Binary media/fonts/archives are excluded
by extension (`.jpg .jpeg .png .gif .webp .ico .avif
.mp4 .m4v .mov .webm .woff .woff2 .ttf .otf .eot .pdf
.zip .gz .wasm`) and tallied, never decoded as text.
Binary magic under a text extension is a finding and the
file is not audited further as text. Any other extension,
or an extensionless file other than `.nojekyll`, fails
closed as `unknown-extension` until classified in the
tool, so a new shipped file type cannot slip past
unexamined (the A104 unknown-JSON pattern).

## Rules

`inventory` (no text files / unreadable),
`unknown-extension`, `binary-magic` (PNG/JPEG/GIF/WebP/
ICO/WOFF/WOFF2/TTF/OTF/PDF/ZIP/gzip/wasm/BMFF/WebM/ELF
magic under a text extension), `bom` (UTF-8/16/32
byte-order mark at offset 0; a UTF-16/32 BOM ends the
audit of that file, a UTF-8 BOM is counted and the rest
is still audited), `invalid-utf8` (strict RFC 3629:
stray/truncated continuation, overlong form, surrogate
code point, above U+10FFFF, invalid lead; count =
invalid sequences, one-byte resync), `mixed-line-endings`
(CRLF and bare LF in one file; count = minority-style
endings; a uniformly CRLF file passes and is tallied),
`bare-cr` (CR not followed by LF), `missing-final-newline`
(non-empty file not ending in LF; empty files tallied,
not flagged), `nul-byte`, and `control-byte` (C0 controls
except tab/LF/CR, plus DEL).

## Measured real tree (966fdf9)

112 text files, 4,066,778 bytes: 21 HTML, 63 JS, 11 CSS,
11 SVG, 3 JSON, 1 TXT, 1 XML, 0 MD, 0 webmanifest, 1
`.nojekyll` marker. 44 binary files excluded by extension
(15 JPEG, 6 PNG, 23 WOFF2); text + excluded accounts for
all 156 shipped files A92 inventories. Every text file is
valid UTF-8 with no BOM, no NUL/control bytes, and no
bare CR. Line endings: 95 files LF-only, 0 CRLF-only, 17
with no line endings at all (single-line compiled files).
`.nojekyll` is empty (0 bytes), the conventional marker.

One defect class found and pinned, not fixed:
`missing-final-newline` in 18 files — the seven compiled
legacy SSR pages (`annexation/`, `disclosure/`, `faq/`,
`gallery/`, `log/`, `projects/`, `story/`), ten compiled
hashed JS bundles under `assets/` (the compiled CSS
bundle is clean), and `research/data/seed.json`. The
compiled files are build output with no source in this
repo and are never hand-edited. `seed.json` is a research
data payload whose generated `seed.js` twin is
newline-terminated; appending one byte would cascade
into the A92 zero-headroom byte budget and the A104 byte
pins for no functional gain in an audit milestone. All 18
are pinned exactly (path + rule + count 1) in the tool:
growth, shrinkage, or a fix without a pin update is a
stale-pin finding, so fixing any of them stays a
deliberate decision with its re-pins. No hand-written
source defect was found, so no source fix was made.

## Limits

Byte-level checks only. Valid UTF-8 that is semantically
wrong — mojibake double-encoding, a wrong declared
charset, C1 controls (U+0080–U+009F) encoded as valid
UTF-8, noncharacters, unpaired surrogates in JS string
escapes — passes; declared-charset vs actual encoding is
not compared. Binary exclusion trusts the extension and
magic tables: a binary format with no listed magic under
a text extension is caught only insofar as its bytes are
invalid UTF-8 or carry NUL/control bytes. A uniformly
CRLF file passes by design (the rule is mixture within a
file); the shipped tree is LF-only and the summary
tallies CRLF files so a drift is visible. Rendering and
physical-device display are owner item A8. Integration
is not intelligence; no rating claim follows.

## Undo

Revert the milestone commit (or drop the branch). The
change is additive tooling plus one fixture byte-shape
alignment; no `site/` file, frozen grader, or production
state is touched, so undo has no shipped-byte
consequences.

## Re-measure 2026-12-29 (F1 resilience hardening)

The F1 historical-lesson collision repair adds 3,437 bytes to the shipped JavaScript source. The exact text inventory is now 4,292,784 bytes (previous pin 4,289,347); file counts and encoding classifications are unchanged. No text encoding defect was found; the updated byte pin is measurement-only.

## Re-measure 2026-12-29 (scanner-history integrity)

The scanner history quarantine and CAS safeguards change the text inventory by a net +7,312 bytes from the F1 pin. Exact text bytes are 4,300,096; file counts and encoding classifications remain unchanged. The byte pin is measurement-only and does not claim a capability improvement.

## Final CAS-only scanner-history inventory 2026-12-29

Exact text inventory is **4,299,729 bytes** after the CAS-only scanner-history allocator removed the previous enumeration loop. File counts and encoding classifications remain unchanged. This is a measured inventory adjustment, not an improvement claim.
