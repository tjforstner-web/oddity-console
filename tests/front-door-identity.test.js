/* Front-door identity milestone — static assertions (node --test).
   Hero identity, status strip, Intelligence/Vault/Scanner/System nav,
   worked example chain, Vault calibration/privacy, publication gate,
   crypto de-emphasis, disclosures preserved, a11y basics.
   No browser here: layout is verified separately (headless screenshots). */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const home = fs.readFileSync(path.join(root, "site/index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "site/assets/p0-identity.css"), "utf8");
const mergedCss = fs.readFileSync(path.join(root, "site/assets/merged-preview.css"), "utf8");
const consoleCss = fs.readFileSync(path.join(root, "site/assets/console.css"), "utf8");
const signals = JSON.parse(fs.readFileSync(path.join(root, "site/data/intelligence-signals.json"), "utf8"));

const hero = home.slice(home.indexOf('<div class="design-hero">'), home.indexOf('<main id="content"'));
const nav = home.match(/<nav class="primary-nav"[^>]*aria-label="Primary">([\s\S]*?)<\/nav>/)[1];
const strip = home.slice(home.indexOf('class="status-strip"'), home.indexOf('id="oddity-scanner-drawer"'));
const example = home.slice(home.indexOf('id="investigation"'), home.indexOf('id="discovery"'));
const vault = home.slice(home.indexOf('id="vault"'), home.indexOf('id="ledger"'));

test("hero identity: domain-independent platform, Oddity flagship, Discovery+Investigation", () => {
  assert.match(hero, /domain-independent intelligence platform/);
  assert.match(hero, /flagship, the <strong>Oddity Intelligence Engine<\/strong>/);
  assert.match(hero, /<strong>Discovery<\/strong> and <strong>Investigation<\/strong>/);
  assert.match(hero, /ODDITY INTELLIGENCE ENGINE · DISCOVERY \+ INVESTIGATION/);
  assert.match(hero, /Accuracy is unproven until locked assessments resolve/);
  // exact design assets preserved
  for (const ref of ['src="cover-gem.jpg"', 'src="word-only.png"', "Everything has a limit.", 'class="design-dna"']) {
    assert.ok(hero.includes(ref), ref);
  }
});

test("crypto is not in the hero; it is de-emphasized below the fold", () => {
  assert.doesNotMatch(hero, /crypto|token|STILLCOMP|DBLPENNY|CHOMP|solana|meme/i);
  const stripAt = home.indexOf('class="status-strip"');
  assert.ok(stripAt > home.indexOf('<main id="content"'), "status strip below hero");
  assert.ok(home.indexOf('id="domains"') > stripAt, "domains below strip");
  assert.ok(home.indexOf('id="merged-disclosure"') > home.indexOf('id="domains"'), "disclosure below domains");
});

test("status strip: 3.8/5 frozen, native learning unproven, Brier N=0, crypto one domain, gate", () => {
  assert.match(strip, /aria-label="Honest status"/);
  assert.match(strip, /Rating 3\.8\/5, frozen/);
  assert.match(strip, /Native learning is unproven/);
  assert.match(strip, /Resolved predictions: N=0/);
  assert.match(strip, /Brier score is unscored until locked predictions resolve/);
  assert.match(strip, /no measured accuracy is claimed yet/);
  assert.match(strip, /ApexVoidX is not a crypto project:<\/strong> crypto is one supported domain, not the identity/);
  assert.match(strip, /\$STILLCOMP has not launched; no contract exists/);
  assert.match(strip, /nothing auto-publishes; the owner must explicitly approve publication/);
  assert.doesNotMatch(home, /4\.5\/5 (achieved|reached|earned)/i);
});

test("nav is Intelligence/Vault/Scanner/System; dropdown wiring preserved", () => {
  const order = ["Intelligence", "Vault", "Scanner", "System"].map((l) => nav.indexOf(`>${l}<`));
  assert.ok(order.every((i) => i > -1), "all four present");
  assert.deepStrictEqual(order, [...order].sort((a, b) => a - b), "in order");
  assert.match(nav, /<a href="intelligence\/">Intelligence<\/a>/);
  assert.match(nav, /<a href="#vault">Vault<\/a>/);
  // Scanner is the existing drawer button, now visible, exactly once
  assert.strictEqual((home.match(/id="scanner-nav-button"/g) || []).length, 1);
  assert.match(nav, /id="scanner-nav-button" type="button" aria-expanded="false" aria-controls="oddity-scanner-drawer">Scanner<\/button>/);
  assert.doesNotMatch(nav, /id="scanner-nav-button"[^>]*hidden/);
  // System + Record + Lab use the existing .dd dropdown wiring
  for (const label of ["System", "Record", "Lab"]) {
    assert.match(nav, new RegExp(`class="dd[^"]*"><button type="button" aria-expanded="false" aria-haspopup="true">${label}</button>`), label);
  }
  for (const href of ["#discovery", "#investigation", "#ledger", "#self-score", "#domains",
                      "#merged-log", "#merged-story", "#merged-disclosure", "#merged-faq"]) {
    assert.ok(nav.includes(`href="${href}"`), href);
  }
  const mergedJs = fs.readFileSync(path.join(root, "site/assets/merged-preview.js"), "utf8");
  assert.match(mergedJs, /querySelectorAll\("\.dd"\)/);
  const consoleJs = fs.readFileSync(path.join(root, "site/assets/console.js"), "utf8");
  assert.match(consoleJs, /scannerButton\.addEventListener\("click"/);
  assert.match(consoleJs, /byId\("search-nav-button"\)/); // boot-required control kept
  assert.ok(home.includes('id="search-nav-button"'));
});

test("worked example: non-crypto chain claim->checks->contradictions/unknowns->grade->Vault->locked->self-score", () => {
  assert.match(example, /Illustrative example — hypothetical claim, invented sources/);
  assert.match(example, /not a real assessment, not a locked prediction, and not evidence of accuracy/);
  assert.match(example, /battery chemistry/i);
  assert.doesNotMatch(example, /bitcoin|token|mint|solana|crypto/i);
  const steps = ["1 · The claim", "2 · Cited checks — evidence for", "3 · Cited checks — evidence against",
                 "4 · Independent roots", "5 · Grade band", "6 · What remains unknown",
                 "7 · Locked for resolution", "8 · Filed to the Vault", "9 · Self-score when reality answers"];
  const at = steps.map((s) => example.indexOf(s));
  assert.ok(at.every((i) => i > -1), steps.filter((s, i) => at[i] < 0).join(","));
  assert.deepStrictEqual(at, [...at].sort((a, b) => a - b), "steps in order");
  assert.match(example, /2–98 scale/);
  assert.match(example, /deliberately <strong>not locked<\/strong>/);
  assert.match(example, /not filed<\/strong> — it is not a real record/);
  assert.match(example, /Illustrative examples never count toward it/);
  assert.match(example, /Brier score against its locked comparator/);
});

test("Vault calibration/privacy: local, not uploaded, export/import/reset, gate", () => {
  assert.match(vault, /local-first/);
  assert.match(vault, /local storage/);
  assert.match(vault, /no server copy/);
  assert.match(vault, /not uploaded/);
  assert.match(vault, /Export &amp; import/);
  assert.match(vault, /<h3>Reset<\/h3>/);
  assert.match(vault, /no account to delete/);
  assert.match(vault, /Calibration, honestly labelled/);
  assert.match(vault, /not<\/strong> the governed claim-prediction Brier score/);
  assert.match(vault, /learned weights are not applied to grades while scoring is frozen/);
  assert.match(vault, /nothing you save publishes itself/);
  assert.match(vault, /owner's explicit approval/);
});

test("publication gate visible in hero, strip, discovery and vault", () => {
  assert.match(hero, /Nothing auto-publishes/);
  assert.match(hero, /owner&rsquo;s explicit approval, every time/);
  assert.match(strip, /Publication gate/);
  const discovery = home.slice(home.indexOf('id="discovery"'), home.indexOf('id="vault"'));
  assert.match(discovery, /never publishes/);
  assert.match(discovery, /without the owner's explicit approval/);
});

test("disclosures/history preserved; only sig-001..003 public", () => {
  for (const fact of ["$STILLCOMP has not launched; no contract exists",
                      "$DBLPENNY and $CHOMP are meme coins on Solana",
                      "meme coins have no utility and you may lose your entire purchase",
                      "let fade out by the creator's decision on December 16, 2026",
                      "ERnmvq4trQicjf7w8bBEWBbthBJwubFP5gShfAcepump",
                      "6mTjRgytN55oxrE67MyYXDd7oeNBbgpGFP6Z8QP9pump"]) {
    assert.ok(home.includes(fact), fact);
  }
  const published = (signals.signals || signals).filter((s) => s.status === "published" || s.published === true);
  const ids = (signals.signals || signals).map((s) => s.id);
  assert.deepStrictEqual(ids, ["sig-001", "sig-002", "sig-003"]);
  assert.ok(published.length <= 3);
});

test("accessibility: landmarks, skip link, focus visible, reduced motion, phone rules", () => {
  assert.match(home, /<a class="skip-link" href="#content">Skip to content<\/a>/);
  assert.match(home, /<header class="site-header/);
  assert.match(home, /<nav class="primary-nav"[^>]*aria-label="Primary">/);
  assert.match(home, /<main id="content" tabindex="-1">/);
  assert.match(home, /<footer class="site-footer">/);
  assert.strictEqual((home.match(/<h1\b/g) || []).length, 1);
  assert.match(mergedCss, /:focus-visible\{outline:3px/);
  assert.match(mergedCss, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(consoleCss, /prefers-reduced-motion/);
  assert.match(css, /\.status-strip-list\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(min\(230px,100%\),1fr\)\)/);
  assert.match(css, /@media\(max-width:900px\)\{[^}]*\.nav-primary-button\{width:100%/s);
  assert.match(css, /\.nav-primary-button\{[^}]*min-height:44px/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.status-strip-list li/);
});
