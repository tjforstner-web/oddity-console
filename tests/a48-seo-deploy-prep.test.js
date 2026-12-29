/* A48 SEO final audit pins + morning deploy-prep currency (node --test).
   Scope: root / intelligence / domains / domains-crypto source pages only.
   Domain-independent identity, no crypto-first framing outside the crypto
   shell itself; no deploy, no publish, rating 3.8/5, grader untouched. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const BASE = "https://tjforstner-web.github.io/oddity-console";
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const PAGES = [
  ["root", "site/index.html", BASE + "/"],
  ["intelligence", "site/intelligence/index.html", BASE + "/intelligence/"],
  ["domains", "site/domains/index.html", BASE + "/domains/"],
  ["crypto", "site/domains/crypto/index.html", BASE + "/domains/crypto/"],
];
const meta = (html, attr, name) => {
  const m = html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]+)"`));
  return m && m[1];
};

test("A48 SEO: unique titles/descriptions, length-bounded, domain-independent", () => {
  const titles = new Set(), descs = new Set();
  for (const [name, file] of PAGES) {
    const html = read(file);
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    const desc = meta(html, "name", "description");
    assert.ok(title.length >= 20 && title.length <= 60, `${name} title length ${title.length}`);
    // Root is 168: its pinned opening/closing identity sentences set the floor.
    assert.ok(desc.length >= 100 && desc.length <= 170, `${name} desc length ${desc.length}`);
    assert.match(desc, /domain-independent/i, name);
    assert.match(desc, /not a crypto project/i, name);
    titles.add(title); descs.add(desc);
    if (name !== "crypto") assert.doesNotMatch(title, /crypto/i, `${name} title not crypto-first`);
  }
  assert.strictEqual(titles.size, 4, "titles unique");
  assert.strictEqual(descs.size, 4, "descriptions unique");
  assert.match(read("site/intelligence/index.html"),
    /<title>Oddity Intelligence Engine \(Beta\) — ApexVoidX<\/title>/);
});

test("A48 SEO: canonical/robots/OG/Twitter complete and self-consistent", () => {
  for (const [name, file, url] of PAGES) {
    const html = read(file);
    assert.deepStrictEqual(
      [...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map((m) => m[1]),
      [url], `${name} single self-canonical`);
    assert.strictEqual(meta(html, "name", "robots"), "index,follow", name);
    assert.strictEqual(meta(html, "property", "og:url"), url, `${name} og:url = canonical`);
    assert.strictEqual(meta(html, "property", "og:type"), "website", name);
    assert.strictEqual(meta(html, "property", "og:site_name"), "ApexVoidX", name);
    assert.strictEqual(meta(html, "property", "og:locale"), "en_CA", name);
    assert.ok(meta(html, "property", "og:title"), name);
    assert.match(meta(html, "property", "og:description"), /[Dd]omain-independent/, name);
    // cover-gem.jpg verified 1808x946 JPEG in-tree (A48 `file` check).
    assert.strictEqual(meta(html, "property", "og:image"), BASE + "/cover-gem.jpg", name);
    assert.strictEqual(meta(html, "property", "og:image:type"), "image/jpeg", name);
    assert.strictEqual(meta(html, "property", "og:image:width"), "1808", name);
    assert.strictEqual(meta(html, "property", "og:image:height"), "946", name);
    assert.ok(meta(html, "property", "og:image:alt"), name);
    assert.strictEqual(meta(html, "name", "twitter:card"), "summary_large_image", name);
    assert.strictEqual(meta(html, "name", "twitter:site"), "@ApexVoidX", name);
    assert.strictEqual(meta(html, "name", "twitter:creator"), "@ApexVoidX", name);
    assert.ok(meta(html, "name", "twitter:title"), name);
    assert.ok(meta(html, "name", "twitter:description"), name);
    assert.strictEqual(meta(html, "name", "twitter:image"), BASE + "/cover-gem.jpg", name);
    assert.ok(meta(html, "name", "twitter:image:alt"), name);
    assert.doesNotMatch(html, /4\.5\/5 (achieved|reached|earned)/i, name);
  }
});

test("A48 SEO: valid WebSite JSON-LD on root; shells stay script-free", () => {
  // Domains shells are deliberately script-src 'none' / no-<script>
  // (A28/A37) and every inline block site-wide is CSP hash-pinned
  // (A37/A40/DS-11). A48 does not widen that envelope for marginal
  // WebPage schema: JSON-LD lives on the root only, hash-pinned there.
  const blocks = [...read("site/index.html")
    .matchAll(/application\/ld\+json">([^<]+)<\/script>/g)];
  assert.strictEqual(blocks.length, 1, "root one JSON-LD block");
  const ld = JSON.parse(blocks[0][1]); // throws if invalid
  assert.strictEqual(ld["@context"], "https://schema.org");
  assert.strictEqual(ld["@type"], "WebSite");
  assert.strictEqual(ld.name, "ApexVoidX");
  assert.strictEqual(ld.url, BASE + "/");
  assert.match(ld.description, /domain-independent/i);
  assert.strictEqual(ld.inLanguage, "en-CA");
  for (const file of ["site/domains/index.html", "site/domains/crypto/index.html"])
    assert.doesNotMatch(read(file), /<script[\s>]/, file + " no scripts (A28/A37)");
});

test("A48 SEO: sitemap/robots cover the four routes, nothing noindex listed", () => {
  const sitemap = read("site/sitemap.xml");
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  for (const [, , url] of PAGES) assert.ok(locs.includes(url), `sitemap ${url}`);
  assert.ok(!locs.some((l) => /scanner|research|updates/.test(l)), "noindex routes unlisted");
  const robots = read("site/robots.txt");
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.ok(robots.includes(`Sitemap: ${BASE}/sitemap.xml`));
});

test("A143 deploy prep: current to a8dd84b, checklist, go/no-go, steps, rollback, scans", () => {
  const doc = read("docs/architecture/MORNING-DEPLOY-PREP-2026-12-27.md");
  assert.match(doc, /updated A143 @ a8dd84b/);
  assert.match(doc, /a8dd84b1999c457f5e217d71064f2395a9889b5f/);
  // A143: prep measured at a8dd84b; the deploy go must name the exact
  // successor commit once the integrator fills the placeholder.
  // Placeholder unfilled = gate closed; a go naming only the measured
  // base (or the prior snapshot) does not cover the successor, and
  // silence is never a go (placeholder pin mutation-checked A93).
  assert.match(doc, /<SUCCESSOR-COMMIT \u2014 integrator fills>/);
  assert.match(doc, /Until the integrator\s*\n?\s*fills that placeholder with the exact successor hash, this gate\s*\n?\s*is closed/);
  assert.match(doc, /\*\*`a8dd84b`\*\*/);
  assert.match(doc, /Go naming exact successor commit `<SUCCESSOR-COMMIT \u2014 integrator fills>`/);
  assert.match(doc, /a go naming only `a8dd84b` or only `ceee14e` or only `9237c01` or only `39251db` or only `a6a8155` or only `363841e` or only `31cb216` or only `f4a810a` or only `206f766` or only `aecc76c` or only `b5af5f3` or only `4e6a5ab` or only `3612fb8` or only `f4ff545` or only `43a91a7` or only `1acb18b` or only `700d1ca` or only `71b511e` or only `966fdf9` or only `63b8941` or only `9780eac` or only `5cd650b` or only `e1c5bd8` or only `3f641cd`\s*\n?\s*or only `78461ad` or only `9454ad1` or only `200bbeb` does not cover/);
  assert.match(doc, /1690\/1690/);
  assert.match(doc, /1672\/1672 at\s*\n?\s*`ceee14e` \+ 10 A142 \+ 8 B68/);
  assert.match(doc, /433 commits ahead; 397 files changed,\s*\n?\s*\+144,525\/\u2212277/);
  // A141/A142/B68 summaries: A142 pins inline text
  // semantics in the release gate (static only, values never
  // echoed, zero defects, zero known-legacy pins);
  // B68 competitive-benchmark validator + synthetic dry run,
  // never VERIFIED/superiority/rating change, labels only.
  assert.match(doc, /A141\/A142\/B68 on top of A139\/A140\/B67 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 3199\s*\n?\s*elements, 82 em\/strong, 20 b\/i\/u\/s\/small, 13 code,/);
  assert.match(doc, /1 blockquote, 1 q, 8 wbr, 0 time, 0 abbr, 0 address,/);
  assert.match(doc, /html lang 21\/21, 2 hidden/);
  assert.match(doc, /32 fail-closed rules\s*\n?\s*covering time datetime grammar and text coherence,/);
  assert.match(doc, /page\+rule\+counts only, text, datetime\/cite\/lang\s*\n?\s*values, titles and attribute values are never echoed\./);
  assert.match(doc, /Zero defects and zero known-legacy pins; everything/);
  assert.match(doc, /pass \(checklist item 57\)\. Static only: no DOM is/);
  assert.match(doc, /announcement and physical-device behaviour \(A8\) are\s*\n?\s*unverified/);
  assert.match(doc, /synthetic\s*\n?\s*competitive-benchmark head-to-head dry-run validator/);
  assert.match(doc, /identical across every system and the scoring/);
  assert.match(doc, /blind scoring by at least 2 independent\s*\n?\s*scorers with a distinct adjudicator and kappa at\s*\n?\s*least 0\.60/);
  assert.match(doc, /same-model or synthetic-persona scoring\s*\n?\s*blocks, selective exclusion of tasks or comparators\s*\n?\s*is refused/);
  assert.match(doc, /weakened bars are refused even\s*\n?\s*resealed\/re-anchored, and a comparator ahead is\s*\n?\s*reported honestly as comparator-ahead-synthetic/);
  assert.match(doc, /comparator\s*\n?\s*names Hermes\/Letta\/Perplexity\/Elicit are labels only,\s*\n?\s*never measurements of any real product;/);
  assert.match(doc, /hand-verified margins 9\/7\/8\/10, minimum 7 vs\s*\n?\s*required 6, 54\/54 scenarios/);
  assert.match(doc, /best verdict is\s*\n?\s*SYNTHETIC-ONLY — it can never yield VERIFIED,\s*\n?\s*proven superiority, a Gate B pass or a rating\s*\n?\s*change/);
  assert.match(doc, /real state is BLOCKED with no real\s*\n?\s*head-to-head run, labellers 0\/2/);
  assert.match(doc, /Nothing was run, contacted,\s*\n?\s*spent or anchored; cohort 51\/60, queue 66,\s*\n?\s*labellers unsecured, resolved N=0 \(checklist\s*\n?\s*item 58\)\. Integrated suite \*\*1690\/1690\*\*/);
  // A139/A140/B67 summaries: A140 pins link-text/anchor
  // semantics in the release gate (static only, values never
  // echoed, 137 defects pinned known-legacy marker-scoped);
  // B67 rating-reassessment validator + synthetic dry run,
  // never VERIFIED/plain 4.5/rating change, B19 unapproved.
  assert.match(doc, /A139\/A140\/B67 on top of A137\/A138\/B66 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 3199\s*\n?\s*elements, 379 anchors \(0 without href\), 0 areas, 379/);
  assert.match(doc, /links all judged and all named, 21 with `aria-label`,/);
  assert.match(doc, /124 `target=_blank` of which 16\s*\n?\s*warned, 12 skip links, same-href multiple-names/);
  assert.match(doc, /25 fail-closed rules covering\s*\n?\s*unnamed\/image-only-unnamed links, generic\/symbol-only\//);
  assert.match(doc, /only, link text, accessible names, hrefs and\s*\n?\s*attribute values are never echoed\./);
  assert.match(doc, /Exactly 137\s*\n?\s*defects, all pinned known-legacy marker-scoped:/);
  assert.match(doc, /`target-blank-without-warning` 108 across eleven/);
  assert.match(doc, /`duplicate-link-name-different-href` 26 extra/);
  assert.match(doc, /`label-in-name-mismatch` 3 \(the home pinned-post link/);
  assert.match(doc, /pass \(checklist item 55\)\. Static only: no DOM is/);
  assert.match(doc, /link-list announcement, voice-control targeting and\s*\n?\s*physical-device behaviour \(A8\) are unverified/);
  assert.match(doc, /synthetic rating-reassessment dry-run combiner\s*\n?\s*validator/);
  assert.match(doc, /4\.0 by either path — Path A completed/);
  assert.match(doc, /Path B at least 20\s*\n?\s*eligible resolved predictions with Brier strictly/);
  assert.match(doc, /every B19 G2-G7 leg \(replication, at least 50/);
  assert.match(doc, /non-compensatorily with supported tier =\s*\n?\s*min\(evidence\); sealed hashes\/counts only/);
  assert.match(doc, /counts alone\s*\n?\s*never pass, synthetic\/mixed\/operator-coded evidence/);
  assert.match(doc, /weakened bars are refused even\s*\n?\s*resealed\/re-anchored, selective exclusion is/);
  assert.match(doc, /hand-verified margins 9\/12 vs required 6,\s*\n?\s*Brier diff 0\.0080, kappa 0\.6806, 61\/61 scenarios/);
  assert.match(doc, /best tier is 4\.5-proposed-synthetic — B19\s*\n?\s*criteria are proposed, not owner-approved/);
  assert.match(doc, /yield VERIFIED, a plain 4\.5, a Gate B\s*\n?\s*pass or a rating change/);
  assert.match(doc, /real state evaluates\s*\n?\s*tier 3\.8 with all eight legs blocked and named/);
  assert.match(doc, /Nothing was approved, resolved,\s*\n?\s*labelled or anchored; cohort 51\/60, queue 60,\s*\n?\s*labellers unsecured, resolved N=0 \(checklist\s*\n?\s*item 56\)\. Integrated suite \*\*1672\/1672\*\*/);
  // A137/A138/B66 summaries: A138 pins landmark/navigation
  // semantics in the release gate (static only, values never
  // echoed, 10 defects pinned known-legacy marker-scoped);
  // B66 Gate A verdict validator + synthetic dry run,
  // never VERIFIED/Gate A pass/deploy authorization.
  assert.match(doc, /A137\/A138\/B66 on top of A135\/A136\/B65 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 3199\s*\n?\s*elements, 135 visible landmarks \(banner 20,/);
  assert.match(doc, /contentinfo 20, main 20, navigation 23, complementary\s*\n?\s*1, region 51, search 0, form 0\), 75 named \/ 60/);
  assert.match(doc, /33 fail-closed rules covering main\/banner\/contentinfo/);
  assert.match(doc, /page\+rule\+counts only, attribute values, ids, class\s*\n?\s*names and accessible names are never echoed\./);
  assert.match(doc, /Exactly 10 defects, all pinned known-legacy\s*\n?\s*marker-scoped: the seven compiled legacy directory/);
  assert.match(doc, /\(`skip-target-not-main` 7; compiled React SSR output/);
  assert.match(doc, /\(`landmark-empty` 3: main plus two navigation/);
  assert.match(doc, /pass \(checklist item 53\)\. Static only: no DOM is/);
  assert.match(doc, /screen-reader announcement and physical-device\s*\n?\s*behaviour \(A8\) are unverified/);
  assert.match(doc, /synthetic Gate A verdict-computation dry-run\s*\n?\s*validator/);
  assert.match(doc, /eleven legs combine non-compensatorily —\s*\n?\s*five evidence legs \(release-audit\/suite, front-door/);
  assert.match(doc, /six named owner-decision legs\s*\n?\s*\(A6, A7, A8, A59, remote-confirm, deploy go\/no-go\)/);
  assert.match(doc, /any leg FAIL yields FAIL\/BLOCKED, no failure\s*\n?\s*but any leg BLOCKED yields CONDITIONAL FAIL naming/);
  assert.match(doc, /counts alone never pass,\s*\n?\s*weakened bars are refused even resealed, partitions/);
  assert.match(doc, /hand-verified full-pass suite 1630 \+ 0 = 1630,\s*\n?\s*release audit 24 checks 0 findings, 12 known-legacy/);
  assert.match(doc, /owner legs 6\/6 approvals, 74\/74 scenarios/);
  assert.match(doc, /best\s*\n?\s*verdict is SYNTHETIC-ALL-LEGS-MET — verified,\s*\n?\s*gatePass, ratingChange and deployAuthorized are\s*\n?\s*pinned false/);
  assert.match(doc, /yield VERIFIED, a\s*\n?\s*Gate A pass, a rating change or a deploy go/);
  assert.match(doc, /real state evaluates CONDITIONAL FAIL with no\s*\n?\s*failed leg and all eleven legs blocked and named/);
  assert.match(doc, /Nothing was decided, anchored or deployed;\s*\n?\s*cohort 51\/60, queue 60, labellers unsecured,\s*\n?\s*resolved N=0 \(checklist item 54\)\. Integrated suite\s*\n?\s*\*\*1651\/1651\*\*/);
  // A135/A136/B65 summaries: A136 pins inline SVG semantics
  // in the release gate (static only, values never echoed,
  // zero defects, zero known-legacy pins);
  // B65 Gate B verdict validator + synthetic dry run,
  // never VERIFIED/Gate B pass.
  assert.match(doc, /A135\/A136\/B65 on top of A133\/A134\/B64 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 3199\s*\n?\s*elements, 49 svg roots \(0 nested\), 151 svg elements,/);
  assert.match(doc, /49 decorative roots all `aria-hidden="true"`, 0 named/);
  assert.match(doc, /49 viewBoxes \(all valid\), 96 width\/height attributes,/);
  assert.match(doc, /33 fail-closed rules covering root naming/);
  assert.match(doc, /page\+rule\+counts only, attribute values, ids and\s*\n?\s*title text are never echoed\./);
  assert.match(doc, /Zero defects and zero\s*\n?\s*known-legacy pins: the compiled lucide icons and the/);
  assert.match(doc, /mutation-tested only \(checklist item 51\)\./);
  assert.match(doc, /screen-reader announcement and physical-device\s*\n?\s*behaviour \(A8\) are unverified/);
  assert.match(doc, /synthetic\s*\n?\s*Gate B verdict-computation dry-run validator/);
  assert.match(doc, /five\s*\n?\s*sealed evidence legs \(cohort arm vs fixed\+sham with/);
  assert.match(doc, /non-compensatorily, so any leg missing, failed or\s*\n?\s*blocked yields FAIL\/BLOCKED naming the legs/);
  assert.match(doc, /counts alone never pass, weakened\s*\n?\s*bars are refused even resealed\/re-anchored,/);
  assert.match(doc, /hand-verified full-pass margins 9\/12 vs\s*\n?\s*required 6, kappa 0\.6806, resolved 52 with Brier/);
  assert.match(doc, /0\.1700 vs 0\.1780 and log-loss 0\.5130 vs 0\.5363,\s*\n?\s*48\/48 scenarios/);
  assert.match(doc, /best verdict is\s*\n?\s*SYNTHETIC-ALL-LEGS-MET — verified, gatePass and\s*\n?\s*ratingChange are pinned false/);
  assert.match(doc, /yield VERIFIED, a Gate B pass or a rating change/);
  assert.match(doc, /real state evaluates FAIL\/BLOCKED with all five\s*\n?\s*legs blocked and named/);
  assert.match(doc, /Nothing was resolved, labelled or anchored; cohort\s*\n?\s*51\/60, queue 60, labellers unsecured, resolved\s*\n?\s*N=0 \(checklist item 52\)\. Integrated suite\s*\n?\s*\*\*1630\/1630\*\*/);
  // A133/A134/B64 summaries: A134 pins disclosure/dialog semantics
  // in the release gate (static only, values never echoed,
  // 1 defect pinned known-legacy marker-scoped);
  // B64 labeller return validator + synthetic dry run,
  // never VERIFIED/labellers secured.
  assert.match(doc, /A133\/A134\/B64 on top of A131\/A132\/B63 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 3199\s*\n?\s*elements, 12 details, 12 summaries, 1 dialog, 0\s*\n?\s*popovers, 1 open details,/);
  assert.match(doc, /27 fail-closed\s*\n?\s*rules covering summary parent\/presence\/multiplicity\//);
  assert.match(doc, /page\+rule\+counts only, attribute values, ids and\s*\n?\s*label text are never echoed\./);
  assert.match(doc, /Exactly 1 defect,\s*\n?\s*pinned known-legacy marker-scoped to the research/);
  assert.match(doc, /sheet `<dialog>` is empty in static markup\s*\n?\s*\(`dialog-empty` 1\)/);
  assert.match(doc, /owner\s*\n?\s*cleanup with its CACHE_VERSION bump, not changed\s*\n?\s*here, never hand-edited around \(checklist\s*\n?\s*item 49\)/);
  assert.match(doc, /screen-reader announcement and physical-device\s*\n?\s*behaviour \(A8\) are unverified/);
  assert.match(doc, /synthetic\s*\n?\s*labeller label-return\/kappa-sealing\/adjudication\s*\n?\s*dry-run validator/);
  assert.match(doc, /sealed manifest carries hashes\/\s*\n?\s*counts only/);
  assert.match(doc, /labels are sealed before\s*\n?\s*kappa, the kappa seal binds both submission hashes/);
  assert.match(doc, /inflated kappa\s*\n?\s*or an n folding in abstentions is refused even\s*\n?\s*resealed/);
  assert.match(doc, /abstentions are excluded from\s*\n?\s*kappa n, accounted per labeller and as single- and\s*\n?\s*both-abstain, and never guessed/);
  assert.match(doc, /adjudication binds the\s*\n?\s*kappa hash, starts only after the kappa seal/);
  assert.match(doc, /hand-verified kappa 211\/310 = 0\.6806 \(n=54, agree\s*\n?\s*43\), abstentions L1=5 L2=4 single=3 both=3,/);
  assert.match(doc, /partition 60 = 43 agreed \+ 13 adjudicated \+\s*\n?\s*4 unresolved-abstain, 43\/43 scenarios/);
  assert.match(doc, /best\s*\n?\s*verdict is SYNTHETIC-ONLY — verified,\s*\n?\s*independenceProven, labellersSecured, gatePass and\s*\n?\s*ratingChange are pinned false/);
  assert.match(doc, /yield VERIFIED, secured labellers, proven\s*\n?\s*independence, a Gate B pass or a rating change/);
  assert.match(doc, /No real labels\s*\n?\s*exist and nobody was contacted; cohort\s*\n?\s*51\/60, queue 60, labellers unsecured, resolved\s*\n?\s*N=0 \(checklist item 50\)\. Integrated suite\s*\n?\s*\*\*1608\/1608\*\*/);
  // A131/A132/B63 summaries: A132 pins list semantics
  // in the release gate (static only, values never echoed,
  // 1 defect pinned known-legacy marker-scoped);
  // B63 labeller distribution validator + synthetic dry run,
  // never VERIFIED/labellers secured.
  assert.match(doc, /A131\/A132\/B63 on top of A129\/A130\/B62 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 3199\s*\n?\s*elements, 23 lists \(16 ul, 2 ol, 0 menu, 5 dl\), 78/);
  assert.match(doc, /items, 35 terms, 35 definitions, 35 dl groups, 0\s*\n?\s*nested lists,/);
  assert.match(doc, /22 fail-closed\s*\n?\s*rules covering li\/dt\/dd parents,/);
  assert.match(doc, /only, attribute values, ids and item text are never\s*\n?\s*echoed\./);
  assert.match(doc, /Exactly 1 defect, pinned known-legacy\s*\n?\s*marker-scoped to the research page:/);
  assert.match(doc, /`ul#search-results` is empty in static markup\s*\n?\s*\(`list-empty` 1\)/);
  assert.match(doc, /owner cleanup with its CACHE_VERSION bump, not\s*\n?\s*changed here, never hand-edited around \(checklist\s*\n?\s*item 47\)/);
  assert.match(doc, /screen-reader announcement of\s*\n?\s*item counts and levels and physical-device\s*\n?\s*behaviour \(A8\) are unverified/);
  assert.match(doc, /synthetic labeller\s*\n?\s*packet distribution\/receipt dry-run validator/);
  assert.match(doc, /sealed manifest carries hashes\/counts only/);
  assert.match(doc, /per-labeller blind\s*\n?\s*variants are recomputed from the recorded seed/);
  assert.match(doc, /overdue surfaces OVERDUE_ESCALATE_OWNER and never\s*\n?\s*auto-substitutes/);
  assert.match(doc, /replacement is allowed only\s*\n?\s*before any labels returned/);
  assert.match(doc, /dispatched 2 = returned 2 and dispatched 3 =\s*\n?\s*2 returned \+ 1 voided, 35\/35 scenarios/);
  assert.match(doc, /best\s*\n?\s*verdict is SYNTHETIC-ONLY — verified,\s*\n?\s*independenceProven, labellersSecured, gatePass and\s*\n?\s*ratingChange are pinned false/);
  assert.match(doc, /yield VERIFIED, secured labellers, proven\s*\n?\s*independence, a Gate B pass or a rating change/);
  assert.match(doc, /No real packet\s*\n?\s*was created and nobody was contacted; cohort\s*\n?\s*51\/60, queue 60, labellers unsecured, resolved\s*\n?\s*N=0 \(checklist item 48\)\. Integrated suite\s*\n?\s*\*\*1587\/1587\*\*/);
  // A129/A130/B62 summaries: A130 pins focus/tabindex semantics
  // in the release gate (static only, values never echoed,
  // 7 defects pinned known-legacy marker-scoped);
  // B62 resolution reporting validator + synthetic dry run,
  // never VERIFIED/published self-score.
  assert.match(doc, /A129\/A130\/B62 on top of A127\/A128\/B61 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 3199\s*\n?\s*elements, 7 tabindex attributes \(all -1: five/);
  assert.match(doc, /556 tabbable, 7\s*\n?\s*programmatic-focusable, 582 natively interactive,/);
  assert.match(doc, /12 skip links, 12 hidden attributes, 0 accesskey,/);
  assert.match(doc, /21 fail-closed\s*\n?\s*rules covering tabindex validity\/sign\/redundancy\//);
  assert.match(doc, /names, link text and hrefs are never echoed\./);
  assert.match(doc, /Exactly 7 defects, all pinned known-legacy\s*\n?\s*marker-scoped, one on each compiled legacy directory/);
  assert.match(doc, /with no tabindex \(`skip-link-target-not-focusable`\s*\n?\s*1 each\)/);
  assert.match(doc, /`tabindex="-1"` on the target,\s*\n?\s*or a `<main tabindex="-1">` as the five hand-written/);
  assert.match(doc, /owner cleanup at the\s*\n?\s*source\/rebuild, not changed here, never hand-edited/);
  assert.match(doc, /Static only: no DOM is built, JS-created/);
  assert.match(doc, /screen-reader announcement and physical-device\s*\n?\s*behaviour \(A8\) are unverified/);
  assert.match(doc, /synthetic resolution-reporting\s*\n?\s*dry-run validator/);
  assert.match(doc, /N=0 is unscored with null\s*\n?\s*metrics, never 0\.0/);
  assert.match(doc, /totalLocked = scored \+ void \+ tie \+ unresolved \+\s*\n?\s*missing-due is declared up front/);
  assert.match(doc, /cherry-picked subset, window, bucket\s*\n?\s*scheme or comparator rule is refused even resealed/);
  assert.match(doc, /comparator is paired on identical records and\s*\n?\s*a comparator win is reported as a comparator win/);
  assert.match(doc, /hash\) is mandatory and exact, and a missing or/);
  assert.match(doc, /partition 12 locked = 6 scored \+\s*\n?\s*1 void \+ 1 tie \+ 2 unresolved \+ 2 missing-due,/);
  assert.match(doc, /engine Brier 0\.348333, paired engine 0\.41 vs\s*\n?\s*comparator 0\.37 \(comparator wins,/);
  assert.match(doc, /ECE 0\.45, 33\/33\s*\n?\s*scenarios/);
  assert.match(doc, /best verdict is SYNTHETIC-ONLY —\s*\n?\s*verified, gatePass, ratingChange and\s*\n?\s*selfScorePublished are pinned false/);
  assert.match(doc, /yield VERIFIED, a published self-score, a\s*\n?\s*Gate B pass or a rating change/);
  assert.match(doc, /publishes,\s*\n?\s*resolves and scores nothing real/);
  assert.match(doc, /resolved N=0 \(checklist item 46\)\.\s*\n?\s*Integrated suite \*\*1562\/1562\*\*/);
  // A127/A128/B61 summaries: A128 pins table semantics
  // in the release gate (static only, values never echoed,
  // 8 defects pinned known-legacy marker-scoped);
  // B61 cohort arm-execution validator + synthetic dry run,
  // never VERIFIED/demonstrated learning.
  assert.match(doc, /A127\/A128\/B61 on top of A125\/A126\/B60 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 3199\s*\n?\s*elements, 2 tables \(both data, 0 layout\), 1 caption,/);
  assert.match(doc, /4 sections, 13 rows, 55 cells \(18 header\), 0 colgroups,/);
  assert.match(doc, /0 cols, 0 `headers` references, 11 scope attributes,/);
  assert.match(doc, /25 fail-closed rules/);
  assert.match(doc, /values, ids, captions and cell content are never echoed\./);
  assert.match(doc, /Exactly 8 defects, all pinned known-legacy marker-scoped/);
  assert.match(doc, /no caption and no aria\s*\n?\s*name \(`table-unnamed` 1\) and seven thead header cells/);
  assert.match(doc, /with no scope \(`header-scope-missing` 7\)/);
  assert.match(doc, /a caption and `scope="col"` on the seven header cells/);
  assert.match(doc, /owner cleanup with its cache-version bump and the\s*\n?\s*A124 attribute-count pins updated together/);
  assert.match(doc, /Static only: no DOM is built, JS-/);
  assert.match(doc, /screen-reader\s*\n?\s*announcement and physical-device behaviour \(A8\) are/);
  assert.match(doc, /synthetic cohort\s*\n?\s*arm-execution dry-run validator/);
  assert.match(doc, /strict hash-bound seal order \(case\s*\n?\s*list frozen, labels sealed, kappa computed, adjudication/);
  assert.match(doc, /identical\s*\n?\s*case-set hash, runner dispatch view label-blind/);
  assert.match(doc, /margins \+9\/\+12, effective bar 9\/9 met\s*\n?\s*exactly vs fixed, 25\/25 scenarios/);
  assert.match(doc, /kappa 0\.85, learning 51\/60 vs fixed 42\/60\s*\n?\s*vs sham 39\/60/);
  assert.match(doc, /best verdict is\s*\n?\s*SYNTHETIC-ONLY — verified, learningDemonstrated, gatePass/);
  assert.match(doc, /yield\s*\n?\s*VERIFIED, demonstrated learning, a Gate B pass or a/);
  assert.match(doc, /runs nothing on the real cohort/);
  assert.match(doc, /resolved N=0 \(checklist\s*\n?\s*item 44\)\. Integrated suite \*\*1538\/1538\*\*/);
  // A125/A126/B60 summaries: A126 pins ARIA semantics
  // in the release gate (static only, values never echoed,
  // 16 defects pinned known-legacy marker-scoped);
  // B60 appeal/correction validator + synthetic dry run,
  // never VERIFIED/real correction, appeal owner decisions.
  assert.match(doc, /A125\/A126\/B60 on top of A123\/A124\/B59 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 3199\s*\n?\s*elements, 262 aria attributes \(11 distinct\), 35 role/);
  assert.match(doc, /attributes \(6 distinct roles\), 70 IDREF\(S\) references/);
  assert.match(doc, /\(8 dangling\), 12 `aria-hidden="true"` elements,/);
  assert.match(doc, /26 live regions, 135 landmarks, 151 foreign/);
  assert.match(doc, /17 rules covering unknown aria attributes\/roles,/);
  assert.match(doc, /attribute values, ids and labels are never echoed\./);
  assert.match(doc, /Exactly 16 defects, all pinned known-legacy\s*\n?\s*marker-scoped: the seven compiled legacy pages each/);
  assert.match(doc, /carry one dangling `aria-controls` \(never\s*\n?\s*hand-edited\)/);
  assert.match(doc, /statically dangling `aria-labelledby` on its sheet/);
  assert.match(doc, /eight hand-written pages each carry one follow menu/);
  assert.match(doc, /with `role="menu"` whose links have no `menuitem`/);
  assert.match(doc, /owner cleanup with its cache-version\s*\n?\s*bump and the A124 attribute-count pins updated/);
  assert.match(doc, /Static only: no DOM is built, JS-set aria/);
  assert.match(doc, /screen-reader behaviour and physical-device\s*\n?\s*behaviour \(A8\) are unverified/);
  assert.match(doc, /resolution appeal\/correction\s*\n?\s*validator plus a synthetic dry run/);
  assert.match(doc, /outcome is derived from the sealed B59 determinations/);
  assert.match(doc, /abstention, unresolved disagreement or missing check\s*\n?\s*has no final outcome to appeal/);
  assert.match(doc, /only one of the two checkers has standing/);
  assert.match(doc, /grounds are limited to source-capture,/);
  assert.match(doc, /mere disagreement and new evidence alone are\s*\n?\s*not recognized/);
  assert.match(doc, /exactly one appeal\s*\n?\s*and one decision are accepted per record/);
  assert.match(doc, /uphold, correct append-only with the original\s*\n?\s*outcome preserved, or abstain finally/);
  assert.match(doc, /partition due 5 = 3\s*\n?\s*final-binary \+ 2 final void\/tie \+ 0 pending \+/);
  assert.match(doc, /gate N=3 synthetic, gate delta 0,/);
  assert.match(doc, /correction rate 1\/2 and uphold rate 1\/2, 47\/47/);
  assert.match(doc, /best verdict is SYNTHETIC-ONLY —\s*\n?\s*verified, resolved-real, gate-pass, rating-change/);
  assert.match(doc, /yield VERIFIED, a real resolution or\s*\n?\s*correction, a Gate B pass or a rating change;/);
  assert.match(doc, /whether appeals exist\s*\n?\s*for real resolutions, who has standing, the window/);
  assert.match(doc, /resolved N=0 \(checklist item 42\)\./);
  // A123/A124/B59 summaries: A124 pins attribute applicability
  // in the release gate (static only, values never echoed,
  // 6 inapplicable pinned known-legacy, compiled clean);
  // B59 adjudication validator + synthetic dry run, never
  // VERIFIED/real resolution, dual-checking owner decision.
  assert.match(doc, /A123\/A124\/B59 on top of A121\/A122\/B58 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 3199\s*\n?\s*elements, 4182 attributes \(67 distinct\), 2122/);
  assert.match(doc, /applicability-checked, 1721 global, 77 `data-\*`,/);
  assert.match(doc, /262 `aria-\*`, 0 `on\*`, 0 custom-element, 151 foreign/);
  assert.match(doc, /114 rules \(one\s*\n?\s*`<attribute>-inapplicable` rule per element-specific/);
  assert.match(doc, /113-attribute applicability table,/);
  assert.match(doc, /plus `unknown-attribute` fail-closed\), with input/);
  assert.match(doc, /type-state narrowing \(checked, image-state, file,/);
  assert.match(doc, /attribute values are never echoed\. Exactly 6/);
  assert.match(doc, /inapplicable attributes, all the A122-noted/);
  assert.match(doc, /`autocomplete="off"` on five buttons and one `pre`/);
  assert.match(doc, /pinned known-legacy\s*\n?\s*marker-scoped to the human-audit panel markup/);
  assert.match(doc, /owner cleanup with its cache-version bump, never\s*\n?\s*hand-edited around \(checklist item 39\)/);
  assert.match(doc, /compiled legacy pages are clean under these rules,/);
  assert.match(doc, /Static only: no DOM is built, JS-set attributes,/);
  assert.match(doc, /runtime\/physical-device behaviour \(A8\) are\s*\n?\s*unverified, and the applicability table is a/);
  assert.match(doc, /resolution adjudication validator plus a\s*\n?\s*synthetic dry run/);
  assert.match(doc, /two distinct checkers \(neither\s*\n?\s*locker nor grader\) seal determinations embedding an/);
  assert.match(doc, /identical outcomes seal by agreement/);
  assert.match(doc, /differing outcomes route to one blind adjudicator/);
  assert.match(doc, /blind to checker\s*\n?\s*identities, conclusions and grade\/comparator/);
  assert.match(doc, /deciding strictly after\s*\n?\s*both seals, free to differ from both checkers, with/);
  assert.match(doc, /abstain final and unresolved and a second\s*\n?\s*adjudication refused as adjudicator-shopping/);
  assert.match(doc, /partition due 5 = 2 agreed-binary \+\s*\n?\s*1 adjudicated-binary \+ 2 void\/tie \(1 agreed void \+/);
  assert.match(doc, /gate N=3 synthetic, agreement 3\/5, disagreement\s*\n?\s*2\/5, 39\/39 scenarios/);
  assert.match(doc, /best verdict is\s*\n?\s*SYNTHETIC-ONLY — verified, resolved-real, gate-pass,/);
  assert.match(doc, /yield VERIFIED, a real\s*\n?\s*resolution, a Gate B pass or a rating change;/);
  assert.match(doc, /agreement is not truth, identity and blindness\s*\n?\s*declarations are self-asserted, and whether/);
  assert.match(doc, /dual-checking is required for real resolutions\s*\n?\s*remains an owner decision/);
  assert.match(doc, /resolved N=0 \(checklist item 40\)\./);
  // A121/A122/B58 summaries: A122 pins form/input semantics in
  // the release gate (static only, no DOM, values never echoed,
  // known-legacy pinned 0, ignored autocomplete noted); B58
  // checker independence attestation validator + synthetic dry
  // run, never VERIFIED/proven independence.
  assert.match(doc, /A121\/A122\/B58 on top of A119\/A120\/B57 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 2 forms,\s*\n?\s*65 inputs \(8 effective types, 11 numeric, 5 file\)/);
  assert.match(doc, /12 selects \(50 options, 0 optgroups, 8 selected\)/);
  assert.match(doc, /17 textareas, 97 buttons, 91 labels, 0 fieldsets/);
  assert.match(doc, /94 controls \(20 form-owned\)/);
  assert.match(doc, /3 required, 2 disabled \(both buttons\), 1 readonly/);
  assert.match(doc, /18 autocomplete attributes \(all `off`\)/);
  assert.match(doc, /0 pattern attributes; 30 rules/);
  assert.match(doc, /label\/form\/list\/output\s*\n?\s*association resolution, duplicate names and checked/);
  assert.match(doc, /attribute values, ids and names are never echoed/);
  assert.match(doc, /known-legacy\s*\n?\s*pin set is empty — a future form\/input defect/);
  assert.match(doc, /never hand-edited around \(checklist item 37\)/);
  assert.match(doc, /`autocomplete="off"` on five buttons and one `pre`/);
  assert.match(doc, /noted not changed: general attribute applicability is/);
  assert.match(doc, /Static only: no DOM is built, JS-created/);
  assert.match(doc, /submission, autofill and\s*\n?\s*physical-device behaviour \(A8\) are unverified/);
  assert.match(doc, /resolution checker independence attestation\s*\n?\s*validator plus a synthetic dry run/);
  assert.match(doc, /outcome-blind attestation \(strict field allowlists,/);
  assert.match(doc, /smuggled outcome\/passage\/URL fields refused\)/);
  assert.match(doc, /named role roster \(locker,\s*\n?\s*grader, claim author, owner, labellers/);
  assert.match(doc, /differs from every roster identity, missing role\s*\n?\s*refused\)/);
  assert.match(doc, /six declarations \(no financial interest, no\s*\n?\s*outcome knowledge, blind to grade\/comparator, no/);
  assert.match(doc, /disclosure exactly "none"\), attestation timing/);
  assert.match(doc, /strictly before the locked\s*\n?\s*deadline and before retrieval, validity covering/);
  assert.match(doc, /resolution within 180 days, and a canonical-JSON/);
  assert.match(doc, /B57 capture packet it cannot rescue if refused;/);
  assert.match(doc, /accepted exactly once, duplicate\/selective\/orphan\//);
  assert.match(doc, /partition due 5 = 3 binary \+ 2 void\/tie\s*\n?\s*\(1 void \+ 1 tie\) \+ 0 missing, gate N=3 synthetic,/);
  assert.match(doc, /prohibited identities 6 per attestation, 31\/31\s*\n?\s*scenarios/);
  assert.match(doc, /best verdict is SYNTHETIC-ONLY —\s*\n?\s*verified, independenceProven, gate-pass and/);
  assert.match(doc, /yield VERIFIED, proven independence, a Gate B pass/);
  assert.match(doc, /identity strings are\s*\n?\s*self-asserted, declarations and timestamps cannot/);
  assert.match(doc, /whether this standard is\s*\n?\s*required for real checks remains an owner decision/);
  assert.match(doc, /Nothing was resolved; cohort 51\/60, labellers/);
  assert.match(doc, /resolved N=0\s*\n?\s*\(checklist item 38\)\. Integrated suite/);
  // A119/A120/B57 summaries: A120 pins network surface in
  // the release gate (static only, nothing fetched, URLs/
  // origins never echoed, known-legacy pinned 0); B57
  // source-capture validator + synthetic dry run, never
  // VERIFIED/real resolution.
  assert.match(doc, /A119\/A120\/B57 on top of A117\/A118\/B56 \(re-verified A143\)/);
  assert.match(doc, /63 JS files\s*\n?\s*\(53 hand-written, 10 compiled\), 14 inline scripts/);
  assert.match(doc, /6 modules with an\s*\n?\s*API surface, 13 with URL literals, 16 pinned/);
  assert.match(doc, /API sites 15 \(fetch call\/member\/ref 4\/2\/1,/);
  assert.match(doc, /sw-register 3, service-worker-ref 5; XHR, XHR-open,/);
  assert.match(doc, /call-site targets same-origin 5, dynamic 2,/);
  assert.match(doc, /URL literals 95\s*\n?\s*\(allowlisted 13, other 65, pattern 8, scheme 9,/);
  assert.match(doc, /21 distinct origins \(6 allowlisted,/);
  assert.match(doc, /drift-checked against the pinned allowlist set,/);
  assert.match(doc, /credential URLs 0;/);
  assert.match(doc, /11 rules covering new API kinds\/modules, SW/);
  assert.match(doc, /URLs and origins are\s*\n?\s*never echoed and nothing is fetched/);
  assert.match(doc, /known-legacy pin set is empty/);
  assert.match(doc, /new-class finding, never hand-edited around\s*\n?\s*\(checklist item 35\)\. Static only:/);
  assert.match(doc, /runtime network behaviour\s*\n?\s*\(redirects, CORS, CSP enforcement, dynamic-target/);
  assert.match(doc, /resolution\s*\n?\s*source-capture provenance validator plus a/);
  assert.match(doc, /binds canonical URL, locator,\s*\n?\s*passage hash, retrieval timing and checker\/locker/);
  assert.match(doc, /credential-bearing or sensitive-parameter URLs,/);
  assert.match(doc, /checker-equals-locker where separation is required,/);
  assert.match(doc, /accepted packet counts exactly once,/);
  assert.match(doc, /partition due 5 = 3 binary \+ 2\s*\n?\s*void\/tie \(1 void \+ 1 tie\) \+ 0 missing, gate N=3/);
  assert.match(doc, /29\/29 scenarios/);
  assert.match(doc, /best verdict is\s*\n?\s*SYNTHETIC-ONLY \u2014 verified, resolved-real, gate-pass/);
  assert.match(doc, /completeness is not truth, identity/);
  assert.match(doc, /Nothing was resolved; cohort 51\/60,/);
  assert.match(doc, /resolved N=0\s*\n?\s*\(checklist item 36\)\. Integrated suite/);
  // A117/A118/B56 summaries: A118 pins browser-storage keys in
  // the release gate (static only, no storage read, key names/
  // values never echoed, known-legacy pinned 2); B56 resolution
  // executed-check runbook + synthetic dry run, never
  // VERIFIED/real resolution.
  assert.match(doc, /A117\/A118\/B56 on top of A115\/A116\/B55 \(re-verified A143\)/);
  assert.match(doc, /63 JS\s*\n?\s*files \(53 hand-written, 10 compiled\), 14 inline/);
  assert.match(doc, /27 modules with a\s*\n?\s*storage surface \(26 hand-written, 1 compiled\)/);
  assert.match(doc, /local sites 94 \(get 44, set 17, remove 4, ref 29\)/);
  assert.match(doc, /session sites 6 \(get 2, set 2, ref 2\), injected\s*\n?\s*sites 65 \(get 36, set 24, remove 5\), Cache Storage\s*\n?\s*sites 10/);
  assert.match(doc, /distinct keys local 32 \(21 base \+ 11 derived\)/);
  assert.match(doc, /227 key references \(13 derivation-pattern\), 76/);
  assert.match(doc, /dynamic-key access sites, 23 direct-write sites, 29/);
  assert.match(doc, /governed-helper calls, 12\s*\n?\s*quarantine regexes; 13 rules/);
  assert.match(doc, /key\s*\n?\s*names and stored values never echoed and no storage\s*\n?\s*is ever read/);
  assert.match(doc, /known-legacy pinned occurrences 2: the unversioned/);
  assert.match(doc, /stale-pin finding \(checklist item 33\)\. Static only:/);
  assert.match(doc, /no browser runs and no storage is read, key/);
  assert.match(doc, /runtime storage behaviour\s*\n?\s*\(quota, eviction, persistence, cross-tab races\)/);
  assert.match(doc, /resolution executed-check\s*\n?\s*operations runbook plus a synthetic dry-run/);
  assert.match(doc, /January 2027 deadline-due 11 = 7\s*\n?\s*documented \+ 3 flagged \+ 0 refused-undecided seeds/);
  assert.match(doc, /first executed check 2027-01-05\s*\n?\s*is the source-ineligible record \(never gate or/);
  assert.match(doc, /preview refuses resolution,/);
  assert.match(doc, /accepted exactly once,/);
  assert.match(doc, /missed check surfaces OVERDUE with the\s*\n?\s*gate claim blocked and is never auto-resolved/);
  assert.match(doc, /partition 11 = 5 gate binary \+ 3 flagged \+ 2/);
  assert.match(doc, /Brier 0\.228 vs comparator 0\.2425, all-scored 0\.23,/);
  assert.match(doc, /ECE 0\.32; 20\/20 scenarios/);
  assert.match(doc, /best verdict is\s*\n?\s*SYNTHETIC-ONLY \u2014 verified, resolved-real, gate-pass/);
  assert.match(doc, /never\s*\n?\s*yield VERIFIED, a real resolution, a Gate B pass or/);
  assert.match(doc, /Nothing was resolved; cohort 51\/60,/);
  assert.match(doc, /resolved N=0 \(checklist item 34\)\. Integrated suite/);
  // A115/A116/B55 summaries: A116 pins font-loading in the
  // release gate (static only, no fetch, pin empty, rendering
  // unverified); B55 synthetic learning dry run, never
  // VERIFIED/demonstrated learning.
  assert.match(doc, /A115\/A116\/B55 on top of A113\/A114\/B54 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 11 CSS files \(0 unloaded\),/);
  assert.match(doc, /47 stylesheet links \(40 local,/);
  assert.match(doc, /7 Google Fonts on the 7 compiled legacy pages, 21 families,/);
  assert.match(doc, /14 preconnects total\), 0 font preloads, 71 `@font-face`/);
  assert.match(doc, /7 families\), every src a local woff2 with a matching/);
  assert.match(doc, /resolving to the 23 shipped woff2 files \(684,212 bytes,/);
  assert.match(doc, /88 judged font stacks, all with a/);
  assert.match(doc, /generic fallback, 0 unresolved `var\(\)`, 18 referenced/);
  assert.match(doc, /CSP font-src self\/none\/google\s*\n?\s*9\/5\/7 and style-src self\/none\/google 13\/1\/7/);
  assert.match(doc, /32 rules\s*\n?\s*covering face identity\/display\/format\/src/);
  assert.match(doc, /earlier audits'\s*\n?\s*synthetic fixtures were aligned and no assertion was/);
  assert.match(doc, /No defect found, compiled legacy pages and/);
  assert.match(doc, /empty — a future font defect, including in a compiled/);
  assert.match(doc, /around \(checklist item 31\)\. Static only: no font or/);
  assert.match(doc, /stylesheet is fetched, Google Fonts liveness and returned/);
  assert.match(doc, /glyph\/table validity is not decoded, and rendering,/);
  assert.match(doc, /swap\/fallback timing and physical-device behaviour \(A8\)/);
  assert.match(doc, /synthetic learning-experiment\s*\n?\s*end-to-end dry run \(tool\/doc\/tests only, does not ship,/);
  assert.match(doc, /strict step order\s*\n?\s*\(verify-preregistration, check-frozen-baseline,/);
  assert.match(doc, /refusing post-hoc bar edits even resealed \(anchor hash\),/);
  assert.match(doc, /FAIL-DISCREPANCY showing both\s*\n?\s*numbers; hand-verified 40 sealed cases, learning 32\/40/);
  assert.match(doc, /\(0\.80\) vs fixed 24\/40 \(0\.60\) vs sham 22\/40 \(0\.55\),/);
  assert.match(doc, /margins \+8 vs fixed and \+10 vs sham, multiplicity/);
  assert.match(doc, /adjustment floor\(log2 4\) \+ 1 = 3 for effective margins/);
  assert.match(doc, /8\/8 \(fixed margin meets exactly; one extra prior attempt/);
  assert.match(doc, /24\/24 scenarios, harness\s*\n?\s*decision `reject` \/ `synthetic-bar-met-not-verified`/);
  assert.match(doc, /best verdict is SYNTHETIC-ONLY — verified,/);
  assert.match(doc, /learning-demonstrated and rating-change are pinned/);
  assert.match(doc, /never yield VERIFIED, demonstrated\s*\n?\s*learning, a Gate B pass or a rating change/);
  assert.match(doc, /must anchor externally \(A7\) before results exist/);
  assert.match(doc, /No\s*\n?\s*learning was demonstrated; cohort 51\/60, labellers/);
  assert.match(doc, /unsecured, nobody was contacted, resolved N=0\s*\n?\s*\(checklist item 32\)/);
  // A113/A114/B54 summaries: A114 pins PWA/manifest absence +
  // icon/theme state in the release gate (static only, site not
  // installable today, apple-meta x7 compiled pinned); B54
  // synthetic decorrelation dry run, never VERIFIED/independent.
  assert.match(doc, /A113\/A114\/B54 on top of A111\/A112\/B53 \(re-verified A143\)/);
  assert.match(doc, /manifest files 0, manifest links 0 on 0 pages, absence/);
  assert.match(doc, /pinned 1 \(never a silent pass\), CSP manifest-src 'none'/);
  assert.match(doc, /on 21\/21 pages, icon links 36 on 20 pages \(rel icon 28,/);
  assert.match(doc, /apple-touch 8, mask 0\) over 5 targets, 8 declared icon/);
  assert.match(doc, /sizes all matching actual pixels, apple-touch 8 all one/);
  assert.match(doc, /theme-color metas 12 on 12 pages with/);
  assert.match(doc, /2 values and minority 3 pinned hand-written pages,/);
  assert.match(doc, /icon-without-theme 8 \/ theme-without-icon 0, apple/);
  assert.match(doc, /58 rules covering/);
  assert.match(doc, /two fixture trees were aligned and no assertion was/);
  assert.match(doc, /apple-meta-without-icon x7, one on each compiled legacy/);
  assert.match(doc, /known-legacy pinned occurrences 7\)/);
  assert.match(doc, /compiled files are never hand-edited\s*\n?\s*\(checklist item 29\)/);
  assert.match(doc, /Static only: no browser ran, colour/);
  assert.match(doc, /installable as a PWA today/);
  assert.match(doc, /synthetic three-role decorrelation\s*\n?\s*measurement dry run \(tool\/doc\/tests only, does not/);
  assert.match(doc, /strict step order\s*\n?\s*\(verify-seals, actor separation, agreement\/kappa, error/);
  assert.match(doc, /FAIL-DISCREPANCY\s*\n?\s*showing both numbers; hand-verified mean raw agreement\s*\n?\s*106\/135, mean kappa 77\/135, error phi 0\.375, effective\s*\n?\s*votes 12\/7, verifier error 2\/10/);
  assert.match(doc, /Wilson interval\s*\n?\s*\[0\.0567, 0\.5098\], 15\/15 scenarios/);
  assert.match(doc, /CONDITIONAL-SYNTHETIC-ONLY with independent:false/);
  assert.match(doc, /best verdict is SYNTHETIC-ONLY/);
  assert.match(doc, /never yield VERIFIED, established independence, a/);
  assert.match(doc, /No real decorrelation\s*\n?\s*was measured; cohort 51\/60, labellers unsecured, nobody/);
  assert.match(doc, /was contacted, resolved N=0 \(checklist item 30\)/);
  // A111/A112/B53 summaries: A112 pins JS syntax/module-graph in
  // the release gate (parse-only, never executed, pin empty);
  // B53 synthetic reproduction dry run, never VERIFIED/B7 pass.
  assert.match(doc, /A111\/A112\/B53 on top of A109\/A110\/B52 \(re-verified A143\)/);
  assert.match(doc, /63 JS files, 2,347,843 bytes\s*\n?\s*\(53 classic-expected, 10 module-expected compiled hashed/);
  assert.match(doc, /compiled — never executed — under the goal they/);
  assert.match(doc, /12 static \+ 0 re-export \+\s*\n?\s*8 literal dynamic imports, all 20 specifiers local and/);
  assert.match(doc, /import\.meta 3, exported names 14, require\(\) calls 20,/);
  assert.match(doc, /vm\.SourceTextModule dependencySpecifiers for all 63/);
  assert.match(doc, /known-legacy pin set is\s*\n?\s*empty, so a future JS defect/);
  assert.match(doc, /Parse-only static checks: runtime\s*\n?\s*behaviour, JS-constructed specifiers beyond literal/);
  assert.match(doc, /browser\/physical execution are unverified\s*\n?\s*\(checklist item 27\)/);
  assert.match(doc, /synthetic\s*\n?\s*independent-reproduction dry run \(tool\/doc\/tests only,/);
  assert.match(doc, /strict step order\s*\n?\s*\(verify-seals, kappa pre-adjudication, arms vs/);
  assert.match(doc, /FAIL-DISCREPANCY showing both numbers; hand-verified\s*\n?\s*kappa 0\.85, arms 0\.80 vs fixed 0\.65\/sham 0\.60, Brier\s*\n?\s*0\.17 vs comparator 0\.178/);
  assert.match(doc, /best\s*\n?\s*verdict is SYNTHETIC-ARITHMETIC-MATCH-ONLY — verified,\s*\n?\s*B7-pass and rating-change are pinned false/);
  assert.match(doc, /never yield VERIFIED, a B7 pass, a Gate B pass or a\s*\n?\s*rating change\. B7 stays BLOCKED on evidence, cohort\s*\n?\s*51\/60, labellers and reproduction reviewer unsecured,/);
  assert.match(doc, /nobody was contacted, resolved N=0 \(checklist item 28\)/);
  // A109/A110/B52 summaries: A110 pins script/resource-loading in
  // the release gate (static markup only, render-blocking x7
  // compiled pinned, never hand-edited); B52 owner-decision
  // ledger, verdict BLOCKED, decides nothing.
  assert.match(doc, /A109\/A110\/B52 on top of A107\/A108\/B51 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 98 scripts\s*\n?\s*\(83 local src, 0 external, 14 inline executable, 1 inline/);
  assert.match(doc, /module 7, defer 48, async 7, nomodule 0, head/);
  assert.match(doc, /scripts 54, body classic 35, hints 45 \(15 preload,/);
  assert.match(doc, /16 modulepreload, 14 preconnect, 0 dns-prefetch\), CSP/);
  assert.match(doc, /hashes 15, inline hashed 14, 36 rules/);
  assert.match(doc, /one A96 fixture was\s*\n?\s*aligned and no assertion was weakened/);
  assert.match(doc, /render-blocking head script\s*\n?\s*x7, one on each compiled legacy SSR page/);
  assert.match(doc, /known-legacy pinned occurrences 7\)/);
  assert.match(doc, /compiled files are never\s*\n?\s*hand-edited \(checklist item 25\)/);
  assert.match(doc, /Static markup only:\s*\n?\s*JS-injected scripts\/hints, runtime import maps/);
  assert.match(doc, /load timing\/cache reuse\/browser\s*\n?\s*hash behaviour are unverified/);
  assert.match(doc, /owner-decision\s*\n?\s*deadline\/blocker ledger validator/);
  assert.match(doc, /canonical 14 items, 11 owner-only,\s*\n?\s*0 agent-unblocked, 3 time-bound, 14 open, 0 decided,/);
  assert.match(doc, /2 with a deadline, 12 explicitly with no deadline,/);
  assert.match(doc, /counts delegated whole to B51 \(partition/);
  assert.match(doc, /next deadline B37 strictly before\s*\n?\s*2027-01-18T15:00:00Z, seed deadlines 2027-02-28 \//);
  assert.match(doc, /bounds, not forecasts, no rate or probability\. Verdict\s*\n?\s*BLOCKED \(Gate A BLOCKED, Gate B FAIL\/BLOCKED\)/);
  assert.match(doc, /content\s*\n?\s*fields, decided-without-hash, registry drift and any\s*\n?\s*PASS claim are refused/);
  assert.match(doc, /all-decided\/all-clear\s*\n?\s*synthetic earns only COUNTS-CONSISTENT-ONLY, never a\s*\n?\s*pass/);
  assert.match(doc, /decides, resolves, labels and scores nothing,/);
  assert.match(doc, /decision hash proves shape\/timing only, nobody was\s*\n?\s*contacted, resolved N=0 \(checklist item 26\)/);
  // A107/A108/B51 summaries: A108 pins text encoding in the release
  // gate (byte-level only, missing-final-newline x18 pinned, compiled
  // never hand-edited); B51 unified Gate B counts-only cross-check,
  // FAIL/BLOCKED 7 blockers, all-clear earns COUNTS-CONSISTENT-ONLY.
  assert.match(doc, /A107\/A108\/B51 on top of A105\/A106\/B50 \(re-verified A143\)/);
  assert.match(doc, /112 text files, 4,066,778 bytes \(21 HTML,/);
  assert.match(doc, /44 binary files excluded by extension \(15 JPEG,/);
  assert.match(doc, /accounting for all 156 A92 files/);
  assert.match(doc, /valid UTF-8 with no BOM, no NUL\/control bytes and no/);
  assert.match(doc, /line endings 95 LF-only, 0 CRLF-only, 17 with no line/);
  assert.match(doc, /missing-final-newline in 18 files \(7 compiled legacy/);
  assert.match(doc, /known-legacy pinned occurrences 18\)/);
  assert.match(doc, /deliberate\s*\n?\s*decision with its re-pins \(checklist item 23\)/);
  assert.match(doc, /compiled files\s*\n?\s*are never hand-edited, one A96 fixture was aligned/);
  assert.match(doc, /Byte-level checks only: mojibake/);
  assert.match(doc, /rendering\/physical display are unverified/);
  assert.match(doc, /unified Gate B counts-only cross-check/);
  assert.match(doc, /B49 partition 74 = 64 documented \+ 5 flagged/);
  assert.match(doc, /protection derivation 54 \+ 6 - 3 = 57/);
  assert.match(doc, /separate and never summed, and any disagreement refuses the/);
  assert.match(doc, /Gate B stays FAIL\/BLOCKED with 7 named/);
  assert.match(doc, /synthetic all-clear earns only COUNTS-CONSISTENT-ONLY, never/);
  assert.match(doc, /counts cannot prove label correctness, resolution/);
  assert.match(doc, /resolves, labels and\s*\n?\s*scores nothing real, nobody was contacted, resolved N=0\s*\n?\s*\(checklist item 24\)/);
  // A105/A106/B50 summaries: A106 pins image/media in the release
  // gate (static header/structure only, pixel data never decoded,
  // two JPEG trailing-padding pins = owner trim decision); B50
  // cohort completion trigger counts-only, seals nothing real.
  assert.match(doc, /A105\/A106\/B50 on top of A103\/A104\/B49 \(re-verified A143\)/);
  assert.match(doc, /32 media files, 3,556,366 bytes \(15 JPEG,/);
  assert.match(doc, /11 SVG, 6 PNG; 0 GIF\/WebP\/ICO\/AVIF\/MP4\/WebM\)/);
  assert.match(doc, /magic-matched, header dimensions parsed 32\/32/);
  assert.match(doc, /8 embedded data:image payloads in SVG/);
  assert.match(doc, /referenced\/unreferenced 26\/6 per A92/);
  assert.match(doc, /nine fixture trees were upgraded/);
  assert.match(doc, /no assertion was weakened/);
  assert.match(doc, /space \(0x20\) padding after EOI/);
  assert.match(doc, /`images\/apexvoidx-avatar\.jpg` 2,764 bytes/);
  assert.match(doc, /`images\/stillcomp-avatar\.jpg` 3,848 bytes \(6,612 total,/);
  assert.match(doc, /known-legacy pinned occurrences 6612/);
  assert.match(doc, /deliberate owner decision \(checklist item 21\)/);
  assert.match(doc, /pixel\/scan data is never decoded/);
  assert.match(doc, /rendering\/colour\/animation\/physical display are unverified/);
  assert.match(doc, /cohort completion \+ sealing trigger readiness/);
  assert.match(doc, /cohort 51\/60 included, 3 excluded, queue 60, 9 more included/);
  assert.match(doc, /48-minimum met \(surplus 3, 50 days before the/);
  assert.match(doc, /earliest bound 2026-12-29/);
  assert.match(doc, /unconditional latest bound unbounded/);
  assert.match(doc, /no\s*\n?\s*inclusion rate estimated and no probability assigned/);
  assert.match(doc, /stop-at-60 is unconditional/);
  assert.match(doc, /any label class <8 or any subject share >60%/);
  assert.match(doc, /maxIncluded in \(60, 84\], never self-authorized/);
  assert.match(doc, /sealing does not clear DS-08/);
  assert.match(doc, /labellers remain unsecured \(owner-blocked\), nobody was/);
  assert.match(doc, /resolved N=0 \(checklist item 22\)/);
  // A103/A104/B49 summaries: A104 pins public JSON/data in the
  // release gate (static shape only, shape is not truth, liveness
  // never fetched, known-legacy pin empty); B49 unified Jan-Jun
  // operations calendar, resolves/scores nothing.
  assert.match(doc, /A103\/A104\/B49 on top of A101\/A102\/B48 \(re-verified A143\)/);
  assert.match(doc, /3 JSON files, all known, 315,778 bytes,/);
  assert.match(doc, /signals schemaVersion 2 with 3 records \(sig-001\u2013003, each/);
  assert.match(doc, /status-log schemaVersion 1 with 14 entries/);
  assert.match(doc, /13 milestones, 5 checklists \(45 items\),/);
  assert.match(doc, /52 list items, 8 conflicts, 5 differences/);
  assert.match(doc, /twin exact, known-legacy pin set empty; 19 rules/);
  assert.match(doc, /duplicate-key detection \(the `JSON\.parse` blind/);
  assert.match(doc, /unknown-file fail-closed, exact key sets/);
  assert.match(doc, /pre-existing signals check is preserved unweakened/);
  assert.match(doc, /Static shape only: shape is not truth/);
  assert.match(doc, /URL liveness is never fetched \(checklist\s*\n?\s*item 19\)/);
  assert.match(doc, /unified Jan\u2013Jun 2027 resolution operations\s*\n?\s*calendar/);
  assert.match(doc, /partition 74 = 64 documented \+/);
  assert.match(doc, /5 flagged \+ 4 refused-undecided seeds \+ 1 source-ineligible,/);
  assert.match(doc, /Option A monthly documented\s*\n?\s*7\/10\/11\/6\/13\/17, cumulative 7\/17\/28\/34\/47\/64/);
  assert.match(doc, /busiest due days 2027-03-17 \(5\)\s*\n?\s*and 2027-06-30 \(7\)/);
  assert.match(doc, /Readiness\s*\n?\s*arithmetic is not a gate pass, nothing is resolved early,/);
  assert.match(doc, /resolved N=0 \(checklist item 20\)/);
  // A101/A102/B48 summaries: A102 pins CSS in the release gate
  // (static tokenizer only, compiled bundles clean, pin empty);
  // B48 Apr-Jun readiness, resolves/scores nothing.
  assert.match(doc, /A101\/A102\/B48 on top of A99\/A100\/B47 \(re-verified A143\)/);
  assert.match(doc, /11 CSS files, 0 inline style blocks, 1844 blocks,/);
  assert.match(doc, /77 `url\(\)` refs all local\/resolving, 0 `@import`, 0 `@charset`,/);
  assert.match(doc, /compiled known-legacy pin set empty/);
  assert.match(doc, /both compiled bundles are\s*\n?\s*clean under its rules/);
  assert.match(doc, /values are not validated, JS-injected CSS is invisible/);
  assert.match(doc, /cascade\/computed-style\/browser rendering are unverified\s*\n?\s*\(checklist item 17\)/);
  assert.match(doc, /April\u2013June 2027 resolution\s*\n?\s*executed-check readiness refresh/);
  assert.match(doc, /Apr 6 \/ May 13 \/ Jun 17 = 36 documented/);
  assert.match(doc, /gate-countable records \(0 flagged, 0 refused-undecided seeds,/);
  assert.match(doc, /Option A cumulative\s*\n?\s*Jan\u2013Jun 2027 supply is 64 with gate20 buffer 8/);
  assert.match(doc, /20th due 2027-03-13 and gate50 buffer 14/);
  assert.match(doc, /due 2027-06-03, reconciling B40\/B47/);
  assert.match(doc, /readiness is not resolution, nothing is resolved\s*\n?\s*early, resolved N=0 \(checklist item 18\)/);
  // A99/A100/B47 summaries: A100 pins HTML structure in the release
  // gate (static tokenizer only, compiled legacy clean, pin empty);
  // B47 Feb-Mar readiness, resolves/scores nothing, decision clocks.
  assert.match(doc, /A99\/A100\/B47 on top of A97\/A98\/B46 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 3350 elements, 2 forms,/);
  assert.match(doc, /0 iframes, 685 interactive elements, known-legacy pin set/);
  assert.match(doc, /7 compiled legacy pages are structurally clean/);
  assert.match(doc, /new-class finding, never hand-edited around/);
  assert.match(doc, /Static tokenizer\s*\n?\s*only: the JS-built DOM is invisible/);
  assert.match(doc, /browser parsing,\s*\n?\s*layout and rendering are unverified \(checklist item 15\)/);
  assert.match(doc, /February\u2013March 2027 resolution executed-check\s*\n?\s*readiness refresh/);
  assert.match(doc, /Feb\+Mar deadline-due 26 = 21 documented \+ 2 flagged \+/);
  assert.match(doc, /3 refused-undecided seeds \+ 0 source-ineligible,/);
  assert.match(doc, /gate-countable today 21, due at measurement 0/);
  assert.match(doc, /on\/before 2027-03-17 is 28 with gate20 buffer 8/);
  assert.match(doc, /Supply arithmetic is not a gate pass, readiness\s*\n?\s*is not resolution, nothing is resolved early, resolved N=0/);
  assert.match(doc, /\(checklist item 16\)/);
  // A97/A98/B46 summaries: A98 pins structured-data/hreflang/robots-meta
  // in the release gate (static only, no schema added); B46 synthetic
  // January rehearsal, resolves/scores nothing real, B19 approval needed.
  assert.match(doc, /A97\/A98\/B46 on top of A95\/A96\/B45 \(re-verified A143\)/);
  assert.match(doc, /1 JSON-LD block on 1 page, 1 typed node \(root WebSite\),/);
  assert.match(doc, /pinned-noindex 0, hreflang links 0 on 0 pages, robots metas 6,/);
  assert.match(doc, /bot-specific 0, compiled-legacy JSON-LD\/hreflang\/robots-meta/);
  assert.match(doc, /no schema or hreflang was added/);
  assert.match(doc, /search-engine\/\s*\n?\s*rich-result treatment is unverified \(checklist item 13\)/);
  assert.match(doc, /synthetic-only January 2027 executed-check rehearsal/);
  assert.match(doc, /preview `resolvable:false`/);
  assert.match(doc, /flagged records resolved-but-not-/);
  assert.match(doc, /source-ineligible never countable,/);
  assert.match(doc, /void\/tie never gate N, B45 calibration handoff with/);
  assert.match(doc, /Brier 0\.09 vs comparator 0\.3364/);
  assert.match(doc, /unscored null metrics \(never 0\.0\)/);
  assert.match(doc, /resolves and scores\s*\n?\s*nothing real \(resolved N=0\), completeness is not truth, B19/);
  assert.match(doc, /methodology approval is still required before any real scoring\s*\n?\s*\(checklist item 14\)/);
  // A95/A96/B45 summaries: A96 pins meta/social + A6 legacy in the
  // release gate (static only); B45 synthetic calibration dry run,
  // scores nothing real, owner methodology approval required.
  assert.match(doc, /A95\/A96\/B45 on top of A93\/A94\/B44 \(re-verified A143\)/);
  assert.match(doc, /21 pages, 21 titles, 20\s*\n?\s*descriptions, og pages 19 \(12 complete \+ 7 pinned-incomplete/);
  assert.match(doc, /twitter pages\/cards 19, duplicate/);
  assert.match(doc, /scanner\s*\n?\s*no-description pin x1/);
  assert.match(doc, /values never echoed; the A6 legacy duplicates are pinned/);
  assert.match(doc, /crawler\/\s*\n?\s*social-card treatment is unverified/);
  assert.match(doc, /synthetic-only\s*\n?\s*calibration scoring dry-run validator/);
  assert.match(doc, /epsilon=0\.001/);
  assert.match(doc, /totalLocked=scored\+void\+tie\+unresolved/);
  assert.match(doc, /selective-exclusion refusal; void\/tie never gate N/);
  assert.match(doc, /Brier 0\.41 vs comparator 0\.37, ECE 0\.58/);
  assert.match(doc, /scores nothing\s*\n?\s*real \(resolved N=0, unscored is never 0\.0\)/);
  assert.match(doc, /owner methodology approval is required before\s*\n?\s*real use \(checklist item 12\)/);
  // A93/A94/B44 summaries: A94 pins A6 duplicates in the release gate
  // (not stealth-fixed); B44 January readiness, nothing resolved.
  assert.match(doc, /A93\/A94\/B44 on top of A92\/B43 \(re-verified A143\)/);
  assert.match(doc, /19 indexable \/ 2 noindex, 11\s*\n?\s*sitemap locs covered \+ 10 pinned-excluded/);
  assert.match(doc, /5 canonical links, 1\s*\n?\s*robots Sitemap directive/);
  assert.match(doc, /duplicate routes are pinned exactly as-is, not stealth-fixed/);
  assert.match(doc, /search-engine treatment is unverified/);
  assert.match(doc, /January deadline-due 11 =\s*\n?\s*7 documented \+ 3 flagged \+ 0 seeds \+ 1 source-ineligible/);
  assert.match(doc, /gate-countable today 7, first gate-countable deadline\s*\n?\s*2027-01-06/);
  assert.match(doc, /strictly before 2027-01-18T15:00:00Z/);
  assert.match(doc, /readiness is not resolution, nothing is resolved/);
  // A92 asset/orphan gate + B43 synthetic sealing dry run summaries.
  assert.match(doc, /A92\/B43 on top of A91 \(re-verified A143\)/);
  assert.match(doc, /156 files, 7,368,351 bytes/);
  assert.match(doc, /8 pinned unreferenced files totalling 894,535 B/);
  assert.match(doc, /pruning the six unreferenced media\/icon files\s*\n?\s*\(584,812 B\) is an owner decision \(checklist item 10\)/);
  assert.match(doc, /synthetic-only end-to-end cohort-sealing dry run/);
  assert.match(doc, /kappa 0\.85 on synthetic labels/);
  assert.match(doc, /secures no labellers, seals nothing real/);
  assert.match(doc, /`site\/` delta vs `ceee14e` is zero/);
  assert.match(doc, /git diff ceee14e\.\.a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `9237c01` is zero/);
  assert.match(doc, /git diff 9237c01\.\.a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `39251db` is zero/);
  assert.match(doc, /git diff 39251db\.\.a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `a6a8155` is zero/);
  assert.match(doc, /git diff a6a8155\.\.a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `363841e` is zero/);
  assert.match(doc, /git diff 363841e\.\.a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `31cb216` is zero/);
  assert.match(doc, /git diff 31cb216\.\.a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `f4a810a` is zero/);
  assert.match(doc, /git diff f4a810a\.\.a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `aecc76c` is zero/);
  assert.match(doc, /git diff 206f766..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /git diff aecc76c..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `b5af5f3` is zero/);
  assert.match(doc, /git diff b5af5f3..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `4e6a5ab` is zero/);
  assert.match(doc, /git diff 4e6a5ab..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `3612fb8` is zero/);
  assert.match(doc, /git diff 3612fb8..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `f4ff545` is zero/);
  assert.match(doc, /git diff f4ff545..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `43a91a7` is zero/);
  assert.match(doc, /git diff 43a91a7..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `1acb18b` is zero/);
  assert.match(doc, /git diff 1acb18b..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `700d1ca` is zero/);
  assert.match(doc, /git diff 700d1ca..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `71b511e` is zero/);
  assert.match(doc, /git diff 71b511e..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `966fdf9` is zero/);
  assert.match(doc, /git diff 966fdf9..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `63b8941` is zero/);
  assert.match(doc, /git diff 63b8941..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `9780eac` is zero/);
  assert.match(doc, /git diff 9780eac..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `5cd650b` is zero/);
  assert.match(doc, /git diff 5cd650b..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `e1c5bd8` is zero/);
  assert.match(doc, /git diff e1c5bd8..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `3f641cd` is zero/);
  assert.match(doc, /git diff 3f641cd..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `78461ad` is zero/);
  assert.match(doc, /git diff 78461ad..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `9454ad1` is zero/);
  assert.match(doc, /git diff 9454ad1..a8dd84b -- site\/`?: 0 files,/);
  assert.match(doc, /`site\/` delta vs `200bbeb` is zero/);
  assert.match(doc, /git diff 200bbeb..a8dd84b -- site\/`?: 0 files, 0 bytes/);
  // Site delta since e423a40 resumed with A87 + A90 sw.js bump:
  // 7 files, +33/-33; the A85 zero-delta claim must not return.
  assert.match(doc, /`site\/` delta since `e423a40` has resumed \(A87, plus A90's/);
  assert.match(doc, /7 files, \+33\/\u221233/);
  assert.match(doc, /CACHE_VERSION`\s*\n?\s*`a57-v1` \u2192 `a90-v1`/);
  // RSI Step 1 addendum: cache version was rsi1-v1; the
  // historical A90 a57-v1 -> a90-v1 entry above stays as written.
  assert.match(doc, /RSI Step 1 addendum \(2026-12-28, NOT deployed\)/);
  assert.match(doc, /CACHE_VERSION` is now\s*\n?\s*`rsi1-v1`/);
  // Step 1 reconciliation addendum: cache version was rsi1-v2;
  // adversarial-review caps addendum: current cache version rsi1-v3.
  assert.match(doc, /Step 1 reconciliation addendum \(2026-12-28, NOT deployed\)/);
  assert.match(doc, /CACHE_VERSION` is now\s*\n?\s*`rsi1-v2`/);
  assert.match(doc, /Adversarial-review caps addendum \(2026-12-28, NOT deployed\)/);
  assert.match(doc, /CACHE_VERSION` is now\s*\n?\s*`rsi1-v3`/);
  // Step 2 Lesson Loop v1 addendum: current cache version step2-v1;
  // historical rsi1-v3 addendum above stays as written.
  assert.match(doc, /Step 2 Lesson Loop v1 addendum \(2026-12-28, NOT deployed\)/);
  assert.match(doc, /CACHE_VERSION` is now\s*\n?\s*`step2-v1`/);
  assert.match(doc, /KNOWN_STORES 32 -> 34/);
  // Step 2 review-blocker fixes addendum: cache step2-v2;
  // historical step2-v1 addendum above stays as written.
  assert.match(doc,
    /Step 2 review-blocker fixes addendum \(2026-12-28, NOT deployed\)/);
  assert.match(doc, /CACHE_VERSION` is now\s*\n?\s*`step2-v2`/);
  assert.match(doc, /recovered 18\/35/);
  // Step 2 final-verification fixes addendum: cache step2-v3,
  // sentinel + KNOWN_STORES 34 -> 36; earlier addenda stand.
  assert.match(doc,
    /Step 2 final-verification fixes addendum \(2026-12-28, NOT deployed\)/);
  assert.match(doc, /CACHE_VERSION` is now\s*\n?\s*`step2-v3`/);
  assert.match(doc, /KNOWN_STORES 34 -> 36/);
  // Step 2 P1/P2/P3 blocking-defect fixes addendum: cache
  // step2-v4; earlier addenda stand as written.
  assert.match(doc,
    /Step 2 P1\/P2\/P3 blocking-defect fixes addendum \(2026-12-28, NOT deployed\)/);
  assert.match(doc, /CACHE_VERSION` is now\s*\n?\s*`step2-v4`/);
  assert.match(doc, /site\/css\/styles\.css/);
  assert.match(doc, /site\/domains\/crypto\/index\.html/);
  assert.match(doc, /site\/updates\.html/);
  assert.match(doc, /appearance-preserving by\s*\n?\s*construction/);
  assert.doesNotMatch(doc, /[Zz]ero `site\/` delta since `e423a40`/);
  assert.match(doc, /None of\s*\n?\s*A64\/B30\/A65\/A66\/A68\/A69\/B31\/B32\/A70\/A71\/A72\/A73\/A74\/B33\/B34\/A75\/A76\/B35\/A77\/A78\/B36\/A79\/A80\/B37\/A81\/A82\/B38\/A83\/A84\/B39\/A85\/A86\/B40\/A88\/B41\/A89\/B42\/A91\/A92\/B43\/A93\/A94\/B44\/A95\/A96\/B45\/A97\/A98\/B46\/A99\/A100\/B47\/A101\/A102\/B48\/A103\/A104\/B49\/A105\/A106\/B50\/A107\/A108\/B51\/A109\/A110\/B52\/A111\/A112\/B53\/A113\/A114\/B54\/A115\/A116\/B55\/A117\/A118\/B56\/A119\/A120\/B57\/A121\/A122\/B58\/A123\/A124\/B59\/A125\/A126\/B60\/A127\/A128\/B61\/A129\/A130\/B62\/A131\/A132\/B63\/A133\/A134\/B64\/A135\/A136\/B65\/A137\/A138\/B66\/A139\/A140\/B67\/A141\/A142\/B68\/A143 ships, and of A87 only its six `site\/` source fixes ship and of A90 only its `site\/sw\.js` cache-version bump ships/);
  // A86 external-link / B40 supply / A88 DS-08 packet / B41 cluster summaries.
  assert.match(doc, /A86 is the external-link/);
  assert.match(doc, /124 `_blank` anchors/);
  assert.match(doc, /B40 is\s*\n?\s*the post-B39 gate-supply\/calendar refresh/);
  assert.match(doc, /A88 is\s*\n?\s*the DS-08 owner packet \(counts-only, read-only, \*\*no write/);
  assert.match(doc, /B41 is the prediction cluster\/concentration audit/);
  assert.match(doc, /subject HHI 0\.139160, due-month HHI\s*\n?\s*0\.186523/);
  assert.match(doc, /declared\s*\n?\s*clusters and declared correlation links \*\*UNKNOWN\*\* \u2014 0\/64/);
  assert.match(doc, /A87's site bytes have no new browser pass \u2014 static a11y/);
  // A70 B31 correction pointers now superseded by B32/B35/B38/B39 (flagged, not re-edited in A143 scope).
  // B37 sidecar remediation: owner decision, fail-closed default, B36 stays ok:false.
  assert.match(doc, /B37 is the\s*\n?\s*fail-closed sidecar validator/);
  assert.match(doc, /options A exclude — recommended \/ B/);
  assert.match(doc, /valid sidecar would not make B36 pass/);
  assert.match(doc, /\*\*B37 comparator sidecar\*\*/);
  // B38 priced gate20 buffer 1; B39 restored it to 8 under Option A.
  assert.match(doc, /B39 locked 7 additional/);
  assert.match(doc, /\*\*gate20 buffer 8\*\*/);
  assert.match(doc, /gate20 buffer 8 under Option A accounting after B39/);
  assert.match(doc, /gate50 buffer 14 \(earliest 50th due 2027-06-03\)/);
  assert.match(doc, /assumed Option A only to size the buffer/);
  assert.match(doc, /first\s*\n?\s*flagged deadline is \*\*2027-01-18\*\*/);
  assert.match(doc, /after 2027-01-18 only exclusion remains/);
  assert.match(doc, /no owner decision made or recorded/);
  // B36 provenance audit: ok:false errors pinned, does not ship, no rating.
  // B33 seed-scoring decision pack: owner decision, fail-closed default.
  assert.match(doc, /B33's decision pack/);
  assert.match(doc, /recommend EXCLUDE from Brier N\/gates/);
  assert.match(doc, /no decision recorded = exclusion by/);
  assert.match(doc, /Mission003 same defect flagged separately/);
  // B34 accounting complete: exact partition, gate-countable, decision open.
  assert.match(doc, /67 records = 62 scorable \+ 1 source-ineligible UK-warmest-2026 \+/);
  assert.match(doc, /4 refused-undecided \(S1\/S3\/S4\/Mission003\), eligible 66,/);
  assert.match(doc, /scorable 62\)/);
  assert.match(doc, /67 = 57 scorable-not-flagged \+ 5 flagged-undocumented-0\.50 \+/);
  assert.match(doc, /decision is open\s*\n?\s*before 2028-02-29 \(recommend EXCLUDE, not/);
  assert.match(doc, /dated correction pointers/);
  assert.match(doc, /now superseded by B32\/B35\/B38\/B39\s*\n?\s*arithmetic/);
  // A66: expiry cannot clear DS-08 queue 60.
  assert.match(doc, /protected 57\/60\s*\n?\s*at the A88 run, expiry candidates 0/);
  assert.match(doc, /expiry cannot clear DS-08/);
  assert.match(doc, /review\/release \(net >=11 at queue 60, more at 66\) or an owner\s*\n?\s*expiry-policy change \(checklist item 8\)/);
  assert.match(doc, /no sealing performed, no labellers secured or contacted/);
  // B31/B32 composition + B39 locks restoring gate20/gate50 buffers.
  assert.match(doc, /73 eligible hash-bound locked predictions/);
  assert.match(doc, /Jan–Jun 2027 supply 64/);
  assert.match(doc, /due on\/before 2027-03-17 is 28/);
  assert.match(doc, /gate20 buffer is 8 voids \(earliest 20th 2027-03-13\)/);
  assert.match(doc, /gate50 buffer is 14 voids \(earliest 50th 2027-06-03\)/);
  assert.match(doc, /74 records = 64 scorable-not-flagged/);
  assert.match(doc, /Hypothetical only, if Tyson prospectively decides the seeds/);
  assert.match(doc, /supply 67, gate20 buffer is 11 voids \(31 due by 2027-03-17\)/);
  assert.match(doc, /gate50 buffer is 17 voids/);
  assert.match(doc, /strawman\s*\n?\s*arithmetic is never gate credit/);
  assert.match(doc, /7\/10\/11\/6\/13\/17 countable today, 7\/11\/13\/6\/13\/17/);
  assert.match(doc, /no backdated transcription/);
  assert.match(doc, /only `site\/` delta since `8e226f1`:\s*\n?\s*3 files, \+148\/\u22122/);
  assert.match(doc, /CACHE_VERSION` bumped to `a57-v1`/);
  assert.match(doc, /no anchoring performed/);
  assert.match(doc, /A57 due-queue panel: \*\*no real-browser run\*\*/);
  assert.match(doc, /A59 live run BLOCKED/);
  assert.match(doc, /A61\s+no-browser verification only/);
  assert.match(doc, /NOT deployed/);
  // Release audit actually run at a8dd84b, pinned with its inventory.
  assert.match(doc, /Release audit \(A143 actually run at a8dd84b\)/);
  assert.match(doc, /js-syntax\s*\n?\(A112\) 63 files, 2,347,843 bytes, expected classic 53,/);
  assert.match(doc, /module 10, both 0, unknown-kind 0, parseable both goals\s*\n?53, module-only 10, classic-only 0, imports static 12,/);
  assert.match(doc, /re-exports 0, dynamic 8 \(literal 8, unknown 0\), local\s*\n?specifiers 20, resolved 20, import\.meta 3, exported\s*\n?names 14, require\(\) calls 20, inline scripts 14 \(classic\s*\n?14, module 0\), data blocks 1, known-legacy pinned\s*\n?occurrences 0/);
  assert.match(doc, /pwa-manifest\s*\n?\(A114\) 21 pages, manifest files 0, links 0 on 0 pages,/);
  assert.match(doc, /absence pinned 1, manifest icons 0, theme-color metas 12/);
  assert.match(doc, /on 12 pages, values 2, minority pages 3 \(pinned 3\), icon/);
  assert.match(doc, /links 36 on 20 pages, targets 5, apple-touch 8 on 8/);
  assert.match(doc, /pages, mask 0, sizes declared 8, dimensions checked 8,/);
  assert.match(doc, /apple title\/status\/capable 7\/7\/0, mobile capable 0,/);
  assert.match(doc, /msapplication 0, CSP manifest-src none\/self\/other\s*\n?21\/0\/0, known-legacy pinned occurrences 7/);
  assert.match(doc, /storage-key\s*\n?\(A118\) 63 js files \(53 hand-written, 10 compiled\),/);
  assert.match(doc, /inline scripts 14, modules with storage 27, local\s*\n?sites 94 \(get 44, set 17, remove 4, ref 29\),/);
  assert.match(doc, /session sites 6 \(get 2, set 2, ref 2\), injected\s*\n?sites 65 \(get 36, set 24, remove 5\), cache sites 10/);
  assert.match(doc, /distinct keys local 32, session 1, cache 2,\s*\n?compiled 1, key refs 227 \(pattern 13\), dynamic-key/);
  assert.match(doc, /sites 76, direct-write sites 23, injected-write\s*\n?sites 29, governed-helper calls 27, quarantine\s*\n?regexes 12, known-legacy pinned occurrences 2/);
  assert.match(doc, /network-surface\s*\n?\(A120\) 63 js files \(53 hand-written, 10 compiled\),/);
  assert.match(doc, /inline scripts 14, modules with api 6, with url\s*\n?literals 13, api sites 15 \(fetch call\/member\/ref/);
  assert.match(doc, /4\/2\/1, xhr 0, websocket 0, eventsource 0,/);
  assert.match(doc, /targets same-origin 5,\s*\n?allowlisted 0, other 0, scheme 0, dynamic 2, url/);
  assert.match(doc, /literals 95 \(same-origin 0, allowlisted 13, other\s*\n?65, pattern 8, scheme 9\), distinct origins 21/);
  assert.match(doc, /api-name strings 6, credential urls 0, known-legacy\s*\n?pinned occurrences 0/);
  assert.match(doc, /form-input\s*\n?\(A122\) 21 pages, forms 2, inputs 65 \(8 types, 11/);
  assert.match(doc, /numeric, 5 file\), selects 12 \(50 options, 0 optgroups,/);
  assert.match(doc, /8 selected\), textareas 17, buttons 97, labels 91,/);
  assert.match(doc, /fieldsets 0, datalists 0, outputs 0, controls 94/);
  assert.match(doc, /\(20 form-owned\), required 3, disabled 2, readonly 1,/);
  assert.match(doc, /checked 0, autocomplete attrs 18, pattern attrs 0,\s*\n?known-legacy pinned occurrences 0/);
  assert.match(doc, /attribute-applicability\s*\n?\(A124\) 21 pages, elements 3199, attributes 4182/);
  assert.match(doc, /\(67 distinct, 2122 applicability-checked, 1721 global,/);
  assert.match(doc, /77 data-\*, 262 aria-\*, 0 on\*, 0 custom-element\),/);
  assert.match(doc, /foreign elements skipped 151, inapplicable 6\s*\n?\(unknown 0\), known-legacy pinned occurrences 6/);
  assert.match(doc, /aria-semantics\s*\n?\(A126\) 21 pages, elements 3199, aria attributes 262/);
  assert.match(doc, /table-semantics\s*\n?\(A128\) 21 pages, elements 3199, tables 2 \(2 data,/);
  assert.match(doc, /scope attributes 11, span attributes 0, foreign elements\s*\n?skipped 151, custom elements 0, known-legacy pinned\s*\n?occurrences 8/);
  assert.match(doc, /focus-semantics\s*\n?\(A130\) 21 pages, elements 3199, tabindex attributes 7,/);
  assert.match(doc, /tabbable 556, programmatic-focusable 7, natively\s*\n?interactive 582, accesskey attributes 0, autofocus/);
  assert.match(doc, /skip links 12, hidden attributes 12,\s*\n?inert attributes 0, contenteditable attributes 0,/);
  assert.match(doc, /foreign elements skipped 151, custom elements 0,\s*\n?known-legacy pinned occurrences 7/);
  assert.match(doc, /list-semantics\s*\n?\(A132\) 21 pages, elements 3199, lists 23 \(16 ul,/);
  assert.match(doc, /2 ol, 0 menu, 5 dl\), items 78, terms 35,/);
  assert.match(doc, /definitions 35, dl groups 35, nested lists 0,/);
  assert.match(doc, /0, known-legacy pinned occurrences 1; disclosure-dialog\s*\n?\(A134\) 21 pages, elements 3199, details 12, summaries 12,/);
  assert.match(doc, /dialogs 1, popovers 0, open details 1, open dialogs 0,/);
  assert.match(doc, /named details 0 \(0 name groups\), popovertarget invokers\s*\n?0, popovertargetaction attributes 0, command invokers 0,/);
  assert.match(doc, /commandfor attributes 0, aria-expanded summaries 0,\s*\n?dialog form methods 0, role=dialog\/alertdialog 0,/);
  assert.match(doc, /foreign elements skipped 151, custom elements 0,\s*\n?known-legacy pinned occurrences 1; svg-semantics\s*\n?\(A136\) 21 pages, html elements 3199, svg roots 49,/);
  assert.match(doc, /nested svg 0, svg elements 151, decorative roots 49,/);
  assert.match(doc, /named roots 0, role=img\/graphics-symbol 0, titles 0,/);
  assert.match(doc, /descs 0, uses 0, links 0, images 0, text elements 8,/);
  assert.match(doc, /viewBoxes 49, width\/height attributes 96, ids inside\s*\n?svg 0, fragment references 0, aria-hidden=true 49,/);
  assert.match(doc, /focusable attributes 1, tabindex attributes 0, math\s*\n?elements skipped 0, known-legacy pinned\s*\n?occurrences 0; landmark-nav\s*\n?\s*\(A138\) 21 pages, elements 3199, visible landmarks/);
  assert.match(doc, /135 \(banner 20, contentinfo 20, main 20,\s*\n?\s*navigation 23, complementary 1, region 51, search/);
  assert.match(doc, /named 75, unnamed 60, hidden landmarks\s*\n?\s*5, aria-hidden landmarks 0, explicit landmark roles/);
  assert.match(doc, /breadcrumb navs 2, pagination navs 0,\s*\n?\s*aria-current=page 16, skip links 12, pages with/);
  assert.match(doc, /foreign elements skipped 151, custom elements 0,\s*\n?\s*known-legacy pinned occurrences 10; link-text\s*\n?\s*\(A140\) 21 pages, elements 3199, anchors 379/);
  assert.match(doc, /links 379 \(judged 379,\s*\n?\s*hidden 0, aria-hidden 0\), named 379, aria-label 21,/);
  assert.match(doc, /target=_blank 124 \(warned 16\), skip\s*\n?\s*links 12, same-href multiple-names extra/);
  assert.match(doc, /duplicate-name groups 12, long\s*\n?\s*names \(>100 chars\) 3, foreign elements skipped/);
  assert.match(doc, /151, custom elements 0, known-legacy pinned\s*\n?\s*occurrences 137; text-semantics\s*\n?\s*\(A142\) 21 pages, elements 3199, time 0 \(datetime 0\),/);
  assert.match(doc, /ins\/del 0, abbr 0 \(title 0\), address 0, blockquote 1,/);
  assert.match(doc, /em\/strong 82, b\/i\/u\/s\/small 20,/);
  assert.match(doc, /hidden inline \(emptiness-exempt\) 2, foreign elements\s*\n?\s*skipped 151, custom elements 0, known-legacy pinned\s*\n?\s*occurrences 0; signals/);
  assert.match(doc, /\(11 distinct\), role attributes 35 \(6 distinct roles\),/);
  assert.match(doc, /references 70 \(dangling 8\), aria-hidden elements 12,/);
  assert.match(doc, /live regions 26, landmarks 135, foreign elements\s*\n?skipped 151, custom elements 0, known-legacy pinned\s*\n?occurrences 16/);
  assert.match(doc, /font-loading\s*\n?\(A116\) 21 pages, css files 11 \(0 unloaded\), inline style/);
  assert.match(doc, /blocks 0, stylesheet links 47 \(40 local, 7 google-fonts/);
  assert.match(doc, /on 7 pages, 21 families\), preconnects 14, font preloads 0,/);
  assert.match(doc, /`@font-face` rules 71, families 7, src urls 71 \(71 local\),/);
  assert.match(doc, /local\(\) items 0, font files 23, 684,212 bytes, stacks/);
  assert.match(doc, /judged 88 \(88 with generic, 0 unresolved var\), referenced/);
  assert.match(doc, /families 18 \(12 known-local\), CSP font-src/);
  assert.match(doc, /self\/none\/google\/other 9\/5\/7\/0, style-src/);
  assert.match(doc, /self\/none\/google\/other 13\/1\/7\/0, known-legacy pinned\s*\n?occurrences 0/);
  assert.match(doc, /script-loading\s*\n?\(A110\) 21 pages, scripts 98 \(83 local src, 0 external,/);
  assert.match(doc, /14 inline executable, 1 inline data\), module 7, defer 48,/);
  assert.match(doc, /async 7, nomodule 0, head scripts 54 \(7 render-blocking\),/);
  assert.match(doc, /body classic 35, hints 45 \(15 preload, 16 modulepreload,/);
  assert.match(doc, /14 preconnect, 0 dns-prefetch\), CSP hashes 15, inline\s*\n?hashed 14, known-legacy pinned occurrences 7/);
  assert.match(doc, /text-encoding\s*\n?\(A108\) 112 files \(21 html, 63 js, 11 css, 11 svg, 3 json,/);
  assert.match(doc, /1 txt, 1 xml, 0 md, 0 webmanifest, 1 marker\), 4,066,778 bytes,/);
  assert.match(doc, /empty 1, binary excluded 44, line endings lf-only 95,/);
  assert.match(doc, /crlf-only 0, none 17, known-legacy pinned occurrences 18/);
  assert.match(doc, /media-asset\s*\n?\(A106\) 32 files \(15 jpeg, 11 svg, 6 png, 0 gif, 0 webp,/);
  assert.match(doc, /3,556,366 bytes, dimensions\s*\n?parsed 32, embedded data images 8, duplicate-content 3,/);
  assert.match(doc, /referenced 26, unreferenced 6 \(6 pinned\), known-legacy\s*\n?pinned occurrences 6612/);
  assert.match(doc, /json-data\s*\n?\(A104\) 3 files \(3 known, 0 unknown\), 315,778 bytes, signals 3,/);
  assert.match(doc, /status entries 14, seed milestones 13, checklists 5 \(45 items\),/);
  assert.match(doc, /list items 52, conflicts 8, differences 5/);
  assert.match(doc, /css \(A102\) 11 files, 0 inline style blocks,/);
  assert.match(doc, /1844 blocks, `url\(\)` refs 77 \(local 77, fragment 0\), `@import`s 0,/);
  assert.match(doc, /`@charset`s 0, known-legacy pinned occurrences 0; json-data/);
  assert.match(doc, /html-structure \(A100\) 3350 elements, 2 forms,/);
  assert.match(doc, /0 iframes, 685 interactive elements, known-legacy pinned/);
  assert.match(doc, /structured-data \(A98\) 1 JSON-LD block on 1 page, 1 typed node,/);
  assert.match(doc, /pinned-noindex 0, hreflang links 0 on 0 pages, robots metas 6,/);
  assert.match(doc, /bot-specific 0; html-structure \(A100\)/);
  assert.match(doc, /meta\/social \(A96\) 21 titles, 20\s*\n?descriptions, og pages 19 \(12 complete, 7 pinned-incomplete\)/);
  assert.match(doc, /twitter pages 19, cards 19, pinned duplicate title pages 7/);
  assert.match(doc, /duplicate description pages 7, pinned no-description pages 1/);
  assert.match(doc, /sitemap\/robots\/canonical \(A94\)\s*\n?14 hand-written pages, 7 compiled legacy, indexable 19, noindex 2,/);
  assert.match(doc, /sitemap-covered 11, pinned-excluded 10, canonical links 5, robots/);
  assert.match(doc, /124\s*\n?`_blank` anchors, 145 external refs, 0 protocol-relative refs/);
  assert.match(doc, /a11y inventory 30 images, 97 buttons, 94 form controls, 213/);
  assert.match(doc, /7 known-legacy pinned occurrences \(A87\)/);
  assert.match(doc, /node tools\/release-audit\.js/);
  assert.match(doc, /PASS, 0 findings/);
  assert.match(doc, /55 precache entries, 21 HTML pages/);
  assert.match(doc, /446 internal refs/);
  assert.match(doc, /assets \(A92\)\s*\n?156 files, 7,368,351 bytes total \(budget 7,368,351, zero headroom\)/);
  assert.match(doc, /largest `site\/images\/annexation-error-002\.jpg` 444,179 bytes/);
  assert.match(doc, /referenced 148, unreferenced 8 files \/\s*\n?894,535 bytes/);
  assert.match(doc, /precached\s*\n?55 files \/ 1,889,891 bytes/);
  // Front-door verification summary.
  assert.match(doc, /Front-door verification summary/);
  assert.match(doc, /domain-independent\s+intelligence engine \u2014 not a crypto project/);
  assert.match(doc, /Root \u2192 crypto record in one click: YES/);
  // Owner go/no-go gate: named commit, silence is not a go, stop list.
  assert.match(doc, /Owner go \/ no-go gate/);
  assert.match(doc, /explicit go naming the exact successor commit/);
  assert.match(doc, /Silence is not a go/);
  assert.match(doc, /A go naming only\s*\n?\s*`a8dd84b` \(or only `ceee14e`, or only `9237c01`, or only `39251db`, or only `a6a8155`, or only `363841e`, or only `31cb216`, or only `f4a810a`, or only `206f766`, or only `aecc76c`, or only `b5af5f3`, or only `4e6a5ab`, or only `3612fb8`, or only `f4ff545`, or only `43a91a7`, or only `1acb18b`, or only `700d1ca`, or only `71b511e`, or only `966fdf9`, or only `63b8941`, or only `9780eac`, or only `5cd650b`, or only `e1c5bd8`, or only `3f641cd`, or only `78461ad`, or only `9454ad1`, or only `200bbeb`, or only "A143"\) does not cover the/);
  assert.match(doc, /UNVERIFIED is not a pass/);
  assert.match(doc, /B36's audit of the real 62-record/);
  assert.match(doc, /`ok:false` \u2014 5 errors/);
  assert.match(doc, /comparator-default-050-undocumented/);
  assert.match(doc, /fetch\s*\n?\s*provenance\/domain unknown 62\/62/);
  assert.match(doc, /NO-GO \/ STOP/);
  assert.match(doc, /strict SSH host-key/);
  assert.match(doc, /never bypass host-key/);
  assert.match(doc, /git push origin improve\/competitive-engine-2026-12-26/);
  assert.match(doc, /git checkout main && git merge --no-ff improve\/competitive-engine-2026-12-26/);
  assert.match(doc, /[Mm]irror `site\/` to gh-pages/);
  assert.match(doc, /rsync -a --delete --exclude \.git/);
  assert.match(doc, /git push origin gh-pages/);
  assert.match(doc, /Verify live/);
  assert.match(doc, /c72a207/);
  assert.match(doc, /531dd56/);
  assert.match(doc, /git revert -m 1 <merge-commit>/);
  assert.match(doc, /git revert <mirror-commit>/);
  // A143 scan results actually run, pinned so they cannot silently rot.
  assert.match(doc, /Secret \/ draft \/ Barrow scan \(A143 actually run/);
  assert.match(doc, /32 hits, all\s*\n?\s*accounted for/);
  assert.match(doc, /the 14 from A113/);
  assert.match(doc, /15 new word-boundary false positives from A114\/B54/);
  assert.match(doc, /A117 recount: 29, every/);
  assert.match(doc, /and A115\/A116\/B55 plus the register added no new hit/);
  assert.match(doc, /A119 recount: 29, every hit in those same classes,/);
  assert.match(doc, /and A117\/A118\/B56 plus the register added no new hit/);
  assert.match(doc, /A121 recount: 29, every hit in those same classes,/);
  assert.match(doc, /and A119\/A120\/B57 plus the register added no new hit/);
  assert.match(doc, /A123 recount: 29, every hit in those same classes,/);
  assert.match(doc, /and A121\/A122\/B58 plus the register added no new hit/);
  assert.match(doc, /A125 recount: 30, every hit in those same classes/);
  assert.match(doc, /one new word-boundary false positive inside a\s*\n?\s*`task-` word in the A124 tests/);
  assert.match(doc, /and A123\/B59 plus\s*\n?\s*the register added no other new hit/);
  assert.match(doc, /A127 recount: 31, every hit in those same classes/);
  assert.match(doc, /one new word-boundary false positive inside a\s*\n?\s*`task-` word in the A126 tests/);
  assert.match(doc, /and A125\/B60 plus\s*\n?\s*the register added no other new hit/);
  assert.match(doc, /A129 recount: 31, every hit in those same classes,/);
  assert.match(doc, /and A127\/A128\/B61 plus the register added no new hit/);
  assert.match(doc, /A131 recount: 31, every hit in those same classes,/);
  assert.match(doc, /A133 recount: 31, every hit in those same classes,/);
  assert.match(doc, /and A131\/A132\/B63 plus the register added no new hit/);
  assert.match(doc, /and A129\/A130\/B62 plus the register added no new hit/);
  assert.match(doc, /A135 recount: 31, every hit in those same classes,/);
  assert.match(doc, /A137 recount: 32, every hit in those same classes/);
  assert.match(doc, /A139 recount: 32, every hit in those same classes,/);
  assert.match(doc, /and A137\/A138\/B66 plus the register added no new hit/);
  assert.match(doc, /A141 recount: 32, every hit in those same classes,/);
  assert.match(doc, /A143 recount: 40, every hit in those same classes\s*\n?\s*plus eight new word-boundary false positives inside\s*\n?\s*`task-` words in B68 \(tool 6, doc 2\)/);
  assert.match(doc, /and A139\/A140\/B67 plus the register added no new hit/);
  assert.match(doc, /plus one new word-boundary false positive inside a\s*\n?\s*`task-` word in the B65 tool, and A135\/A136 plus/);
  assert.match(doc, /and A133\/A134\/B64 plus the register added no new hit/);
  // Shipped-tree site/ scan: every broad hit accounted, strict shapes zero.
  assert.match(doc, /58 occurrences in 13 files, every hit accounted for/);
  assert.match(doc, /31 inside `task-` words, 17 inside `mask-` words, 10 inside/);
  assert.match(doc, /zero word-boundary secret shapes/);
  assert.match(doc, /values never printed/);
  assert.match(doc, /sig-001\u2013003 only/);
  assert.match(doc, /zero-byte diff vs `main`/);
  assert.match(doc, /Barrow: zero references in `site\/` \(grep exit 1, A143\)/);
  assert.match(doc, /543152154773aa67029b1e901f29f9060bccc8deb4514c225a9a77b113defa30/);
  assert.match(doc, /[Ff]rozen grader unchanged \(verified A143\)/);
  assert.match(doc, /73 eligible hash-bound locked predictions,\s*\n?\s*resolved N=0/);
  assert.match(doc, /[Cc]ohort 51\/60,\s*\n?\s*queue 66 \u2014 counts only/);
  assert.match(doc, /queue was 60 pending at A88's read-only/);
  assert.match(doc, /66 pending after the\s*\n?\s*2026-12-28 scan, still over the DS-08 threshold/);
  assert.match(doc, /51\/60 until the 09:35 logger/);
  assert.match(doc, /51 included, 3 excluded/);
  assert.match(doc, /48-minimum met/);
  assert.match(doc, /[Qq]ueue 66\s*\n?\s*pending is draft count/);
  assert.match(doc, /Gate A CONDITIONAL FAIL/);
  assert.match(doc, /Gate B FAIL\/BLOCKED/);
  assert.match(doc, /[Rr]emote production\s+state is UNVERIFIED/);
  assert.match(doc, /Tyson screen verdict/);
  assert.match(doc, /Tyson's screen/);
  assert.match(doc, /3\.8\/5 frozen/);
  // Owner decisions list stays explicit.
  assert.match(doc, /Still blocked \/ owner decisions/);
  assert.match(doc, /A59 browser download approval/);
  assert.match(doc, /B6 independent labellers/);
  assert.match(doc, /B33\/B34 S1\/S3\/S4 \+ Mission003 seed-scoring decisions/);
  assert.match(doc, /A6 legacy React #418/);
  assert.match(doc, /A7 external ledger anchoring/);
  assert.match(doc, /A8 physical-device UAT/);
  assert.match(doc, /Pages vs Netlify/);
  // One-page owner decision checklist: every item, consequence + no-decision.
  assert.match(doc, /Owner decision checklist \(one page/);
  assert.match(doc, /silence on an item = the "no decision"/);
  assert.match(doc, /\*\*Deploy go\*\*/);
  assert.match(doc, /\*\*A6 routes \/ React #418\*\*/);
  assert.match(doc, /\*\*A7 ledger anchoring\*\*/);
  assert.match(doc, /\*\*A8 physical UAT\*\*/);
  assert.match(doc, /\*\*A59 browser download\*\*/);
  assert.match(doc, /\*\*B33\/B34 seeds\*\*/);
  assert.match(doc, /\*\*Labellers: route \+ pay\*\*/);
  assert.match(doc, /\*\*Queue release net >=11\*\*/);
  // Checklist item 8 carries A88's four owner options.
  assert.match(doc, /A88 four options: \(a\) review\/release oldest-first net >=11 \/ \(b\) raise DS-08 threshold/);
  assert.match(doc, /\(c\) pause scanner intake \/ \(d\) do nothing/);
  assert.match(doc, /at least 8 of the 11 must come from the protected pool/);
  assert.match(doc, /counts-only with no write mode and decides nothing by itself/);
  // Checklist items 10/11: A92 orphan prune + B43 real sealing.
  assert.match(doc, /\*\*A92 orphan prune\*\* \(8 pinned unreferenced files, 894,535 B\)/);
  assert.match(doc, /prune the six unreferenced media\/icon files \(584,812 B\)/);
  assert.match(doc, /deletion only on Tyson's explicit approval naming the files/);
  assert.match(doc, /All 8 ship as-is \(894,535 B, 12\.1% of shipped weight\)/);
  assert.match(doc, /Deploy does not prune anything/);
  assert.match(doc, /\*\*B43 real cohort sealing\*\*/);
  assert.match(doc, /B43 proved synthetic plumbing only \(kappa 0\.85 synthetic\)/);
  assert.match(doc, /Cohort stays 51\/60 unsealed, labellers unsecured, Gate B FAIL\/BLOCKED/);
  assert.match(doc, /Deploy seals nothing and B43 alone moves nothing/);
  assert.match(doc, /\*\*B45 calibration methodology\*\*/);
  assert.match(doc, /Deploy does not approve the methodology/);
  // Checklist items 13/14: A98 structured data + B46 January rehearsal.
  assert.match(doc, /\*\*A98 structured data \/ hreflang\*\*/);
  assert.match(doc, /Deploy adds no schema and no hreflang/);
  assert.match(doc, /\*\*B46 January real executed checks\*\*/);
  assert.match(doc, /B46 proved synthetic plumbing only \(Brier 0\.09 vs comparator 0\.3364 fixture\)/);
  assert.match(doc, /Deploy executes no check and B46 alone moves nothing/);
  // Checklist items 15/16: A100 HTML structure + B47 Feb-Mar readiness.
  assert.match(doc, /\*\*A100 HTML structure gate\*\*/);
  assert.match(doc, /known-legacy pin set empty/);
  assert.match(doc, /Deploy changes no page and A100 alone moves nothing/);
  assert.match(doc, /\*\*B47 February\u2013March real executed checks\*\*/);
  assert.match(doc, /Feb\+Mar due 26 = 21 documented \+ 2 flagged \+ 3 refused-undecided seeds/);
  assert.match(doc, /B47 proved readiness arithmetic only/);
  assert.match(doc, /Deploy executes no check and B47 alone moves nothing/);
  // Checklist items 17/18: A102 CSS gate + B48 Apr-Jun readiness.
  assert.match(doc, /\*\*A102 CSS gate\*\*/);
  assert.match(doc, /77 `url\(\)` refs all local\/resolving, 0 `@import`\/`@charset`, compiled known-legacy pin empty/);
  assert.match(doc, /Deploy changes no stylesheet and A102 alone moves nothing/);
  assert.match(doc, /\*\*B48 April\u2013June real executed checks\*\*/);
  assert.match(doc, /Apr 6 \/ May 13 \/ Jun 17 = 36 documented gate-countable, Option A cumulative Jan\u2013Jun supply 64 with gate20 buffer 8 \(earliest 20th 2027-03-13\) and gate50 buffer 14 \(earliest 50th 2027-06-03\)/);
  assert.match(doc, /B48 proved readiness arithmetic only/);
  assert.match(doc, /Deploy executes no check and B48 alone moves nothing/);
  // Checklist items 19/20: A104 JSON/data gate + B49 unified calendar.
  assert.match(doc, /\*\*A104 JSON\/data gate\*\*/);
  assert.match(doc, /3 known JSON files, 315,778 bytes, signals schemaVersion 2 \/ 3 records sig-001\u2013003, status-log 14 entries, seed twin exact, known-legacy pin empty/);
  assert.match(doc, /shape is not truth/);
  assert.match(doc, /Deploy changes no data file and A104 alone moves nothing/);
  assert.match(doc, /\*\*B49 unified operations calendar\*\*/);
  assert.match(doc, /partition 74 = 64 documented \+ 5 flagged \+ 4 refused-undecided seeds \+ 1 source-ineligible, Option A monthly documented 7\/10\/11\/6\/13\/17 cumulative 7\/17\/28\/34\/47\/64, gate20 buffer 8 \(earliest 20th 2027-03-13\), gate50 buffer 14 \(earliest 50th 2027-06-03\), busiest due days 2027-03-17 \(5\) and 2027-06-30 \(7\)/);
  assert.match(doc, /B49 proved readiness arithmetic only/);
  assert.match(doc, /Deploy executes no check and B49 alone moves nothing/);
  // Checklist items 21/22: A106 JPEG trim + B50 cohort trigger.
  assert.match(doc, /\*\*A106 JPEG trailing-padding trim\*\*/);
  assert.match(doc, /6,612 B space padding after EOI/);
  assert.match(doc, /decoders ignore the padding today, so keep is zero-risk/);
  assert.match(doc, /Deploy trims nothing and A106 alone moves nothing/);
  assert.match(doc, /\*\*B50 cohort completion trigger\*\*/);
  assert.match(doc, /sealing does not clear DS-08 queue 60 \(net reduction 11 still needed, item 8\)/);
  assert.match(doc, /earliest 2026-12-29, unconditional latest unbounded, no rate or probability/);
  assert.match(doc, /Deploy executes no intake and B50 alone moves nothing/);
  // Checklist items 23/24: A108 newline pins + B51 Gate B cross-check.
  assert.match(doc, /\*\*A108 missing-final-newline pins\*\*/);
  assert.match(doc, /missing-final-newline x18: 7 compiled SSR pages \+ 10 compiled JS bundles/);
  assert.match(doc, /compiled files are never hand-edited, so their 17 pins stay/);
  assert.match(doc, /Deploy fixes no file and A108 alone moves nothing/);
  assert.match(doc, /\*\*B51 Gate B cross-check\*\*/);
  assert.match(doc, /separate ledgers never summed; even an all-clear synthetic earns only COUNTS-CONSISTENT-ONLY, never a pass/);
  assert.match(doc, /Gate B stays FAIL\/BLOCKED with the 7 named blockers/);
  assert.match(doc, /Deploy executes no check and B51 alone moves nothing/);
  // Checklist items 25/26: A110 script-loading pins + B52 ledger.
  assert.match(doc, /\*\*A110 script-loading gate\*\*/);
  assert.match(doc, /98 scripts 83 local\/0 external\/14 inline executable\/1 inline data, module 7 defer 48 async 7, head 54, hints 45, CSP hashes 15 inline hashed 14, render-blocking-head-script x7 compiled known-legacy exact/);
  assert.match(doc, /JS-injected scripts\/hints invisible, no runtime timing claim/);
  assert.match(doc, /Deploy changes no page and A110 alone moves nothing/);
  assert.match(doc, /\*\*B52 owner-decision ledger\*\*/);
  assert.match(doc, /11 owner-only \/ 0 agent-unblocked \/ 3 time-bound, 14 open \/ 0 decided/);
  assert.match(doc, /bounds not forecasts, no rate or probability; even an all-decided\/all-clear synthetic earns only COUNTS-CONSISTENT-ONLY, never a pass/);
  assert.match(doc, /decision hash proves shape\/timing only/);
  assert.match(doc, /Deploy decides nothing and B52 alone moves nothing/);
  // Checklist items 27/28: A112 JS syntax pins + B53 reproduction.
  assert.match(doc, /\*\*A112 JS syntax gate\*\*/);
  assert.match(doc, /63 JS files, 2,347,843 bytes, 53 classic-expected \/ 10 module-expected compiled bundles, 12 static \+ 8 literal dynamic imports all local\/resolved, 14 inline classic parseable, known-legacy pin empty/);
  assert.match(doc, /code never executed, no runtime behaviour claim/);
  assert.match(doc, /Deploy changes no script and A112 alone moves nothing/);
  assert.match(doc, /\*\*B53 independent reproduction\*\*/);
  assert.match(doc, /best verdict SYNTHETIC-ARITHMETIC-MATCH-ONLY/);
  assert.match(doc, /never yield VERIFIED, a B7 pass or a rating change/);
  assert.match(doc, /Deploy reproduces nothing and B53 alone moves nothing/);
  // Checklist items 29/30: A114 manifest absence + B54 decorrelation.
  assert.match(doc, /\*\*A114 PWA manifest gate\*\*/);
  assert.match(doc, /manifest files 0, links 0, absence pinned 1, CSP manifest-src 'none' 21\/21, icon links 36 on 20 pages sizes matching pixels, theme-color 12 metas \/ 2 values minority 3 pinned, apple-meta-without-icon x7 compiled known-legacy exact/);
  assert.match(doc, /site stays not installable as a PWA today/);
  assert.match(doc, /Deploy adds no manifest and A114 alone moves nothing/);
  assert.match(doc, /\*\*B54 three-role decorrelation\*\*/);
  assert.match(doc, /mean kappa 77\/135, error phi 0\.375, effective votes 12\/7, verifier error 2\/10 Wilson \[0\.0567, 0\.5098\] fixture; best verdict SYNTHETIC-ONLY/);
  assert.match(doc, /never yield VERIFIED, established independence or a rating change/);
  assert.match(doc, /Deploy measures nothing and B54 alone moves nothing/);
  // Checklist items 31/32: A116 font-loading gate + B55 learning.
  assert.match(doc, /\*\*A116 font-loading gate\*\*/);
  assert.match(doc, /47 stylesheet links 40 local \/ 7 Google Fonts, 71 `@font-face` rules, 23 woff2 files 684,212 bytes, 88 stacks all generic-backed, CSP font-src self\/none\/google 9\/5\/7, known-legacy pin empty/);
  assert.match(doc, /no fetch, liveness, glyph or rendering claim/);
  assert.match(doc, /Deploy changes no font or stylesheet and A116 alone moves nothing/);
  assert.match(doc, /\*\*B55 learning-experiment dry run\*\*/);
  assert.match(doc, /learning 32\/40 vs fixed 24\/40 vs sham 22\/40, effective margins 8\/8 fixture; best verdict SYNTHETIC-ONLY/);
  assert.match(doc, /never yield VERIFIED, demonstrated learning or a rating change/);
  assert.match(doc, /Deploy runs no experiment and B55 alone moves nothing/);
  // Checklist items 33/34: A118 storage-key gate + B56 runbook.
  assert.match(doc, /\*\*A118 storage-key gate\*\*/);
  assert.match(doc, /63 JS files 53 hand-written \/ 10 compiled, 14 inline scripts, 27 modules with storage, local sites 94, session 6, injected 65, cache 10, IndexedDB\/adjacent\/enumeration\/obfuscated 0, distinct keys local 32 \/ session 1 \/ cache 2 \/ compiled 1, key refs 227, dynamic-key sites 76, direct-write 23, governed-helper calls 27, quarantine regexes 12, known-legacy pinned 2/);
  assert.match(doc, /no storage read, key names\/values never echoed, no runtime quota\/eviction\/persistence claim/);
  assert.match(doc, /Deploy changes no script and A118 alone moves nothing/);
  assert.match(doc, /\*\*B56 resolution-check runbook\*\*/);
  assert.match(doc, /January 11 = 7 documented \+ 3 flagged \+ 1 source-ineligible, gate-countable today 7, first check 2027-01-05 source-ineligible never countable, first gate deadline 2027-01-06/);
  assert.match(doc, /missed check surfaces OVERDUE and is never auto-resolved/);
  assert.match(doc, /partition 11 = 5 \+ 3 \+ 2 \+ 1, Brier 0\.228 vs comparator 0\.2425 fixture; best verdict SYNTHETIC-ONLY/);
  assert.match(doc, /never yield VERIFIED, a real resolution or a rating change/);
  assert.match(doc, /Deploy executes no check and B56 alone moves nothing/);
  // Checklist items 35/36: A120 network-surface gate + B57 validator.
  assert.match(doc, /\*\*A120 network-surface gate\*\*/);
  assert.match(doc, /63 JS files 53 hand-written \/ 10 compiled, 14 inline scripts, 6 modules with API surface, 13 with URL literals, API sites 15 fetch 4\/2\/1 sw-register 3 sw-ref 5, XHR\/WS\/SSE\/beacon\/importScripts\/Worker\/Request\/RTC\/WebTransport 0, targets same-origin 5 dynamic 2, URL literals 95 allowlisted 13 other 65 pattern 8 scheme 9, origins 21 \(6 allowlisted drift-checked vs allowedOrigins\), credential URLs 0, known-legacy pinned 0/);
  assert.match(doc, /nothing fetched, URLs\/origins never echoed, no runtime redirect\/CORS\/CSP claim/);
  assert.match(doc, /Deploy changes no script and A120 alone moves nothing/);
  assert.match(doc, /\*\*B57 source-capture validator\*\*/);
  assert.match(doc, /canonical URL, locator, passage hash, retrieval timing and checker\/locker separation bound to the locked record hash, accepted exactly once/);
  assert.match(doc, /duplicate\/selective\/orphan\/early\/backdated\/hash-mismatch packets stay refused/);
  assert.match(doc, /29\/29 scenarios, partition due 5 = 3 binary \+ 2 void\/tie, gate N=3 synthetic; best verdict SYNTHETIC-ONLY/);
  assert.match(doc, /never yield VERIFIED, a real resolution or a rating change, and completeness is not truth/);
  assert.match(doc, /Deploy executes no check and B57 alone moves nothing/);
  // Checklist items 37/38: A122 form-input gate + B58 validator.
  assert.match(doc, /\*\*A122 form-input gate\*\*/);
  assert.match(doc, /21 pages, forms 2, inputs 65, selects 12\/50 options, textareas 17, buttons 97, labels 91, controls 94, required 3, autocomplete 18, pattern 0, known-legacy pinned 0/);
  assert.match(doc, /no DOM, runtime validity, submission or autofill claim/);
  assert.match(doc, /Deploy changes no page and A122 alone moves nothing/);
  assert.match(doc, /\*\*B58 checker independence validator\*\*/);
  assert.match(doc, /checker separated from locker\/grader\/author\/owner\/labellers, attested strictly before the deadline, 180-day validity bound/);
  assert.match(doc, /31\/31 scenarios, partition due 5 = 3 binary \+ 2 void\/tie, gate N=3 synthetic, prohibited identities 6\/attestation; best verdict SYNTHETIC-ONLY/);
  assert.match(doc, /never yield VERIFIED, proven independence or a rating change/);
  assert.match(doc, /Deploy executes no check and B58 alone moves nothing/);
  // Checklist items 39/40: A124 applicability gate + B59 validator.
  assert.match(doc, /\*\*A124 attribute-applicability gate\*\*/);
  assert.match(doc, /21 pages, elements 3199, attributes 4182, checked 2122, inapplicable 6 = autocomplete=off on 5 buttons \+ 1 pre pinned known-legacy marker-scoped, unknown 0, compiled legacy clean/);
  assert.match(doc, /no DOM, JS-set attributes invisible, values never echoed, no runtime claim/);
  assert.match(doc, /Deploy changes no page and A124 alone moves nothing/);
  assert.match(doc, /\*\*B59 resolution adjudication validator\*\*/);
  assert.match(doc, /two distinct checkers neither locker nor grader, blind adjudicator on disagreement, abstain final\/unresolved/);
  assert.match(doc, /39\/39 scenarios, partition due 5 = 2 agreed \+ 1 adjudicated \+ 2 void\/tie, gate N=3 synthetic, agreement 3\/5 disagreement 2\/5; best verdict SYNTHETIC-ONLY/);
  assert.match(doc, /never yield VERIFIED, a real resolution or a rating change, agreement is not truth/);
  assert.match(doc, /Deploy executes no check and B59 alone moves nothing/);
  // Checklist items 41/42: A126 ARIA gate + B60 validator.
  assert.match(doc, /\*\*A126 ARIA semantics gate\*\*/);
  assert.match(doc, /21 pages, elements 3199, aria attributes 262, role attributes 35, references 70 dangling 8, 16 defects pinned known-legacy marker-scoped: 7 compiled dangling aria-controls, 1 research dialog labelledby runtime-created, 8 hand-written role=menu without menuitem children/);
  assert.match(doc, /no DOM, JS-set attributes invisible, values\/ids\/labels never echoed, no screen-reader claim/);
  assert.match(doc, /Deploy changes no page and A126 alone moves nothing/);
  assert.match(doc, /\*\*B60 resolution appeal\/correction validator\*\*/);
  assert.match(doc, /checker-only standing, four grounds categories, required 1\u201390 day window, one appeal and one independent decision, append-only correction preserving the original, abstain final/);
  assert.match(doc, /47\/47 scenarios, partition due 5 = 3 final-binary \+ 2 final void\/tie, gate N=3 synthetic delta 0, correction\/uphold 0\.5\/0\.5; best verdict SYNTHETIC-ONLY/);
  assert.match(doc, /never yield VERIFIED, a real resolution\/correction or a rating change, uphold is not truth/);
  assert.match(doc, /Deploy executes no check and B60 alone moves nothing/);
  // Checklist items 43/44: A128 table gate + B61 cohort arm dry run.
  assert.match(doc, /\*\*A128 table semantics gate\*\*/);
  assert.match(doc, /21 pages, elements 3199, 2 data tables, 13 rows, 55 cells 18 header, 8 defects pinned known-legacy marker-scoped on disclosure\.html: table-unnamed 1 \+ header-scope-missing 7/);
  assert.match(doc, /no DOM, JS-created tables invisible, values\/ids\/captions\/cell content never echoed, no screen-reader claim/);
  assert.match(doc, /Deploy changes no page and A128 alone moves nothing/);
  assert.match(doc, /\*\*B61 cohort arm-execution dry run\*\*/);
  assert.match(doc, /strict seal order, label-blind runner separated from labellers\/adjudicator\/scorer, identical case set in all arms, margins vs fixed AND sham, one run per arm/);
  assert.match(doc, /25\/25 scenarios, kappa 0\.85, learning 51\/60 vs fixed 42\/60 vs sham 39\/60, margins \+9\/\+12, effective bar 9\/9; best verdict SYNTHETIC-ONLY/);
  assert.match(doc, /never yield VERIFIED, demonstrated learning, a Gate B pass or a rating change/);
  assert.match(doc, /Deploy runs no arm and B61 alone moves nothing/);
  // Checklist items 45/46: A130 focus gate + B62 reporting dry run.
  assert.match(doc, /\*\*A130 focus semantics gate\*\*/);
  assert.match(doc, /21 pages, elements 3199, tabindex 7 all -1, tabbable 556, programmatic-focusable 7, natively interactive 582, skip links 12, hidden 12, accesskey\/autofocus\/inert\/contenteditable 0, 7 defects pinned known-legacy marker-scoped: skip-link-target-not-focusable x7 compiled/);
  assert.match(doc, /no DOM, JS-created focusables and class-based hiding invisible, values\/ids\/class names\/link text\/hrefs never echoed, no keyboard or screen-reader claim/);
  assert.match(doc, /Deploy changes no page and A130 alone moves nothing/);
  assert.match(doc, /\*\*B62 resolution reporting dry run\*\*/);
  assert.match(doc, /N=0 unscored null never 0\.0, exact partition incl\. missing-due, hash-anchored pre-declaration, paired comparator with comparator wins reported, mandatory exact disclosure/);
  assert.match(doc, /33\/33 scenarios, partition 12 = 6 scored \+ 1 void \+ 1 tie \+ 2 unresolved \+ 2 missing-due, engine Brier 0\.348333, paired 0\.41 vs comparator 0\.37 comparator wins, ECE 0\.45; best verdict SYNTHETIC-ONLY/);
  assert.match(doc, /never yield VERIFIED, a published self-score, a Gate B pass or a rating change/);
  assert.match(doc, /Deploy publishes no self-score and B62 alone moves nothing/);
  // Checklist items 47/48: A132 list gate + B63 distribution dry run.
  assert.match(doc, /\*\*A132 list semantics gate\*\*/);
  assert.match(doc, /21 pages, elements 3199, 23 lists 16 ul\/2 ol\/0 menu\/5 dl, 78 items, 35 terms, 35 definitions, 35 dl groups, 0 nested, 1 defect pinned known-legacy marker-scoped: list-empty x1 research JS-populated ul#search-results/);
  assert.match(doc, /no DOM, JS-created lists invisible, values\/ids\/item text never echoed, no screen-reader claim/);
  assert.match(doc, /Deploy changes no page and A132 alone moves nothing/);
  assert.match(doc, /\*\*B63 labeller distribution dry run\*\*/);
  assert.match(doc, /sealed hashes\/counts only, per-labeller blind variants recomputed from recorded seed, dispatch\/ack\/return hash chain, overdue escalates never auto-substitutes, replacement only before any labels/);
  assert.match(doc, /35\/35 scenarios, partitions dispatched 2 = returned 2 and 3 = 2 returned \+ 1 voided; best verdict SYNTHETIC-ONLY/);
  assert.match(doc, /never yield VERIFIED, secured labellers, proven independence, a Gate B pass or a rating change/);
  assert.match(doc, /Deploy distributes nothing and B63 alone moves nothing/);
  // Checklist items 49/50: A134 disclosure/dialog gate + B64 return dry run.
  assert.match(doc, /\*\*A134 disclosure\/dialog semantics gate\*\*/);
  assert.match(doc, /21 pages, elements 3199, 12 details, 12 summaries, 1 dialog, 0 popovers, 1 open details, 1 defect pinned known-legacy marker-scoped: research sheet dialog empty in static markup, `dialog-empty` 1, JS-populated at runtime/);
  assert.match(doc, /no DOM, JS-populated dialog content invisible, values\/ids\/label text never echoed, no screen-reader claim/);
  assert.match(doc, /Deploy changes no page and A134 alone moves nothing/);
  assert.match(doc, /\*\*B64 labeller return dry run\*\*/);
  assert.match(doc, /labels sealed before kappa, kappa recomputed and sealed before adjudication, adjudication only on disagreement \+ single-abstention, abstentions never guessed, exact partition/);
  assert.match(doc, /real labellers still unsecured, nobody contacted/);
  assert.match(doc, /43\/43 scenarios, kappa 211\/310 = 0\.6806 n=54 agree 43, partition 60 = 43 agreed \+ 13 adjudicated \+ 4 unresolved-abstain; best verdict SYNTHETIC-ONLY/);
  assert.match(doc, /never yield VERIFIED, secured labellers, proven independence, a Gate B pass or a rating change/);
  assert.match(doc, /Deploy returns nothing and B64 alone moves nothing/);
  // Checklist items 51/52: A136 SVG gate + B65 verdict dry run.
  assert.match(doc, /\*\*A136 SVG semantics gate\*\*/);
  assert.match(doc, /21 pages, elements 3199, 49 svg roots, 151 svg elements all decorative aria-hidden, 49 valid viewBox, 0 title\/desc\/use\/link\/role\/id\/fragment markup, 0 defects, 0 known-legacy pins/);
  assert.match(doc, /no DOM, JS-created SVG invisible, values\/ids\/title text never echoed, no screen-reader claim/);
  assert.match(doc, /Deploy changes no page and A136 alone moves nothing/);
  assert.match(doc, /\*\*B65 Gate B verdict dry run\*\*/);
  assert.match(doc, /non-compensatory 5-leg combiner, sealed hashes\/counts only, counts alone never PASS, weakened bars refused resealed, exact partitions, recomputed never trusted/);
  assert.match(doc, /real labellers still unsecured, nobody contacted/);
  assert.match(doc, /48\/48 scenarios, margins 9\/12 vs required 6, kappa 0\.6806, resolved 52 Brier\/log-loss beating comparator; best verdict SYNTHETIC-ALL-LEGS-MET/);
  assert.match(doc, /never yield VERIFIED, a Gate B pass or a rating change/);
  assert.match(doc, /real state evaluates FAIL\/BLOCKED with all five legs named/);
  assert.match(doc, /Deploy computes no verdict and B65 alone moves nothing/);
  // Checklist items 53/54: A138 landmark gate + B66 Gate A verdict dry run.
  assert.match(doc, /\*\*A138 landmark\/navigation semantics gate\*\*/);
  assert.match(doc, /21 pages, elements 3199, 135 visible landmarks banner\/contentinfo\/main 20 each navigation 23 complementary 1 region 51, 75 named \/ 60 unnamed, 10 defects pinned known-legacy marker-scoped: skip-target-not-main x7 compiled \+ landmark-empty x3 research JS-populated/);
  assert.match(doc, /no DOM, JS-created\/populated landmarks invisible, values\/ids\/class names\/accessible names never echoed, no screen-reader claim/);
  assert.match(doc, /Deploy changes no page and A138 alone moves nothing/);
  assert.match(doc, /\*\*B66 Gate A verdict dry run\*\*/);
  assert.match(doc, /non-compensatory 11-leg combiner — 5 evidence \+ 6 named owner-decision legs, sealed hashes\/counts only, counts alone never PASS, weakened bars refused resealed, exact partitions, recomputed never trusted, deploy go hash-bound to bars \+ other ten legs/);
  assert.match(doc, /74\/74 scenarios, hand-verified suite 1630, release audit 24 checks; best verdict SYNTHETIC-ALL-LEGS-MET, verified\/gatePass\/ratingChange\/deployAuthorized pinned false/);
  assert.match(doc, /never yield VERIFIED, a Gate A pass, a rating change or deploy authorization/);
  assert.match(doc, /real state evaluates CONDITIONAL FAIL with no failed leg and all eleven legs blocked and named/);
  assert.match(doc, /Deploy computes no verdict and B66 alone moves nothing/);
  // Checklist items 55/56: A140 link-text cleanup + B67/B19 approval.
  assert.match(doc, /\*\*A140 link-text cleanup\*\*/);
  assert.match(doc, /21 pages, elements 3199, 379 anchors all named, 124 target=_blank 16 warned, 137 defects pinned known-legacy marker-scoped: target-blank-without-warning x108 on 11 pages, duplicate-link-name-different-href x26 extra hrefs on 5 pages, label-in-name-mismatch x3/);
  assert.match(doc, /no DOM, JS-created\/renamed links invisible, link text\/accessible names\/hrefs\/attribute values never echoed, no screen-reader claim/);
  assert.match(doc, /Deploy changes no page and A140 alone moves nothing/);
  assert.match(doc, /\*\*B67 rating dry run \/ B19 approval\*\*/);
  assert.match(doc, /Approve the B19 4\.5 criteria \(G2-G7\) as the real bar, recorded before results exist/);
  assert.match(doc, /non-compensatory 4\.0 either-path \+ 4\.5 legs, supported tier = min\(evidence\), sealed hashes\/counts only, counts alone never PASS, weakened bars refused resealed, selective exclusion refused, recomputed never trusted/);
  assert.match(doc, /real labellers still unsecured, nobody contacted/);
  assert.match(doc, /61\/61 scenarios, margins 9\/12 vs required 6, Brier diff 0\.0080, kappa 0\.6806; best tier 4\.5-proposed-synthetic, verified\/gatePass\/ratingChange pinned false, no plain 4\.5\/4\.2 vocabulary/);
  assert.match(doc, /never yield VERIFIED, a Gate B pass or a rating change, B19 stays proposed-not-owner-approved until Tyson approves it/);
  assert.match(doc, /real state evaluates tier 3\.8 with all eight legs blocked and named/);
  assert.match(doc, /Deploy approves nothing and B67 alone moves nothing/);
  // Checklist items 57/58: A142 text-semantics gate + B68 benchmark dry run.
  assert.match(doc, /\*\*A142 text-semantics cleanup\*\*/);
  assert.match(doc, /21 pages, elements 3199, 82 em\/strong, 20 b\/i\/u\/s\/small, 13 code, 1 blockquote, 1 q, 8 wbr, 0 time\/abbr\/address\/data\/meter\/progress\/output\/dfn\/mark\/sub\/sup\/kbd\/samp\/var\/cite, html lang 21\/21, 0 defects, 0 known-legacy pins/);
  assert.match(doc, /no DOM, JS-created\/populated inline semantics invisible, text\/datetime\/cite\/lang values, titles and attribute values never echoed, no screen-reader claim/);
  assert.match(doc, /Deploy changes no page and A142 alone moves nothing/);
  assert.match(doc, /\*\*B68 competitive-benchmark dry run\*\*/);
  assert.match(doc, /sealed identical task-set\/rubric hashes across systems, blind scoring by at least 2 independent scorers plus distinct adjudicator, kappa at least 0\.60, selective exclusion refused, multiplicity\/attempt accounting, comparator-ahead reported honestly, sealed hashes\/counts only, counts alone never PASS, weakened bars refused resealed/);
  assert.match(doc, /54\/54 scenarios, margins 9\/7\/8\/10 min 7 vs required 6, labels only Hermes\/Letta\/Perplexity\/Elicit, no external data or contact; best verdict SYNTHETIC-ONLY, verified\/superiorityProven\/gatePass\/ratingChange pinned false/);
  assert.match(doc, /never yield VERIFIED, proven superiority, a Gate B pass or a rating change, and the real state is BLOCKED with no real head-to-head run/);
  assert.match(doc, /Deploy compares nothing and B68 alone moves nothing/);
  assert.match(doc, /Deploying decides none of items 2\u201358/);
  assert.match(doc, /No decision \|/);
  assert.match(doc, /expiry alone cannot clear it/);
  assert.match(doc, /Nobody contacted until Tyson picks/);
  // Stale snapshots must not reappear as current (e423a40/84cefdf stay
  // as labelled history only, never as the deploy commit/current diff).
  assert.doesNotMatch(doc, /updated A48|updated A141|updated A139|updated A137|updated A135|updated A133|updated A131|updated A129|updated A127|updated A125|updated A123|updated A121|updated A119|updated A117|updated A115|updated A113|updated A111|updated A109|updated A107|updated A105|updated A103|updated A101|updated A99|updated A97|updated A95|updated A93|updated A91|updated A89|updated A85|updated A83|updated A81|updated A80|updated A58|updated A60|updated A63|updated A65|updated A68|updated A70|updated A71|updated A74|updated A76|updated A78|735\/735|831\/831|870\/870|888\/888|912\/912|924\/924|932\/932|958\/958|970\/970|978\/978|987\/987|1000\/1000|1008\/1008|22 eligible locked|58 eligible hash-bound|66 eligible hash-bound/);
  assert.doesNotMatch(doc, /426 commits ahead; 391 files|419 commits ahead; 385 files|412 commits ahead; 379 files|405 commits ahead; 373 files|398 commits ahead; 367 files|391 commits ahead; 361 files|384 commits ahead; 355 files|377 commits ahead; 349 files|370 commits ahead; 343 files|363 commits ahead; 337 files|356 commits ahead; 331 files|349 commits ahead; 325 files|342 commits ahead; 319 files|335 commits ahead; 313 files|328 commits ahead; 307 files|321 commits ahead; 301 files|314 commits ahead; 295 files|307 commits ahead; 289 files|300 commits ahead; 283 files|293 commits ahead; 277 files|286 commits ahead; 271 files|279 commits ahead; 265 files|272 commits ahead; 260 files|265 commits ahead; 255 files|258 commits ahead; 250 files|251 commits ahead; 245 files|244 commits ahead; 240 files|230 commits ahead; 227 files|225 commits ahead; 225 files|220 commits ahead; 222 files|149 commits ahead; 175 files|156 commits ahead; 180 files|170 commits ahead; 189 files|177 commits ahead; 194 files|185 commits ahead; 203 files|190 commits ahead; 206 files|195 commits ahead; 208 files|200 commits ahead; 211 files|205 commits ahead; 213 files|210 commits ahead; 216 files|215 commits ahead; 219 files/);
  assert.doesNotMatch(doc, /`e3ec246` plus the A85|`84cefdf` plus the A83|`45979a4` plus the A74|`e423a40` plus the A60|`8e226f1` plus the A58|`5ca481c` plus the A63|`cffd27b` plus the A65|`aee8db7` plus the A68|`4d6a0e5` plus the A70|`388c1b1` plus the A71|`8730207` plus the A76|`994724e` plus the A78|`42397f9` plus the A80|`fbc1344` plus the A81/);
  assert.doesNotMatch(doc, /4\.5\/5 (achieved|reached|earned)/i);
});
