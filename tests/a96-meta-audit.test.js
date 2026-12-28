"use strict";
/* A96 meta/social consistency audit — pins + mutation tests for
 * the release-gate check in tools/release-audit.js (meta-social).
 *
 * Real tree: exact measured state pinned (21 pages, 21 titles,
 * 20 descriptions, 19 og pages = 12 complete + 7 pinned
 * compiled-legacy og:title-only, 19 twitter cards, pinned
 * duplicate title/description groups of 7 compiled pages,
 * 1 pinned no-description noindex stub) and every pin asserted
 * present, so the gate's absent-pin tolerance for synthetic
 * fixtures can never mask a deleted real page. No hand-written
 * defect was found at A96, so no site/ bytes changed and no
 * CACHE_VERSION bump was required; compiled legacy defects are
 * pinned exactly, never hand-edited.
 *
 * Mutations run on temp fixture trees only; the real site/ is
 * never mutated. Findings must carry page + rule + counts/
 * lengths only — meta content values are never echoed.
 *
 * Limits: static markup only (JS-injected tags and response
 * headers invisible; duplicates exact-after-normalization, so
 * near-duplicates pass); no crawler treatment verified.
 * Same-model tests are not independent verification.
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
const { audit, PINNED_NO_DESCRIPTION, PINNED_META_LEGACY,
  META_TITLE_MIN, META_TITLE_MAX, META_DESCRIPTION_MIN,
  META_DESCRIPTION_MAX } = require(TOOL);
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
    " description for meta-audit tests.\">" +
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

/* Minimal tree satisfying every check, shaped like the real one
 * for A96: og/twitter-complete hand-written pages and the
 * noindex scanner stub as pinned no-description page (its og/
 * twitter tags are stripped too, like the real stub). The real
 * frozen grader bytes are copied in. */
function buildFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a96-"));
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
function expectMeta(result, detailRe) {
  assert.equal(result.ok, false,
    "audit must fail closed; findings: " +
    JSON.stringify(result.findings));
  const hit = result.findings.find((f) => f.check === "meta-social" &&
    detailRe.test(f.detail));
  assert.ok(hit, "expected [meta-social] finding matching " +
    detailRe + "; got " + JSON.stringify(result.findings));
  return hit;
}

/* Add the seven pinned compiled-legacy pages in their exact
 * pinned shape: one shared title (normalized length 26), one
 * shared description (103), og:title as the only og tag, one
 * twitter card, sitemap-listed and linked so no other check
 * fires. */
const LEGACY_TITLE = "Legacy fixture title 12345"; /* 26 chars */
const LEGACY_DESCRIPTION = "d".repeat(103);
function addCompiledLegacy(dir) {
  const write = (rel, content) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  };
  for (const rel of PINNED_META_LEGACY.ogIncompletePages) {
    write("site/" + rel,
      "<!DOCTYPE html>\n<html lang=\"en\"><head>" +
      "<meta http-equiv=\"Content-Security-Policy\" content=\"" +
      CSP + "\">" +
      "<meta name=\"viewport\" " +
      "content=\"width=device-width, initial-scale=1\">" +
      "<title>" + LEGACY_TITLE + "</title>" +
      "<meta name=\"description\" content=\"" +
      LEGACY_DESCRIPTION + "\">" +
      "<meta property=\"og:title\" content=\"Legacy og\">" +
      "<meta name=\"twitter:card\" " +
      "content=\"summary_large_image\">" +
      /* A114 known-legacy pin: the real compiled pages
       * carry apple web-app title/status metas with no
       * apple-touch-icon. */
      "<meta name=\"apple-mobile-web-app-title\" " +
      "content=\"Fixture\">" +
      "<meta name=\"apple-mobile-web-app-status-bar-style\" " +
      "content=\"black\">" +
      /* A110 known-legacy pin: the real compiled pages
       * carry one render-blocking classic head script
       * (the head-link guard). */
      "<script src=\"../assets/console.js\"></script>" +
      "</head><body><h1>Legacy</h1>" +
      /* A87 known-legacy pin: one empty-alt img per page. */
      "<img src=\"../assets/console.css\" alt=\"\">" +
      /* A108 known-legacy pin: the real compiled pages
       * carry no final newline. */
      "<a href=\"../\">Home</a></body></html>");
  }
  edit(dir, "site/sitemap.xml", (t) => t.replace("</urlset>",
    PINNED_META_LEGACY.ogIncompletePages.map((rel) =>
      "<url><loc>" + BASE + "/" +
      rel.replace(/index\.html$/, "") + "</loc></url>\n").join("") +
    "</urlset>"));
  edit(dir, "site/404.html", (t) => t.replace("</body>",
    PINNED_META_LEGACY.ogIncompletePages.map((rel) =>
      /* A140: distinct link names per destination, as
       * the link-text gate requires. */
      "<a href=\"" + rel.replace(/index\.html$/, "") +
      "\">Legacy " +
      rel.replace(/\/index\.html$/, "") +
      "</a>").join("") + "</body>"));
}

test("A96 real tree: exact meta/social state pinned", () => {
  const result = audit(ROOT);
  assert.deepEqual(result.findings, []);
  assert.equal(result.ok, true);
  const s = result.summary;
  assert.equal(s.htmlPages, 21);
  assert.equal(s.metaTitles, 21);
  assert.equal(s.metaDescriptions, 20);
  assert.equal(s.metaOgPages, 19);
  assert.equal(s.metaOgCompletePages, 12);
  assert.equal(s.metaOgPinnedIncompletePages, 7);
  assert.equal(s.metaTwitterPages, 19);
  assert.equal(s.metaTwitterCards, 19);
  assert.equal(s.metaPinnedDuplicateTitlePages, 7);
  assert.equal(s.metaPinnedDuplicateDescriptionPages, 7);
  assert.equal(s.metaPinnedNoDescriptionPages, 1);
  /* Every pinned page exists in the real tree, so absent-pin
   * tolerance cannot mask a deletion. */
  const pinned = new Set([
    ...Object.keys(PINNED_NO_DESCRIPTION),
    ...PINNED_META_LEGACY.duplicateTitle.pages,
    ...PINNED_META_LEGACY.duplicateDescription.pages,
    ...PINNED_META_LEGACY.ogIncompletePages,
  ]);
  assert.equal(pinned.size, 8);
  for (const rel of pinned)
    assert.ok(fs.existsSync(path.join(ROOT, "site", rel)),
      "pinned page exists: site/" + rel);
  assert.deepEqual(PINNED_META_LEGACY.duplicateTitle.pages,
    PINNED_META_LEGACY.ogIncompletePages);
  assert.equal(PINNED_META_LEGACY.duplicateTitle.length, 26);
  assert.equal(PINNED_META_LEGACY.duplicateDescription.length, 103);
  assert.deepEqual([META_TITLE_MIN, META_TITLE_MAX], [3, 70]);
  assert.deepEqual([META_DESCRIPTION_MIN, META_DESCRIPTION_MAX],
    [20, 320]);
});

test("A96 synthetic clean fixture passes with exact counts", () => {
  const result = withFixture(null);
  assert.deepEqual(result.findings, []);
  const s = result.summary;
  assert.equal(s.metaTitles, 5);
  assert.equal(s.metaDescriptions, 4);
  assert.equal(s.metaOgPages, 4);
  assert.equal(s.metaOgCompletePages, 4);
  assert.equal(s.metaOgPinnedIncompletePages, 0);
  assert.equal(s.metaTwitterCards, 4);
  assert.equal(s.metaPinnedNoDescriptionPages, 1);
  assert.equal(s.metaPinnedDuplicateTitlePages, 0);
});

test("A96 pinned compiled-legacy shape passes exactly", () => {
  const result = withFixture(addCompiledLegacy);
  assert.deepEqual(result.findings, []);
  const s = result.summary;
  assert.equal(s.metaTitles, 12);
  assert.equal(s.metaOgPinnedIncompletePages, 7);
  assert.equal(s.metaPinnedDuplicateTitlePages, 7);
  assert.equal(s.metaPinnedDuplicateDescriptionPages, 7);
});

test("A96 mutation: title count, emptiness, length", () => {
  const missing = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace(/<title>[^<]*<\/title>/, "")));
  expectMeta(missing, /meta\/title-count: expected exactly 1/);

  const doubled = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace("</title>", "</title><title>Second title</title>")));
  expectMeta(doubled, /meta\/title-count: expected exactly 1/);

  const empty = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace(/<title>[^<]*<\/title>/, "<title>  </title>")));
  expectMeta(empty, /meta\/title-empty/);

  const marker = "TITLE-MARKER-" + "T".repeat(80);
  const tooLong = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace(/<title>[^<]*<\/title>/,
        "<title>" + marker + "</title>")));
  const hit = expectMeta(tooLong, /meta\/title-length/);
  assert.equal(hit.path, "site/404.html");
  assert.ok(!JSON.stringify(tooLong.findings).includes(marker),
    "finding must never echo the title value");
});

test("A96 mutation: description presence, count, length, pin", () => {
  const missing = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace(/<meta name="description"[^>]*>/, "")));
  expectMeta(missing, /meta\/description-missing: indexable/);

  const doubled = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace("</head>",
        "<meta name=\"description\" content=\"A second unique " +
        "description for this page.\"></head>")));
  expectMeta(doubled, /meta\/description: expected at most 1/);

  const tooShort = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace(/<meta name="description" content="[^"]*">/,
        "<meta name=\"description\" content=\"short\">")));
  expectMeta(tooShort, /meta\/description: meta description/);

  /* Unpinned noindex page without a description fails closed. */
  const unpinnedNoindex = withFixture((dir) =>
    edit(dir, "site/404.html", (t) => t
      .replace(/<meta name="description"[^>]*>/, "")
      .replace("</head>",
        "<meta name=\"robots\" content=\"noindex\"></head>")));
  expectMeta(unpinnedNoindex, /meta\/description-missing: noindex/);

  /* The pinned stub gaining a description is a stale pin. */
  const stale = withFixture((dir) =>
    edit(dir, "site/scanner/index.html", (t) =>
      t.replace("</head>",
        "<meta name=\"description\" content=\"The stub now " +
        "describes itself for search.\"></head>")));
  expectMeta(stale, /meta\/description-pin-stale/);
});

test("A96 mutation: og all-or-none, duplicates, emptiness", () => {
  const partial = withFixture((dir) =>
    edit(dir, "site/404.html", (t) => t
      .replace(/<meta property="og:description"[^>]*>/, "")
      .replace(/<meta property="og:type"[^>]*>/, "")));
  expectMeta(partial,
    /meta\/og-incomplete: .*missing og:description, og:type/);

  const imageOnly = withFixture((dir) =>
    edit(dir, "site/404.html", (t) => t
      .replace(/<meta property="og:title"[^>]*>/,
        "<meta property=\"og:image\" " +
        "content=\"https://example.com/x.jpg\">")
      .replace(/<meta property="og:description"[^>]*>/, "")
      .replace(/<meta property="og:type"[^>]*>/, "")));
  expectMeta(imageOnly, /meta\/og-incomplete/);

  const doubled = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace("</head>",
        "<meta property=\"og:title\" content=\"Second og\">" +
        "</head>")));
  expectMeta(doubled, /meta\/og-title: expected at most 1/);

  const emptyType = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace(/<meta property="og:type" content="[^"]*">/,
        "<meta property=\"og:type\" content=\"\">")));
  expectMeta(emptyType, /meta\/og-type: og:type is empty/);
});

test("A96 mutation: twitter card consistency", () => {
  const noCard = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace(/<meta name="twitter:card"[^>]*>/, "")));
  expectMeta(noCard, /meta\/twitter-card-count: expected exactly 1/);

  const doubled = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace("</head>",
        "<meta name=\"twitter:card\" content=\"summary\"></head>")));
  expectMeta(doubled, /meta\/twitter-card-count: expected exactly 1/);

  const marker = "CARD-MARKER-" + "C".repeat(24);
  const badValue = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace(/<meta name="twitter:card" content="[^"]*">/,
        "<meta name=\"twitter:card\" content=\"" + marker + "\">")));
  expectMeta(badValue, /meta\/twitter-card-value/);
  assert.ok(!JSON.stringify(badValue.findings).includes(marker),
    "finding must never echo the card value");

  const doubledTitle = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace("</head>",
        "<meta name=\"twitter:title\" content=\"One\">" +
        "<meta name=\"twitter:title\" content=\"Two\"></head>")));
  expectMeta(doubledTitle,
    /meta\/twitter-title: expected at most 1/);
});

test("A96 mutation: duplicate title/description across pages", () => {
  const dupTitle = withFixture((dir) => {
    let homeTitle = null;
    edit(dir, "site/index.html", (t) => {
      homeTitle = t.match(/<title>([^<]*)<\/title>/)[1];
      return t;
    });
    edit(dir, "site/404.html", (t) =>
      t.replace(/<title>[^<]*<\/title>/,
        "<title>  " + homeTitle.toUpperCase() + " </title>"));
  });
  const hit = expectMeta(dupTitle, /meta\/duplicate-title: title/);
  assert.match(hit.detail, /shared by 2 pages/);

  const marker = "DUP-MARKER-" + "D".repeat(40);
  const dupDesc = withFixture((dir) => {
    for (const rel of ["site/index.html", "site/404.html"])
      edit(dir, rel, (t) =>
        t.replace(/<meta name="description" content="[^"]*">/,
          "<meta name=\"description\" content=\"" + marker + "\">"));
  });
  expectMeta(dupDesc, /meta\/duplicate-description/);
  assert.ok(!JSON.stringify(dupDesc.findings).includes(marker),
    "finding must never echo the description value");
});

test("A96 mutation: pinned legacy group growth/shrink/fix", () => {
  /* Growth: an eighth page joining the pinned title group. */
  const growth = withFixture((dir) => {
    addCompiledLegacy(dir);
    edit(dir, "site/404.html", (t) =>
      t.replace(/<title>[^<]*<\/title>/,
        "<title>" + LEGACY_TITLE + "</title>"));
  });
  const hit = expectMeta(growth, /meta\/duplicate-title: title/);
  assert.match(hit.detail, /shared by 8 pages/);

  /* Shrinkage: one compiled page leaves the group. */
  const shrink = withFixture((dir) => {
    addCompiledLegacy(dir);
    edit(dir, "site/faq/index.html", (t) =>
      t.replace(/<title>[^<]*<\/title>/,
        "<title>A unique legacy title</title>"));
  });
  expectMeta(shrink, /meta\/duplicate-title: title/);

  /* Value change at the same page set (length changes). */
  const changed = withFixture((dir) => {
    addCompiledLegacy(dir);
    for (const rel of PINNED_META_LEGACY.ogIncompletePages)
      edit(dir, "site/" + rel, (t) =>
        t.replace(LEGACY_DESCRIPTION, "e".repeat(90)));
  });
  expectMeta(changed, /meta\/duplicate-description/);

  /* Fixing every compiled page without updating the pins is
   * stale-pin in both duplicate rules and the og shape. */
  const fixed = withFixture((dir) => {
    addCompiledLegacy(dir);
    PINNED_META_LEGACY.ogIncompletePages.forEach((rel, i) => {
      edit(dir, "site/" + rel, (t) => t
        .replace(/<title>[^<]*<\/title>/,
          "<title>Unique legacy title " + i + "</title>")
        .replace(LEGACY_DESCRIPTION,
          "Unique legacy description number " + i + " for tests.")
        .replace("</head>",
          "<meta property=\"og:description\" content=\"Unique " +
          "og description " + i + " for tests.\">" +
          "<meta property=\"og:type\" content=\"website\"></head>"));
    });
  });
  expectMeta(fixed, /meta\/duplicate-title-pin-stale/);
  expectMeta(fixed, /meta\/duplicate-description-pin-stale/);
  expectMeta(fixed, /meta\/og-pin-stale/);
});

test("A96 CLI: summary line carries the meta/social counts", () => {
  const human = execFileSync(process.execPath, [TOOL],
    { cwd: ROOT, encoding: "utf8" });
  assert.match(human, /release-audit: PASS/);
  assert.match(human,
    /meta\/social: 21 titles, 20 descriptions; og pages 19/);
  assert.match(human,
    /\(12 complete, 7 pinned-incomplete\); twitter pages 19, cards 19/);
  const json = JSON.parse(execFileSync(process.execPath,
    [TOOL, "--json"], { cwd: ROOT, encoding: "utf8" }));
  assert.equal(json.ok, true);
  assert.equal(json.summary.metaTitles, 21);
  assert.equal(json.summary.metaPinnedDuplicateTitlePages, 7);
});
