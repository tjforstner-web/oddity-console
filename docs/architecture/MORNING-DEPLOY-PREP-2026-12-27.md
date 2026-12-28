# Morning deploy prep — 2026-12-27 (NOT deployed, updated A76 @ 8730207)

Tyson: "Deploy — in the morning when all's completed." This file is the
pre-flight evidence and exact deploy/rollback procedure. Nothing here has
been deployed; production `main c72a207` / `gh-pages 531dd56` untouched
(local refs verified A76; remote unverifiable — remote-confirm gate below).
Rating **3.8/5 frozen**; Gate A CONDITIONAL FAIL, Gate B FAIL/BLOCKED
(cohort 51/60 counts-only, resolved predictions N=0, independent
labellers unsecured). Deploying the branch does not change the rating or
either gate, publish any signal, or change frozen scoring.

## Owner go / no-go gate (read first)

**GO only when all of these hold, in this order:**
1. Tyson gives an explicit go naming the exact commit to deploy
   (this A76 refresh is off `8730207`; the deploy commit is `8730207`
   with A76 merged plus the register commit on top — that exact
   successor-commit hash, to be filled in by the coordinator once
   merged/registered, is what Tyson's go must name. If HEAD has moved
   beyond that successor, re-run this prep first; a general "deploy"
   does not name a commit, and silence is not a go).
2. Full suite re-run green at that commit (958/958 at `8730207`, see below).
3. `node tools/release-audit.js` re-run PASS (0 findings) plus the
   secret/draft/Barrow scan and public-JSON check re-run clean on the
   final diff vs `main`.
4. Remote-confirm gate passes: remote `main` still `c72a207` and remote
   `gh-pages` still `531dd56` (step 3 of the procedure).

**NO-GO / STOP if any of these occur:** Tyson has not named the commit;
any test fails; release-audit reports any finding; the remote has moved
or cannot be confirmed after retries with strict SSH host-key checking;
the scan finds a real secret, draft, queue data, or Barrow reference in
`site/`; public JSON is not sig-001–003 only; the frozen grader hash
differs from the pinned value below. On stop: report plainly, change
nothing in production, wait for Tyson. Silence is not a go.

Known limit Tyson is accepting on a go (not a hidden one): the A57
due-queue panel still has no real-browser or physical-device run. A59's
live browser run is BLOCKED on browser-download approval (0 assertions
run, no screenshots); A61 verified the panel without a browser (real
HTML parsed, page script chain in a Node vm, HTML sinks trapped —
counts/corrupt/XSS/zero-writes proven, layout/real CSP/SW/physical
unproven). The panel is read-only and fail-closed, and step 6 verifies
it live; if Tyson wants the A59 headless-browser pass before deploy
instead, approving that browser download is a pre-deploy step to order,
not assume.

## Branch state (A76 refresh, supersedes the A74 45979a4 snapshot)
- `improve/competitive-engine-2026-12-26` @ **`8730207`**
  (`8730207e11d1410dda217fae1a13069e28cc8f36`, "A73/A74/B34 register
  (958/958 integrated, no deploy)"). A76 itself is a
  doc + test-pin refresh only, on `milestone/a76-deploy-prep` off
  `8730207`; it touches no `site/` files. The deploy commit is
  `8730207` with A76 merged plus the register commit on top — that
  exact successor-commit hash is to be filled in by the coordinator
  and Tyson's go must name it exactly.
  A go naming only `8730207` does not cover a successor whose contents
  differ, and silence is not a go.
- **Diff vs `main` at `8730207`: 205 commits ahead; 213 files changed,
  +47,518/−249** (65 `site/`, 95 `tests/`, 41 `docs/`, 9 `tools/`,
  1 `scripts/`, `netlify.toml`, `SHA256SUMS`). A76 edits only this
  doc and `tests/a48-seo-deploy-prep.test.js`, both already in that
  file set, so the file count does not grow (insertion count shifts
  by A76's own edits — re-measure on the successor).
- Full suite **958/958** at `8730207` (`node --test tests/*.test.js`,
  re-run by A76 before editing, 0 fail; the increase since A74's
  947/947 base is B34's 11 Mission003/UK-warmest accounting tests).
  A76 adjusts the existing deploy-prep pin in place (same test
  count), so 958/958 remains the expected integrated count on the
  A76 successor — re-run before deploy; any failure is a stop.
- **Zero `site/` delta since `e423a40`** and since `45979a4` (A76
  verified: `git diff e423a40..8730207 -- site/` and
  `git diff 45979a4..8730207 -- site/` are both empty, 0 bytes). The
  8 files changed since `45979a4` are docs/tests/tools only: A74 prep
  refresh, B34 Mission003/UK-warmest accounting (doc + guard tool +
  11 tests + B33 doc/guard touch-ups), plus register updates; A73 is
  workspace-only queue-expiry failure handling, not in this repo.
  **None of
  A64/B30/A65/A66/A68/A69/B31/B32/A70/A71/A72/A73/A74/B33/B34 ships**: only `site/` is
  mirrored to gh-pages, and the queue/labeller/ledger tools and
  records are operator tooling / workspace-only. A64/A66 are
  counts-only (queue 60 pending, protected 57/60, expiry candidates
  0 — expiry cannot clear DS-08; owner review/release net >=11 or a
  policy change is required, see evidence state below); B30 is a
  synthetic dry run:
  no sealing performed, no labellers secured or contacted, nothing
  resolved early. A7 anchoring: **no anchoring performed**, still
  BLOCKED on Tyson's method decision. Earlier: A59 due-queue browser
  pins (live run BLOCKED, above), B26 Gate B readiness, A60 prep
  refresh, A61 due-queue alternative verification, A62 release-audit
  tool, B27 January resolution executed-check packet, A57 due-queue
  UI (only `site/` delta since `8e226f1`: 3 files, +148/−2;
  `site/sw.js` `CACHE_VERSION` bumped to `a57-v1`), B25 anchoring
  decision pack, A47 browser retest 8/8, B20–B24 prediction
  locks/Gate B readiness/due-queue, A49 security audit, A50 offline
  service-worker shell, A51 offline browser 32/32, A52 home SW
  registration, A53 backup browser 60/60, A54 home-SW browser 82/82,
  A55 SW update lifecycle 88/88, A56 cross-tab integrity (browser
  54/54), A28 domains shells, A29 sitemap/canonical, A30–A46
  browser/a11y/CSP/link/route audits, B13–B19 labelling
  packet/runbook/pre-registration DRAFT. Detail:
  `docs/architecture/MILESTONE-REGISTER.md`.
- Evidence state: **66 eligible hash-bound locked predictions,
  resolved N=0** — B31 corrected the composition (54 chained records
  + S1/S3/S4 + Mission003; UK-warmest-2026 `brierEligible:false`),
  then B32 added 8 comparator-anchored Jan–Mar 2027 locks (62-record
  chain, 0 duplicates), so Jan–Jun 2027 eligible supply is 65,
  gate50 buffer is 15 voids (earliest 50th 2027-06-02), and gate20
  buffer is 8 voids (28 due by 2027-03-17, earliest 20th
  2027-03-13). Locked is not resolved and not independent
  (macro 11/66, sports 15/66; correlation links declared in B32).
  S1/S3/S4 have no comparator/tie/void rules in their schema —
  B33's decision pack now frames the owner scoring decision needed
  before they resolve (recommend EXCLUDE from Brier N/gates;
  prospective comparator only if anchored + disclosed; fixed 0.50
  strawman not recommended; no decision recorded = exclusion by
  fail-closed refusal; Mission003 same defect flagged separately),
  no backdated transcription. B34 completed the accounting:
  67 records = 62 scorable + 1 source-ineligible UK-warmest-2026 +
  4 refused-undecided (S1/S3/S4/Mission003), eligible 66,
  gate-countable today 62, buffers unchanged; Mission003's owner
  decision is open before 2028-02-29 (recommend EXCLUDE, not
  decided, no backdating). A70's dated correction pointers in five
  current-facing docs quote the B31 buffers and are now superseded
  by B32 arithmetic above; A76 scope is this doc + test pin only,
  so those pointers were not re-edited here — integrator/owner to
  refresh them separately if wanted. Historical milestone records
  were left unchanged.
  Ledger records workspace-only, not in this repo. **Cohort 51/60,
  queue 60 — counts only**, latest count supplied 2026-12-27 and now
  recorded in the register (A64/B30/A66 rows; no newer count in
  the rounds through `8730207`): 51 included, 3 excluded,
  9 short of the 60 target. 51 exceeds the
  48-case minimum numerically (48-minimum met), but Gate B stays
  FAIL/BLOCKED: cohort incomplete, no sealed labels, no labellers
  secured or contacted (B6 blocked, owner), B19 pre-registration
  still DRAFT, owner approval required, not started. Queue 60
  pending is draft count, not 60 decisions, and is over the DS-08
  threshold; A66 proved expiry cannot clear it (protected 57/60,
  expiry candidates 0) — clearing needs owner review/release net
  >=11 or an owner expiry-policy change. Nothing auto-publishes.
- **Remote-confirm gate:** A76 re-ran `git ls-remote origin main
  gh-pages improve/competitive-engine-2026-12-26` once 2026-12-28
  ~00:49 ET with strict host-key checking — same failure as
  A43/A48/A58/A60/A63/A65/A68/A70/A71/A74:
  `kex_exchange_identification:
  read: Connection reset by peer` via proxy 198.19.0.1:3128 (exit 128).
  Strict SSH host-key checking was not bypassed. **Remote production
  state is UNVERIFIED from here; the branch head may be local-only.**
  Local `main` = `c72a20708adc…`, local `gh-pages`
  = `531dd56979b0…`, and local `origin/main` / `origin/gh-pages`
  tracking refs match them exactly (verified A76). Deploy step 3 must
  confirm the remote before any merge; if the remote has moved, stop
  and reconcile — never merge over unknown production.

## Release audit (A76 actually run at 8730207)
`node tools/release-audit.js` 2026-12-28 ~00:49 ET: **PASS, 0 findings,
exit 0** — 9 SHA256SUMS entries, 55 precache entries, 21 HTML pages
(CSP), 53 source JS, 11 sitemap URLs, 446 internal refs; signals
sig-001–003 only, Barrow zero in `site/`, grader hash matches frozen
pin (below). Limits (tool header): static/regex inventory — a sink or
URL assembled purely at runtime can evade it, CSP is the runtime
backstop; fragment targets/srcset/CSS `url()`/JS-constructed URLs are
covered by A38/css-assets/A41, not re-checked here; external link
liveness never fetched; same-model tooling is not independent
verification. Re-run on the final deploy commit (procedure step 2);
any finding is a stop, and a grader-hash mismatch means investigate —
never re-pin to make the audit pass.

## Secret / draft / Barrow scan (A76 actually run, diff vs main at 8730207)
Run 2026-12-28 ~00:49 ET in the A76 worktree; re-run on the final
deploy commit before merging (procedure step 2).
- Filenames in the diff: no `.env`, key, credential, archive/zip,
  draft-named, or backup-data files. The only "queue"-named files are
  thirteen queue code/doc/test files (resolution due-queue
  B24/A57/A59/A61 plus DS-08 triage/protection A64/A66 docs, tools
  and tests) — no queue data. The only "backup"-named files are six
  backup-inventory/restore *tests* (`tests/*backup*.test.js`).
- Added-line secret-pattern scan (broader substring grep
  `ghp_|github_pat_|sk-[A-Za-z0-9]|AKIA[0-9A-Z]|BEGIN [A-Z ]*PRIVATE
  KEY|xox[baprs]-|AIza` on added diff lines): 14 hits, all
  accounted for — four fake private-key fixtures and one
  corrupt-store fixture in secret-scan tests, two test constructions
  of fake token prefixes, three secret-pattern regex definitions
  (release-audit / tests), one CSS `mask-image` false positive, and
  three lines of this doc at `8730207` quoting the patterns/fixtures
  (unchanged since A74; B34's new doc/tool/tests added no hits).
  No real keys or tokens found. (Recount on the A76 successor: this
  doc's own quoted patterns are part of the diff.)
- Public `site/data/intelligence-signals.json`: parsed by A76 —
  `schemaVersion 2`, exactly 3 signals: **sig-001–003 only**, each
  `published:true`, and the file has a **zero-byte diff vs `main`**
  (unchanged by the branch; `site/data/` as a whole has zero diff vs
  `main`). No `sig-004`+ anywhere in `site/`, no `"status": "draft"`
  in `site/data/`. Nothing newly published; nothing auto-publishes in
  this deploy.
- Barrow: zero references in `site/` (grep exit 1, A76). The only
  Barrow mentions in added diff lines are the register/doc/test
  records of this scan itself. $BARROW stays unattached to ApexVoidX.
- **Frozen grader unchanged (verified A76):** `site/assets/grader.js`
  SHA-256
  `543152154773aa67029b1e901f29f9060bccc8deb4514c225a9a77b113defa30`
  — identical at `8730207` and on `main`, zero-byte diff, matching the
  pinned baseline in `docs/avx-m45-baseline-and-evidence.md` and the
  release-audit pin. No scoring change anywhere in the branch; no
  compiled/minified file hand-edited.

## Front-door verification summary
- Identity (A76 static check of the exact bytes that would ship, which
  are unchanged since `e423a40`): root title "ApexVoidX — Oddity
  Intelligence Engine"; hero/meta/JSON-LD lead with "domain-independent
  intelligence engine — not a crypto project", crypto as one supported
  domain (A76 grep, case-insensitive: 9 `domain-independent`
  hits, 4 `not a crypto project`, 4 `3.8/5`, 2 `N=0` on the root
  page); worked example and honest N=0 labels per A25.
  Intelligence title "Oddity Intelligence Engine (Beta) —
  ApexVoidX", domains "Domains — ApexVoidX Oddity
  Intelligence Engine", crypto shell "Crypto domain — ApexVoidX Oddity
  Intelligence Engine" — crypto-first framing only inside the crypto
  shell.
- **Root → crypto record in one click: YES.** Hero status strip and
  Domains section link `Crypto record →` to `#merged-story` on the root
  page (A76 grep: two such links plus "The story", three
  `#merged-story` hrefs total); the root links `domains/` (relative),
  and `/domains/` links onward via `crypto/` to `/domains/crypto/`
  and the crypto shell links back via `../../#merged-story` (shell
  page, record not duplicated; A76 grep of shipping bytes).
  Old bookmarks still land on the record; no URL breaks.
- **Moved crypto page / `<base href>`: NOT APPLICABLE** — the record was
  not moved; `/domains/crypto/` is a shell that points back to it. A38
  link audit: 605 local refs, 0 unresolvable; A62/A76 release-audit
  re-checked 446 internal refs in HTML at `8730207`, 0 findings;
  A41/A42: JS-constructed local URLs audited/pinned (compiled-bundle
  head literals `/favicon.svg`, `/__grok/*` pinned known-broken, not
  hand-edited per rule 6).
- **Nav back: YES.** Primary nav Intelligence / Vault / Scanner /
  System + Record/Lab dropdowns on root; intelligence and domains pages
  link back to root (browser-verified, below).
- SEO final audit (A48, unchanged since; pinned by tests): root /
  intelligence / domains / domains-crypto unique domain-independent
  titles, meta descriptions 149–168 chars keeping "domain-independent /
  not a crypto project", single self-canonical per page matching
  `og:url`, `index,follow`, full OG/Twitter sets incl.
  `og:image:type/width/height` (cover-gem.jpg 1808×946) and
  `twitter:site`/`twitter:creator` `@ApexVoidX`, sitemap lists all four
  routes, robots allows all + sitemap directive, noindex
  scanner/research excluded from sitemap. JSON-LD: valid WebSite block
  on root only, CSP hash-pinned; domains shells stay
  `script-src 'none'` / no-`<script>` by design (A28/A37) — do not
  widen the CSP envelope for marginal schema without updating page
  CSPs + netlify.toml + pins together. Pinned by
  `tests/a48-seo-deploy-prep.test.js`. Limits: static audit only — no
  live crawler, social-card preview, or search-console check (site not
  deployed); duplicate `.html` vs `/` route pairs remain an owner
  decision (A46), untouched here.

## Browser evidence (headless Chromium, local `site/`, no network)
Because `site/` is byte-identical to `e423a40`, the browser evidence
below covers the exact bytes that would ship; A76 ran no new browser
pass (doc + test-pin only, no layout/script change) — stated plainly,
not assumed.
- Front door A44: 36/36 PASS; A42 head-link retest 102/102; A47
  brand-mark retest 8/8; A51 true-offline 32/32; A53 backup browser
  60/60; A54 home-SW browser 82/82; A55 SW update lifecycle 88/88;
  A56 cross-tab browser 54/54 — desktop + phone widths where stated in
  the register, zero JS/network errors in those runs. Evidence dirs
  named in the register.
- A57 due-queue panel: **no real-browser run** — A59 live run BLOCKED
  on browser-download approval (0 assertions, no screenshots); A61
  no-browser verification only (register A61). This is the known limit
  in the go/no-go gate above.
- Physical phone/Chrome/Edge and screen reader still untested (A8).
  Tyson's screen is the visual verdict after deploy.

## Deploy procedure (morning, on Tyson's explicit go — exact steps)
0. Confirm the go/no-go gate above: Tyson's go names the exact deploy
   commit (`8730207` + A76 merged + register — exact successor hash
   filled in by the coordinator in the go gate above — or its named
   successor; re-run prep if HEAD moved beyond that). Silence is
   not a go.
1. In `~/workspace/oddity-console-repo`: `git status` clean on
   `improve/competitive-engine-2026-12-26`; `git rev-parse HEAD`
   matches the approved commit; re-run `node --test tests/*.test.js`,
   confirm **958/958** (or the successor's recorded count), 0 fail.
2. Re-run `node tools/release-audit.js` (must PASS, 0 findings) and the
   secret/draft/Barrow scan above on the final diff vs main; confirm
   public JSON still sig-001–003 only and the frozen grader SHA-256
   still `54315215…defa30`.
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
   "Deploy 8730207+A76: front door, domains, intelligence, offline SW,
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

## Gate status (unchanged by deploy)
- **Gate A CONDITIONAL FAIL:** A6 legacy React #418 / duplicate routes,
  A7 external ledger anchoring, A8 physical-device UAT, and the A59
  browser-download approval remain owner-blocked (below).
  Integration evidence is strong (958/958 integrated,
  release-audit PASS, headless browser passes on the shipping bytes)
  but same-model/headless evidence is not owner acceptance, and
  integration is not intelligence.
- **Gate B FAIL/BLOCKED:** cohort 51/60 counts-only with no sealed
  labels and no independent labellers (B6), 66 eligible hash-bound
  locked predictions with resolved N=0 (65 resolving Jan–Jun 2027
  per B32, executed
  checks only — B27 packet ready, nothing resolved early), B19
  replication pre-registration DRAFT unapproved. Rating stays 3.8/5
  until the cohort beats fixed+sham or ≥20 eligible predictions
  resolve beating base-rate; synthetic tests never move it.

## Still blocked / owner decisions (unchanged by deploy)
1. Deploy go itself: explicit go naming the exact commit (`8730207` +
   A76 merged + register, exact successor hash filled in by the
   coordinator, or named successor) — silence is not a go.
2. A59 browser download approval, if Tyson wants a real-browser
   due-queue pass before deploy rather than accepting A61 no-browser
   verification + live step-6 check.
3. A6 legacy React #418 routes + duplicate `.html` vs `/` route pairs
   (A46 decision pack).
4. A7 external ledger anchoring (B25 decision pack + manifest
   generator ready; **no anchoring performed** — method choice and the
   anchoring act itself are Tyson's to authorize).
5. A8 physical-device UAT (phone/Chrome/Edge, screen reader).
6. B6 independent labellers/adjudicator (B17 runbook ready, nobody
   contacted; route and pay-or-not are Tyson's).
7. B19 pre-registration approval before any replication intake.
8. B33 S1/S3/S4 seed-scoring decision (one owner line:
   EXCLUDE / PROSPECTIVE / FIXED-0.50; recommendation EXCLUDE;
   no decision recorded = exclusion by fail-closed refusal;
   Mission003 same defect needs its own decision — B34 accounting
   complete, decision open before 2028-02-29, recommend EXCLUDE
   not decided). Deploy does not decide or record it.
9. CE prior/base-rate methodology.
10. Pages vs Netlify hosting (deploy procedure above assumes Pages /
   gh-pages mirror).
11. DS-08 queue 60 pending: expiry cannot clear it (A66 protected
    57/60, expiry candidates 0) — owner review/release net >=11 or an
    owner expiry-policy change; applying A66 flags to the real queue
    is itself an owner-visible data change.
Gate B evidence remains time-bound (cohort 51/60 → 60, prediction
resolutions Jan–Jun 2027, N=0 until executed checks run).
