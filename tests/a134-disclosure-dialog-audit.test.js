"use strict";
/* A134 disclosure/dialog semantics audit — pins +
 * mutation tests for the release-gate check in
 * tools/release-audit.js (disclosure-dialog, rules in
 * tools/disclosure-dialog-audit.js).
 *
 * A87 owns button/control naming and page-wide
 * duplicate ids, A100 tag balance, A122 the form
 * method value grammar, A124 whether disclosure
 * attributes apply, A126 aria grammars, redundant
 * roles, and dangling aria references, A130 focus
 * semantics. A134 owns the native disclosure/dialog
 * content model and invoker coherence: summary
 * parent/presence/multiplicity/position, empty
 * summary and interactive content inside summary,
 * empty details content, details/dialog open
 * boolean-value traps, exclusive-accordion name
 * groups, empty and unnamed dialogs, popover value
 * grammar and empty popovers, popovertarget/
 * popovertargetaction and command/commandfor
 * resolution, grammar, pairing, and target kind,
 * aria-expanded coherence with the native open
 * state, disclosure-family role coherence, and
 * dialog-method forms only inside a dialog.
 *
 * Real tree (363841e): 21 pages, 12 details, 12
 * summaries, 1 dialog, 1 open details, 0 popover/
 * invoker/command attributes, 1 known-legacy pinned
 * occurrence (the research sheet dialog is empty in
 * static markup and populated by script at runtime;
 * owner cleanup, zero site/ bytes changed). The
 * hand-written FAQ disclosures are clean; no compiled
 * legacy page carries disclosure markup.
 *
 * Mutations run on temp fixture trees / auditPage
 * only; the real site/ is never mutated. Every rule
 * is mutation-tested by name with exact counts, most
 * as the sole violation on the page. Findings must
 * carry path + rule + counts only — values, ids and
 * label text never echoed.
 *
 * Limits: static markup only; no DOM, JS-populated
 * shells, runtime open/popover/modal state, screen-
 * reader announcement, or runtime/physical-device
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
const dc = require(path.join(ROOT,
  "tools/disclosure-dialog-audit.js"));

const CLEAN_DISCLOSURE =
  "<details open name=\"faq\">" +
  "<summary aria-expanded=\"true\">Q1</summary>" +
  "<p>A1</p></details>" +
  "<details name=\"faq\"><summary>Q2</summary>" +
  "<p>A2</p></details>" +
  "<details><summary><h3>Q3</h3></summary>" +
  "<details><summary>nested</summary><p>n</p>" +
  "</details></details>" +
  "<dialog id=\"dlg\" aria-label=\"Sheet\">" +
  "<form method=\"dialog\">" +
  "<button type=\"submit\">Close</button></form>" +
  "</dialog>" +
  "<button type=\"button\" commandfor=\"dlg\" " +
  "command=\"show-modal\">Open</button>" +
  "<div id=\"pop\" popover=\"auto\">" +
  "<p>Pop</p></div>" +
  "<button type=\"button\" popovertarget=\"pop\" " +
  "popovertargetaction=\"toggle\">Toggle</button>";
const CLEAN_PAGE = "<!DOCTYPE html><html lang=\"en\">" +
  "<head><title>t</title></head><body>" +
  CLEAN_DISCLOSURE + "</body></html>\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "avx-a134-"));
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
  try { return dc.auditTree(dir); }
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
    d.includes("disclosure-dialog/" + rule + ": " +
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
  assert.deepEqual(dc.auditPage(body).violations,
    [{ rule, count }], body);
}
function expectPageClean(body) {
  assert.deepEqual(dc.auditPage(body).violations, [],
    body);
}

test("A134 real tree: disclosure surface pinned, clean",
  () => {
    const result = audit(ROOT);
    assert.equal(result.ok, true,
      "release gate must pass; findings: " +
      JSON.stringify(result.findings));
    const s = result.summary;
    assert.equal(s.dcPages, 21);
    assert.equal(s.dcElements, 3199);
    assert.equal(s.dcDetails, 12);
    assert.equal(s.dcSummaries, 12);
    assert.equal(s.dcDialogs, 1);
    assert.equal(s.dcPopovers, 0);
    assert.equal(s.dcOpenDetails, 1);
    assert.equal(s.dcOpenDialogs, 0);
    assert.equal(s.dcNamedDetails, 0);
    assert.equal(s.dcNameGroups, 0);
    assert.equal(s.dcPopovertargetInvokers, 0);
    assert.equal(s.dcPopovertargetactionAttributes, 0);
    assert.equal(s.dcCommandInvokers, 0);
    assert.equal(s.dcCommandforAttributes, 0);
    assert.equal(s.dcAriaExpandedSummaries, 0);
    assert.equal(s.dcDialogFormMethods, 0);
    assert.equal(s.dcRoleDialog, 0);
    assert.equal(s.dcForeignElements, 151);
    assert.equal(s.dcCustomElements, 0);
    assert.equal(s.dcKnownLegacy, 1);
    assert.deepEqual(result.findings.filter(
      (f) => f.check === "disclosure-dialog"), []);
    const standalone = dc.auditTree(ROOT);
    assert.equal(standalone.ok, true);
    assert.deepEqual(standalone.findings, []);
    assert.deepEqual(Object.keys(dc.KNOWN_LEGACY),
      ["site/research/index.html"]);
    /* The pinned page exists in the real tree and its
     * raw violations are exactly the pin. */
    for (const [rel, pins] of
        Object.entries(dc.KNOWN_LEGACY)) {
      const html = fs.readFileSync(path.join(ROOT, rel),
        "utf8");
      const { violations } = dc.auditPage(html);
      assert.deepEqual(violations,
        Object.entries(pins).map(([rule, count]) =>
          ({ rule, count })), rel);
      assert.ok(dc.KNOWN_LEGACY_MARKERS[rel].test(html),
        rel + " marker");
    }
    /* The hand-written FAQ disclosures are clean
     * unpinned, and no compiled legacy page carries
     * disclosure markup at all. */
    for (const rel of ["site/faq.html",
        "site/faq/index.html", "site/index.html",
        "site/disclosure/index.html"]) {
      const html = fs.readFileSync(path.join(ROOT, rel),
        "utf8");
      assert.deepEqual(dc.auditPage(html).violations, [],
        rel);
    }
  });

test("A134 rule table shape", () => {
  assert.equal(dc.RULES.length, 27);
  assert.equal(new Set(dc.RULES).size, 27);
  assert.deepEqual([...dc.POPOVER_VALUES].sort(),
    ["", "auto", "hint", "manual"]);
  assert.deepEqual([...dc.POPOVERTARGET_ACTIONS].sort(),
    ["hide", "show", "toggle"]);
  assert.deepEqual([...dc.KNOWN_COMMANDS].sort(),
    ["close", "hide-popover", "request-close",
      "show-modal", "show-popover", "toggle-popover"]);
});

test("A134 clean disclosures stay clean", () => {
  expectPageClean(CLEAN_DISCLOSURE);
  /* Script/template children may precede the summary;
   * a template fragment summary has no parent
   * context. */
  expectPageClean(
    "<details><script>var x = 1;</script>" +
    "<template><p>t</p></template>" +
    "<summary>Q</summary><p>A</p></details>");
  expectPageClean("<template><summary>Q</summary>" +
    "</template>");
  /* Heading content in summary, an image-alt summary,
   * and an aria-labelled summary are named. */
  expectPageClean(
    "<details><summary><h2>Q</h2></summary><p>A</p>" +
    "</details>" +
    "<details><summary><img src=\"a.png\" alt=\"Q\">" +
    "</summary><p>A</p></details>" +
    "<details><summary aria-label=\"Q\"></summary>" +
    "<p>A</p></details>");
  /* A non-link anchor and a plain span in summary are
   * not interactive content. */
  expectPageClean(
    "<details><summary><a>Q</a> <span>more</span>" +
    "</summary><p>A</p></details>");
  /* Content that is only an image, a form control, or
   * bare text fills details/dialog/popover shells. */
  expectPageClean(
    "<details><summary>Q</summary>" +
    "<img src=\"a.png\" alt=\"A\"></details>" +
    "<dialog aria-labelledby=\"t\">" +
    "<h2 id=\"t\">T</h2></dialog>" +
    "<div popover><input type=\"text\" " +
    "aria-label=\"x\"></div>");
  /* open="open", popover keywords in any case, an
   * empty popover value, and a custom command. */
  expectPageClean(
    "<details open=\"OPEN\"><summary>Q</summary>" +
    "<p>A</p></details>" +
    "<dialog open aria-label=\"D\"><p>x</p></dialog>" +
    "<div id=\"p1\" popover>x</div>" +
    "<div id=\"p2\" popover=\"MANUAL\">x</div>" +
    "<div id=\"p3\" popover=\"hint\">x</div>" +
    "<button type=\"button\" commandfor=\"p2\" " +
    "command=\"--custom-thing\">Go</button>");
  /* Redundant native roles are A126's finding, not
   * incoherence here; role=dialog on a popover is a
   * legitimate pattern. */
  expectPageClean(
    "<details role=\"group\">" +
    "<summary role=\"button\">Q</summary><p>A</p>" +
    "</details>" +
    "<div popover role=\"dialog\" aria-label=\"D\">" +
    "<p>x</p></div>");
  /* aria-expanded agreeing with the open state, and
   * a grammar failure left to A126. */
  expectPageClean(
    "<details><summary aria-expanded=\"false\">Q" +
    "</summary><p>A</p></details>" +
    "<details open><summary aria-expanded=\"yes\">Q" +
    "</summary><p>A</p></details>");
  /* One open member per name group; distinct groups
   * may each hold one. */
  expectPageClean(
    "<details open name=\"a\"><summary>1</summary>" +
    "<p>x</p></details>" +
    "<details name=\"a\"><summary>2</summary>" +
    "<p>x</p></details>" +
    "<details open name=\"b\"><summary>3</summary>" +
    "<p>x</p></details>");
});

test("A134 summary and details structure mutations",
  () => {
    expectOnly("<div><summary>Q</summary></div>",
      "summary-parent-invalid");
    expectOnly(
      "<div><summary>Q</summary><summary>R</summary>" +
      "</div>", "summary-parent-invalid", 2);
    expectOnly("<details><p>A</p></details>",
      "details-summary-missing");
    expectOnly(
      "<details><summary>Q</summary>" +
      "<summary>R</summary><p>A</p></details>",
      "details-summary-multiple");
    expectOnly(
      "<details><summary>Q</summary>" +
      "<summary>R</summary><summary>S</summary>" +
      "<p>A</p></details>",
      "details-summary-multiple", 2);
    expectOnly(
      "<details><p>A</p><summary>Q</summary></details>",
      "details-summary-position");
    expectOnly(
      "<details><summary></summary><p>A</p></details>",
      "summary-empty");
    expectOnly(
      "<details><summary> </summary><p>A</p></details>",
      "summary-empty");
    /* An empty shell element does not name a summary. */
    expectOnly(
      "<details><summary><span></span></summary>" +
      "<p>A</p></details>", "summary-empty");
    expectOnly(
      "<details><summary>Q " +
      "<a href=\"x.html\">link</a></summary>" +
      "<p>A</p></details>",
      "summary-interactive-content");
    expectOnly(
      "<details><summary>Q <button type=\"button\">" +
      "b</button> <input type=\"text\" " +
      "aria-label=\"x\"></summary><p>A</p></details>",
      "summary-interactive-content", 2);
    /* A nested details inside summary is interactive
     * content; its own summary is well-parented. */
    expectOnly(
      "<details><summary>Q<details>" +
      "<summary>n</summary><p>x</p></details>" +
      "</summary><p>A</p></details>",
      "summary-interactive-content");
    expectOnly(
      "<details><summary>Q</summary></details>",
      "details-content-empty");
    /* An empty shell element does not fill details. */
    expectOnly(
      "<details><summary>Q</summary><div></div>" +
      "</details>", "details-content-empty");
    expectOnly(
      "<details><summary>Q</summary>" +
      "<script>var x = 1;</script></details>",
      "details-content-empty");
  });

test("A134 open and name-group mutations", () => {
  for (const open of ["false", "yes", "1"])
    expectOnly(
      "<details open=\"" + open + "\">" +
      "<summary>Q</summary><p>A</p></details>",
      "details-open-invalid");
  expectPageClean(
    "<details open=\"open\"><summary>Q</summary>" +
    "<p>A</p></details>");
  for (const name of ["", " "])
    expectOnly(
      "<details name=\"" + name + "\">" +
      "<summary>Q</summary><p>A</p></details>",
      "details-name-empty");
  const member = (open) =>
    "<details" + (open ? " open" : "") +
    " name=\"faq\"><summary>Q</summary><p>A</p>" +
    "</details>";
  expectOnly(member(true) + member(true),
    "details-name-multiple-open");
  expectOnly(member(true) + member(true) + member(true),
    "details-name-multiple-open", 2);
  expectPageClean(member(true) + member(false));
  /* open presence counts for the group whatever its
   * value: the boolean trap is its own finding. */
  assert.deepEqual(
    dc.auditPage(member(true) +
      "<details open=\"false\" name=\"faq\">" +
      "<summary>Q</summary><p>A</p></details>")
      .violations,
    [{ rule: "details-open-invalid", count: 1 },
     { rule: "details-name-multiple-open", count: 1 }]);
});

test("A134 dialog mutations", () => {
  expectOnly("<dialog aria-label=\"D\"></dialog>",
    "dialog-empty");
  /* An empty shell element does not fill a dialog. */
  expectOnly(
    "<dialog aria-label=\"D\"><div></div></dialog>",
    "dialog-empty");
  expectOnly(
    "<dialog aria-label=\"D\">" +
    "<template><p>x</p></template></dialog>",
    "dialog-empty");
  expectOnly("<dialog><p>x</p></dialog>",
    "dialog-name-missing");
  /* Title alone does not name a dialog, as in A87. */
  expectOnly(
    "<dialog title=\"D\"><p>x</p></dialog>",
    "dialog-name-missing");
  /* A labelledby reference counts here; whether its
   * target exists is A126's surface. */
  expectPageClean(
    "<dialog aria-labelledby=\"missing\"><p>x</p>" +
    "</dialog>");
  for (const open of ["false", "yes", "1"])
    expectOnly(
      "<dialog open=\"" + open + "\" " +
      "aria-label=\"D\"><p>x</p></dialog>",
      "dialog-open-invalid");
});

test("A134 popover and invoker mutations", () => {
  for (const value of ["bogus", " auto", "auto "])
    expectOnly(
      "<div popover=\"" + value + "\">x</div>",
      "popover-value-invalid");
  expectOnly("<div popover></div>", "popover-empty");
  expectOnly("<div popover=\"manual\"><div></div></div>",
    "popover-empty");
  expectOnly(
    "<button type=\"button\" popovertarget=\"nope\">" +
    "Go</button>", "popovertarget-unresolved");
  expectOnly(
    "<button type=\"button\" popovertarget=\"\">" +
    "Go</button>", "popovertarget-unresolved");
  expectOnly(
    "<div id=\"t\">x</div>" +
    "<button type=\"button\" popovertarget=\"t\">" +
    "Go</button>", "popovertarget-not-popover");
  /* Duplicate ids resolve to the first element, as
   * in browsers; the duplication is A87's finding. */
  expectPageClean(
    "<div id=\"t\" popover>x</div><div id=\"t\">y</div>" +
    "<button type=\"button\" popovertarget=\"t\">" +
    "Go</button>");
  expectOnly(
    "<div id=\"t\">x</div><div id=\"t\" popover>y</div>" +
    "<button type=\"button\" popovertarget=\"t\">" +
    "Go</button>", "popovertarget-not-popover");
  for (const action of ["bogus", "", " toggle"])
    expectOnly(
      "<div id=\"t\" popover>x</div>" +
      "<button type=\"button\" popovertarget=\"t\" " +
      "popovertargetaction=\"" + action + "\">Go" +
      "</button>", "popovertargetaction-invalid");
  expectPageClean(
    "<div id=\"t\" popover>x</div>" +
    "<button type=\"button\" popovertarget=\"t\" " +
    "popovertargetaction=\"SHOW\">Go</button>");
  expectOnly(
    "<button type=\"button\" " +
    "popovertargetaction=\"show\">Go</button>",
    "popovertargetaction-without-target");
});

test("A134 command invoker mutations", () => {
  expectOnly(
    "<button type=\"button\" commandfor=\"nope\" " +
    "command=\"show-modal\">Go</button>",
    "commandfor-unresolved");
  expectOnly(
    "<button type=\"button\" commandfor=\"\" " +
    "command=\"close\">Go</button>",
    "commandfor-unresolved");
  for (const command of ["bogus", "", "--", "show"])
    expectOnly(
      "<dialog id=\"d\" aria-label=\"D\"><p>x</p>" +
      "</dialog>" +
      "<button type=\"button\" commandfor=\"d\" " +
      "command=\"" + command + "\">Go</button>",
      "command-value-invalid");
  expectOnly(
    "<div id=\"t\">x</div>" +
    "<button type=\"button\" commandfor=\"t\" " +
    "command=\"show-modal\">Go</button>",
    "command-target-mismatch");
  expectOnly(
    "<dialog id=\"d\" aria-label=\"D\"><p>x</p>" +
    "</dialog>" +
    "<button type=\"button\" commandfor=\"d\" " +
    "command=\"toggle-popover\">Go</button>",
    "command-target-mismatch");
  /* A dialog carrying popover is a popover target. */
  expectPageClean(
    "<dialog id=\"d\" popover aria-label=\"D\">" +
    "<p>x</p></dialog>" +
    "<button type=\"button\" commandfor=\"d\" " +
    "command=\"show-popover\">Go</button>" +
    "<button type=\"button\" commandfor=\"d\" " +
    "command=\"close\">Go</button>");
  expectOnly(
    "<button type=\"button\" command=\"show-modal\">" +
    "Go</button>", "command-without-target");
  expectOnly(
    "<dialog id=\"d\" aria-label=\"D\"><p>x</p>" +
    "</dialog>" +
    "<button type=\"button\" commandfor=\"d\">Go" +
    "</button>", "commandfor-without-command");
});

test("A134 aria-expanded, role, and form-method " +
  "mutations", () => {
    expectOnly(
      "<details open>" +
      "<summary aria-expanded=\"false\">Q</summary>" +
      "<p>A</p></details>", "aria-expanded-mismatch");
    expectOnly(
      "<details>" +
      "<summary aria-expanded=\"true\">Q</summary>" +
      "<p>A</p></details>", "aria-expanded-mismatch");
    expectOnly(
      "<details role=\"dialog\"><summary>Q</summary>" +
      "<p>A</p></details>",
      "disclosure-role-incoherent");
    expectOnly(
      "<details><summary role=\"alertdialog\">Q" +
      "</summary><p>A</p></details>",
      "disclosure-role-incoherent");
    expectOnly(
      "<details role=\"button\"><summary>Q</summary>" +
      "<p>A</p></details>",
      "disclosure-role-incoherent");
    expectOnly(
      "<dialog role=\"button\" aria-label=\"D\">" +
      "<p>x</p></dialog>",
      "disclosure-role-incoherent");
    expectOnly(
      "<details><summary role=\"group\">Q</summary>" +
      "<p>A</p></details>",
      "disclosure-role-incoherent");
    expectOnly(
      "<dialog role=\"group\" aria-label=\"D\">" +
      "<p>x</p></dialog>",
      "disclosure-role-incoherent");
    /* Fallback role list: first recognized token
     * wins. */
    expectPageClean(
      "<details role=\"bogus group\">" +
      "<summary>Q</summary><p>A</p></details>");
    expectOnly(
      "<form method=\"dialog\">" +
      "<button type=\"submit\">Close</button></form>",
      "form-method-dialog-outside-dialog");
    expectOnly(
      "<form><button type=\"submit\" " +
      "formmethod=\"DIALOG\">Close</button></form>",
      "form-method-dialog-outside-dialog");
    expectPageClean(
      "<dialog aria-label=\"D\">" +
      "<form method=\"dialog\">" +
      "<button type=\"submit\" " +
      "formmethod=\"dialog\">Close</button></form>" +
      "</dialog>");
    /* A get/post form outside a dialog is ordinary. */
    expectPageClean(
      "<form method=\"post\">" +
      "<button type=\"submit\">Send</button></form>");
  });

test("A134 known-legacy pins are exact and scoped",
  () => {
    const pinnedPage = "<!DOCTYPE html><html><head>" +
      "<title>t</title></head><body>" +
      "<dialog id=\"sheet\" class=\"avx-sheet\" " +
      "aria-labelledby=\"sheet-title\"></dialog>" +
      "</body></html>\n";
    const atPin = auditFixture({
      "site/research/index.html": pinnedPage });
    expectClean(atPin);
    assert.equal(atPin.summary.dcKnownLegacy, 1);
    /* The same defect at an unpinned path fails. */
    expectRule(auditFixture(page(
      "<dialog id=\"sheet\" aria-label=\"D\"></dialog>")),
      "dialog-empty", 1);
    /* A markerless page at the pinned path is judged
     * unpinned: the defect cannot hide there. */
    expectRule(auditFixture({
      "site/research/index.html":
        pinnedPage.replace(" id=\"sheet\"", ""),
    }), "dialog-empty", 1);
    /* Growth under the marker is a finding. */
    expectRule(auditFixture({
      "site/research/index.html": pinnedPage.replace(
        "</body>",
        "<dialog aria-label=\"D\"></dialog></body>"),
    }), "dialog-empty", 2);
    /* Filling the dialog under the marker makes the
     * pin stale, which is also a finding. */
    expectRule(auditFixture({
      "site/research/index.html": pinnedPage.replace(
        "></dialog>", "><p>x</p></dialog>"),
    }), "dialog-empty", 0);
    /* applyKnownLegacy / formatDetail contract. */
    const applied = dc.applyKnownLegacy(
      "site/index.html",
      [{ rule: "dialog-empty", count: 1 }]);
    assert.deepEqual(applied.findings,
      [{ rule: "dialog-empty", count: 1 }]);
    assert.equal(applied.knownLegacy, 0);
    assert.equal(dc.formatDetail(
      { rule: "dialog-empty", count: 2 }),
      "disclosure-dialog/dialog-empty: " +
      "2 occurrence(s)");
  });

test("A134 tokenizer contract: case, foreign and raw " +
  "text", () => {
    expectPageClean(
      "<DETAILS OPEN><SUMMARY>Q</SUMMARY><P>A</P>" +
      "</DETAILS>" +
      "<DIALOG ARIA-LABEL=\"D\"><P>x</P></DIALOG>");
    /* First attribute wins, as in browsers. */
    expectOnly(
      "<details open=\"false\" open><summary>Q" +
      "</summary><p>A</p></details>",
      "details-open-invalid");
    expectPageClean(
      "<details open open=\"false\"><summary>Q" +
      "</summary><p>A</p></details>");
    /* Script strings and textarea content are not
     * markup; SVG foreign content is skipped. */
    expectPageClean(CLEAN_DISCLOSURE +
      "<script>var s = '<details><summary>Q</summary>" +
      "</details>';</script>" +
      "<textarea aria-label=\"t\"><summary>Q</summary>" +
      "</textarea>" +
      "<svg><summary>Q</summary></svg>");
    /* Custom-element attributes are counted, not
     * judged; a custom element can be an invoker
     * target. */
    expectPageClean(
      "<my-el id=\"t\" popover></my-el>" +
      "<button type=\"button\" popovertarget=\"t\">" +
      "Go</button>");
    /* Counts on a small page are exact. */
    const small = dc.auditPage(
      "<html lang=\"en\"><body>" + CLEAN_DISCLOSURE +
      "<my-el></my-el><svg><path d=\"M0\"/></svg>" +
      "</body></html>");
    assert.deepEqual(small.violations, []);
    assert.equal(small.counts.details, 4);
    assert.equal(small.counts.summaries, 4);
    assert.equal(small.counts.dialogs, 1);
    assert.equal(small.counts.popovers, 1);
    assert.equal(small.counts.openDetails, 1);
    assert.equal(small.counts.openDialogs, 0);
    assert.equal(small.counts.namedDetails, 2);
    assert.equal(small.counts.nameGroups, 1);
    assert.equal(small.counts.popovertargetInvokers, 1);
    assert.equal(
      small.counts.popovertargetactionAttributes, 1);
    assert.equal(small.counts.commandInvokers, 1);
    assert.equal(small.counts.commandforAttributes, 1);
    assert.equal(small.counts.ariaExpandedSummaries, 1);
    assert.equal(small.counts.dialogFormMethods, 1);
    assert.equal(small.counts.roleDialog, 0);
    assert.equal(small.counts.foreignElements, 2);
    assert.equal(small.counts.customElements, 1);
  });

test("A134 findings never echo values", () => {
  const sentinel = "SENTINEL-SECRET-VALUE";
  const result = auditFixture(page(
    "<details open=\"" + sentinel + "\" name=\"" +
    sentinel + "\"><summary>" + sentinel +
    "</summary><p>" + sentinel + "</p></details>" +
    "<details open name=\"" + sentinel + "\">" +
    "<summary>" + sentinel + "</summary><p>x</p>" +
    "</details>" +
    "<dialog id=\"" + sentinel + "\"></dialog>" +
    "<div popover=\"" + sentinel + "\">" + sentinel +
    "</div>" +
    "<button type=\"button\" popovertarget=\"" +
    sentinel + "\" popovertargetaction=\"" + sentinel +
    "\">" + sentinel + "</button>" +
    "<button type=\"button\" commandfor=\"" + sentinel +
    "\" command=\"" + sentinel + "\">" + sentinel +
    "</button>"));
  assert.equal(result.ok, false);
  const blob = JSON.stringify(result.findings);
  assert.ok(!blob.includes(sentinel),
    "sentinel leaked into findings: " + blob);
  for (const finding of result.findings)
    assert.match(finding.detail,
      /^disclosure-dialog\/[a-z-]+: [0-9]+ occurrence\(s\)$/);
});

test("A134 inventory fails closed on an empty tree", () => {
  expectRule(auditFixture({ "site/index.html": null }),
    "inventory");
});

test("A134 CLI exit codes", () => {
  const clean = spawnSync(process.execPath,
    [path.join(ROOT, "tools/disclosure-dialog-audit.js"),
      "--root", ROOT], { encoding: "utf8" });
  assert.equal(clean.status, 0,
    clean.stdout + clean.stderr);
  assert.match(clean.stdout,
    /disclosure-dialog-audit: PASS/);
  const json = spawnSync(process.execPath,
    [path.join(ROOT, "tools/disclosure-dialog-audit.js"),
      "--root", ROOT, "--json"], { encoding: "utf8" });
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.equal(JSON.parse(json.stdout).summary.dcPages,
    21);
  const dir = fixtureTree(page(
    "<details><p>A</p></details>"));
  try {
    const bad = spawnSync(process.execPath,
      [path.join(ROOT,
        "tools/disclosure-dialog-audit.js"),
        "--root", dir], { encoding: "utf8" });
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.match(bad.stdout,
      /disclosure-dialog\/details-summary-missing: 1 occurrence\(s\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const usage = spawnSync(process.execPath,
    [path.join(ROOT, "tools/disclosure-dialog-audit.js"),
      "--nope"], { encoding: "utf8" });
  assert.equal(usage.status, 2);
});
