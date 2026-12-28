"use strict";
/* A106 image/media asset audit — pins + mutation tests for
 * the release-gate check in tools/release-audit.js
 * (media-asset, rules in tools/media-asset-audit.js).
 *
 * Coverage checked first, not duplicated blindly: A92 owns
 * shipped-file bytes, referenced/unreferenced classification
 * and orphan findings (A106 tallies the media split from
 * A92's sets, never re-scans); A87 owns img alt; A86 owns
 * dangerous HTML href schemes; A102 owns CSS url() targets.
 * A106 adds magic-vs-extension, truncation/terminator and
 * trailing-byte structure, header dimensions, and SVG
 * inertness (script/handlers/external refs/embedded data).
 *
 * Real tree: exact measured state pinned below (32 media
 * files, 3556366 bytes, 15 JPEG / 11 SVG / 6 PNG, dimensions
 * parsed 32/32, 8 embedded data images, 3 duplicate-content
 * files, 26 referenced / 6 unreferenced all A92-pinned).
 * Two JPEGs carry space padding after EOI, pinned exactly
 * as known-legacy (2764 + 3848 = 6612); no site/ bytes
 * changed, no CACHE_VERSION bump required.
 *
 * Mutations run on temp fixture trees / in-memory buffers
 * only; the real site/ is never mutated. Findings must
 * carry path + rule + counts only — values never echoed.
 *
 * Limits: static header/structure only; pixel decode and
 * rendering/physical display are A8. Same-model tests are
 * not independent verification. Rating stays 3.8/5. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const { audit } = require(path.join(ROOT, "tools/release-audit.js"));
const media = require(path.join(ROOT, "tools/media-asset-audit.js"));

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElE" +
  "QVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC", "base64");
const JPEG_1X1 = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/wAARCAABAAEDAREAAhEBAxEB" +
  "/9oADAMBAAIRAxEAPwD7/9k=", "base64");
const SVG_OK = "<svg xmlns=\"http://www.w3.org/2000/svg\" " +
  "viewBox=\"0 0 32 32\"><rect width=\"32\" height=\"32\"/></svg>\n";
const GIF_1X1 = Buffer.concat([
  Buffer.from("GIF89a", "latin1"),
  Buffer.from([1, 0, 1, 0, 0, 0, 0, 0x3b]),
]);
function webpVp8x(width, height) {
  const buf = Buffer.alloc(30);
  buf.write("RIFF", 0, "latin1");
  buf.writeUInt32LE(22, 4);
  buf.write("WEBP", 8, "latin1");
  buf.write("VP8X", 12, "latin1");
  buf.writeUInt32LE(10, 16);
  buf.writeUIntLE(width - 1, 24, 3);
  buf.writeUIntLE(height - 1, 27, 3);
  return buf;
}
function ico() {
  const buf = Buffer.alloc(6 + 16 + 4);
  buf.writeUInt16LE(1, 2);
  buf.writeUInt16LE(1, 4);
  buf[6] = 32; buf[7] = 32;
  buf.writeUInt32LE(4, 6 + 8);
  buf.writeUInt32LE(22, 6 + 12);
  return buf;
}
function bmff(brand, extra) {
  const ftyp = Buffer.alloc(16);
  ftyp.writeUInt32BE(16, 0);
  ftyp.write("ftyp", 4, "latin1");
  ftyp.write(brand, 8, "latin1");
  return Buffer.concat([ftyp, extra || Buffer.alloc(0)]);
}
const rules = (rel, buf) =>
  media.auditMediaBuffer(rel, buf).violations
    .map((v) => v.rule + ":" + v.count);

test("A106 real tree: exact media inventory pinned", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.mediaFiles, 32);
  assert.equal(s.mediaBytes, 3556366);
  assert.equal(s.mediaJpeg, 15);
  assert.equal(s.mediaSvg, 11);
  assert.equal(s.mediaPng, 6);
  assert.equal(s.mediaGif, 0);
  assert.equal(s.mediaWebp, 0);
  assert.equal(s.mediaIco, 0);
  assert.equal(s.mediaAvif, 0);
  assert.equal(s.mediaMp4, 0);
  assert.equal(s.mediaWebm, 0);
  assert.equal(s.mediaDimensionParsed, 32);
  assert.equal(s.mediaEmbeddedDataImages, 8);
  assert.equal(s.mediaDuplicateFiles, 3);
  assert.equal(s.mediaLargestBytes, 444179);
  assert.equal(s.mediaClassificationKnown, 1);
  assert.equal(s.mediaReferenced, 26);
  assert.equal(s.mediaUnreferenced, 6);
  assert.equal(s.mediaPinnedUnreferenced, 6);
  assert.equal(s.mediaKnownLegacy, 6612);
  assert.deepEqual(media.KNOWN_LEGACY, {
    "site/images/apexvoidx-avatar.jpg":
      { "trailing-data": 2764 },
    "site/images/stillcomp-avatar.jpg":
      { "trailing-data": 3848 },
  });
  /* A92 consistency: every unreferenced media file is in
   * A92's pinned set, and the split sums to the inventory. */
  assert.equal(s.mediaReferenced + s.mediaUnreferenced,
    s.mediaFiles);
  assert.equal(s.mediaUnreferenced, s.mediaPinnedUnreferenced);
});

test("A106 standalone CLI passes and reports unknown split", () => {
  const out = execFileSync(process.execPath,
    [path.join(ROOT, "tools/media-asset-audit.js")],
    { encoding: "utf8" });
  assert.match(out, /media-asset-audit: PASS/);
  assert.match(out, /media files: 32 \(15 jpeg, 11 svg, 6 png/);
  assert.match(out, /unknown standalone/);
  assert.throws(() => execFileSync(process.execPath,
    [path.join(ROOT, "tools/media-asset-audit.js"), "--bogus"],
    { encoding: "utf8", stdio: "pipe" }),
    (err) => err.status === 2);
});

test("A106 valid minimal formats pass with dimensions", () => {
  const cases = [
    ["a.png", PNG_1X1], ["a.jpg", JPEG_1X1],
    ["a.jpeg", JPEG_1X1], ["a.gif", GIF_1X1],
    ["a.webp", webpVp8x(640, 480)], ["a.ico", ico()],
    ["a.mp4", bmff("isom")],
    ["a.webm", Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
      Buffer.from("webm", "latin1")])],
    ["a.svg", Buffer.from(SVG_OK)],
  ];
  for (const [rel, buf] of cases) {
    const { counts, violations } = media.auditMediaBuffer(rel, buf);
    assert.deepEqual(violations, [], rel);
    if (!/\.(mp4|webm)$/.test(rel))
      assert.equal(counts.dimensionParsed, 1, rel);
  }
  const avif = bmff("avif", (() => {
    const ispe = Buffer.alloc(12);
    ispe.write("ispe", 0, "latin1");
    ispe.writeUInt32BE(320, 4);
    ispe.writeUInt32BE(240, 8);
    return ispe;
  })());
  /* ispe inside a bare extra box: box walk sees one box. */
  const boxed = bmff("avif", (() => {
    const box = Buffer.alloc(8 + 12);
    box.writeUInt32BE(20, 0);
    box.write("meta", 4, "latin1");
    box.write("ispe", 8, "latin1");
    box.writeUInt32BE(320, 12);
    box.writeUInt32BE(240, 16);
    return box;
  })());
  assert.deepEqual(rules("a.avif", boxed), []);
  assert.equal(media.auditMediaBuffer("a.avif", boxed)
    .counts.width, 320);
  assert.ok(avif.length > 0);
});

test("A106 mutation: zero-byte and format mismatch fail closed", () => {
  assert.deepEqual(rules("a.png", Buffer.alloc(0)), ["zero-byte:1"]);
  assert.deepEqual(rules("a.jpg", PNG_1X1), ["format-mismatch:1"]);
  assert.deepEqual(rules("a.png", JPEG_1X1), ["format-mismatch:1"]);
  assert.deepEqual(rules("a.svg", PNG_1X1), ["format-mismatch:1"]);
  assert.deepEqual(rules("a.txt", PNG_1X1), ["format-mismatch:1"]);
  assert.deepEqual(rules("a.png", Buffer.from("not an image")),
    ["format-mismatch:1"]);
});

test("A106 mutation: truncation and trailing data", () => {
  assert.deepEqual(rules("a.png", PNG_1X1.subarray(0, 40)),
    ["truncated:1"]);
  assert.deepEqual(
    rules("a.png", Buffer.concat([PNG_1X1, Buffer.from("xx")])),
    ["trailing-data:2"]);
  assert.deepEqual(rules("a.jpg", JPEG_1X1.subarray(0, 30)),
    ["truncated:1"]);
  assert.deepEqual(rules("a.jpg",
    JPEG_1X1.subarray(0, JPEG_1X1.length - 2)), ["truncated:1"]);
  assert.deepEqual(
    rules("a.jpg", Buffer.concat([JPEG_1X1, Buffer.alloc(5, 0x20)])),
    ["trailing-data:5"]);
  assert.deepEqual(rules("a.gif", GIF_1X1.subarray(0, 12)),
    ["truncated:1"]);
  const webp = webpVp8x(10, 10);
  webp.writeUInt32LE(9999, 4);
  assert.deepEqual(rules("a.webp", webp), ["truncated:1"]);
  const badIco = ico();
  badIco.writeUInt32LE(9999, 6 + 8);
  assert.deepEqual(rules("a.ico", badIco), ["truncated:1"]);
  const badMp4 = bmff("isom");
  badMp4.writeUInt32BE(9999, 0);
  assert.deepEqual(rules("a.mp4", badMp4), ["truncated:1"]);
  assert.deepEqual(rules("a.svg",
    Buffer.from("<svg viewBox=\"0 0 1 1\">")), ["truncated:1"]);
});

test("A106 mutation: PNG CRC and absurd dimensions", () => {
  const corrupt = Buffer.from(PNG_1X1);
  corrupt[corrupt.length - 1] ^= 0xff; /* IEND CRC */
  assert.deepEqual(rules("a.png", corrupt), ["checksum-invalid:1"]);
  assert.deepEqual(rules("a.webp", webpVp8x(100001, 10)),
    ["dimension-invalid:1"]);
  assert.deepEqual(rules("a.svg", Buffer.from(
    "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>")),
    ["dimension-invalid:1"]);
  assert.deepEqual(rules("a.svg", Buffer.from(
    "<svg viewBox=\"0 0 0 32\"></svg>")), ["dimension-invalid:1"]);
});

test("A106 mutation: SVG safety rules, values never echoed", () => {
  const wrap = (inner) => Buffer.from(
    "<svg xmlns=\"http://www.w3.org/2000/svg\" " +
    "viewBox=\"0 0 32 32\">" + inner + "</svg>");
  assert.deepEqual(rules("a.svg", wrap("<script>alert(1)</script>")),
    ["svg-script:1"]);
  assert.deepEqual(rules("a.svg",
    wrap("<rect width=\"1\" height=\"1\" onload=\"x()\"/>")),
    ["svg-event-handler:1"]);
  assert.deepEqual(rules("a.svg", wrap("<foreignObject/>")),
    ["svg-foreign-object:1"]);
  assert.deepEqual(rules("a.svg", Buffer.from(
    "<!DOCTYPE svg [<!ENTITY x \"y\">]>" + SVG_OK)),
    ["svg-doctype:2"]);
  assert.deepEqual(rules("a.svg",
    wrap("<a href=\"javascript:alert(1)\"><rect/></a>")),
    ["svg-javascript-href:1"]);
  assert.deepEqual(rules("a.svg",
    wrap("<a href=\" &#106;avascript:alert(1)\"><rect/></a>")),
    ["svg-javascript-href:1"]);
  assert.deepEqual(rules("a.svg",
    wrap("<image href=\"https://example.invalid/x.png\"/>")),
    ["svg-external-ref:1"]);
  assert.deepEqual(rules("a.svg",
    wrap("<image href=\"//example.invalid/x.png\"/>")),
    ["svg-external-ref:1"]);
  assert.deepEqual(rules("a.svg",
    wrap("<image href=\"other.png\"/>")), ["svg-external-ref:1"]);
  assert.deepEqual(rules("a.svg",
    wrap("<style>@import \"x.css\";</style>")),
    ["svg-external-ref:1"]);
  assert.deepEqual(rules("a.svg",
    wrap("<rect style=\"fill:url(https://example.invalid)\"/>")),
    ["svg-external-ref:1"]);
  /* Fragment refs and valid embedded data are inert. */
  assert.deepEqual(rules("a.svg",
    wrap("<use href=\"#shape\"/><rect id=\"shape\"/>")), []);
  const embedded = wrap("<image href=\"data:image/png;base64," +
    PNG_1X1.toString("base64") + "\"/>");
  assert.deepEqual(rules("a.svg", embedded), []);
  assert.equal(media.auditMediaBuffer("a.svg", embedded)
    .counts.embeddedDataImages, 1);
  /* Declared type lying about the payload, and non-image data. */
  assert.deepEqual(rules("a.svg", wrap(
    "<image href=\"data:image/jpeg;base64," +
    PNG_1X1.toString("base64") + "\"/>")), ["svg-embedded-data:1"]);
  assert.deepEqual(rules("a.svg", wrap(
    "<image href=\"data:text/html;base64,PHNjcmlwdD4=\"/>")),
    ["svg-embedded-data:1"]);
});

function fixtureTree(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a106-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}

test("A106 tree: inventory anti-vacuity and hidden media", () => {
  let dir = fixtureTree({ "site/index.html": "<html></html>" });
  try {
    const result = media.auditTree(dir);
    assert.equal(result.ok, false);
    assert.match(result.findings[0].detail, /inventory/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }

  dir = fixtureTree({
    "site/favicon.svg": SVG_OK,
    "site/assets/payload.js": PNG_1X1, /* media under .js */
  });
  try {
    const result = media.auditTree(dir);
    assert.equal(result.ok, false);
    const hit = result.findings.find((f) =>
      f.path === "site/assets/payload.js");
    assert.ok(hit && /format-mismatch/.test(hit.detail),
      JSON.stringify(result.findings));
    assert.equal(result.summary.mediaFiles, 1);
    assert.equal(result.summary.mediaClassificationKnown, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("A106 tree: known-legacy pin exact, growth/stale fails", () => {
  const padded = (n) =>
    Buffer.concat([JPEG_1X1, Buffer.alloc(n, 0x20)]);
  let dir = fixtureTree({
    "site/images/apexvoidx-avatar.jpg": padded(2764),
  });
  try {
    const result = media.auditTree(dir);
    assert.equal(result.ok, true, JSON.stringify(result.findings));
    assert.equal(result.summary.mediaKnownLegacy, 2764);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }

  for (const n of [2765, 0]) {
    dir = fixtureTree({
      "site/images/apexvoidx-avatar.jpg": padded(n),
    });
    try {
      const result = media.auditTree(dir);
      assert.equal(result.ok, false, "padding " + n);
      assert.match(result.findings[0].detail,
        /trailing-data: \d+ occurrence\(s\) \(known-legacy pin is 2764/);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
});

test("A106 tree: A92 classification tallied, not re-derived", () => {
  const dir = fixtureTree({
    "site/a.svg": SVG_OK,
    "site/b.svg": SVG_OK.replace("32 32", "16 16"),
    "site/c.png": PNG_1X1,
  });
  try {
    const result = media.auditTree(dir, {
      referenced: new Set(["a.svg", "c.png"]),
      pinnedUnreferenced: new Set(["b.svg"]),
    });
    assert.equal(result.ok, true, JSON.stringify(result.findings));
    assert.equal(result.summary.mediaReferenced, 2);
    assert.equal(result.summary.mediaUnreferenced, 1);
    assert.equal(result.summary.mediaPinnedUnreferenced, 1);
    assert.equal(result.summary.mediaDuplicateFiles, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("A106 findings never echo href values", () => {
  const secret = "SECRET-MARKER-" + "Q".repeat(16);
  const dir = fixtureTree({
    "site/a.svg": "<svg viewBox=\"0 0 32 32\">" +
      "<image href=\"https://example.invalid/x.png?k=" + secret +
      "\"/></svg>",
  });
  try {
    const result = media.auditTree(dir);
    assert.equal(result.ok, false);
    assert.ok(!JSON.stringify(result).includes(secret));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
