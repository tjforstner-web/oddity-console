"use strict";
/* A136 inline SVG semantics audit — pins + mutation
 * tests for the release-gate check in
 * tools/release-audit.js (svg-semantics, rules in
 * tools/svg-semantics-audit.js).
 *
 * A87 owns page-wide duplicate ids (including SVG
 * interiors) and button/control naming, A100 tag
 * balance, A106 shipped .svg files, A126/A130 aria
 * and focus semantics for HTML (both skip foreign
 * content). A136 owns the inline SVG surface those
 * audits counted but never judged: naming and
 * decorative coherence, title/desc placement,
 * use/fragment/aria reference resolution, viewBox/
 * dimension/preserveAspectRatio/xmlns grammar, role/
 * aria/focus coherence inside SVG, inertness (no
 * script/style/foreignObject/event handlers/
 * javascript: hrefs/external loads), SVG link
 * naming, and no empty svg shell.
 *
 * Real tree (a6a8155): 21 pages, 3200 HTML elements,
 * 49 svg roots, 0 nested, 151 svg elements, all 49
 * roots decorative via aria-hidden="true", 49 valid
 * viewBox, 96 width/height attributes, 8 text
 * elements, 0 title/desc/use/link/image/role/id/
 * fragment markup inside SVG, zero defects and zero
 * known-legacy pins, zero site/ bytes changed.
 *
 * Mutations run on temp fixture trees / auditPage
 * only; the real site/ is never mutated. Every rule
 * is mutation-tested by name with exact counts, most
 * as the sole violation on the page. Findings must
 * carry path + rule + counts only — values, ids and
 * title text never echoed.
 *
 * Limits: static markup only; no DOM, JS-created
 * SVG, runtime focus/aria-hidden state, shadow DOM,
 * screen-reader announcement of graphics, or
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
const sv = require(path.join(ROOT,
  "tools/svg-semantics-audit.js"));

const CLEAN_SVG =
  "<svg role=\"img\" aria-labelledby=\"t1\" " +
  "xmlns=\"http://www.w3.org/2000/svg\" " +
  "viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" " +
  "preserveAspectRatio=\"xMidYMid meet\">" +
  "<title id=\"t1\">Icon</title><desc>Desc</desc>" +
  "<defs><linearGradient id=\"g1\"></linearGradient>" +
  "</defs>" +
  "<path id=\"p1\" d=\"M0\" fill=\"url(#g1)\"/>" +
  "<use href=\"#p1\"/>" +
  "<g role=\"graphics-symbol\" aria-label=\"Sym\">" +
  "<circle cx=\"1\" cy=\"1\" r=\"1\"/></g>" +
  "<a href=\"x.html\" aria-label=\"Go\">" +
  "<path d=\"M1\"/></a>" +
  "<image href=\"data:image/png;base64,AAAA\" " +
  "width=\"4\" height=\"4\"/>" +
  "<svg aria-hidden=\"true\" focusable=\"false\" " +
  "viewBox=\"0 0 1 1\"><path d=\"M2\"/></svg>" +
  "</svg>" +
  "<svg aria-hidden=\"true\" focusable=\"false\" " +
  "viewBox=\"0 0 24 24\" width=\"14\" height=\"14\">" +
  "<path d=\"M0\"/></svg>" +
  "<svg role=\"presentation\" viewBox=\"0 0 1 1\">" +
  "<path d=\"M0\"/></svg>";
const CLEAN_PAGE = "<!DOCTYPE html><html lang=\"en\">" +
  "<head><title>t</title></head><body>" +
  CLEAN_SVG + "</body></html>\n";
const DECORATIVE = (inner, attrs = "") =>
  "<svg aria-hidden=\"true\" " + attrs + ">" + inner +
  "</svg>";
const NAMED = (inner, attrs = "") =>
  "<svg aria-label=\"Icon\" " + attrs + ">" + inner +
  "</svg>";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "avx-a136-"));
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
  try { return sv.auditTree(dir); }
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
    d.includes("svg-semantics/" + rule + ": " +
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
  assert.deepEqual(sv.auditPage(body).violations,
    [{ rule, count }], body);
}
function expectPageClean(body) {
  assert.deepEqual(sv.auditPage(body).violations, [],
    body);
}

test("A136 real tree: svg surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.svPages, 21);
  assert.equal(s.svHtmlElements, 3200);
  assert.equal(s.svRoots, 49);
  assert.equal(s.svNested, 0);
  assert.equal(s.svElements, 151);
  assert.equal(s.svDecorativeRoots, 49);
  assert.equal(s.svNamedRoots, 0);
  assert.equal(s.svRoleImgElements, 0);
  assert.equal(s.svTitles, 0);
  assert.equal(s.svDescs, 0);
  assert.equal(s.svUses, 0);
  assert.equal(s.svLinks, 0);
  assert.equal(s.svImages, 0);
  assert.equal(s.svTextElements, 8);
  assert.equal(s.svViewBoxes, 49);
  assert.equal(s.svDimensionAttributes, 96);
  assert.equal(s.svIdsInsideSvg, 0);
  assert.equal(s.svFragmentReferences, 0);
  assert.equal(s.svAriaHiddenTrue, 49);
  assert.equal(s.svFocusableAttributes, 1);
  assert.equal(s.svTabindexAttributes, 0);
  assert.equal(s.svMathElements, 0);
  assert.equal(s.svKnownLegacy, 0);
  /* Cross-checks against the A134 inventory of the
   * same tree: its HTML element count and its skipped
   * foreign-element count are this audit's HTML and
   * SVG element counts. */
  assert.equal(s.svHtmlElements, s.dcElements);
  assert.equal(s.svElements, s.dcForeignElements);
  assert.deepEqual(result.findings.filter(
    (f) => f.check === "svg-semantics"), []);
  const standalone = sv.auditTree(ROOT);
  assert.equal(standalone.ok, true);
  assert.deepEqual(standalone.findings, []);
  /* Zero defects, so zero pins; the pin machinery is
   * kept for a future exact, marker-scoped pin. */
  assert.deepEqual(sv.KNOWN_LEGACY, {});
  assert.deepEqual(sv.KNOWN_LEGACY_MARKERS, {});
  /* Every real page is clean unpinned, compiled
   * lucide pages and hand-written pages alike. */
  for (const rel of ["site/index.html", "site/404.html",
      "site/log/index.html", "site/faq/index.html",
      "site/research/index.html",
      "site/domains/index.html",
      "site/scanner/index.html"]) {
    const html = fs.readFileSync(path.join(ROOT, rel),
      "utf8");
    assert.deepEqual(sv.auditPage(html).violations, [],
      rel);
  }
});

test("A136 rule table shape", () => {
  assert.equal(sv.RULES.length, 33);
  assert.equal(new Set(sv.RULES).size, 33);
  assert.deepEqual([...sv.ROOT_ROLES].sort(),
    ["graphics-document", "graphics-object",
      "graphics-symbol", "group", "img", "none",
      "presentation"]);
  assert.deepEqual([...sv.IMG_ROLES].sort(),
    ["graphics-symbol", "img"]);
  assert.equal(sv.SVG_XMLNS,
    "http://www.w3.org/2000/svg");
});

test("A136 clean svg stays clean", () => {
  expectPageClean(CLEAN_SVG);
  expectClean(auditFixture({}));
  /* Naming routes: aria-label, resolved labelledby,
   * first-child title; desc alone does not name, so
   * a desc-only root is decorative or named another
   * way. */
  expectPageClean(NAMED("<path d=\"M0\"/>"));
  expectPageClean(
    "<span id=\"lbl\">Icon</span>" +
    "<svg role=\"img\" aria-labelledby=\"lbl\" " +
    "viewBox=\"0 0 1 1\"><path d=\"M0\"/></svg>");
  expectPageClean(
    "<svg viewBox=\"0 0 1 1\"><title>Icon</title>" +
    "<desc>Desc</desc><path d=\"M0\"/></svg>");
  expectPageClean(DECORATIVE("<desc>Desc</desc>" +
    "<path d=\"M0\"/>"));
  /* An aria-hidden ancestor exempts naming; the
   * focusable=false and presentation decorative
   * forms are coherent without a name. */
  expectPageClean(
    "<div aria-hidden=\"true\">" +
    "<svg viewBox=\"0 0 1 1\"><path d=\"M0\"/></svg>" +
    "</div>");
  expectPageClean(
    "<svg role=\"none\" viewBox=\"0 0 1 1\">" +
    "<path d=\"M0\"/></svg>");
  /* Grammar edges: comma viewBox, percentage and
   * auto dimensions, defer/none preserveAspectRatio,
   * focusable auto, tabindex -1 and 0 outside hidden
   * subtrees, empty activedescendant. */
  expectPageClean(
    "<svg aria-label=\"x\" viewBox=\"0,0,24,24\" " +
    "width=\"100%\" height=\"auto\" " +
    "preserveAspectRatio=\"defer xMinYMax slice\">" +
    "<path d=\"M0\" focusable=\"auto\" " +
    "aria-activedescendant=\"\"/></svg>");
  expectPageClean(NAMED(
    "<path d=\"M0\" tabindex=\"-1\"/>" +
    "<path d=\"M1\" tabindex=\"0\"/>"));
  expectPageClean(DECORATIVE(
    "<path d=\"M0\" tabindex=\"-1\" focusable=\"false\"/>"));
  /* References resolving to HTML ids, xlink:href use,
   * a named-by-text link, raster data image. */
  expectPageClean(
    "<span id=\"ext\">x</span>" + NAMED(
      "<path id=\"p\" d=\"M0\" fill=\"url('#ext')\"/>" +
      "<use xlink:href=\"#p\"/>" +
      "<a href=\"x.html\"><text>Go</text></a>" +
      "<image href=\"data:image/webp;base64,AAAA\"/>"));
});

test("A136 naming and role mutations", () => {
  expectOnly("<svg viewBox=\"0 0 1 1\">" +
    "<path d=\"M0\"/></svg>", "svg-name-missing");
  expectOnly("<svg viewBox=\"0 0 1 1\">" +
    "<path d=\"M0\"/></svg><svg viewBox=\"0 0 1 1\">" +
    "<path d=\"M0\"/></svg>", "svg-name-missing", 2);
  /* A desc alone is not a name. */
  expectOnly("<svg viewBox=\"0 0 1 1\"><desc>d</desc>" +
    "<path d=\"M0\"/></svg>", "svg-name-missing");
  expectOnly("<svg role=\"img\" viewBox=\"0 0 1 1\">" +
    "<path d=\"M0\"/></svg>",
    "svg-role-img-name-missing");
  expectOnly(NAMED(
    "<g role=\"graphics-symbol\"><path d=\"M0\"/></g>"),
    "svg-role-img-name-missing");
  /* A hidden role=img is exempt from naming (the
   * decorative form), a named one is clean. */
  expectPageClean(DECORATIVE(
    "<g role=\"img\"><path d=\"M0\"/></g>"));
  expectOnly(DECORATIVE("<path d=\"M0\"/>",
    "aria-label=\"Icon\""), "svg-decorative-named");
  expectOnly(
    "<svg role=\"presentation\" viewBox=\"0 0 1 1\">" +
    "<title>Icon</title><path d=\"M0\"/></svg>",
    "svg-decorative-named");
  for (const role of ["button", "document", "link",
      "dialog"])
    expectOnly(NAMED("<path d=\"M0\"/>",
      "role=\"" + role + "\""), "svg-role-incoherent");
  expectPageClean(NAMED("<path d=\"M0\"/>",
    "role=\"group\""));
  expectPageClean(NAMED("<path d=\"M0\"/>",
    "role=\"graphics-document\""));
  expectOnly(DECORATIVE("<path d=\"M0\" role=\"bogus\"/>"),
    "svg-role-unknown");
  expectOnly(NAMED("<path d=\"M0\"/>", "role=\"bogus\""),
    "svg-role-unknown");
  /* Fallback role list: first recognized token wins
   * for coherence, the unknown token still fails. */
  expectOnly(NAMED("<path d=\"M0\"/>",
    "role=\"bogus img\""), "svg-role-unknown");
});

test("A136 aria/focus coherence mutations", () => {
  expectOnly(NAMED("<path d=\"M0\" aria-hidden=\"yes\"/>"),
    "svg-aria-hidden-invalid");
  expectOnly(NAMED("<path d=\"M0\"/>",
    "aria-hidden=\"1\""), "svg-aria-hidden-invalid");
  expectPageClean(NAMED(
    "<path d=\"M0\" aria-hidden=\"false\"/>"));
  expectOnly(DECORATIVE(
    "<a href=\"x.html\" aria-label=\"Go\">" +
    "<path d=\"M0\"/></a>"),
    "svg-aria-hidden-focusable");
  expectOnly(DECORATIVE("<path d=\"M0\" tabindex=\"0\"/>"),
    "svg-aria-hidden-focusable");
  expectOnly(DECORATIVE("<path d=\"M0\"/>",
    "tabindex=\"0\""), "svg-aria-hidden-focusable");
  expectOnly(DECORATIVE(
    "<path d=\"M0\" focusable=\"true\"/>" +
    "<path d=\"M1\" tabindex=\"0\"/>"),
    "svg-aria-hidden-focusable", 2);
  /* An HTML aria-hidden ancestor hides the svg
   * subtree too. */
  expectOnly("<div aria-hidden=\"true\">" + NAMED(
    "<a href=\"x.html\" aria-label=\"Go\">" +
    "<path d=\"M0\"/></a>") + "</div>",
    "svg-aria-hidden-focusable");
  expectOnly(NAMED(
    "<path d=\"M0\" role=\"presentation\" " +
    "tabindex=\"0\"/>"), "svg-presentation-focusable");
  expectOnly(
    "<svg role=\"presentation\" tabindex=\"0\" " +
    "viewBox=\"0 0 1 1\"><path d=\"M0\"/></svg>",
    "svg-presentation-focusable");
  expectOnly(DECORATIVE(
    "<path d=\"M0\" focusable=\"yes\"/>"),
    "svg-focusable-invalid");
  for (const tabindex of ["abc", "1.5", ""])
    expectOnly(NAMED("<path d=\"M0\" tabindex=\"" +
      tabindex + "\"/>"), "svg-tabindex-invalid");
  expectOnly(NAMED("<path d=\"M0\" tabindex=\"3\"/>"),
    "svg-tabindex-positive");
});

test("A136 title/desc and id mutations", () => {
  expectOnly(NAMED("<path d=\"M0\"/><title>t</title>"),
    "svg-title-desc-position");
  expectOnly(NAMED("<path d=\"M0\"/><desc>d</desc>"),
    "svg-title-desc-position");
  /* Desc first, title second: only the title is
   * misplaced. */
  expectOnly(NAMED("<desc>d</desc><title>t</title>" +
    "<path d=\"M0\"/>"), "svg-title-desc-position");
  expectOnly(NAMED("<title>a</title><title>b</title>" +
    "<path d=\"M0\"/>"), "svg-title-desc-multiple");
  expectOnly(NAMED("<title>a</title><title>b</title>" +
    "<title>c</title><path d=\"M0\"/>"),
    "svg-title-desc-multiple", 2);
  expectOnly(NAMED("<title>a</title><desc>a</desc>" +
    "<desc>b</desc><path d=\"M0\"/>"),
    "svg-title-desc-multiple");
  expectOnly(DECORATIVE("<title></title>" +
    "<path d=\"M0\"/>"), "svg-title-desc-empty");
  expectOnly(NAMED("<title>t</title><desc> </desc>" +
    "<path d=\"M0\"/>"), "svg-title-desc-empty");
  expectOnly(DECORATIVE("<path id=\"\" d=\"M0\"/>"),
    "svg-id-empty");
  expectOnly(DECORATIVE("<path id=\" \" d=\"M0\"/>"),
    "svg-id-empty");
  /* Duplicate ids inside SVG are A87's page-wide
   * finding, not repeated here. */
  expectPageClean(DECORATIVE(
    "<path id=\"p\" d=\"M0\"/><path id=\"p\" d=\"M1\"/>"));
});

test("A136 reference mutations", () => {
  expectOnly(DECORATIVE("<use/>"),
    "svg-use-href-missing");
  expectOnly(DECORATIVE("<use href=\"\"/>"),
    "svg-use-href-missing");
  expectOnly(DECORATIVE("<use href=\"#nope\"/>"),
    "svg-use-href-unresolved");
  expectOnly(DECORATIVE(
    "<path d=\"M0\" fill=\"url(#nope)\"/>"),
    "svg-fragment-unresolved");
  expectOnly(NAMED(
    "<a href=\"#nope\" aria-label=\"Go\">" +
    "<path d=\"M0\"/></a>"), "svg-fragment-unresolved");
  expectOnly(DECORATIVE("<image href=\"#nope\"/>"),
    "svg-fragment-unresolved");
  expectOnly(DECORATIVE(
    "<path d=\"M0\" fill=\"url(#a)\" " +
    "clip-path=\"url(#b)\"/>"),
    "svg-fragment-unresolved", 2);
  /* A dangling labelledby still counts as a name
   * source; the dangling reference is its own rule. */
  expectOnly(
    "<svg role=\"img\" aria-labelledby=\"nope\" " +
    "viewBox=\"0 0 1 1\"><path d=\"M0\"/></svg>",
    "svg-aria-reference-unresolved");
  expectOnly(
    "<span id=\"here\">x</span>" + NAMED(
      "<path d=\"M0\" aria-describedby=\"here nope\"/>"),
    "svg-aria-reference-unresolved");
  expectOnly(DECORATIVE(
    "<path d=\"M0\" aria-describedby=\"\"/>"),
    "svg-aria-reference-empty");
  expectOnly(DECORATIVE("<path d=\"M0\"/>",
    "aria-labelledby=\"\""), "svg-aria-reference-empty");
  expectOnly(DECORATIVE(
    "<path d=\"M0\" aria-bogus=\"x\"/>"),
    "svg-aria-attribute-unknown");
});

test("A136 grammar mutations", () => {
  for (const viewBox of ["0 0 24", "0 0 0 24",
      "0 0 24 -1", "a b c d", "", "0 0 24 24 24"])
    expectOnly(DECORATIVE("<path d=\"M0\"/>",
      "viewBox=\"" + viewBox + "\""),
      "svg-viewbox-invalid");
  /* Attribute names match case-insensitively, as the
   * HTML parser adjusts them in foreign content. */
  expectPageClean(
    "<svg aria-hidden=\"true\" VIEWBOX=\"0 0 1 1\">" +
    "<path d=\"M0\"/></svg>");
  for (const dim of ["width=\"0\"", "height=\"-4\"",
      "width=\"wide\"", "width=\"\"", "height=\"4q\""])
    expectOnly(DECORATIVE("<path d=\"M0\"/>", dim),
      "svg-dimension-invalid");
  expectOnly(DECORATIVE("<path d=\"M0\"/>",
    "width=\"0\" height=\"0\""),
    "svg-dimension-invalid", 2);
  expectPageClean(DECORATIVE("<path d=\"M0\"/>",
    "width=\"1.5em\" height=\"50%\""));
  for (const par of ["bogus", "xMidYMid bogus",
      "none meet", "xmidymid", ""])
    expectOnly(DECORATIVE("<path d=\"M0\"/>",
      "preserveAspectRatio=\"" + par + "\""),
      "svg-preserve-aspect-ratio-invalid");
  expectPageClean(DECORATIVE("<path d=\"M0\"/>",
    "preserveAspectRatio=\"none\""));
  expectOnly(DECORATIVE("<path d=\"M0\"/>",
    "xmlns=\"http://example.com/svg\""),
    "svg-xmlns-invalid");
});

test("A136 inertness and link mutations", () => {
  expectOnly(DECORATIVE(
    "<script>var x = 1;</script><path d=\"M0\"/>"),
    "svg-script");
  expectOnly(DECORATIVE(
    "<style>.a { fill: red; }</style><path d=\"M0\"/>"),
    "svg-style-element");
  expectOnly(DECORATIVE(
    "<path d=\"M0\" onclick=\"go()\"/>"),
    "svg-event-handler");
  expectOnly(DECORATIVE("<path d=\"M0\"/>",
    "onload=\"go()\" onclick=\"go()\""),
    "svg-event-handler", 2);
  expectOnly(DECORATIVE(
    "<foreignObject><div>x</div></foreignObject>" +
    "<path d=\"M0\"/>"), "svg-foreign-object");
  expectOnly(NAMED(
    "<a href=\"javascript:go()\" aria-label=\"Go\">" +
    "<path d=\"M0\"/></a>"), "svg-javascript-href");
  /* Tab characters inside the scheme are removed by
   * URL parsing, so this is still javascript:. */
  expectOnly(NAMED(
    "<a href=\"java\tscript:go()\" aria-label=\"Go\">" +
    "<path d=\"M0\"/></a>"), "svg-javascript-href");
  expectOnly(DECORATIVE("<use href=\"javascript:go()\"/>"),
    "svg-javascript-href");
  expectOnly(DECORATIVE(
    "<image href=\"data:text/html;base64,AAAA\"/>"),
    "svg-javascript-href");
  expectOnly(DECORATIVE("<use href=\"icons.svg#p\"/>"),
    "svg-external-ref");
  expectOnly(DECORATIVE(
    "<image href=\"https://example.com/x.png\"/>"),
    "svg-external-ref");
  expectOnly(DECORATIVE(
    "<image href=\"data:image/svg+xml;base64,AAAA\"/>"),
    "svg-external-ref");
  /* An <a> href to another page is a link, not a
   * load. */
  expectPageClean(NAMED(
    "<a href=\"https://example.com/\" " +
    "aria-label=\"Go\"><path d=\"M0\"/></a>"));
  expectOnly(NAMED(
    "<a href=\"x.html\"><path d=\"M0\"/></a>"),
    "svg-link-name-missing");
  expectOnly(DECORATIVE(""), "svg-empty");
  expectOnly(
    "<svg role=\"img\" aria-label=\"Icon\" " +
    "viewBox=\"0 0 1 1\"></svg>", "svg-empty");
});

test("A136 pin machinery contract", () => {
  /* No pins on the real tree; applyKnownLegacy judges
   * unpinned and formatDetail carries counts only. */
  const applied = sv.applyKnownLegacy(
    "site/index.html",
    [{ rule: "svg-empty", count: 1 }]);
  assert.deepEqual(applied.findings,
    [{ rule: "svg-empty", count: 1 }]);
  assert.equal(applied.knownLegacy, 0);
  assert.equal(sv.formatDetail(
    { rule: "svg-empty", count: 2 }),
    "svg-semantics/svg-empty: 2 occurrence(s)");
  assert.equal(sv.formatDetail(
    { rule: "svg-empty", count: 0, pinned: 1 }),
    "svg-semantics/svg-empty: 0 occurrence(s) " +
    "(known-legacy pin is 1; pin stale or defect " +
    "changed — investigate, never re-pin to pass)");
});

test("A136 tokenizer contract: case, raw text, math",
  () => {
    expectPageClean(
      "<SVG ARIA-HIDDEN=\"true\" VIEWBOX=\"0 0 1 1\">" +
      "<PATH d=\"M0\"/></SVG>");
    /* First attribute wins, as in browsers. */
    expectOnly(
      "<svg aria-hidden=\"false\" aria-hidden=\"true\" " +
      "viewBox=\"0 0 1 1\"><path d=\"M0\"/></svg>",
      "svg-name-missing");
    expectPageClean(
      "<svg aria-hidden=\"true\" aria-hidden=\"false\" " +
      "viewBox=\"0 0 1 1\"><path d=\"M0\"/></svg>");
    /* Script strings, comments, and textarea content
     * are not markup; MathML is counted, not judged. */
    const body = CLEAN_SVG +
      "<script>var s = '<svg><path/></svg>';</script>" +
      "<!-- <svg></svg> -->" +
      "<textarea aria-label=\"t\"><svg></svg>" +
      "</textarea>" +
      "<math><mi>x</mi></math>";
    expectPageClean(body);
    const counts = sv.auditPage(body).counts;
    assert.equal(counts.mathElements, 1);
    assert.equal(counts.svgRoots, 3);
    assert.equal(counts.svgNested, 1);
  });

test("A136 counts on a small page are exact", () => {
  const small = sv.auditPage(
    "<html lang=\"en\"><body>" + CLEAN_SVG +
    "</body></html>");
  assert.deepEqual(small.violations, []);
  assert.equal(small.counts.htmlElements, 2);
  assert.equal(small.counts.svgRoots, 3);
  assert.equal(small.counts.svgNested, 1);
  assert.equal(small.counts.svgElements, 18);
  assert.equal(small.counts.decorativeRoots, 3);
  assert.equal(small.counts.namedRoots, 1);
  assert.equal(small.counts.roleImgElements, 2);
  assert.equal(small.counts.titles, 1);
  assert.equal(small.counts.descs, 1);
  assert.equal(small.counts.uses, 1);
  assert.equal(small.counts.links, 1);
  assert.equal(small.counts.images, 1);
  assert.equal(small.counts.textElements, 0);
  assert.equal(small.counts.viewBoxes, 4);
  assert.equal(small.counts.dimensionAttributes, 4);
  assert.equal(small.counts.idsInsideSvg, 3);
  assert.equal(small.counts.fragmentReferences, 2);
  assert.equal(small.counts.ariaHiddenTrue, 2);
  assert.equal(small.counts.focusableAttributes, 2);
  assert.equal(small.counts.tabindexAttributes, 0);
  assert.equal(small.counts.mathElements, 0);
});

test("A136 findings never echo values", () => {
  const sentinel = "SENTINEL-SECRET-VALUE";
  const result = auditFixture(page(
    "<svg role=\"" + sentinel + "\" viewBox=\"" +
    sentinel + "\" width=\"" + sentinel + "\" " +
    "aria-label=\"" + sentinel + "\">" +
    "<title>" + sentinel + "</title>" +
    "<path id=\"" + sentinel + "\" d=\"M0\" " +
    "fill=\"url(#" + sentinel + ")\" " +
    "aria-describedby=\"" + sentinel + "\"/>" +
    "<use href=\"#" + sentinel + "\"/>" +
    "<a href=\"javascript:" + sentinel + "\">" +
    sentinel + "</a></svg>"));
  assert.equal(result.ok, false);
  const blob = JSON.stringify(result.findings);
  assert.ok(!blob.includes(sentinel),
    "sentinel leaked into findings: " + blob);
  for (const finding of result.findings)
    assert.match(finding.detail,
      /^svg-semantics\/[a-z-]+: [0-9]+ occurrence\(s\)$/);
});

test("A136 inventory fails closed on an empty tree", () => {
  expectRule(auditFixture({ "site/index.html": null }),
    "inventory");
});

test("A136 CLI exit codes", () => {
  const clean = spawnSync(process.execPath,
    [path.join(ROOT, "tools/svg-semantics-audit.js"),
      "--root", ROOT], { encoding: "utf8" });
  assert.equal(clean.status, 0,
    clean.stdout + clean.stderr);
  assert.match(clean.stdout,
    /svg-semantics-audit: PASS/);
  const json = spawnSync(process.execPath,
    [path.join(ROOT, "tools/svg-semantics-audit.js"),
      "--root", ROOT, "--json"], { encoding: "utf8" });
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.equal(JSON.parse(json.stdout).summary.svPages,
    21);
  assert.equal(JSON.parse(json.stdout).summary.svRoots,
    49);
  const dir = fixtureTree(page(
    "<svg viewBox=\"0 0 1 1\"><path d=\"M0\"/></svg>"));
  try {
    const bad = spawnSync(process.execPath,
      [path.join(ROOT, "tools/svg-semantics-audit.js"),
        "--root", dir], { encoding: "utf8" });
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.match(bad.stdout,
      /svg-semantics\/svg-name-missing: 1 occurrence\(s\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const usage = spawnSync(process.execPath,
    [path.join(ROOT, "tools/svg-semantics-audit.js"),
      "--nope"], { encoding: "utf8" });
  assert.equal(usage.status, 2);
});
