"use strict";
/* ApexVoidX A120: network-surface audit over site/.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the `network-surface`
 * check and runnable standalone, the same integration
 * shape as the A100/A102/A104/A106/A108/A110/A112/A114/
 * A116/A118 audits. Fail-closed: every rule below
 * produces a named finding with a count; findings carry
 * path + rule name + counts only, never a URL, origin,
 * host, or source text (origins live in the pin tables
 * below, which are the inventory). Nothing is fetched;
 * no browser runs.
 *
 * Coverage was checked against the existing gate first.
 * A49 inventories dangerous sinks and CSP, A37 (tests)
 * pins connect-src per page against the native-browsing
 * allowlist, A86 owns external anchor links, A110/A116
 * own script/font loading origins, A112 owns JS syntax
 * and the module graph, and A118 owns storage keys.
 * None of them inventories the network APIs the shipped
 * JS can call or the absolute-URL literals it carries:
 * a fetch/XHR/WebSocket/EventSource/sendBeacon/
 * importScripts/Worker call appearing in a module that
 * never had one, a service-worker registration outside
 * the pinned registrars, a call-site target resolving
 * to a non-allowlisted origin, a new absolute-URL
 * origin literal (link, endpoint, or fixture), growth
 * in a pinned origin's literal count, an allowlist edit
 * in native-browsing.js, or a compiled bundle gaining
 * network access would all ship green. A120 owns
 * exactly that surface, reusing A112's JS lexer and
 * A110's page scanner instead of re-deriving either.
 *
 * Legitimate externals, as discovered in the code: the
 * only runtime external fetching is native browsing
 * (assets/native-browsing.js), owner-enabled, fetching
 * exactly the six POLICY.allowedOrigins API origins
 * through a dynamic target (the source URL) re-checked
 * against the allowlist per redirect hop. Its source
 * and allowlist literals are pinned per origin below,
 * and the allowedOrigins array itself is compared to
 * the pinned allowlist set (allowlist-drift). The two
 * same-origin data fetches (console.js status log,
 * intelligence.js signals) and the service worker's
 * fetch-handler passthrough are pinned by module, API
 * kind, and target class. Service-worker registration
 * is pinned to sw-register.js (home) and
 * native-browsing.js (intelligence page), same-origin
 * targets only. Every other absolute-URL literal in
 * shipped JS (external post links, XML namespaces,
 * font origins in the compiled bundle, synthetic
 * example.test fixtures, legacy invalid.example
 * guards) is inventoried and pinned per module per
 * origin: presence is not approval to fetch it — a
 * call-site target resolving to any non-allowlisted
 * origin is a finding even when that origin's literals
 * are pinned as links.
 *
 * Pin shape (the A92/A118 ceiling/exact split): per
 * module, per API kind / target class / origin /
 * pattern / scheme counts are ceilings in the gate
 * (growth is a finding; a kind or origin with no pin
 * is a finding at any count) and exact totals are
 * pinned in the A120 tests, so shrinkage also fails
 * the suite and forces a deliberate pin update. That
 * is what lets earlier audits' synthetic fixture stubs
 * at pinned paths stay clean while the real tree is
 * pinned exactly. Compiled bundles are count/pin only,
 * never hand-edited; a rebuilt bundle under a new
 * hashed name is treated as hand-written and fails
 * closed until pinned here by reviewed change.
 *
 * Measured on the 3612fb8 tree: 63 JS files (53
 * hand-written, 10 compiled), 14 inline scripts (none
 * with a network surface), 6 modules with an API
 * surface, 13 with URL literals, 16 pinned modules.
 * API sites 15 (fetch-call 4, fetch-member 2,
 * fetch-ref 1, sw-register 3, service-worker-ref 5;
 * XHR/WebSocket/EventSource/sendBeacon/importScripts/
 * Worker/Request/RTC/WebTransport all 0). Targets:
 * same-origin 5, dynamic 2, allowlisted/other/scheme
 * 0. URL literals 95 (allowlisted 13, other 65,
 * pattern 8, scheme 9, same-origin 0); 21 distinct
 * origins (6 allowlisted, 15 other); API-name strings
 * 6; credential URLs 0. Clean under all rules with an
 * empty known-legacy set; zero site/ bytes changed,
 * so no CACHE_VERSION bump (A90) was required.
 *
 * Rules (count = defects of that class in the file):
 *   new-network-surface  network API kind with no pin
 *                        in the module (fetch call/
 *                        member/ref, XHR, WebSocket,
 *                        EventSource, sendBeacon,
 *                        importScripts, Worker,
 *                        Request, RTCPeerConnection,
 *                        WebTransport, service-worker
 *                        register/ref, XHR open).
 *   network-api-growth   API kind sites beyond the
 *                        module's pinned count.
 *   unpinned-url-origin  absolute or protocol-relative
 *                        URL literal whose origin is
 *                        not pinned for the module.
 *   url-literal-growth   pinned-origin literals, URL-
 *                        prefix/protocol-relative
 *                        patterns, or non-network
 *                        scheme literals beyond the
 *                        module's pinned count.
 *   target-other-origin  network call-site target
 *                        resolving to a non-allowlisted
 *                        external origin or a
 *                        non-network scheme.
 *   target-allowlisted-unpinned
 *                        call-site target resolving to
 *                        an allowlisted origin beyond
 *                        the module's pinned count
 *                        (zero everywhere today: the
 *                        allowlisted fetch is dynamic
 *                        and runtime-checked).
 *   dynamic-target-unpinned
 *                        call-site target that does
 *                        not resolve statically,
 *                        beyond the pinned count.
 *   target-class-growth  same-origin call-site targets
 *                        beyond the pinned count.
 *   obfuscated-network-access
 *                        network API named by a string
 *                        literal (computed-name access
 *                        shape) beyond the pinned
 *                        count (feature-detection and
 *                        fetch-event strings are the
 *                        pinned legitimate cases).
 *   credential-url       absolute URL literal carrying
 *                        userinfo credentials.
 *   allowlist-drift      native-browsing POLICY.
 *                        allowedOrigins set differs
 *                        from the pinned allowlist.
 *   inventory            no JS files under site/, or an
 *                        unreadable JS/HTML file.
 *
 * Limits: static only — no browser runs and nothing is
 * fetched, so runtime network behaviour (redirects,
 * CORS, CSP enforcement, what a dynamic target actually
 * resolves to, physical-device behaviour, owner item
 * A8) is unproven; CSP (A37/A49) and the native-
 * browsing runtime allowlist are the runtime
 * backstops. URL-literal inventory covers literals
 * that start with a scheme or // (plus template first
 * segments); a URL embedded mid-string, assembled by
 * string surgery the resolver cannot follow, or built
 * from char codes is invisible as a literal and
 * surfaces, if at all, as a dynamic call-site target
 * pinned by count. Relative literals are classified
 * only in call-site target position (everywhere else
 * they are indistinguishable from data paths). API
 * detection is by identifier/member name over A112's
 * lexer: a renamed alias (const f = fetch is a pinned
 * fetch-ref; calling f is invisible), a same-named
 * local function, or bracket access by concatenated
 * name can evade or over-count (fail-closed where
 * counted). Inline scripts are audited as their page;
 * HTML href/src origins stay A86/A110/A116's surface.
 * Same-model tooling is not independent verification;
 * integration is not intelligence; no rating claim
 * follows.
 *
 * Usage:
 *   node tools/network-surface-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditTree } =
 *   require("./tools/network-surface-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");
const jsSyntax = require("./js-syntax-audit.js");
const scriptLoading = require("./script-loading-audit.js");

const RULES = [
  "new-network-surface", "network-api-growth",
  "unpinned-url-origin", "url-literal-growth",
  "target-other-origin", "target-allowlisted-unpinned",
  "dynamic-target-unpinned", "target-class-growth",
  "obfuscated-network-access", "credential-url",
  "allowlist-drift",
];

const SELF_ORIGIN = "https://tjforstner-web.github.io";
/* Native-browsing runtime allowlist (POLICY.
 * allowedOrigins in assets/native-browsing.js), pinned
 * here so an edit there is a gate finding, never a
 * silent widening. A37 pins the intelligence page CSP
 * connect-src to the same set. */
const ALLOWLISTED_ORIGINS = new Set([
  "https://hn.algolia.com",
  "https://api.openalex.org",
  "https://api.crossref.org",
  "https://earthquake.usgs.gov",
  "https://en.wikipedia.org",
  "https://api.dexscreener.com",
]);

/* Compiled hashed bundles (the A112/A118 ten):
 * count/pin only, never hand-edited. */
const COMPILED_BUNDLES = new Set([
  "assets/annexation-B9FQE13O.js",
  "assets/arrow-up-right-Ban7RtBT.js",
  "assets/disclosure-B7ZibRwB.js",
  "assets/faq-BAmowZNu.js",
  "assets/gallery-BByJKBHI.js",
  "assets/index-sRGY22oi.js",
  "assets/log-CVLDAvR9.js",
  "assets/projects-BQXQuhLU.js",
  "assets/routes-hR26UboD.js",
  "assets/story-CEDHvCQ7.js",
]);

const API_KINDS = [
  "fetch-call", "fetch-member", "fetch-ref", "xhr",
  "xhr-open", "websocket", "eventsource", "send-beacon",
  "import-scripts", "worker", "request",
  "rtc-peer-connection", "web-transport",
  "sw-register", "service-worker-ref",
];
const TARGET_CLASSES = [
  "same-origin", "allowlisted", "other", "scheme",
  "dynamic",
];

/* Per-module pins, measured on the 3612fb8 tree.
 * api: kind -> site ceiling. targets: target class ->
 * call-site ceiling. origins: origin -> literal
 * ceiling. patterns/schemes: class -> literal ceiling.
 * apiStrings: API-name string-literal ceiling.
 * Shrinkage is not a gate failure; exact totals are
 * pinned in the A120 tests. */
const PINNED_MODULES = {
  "assets/annexation-B9FQE13O.js": {
    origins: { "https://x.com": 3 },
  },
  "assets/competitive-engine.js": {
    origins: {
      "https://primary.example.test": 2,
      "https://report.example.test": 2,
    },
  },
  "assets/console.js": {
    api: { "fetch-call": 1 },
    targets: { "same-origin": 1 },
    origins: { "https://x.com": 1 },
  },
  "assets/disclosure-B7ZibRwB.js": {
    origins: { "https://solscan.io": 1 },
  },
  "assets/domain-adapters.js": {
    origins: { "https://example.test": 1 },
  },
  "assets/evidence-foundation.js": {
    patterns: { "url-prefix": 1 },
  },
  "assets/index-sRGY22oi.js": {
    api: { "fetch-member": 2, "fetch-ref": 1 },
    origins: {
      "https://react.dev": 2, "http://www.w3.org": 19,
      "http://localhost": 1,
      "https://json-schema.org": 1,
      "http://json-schema.org": 2,
      "https://preview.invalid": 2,
      "https://fonts.googleapis.com": 2,
      "https://fonts.gstatic.com": 1,
    },
    patterns: { "protocol-relative-pattern": 4,
      "url-prefix": 2 },
    schemes: { javascript: 2, mailto: 1, tel: 1 },
  },
  "assets/intelligence.js": {
    api: { "fetch-call": 1 },
    targets: { "same-origin": 1 },
  },
  "assets/log-CVLDAvR9.js": {
    origins: { "https://x.com": 14 },
  },
  "assets/native-browsing.js": {
    api: { "service-worker-ref": 4, "fetch-call": 1,
      "sw-register": 2 },
    targets: { dynamic: 1, "same-origin": 2 },
    origins: {
      "https://hn.algolia.com": 2,
      "https://api.openalex.org": 2,
      "https://api.crossref.org": 2,
      "https://earthquake.usgs.gov": 2,
      "https://en.wikipedia.org": 3,
      "https://api.dexscreener.com": 2,
      "https://invalid.example": 3,
    },
    patterns: { "protocol-relative-pattern": 1 },
    schemes: { apexvoidx: 5 },
    apiStrings: 4,
  },
  "assets/projects-BQXQuhLU.js": {
    origins: {
      "https://solscan.io": 1, "https://pump.fun": 1,
      "https://x.com": 1,
    },
  },
  "assets/routes-hR26UboD.js": {
    origins: { "https://x.com": 2 },
  },
  "assets/sw-register.js": {
    api: { "service-worker-ref": 1, "sw-register": 1 },
    targets: { "same-origin": 1 },
    apiStrings: 1,
  },
  "research/js/charts.js": {
    origins: { "http://www.w3.org": 1 },
  },
  "research/js/lib.js": {
    origins: { "http://www.w3.org": 2 },
  },
  "sw.js": {
    api: { "fetch-call": 1 },
    targets: { dynamic: 1 },
    apiStrings: 1,
  },
};

const KNOWN_LEGACY = {};

function applyKnownLegacy(sitePath, violations) {
  const pins = KNOWN_LEGACY[sitePath] || {};
  const observed = new Map(
    violations.map((v) => [v.rule, v.count]));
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
  return "network-surface/" + finding.rule + ": " +
    finding.count + " occurrence(s)" +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, " +
        "never re-pin to pass)"
      : "");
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
function makeChecker() {
  const defects = new Map();
  return {
    bump(rule, count = 1) {
      if (count > 0)
        defects.set(rule, (defects.get(rule) || 0) + count);
    },
    violations() {
      return RULES.filter((r) => defects.has(r))
        .map((rule) => ({ rule, count: defects.get(rule) }));
    },
  };
}

/* ---------- URL classification ----------
 * classifyUrl(value) -> { cls, origin?, scheme?,
 * credential? } where cls is same-origin / allowlisted
 * / other / scheme / pattern / relative. Values stay
 * inside the audit; findings never echo them. */
const ABSOLUTE_RE = /^([a-z][a-z0-9+.-]*):\/\//i;
const SCHEME_RE = /^([a-z][a-z0-9+.-]*):/i;
const KNOWN_SCHEMES = new Set([
  "data", "blob", "javascript", "mailto", "tel",
]);
function classifyOrigin(origin) {
  if (origin === SELF_ORIGIN) return "same-origin";
  if (ALLOWLISTED_ORIGINS.has(origin)) return "allowlisted";
  return "other";
}
function classifyUrl(rawValue) {
  const value = String(rawValue).trim();
  const abs = value.match(ABSOLUTE_RE);
  if (abs) {
    let url;
    try { url = new URL(value); }
    catch { return { cls: "pattern", pattern: "url-prefix" }; }
    if (!url.hostname)
      return { cls: "pattern", pattern: "url-prefix" };
    const scheme = abs[1].toLowerCase();
    const credential = Boolean(url.username || url.password);
    if (!["http", "https", "ws", "wss"].includes(scheme))
      return { cls: "scheme", scheme, credential };
    return { cls: classifyOrigin(url.origin),
      origin: url.origin, scheme, credential };
  }
  if (value.startsWith("//")) {
    const host = value.slice(2).match(
      /^([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::([0-9]+))?(?:[/?#]|$)/i);
    if (host && (host[1].includes(".") ||
        host[1].toLowerCase() === "localhost")) {
      const origin = "https://" + host[1].toLowerCase() +
        (host[2] ? ":" + host[2] : "");
      return { cls: classifyOrigin(origin), origin,
        scheme: "protocol-relative", credential: false };
    }
    return { cls: "pattern",
      pattern: "protocol-relative-pattern" };
  }
  const schemeMatch = value.match(SCHEME_RE);
  if (schemeMatch && KNOWN_SCHEMES.has(
      schemeMatch[1].toLowerCase()))
    return { cls: "scheme",
      scheme: schemeMatch[1].toLowerCase() };
  if (schemeMatch && !/^[a-z]$/i.test(schemeMatch[1]))
    return { cls: "scheme", scheme: "other-scheme" };
  return { cls: "relative" };
}
/* Is this literal an inventoried URL literal (starts
 * with scheme://, //, or a known non-network scheme)? */
function isUrlLiteral(value) {
  if (ABSOLUTE_RE.test(value) || value.startsWith("//"))
    return true;
  const m = value.match(SCHEME_RE);
  return Boolean(m && KNOWN_SCHEMES.has(m[1].toLowerCase()));
}
/* Classify a template first segment (text before the
 * first substitution): the host must be complete —
 * terminated by /, ?, or # — or the segment is a
 * pattern whose host a substitution could extend. */
function classifyTemplatePrefix(segment) {
  const value = segment.trim();
  if (!isUrlLiteral(value)) return null;
  if (ABSOLUTE_RE.test(value) || value.startsWith("//")) {
    const authority = value.replace(ABSOLUTE_RE, "")
      .replace(/^\/\//, "");
    if (!/[/?#]/.test(authority))
      return { cls: "pattern", pattern: "url-prefix" };
  }
  return classifyUrl(value);
}

/* ---------- target resolution ----------
 * Same-file constant propagation over lexer tokens,
 * deliberately small: literals, template prefixes,
 * new URL(arg, ...), identifier bindings, + concat,
 * ternary and ||/?? unions. Anything else is dynamic.
 * A resolved target is a TARGET_CLASSES member. */
function collectBindings(tokens) {
  const bindings = new Map();
  const declaratorIdx = new Set();
  const add = (name, expr) => {
    if (!bindings.has(name)) bindings.set(name, []);
    bindings.get(name).push(expr);
  };
  const exprSpan = (start) => {
    let depth = 0;
    let i = start;
    while (i < tokens.length) {
      const t = tokens[i];
      if (t.t === "punct") {
        if (["(", "[", "{", "${"].includes(t.v)) depth += 1;
        else if ([")", "]", "}"].includes(t.v)) {
          if (depth === 0) break;
          depth -= 1;
        } else if (depth === 0 &&
            (t.v === "," || t.v === ";")) break;
      }
      i += 1;
    }
    return { expr: tokens.slice(start, i), end: i };
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.t === "id" && ["var", "let", "const"].includes(t.v) &&
        !(tokens[i - 1] && tokens[i - 1].t === "punct" &&
          tokens[i - 1].v === ".")) {
      let j = i + 1;
      while (j < tokens.length) {
        const nameTok = tokens[j];
        if (!nameTok || nameTok.t !== "id") break;
        declaratorIdx.add(j);
        j += 1;
        if (tokens[j] && tokens[j].t === "punct" &&
            tokens[j].v === "=") {
          const { expr, end } = exprSpan(j + 1);
          add(nameTok.v, expr);
          j = end;
        }
        if (tokens[j] && tokens[j].t === "punct" &&
            tokens[j].v === ",") { j += 1; continue; }
        break;
      }
      continue;
    }
    if (t.t === "id" && !declaratorIdx.has(i) &&
        tokens[i + 1] && tokens[i + 1].t === "punct" &&
        tokens[i + 1].v === "=") {
      const prev = tokens[i - 1];
      const prevOk = !prev || (prev.t === "punct" &&
        [";", "{", "}", ",", "(", "=>"].includes(prev.v)) ||
        (prev.t === "id" &&
          ["return", "else", "do"].includes(prev.v));
      if (prevOk) add(t.v, exprSpan(i + 2).expr);
    }
  }
  return bindings;
}
function splitTopLevel(tokens, separators) {
  const parts = [];
  let depth = 0;
  let start = 0;
  let found = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.t !== "punct") continue;
    if (["(", "[", "{", "${"].includes(t.v)) depth += 1;
    else if ([")", "]", "}"].includes(t.v)) depth -= 1;
    else if (depth === 0 && separators.includes(t.v)) {
      parts.push(tokens.slice(start, i));
      start = i + 1;
      found = true;
    }
  }
  if (!found) return null;
  parts.push(tokens.slice(start));
  return parts;
}
function classOfValue(value) {
  const c = classifyUrl(value);
  if (c.cls === "relative") return "same-origin";
  if (c.cls === "pattern") return "dynamic";
  return c.cls;
}
function makeTargetResolver(src, bindings) {
  /* Returns a Set of possible target classes. */
  function resolveName(name, visiting) {
    if (visiting.has(name) || !bindings.has(name))
      return new Set(["dynamic"]);
    visiting.add(name);
    const out = new Set();
    for (const expr of bindings.get(name))
      for (const cls of resolveExpr(expr, visiting))
        out.add(cls);
    visiting.delete(name);
    return out.size ? out : new Set(["dynamic"]);
  }
  function resolveExpr(tokens, visiting = new Set()) {
    if (!tokens || tokens.length === 0)
      return new Set(["dynamic"]);
    if (tokens[0].t === "punct" && tokens[0].v === "(" &&
        tokens[tokens.length - 1].t === "punct" &&
        tokens[tokens.length - 1].v === ")") {
      let depth = 0;
      let wraps = true;
      for (let i = 0; i < tokens.length - 1; i++) {
        const t = tokens[i];
        if (t.t !== "punct") continue;
        if (["(", "[", "{", "${"].includes(t.v)) depth += 1;
        else if ([")", "]", "}"].includes(t.v)) depth -= 1;
        if (depth === 0) { wraps = false; break; }
      }
      if (wraps) return resolveExpr(tokens.slice(1, -1), visiting);
    }
    /* new URL(arg, base?) */
    if (tokens.length > 3 && tokens[0].t === "id" &&
        tokens[0].v === "new" && tokens[1].t === "id" &&
        tokens[1].v === "URL" && tokens[2].t === "punct" &&
        tokens[2].v === "(") {
      const args = splitTopLevel(tokens.slice(3, -1), [","]) ||
        [tokens.slice(3, -1)];
      return resolveExpr(args[0], visiting);
    }
    let depth = 0;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.t !== "punct") continue;
      if (["(", "[", "{", "${"].includes(t.v)) depth += 1;
      else if ([")", "]", "}"].includes(t.v)) depth -= 1;
      else if (depth === 0 && t.v === "?") {
        let d2 = 0;
        for (let j = i + 1; j < tokens.length; j++) {
          const u = tokens[j];
          if (u.t !== "punct") continue;
          if (["(", "[", "{", "${"].includes(u.v)) d2 += 1;
          else if ([")", "]", "}"].includes(u.v)) d2 -= 1;
          else if (d2 === 0 && u.v === ":") {
            const out = resolveExpr(tokens.slice(i + 1, j), visiting);
            for (const cls of resolveExpr(tokens.slice(j + 1), visiting))
              out.add(cls);
            return out;
          }
        }
        break;
      }
    }
    const orParts = splitTopLevel(tokens, ["||", "??"]);
    if (orParts) {
      const out = new Set();
      for (const p of orParts)
        for (const cls of resolveExpr(p, visiting)) out.add(cls);
      return out;
    }
    const plusParts = splitTopLevel(tokens, ["+"]);
    if (plusParts) {
      /* Classify by the literal prefix when the first
       * part is an exact string; a relative prefix is
       * same-origin, an absolute prefix keeps its
       * origin class, anything else is dynamic. */
      const first = plusParts[0];
      if (first.length === 1 &&
          (first[0].t === "str" || first[0].t === "tpl")) {
        const prefix = first[0].v;
        if (ABSOLUTE_RE.test(prefix) ||
            prefix.startsWith("//")) {
          const c = classifyTemplatePrefix(prefix);
          return new Set([c && c.cls !== "pattern"
            ? c.cls : "dynamic"]);
        }
        if (prefix.length > 0 && !SCHEME_RE.test(prefix))
          return new Set(["same-origin"]);
        return new Set(["dynamic"]);
      }
      return new Set(["dynamic"]);
    }
    if (tokens.length === 1) {
      const t = tokens[0];
      if (t.t === "str" || t.t === "tpl")
        return new Set([classOfValue(t.v)]);
      if (t.t === "id") return resolveName(t.v, visiting);
      return new Set(["dynamic"]);
    }
    if (tokens[0].t === "punct" && tokens[0].v === "`") {
      const first = tokens[1] && tokens[1].t === "tplpart"
        ? src.slice(tokens[1].start, tokens[1].end) : "";
      if (ABSOLUTE_RE.test(first) || first.startsWith("//")) {
        const c = classifyTemplatePrefix(first);
        return new Set([c && c.cls !== "pattern"
          ? c.cls : "dynamic"]);
      }
      if (first.length > 0 && !SCHEME_RE.test(first))
        return new Set(["same-origin"]);
      return new Set(["dynamic"]);
    }
    return new Set(["dynamic"]);
  }
  return { resolveExpr };
}

const API_STRING_NAMES = new Set([
  "fetch", "XMLHttpRequest", "WebSocket", "EventSource",
  "sendBeacon", "importScripts", "serviceWorker",
  "Worker", "SharedWorker", "RTCPeerConnection",
  "WebTransport",
]);
const CONSTRUCTOR_KINDS = {
  XMLHttpRequest: "xhr",
  WebSocket: "websocket",
  EventSource: "eventsource",
  Worker: "worker",
  SharedWorker: "worker",
  Request: "request",
  RTCPeerConnection: "rtc-peer-connection",
  WebTransport: "web-transport",
};
const HTTP_METHODS = new Set([
  "GET", "POST", "PUT", "DELETE", "PATCH", "HEAD",
  "OPTIONS",
]);
const GLOBAL_RECEIVERS = new Set([
  "window", "self", "globalThis",
]);

/* Audit one JS source unit. Returns the measured
 * inventory; rule verdicts are derived in auditTree
 * against the module pins. */
function auditUnit(src) {
  const tokens = jsSyntax.lexJs(src);
  const bindings = collectBindings(tokens);
  const resolver = makeTargetResolver(src, bindings);
  const inv = {
    api: {}, /* kind -> count */
    targets: {}, /* class -> count */
    origins: new Map(), /* origin -> {count, cls} */
    patterns: {}, /* pattern -> count */
    schemes: {}, /* scheme -> count */
    literalClasses: { "same-origin": 0, allowlisted: 0,
      other: 0 },
    apiStrings: 0,
    credentialUrls: 0,
    allowlistArray: null, /* string[] when present */
  };
  const bump = (obj, key) => {
    obj[key] = (obj[key] || 0) + 1;
  };
  const recordLiteral = (classified) => {
    if (!classified) return;
    if (classified.credential) inv.credentialUrls += 1;
    if (classified.cls === "pattern") {
      bump(inv.patterns, classified.pattern);
    } else if (classified.cls === "scheme") {
      bump(inv.schemes, classified.scheme);
    } else if (classified.origin) {
      const entry = inv.origins.get(classified.origin) ||
        { count: 0, cls: classified.cls };
      entry.count += 1;
      inv.origins.set(classified.origin, entry);
      inv.literalClasses[classified.cls] += 1;
    }
  };
  const recordTarget = (exprTokens) => {
    const classes = resolver.resolveExpr(exprTokens);
    /* A union of classes counts once per class, so a
     * branch that can reach another origin is never
     * hidden behind a same-origin branch. */
    for (const cls of classes) bump(inv.targets, cls);
  };
  const isPunct = (idx, v) => tokens[idx] &&
    tokens[idx].t === "punct" && tokens[idx].v === v;
  const isId = (idx, v) => tokens[idx] &&
    tokens[idx].t === "id" &&
    (v === undefined || tokens[idx].v === v);
  const argList = (openIdx) => {
    let depth = 0;
    const args = [];
    let start = openIdx + 1;
    for (let i = openIdx; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.t !== "punct") continue;
      if (["(", "[", "{", "${"].includes(t.v)) depth += 1;
      else if ([")", "]", "}"].includes(t.v)) {
        depth -= 1;
        if (depth === 0) {
          if (start < i) args.push(tokens.slice(start, i));
          return args;
        }
      } else if (depth === 1 && t.v === ",") {
        args.push(tokens.slice(start, i));
        start = i + 1;
      }
    }
    return args;
  };

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];

    /* URL literals and API-name strings. */
    if ((t.t === "str" || t.t === "tpl") &&
        typeof t.v === "string") {
      if (API_STRING_NAMES.has(t.v)) inv.apiStrings += 1;
      if (isUrlLiteral(t.v)) recordLiteral(classifyUrl(t.v));
      continue;
    }
    /* Template literal with substitutions: classify
     * the first segment only. */
    if (t.t === "punct" && t.v === "`" &&
        tokens[i + 1] && tokens[i + 1].t === "tplpart") {
      const segment = src.slice(
        tokens[i + 1].start, tokens[i + 1].end);
      recordLiteral(classifyTemplatePrefix(segment));
      continue;
    }
    if (t.t !== "id") continue;
    const prevDot = isPunct(i - 1, ".") || isPunct(i - 1, "?.");
    const prevReceiver = prevDot && isId(i - 2)
      ? tokens[i - 2].v : null;
    const nextCall = isPunct(i + 1, "(");
    if (t.v === "allowedOrigins" && isPunct(i + 1, ":") &&
        isPunct(i + 2, "[")) {
      const values = [];
      for (let j = i + 3; j < tokens.length &&
          !isPunct(j, "]"); j++) {
        if ((tokens[j].t === "str" || tokens[j].t === "tpl") &&
            typeof tokens[j].v === "string")
          values.push(tokens[j].v);
      }
      inv.allowlistArray = values;
      continue;
    }

    /* Object keys, labels, and declarations are not
     * API uses. */
    if (isPunct(i + 1, ":") && !prevDot) continue;
    if (isId(i - 1, "function")) continue;

    if (t.v === "fetch") {
      if (prevDot && !GLOBAL_RECEIVERS.has(prevReceiver)) {
        bump(inv.api, "fetch-member");
      } else if (nextCall) {
        bump(inv.api, "fetch-call");
        const args = argList(i + 1);
        if (args.length) recordTarget(args[0]);
      } else {
        bump(inv.api, "fetch-ref");
      }
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(
        CONSTRUCTOR_KINDS, t.v)) {
      bump(inv.api, CONSTRUCTOR_KINDS[t.v]);
      if (nextCall) {
        const args = argList(i + 1);
        if (args.length) recordTarget(args[0]);
      }
      continue;
    }
    if (t.v === "sendBeacon") {
      bump(inv.api, "send-beacon");
      if (nextCall) {
        const args = argList(i + 1);
        if (args.length) recordTarget(args[0]);
      }
      continue;
    }
    if (t.v === "importScripts") {
      bump(inv.api, "import-scripts");
      if (nextCall)
        for (const arg of argList(i + 1)) recordTarget(arg);
      continue;
    }
    if (t.v === "serviceWorker") {
      bump(inv.api, "service-worker-ref");
      if ((isPunct(i + 1, ".") || isPunct(i + 1, "?.")) &&
          isId(i + 2, "register") && isPunct(i + 3, "(")) {
        bump(inv.api, "sw-register");
        const args = argList(i + 3);
        if (args.length) recordTarget(args[0]);
      }
      continue;
    }
    /* XHR open: receiver.open("GET", url, ...) — the
     * HTTP-method literal distinguishes it from
     * caches.open / window.open / UI open calls. */
    if (t.v === "open" && prevDot && nextCall) {
      const args = argList(i + 1);
      if (args.length >= 2 && args[0].length === 1 &&
          (args[0][0].t === "str" || args[0][0].t === "tpl") &&
          HTTP_METHODS.has(
            String(args[0][0].v).toUpperCase())) {
        bump(inv.api, "xhr-open");
        recordTarget(args[1]);
      }
      continue;
    }
  }
  return inv;
}

function auditTree(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    netJsFiles: 0, netHandWrittenFiles: 0,
    netCompiledFiles: 0, netInlineScripts: 0,
    netModulesWithApi: 0, netModulesWithUrlLiterals: 0,
    netApiSites: 0, netFetchCall: 0, netFetchMember: 0,
    netFetchRef: 0, netXhr: 0, netXhrOpen: 0,
    netWebSocket: 0, netEventSource: 0,
    netSendBeacon: 0, netImportScripts: 0, netWorker: 0,
    netRequest: 0, netRtc: 0, netWebTransport: 0,
    netSwRegister: 0, netServiceWorkerRef: 0,
    netTargetSameOrigin: 0, netTargetAllowlisted: 0,
    netTargetOther: 0, netTargetScheme: 0,
    netTargetDynamic: 0,
    netUrlLiterals: 0, netLiteralSameOrigin: 0,
    netLiteralAllowlisted: 0, netLiteralOther: 0,
    netDistinctOrigins: 0, netDistinctAllowlistedOrigins: 0,
    netDistinctOtherOrigins: 0,
    netPatternLiterals: 0, netSchemeLiterals: 0,
    netApiStrings: 0, netCredentialUrls: 0,
    netAllowlistOrigins: 0, netKnownLegacy: 0,
  };
  const inventory = (p) => findings.push({
    check: "network-surface", path: p,
    detail: "network-surface/inventory: 1 occurrence(s)" });

  const allFiles = walkFiles(siteDir);
  const relOf = (file) => path.relative(siteDir, file)
    .split(path.sep).join("/");
  const siteFiles = new Set(allFiles.map(relOf));
  const jsRels = [...siteFiles]
    .filter((rel) => [".js", ".mjs", ".cjs"]
      .includes(path.posix.extname(rel).toLowerCase()))
    .sort();
  const htmlRels = [...siteFiles]
    .filter((rel) => rel.toLowerCase().endsWith(".html"))
    .sort();

  const distinctOrigins = new Map();
  const API_SUMMARY = {
    "fetch-call": "netFetchCall",
    "fetch-member": "netFetchMember",
    "fetch-ref": "netFetchRef", xhr: "netXhr",
    "xhr-open": "netXhrOpen", websocket: "netWebSocket",
    eventsource: "netEventSource",
    "send-beacon": "netSendBeacon",
    "import-scripts": "netImportScripts",
    worker: "netWorker", request: "netRequest",
    "rtc-peer-connection": "netRtc",
    "web-transport": "netWebTransport",
    "sw-register": "netSwRegister",
    "service-worker-ref": "netServiceWorkerRef",
  };
  const TARGET_SUMMARY = {
    "same-origin": "netTargetSameOrigin",
    allowlisted: "netTargetAllowlisted",
    other: "netTargetOther", scheme: "netTargetScheme",
    dynamic: "netTargetDynamic",
  };

  const judgeUnit = (rel, src) => {
    const inv = auditUnit(src);
    const checker = makeChecker();
    const pin = PINNED_MODULES[rel] || {};
    const pinApi = pin.api || {};
    const pinTargets = pin.targets || {};
    const pinOrigins = pin.origins || {};
    const pinPatterns = pin.patterns || {};
    const pinSchemes = pin.schemes || {};

    let apiSites = 0;
    for (const [kind, count] of Object.entries(inv.api)) {
      apiSites += count;
      summary[API_SUMMARY[kind]] += count;
      const pinned = pinApi[kind] || 0;
      if (count > pinned) {
        if (pinned === 0)
          checker.bump("new-network-surface", count);
        else
          checker.bump("network-api-growth", count - pinned);
      }
    }
    summary.netApiSites += apiSites;
    if (apiSites > 0) summary.netModulesWithApi += 1;

    for (const [cls, count] of Object.entries(inv.targets)) {
      summary[TARGET_SUMMARY[cls]] += count;
      const pinned = pinTargets[cls] || 0;
      if (cls === "other" || cls === "scheme")
        checker.bump("target-other-origin", count);
      else if (count > pinned) {
        if (cls === "allowlisted")
          checker.bump("target-allowlisted-unpinned",
            count - pinned);
        else if (cls === "dynamic")
          checker.bump("dynamic-target-unpinned",
            count - pinned);
        else
          checker.bump("target-class-growth", count - pinned);
      }
    }

    let literalCount = 0;
    for (const [origin, entry] of inv.origins) {
      literalCount += entry.count;
      distinctOrigins.set(origin, entry.cls);
      const pinned = pinOrigins[origin];
      if (pinned === undefined)
        checker.bump("unpinned-url-origin", entry.count);
      else if (entry.count > pinned)
        checker.bump("url-literal-growth",
          entry.count - pinned);
    }
    summary.netLiteralSameOrigin +=
      inv.literalClasses["same-origin"];
    summary.netLiteralAllowlisted +=
      inv.literalClasses.allowlisted;
    summary.netLiteralOther += inv.literalClasses.other;
    for (const [pattern, count] of
        Object.entries(inv.patterns)) {
      literalCount += count;
      summary.netPatternLiterals += count;
      const excess = count - (pinPatterns[pattern] || 0);
      if (excess > 0)
        checker.bump("url-literal-growth", excess);
    }
    for (const [scheme, count] of
        Object.entries(inv.schemes)) {
      literalCount += count;
      summary.netSchemeLiterals += count;
      const excess = count - (pinSchemes[scheme] || 0);
      if (excess > 0)
        checker.bump("url-literal-growth", excess);
    }
    summary.netUrlLiterals += literalCount;
    if (literalCount > 0)
      summary.netModulesWithUrlLiterals += 1;

    summary.netApiStrings += inv.apiStrings;
    const apiStringExcess =
      inv.apiStrings - (pin.apiStrings || 0);
    if (apiStringExcess > 0)
      checker.bump("obfuscated-network-access",
        apiStringExcess);
    summary.netCredentialUrls += inv.credentialUrls;
    checker.bump("credential-url", inv.credentialUrls);

    if (rel === "assets/native-browsing.js" &&
        inv.allowlistArray !== null) {
      summary.netAllowlistOrigins =
        inv.allowlistArray.length;
      const observed = new Set(inv.allowlistArray);
      let drift =
        inv.allowlistArray.length - observed.size;
      for (const origin of observed)
        if (!ALLOWLISTED_ORIGINS.has(origin)) drift += 1;
      for (const origin of ALLOWLISTED_ORIGINS)
        if (!observed.has(origin)) drift += 1;
      checker.bump("allowlist-drift", drift);
    }

    const applied = applyKnownLegacy(
      "site/" + rel, checker.violations());
    summary.netKnownLegacy += applied.knownLegacy;
    for (const f of applied.findings)
      findings.push({ check: "network-surface",
        path: "site/" + rel, detail: formatDetail(f) });
    return inv;
  };

  for (const rel of jsRels) {
    let src;
    try {
      src = fs.readFileSync(path.join(siteDir, rel), "utf8");
    } catch { inventory("site/" + rel); continue; }
    summary.netJsFiles += 1;
    if (COMPILED_BUNDLES.has(rel))
      summary.netCompiledFiles += 1;
    else summary.netHandWrittenFiles += 1;
    judgeUnit(rel, src);
  }
  /* Inline scripts: audited as their page, no pin. */
  for (const pageRel of htmlRels) {
    let html;
    try {
      html = fs.readFileSync(
        path.join(siteDir, pageRel), "utf8");
    } catch { inventory("site/" + pageRel); continue; }
    const { scripts } = scriptLoading.scanPage(html);
    for (const script of scripts) {
      const kind = scriptLoading.classifyScriptType(
        script.attrs);
      const srcAttr = script.attrs.get("src");
      if (srcAttr !== undefined && srcAttr.trim() !== "")
        continue;
      if (kind !== "classic" && kind !== "module")
        continue;
      summary.netInlineScripts += 1;
      judgeUnit(pageRel, script.body);
    }
  }
  if (jsRels.length === 0) inventory("site");

  summary.netDistinctOrigins = distinctOrigins.size;
  for (const cls of distinctOrigins.values()) {
    if (cls === "allowlisted")
      summary.netDistinctAllowlistedOrigins += 1;
    else if (cls === "other")
      summary.netDistinctOtherOrigins += 1;
  }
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
    else if (argv[i] === "--root" && argv[i + 1])
      root = argv[++i];
    else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log(
        "Usage: node tools/network-surface-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error(
        "network-surface-audit: unknown argument: " + argv[i]);
      console.error(
        "Usage: node tools/network-surface-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("network-surface-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  js files: " + s.netJsFiles +
      " (" + s.netHandWrittenFiles + " hand-written, " +
      s.netCompiledFiles + " compiled), inline scripts " +
      s.netInlineScripts + "; modules with api " +
      s.netModulesWithApi + ", with url literals " +
      s.netModulesWithUrlLiterals);
    console.log("  api sites " + s.netApiSites +
      " (fetch call/member/ref " + s.netFetchCall + "/" +
      s.netFetchMember + "/" + s.netFetchRef +
      ", xhr " + s.netXhr + ", xhr-open " + s.netXhrOpen +
      ", websocket " + s.netWebSocket +
      ", eventsource " + s.netEventSource +
      ", send-beacon " + s.netSendBeacon +
      ", import-scripts " + s.netImportScripts +
      ", worker " + s.netWorker +
      ", request " + s.netRequest +
      ", rtc " + s.netRtc +
      ", web-transport " + s.netWebTransport +
      ", sw-register " + s.netSwRegister +
      ", service-worker-ref " + s.netServiceWorkerRef + ")");
    console.log("  targets: same-origin " +
      s.netTargetSameOrigin + ", allowlisted " +
      s.netTargetAllowlisted + ", other " +
      s.netTargetOther + ", scheme " + s.netTargetScheme +
      ", dynamic " + s.netTargetDynamic);
    console.log("  url literals " + s.netUrlLiterals +
      " (same-origin " + s.netLiteralSameOrigin +
      ", allowlisted " + s.netLiteralAllowlisted +
      ", other " + s.netLiteralOther +
      ", pattern " + s.netPatternLiterals +
      ", scheme " + s.netSchemeLiterals +
      "); distinct origins " + s.netDistinctOrigins +
      " (allowlisted " + s.netDistinctAllowlistedOrigins +
      ", other " + s.netDistinctOtherOrigins + ")" +
      "; allowlist origins " + s.netAllowlistOrigins);
    console.log("  api-name strings " + s.netApiStrings +
      "; credential urls " + s.netCredentialUrls +
      "; known-legacy pinned occurrences: " +
      s.netKnownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " +
        f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module)
  process.exit(main(process.argv.slice(2)));

module.exports = {
  auditTree, auditUnit, applyKnownLegacy, formatDetail,
  classifyUrl, classifyTemplatePrefix, isUrlLiteral,
  RULES, KNOWN_LEGACY, COMPILED_BUNDLES,
  SELF_ORIGIN, ALLOWLISTED_ORIGINS, API_KINDS,
  TARGET_CLASSES, PINNED_MODULES,
};
