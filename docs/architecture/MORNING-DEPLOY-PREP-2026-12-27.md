# Morning deploy prep — 2026-12-27 (NOT deployed, updated A48 @ 0fd65fa)

Tyson: "Deploy — in the morning when all's completed." This file is the
pre-flight evidence and exact deploy/rollback procedure. Nothing here has
been deployed; production `main c72a207` / `gh-pages 531dd56` untouched
(local refs verified A48; remote unverifiable — remote-confirm gate below).
Rating **3.8/5 frozen**; Gate A CONDITIONAL FAIL, Gate B FAIL/BLOCKED
(cohort 45/60, resolved predictions N=0, independent labellers unsecured).
Deploying the branch does not change the rating or either gate.

## Branch state (A48 refresh, supersedes the A43 c121028 snapshot)
- `improve/competitive-engine-2026-12-26` @ **`0fd65fa`**
  (`0fd65faab5f3a373fc734500f0363e99709ef8da`, "A45/A46 register").
- 124 commits ahead of `main`; 150 files, +33,091/−225 vs main.
- Full suite **735/735** at 0fd65fa (`node --test tests/*.test.js`);
  **740/740** with the A48 SEO/deploy-prep pins added on top (re-run in
  the A48 worktree, 0 fail). Re-run before deploy; any failure is a stop.
- Since A43 (c121028, 700/700): A42 browser retest of A41 head links,
  B18 resolution readiness (22 locks, N=0), A44 front-door final verify
  36/36, A45 performance/page-weight budgets, A46 duplicate-route +
  React #418 owner decision pack, B19 replication/4.5 pre-registration
  DRAFT (owner approval required, not started). Earlier: A28 domains
  shells, A29 sitemap/canonical, A30–A41 browser/a11y/CSP/link audits,
  B13–B17 labelling packet/runbook. Detail:
  `docs/architecture/MILESTONE-REGISTER.md`.
- Evidence state: **22 eligible locked predictions, resolved N=0**
  (ledger records workspace-only, not in this repo). **Cohort 45/60**
  included (48-case minimum by 2027-02-15). No labellers secured or
  contacted (B6 blocked, owner).
- **Remote-confirm gate:** A48 re-ran `git ls-remote origin` 2026-12-27
  ~04:21 ET — same failure as A43 (~03:15, ~04:10 ET):
  `kex_exchange_identification: read: Connection reset by peer` via proxy
  198.19.0.1:3128. **Remote production state is UNVERIFIED from here;
  the branch head may be local-only.** Local `main` =
  `c72a20708adc…`, local `gh-pages` = `531dd56979b0…`, and local
  `origin/main` / `origin/gh-pages` tracking refs match them exactly.
  Deploy step 3 must confirm the remote before any merge; if the remote
  has moved, stop and reconcile — never merge over unknown production.

## Secret / draft / Barrow scan (A48 re-run, diff vs main at 0fd65fa)
- No `.env`, key, credential, queue, draft, backup-data, or zip files in
  the diff. The only "backup"-named files are backup-inventory *tests*
  (`tests/*backup*.test.js`).
- Added-line secret-pattern scan (`ghp_`/`sk-`/`AKIA`/private-key
  headers): only fake fixtures in secret-scan tests
  (`-----BEGIN RSA PRIVATE KEY-----\nMIIabc…`). No real keys or tokens.
- Public `site/data/intelligence-signals.json`: sig-001–003 only
  (verified by parsing the JSON, A48). No drafts, nothing newly
  published; nothing auto-publishes in this deploy.
- Barrow: zero references in `site/` (grep exit 1, A48). $BARROW stays
  unattached to ApexVoidX.
- Frozen grader untouched; no scoring change in A48 (SEO metadata +
  this doc + pins only; no compiled/minified file hand-edited).

## SEO final audit (A48, root / intelligence / domains / domains-crypto)
Already correct before A48: unique domain-independent titles (no
crypto-first title outside the crypto shell), single self-canonical per
page matching `og:url`, `index,follow`, full OG/Twitter sets, sitemap
lists all four routes (directory form, no `.html`), robots allows all +
sitemap directive, noindex scanner/research excluded from sitemap.
Fixed source-only in A48, pinned by `tests/a48-seo-deploy-prep.test.js`:
- Meta descriptions shortened from 208–251 chars (truncation) to
  149–168, keeping "domain-independent / not a crypto project" and the
  crypto-one-domain qualifier.
- Intelligence `<title>` brand aligned: "Oddity Intelligence Engine
  (Beta) — ApexVoidX" (was "… — Oddity Console"; OG already ApexVoidX).
- `og:image:type/width/height` added on all four (cover-gem.jpg
  verified in-tree: JPEG 1808×946); `twitter:site`/`twitter:creator`
  `@ApexVoidX` added (handle verified from the root page's own links).
- JSON-LD audited: root carries a valid WebSite block (url = canonical,
  domain-independent description, en-CA), CSP hash-pinned. Subpages
  deliberately carry none: the domains shells are `script-src 'none'` /
  no-`<script>` by design (A28/A37) and every inline block site-wide is
  hash-pinned (A37/A40/DS-11), so A48 does not widen the CSP envelope
  for marginal WebPage schema. Adding it later means updating page
  CSPs + netlify.toml header + those pins together.
Limits: static audit only — no live crawler, social-card preview, or
search-console check (site not deployed); duplicate `.html` vs `/`
route pairs remain an owner decision (A46), untouched here.

## Pre-flight (reviewer's three checks)
1. **Root → crypto record in one click: YES.** Hero status strip and
   Domains section link `Crypto record →` to `#merged-story` on the root
   page; System ▸ Domains links to `/domains/`, which links onward to
   `/domains/crypto/` (shell page, record not duplicated). Old bookmarks
   still land on the record; no URL breaks.
2. **Moved crypto page / `<base href>`: NOT APPLICABLE** — the record was
   not moved; `/domains/crypto/` is a shell that points back to it. A38
   link audit: 605 local refs, 0 unresolvable; A41/A42: JS-constructed
   local URLs audited/pinned (compiled-bundle head literals
   `/favicon.svg`, `/__grok/*` pinned known-broken, not hand-edited
   per rule 6).
3. **Nav back: YES.** Primary nav Intelligence / Vault / Scanner /
   System + Record/Lab dropdowns on root; intelligence and domains pages
   link back to root (browser-verified, below).

## Browser evidence (headless Chromium, local `site/`, no network)
- **Front door A44: 36/36 PASS** @c121028 — home → `/domains/` →
  `/domains/crypto/`, desktop 1440×900 + phone 390×844, zero JS/network
  errors, screenshots inspected. A42 head-link retest 102/102; A39
  A36–A38 retest 160/160; A35 accessibility 66/66; A32 human-audit
  panel 39/39. Evidence dirs named in the register.
- A48 SEO changes are head-metadata only; no layout/script change, so
  no new browser pass was run for them — stated plainly, not assumed.
- Physical phone/Chrome/Edge and screen reader still untested (A8).
  Tyson's screen is the visual verdict after deploy.

## Deploy procedure (morning, on Tyson's explicit go — exact steps)
0. Confirm Tyson's go names this branch/commit (`0fd65fa` plus the A48
   SEO commit, or its successor if the register advanced; re-run this
   prep if HEAD moved beyond that).
1. In `~/workspace/oddity-console-repo`: `git status` clean on
   `improve/competitive-engine-2026-12-26`; `git rev-parse HEAD`
   matches the approved commit; re-run `node --test tests/*.test.js`,
   confirm all green (735/735 at 0fd65fa + A48 pins).
2. Re-run the secret/draft/Barrow scan above on the final diff vs main;
   confirm public JSON still sig-001–003 only.
3. **Remote-confirm gate:** push the branch with strict SSH host-key
   checking: `git push origin improve/competitive-engine-2026-12-26`.
   If the proxy resets the connection, retry; **never bypass host-key
   verification** (no `StrictHostKeyChecking=no`, no known-hosts edits
   to force it through). Then `git ls-remote origin main gh-pages` and
   confirm remote `main` is still `c72a207` and remote `gh-pages` still
   `531dd56` — if either moved, STOP and reconcile before merging.
4. Merge into main (no force-push, no rebase of production):
   `git checkout main && git merge --no-ff improve/competitive-engine-2026-12-26`
   then `git push origin main`. Record the merge commit hash.
5. Mirror `site/` to gh-pages root in the gh-pages worktree
   (`~/workspace/oddity-gh-pages`): sync `site/` contents to the
   worktree root deleting files removed from `site/` (e.g.
   `rsync -a --delete --exclude .git ~/workspace/oddity-console-repo/site/ ~/workspace/oddity-gh-pages/`),
   `git status` review of every changed/deleted file, commit (e.g.
   "Deploy 0fd65fa+A48: front door, domains, intelligence, SEO"), then
   `git push origin gh-pages`. Record the mirror commit hash.
   (CI site-vs-gh-pages byte identity, incl. aci.js SHA256SUMS pin,
   passes only after this mirror — A16 note.)
6. Verify live (tjforstner-web.github.io/oddity-console/): root hero =
   domain-independent identity + 3.8/5 status strip; Crypto record one
   click; `/domains/` and `/domains/crypto/` load and link back;
   `/intelligence/` loads with honest N=0 / 22-locked labels; public
   JSON sig-001–003 only; `/sitemap.xml` and `/robots.txt` serve the
   new versions; phone-width check. Screenshot desktop + phone.
7. **Tyson screen verdict:** send Tyson the live screenshots/URL and
   wait for his verdict on what he actually sees (his screen outranks
   headless checks). If he reports a difference, fix that exact
   difference or roll back — do not argue verification against his
   screen. Nothing auto-publishes; no signal status changes; rating
   stays 3.8/5; gates unchanged. Report merge + mirror hashes.

## Rollback (exact)
Pre-deploy production: `main c72a207`, `gh-pages 531dd56`.
1. `git checkout main && git revert -m 1 <merge-commit> && git push origin main`
   (revert, never force-push/reset production).
2. In the gh-pages worktree: `git revert <mirror-commit> && git push origin gh-pages`.
3. Verify live site is back to the 3D-theme production state and public
   JSON still sig-001–003 only; screenshot for Tyson.
4. The improve branch itself can be kept or deleted without affecting
   production. Report both revert hashes.

## Still blocked / owner decisions (unchanged by deploy)
A6 legacy React #418 routes, A7 external ledger anchoring, A8 physical
UAT, B6 independent labellers/adjudicator (B17 runbook ready, nobody
contacted), B19 pre-registration approval, CE prior methodology, Pages
vs Netlify, duplicate `.html` vs `/` route pairs (A46 decision pack).
Gate B evidence remains time-bound (cohort 45/60 → 60, prediction
resolutions Jan–Mar 2027, N=0 until executed checks run).
