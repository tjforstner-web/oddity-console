"use strict";
/* A126 ARIA semantics audit — pins + mutation tests
 * for the release-gate check in tools/release-audit.js
 * (aria-semantics, rules in
 * tools/aria-semantics-audit.js).
 *
 * A87 judged native button/control naming routes and
 * left aria reference validity outside them out of
 * scope; A122 left aria-* semantics beyond A87 naming
 * out of scope; A124 counted aria-* attributes without
 * judging them, naming aria applicability a separate
 * surface. A126 owns that surface: unknown aria
 * attributes/roles fail closed, value grammars and
 * range coherence, abstract/redundant roles, non-global
 * aria applicability by effective role, naming-
 * prohibited roles, empty aria-label, dangling/empty
 * IDREF(S) references, focusable aria-hidden subtrees,
 * presentation conflicts, explicit widget roles missing
 * required properties/names/owned roles, and same-role
 * landmarks sharing one name. Custom-element aria and
 * SVG/MathML foreign content are counted, not judged.
 *
 * Real tree (aecc76c): 21 pages, 3199 elements, 262
 * aria attributes (11 distinct), 35 role attributes
 * (6 distinct roles), 70 references (8 dangling), 12
 * aria-hidden elements, 26 live regions, 135
 * landmarks, 151 foreign elements skipped, 0 custom
 * elements, 16 known-legacy pinned occurrences (seven
 * compiled dangling aria-controls, one research dialog
 * statically dangling aria-labelledby whose heading is
 * created at runtime, eight follow menus with
 * role="menu" and no menuitem children). Zero site/
 * bytes changed.
 *
 * Mutations run on temp fixture trees / auditPage
 * only; the real site/ is never mutated. Every rule is
 * mutation-tested by name with exact counts. Findings
 * must carry path + rule + counts only — values, ids
 * and labels never echoed.
 *
 * Limits: static markup only; no DOM, JS-set aria,
 * shadow DOM, keyboard/focus or screen-reader
 * behaviour, or runtime/physical-device behaviour
 * (owner item A8) proven. Same-model tests are not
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
const ar = require(path.join(ROOT,
  "tools/aria-semantics-audit.js"));

const CLEAN_PAGE = "<!DOCTYPE html><html lang=\"en\">" +
  "<head><title>t</title></head><body>" +
  "<nav aria-label=\"Primary\"><a href=\"/x\" " +
  "aria-current=\"page\">x</a></nav>" +
  "<button type=\"button\" aria-expanded=\"false\" " +
  "aria-controls=\"panel\">Menu</button>" +
  "<div id=\"panel\" role=\"menu\" aria-label=\"Menu\">" +
  "<a href=\"/y\" role=\"menuitem\">y</a></div>" +
  "<p role=\"status\" aria-live=\"polite\"></p>" +
  "</body></html>\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "avx-a126-"));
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
  try { return ar.auditTree(dir); }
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
    d.includes("aria-semantics/" + rule + ": " + count +
      " occurrence(s)")),
    rule + ": " + count + " in " +
    JSON.stringify(details(result)));
}
function expectClean(result) {
  assert.deepEqual(result.findings, [],
    "expected clean: " + JSON.stringify(details(result)));
  assert.equal(result.ok, true);
}

test("A126 real tree: aria surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.arPages, 21);
  assert.equal(s.arElements, 3199);
  assert.equal(s.arAriaAttributes, 262);
  assert.equal(s.arDistinctAriaAttributes, 11);
  assert.equal(s.arRoleAttributes, 35);
  assert.equal(s.arDistinctRoles, 6);
  assert.equal(s.arReferences, 70);
  assert.equal(s.arDanglingReferences, 8);
  assert.equal(s.arAriaHiddenElements, 12);
  assert.equal(s.arLiveRegions, 26);
  assert.equal(s.arLandmarks, 135);
  assert.equal(s.arForeignElements, 151);
  assert.equal(s.arCustomElements, 0);
  assert.equal(s.arKnownLegacy, 16);
  assert.deepEqual(result.findings.filter(
    (f) => f.check === "aria-semantics"), []);
  const standalone = ar.auditTree(ROOT);
  assert.equal(standalone.ok, true);
  assert.deepEqual(standalone.findings, []);
  assert.deepEqual(Object.keys(ar.KNOWN_LEGACY).sort(), [
    "site/404.html",
    "site/annexation/index.html",
    "site/disclosure.html",
    "site/disclosure/index.html",
    "site/faq.html",
    "site/faq/index.html",
    "site/gallery.html",
    "site/gallery/index.html",
    "site/log.html",
    "site/log/index.html",
    "site/projects.html",
    "site/projects/index.html",
    "site/research/index.html",
    "site/story.html",
    "site/story/index.html",
    "site/updates.html",
  ]);
  /* Every pinned page exists in the real tree and its
   * raw violations are exactly the pin. */
  for (const [rel, pins] of
      Object.entries(ar.KNOWN_LEGACY)) {
    const html = fs.readFileSync(path.join(ROOT, rel),
      "utf8");
    const { violations } = ar.auditPage(html);
    assert.deepEqual(violations,
      Object.entries(pins).map(([rule, count]) =>
        ({ rule, count })), rel);
    assert.ok(ar.KNOWN_LEGACY_MARKERS[rel].test(html),
      rel + " marker");
  }
});

test("A126 tables: shape and task-minimum entries", () => {
  assert.equal(ar.RULES.length, 17);
  assert.equal(ar.KNOWN_ARIA_ATTRIBUTES.size, 53);
  assert.equal(ar.KNOWN_ROLES.size, 85);
  assert.equal(ar.ABSTRACT_ROLES.size, 12);
  for (const name of ["aria-label", "aria-labelledby",
      "aria-hidden", "aria-live", "aria-expanded",
      "aria-haspopup", "aria-controls", "aria-current",
      "aria-pressed", "aria-describedby",
      "aria-relevant"])
    assert.ok(ar.KNOWN_ARIA_ATTRIBUTES.has(name), name);
  for (const role of ["status", "menu", "group",
      "note", "alert", "log"])
    assert.ok(ar.KNOWN_ROLES.has(role), role);
  assert.deepEqual(ar.ATTRIBUTE_ROLES["aria-pressed"],
    ["button"]);
  assert.ok(ar.ATTRIBUTE_ROLES["aria-expanded"]
    .includes("button"));
  assert.ok(!ar.ATTRIBUTE_ROLES["aria-expanded"]
    .includes("generic"));
  assert.ok(ar.GLOBAL_ARIA_ATTRIBUTES.has("aria-live"));
  assert.ok(!ar.GLOBAL_ARIA_ATTRIBUTES
    .has("aria-pressed"));
  assert.deepEqual(ar.REQUIRED_CHILDREN["menu"],
    ["group", "menuitem", "menuitemcheckbox",
      "menuitemradio"]);
  assert.deepEqual(ar.REQUIRED_PROPERTIES["switch"],
    ["aria-checked"]);
});

test("A126 unknown aria attributes and roles fail closed",
  () => {
    expectRule(auditFixture(page(
      "<div aria-frobnicate=\"x\"></div>")),
      "unknown-aria-attribute");
    /* Near-miss spellings are unknown, not the real
     * attribute. */
    expectRule(auditFixture(page(
      "<button type=\"button\" aria-lable=\"x\">x" +
      "</button>")), "unknown-aria-attribute");
    expectRule(auditFixture(page(
      "<div role=\"frobnicate\"></div>")),
      "unknown-role");
    expectRule(auditFixture(page(
      "<div role=\"\"></div>")), "unknown-role");
    /* A bogus fallback token fails even when a known
     * token follows it. */
    expectRule(auditFixture(page(
      "<div role=\"bogus button\">x</div>")),
      "unknown-role");
    for (const role of ["widget", "composite",
        "structure", "section", "landmark", "range"])
      expectRule(auditFixture(page(
        "<div role=\"" + role + "\"></div>")),
        "abstract-role");
  });

test("A126 value grammars", () => {
  const bad = [
    "<div aria-live=\"loud\"></div>",
    "<button type=\"button\" aria-expanded=\"yes\">x" +
      "</button>",
    "<button type=\"button\" aria-pressed=\"maybe\">x" +
      "</button>",
    "<div aria-hidden=\"1\"></div>",
    "<a href=\"/x\" aria-current=\"here\">x</a>",
    "<button type=\"button\" aria-haspopup=\"popup\">x" +
      "</button>",
    "<div aria-relevant=\"additions bogus\"></div>",
    "<div aria-relevant=\"all text\"></div>",
    "<div aria-dropeffect=\"none copy\"></div>",
    "<input type=\"text\" aria-invalid=\"wrong\">",
    "<h2 aria-level=\"0\">x</h2>",
    "<h2 aria-level=\"two\">x</h2>",
    "<div role=\"slider\" aria-label=\"s\" " +
      "aria-valuemin=\"0\" aria-valuemax=\"9\" " +
      "aria-valuenow=\"high\"></div>",
    "<div role=\"option\" aria-selected=\"mixed\">x" +
      "</div>",
    "<div aria-description=\"  \"></div>",
    "<div aria-roledescription=\"\"></div>",
    "<div role=\"tablist\" aria-orientation=\"diagonal\">" +
      "<button type=\"button\" role=\"tab\" " +
      "aria-selected=\"true\">t</button></div>",
  ];
  for (const body of bad)
    expectRule(auditFixture(page(body)),
      "aria-value-invalid", 1);
  /* Valid values, case-insensitively, stay clean. */
  expectClean(auditFixture(page(
    "<div aria-live=\"POLITE\" " +
    "aria-relevant=\"additions text\" aria-atomic=" +
    "\"true\"></div>" +
    "<button type=\"button\" aria-expanded=\"TRUE\" " +
    "aria-haspopup=\"menu\" aria-pressed=\"mixed\">x" +
    "</button>" +
    "<a href=\"/x\" aria-current=\"page\">x</a>" +
    "<span aria-current=\"true\">y</span>" +
    "<h2 aria-level=\"2\">h</h2>")));
});

test("A126 value range coherence", () => {
  expectRule(auditFixture(page(
    "<div role=\"slider\" aria-label=\"s\" " +
    "aria-valuemin=\"10\" aria-valuemax=\"9\" " +
    "aria-valuenow=\"10\"></div>")),
    "aria-value-range", 1);
  expectRule(auditFixture(page(
    "<div role=\"meter\" aria-label=\"m\" " +
    "aria-valuemin=\"0\" aria-valuemax=\"9\" " +
    "aria-valuenow=\"10\"></div>")),
    "aria-value-range", 1);
  expectClean(auditFixture(page(
    "<div role=\"slider\" aria-label=\"s\" " +
    "aria-valuemin=\"0\" aria-valuemax=\"9\" " +
    "aria-valuenow=\"9\"></div>")));
});

test("A126 redundant roles", () => {
  for (const body of [
    "<nav role=\"navigation\" aria-label=\"P\"></nav>",
    "<button type=\"button\" role=\"button\">x</button>",
    "<a href=\"/x\" role=\"link\">x</a>",
    "<ul role=\"list\"><li>x</li></ul>",
    "<main role=\"main\"></main>",
    "<h2 role=\"heading\">x</h2>",
    "<img src=\"x.png\" alt=\"x\" role=\"img\">",
  ])
    expectRule(auditFixture(page(body)),
      "redundant-role", 1);
  /* The A87 decorative marker is exempt. */
  expectClean(auditFixture(page(
    "<img src=\"x.png\" alt=\"\" role=\"presentation\">" +
    "<img src=\"y.png\" alt=\"\" aria-hidden=\"true\">")));
});

test("A126 non-global aria applicability by role", () => {
  const bad = [
    "<div aria-pressed=\"true\"></div>",
    "<a href=\"/x\" aria-pressed=\"true\">x</a>",
    "<div aria-checked=\"true\"></div>",
    "<div aria-expanded=\"false\"></div>",
    "<p aria-selected=\"true\">x</p>",
    "<div aria-sort=\"ascending\"></div>",
    "<div aria-valuenow=\"3\"></div>",
    "<div aria-level=\"2\"></div>",
    "<div aria-modal=\"true\"></div>",
    "<input type=\"checkbox\" aria-pressed=\"true\">",
    "<input type=\"text\" aria-checked=\"true\">",
    "<select aria-expanded=\"false\">" +
      "<option>x</option></select>",
  ];
  /* select is a combobox: aria-expanded applies, so
   * the last case is clean and checked separately. */
  for (const body of bad.slice(0, -1))
    expectRule(auditFixture(page(body)),
      "aria-attribute-inapplicable", 1);
  expectClean(auditFixture(page(bad[bad.length - 1])));
  expectClean(auditFixture(page(
    "<button type=\"button\" aria-pressed=\"false\" " +
    "aria-expanded=\"false\">x</button>" +
    "<input type=\"checkbox\" aria-checked=\"true\">" +
    "<input type=\"range\" aria-valuenow=\"3\" " +
    "aria-valuemin=\"0\" aria-valuemax=\"9\">" +
    "<table><tr><th aria-sort=\"ascending\">h</th>" +
    "</tr></table>" +
    "<div role=\"switch\" aria-checked=\"false\">" +
    "On</div>" +
    "<dialog aria-modal=\"true\" aria-label=\"d\">" +
    "</dialog>")));
});

test("A126 naming-prohibited and empty label", () => {
  for (const body of [
    "<div aria-label=\"x\"></div>",
    "<span aria-label=\"x\">y</span>",
    "<p aria-labelledby=\"h\">y</p><h2 id=\"h\">h</h2>",
    "<div role=\"paragraph\" aria-label=\"x\">y</div>",
  ])
    expectRule(auditFixture(page(body)),
      "naming-prohibited", 1);
  expectRule(auditFixture(page(
    "<button type=\"button\" aria-label=\"  \">x" +
    "</button>")), "aria-label-empty", 1);
  /* Named section/form landmarks and labelled widgets
   * are fine. */
  expectClean(auditFixture(page(
    "<section aria-label=\"Status\"></section>" +
    "<form aria-label=\"Search\"></form>" +
    "<div role=\"group\" aria-label=\"Flags\"></div>" +
    "<nav aria-label=\"Primary\"></nav>")));
});

test("A126 references resolve against page ids", () => {
  for (const attr of ["aria-labelledby",
      "aria-describedby", "aria-controls", "aria-owns",
      "aria-details", "aria-errormessage",
      "aria-flowto", "aria-activedescendant"])
    expectRule(auditFixture(page(
      "<button type=\"button\" " + attr +
      "=\"missing\">x</button>")),
      "aria-reference-dangling", 1);
  /* Count is per missing reference occurrence. */
  expectRule(auditFixture(page(
    "<div aria-describedby=\"a b\" id=\"a\"></div>")),
    "aria-reference-dangling", 1);
  expectRule(auditFixture(page(
    "<div aria-describedby=\"x x\"></div>")),
    "aria-reference-dangling", 2);
  for (const attr of ["aria-labelledby",
      "aria-controls", "aria-describedby"])
    expectRule(auditFixture(page(
      "<div " + attr + "=\"  \"></div>")),
      "aria-reference-empty", 1);
  /* Empty activedescendant means none: clean. */
  expectClean(auditFixture(page(
    "<div role=\"listbox\" aria-label=\"l\" " +
    "aria-activedescendant=\"\">" +
    "<div role=\"option\" aria-selected=\"true\">x" +
    "</div></div>" +
    "<section aria-labelledby=\"t\">" +
    "<h2 id=\"t\">t</h2></section>")));
});

test("A126 aria-hidden focusable subtrees", () => {
  for (const body of [
    "<div aria-hidden=\"true\"><a href=\"/x\">x</a>" +
      "</div>",
    "<button type=\"button\" aria-hidden=\"true\">x" +
      "</button>",
    "<div aria-hidden=\"true\">" +
      "<input type=\"text\"></div>",
    "<div aria-hidden=\"true\" tabindex=\"0\"></div>",
    "<div aria-hidden=\"true\">" +
      "<span contenteditable>x</span></div>",
  ])
    expectRule(auditFixture(page(body)),
      "aria-hidden-focusable", 1);
  /* Count is per focusable element. */
  expectRule(auditFixture(page(
    "<div aria-hidden=\"true\"><a href=\"/x\">x</a>" +
    "<button type=\"button\">y</button></div>")),
    "aria-hidden-focusable", 2);
  /* hidden/inert subtrees, disabled controls and
   * tabindex=-1 are not keyboard-focusable. */
  expectClean(auditFixture(page(
    "<section aria-hidden=\"true\" hidden>" +
    "<button type=\"button\">x</button></section>" +
    "<div aria-hidden=\"true\" inert>" +
    "<a href=\"/x\">x</a></div>" +
    "<div aria-hidden=\"true\">" +
    "<button type=\"button\" disabled>x</button>" +
    "<span tabindex=\"-1\">y</span>" +
    "<img src=\"x.png\" alt=\"\"></div>")));
});

test("A126 presentation conflicts", () => {
  for (const body of [
    "<button type=\"button\" role=\"presentation\">x" +
      "</button>",
    "<a href=\"/x\" role=\"none\">x</a>",
    "<div role=\"presentation\" aria-label=\"x\"></div>",
    "<div role=\"none\" tabindex=\"0\"></div>",
    "<ul role=\"presentation\"><li>x</li></ul>" +
      "<div role=\"presentation\" aria-live=\"polite\">" +
      "</div>",
  ])
    expectRule(auditFixture(page(body)),
      "presentation-conflict",
      body.includes("aria-live") ? 1 : 1);
  expectClean(auditFixture(page(
    "<div role=\"presentation\"><span>x</span></div>" +
    "<img src=\"x.png\" alt=\"\" role=\"none\" " +
    "aria-hidden=\"true\">")));
});

test("A126 explicit widget required properties", () => {
  for (const body of [
    "<div role=\"switch\">On</div>",
    "<div role=\"checkbox\">Agree</div>",
    "<div role=\"option\">x</div>",
    "<div role=\"tab\">t</div>",
    "<div role=\"slider\" aria-label=\"s\"></div>",
    "<div role=\"combobox\" aria-label=\"c\"></div>",
    "<div role=\"scrollbar\" aria-label=\"s\"></div>",
  ])
    expectRule(auditFixture(page(body)),
      "role-required-property", 1);
  /* Native elements carry the state natively. */
  expectClean(auditFixture(page(
    "<input type=\"checkbox\">" +
    "<select><option>x</option></select>" +
    "<input type=\"range\">" +
    "<div role=\"switch\" aria-checked=\"true\">On" +
    "</div>" +
    "<div role=\"combobox\" aria-label=\"c\" " +
    "aria-expanded=\"false\" aria-controls=\"lb\">" +
    "</div><div id=\"lb\" role=\"listbox\" " +
    "aria-label=\"l\"><div role=\"option\" " +
    "aria-selected=\"false\">x</div></div>")));
});

test("A126 explicit widget required names", () => {
  for (const body of [
    "<div role=\"button\"></div>",
    "<div role=\"link\"></div>",
    "<div role=\"img\"></div>",
    "<div role=\"slider\" aria-valuemin=\"0\" " +
      "aria-valuemax=\"9\" aria-valuenow=\"3\"></div>",
    "<div role=\"textbox\"></div>",
    "<div role=\"dialog\"></div>",
  ])
    expectRule(auditFixture(page(body)),
      "role-required-name", 1);
  expectClean(auditFixture(page(
    "<div role=\"button\">Go</div>" +
    "<div role=\"img\" aria-label=\"Chart\"></div>" +
    "<div role=\"textbox\" aria-labelledby=\"t\">" +
    "</div><span id=\"t\">Query</span>" +
    "<label>Query <span role=\"textbox\"></span>" +
    "</label>")));
});

test("A126 explicit container required children", () => {
  for (const body of [
    "<div role=\"menu\"><a href=\"/x\">x</a></div>",
    "<div role=\"listbox\" aria-label=\"l\"></div>",
    "<div role=\"tablist\"></div>",
    "<div role=\"tree\" aria-label=\"t\"></div>",
    "<div role=\"radiogroup\" aria-label=\"r\"></div>",
    "<div role=\"list\"><div>x</div></div>",
    "<div role=\"grid\" aria-label=\"g\"></div>",
  ])
    expectRule(auditFixture(page(body)),
      "role-required-children", 1);
  /* Owned roles count through wrappers; native
   * containers are not judged. */
  expectClean(auditFixture(page(
    "<div role=\"menu\"><div role=\"group\">" +
    "<a href=\"/x\" role=\"menuitem\">x</a></div></div>" +
    "<ul><li>x</li></ul>" +
    "<table><tr><td>x</td></tr></table>" +
    "<div role=\"tablist\">" +
    "<button type=\"button\" role=\"tab\" " +
    "aria-selected=\"true\">t</button></div>")));
});

test("A126 landmark label duplicates", () => {
  expectRule(auditFixture(page(
    "<nav aria-label=\"Primary\"></nav>" +
    "<nav aria-label=\"Primary\"></nav>")),
    "landmark-label-duplicate", 1);
  expectRule(auditFixture(page(
    "<section aria-labelledby=\"t\"></section>" +
    "<section aria-labelledby=\"t\"></section>" +
    "<h2 id=\"t\">Status</h2>")),
    "landmark-label-duplicate", 1);
  /* Distinct names, distinct roles, and hidden
   * duplicates are fine. */
  expectClean(auditFixture(page(
    "<nav aria-label=\"Primary\"></nav>" +
    "<nav aria-label=\"Breadcrumb\"></nav>" +
    "<nav aria-label=\"Primary\" hidden></nav>" +
    "<section aria-label=\"Primary\"></section>")));
});

test("A126 comprehensive clean aria markup", () => {
  expectClean(auditFixture(page(
    "<header><nav aria-label=\"Primary\">" +
    "<a href=\"/x\" aria-current=\"page\">x</a></nav>" +
    "<button type=\"button\" aria-expanded=\"false\" " +
    "aria-haspopup=\"true\" aria-controls=\"m\">" +
    "Follow</button>" +
    "<div id=\"m\" role=\"menu\" aria-label=\"Follow\">" +
    "<a href=\"/y\" role=\"menuitem\">y</a></div>" +
    "</header><main>" +
    "<section aria-labelledby=\"t\"><h1 id=\"t\">t</h1>" +
    "<p role=\"note\">n</p>" +
    "<div role=\"group\" aria-label=\"Flags\">" +
    "<button type=\"button\" aria-pressed=\"true\">a" +
    "</button></div>" +
    "<pre role=\"log\" aria-live=\"polite\" " +
    "aria-relevant=\"additions text\"></pre>" +
    "<p role=\"alert\"></p>" +
    "<span aria-hidden=\"true\">/</span>" +
    "<span aria-current=\"page\">here</span>" +
    "<img src=\"x.png\" alt=\"\" aria-hidden=\"true\">" +
    "</section></main><footer></footer>" +
    "<my-widget aria-frobnicate=\"1\" role=\"bogus\">" +
    "</my-widget>" +
    "<svg aria-label=\"icon\"><path d=\"M0\"/></svg>" +
    "<!-- <div aria-live=\"loud\"></div> -->" +
    "<script>var s = \"<div aria-live='loud'>\";" +
    "</script>")));
});

test("A126 known-legacy pins are exact and scoped", () => {
  const compiled = (inner) =>
    "<!DOCTYPE html><html><head><title>t</title>" +
    "<link rel=\"stylesheet\" data-precedence=\"default\">" +
    "</head><body>" + inner + "</body></html>\n";
  const dangling = "<button type=\"button\" " +
    "aria-expanded=\"false\" " +
    "aria-controls=\"site-search\">Search</button>";
  const pinned = auditFixture({
    "site/faq/index.html": compiled(dangling),
  });
  expectClean(pinned);
  assert.equal(pinned.summary.arKnownLegacy, 1);
  assert.equal(pinned.summary.arDanglingReferences, 1);
  /* Shrinkage: defect gone, pin stale. */
  const shrunk = auditFixture({
    "site/faq/index.html": compiled("<p>clean</p>"),
  });
  expectRule(shrunk, "aria-reference-dangling", 0);
  assert.ok(details(shrunk).some((d) =>
    d.includes("known-legacy pin is 1")), details(shrunk));
  /* Growth is a finding at the new count. */
  expectRule(auditFixture({
    "site/faq/index.html": compiled(dangling + dangling),
  }), "aria-reference-dangling", 2);
  /* A new class on the pinned page is not absorbed. */
  const newClass = auditFixture({
    "site/faq/index.html": compiled(dangling +
      "<div aria-live=\"loud\"></div>"),
  });
  expectRule(newClass, "aria-value-invalid", 1);
  assert.equal(newClass.summary.arKnownLegacy, 1);
  /* Markerless shell at the pinned path: no stale pin,
   * and the defect there is judged unpinned. */
  expectClean(auditFixture({
    "site/faq/index.html":
      "<!DOCTYPE html><html><head><title>t</title>" +
      "</head><body><p>shell</p></body></html>\n",
  }));
  expectRule(auditFixture({
    "site/faq/index.html": page(dangling)
      ["site/index.html"],
  }), "aria-reference-dangling", 1);
  /* Menu pin: exact, marker-scoped. */
  const menu = "<div class=\"follow-menu\" " +
    "role=\"menu\"><a href=\"/x\">x</a></div>";
  const menuPinned = auditFixture({
    "site/404.html":
      "<!DOCTYPE html><html><head><title>t</title>" +
      "</head><body>" + menu + "</body></html>\n",
  });
  expectClean(menuPinned);
  assert.equal(menuPinned.summary.arKnownLegacy, 1);
  expectRule(auditFixture(page(menu)),
    "role-required-children", 1);
  /* Research pin: marker is the sheet dialog. */
  const sheet = "<dialog id=\"sheet\" " +
    "aria-labelledby=\"sheet-title\"></dialog>";
  expectClean(auditFixture({
    "site/research/index.html":
      "<!DOCTYPE html><html><head><title>t</title>" +
      "</head><body>" + sheet + "</body></html>\n",
  }));
  expectRule(auditFixture(page(sheet)),
    "aria-reference-dangling", 1);
  /* applyKnownLegacy / formatDetail contract. */
  const applied = ar.applyKnownLegacy(
    "site/index.html",
    [{ rule: "unknown-role", count: 1 }]);
  assert.deepEqual(applied.findings,
    [{ rule: "unknown-role", count: 1 }]);
  assert.equal(applied.knownLegacy, 0);
  assert.equal(ar.formatDetail(
    { rule: "unknown-role", count: 2 }),
    "aria-semantics/unknown-role: 2 occurrence(s)");
});

test("A126 tokenizer contract: first wins, case, raw text",
  () => {
    expectRule(auditFixture(page(
      "<div aria-live=\"loud\" aria-live=\"polite\">" +
      "</div>")), "aria-value-invalid", 1);
    expectClean(auditFixture(page(
      "<div aria-live=\"polite\" aria-live=\"loud\">" +
      "</div>")));
    expectRule(auditFixture(page(
      "<DIV ARIA-LIVE=\"loud\"></DIV>")),
      "aria-value-invalid", 1);
    expectClean(auditFixture(page(
      "<textarea aria-label=\"t\">" +
      "<div aria-live=\"loud\"></div></textarea>")));
    const title = ar.auditPage(
      "<html><head><title><div aria-live=\"loud\">" +
      "</title></head><body></body></html>");
    assert.deepEqual(title.violations, []);
    /* Counts on a small page are exact. */
    const small = ar.auditPage(
      "<html lang=\"en\"><body>" +
      "<nav aria-label=\"P\"><a href=\"/x\" " +
      "aria-current=\"page\">x</a></nav>" +
      "<p role=\"status\" aria-live=\"polite\"></p>" +
      "<my-el aria-label=\"w\"></my-el>" +
      "<svg><path d=\"M0\"/></svg></body></html>");
    assert.deepEqual(small.violations, []);
    assert.equal(small.counts.elements, 6);
    assert.equal(small.counts.ariaAttributes, 3);
    assert.equal(small.counts.roleAttributes, 1);
    assert.equal(small.counts.liveRegions, 1);
    assert.equal(small.counts.landmarks, 1);
    assert.equal(small.counts.foreignElements, 2);
    assert.equal(small.counts.customElements, 1);
  });

test("A126 findings never echo values", () => {
  const sentinel = "SENTINEL-SECRET-VALUE";
  const result = auditFixture(page(
    "<div aria-live=\"" + sentinel + "\" " +
    "aria-frobnicate=\"" + sentinel + "\" " +
    "role=\"" + sentinel + "\"></div>" +
    "<button type=\"button\" aria-controls=\"" +
    sentinel + "\" aria-label=\"" + sentinel + "\">x" +
    "</button>" +
    "<nav aria-label=\"" + sentinel + "\"></nav>" +
    "<nav aria-label=\"" + sentinel + "\"></nav>"));
  assert.equal(result.ok, false);
  const blob = JSON.stringify(result.findings);
  assert.ok(!blob.includes(sentinel),
    "sentinel leaked into findings: " + blob);
  for (const finding of result.findings)
    assert.match(finding.detail,
      /^aria-semantics\/[a-z-]+: [0-9]+ occurrence\(s\)$/);
});

test("A126 inventory fails closed on an empty tree", () => {
  expectRule(auditFixture({ "site/index.html": null }),
    "inventory");
});

test("A126 CLI exit codes", () => {
  const clean = spawnSync(process.execPath,
    [path.join(ROOT, "tools/aria-semantics-audit.js"),
      "--root", ROOT], { encoding: "utf8" });
  assert.equal(clean.status, 0,
    clean.stdout + clean.stderr);
  assert.match(clean.stdout,
    /aria-semantics-audit: PASS/);
  const json = spawnSync(process.execPath,
    [path.join(ROOT, "tools/aria-semantics-audit.js"),
      "--root", ROOT, "--json"], { encoding: "utf8" });
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.equal(JSON.parse(json.stdout).summary.arPages,
    21);
  const dir = fixtureTree(page(
    "<div aria-live=\"loud\"></div>"));
  try {
    const bad = spawnSync(process.execPath,
      [path.join(ROOT, "tools/aria-semantics-audit.js"),
        "--root", dir], { encoding: "utf8" });
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.match(bad.stdout,
      /aria-semantics\/aria-value-invalid: 1 occurrence\(s\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const usage = spawnSync(process.execPath,
    [path.join(ROOT, "tools/aria-semantics-audit.js"),
      "--nope"], { encoding: "utf8" });
  assert.equal(usage.status, 2);
});
