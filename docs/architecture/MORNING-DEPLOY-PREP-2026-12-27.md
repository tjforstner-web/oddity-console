# Morning deploy prep — 2026-12-27 (NOT deployed, updated A58 @ 8e226f1)

Tyson: "Deploy — in the morning when all's completed." This file is the
pre-flight evidence and exact deploy/rollback procedure. Nothing here has
been deployed; production `main c72a207` / `gh-pages 531dd56` untouched
(local refs verified A58; remote unverifiable — remote-confirm gate below).
Rating **3.8/5 frozen**; Gate A CONDITIONAL FAIL, Gate B FAIL/BLOCKED
(cohort 45/60, resolved predictions N=0, independent labellers unsecured).
Deploying the branch does not change the rating or either gate, publish
any signal, or change frozen scoring.

## Owner go / no-go gate (read first)

**GO only when all of these hold, in this order:**
1. Tyson gives an explicit go naming the exact commit to deploy
   (`8e226f1` plus the A58 prep refresh merged on top, or a named
   successor — if HEAD has moved beyond that, re-run this prep first;
   a general "deploy" does not name a commit).
2. Full suite re-run green at that commit (821/821 expected, see below).
3. Secret/draft/Barrow scan + public-JSON check re-run clean on the
   final diff vs `main`.
4. Remote-confirm gate passes: remote `main` still `c72a207` and remote
   `gh-pages` still `531dd56` (step 3 of the procedure).

**NO-GO / STOP if any of these occur:** Tyson has not named the commit;
any test fails; the remote has moved or cannot be confirmed after
retries with strict SSH host-key checking; the scan finds a real secret,
draft, queue data, or Barrow reference in `site/`; public JSON is not
sig-001–003 only; the frozen grader hash differs from the pinned value
below. On stop: report plainly, change nothing in production, wait for
Tyson. Silence is not a go.

## Branch state (A58 refresh, supersedes the A48 0fd65fa snapshot)
- `improve/competitive-engine-2026-12-26` @ **`8e226f1`**
  (`8e226f1f791e40fe95b3cbdb63c618c2ee90f246`, "A55/A56/B24 register
  (821/821 integrated, no deploy)"). A58 itself is a doc + test-pin
  refresh on `milestone/a58-deploy-prep-refresh` off `8e226f1`; it
  touches no `site/` files. The deploy commit is `8e226f1` with A58
  merged — the integrator records that successor hash, and Tyson's go
  must name it.
- **Diff vs `main` at `8e226f1`: 149 commits ahead; 175 files changed,
  +37,558/−249** (64 `site/`, 79 `tests/`, 29 `docs/`, 1 `scripts/`,
  `netlify.toml`, `SHA256SUMS`). A58 edits only this doc and
  `tests/a48-seo-deploy-prep.test.js`, both already in that file set,
  so the file count does not grow.
- Full suite **821/821** at `8e226f1` (`node --test tests/*.test.js`).
  A58 adjusts the existing deploy-prep pin in place (same test count),
  so **821/821 is also the expected count with A58 merged** — re-run
  before deploy; any failure is a stop.
- Since A48 (`0fd65fa`, 740/740 with A48 pins): A47 browser retest
  8/8, B20/B21 prediction locks + Gate B readiness, A49 security audit,
  A50 offline service-worker shell, A51 offline browser verification
  32/32, A52 home SW registration, B22 locks to 50 eligible, A53 backup
  browser verification 60/60, B23 void-buffer locks to 58 eligible,
  A54 home-SW browser verification 82/82, A55 SW update lifecycle
  88/88, A56 cross-tab integrity (browser 54/54), B24 resolution
  due-queue. Earlier: A28 domains shells, A29 sitemap/canonical,
  A30–A46 browser/a11y/CSP/link/route audits, B13–B19 labelling
  packet/runbook/pre-registration DRAFT. Detail:
  `docs/architecture/MILESTONE-REGISTER.md`.
- Evidence state: **58 eligible locked predictions, resolved N=0**
  (B23 void-buffer total; ledger records workspace-only, not in this
  repo — documented, not re-verified by A58). **Cohort 45/60** included
  (48-case minimum by 2027-02-15). No labellers secured or contacted
  (B6 blocked, owner). B19 pre-registration still DRAFT, owner approval
  required, not started.
- **Remote-confirm gate:** A58 re-ran `git ls-remote origin main
  gh-pages improve/competitive-engine-2026-12-26` 2026-12-27 ~05:21 ET
  — same failure as A43/A48: `kex_exchange_identification: read:
  Connection reset by peer` via proxy 198.19.0.1:3128 (exit 128).
  **Remote production state is UNVERIFIED from here; the branch head
  may be local-only.** Local `main` = `c72a20708adc…`, local `gh-pages`
  = `531dd56979b0…`, and local `origin/main` / `origin/gh-pages`
  tracking refs match them exactly (verified A58). Deploy step 3 must
  confirm the remote before any merge; if the remote has moved, stop
  and reconcile — never merge over unknown production.

## Secret / draft / Barrow scan (A58 actually run, diff vs main at 8e226f1)
Run 2026-12-27 ~05:21 ET in the A58 worktree; re-run on the final
deploy commit before merging (procedure step 2).
- Filenames in the diff: no `.env`, key, credential, archive/zip, or
  backup-data files. The only "queue"-named files are the B24
  resolution due-queue code/doc/test
  (`site/assets/resolution-due-queue.js`,
  `docs/resolution-due-queue-b24.md`,
  `tests/b24-resolution-due-queue.test.js`) — no queue data. The only
  "backup"-named files are six backup-inventory/restore *tests*
  (`tests/*backup*.test.js`).
- Added-line secret-pattern scan (`ghp_`/`github_pat_`/`sk-…`/`AKIA…`/
  private-key headers/`xox…`/`AIza…`): only fake fixtures in
  secret-scan tests (`-----BEGIN RSA PRIVATE KEY-----\nMIIabc…`, one
  `…PRIVATE KEY-----\nx` corrupt-store fixture) and this doc's own
  quotation of them. No real keys or tokens found.
- Public `site/data/intelligence-signals.json`: parsed by A58 —
  `schemaVersion 2`, exactly 3 signals: **sig-001–003 only**, and the
  file has a **zero-byte diff vs `main`** (unchanged by the branch).
  No `sig-004`+ anywhere in `site/`, no `"status": "draft"` in
  `site/data/`. Nothing newly published; nothing auto-publishes in
  this deploy.
- Barrow: zero references in `site/` (grep exit 1, A58). The only
  Barrow mentions in added diff lines are the register/doc records of
  this scan itself. $BARROW stays unattached to ApexVoidX.
- **Frozen grader unchanged (verified A58):** `site/assets/grader.js`
  SHA-256
  `543152154773aa67029b1e901f29f9060bccc8deb4514c225a9a77b113defa30`
  — identical at `8e226f1` and on `main`, zero-byte diff, matching the
  pinned baseline in `docs/avx-m45-baseline-and-evidence.md`. No
  scoring change anywhere in the branch; no compiled/minified file
  hand-edited.

## SEO final audit (A48, unchanged since; pinned by tests)
Root / intelligence / domains / domains-crypto: unique
domain-independent titles (no crypto-first title outside the crypto
shell), meta descriptions 149–168 chars keeping "domain-independent /
not a crypto project", single self-canonical per page matching
`og:url`, `index,follow`, full OG/Twitter sets incl.
`og:image:type/width/height` (cover-gem.jpg 1808×946) and
`twitter:site`/`twitter:creator` `@ApexVoidX`, sitemap lists all four
routes, robots allows all + sitemap directive, noindex scanner/research
excluded from sitemap. JSON-LD: valid WebSite block on root only,
CSP hash-pinned; domains shells stay `script-src 'none'` / no-`<script>`
by design (A28/A37) — do not widen the CSP envelope for marginal schema
without updating page CSPs + netlify.toml + pins together. Pinned by
`tests/a48-seo-deploy-prep.test.js`. Limits: static audit only — no live
crawler, social-card preview, or search-console check (site not
deployed); duplicate `.html` vs `/` route pairs remain an owner decision
(A46), untouched here.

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
- Front door A44: 36/36 PASS; A42 head-link retest 102/102; A47
  brand-mark retest 8/8; A51 true-offline 32/32; A53 backup browser
  60/60; A54 home-SW browser 82/82; A55 SW update lifecycle 88/88;
  A56 cross-tab browser 54/54 — desktop + phone widths where stated in
  the register, zero JS/network errors in those runs. Evidence dirs
  named in the register.
- A58 is doc + test-pin only; no layout/script change, so no new
  browser pass was run for it — stated plainly, not assumed.
- Physical phone/Chrome/Edge and screen reader still untested (A8).
  Tyson's screen is the visual verdict after deploy.

## Deploy procedure (morning, on Tyson's explicit go — exact steps)
0. Confirm the go/no-go gate above: Tyson's go names the exact deploy
   commit (`8e226f1` + A58 merged, or its named successor; re-run this
   prep if HEAD moved beyond that).
1. In `~/workspace/oddity-console-repo`: `git status` clean on
   `improve/competitive-engine-2026-12-26`; `git rev-parse HEAD`
   matches the approved commit; re-run `node --test tests/*.test.js`,
   confirm **821/821** (or the successor's recorded count), 0 fail.
2. Re-run the secret/draft/Barrow scan above on the final diff vs main;
   confirm public JSON still sig-001–003 only and the frozen grader
   SHA-256 still `54315215…defa30`.
3. **Remote-confirm gate / push branch:** push the branch with strict
   SSH host-key checking:
   `git push origin improve/competitive-engine-2026-12-26`.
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
   "Deploy 8e226f1+A58: front door, domains, intelligence, offline SW"),
   then `git push origin gh-pages`. Record the mirror commit hash.
   (CI site-vs-gh-pages byte identity, incl. aci.js SHA256SUMS pin,
   passes only after this mirror — A16 note. Note `site/sw.js` ships in
   this mirror: first live load registers the service worker; A55
   verified the update lifecycle headless, physical-device SW behaviour
   is part of Tyson's screen verdict.)
6. Verify live (tjforstner-web.github.io/oddity-console/): root hero =
   domain-independent identity + 3.8/5 status strip; Crypto record one
   click; `/domains/` and `/domains/crypto/` load and link back;
   `/intelligence/` loads with honest N=0 / 58-locked labels; public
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
   JSON still sig-001–003 only; screenshot for Tyson. Note: visitors
   whose browsers registered the new service worker may keep the cached
   shell until the SW updates/expires — if Tyson's screen still shows
   the new shell after rollback, that is the SW cache, not a failed
   revert; hard-refresh / clear site data to confirm.
4. The improve branch itself can be kept or deleted without affecting
   production. Report both revert hashes.

## Still blocked / owner decisions (unchanged by deploy)
A6 legacy React #418 routes, A7 external ledger anchoring, A8 physical
UAT, B6 independent labellers/adjudicator (B17 runbook ready, nobody
contacted), B19 pre-registration approval, CE prior methodology, Pages
vs Netlify, duplicate `.html` vs `/` route pairs (A46 decision pack).
Gate B evidence remains time-bound (cohort 45/60 → 60, prediction
resolutions Jan–Jun 2027, N=0 until executed checks run).
