"use strict";
/* A142 inline text-semantics audit — pins + mutation
 * tests for the release-gate check in
 * tools/release-audit.js (text-semantics, rules in
 * tools/text-semantics-audit.js).
 *
 * A87 owns html lang and control naming, A100 tag
 * balance, A122 output[for] and labelable naming,
 * A124 attribute applicability, A126 aria, A140 link
 * names. A142 owns inline semantics: datetime grammar
 * and text coherence, abbr expansion, address content
 * model, cite URL shape, data/meter/progress/output
 * value coherence, dfn duplication, inline emptiness,
 * redundant emphasis nesting, u/link confusion, cite
 * raw URL, inline lang shape/redundancy, bdo dir —
 * split so no defect is double-counted.
 *
 * Real tree (ceee14e): 21 pages, 3200 elements, 82
 * em/strong, 20 b/i/u/s/small, 13 code, 1 blockquote,
 * 1 q, 8 wbr, no time/abbr/address/data/meter/
 * progress/output/dfn/mark/sub/sup/kbd/samp/var/cite
 * at all, lang only on html (21), 2 hidden inline
 * emptiness-exempt, 151 foreign elements skipped, 0
 * custom elements, clean with zero known-legacy pins.
 *
 * Mutations run on temp fixture trees / auditPage
 * only; the real site/ is never mutated. Every one of
 * the 32 rules is mutation-tested by name with exact
 * counts, as the sole violation on the page. Findings
 * must carry path + rule + counts only — text and
 * attribute values never echoed.
 *
 * Limits: static markup only; no DOM, no CSS cascade,
 * JS-created/filled inline elements, class-based
 * hiding, language detection, screen-reader or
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
const ts = require(path.join(ROOT,
  "tools/text-semantics-audit.js"));

const CLEAN_PAGE = "<!DOCTYPE html><html lang=\"en\">" +
  "<head><title>t</title></head><body>" +
  "<p>Plain <strong>text</strong>.</p>" +
  "</body></html>\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "avx-a142-"));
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
  try { return ts.auditTree(dir); }
  finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const page = (body) => ({
  "site/index.html": "<!DOCTYPE html><html lang=\"en\">" +
    "<head><title>t</title></head><body>" + body +
    "</body></html>\n",
});
const details = (result) =>
  result.findings.map((f) => f.path + " " + f.detail);
function expectRule(result, rule, count = 1) {
  assert.equal(result.ok, false,
    "expected failure for " + rule);
  assert.ok(details(result).some((d) =>
    d.includes("text-semantics/" + rule + ": " + count +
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
  assert.deepEqual(ts.auditPage(body).violations,
    [{ rule, count }], body);
}
function expectPageClean(body) {
  assert.deepEqual(ts.auditPage(body).violations, [],
    body);
}

test("A142 real tree: inline surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.tsPages, 21);
  assert.equal(s.tsElements, 3200);
  assert.equal(s.tsTimes, 0);
  assert.equal(s.tsTimesWithDatetime, 0);
  assert.equal(s.tsInsDel, 0);
  assert.equal(s.tsAbbrs, 0);
  assert.equal(s.tsAbbrsWithTitle, 0);
  assert.equal(s.tsAddresses, 0);
  assert.equal(s.tsBlockquotes, 1);
  assert.equal(s.tsQuotes, 1);
  assert.equal(s.tsCiteAttrs, 0);
  assert.equal(s.tsDatas, 0);
  assert.equal(s.tsMeters, 0);
  assert.equal(s.tsProgresses, 0);
  assert.equal(s.tsOutputs, 0);
  assert.equal(s.tsDfns, 0);
  assert.equal(s.tsEmphasis, 82);
  assert.equal(s.tsPresentational, 20);
  assert.equal(s.tsCodeLike, 13);
  assert.equal(s.tsMarkSubSup, 0);
  assert.equal(s.tsCiteElements, 0);
  assert.equal(s.tsWbrs, 8);
  assert.equal(s.tsBdiBdo, 0);
  assert.equal(s.tsInlineLang, 0);
  assert.equal(s.tsHtmlLang, 21);
  assert.equal(s.tsHiddenInline, 2);
  assert.equal(s.tsForeignElements, 151);
  assert.equal(s.tsCustomElements, 0);
  assert.equal(s.tsKnownLegacy, 0);
  assert.deepEqual(ts.KNOWN_LEGACY, {});
  assert.deepEqual(ts.KNOWN_LEGACY_MARKERS, {});
  assert.equal(ts.RULES.length, 32);
});

test("A142 clean shapes stay clean", () => {
  expectClean(auditFixture({}));
  expectPageClean("<p>No inline semantics.</p>");
  /* Every valid datetime kind, prose text agreeing
   * with the attribute, bare-year agreement. */
  for (const dt of ["2026-12", "2026-12-28", "02-29",
      "23:59:58.5", "2026-W53", "2026-12-28T08:44",
      "2026-12-28 08:44:00+05:30",
      "2026-12-28T08:44Z", "P1Y2M3DT4H5M6S", "PT30M",
      "P2W"])
    expectPageClean("<time datetime=\"" + dt +
      "\">when</time>");
  expectPageClean(
    "<time datetime=\"2026-12-28\">2026-12-28</time>" +
    "<time datetime=\"2026-12-28\">2026</time>" +
    "<time>2026-12-28</time>" +
    "<ins datetime=\"2026-12-28\">added</ins>" +
    "<del datetime=\"2026-12-27\">removed</del>");
  /* abbr expansion, address contact info, quoted
   * sources with and without cite, data/meter/
   * progress/output coherence, distinct dfns. */
  expectPageClean(
    "<abbr title=\"HyperText Markup Language\">HTML" +
    "</abbr>" +
    "<address>Team, <a href=\"mailto:t@example.com\">" +
    "t@example.com</a></address>" +
    "<blockquote cite=\"https://example.com/paper\">" +
    "<p>Quoted words.</p><footer>— <cite>Paper " +
    "Title</cite></footer></blockquote>" +
    "<q cite=\"/sources/paper\">short quote</q>" +
    "<data value=\"42\">42</data>" +
    "<data value=\"sku-1\">the first item</data>" +
    "<meter min=\"0\" max=\"10\" low=\"3\" high=\"8\" " +
    "optimum=\"9\" value=\"7\">7 of 10</meter>" +
    "<meter value=\"0.5\">half</meter>" +
    "<progress max=\"10\" value=\"4\">40%</progress>" +
    "<progress>working</progress>" +
    "<output>42</output>" +
    "<dfn>alpha</dfn> and <dfn>beta</dfn>");
  /* The whole inline family, non-empty; partial
   * emphasis nesting; nested kbd; img-alt content. */
  expectPageClean(
    "<mark>hit</mark> H<sub>2</sub>O x<sup>2</sup> " +
    "<kbd><kbd>Ctrl</kbd>+<kbd>C</kbd></kbd> " +
    "<samp>output</samp> <var>x</var> " +
    "<code>run()</code> <em>em</em> " +
    "<strong>strong <strong>stronger</strong></strong>" +
    " <b>bold</b> <i>term</i> <u>annotated</u> " +
    "<s>stale</s> <small>fine print</small> " +
    "<cite>Work Title</cite> <ins>new</ins> " +
    "<del>old</del> <code><img alt=\"diagram\">" +
    "</code>");
  /* Inline lang changes that change something, empty
   * lang (unknown), matching xml:lang, bdo with dir. */
  expectPageClean(
    "<html lang=\"en\"><body>" +
    "<span lang=\"fr-CA\">bonjour</span>" +
    "<span lang=\"zh-Hant-TW\">text</span>" +
    "<span lang=\"de-CH-1901\">text</span>" +
    "<span lang=\"x-private\">text</span>" +
    "<span lang=\"\">unknown</span>" +
    "<span lang=\"fr\" xml:lang=\"fr\">oui</span>" +
    "<bdo dir=\"rtl\">text</bdo><bdi>name</bdi>" +
    "</body></html>");
  /* Hidden and aria-hidden emptiness is the
   * decorative-icon shape, counted not judged;
   * foreign content and script strings skipped;
   * custom elements counted, not judged. */
  expectPageClean(
    "<i aria-hidden=\"true\"></i>" +
    "<div hidden><code></code><mark></mark></div>" +
    "<svg><code></code></svg>" +
    "<script>var s = '<abbr>x</abbr>';</script>" +
    "<my-term></my-term>");
  const hidden = ts.auditPage(
    "<i aria-hidden=\"true\"></i>");
  assert.equal(hidden.counts.hiddenInline, 1);
});

test("A142 time rules", () => {
  expectOnly("<time datetime=\"2026-02-30\">Feb 30" +
    "</time>", "time-datetime-invalid");
  expectOnly("<time datetime=\"2025-02-29\">x</time>" +
    "<ins datetime=\"2026-13-01\">y</ins>" +
    "<del datetime=\"25:00\">z</del>",
    "time-datetime-invalid", 3);
  expectOnly("<time datetime=\"2026-W54\">x</time>",
    "time-datetime-invalid");
  expectOnly("<time datetime=\"P\">x</time>",
    "time-datetime-invalid");
  expectOnly("<time>tomorrow</time>",
    "time-text-not-datetime");
  expectOnly(
    "<time datetime=\"2026-12-28\">2026-12-29</time>",
    "time-datetime-text-mismatch");
  expectOnly(
    "<time datetime=\"2026-12-28\">2025</time>",
    "time-datetime-text-mismatch");
  expectOnly("<time datetime=\"2026-12-28\"></time>",
    "time-empty");
});

test("A142 abbr/address/quote rules", () => {
  expectOnly("<abbr>HTML</abbr>", "abbr-title-missing");
  expectOnly("<abbr title=\"  \">HTML</abbr>",
    "abbr-title-missing");
  expectOnly("<abbr title=\"HTML\">HTML</abbr>",
    "abbr-title-redundant");
  expectOnly("<abbr title=\"HyperText\"></abbr>",
    "abbr-empty");
  expectOnly("<address> </address>", "address-empty");
  expectOnly("<address><h2>Contact</h2>team</address>",
    "address-forbidden-descendant");
  expectOnly("<address>team<address>inner</address>" +
    "</address>", "address-forbidden-descendant");
  expectOnly("<blockquote cite=\"javascript:void(0)\">" +
    "<p>words</p></blockquote>", "cite-url-invalid");
  expectOnly("<q cite=\"not a url\">words</q>",
    "cite-url-invalid");
  expectOnly("<blockquote> </blockquote>",
    "blockquote-empty");
  expectOnly("<q></q>", "q-empty");
  expectOnly("<q>\"quoted words\"</q>",
    "q-manual-quote-marks");
});

test("A142 data/meter/progress/output rules", () => {
  expectOnly("<data>42</data>", "data-value-missing");
  expectOnly("<data value=\"42\"></data>", "data-empty");
  expectOnly("<data value=\"42\">43</data>",
    "data-value-text-mismatch");
  expectOnly("<meter value=\"high\">x</meter>",
    "meter-value-invalid");
  expectOnly("<meter value=\"high\" max=\"lots\">x" +
    "</meter>", "meter-value-invalid", 2);
  expectOnly("<meter value=\"2\">x</meter>",
    "meter-range-incoherent");
  expectOnly("<meter min=\"0\" max=\"10\" low=\"8\" " +
    "high=\"2\" value=\"5\">x</meter>",
    "meter-range-incoherent");
  expectOnly("<meter min=\"10\" max=\"0\" value=\"5\">x" +
    "</meter>", "meter-range-incoherent");
  expectOnly("<progress max=\"0\" value=\"0\">x" +
    "</progress>", "progress-value-invalid");
  expectOnly("<progress value=\"half\">x</progress>",
    "progress-value-invalid");
  expectOnly("<progress max=\"1\" value=\"1.5\">x" +
    "</progress>", "progress-range-incoherent");
  expectOnly("<progress value=\"-1\">x</progress>",
    "progress-range-incoherent");
  expectOnly("<output></output>", "output-empty");
});

test("A142 dfn/inline/emphasis rules", () => {
  expectOnly("<dfn></dfn>", "dfn-empty");
  expectOnly("<dfn>outer <dfn>inner</dfn></dfn>",
    "dfn-nested");
  expectOnly("<dfn>alpha</dfn> <dfn>Alpha</dfn>",
    "dfn-duplicate-definition");
  expectOnly("<dfn title=\"alpha\">a</dfn> " +
    "<dfn>alpha</dfn> <dfn>alpha</dfn>",
    "dfn-duplicate-definition", 2);
  for (const tag of ["mark", "sub", "sup", "kbd",
      "samp", "var", "code", "em", "strong", "b", "i",
      "u", "s", "small", "cite", "ins", "del"])
    expectOnly("<" + tag + "></" + tag + ">",
      "inline-semantic-empty");
  expectOnly("<mark></mark><code> </code>",
    "inline-semantic-empty", 2);
  expectOnly("<strong><strong>x</strong></strong>",
    "emphasis-redundant-nesting");
  expectOnly("<em><em>x</em></em>",
    "emphasis-redundant-nesting");
  expectOnly("<u><a href=\"/x\">link</a></u>",
    "underline-link-confusion");
  expectOnly("<a href=\"/x\"><u>link</u></a>",
    "underline-link-confusion");
  expectOnly("<cite>https://example.com/paper</cite>",
    "cite-text-is-url");
});

test("A142 lang/bdo rules", () => {
  expectOnly("<span lang=\"en_US\">x</span>",
    "lang-invalid");
  expectOnly("<span lang=\"english\">x</span>",
    "lang-invalid");
  expectOnly("<html lang=\"en\"><body>" +
    "<span lang=\"en\">x</span></body></html>",
    "lang-redundant");
  expectOnly("<html lang=\"en\"><body><div lang=\"fr\">" +
    "<span lang=\"fr\">x</span></div></body></html>",
    "lang-redundant");
  expectOnly("<span lang=\"fr\" xml:lang=\"de\">x" +
    "</span>", "lang-xml-mismatch");
  expectOnly("<bdo>x</bdo>", "bdo-dir-invalid");
  expectOnly("<bdo dir=\"auto\">x</bdo>",
    "bdo-dir-invalid");
});

test("A142 fixture tree + inventory fail closed", () => {
  expectRule(auditFixture(page("<abbr>HTML</abbr>")),
    "abbr-title-missing", 1);
  const empty = auditFixture({ "site/index.html": null });
  assert.equal(empty.ok, false);
  assert.ok(details(empty).some((d) =>
    d.includes("text-semantics/inventory")));
  /* No known-legacy pins on the measured tree: a
   * defect at any path is a finding, never absorbed. */
  const applied = ts.applyKnownLegacy(
    "site/index.html",
    [{ rule: "abbr-title-missing", count: 1 }],
    CLEAN_PAGE);
  assert.deepEqual(applied.findings,
    [{ rule: "abbr-title-missing", count: 1 }]);
  assert.equal(applied.knownLegacy, 0);
});

test("A142 findings never echo values", () => {
  const sentinel = "SENTINEL-a142-value";
  const result = auditFixture(page(
    "<abbr>" + sentinel + "</abbr>" +
    "<time datetime=\"" + sentinel + "\">x</time>" +
    "<span lang=\"" + sentinel + "\">y</span>"));
  assert.equal(result.ok, false);
  assert.ok(!JSON.stringify(result).includes(sentinel),
    "sentinel leaked: " + JSON.stringify(result));
});

test("A142 standalone CLI exit codes", () => {
  const clean = spawnSync(process.execPath,
    [path.join(ROOT, "tools/text-semantics-audit.js")],
    { encoding: "utf8" });
  assert.equal(clean.status, 0, clean.stdout +
    clean.stderr);
  assert.ok(clean.stdout.includes(
    "text-semantics-audit: PASS"));
  assert.ok(clean.stdout.includes(
    "known-legacy pinned occurrences: 0"));
  const dir = fixtureTree(page("<abbr>HTML</abbr>"));
  try {
    const dirty = spawnSync(process.execPath,
      [path.join(ROOT, "tools/text-semantics-audit.js"),
        "--root", dir],
      { encoding: "utf8" });
    assert.equal(dirty.status, 1, dirty.stdout);
    assert.ok(dirty.stdout.includes(
      "text-semantics/abbr-title-missing: 1"));
    const usage = spawnSync(process.execPath,
      [path.join(ROOT, "tools/text-semantics-audit.js"),
        "--bogus"],
      { encoding: "utf8" });
    assert.equal(usage.status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
