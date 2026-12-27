/* A40 netlify.toml header CSP — resolves the divergence A37 recorded.
   Browsers enforce header CSP AND per-page meta CSP (intersection), so a
   single site-wide header has exactly one correct shape: the union
   envelope of every page's meta policy. Anything narrower silently breaks
   the pages that need more; anything wider is still narrowed back by each
   page's meta, so the effective policy per page stays the A37 policy.
   The old header was narrower in three breaking ways and wider in two:
   - script-src 'self' with no hashes would block the SSR pages' inline
     hydration scripts and the homepage JSON-LD block under Netlify.
   - style-src/font-src 'self' would block the SSR pages' Google Fonts
     stylesheet (fonts.googleapis.com) and font files (fonts.gstatic.com),
     while legacy pages genuinely need font-src 'self' (css/fonts.css).
   - frame/media/worker/manifest fell back to default-src 'self' although
     no page frames, plays media, or links a manifest; worker is the one
     real use (home registers sw.js, intelligence ../sw.js),
     so worker-src is explicit 'self', the rest explicit 'none'.
   - img-src allowed data: although A37 proved no data: images anywhere
     in site HTML/JS/CSS -> dropped to 'self', matching every meta.
   connect-src is unchanged: 'self' plus exactly the six native-browsing
   API origins, asserted against the code allowlist below so intelligence
   browsing cannot be broken by a header edit.
   Header-only directives stay: frame-ancestors 'none' (ignored in meta)
   and upgrade-insecure-requests (Netlify serves https; A37 kept it out of
   metas only to protect plain-http local preview).
   Limits: this pins the header as an envelope, not as a standalone
   policy — a future page without a meta CSP would inherit the union
   (Google Fonts origins, connect APIs, and the nine content-pinned
   inline-script hashes), so new pages still need their own meta (A37's
   inventory test forces classification). Hash order is first-appearance
   scanning pages alphabetically; if an inline script changes, A37 and
   this test both fail until meta and header are updated together.
   Not verified: no Netlify deploy exists to observe the header live
   (deploy is out of scope); this is a static intersection proof. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.join(__dirname, "..");
const site = path.join(root, "site");

const EXPECTED =
  "default-src 'self'; script-src 'self' " +
  "'sha256-aZh5EmbiJTFnafMQrlTRRCsmK75bG80/gIsj25WEmPc=' " +
  "'sha256-REkTQ3mZNdOnZ0xWxlKdqBEAWdIVpJdIT6tm57gvq8Y=' " +
  "'sha256-/xTYj8AZkdZ4D6i15SQX1Tr0K3f1dQ3KsNXT3zMWbQA=' " +
  "'sha256-i0ZFpIJ51xPPS4foxV9DltTr0z32zDtCy+RoWZR8f+c=' " +
  "'sha256-6OalU95EOc2Yqt/ZB/n1atabOVadPFAlGUL/iuH4l20=' " +
  "'sha256-ZHA96P9hjbYS9ffMkWBSVIfIvtcZobocFkqvfhBolhg=' " +
  "'sha256-zphmYZ9+RvfZwldlzC5tl5dVHCjKxAjwj7mCBsJbBZM=' " +
  "'sha256-epm1N19lJM1G4HwRGx/kc0XlwBWonVz3K3SkMzZsAtQ=' " +
  "'sha256-+KeBAyB6KDInvsLnOGspTbXTU+RbwgDFGjEGKWIA/0A='; " +
  "style-src 'self' https://fonts.googleapis.com; img-src 'self'; " +
  "font-src 'self' https://fonts.gstatic.com; " +
  "connect-src 'self' https://hn.algolia.com https://api.openalex.org " +
  "https://api.crossref.org https://earthquake.usgs.gov " +
  "https://en.wikipedia.org https://api.dexscreener.com; " +
  "frame-src 'none'; media-src 'none'; worker-src 'self'; " +
  "manifest-src 'none'; object-src 'none'; base-uri 'self'; " +
  "form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests";

function headerCsp() {
  const toml = fs.readFileSync(path.join(root, "netlify.toml"), "utf8");
  const hits = [...toml.matchAll(/Content-Security-Policy\s*=\s*"([^"]*)"/g)];
  assert.strictEqual(hits.length, 1, "exactly one header CSP in netlify.toml");
  return hits[0][1];
}
function directives(csp) {
  const out = new Map();
  for (const part of csp.split(";")) {
    const [name, ...vals] = part.trim().split(/\s+/);
    assert.ok(!out.has(name), "duplicate directive " + name);
    out.set(name, vals);
  }
  return out;
}
const pages = [];
const textFiles = [];
(function walk(dir, rel) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) walk(path.join(dir, e.name), rel + e.name + "/");
    else {
      if (e.name.endsWith(".html")) pages.push(rel + e.name);
      if (/\.(html|js|css)$/.test(e.name)) textFiles.push(rel + e.name);
    }
  }
})(site, "");
pages.sort();
const htmlOf = (rel) => fs.readFileSync(path.join(site, rel), "utf8");
function metaCsp(rel) {
  const metas = [...htmlOf(rel).matchAll(
    /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/g)];
  assert.strictEqual(metas.length, 1, rel + " exactly one CSP meta");
  return metas[0][1];
}

test("A40 header CSP is exactly the pinned union-envelope policy", () => {
  const csp = headerCsp();
  assert.strictEqual(csp, EXPECTED);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|\*|data:|blob:/);
  assert.deepStrictEqual([...directives(csp).keys()],
    ["default-src", "script-src", "style-src", "img-src", "font-src",
     "connect-src", "frame-src", "media-src", "worker-src", "manifest-src",
     "object-src", "base-uri", "form-action", "frame-ancestors",
     "upgrade-insecure-requests"]);
});

test("A40 header never narrows any page: superset of every meta directive", () => {
  const header = directives(headerCsp());
  // 'none' is the empty allowance; every other meta value must be present
  // in the header so the intersection equals the page's A37 policy.
  for (const rel of pages) {
    for (const [name, vals] of directives(metaCsp(rel))) {
      assert.ok(header.has(name), rel + " header lacks " + name);
      for (const v of vals) {
        if (v === "'none'") continue;
        assert.ok(header.get(name).includes(v),
          rel + " header " + name + " would block meta value " + v);
      }
    }
  }
  // Header-only protections the metas cannot express.
  assert.deepStrictEqual(header.get("frame-ancestors"), ["'none'"]);
  assert.deepStrictEqual(header.get("upgrade-insecure-requests"), []);
});

test("A40 script hashes are exactly the pages' inline scripts, no more", () => {
  const derived = [];
  for (const rel of pages) {
    const hashes = [...htmlOf(rel).matchAll(
      /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
      .map((m) => "'sha256-" +
        crypto.createHash("sha256").update(m[1], "utf8").digest("base64") + "'");
    for (const h of hashes) {
      assert.ok(metaCsp(rel).includes(h), rel + " meta pins its inline hash");
      if (!derived.includes(h)) derived.push(h);
    }
  }
  assert.strictEqual(derived.length, 9, "9 distinct inline scripts site-wide");
  assert.deepStrictEqual(directives(headerCsp()).get("script-src"),
    ["'self'", ...derived]);
});

test("A40 connect-src equals native-browsing allowlist; fonts both origins", () => {
  const src = fs.readFileSync(path.join(site, "assets/native-browsing.js"), "utf8");
  const m = src.match(/allowedOrigins: \[([^\]]+)\]/);
  assert.ok(m, "allowedOrigins found");
  const origins = [...m[1].matchAll(/"(https:\/\/[^"]+)"/g)].map((x) => x[1]);
  const header = directives(headerCsp());
  assert.deepStrictEqual(header.get("connect-src"), ["'self'", ...origins]);
  // SSR pages load Google Fonts; legacy pages load self-hosted fonts.
  assert.ok(pages.some((rel) => htmlOf(rel).includes("https://fonts.googleapis.com/css")),
    "some page really loads Google Fonts stylesheet");
  assert.match(fs.readFileSync(path.join(site, "css/fonts.css"), "utf8"),
    /@font-face/, "legacy self-hosted fonts really exist");
  assert.deepStrictEqual(header.get("style-src"),
    ["'self'", "https://fonts.googleapis.com"]);
  assert.deepStrictEqual(header.get("font-src"),
    ["'self'", "https://fonts.gstatic.com"]);
});

test("A40 explicit 'none'/'self' match actual site-wide resource use", () => {
  const all = textFiles.map((rel) => htmlOf(rel)).join("\n");
  // Nothing frames, plays media, links a manifest, spawns a Worker, or
  // uses data:/blob: images — so 'none' (and img-src without data:) is safe.
  assert.doesNotMatch(all, /<(iframe|video|audio|embed|object)[\s>]/);
  assert.doesNotMatch(all, /rel="manifest"/);
  assert.doesNotMatch(all, /new\s+(Shared)?Worker\s*\(/);
  assert.doesNotMatch(all, /data:image|url\(\s*data:|toDataURL|blob:/);
  const header = directives(headerCsp());
  for (const name of ["frame-src", "media-src", "manifest-src",
                      "object-src", "form-action"])
    assert.deepStrictEqual(header.get(name), ["'none'"], name);
  assert.deepStrictEqual(header.get("img-src"), ["'self'"]);
  // Worker is the exception: home registers sw.js (A52) and
  // intelligence ../sw.js, so the header must allow 'self'; only
  // homepage+intelligence metas do.
  assert.deepStrictEqual(header.get("worker-src"), ["'self'"]);
  assert.match(fs.readFileSync(path.join(site, "assets/native-browsing.js"), "utf8"),
    /serviceWorker\.register\("\.\.\/sw\.js"\)/);
  assert.match(fs.readFileSync(path.join(site, "assets/sw-register.js"), "utf8"),
    /serviceWorker\.register\("sw\.js"\)/);
  assert.ok(fs.existsSync(path.join(site, "sw.js")), "sw.js exists");
  const workerPages = pages.filter((rel) =>
    directives(metaCsp(rel)).get("worker-src").join(" ") === "'self'");
  assert.deepStrictEqual(workerPages, ["index.html", "intelligence/index.html"]);
});
