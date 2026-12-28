"use strict";
/* ApexVoidX A110: script/resource-loading audit over site/.
 *
 * Deterministic, offline, pure-Node, read-only. Wired into
 * tools/release-audit.js as the `script-loading` check and
 * runnable standalone, the same integration shape as the
 * A87/A100/A102/A104/A106/A108 audits. Fail-closed: every
 * rule below produces a named finding with a count;
 * findings carry page + rule name + counts only, never a
 * URL, attribute value, inline body, hash, or CSP token (a
 * query string or inline body could carry a secret, and a
 * loading finding must not echo it).
 *
 * Coverage was checked against the existing gate first.
 * The release gate's `csp` check proves exactly one CSP
 * meta with no 'unsafe-inline'/'unsafe-eval', A86 owns
 * dangerous schemes in href/src, A98 owns JSON-LD shape,
 * A100 owns tag structure (including duplicate
 * attributes), and internal-link owns generic href/src
 * resolution. None of them classify how scripts and
 * resource hints actually load: an external or duplicated
 * script, an inline script whose CSP hash no longer
 * matches its body (the browser then silently refuses to
 * run it), a stale hash left behind by an edit, async/
 * defer/module/nomodule combinations browsers ignore, a
 * render-blocking head script, a preload whose `as` does
 * not match its target (fetched twice or not at all), a
 * modulepreload nothing imports, or a preconnect to an
 * origin the page never uses were all invisible to the
 * gate. A37 pins the exact CSP text per page in tests;
 * A110 is the gate floor that derives the expectation
 * from the page's own scripts/hints, so it still bites on
 * a page A37's allowlist has never seen. Target
 * resolution for script/hint refs deliberately overlaps
 * internal-link (the A104 signals pattern): the loading
 * consequence is named here even if the generic check is
 * ever narrowed.
 *
 * Scope: every .html page under site/ — its <script>
 * elements (src, inline, classic/module/importmap/data
 * block) and its resource-hint <link> elements
 * (rel=preload/modulepreload/preconnect/dns-prefetch;
 * prefetch/prerender are unapproved on this site and fail
 * closed until classified here). Script/hint targets are
 * resolved against site/ with the deployed
 * /oddity-console/ base, exactly as internal-link does.
 * A modulepreload counts as used only when reachable
 * from the page's module scripts by following basename
 * mentions through local JS files; a preload counts as
 * used when its target is referenced by a non-hint tag on
 * the page or mentioned by basename in a stylesheet or
 * script the page loads. A mention is not proof of use
 * (see limits); absence of any mention is the dangling
 * signal this audit can prove statically.
 *
 * Measured on the 71b511e tree: 21 pages, 98 script
 * elements (83 local src, 0 external, 14 inline
 * executable, 1 inline data block — the home page
 * JSON-LD, hash-pinned like every inline block), 7 module
 * scripts, 48 defer, 7 async, 0 nomodule; 54 head scripts
 * of which 7 render-blocking; 45 resource hints
 * (15 preload, 16 modulepreload, 14 preconnect,
 * 0 dns-prefetch), all in head, no duplicates, every
 * preload/modulepreload target resolves and is used,
 * every preconnect origin is the Google Fonts stylesheet
 * or font origin the seven compiled legacy pages load
 * (crossorigin exactly on the font origin, which is
 * fetched CORS; the stylesheet origin is not). Every
 * inline body hash matches a script-src hash and no hash
 * is stale or duplicated. The one defect class found is
 * render-blocking-head-script: the head-link guard
 * classic script in <head> on each of the seven compiled
 * legacy SSR pages (deliberate, A42; the pages are build
 * output with no source in this repo and are never
 * hand-edited), pinned exactly below as known-legacy.
 * Zero site/ bytes changed, so no CACHE_VERSION bump
 * (A90) and no hash-pin update was required.
 *
 * Rules (count = defects of that class on the page):
 *   inventory            no HTML pages under site/, or an
 *                        unreadable page.
 *   unclosed-script      <script> with no </script>.
 *   external-script-src  http/https/protocol-relative
 *                        script src off-origin. Site
 *                        policy is zero third-party
 *                        scripts (script-src is 'self' +
 *                        hashes or 'none' on every page,
 *                        A37); an external src is both
 *                        CSP-blocked and unreviewed supply
 *                        chain, so it fails here even if a
 *                        future CSP edit allowed it —
 *                        adopting one is a deliberate
 *                        policy change to this audit.
 *   script-src-scheme    script src with a non-http(s)
 *                        scheme (data:/blob:/file:/...).
 *   script-src-empty     src attribute present but empty
 *                        (browsers fetch the page itself).
 *   script-src-unresolved
 *                        local src resolving to no file in
 *                        site/ (including refs escaping
 *                        site/ or the deployed base).
 *   script-target-not-js local src resolving to a file
 *                        that is not .js/.mjs.
 *   script-type-inert-src
 *                        src on a script whose type is not
 *                        a JavaScript MIME essence or
 *                        module (data block / importmap):
 *                        the file is never executed.
 *   duplicate-script-src same resolved target (or same
 *                        external URL) loaded more than
 *                        once on one page. Count = extra
 *                        loads beyond the first.
 *   duplicate-inline-script
 *                        exact-duplicate inline executable
 *                        body on one page. Count = extras.
 *   inline-script-unhashed
 *                        inline executable/importmap/
 *                        speculation-rules block with no
 *                        matching script-src hash or nonce
 *                        (and no 'unsafe-inline', which the
 *                        gate's csp check bans outright):
 *                        the browser refuses to run it.
 *   csp-hash-stale       script-src hash token matching no
 *                        inline script body on the page
 *                        (left behind by an edit; widens
 *                        policy for content that no longer
 *                        exists and hides the drift).
 *   csp-hash-duplicate   same hash token repeated in
 *                        script-src. Count = extras.
 *   csp-script-src       script-src incoherence: CSP meta
 *                        count not exactly one, duplicate
 *                        script-src directive, no effective
 *                        script-src/default-src, 'none'
 *                        combined with other tokens, or a
 *                        local script/modulepreload/
 *                        script-preload the effective
 *                        script-src does not allow (no
 *                        'self' and no matching host).
 *   csp-script-src-broad effective script-src carries *,
 *                        data:, blob:, http:, https:, or
 *                        filesystem: — a scheme/wildcard
 *                        source that admits scripts this
 *                        audit cannot inventory.
 *   async-defer-conflict async and defer together on an
 *                        external script (async wins, defer
 *                        is ignored; the author meant one).
 *   inline-loading-attr  defer/async where browsers ignore
 *                        it: inline classic script, defer
 *                        on an inline module, or either on
 *                        an inline data/importmap block.
 *   module-defer         defer on an external module
 *                        script (modules are deferred by
 *                        default; the attribute is ignored
 *                        and misstates the load order).
 *   nomodule-incoherent  nomodule where it cannot apply:
 *                        type=module, inline, or data/
 *                        importmap block.
 *   render-blocking-head-script
 *                        classic external script in <head>
 *                        without defer/async, or inline
 *                        classic script in <head>: parsing
 *                        and first render wait for it.
 *                        Known-legacy pinned on the seven
 *                        compiled pages (head-link guard).
 *   crossorigin-invalid  crossorigin value other than
 *                        "", anonymous, use-credentials,
 *                        or crossorigin on an inline
 *                        script where it is meaningless.
 *   integrity-invalid    integrity attribute malformed
 *                        (no valid sha256/384/512 token),
 *                        or on an inline script.
 *   integrity-mismatch   local script/hint target whose
 *                        bytes match none of its integrity
 *                        hashes: the browser refuses it.
 *   hint-rel-unapproved  rel=prefetch or prerender: not in
 *                        this site's approved hint set.
 *   hint-href-missing    resource hint with no/empty href.
 *   hint-outside-head    resource hint after </head>: a
 *                        hint discovered in body defeats
 *                        its purpose; deliberate exceptions
 *                        need a pin, not silence.
 *   duplicate-hint       same rel + target hinted twice
 *                        (preconnect keyed also by
 *                        crossorigin presence: one CORS and
 *                        one non-CORS connection to an
 *                        origin is legitimate). Extras.
 *   hint-target-unresolved
 *                        local preload/modulepreload target
 *                        resolving to no file in site/.
 *   hint-origin-form     preconnect/dns-prefetch href that
 *                        is not a bare http(s) origin
 *                        (path/query/fragment/userinfo, or
 *                        a relative/local ref).
 *   hint-csp-mismatch    external preload/modulepreload
 *                        origin the relevant CSP directive
 *                        does not allow: fetched hint,
 *                        blocked use (double download).
 *   hint-crossorigin-incoherent
 *                        preconnect crossorigin state wrong
 *                        for the origin's fetch mode (font/
 *                        connect/script origins are CORS;
 *                        style/img-only origins are not),
 *                        crossorigin on dns-prefetch, or
 *                        as=font preload without
 *                        crossorigin (fonts are always
 *                        CORS; the preload would not be
 *                        reused).
 *   preload-as-invalid   preload with missing/unknown `as`.
 *   preload-as-incoherent
 *                        `as` disagreeing with the type
 *                        attribute's MIME category or the
 *                        local target's extension category.
 *   dangling-preload     local preload target nothing on
 *                        the page uses (see scope).
 *   modulepreload-as-incoherent
 *                        modulepreload with `as` other than
 *                        script/worker, a non-JavaScript
 *                        `type`, or a local target that is
 *                        not .js/.mjs.
 *   dangling-modulepreload
 *                        modulepreload target not reachable
 *                        from the page's module scripts.
 *   dangling-preconnect  preconnect/dns-prefetch origin
 *                        used by no external subresource
 *                        on the page and allowed by no CSP
 *                        directive: a connection (or DNS
 *                        lookup) opened for nothing.
 *
 * Limits: static markup only. Scripts/hints injected by
 * JS, import maps constructed at runtime, dynamic
 * import() specifiers assembled from variables, and
 * response-header CSP are invisible; the basename-mention
 * reachability/usage checks can both over-credit a
 * mention in a comment/string and miss a target built by
 * concatenation. Load order beyond the defer/async/
 * module/classic classification, actual fetch timing,
 * cache reuse of a preload, and whether a preconnect is
 * reused are runtime behaviour, unproven here; physical-
 * device rendering/timing is owner item A8. External
 * targets are never fetched, so their liveness, MIME
 * type, and integrity are unverified. Same-model tooling
 * is not independent verification; integration is not
 * intelligence; no rating claim follows.
 *
 * Usage:
 *   node tools/script-loading-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditTree } =
 *   require("./tools/script-loading-audit.js");
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const BASE_PATH = "/oddity-console";
const SELF_ORIGIN = "https://tjforstner-web.github.io" + BASE_PATH;
const HINT_RELS = new Set(
  ["preload", "modulepreload", "preconnect", "dns-prefetch"]);
const UNAPPROVED_HINT_RELS = new Set(["prefetch", "prerender"]);
const JS_MIME_ESSENCES = new Set([
  "application/ecmascript", "application/javascript",
  "application/x-ecmascript", "application/x-javascript",
  "text/ecmascript", "text/javascript",
  "text/javascript1.0", "text/javascript1.1",
  "text/javascript1.2", "text/javascript1.3",
  "text/javascript1.4", "text/javascript1.5",
  "text/jscript", "text/livescript",
  "text/x-ecmascript", "text/x-javascript",
]);
const PRELOAD_AS = new Set([
  "audio", "document", "embed", "fetch", "font", "image",
  "object", "script", "style", "track", "video", "worker",
]);
/* Extension category for preload `as` coherence. Unknown
 * extensions are not judged; fetch/document accept any. */
const EXT_CATEGORY = {
  ".js": "script", ".mjs": "script", ".css": "style",
  ".jpg": "image", ".jpeg": "image", ".png": "image",
  ".gif": "image", ".webp": "image", ".svg": "image",
  ".ico": "image", ".avif": "image", ".bmp": "image",
  ".woff": "font", ".woff2": "font", ".ttf": "font",
  ".otf": "font", ".eot": "font",
  ".mp3": "audio", ".ogg": "audio", ".wav": "audio",
  ".m4a": "audio", ".flac": "audio",
  ".mp4": "video", ".webm": "video", ".mov": "video",
  ".m4v": "video", ".vtt": "track",
  ".html": "document", ".htm": "document",
  ".pdf": "embed", ".swf": "embed",
};
/* MIME essence category for preload `as` vs `type`. */
function mimeCategory(essence) {
  if (JS_MIME_ESSENCES.has(essence)) return "script";
  if (essence === "text/css") return "style";
  if (essence.startsWith("image/")) return "image";
  if (essence.startsWith("font/") ||
      essence === "application/font-woff" ||
      essence === "application/font-woff2" ||
      essence === "application/x-font-ttf" ||
      essence === "application/vnd.ms-fontobject")
    return "font";
  if (essence.startsWith("audio/")) return "audio";
  if (essence.startsWith("video/")) return "video";
  if (essence === "text/vtt") return "track";
  if (essence === "text/html") return "document";
  if (essence === "application/pdf") return "embed";
  return null;
}
/* CSP directive that governs a preload `as` category. */
const AS_DIRECTIVE = {
  script: "script-src", worker: "worker-src",
  style: "style-src", font: "font-src", image: "img-src",
  fetch: "connect-src", audio: "media-src",
  video: "media-src", track: "media-src",
  embed: "object-src", object: "object-src",
  document: "frame-src",
};

const RULES = [
  "unclosed-script", "external-script-src",
  "script-src-scheme", "script-src-empty",
  "script-src-unresolved", "script-target-not-js",
  "script-type-inert-src", "duplicate-script-src",
  "duplicate-inline-script", "inline-script-unhashed",
  "csp-hash-stale", "csp-hash-duplicate", "csp-script-src",
  "csp-script-src-broad", "async-defer-conflict",
  "inline-loading-attr", "module-defer",
  "nomodule-incoherent", "render-blocking-head-script",
  "crossorigin-invalid", "integrity-invalid",
  "integrity-mismatch", "hint-rel-unapproved",
  "hint-href-missing", "hint-outside-head",
  "duplicate-hint", "hint-target-unresolved",
  "hint-origin-form", "hint-csp-mismatch",
  "hint-crossorigin-incoherent", "preload-as-invalid",
  "preload-as-incoherent", "dangling-preload",
  "modulepreload-as-incoherent", "dangling-modulepreload",
  "dangling-preconnect",
];

/* Known-legacy pins, measured on the 71b511e tree: exact
 * page + rule + count. The head-link guard classic script
 * sits in <head> on each compiled legacy SSR page
 * (deliberate, A42; compiled pages are build output with
 * no source in this repo and are never hand-edited).
 * Growth, shrinkage, or a fix without a pin update is a
 * stale-pin finding, so the set cannot drift silently
 * either way. A pinned page absent from the tree does
 * not trip its pin (synthetic fixtures); the A110 tests
 * assert every pinned page exists in the real tree. */
const KNOWN_LEGACY = {
  "site/annexation/index.html":
    { "render-blocking-head-script": 1 },
  "site/disclosure/index.html":
    { "render-blocking-head-script": 1 },
  "site/faq/index.html": { "render-blocking-head-script": 1 },
  "site/gallery/index.html":
    { "render-blocking-head-script": 1 },
  "site/log/index.html": { "render-blocking-head-script": 1 },
  "site/projects/index.html":
    { "render-blocking-head-script": 1 },
  "site/story/index.html":
    { "render-blocking-head-script": 1 },
};

/* Attribute parsing mirrors tools/release-audit.js: names
 * lowercased, values entity-decoded, first occurrence
 * wins (browser semantics; A100 owns the duplicate-
 * attribute defect itself). */
const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'",
  colon: ":", Tab: "\t", NewLine: "\n",
};
function decodeEntities(value) {
  return value
    .replace(/&#(?:x([0-9a-fA-F]+)|([0-9]+));?/g, (m, hex, dec) => {
      const cp = parseInt(hex ?? dec, hex ? 16 : 10);
      if (!cp || cp > 0x10ffff) return "\ufffd";
      try { return String.fromCodePoint(cp); }
      catch { return "\ufffd"; }
    })
    .replace(/&([A-Za-z]+);/g, (m, name) =>
      Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, name)
        ? NAMED_ENTITIES[name] : m);
}
function parseAttrs(tag) {
  const inner = tag.replace(/^<[a-z][^\s/>]*/i, "")
    .replace(/\/?>$/, "");
  const attrs = new Map();
  const re =
    /([^\s"'`=<>\\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g;
  for (const m of inner.matchAll(re)) {
    const name = m[1].toLowerCase();
    if (!attrs.has(name))
      attrs.set(name, decodeEntities(m[2] ?? m[3] ?? m[4] ?? ""));
  }
  return attrs;
}
function normalizeRef(value) {
  return value.replace(/[\t\n\r]/g, "")
    .replace(/^[\u0000-\u0020]+/, "").trim();
}
function urlScheme(normalized) {
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(normalized);
  return m ? m[1].toLowerCase() : null;
}
function isProtocolRelative(normalized) {
  return /^[/\\][/\\]/.test(normalized);
}

/* Scan one page's markup. Comments and the raw-text
 * elements style/textarea/title are skipped opaquely so
 * script-shaped text inside them is not inventoried;
 * script bodies are captured verbatim (CSP hashes are
 * over the exact body). Returns scripts, links, metas,
 * other subresource refs, and the head/body boundary. */
function scanPage(html) {
  const scripts = [];
  const links = [];
  const metas = [];
  const otherRefs = [];
  let headEnd = -1;
  let bodyStart = -1;
  const tagRe = new RegExp(
    "<!--[\\s\\S]*?-->" +
    "|<script\\b(?:[^>\"']|\"[^\"]*\"|'[^']*')*>" +
    "|<(style|textarea|title)\\b(?:[^>\"']|\"[^\"]*\"|'[^']*')*>" +
    "|<link\\b(?:[^>\"']|\"[^\"]*\"|'[^']*')*>" +
    "|<meta\\b(?:[^>\"']|\"[^\"]*\"|'[^']*')*>" +
    "|</head\\s*>" +
    "|<body\\b(?:[^>\"']|\"[^\"]*\"|'[^']*')*>" +
    "|<(?:img|source|video|audio|embed|track|input|iframe)\\b" +
      "(?:[^>\"']|\"[^\"]*\"|'[^']*')*>" +
    "|<[a-z][^>]*>",
    "gi");
  let m;
  while ((m = tagRe.exec(html)) !== null) {
    const tag = m[0];
    const lower = tag.toLowerCase();
    if (lower.startsWith("<!--")) continue;
    if (lower.startsWith("<script")) {
      const closeRe = /<\/script\s*>/gi;
      closeRe.lastIndex = tagRe.lastIndex;
      const close = closeRe.exec(html);
      const body = close
        ? html.slice(tagRe.lastIndex, close.index)
        : html.slice(tagRe.lastIndex);
      scripts.push({ attrs: parseAttrs(tag), body,
        index: m.index, closed: close !== null });
      tagRe.lastIndex = close ? closeRe.lastIndex : html.length;
    } else if (m[1] !== undefined) {
      const closeRe = new RegExp("</" + m[1] + "\\s*>", "gi");
      closeRe.lastIndex = tagRe.lastIndex;
      const close = closeRe.exec(html);
      tagRe.lastIndex = close ? closeRe.lastIndex : html.length;
    } else if (lower.startsWith("<link")) {
      links.push({ attrs: parseAttrs(tag), index: m.index });
    } else if (lower.startsWith("<meta")) {
      metas.push({ attrs: parseAttrs(tag), index: m.index });
    } else if (lower.startsWith("</head")) {
      if (headEnd === -1) headEnd = m.index;
    } else if (lower.startsWith("<body")) {
      if (bodyStart === -1) bodyStart = m.index;
    } else if (/^<(?:img|source|video|audio|embed|track|input|iframe)\b/
        .test(lower)) {
      otherRefs.push({ attrs: parseAttrs(tag), index: m.index });
    }
  }
  return { scripts, links, metas, otherRefs, headEnd, bodyStart };
}

function classifyScriptType(attrs) {
  const raw = (attrs.get("type") ?? "").trim().toLowerCase();
  const essence = raw.split(";")[0].trim();
  if (essence === "" || JS_MIME_ESSENCES.has(essence))
    return "classic";
  if (essence === "module") return "module";
  if (essence === "importmap") return "importmap";
  if (essence === "speculationrules") return "speculationrules";
  return "data";
}

/* Classify a script/hint reference. Returns one of:
 * { kind: "empty" } { kind: "scheme" }
 * { kind: "external", url, origin }
 * { kind: "local", rel } — rel is the site-relative path
 * part before existence checks, or null when the ref
 * escapes site/ or the deployed base. */
function classifyRef(rawValue, pageDirRel) {
  const value = normalizeRef(rawValue);
  if (value === "") return { kind: "empty" };
  const noFrag = value.split("#")[0];
  const pathPart = noFrag.split("?")[0];
  if (pathPart === SELF_ORIGIN ||
      pathPart.startsWith(SELF_ORIGIN + "/")) {
    return { kind: "local",
      rel: pathPart.slice(SELF_ORIGIN.length + 1) };
  }
  const scheme = urlScheme(value);
  if (scheme === "http" || scheme === "https" ||
      isProtocolRelative(value)) {
    let url = null;
    try {
      url = new URL(isProtocolRelative(value)
        ? "https:" + value.replace(/\\/g, "/") : value);
    } catch { url = null; }
    return { kind: "external", url,
      origin: url ? url.origin : null };
  }
  if (scheme !== null) return { kind: "scheme" };
  if (pathPart === BASE_PATH ||
      pathPart.startsWith(BASE_PATH + "/")) {
    return { kind: "local",
      rel: pathPart.slice(BASE_PATH.length + 1) };
  }
  if (pathPart.startsWith("/")) return { kind: "local", rel: null };
  let decoded = pathPart;
  try { decoded = decodeURIComponent(pathPart); }
  catch { return { kind: "local", rel: null }; }
  const rel = path.posix.normalize(
    path.posix.join(pageDirRel, decoded));
  if (rel === ".." || rel.startsWith("../") ||
      path.posix.isAbsolute(rel))
    return { kind: "local", rel: null };
  return { kind: "local", rel: rel === "." ? "" : rel };
}

/* Resolve a local ref to an existing site file. Exact
 * file only, except a directory-form document preload may
 * resolve to its index.html. Returns site-relative path
 * or null. */
function resolveLocalFile(siteDir, ref, allowDirectoryIndex) {
  if (ref.kind !== "local" || ref.rel === null) return null;
  const candidates = [];
  if (ref.rel === "") candidates.push("index.html");
  else if (ref.rel.endsWith("/")) {
    if (allowDirectoryIndex) candidates.push(ref.rel + "index.html");
  } else {
    candidates.push(ref.rel);
    if (allowDirectoryIndex) candidates.push(ref.rel + "/index.html");
  }
  for (const c of candidates) {
    try {
      if (fs.statSync(path.join(siteDir, c)).isFile()) return c;
    } catch { /* keep trying */ }
  }
  return null;
}

/* Parse the page CSP. Returns { metaCount, directives,
 * duplicateScriptSrc } where directives maps name to its
 * token list (first occurrence wins, as in browsers). */
function parseCsp(metas) {
  const cspMetas = metas.filter((meta) =>
    (meta.attrs.get("http-equiv") ?? "").trim().toLowerCase() ===
      "content-security-policy");
  const directives = new Map();
  let duplicateScriptSrc = 0;
  if (cspMetas.length > 0) {
    const policy = cspMetas[0].attrs.get("content") ?? "";
    for (const part of policy.split(";")) {
      const tokens = part.trim().split(/\s+/).filter(Boolean);
      if (tokens.length === 0) continue;
      const name = tokens[0].toLowerCase();
      if (name === "script-src" && directives.has(name))
        duplicateScriptSrc += 1;
      if (!directives.has(name))
        directives.set(name, tokens.slice(1));
    }
  }
  return { metaCount: cspMetas.length, directives,
    duplicateScriptSrc };
}
/* Host-source token to origin, or null for keywords,
 * nonces, hashes, scheme sources, and wildcards. A
 * host-source without a scheme matches the page scheme
 * (https on the deployed site). */
function hostSourceOrigin(token) {
  if (token.startsWith("'") || token === "*") return null;
  if (/^[a-z][a-z0-9+.-]*:$/i.test(token)) return null;
  let value = token;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value))
    value = "https://" + value;
  try {
    const url = new URL(value.replace("://*.", "://wildcard."));
    return url.origin;
  } catch { return null; }
}
function directiveAllowsOrigin(tokens, origin) {
  if (!tokens || !origin) return false;
  for (const token of tokens) {
    if (hostSourceOrigin(token) === origin) return true;
    /* Wildcard subdomain host-source. */
    const m = /^(?:https?:\/\/)?\*\.(.+)$/i.exec(token);
    if (m) {
      try {
        const host = new URL(origin).hostname;
        if (host.endsWith("." + m[1].split("/")[0].split(":")[0]))
          return true;
      } catch { /* not an origin */ }
    }
  }
  return false;
}
function integrityTokens(value) {
  const valid = [];
  let malformed = 0;
  for (const token of value.trim().split(/\s+/).filter(Boolean)) {
    const m = /^(sha256|sha384|sha512)-([A-Za-z0-9+/]+={0,2})(\?.*)?$/
      .exec(token);
    if (m) valid.push({ algo: m[1], digest: m[2] });
    else malformed += 1;
  }
  return { valid, malformed };
}
function checkIntegrity(attrs, resolvedRel, siteDir, hit) {
  if (!attrs.has("integrity")) return;
  const { valid, malformed } =
    integrityTokens(attrs.get("integrity"));
  if (valid.length === 0 || malformed > 0) {
    hit("integrity-invalid", 1);
    return;
  }
  if (resolvedRel === null) return; /* external/unresolved:
    format checked above, bytes cannot be verified */
  let bytes;
  try { bytes = fs.readFileSync(path.join(siteDir, resolvedRel)); }
  catch { return; }
  const matches = valid.some(({ algo, digest }) =>
    crypto.createHash(algo).update(bytes).digest("base64") ===
      digest);
  if (!matches) hit("integrity-mismatch", 1);
}
function checkCrossoriginValue(attrs, hit) {
  if (!attrs.has("crossorigin")) return;
  const value = attrs.get("crossorigin").trim().toLowerCase();
  if (value !== "" && value !== "anonymous" &&
      value !== "use-credentials")
    hit("crossorigin-invalid", 1);
}

function walkFiles(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) =>
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}

/* Audit one page. ctx: { siteDir, pageDirRel, jsFiles,
 * readSiteText } — jsFiles is every site .js path
 * (site-relative) for modulepreload reachability, and
 * readSiteText(rel) returns file text or null. Returns
 * { counts, violations: [{rule, count}] }; values and
 * URLs are never returned. */
function auditPage(html, ctx) {
  const counts = {
    scripts: 0, scriptSrcLocal: 0, scriptSrcExternal: 0,
    inlineExecutable: 0, inlineData: 0, moduleScripts: 0,
    deferScripts: 0, asyncScripts: 0, nomoduleScripts: 0,
    headScripts: 0, renderBlockingHead: 0,
    bodyClassicScripts: 0, hints: 0, preload: 0,
    modulepreload: 0, preconnect: 0, dnsPrefetch: 0,
    cspHashes: 0, inlineHashed: 0,
  };
  const found = new Map();
  const hit = (rule, n) => {
    if (n > 0) found.set(rule, (found.get(rule) || 0) + n);
  };
  const { scripts, links, metas, otherRefs, headEnd, bodyStart } =
    scanPage(html);
  const boundary = headEnd !== -1 ? headEnd
    : bodyStart !== -1 ? bodyStart : html.length;
  const inHead = (index) => index < boundary;

  const csp = parseCsp(metas);
  const effectiveScriptSrc = csp.directives.get("script-src") ??
    csp.directives.get("default-src") ?? null;
  const scriptSrcTokens = effectiveScriptSrc ?? [];
  const hashTokens = scriptSrcTokens
    .map((t) => /^'(sha256|sha384|sha512)-([^']+)'$/.exec(t))
    .filter(Boolean)
    .map((m) => ({ algo: m[1], digest: m[2],
      key: m[1] + "-" + m[2] }));
  counts.cspHashes = hashTokens.length;
  const nonceTokens = new Set(scriptSrcTokens
    .map((t) => /^'nonce-([^']+)'$/.exec(t))
    .filter(Boolean).map((m) => m[1]));
  const unsafeInline = scriptSrcTokens.includes("'unsafe-inline'");
  const selfAllowed = scriptSrcTokens.includes("'self'") ||
    directiveAllowsOrigin(scriptSrcTokens,
      new URL(SELF_ORIGIN).origin);
  const cspUsable = csp.metaCount >= 1 &&
    effectiveScriptSrc !== null;
  if (csp.metaCount !== 1)
    hit("csp-script-src", Math.max(1, Math.abs(csp.metaCount - 1)));
  hit("csp-script-src", csp.duplicateScriptSrc);
  if (csp.metaCount >= 1 && effectiveScriptSrc === null)
    hit("csp-script-src", 1);
  if (scriptSrcTokens.includes("'none'") &&
      scriptSrcTokens.length > 1)
    hit("csp-script-src", 1);
  for (const token of scriptSrcTokens) {
    if (["*", "data:", "blob:", "http:", "https:",
         "filesystem:"].includes(token.toLowerCase()))
      hit("csp-script-src-broad", 1);
  }
  /* Duplicate hash tokens (extras). */
  {
    const seen = new Set();
    for (const h of hashTokens) {
      if (seen.has(h.key)) hit("csp-hash-duplicate", 1);
      seen.add(h.key);
    }
  }

  /* Origins the page actually uses: external subresource
   * refs in markup plus every CSP host-source origin. */
  const usedOrigins = new Set();
  const noteExternal = (raw) => {
    if (raw === undefined) return;
    const ref = classifyRef(raw, ctx.pageDirRel);
    if (ref.kind === "external" && ref.origin)
      usedOrigins.add(ref.origin);
  };
  for (const s of scripts) noteExternal(s.attrs.get("src"));
  for (const l of links) {
    const rels = (l.attrs.get("rel") ?? "").toLowerCase()
      .split(/\s+/).filter(Boolean);
    if (!rels.some((r) => HINT_RELS.has(r) ||
        UNAPPROVED_HINT_RELS.has(r)))
      noteExternal(l.attrs.get("href"));
  }
  for (const r of otherRefs) {
    noteExternal(r.attrs.get("src"));
    noteExternal(r.attrs.get("poster"));
  }
  const cspOriginsByDirective = new Map();
  for (const [name, tokens] of csp.directives) {
    const origins = new Set();
    for (const token of tokens) {
      const origin = hostSourceOrigin(token);
      if (origin) { origins.add(origin); usedOrigins.add(origin); }
    }
    cspOriginsByDirective.set(name, origins);
  }
  const corsOrigins = new Set();
  const nonCorsOrigins = new Set();
  for (const name of ["font-src", "connect-src", "script-src",
                      "worker-src"])
    for (const o of cspOriginsByDirective.get(name) ?? [])
      corsOrigins.add(o);
  for (const name of ["style-src", "img-src", "media-src"])
    for (const o of cspOriginsByDirective.get(name) ?? [])
      nonCorsOrigins.add(o);

  /* Non-hint local refs on the page (preload usage), and
   * text of loaded local stylesheets/scripts (basename
   * mention usage). */
  const usedLocalRefs = new Set();
  const loadedTextRels = [];
  const noteLocalRef = (raw, isText) => {
    if (raw === undefined) return;
    const ref = classifyRef(raw, ctx.pageDirRel);
    const resolved = resolveLocalFile(ctx.siteDir, ref, true);
    if (resolved !== null) {
      usedLocalRefs.add(resolved);
      if (isText) loadedTextRels.push(resolved);
    }
  };
  for (const s of scripts) noteLocalRef(s.attrs.get("src"), true);
  for (const l of links) {
    const rels = (l.attrs.get("rel") ?? "").toLowerCase()
      .split(/\s+/).filter(Boolean);
    if (rels.some((r) => HINT_RELS.has(r) ||
        UNAPPROVED_HINT_RELS.has(r))) continue;
    noteLocalRef(l.attrs.get("href"),
      rels.includes("stylesheet"));
  }
  for (const r of otherRefs) {
    noteLocalRef(r.attrs.get("src"), false);
    noteLocalRef(r.attrs.get("poster"), false);
    const srcset = r.attrs.get("srcset");
    if (srcset !== undefined)
      for (const part of srcset.split(","))
        noteLocalRef(part.trim().split(/\s+/)[0], false);
  }
  let loadedText = "";
  for (const rel of loadedTextRels) {
    const text = ctx.readSiteText(rel);
    if (text !== null) loadedText += "\n" + text;
  }

  /* Modulepreload reachability: BFS from the page's
   * module script srcs through basename mentions in local
   * JS files. */
  const reachableJs = new Set();
  {
    const queue = [];
    for (const s of scripts) {
      if (classifyScriptType(s.attrs) !== "module") continue;
      const ref = classifyRef(s.attrs.get("src") ?? "",
        ctx.pageDirRel);
      const resolved = resolveLocalFile(ctx.siteDir, ref, false);
      if (resolved !== null && !reachableJs.has(resolved)) {
        reachableJs.add(resolved);
        queue.push(resolved);
      }
    }
    while (queue.length > 0) {
      const text = ctx.readSiteText(queue.shift());
      if (text === null) continue;
      for (const candidate of ctx.jsFiles) {
        if (reachableJs.has(candidate)) continue;
        if (text.includes(path.posix.basename(candidate))) {
          reachableJs.add(candidate);
          queue.push(candidate);
        }
      }
    }
  }

  /* ---- scripts ---- */
  const srcLoadKeys = new Map();
  const inlineBodies = new Map();
  const inlineDigests = new Set();
  for (const script of scripts) {
    counts.scripts += 1;
    const attrs = script.attrs;
    const kind = classifyScriptType(attrs);
    const hasSrc = attrs.has("src");
    const defer = attrs.has("defer");
    const asyncAttr = attrs.has("async");
    const nomodule = attrs.has("nomodule");
    if (kind === "module") counts.moduleScripts += 1;
    if (defer) counts.deferScripts += 1;
    if (asyncAttr) counts.asyncScripts += 1;
    if (nomodule) counts.nomoduleScripts += 1;
    if (inHead(script.index)) counts.headScripts += 1;
    if (!script.closed) hit("unclosed-script", 1);
    checkCrossoriginValue(attrs, hit);
    if (!hasSrc && attrs.has("crossorigin"))
      hit("crossorigin-invalid", 1);
    if (!hasSrc && attrs.has("integrity"))
      hit("integrity-invalid", 1);

    /* Loading-attribute coherence. */
    if (hasSrc && asyncAttr && defer &&
        (kind === "classic" || kind === "module"))
      hit("async-defer-conflict", 1);
    if (!hasSrc && (kind === "classic" ||
        kind === "importmap" || kind === "speculationrules" ||
        kind === "data") && (defer || asyncAttr))
      hit("inline-loading-attr", 1);
    if (!hasSrc && kind === "module" && defer)
      hit("inline-loading-attr", 1);
    if (hasSrc && kind === "module" && defer && !asyncAttr)
      hit("module-defer", 1);
    if (nomodule && !(hasSrc && kind === "classic"))
      hit("nomodule-incoherent", 1);

    if (hasSrc) {
      const ref = classifyRef(attrs.get("src"), ctx.pageDirRel);
      if (kind !== "classic" && kind !== "module")
        hit("script-type-inert-src", 1);
      if (ref.kind === "empty") {
        hit("script-src-empty", 1);
      } else if (ref.kind === "scheme") {
        hit("script-src-scheme", 1);
      } else if (ref.kind === "external") {
        counts.scriptSrcExternal += 1;
        hit("external-script-src", 1);
        const key = "ext:" + (ref.url ? ref.url.href : "");
        if (srcLoadKeys.has(key)) hit("duplicate-script-src", 1);
        srcLoadKeys.set(key, true);
        checkIntegrity(attrs, null, ctx.siteDir, hit);
      } else {
        const resolved =
          resolveLocalFile(ctx.siteDir, ref, false);
        if (resolved === null) {
          hit("script-src-unresolved", 1);
          checkIntegrity(attrs, null, ctx.siteDir, hit);
        } else {
          counts.scriptSrcLocal += 1;
          if (!/\.(?:js|mjs)$/i.test(resolved))
            hit("script-target-not-js", 1);
          if (srcLoadKeys.has(resolved))
            hit("duplicate-script-src", 1);
          srcLoadKeys.set(resolved, true);
          checkIntegrity(attrs, resolved, ctx.siteDir, hit);
        }
        if (cspUsable && !selfAllowed &&
            (kind === "classic" || kind === "module"))
          hit("csp-script-src", 1);
      }
    } else {
      const executable = kind === "classic" || kind === "module";
      if (executable) counts.inlineExecutable += 1;
      else counts.inlineData += 1;
      for (const algo of ["sha256", "sha384", "sha512"])
        inlineDigests.add(algo + "-" + crypto.createHash(algo)
          .update(script.body, "utf8").digest("base64"));
      if (executable) {
        if (inlineBodies.has(script.body))
          hit("duplicate-inline-script", 1);
        inlineBodies.set(script.body, true);
      }
      const needsHash = executable || kind === "importmap" ||
        kind === "speculationrules";
      if (needsHash && cspUsable && !unsafeInline) {
        const hashed = hashTokens.some((h) =>
          inlineDigests.has(h.key) &&
          crypto.createHash(h.algo).update(script.body, "utf8")
            .digest("base64") === h.digest);
        const nonce = attrs.get("nonce");
        const nonced = nonce !== undefined &&
          nonceTokens.has(nonce);
        if (hashed || nonced) counts.inlineHashed += 1;
        else hit("inline-script-unhashed", 1);
      } else if (needsHash && unsafeInline) {
        counts.inlineHashed += 1;
      }
    }

    /* Render-blocking classification. */
    const blocking = kind === "classic" &&
      (hasSrc ? !defer && !asyncAttr : true);
    if (blocking && inHead(script.index)) {
      counts.renderBlockingHead += 1;
      hit("render-blocking-head-script", 1);
    } else if (blocking) {
      counts.bodyClassicScripts += 1;
    }
  }
  /* Stale hashes: token matching no inline body. */
  for (const h of hashTokens)
    if (!inlineDigests.has(h.key)) hit("csp-hash-stale", 1);

  /* ---- resource hints ---- */
  const hintKeys = new Map();
  for (const link of links) {
    const attrs = link.attrs;
    const rels = (attrs.get("rel") ?? "").toLowerCase()
      .split(/\s+/).filter(Boolean);
    for (const rel of rels) {
      if (UNAPPROVED_HINT_RELS.has(rel)) {
        hit("hint-rel-unapproved", 1);
        continue;
      }
      if (!HINT_RELS.has(rel)) continue;
      counts.hints += 1;
      if (rel === "preload") counts.preload += 1;
      else if (rel === "modulepreload") counts.modulepreload += 1;
      else if (rel === "preconnect") counts.preconnect += 1;
      else counts.dnsPrefetch += 1;
      if (!inHead(link.index)) hit("hint-outside-head", 1);
      checkCrossoriginValue(attrs, hit);
      const href = attrs.get("href");
      if (href === undefined || normalizeRef(href) === "") {
        hit("hint-href-missing", 1);
        continue;
      }
      const ref = classifyRef(href, ctx.pageDirRel);
      const resolved = resolveLocalFile(ctx.siteDir, ref,
        rel === "preload" &&
          (attrs.get("as") ?? "").trim().toLowerCase() ===
            "document");
      const targetKey = rel + ":" +
        (resolved !== null ? resolved
          : ref.kind === "external" && ref.url ? ref.url.href
          : normalizeRef(href)) +
        (rel === "preconnect"
          ? ":" + (attrs.has("crossorigin") ? "cors" : "plain")
          : "");
      if (hintKeys.has(targetKey)) hit("duplicate-hint", 1);
      hintKeys.set(targetKey, true);

      if (rel === "preconnect" || rel === "dns-prefetch") {
        const value = normalizeRef(href);
        let origin = null;
        let formOk = false;
        if (ref.kind === "external" && ref.url) {
          origin = ref.origin;
          formOk = (ref.url.pathname === "" ||
              ref.url.pathname === "/") &&
            ref.url.search === "" && ref.url.hash === "" &&
            ref.url.username === "" && ref.url.password === "";
          /* A bare origin written without a trailing slash
           * parses to pathname "/"; a written path beyond
           * that is the form defect. Query/fragment in the
           * written value are caught above. */
          if (!/^(?:https?:)?[/\\][/\\][^/\\?#]+[/\\]?$/i
              .test(value))
            formOk = false;
        }
        if (!formOk) {
          hit("hint-origin-form", 1);
          continue;
        }
        if (!usedOrigins.has(origin))
          hit("dangling-preconnect", 1);
        if (rel === "dns-prefetch" && attrs.has("crossorigin"))
          hit("hint-crossorigin-incoherent", 1);
        if (rel === "preconnect") {
          const cors = corsOrigins.has(origin);
          const nonCors = nonCorsOrigins.has(origin);
          if (cors && !nonCors && !attrs.has("crossorigin"))
            hit("hint-crossorigin-incoherent", 1);
          if (nonCors && !cors && attrs.has("crossorigin"))
            hit("hint-crossorigin-incoherent", 1);
        }
        continue;
      }

      /* preload / modulepreload */
      if (ref.kind === "scheme" || ref.kind === "empty") {
        hit("hint-target-unresolved", 1);
        continue;
      }
      if (ref.kind === "local" && resolved === null)
        hit("hint-target-unresolved", 1);
      checkIntegrity(attrs, resolved, ctx.siteDir, hit);

      if (rel === "modulepreload") {
        const as = (attrs.get("as") ?? "").trim().toLowerCase();
        const typeEssence = (attrs.get("type") ?? "")
          .trim().toLowerCase().split(";")[0].trim();
        let incoherent = false;
        if (as !== "" && as !== "script" && as !== "worker")
          incoherent = true;
        if (typeEssence !== "" &&
            !JS_MIME_ESSENCES.has(typeEssence))
          incoherent = true;
        if (resolved !== null &&
            !/\.(?:js|mjs)$/i.test(resolved))
          incoherent = true;
        if (incoherent) hit("modulepreload-as-incoherent", 1);
        if (ref.kind === "external") {
          if (cspUsable && !directiveAllowsOrigin(
              scriptSrcTokens, ref.origin))
            hit("hint-csp-mismatch", 1);
        } else if (resolved !== null) {
          if (cspUsable && !selfAllowed)
            hit("csp-script-src", 1);
          if (!reachableJs.has(resolved))
            hit("dangling-modulepreload", 1);
        }
        continue;
      }

      /* preload */
      const as = (attrs.get("as") ?? "").trim().toLowerCase();
      if (!PRELOAD_AS.has(as)) {
        hit("preload-as-invalid", 1);
        continue;
      }
      let incoherent = false;
      const typeEssence = (attrs.get("type") ?? "")
        .trim().toLowerCase().split(";")[0].trim();
      if (typeEssence !== "") {
        const category = mimeCategory(typeEssence);
        const expected = as === "worker" ? "script" : as;
        if (category !== null && category !== expected &&
            as !== "fetch")
          incoherent = true;
        if (category === null && as !== "fetch" &&
            as !== "document" && as !== "embed" &&
            as !== "object")
          incoherent = true;
      }
      if (resolved !== null && as !== "fetch" &&
          as !== "document") {
        const category = EXT_CATEGORY[
          path.posix.extname(resolved).toLowerCase()];
        const expected = as === "worker" ? "script" : as;
        if (category !== undefined && category !== expected &&
            !(as === "embed" && category === "document"))
          incoherent = true;
      }
      if (incoherent) hit("preload-as-incoherent", 1);
      if (as === "font" && !attrs.has("crossorigin"))
        hit("hint-crossorigin-incoherent", 1);
      if (ref.kind === "external") {
        const directive = AS_DIRECTIVE[as];
        const tokens = csp.directives.get(directive) ??
          csp.directives.get("default-src") ?? null;
        if (cspUsable && tokens !== null &&
            !directiveAllowsOrigin(tokens, ref.origin))
          hit("hint-csp-mismatch", 1);
      } else if (resolved !== null) {
        if (as === "script" && cspUsable && !selfAllowed)
          hit("csp-script-src", 1);
        const used = usedLocalRefs.has(resolved) ||
          loadedText.includes(path.posix.basename(resolved));
        if (!used) hit("dangling-preload", 1);
      }
    }
  }

  return { counts,
    violations: RULES.filter((r) => found.has(r))
      .map((rule) => ({ rule, count: found.get(rule) })) };
}

function applyKnownLegacy(pagePath, violations) {
  const pins = KNOWN_LEGACY[pagePath] || {};
  const observed = new Map(violations.map((v) => [v.rule, v.count]));
  const findings = [];
  let knownLegacy = 0;
  for (const rule of RULES) {
    const count = observed.get(rule) || 0;
    const pinned = pins[rule];
    if (pinned === undefined) {
      if (count > 0) findings.push({ rule, count });
    } else if (count === pinned) {
      knownLegacy += count;
    } else {
      findings.push({ rule, count, pinned });
    }
  }
  return { findings, knownLegacy };
}

function formatDetail(finding) {
  return "script-loading/" + finding.rule + ": " +
    finding.count + " occurrence(s)" +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, " +
        "never re-pin to pass)"
      : "");
}

function auditTree(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    slPages: 0, slScripts: 0, slScriptSrcLocal: 0,
    slScriptSrcExternal: 0, slInlineExecutable: 0,
    slInlineData: 0, slModuleScripts: 0, slDeferScripts: 0,
    slAsyncScripts: 0, slNomoduleScripts: 0,
    slHeadScripts: 0, slRenderBlockingHead: 0,
    slBodyClassicScripts: 0, slHints: 0, slPreload: 0,
    slModulepreload: 0, slPreconnect: 0, slDnsPrefetch: 0,
    slCspHashes: 0, slInlineHashed: 0, slKnownLegacy: 0,
  };
  const siteFiles = walkFiles(siteDir);
  const htmlFiles = siteFiles.filter((p) => p.endsWith(".html"));
  const jsFiles = siteFiles.filter((p) => p.endsWith(".js"))
    .map((p) => path.relative(siteDir, p).split(path.sep).join("/"));
  const textCache = new Map();
  const readSiteText = (rel) => {
    if (!textCache.has(rel)) {
      let text = null;
      try {
        text = fs.readFileSync(path.join(siteDir, rel), "utf8");
      } catch { text = null; }
      textCache.set(rel, text);
    }
    return textCache.get(rel);
  };
  for (const file of htmlFiles) {
    const rel = path.relative(siteDir, file)
      .split(path.sep).join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "script-loading",
        path: "site/" + rel,
        detail: "script-loading/inventory: 1 occurrence(s)" });
      continue;
    }
    summary.slPages += 1;
    const pageDirRel = path.posix.dirname(rel) === "."
      ? "" : path.posix.dirname(rel);
    const { counts, violations } = auditPage(html,
      { siteDir, pageDirRel, jsFiles, readSiteText });
    summary.slScripts += counts.scripts;
    summary.slScriptSrcLocal += counts.scriptSrcLocal;
    summary.slScriptSrcExternal += counts.scriptSrcExternal;
    summary.slInlineExecutable += counts.inlineExecutable;
    summary.slInlineData += counts.inlineData;
    summary.slModuleScripts += counts.moduleScripts;
    summary.slDeferScripts += counts.deferScripts;
    summary.slAsyncScripts += counts.asyncScripts;
    summary.slNomoduleScripts += counts.nomoduleScripts;
    summary.slHeadScripts += counts.headScripts;
    summary.slRenderBlockingHead += counts.renderBlockingHead;
    summary.slBodyClassicScripts += counts.bodyClassicScripts;
    summary.slHints += counts.hints;
    summary.slPreload += counts.preload;
    summary.slModulepreload += counts.modulepreload;
    summary.slPreconnect += counts.preconnect;
    summary.slDnsPrefetch += counts.dnsPrefetch;
    summary.slCspHashes += counts.cspHashes;
    summary.slInlineHashed += counts.inlineHashed;
    const applied = applyKnownLegacy("site/" + rel, violations);
    summary.slKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "script-loading",
        path: "site/" + rel, detail: formatDetail(finding) });
  }
  if (htmlFiles.length === 0)
    findings.push({ check: "script-loading", path: "site",
      detail: "script-loading/inventory: no HTML pages " +
        "found under site/" });
  findings.sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1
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
      console.log("Usage: node tools/script-loading-audit.js " +
        "[--root DIR] [--json]");
      return 0;
    } else {
      console.error(
        "script-loading-audit: unknown argument: " + argv[i]);
      console.error("Usage: node tools/script-loading-audit.js " +
        "[--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("script-loading-audit: " +
      (result.ok ? "PASS" : "FAIL") +
      " (" + result.findings.length + " finding(s))");
    console.log("  pages: " + s.slPages +
      "; scripts: " + s.slScripts + " (" +
      s.slScriptSrcLocal + " local src, " +
      s.slScriptSrcExternal + " external, " +
      s.slInlineExecutable + " inline executable, " +
      s.slInlineData + " inline data); module " +
      s.slModuleScripts + ", defer " + s.slDeferScripts +
      ", async " + s.slAsyncScripts + ", nomodule " +
      s.slNomoduleScripts + "; head scripts " +
      s.slHeadScripts + " (" + s.slRenderBlockingHead +
      " render-blocking), body classic " +
      s.slBodyClassicScripts + "; hints: " + s.slHints +
      " (" + s.slPreload + " preload, " +
      s.slModulepreload + " modulepreload, " +
      s.slPreconnect + " preconnect, " + s.slDnsPrefetch +
      " dns-prefetch); CSP hashes " + s.slCspHashes +
      ", inline hashed " + s.slInlineHashed +
      "; known-legacy pinned occurrences: " +
      s.slKnownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " +
        f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module)
  process.exit(main(process.argv.slice(2)));

module.exports = {
  auditTree, auditPage, scanPage, classifyRef,
  classifyScriptType, parseCsp, applyKnownLegacy,
  formatDetail, RULES, KNOWN_LEGACY, HINT_RELS,
  UNAPPROVED_HINT_RELS, BASE_PATH, SELF_ORIGIN,
};
