"use strict";
/* A98 structured-data audit — pins + mutation tests for the
 * release-gate check in tools/release-audit.js (structured-data:
 * JSON-LD + hreflang + robots-meta vocabulary).
 *
 * Real tree: exact measured state pinned (21 pages, 1 JSON-LD
 * block on the indexable home page with 1 typed node, 0 hreflang
 * links, 6 robots metas, 0 bot-specific metas, empty noindex
 * JSON-LD pin set, zero JSON-LD/hreflang/robots-meta on the seven
 * compiled legacy pages). No defect was found at A98, so no
 * site/ bytes changed and no CACHE_VERSION bump was required;
 * compiled pages were not hand-edited.
 *
 * Mutations run on temp fixture trees only; the real site/ is
 * never mutated. Findings must carry page + rule + counts only —
 * JSON-LD, hreflang, href and robots values are never echoed.
 *
 * Limits: static markup only (JS-injected JSON-LD invisible;
 * @context/@type semantics beyond presence/shape unverified;
 * hreflang reciprocity only inside site/); no crawler treatment
 * verified. Same-model tests are not independent verification.
 * Rating stays 3.8/5; no deploy. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const TOOL = path.join(ROOT, "tools", "release-audit.js");
const { audit, PINNED_JSONLD_NOINDEX, ROBOTS_META_TOKENS,
  ROBOTS_BOT_NAMES, COMPILED_LEGACY_PAGES } = require(TOOL);
const BASE = "https://tjforstner-web.github.io/oddity-console";
/* font-src 'none': the fixture loads no @font-face CSS, and
 * A116 fails an allowed-but-unused font source. */
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; " +
  "img-src 'self'; font-src 'none'; connect-src 'self'; " +
  "worker-src 'self'; frame-src 'none'; media-src 'none'; " +
  "manifest-src 'self'; object-src 'none'; base-uri 'self'; " +
  "form-action 'none'";
const LD_HOME = "<script type=\"application/ld+json\">" +
  "{\"@context\":\"https://schema.org\",\"@type\":\"WebSite\"," +
  "\"name\":\"Fixture\"}</script>";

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
    " description for structured-data tests.\">" +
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
const alternate = (lang, url) =>
  "<link rel=\"alternate\" hreflang=\"" + lang +
  "\" href=\"" + url + "\">";

/* Minimal tree satisfying every check, shaped like the real one
 * for A98: one JSON-LD block + robots index,follow on home, a
 * reciprocal hreflang pair home <-> intelligence (with
 * x-default), and the noindex scanner stub with no JSON-LD and
 * no hreflang. The real frozen grader bytes are copied in. */
function buildFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a98-"));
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
    "<script src=\"assets/grader.js\"></script>" +
    "<script src=\"assets/console.js\"></script>",
    "<meta name=\"robots\" content=\"index,follow\">" +
    canonical(BASE + "/") +
    alternate("en", BASE + "/") +
    alternate("es", BASE + "/intelligence/") +
    alternate("x-default", BASE + "/") +
    LD_HOME));
  write("site/intelligence/index.html", page(
    "<h1>Intel</h1>" +
    "<link rel=\"stylesheet\" href=\"../assets/console.css\">" +
    "<a href=\"../\">Home</a>" +
    "<script src=\"../assets/intelligence.js\"></script>",
    canonical(BASE + "/intelligence/") +
    alternate("es", BASE + "/intelligence/") +
    alternate("en", BASE + "/")));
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
function expectSd(result, detailRe) {
  assert.equal(result.ok, false,
    "audit must fail closed; findings: " +
    JSON.stringify(result.findings));
  const hit = result.findings.find((f) =>
    f.check === "structured-data" && detailRe.test(f.detail));
  assert.ok(hit, "expected [structured-data] finding matching " +
    detailRe + "; got " + JSON.stringify(result.findings));
  return hit;
}
const addToHead = (rel, extra) => (dir) =>
  edit(dir, rel, (t) => t.replace("</head>", extra + "</head>"));
const ld = (json) =>
  "<script type=\"application/ld+json\">" + json + "</script>";

test("A98 real tree: exact structured-data state pinned", () => {
  const result = audit(ROOT);
  assert.deepEqual(result.findings, []);
  assert.equal(result.ok, true);
  const s = result.summary;
  assert.equal(s.htmlPages, 21);
  assert.equal(s.sdJsonLdBlocks, 1);
  assert.equal(s.sdJsonLdPages, 1);
  assert.equal(s.sdJsonLdTypedNodes, 1);
  assert.equal(s.sdPinnedNoindexJsonLdPages, 0);
  assert.equal(s.sdHreflangLinks, 0);
  assert.equal(s.sdHreflangPages, 0);
  assert.equal(s.sdRobotsMetas, 6);
  assert.equal(s.sdBotRobotsMetas, 0);
  assert.deepEqual(PINNED_JSONLD_NOINDEX, {});
  /* The seven compiled legacy pages carry no JSON-LD, hreflang
   * or robots meta: any appearing there is a new-class finding,
   * never a hand-edit. */
  assert.equal(COMPILED_LEGACY_PAGES.size, 7);
  for (const rel of COMPILED_LEGACY_PAGES) {
    const html = fs.readFileSync(
      path.join(ROOT, "site", rel), "utf8");
    assert.ok(!/ld\+json/i.test(html), "no JSON-LD: site/" + rel);
    assert.ok(!/hreflang/i.test(html), "no hreflang: site/" + rel);
    assert.ok(!/name="robots"/i.test(html),
      "no robots meta: site/" + rel);
  }
  assert.ok(ROBOTS_META_TOKENS.has("noindex"));
  assert.ok(!ROBOTS_META_TOKENS.has("noodp"),
    "obsolete directives stay outside the vocabulary");
  assert.ok(ROBOTS_BOT_NAMES.has("googlebot"));
});

test("A98 synthetic clean fixture passes with exact counts", () => {
  const result = withFixture(null);
  assert.deepEqual(result.findings, []);
  const s = result.summary;
  assert.equal(s.sdJsonLdBlocks, 1);
  assert.equal(s.sdJsonLdPages, 1);
  assert.equal(s.sdJsonLdTypedNodes, 1);
  assert.equal(s.sdHreflangLinks, 5);
  assert.equal(s.sdHreflangPages, 2);
  assert.equal(s.sdRobotsMetas, 2);
  assert.equal(s.sdBotRobotsMetas, 0);
});

test("A98 JSON-LD shapes that pass: @graph, array, type array", () => {
  const graph = withFixture((dir) =>
    edit(dir, "site/index.html", (t) => t.replace(LD_HOME,
      ld("{\"@context\":\"https://schema.org\",\"@graph\":[" +
        "{\"@type\":\"WebSite\"},{\"@type\":\"Organization\"}]}"))));
  assert.deepEqual(graph.findings, []);
  assert.equal(graph.summary.sdJsonLdTypedNodes, 2);

  const array = withFixture((dir) =>
    edit(dir, "site/index.html", (t) => t.replace(LD_HOME,
      ld("[{\"@context\":\"https://schema.org\"," +
        "\"@type\":[\"WebSite\",\"Thing\"]}]"))));
  assert.deepEqual(array.findings, []);
  assert.equal(array.summary.sdJsonLdTypedNodes, 1);

  /* A commented-out block is not markup and must not count. */
  const commented = withFixture(addToHead("site/404.html",
    "<!-- " + ld("{\"@type\":\"Thing\"}") + " -->"));
  assert.deepEqual(commented.findings, []);
  assert.equal(commented.summary.sdJsonLdBlocks, 1);
});

test("A98 mutation: JSON-LD parse, emptiness, closure, shape", () => {
  const marker = "LD-MARKER-" + "L".repeat(24);
  const broken = withFixture(addToHead("site/404.html",
    ld("{\"@context\":\"x\",\"@type\":\"" + marker + "\",}")));
  const hit = expectSd(broken, /sd\/jsonld-parse/);
  assert.equal(hit.path, "site/404.html");
  assert.ok(!JSON.stringify(broken.findings).includes(marker),
    "finding must never echo JSON-LD content");

  expectSd(withFixture(addToHead("site/404.html", ld("  "))),
    /sd\/jsonld-empty/);
  expectSd(withFixture(addToHead("site/404.html",
    "<script type=\"application/ld+json\">{\"@type\":\"Thing\"}")),
    /sd\/jsonld-unclosed/);
  expectSd(withFixture(addToHead("site/404.html", ld("\"Thing\""))),
    /sd\/jsonld-shape: top-level/);
  expectSd(withFixture(addToHead("site/404.html", ld("[]"))),
    /sd\/jsonld-shape: top-level JSON-LD array is empty/);
  expectSd(withFixture(addToHead("site/404.html",
    ld("[\"Thing\"]"))), /sd\/jsonld-node-shape/);
});

test("A98 mutation: JSON-LD @context/@type/@graph rules", () => {
  expectSd(withFixture(addToHead("site/404.html",
    ld("{\"@type\":\"Thing\"}"))), /sd\/jsonld-context/);
  expectSd(withFixture(addToHead("site/404.html",
    ld("{\"@context\":\"https://schema.org\"}"))),
    /sd\/jsonld-type-missing/);
  expectSd(withFixture(addToHead("site/404.html",
    ld("{\"@context\":\"https://schema.org\",\"@type\":\"\"}"))),
    /sd\/jsonld-type-shape/);
  expectSd(withFixture(addToHead("site/404.html",
    ld("{\"@context\":\"https://schema.org\",\"@type\":[]}"))),
    /sd\/jsonld-type-shape/);
  expectSd(withFixture(addToHead("site/404.html",
    ld("{\"@context\":\"https://schema.org\",\"@graph\":[]}"))),
    /sd\/jsonld-graph-shape/);
  expectSd(withFixture(addToHead("site/404.html",
    ld("{\"@context\":\"https://schema.org\",\"@graph\":[" +
      "{\"name\":\"untyped\"}]}"))), /sd\/jsonld-type-missing/);
});

test("A98 mutation: duplicate block and noindex JSON-LD", () => {
  expectSd(withFixture(addToHead("site/index.html", LD_HOME)),
    /sd\/jsonld-duplicate/);
  /* The noindex scanner stub gaining JSON-LD fails closed:
   * the pin set is empty. */
  const noindex = withFixture(addToHead("site/scanner/index.html",
    ld("{\"@context\":\"https://schema.org\"," +
      "\"@type\":\"WebPage\"}")));
  const hit = expectSd(noindex, /sd\/jsonld-noindex/);
  assert.equal(hit.path, "site/scanner/index.html");
});

test("A98 mutation: hreflang value, rel, duplicate, href", () => {
  const marker = "en_US_MARKER";
  const malformed = withFixture((dir) =>
    edit(dir, "site/index.html", (t) =>
      t.replace("hreflang=\"es\"", "hreflang=\"" + marker + "\"")));
  expectSd(malformed, /sd\/hreflang-value/);
  assert.ok(!JSON.stringify(malformed.findings).includes(marker),
    "finding must never echo the hreflang value");

  expectSd(withFixture((dir) =>
    edit(dir, "site/index.html", (t) =>
      t.replace("<link rel=\"alternate\" hreflang=\"es\"",
        "<link rel=\"stylesheet\" hreflang=\"es\""))),
    /sd\/hreflang-rel/);
  expectSd(withFixture(addToHead("site/index.html",
    alternate("en", BASE + "/"))), /sd\/hreflang-duplicate/);
  expectSd(withFixture(addToHead("site/404.html",
    alternate("en", "/oddity-console/") +
    alternate("fr", BASE + "/404.html"))), /sd\/hreflang-href/);
  expectSd(withFixture(addToHead("site/404.html",
    alternate("en", "http://example.com/") +
    alternate("fr", BASE + "/404.html"))), /sd\/hreflang-href/);
});

test("A98 mutation: hreflang self, noindex, reciprocity, target", () => {
  /* Alternates with no self-referential entry. */
  expectSd(withFixture(addToHead("site/404.html",
    alternate("en", BASE + "/"))), /sd\/hreflang-self/);
  /* Hreflang on the noindex stub. */
  expectSd(withFixture(addToHead("site/scanner/index.html",
    alternate("en", BASE + "/scanner/"))),
    /sd\/hreflang-noindex/);
  /* Intelligence stops linking back to home. */
  const broken = withFixture((dir) =>
    edit(dir, "site/intelligence/index.html", (t) =>
      t.replace(alternate("en", BASE + "/"), "")));
  const hit = expectSd(broken, /sd\/hreflang-reciprocity/);
  assert.equal(hit.path, "site/index.html");
  /* Alternate inside the canonical base resolving to no file. */
  expectSd(withFixture(addToHead("site/404.html",
    alternate("en", BASE + "/nope/") +
    alternate("fr", BASE + "/404.html"))),
    /sd\/hreflang-target/);
});

test("A98 mutation: robots-meta vocabulary and contradictions", () => {
  const marker = "robots-marker-token";
  const unknown = withFixture(addToHead("site/404.html",
    "<meta name=\"robots\" content=\"index, " + marker + "\">"));
  expectSd(unknown, /sd\/robots-vocab/);
  assert.ok(!JSON.stringify(unknown.findings).includes(marker),
    "finding must never echo the robots value");

  expectSd(withFixture(addToHead("site/404.html",
    "<meta name=\"robots\" content=\"index, noindex\">")),
    /sd\/robots-contradiction: .*index\+noindex/);
  expectSd(withFixture(addToHead("site/404.html",
    "<meta name=\"robots\" content=\"all, nofollow\">")),
    /sd\/robots-contradiction: .*all\+nofollow/);
  expectSd(withFixture(addToHead("site/404.html",
    "<meta name=\"robots\" content=\"index, index\">")),
    /sd\/robots-duplicate/);
  expectSd(withFixture(addToHead("site/404.html",
    "<meta name=\"robots\" content=\"\">")), /sd\/robots-empty/);
  expectSd(withFixture(addToHead("site/404.html",
    "<meta name=\"robots\" content=\"max-snippet:abc\">")),
    /sd\/robots-param/);
  expectSd(withFixture(addToHead("site/404.html",
    "<meta name=\"robots\" content=\"noodp\">")),
    /sd\/robots-vocab/);

  /* Parameterized forms in shape pass. */
  const params = withFixture(addToHead("site/404.html",
    "<meta name=\"robots\" content=\"index, max-snippet:-1, " +
    "max-image-preview:large, max-video-preview:0, " +
    "unavailable_after:2027-01-01\">"));
  assert.deepEqual(params.findings, []);
});

test("A98 mutation: bot-specific robots metas", () => {
  const valid = withFixture(addToHead("site/404.html",
    "<meta name=\"googlebot\" content=\"noindex, nofollow\">"));
  assert.deepEqual(valid.findings, []);
  assert.equal(valid.summary.sdBotRobotsMetas, 1);

  expectSd(withFixture(addToHead("site/404.html",
    "<meta name=\"googlebot\" content=\"index\">" +
    "<meta name=\"googlebot\" content=\"follow\">")),
    /sd\/robots-bot-count/);
  expectSd(withFixture(addToHead("site/404.html",
    "<meta name=\"bingbot\" content=\"bogus-directive\">")),
    /sd\/robots-vocab/);
});

test("A98 CLI: summary line carries the structured-data counts", () => {
  const human = execFileSync(process.execPath, [TOOL],
    { cwd: ROOT, encoding: "utf8" });
  assert.match(human, /release-audit: PASS/);
  assert.match(human,
    /structured-data: 1 JSON-LD block\(s\) on 1 page\(s\), 1 typed node\(s\)/);
  assert.match(human,
    /hreflang links 0 on 0 page\(s\); robots metas 6, bot-specific 0/);
  const json = JSON.parse(execFileSync(process.execPath,
    [TOOL, "--json"], { cwd: ROOT, encoding: "utf8" }));
  assert.equal(json.ok, true);
  assert.equal(json.summary.sdJsonLdBlocks, 1);
  assert.equal(json.summary.sdRobotsMetas, 6);
});
