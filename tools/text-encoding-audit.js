"use strict";
/* ApexVoidX A108: text-file encoding audit over site/.
 *
 * Deterministic, offline, pure-Node, read-only. Wired into
 * tools/release-audit.js as the `text-encoding` check and
 * runnable standalone, the same integration shape as the
 * A87/A100/A102/A104/A106 audits. Fail-closed: every rule
 * below produces a named finding with a count; findings
 * carry path + rule name + counts only, never file content
 * or values (a shipped text file could carry a secret in a
 * string literal, and an encoding finding must not echo it).
 *
 * Coverage was checked against the existing gate first.
 * Other audits read shipped text as decoded strings
 * (readFileSync utf8), which silently replaces invalid
 * UTF-8 with U+FFFD, strips a BOM, and is blind to line-
 * ending mixture, a missing final newline, and NUL/control
 * bytes — so none of them can see the defect class this
 * audit names. A104 owns JSON syntax/shape, A100 HTML
 * structure, A102 CSS tokens, A106 media magic/structure
 * (including media magic under a non-media extension);
 * A108 owns the byte-level encoding of shipped text only
 * and does not re-derive any of those classifications.
 *
 * Scope: files under site/ with a text extension
 * (.html .css .js .json .txt .xml .svg .md .webmanifest)
 * plus the extensionless platform marker .nojekyll.
 * Binary media/font/archive files are excluded by
 * extension (.jpg .jpeg .png .gif .webp .ico .avif .mp4
 * .m4v .mov .webm .woff .woff2 .ttf .otf .eot .pdf .zip
 * .gz .wasm) and tallied, never decoded as text. Binary
 * magic bytes under a text extension are a finding
 * (binary-magic) and the rest of that file is not audited
 * as text. Any other extension, or an extensionless file
 * other than .nojekyll, fails closed as unknown-extension
 * until classified here, so a new shipped file type can
 * never slip past the gate unexamined (the A104
 * unknown-JSON pattern).
 *
 * Measured on the 966fdf9 tree: 112 text files,
 * 4,066,778 bytes (21 html, 63 js, 11 css, 11 svg, 3 json,
 * 1 txt, 1 xml, 0 md, 0 webmanifest, 1 .nojekyll);
 * 44 binary files excluded by extension (15 jpg, 6 png,
 * 23 woff2). Every text file is valid UTF-8 with no BOM,
 * no NUL/control bytes, and no bare CR; line endings are
 * LF-only wherever a file has line endings at all. The
 * one defect class found is missing-final-newline, 18
 * files, all pinned exactly below as known-legacy and
 * none hand-edited: the seven compiled legacy SSR pages
 * and ten compiled hashed JS bundles (build output with
 * no source in this repo; the compiled CSS bundle is
 * clean), plus research/data/seed.json, a research data
 * payload whose generated seed.js twin is newline-
 * terminated — appending one byte there would cascade
 * into the A92 zero-headroom byte budget and the A104
 * byte pins for no functional gain in an audit milestone,
 * so it is pinned and the fix stays a deliberate decision
 * with its re-pins. .nojekyll is empty (0 bytes), the
 * conventional platform marker; an empty file has no line
 * to terminate and is tallied, not flagged. Zero site/
 * bytes changed, so no CACHE_VERSION bump (A90) and no
 * hash-pin update was required.
 *
 * Rules (count = defects of that class in the file):
 *   inventory            no text files under site/, or an
 *                        unreadable text file.
 *   unknown-extension    extension neither text nor known
 *                        binary (extensionless files other
 *                        than .nojekyll included).
 *   binary-magic         binary format magic (PNG/JPEG/
 *                        GIF/WebP/ICO/WOFF/WOFF2/TTF/OTF/
 *                        PDF/ZIP/gzip/wasm/MP4/WebM/ELF)
 *                        under a text extension; the file
 *                        is not audited further as text.
 *   bom                  a byte-order mark at offset 0:
 *                        UTF-8 (EF BB BF), UTF-16LE/BE, or
 *                        UTF-32LE/BE. A UTF-16/32 BOM means
 *                        the file is not UTF-8 text at
 *                        all, so it is not audited further;
 *                        a UTF-8 BOM is counted and the
 *                        remaining bytes are still audited.
 *   invalid-utf8         byte sequences that are not
 *                        well-formed UTF-8 (stray or
 *                        truncated continuation, overlong
 *                        form, UTF-16 surrogate code point,
 *                        code point above U+10FFFF, invalid
 *                        lead byte). Count = invalid
 *                        sequences, resynchronizing one
 *                        byte at a time.
 *   mixed-line-endings   more than one line-ending style
 *                        (CRLF vs bare LF) in one file.
 *                        Count = endings in the minority
 *                        style. A uniformly CRLF file
 *                        passes (tallied); the shipped tree
 *                        is LF-only.
 *   bare-cr              a CR not followed by LF (old-Mac
 *                        ending or stray carriage return).
 *   missing-final-newline
 *                        a non-empty file whose last byte
 *                        is not LF. Empty files are
 *                        tallied, not flagged.
 *   nul-byte             NUL (0x00) bytes.
 *   control-byte         C0 control bytes other than tab,
 *                        LF, and CR, plus DEL (0x7F).
 *
 * Limits: byte-level checks only. Valid UTF-8 that is
 * semantically wrong (mojibake double-encoding, wrong
 * charset declaration, C1 controls U+0080-U+009F encoded
 * as valid UTF-8, noncharacters, unpaired surrogates in
 * JS string escapes) passes; declared-charset vs actual
 * encoding is not compared. Binary exclusion trusts the
 * extension list above plus the magic table — a binary
 * format with no listed magic under a text extension is
 * caught only insofar as its bytes are invalid UTF-8 or
 * carry NUL/control bytes. Rendering and physical-device
 * display are owner item A8. Same-model tooling is not
 * independent verification; integration is not
 * intelligence; no rating claim follows.
 *
 * Usage:
 *   node tools/text-encoding-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditTree } =
 *   require("./tools/text-encoding-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");

const TEXT_EXTS = new Set([
  ".html", ".css", ".js", ".json", ".txt", ".xml", ".svg",
  ".md", ".webmanifest",
]);
const BINARY_EXTS = new Set([
  ".jpg", ".jpeg", ".png", ".gif", ".webp", ".ico", ".avif",
  ".mp4", ".m4v", ".mov", ".webm", ".woff", ".woff2",
  ".ttf", ".otf", ".eot", ".pdf", ".zip", ".gz", ".wasm",
]);
/* Extensionless platform marker (GitHub Pages), empty by
 * convention. Any other extensionless shipped file fails
 * closed as unknown-extension. */
const MARKER_FILES = new Set([".nojekyll"]);

const RULES = [
  "unknown-extension", "binary-magic", "bom", "invalid-utf8",
  "mixed-line-endings", "bare-cr", "missing-final-newline",
  "nul-byte", "control-byte",
];

/* Known-legacy pins, measured on the 966fdf9 tree: exact
 * path + rule + count. The seven compiled legacy SSR
 * pages and ten compiled hashed JS bundles are build
 * output with no source in this repo and are never
 * hand-edited; seed.json is a research data payload (see
 * header). Growth, shrinkage, or a fix without a pin
 * update is a stale-pin finding, so the set cannot drift
 * silently either way. A pinned file absent from the tree
 * does not trip its pin (synthetic fixtures); the A108
 * tests assert every pinned file exists in the real tree. */
const KNOWN_LEGACY = {
  "site/annexation/index.html": { "missing-final-newline": 1 },
  "site/assets/annexation-B9FQE13O.js":
    { "missing-final-newline": 1 },
  "site/assets/arrow-up-right-Ban7RtBT.js":
    { "missing-final-newline": 1 },
  "site/assets/disclosure-B7ZibRwB.js":
    { "missing-final-newline": 1 },
  "site/assets/faq-BAmowZNu.js": { "missing-final-newline": 1 },
  "site/assets/gallery-BByJKBHI.js":
    { "missing-final-newline": 1 },
  "site/assets/index-sRGY22oi.js":
    { "missing-final-newline": 1 },
  "site/assets/log-CVLDAvR9.js": { "missing-final-newline": 1 },
  "site/assets/projects-BQXQuhLU.js":
    { "missing-final-newline": 1 },
  "site/assets/routes-hR26UboD.js":
    { "missing-final-newline": 1 },
  "site/assets/story-CEDHvCQ7.js":
    { "missing-final-newline": 1 },
  "site/disclosure/index.html": { "missing-final-newline": 1 },
  "site/faq/index.html": { "missing-final-newline": 1 },
  "site/gallery/index.html": { "missing-final-newline": 1 },
  "site/log/index.html": { "missing-final-newline": 1 },
  "site/projects/index.html": { "missing-final-newline": 1 },
  "site/research/data/seed.json": { "missing-final-newline": 1 },
  "site/story/index.html": { "missing-final-newline": 1 },
};

/* Binary format magics. Returns a format name or null.
 * Deliberately no BMP ("BM" is plausible text) and no
 * bare-RIFF (only RIFF....WEBP/WAVE shapes are binary;
 * WAVE is not a shipped type, WebP is A106's). */
function detectBinaryMagic(buf) {
  const starts = (bytes, offset = 0) =>
    buf.length >= offset + bytes.length &&
    bytes.every((b, i) => buf[offset + i] === b);
  const ascii = (s, offset = 0) =>
    starts([...s].map((c) => c.charCodeAt(0)), offset);
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "png";
  if (starts([0xff, 0xd8, 0xff])) return "jpeg";
  if (ascii("GIF87a") || ascii("GIF89a")) return "gif";
  if (ascii("RIFF") && ascii("WEBP", 8)) return "webp";
  if (starts([0x00, 0x00, 0x01, 0x00])) return "ico";
  if (ascii("wOFF")) return "woff";
  if (ascii("wOF2")) return "woff2";
  if (starts([0x00, 0x01, 0x00, 0x00])) return "ttf";
  if (ascii("OTTO")) return "otf";
  if (ascii("%PDF-")) return "pdf";
  if (starts([0x50, 0x4b, 0x03, 0x04])) return "zip";
  if (starts([0x1f, 0x8b])) return "gzip";
  if (starts([0x00, 0x61, 0x73, 0x6d])) return "wasm";
  if (ascii("ftyp", 4)) return "bmff";
  if (starts([0x1a, 0x45, 0xdf, 0xa3])) return "webm";
  if (starts([0x7f, 0x45, 0x4c, 0x46])) return "elf";
  return null;
}

/* BOM kind at offset 0: "utf8", "utf16", "utf32", or null.
 * UTF-32 is tested before UTF-16 because the UTF-32LE BOM
 * starts with the UTF-16LE BOM bytes. */
function detectBom(buf) {
  if (buf.length >= 4 &&
      ((buf[0] === 0xff && buf[1] === 0xfe &&
        buf[2] === 0x00 && buf[3] === 0x00) ||
       (buf[0] === 0x00 && buf[1] === 0x00 &&
        buf[2] === 0xfe && buf[3] === 0xff)))
    return "utf32";
  if (buf.length >= 2 &&
      ((buf[0] === 0xff && buf[1] === 0xfe) ||
       (buf[0] === 0xfe && buf[1] === 0xff)))
    return "utf16";
  if (buf.length >= 3 &&
      buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf)
    return "utf8";
  return null;
}

/* Count invalid UTF-8 sequences in buf[start..]. Strict
 * RFC 3629: overlong forms, surrogates, and code points
 * above U+10FFFF are invalid. Resynchronizes one byte at
 * a time so the count is deterministic. */
function countInvalidUtf8(buf, start) {
  let invalid = 0;
  let i = start;
  const cont = (j) => j < buf.length &&
    buf[j] >= 0x80 && buf[j] <= 0xbf;
  while (i < buf.length) {
    const b = buf[i];
    if (b < 0x80) { i += 1; continue; }
    let len = 0;
    let min2 = 0x80;
    let max2 = 0xbf;
    if (b >= 0xc2 && b <= 0xdf) len = 2;
    else if (b === 0xe0) { len = 3; min2 = 0xa0; }
    else if (b >= 0xe1 && b <= 0xec) len = 3;
    else if (b === 0xed) { len = 3; max2 = 0x9f; }
    else if (b >= 0xee && b <= 0xef) len = 3;
    else if (b === 0xf0) { len = 4; min2 = 0x90; }
    else if (b >= 0xf1 && b <= 0xf3) len = 4;
    else if (b === 0xf4) { len = 4; max2 = 0x8f; }
    if (len === 0) { invalid += 1; i += 1; continue; }
    const second = i + 1 < buf.length ? buf[i + 1] : -1;
    let ok = second >= min2 && second <= max2;
    for (let j = 2; ok && j < len; j++) ok = cont(i + j);
    if (ok) i += len;
    else { invalid += 1; i += 1; }
  }
  return invalid;
}

/* Audit one text file's bytes. rel is the site-relative
 * path (used only for extension classification). Returns
 * { counts, violations: [{rule, count}] } with counts for
 * the summary tallies. Content is never returned. */
function auditTextBuffer(rel, buf) {
  const counts = {
    bytes: buf.length, empty: buf.length === 0 ? 1 : 0,
    crlf: 0, lf: 0, bareCr: 0,
  };
  const found = new Map();
  const hit = (rule, n) => {
    if (n > 0) found.set(rule, (found.get(rule) || 0) + n);
  };
  const finish = () => ({
    counts,
    violations: RULES.filter((r) => found.has(r))
      .map((rule) => ({ rule, count: found.get(rule) })),
  });

  if (detectBinaryMagic(buf) !== null) {
    hit("binary-magic", 1);
    return finish();
  }
  const bom = detectBom(buf);
  let start = 0;
  if (bom !== null) {
    hit("bom", 1);
    if (bom !== "utf8") return finish();
    start = 3;
  }
  hit("invalid-utf8", countInvalidUtf8(buf, start));

  let nul = 0;
  let control = 0;
  for (let i = start; i < buf.length; i++) {
    const b = buf[i];
    if (b === 0x00) nul += 1;
    else if ((b < 0x20 && b !== 0x09 && b !== 0x0a &&
              b !== 0x0d) || b === 0x7f)
      control += 1;
    if (b === 0x0d) {
      if (buf[i + 1] === 0x0a) { counts.crlf += 1; i += 1; }
      else counts.bareCr += 1;
    } else if (b === 0x0a) counts.lf += 1;
  }
  hit("nul-byte", nul);
  hit("control-byte", control);
  hit("bare-cr", counts.bareCr);
  if (counts.crlf > 0 && counts.lf > 0)
    hit("mixed-line-endings",
      Math.min(counts.crlf, counts.lf));
  if (buf.length > start && buf[buf.length - 1] !== 0x0a)
    hit("missing-final-newline", 1);
  return finish();
}

function applyKnownLegacy(sitePath, violations) {
  const pins = KNOWN_LEGACY[sitePath] || {};
  const observed = new Map(violations.map((v) => [v.rule, v.count]));
  const findings = [];
  let knownLegacy = 0;
  for (const rule of RULES) {
    const count = observed.get(rule) || 0;
    const pinned = pins[rule];
    if (pinned === undefined) {
      if (count > 0) findings.push({ rule, count });
    } else if (count === pinned) {
      knownLegacy += count;
    } else {
      findings.push({ rule, count, pinned });
    }
  }
  return { findings, knownLegacy };
}

function formatDetail(finding) {
  return "text-encoding/" + finding.rule + ": " + finding.count +
    " occurrence(s)" +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, " +
        "never re-pin to pass)"
      : "");
}

function walkFiles(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}

function auditTree(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    textFiles: 0, textBytes: 0,
    textHtml: 0, textCss: 0, textJs: 0, textJson: 0,
    textTxt: 0, textXml: 0, textSvg: 0, textMd: 0,
    textWebmanifest: 0, textMarkerFiles: 0,
    textEmptyFiles: 0, textBinaryExcluded: 0,
    textLfFiles: 0, textCrlfFiles: 0, textNoLineEndingFiles: 0,
    textKnownLegacy: 0,
  };
  const extKey = {
    ".html": "textHtml", ".css": "textCss", ".js": "textJs",
    ".json": "textJson", ".txt": "textTxt", ".xml": "textXml",
    ".svg": "textSvg", ".md": "textMd",
    ".webmanifest": "textWebmanifest",
  };
  let textSeen = 0;
  for (const file of walkFiles(siteDir)) {
    const rel = path.relative(siteDir, file)
      .split(path.sep).join("/");
    const base = path.posix.basename(rel);
    const ext = path.posix.extname(rel).toLowerCase();
    const isMarker = MARKER_FILES.has(base);
    if (!isMarker && BINARY_EXTS.has(ext)) {
      summary.textBinaryExcluded += 1;
      continue;
    }
    if (!isMarker && !TEXT_EXTS.has(ext)) {
      findings.push({ check: "text-encoding",
        path: "site/" + rel,
        detail: formatDetail(
          { rule: "unknown-extension", count: 1 }) });
      continue;
    }
    textSeen += 1;
    let buf;
    try { buf = fs.readFileSync(file); }
    catch {
      findings.push({ check: "text-encoding",
        path: "site/" + rel,
        detail: "text-encoding/inventory: 1 occurrence(s)" });
      continue;
    }
    const { counts, violations } = auditTextBuffer(rel, buf);
    summary.textFiles += 1;
    summary.textBytes += counts.bytes;
    if (isMarker) summary.textMarkerFiles += 1;
    else summary[extKey[ext]] += 1;
    summary.textEmptyFiles += counts.empty;
    if (counts.crlf > 0 && counts.lf === 0)
      summary.textCrlfFiles += 1;
    else if (counts.lf > 0 && counts.crlf === 0)
      summary.textLfFiles += 1;
    else if (counts.crlf === 0 && counts.lf === 0)
      summary.textNoLineEndingFiles += 1;
    const applied = applyKnownLegacy("site/" + rel, violations);
    summary.textKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "text-encoding",
        path: "site/" + rel, detail: formatDetail(finding) });
  }
  if (textSeen === 0)
    findings.push({ check: "text-encoding", path: "site",
      detail: "text-encoding/inventory: no text files found " +
        "under site/" });
  findings.sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1
    : a.detail < b.detail ? -1 : a.detail > b.detail ? 1 : 0);
  return { ok: findings.length === 0, summary, findings };
}

function main(argv) {
  let root = path.join(__dirname, "..");
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") json = true;
    else if (argv[i] === "--root" && argv[i + 1]) root = argv[++i];
    else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log(
        "Usage: node tools/text-encoding-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error("text-encoding-audit: unknown argument: " + argv[i]);
      console.error(
        "Usage: node tools/text-encoding-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("text-encoding-audit: " +
      (result.ok ? "PASS" : "FAIL") +
      " (" + result.findings.length + " finding(s))");
    console.log("  text files: " + s.textFiles + " (" +
      s.textHtml + " html, " + s.textJs + " js, " +
      s.textCss + " css, " + s.textSvg + " svg, " +
      s.textJson + " json, " + s.textTxt + " txt, " +
      s.textXml + " xml, " + s.textMd + " md, " +
      s.textWebmanifest + " webmanifest, " +
      s.textMarkerFiles + " marker), " + s.textBytes +
      " bytes; empty " + s.textEmptyFiles +
      "; binary excluded " + s.textBinaryExcluded +
      "; line endings lf-only " + s.textLfFiles +
      ", crlf-only " + s.textCrlfFiles +
      ", none " + s.textNoLineEndingFiles +
      "; known-legacy pinned occurrences: " +
      s.textKnownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " + f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = {
  auditTree, auditTextBuffer, detectBinaryMagic, detectBom,
  countInvalidUtf8, applyKnownLegacy, formatDetail,
  RULES, KNOWN_LEGACY, TEXT_EXTS, BINARY_EXTS, MARKER_FILES,
};
