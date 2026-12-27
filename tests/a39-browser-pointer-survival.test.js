/* A39 browser retest of A36-A38 — regression tests for defects found.
   Browser evidence (headless Chromium, desktop+phone, site/ served
   under /oddity-console/): React hydration (#418 client re-render)
   discarded A36's static pointer on disclosure/ + faq/ (count=0 after
   hydration, present in served HTML), and the static .html pointer
   lacked a platform-root link. Fix: id="platform-pointer" +
   assets/platform-pointer.js (script-src 'self') re-inserts exactly
   one pointer if hydration removes it; .html forms aligned.
   Also observed: hydration removes the CSP <meta> from the DOM on
   legacy SSR routes; the policy parsed from served HTML still
   applies (zero violations; enforcement probe in browser harness). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const site = path.join(root, "site");
const read = (rel) => fs.readFileSync(path.join(site, rel), "utf8");
const pointer = require(path.join(site, "assets/platform-pointer.js"));

function fakeDoc() {
  const make = (tag) => ({
    tagName: tag.toUpperCase(), children: [], attrs: {}, id: "",
    className: "", textContent: "",
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(c) { this.children.push(c); c.parent = this; return c; },
    remove() {
      const i = this.parent.children.indexOf(this);
      if (i >= 0) this.parent.children.splice(i, 1);
    },
  });
  const body = make("body");
  return {
    body, readyState: "complete",
    createElement: make,
    createTextNode: (t) => ({ textContent: t }),
    querySelectorAll: (sel) => sel === "#platform-pointer"
      ? body.children.filter((c) => c.id === "platform-pointer") : [],
    addEventListener() {},
  };
}
const text = (node) => (node.textContent || "")
  + (node.children || []).map(text).join("");
const hrefs = (node) => (node.attrs && node.attrs.href ? [node.attrs.href] : [])
  .concat((node.children || []).flatMap(hrefs));

test("A39 ensure inserts exactly one pointer when hydration removed it", () => {
  const doc = fakeDoc();
  assert.strictEqual(pointer.ensure(doc, "../"), true);
  assert.strictEqual(doc.body.children.length, 1);
  const p = doc.body.children[0];
  assert.strictEqual(p.id, "platform-pointer");
  assert.match(text(p), /domain-independent intelligence platform/);
  assert.match(text(p), /crypto is one supported domain, not its identity/);
  assert.deepStrictEqual(hrefs(p), ["../", "../intelligence/", "../#domains"]);
  // second run is a no-op: never duplicates
  assert.strictEqual(pointer.ensure(doc, "../"), false);
  assert.strictEqual(doc.body.children.length, 1);
});

test("A39 ensure dedupes if static + inserted pointers coexist", () => {
  const doc = fakeDoc();
  pointer.ensure(doc, "../");
  doc.body.appendChild(pointer.build(doc, "../"));
  assert.strictEqual(doc.body.children.length, 2);
  assert.strictEqual(pointer.ensure(doc, "../"), true);
  assert.strictEqual(doc.body.children.length, 1);
});

test("A39 directory forms load survival script, static pointer has id", () => {
  for (const rel of ["disclosure/index.html", "faq/index.html"]) {
    const html = read(rel);
    assert.strictEqual(html.split('id="platform-pointer"').length - 1, 1, rel);
    assert.strictEqual(
      html.split('<script src="../assets/platform-pointer.js" defer></script>').length - 1,
      1, rel);
    assert.ok(fs.existsSync(path.join(site, "assets/platform-pointer.js")), rel);
    // script-src 'self' in the page CSP permits the external script;
    // no inline script was added for the pointer
    assert.match(html, /script-src 'self'/, rel);
  }
});

test("A39 static forms pointer links root + intelligence + domains", () => {
  for (const rel of ["disclosure.html", "faq.html"]) {
    const html = read(rel);
    assert.strictEqual(html.split('id="platform-pointer"').length - 1, 1, rel);
    assert.ok(html.includes('<a href="index.html">ApexVoidX</a>'), rel);
    assert.ok(html.includes('<a href="intelligence/">Intelligence</a>'), rel);
    assert.ok(html.includes('<a href="index.html#domains">one supported domain</a>'), rel);
  }
});
