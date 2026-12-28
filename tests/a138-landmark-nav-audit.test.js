"use strict";
/* A138 landmark/navigation semantics audit — pins +
 * mutation tests for the release-gate check in
 * tools/release-audit.js (landmark-nav, rules in
 * tools/landmark-nav-audit.js).
 *
 * A87 owns control naming/duplicate ids, A126 aria
 * grammars, dangling references, and same-role
 * landmark name duplicates, A130 skip-link target
 * resolution/focusability/position. A138 owns the
 * landmark map: presence beside other landmarks,
 * banner/main/contentinfo uniqueness and top-level
 * placement, nested navigation, landmark naming when
 * duplicated or always (navigation/complementary/
 * region/form house rules), role-word and cross-role
 * duplicate names, aria-hidden/empty landmarks,
 * navigation/search/form content shape, breadcrumb/
 * pagination naming and aria-current coherence, skip
 * links landing on main, landmark roles on controls,
 * and top-level landmark order — split so no defect
 * is double-counted against A126/A130.
 *
 * Real tree (39251db): 21 pages, 3200 elements, 135
 * visible landmarks (banner 20, contentinfo 20, main
 * 20, navigation 23, complementary 1, region 51,
 * search 0, form 0), 75 named / 60 unnamed (the
 * banner/contentinfo/main trio on 20 pages), 5 hidden
 * landmarks, 0 explicit landmark roles, 28 headers
 * (8 scoped), 21 footers (1 scoped), 24 nav elements,
 * 56 sections (55 named), 2 forms (0 named), 2
 * breadcrumb navs, 0 pagination navs, 16
 * aria-current=page, 12 skip links, 20/21 pages with
 * main/banner/contentinfo/navigation (the scanner
 * moved stub has none; absence is inventory-pinned
 * here, not a finding), 10 known-legacy pinned
 * occurrences (seven compiled-page skip links landing
 * on a div, not main; the research main and two
 * visible navs empty in static markup and populated
 * by script; owner cleanup, zero site/ bytes
 * changed).
 *
 * Mutations run on temp fixture trees / auditPage
 * only; the real site/ is never mutated. Every rule
 * is mutation-tested by name with exact counts, most
 * as the sole violation on the page. Findings must
 * carry path + rule + counts only — values, ids,
 * class names, and accessible names never echoed.
 *
 * Limits: static markup only; no DOM, no CSS cascade,
 * JS-populated landmarks, runtime toggling, class-
 * based hiding, screen-reader or physical-device
 * behaviour (owner item A8) proven. Same-model tests
 * are not independent verification. Rating stays
 * 3.8/5. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const { audit } = require(
  path.join(ROOT, "tools/release-audit.js"));
const lm = require(path.join(ROOT,
  "tools/landmark-nav-audit.js"));

const CLEAN_PAGE = "<!DOCTYPE html><html lang=\"en\">" +
  "<head><title>t</title></head><body>" +
  "<header><nav aria-label=\"Primary\">" +
  "<a href=\"/\">Home</a></nav></header>" +
  "<main id=\"content\"><p>Body</p></main>" +
  "<footer><p>Foot</p></footer>" +
  "</body></html>\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "avx-a138-"));
  const all = { "site/index.html": CLEAN_PAGE, ...files };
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
  try { return lm.auditTree(dir); }
  finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const page = (body) => ({
  "site/index.html": "<!DOCTYPE html><html><head>" +
    "<title>t</title></head><body>" + body +
    "</body></html>\n",
});
const details = (result) =>
  result.findings.map((f) => f.path + " " + f.detail);
function expectRule(result, rule, count = 1) {
  assert.equal(result.ok, false,
    "expected failure for " + rule);
  assert.ok(details(result).some((d) =>
    d.includes("landmark-nav/" + rule + ": " + count +
      " occurrence(s)")),
    rule + ": " + count + " in " +
    JSON.stringify(details(result)));
}
function expectClean(result) {
  assert.deepEqual(result.findings, [],
    "expected clean: " + JSON.stringify(details(result)));
  assert.equal(result.ok, true);
}
/* The mutation is the sole violation on the page, with
 * the exact count: no rule double-counts another. */
function expectOnly(body, rule, count = 1) {
  assert.deepEqual(lm.auditPage(body).violations,
    [{ rule, count }], body);
}
function expectPageClean(body) {
  assert.deepEqual(lm.auditPage(body).violations, [],
    body);
}
/* A complete clean landmark skeleton; mutations add
 * or replace one piece inside it. */
const shell = (inner) =>
  "<header><nav aria-label=\"Primary\">" +
  "<a href=\"/\">Home</a></nav></header>" +
  "<main id=\"content\"><p>Body</p>" + inner + "</main>" +
  "<footer><p>Foot</p></footer>";

test("A138 real tree: landmark surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.lmPages, 21);
  assert.equal(s.lmElements, 3200);
  assert.equal(s.lmLandmarks, 135);
  assert.equal(s.lmBanner, 20);
  assert.equal(s.lmContentinfo, 20);
  assert.equal(s.lmMain, 20);
  assert.equal(s.lmNavigation, 23);
  assert.equal(s.lmComplementary, 1);
  assert.equal(s.lmRegion, 51);
  assert.equal(s.lmSearch, 0);
  assert.equal(s.lmForm, 0);
  assert.equal(s.lmNamedLandmarks, 75);
  assert.equal(s.lmUnnamedLandmarks, 60);
  assert.equal(s.lmHiddenLandmarks, 5);
  assert.equal(s.lmAriaHiddenLandmarks, 0);
  assert.equal(s.lmExplicitLandmarkRoles, 0);
  assert.equal(s.lmHeaders, 28);
  assert.equal(s.lmScopedHeaders, 8);
  assert.equal(s.lmFooters, 21);
  assert.equal(s.lmScopedFooters, 1);
  assert.equal(s.lmNavElements, 24);
  assert.equal(s.lmAsideElements, 1);
  assert.equal(s.lmMainElements, 20);
  assert.equal(s.lmSections, 56);
  assert.equal(s.lmNamedSections, 55);
  assert.equal(s.lmForms, 2);
  assert.equal(s.lmNamedForms, 0);
  assert.equal(s.lmBreadcrumbNavs, 2);
  assert.equal(s.lmPaginationNavs, 0);
  assert.equal(s.lmAriaCurrentPage, 16);
  assert.equal(s.lmSkipLinks, 12);
  assert.equal(s.lmPagesWithMain, 20);
  assert.equal(s.lmPagesWithBanner, 20);
  assert.equal(s.lmPagesWithContentinfo, 20);
  assert.equal(s.lmPagesWithNavigation, 20);
  assert.equal(s.lmForeignElements, 151);
  assert.equal(s.lmCustomElements, 0);
  assert.equal(s.lmKnownLegacy, 10);
  assert.deepEqual(Object.keys(lm.KNOWN_LEGACY).sort(), [
    "site/annexation/index.html",
    "site/disclosure/index.html",
    "site/faq/index.html",
    "site/gallery/index.html",
    "site/log/index.html",
    "site/projects/index.html",
    "site/research/index.html",
    "site/story/index.html",
  ]);
  for (const rel of Object.keys(lm.KNOWN_LEGACY)) {
    assert.deepEqual(lm.KNOWN_LEGACY[rel],
      rel === "site/research/index.html"
        ? { "landmark-empty": 3 }
        : { "skip-target-not-main": 1 }, rel);
    const html = fs.readFileSync(
      path.join(ROOT, rel), "utf8");
    assert.ok(lm.KNOWN_LEGACY_MARKERS[rel].test(html),
      rel + " carries its pin marker");
  }
  assert.equal(lm.RULES.length, 33);
});

test("A138 clean shapes stay clean", () => {
  expectClean(auditFixture({}));
  expectPageClean(shell(""));
  /* Landmark-free shell page: absence alone is not a
   * finding (scanner stub / release fixtures). */
  expectPageClean("<p>Not found.</p>");
  /* Scoped header/footer are generic; unnamed section
   * and form are generic; named section is a region;
   * aside in main, nav in banner and in main, region
   * in region, hidden duplicate nav/main, currents in
   * two different navs, breadcrumb current last. */
  expectPageClean(
    "<header><nav aria-label=\"Primary\">" +
    "<a href=\"/\" aria-current=\"page\">Home</a>" +
    "</nav></header>" +
    "<main id=\"content\"><header><p>Section head</p>" +
    "</header>" +
    "<nav class=\"breadcrumb\" aria-label=\"Breadcrumb\">" +
    "<a href=\"/\">Root</a>" +
    "<span aria-current=\"page\">Here</span></nav>" +
    "<section aria-labelledby=\"s1-title\">" +
    "<h2 id=\"s1-title\">One</h2>" +
    "<section aria-label=\"Inner\"><p>x</p></section>" +
    "</section><section><p>generic</p></section>" +
    "<aside aria-label=\"Notes\"><p>n</p></aside>" +
    "<form><input type=\"search\" aria-label=\"Q\">" +
    "</form>" +
    "<search aria-label=\"Site search\">" +
    "<input type=\"search\" aria-label=\"Q2\"></search>" +
    "<footer><p>Section foot</p></footer></main>" +
    "<footer><p>Foot</p></footer>" +
    "<nav aria-label=\"Primary\" hidden>" +
    "<a href=\"/\">Mobile</a></nav>" +
    "<main hidden><p>Alt</p></main>");
  /* Skip link landing on main; pagination with one
   * current; named form landmark with controls. */
  expectPageClean(
    "<a class=\"skip-link\" href=\"#content\">" +
    "Skip to content</a>" + shell(
      "<nav class=\"pagination\" " +
      "aria-label=\"Pagination\">" +
      "<a href=\"/1\">1</a>" +
      "<a href=\"/2\" aria-current=\"page\">2</a></nav>" +
      "<form aria-label=\"Filters\">" +
      "<input type=\"text\" aria-label=\"F\"></form>"));
  /* Foreign content skipped; script strings are not
   * markup; custom-element roles counted, not judged. */
  expectPageClean(shell(
    "<svg role=\"navigation\"></svg>" +
    "<script>var s = '<main></main>';</script>" +
    "<my-nav role=\"navigation\"></my-nav>"));
});

test("A138 presence and uniqueness rules", () => {
  expectOnly(
    "<header><p>h</p></header><footer><p>f</p></footer>",
    "main-missing");
  expectOnly(shell("") + "<main><p>second</p></main>",
    "main-duplicate");
  expectOnly(shell("") +
    "<main><p>a</p></main><main><p>b</p></main>",
    "main-duplicate", 2);
  expectOnly(
    "<header><p>a</p></header><header><p>b</p></header>" +
    "<main><p>m</p></main>",
    "banner-duplicate");
  expectOnly(
    "<main><p>m</p></main><footer><p>a</p></footer>" +
    "<footer><p>b</p></footer>",
    "contentinfo-duplicate");
  /* Explicit roles count toward uniqueness too. */
  expectOnly(shell("<div role=\"main\"><p>x</p></div>"),
    "main-duplicate");
});

test("A138 nesting and scoping rules", () => {
  expectOnly(
    "<section aria-label=\"Wrap\">" +
    "<div role=\"banner\"><p>b</p></div></section>" +
    "<main><p>m</p></main>",
    "banner-not-top-level");
  expectOnly(
    "<main><p>m</p></main>" +
    "<section aria-label=\"Wrap\">" +
    "<div role=\"contentinfo\"><p>c</p></div>" +
    "</section>",
    "contentinfo-not-top-level");
  expectOnly(
    "<header><p>h</p></header><article>" +
    "<main><p>m</p></main></article>",
    "main-not-top-level");
  expectOnly(shell(
    "<nav aria-label=\"Outer\"><a href=\"/\">a</a>" +
    "<nav aria-label=\"Inner\"><a href=\"/x\">x</a>" +
    "</nav></nav>"),
    "nested-navigation");
  expectOnly(shell(
    "<nav aria-label=\"Outer\"><a href=\"/\">a</a>" +
    "<section aria-label=\"Box\"><p>x</p></section>" +
    "</nav>"),
    "landmark-inside-navigation");
});

test("A138 naming rules", () => {
  expectOnly(shell(
    "<nav><a href=\"/x\">x</a></nav>"),
    "navigation-unnamed");
  /* aria-labelledby that resolves to empty text, and
   * a dangling reference (A126 owns the reference,
   * A138 the unnamed landmark), both unnamed. */
  expectOnly(shell(
    "<nav aria-labelledby=\"empty-title\">" +
    "<a href=\"/x\">x</a></nav>" +
    "<h2 id=\"empty-title\"></h2>"),
    "navigation-unnamed");
  expectOnly(shell(
    "<aside aria-labelledby=\"nope\"><p>x</p></aside>"),
    "complementary-unnamed");
  expectOnly(shell("<aside><p>x</p></aside>"),
    "complementary-unnamed");
  expectOnly(shell(
    "<div role=\"region\"><p>x</p></div>"),
    "region-unnamed");
  expectOnly(shell(
    "<section aria-labelledby=\"nope\"><p>x</p>" +
    "</section>"),
    "region-unnamed");
  expectOnly(shell(
    "<div role=\"form\"><input type=\"text\" " +
    "aria-label=\"F\"></div>"),
    "form-landmark-unnamed");
  expectOnly(shell(
    "<search><input type=\"search\" aria-label=\"A\">" +
    "</search><search>" +
    "<input type=\"search\" aria-label=\"B\"></search>"),
    "search-unnamed-duplicate", 2);
  expectOnly(shell(
    "<nav aria-label=\"Navigation\">" +
    "<a href=\"/x\">x</a></nav>"),
    "landmark-name-is-role-word");
  expectOnly(shell(
    "<section aria-label=\"Primary\"><p>x</p>" +
    "</section>"),
    "landmark-name-duplicate-across-roles");
});

test("A138 aria-hidden, empty, and content rules", () => {
  expectOnly(shell(
    "<div aria-hidden=\"true\">" +
    "<aside aria-label=\"Notes\"><p>x</p></aside>" +
    "</div>"),
    "landmark-aria-hidden");
  expectOnly(shell(
    "<section aria-label=\"Box\"></section>"),
    "landmark-empty");
  expectOnly(shell(
    "<nav aria-label=\"Sections\"><p>text only</p>" +
    "</nav>"),
    "navigation-without-links");
  expectOnly(shell(
    "<search aria-label=\"Site search\"><p>find</p>" +
    "</search>"),
    "search-without-search-control");
  expectOnly(shell(
    "<form aria-label=\"Filters\"><p>none</p></form>"),
    "form-landmark-without-controls");
});

test("A138 breadcrumb rules", () => {
  const crumb = (inner, label) => shell(
    "<nav class=\"breadcrumb\" aria-label=\"" +
    (label || "Breadcrumb") + "\">" + inner + "</nav>");
  expectOnly(crumb(
    "<a href=\"/\">Root</a>" +
    "<span aria-current=\"page\">Here</span>", "Trail"),
    "breadcrumb-misnamed");
  expectOnly(crumb("<a href=\"/\">Root</a>"),
    "breadcrumb-current-missing");
  expectOnly(crumb(
    "<a href=\"/\" aria-current=\"page\">Root</a>" +
    "<span aria-current=\"page\">Here</span>"),
    "breadcrumb-current-multiple");
  expectOnly(crumb(
    "<span aria-current=\"page\">Here</span>" +
    "<a href=\"/x\">Next</a>"),
    "breadcrumb-current-not-last");
});

test("A138 pagination and aria-current rules", () => {
  const pager = (inner, label) => shell(
    "<nav class=\"pagination\" aria-label=\"" +
    (label || "Pagination") + "\">" + inner + "</nav>");
  expectOnly(pager(
    "<a href=\"/1\" aria-current=\"page\">1</a>", "Pages"),
    "pagination-misnamed");
  expectOnly(pager("<a href=\"/1\">1</a>"),
    "pagination-current-missing");
  expectOnly(pager(
    "<a href=\"/1\" aria-current=\"page\">1</a>" +
    "<a href=\"/2\" aria-current=\"page\">2</a>"),
    "pagination-current-multiple");
  expectOnly(
    "<header><nav aria-label=\"Primary\">" +
    "<a href=\"/\" aria-current=\"page\">Home</a>" +
    "<a href=\"/x\" aria-current=\"page\">X</a>" +
    "</nav></header><main><p>m</p></main>",
    "aria-current-duplicate-in-navigation");
  expectOnly(shell(
    "<p><span aria-current=\"page\">Here</span></p>"),
    "aria-current-page-outside-navigation");
});

test("A138 skip target, interactive role, order", () => {
  expectOnly(
    "<a class=\"skip-link\" href=\"#content\">" +
    "Skip to content</a>" +
    "<header><p>h</p></header>" +
    "<div id=\"content\"><p>x</p></div>" +
    "<main><p>m</p></main>",
    "skip-target-not-main");
  /* A missing target is A130's alone, clean here. */
  expectPageClean(
    "<a class=\"skip-link\" href=\"#nope\">" +
    "Skip to content</a>" + shell(""));
  expectOnly(shell(
    "<button type=\"button\" role=\"navigation\" " +
    "aria-label=\"Menu\"><a href=\"/x\">x</a>" +
    "</button>"),
    "landmark-role-on-interactive");
  expectOnly(
    "<main><p>m</p></main><header><p>h</p></header>",
    "landmark-order");
  expectOnly(
    "<footer><p>f</p></footer><main><p>m</p></main>",
    "landmark-order");
});

test("A138 known-legacy pins are exact, marker-scoped", () => {
  const compiledRel = "site/faq/index.html";
  const compiledShape = "<!DOCTYPE html><html><head>" +
    "<title>t</title></head><body>" +
    "<a href=\"#content\" class=\"sr-only " +
    "focus:not-sr-only\">Skip to content</a>" +
    "<header><nav aria-label=\"Primary\">" +
    "<a href=\"/\">Home</a></nav></header>" +
    "<div id=\"content\"><p>x</p></div>" +
    "<main><p>m</p></main></body></html>\n";
  /* Marker + pinned defect: known-legacy, clean. */
  const pinned = auditFixture(
    { [compiledRel]: compiledShape });
  expectClean(pinned);
  assert.equal(pinned.summary.lmKnownLegacy, 1);
  /* Marker + defect fixed: stale pin is a finding. */
  const fixed = auditFixture({ [compiledRel]:
    compiledShape.replace("href=\"#content\"",
      "href=\"#main\"").replace("<main>",
      "<main id=\"main\">") });
  expectRule(fixed, "skip-target-not-main", 0);
  /* Marker + defect grown: finding with the pin. */
  const grown = auditFixture({ [compiledRel]:
    compiledShape.replace("</body>",
      "<nav><a href=\"/x\">x</a></nav></body>") });
  expectRule(grown, "navigation-unnamed", 1);
  /* No marker at a pinned path: judged unpinned. */
  const shellPage = auditFixture({ [compiledRel]:
    page("<a class=\"skip-link\" href=\"#content\">" +
      "Skip to content</a><div id=\"content\">x</div>" +
      "<main><p>m</p></main>")["site/index.html"] });
  expectRule(shellPage, "skip-target-not-main", 1);
  assert.equal(shellPage.summary.lmKnownLegacy, 0);

  const researchRel = "site/research/index.html";
  const researchShape = "<!DOCTYPE html><html><head>" +
    "<title>t</title></head><body>" +
    "<header><a href=\"/\">Brand</a>" +
    "<nav aria-label=\"Primary\"></nav></header>" +
    "<main id=\"content\"></main>" +
    "<nav class=\"avx-tabbar\" aria-label=\"Sections\">" +
    "</nav></body></html>\n";
  const researchPinned = auditFixture(
    { [researchRel]: researchShape });
  expectClean(researchPinned);
  assert.equal(researchPinned.summary.lmKnownLegacy, 3);
  const researchFixed = auditFixture({ [researchRel]:
    researchShape.replace("<main id=\"content\"></main>",
      "<main id=\"content\"><p>m</p></main>") });
  expectRule(researchFixed, "landmark-empty", 2);
  const researchShell = auditFixture({ [researchRel]:
    page("<main></main>")["site/index.html"] });
  expectRule(researchShell, "landmark-empty", 1);
});

test("A138 fixture tree + inventory fail closed", () => {
  expectRule(auditFixture(page(
    "<header><p>h</p></header>")),
    "main-missing", 1);
  const empty = auditFixture({ "site/index.html": null });
  assert.equal(empty.ok, false);
  assert.ok(details(empty).some((d) =>
    d.includes("landmark-nav/inventory")));
});

test("A138 findings never echo values", () => {
  const sentinel = "SENTINEL-a138-value";
  const result = auditFixture(page(
    "<nav class=\"" + sentinel + " breadcrumb\" " +
    "aria-label=\"" + sentinel + "\" id=\"" + sentinel +
    "\"><a href=\"#" + sentinel + "\">" + sentinel +
    "</a></nav><main><p>m</p></main>"));
  assert.equal(result.ok, false);
  assert.ok(!JSON.stringify(result).includes(sentinel),
    "sentinel leaked: " + JSON.stringify(result));
});

test("A138 standalone CLI exit codes", () => {
  const clean = spawnSync(process.execPath,
    [path.join(ROOT, "tools/landmark-nav-audit.js")],
    { encoding: "utf8" });
  assert.equal(clean.status, 0, clean.stdout +
    clean.stderr);
  assert.ok(clean.stdout.includes(
    "landmark-nav-audit: PASS"));
  assert.ok(clean.stdout.includes(
    "known-legacy pinned occurrences: 10"));
  const dir = fixtureTree(page(
    "<header><p>h</p></header>"));
  try {
    const dirty = spawnSync(process.execPath,
      [path.join(ROOT, "tools/landmark-nav-audit.js"),
        "--root", dir],
      { encoding: "utf8" });
    assert.equal(dirty.status, 1, dirty.stdout);
    assert.ok(dirty.stdout.includes(
      "landmark-nav/main-missing: 1"));
    const usage = spawnSync(process.execPath,
      [path.join(ROOT, "tools/landmark-nav-audit.js"),
        "--bogus"],
      { encoding: "utf8" });
    assert.equal(usage.status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
