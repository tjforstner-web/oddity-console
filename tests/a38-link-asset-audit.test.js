/* A38 broken local link/asset audit — static assertions (node --test).
   Every href/src in the site HTML tree is classified and checked offline:
   - local refs (relative, /oddity-console/-absolute, and self-absolute
     canonical URLs) must resolve to a real file under site/. Directory
     refs resolve to index.html; extensionless refs (the SSR nav's
     /oddity-console/log etc.) resolve to <name>.html or <name>/index.html,
     matching GitHub Pages serving. Root-relative refs outside the
     /oddity-console/ project base would escape the deployed site, and
     refs escaping site/ via ../ are broken by definition.
   - same-page #fragment refs must match an id (or legacy name) in the
     same file; local refs with a fragment must match an id in the
     target HTML file.
   - 404.html is served by GitHub Pages at whatever nested URL was
     requested, so its local refs must be base-absolute: a relative
     css/styles.css would resolve under the bogus nested path and 404.
     (A38 fix: 404.html's 17 relative refs made /oddity-console/-absolute.)
   - external refs are never fetched (offline, flaky); they must be
     https and on the allowlisted hosts below, each with a reason.
     Adding a new external host is a deliberate allowlist edit.
   - dynamic refs that no static id can satisfy are allowlisted by
     exact file+ref with a reason, and stale allowlist entries fail.
   Limits: JS-constructed URLs inside .js files and inline scripts are
   out of scope (script/style bodies and comments are stripped before
   extraction); CSS url() refs are covered by css-assets.test.js;
   external targets' liveness is not checked. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const site = path.join(__dirname, "..", "site");
const BASE_PATH = "/oddity-console";
const SELF_ORIGIN = "https://tjforstner-web.github.io" + BASE_PATH;

// External hosts intentionally linked; not fetched, https only.
const EXTERNAL_HOSTS = {
  "x.com": "ApexVoidX / token social profiles and posts",
  "fonts.googleapis.com": "Google Fonts stylesheet (SSR directory pages)",
  "fonts.gstatic.com": "Google Fonts font files (preconnect)",
  "solscan.io": "Solana token explorer links",
  "pump.fun": "token launch pages",
};

// Refs resolved at runtime, not by a static file or id.
const DYNAMIC_ALLOWLIST = [
  {
    file: "research/index.html",
    ref: "#/",
    reason: "research workspace hash-router home route; " +
      "site/research/js/app.js routes on location.hash (hashchange)",
  },
];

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

// Strip comments and script/style bodies (keeping opening tags, so a
// script's own src is still audited) so JS/CSS strings cannot pose as
// attributes.
function markup(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, "$1$2")
    .replace(/(<style\b[^>]*>)[\s\S]*?(<\/style>)/gi, "$1$2");
}

const idsByFile = new Map();
const refs = []; // {file, attr, raw}
for (const file of htmlFiles) {
  const html = markup(fs.readFileSync(file, "utf8"));
  const ids = new Set();
  for (const m of html.matchAll(/(?<![-\w])(?:id|name)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    ids.add(m[1] ?? m[2]);
  }
  idsByFile.set(file, ids);
  for (const m of html.matchAll(/(?<![-\w])(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    refs.push({
      file,
      rel: relOf(file),
      attr: m[1].toLowerCase(),
      raw: (m[2] ?? m[3] ?? m[4] ?? "").replace(/&amp;/g, "&").trim(),
    });
  }
}

function decode(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}

// Resolve a local path part (no query/fragment) to an existing file.
// Returns {file} or {error}.
function resolveLocal(fromFile, pathPart) {
  let target;
  if (pathPart === BASE_PATH || pathPart.startsWith(BASE_PATH + "/")) {
    target = path.join(site, pathPart.slice(BASE_PATH.length + 1));
  } else if (pathPart.startsWith("/")) {
    return { error: `root-relative ref outside ${BASE_PATH}/ base escapes the deployed site` };
  } else {
    target = path.resolve(path.dirname(fromFile), pathPart);
  }
  if (target !== site && !target.startsWith(site + path.sep)) {
    return { error: "resolves outside site/" };
  }
  if (fs.existsSync(target)) {
    if (fs.statSync(target).isDirectory()) {
      const index = path.join(target, "index.html");
      return fs.existsSync(index)
        ? { file: index }
        : { error: `directory ${relOf(target)}/ has no index.html` };
    }
    return { file: target };
  }
  if (!path.extname(target)) {
    // GitHub Pages extensionless serving: /log -> log.html or log/index.html.
    if (fs.existsSync(target + ".html")) return { file: target + ".html" };
    const index = path.join(target, "index.html");
    if (fs.existsSync(index)) return { file: index };
  }
  return { error: `no file at ${relOf(target)}` };
}

// Classify one ref; returns {kind, ...} where kind is one of
// local | anchor | external | dynamic | broken.
function classify(ref) {
  const { raw } = ref;
  if (raw === "") return { kind: "broken", error: "empty ref" };
  const dyn = DYNAMIC_ALLOWLIST.find((d) => d.file === ref.rel && d.ref === raw);
  if (dyn) return { kind: "dynamic", allowlist: dyn };
  if (raw.startsWith("#")) return { kind: "anchor", fragment: decode(raw.slice(1)) };
  if (raw === SELF_ORIGIN || raw.startsWith(SELF_ORIGIN + "/")) {
    const rest = raw.slice(SELF_ORIGIN.length) || "/";
    const [pathPart, fragment] = rest.split("#", 2);
    return { kind: "local", pathPart: BASE_PATH + pathPart.split("?")[0],
             fragment: fragment ? decode(fragment) : "" };
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith("//")) {
    let url;
    try { url = new URL(raw.startsWith("//") ? "https:" + raw : raw); }
    catch { return { kind: "broken", error: "unparseable absolute URL" }; }
    return { kind: "external", url };
  }
  const [beforeHash, fragment] = raw.split("#", 2);
  return { kind: "local", pathPart: decode(beforeHash.split("?")[0]),
           fragment: fragment ? decode(fragment) : "" };
}

const classified = refs.map((ref) => ({ ref, ...classify(ref) }));

test("A38 audit inventory is non-vacuous", () => {
  // Anti-vacuity guards, not exact pins: lowering these is deliberate.
  assert.ok(htmlFiles.length >= 21, `expected >=21 HTML files, got ${htmlFiles.length}`);
  assert.ok(refs.length >= 600, `expected >=600 href/src refs, got ${refs.length}`);
  const local = classified.filter((c) => c.kind === "local").length;
  assert.ok(local >= 400, `expected >=400 local refs checked, got ${local}`);
});

test("A38 local href/src refs resolve to files under site/", () => {
  const broken = [];
  for (const c of classified) {
    if (c.kind === "broken") {
      broken.push(`${c.ref.rel} ${c.ref.attr}="${c.ref.raw}": ${c.error}`);
    } else if (c.kind === "local") {
      if (c.pathPart === "") continue; // query-only ref: same document
      const r = resolveLocal(c.ref.file, c.pathPart);
      if (r.error) broken.push(`${c.ref.rel} ${c.ref.attr}="${c.ref.raw}": ${r.error}`);
      else c.targetFile = r.file;
    }
  }
  assert.deepStrictEqual(broken, []);
});

test("A38 anchors resolve to ids (same-page and cross-page)", () => {
  const broken = [];
  for (const c of classified) {
    if (c.kind === "anchor") {
      if (c.fragment === "") {
        broken.push(`${c.ref.rel} href="#": placeholder anchor`);
      } else if (!idsByFile.get(c.ref.file).has(c.fragment)) {
        broken.push(`${c.ref.rel} href="${c.ref.raw}": no id="${c.fragment}" in same page`);
      }
    } else if (c.kind === "local" && c.fragment) {
      const r = c.pathPart === "" ? { file: c.ref.file } : resolveLocal(c.ref.file, c.pathPart);
      // Fragment into a non-HTML asset (e.g. SVG symbol) is not id-checked.
      if (r.file && r.file.endsWith(".html") && !idsByFile.get(r.file).has(c.fragment)) {
        broken.push(`${c.ref.rel} href="${c.ref.raw}": no id="${c.fragment}" in ${relOf(r.file)}`);
      }
    }
  }
  assert.deepStrictEqual(broken, []);
});

test("A38 external refs are https on allowlisted hosts; allowlists are used", () => {
  const broken = [];
  const seenHosts = new Set();
  for (const c of classified) {
    if (c.kind !== "external") continue;
    seenHosts.add(c.url.host);
    if (c.url.protocol !== "https:") {
      broken.push(`${c.ref.rel} ${c.ref.attr}="${c.ref.raw}": non-https external (mixed content)`);
    } else if (!EXTERNAL_HOSTS[c.url.host]) {
      broken.push(`${c.ref.rel} ${c.ref.attr}="${c.ref.raw}": host ${c.url.host} not allowlisted`);
    }
  }
  assert.deepStrictEqual(broken, []);
  for (const host of Object.keys(EXTERNAL_HOSTS)) {
    assert.ok(seenHosts.has(host), `stale external allowlist entry: ${host}`);
  }
  for (const d of DYNAMIC_ALLOWLIST) {
    assert.ok(
      classified.some((c) => c.kind === "dynamic" && c.allowlist === d),
      `stale dynamic allowlist entry: ${d.file} ${d.ref}`);
  }
  // The one dynamic entry must stay backed by the hash router it cites.
  const appJs = fs.readFileSync(path.join(site, "research/js/app.js"), "utf8");
  assert.match(appJs, /location\.hash/);
  assert.match(appJs, /hashchange/);
});

test("A38 404.html local refs are base-absolute (served at any nested URL)", () => {
  const broken = [];
  for (const c of classified) {
    if (c.ref.rel !== "404.html" || c.kind !== "local") continue;
    const selfAbsolute = c.ref.raw === SELF_ORIGIN || c.ref.raw.startsWith(SELF_ORIGIN + "/");
    if (!selfAbsolute && !c.ref.raw.startsWith(BASE_PATH + "/")) {
      broken.push(`404.html ${c.ref.attr}="${c.ref.raw}": relative ref breaks at nested 404 URLs`);
    }
  }
  assert.deepStrictEqual(broken, []);
});
