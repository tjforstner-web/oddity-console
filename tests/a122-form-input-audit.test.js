"use strict";
/* A122 form/input semantics audit — pins + mutation
 * tests for the release-gate check in
 * tools/release-audit.js (form-input, rules in
 * tools/form-input-audit.js).
 *
 * Coverage checked first, not duplicated blindly: A87
 * owns accessible naming and duplicate ids, A100 owns
 * nested forms / form method / _blank form targets /
 * interactive nesting, A86 dangerous schemes, the gate
 * bans inline on* handlers, A49 bans form action.
 * None judged control semantics, where HTML fails by
 * silent fallback (unknown type -> text, typeless
 * button -> submit, dangling for/form=/list= ->
 * nothing, incoherent constraints -> no constraint).
 * A122 owns that surface.
 *
 * Real tree (4e6a5ab): 21 pages, 2 forms, 71 inputs
 * (8 types, 11 numeric, 5 file), 16 selects / 70
 * options / 12 selected, 19 textareas, 97 buttons (all
 * explicit type, compiled pages included), 103 labels,
 * 106 controls (32 form-owned), 6 required, 2 disabled,
 * 1 readonly, 0 checked, 24 autocomplete attrs, 0
 * pattern attrs; clean, empty known-legacy set, zero
 * site/ bytes changed.
 *
 * Mutations run on temp fixture trees only; the real
 * site/ is never mutated. Findings must carry path +
 * rule + counts only — attribute values, ids and names
 * never echoed.
 *
 * Limits: static markup only; no DOM, runtime
 * validity/submission/autofill unproven. Same-model
 * tests are not independent verification. Rating stays
 * 3.8/5. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const { audit } = require(path.join(ROOT, "tools/release-audit.js"));
const fi = require(path.join(ROOT, "tools/form-input-audit.js"));

const CLEAN_PAGE = "<!DOCTYPE html><html lang=\"en\"><head>" +
  "<title>t</title></head><body>" +
  "<form id=\"f\" method=\"post\" autocomplete=\"off\">" +
  "<label for=\"q\">Query</label>" +
  "<input id=\"q\" name=\"q\" type=\"search\" maxlength=\"80\">" +
  "<button type=\"submit\">Go</button></form>" +
  "</body></html>\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a122-"));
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
  try { return fi.auditTree(dir); }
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
    d.includes("form-input/" + rule + ": " + count +
      " occurrence(s)")),
    rule + ": " + count + " in " +
    JSON.stringify(details(result)));
}
function expectClean(result) {
  assert.deepEqual(result.findings, [],
    "expected clean: " + JSON.stringify(details(result)));
  assert.equal(result.ok, true);
}

test("A122 real tree: form/input surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.fiPages, 21);
  assert.equal(s.fiForms, 2);
  assert.equal(s.fiInputs, 71);
  assert.equal(s.fiInputTypes, 8);
  assert.equal(s.fiSelects, 16);
  assert.equal(s.fiOptions, 70);
  assert.equal(s.fiOptgroups, 0);
  assert.equal(s.fiTextareas, 19);
  assert.equal(s.fiButtons, 97);
  assert.equal(s.fiLabels, 103);
  assert.equal(s.fiFieldsets, 1);
  assert.equal(s.fiDatalists, 0);
  assert.equal(s.fiOutputs, 0);
  assert.equal(s.fiControls, 106);
  assert.equal(s.fiFormOwnedControls, 32);
  assert.equal(s.fiRequired, 6);
  assert.equal(s.fiDisabled, 2);
  assert.equal(s.fiReadonly, 1);
  assert.equal(s.fiChecked, 0);
  assert.equal(s.fiSelectedOptions, 12);
  assert.equal(s.fiAutocompleteAttrs, 24);
  assert.equal(s.fiPatternAttrs, 0);
  assert.equal(s.fiNumericInputs, 11);
  assert.equal(s.fiFileInputs, 5);
  assert.equal(s.fiKnownLegacy, 0);
  assert.equal(fi.RULES.length, 30);
  assert.equal(new Set(fi.RULES).size, 30);
  assert.equal(fi.INPUT_TYPES.size, 22);
  assert.deepEqual(fi.KNOWN_LEGACY, {});
  /* Standalone tool agrees with the gate wiring. */
  const standalone = fi.auditTree(ROOT);
  assert.equal(standalone.ok, true);
  assert.deepEqual(standalone.summary, {
    fiPages: 21, fiForms: 2, fiInputs: 71, fiInputTypes: 8,
    fiSelects: 16, fiOptions: 70, fiOptgroups: 0,
    fiTextareas: 19, fiButtons: 97, fiLabels: 103,
    fiFieldsets: 1, fiDatalists: 0, fiOutputs: 0,
    fiControls: 106, fiFormOwnedControls: 32,
    fiRequired: 6, fiDisabled: 2, fiReadonly: 1,
    fiChecked: 0, fiSelectedOptions: 12,
    fiAutocompleteAttrs: 24, fiPatternAttrs: 0,
    fiNumericInputs: 11, fiFileInputs: 5, fiKnownLegacy: 0,
  });
});

test("A122 value grammars", () => {
  assert.equal(fi.autocompleteOk("off", true), true);
  assert.equal(fi.autocompleteOk("email", true), false);
  assert.equal(fi.autocompleteOk("email", false), true);
  assert.equal(
    fi.autocompleteOk("section-a shipping home tel", false),
    true);
  assert.equal(
    fi.autocompleteOk("billing cc-number", false), true);
  assert.equal(
    fi.autocompleteOk("username webauthn", false), true);
  assert.equal(fi.autocompleteOk("home name", false), false);
  assert.equal(fi.autocompleteOk("emial", false), false);
  assert.equal(fi.autocompleteOk("email email", false), false);
  assert.equal(fi.autocompleteOk("", false), false);
  assert.equal(fi.acceptOk("application/json,.json"), true);
  assert.equal(fi.acceptOk("image/*"), true);
  assert.equal(fi.acceptOk("text/*"), false);
  assert.equal(fi.acceptOk("json"), false);
  assert.equal(fi.acceptOk(".json,.JSON"), false);
  assert.equal(fi.acceptOk(".json,"), false);
  assert.notEqual(fi.parseTemporal("date", "2028-02-29"), null);
  assert.equal(fi.parseTemporal("date", "2027-02-29"), null);
  assert.equal(fi.parseTemporal("date", "2027-13-01"), null);
  assert.equal(fi.parseTemporal("time", "24:00"), null);
  assert.notEqual(fi.parseTemporal("time", "23:59:59.5"), null);
  assert.equal(fi.parseTemporal("week", "2027-W54"), null);
  assert.ok(fi.parseTemporal("datetime-local",
    "2027-01-01T00:00") <
    fi.parseTemporal("datetime-local", "2027-01-01T00:01"));
});

test("A122 comprehensive clean form stays clean", () => {
  expectClean(auditFixture(page(
    "<form id=\"f\" method=\"post\" " +
    "enctype=\"multipart/form-data\" target=\"_self\">" +
    "<fieldset><legend>Group</legend>" +
    "<label for=\"a\">A</label>" +
    "<input id=\"a\" name=\"a\" type=\"email\" required " +
    "autocomplete=\"section-x shipping home email\" " +
    "inputmode=\"email\" enterkeyhint=\"send\" " +
    "autocapitalize=\"off\" spellcheck=\"false\" " +
    "pattern=\"[^@]+@[^@]+\" minlength=\"3\" maxlength=\"40\">" +
    "<label><input type=\"radio\" name=\"r\" value=\"1\" " +
    "checked> One</label>" +
    "<label><input type=\"radio\" name=\"r\" value=\"2\">" +
    " Two</label>" +
    "<label><input type=\"checkbox\" name=\"c\" value=\"1\">" +
    " C1</label>" +
    "<label><input type=\"checkbox\" name=\"c\" value=\"2\">" +
    " C2</label>" +
    "<label for=\"s\">S</label><select id=\"s\" name=\"s\">" +
    "<optgroup label=\"G\"><option value=\"x\" selected>X" +
    "</option><option value=\"y\">Y</option></optgroup>" +
    "</select>" +
    "<input type=\"number\" id=\"n\" name=\"n\" min=\"0\" " +
    "max=\"1\" " +
    "step=\"0.1\" value=\"0.3\">" +
    "<input type=\"date\" name=\"d\" min=\"2027-01-01\" " +
    "max=\"2027-12-31\" value=\"2027-06-01\">" +
    "<input type=\"file\" name=\"up\" " +
    "accept=\"application/json,.json\" capture=\"environment\">" +
    "<input type=\"text\" name=\"city\" list=\"cities\">" +
    "<datalist id=\"cities\"><option value=\"A\"></option>" +
    "</datalist>" +
    "<textarea name=\"note\" rows=\"3\" cols=\"40\" " +
    "wrap=\"hard\" maxlength=\"10\">hi</textarea>" +
    "<output for=\"a n\"></output>" +
    "<button type=\"submit\" formmethod=\"post\">Go</button>" +
    "<button type=\"reset\">Reset</button>" +
    "</fieldset></form>" +
    "<input type=\"text\" form=\"f\" name=\"outside\">" +
    "<input type=\"text\" form=\"\" name=\"detached\">" +
    /* Same name outside any form owner: JS panels. */
    "<input type=\"text\" name=\"panel\">" +
    "<input type=\"text\" name=\"panel\">" +
    /* Foreign content is not HTML controls; controls
     * after an svg still count (close-tag regression). */
    "<svg><path d=\"M0 0\"/><button>svg</button></svg>" +
    "<button type=\"button\">After</button>" +
    "<script>var x = '<input type=\"bogus\">';</script>")));
});

test("A122 type and submitter rules fail closed", () => {
  expectRule(auditFixture(page(
    "<input type=\"emial\">")), "input-type-invalid");
  expectRule(auditFixture(page(
    "<input type=\"\">")), "input-type-invalid");
  expectRule(auditFixture(page(
    "<button>Go</button>")), "button-type-invalid");
  expectRule(auditFixture(page(
    "<button type=\"submt\">Go</button>")),
    "button-type-invalid");
  /* Enumerated values are not whitespace-trimmed by
   * browsers: these fall back (text / submit). */
  expectRule(auditFixture(page(
    "<input type=\" text\">")), "input-type-invalid");
  expectRule(auditFixture(page(
    "<button type=\" button\">Go</button>")),
    "button-type-invalid");
  expectRule(auditFixture(page(
    "<form enctype=\"text/html\"></form>")),
    "form-enctype-invalid");
  expectRule(auditFixture(page(
    "<button type=\"submit\" formenctype=\"text/html\">" +
    "Go</button>")), "form-enctype-invalid");
  expectRule(auditFixture(page(
    "<button type=\"submit\" formmethod=\"delete\">Go" +
    "</button>")), "form-method-override-invalid");
  expectRule(auditFixture(page(
    "<input type=\"submit\" formaction=\"/elsewhere\">")),
    "form-action-override");
  expectRule(auditFixture(page(
    "<form target=\"_popup\"></form>")), "target-invalid");
  expectRule(auditFixture(page(
    "<button type=\"submit\" formtarget=\"\">Go</button>")),
    "target-invalid");
  expectRule(auditFixture(page(
    "<input type=\"text\" required=\"false\">")),
    "boolean-attribute-value");
  expectRule(auditFixture(page(
    "<select multiple=\"yes\"><option value=\"a\">A" +
    "</option></select>")), "boolean-attribute-value");
  /* Boolean value equal to the name is valid. */
  expectClean(auditFixture(page(
    "<input type=\"text\" required=\"required\">" +
    "<input type=\"checkbox\" checked=\"checked\">" +
    "<button type=\"button\" disabled=\"disabled\">Go" +
    "</button>")));
});

test("A122 association rules fail closed", () => {
  expectRule(auditFixture(page(
    "<label for=\"ghost\">L</label>")),
    "label-association-invalid");
  expectRule(auditFixture(page(
    "<label for=\"h\">L</label><input type=\"hidden\" id=\"h\">")),
    "label-association-invalid");
  expectRule(auditFixture(page(
    "<label for=\"d\">L</label><div id=\"d\"></div>")),
    "label-association-invalid");
  expectRule(auditFixture(page(
    "<label for=\"a\">L<input type=\"text\" id=\"b\"></label>" +
    "<input type=\"text\" id=\"a\">")),
    "label-association-invalid");
  expectRule(auditFixture(page(
    "<label>L<input type=\"text\"><input type=\"text\">" +
    "</label>")), "label-association-invalid");
  expectRule(auditFixture(page(
    "<input type=\"text\" form=\"ghost\">")),
    "form-owner-invalid");
  expectRule(auditFixture(page(
    "<div id=\"d\"></div><input type=\"text\" form=\"d\">")),
    "form-owner-invalid");
  expectRule(auditFixture(page(
    "<input type=\"text\" list=\"ghost\">")),
    "list-reference-invalid");
  expectRule(auditFixture(page(
    "<select id=\"s\"><option value=\"a\">A</option>" +
    "</select><input type=\"text\" list=\"s\">")),
    "list-reference-invalid");
  expectRule(auditFixture(page(
    "<output for=\"ghost1 ghost2\"></output>")),
    "output-for-invalid", 2);
  expectRule(auditFixture(page(
    "<input type=\"text\" id=\"a\">" +
    "<output for=\"a a\"></output>")), "output-for-invalid");
  expectRule(auditFixture(page(
    "<input type=\"text\" id=\"a b\">")),
    "control-id-invalid");
  expectRule(auditFixture(page(
    "<button type=\"button\" id=\"\">Go</button>")),
    "control-id-invalid");
});

test("A122 grouping and select rules fail closed", () => {
  expectRule(auditFixture(page(
    "<form><input type=\"text\" name=\"q\">" +
    "<input type=\"search\" name=\"q\"></form>")),
    "duplicate-control-name");
  expectRule(auditFixture(page(
    "<form><input type=\"radio\" name=\"q\" value=\"1\">" +
    "<input type=\"text\" name=\"q\"></form>")),
    "duplicate-control-name");
  /* Nested form is parser-ignored: controls belong to
   * the outer form (A100 flags the nesting itself). */
  const nested = auditFixture(page(
    "<form><form><input type=\"text\" name=\"q\">" +
    "<input type=\"text\" name=\"q\"></form></form>"));
  expectRule(nested, "duplicate-control-name");
  assert.equal(nested.summary.fiForms, 1);
  expectRule(auditFixture(page(
    "<input type=\"radio\" name=\"r\" checked>" +
    "<input type=\"radio\" name=\"r\" checked>")),
    "radio-group-checked");
  expectRule(auditFixture(page(
    "<select id=\"s\"></select>")), "select-no-options");
  expectRule(auditFixture(page(
    "<div><option value=\"a\">A</option></div>")),
    "option-orphan");
  expectRule(auditFixture(page(
    "<div><optgroup label=\"G\"><option value=\"a\">A" +
    "</option></optgroup></div>")), "optgroup-invalid");
  expectRule(auditFixture(page(
    "<select><optgroup><option value=\"a\">A</option>" +
    "</optgroup></select>")), "optgroup-invalid");
  expectRule(auditFixture(page(
    "<select><option value=\"a\" selected>A</option>" +
    "<option value=\"b\" selected>B</option></select>")),
    "select-multiple-selected");
  expectRule(auditFixture(page(
    "<select><option value=\"a\">A</option>" +
    "<option value=\"a\">Again</option>" +
    "<option value=\"b\">B</option></select>")),
    "option-duplicate-value");
  expectRule(auditFixture(page(
    "<select><option>Same</option><option> Same </option>" +
    "</select>")), "option-duplicate-value");
  /* Same value in different selects is fine. */
  expectClean(auditFixture(page(
    "<select><option value=\"a\">A</option></select>" +
    "<select><option value=\"a\">A</option></select>")));
});

test("A122 constraint rules fail closed", () => {
  const numeric = (attrs) => auditFixture(page(
    "<input type=\"number\" " + attrs + ">"));
  expectRule(numeric("min=\"10\" max=\"2\""),
    "numeric-constraint-invalid");
  expectRule(numeric("min=\"0\" max=\"10\" value=\"11\""),
    "numeric-constraint-invalid");
  expectRule(numeric("step=\"0\""),
    "numeric-constraint-invalid");
  expectRule(numeric("min=\"0\" step=\"2\" value=\"3\""),
    "numeric-constraint-invalid");
  expectRule(numeric("min=\"soon\""),
    "numeric-constraint-invalid");
  expectRule(auditFixture(page(
    "<input type=\"date\" value=\"2027-02-29\">")),
    "numeric-constraint-invalid");
  expectRule(auditFixture(page(
    "<input type=\"datetime-local\" min=\"2027-01-02T00:00\" " +
    "value=\"2027-01-01T00:00\">")),
    "numeric-constraint-invalid");
  expectRule(auditFixture(page(
    "<input type=\"time\" value=\"24:00\">")),
    "numeric-constraint-invalid");
  expectClean(numeric("min=\"0\" step=\"any\" value=\"3.7\""));
  /* No min: the value itself is the step base. */
  expectClean(numeric("step=\"2\" value=\"3\""));
  /* Empty value / accept are empty defaults. */
  expectClean(auditFixture(page(
    "<input type=\"number\" value=\"\">" +
    "<input type=\"date\" value=\"\">" +
    "<input type=\"file\" accept=\"\">")));

  expectRule(auditFixture(page(
    "<input type=\"text\" maxlength=\"-1\">")),
    "length-constraint-invalid");
  expectRule(auditFixture(page(
    "<input type=\"text\" minlength=\"10\" maxlength=\"5\">")),
    "length-constraint-invalid");
  expectRule(auditFixture(page(
    "<input type=\"text\" maxlength=\"2\" value=\"abc\">")),
    "length-constraint-invalid");
  expectRule(auditFixture(page(
    "<input type=\"text\" minlength=\"5\" value=\"ab\">")),
    "length-constraint-invalid");
  expectRule(auditFixture(page(
    "<textarea maxlength=\"2\">abc</textarea>")),
    "length-constraint-invalid");
  /* Empty default does not trip minlength. */
  expectClean(auditFixture(page(
    "<input type=\"text\" minlength=\"5\">")));

  expectRule(auditFixture(page(
    "<textarea rows=\"0\"></textarea>")),
    "dimension-attribute-invalid");
  expectRule(auditFixture(page(
    "<textarea cols=\"wide\"></textarea>")),
    "dimension-attribute-invalid");
  expectRule(auditFixture(page(
    "<textarea wrap=\"off\"></textarea>")),
    "dimension-attribute-invalid");
  expectRule(auditFixture(page(
    "<select size=\"0\"><option value=\"a\">A</option>" +
    "</select>")), "dimension-attribute-invalid");

  expectRule(auditFixture(page(
    "<input type=\"color\" value=\"red\">")),
    "value-format-invalid");
  expectRule(auditFixture(page(
    "<input type=\"file\" value=\"C:\\\\secret.txt\">")),
    "value-format-invalid");
  expectClean(auditFixture(page(
    "<input type=\"color\" value=\"#d9b56a\">")));
  expectRule(auditFixture(page(
    "<input type=\"text\" pattern=\"[\">")),
    "pattern-invalid");
  expectClean(auditFixture(page(
    "<input type=\"text\" pattern=\"[0-9]+\">")));
});

test("A122 vocabulary rules fail closed", () => {
  expectRule(auditFixture(page(
    "<input type=\"email\" autocomplete=\"emial\">")),
    "autocomplete-invalid");
  expectRule(auditFixture(page(
    "<form autocomplete=\"email\"></form>")),
    "autocomplete-invalid");
  expectRule(auditFixture(page(
    "<input type=\"text\" autocomplete=\"shipping email x\">")),
    "autocomplete-invalid");
  expectRule(auditFixture(page(
    "<input type=\"text\" inputmode=\"number\">")),
    "hint-value-invalid");
  expectRule(auditFixture(page(
    "<input type=\"text\" enterkeyhint=\"submit\">")),
    "hint-value-invalid");
  expectRule(auditFixture(page(
    "<textarea autocapitalize=\"word\"></textarea>")),
    "hint-value-invalid");
  expectRule(auditFixture(page(
    "<input type=\"text\" spellcheck=\"yes\">")),
    "hint-value-invalid");
  expectRule(auditFixture(page(
    "<input type=\"file\" accept=\"json\">")),
    "accept-invalid");
  expectRule(auditFixture(page(
    "<input type=\"file\" accept=\".json,.json\">")),
    "accept-invalid");
  expectRule(auditFixture(page(
    "<input type=\"file\" capture=\"camera\">")),
    "accept-invalid");
});

test("A122 barred/autofocus/fieldset rules fail closed", () => {
  expectRule(auditFixture(page(
    "<input type=\"text\" required disabled>")),
    "required-barred");
  expectRule(auditFixture(page(
    "<input type=\"text\" required readonly>")),
    "required-barred");
  expectRule(auditFixture(page(
    "<input type=\"hidden\" required>")), "required-barred");
  expectRule(auditFixture(page(
    "<input type=\"text\" autofocus>" +
    "<button type=\"button\" autofocus>Go</button>")),
    "autofocus-invalid");
  expectRule(auditFixture(page(
    "<input type=\"hidden\" autofocus>")),
    "autofocus-invalid");
  expectRule(auditFixture(page(
    "<div><legend>L</legend></div>")),
    "fieldset-legend-invalid");
  expectRule(auditFixture(page(
    "<fieldset><legend>A</legend><legend>B</legend>" +
    "</fieldset>")), "fieldset-legend-invalid");
  expectRule(auditFixture(page(
    "<fieldset><p>x</p><legend>L</legend></fieldset>")),
    "fieldset-legend-invalid");
  expectClean(auditFixture(page(
    "<fieldset><legend>L</legend>" +
    "<input type=\"text\"></fieldset>")));
});

test("A122 findings never echo values", () => {
  const sentinel = "SENTINEL-SECRET-VALUE";
  const result = auditFixture(page(
    "<input type=\"" + sentinel + "\" name=\"" + sentinel +
    "\" id=\"x " + sentinel + "\" autocomplete=\"" +
    sentinel + "\" pattern=\"[\" list=\"" + sentinel + "\">" +
    "<label for=\"" + sentinel + "\">L</label>" +
    "<button type=\"submit\" formaction=\"/" + sentinel +
    "\">Go</button>"));
  assert.equal(result.ok, false);
  const blob = JSON.stringify(result.findings);
  assert.ok(!blob.includes(sentinel),
    "sentinel leaked into findings: " + blob);
  for (const finding of result.findings)
    assert.match(finding.detail,
      /^form-input\/[a-z-]+: [0-9]+ occurrence\(s\)$/);
});

test("A122 inventory and known-legacy contract", () => {
  const empty = auditFixture({ "site/index.html": null });
  expectRule(empty, "inventory");
  /* Unpinned violations are findings; the pin set is
   * empty, so a compiled-page defect cannot hide. */
  const applied = fi.applyKnownLegacy(
    "site/faq/index.html",
    [{ rule: "button-type-invalid", count: 1 }]);
  assert.deepEqual(applied.findings,
    [{ rule: "button-type-invalid", count: 1 }]);
  assert.equal(applied.knownLegacy, 0);
  assert.equal(fi.formatDetail(
    { rule: "button-type-invalid", count: 2 }),
    "form-input/button-type-invalid: 2 occurrence(s)");
});

test("A122 CLI exit codes", () => {
  const clean = spawnSync(process.execPath,
    [path.join(ROOT, "tools/form-input-audit.js"),
      "--root", ROOT], { encoding: "utf8" });
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /form-input-audit: PASS/);
  const dir = fixtureTree(page("<button>Go</button>"));
  try {
    const bad = spawnSync(process.execPath,
      [path.join(ROOT, "tools/form-input-audit.js"),
        "--root", dir], { encoding: "utf8" });
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.match(bad.stdout,
      /form-input\/button-type-invalid: 1 occurrence\(s\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const usage = spawnSync(process.execPath,
    [path.join(ROOT, "tools/form-input-audit.js"), "--nope"],
    { encoding: "utf8" });
  assert.equal(usage.status, 2);
});
