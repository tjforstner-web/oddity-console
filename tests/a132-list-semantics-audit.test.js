"use strict";
/* A132 list semantics audit — pins + mutation tests
 * for the release-gate check in tools/release-audit.js
 * (list-semantics, rules in
 * tools/list-semantics-audit.js).
 *
 * A87 owns control naming and page-wide duplicate ids,
 * A100 tag balance, A124 whether list attributes
 * apply, A126 aria grammars and explicit role="list"
 * required children. A132 owns the native list content
 * model: li/dt/dd parents, ul/ol/menu/dl children,
 * nested lists inside li, dl div groups and dt-before-
 * dd order/completeness, empty lists and items, dt
 * content, stray list text, ol start/type/reversed and
 * li value grammars, list-family role coherence, and
 * aria-posinset/setsize/level coherence with the
 * native list.
 *
 * Real tree (31cb216): 21 pages, 23 lists (16 ul, 2
 * ol, 0 menu, 5 dl), 78 items, 35 terms, 35
 * definitions, 35 dl groups, 1 known-legacy pinned
 * occurrence (the research search-results ul is empty
 * in static markup and populated by script at runtime;
 * owner cleanup, zero site/ bytes changed). The
 * compiled legacy lists are clean.
 *
 * Mutations run on temp fixture trees / auditPage
 * only; the real site/ is never mutated. Every rule
 * is mutation-tested by name with exact counts, most
 * as the sole violation on the page. Findings must
 * carry path + rule + counts only — values, ids and
 * item text never echoed.
 *
 * Limits: static markup only; no DOM, JS-created
 * lists, screen-reader announcement, or runtime/
 * physical-device behaviour (owner item A8) proven.
 * Same-model tests are not independent verification.
 * Rating stays 3.8/5. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const { audit } = require(
  path.join(ROOT, "tools/release-audit.js"));
const ls = require(path.join(ROOT,
  "tools/list-semantics-audit.js"));

const CLEAN_LISTS =
  "<ul><li>a<ul><li>nested</li></ul></li><li>b</li></ul>" +
  "<ol start=\"3\" reversed=\"reversed\" type=\"A\">" +
  "<li value=\"3\">c</li><li>d</li></ol>" +
  "<menu><li>e</li></menu>" +
  "<dl><div><dt>t</dt><dd>d</dd></div>" +
  "<dt>t2</dt><dd>d2</dd></dl>";
const CLEAN_PAGE = "<!DOCTYPE html><html lang=\"en\">" +
  "<head><title>t</title></head><body>" + CLEAN_LISTS +
  "</body></html>\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "avx-a132-"));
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
  try { return ls.auditTree(dir); }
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
    d.includes("list-semantics/" + rule + ": " + count +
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
  assert.deepEqual(ls.auditPage(body).violations,
    [{ rule, count }], body);
}
function expectPageClean(body) {
  assert.deepEqual(ls.auditPage(body).violations, [],
    body);
}

test("A132 real tree: list surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.lsPages, 21);
  assert.equal(s.lsElements, 3199);
  assert.equal(s.lsLists, 23);
  assert.equal(s.lsUnorderedLists, 16);
  assert.equal(s.lsOrderedLists, 2);
  assert.equal(s.lsMenus, 0);
  assert.equal(s.lsDescriptionLists, 5);
  assert.equal(s.lsItems, 78);
  assert.equal(s.lsTerms, 35);
  assert.equal(s.lsDefinitions, 35);
  assert.equal(s.lsGroups, 35);
  assert.equal(s.lsNestedLists, 0);
  assert.equal(s.lsStartAttributes, 0);
  assert.equal(s.lsReversedAttributes, 0);
  assert.equal(s.lsTypeAttributes, 0);
  assert.equal(s.lsValueAttributes, 0);
  assert.equal(s.lsRoleList, 0);
  assert.equal(s.lsRoleListitem, 0);
  assert.equal(s.lsSetsizeAttributes, 0);
  assert.equal(s.lsPosinsetAttributes, 0);
  assert.equal(s.lsLevelAttributes, 0);
  assert.equal(s.lsForeignElements, 151);
  assert.equal(s.lsCustomElements, 0);
  assert.equal(s.lsKnownLegacy, 1);
  assert.deepEqual(result.findings.filter(
    (f) => f.check === "list-semantics"), []);
  const standalone = ls.auditTree(ROOT);
  assert.equal(standalone.ok, true);
  assert.deepEqual(standalone.findings, []);
  assert.deepEqual(Object.keys(ls.KNOWN_LEGACY),
    ["site/research/index.html"]);
  /* The pinned page exists in the real tree and its
   * raw violations are exactly the pin. */
  for (const [rel, pins] of
      Object.entries(ls.KNOWN_LEGACY)) {
    const html = fs.readFileSync(path.join(ROOT, rel),
      "utf8");
    const { violations } = ls.auditPage(html);
    assert.deepEqual(violations,
      Object.entries(pins).map(([rule, count]) =>
        ({ rule, count })), rel);
    assert.ok(ls.KNOWN_LEGACY_MARKERS[rel].test(html),
      rel + " marker");
  }
  /* The compiled legacy lists are clean unpinned:
   * the log page's ol and the disclosure page's dl. */
  for (const rel of ["site/log/index.html",
      "site/disclosure/index.html", "site/index.html",
      "site/disclosure.html"]) {
    const html = fs.readFileSync(path.join(ROOT, rel),
      "utf8");
    assert.deepEqual(ls.auditPage(html).violations, [],
      rel);
  }
});

test("A132 rule table shape", () => {
  assert.equal(ls.RULES.length, 22);
  assert.equal(new Set(ls.RULES).size, 22);
  assert.deepEqual([...ls.OL_TYPE_VALUES].sort(),
    ["1", "A", "I", "a", "i"]);
});

test("A132 clean lists stay clean", () => {
  expectPageClean(CLEAN_LISTS);
  /* Script/template children are in the content
   * model; a template fragment li has no parent
   * context. */
  expectPageClean(
    "<ul><li>a</li><script>var x = 1;</script>" +
    "<template><li>t</li></template></ul>");
  expectPageClean("<template><li>t</li><dt>term</dt>" +
    "</template>");
  /* Multiple terms and definitions per group, bare
   * and div-wrapped, mixed. */
  expectPageClean(
    "<dl><dt>a</dt><dt>b</dt><dd>1</dd><dd>2</dd>" +
    "<div><dt>c</dt><dt>d</dt><dd>3</dd></div></dl>");
  /* A list inside dd and inside li is nested, not
   * stray; heading content inside dd is flow. */
  expectPageClean(
    "<dl><dt>t</dt><dd><h3>h</h3>" +
    "<ul><li>a</li></ul></dd></dl>");
  /* Explicit role list/listitem with complete,
   * coherent aria position and level values,
   * including a partial rendered set. */
  expectPageClean(
    "<div role=\"list\">" +
    "<div role=\"listitem\" aria-posinset=\"3\" " +
    "aria-setsize=\"10\" aria-level=\"1\">a</div>" +
    "<div role=\"listitem\" aria-posinset=\"4\" " +
    "aria-setsize=\"10\" aria-level=\"1\">b</div></div>");
  expectPageClean(
    "<ul><li aria-posinset=\"1\" aria-setsize=\"-1\" " +
    "aria-level=\"1\">a<ul>" +
    "<li aria-level=\"2\">n</li></ul></li>" +
    "<li aria-posinset=\"2\" aria-setsize=\"-1\">b</li>" +
    "</ul>");
  /* Redundant native roles are A126's finding, not
   * incoherence here. */
  expectPageClean(
    "<ul role=\"list\"><li role=\"listitem\">a</li>" +
    "</ul>");
  /* Empty-looking items named by image alt or
   * aria-label, and an li holding only a nested
   * list, are not empty. */
  expectPageClean(
    "<ul><li><img src=\"a.png\" alt=\"A\"></li>" +
    "<li aria-label=\"B\"></li>" +
    "<li><ul><li>n</li></ul></li></ul>");
  /* Duplicate ordinals from li value are legal. */
  expectPageClean(
    "<ol><li value=\"1\">a</li><li value=\"1\">b</li>" +
    "</ol>");
});

test("A132 parent and content-model mutations", () => {
  expectOnly("<div><li>x</li></div>", "li-parent-invalid");
  expectOnly("<div><li>x</li><li>y</li></div>",
    "li-parent-invalid", 2);
  /* An li in dl is the parent defect, not also a
   * dl-child defect. */
  expectOnly(
    "<dl><li>x</li><dt>t</dt><dd>d</dd></dl>",
    "li-parent-invalid");
  expectOnly("<ul><li>a</li><div>x</div></ul>",
    "list-child-invalid");
  expectOnly("<ol><li>a</li><span>x</span></ol>",
    "list-child-invalid");
  expectOnly("<menu><li>a</li><p>x</p></menu>",
    "list-child-invalid");
  expectOnly("<ul><li>a</li><noscript>x</noscript></ul>",
    "list-child-invalid");
  /* A custom element in list position is outside the
   * content model whatever it is. */
  expectOnly("<ul><li>a</li><my-el></my-el></ul>",
    "list-child-invalid");
  expectOnly("<ul><ul><li>n</li></ul><li>a</li></ul>",
    "nested-list-invalid");
  expectOnly(
    "<ol><li>a</li><dl><dt>t</dt><dd>d</dd></dl></ol>",
    "nested-list-invalid");
  expectOnly("<menu><ol><li>n</li></ol><li>a</li></menu>",
    "nested-list-invalid");
  /* A list directly inside dl is a dl-child defect. */
  expectOnly(
    "<dl><ul><li>a</li></ul><dt>t</dt><dd>d</dd></dl>",
    "dl-child-invalid");
  expectOnly(
    "<dl><span>x</span><dt>t</dt><dd>d</dd></dl>",
    "dl-child-invalid");
  expectOnly("<div><dt>t</dt></div>",
    "term-definition-parent-invalid");
  expectOnly("<div><dd>d</dd></div>",
    "term-definition-parent-invalid");
  /* A dt inside ul is the parent defect, not also a
   * list-child defect. */
  expectOnly("<ul><li>a</li><dt>t</dt></ul>",
    "term-definition-parent-invalid");
  /* A group with only a stray child counts for the
   * child and for carrying no term or definition. */
  expectOnly(
    "<dl><div><span>x</span></div>" +
    "<dt>t</dt><dd>d</dd></dl>",
    "dl-group-invalid", 2);
  expectOnly(
    "<dl><div><dt>t</dt><dd>d</dd></div>" +
    "<div></div></dl>", "dl-group-invalid");
  expectOnly(
    "<dl><div><span>x</span><dt>t</dt><dd>d</dd>" +
    "</div></dl>", "dl-group-invalid");
});

test("A132 dl order and completeness mutations", () => {
  expectOnly(
    "<dl><dd>d</dd><dt>t</dt><dd>d2</dd></dl>",
    "dl-order-invalid");
  expectOnly(
    "<dl><dd>d</dd><dd>d2</dd><dt>t</dt><dd>d3</dd>" +
    "</dl>", "dl-order-invalid", 2);
  expectOnly(
    "<dl><div><dd>d</dd><dt>t</dt><dd>d2</dd></div>" +
    "</dl>", "dl-order-invalid");
  expectOnly("<dl><dt>t</dt></dl>",
    "dl-group-incomplete");
  /* A trailing dt run counts once, however many
   * terms it carries. */
  expectOnly(
    "<dl><dt>t</dt><dd>d</dd><dt>t2</dt><dt>t3</dt>" +
    "</dl>", "dl-group-incomplete");
  expectOnly("<dl><div><dt>t</dt></div></dl>",
    "dl-group-incomplete");
});

test("A132 empty list and item mutations", () => {
  expectOnly("<ul></ul>", "list-empty");
  expectOnly("<ol><script>var x = 1;</script></ol>",
    "list-empty");
  expectOnly("<menu></menu>", "list-empty");
  expectOnly("<dl></dl>", "list-empty");
  expectOnly("<ul></ul><ul></ul>", "list-empty", 2);
  /* An empty nested list is empty even though its
   * parent item is not. */
  expectOnly("<ul><li>a<ul></ul></li></ul>",
    "list-empty");
  expectOnly("<ul><li></li><li>a</li></ul>",
    "list-item-empty");
  expectOnly("<ul><li> </li><li>a</li></ul>",
    "list-item-empty");
  expectOnly(
    "<dl><dt></dt><dd>d</dd></dl>",
    "term-definition-empty");
  expectOnly(
    "<dl><dt>t</dt><dd> </dd></dl>",
    "term-definition-empty");
});

test("A132 dt content and stray text mutations", () => {
  expectOnly(
    "<dl><dt><h3>t</h3></dt><dd>d</dd></dl>",
    "dt-content-invalid");
  expectOnly(
    "<dl><dt><header>t</header></dt><dd>d</dd></dl>",
    "dt-content-invalid");
  expectOnly(
    "<dl><dt>t</dt><dd><dl><dt><h3>x</h3></dt>" +
    "<dd>y</dd></dl></dd></dl>", "dt-content-invalid");
  expectOnly("<ul>hello<li>a</li></ul>",
    "list-text-invalid");
  expectOnly(
    "<dl>hello<dt>t</dt><dd>d</dd></dl>",
    "list-text-invalid");
  expectOnly(
    "<dl><div>hello<dt>t</dt><dd>d</dd></div></dl>",
    "list-text-invalid");
  /* Whitespace between items is not stray text. */
  expectPageClean("<ul>\n  <li>a</li>\n  <li>b</li>\n" +
    "</ul>");
});

test("A132 ol and li attribute value mutations", () => {
  for (const start of ["", "+3", "3.5", "three", "3x"])
    expectOnly("<ol start=\"" + start + "\">" +
      "<li>a</li></ol>", "ol-start-invalid");
  for (const start of ["0", "-2", " 4 ", "007"])
    expectPageClean("<ol start=\"" + start + "\">" +
      "<li>a</li></ol>");
  for (const type of ["disc", "", "a ", "A1"])
    expectOnly("<ol type=\"" + type + "\">" +
      "<li>a</li></ol>", "ol-type-invalid");
  for (const type of ["1", "a", "A", "i", "I"])
    expectPageClean("<ol type=\"" + type + "\">" +
      "<li>a</li></ol>");
  for (const reversed of ["false", "yes", "1"])
    expectOnly("<ol reversed=\"" + reversed + "\">" +
      "<li>a</li></ol>", "ol-reversed-invalid");
  expectPageClean("<ol reversed><li>a</li></ol>");
  expectPageClean(
    "<ol reversed=\"REVERSED\"><li>a</li></ol>");
  for (const value of ["", "+3", "1.5", "first"])
    expectOnly("<ol><li value=\"" + value + "\">a</li>" +
      "</ol>", "li-value-invalid");
  expectPageClean("<ol><li value=\"-1\">a</li></ol>");
  expectOnly("<ul><li value=\"3\">a</li></ul>",
    "li-value-outside-ol");
  expectOnly("<menu><li value=\"3\">a</li></menu>",
    "li-value-outside-ol");
  /* An orphan li with value carries both defects. */
  assert.deepEqual(
    ls.auditPage("<div><li value=\"3\">x</li></div>")
      .violations,
    [{ rule: "li-parent-invalid", count: 1 },
     { rule: "li-value-outside-ol", count: 1 }]);
});

test("A132 list role coherence mutations", () => {
  expectOnly("<ul><li role=\"list\">a</li></ul>",
    "list-role-incoherent");
  expectOnly("<ul role=\"listitem\"><li>a</li></ul>",
    "list-role-incoherent");
  expectOnly(
    "<dl><dt role=\"listitem\">t</dt><dd>d</dd></dl>",
    "list-role-incoherent");
  expectOnly(
    "<dl><dt>t</dt><dd role=\"term\">d</dd></dl>",
    "list-role-incoherent");
  expectOnly(
    "<dl><dt role=\"definition\">t</dt><dd>d</dd></dl>",
    "list-role-incoherent");
  expectOnly("<div role=\"listitem\">a</div>",
    "list-role-incoherent");
  expectOnly("<div role=\"term\">a</div>",
    "list-role-incoherent");
  /* A listitem inside an explicit list is owned;
   * a div listitem inside a native ul is the
   * content-model defect, not a role defect. */
  expectPageClean(
    "<div role=\"list\"><span role=\"listitem\">a" +
    "</span></div>");
  expectOnly(
    "<ul><div role=\"listitem\">a</div><li>b</li></ul>",
    "list-child-invalid");
  /* Fallback role list: first recognized token wins. */
  expectPageClean(
    "<div role=\"bogus list\">" +
    "<div role=\"listitem\">a</div></div>");
});

test("A132 aria position and level mutations", () => {
  const item = (pos, set, text) =>
    "<li aria-posinset=\"" + pos + "\" aria-setsize=\"" +
    set + "\">" + text + "</li>";
  /* posinset above setsize. */
  expectOnly("<ul>" + item(1, 2, "a") + item(3, 2, "b") +
    "</ul>", "aria-list-position-mismatch");
  /* Repeated and decreasing posinset. */
  expectOnly("<ul>" + item(1, 2, "a") + item(1, 2, "b") +
    "</ul>", "aria-list-position-mismatch");
  expectOnly("<ul>" + item(2, 2, "a") + item(1, 2, "b") +
    "</ul>", "aria-list-position-mismatch");
  /* Set sizes disagreeing within one list. */
  expectOnly("<ul>" + item(1, 3, "a") + item(2, 4, "b") +
    "</ul>", "aria-list-position-mismatch");
  /* A setsize below the rendered item count also
   * puts the last posinset above it: two counts. */
  expectOnly("<ul>" + item(1, 2, "a") + item(2, 2, "b") +
    item(3, 2, "c") + "</ul>",
    "aria-list-position-mismatch", 2);
  /* Partial coverage of a list. */
  expectOnly("<ul>" + item(1, 2, "a") + "<li>b</li></ul>",
    "aria-list-position-incomplete");
  expectOnly("<ul>" + item(1, 2, "a") +
    "<li aria-posinset=\"2\">b</li></ul>",
    "aria-list-position-incomplete");
  /* Grammar failures are A126's finding, skipped
   * here, as in A128's aria grid coherence. */
  expectPageClean("<ul>" + item("many", 2, "a") +
    item(2, 2, "b") + "</ul>");
  expectPageClean("<ul>" + item(0, 2, "a") +
    item(2, 2, "b") + "</ul>");
  /* Level against nesting depth. */
  expectOnly("<ul><li aria-level=\"2\">a</li></ul>",
    "aria-list-level-mismatch");
  expectOnly(
    "<ul><li>a<ul><li aria-level=\"1\">n</li></ul>" +
    "</li></ul>", "aria-list-level-mismatch");
  expectOnly(
    "<div role=\"list\">" +
    "<div role=\"listitem\" aria-level=\"2\">a</div>" +
    "</div>", "aria-list-level-mismatch");
  expectPageClean("<ul><li aria-level=\"many\">a</li>" +
    "</ul>");
});

test("A132 known-legacy pins are exact and scoped",
  () => {
    const pinnedPage = "<!DOCTYPE html><html><head>" +
      "<title>t</title></head><body>" +
      "<ul class=\"mt-3\" id=\"search-results\"></ul>" +
      "</body></html>\n";
    const atPin = auditFixture({
      "site/research/index.html": pinnedPage });
    expectClean(atPin);
    assert.equal(atPin.summary.lsKnownLegacy, 1);
    /* The same defect at an unpinned path fails. */
    expectRule(auditFixture(page(
      "<ul id=\"search-results\"></ul>")),
      "list-empty", 1);
    /* A markerless page at the pinned path is judged
     * unpinned: the defect cannot hide there. */
    expectRule(auditFixture({
      "site/research/index.html":
        pinnedPage.replace(" id=\"search-results\"", ""),
    }), "list-empty", 1);
    /* Growth under the marker is a finding. */
    expectRule(auditFixture({
      "site/research/index.html": pinnedPage.replace(
        "</body>", "<ul></ul></body>"),
    }), "list-empty", 2);
    /* Filling the list under the marker makes the pin
     * stale, which is also a finding. */
    expectRule(auditFixture({
      "site/research/index.html": pinnedPage.replace(
        "></ul>", "><li>a</li></ul>"),
    }), "list-empty", 0);
    /* applyKnownLegacy / formatDetail contract. */
    const applied = ls.applyKnownLegacy(
      "site/index.html",
      [{ rule: "list-empty", count: 1 }]);
    assert.deepEqual(applied.findings,
      [{ rule: "list-empty", count: 1 }]);
    assert.equal(applied.knownLegacy, 0);
    assert.equal(ls.formatDetail(
      { rule: "list-empty", count: 2 }),
      "list-semantics/list-empty: 2 occurrence(s)");
  });

test("A132 tokenizer contract: case, implied closes, " +
  "foreign and raw text", () => {
    expectPageClean(
      "<UL><LI>a</LI><LI>b</LI></UL>" +
      "<DL><DT>t</DT><DD>d</DD></DL>");
    /* Optional end tags: an li start closes an li, a
     * dt/dd start closes a dt/dd. */
    expectPageClean("<ul><li>one<li>two</ul>" +
      "<dl><dt>term<dd>def<dt>term2<dd>def2</dl>");
    /* address/div/p are transparent to the implied
     * close, as in the HTML parser: the second li
     * closes the first item and its div. */
    expectPageClean("<ul><li>a<div>b<li>c</ul>");
    /* A nested list stops the implied close: its
     * items do not close the outer item. */
    expectPageClean(
      "<ul><li>a<ul><li>n1<li>n2</ul><li>b</ul>");
    /* First attribute wins, as in browsers. */
    expectOnly("<ol start=\"bogus\" start=\"2\">" +
      "<li>a</li></ol>", "ol-start-invalid");
    expectPageClean("<ol start=\"2\" start=\"bogus\">" +
      "<li>a</li></ol>");
    /* Script strings and textarea content are not
     * markup; SVG foreign content is skipped. */
    expectPageClean(CLEAN_LISTS +
      "<script>var s = '<ul><li>x</li></ul>';</script>" +
      "<textarea aria-label=\"t\"><ul><div>x</div>" +
      "</ul></textarea>" +
      "<svg><ul><div>x</div></ul></svg>");
    /* Counts on a small page are exact. */
    const small = ls.auditPage(
      "<html lang=\"en\"><body>" + CLEAN_LISTS +
      "<my-el></my-el><svg><path d=\"M0\"/></svg>" +
      "</body></html>");
    assert.deepEqual(small.violations, []);
    assert.equal(small.counts.lists, 5);
    assert.equal(small.counts.unorderedLists, 2);
    assert.equal(small.counts.orderedLists, 1);
    assert.equal(small.counts.menus, 1);
    assert.equal(small.counts.descriptionLists, 1);
    assert.equal(small.counts.items, 6);
    assert.equal(small.counts.terms, 2);
    assert.equal(small.counts.definitions, 2);
    assert.equal(small.counts.groups, 1);
    assert.equal(small.counts.nestedLists, 1);
    assert.equal(small.counts.startAttributes, 1);
    assert.equal(small.counts.reversedAttributes, 1);
    assert.equal(small.counts.typeAttributes, 1);
    assert.equal(small.counts.valueAttributes, 1);
    assert.equal(small.counts.foreignElements, 2);
    assert.equal(small.counts.customElements, 1);
  });

test("A132 findings never echo values", () => {
  const sentinel = "SENTINEL-SECRET-VALUE";
  const result = auditFixture(page(
    "<ol start=\"" + sentinel + "\" type=\"" + sentinel +
    "\" reversed=\"" + sentinel + "\">" +
    "<li value=\"" + sentinel + "\">" + sentinel +
    "</li></ol>" +
    "<ul id=\"" + sentinel + "\"><li>" + sentinel +
    "</li><div>" + sentinel + "</div></ul>"));
  assert.equal(result.ok, false);
  const blob = JSON.stringify(result.findings);
  assert.ok(!blob.includes(sentinel),
    "sentinel leaked into findings: " + blob);
  for (const finding of result.findings)
    assert.match(finding.detail,
      /^list-semantics\/[a-z-]+: [0-9]+ occurrence\(s\)$/);
});

test("A132 inventory fails closed on an empty tree", () => {
  expectRule(auditFixture({ "site/index.html": null }),
    "inventory");
});

test("A132 CLI exit codes", () => {
  const clean = spawnSync(process.execPath,
    [path.join(ROOT, "tools/list-semantics-audit.js"),
      "--root", ROOT], { encoding: "utf8" });
  assert.equal(clean.status, 0,
    clean.stdout + clean.stderr);
  assert.match(clean.stdout,
    /list-semantics-audit: PASS/);
  const json = spawnSync(process.execPath,
    [path.join(ROOT, "tools/list-semantics-audit.js"),
      "--root", ROOT, "--json"], { encoding: "utf8" });
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.equal(JSON.parse(json.stdout).summary.lsPages,
    21);
  const dir = fixtureTree(page("<ul></ul>"));
  try {
    const bad = spawnSync(process.execPath,
      [path.join(ROOT, "tools/list-semantics-audit.js"),
        "--root", dir], { encoding: "utf8" });
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.match(bad.stdout,
      /list-semantics\/list-empty: 1 occurrence\(s\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const usage = spawnSync(process.execPath,
    [path.join(ROOT, "tools/list-semantics-audit.js"),
      "--nope"], { encoding: "utf8" });
  assert.equal(usage.status, 2);
});
