"use strict";
/* A130 focus/tabindex semantics audit — pins +
 * mutation tests for the release-gate check in
 * tools/release-audit.js (focus-semantics, rules in
 * tools/focus-semantics-audit.js).
 *
 * A87 owns naming/duplicate ids, A100 interactive
 * nesting, A122 autofocus duplicates among form
 * controls and autofocus on a hidden input, A124
 * whether focus attributes apply, A126 focusable
 * elements inside aria-hidden subtrees. A130 owns
 * tabindex values, tab-order coherence, explicit focus
 * intent vs hidden/inert/inline-display and aria-hidden
 * subtrees, accesskey grammar/collisions, autofocus
 * excess beyond A122 and coherence, skip-link target
 * resolution/focusability/position, and the
 * contenteditable/hidden/inert value traps — split so
 * no defect is double-counted against A122/A126.
 *
 * Real tree (f4a810a): 21 pages, 3199 elements, 7
 * tabindex attributes (all -1), 556 tabbable, 7
 * programmatic-focusable, 582 natively interactive, 12
 * skip links, 12 hidden attributes, 0 accesskey/
 * autofocus/inert/contenteditable, 7 known-legacy
 * pinned occurrences (each compiled legacy directory
 * page's skip link targets a non-focusable div; owner
 * cleanup at the source, zero site/ bytes changed).
 * The five hand-written skip links are clean.
 *
 * Mutations run on temp fixture trees / auditPage
 * only; the real site/ is never mutated. Every rule
 * is mutation-tested by name with exact counts, most
 * as the sole violation on the page. Findings must
 * carry path + rule + counts only — values, ids, and
 * link text never echoed.
 *
 * Limits: static markup only; no DOM, no CSS cascade,
 * JS-set focus state, runtime toggling, class-based
 * hiding, actual tab order, keyboard/screen-reader or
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
const fc = require(path.join(ROOT,
  "tools/focus-semantics-audit.js"));

const CLEAN_PAGE = "<!DOCTYPE html><html lang=\"en\">" +
  "<head><title>t</title></head><body>" +
  "<a class=\"skip-link\" href=\"#content\">" +
  "Skip to content</a>" +
  "<main id=\"content\" tabindex=\"-1\">" +
  "<button type=\"button\">Go</button></main>" +
  "</body></html>\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "avx-a130-"));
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
  try { return fc.auditTree(dir); }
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
    d.includes("focus-semantics/" + rule + ": " + count +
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
  assert.deepEqual(fc.auditPage(body).violations,
    [{ rule, count }], body);
}
function expectPageClean(body) {
  assert.deepEqual(fc.auditPage(body).violations, [],
    body);
}

test("A130 real tree: focus surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.fcPages, 21);
  assert.equal(s.fcElements, 3199);
  assert.equal(s.fcTabindexAttributes, 7);
  assert.equal(s.fcTabbable, 556);
  assert.equal(s.fcProgrammaticFocusable, 7);
  assert.equal(s.fcNativeInteractive, 582);
  assert.equal(s.fcAccesskeyAttributes, 0);
  assert.equal(s.fcAutofocusAttributes, 0);
  assert.equal(s.fcSkipLinks, 12);
  assert.equal(s.fcHiddenAttributes, 12);
  assert.equal(s.fcInertAttributes, 0);
  assert.equal(s.fcContenteditableAttributes, 0);
  assert.equal(s.fcForeignElements, 151);
  assert.equal(s.fcCustomElements, 0);
  assert.equal(s.fcKnownLegacy, 7);
  assert.deepEqual(Object.keys(fc.KNOWN_LEGACY).sort(), [
    "site/annexation/index.html",
    "site/disclosure/index.html",
    "site/faq/index.html",
    "site/gallery/index.html",
    "site/log/index.html",
    "site/projects/index.html",
    "site/story/index.html",
  ]);
  for (const rel of Object.keys(fc.KNOWN_LEGACY)) {
    assert.deepEqual(fc.KNOWN_LEGACY[rel],
      { "skip-link-target-not-focusable": 1 }, rel);
    const html = fs.readFileSync(
      path.join(ROOT, rel), "utf8");
    assert.ok(fc.KNOWN_LEGACY_MARKERS[rel].test(html),
      rel + " carries its pin marker");
  }
});

test("A130 clean shapes stay clean", () => {
  expectClean(auditFixture({}));
  /* Programmatic-focus target, roving tab, named
   * scroll region, interactive role, contenteditable,
   * unique accesskeys, single autofocus, closed-drawer
   * native focusables under hidden, hidden-until-found,
   * bare inert. */
  expectPageClean(
    "<main tabindex=\"-1\">x</main>" +
    "<div role=\"tablist\">" +
    "<button type=\"button\" role=\"tab\" " +
    "tabindex=\"-1\">T</button></div>" +
    "<div role=\"region\" aria-label=\"Log\" " +
    "tabindex=\"0\">x</div>" +
    "<div role=\"button\" tabindex=\"0\">B</div>" +
    "<div contenteditable=\"plaintext-only\">e</div>" +
    "<button type=\"button\" accesskey=\"a\">A</button>" +
    "<button type=\"button\" accesskey=\"b\">B</button>" +
    "<input type=\"search\" autofocus>" +
    "<section hidden aria-hidden=\"true\">" +
    "<button type=\"button\">drawer</button></section>" +
    "<div hidden=\"until-found\">x</div>" +
    "<div inert><button type=\"button\">i</button></div>" +
    "<a href=\"#content\">ordinary fragment</a>" +
    "<div id=\"content\" tabindex=\"-1\">c</div>");
  /* Skip link detected by text, first, focusable
   * target; class-based hiding is not judged. */
  expectPageClean(
    "<a class=\"sr-only focus:not-sr-only\" " +
    "href=\"#content\">Skip to content</a>" +
    "<main id=\"content\" tabindex=\"-1\">x</main>" +
    "<nav class=\"hidden lg:flex\">" +
    "<a href=\"/x\">x</a></nav>");
  /* Foreign content skipped; script strings are not
   * markup. */
  expectPageClean(
    "<svg tabindex=\"5\" aria-hidden=\"true\">" +
    "<a href=\"#x\">x</a></svg>" +
    "<script>var s = '<div tabindex=\"9\">';</script>");
});

test("A130 tabindex value rules", () => {
  expectOnly("<div tabindex=\"abc\">x</div>",
    "tabindex-invalid");
  expectOnly("<div tabindex=\"1.5\">x</div>",
    "tabindex-invalid");
  expectOnly("<div tabindex=\"\">x</div>",
    "tabindex-invalid");
  expectOnly("<div tabindex=\"2\">x</div>",
    "tabindex-positive");
  expectOnly("<button type=\"button\" tabindex=\"1\">" +
    "x</button>", "tabindex-positive");
  expectOnly("<div tabindex=\"-2\">x</div>",
    "tabindex-negative-excess");
  expectOnly("<button type=\"button\" tabindex=\"0\">" +
    "x</button>", "tabindex-redundant");
  expectOnly("<a href=\"/x\" tabindex=\"0\">x</a>",
    "tabindex-redundant");
  expectOnly("<button type=\"button\" disabled " +
    "tabindex=\"0\">x</button>", "tabindex-on-disabled");
  expectOnly("<button type=\"button\" disabled " +
    "tabindex=\"-1\">x</button>", "tabindex-on-disabled");
  /* Custom-element host tabindex is judged. */
  expectOnly("<my-widget tabindex=\"3\"></my-widget>",
    "tabindex-positive");
  expectOnly("<my-widget tabindex=\"0\"></my-widget>",
    "noninteractive-tab-stop");
});

test("A130 tab-order coherence rules", () => {
  expectOnly("<button type=\"button\" tabindex=\"-1\">" +
    "x</button>", "interactive-removed-from-tab-order");
  expectOnly("<a href=\"/x\" tabindex=\"-1\">x</a>",
    "interactive-removed-from-tab-order");
  expectOnly("<div contenteditable tabindex=\"-1\">x" +
    "</div>", "interactive-removed-from-tab-order");
  expectOnly("<div tabindex=\"0\">x</div>",
    "noninteractive-tab-stop");
  expectOnly("<span tabindex=\"0\">x</span>",
    "noninteractive-tab-stop");
  /* Exemptions: roving role, aria-hidden removal,
   * named region, interactive role. */
  expectPageClean(
    "<button type=\"button\" role=\"menuitem\" " +
    "tabindex=\"-1\">x</button>");
  /* tabindex=-1 inside aria-hidden on a native
   * control is aria-hidden-focus-intent's case, not
   * this rule's (checked below); with no tabindex at
   * all it is A126's surface, clean here. */
  expectPageClean(
    "<div aria-hidden=\"true\">" +
    "<button type=\"button\">x</button></div>");
});

test("A130 hidden / aria-hidden focus-intent rules", () => {
  expectOnly("<div hidden><div tabindex=\"0\">x</div>" +
    "</div>", "focus-intent-in-hidden-subtree");
  expectOnly("<div inert>" +
    "<button type=\"button\" accesskey=\"a\">x</button>" +
    "</div>", "focus-intent-in-hidden-subtree");
  expectOnly("<div style=\"display: none\">" +
    "<div tabindex=\"0\">x</div></div>",
    "focus-intent-in-hidden-subtree");
  expectOnly("<div style=\"visibility:hidden\">" +
    "<span accesskey=\"a\">x</span></div>",
    "focus-intent-in-hidden-subtree");
  /* Last declaration wins: re-shown inline is clean. */
  expectPageClean(
    "<div style=\"display:none; display:block\">" +
    "<div role=\"button\" tabindex=\"0\">x</div></div>");
  expectOnly("<div aria-hidden=\"true\">" +
    "<div tabindex=\"-1\">x</div></div>",
    "aria-hidden-focus-intent");
  expectOnly("<div aria-hidden=\"true\">" +
    "<div accesskey=\"a\">x</div></div>",
    "aria-hidden-focus-intent");
  /* Hidden + aria-hidden drawer: the hidden rule owns
   * it, the aria rule does not double-count. */
  expectOnly("<section hidden aria-hidden=\"true\">" +
    "<div tabindex=\"0\">x</div></section>",
    "focus-intent-in-hidden-subtree");
});

test("A130 accesskey rules", () => {
  expectOnly("<button type=\"button\" accesskey=\"\">x" +
    "</button>", "accesskey-invalid");
  expectOnly("<button type=\"button\" accesskey=\"ab\">" +
    "x</button>", "accesskey-invalid");
  expectOnly("<button type=\"button\" accesskey=\"a a\">" +
    "x</button>", "accesskey-invalid");
  expectOnly(
    "<button type=\"button\" accesskey=\"a\">x</button>" +
    "<button type=\"button\" accesskey=\"A\">y</button>",
    "accesskey-duplicate");
  expectOnly(
    "<button type=\"button\" accesskey=\"a\">x</button>" +
    "<button type=\"button\" accesskey=\"a\">y</button>" +
    "<button type=\"button\" accesskey=\"a\">z</button>",
    "accesskey-duplicate", 2);
  /* Multi-token fallback list with unique keys is
   * clean; a single code point beyond ASCII too. */
  expectPageClean(
    "<button type=\"button\" accesskey=\"a 1\">x</button>" +
    "<button type=\"button\" accesskey=\"é\">y</button>");
});

test("A130 autofocus rules (A122 split)", () => {
  /* Control + contenteditable: A122 sees one control,
   * A130 counts the excess. */
  expectOnly("<input type=\"search\" autofocus>" +
    "<div contenteditable autofocus>x</div>",
    "autofocus-duplicate");
  expectOnly("<div contenteditable autofocus>x</div>" +
    "<div contenteditable autofocus>y</div>",
    "autofocus-duplicate");
  /* Two controls are A122's excess, not repeated. */
  expectPageClean("<input type=\"search\" autofocus>" +
    "<button type=\"button\" autofocus>x</button>");
  expectOnly("<button type=\"button\" autofocus " +
    "disabled>x</button>", "autofocus-incoherent");
  expectOnly("<div hidden><input type=\"search\" " +
    "autofocus></div>", "autofocus-incoherent");
  expectOnly("<div style=\"display:none\">" +
    "<div contenteditable autofocus>x</div></div>",
    "autofocus-incoherent");
  /* Hidden input is A122's; inapplicable element is
   * A124's — neither repeated here. */
  expectPageClean("<input type=\"hidden\" autofocus>");
  expectPageClean("<div autofocus>x</div>");
});

test("A130 skip-link rules", () => {
  const target = "<main id=\"content\" " +
    "tabindex=\"-1\">x</main>";
  expectOnly("<a class=\"skip-link\" href=\"#nope\">" +
    "Skip to content</a>" + target,
    "skip-link-target-missing");
  expectOnly("<a class=\"skip-link\" href=\"#\">" +
    "Skip to content</a>" + target,
    "skip-link-target-missing");
  expectOnly("<a class=\"skip-link\" href=\"/elsewhere\">" +
    "Skip to content</a>" + target,
    "skip-link-target-missing");
  expectOnly("<a class=\"skip-link\" href=\"#content\">" +
    "Skip to content</a><div id=\"content\">x</div>",
    "skip-link-target-not-focusable");
  expectOnly("<button type=\"button\">nav</button>" +
    "<a class=\"skip-link\" href=\"#content\">" +
    "Skip to content</a>" + target,
    "skip-link-not-first");
  expectOnly("<a class=\"skip-link\" tabindex=\"-1\" " +
    "href=\"#content\">Skip to content</a>" + target,
    "skip-link-not-tabbable");
  expectOnly("<div hidden>" +
    "<a class=\"skip-link\" href=\"#content\">" +
    "Skip to content</a></div>" + target,
    "skip-link-not-tabbable");
  expectOnly("<a class=\"skip-link\" href=\"#content\">" +
    "Skip to content</a>" +
    "<a class=\"skip-link\" href=\"#content\">" +
    "Skip to content</a>" + target,
    "skip-link-duplicate");
  /* Percent-encoded fragment resolves to its id. */
  expectPageClean(
    "<a class=\"skip-link\" href=\"#con%74ent\">" +
    "Skip to content</a>" + target);
});

test("A130 contenteditable / hidden / inert values", () => {
  expectOnly("<div contenteditable=\"yes\">x</div>",
    "contenteditable-invalid");
  expectOnly("<div contenteditable=\"fals\">x</div>",
    "contenteditable-invalid");
  expectPageClean("<div contenteditable=\"false\">x" +
    "</div><div contenteditable=\"TRUE\">y</div>");
  expectOnly("<div hidden=\"false\">x</div>",
    "hidden-value-invalid");
  expectOnly("<div hidden=\"yes\">x</div>",
    "hidden-value-invalid");
  expectPageClean("<div hidden>x</div>" +
    "<div hidden=\"hidden\">y</div>" +
    "<div hidden=\"until-found\">z</div>");
  expectOnly("<div inert=\"false\">x</div>",
    "inert-value-invalid");
  expectPageClean("<div inert>x</div>" +
    "<div inert=\"inert\">y</div>");
});

test("A130 known-legacy pins are exact, marker-scoped", () => {
  const rel = "site/faq/index.html";
  const compiledShape = "<!DOCTYPE html><html><head>" +
    "<title>t</title></head><body>" +
    "<a href=\"#content\" class=\"sr-only " +
    "focus:not-sr-only\">Skip to content</a>" +
    "<div id=\"content\">x</div></body></html>\n";
  /* Marker + pinned defect: known-legacy, clean. */
  const pinned = auditFixture({ [rel]: compiledShape });
  expectClean(pinned);
  assert.equal(pinned.summary.fcKnownLegacy, 1);
  /* Marker + defect fixed: stale pin is a finding. */
  const fixed = auditFixture({ [rel]:
    compiledShape.replace("<div id=\"content\">",
      "<div id=\"content\" tabindex=\"-1\">") });
  expectRule(fixed, "skip-link-target-not-focusable", 0);
  /* Marker + defect grown: finding with the pin. */
  const grown = auditFixture({ [rel]:
    compiledShape.replace("</body>",
      "<div tabindex=\"2\">x</div></body>") });
  expectRule(grown, "tabindex-positive", 1);
  /* No marker at a pinned path: judged unpinned, so
   * the same defect is a finding there. */
  const shell = auditFixture({ [rel]:
    page("<a class=\"skip-link\" href=\"#content\">" +
      "Skip to content</a><div id=\"content\">x</div>")
      ["site/index.html"] });
  expectRule(shell, "skip-link-target-not-focusable", 1);
  assert.equal(shell.summary.fcKnownLegacy, 0);
});

test("A130 fixture tree + inventory fail closed", () => {
  expectRule(auditFixture(page(
    "<div tabindex=\"2\">x</div>")),
    "tabindex-positive", 1);
  const empty = auditFixture({ "site/index.html": null });
  assert.equal(empty.ok, false);
  assert.ok(details(empty).some((d) =>
    d.includes("focus-semantics/inventory")));
});

test("A130 findings never echo values", () => {
  const sentinel = "SENTINEL-a130-value";
  const result = auditFixture(page(
    "<a class=\"skip-link\" href=\"#" + sentinel + "\">" +
    "Skip " + sentinel + "</a>" +
    "<div tabindex=\"" + sentinel + "\" accesskey=\"" +
    sentinel + "\" id=\"" + sentinel + "\">x</div>"));
  assert.equal(result.ok, false);
  assert.ok(!JSON.stringify(result).includes(sentinel),
    "sentinel leaked: " + JSON.stringify(result));
});

test("A130 standalone CLI exit codes", () => {
  const clean = spawnSync(process.execPath,
    [path.join(ROOT, "tools/focus-semantics-audit.js")],
    { encoding: "utf8" });
  assert.equal(clean.status, 0, clean.stdout +
    clean.stderr);
  assert.ok(clean.stdout.includes(
    "focus-semantics-audit: PASS"));
  assert.ok(clean.stdout.includes(
    "known-legacy pinned occurrences: 7"));
  const dir = fixtureTree(page(
    "<div tabindex=\"2\">x</div>"));
  try {
    const dirty = spawnSync(process.execPath,
      [path.join(ROOT, "tools/focus-semantics-audit.js"),
        "--root", dir],
      { encoding: "utf8" });
    assert.equal(dirty.status, 1, dirty.stdout);
    assert.ok(dirty.stdout.includes(
      "focus-semantics/tabindex-positive: 1"));
    const usage = spawnSync(process.execPath,
      [path.join(ROOT, "tools/focus-semantics-audit.js"),
        "--bogus"],
      { encoding: "utf8" });
    assert.equal(usage.status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
