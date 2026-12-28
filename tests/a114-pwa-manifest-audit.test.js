"use strict";
/* A114 PWA / web-app-manifest + installability audit —
 * pins + mutation tests for the release-gate check in
 * tools/release-audit.js (pwa-manifest, rules in
 * tools/pwa-manifest-audit.js).
 *
 * Coverage checked first, not duplicated blindly: A92
 * marks manifest references for its asset split, A96 owns
 * og/twitter meta, A106 owns media structure/dimensions,
 * A37/A40 pin exact CSP text. None validated manifest
 * members, icon declared-vs-actual sizes, purpose values,
 * start_url/scope containment under /oddity-console/, or
 * theme-color/apple-touch coherence. A114 owns that.
 *
 * Real tree: NO manifest shipped (0 files, 0 links,
 * manifest-src 'none' on 21/21 pages) pinned explicitly
 * as known state, never a silent pass; 36 icon links,
 * 12 theme-color metas in 2 values (minority 3 pinned
 * hand-written pages), apple title/status metas on the
 * seven compiled pages with no apple-touch-icon pinned
 * known-legacy. No site/ bytes changed, no CACHE_VERSION
 * bump required. The A92 fixture manifest was brought up
 * to this gate (complete valid manifest, real 192/512
 * icons) and the A96 compiled-legacy fixture pages carry
 * the exact pinned apple-meta shape, not weakened.
 *
 * Mutations run on temp fixture trees only; the real
 * site/ is never mutated. Findings must carry path +
 * rule + counts only — values, URLs and colours never
 * echoed.
 *
 * Limits: static only; no browser ran, physical
 * installability is owner item A8, and with no manifest
 * shipped the site is not installable as a PWA today.
 * Same-model tests are not independent verification.
 * Rating stays 3.8/5. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");

const ROOT = path.join(__dirname, "..");
const { audit } = require(path.join(ROOT, "tools/release-audit.js"));
const pwa = require(path.join(ROOT, "tools/pwa-manifest-audit.js"));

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
  for (let x = 0; x < size; x++) row[4 + x * 4] = 255;
  const raw = Buffer.concat(
    Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function icoBuffer(size) {
  const header = Buffer.alloc(6 + 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header[6] = size === 256 ? 0 : size;
  header[7] = size === 256 ? 0 : size;
  header.writeUInt32LE(4, 6 + 8);
  header.writeUInt32LE(6 + 16, 6 + 12);
  return Buffer.concat([header, Buffer.alloc(4)]);
}
const SVG32 = "<svg xmlns=\"http://www.w3.org/2000/svg\" " +
  "viewBox=\"0 0 32 32\"><rect width=\"32\" height=\"32\"/></svg>\n";
const page = (headExtra = "", manifestSrc = "'none'") =>
  "<!DOCTYPE html>\n<html><head>" +
  "<meta http-equiv=\"Content-Security-Policy\" content=\"" +
  "default-src 'self'; manifest-src " + manifestSrc + "\">" +
  headExtra + "</head><body><p>x</p></body></html>\n";
const BASE_HEAD =
  "<meta name=\"theme-color\" content=\"#070705\">" +
  "<link rel=\"icon\" href=\"favicon.svg\" " +
  "type=\"image/svg+xml\" sizes=\"any\">" +
  "<link rel=\"apple-touch-icon\" href=\"apple.png\">" +
  "<meta name=\"apple-mobile-web-app-title\" content=\"Fixture\">";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a114-"));
  const all = {
    "site/index.html": page(BASE_HEAD),
    "site/favicon.svg": SVG32,
    "site/apple.png": pngBuffer(180),
    ...files,
  };
  for (const [rel, content] of Object.entries(all)) {
    if (content === null) continue;
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}
function auditFixture(files) {
  const dir = fixtureTree(files);
  try { return pwa.auditTree(dir); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const validManifest = () => ({
  name: "Fixture App", short_name: "Fixture",
  start_url: ".", scope: ".", display: "standalone",
  theme_color: "#070705", background_color: "#070705",
  icons: [
    { src: "images/icon-192.png", sizes: "192x192",
      type: "image/png", purpose: "any" },
    { src: "images/icon-512.png", sizes: "512x512",
      type: "image/png", purpose: "any maskable" },
  ],
});
function manifestFixture(manifest, options = {}) {
  const head = (options.head !== undefined ? options.head
    : "<meta name=\"theme-color\" content=\"#070705\">" +
      "<link rel=\"manifest\" href=\"manifest.webmanifest\">");
  return auditFixture({
    "site/index.html": page(head,
      options.manifestSrc || "'self'"),
    "site/manifest.webmanifest": typeof manifest === "string"
      ? manifest : JSON.stringify(manifest) + "\n",
    "site/images/icon-192.png": pngBuffer(192),
    "site/images/icon-512.png": pngBuffer(512),
    ...(options.files || {}),
  });
}
const details = (result) =>
  result.findings.map((f) => f.path + " " + f.detail);
function expectRule(result, rule, count = 1, atPath) {
  assert.equal(result.ok, false,
    "expected failure for " + rule);
  assert.ok(details(result).some((d) =>
    d.includes("pwa-manifest/" + rule + ": " + count +
      " occurrence(s)") &&
    (atPath === undefined || d.startsWith(atPath + " "))),
    rule + ":" + count + " in " + JSON.stringify(details(result)));
}
function expectClean(result) {
  assert.deepEqual(result.findings, [],
    "expected clean: " + JSON.stringify(details(result)));
  assert.equal(result.ok, true);
}

test("A114 real tree: pinned manifest absence + icon/theme state", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.pwaPages, 21);
  /* The absence is the pinned known state, not a pass
   * by omission: files, links and the flag all exact. */
  assert.deepEqual(pwa.PINNED_MANIFEST_ABSENCE,
    { manifestFiles: 0, manifestLinks: 0 });
  assert.equal(s.pwaManifestFiles, 0);
  assert.equal(s.pwaManifestLinks, 0);
  assert.equal(s.pwaManifestLinkedPages, 0);
  assert.equal(s.pwaManifestAbsentPinned, 1);
  assert.equal(s.pwaManifestBytes, 0);
  assert.equal(s.pwaManifestIcons, 0);
  assert.equal(s.pwaCspManifestNonePages, 21);
  assert.equal(s.pwaCspManifestSelfPages, 0);
  assert.equal(s.pwaCspManifestOtherPages, 0);
  assert.equal(s.pwaThemeColorMetas, 12);
  assert.equal(s.pwaThemeColorPages, 12);
  assert.equal(s.pwaThemeColorValues, 2);
  assert.equal(s.pwaThemeMinorityPages, 3);
  assert.equal(s.pwaThemeMinorityPinned, 3);
  assert.deepEqual([...pwa.PINNED_THEME_MINORITY_PAGES].sort(),
    ["domains/crypto/index.html", "domains/index.html",
     "index.html"]);
  assert.equal(s.pwaIconLinks, 36);
  assert.equal(s.pwaIconPages, 20);
  assert.equal(s.pwaIconTargets, 5);
  assert.equal(s.pwaAppleTouchIcons, 8);
  assert.equal(s.pwaAppleTouchPages, 8);
  assert.equal(s.pwaMaskIcons, 0);
  assert.equal(s.pwaIconSizesDeclared, 8);
  assert.equal(s.pwaDimensionsChecked, 8);
  assert.equal(s.pwaIconWithoutThemePages, 8);
  assert.equal(s.pwaThemeWithoutIconPages, 0);
  assert.equal(s.pwaAppleTitleMetas, 7);
  assert.equal(s.pwaAppleStatusBarMetas, 7);
  assert.equal(s.pwaAppleCapableMetas, 0);
  assert.equal(s.pwaMobileCapableMetas, 0);
  assert.equal(s.pwaApplicationNameMetas, 0);
  assert.equal(s.pwaMsApplicationMetas, 0);
  assert.equal(s.pwaKnownLegacy, 7);
  assert.equal(Object.keys(pwa.KNOWN_LEGACY).length, 7);
  for (const pinned of Object.keys(pwa.KNOWN_LEGACY)) {
    assert.deepEqual(pwa.KNOWN_LEGACY[pinned],
      { "apple-meta-without-icon": 1 }, pinned);
    assert.ok(fs.existsSync(path.join(ROOT, pinned)),
      "pinned page must exist in real tree: " + pinned);
  }
  const standalone = pwa.auditTree(ROOT);
  expectClean(standalone);
  assert.equal(standalone.summary.pwaManifestAbsentPinned, 1);
});

test("A114 fixture baselines: absence and valid manifest clean", () => {
  const absent = auditFixture({});
  expectClean(absent);
  assert.equal(absent.summary.pwaManifestAbsentPinned, 1);
  assert.equal(absent.summary.pwaIconLinks, 2);
  assert.equal(absent.summary.pwaDimensionsChecked, 1);
  assert.equal(absent.summary.pwaCspManifestNonePages, 1);
  const present = manifestFixture(validManifest());
  expectClean(present);
  assert.equal(present.summary.pwaManifestFiles, 1);
  assert.equal(present.summary.pwaManifestLinks, 1);
  assert.equal(present.summary.pwaManifestAbsentPinned, 0);
  assert.equal(present.summary.pwaManifestIcons, 2);
  assert.equal(present.summary.pwaDimensionsChecked, 2);
  assert.equal(present.summary.pwaCspManifestSelfPages, 1);
  /* Root-absolute under the deployed base, extensionless
   * start_url, rgb() theme agreeing with the meta. */
  const m = validManifest();
  m.start_url = "/oddity-console/";
  m.scope = "/oddity-console/";
  m.theme_color = "rgb(7, 7, 5)";
  m.icons[0].src = "/oddity-console/images/icon-192.png";
  expectClean(manifestFixture(m));
});

test("A114 mutation: manifest link classes + CSP + theme coherence", () => {
  const linkPage = (href, manifestSrc) => auditFixture({
    "site/index.html": page(
      "<link rel=\"manifest\" href=\"" + href + "\">",
      manifestSrc),
  });
  expectRule(linkPage("https://example.com/m.webmanifest"),
    "manifest-link-external", 1, "site/index.html");
  expectRule(linkPage("//example.com/m.webmanifest"),
    "manifest-link-external");
  expectRule(linkPage("javascript:alert(1)"),
    "manifest-link-scheme");
  expectRule(linkPage("data:application/json,{}"),
    "manifest-link-scheme");
  expectRule(linkPage("missing.webmanifest"),
    "manifest-link-unresolved");
  expectRule(linkPage("/other/manifest.webmanifest"),
    "manifest-link-unresolved");
  expectRule(linkPage(""),
    "manifest-link-unresolved");
  /* Duplicate link, unlinked file, CSP-blocked link. */
  expectRule(manifestFixture(validManifest(), {
    head: "<meta name=\"theme-color\" content=\"#070705\">" +
      "<link rel=\"manifest\" href=\"manifest.webmanifest\">" +
      "<link rel=\"manifest\" href=\"manifest.webmanifest\">",
  }), "manifest-link-duplicate", 1, "site/index.html");
  expectRule(auditFixture({
    "site/manifest.webmanifest":
      JSON.stringify(validManifest()) + "\n",
    "site/images/icon-192.png": pngBuffer(192),
    "site/images/icon-512.png": pngBuffer(512),
  }), "manifest-unlinked", 1, "site/manifest.webmanifest");
  expectRule(manifestFixture(validManifest(),
    { manifestSrc: "'none'" }),
    "manifest-csp-blocked", 1, "site/index.html");
  const m = validManifest();
  m.theme_color = "#111111";
  expectRule(manifestFixture(m),
    "manifest-theme-meta-mismatch", 1, "site/index.html");
});

test("A114 mutation: manifest JSON shape and member types", () => {
  expectRule(manifestFixture("{not json"),
    "manifest-json-invalid", 1, "site/manifest.webmanifest");
  expectRule(manifestFixture("[]\n"), "manifest-json-invalid");
  const dup = JSON.stringify(validManifest())
    .replace("\"name\":\"Fixture App\"",
      "\"name\":\"Fixture App\",\"name\":\"Other\"");
  expectRule(manifestFixture(dup), "manifest-duplicate-key", 1);
  let m = validManifest();
  m.bogus_member = 1; m.other_member = 2;
  expectRule(manifestFixture(m), "manifest-unknown-member", 2);
  m = validManifest();
  m.orientation = "sideways"; m.dir = "up";
  m.lang = "en_US!"; m.categories = "news";
  m.description = 42; m.prefer_related_applications = "yes";
  expectRule(manifestFixture(m),
    "manifest-member-type-invalid", 6);
  m = validManifest(); delete m.name;
  expectRule(manifestFixture(m), "manifest-name-invalid");
  m = validManifest(); m.name = "x".repeat(101);
  expectRule(manifestFixture(m), "manifest-name-invalid");
  m = validManifest(); m.short_name = "x".repeat(31);
  expectRule(manifestFixture(m), "manifest-short-name-invalid");
  m = validManifest(); delete m.start_url;
  expectRule(manifestFixture(m), "manifest-start-url-invalid");
  m = validManifest(); m.scope = 42;
  expectRule(manifestFixture(m), "manifest-scope-invalid");
  m = validManifest(); m.id = 42;
  expectRule(manifestFixture(m), "manifest-id-invalid");
});

test("A114 mutation: manifest URL classes and scope containment", () => {
  const withField = (fn) => {
    const m = validManifest(); fn(m);
    return manifestFixture(m);
  };
  expectRule(withField((m) => {
    m.start_url = "https://example.com/"; }),
    "manifest-url-external");
  expectRule(withField((m) => {
    m.scope = "https://example.com/app/"; }),
    "manifest-url-external");
  expectRule(withField((m) => {
    m.icons[0].src = "javascript:alert(1)"; }),
    "manifest-url-scheme");
  expectRule(withField((m) => {
    m.share_target = { action: "data:text/html,x" }; }),
    "manifest-url-scheme");
  expectRule(withField((m) => { m.start_url = "/other/"; }),
    "manifest-url-escapes-base");
  expectRule(withField((m) => {
    m.start_url = "https://tjforstner-web.github.io/other/"; }),
    "manifest-url-escapes-base");
  expectRule(withField((m) => { m.start_url = "../outside/"; }),
    "manifest-url-escapes-base");
  expectRule(withField((m) => { m.start_url = "./my app/"; }),
    "manifest-url-invalid");
  expectRule(withField((m) => { m.start_url = "./nope/"; }),
    "manifest-start-url-unresolved");
  expectRule(withField((m) => { m.scope = "./app/"; }),
    "manifest-start-url-outside-scope");
  expectRule(withField((m) => {
    m.shortcuts = [{ name: "Nope", url: "./nope/" }]; }),
    "manifest-start-url-unresolved");
  /* Related-application store URLs are the documented
   * external exception; dangerous schemes still fail. */
  expectClean(withField((m) => {
    m.related_applications = [{ platform: "play",
      url: "https://example.com/store/app" }]; }));
  expectRule(withField((m) => {
    m.related_applications = [{ platform: "play",
      url: "javascript:alert(1)" }]; }),
    "manifest-url-scheme");
});

test("A114 mutation: display and colour shape", () => {
  const withField = (fn) => {
    const m = validManifest(); fn(m);
    return manifestFixture(m);
  };
  expectRule(withField((m) => { delete m.display; }),
    "manifest-display-invalid");
  expectRule(withField((m) => { m.display = "windowed"; }),
    "manifest-display-invalid");
  expectRule(withField((m) => { m.display = "browser"; }),
    "manifest-display-not-installable");
  expectRule(withField((m) => {
    m.display_override = ["standalone", "bogus"]; }),
    "manifest-display-override-invalid");
  expectClean(withField((m) => {
    m.display_override = ["window-controls-overlay",
      "standalone"]; }));
  expectRule(withField((m) => {
    m.theme_color = "not-a-colour";
    m.background_color = "#12345"; }),
    "manifest-color-invalid", 2);
  expectRule(withField((m) => { delete m.background_color; }),
    "manifest-color-invalid", 1);
  /* Colour shape unit checks: equivalent spellings fold,
   * out-of-range and non-absolute forms reject. */
  assert.equal(pwa.normalizeColor("#070705"), "#070705");
  assert.equal(pwa.normalizeColor("#FFF"), "#ffffff");
  assert.equal(pwa.normalizeColor("rgb(7,7,5)"), "#070705");
  assert.equal(pwa.normalizeColor("rgb(7 7 5 / 1)"), "#070705");
  assert.equal(pwa.normalizeColor("rebeccapurple"),
    "rebeccapurple");
  assert.ok(pwa.isValidColor("hsl(120, 50%, 50%)"));
  assert.ok(!pwa.isValidColor("rgb(300, 0, 0)"));
  assert.ok(!pwa.isValidColor("currentcolor"));
  assert.ok(!pwa.isValidColor("oklch(0.5 0.1 120)"));
  assert.ok(!pwa.isValidColor(""));
});

test("A114 mutation: manifest icon entries, sizes, purpose, coverage", () => {
  const withIcons = (icons, files) => {
    const m = validManifest(); m.icons = icons;
    return manifestFixture(m, { files });
  };
  const icon192 = { src: "images/icon-192.png",
    sizes: "192x192", type: "image/png", purpose: "any" };
  const icon512 = { src: "images/icon-512.png",
    sizes: "512x512", type: "image/png", purpose: "any" };
  expectRule(withIcons(undefined), "manifest-icons-invalid");
  expectRule(withIcons([]), "manifest-icons-invalid");
  expectRule(withIcons([{ sizes: "192x192" }, icon512]),
    "manifest-icon-entry-invalid");
  expectRule(withIcons([{ ...icon192, bogus: 1 }, icon512]),
    "manifest-icon-entry-invalid");
  expectRule(withIcons(
    [{ src: icon192.src, type: "image/png" }, icon512]),
    "manifest-icon-sizes-invalid");
  expectRule(withIcons(
    [{ ...icon192, sizes: "192" }, icon512]),
    "manifest-icon-sizes-invalid");
  expectRule(withIcons(
    [{ ...icon192, sizes: "any" }, icon512]),
    "manifest-icon-sizes-invalid");
  expectRule(withIcons(
    [{ ...icon192, sizes: "192x192 192x192" }, icon512]),
    "manifest-icon-sizes-invalid");
  expectRule(withIcons(
    [{ ...icon192, purpose: "any maskabel" }, icon512]),
    "manifest-icon-purpose-invalid");
  expectRule(withIcons(
    [{ ...icon192, purpose: "any any" }, icon512]),
    "manifest-icon-purpose-invalid");
  expectRule(withIcons(
    [{ ...icon192, type: "text/html" }, icon512]),
    "manifest-icon-type-invalid");
  expectRule(withIcons(
    [{ ...icon192, type: "image/jpeg" }, icon512]),
    "manifest-icon-type-mismatch");
  expectRule(withIcons(
    [{ src: "images/icon.txt", sizes: "192x192" }, icon512],
    { "site/images/icon.txt": "not an image\n" }),
    "manifest-icon-format");
  expectRule(withIcons(
    [{ ...icon192, src: "images/missing.png" }, icon512]),
    "manifest-icon-unresolved");
  expectRule(withIcons(
    [{ ...icon192, sizes: "256x256" }, icon512]),
    "manifest-icon-size-mismatch");
  expectRule(withIcons([icon192]),
    "manifest-icon-coverage", 1);
  expectRule(withIcons([
    { ...icon192, purpose: "monochrome" },
    { ...icon512, purpose: "monochrome" }]),
    "manifest-icon-coverage", 2);
  expectRule(withIcons([
    { src: "favicon.svg", sizes: "any",
      type: "image/svg+xml", purpose: "any" }]),
    "manifest-icon-coverage", 2);
  /* Screenshot entries share the size-truth rule. */
  const m = validManifest();
  m.screenshots = [{ src: "images/icon-192.png",
    sizes: "512x512", type: "image/png" }];
  expectRule(manifestFixture(m), "manifest-icon-size-mismatch");
});

test("A114 mutation: theme-color shape, duplicates, consistency", () => {
  const themePage = (head) => auditFixture({
    "site/index.html": page(head),
  });
  expectRule(themePage(
    "<meta name=\"theme-color\" content=\"bogus-colour\">"),
    "theme-color-invalid", 1, "site/index.html");
  expectRule(themePage(
    "<meta name=\"theme-color\" content=\"#070705\">" +
    "<meta name=\"theme-color\" content=\"#070705\">"),
    "theme-color-duplicate");
  /* Distinct media variants are legitimate. */
  expectClean(themePage(BASE_HEAD +
    "<meta name=\"theme-color\" content=\"#ffffff\" " +
    "media=\"(prefers-color-scheme: dark)\">"));
  /* Minority value on an unpinned page fails; the same
   * split with the minority on the pinned home page is
   * the known state and passes. */
  const minority = auditFixture({
    "site/index.html": null,
    "site/a.html": page(
      "<meta name=\"theme-color\" content=\"#070705\">"),
    "site/b.html": page(
      "<meta name=\"theme-color\" content=\"#070705\">"),
    "site/c.html": page(
      "<meta name=\"theme-color\" content=\"#000000\">"),
  });
  expectRule(minority, "theme-color-inconsistent", 1,
    "site/c.html");
  const pinned = auditFixture({
    "site/index.html": page(
      "<meta name=\"theme-color\" content=\"#000000\">"),
    "site/a.html": page(
      "<meta name=\"theme-color\" content=\"#070705\">"),
    "site/b.html": page(
      "<meta name=\"theme-color\" content=\"#070705\">"),
  });
  expectClean(pinned);
  assert.equal(pinned.summary.pwaThemeMinorityPinned, 1);
});

test("A114 mutation: icon link resolution, sizes, type, duplicates", () => {
  const iconPage = (head, files) => auditFixture({
    "site/index.html": page(head), ...(files || {}),
  });
  expectRule(iconPage(
    "<link rel=\"icon\" href=\"https://example.com/i.png\">"),
    "icon-link-external");
  expectRule(iconPage(
    "<link rel=\"icon\" href=\"data:image/png;base64,AAAA\">"),
    "icon-link-scheme");
  expectRule(iconPage(
    "<link rel=\"icon\" href=\"missing.png\">"),
    "icon-link-unresolved");
  expectRule(iconPage(
    "<link rel=\"icon\" href=\"favicon.svg\" sizes=\"bogus\">"),
    "icon-sizes-invalid");
  expectRule(iconPage(
    "<link rel=\"icon\" href=\"favicon.svg\" sizes=\"16x16\">"),
    "icon-size-mismatch");
  expectRule(iconPage(
    "<link rel=\"icon\" href=\"favicon.svg\" type=\"text/html\">"),
    "icon-type-invalid");
  expectRule(iconPage(
    "<link rel=\"icon\" href=\"favicon.svg\" type=\"image/png\">"),
    "icon-type-mismatch");
  expectRule(iconPage(
    "<link rel=\"icon\" href=\"notes.txt\">",
    { "site/notes.txt": "x\n" }),
    "icon-format");
  expectRule(iconPage(
    "<link rel=\"icon\" href=\"favicon.svg\" sizes=\"any\">" +
    "<link rel=\"icon\" href=\"favicon.svg\" sizes=\"any\">"),
    "icon-duplicate");
  /* ICO declared size must be an actual ICO entry. */
  expectClean(iconPage(
    "<link rel=\"icon\" href=\"favicon.ico\" sizes=\"32x32\">",
    { "site/favicon.ico": icoBuffer(32) }));
  expectRule(iconPage(
    "<link rel=\"icon\" href=\"favicon.ico\" sizes=\"16x16\">",
    { "site/favicon.ico": icoBuffer(32) }),
    "icon-size-mismatch");
});

test("A114 mutation: apple/mask/capable/msapplication coherence", () => {
  const headPage = (head, files) => auditFixture({
    "site/index.html": page(head), ...(files || {}),
  });
  expectRule(headPage(
    "<link rel=\"apple-touch-icon\" href=\"favicon.svg\">"),
    "apple-touch-icon-format");
  expectRule(headPage(
    "<link rel=\"apple-touch-icon\" href=\"small.png\">",
    { "site/small.png": pngBuffer(32) }),
    "apple-touch-icon-size-invalid");
  const inconsistent = auditFixture({
    "site/index.html": null,
    "site/a.html": page(
      "<link rel=\"apple-touch-icon\" href=\"a.png\">"),
    "site/b.html": page(
      "<link rel=\"apple-touch-icon\" href=\"b.png\">"),
    "site/a.png": pngBuffer(180),
    "site/b.png": pngBuffer(180),
  });
  expectRule(inconsistent, "apple-touch-icon-inconsistent", 1,
    "site/b.html");
  expectRule(headPage(BASE_HEAD +
    "<meta name=\"apple-mobile-web-app-status-bar-style\" " +
    "content=\"purple\">"),
    "apple-meta-invalid");
  expectRule(headPage(BASE_HEAD +
    "<meta name=\"apple-mobile-web-app-title\" " +
    "content=\"Again\">"),
    "apple-meta-invalid");
  expectRule(headPage(
    "<meta name=\"apple-mobile-web-app-title\" " +
    "content=\"Fixture\">"),
    "apple-meta-without-icon", 1, "site/index.html");
  expectRule(headPage(
    "<meta name=\"mobile-web-app-capable\" content=\"maybe\">"),
    "web-app-capable-invalid");
  expectRule(headPage(
    "<meta name=\"apple-mobile-web-app-capable\" " +
    "content=\"yes\">" +
    "<link rel=\"icon\" href=\"favicon.svg\">"),
    "web-app-capable-incoherent");
  expectClean(headPage(BASE_HEAD +
    "<meta name=\"apple-mobile-web-app-capable\" " +
    "content=\"yes\">"));
  expectRule(headPage(
    "<link rel=\"mask-icon\" href=\"favicon.svg\" " +
    "color=\"bogus-colour\">"),
    "mask-icon-invalid");
  expectRule(headPage(
    "<link rel=\"mask-icon\" href=\"apple.png\" " +
    "color=\"#000000\">"),
    "mask-icon-invalid");
  expectRule(headPage(
    "<meta name=\"msapplication-TileColor\" " +
    "content=\"bogus-colour\">"),
    "msapplication-invalid");
  expectRule(headPage(
    "<meta name=\"msapplication-TileImage\" " +
    "content=\"missing.png\">"),
    "msapplication-unresolved");
});

test("A114 compiled-legacy pin: exact shape passes, fix is stale", () => {
  const compiledHead =
    "<meta name=\"theme-color\" content=\"#070705\">" +
    "<link rel=\"icon\" href=\"../favicon.svg\" " +
    "type=\"image/svg+xml\">" +
    "<meta name=\"apple-mobile-web-app-title\" " +
    "content=\"Fixture\">" +
    "<meta name=\"apple-mobile-web-app-status-bar-style\" " +
    "content=\"black\">";
  const exact = auditFixture({
    "site/index.html": null,
    "site/annexation/index.html": page(compiledHead),
  });
  expectClean(exact);
  assert.equal(exact.summary.pwaKnownLegacy, 1);
  const fixed = auditFixture({
    "site/index.html": null,
    "site/annexation/index.html": page(compiledHead +
      "<link rel=\"apple-touch-icon\" href=\"../apple.png\">"),
  });
  expectRule(fixed, "apple-meta-without-icon", 0,
    "site/annexation/index.html");
  assert.ok(details(fixed).some((d) =>
    d.includes("known-legacy pin is 1")),
    "stale-pin wording: " + JSON.stringify(details(fixed)));
  /* applyKnownLegacy unit contract. */
  const applied = pwa.applyKnownLegacy(
    "site/annexation/index.html",
    [{ rule: "apple-meta-without-icon", count: 2 }]);
  assert.equal(applied.knownLegacy, 0);
  assert.deepEqual(applied.findings,
    [{ rule: "apple-meta-without-icon", count: 2, pinned: 1 }]);
});

test("A114 inventory, value withholding, CLI", () => {
  const empty = auditFixture({ "site/index.html": null });
  assert.equal(empty.ok, false);
  assert.ok(details(empty).some((d) =>
    d.includes("pwa-manifest/inventory")));
  const marker = "MARKER7f3a9-secret-value";
  const m = validManifest();
  m.start_url = "https://example.com/" + marker;
  m.theme_color = marker;
  const leaked = manifestFixture(m, {
    head: "<meta name=\"theme-color\" content=\"" + marker +
      "\"><link rel=\"manifest\" " +
      "href=\"manifest.webmanifest\">",
  });
  assert.equal(leaked.ok, false);
  assert.ok(!JSON.stringify(leaked.findings).includes(marker),
    "findings must never echo values");
  const human = execFileSync(process.execPath,
    [path.join(ROOT, "tools/pwa-manifest-audit.js")],
    { encoding: "utf8" });
  assert.match(human, /pwa-manifest-audit: PASS/);
  assert.match(human, /absence pinned 1/);
  const json = JSON.parse(execFileSync(process.execPath,
    [path.join(ROOT, "tools/pwa-manifest-audit.js"), "--json"],
    { encoding: "utf8" }));
  assert.equal(json.summary.pwaManifestAbsentPinned, 1);
  const usage = spawnSync(process.execPath,
    [path.join(ROOT, "tools/pwa-manifest-audit.js"), "--bogus"],
    { encoding: "utf8" });
  assert.equal(usage.status, 2);
  /* URL classifier unit contract. */
  assert.equal(pwa.classifyManifestUrl(".", "").cls, "local");
  assert.equal(pwa.classifyManifestUrl(
    "/oddity-console/app/", "").urlPath,
    "/oddity-console/app/");
  assert.equal(pwa.classifyManifestUrl(
    "javascript:x", "").cls, "scheme");
  assert.equal(pwa.classifyManifestUrl(
    "../x", "").cls, "escapes");
});
