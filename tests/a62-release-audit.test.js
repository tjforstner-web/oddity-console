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
 * verification. */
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

function page(body) {
  return "<!DOCTYPE html>\n<html><head>" +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"" + CSP + "\">" +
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
    "<link rel=\"stylesheet\" href=\"assets/console.css\">" +
    "<a href=\"intelligence/\">Intelligence</a>" +
    "<script src=\"assets/grader.js\"></script>" +
    "<script src=\"assets/console.js\"></script>"));
  write("site/intelligence/index.html", page(
    "<link rel=\"stylesheet\" href=\"../assets/console.css\">" +
    "<a href=\"../\">Home</a>" +
    "<script src=\"../assets/intelligence.js\"></script>"));
  write("site/404.html", page("<p>Not found.</p>"));
  write("site/assets/console.css", "body { color: #111; }\n");
  write("site/assets/console.js",
    "\"use strict\";\nfetch(new URL(\"data/status-log.json\", " +
    "document.baseURI));\n");
  write("site/assets/intelligence.js",
    "\"use strict\";\nfetch(\"../data/intelligence-signals.json\");\n");
  write("site/assets/aci.js", "\"use strict\";\n/* fixture engine */\n");
  fs.copyFileSync(path.join(ROOT, "site/assets/grader.js"),
    path.join(dir, "site/assets/grader.js"));
  write("site/data/status-log.json", "{\"entries\": []}\n");
  write("site/data/intelligence-signals.json", JSON.stringify({
    schemaVersion: 2,
    signals: ["sig-001", "sig-002", "sig-003"].map((id) =>
      ({ id, published: true })),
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
