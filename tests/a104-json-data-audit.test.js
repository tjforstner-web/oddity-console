"use strict";
/* A104 public JSON/data audit — pins + mutation tests for the
 * release-gate check in tools/release-audit.js (json-data,
 * rules in tools/json-data-audit.js).
 *
 * Coverage checked first, not duplicated blindly: the
 * release-audit `signals` check already pins sig-001..003
 * published:true and stays unweakened (overlap on published
 * shape is deliberate); tests/public-json-drafts.test.js
 * bans draft markers and pins the status-log length; A92
 * inventories seed.json as pinned-unreferenced; sw-precache
 * owns fetched-JSON presence. A104 adds the .json inventory
 * with unknown files failing closed, a strict parse that
 * detects duplicate keys (JSON.parse collapses them, so a
 * duplicated "published" could hide a draft), schema/shape
 * pins mirroring the shipped consumers, unique ids, and the
 * seed.js generated-twin equality check.
 *
 * Real tree: exact measured state pinned below (3 JSON
 * files, 315778 bytes, signals 3, status entries 14, seed
 * milestones 13 / checklists 5 (45 items) / list items 52 /
 * conflicts 8 / differences 5, empty known-legacy set). No
 * defect was found at A104, so no site/ bytes changed and
 * no CACHE_VERSION bump was required. Record counts are
 * pinned here, not gate constants (see tool header).
 *
 * Mutations run on temp fixture trees / in-memory text
 * only; the real site/ is never mutated. Findings must
 * carry path + rule + counts only — values are never
 * echoed.
 *
 * Limits: shape, not truth; link liveness and claim
 * accuracy unverified. Same-model tests are not
 * independent verification. Rating stays 3.8/5; no deploy. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const TOOL = path.join(ROOT, "tools", "release-audit.js");
const JSON_TOOL = path.join(ROOT, "tools", "json-data-audit.js");
const { audit } = require(TOOL);
const jsonData = require(JSON_TOOL);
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
    " description for json-data tests.\">" +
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a104-"));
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
function expectJson(result, detailRe) {
  assert.equal(result.ok, false,
    "audit must fail closed; findings: " +
    JSON.stringify(result.findings));
  const hit = result.findings.find((f) =>
    f.check === "json-data" && detailRe.test(f.detail));
  assert.ok(hit, "expected [json-data] finding matching " +
    detailRe + "; got " + JSON.stringify(result.findings));
  return hit;
}
const writeIn = (dir, rel, content) => {
  const full = path.join(dir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
};

/* Minimal schema-valid records for unit mutations. */
const validSignal = (id) => ({
  id: id || "sig-001", date: "2026-12-12", category: "signals",
  topic: "Topic", observation: "Observation.",
  signalStrength: 50, evidenceGrade: null, status: "Observed",
  published: true, verdict: "Verdict.",
});
const validEntry = (id) => ({
  id: id || "123", date: "2026-11-29T13:19:00-05:00",
  category: "Latest", title: "Title", summary: "Summary.",
  url: "https://x.com/ApexVoidX/status/" + (id || "123"),
  tags: ["a", "b"],
});
const validSeed = () => ({
  app: "apexvoidx-workspace", seed_version: 1,
  built_from: "project/x", archive_snapshot: "archive/x",
  label: "Label.",
  milestones: [{
    n: 32, id: "M032", title: "Title", title_src: {},
    written: {}, written_iso_derived: "2026-12-08T14:57:00-05:00",
    history: {}, work_minutes_derived: [], question: [],
    fields: {}, see_also: {}, limitations: [], findings: {},
    failed_runs: [], extras: [], evidence_files: [],
    report: "report", origin: "origin",
  }],
  lists: {
    mismatches: [{ id: "mm1", raised_in: 32, text: "Text.",
      status: "open", statement: {} }],
    blocked: [], actions: [],
  },
  checklists: [{ id: "archive", title: "Archive",
    intro: "Intro.", items: [{ id: "a1", text: "Item.",
      checked_in: [], sources: [] }] }],
  compare: {
    metrics: [{ key: "k1", label: "Label", unit: "x" }],
    windows: [{ id: "w1", label: "W", kind: "k",
      milestone: 32, metrics: {} }],
    horizons: [{ horizon: "1h", src: "s", line: 1, quote: "q",
      normal_n: 1, normal_median: 1, normal_p10_p90: "a-b",
      normal_lt01: 0, on_pumpswap: 0, mayhem_n: 1,
      mayhem_median: 1, mayhem_lt01: 0 }],
    coverage: [{ horizon: "1h", src: "s", line: 1, quote: "q",
      ok: 1, not_yet: 0, unresolved: 0 }],
    note: "Note.",
  },
  differences: [{ text: "Diff.", kind: "checked by this build" }],
  conflicts: [{ id: "cf1", text: "Conflict.", sources: [{}] }],
  status_codes: { value: "CV", src: "s", line: 7, quote: "q" },
});
const SIGNALS_REL = "data/intelligence-signals.json";
const STATUS_REL = "data/status-log.json";
const SEED_REL = "research/data/seed.json";
function unitViolations(rel, value) {
  const text = typeof value === "string"
    ? value : JSON.stringify(value);
  return jsonData.auditJsonText(rel, text).violations;
}
function expectRule(rel, value, rule) {
  const violations = unitViolations(rel, value);
  assert.ok(violations.some((v) => v.rule === rule),
    "expected rule " + rule + " for " + rel + "; got " +
    JSON.stringify(violations));
}
function expectClean(rel, value) {
  assert.deepEqual(unitViolations(rel, value), [],
    "expected clean " + rel);
}

test("A104 real tree: exact json inventory and counts pinned", () => {
  const result = audit(ROOT);
  assert.deepEqual(result.findings, []);
  assert.equal(result.ok, true);
  const s = result.summary;
  assert.equal(s.jsonFiles, 3);
  assert.equal(s.jsonBytes, 315778);
  assert.equal(s.jsonKnownFiles, 3);
  assert.equal(s.jsonUnknownFiles, 0);
  assert.equal(s.jsonSignals, 3);
  assert.equal(s.jsonStatusEntries, 14);
  assert.equal(s.jsonSeedMilestones, 13);
  assert.equal(s.jsonSeedChecklists, 5);
  assert.equal(s.jsonSeedChecklistItems, 45);
  assert.equal(s.jsonSeedListItems, 52);
  assert.equal(s.jsonSeedConflicts, 8);
  assert.equal(s.jsonSeedDifferences, 5);
  assert.equal(s.jsonSeedCompareMetrics, 15);
  assert.equal(s.jsonSeedCompareWindows, 4);
  assert.equal(s.jsonSeedCompareHorizons, 4);
  assert.equal(s.jsonSeedCompareCoverage, 6);
  assert.equal(s.jsonSeedJsTwin, 1);
  assert.equal(s.jsonKnownLegacy, 0);
  assert.deepEqual(jsonData.KNOWN_LEGACY, {});
  assert.deepEqual(jsonData.KNOWN_FILES, [
    "data/intelligence-signals.json",
    "data/status-log.json",
    "research/data/seed.json",
  ]);
  /* Per-file byte pins: silent growth/shrinkage of shipped
   * data fails here and forces a deliberate re-pin. */
  const bytes = (rel) =>
    fs.statSync(path.join(ROOT, "site", rel)).size;
  assert.equal(bytes(SIGNALS_REL), 1501);
  assert.equal(bytes(STATUS_REL), 5452);
  assert.equal(bytes(SEED_REL), 308825);
  /* Standalone audit agrees with the gate. */
  const standalone = jsonData.auditTree(ROOT);
  assert.deepEqual(standalone.findings, []);
  assert.equal(standalone.summary.jsonFiles, 3);
});

test("A104 synthetic clean fixture passes with exact counts", () => {
  const result = withFixture(null);
  assert.deepEqual(result.findings, []);
  assert.equal(result.summary.jsonFiles, 2);
  assert.equal(result.summary.jsonKnownFiles, 2);
  assert.equal(result.summary.jsonUnknownFiles, 0);
  assert.equal(result.summary.jsonSignals, 3);
  assert.equal(result.summary.jsonStatusEntries, 0);
  assert.equal(result.summary.jsonSeedJsTwin, 0);
});

test("A104 gate mutation: unknown JSON file fails closed", () => {
  const result = withFixture((dir) =>
    writeIn(dir, "site/data/extra.json", "{\"a\": 1}\n"));
  const hit = expectJson(result, /json-data\/unknown-file: 1 /);
  assert.equal(hit.path, "site/data/extra.json");
  assert.equal(result.summary.jsonUnknownFiles, 1);
});

test("A104 gate mutation: malformed and duplicate-key JSON", () => {
  expectJson(withFixture((dir) =>
    writeIn(dir, "site/data/status-log.json",
      "{\"schemaVersion\": 1, \"entries\": [],}\n")),
    /json-data\/parse-error: 1 /);
  /* The duplicate-key case JSON.parse cannot see: a second
   * "published" collapsing over the first. */
  const dup = withFixture((dir) =>
    edit(dir, "site/data/intelligence-signals.json", (t) =>
      t.replace("\"published\": true",
        "\"published\": false, \"published\": true")));
  expectJson(dup, /json-data\/duplicate-key: 1 /);
});

test("A104 gate mutation: schema pins and published shape", () => {
  expectJson(withFixture((dir) =>
    edit(dir, "site/data/status-log.json", (t) =>
      t.replace("\"schemaVersion\": 1", "\"schemaVersion\": 2"))),
    /json-data\/schema-version: 1 /);
  const unpublished = withFixture((dir) =>
    edit(dir, "site/data/intelligence-signals.json", (t) => {
      const data = JSON.parse(t);
      data.signals[0].published = false;
      return JSON.stringify(data, null, 2) + "\n";
    }));
  expectJson(unpublished, /json-data\/published-shape: 1 /);
  /* The pre-existing signals check still fires too: A104 did
   * not weaken or replace it. */
  assert.ok(unpublished.findings.some((f) =>
    f.check === "signals"), "signals check must still fire");
});

test("A104 gate mutation: status entry url/id mismatch", () => {
  const result = withFixture((dir) =>
    writeIn(dir, "site/data/status-log.json", JSON.stringify({
      schemaVersion: 1,
      entries: [Object.assign(validEntry("123"),
        { url: "https://x.com/ApexVoidX/status/999" })],
    }) + "\n"));
  expectJson(result, /json-data\/url-shape: 1 /);
});

test("A104 gate mutation: seed.json + seed.js twin drift", () => {
  const addSeed = (twinValue) => (dir) => {
    const seed = validSeed();
    writeIn(dir, "site/research/data/seed.json",
      JSON.stringify(seed) + "\n");
    writeIn(dir, "site/research/data/seed.js",
      "/* generated from data/seed.json */\n" +
      "window.AVX_SEED = " + JSON.stringify(twinValue) + ";\n");
    edit(dir, "site/404.html", (t) => t.replace("</body>",
      "<script src=\"research/data/seed.js\"></script></body>"));
  };
  const clean = withFixture(addSeed(validSeed()));
  assert.deepEqual(
    clean.findings.filter((f) => f.check === "json-data"), []);
  assert.equal(clean.summary.jsonSeedJsTwin, 1);
  assert.equal(clean.summary.jsonSeedMilestones, 1);
  const drifted = validSeed();
  drifted.label = "Different label.";
  const result = withFixture(addSeed(drifted));
  const hit = expectJson(result, /json-data\/seed-js-drift: 1 /);
  assert.equal(hit.path, "site/research/data/seed.js");
});

test("A104 strict parser: grammar JSON.parse parity and beyond", () => {
  const ok = (text) => jsonData.parseStrict(text).value;
  /* Objects are null-prototype (see __proto__ below), so
   * compare through a JSON round-trip. */
  assert.deepEqual(
    JSON.parse(JSON.stringify(
      ok("{\"a\": [1, -0.5e2, true, null, \"x\\u0041\"]}"))),
    { a: [1, -50, true, null, "xA"] });
  assert.equal(ok("\"\\ud83d\\ude00\""), "\u{1f600}");
  /* __proto__ is data, not a prototype mutation. */
  const proto = ok("{\"__proto__\": {\"polluted\": true}}");
  assert.equal({}.polluted, undefined);
  assert.equal(proto.__proto__.polluted, true);
  for (const bad of [
    "", " ", "{", "[1,]", "{\"a\":1,}", "{'a':1}", "{a:1}",
    "01", "1.", ".5", "+1", "1e", "NaN", "Infinity",
    "\"bad\\xescape\"", "\"tab\there\"", "true false",
    "{\"a\":1} extra", "[1 2]", "\"unterminated",
    "\ufeff{}", "nul", "[}", "{\"a\" 1}",
  ]) {
    assert.throws(() => jsonData.parseStrict(bad),
      /strict JSON parse error/, JSON.stringify(bad));
  }
  /* Depth cap fails closed instead of overflowing the stack. */
  assert.throws(
    () => jsonData.parseStrict("[".repeat(600) + "]".repeat(600)),
    /strict JSON parse error/);
  const stats = jsonData.parseStrict(
    "{\"a\":1,\"a\":2,\"b\":{\"c\":1,\"c\":2}}").stats;
  assert.equal(stats.duplicateKeys, 2);
  assert.equal(jsonData.parseStrict("[1e999]").stats.nonFinite, 1);
  assert.equal(
    jsonData.parseStrict("\"\\ud800x\"").stats.loneSurrogates, 1);
  assert.equal(
    jsonData.parseStrict("\"\\udc00\"").stats.loneSurrogates, 1);
});

test("A104 unit: inventory and unknown-file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a104-"));
  try {
    fs.mkdirSync(path.join(dir, "site"), { recursive: true });
    const empty = jsonData.auditTree(dir);
    assert.equal(empty.ok, false);
    assert.match(empty.findings[0].detail, /json-data\/inventory/);
    /* Non-UTF-8 bytes are an inventory finding, not a
     * replacement-character parse. */
    writeIn(dir, "site/data/status-log.json",
      Buffer.from([0x7b, 0xff, 0x7d]));
    const bad = jsonData.auditTree(dir);
    assert.ok(bad.findings.some((f) =>
      /json-data\/inventory: 1 /.test(f.detail)));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  expectRule("data/new.json", { a: 1 }, "unknown-file");
  /* Unknown files are still strict-parsed. */
  expectRule("data/new.json", "{\"a\":1,\"a\":2}", "duplicate-key");
  expectRule("data/new.json", "[1e999]", "non-finite-number");
  expectRule("data/new.json", "\"\\ud800\"", "lone-surrogate");
  expectRule("data/new.json", "{nope", "parse-error");
});

test("A104 unit: signals schema rules", () => {
  const wrap = (signals, extra) => Object.assign(
    { schemaVersion: 2, signals }, extra || {});
  expectClean(SIGNALS_REL, wrap([validSignal()]));
  expectRule(SIGNALS_REL, [], "top-level-shape");
  expectRule(SIGNALS_REL, wrap([], { extra: 1 }),
    "top-level-shape");
  expectRule(SIGNALS_REL,
    { schemaVersion: 1, signals: [] }, "schema-version");
  expectRule(SIGNALS_REL,
    { schemaVersion: 2, signals: {} }, "field-type");
  expectRule(SIGNALS_REL, wrap(["nope"]), "field-type");
  const missing = validSignal(); delete missing.verdict;
  expectRule(SIGNALS_REL, wrap([missing]), "field-type");
  const extraKey = validSignal(); extraKey.sourceUrl = "x";
  expectRule(SIGNALS_REL, wrap([extraKey]), "field-type");
  expectRule(SIGNALS_REL,
    wrap([validSignal("sig-1")]), "id-shape");
  expectRule(SIGNALS_REL,
    wrap([validSignal(), validSignal()]), "duplicate-id");
  for (const date of ["2026-02-30", "2026-13-01", "12/12/2026",
      "2026-12-12T00:00:00Z", 20261212]) {
    const sig = validSignal(); sig.date = date;
    expectRule(SIGNALS_REL, wrap([sig]), "date-shape");
  }
  const leap = validSignal(); leap.date = "2024-02-29";
  expectClean(SIGNALS_REL, wrap([leap]));
  const badLeap = validSignal(); badLeap.date = "2026-02-29";
  expectRule(SIGNALS_REL, wrap([badLeap]), "date-shape");
  const cat = validSignal(); cat.category = "other";
  expectRule(SIGNALS_REL, wrap([cat]), "category-shape");
  for (const status of ["Draft", " draft ", "", null]) {
    const sig = validSignal(); sig.status = status;
    expectRule(SIGNALS_REL, wrap([sig]), "status-shape");
  }
  for (const published of [false, "true", 1, null]) {
    const sig = validSignal(); sig.published = published;
    expectRule(SIGNALS_REL, wrap([sig]), "published-shape");
  }
  for (const [strength, grade] of [[101, null], [-1, null],
      [50.5, null], [null, 1], [null, 99], [null, null],
      ["50", null]]) {
    const sig = validSignal();
    sig.signalStrength = strength;
    sig.evidenceGrade = grade;
    expectRule(SIGNALS_REL, wrap([sig]), "score-shape");
  }
  const gradeOnly = validSignal();
  gradeOnly.signalStrength = null;
  gradeOnly.evidenceGrade = 98;
  expectClean(SIGNALS_REL, wrap([gradeOnly]));
});

test("A104 unit: status-log schema rules", () => {
  const wrap = (entries) => ({ schemaVersion: 1, entries });
  expectClean(STATUS_REL, wrap([validEntry()]));
  expectRule(STATUS_REL, { entries: [] }, "top-level-shape");
  expectRule(STATUS_REL,
    { schemaVersion: 2, entries: [] }, "schema-version");
  expectRule(STATUS_REL, wrap([validEntry("12a")]), "id-shape");
  expectRule(STATUS_REL,
    wrap([validEntry(), validEntry()]), "duplicate-id");
  for (const date of ["2026-11-29", "2026-11-29T25:19:00-05:00",
      "2026-02-30T13:19:00-05:00", "2026-11-29T13:19:00",
      "2026-11-29T13:19:00+15:00", "not a date"]) {
    const entry = validEntry(); entry.date = date;
    expectRule(STATUS_REL, wrap([entry]), "date-shape");
  }
  const zulu = validEntry(); zulu.date = "2026-11-29T13:19:00Z";
  expectClean(STATUS_REL, wrap([zulu]));
  for (const url of ["http://x.com/ApexVoidX/status/123",
      "https://x.com/Other/status/123",
      "https://x.com/ApexVoidX/status/123?x=1",
      "https://x.com/ApexVoidX/status/124", 123]) {
    const entry = validEntry(); entry.url = url;
    expectRule(STATUS_REL, wrap([entry]), "url-shape");
  }
  for (const tags of ["a", ["a", "a"], ["a", ""], [1], null]) {
    const entry = validEntry(); entry.tags = tags;
    expectRule(STATUS_REL, wrap([entry]), "tag-shape");
  }
  const draftField = validEntry(); draftField.published = false;
  expectRule(STATUS_REL, wrap([draftField]), "field-type");
  const emptyTitle = validEntry(); emptyTitle.title = "  ";
  expectRule(STATUS_REL, wrap([emptyTitle]), "field-type");
});

test("A104 unit: seed schema rules", () => {
  expectClean(SEED_REL, validSeed());
  const mutate = (fn) => { const s = validSeed(); fn(s); return s; };
  expectRule(SEED_REL, mutate((s) => { s.extra = 1; }),
    "top-level-shape");
  expectRule(SEED_REL, mutate((s) => { delete s.lists; }),
    "top-level-shape");
  expectRule(SEED_REL, mutate((s) => { s.seed_version = 2; }),
    "schema-version");
  expectRule(SEED_REL, mutate((s) => { s.app = "other"; }),
    "schema-version");
  expectRule(SEED_REL, mutate((s) => { s.label = ""; }),
    "field-type");
  expectRule(SEED_REL,
    mutate((s) => { s.milestones[0].id = "M033"; }), "id-shape");
  expectRule(SEED_REL,
    mutate((s) => { s.milestones.push(s.milestones[0]); }),
    "duplicate-id");
  expectRule(SEED_REL,
    mutate((s) => {
      s.milestones[0].written_iso_derived = "8 Dec 2026";
    }), "date-shape");
  expectRule(SEED_REL,
    mutate((s) => { s.milestones[0].fields = []; }),
    "field-type");
  expectRule(SEED_REL,
    mutate((s) => { delete s.lists.actions; }),
    "top-level-shape");
  expectRule(SEED_REL,
    mutate((s) => { s.lists.mismatches[0].status = "pending"; }),
    "status-shape");
  expectRule(SEED_REL,
    mutate((s) => {
      s.lists.blocked.push({ id: "mm1", raised_in: 32,
        text: "T.", status: "open", statement: {} });
      s.lists.mismatches.push({ id: "mm1", raised_in: 32,
        text: "T.", status: "open", statement: {} });
    }), "duplicate-id");
  /* Checklist item ids are unique across checklists. */
  expectRule(SEED_REL,
    mutate((s) => {
      s.checklists.push({ id: "other", title: "O",
        intro: "I.", items: [{ id: "a1", text: "Item.",
          checked_in: [], sources: [] }] });
    }), "duplicate-id");
  expectRule(SEED_REL,
    mutate((s) => {
      s.compare.metrics.push(
        { key: "k1", label: "L", unit: "x" });
    }), "duplicate-id");
  expectRule(SEED_REL,
    mutate((s) => { s.compare.horizons[0].normal_n = "many"; }),
    "field-type");
  expectRule(SEED_REL,
    mutate((s) => { s.conflicts[0].id = ""; }), "id-shape");
  expectRule(SEED_REL,
    mutate((s) => { s.status_codes.line = 0; }), "field-type");
  /* Optional generator keys in sub-records are tolerated. */
  expectClean(SEED_REL, mutate((s) => {
    s.lists.mismatches[0].note = "n";
    s.lists.mismatches[0].resolution = {};
  }));
});

test("A104 findings carry counts only, never values", () => {
  const marker = "VALUE-MARKER-" + "V".repeat(24);
  const entry = validEntry();
  entry.url = "https://evil.example/" + marker;
  entry.title = marker;
  const result = withFixture((dir) =>
    writeIn(dir, "site/data/status-log.json", JSON.stringify({
      schemaVersion: 1, entries: [entry],
    }) + "\n"));
  assert.equal(result.ok, false);
  assert.ok(result.findings.some((f) => f.check === "json-data"));
  assert.ok(!JSON.stringify(result.findings).includes(marker),
    "no finding may echo a JSON value");
  for (const f of result.findings.filter(
      (x) => x.check === "json-data"))
    assert.match(f.detail,
      /^json-data\/[a-z-]+: \d+ occurrence\(s\)$/);
});

test("A104 CLI: summary lines carry the json-data counts", () => {
  const human = execFileSync(process.execPath, [TOOL],
    { cwd: ROOT, encoding: "utf8" });
  assert.match(human, /release-audit: PASS/);
  assert.match(human,
    /json-data: 3 files \(3 known, 0 unknown\), 315778 bytes; signals 3; status entries 14; seed milestones 13, checklists 5 \(45 items\), list items 52, conflicts 8, differences 5; seed\.js twin checked 1; known-legacy pinned occurrences: 0/);
  const json = JSON.parse(execFileSync(process.execPath,
    [TOOL, "--json"], { cwd: ROOT, encoding: "utf8" }));
  assert.equal(json.ok, true);
  assert.equal(json.summary.jsonFiles, 3);
  assert.equal(json.summary.jsonStatusEntries, 14);

  const standalone = execFileSync(process.execPath,
    [JSON_TOOL], { cwd: ROOT, encoding: "utf8" });
  assert.match(standalone, /json-data-audit: PASS/);
  assert.match(standalone,
    /json files: 3 \(3 known, 0 unknown\), 315778 bytes/);
});
