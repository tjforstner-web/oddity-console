"use strict";
/* A100 HTML structure audit — pins + mutation tests for the
 * release-gate check in tools/release-audit.js (html-structure,
 * rules in tools/html-structure-audit.js).
 *
 * Coverage checked first, not duplicated: duplicate ids and html
 * lang are A87, dangerous schemes and _blank anchor rel are A86,
 * JSON-LD closure is A98, and A49 stays stricter (iframe and
 * form action banned outright in tests/a49-security.test.js).
 * A100 adds the uncovered structure classes: doctype, duplicate
 * attributes, unclosed/mismatched/stray tags honouring optional
 * end tags, self-closing non-void syntax, interactive content
 * nested in <a>/<button>, nested form / invalid method / _blank
 * form target, iframe title, second head/body, malformed and
 * unterminated markup.
 *
 * Real tree: exact measured state pinned (21 pages, 3350
 * elements, 2 forms, 0 iframes, 685 interactive elements, empty
 * known-legacy pin set, zero violations on the seven compiled
 * legacy pages). No defect was found at A100, so no site/ bytes
 * changed and no CACHE_VERSION bump was required; compiled
 * pages were not hand-edited.
 *
 * Mutations run on temp fixture trees only; the real site/ is
 * never mutated. Findings must carry page + rule + counts only —
 * attribute values are never echoed.
 *
 * Limits: static markup only, hand-rolled tokenizer (no
 * adoption-agency/foster-parenting reconstruction, noscript
 * audited as markup, JS-built DOM invisible). Same-model tests
 * are not independent verification. Rating stays 3.8/5; no
 * deploy. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const TOOL = path.join(ROOT, "tools", "release-audit.js");
const STRUCTURE_TOOL = path.join(ROOT, "tools",
  "html-structure-audit.js");
const { audit, COMPILED_LEGACY_PAGES } = require(TOOL);
const structure = require(STRUCTURE_TOOL);
const BASE = "https://tjforstner-web.github.io/oddity-console";
/* font-src 'none': the fixture loads no @font-face CSS,
 * and A116 fails an allowed-but-unused font source. */
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; " +
  "img-src 'self'; font-src 'none'; connect-src 'self'; " +
  "worker-src 'self'; frame-src 'none'; media-src 'none'; " +
  "manifest-src 'self'; object-src 'none'; base-uri 'self'; " +
  "form-action 'none'";

/* Unique title + description per page, full og trio + twitter
 * card, as the A96 gate requires of a clean hand-written page. */
let pageSeq = 0;
function page(body, headExtra) {
  pageSeq += 1;
  return "<!DOCTYPE html>\n<html lang=\"en\"><head>" +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"" + CSP + "\">" +
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">" +
    "<title>Fixture " + pageSeq + "</title>" +
    "<meta name=\"description\" content=\"Fixture page " + pageSeq +
    " description for html-structure tests.\">" +
    "<meta property=\"og:title\" content=\"Fixture " + pageSeq + " og\">" +
    "<meta property=\"og:description\" content=\"Fixture page " +
    pageSeq + " og description for tests.\">" +
    "<meta property=\"og:type\" content=\"website\">" +
    "<meta name=\"twitter:card\" content=\"summary_large_image\">" +
    (headExtra || "") +
    "</head><body>" + body + "</body></html>\n";
}
const canonical = (url) =>
  "<link rel=\"canonical\" href=\"" + url + "\">";

/* Minimal tree satisfying every check, shaped like the real one:
 * JS-handled forms with no action/method are not defects (CSP
 * form-action 'none'; A49 bans form action), so the home page
 * carries one, as the real tree does. */
function buildFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a100-"));
  const write = (rel, content) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  };
  write("site/index.html", page(
    "<h1>Home</h1>" +
    "<link rel=\"stylesheet\" href=\"assets/console.css\">" +
    "<a href=\"intelligence/\">Intelligence</a>" +
    "<a href=\"faq.html\">FAQ twin</a>" +
    "<form id=\"scanner-form\"><label>Claim " +
    "<input type=\"text\" name=\"claim\"></label>" +
    "<button type=\"submit\">Scan</button></form>" +
    "<script src=\"assets/grader.js\"></script>" +
    "<script src=\"assets/console.js\"></script>",
    "<meta name=\"robots\" content=\"index,follow\">" +
    canonical(BASE + "/")));
  write("site/intelligence/index.html", page(
    "<h1>Intel</h1>" +
    "<link rel=\"stylesheet\" href=\"../assets/console.css\">" +
    "<a href=\"../\">Home</a>" +
    "<script src=\"../assets/intelligence.js\"></script>",
    canonical(BASE + "/intelligence/")));
  write("site/404.html", page("<h1>Not found.</h1>"));
  write("site/faq.html", page(
    "<h1>FAQ</h1><a href=\"./\">Home</a>"));
  write("site/scanner/index.html", page("<h1>Moved.</h1>",
    "<meta name=\"robots\" content=\"noindex, nofollow\">" +
    canonical(BASE + "/"))
    .replace(/<meta name="description"[^>]*>/, "")
    .replace(/<meta property="og:[^>]*>/g, "")
    .replace(/<meta name="twitter:[^>]*>/g, ""));
  write("site/assets/console.css", "body { color: #111; }\n");
  /* A106: one valid media file; JS-referenced below so A92
   * marks it referenced (media inventory anti-vacuity). */
  write("site/favicon.svg",
    "<svg xmlns=\"http://www.w3.org/2000/svg\" " +
    "viewBox=\"0 0 32 32\"><rect width=\"32\" " +
    "height=\"32\"/></svg>\n");
  write("site/assets/console.js",
    "\"use strict\";\nfetch(new URL(\"data/status-log.json\", " +
    "document.baseURI));\n" +
    "var favicon = \"favicon.svg\";\n");
  write("site/assets/intelligence.js",
    "\"use strict\";\nfetch(\"../data/intelligence-signals.json\");\n");
  write("site/assets/aci.js", "\"use strict\";\n/* fixture engine */\n");
  fs.copyFileSync(path.join(ROOT, "site/assets/grader.js"),
    path.join(dir, "site/assets/grader.js"));
  write("site/data/status-log.json",
    "{\"schemaVersion\": 1, \"entries\": []}\n");
  write("site/data/intelligence-signals.json", JSON.stringify({
    schemaVersion: 2,
    signals: ["sig-001", "sig-002", "sig-003"].map((id) =>
      ({ id, date: "2026-12-12", category: "signals",
        topic: "Fixture topic", observation: "Fixture observation.",
        signalStrength: 50, evidenceGrade: null,
        status: "Observed", published: true,
        verdict: "Fixture verdict." })),
  }, null, 2) + "\n");
  write("site/sw.js",
    "\"use strict\";\n" +
    "var CORE_PAGES = [\"./\", \"intelligence/\", \"404.html\"];\n" +
    "var PRECACHE = CORE_PAGES.concat([\n" +
    "  \"assets/console.css\",\n" +
    "  \"assets/console.js\",\n" +
    "  \"assets/grader.js\",\n" +
    "  \"assets/intelligence.js\",\n" +
    "  \"data/intelligence-signals.json\",\n" +
    "  \"data/status-log.json\"\n" +
    "]);\n");
  write("site/robots.txt",
    "User-agent: *\nAllow: /\n" +
    "Sitemap: https://tjforstner-web.github.io/oddity-console/sitemap.xml\n");
  write("site/sitemap.xml",
    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset>\n" +
    "<url><loc>" + BASE + "/</loc></url>\n" +
    "<url><loc>" + BASE + "/intelligence/</loc></url>\n" +
    "</urlset>\n");
  const aciHash = crypto.createHash("sha256")
    .update(fs.readFileSync(path.join(dir, "site/assets/aci.js")))
    .digest("hex");
  write("SHA256SUMS", aciHash + "  site/assets/aci.js\n");
  return dir;
}

function withFixture(mutate) {
  const dir = buildFixture();
  try {
    if (mutate) mutate(dir);
    return audit(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
function edit(dir, rel, fn) {
  const full = path.join(dir, rel);
  fs.writeFileSync(full, fn(fs.readFileSync(full, "utf8")));
}
function expectHs(result, detailRe) {
  assert.equal(result.ok, false,
    "audit must fail closed; findings: " +
    JSON.stringify(result.findings));
  const hit = result.findings.find((f) =>
    f.check === "html-structure" && detailRe.test(f.detail));
  assert.ok(hit, "expected [html-structure] finding matching " +
    detailRe + "; got " + JSON.stringify(result.findings));
  return hit;
}
const addToBody = (extra) => (dir) =>
  edit(dir, "site/404.html", (t) =>
    t.replace("</body>", extra + "</body>"));

test("A100 real tree: exact html-structure state pinned", () => {
  const result = audit(ROOT);
  assert.deepEqual(result.findings, []);
  assert.equal(result.ok, true);
  const s = result.summary;
  assert.equal(s.htmlPages, 21);
  assert.equal(s.hsElements, 3350);
  assert.equal(s.hsForms, 2);
  assert.equal(s.hsIframes, 0);
  assert.equal(s.hsInteractive, 685);
  assert.equal(s.hsKnownLegacy, 0);
  assert.deepEqual(structure.KNOWN_LEGACY, {});
  /* The seven compiled legacy pages are structurally clean:
   * any defect appearing there is a new-class finding, never
   * a hand-edit. */
  assert.equal(COMPILED_LEGACY_PAGES.size, 7);
  for (const rel of COMPILED_LEGACY_PAGES) {
    const html = fs.readFileSync(path.join(ROOT, "site", rel), "utf8");
    assert.deepEqual(structure.auditPage(html).violations, [],
      "compiled legacy page clean: site/" + rel);
  }
});

test("A100 synthetic clean fixture passes with exact counts", () => {
  const result = withFixture(null);
  assert.deepEqual(result.findings, []);
  assert.equal(result.summary.hsForms, 1);
  assert.equal(result.summary.hsIframes, 0);
  assert.equal(result.summary.hsKnownLegacy, 0);

  /* Valid form shapes pass: method dialog, _blank with both rel
   * tokens, titled iframe (A49 bans both outright in the real
   * tree; this is the gate floor). The dialog-method form sits
   * inside a named dialog so the fixture also stays clean under
   * the A134 disclosure-dialog check; the form shape is the
   * thing under test here. */
  const valid = withFixture(addToBody(
    "<dialog aria-label=\"Fixture dialog\">" +
    "<form method=\"dialog\" target=\"_blank\" " +
    "rel=\"noopener noreferrer\">" +
    "<button type=\"submit\">Close</button></form>" +
    "</dialog>" +
    "<iframe title=\"Fixture frame\"></iframe>"));
  assert.deepEqual(valid.findings, []);
  assert.equal(valid.summary.hsForms, 2);
  assert.equal(valid.summary.hsIframes, 1);
});

test("A100 passing shapes: optional closes, SVG, raw text", () => {
  const optional = withFixture(addToBody(
    "<ul><li>one<li>two</ul>" +
    "<p>para<div>block</div>" +
    "<dl><dt>term<dd>def<dt>term2<dd>def2</dl>" +
    /* Caption/scope/second column keep the fixture
     * clean under the A128 table-semantics check and
     * aria-hidden keeps the svg clean under the A136
     * svg-semantics check; the optional closes are the
     * shape under test here. */
    "<table><caption>c</caption><thead><tr>" +
    "<th scope=\"col\">h<th scope=\"col\">i" +
    "<tbody><tr><td>a<td>b<tr><td>c<td>d</table>" +
    "<label>Pick <select name=\"pick\">" +
    "<optgroup label=\"g\"><option>a<option>b" +
    "<optgroup label=\"h\"><option>c</select></label>" +
    "<svg aria-hidden=\"true\" viewBox=\"0 0 1 1\">" +
    "<path d=\"M0 0\"/>" +
    "<circle r=\"1\"></circle></svg>"));
  assert.deepEqual(optional.findings, []);

  /* Raw-text/RCDATA/comment content is not markup. */
  const wrap = (body) =>
    "<!DOCTYPE html><html><body>" + body + "</body></html>";
  for (const body of [
    "<script>if (a<b) { s = \"</div>\"; }</script><p>x</p>",
    "<style>a > b { color: red; }</style><p>x</p>",
    "<textarea></div></textarea>",
    "<!-- </div> <span> --><p>x</p>",
    "<button>Go <input type=\"hidden\" name=\"h\"></button>",
  ])
    assert.deepEqual(structure.auditPage(wrap(body)).violations, [],
      "clean shape: " + body.slice(0, 40));
});

test("A100 mutation: duplicate attributes", () => {
  const marker = "DUP-MARKER-" + "D".repeat(24);
  const dup = withFixture(addToBody(
    "<div class=\"a\" class=\"" + marker + "\"></div>"));
  const hit = expectHs(dup, /structure\/duplicate-attribute: 1 /);
  assert.equal(hit.path, "site/404.html");
  assert.ok(!JSON.stringify(dup.findings).includes(marker),
    "finding must never echo the attribute value");

  /* Case-insensitive, including SVG camelCase adjustment. */
  expectHs(withFixture(addToBody("<div ID=\"a\" id=\"b\"></div>")),
    /structure\/duplicate-attribute: 1 /);
  expectHs(withFixture(addToBody(
    "<svg viewBox=\"0 0 1 1\" viewbox=\"0 0 2 2\"></svg>")),
    /structure\/duplicate-attribute: 1 /);
  /* Three occurrences count the two beyond the first. */
  expectHs(withFixture(addToBody(
    "<div class=\"a\" class=\"b\" class=\"c\"></div>")),
    /structure\/duplicate-attribute: 2 /);
});

test("A100 mutation: mismatched, stray, unclosed, self-closing", () => {
  expectHs(withFixture(addToBody("<div><span></div>")),
    /structure\/mismatched-close: 1 /);
  expectHs(withFixture(addToBody("<div><span><b></div>")),
    /structure\/mismatched-close: 2 /);
  /* A non-optional element above an implied close still counts. */
  expectHs(withFixture(addToBody("<p><span>x<div>y</div>")),
    /structure\/mismatched-close: 1 /);

  expectHs(withFixture(addToBody("</span>")),
    /structure\/stray-close: 1 /);
  /* Void end tags and </p> with no open <p> are stray. */
  expectHs(withFixture(addToBody("</br></p>")),
    /structure\/stray-close: 2 /);

  const unclosed = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace("</body></html>", "<div><span>")));
  expectHs(unclosed, /structure\/unclosed-tag: 2 /);

  /* <div/> stays open in browsers: the slash is the defect and
   * </body> then forces it shut. */
  const selfClosing = withFixture(addToBody("<div/><p>x</p>"));
  expectHs(selfClosing, /structure\/self-closing-non-void: 1 /);
  expectHs(selfClosing, /structure\/mismatched-close: 1 /);
});

test("A100 mutation: nested interactive content", () => {
  /* Parser-shaped: the second <a> closes the first, so one end
   * tag balances the source. */
  expectHs(withFixture(addToBody(
    "<a href=\"faq.html\">outer<a href=\"faq.html\">inner</a>")),
    /structure\/nested-interactive: 1 /);
  expectHs(withFixture(addToBody(
    "<a href=\"faq.html\"><button type=\"button\">Go</button></a>")),
    /structure\/nested-interactive: 1 /);
  expectHs(withFixture(addToBody(
    "<button type=\"button\"><a href=\"faq.html\">Go</a></button>")),
    /structure\/nested-interactive: 1 /);
  expectHs(withFixture(addToBody(
    "<button type=\"button\">Go" +
    "<input type=\"text\" aria-label=\"x\"></button>")),
    /structure\/nested-interactive: 1 /);
  expectHs(withFixture(addToBody(
    "<button type=\"button\">outer" +
    "<button type=\"button\">inner</button>")),
    /structure\/nested-interactive: 1 /);
});

test("A100 mutation: form nesting, method, _blank target", () => {
  /* Parser ignores the inner form; one end tag closes the outer. */
  expectHs(withFixture(addToBody("<form><form></form>")),
    /structure\/nested-form: 1 /);

  const marker = "method-marker-value";
  const badMethod = withFixture(addToBody(
    "<form method=\"" + marker + "\"></form>"));
  expectHs(badMethod, /structure\/form-method-invalid: 1 /);
  assert.ok(!JSON.stringify(badMethod.findings).includes(marker),
    "finding must never echo the method value");
  expectHs(withFixture(addToBody("<form method=\"\"></form>")),
    /structure\/form-method-invalid: 1 /);

  expectHs(withFixture(addToBody(
    "<form target=\"_blank\"></form>")),
    /structure\/form-blank-target: 1 /);
  expectHs(withFixture(addToBody(
    "<form target=\"_blank\" rel=\"noopener\"></form>")),
    /structure\/form-blank-target: 1 /);
});

test("A100 mutation: iframe title and doctype", () => {
  expectHs(withFixture(addToBody("<iframe></iframe>")),
    /structure\/iframe-title: 1 /);
  expectHs(withFixture(addToBody("<iframe title=\"  \"></iframe>")),
    /structure\/iframe-title: 1 /);

  const missing = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace("<!DOCTYPE html>\n", "")));
  expectHs(missing, /structure\/doctype: 1 /);
  const legacy = withFixture((dir) =>
    edit(dir, "site/404.html", (t) => t.replace("<!DOCTYPE html>",
      "<!DOCTYPE HTML PUBLIC \"-//W3C//DTD HTML 4.01//EN\">")));
  expectHs(legacy, /structure\/doctype: 1 /);
  const second = withFixture(addToBody("<!DOCTYPE html>"));
  expectHs(second, /structure\/doctype: 1 /);
});

test("A100 mutation: malformed, unterminated, root structure", () => {
  expectHs(withFixture(addToBody("<?php echo 1 ?><p>x</p>")),
    /structure\/malformed-markup: 1 /);
  expectHs(withFixture(addToBody("<div></div class=\"x\">")),
    /structure\/malformed-markup: 1 /);
  expectHs(withFixture(addToBody("<div id=\"a\"class=\"b\"></div>")),
    /structure\/malformed-markup: 1 /);

  const comment = withFixture((dir) =>
    edit(dir, "site/404.html", (t) => t + "<!-- never closed"));
  expectHs(comment, /structure\/unterminated-markup: 1 /);
  const tag = withFixture((dir) =>
    edit(dir, "site/404.html", (t) =>
      t.replace("</body></html>", "<div class=\"x\"")));
  expectHs(tag, /structure\/unterminated-markup: 1 /);

  expectHs(withFixture(addToBody("<body></body>")),
    /structure\/root-structure: 1 /);
});

test("A100 findings carry counts only, never values", () => {
  const marker = "VALUE-MARKER-" + "V".repeat(24);
  const result = withFixture(addToBody(
    "<div title=\"" + marker + "\" title=\"" + marker + "\">" +
    "<span></div>" +
    "<form method=\"" + marker + "\" target=\"_blank\"></form>" +
    "<iframe title=\"\"></iframe>"));
  assert.equal(result.ok, false);
  assert.ok(result.findings.some((f) =>
    f.check === "html-structure"));
  assert.ok(!JSON.stringify(result.findings).includes(marker),
    "no finding may echo an attribute value");
  for (const f of result.findings.filter((x) =>
      x.check === "html-structure"))
    assert.match(f.detail,
      /^structure\/[a-z-]+: \d+ occurrence\(s\)$/);
});

test("A100 CLI: summary lines carry the structure counts", () => {
  const human = execFileSync(process.execPath, [TOOL],
    { cwd: ROOT, encoding: "utf8" });
  assert.match(human, /release-audit: PASS/);
  assert.match(human,
    /html-structure: 3350 elements; forms 2; iframes 0; interactive elements 685; known-legacy pinned occurrences: 0/);
  const json = JSON.parse(execFileSync(process.execPath,
    [TOOL, "--json"], { cwd: ROOT, encoding: "utf8" }));
  assert.equal(json.ok, true);
  assert.equal(json.summary.hsElements, 3350);
  assert.equal(json.summary.hsForms, 2);

  const standalone = execFileSync(process.execPath,
    [STRUCTURE_TOOL], { cwd: ROOT, encoding: "utf8" });
  assert.match(standalone, /html-structure-audit: PASS/);
  assert.match(standalone,
    /html pages: 21; elements: 3350; forms: 2; iframes: 0/);
});
