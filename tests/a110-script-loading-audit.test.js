"use strict";
/* A110 script/resource-loading audit — pins + mutation
 * tests for the release-gate check in
 * tools/release-audit.js (script-loading, rules in
 * tools/script-loading-audit.js).
 *
 * Coverage checked first, not duplicated blindly: the
 * gate's csp check proves one CSP meta with no unsafe
 * tokens, A86 owns dangerous schemes, A98 JSON-LD shape,
 * A100 tag structure, internal-link generic resolution,
 * and A37 pins exact CSP text per known page in tests.
 * None classify how scripts/hints load — external or
 * duplicate loads, inline bodies vs CSP hashes (unhashed,
 * stale, duplicated), async/defer/module/nomodule
 * coherence, render-blocking head scripts, preload
 * as/type/target coherence and dangling hints,
 * modulepreload reachability, preconnect origin form/
 * dangling/crossorigin fetch-mode — so A110 derives the
 * expectation from each page's own markup and CSP.
 *
 * Real tree: exact measured state pinned below (21 pages,
 * 99 scripts, 0 external (RSI Step 1: + atomic-store.js deferred on home; was 98), 14 inline executable all
 * hash-matched, 45 hints, 7 render-blocking head scripts
 * pinned known-legacy on the compiled legacy pages).
 * No site/ bytes changed, no CACHE_VERSION bump required.
 *
 * Mutations run on temp fixture trees only; the real
 * site/ is never mutated. Findings must carry page + rule
 * + counts only — URLs, bodies, hashes, CSP tokens never
 * echoed.
 *
 * Limits: static markup only; JS-injected scripts/hints,
 * runtime import specifiers, header CSP, actual load
 * order/timing/cache reuse, and physical-device
 * behaviour (A8) are unproven. Same-model tests are not
 * independent verification. Rating stays 3.8/5. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const { audit } = require(path.join(ROOT, "tools/release-audit.js"));
const sl = require(path.join(ROOT, "tools/script-loading-audit.js"));

const hash = (algo, body) => "'" + algo + "-" +
  crypto.createHash(algo).update(body, "utf8").digest("base64") + "'";
const BASE_CSP = "default-src 'self'; script-src 'self'; " +
  "style-src 'self' https://fonts.googleapis.com; " +
  "img-src 'self'; font-src https://fonts.gstatic.com; " +
  "connect-src 'none'; object-src 'none'";
function page({ head = "", body = "", csp = BASE_CSP } = {}) {
  const meta = csp === null ? ""
    : '<meta http-equiv="Content-Security-Policy" content="' +
      csp + '">';
  return "<!DOCTYPE html>\n<html><head>" + meta + head +
    "</head><body>" + body + "</body></html>\n";
}
function fixtureTree(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a110-"));
  const all = {
    "site/app.js": "\"use strict\";\n",
    "site/mod.js": "import \"./chunk.js\";\n",
    "site/chunk.js": "export {};\n",
    "site/style.css": "@font-face { src: url(font.woff2); }\n",
    "site/pic.png": Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    "site/font.woff2": Buffer.from("wOF2fixture"),
    ...files,
  };
  for (const [rel, content] of Object.entries(all)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}
function auditFixture(files) {
  const dir = fixtureTree(files);
  try { return sl.auditTree(dir); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const details = (result) =>
  result.findings.map((f) => f.path + " " + f.detail);
function expectRule(result, rule, count = 1) {
  assert.equal(result.ok, false,
    "expected failure for " + rule);
  assert.ok(details(result).some((d) =>
    d.includes("script-loading/" + rule + ": " + count +
      " occurrence(s)")),
    rule + ":" + count + " in " + JSON.stringify(details(result)));
}
const onePage = (opts) =>
  auditFixture({ "site/index.html": page(opts) });

test("A110 real tree: exact script/hint inventory pinned", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.slPages, 21);
  assert.equal(s.slPages, s.htmlPages);
  assert.equal(s.slScripts, 99); // RSI Step 1: + atomic-store.js on home
  assert.equal(s.slScriptSrcLocal, 84);
  assert.equal(s.slScriptSrcExternal, 0);
  assert.equal(s.slInlineExecutable, 14);
  assert.equal(s.slInlineData, 1);
  assert.equal(s.slScripts, s.slScriptSrcLocal +
    s.slScriptSrcExternal + s.slInlineExecutable +
    s.slInlineData);
  assert.equal(s.slModuleScripts, 7);
  assert.equal(s.slDeferScripts, 49);
  assert.equal(s.slAsyncScripts, 7);
  assert.equal(s.slNomoduleScripts, 0);
  assert.equal(s.slHeadScripts, 55);
  assert.equal(s.slRenderBlockingHead, 7);
  assert.equal(s.slBodyClassicScripts, 35);
  assert.equal(s.slHints, 45);
  assert.equal(s.slPreload, 15);
  assert.equal(s.slModulepreload, 16);
  assert.equal(s.slPreconnect, 14);
  assert.equal(s.slDnsPrefetch, 0);
  assert.equal(s.slHints, s.slPreload + s.slModulepreload +
    s.slPreconnect + s.slDnsPrefetch);
  /* 14 inline executable hashes + the home JSON-LD hash. */
  assert.equal(s.slCspHashes, 15);
  assert.equal(s.slInlineHashed, 14);
  assert.equal(s.slKnownLegacy, 7);
  assert.equal(Object.keys(sl.KNOWN_LEGACY).length, 7);
  for (const pinned of Object.keys(sl.KNOWN_LEGACY)) {
    assert.deepEqual(sl.KNOWN_LEGACY[pinned],
      { "render-blocking-head-script": 1 }, pinned);
    assert.ok(fs.existsSync(path.join(ROOT, pinned)),
      "pinned page must exist in real tree: " + pinned);
  }
});

test("A110 standalone CLI passes; usage error exits 2", () => {
  const out = execFileSync(process.execPath,
    [path.join(ROOT, "tools/script-loading-audit.js")],
    { encoding: "utf8" });
  assert.match(out, /script-loading-audit: PASS/);
  assert.match(out, /pages: 21; scripts: 99 \(84 local src, 0 external/);
  assert.match(out, /known-legacy pinned occurrences: 7/);
  assert.throws(() => execFileSync(process.execPath,
    [path.join(ROOT, "tools/script-loading-audit.js"), "--bogus"],
    { encoding: "utf8", stdio: "pipe" }),
    (err) => err.status === 2);
});

test("A110 clean fixture: defer/module/nomodule/hints/fonts", () => {
  const inline = "window.__x = 1;";
  const csp = BASE_CSP.replace("script-src 'self'",
    "script-src 'self' " + hash("sha256", inline));
  const integrity = "sha256-" + crypto.createHash("sha256")
    .update("\"use strict\";\n").digest("base64");
  const result = onePage({
    csp,
    head:
      '<link rel="preconnect" href="https://fonts.googleapis.com">' +
      '<link rel="preconnect" href="https://fonts.gstatic.com" ' +
        'crossorigin="anonymous">' +
      '<link rel="dns-prefetch" href="https://fonts.gstatic.com">' +
      '<link rel="stylesheet" ' +
        'href="https://fonts.googleapis.com/css2?family=X">' +
      '<link rel="stylesheet" href="style.css">' +
      '<link rel="preload" as="image" href="pic.png" ' +
        'fetchpriority="high">' +
      '<link rel="preload" as="font" type="font/woff2" ' +
        'href="font.woff2" crossorigin>' +
      '<link rel="modulepreload" href="chunk.js">' +
      '<script defer src="app.js" integrity="' + integrity +
        '"></script>' +
      '<script type="module" src="mod.js"></script>' +
      "<script>" + inline + "</script>" +
      '<script type="application/ld+json">{"@type":"Thing"}</script>',
    body: '<img src="pic.png" alt="">' +
      '<script nomodule src="chunk.js"></script>',
  });
  /* The inline classic script is in head, so it is
   * render-blocking by rule; move expectation: exactly
   * that one finding, nothing else. */
  assert.deepEqual(details(result), [
    "site/index.html script-loading/" +
    "render-blocking-head-script: 1 occurrence(s)",
  ]);
});

test("A110 clean fixture without head inline passes fully", () => {
  const inline = "window.__y = 2;";
  const csp = BASE_CSP.replace("script-src 'self'",
    "script-src 'self' " + hash("sha384", inline) +
    " 'nonce-abc123'");
  const result = onePage({
    csp,
    head: '<script defer src="app.js"></script>' +
      '<script async src="chunk.js"></script>',
    body: "<script>" + inline + "</script>" +
      '<script nonce="abc123">window.__z = 3;</script>',
  });
  assert.equal(result.ok, true, JSON.stringify(result.findings));
  assert.equal(result.summary.slInlineHashed, 2);
});

test("A110 mutation: script src classes fail closed", () => {
  expectRule(onePage({ body: '<script src="app.js">' }),
    "unclosed-script");
  expectRule(onePage({ body:
    '<script src="https://cdn.example.com/x.js"></script>' }),
    "external-script-src");
  expectRule(onePage({ body:
    '<script src="//cdn.example.com/x.js"></script>' }),
    "external-script-src");
  expectRule(onePage({ body:
    '<script src="data:text/javascript,void(0)"></script>' }),
    "script-src-scheme");
  expectRule(onePage({ body: '<script src=""></script>' }),
    "script-src-empty");
  expectRule(onePage({ body:
    '<script src="missing.js"></script>' }),
    "script-src-unresolved");
  expectRule(onePage({ body:
    '<script src="../outside.js"></script>' }),
    "script-src-unresolved");
  expectRule(onePage({ body:
    '<script src="style.css"></script>' }),
    "script-target-not-js");
  expectRule(onePage({ body:
    '<script type="application/json" src="app.js"></script>' }),
    "script-type-inert-src");
  expectRule(onePage({ body:
    '<script type="importmap" src="app.js"></script>' }),
    "script-type-inert-src");
});

test("A110 mutation: duplicate loads, exact extra counts", () => {
  expectRule(onePage({ body:
    '<script src="app.js"></script>' +
    '<script src="./app.js"></script>' +
    '<script src="app.js?v=2"></script>' }),
    "duplicate-script-src", 2);
  const inline = "window.__dup = 1;";
  const csp = BASE_CSP.replace("script-src 'self'",
    "script-src 'self' " + hash("sha256", inline));
  expectRule(onePage({ csp, body:
    "<script>" + inline + "</script>" +
    "<script>" + inline + "</script>" }),
    "duplicate-inline-script");
  expectRule(onePage({
    head: '<link rel="preload" as="image" href="pic.png">' +
      '<link rel="preload" as="image" href="./pic.png">',
    body: '<img src="pic.png" alt="">',
  }), "duplicate-hint");
});

test("A110 mutation: inline vs CSP hash coherence", () => {
  expectRule(onePage({ body: "<script>void(0);</script>" }),
    "inline-script-unhashed");
  /* Edited body, old hash left behind: both sides named. */
  const csp = BASE_CSP.replace("script-src 'self'",
    "script-src 'self' " + hash("sha256", "old body"));
  const edited = onePage({ csp, body: "<script>new body</script>" });
  expectRule(edited, "inline-script-unhashed");
  expectRule(edited, "csp-hash-stale");
  const inline = "window.__h = 1;";
  const dupCsp = BASE_CSP.replace("script-src 'self'",
    "script-src 'self' " + hash("sha256", inline) + " " +
    hash("sha256", inline));
  expectRule(onePage({ csp: dupCsp,
    body: "<script>" + inline + "</script>" }),
    "csp-hash-duplicate");
  /* Data blocks need no hash, but a hash for one is not
   * stale (the home-page JSON-LD shape). */
  const data = '{"@type":"Thing"}';
  const dataCsp = BASE_CSP.replace("script-src 'self'",
    "script-src 'self' " + hash("sha256", data));
  const ok = onePage({ csp: dataCsp, body:
    '<script type="application/ld+json">' + data + "</script>" });
  assert.equal(ok.ok, true, JSON.stringify(ok.findings));
});

test("A110 mutation: CSP script-src incoherence", () => {
  expectRule(onePage({
    csp: BASE_CSP.replace("script-src 'self'", "script-src 'none'"),
    body: '<script src="app.js"></script>',
  }), "csp-script-src");
  expectRule(onePage({ csp: null,
    body: '<script src="app.js"></script>' }), "csp-script-src");
  expectRule(onePage({
    csp: "style-src 'self'",
    body: '<script src="app.js"></script>',
  }), "csp-script-src");
  expectRule(onePage({
    csp: BASE_CSP + "; script-src 'none'",
    body: '<script src="app.js"></script>',
  }), "csp-script-src");
  expectRule(onePage({
    csp: BASE_CSP.replace("script-src 'self'",
      "script-src 'none' 'self'"),
    body: '<script src="app.js"></script>',
  }), "csp-script-src");
  for (const broad of ["*", "data:", "blob:", "https:"]) {
    expectRule(onePage({
      csp: BASE_CSP.replace("script-src 'self'",
        "script-src 'self' " + broad),
      body: '<script src="app.js"></script>',
    }), "csp-script-src-broad");
  }
});

test("A110 mutation: loading-attribute coherence", () => {
  expectRule(onePage({ body:
    '<script async defer src="app.js"></script>' }),
    "async-defer-conflict");
  expectRule(onePage({ body:
    '<script type="module" async defer src="mod.js"></script>' }),
    "async-defer-conflict");
  const inline = "window.__a = 1;";
  const csp = BASE_CSP.replace("script-src 'self'",
    "script-src 'self' " + hash("sha256", inline));
  expectRule(onePage({ csp,
    body: "<script defer>" + inline + "</script>" }),
    "inline-loading-attr");
  expectRule(onePage({ body:
    '<script type="module" defer src="mod.js"></script>' }),
    "module-defer");
  expectRule(onePage({ body:
    '<script type="module" nomodule src="mod.js"></script>' }),
    "nomodule-incoherent");
  expectRule(onePage({ csp,
    body: "<script nomodule>" + inline + "</script>" }),
    "nomodule-incoherent");
  expectRule(onePage({ head:
    '<script src="app.js"></script>' }),
    "render-blocking-head-script");
  /* defer/module in head and classic at body end are not
   * render-blocking head scripts. */
  const notBlocking = onePage({ head:
    '<script defer src="app.js"></script>' +
    '<script type="module" src="mod.js"></script>',
    body: '<script src="chunk.js"></script>' });
  assert.equal(notBlocking.ok, true,
    JSON.stringify(notBlocking.findings));
});

test("A110 mutation: crossorigin and integrity", () => {
  expectRule(onePage({ body:
    '<script src="app.js" crossorigin="bogus"></script>' }),
    "crossorigin-invalid");
  expectRule(onePage({ body:
    '<script src="app.js" integrity="md5-abc"></script>' }),
    "integrity-invalid");
  const wrong = "sha256-" + crypto.createHash("sha256")
    .update("other bytes").digest("base64");
  expectRule(onePage({ body:
    '<script src="app.js" integrity="' + wrong + '"></script>' }),
    "integrity-mismatch");
  expectRule(onePage({
    head: '<link rel="preload" as="script" href="app.js" ' +
      'integrity="' + wrong + '">',
    body: '<script src="app.js"></script>',
  }), "integrity-mismatch");
});

test("A110 mutation: hint form, placement, approval", () => {
  expectRule(onePage({ head:
    '<link rel="prefetch" href="app.js">' }),
    "hint-rel-unapproved");
  expectRule(onePage({ head:
    '<link rel="prerender" href="app.js">' }),
    "hint-rel-unapproved");
  expectRule(onePage({ head:
    '<link rel="preload" as="script">' }),
    "hint-href-missing");
  expectRule(onePage({ body:
    '<link rel="preload" as="image" href="pic.png">' +
    '<img src="pic.png" alt="">' }),
    "hint-outside-head");
  expectRule(onePage({ head:
    '<link rel="preload" as="image" href="missing.png">' }),
    "hint-target-unresolved");
  expectRule(onePage({ head:
    '<link rel="preconnect" ' +
    'href="https://fonts.googleapis.com/css2">' }),
    "hint-origin-form");
  expectRule(onePage({ head:
    '<link rel="dns-prefetch" href="app.js">' }),
    "hint-origin-form");
  expectRule(onePage({ head:
    '<link rel="preload" as="script" ' +
    'href="https://cdn.example.com/x.js">' }),
    "hint-csp-mismatch");
  expectRule(onePage({ head:
    '<link rel="modulepreload" ' +
    'href="https://cdn.example.com/x.js">' }),
    "hint-csp-mismatch");
});

test("A110 mutation: preload as/type/target and dangling", () => {
  expectRule(onePage({ head:
    '<link rel="preload" href="pic.png">',
    body: '<img src="pic.png" alt="">' }),
    "preload-as-invalid");
  expectRule(onePage({ head:
    '<link rel="preload" as="banana" href="pic.png">',
    body: '<img src="pic.png" alt="">' }),
    "preload-as-invalid");
  expectRule(onePage({ head:
    '<link rel="preload" as="script" href="pic.png">',
    body: '<img src="pic.png" alt="">' }),
    "preload-as-incoherent");
  expectRule(onePage({ head:
    '<link rel="preload" as="image" type="text/css" ' +
    'href="pic.png">',
    body: '<img src="pic.png" alt="">' }),
    "preload-as-incoherent");
  expectRule(onePage({ head:
    '<link rel="preload" as="image" href="pic.png">' }),
    "dangling-preload");
  /* Used via a loaded stylesheet mention is not dangling. */
  const used = onePage({
    head: '<link rel="stylesheet" href="style.css">' +
      '<link rel="preload" as="font" href="font.woff2" ' +
      'crossorigin>',
  });
  assert.equal(used.ok, true, JSON.stringify(used.findings));
});

test("A110 mutation: modulepreload coherence/reachability", () => {
  expectRule(onePage({ head:
    '<link rel="modulepreload" as="image" href="chunk.js">' +
    '<script type="module" src="mod.js"></script>' }),
    "modulepreload-as-incoherent");
  expectRule(onePage({ head:
    '<link rel="modulepreload" href="style.css">' }),
    "modulepreload-as-incoherent");
  expectRule(onePage({ head:
    '<link rel="modulepreload" href="chunk.js">',
    body: '<script src="app.js"></script>' }),
    "dangling-modulepreload");
  /* Reachable through the module graph is clean. */
  const ok = onePage({ head:
    '<link rel="modulepreload" href="mod.js">' +
    '<link rel="modulepreload" href="chunk.js">' +
    '<script type="module" src="mod.js"></script>' });
  assert.equal(ok.ok, true, JSON.stringify(ok.findings));
});

test("A110 mutation: preconnect dangling/crossorigin mode", () => {
  expectRule(onePage({ head:
    '<link rel="preconnect" href="https://unused.example.com">' }),
    "dangling-preconnect");
  expectRule(onePage({ head:
    '<link rel="dns-prefetch" href="https://unused.example.com">' }),
    "dangling-preconnect");
  /* Font origin without crossorigin: connection not reused
   * for the CORS font fetch. */
  expectRule(onePage({ head:
    '<link rel="preconnect" href="https://fonts.gstatic.com">' }),
    "hint-crossorigin-incoherent");
  /* Stylesheet origin with crossorigin: separate connection
   * the non-CORS stylesheet fetch does not reuse. */
  expectRule(onePage({ head:
    '<link rel="preconnect" href="https://fonts.googleapis.com" ' +
    'crossorigin>' }),
    "hint-crossorigin-incoherent");
  expectRule(onePage({ head:
    '<link rel="dns-prefetch" href="https://fonts.gstatic.com" ' +
    'crossorigin>' }),
    "hint-crossorigin-incoherent");
  /* Font preload without crossorigin is never reused. */
  expectRule(onePage({ head:
    '<link rel="stylesheet" href="style.css">' +
    '<link rel="preload" as="font" href="font.woff2">' }),
    "hint-crossorigin-incoherent");
  /* One CORS + one plain preconnect to an origin used both
   * ways is legitimate, not a duplicate. */
  const bothCsp = BASE_CSP.replace(
    "font-src https://fonts.gstatic.com",
    "font-src https://fonts.googleapis.com");
  const ok = onePage({ csp: bothCsp, head:
    '<link rel="preconnect" href="https://fonts.googleapis.com">' +
    '<link rel="preconnect" href="https://fonts.googleapis.com" ' +
    'crossorigin>' });
  assert.equal(ok.ok, true, JSON.stringify(ok.findings));
});

test("A110 known-legacy pin exact; fix/growth fails", () => {
  const pinnedPage = (head) => auditFixture({
    "site/faq/index.html": page({ head }),
  });
  const exact = pinnedPage('<script src="../app.js"></script>');
  assert.equal(exact.ok, true, JSON.stringify(exact.findings));
  assert.equal(exact.summary.slKnownLegacy, 1);
  const fixed = pinnedPage('<script defer src="../app.js"></script>');
  assert.equal(fixed.ok, false);
  assert.ok(details(fixed).some((d) =>
    d.includes("known-legacy pin is 1")),
    JSON.stringify(details(fixed)));
  const grown = pinnedPage(
    '<script src="../app.js"></script>' +
    '<script src="../chunk.js"></script>');
  assert.equal(grown.ok, false);
  assert.ok(details(grown).some((d) =>
    d.includes("render-blocking-head-script: 2") &&
    d.includes("known-legacy pin is 1")),
    JSON.stringify(details(grown)));
});

test("A110 inventory fails closed with no pages", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a110-"));
  try {
    fs.mkdirSync(path.join(dir, "site"), { recursive: true });
    const result = sl.auditTree(dir);
    assert.equal(result.ok, false);
    assert.match(result.findings[0].detail, /inventory/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("A110 findings never echo URLs, bodies, or tokens", () => {
  const secret = "SECRET-MARKER-" + "Q".repeat(16);
  const result = onePage({ body:
    '<script src="https://cdn.example.com/x.js?k=' + secret +
    '"></script><script>var k = "' + secret + '";</script>' });
  assert.equal(result.ok, false);
  const serialized = JSON.stringify(result);
  assert.ok(!serialized.includes(secret));
  assert.ok(!serialized.includes("cdn.example.com"));
  assert.ok(!serialized.includes("var k"));
});

test("A110 every rule is mutation-covered", () => {
  /* The mutation tests above seed each rule by name; this
   * pin keeps RULES and that coverage in lockstep when a
   * rule is added. */
  assert.equal(sl.RULES.length, 36);
  assert.equal(new Set(sl.RULES).size, sl.RULES.length);
});
