"use strict";
/* A94 sitemap / robots / canonical consistency audit — pins +
 * mutation tests for the release-gate checks in
 * tools/release-audit.js (sitemap / robots / canonical).
 *
 * Real tree: exact measured state pinned (21 pages = 14
 * hand-written + 7 compiled legacy, 19 indexable + 2 noindex,
 * 11 sitemap-covered + 10 pinned-excluded, 5 canonicals, 1 robots
 * Sitemap directive) and every pin asserted present with a reason,
 * so the gate's absent-pin tolerance for synthetic fixtures can
 * never mask a deleted real page. The six A6 duplicate routes are
 * pinned in current state only: directory form in the sitemap,
 * .html twin pinned-excluded; resolving A6 is owner-blocked and
 * nothing here fixes routes or hand-edits compiled pages.
 *
 * Mutations run on temp fixture trees only; the real site/ is
 * never mutated. Findings must carry counts/classes/paths only —
 * canonical and robots values are never echoed.
 *
 * Limits: static markup only (JS-injected tags, X-Robots-Tag,
 * host redirects invisible); same-model tests are not independent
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
const { audit, COMPILED_LEGACY_PAGES, PINNED_SITEMAP_EXCLUSIONS,
  PINNED_CANONICAL_CONSOLIDATIONS } = require(TOOL);
const BASE = "https://tjforstner-web.github.io/oddity-console";
/* font-src 'none': the fixture loads no @font-face CSS,
 * and A116 fails an allowed-but-unused font source. */
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; " +
  "img-src 'self'; font-src 'none'; connect-src 'self'; " +
  "worker-src 'self'; frame-src 'none'; media-src 'none'; " +
  "manifest-src 'self'; object-src 'none'; base-uri 'self'; " +
  "form-action 'none'";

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
const canonical = (url) =>
  "<link rel=\"canonical\" href=\"" + url + "\">";

/* Minimal tree satisfying every check, shaped like the real one
 * for A94: canonicals on home + intelligence, a pinned-excluded
 * .html twin and 404, and the noindex scanner stub canonicalizing
 * home. The real frozen grader bytes are copied in. */
function buildFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a94-"));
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
    "<a href=\"faq.html\">FAQ twin</a>" +
    "<script src=\"assets/grader.js\"></script>" +
    "<script src=\"assets/console.js\"></script>",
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
  /* A96: the real stub is the pinned no-description page. */
  write("site/scanner/index.html", page("<h1>Moved.</h1>",
    "<meta name=\"robots\" content=\"noindex, nofollow\">" +
    canonical(BASE + "/"))
    .replace(/<meta name="description"[^>]*>/, ""));
  write("site/assets/console.css", "body { color: #111; }\n");
  /* A106: one valid media file; JS-referenced below so A92
   * marks it referenced (media inventory anti-vacuity). */
  write("site/favicon.svg",
    "<svg xmlns=\"http://www.w3.org/2000/svg\" " +
    "viewBox=\"0 0 32 32\"><rect width=\"32\" " +
    "height=\"32\"/></svg>\n");
  write("site/assets/console.js",
    "\"use strict\";\n" +
    "fetch(new URL(\"data/status-log.json\", document.baseURI));\n" +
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
    "User-agent: *\nAllow: /\nSitemap: " + BASE + "/sitemap.xml\n");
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
const addLoc = (loc) => (dir) =>
  edit(dir, "site/sitemap.xml", (t) => t.replace("</urlset>",
    "<url><loc>" + loc + "</loc></url>\n</urlset>"));

test("A94 real tree: exact sitemap/robots/canonical state pinned", () => {
  const result = audit(ROOT);
  assert.deepEqual(result.findings, []);
  const s = result.summary;
  assert.equal(s.htmlPages, 21);
  assert.equal(s.handWrittenPages, 14);
  assert.equal(s.compiledLegacyPages, 7);
  assert.equal(s.indexablePages, 19);
  assert.equal(s.noindexPages, 2);
  assert.equal(s.sitemapUrls, 11);
  assert.equal(s.sitemapCoveredPages, 11);
  assert.equal(s.sitemapPinnedExcludedPages, 10);
  assert.equal(s.canonicalLinks, 5);
  assert.equal(s.robotsSitemapDirectives, 1);
  /* Every pin exists in the real tree with a stated reason. */
  assert.deepEqual([...COMPILED_LEGACY_PAGES].sort(), [
    "annexation/index.html", "disclosure/index.html",
    "faq/index.html", "gallery/index.html", "log/index.html",
    "projects/index.html", "story/index.html",
  ]);
  assert.deepEqual(Object.keys(PINNED_SITEMAP_EXCLUSIONS).sort(), [
    "404.html", "disclosure.html", "faq.html", "gallery.html",
    "log.html", "projects.html", "research/index.html",
    "scanner/index.html", "story.html", "updates.html",
  ]);
  for (const rel of [...COMPILED_LEGACY_PAGES,
      ...Object.keys(PINNED_SITEMAP_EXCLUSIONS),
      ...Object.keys(PINNED_CANONICAL_CONSOLIDATIONS)])
    assert.ok(fs.existsSync(path.join(ROOT, "site", rel)),
      "pinned page exists: site/" + rel);
  for (const pin of Object.values(PINNED_SITEMAP_EXCLUSIONS))
    assert.ok(pin.reason.length > 10, "exclusion reason stated");
  assert.deepEqual(PINNED_CANONICAL_CONSOLIDATIONS,
    { "scanner/index.html": BASE + "/" });
  /* A6 pinned, not fixed: both forms exist, sitemap lists only
   * the directory form. */
  const sitemap = fs.readFileSync(
    path.join(ROOT, "site/sitemap.xml"), "utf8");
  for (const name of ["disclosure", "faq", "gallery", "log",
      "projects", "story"]) {
    assert.ok(fs.existsSync(path.join(ROOT, "site", name + ".html")));
    assert.ok(fs.existsSync(
      path.join(ROOT, "site", name, "index.html")));
    assert.ok(sitemap.includes("<loc>" + BASE + "/" + name +
      "/</loc>"), name + "/ listed");
    assert.ok(!sitemap.includes(name + ".html"),
      name + ".html not listed");
  }
});

test("A94 synthetic clean fixture passes with exact counts", () => {
  const result = withFixture(null);
  assert.deepEqual(result.findings, []);
  const s = result.summary;
  assert.equal(s.handWrittenPages, 5);
  assert.equal(s.compiledLegacyPages, 0);
  assert.equal(s.indexablePages, 4);
  assert.equal(s.noindexPages, 1);
  assert.equal(s.sitemapCoveredPages, 2);
  assert.equal(s.sitemapPinnedExcludedPages, 3);
  assert.equal(s.canonicalLinks, 3);
  assert.equal(s.robotsSitemapDirectives, 1);
});

test("A94 mutation: sitemap loc forms and targets are caught", () => {
  expectFinding(withFixture(addLoc(BASE + "/ghost/")),
    "sitemap", /does not resolve/);
  const htmlForm = withFixture(addLoc(BASE + "/faq.html"));
  expectFinding(htmlForm, "sitemap", /not in directory form/);
  expectFinding(htmlForm, "sitemap", /stale pin.*now listed/);
  const slashless = withFixture(addLoc(BASE + "/intelligence"));
  expectFinding(slashless, "sitemap", /not in directory form/);
  expectFinding(slashless, "sitemap", /duplicate sitemap target/);
  expectFinding(withFixture(addLoc(BASE + "/")),
    "sitemap", /duplicate sitemap loc/);
  expectFinding(withFixture(addLoc(BASE + "/intelligence/?x=1")),
    "sitemap", /query\/fragment/);
});

test("A94 mutation: dropping a loc uncovers its page and canonical", () => {
  const result = withFixture((dir) =>
    edit(dir, "site/sitemap.xml", (t) => t.replace(
      "<url><loc>" + BASE + "/intelligence/</loc></url>\n", "")));
  const hit = expectFinding(result, "sitemap",
    /neither in sitemap\.xml nor pinned-excluded/);
  assert.equal(hit.path, "site/intelligence/index.html");
  expectFinding(result, "canonical",
    /not present verbatim in sitemap/);
});

test("A94 mutation: new indexable page must be listed or pinned", () => {
  const addPage = (headExtra) => (dir) => {
    fs.mkdirSync(path.join(dir, "site/newpage"), { recursive: true });
    fs.writeFileSync(path.join(dir, "site/newpage/index.html"),
      page("<h1>New page</h1><a href=\"../\">Home</a>",
        headExtra));
    edit(dir, "site/404.html", (t) => t.replace("</body>",
      "<a href=\"newpage/\">New</a></body>"));
  };
  const hit = expectFinding(withFixture(addPage("")),
    "sitemap", /indexable hand-written page is neither/);
  assert.equal(hit.path, "site/newpage/index.html");
  /* Unpinned noindex + unlisted is consistent... */
  assert.deepEqual(withFixture(addPage(
    "<meta name=\"robots\" content=\"noindex\">")).findings, []);
  /* ...but listing a noindex page is a contradiction. */
  const listed = withFixture((dir) => {
    addPage("<meta name=\"robots\" content=\"noindex\">")(dir);
    addLoc(BASE + "/newpage/")(dir);
  });
  expectFinding(listed, "sitemap", /noindex page is listed/);
});

test("A94 mutation: robots Sitemap directive consistency", () => {
  expectFinding(withFixture((dir) =>
    edit(dir, "site/robots.txt", (t) =>
      t.replace(/^Sitemap:.*\n/m, ""))),
    "robots", /exactly one Sitemap directive, found 0/);
  const marker = "ROBOTS-MARKER-" + "Q".repeat(16);
  const wrong = withFixture((dir) =>
    edit(dir, "site/robots.txt", (t) => t.replace(
      BASE + "/sitemap.xml", "https://example.com/" + marker)));
  expectFinding(wrong, "robots", /does not name the canonical/);
  assert.ok(!JSON.stringify(wrong.findings).includes(marker),
    "finding must never echo the directive value");
  expectFinding(withFixture((dir) =>
    edit(dir, "site/robots.txt", (t) =>
      t + "Sitemap: " + BASE + "/sitemap.xml\n")),
    "robots", /exactly one Sitemap directive, found 2/);
  expectFinding(withFixture((dir) =>
    fs.rmSync(path.join(dir, "site/robots.txt"))),
    "robots", /robots\.txt missing/);
  expectFinding(withFixture((dir) =>
    edit(dir, "site/robots.txt", (t) =>
      t.replace("Allow: /\n", "Disallow: /\n"))),
    "robots", /Disallow: \/ under User-agent: \*/);
});

test("A94 mutation: canonical defects are caught, value withheld", () => {
  const marker = "CANON-MARKER-" + "Z".repeat(16);
  const variants = [
    [BASE + "/ghost/", /does not resolve/],
    [BASE + "/faq.html", /not in sitemap directory form/],
    ["intelligence/", /not absolute under the canonical base/],
    [BASE + "/intelligence/", /neither self-referential/],
    [BASE + "/?k=" + marker, /query\/fragment/],
    ["", /has no href/],
  ];
  for (const [href, re] of variants) {
    const result = withFixture((dir) =>
      edit(dir, "site/index.html", (t) =>
        t.replace(canonical(BASE + "/"), canonical(href))));
    expectFinding(result, "canonical", re);
    assert.ok(!JSON.stringify(result.findings).includes(marker),
      "finding must never echo the canonical value");
  }
  expectFinding(withFixture((dir) =>
    edit(dir, "site/index.html", (t) => t.replace("</title>",
      "</title>" + canonical(BASE + "/")))),
    "canonical", /exactly one canonical link, found 2/);
});

test("A94 mutation: stale pins fail closed in both directions", () => {
  /* Pinned indexable exclusion turning noindex. */
  expectFinding(withFixture((dir) =>
    edit(dir, "site/404.html", (t) => t.replace("</title>",
      "</title><meta name=\"robots\" content=\"noindex\">"))),
    "sitemap", /stale pin.*assumes indexable/);
  /* Pinned noindex stub losing its noindex. */
  expectFinding(withFixture((dir) =>
    edit(dir, "site/scanner/index.html", (t) =>
      t.replace("<meta name=\"robots\" " +
        "content=\"noindex, nofollow\">", ""))),
    "sitemap", /stale pin.*assumes noindex/);
  /* Pinned consolidation removed or retargeted. */
  expectFinding(withFixture((dir) =>
    edit(dir, "site/scanner/index.html", (t) =>
      t.replace(canonical(BASE + "/"), ""))),
    "canonical", /pinned canonical consolidation is missing/);
  expectFinding(withFixture((dir) =>
    edit(dir, "site/scanner/index.html", (t) =>
      t.replace(canonical(BASE + "/"),
        canonical(BASE + "/intelligence/")))),
    "canonical", /no longer matches the pinned consolidation/);
  /* Pinned-excluded stub listed in the sitemap. */
  const listed = withFixture(addLoc(BASE + "/scanner/"));
  expectFinding(listed, "sitemap", /stale pin.*now listed/);
  expectFinding(listed, "sitemap", /noindex page is listed/);
  /* Ambiguous duplicate robots meta. */
  expectFinding(withFixture((dir) =>
    edit(dir, "site/index.html", (t) => t.replace("</title>",
      "</title><meta name=\"robots\" content=\"index,follow\">" +
      "<meta name=\"robots\" content=\"noindex\">"))),
    "robots", /at most one robots meta, found 2/);
});

test("A94 CLI: summary line carries the consistency counts", () => {
  const human = execFileSync(process.execPath, [TOOL],
    { cwd: ROOT, encoding: "utf8" });
  assert.match(human, /release-audit: PASS/);
  assert.match(human,
    /sitemap\/robots\/canonical: 14 hand-written pages, 7 compiled legacy; indexable 19, noindex 2; sitemap-covered 11, pinned-excluded 10; canonical links 5; robots Sitemap directives 1/);
});
