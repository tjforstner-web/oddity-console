"use strict";
/* ApexVoidX A62: release-candidate integrity audit (read-only).
 *
 * One deterministic, offline, pure-Node pass over the branch tree
 * that fails closed (named findings, nonzero exit) on any of:
 *   sha256sums     SHA256SUMS parses strictly; every entry exists
 *                  inside the tree and matches its pinned hash.
 *   sw-precache    site/sw.js PRECACHE exactly matches the shell
 *                  pages' referenced local assets plus the local
 *                  JSON files those pages' scripts fetch by literal
 *                  (no missing, no stale, no duplicates, all exist).
 *   csp            every site HTML page carries exactly one
 *                  Content-Security-Policy meta, with no
 *                  'unsafe-inline' / 'unsafe-eval'.
 *   inline-handler no on* event-handler attributes in site HTML
 *                  markup.
 *   external-link  A86: every target=_blank anchor carries rel
 *                  tokens noopener AND noreferrer (token-exact,
 *                  first attribute wins as in browsers, entity-
 *                  decoded); hrefs with javascript:/data:/
 *                  vbscript: schemes are findings (scheme check
 *                  normalizes entities, leading C0/space, and
 *                  tab/newline inside the scheme, as URL parsers
 *                  do; javascript:/vbscript: in src too, data:
 *                  in src stays out of scope — A49 pins stricter).
 *                  Protocol-relative href/src (//host, incl.
 *                  backslash forms) are classified external,
 *                  counted in the summary, and never resolved
 *                  internally or fetched; they are not findings
 *                  (the deployed page is https, so they inherit
 *                  https — see docs/external-link-audit-a86.md).
 *                  Findings name the class only, never the href
 *                  value (a query string could carry a secret).
 *   eval-sink      no eval / Function constructor / string-timer /
 *                  document.write / innerHTML-style sinks in
 *                  hand-written (source) site JS. Compiled hashed
 *                  bundles in site/assets/ are build output with no
 *                  source in this repo; they are never hand-edited
 *                  and their sink counts stay pinned by A49, so
 *                  they are out of scope here (same classification
 *                  as tests/a49-security.test.js).
 *   signals        public site/data/intelligence-signals.json holds
 *                  exactly sig-001..sig-003, each published:true.
 *   barrow         zero Barrow references (text or filename) in site/.
 *   grader-hash    site/assets/grader.js SHA-256 equals the frozen
 *                  pin recorded below; the actual hash is always
 *                  reported so a release record can quote it.
 *   secret         no secret-shaped strings and no secret filenames
 *                  under site/. Findings name the pattern class and
 *                  path only, never the matched value. Known fake
 *                  test fixtures live outside site/ (tests/) and are
 *                  out of scope by construction: only site/ is
 *                  scanned, so a fixture can never mask a real leak
 *                  in the shipped tree, and no allowlist entry can
 *                  silently exempt shipped bytes.
 *   sitemap        every sitemap.xml loc is under the canonical
 *                  base, unique, and resolves to a file in site/.
 *   internal-link  every local href/src in site HTML resolves to a
 *                  file in site/ (directory -> index.html,
 *                  extensionless -> <name>.html or <name>/index.html,
 *                  matching GitHub Pages serving; refs escaping
 *                  site/ or the /oddity-console/ base are findings).
 *   static-a11y    A87: every site HTML page passes the static
 *                  accessibility rules in tools/static-a11y-audit.js
 *                  (html lang, exactly one non-empty title, meta
 *                  viewport, img alt with explicit decorative
 *                  marker for empty alt, no duplicate ids, no
 *                  heading-level skips, labelled form controls,
 *                  named buttons). Findings carry page path +
 *                  rule name + counts only. The seven compiled
 *                  legacy SSR pages carry one pinned known-legacy
 *                  img-empty-alt each; any other count fails.
 *   inventory      anti-vacuity: a missing/empty category is a
 *                  finding, never a silent pass.
 *
 * Read-only: this tool only reads files. No network, no writes, no
 * child processes. Output is deterministic: walks and findings are
 * sorted, and no timestamps are emitted.
 *
 * Limits: static/regex inventory (a sink or URL assembled purely at
 * runtime can evade it; CSP is the runtime backstop). Fragment (#id)
 * targets, srcset, CSS url() refs, and JS-constructed URLs are
 * covered by A38/css-assets/A41 respectively, not re-checked here.
 * External link liveness is never fetched. The _blank rel rule
 * covers anchors only (<area>/<form> targets are out of scope; A49
 * pins no <base> and inventories forms). Same-model tooling is
 * not independent verification; integration is not intelligence.
 *
 * Usage:
 *   node tools/release-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { audit } = require("./tools/release-audit.js");
 */
const crypto = require("node:crypto");
const staticA11y = require("./static-a11y-audit.js");
const fs = require("node:fs");
const path = require("node:path");

const BASE_PATH = "/oddity-console";
const SELF_ORIGIN = "https://tjforstner-web.github.io" + BASE_PATH;
/* Frozen grader pin. Provenance: docs/avx-m45-baseline-and-evidence.md
 * and tests/a48-seo-deploy-prep.test.js record the same hash for
 * site/assets/grader.js. The grader is frozen: a mismatch here means
 * stop and investigate, never re-pin to make the audit pass. */
const GRADER_PATH = "site/assets/grader.js";
const GRADER_SHA256 =
  "543152154773aa67029b1e901f29f9060bccc8deb4514c225a9a77b113defa30";
const EXPECTED_SIGNAL_IDS = ["sig-001", "sig-002", "sig-003"];
const SHELL_PAGES = ["index.html", "intelligence/index.html"];
const TEXT_EXTS = new Set([".html", ".js", ".css", ".json", ".xml",
  ".txt", ".svg", ".md", ""]);

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}
function posixRel(root, p) {
  return path.relative(root, p).split(path.sep).join("/");
}
function walkFiles(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}
function readText(p) {
  try { return fs.readFileSync(p, "utf8"); } catch { return null; }
}
function isCompiledBundle(name) {
  const m = name.match(/-([A-Za-z0-9]{8})\.js$/);
  return !!m && /[A-Z]/.test(m[1]);
}
/* Strip comments and script/style bodies (keeping opening tags) so
 * JS/CSS strings cannot pose as markup attributes. */
function markup(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, "$1$2")
    .replace(/(<style\b[^>]*>)[\s\S]*?(<\/style>)/gi, "$1$2");
}

/* A86: decode the character references a browser decodes in an
 * attribute value before URL/target/rel interpretation: numeric
 * (decimal/hex, semicolon optional as browsers tolerate) plus the
 * named references that can spell scheme punctuation or whitespace.
 * Unknown named references are left as-is (fail-closed downstream:
 * an undecoded scheme simply fails internal resolution). */
const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'",
  colon: ":", Tab: "\t", NewLine: "\n",
};
function decodeEntities(value) {
  return value
    .replace(/&#(?:x([0-9a-fA-F]+)|([0-9]+));?/g, (m, hex, dec) => {
      const cp = parseInt(hex ?? dec, hex ? 16 : 10);
      if (!cp || cp > 0x10ffff) return "\ufffd";
      try { return String.fromCodePoint(cp); } catch { return "\ufffd"; }
    })
    .replace(/&([A-Za-z]+);/g, (m, name) =>
      Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, name)
        ? NAMED_ENTITIES[name] : m);
}
/* Normalize an href/src value the way a URL parser does before
 * scheme detection: character references already decoded by the
 * caller, ASCII tab/newline removed anywhere, leading C0 controls
 * and space stripped. Returns the lowercased scheme or null. */
function urlScheme(decodedValue) {
  const normalized = decodedValue
    .replace(/[\t\n\r]/g, "")
    .replace(/^[\u0000-\u0020]+/, "");
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(normalized);
  return m ? m[1].toLowerCase() : null;
}
function isProtocolRelative(decodedValue) {
  const normalized = decodedValue
    .replace(/[\t\n\r]/g, "")
    .replace(/^[\u0000-\u0020]+/, "");
  /* Browsers treat backslashes as slashes for special schemes, so
   * \\host, /\host and \/host are protocol-relative too. */
  return /^[/\\][/\\]/.test(normalized);
}
/* Parse one tag's attributes: lowercased names, entity-decoded
 * values, first occurrence wins (browser semantics — a second rel
 * attribute is ignored by browsers, so it must not satisfy the
 * _blank rule here either). */
function parseAttrs(tag) {
  const inner = tag.replace(/^<[a-z][^\s/>]*/i, "").replace(/\/?>$/, "");
  const attrs = new Map();
  const re = /([^\s"'`=<>\\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g;
  for (const m of inner.matchAll(re)) {
    const name = m[1].toLowerCase();
    if (!attrs.has(name))
      attrs.set(name, decodeEntities(m[2] ?? m[3] ?? m[4] ?? ""));
  }
  return attrs;
}

/* Resolve a local path part (no query/fragment) against site/.
 * fromDirRel is the site-relative directory of the referring page
 * ("" for root). Returns { rel } site-relative file, or { error }. */
function resolveLocal(siteDir, fromDirRel, pathPart) {
  let rel;
  if (pathPart === SELF_ORIGIN || pathPart.startsWith(SELF_ORIGIN + "/")) {
    rel = pathPart.slice(SELF_ORIGIN.length + 1);
  } else if (pathPart === BASE_PATH || pathPart.startsWith(BASE_PATH + "/")) {
    rel = pathPart.slice(BASE_PATH.length + 1);
  } else if (pathPart.startsWith("/")) {
    return { error: "root-relative ref outside " + BASE_PATH +
      "/ base escapes the deployed site" };
  } else {
    rel = path.posix.normalize(path.posix.join(fromDirRel, pathPart));
  }
  if (rel === ".") rel = "";
  if (rel === ".." || rel.startsWith("../") || path.posix.isAbsolute(rel))
    return { error: "resolves outside site/" };
  const candidates = rel === "" ? ["index.html"]
    : rel.endsWith("/") ? [rel + "index.html"]
    : [rel, rel + ".html", rel + "/index.html"];
  for (const c of candidates) {
    const full = path.join(siteDir, c);
    try {
      if (fs.statSync(full).isFile()) return { rel: c };
    } catch { /* keep trying */ }
  }
  return { error: "no file in site/ for " + (rel || "(root)") };
}

function audit(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const add = (check, p, detail) => findings.push({ check, path: p, detail });
  const summary = {
    sha256Entries: 0, precacheEntries: 0, htmlPages: 0,
    sourceJsFiles: 0, sitemapUrls: 0, internalRefs: 0,
    blankTargetAnchors: 0, externalRefs: 0, protocolRelativeRefs: 0,
    a11yImages: 0, a11yButtons: 0, a11yFormControls: 0,
    a11yHeadings: 0, a11yKnownLegacy: 0,
    graderSha256: null, graderPinnedSha256: GRADER_SHA256,
  };

  const siteFiles = walkFiles(siteDir);
  const siteRel = (p) => posixRel(siteDir, p);
  if (!fs.existsSync(siteDir))
    add("inventory", "site", "site/ directory missing");
  const htmlFiles = siteFiles.filter((p) => p.endsWith(".html"));
  summary.htmlPages = htmlFiles.length;
  if (htmlFiles.length === 0)
    add("inventory", "site", "no HTML pages found under site/");

  /* ---- sha256sums ---- */
  const manifestText = readText(path.join(root, "SHA256SUMS"));
  if (manifestText === null) {
    add("sha256sums", "SHA256SUMS", "manifest missing or unreadable");
  } else {
    const seen = new Set();
    const lines = manifestText.split("\n");
    if (lines[lines.length - 1] === "") lines.pop();
    if (lines.length === 0)
      add("sha256sums", "SHA256SUMS", "manifest is empty");
    for (const line of lines) {
      const m = /^([0-9a-f]{64})  (\S+)$/.exec(line);
      if (!m) {
        add("sha256sums", "SHA256SUMS",
          "malformed line: " + JSON.stringify(line.slice(0, 80)));
        continue;
      }
      const [, pinned, file] = m;
      if (seen.has(file))
        add("sha256sums", file, "duplicate manifest entry");
      seen.add(file);
      if (path.posix.isAbsolute(file) || file.split("/").includes("..")) {
        add("sha256sums", file, "manifest path escapes the tree");
        continue;
      }
      summary.sha256Entries += 1;
      let bytes;
      try { bytes = fs.readFileSync(path.join(root, file)); }
      catch {
        add("sha256sums", file, "pinned file missing");
        continue;
      }
      const actual = sha256(bytes);
      if (actual !== pinned)
        add("sha256sums", file,
          "hash mismatch: pinned " + pinned + " actual " + actual);
    }
  }

  /* ---- sw-precache ---- */
  const swText = readText(path.join(siteDir, "sw.js"));
  let precache = null;
  if (swText === null) {
    add("sw-precache", "site/sw.js", "service worker missing");
  } else {
    const parseList = (label, re) => {
      const m = re.exec(swText);
      if (!m) return null;
      const body = m[1];
      const items = [...body.matchAll(/"([^"]*)"|'([^']*)'/g)]
        .map((x) => x[1] ?? x[2]);
      const residue = body.replace(/"[^"]*"|'[^']*'/g, "")
        .replace(/[\s,]/g, "");
      if (residue !== "") {
        add("sw-precache", "site/sw.js",
          label + " contains non-string-literal content; refusing to guess");
        return null;
      }
      return items;
    };
    const core = parseList("CORE_PAGES",
      /var\s+CORE_PAGES\s*=\s*\[([\s\S]*?)\]\s*;/);
    const rest = parseList("PRECACHE",
      /var\s+PRECACHE\s*=\s*CORE_PAGES\.concat\(\[([\s\S]*?)\]\)\s*;/);
    if (core === null || rest === null) {
      add("sw-precache", "site/sw.js",
        "CORE_PAGES/PRECACHE literal lists not found in expected form");
    } else {
      precache = [...core, ...rest];
      summary.precacheEntries = precache.length;
      if (new Set(precache).size !== precache.length)
        add("sw-precache", "site/sw.js", "duplicate precache entries");
      for (const rel of precache) {
        const file = rel === "./" ? "index.html"
          : rel.endsWith("/") ? rel + "index.html" : rel;
        if (!fs.existsSync(path.join(siteDir, file)))
          add("sw-precache", "site/" + file,
            "precached entry does not exist: " + rel);
      }
      /* Expected set: core pages + local assets the shell pages
       * reference + local JSON their scripts fetch by literal. */
      const expected = new Set(core);
      for (const page of SHELL_PAGES) {
        const html = readText(path.join(siteDir, page));
        if (html === null) {
          add("sw-precache", "site/" + page, "shell page missing");
          continue;
        }
        const pageDir = path.posix.dirname(page) === "."
          ? "" : path.posix.dirname(page);
        const scriptRels = [];
        for (const tag of markup(html).match(/<(?:script|link|img)\b[^>]*>/gi) || []) {
          const m = tag.match(/(?:src|href)\s*=\s*"([^"]*)"/i) ||
            tag.match(/(?:src|href)\s*=\s*'([^']*)'/i);
          if (!m) continue;
          const ref = m[1].split("#")[0].split("?")[0];
          if (!ref || /^(?:https?:)?\/\//i.test(ref) ||
              /^(?:data|mailto|tel):/i.test(ref)) continue;
          const resolved = resolveLocal(siteDir, pageDir, ref);
          if (resolved.error) {
            add("sw-precache", "site/" + page,
              "shell asset ref " + JSON.stringify(ref) + ": " + resolved.error);
            continue;
          }
          expected.add(resolved.rel);
          if (resolved.rel.endsWith(".js")) scriptRels.push(resolved.rel);
        }
        for (const scriptRel of scriptRels) {
          const js = readText(path.join(siteDir, scriptRel));
          if (js === null) continue;
          const fetchRe =
            /fetch\(\s*(?:new\s+URL\(\s*)?["']([^"']+\.json)["']/g;
          for (const m of js.matchAll(fetchRe)) {
            const ref = m[1];
            if (/^(?:https?:)?\/\//i.test(ref)) continue;
            const resolved = resolveLocal(siteDir, pageDir, ref);
            if (resolved.error) {
              add("sw-precache", "site/" + scriptRel,
                "fetch literal " + JSON.stringify(ref) + " from " + page +
                ": " + resolved.error);
            } else {
              expected.add(resolved.rel);
            }
          }
        }
      }
      /* Core pages are listed in directory form ("./",
       * "intelligence/"); normalize both sides to file form. */
      const toFile = (rel) => rel === "./" ? "index.html"
        : rel.endsWith("/") ? rel + "index.html" : rel;
      const actualSet = new Set(precache.map(toFile));
      for (const rel of [...expected].sort())
        if (!actualSet.has(toFile(rel)))
          add("sw-precache", "site/sw.js",
            "missing precache entry for shell asset: " + toFile(rel));
      for (const rel of [...actualSet].sort())
        if (![...expected].some((e) => toFile(e) === rel))
          add("sw-precache", "site/sw.js",
            "stale precache entry not referenced by shell pages: " + rel);
    }
  }

  /* ---- csp + inline-handler + internal-link (per HTML page) ---- */
  for (const file of htmlFiles) {
    const rel = siteRel(file);
    const html = readText(file);
    if (html === null) {
      add("inventory", "site/" + rel, "HTML page unreadable");
      continue;
    }
    const cspMetas = [...html.matchAll(/<meta\b[^>]*>/gi)]
      .map((m) => m[0])
      .filter((tag) => /http-equiv\s*=\s*"Content-Security-Policy"/i.test(tag) ||
        /http-equiv\s*=\s*'Content-Security-Policy'/i.test(tag));
    if (cspMetas.length !== 1) {
      add("csp", "site/" + rel,
        "expected exactly one CSP meta, found " + cspMetas.length);
    } else {
      const cm = cspMetas[0].match(/content\s*=\s*"([^"]*)"/i) ||
        cspMetas[0].match(/content\s*=\s*'([^']*)'/i);
      const policy = cm ? cm[1] : "";
      if (!policy.trim())
        add("csp", "site/" + rel, "CSP meta has empty content");
      for (const bad of ["'unsafe-inline'", "'unsafe-eval'"])
        if (policy.includes(bad))
          add("csp", "site/" + rel, "CSP allows " + bad);
    }
    /* A87 static-a11y: same page bytes, rules and known-legacy
     * pins live in tools/static-a11y-audit.js. */
    const a11y = staticA11y.auditPage(html);
    summary.a11yImages += a11y.counts.images;
    summary.a11yButtons += a11y.counts.buttons;
    summary.a11yFormControls += a11y.counts.formControls;
    summary.a11yHeadings += a11y.counts.headings;
    const applied = staticA11y.applyKnownLegacy("site/" + rel,
      a11y.violations);
    summary.a11yKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      add("static-a11y", "site/" + rel,
        staticA11y.formatDetail(finding));
    const body = markup(html);
    for (const tag of body.match(/<[a-z][^>]*>/gi) || []) {
      const handler = tag.match(/\s(on[a-z]+)\s*=/i);
      if (handler)
        add("inline-handler", "site/" + rel,
          "inline event handler attribute: " + handler[1].toLowerCase());
    }
    /* A86 external-link: target=_blank anchors must carry both rel
     * tokens. Anchor tag match tolerates quoted ">" in attribute
     * values so an earlier attribute cannot truncate the tag and
     * hide a later target. Detail names missing tokens only. */
    for (const tag of body.match(
        /<a\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) || []) {
      const attrs = parseAttrs(tag);
      const target = (attrs.get("target") ?? "").trim().toLowerCase();
      if (target !== "_blank") continue;
      summary.blankTargetAnchors += 1;
      const relTokens = new Set((attrs.get("rel") ?? "")
        .toLowerCase().split(/\s+/).filter(Boolean));
      const missing = ["noopener", "noreferrer"]
        .filter((token) => !relTokens.has(token));
      if (missing.length > 0)
        add("external-link", "site/" + rel,
          "target=_blank anchor missing rel token(s): " +
          missing.join(", "));
    }
    const pageDir = path.posix.dirname(rel) === "."
      ? "" : path.posix.dirname(rel);
    for (const m of body.matchAll(
        /(?<![-\w])(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      const raw = (m[2] ?? m[3] ?? m[4] ?? "").replace(/&amp;/g, "&").trim();
      const attr = m[1].toLowerCase();
      /* A86 external-link: dangerous schemes are findings. The
       * scheme is read from the entity-decoded, parser-normalized
       * value so &#106;avascript:, leading-space and tab-in-scheme
       * forms cannot evade it. data: is a finding in href only;
       * data: in src stays skipped (A49 pins stricter). The href
       * value itself is never echoed. */
      const decodedRef = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
      const scheme = urlScheme(decodedRef);
      if (scheme === "javascript" || scheme === "vbscript" ||
          (scheme === "data" && attr === "href")) {
        add("external-link", "site/" + rel,
          "dangerous URL scheme in " + attr + ": " + scheme + ":");
        continue;
      }
      if (!raw || raw.startsWith("#") ||
          /^(?:data|mailto|tel|blob):/i.test(raw)) continue;
      if (/^https?:\/\//i.test(raw) &&
          raw !== SELF_ORIGIN && !raw.startsWith(SELF_ORIGIN + "/")) {
        summary.externalRefs += 1;
        continue; /* external: never fetched */
      }
      if (isProtocolRelative(decodedRef)) {
        /* Classified external, counted, documented — not a finding
         * and never resolved against site/ (see header). */
        summary.protocolRelativeRefs += 1;
        summary.externalRefs += 1;
        continue;
      }
      const pathPart = raw.split("#")[0].split("?")[0];
      if (!pathPart) continue;
      summary.internalRefs += 1;
      let decoded = pathPart;
      try { decoded = decodeURIComponent(pathPart); } catch { /* keep raw */ }
      const resolved = resolveLocal(siteDir, pageDir, decoded);
      if (resolved.error)
        add("internal-link", "site/" + rel,
          m[1].toLowerCase() + "=" + JSON.stringify(raw) + ": " +
          resolved.error);
    }
  }

  /* ---- eval-sink (hand-written source JS only) ---- */
  const sourceJs = siteFiles.filter((p) => p.endsWith(".js") &&
    !(path.dirname(p) === path.join(siteDir, "assets") &&
      isCompiledBundle(path.basename(p))));
  summary.sourceJsFiles = sourceJs.length;
  if (sourceJs.length === 0)
    add("inventory", "site", "no source JS files found under site/");
  const SINKS = [
    [/\beval\s*\(/, "eval("],
    [/\bnew\s+Function\s*\(/, "Function constructor"],
    [/\bset(?:Timeout|Interval)\s*\(\s*["'`]/, "string timer"],
    [/document\.write/, "document.write"],
    [/\.innerHTML\s*[+=]/, "innerHTML assignment"],
    [/\.outerHTML\s*[+=]/, "outerHTML assignment"],
    [/insertAdjacentHTML/, "insertAdjacentHTML"],
    [/\bsrcdoc\b/, "srcdoc"],
    [/dangerouslySetInnerHTML/, "dangerouslySetInnerHTML"],
    [/setAttribute\(\s*['"]on/i, "setAttribute on* handler"],
  ];
  for (const file of sourceJs) {
    const text = readText(file);
    if (text === null) continue;
    for (const [re, label] of SINKS)
      if (re.test(text))
        add("eval-sink", "site/" + siteRel(file),
          "banned sink in source JS: " + label);
  }

  /* ---- signals ---- */
  const signalsRel = "data/intelligence-signals.json";
  const signalsText = readText(path.join(siteDir, signalsRel));
  if (signalsText === null) {
    add("signals", "site/" + signalsRel, "public signals JSON missing");
  } else {
    let data = null;
    try { data = JSON.parse(signalsText); }
    catch (e) {
      add("signals", "site/" + signalsRel, "invalid JSON: " + e.message);
    }
    if (data !== null) {
      const signals = Array.isArray(data.signals) ? data.signals : null;
      if (signals === null) {
        add("signals", "site/" + signalsRel, "no signals array");
      } else {
        const ids = signals.map((s) => s && s.id);
        if (JSON.stringify(ids) !== JSON.stringify(EXPECTED_SIGNAL_IDS))
          add("signals", "site/" + signalsRel,
            "expected exactly " + EXPECTED_SIGNAL_IDS.join(", ") +
            "; found " + (ids.join(", ") || "(none)"));
        for (const s of signals)
          if (!s || s.published !== true)
            add("signals", "site/" + signalsRel,
              "signal " + (s && s.id ? s.id : "(no id)") +
              " is not published:true");
      }
    }
  }

  /* ---- barrow + secret (shipped tree only) ---- */
  const SECRET_PATTERNS = [
    [/-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/, "private-key block"],
    [/\bghp_[A-Za-z0-9]{20,}/, "GitHub personal access token shape"],
    [/\bgithub_pat_[A-Za-z0-9_]{20,}/, "GitHub fine-grained token shape"],
    [/\bsk-[A-Za-z0-9]{20,}/, "sk- API key shape"],
    [/\bAKIA[0-9A-Z]{16}\b/, "AWS access key id shape"],
    [/\bxox[baprs]-[A-Za-z0-9-]{10,}/, "Slack token shape"],
    [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
      "JWT shape"],
    [/\b(?:api[_-]?key|client[_-]?secret|password|passwd)\s*[:=]\s*["'][A-Za-z0-9_\-]{16,}["']/i,
      "credential assignment shape"],
  ];
  const SECRET_FILENAME =
    /(?:^\.env(?:\.|$)|(?:^|\/)(?:id_rsa|id_ed25519|credentials[^/]*)$|\.(?:pem|key|p12|pfx)$)/i;
  for (const file of siteFiles) {
    const rel = siteRel(file);
    if (/barrow/i.test(rel))
      add("barrow", "site/" + rel, "Barrow reference in filename");
    if (SECRET_FILENAME.test(rel))
      add("secret", "site/" + rel, "secret-shaped filename in site/");
    if (!TEXT_EXTS.has(path.extname(file).toLowerCase())) continue;
    const text = readText(file);
    if (text === null) continue;
    if (/barrow/i.test(text))
      add("barrow", "site/" + rel, "Barrow reference in shipped text");
    for (const [re, label] of SECRET_PATTERNS)
      if (re.test(text))
        add("secret", "site/" + rel,
          "secret-shaped string in site/: " + label +
          " (value withheld)");
  }

  /* ---- grader-hash ---- */
  try {
    summary.graderSha256 =
      sha256(fs.readFileSync(path.join(root, GRADER_PATH)));
    if (summary.graderSha256 !== GRADER_SHA256)
      add("grader-hash", GRADER_PATH,
        "frozen grader hash mismatch: pinned " + GRADER_SHA256 +
        " actual " + summary.graderSha256 +
        " — stop and investigate; never re-pin to pass");
  } catch {
    add("grader-hash", GRADER_PATH, "grader file missing or unreadable");
  }

  /* ---- sitemap ---- */
  const sitemapText = readText(path.join(siteDir, "sitemap.xml"));
  if (sitemapText === null) {
    add("sitemap", "site/sitemap.xml", "sitemap missing");
  } else {
    const locs = [...sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => m[1].trim());
    summary.sitemapUrls = locs.length;
    if (locs.length === 0)
      add("sitemap", "site/sitemap.xml", "sitemap has no loc entries");
    if (new Set(locs).size !== locs.length)
      add("sitemap", "site/sitemap.xml", "duplicate sitemap loc entries");
    for (const loc of locs) {
      if (loc !== SELF_ORIGIN && !loc.startsWith(SELF_ORIGIN + "/")) {
        add("sitemap", "site/sitemap.xml",
          "loc outside canonical base: " + loc);
        continue;
      }
      const resolved = resolveLocal(siteDir, "", loc);
      if (resolved.error)
        add("sitemap", "site/sitemap.xml",
          "loc does not resolve: " + loc + " (" + resolved.error + ")");
    }
  }

  findings.sort((a, b) =>
    a.check < b.check ? -1 : a.check > b.check ? 1
    : a.path < b.path ? -1 : a.path > b.path ? 1
    : a.detail < b.detail ? -1 : a.detail > b.detail ? 1 : 0);
  return { ok: findings.length === 0, summary, findings };
}

function main(argv) {
  let root = path.join(__dirname, "..");
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") json = true;
    else if (argv[i] === "--root" && argv[i + 1]) root = argv[++i];
    else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log("Usage: node tools/release-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error("release-audit: unknown argument: " + argv[i]);
      console.error("Usage: node tools/release-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = audit(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("release-audit: " + (result.ok ? "PASS" : "FAIL") +
      " (" + result.findings.length + " finding(s))");
    console.log("  sha256sums entries: " + s.sha256Entries +
      "; precache entries: " + s.precacheEntries +
      "; html pages: " + s.htmlPages +
      "; source JS: " + s.sourceJsFiles +
      "; sitemap urls: " + s.sitemapUrls +
      "; internal refs: " + s.internalRefs +
      "; _blank anchors: " + s.blankTargetAnchors +
      "; external refs: " + s.externalRefs +
      "; protocol-relative refs: " + s.protocolRelativeRefs);
    console.log("  a11y images: " + s.a11yImages +
      "; buttons: " + s.a11yButtons +
      "; form controls: " + s.a11yFormControls +
      "; headings: " + s.a11yHeadings +
      "; known-legacy pinned occurrences: " + s.a11yKnownLegacy);
    console.log("  grader " + GRADER_PATH + " sha256: " +
      (s.graderSha256 || "(missing)") +
      (s.graderSha256 === s.graderPinnedSha256 ? " (matches frozen pin)"
        : " (PIN MISMATCH, pinned " + s.graderPinnedSha256 + ")"));
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " + f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = { audit, GRADER_PATH, GRADER_SHA256, EXPECTED_SIGNAL_IDS };
