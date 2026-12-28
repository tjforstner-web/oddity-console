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

test("A76 deploy prep: current to 8730207, go/no-go, steps, rollback, scans", () => {
  const doc = read("docs/architecture/MORNING-DEPLOY-PREP-2026-12-27.md");
  assert.match(doc, /updated A76 @ 8730207/);
  assert.match(doc, /8730207e11d1410dda217fae1a13069e28cc8f36/);
  assert.match(doc, /exact\s+successor-commit hash, to be filled in by the coordinator/);
  assert.match(doc, /958\/958/);
  assert.match(doc, /205 commits ahead; 213 files changed,\s*\n?\s*\+47,518\/\u2212249/);
  // Zero site delta since e423a40/45979a4: A64..A76/B30-B34 ship nothing.
  assert.match(doc, /[Zz]ero `site\/` delta since `e423a40`/);
  assert.match(doc, /None of\s*\n?\s*A64\/B30\/A65\/A66\/A68\/A69\/B31\/B32\/A70\/A71\/A72\/A73\/A74\/B33\/B34 ships/);
  // A70 B31 correction pointers now superseded by B32 buffers (flagged, not re-edited in A74 scope).
  // B33 seed-scoring decision pack: owner decision, fail-closed default.
  assert.match(doc, /B33's decision pack/);
  assert.match(doc, /recommend EXCLUDE from Brier N\/gates/);
  assert.match(doc, /no decision recorded = exclusion by/);
  assert.match(doc, /Mission003 same defect flagged separately/);
  // B34 accounting complete: exact partition, gate-countable, decision open.
  assert.match(doc, /67 records = 62 scorable \+ 1 source-ineligible UK-warmest-2026 \+/);
  assert.match(doc, /4 refused-undecided \(S1\/S3\/S4\/Mission003\), eligible 66,/);
  assert.match(doc, /gate-countable today 62, buffers unchanged/);
  assert.match(doc, /decision is open before 2028-02-29 \(recommend EXCLUDE, not/);
  assert.match(doc, /dated correction pointers/);
  assert.match(doc, /now superseded\s*\n?\s*by B32 arithmetic/);
  // A66: expiry cannot clear DS-08 queue 60.
  assert.match(doc, /protected 57\/60,\s*\n?\s*expiry candidates 0/);
  assert.match(doc, /expiry cannot clear DS-08/);
  assert.match(doc, /owner review\/release net\s*\n?\s*>=11 or an owner expiry-policy change/);
  assert.match(doc, /no sealing performed, no labellers secured or contacted/);
  // B31 composition correction + B32 locks restoring gate20 buffer.
  assert.match(doc, /66 eligible hash-bound locked predictions/);
  assert.match(doc, /Jan–Jun 2027 eligible supply is 65/);
  assert.match(doc, /gate50 buffer is 15 voids/);
  assert.match(doc, /gate20\s*\n?\s*buffer is 8 voids/);
  assert.match(doc, /earliest 20th\s*\n?\s*2027-03-13/);
  assert.match(doc, /no backdated transcription/);
  assert.match(doc, /only `site\/` delta since `8e226f1`:\s*\n?\s*3 files, \+148\/\u22122/);
  assert.match(doc, /CACHE_VERSION` bumped to `a57-v1`/);
  assert.match(doc, /no anchoring performed/);
  assert.match(doc, /A57 due-queue panel: \*\*no real-browser run\*\*/);
  assert.match(doc, /A59 live run BLOCKED/);
  assert.match(doc, /A61\s+no-browser verification only/);
  assert.match(doc, /NOT deployed/);
  // Release audit actually run at 8730207, pinned with its inventory.
  assert.match(doc, /Release audit \(A76 actually run at 8730207\)/);
  assert.match(doc, /node tools\/release-audit\.js/);
  assert.match(doc, /PASS, 0 findings/);
  assert.match(doc, /55 precache entries, 21 HTML pages/);
  assert.match(doc, /446 internal refs/);
  // Front-door verification summary.
  assert.match(doc, /Front-door verification summary/);
  assert.match(doc, /domain-independent\s+intelligence engine \u2014 not a crypto project/);
  assert.match(doc, /Root \u2192 crypto record in one click: YES/);
  // Owner go/no-go gate: named commit, silence is not a go, stop list.
  assert.match(doc, /Owner go \/ no-go gate/);
  assert.match(doc, /explicit go naming the exact commit/);
  assert.match(doc, /Silence is not a go/);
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
  // A76 scan results actually run, pinned so they cannot silently rot.
  assert.match(doc, /Secret \/ draft \/ Barrow scan \(A76 actually run/);
  assert.match(doc, /14 hits, all\s*\n?\s*accounted for/);
  assert.match(doc, /sig-001\u2013003 only/);
  assert.match(doc, /zero-byte diff vs `main`/);
  assert.match(doc, /Barrow: zero references in `site\/` \(grep exit 1, A76\)/);
  assert.match(doc, /543152154773aa67029b1e901f29f9060bccc8deb4514c225a9a77b113defa30/);
  assert.match(doc, /[Ff]rozen grader unchanged \(verified A76\)/);
  assert.match(doc, /66 eligible hash-bound locked predictions,\s*\n?\s*resolved N=0/);
  assert.match(doc, /[Cc]ohort 51\/60,\s*\n?\s*queue 60 \u2014 counts only/);
  assert.match(doc, /48-minimum met/);
  assert.match(doc, /[Qq]ueue 60\s*\n?\s*pending is draft count/);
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
  assert.match(doc, /B33 S1\/S3\/S4 seed-scoring decision/);
  assert.match(doc, /A6 legacy React #418/);
  assert.match(doc, /A7 external ledger anchoring/);
  assert.match(doc, /A8 physical-device UAT/);
  assert.match(doc, /Pages vs Netlify/);
  // Stale snapshots must not reappear as current (e423a40/8e226f1 stay
  // as labelled history only, never as the deploy commit/current diff).
  assert.doesNotMatch(doc, /updated A48|updated A58|updated A60|updated A63|updated A65|updated A68|updated A70|updated A71|updated A74|735\/735|831\/831|870\/870|888\/888|912\/912|924\/924|932\/932|22 eligible locked|58 eligible hash-bound/);
  assert.doesNotMatch(doc, /149 commits ahead; 175 files|156 commits ahead; 180 files|170 commits ahead; 189 files|177 commits ahead; 194 files|185 commits ahead; 203 files|190 commits ahead; 206 files|195 commits ahead; 208 files|200 commits ahead; 211 files/);
  assert.doesNotMatch(doc, /`45979a4` plus the A74|`e423a40` plus the A60|`8e226f1` plus the A58|`5ca481c` plus the A63|`cffd27b` plus the A65|`aee8db7` plus the A68|`4d6a0e5` plus the A70|`388c1b1` plus the A71/);
  assert.doesNotMatch(doc, /4\.5\/5 (achieved|reached|earned)/i);
});
