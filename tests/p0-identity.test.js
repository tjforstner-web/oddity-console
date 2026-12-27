/* P0 identity flagship — static assertions (node --test).
   Homepage/intelligence identity, nav, flagship example, scale, vault
   privacy, ledger, self-score, crypto de-emphasis, a11y/SEO basics.
   No browser: layout/visual behaviour is not covered here. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const home = fs.readFileSync(path.join(root, "site/index.html"), "utf8");
const intel = fs.readFileSync(path.join(root, "site/intelligence/index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "site/assets/p0-identity.css"), "utf8");
const sitemap = fs.readFileSync(path.join(root, "site/sitemap.xml"), "utf8");
const grader = require("../site/assets/grader.js");

const PRIMARY = ["Discovery", "Investigation", "Vault", "Ledger", "Self-Score", "Domains"];

function navBlock(html) {
  const m = html.match(/<nav class="primary-nav[^"]*"[^>]*aria-label="Primary">([\s\S]*?)<\/nav>/);
  assert.ok(m, "primary nav present");
  return m[1];
}
function primaryLabels(html) {
  const m = navBlock(html).match(/<ul class="nav-primary-list">([\s\S]*?)<\/ul>/);
  assert.ok(m, "nav-primary-list present");
  return [...m[1].matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((x) => ({ href: x[1], label: x[2] }));
}
function ids(html) { return new Set([...html.matchAll(/ id="([^"]+)"/g)].map((x) => x[1])); }

test("primary nav: home is Intelligence/Vault (+Scanner/System controls), intel keeps six", () => {
  // front-door identity milestone supersedes the six-link home nav;
  // Discovery/Investigation/Ledger/Self-Score/Domains move under System.
  assert.deepStrictEqual(primaryLabels(home).map((l) => l.label),
    ["Intelligence", "Vault", "Discovery", "Investigation", "Ledger", "Self-Score", "Domains"]); // last five under System
  const nav = navBlock(home);
  assert.match(nav, /id="scanner-nav-button"[^>]*>Scanner<\/button>/);
  assert.match(nav, /class="dd dd-system"><button[^>]*>System<\/button>/);
  for (const href of ["#discovery", "#investigation", "#ledger", "#self-score", "domains/"]) {
    assert.ok(nav.includes(`href="${href}"`), `System menu ${href}`);
  }
  assert.deepStrictEqual(primaryLabels(intel).map((l) => l.label), PRIMARY);
});

test("primary nav links resolve to real anchors", () => {
  const homeIds = ids(home), intelIds = ids(intel);
  for (const { href } of primaryLabels(home)) {
    if (href.startsWith("#")) assert.ok(homeIds.has(href.slice(1)), `home ${href}`);
    else assert.ok(["intelligence/", "domains/"].includes(href), `home ${href}`);
  }
  for (const { href } of primaryLabels(intel)) {
    if (href.startsWith("#")) assert.ok(intelIds.has(href.slice(1)), `intel ${href}`);
    else if (href.startsWith("../#")) assert.ok(homeIds.has(href.slice(4)), `intel ${href}`);
    else assert.fail(`unexpected intel nav href ${href}`);
  }
  for (const id of ["discovery", "investigation", "vault", "ledger", "self-score", "domains"]) {
    assert.ok(homeIds.has(id), `home section #${id}`);
  }
  for (const id of ["discovery", "investigation", "vault", "ledger"]) {
    assert.ok(intelIds.has(id), `intel section #${id}`);
  }
});

test("Record and Lab remain accessible but de-emphasized as secondary", () => {
  const nav = navBlock(home);
  assert.match(nav, /class="dd dd-secondary"><button[^>]*aria-expanded="false"[^>]*>Record<\/button>/);
  assert.match(nav, /class="dd dd-secondary"><button[^>]*aria-expanded="false"[^>]*>Lab<\/button>/);
  for (const href of ["#merged-log", "#merged-story", "#merged-disclosure", "#merged-faq"]) {
    assert.ok(nav.includes(`href="${href}"`), href);
  }
  assert.match(css, /\.dd-secondary>button\{font-size:13px/);
  assert.match(navBlock(intel), /nav-secondary-link[^>]*>Record</);
  assert.match(navBlock(intel), /nav-secondary-link[^>]*>Lab</);
});

test("mobile menu: toggle wired with aria, CSS collapses and opens nav", () => {
  assert.match(home, /id="mobile-menu-toggle"[^>]*aria-expanded="false"[^>]*aria-controls="primary-nav"/);
  assert.match(css, /@media\(max-width:900px\)/);
  assert.match(css, /html\.js \.design-header \.primary-nav\{display:none\}/);
  assert.match(css, /html\.js \.design-header \.primary-nav\.is-open\{display:flex\}/);
  assert.match(css, /html\.js \.design-header \.mobile-menu-toggle\{display:inline-flex!important/);
  // console.js toggle wiring (aria-expanded + is-open) is what the CSS hooks into
  const consoleJs = fs.readFileSync(path.join(root, "site/assets/console.js"), "utf8");
  assert.match(consoleJs, /classList\.toggle\("is-open"\)/);
  assert.match(consoleJs, /menuButton\.setAttribute\("aria-expanded"/);
});

test("mobile nav no-JS fallback: nav default-visible, JS collapses only after wiring", () => {
  // default (no html.js): nav shown as a column, dead toggle hidden,
  // Record/Lab dropdown menus rendered open/static
  assert.match(css, /\.design-header \.primary-nav\{display:flex;flex:1 0 100%;flex-direction:column/);
  assert.match(css, /\.design-header \.mobile-menu-toggle\{display:none!important\}/);
  assert.match(css, /html:not\(\.js\) \.design-header \.dd-menu\{display:block;position:static/);
  // no un-gated rule may hide the mobile nav
  assert.doesNotMatch(css, /(^|\n)  \.design-header \.primary-nav\{display:none/);
  // html.js is added by console.js, after the toggle listener is bound
  const consoleJs = fs.readFileSync(path.join(root, "site/assets/console.js"), "utf8");
  const wired = consoleJs.indexOf('menuButton.addEventListener("click"');
  const marked = consoleJs.indexOf('document.documentElement.classList.add("js")');
  assert.ok(wired > -1 && marked > wired, "js class added only after toggle wiring");
  assert.doesNotMatch(home, /<html[^>]*class="[^"]*\bjs\b/, "js class not hard-coded in markup");
});

test("discovery copy: designed/mechanism only, owner-gated, scheduled-scan attribution", () => {
  const discovery = home.slice(home.indexOf('id="discovery"'), home.indexOf('id="vault"'));
  assert.match(discovery, /<strong>designed<\/strong> to surface/);
  assert.match(discovery, /<strong>mechanism only<\/strong>/);
  assert.match(discovery, /not demonstrated autonomous discovery/);
  assert.match(discovery, /advisory and owner-gated/);
  assert.match(discovery, /<strong>scheduled agent scans<\/strong>, not ApexVoidX discovering on its own/);
  assert.match(discovery, /without the owner's explicit approval/);
  assert.doesNotMatch(discovery, /Discovery is the autonomous side/);
  assert.doesNotMatch(home, /autonomous side of the engine/);
});

test("aria-current: intelligence nav marks the current page, six primary intact", () => {
  assert.match(navBlock(intel), /<a class="nav-secondary-link" href="\.\/" aria-current="page">Intelligence<\/a>/);
  assert.strictEqual((intel.match(/aria-current="page"/g) || []).length, 1);
  assert.deepStrictEqual(primaryLabels(intel).map((l) => l.label), PRIMARY);
});

test("unknowns import copy: export-only interface, no restore claim", () => {
  const vault = home.slice(home.indexOf('id="vault"'), home.indexOf('id="ledger"'));
  assert.match(vault, /importing Vault, signals, or ledger JSON merges records back in/);
  assert.match(vault, /Unknowns are export-only in the interface today/);
  assert.match(vault, /no unknowns import control/);
  assert.match(vault, /not a restore path/);
  // ground truth: export button exists, no unknowns import control exists
  assert.ok(intel.includes('id="unknowns-export"'));
  assert.doesNotMatch(intel, /id="unknowns-import/);
});

test("OG descriptions align with designed-to / accuracy-unproven qualifier", () => {
  for (const html of [home, intel]) {
    const og = html.match(/property="og:description" content="([^"]+)"/)[1];
    assert.match(og, /[Dd]esigned to grade/);
    assert.match(og, /Accuracy is unproven until locked assessments resolve/);
    assert.doesNotMatch(og, /Grades live claims|Grade claims in any domain/);
  }
});

test("flagship worked example: non-crypto, prominent, full chain, labelled illustrative", () => {
  const flagshipAt = home.indexOf('id="investigation"');
  assert.ok(flagshipAt > -1);
  // prominent: before pinned post, index, and all token/record sections
  for (const later of ['class="pinned-section"', 'id="merged-story"', 'id="merged-disclosure"', 'id="merged-faq"']) {
    assert.ok(flagshipAt < home.indexOf(later), `flagship before ${later}`);
  }
  const section = home.slice(flagshipAt, home.indexOf('id="discovery"'));
  assert.match(section, /Illustrative example — hypothetical claim, invented sources/);
  assert.match(section, /not a real assessment, not a locked prediction, and not evidence of accuracy/);
  assert.match(section, /battery chemistry/i); // science/technology, non-crypto
  assert.doesNotMatch(section, /bitcoin|token|mint|solana/i);
  for (const step of ["The claim", "Cited checks — evidence for", "Cited checks — evidence against", "Independent roots",
                      "Grade band", "What remains unknown", "Locked for resolution",
                      "Filed to the Vault", "Self-score when reality answers"]) {
    assert.ok(section.includes(step), step);
  }
  assert.match(section, /collapse into <strong>one<\/strong> independent root/);
  assert.match(section, /deliberately <strong>not locked<\/strong>/);
  assert.match(section, /Illustrative placement only; no real grade exists/);
  assert.match(section, /abstain/i);
});

test("2-98 scale explained and bands match the frozen grader", () => {
  assert.match(home, /probability estimate/);
  assert.match(home, /never claims 0 \(certainly false\) or 100 \(certainly true\)/);
  assert.match(home, /Abstaining is a result/);
  assert.match(home, /never verified truth/);
  // band boundaries stated on the page equal grader.band() behaviour
  assert.strictEqual(grader.band(80), "Likely true");
  assert.strictEqual(grader.band(79), "Leaning true");
  assert.strictEqual(grader.band(62), "Leaning true");
  assert.strictEqual(grader.band(61), "Unresolved");
  assert.strictEqual(grader.band(39), "Unresolved");
  assert.strictEqual(grader.band(38), "Leaning false");
  assert.strictEqual(grader.band(21), "Leaning false");
  assert.strictEqual(grader.band(20), "Likely false");
  for (const band of ["80–98 · Likely true", "62–79 · Leaning true", "39–61 · Unresolved",
                      "21–38 · Leaning false", "2–20 · Likely false"]) {
    assert.ok(home.includes(band), band);
  }
});

test("vault privacy: local-first, stored where, export/import, owner gate, clearing risk", () => {
  const vault = home.slice(home.indexOf('id="vault"'), home.indexOf('id="ledger"'));
  assert.match(vault, /local-first/);
  assert.match(vault, /local storage/);
  assert.match(vault, /no server copy/);
  assert.match(vault, /Export &amp; import/);
  assert.match(vault, /nothing you save publishes itself/);
  assert.match(vault, /owner's explicit approval/);
  assert.match(vault, /[Cc]learing this browser's site data/);
  assert.match(vault, /erases the local Vault/);
});

test("ledger visible: locked predictions, resolved N=0, Brier, void/tie unscored", () => {
  const ledger = home.slice(home.indexOf('id="ledger"'), home.indexOf('id="self-score"'));
  assert.match(ledger, /Resolved so far: N=0/);
  assert.match(ledger, /zero have resolved yet/);
  assert.match(ledger, /Brier score/);
  assert.match(ledger, /Void &amp; tie/);
  assert.match(ledger, /<strong>unscored<\/strong>/);
  assert.match(ledger, /post-hoc void is refused/);
  assert.ok(ledger.includes('href="intelligence/#ledger"'));
});

test("goal vs proven: 4.5 goal, 3.8 proven/frozen, what moves it, not achieved", () => {
  const self = home.slice(home.indexOf('id="self-score"'), home.indexOf('id="domains"'));
  assert.match(self, /Goal 4\.5\/5\. Proven today: 3\.8\/5\./);
  assert.match(self, /current proven rating is 3\.8\/5/);
  assert.match(self, /frozen until evidence supports reassessment/);
  assert.match(self, /4\.5 has not been achieved/);
  assert.match(self, /no synthetic test/);
  assert.match(self, /beating their comparator on Brier/);
  assert.doesNotMatch(home, /4\.5\/5 (achieved|reached|earned)/i);
});

test("crypto de-emphasized: short hero notice, domains list crypto last, facts preserved", () => {
  assert.match(home, /design-notice-compact/);
  const notice = home.match(/design-notice-compact">([\s\S]*?)<\/p>/)[1];
  assert.ok(notice.length < 200, `hero notice short (${notice.length} chars)`);
  // front-door: hero notice is the publication gate; crypto disclosure
  // moved below the hero into the status strip (preserved, de-emphasized)
  assert.match(notice, /Nothing auto-publishes/);
  assert.doesNotMatch(notice, /crypto|STILLCOMP/i);
  assert.match(home, /ApexVoidX is not a crypto project:<\/strong> crypto is one supported domain, not the identity\. \$STILLCOMP has not launched; no contract exists/);
  const domains = home.slice(home.indexOf('id="domains"'), home.indexOf('class="pinned-section"'));
  const items = [...domains.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => x[1].replace(/<[^>]+>/g, ""));
  assert.ok(items.length >= 6);
  assert.match(items[0], /Science/);
  assert.match(items[items.length - 1], /^Crypto record →/);
  // history/disclosure/token facts de-emphasized, not deleted
  for (const fact of ["ERnmvq4trQicjf7w8bBEWBbthBJwubFP5gShfAcepump",
                      "6mTjRgytN55oxrE67MyYXDd7oeNBbgpGFP6Z8QP9pump",
                      "renamed from @WIPOperator to @ApexVoidX on December 3, 2026",
                      "meme coins have no utility",
                      "let fade out by the creator's decision on December 16, 2026",
                      "9ZwDsyEB", "DBRs5LZJ"]) {
    assert.ok(home.includes(fact), `preserved: ${fact}`);
  }
});

test("exact design preserved: hero assets and design stylesheets still referenced", () => {
  for (const ref of ['src="cover-gem.jpg"', 'src="word-only.png"',
                     'href="assets/console.css"', 'href="assets/merged-preview.css"',
                     'href="assets/p0-identity.css"', 'class="design-hero"',
                     "Everything has a limit."]) {
    assert.ok(home.includes(ref), ref);
  }
  // p0 css layers after the design css, never replaces it
  assert.ok(home.indexOf("merged-preview.css") < home.indexOf("p0-identity.css"));
  assert.ok(intel.indexOf("intelligence.css") < intel.indexOf("p0-identity.css"));
});

test("accessibility basics: one h1, no heading-level skips, alt/aria, touch targets", () => {
  for (const [name, html] of [["home", home], ["intel", intel]]) {
    const levels = [...html.matchAll(/<h([1-6])\b/g)].map((x) => Number(x[1]));
    assert.strictEqual(levels.filter((l) => l === 1).length, 1, `${name} one h1`);
    for (let i = 1; i < levels.length; i++) {
      assert.ok(levels[i] <= levels[i - 1] + 1, `${name} heading skip h${levels[i - 1]}->h${levels[i]}`);
    }
    assert.match(html, /class="skip-link" href="#content"/);
    assert.match(html, /<html lang="en">/);
    for (const img of html.matchAll(/<img\b[^>]*>/g)) {
      assert.match(img[0], /alt="/, `${name} img alt: ${img[0].slice(0, 80)}`);
    }
  }
  assert.match(css, /min-height:44px/);
  const merged = fs.readFileSync(path.join(root, "site/assets/merged-preview.css"), "utf8");
  assert.match(merged, /:focus-visible\{outline:3px/);
});

test("SEO: canonical, meta/OG, JSON-LD without false claims, sitemap targets exist", () => {
  assert.match(home, /<link rel="canonical" href="https:\/\/tjforstner-web\.github\.io\/oddity-console\/">/);
  assert.match(intel, /<link rel="canonical" href="https:\/\/tjforstner-web\.github\.io\/oddity-console\/intelligence\/">/);
  assert.match(home, /property="og:title"/);
  assert.match(home, /name="description"/);
  const ld = home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "JSON-LD present");
  const data = JSON.parse(ld[1]);
  assert.strictEqual(data["@type"], "WebSite");
  assert.strictEqual(data.name, "ApexVoidX");
  assert.match(data.description, /Accuracy is unproven/);
  assert.doesNotMatch(JSON.stringify(data), /4\.5|best|leading|#1|guarantee/i);
  for (const m of sitemap.matchAll(/<loc>https:\/\/tjforstner-web\.github\.io\/oddity-console\/(.*?)<\/loc>/g)) {
    const target = m[1] ? path.join(root, "site", m[1], "index.html") : path.join(root, "site/index.html");
    assert.ok(fs.existsSync(target), `sitemap ${m[1] || "/"}`);
  }
  assert.ok(sitemap.includes("oddity-console/intelligence/</loc>"));
});

test("preflight: root links directly to crypto record in one click", () => {
  const links = [...home.matchAll(/<a href="#merged-story">Crypto record →<\/a>/g)];
  assert.ok(links.length >= 2, "status strip + domains direct links");
  assert.ok(ids(home).has("merged-story"), "crypto record anchor exists on root");
  // Record was not moved (A28): /domains/crypto/ is a shell linking one
  // click back to this record, never a duplicate competing source.
  const shell = fs.readFileSync(path.join(root, "site/domains/crypto/index.html"), "utf8");
  assert.match(shell, /has not moved and is not duplicated here/);
  assert.ok(shell.includes('href="../../#merged-story"'));
  assert.ok(!shell.includes("ERnmvq4trQicjf7w8bBEWBbthBJwubFP5gShfAcepump"));
});

test("front door order: platform hero before main/status/crypto notice", () => {
  const hero = home.indexOf('class="design-hero"');
  const value = home.indexOf("ApexVoidX is a domain-independent intelligence platform");
  const main = home.indexOf('<main id="content"');
  const status = home.indexOf('class="status-strip"');
  const stillcomp = home.indexOf("$STILLCOMP has not launched");
  assert.ok(hero > -1 && hero < value && value < main && main < status, "hero identity precedes main/status");
  assert.ok(value < stillcomp, "platform identity precedes first $STILLCOMP notice in body copy");
  assert.doesNotMatch(home.slice(0, main), /\$STILLCOMP has not launched|DoublePenny story/i);
});

test("homepage Domains links to /domains/ shell; #domains section retained", () => {
  // A28 shell exists, so the homepage nav links to it (not a 404); the
  // in-page #domains section remains for disclosure/FAQ pointers.
  assert.ok(home.includes('<a href="domains/">Domains</a>'));
  assert.ok(ids(home).has("domains"));
  assert.ok(fs.existsSync(path.join(root, "site/domains/index.html")));
  assert.ok(fs.existsSync(path.join(root, "site/domains/crypto/index.html")));
  assert.ok(intel.includes('<a href="../#domains">Domains</a>'));
});

test("root title/meta/OG lead domain-independent, not crypto record", () => {
  assert.match(home, /<title>ApexVoidX — Oddity Intelligence Engine<\/title>/);
  const desc = home.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.match(desc, /^ApexVoidX is a domain-independent intelligence engine — not a crypto project\./);
  assert.match(desc, /Crypto is one supported domain, not its identity\.$/);
  assert.doesNotMatch(desc, /record for ApexVoidX|Oddity Console is the record/);
  for (const prop of ["og:title", "og:description", "twitter:title", "twitter:description"]) {
    assert.ok(home.includes(prop), prop);
  }
});

test("disclosure/FAQ pointer on root sections and static full pages", () => {
  const pointer = /Part of <a href="intelligence\/">ApexVoidX<\/a>, a domain-independent intelligence platform; crypto is <a href="(?:index\.html)?#domains">one supported domain<\/a>, not its identity\./g;
  assert.strictEqual((home.match(pointer) || []).length, 2, "root disclosure + FAQ sections");
  const staticPointer = /Part of <a href="index\.html">ApexVoidX<\/a>, a domain-independent intelligence platform \(<a href="intelligence\/">Intelligence<\/a>\); crypto is <a href="index\.html#domains">one supported domain<\/a>, not its identity\./g;
  for (const file of ["site/disclosure.html", "site/faq.html"]) {
    const html = fs.readFileSync(path.join(root, file), "utf8");
    assert.strictEqual((html.match(staticPointer) || []).length, 1, file);
    assert.match(html, /<meta name="description" content="Part of ApexVoidX, a domain-independent intelligence platform;/);
  }
});
