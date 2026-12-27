/* A49 security audit — site/assets JS XSS sinks, secret leakage,
   CSP, external origins (static + behavioural pins, node --test).

   Audit at 6f60d1d (752/752). Prior milestones already pinned CSP
   consistency (A37), HTML links (A38), Netlify header CSP (A40),
   JS-constructed URLs (A41) and the head-link guard (A42); this
   file pins the remaining security invariants and the A49 fixes,
   without duplicating their exact-policy tables.

   Findings fixed (source only; compiled bundles never hand-edited,
   frozen grader untouched, rating stays 3.8/5):
   1. intelligence.js isHttpUrl accepted credentialed https URLs
      (https://trusted@evil/ disguise; secret persisted to local
      storage and signal exports) and whitespace/backslash forms.
      Now https + hostname + no userinfo/whitespace/backslash,
      matching core-schema parseEvidenceUrl.
   2. native-browsing fetch relied on the default credentials mode;
      now credentials:"omit" explicitly, so allowlisted public APIs
      never receive cookies.
   3. prediction-ledger-ui import was the one uncapped file read;
      now the same 5 MB cap as history/signals/vault imports,
      checked before file.text(), and the input resets afterwards.
   4. site/js/counter.js (adjacent hand-written JS) held the last
      innerHTML assignment in hand-written site JS; rendering is
      now createElement/textContent only. Values were internal
      constants/numbers — sink elimination, not a live XSS.
   5. competitive-engine canonicalUrl sensitive-param list missed
      jwt/otp/csrf/pwd/bearer/cookie/passphrase/private-key, and
      evidence-foundation canonicalizeUrl stripped no sensitive
      params at all; both now strip them (canonical URLs are
      persisted in records/graphs/exports).

   Clean as audited (pinned below): no eval/Function/document.write/
   insertAdjacentHTML/outerHTML/srcdoc/dangerouslySetInnerHTML in
   hand-written JS; compiled-bundle innerHTML/dangerously counts are
   React internals in the index bundle only; every target=_blank
   carries rel noopener; no inline event handlers, javascript:/data:
   hrefs, iframes, forms or <base> in site HTML; no secret-shaped
   strings or secret filenames under site/; all 21 pages carry one
   CSP meta with no unsafe-*, wildcard, data:, blob: or http: sources;
   the only external subresources are Google Fonts (SSR pages) and
   self canonical links; no window message listener in source JS
   (BroadcastChannel + service-worker tick are same-origin and
   gated on owner-enabled state).

   Limits: static/regex inventory (a sink built by string
   concatenation at runtime would evade it; CSP script-src 'self'
   with hash-pinned inline scripts is the runtime backstop);
   research/js h() setAttribute is generic by design and its
   callers pass literals/seed data — inventoried here only for
   banned sinks, not attribute names; compiled bundle behaviour is
   pinned by counts, not re-audited line by line; no live deploy,
   browser, or Netlify header observation (deploy out of scope);
   same-model audit, not independent verification. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const site = path.join(root, "site");
const assets = path.join(site, "assets");

function walk(dir, ext) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, ext));
    else if (e.name.endsWith(ext)) out.push(p);
  }
  return out.sort();
}
const rel = (p) => path.relative(site, p).split(path.sep).join("/");
const isCompiled = (f) => {
  const m = f.match(/-([A-Za-z0-9]{8})\.js$/);
  return !!m && /[A-Z]/.test(m[1]);
};
const assetJs = fs.readdirSync(assets).filter((f) => f.endsWith(".js")).sort();
const compiled = assetJs.filter(isCompiled);
const handWritten = [
  ...assetJs.filter((f) => !isCompiled(f)).map((f) => path.join(assets, f)),
  ...walk(path.join(site, "js"), ".js"),
  ...walk(path.join(site, "research"), ".js"),
  path.join(site, "sw.js"),
];
const textOf = (p) => fs.readFileSync(p, "utf8");

test("A49 no XSS/code-exec sinks in hand-written site JS", () => {
  assert.ok(handWritten.length >= 50,
    `anti-vacuity: ${handWritten.length} hand-written JS files`);
  const banned = [
    [/\.innerHTML\s*[+=]/, "innerHTML assignment"],
    [/\.outerHTML\s*[+=]/, "outerHTML assignment"],
    [/insertAdjacentHTML/, "insertAdjacentHTML"],
    [/document\.write/, "document.write"],
    [/\beval\s*\(/, "eval("],
    [/new Function/, "Function constructor"],
    [/\bsrcdoc\b/, "srcdoc"],
    [/dangerouslySetInnerHTML/, "dangerouslySetInnerHTML"],
    [/setAttribute\(\s*['"]on/, "setAttribute on* handler"],
    [/document\.cookie/, "document.cookie"],
  ];
  for (const p of handWritten) {
    const t = textOf(p);
    for (const [re, label] of banned) {
      assert.ok(!re.test(t), `${rel(p)}: banned sink ${label} — audit before allowing`);
    }
  }
});

test("A49 compiled-bundle sinks stay React-internal counts in index only", () => {
  assert.strictEqual(compiled.length, 10, "compiled bundle inventory changed: re-audit");
  const counts = { innerHTML: 0, dangerously: 0, html: 0 };
  for (const f of compiled) {
    const t = textOf(path.join(assets, f));
    const c = {
      innerHTML: (t.match(/\.innerHTML\s*[+=]/g) || []).length,
      dangerously: (t.match(/dangerouslySetInnerHTML/g) || []).length,
      html: (t.match(/__html/g) || []).length,
    };
    if (f !== "index-sRGY22oi.js") {
      assert.deepStrictEqual(c, { innerHTML: 0, dangerously: 0, html: 0 },
        `${f}: sink appeared outside the React index bundle — re-audit`);
    }
    counts.innerHTML += c.innerHTML;
    counts.dangerously += c.dangerously;
    counts.html += c.html;
  }
  // React DOM internals + head-tag children memo, verified by context
  // at audit time. A rebuilt bundle must be re-audited, not re-pinned
  // blindly.
  assert.deepStrictEqual(counts, { innerHTML: 3, dangerously: 16, html: 9 });
});

test("A49 setAttribute names in source assets are literal and allowlisted", () => {
  const names = new Set();
  for (const f of assetJs.filter((x) => !isCompiled(x))) {
    const t = textOf(path.join(assets, f));
    for (const m of t.matchAll(/setAttribute\(\s*([^,)]+)/g)) {
      assert.match(m[1].trim(), /^['"]/, `${f}: dynamic setAttribute name ${m[1]}`);
      names.add(m[1].trim().replace(/['"]/g, ""));
    }
  }
  assert.deepStrictEqual([...names].sort(), [
    "aria-busy", "aria-expanded", "aria-hidden", "aria-invalid",
    "aria-label", "aria-pressed", "href", "rel", "type",
  ]);
});

test("A49 every target=_blank carries rel noopener (HTML and JS)", () => {
  let seen = 0;
  for (const p of walk(site, ".html")) {
    for (const m of textOf(p).matchAll(/<a\b[^>]*>/gi)) {
      if (/target\s*=\s*["']?_blank/i.test(m[0])) {
        seen++;
        assert.match(m[0], /rel\s*=\s*["'][^"']*noopener/i,
          `${rel(p)}: _blank without noopener: ${m[0].slice(0, 120)}`);
      }
    }
  }
  for (const p of walk(site, ".js")) {
    const t = textOf(p);
    for (const m of t.matchAll(/_blank/g)) {
      seen++;
      const window_ = t.slice(Math.max(0, m.index - 160), m.index + 160);
      assert.ok(window_.includes("noopener"),
        `${rel(p)}: _blank without nearby noopener`);
    }
  }
  assert.ok(seen >= 20, `anti-vacuity: only ${seen} _blank targets`);
});

test("A49 site HTML has no inline handlers, dangerous URLs, frames, forms, base", () => {
  const pages = walk(site, ".html");
  assert.strictEqual(pages.length, 21, "page inventory changed: re-audit CSP/links");
  for (const p of pages) {
    const t = textOf(p);
    assert.ok(!/\son\w+\s*=/i.test(t), `${rel(p)}: inline event handler`);
    assert.ok(!/(?:href|src|action)\s*=\s*["']\s*(?:javascript|data|vbscript):/i.test(t),
      `${rel(p)}: dangerous URL scheme`);
    assert.ok(!/<iframe/i.test(t), `${rel(p)}: iframe`);
    assert.ok(!/<(?:object|embed|base)\b/i.test(t), `${rel(p)}: object/embed/base`);
    assert.ok(!/<form\b[^>]*\baction\s*=/i.test(t), `${rel(p)}: form action`);
  }
});

test("A49 CSP invariants: one strict meta per page, strict Netlify header", () => {
  for (const p of walk(site, ".html")) {
    const metas = [...textOf(p).matchAll(
      /http-equiv="Content-Security-Policy" content="([^"]*)"/g)];
    assert.strictEqual(metas.length, 1, `${rel(p)}: exactly one CSP meta`);
    const csp = metas[0][1];
    for (const bad of ["unsafe-inline", "unsafe-eval", "unsafe-hashes",
      "data:", "blob:", "*"]) {
      assert.ok(!csp.includes(bad), `${rel(p)}: CSP contains ${bad}`);
    }
    assert.ok(!/(^|[\s;])http:/.test(csp), `${rel(p)}: CSP allows http:`);
    for (const directive of ["default-src 'self'", "object-src 'none'",
      "base-uri 'self'", "form-action 'none'"]) {
      assert.ok(csp.includes(directive), `${rel(p)}: CSP missing ${directive}`);
    }
  }
  const toml = textOf(path.join(root, "netlify.toml"));
  const header = toml.match(/Content-Security-Policy\s*=\s*"([^"]*)"/)[1];
  assert.ok(!/unsafe-/.test(header), "Netlify header CSP has unsafe-*");
  assert.ok(header.includes("frame-ancestors 'none'"), "header frame-ancestors");
  assert.ok(header.includes("object-src 'none'"), "header object-src");
  for (const h of ["X-Frame-Options", "X-Content-Type-Options",
    "Referrer-Policy", "Permissions-Policy"]) {
    assert.ok(toml.includes(h), `netlify.toml missing ${h}`);
  }
});

test("A49 external subresources are Google Fonts + self canonical only", () => {
  const hosts = new Set();
  let externalScripts = 0;
  for (const p of walk(site, ".html")) {
    for (const m of textOf(p).matchAll(
      /<(script|link|img)\b[^>]+(?:src|href)="(https?:\/\/[^"/]+)/gi)) {
      hosts.add(m[2]);
      if (m[1].toLowerCase() === "script") externalScripts++;
    }
  }
  assert.strictEqual(externalScripts, 0, "external script subresource");
  assert.deepStrictEqual([...hosts].sort(), [
    "https://fonts.googleapis.com",
    "https://fonts.gstatic.com",
    "https://tjforstner-web.github.io",
  ]);
  // SVG/CSS carry no script, handlers, @import or external url().
  for (const p of [...walk(site, ".svg"), ...walk(site, ".css")]) {
    const t = textOf(p);
    assert.ok(!/<script|\son\w+\s*=|javascript:|@import|url\(\s*["']?https?:\/\//i.test(t),
      `${rel(p)}: active/external content in svg/css`);
  }
});

test("A49 no secret-shaped strings or secret filenames under site/", () => {
  const patterns = [
    /BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY/,
    /\bAKIA[0-9A-Z]{16}\b/,
    /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
    /\bsk-[A-Za-z0-9_-]{20,}\b/,
    /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
    /\bAIza[0-9A-Za-z_-]{30,}\b/,
    /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
    /Bearer\s+[A-Za-z0-9._-]{16,}/,
    /\b(?:api[_-]?key|access[_-]?token|client[_-]?secret|password|passwd|private[_-]?key)\b\s*[:=]\s*["'][^"']{8,}["']/i,
    /https?:\/\/[^/\s"']+:[^/\s"']+@/,
  ];
  let scanned = 0;
  for (const p of walk(site, "")) {
    if (!fs.statSync(p).isFile()) continue;
    assert.ok(!/(^|\/)(\.env|.*secret.*|.*credential.*|.*\.pem|.*\.key|id_rsa)/i
      .test(rel(p)), `${rel(p)}: secret-shaped filename in publish dir`);
    if (/\.(jpg|png|ico|woff2?)$/i.test(p)) continue;
    scanned++;
    const t = textOf(p);
    for (const re of patterns) {
      assert.ok(!re.test(t), `${rel(p)}: secret-shaped string ${re} (value not printed)`);
    }
  }
  assert.ok(scanned >= 100, `anti-vacuity: scanned ${scanned} files`);
});

test("A49 message channels are same-origin and gated; no window message listener", () => {
  for (const p of handWritten) {
    const t = textOf(p);
    for (const m of t.matchAll(/addEventListener\(\s*['"]message['"]/g)) {
      // The one allowed listener is navigator.serviceWorker's (same
      // origin, gated below); a window message listener would need an
      // origin check this codebase does not have.
      assert.ok(t.slice(Math.max(0, m.index - 20), m.index)
        .includes("serviceWorker."),
        `${rel(p)}: window message listener — origin check required`);
    }
  }
  const nb = textOf(path.join(assets, "native-browsing.js"));
  assert.strictEqual((nb.match(/new BroadcastChannel/g) || []).length, 1);
  assert.match(nb, /serviceWorker\.addEventListener\("message"[\s\S]{0,160}state\.enabled && state\.running/,
    "SW tick must stay gated on owner-enabled running state");
  const sw = textOf(path.join(site, "sw.js"));
  assert.match(sw, /clients\.matchAll\(\)/, "SW messages open clients only");
  // A50 re-audit: SW now has fetch/cache handling, pinned to
  // same-origin GET only; cross-origin/non-GET pass through.
  assert.match(sw, /request\.method !== "GET"/, "SW must pass non-GET through");
  assert.match(sw, /url\.origin !== new URL\(scopeUrl\(\)\)\.origin/,
    "SW must pass cross-origin through");
});

function loadSignalsGate() {
  const el = () => ({ addEventListener() {}, textContent: "", className: "",
    dataset: {}, classList: { toggle() {} }, setAttribute() {},
    appendChild() {}, append() {}, querySelectorAll: () => [] });
  const sandbox = { console, URL, Date, JSON, Map, Set, Array, Object,
    Promise, setTimeout,
    document: { getElementById: () => el(), querySelectorAll: () => [],
      createElement: () => el(), body: el() },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: async () => { throw new Error("offline in test"); } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(textOf(path.join(assets, "intelligence.js")), sandbox);
  return sandbox.window.OdditySignalsGate;
}

test("A49 signal sourceUrl gate rejects credentialed/disguised URLs", () => {
  const gate = loadSignalsGate();
  const sig = (sourceUrl) => ({ id: "s1", date: "2026-12-22",
    category: "signals", topic: "T", observation: "O", status: "Observed",
    verdict: "V", signalStrength: 50, sourceUrl });
  assert.strictEqual(gate.isValidSignal(sig("https://example.com/story")), true);
  assert.strictEqual(gate.isValidSignal(sig("")), true);
  for (const bad of [
    "http://example.com/story",
    "javascript:alert(1)",
    "//example.com/story",
    "https://trusted.example@evil.example/story",
    "https://user:pass@example.com/story",
    " https://example.com/story",
    "https://example.com\\@evil.example/story",
    "https://exam ple.com/story",
  ]) {
    assert.strictEqual(gate.isValidSignal(sig(bad)), false, `accepted ${bad}`);
  }
});

test("A49 canonical URLs strip sensitive query parameters", () => {
  const ce = require(path.join(assets, "competitive-engine.js"));
  const ef = require(path.join(assets, "evidence-foundation.js"));
  const sensitive = "jwt=a&otp=b&csrf=c&pwd=d&bearer=e&cookie=f" +
    "&passphrase=g&private_key=h&token=i&session=j&api_key=k";
  const c = ce.canonicalUrl(`https://example.com/story?id=7&${sensitive}`);
  assert.strictEqual(c.url, "https://example.com/story?id=7");
  assert.strictEqual(c.strippedSensitive, true);
  assert.strictEqual(
    ef.canonicalizeUrl(`https://user:pass@wire.example/story?id=7&${sensitive}`),
    "https://wire.example/story?id=7");
  // Meaningful params still distinguish sources.
  assert.notStrictEqual(ef.canonicalizeUrl("https://wire.example/story?id=8"),
    ef.canonicalizeUrl("https://wire.example/story?id=7"));
});

test("A49 native-browsing fetch omits credentials and referrer", async () => {
  const nb = require(path.join(assets, "native-browsing.js"));
  let seen = null;
  const fakeFetch = async (url, options) => {
    seen = { url, options };
    return { ok: true, status: 200, url,
      headers: { get: (h) => h === "content-type" ? "application/json" : null },
      text: async () => JSON.stringify({ hits: [] }) };
  };
  await nb.fetchPolicy("https://hn.algolia.com/api/v1/search", fakeFetch);
  assert.strictEqual(seen.options.credentials, "omit");
  assert.strictEqual(seen.options.referrerPolicy, "no-referrer");
  assert.strictEqual(seen.options.headers.accept, "application/json");
});

test("A49 every file import is size-capped before reading", () => {
  const caps = [
    ["console.js", 1], ["intelligence.js", 2], ["prediction-ledger-ui.js", 1],
  ];
  for (const [f, n] of caps) {
    const t = textOf(path.join(assets, f));
    assert.strictEqual((t.match(/file\.size > 5242880/g) || []).length, n,
      `${f}: expected ${n} 5 MB import cap(s)`);
  }
  const pl = textOf(path.join(assets, "prediction-ledger-ui.js"));
  assert.ok(pl.indexOf("file.size > 5242880") < pl.indexOf("file.text()"),
    "ledger cap must precede the file read");
  assert.match(textOf(path.join(assets, "stewardship-ui.js")),
    /file\.size > window\.ApexStewardship\.MAX_BACKUP_FILE_CHARS/,
    "stewardship import cap");
});

test("A49 counter renders via textContent only", () => {
  const children = [];
  const el = { classList: { add() {}, remove() {} },
    set textContent(v) { if (v === "") children.length = 0; },
    appendChild(p) { children.push(p); } };
  const sandbox = { console, Intl, Date, Math,
    document: {
      querySelectorAll: () => [el],
      createElement: () => ({ className: "", textContent: "" }),
    } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(textOf(path.join(site, "js", "counter.js")), sandbox);
  assert.ok(children.length >= 2, "counter rendered paragraphs");
  assert.strictEqual(children[0].className, "story-counter-day");
  assert.strictEqual(children[children.length - 1].className, "story-counter-note");
  assert.match(children[children.length - 1].textContent, /fictional story counter/);
});
