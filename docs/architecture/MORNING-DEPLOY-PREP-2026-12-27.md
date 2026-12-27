# Morning deploy prep — 2026-12-27 (NOT deployed, updated A43 @ c121028)

Tyson: "Deploy — in the morning when all's completed." This file is the
pre-flight evidence and exact deploy/rollback procedure. Nothing here has
been deployed; production `main c72a207` / `gh-pages 531dd56` untouched
(local refs verified A43; remote unverifiable — see below).
Rating **3.8/5 frozen**; Gate A CONDITIONAL FAIL, Gate B FAIL/BLOCKED
(cohort 45/60, resolved predictions N=0, independent labellers unsecured).
Deploying the branch does not change the rating or either gate.

## Branch state (A43 refresh, supersedes the 65ecefd/602 snapshot)
- `improve/competitive-engine-2026-12-26` @ **`c121028`**
  (`c12102887db6fcc4907f16beec111f4f82abd960`, "A41/B16/B17 register").
- 114 commits ahead of `main`; 140 files, +31,619/−224 vs main.
- Full suite **700/700** (`node --test tests/*.test.js`, re-run by A43 in
  isolated worktree at c121028, 0 fail).
- Since the first prep (65ecefd, 602/602): A28 domains shells, A29
  sitemap/canonical, A30 front-door browser 36/36, A31–A35 human-audit UI +
  accessibility browser checks, A36–A39 disclosure pointer/CSP/link audits
  + browser retest 160/160, A40 Netlify CSP envelope, A41 JS-constructed
  URL audit; B13–B17 labelling packet/runbook/practice set and B16
  prediction locks. Detail: `docs/architecture/MILESTONE-REGISTER.md`.
- Evidence state: **22 eligible locked predictions, resolved N=0**
  (B16: 13 new comparator-anchored locks + 9 prior; ledger records are
  workspace-only, not in this repo). **Cohort 45/60** included (B2,
  in progress; 48-case minimum by 2027-02-15). No labellers secured or
  contacted (B6 blocked, owner).
- Remote check A43 2026-12-27 ~04:10 ET: `git ls-remote origin` failed —
  `kex_exchange_identification: read: Connection reset by peer` via proxy
  198.19.0.1:3128. Same failure as ~03:15 ET. **Remote production state
  therefore UNVERIFIED from here; branch head may be local-only.** Local
  `main` = `c72a20708adc…`, local `gh-pages` = `531dd56979b0…`, and local
  `origin/main` / `origin/gh-pages` tracking refs match them exactly;
  gh-pages worktree clean. Retry push with strict SSH host-key checking
  (never bypass) before/with deploy; if the remote has moved, stop and
  reconcile before merging.

## Secret / draft / Barrow scan (A43, diff vs main at c121028)
- No `.env`, key, credential, queue, draft, backup-data, or zip files in
  the diff. The only "backup"-named files are backup-inventory *tests*
  (`tests/*backup*.test.js`).
- Added-line secret-pattern scan: only fake fixtures in secret-scan tests
  (`-----BEGIN RSA PRIVATE KEY-----\nMIIabc…` and a `\nx` stub). No real
  keys, tokens, or `ghp_`/`sk-`/`AKIA` patterns.
- Public `site/data/intelligence-signals.json`: sig-001–003 only
  (Observed/Documented/Observed). No drafts, nothing newly published.
- Barrow: zero references in `site/`; the single diff hit is this doc's
  own "No Barrow references" sentence. $BARROW stays unattached.
- Frozen grader untouched by this prep; no scoring change in A43.

## Pre-flight (reviewer's three checks, updated for A28 domains shells)
1. **Root → crypto record in one click: YES.** Hero status strip and
   Domains section link `Crypto record →` to `#merged-story` on the root
   page; System ▸ Domains links to `/domains/`, which links onward to
   `/domains/crypto/` (shell page, record not duplicated). Old bookmarks
   still land on the record; no URL breaks.
2. **Moved crypto page / `<base href>`: NOT APPLICABLE** — the record was
   not moved; `/domains/crypto/` is a shell that points back to it. A38
   link audit: 605 local refs, 0 unresolvable; A41: JS-constructed local
   URLs audited/pinned (compiled-bundle head literals `/favicon.svg`,
   `/__grok/*` pinned known-broken, not hand-edited per rule 6).
3. **Nav back: YES.** Primary nav Intelligence / Vault / Scanner /
   System + Record/Lab dropdowns on root; intelligence and domains pages
   link back to root (browser-verified, below).

## Browser evidence (headless Chromium, local `site/`, no network)
- **Front door A30: 36/36 PASS** @3e0942e — home → `/domains/` →
  `/domains/crypto/`, desktop 1440×900 + phone 390×844, zero JS/network
  errors, no page overflow (phone table scrolls inside its wrap).
- A27 retest 30/30 (generic `pre` overflow fix, phone intelligence true
  390/390); A32 human-audit panel 39/39; A35 accessibility 66/66;
  A39 A36–A38 retest 160/160 (pointer hydration survival, CSP
  enforcement, nested 404). Screenshots/results in workspace evidence
  dirs named in the register (ephemeral `/tmp` shots from A27 gone).
- Physical phone/Chrome/Edge and screen reader still untested (A8).
  Tyson's screen is the visual verdict after deploy.

## Deploy procedure (morning, on Tyson's explicit go — exact steps)
0. Confirm Tyson's go names this branch/commit (`c121028` or its
   successor if the register advanced; re-run this prep if HEAD moved).
1. In `~/workspace/oddity-console-repo`: `git status` clean on
   `improve/competitive-engine-2026-12-26`; `git rev-parse HEAD` matches
   the approved commit; re-run `node --test tests/*.test.js`, confirm
   **700/700** (or the successor count recorded in the register).
2. Re-run the secret/draft/Barrow scan above on the final diff vs main.
3. Push the branch: `git push origin improve/competitive-engine-2026-12-26`
   with strict SSH host-key checking. If the proxy resets the
   connection, retry; **never** bypass host-key verification. Confirm
   remote `main` is still `c72a207` and remote `gh-pages` still
   `531dd56` (`git ls-remote origin main gh-pages`) — if either moved,
   STOP and reconcile; do not merge over unknown production state.
4. Merge into main (no force-push, no rebase of production):
   `git checkout main && git merge --no-ff improve/competitive-engine-2026-12-26`
   then `git push origin main`. Record the merge commit hash.
5. Mirror `site/` to gh-pages root in the gh-pages worktree
   (`~/workspace/oddity-gh-pages`): sync `site/` contents to the worktree
   root (deleting files removed from `site/`), `git status` review,
   commit (e.g. "Deploy c121028: front door, domains, intelligence
   panels"), `git push origin gh-pages`. Record the mirror commit hash.
   (CI site-vs-gh-pages byte identity, incl. aci.js SHA256SUMS pin,
   passes only after this mirror — A16 note.)
6. Verify live (tjforstner-web.github.io/oddity-console/): root hero =
   domain-independent identity + 3.8/5 status strip; Crypto record one
   click; `/domains/` and `/domains/crypto/` load and link back;
   `/intelligence/` loads with honest N=0 / 22-locked labels; public
   JSON sig-001–003 only; phone-width check. Screenshot for Tyson.
7. Nothing auto-publishes; no signal status changes in this deploy.
   Rating stays 3.8/5; gates unchanged. Report merge + mirror hashes.

## Rollback (exact)
Pre-deploy production: `main c72a207`, `gh-pages 531dd56`.
1. `git checkout main && git revert -m 1 <merge-commit> && git push origin main`
   (revert, never force-push/reset production).
2. In the gh-pages worktree: `git revert <mirror-commit> && git push origin gh-pages`.
3. Verify live site is back to the 3D-theme production state and public
   JSON still sig-001–003 only.
4. The improve branch itself can be kept or deleted without affecting
   production. Report both revert hashes.

## Still blocked / owner decisions (unchanged by deploy)
A6 legacy React #418 routes, A7 external ledger anchoring, A8 physical
UAT, B6 independent labellers/adjudicator (B17 runbook ready, nobody
contacted), CE prior methodology, Pages vs Netlify, duplicate `.html`
vs `/` route pairs (A29). Gate B evidence remains time-bound (cohort
45/60 → 60, prediction resolutions Jan–Mar 2027, N=0 until executed
checks run).
