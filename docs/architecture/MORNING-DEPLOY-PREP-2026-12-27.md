# Morning deploy prep — 2026-12-27 (NOT deployed, updated A143 @ a8dd84b)

Tyson: "Deploy — in the morning when all's completed." This file is the
pre-flight evidence and exact deploy/rollback procedure. Nothing here has
been deployed; production `main c72a207` / `gh-pages 531dd56` untouched
(local refs verified A143; remote unverifiable — remote-confirm gate below).
Rating **3.8/5 frozen**; Gate A CONDITIONAL FAIL, Gate B FAIL/BLOCKED
(cohort 51/60 counts-only, resolved predictions N=0, independent
labellers unsecured). Deploying the branch does not change the rating or
either gate, publish any signal, or change frozen scoring.

## Owner go / no-go gate (read first)

**GO only when all of these hold, in this order:**
1. Tyson gives an explicit go naming the exact successor commit to
   deploy: **`<SUCCESSOR-COMMIT — integrator fills>`** (the integrated
   successor with A143 merged and registered, measured base `a8dd84b`
   `a8dd84b1999c457f5e217d71064f2395a9889b5f`). Until the integrator
   fills that placeholder with the exact successor hash, this gate
   is closed and no go can name the deploy commit. A go naming only
   `a8dd84b` (or only `ceee14e`, or only `9237c01`, or only `39251db`, or only `a6a8155`, or only `363841e`, or only `31cb216`, or only `f4a810a`, or only `206f766`, or only `aecc76c`, or only `b5af5f3`, or only `4e6a5ab`, or only `3612fb8`, or only `f4ff545`, or only `43a91a7`, or only `1acb18b`, or only `700d1ca`, or only `71b511e`, or only `966fdf9`, or only `63b8941`, or only `9780eac`, or only `5cd650b`, or only `e1c5bd8`, or only `3f641cd`, or only `78461ad`, or only `9454ad1`, or only `200bbeb`, or only "A143") does not cover the
   successor. If HEAD has moved beyond the filled successor, the go
   must name that exact newer successor after re-prep; a general
   "deploy" does not name a commit, and silence is not a go.
2. Full suite re-run green at that commit (1690/1690 at `a8dd84b`, see below).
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

Known limits Tyson is accepting on a go (not hidden ones): A142
pins the inline text-semantics state (21 pages,
elements 3199, 82 em/strong, 20 b/i/u/s/small, 13
code, 1 blockquote, 1 q, 8 wbr, 0 time/abbr/address/
data/meter/progress/output/dfn/mark/sub/sup/kbd/
samp/var/cite, html lang 21/21, 0 defects, 0
known-legacy pins, 32 rules) in the release gate
without changing any `site/` byte — static only,
text/datetime/cite/lang values, titles and attribute
values never echoed, the time/abbr/address/data/
meter/progress/output/dfn/inline-lang surfaces are
unused in the current tree and mutation-tested only,
and JS-created inline semantics, screen-reader/
runtime and physical-device behaviour are unverified
(checklist item 57) — and B68 is the competitive-
benchmark head-to-head validator plus a synthetic
dry run only (54/54 scenarios, sealed identical
task-set/rubric hashes, blind scoring, multiplicity/
attempt accounting, comparator-ahead reported
honestly, labels only Hermes/Letta/Perplexity/Elicit
with no external data or contact, hand-verified
margins 9/7/8/10 min 7 vs required 6, best verdict
SYNTHETIC-ONLY with verified/superiorityProven/
gatePass/ratingChange pinned false): no real
head-to-head has run and synthetic margins are never
superiority, cohort 51/60, queue 66, labellers
unsecured, resolved N=0 (checklist item 58); A140
pins the link-text/anchor semantics state (21 pages,
elements 3199, 379 anchors all named, 124
target=_blank of which 16 warned, 137 defects
pinned known-legacy marker-scoped, 25 rules) in
the release gate without changing any `site/`
byte — static only, link text/accessible names/
hrefs/attribute values never echoed, the 137 are
108 target-blank-without-warning on 11 pages, 26
duplicate-link-name-different-href extra hrefs on
5 pages and 3 label-in-name-mismatch, everything
else clean, compiled pages never hand-edited, and
JS-created/renamed links, screen-reader/voice-
control/runtime and physical-device behaviour are
unverified (checklist item 55) — and B67 is the
rating-reassessment combiner validator plus a
synthetic dry run only (61/61 scenarios,
non-compensatory 4.0 either-path plus 4.5-proposed
B19 G2-G7 legs, sealed hashes/counts only, counts
alone never PASS, weakened bars refused even
resealed, selective exclusion refused, hand-verified
margins 9/12 vs required 6, Brier diff 0.0080,
kappa 0.6806, supported tier = min(evidence), best
tier 4.5-proposed-synthetic with verified/gatePass/
ratingChange pinned false and no plain 4.5/4.2
vocabulary): B19 criteria are proposed, not owner-
approved, so no real 4.5 read is possible until
Tyson approves them (checklist item 56), the real
state still evaluates tier 3.8 with all eight legs
blocked and named, cohort 51/60, queue 60,
labellers unsecured, resolved N=0; A138
pins the landmark/navigation semantics state (21 pages,
elements 3199, 135 visible landmarks banner/contentinfo/
main 20 each, navigation 23, complementary 1, region 51,
75 named / 60 unnamed, 10 defects pinned known-legacy
marker-scoped, 33 rules) in the release gate
without changing any `site/` byte — static only,
attribute values/ids/class names/accessible names
never echoed, the 10 are 7 compiled skip links
landing on a `div#content` not a main landmark
(`skip-target-not-main` 7) plus 3 empty JS-populated
research landmarks (`landmark-empty` 3), and
JS-created/populated landmarks, screen-reader/
runtime and physical-device behaviour are
unverified (checklist item 53) — and B66 is the
Gate A verdict computation validator plus a
synthetic dry run only (74/74 scenarios,
non-compensatory 11-leg combiner — 5 evidence legs
plus 6 named owner-decision legs A6/A7/A8/A59/
remote-confirm/deploy go — sealed hashes/counts
only, counts alone never PASS, weakened bars
refused even resealed, hand-verified full-pass
suite 1630, release audit 24 checks, best verdict
SYNTHETIC-ALL-LEGS-MET with verified/gatePass/
ratingChange/deployAuthorized pinned false):
the real state still evaluates CONDITIONAL FAIL
with no failed leg and all eleven legs blocked
and named, cohort 51/60, queue 60, labellers
unsecured, resolved N=0 (checklist item 54); A136
pins the inline SVG semantics state (21 pages,
elements 3199, 49 svg roots, 151 svg elements all
decorative aria-hidden, 49 valid viewBox, 0 title/
desc/use/link/role/id/fragment markup, 0 defects,
0 known-legacy pins, 33 rules) in the release gate
without changing any `site/` byte — static only,
attribute values/ids/title text never echoed, the
naming/title/use/link/inertness surfaces are unused
in the current tree and mutation-tested only, and
JS-created SVG, screen-reader/runtime and
physical-device behaviour are unverified
(checklist item 51) — and B65 is the Gate B verdict
computation validator plus a synthetic dry run only
(48/48 scenarios, non-compensatory 5-leg combiner,
sealed hashes/counts only, counts alone never PASS,
weakened bars refused even resealed, hand-verified
full-pass margins 9/12 vs required 6, kappa 0.6806,
resolved 52 with Brier/log-loss beating the
comparator, best verdict SYNTHETIC-ALL-LEGS-MET
with verified/gatePass/ratingChange pinned false):
the real state still evaluates FAIL/BLOCKED with
all five legs named, cohort 51/60, queue 60,
labellers unsecured, resolved N=0 (checklist
item 52); A134
pins the disclosure/dialog semantics state (21 pages,
elements 3199, 12 details, 12 summaries, 1 dialog,
0 popovers, 1 open details, 1 defect pinned known-legacy
marker-scoped, 27 rules) in the release gate
without changing any `site/` byte — static only,
attribute values/ids/label text never echoed, the
1 is the research page's JS-populated sheet
dialog empty in static markup
(`dialog-empty` 1), and screen-reader/runtime/
physical-device behaviour are unverified
(checklist item 49) — and B64 is the labeller
label-return/kappa-sealing/adjudication validator
plus a synthetic dry run only (43/43 scenarios, sealed
hashes/counts only, labels sealed before kappa,
kappa 211/310 = 0.6806 at n=54 with 43 agreed,
abstentions L1=5 L2=4 single=3 both=3 excluded
from kappa and never guessed, adjudication only
after the kappa seal on exactly the disagreement
plus single-abstention set, partition 60 = 43
agreed + 13 adjudicated + 4 unresolved-abstain,
best verdict SYNTHETIC-ONLY, verified/
independenceProven/labellersSecured/gate-pass/
rating-change pinned false): it creates no real
labels, contacts and secures nobody, cohort
51/60, queue 60, labellers unsecured, resolved
N=0 (checklist item 50); A132
pins the list semantics state (21 pages,
elements 3199, 23 lists 16 ul/2 ol/0 menu/5 dl,
78 items, 35 terms, 35 definitions, 35 dl groups,
0 nested lists, 1 defect pinned known-legacy
marker-scoped, 22 rules) in the release gate
without changing any `site/` byte — static only,
attribute values/ids/item text never echoed, the
1 is the research page's JS-populated
`ul#search-results` empty in static markup
(`list-empty` 1), and screen-reader/runtime/
physical-device behaviour are unverified
(checklist item 47) — and B63 is the labeller
packet distribution/receipt validator plus a
synthetic dry run only (35/35 scenarios, sealed
hashes/counts only, per-labeller blind variants
recomputed from the recorded seed, dispatch/
acknowledgement hash chain, partitions dispatched
2 = returned 2 and 3 = 2 returned + 1 voided,
overdue escalates and never auto-substitutes,
replacement only before any labels returned, best
verdict SYNTHETIC-ONLY, verified/
independenceProven/labellersSecured/gate-pass/
rating-change pinned false): it creates no real
packet, contacts and secures nobody, cohort
51/60, queue 60, labellers unsecured, resolved
N=0 (checklist item 48); A130
pins the focus/tabindex semantics state (21 pages,
elements 3199, tabindex attributes 7 all -1, tabbable
556, programmatic-focusable 7, natively interactive
582, skip links 12, hidden attributes 12, accesskey/
autofocus/inert/contenteditable 0, 7 defects pinned
known-legacy marker-scoped, 21 rules) in the
release gate without changing any `site/` byte
— static only, attribute values/ids/class names/
link text/hrefs never echoed, the 7 are the compiled
legacy skip links targeting a `div#content` with no
tabindex (`skip-link-target-not-focusable` 7), and
keyboard/screen-reader/runtime/physical-device
behaviour are unverified (checklist item 45) —
and B62 is the resolution reporting validator
plus a synthetic dry run only (33/33 scenarios,
partition 12 = 6 scored + 1 void + 1 tie +
2 unresolved + 2 missing-due, engine Brier
0.348333, paired engine 0.41 vs comparator 0.37
with the comparator winning and the report saying
so, ECE 0.45, N=0 unscored with null metrics
never 0.0, exact partition and mandatory
disclosure, best verdict SYNTHETIC-ONLY, verified/
gate-pass/rating-change/self-score-published
pinned false): it publishes no self-score,
resolves and scores nothing real, cohort 51/60,
labellers unsecured, resolved N=0 (checklist
item 46); A128
pins the table semantics state (21 pages,
elements 3199, 2 data tables, 13 rows, 55 cells
with 18 header cells, 8 defects pinned
known-legacy marker-scoped, 25 rules) in the
release gate without changing any `site/` byte
— static only, attribute values/ids/captions/
cell content never echoed, the 8 are the
disclosure page table with no caption or aria
name (1) and seven header cells with no scope
(7), and screen-reader/runtime/physical-device
behaviour are unverified (checklist item 43) —
and B61 is the cohort arm-execution validator
plus a synthetic dry run only (25/25 scenarios,
kappa 0.85, learning 51/60 vs fixed 42/60 vs
sham 39/60, margins +9/+12, effective bar 9/9,
strict seal order, identical case set, best
verdict SYNTHETIC-ONLY, verified/learning-
demonstrated/gate-pass/rating-change pinned
false): it runs nothing on the real cohort,
demonstrates no learning, cohort 51/60,
labellers unsecured, resolved N=0 (checklist
item 44); A126
pins the ARIA semantics state (21 pages,
elements 3199, aria attributes 262, role
attributes 35, references 70 with 8 dangling,
16 defects pinned known-legacy marker-scoped,
17 rules) in the release gate without changing
any `site/` byte — static only, attribute
values/ids/labels never echoed, the 16 are
7 compiled dangling `aria-controls`, 1 research
dialog `aria-labelledby` resolved only at
runtime, and 8 hand-written `role="menu"`
without menuitem children, and screen-reader/
runtime/physical-device behaviour are unverified
(checklist item 41) — and B60 is the resolution
appeal/correction validator plus a synthetic
dry run only (47/47 scenarios, partition due 5
= 3 final-binary + 2 final void/tie, gate N=3
synthetic, delta 0, correction/uphold 0.5/0.5,
append-only correction with the original
preserved, one appeal and one decision,
abstain final, best verdict SYNTHETIC-ONLY,
verified/resolved-real/gate-pass/rating-change/
correction-proven pinned false): it proves no
outcome true or corrected, resolves and scores
nothing real, cohort 51/60, labellers
unsecured, resolved N=0, and whether appeals
exist, who has standing and the window length
are owner decisions (checklist item 42); A124
pins the attribute-applicability state (21 pages,
elements 3199, attributes 4182, checked 2122,
inapplicable 6, unknown 0, 114 rules) in the
release gate without changing any `site/` byte —
static only, attribute values never echoed, the
6 inapplicable are the `autocomplete="off"` on
5 buttons + 1 pre pinned known-legacy
marker-scoped, compiled legacy clean, and
runtime/physical-device behaviour are unverified
(checklist item 39) — and B59 is the resolution
adjudication validator plus a synthetic dry run
only (39/39 scenarios, partition due 5 = 2 agreed
+ 1 adjudicated + 2 void/tie, gate N=3 synthetic,
agreement 3/5, disagreement 2/5, dual-checker
sealed determinations, blind adjudicator,
abstain = unresolved, best verdict SYNTHETIC-ONLY,
verified/resolved-real/gate-pass/rating-change
pinned false): it proves no outcome true,
resolves and scores nothing real, cohort 51/60,
labellers unsecured, resolved N=0, and whether
dual-checking is required is an owner decision
(checklist item 40); A122
pins the form/input semantics state (21 pages, forms 2,
inputs 65, selects 12/50 options, textareas 17,
buttons 97, labels 91, controls 94, required 3,
autocomplete 18, pattern 0, known-legacy pinned 0,
30 rules) in the release gate without changing any
`site/` byte — static only, attribute values/ids/names
never echoed, `autocomplete="off"` on 5 buttons + 1
pre noted not changed, and runtime validity,
submission, autofill and physical-device behaviour
are unverified (checklist item 37) — and B58 is the
resolution checker independence attestation validator
plus a synthetic dry run only (31/31 scenarios,
partition due 5 = 3 binary + 2 void/tie, gate N=3
synthetic, prohibited identities 6/attestation,
outcome-blind shape, roster separation, attestation
strictly before the locked deadline, hash-bound,
best verdict SYNTHETIC-ONLY, verified/
independenceProven/gate-pass/rating-change pinned
false): it proves no checker independent in fact,
resolves and scores nothing real, cohort 51/60,
labellers unsecured, resolved N=0 (checklist
item 38); A120
pins the network-surface state (63 JS files
53 hand-written / 10 compiled, 14 inline scripts,
6 modules with an API surface, 13 with URL literals,
API sites 15 fetch 4/2/1 sw-register 3 sw-ref 5,
XHR/WS/SSE/beacon/importScripts/Worker/Request/RTC/
WebTransport 0, targets same-origin 5 dynamic 2
allowlisted/other/scheme 0, URL literals 95
allowlisted 13 other 65 pattern 8 scheme 9,
origins 21 (6 allowlisted drift-checked vs
allowedOrigins), credential URLs 0, known-legacy 0,
11 rules) in the release gate without changing any
`site/` byte — static only, nothing is fetched,
URLs/origins never echoed, and runtime network
behaviour and physical-device behaviour are
unverified (checklist item 35) — and B57 is the
resolution source-capture provenance validator plus
a synthetic dry run only (29/29 scenarios,
partition due 5 = 3 binary + 2 void/tie, gate N=3
synthetic, duplicate/selective/orphan/early/
backdated/hash-mismatch refused, canonical URL/
locator/passage-hash/timing/checker-separation
binding, completeness is not truth, best verdict
SYNTHETIC-ONLY, verified/resolved-real/gate-pass/
rating-change pinned false): it resolves and scores
nothing real, cohort 51/60, labellers unsecured,
resolved N=0 (checklist item 36); A118
pins the browser-storage key state (63 JS files
53 hand-written / 10 compiled, 14 inline scripts,
27 modules with storage, local sites 94, session 6,
injected 65, cache 10, IndexedDB/adjacent/enumeration/
obfuscated 0, distinct keys local 32 / session 1 /
cache 2 / compiled 1, key refs 227, dynamic-key
sites 76, direct-write 23, governed-helper calls 27,
quarantine regexes 12, known-legacy pinned 2, 13 rules)
in the release gate without changing any `site/` byte
— static only, no storage is read, key names/values
never echoed, and runtime storage behaviour and
physical-device behaviour are unverified
(checklist item 33) — and B56 is the resolution
executed-check operations runbook plus a synthetic
dry-run validator only (January 11 = 7 documented +
3 flagged + 1 source-ineligible, gate-countable
today 7, first check 2027-01-05 source-ineligible
never countable, first gate deadline 2027-01-06,
B37 decision strictly before 2027-01-18T15:00:00Z;
missed check surfaces OVERDUE, never auto-resolved;
flagged accounted not gate/comparator-countable,
void/tie accounted never gate N; best verdict
SYNTHETIC-ONLY, verified/resolved-real/gate-pass/
rating-change pinned false): it resolves and scores
nothing real, cohort 51/60, labellers unsecured,
resolved N=0 (checklist item 34); A116
pins the font-loading state (21 pages, 11 CSS files,
47 stylesheet links 40 local / 7 Google Fonts, 71
`@font-face` rules, 23 woff2 files 684,212 bytes,
88 font stacks all with a generic fallback, CSP
font-src self/none/google 9/5/7, 32 rules, known-legacy
pin empty) in the release gate without changing any
`site/` byte — static only, no font or stylesheet is
fetched, and rendering, swap/fallback timing and
physical-device text behaviour are unverified
(checklist item 31) — and B55 is a synthetic
learning-experiment end-to-end dry run only (40 sealed
synthetic cases, learning 32/40 vs fixed 24/40 vs sham
22/40, margins +8/+10, multiplicity adjustment 3 for
effective margins 8/8, best verdict SYNTHETIC-ONLY,
verified/learning-demonstrated/rating-change pinned
false): it demonstrates no learning, cohort 51/60,
labellers unsecured, resolved N=0 (checklist item 32);
A114
pins the PWA/manifest state (21 pages, manifest files 0,
links 0, absence pinned 1, CSP manifest-src 'none' 21/21,
icon links 36 on 20 pages with declared sizes matching
pixels, theme-color 12 metas / 2 values with minority 3
pinned, apple-meta-without-icon x7 compiled pinned exact,
58 rules) in the release gate without changing any `site/`
byte — static only, no browser ran, and with no manifest
shipped the site is not installable as a PWA today;
install prompts and physical installability unverified
(checklist item 29) — and B54 is a synthetic three-role
decorrelation dry run only (mean raw agreement 106/135,
mean kappa 77/135, error phi 0.375, effective votes 12/7,
verifier error 2/10 Wilson [0.0567, 0.5098], same-family/
mirror caps at CONDITIONAL-SYNTHETIC-ONLY, best verdict
SYNTHETIC-ONLY, verified/independence/rating-change pinned
false): it measures no real decorrelation, labellers
unsecured, resolved N=0 (checklist item 30); A112
pins the JS syntax/module-graph state (63 JS files,
2,347,843 bytes, 53 classic-expected / 10 module-expected
compiled hashed bundles, all parseable under the goal they
are loaded as, 12 static + 8 literal dynamic imports, all
20 specifiers local/resolved, 14 inline classic scripts
parseable, known-legacy pin empty) in the release gate
without changing any `site/` byte — parse-only, code never
executed, runtime behaviour and browser/physical execution
unverified (checklist item 27) — and B53 is a synthetic
independent-reproduction dry run only (sealed hashes/
counts-only manifest, strict step order, hand-verified
kappa 0.85, arms 0.80 vs fixed 0.65/sham 0.60, Brier 0.17
vs comparator 0.178; best verdict
SYNTHETIC-ARITHMETIC-MATCH-ONLY, never VERIFIED or a B7
pass): it reproduces nothing real, B7 stays BLOCKED,
labellers/reviewer unsecured, resolved N=0 (checklist
item 28); A110
pins the script/resource-loading state (21 pages, 98 scripts
83 local/0 external/14 inline executable/1 inline data,
module 7 defer 48 async 7, head 54 with 7 render-blocking
compiled-legacy pins, hints 45, CSP hashes 15 / inline
hashed 14, 36 rules) in the release gate without changing
any `site/` byte — static markup only, JS-injected
scripts/hints and runtime load behaviour invisible and
browser/physical timing unverified (checklist item 25) —
and B52 is the owner-decision deadline/blocker ledger only
(14 items, 11 owner-only / 0 agent-unblocked / 3 time-bound,
14 open / 0 decided, next deadline B37 strictly before
2027-01-18T15:00:00Z, bounds not forecasts, verdict
BLOCKED, all-clear synthetic earns only
COUNTS-CONSISTENT-ONLY): it decides nothing, no decision
hash proves owner authenticity, labellers remain
unsecured, resolved N=0 (checklist item 26); A108
pins the text-encoding state (112 text files, 4,066,778 bytes,
all valid UTF-8 with no BOM, NUL/control bytes or bare CR,
95 LF-only / 0 CRLF-only / 17 with no line endings, 44 binary
files excluded by extension, known-legacy
missing-final-newline x18 pinned exactly) in the release gate
without changing any `site/` byte — byte-level checks only,
mojibake/declared-charset/C1 controls pass and rendering is
unverified (checklist item 23) — and B51 is the unified Gate B
counts-only cross-check only (B49 partition 74 = 64 + 5 + 4 + 1,
eligible 73, resolved N=0, gate20 buffer 8, gate50 buffer 14;
cohort 51/60, queue 60 protected 57/60 expiry candidates 0;
separate ledgers never summed; Gate B FAIL/BLOCKED with 7 named
blockers, and even an all-clear synthetic earns only
COUNTS-CONSISTENT-ONLY, never a pass): it resolves, labels and
scores nothing real, labellers remain unsecured, resolved N=0
(checklist item 24); A106
pins the image/media state (32 files, 3,556,366 bytes, 15 JPEG /
11 SVG / 6 PNG, dimensions parsed 32/32, 8 embedded data:image
payloads magic-matched, referenced/unreferenced 26/6 per A92)
in the release gate without changing any `site/` byte — static
header/structure only, pixel data never decoded and rendering
unverified — and two JPEGs ship with pinned space padding after
EOI (`images/apexvoidx-avatar.jpg` 2,764 bytes and
`images/stillcomp-avatar.jpg` 3,848 bytes, 6,612 total) unless
Tyson separately approves the trim (checklist item 21) — and B50
is the cohort completion + sealing trigger readiness packet
only (counts-only: cohort 51/60, 9 to target, earliest bound
2026-12-29 at the ≤6/day cap, unconditional latest unbounded,
stop-at-60 unconditional, blind extension check + hash-bound
owner authorization, sealing does not clear DS-08 queue 60):
it intakes, labels and seals nothing real, labellers remain
unsecured, resolved N=0 (checklist item 22); A104
pins the public JSON/data state (3 known files, 315,778 bytes,
signals schemaVersion 2 / 3 records sig-001–003, status-log
14 entries, seed twin exact, known-legacy pin empty) in the
release gate without changing any `site/` byte — static shape
only, shape is not truth and URL liveness is never fetched
(checklist item 19) — and B49 is the unified Jan–Jun 2027
resolution operations calendar only: it resolves and scores
nothing, resolved N=0, busiest due days 2027-03-17 (5) and
2027-06-30 (7), and real checks still need executed checks
at/after their deadlines plus B19 methodology approval before
any real scoring (checklist item 20); A102
pins the CSS state (11 files, 0 inline style blocks, 1844 blocks,
77 `url()` refs all local/resolving, 0 `@import`/`@charset`,
compiled known-legacy pin empty) in the release gate without
changing any stylesheet — static tokenizer only, selectors/values
not validated and cascade/computed-style/browser rendering
unverified (checklist item 17) — and B48 is April–June 2027
resolution readiness only: it resolves and scores nothing,
resolved N=0, and real April–June checks still need executed
checks at/after their deadlines plus B19 methodology approval
before any real scoring (checklist item 18); A100
pins the HTML structure state (3350 elements, 2 forms, 0 iframes,
685 interactive, known-legacy pin set empty) in the release gate
without changing any page — static tokenizer only, JS-built DOM
invisible and browser parsing/layout unverified (checklist
item 15) — and B47 is February–March 2027 resolution readiness
only: it resolves and scores nothing, resolved N=0, and real
February–March checks still need executed checks at/after their
deadlines plus the B37/seed decisions recorded strictly before
each affected deadline (checklist item 16); A98
pins the structured-data state (1 JSON-LD block, 0 hreflang,
6 robots metas) in the release gate without adding schema or
hreflang — static only, search-engine/rich-result treatment
unverified (checklist item 13) — and B46 is a synthetic January
executed-check rehearsal only: it resolves and scores nothing
real, resolved N=0, and real January checks still need executed
checks at/after their deadlines plus B19 methodology approval
before any real scoring (checklist item 14); A96
pins the meta/social state (including the A6 legacy duplicates)
in the release gate without fixing it — static only, crawler/
social-card treatment unverified — and B45 is a synthetic
calibration-scoring dry run only: it scores nothing real,
resolved N=0, and owner methodology approval is still required
before any real use (checklist item 12); the
A92 pinned-orphan files ship as-is unless Tyson separately approves
pruning (checklist item 10), B43 is a synthetic sealing dry run only
and seals nothing real (checklist item 11), A94 pins the A6 duplicate
routes in the release gate without fixing them (checklist item 2) and
B44 is January resolution readiness only — nothing resolved, resolved
N=0, first gate-countable deadline 2027-01-06 and the B37 decision
clock runs strictly before 2027-01-18T15:00:00Z (checklist item 9),
A87's
six changed `site/` files and A90's `site/sw.js` cache-version bump
(below) have no new browser pass — static
a11y audit / pins only — and the A57
due-queue panel still has no real-browser or physical-device run. A59's
live browser run is BLOCKED on browser-download approval (0 assertions
run, no screenshots); A61 verified the panel without a browser (real
HTML parsed, page script chain in a Node vm, HTML sinks trapped —
counts/corrupt/XSS/zero-writes proven, layout/real CSP/SW/physical
unproven). The panel is read-only and fail-closed, and step 6 verifies
it live; if Tyson wants the A59 headless-browser pass before deploy
instead, approving that browser download is a pre-deploy step to order,
not assume.

## Branch state (A143 refresh, supersedes the A141 ceee14e snapshot)
- `improve/competitive-engine-2026-12-26` @ **`a8dd84b`**
  (`a8dd84b1999c457f5e217d71064f2395a9889b5f`, "A141/A142/B68 register
  (1690/1690 integrated, no deploy)").
  A143 itself is a doc + test-pin refresh only, on
  `milestone/a143-deploy-prep` off `a8dd84b`; it touches no `site/`
  files, so the shipped `site/` bytes are identical whether Tyson
  deploys `a8dd84b` or the successor with A143 merged. The
  exact-commit rule still applies: Tyson's go must name the exact
  successor commit `<SUCCESSOR-COMMIT — integrator fills>` once the
  integrator fills it. A go naming only `a8dd84b` or only `ceee14e` or only `9237c01` or only `39251db` or only `a6a8155` or only `363841e` or only `31cb216` or only `f4a810a` or only `206f766` or only `aecc76c` or only `b5af5f3` or only `4e6a5ab` or only `3612fb8` or only `f4ff545` or only `43a91a7` or only `1acb18b` or only `700d1ca` or only `71b511e` or only `966fdf9` or only `63b8941` or only `9780eac` or only `5cd650b` or only `e1c5bd8` or only `3f641cd`
  or only `78461ad` or only `9454ad1` or only `200bbeb` does not cover that successor, and silence is
  not a go.
- **A141/A142/B68 on top of A139/A140/B67 (re-verified A143):** A141 was
  the deploy-prep refresh at `ceee14e` (doc + test pin only,
  successor placeholder). A142 added inline text-semantics
  checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 21 pages, 3199
  elements, 82 em/strong, 20 b/i/u/s/small, 13 code,
  1 blockquote, 1 q, 8 wbr, 0 time, 0 abbr, 0 address,
  0 data, 0 meter, 0 progress, 0 output, 0 dfn, 0 mark,
  0 sub/sup, 0 kbd/samp/var, 0 cite elements, 0 ins/del,
  0 bdi/bdo, 0 inline lang, html lang 21/21, 2 hidden
  inline (emptiness-exempt), 151 foreign elements
  skipped, 0 custom elements; 32 fail-closed rules
  covering time datetime grammar and text coherence,
  abbr expansion, address content, blockquote/q cite
  URLs, data machine value, meter/progress numeric
  coherence, duplicate dfn, empty or redundantly nested
  emphasis/code-family markup, u-as-link masquerade,
  cite holding a raw URL, and inline lang validity and
  non-redundancy, with exact totals pinned in tests and
  every rule mutation-tested; findings carry
  page+rule+counts only, text, datetime/cite/lang
  values, titles and attribute values are never echoed.
  Zero defects and zero known-legacy pins; everything
  is clean, no compiled file was hand-edited, and pin
  growth/shrinkage is a finding never re-pinned to
  pass (checklist item 57). Static only: no DOM is
  built, JS-created or JS-populated inline semantics,
  runtime hidden/aria-hidden toggling, class- or
  stylesheet-based hiding, shadow DOM, whether a
  datetime or expansion is true, screen-reader
  announcement and physical-device behaviour (A8) are
  unverified, and the unused time/abbr/address/data/
  meter/progress/output/dfn/inline-lang surfaces are
  mutation-tested only. B68 is the synthetic
  competitive-benchmark head-to-head dry-run validator
  (tool/doc/tests only, does not ship, synthetic
  summaries generated in-code, no files read, no
  external data fetched, nobody contacted): one sealed
  task-set hash and one sealed rubric hash must be
  identical across every system and the scoring
  summary, blind scoring by at least 2 independent
  scorers with a distinct adjudicator and kappa at
  least 0.60, same-model or synthetic-persona scoring
  blocks, selective exclusion of tasks or comparators
  is refused, partitions reconcile exactly, required
  margin includes multiplicity and prior-attempt
  accounting, weakened bars are refused even
  resealed/re-anchored, and a comparator ahead is
  reported honestly as comparator-ahead-synthetic with
  the winner named; sealed hashes/counts only with
  content-bearing fields refused whole, counts alone
  never pass, and plain superior/PASS/VERIFIED
  vocabulary and verified/superiorityProven/gatePass/
  ratingChange true are refused outright; comparator
  names Hermes/Letta/Perplexity/Elicit are labels only,
  never measurements of any real product;
  hand-verified margins 9/7/8/10, minimum 7 vs
  required 6, 54/54 scenarios. Its best verdict is
  SYNTHETIC-ONLY — it can never yield VERIFIED,
  proven superiority, a Gate B pass or a rating
  change; the real state is BLOCKED with no real
  head-to-head run, labellers 0/2, and a consistent
  rewrite of bars, hashes and anchor is undetectable
  in one record (A7). Nothing was run, contacted,
  spent or anchored; cohort 51/60, queue 66,
  labellers unsecured, resolved N=0 (checklist
  item 58). Integrated suite **1690/1690**
  (1672/1672 at `ceee14e` + 10 A142 + 8 B68),
  release-audit PASS 0 findings (below).
- **A139/A140/B67 on top of A137/A138/B66 (re-verified A143):** A139 was
  the deploy-prep refresh at `9237c01` (doc + test pin only,
  successor placeholder). A140 added link-text/anchor
  semantics checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 21 pages, 3199
  elements, 379 anchors (0 without href), 0 areas, 379
  links all judged and all named, 21 with `aria-label`,
  0 with `aria-labelledby`, 0 with `title`, 0 image-only,
  10 images in links, 17 svg in links, 125 external /
  220 internal / 33 fragment / 1 hash-route / 0 mailto /
  0 tel / 0 other-scheme, 0 dangerous-scheme
  (A86-owned count), 124 `target=_blank` of which 16
  warned, 12 skip links, same-href multiple-names
  extra 50 (inventory only), 12 duplicate-name groups,
  3 names over 100 chars, 151 foreign elements skipped,
  0 custom elements; 25 fail-closed rules covering
  unnamed/image-only-unnamed links, generic/symbol-only/
  URL names, duplicate-name-different-href and
  same-href-same-text-different-name, empty/fragment-
  only/query-only/whitespace hrefs, missing same-page
  fragment targets, target-blank warning and its lying
  converse, target typos and redundant `_self`, image-alt
  quality, label-in-name, redundant aria-label/title,
  title-only naming and mailto/tel name coherence, with
  exact totals pinned in tests and every rule
  mutation-tested; findings carry page+rule+counts
  only, link text, accessible names, hrefs and
  attribute values are never echoed. Exactly 137
  defects, all pinned known-legacy marker-scoped:
  `target-blank-without-warning` 108 across eleven
  pages, `duplicate-link-name-different-href` 26 extra
  hrefs across five hand-written pages, and
  `label-in-name-mismatch` 3 (the home pinned-post link
  and the two domains brand links); everything else is
  clean, no compiled file was hand-edited, and pin
  growth/shrinkage is a finding never re-pinned to
  pass (checklist item 55). Static only: no DOM is
  built, JS-created or JS-renamed links, runtime
  hidden/aria-hidden toggling, class- or stylesheet-
  based hiding, shadow DOM, CSS-generated content,
  cross-page name/fragment coherence, external
  destination liveness (never fetched), screen-reader
  link-list announcement, voice-control targeting and
  physical-device behaviour (A8) are unverified, and
  the new-tab warning, redundant aria-label/title/
  target and mailto/tel coherence rules are house
  rules stricter than the WCAG minimum. B67 is the
  synthetic rating-reassessment dry-run combiner
  validator (tool/doc/tests only, does not ship,
  synthetic summaries generated in-code, no files
  read): 4.0 by either path — Path A completed
  pre-registered cohort beating fixed and sham under
  multiplicity-corrected bars, or Path B at least 20
  eligible resolved predictions with Brier strictly
  beating the locked comparator on identical records —
  and 4.5-proposed additionally requires the 4.0 tier
  and every B19 G2-G7 leg (replication, at least 50
  resolved beating comparators on Brier and log-loss
  with calibration, kappa at least 0.60, independent
  reproduction, anchored integrity, no critical
  defects plus physical UAT), combining
  non-compensatorily with supported tier =
  min(evidence); sealed hashes/counts only with
  content-bearing fields refused whole, counts alone
  never pass, synthetic/mixed/operator-coded evidence
  never counts, weakened bars are refused even
  resealed/re-anchored, selective exclusion is
  refused, partitions reconcile exactly, and margins,
  kappa, Brier/log-loss diffs and tier are recomputed,
  never trusted, with plain `4.5`, `4.2`, PASS/VERIFIED
  and verified/gatePass/ratingChange true refused
  outright; hand-verified margins 9/12 vs required 6,
  Brier diff 0.0080, kappa 0.6806, 61/61 scenarios.
  Its best tier is 4.5-proposed-synthetic — B19
  criteria are proposed, not owner-approved, so it
  can never yield VERIFIED, a plain 4.5, a Gate B
  pass or a rating change; the real state evaluates
  tier 3.8 with all eight legs blocked and named,
  leg summaries are caller-asserted, and a consistent
  rewrite of bars, legs and anchor is undetectable
  in one record (A7). Nothing was approved, resolved,
  labelled or anchored; cohort 51/60, queue 60,
  labellers unsecured, resolved N=0 (checklist
  item 56). Integrated suite **1672/1672**
  (1651/1651 at `9237c01` + 13 A140 + 8 B67),
  release-audit PASS 0 findings (below).
- **A137/A138/B66 on top of A135/A136/B65 (re-verified A143):** A137 was
  the deploy-prep refresh at `39251db` (doc + test pin only,
  successor placeholder). A138 added landmark/navigation
  semantics checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 21 pages, 3199
  elements, 135 visible landmarks (banner 20,
  contentinfo 20, main 20, navigation 23, complementary
  1, region 51, search 0, form 0), 75 named / 60
  unnamed (exactly the unnamed banner/contentinfo/main
  trio on 20 pages), 5 hidden landmarks, 0 aria-hidden
  landmarks, 0 explicit landmark roles, 28 headers
  (8 scoped), 21 footers (1 scoped), 24 nav elements,
  1 aside, 20 main elements, 56 sections (55 named),
  2 forms (0 named), 2 breadcrumb navs, 0 pagination
  navs, 16 `aria-current="page"`, 12 skip links,
  20/21 pages with main/banner/contentinfo/navigation,
  151 foreign elements skipped, 0 custom elements;
  33 fail-closed rules covering main/banner/contentinfo
  presence and uniqueness, top-level and nesting
  coherence, navigation/complementary/region/form/
  search naming, role-word and cross-role duplicate
  names, aria-hidden and empty landmarks, navigation/
  search/form content, breadcrumb/pagination naming
  and current-page coherence, stray or duplicate
  `aria-current="page"`, skip-target-is-main,
  landmark roles on interactive elements and landmark
  document order, with exact totals pinned in tests
  and every rule mutation-tested; findings carry
  page+rule+counts only, attribute values, ids, class
  names and accessible names are never echoed.
  Exactly 10 defects, all pinned known-legacy
  marker-scoped: the seven compiled legacy directory
  pages each carry a skip link landing on a
  `<div id="content">`, not a main landmark
  (`skip-target-not-main` 7; compiled React SSR output
  with no source in this repo, never hand-edited),
  and `site/research/index.html` carries three empty
  visible landmarks in static markup
  (`landmark-empty` 3: main plus two navigation
  landmarks populated by the research scripts at
  runtime, runtime population unproven); the scanner
  moved stub carries no landmarks, absence
  inventory-pinned in tests not a finding, and pin
  growth/shrinkage is a finding never re-pinned to
  pass (checklist item 53). Static only: no DOM is
  built, JS-created or JS-populated landmarks,
  runtime hidden/aria-hidden toggling, class- or
  stylesheet-based hiding, shadow DOM, whether an
  `aria-current` link points at its own page, name
  meaning beyond the role-word/pattern-word checks,
  screen-reader announcement and physical-device
  behaviour (A8) are unverified, and the
  always-named navigation/complementary, pattern-word
  breadcrumb/pagination, current-page-inside-
  navigation and skip-target-is-main rules are house
  rules stricter than the ARIA minimum. B66 is the
  synthetic Gate A verdict-computation dry-run
  validator (tool/doc/tests only, does not ship,
  synthetic summaries generated in-code, no files
  read): eleven legs combine non-compensatorily —
  five evidence legs (release-audit/suite, front-door
  identity, offline/SW, security/CSP, accessibility/
  static audits) plus six named owner-decision legs
  (A6, A7, A8, A59, remote-confirm, deploy go/no-go) —
  so any leg FAIL yields FAIL/BLOCKED, no failure
  but any leg BLOCKED yields CONDITIONAL FAIL naming
  every blocker, and no leg's strength offsets
  another's failure or an unmade owner decision;
  sealed hashes/counts only with content-bearing
  fields refused whole, counts alone never pass,
  weakened bars are refused even resealed, partitions
  reconcile exactly, the deploy go hash binds bars
  plus the other ten leg hashes, and metrics and
  verdict are recomputed, never trusted, with a
  claimed PASS/VERIFIED refused outright;
  hand-verified full-pass suite 1630 + 0 = 1630,
  release audit 24 checks 0 findings, 12 known-legacy
  pins, front-door/offline/security/accessibility
  checks 4/4 each, CSP and accessibility 21/21 pages,
  owner legs 6/6 approvals, 74/74 scenarios. Its best
  verdict is SYNTHETIC-ALL-LEGS-MET — verified,
  gatePass, ratingChange and deployAuthorized are
  pinned false, so it can never yield VERIFIED, a
  Gate A pass, a rating change or a deploy go; the
  real state evaluates CONDITIONAL FAIL with no
  failed leg and all eleven legs blocked and named
  (five evidence legs counts-only without sealed
  hashes, six owner legs open), leg summaries are
  caller-asserted, and a consistent rewrite of bars,
  legs and deploy go is undetectable in one record
  (A7). Nothing was decided, anchored or deployed;
  cohort 51/60, queue 60, labellers unsecured,
  resolved N=0 (checklist item 54). Integrated suite
  **1651/1651** (1630/1630 at `39251db` + 13 A138 +
  8 B66), release-audit PASS 0 findings (below).
- **A135/A136/B65 on top of A133/A134/B64 (re-verified A143):** A135 was
  the deploy-prep refresh at `a6a8155` (doc + test pin only,
  successor placeholder). A136 added inline SVG semantics
  checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 21 pages, 3199
  elements, 49 svg roots (0 nested), 151 svg elements,
  49 decorative roots all `aria-hidden="true"`, 0 named
  roots, 0 role=img/graphics-symbol elements, 0 titles,
  0 descs, 0 uses, 0 links, 0 images, 8 text elements,
  49 viewBoxes (all valid), 96 width/height attributes,
  0 ids inside SVG, 0 fragment references, 1 focusable
  attribute (`focusable="false"` on the hand-written
  hero graphic), 0 tabindex attributes, 0 MathML
  elements; 33 fail-closed rules covering root naming
  and decorative coherence, role coherence/unknown
  roles, aria-hidden/focus coherence inside SVG,
  title/desc position/multiplicity/emptiness, empty
  ids, use/fragment/aria reference resolution and
  unknown aria attributes, viewBox/dimension/
  preserveAspectRatio/xmlns grammar, inertness
  (script/style/event-handler/foreignObject/
  javascript: href/external references), SVG link
  naming and empty roots, with exact totals pinned in
  tests and every rule mutation-tested; findings carry
  page+rule+counts only, attribute values, ids and
  title text are never echoed. Zero defects and zero
  known-legacy pins: the compiled lucide icons and the
  hand-written decorative marks are already coherent,
  no compiled file was hand-edited, and the naming,
  title/desc, use/fragment/aria-reference, role, link
  and inertness surfaces are unused in the current
  tree and mutation-tested only (checklist item 51).
  Static only: no DOM is built, JS-created or
  JS-populated SVG, runtime aria-hidden/focus state,
  shadow DOM, CSS-based hiding, keyboard and
  screen-reader announcement and physical-device
  behaviour (A8) are unverified, stray content is
  judged where written, and the naming, no-empty-shell,
  no-style, positive-dimension and
  self-contained-reference rules are house rules
  stricter than the SVG minimum. B65 is the synthetic
  Gate B verdict-computation dry-run validator
  (tool/doc/tests only, does not ship, synthetic
  summaries generated in-code, no files read): five
  sealed evidence legs (cohort arm vs fixed+sham with
  multiplicity, kappa/labeller, prediction
  Brier/log-loss vs comparator with gate20/gate50 N,
  independence/reproduction, anchoring) combine
  non-compensatorily, so any leg missing, failed or
  blocked yields FAIL/BLOCKED naming the legs and no
  leg's strength offsets another's failure; sealed
  hashes/counts only with content-bearing fields
  refused whole, counts alone never pass, weakened
  bars are refused even resealed/re-anchored,
  partitions reconcile exactly, and margins, Brier/
  log-loss diffs and gate status are recomputed,
  never trusted, with a claimed PASS/VERIFIED refused
  outright; hand-verified full-pass margins 9/12 vs
  required 6, kappa 0.6806, resolved 52 with Brier
  0.1700 vs 0.1780 and log-loss 0.5130 vs 0.5363,
  48/48 scenarios. Its best verdict is
  SYNTHETIC-ALL-LEGS-MET — verified, gatePass and
  ratingChange are pinned false, so it can never
  yield VERIFIED, a Gate B pass or a rating change;
  the real state evaluates FAIL/BLOCKED with all five
  legs blocked and named, leg summaries are
  caller-asserted, and a consistent rewrite of bars,
  legs and anchor is undetectable in one record (A7).
  Nothing was resolved, labelled or anchored; cohort
  51/60, queue 60, labellers unsecured, resolved
  N=0 (checklist item 52). Integrated suite
  **1630/1630** (1608/1608 at `a6a8155` + 15 A136 +
  7 B65), release-audit PASS 0 findings (below).
- **A133/A134/B64 on top of A131/A132/B63 (re-verified A143):** A133 was
  the deploy-prep refresh at `363841e` (doc + test pin only,
  successor placeholder). A134 added disclosure/dialog
  semantics checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 21 pages, 3199
  elements, 12 details, 12 summaries, 1 dialog, 0
  popovers, 1 open details, 0 open dialogs, 0 named
  details (0 name groups), 0 popovertarget/
  popovertargetaction/command/commandfor attributes,
  0 aria-expanded summaries, 0 dialog form methods,
  0 role=dialog/alertdialog, 151 foreign (SVG/MathML)
  elements skipped, 0 custom elements; 27 fail-closed
  rules covering summary parent/presence/multiplicity/
  position/naming/interactive content, details content
  emptiness, open-attribute boolean traps, exclusive-
  accordion name groups, dialog/popover emptiness and
  dialog naming, popover value grammar, invoker
  target resolution and command/target coherence,
  aria-expanded agreement with native open state,
  disclosure role coherence, and dialog-method forms
  outside a dialog, with exact totals pinned in tests
  and every rule mutation-tested; findings carry
  page+rule+counts only, attribute values, ids and
  label text are never echoed. Exactly 1 defect,
  pinned known-legacy marker-scoped to the research
  page: its sheet `<dialog>` is empty in static markup
  (`dialog-empty` 1) and is populated by script at
  runtime before showing — fixing it (rendering a
  static placeholder inside the dialog) is an owner
  cleanup with its CACHE_VERSION bump, not changed
  here, never hand-edited around (checklist
  item 49). The hand-written FAQ disclosures are clean,
  the compiled legacy pages carry no disclosure/dialog
  markup at all, and everything else is clean under
  these rules. Static only: no DOM is built, JS-created
  or JS-populated disclosure content, runtime
  open/popover/modal state, shadow DOM, keyboard and
  screen-reader announcement and physical-device
  behaviour (A8) are unverified, stray content is
  judged where written, and the summary-required,
  no-empty-shell and dialog-name rules are house rules
  stricter than the HTML minimum. B64 is the synthetic
  labeller label-return/kappa-sealing/adjudication
  dry-run validator (tool/doc/tests only, does not
  ship, synthetic label codes generated in-code, no
  files read): the sealed manifest carries hashes/
  counts only with case count inside the 48-84 cohort
  frame and any content-bearing field refused whole;
  exactly two labellers plus a distinct adjudicator,
  all distinct from intake/scorer/tuner/owner; each
  submission covers exactly the sealed case set, so
  missing/extra/duplicate cases (selective exclusion)
  are refused even resealed; labels are sealed before
  kappa, the kappa seal binds both submission hashes
  and its n/agree/agreement/kappa/contingency are
  recomputed from the sealed codes, so inflated kappa
  or an n folding in abstentions is refused even
  resealed and labels edited after kappa are caught
  by the hash binding; abstentions are excluded from
  kappa n, accounted per labeller and as single- and
  both-abstain, and never guessed — a both-abstain
  case must not be adjudicated and an adjudicator
  abstention stays unresolved; adjudication binds the
  kappa hash, starts only after the kappa seal, and
  decides exactly the disagreement plus
  single-abstention set; exact partition cases =
  agreed + adjudicatedDecided + unresolvedAbstain,
  hand-verified kappa 211/310 = 0.6806 (n=54, agree
  43), abstentions L1=5 L2=4 single=3 both=3,
  partition 60 = 43 agreed + 13 adjudicated +
  4 unresolved-abstain, 43/43 scenarios. Its best
  verdict is SYNTHETIC-ONLY — verified,
  independenceProven, labellersSecured, gatePass and
  ratingChange are pinned false, so it can never
  yield VERIFIED, secured labellers, proven
  independence, a Gate B pass or a rating change;
  identity and independence of any future real
  labeller stay caller-asserted and a consistent
  rewrite replacing the manifest anchor is
  undetectable in one record (A7). No real labels
  exist and nobody was contacted; cohort
  51/60, queue 60, labellers unsecured, resolved
  N=0 (checklist item 50). Integrated suite
  **1608/1608** (1587/1587 at `363841e` + 14 A134 +
  7 B64), release-audit PASS 0 findings (below).
- **A131/A132/B63 on top of A129/A130/B62 (re-verified A143):** A131 was
  the deploy-prep refresh at `31cb216` (doc + test pin only,
  successor placeholder). A132 added list semantics
  checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 21 pages, 3199
  elements, 23 lists (16 ul, 2 ol, 0 menu, 5 dl), 78
  items, 35 terms, 35 definitions, 35 dl groups, 0
  nested lists, 0 start/reversed/type/value attributes,
  0 explicit role=list/listitem, 0 aria-setsize/
  posinset/level attributes, 151 foreign (SVG/MathML)
  elements skipped, 0 custom elements; 22 fail-closed
  rules covering li/dt/dd parents, ul/ol/menu/dl
  content models, nested lists outside li, dl group
  shape/order/completeness, empty lists/items/terms/
  definitions, heading or sectioning content inside
  dt, stray list text, ol start/type/reversed and li
  value grammar and placement, list-role coherence,
  and aria position/level agreement with the native
  list, with exact totals pinned in tests and every
  rule mutation-tested; findings carry page+rule+counts
  only, attribute values, ids and item text are never
  echoed. Exactly 1 defect, pinned known-legacy
  marker-scoped to the research page: its
  `ul#search-results` is empty in static markup
  (`list-empty` 1) and is populated by script only
  after a search — fixing it (removing the empty list
  from static markup or rendering a placeholder item)
  is an owner cleanup with its CACHE_VERSION bump, not
  changed here, never hand-edited around (checklist
  item 47). The compiled legacy lists are clean and
  everything else is clean under these rules. Static
  only: no DOM is built, JS-created or JS-repaired
  lists, shadow DOM, screen-reader announcement of
  item counts and levels and physical-device
  behaviour (A8) are unverified, stray content is
  judged where written, and the empty-list,
  empty-item, complete-aria-coverage and
  strict-integer rules are house rules stricter than
  the HTML minimum. B63 is the synthetic labeller
  packet distribution/receipt dry-run validator
  (tool/doc/tests only, does not ship, synthetic
  packets generated in-code, no files read): the
  sealed manifest carries hashes/counts only with
  case count inside the 48-84 cohort frame and any
  content-bearing field refused whole; exactly two
  labellers plus a distinct adjudicator, all distinct
  from intake/scorer/tuner/owner; per-labeller blind
  variants are recomputed from the recorded seed, so
  a tampered order is refused even resealed, orders
  differ between labellers and from canonical, and
  weakened blindness floors are refused; dispatch,
  acknowledgement and return form a seq-contiguous
  hash chain from the manifest hash, a short return
  is a partial return never silently completed,
  overdue surfaces OVERDUE_ESCALATE_OWNER and never
  auto-substitutes, and replacement is allowed only
  before any labels returned, with the prior packet
  voided and accounted and a fresh blind packet to a
  fresh person; exact partition dispatched =
  returned + voided + active, hand-verified
  dispatched 2 = returned 2 and dispatched 3 =
  2 returned + 1 voided, 35/35 scenarios. Its best
  verdict is SYNTHETIC-ONLY — verified,
  independenceProven, labellersSecured, gatePass and
  ratingChange are pinned false, so it can never
  yield VERIFIED, secured labellers, proven
  independence, a Gate B pass or a rating change;
  identity and independence of any future real
  labeller stay caller-asserted and a consistent
  rewrite replacing the manifest anchor is
  undetectable in one packet (A7). No real packet
  was created and nobody was contacted; cohort
  51/60, queue 60, labellers unsecured, resolved
  N=0 (checklist item 48). Integrated suite
  **1587/1587** (1562/1562 at `31cb216` + 15 A132 +
  10 B63), release-audit PASS 0 findings (below).
- **A129/A130/B62 on top of A127/A128/B61 (re-verified A143):** A129 was
  the deploy-prep refresh at `f4a810a` (doc + test pin only,
  successor placeholder). A130 added focus/tabindex semantics
  checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 21 pages, 3199
  elements, 7 tabindex attributes (all -1: five
  `<main id="content">` skip targets, one h3, one p on
  the intelligence page), 556 tabbable, 7
  programmatic-focusable, 582 natively interactive,
  12 skip links, 12 hidden attributes, 0 accesskey,
  0 autofocus, 0 inert, 0 contenteditable, 0 inline
  display/visibility styles, 151 foreign (SVG/MathML)
  elements skipped, 0 custom elements; 21 fail-closed
  rules covering tabindex validity/sign/redundancy/
  on-disabled, interactive elements removed from the
  tab order, noninteractive tab stops, focus intent
  in hidden or aria-hidden subtrees, accesskey grammar
  and collisions, autofocus coherence beyond A122's
  form controls, skip-link target/first/tabbable/
  duplicate coherence, and contenteditable/hidden/
  inert value traps, with exact totals pinned in
  tests and every rule mutation-tested; findings carry
  page+rule+counts only, attribute values, ids, class
  names, link text and hrefs are never echoed.
  Exactly 7 defects, all pinned known-legacy
  marker-scoped, one on each compiled legacy directory
  page: its skip link targets a `<div id="content">`
  with no tabindex (`skip-link-target-not-focusable`
  1 each) — fixing it (`tabindex="-1"` on the target,
  or a `<main tabindex="-1">` as the five hand-written
  pages already have) is an owner cleanup at the
  source/rebuild, not changed here, never hand-edited
  around (checklist item 45). The five hand-written
  skip links are clean and everything else is clean
  under these rules, including the home page's hidden
  scanner drawer (the legitimate closed-drawer
  pattern). Static only: no DOM is built, JS-created
  or JS-repaired focusables, shadow DOM, class-based
  hiding, actual tab order, keyboard behaviour,
  screen-reader announcement and physical-device
  behaviour (A8) are unverified, and the
  no-positive-tabindex, tabindex-only-0/-1,
  no-redundant-tabindex and focusable-skip-target
  rules are house rules stricter than the HTML
  minimum. B62 is the synthetic resolution-reporting
  dry-run validator (tool/doc/tests only, does not
  ship, synthetic records generated in-code, real
  ledgers not read): N=0 is unscored with null
  metrics, never 0.0, and a claimed number at N=0 is
  a FAIL-DISCREPANCY; the exact partition
  totalLocked = scored + void + tie + unresolved +
  missing-due is declared up front, with missing-due
  disclosed and never silently dropped; the
  pre-declaration (subset rule all-locked, B45 fixed
  buckets, paired-identical comparator, window,
  methodology hash, totalLocked) is hash-anchored
  with the locked id-hash set before the window
  opens, so a cherry-picked subset, window, bucket
  scheme or comparator rule is refused even resealed;
  the comparator is paired on identical records and
  a comparator win is reported as a comparator win,
  never suppressed; disclosure (N, void/tie/
  unresolved/missing-due, flagged/excluded, all five
  buckets plus ECE, date range, window, methodology
  hash) is mandatory and exact, and a missing or
  disagreeing disclosure refuses the report whole;
  hand-verified partition 12 locked = 6 scored +
  1 void + 1 tie + 2 unresolved + 2 missing-due,
  engine Brier 0.348333, paired engine 0.41 vs
  comparator 0.37 (comparator wins,
  fullSetComparatorClaimBlocked), ECE 0.45, 33/33
  scenarios. Its best verdict is SYNTHETIC-ONLY —
  verified, gatePass, ratingChange and
  selfScorePublished are pinned false, so it can
  never yield VERIFIED, a published self-score, a
  Gate B pass or a rating change; it publishes,
  resolves and scores nothing real and proves no
  forecast good. Nothing was published; cohort
  51/60, queue 60, labellers unsecured, nobody was
  contacted, resolved N=0 (checklist item 46).
  Integrated suite **1562/1562** (1538/1538 at
  `f4a810a` + 13 A130 + 11 B62), release-audit PASS
  0 findings (below).
- **A127/A128/B61 on top of A125/A126/B60 (re-verified A143):** A127 was
  the deploy-prep refresh at `206f766` (doc + test pin only,
  successor placeholder). A128 added table semantics
  checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 21 pages, 3199
  elements, 2 tables (both data, 0 layout), 1 caption,
  4 sections, 13 rows, 55 cells (18 header), 0 colgroups,
  0 cols, 0 `headers` references, 11 scope attributes,
  0 span attributes, 151 foreign (SVG/MathML) elements
  skipped, 0 custom elements; 25 fail-closed rules
  covering table naming and caption placement, cell/row/
  section parents and table content model, section order/
  count/emptiness and colgroup shape, empty tables/rows,
  header-cell scope and association, span validity and
  grid placement, duplicate ids in table scope, layout-
  role coherence, ragged rows, unassociated data cells,
  aria grid agreement and sorted-column coherence, with
  exact totals pinned in tests and every rule mutation-
  tested; findings carry page+rule+counts only, attribute
  values, ids, captions and cell content are never echoed.
  Exactly 8 defects, all pinned known-legacy marker-scoped
  to the disclosure page table: no caption and no aria
  name (`table-unnamed` 1) and seven thead header cells
  with no scope (`header-scope-missing` 7) — fixing it
  (a caption and `scope="col"` on the seven header cells)
  is an owner cleanup with its cache-version bump and the
  A124 attribute-count pins updated together, not changed
  here, never hand-edited around (checklist item 43). The
  domains table is clean and everything else is clean
  under these rules. Static only: no DOM is built, JS-
  created or JS-repaired tables, shadow DOM, screen-reader
  announcement and physical-device behaviour (A8) are
  unverified, stray content is judged where written (no
  foster-parenting reconstruction), and the explicit-scope/
  named-table/positive-span rules are house rules stricter
  than the HTML minimum. B61 is the synthetic cohort
  arm-execution dry-run validator (tool/doc/tests only,
  does not ship, synthetic cases generated in-code, real
  cohort not read): strict hash-bound seal order (case
  list frozen, labels sealed, kappa computed, adjudication
  sealed, learning/fixed/sham arm runs, scoring verdict),
  arms bound to the adjudication and to the identical
  case-set hash, runner dispatch view label-blind and the
  runner separated from labellers, adjudicator and scorer,
  declared partition reconciling exactly with no dropped,
  extra, substituted, duplicate or excluded case in any
  arm, multiplicity adjustment added to both raw margins,
  exactly one run event per arm, and weakened bars refused
  even resealed; hand-verified 63 declared = 60 included
  + 3 excluded, kappa 0.85, learning 51/60 vs fixed 42/60
  vs sham 39/60, margins +9/+12, effective bar 9/9 met
  exactly vs fixed, 25/25 scenarios. Its best verdict is
  SYNTHETIC-ONLY — verified, learningDemonstrated, gatePass
  and ratingChange are pinned false, so it can never yield
  VERIFIED, demonstrated learning, a Gate B pass or a
  rating change; it runs nothing on the real cohort and
  proves no arm would win on real labels. Nothing was run
  on the real cohort; cohort 51/60, queue 60, labellers
  unsecured, nobody was contacted, resolved N=0 (checklist
  item 44). Integrated suite **1538/1538** (1508/1508 at
  `206f766` + 19 A128 + 11 B61), release-audit PASS
  0 findings (below).
- **A125/A126/B60 on top of A123/A124/B59 (re-verified A143):** A125 was
  the deploy-prep refresh at `aecc76c` (doc + test pin only,
  successor placeholder). A126 added ARIA semantics
  checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 21 pages, 3199
  elements, 262 aria attributes (11 distinct), 35 role
  attributes (6 distinct roles), 70 IDREF(S) references
  (8 dangling), 12 `aria-hidden="true"` elements,
  26 live regions, 135 landmarks, 151 foreign
  (SVG/MathML) elements skipped, 0 custom elements;
  17 rules covering unknown aria attributes/roles,
  abstract roles, invalid values and value ranges,
  redundant roles, inapplicable non-global aria
  attributes, naming-prohibited and empty labels,
  dangling/empty references, focusable elements in
  `aria-hidden` subtrees, presentation conflicts,
  required properties/names/owned children, and
  duplicate landmark names, with exact totals pinned
  in tests; findings carry page+rule+counts only,
  attribute values, ids and labels are never echoed.
  Exactly 16 defects, all pinned known-legacy
  marker-scoped: the seven compiled legacy pages each
  carry one dangling `aria-controls` (never
  hand-edited), `site/research/index.html` carries one
  statically dangling `aria-labelledby` on its sheet
  dialog whose heading is created at runtime, and
  eight hand-written pages each carry one follow menu
  with `role="menu"` whose links have no `menuitem`
  role — fixing the menus (menuitem roles, or dropping
  the menu role and `aria-haspopup` for a disclosure
  pattern) is an owner cleanup with its cache-version
  bump and the A124 attribute-count pins updated
  together, never hand-edited around (checklist
  item 41). Everything else is clean under these
  rules. Static only: no DOM is built, JS-set aria
  attributes, shadow DOM, keyboard interaction,
  screen-reader behaviour and physical-device
  behaviour (A8) are unverified, and the role/attribute
  tables are a defensible local subset, not the ARIA
  spec itself. B60 is the resolution appeal/correction
  validator plus a synthetic dry run (tool/doc/tests
  only, does not ship, synthetic fixtures generated
  in-code, real ledgers not read): the original
  outcome is derived from the sealed B59 determinations
  or blind adjudication, never asserted, and an
  abstention, unresolved disagreement or missing check
  has no final outcome to appeal; in the rehearsal
  standard only one of the two checkers has standing
  (locker, grader and adjudicator may not appeal their
  own record), grounds are limited to source-capture,
  rule-misapplication, procedural and transcription
  error (mere disagreement and new evidence alone are
  not recognized), the appeal window is a required
  1–90 days and never assumed, and exactly one appeal
  and one decision are accepted per record; one
  independent reviewer (distinct from checkers,
  appellant, adjudicator, locker and grader) may
  uphold, correct append-only with the original
  outcome preserved, or abstain finally, with pending
  and abstained appeals counted nowhere and the gate
  claim blocked; hand-verified partition due 5 = 3
  final-binary + 2 final void/tie + 0 pending +
  0 abstained, gate N=3 synthetic, gate delta 0,
  correction rate 1/2 and uphold rate 1/2, 47/47
  scenarios. Its best verdict is SYNTHETIC-ONLY —
  verified, resolved-real, gate-pass, rating-change
  and correction-proven are pinned false, so it can
  never yield VERIFIED, a real resolution or
  correction, a Gate B pass or a rating change;
  identity strings are self-asserted, grounds content
  is hash-bound but unseen, and whether appeals exist
  for real resolutions, who has standing, the window
  length and whether new evidence may qualify remain
  owner decisions. Nothing was resolved or corrected;
  cohort 51/60, labellers unsecured, nobody was
  contacted, resolved N=0 (checklist item 42).
  Integrated suite **1508/1508** (1473/1473 at
  `aecc76c` + 21 A126 + 14 B60), release-audit PASS
  0 findings (below).
- **A123/A124/B59 on top of A121/A122/B58 (re-verified A143):** A123 was
  the deploy-prep refresh at `b5af5f3` (doc + test pin only,
  successor placeholder). A124 added attribute-applicability
  checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 21 pages, 3199
  elements, 4182 attributes (67 distinct), 2122
  applicability-checked, 1721 global, 77 `data-*`,
  262 `aria-*`, 0 `on*`, 0 custom-element, 151 foreign
  (SVG/MathML) elements skipped; 114 rules (one
  `<attribute>-inapplicable` rule per element-specific
  attribute in the 113-attribute applicability table,
  plus `unknown-attribute` fail-closed), with input
  type-state narrowing (checked, image-state, file,
  multiple, pattern/length/size, placeholder,
  min/max/step, readonly, required, list, form-*
  submitter, popovertarget, dirname) and exact totals
  pinned in tests; findings carry page+rule+counts only,
  attribute values are never echoed. Exactly 6
  inapplicable attributes, all the A122-noted
  `autocomplete="off"` on five buttons and one `pre`
  on the intelligence page, pinned known-legacy
  marker-scoped to the human-audit panel markup —
  growth, shrinkage or a cleanup without a pin update
  is a stale-pin finding, and removing them is an
  owner cleanup with its cache-version bump, never
  hand-edited around (checklist item 39). The seven
  compiled legacy pages are clean under these rules,
  so a future defect there is a new-class finding.
  Static only: no DOM is built, JS-set attributes,
  custom-element properties, shadow DOM and
  runtime/physical-device behaviour (A8) are
  unverified, and the applicability table is a
  defensible local subset, not the HTML index itself.
  B59 is the resolution adjudication validator plus a
  synthetic dry run (tool/doc/tests only, does not
  ship, synthetic fixtures generated in-code, real
  ledgers not read): two distinct checkers (neither
  locker nor grader) seal determinations embedding an
  accepted B57 capture packet, hash-bound and accepted
  exactly once; identical outcomes seal by agreement
  and an adjudication despite agreement is refused;
  differing outcomes route to one blind adjudicator
  (not a checker, locker or grader; blind to checker
  identities, conclusions and grade/comparator, seeing
  both captures hash-ordered) deciding strictly after
  both seals, free to differ from both checkers, with
  abstain final and unresolved and a second
  adjudication refused as adjudicator-shopping;
  hand-verified partition due 5 = 2 agreed-binary +
  1 adjudicated-binary + 2 void/tie (1 agreed void +
  1 adjudicated tie) + 0 unresolved + 0 missing,
  gate N=3 synthetic, agreement 3/5, disagreement
  2/5, 39/39 scenarios. Its best verdict is
  SYNTHETIC-ONLY — verified, resolved-real, gate-pass,
  rating-change and adjudication-proven are pinned
  false, so it can never yield VERIFIED, a real
  resolution, a Gate B pass or a rating change;
  agreement is not truth, identity and blindness
  declarations are self-asserted, and whether
  dual-checking is required for real resolutions
  remains an owner decision. Nothing was resolved;
  cohort 51/60, labellers unsecured, nobody was
  contacted, resolved N=0 (checklist item 40).
  Integrated suite **1473/1473** (1450/1450 at
  `b5af5f3` + 11 A124 + 12 B59), release-audit PASS
  0 findings (below).
- **A121/A122/B58 on top of A119/A120/B57 (re-verified A143):** A121 was
  the deploy-prep refresh at `4e6a5ab` (doc + test pin only,
  successor placeholder). A122 added form/input semantics
  checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 21 pages, 2 forms,
  65 inputs (8 effective types, 11 numeric, 5 file),
  12 selects (50 options, 0 optgroups, 8 selected),
  17 textareas, 97 buttons, 91 labels, 0 fieldsets,
  0 datalists, 0 outputs; 94 controls (20 form-owned),
  3 required, 2 disabled (both buttons), 1 readonly,
  0 checked, 18 autocomplete attributes (all `off`),
  0 pattern attributes; 30 rules covering known input
  types and explicit button type, label/form/list/output
  association resolution, duplicate names and checked
  radios, select/option structure, numeric and length
  constraint coherence, pattern compilation,
  autocomplete/inputmode vocabularies and
  required-but-barred controls, with exact totals pinned
  in tests; findings carry page+rule+counts only,
  attribute values, ids and names are never echoed.
  Every button already carries an explicit type,
  compiled legacy pages included, so the known-legacy
  pin set is empty — a future form/input defect,
  including on a compiled page, is a new-class finding,
  never hand-edited around (checklist item 37).
  `autocomplete="off"` on five buttons and one `pre` on
  the intelligence page, where browsers ignore it, was
  noted not changed: general attribute applicability is
  out of A122 scope and no site bytes were changed to
  chase it. Static only: no DOM is built, JS-created
  controls and runtime value/validity state are
  invisible, and submission, autofill and
  physical-device behaviour (A8) are unverified. B58 is
  the resolution checker independence attestation
  validator plus a synthetic dry run (tool/doc/tests
  only, does not ship, synthetic fixtures generated
  in-code, real ledgers not read): it binds an
  outcome-blind attestation (strict field allowlists,
  smuggled outcome/passage/URL fields refused) to the
  locked record id/hash, the checker identity across
  packet and capture, a named role roster (locker,
  grader, claim author, owner, labellers — checker
  differs from every roster identity, missing role
  refused), six declarations (no financial interest, no
  outcome knowledge, blind to grade/comparator, no
  locker discussion, locked rule only, conflict
  disclosure exactly "none"), attestation timing
  at/after the lock and strictly before the locked
  deadline and before retrieval, validity covering
  resolution within 180 days, and a canonical-JSON
  SHA-256 attestation hash, paired with an accepted
  B57 capture packet it cannot rescue if refused;
  accepted exactly once, duplicate/selective/orphan/
  packet-without-attestation refused or counted,
  hand-verified partition due 5 = 3 binary + 2 void/tie
  (1 void + 1 tie) + 0 missing, gate N=3 synthetic,
  prohibited identities 6 per attestation, 31/31
  scenarios. Its best verdict is SYNTHETIC-ONLY —
  verified, independenceProven, gate-pass and
  rating-change are pinned false, so it can never
  yield VERIFIED, proven independence, a Gate B pass
  or a rating change; identity strings are
  self-asserted, declarations and timestamps cannot
  be proven by shape, and whether this standard is
  required for real checks remains an owner decision.
  Nothing was resolved; cohort 51/60, labellers
  unsecured, nobody was contacted, resolved N=0
  (checklist item 38). Integrated suite
  **1450/1450** (1427/1427 at `4e6a5ab` + 12 A122 +
  11 B58), release-audit PASS 0 findings (below).
- **A119/A120/B57 on top of A117/A118/B56 (re-verified A143):** A119 was
  the deploy-prep refresh at `3612fb8` (doc + test pin only,
  successor placeholder). A120 added network-surface
  checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 63 JS files
  (53 hand-written, 10 compiled), 14 inline scripts
  (none with a network surface), 6 modules with an
  API surface, 13 with URL literals, 16 pinned
  modules; API sites 15 (fetch call/member/ref 4/2/1,
  sw-register 3, service-worker-ref 5; XHR, XHR-open,
  WebSocket, EventSource, sendBeacon, importScripts,
  Worker, Request, RTCPeerConnection and WebTransport
  all 0); call-site targets same-origin 5, dynamic 2,
  allowlisted 0, other 0, scheme 0; URL literals 95
  (allowlisted 13, other 65, pattern 8, scheme 9,
  same-origin 0), 21 distinct origins (6 allowlisted,
  15 other), the six native-browsing allowedOrigins
  drift-checked against the pinned allowlist set,
  API-name string literals 6, credential URLs 0;
  11 rules covering new API kinds/modules, SW
  registration outside the pinned registrars,
  non-allowlisted call-site targets, new or growing
  URL origins, allowlist drift and compiled-bundle
  network access, with per-module ceilings in the
  gate and exact totals pinned in tests; findings
  carry path+rule+counts only, URLs and origins are
  never echoed and nothing is fetched. No defect
  found, compiled bundles included, so the
  known-legacy pin set is empty — a future network
  defect, including in a compiled bundle, is a
  new-class finding, never hand-edited around
  (checklist item 35). Static only: no browser runs
  and nothing is fetched, same-file constant
  propagation and identifier/member-name detection
  limits stand, and runtime network behaviour
  (redirects, CORS, CSP enforcement, dynamic-target
  resolution) and physical-device behaviour (A8)
  are unverified; presence of a pinned URL literal
  is not approval to fetch it. B57 is the resolution
  source-capture provenance validator plus a
  synthetic dry run (tool/doc/tests only, does not
  ship, synthetic fixtures generated in-code, real
  ledgers not read): it binds canonical URL, locator,
  passage hash, retrieval timing and checker/locker
  separation to the locked record hash, reusing B27
  completeness and the B56 runbook sequence;
  credential-bearing or sensitive-parameter URLs,
  source substitution, early/backdated/future-dated
  capture, passage-hash mismatch, missing locator,
  checker-equals-locker where separation is required,
  uncited/miscited outcomes, duplicate, selective
  exclusion, orphan and unknown-field packets are
  refused, an accepted packet counts exactly once,
  and cited void/tie are accounted and never gate N;
  hand-verified partition due 5 = 3 binary + 2
  void/tie (1 void + 1 tie) + 0 missing, gate N=3
  synthetic, 29/29 scenarios. Its best verdict is
  SYNTHETIC-ONLY — verified, resolved-real, gate-pass
  and rating-change are pinned false, so it can never
  yield VERIFIED, a real resolution, a Gate B pass or
  a rating change; completeness is not truth, identity
  strings are self-asserted, and a passage hash proves
  integrity since hashing, not presence at the locator.
  Nothing was resolved; cohort 51/60, labellers
  unsecured, nobody was contacted, resolved N=0
  (checklist item 36). Integrated suite
  **1427/1427** (1406/1406 at `3612fb8` + 10 A120 +
  11 B57), release-audit PASS 0 findings (below).
- **A117/A118/B56 on top of A115/A116/B55 (re-verified A143):** A117 was
  the deploy-prep refresh at `f4ff545` (doc + test pin only,
  successor placeholder). A118 added browser-storage key
  inventory checks to the release gate (tool/doc/tests
  only, no `site/` bytes, no cache-version bump): 63 JS
  files (53 hand-written, 10 compiled), 14 inline
  scripts (none with storage), 27 modules with a
  storage surface (26 hand-written, 1 compiled);
  local sites 94 (get 44, set 17, remove 4, ref 29),
  session sites 6 (get 2, set 2, ref 2), injected
  sites 65 (get 36, set 24, remove 5), Cache Storage
  sites 10 (open 4, delete 1, keys 1, match 2, put 1,
  add 1), IndexedDB 0, cookie/OPFS/`navigator.storage`
  0, enumeration 0, obfuscated global-by-string 0;
  distinct keys local 32 (21 base + 11 derived),
  session 1, cache 2 plus the deletion prefix,
  compiled 1 plus its dynamic router-reload pattern;
  227 key references (13 derivation-pattern), 76
  dynamic-key access sites, 23 direct-write sites, 29
  injected-write sites, 27 governed-helper calls, 12
  quarantine regexes; 13 rules covering new keys,
  new storage modules, direct writes bypassing the
  governed atomic-store/CAS helpers, session/
  IndexedDB/Cache surfaces, computed-key derivations
  and compiled-bundle storage access, with per-module
  ceilings in the gate and exact totals pinned in
  tests; findings carry path+rule+counts only, key
  names and stored values never echoed and no storage
  is ever read. Two known-legacy pins are held exact
  (known-legacy pinned occurrences 2: the unversioned
  session tab key shape and the compiled literal key,
  count/pin only, never hand-edited) — growth,
  shrinkage or a fix without a pin update is a
  stale-pin finding (checklist item 33). Static only:
  no browser runs and no storage is read, key
  resolution is same-file constant propagation,
  injected storage is classified by receiver shape
  not provenance, and runtime storage behaviour
  (quota, eviction, persistence, cross-tab races)
  and physical-device behaviour (A8) are unverified;
  whether backup/restore should cover the keys absent
  from the runtime governed-store inventory is an
  owner/integrator decision A118 pins but does not
  make. B56 is the resolution executed-check
  operations runbook plus a synthetic dry-run
  validator (tool/doc/tests only, does not ship,
  synthetic fixtures generated in-code, real ledgers
  not read): January 2027 deadline-due 11 = 7
  documented + 3 flagged + 0 refused-undecided seeds
  + 1 source-ineligible, gate-countable today 7, due
  at measurement 0, first executed check 2027-01-05
  is the source-ineligible record (never gate or
  comparator countable), first gate-countable
  deadline 2027-01-06, B37 decision strictly before
  2027-01-18T15:00:00Z; preview refuses resolution,
  an on-date complete check is accepted exactly once,
  early/duplicate/incomplete/future-dated/uncited
  void-tie/selective-exclusion/orphan checks are
  refused, a missed check surfaces OVERDUE with the
  gate claim blocked and is never auto-resolved or
  represented as completed, flagged checks are
  accounted but earn no gate/comparator credit
  pending B37, cited void/tie are accounted and
  never gate N, and the B45 handoff is hand-verified
  (partition 11 = 5 gate binary + 3 flagged + 2
  void/tie + 1 source-ineligible; calibration
  10 locked = 8 scored + 1 void + 1 tie; engine
  Brier 0.228 vs comparator 0.2425, all-scored 0.23,
  ECE 0.32; 20/20 scenarios). Its best verdict is
  SYNTHETIC-ONLY — verified, resolved-real, gate-pass
  and rating-change are pinned false, so it can never
  yield VERIFIED, a real resolution, a Gate B pass or
  a rating change; completeness validation cannot
  prove the named source says what the checker
  claims. Nothing was resolved; cohort 51/60,
  labellers unsecured, nobody was contacted,
  resolved N=0 (checklist item 34). Integrated suite
  **1406/1406** (1383/1383 at `f4ff545` + 11 A118 +
  12 B56), release-audit PASS 0 findings (below).
- **A115/A116/B55 on top of A113/A114/B54 (re-verified A143):** A115 was
  the deploy-prep refresh at `43a91a7` (doc + test pin only,
  successor placeholder). A116 added font-loading checks to
  the release gate (tool/doc/tests only, no `site/` bytes, no
  cache-version bump): 21 pages, 11 CSS files (0 unloaded),
  0 inline style blocks, 47 stylesheet links (40 local,
  7 Google Fonts on the 7 compiled legacy pages, 21 families,
  `display=swap`, each with the correct preconnect pair,
  14 preconnects total), 0 font preloads, 71 `@font-face`
  rules (67 in `css/fonts.css`, 4 in `research/css/fonts.css`,
  7 families), every src a local woff2 with a matching
  `format()` hint and `font-display` swap, all 71 srcs
  resolving to the 23 shipped woff2 files (684,212 bytes,
  magic and declared length exact, no duplicate content,
  none unreferenced); 88 judged font stacks, all with a
  generic fallback, 0 unresolved `var()`, 18 referenced
  families (12 known-local); CSP font-src self/none/google
  9/5/7 and style-src self/none/google 13/1/7, with no
  blocked, broad or unused font/style source; 32 rules
  covering face identity/display/format/src, Google Fonts
  stylesheet grammar and preconnect pairing, CSP
  font-src/style-src exactness, font preloads, stack
  generics/families and shipped-font magic; earlier audits'
  synthetic fixtures were aligned and no assertion was
  weakened; findings carry path+rule+counts only, values
  never echoed. No defect found, compiled legacy pages and
  hashed bundles included, so the known-legacy pin set is
  empty — a future font defect, including in a compiled
  page or bundle, is a new-class finding, never hand-edited
  around (checklist item 31). Static only: no font or
  stylesheet is fetched, Google Fonts liveness and returned
  CSS are unverified, the CSS tokenizer is not
  spec-complete, `style=`/JS-injected fonts are invisible,
  glyph/table validity is not decoded, and rendering,
  swap/fallback timing and physical-device behaviour (A8)
  are unverified. B55 is a synthetic learning-experiment
  end-to-end dry run (tool/doc/tests only, does not ship,
  synthetic cases generated in-code, no real records
  opened): it drives the real learning-experiment harness
  through register (hash-sealed) to record three arms once
  to decide to B9 serialize/restore, in strict step order
  (verify-preregistration, check-frozen-baseline,
  verify-sealed-heldout, check-leakage-burned,
  apply-multiplicity, decide-retain-reject, verdict),
  refusing post-hoc bar edits even resealed (anchor hash),
  bar floors below `minCases` 20 / raw margins 3, leakage
  and burned-case reuse, selective exclusion, sham omission
  or aliasing, content-bearing fields, out-of-order stages
  and any VERIFIED/retain/pass claim, with a claimed-metric
  mismatch reported as FAIL-DISCREPANCY showing both
  numbers; hand-verified 40 sealed cases, learning 32/40
  (0.80) vs fixed 24/40 (0.60) vs sham 22/40 (0.55),
  margins +8 vs fixed and +10 vs sham, multiplicity
  adjustment floor(log2 4) + 1 = 3 for effective margins
  8/8 (fixed margin meets exactly; one extra prior attempt
  flips it to bar-not-met), 24/24 scenarios, harness
  decision `reject` / `synthetic-bar-met-not-verified`.
  Its best verdict is SYNTHETIC-ONLY — verified,
  learning-demonstrated and rating-change are pinned
  false, so it can never yield VERIFIED, demonstrated
  learning, a Gate B pass or a rating change; a fully
  consistent rewrite that also replaces the anchor is
  undetectable in one packet, which is why a real run
  must anchor externally (A7) before results exist. No
  learning was demonstrated; cohort 51/60, labellers
  unsecured, nobody was contacted, resolved N=0
  (checklist item 32). Integrated suite **1383/1383**
  (1360/1360 at `43a91a7` + 10 A116 + 13 B55),
  release-audit PASS 0 findings (below).
- **A113/A114/B54 on top of A111/A112/B53 (re-verified A143):** A113 was
  the deploy-prep refresh at `1acb18b` (doc + test pin only,
  successor placeholder). A114 added PWA/manifest +
  installability checks to the release gate (tool/doc/tests
  only, no `site/` bytes, no cache-version bump): 21 pages,
  manifest files 0, manifest links 0 on 0 pages, absence
  pinned 1 (never a silent pass), CSP manifest-src 'none'
  on 21/21 pages, icon links 36 on 20 pages (rel icon 28,
  apple-touch 8, mask 0) over 5 targets, 8 declared icon
  sizes all matching actual pixels, apple-touch 8 all one
  180x180 target, theme-color metas 12 on 12 pages with
  2 values and minority 3 pinned hand-written pages,
  icon-without-theme 8 / theme-without-icon 0, apple
  title/status/capable metas 7/7/0; 58 rules covering
  manifest link/member/URL/display/colour/icon policy
  (fail-closed stricter than spec minimum if a manifest
  is ever shipped), theme-color and icon-link coherence;
  two fixture trees were aligned and no assertion was
  weakened; findings carry path+rule+counts only, values
  never echoed. One defect class is pinned, not fixed:
  apple-meta-without-icon x7, one on each compiled legacy
  SSR page (known-legacy pinned occurrences 7) — growth,
  shrinkage or a fix without a pin update is a stale-pin
  finding, and compiled files are never hand-edited
  (checklist item 29). Static only: no browser ran, colour
  validation is shape-only, JS/header-injected tags are
  invisible, and with no manifest shipped the site is not
  installable as a PWA today — install prompts, splash
  rendering and physical installability (A8) are
  unverified. B54 is a synthetic three-role decorrelation
  measurement dry run (tool/doc/tests only, does not
  ship, numeric codes/hashes/counts only, no real records
  opened): it rehearses the discoverer/investigator/
  verifier decorrelation measurement in strict step order
  (verify-seals, actor separation, agreement/kappa, error
  phi/effective votes, human-audit Wilson, verdict),
  refusing same-actor roles, auditor-as-actor, selective
  exclusion, content-bearing fields, out-of-order seals,
  tamper and any VERIFIED/independent/pass claim, with a
  claimed-metric mismatch reported as FAIL-DISCREPANCY
  showing both numbers; hand-verified mean raw agreement
  106/135, mean kappa 77/135, error phi 0.375, effective
  votes 12/7, verifier error 2/10 with Wilson interval
  [0.0567, 0.5098], 15/15 scenarios. Same model family in
  two roles or mirror risk (agreement >=0.98 with audit
  coverage <0.20) caps the verdict at
  CONDITIONAL-SYNTHETIC-ONLY with independent:false, and
  its best verdict is SYNTHETIC-ONLY — verified,
  independence and rating-change are pinned false, so it
  can never yield VERIFIED, established independence, a
  Gate B pass or a rating change. No real decorrelation
  was measured; cohort 51/60, labellers unsecured, nobody
  was contacted, resolved N=0 (checklist item 30).
  Integrated suite **1360/1360** (1334/1334 at `1acb18b` +
  12 A114 + 14 B54), release-audit PASS 0 findings (below).
- **A111/A112/B53 on top of A109/A110/B52 (re-verified A143):** A111 was
  the deploy-prep refresh at `700d1ca` (doc + test pin only,
  successor placeholder). A112 added JS syntax + module-graph
  checks to the release gate (tool/doc/tests only, no `site/`
  bytes, no cache-version bump): 63 JS files, 2,347,843 bytes
  (53 classic-expected, 10 module-expected compiled hashed
  bundles, 0 both/unknown), every file and 14 inline classic
  scripts compiled — never executed — under the goal they
  are loaded as, all parseable; 12 static + 0 re-export +
  8 literal dynamic imports, all 20 specifiers local and
  resolved against the CSP 'self' + no-importmap policy,
  import.meta 3, exported names 14, require() calls 20,
  1 inline data block; 13 rules covering parse goals,
  import resolution, duplicate exports and non-literal
  dynamic import; extraction cross-checked identical to
  vm.SourceTextModule dependencySpecifiers for all 63
  files; no defect found and the known-legacy pin set is
  empty, so a future JS defect — including in a compiled
  bundle — is a new-class finding, never hand-edited
  around; findings carry path+rule+counts only, values
  never echoed. Parse-only static checks: runtime
  behaviour, JS-constructed specifiers beyond literal
  forms, and browser/physical execution are unverified
  (checklist item 27). B53 is a synthetic
  independent-reproduction dry run (tool/doc/tests only,
  does not ship, hashes/counts only, no real records
  opened): it rehearses the B19 G5/B7 auditor protocol on
  a synthetic sealed packet in strict step order
  (verify-seals, kappa pre-adjudication, arms vs
  fixed/sham, Brier/log-loss vs comparator, verdict),
  refusing tamper, missing seals, weakened bars,
  out-of-order steps, same-actor reproduction and
  selective exclusion, with any discrepancy reported as
  FAIL-DISCREPANCY showing both numbers; hand-verified
  kappa 0.85, arms 0.80 vs fixed 0.65/sham 0.60, Brier
  0.17 vs comparator 0.178, log-loss 0.513008 vs
  0.536325, ECE 0 by fixture construction. Its best
  verdict is SYNTHETIC-ARITHMETIC-MATCH-ONLY — verified,
  B7-pass and rating-change are pinned false, so it can
  never yield VERIFIED, a B7 pass, a Gate B pass or a
  rating change. B7 stays BLOCKED on evidence, cohort
  51/60, labellers and reproduction reviewer unsecured,
  nobody was contacted, resolved N=0 (checklist item 28).
  Integrated suite **1334/1334** (1306/1306 at `700d1ca` +
  16 A112 + 12 B53), release-audit PASS 0 findings (below).
- **A109/A110/B52 on top of A107/A108/B51 (re-verified A143):** A109 was
  the deploy-prep refresh at `71b511e` (doc + test pin only,
  successor placeholder). A110 added script/resource-loading
  checks to the release gate (tool/doc/tests only, no `site/`
  bytes, no cache-version bump): 21 pages, 98 scripts
  (83 local src, 0 external, 14 inline executable, 1 inline
  data), module 7, defer 48, async 7, nomodule 0, head
  scripts 54, body classic 35, hints 45 (15 preload,
  16 modulepreload, 14 preconnect, 0 dns-prefetch), CSP
  hashes 15, inline hashed 14, 36 rules covering external/
  scheme/duplicate scripts, inline-hash match and stale
  hashes, async/defer/module/nomodule coherence,
  render-blocking head scripts, integrity, and hint
  resolution/coherence/dangling checks; one A96 fixture was
  aligned and no assertion was weakened; findings carry
  page+rule+counts only, values never echoed. One defect
  class is pinned, not fixed: render-blocking head script
  x7, one on each compiled legacy SSR page (the A42
  head-link guard, known-legacy pinned occurrences 7) —
  growth, shrinkage or a fix without a pin update is a
  stale-pin finding, and compiled files are never
  hand-edited (checklist item 25). Static markup only:
  JS-injected scripts/hints, runtime import maps and
  header CSP are invisible, basename-mention usage checks
  can over-credit, and load timing/cache reuse/browser
  hash behaviour are unverified. B52 is the owner-decision
  deadline/blocker ledger validator (tool/doc/tests only,
  does not ship, counts/metadata only, no real content
  opened): canonical 14 items, 11 owner-only,
  0 agent-unblocked, 3 time-bound, 14 open, 0 decided,
  2 with a deadline, 12 explicitly with no deadline,
  0 expired; counts delegated whole to B51 (partition
  74 = 64 + 5 + 4 + 1, eligible 73, resolved N=0, cohort
  51/60, queue 60), next deadline B37 strictly before
  2027-01-18T15:00:00Z, seed deadlines 2027-02-28 /
  2027-03-17 x2 / 2028-02-29, cohort bound 2026-12-29,
  gate20 bound 2027-03-13, gate50 bound 2027-06-03 —
  bounds, not forecasts, no rate or probability. Verdict
  BLOCKED (Gate A BLOCKED, Gate B FAIL/BLOCKED); content
  fields, decided-without-hash, registry drift and any
  PASS claim are refused, and even an all-decided/all-clear
  synthetic earns only COUNTS-CONSISTENT-ONLY, never a
  pass. It decides, resolves, labels and scores nothing,
  a decision hash proves shape/timing only, nobody was
  contacted, resolved N=0 (checklist item 26). Integrated
  suite **1306/1306** (1277/1277 at `71b511e` + 18 A110 +
  11 B52), release-audit PASS 0 findings (below).
- **A107/A108/B51 on top of A105/A106/B50 (re-verified A143):** A107 was
  the deploy-prep refresh at `966fdf9` (doc + test pin only,
  successor placeholder). A108 added text-file encoding checks
  to the release gate (tool/doc/tests only, no `site/` bytes, no
  cache-version bump): 112 text files, 4,066,778 bytes (21 HTML,
  63 JS, 11 CSS, 11 SVG, 3 JSON, 1 TXT, 1 XML, 1 `.nojekyll`
  marker) plus 44 binary files excluded by extension (15 JPEG,
  6 PNG, 23 WOFF2), accounting for all 156 A92 files; every text
  file is valid UTF-8 with no BOM, no NUL/control bytes and no
  bare CR; line endings 95 LF-only, 0 CRLF-only, 17 with no line
  endings; `.nojekyll` empty. One defect class is pinned, not
  fixed: missing-final-newline in 18 files (7 compiled legacy
  SSR pages, 10 compiled hashed JS bundles, and
  `research/data/seed.json`, known-legacy pinned occurrences 18)
  — growth, shrinkage or a fix without a pin update is a
  stale-pin finding, so fixing any of them is a deliberate
  decision with its re-pins (checklist item 23); compiled files
  are never hand-edited, one A96 fixture was aligned and no
  assertion was weakened; findings carry path+rule+counts only,
  content never echoed. Byte-level checks only: mojibake
  double-encoding, a wrong declared charset, C1 controls and
  noncharacters pass, binary exclusion trusts the extension and
  magic tables, and rendering/physical display are unverified.
  B51 is the unified Gate B counts-only cross-check
  (tool/doc/tests only, does not ship, counts only, no real
  content opened): B49 partition 74 = 64 documented + 5 flagged
  + 4 refused-undecided seeds + 1 source-ineligible, eligible
  73, resolved N=0, gate20 buffer 8 (earliest bound 2027-03-13),
  gate50 buffer 14 (earliest bound 2027-06-03); cohort 51/60
  included, 3 excluded, 9 to target, earliest bound 2026-12-29;
  queue 60 pending, protected 57/60, expiry candidates 0,
  protection derivation 54 + 6 - 3 = 57; the three ledgers are
  separate and never summed, and any disagreement refuses the
  whole cross-check. Gate B stays FAIL/BLOCKED with 7 named
  blockers (resolved N below gate20 and gate50, flagged and
  refused-seed records earn no gate N, cohort below target,
  labellers unsecured, queue DS-08 escalated), and even a
  synthetic all-clear earns only COUNTS-CONSISTENT-ONLY, never
  a pass — counts cannot prove label correctness, resolution
  quality or labeller independence. It resolves, labels and
  scores nothing real, nobody was contacted, resolved N=0
  (checklist item 24). Integrated suite **1277/1277**
  (1254/1254 at `966fdf9` + 13 A108 + 10 B51), release-audit
  PASS 0 findings (below).
- **A105/A106/B50 on top of A103/A104/B49 (re-verified A143):** A105 was
  the deploy-prep refresh at `63b8941` (doc + test pin only,
  successor placeholder). A106 added image/media asset checks to
  the release gate (tool/doc/tests only, no `site/` bytes, no
  cache-version bump): 32 media files, 3,556,366 bytes (15 JPEG,
  11 SVG, 6 PNG; 0 GIF/WebP/ICO/AVIF/MP4/WebM), all
  magic-matched, header dimensions parsed 32/32, largest
  444,179 bytes, 8 embedded data:image payloads in SVG
  (6 JPEG + 2 PNG) all magic-matched, 3 duplicate-content
  files, referenced/unreferenced 26/6 per A92 with all 6
  unreferenced in A92's pinned set; rules cover inventory,
  zero-byte, format-mismatch, truncated, checksum-invalid,
  trailing-data, dimension-invalid and SVG inertness
  (script/event-handler/foreign-object/doctype/javascript-href/
  external-ref/embedded-data); nine fixture trees were upgraded
  with valid media bytes and no assertion was weakened;
  findings carry path+rule+counts only, values never echoed.
  One real defect class is pinned, not fixed: two JPEGs carry
  space (0x20) padding after EOI —
  `images/apexvoidx-avatar.jpg` 2,764 bytes and
  `images/stillcomp-avatar.jpg` 3,848 bytes (6,612 total,
  known-legacy pinned occurrences 6612) — growth, shrinkage or
  trimming without a pin update is a finding, so the trim is a
  deliberate owner decision (checklist item 21). Static
  header/structure only: pixel/scan data is never decoded,
  SVG checks are tag-scoped regex not an XML parser, and
  rendering/colour/animation/physical display are unverified.
  B50 is the cohort completion + sealing trigger readiness
  packet (tool/doc/tests only, does not ship, counts only):
  cohort 51/60 included, 3 excluded, queue 60, 9 more included
  to target, 48-minimum met (surplus 3, 50 days before the
  2027-02-15 deadline), earliest bound 2026-12-29
  (ceil(9/6) = 2 scan days at the ≤6/day cap),
  unconditional latest bound unbounded (conditional floors:
  \u22651/day → 2027-01-05, \u22652/day → 2027-01-01), no
  inclusion rate estimated and no probability assigned;
  stop-at-60 is unconditional, the blind extension check
  (any label class <8 or any subject share >60%, hashed
  before any arm output) authorizes nothing by itself and
  extension needs hash-bound owner authorization with
  maxIncluded in (60, 84], never self-authorized; sealing
  order and role separation delegated to B29 arithmetic;
  sealing does not clear DS-08 (queue change from cohort
  sealing 0, queue stays 60, net reduction 11 still needed).
  It intakes, labels, seals and scores nothing real,
  labellers remain unsecured (owner-blocked), nobody was
  contacted, resolved N=0 (checklist item 22). Integrated
  suite **1254/1254** (1229/1229 at `63b8941` + 11 A106 +
  14 B50), release-audit PASS 0 findings (below).
- **A103/A104/B49 on top of A101/A102/B48 (re-verified A143):** A103 was
  the deploy-prep refresh at `9780eac` (doc + test pin only,
  successor placeholder). A104 added public JSON/data checks to
  the release gate (tool/doc/tests only, no `site/` bytes, no
  cache-version bump): 3 JSON files, all known, 315,778 bytes,
  signals schemaVersion 2 with 3 records (sig-001–003, each
  published), status-log schemaVersion 1 with 14 entries, seed
  seed_version 1 with 13 milestones, 5 checklists (45 items),
  52 list items, 8 conflicts, 5 differences, generated `seed.js`
  twin exact, known-legacy pin set empty; 19 rules including
  strict parse, duplicate-key detection (the `JSON.parse` blind
  spot), unknown-file fail-closed, exact key sets and
  id/date/url/category/status/published/score/tag shapes; the
  pre-existing signals check is preserved unweakened and eight
  fixture trees were upgraded schema-valid with no assertion
  weakened; findings carry path+rule+counts only, values never
  echoed. Static shape only: shape is not truth, record content
  is not verified, and URL liveness is never fetched (checklist
  item 19). B49 is the unified Jan–Jun 2027 resolution operations
  calendar (tool/doc/tests only, does not ship): B44/B47/B48
  reused by cross-check, never re-derived, refusing the whole
  calendar on any disagreement; partition 74 = 64 documented +
  5 flagged + 4 refused-undecided seeds + 1 source-ineligible,
  eligible 73, resolved N=0; Option A monthly documented
  7/10/11/6/13/17, cumulative 7/17/28/34/47/64, gate20 buffer 8
  (earliest 20th due 2027-03-13), gate50 buffer 14 (earliest
  50th due 2027-06-03); B37 clock strictly before
  2027-01-18T15:00:00Z, seed deadlines 2027-02-28 /
  2027-03-17 x2 / 2028-02-29, busiest due days 2027-03-17 (5)
  and 2027-06-30 (7); real read-only run counts/dates/id-hashes
  only, ledger hashes unchanged, never committed. Readiness
  arithmetic is not a gate pass, nothing is resolved early,
  resolved N=0 (checklist item 20). Integrated suite
  **1229/1229** (1203/1203 at `9780eac` + 14 A104 + 12 B49),
  release-audit PASS 0 findings (below).
- **A101/A102/B48 on top of A99/A100/B47 (re-verified A143):** A101 was
  the deploy-prep refresh at `5cd650b` (doc + test pin only,
  successor placeholder). A102 added CSS checks to the release
  gate (tool/doc/tests only, no `site/` bytes, no cache-version
  bump): 11 CSS files, 0 inline style blocks, 1844 blocks,
  77 `url()` refs all local/resolving, 0 `@import`, 0 `@charset`,
  compiled known-legacy pin set empty — both compiled bundles are
  clean under its rules, so a future compiled-bundle CSS defect
  is a new-class finding, never hand-edited around; findings
  carry path+rule+counts only, values never echoed. Static
  tokenizer only: selectors, property names and declaration
  values are not validated, JS-injected CSS is invisible, and
  cascade/computed-style/browser rendering are unverified
  (checklist item 17). B48 is the April–June 2027 resolution
  executed-check readiness refresh (tool/doc/tests only, does
  not ship): Apr 6 / May 13 / Jun 17 = 36 documented
  gate-countable records (0 flagged, 0 refused-undecided seeds,
  0 source-ineligible in the window), due at measurement 0 and
  nothing resolvable before its deadline; Option A cumulative
  Jan–Jun 2027 supply is 64 with gate20 buffer 8 and earliest
  20th due 2027-03-13 and gate50 buffer 14 and earliest 50th
  due 2027-06-03, reconciling B40/B47. Supply arithmetic is not
  a gate pass, readiness is not resolution, nothing is resolved
  early, resolved N=0 (checklist item 18). Integrated suite
  **1203/1203** (1181/1181 at `5cd650b` + 13 A102 + 9 B48),
  release-audit PASS 0 findings (below).
- **A99/A100/B47 on top of A97/A98/B46 (re-verified A143):** A99 was
  the deploy-prep refresh at `e1c5bd8` (doc + test pin only,
  successor placeholder). A100 added HTML structure checks to
  the release gate (tool/doc/tests only, no `site/` bytes, no
  cache-version bump): 21 pages, 3350 elements, 2 forms,
  0 iframes, 685 interactive elements, known-legacy pin set
  empty — the 7 compiled legacy pages are structurally clean
  under its 14 rules (doctype, duplicate attributes, tag
  balance, self-closing non-void, nested interactive/form, form
  method/target, iframe title, root structure, malformed and
  unterminated markup), so a future compiled-page defect is a
  new-class finding, never hand-edited around; findings carry
  page+rule+counts only, values never echoed. Static tokenizer
  only: the JS-built DOM is invisible and browser parsing,
  layout and rendering are unverified (checklist item 15).
  B47 is the February–March 2027 resolution executed-check
  readiness refresh (tool/doc/tests only, does not ship):
  Feb+Mar deadline-due 26 = 21 documented + 2 flagged +
  3 refused-undecided seeds + 0 source-ineligible,
  gate-countable today 21, due at measurement 0 and nothing
  resolvable before its deadline; Option A cumulative supply
  on/before 2027-03-17 is 28 with gate20 buffer 8 and earliest
  20th due 2027-03-13, reconciling B40; the B37 decision must
  be recorded strictly before 2027-01-18T15:00:00Z for the
  first flagged record and seed decisions before their
  2027-02-28 / 2027-03-17 deadlines, and no decision is made
  or recorded. Supply arithmetic is not a gate pass, readiness
  is not resolution, nothing is resolved early, resolved N=0
  (checklist item 16). Integrated suite **1181/1181**
  (1162/1162 at `e1c5bd8` + 11 A100 + 8 B47), release-audit
  PASS 0 findings (below).
- **A97/A98/B46 on top of A95/A96/B45 (re-verified A143):** A97 was
  the deploy-prep refresh at `3f641cd` (doc + test pin only,
  successor placeholder). A98 added structured-data/JSON-LD +
  hreflang/robots-meta consistency checks to the release gate
  (tool/doc/tests only, no `site/` bytes, no cache-version bump):
  1 JSON-LD block on 1 page, 1 typed node (root WebSite),
  pinned-noindex 0, hreflang links 0 on 0 pages, robots metas 6,
  bot-specific 0, compiled-legacy JSON-LD/hreflang/robots-meta
  0/0/0; findings carry page+rule+counts only, values never
  echoed; no schema or hreflang was added and nothing was
  hand-edited in compiled pages. Static only: JS-injected tags
  and `X-Robots-Tag` headers are invisible and search-engine/
  rich-result treatment is unverified (checklist item 13). B46 is
  a synthetic-only January 2027 executed-check rehearsal
  (tool/doc/tests only, does not ship): preview `resolvable:false`
  before due, B44/B27 executed checks at/after due, exact
  partition accounting, flagged records resolved-but-not-
  comparator-gate-countable, source-ineligible never countable,
  void/tie never gate N, B45 calibration handoff with
  hand-verified synthetic Brier 0.09 vs comparator 0.3364 and
  unscored null metrics (never 0.0). It resolves and scores
  nothing real (resolved N=0), completeness is not truth, B19
  methodology approval is still required before any real scoring
  (checklist item 14), and it cannot move Gate B or the rating.
  Integrated suite **1162/1162** (1142/1142 at `3f641cd` + 11 A98
  + 9 B46), release-audit PASS 0 findings (below).
- **A95/A96/B45 on top of A93/A94/B44 (re-verified A143):** A95 was
  the deploy-prep refresh at `78461ad` (doc + test pin only,
  successor placeholder). A96 added meta/social consistency
  checks to the release gate (tool/doc/tests only, no `site/`
  bytes, no cache-version bump): 21 pages, 21 titles, 20
  descriptions, og pages 19 (12 complete + 7 pinned-incomplete
  og:title-only legacy), twitter pages/cards 19, duplicate
  title/description legacy groups x7 pinned exactly, scanner
  no-description pin x1; findings carry page+rule+counts/lengths
  only, values never echoed; the A6 legacy duplicates are pinned
  as-is, not hand-edited or stealth-fixed. Static only:
  JS-injected tags and headers are invisible and crawler/
  social-card treatment is unverified. B45 is a synthetic-only
  calibration scoring dry-run validator (tool/doc/tests only,
  does not ship): Brier, epsilon-clipped log-loss
  (epsilon=0.001), paired comparator metrics on the same
  records, B19 fixed buckets + ECE, exact counts partition
  (totalLocked=scored+void+tie+unresolved) with
  selective-exclusion refusal; void/tie never gate N,
  flagged/missing-comparator records are excluded+accounted and
  block any full-set claim; hand-verified synthetic fixture
  Brier 0.41 vs comparator 0.37, ECE 0.58. It scores nothing
  real (resolved N=0, unscored is never 0.0), completeness is
  not accuracy, owner methodology approval is required before
  real use (checklist item 12), and it cannot move Gate B or
  the rating. Integrated suite **1142/1142** (1119/1119 at
  `78461ad` + 10 A96 + 13 B45), release-audit PASS 0 findings
  (below).
- **A93/A94/B44 on top of A92/B43 (re-verified A143):** A93 was the
  deploy-prep refresh at `9454ad1` (doc + test pin only, checklist
  items 10–11, successor placeholder). A94 added sitemap/robots/
  canonical consistency checks to the release gate (tool/doc/tests
  only, no `site/` bytes, no cache-version bump): 21 pages (14
  hand-written / 7 compiled legacy), 19 indexable / 2 noindex, 11
  sitemap locs covered + 10 pinned-excluded (404, the six A6 `.html`
  twins, `updates.html`, research, scanner), 5 canonical links, 1
  robots Sitemap directive; an unpinned cross-page canonical
  (including an A6 twin → directory) now fails the gate, so the A6
  duplicate routes are pinned exactly as-is, not stealth-fixed —
  deleting, redirecting, or canonicalizing either form needs
  Tyson's A6 decision first (checklist item 2). Static only:
  JS-injected tags, `X-Robots-Tag`, and host redirects are invisible
  and search-engine treatment is unverified. B44 is the January
  2027 resolution executed-check readiness refresh post-B39
  (tool/doc/tests only, does not ship): January deadline-due 11 =
  7 documented + 3 flagged + 0 seeds + 1 source-ineligible,
  gate-countable today 7, first gate-countable deadline
  2027-01-06, first check 2027-01-05 is the source-ineligible
  record (never countable); the B37 decision must be recorded
  strictly before 2027-01-18T15:00:00Z for the first flagged
  record and no decision is made or recorded; the B27 validator is
  reused (early/incomplete/uncited-void/duplicate/future/selective
  refused); readiness is not resolution, nothing is resolved
  early, resolved N=0. Integrated suite **1119/1119**,
  release-audit PASS 0 findings (below).
- **A92/B43 on top of A91 (re-verified A143):** A92 added shipped-asset
  weight + orphan checks to the release gate (tool/doc/tests only, no
  `site/` bytes, no cache-version bump): 156 files, 7,368,351 bytes,
  zero-headroom budgets (total 7,368,351 B; largest file 444,179 B),
  148 referenced, 8 pinned unreferenced files totalling 894,535 B
  classified in `docs/asset-weight-audit-a92.md`, nothing deleted,
  moved, or relinked — pruning the six unreferenced media/icon files
  (584,812 B) is an owner decision (checklist item 10), and a new
  orphan or silent weight growth now fails the gate. B43 is a
  synthetic-only end-to-end cohort-sealing dry run (tool/doc/tests
  only, does not ship): intake-stop at 60, blind extension trigger
  boundaries, blind labelling, kappa 0.85 on synthetic labels,
  adjudication and arm gating all fail-closed; it reads no real
  cohort data, secures no labellers, seals nothing real, and cannot
  move Gate B or the rating (checklist item 11). Integrated suite
  was **1103/1103** at `9454ad1`, release-audit PASS 0 findings.
- **A90/B42 on top of A89 (integrator update, re-verified A91):** A90 bumped `site/sw.js` `CACHE_VERSION` `a57-v1` -> `a90-v1` because A87 changed precached `intelligence/` bytes without a bump (offline fallback could serve the pre-A87 shell; other A87 files runtime-cached), and added a precached-content SHA-256 pin so future precached-byte edits fail the suite until the version bumps. Site delta vs `e423a40` is 7 files (the 6 A87 files + `site/sw.js`, +33/-33), unchanged at `71b511e`. B42 added a fail-closed declared-cluster metadata sidecar validator (tool/doc/tests only, no real sidecar, B41 UNKNOWN stands; does not ship). Integrated suite was **1081/1081** at `200bbeb`, release-audit PASS 0 findings. A90 purge has no new browser run (relies on A54/A55 lifecycle evidence + pins); physical/live still A8.
- **Diff vs `main` at `a8dd84b`: 433 commits ahead; 397 files changed,
  +144,525/−277** (66 `site/`, 158 `tests/`, 105 `docs/`, 65 `tools/`,
  1 `scripts/`, `netlify.toml`, `SHA256SUMS`; re-measured by A143).
  A143 edits only this
  doc and `tests/a48-seo-deploy-prep.test.js`, both already in that
  file set, so the file count does not grow (insertion count shifts
  by A143's own edits — re-measure on any successor).
- Full suite **1690/1690** at `a8dd84b` (`node --test tests/*.test.js`,
  baseline verified at `a8dd84b` and re-run by A143 in its worktree
  with the A143 doc + pin edits 2026-12-28, 0 fail; 1672/1672 at
  `ceee14e` + 10 A142 + 8 B68).
  A143 extends the existing deploy-prep pin in place (same test count),
  so 1690/1690 remains the expected integrated count on the A143
  successor — re-run before deploy; any failure is a stop.
- **`site/` delta since `e423a40` has resumed (A87, plus A90's
  `site/sw.js` bump) — the A85
  zero-delta claim no longer holds.** A143 verified
  `git diff e423a40..a8dd84b -- site/`: **7 files, +33/−33** — the
  6 A87 files (+31/−31) plus `site/sw.js` (+2/−2, `CACHE_VERSION`
  `a57-v1` → `a90-v1` and its comment). The A87 six are all
  appearance-preserving by
  construction: `site/intelligence/index.html`,
  `site/domains/index.html`, `site/domains/crypto/index.html`, and
  `site/research/index.html` gained `aria-hidden="true"` on the
  decorative bare-`alt=""` brand mark (beside visible brand text
  inside an `aria-label`led link); `site/updates.html` moved its 26
  update-entry headings `h3` → `h2` (fixing an `h1` → `h3` skip);
  `site/css/styles.css` renamed `.update-item h3` to
  `.update-item h2` with the former size/family/spacing restated so
  rendered appearance is unchanged. No script, layout, or content
  change in the A87 six; root `site/index.html` is still
  byte-identical to `e423a40` (A143 diff, 0 bytes), and `site/sw.js`
  differs only by the A90 cache-version bump above. Caveat: these
  seven files have **no new browser pass** — A87 is a static audit
  and A90 relies on A54/A55 lifecycle evidence + pins (browser
  evidence section below). **`site/` delta vs `ceee14e` is zero**
  (A143 verified `git diff ceee14e..a8dd84b -- site/`: 0 files,
  0 bytes — A141/A142/B68 and the register touched no `site/` files),
  **`site/` delta vs `9237c01` is zero**
  (A143 verified `git diff 9237c01..a8dd84b -- site/`: 0 files,
  0 bytes — A139/A140/B67 and the register touched no `site/` files),
  **`site/` delta vs `39251db` is zero**
  (A143 verified `git diff 39251db..a8dd84b -- site/`: 0 files,
  0 bytes — A137/A138/B66 and the register touched no `site/` files),
  **`site/` delta vs `a6a8155` is zero**
  (A143 verified `git diff a6a8155..a8dd84b -- site/`: 0 files,
  0 bytes — A135/A136/B65 and the register touched no `site/` files),
  **`site/` delta vs `363841e` is zero**
  (A143 verified `git diff 363841e..a8dd84b -- site/`: 0 files,
  0 bytes — A133/A134/B64 and the register touched no `site/` files),
  **`site/` delta vs `31cb216` is zero**
  (A143 verified `git diff 31cb216..a8dd84b -- site/`: 0 files,
  0 bytes — A131/A132/B63 and the register touched no `site/` files),
  **`site/` delta vs `f4a810a` is zero**
  (A143 verified `git diff f4a810a..a8dd84b -- site/`: 0 files,
  0 bytes — A129/A130/B62 and the register touched no `site/` files),
  **`site/` delta vs `206f766` is zero**
  (A143 verified `git diff 206f766..a8dd84b -- site/`: 0 files,
  0 bytes — A127/A128/B61 and the register touched no `site/` files),
  **`site/` delta vs `aecc76c` is zero**
  (A143 verified `git diff aecc76c..a8dd84b -- site/`: 0 files,
  0 bytes — A125/A126/B60 and the register touched no `site/` files),
  **`site/` delta vs `b5af5f3` is zero**
  (A143 verified `git diff b5af5f3..a8dd84b -- site/`: 0 files,
  0 bytes — A123/A124/B59 and the register touched no `site/` files),
  **`site/` delta vs `4e6a5ab` is zero**
  (A143 verified `git diff 4e6a5ab..a8dd84b -- site/`: 0 files,
  0 bytes — A121/A122/B58 and the register touched no `site/` files),
  **`site/` delta vs `3612fb8` is zero**
  (A143 verified `git diff 3612fb8..a8dd84b -- site/`: 0 files,
  0 bytes — A119/A120/B57 and the register touched no `site/` files),
  **`site/` delta vs `f4ff545` is zero**
  (A143 verified `git diff f4ff545..a8dd84b -- site/`: 0 files,
  0 bytes — A117/A118/B56 and the register touched no `site/` files),
  **`site/` delta vs `43a91a7` is zero**
  (A143 verified `git diff 43a91a7..a8dd84b -- site/`: 0 files,
  0 bytes — A115/A116/B55 and the register touched no `site/` files),
  **`site/` delta vs `1acb18b` is zero**
  (A143 verified `git diff 1acb18b..a8dd84b -- site/`: 0 files,
  0 bytes — A113/A114/B54 and the register touched no `site/` files),
  **`site/` delta vs `700d1ca` is zero**
  (A143 verified `git diff 700d1ca..a8dd84b -- site/`: 0 files,
  0 bytes — A111/A112/B53 and the register touched no `site/` files),
  **`site/` delta vs `71b511e` is zero**
  (A143 verified `git diff 71b511e..a8dd84b -- site/`: 0 files,
  0 bytes),
  **`site/` delta vs `966fdf9` is zero**
  (A143 verified `git diff 966fdf9..a8dd84b -- site/`: 0 files,
  0 bytes),
  **`site/` delta vs `63b8941` is zero**
  (A143 verified `git diff 63b8941..a8dd84b -- site/`: 0 files,
  0 bytes),
  **`site/` delta vs `9780eac` is zero**
  (A143 verified `git diff 9780eac..a8dd84b -- site/`: 0 files,
  0 bytes),
  **`site/` delta vs `5cd650b` is zero**
  (A143 verified `git diff 5cd650b..a8dd84b -- site/`: 0 files,
  0 bytes),
  **`site/` delta vs `e1c5bd8` is zero**
  (A143 verified `git diff e1c5bd8..a8dd84b -- site/`: 0 files,
  0 bytes),
  **`site/` delta vs `3f641cd` is zero**
  (A143 verified `git diff 3f641cd..a8dd84b -- site/`: 0 files,
  0 bytes),
  **`site/` delta vs `78461ad` is zero**
  (A143 verified `git diff 78461ad..a8dd84b -- site/`: 0 files,
  0 bytes),
  **`site/` delta vs `9454ad1` is zero**
  (A143 verified `git diff 9454ad1..a8dd84b -- site/`: 0 files,
  0 bytes),
  and **`site/` delta vs `200bbeb` is zero** (A143 verified
  `git diff 200bbeb..a8dd84b -- site/`: 0 files, 0 bytes), so the
  shipped bytes are exactly the `200bbeb` bytes and no
  cache-version bump is needed for A92/B43/A93/A94/B44/A95/A96/B45/A97/A98/B46/A99/A100/B47/A101/A102/B48/A103/A104/B49/A105/A106/B50/A107/A108/B51/A109/A110/B52/A111/A112/B53/A113/A114/B54/A115/A116/B55/A117/A118/B56/A119/A120/B57/A121/A122/B58/A123/A124/B59/A125/A126/B60/A127/A128/B61/A129/A130/B62/A131/A132/B63/A133/A134/B64/A135/A136/B65/A137/A138/B66/A139/A140/B67/A141/A142/B68/A143). A87 also adds
  `tools/static-a11y-audit.js` wired into the release gate
  (fail-closed: lang/title/viewport, img alt + explicit decorative
  marker, duplicate ids, heading skips, form-control labels, button
  names; 21 pages, 30 images, 97 buttons, 94 form controls, 213
  headings; the 7 compiled legacy SSR pages' bare-`alt=""` marks
  are pinned known-legacy counts, never hand-edited — removing
  them belongs to the A6 route decision). A86 is the external-link
  audit in the release gate (tool/test/doc only: `_blank` rel
  tokens, dangerous `javascript:`/`data:`/`vbscript:` schemes,
  protocol-relative classification; real tree 124 `_blank` anchors
  all `rel="noopener noreferrer"`, 145 external refs, 0
  protocol-relative, no source fix needed, nothing ships). A92 is
  the shipped-asset weight/orphan audit in the release gate and B43
  the synthetic cohort-sealing dry run (branch-state bullet above;
  neither ships, neither changes `site/` bytes). B40 is
  the post-B39 gate-supply/calendar refresh (tool/doc/test only,
  fail-closed arithmetic, no owner decision recorded; partition
  74 = 64 documented scorable + 5 flagged + 4 refused-undecided
  seeds + 1 source-ineligible, supply/buffers as below). A88 is
  the DS-08 owner packet (counts-only, read-only, **no write
  mode**; real-queue run 2026-12-28: queue 60 pending, protected
  57/60, expiry candidates 0, cohort 51/60 included; four owner
  options — checklist item 8; nothing ships, queue data never
  committed). B41 is the prediction cluster/concentration audit
  (tool/doc/test only; partition 74 = 64 + 5 + 4 + 1 reconciles
  with B40, resolved N=0; subject HHI 0.139160, due-month HHI
  0.186523 over the 64 documented/Option-A records; declared
  clusters and declared correlation links **UNKNOWN** — 0/64
  records carry either field, so independence is not auditable
  from ledger metadata and no cap compliance is asserted; B19
  caps remain proposed-not-approved).
  A84 is workspace-only scanner generic/all-feeds alert preservation,
  not in this repo (as A82/A79/A77/A75 were). B39 locked 7 additional
  comparator-anchored Jan–Mar 2027 predictions (due
  2027-02-01..2027-03-17, 7 domains, zero macro, comparators
  0.22–0.77 never 0.50, every probability below its comparator;
  combined 69-record chain verifies, 0 duplicates, resolved N=0;
  ledger workspace-only, excerpt provenance disclosed as weaker than
  full-page capture). Under B37 Option A accounting (seeds and the
  5 undocumented comparator-0.50 flagged records excluded — the only
  scenario that exists today, fail-closed, no owner decision made
  or recorded; B39 assumed Option A only to size the buffer and
  records no owner decision), B39 restores the buffer B38 priced at
  gate20 buffer 1: Jan–Jun 2027 effective supply 64, 28 due
  on/before 2027-03-17, **gate20 buffer 8** (earliest 20th due
  2027-03-13), gate50 buffer 14 (earliest 50th due 2027-06-03),
  monthly due 7/10/11/6/13/17, resolved N=0. The first
  flagged deadline is **2027-01-18**: recording any B37 option in a
  sidecar must precede each record's deadline, after which only
  exclusion accounting remains for that record. B38 is tool/doc/test
  only, does not ship, builds no sidecar, and B36 remains `ok:false`.
  B37 is the
  fail-closed sidecar validator for B36's 5
  `comparator-default-050-undocumented` records: hash-bound records
  unedited, no real sidecar built, B36 remains `ok:false`, and the
  owner decision (options A exclude — recommended / B
  contemporaneous-evidence only gate-countable / C disclosed strawman
  / D prospective superseding lock / E nothing) is checklist item 9
  below. Until that decision is recorded the 5 records are not
  countable toward any comparator gate (fail-closed default), and a
  valid sidecar would not make B36 pass. B36's audit of the real 62-record
  chain verifies resolved N=0 but returns `ok:false` — 5 errors
  `comparator-default-050-undocumented` on the earliest records plus
  11 warnings, 125 evidence items with 0 provenance errors, fetch
  provenance/domain unknown 62/62 (no lock-time field); records are
  hash-bound and were not edited, remediation is an owner/integrator
  decision, and B36 awards no rating. It does not ship (tool/doc/test
  only) and does not change the frozen grader or Gate B.
  **None of
  A64/B30/A65/A66/A68/A69/B31/B32/A70/A71/A72/A73/A74/B33/B34/A75/A76/B35/A77/A78/B36/A79/A80/B37/A81/A82/B38/A83/A84/B39/A85/A86/B40/A88/B41/A89/B42/A91/A92/B43/A93/A94/B44/A95/A96/B45/A97/A98/B46/A99/A100/B47/A101/A102/B48/A103/A104/B49/A105/A106/B50/A107/A108/B51/A109/A110/B52/A111/A112/B53/A113/A114/B54/A115/A116/B55/A117/A118/B56/A119/A120/B57/A121/A122/B58/A123/A124/B59/A125/A126/B60/A127/A128/B61/A129/A130/B62/A131/A132/B63/A133/A134/B64/A135/A136/B65/A137/A138/B66/A139/A140/B67/A141/A142/B68/A143 ships, and of A87 only its six `site/` source fixes ship and of A90 only its `site/sw.js` cache-version bump ships** (their tool/test/doc do not): only `site/` is
  mirrored to gh-pages, and the queue/labeller/ledger/calendar/
  provenance tools and records are operator tooling / workspace-only.
  A64/A66 are counts-only (queue 60 pending, protected 57/60, expiry candidates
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
- Evidence state: **73 eligible hash-bound locked predictions,
  resolved N=0** — B31 corrected the composition (54 chained records
  + S1/S3/S4 + Mission003; UK-warmest-2026 `brierEligible:false`),
  B32 added 8 comparator-anchored Jan–Mar 2027 locks (62-record
  chain, 0 duplicates), B34 completed the accounting:
  67 records = 62 scorable + 1 source-ineligible UK-warmest-2026 +
  4 refused-undecided (S1/S3/S4/Mission003), eligible 66,
  scorable 62), B35 fixed the calendar basis
  (deadline-month, never check-month; B31/B32 prose mixed bases for
  S1 and is annotated, not rewritten), B38 refined the partition
  (67 = 57 scorable-not-flagged + 5 flagged-undocumented-0.50 +
  1 source-ineligible + 4 refused-undecided seeds), and B39 added
  7 scorable-not-flagged locks (74 records = 64 scorable-not-flagged
  + 5 flagged-undocumented-0.50 + 1 source-ineligible +
  4 refused-undecided seeds; eligible 73, scorable 69). Countable
  today (seeds excluded/refused and flagged excluded under B37
  Option A accounting — the only scenario that exists unrecorded,
  fail-closed; no owner decision made or recorded):
  Jan–Jun 2027 supply 64, due on/before 2027-03-17 is 28,
  gate20 buffer is 8 voids (earliest 20th 2027-03-13),
  gate50 buffer is 14 voids (earliest 50th 2027-06-03).
  Hypothetical only, if Tyson prospectively decides the seeds
  countable before their deadlines while flagged stay excluded:
  supply 67, gate20 buffer is 11 voids (31 due by 2027-03-17),
  gate50 buffer is 17 voids. Counting the flagged records as a
  disclosed strawman (B37 C) or as contemporaneously documented
  (B37 B) would change the arithmetic on paper (supply 69,
  buffers 12/19; with seeds countable 72, buffers 15/22) — strawman
  arithmetic is never gate credit, and B is gate-countable only with
  genuinely contemporaneous evidence plus a validating sidecar
  recorded before each deadline (first flagged deadline
  2027-01-18). Monthly due Jan–Jun 2027
  (deadline-month): 7/10/11/6/13/17 countable today, 7/11/13/6/13/17
  seeds-countable hypothetical. Locked is not resolved and not
  independent (macro 11/73, sports 16/73; correlation links declared
  in B32/B39);
  voids/ties never inflate supply or N.
  S1/S3/S4 have no comparator/tie/void rules in their schema —
  B33's decision pack frames the owner scoring decision needed
  before they resolve (recommend EXCLUDE from Brier N/gates;
  prospective comparator only if anchored + disclosed; fixed 0.50
  strawman not recommended; no decision recorded = exclusion by
  fail-closed refusal; Mission003 same defect flagged separately),
  no backdated transcription. Mission003's owner decision is open
  before 2028-02-29 (recommend EXCLUDE, not decided, no
  backdating); it adds nothing to either 2027 buffer under any
  option. A70's dated correction pointers in five current-facing
  docs quote superseded B31 buffers, now superseded by B32/B35/B38/B39
  arithmetic above; A143 scope is this doc + test pin only, so those
  pointers were not re-edited here — integrator/owner to refresh
  them separately if wanted. Historical milestone records were
  left unchanged.
  Ledger records workspace-only, not in this repo. **Cohort 51/60,
  queue 66 — counts only**: cohort 51 included, 3 excluded,
  9 short of the 60 target (51/60 until the 09:35 logger
  runs); queue was 60 pending at A88's read-only
  real-queue run 2026-12-28 (queue file hash unchanged, real
  output not committed) and is 66 pending after the
  2026-12-28 scan, still over the DS-08 threshold. 51 exceeds the
  48-case minimum numerically (48-minimum met), but Gate B stays
  FAIL/BLOCKED: cohort incomplete, no sealed labels, no labellers
  secured or contacted (B6 blocked, owner), B19 pre-registration
  still DRAFT, owner approval required,   Queue 66
  pending is draft count, not 66 decisions, and is over the DS-08
  threshold; A66 proved expiry cannot clear it (protected 57/60
  at the A88 run, expiry candidates 0) — clearing needs owner
  review/release (net >=11 at queue 60, more at 66) or an owner
  expiry-policy change (checklist item 8). Nothing auto-publishes. B43's synthetic dry run changes none of
  these counts. B45's synthetic calibration dry run and A96's
  meta/social gate likewise change none of them. B44's January readiness likewise changes none of
  them: resolved N=0 until executed checks run at/after their
  deadlines. A98's structured-data gate and B46's synthetic
  January rehearsal likewise change none of them. A100's HTML
  structure gate and B47's February–March readiness likewise
  change none of them. A102's CSS gate and B48's April–June
  readiness likewise change none of them. A104's JSON/data gate
  and B49's unified operations calendar likewise change none of
  them. A106's media gate and B50's cohort trigger packet
  likewise change none of them. A108's text-encoding gate and
  B51's Gate B cross-check likewise change none of them.
  A110's script-loading gate and B52's owner-decision ledger
  likewise change none of them. A112's JS syntax gate and
  B53's synthetic reproduction dry run likewise change
  none of them. A114's PWA/manifest gate and B54's
  synthetic decorrelation dry run likewise change
  none of them. A116's font-loading gate and B55's
  synthetic learning dry run likewise change
  none of them. A118's storage-key gate and B56's
  resolution-check runbook likewise change
  none of them. A120's network-surface gate and
  B57's source-capture validator likewise change
  none of them. A122's form-input gate and B58's
  checker-independence validator likewise change
  none of them. A124's attribute-applicability gate
  and B59's adjudication validator likewise change
  none of them. A126's ARIA semantics gate and
  B60's appeal/correction validator likewise change
  none of them. A128's table semantics gate and
  B61's cohort arm dry run likewise change
  none of them. A130's focus semantics gate and
  B62's resolution reporting dry run likewise change
  none of them. A132's list semantics gate and
  B63's labeller distribution dry run likewise change
  none of them. A134's disclosure/dialog semantics gate and
  B64's labeller return dry run likewise change
  none of them. A136's SVG semantics gate and
  B65's Gate B verdict dry run likewise change
  none of them. A138's landmark/navigation
  semantics gate and B66's Gate A verdict dry run
  likewise change none of them. A140's link-text
  semantics gate and B67's rating-reassessment dry run
  likewise change none of them. A142's text-semantics
  gate and B68's competitive-benchmark dry run
  likewise change none of them.
- **Remote-confirm gate:** A143 ran one read-only
  `git ls-remote origin HEAD main gh-pages`
  attempt 2026-12-28 ~09:05 ET with strict host-key checking
  (`StrictHostKeyChecking=yes`, batch mode; one attempt only, no
  retry loop) — same failure as
  A43/A48/A58/A60/A63/A65/A68/A70/A71/A74/A76/A78/A80/A81/A83/A85/A89/A91/A93/A95/A97/A99/A101/A103/A105/A107/A109/A111/A113/A115/A117/A119/A121/A123/A125/A127/A129/A131/A133/A135/A137/A139/A141:
  `kex_exchange_identification:
  read: Connection reset by peer` via proxy 198.19.0.1:3128 (exit 128).
  Strict SSH host-key checking was not bypassed, and nothing was
  pushed. **Remote production
  state is UNVERIFIED from here; the branch head may be local-only.
  UNVERIFIED is not a pass: this gate stays closed until a strict-
  checking `ls-remote`/push actually confirms the remote refs, and
  remote-confirm stays a hard pre-merge gate (procedure step 3).**
  Local `main` = `c72a20708adc…`, local `gh-pages`
  = `531dd56979b0…`, and local `origin/main` / `origin/gh-pages`
  tracking refs match them exactly (verified A143). Local `origin/improve/competitive-engine-2026-12-26` is `b72d7ff`, so the branch head past that may be local-only. Deploy step 3 must
  confirm the remote before any merge; if the remote has moved, stop
  and reconcile — never merge over unknown production.

## Release audit (A143 actually run at a8dd84b)
`node tools/release-audit.js` 2026-12-28 ~09:05 ET: **PASS, 0 findings,
exit 0** — 9 SHA256SUMS entries, 55 precache entries, 21 HTML pages
(CSP), 53 source JS, 11 sitemap URLs, 446 internal refs, 124
`_blank` anchors, 145 external refs, 0 protocol-relative refs
(A86); a11y inventory 30 images, 97 buttons, 94 form controls, 213
headings, 7 known-legacy pinned occurrences (A87); assets (A92)
156 files, 7,368,351 bytes total (budget 7,368,351, zero headroom),
largest `site/images/annexation-error-002.jpg` 444,179 bytes
(budget 444,179), referenced 148, unreferenced 8 files /
894,535 bytes (the pinned set, checklist item 10), precached
55 files / 1,889,891 bytes; sitemap/robots/canonical (A94)
14 hand-written pages, 7 compiled legacy, indexable 19, noindex 2,
sitemap-covered 11, pinned-excluded 10, canonical links 5, robots
Sitemap directives 1; meta/social (A96) 21 titles, 20
descriptions, og pages 19 (12 complete, 7 pinned-incomplete),
twitter pages 19, cards 19, pinned duplicate title pages 7,
duplicate description pages 7, pinned no-description pages 1;
structured-data (A98) 1 JSON-LD block on 1 page, 1 typed node,
pinned-noindex 0, hreflang links 0 on 0 pages, robots metas 6,
bot-specific 0; html-structure (A100) 3350 elements, 2 forms,
0 iframes, 685 interactive elements, known-legacy pinned
occurrences 0; css (A102) 11 files, 0 inline style blocks,
1844 blocks, `url()` refs 77 (local 77, fragment 0), `@import`s 0,
`@charset`s 0, known-legacy pinned occurrences 0; json-data
(A104) 3 files (3 known, 0 unknown), 315,778 bytes, signals 3,
status entries 14, seed milestones 13, checklists 5 (45 items),
list items 52, conflicts 8, differences 5, `seed.js` twin
checked 1, known-legacy pinned occurrences 0; media-asset
(A106) 32 files (15 jpeg, 11 svg, 6 png, 0 gif, 0 webp,
0 ico, 0 avif, 0 mp4, 0 webm), 3,556,366 bytes, dimensions
parsed 32, embedded data images 8, duplicate-content 3,
referenced 26, unreferenced 6 (6 pinned), known-legacy
pinned occurrences 6612; text-encoding
(A108) 112 files (21 html, 63 js, 11 css, 11 svg, 3 json,
1 txt, 1 xml, 0 md, 0 webmanifest, 1 marker), 4,066,778 bytes,
empty 1, binary excluded 44, line endings lf-only 95,
crlf-only 0, none 17, known-legacy pinned occurrences 18; script-loading
(A110) 21 pages, scripts 98 (83 local src, 0 external,
14 inline executable, 1 inline data), module 7, defer 48,
async 7, nomodule 0, head scripts 54 (7 render-blocking),
body classic 35, hints 45 (15 preload, 16 modulepreload,
14 preconnect, 0 dns-prefetch), CSP hashes 15, inline
hashed 14, known-legacy pinned occurrences 7; js-syntax
(A112) 63 files, 2,347,843 bytes, expected classic 53,
module 10, both 0, unknown-kind 0, parseable both goals
53, module-only 10, classic-only 0, imports static 12,
re-exports 0, dynamic 8 (literal 8, unknown 0), local
specifiers 20, resolved 20, import.meta 3, exported
names 14, require() calls 20, inline scripts 14 (classic
14, module 0), data blocks 1, known-legacy pinned
occurrences 0; pwa-manifest
(A114) 21 pages, manifest files 0, links 0 on 0 pages,
absence pinned 1, manifest icons 0, theme-color metas 12
on 12 pages, values 2, minority pages 3 (pinned 3), icon
links 36 on 20 pages, targets 5, apple-touch 8 on 8
pages, mask 0, sizes declared 8, dimensions checked 8,
apple title/status/capable 7/7/0, mobile capable 0,
msapplication 0, CSP manifest-src none/self/other
21/0/0, known-legacy pinned occurrences 7; font-loading
(A116) 21 pages, css files 11 (0 unloaded), inline style
blocks 0, stylesheet links 47 (40 local, 7 google-fonts
on 7 pages, 21 families), preconnects 14, font preloads 0,
`@font-face` rules 71, families 7, src urls 71 (71 local),
local() items 0, font files 23, 684,212 bytes, stacks
judged 88 (88 with generic, 0 unresolved var), referenced
families 18 (12 known-local), CSP font-src
self/none/google/other 9/5/7/0, style-src
self/none/google/other 13/1/7/0, known-legacy pinned
occurrences 0; storage-key
(A118) 63 js files (53 hand-written, 10 compiled),
inline scripts 14, modules with storage 27, local
sites 94 (get 44, set 17, remove 4, ref 29),
session sites 6 (get 2, set 2, ref 2), injected
sites 65 (get 36, set 24, remove 5), cache sites 10
(open 4, delete 1, keys 1), indexeddb sites 0,
adjacent sites 0, enumeration 0, obfuscated 0,
distinct keys local 32, session 1, cache 2,
compiled 1, key refs 227 (pattern 13), dynamic-key
sites 76, direct-write sites 23, injected-write
sites 29, governed-helper calls 27, quarantine
regexes 12, known-legacy pinned occurrences 2; network-surface
(A120) 63 js files (53 hand-written, 10 compiled),
inline scripts 14, modules with api 6, with url
literals 13, api sites 15 (fetch call/member/ref
4/2/1, xhr 0, websocket 0, eventsource 0,
send-beacon 0, import-scripts 0, worker 0, request
0, rtc 0, web-transport 0, sw-register 3,
service-worker-ref 5), targets same-origin 5,
allowlisted 0, other 0, scheme 0, dynamic 2, url
literals 95 (same-origin 0, allowlisted 13, other
65, pattern 8, scheme 9), distinct origins 21
(allowlisted 6, other 15), allowlist origins 6,
api-name strings 6, credential urls 0, known-legacy
pinned occurrences 0; form-input
(A122) 21 pages, forms 2, inputs 65 (8 types, 11
numeric, 5 file), selects 12 (50 options, 0 optgroups,
8 selected), textareas 17, buttons 97, labels 91,
fieldsets 0, datalists 0, outputs 0, controls 94
(20 form-owned), required 3, disabled 2, readonly 1,
checked 0, autocomplete attrs 18, pattern attrs 0,
known-legacy pinned occurrences 0; attribute-applicability
(A124) 21 pages, elements 3199, attributes 4182
(67 distinct, 2122 applicability-checked, 1721 global,
77 data-*, 262 aria-*, 0 on*, 0 custom-element),
foreign elements skipped 151, inapplicable 6
(unknown 0), known-legacy pinned occurrences 6; aria-semantics
(A126) 21 pages, elements 3199, aria attributes 262
(11 distinct), role attributes 35 (6 distinct roles),
references 70 (dangling 8), aria-hidden elements 12,
live regions 26, landmarks 135, foreign elements
skipped 151, custom elements 0, known-legacy pinned
occurrences 16; table-semantics
(A128) 21 pages, elements 3199, tables 2 (2 data,
0 layout), captions 1, sections 4, rows 13, cells 55
(18 header), colgroups 0, cols 0, headers references 0,
scope attributes 11, span attributes 0, foreign elements
skipped 151, custom elements 0, known-legacy pinned
occurrences 8; focus-semantics
(A130) 21 pages, elements 3199, tabindex attributes 7,
tabbable 556, programmatic-focusable 7, natively
interactive 582, accesskey attributes 0, autofocus
attributes 0, skip links 12, hidden attributes 12,
inert attributes 0, contenteditable attributes 0,
foreign elements skipped 151, custom elements 0,
known-legacy pinned occurrences 7; list-semantics
(A132) 21 pages, elements 3199, lists 23 (16 ul,
2 ol, 0 menu, 5 dl), items 78, terms 35,
definitions 35, dl groups 35, nested lists 0,
start/reversed/ol-type/li-value attributes 0,
role=list/listitem 0, aria-setsize/posinset/level
0, foreign elements skipped 151, custom elements
0, known-legacy pinned occurrences 1; disclosure-dialog
  (A134) 21 pages, elements 3199, details 12, summaries 12,
  dialogs 1, popovers 0, open details 1, open dialogs 0,
  named details 0 (0 name groups), popovertarget invokers
  0, popovertargetaction attributes 0, command invokers 0,
  commandfor attributes 0, aria-expanded summaries 0,
  dialog form methods 0, role=dialog/alertdialog 0,
  foreign elements skipped 151, custom elements 0,
  known-legacy pinned occurrences 1; svg-semantics
  (A136) 21 pages, html elements 3199, svg roots 49,
  nested svg 0, svg elements 151, decorative roots 49,
  named roots 0, role=img/graphics-symbol 0, titles 0,
  descs 0, uses 0, links 0, images 0, text elements 8,
  viewBoxes 49, width/height attributes 96, ids inside
  svg 0, fragment references 0, aria-hidden=true 49,
  focusable attributes 1, tabindex attributes 0, math
  elements skipped 0, known-legacy pinned
  occurrences 0; landmark-nav
  (A138) 21 pages, elements 3199, visible landmarks
  135 (banner 20, contentinfo 20, main 20,
  navigation 23, complementary 1, region 51, search
  0, form 0), named 75, unnamed 60, hidden landmarks
  5, aria-hidden landmarks 0, explicit landmark roles
  0, headers 28 (scoped 8), footers 21 (scoped 1),
  nav elements 24, aside elements 1, main elements
  20, sections 56 (named 55), forms 2 (named 0),
  breadcrumb navs 2, pagination navs 0,
  aria-current=page 16, skip links 12, pages with
  main/banner/contentinfo/navigation 20/20/20/20,
  foreign elements skipped 151, custom elements 0,
  known-legacy pinned occurrences 10; link-text
  (A140) 21 pages, elements 3199, anchors 379
  (without href 0), areas 0, links 379 (judged 379,
  hidden 0, aria-hidden 0), named 379, aria-label 21,
  aria-labelledby 0, title 0, image-only 0, images
  in links 10, svg in links 17, external 125,
  internal 220, fragment 33, hash-route 1, mailto 0,
  tel 0, other-scheme 0, dangerous-scheme
  (A86-owned) 0, target=_blank 124 (warned 16), skip
  links 12, same-href multiple-names extra
  (inventory) 50, duplicate-name groups 12, long
  names (>100 chars) 3, foreign elements skipped
  151, custom elements 0, known-legacy pinned
  occurrences 137; text-semantics
  (A142) 21 pages, elements 3199, time 0 (datetime 0),
  ins/del 0, abbr 0 (title 0), address 0, blockquote 1,
  q 1, cite attrs 0, data 0, meter 0, progress 0,
  output 0, dfn 0, em/strong 82, b/i/u/s/small 20,
  code/kbd/samp/var 13, mark/sub/sup 0, cite elements
  0, wbr 8, bdi/bdo 0, inline lang 0, html lang 21,
  hidden inline (emptiness-exempt) 2, foreign elements
  skipped 151, custom elements 0, known-legacy pinned
  occurrences 0; signals
sig-001–003 only, Barrow zero in `site/`, grader hash matches frozen
pin (below). Limits (tool header): static/regex inventory — a sink or
URL assembled purely at runtime can evade it, CSP is the runtime
backstop; fragment targets/srcset/JS-constructed URLs are
covered by A38/A41, not re-checked here (CSS `url()` local
resolution is now A102's gate, below); external-link safety is A86's static check and a11y is A87's static check (no DOM/screen-reader/contrast/keyboard coverage); external link
liveness never fetched; A94 is static markup only (JS-injected
robots/canonical tags, `X-Robots-Tag` headers, and host redirects
invisible; search-engine treatment unverified); A96 is static
markup only (JS-injected meta/social tags and headers invisible;
crawler/social-card treatment unverified, legacy duplicates
pinned not fixed); A98 is static markup only (JS-injected
JSON-LD/hreflang/robots tags and `X-Robots-Tag` headers
invisible; search-engine/rich-result treatment unverified, no
schema/hreflang added); A100 is a static tokenizer only
(JS-built DOM invisible; browser parsing/layout unverified,
compiled legacy structurally clean, known-legacy pin empty); A102 is a static tokenizer only
(selectors/values not validated, JS-injected CSS invisible;
cascade/computed-style/browser rendering unverified, compiled
bundles clean, known-legacy pin empty); A104 is static shape only
(shape is not truth, record content unverified, URL liveness
never fetched, known-legacy pin empty); A106 is static header/structure only
(pixel/scan data never decoded, SVG checks tag-scoped regex
not an XML parser, rendering/colour/animation/physical
display unverified, two JPEG trailing-padding pins totalling
6,612 bytes); A108 is byte-level checks only
(mojibake/declared-charset/C1 controls pass, binary exclusion
trusts extension/magic tables, rendering unverified,
missing-final-newline known-legacy pins totalling 18); A110 is static markup only
(JS-injected scripts/hints and header CSP invisible,
basename-mention usage can over-credit, load timing/cache
reuse/browser hash behaviour unverified, render-blocking
known-legacy pins totalling 7); A112 is parse-only static
checks (code compiled, never executed; runtime behaviour
and browser/physical execution unverified, known-legacy
pin empty); A114 is static only (no browser ran, colour
validation shape-only, JS/header-injected tags invisible,
no manifest shipped so not installable as a PWA today,
apple-meta known-legacy pins totalling 7); A116 is static only
(no font/stylesheet fetched, Google Fonts liveness and
returned CSS unverified, tokenizer not spec-complete,
`style=`/JS-injected fonts invisible, glyph validity not
decoded, rendering/swap/physical unverified, known-legacy
pin empty); A118 is static only
(no browser ran, no storage read, key names/values never
echoed, same-file constant propagation and receiver-shape
classification limits stand, runtime storage/physical
behaviour unverified, known-legacy pins totalling 2); A120 is static only
(no browser ran, nothing fetched, URLs/origins never
echoed, same-file constant propagation and
identifier/member-name detection limits stand,
runtime network/physical behaviour unverified,
known-legacy pin empty); A122 is static only
(no DOM built, JS-created controls and runtime
value/validity invisible, attribute values/ids/names
never echoed, submission/autofill/physical behaviour
unverified, known-legacy pin empty); A124 is static only
(no DOM built, JS-set attributes and shadow DOM
invisible, attribute values never echoed, table is
a local subset not the HTML index, runtime/physical
behaviour unverified, known-legacy pins totalling
6); A126 is static only
(no DOM built, JS-set aria attributes and shadow DOM
invisible, attribute values/ids/labels never echoed,
tables are a local subset not the ARIA spec,
screen-reader/runtime/physical behaviour unverified,
known-legacy pins totalling 16); A128 is static only
(no DOM built, JS-created/repaired tables and shadow DOM
invisible, attribute values/ids/captions/cell content
never echoed, stray content judged where written,
screen-reader/runtime/physical behaviour unverified,
known-legacy pins totalling 8); A130 is static only
(no DOM built, JS-created/repaired focusables and
shadow DOM invisible, class-based hiding unresolved,
attribute values/ids/class names/link text/hrefs
never echoed, keyboard/screen-reader/runtime/
physical behaviour unverified, known-legacy pins
totalling 7); A132 is static only
(no DOM built, JS-created/repaired lists and shadow
DOM invisible, attribute values/ids/item text never
echoed, stray content judged where written,
screen-reader/runtime/physical behaviour unverified,
known-legacy pins totalling 1); A134 is static only
  (no DOM built, JS-created/populated disclosure content and shadow DOM
  invisible, attribute values/ids/label text never
  echoed, stray content judged where written,
  screen-reader/runtime/physical behaviour unverified,
  known-legacy pins totalling 1); A136 is static only
  (no DOM built, JS-created/populated SVG and shadow DOM
  invisible, attribute values/ids/title text never
  echoed, stray content judged where written,
  screen-reader/runtime/physical behaviour unverified,
  known-legacy pins totalling 0); A138 is static only
  (no DOM built, JS-created/populated landmarks and shadow DOM
  invisible, attribute values/ids/class names/accessible names never
  echoed, stray content judged where written,
  screen-reader/runtime/physical behaviour unverified,
  known-legacy pins totalling 10); A140 is static only
  (no DOM built, JS-created/renamed links and shadow DOM
  invisible, link text/accessible names/hrefs/attribute
  values never echoed, simplified accessible-name
  computation, cross-page and external-liveness checks
  never fetched, screen-reader/voice-control/runtime/
  physical behaviour unverified, known-legacy pins
  totalling 137); A142 is static only
  (no DOM built, JS-created/populated inline semantics
  and shadow DOM invisible, text/datetime/cite/lang
  values, titles and attribute values never echoed,
  truth of datetimes/expansions unjudged, screen-reader/
  runtime/physical behaviour unverified, known-legacy
  pins totalling 0); A92 JS reference extraction is mark-only
(runtime-concatenated paths can be missed, a literal merely
mentioning a path can over-mark; byte counts are uncompressed);
same-model tooling is not independent
verification. Re-run on the final deploy commit (procedure step 2);
any finding is a stop, and a grader-hash mismatch means investigate —
never re-pin to make the audit pass.

## Secret / draft / Barrow scan (A143 actually run, diff vs main at a8dd84b)
Run 2026-12-28 ~09:05 ET in the A143 worktree; re-run on the final
deploy commit before merging (procedure step 2).
- Filenames in the diff: no `.env`, key, credential, archive/zip,
  draft-named, or backup-data files. The only "queue"-named files are
  thirteen queue code/doc/test files (resolution due-queue
  B24/A57/A59/A61 plus DS-08 triage/protection A64/A66 docs, tools
  and tests; A88's packet tool/doc/test carry no queue data and the
  tool refuses in-repo queue inputs) — no queue data. The only "backup"-named files are six
  backup-inventory/restore *tests* (`tests/*backup*.test.js`).
- Added-line secret-pattern scan (broader substring grep
  `ghp_|github_pat_|sk-[A-Za-z0-9]|AKIA[0-9A-Z]|BEGIN [A-Z ]*PRIVATE
  KEY|xox[baprs]-|AIza` on added diff lines): 32 hits, all
  accounted for — the 14 from A113 (four fake private-key
  fixtures and one corrupt-store fixture in secret-scan
  tests, two test constructions of fake token prefixes,
  three secret-pattern regex definitions (release-audit /
  tests), one CSS mask-image false positive, and three
  lines of this doc quoting the patterns/fixtures) plus
  15 new word-boundary false positives from A114/B54:
  fourteen inside mask- words (A114 tool 8, A114 tests 4,
  A114 doc 1, release-audit PWA wiring 1) and one inside
  a risk- word in the B54 tool. A117 recount: 29, every
  hit in those classes, no real secret shape among them,
  and A115/A116/B55 plus the register added no new hit.
  A119 recount: 29, every hit in those same classes,
  and A117/A118/B56 plus the register added no new hit.
  A121 recount: 29, every hit in those same classes,
  and A119/A120/B57 plus the register added no new hit.
  A123 recount: 29, every hit in those same classes,
  and A121/A122/B58 plus the register added no new hit.
  A125 recount: 30, every hit in those same classes
  plus one new word-boundary false positive inside a
  `task-` word in the A124 tests, and A123/B59 plus
  the register added no other new hit.
  A127 recount: 31, every hit in those same classes
  plus one new word-boundary false positive inside a
  `task-` word in the A126 tests, and A125/B60 plus
  the register added no other new hit.
  A129 recount: 31, every hit in those same classes,
  and A127/A128/B61 plus the register added no new hit.
  A131 recount: 31, every hit in those same classes,
  and A129/A130/B62 plus the register added no new hit.
  A133 recount: 31, every hit in those same classes,
  and A131/A132/B63 plus the register added no new hit.
  A135 recount: 31, every hit in those same classes,
  and A133/A134/B64 plus the register added no new hit.
  A137 recount: 32, every hit in those same classes
  plus one new word-boundary false positive inside a
  `task-` word in the B65 tool, and A135/A136 plus
  the register added no other new hit.
  A139 recount: 32, every hit in those same classes,
  and A137/A138/B66 plus the register added no new hit.
  A141 recount: 32, every hit in those same classes,
  and A139/A140/B67 plus the register added no new hit.
  A143 recount: 40, every hit in those same classes
  plus eight new word-boundary false positives inside
  `task-` words in B68 (tool 6, doc 2), and
  A141/A142 plus the register added no other new hit.
  No real keys or tokens found;
  values were never printed. (Recount on any successor: this
  doc's own quoted patterns are part of the diff.)
- Shipped-tree scan of `site/` itself (A143, same broad pattern,
  text files): 58 occurrences in 13 files, every hit accounted for —
  31 inside `task-` words, 17 inside `mask-` words, 10 inside
  `risk-` words; zero word-boundary secret shapes (private-key
  block, GitHub/Slack/AWS/Google token shapes, long API-key shape)
  and zero secret-shaped filenames. No real keys or tokens in
  `site/`; values never printed.
- Public `site/data/intelligence-signals.json`: parsed by A143 —
  `schemaVersion 2`, exactly 3 signals: **sig-001–003 only**, each
  `published:true`, and the file has a **zero-byte diff vs `main`**
  (unchanged by the branch; `site/data/` as a whole has zero diff vs
  `main`). No `sig-004`+ anywhere in `site/`, no `"status": "draft"`
  in `site/data/`. Nothing newly published; nothing auto-publishes in
  this deploy.
- Barrow: zero references in `site/` (grep exit 1, A143). Barrow
  mentions in added diff lines are only in the register, this prep
  doc, the A106/A108/A110/A112/A114/A116/A118/A120/A122/A124/A126/A128/A130/A132/A134/A136/A138/A140/A142 audit docs, the release-audit
  and media-asset tools' Barrow checks, and tests pinning
  those checks — none in `site/`. $BARROW stays unattached to ApexVoidX.
- **Frozen grader unchanged (verified A143):** `site/assets/grader.js`
  SHA-256
  `543152154773aa67029b1e901f29f9060bccc8deb4514c225a9a77b113defa30`
  — identical at `a8dd84b` and on `main`, zero-byte diff, matching the
  pinned baseline in `docs/avx-m45-baseline-and-evidence.md` and the
  release-audit pin. No scoring change anywhere in the branch; no
  compiled/minified file hand-edited.

## Front-door verification summary
- Identity (A143 static check of the exact bytes that would ship;
  `site/` byte-identical to `ceee14e`, `9237c01`, `39251db`, `a6a8155`, `363841e`, `31cb216`, `f4a810a`, `206f766`, `aecc76c`, `b5af5f3`, `4e6a5ab`, `3612fb8`, `f4ff545`, `43a91a7`, `1acb18b`, `700d1ca`, `71b511e`, `966fdf9`, `63b8941`, `9780eac`, `5cd650b`, `e1c5bd8`, `3f641cd`, `78461ad`, `9454ad1` and `200bbeb`
  (zero delta vs each);
  root page byte-identical to `e423a40`, the only `site/` changes
  since are A87's six appearance-preserving files and A90's
  `site/sw.js` cache-version bump above): root
  title "ApexVoidX — Oddity
  Intelligence Engine"; hero/meta/JSON-LD lead with "domain-independent
  intelligence engine — not a crypto project", crypto as one supported
  domain (A141 grep, case-insensitive: 9 `domain-independent`
  hits, 4 `not a crypto project`, 4 `3.8/5`, 2 `N=0` on the root
  page; hero identity precedes the first `$STILLCOMP` mention);
  worked example and honest N=0 labels per A25.
  Intelligence title "Oddity Intelligence Engine (Beta) —
  ApexVoidX", domains "Domains — ApexVoidX Oddity
  Intelligence Engine", crypto shell "Crypto domain — ApexVoidX Oddity
  Intelligence Engine" — crypto-first framing only inside the crypto
  shell.
- **Root → crypto record in one click: YES.** Hero status strip and
  Domains section link `Crypto record →` to `#merged-story` on the root
  page (A141 grep: two such links plus "The story", three
  `#merged-story` hrefs total); the root links `domains/` (relative),
  and `/domains/` links onward via `crypto/` to `/domains/crypto/`
  and the crypto shell links back via `../../#merged-story` (shell
  page, record not duplicated; A105 grep of shipping bytes).
  Old bookmarks still land on the record; no URL breaks.
- **Moved crypto page / `<base href>`: NOT APPLICABLE** — the record was
  not moved; `/domains/crypto/` is a shell that points back to it. A38
  link audit: 605 local refs, 0 unresolvable; A141 release-audit
  re-checked 446 internal refs in HTML at `ceee14e`, 0 findings;
  A41/A42: JS-constructed local URLs audited/pinned (compiled-bundle
  head literals `/favicon.svg`, `/__grok/*` pinned known-broken, not
  hand-edited per rule 6).
- **Nav back: YES.** Primary nav Intelligence / Vault / Scanner /
  System + Record/Lab dropdowns on root; intelligence and domains pages
  link back to root (browser-verified, below).
- SEO final audit (A48, unchanged since; A94 now gates
  sitemap/robots/canonical consistency in the release audit —
  branch-state bullet above; pinned by tests): root /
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
  `tests/a48-seo-deploy-prep.test.js` (A98 now also gates
  structured-data/hreflang/robots-meta consistency, A100
  HTML structure, A102 CSS, A104 JSON/data, A106 media,
  A108 text-encoding, A110 script-loading, A112
  js-syntax, A114 pwa-manifest, A116 font-loading,
  A118 storage-key, A120 network-surface,
  A122 form-input, A124 attribute-applicability,
  A126 aria-semantics, A128 table-semantics,
  A130 focus-semantics, A132 list-semantics,
  A134 disclosure-dialog semantics, A136 SVG
  semantics, A138 landmark/navigation semantics and A140
  link-text semantics in the release
  audit — branch-state bullet above). Limits: static audit only — no
  live crawler, social-card preview, or search-console check (site not
  deployed); duplicate `.html` vs `/` route pairs remain an owner
  decision (A46), pinned exactly as-is by A94, untouched here.

## Browser evidence (headless Chromium, local `site/`, no network)
`site/` is **no longer byte-identical to `e423a40`**: A87 changed
six files and A90 bumped `site/sw.js` `CACHE_VERSION` to `a90-v1`
(above). The browser evidence below covers the pre-A87
bytes; **A87's site bytes have no new browser pass — static a11y
audit only** (no DOM, screen reader, focus order, contrast, or
keyboard run), and **A90's cache-version purge has no new browser
run** (A54/A55 lifecycle evidence + precached-content pins only).
The A87 changes are appearance-preserving by
construction (`aria-hidden` on decorative marks; heading level
with CSS size/family/spacing restated), but that is a static
argument, not a browser verification — stated plainly, not
assumed. A92/B43/A93/A94/B44/A95/A96/B45/A97/A98/B46/A99/A100/B47/A101/A102/B48/A103/A104/B49/A105/A106/B50/A107/A108/B51/A109/A110/B52/A111/A112/B53/A113/A114/B54/A115/A116/B55/A117/A118/B56/A119/A120/B57/A121/A122/B58/A123/A124/B59/A125/A126/B60/A127/A128/B61/A129/A130/B62/A131/A132/B63/A133/A134/B64/A135/A136/B65/A137/A138/B66/A139/A140/B67/A141 changed no `site/` bytes (zero
delta vs `9237c01`, vs `39251db`, vs `a6a8155`, vs `363841e`, vs `31cb216`, vs `f4a810a`, vs `206f766`, vs `aecc76c`, vs `b5af5f3`, vs `4e6a5ab`, vs `3612fb8`, vs `f4ff545`, vs `43a91a7`, vs `1acb18b`, vs `700d1ca`, vs `71b511e`, vs `966fdf9`, vs `63b8941`, vs `9780eac`, vs `5cd650b`, vs `e1c5bd8`, vs `3f641cd`, vs `78461ad`, vs `9454ad1` and vs `200bbeb`) and ran no new browser pass
(tool/doc/test only).
A59 remains BLOCKED (below) — flagged limit, not a pass.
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

## Owner decision checklist (one page — each item independent)

Tyson: answer any subset; silence on an item = the "no decision"
column, never consent. Deploying decides none of items 2–58.

| # | Decision | Choices | Consequence of choosing | No decision |
|---|---|---|---|---|
| 1 | **Deploy go** | Go naming exact successor commit `<SUCCESSOR-COMMIT — integrator fills>` / hold | Go: procedure below runs (remote-confirm hard gate first; merge main + mirror `site/` to gh-pages; rating 3.8/5, gates, sig-001–003 unchanged; rollback = revert both). Hold: production stays `c72a207`/`531dd56` | No deploy. Silence is not a go; placeholder unfilled = gate closed; a go naming only `a8dd84b` or only `ceee14e` or only `9237c01` or only `39251db` or only `a6a8155` or only `363841e` or only `31cb216` or only `f4a810a` or only `206f766` or only `aecc76c` or only `b5af5f3` or only `4e6a5ab` or only `3612fb8` or only `f4ff545` or only `43a91a7` or only `1acb18b` or only `700d1ca` or only `71b511e` or only `966fdf9` or only `63b8941` or only `9780eac` or only `5cd650b` or only `e1c5bd8` or only `3f641cd` or only `78461ad` or only `9454ad1` or only `200bbeb` does not cover the successor |
| 2 | **A6 routes / React #418** (A46 pack; A94 pins the duplicates in the release gate, not fixed) | 1a static replacement, `/` form survives / 1b static, `.html` survives / accept #418 documented | 1a/1b: removes #418 + 6 duplicate pairs, needs owner-approved content merge, redirect stubs, link/sitemap rewrites, guard/CSP cleanup and A94 pin updates in the same change as separate approved steps; deletion only if explicitly approved. Accept: Gate A item closes by acceptance, console error stays | 7 legacy routes keep contained #418 (guards stay), duplicates/canonical split stay pinned by A94, Gate A stays CONDITIONAL FAIL on A6. Deploy ships them as-is |
| 3 | **A7 ledger anchoring** (B25 pack) | Pushed git manifest / OpenTimestamps / public digest post / signed tag / combination / none | Anchors manifest hash+counts externally from that moment (no retroactive proof of `lockedAt`, no truth/completeness proof); each method's trust/exposure per B25 table; the anchoring act needs its own explicit authorization | Ledger stays self-attested hash chain; Gate A stays CONDITIONAL FAIL on A7; later anchoring proves less (gap grows) |
| 4 | **A8 physical UAT** | Tyson tests phone/Chrome/Edge + screen reader (pre- or post-deploy) / waive for now | Real-device verdict on layout/SW/CSP; failures become fix-or-rollback items. Post-deploy, Tyson's screen is the verdict (step 7) | Physical behaviour stays UNVERIFIED; headless evidence only; Gate A stays CONDITIONAL FAIL on A8 |
| 5 | **A59 browser download** | Approve headless-browser download for due-queue live run / accept A61 no-browser verification + live step-6 check | Approve: real-browser assertions/screenshots for A57 panel before deploy (download + run time; still not physical UAT). Accept: deploy proceeds with stated limit | A59 stays BLOCKED (0 assertions, no screenshots); panel ships read-only/fail-closed on A61 evidence |
| 6 | **B33/B34 seeds** | B33: EXCLUDE (recommended) / PROSPECTIVE comparator+disclosure / FIXED-0.50. B34 Mission003: separate EXCLUDE (recommended) / prospective, before 2028-02-29 | EXCLUDE: seeds never count to Brier N/gates, checks still execute/report descriptively; countable buffers 8/14 under B37 Option A flagged-excluded accounting after B39. PROSPECTIVE: only valid if recorded+anchored+disclosed before each deadline; buffers 11/17 hypothetical (flagged still excluded) becomes real supply. FIXED-0.50: strawman comparator, not recommended | Fail-closed refusal = exclusion by default; guard refuses scoring; no backdated transcription ever. After a seed deadline, prospective option for it is gone |
| 7 | **Labellers: route + pay** (B17 runbook) | Route 1 owner network / Route 2 academic-community / Route 3 paid platform (spend approval); payment-free / flat honorarium / platform fee+pay | Recruitment can start with owner-approved text; pay is flat for completed independent work incl. "uncertain", never per-agreement; Route 3 needs explicit spend approval. Nobody contacted until Tyson picks | B6 stays blocked, cohort 51/60 unsealed, Gate B FAIL/BLOCKED regardless of deploy; rating cannot move on cohort |
| 8 | **Queue release net >=11** (DS-08, A64/A66/A88 packet) | A88 four options: (a) review/release oldest-first net >=11 / (b) raise DS-08 threshold (warn-only, min 61) / (c) pause scanner intake / (d) do nothing; or owner expiry-policy change | (a) Queue drops to <=49, under threshold; at least 8 of the 11 must come from the protected pool (only 3 unprotected, expiry 0), and releasing cohort-accounted records has cohort-integrity consequences needing explicit owner decision; each release is Tyson's publication decision, nothing auto-publishes. (b) De-escalates now, backlog reduced by zero, re-escalates as queue grows ~6/day. (c) Pending stays 60, DS-08 stays escalated, cohort stalls at 51/60 (60 target at risk). (d) Queue grows ~6/day and required net reduction grows with it. Policy change: expiry rules change prospectively only as written | Queue stays 60 pending over threshold (protected 57/60, expiry candidates 0 — expiry alone cannot clear it); scans keep warning; A88 packet is counts-only with no write mode and decides nothing by itself |
| 9 | **B37 comparator sidecar** (5 undocumented-0.50 records) | A exclude from comparator gate (recommended) / B contemporaneous-evidence attestation (only gate-countable option) / C accept disclosed fixed-0.50 strawman / D prospective superseding lock / E nothing | A: 5 records accounted, never gate-countable; B38 priced it at gate20 buffer 1, B39 restored it — gate20 buffer 8 (earliest 20th 2027-03-13), gate50 buffer 14 (earliest 50th 2027-06-03), Jan–Jun supply 64. B: gate-countable only with truly contemporaneous, preferably independently anchored evidence recorded before each deadline (first flagged deadline 2027-01-18T15:00:00Z, B44 clock: strictly before each deadline; January gate-countable today 7 of 11 due, first gate deadline 2027-01-06, resolved N=0); self-asserted timing is weak; arithmetic would give buffers 12/19. C: strawman-only bucket, never gate credit, same paper arithmetic. D: new prospective lock, original excluded, separate milestone. Any option: records unedited, B36 stays `ok:false`, sidecar workspace-only | Fail-closed default = the 5 are not comparator-gate countable (gate20 buffer 8 under Option A accounting after B39); B36 stays red with no recorded reason; no sidecar built; after 2027-01-18 only exclusion remains for the first flagged record |

| 10 | **A92 orphan prune** (8 pinned unreferenced files, 894,535 B) | Keep all 8 / prune the six unreferenced media/icon files (584,812 B) / prune a named subset; `research/data/seed.json` (308,825 B, provenance source for `seed.js`) and `scanner/index.html` (898 B, deliberate noindex stub) have stated reasons to stay | Prune: deletion only on Tyson's explicit approval naming the files, with `PINNED_UNREFERENCED`, zero-headroom budgets, exact test pins and `docs/asset-weight-audit-a92.md` updated in the same change and release-audit re-run PASS; shipped weight drops by the pruned bytes, no precached file is involved. Keep: zero risk, weight stays | All 8 ship as-is (894,535 B, 12.1% of shipped weight); gate fails closed on any new orphan or silent growth. Deploy does not prune anything |
| 11 | **B43 real cohort sealing** (synthetic dry run done; real sealing not started) | Authorize the real sealing sequence when the cohort reaches 60 / hold | Authorize: still needs, in order, cohort 60 under the frozen rule, evaluator-held blind extension check, Tyson's extension decision if triggered (class <8 or subject >60%, hard cap 84), two secured independent labellers (item 7) plus a distinct adjudicator, then the stage order B43 exercised. B43 proved synthetic plumbing only (kappa 0.85 synthetic) — no human skill, independence, accuracy or learning | Cohort stays 51/60 unsealed, labellers unsecured, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy seals nothing and B43 alone moves nothing |
| 12 | **B45 calibration methodology** (synthetic dry run done; real scoring not started) | Approve methodology (Brier / epsilon-clipped log-loss / comparator pairing / B19 buckets+ECE / partition+refusal rules) for real use when resolutions exist / revise / hold | Approve: B45 scorer may be used on real resolved records under the approved methodology (still resolved N=0 today, so nothing scores yet; frozen grader/scoring unchanged unless separately approved). Revise/hold: dry-run plumbing stays synthetic-only | No real calibration scoring; B45 remains a synthetic dry run (Brier 0.41 vs comparator 0.37, ECE 0.58 fixture), resolved N=0, rating 3.8/5 frozen. Deploy does not approve the methodology |
| 13 | **A98 structured data / hreflang** (release-gate pin done; no schema added) | Keep pinned state (1 root WebSite JSON-LD block, 0 hreflang, 6 robots metas) / separately approve added schema or hreflang alternates | Approve: added JSON-LD/hreflang ships only as its own approved change with page CSPs + netlify.toml + A98/A48 pins updated together and release-audit re-run PASS; search-engine/rich-result treatment stays unverified until live. Keep: zero risk, current state gated exactly as-is | Current structured-data state ships as-is; gate fails closed on unparseable/duplicate/noindex JSON-LD, malformed/non-reciprocal hreflang, or contradictory robots meta. Deploy adds no schema and no hreflang |
| 14 | **B46 January real executed checks** (synthetic rehearsal done; real checks not started) | Authorize the rehearsed path for real January checks at/after each deadline / hold | Authorize: each real check still executes only at/after its deadline/checkAt, citation- and hash-bound, flagged records stay resolved-but-not-comparator-gate-countable without a B37 decision recorded strictly before each flagged deadline (item 9), source-ineligible never countable, void/tie never gate N, and B19 methodology approval is still required before real scoring. B46 proved synthetic plumbing only (Brier 0.09 vs comparator 0.3364 fixture) — no real resolution, accuracy or calibration | Nothing resolves early; resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy executes no check and B46 alone moves nothing |
| 15 | **A100 HTML structure gate** (release-gate pin done; no page changed) | Keep pinned state (3350 elements, 2 forms, 0 iframes, 685 interactive, known-legacy pin set empty) / separately approve a browser DOM structure pass | Keep: current markup ships as-is and the gate fails closed on any new structural defect, including a first compiled-legacy defect as a new-class finding never hand-edited around. Approve: a real-browser DOM pass is its own approved step and still is not physical UAT (item 4); A100 proved static structure only — no browser parsing, layout or rendering claim | Current HTML structure state ships as-is; static tokenizer limits stand, JS-built DOM invisible. Deploy changes no page and A100 alone moves nothing |
| 16 | **B47 February–March real executed checks** (readiness done; real checks not started) | Authorize the readiness path for real February–March checks at/after each deadline / hold | Authorize: each real check still executes only at/after its deadline/checkAt, citation- and hash-bound; Feb+Mar due 26 = 21 documented + 2 flagged + 3 refused-undecided seeds, gate-countable today 21, Option A cumulative supply on/before 2027-03-17 is 28 with gate20 buffer 8; flagged records stay non-countable without a B37 decision recorded strictly before each flagged deadline (first 2027-01-18T15:00:00Z, item 9), seed decisions must precede 2027-02-28 / 2027-03-17 (item 6), void/tie never gate N, and B19 methodology approval is still required before real scoring. B47 proved readiness arithmetic only — supply is not a gate pass and nothing is resolved | Nothing resolves early; resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy executes no check and B47 alone moves nothing |
| 17 | **A102 CSS gate** (release-gate pin done; no stylesheet changed) | Keep pinned state (11 files, 0 inline style blocks, 1844 blocks, 77 `url()` refs all local/resolving, 0 `@import`/`@charset`, compiled known-legacy pin empty) / separately approve a browser computed-style/rendering pass | Keep: current CSS ships as-is and the gate fails closed on any new CSS defect, including a first compiled-bundle defect as a new-class finding never hand-edited around. Approve: a real-browser computed-style/rendering pass is its own approved step and still is not physical UAT (item 4); A102 proved static CSS structure only — no cascade, computed-style or rendering claim | Current CSS state ships as-is; static tokenizer limits stand, JS-injected CSS invisible. Deploy changes no stylesheet and A102 alone moves nothing |
| 18 | **B48 April–June real executed checks** (readiness done; real checks not started) | Authorize the readiness path for real April–June checks at/after each deadline / hold | Authorize: each real check still executes only at/after its deadline/checkAt, citation- and hash-bound; Apr 6 / May 13 / Jun 17 = 36 documented gate-countable, Option A cumulative Jan–Jun supply 64 with gate20 buffer 8 (earliest 20th 2027-03-13) and gate50 buffer 14 (earliest 50th 2027-06-03); void/tie never gate N, and B19 methodology approval is still required before real scoring. B48 proved readiness arithmetic only — supply is not a gate pass and nothing is resolved | Nothing resolves early; resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy executes no check and B48 alone moves nothing |
| 19 | **A104 JSON/data gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (3 known JSON files, 315,778 bytes, signals schemaVersion 2 / 3 records sig-001–003, status-log 14 entries, seed twin exact, known-legacy pin empty) / separately approve a live data-content review | Keep: current JSON ships as-is and the gate fails closed on any new JSON defect — strict parse, duplicate keys, unknown file, schema/key-set/shape drift — including a first known-legacy defect as a new-class finding never hand-edited around. Approve: verifying record content/truth and URL liveness is its own approved step; A104 proved static shape only — shape is not truth | Current JSON/data state ships as-is; static shape limits stand, content and liveness unverified. Deploy changes no data file and A104 alone moves nothing |
| 20 | **B49 unified operations calendar** (readiness done; real checks not started) | Authorize the calendar path for real Jan–Jun 2027 checks at/after each deadline / hold | Authorize: each real check still executes only at/after its deadline/checkAt, citation- and hash-bound; partition 74 = 64 documented + 5 flagged + 4 refused-undecided seeds + 1 source-ineligible, Option A monthly documented 7/10/11/6/13/17 cumulative 7/17/28/34/47/64, gate20 buffer 8 (earliest 20th 2027-03-13), gate50 buffer 14 (earliest 50th 2027-06-03), busiest due days 2027-03-17 (5) and 2027-06-30 (7); B37/seed decision clocks (items 6/9) and B19 methodology approval unchanged, void/tie never gate N. B49 proved readiness arithmetic only — supply is not a gate pass and nothing is resolved | Nothing resolves early; resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy executes no check and B49 alone moves nothing |
| 21 | **A106 JPEG trailing-padding trim** (release-gate pin done; no `site/` byte changed) | Keep pinned padding (`images/apexvoidx-avatar.jpg` 2,764 B + `images/stillcomp-avatar.jpg` 3,848 B = 6,612 B space padding after EOI) / separately approve trimming both files | Trim: shipped weight drops 6,612 B only as its own approved change with the known-legacy pin, A92 zero-headroom budgets, exact test pins and `docs/media-asset-audit-a106.md` updated in the same change and release-audit re-run PASS; decoders ignore the padding today, so keep is zero-risk. A106 proved static header/structure only — pixel data never decoded, rendering unverified | Current media state ships as-is (32 files, 3,556,366 bytes, dimensions parsed 32/32); gate fails closed on padding growth, shrinkage or unpinned trim. Deploy trims nothing and A106 alone moves nothing |
| 22 | **B50 cohort completion trigger** (readiness done; real intake/sealing not started) | Authorize the trigger path when intake reaches 60 / hold | Authorize: intake still stops unconditionally at exactly 60, blind extension check hashed before any arm output, extension only with hash-bound owner authorization (maxIncluded in (60, 84], never self-authorized), two independent labellers plus a distinct adjudicator still required (item 7), and sealing does not clear DS-08 queue 60 (net reduction 11 still needed, item 8). B50 proved counts-only bounds only — earliest 2026-12-29, unconditional latest unbounded, no rate or probability; cohort 51/60, resolved N=0 | Nothing intakes, labels or seals early; cohort stays 51/60 unsealed, labellers unsecured, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy executes no intake and B50 alone moves nothing |

| 23 | **A108 missing-final-newline pins** (release-gate pin done; no `site/` byte changed) | Keep pinned state (112 text files, 4,066,778 bytes, all valid UTF-8 no BOM/NUL/control/bare-CR, 95 LF-only / 0 CRLF-only / 17 no-endings, 44 binary excluded, missing-final-newline x18: 7 compiled SSR pages + 10 compiled JS bundles + `research/data/seed.json`) / separately approve fixing the hand-written/data file | Fix: appending the missing newline(s) ships only as its own approved change with the known-legacy pin, A92 zero-headroom budgets, A104 byte pins and exact test pins updated in the same change and release-audit re-run PASS; compiled files are never hand-edited, so their 17 pins stay until a rebuild or the A6 decision. A108 proved byte-level encoding only — mojibake/declared-charset/C1 controls pass, rendering unverified | Current text-encoding state ships as-is; gate fails closed on invalid UTF-8, BOM, NUL/control bytes, bare CR, mixed line endings, binary magic under a text extension, or pin growth/shrinkage. Deploy fixes no file and A108 alone moves nothing |
| 24 | **B51 Gate B cross-check** (counts-only consistency done; Gate B still FAIL/BLOCKED) | Accept the 7 named blockers as the current Gate B state / separately act on a blocker (items 6/7/8/9/11/22) | Accept: B51 proved only that the B49/B50/A88 accountings agree (partition 74 = 64 + 5 + 4 + 1, eligible 73, resolved N=0, gate20 buffer 8, gate50 buffer 14, cohort 51/60, queue 60 protected 57/60 expiry 0; separate ledgers never summed; even an all-clear synthetic earns only COUNTS-CONSISTENT-ONLY, never a pass). Acting on a blocker is its own owner decision under its item; B51 itself resolves, labels and scores nothing | Gate B stays FAIL/BLOCKED with the 7 named blockers, cohort 51/60 unsealed, labellers unsecured, resolved N=0, rating 3.8/5 frozen. Deploy executes no check and B51 alone moves nothing |
| 25 | **A110 script-loading gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, 98 scripts 83 local/0 external/14 inline executable/1 inline data, module 7 defer 48 async 7, head 54, hints 45, CSP hashes 15 inline hashed 14, render-blocking-head-script x7 compiled known-legacy exact) / separately approve a browser load-timing pass | Keep: current loading markup ships as-is and the gate fails closed on external/duplicate/unhashed/stale-hash scripts, incoherent loading attributes or dangling hints, including render-blocking pin growth/shrinkage never hand-edited around. Approve: a real-browser load-timing/cache pass is its own approved step and still is not physical UAT (item 4); A110 proved static markup only — JS-injected scripts/hints invisible, no runtime timing claim | Current script-loading state ships as-is; static markup limits stand. Deploy changes no page and A110 alone moves nothing |
| 26 | **B52 owner-decision ledger** (counts/metadata consistency done; verdict BLOCKED) | Accept the 14-item ledger as the current blocker state (11 owner-only / 0 agent-unblocked / 3 time-bound, 14 open / 0 decided) / separately act on an item (items 2–9, 11, 21) | Accept: B52 proved only that the owner items, clocks and B51 counts agree (next deadline B37 strictly before 2027-01-18T15:00:00Z, seed deadlines 2027-02-28 / 2027-03-17 x2 / 2028-02-29, cohort bound 2026-12-29, gate20 bound 2027-03-13, gate50 bound 2027-06-03; bounds not forecasts, no rate or probability; even an all-decided/all-clear synthetic earns only COUNTS-CONSISTENT-ONLY, never a pass). Acting on an item is its own owner decision under its item; B52 itself decides, resolves, labels and scores nothing and a decision hash proves shape/timing only | Ledger stays BLOCKED with 14 open items, Gate A BLOCKED, Gate B FAIL/BLOCKED, cohort 51/60 unsealed, labellers unsecured, resolved N=0, rating 3.8/5 frozen. Deploy decides nothing and B52 alone moves nothing |
| 27 | **A112 JS syntax gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (63 JS files, 2,347,843 bytes, 53 classic-expected / 10 module-expected compiled bundles, 12 static + 8 literal dynamic imports all local/resolved, 14 inline classic parseable, known-legacy pin empty) / separately approve a browser runtime-execution pass | Keep: current JS ships as-is and the gate fails closed on unparseable code, wrong-goal syntax, unresolved/bare specifiers, duplicate exports or non-literal dynamic import, including a first compiled-bundle defect as a new-class finding never hand-edited around. Approve: a real-browser runtime pass is its own approved step and still is not physical UAT (item 4); A112 proved parse-only static checks — code never executed, no runtime behaviour claim | Current JS syntax/module-graph state ships as-is; parse-only limits stand. Deploy changes no script and A112 alone moves nothing |
| 28 | **B53 independent reproduction** (synthetic dry run done; real reproduction not started) | Secure an independent reviewer and authorize the rehearsed protocol on a real sealed packet when Gate B evidence exists / hold | Authorize: still needs a sealed cohort (items 7/11), resolved records, and a reviewer who is not the implementer or a same-model agent; discrepancies are reported as FAIL-DISCREPANCY with both numbers, never averaged away. B53 proved synthetic plumbing only (kappa 0.85, Brier 0.17 vs comparator 0.178 fixture; best verdict SYNTHETIC-ARITHMETIC-MATCH-ONLY) — it can never yield VERIFIED, a B7 pass or a rating change | B7 stays BLOCKED on evidence, cohort 51/60 unsealed, labellers/reviewer unsecured, resolved N=0, rating 3.8/5 frozen. Deploy reproduces nothing and B53 alone moves nothing |
| 29 | **A114 PWA manifest gate** (release-gate pin done; no `site/` byte changed, no manifest shipped) | Keep pinned absence (manifest files 0, links 0, absence pinned 1, CSP manifest-src 'none' 21/21, icon links 36 on 20 pages sizes matching pixels, theme-color 12 metas / 2 values minority 3 pinned, apple-meta-without-icon x7 compiled known-legacy exact) / separately approve adopting a web app manifest | Keep: current icon/theme state ships as-is, the site stays not installable as a PWA today, and the gate fails closed on an unlinked manifest, a CSP-blocked manifest link, member/URL/display/colour/icon defects or theme/icon drift, including apple-meta pin growth/shrinkage never hand-edited around. Approve: a manifest ships only as its own approved change — linked, member-valid, CSP manifest-src updated on linking pages, A114/A92/A108 pins updated together, release-audit re-run PASS — and installability still needs a browser/physical pass (item 4); A114 proved static shape only, no install prompt claim | Current PWA/manifest state ships as-is; static limits stand, JS/header-injected tags invisible. Deploy adds no manifest and A114 alone moves nothing |
| 30 | **B54 three-role decorrelation** (synthetic dry run done; real measurement not started) | Secure human labellers and authorize the rehearsed measurement on real sealed stage outcomes when they exist / hold | Authorize: still needs real sealed discoverer/investigator/verifier outcomes plus secured human labels (items 7/11); same model family in two roles or mirror risk caps any verdict with independent:false, and discrepancies are reported as FAIL-DISCREPANCY with both numbers. B54 proved synthetic plumbing only (mean kappa 77/135, error phi 0.375, effective votes 12/7, verifier error 2/10 Wilson [0.0567, 0.5098] fixture; best verdict SYNTHETIC-ONLY) — it can never yield VERIFIED, established independence or a rating change | No real decorrelation measured, cohort 51/60 unsealed, labellers unsecured, resolved N=0, rating 3.8/5 frozen. Deploy measures nothing and B54 alone moves nothing |
| 31 | **A116 font-loading gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, 11 CSS files, 47 stylesheet links 40 local / 7 Google Fonts, 71 `@font-face` rules, 23 woff2 files 684,212 bytes, 88 stacks all generic-backed, CSP font-src self/none/google 9/5/7, known-legacy pin empty) / separately approve a browser font-rendering pass | Keep: current font state ships as-is and the gate fails closed on face/display/format/src defects, malformed Google Fonts links or preconnect pairing, CSP font/style drift, unused preloads, stack-generic/family defects or font-magic lies, including a first compiled defect as a new-class finding never hand-edited around. Approve: a real-browser rendering/swap pass is its own approved step and still is not physical UAT (item 4); A116 proved static font-loading shape only — no fetch, liveness, glyph or rendering claim | Current font-loading state ships as-is; static limits stand, JS-injected fonts invisible. Deploy changes no font or stylesheet and A116 alone moves nothing |
| 32 | **B55 learning-experiment dry run** (synthetic dry run done; real experiment not started) | Approve real learning-experiment bars and authorize the rehearsed protocol on a real sealed held-out set when Gate B evidence exists / hold | Authorize: still needs a real candidate, sealed held-out cases with independent labels (items 7/11), owner-approved bars (B19 still DRAFT) and external anchoring of the registration hash before results exist (item 3); post-hoc bar edits, leakage, burned reuse, selective exclusion and sham omission stay refused, and discrepancies are reported as FAIL-DISCREPANCY with both numbers. B55 proved synthetic plumbing only (learning 32/40 vs fixed 24/40 vs sham 22/40, effective margins 8/8 fixture; best verdict SYNTHETIC-ONLY) — it can never yield VERIFIED, demonstrated learning or a rating change | No learning demonstrated, cohort 51/60 unsealed, labellers unsecured, resolved N=0, rating 3.8/5 frozen. Deploy runs no experiment and B55 alone moves nothing |
| 33 | **A118 storage-key gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (63 JS files 53 hand-written / 10 compiled, 14 inline scripts, 27 modules with storage, local sites 94, session 6, injected 65, cache 10, IndexedDB/adjacent/enumeration/obfuscated 0, distinct keys local 32 / session 1 / cache 2 / compiled 1, key refs 227, dynamic-key sites 76, direct-write 23, governed-helper calls 27, quarantine regexes 12, known-legacy pinned 2) / separately approve a browser runtime-storage pass or a backup-coverage decision for keys absent from the governed-store inventory | Keep: current storage surface ships as-is and the gate fails closed on a new key, a new storage module, a direct write bypassing the governed helpers, a new session/IndexedDB/Cache surface, a changed computed-key derivation or compiled-bundle storage growth, including known-legacy pin growth/shrinkage never hand-edited around. Approve: a real-browser runtime pass is its own approved step and still is not physical UAT (item 4), and extending backup/restore coverage is its own approved change with pins updated together; A118 proved static inventory only — no storage read, key names/values never echoed, no runtime quota/eviction/persistence claim | Current storage-key state ships as-is; static limits stand, cross-module/aliased keys can evade same-file resolution. Deploy changes no script and A118 alone moves nothing |
| 34 | **B56 resolution-check runbook** (runbook + synthetic dry run done; real checks not started) | Authorize the runbook path for real January checks at/after each deadline/checkAt / hold | Authorize: each real check still executes only at/after its deadline/checkAt against the locked source of truth, citation- and hash-bound, accepted exactly once; January 11 = 7 documented + 3 flagged + 1 source-ineligible, gate-countable today 7, first check 2027-01-05 source-ineligible never countable, first gate deadline 2027-01-06, flagged records earn no gate/comparator credit without a B37 decision recorded strictly before each flagged deadline (first 2027-01-18T15:00:00Z, item 9), void/tie never gate N, a missed check surfaces OVERDUE and is never auto-resolved, and B19 methodology approval is still required before real scoring. B56 proved synthetic plumbing only (partition 11 = 5 + 3 + 2 + 1, Brier 0.228 vs comparator 0.2425 fixture; best verdict SYNTHETIC-ONLY) — it can never yield VERIFIED, a real resolution or a rating change | Nothing resolves early; resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy executes no check and B56 alone moves nothing |

| 35 | **A120 network-surface gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (63 JS files 53 hand-written / 10 compiled, 14 inline scripts, 6 modules with API surface, 13 with URL literals, API sites 15 fetch 4/2/1 sw-register 3 sw-ref 5, XHR/WS/SSE/beacon/importScripts/Worker/Request/RTC/WebTransport 0, targets same-origin 5 dynamic 2, URL literals 95 allowlisted 13 other 65 pattern 8 scheme 9, origins 21 (6 allowlisted drift-checked vs allowedOrigins), credential URLs 0, known-legacy pinned 0) / separately approve a browser runtime-network pass or an allowlist change | Keep: current network surface ships as-is and the gate fails closed on a new API kind or module, SW registration outside the pinned registrars, a non-allowlisted call-site target, a new or growing URL origin, allowlist drift or compiled-bundle network growth, including a first known-legacy defect never hand-edited around. Approve: a real-browser runtime pass is its own approved step and still is not physical UAT (item 4), and widening or narrowing allowedOrigins is its own approved change with pins updated together; A120 proved static inventory only — nothing fetched, URLs/origins never echoed, no runtime redirect/CORS/CSP claim | Current network surface ships as-is; static limits stand, renamed aliases and assembled URLs can evade same-file resolution. Deploy changes no script and A120 alone moves nothing |
| 36 | **B57 source-capture validator** (validator + synthetic dry run done; real checks not started) | Authorize the capture-packet path for real checks at/after each deadline/checkAt / hold | Authorize: each real check still executes only at/after its deadline/checkAt against the locked source of truth, with canonical URL, locator, passage hash, retrieval timing and checker/locker separation bound to the locked record hash, accepted exactly once; duplicate/selective/orphan/early/backdated/hash-mismatch packets stay refused, void/tie never gate N, and B19 methodology approval is still required before real scoring. B57 proved synthetic plumbing only (29/29 scenarios, partition due 5 = 3 binary + 2 void/tie, gate N=3 synthetic; best verdict SYNTHETIC-ONLY) — it can never yield VERIFIED, a real resolution or a rating change, and completeness is not truth | Nothing resolves early; resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy executes no check and B57 alone moves nothing |

| 37 | **A122 form-input gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, forms 2, inputs 65, selects 12/50 options, textareas 17, buttons 97, labels 91, controls 94, required 3, autocomplete 18, pattern 0, known-legacy pinned 0) / separately approve a browser runtime form pass or an attribute-applicability cleanup | Keep: current form/input markup ships as-is and the gate fails closed on unknown input types, implicit-submit buttons, dangling label/form/list/output associations, duplicate names or checked radios, incoherent numeric/length constraints, uncompilable patterns or bad autocomplete tokens, including a first compiled-page defect never hand-edited around. Approve: a real-browser runtime pass is its own approved step and still is not physical UAT (item 4), and removing the ignored `autocomplete="off"` on 5 buttons + 1 pre ships only as its own approved change with its cache-version bump and pins updated together; A122 proved static semantics only — no DOM, runtime validity, submission or autofill claim | Current form/input state ships as-is; static limits stand, JS-created controls invisible. Deploy changes no page and A122 alone moves nothing |
| 38 | **B58 checker independence validator** (validator + synthetic dry run done; real checks not started) | Adopt the attestation standard for real checks (checker separated from locker/grader/author/owner/labellers, attested strictly before the deadline, 180-day validity bound, named real identities) / revise the standard / hold | Adopt: each real check still executes only at/after its deadline/checkAt with an outcome-blind, hash-bound attestation paired to an accepted B57 capture packet, accepted exactly once; duplicate/selective/orphan packets stay refused, void/tie never gate N, and B19 methodology approval is still required before real scoring. B58 proved synthetic plumbing only (31/31 scenarios, partition due 5 = 3 binary + 2 void/tie, gate N=3 synthetic, prohibited identities 6/attestation; best verdict SYNTHETIC-ONLY) — it can never yield VERIFIED, proven independence or a rating change, and identity/declaration/timing claims stay self-asserted | Nothing resolves early; resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy executes no check and B58 alone moves nothing |
| 39 | **A124 attribute-applicability gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, elements 3199, attributes 4182, checked 2122, inapplicable 6 = autocomplete=off on 5 buttons + 1 pre pinned known-legacy marker-scoped, unknown 0, compiled legacy clean) / separately approve the autocomplete cleanup or a browser runtime pass | Keep: current markup ships as-is and the gate fails closed on any inapplicable or unknown attribute, including input type-state narrowing and a first compiled-page defect never hand-edited around. Approve: removing the ignored `autocomplete="off"` on 5 buttons + 1 pre ships only as its own approved change with its cache-version bump and pins updated together, and a real-browser runtime pass is its own approved step and still is not physical UAT (item 4); A124 proved static applicability only — no DOM, JS-set attributes invisible, values never echoed, no runtime claim | Current attribute state ships as-is; static limits stand, table is a local subset not the HTML index. Deploy changes no page and A124 alone moves nothing |
| 40 | **B59 resolution adjudication validator** (validator + synthetic dry run done; real checks not started) | Adopt dual-checking for real checks (two distinct checkers neither locker nor grader, blind adjudicator on disagreement, abstain final/unresolved) / revise the standard / hold | Adopt: each real check still executes only at/after its deadline/checkAt with sealed determinations embedding accepted B57 packets, agreement seals, disagreement is blind-adjudicated strictly after both seals, void/tie never gate N, and B19 methodology approval is still required before real scoring. B59 proved synthetic plumbing only (39/39 scenarios, partition due 5 = 2 agreed + 1 adjudicated + 2 void/tie, gate N=3 synthetic, agreement 3/5 disagreement 2/5; best verdict SYNTHETIC-ONLY) — it can never yield VERIFIED, a real resolution or a rating change, agreement is not truth, and identity/blindness declarations stay self-asserted | Nothing resolves early; resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy executes no check and B59 alone moves nothing |
| 41 | **A126 ARIA semantics gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, elements 3199, aria attributes 262, role attributes 35, references 70 dangling 8, 16 defects pinned known-legacy marker-scoped: 7 compiled dangling aria-controls, 1 research dialog labelledby runtime-created, 8 hand-written role=menu without menuitem children) / separately approve the follow-menu cleanup or a browser/screen-reader runtime pass | Keep: current markup ships as-is and the gate fails closed on unknown aria attributes/roles, abstract roles, invalid values, inapplicable non-global aria attributes, naming-prohibited labels, dangling references, focusable elements in aria-hidden subtrees, presentation conflicts, missing required properties/names/children or duplicate landmark names, including compiled pin growth/shrinkage never hand-edited around. Approve: fixing the eight follow menus (menuitem roles, or dropping the menu role and `aria-haspopup` for a disclosure pattern) ships only as its own approved change with its cache-version bump and the A124 attribute-count pins updated together, and a real-browser/screen-reader pass is its own approved step and still is not physical UAT (item 4); A126 proved static ARIA semantics only — no DOM, JS-set attributes invisible, values/ids/labels never echoed, no screen-reader claim | Current ARIA state ships as-is; static limits stand, tables are a local subset not the ARIA spec. Deploy changes no page and A126 alone moves nothing |
| 42 | **B60 resolution appeal/correction validator** (validator + synthetic dry run done; real checks not started) | Adopt an appeal path for real checks (checker-only standing, four grounds categories, required 1–90 day window, one appeal and one independent decision, append-only correction preserving the original, abstain final) / revise the standard / hold | Adopt: each real check still executes only at/after its deadline/checkAt and seals under B59 first; only a sealed agreement or non-abstaining adjudication is appealable, pending/abstained appeals count nowhere with the gate claim blocked, void/tie corrections move gate N only by the recorded transition, and B19 methodology approval is still required before real scoring. B60 proved synthetic plumbing only (47/47 scenarios, partition due 5 = 3 final-binary + 2 final void/tie, gate N=3 synthetic delta 0, correction/uphold 0.5/0.5; best verdict SYNTHETIC-ONLY) — it can never yield VERIFIED, a real resolution/correction or a rating change, uphold is not truth, and identity/declaration/timing claims stay self-asserted | Nothing resolves or is corrected early; resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy executes no check and B60 alone moves nothing |
| 43 | **A128 table semantics gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, elements 3199, 2 data tables, 13 rows, 55 cells 18 header, 8 defects pinned known-legacy marker-scoped on disclosure.html: table-unnamed 1 + header-scope-missing 7) / separately approve the caption+scope cleanup or a browser/screen-reader runtime pass | Keep: current markup ships as-is and the gate fails closed on unnamed data tables, caption placement, cell/row/section parents, section order/count, unscoped or unassociated headers, invalid spans, ragged rows or aria grid mismatch, including pin growth/shrinkage never hand-edited around. Approve: adding a caption and `scope="col"` to the seven disclosure header cells ships only as its own approved change with its cache-version bump and the A124 attribute-count pins updated together, and a real-browser/screen-reader pass is its own approved step and still is not physical UAT (item 4); A128 proved static table semantics only — no DOM, JS-created tables invisible, values/ids/captions/cell content never echoed, no screen-reader claim | Current table state ships as-is; static limits stand, house rules stricter than the HTML minimum. Deploy changes no page and A128 alone moves nothing |
| 44 | **B61 cohort arm-execution dry run** (validator + synthetic dry run done; real cohort arm run not started) | Adopt the arm-execution standard for the real cohort run once labels are sealed (strict seal order, label-blind runner separated from labellers/adjudicator/scorer, identical case set in all arms, margins vs fixed AND sham, one run per arm) / revise the standard / hold | Adopt: the real run still waits for cohort 60, sealed labels, adjudication and B19 methodology approval, and a synthetic bar-met never counts as learning demonstrated. B61 proved synthetic plumbing only (25/25 scenarios, kappa 0.85, learning 51/60 vs fixed 42/60 vs sham 39/60, margins +9/+12, effective bar 9/9; best verdict SYNTHETIC-ONLY) — it can never yield VERIFIED, demonstrated learning, a Gate B pass or a rating change, and identity/blindness declarations stay self-asserted | Nothing runs on the real cohort; cohort 51/60, labellers unsecured, resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy runs no arm and B61 alone moves nothing |

| 45 | **A130 focus semantics gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, elements 3199, tabindex 7 all -1, tabbable 556, programmatic-focusable 7, natively interactive 582, skip links 12, hidden 12, accesskey/autofocus/inert/contenteditable 0, 7 defects pinned known-legacy marker-scoped: skip-link-target-not-focusable x7 compiled) / separately approve the skip-target cleanup or a browser/keyboard/screen-reader runtime pass | Keep: current markup ships as-is and the gate fails closed on invalid/positive/redundant/on-disabled tabindex, interactive elements removed from the tab order, noninteractive tab stops, focus intent in hidden or aria-hidden subtrees, accesskey grammar/collisions, incoherent autofocus, dangling/misplaced/duplicate skip links or contenteditable/hidden/inert value traps, including pin growth/shrinkage never hand-edited around. Approve: adding `tabindex="-1"` to the seven compiled skip targets (or a `<main tabindex="-1">`) ships only as its own approved change at the source/rebuild with its cache-version bump and pins updated together, and a real-browser/keyboard/screen-reader pass is its own approved step and still is not physical UAT (item 4); A130 proved static focus semantics only — no DOM, JS-created focusables and class-based hiding invisible, values/ids/class names/link text/hrefs never echoed, no keyboard or screen-reader claim | Current focus state ships as-is; static limits stand, house rules stricter than the HTML minimum. Deploy changes no page and A130 alone moves nothing |
| 46 | **B62 resolution reporting dry run** (validator + synthetic dry run done; real self-score publication not started) | Adopt the reporting standard for a real self-score once resolutions exist (N=0 unscored null never 0.0, exact partition incl. missing-due, hash-anchored pre-declaration, paired comparator with comparator wins reported, mandatory exact disclosure) / revise the standard / hold | Adopt: a real report still waits for executed resolutions (resolved N=0 today), B19 methodology approval and external anchoring of the pre-declaration before the window opens (item 3), and a synthetic report never counts as a published self-score. B62 proved synthetic plumbing only (33/33 scenarios, partition 12 = 6 scored + 1 void + 1 tie + 2 unresolved + 2 missing-due, engine Brier 0.348333, paired 0.41 vs comparator 0.37 comparator wins, ECE 0.45; best verdict SYNTHETIC-ONLY) — it can never yield VERIFIED, a published self-score, a Gate B pass or a rating change, and disposition/classification claims stay caller-attested | Nothing is published, resolved or scored; cohort 51/60, labellers unsecured, resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy publishes no self-score and B62 alone moves nothing |

| 47 | **A132 list semantics gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, elements 3199, 23 lists 16 ul/2 ol/0 menu/5 dl, 78 items, 35 terms, 35 definitions, 35 dl groups, 0 nested, 1 defect pinned known-legacy marker-scoped: list-empty x1 research JS-populated ul#search-results) / separately approve the empty-list cleanup or a browser/screen-reader runtime pass | Keep: current markup ships as-is and the gate fails closed on orphan li/dt/dd, invalid list/dl children, nested lists outside li, dl group/order/completeness defects, empty lists/items/terms/definitions, heading content in dt, stray list text, invalid ol/li attribute values, list-role incoherence or aria position/level mismatch, including pin growth/shrinkage never hand-edited around. Approve: removing the empty search-results list from static markup or rendering a placeholder item ships only as its own approved change with its CACHE_VERSION bump and pins updated together, and a real-browser/screen-reader pass is its own approved step and still is not physical UAT (item 4); A132 proved static list semantics only — no DOM, JS-created lists invisible, values/ids/item text never echoed, no screen-reader claim | Current list state ships as-is; static limits stand, house rules stricter than the HTML minimum. Deploy changes no page and A132 alone moves nothing |
| 48 | **B63 labeller distribution dry run** (validator + synthetic dry run done; real distribution not started) | Adopt the distribution standard for the real cohort once labellers are secured (sealed hashes/counts only, per-labeller blind variants recomputed from recorded seed, dispatch/ack/return hash chain, overdue escalates never auto-substitutes, replacement only before any labels) / revise the standard / hold | Adopt: real distribution still waits for cohort 60 sealed, two secured independent labellers plus a distinct adjudicator (route/pay owner decision), B19 methodology approval and external anchoring of the manifest (item 3), and a synthetic distribution never counts as labellers secured. B63 proved synthetic plumbing only (35/35 scenarios, partitions dispatched 2 = returned 2 and 3 = 2 returned + 1 voided; best verdict SYNTHETIC-ONLY) — it can never yield VERIFIED, secured labellers, proven independence, a Gate B pass or a rating change, and identity/independence stay caller-asserted | No real packet is created and nobody is contacted; cohort 51/60, queue 60, labellers unsecured, resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy distributes nothing and B63 alone moves nothing |
| 49 | **A134 disclosure/dialog semantics gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, elements 3199, 12 details, 12 summaries, 1 dialog, 0 popovers, 1 open details, 1 defect pinned known-legacy marker-scoped: research sheet dialog empty in static markup, `dialog-empty` 1, JS-populated at runtime) / separately approve the owner cleanup (static placeholder inside the dialog) with its CACHE_VERSION bump and the A124/A126/A132 pin updates together | Keep: the JS-populated sheet dialog ships as-is and the pin holds the exact state; screen-reader/runtime/physical behaviour stay unverified (item 4). Cleanup: a real `site/` change needing its cache-version bump, pin updates and a browser pass before it can ship; no DOM, JS-populated dialog content invisible, values/ids/label text never echoed, no screen-reader claim; compiled legacy carries no disclosure markup and is never hand-edited | No page changes. Deploy changes no page and A134 alone moves nothing; the pinned empty dialog remains exactly as measured |
| 50 | **B64 labeller return dry run** (validator + synthetic dry run done; real label return not started) | Adopt the return standard for the real cohort once labellers are secured (labels sealed before kappa, kappa recomputed and sealed before adjudication, adjudication only on disagreement + single-abstention, abstentions never guessed, exact partition) / revise the standard / hold | Adopt: real return still waits for cohort 60 sealed, two secured independent labellers plus a distinct adjudicator (route/pay owner decision, item 7 — real labellers still unsecured, nobody contacted), B19 methodology approval and external anchoring of the manifest (item 3), and a synthetic return never counts as labellers secured or labels real. B64 proved synthetic plumbing only (43/43 scenarios, kappa 211/310 = 0.6806 n=54 agree 43, partition 60 = 43 agreed + 13 adjudicated + 4 unresolved-abstain; best verdict SYNTHETIC-ONLY) — it can never yield VERIFIED, secured labellers, proven independence, a Gate B pass or a rating change, and identity/independence stay caller-asserted | No real labels exist and nobody is contacted; cohort 51/60, queue 60, labellers unsecured, resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy returns nothing and B64 alone moves nothing |

| 51 | **A136 SVG semantics gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, elements 3199, 49 svg roots, 151 svg elements all decorative aria-hidden, 49 valid viewBox, 0 title/desc/use/link/role/id/fragment markup, 0 defects, 0 known-legacy pins) / separately approve a browser/screen-reader runtime pass | Keep: current markup ships as-is and the gate fails closed on unnamed or incoherently named SVG, focusable content in aria-hidden SVG, title/desc structure defects, unresolved use/fragment/aria references, invalid viewBox/dimension grammar, script/style/handler/foreignObject/javascript:/external-reference markup inside SVG, unnamed SVG links or empty roots, including pin growth/shrinkage never hand-edited around. Approve: a real-browser/screen-reader pass is its own approved step and still is not physical UAT (item 4); A136 proved static SVG semantics only — no DOM, JS-created SVG invisible, values/ids/title text never echoed, no screen-reader claim; compiled lucide icons are clean and never hand-edited | No page changes. Deploy changes no page and A136 alone moves nothing; the pinned clean SVG state remains exactly as measured |
| 52 | **B65 Gate B verdict dry run** (validator + synthetic dry run done; real Gate B verdict not started) | Adopt the verdict-computation standard for the real read once every leg exists (non-compensatory 5-leg combiner, sealed hashes/counts only, counts alone never PASS, weakened bars refused resealed, exact partitions, recomputed never trusted) / revise the standard / hold | Adopt: a real verdict still waits for cohort 60 sealed with arm results, secured independent labellers plus adjudicator and reviewer (route/pay owner decision, item 7 — real labellers still unsecured, nobody contacted), resolved predictions at gate50, B19 methodology and bar approval, and external anchoring (item 3), and a synthetic all-legs-met record never counts as a Gate B pass. B65 proved synthetic plumbing only (48/48 scenarios, margins 9/12 vs required 6, kappa 0.6806, resolved 52 Brier/log-loss beating comparator; best verdict SYNTHETIC-ALL-LEGS-MET) — it can never yield VERIFIED, a Gate B pass or a rating change, and the real state evaluates FAIL/BLOCKED with all five legs named | No real verdict is computed and nobody is contacted; cohort 51/60, queue 60, labellers unsecured, resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy computes no verdict and B65 alone moves nothing |

| 53 | **A138 landmark/navigation semantics gate** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, elements 3199, 135 visible landmarks banner/contentinfo/main 20 each navigation 23 complementary 1 region 51, 75 named / 60 unnamed, 10 defects pinned known-legacy marker-scoped: skip-target-not-main x7 compiled + landmark-empty x3 research JS-populated) / separately approve the skip-target or empty-landmark cleanup or a browser/screen-reader runtime pass | Keep: current markup ships as-is and the gate fails closed on missing/duplicate top-level landmarks, unnamed or incoherently named navigation/complementary/region/form/search landmarks, nested navigation or landmarks inside navigation, aria-hidden or empty landmarks, breadcrumb/pagination current-page defects, stray or duplicate aria-current=page, skip links not landing on main, landmark roles on interactive elements or landmark order defects, including pin growth/shrinkage never hand-edited around. Approve: a `<main id="content">` on the seven compiled pages ships only as its own approved change at the source/rebuild with its cache-version bump and pins updated together, and a real-browser/screen-reader pass is its own approved step and still is not physical UAT (item 4); A138 proved static landmark semantics only — no DOM, JS-created/populated landmarks invisible, values/ids/class names/accessible names never echoed, no screen-reader claim; compiled pages are never hand-edited | No page changes. Deploy changes no page and A138 alone moves nothing; the pinned landmark state remains exactly as measured |
| 54 | **B66 Gate A verdict dry run** (validator + synthetic dry run done; real Gate A verdict not started) | Adopt the verdict-computation standard for the real read once every leg exists (non-compensatory 11-leg combiner — 5 evidence + 6 named owner-decision legs, sealed hashes/counts only, counts alone never PASS, weakened bars refused resealed, exact partitions, recomputed never trusted, deploy go hash-bound to bars + other ten legs) / revise the standard / hold | Adopt: a real verdict still waits for sealed evidence hashes for the five evidence legs and the six owner decisions themselves — A6 routes (item 2), A7 anchoring (item 3), A8 physical UAT (item 4), A59 browser approval (item 5), remote-confirm strict-checking confirmation, and Tyson's deploy go naming the exact successor (item 1; silence is not a go) — and a synthetic all-legs-met record never counts as a Gate A pass or a deploy go. B66 proved synthetic plumbing only (74/74 scenarios, hand-verified suite 1630, release audit 24 checks; best verdict SYNTHETIC-ALL-LEGS-MET, verified/gatePass/ratingChange/deployAuthorized pinned false) — it can never yield VERIFIED, a Gate A pass, a rating change or deploy authorization, and the real state evaluates CONDITIONAL FAIL with no failed leg and all eleven legs blocked and named | No real verdict is computed and no owner decision is made; Gate A CONDITIONAL FAIL, cohort 51/60, queue 60, labellers unsecured, resolved N=0, rating 3.8/5 frozen. Deploy computes no verdict and B66 alone moves nothing |

| 55 | **A140 link-text cleanup** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, elements 3199, 379 anchors all named, 124 target=_blank 16 warned, 137 defects pinned known-legacy marker-scoped: target-blank-without-warning x108 on 11 pages, duplicate-link-name-different-href x26 extra hrefs on 5 pages, label-in-name-mismatch x3) / separately approve the link-text cleanup (new-tab warnings, distinct duplicate names, label-in-name fixes) or a browser/screen-reader/voice-control runtime pass | Keep: current markup ships as-is and the gate fails closed on unnamed or generic/symbol-only/URL link names, duplicate names pointing at different hrefs, empty/fragment-only/query-only/whitespace hrefs, missing fragment targets, unwarned or falsely warned new-tab links, target typos, generic/redundant image alt, label-in-name mismatch, redundant aria-label/title, title-only naming or mailto/tel name mismatch, including pin growth/shrinkage never hand-edited around. Approve: hand-written copy fixes ship only as their own approved change with its cache-version bump and pins updated together, compiled-page fixes only at the source/rebuild, and a real-browser/screen-reader/voice-control pass is its own approved step and still is not physical UAT (item 4); A140 proved static link-text semantics only — no DOM, JS-created/renamed links invisible, link text/accessible names/hrefs/attribute values never echoed, no screen-reader claim; compiled pages are never hand-edited | No page changes. Deploy changes no page and A140 alone moves nothing; the pinned link-text state remains exactly as measured |
| 56 | **B67 rating dry run / B19 approval** (validator + synthetic dry run done; real rating reassessment not started) | Approve the B19 4.5 criteria (G2-G7) as the real bar, recorded before results exist / revise the criteria / hold; and adopt the rating-combiner standard for the real read once every leg exists (non-compensatory 4.0 either-path + 4.5 legs, supported tier = min(evidence), sealed hashes/counts only, counts alone never PASS, weakened bars refused resealed, selective exclusion refused, recomputed never trusted) / revise / hold | Approve/adopt: a real reassessment still waits for cohort 60 sealed beating fixed+sham or at least 20 resolved beating the comparator for 4.0, and for 4.5 the replication cohort, at least 50 resolved, secured independent labellers plus adjudicator and reviewer (route/pay owner decision, item 7 — real labellers still unsecured, nobody contacted), external anchoring (item 3) and physical UAT (item 4), and a synthetic 4.5-proposed-synthetic tier never counts as a rating change. B67 proved synthetic plumbing only (61/61 scenarios, margins 9/12 vs required 6, Brier diff 0.0080, kappa 0.6806; best tier 4.5-proposed-synthetic, verified/gatePass/ratingChange pinned false, no plain 4.5/4.2 vocabulary) — it can never yield VERIFIED, a Gate B pass or a rating change, B19 stays proposed-not-owner-approved until Tyson approves it, and the real state evaluates tier 3.8 with all eight legs blocked and named | No criteria are approved and no real rating is computed; cohort 51/60, queue 60, labellers unsecured, resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy approves nothing and B67 alone moves nothing |

| 57 | **A142 text-semantics cleanup** (release-gate pin done; no `site/` byte changed) | Keep pinned state (21 pages, elements 3199, 82 em/strong, 20 b/i/u/s/small, 13 code, 1 blockquote, 1 q, 8 wbr, 0 time/abbr/address/data/meter/progress/output/dfn/mark/sub/sup/kbd/samp/var/cite, html lang 21/21, 0 defects, 0 known-legacy pins) / separately approve a browser/screen-reader runtime pass | Keep: current markup ships as-is and the gate fails closed on unparseable or text-incoherent time datetime, abbr without expansion, non-contact address content, non-URL blockquote/q cite, data without machine value, incoherent meter/progress numbers, duplicate dfn, empty or redundantly nested emphasis/code-family markup, u masquerading as a link, cite holding a raw URL, or invalid/redundant inline lang, including pin growth/shrinkage never hand-edited around. Approve: a real-browser/screen-reader pass is its own approved step and still is not physical UAT (item 4); A142 proved static inline text semantics only — no DOM, JS-created/populated inline semantics invisible, text/datetime/cite/lang values, titles and attribute values never echoed, no screen-reader claim, and the unused time/abbr/address/data/meter/progress/output/dfn/inline-lang surfaces are mutation-tested only; compiled pages are never hand-edited | No page changes. Deploy changes no page and A142 alone moves nothing; the pinned text-semantics state remains exactly as measured |
| 58 | **B68 competitive-benchmark dry run** (validator + synthetic dry run done; real head-to-head not started) | Adopt the head-to-head standard for a real comparison once it can honestly run (sealed identical task-set/rubric hashes across systems, blind scoring by at least 2 independent scorers plus distinct adjudicator, kappa at least 0.60, selective exclusion refused, multiplicity/attempt accounting, comparator-ahead reported honestly, sealed hashes/counts only, counts alone never PASS, weakened bars refused resealed) / revise the standard / hold | Adopt: a real head-to-head still waits for a pre-registered task set and rubric, secured independent scorers/adjudicator (route/pay owner decision, item 7 — real labellers still unsecured, nobody contacted), external anchoring (item 3) and every comparator actually running under the identical sealed task set, and a synthetic margin never counts as superiority. B68 proved synthetic plumbing only (54/54 scenarios, margins 9/7/8/10 min 7 vs required 6, labels only Hermes/Letta/Perplexity/Elicit, no external data or contact; best verdict SYNTHETIC-ONLY, verified/superiorityProven/gatePass/ratingChange pinned false) — it can never yield VERIFIED, proven superiority, a Gate B pass or a rating change, and the real state is BLOCKED with no real head-to-head run | No real comparison is run and nobody is contacted; cohort 51/60, queue 66, labellers unsecured, resolved N=0, Gate B FAIL/BLOCKED, rating 3.8/5 frozen. Deploy compares nothing and B68 alone moves nothing |

Also still open, not on this page: B19 pre-registration approval,
CE prior/base-rate methodology, Pages vs Netlify (procedure assumes
Pages/gh-pages). None blocks a deploy go; each blocks only itself.

## Deploy procedure (morning, on Tyson's explicit go — exact steps)
0. Confirm the go/no-go gate above: Tyson's go names the exact
   successor commit — `<SUCCESSOR-COMMIT — integrator fills>` once
   the integrator has filled it (re-run prep if HEAD moved beyond
   that successor; placeholder unfilled = stop). Silence is not a go.
1. In `~/workspace/oddity-console-repo`: `git status` clean on
   `improve/competitive-engine-2026-12-26`; `git rev-parse HEAD`
   matches the approved commit; re-run `node --test tests/*.test.js`,
   confirm **1690/1690** (1690/1690 at `a8dd84b`; A143 pin refresh
   keeps the count), 0 fail — or the re-prepped count on a newer
   named successor.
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
   "Deploy <successor-commit>: front door, domains, intelligence, offline SW,
   due-queue panel"),
   then `git push origin gh-pages`. Record the mirror commit hash.
   (CI site-vs-gh-pages byte identity, incl. aci.js SHA256SUMS pin,
   passes only after this mirror — A16 note. Note `site/sw.js` ships in
   this mirror at `CACHE_VERSION a90-v1` (A90 bump for the A87 shell bytes; precached-content hash pin forces future bumps): first live load registers the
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
   whose browsers registered the new service worker (`a90-v1`) may keep
   the cached shell until the SW updates/expires — if Tyson's screen
   still shows the new shell after rollback, that is the SW cache, not
   a failed revert; hard-refresh / clear site data to confirm.
4. The improve branch itself can be kept or deleted without affecting
   production. Report both revert hashes.

## Gate status (unchanged by deploy)
- **Gate A CONDITIONAL FAIL:** A6 legacy React #418 / duplicate routes,
  A7 external ledger anchoring, A8 physical-device UAT, and the A59
  browser-download approval remain owner-blocked (below).
  Integration evidence is strong (1690/1690 at `a8dd84b`,
  release-audit PASS incl. A92 asset/orphan, A94
  sitemap/robots/canonical, A96 meta/social, A98
  structured-data, A100 HTML structure, A102 CSS, A104
  JSON/data, A106 media, A108 text-encoding, A110
  script-loading, A112 js-syntax, A114 pwa-manifest,
  A116 font-loading, A118 storage-key, A120
  network-surface, A122 form-input, A124
  attribute-applicability, A126 aria-semantics,
  A128 table-semantics, A130 focus-semantics,
  A132 list-semantics, A134 disclosure-dialog
  semantics, A136 SVG semantics, A138 landmark/navigation
  semantics and A140 link-text semantics gates, headless browser
  passes on the pre-A87 bytes; `site/` zero delta vs `9237c01`, vs `39251db`, vs `a6a8155`, vs `363841e`, vs `31cb216`, vs `f4a810a`, vs `206f766`, vs `aecc76c`, vs `b5af5f3`, vs `4e6a5ab`, vs `3612fb8`, vs `f4ff545`, vs `43a91a7`, vs `1acb18b`, vs `700d1ca`, vs `71b511e`, vs `966fdf9`, vs `63b8941`, vs `9780eac`, vs `5cd650b`, vs `e1c5bd8`,
  vs `3f641cd`, vs `78461ad`, vs `9454ad1` and vs `200bbeb`;
  A87's six `site/` files static-audit only, A90 `site/sw.js` bump
  pins only)
  but same-model/headless evidence is not owner acceptance, and
  integration is not intelligence. B66 Gate A verdict dry run
  computes no real verdict and authorizes no deploy; the real
  state evaluates CONDITIONAL FAIL with all eleven legs blocked
  and named.
- **Gate B FAIL/BLOCKED:** cohort 51/60 counts-only with no sealed
  labels and no independent labellers (B6), 73 eligible hash-bound
  locked predictions with resolved N=0 (64 comparator-gate-countable
  due Jan–Jun 2027 under B37 Option A seeds+flagged-excluded
  accounting after B39, gate20 buffer 8, gate50 buffer 14, first
  flagged deadline 2027-01-18; B41: subject HHI 0.139160,
  due-month HHI 0.186523, declared clusters/links UNKNOWN 0/64 —
  independence not auditable from metadata; 67 only under
  the hypothetical seed-countable scenario, executed
  checks only — B27 packet ready, B44 January readiness ready,
  nothing resolved early), B19
  replication pre-registration DRAFT unapproved; B43 synthetic
  sealing dry run seals nothing real; B45 synthetic calibration
  dry run scores nothing real and needs owner methodology
  approval before real use; B46 synthetic January rehearsal
  resolves and scores nothing real; B47 February–March
  readiness resolves and scores nothing; B48 April–June
  readiness resolves and scores nothing; B49 unified
  operations calendar resolves and scores nothing; B50 cohort
  completion trigger intakes, labels and seals nothing real;
  B51 Gate B cross-check proves counts consistency only and
  Gate B stays FAIL/BLOCKED with 7 named blockers;
  B52 owner-decision ledger proves counts/metadata
  consistency only, verdict BLOCKED, and decides nothing;
  B53 synthetic reproduction dry run reproduces nothing
  real and B7 stays BLOCKED; B54 synthetic decorrelation
  dry run measures no real decorrelation and establishes
  no independence; B55 synthetic learning dry run
  demonstrates no learning; B56 resolution-check
  runbook resolves and scores nothing real; B57
  source-capture validator resolves and scores
  nothing real; B58 checker independence validator
  resolves and scores nothing real and proves no
  checker independent in fact; B59 adjudication
  validator resolves and scores nothing real and
  proves no outcome true; B60 appeal/correction
  validator resolves, corrects and scores nothing
  real and proves no outcome true or corrected;
  B61 cohort arm dry run runs nothing on the real
  cohort and demonstrates no learning;
  B62 resolution reporting dry run publishes no
  self-score and resolves and scores nothing real;
  B63 labeller distribution dry run creates no real
  packet, contacts nobody and secures no labeller;
  B64 labeller return dry run creates no real labels,
  contacts nobody and secures no labeller;
  B65 Gate B verdict dry run computes no real verdict,
  contacts nobody and secures no labeller;
  B67 rating-reassessment dry run computes no real
  rating, approves no B19 criteria and secures no
  labeller, real state tier 3.8 all eight legs named.
  Rating stays 3.8/5
  until the cohort beats fixed+sham or ≥20 eligible predictions
  resolve beating base-rate; synthetic tests never move it.

## Still blocked / owner decisions (unchanged by deploy)
1. Deploy go itself: explicit go naming the exact successor commit
   `<SUCCESSOR-COMMIT — integrator fills>` once filled —
   silence is not a go, and a go naming only
   `a8dd84b`/`ceee14e`/`9237c01`/`39251db`/`a6a8155`/`363841e`/`31cb216`/`f4a810a`/`206f766`/`aecc76c`/`b5af5f3`/`4e6a5ab`/`3612fb8`/`f4ff545`/`43a91a7`/`1acb18b`/`700d1ca`/`71b511e`/`966fdf9`/`63b8941`/`9780eac`/`5cd650b`/`e1c5bd8`/`3f641cd`/`78461ad`/`9454ad1`/`200bbeb`
   does not cover the successor. See the one-page checklist above.
2. A59 browser download approval, if Tyson wants a real-browser
   due-queue pass before deploy rather than accepting A61 no-browser
   verification + live step-6 check.
3. A6 legacy React #418 routes + duplicate `.html` vs `/` route pairs
   (A46 decision pack; A94 pins them in the release gate — any
   delete/redirect/canonicalize needs the decision plus pin updates
   in the same change).
4. A7 external ledger anchoring (B25 decision pack + manifest
   generator ready; **no anchoring performed** — method choice and the
   anchoring act itself are Tyson's to authorize).
5. A8 physical-device UAT (phone/Chrome/Edge, screen reader).
6. B6 independent labellers/adjudicator (B17 runbook ready, nobody
   contacted; route and pay-or-not are Tyson's).
7. B19 pre-registration approval before any replication intake.
8. B33/B34 S1/S3/S4 + Mission003 seed-scoring decisions (one owner line:
   EXCLUDE / PROSPECTIVE / FIXED-0.50; recommendation EXCLUDE;
   no decision recorded = exclusion by fail-closed refusal;
   Mission003 same defect needs its own decision — B34 accounting
   complete, decision open before 2028-02-29, recommend EXCLUDE
   not decided). Deploy does not decide or record it.
9. CE prior/base-rate methodology.
10. Pages vs Netlify hosting (deploy procedure above assumes Pages /
   gh-pages mirror).
11. B37 comparator-sidecar decision for the 5
    `comparator-default-050-undocumented` records (checklist item 9;
    recommend A exclude; B38 priced gate20 buffer 1, B39 restored
    gate20 buffer 8 / gate50 buffer 14 under Option A, first
    flagged deadline 2027-01-18T15:00:00Z (B44: strictly before
    each deadline; January due 11 = 7 documented + 3 flagged +
    0 seeds + 1 source-ineligible, gate-countable today 7, first
    gate deadline 2027-01-06, resolved N=0); no decision = fail-closed
    non-countable, B36 remains `ok:false`, no real sidecar built,
    records unedited).
12. DS-08 queue 66 pending (60 at A88's 2026-12-28 read-only
    run, 66 after the 2026-12-28 scan; cohort 51/60 until the
    09:35 logger): expiry cannot clear it (A66/A88
    protected 57/60 at queue 60, expiry candidates 0) — A88's
    four owner options (checklist item 8) or an owner
    expiry-policy change; the A88 packet is counts-only, no write
    mode, and applying A66 flags to the real queue is itself an
    owner-visible data change.
13. A92 orphan prune (checklist item 10): 8 pinned unreferenced
    files, 894,535 B, ship as-is; pruning the six media/icon files
    (584,812 B) needs Tyson's explicit approval naming the files,
    with pins/budgets/doc updated in the same change. Nothing was
    deleted, moved, or relinked by A92/A93/A94/B44/A95/A96/B45/A97/A98/B46/A99/A100/B47/A101/A102/B48/A103/A104/B49/A105/A106/B50/A107/A108/B51/A109/A110/B52/A111/A112/B53/A113/A114/B54/A115/A116/B55/A117/A118/B56/A119/A120/B57/A121/A122/B58/A123/A124/B59/A125/A126/B60/A127.
14. B43 real cohort sealing (checklist item 11): synthetic dry run
    only — real sealing still needs cohort 60, blind extension
    check, owner extension decision if triggered, two independent
    labellers plus a distinct adjudicator (item 6 above). B43
    seals nothing real and cannot move Gate B or the rating.
15. B45 calibration methodology approval (checklist item 12):
    synthetic dry run only — real scoring still needs Tyson's
    methodology approval and actual resolved records
    (resolved N=0); B45 scores nothing real and cannot move
    Gate B or the rating.
16. A98 structured data / hreflang (checklist item 13): current
    state pinned in the release gate (1 JSON-LD block, 0 hreflang,
    6 robots metas); adding schema or hreflang alternates is a
    separate approved change with CSP/pin updates together.
    Deploy adds neither.
17. B46 January real executed checks (checklist item 14):
    synthetic rehearsal only — real checks still execute only
    at/after each deadline, B37 flagged accounting and B19
    methodology approval unchanged; B46 resolves and scores
    nothing real and cannot move Gate B or the rating.
18. A100 HTML structure gate (checklist item 15): current
    state pinned in the release gate (3350 elements, 2 forms,
    0 iframes, 685 interactive, known-legacy pin set empty);
    static tokenizer only, JS-built DOM invisible, browser
    parsing/layout unverified. Deploy changes no page.
19. B47 February–March real executed checks (checklist
    item 16): readiness only — Feb+Mar due 26, gate-countable
    today 21, real checks still execute only at/after each
    deadline, B37/seed decision clocks and B19 methodology
    approval unchanged; B47 resolves and scores nothing and
    cannot move Gate B or the rating.
20. A102 CSS gate (checklist item 17): current state pinned
    in the release gate (11 files, 0 inline style blocks,
    1844 blocks, 77 `url()` refs all local/resolving,
    0 `@import`/`@charset`, compiled known-legacy pin empty);
    static tokenizer only, JS-injected CSS invisible,
    cascade/computed-style/browser rendering unverified.
    Deploy changes no stylesheet.
21. B48 April–June real executed checks (checklist
    item 18): readiness only — Apr 6 / May 13 / Jun 17 = 36
    documented gate-countable, Option A cumulative Jan–Jun
    supply 64, gate20 buffer 8, gate50 buffer 14, real checks
    still execute only at/after each deadline and B19
    methodology approval unchanged; B48 resolves and scores
    nothing and cannot move Gate B or the rating.
22. A104 JSON/data gate (checklist item 19): current state
    pinned in the release gate (3 known JSON files, 315,778
    bytes, signals schemaVersion 2 / 3 records, status-log
    14 entries, seed twin exact, known-legacy pin empty);
    static shape only, shape is not truth, URL liveness never
    fetched. Deploy changes no data file.
23. B49 unified operations calendar (checklist item 20):
    readiness only — partition 74 = 64 + 5 + 4 + 1, Option A
    cumulative 7/17/28/34/47/64, gate20 buffer 8, gate50
    buffer 14, busiest due days 2027-03-17 (5) and
    2027-06-30 (7), real checks still execute only at/after
    each deadline and B19 methodology approval unchanged;
    B49 resolves and scores nothing and cannot move Gate B
    or the rating.
24. A106 JPEG trailing-padding trim (checklist item 21):
    current media state pinned in the release gate (32 files,
    3,556,366 bytes, dimensions parsed 32/32, two JPEGs with
    6,612 bytes pinned space padding after EOI); static
    header/structure only, pixel data never decoded, rendering
    unverified. Deploy trims nothing.
25. B50 cohort completion trigger (checklist item 22):
    counts-only readiness — cohort 51/60, earliest bound
    2026-12-29, unconditional latest unbounded, stop-at-60
    unconditional, blind check + hash-bound owner authorization
    for any extension, sealing does not clear DS-08; B50
    intakes, labels and seals nothing real and cannot move
    Gate B or the rating.
26. A108 missing-final-newline pins (checklist item 23):
    current text-encoding state pinned in the release gate
    (112 text files, 4,066,778 bytes, all valid UTF-8, 44
    binary excluded, missing-final-newline x18 known-legacy
    exact); byte-level checks only, mojibake/declared-charset
    pass, rendering unverified, compiled files never
    hand-edited. Deploy fixes no file.
27. B51 Gate B cross-check (checklist item 24): counts-only
    consistency — partition 74 = 64 + 5 + 4 + 1, eligible 73,
    resolved N=0, cohort 51/60, queue 60, separate ledgers
    never summed, Gate B FAIL/BLOCKED with 7 named blockers,
    all-clear synthetic earns only COUNTS-CONSISTENT-ONLY;
    B51 resolves, labels and scores nothing real and cannot
    move Gate B or the rating.
28. A110 script-loading gate (checklist item 25): current
    state pinned in the release gate (21 pages, 98 scripts,
    83 local / 0 external, hints 45, CSP hashes 15,
    render-blocking-head-script x7 compiled known-legacy
    exact); static markup only, JS-injected scripts/hints
    invisible, runtime load timing unverified, compiled
    files never hand-edited. Deploy changes no page.
29. B52 owner-decision ledger (checklist item 26):
    counts/metadata consistency — 14 items, 11 owner-only /
    0 agent-unblocked / 3 time-bound, 14 open / 0 decided,
    next deadline B37 strictly before 2027-01-18T15:00:00Z,
    bounds not forecasts, verdict BLOCKED, all-clear
    synthetic earns only COUNTS-CONSISTENT-ONLY; B52
    decides, resolves, labels and scores nothing real and
    cannot move Gate A, Gate B or the rating.
30. A112 JS syntax gate (checklist item 27): current
    state pinned in the release gate (63 JS files,
    2,347,843 bytes, 53 classic / 10 module expected,
    20 specifiers local/resolved, known-legacy pin
    empty); parse-only static checks, code never
    executed, runtime/browser behaviour unverified,
    compiled files never hand-edited. Deploy changes
    no script.
31. B53 independent reproduction (checklist item 28):
    synthetic dry run only — real reproduction still
    needs a sealed cohort, resolved records and an
    independent reviewer; best verdict
    SYNTHETIC-ARITHMETIC-MATCH-ONLY, never VERIFIED or
    a B7 pass; B7 stays BLOCKED, resolved N=0, and B53
    cannot move Gate B or the rating.
32. A114 PWA manifest gate (checklist item 29): current
    state pinned in the release gate (manifest files 0,
    links 0, absence pinned 1, CSP manifest-src 'none'
    21/21, icon links 36, theme-color 12 metas / 2
    values, apple-meta-without-icon x7 compiled
    known-legacy exact); static only, no browser ran,
    site not installable as a PWA today, physical
    installability unverified, compiled files never
    hand-edited. Deploy adds no manifest.
33. B54 three-role decorrelation (checklist item 30):
    synthetic dry run only — real measurement still
    needs sealed stage outcomes and secured human
    labellers; best verdict SYNTHETIC-ONLY, never
    VERIFIED or established independence; same-family/
    mirror caps keep independent:false, resolved N=0,
    and B54 cannot move Gate B or the rating.
34. A116 font-loading gate (checklist item 31): current
    state pinned in the release gate (21 pages, 11 CSS
    files, 47 stylesheet links, 71 `@font-face` rules,
    23 woff2 files 684,212 bytes, 88 stacks generic-backed,
    known-legacy pin empty); static only, no fetch,
    rendering/swap/physical unverified, compiled files
    never hand-edited. Deploy changes no font.
35. B55 learning-experiment dry run (checklist item 32):
    synthetic dry run only — a real experiment still
    needs a real candidate, sealed held-out cases with
    independent labels, owner-approved bars and external
    anchoring before results; best verdict SYNTHETIC-ONLY,
    never VERIFIED or demonstrated learning; resolved
    N=0, and B55 cannot move Gate B or the rating.
36. A118 storage-key gate (checklist item 33): current
    state pinned in the release gate (63 JS files,
    27 modules with storage, local sites 94, session 6,
    injected 65, cache 10, distinct keys local 32 /
    session 1 / cache 2 / compiled 1, key refs 227,
    direct-write 23, known-legacy pinned 2); static
    only, no storage read, runtime/physical
    unverified, compiled files never hand-edited.
    Deploy changes no script.
37. B56 resolution-check runbook (checklist item 34):
    runbook + synthetic dry run only — real checks
    still execute only at/after each deadline/checkAt
    against the locked source, B37/seed decision
    clocks and B19 methodology approval unchanged,
    missed checks OVERDUE never auto-resolved; best
    verdict SYNTHETIC-ONLY, never VERIFIED or a real
    resolution; resolved N=0, and B56 cannot move
    Gate B or the rating.
38. A120 network-surface gate (checklist item 35): current
    state pinned in the release gate (63 JS files,
    6 modules with API surface, API sites 15,
    targets same-origin 5 dynamic 2, URL literals
    95, origins 21 with 6 allowlisted drift-checked,
    credential URLs 0, known-legacy pinned 0);
    static only, nothing fetched, runtime/physical
    unverified, compiled files never hand-edited.
    Deploy changes no script.
39. B57 source-capture validator (checklist item 36):
    validator + synthetic dry run only — real checks
    still execute only at/after each deadline/checkAt
    with canonical URL/locator/passage-hash/timing/
    checker-separation binding, B37/seed decision
    clocks and B19 methodology approval unchanged,
    completeness is not truth; best verdict
    SYNTHETIC-ONLY, never VERIFIED or a real
    resolution; resolved N=0, and B57 cannot move
    Gate B or the rating.
40. A122 form-input gate (checklist item 37): current
    state pinned in the release gate (21 pages, forms 2,
    inputs 65, selects 12/50 options, textareas 17,
    buttons 97, labels 91, controls 94, required 3,
    autocomplete 18, pattern 0, known-legacy pinned 0);
    static only, no DOM built, runtime validity/
    submission/autofill/physical unverified, ignored
    autocomplete attributes noted not changed, compiled
    files never hand-edited. Deploy changes no page.
41. B58 checker independence validator (checklist
    item 38): validator + synthetic dry run only — real
    checks still execute only at/after each
    deadline/checkAt with an outcome-blind, hash-bound
    attestation paired to an accepted B57 packet,
    whether the standard is required and who the real
    identities are remain owner decisions, identity/
    declaration/timing claims self-asserted; best
    verdict SYNTHETIC-ONLY, never VERIFIED or proven
    independence; resolved N=0, and B58 cannot move
    Gate B or the rating.
42. A124 attribute-applicability gate (checklist
    item 39): current state pinned in the release
    gate (21 pages, elements 3199, attributes 4182,
    checked 2122, inapplicable 6 pinned known-legacy
    marker-scoped, unknown 0, compiled legacy clean);
    static only, no DOM built, runtime/physical
    unverified, compiled files never hand-edited.
    Deploy changes no page.
43. B59 resolution adjudication validator (checklist
    item 40): validator + synthetic dry run only —
    real checks still execute only at/after each
    deadline/checkAt, whether dual-checking is
    required and who the real checkers/adjudicator
    are remain owner decisions, agreement is not
    truth and identity/blindness declarations are
    self-asserted; best verdict SYNTHETIC-ONLY,
    never VERIFIED or a real resolution; resolved
    N=0, and B59 cannot move Gate B or the rating.
44. A126 ARIA semantics gate (checklist
    item 41): current state pinned in the release
    gate (21 pages, elements 3199, aria attributes
    262, role attributes 35, references 70 dangling
    8, 16 defects pinned known-legacy marker-scoped);
    static only, no DOM built, screen-reader/runtime/
    physical unverified, compiled files never
    hand-edited. Deploy changes no page.
45. B60 resolution appeal/correction validator
    (checklist item 42): validator + synthetic dry
    run only — real checks still execute only
    at/after each deadline/checkAt and seal under
    B59 first, whether appeals exist, who has
    standing, the window length and who the real
    reviewer is remain owner decisions, uphold is
    not truth and identity/declaration claims are
    self-asserted; best verdict SYNTHETIC-ONLY,
    never VERIFIED or a real correction; resolved
    N=0, and B60 cannot move Gate B or the rating.
46. A128 table semantics gate (checklist
    item 43): current state pinned in the release
    gate (21 pages, elements 3199, 2 data tables,
    13 rows, 55 cells 18 header, 8 defects pinned
    known-legacy marker-scoped on disclosure.html);
    static only, no DOM built, screen-reader/runtime/
    physical unverified, compiled files never
    hand-edited. Deploy changes no page.
47. B61 cohort arm-execution dry run
    (checklist item 44): validator + synthetic dry
    run only — the real arm run still waits for
    cohort 60, sealed labels, adjudication and B19
    methodology approval, and who the real labellers,
    adjudicator, runner and scorer are remains an
    owner decision; best verdict SYNTHETIC-ONLY,
    never VERIFIED or demonstrated learning; cohort
    51/60, resolved N=0, and B61 cannot move Gate B
    or the rating.
48. A130 focus semantics gate (checklist
    item 45): current state pinned in the release
    gate (21 pages, elements 3199, tabindex 7 all -1,
    tabbable 556, skip links 12, 7 defects pinned
    known-legacy marker-scoped on the compiled
    directory pages); static only, no DOM built,
    keyboard/screen-reader/runtime/physical
    unverified, compiled files never hand-edited.
    Deploy changes no page.
49. B62 resolution reporting dry run
    (checklist item 46): validator + synthetic dry
    run only — a real self-score still waits for
    executed resolutions, B19 methodology approval
    and external anchoring of the pre-declaration,
    and who executes and checks the real resolutions
    remains an owner decision; best verdict
    SYNTHETIC-ONLY, never VERIFIED or a published
    self-score; cohort 51/60, resolved N=0, and B62
    cannot move Gate B or the rating.
50. A132 list semantics gate (checklist
    item 47): current state pinned in the release
    gate (21 pages, elements 3199, 23 lists, 78
    items, 1 defect pinned known-legacy
    marker-scoped on the research page); static
    only, no DOM built, screen-reader/runtime/
    physical unverified, compiled files never
    hand-edited. Deploy changes no page.
51. B63 labeller distribution dry run
    (checklist item 48): validator + synthetic dry
    run only — real distribution still waits for
    cohort 60 sealed, secured independent
    labellers plus a distinct adjudicator
    (route/pay owner decision), B19 methodology
    approval and external anchoring of the
    manifest; best verdict SYNTHETIC-ONLY, never
    VERIFIED or labellers secured; cohort 51/60,
    queue 60, resolved N=0, and B63 cannot move
    Gate B or the rating.
52. A134 disclosure/dialog semantics gate (checklist
    item 49): current state pinned in the release
    gate (21 pages, elements 3199, 12 details, 12
    summaries, 1 dialog, 1 defect pinned known-legacy
    marker-scoped on the research page); static
    only, no DOM built, screen-reader/runtime/
    physical unverified, compiled files never
    hand-edited. Deploy changes no page.
53. B64 labeller return dry run
    (checklist item 50): validator + synthetic dry
    run only — real label return still waits for
    cohort 60 sealed, secured independent
    labellers plus a distinct adjudicator
    (route/pay owner decision; real labellers
    still unsecured, nobody contacted), B19
    methodology approval and external anchoring of
    the manifest; best verdict SYNTHETIC-ONLY, never
    VERIFIED or labellers secured; cohort 51/60,
    queue 60, resolved N=0, and B64 cannot move
    Gate B or the rating.
54. A136 SVG semantics gate (checklist
    item 51): current state pinned in the release
    gate (21 pages, elements 3199, 49 svg roots,
    151 svg elements all decorative aria-hidden,
    0 defects, 0 known-legacy pins); static
    only, no DOM built, screen-reader/runtime/
    physical unverified, compiled files never
    hand-edited. Deploy changes no page.
55. B65 Gate B verdict dry run
    (checklist item 52): validator + synthetic dry
    run only — a real verdict still waits for
    cohort 60 sealed with arm results, secured
    independent labellers plus adjudicator and
    reviewer (route/pay owner decision; real
    labellers still unsecured, nobody contacted),
    resolved predictions at gate50, B19 bar
    approval and external anchoring; best verdict
    SYNTHETIC-ALL-LEGS-MET, never VERIFIED or a
    Gate B pass; cohort 51/60, queue 60, resolved
    N=0, real state FAIL/BLOCKED all five legs
    named, and B65 cannot move Gate B or the
    rating.
56. A138 landmark/navigation semantics gate (checklist
    item 53): current state pinned in the release
    gate (21 pages, elements 3199, 135 visible
    landmarks, 75 named / 60 unnamed, 10 defects
    pinned known-legacy marker-scoped: 7 compiled
    skip-target-not-main + 3 research landmark-empty);
    static only, no DOM built, screen-reader/runtime/
    physical unverified, compiled files never
    hand-edited. Deploy changes no page.
57. B66 Gate A verdict dry run
    (checklist item 54): validator + synthetic dry
    run only — a real verdict still waits for sealed
    evidence hashes and the six owner decisions
    (A6/A7/A8/A59/remote-confirm/deploy go naming the
    exact successor; silence is not a go); best
    verdict SYNTHETIC-ALL-LEGS-MET, never VERIFIED, a
    Gate A pass or deploy authorization; cohort
    51/60, queue 60, resolved N=0, real state
    CONDITIONAL FAIL all eleven legs blocked and
    named, and B66 cannot move Gate A or the rating.
58. A140 link-text semantics gate (checklist
    item 55): current state pinned in the release
    gate (21 pages, elements 3199, 379 anchors all
    named, 124 target=_blank 16 warned, 137 defects
    pinned known-legacy marker-scoped:
    target-blank-without-warning x108 +
    duplicate-link-name-different-href x26 +
    label-in-name-mismatch x3); static only, no DOM
    built, screen-reader/voice-control/runtime/
    physical unverified, compiled files never
    hand-edited. Deploy changes no page.
59. B67 rating-reassessment dry run
    (checklist item 56): validator + synthetic dry
    run only — a real reassessment still waits for
    the 4.0 evidence and every B19 G2-G7 leg, and
    B19 criteria are proposed, not owner-approved,
    until Tyson approves them; best tier
    4.5-proposed-synthetic, never VERIFIED, a plain
    4.5, a Gate B pass or a rating change; cohort
    51/60, queue 60, resolved N=0, real state tier
    3.8 all eight legs blocked and named, and B67
    cannot move Gate B or the rating.
60. A142 text-semantics gate (checklist
    item 57): current state pinned in the release
    gate (21 pages, elements 3199, 82 em/strong, 20
    b/i/u/s/small, 13 code, 1 blockquote, 1 q, 8 wbr,
    html lang 21/21, 0 defects, 0 known-legacy pins);
    static only, no DOM built, screen-reader/runtime/
    physical unverified, compiled files never
    hand-edited. Deploy changes no page.
61. B68 competitive-benchmark dry run
    (checklist item 58): validator + synthetic dry
    run only — a real head-to-head still waits for a
    pre-registered task set/rubric, secured
    independent scorers plus adjudicator, external
    anchoring and every comparator actually running;
    best verdict SYNTHETIC-ONLY, never VERIFIED,
    proven superiority, a Gate B pass or a rating
    change; cohort 51/60, queue 66, resolved N=0,
    real state BLOCKED no head-to-head, labellers
    0/2, and B68 cannot move Gate B or the rating.
Gate B evidence remains time-bound (cohort 51/60 → 60, prediction
resolutions Jan–Jun 2027, N=0 until executed checks run).

## RSI Step 1 addendum (2026-12-28, NOT deployed)

RSI Step 1 (honesty/reliability) landed on branch
`rsi/step1-honesty-reliability-2026-12-28` after the A143 prep
above: supplied-label verdict demotion and storage hardening
(corrupt!=empty, CAS writers, quarantine, backup closure) in
aci/learning/console/native-store/atomic-store/intelligence/
learning-experiment/native-intelligence, `atomic-store.js` now
loaded on home, and `site/sw.js` `CACHE_VERSION` is now
`rsi1-v1` (the historical A90 entry above, `a57-v1` -> `a90-v1`,
stands as written). Asset total re-pinned 7,368,351 ->
7,452,278 bytes (156 files, zero headroom); storage-key,
KNOWN_STORES (30 -> 31) and A45 page-weight pins re-measured
with the reasons recorded in their docs/tests. Nothing here is
deployed or published; production `main`/`gh-pages` are
untouched, the successor-commit placeholder above is still
unfilled, and the go/no-go gate above still governs: a go must
name the exact successor commit after re-prep, silence is not a
go, rating stays 3.8/5, Gate A CONDITIONAL FAIL and Gate B
FAIL/BLOCKED are unchanged by this addendum.

## Step 1 reconciliation addendum (2026-12-28, NOT deployed)

Step 1 recon A/B/C merged on `step1/reconciled-2026-12-28`
(Native Store UI + ACI runCycle surfacing, stewardship
quarantine predicate + legacy experiment demotion, writer-lease
wiring) plus integrator follow-ups (intelligence cycle verdict,
revertStrategy persist surfacing, ACI `.corrupt` backup
discovery): `site/sw.js` `CACHE_VERSION` is now
`rsi1-v2` (the RSI Step 1 addendum above, `rsi1-v1`, stands as
written). Asset total re-pinned 7,452,278 -> 7,473,943 bytes
(156 files, zero headroom); KNOWN_STORES 31 -> 32 and storage-key
pins re-measured. Nothing here is deployed or published;
production `main`/`gh-pages` are untouched, the go/no-go gate
above still governs, rating stays 3.8/5, Gate A CONDITIONAL
FAIL and Gate B FAIL/BLOCKED are unchanged by this addendum.

## Adversarial-review caps addendum (2026-12-28, NOT deployed)

Fake-verified paths capped on `step1/reconciled-2026-12-28`: ACI
lessons are never held-out validated from caller/stored booleans
(no held-out producer with provenance exists; fabricated lessons
cannot escalate), native-intelligence acceptance criteria resting
on caller booleans report callerAsserted/unverified with
pass:false (pillarComplete stays false), and resilience
caller-supplied validation cases cap at candidate/unverified
(stage stays proposed; approval/application unreachable from
caller cases). `site/sw.js` `CACHE_VERSION` is now
`rsi1-v3`; asset total re-pinned 7,473,943 -> 7,478,179 bytes
(zero headroom); SHA256SUMS re-pinned for aci.js/resilience.js.
Nothing here is deployed or published; production
`main`/`gh-pages` are untouched, rating stays 3.8/5, Gate A
CONDITIONAL FAIL and Gate B FAIL/BLOCKED are unchanged.

## Step 2 Lesson Loop v1 addendum (2026-12-28, NOT deployed)

Lesson Loop v1 landed on branch
`step2/lesson-loop-v1-2026-12-28` from the Step 1 reconciled base
`643374c`: CLR operational loop (episode capture -> candidate
lesson -> retrieval -> application -> outcome -> evaluation ->
retain/revise/quarantine/reject) inside the existing resilience
authority, hardened CLR writer (CAS/lease/merge, fail-closed pin,
numbered byte-exact quarantine, persist failure surfaced, no
write-on-render), seedHistorical demotion bug fixed, candidate
lessons advisory only and never prevention-driving, ACI policy
cap untouched. `site/sw.js` `CACHE_VERSION` is now
`step2-v1` (the adversarial-review caps addendum above, `rsi1-v3`,
stands as written); asset total re-pinned 7,478,179 -> 7,539,499
bytes (156 files, zero headroom); KNOWN_STORES 32 -> 34 (CLR
ledger/pin `.corrupt` static slots, +198 numbered slots);
storage-key, A45 page-weight and precache pins re-measured with
reasons recorded in their docs/tests; SHA256SUMS re-pinned for
resilience.js. Experiment harness is synthetic mechanism only
(baseline/sham/lesson arms); no lesson effect, learning, or rating
change is claimed. Nothing here is deployed or published;
production `main`/`gh-pages` are untouched, the go/no-go gate
above still governs, rating stays 3.8/5, Gate A CONDITIONAL FAIL
and Gate B FAIL/BLOCKED are unchanged by this addendum.

## Step 2 review-blocker fixes addendum (2026-12-28, NOT deployed)

Independent review blockers fixed on
`step2/lesson-loop-v1-2026-12-28`: rival writes are exact-pin
validated and must extend the baseline head (absent/shorter/
forked/pin-mismatched rival fails closed with no rewrite,
bytes quarantined); the pin binds length/head/lessons digest
exactly at load (longer or lesson-wiped state refused; new
pins also carry the episodes digest, legacy pins load);
independently-observed evidence requires an internal
mechanism token (public caller strings and import downgrade
to caller-asserted, declared provenance preserved; the public
synthetic token labels synthetic/simulated only); owner
quarantine/reject is sticky against re-evaluation (only owner
revise supersedes); candidate text is withheld without
`includeCandidates`; rollback quarantine surfacing names the
pin copy. The experiment harness uses observed facts only
(no ground-truth retry, unexpired rival lease never deleted,
sham provenance honestly constructed, escalated-unrecovered
recorded as failure) and `lessonEffectDemonstrated` now
requires every pre-registered gate including diagnosis,
retry-appropriateness and no-fault. Honest smoke drop
preserved: B handled 60/60, A/C 6/60, B recovered 18/35
(lease-held cases diagnose + escalate, never recover), so
the recovery gate fails and no lesson effect is demonstrated
on smoke. `site/sw.js` `CACHE_VERSION` is now
`step2-v2` (the Step 2 addendum above, `step2-v1`, stands as
written); asset total re-pinned 7,539,499 -> 7,549,116 bytes
(156 files, zero headroom); SHA256SUMS re-pinned for
resilience.js. Nothing here is deployed or published;
production `main`/`gh-pages` are untouched, the go/no-go gate
above still governs, rating stays 3.8/5, Gate A CONDITIONAL
FAIL and Gate B FAIL/BLOCKED are unchanged by this addendum.

## Step 2 final-verification fixes addendum (2026-12-28, NOT deployed)

Independently confirmed defects fixed on
`step2/lesson-loop-v1-2026-12-28`: bare synthetic/simulated
evidence strings downgrade to caller-asserted (token-only
honour, public synthetic token refuses mechanism sources,
import downgrades all token classes); evaluation requires
>= 3 decisive applications (single failure returns
insufficient-evidence, never auto-quarantines; owner
quarantine sticky unchanged); application idempotency keys /
exact-content dedupe, one failure episode per identical
persist retry, import dedupe of support/applications; ghost
support and orphan applications demoted/dropped with
`importReport` disclosure; invalid/far-future episode and
application timestamps refused/disclosed, never rewritten;
redundant CLR sentinel key detects ledger+pin loss
(`sentinel-loss`, fail closed) while whole-medium clear of
every key remains indistinguishable from first run and is
disclosed as ambiguous, never claimed detected. Hook records
only performed actions with a per-operation idempotency key
and surfaces pin/sentinel-absent loads; isDirty no longer
false-positives after load; own-export re-import passes via
canonical pinned comparison. Honest harness smoke preserved:
B handled 60/60, A/C 6/60, B recovered 18/35,
`lessonEffectDemonstrated` false. `site/sw.js`
`CACHE_VERSION` is now
`step2-v3` (the addenda above stand as written); asset total
re-pinned 7,549,116 -> 7,571,966 bytes (156 files, zero
headroom); KNOWN_STORES 34 -> 36; SHA256SUMS re-pinned for
resilience.js. Nothing here is deployed or published;
production `main`/`gh-pages` are untouched, the go/no-go gate
above still governs, rating stays 3.8/5, Gate A CONDITIONAL
FAIL and Gate B FAIL/BLOCKED are unchanged by this addendum.

## Step 2 P1/P2/P3 blocking-defect fixes addendum (2026-12-28, NOT deployed)

Agent2 code-traced defects fixed on
`step2/lesson-loop-v1-2026-12-28`: Intelligence outcome marking
fails closed when ACI is absent, a capture/retract/runCycle
method is missing, or a persist verdict is undefined (warning
same-interaction, CLR failure-episode path, never a success
application; behavioural vm/DOM-stub tests click the real
outcome buttons, three absent-ACI markings cannot manufacture
retained); CLR retention is recomputed on import/merge
independent of the removable failureClass field (orphan
candidates keep no applications/retained, claimed retained
survives only on canonical consistency-checked applications
meeting the retain criteria with resolving support,
inconsistent success/outcome pairs rejected and counted,
support required at application/evaluation for candidates,
historical loop fields stripped and approval bound to the
exact approval-event shape beyond its title); valid supplied
application timestamps are preserved exactly, occurredAt/
candidateValidation drops and full import counts are disclosed
in `importReport`, and sentinel quarantine key/error plus
`emptyAmbiguous` surface in the hook and CLR panel. Experiment
thresholds/results unchanged (honest smoke preserved: B handled
60/60, A/C 6/60, B recovered 18/35,
`lessonEffectDemonstrated` false). `site/sw.js`
`CACHE_VERSION` is now
`step2-v4` (the addenda above stand as written); asset total
re-pinned 7,571,966 -> 7,590,920 bytes (156 files, zero
headroom); SHA256SUMS re-pinned for resilience.js. Nothing here
is deployed or published; production `main`/`gh-pages` are
untouched, the go/no-go gate above still governs, rating stays
3.8/5, Gate A CONDITIONAL FAIL and Gate B FAIL/BLOCKED are
unchanged by this addendum.
