/* A28 domain shell pages — static assertions (node --test).
   /domains/ + /domains/crypto/ are platform shells only: the homepage and
   the crypto record are not moved or duplicated; links go one click to the
   existing homepage/story/disclosure record. No deploy in this milestone.
   Layout is verified separately (headless screenshots). */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const home = fs.readFileSync(path.join(root, "site/index.html"), "utf8");
const domains = fs.readFileSync(path.join(root, "site/domains/index.html"), "utf8");
const crypto = fs.readFileSync(path.join(root, "site/domains/crypto/index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "site/assets/domains.css"), "utf8");
const sitemap = fs.readFileSync(path.join(root, "site/sitemap.xml"), "utf8");
const pages = [["domains", domains, "site/domains"], ["crypto", crypto, "site/domains/crypto"]];

test("meta: domain-independent identity, canonical, OG on both shells", () => {
  for (const [name, html, slug] of pages) {
    const desc = html.match(/<meta name="description" content="([^"]+)">/)[1];
    assert.match(desc, /domain-independent/, name);
    assert.match(desc, /not a crypto project|not its identity/, name);
    assert.ok(html.includes(`<link rel="canonical" href="https://tjforstner-web.github.io/oddity-console/${slug.replace("site/", "")}/">`), name);
    assert.match(html, /property="og:description" content="[^"]*Domain-independent/, name);
    assert.match(html, /property="og:image" content="https:\/\/tjforstner-web\.github\.io\/oddity-console\/cover-gem\.jpg"/, name);
    assert.doesNotMatch(html, /4\.5\/5 (achieved|reached|earned)/i, name);
  }
  assert.match(domains, /<title>Domains — ApexVoidX/);
  assert.match(crypto, /<title>Crypto domain — ApexVoidX/);
});

test("status strip on both: rating 3.8/5 frozen, N=0, gate, crypto de-emphasized", () => {
  for (const [name, html] of pages) {
    const strip = html.slice(html.indexOf('class="status-strip"'), html.indexOf('id="domains-table-title"') > -1 && name === "domains" ? html.indexOf('id="domains-table-title"') : html.indexOf('id="crypto-record-title"'));
    assert.match(strip, /aria-label="Honest status"/, name);
    assert.match(strip, /Rating 3\.8\/5, frozen/, name);
    assert.match(strip, /Resolved predictions: N=0/, name);
    assert.match(strip, /Brier score is unscored until locked predictions resolve/, name);
    assert.match(strip, /ApexVoidX is not a crypto project:<\/strong> crypto is one supported domain, not the identity/, name);
    assert.match(strip, /\$STILLCOMP has not launched; no contract exists/, name);
    assert.match(strip, /nothing auto-publishes; the owner must explicitly approve publication/, name);
  }
});

test("nav back to platform root + Intelligence on both shells", () => {
  assert.match(domains, /<a href="\.\.\/">Platform root<\/a>/);
  assert.match(domains, /<a href="\.\.\/intelligence\/">Intelligence<\/a>/);
  assert.match(domains, /<a href="\.\/" aria-current="page">Domains<\/a>/);
  assert.match(domains, /<a href="crypto\/">Crypto<\/a>/);
  assert.match(crypto, /<a href="\.\.\/\.\.\/">Platform root<\/a>/);
  assert.match(crypto, /<a href="\.\.\/\.\.\/intelligence\/">Intelligence<\/a>/);
  assert.match(crypto, /<a href="\.\.\/">Domains<\/a>/);
  assert.match(crypto, /<a href="\.\/" aria-current="page">Crypto<\/a>/);
  for (const [name, html] of pages) assert.match(html, /aria-label="Breadcrumb"/, name);
});

test("domains table: homepage order, crypto last as one supported domain", () => {
  assert.match(domains, /<table class="domains-table">/);
  assert.match(domains, /<caption>Domains and their records<\/caption>/);
  for (const col of ["Domain", "Status", "Record / entry"]) {
    assert.ok(domains.includes(`<th scope="col">${col}</th>`), col);
  }
  const rows = [...domains.matchAll(/<th scope="row">([^<]+)<\/th>/g)].map((m) => m[1]);
  assert.deepStrictEqual(rows, ["Science", "Health", "Economics &amp; money", "Technology",
    "Public affairs &amp; news", "History", "Products &amp; companies", "Crypto"]);
  // non-crypto domains are intended reach, not claimed competence
  assert.strictEqual((domains.match(/Intended domain; competence unproven/g) || []).length, 7);
  assert.match(domains, /Intended reach is not demonstrated competence/);
  const cryptoRow = domains.slice(domains.indexOf('<th scope="row">Crypto</th>'));
  assert.match(cryptoRow, /One supported domain among many, not the identity/);
  // one click from the table to the shell and the existing record sections
  assert.match(cryptoRow, /<a href="crypto\/">Crypto domain →<\/a>/);
  assert.match(cryptoRow, /<a href="\.\.\/#merged-story">Crypto record — story section →<\/a>/);
  assert.match(cryptoRow, /<a href="\.\.\/#merged-disclosure">Crypto record — disclosure section →<\/a>/);
});

test("crypto shell: one-click links to existing record, nothing duplicated", () => {
  for (const href of ["../../#merged-story", "../../#merged-disclosure", "../../story/",
                      "../../story.html", "../../disclosure/", "../../disclosure.html",
                      "../../#domains", "../../intelligence/"]) {
    assert.ok(crypto.includes(`href="${href}"`), href);
  }
  assert.match(crypto, /shell, not a second copy of the record/);
  assert.match(crypto, /has not moved and is not duplicated here/);
  assert.match(crypto, /remain the single source/);
  // record facts stay only in the existing record — no competing copy
  for (const fact of ["ERnmvq4trQicjf7w8bBEWBbthBJwubFP5gShfAcepump",
                      "6mTjRgytN55oxrE67MyYXDd7oeNBbgpGFP6Z8QP9pump",
                      "9ZwDsyEB", "DBRs5LZJ"]) {
    assert.ok(!crypto.includes(fact) && !domains.includes(fact), `not duplicated: ${fact}`);
    assert.ok(home.includes(fact), `still on homepage: ${fact}`);
  }
});

test("homepage not moved: hero, domains and crypto record anchors intact", () => {
  for (const ref of ['src="cover-gem.jpg"', 'src="word-only.png"', 'id="domains"',
                     'id="merged-story"', 'id="merged-disclosure"', "Everything has a limit."]) {
    assert.ok(home.includes(ref), ref);
  }
});

test("every shell link resolves to a real file; homepage fragments exist", () => {
  for (const [name, html, dir] of pages) {
    for (const m of html.matchAll(/<a href="([^"]+)"/g)) {
      const href = m[1];
      assert.ok(!/^https?:/.test(href), `${name} external link ${href}`);
      const [target, fragment] = href.split("#");
      const resolved = path.normalize(path.join(root, dir, target || "."));
      const file = target.endsWith("/") || target === "" || target === "./"
        ? path.join(resolved, "index.html") : resolved;
      assert.ok(fs.existsSync(file), `${name}: ${href} -> ${file}`);
      if (fragment) {
        assert.ok(fs.readFileSync(file, "utf8").includes(`id="${fragment}"`),
          `${name}: fragment #${fragment} in ${file}`);
      }
    }
  }
});

test("design assets preserved: existing CSS layered, shell CSS last, no scripts", () => {
  const order = (html, prefix) => ["console.css", "merged-preview.css", "p0-identity.css", "domains.css"]
    .map((f) => html.indexOf(`href="${prefix}assets/${f}"`));
  for (const [name, html, prefix] of [["domains", domains, "../"], ["crypto", crypto, "../../"]]) {
    const at = order(html, prefix);
    assert.ok(at.every((i) => i > -1), `${name} css refs`);
    assert.deepStrictEqual(at, [...at].sort((a, b) => a - b), `${name} css order`);
    assert.ok(html.includes(`href="${prefix}favicon.svg"`), name);
    // A45: 144px derivative of the same mark (displayed 44-48px);
    // the 760px mark.svg stays for the SSR pages. See a45 test.
    assert.ok(html.includes(`src="${prefix}media/mark-144.jpg"`), name);
    assert.doesNotMatch(html, /<script/, `${name} no scripts`);
    assert.doesNotMatch(html, / style="/, `${name} no inline styles`);
    assert.match(html, /script-src 'none'/, name);
  }
  // table cannot widen a phone page; touch targets and forced-colors kept
  assert.match(css, /\.domains-table-wrap\{overflow-x:auto;max-width:100%/);
  assert.match(css, /min-height:44px/);
  assert.match(css, /forced-colors:active/);
  assert.match(css, /#d9b56a/); // existing gold palette, not a redesign
});

test("accessibility basics: one h1 first, no heading skips, skip link, alt", () => {
  for (const [name, html] of pages) {
    const levels = [...html.matchAll(/<h([1-6])\b/g)].map((x) => Number(x[1]));
    assert.strictEqual(levels[0], 1, `${name} h1 first`);
    assert.strictEqual(levels.filter((l) => l === 1).length, 1, `${name} one h1`);
    for (let i = 1; i < levels.length; i++) {
      assert.ok(levels[i] <= levels[i - 1] + 1, `${name} heading skip`);
    }
    assert.match(html, /<html lang="en">/, name);
    assert.match(html, /class="skip-link" href="#content"/, name);
    for (const img of html.matchAll(/<img\b[^>]*>/g)) assert.match(img[0], /alt="/, name);
  }
});

test("sitemap lists both shells and targets exist", () => {
  for (const slug of ["domains/", "domains/crypto/"]) {
    assert.ok(sitemap.includes(`oddity-console/${slug}</loc>`), slug);
    assert.ok(fs.existsSync(path.join(root, "site", slug, "index.html")), slug);
  }
});
