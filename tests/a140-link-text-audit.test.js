"use strict";
/* A140 link-text / anchor semantics audit — pins +
 * mutation tests for the release-gate check in
 * tools/release-audit.js (link-text, rules in
 * tools/link-text-audit.js).
 *
 * A86 owns target=_blank rel tokens and dangerous
 * href schemes (counted here, never re-ruled), A87
 * button/control naming and img alt presence, A126
 * aria grammars and dangling references, A130
 * skip-link targets, A136 SVG links, internal-link
 * file resolution. A140 owns what a link is called:
 * unnamed and image-only-unnamed links, generic,
 * symbol-only, and raw-URL names, one name pointing
 * at several hrefs, one destination plus visible
 * text carrying several names (the broad same-href
 * count is inventory only, pinned below), empty /
 * fragment-only / query-only / whitespace hrefs,
 * missing same-page fragment targets, unwarned and
 * lying new-tab warnings, target typos and redundant
 * _self, generic/redundant image alt, label-in-name
 * mismatch, redundant aria-label, title-only and
 * redundant title names, mailto/tel name coherence —
 * split so no defect is double-counted.
 *
 * Real tree (9237c01): 21 pages, 3199 elements, 379
 * anchors, 0 areas, 379 links, all judged and named,
 * 21 aria-label, 0 aria-labelledby, 0 title, 0
 * image-only, 10 images in links, 17 svg in links,
 * 125 external / 220 internal / 33 fragment / 1
 * hash-route, 0 mailto/tel/other/dangerous scheme,
 * 124 target=_blank (16 warned), 12 skip links,
 * same-href multiple-names extra 50 (inventory),
 * 12 duplicate-name groups, 3 long names, 151
 * foreign elements skipped, 0 custom elements, 137
 * known-legacy pinned occurrences (108 unwarned
 * new-tab links on eleven pages, 26 duplicate-name
 * extra hrefs on five pages, 3 label-in-name
 * mismatches; owner copy cleanup, zero site/ bytes
 * changed).
 *
 * Mutations run on temp fixture trees / auditPage
 * only; the real site/ is never mutated. Every rule
 * is mutation-tested by name with exact counts, most
 * as the sole violation on the page. Findings must
 * carry path + rule + counts only — link text, names,
 * hrefs, and values never echoed.
 *
 * Limits: static markup only, simplified accessible-
 * name computation; no DOM, no CSS cascade,
 * JS-created/renamed links, class-based hiding,
 * cross-page consistency, screen-reader or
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
const lt = require(path.join(ROOT,
  "tools/link-text-audit.js"));

const CLEAN_PAGE = "<!DOCTYPE html><html lang=\"en\">" +
  "<head><title>t</title></head><body>" +
  "<a href=\"/\">Home</a>" +
  "</body></html>\n";

function fixtureTree(files) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "avx-a140-"));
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
  try { return lt.auditTree(dir); }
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
    d.includes("link-text/" + rule + ": " + count +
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
  assert.deepEqual(lt.auditPage(body).violations,
    [{ rule, count }], body);
}
function expectPageClean(body) {
  assert.deepEqual(lt.auditPage(body).violations, [],
    body);
}

test("A140 real tree: link surface pinned, clean", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.ltPages, 21);
  assert.equal(s.ltElements, 3199);
  assert.equal(s.ltAnchors, 379);
  assert.equal(s.ltAreas, 0);
  assert.equal(s.ltLinks, 379);
  assert.equal(s.ltAnchorsWithoutHref, 0);
  assert.equal(s.ltJudgedLinks, 379);
  assert.equal(s.ltHiddenLinks, 0);
  assert.equal(s.ltAriaHiddenLinks, 0);
  assert.equal(s.ltNamedLinks, 379);
  assert.equal(s.ltAriaLabelLinks, 21);
  assert.equal(s.ltAriaLabelledbyLinks, 0);
  assert.equal(s.ltTitleLinks, 0);
  assert.equal(s.ltImageOnlyLinks, 0);
  assert.equal(s.ltImagesInLinks, 10);
  assert.equal(s.ltSvgInLinks, 17);
  assert.equal(s.ltExternalLinks, 125);
  assert.equal(s.ltInternalLinks, 220);
  assert.equal(s.ltFragmentLinks, 33);
  assert.equal(s.ltHashRouteLinks, 1);
  assert.equal(s.ltMailtoLinks, 0);
  assert.equal(s.ltTelLinks, 0);
  assert.equal(s.ltOtherSchemeLinks, 0);
  assert.equal(s.ltDangerousSchemeLinks, 0);
  assert.equal(s.ltTargetBlankLinks, 124);
  assert.equal(s.ltTargetBlankWarnedLinks, 16);
  assert.equal(s.ltSkipLinks, 12);
  assert.equal(s.ltSameHrefMultipleNamesExtra, 50);
  assert.equal(s.ltDuplicateNameGroups, 12);
  assert.equal(s.ltLongNameLinks, 3);
  assert.equal(s.ltForeignElements, 151);
  assert.equal(s.ltCustomElements, 0);
  assert.equal(s.ltKnownLegacy, 137);
  assert.deepEqual(Object.keys(lt.KNOWN_LEGACY).sort(), [
    "site/404.html",
    "site/annexation/index.html",
    "site/disclosure.html",
    "site/disclosure/index.html",
    "site/domains/crypto/index.html",
    "site/domains/index.html",
    "site/faq.html",
    "site/gallery.html",
    "site/index.html",
    "site/log.html",
    "site/projects.html",
    "site/projects/index.html",
    "site/story.html",
    "site/updates.html",
  ]);
  const pinnedTotal = Object.values(lt.KNOWN_LEGACY)
    .flatMap((pins) => Object.values(pins))
    .reduce((a, b) => a + b, 0);
  assert.equal(pinnedTotal, 137);
  for (const rel of Object.keys(lt.KNOWN_LEGACY)) {
    const html = fs.readFileSync(
      path.join(ROOT, rel), "utf8");
    assert.ok(lt.KNOWN_LEGACY_MARKERS[rel].test(html),
      rel + " carries its pin marker");
  }
  assert.equal(lt.RULES.length, 25);
});

test("A140 clean shapes stay clean", () => {
  expectClean(auditFixture({}));
  expectPageClean("<p>No links.</p>");
  /* Named by content, aria-label containing the
   * visible label (quoted visible text matches its
   * unquoted label), aria-labelledby, image alt,
   * warned new-tab, sr-only warning text, fragment
   * to a real id, #top, hash route, skip link. */
  expectPageClean(
    "<a class=\"skip-link\" href=\"#content\">" +
    "Skip to content</a><main id=\"content\">" +
    "<a href=\"/\">Home</a>" +
    "<a href=\"https://example.com\" target=\"_blank\" " +
    "rel=\"noopener noreferrer\" " +
    "aria-label=\"View Annual report on X " +
    "(opens in a new tab)\">View “Annual report”</a>" +
    "<a href=\"/b\" target=\"_blank\" " +
    "rel=\"noopener noreferrer\">External report" +
    "<span class=\"sr-only\"> (opens in a new tab)" +
    "</span></a>" +
    "<span id=\"lbl\">Labelled report</span>" +
    "<a href=\"/c\" aria-labelledby=\"lbl\"></a>" +
    "<a href=\"/\"><img src=\"/mark.svg\" " +
    "alt=\"ApexVoidX home\"></a>" +
    "<a href=\"#content\">Back to content</a>" +
    "<a href=\"#top\">Top</a>" +
    "<a href=\"#/route\">Workspace</a></main>");
  /* Same name, same destination (index.html folds to
   * the directory form); same destination, different
   * names with different visible text (logo vs nav —
   * inventory only, not a finding). */
  expectPageClean(
    "<a href=\"./\">Home</a>" +
    "<a href=\"index.html\">Home</a>" +
    "<a href=\"/\">ApexVoidX platform root</a>");
  /* Hidden and aria-hidden links are counted, not
   * judged; an anchor without href is counted. */
  expectPageClean(
    "<div hidden><a href=\"/x\"></a></div>" +
    "<div aria-hidden=\"true\">" +
    "<a href=\"/y\">click here</a></div>" +
    "<a name=\"anchor\">Not a link</a>");
  /* Foreign content skipped; script strings are not
   * markup; custom elements counted, not judged;
   * dangerous schemes are A86's finding, counted
   * here without a duplicate rule. */
  expectPageClean(
    "<svg><a href=\"/x\"></a></svg>" +
    "<script>var s = '<a href=\"/y\"></a>';</script>" +
    "<my-link href=\"/z\"></my-link>");
  const dangerous = lt.auditPage(
    "<a href=\"javascript:void(0)\">Do thing</a>");
  assert.deepEqual(dangerous.violations, []);
  assert.equal(dangerous.counts.dangerousSchemeLinks, 1);
  /* mailto/tel names that say so. */
  expectPageClean(
    "<a href=\"mailto:team@example.com\">" +
    "team@example.com</a>" +
    "<a href=\"tel:+15551234567\">Call the team</a>");
});

test("A140 naming rules", () => {
  expectOnly("<a href=\"/x\"></a>", "link-unnamed");
  expectOnly("<a href=\"/x\">   </a>", "link-unnamed");
  /* A dangling aria-labelledby leaves the link
   * unnamed here; the reference itself is A126's. */
  expectOnly(
    "<a href=\"/x\" aria-labelledby=\"nope\">Report</a>",
    "link-unnamed");
  expectOnly(
    "<a href=\"/\"><img src=\"/mark.svg\" alt=\"\"></a>",
    "image-link-unnamed");
  expectOnly(
    "<a href=\"/\"><img src=\"/mark.svg\"></a>",
    "image-link-unnamed");
  expectOnly("<a href=\"/x\">click here</a>",
    "link-name-generic");
  expectOnly("<a href=\"/x\">Read more</a>",
    "link-name-generic");
  expectOnly(
    "<a href=\"/x\">Click here to read the report</a>",
    "link-name-generic");
  expectOnly("<a href=\"/x\">→</a>",
    "link-name-symbol-only");
  expectOnly(
    "<a href=\"https://example.com/report\">" +
    "https://example.com/report</a>",
    "link-name-is-url");
  expectOnly("<a href=\"/x\">www.example.com</a>",
    "link-name-is-url");
});

test("A140 name/href coherence rules", () => {
  expectOnly(
    "<a href=\"/a\">Report</a><a href=\"/b\">Report</a>",
    "duplicate-link-name-different-href");
  expectOnly(
    "<a href=\"/a\">Report</a><a href=\"/b\">Report</a>" +
    "<a href=\"/c\">Report →</a>",
    "duplicate-link-name-different-href", 2);
  /* Same destination, same visible text, different
   * accessible names; the aria-label still contains
   * the visible label, so label-in-name stays clean. */
  expectOnly(
    "<a href=\"/a\">Report</a>" +
    "<a href=\"/a\" aria-label=\"Annual report\">" +
    "Report</a>",
    "same-href-same-text-different-name");
});

test("A140 href shape rules", () => {
  expectOnly("<a href=\"\">Report</a>", "href-empty");
  expectOnly("<a href=\"  \">Report</a>", "href-empty");
  expectOnly("<a href=\"#\">Report</a>",
    "href-fragment-only");
  expectOnly("<a href=\"?page=2\">Report</a>",
    "href-query-only");
  expectOnly("<a href=\" /report \">Report</a>",
    "href-whitespace");
  expectOnly("<a href=\"/my report\">Report</a>",
    "href-whitespace");
  expectOnly("<a href=\"#nope\">Report</a>",
    "fragment-target-missing");
  /* A missing skip target is A130's alone. */
  expectPageClean(
    "<a class=\"skip-link\" href=\"#nope\">" +
    "Skip to content</a>");
});

test("A140 target rules", () => {
  expectOnly(
    "<a href=\"https://example.com\" target=\"_blank\" " +
    "rel=\"noopener noreferrer\">Report</a>",
    "target-blank-without-warning");
  expectOnly(
    "<a href=\"/report\">Report (opens in a new tab)</a>",
    "warning-without-new-tab");
  expectOnly("<a href=\"/report\" target=\"blank\">" +
    "Report</a>", "target-blank-typo");
  expectOnly("<a href=\"/report\" target=\"_self\">" +
    "Report</a>", "target-self-redundant");
});

test("A140 image alt rules", () => {
  expectOnly(
    "<a href=\"/\"><img src=\"/mark.svg\" alt=\"logo\">" +
    "</a>", "image-link-alt-generic");
  expectOnly(
    "<a href=\"/report\"><img src=\"/hero.png\" " +
    "alt=\"hero_image.png\"></a>",
    "image-link-alt-generic");
  expectOnly(
    "<map><area href=\"/x\" alt=\"image\"></map>",
    "image-link-alt-generic");
  expectOnly(
    "<a href=\"/report\"><img src=\"/hero.png\" " +
    "alt=\"Image of the annual report cover\">" +
    "Annual report</a>",
    "image-alt-redundant-phrase");
  expectOnly(
    "<a href=\"/report\"><img src=\"/hero.png\" " +
    "alt=\"Annual report\">Annual report</a>",
    "image-alt-redundant-with-link-text");
  /* An aria-label overriding the alt exempts it. */
  expectPageClean(
    "<a href=\"/\" aria-label=\"ApexVoidX home\">" +
    "<img src=\"/mark.svg\" alt=\"logo\"></a>");
});

test("A140 aria-label and title rules", () => {
  expectOnly(
    "<a href=\"/\" aria-label=\"Platform root\">" +
    "ApexVoidX Console</a>",
    "label-in-name-mismatch");
  expectOnly(
    "<a href=\"/report\" aria-label=\"Annual report\">" +
    "Annual report</a>", "aria-label-redundant");
  expectOnly(
    "<a href=\"/report\" title=\"Annual report\"></a>",
    "title-only-name");
  expectOnly(
    "<a href=\"/report\" title=\"Annual report\">" +
    "Annual report</a>", "title-redundant");
});

test("A140 mailto/tel rules", () => {
  expectOnly(
    "<a href=\"mailto:team@example.com\">Contact</a>",
    "mailto-link-name-mismatch");
  expectOnly("<a href=\"tel:+15551234567\">Contact</a>",
    "tel-link-name-mismatch");
});

test("A140 known-legacy pins are exact, marker-scoped", () => {
  const galleryRel = "site/gallery.html";
  const galleryShape = "<!DOCTYPE html><html><head>" +
    "<title>The Oddity Gallery — Oddity Console</title>" +
    "</head><body>" +
    "<a href=\"https://example.com/a\" target=\"_blank\" " +
    "rel=\"noopener noreferrer\">First exhibit</a>" +
    "<a href=\"https://example.com/b\" target=\"_blank\" " +
    "rel=\"noopener noreferrer\">Second exhibit</a>" +
    "</body></html>\n";
  /* Marker + pinned defect: known-legacy, clean. */
  const pinned = auditFixture(
    { [galleryRel]: galleryShape });
  expectClean(pinned);
  assert.equal(pinned.summary.ltKnownLegacy, 2);
  /* Marker + defect fixed: stale pin is a finding. */
  const fixed = auditFixture({ [galleryRel]:
    galleryShape.replaceAll("exhibit</a>",
      "exhibit (opens in a new tab)</a>") });
  expectRule(fixed, "target-blank-without-warning", 0);
  /* Marker + defect grown: finding with the pin. */
  const grown = auditFixture({ [galleryRel]:
    galleryShape.replace("</body>",
      "<a href=\"https://example.com/c\" " +
      "target=\"_blank\" rel=\"noopener noreferrer\">" +
      "Third exhibit</a></body>") });
  expectRule(grown, "target-blank-without-warning", 3);
  /* No marker at a pinned path: judged unpinned. */
  const shellPage = auditFixture({ [galleryRel]:
    page("<a href=\"https://example.com/a\" " +
      "target=\"_blank\" rel=\"noopener noreferrer\">" +
      "First exhibit</a>")["site/index.html"] });
  expectRule(shellPage,
    "target-blank-without-warning", 1);
  assert.equal(shellPage.summary.ltKnownLegacy, 0);

  const compiledRel = "site/annexation/index.html";
  const compiledShape = "<!DOCTYPE html><html><head>" +
    "<title>t</title></head><body>" +
    "<a href=\"#content\" class=\"sr-only " +
    "focus:not-sr-only\">Skip to content</a>" +
    "<main id=\"content\">" +
    "<a href=\"https://example.com/a\" target=\"_blank\" " +
    "rel=\"noopener noreferrer\">First post</a>" +
    "<a href=\"https://example.com/b\" target=\"_blank\" " +
    "rel=\"noopener noreferrer\">Second post</a>" +
    "<a href=\"https://example.com/c\" target=\"_blank\" " +
    "rel=\"noopener noreferrer\">Third post</a>" +
    "</main></body></html>\n";
  const compiledPinned = auditFixture(
    { [compiledRel]: compiledShape });
  expectClean(compiledPinned);
  assert.equal(compiledPinned.summary.ltKnownLegacy, 3);
  const compiledShell = auditFixture({ [compiledRel]:
    page("<a href=\"https://example.com/a\" " +
      "target=\"_blank\" rel=\"noopener noreferrer\">" +
      "First post</a>")["site/index.html"] });
  expectRule(compiledShell,
    "target-blank-without-warning", 1);
});

test("A140 fixture tree + inventory fail closed", () => {
  expectRule(auditFixture(page(
    "<a href=\"/x\"></a>")), "link-unnamed", 1);
  const empty = auditFixture({ "site/index.html": null });
  assert.equal(empty.ok, false);
  assert.ok(details(empty).some((d) =>
    d.includes("link-text/inventory")));
});

test("A140 findings never echo values", () => {
  const sentinel = "SENTINEL-a140-value";
  const result = auditFixture(page(
    "<a href=\"#" + sentinel + "\" aria-label=\"" +
    sentinel + "\" title=\"" + sentinel + "\">" +
    sentinel + " visible</a>"));
  assert.equal(result.ok, false);
  assert.ok(!JSON.stringify(result).includes(sentinel),
    "sentinel leaked: " + JSON.stringify(result));
});

test("A140 standalone CLI exit codes", () => {
  const clean = spawnSync(process.execPath,
    [path.join(ROOT, "tools/link-text-audit.js")],
    { encoding: "utf8" });
  assert.equal(clean.status, 0, clean.stdout +
    clean.stderr);
  assert.ok(clean.stdout.includes(
    "link-text-audit: PASS"));
  assert.ok(clean.stdout.includes(
    "known-legacy pinned occurrences: 137"));
  const dir = fixtureTree(page("<a href=\"/x\"></a>"));
  try {
    const dirty = spawnSync(process.execPath,
      [path.join(ROOT, "tools/link-text-audit.js"),
        "--root", dir],
      { encoding: "utf8" });
    assert.equal(dirty.status, 1, dirty.stdout);
    assert.ok(dirty.stdout.includes(
      "link-text/link-unnamed: 1"));
    const usage = spawnSync(process.execPath,
      [path.join(ROOT, "tools/link-text-audit.js"),
        "--bogus"],
      { encoding: "utf8" });
    assert.equal(usage.status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
