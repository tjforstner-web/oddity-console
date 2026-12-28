"use strict";
/* A92 shipped-asset weight + orphan audit — pins + mutation tests.
 *
 * Real tree: exact measured state pinned (156 files, total bytes,
 * largest file, referenced/unreferenced/precached counts and
 * bytes, the exact unreferenced set). The release gate itself
 * enforces zero-headroom ceilings (total + largest) and the
 * pinned unreferenced set, so growth or a new orphan fails
 * closed; this test additionally pins exact values so silent
 * shrinkage/deletion of a pinned orphan fails the suite and
 * forces a deliberate re-pin. Nothing here deletes, moves, or
 * relinks a shipped file: pinned orphans stay until the owner
 * decides (docs/asset-weight-audit-a92.md).
 *
 * Mutations run on temp fixture trees only; the real site/ is
 * never mutated. Seeded oversized/orphan/removed-referenced
 * cases must each be caught by a named finding carrying paths +
 * bytes only, never file contents.
 *
 * Limits: JS reference extraction is mark-only and static (see
 * tools/release-audit.js header); same-model tests are not
 * independent verification. Rating stays 3.8/5; no deploy. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const zlib = require("node:zlib");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const TOOL = path.join(ROOT, "tools", "release-audit.js");
const { audit, ASSET_TOTAL_BUDGET_BYTES, ASSET_LARGEST_BUDGET_BYTES,
  PINNED_UNREFERENCED } = require(TOOL);
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; " +
  "img-src 'self'; font-src 'self'; connect-src 'self'; " +
  "worker-src 'self'; frame-src 'none'; media-src 'none'; " +
  "manifest-src 'self'; object-src 'none'; base-uri 'self'; " +
  "form-action 'none'";

/* A114: the fixture manifest must satisfy the PWA gate, so its
 * icons are real PNGs at their declared 192/512 sizes. */
function pngBuffer(size) {
  const crcTable = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++)
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable.push(c >>> 0);
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const byte of buf)
      c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const row = Buffer.alloc(1 + size * 4);
  for (let x = 0; x < size; x++) {
    row[1 + x * 4] = 7; row[2 + x * 4] = 7;
    row[3 + x * 4] = 5; row[4 + x * 4] = 255;
  }
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/* A96: unique title + description per page (meta/social gate). */
let pageSeq = 0;
function page(body, headExtra) {
  pageSeq += 1;
  return "<!DOCTYPE html>\n<html lang=\"en\"><head>" +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"" + CSP + "\">" +
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">" +
    "<title>Fixture " + pageSeq + "</title>" +
    "<meta name=\"description\" content=\"Fixture page " + pageSeq +
    " description for release-audit tests.\">" +
    (headExtra || "") +
    "</head><body>" + body + "</body></html>\n";
}

/* Minimal tree satisfying every check, extended over the A62
 * fixture with one reference of each A92 source class: CSS url()
 * font, og:image meta, web-manifest icon, JS-literal-only media,
 * robots.txt sitemap line, .nojekyll entrypoint. The real frozen
 * grader bytes are copied in so the pinned-hash check runs
 * unmodified. Baseline unreferenced count must be zero. */
function buildFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a92-"));
  const write = (rel, content) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  };
  write("site/index.html", page(
    /* A144: exactly one h1 per page, as the
     * heading-sectioning gate requires. */
    "<h1>Home</h1>" +
    "<link rel=\"stylesheet\" href=\"assets/console.css\">" +
    "<a href=\"intelligence/\">Intelligence</a>" +
    "<script src=\"assets/grader.js\"></script>" +
    "<script src=\"assets/console.js\"></script>",
    /* A96: og:image implies the full og trio + twitter:card. */
    "<meta property=\"og:title\" content=\"Fixture home\">" +
    "<meta property=\"og:description\" content=\"Fixture home " +
    "description for the og trio.\">" +
    "<meta property=\"og:type\" content=\"website\">" +
    "<meta name=\"twitter:card\" content=\"summary\">" +
    "<meta property=\"og:image\" content=\"https://tjforstner-web" +
    ".github.io/oddity-console/images/og.jpg\">" +
    "<link rel=\"manifest\" href=\"manifest.webmanifest\">"));
  write("site/intelligence/index.html", page(
    "<h1>Intel</h1>" +
    "<link rel=\"stylesheet\" href=\"../assets/console.css\">" +
    "<a href=\"../\">Home</a>" +
    "<script src=\"../assets/intelligence.js\"></script>"));
  /* A116: the 404 page loads no stylesheet, so its
   * font-src is 'none' (an allowed-but-unused font
   * source is a finding). */
  write("site/404.html", page("<h1>Not found.</h1>")
    .replace("font-src 'self'", "font-src 'none'"));
  /* A116: a complete @font-face (family, format hint,
   * font-display) with a stack referencing it, and a
   * woff2-header-valid font file (magic + declared
   * length), not filler. */
  write("site/assets/console.css",
    "@font-face { font-family: \"Fixture Sans\"; " +
    "src: url(../fonts/fixture.woff2) format(\"woff2\"); " +
    "font-display: swap; }\n" +
    "body { color: #111; " +
    "font-family: \"Fixture Sans\", sans-serif; }\n");
  const fixtureFont = Buffer.alloc(64, 7);
  fixtureFont.write("wOF2", 0, "latin1");
  fixtureFont.writeUInt32BE(64, 8);
  write("site/fonts/fixture.woff2", fixtureFont);
  /* A106: fixture media carry valid minimal bytes (magic,
   * headers, terminators), not filler. */
  write("site/images/og.jpg", Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/wAARCAABAAEDAREAAhEBAxEB" +
    "/9oADAMBAAIRAxEAPwD7/9k=", "base64"));
  write("site/images/manifest-icon.png", pngBuffer(192));
  write("site/images/manifest-icon-512.png", pngBuffer(512));
  write("site/media/js-only.svg",
    "<svg xmlns=\"http://www.w3.org/2000/svg\" " +
    "viewBox=\"0 0 32 32\"><rect width=\"32\" " +
    "height=\"32\"/></svg>\n");
  /* A114: a complete installable-shape manifest (name,
   * display, colours, 192+512 coverage), not just a
   * reference carrier for the asset split. */
  write("site/manifest.webmanifest", JSON.stringify({
    name: "Fixture App", short_name: "Fixture",
    start_url: ".", scope: ".", display: "standalone",
    theme_color: "#070705", background_color: "#070705",
    icons: [
      { src: "images/manifest-icon.png", sizes: "192x192",
        type: "image/png", purpose: "any" },
      { src: "images/manifest-icon-512.png", sizes: "512x512",
        type: "image/png", purpose: "any" },
    ],
  }) + "\n");
  write("site/.nojekyll", "");
  write("site/robots.txt",
    "User-agent: *\nAllow: /\n" +
    "Sitemap: https://tjforstner-web.github.io/oddity-console/sitemap.xml\n");
  write("site/assets/console.js",
    "\"use strict\";\n" +
    "fetch(new URL(\"data/status-log.json\", document.baseURI));\n" +
    "var mark = \"media/js-only.svg\";\n");
  write("site/assets/intelligence.js",
    "\"use strict\";\nfetch(\"../data/intelligence-signals.json\");\n");
  write("site/assets/aci.js", "\"use strict\";\n/* fixture engine */\n");
  fs.copyFileSync(path.join(ROOT, "site/assets/grader.js"),
    path.join(dir, "site/assets/grader.js"));
  write("site/data/status-log.json",
    "{\"schemaVersion\": 1, \"entries\": []}\n");
  write("site/data/intelligence-signals.json", JSON.stringify({
    schemaVersion: 2,
    signals: ["sig-001", "sig-002", "sig-003"].map((id) =>
      ({ id, date: "2026-12-12", category: "signals",
        topic: "Fixture topic", observation: "Fixture observation.",
        signalStrength: 50, evidenceGrade: null,
        status: "Observed", published: true,
        verdict: "Fixture verdict." })),
  }, null, 2) + "\n");
  write("site/sw.js",
    "\"use strict\";\n" +
    "var CORE_PAGES = [\"./\", \"intelligence/\", \"404.html\"];\n" +
    "var PRECACHE = CORE_PAGES.concat([\n" +
    "  \"assets/console.css\",\n" +
    "  \"assets/console.js\",\n" +
    "  \"assets/grader.js\",\n" +
    "  \"assets/intelligence.js\",\n" +
    "  \"data/intelligence-signals.json\",\n" +
    "  \"data/status-log.json\",\n" +
    "  \"manifest.webmanifest\"\n" +
    "]);\n");
  write("site/sitemap.xml",
    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset>\n" +
    "<url><loc>https://tjforstner-web.github.io/oddity-console/</loc></url>\n" +
    "<url><loc>https://tjforstner-web.github.io/oddity-console/intelligence/</loc></url>\n" +
    "</urlset>\n");
  const aciHash = crypto.createHash("sha256")
    .update(fs.readFileSync(path.join(dir, "site/assets/aci.js")))
    .digest("hex");
  write("SHA256SUMS", aciHash + "  site/assets/aci.js\n");
  return dir;
}

function withFixture(mutate) {
  const dir = buildFixture();
  try {
    if (mutate) mutate(dir);
    return audit(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
function edit(dir, rel, fn) {
  const full = path.join(dir, rel);
  fs.writeFileSync(full, fn(fs.readFileSync(full, "utf8")));
}
function expectFinding(result, check, detailRe) {
  assert.equal(result.ok, false,
    "audit must fail closed; findings: " + JSON.stringify(result.findings));
  const hit = result.findings.find((f) => f.check === check &&
    (!detailRe || detailRe.test(f.detail)));
  assert.ok(hit, "expected [" + check + "] finding" +
    (detailRe ? " matching " + detailRe : "") + "; got " +
    JSON.stringify(result.findings));
  return hit;
}

test("A92 real tree: exact asset state pinned, gate clean", () => {
  const result = audit(ROOT);
  assert.deepEqual(result.findings, []);
  assert.equal(result.ok, true);
  const s = result.summary;
  assert.equal(s.assetFiles, 156);
  assert.equal(s.assetTotalBytes, 7452278);
  assert.equal(s.assetLargestBytes, 444179);
  assert.equal(s.assetLargestPath,
    "site/images/annexation-error-002.jpg");
  assert.equal(s.assetReferencedFiles, 148);
  assert.equal(s.assetUnreferencedFiles, 8);
  assert.equal(s.assetUnreferencedBytes, 894535);
  assert.equal(s.assetPrecachedFiles, 55);
  assert.equal(s.assetPrecachedBytes, 1973816);
  /* Ceilings are the measured values: zero headroom. */
  assert.equal(ASSET_TOTAL_BUDGET_BYTES, s.assetTotalBytes);
  assert.equal(ASSET_LARGEST_BUDGET_BYTES, s.assetLargestBytes);
  /* Per-file inventory: complete, sorted, sums to the total. */
  assert.equal(result.assets.length, 156);
  const paths = result.assets.map((a) => a.path);
  assert.deepEqual(paths, [...paths].sort());
  assert.equal(result.assets.reduce((n, a) => n + a.bytes, 0),
    s.assetTotalBytes);
  assert.equal(
    result.assets.filter((a) => a.precached).length, 55);
  /* The unreferenced set is exactly the pinned classified set. */
  const orphans = result.assets.filter((a) => !a.referenced)
    .map((a) => a.path.replace(/^site\//, ""));
  assert.deepEqual(orphans, Object.keys(PINNED_UNREFERENCED).sort());
  for (const a of result.assets.filter((x) => !x.referenced))
    assert.deepEqual(a.sources, []);
  /* Known JS-literal-only references stay referenced. */
  const byPath = new Map(result.assets.map((a) => [a.path, a]));
  assert.deepEqual(
    byPath.get("site/assets/routes-hR26UboD.js").sources, ["js"]);
  assert.deepEqual(byPath.get("site/media/hero.svg").sources, ["js"]);
});

test("A92 synthetic clean fixture passes, every source class marks", () => {
  const result = withFixture(null);
  assert.deepEqual(result.findings, []);
  assert.equal(result.summary.assetUnreferencedFiles, 0);
  const byPath = new Map(result.assets.map((a) => [a.path, a]));
  assert.deepEqual(byPath.get("site/fonts/fixture.woff2").sources,
    ["css"]);
  assert.deepEqual(byPath.get("site/images/og.jpg").sources,
    ["html-meta"]);
  assert.deepEqual(byPath.get("site/images/manifest-icon.png").sources,
    ["web-manifest"]);
  assert.deepEqual(byPath.get("site/media/js-only.svg").sources, ["js"]);
  assert.ok(byPath.get("site/.nojekyll").sources.includes("entrypoint"));
  assert.ok(byPath.get("site/sitemap.xml").sources.includes("robots"));
  assert.ok(byPath.get("site/assets/aci.js").sources.includes("manifest"));
  assert.equal(byPath.get("site/assets/console.css").precached, true);
  assert.equal(byPath.get("site/images/og.jpg").precached, false);
});

test("A92 mutation: seeded oversized referenced file is caught", () => {
  const marker = "OVERSIZED-MARKER-" + "Q".repeat(24);
  const result = withFixture((dir) => {
    fs.mkdirSync(path.join(dir, "site/images"), { recursive: true });
    fs.writeFileSync(path.join(dir, "site/images/big.jpg"),
      Buffer.concat([Buffer.from(marker),
        Buffer.alloc(ASSET_LARGEST_BUDGET_BYTES + 1, 1)]));
    edit(dir, "site/404.html", (t) => t.replace("</body>",
      "<img src=\"images/big.jpg\" alt=\"big\"></body>"));
  });
  const hit = expectFinding(result, "asset-weight",
    /largest shipped file \d+ bytes exceeds pinned budget 444179/);
  assert.equal(hit.path, "site/images/big.jpg");
  assert.ok(!result.findings.some((f) => f.check === "asset-orphan"),
    "referenced oversized file is a weight finding, not an orphan");
  assert.ok(!JSON.stringify(result.findings).includes(marker),
    "finding must never echo file contents");
});

test("A92 mutation: total shipped bytes over budget is caught", () => {
  const result = withFixture((dir) => {
    fs.writeFileSync(path.join(dir, "site/images/huge.jpg"),
      Buffer.alloc(ASSET_TOTAL_BUDGET_BYTES + 1, 2));
    edit(dir, "site/404.html", (t) => t.replace("</body>",
      "<img src=\"images/huge.jpg\" alt=\"huge\"></body>"));
  });
  expectFinding(result, "asset-weight",
    /total shipped bytes \d+ exceed pinned budget 7452278 by \d+ bytes/);
});

test("A92 mutation: seeded new orphan is caught, contents withheld", () => {
  const marker = "ORPHAN-MARKER-" + "Z".repeat(24);
  const result = withFixture((dir) => {
    fs.writeFileSync(path.join(dir, "site/images/new-orphan.jpg"),
      marker + "\n");
  });
  const hit = expectFinding(result, "asset-orphan",
    /unreferenced shipped file not in pinned set: \d+ bytes/);
  assert.equal(hit.path, "site/images/new-orphan.jpg");
  assert.ok(!JSON.stringify(result.findings).includes(marker),
    "finding must never echo file contents");
});

test("A92 mutation: removing a referenced HTML asset is caught", () => {
  const result = withFixture((dir) =>
    fs.rmSync(path.join(dir, "site/assets/console.css")));
  expectFinding(result, "internal-link", /console\.css/);
  expectFinding(result, "sw-precache", /console\.css|does not exist/);
});

test("A92 mutation: removing a CSS-only referenced file is caught", () => {
  const result = withFixture((dir) =>
    fs.rmSync(path.join(dir, "site/fonts/fixture.woff2")));
  const hit = expectFinding(result, "asset-weight",
    /referenced file missing: .*fixture\.woff2 \(css reference/);
  assert.equal(hit.path, "site/assets/console.css");
  assert.ok(!result.findings.some((f) => f.check === "internal-link"),
    "CSS url() targets are outside internal-link; asset gate owns them");
});

test("A92 mutation: removing a meta-only referenced file is caught", () => {
  const result = withFixture((dir) =>
    fs.rmSync(path.join(dir, "site/images/og.jpg")));
  expectFinding(result, "asset-weight",
    /referenced file missing: .*og\.jpg \(html-meta reference/);
});

test("A92 mutation: removing a web-manifest icon is caught", () => {
  const result = withFixture((dir) =>
    fs.rmSync(path.join(dir, "site/images/manifest-icon.png")));
  expectFinding(result, "asset-weight",
    /referenced file missing: .*manifest-icon\.png \(web-manifest/);
});

test("A92 mutation: dropping the JS literal orphans its target", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/assets/console.js", (t) =>
      t.replace("var mark = \"media/js-only.svg\";\n", "")));
  const hit = expectFinding(result, "asset-orphan",
    /unreferenced shipped file not in pinned set/);
  assert.equal(hit.path, "site/media/js-only.svg");
});

test("A92 pinned orphan present-but-unreferenced passes; relinked is stale-pin", () => {
  const writeStub = (dir) => {
    fs.mkdirSync(path.join(dir, "site/scanner"), { recursive: true });
    fs.writeFileSync(path.join(dir, "site/scanner/index.html"),
      /* A96: the real stub is the pinned no-description page. */
      page("<h1>Moved.</h1>",
        "<meta name=\"robots\" content=\"noindex, nofollow\">" +
        "<link rel=\"canonical\" href=\"https://tjforstner-web" +
        ".github.io/oddity-console/\">")
        .replace(/<meta name="description"[^>]*>/, "")
        /* A116: stub loads no stylesheet/@font-face CSS. */
        .replace("font-src 'self'", "font-src 'none'"));
  };
  const clean = withFixture(writeStub);
  assert.deepEqual(clean.findings, [],
    "pinned known-unreferenced stub must not fail the gate");
  assert.equal(clean.summary.assetUnreferencedFiles, 1);

  const relinked = withFixture((dir) => {
    writeStub(dir);
    edit(dir, "site/404.html", (t) => t.replace("</body>",
      "<a href=\"scanner/\">Scanner</a></body>"));
  });
  const hit = expectFinding(relinked, "asset-orphan", /stale pin/);
  assert.equal(hit.path, "site/scanner/index.html");
});

test("A92 CLI: human summary and JSON carry the asset inventory", () => {
  const human = execFileSync(process.execPath, [TOOL],
    { cwd: ROOT, encoding: "utf8" });
  assert.match(human, /release-audit: PASS/);
  assert.match(human,
    /assets: 156 files, 7452278 bytes total \(budget 7452278\)/);
  assert.match(human, /unreferenced 8 files, 894535 bytes/);
  const json = JSON.parse(execFileSync(process.execPath,
    [TOOL, "--json"], { cwd: ROOT, encoding: "utf8" }));
  assert.equal(json.ok, true);
  assert.equal(json.assets.length, 156);
  assert.equal(json.summary.assetTotalBytes, 7452278);
});
