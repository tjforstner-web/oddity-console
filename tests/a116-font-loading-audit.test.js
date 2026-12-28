"use strict";
/* A116 font-loading audit — pins + mutation tests for
 * the release-gate check in tools/release-audit.js
 * (font-loading, rules in tools/font-loading-audit.js).
 *
 * Coverage checked first, not duplicated blindly: A102
 * owns generic CSS url()/@import classification, A110
 * hint-loading mechanics, A92 referenced/orphan marking,
 * A106 media magic, A37/A40 exact CSP text. None derived
 * font-loading consequences: @font-face descriptor/src/
 * display grammar, Google Fonts URL grammar and
 * preconnect pairing, CSP font-src/style-src vs the
 * origins a page actually uses, font preload usage,
 * stack generic fallbacks, undefined stack families, or
 * shipped font-file magic. A116 owns that.
 *
 * Real tree (43a91a7): 21 pages, 11 CSS files, 47
 * stylesheet links (40 local, 7 Google Fonts with
 * correct preconnect pairs), 71 @font-face rules all
 * local woff2 with font-display swap resolving to
 * 23 shipped woff2 files, 88 stacks all generic-backed,
 * clean under every rule — empty known-legacy pin set,
 * zero site/ bytes changed, no CACHE_VERSION bump.
 *
 * Mutations run on temp fixture trees only; the real
 * site/ is never mutated. Findings must carry path +
 * rule + counts only — URLs, hrefs, family names and
 * CSP tokens never echoed.
 *
 * Limits: static only; nothing is fetched, rendering
 * and physical-device behaviour are owner item A8.
 * Same-model tests are not independent verification.
 * Rating stays 3.8/5. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const { audit } = require(path.join(ROOT, "tools/release-audit.js"));
const font = require(path.join(ROOT, "tools/font-loading-audit.js"));

/* Minimal woff2-shaped buffer: magic + declared length
 * equal to the file size (header truth, like A106). */
function woff2Buffer(total = 64, fill = 0) {
  const buf = Buffer.alloc(total, fill);
  buf.write("wOF2", 0, "latin1");
  buf.writeUInt32BE(total, 8);
  return buf;
}
const MAIN_CSS =
  "@font-face{font-family:\"Fixture Sans\";" +
  "src:url(../fonts/fixture.woff2) format(\"woff2\");" +
  "font-weight:400;font-style:normal;font-display:swap}\n" +
  "body{font-family:\"Fixture Sans\",system-ui,sans-serif}\n";
const page = (headExtra = "",
    csp = "default-src 'self'; font-src 'self'; " +
      "style-src 'self'") =>
  "<!DOCTYPE html>\n<html><head>" +
  "<meta http-equiv=\"Content-Security-Policy\" content=\"" +
  csp + "\">" +
  "<link rel=\"stylesheet\" href=\"css/main.css\">" +
  headExtra + "</head><body><p>x</p></body></html>\n";
const GF_LINK = "<link rel=\"stylesheet\" " +
  "href=\"https://fonts.googleapis.com/css2?" +
  "family=Inter:wght@400;700&display=swap\">";
const GF_PRECONNECT =
  "<link rel=\"preconnect\" " +
  "href=\"https://fonts.googleapis.com\">" +
  "<link rel=\"preconnect\" " +
  "href=\"https://fonts.gstatic.com\" crossorigin>";
const GF_CSP = "default-src 'self'; " +
  "font-src https://fonts.gstatic.com; " +
  "style-src 'self' https://fonts.googleapis.com";
const PLAIN_CSS =
  "body{font-family:Inter,system-ui,sans-serif}\n";
const gfPage = (headExtra = "", csp = GF_CSP) =>
  "<!DOCTYPE html>\n<html><head>" +
  "<meta http-equiv=\"Content-Security-Policy\" content=\"" +
  csp + "\">" +
  GF_PRECONNECT + GF_LINK +
  "<link rel=\"stylesheet\" href=\"css/plain.css\">" +
  headExtra + "</head><body><p>x</p></body></html>\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a116-"));
  const all = {
    "site/index.html": page(),
    "site/css/main.css": MAIN_CSS,
    "site/css/plain.css": PLAIN_CSS,
    "site/fonts/fixture.woff2": woff2Buffer(),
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
  try { return font.auditTree(dir); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const details = (result) =>
  result.findings.map((f) => f.path + " " + f.detail);
function expectRule(result, rule, count = 1, atPath) {
  assert.equal(result.ok, false,
    "expected failure for " + rule);
  assert.ok(details(result).some((d) =>
    d.includes("font-loading/" + rule + ": " + count +
      " occurrence(s)") &&
    (atPath === undefined || d.startsWith(atPath + " "))),
    rule + ":" + count + " in " + JSON.stringify(details(result)));
}
function expectClean(result) {
  assert.deepEqual(result.findings, [],
    "expected clean: " + JSON.stringify(details(result)));
  assert.equal(result.ok, true);
}
const cssPage = (css, headExtra, csp) => auditFixture({
  "site/css/main.css": css,
  ...(headExtra !== undefined || csp !== undefined
    ? { "site/index.html": page(headExtra || "", csp) }
    : {}),
});

test("A116 real tree: font surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.fontPages, 21);
  assert.equal(s.fontCssFiles, 11);
  assert.equal(s.fontUnloadedCssFiles, 0);
  assert.equal(s.fontInlineStyleBlocks, 0);
  assert.equal(s.fontStylesheetLinks, 47);
  assert.equal(s.fontLocalStylesheets, 40);
  assert.equal(s.fontGoogleLinks, 7);
  assert.equal(s.fontGooglePages, 7);
  assert.equal(s.fontGoogleFamilies, 21);
  assert.equal(s.fontPreconnectLinks, 14);
  assert.equal(s.fontPreloads, 0);
  assert.equal(s.fontFaceRules, 71);
  assert.equal(s.fontFaceFamilies, 7);
  assert.equal(s.fontSrcUrls, 71);
  assert.equal(s.fontSrcLocalUrls, 71);
  assert.equal(s.fontSrcLocalItems, 0);
  assert.equal(s.fontFiles, 23);
  assert.equal(s.fontBytes, 684212);
  assert.equal(s.fontStacks, 88);
  assert.equal(s.fontStacksGeneric, 88);
  assert.equal(s.fontStacksUnresolvedVar, 0);
  assert.equal(s.fontReferencedFamilies, 18);
  assert.equal(s.fontKnownLocalFamiliesUsed, 12);
  assert.equal(s.fontCspFontSelfPages, 9);
  assert.equal(s.fontCspFontNonePages, 5);
  assert.equal(s.fontCspFontGooglePages, 7);
  assert.equal(s.fontCspFontOtherPages, 0);
  assert.equal(s.fontCspStyleSelfPages, 13);
  assert.equal(s.fontCspStyleNonePages, 1);
  assert.equal(s.fontCspStyleGooglePages, 7);
  assert.equal(s.fontCspStyleOtherPages, 0);
  assert.equal(s.fontKnownLegacy, 0);
  assert.deepEqual(font.KNOWN_LEGACY, {});
  assert.equal(font.RULES.length, 32);
  assert.equal(new Set(font.RULES).size, 32);
});

test("A116 clean fixtures: local faces and Google Fonts", () => {
  expectClean(auditFixture({}));
  expectClean(auditFixture({ "site/index.html": gfPage() }));
  /* Variable weight range + unicode-range + local() src. */
  expectClean(cssPage(
    "@font-face{font-family:\"Fixture Sans\";" +
    "src:local(\"Fixture Sans\")," +
    "url(../fonts/fixture.woff2) format(\"woff2\");" +
    "font-weight:100 900;font-style:oblique 10deg;" +
    "font-display:optional;unicode-range:U+0000-00FF}\n" +
    "body{font:italic 700 1rem/1.4 \"Fixture Sans\",serif}\n"));
  /* var() stack resolution + shorthand clamp size. */
  expectClean(cssPage(
    ":root{--stack:\"Fixture Sans\",sans-serif}\n" +
    MAIN_CSS.split("\n")[0] + "\n" +
    "body{font-family:var(--stack)}\n" +
    "h1{font:600 clamp(1rem,4vw,2rem)/1.1 Georgia,serif}\n"));
});

test("A116 stylesheet link rules", () => {
  expectRule(auditFixture({ "site/index.html": page(
    "<link rel=\"stylesheet\" " +
    "href=\"https://example.com/x.css\">") }),
    "stylesheet-external-unapproved", 1, "site/index.html");
  expectRule(auditFixture({ "site/index.html": page(
    "<link rel=\"stylesheet\" " +
    "href=\"data:text/css,body{}\">") }),
    "stylesheet-scheme");
  expectRule(auditFixture({ "site/index.html": page(
    "<link rel=\"stylesheet\" href=\"css/missing.css\">") }),
    "stylesheet-unresolved");
  expectRule(auditFixture({ "site/index.html": page(
    "<link rel=\"stylesheet\" href=\"/elsewhere.css\">") }),
    "stylesheet-unresolved");
  expectRule(auditFixture({ "site/index.html": page(
    "<link rel=\"stylesheet\" href=\"css/main.css\">") }),
    "duplicate-stylesheet");
});

test("A116 Google Fonts URL, display, preconnect, duplicates", () => {
  const gf = (href, head = GF_PRECONNECT) => auditFixture({
    "site/index.html":
      "<!DOCTYPE html>\n<html><head>" +
      "<meta http-equiv=\"Content-Security-Policy\" " +
      "content=\"" + GF_CSP + "\">" + head +
      "<link rel=\"stylesheet\" href=\"" + href + "\">" +
      "<link rel=\"stylesheet\" href=\"css/plain.css\">" +
      "</head><body><p>x</p></body></html>\n",
  });
  const base = "https://fonts.googleapis.com/css2?";
  expectRule(gf(base + "family=Inter&display=swap&bogus=1"),
    "google-fonts-url-invalid");
  expectRule(gf(base + "display=swap"),
    "google-fonts-url-invalid");
  expectRule(gf(base +
    "family=Inter:wght,ital@400,0&display=swap"),
    "google-fonts-url-invalid");
  expectRule(gf(base + "family=Inter:wght@400..2000" +
    "&display=swap"), "google-fonts-url-invalid");
  expectRule(gf(base + "family=Inter:ital@2&display=swap"),
    "google-fonts-url-invalid");
  expectRule(gf("https://fonts.googleapis.com/css3?" +
    "family=Inter&display=swap"), "google-fonts-url-invalid");
  expectRule(gf(base + "family=Inter"),
    "google-fonts-display-invalid");
  expectRule(gf(base + "family=Inter&display=bogus"),
    "google-fonts-display-invalid");
  expectRule(gf(base + "family=Inter&display=swap", ""),
    "google-fonts-preconnect-missing", 2);
  expectRule(gf(base + "family=Inter&display=swap",
    "<link rel=\"preconnect\" " +
    "href=\"https://fonts.googleapis.com\" crossorigin>" +
    "<link rel=\"preconnect\" " +
    "href=\"https://fonts.gstatic.com\">"),
    "google-fonts-preconnect-missing", 2);
  expectRule(auditFixture({ "site/index.html": page(
    "<link rel=\"preconnect\" " +
    "href=\"https://fonts.gstatic.com\" crossorigin>") }),
    "font-preconnect-unpaired");
  expectRule(gf(base +
    "family=Inter&family=Inter&display=swap"),
    "duplicate-font-request");
  /* Family both Google-requested and locally defined. */
  expectRule(auditFixture({
    "site/index.html":
      "<!DOCTYPE html>\n<html><head>" +
      "<meta http-equiv=\"Content-Security-Policy\" " +
      "content=\"default-src 'self'; " +
      "font-src 'self' https://fonts.gstatic.com; " +
      "style-src 'self' https://fonts.googleapis.com\">" +
      GF_PRECONNECT +
      "<link rel=\"stylesheet\" href=\"" + base +
      "family=Fixture+Sans&display=swap\">" +
      "<link rel=\"stylesheet\" href=\"css/plain.css\">" +
      "</head><body><p>x</p></body></html>\n",
    "site/css/plain.css": MAIN_CSS,
  }), "duplicate-font-request");
});

test("A116 CSP font/style consistency rules", () => {
  expectRule(auditFixture({ "site/index.html": page("",
    "default-src 'self'; font-src 'none'; " +
    "style-src 'self'") }), "csp-font-src-blocked");
  expectRule(auditFixture({ "site/index.html": gfPage("",
    "default-src 'self'; font-src 'self'; " +
    "style-src 'self' https://fonts.googleapis.com") }),
    "csp-font-src-blocked");
  expectRule(auditFixture({ "site/index.html": page("",
    "default-src 'self'; font-src 'self' data:; " +
    "style-src 'self'") }), "csp-font-src-broad");
  expectRule(auditFixture({ "site/index.html": page("",
    "default-src 'self'; font-src *; style-src 'self'") }),
    "csp-font-src-broad");
  expectRule(auditFixture({ "site/index.html": page("",
    "default-src 'self'; " +
    "font-src 'self' https://example.com; " +
    "style-src 'self'") }), "csp-font-src-unused");
  expectRule(auditFixture({ "site/index.html": page("",
    "default-src 'self'; font-src 'self'; " +
    "style-src 'none'") }), "csp-style-src-blocked");
  expectRule(auditFixture({ "site/index.html": page(
    "<style>body{color:red}</style>") }),
    "csp-style-src-blocked");
  expectRule(auditFixture({ "site/index.html": page("",
    "default-src 'self'; font-src 'self'; " +
    "style-src 'self' https:") }), "csp-style-src-broad");
  expectRule(auditFixture({ "site/index.html": page("",
    "default-src 'self'; font-src 'self'; " +
    "style-src 'self' https://example.com") }),
    "csp-style-src-unused-origin");
  expectRule(auditFixture({ "site/index.html": page("",
    "default-src 'self'; font-src 'self'; " +
    "font-src 'none'; style-src 'self'") }),
    "csp-font-directive-incoherent");
  expectRule(auditFixture({ "site/index.html": page("",
    "default-src 'self'; font-src 'none' 'self'; " +
    "style-src 'self'") }), "csp-font-directive-incoherent");
  expectRule(auditFixture({ "site/index.html": page("",
    "script-src 'none'") }),
    "csp-font-directive-incoherent", 2);
});

test("A116 font preload rules", () => {
  expectClean(auditFixture({ "site/index.html": page(
    "<link rel=\"preload\" as=\"font\" crossorigin " +
    "type=\"font/woff2\" href=\"fonts/fixture.woff2\">") }));
  expectRule(auditFixture({ "site/index.html": page(
    "<link rel=\"preload\" as=\"font\" crossorigin " +
    "type=\"font/woff\" href=\"fonts/fixture.woff2\">") }),
    "font-preload-invalid");
  expectRule(auditFixture({ "site/index.html": page(
    "<link rel=\"preload\" as=\"font\" crossorigin " +
    "href=\"css/main.css\">") }), "font-preload-invalid");
  expectRule(auditFixture({ "site/index.html": page(
    "<link rel=\"preload\" as=\"font\" crossorigin " +
    "href=\"https://example.com/f.woff2\">") }),
    "font-preload-invalid");
  expectRule(auditFixture({
    "site/index.html": page(
      "<link rel=\"preload\" as=\"font\" crossorigin " +
      "type=\"font/woff2\" href=\"fonts/other.woff2\">"),
    "site/fonts/other.woff2": woff2Buffer(64, 7),
  }), "font-preload-unused");
});

test("A116 @font-face descriptor/src/display rules", () => {
  const face = (descriptors) =>
    "@font-face{" + descriptors + "}\n" +
    "body{font-family:\"Fixture Sans\",sans-serif}\n";
  const good = "font-family:\"Fixture Sans\";" +
    "src:url(../fonts/fixture.woff2) format(\"woff2\");" +
    "font-display:swap";
  expectRule(cssPage(face(good + ";bogus-descriptor:1")),
    "font-face-descriptor-invalid", 1, "site/css/main.css");
  expectRule(cssPage(face(
    "src:url(../fonts/fixture.woff2);font-display:swap")),
    "font-face-descriptor-invalid");
  expectRule(cssPage(face(
    "font-family:serif;" +
    "src:url(../fonts/fixture.woff2);font-display:swap")),
    "font-face-descriptor-invalid");
  expectRule(cssPage(face(good + ";font-weight:4000")),
    "font-face-descriptor-invalid");
  expectRule(cssPage(face(good + ";font-style:slanted")),
    "font-face-descriptor-invalid");
  expectRule(cssPage(face(good +
    ";unicode-range:U+ZZZZ")), "font-face-descriptor-invalid");
  expectRule(cssPage(face(good + ";font-weight:400" +
    ";font-weight:700")), "font-face-descriptor-invalid");
  expectRule(cssPage(face(
    "font-family:\"Fixture Sans\";" +
    "src:url(../fonts/fixture.woff2) format(\"woff\");" +
    "font-display:swap")), "font-face-src-invalid");
  expectRule(cssPage(face(
    "font-family:\"Fixture Sans\";" +
    "src:url(https://example.com/f.woff2);" +
    "font-display:swap")), "font-face-src-invalid");
  expectRule(cssPage(face(
    "font-family:\"Fixture Sans\";" +
    "src:url(data:font/woff2;base64,AAAA);" +
    "font-display:swap")), "font-face-src-invalid");
  expectRule(cssPage(face(
    "font-family:\"Fixture Sans\";" +
    "src:url(../fonts/fixture.woff2) format(\"bogus\");" +
    "font-display:swap")), "font-face-src-invalid");
  expectRule(cssPage(face(
    "font-family:\"Fixture Sans\";" +
    "src:url(../fonts/missing.woff2);font-display:swap")),
    "font-face-src-unresolved");
  expectRule(cssPage(face(
    "font-family:\"Fixture Sans\";" +
    "src:url(../../escape.woff2);font-display:swap")),
    "font-face-src-unresolved");
  expectRule(cssPage(face(
    "font-family:\"Fixture Sans\";" +
    "src:url(../css/plain.css);font-display:swap")),
    "font-face-src-unresolved");
  expectRule(cssPage(face(
    "font-family:\"Fixture Sans\";" +
    "src:url(../fonts/fixture.woff2)")),
    "font-display-invalid");
  expectRule(cssPage(face(good.replace("swap", "bogus"))),
    "font-display-invalid");
  expectRule(cssPage(face(good) + face(good)),
    "font-face-duplicate");
  expectRule(cssPage(face(good) + face(good)),
    "duplicate-font-face");
  /* Same identity across two loaded sheets. */
  expectRule(auditFixture({
    "site/index.html": page(
      "<link rel=\"stylesheet\" href=\"css/plain.css\">"),
    "site/css/plain.css": face(good),
  }), "duplicate-font-face");
  /* Defined family no stack references. */
  expectRule(auditFixture({
    "site/css/main.css": MAIN_CSS +
      "@font-face{font-family:\"Unused Sans\";" +
      "src:url(../fonts/other.woff2) format(\"woff2\");" +
      "font-display:swap}\n",
    "site/fonts/other.woff2": woff2Buffer(64, 9),
  }), "font-face-family-unused", 1, "site/css/main.css");
});

test("A116 stack and undefined-family rules", () => {
  expectRule(cssPage(MAIN_CSS +
    "h1{font-family:\"Fixture Sans\"}\n"),
    "font-stack-no-generic", 1, "site/css/main.css");
  expectRule(cssPage(MAIN_CSS +
    "h1{font-family:\"serif\"}\n"),
    "font-stack-no-generic");
  expectRule(cssPage(MAIN_CSS +
    "h1{font-family:Georgia,Georgia,serif}\n"),
    "font-stack-duplicate-family");
  expectRule(cssPage(MAIN_CSS +
    "h1{font-family:Georgia,,serif}\n"),
    "font-family-declaration-invalid");
  expectRule(cssPage(MAIN_CSS + "h1{font:Georgia}\n"),
    "font-family-declaration-invalid");
  expectRule(cssPage(MAIN_CSS +
    "h1{font-family:\"Typo Sans\",sans-serif}\n"),
    "page-font-family-undefined", 1, "site/index.html");
  /* Inline <style> stacks are judged on the page. */
  expectRule(auditFixture({ "site/index.html": page(
    "<style>h1{font-family:Georgia}</style>",
    "default-src 'self'; font-src 'self'; " +
    "style-src 'self' 'unsafe-inline'") }),
    "font-stack-no-generic", 1, "site/index.html");
});

test("A116 shipped font-file rules", () => {
  expectRule(auditFixture({
    "site/fonts/fixture.woff2": Buffer.alloc(64, 1),
  }), "font-file-format-invalid", 1,
    "site/fonts/fixture.woff2");
  const badLength = woff2Buffer(64);
  badLength.writeUInt32BE(999, 8);
  expectRule(auditFixture({
    "site/fonts/fixture.woff2": badLength,
  }), "font-file-format-invalid");
  expectRule(auditFixture({
    "site/fonts/fixture.woff2": Buffer.alloc(0),
  }), "font-file-format-invalid");
  expectRule(auditFixture({
    "site/fonts/extra.woff2": woff2Buffer(64, 3),
  }), "font-file-unreferenced", 1, "site/fonts/extra.woff2");
  expectRule(auditFixture({
    "site/css/main.css": MAIN_CSS +
      "@font-face{font-family:\"Copy Sans\";" +
      "src:url(../fonts/copy.woff2) format(\"woff2\");" +
      "font-display:swap}\n" +
      "h1{font-family:\"Copy Sans\",sans-serif}\n",
    "site/fonts/copy.woff2": woff2Buffer(),
  }), "font-file-duplicate-content", 1,
    "site/fonts/fixture.woff2");
  expectRule(auditFixture({
    "site/assets/blob.bin": woff2Buffer(),
  }), "font-file-format-invalid", 1, "site/assets/blob.bin");
});

test("A116 inventory, value withholding, CLI, units", () => {
  const empty = auditFixture({ "site/index.html": null,
    "site/css/main.css": null, "site/css/plain.css": null,
    "site/fonts/fixture.woff2": null });
  assert.equal(empty.ok, false);
  assert.ok(details(empty).some((d) =>
    d.includes("font-loading/inventory")));
  const marker = "MARKER7f3a9-secret-value";
  const leaked = auditFixture({
    "site/index.html": page(
      "<link rel=\"stylesheet\" href=\"https://example.com/" +
      marker + ".css\">"),
    "site/css/main.css": MAIN_CSS +
      "h1{font-family:\"" + marker + "\",sans-serif}\n",
  });
  assert.equal(leaked.ok, false);
  assert.ok(!JSON.stringify(leaked.findings).includes(marker),
    "findings must never echo values");
  const human = execFileSync(process.execPath,
    [path.join(ROOT, "tools/font-loading-audit.js")],
    { encoding: "utf8" });
  assert.match(human, /font-loading-audit: PASS/);
  assert.match(human, /@font-face rules 71/);
  const json = JSON.parse(execFileSync(process.execPath,
    [path.join(ROOT, "tools/font-loading-audit.js"), "--json"],
    { encoding: "utf8" }));
  assert.equal(json.summary.fontFaceRules, 71);
  const usage = spawnSync(process.execPath,
    [path.join(ROOT, "tools/font-loading-audit.js"),
     "--bogus"], { encoding: "utf8" });
  assert.equal(usage.status, 2);
  /* Unit contracts. */
  assert.ok(font.parseGoogleFontsUrl(new URL(
    "http://fonts.googleapis.com/css2?family=Inter" +
    "&display=swap")).invalid >= 1);
  assert.deepEqual(font.parseGoogleFontsUrl(new URL(
    "https://fonts.googleapis.com/css2?" +
    "family=Inter:ital,wght@0,400;1,700&display=swap"))
    .families, ["inter"]);
  assert.equal(font.parseStack("\"serif\",sans-serif")
    .families[0].generic, false);
  assert.equal(font.fontMagicOk(".woff2", woff2Buffer()),
    true);
  assert.equal(font.fontMagicOk(".woff2",
    Buffer.alloc(64)), false);
  assert.deepEqual(font.applyKnownLegacy(
    "site/index.html",
    [{ rule: "font-stack-no-generic", count: 2 }]),
    { findings: [{ rule: "font-stack-no-generic",
      count: 2 }], knownLegacy: 0 });
});
