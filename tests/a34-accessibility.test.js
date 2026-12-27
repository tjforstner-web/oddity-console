"use strict";
/* A34 accessibility audit: homepage + intelligence page.
   Audit (2026-12-27) found the pages already had skip links, single
   h1/main/header/nav/footer, ordered headings, alt text, focus-visible
   outlines, reduced-motion rules and >4.5:1 text contrast. Real
   defects fixed here:
   1. Dropdown Escape never returned focus: the first keydown handler
      closed the menu, so the later handler's ".dd.open" lookup (and
      its focus return) was dead code; focus dropped to <body>.
   2. Scanner drawer close/Escape dropped focus to <body>, its open
      scroll was unconditionally smooth (reduced-motion ignored), and
      the mobile menu had no Escape close.
   3. Three hidden file inputs had no accessible name; the telemetry
      aria-label sat on a generic div (ignored); claim-flag checkboxes
      had no group label; decorative DNA svg was focusable in legacy
      engines.
   4. Intelligence outer section was a region named "Signals"
      (aria-labelledby category-title) wrapping Add Signal too.
   5. Signal-card titles were h3 under the h3 Published/Draft group
      headings; repeated Promote / Vault outcome / review-decision
      buttons had no per-record context in their accessible names;
      re-renders after those clicks dropped focus to <body>.
   Design/assets unchanged: every fix is attribute/JS-focus only, and
   the h4 card title reuses the exact former h3 CSS rule. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const home = read("site/index.html");
const intel = read("site/intelligence/index.html");
const pages = [["homepage", home], ["intelligence", intel]];

test("landmarks, skip link, single h1, heading order (both pages)", () => {
  for (const [name, html] of pages) {
    for (const tag of ["header", "nav", "main", "footer"])
      assert.strictEqual((html.match(new RegExp("<" + tag + "[\\s>]", "g")) || []).length, 1,
        name + " exactly one <" + tag + ">");
    assert.match(html, /<a class="skip-link" href="#content">Skip to content<\/a>/, name);
    assert.match(html, /<main id="content"[^>]*tabindex="-1"/, name + " skip target focusable");
    const levels = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
    assert.strictEqual(levels.filter((l) => l === 1).length, 1, name + " one h1");
    assert.strictEqual(levels[0], 1, name + " first heading is h1");
    for (let i = 1; i < levels.length; i++)
      assert.ok(levels[i] <= levels[i - 1] + 1,
        name + " heading jump h" + levels[i - 1] + "->h" + levels[i] + " at " + i);
  }
});

test("every form control labelled, img alt present, aria refs resolve, no inline style / positive tabindex", () => {
  for (const [name, html] of pages) {
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    assert.strictEqual(ids.size, [...html.matchAll(/\bid="([^"]+)"/g)].length, name + " no dup ids");
    const labelFor = new Set([...html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)].map((m) => m[1]));
    for (const m of html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
      const id = (m[2].match(/\bid="([^"]+)"/) || [])[1];
      const before = html.slice(0, m.index);
      const wrapped = before.lastIndexOf("<label") > before.lastIndexOf("</label>");
      assert.ok((id && labelFor.has(id)) || wrapped || /aria-label(ledby)?=/.test(m[2]),
        name + " unlabelled control: " + m[0].slice(0, 120));
    }
    for (const f of labelFor) assert.ok(ids.has(f), name + " label for missing #" + f);
    for (const m of html.matchAll(/<img\b[^>]*>/g))
      assert.match(m[0], /\balt="/, name + " img alt: " + m[0].slice(0, 100));
    for (const attr of ["aria-labelledby", "aria-describedby", "aria-controls"])
      for (const m of html.matchAll(new RegExp(attr + '="([^"]+)"', "g")))
        for (const ref of m[1].split(/\s+/))
          assert.ok(ids.has(ref), name + " " + attr + " missing #" + ref);
    assert.doesNotMatch(html, /\sstyle="/, name + " no inline style attributes");
    assert.doesNotMatch(html, /tabindex="[1-9]/, name + " no positive tabindex");
    for (const m of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g))
      assert.match(m[0], /rel="[^"]*noopener/, name + " target=_blank rel: " + m[0].slice(0, 100));
  }
});

test("A34 homepage fixes: group labels, named file input, non-focusable decorative svg", () => {
  assert.match(home, /<div class="claim-flags" id="claim-flags" role="group" aria-label="Claim warning flags">/);
  assert.match(home, /<div class="telemetry" role="group" aria-label="Scanner telemetry">/);
  assert.match(home, /id="history-import-file"[^>]*aria-label="Import scan history JSON file"/);
  assert.match(home, /<svg aria-hidden="true" focusable="false"/);
});

test("A34 intelligence fixes: outer section not mislabelled Signals, named file inputs, focus targets", () => {
  assert.match(intel, /<section class="intelligence-content">/);
  assert.doesNotMatch(intel, /intelligence-content" aria-labelledby="category-title"/);
  assert.match(intel, /id="signals-import-file"[^>]*aria-label="Import signals JSON file"/);
  assert.match(intel, /id="vault-import-file"[^>]*aria-label="Import vault JSON file"/);
  assert.match(intel, /<h3 id="published-title" tabindex="-1">/);
  assert.match(intel, /id="platform-note"[^>]*tabindex="-1"/);
});

test("A34 generated content: card h4, contextual button names, focus restored after re-render", () => {
  const js = read("site/assets/intelligence.js");
  assert.match(js, /textElement\("h4", "", signal\.topic\)/);
  assert.doesNotMatch(js, /textElement\("h3", "", signal\.topic\)/);
  assert.match(read("site/assets/intelligence.css"),
    /\.signal-card h3, \.signal-card h4 \{ margin: \.2rem 0 \.55rem; font: 600 1\.35rem/);
  assert.match(js, /promote\.setAttribute\("aria-label",\s*"Promote /);
  assert.match(js, /outcomeLabel = pair\[0\] \+ " \\u2014 outcome for claim: "/);
  assert.match(js, /again\[i\]\.getAttribute\("aria-label"\) === outcomeLabel/);
  assert.match(js, /!document\.contains\(promote\)/);
  const platform = read("site/assets/platform-ui.js");
  assert.match(platform, /btn\.setAttribute\("aria-label",\s*pair\[1\] \+ " review " \+ review\.id/);
  assert.match(platform, /if \(note && note\.focus\) note\.focus\(\)/);
});

test("A34 scanner drawer: focus returns to opener, reduced-motion scroll, mobile menu Escape", () => {
  const js = read("site/assets/console.js");
  assert.match(js, /var lastDrawerOpener = null;/);
  assert.match(js, /elements\.drawer\.contains\(document\.activeElement\)/);
  assert.match(js, /behavior: reduceMotion \? "auto" : "smooth"/);
  assert.doesNotMatch(js, /scrollIntoView\(\{ behavior: "smooth"/);
  assert.match(js, /setDrawerOpen\(elements\.drawer\.hidden, false, elements\.heroButton\)/);
  assert.match(js, /elements\.nav\.classList\.contains\("is-open"\)/);
  assert.match(js, /elements\.menuButton\.focus\(\)/);
});

test("focus-visible and reduced-motion rules present in each page's stylesheets", () => {
  const homeCss = read("site/assets/console.css") + read("site/assets/merged-preview.css") +
    read("site/assets/p0-identity.css");
  const intelCss = read("site/assets/console.css") + read("site/assets/intelligence.css") +
    read("site/assets/p0-identity.css");
  for (const [name, css] of [["homepage", homeCss], ["intelligence", intelCss]]) {
    assert.match(css, /:focus-visible\s*\{[^}]*outline: [23]px solid/, name + " focus-visible outline");
    assert.match(css, /prefers-reduced-motion: ?reduce/, name + " reduced motion");
    assert.match(css, /\.skip-link:focus/, name + " skip link reveal");
  }
  assert.match(read("site/assets/merged-preview.css"),
    /@media \(prefers-reduced-motion:reduce\)\{\.design-cover-stage/);
});

test("contrast-critical palette pairs meet WCAG AA 4.5:1 for text", () => {
  const css = read("site/assets/console.css") + read("site/assets/merged-preview.css") +
    read("site/assets/p0-identity.css");
  const lum = (hex) => {
    const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  /* fg/muted/gold/alert on bg+surface, softened white + secondary nav
     grey + gold on pure black, dark text on gold buttons/skip link. */
  const pairs = [
    ["f6f1e6", "070705"], ["a89f8c", "070705"], ["a89f8c", "12110c"],
    ["d4b06a", "070705"], ["c47a5a", "12110c"], ["d4d0c6", "000000"],
    ["d4d0c6", "111009"], ["9a958a", "000000"], ["d9b56a", "000000"],
    ["070705", "d4b06a"], ["000000", "d9b56a"], ["f2d38a", "000000"],
  ];
  for (const [fg, bg] of pairs) {
    assert.ok(css.toLowerCase().includes("#" + fg), "palette colour #" + fg + " still in CSS");
    assert.ok(ratio(fg, bg) >= 4.5,
      "#" + fg + " on #" + bg + " = " + ratio(fg, bg).toFixed(2) + ":1 < 4.5:1");
  }
});

/* Behavioural: dropdown Escape must close AND return focus to the
   toggle when focus was inside the menu, without stealing focus
   when it was elsewhere. Runs the real merged-preview.js. */
function dropdownHarness() {
  const listeners = {};
  const toggle = {
    attrs: {}, focused: false,
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener() {},
    focus() { this.focused = true; doc.activeElement = toggle; },
  };
  const menuLink = { addEventListener() {} };
  const classes = new Set(["dd", "open"]);
  const dd = {
    classList: {
      contains: (c) => classes.has(c),
      remove: (c) => classes.delete(c),
      toggle: (c) => (classes.has(c) ? (classes.delete(c), false) : (classes.add(c), true)),
    },
    querySelector: (s) => (s.includes("button") ? toggle : null),
    querySelectorAll: () => [menuLink],
    contains: (el) => el === menuLink || el === toggle,
  };
  const doc = {
    activeElement: menuLink,
    querySelectorAll: (s) => (s === ".dd" ? [dd] : []),
    querySelector: (s) => (s === ".dd.open" && classes.has("open") ? dd : null),
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
  };
  const sandbox = { document: doc, window: { addEventListener() {} }, console };
  vm.runInNewContext(read("site/assets/merged-preview.js"), sandbox);
  return { listeners, toggle, dd, classes, doc, menuLink };
}

test("dropdown Escape closes menu and returns focus to toggle", () => {
  const h = dropdownHarness();
  for (const fn of h.listeners.keydown) fn({ key: "Escape" });
  assert.ok(!h.classes.has("open"), "menu closed");
  assert.strictEqual(h.toggle.attrs["aria-expanded"], "false");
  assert.ok(h.toggle.focused, "focus returned to toggle, not dropped to body");
});

test("dropdown Escape does not steal focus from outside the menu", () => {
  const h = dropdownHarness();
  h.doc.activeElement = { id: "elsewhere" };
  for (const fn of h.listeners.keydown) fn({ key: "Escape" });
  assert.ok(!h.classes.has("open"), "menu closed");
  assert.ok(!h.toggle.focused, "focus left where it was");
});
