"use strict";
/* A87 static accessibility audit — tool + mutation tests.
 *
 * The real tree must audit clean through both the standalone tool
 * and the release-audit `static-a11y` wiring, with the seven
 * compiled legacy SSR pages carrying exactly their pinned
 * known-legacy img-empty-alt count (1 each). Each mutation seeds
 * one defect into an otherwise clean page and asserts the named
 * rule fires; a clean-baseline test runs first so a mutation
 * failure can never be a broken fixture in disguise. Findings must
 * carry page path + rule name + counts only, never page content.
 *
 * Limits: static markup only — no DOM, JS-rendered content,
 * screen reader, focus/contrast behaviour, or physical device
 * (A8 remains owner-blocked). Same-model tests, not independent
 * verification. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const TOOL = path.join(ROOT, "tools", "static-a11y-audit.js");
const { auditPage, applyKnownLegacy, auditTree, KNOWN_LEGACY } =
  require(TOOL);
const { audit } = require(path.join(ROOT, "tools", "release-audit.js"));

const CLEAN_BODY =
  "<h1>Title</h1><h2>Section</h2><h3>Sub</h3><h2>Back up</h2>" +
  "<img src=\"a.jpg\" alt=\"A thing\">" +
  "<img src=\"b.jpg\" alt=\"\" aria-hidden=\"true\">" +
  "<label for=\"name\">Name</label><input id=\"name\" type=\"text\">" +
  "<label>Choice <select><option>One</option></select></label>" +
  "<textarea aria-label=\"Notes\"></textarea>" +
  "<input type=\"hidden\" name=\"token\">" +
  "<input type=\"submit\" value=\"Send\">" +
  "<button type=\"button\">Go</button>" +
  "<button type=\"button\" aria-label=\"Close\"></button>";
function page(body, head) {
  return "<!DOCTYPE html>\n<html lang=\"en\"><head>" +
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">" +
    "<title>Fixture</title>" + (head || "") +
    "</head><body>" + (body === undefined ? CLEAN_BODY : body) +
    "</body></html>\n";
}
function expectRule(html, rule, count) {
  const { violations } = auditPage(html);
  const hit = violations.find((v) => v.rule === rule);
  assert.ok(hit, "expected rule " + rule + "; got " +
    JSON.stringify(violations));
  if (count !== undefined) assert.equal(hit.count, count, rule + " count");
}
function expectClean(html) {
  assert.deepEqual(auditPage(html).violations, []);
}

test("A87 clean baseline page passes every rule (mutation baseline)", () => {
  const { counts, violations } = auditPage(page());
  assert.deepEqual(violations, []);
  assert.deepEqual(counts,
    { images: 2, buttons: 2, formControls: 4, headings: 4 });
});

test("A87 real tree: standalone + release-audit clean, counts pinned", () => {
  const standalone = auditTree(ROOT);
  assert.deepEqual(standalone.findings, []);
  assert.equal(standalone.ok, true);
  assert.equal(standalone.summary.htmlPages, 21);
  assert.equal(standalone.summary.images, 30);
  assert.equal(standalone.summary.buttons, 97);
  assert.equal(standalone.summary.formControls, 106);
  assert.equal(standalone.summary.headings, 213);
  assert.equal(standalone.summary.knownLegacy, 7);

  const release = audit(ROOT);
  assert.deepEqual(release.findings, []);
  assert.equal(release.summary.a11yImages, 30);
  assert.equal(release.summary.a11yButtons, 97);
  assert.equal(release.summary.a11yFormControls, 106);
  assert.equal(release.summary.a11yHeadings, 213);
  assert.equal(release.summary.a11yKnownLegacy, 7);
});

test("A87 known-legacy pins: each SSR page exists with exact count", () => {
  const pinnedPages = Object.keys(KNOWN_LEGACY).sort();
  assert.equal(pinnedPages.length, 7);
  for (const rel of pinnedPages) {
    const html = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.deepEqual(auditPage(html).violations,
      [{ rule: "img-empty-alt", count: 1 }], rel);
    const applied = applyKnownLegacy(rel, auditPage(html).violations);
    assert.deepEqual(applied.findings, [], rel);
    assert.equal(applied.knownLegacy, 1, rel);
  }
});

test("A87 known-legacy pin fails closed on growth, shrinkage, new class", () => {
  const rel = "site/faq/index.html";
  let applied = applyKnownLegacy(rel,
    [{ rule: "img-empty-alt", count: 2 }]);
  assert.deepEqual(applied.findings,
    [{ rule: "img-empty-alt", count: 2, pinned: 1 }]);
  applied = applyKnownLegacy(rel, []);
  assert.deepEqual(applied.findings,
    [{ rule: "img-empty-alt", count: 0, pinned: 1 }],
    "vanished defect makes the pin stale, never a silent pass");
  applied = applyKnownLegacy(rel, [
    { rule: "img-empty-alt", count: 1 },
    { rule: "button-name", count: 1 },
  ]);
  assert.deepEqual(applied.findings, [{ rule: "button-name", count: 1 }]);
  assert.equal(applied.knownLegacy, 1);
});

test("A87 source fixes pinned: brand marks marked, updates headings h2", () => {
  for (const rel of ["site/intelligence/index.html",
    "site/domains/index.html", "site/domains/crypto/index.html",
    "site/research/index.html"]) {
    const html = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.match(html, /<img [^>]*alt="" aria-hidden="true"/, rel);
  }
  const updates = fs.readFileSync(
    path.join(ROOT, "site/updates.html"), "utf8");
  assert.equal((updates.match(/<h2>/g) || []).length, 26);
  assert.doesNotMatch(updates, /<h3>/);
  const css = fs.readFileSync(
    path.join(ROOT, "site/css/styles.css"), "utf8");
  assert.match(css, /\.update-item h2 \{[^}]*font-size: 1\.05rem/);
});

test("A87 mutation: html-lang missing, empty, or duplicated", () => {
  expectRule(page().replace("<html lang=\"en\">", "<html>"),
    "html-lang", 1);
  expectRule(page().replace("lang=\"en\"", "lang=\"  \""),
    "html-lang", 1);
  expectRule(page().replace("</body>", "<html lang=\"en\"></body>"),
    "html-lang", 1);
  expectRule("<head><title>x</title></head>", "html-lang", 1);
});

test("A87 mutation: title missing, empty, or duplicated", () => {
  expectRule(page().replace("<title>Fixture</title>", ""), "title", 1);
  expectRule(page().replace("<title>Fixture</title>",
    "<title>  </title>"), "title", 1);
  expectRule(page(CLEAN_BODY, "<title>Second</title>"), "title", 1);
});

test("A87 mutation: meta-viewport missing, empty, or duplicated", () => {
  expectRule(page().replace(
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">",
    ""), "meta-viewport", 1);
  expectRule(page().replace(
    "content=\"width=device-width, initial-scale=1\"", "content=\"\""),
    "meta-viewport", 1);
  expectRule(page(CLEAN_BODY,
    "<meta name=\"viewport\" content=\"width=device-width\">"),
    "meta-viewport", 1);
});

test("A87 mutation: img without alt; bare empty alt needs a marker", () => {
  expectRule(page("<h1>x</h1><img src=\"a.jpg\">"),
    "img-alt-missing", 1);
  expectRule(page("<h1>x</h1><img src=\"a.jpg\" alt=\"\">"),
    "img-empty-alt", 1);
  expectRule(page("<h1>x</h1><img src=\"a.jpg\" alt=\"  \">"),
    "img-empty-alt", 1);
  expectRule(page("<h1>x</h1><img src=\"a.jpg\" alt=\"\" " +
    "aria-hidden=\"false\">"), "img-empty-alt", 1);
  expectClean(page("<h1>x</h1><img src=\"a.jpg\" alt=\"\" " +
    "role=\"presentation\">"));
  expectClean(page("<h1>x</h1><img src=\"a.jpg\" alt=\"\" role=\"none\">"));
  expectClean(page("<h1>x</h1><div aria-hidden=\"true\">" +
    "<img src=\"a.jpg\" alt=\"\"></div>"));
  expectClean(page("<h1>x</h1><img src=\"a.jpg\" alt=\"a > b\">"));
});

test("A87 mutation: duplicate id counts extra occurrences", () => {
  expectRule(page("<h1 id=\"a\">x</h1><p id=\"a\">y</p><p id=\"a\">z</p>"),
    "duplicate-id", 2);
  expectClean(page("<h1 id=\"a\">x</h1><p id=\"b\">y</p><p id=\"\">z</p>"));
});

test("A87 mutation: heading-level skip is a finding", () => {
  expectRule(page("<h1>x</h1><h3>y</h3>"), "heading-skip", 1);
  expectRule(page("<h1>x</h1><h2>y</h2><h4>z</h4>"),
    "heading-skip", 1);
  expectClean(page("<h1>x</h1><h2>y</h2><h3>z</h3><h2>w</h2>"));
});

test("A87 mutation: unlabelled form controls", () => {
  expectRule(page("<h1>x</h1><input type=\"text\">"),
    "form-control-label", 1);
  expectRule(page("<h1>x</h1><input type=\"text\" placeholder=\"Name\">"),
    "form-control-label", 1);
  expectRule(page("<h1>x</h1><input type=\"text\" title=\"Name\">"),
    "form-control-label", 1);
  expectRule(page("<h1>x</h1><select><option>One</option></select>"),
    "form-control-label", 1);
  expectRule(page("<h1>x</h1><textarea></textarea>"),
    "form-control-label", 1);
  expectRule(page("<h1>x</h1><label for=\"other\">Name</label>" +
    "<input id=\"name\" type=\"text\">"), "form-control-label", 1);
  expectRule(page("<h1>x</h1><input type=\"text\" " +
    "aria-labelledby=\"missing-id\">"), "form-control-label", 1);
  expectRule(page("<h1>x</h1><input type=\"submit\">"),
    "form-control-label", 1);
  expectClean(page("<h1>x</h1><span id=\"lbl\">Name</span>" +
    "<input type=\"text\" aria-labelledby=\"lbl\">"));
  expectClean(page("<h1>x</h1><input type=\"image\" alt=\"Search\">"));
  expectClean(page("<h1>x</h1><input type=\"hidden\">"));
});

test("A87 mutation: button without an accessible name", () => {
  expectRule(page("<h1>x</h1><button type=\"button\"></button>"),
    "button-name", 1);
  expectRule(page("<h1>x</h1><button type=\"button\">&nbsp;</button>"),
    "button-name", 1);
  expectRule(page("<h1>x</h1><button type=\"button\" title=\"Close\">" +
    "</button>"), "button-name", 1);
  expectRule(page("<h1>x</h1><button type=\"button\" " +
    "aria-labelledby=\"missing-id\"></button>"), "button-name", 1);
  expectClean(page("<h1>x</h1><button type=\"button\">" +
    "<img src=\"a.jpg\" alt=\"Close\"></button>"));
  expectClean(page("<h1>x</h1><span id=\"lbl\">Close</span>" +
    "<button type=\"button\" aria-labelledby=\"lbl\"></button>"));
});

test("A87 script/comment strings cannot pose as markup", () => {
  expectClean(page("<h1>x</h1><!-- <img src=\"a.jpg\"> -->" +
    "<script>var s = \"<img src=a.jpg><button></button>\";</script>"));
});

/* Minimal release-audit fixture (same shape as A62's) so seeded
 * defects are proven through the release gate itself, not only
 * the standalone tool. */
/* font-src 'none': the fixture loads no @font-face CSS,
 * and A116 fails an allowed-but-unused font source. */
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; " +
  "font-src 'none'";
function buildFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a87-"));
  const write = (rel, content) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  };
  /* A96: unique title + description per page (meta/social gate). */
  let pageSeq = 0;
  const fixturePage = (body) => {
    pageSeq += 1;
    return "<!DOCTYPE html>\n<html lang=\"en\"><head>" +
      "<meta http-equiv=\"Content-Security-Policy\" content=\"" + CSP + "\">" +
      "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">" +
      "<title>Fixture " + pageSeq + "</title>" +
      "<meta name=\"description\" content=\"Fixture page " + pageSeq +
      " description for release-audit tests.\">" +
      "</head><body>" + body + "</body></html>\n";
  };
  write("site/index.html", fixturePage(
    "<h1>Home</h1><link rel=\"stylesheet\" href=\"assets/console.css\">" +
    "<a href=\"intelligence/\">Intelligence</a>" +
    "<script src=\"assets/grader.js\"></script>" +
    "<script src=\"assets/console.js\"></script>"));
  write("site/intelligence/index.html", fixturePage(
    "<h1>Intel</h1><link rel=\"stylesheet\" href=\"../assets/console.css\">" +
    "<a href=\"../\">Home</a>" +
    "<script src=\"../assets/intelligence.js\"></script>"));
  write("site/404.html", fixturePage("<h1>Not found</h1>"));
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
  }) + "\n");
  write("site/sw.js",
    "\"use strict\";\n" +
    "var CORE_PAGES = [\"./\", \"intelligence/\", \"404.html\"];\n" +
    "var PRECACHE = CORE_PAGES.concat([\n" +
    "  \"assets/console.css\",\n  \"assets/console.js\",\n" +
    "  \"assets/grader.js\",\n  \"assets/intelligence.js\",\n" +
    "  \"data/intelligence-signals.json\",\n" +
    "  \"data/status-log.json\"\n]);\n");
  write("site/robots.txt",
    "User-agent: *\nAllow: /\n" +
    "Sitemap: https://tjforstner-web.github.io/oddity-console/sitemap.xml\n");
  write("site/sitemap.xml",
    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset>\n" +
    "<url><loc>https://tjforstner-web.github.io/oddity-console/</loc></url>\n" +
    "<url><loc>https://tjforstner-web.github.io/oddity-console/intelligence/</loc></url>\n" +
    "</urlset>\n");
  const aciHash = crypto.createHash("sha256")
    .update(fs.readFileSync(path.join(dir, "site/assets/aci.js")))
    .digest("hex");
  write("SHA256SUMS", aciHash + "  site/assets/aci.js\n");
  return { dir, fixturePage };
}
function withFixture(mutate) {
  const { dir, fixturePage } = buildFixture();
  try {
    if (mutate) mutate(dir, fixturePage);
    return audit(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
function inject(html) {
  return (dir) => {
    const full = path.join(dir, "site/404.html");
    fs.writeFileSync(full,
      fs.readFileSync(full, "utf8").replace("</body>", html + "</body>"));
  };
}
function expectReleaseFinding(result, detailRe) {
  assert.equal(result.ok, false,
    "release audit must fail closed; findings: " +
    JSON.stringify(result.findings));
  const hit = result.findings.find((f) => f.check === "static-a11y" &&
    detailRe.test(f.detail));
  assert.ok(hit, "expected [static-a11y] finding matching " + detailRe +
    "; got " + JSON.stringify(result.findings));
}

test("A87 release fixture baseline passes (mutation baseline)", () => {
  const result = withFixture(null);
  assert.deepEqual(result.findings, []);
  assert.equal(result.summary.a11yKnownLegacy, 0);
});

test("A87 release mutation: bare empty alt fails the release gate", () => {
  expectReleaseFinding(
    withFixture(inject("<img src=\"assets/console.css\" alt=\"\">")),
    /a11y\/img-empty-alt: 1 occurrence\(s\)/);
});

test("A87 release mutation: heading skip fails the release gate", () => {
  expectReleaseFinding(
    withFixture(inject("<h3>Skipped</h3>")),
    /a11y\/heading-skip: 1 occurrence\(s\)/);
});

test("A87 release mutation: clean page at a pinned legacy path is stale-pin", () => {
  const result = withFixture((dir, fixturePage) => {
    const full = path.join(dir, "site/faq/index.html");
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, fixturePage("<h1>FAQ</h1>"));
  });
  expectReleaseFinding(result,
    /a11y\/img-empty-alt: 0 occurrence\(s\) \(known-legacy pin is 1/);
});

test("A87 findings never echo page content", () => {
  const marker = "SECRET-MARKER-" + "Z".repeat(24);
  const result = withFixture(inject(
    "<p id=\"" + marker + "\">a</p><p id=\"" + marker + "\">b</p>" +
    "<input type=\"text\" id=\"" + marker + "-input\">"));
  expectReleaseFinding(result, /a11y\/duplicate-id/);
  expectReleaseFinding(result, /a11y\/form-control-label/);
  assert.ok(!JSON.stringify(result.findings).includes(marker),
    "finding must never echo ids or other page content");
});

test("A87 CLI: exit 0 clean, exit 1 on findings, deterministic JSON", () => {
  const clean = execFileSync(process.execPath, [TOOL, "--json"],
    { cwd: ROOT, encoding: "utf8" });
  const again = execFileSync(process.execPath, [TOOL, "--json"],
    { cwd: ROOT, encoding: "utf8" });
  assert.equal(clean, again, "JSON output is byte-identical across runs");
  assert.equal(JSON.parse(clean).ok, true);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a87-cli-"));
  try {
    fs.mkdirSync(path.join(dir, "site"), { recursive: true });
    fs.writeFileSync(path.join(dir, "site/index.html"),
      page("<h1>x</h1><img src=\"a.jpg\">"));
    let status = 0;
    let stdout = "";
    try {
      stdout = execFileSync(process.execPath,
        [TOOL, "--root", dir], { encoding: "utf8" });
    } catch (e) {
      status = e.status;
      stdout = e.stdout || "";
    }
    assert.equal(status, 1, "CLI exits nonzero on findings");
    assert.match(stdout, /static-a11y-audit: FAIL/);
    assert.match(stdout, /a11y\/img-alt-missing/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
