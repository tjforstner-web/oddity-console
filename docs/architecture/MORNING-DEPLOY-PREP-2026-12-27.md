# Morning deploy prep — 2026-12-27 (NOT deployed)

Tyson: "Deploy — in the morning when all's completed." This file is the
pre-flight evidence and exact deploy/rollback procedure. Nothing here has
been deployed; production `main c72a207` / `gh-pages 531dd56` untouched.
Rating **3.8/5 frozen**; Gate A CONDITIONAL FAIL, Gate B FAIL/BLOCKED
(cohort 45/60, resolved predictions N=0, independent labellers unsecured).
Deploying the branch does not change the rating or either gate.

## Branch state
- `improve/competitive-engine-2026-12-26` @ `65ecefd` + A27 fix (this prep).
- 81 commits ahead of `main`; 91 files, +25,718/−164 vs main.
- Full suite **602/602** (`node --test tests/*.test.js`, integrator re-run).
- Secret/draft scan of diff vs main: no `.env`/key/queue/draft files; only
  fake `MIIabc` PEM fixtures in secret-scan tests. Public
  `site/data/intelligence-signals.json`: sig-001–003 only, all published.
  No Barrow references in homepage/intelligence. Frozen grader untouched.
- Remote push check 2026-12-27 ~03:15 ET: `git ls-remote` failed,
  proxy connection reset — branch head may be local-only. Retry push
  (strict SSH host-key checking, never bypass) before/with deploy.

## Pre-flight (reviewer's three checks)
1. **Root → crypto record in one click: YES.** Hero status strip and
   Domains section both link `Crypto record →` directly to `#merged-story`
   on the same page (commit `65ecefd`). The record was NOT moved to
   `/domains/crypto/`; it stays on the root below the platform hero, so
   old bookmarks still land on the record by scrolling/one click and no
   URL breaks. There is no `/domains/` page — Domains is a root section.
2. **Moved crypto page / `<base href>`: NOT APPLICABLE** — nothing moved,
   so no base-href risk. All root assets verified loading in browser test.
3. **Crypto page nav back: YES.** Same page: primary nav Intelligence /
   Vault / Scanner / System + Record/Lab dropdowns; intelligence page
   links back to `../` (verified in browser test).

## Browser retest (A26 retest + A27)
Headless Chromium (sandbox wrapper, CDP pipe, Fetch interception serving
branch `site/` files; no network), desktop 1440×900 + phone 390×844:
- First run **27/30**: nav check was a test bug (Scanner/System are
  buttons, not links); real defect — phone intelligence layout viewport
  widened to **1033px** by `#ce-history`, `#platform-panel`,
  `#evaluation-writer-output` pres (A26 fixed only 3 ids).
- **A27 fix:** generic `pre{white-space:pre-wrap;overflow-wrap:anywhere;
  overflow-x:auto;max-width:100%;box-sizing:border-box}` in
  `site/assets/intelligence.css` + `tests/a27-pre-overflow-all.test.js`.
- Retest **30/30 PASS**, zero JS errors both pages/widths, phone
  intelligence true 390/390, identity/status/crypto-link/nav/anchor/
  back-link/toggles all pass. Screenshots in `/tmp/retest-shots/`
  (ephemeral). Physical phone/Chrome/Edge still untested (A8).

## Deploy procedure (morning, on Tyson's go)
1. `git status` clean on branch; re-run full suite; confirm 602/602.
2. Push branch (strict host-key checking). If proxy resets, retry;
   never bypass verification.
3. Merge branch into `main` (no force-push), push `main`.
4. Mirror `site/` to `gh-pages` root in the gh-pages worktree, commit,
   push `gh-pages`. (CI site-vs-gh-pages byte identity, incl. aci.js
   SHA256SUMS pin, passes only after this mirror — A16 note.)
5. Verify live: root hero = domain-independent identity + 3.8/5 status
   strip; Crypto record link one click; `/intelligence/` loads, N=0
   honest labels; public JSON sig-001–003 only; phone width check.
   Tyson's screen is the visual verdict.
6. Nothing auto-publishes; no signal status changes in this deploy.

## Rollback
Revert the merge on `main` and the mirror commit on `gh-pages`, push both
(pre-deploy production: `main c72a207`, `gh-pages 531dd56`). Branch itself
can be deleted without affecting production.

## Still blocked / owner decisions (unchanged by deploy)
A6 legacy React #418 routes, A7 external ledger anchoring, A8 physical
UAT, B6 independent labellers/adjudicator, CE prior methodology.
Gate B evidence remains time-bound (cohort → 60, resolutions Jan 2027+).
