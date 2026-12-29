"use strict";
/* A108 text-file encoding audit — pins + mutation tests
 * for the release-gate check in tools/release-audit.js
 * (text-encoding, rules in tools/text-encoding-audit.js).
 *
 * Coverage checked first, not duplicated blindly: every
 * other gate audit decodes shipped text as a utf8 string,
 * which silently replaces invalid UTF-8, strips a BOM,
 * and cannot see line-ending mixture, a missing final
 * newline, or NUL/control bytes. A104 owns JSON shape,
 * A100 HTML structure, A102 CSS tokens, A106 media
 * magic/structure; A108 adds byte-level text encoding.
 *
 * Real tree: exact measured state pinned below (112 text
 * files, 4289347 bytes (Step 2 P1/P2/P3 fixes; 4270393 after final-verification fixes; 4247543 after review-blocker fixes), 44 binary excluded, LF-only,
 * 18 missing-final-newline known-legacy pins: seven
 * compiled legacy pages, ten compiled hashed JS bundles,
 * seed.json). No site/ bytes changed, no CACHE_VERSION
 * bump required.
 *
 * Mutations run on temp fixture trees / in-memory buffers
 * only; the real site/ is never mutated. Findings must
 * carry path + rule + counts only — content never echoed.
 *
 * Limits: byte-level only; mojibake/declared-charset/C1
 * controls pass. Same-model tests are not independent
 * verification. Rating stays 3.8/5. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const { audit } = require(path.join(ROOT, "tools/release-audit.js"));
const text = require(path.join(ROOT, "tools/text-encoding-audit.js"));

const rules = (buf, rel = "a.txt") =>
  text.auditTextBuffer(rel, buf).violations
    .map((v) => v.rule + ":" + v.count);
const B = (...bytes) => Buffer.from(bytes);
const T = (s) => Buffer.from(s, "utf8");

test("A108 real tree: exact text inventory pinned", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.textFiles, 112);
  assert.equal(s.textBytes, 4299729); // scanner history CAS-only quarantine inventory measured exact
  assert.equal(s.textHtml, 21);
  assert.equal(s.textJs, 63);
  assert.equal(s.textCss, 11);
  assert.equal(s.textSvg, 11);
  assert.equal(s.textJson, 3);
  assert.equal(s.textTxt, 1);
  assert.equal(s.textXml, 1);
  assert.equal(s.textMd, 0);
  assert.equal(s.textWebmanifest, 0);
  assert.equal(s.textMarkerFiles, 1);
  assert.equal(s.textEmptyFiles, 1);
  assert.equal(s.textBinaryExcluded, 44);
  assert.equal(s.textLfFiles, 95);
  assert.equal(s.textCrlfFiles, 0);
  assert.equal(s.textNoLineEndingFiles, 17);
  assert.equal(s.textKnownLegacy, 18);
  /* Text + binary-excluded accounts for every shipped
   * file A92 inventories; nothing is unclassified. */
  assert.equal(s.textFiles + s.textBinaryExcluded,
    s.assetFiles);
  assert.equal(Object.keys(text.KNOWN_LEGACY).length, 18);
  for (const pinned of Object.keys(text.KNOWN_LEGACY)) {
    assert.deepEqual(text.KNOWN_LEGACY[pinned],
      { "missing-final-newline": 1 }, pinned);
    assert.ok(fs.existsSync(path.join(ROOT, pinned)),
      "pinned file must exist in real tree: " + pinned);
  }
});

test("A108 standalone CLI passes; usage error exits 2", () => {
  const out = execFileSync(process.execPath,
    [path.join(ROOT, "tools/text-encoding-audit.js")],
    { encoding: "utf8" });
  assert.match(out, /text-encoding-audit: PASS/);
  assert.match(out, /text files: 112 \(21 html, 63 js/);
  assert.match(out, /known-legacy pinned occurrences: 18/);
  assert.throws(() => execFileSync(process.execPath,
    [path.join(ROOT, "tools/text-encoding-audit.js"), "--bogus"],
    { encoding: "utf8", stdio: "pipe" }),
    (err) => err.status === 2);
});

test("A108 clean buffers pass: LF, CRLF, tab, unicode, empty", () => {
  assert.deepEqual(rules(T("hello\nworld\n")), []);
  assert.deepEqual(rules(T("hello\r\nworld\r\n")), []);
  assert.deepEqual(rules(T("\tindented\n")), []);
  assert.deepEqual(rules(T("café — ✓ \u{1f600}\n")), []);
  assert.deepEqual(rules(Buffer.alloc(0)), []);
  assert.deepEqual(rules(T("\n")), []);
  /* A lone line with a final newline, and a file that is
   * only a UTF-8 BOM plus newline still flags the BOM. */
  assert.deepEqual(rules(B(0xef, 0xbb, 0xbf, 0x0a)), ["bom:1"]);
});

test("A108 mutation: BOM variants fail closed", () => {
  assert.deepEqual(
    rules(Buffer.concat([B(0xef, 0xbb, 0xbf), T("hi\n")])),
    ["bom:1"]);
  /* UTF-16/32 BOM: not UTF-8 text at all, bom only. */
  assert.deepEqual(rules(B(0xff, 0xfe, 0x68, 0x00, 0x0a, 0x00)),
    ["bom:1"]);
  assert.deepEqual(rules(B(0xfe, 0xff, 0x00, 0x68)), ["bom:1"]);
  assert.deepEqual(
    rules(B(0xff, 0xfe, 0x00, 0x00, 0x68, 0x00, 0x00, 0x00)),
    ["bom:1"]);
  assert.deepEqual(
    rules(B(0x00, 0x00, 0xfe, 0xff, 0x00, 0x00, 0x00, 0x68)),
    ["bom:1"]);
  /* BOM not at offset 0 is U+FEFF content, not a BOM. */
  assert.deepEqual(
    rules(Buffer.concat([T("x"), B(0xef, 0xbb, 0xbf), T("\n")])),
    []);
});

test("A108 mutation: invalid UTF-8 shapes, exact counts", () => {
  const nl = B(0x0a);
  const wrap = (...bytes) => Buffer.concat([B(...bytes), nl]);
  assert.deepEqual(rules(wrap(0x80)), ["invalid-utf8:1"]);
  assert.deepEqual(rules(wrap(0xff)), ["invalid-utf8:1"]);
  assert.deepEqual(rules(wrap(0xc0, 0xaf)), /* overlong / */
    ["invalid-utf8:2"]);
  assert.deepEqual(rules(wrap(0xc1, 0xbf)), /* overlong */
    ["invalid-utf8:2"]);
  assert.deepEqual(rules(wrap(0xe0, 0x80, 0xaf)), /* overlong */
    ["invalid-utf8:3"]);
  assert.deepEqual(rules(wrap(0xed, 0xa0, 0x80)), /* surrogate */
    ["invalid-utf8:3"]);
  assert.deepEqual(rules(wrap(0xf4, 0x90, 0x80, 0x80)),
    ["invalid-utf8:4"]); /* above U+10FFFF */
  assert.deepEqual(rules(wrap(0xf5, 0x80, 0x80, 0x80)),
    ["invalid-utf8:4"]); /* invalid lead */
  assert.deepEqual(rules(wrap(0xc3)), /* truncated at EOL */
    ["invalid-utf8:1"]);
  assert.deepEqual(rules(B(0xe2, 0x82)), /* truncated at EOF,
    also no final newline */
    ["invalid-utf8:2", "missing-final-newline:1"]);
  assert.deepEqual(rules(wrap(0x61, 0x80, 0x62, 0x80)),
    ["invalid-utf8:2"]);
  /* Boundary-valid sequences pass. */
  assert.deepEqual(rules(wrap(0xc2, 0x80)), []);
  assert.deepEqual(rules(wrap(0xe0, 0xa0, 0x80)), []);
  assert.deepEqual(rules(wrap(0xed, 0x9f, 0xbf)), []);
  assert.deepEqual(rules(wrap(0xf0, 0x90, 0x80, 0x80)), []);
  assert.deepEqual(rules(wrap(0xf4, 0x8f, 0xbf, 0xbf)), []);
});

test("A108 mutation: line endings mixed, bare CR, final NL", () => {
  assert.deepEqual(rules(T("a\r\nb\nc\n")),
    ["mixed-line-endings:1"]);
  assert.deepEqual(rules(T("a\r\nb\r\nc\n")),
    ["mixed-line-endings:1"]);
  assert.deepEqual(rules(T("a\r\nb\nc\r\nd\n")),
    ["mixed-line-endings:2"]);
  assert.deepEqual(rules(T("a\rb\r\n")), ["bare-cr:1"]);
  assert.deepEqual(rules(T("a\rb\r")), /* bare CRs, and the
    last byte is CR not LF */
    ["bare-cr:2", "missing-final-newline:1"]);
  assert.deepEqual(rules(T("no newline at end")),
    ["missing-final-newline:1"]);
  assert.deepEqual(rules(T("trailing space \n")), []);
  assert.deepEqual(rules(T("blank line at end\n\n")), []);
});

test("A108 mutation: NUL and control bytes, tab exempt", () => {
  assert.deepEqual(rules(B(0x61, 0x00, 0x62, 0x0a)),
    ["nul-byte:1"]);
  assert.deepEqual(rules(B(0x00, 0x00, 0x0a)), ["nul-byte:2"]);
  assert.deepEqual(rules(B(0x61, 0x07, 0x62, 0x0a)),
    ["control-byte:1"]); /* BEL */
  assert.deepEqual(rules(B(0x61, 0x0b, 0x62, 0x0a)),
    ["control-byte:1"]); /* VT */
  assert.deepEqual(rules(B(0x61, 0x0c, 0x62, 0x0a)),
    ["control-byte:1"]); /* FF */
  assert.deepEqual(rules(B(0x61, 0x1b, 0x5b, 0x30, 0x6d, 0x0a)),
    ["control-byte:1"]); /* ESC */
  assert.deepEqual(rules(B(0x61, 0x7f, 0x62, 0x0a)),
    ["control-byte:1"]); /* DEL */
  assert.deepEqual(rules(B(0x09, 0x61, 0x0a)), []); /* tab */
});

test("A108 mutation: binary magic under text extension", () => {
  const png = B(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00);
  assert.deepEqual(rules(png, "payload.js"), ["binary-magic:1"]);
  assert.deepEqual(rules(B(0xff, 0xd8, 0xff, 0xe0), "x.html"),
    ["binary-magic:1"]);
  assert.deepEqual(rules(T("wOF2...."), "x.css"),
    ["binary-magic:1"]);
  assert.deepEqual(rules(T("%PDF-1.7\n"), "x.txt"),
    ["binary-magic:1"]);
  assert.deepEqual(rules(B(0x00, 0x61, 0x73, 0x6d, 0x01), "x.js"),
    ["binary-magic:1"]);
  /* Text that merely starts with plausible letters is not
   * magic: BM, RIFF without WEBP, PK without zip header. */
  assert.deepEqual(rules(T("BM some text\n")), []);
  assert.deepEqual(rules(T("RIFF is a word here\n")), []);
  assert.deepEqual(rules(T("PK is initials\n")), []);
});

function fixtureTree(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a108-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}

test("A108 tree: clean fixture, binary excluded, marker", () => {
  const dir = fixtureTree({
    "site/index.html": "<!DOCTYPE html>\n<html></html>\n",
    "site/app.js": "\"use strict\";\n",
    "site/data.json": "{}\n",
    "site/notes.md": "# Notes\n",
    "site/manifest.webmanifest": "{}\n",
    "site/.nojekyll": "",
    "site/images/pic.jpg": B(0xff, 0xd8, 0xff, 0x00, 0x80),
    "site/fonts/x.woff2": T("wOF2\x00\x80binary"),
  });
  try {
    const result = text.auditTree(dir);
    assert.equal(result.ok, true, JSON.stringify(result.findings));
    assert.equal(result.summary.textFiles, 6);
    assert.equal(result.summary.textBinaryExcluded, 2);
    assert.equal(result.summary.textMarkerFiles, 1);
    assert.equal(result.summary.textEmptyFiles, 1);
    assert.equal(result.summary.textMd, 1);
    assert.equal(result.summary.textWebmanifest, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("A108 tree: inventory and unknown extension fail closed", () => {
  let dir = fixtureTree({ "site/pic.png": B(0x89, 0x50) });
  try {
    const result = text.auditTree(dir);
    assert.equal(result.ok, false);
    assert.match(result.findings[0].detail, /inventory/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }

  dir = fixtureTree({
    "site/index.html": "<html></html>\n",
    "site/blob.bin": B(0x01, 0x02),
    "site/CNAME": "example.invalid\n",
    "site/LICENSE": "text\n",
  });
  try {
    const result = text.auditTree(dir);
    assert.equal(result.ok, false);
    const paths = result.findings.map((f) => f.path).sort();
    assert.deepEqual(paths,
      ["site/CNAME", "site/LICENSE", "site/blob.bin"]);
    for (const f of result.findings)
      assert.match(f.detail, /unknown-extension: 1/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("A108 tree: seeded defects named per file and rule", () => {
  const dir = fixtureTree({
    "site/a.html": Buffer.concat([B(0xef, 0xbb, 0xbf),
      T("<html></html>\n")]),
    "site/b.js": T("var x = 1;\r\nvar y = 2;\n"),
    "site/c.css": T("body { color: red; }"),
    "site/d.json": B(0x7b, 0x80, 0x7d, 0x0a),
    "site/e.txt": B(0x61, 0x00, 0x07, 0x0a),
  });
  try {
    const result = text.auditTree(dir);
    assert.equal(result.ok, false);
    const got = result.findings
      .map((f) => f.path + " " + f.detail).sort();
    assert.deepEqual(got, [
      "site/a.html text-encoding/bom: 1 occurrence(s)",
      "site/b.js text-encoding/mixed-line-endings: " +
        "1 occurrence(s)",
      "site/c.css text-encoding/missing-final-newline: " +
        "1 occurrence(s)",
      "site/d.json text-encoding/invalid-utf8: 1 occurrence(s)",
      "site/e.txt text-encoding/control-byte: 1 occurrence(s)",
      "site/e.txt text-encoding/nul-byte: 1 occurrence(s)",
    ]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("A108 tree: known-legacy pin exact, fix/growth fails", () => {
  let dir = fixtureTree({
    "site/faq/index.html": T("<html></html>"),
  });
  try {
    const result = text.auditTree(dir);
    assert.equal(result.ok, true, JSON.stringify(result.findings));
    assert.equal(result.summary.textKnownLegacy, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }

  /* Fixing the pinned file without updating the pin, and
   * adding a second defect class at a pinned path, both
   * fail closed as stale-pin / new-class findings. */
  for (const content of [
    T("<html></html>\n"),
    Buffer.concat([B(0xef, 0xbb, 0xbf), T("<html></html>")]),
  ]) {
    dir = fixtureTree({ "site/faq/index.html": content });
    try {
      const result = text.auditTree(dir);
      assert.equal(result.ok, false);
      assert.ok(result.findings.some((f) =>
        /known-legacy pin is 1/.test(f.detail) ||
        /text-encoding\/bom/.test(f.detail)),
        JSON.stringify(result.findings));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
});

test("A108 findings never echo file content", () => {
  const secret = "SECRET-MARKER-" + "Q".repeat(16);
  const dir = fixtureTree({
    "site/app.js": Buffer.concat([
      T("var k = \"" + secret + "\";"), B(0x00, 0x80)]),
  });
  try {
    const result = text.auditTree(dir);
    assert.equal(result.ok, false);
    assert.ok(!JSON.stringify(result).includes(secret));
    assert.ok(!JSON.stringify(result).includes("var k"));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
