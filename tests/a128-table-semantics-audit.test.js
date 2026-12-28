"use strict";
/* A128 table semantics audit — pins + mutation tests
 * for the release-gate check in tools/release-audit.js
 * (table-semantics, rules in
 * tools/table-semantics-audit.js).
 *
 * A87 owns control naming and page-wide duplicate ids,
 * A100 tag balance, A124 whether table attributes
 * apply, A126 aria grammars and explicit role=table/
 * grid children. A128 owns the native table content
 * model and header association: data-table naming,
 * caption placement/count, cell/row/section parents,
 * section order/count/emptiness, explicit th scope,
 * span values, headers IDREF resolution to a th in
 * the same table, duplicate ids in table scope,
 * layout-table role coherence, ragged rows, data
 * cells no header covers, aria grid coherence with
 * the native grid, and one sorted column per table.
 *
 * Real tree (206f766): 21 pages, 2 tables (both data),
 * 1 caption, 4 sections, 13 rows, 55 cells (18
 * header), 11 scope attributes, 8 known-legacy pinned
 * occurrences (the disclosure transaction table is
 * unnamed with seven unscoped header cells; owner
 * cleanup, zero site/ bytes changed). The domains
 * table is clean.
 *
 * Mutations run on temp fixture trees / auditPage
 * only; the real site/ is never mutated. Every rule
 * is mutation-tested by name with exact counts, most
 * as the sole violation on the page. Findings must
 * carry path + rule + counts only — values, ids and
 * cell content never echoed.
 *
 * Limits: static markup only; no DOM, JS-created
 * tables, screen-reader announcement, or runtime/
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
const tb = require(path.join(ROOT,
  "tools/table-semantics-audit.js"));

const HEAD2 = "<thead><tr>" +
  "<th scope=\"col\">A</th><th scope=\"col\">B</th>" +
  "</tr></thead>";
const BODY2 = "<tbody><tr><td>1</td><td>2</td></tr>" +
  "</tbody>";
const tbl = (inner, attrs = "") =>
  "<table" + (attrs ? " " + attrs : "") +
  "><caption>Cap</caption>" + inner + "</table>";
const CLEAN_TABLE = tbl(HEAD2 + BODY2);
const CLEAN_PAGE = "<!DOCTYPE html><html lang=\"en\">" +
  "<head><title>t</title></head><body>" + CLEAN_TABLE +
  "</body></html>\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "avx-a128-"));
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
  try { return tb.auditTree(dir); }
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
    d.includes("table-semantics/" + rule + ": " + count +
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
  assert.deepEqual(tb.auditPage(body).violations,
    [{ rule, count }], body);
}
function expectPageClean(body) {
  assert.deepEqual(tb.auditPage(body).violations, [],
    body);
}

test("A128 real tree: table surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.tbPages, 21);
  assert.equal(s.tbElements, 3200);
  assert.equal(s.tbTables, 2);
  assert.equal(s.tbDataTables, 2);
  assert.equal(s.tbLayoutTables, 0);
  assert.equal(s.tbCaptions, 1);
  assert.equal(s.tbSections, 4);
  assert.equal(s.tbRows, 13);
  assert.equal(s.tbCells, 55);
  assert.equal(s.tbHeaderCells, 18);
  assert.equal(s.tbColgroups, 0);
  assert.equal(s.tbCols, 0);
  assert.equal(s.tbHeadersReferences, 0);
  assert.equal(s.tbScopeAttributes, 11);
  assert.equal(s.tbSpanAttributes, 0);
  assert.equal(s.tbForeignElements, 151);
  assert.equal(s.tbCustomElements, 0);
  assert.equal(s.tbKnownLegacy, 8);
  assert.deepEqual(result.findings.filter(
    (f) => f.check === "table-semantics"), []);
  const standalone = tb.auditTree(ROOT);
  assert.equal(standalone.ok, true);
  assert.deepEqual(standalone.findings, []);
  assert.deepEqual(Object.keys(tb.KNOWN_LEGACY),
    ["site/disclosure.html"]);
  /* The pinned page exists in the real tree and its
   * raw violations are exactly the pin. */
  for (const [rel, pins] of
      Object.entries(tb.KNOWN_LEGACY)) {
    const html = fs.readFileSync(path.join(ROOT, rel),
      "utf8");
    const { violations } = tb.auditPage(html);
    assert.deepEqual(violations,
      Object.entries(pins).map(([rule, count]) =>
        ({ rule, count })), rel);
    assert.ok(tb.KNOWN_LEGACY_MARKERS[rel].test(html),
      rel + " marker");
  }
  /* The domains table is clean unpinned. */
  const domains = fs.readFileSync(
    path.join(ROOT, "site/domains/index.html"), "utf8");
  assert.deepEqual(tb.auditPage(domains).violations, []);
});

test("A128 rule table shape", () => {
  assert.equal(tb.RULES.length, 25);
  assert.equal(new Set(tb.RULES).size, 25);
  assert.deepEqual([...tb.SCOPE_VALUES].sort(),
    ["col", "colgroup", "row", "rowgroup"]);
});

test("A128 clean tables stay clean", () => {
  expectPageClean(CLEAN_TABLE);
  /* Comprehensive: colgroup, ids + headers, row
   * headers, aria grid values agreeing, one sorted
   * column. */
  expectPageClean(
    "<table aria-rowcount=\"3\" aria-colcount=\"2\">" +
    "<caption>Cap</caption>" +
    "<colgroup><col span=\"2\"></colgroup>" +
    "<thead><tr>" +
    "<th id=\"h1\" scope=\"col\" aria-sort=\"ascending\">" +
    "A</th><th id=\"h2\" scope=\"col\" " +
    "aria-sort=\"none\">B</th></tr></thead>" +
    "<tbody>" +
    "<tr aria-rowindex=\"2\"><th id=\"r1\" scope=\"row\">" +
    "R</th><td headers=\"h2 r1\" aria-rowindex=\"2\" " +
    "aria-colindex=\"2\">x</td></tr>" +
    "<tr><th scope=\"row\">R2</th><td>y</td></tr>" +
    "</tbody></table>");
  /* Named by aria-label / aria-labelledby instead of
   * a caption. */
  expectPageClean("<table aria-label=\"Cap\">" + HEAD2 +
    BODY2 + "</table>");
  expectPageClean("<h2 id=\"t\">Cap</h2>" +
    "<table aria-labelledby=\"t\">" + HEAD2 + BODY2 +
    "</table>");
  /* Layout table: presentation role, data cells only,
   * no caption, header, or name. */
  expectPageClean(
    "<table role=\"presentation\"><tbody>" +
    "<tr><td>a</td><td>b</td></tr>" +
    "<tr><td>c</td><td>d</td></tr></tbody></table>");
  expectPageClean(
    "<table role=\"none\"><tr><td>a</td></tr></table>");
  /* Spans placed on the grid: a colspan group header
   * and a rowspan row header. */
  expectPageClean(tbl(
    "<thead><tr><th scope=\"colgroup\" colspan=\"2\" " +
    "aria-colspan=\"2\">Group</th></tr></thead>" +
    "<tbody>" +
    "<tr><th scope=\"rowgroup\" rowspan=\"2\" " +
    "aria-rowspan=\"2\">R</th><td>a</td></tr>" +
    "<tr><td>b</td></tr></tbody>"));
  /* Nested table is its own scope: its caption names
   * it, its headers associate its cells. */
  expectPageClean(tbl(HEAD2 +
    "<tbody><tr><td>" + CLEAN_TABLE + "</td>" +
    "<td>2</td></tr></tbody>"));
  /* aria-rowcount -1 (unknown total) is exempt;
   * a non-integer aria value is A126's finding, not
   * a grid mismatch here. */
  expectPageClean(tbl(HEAD2 + BODY2,
    "aria-rowcount=\"-1\" aria-colcount=\"-1\""));
  expectPageClean(tbl(HEAD2 + BODY2,
    "aria-rowcount=\"many\""));
  /* tfoot after tbody, repeated tbody, script and
   * template children are in the content model. */
  expectPageClean(tbl(HEAD2 + BODY2 + BODY2 +
    "<tfoot><tr><td>f</td><td>g</td></tr></tfoot>" +
    "<script>var x = 1;</script>" +
    "<template><tr><td>t</td><td>u</td></tr>" +
    "</template>"));
  /* Header cell named by image alt or aria-label. */
  expectPageClean(tbl(
    "<thead><tr><th scope=\"col\">" +
    "<img src=\"a.png\" alt=\"A\"></th>" +
    "<th scope=\"col\" aria-label=\"B\"></th></tr>" +
    "</thead>" + BODY2));
});

test("A128 naming and caption mutations", () => {
  expectOnly("<table>" + HEAD2 + BODY2 + "</table>",
    "table-unnamed");
  /* A title attribute is not a name. */
  expectOnly("<table title=\"Cap\">" + HEAD2 + BODY2 +
    "</table>", "table-unnamed");
  expectOnly("<table aria-label=\"  \">" + HEAD2 + BODY2 +
    "</table>", "table-unnamed");
  expectOnly("<table aria-labelledby=\"missing\">" +
    HEAD2 + BODY2 + "</table>", "table-unnamed");
  expectOnly("<h2 id=\"t\"> </h2>" +
    "<table aria-labelledby=\"t\">" + HEAD2 + BODY2 +
    "</table>", "table-unnamed");
  /* Caption not first, empty, repeated, orphaned. */
  expectOnly("<table><colgroup><col></colgroup>" +
    "<caption>Cap</caption>" + HEAD2 + BODY2 +
    "</table>", "caption-invalid");
  expectOnly("<table aria-label=\"Cap\">" +
    "<caption> </caption>" + HEAD2 + BODY2 +
    "</table>", "caption-invalid");
  expectOnly("<table><caption>Cap</caption>" +
    "<caption>Again</caption>" + HEAD2 + BODY2 +
    "</table>", "caption-invalid");
  expectOnly(CLEAN_TABLE + "<div><caption>Cap</caption>" +
    "</div>", "caption-invalid");
});

test("A128 parent and content-model mutations", () => {
  expectOnly(CLEAN_TABLE + "<div><td>x</td></div>",
    "cell-parent-invalid");
  expectOnly(CLEAN_TABLE +
    "<div><th scope=\"col\">x</th></div>",
    "cell-parent-invalid");
  expectOnly(CLEAN_TABLE +
    "<div><tr><td>x</td></tr></div>",
    "row-parent-invalid");
  expectOnly(CLEAN_TABLE + "<div><thead><tr>" +
    "<th scope=\"col\">A</th></tr></thead></div>",
    "section-parent-invalid");
  expectOnly(CLEAN_TABLE +
    "<div><colgroup><col></colgroup></div>",
    "section-parent-invalid");
  expectOnly(tbl("<col>" + HEAD2 + BODY2),
    "section-parent-invalid");
  /* Foster-parented children of each content model. */
  expectOnly(tbl("<div>x</div>" + HEAD2 + BODY2),
    "table-child-invalid");
  expectOnly(tbl("<thead><tr>" +
    "<th scope=\"col\">A</th><th scope=\"col\">B</th>" +
    "<div>x</div></tr></thead>" + BODY2),
    "table-child-invalid");
  expectOnly(tbl(HEAD2 +
    "<tbody><span>x</span><tr><td>1</td><td>2</td>" +
    "</tr></tbody>"), "table-child-invalid");
  expectOnly(tbl("<colgroup><col><div>x</div></colgroup>" +
    HEAD2 + BODY2), "table-child-invalid");
  /* A custom element in table position is foster-
   * parented whatever it is. */
  expectOnly(tbl("<my-el></my-el>" + HEAD2 + BODY2),
    "table-child-invalid");
});

test("A128 section order, count, emptiness mutations",
  () => {
    /* thead after tbody (row header keeps the data
     * cell associated, isolating the order defect). */
    expectOnly(tbl(
      "<tbody><tr><th scope=\"row\">R</th><td>x</td>" +
      "</tr></tbody>" + HEAD2), "section-order");
    expectOnly(tbl(HEAD2 +
      "<tfoot><tr><td>f</td><td>g</td></tr></tfoot>" +
      BODY2), "section-order");
    expectOnly(tbl(HEAD2 +
      "<colgroup><col></colgroup>" + BODY2),
      "section-order");
    expectOnly(tbl(HEAD2 + HEAD2 + BODY2),
      "section-count");
    expectOnly(tbl(HEAD2 + BODY2 +
      "<tfoot><tr><td>f</td><td>g</td></tr></tfoot>" +
      "<tfoot><tr><td>h</td><td>i</td></tr></tfoot>"),
      "section-count");
    expectOnly(tbl(HEAD2 + "<tbody></tbody>" + BODY2),
      "section-empty");
    expectOnly(tbl(HEAD2 + BODY2 + "<tfoot></tfoot>"),
      "section-empty");
    expectOnly(tbl("<colgroup></colgroup>" + HEAD2 +
      BODY2), "colgroup-invalid");
    expectOnly(tbl(
      "<colgroup span=\"2\"><col></colgroup>" + HEAD2 +
      BODY2), "colgroup-invalid");
    expectPageClean(tbl(
      "<colgroup span=\"2\"></colgroup>" + HEAD2 +
      BODY2));
  });

test("A128 empty table, row, and header mutations", () => {
  expectOnly("<table><caption>Cap</caption></table>",
    "table-no-rows");
  expectOnly(tbl(HEAD2 +
    "<tbody><tr></tr><tr><td>1</td><td>2</td></tr>" +
    "</tbody>"), "row-no-cells");
  expectOnly(tbl("<tbody><tr><td>1</td></tr></tbody>"),
    "table-no-headers");
  /* A layout table needs no headers. */
  expectPageClean("<table role=\"presentation\">" +
    "<tbody><tr><td>1</td></tr></tbody></table>");
});

test("A128 header scope, emptiness, abbr mutations",
  () => {
    expectOnly(tbl(
      "<thead><tr><th>A</th>" +
      "<th scope=\"col\">B</th></tr></thead>" + BODY2),
      "header-scope-missing");
    /* Every unscoped header cell counts. */
    expectOnly(tbl(
      "<thead><tr><th>A</th><th>B</th></tr></thead>" +
      BODY2), "header-scope-missing", 2);
    for (const scope of ["column", "", "col row",
        "header"])
      expectOnly(tbl(
        "<thead><tr><th scope=\"" + scope + "\">A</th>" +
        "<th scope=\"col\">B</th></tr></thead>" + BODY2),
        "header-scope-invalid");
    /* Scope values are case-insensitive and trimmed. */
    expectPageClean(tbl(
      "<thead><tr><th scope=\" COL \">A</th>" +
      "<th scope=\"Col\">B</th></tr></thead>" + BODY2));
    expectOnly(tbl(
      "<thead><tr><th scope=\"col\">A</th>" +
      "<th scope=\"col\"></th></tr></thead>" + BODY2),
      "header-cell-empty");
    expectOnly(tbl(
      "<thead><tr><th scope=\"col\" abbr=\"\">A</th>" +
      "<th scope=\"col\">B</th></tr></thead>" + BODY2),
      "header-abbr-empty");
    expectPageClean(tbl(
      "<thead><tr><th scope=\"col\" abbr=\"Alpha\">" +
      "A</th><th scope=\"col\">B</th></tr></thead>" +
      BODY2));
  });

test("A128 span mutations", () => {
  const withCell = (attrs) => tbl(HEAD2 +
    "<tbody><tr><td " + attrs + ">1</td><td>2</td>" +
    "</tr></tbody>");
  for (const attrs of ["colspan=\"0\"", "colspan=\"-1\"",
      "colspan=\"1.5\"", "colspan=\"wide\"",
      "colspan=\"1001\"", "rowspan=\"0\"",
      "rowspan=\"65535\""])
    expectOnly(withCell(attrs), "span-invalid");
  expectOnly(tbl("<colgroup><col span=\"0\"></colgroup>" +
    HEAD2 + BODY2), "span-invalid");
  expectOnly(tbl(
    "<colgroup span=\"1001\"></colgroup>" + HEAD2 +
    BODY2), "span-invalid");
  /* Boundary values are valid. */
  expectPageClean(tbl(
    "<thead><tr><th scope=\"col\" colspan=\"1000\">A" +
    "</th></tr></thead>" +
    "<tbody><tr><td colspan=\"1000\">1</td></tr>" +
    "</tbody>"));
});

test("A128 headers reference mutations", () => {
  const withHeaders = (headers) => tbl(
    "<thead><tr><th id=\"h1\" scope=\"col\">A</th>" +
    "<th id=\"h2\" scope=\"col\">B</th></tr></thead>" +
    "<tbody><tr><td headers=\"" + headers + "\">1</td>" +
    "<td id=\"d2\">2</td></tr></tbody>");
  expectPageClean(withHeaders("h1"));
  expectOnly(withHeaders("missing"),
    "headers-reference-invalid");
  expectOnly(withHeaders("d2"),
    "headers-reference-invalid");
  expectOnly(withHeaders("h1 h1"),
    "headers-reference-invalid");
  expectOnly(withHeaders(""),
    "headers-reference-invalid");
  expectOnly(withHeaders("h1 missing"),
    "headers-reference-invalid");
  /* A th referencing itself. */
  expectOnly(tbl(
    "<thead><tr><th id=\"h1\" scope=\"col\" " +
    "headers=\"h1\">A</th>" +
    "<th scope=\"col\">B</th></tr></thead>" + BODY2),
    "headers-reference-invalid");
  /* A th in another table does not resolve here. */
  expectOnly(withHeaders("other") + tbl(
    "<thead><tr><th id=\"other\" scope=\"col\">A</th>" +
    "<th scope=\"col\">B</th></tr></thead>" + BODY2),
    "headers-reference-invalid");
});

test("A128 duplicate id in table scope", () => {
  expectOnly(tbl(
    "<thead><tr><th id=\"dup\" scope=\"col\">A</th>" +
    "<th id=\"dup\" scope=\"col\">B</th></tr></thead>" +
    "<tbody><tr><td headers=\"dup\">1</td><td>2</td>" +
    "</tr></tbody>"), "duplicate-id-in-table");
  expectOnly(tbl(HEAD2 +
    "<tbody><tr><td id=\"x\">1</td><td id=\"x\">2</td>" +
    "</tr></tbody>"), "duplicate-id-in-table");
  /* The same id in two different tables is A87's
   * page-wide finding, not a table-scope duplicate. */
  const two = tbl(
    "<thead><tr><th id=\"h\" scope=\"col\">A</th>" +
    "<th scope=\"col\">B</th></tr></thead>" + BODY2) +
    tbl(
    "<thead><tr><th id=\"h\" scope=\"col\">A</th>" +
    "<th scope=\"col\">B</th></tr></thead>" + BODY2);
  expectPageClean(two);
});

test("A128 layout role coherence mutations", () => {
  /* Layout table carrying data semantics counts once
   * per table, however much of it there is. */
  expectOnly("<table role=\"presentation\">" +
    "<caption>Cap</caption>" + HEAD2 + BODY2 +
    "</table>", "layout-role-incoherent");
  expectOnly("<table role=\"none\" aria-label=\"Cap\">" +
    BODY2 + "</table>", "layout-role-incoherent");
  expectOnly("<table role=\"presentation\">" +
    "<tbody><tr><td scope=\"col\">1</td><td>2</td>" +
    "</tr></tbody></table>", "layout-role-incoherent");
  /* Presentation role stripping data-table structure. */
  expectOnly(tbl(HEAD2 +
    "<tbody><tr role=\"presentation\"><td>1</td>" +
    "<td>2</td></tr></tbody>"),
    "layout-role-incoherent");
  expectOnly(tbl(HEAD2 +
    "<tbody><tr><td role=\"none\">1</td><td>2</td>" +
    "</tr></tbody>"), "layout-role-incoherent");
  /* Fallback role list: first recognized token wins. */
  expectPageClean(
    "<table role=\"bogus presentation\"><tbody>" +
    "<tr><td>1</td></tr></tbody></table>");
  expectOnly("<table role=\"presentation table\">" +
    "<caption>Cap</caption>" + HEAD2 + BODY2 +
    "</table>", "layout-role-incoherent");
});

test("A128 grid width and association mutations", () => {
  /* Ragged short row. */
  expectOnly(tbl(
    "<thead><tr><th scope=\"col\">A</th>" +
    "<th scope=\"col\">B</th><th scope=\"col\">C</th>" +
    "</tr></thead>" +
    "<tbody><tr><td>1</td><td>2</td></tr></tbody>"),
    "row-width-inconsistent");
  /* Ragged long row (row header keeps every data
   * cell associated, isolating the width defect). */
  expectOnly(tbl(HEAD2 +
    "<tbody><tr><th scope=\"row\">R</th><td>x</td>" +
    "<td>y</td></tr></tbody>"),
    "row-width-inconsistent");
  /* A data cell under a row-scoped header cell has
   * no covering header. */
  expectOnly(tbl(
    "<thead><tr><th scope=\"col\">A</th>" +
    "<th scope=\"row\">B</th></tr></thead>" + BODY2),
    "cell-header-unassociated");
  /* A valid headers reference associates a cell no
   * scope covers. */
  expectPageClean(tbl(
    "<thead><tr><th id=\"h1\" scope=\"col\">A</th>" +
    "<th scope=\"row\">B</th></tr></thead>" +
    "<tbody><tr><td>1</td><td headers=\"h1\">2</td>" +
    "</tr></tbody>"));
});

test("A128 aria grid and sort mutations", () => {
  expectOnly(tbl(HEAD2 + BODY2, "aria-rowcount=\"9\""),
    "aria-grid-mismatch");
  expectOnly(tbl(HEAD2 + BODY2, "aria-colcount=\"9\""),
    "aria-grid-mismatch");
  expectOnly(tbl(HEAD2 +
    "<tbody><tr aria-rowindex=\"9\"><td>1</td>" +
    "<td>2</td></tr></tbody>"), "aria-grid-mismatch");
  expectOnly(tbl(HEAD2 +
    "<tbody><tr><td aria-colindex=\"9\">1</td>" +
    "<td>2</td></tr></tbody>"), "aria-grid-mismatch");
  expectOnly(tbl(HEAD2 +
    "<tbody><tr><td aria-rowindex=\"9\">1</td>" +
    "<td>2</td></tr></tbody>"), "aria-grid-mismatch");
  expectOnly(tbl(
    "<thead><tr><th scope=\"col\" colspan=\"2\">A</th>" +
    "</tr></thead>" +
    "<tbody><tr><td colspan=\"2\" aria-colspan=\"1\">" +
    "1</td></tr></tbody>"), "aria-grid-mismatch");
  expectOnly(tbl(HEAD2 +
    "<tbody><tr><td rowspan=\"1\" aria-rowspan=\"2\">" +
    "1</td><td>2</td></tr></tbody>"),
    "aria-grid-mismatch");
  expectOnly(tbl(
    "<thead><tr>" +
    "<th scope=\"col\" aria-sort=\"ascending\">A</th>" +
    "<th scope=\"col\" aria-sort=\"descending\">B</th>" +
    "</tr></thead>" + BODY2),
    "sort-state-incoherent");
});

test("A128 known-legacy pins are exact and scoped",
  () => {
    const pinned = "<table class=\"t-table\">" +
      "<thead><tr>" +
      "<th>A</th><th>B</th><th>C</th><th>D</th>" +
      "<th>E</th><th>F</th><th>G</th>" +
      "</tr></thead>" +
      "<tbody><tr><td>1</td><td>2</td><td>3</td>" +
      "<td>4</td><td>5</td><td>6</td><td>7</td></tr>" +
      "</tbody></table>";
    const pinnedPage = "<!DOCTYPE html><html><head>" +
      "<title>t</title></head><body>" + pinned +
      "</body></html>\n";
    const atPin = auditFixture({
      "site/disclosure.html": pinnedPage });
    expectClean(atPin);
    assert.equal(atPin.summary.tbKnownLegacy, 8);
    /* The same defects at an unpinned path fail. */
    const elsewhere = auditFixture(page(pinned));
    expectRule(elsewhere, "table-unnamed", 1);
    expectRule(elsewhere, "header-scope-missing", 7);
    /* A markerless page at the pinned path is judged
     * unpinned: the defect cannot hide there. */
    const markerless = auditFixture({
      "site/disclosure.html": pinnedPage.replace(
        " class=\"t-table\"", "") });
    expectRule(markerless, "table-unnamed", 1);
    expectRule(markerless, "header-scope-missing", 7);
    /* Pin shrinkage (six unscoped) is a finding. */
    const shrunk = auditFixture({
      "site/disclosure.html": pinnedPage.replace(
        "<th>A</th>", "<th scope=\"col\">A</th>") });
    expectRule(shrunk, "header-scope-missing", 6);
    /* Fixing the table under the marker makes the pin
     * stale, which is also a finding. */
    const fixed = auditFixture({
      "site/disclosure.html":
        "<!DOCTYPE html><html><head><title>t</title>" +
        "</head><body>" +
        pinned.replace("<table class=\"t-table\">",
          "<table class=\"t-table\">" +
          "<caption>Cap</caption>")
          .replace(/<th>/g, "<th scope=\"col\">") +
        "</body></html>\n" });
    expectRule(fixed, "table-unnamed", 0);
    expectRule(fixed, "header-scope-missing", 0);
    /* applyKnownLegacy / formatDetail contract. */
    const applied = tb.applyKnownLegacy(
      "site/index.html",
      [{ rule: "table-unnamed", count: 1 }]);
    assert.deepEqual(applied.findings,
      [{ rule: "table-unnamed", count: 1 }]);
    assert.equal(applied.knownLegacy, 0);
    assert.equal(tb.formatDetail(
      { rule: "table-unnamed", count: 2 }),
      "table-semantics/table-unnamed: 2 occurrence(s)");
  });

test("A128 tokenizer contract: case, implied closes, " +
  "foreign and raw text", () => {
    expectPageClean(
      "<TABLE><CAPTION>Cap</CAPTION><THEAD><TR>" +
      "<TH SCOPE=\"COL\">A</TH><TH SCOPE=\"COL\">B</TH>" +
      "</TR></THEAD><TBODY><TR><TD>1</TD><TD>2</TD>" +
      "</TR></TBODY></TABLE>");
    /* Optional end tags: a cell start closes a cell, a
     * row start closes cell and row, a section start
     * closes cell, row, and section. */
    expectPageClean(
      "<table><caption>Cap<thead><tr>" +
      "<th scope=\"col\">A<th scope=\"col\">B" +
      "<tbody><tr><td>1<td>2<tr><td>3<td>4</table>");
    /* First attribute wins, as in browsers. */
    expectOnly(tbl(
      "<thead><tr><th scope=\"bogus\" scope=\"col\">A" +
      "</th><th scope=\"col\">B</th></tr></thead>" +
      BODY2), "header-scope-invalid");
    expectPageClean(tbl(
      "<thead><tr><th scope=\"col\" scope=\"bogus\">A" +
      "</th><th scope=\"col\">B</th></tr></thead>" +
      BODY2));
    /* Script strings and textarea content are not
     * markup; SVG foreign content is skipped. */
    expectPageClean(CLEAN_TABLE +
      "<script>var s = '<table><td>x</td></table>';" +
      "</script>" +
      "<textarea aria-label=\"t\"><table><td>x</td>" +
      "</table></textarea>" +
      "<svg><table><td>x</td></table></svg>");
    /* Counts on a small page are exact. */
    const small = tb.auditPage(
      "<html lang=\"en\"><body>" + CLEAN_TABLE +
      "<my-el></my-el><svg><path d=\"M0\"/></svg>" +
      "</body></html>");
    assert.deepEqual(small.violations, []);
    assert.equal(small.counts.tables, 1);
    assert.equal(small.counts.dataTables, 1);
    assert.equal(small.counts.captions, 1);
    assert.equal(small.counts.sections, 2);
    assert.equal(small.counts.rows, 2);
    assert.equal(small.counts.cells, 4);
    assert.equal(small.counts.headerCells, 2);
    assert.equal(small.counts.scopeAttributes, 2);
    assert.equal(small.counts.foreignElements, 2);
    assert.equal(small.counts.customElements, 1);
  });

test("A128 findings never echo values", () => {
  const sentinel = "SENTINEL-SECRET-VALUE";
  const result = auditFixture(page(
    "<table aria-label=\"" + sentinel + "\">" +
    "<caption>" + sentinel + "</caption>" +
    "<thead><tr><th id=\"" + sentinel + "\" " +
    "scope=\"" + sentinel + "\">" + sentinel + "</th>" +
    "<th id=\"" + sentinel + "\" scope=\"col\">B</th>" +
    "</tr></thead>" +
    "<tbody><tr><td headers=\"" + sentinel + "-x\">" +
    sentinel + "</td><td colspan=\"" + sentinel +
    "\">2</td></tr></tbody></table>"));
  assert.equal(result.ok, false);
  const blob = JSON.stringify(result.findings);
  assert.ok(!blob.includes(sentinel),
    "sentinel leaked into findings: " + blob);
  for (const finding of result.findings)
    assert.match(finding.detail,
      /^table-semantics\/[a-z-]+: [0-9]+ occurrence\(s\)$/);
});

test("A128 inventory fails closed on an empty tree", () => {
  expectRule(auditFixture({ "site/index.html": null }),
    "inventory");
});

test("A128 CLI exit codes", () => {
  const clean = spawnSync(process.execPath,
    [path.join(ROOT, "tools/table-semantics-audit.js"),
      "--root", ROOT], { encoding: "utf8" });
  assert.equal(clean.status, 0,
    clean.stdout + clean.stderr);
  assert.match(clean.stdout,
    /table-semantics-audit: PASS/);
  const json = spawnSync(process.execPath,
    [path.join(ROOT, "tools/table-semantics-audit.js"),
      "--root", ROOT, "--json"], { encoding: "utf8" });
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.equal(JSON.parse(json.stdout).summary.tbPages,
    21);
  const dir = fixtureTree(page(
    "<table>" + HEAD2 + BODY2 + "</table>"));
  try {
    const bad = spawnSync(process.execPath,
      [path.join(ROOT, "tools/table-semantics-audit.js"),
        "--root", dir], { encoding: "utf8" });
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.match(bad.stdout,
      /table-semantics\/table-unnamed: 1 occurrence\(s\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const usage = spawnSync(process.execPath,
    [path.join(ROOT, "tools/table-semantics-audit.js"),
      "--nope"], { encoding: "utf8" });
  assert.equal(usage.status, 2);
});
