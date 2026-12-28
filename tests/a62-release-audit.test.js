"use strict";
/* A62 release-candidate integrity audit — tool + mutation tests.
 *
 * The real tree must audit clean. Each mutation test builds a
 * minimal synthetic tree that passes, seeds exactly one defect in a
 * temp copy, and asserts the audit fails closed with the named
 * check. A clean-fixture test runs first so a mutation failure can
 * never be a broken fixture in disguise. Seeded secret shapes are
 * assembled by concatenation so this file itself carries no
 * secret-shaped literal; the one deliberate fake fixture lives
 * outside site/ (tests/) and must NOT be flagged — the shipped-tree
 * scan scope is the allowlist.
 *
 * Limits: synthetic fixture proves each check can fire; it does not
 * prove the regex inventories are complete against runtime-assembled
 * sinks/URLs (see tool header). Same-model tests, not independent
 * verification.
 *
 * A86 extends this file with external-link mutation tests (the
 * fixture carries one clean target=_blank external anchor so every
 * mutation baseline exercises the pass path): both rel tokens,
 * token-exactness, duplicate-attribute first-wins, entity-encoded
 * target/scheme, dangerous href schemes, protocol-relative
 * classification, and findings never echoing the href value. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const TOOL = path.join(ROOT, "tools", "release-audit.js");
const { audit, GRADER_SHA256 } = require(TOOL);
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; " +
  "img-src 'self'; font-src 'none'; connect-src 'self'; " +
  "worker-src 'self'; frame-src 'none'; media-src 'none'; " +
  "manifest-src 'none'; object-src 'none'; base-uri 'self'; " +
  "form-action 'none'";

/* A96: unique title + description per page, as the meta/social
 * gate requires (duplicate titles/descriptions are findings). */
let pageSeq = 0;
function page(body) {
  pageSeq += 1;
  return "<!DOCTYPE html>\n<html lang=\"en\"><head>" +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"" + CSP + "\">" +
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">" +
    "<title>Fixture " + pageSeq + "</title>" +
    "<meta name=\"description\" content=\"Fixture page " + pageSeq +
    " description for release-audit tests.\">" +
    "</head><body>" + body + "</body></html>\n";
}

/* Minimal tree satisfying every check. The real frozen grader bytes
 * are copied in so the pinned-hash check runs unmodified. */
function buildFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a62-"));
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
    /* A140: the _blank name carries its new-tab
     * warning, as the link-text gate requires. */
    "<a href=\"https://example.com/\" target=\"_blank\" " +
    "rel=\"noopener noreferrer\">External " +
    "(opens in a new tab)</a>" +
    "<script src=\"assets/grader.js\"></script>" +
    "<script src=\"assets/console.js\"></script>"));
  write("site/intelligence/index.html", page(
    "<h1>Intel</h1>" +
    "<link rel=\"stylesheet\" href=\"../assets/console.css\">" +
    "<a href=\"../\">Home</a>" +
    "<script src=\"../assets/intelligence.js\"></script>"));
  write("site/404.html", page("<h1>Not found.</h1>"));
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
}

test("A62 real tree audits clean with frozen grader pin", () => {
  const result = audit(ROOT);
  assert.deepEqual(result.findings, []);
  assert.equal(result.ok, true);
  assert.equal(result.summary.graderSha256, GRADER_SHA256);
  assert.ok(result.summary.sha256Entries >= 9, "manifest entries counted");
  assert.ok(result.summary.precacheEntries >= 50, "precache counted");
  assert.ok(result.summary.htmlPages >= 21, "html pages counted");
  assert.ok(result.summary.sourceJsFiles >= 50, "source JS counted");
  assert.ok(result.summary.sitemapUrls >= 11, "sitemap urls counted");
  assert.ok(result.summary.internalRefs >= 400, "internal refs counted");
  assert.ok(result.summary.blankTargetAnchors >= 100,
    "_blank anchors counted (anti-vacuity for A86 rel rule)");
  assert.ok(result.summary.externalRefs >= 100, "external refs counted");
  assert.equal(result.summary.protocolRelativeRefs, 0,
    "no protocol-relative refs in the real tree");
});

test("A62 synthetic clean fixture passes (mutation baseline)", () => {
  const result = withFixture(null);
  assert.deepEqual(result.findings, []);
  assert.equal(result.ok, true);
});

test("A62 mutation: tampered SHA256SUMS-pinned file is caught", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/assets/aci.js", (t) => t + "/* tampered */\n"));
  expectFinding(result, "sha256sums", /hash mismatch/);
});

test("A62 mutation: missing precache entry is caught", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/sw.js", (t) =>
      t.replace("  \"assets/console.css\",\n", "")));
  expectFinding(result, "sw-precache", /missing precache entry/);
});

test("A62 mutation: stale precache entry is caught", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/sw.js", (t) =>
      t.replace("  \"assets/console.css\",",
        "  \"assets/console.css\",\n  \"assets/ghost.js\",")));
  expectFinding(result, "sw-precache", /stale precache entry|does not exist/);
});

test("A62 mutation: page without CSP meta is caught", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, "")));
  expectFinding(result, "csp", /exactly one CSP meta, found 0/);
});

test("A62 mutation: inline event handler is caught", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/index.html", (t) =>
      t.replace("</body>", "<button onclick=\"go()\">Go</button></body>")));
  expectFinding(result, "inline-handler", /onclick/);
});

test("A62 mutation: eval sink in source JS is caught", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/assets/console.js", (t) => t + "eval(\"1+1\");\n"));
  expectFinding(result, "eval-sink", /eval/);
});

test("A62 mutation: extra unpublished signal is caught", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/data/intelligence-signals.json", (t) => {
      const data = JSON.parse(t);
      data.signals.push({ id: "sig-004", published: false });
      return JSON.stringify(data, null, 2) + "\n";
    }));
  expectFinding(result, "signals", /sig-004/);
});

test("A62 mutation: Barrow reference in site/ is caught", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/index.html", (t) =>
      t.replace("</body>", "<p>$" + "BAR" + "ROW</p></body>")));
  expectFinding(result, "barrow", /Barrow reference/);
});

test("A62 mutation: tampered frozen grader is caught", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/assets/grader.js", (t) => t + "\n/* tampered */\n"));
  expectFinding(result, "grader-hash", /hash mismatch/);
});

test("A62 mutation: secret-shaped string in site/ is caught, value withheld", () => {
  const fake = "ghp_" + "A".repeat(36);
  const result = withFixture((dir) =>
    edit(dir, "site/assets/console.js", (t) =>
      t + "var k = \"" + fake + "\";\n"));
  expectFinding(result, "secret", /GitHub personal access token shape/);
  assert.ok(!JSON.stringify(result.findings).includes(fake),
    "finding must never echo the matched value");
});

test("A62 fake secret fixture outside site/ is not flagged", () => {
  const result = withFixture((dir) => {
    fs.mkdirSync(path.join(dir, "tests"), { recursive: true });
    fs.writeFileSync(path.join(dir, "tests", "fake-fixture.js"),
      "var k = \"" + "ghp_" + "B".repeat(36) + "\";\n");
  });
  assert.deepEqual(result.findings, []);
  assert.equal(result.ok, true);
});

test("A62 mutation: sitemap loc with no file is caught", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/sitemap.xml", (t) => t.replace("</urlset>",
      "<url><loc>https://tjforstner-web.github.io/oddity-console/ghost/</loc></url>\n</urlset>")));
  expectFinding(result, "sitemap", /does not resolve/);
});

test("A62 mutation: broken internal href is caught", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/index.html", (t) =>
      t.replace("</body>", "<a href=\"nowhere/\">Broken</a></body>")));
  expectFinding(result, "internal-link", /nowhere/);
});

/* ---- A86 external-link ---- */
function inject(html) {
  return (dir) => edit(dir, "site/404.html", (t) =>
    t.replace("</body>", html + "</body>"));
}

test("A86 clean fixture: _blank anchor counted, no protocol-relative", () => {
  const result = withFixture(null);
  assert.deepEqual(result.findings, []);
  assert.equal(result.summary.blankTargetAnchors, 1);
  assert.equal(result.summary.externalRefs, 1);
  assert.equal(result.summary.protocolRelativeRefs, 0);
});

test("A86 mutation: _blank anchor without rel is caught", () => {
  const result = withFixture(inject(
    "<a href=\"https://example.com/\" target=\"_blank\">x</a>"));
  expectFinding(result, "external-link",
    /missing rel token\(s\): noopener, noreferrer/);
});

test("A86 mutation: _blank with noopener only misses noreferrer", () => {
  const result = withFixture(inject(
    "<a href=\"https://example.com/\" target=\"_blank\" " +
    "rel=\"noopener\">x</a>"));
  expectFinding(result, "external-link",
    /missing rel token\(s\): noreferrer$/);
});

test("A86 mutation: _blank with noreferrer only misses noopener", () => {
  const result = withFixture(inject(
    "<a href=\"https://example.com/\" target=\"_blank\" " +
    "rel=\"noreferrer\">x</a>"));
  expectFinding(result, "external-link",
    /missing rel token\(s\): noopener$/);
});

test("A86 mutation: rel substring is not a token (noopenerx)", () => {
  const result = withFixture(inject(
    "<a href=\"https://example.com/\" target=\"_blank\" " +
    "rel=\"noopenerx noreferrer\">x</a>"));
  expectFinding(result, "external-link",
    /missing rel token\(s\): noopener$/);
});

test("A86 mutation: duplicate rel attribute, first wins as in browsers", () => {
  const result = withFixture(inject(
    "<a href=\"https://example.com/\" target=\"_blank\" " +
    "rel=\"noopener\" rel=\"noreferrer\">x</a>"));
  expectFinding(result, "external-link",
    /missing rel token\(s\): noreferrer$/);
});

test("A86 mutation: entity-encoded target=_blank without rel is caught", () => {
  const result = withFixture(inject(
    "<a href=\"https://example.com/\" target=\"&#95;blank\">x</a>"));
  expectFinding(result, "external-link", /missing rel token/);
});

test("A86 clean variant: uppercase/unquoted/single-quoted _blank passes", () => {
  const result = withFixture(inject(
    "<A HREF='https://example.com/' TARGET=_BLANK " +
    "REL='NoOpener NoReferrer'>x " +
    "(opens in a new tab)</A>")); /* A140 warning */
  assert.deepEqual(result.findings, []);
  assert.equal(result.summary.blankTargetAnchors, 2);
});

test("A86 mutation: javascript:/data:/vbscript: hrefs are caught", () => {
  for (const scheme of ["javascript", "data", "vbscript"]) {
    const result = withFixture(inject(
      "<a href=\"" + scheme + ":payload\">x</a>"));
    expectFinding(result, "external-link",
      new RegExp("dangerous URL scheme in href: " + scheme + ":"));
  }
});

test("A86 mutation: obfuscated javascript: hrefs are caught", () => {
  const variants = [
    "  JaVaScRiPt:payload",          /* leading space + case */
    "&#106;avascript:payload",       /* entity-encoded first letter */
    "java\tscript:payload",          /* tab inside scheme */
    "javascript&#58;payload",        /* entity-encoded colon */
  ];
  for (const href of variants) {
    const result = withFixture(inject(
      "<a href=\"" + href + "\">x</a>"));
    expectFinding(result, "external-link",
      /dangerous URL scheme in href: javascript:/);
  }
});

test("A86 mutation: javascript: in src is still caught", () => {
  const result = withFixture(inject(
    "<img src=\"javascript:payload\" alt=\"fixture\">"));
  expectFinding(result, "external-link",
    /dangerous URL scheme in src: javascript:/);
});

test("A86 scope pin: data: in img src is not an external-link finding", () => {
  const result = withFixture(inject(
    "<img src=\"data:image/png;base64,iVBORw0KGgo=\" alt=\"fixture\">"));
  assert.deepEqual(result.findings, []);
});

test("A86 protocol-relative href is classified external, counted, not a finding", () => {
  for (const href of ["//example.com/x", "\\\\example.com/x"]) {
    const result = withFixture(inject(
      "<a href=\"" + href + "\">x</a>"));
    assert.deepEqual(result.findings, [],
      "protocol-relative must not fail or resolve internally: " + href);
    assert.equal(result.summary.protocolRelativeRefs, 1);
    assert.equal(result.summary.externalRefs, 2);
  }
});

test("A86 mutation: protocol-relative _blank without rel is caught", () => {
  const result = withFixture(inject(
    "<a href=\"//example.com/x\" target=\"_blank\">x</a>"));
  expectFinding(result, "external-link", /missing rel token/);
  assert.equal(result.summary.protocolRelativeRefs, 1);
});

test("A86 findings never echo the href value", () => {
  const marker = "SECRET-MARKER-" + "Z".repeat(24);
  const result = withFixture(inject(
    "<a href=\"https://example.com/?k=" + marker + "\" " +
    "target=\"_blank\">x</a>" +
    "<a href=\"data:text/html," + marker + "\">y</a>"));
  expectFinding(result, "external-link", /missing rel token/);
  expectFinding(result, "external-link", /dangerous URL scheme/);
  assert.ok(!JSON.stringify(result.findings).includes(marker),
    "finding must never echo the href value");
});

test("A62 CLI: exit 0 clean, exit 1 on findings, deterministic JSON", () => {
  const clean = execFileSync(process.execPath, [TOOL, "--json"],
    { cwd: ROOT, encoding: "utf8" });
  const again = execFileSync(process.execPath, [TOOL, "--json"],
    { cwd: ROOT, encoding: "utf8" });
  assert.equal(clean, again, "JSON output is byte-identical across runs");
  assert.equal(JSON.parse(clean).ok, true);

  const dir = buildFixture();
  try {
    edit(dir, "site/index.html", (t) =>
      t.replace("</body>", "<a href=\"nowhere/\">Broken</a></body>"));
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
    assert.match(stdout, /release-audit: FAIL/);
    assert.match(stdout, /\[internal-link\]/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
