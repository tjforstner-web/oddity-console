# Route decision pack — duplicate routes + legacy React #418 (Milestone A46)

Status: **OWNER DECISION PENDING.** Nothing in this pack has been applied.
No route was deleted, moved, redirected, or canonicalized by A46; no
compiled/minified bundle was hand-edited; nothing was deployed or
published. Rating remains **3.8/5** (frozen). This pack exists so the
owner can pick an option with exact consequences in front of him, and so
the current state is pinned by tests (`tests/a46-route-decision-pack.test.js`)
until he does. It is the decision input for milestone-register item **A6**
("Legacy React #418 routes: static replacement or documented acceptance —
BLOCKED (owner decision)") and for the duplicate-route half of A29, which
pinned the inventory and explicitly left resolution to the owner.

Baseline inventoried: branch `improve/competitive-engine-2026-12-26`
@ `201f2f9`, suite 712/712 before A46. Production `main c72a207` /
`gh-pages 531dd56` untouched. All paths below are under `site/` (the
publish directory mirrored to the gh-pages root; Netlify also publishes
`site/` per `netlify.toml` — Pages vs Netlify is itself still undecided,
which matters for redirects, see Option 2).

## 1. Inventory: six duplicate pairs + two singletons

Six topics exist twice: a hand-written static page (`faq.html`) and a
legacy server-rendered React page (`faq/index.html`). They are **not**
copies. Titles, length, and content have diverged; neither form is a
superset of the other.

| Topic | `.html` form (static) | `/` form (legacy SSR React) |
|---|---|---|
| faq | `faq.html` 8,750 B, title "FAQ — ApexVoidX", ~546 words | `faq/index.html` 9,233 B, title "ApexVoidX — Oddity Console", ~241 words, 6 Q&A headings |
| disclosure | `disclosure.html` 20,183 B, "Disclosure — ApexVoidX", ~1,145 words, has `id="transparency"` | `disclosure/index.html` 9,394 B, generic title, ~225 words, **no `#transparency` anchor** |
| gallery | `gallery.html` 6,506 B, "The Oddity Gallery — Oddity Console", ~195 words | `gallery/index.html` 7,886 B, generic title, ~90 words |
| log | `log.html` 15,692 B, "Status Log — Oddity Console", ~794 words | `log/index.html` 21,159 B, generic title, ~568 words, status entries (ERROR 002–004 etc.) not all in `log.html` |
| projects | `projects.html` 7,842 B, "Projects — Oddity Console", ~280 words | `projects/index.html` 9,229 B, generic title, ~183 words |
| story | `story.html` 10,722 B, "The Story — Oddity Console", ~773 words | `story/index.html` 8,618 B, generic title, ~215 words |

Singletons (no twin):

- `annexation/index.html` (10,981 B) — legacy SSR only, no `annexation.html`.
  In the sitemap. No internal page links to it by href (orphan except
  sitemap/direct URL); it links out to X posts.
- `updates.html` (19,614 B, ~1,448 words) — static only, no `updates/`
  twin. Linked from the nav of every static page and the homepage, but
  **not in the sitemap**.

Unambiguous routes, not part of this decision: homepage `index.html`,
`intelligence/`, `domains/`, `domains/crypto/` (self-canonical, in
sitemap), `scanner/` (noindex moved stub, canonical to homepage),
`research/` (noindex private workspace), `404.html`.

### Signals today (the contradiction the owner is being asked to resolve)

- **Sitemap** (`site/sitemap.xml`, 11 locs) lists only the `/` forms of
  the six pairs plus `annexation/`; no `.html` form, no `updates.html`.
- **Canonical:** neither form of any pair has a `<link rel="canonical">`.
  Search engines get no consolidation signal at all.
- **og:url:** each `.html` form declares its own `.html` URL; the `/`
  forms have no og:url. Social shares therefore point at `.html`, while
  the sitemap points at `/`.
- **Internal links are split three ways** (hrefs across `site/**/*.html`):
  73 point at `.html` forms (static nav, 404 page, most footers), 10 at
  `/` forms, and 28 extensionless (`/oddity-console/faq`, no slash, no
  `.html`) inside the SSR pages' own nav — the host redirects those to
  the `/` form. The homepage links **both** forms for faq, disclosure,
  and story. `disclosure.html#transparency` is linked 5 times; that
  anchor exists only in the `.html` form.
- **Robots:** `robots.txt` allows everything and points at the sitemap;
  no pair form is noindexed. Both forms are crawlable and indexable.

## 2. The seven legacy React #418 routes

The `/` forms of the six pairs plus `annexation/` are the seven legacy
SSR routes. Each is pre-rendered HTML from a compiled React/TanStack
bundle whose source is not in this repo: every one loads
`/oddity-console/assets/index-sRGY22oi.js` plus a per-route chunk
(`faq-BAmowZNu.js`, `disclosure-B7ZibRwB.js`, `gallery-BByJKBHI.js`,
`log-CVLDAvR9.js`, `projects-BQXQuhLU.js`, `story-CEDHvCQ7.js`,
`annexation-B9FQE13O.js`; log/annexation also `arrow-up-right-Ban7RtBT.js`),
the compiled stylesheet `styles-Cj09lGWE.css`, Google Fonts, and two
inline hydration scripts (`self.$_TSR…` stream markers). Per the work
rules these compiled files must not be hand-edited; the only fixes so
far are source-side guards around them.

React error **#418** is a hydration mismatch: the client re-renders
instead of hydrating the served HTML, logging a console error on every
load of these seven routes. Proven side effects (headless Chromium,
desktop + phone; physical devices untested):

- A39: the #418 re-render discarded statically injected content on
  `disclosure/` and `faq/` — fixed by `assets/platform-pointer.js`
  re-inserting the pointer exactly once.
- A42: hydration re-injected broken head links (`/favicon.svg`,
  `/__grok/manifest.webmanifest`, `/__grok/icon-180.png`), replacing the
  served favicon and persisting across client-side navigation — fixed
  by `assets/head-link-guard.js` (loaded in the head of all seven SSR
  pages; MutationObserver re-repairs on re-injection).
- A37/A39: hydration removes the CSP `<meta>` from the DOM (the parsed
  policy still applies); the Netlify header CSP carries 9 `sha256-`
  hashes largely to allow these pages' inline scripts.

So #418 is currently **contained, not fixed**: no known user-visible
breakage after the guards, but a console error on seven routes, two
guard scripts that exist only because of it, CSP hash surface, and a
standing risk that any future static injection into these pages is
silently discarded by the re-render. It cannot be fixed at the source
without the original React source (absent) — only removed by replacing
the pages, or accepted.

## 3. Options

### Option 1 — Static replacement (removes #418 and the duplicates)

Replace the SSR pages with hand-written static pages and retire the
losing URL form. Two sub-variants; the difference is which URL survives.

**1a. Directory form survives** (`/faq/` stays, `faq.html` retires).
For each pair, write a static `faq/index.html` carrying the merged
content (owner-approved merge: `.html` body is generally richer, but
`faq/` Q&A headings and `log/` status entries exist only in the SSR
form), with self-canonical `…/faq/`, og:url `…/faq/`, real title.
`annexation/index.html` gets a static replacement authored from its SSR
content (no `.html` source exists). `faq.html` becomes a redirect stub
(see Option 2 mechanics) or is deleted only if the owner explicitly
approves deletion. Internal `.html` hrefs (73) are rewritten to `/`
forms; `#transparency` must be carried into the new `disclosure/`.
Sitemap: unchanged (already `/` forms); add `updates.html` decision
separately. Then the compiled bundle/chunks, `head-link-guard.js`,
`platform-pointer.js` re-insertion, and the CSP inline hashes become
removable — each removal its own owner-approved step, tests
a29/a36/a37/a38/a39/a40/a41/a42 updated in the same change.

**1b. `.html` form survives** (`faq.html` stays, `/faq/` retires).
Keep the richer static pages, add self-canonical + keep og:url, replace
each `faq/index.html` with a redirect stub to `../faq.html`, and author
`annexation.html` static + stub `annexation/`. Sitemap must be rewritten
to `.html` locs (or annexation/updates handled explicitly). Internal
`/` and extensionless hrefs (38) rewritten to `.html`. Same bundle/guard
/CSP cleanup as 1a.

Risks (both): content-merge mistakes (mitigated by owner reviewing each
merged page before deploy; nothing deploys without his approval);
inbound external links to the retired form depend on the stub (Option 2
mechanics — a stub is a 200 page with meta-refresh + canonical, not a
301, on GitHub Pages); client-side navigation between SSR routes dies
with the bundle (full page loads instead — acceptable for static
content, but it is a behaviour change); one-time work of 7 page merges.
Rollback: revert the mirror commit on gh-pages and re-push (procedure in
`MORNING-DEPLOY-PREP-2026-12-27.md`); stubs and static pages are plain
files, fully reversible from git. No data, store, or grader involvement.

### Option 2 — Redirect only (keeps one form's content as-is)

Keep one form untouched; turn the other into a redirect stub modelled
on the existing `scanner/index.html` precedent (noindex, canonical to
target, human-readable moved link, meta-refresh if owner wants auto-
redirect). No content merge: the surviving form's content is whatever it
is today, and the retired form's unique content (e.g. `log/` entries or
`disclosure.html`'s extra ~900 words) stops being reachable at its URL
— it remains in git history only.

Mechanics by host: GitHub Pages has **no server redirects** — a stub
page is the only portable mechanism (200 status, meta-refresh +
canonical; search engines usually consolidate but slower and less
certainly than a 301). Netlify supports true 301s in `netlify.toml`
(`[[redirects]]`), but Pages vs Netlify is undecided and production is
gh-pages today, so a Netlify-only redirect would not fire in production.
Fragment caveat: `disclosure.html#transparency` → `disclosure/` lands
without the anchor unless the target gains `id="transparency"` (one-line
static edit if `.html` retires; impossible inside SSR `disclosure/`
without a guard-style injection — another reason 2-with-`/`-surviving is
the weakest variant). If the `/` forms survive, #418 stays on all seven
routes. If the `.html` forms survive, #418 is removed everywhere except
`annexation/` (which then needs 1a/1b treatment or acceptance).
Canonical/sitemap: stub canonicalizes to survivor; sitemap lists
survivor only (already true if `/` survives; rewrite needed if `.html`
survives). Rollback: restore the stubbed file from git, re-mirror.

### Option 3 — Documented acceptance (keep both, consolidate signals)

Keep all 13 pages as they are. Optionally (owner-approved, non-
destructive, no deletion) add `<link rel="canonical">` to the losing
form of each pair pointing at the winning form, and align og:url —
this tells search engines which URL to index without removing either
page or breaking any link, anchor, or inbound URL. Sitemap already
lists `/` forms; if `.html` is chosen as canonical winner, sitemap
should switch to match. #418, both guard scripts, and CSP hashes remain
permanently; content drift between forms continues and every future
copy edit must be made twice or accepted as divergent. Acceptance
should be recorded in the milestone register (A6 → owner-accepted with
date) so it stops reading as an open defect. Rollback: remove the
canonical tags. This is the zero-risk, zero-cleanup option; it does not
satisfy "no console #418" — it reclassifies it as accepted debt.

### Comparison

| | 1a static, `/` wins | 1b static, `.html` wins | 2 redirect only | 3 accept |
|---|---|---|---|---|
| #418 console error | gone (7/7) | gone (7/7, incl. new annexation.html) | gone only if `.html` survives; annexation remains | remains |
| Duplicate content | merged, one page each | merged, one page each | survivor only, unique content of retired form unreachable | both remain, drift continues |
| URL that survives | sitemap form | og:url + most internal links form | owner's pick | both |
| Sitemap change | none | rewrite to `.html` | none if `/` wins, else rewrite | only if `.html` canonical winner |
| Canonical | self on survivor, stub→survivor | self on survivor, stub→survivor | stub→survivor | loser→winner (optional) |
| `#transparency` | carried into new page | untouched | breaks if `/` survives | untouched |
| Bundle/guards/CSP hashes | removable after | removable after | removable only if `.html` survives | stay |
| Work | 7 merges + link rewrite | 1 new page + stubs + link rewrite | 6–7 stubs + link rewrite | 0–12 tag edits |
| Main risk | merge quality | sitemap/SEO churn to `.html` | silent content loss; stub ≠ 301 on Pages | permanent debt, double edits |

Recommendation (non-binding, owner's call): **1a** if he wants the
defect actually gone with the sitemap URL as the survivor, accepting
the merge-review work; **3 with canonicals** if he wants zero risk now
and to revisit after deploy. 2-with-`/`-surviving is not recommended
(keeps #418, loses the richer content and the anchor).

## 4. What A46 did and did not do

Did: this inventory/options pack; `tests/a46-route-decision-pack.test.js`
pinning the current state (pair/singleton inventory, titles, canonical
absence, og:url form, sitemap form, SSR bundle + guard presence,
extensionless SSR nav, homepage dual-linking, `#transparency` location,
no redirect config, this pack's presence). Any future change to the
route landscape will fail those pins until the pack and tests are
updated together — deliberate, same convention as A29.

Did not: delete/move/rename any file; add canonicals, stubs, or
redirects; edit any compiled bundle, the frozen grader, or scoring;
deploy or publish anything; change the 3.8/5 rating. SHA256SUMS is
unaffected (it pins nine engine files, none of them routes). The
service worker precaches nothing, so no cache purge is implicated by
any option.

## 5. Owner decision form

Reply with one line, e.g. "A46: Option 1a" — plus, for any option,
whether `updates.html` joins the sitemap and whether retired forms may
be deleted after a stub period or must stub forever. Until then A6
stays BLOCKED (owner decision) and the pins hold the current state.
