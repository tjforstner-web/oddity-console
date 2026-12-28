"use strict";
/* A124 attribute-applicability audit — pins + mutation
 * tests for the release-gate check in
 * tools/release-audit.js (attribute-applicability,
 * rules in tools/attribute-applicability-audit.js).
 *
 * A122 judged form-control semantics and attribute
 * values where they apply, leaving general attribute
 * applicability out of scope and noting
 * autocomplete="off" on five <button> elements and one
 * <pre> where browsers ignore it. A124 owns whether an
 * attribute applies to that element (or input type
 * state) at all, plus unknown-attribute fail-closed
 * classification. Global/data/aria attributes and
 * custom-element attributes are counted, not judged;
 * SVG/MathML foreign content is skipped.
 *
 * Real tree (b5af5f3): 21 pages, 3200 elements, 4184
 * attributes (67 distinct, 2124 applicability-checked,
 * 1721 global, 77 data-*, 262 aria-*, 0 on*, 0
 * custom-element), 151 foreign elements skipped, 6
 * inapplicable attributes — exactly the pinned
 * autocomplete cases on the intelligence page — and 0
 * unknown attributes. Zero site/ bytes changed.
 *
 * Mutations run on temp fixture trees / auditPage
 * only; the real site/ is never mutated. Every one of
 * the 114 rules is mutation-tested by name with exact
 * counts. Findings must carry path + rule + counts
 * only — attribute values never echoed.
 *
 * Limits: static markup only; no DOM, JS-set
 * attributes, custom-element semantics, or
 * runtime/physical-device behaviour (owner item A8)
 * proven. Same-model tests are not independent
 * verification. Rating stays 3.8/5. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const { audit } = require(path.join(ROOT, "tools/release-audit.js"));
const aa = require(path.join(ROOT,
  "tools/attribute-applicability-audit.js"));

const CLEAN_PAGE = "<!DOCTYPE html><html lang=\"en\">" +
  "<head><title>t</title></head><body>" +
  "<a href=\"/x\" rel=\"noopener\">x</a>" +
  "<form autocomplete=\"off\">" +
  "<input type=\"search\" autocomplete=\"off\" " +
  "placeholder=\"q\"></form>" +
  "</body></html>\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a124-"));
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
  try { return aa.auditTree(dir); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const page = (body) => ({
  "site/index.html": "<!DOCTYPE html><html><head><title>t" +
    "</title></head><body>" + body + "</body></html>\n",
});
const details = (result) =>
  result.findings.map((f) => f.path + " " + f.detail);
function expectRule(result, rule, count = 1) {
  assert.equal(result.ok, false,
    "expected failure for " + rule);
  assert.ok(details(result).some((d) =>
    d.includes("attribute-applicability/" + rule + ": " +
      count + " occurrence(s)")),
    rule + ": " + count + " in " +
    JSON.stringify(details(result)));
}
function expectClean(result) {
  assert.deepEqual(result.findings, [],
    "expected clean: " + JSON.stringify(details(result)));
  assert.equal(result.ok, true);
}

test("A124 real tree: attribute surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.aaPages, 21);
  assert.equal(s.aaElements, 3200); // RSI Step 1: +1 script element on home
  assert.equal(s.aaAttributes, 4184); // + defer + src
  assert.equal(s.aaDistinctAttributes, 67);
  assert.equal(s.aaCheckedAttributes, 2124);
  assert.equal(s.aaGlobalAttributes, 1721);
  assert.equal(s.aaDataAttributes, 77);
  assert.equal(s.aaAriaAttributes, 262);
  assert.equal(s.aaEventHandlerAttributes, 0);
  assert.equal(s.aaCustomElementAttributes, 0);
  assert.equal(s.aaForeignElements, 151);
  assert.equal(s.aaInapplicableAttributes, 6);
  assert.equal(s.aaUnknownAttributes, 0);
  assert.equal(s.aaKnownLegacy, 6);
  assert.deepEqual(result.findings.filter(
    (f) => f.check === "attribute-applicability"), []);
  const standalone = aa.auditTree(ROOT);
  assert.equal(standalone.ok, true);
  assert.deepEqual(standalone.findings, []);
  assert.deepEqual(aa.KNOWN_LEGACY, {
    "site/intelligence/index.html": {
      "autocomplete-inapplicable": 6,
    },
  });
});

test("A124 rule table: shape and task-minimum rules", () => {
  assert.equal(aa.ATTRIBUTE_RULES.length, 113);
  assert.equal(aa.RULES.length, 114);
  assert.equal(aa.RULES[aa.RULES.length - 1],
    "unknown-attribute");
  const byAttr = new Map(aa.ATTRIBUTE_RULES.map(
    (r) => [r.attribute, r]));
  assert.deepEqual(byAttr.get("autocomplete").tags,
    ["form", "input", "select", "textarea"]);
  assert.deepEqual(byAttr.get("href").tags,
    ["a", "area", "base", "link"]);
  assert.deepEqual(byAttr.get("src").tags,
    ["audio", "embed", "iframe", "img", "input",
      "script", "source", "track", "video"]);
  assert.deepEqual(byAttr.get("src").inputTypes,
    ["image"]);
  assert.deepEqual(byAttr.get("alt").tags,
    ["area", "img", "input"]);
  assert.deepEqual(byAttr.get("alt").inputTypes,
    ["image"]);
  assert.deepEqual(byAttr.get("for").tags,
    ["label", "output"]);
  assert.deepEqual(byAttr.get("colspan").tags,
    ["td", "th"]);
  assert.deepEqual(byAttr.get("rowspan").tags,
    ["td", "th"]);
  assert.deepEqual(byAttr.get("selected").tags,
    ["option"]);
  assert.deepEqual(byAttr.get("checked").inputTypes,
    ["checkbox", "radio"]);
  assert.deepEqual(byAttr.get("placeholder").tags,
    ["input", "textarea"]);
  assert.ok(byAttr.get("placeholder").inputTypes
    .includes("number"));
  assert.ok(!byAttr.get("placeholder").inputTypes
    .includes("checkbox"));
  assert.deepEqual(byAttr.get("pattern").inputTypes,
    ["text", "search", "url", "tel", "email",
      "password"]);
  for (const attr of ["min", "max", "step"])
    assert.deepEqual(byAttr.get(attr).inputTypes,
      ["date", "month", "week", "time",
        "datetime-local", "number", "range"], attr);
  assert.ok(byAttr.get("disabled").tags
    .includes("button"));
  assert.ok(!byAttr.get("disabled").tags
    .includes("div"));
  assert.ok(byAttr.get("readonly").tags
    .includes("textarea"));
  assert.ok(!byAttr.get("readonly").inputTypes
    .includes("checkbox"));
});

test("A124 every attribute rule catches a mutation", () => {
  /* No table attribute applies to <div>, so each rule
   * must fire exactly once on this mutation. */
  for (const { attribute, rule } of aa.ATTRIBUTE_RULES) {
    const result = auditFixture(page(
      "<div " + attribute + "=\"x\"></div>"));
    expectRule(result, rule, 1);
    assert.equal(result.summary.aaInapplicableAttributes,
      1, rule);
  }
});

test("A124 unknown attributes fail closed", () => {
  expectRule(auditFixture(page(
    "<div frobnicate=\"x\"></div>")),
    "unknown-attribute");
  /* Obsolete presentational attributes are unknown
   * here, not silently allowed. */
  expectRule(auditFixture(page(
    "<p align=\"center\">x</p>" +
    "<table bgcolor=\"red\" cellpadding=\"4\"></table>" +
    "<img src=\"x.png\" alt=\"\" border=\"1\">")),
    "unknown-attribute", 4);
  /* A near-miss spelling is unknown, not the real
   * attribute. */
  expectRule(auditFixture(page(
    "<a hreflink=\"/x\">x</a>")), "unknown-attribute");
});

test("A124 input type-state narrowing", () => {
  const cases = [
    ["<input type=\"text\" checked>", "checked"],
    ["<input checked>", "checked"],
    ["<input type=\"bogus\" checked>", "checked"],
    ["<input type=\" checkbox\" checked>", "checked"],
    ["<input type=\"text\" src=\"x.png\">", "src"],
    ["<input type=\"checkbox\" alt=\"x\">", "alt"],
    ["<input type=\"text\" width=\"10\">", "width"],
    ["<input type=\"text\" height=\"10\">", "height"],
    ["<input type=\"text\" usemap=\"#m\">", "usemap"],
    ["<input type=\"text\" accept=\".json\">", "accept"],
    ["<input type=\"text\" capture>", "capture"],
    ["<input type=\"text\" multiple>", "multiple"],
    ["<input type=\"number\" pattern=\"[0-9]+\">",
      "pattern"],
    ["<input type=\"date\" pattern=\"x\">", "pattern"],
    ["<input type=\"checkbox\" placeholder=\"x\">",
      "placeholder"],
    ["<input type=\"file\" placeholder=\"x\">",
      "placeholder"],
    ["<input type=\"text\" min=\"1\">", "min"],
    ["<input type=\"checkbox\" max=\"1\">", "max"],
    ["<input type=\"text\" step=\"1\">", "step"],
    ["<input type=\"checkbox\" readonly>", "readonly"],
    ["<input type=\"range\" readonly>", "readonly"],
    ["<input type=\"hidden\" required>", "required"],
    ["<input type=\"range\" required>", "required"],
    ["<input type=\"color\" required>", "required"],
    ["<input type=\"submit\" required>", "required"],
    ["<input type=\"password\" list=\"d\">", "list"],
    ["<input type=\"checkbox\" list=\"d\">", "list"],
    ["<input type=\"number\" minlength=\"2\">",
      "minlength"],
    ["<input type=\"date\" maxlength=\"2\">",
      "maxlength"],
    ["<input type=\"number\" size=\"4\">", "size"],
    ["<input type=\"email\" dirname=\"d\">", "dirname"],
    ["<input type=\"text\" formaction=\"/x\">",
      "formaction"],
    ["<input type=\"checkbox\" formmethod=\"post\">",
      "formmethod"],
    ["<input type=\"text\" formtarget=\"_self\">",
      "formtarget"],
    ["<input type=\"text\" formenctype=\"text/plain\">",
      "formenctype"],
    ["<input type=\"text\" formnovalidate>",
      "formnovalidate"],
    ["<input type=\"text\" popovertarget=\"p\">",
      "popovertarget"],
    ["<input type=\"checkbox\" " +
      "popovertargetaction=\"show\">",
      "popovertargetaction"],
    ["<button type=\"button\" autocomplete=\"off\">x" +
      "</button>", "autocomplete"],
    ["<pre autocomplete=\"off\">x</pre>", "autocomplete"],
    ["<div href=\"/x\"></div>", "href"],
    ["<p src=\"x.png\"></p>", "src"],
    ["<div alt=\"x\"></div>", "alt"],
    ["<div for=\"x\"></div>", "for"],
    ["<div colspan=\"2\"></div>", "colspan"],
    ["<p rowspan=\"2\">x</p>", "rowspan"],
    ["<div selected></div>", "selected"],
    ["<div disabled></div>", "disabled"],
    ["<div readonly></div>", "readonly"],
    ["<div placeholder=\"x\"></div>", "placeholder"],
    ["<div open></div>", "open"],
    ["<table><tr><td scope=\"col\">x</td></tr></table>",
      "scope"],
    ["<div target=\"_blank\"></div>", "target"],
    ["<div rel=\"noopener\"></div>", "rel"],
    ["<div value=\"x\"></div>", "value"],
    ["<div name=\"x\"></div>", "name"],
    ["<span type=\"text\"></span>", "type"],
    ["<div autofocus></div>", "autofocus"],
    ["<div contenteditable=\"false\" autofocus></div>",
      "autofocus"],
  ];
  for (const [body, attr] of cases)
    expectRule(auditFixture(page(body)),
      attr + "-inapplicable", 1);
  /* Applicable states stay clean, case-insensitively. */
  expectClean(auditFixture(page(
    "<input type=\"CHECKBOX\" checked required>" +
    "<input type=\"radio\" checked>" +
    "<input type=\"image\" src=\"x.png\" alt=\"x\" " +
    "width=\"1\" height=\"1\" usemap=\"#m\" " +
    "formaction=\"/x\">" +
    "<input type=\"file\" accept=\".json\" capture " +
    "multiple required>" +
    "<input type=\"email\" multiple pattern=\"x\" " +
    "placeholder=\"x\" minlength=\"1\" maxlength=\"9\" " +
    "size=\"4\" readonly required list=\"d\">" +
    "<input type=\"number\" min=\"0\" max=\"9\" " +
    "step=\"1\" placeholder=\"0\" readonly required>" +
    "<input type=\"date\" min=\"2027-01-01\" " +
    "max=\"2027-12-31\" step=\"1\" readonly required>" +
    "<input type=\"range\" min=\"0\" max=\"9\" " +
    "step=\"1\" list=\"d\">" +
    "<input type=\"submit\" formaction=\"/x\" " +
    "formmethod=\"post\" formtarget=\"_self\" " +
    "formenctype=\"text/plain\" formnovalidate " +
    "popovertarget=\"p\">" +
    "<input type=\"text\" dirname=\"d\" " +
    "autocomplete=\"off\">" +
    "<datalist id=\"d\"></datalist>")));
});

test("A124 comprehensive applicable markup stays clean", () => {
  expectClean(auditFixture({
    "site/index.html":
      "<!DOCTYPE html><html lang=\"en\" manifest=\"m\" " +
      "xmlns=\"http://www.w3.org/1999/xhtml\"><head>" +
      "<title>t</title><base href=\"/\" target=\"_self\">" +
      "<meta charset=\"utf-8\">" +
      "<meta name=\"description\" content=\"d\" " +
      "media=\"screen\">" +
      "<meta http-equiv=\"refresh\" content=\"5\">" +
      "<meta property=\"og:title\" content=\"t\">" +
      "<link href=\"s.css\" rel=\"stylesheet\" " +
      "hreflang=\"en\" type=\"text/css\" media=\"all\" " +
      "sizes=\"16x16\" as=\"style\" crossorigin " +
      "integrity=\"sha256-x\" referrerpolicy=\"no-referrer\" " +
      "fetchpriority=\"high\" color=\"#000\" " +
      "imagesrcset=\"i.png\" imagesizes=\"16px\" " +
      "disabled nonce=\"n\" blocking=\"render\">" +
      "<style media=\"all\" type=\"text/css\" nonce=\"n\" " +
      "blocking=\"render\">p{}</style>" +
      "<script src=\"a.js\" async defer type=\"module\" " +
      "nomodule integrity=\"sha256-x\" crossorigin " +
      "referrerpolicy=\"no-referrer\" " +
      "fetchpriority=\"low\" nonce=\"n\" " +
      "blocking=\"render\"></script>" +
      "</head><body>" +
      "<a href=\"/x\" target=\"_blank\" rel=\"noopener\" " +
      "download hreflang=\"en\" ping=\"/p\" " +
      "referrerpolicy=\"no-referrer\" media=\"all\" " +
      "type=\"text/html\">x</a>" +
      "<form action=\"/x\" method=\"post\" " +
      "enctype=\"text/plain\" autocomplete=\"off\" " +
      "novalidate accept-charset=\"utf-8\" rel=\"external\" " +
      "target=\"_self\" name=\"f\">" +
      "<fieldset disabled form=\"f\" name=\"fs\">" +
      "<label for=\"q\">Q</label>" +
      "<input id=\"q\" type=\"text\" name=\"q\" value=\"v\" " +
      "pattern=\"x\" placeholder=\"q\" minlength=\"1\" " +
      "maxlength=\"9\" size=\"4\" list=\"d\" readonly " +
      "required autocomplete=\"off\" dirname=\"d\" " +
      "disabled autofocus form=\"f\">" +
      "<select name=\"s\" size=\"2\" multiple required " +
      "disabled autocomplete=\"off\" autofocus form=\"f\">" +
      "<optgroup label=\"g\" disabled>" +
      "<option value=\"1\" label=\"one\" selected " +
      "disabled>one</option></optgroup></select>" +
      "<textarea name=\"t\" rows=\"2\" cols=\"9\" " +
      "wrap=\"soft\" minlength=\"1\" maxlength=\"99\" " +
      "placeholder=\"t\" readonly required " +
      "autocomplete=\"off\" dirname=\"d\" disabled " +
      "autofocus form=\"f\"></textarea>" +
      "<button type=\"submit\" name=\"b\" value=\"1\" " +
      "disabled autofocus form=\"f\" formaction=\"/y\" " +
      "formmethod=\"post\" formenctype=\"text/plain\" " +
      "formtarget=\"_self\" formnovalidate " +
      "popovertarget=\"p\" popovertargetaction=\"show\" " +
      "command=\"show-popover\" commandfor=\"p\">go" +
      "</button>" +
      "<output for=\"q\" form=\"f\" name=\"o\"></output>" +
      "</fieldset></form><datalist id=\"d\"></datalist>" +
      "<img src=\"i.png\" alt=\"i\" width=\"1\" height=\"1\" " +
      "srcset=\"i.png 1x\" sizes=\"16px\" loading=\"lazy\" " +
      "decoding=\"async\" fetchpriority=\"high\" " +
      "crossorigin referrerpolicy=\"no-referrer\" " +
      "usemap=\"#m\" ismap>" +
      "<picture><source srcset=\"i.png\" sizes=\"16px\" " +
      "media=\"all\" type=\"image/png\" width=\"1\" " +
      "height=\"1\" src=\"i.png\"></picture>" +
      "<audio src=\"a.mp3\" controls autoplay loop muted " +
      "preload=\"none\" crossorigin></audio>" +
      "<video src=\"v.mp4\" controls autoplay loop muted " +
      "preload=\"none\" crossorigin poster=\"p.png\" " +
      "playsinline width=\"1\" height=\"1\">" +
      "<track src=\"t.vtt\" kind=\"captions\" " +
      "srclang=\"en\" label=\"English\" default></video>" +
      "<iframe src=\"f.html\" srcdoc=\"<p>x</p>\" name=\"fr\" " +
      "sandbox allow=\"fullscreen\" allowfullscreen " +
      "width=\"1\" height=\"1\" loading=\"lazy\" " +
      "referrerpolicy=\"no-referrer\" " +
      "credentialless></iframe>" +
      "<embed src=\"e.swf\" type=\"application/x\" " +
      "width=\"1\" height=\"1\">" +
      "<object data=\"o.pdf\" type=\"application/pdf\" " +
      "name=\"ob\" form=\"f\" width=\"1\" height=\"1\" " +
      "usemap=\"#m\"></object>" +
      "<canvas width=\"1\" height=\"1\"></canvas>" +
      "<table><colgroup span=\"2\"><col span=\"1\">" +
      "</colgroup><tr><th scope=\"col\" colspan=\"1\" " +
      "rowspan=\"1\" headers=\"h\">h</th>" +
      "<td colspan=\"1\" rowspan=\"1\" headers=\"h\">x" +
      "</td></tr></table>" +
      "<ol start=\"2\" reversed type=\"A\">" +
      "<li value=\"3\">x</li></ol>" +
      "<meter min=\"0\" max=\"10\" low=\"2\" high=\"8\" " +
      "optimum=\"5\" value=\"4\"></meter>" +
      "<progress max=\"10\" value=\"4\"></progress>" +
      "<data value=\"4\">four</data>" +
      "<time datetime=\"2027-01-01\">then</time>" +
      "<blockquote cite=\"/q\">x</blockquote>" +
      "<q cite=\"/q\">x</q>" +
      "<del cite=\"/q\" datetime=\"2027-01-01\">x</del>" +
      "<ins cite=\"/q\" datetime=\"2027-01-01\">x</ins>" +
      "<details open name=\"d\"><summary>s</summary>" +
      "</details><dialog open>d</dialog>" +
      "<map name=\"m\"><area href=\"/x\" alt=\"x\" " +
      "coords=\"0,0,1,1\" shape=\"rect\" target=\"_self\" " +
      "rel=\"noopener\" download hreflang=\"en\" " +
      "ping=\"/p\" referrerpolicy=\"no-referrer\" " +
      "media=\"all\" type=\"text/html\"></map>" +
      "<template shadowrootmode=\"open\" " +
      "shadowrootdelegatesfocus shadowrootclonable " +
      "shadowrootserializable><slot name=\"s\"></slot>" +
      "</template>" +
      "<div class=\"c\" id=\"i\" lang=\"en\" dir=\"ltr\" " +
      "hidden tabindex=\"0\" title=\"t\" style=\"color:red\" " +
      "contenteditable autofocus spellcheck=\"false\" " +
      "inputmode=\"text\" enterkeyhint=\"go\" " +
      "autocapitalize=\"off\" accesskey=\"k\" " +
      "draggable=\"true\" translate=\"no\" inert popover " +
      "slot=\"s\" part=\"p\" exportparts=\"p\" role=\"note\" " +
      "aria-label=\"n\" data-custom=\"1\" itemscope " +
      "itemtype=\"https://schema.org/Thing\" " +
      "itemprop=\"name\" about=\"#i\" property=\"name\">x" +
      "</div>" +
      "<my-widget href=\"/x\" frobnicate=\"1\" " +
      "autocomplete=\"off\"></my-widget>" +
      "<svg viewBox=\"0 0 1 1\"><a href=\"/x\">" +
      "<path d=\"M0 0\" fill=\"red\"/></a>" +
      "<circle cx=\"0\" cy=\"0\" r=\"1\"/></svg>" +
      "<math><mi href=\"/x\">x</mi></math>" +
      "<!-- <div href=\"/x\"></div> -->" +
      "<script>var s = \"<div href='/x'>\";</script>" +
      "<textarea rows=\"1\"><div href=\"/x\"></div>" +
      "</textarea>" +
      "</body></html>\n",
  }));
});

test("A124 known-legacy pin is exact and page-scoped", () => {
  const six = ("<button type=\"button\" " +
    "autocomplete=\"off\">a</button>").repeat(5) +
    "<pre id=\"human-audit-output\" " +
    "autocomplete=\"off\">x</pre>";
  const pinned = auditFixture({
    "site/index.html": CLEAN_PAGE,
    "site/intelligence/index.html":
      "<!DOCTYPE html><html><head><title>t</title>" +
      "</head><body>" + six + "</body></html>\n",
  });
  expectClean(pinned);
  assert.equal(pinned.summary.aaKnownLegacy, 6);
  assert.equal(pinned.summary.aaInapplicableAttributes, 6);
  /* Shrinkage: cleanup without a pin update is stale. */
  const five = auditFixture({
    "site/index.html": CLEAN_PAGE,
    "site/intelligence/index.html":
      "<!DOCTYPE html><html><head><title>t</title>" +
      "</head><body>" +
      ("<button type=\"button\" autocomplete=\"off\">a" +
      "</button>").repeat(5) +
      "<pre id=\"human-audit-output\">x</pre>" +
      "</body></html>\n",
  });
  expectRule(five, "autocomplete-inapplicable", 5);
  assert.ok(details(five).some((d) =>
    d.includes("known-legacy pin is 6")), details(five));
  /* Growth is a finding at the new count. */
  const seven = auditFixture({
    "site/index.html": CLEAN_PAGE,
    "site/intelligence/index.html":
      "<!DOCTYPE html><html><head><title>t</title>" +
      "</head><body>" + six +
      "<span autocomplete=\"off\">x</span>" +
      "</body></html>\n",
  });
  expectRule(seven, "autocomplete-inapplicable", 7);
  /* A new class on the pinned page is not absorbed. */
  const newClass = auditFixture({
    "site/index.html": CLEAN_PAGE,
    "site/intelligence/index.html":
      "<!DOCTYPE html><html><head><title>t</title>" +
      "</head><body>" + six +
      "<div href=\"/x\"></div></body></html>\n",
  });
  expectRule(newClass, "href-inapplicable", 1);
  assert.equal(newClass.summary.aaKnownLegacy, 6);
  /* The same six on another page are unpinned. */
  expectRule(auditFixture(page(six)),
    "autocomplete-inapplicable", 6);
  /* Marker-scoped pin: a synthetic shell page at the
   * pinned path without the panel markup does not trip
   * a stale-pin finding (the release fixtures build
   * one), and the defect there without the marker is
   * judged unpinned, not absorbed. */
  expectClean(auditFixture({
    "site/index.html": CLEAN_PAGE,
    "site/intelligence/index.html":
      "<!DOCTYPE html><html><head><title>t</title>" +
      "</head><body><p>shell</p></body></html>\n",
  }));
  const markerless = auditFixture({
    "site/index.html": CLEAN_PAGE,
    "site/intelligence/index.html":
      "<!DOCTYPE html><html><head><title>t</title>" +
      "</head><body>" +
      ("<button type=\"button\" " +
        "autocomplete=\"off\">a</button>").repeat(5) +
      "<pre autocomplete=\"off\">x</pre>" +
      "</body></html>\n",
  });
  expectRule(markerless, "autocomplete-inapplicable", 6);
  assert.equal(markerless.summary.aaKnownLegacy, 0);
  /* applyKnownLegacy contract, direct. */
  const applied = aa.applyKnownLegacy(
    "site/faq/index.html",
    [{ rule: "href-inapplicable", count: 1 }]);
  assert.deepEqual(applied.findings,
    [{ rule: "href-inapplicable", count: 1 }]);
  assert.equal(applied.knownLegacy, 0);
  assert.equal(aa.formatDetail(
    { rule: "href-inapplicable", count: 2 }),
    "attribute-applicability/href-inapplicable: " +
    "2 occurrence(s)");
});

test("A124 tokenizer contract: first wins, case, raw text", () => {
  /* Duplicate attributes count once; first wins. */
  expectRule(auditFixture(page(
    "<div href=\"/x\" href=\"/y\"></div>")),
    "href-inapplicable", 1);
  expectClean(auditFixture(page(
    "<input type=\"checkbox\" type=\"text\" checked>")));
  expectRule(auditFixture(page(
    "<input type=\"text\" type=\"checkbox\" checked>")),
    "checked-inapplicable", 1);
  /* Tag/attribute names are case-insensitive. */
  expectRule(auditFixture(page("<DIV HREF=\"/x\"></DIV>")),
    "href-inapplicable", 1);
  expectClean(auditFixture(page("<A HREF=\"/x\">x</A>")));
  /* A quoted > does not end the tag. */
  expectRule(auditFixture(page(
    "<div title=\"a>b\" href=\"/x\"></div>")),
    "href-inapplicable", 1);
  /* Foreign content is skipped; markup after it is not. */
  expectClean(auditFixture(page(
    "<svg><div href=\"/x\"></div></svg>")));
  expectRule(auditFixture(page(
    "<svg></svg><div href=\"/x\"></div>")),
    "href-inapplicable", 1);
  expectRule(auditFixture(page(
    "<svg/><div href=\"/x\"></div>")),
    "href-inapplicable", 1);
  /* Raw-text and script/style bodies pose no markup. */
  expectClean(auditFixture(page(
    "<textarea rows=\"1\"><div href=\"/x\"></div>" +
    "</textarea><script>\"<div href>\"</script>" +
    "<style>/* <div href> */</style>")));
  const title = aa.auditPage(
    "<html><head><title><div href=\"/x\"></title>" +
    "</head><body></body></html>");
  assert.deepEqual(title.violations, []);
  /* Counts on a small page are exact. */
  const small = aa.auditPage(
    "<html lang=\"en\"><body>" +
    "<a href=\"/x\" class=\"c\" data-k=\"1\" " +
    "aria-label=\"x\" onclick=\"f()\">x</a>" +
    "<my-el foo=\"1\"></my-el>" +
    "<svg><path d=\"M0\"/></svg></body></html>");
  assert.deepEqual(small.violations, []);
  assert.equal(small.counts.elements, 4);
  assert.equal(small.counts.attributes, 7);
  assert.equal(small.counts.checkedAttributes, 1);
  assert.equal(small.counts.globalAttributes, 2);
  assert.equal(small.counts.dataAttributes, 1);
  assert.equal(small.counts.ariaAttributes, 1);
  assert.equal(small.counts.eventHandlerAttributes, 1);
  assert.equal(small.counts.customElementAttributes, 1);
  assert.equal(small.counts.foreignElements, 2);
});

test("A124 findings never echo values", () => {
  const sentinel = "SENTINEL-SECRET-VALUE";
  const result = auditFixture(page(
    "<div href=\"/" + sentinel + "\" frobnicate=\"" +
    sentinel + "\"></div>" +
    "<button type=\"button\" autocomplete=\"" + sentinel +
    "\">x</button>" +
    "<input type=\"text\" checked value=\"" + sentinel +
    "\">"));
  assert.equal(result.ok, false);
  const blob = JSON.stringify(result.findings);
  assert.ok(!blob.includes(sentinel),
    "sentinel leaked into findings: " + blob);
  for (const finding of result.findings)
    assert.match(finding.detail,
      /^attribute-applicability\/[a-z0-9-]+: [0-9]+ occurrence\(s\)$/);
});

test("A124 inventory fails closed on an empty tree", () => {
  expectRule(auditFixture({ "site/index.html": null }),
    "inventory");
});

test("A124 CLI exit codes", () => {
  const clean = spawnSync(process.execPath,
    [path.join(ROOT,
      "tools/attribute-applicability-audit.js"),
      "--root", ROOT], { encoding: "utf8" });
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout,
    /attribute-applicability-audit: PASS/);
  const json = spawnSync(process.execPath,
    [path.join(ROOT,
      "tools/attribute-applicability-audit.js"),
      "--root", ROOT, "--json"], { encoding: "utf8" });
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.equal(JSON.parse(json.stdout).summary.aaPages,
    21);
  const dir = fixtureTree(page("<div href=\"/x\"></div>"));
  try {
    const bad = spawnSync(process.execPath,
      [path.join(ROOT,
        "tools/attribute-applicability-audit.js"),
        "--root", dir], { encoding: "utf8" });
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.match(bad.stdout,
      /attribute-applicability\/href-inapplicable: 1 occurrence\(s\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const usage = spawnSync(process.execPath,
    [path.join(ROOT,
      "tools/attribute-applicability-audit.js"), "--nope"],
    { encoding: "utf8" });
  assert.equal(usage.status, 2);
});
