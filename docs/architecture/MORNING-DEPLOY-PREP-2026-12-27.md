# Morning deploy prep — 2026-12-27 (NOT deployed, updated A60 @ e423a40)

Tyson: "Deploy — in the morning when all's completed." This file is the
pre-flight evidence and exact deploy/rollback procedure. Nothing here has
been deployed; production `main c72a207` / `gh-pages 531dd56` untouched
(local refs verified A60; remote unverifiable — remote-confirm gate below).
Rating **3.8/5 frozen**; Gate A CONDITIONAL FAIL, Gate B FAIL/BLOCKED
(cohort 45/60, resolved predictions N=0, independent labellers unsecured).
Deploying the branch does not change the rating or either gate, publish
any signal, or change frozen scoring.

## Owner go / no-go gate (read first)

**GO only when all of these hold, in this order:**
1. Tyson gives an explicit go naming the exact commit to deploy
   (`e423a40` plus the A60 prep refresh merged on top, or a named
   successor — if HEAD has moved beyond that, re-run this prep first;
   a general "deploy" does not name a commit).
2. Full suite re-run green at that commit (831/831 expected, see below).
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

Known limit Tyson is accepting on a go (not a hidden one): the A57
due-queue panel has fake-DOM test evidence only — no real-browser or
physical-device run yet (register A57). It is read-only and fail-closed,
and step 6 verifies it live; if Tyson wants a headless-browser pass
before deploy instead, that is a pre-deploy step to order, not assume.

## Branch state (A60 refresh, supersedes the A58 8e226f1 snapshot)
- `improve/competitive-engine-2026-12-26` @ **`e423a40`**
  (`e423a40df790b8a02952be468793936b29862478`, "A57/A58/B25 register
  (831/831 integrated, no deploy)"). A60 itself is a doc + test-pin
  refresh on `milestone/a60-deploy-prep-refresh` off `e423a40`; it
  touches no `site/` files. The deploy commit is `e423a40` with A60
  merged — the integrator records that successor hash, and Tyson's go
  must name it.
- **Diff vs `main` at `e423a40`: 156 commits ahead; 180 files changed,
  +38,590/−249** (65 `site/`, 81 `tests/`, 30 `docs/`, 1 `tools/`,
  1 `scripts/`, `netlify.toml`, `SHA256SUMS`). A60 edits only this doc
  and `tests/a48-seo-deploy-prep.test.js`, both already in that file
  set, so the file count does not grow.
- Full suite **831/831** at `e423a40` (`node --test tests/*.test.js`,
  re-run by A60 before editing). A60 adjusts the existing deploy-prep
  pin in place (same test count), so **831/831 is also the expected
  count with A60 merged** — re-run before deploy; any failure is a stop.
- Since A58 (`8e226f1`, 821/821): A57 resolution due-queue UI on the
  Intelligence page (825/825 standalone) and B25 A7 ledger-anchoring
  decision pack + hash-manifest generator (827/827 standalone),
  integrated 831/831. **The only `site/` delta since `8e226f1` is
  A57: 3 files, +148/−2** — new `site/assets/resolution-due-queue-ui.js`,
  the read-only due/overdue/upcoming panel wired into
  `site/intelligence/index.html` (zero storage writes on
  load/refresh/storage-event, `textContent` only, corrupt bytes fail
  closed and untouched, honest empty/N=0 state, self-attested/unanchored
  caveat, no resolution performed), and `site/sw.js` precaching the new
  asset with `CACHE_VERSION` bumped to `a57-v1`. B25 is docs + `tools/` +
  tests only: **no anchoring performed**, A7 stays BLOCKED (owner
  decision on method), and `tools/anchor-manifest.js` is operator
  tooling that does not ship — only `site/` is mirrored to gh-pages.
  Earlier: A47 browser retest 8/8, B20/B21 prediction locks + Gate B
  readiness, A49 security audit, A50 offline service-worker shell, A51
  offline browser verification 32/32, A52 home SW registration, B22
  locks to 50 eligible, A53 backup browser verification 60/60, B23
  void-buffer locks to 58 eligible, A54 home-SW browser verification
  82/82, A55 SW update lifecycle 88/88, A56 cross-tab integrity
  (browser 54/54), B24 resolution due-queue; A28 domains shells, A29
  sitemap/canonical, A30–A46 browser/a11y/CSP/link/route audits,
  B13–B19 labelling packet/runbook/pre-registration DRAFT. Detail:
  `docs/architecture/MILESTONE-REGISTER.md`.
- Evidence state unchanged by A57/B25: **58 eligible locked
  predictions, resolved N=0** (B23 void-buffer total; 54 in workspace
  ledger files per B24/B25 — ledger records workspace-only, not in
  this repo, documented not re-verified by A60). **Cohort 45/60**
  included (48-case minimum by 2027-02-15). No labellers secured or
  contacted (B6 blocked, owner). B19 pre-registration still DRAFT,
  owner approval required, not started.
- **Remote-confirm gate:** A60 re-ran `git ls-remote origin main
  gh-pages improve/competitive-engine-2026-12-26` 2026-12-27 ~05:26 ET
  — same failure as A43/A48/A58: `kex_exchange_identification: read:
  Connection reset by peer` via proxy 198.19.0.1:3128 (exit 128).
  **Remote production state is UNVERIFIED from here; the branch head
  may be local-only.** Local `main` = `c72a20708adc…`, local `gh-pages`
  = `531dd56979b0…`, and local `origin/main` / `origin/gh-pages`
  tracking refs match them exactly (verified A60). Deploy step 3 must
  confirm the remote before any merge; if the remote has moved, stop
  and reconcile — never merge over unknown production.

## Secret / draft / Barrow scan (A60 actually run, diff vs main at e423a40)
Run 2026-12-27 ~05:26 ET in the A60 worktree; re-run on the final
deploy commit before merging (procedure step 2).
- Filenames in the diff: no `.env`, key, credential, archive/zip,
  draft-named, or backup-data files. The only "queue"-named files are
  five B24/A57 resolution due-queue code/doc/test files
  (`site/assets/resolution-due-queue.js`,
  `site/assets/resolution-due-queue-ui.js`,
  `docs/resolution-due-queue-b24.md`,
  `tests/b24-resolution-due-queue.test.js`,
  `tests/a57-due-queue-ui.test.js`) — no queue data. The only
  "backup"-named files are six backup-inventory/restore *tests*
  (`tests/*backup*.test.js`).
- Added-line secret-pattern scan (`ghp_`/`github_pat_`/`sk-…`/`AKIA…`/
  private-key headers/`xox…`/`AIza…`): six hits, all fake fixtures in
  secret-scan tests (four `-----BEGIN RSA PRIVATE KEY-----\nMIIabc…`,
  one `…PRIVATE KEY-----\nx` corrupt-store fixture) and this doc's own
  quotation of them. No real keys or tokens found.
- Public `site/data/intelligence-signals.json`: parsed by A60 —
  `schemaVersion 2`, exactly 3 signals: **sig-001–003 only**, and the
  file has a **zero-byte diff vs `main`** (unchanged by the branch;
  `site/data/` as a whole has zero diff vs `main`). No `sig-004`+
  anywhere in `site/`, no `"status": "draft"` in `site/data/`.
  Nothing newly published; nothing auto-publishes in this deploy.
- Barrow: zero references in `site/` (grep exit 1, A60). The only
  Barrow mentions in added diff lines are the register/doc/test
  records of this scan itself. $BARROW stays unattached to ApexVoidX.
- **Frozen grader unchanged (verified A60):** `site/assets/grader.js`
  SHA-256
  `543152154773aa67029b1e901f29f9060bccc8deb4514c225a9a77b113defa30`
  — identical at `e423a40` and on `main`, zero-byte diff, matching the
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
- A57 due-queue panel: **no real-browser run** — fake-DOM tests only
  (register A57). A60 is doc + test-pin only; no layout/script change,
  so no new browser pass was run for it — stated plainly, not assumed.
- Physical phone/Chrome/Edge and screen reader still untested (A8).
  Tyson's screen is the visual verdict after deploy.

## Deploy procedure (morning, on Tyson's explicit go — exact steps)
0. Confirm the go/no-go gate above: Tyson's go names the exact deploy
   commit (`e423a40` + A60 merged, or its named successor; re-run this
   prep if HEAD moved beyond that).
1. In `~/workspace/oddity-console-repo`: `git status` clean on
   `improve/competitive-engine-2026-12-26`; `git rev-parse HEAD`
   matches the approved commit; re-run `node --test tests/*.test.js`,
   confirm **831/831** (or the successor's recorded count), 0 fail.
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
   "Deploy e423a40+A60: front door, domains, intelligence, offline SW,
   due-queue panel"),
   then `git push origin gh-pages`. Record the mirror commit hash.
   (CI site-vs-gh-pages byte identity, incl. aci.js SHA256SUMS pin,
   passes only after this mirror — A16 note. Note `site/sw.js` ships in
   this mirror at `CACHE_VERSION a57-v1`: first live load registers the
   service worker, and the version bump rolls returning visitors to the
   new shell incl. the due-queue UI asset; A55 verified the update
   lifecycle headless, physical-device SW behaviour is part of Tyson's
   screen verdict.)
6. Verify live (tjforstner-web.github.io/oddity-console/): root hero =
   domain-independent identity + 3.8/5 status strip; Crypto record one
   click; `/domains/` and `/domains/crypto/` load and link back;
   `/intelligence/` loads with honest N=0 labels and the A57 due-queue
   panel rendering its honest empty/N=0 state (refresh is read-only,
   counts are this browser's local ledger only); public JSON
   sig-001–003 only; `/sitemap.xml` and `/robots.txt` serve the new
   versions; phone-width check. Screenshot desktop + phone.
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
   whose browsers registered the new service worker (`a57-v1`) may keep
   the cached shell until the SW updates/expires — if Tyson's screen
   still shows the new shell after rollback, that is the SW cache, not
   a failed revert; hard-refresh / clear site data to confirm.
4. The improve branch itself can be kept or deleted without affecting
   production. Report both revert hashes.

## Still blocked / owner decisions (unchanged by deploy)
A6 legacy React #418 routes, A7 external ledger anchoring (B25 decision
pack + manifest generator ready; **no anchoring performed** — method
choice and the anchoring act itself are Tyson's to authorize), A8
physical UAT, B6 independent labellers/adjudicator (B17 runbook ready,
nobody contacted), B19 pre-registration approval, CE prior methodology,
Pages vs Netlify, duplicate `.html` vs `/` route pairs (A46 decision
pack). Gate B evidence remains time-bound (cohort 45/60 → 60, prediction
resolutions Jan–Jun 2027, N=0 until executed checks run).
