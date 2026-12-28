"use strict";
/* A102 CSS audit — pins + mutation tests for the release-gate
 * check in tools/release-audit.js (css, rules in
 * tools/css-audit.js).
 *
 * Coverage checked first, not duplicated blindly: A92 already
 * regex-extracts CSS url()/@import refs for referenced-marking
 * and names missing local targets, and A49 bans @import
 * outright in shipped CSS (stricter; a local @import passing
 * this gate floor still fails A49). A102 adds tokenizer-aware
 * balance, @charset/@import position/duplication, external/
 * protocol-relative/data:/dangerous-scheme classification
 * (findings because CSP is 'self'-only), malformed url(),
 * empty rules, inline <style> contents, and tokenizer-
 * confirmed local resolution relative to the CSS file/page.
 *
 * Real tree: exact measured state pinned (11 CSS files, 0
 * inline blocks, 1844 blocks, 77 url() refs all local, 0
 * @imports, 0 @charsets, empty known-legacy pin set, zero
 * violations in the two compiled hashed bundles). No defect
 * was found at A102, so no site/ bytes changed and no
 * CACHE_VERSION bump was required; compiled CSS was not
 * hand-edited.
 *
 * Mutations run on temp fixture trees only; the real site/ is
 * never mutated. Findings must carry path + rule + counts
 * only — url()/@import values are never echoed.
 *
 * Limits: static tokenizer only; selectors/declaration values
 * unvalidated, cascade/computed style/browser rendering
 * unproven (physical A8). Same-model tests are not independent
 * verification. Rating stays 3.8/5; no deploy. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const TOOL = path.join(ROOT, "tools", "release-audit.js");
const CSS_TOOL = path.join(ROOT, "tools", "css-audit.js");
const { audit } = require(TOOL);
const css = require(CSS_TOOL);
const BASE = "https://tjforstner-web.github.io/oddity-console";
/* font-src 'none': the fixture loads no @font-face CSS,
 * and A116 fails an allowed-but-unused font source. */
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; " +
  "img-src 'self'; font-src 'none'; connect-src 'self'; " +
  "worker-src 'self'; frame-src 'none'; media-src 'none'; " +
  "manifest-src 'self'; object-src 'none'; base-uri 'self'; " +
  "form-action 'none'";

/* Unique title + description per page, full og trio + twitter
 * card, as the A96 gate requires of a clean hand-written page. */
let pageSeq = 0;
function page(body, headExtra) {
  pageSeq += 1;
  return "<!DOCTYPE html>\n<html lang=\"en\"><head>" +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"" + CSP + "\">" +
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">" +
    "<title>Fixture " + pageSeq + "</title>" +
    "<meta name=\"description\" content=\"Fixture page " + pageSeq +
    " description for html-structure tests.\">" +
    "<meta property=\"og:title\" content=\"Fixture " + pageSeq + " og\">" +
    "<meta property=\"og:description\" content=\"Fixture page " +
    pageSeq + " og description for tests.\">" +
    "<meta property=\"og:type\" content=\"website\">" +
    "<meta name=\"twitter:card\" content=\"summary_large_image\">" +
    (headExtra || "") +
    "</head><body>" + body + "</body></html>\n";
}
const canonical = (url) =>
  "<link rel=\"canonical\" href=\"" + url + "\">";

/* Minimal tree satisfying every check, shaped like the real one:
 * JS-handled forms with no action/method are not defects (CSP
 * form-action 'none'; A49 bans form action), so the home page
 * carries one, as the real tree does. */
function buildFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a102-"));
  const write = (rel, content) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  };
  write("site/index.html", page(
    "<h1>Home</h1>" +
    "<link rel=\"stylesheet\" href=\"assets/console.css\">" +
    "<a href=\"intelligence/\">Intelligence</a>" +
    "<a href=\"faq.html\">FAQ twin</a>" +
    "<form id=\"scanner-form\"><label>Claim " +
    "<input type=\"text\" name=\"claim\"></label>" +
    "<button type=\"submit\">Scan</button></form>" +
    "<script src=\"assets/grader.js\"></script>" +
    "<script src=\"assets/console.js\"></script>",
    "<meta name=\"robots\" content=\"index,follow\">" +
    canonical(BASE + "/")));
  write("site/intelligence/index.html", page(
    "<h1>Intel</h1>" +
    "<link rel=\"stylesheet\" href=\"../assets/console.css\">" +
    "<a href=\"../\">Home</a>" +
    "<script src=\"../assets/intelligence.js\"></script>",
    canonical(BASE + "/intelligence/")));
  write("site/404.html", page("<h1>Not found.</h1>"));
  write("site/faq.html", page(
    "<h1>FAQ</h1><a href=\"./\">Home</a>"));
  write("site/scanner/index.html", page("<h1>Moved.</h1>",
    "<meta name=\"robots\" content=\"noindex, nofollow\">" +
    canonical(BASE + "/"))
    .replace(/<meta name="description"[^>]*>/, "")
    .replace(/<meta property="og:[^>]*>/g, "")
    .replace(/<meta name="twitter:[^>]*>/g, ""));
  write("site/assets/console.css", "body { color: #111; }\n");
  /* A106: one valid media file; JS-referenced below so A92
   * marks it referenced (media inventory anti-vacuity). */
  write("site/favicon.svg",
    "<svg xmlns=\"http://www.w3.org/2000/svg\" " +
    "viewBox=\"0 0 32 32\"><rect width=\"32\" " +
    "height=\"32\"/></svg>\n");
  write("site/assets/console.js",
    "\"use strict\";\nfetch(new URL(\"data/status-log.json\", " +
    "document.baseURI));\n" +
    "var favicon = \"favicon.svg\";\n");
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
    "  \"data/status-log.json\"\n" +
    "]);\n");
  write("site/robots.txt",
    "User-agent: *\nAllow: /\n" +
    "Sitemap: https://tjforstner-web.github.io/oddity-console/sitemap.xml\n");
  write("site/sitemap.xml",
    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset>\n" +
    "<url><loc>" + BASE + "/</loc></url>\n" +
    "<url><loc>" + BASE + "/intelligence/</loc></url>\n" +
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
function expectCss(result, detailRe) {
  assert.equal(result.ok, false,
    "audit must fail closed; findings: " +
    JSON.stringify(result.findings));
  const hit = result.findings.find((f) =>
    f.check === "css" && detailRe.test(f.detail));
  assert.ok(hit, "expected [css] finding matching " +
    detailRe + "; got " + JSON.stringify(result.findings));
  return hit;
}
const setCss = (text) => (dir) =>
  edit(dir, "site/assets/console.css", () => text);
/* A116: an inline <style> block also needs its style-src
 * hash, or the page CSP blocks it. */
const addStyle = (text) => (dir) =>
  edit(dir, "site/404.html", (t) => t
    .replace("style-src 'self'",
      "style-src 'self' 'sha256-" +
      crypto.createHash("sha256").update(text, "utf8")
        .digest("base64") + "'")
    .replace("</body>", "<style>" + text + "</style></body>"));

test("A102 real tree: exact css state pinned", () => {
  const result = audit(ROOT);
  assert.deepEqual(result.findings, []);
  assert.equal(result.ok, true);
  const s = result.summary;
  assert.equal(s.cssFiles, 11);
  assert.equal(s.cssInlineBlocks, 0);
  assert.equal(s.cssBlocks, 1844);
  assert.equal(s.cssUrlRefs, 77);
  assert.equal(s.cssLocalUrls, 77);
  assert.equal(s.cssFragmentUrls, 0);
  assert.equal(s.cssImports, 0);
  assert.equal(s.cssCharsets, 0);
  assert.equal(s.cssKnownLegacy, 0);
  assert.deepEqual(css.KNOWN_LEGACY, {});
  /* The two compiled hashed bundles are clean: any defect
   * appearing there is a new-class finding, never a hand-edit
   * (Dec 23 rule 6). */
  for (const rel of ["assets/styles-Cj09lGWE.css",
      "research/css/styles-Cj09lGWE.css"]) {
    const text = fs.readFileSync(path.join(ROOT, "site", rel),
      "utf8");
    const dir = path.posix.dirname(rel);
    assert.deepEqual(
      css.auditSource(text, path.join(ROOT, "site"), dir, {})
        .violations, [], "compiled bundle clean: site/" + rel);
  }
});

test("A102 synthetic clean fixture passes with exact counts", () => {
  const result = withFixture(null);
  assert.deepEqual(result.findings, []);
  assert.equal(result.summary.cssFiles, 1);
  assert.equal(result.summary.cssInlineBlocks, 0);
  assert.equal(result.summary.cssBlocks, 1);
  assert.equal(result.summary.cssUrlRefs, 0);
});

test("A102 passing shapes: charset, layer, local import, refs", () => {
  /* Gate floor only: A49 still bans @import in the real tree. */
  const valid = withFixture(setCss(
    '@charset "utf-8";\n' +
    "@layer base;\n" +
    '@import "console.css";\n' +
    "@layer base { body { color: #111; } }\n" +
    ".a { background: url(#gradient); }\n" +
    ".b { background: url(/oddity-console/assets/console.css); }\n" +
    ".c { background: url(\"console.css?v=1#x\"); }\n" +
    "@media screen and (min-width: 10px) { .d { top: 0; } }\n"));
  assert.deepEqual(valid.findings, []);
  assert.equal(valid.summary.cssCharsets, 1);
  assert.equal(valid.summary.cssImports, 1);
  assert.equal(valid.summary.cssUrlRefs, 3);
  assert.equal(valid.summary.cssLocalUrls, 2);
  assert.equal(valid.summary.cssFragmentUrls, 1);

  /* Clean inline block: local url resolves relative to page. */
  const inline = withFixture(addStyle(
    ".x { background: url(assets/console.css); }"));
  assert.deepEqual(inline.findings, []);
  assert.equal(inline.summary.cssInlineBlocks, 1);
});

test("A102 tokenizer awareness: strings/comments are not code", () => {
  const result = withFixture(setCss(
    '.x { content: "}{[("; }\n' +
    '/* url(https://evil.example/x.css) @import "y.css"; } */\n' +
    ".y { content: '\\201C'; width: calc((100% - 1px) / 2); }\n"));
  /* No css finding: the comment/string contents are not code.
   * (A92's regex extraction is comment-blind and names the
   * commented @import target missing — a pre-existing A92
   * false positive this audit documents, not one it repeats.) */
  assert.deepEqual(
    result.findings.filter((f) => f.check === "css"), []);
  assert.equal(result.summary.cssUrlRefs, 0);
  assert.equal(result.summary.cssImports, 0);
});

test("A102 mutation: unbalanced brace/paren/bracket", () => {
  expectCss(withFixture(setCss(".x { color: red;")),
    /css\/unbalanced-brace: 1 /);
  expectCss(withFixture(setCss(".x { color: red; }}")),
    /css\/unbalanced-brace: 1 /);
  expectCss(withFixture(setCss(
    ".x { width: calc(100% - 1px; }")),
    /css\/unbalanced-paren: 1 /);
  expectCss(withFixture(setCss(".x { top: 0); }")),
    /css\/unbalanced-paren: 1 /);
  expectCss(withFixture(setCss(".x[data-a { color: red; }")),
    /css\/unbalanced-bracket: 1 /);
});

test("A102 mutation: unterminated comment/string, empty rule", () => {
  expectCss(withFixture(setCss(".x { color: red; } /* open")),
    /css\/unterminated-comment: 1 /);
  expectCss(withFixture(setCss('.x { content: "abc\n; }')),
    /css\/unterminated-string: 1 /);
  expectCss(withFixture(setCss(".x {}")),
    /css\/empty-rule: 1 /);
  expectCss(withFixture(setCss(".x { /* only a comment */; }")),
    /css\/empty-rule: 1 /);
  expectCss(withFixture(setCss("@media screen { .x {} }")),
    /css\/empty-rule: 1 /);
});

test("A102 mutation: @charset position/duplicate/malformed", () => {
  expectCss(withFixture(setCss(
    'body { color: #111; } @charset "utf-8";')),
    /css\/charset-position: 1 /);
  expectCss(withFixture(setCss(
    '@charset "utf-8"; @charset "utf-8"; body { top: 0; }')),
    /css\/charset-duplicate: 1 /);
  expectCss(withFixture(setCss("@charset; body { top: 0; }")),
    /css\/charset-malformed: 1 /);
  /* @charset in an inline block is ignored by browsers. */
  const inline = withFixture(addStyle(
    '@charset "utf-8"; .x { top: 0; }'));
  const hit = expectCss(inline, /css\/charset-position: 1 /);
  assert.equal(hit.path, "site/404.html");
  assert.match(hit.detail, /inline <style>/);
});

test("A102 mutation: @import external/position/malformed", () => {
  const marker = "IMPORT-MARKER-" + "I".repeat(24);
  const external = withFixture(setCss(
    '@import "https://evil.example/x.css?k=' + marker + '";'));
  expectCss(external, /css\/import-external: 1 /);
  assert.ok(!JSON.stringify(external.findings).includes(marker),
    "finding must never echo the @import value");
  expectCss(withFixture(setCss('@import url(//evil.example/x.css);')),
    /css\/import-external: 1 /);
  expectCss(withFixture(setCss(
    'body { top: 0; } @import "console.css";')),
    /css\/import-position: 1 /);
  expectCss(withFixture(setCss(
    '@media screen { @import "console.css"; }')),
    /css\/import-position: 1 /);
  expectCss(withFixture(setCss("@import;")),
    /css\/import-malformed: 1 /);
  expectCss(withFixture(setCss('@import "missing.css";')),
    /css\/import-unresolved: 1 /);
});

test("A102 mutation: url() classification", () => {
  const marker = "URL-MARKER-" + "U".repeat(24);
  const external = withFixture(setCss(
    '.x { background: url("https://evil.example/a.png?k=' +
    marker + '"); }'));
  expectCss(external, /css\/url-external: 1 /);
  assert.ok(!JSON.stringify(external.findings).includes(marker),
    "finding must never echo the url() value");
  expectCss(withFixture(setCss(
    ".x { background: url(//evil.example/a.png); }")),
    /css\/url-external: 1 /);
  expectCss(withFixture(setCss(
    ".x { background: url(data:image/png;base64,AAAA); }")),
    /css\/url-data: 1 /);
  expectCss(withFixture(setCss(
    '.x { background: url("javascript:alert(1)"); }')),
    /css\/url-dangerous-scheme: 1 /);
  /* CSS-escaped scheme and escaped url identifier cannot evade. */
  expectCss(withFixture(setCss(
    '.x { background: url("java\\73 cript:alert(1)"); }')),
    /css\/url-dangerous-scheme: 1 /);
  expectCss(withFixture(setCss(
    ".x { background: u\\72l(https://evil.example/a.png); }")),
    /css\/url-external: 1 /);
  expectCss(withFixture(setCss(
    ".x { background: url(blob:https://evil.example/id); }")),
    /css\/url-unknown-scheme: 1 /);
});

test("A102 mutation: url() malformed/unresolved", () => {
  expectCss(withFixture(setCss(".x { background: url(); }")),
    /css\/url-malformed: 1 /);
  expectCss(withFixture(setCss(
    ".x { background: url(a b.png); }")),
    /css\/url-malformed: 1 /);
  expectCss(withFixture(setCss(
    ".x { background: url(missing.png); }")),
    /css\/url-unresolved: 1 /);
  /* Escaping site/ and root-relative outside the base fail. */
  expectCss(withFixture(setCss(
    ".x { background: url(../../outside.png); }")),
    /css\/url-unresolved: 1 /);
  expectCss(withFixture(setCss(
    ".x { background: url(/other/a.png); }")),
    /css\/url-unresolved: 1 /);
});

test("A102 mutation: inline <style> defects named on the page", () => {
  const result = withFixture(addStyle(
    ".x { background: url(https://evil.example/a.png); }" +
    ".y {}"));
  const hit = expectCss(result, /css\/url-external: 1 /);
  assert.equal(hit.path, "site/404.html");
  assert.match(hit.detail, /inline <style>/);
  expectCss(result, /css\/empty-rule: 1 /);
  assert.equal(result.summary.cssInlineBlocks, 1);
});

test("A102 findings carry counts only, never values", () => {
  const marker = "VALUE-MARKER-" + "V".repeat(24);
  const result = withFixture(setCss(
    '.x { background: url("https://evil.example/' + marker +
    '"); } .y {} @import "https://evil.example/' + marker + '";'));
  assert.equal(result.ok, false);
  assert.ok(result.findings.some((f) => f.check === "css"));
  assert.ok(!JSON.stringify(result.findings).includes(marker),
    "no finding may echo a CSS value");
  for (const f of result.findings.filter((x) => x.check === "css"))
    assert.match(f.detail,
      /^css\/[a-z-]+: \d+ occurrence\(s\)( in inline <style> block\(s\))?$/);
});

test("A102 CLI: summary lines carry the css counts", () => {
  const human = execFileSync(process.execPath, [TOOL],
    { cwd: ROOT, encoding: "utf8" });
  assert.match(human, /release-audit: PASS/);
  assert.match(human,
    /css: 11 files, 0 inline style blocks, 1844 blocks; url\(\) refs 77 \(local 77, fragment 0\); @imports 0; @charsets 0; known-legacy pinned occurrences: 0/);
  const json = JSON.parse(execFileSync(process.execPath,
    [TOOL, "--json"], { cwd: ROOT, encoding: "utf8" }));
  assert.equal(json.ok, true);
  assert.equal(json.summary.cssFiles, 11);
  assert.equal(json.summary.cssUrlRefs, 77);

  const standalone = execFileSync(process.execPath,
    [CSS_TOOL], { cwd: ROOT, encoding: "utf8" });
  assert.match(standalone, /css-audit: PASS/);
  assert.match(standalone,
    /css files: 11; inline style blocks: 0; blocks: 1844/);
});
