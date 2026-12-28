"use strict";
/* A144 heading/sectioning semantics audit — pins +
 * mutation tests for the release-gate check in
 * tools/release-audit.js (heading-sectioning, rules
 * in tools/heading-sectioning-audit.js).
 *
 * A87 owns heading-skip, A100 tag balance, A126 aria
 * grammar/references/presentation-conflict, A138
 * landmarks and nav/aside naming, A142 the address
 * content model. A144 owns the heading outline
 * (exactly one h1, first, at page level; empty,
 * aria-hidden, duplicate, generic headings; heading
 * in interactive content; block content in a heading;
 * aria-level mismatch; semantics-removing roles;
 * role=heading coherence) and sectioning coherence
 * (untitled/empty section/article, header/footer
 * nesting and scoped emptiness, hgroup shape,
 * sectioning-name coherence) — split so no defect is
 * double-counted.
 *
 * Real tree (a8dd84b): 21 pages, 3199 elements, 213
 * headings (208 visible, 5 hidden, 0 aria-hidden, 0
 * in sectioning roots), 19 h1, 0 role=heading, 56
 * section, 62 article, 1 aside, 24 nav, 28 header,
 * 21 footer, 0 address/hgroup/search, 20 main, 80
 * named sectioning elements, 151 foreign elements
 * skipped, 0 custom elements. Known-legacy pinned
 * exactly (marker-scoped, 10 occurrences): h1-missing
 * on the research shell and scanner stub,
 * h1-nested-in-sectioning on both domains pages and
 * intelligence, sectioning-label-duplicates-heading
 * on index and both domains pages, article-untitled
 * on gallery, heading-duplicate-text on updates.
 *
 * Mutations run on temp fixture trees / auditPage
 * only; the real site/ is never mutated. Every one of
 * the 26 rules is mutation-tested by name with exact
 * counts, as the sole violation on the page. Findings
 * must carry path + rule + counts only — heading text
 * and attribute values never echoed.
 *
 * Limits: static markup only; no DOM, no CSS cascade,
 * JS-created headings, class-based hiding,
 * screen-reader or physical-device behaviour (owner
 * item A8) proven. Same-model tests are not
 * independent verification. Rating stays 3.8/5. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const { audit } = require(
  path.join(ROOT, "tools/release-audit.js"));
const hs = require(path.join(ROOT,
  "tools/heading-sectioning-audit.js"));

const CLEAN_PAGE = "<!DOCTYPE html><html lang=\"en\">" +
  "<head><title>t</title></head><body>" +
  "<h1>Fixture main heading</h1><p>Plain text.</p>" +
  "</body></html>\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "avx-a144-"));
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
  try { return hs.auditTree(dir); }
  finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const page = (body, title = "t") => ({
  "site/index.html": "<!DOCTYPE html><html lang=\"en\">" +
    "<head><title>" + title + "</title></head><body>" +
    body + "</body></html>\n",
});
const details = (result) =>
  result.findings.map((f) => f.path + " " + f.detail);
function expectRule(result, rule, count = 1) {
  assert.equal(result.ok, false,
    "expected failure for " + rule);
  assert.ok(details(result).some((d) =>
    d.includes("heading-sectioning/" + rule + ": " +
      count + " occurrence(s)")),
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
  assert.deepEqual(hs.auditPage(body).violations,
    [{ rule, count }], body);
}
function expectPageClean(body) {
  assert.deepEqual(hs.auditPage(body).violations, [],
    body);
}
const H1 = "<h1>Fixture title</h1>";

test("A144 real tree: heading surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.hsecPages, 21);
  assert.equal(s.hsecElements, 3199);
  assert.equal(s.hsecHeadings, 213);
  assert.equal(s.hsecHeadingsVisible, 208);
  assert.equal(s.hsecHeadingsHidden, 5);
  assert.equal(s.hsecHeadingsAriaHidden, 0);
  assert.equal(s.hsecHeadingsInRoots, 0);
  assert.equal(s.hsecH1s, 19);
  assert.equal(s.hsecRoleHeadings, 0);
  assert.equal(s.hsecSections, 56);
  assert.equal(s.hsecArticles, 62);
  assert.equal(s.hsecAsides, 1);
  assert.equal(s.hsecNavs, 24);
  assert.equal(s.hsecHeaders, 28);
  assert.equal(s.hsecFooters, 21);
  assert.equal(s.hsecAddresses, 0);
  assert.equal(s.hsecHgroups, 0);
  assert.equal(s.hsecMains, 20);
  assert.equal(s.hsecSearches, 0);
  assert.equal(s.hsecSectioningNamed, 80);
  assert.equal(s.hsecForeignElements, 151);
  assert.equal(s.hsecCustomElements, 0);
  assert.equal(s.hsecKnownLegacy, 10);
  assert.equal(hs.RULES.length, 26);
  const pinnedTotal = Object.values(hs.KNOWN_LEGACY)
    .reduce((sum, pins) => sum +
      Object.values(pins).reduce((a, b) => a + b, 0), 0);
  assert.equal(pinnedTotal, 10);
  assert.deepEqual(Object.keys(hs.KNOWN_LEGACY).sort(), [
    "site/domains/crypto/index.html",
    "site/domains/index.html",
    "site/gallery.html",
    "site/index.html",
    "site/intelligence/index.html",
    "site/research/index.html",
    "site/scanner/index.html",
    "site/updates.html",
  ]);
});

test("A144 h1 outline rules, sole violation each", () => {
  expectOnly("<p>No heading at all.</p>", "h1-missing");
  expectOnly(H1 + "<h1>Second title</h1>",
    "h1-multiple");
  expectOnly(H1 + "<h1>Second</h1><h1>Third</h1>",
    "h1-multiple", 2);
  expectOnly("<h2>Sub first</h2>" + H1,
    "h1-not-first-heading");
  expectOnly("<section><h1>Scoped title</h1>" +
    "<p>Body.</p></section>",
    "h1-nested-in-sectioning");
  expectOnly("<article><h1>Card title</h1>" +
    "<p>Body.</p></article>",
    "h1-nested-in-sectioning");
  /* A top-level header/main h1 is the legitimate
   * shape; a hidden second h1 is drawer inventory. */
  expectPageClean("<header>" + H1 + "</header>" +
    "<main><h2>Alpha</h2></main>");
  expectPageClean(H1 +
    "<div hidden><h1>Drawer title</h1></div>");
  /* A blockquote h1 is scoped to the root and does
   * not satisfy the page outline. */
  assert.deepEqual(
    hs.auditPage(
      "<blockquote><h1>Quoted</h1></blockquote>")
      .violations,
    [{ rule: "h1-missing", count: 1 },
      { rule: "h1-nested-in-sectioning", count: 1 }]);
});

test("A144 heading content rules, sole violation each", () => {
  expectOnly(H1 + "<h2></h2>", "heading-empty");
  expectOnly(H1 + "<h2>   </h2>", "heading-empty");
  expectOnly(H1 +
    "<div aria-hidden=\"true\"><h2>Ghost</h2></div>",
    "heading-aria-hidden");
  expectOnly(H1 + "<h2>Alpha</h2><h3> alpha </h3>",
    "heading-duplicate-text");
  expectOnly(H1 + "<h2>Alpha</h2><h2>Alpha</h2>" +
    "<h2>Alpha</h2>", "heading-duplicate-text", 2);
  expectOnly(H1 + "<h2>Heading</h2>",
    "heading-generic-text");
  expectOnly(H1 + "<a href=\"x.html\">" +
    "<h2>Linked heading</h2></a>",
    "heading-inside-interactive");
  expectOnly(H1 + "<button type=\"button\">" +
    "<h2>Button heading</h2></button>",
    "heading-inside-interactive");
  expectOnly(H1 + "<h2><span>Alpha</span>" +
    "<div>Block</div></h2>",
    "heading-block-descendant");
  expectOnly(H1 + "<h2 aria-level=\"3\">Alpha</h2>",
    "heading-aria-level-mismatch");
  expectOnly(H1 + "<h2 aria-level=\"7\">Alpha</h2>",
    "heading-aria-level-mismatch");
  expectOnly(H1 + "<h2 role=\"presentation\">Alpha</h2>",
    "heading-role-removed");
  expectOnly(H1 + "<h2 role=\"generic\">Alpha</h2>",
    "heading-role-removed");
  /* Clean shapes: link inside heading, heading inside
   * summary, img-alt and aria-label naming, matching
   * aria-level, hidden empty heading exempt, a
   * sectioning-root heading outside the outline (its
   * duplicate text is not the page's). */
  expectPageClean(H1 +
    "<h2><a href=\"x.html\">Linked</a></h2>");
  expectPageClean(H1 + "<details><summary>" +
    "<h2>Summary heading</h2></summary>" +
    "<p>Body.</p></details>");
  expectPageClean(H1 +
    "<h2><img src=\"a.jpg\" alt=\"Alpha\"></h2>");
  expectPageClean(H1 +
    "<h2 aria-label=\"Alpha\"></h2>");
  expectPageClean(H1 +
    "<h2 aria-level=\"2\">Alpha</h2>");
  /* aria-level grammar itself is A126's, not A144's. */
  expectPageClean(H1 +
    "<h2 aria-level=\"0\">Alpha</h2>");
  expectPageClean(H1 +
    "<h2 aria-level=\"x\">Alpha</h2>");
  expectPageClean(H1 + "<div hidden><h2></h2></div>");
  expectPageClean(H1 + "<h2>Alpha</h2>" +
    "<blockquote><h2>Alpha</h2></blockquote>");
  expectPageClean(H1 +
    "<script>var s = \"<h1>Fake</h1>\";</script>" +
    "<!-- <h2></h2> -->");
});

test("A144 role=heading rules, sole violation each", () => {
  expectOnly(H1 + "<div role=\"heading\" " +
    "aria-level=\"2\"></div>", "role-heading-empty");
  expectOnly(H1 + "<div role=\"heading\">Alpha</div>",
    "role-heading-level-missing");
  expectOnly(H1 + "<div role=\"heading\" " +
    "aria-level=\"7\">Alpha</div>",
    "role-heading-level-out-of-range");
  expectOnly(H1 + "<div aria-hidden=\"true\">" +
    "<div role=\"heading\" aria-level=\"2\">Ghost" +
    "</div></div>", "heading-aria-hidden");
  expectPageClean(H1 + "<div role=\"heading\" " +
    "aria-level=\"2\">Alpha</div>");
  expectPageClean(H1 + "<div hidden " +
    "role=\"heading\"></div>");
});

test("A144 sectioning rules, sole violation each", () => {
  expectOnly(H1 + "<section><p>Body.</p></section>",
    "section-untitled");
  expectOnly(H1 + "<article><p>Body.</p></article>",
    "article-untitled");
  /* A nested article's heading does not title the
   * parent section. */
  expectOnly(H1 + "<section><article>" +
    "<h2>Card</h2><p>Body.</p></article></section>",
    "section-untitled");
  expectOnly(H1 + "<section></section>",
    "sectioning-empty");
  expectOnly(H1 + "<article>  </article>",
    "sectioning-empty");
  expectOnly(H1 + "<header><footer><p>Foot.</p>" +
    "</footer></header>", "header-footer-nested");
  expectOnly(H1 + "<article><h2>Card</h2>" +
    "<header></header></article>",
    "header-footer-empty");
  expectOnly(H1 + "<hgroup><p>Subtitle.</p></hgroup>",
    "hgroup-without-heading");
  expectOnly(H1 + "<hgroup><h2>Alpha</h2>" +
    "<h3>Beta</h3></hgroup>",
    "hgroup-multiple-headings");
  expectOnly(H1 + "<hgroup><h2>Alpha</h2>" +
    "<div>Block</div></hgroup>",
    "hgroup-invalid-child");
  expectOnly(H1 + "<section aria-labelledby=\"lbl\">" +
    "<span id=\"lbl\">Name</span><h2>Alpha</h2>" +
    "<p>Body.</p></section>",
    "sectioning-label-not-heading");
  expectOnly(H1 + "<section aria-label=\"Alpha\">" +
    "<h2>Alpha</h2><p>Body.</p></section>",
    "sectioning-label-duplicates-heading");
  expectOnly(H1 + "<section role=\"generic\">" +
    "<h2>Alpha</h2><p>Body.</p></section>",
    "sectioning-role-removed");
  expectOnly(H1 + "<nav role=\"none\">" +
    "<a href=\"x.html\">X</a></nav>",
    "sectioning-role-removed");
  /* Clean shapes: titled by heading, by aria-label,
   * by aria-labelledby pointing at the heading;
   * hgroup heading + p; scoped header with text. */
  expectPageClean(H1 + "<section><h2>Alpha</h2>" +
    "<p>Body.</p></section>");
  expectPageClean(H1 +
    "<section aria-label=\"Alpha region\">" +
    "<p>Body.</p></section>");
  expectPageClean(H1 +
    "<section aria-labelledby=\"alpha-title\">" +
    "<h2 id=\"alpha-title\">Alpha</h2>" +
    "<p>Body.</p></section>");
  expectPageClean(H1 + "<article aria-label=\"Card\">" +
    "<p>Body.</p></article>");
  expectPageClean(H1 + "<hgroup><h2>Alpha</h2>" +
    "<p>Subtitle.</p></hgroup>");
  expectPageClean(H1 + "<article><header>" +
    "<h2>Card</h2></header><p>Body.</p></article>");
  /* Owned elsewhere, clean here: aside/nav naming and
   * top-level empty banner are A138's; a heading in
   * address is A142's; dangling labelledby is A126's
   * (and suppresses label-not-heading). */
  expectPageClean(H1 + "<aside><p>Side.</p></aside>");
  expectPageClean(H1 + "<nav><a href=\"x.html\">X" +
    "</a></nav>");
  expectPageClean("<header></header>" + H1);
  expectPageClean(H1 + "<address><h2>Contact</h2>" +
    "</address>");
  expectPageClean(H1 +
    "<section aria-labelledby=\"missing\">" +
    "<h2>Alpha</h2><p>Body.</p></section>");
  /* Hidden sectioning content is inventory, not a
   * finding (closed-drawer pattern). */
  expectPageClean(H1 +
    "<section hidden><p>Drawer.</p></section>");
  /* Custom elements are counted, not judged; their
   * light-DOM descendants still are. */
  expectPageClean(H1 + "<my-widget><p>Widget.</p>" +
    "</my-widget>");
  expectOnly(H1 + "<my-widget><h2></h2></my-widget>",
    "heading-empty");
});

test("A144 known-legacy pins exact and marker-scoped", () => {
  const dup = H1 + "<h2>Alpha</h2><h2>Alpha</h2>";
  /* Marker present + pinned defect: absorbed. */
  expectClean(auditFixture({
    "site/index.html": null,
    "site/updates.html": page(dup,
      "Updates — Oddity Console")["site/index.html"],
  }));
  /* Same defect, no marker: judged unpinned. */
  expectRule(auditFixture({
    "site/index.html": null,
    "site/updates.html": page(dup)["site/index.html"],
  }), "heading-duplicate-text", 1);
  /* Marker present, defect gone: stale pin fails. */
  const stale = auditFixture({
    "site/index.html": null,
    "site/updates.html": page(H1,
      "Updates — Oddity Console")["site/index.html"],
  });
  assert.equal(stale.ok, false);
  assert.ok(details(stale).some((d) =>
    d.includes("heading-sectioning/" +
      "heading-duplicate-text: 0 occurrence(s)") &&
    d.includes("known-legacy pin is 1")),
    JSON.stringify(details(stale)));
  /* Heading-less shells: pinned with marker, finding
   * without, stale when an h1 appears under marker. */
  expectClean(auditFixture({
    "site/index.html": null,
    "site/scanner/index.html": page("<p>Moved.</p>",
      "Oddity Scanner moved")["site/index.html"],
  }));
  expectRule(auditFixture({
    "site/index.html": null,
    "site/scanner/index.html":
      page("<p>Moved.</p>")["site/index.html"],
  }), "h1-missing", 1);
  const shellStale = auditFixture({
    "site/index.html": null,
    "site/research/index.html": page(H1,
      "ApexVoidX™ research workspace · " +
      "milestone 032 onward")["site/index.html"],
  });
  assert.equal(shellStale.ok, false);
  assert.ok(details(shellStale).some((d) =>
    d.includes("heading-sectioning/h1-missing: 0") &&
    d.includes("known-legacy pin is 1")),
    JSON.stringify(details(shellStale)));
});

test("A144 fixture tree + inventory fail closed", () => {
  expectRule(auditFixture(page("<p>No h1.</p>")),
    "h1-missing", 1);
  const empty = auditFixture({ "site/index.html": null });
  assert.equal(empty.ok, false);
  assert.ok(details(empty).some((d) =>
    d.includes("heading-sectioning/inventory")));
  expectClean(auditFixture({}));
});

test("A144 findings never echo heading text or values", () => {
  const sentinel = "SENTINEL-a144-value";
  const result = auditFixture(page(
    "<h1>" + sentinel + "</h1>" +
    "<h2>" + sentinel + "</h2>" +
    "<section aria-label=\"" + sentinel + "\">" +
    "<h2>" + sentinel + "</h2><p>Body.</p></section>"));
  assert.equal(result.ok, false);
  assert.ok(!JSON.stringify(result).includes(sentinel),
    "sentinel leaked: " + JSON.stringify(result));
});

test("A144 standalone CLI exit codes", () => {
  const clean = spawnSync(process.execPath,
    [path.join(ROOT,
      "tools/heading-sectioning-audit.js")],
    { encoding: "utf8" });
  assert.equal(clean.status, 0, clean.stdout +
    clean.stderr);
  assert.ok(clean.stdout.includes(
    "heading-sectioning-audit: PASS"));
  assert.ok(clean.stdout.includes(
    "known-legacy pinned occurrences: 10"));
  const dir = fixtureTree(page("<p>No h1.</p>"));
  try {
    const dirty = spawnSync(process.execPath,
      [path.join(ROOT,
        "tools/heading-sectioning-audit.js"),
        "--root", dir],
      { encoding: "utf8" });
    assert.equal(dirty.status, 1, dirty.stdout);
    assert.ok(dirty.stdout.includes(
      "heading-sectioning/h1-missing: 1"));
    const usage = spawnSync(process.execPath,
      [path.join(ROOT,
        "tools/heading-sectioning-audit.js"),
        "--bogus"],
      { encoding: "utf8" });
    assert.equal(usage.status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
