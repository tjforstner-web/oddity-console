/* A36 disclosure/FAQ platform pointer — static assertions (node --test).
   All four disclosure/FAQ forms carry one line: part of the ApexVoidX
   domain-independent intelligence platform, crypto is one supported
   domain, with links back to the platform root and intelligence/.
   The static .html forms already carried it (pinned by p0-identity);
   A36 adds it to the compiled SSR directory forms (disclosure/, faq/)
   as a static line OUTSIDE the React root div, so hydration cannot
   wipe it and no compiled bundle/script is touched. Content, design
   and history are preserved; nothing here deploys or publishes.
   Rating stays 3.8/5 — no rating claim is added to these pages. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const site = path.join(root, "site");
const read = (rel) => fs.readFileSync(path.join(site, rel), "utf8");
const home = read("index.html");

// Static forms (site root level): A39 aligned them with the directory
// forms — platform-root link plus intelligence/ and the domains anchor.
const STATIC_POINTER =
  'Part of <a href="index.html">ApexVoidX</a>, a domain-independent ' +
  'intelligence platform (<a href="intelligence/">Intelligence</a>); ' +
  'crypto is <a href="index.html#domains">one supported domain</a>, ' +
  "not its identity.";
// Directory forms (one level down): same line, ../-relative, with an
// explicit platform-root link plus intelligence/ and the domains anchor.
const DIR_POINTER =
  'Part of <a class="text-gold" href="../">ApexVoidX</a>, a ' +
  "domain-independent intelligence platform " +
  '(<a class="text-gold" href="../intelligence/">Intelligence</a>); ' +
  'crypto is <a class="text-gold" href="../#domains">one supported ' +
  "domain</a>, not its identity.";
const DIR_LINE =
  '<p id="platform-pointer" class="bg-bg px-4 py-3 text-center text-sm text-muted">' +
  DIR_POINTER + "</p>";

const pages = [
  { rel: "disclosure.html", dir: ".", pointer: STATIC_POINTER },
  { rel: "faq.html", dir: ".", pointer: STATIC_POINTER },
  { rel: "disclosure/index.html", dir: "disclosure", pointer: DIR_POINTER },
  { rel: "faq/index.html", dir: "faq", pointer: DIR_POINTER },
];

function pointerHrefs(pointer) {
  return [...pointer.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
}

test("A36 all four disclosure/FAQ forms carry the pointer exactly once", () => {
  for (const { rel, pointer } of pages) {
    const html = read(rel);
    assert.strictEqual(html.split(pointer).length - 1, 1, `${rel}: pointer once`);
    assert.match(pointer, /domain-independent intelligence platform/, rel);
    assert.match(pointer, /crypto is .*one supported domain/, rel);
    assert.doesNotMatch(html, /4\.5\/5 (achieved|reached|earned)/i, rel);
  }
});

test("A36 pointer links back to platform root and intelligence/, all resolve", () => {
  assert.ok(fs.existsSync(path.join(site, "intelligence/index.html")));
  assert.ok(home.includes('id="domains"'), "homepage #domains anchor");
  for (const { rel, dir, pointer } of pages) {
    const hrefs = pointerHrefs(pointer);
    // intelligence/ link present in every form
    assert.ok(hrefs.some((h) => h.endsWith("intelligence/")), `${rel}: intelligence/`);
    // platform-root link present (index.html#domains or ../)
    assert.ok(
      hrefs.some((h) => h === "../" || h.startsWith("index.html")),
      `${rel}: platform root`
    );
    for (const href of hrefs) {
      const [target, fragment] = href.split("#");
      const resolved = path.normalize(path.join(site, dir, target || "."));
      const file =
        target === "" || target.endsWith("/")
          ? path.join(resolved, "index.html")
          : resolved;
      assert.ok(fs.existsSync(file), `${rel}: ${href} -> ${file}`);
      if (fragment) {
        assert.ok(
          fs.readFileSync(file, "utf8").includes(`id="${fragment}"`),
          `${rel}: fragment #${fragment}`
        );
      }
    }
  }
});

test("A36 directory forms: pointer outside React root, existing utility classes only", () => {
  for (const rel of ["disclosure/index.html", "faq/index.html"]) {
    const html = read(rel);
    const at = html.indexOf(DIR_LINE);
    assert.ok(at > -1, `${rel}: exact pointer line`);
    // After the root div closes (</footer></div>) and before the
    // hydration scripts: static, survives hydration, no bundle edit.
    assert.ok(html.slice(0, at).endsWith("</footer></div>"), `${rel}: after root`);
    assert.ok(
      html.slice(at + DIR_LINE.length).startsWith("<script data-tsr-stream-part"),
      `${rel}: before hydration script`
    );
    // Every class on the line already exists in the compiled CSS the
    // page loads (no inline style, CSP style-src has no unsafe-inline).
    const cssHref = html.match(/href="\/oddity-console\/(assets\/styles-[^"]+\.css)"/)[1];
    const css = read(cssHref);
    for (const cls of ["bg-bg", "px-4", "py-3", "text-center", "text-sm",
                       "text-muted", "text-gold"]) {
      assert.ok(css.includes("." + cls), `${rel}: .${cls} in ${cssHref}`);
    }
    assert.doesNotMatch(DIR_LINE, / style=/, `${rel}: no inline style`);
    assert.match(html, /Content-Security-Policy/, `${rel}: CSP preserved`);
  }
});

test("A36 existing content/history preserved on all four forms", () => {
  const disclosureHtml = read("disclosure.html");
  const faqHtml = read("faq.html");
  const disclosureDir = read("disclosure/index.html");
  const faqDir = read("faq/index.html");
  // Static forms: meta pointer + record facts unchanged
  for (const html of [disclosureHtml, faqHtml]) {
    assert.match(html, /<meta name="description" content="Part of ApexVoidX, a domain-independent intelligence platform;/);
  }
  assert.match(disclosureHtml, /You may lose your entire purchase/);
  assert.match(disclosureHtml, /ERnmvq4trQicjf7w8bBEWBbthBJwubFP5gShfAcepump/);
  assert.match(faqHtml, /What is Oddity Console\?/);
  // Directory forms: SSR record content unchanged
  assert.match(disclosureDir, />Disclosure<\/h1>/);
  assert.match(disclosureDir, /Not launched\. No contract exists/);
  assert.match(disclosureDir, /ERnmvq4trQicjf7w8bBEWBbthBJwubFP5gShfAcepump/);
  assert.match(faqDir, />FAQ<\/h1>/);
  assert.match(faqDir, /What is Oddity Console\?/);
  assert.match(faqDir, /Has \$STILLCOMP launched\?/);
});
