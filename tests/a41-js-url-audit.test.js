/* A41 JS-constructed local URL audit — static assertions (node --test).
   A38 audited href/src in HTML and left JS-constructed URLs out of
   scope; this is that follow-up, for site/assets/*.js only.

   Method: every string literal in site/assets/*.js that is shaped
   like a local path (./ ../ /…, dir/file, bare name.ext, #fragment)
   must be classified in the tables below — a new constructed local
   target fails until it is audited and classified. Classified
   targets that are real URLs must resolve to a file under site/,
   relative to every page that loads the script (fetch/link targets
   resolve against the document, not the script). Sink sites
   (.href =, fetch(, setAttribute('href', …)) are inventoried so a
   new construction route cannot slip past the literal scan, and
   data-driven hrefs (status-log / signals JSON) are checked against
   the validators that gate them.

   Source vs compiled: the 10 hashed bundles (…-<8 chars with an
   uppercase>.js) are minified build output with no source in this
   repo; they are audited but never hand-edited. All other
   site/assets/*.js are hand-written source (note beyond-frontier.js,
   domain-adapters.js, native-browsing.js, unknowns-register.js are
   source: their 8-letter suffixes are plain words, all lowercase).

   Finding (compiled, known-broken, pinned in test 7): the index
   bundle's head() config constructs /favicon.svg,
   /__grok/manifest.webmanifest and /__grok/icon-180.png. None
   resolves under the /oddity-console/ base (no __grok/ in site/),
   and none appears in the SSR HTML (which carries
   /oddity-console/favicon.svg and no manifest), so the served
   pages do not reference them. Fixing them needs a bundle
   rebuild from source outside this repo, or a build postprocess —
   not a hand-edit of minified output. A42 browser retest then
   CONFIRMED hydration re-injects all three on every legacy SSR
   route (persisting across client navigation); source fix is
   assets/head-link-guard.js (see tests/a42-head-link-guard.test.js),
   whose repair-target literals are classified guard-repair below.
   The compiled literals stay pinned known-broken. Rating: 3.8/5.

   Limits: literal extraction is regex-based and can desync on
   template literals / regex literals containing quotes (mitigated
   by anchored sink/import/route scans and substring pins for
   _serverFn/__grok/basepath); URLs built entirely from runtime
   data with no literal fragment are covered only via the sink
   inventory + data validators; inline scripts in HTML,
   site/js/*.js, site/research/js/*.js and site/sw.js are out of
   scope (task scope is site/assets/*.js); external targets are
   host-allowlisted, never fetched. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const site = path.join(__dirname, "..", "site");
const assets = path.join(site, "assets");
const BASE_PATH = "/oddity-console";

const jsFiles = fs.readdirSync(assets).filter((f) => f.endsWith(".js")).sort();
const isCompiled = (f) => {
  const m = f.match(/-([A-Za-z0-9]{8})\.js$/);
  return !!m && /[A-Z]/.test(m[1]);
};
const compiled = jsFiles.filter(isCompiled);
const source = jsFiles.filter((f) => !isCompiled(f));
const text = {};
for (const f of jsFiles) text[f] = fs.readFileSync(path.join(assets, f), "utf8");

// Pages loading each asset script (script src in HTML), site-relative.
function walkHtml(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkHtml(p));
    else if (e.name.endsWith(".html")) out.push(p);
  }
  return out.sort();
}
const htmlFiles = walkHtml(site);
const relOf = (f) => path.relative(site, f).split(path.sep).join("/");
const loadingPages = new Map(); // basename -> [site-relative page]
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, "utf8");
  for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) {
    const base = path.basename(m[1]);
    if (!jsFiles.includes(base)) continue;
    if (!loadingPages.has(base)) loadingPages.set(base, []);
    loadingPages.get(base).push(relOf(file));
  }
}

// Resolve a local target from a site-relative page; dir -> index.html,
// extensionless -> <name>.html or <name>/index.html (GitHub Pages).
function resolveFromPage(pageRel, target) {
  const [pathPart, fragment] = target.split("#", 2);
  let abs;
  if (pathPart === BASE_PATH || pathPart.startsWith(BASE_PATH + "/")) {
    abs = path.join(site, pathPart.slice(BASE_PATH.length + 1));
  } else if (pathPart.startsWith("/")) {
    return { error: `root-relative outside ${BASE_PATH}/ base` };
  } else if (pathPart === "") {
    abs = path.join(site, pageRel);
  } else {
    abs = path.resolve(path.dirname(path.join(site, pageRel)), pathPart);
  }
  if (abs !== site && !abs.startsWith(site + path.sep)) {
    return { error: "resolves outside site/" };
  }
  let file = null;
  if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
    if (fs.existsSync(path.join(abs, "index.html"))) file = path.join(abs, "index.html");
  } else if (fs.existsSync(abs)) file = abs;
  else if (!path.extname(abs) && fs.existsSync(abs + ".html")) file = abs + ".html";
  else if (fs.existsSync(path.join(abs, "index.html"))) file = path.join(abs, "index.html");
  if (!file) return { error: `no file at ${relOf(abs)}` };
  if (fragment && file.endsWith(".html")) {
    const html = fs.readFileSync(file, "utf8");
    if (!new RegExp(`(?<![-\\w])(?:id|name)="${fragment}"`).test(html)) {
      return { error: `no id="${fragment}" in ${relOf(file)}` };
    }
  }
  return { file: relOf(file) };
}

function literals(src) {
  const out = [];
  const re = /"([^"\\\n]*(?:\\.[^"\\\n]*)*)"|'([^'\\\n]*(?:\\.[^'\\\n]*)*)'|`([^`\\]*(?:\\.[^`\\]*)*)`/g;
  let m;
  while ((m = re.exec(src))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}
const localShape = (s) =>
  !/\s/.test(s) &&
  (/^(\.\.?\/|\/)/.test(s) ||
    /^[a-z0-9-]+\/[a-z0-9._/-]*$/i.test(s) ||
    /^[a-z0-9._-]+\.(html|json|js|css|svg|png|jpe?g|webmanifest)$/i.test(s) ||
    /^#[a-z0-9-]+$/i.test(s));
function candidates(files) {
  const seen = new Map(); // literal -> [files]
  for (const f of files) {
    for (const lit of literals(text[f])) {
      if (!localShape(lit)) continue;
      if (!seen.has(lit)) seen.set(lit, []);
      if (!seen.get(lit).includes(f)) seen.get(lit).push(f);
    }
  }
  return seen;
}

test("A41 inventory: 10 compiled bundles pinned, source files all page-loaded", () => {
  assert.deepStrictEqual(compiled, [
    "annexation-B9FQE13O.js", "arrow-up-right-Ban7RtBT.js",
    "disclosure-B7ZibRwB.js", "faq-BAmowZNu.js", "gallery-BByJKBHI.js",
    "index-sRGY22oi.js", "log-CVLDAvR9.js", "projects-BQXQuhLU.js",
    "routes-hR26UboD.js", "story-CEDHvCQ7.js",
  ], "new/renamed bundle: re-audit its constructed URLs before updating this pin");
  assert.ok(source.length >= 40, `expected >=40 source files, got ${source.length}`);
  for (const f of source) {
    assert.ok(loadingPages.has(f), `${f} is not loaded by any page (dead or new: audit)`);
  }
});

// Every local-shaped literal in source JS, classified. Categories:
// require-dep (Node require, script-relative), fetch-target /
// sw-target / link-target (document-relative, resolved per loading
// page), hash-check (location.hash comparison), download-name
// (a.download filename, not a URL), module-name (prose/delegation
// label naming a real asset), synthetic-id, non-url (mime, timezone,
// prose fragment, synthetic-URL suffix).
const SOURCE_CLASSIFIED = {
  "#5": "non-url", "#breaking": "non-url",
  "#domains": "link-target", "#oddity-scanner-drawer": "hash-check",
  "../": "link-target",
  "../data/intelligence-signals.json": "fetch-target",
  "../sw.js": "sw-target",
  "sw.js": "sw-target", // A52 home registrar (document-relative from root)
  "./atomic-store.js": "require-dep", "./ce-assessment-store.js": "require-dep",
  "./claim-id.js": "require-dep", "./competitive-engine.js": "require-dep",
  "./core-schema.js": "require-dep", "./domain-adapters.js": "require-dep",
  "./prediction-ledger.js": "require-dep", "./three-role.js": "require-dep",
  "/": "non-url", "//[redacted]@": "non-url", "/100": "non-url",
  "/100)": "non-url", "/attempt/": "non-url", "/prediction": "non-url",
  "1/2": "non-url", "America/Toronto": "non-url", "Learning/Vault": "non-url",
  "aci.js": "module-name", "ce-assessment-store.js": "module-name",
  "competitive-engine.js": "module-name", "core-schema.js": "module-name",
  "domain-adapters.js": "module-name", "grader.js": "module-name",
  "learning.js": "module-name", "prediction-ledger.js": "module-name",
  "apexvoidx-native-store.json": "download-name",
  "apexvoidx-platform-bundle.json": "download-name",
  "apexvoidx-prediction-ledger.json": "download-name",
  "apexvoidx-unknowns-register.json": "download-name",
  "intelligence-signals-LOCAL-EXPORT-review-before-publishing.json": "download-name",
  "oddity-scanner-history.json": "download-name",
  "oddity-verdict-vault.json": "download-name",
  "application/json": "non-url",
  "data/status-log.json": "fetch-target",
  "extraordinariness/flags/form.": "non-url",
  "fixtures/econ-cpi-contra": "synthetic-id",
  "fixtures/econ-cpi-support": "synthetic-id",
  "fixtures/sci-anomaly-contra": "synthetic-id",
  "fixtures/sci-anomaly-support": "synthetic-id",
  "grader/Brier": "non-url",
  "intelligence/": "link-target",
  "n/a": "non-url",
  // A42 head-link-guard: bad literals it removes/rewrites (must stay
  // broken-as-documented, guard file only) + the good icon it writes.
  "/favicon.svg": "guard-repair",
  "/__grok/icon-180.png": "guard-repair",
  "/__grok/manifest.webmanifest": "guard-repair",
  "/oddity-console/favicon.svg": "link-target",
};

test("A41 source local literals are classified and real targets resolve", () => {
  const seen = candidates(source);
  assert.ok(seen.size >= 45, `anti-vacuity: only ${seen.size} source candidates`);
  assert.deepStrictEqual([...seen.keys()].sort(), Object.keys(SOURCE_CLASSIFIED).sort(),
    "unclassified (or stale) source local literal: audit it, then classify");
  const broken = [];
  for (const [lit, files] of seen) {
    const kind = SOURCE_CLASSIFIED[lit];
    if (kind === "require-dep" || kind === "module-name") {
      const target = path.join(assets, path.basename(lit));
      if (!fs.existsSync(target)) broken.push(`${lit} (${files}): no such asset`);
    } else if (kind === "fetch-target" || kind === "sw-target" || kind === "link-target") {
      for (const f of files) {
        // platform-pointer builds base + 'intelligence/' / '#domains'
        // with base '../' (pinned in the hash test); console.js uses
        // bare 'intelligence/' from the homepage.
        const target = f === "platform-pointer.js" &&
          (lit === "intelligence/" || lit === "#domains") ? "../" + lit : lit;
        for (const page of loadingPages.get(f) || []) {
          const r = resolveFromPage(page, target);
          if (r.error) broken.push(`${f} "${lit}" from ${page}: ${r.error}`);
        }
      }
    } else if (kind === "guard-repair") {
      // Only the guard may name a known-broken literal, to repair it;
      // it must not start resolving (then the pin is stale).
      if (files.length !== 1 || files[0] !== "head-link-guard.js") {
        broken.push(`${lit} guard-repair outside head-link-guard.js (${files})`);
      }
      const r = resolveFromPage("log/index.html", lit);
      if (!r.error) broken.push(`${lit} now resolves (${r.file}): update guard-repair pin`);
    } else if (kind === "download-name") {
      if (lit.includes("/")) broken.push(`${lit}: download name must be a bare filename`);
    }
  }
  assert.deepStrictEqual(broken, []);
});

test("A41 source URL sinks are inventoried; no other construction routes", () => {
  const hrefRhs = [];
  const fetchSites = [];
  const banned = [
    [/\.src\s*=/, ".src ="], [/\.innerHTML\s*[+=]/, "innerHTML ="],
    [/insertAdjacentHTML/, "insertAdjacentHTML"], [/document\.write/, "document.write"],
    [/window\.open\s*\(/, "window.open"], [/location\.(assign|replace)\s*\(/, "location.assign/replace"],
    [/location\.href\s*=/, "location.href ="], [/new Worker\s*\(/, "new Worker"],
    [/new EventSource\s*\(/, "EventSource"], [/new WebSocket\s*\(/, "WebSocket"],
    [/sendBeacon\s*\(/, "sendBeacon"], [/\.action\s*=\s*["'`]/, "form action ="],
  ];
  for (const f of source) {
    for (const m of text[f].matchAll(/\.href\s*=\s*([^;]+);/g)) {
      hrefRhs.push(`${f}: ${m[1].trim()}`);
    }
    // No space before (: prose like "before any fetch (intent)" in
    // comments is not a call site; codebase style is fetch(.
    for (const m of text[f].matchAll(/(?<![\w.])fetch\(([^)]*)\)/g)) {
      fetchSites.push(`${f}: fetch(${m[1].trim().slice(0, 60)})`);
    }
    for (const [re, label] of banned) {
      assert.ok(!re.test(text[f]), `${f}: new URL sink ${label} — audit before allowing`);
    }
    // setAttribute('href', …) only in platform-pointer's link() helper
    // and head-link-guard's icon repair (A42, literal-pinned above).
    if (f !== "platform-pointer.js" && f !== "head-link-guard.js") {
      assert.ok(!/setAttribute\(\s*['"]href['"]/.test(text[f]),
        `${f}: setAttribute href outside platform-pointer/head-link-guard`);
    }
  }
  // Blob object URLs (downloads), plus two data-driven hrefs gated by
  // validators (next test). A new RHS means a new construction route.
  assert.deepStrictEqual(hrefRhs.sort(), [
    "competitive-engine-ui.js: URL.createObjectURL(blob)",
    "console.js: item.url",
    "console.js: url",
    "intelligence.js: objectUrl",
    "intelligence.js: signal.sourceUrl",
    "intelligence.js: url",
    "native-store-ui.js: URL.createObjectURL(blob)",
    "platform-ui.js: URL.createObjectURL(blob)",
    "prediction-ledger-ui.js: URL.createObjectURL(blob)",
    "stewardship-ui.js: url",
  ]);
  for (const f of ["console.js", "intelligence.js", "stewardship-ui.js"]) {
    assert.match(text[f], /createObjectURL/, `${f}: href url must stay a blob object URL`);
  }
  assert.deepStrictEqual(fetchSites.sort(), [
    'console.js: fetch(new URL("data/status-log.json", document.baseURI)',
    'intelligence.js: fetch("../data/intelligence-signals.json", { cache: "no-cache" })',
    "native-browsing.js: fetch(u, o)",
  ]);
  // native-browsing's variable fetch is origin-allowlist gated (test 5);
  // service-worker registration is the one other document-relative load.
  assert.match(text["native-browsing.js"], /serviceWorker\.register\("\.\.\/sw\.js"\)/);
  // A52: the home registrar is the second (and only other) site;
  // both resolve to the same site/sw.js from their loading pages.
  assert.match(text["sw-register.js"], /serviceWorker\.register\("sw\.js"\)/);
  assert.deepStrictEqual(
    source.filter((f) => /serviceWorker\.register/.test(text[f])).sort(),
    ["native-browsing.js", "sw-register.js"]);
});

test("A41 data-driven hrefs stay behind their validators", () => {
  // console.js link.href = item.url, fed by status-log entry.url and
  // a constructed x.com search URL.
  assert.match(text["console.js"],
    /\/\^https:\\\/\\\/x\\\.com\\\/ApexVoidX\\\/status\\\/\\d\+\$\//,
    "console status-log URL validator changed: re-audit");
  const log = JSON.parse(fs.readFileSync(path.join(site, "data/status-log.json"), "utf8"));
  assert.ok(log.entries.length >= 10, "anti-vacuity: status-log entries");
  for (const e of log.entries) {
    assert.match(e.url, /^https:\/\/x\.com\/ApexVoidX\/status\/\d+$/,
      `status-log entry ${e.id} url would be rejected by console.js`);
  }
  assert.match(text["console.js"], /new URL\("https:\/\/x\.com\/search"\)/);
  // intelligence.js source.href = signal.sourceUrl, https-only gate.
  assert.match(text["intelligence.js"], /signal\.sourceUrl === "" \|\| isHttpUrl\(signal\.sourceUrl\)/);
  assert.match(text["intelligence.js"], /url\.protocol === "https:"/);
  const sig = JSON.parse(
    fs.readFileSync(path.join(site, "data/intelligence-signals.json"), "utf8"));
  assert.ok(sig.signals.length >= 3, "anti-vacuity: signals");
  for (const s of sig.signals) {
    if (s.sourceUrl) assert.match(s.sourceUrl, /^https:\/\//, `signal ${s.id} sourceUrl`);
  }
  // Every https:// literal host in source is allowlisted: the six
  // native-browsing APIs, x.com, or a synthetic-fixture host.
  const hosts = new Set();
  for (const f of source) {
    for (const lit of literals(text[f])) {
      const m = lit.match(/^https:\/\/([^/]+)/);
      if (m) hosts.add(m[1]);
    }
  }
  assert.deepStrictEqual([...hosts].sort(), [
    "api.crossref.org", "api.dexscreener.com", "api.openalex.org",
    "earthquake.usgs.gov", "en.wikipedia.org", "example.test",
    "hn.algolia.com", "invalid.example", "primary.example.test",
    "report.example.test", "x.com",
  ]);
  // Synthetic apexvoidx:// ledger URLs are identifiers, never fetched.
  assert.ok(!/fetch\([^)]*apexvoidx:/.test(text["native-browsing.js"]));
});

test("A41 native-browsing fetch origins = allowlist = intelligence CSP", () => {
  const nb = text["native-browsing.js"];
  const sources = [...nb.matchAll(/\{ id: "[a-z]+", domain: "[a-z]+", url: "(https:\/\/[^"]+)"/g)]
    .map((m) => new URL(m[1]).origin).sort();
  const allow = nb.match(/allowedOrigins: \[([^\]]+)\]/)[1]
    .match(/https:\/\/[^"]+/g).sort();
  assert.strictEqual(sources.length, 6, "six allowlisted CORS APIs");
  assert.deepStrictEqual(sources, allow);
  const page = fs.readFileSync(path.join(site, "intelligence/index.html"), "utf8");
  const connect = page.match(/connect-src ([^;]+);/)[1].trim().split(/\s+/).sort();
  assert.deepStrictEqual(connect, ["'self'", ...allow].sort(),
    "CSP connect-src must match the fetch allowlist exactly");
  assert.match(nb, /allowlistDecision\(current\)/,
    "fetch must stay behind the per-hop allowlist check");
});

const COMPILED_CLASSIFIED = {
  "#070705": "non-url", "#content": "hash-target",
  "/": "non-url", "/$": "non-url", "/&": "non-url", "//": "non-url",
  "/${i}": "non-url", "/${r}": "non-url", "/${r}${e.pathname}": "non-url",
  "application/x-tss-framed": "non-url",
  "/annexation": "route", "/disclosure": "route", "/faq": "route",
  "/gallery": "route", "/log": "route", "/projects": "route", "/story": "route",
  "/favicon.svg": "known-broken",
  "/__grok/icon-180.png": "known-broken",
  "/__grok/manifest.webmanifest": "known-broken",
  "/oddity-console/": "base-prefix",
  "/oddity-console/assets/styles-Cj09lGWE.css": "base-absolute",
  "/oddity-console/images/annexation-error-002.jpg": "base-absolute",
  "/oddity-console/images/annexation-error-003.jpg": "base-absolute",
  "/oddity-console/images/annexation-error-004.jpg": "base-absolute",
  "/oddity-console/media/banner.svg": "base-absolute",
  "/oddity-console/media/hero.svg": "base-absolute",
  "/oddity-console/media/mark.svg": "base-absolute",
  "/oddity-console/media/profile.svg": "base-absolute",
  "/oddity-console/media/status.svg": "base-absolute",
  "assets/annexation-B9FQE13O.js": "vite-dep",
  "assets/arrow-up-right-Ban7RtBT.js": "vite-dep",
  "assets/log-CVLDAvR9.js": "vite-dep",
  "assets/routes-hR26UboD.js": "vite-dep",
};

test("A41 compiled local literals are classified and real targets resolve", () => {
  const seen = candidates(compiled);
  // Chunk imports (./x.js) are classified by shape, not by name, so a
  // rebuilt bundle with new hashes still audits clean if targets exist.
  const chunkImports = [...seen.keys()].filter((l) => /^\.\/[a-z0-9-]+\.js$/i.test(l));
  assert.ok(chunkImports.length >= 10, `anti-vacuity: ${chunkImports.length} chunk imports`);
  const rest = [...seen.keys()].filter((l) => !chunkImports.includes(l)).sort();
  assert.deepStrictEqual(rest, Object.keys(COMPILED_CLASSIFIED).sort(),
    "unclassified (or stale) compiled local literal: audit the bundle change");
  const broken = [];
  for (const lit of chunkImports) {
    if (!fs.existsSync(path.join(assets, lit.slice(2)))) {
      broken.push(`chunk import ${lit}: no such asset`);
    }
  }
  for (const [lit, kind] of Object.entries(COMPILED_CLASSIFIED)) {
    if (kind === "base-absolute" || kind === "vite-dep") {
      const target = kind === "vite-dep" ? BASE_PATH + "/" + lit : lit;
      const r = resolveFromPage("index.html", target);
      if (r.error) broken.push(`${lit}: ${r.error}`);
    } else if (kind === "route") {
      // Router basepath is /oddity-console (pinned in test 7).
      const r = resolveFromPage("index.html", BASE_PATH + lit);
      if (r.error) broken.push(`route ${lit}: ${r.error}`);
    } else if (kind === "known-broken") {
      // Must stay broken-as-documented: if it starts resolving, the
      // finding is fixed and this classification must be updated.
      const r = resolveFromPage("index.html", lit);
      if (!r.error) broken.push(`${lit} now resolves (${r.file}): update known-broken pin`);
    }
  }
  assert.deepStrictEqual(broken, []);
  // Anchored scans backstop the literal extractor on minified code:
  // dynamic imports and router `to:` targets must all resolve.
  const index = text["index-sRGY22oi.js"];
  for (const m of index.matchAll(/import\(`\.\/([a-z0-9-]+\.js)`\)/gi)) {
    assert.ok(fs.existsSync(path.join(assets, m[1])), `dynamic import ${m[1]}`);
  }
  const tos = new Set();
  for (const f of compiled) {
    for (const m of text[f].matchAll(/\bto:`(\/[a-z]*)`/g)) tos.add(m[1]);
  }
  assert.ok(tos.size >= 4, "anti-vacuity: router to: targets");
  for (const to of tos) {
    const r = resolveFromPage("index.html", BASE_PATH + (to === "/" ? "/" : to));
    assert.ok(!r.error, `router to:${to} -> ${r.error}`);
  }
  // Skip-link hash target is rendered by the same bundle.
  assert.match(index, /href:`#content`/);
  assert.match(index, /id:`content`/);
});

test("A41 compiled known-broken head links + dormant _serverFn stay pinned", () => {
  const index = text["index-sRGY22oi.js"];
  // Router basepath makes /log-style routes resolve under the base.
  assert.ok(index.includes("`/oddity-console/`.replace(/\\/$/,``)"),
    "router basepath construction changed: re-audit routes");
  // Vite dep prefix constructor for assets/… preloads.
  assert.ok(index.includes("return`/oddity-console/`+e"),
    "vite dep prefix changed: re-audit assets/ deps");
  // Known-broken head() links: exact literals, exactly once each,
  // and absent from every SSR page (the premise that deployed pages
  // do not reference them). Fix = bundle rebuild, never hand-edit.
  for (const lit of ["/favicon.svg", "/__grok/manifest.webmanifest", "/__grok/icon-180.png"]) {
    assert.strictEqual(index.split("`" + lit + "`").length - 1, 1, `${lit} count changed`);
    for (const file of htmlFiles) {
      assert.ok(!fs.readFileSync(file, "utf8").includes(`href="${lit}"`),
        `${relOf(file)} now references ${lit}: known-broken premise gone`);
    }
  }
  const ssr = fs.readFileSync(path.join(site, "log/index.html"), "utf8");
  assert.ok(ssr.includes('href="/oddity-console/favicon.svg"'),
    "SSR favicon must stay base-absolute");
  // TanStack server-function endpoint constructor: framework adapter
  // only, no app server-fn id is constructed in the bundle, and no
  // SSR page carries a _serverFn reference. On static hosting the
  // endpoint does not exist; invoking one would 404.
  assert.strictEqual(index.split("/oddity-console/_serverFn/").length - 1, 1);
  for (const file of htmlFiles) {
    assert.ok(!fs.readFileSync(file, "utf8").includes("_serverFn"),
      `${relOf(file)} references _serverFn`);
  }
});

test("A41 hash targets constructed/checked in source exist", () => {
  // console.js opens the drawer on #oddity-scanner-drawer (index.html).
  assert.match(text["console.js"], /location\.hash === "#oddity-scanner-drawer"/);
  const r = resolveFromPage("index.html", "#oddity-scanner-drawer");
  assert.ok(!r.error, r.error);
  // platform-pointer ../#domains is resolved in the source test;
  // pin the construction so base cannot drift silently.
  assert.match(text["platform-pointer.js"], /var base = '\.\.\/';/);
  assert.match(text["platform-pointer.js"], /link\(base \+ 'intelligence\/'/);
  assert.match(text["platform-pointer.js"], /link\(base \+ '#domains'/);
});
