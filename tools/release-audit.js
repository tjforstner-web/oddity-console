"use strict";
/* ApexVoidX A62: release-candidate integrity audit (read-only).
 *
 * One deterministic, offline, pure-Node pass over the branch tree
 * that fails closed (named findings, nonzero exit) on any of:
 *   sha256sums     SHA256SUMS parses strictly; every entry exists
 *                  inside the tree and matches its pinned hash.
 *   sw-precache    site/sw.js PRECACHE exactly matches the shell
 *                  pages' referenced local assets plus the local
 *                  JSON files those pages' scripts fetch by literal
 *                  (no missing, no stale, no duplicates, all exist).
 *   csp            every site HTML page carries exactly one
 *                  Content-Security-Policy meta, with no
 *                  'unsafe-inline' / 'unsafe-eval'.
 *   inline-handler no on* event-handler attributes in site HTML
 *                  markup.
 *   external-link  A86: every target=_blank anchor carries rel
 *                  tokens noopener AND noreferrer (token-exact,
 *                  first attribute wins as in browsers, entity-
 *                  decoded); hrefs with javascript:/data:/
 *                  vbscript: schemes are findings (scheme check
 *                  normalizes entities, leading C0/space, and
 *                  tab/newline inside the scheme, as URL parsers
 *                  do; javascript:/vbscript: in src too, data:
 *                  in src stays out of scope — A49 pins stricter).
 *                  Protocol-relative href/src (//host, incl.
 *                  backslash forms) are classified external,
 *                  counted in the summary, and never resolved
 *                  internally or fetched; they are not findings
 *                  (the deployed page is https, so they inherit
 *                  https — see docs/external-link-audit-a86.md).
 *                  Findings name the class only, never the href
 *                  value (a query string could carry a secret).
 *   eval-sink      no eval / Function constructor / string-timer /
 *                  document.write / innerHTML-style sinks in
 *                  hand-written (source) site JS. Compiled hashed
 *                  bundles in site/assets/ are build output with no
 *                  source in this repo; they are never hand-edited
 *                  and their sink counts stay pinned by A49, so
 *                  they are out of scope here (same classification
 *                  as tests/a49-security.test.js).
 *   signals        public site/data/intelligence-signals.json holds
 *                  exactly sig-001..sig-003, each published:true.
 *   barrow         zero Barrow references (text or filename) in site/.
 *   grader-hash    site/assets/grader.js SHA-256 equals the frozen
 *                  pin recorded below; the actual hash is always
 *                  reported so a release record can quote it.
 *   secret         no secret-shaped strings and no secret filenames
 *                  under site/. Findings name the pattern class and
 *                  path only, never the matched value. Known fake
 *                  test fixtures live outside site/ (tests/) and are
 *                  out of scope by construction: only site/ is
 *                  scanned, so a fixture can never mask a real leak
 *                  in the shipped tree, and no allowlist entry can
 *                  silently exempt shipped bytes.
 *   sitemap        every sitemap.xml loc is under the canonical
 *                  base, unique, and resolves to a file in site/.
 *                  A94: locs must use directory form (trailing
 *                  slash, never .html, no query/fragment, no
 *                  duplicate resolved target); every indexable
 *                  page (hand-written or compiled legacy) is
 *                  sitemap-listed or in the pinned-exclusion set
 *                  below with its reason, and a pinned page that
 *                  becomes listed, or whose indexable/noindex
 *                  classification changes, is a stale-pin finding
 *                  so the set cannot drift silently either way.
 *                  A noindex page listed in the sitemap is a
 *                  contradiction finding. The six A6 duplicate
 *                  routes (faq/ vs faq.html etc.) are pinned in
 *                  their current state: sitemap lists the
 *                  directory form, the .html twins are pinned
 *                  exclusions, and resolving A6 stays an owner
 *                  decision — this audit neither fixes routes
 *                  nor hand-edits compiled pages.
 *   robots         A94: site/robots.txt exists and carries
 *                  exactly one Sitemap directive, exactly the
 *                  canonical sitemap URL; a `Disallow: /` under
 *                  User-agent: * contradicting the sitemap is a
 *                  finding. Findings carry counts/classes only,
 *                  never the directive value.
 *   canonical      A94: where a page carries rel=canonical it
 *                  carries exactly one, absolute under the
 *                  canonical base in sitemap (directory) form,
 *                  no query/fragment, resolving to a file in
 *                  site/, present verbatim in the sitemap, and
 *                  either self-referential or the one pinned
 *                  consolidation (scanner moved stub -> home).
 *                  An unpinned cross-page canonical is a finding,
 *                  so A6 cannot be resolved by stealth. The href
 *                  value is never echoed (a query could carry a
 *                  secret). Absence of a canonical is not a
 *                  finding ("where present" scope); the real
 *                  tree's exact canonical set is pinned in
 *                  tests/a94-sitemap-canonical-audit.test.js.
 *   meta-social    A96: title / meta description / Open Graph /
 *                  Twitter card consistency over every site HTML
 *                  page. Exactly one non-empty <title> per page;
 *                  a meta description present and non-empty on
 *                  every indexable page (the one noindex
 *                  exception, the scanner moved stub, is pinned
 *                  below; an unpinned noindex page without a
 *                  description fails closed); at most one
 *                  description. Where any og:* tag exists,
 *                  og:title + og:description + og:type are
 *                  all-or-none, each exactly once and non-empty
 *                  (the seven compiled legacy pages carry
 *                  og:title only — pinned exactly below, never
 *                  hand-edited; any other shape at those paths
 *                  is a stale-pin finding). Where any twitter:*
 *                  tag exists, or og tags exist, exactly one
 *                  non-empty twitter:card with a known card
 *                  value; twitter:title/description at most
 *                  once. Duplicate (entity-decoded, whitespace-
 *                  collapsed, case-folded) titles or
 *                  descriptions across pages are findings,
 *                  except the one pinned known-legacy duplicate
 *                  group: the seven compiled pages share one
 *                  title and one description, pinned by exact
 *                  page set + normalized length, so growth,
 *                  shrinkage, or a value change fails, and
 *                  fixing all seven without updating the pin is
 *                  a stale-pin finding. Length sanity bounds
 *                  (normalized lengths): title-like fields
 *                  (title, og:title, twitter:title) 3-70 chars,
 *                  description-like fields (description,
 *                  og:description, twitter:description)
 *                  20-320 chars — truncation/emptiness sanity,
 *                  not an SEO prescription. Findings carry page
 *                  + rule + counts/lengths only, never meta
 *                  content values.
 *   structured-data
 *                  A98: JSON-LD + hreflang + robots-meta
 *                  consistency over every site HTML page.
 *                  JSON-LD script blocks (type application/
 *                  ld+json, parameters tolerated) must be closed,
 *                  non-empty, parse as JSON, and hold an object
 *                  or non-empty array of objects; the top level
 *                  carries a non-empty @context, and every node
 *                  (top-level, array item, or @graph item)
 *                  carries a non-empty @type string or array of
 *                  strings (a @graph container may omit @type
 *                  only when its @graph is a non-empty array of
 *                  typed nodes). Exact-duplicate blocks on one
 *                  page are findings. JSON-LD on a noindex page
 *                  is a finding unless pinned below (no page is
 *                  pinned at A98: the measured tree has one
 *                  block, on the indexable home page, and the
 *                  seven compiled legacy pages carry none, so
 *                  any block appearing there is a new-class
 *                  finding, never hand-edited around). Where
 *                  hreflang links exist (none at A98), each must
 *                  be rel=alternate with a well-formed BCP 47-
 *                  shaped value or x-default, unique per page,
 *                  with a fully-qualified https href; the set
 *                  must include a self-referential entry, must
 *                  not sit on a noindex page, and an alternate
 *                  resolving inside site/ must exist and link
 *                  back (reciprocity). Robots meta content
 *                  (generic and known bot-specific names) must
 *                  be non-empty, duplicate-free, contradiction-
 *                  free (index+noindex etc.), and drawn only
 *                  from the controlled vocabulary below
 *                  (parameterized max-* and unavailable_after forms
 *                  shape-checked). Findings carry page + rule +
 *                  counts only; JSON-LD, hreflang, href and
 *                  robots values are never echoed.
 *   internal-link  every local href/src in site HTML resolves to a
 *                  file in site/ (directory -> index.html,
 *                  extensionless -> <name>.html or <name>/index.html,
 *                  matching GitHub Pages serving; refs escaping
 *                  site/ or the /oddity-console/ base are findings).
 *   static-a11y    A87: every site HTML page passes the static
 *                  accessibility rules in tools/static-a11y-audit.js
 *                  (html lang, exactly one non-empty title, meta
 *                  viewport, img alt with explicit decorative
 *                  marker for empty alt, no duplicate ids, no
 *                  heading-level skips, labelled form controls,
 *                  named buttons). Findings carry page path +
 *                  rule name + counts only. The seven compiled
 *                  legacy SSR pages carry one pinned known-legacy
 *                  img-empty-alt each; any other count fails.
 *   html-structure A100: every site HTML page passes the
 *                  structure rules in
 *                  tools/html-structure-audit.js (exactly one
 *                  non-legacy doctype first; no duplicate
 *                  attributes; no unclosed/mismatched/stray
 *                  tags, honouring optional end tags and their
 *                  implied closes; no self-closing syntax on
 *                  non-void HTML elements; no interactive
 *                  content nested in <a>/<button>; no nested
 *                  form, invalid form method, or _blank form
 *                  target without noopener+noreferrer; iframe
 *                  title present; no second head/body; no
 *                  malformed or unterminated markup). Coverage
 *                  already owned elsewhere is not repeated:
 *                  duplicate ids/html lang are A87, dangerous
 *                  schemes/_blank anchors A86, and A49 remains
 *                  stricter on iframes (banned outright) and
 *                  form action (banned outright). Findings
 *                  carry page + rule + counts only, values
 *                  never echoed. The measured e1c5bd8 tree is
 *                  clean on all 21 pages including the seven
 *                  compiled legacy pages, so the known-legacy
 *                  pin set is empty and any defect there is a
 *                  new-class finding, never hand-edited around.
 *   css            A102: every CSS file under site/ and every
 *                  inline <style> block passes the CSS rules
 *                  in tools/css-audit.js (tokenizer-aware
 *                  brace/paren/bracket/comment/string
 *                  balance, empty rules, @charset/@import
 *                  position and duplication, url()/@import
 *                  target classification — external,
 *                  protocol-relative, data: and dangerous or
 *                  unknown schemes are findings because CSP
 *                  is 'self'-only — and local targets
 *                  resolving relative to the CSS file or
 *                  page). Findings carry path + rule + counts
 *                  only, values never echoed. A92 already
 *                  regex-extracts CSS refs for referenced-
 *                  marking and A49 bans @import outright in
 *                  shipped CSS (stricter, stays authority);
 *                  A102 is the tokenizer-confirmed gate
 *                  floor. The measured 5cd650b tree is clean:
 *                  11 CSS files including the two compiled
 *                  hashed bundles, 0 inline blocks, so the
 *                  known-legacy pin set is empty and any
 *                  defect in a compiled bundle is a new-class
 *                  finding, never hand-edited around.
 *   json-data      A104: public JSON/data audit over every
 *                  .json file under site/, rules in
 *                  tools/json-data-audit.js (strict RFC 8259
 *                  parse detecting duplicate keys, which
 *                  JSON.parse silently collapses;
 *                  non-finite numbers; lone surrogates;
 *                  unknown/new JSON files fail closed until
 *                  classified and pinned there; the three
 *                  known files' top-level shape and
 *                  schemaVersion/seed_version pins;
 *                  per-record field/type/shape checks
 *                  mirroring the shipped consumers; unique
 *                  ids in id-bearing arrays; the generated
 *                  research/data/seed.js twin carrying
 *                  exactly the seed.json payload). Findings
 *                  carry path + rule + counts only, values
 *                  never echoed. The `signals` check above
 *                  stays unweakened and overlaps on
 *                  published shape deliberately. A known
 *                  file absent from the tree is not a
 *                  json-data finding (fixtures; fetched-file
 *                  absence is named by signals/sw-precache,
 *                  and exact real-tree inventory/counts are
 *                  pinned in the A104 tests). Measured
 *                  9780eac tree: 3 JSON files, all known and
 *                  clean, empty known-legacy pin set.
 *   media-asset    A106: image/media audit over every media
 *                  file under site/, rules in
 *                  tools/media-asset-audit.js (magic-byte vs
 *                  extension match, incl. media magic under
 *                  a non-media extension; zero-byte;
 *                  truncated headers/terminators — PNG chunk
 *                  walk + CRC, JPEG marker walk to EOI, GIF
 *                  trailer, WebP RIFF size, ICO entries,
 *                  BMFF boxes; trailing bytes after the
 *                  terminator; header dimensions parsed and
 *                  sane; SVG inertness — no script, event
 *                  handlers, foreignObject, DOCTYPE/ENTITY,
 *                  javascript: hrefs, or external/local
 *                  refs, embedded data:image payloads magic-
 *                  checked). Findings carry path + rule +
 *                  counts only, values never echoed. A92
 *                  owns referenced/unreferenced and orphan
 *                  findings; A106 only tallies the media
 *                  split from A92's sets. Measured 63b8941
 *                  tree: 32 media files (15 JPEG, 11 SVG,
 *                  6 PNG), dimensions parsed 32/32, 8
 *                  embedded data images, 26 referenced /
 *                  6 pinned-unreferenced; two JPEGs carry
 *                  space padding after EOI, pinned exactly
 *                  in the tool as known-legacy (owner media
 *                  assets, not hand-edited here).
 *   text-encoding  A108: byte-level encoding audit over
 *                  every shipped text file under site/
 *                  (html/css/js/json/txt/xml/svg/md/
 *                  webmanifest plus the .nojekyll marker),
 *                  rules in tools/text-encoding-audit.js
 *                  (strict UTF-8 validity, BOM presence,
 *                  mixed CRLF/LF line endings within a
 *                  file, bare CR, missing final newline,
 *                  NUL/control bytes except tab/LF/CR;
 *                  binary media/fonts excluded by
 *                  extension, binary magic under a text
 *                  extension and unknown extensions fail
 *                  closed). Other audits decode text as
 *                  utf8 strings, which silently replaces
 *                  invalid bytes and strips a BOM, so this
 *                  defect class was invisible to the gate.
 *                  Findings carry path + rule + counts
 *                  only, content never echoed. Measured
 *                  966fdf9 tree: 112 text files, 44 binary
 *                  excluded, all valid UTF-8, LF-only;
 *                  18 missing-final-newline files (seven
 *                  compiled legacy pages, ten compiled
 *                  hashed JS bundles, seed.json) pinned
 *                  exactly in the tool as known-legacy,
 *                  never hand-edited.
 *   script-loading A110: script/resource-loading audit
 *                  over every site HTML page, rules in
 *                  tools/script-loading-audit.js (external
 *                  or scheme script srcs against the
 *                  'self'+hashes script-src policy, inline
 *                  scripts vs CSP hashes including stale/
 *                  duplicate hash tokens, duplicate script
 *                  loads per page, async/defer/module/
 *                  nomodule coherence, render-blocking
 *                  head scripts, preload as/type/target
 *                  coherence and dangling preloads,
 *                  modulepreload reachability from the
 *                  page's module scripts, preconnect/
 *                  dns-prefetch origin form, dangling
 *                  origins, and crossorigin fetch-mode
 *                  coherence — Google Fonts stylesheet vs
 *                  font origin — plus integrity format/
 *                  mismatch on local targets). The `csp`
 *                  check above proves one meta with no
 *                  unsafe tokens and A37 pins exact CSP
 *                  text in tests; A110 derives the
 *                  expectation from each page's own
 *                  scripts/hints, so loading defects on a
 *                  page no allowlist has seen still fail.
 *                  Findings carry page + rule + counts
 *                  only; URLs, bodies, hashes and CSP
 *                  tokens are never echoed. Measured
 *                  71b511e tree: 21 pages, 98 scripts (83
 *                  local src, 0 external, 14 inline
 *                  executable, 1 inline data), 45 hints
 *                  (15 preload, 16 modulepreload, 14
 *                  preconnect); the head-link guard
 *                  render-blocking head script on each of
 *                  the seven compiled legacy pages is
 *                  pinned exactly in the tool as
 *                  known-legacy, never hand-edited.
 *   js-syntax      A112: JavaScript syntax + module-graph
 *                  audit over every shipped JS file and
 *                  inline executable script, rules in
 *                  tools/js-syntax-audit.js (parseability
 *                  under the goal each file is actually
 *                  loaded as — classic script vs module,
 *                  derived from page script types,
 *                  modulepreload hints, extension, SW
 *                  basename and the import graph;
 *                  module-only syntax in a classic load;
 *                  static/re-export/dynamic literal
 *                  specifier resolution against the
 *                  CSP 'self' + no-importmap policy —
 *                  missing/escaping/root-absolute/bare/
 *                  external/non-file/empty/non-JS
 *                  targets; duplicate exported names;
 *                  non-literal dynamic import counted
 *                  unknown, never assumed safe). A110
 *                  owns how pages load scripts from
 *                  markup; none of the earlier audits
 *                  parse the shipped JS itself. Code is
 *                  compiled (vm.Script; vm.SourceTextModule
 *                  when the Node flag provides it, else a
 *                  documented transform), never executed.
 *                  Findings carry path + rule + counts
 *                  only; source, specifiers and parser
 *                  messages are never echoed. Measured
 *                  700d1ca tree: 63 JS files (53 classic-
 *                  expected, 10 module-expected compiled
 *                  hashed bundles, 0 both, 0 unknown),
 *                  all parseable under their expected
 *                  goal; 12 static imports, 8 literal
 *                  dynamic imports, all 20 specifiers
 *                  local and resolved; 14 inline classic
 *                  scripts parseable; no pins needed.
 *   pwa-manifest   A114: PWA / web-app-manifest +
 *                  installability static audit, rules in
 *                  tools/pwa-manifest-audit.js (manifest
 *                  inventory by filename and rel=manifest
 *                  link; strict-JSON shape, name/
 *                  short_name, start_url/scope/id
 *                  resolution under the deployed
 *                  /oddity-console/ base and scope
 *                  containment, installable display,
 *                  theme/background colour shape, icon
 *                  entries resolving with declared sizes
 *                  vs actual dimensions, purpose values,
 *                  192/512 raster coverage, no external/
 *                  dangerous URL members, linking-page
 *                  CSP manifest-src and theme-color
 *                  coherence; plus the icon/theme surface
 *                  that exists today — theme-color shape/
 *                  duplicates/modal-value consistency,
 *                  icon/apple-touch/mask-icon link
 *                  resolution, sizes/type coherence,
 *                  apple web-app meta shape, capable-meta
 *                  coherence, msapplication shape). A92
 *                  only marks manifest references, A96
 *                  owns og/twitter meta, A106 owns media
 *                  structure; none validated manifest
 *                  members or icon/theme semantics.
 *                  Findings carry path + rule + counts
 *                  only; values/URLs/colours never
 *                  echoed. Measured 1acb18b tree: NO
 *                  manifest shipped — 0 files, 0 links,
 *                  manifest-src 'none' on all 21 pages —
 *                  pinned explicitly as known state
 *                  (pwaManifestAbsentPinned), never a
 *                  silent pass; 36 icon links on 20 pages
 *                  (8 apple-touch to one 180x180 PNG),
 *                  12 theme-color metas in 2 values
 *                  (minority 3 hand-written pages
 *                  pinned), apple title/status metas on
 *                  the seven compiled pages with no
 *                  apple-touch-icon pinned known-legacy.
 *   font-loading   A116: font-loading audit over every
 *                  site HTML page, CSS file, inline
 *                  <style> block and shipped font file,
 *                  rules in tools/font-loading-audit.js
 *                  (@font-face descriptor/src/display
 *                  grammar, local-only src policy with
 *                  format() vs extension coherence,
 *                  duplicate face identities, Google
 *                  Fonts stylesheet URL grammar —
 *                  family axes/tuples, display always
 *                  declared — with its preconnect pair,
 *                  duplicate font requests, CSP
 *                  font-src/style-src consistency with
 *                  the font/style origins each page
 *                  actually uses including unused and
 *                  wildcard/scheme sources, font
 *                  preload validity/usage, font stacks
 *                  with generic fallbacks and no
 *                  duplicate families, stack families
 *                  defined/Google-requested/known-local,
 *                  and shipped font-file magic vs
 *                  extension with declared-length and
 *                  duplicate-content checks). A102 owns
 *                  generic CSS url() classification,
 *                  A110 hint mechanics, A106 media
 *                  magic, A37 exact CSP text; none
 *                  derived font-loading consequences.
 *                  Findings carry path + rule + counts
 *                  only; URLs, hrefs, family names and
 *                  CSP tokens are never echoed.
 *                  Measured 43a91a7 tree: 21 pages,
 *                  11 CSS files, 47 stylesheet links
 *                  (40 local, 7 Google Fonts with
 *                  correct preconnect pairs), 71
 *                  @font-face rules all local woff2
 *                  with font-display swap resolving to
 *                  23 shipped woff2 files, 88 stacks
 *                  all generic-backed; clean, empty
 *                  known-legacy pin set.
 *   storage-key    A118: browser-storage key inventory
 *                  audit over every site JS file and
 *                  inline script, rules in
 *                  tools/storage-key-audit.js (every
 *                  localStorage/sessionStorage/
 *                  injected-storage/Cache Storage key
 *                  or name pinned per module, key-shape
 *                  namespacing convention with the one
 *                  legacy session key pinned, storage
 *                  access in a module/type with no
 *                  pinned surface, direct-write sites
 *                  pinned exactly so a write bypassing
 *                  the governed atomic-store/CAS
 *                  helpers fails closed, dynamic-key
 *                  access signatures, IndexedDB and
 *                  cookie/OPFS surfaces pinned at
 *                  zero, enumeration and obfuscated
 *                  global access, quarantine-regex
 *                  hash pins, compiled bundles
 *                  count/pin only). A49 owns sinks/CSP,
 *                  A90 the SW cache lifecycle, A112 JS
 *                  syntax; none inventoried storage
 *                  keys. Findings carry path + rule +
 *                  counts only; key names and stored
 *                  values are never echoed. Measured
 *                  f4ff545 tree: 63 JS files (53
 *                  hand-written, 10 compiled), 27
 *                  modules with storage, local sites
 *                  94, session 6, injected 65, cache
 *                  10, IndexedDB/adjacent 0, distinct
 *                  keys 32 local / 1 session / 2 cache
 *                  / 1 compiled, direct-write sites
 *                  23; clean, legacy session key the
 *                  only known-legacy shape pin.
 *   network-surface
 *                  A120: network-surface audit over
 *                  every site JS file and inline
 *                  script, rules in
 *                  tools/network-surface-audit.js
 *                  (fetch/XHR/WebSocket/EventSource/
 *                  sendBeacon/importScripts/Worker/
 *                  Request/RTC/WebTransport and
 *                  service-worker register/ref sites
 *                  pinned per module, call-site
 *                  targets classified same-origin/
 *                  allowlisted/other/scheme/dynamic,
 *                  absolute and protocol-relative URL
 *                  literals pinned per module per
 *                  origin with the six native-
 *                  browsing allowlisted origins as
 *                  the only legitimate external
 *                  fetch destinations, allowlist
 *                  array drift, credential URLs,
 *                  obfuscated API-name strings,
 *                  compiled bundles count/pin only).
 *                  A49 owns sinks/CSP, A37 connect-src
 *                  pins, A86 external anchors, A110/
 *                  A116 script/font origins; none
 *                  inventoried network APIs or URL
 *                  literals in shipped JS. Findings
 *                  carry path + rule + counts only;
 *                  URLs and origins are never
 *                  echoed. Measured 3612fb8 tree: 63
 *                  JS files (53 hand-written, 10
 *                  compiled), 6 modules with an API
 *                  surface, API sites 15, targets
 *                  same-origin 5 / dynamic 2 / other
 *                  0, URL literals 95 (allowlisted
 *                  13, other 65), 21 distinct
 *                  origins; clean, empty known-legacy
 *                  pin set.
 *   form-input     A122: form/input semantics audit over
 *                  every site HTML page, rules in
 *                  tools/form-input-audit.js (known
 *                  input types, explicit button type —
 *                  the implicit default is submit —
 *                  enctype/formmethod/formtarget values,
 *                  formaction overrides banned like
 *                  A49's form action, boolean-attribute
 *                  values, label[for]/form=/list=/
 *                  output[for] resolution, duplicate
 *                  control names within a form owner,
 *                  radio-group checked, select/option/
 *                  optgroup structure and duplicate
 *                  option values, numeric and length
 *                  constraint coherence, pattern
 *                  compilation under the v flag,
 *                  autocomplete token grammar, hint
 *                  vocabularies, file accept grammar,
 *                  required-but-barred controls,
 *                  autofocus, fieldset/legend shape,
 *                  control id shape). A87 owns
 *                  accessible naming, A100 nested
 *                  forms/form method/_blank targets;
 *                  none judged control semantics, where
 *                  HTML fails by silent fallback.
 *                  Findings carry page + rule + counts
 *                  only; values, ids and names are
 *                  never echoed. Measured 4e6a5ab
 *                  tree: 21 pages, 2 forms, 65 inputs
 *                  (8 types), 12 selects / 50 options,
 *                  17 textareas, 97 buttons (all
 *                  explicit type), 91 labels, 94
 *                  controls (20 form-owned); clean,
 *                  empty known-legacy pin set.
 *   attribute-applicability
 *                  A124: attribute-applicability audit
 *                  over every site HTML page, rules in
 *                  tools/attribute-applicability-audit.js
 *                  (one inapplicable rule per
 *                  element-specific attribute in its
 *                  applicability table — autocomplete
 *                  only form/input/select/textarea,
 *                  href only a/area/base/link, src/alt
 *                  only their media elements, for only
 *                  label/output, colspan/rowspan only
 *                  td/th, selected only option, and so
 *                  on — narrowed by input type state
 *                  where the spec narrows it: checked
 *                  only checkbox/radio, pattern/
 *                  placeholder/min/max/step/readonly/
 *                  required/multiple/accept only their
 *                  applicable states; plus unknown-
 *                  attribute for an attribute that is
 *                  neither global, data-/aria-
 *                  prefixed, an on* handler, nor in
 *                  the table, so a new attribute
 *                  fails closed until classified).
 *                  A122 judged attribute values where
 *                  they apply and left applicability
 *                  out of scope, noting autocomplete
 *                  on five buttons and one pre element
 *                  where browsers ignore it; A124 owns
 *                  whether the attribute applies at
 *                  all. Global/data/aria attributes
 *                  and custom-element attributes are
 *                  counted, not judged; SVG/MathML
 *                  foreign content is skipped.
 *                  Findings carry page + rule + counts
 *                  only; values are never echoed.
 *                  Measured b5af5f3 tree: 21 pages,
 *                  3199 elements, 4182 attributes (67
 *                  distinct, 2122 applicability-
 *                  checked); the six autocomplete
 *                  cases on the intelligence page are
 *                  pinned exactly as known-legacy
 *                  (marker-scoped to the human-audit
 *                  panel markup, so synthetic shell
 *                  pages at that path do not trip a
 *                  stale pin), never hand-edited
 *                  around, and no other inapplicable
 *                  or unknown
 *                  attribute exists in the tree.
 *   aria-semantics
 *                  A126: ARIA semantics audit over
 *                  every site HTML page, rules in
 *                  tools/aria-semantics-audit.js
 *                  (unknown aria attributes and role
 *                  tokens fail closed until
 *                  classified; enumerated/token-list/
 *                  integer/numeric aria values judged
 *                  against their grammars plus value
 *                  range coherence; abstract and
 *                  redundant roles; non-global aria
 *                  attributes judged against the
 *                  effective explicit-or-implicit
 *                  role; naming-prohibited roles and
 *                  empty aria-label; every IDREF(S)
 *                  aria reference resolved against
 *                  page ids; focusable elements
 *                  inside aria-hidden subtrees;
 *                  presentation-role conflicts;
 *                  explicit widget roles missing
 *                  required properties, accessible
 *                  names, or required owned roles;
 *                  same-role landmarks sharing one
 *                  accessible name). A87 owns native
 *                  button/control naming routes and
 *                  A124 counted aria-* without
 *                  judging it; A126 owns whether the
 *                  aria markup means anything.
 *                  Custom-element aria and SVG/MathML
 *                  foreign content are counted, not
 *                  judged. Findings carry page +
 *                  rule + counts only; values, ids
 *                  and labels are never echoed.
 *                  Measured aecc76c tree: 21 pages,
 *                  3199 elements, 262 aria attributes
 *                  (11 distinct), 35 role attributes
 *                  (6 distinct roles), 70 references
 *                  (8 dangling); pinned exactly as
 *                  known-legacy (marker-scoped): one
 *                  dangling aria-controls on each of
 *                  the seven compiled legacy pages,
 *                  one statically dangling dialog
 *                  aria-labelledby on the research
 *                  page (heading created at runtime
 *                  by its sheet script), and one
 *                  role="menu" without menuitem
 *                  children on each of eight
 *                  hand-written pages; no other aria
 *                  defect exists in the tree.
 *   table-semantics
 *                  A128: table semantics audit over
 *                  every site HTML page, rules in
 *                  tools/table-semantics-audit.js
 *                  (data tables named by caption or
 *                  aria name; caption placement and
 *                  count; cell/row/section parents
 *                  and table content models; section
 *                  order, count, and emptiness;
 *                  colgroup shape; tables with no
 *                  rows, rows with no cells, data
 *                  tables with no header cells;
 *                  explicit th scope with valid
 *                  values, non-empty header cells
 *                  and abbr; positive-integer
 *                  colspan/rowspan/span within the
 *                  HTML clamping limits; headers
 *                  references resolving to a th in
 *                  the same table; duplicate ids
 *                  within one table scope; layout-
 *                  table role coherence; ragged row
 *                  widths and data cells no header
 *                  covers under the placed grid;
 *                  aria row/column counts, indexes,
 *                  and spans agreeing with the
 *                  native grid; one sorted column
 *                  per table). A87 owns control
 *                  naming and page-wide duplicate
 *                  ids, A100 tag balance, A124
 *                  whether table attributes apply,
 *                  A126 aria grammars and explicit
 *                  role=table/grid children; A128
 *                  owns the native table content
 *                  model and header association.
 *                  Custom-element attributes and
 *                  SVG/MathML foreign content are
 *                  counted, not judged. Findings
 *                  carry page + rule + counts only;
 *                  values, ids, and cell content
 *                  are never echoed. Measured
 *                  206f766 tree: 21 pages, 2 tables
 *                  (both data), 1 caption, 13 rows,
 *                  55 cells (18 header), 11 scope
 *                  attributes; pinned exactly as
 *                  known-legacy (marker-scoped):
 *                  the disclosure transaction table
 *                  is unnamed with seven unscoped
 *                  header cells (owner cleanup, no
 *                  site/ bytes changed); the
 *                  domains table is clean and no
 *                  other table defect exists in
 *                  the tree.
 *   focus-semantics
 *                  A130: focus/tabindex semantics
 *                  audit over every site HTML page,
 *                  rules in
 *                  tools/focus-semantics-audit.js
 *                  (tabindex integer grammar, no
 *                  positive tabindex, no tabindex
 *                  below -1, no redundant tabindex
 *                  on natively tabbable elements,
 *                  no tabindex on disabled
 *                  elements, natively interactive
 *                  elements not removed from the
 *                  tab order outside roving-widget
 *                  and hidden/aria-hidden
 *                  exemptions, no noninteractive
 *                  tab stops outside interactive
 *                  roles and named regions,
 *                  explicit focus intent not
 *                  defeated by hidden/inert/inline
 *                  display:none or visibility:
 *                  hidden subtrees, no programmatic
 *                  focus or accesskey into
 *                  aria-hidden subtrees, accesskey
 *                  single-code-point grammar and
 *                  per-page uniqueness, autofocus
 *                  duplicate excess beyond A122's
 *                  form-control count and autofocus
 *                  coherence, skip-link target
 *                  resolution and target
 *                  focusability, skip link first
 *                  in tab order, tabbable, and
 *                  unique per page, contenteditable
 *                  value grammar, hidden/inert
 *                  boolean-value traps). A87 owns
 *                  naming and duplicate ids, A122
 *                  autofocus among form controls,
 *                  A124 whether focus attributes
 *                  apply, A126 focusables inside
 *                  aria-hidden subtrees; A130 owns
 *                  tabindex values and focus
 *                  coherence, split so no defect
 *                  is double-counted. Global focus
 *                  attributes on custom elements
 *                  are judged as host semantics;
 *                  SVG/MathML foreign content is
 *                  counted, not judged. Findings
 *                  carry page + rule + counts only;
 *                  values, ids, and link text are
 *                  never echoed. Measured f4a810a
 *                  tree: 21 pages, 3199 elements, 7
 *                  tabindex attributes (all -1),
 *                  556 tabbable, 582 natively
 *                  interactive, 12 skip links, 12
 *                  hidden attributes, 0 accesskey/
 *                  autofocus/inert/contenteditable;
 *                  pinned exactly as known-legacy
 *                  (marker-scoped): each of the
 *                  seven compiled legacy directory
 *                  pages has a skip link targeting
 *                  a non-focusable div (owner
 *                  cleanup at the source, no site/
 *                  bytes changed); the five
 *                  hand-written skip links target
 *                  a focusable main and no other
 *                  focus defect exists in the tree.
 *   list-semantics
 *                  A132: list semantics audit over
 *                  every site HTML page, rules in
 *                  tools/list-semantics-audit.js
 *                  (li parent and ul/ol/menu content
 *                  model; nested lists inside li;
 *                  dl content model, div groups,
 *                  dt-before-dd order and group
 *                  completeness; orphan dt/dd;
 *                  empty lists, items, terms, and
 *                  definitions; heading/sectioning
 *                  content inside dt; stray text
 *                  directly inside a list; ol
 *                  start/type/reversed and li value
 *                  grammars and li value only in
 *                  ol; explicit role=list/listitem/
 *                  term/definition coherence with
 *                  the native structure; aria-
 *                  posinset/setsize coherence with
 *                  the native list and complete
 *                  coverage of a list they appear
 *                  in; aria-level against nesting
 *                  depth). A87 owns control naming
 *                  and page-wide duplicate ids,
 *                  A100 tag balance, A124 whether
 *                  list attributes apply, A126
 *                  aria grammars and explicit
 *                  role=list required children;
 *                  A132 owns the native list
 *                  content model, split so no
 *                  defect is double-counted.
 *                  Custom-element attributes and
 *                  SVG/MathML foreign content are
 *                  counted, not judged. Findings
 *                  carry page + rule + counts only;
 *                  values, ids, and item text are
 *                  never echoed. Measured 31cb216
 *                  tree: 21 pages, 3199 elements,
 *                  23 lists (16 ul, 2 ol, 0 menu,
 *                  5 dl), 78 items, 35 terms, 35
 *                  definitions, 35 dl groups, 0
 *                  start/reversed/type/value or
 *                  aria position attributes;
 *                  pinned exactly as known-legacy
 *                  (marker-scoped): the research
 *                  search-results ul is empty in
 *                  static markup and populated by
 *                  script at runtime (owner
 *                  cleanup, no site/ bytes
 *                  changed); the compiled legacy
 *                  lists are clean and no other
 *                  list defect exists in the tree.
 *   disclosure-dialog
 *                  A134: disclosure/dialog semantics
 *                  audit over every site HTML page,
 *                  rules in
 *                  tools/disclosure-dialog-audit.js
 *                  (summary parent, presence,
 *                  multiplicity, and first-child
 *                  position in details; empty
 *                  summary and interactive content
 *                  inside summary; empty details
 *                  content; details/dialog open
 *                  boolean-value traps; exclusive-
 *                  accordion name groups empty or
 *                  holding more than one open
 *                  member; empty and unnamed
 *                  dialogs; popover value grammar
 *                  and empty popovers; popovertarget
 *                  resolution to a popover element
 *                  and popovertargetaction grammar
 *                  and pairing; commandfor
 *                  resolution, command value
 *                  grammar, command/target-kind
 *                  coherence, and command/commandfor
 *                  pairing; aria-expanded on summary
 *                  agreeing with the native open
 *                  state; disclosure-family role
 *                  coherence; form method="dialog"
 *                  and formmethod="dialog" only
 *                  inside a dialog). A87 owns
 *                  button/control naming and
 *                  duplicate ids, A100 tag balance,
 *                  A122 the method value grammar,
 *                  A124 whether disclosure
 *                  attributes apply, A126 aria
 *                  grammars, redundant roles, and
 *                  dangling aria references, A130
 *                  focus semantics; A134 owns the
 *                  native disclosure/dialog content
 *                  model and invoker coherence,
 *                  split so no defect is double-
 *                  counted. Custom-element
 *                  attributes and SVG/MathML foreign
 *                  content are counted, not judged.
 *                  Findings carry page + rule +
 *                  counts only; values, ids, and
 *                  label text are never echoed.
 *                  Measured 363841e tree: 21 pages,
 *                  3199 elements, 12 details, 12
 *                  summaries, 1 dialog, 1 open
 *                  details, 0 popover/invoker/
 *                  command attributes; pinned
 *                  exactly as known-legacy (marker-
 *                  scoped): the research sheet
 *                  dialog is empty in static markup
 *                  and populated by script at
 *                  runtime (owner cleanup, no site/
 *                  bytes changed); the hand-written
 *                  FAQ disclosures are clean, no
 *                  compiled legacy page carries
 *                  disclosure markup, and no other
 *                  disclosure/dialog defect exists
 *                  in the tree.
 *   svg-semantics  A136: inline SVG semantics audit
 *                  over every site HTML page, rules
 *                  in tools/svg-semantics-audit.js
 *                  (non-decorative svg roots and
 *                  role=img/graphics-symbol elements
 *                  carrying an accessible name;
 *                  decorative roots carrying no dead
 *                  name; root role coherence and
 *                  unknown roles; aria-hidden,
 *                  focusable, and tabindex grammar
 *                  and focus coherence inside SVG,
 *                  including focusable elements in
 *                  aria-hidden subtrees and
 *                  presentation-role focusables;
 *                  title/desc first-child placement,
 *                  multiplicity, and emptiness; empty
 *                  ids; use href presence and
 *                  fragment resolution; url(#...)
 *                  and href="#..." fragment
 *                  resolution; viewBox, width/
 *                  height, preserveAspectRatio, and
 *                  xmlns grammar; inertness — no
 *                  script, style, foreignObject,
 *                  event handlers, javascript:
 *                  hrefs, or external use/image
 *                  loads; SVG link naming; aria
 *                  reference resolution and unknown
 *                  aria attributes inside SVG; no
 *                  empty svg shell). A87 owns
 *                  page-wide duplicate ids including
 *                  SVG interiors and button/control
 *                  naming, A100 tag balance, A106
 *                  shipped .svg files, A126/A130
 *                  aria/focus semantics for HTML
 *                  (both skip foreign content); A136
 *                  owns the inline SVG surface those
 *                  audits counted but never judged,
 *                  split so no defect is double-
 *                  counted. MathML content is
 *                  counted, not judged. Findings
 *                  carry page + rule + counts only;
 *                  values, ids, and title text are
 *                  never echoed. Measured a6a8155
 *                  tree: 21 pages, 3199 HTML
 *                  elements, 49 svg roots, 0 nested,
 *                  151 svg elements, all 49 roots
 *                  decorative via aria-hidden, 49
 *                  valid viewBox, 96 width/height
 *                  attributes, 0 title/desc/use/
 *                  link/image/role/id/fragment
 *                  markup inside SVG; zero defects,
 *                  zero known-legacy pins, no site/
 *                  bytes changed, and no compiled
 *                  file hand-edited.
 *   landmark-nav   A138: landmark/navigation semantics
 *                  audit over every site HTML page,
 *                  rules in
 *                  tools/landmark-nav-audit.js
 *                  (visible landmark map from
 *                  explicit-or-implicit roles with
 *                  header/footer scoping and named-
 *                  section/form classification;
 *                  main missing beside other
 *                  landmarks; duplicate banner/main/
 *                  contentinfo; banner/contentinfo/
 *                  main not top-level; nested
 *                  navigation and landmarks inside
 *                  navigation; navigation/
 *                  complementary/region/form naming
 *                  with aria-labelledby resolution,
 *                  duplicated search naming, role-
 *                  word names, and one name shared
 *                  across roles; aria-hidden and
 *                  empty landmarks; navigation
 *                  without links, search without a
 *                  search control, form landmark
 *                  without controls; breadcrumb and
 *                  pagination naming plus exactly
 *                  one aria-current=page, breadcrumb
 *                  current last; duplicate current
 *                  in one nav and current=page
 *                  outside navigation; skip link
 *                  landing on main; landmark role
 *                  on a control; banner/main/
 *                  contentinfo document order).
 *                  A87 owns control naming, A126
 *                  aria grammars, dangling
 *                  references, and same-role
 *                  landmark name duplicates, A130
 *                  skip-link target resolution and
 *                  focusability; A138 owns the
 *                  landmark map, split so no defect
 *                  is double-counted. Landmark
 *                  absence alone is not a finding
 *                  (the scanner moved stub carries
 *                  none); the real-tree presence
 *                  inventory is pinned in the A138
 *                  tests. Custom elements are
 *                  counted, not judged; SVG/MathML
 *                  foreign content is skipped.
 *                  Findings carry page + rule +
 *                  counts only; values, ids, class
 *                  names, and accessible names are
 *                  never echoed. Measured 39251db
 *                  tree: 21 pages, 3199 elements,
 *                  135 visible landmarks (banner
 *                  20, contentinfo 20, main 20,
 *                  navigation 23, complementary 1,
 *                  region 51, search 0, form 0),
 *                  75 named, 5 hidden, 2 breadcrumb
 *                  navs, 16 aria-current=page, 12
 *                  skip links, 20/21 pages with
 *                  main/banner/contentinfo/
 *                  navigation; pinned exactly as
 *                  known-legacy (marker-scoped):
 *                  each of the seven compiled
 *                  legacy directory pages has a skip
 *                  link landing on a div, not main,
 *                  and the research main plus two
 *                  visible navs are empty static
 *                  shells populated by script; no
 *                  other landmark defect exists in
 *                  the tree, zero site/ bytes
 *                  changed, and no compiled file
 *                  hand-edited.
 *   link-text      A140: link-text / anchor semantics
 *                  audit over every site HTML page,
 *                  rules in
 *                  tools/link-text-audit.js
 *                  (accessible name resolved from
 *                  aria-label, aria-labelledby,
 *                  content text plus img alt, or
 *                  title; unnamed and image-only-
 *                  unnamed links; generic, symbol-
 *                  only, and raw-URL names; one name
 *                  pointing at several hrefs on a
 *                  page; one destination plus
 *                  visible text carrying several
 *                  names; empty, fragment-only,
 *                  query-only, and whitespace-
 *                  carrying hrefs; same-page
 *                  fragment targets that name no
 *                  element; target=_blank without
 *                  a warning in the name and the
 *                  lying-warning converse; target
 *                  typos and redundant _self;
 *                  generic, redundant-phrase, and
 *                  text-repeating image alt;
 *                  label-in-name mismatch and
 *                  redundant aria-label; title-only
 *                  and redundant title names;
 *                  mailto/tel name coherence). A86
 *                  owns _blank rel tokens and
 *                  dangerous href schemes (counted
 *                  here, never re-ruled), A87
 *                  button/control naming, A126
 *                  aria grammars and dangling
 *                  references, A130 skip-link
 *                  targets, A136 SVG links, and
 *                  internal-link file resolution;
 *                  A140 owns what a link is called,
 *                  split so no defect is double-
 *                  counted. The broad same-href
 *                  multiple-names count is
 *                  inventory only, pinned in the
 *                  A140 tests. Custom elements are
 *                  counted, not judged; SVG/MathML
 *                  foreign content is skipped.
 *                  Findings carry page + rule +
 *                  counts only; link text, names,
 *                  hrefs, and values are never
 *                  echoed. Measured 9237c01 tree:
 *                  21 pages, 3199 elements, 379
 *                  links, all named and judged, 21
 *                  aria-label, 0 title, 124
 *                  target=_blank (16 warned), 12
 *                  skip links; pinned exactly as
 *                  known-legacy (marker-scoped):
 *                  108 unwarned new-tab links on
 *                  eleven pages, 26 duplicate-name
 *                  extra hrefs on five pages, and
 *                  3 label-in-name mismatches; no
 *                  other link-text defect exists
 *                  in the tree, zero site/ bytes
 *                  changed, and no compiled file
 *                  hand-edited.
 *   text-semantics A142: inline text-semantics audit
 *                  over every site HTML page, rules
 *                  in tools/text-semantics-audit.js
 *                  (time/ins/del datetime grammar
 *                  with calendar ranges, time text
 *                  that is not a date/time string
 *                  without the attribute, datetime
 *                  vs visible-date mismatch, empty
 *                  time; abbr expansion title
 *                  missing/redundant, empty abbr;
 *                  empty address and forbidden
 *                  heading/sectioning/header/
 *                  footer/address descendants;
 *                  blockquote/q/ins/del cite URL
 *                  shape, empty blockquote/q,
 *                  manual quote marks in q; data
 *                  value missing, empty data,
 *                  numeric value/text mismatch;
 *                  meter numeric attributes and
 *                  range coherence under spec
 *                  defaults; progress numeric
 *                  attributes, non-positive max,
 *                  value outside [0, max]; empty
 *                  output; empty/nested dfn and
 *                  duplicate term definitions;
 *                  empty mark/sub/sup/kbd/samp/
 *                  var/code/em/strong/b/i/u/s/
 *                  small/cite/ins/del outside
 *                  hidden/aria-hidden subtrees;
 *                  redundant same-tag emphasis
 *                  nesting; u/link confusion;
 *                  cite element holding a raw URL;
 *                  inline lang well-formedness,
 *                  redundancy against the nearest
 *                  ancestor lang, lang/xml:lang
 *                  mismatch; bdo without a valid
 *                  dir). A87 owns html lang and
 *                  control naming, A100 tag
 *                  balance, A122 output[for] and
 *                  labelable naming, A124
 *                  attribute applicability, A126
 *                  aria, A140 link names; A142
 *                  owns inline semantics, split so
 *                  no defect is double-counted.
 *                  House rules stricter than the
 *                  HTML minimum are named in the
 *                  tool header. Custom elements
 *                  are counted, not judged; SVG/
 *                  MathML foreign content is
 *                  skipped. Findings carry page +
 *                  rule + counts only; text and
 *                  attribute values are never
 *                  echoed. Measured ceee14e tree:
 *                  21 pages, 3199 elements, 82
 *                  em/strong, 20 b/i/u/s/small,
 *                  13 code, 1 blockquote, 1 q, 8
 *                  wbr, no time/abbr/address/data/
 *                  meter/progress/output/dfn/
 *                  mark/sub/sup/kbd/samp/var/cite
 *                  at all, lang only on html;
 *                  clean, zero known-legacy pins,
 *                  zero site/ bytes changed, and
 *                  no compiled file hand-edited.
 *   heading-sectioning
 *                  A144: heading/sectioning
 *                  semantics audit over every site
 *                  HTML page, rules in
 *                  tools/heading-sectioning-audit.js
 *                  (exactly one visible outline h1,
 *                  h1 first and not scoped inside
 *                  sectioning content; empty,
 *                  aria-hidden, duplicate-text, and
 *                  generic headings; heading inside
 *                  interactive content; block
 *                  content inside a heading;
 *                  aria-level contradicting the
 *                  native level; heading/sectioning
 *                  semantics stripped by role;
 *                  role=heading empty, level-missing,
 *                  or level above 6; untitled or
 *                  empty section/article; nested
 *                  or empty scoped header/footer;
 *                  hgroup shape; sectioning name
 *                  pointing at a non-heading or
 *                  repeating its heading). A87 owns
 *                  heading-skip, A126 aria grammar
 *                  and references, A138 landmarks
 *                  and nav/aside naming, A142 the
 *                  address content model; A144 owns
 *                  the outline/sectioning surface,
 *                  split so no defect is
 *                  double-counted. House rules are
 *                  named in the tool header. Custom
 *                  elements are counted, not judged;
 *                  SVG/MathML foreign content is
 *                  skipped. Findings carry page +
 *                  rule + counts only; heading text
 *                  and attribute values are never
 *                  echoed. Measured a8dd84b tree:
 *                  21 pages, 3199 elements, 213
 *                  headings (208 visible, 5 hidden,
 *                  0 aria-hidden, 0 in sectioning
 *                  roots), 19 h1, 0 role=heading,
 *                  56 section, 62 article, 1 aside,
 *                  24 nav, 28 header, 21 footer, 0
 *                  address/hgroup/search, 20 main,
 *                  80 named sectioning elements;
 *                  pinned exactly as known-legacy
 *                  (marker-scoped): 2 heading-less
 *                  shells, 3 hero-section-scoped
 *                  h1, 3 section labels repeating
 *                  their heading, 1 untitled
 *                  gallery placeholder article, 1
 *                  duplicated h2 text; zero site/
 *                  bytes changed, and no compiled
 *                  file hand-edited.
 *   asset-weight   A92: shipped-asset weight + orphan audit.
 *                  Every file under site/ is inventoried (bytes,
 *                  referenced vs unreferenced, precached vs not;
 *                  per-file rows in the JSON `assets` array).
 *                  Referenced means a local reference resolves to
 *                  it from HTML href/src/srcset/poster/meta
 *                  content/inline style, CSS url()/@import, a
 *                  path-like JS string literal, sitemap.xml, the
 *                  SW precache list, a web app manifest, the
 *                  SHA256SUMS manifest, robots.txt, or it is a
 *                  platform entrypoint (.nojekyll, robots.txt,
 *                  sitemap.xml, sw.js, 404.html). Budgets are
 *                  zero-headroom ceilings pinned at the measured
 *                  A92 tree: total site bytes and largest single
 *                  file may not grow silently. A local reference
 *                  from CSS/meta/srcset/poster/inline-style that
 *                  resolves to no file is a finding (href/src,
 *                  sitemap, precache and manifest misses are
 *                  already named by their own checks above).
 *   asset-orphan   A92: an unreferenced file outside the pinned
 *                  known-unreferenced set is a finding (path +
 *                  bytes only), and a pinned entry that has
 *                  become referenced is a stale-pin finding, so
 *                  the set cannot drift silently either way.
 *                  Nothing is deleted or moved by this audit;
 *                  pinned orphans are classified in
 *                  docs/asset-weight-audit-a92.md and removal is
 *                  an owner decision. Shrinkage is not a gate
 *                  failure (removing weight is good); the exact
 *                  A92 totals/set are pinned in
 *                  tests/a92-asset-audit.test.js so silent
 *                  deletion of a pinned orphan still fails the
 *                  suite and forces a deliberate pin update.
 *   inventory      anti-vacuity: a missing/empty category is a
 *                  finding, never a silent pass.
 *
 * Read-only: this tool only reads files. No network, no writes, no
 * child processes. Output is deterministic: walks and findings are
 * sorted, and no timestamps are emitted.
 *
 * Limits: static/regex inventory (a sink or URL assembled purely at
 * runtime can evade it; CSP is the runtime backstop). Fragment (#id)
 * targets are not checked. A92 JS reference extraction is
 * mark-only (a path-like string literal that resolves marks its
 * target referenced; unresolved JS strings are never findings,
 * because page-relative bases are ambiguous) and can both miss
 * runtime-concatenated paths and over-mark a literal that merely
 * mentions a path; A41 covers JS-constructed URLs. An
 * extensionless HTML ref marks the <name>.html candidate first
 * (resolveLocal order), so a directory twin needs its own ref or
 * sitemap entry to count as referenced.
 * A96 meta/social is static markup only: tags injected by JS or
 * served via response headers are invisible, duplicate detection
 * is exact-after-normalization (near-duplicates pass), and no
 * search/social crawler treatment is verified.
 * A98 structured-data is static markup only: JSON-LD injected
 * by JS (the compiled bundle contains an ld+json string; it is
 * not markup and is out of scope), @context/@type semantics
 * beyond presence/shape, nested node typing below @graph, and
 * crawler/rich-result treatment are not verified. Hreflang
 * reciprocity is checked only for alternates resolving inside
 * site/; external alternates are shape-checked, never fetched.
 * A94 classification is static markup only: a robots/canonical
 * tag injected by JS, an X-Robots-Tag response header, or host
 * redirect rules are invisible here, and the compiled-legacy page
 * list is a pin, not provenance proof (a new page is treated as
 * hand-written and must be listed or pinned, fail-closed).
 * Search-engine treatment of any of this is never verified.
 * A106 media-asset is static header/structure only: pixel
 * data is never decoded and rendering/physical display is
 * owner item A8; SVG checks are tag-scoped regex, not an
 * XML parser.
 * A108 text-encoding is byte-level only: valid UTF-8 that
 * is semantically wrong (mojibake, wrong declared charset,
 * C1 controls encoded as valid UTF-8) passes, and binary
 * exclusion trusts its extension/magic tables.
 * A110 script-loading is static markup only: JS-injected
 * scripts/hints, runtime-assembled import specifiers, and
 * header CSP are invisible, basename-mention usage can
 * over-credit a comment/string mention, and actual load
 * order/timing/cache reuse and physical-device behaviour
 * (owner item A8) are unproven; external targets are
 * never fetched.
 * A112 js-syntax is static parse/graph only: shipped
 * code is never executed, so runtime behaviour and
 * whether paths run are unproven; without
 * --experimental-vm-modules the module goal is a
 * documented transform approximation (export of an
 * undeclared name, star-re-export duplicate ambiguity,
 * and ASI-reliant export-default expressions are its
 * named blind spots), the hand-rolled lexer's
 * regex-vs-division heuristic can in principle hide a
 * specifier, classic-script dynamic imports resolve
 * against the file rather than the document base, and
 * worker/SW registration string paths are not followed.
 * A114 pwa-manifest is static only: no browser ran, so
 * install prompts, maskable cropping, splash rendering
 * and physical-device behaviour (owner item A8) are
 * unproven, and with no manifest shipped the site is not
 * installable as a PWA today; colour validation is
 * shape-only (hex/rgb/hsl/named, lab/oklch fail closed),
 * named-colour equivalence is string-normalized only,
 * icon dimensions are A106 header truth (SVG: viewBox),
 * and JS-injected or header-served meta/link tags are
 * invisible.
 * A116 font-loading is static only: no font or
 * stylesheet is fetched, so Google Fonts liveness and
 * the CSS it returns per UA are unverified, rendering
 * and swap timing and physical-device behaviour (owner
 * item A8) are unproven, var() resolution is same-source
 * and depth-bounded, style= attribute stacks and
 * JS-injected fonts are invisible, @import font loading
 * stays A102/A49's surface, and font magic checks are
 * header truth, not glyph/table validity.
 * A118 storage-key is static only: no browser runs and
 * no storage is read, so runtime storage behaviour
 * (contents, quota, eviction, cross-tab races) and
 * physical-device behaviour (owner item A8) are
 * unproven; key resolution is same-file constant
 * propagation, computed keys are pinned by dynamic
 * signature count rather than value, injected storage
 * is classified by receiver shape not provenance, and
 * storage reached through renamed-method aliases is
 * invisible.
 * A120 network-surface is static only: nothing is
 * fetched and no browser runs, so runtime network
 * behaviour (redirects, CORS, CSP enforcement, dynamic
 * target resolution) and physical-device behaviour
 * (owner item A8) are unproven; URL-literal inventory
 * covers literals starting with a scheme or //, relative
 * literals are classified only in call-site target
 * position, and renamed-alias calls are invisible.
 * A122 form-input is static markup only: no DOM is
 * built, so JS-created/repaired controls, runtime
 * value/validity state, submission and autofill
 * behaviour, and physical-device behaviour (owner item
 * A8) are unproven; template contents are audited as
 * markup, general attribute applicability (now A124)
 * and aria-* semantics beyond A87 naming are out of
 * scope, and date-family step alignment is not judged.
 * A124 attribute-applicability is static markup only:
 * its table is a defensible local subset of the HTML
 * attribute index, not the index itself, so an
 * unclassified attribute fails closed as unknown until
 * classified; JS-set attributes, custom-element
 * property semantics, shadow DOM, and runtime/
 * physical-device behaviour (owner item A8) are
 * unproven.
 * A126 aria-semantics is static markup only: its role
 * and attribute tables are a defensible local subset
 * of ARIA, not the spec itself, so an unclassified
 * attribute or role fails closed as unknown until
 * classified; no DOM is built, so JS-set aria
 * attributes, JS-created elements (including the
 * research sheet heading its pin records), shadow
 * DOM, custom-element internals, keyboard/focus and
 * screen-reader behaviour, and physical-device
 * behaviour (owner item A8) are unproven.
 * A128 table-semantics is static markup only: no DOM
 * is built, so JS-created or JS-repaired tables,
 * shadow DOM, custom-element internals, screen-reader
 * announcement, and physical-device behaviour (owner
 * item A8) are unproven; stray table content is
 * judged where written, not where browser foster
 * parenting would move it, and header association is
 * the scope/headers model only, not header meaning.
 * A130 focus-semantics is static markup only: no DOM
 * is built and no CSS cascade is resolved, so JS-set
 * focus state, runtime hidden/inert toggling, class-
 * or stylesheet-based hiding (including responsive
 * utility classes), shadow DOM, actual tab order,
 * focus visibility, keyboard and screen-reader
 * behaviour, and physical-device behaviour (owner
 * item A8) are unproven; a disabled fieldset barring
 * descendants is not modelled.
 * A132 list-semantics is static markup only: no DOM
 * is built, so JS-created or JS-repaired lists
 * (including the pinned search-results list filling
 * at runtime), shadow DOM, custom-element internals,
 * screen-reader announcement of item counts and
 * levels, and physical-device behaviour (owner item
 * A8) are unproven; stray list content is judged
 * where written, not where browser repair would move
 * it, and item meaning is not judged.
 * A134 disclosure-dialog is static markup only: no
 * DOM is built, so JS-created or JS-populated
 * disclosure content (including the pinned sheet
 * dialog filling at runtime), runtime open/popover/
 * modal state, shadow DOM, custom-element internals,
 * keyboard and screen-reader announcement of expanded
 * state, and physical-device behaviour (owner item
 * A8) are unproven; stray disclosure content is
 * judged where written, not where browser repair
 * would move it, a form= association into a dialog is
 * not modelled, and label meaning is not judged.
 * A136 svg-semantics is static markup only: no DOM
 * is built, so JS-created or JS-populated SVG,
 * runtime aria-hidden/focus state, shadow DOM
 * (including <use> shadow trees), CSS-based hiding,
 * keyboard and screen-reader announcement of
 * graphics, and physical-device behaviour (owner
 * item A8) are unproven; stray SVG content is judged
 * where written, not where browser repair would move
 * it, geometry/presentation attributes and name
 * meaning are not judged, and naming an inline svg
 * with a <title> child also trips A87's exactly-one-
 * title rule until that audit is taught foreign
 * content (aria-label naming does not).
 * A138 landmark-nav is static markup only: no DOM is
 * built and no CSS cascade is resolved, so JS-created
 * or JS-populated landmarks (including the pinned
 * research shells filling at runtime), runtime hidden/
 * aria-hidden toggling, class- or stylesheet-based
 * hiding, shadow DOM, custom-element internals,
 * whether an aria-current link points at its own page,
 * name meaning beyond the role-word and pattern-word
 * checks, screen-reader landmark announcement, and
 * physical-device behaviour (owner item A8) are
 * unproven; landmark absence alone is inventory-pinned
 * in the tests, not a finding, so a landmark-free shell
 * page passes this check by design.
 * A140 link-text is static markup only with a simplified
 * accessible-name computation: no DOM is built and no CSS
 * cascade is resolved, so JS-created or JS-renamed links,
 * CSS-generated content, runtime hidden/aria-hidden
 * toggling, class- or stylesheet-based hiding, shadow
 * DOM, custom-element internals, whether a name truly
 * describes its destination beyond the generic/URL/
 * symbol checks, cross-page name consistency and
 * fragment targets, external liveness (never fetched),
 * screen-reader link-list announcement, voice-control
 * targeting, and physical-device behaviour (owner item
 * A8) are unproven.
 * A142 text-semantics is static markup only: no DOM is
 * built and no CSS cascade is resolved, so JS-created or
 * JS-filled inline elements (a script-filled output reads
 * empty), runtime hidden/aria-hidden toggling, class- or
 * stylesheet-based hiding, shadow DOM, custom-element
 * internals, whether an abbr expansion or datetime is
 * correct beyond grammar and text agreement, language
 * detection against the actual text (simplified BCP 47
 * shape only, not the IANA registry), screen-reader
 * announcement of time/abbr/meter/progress, and
 * physical-device behaviour (owner item A8) are unproven.
 * A144 heading-sectioning is static markup only: no DOM
 * is built and no CSS cascade is resolved, so JS-created
 * headings (the research shell reads heading-less),
 * runtime hidden/aria-hidden toggling, class- or
 * stylesheet-based hiding (visually-hidden heading
 * classes read as visible), shadow DOM, custom-element
 * internals, whether heading text truly describes its
 * section beyond generic/duplicate checks, whether levels
 * match the visual hierarchy, screen-reader heading-list
 * announcement, and physical-device behaviour (owner item
 * A8) are unproven.
 * A104 json-data checks shape, not truth: text content, link
 * liveness (never fetched), claim accuracy, and the seed's
 * deep nested payload below container types are unverified;
 * JSON-LD in HTML is A98's scope.
 * A102 css is a hand-rolled static tokenizer, not a spec-
 * complete CSS parser: selectors/declaration values are not
 * validated, and cascade/computed style/browser rendering are
 * unproven (physical-device check is owner item A8). JS-
 * injected CSS is invisible.
 * A100 html-structure is a hand-rolled static tokenizer, not a
 * spec-complete parser: no adoption-agency or foster-parenting
 * reconstruction, template contents checked only for balanced
 * tags, noscript audited as markup although scripting browsers
 * treat it as raw text, and JS-built/repaired DOM is invisible.
 * External link liveness is never fetched. The _blank rel rule
 * covers anchors only (<area>/<form> targets are out of scope; A49
 * pins no <base> and inventories forms). Same-model tooling is
 * not independent verification; integration is not intelligence.
 *
 * Usage:
 *   node tools/release-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { audit } = require("./tools/release-audit.js");
 */
const crypto = require("node:crypto");
const staticA11y = require("./static-a11y-audit.js");
const htmlStructure = require("./html-structure-audit.js");
const cssAudit = require("./css-audit.js");
const jsonDataAudit = require("./json-data-audit.js");
const mediaAssetAudit = require("./media-asset-audit.js");
const textEncodingAudit = require("./text-encoding-audit.js");
const scriptLoadingAudit = require("./script-loading-audit.js");
const jsSyntaxAudit = require("./js-syntax-audit.js");
const pwaManifestAudit = require("./pwa-manifest-audit.js");
const fontLoadingAudit = require("./font-loading-audit.js");
const storageKeyAudit = require("./storage-key-audit.js");
const networkSurfaceAudit = require("./network-surface-audit.js");
const formInputAudit = require("./form-input-audit.js");
const attributeApplicabilityAudit =
  require("./attribute-applicability-audit.js");
const ariaSemanticsAudit =
  require("./aria-semantics-audit.js");
const tableSemanticsAudit =
  require("./table-semantics-audit.js");
const focusSemanticsAudit =
  require("./focus-semantics-audit.js");
const listSemanticsAudit =
  require("./list-semantics-audit.js");
const disclosureDialogAudit =
  require("./disclosure-dialog-audit.js");
const svgSemanticsAudit =
  require("./svg-semantics-audit.js");
const landmarkNavAudit =
  require("./landmark-nav-audit.js");
const linkTextAudit = require("./link-text-audit.js");
const textSemanticsAudit =
  require("./text-semantics-audit.js");
const headingSectioningAudit =
  require("./heading-sectioning-audit.js");
const fs = require("node:fs");
const path = require("node:path");

const BASE_PATH = "/oddity-console";
const SELF_ORIGIN = "https://tjforstner-web.github.io" + BASE_PATH;
/* Frozen grader pin. Provenance: docs/avx-m45-baseline-and-evidence.md
 * and tests/a48-seo-deploy-prep.test.js record the same hash for
 * site/assets/grader.js. The grader is frozen: a mismatch here means
 * stop and investigate, never re-pin to make the audit pass. */
const GRADER_PATH = "site/assets/grader.js";
const GRADER_SHA256 =
  "543152154773aa67029b1e901f29f9060bccc8deb4514c225a9a77b113defa30";
const EXPECTED_SIGNAL_IDS = ["sig-001", "sig-002", "sig-003"];
const SHELL_PAGES = ["index.html", "intelligence/index.html"];
/* A92 asset pins, measured on the 200bbeb tree (156 files);
 * total re-pinned 2026-12-28 for RSI Step 1 (honesty/reliability
 * storage + verdict hardening in aci/learning/console/native-store/
 * atomic-store/intelligence/learning-experiment/native-intelligence,
 * +83,927 bytes, still 156 files; reason recorded in
 * docs/asset-weight-audit-a92.md).
 * Ceilings, zero headroom: any growth in total shipped bytes or
 * in the largest single file fails the gate until a deliberate
 * re-pin lands with its reason in docs/asset-weight-audit-a92.md.
 * Never raise a ceiling just to make the audit pass. */
const ASSET_TOTAL_BUDGET_BYTES = 7590920; // Step 2 P1/P2/P3 blocking-defect fixes measured exact (fail-closed ACI/retention recompute)
const ASSET_LARGEST_BUDGET_BYTES = 444179;
/* Known-unreferenced shipped files at A92, classified honestly.
 * Kept, not deleted (owner no-delete rule); relinking or removal
 * is an owner decision and must update this pin in the same
 * change. A new unreferenced file is an asset-orphan finding. */
const PINNED_UNREFERENCED = {
  "images/apexvoidx-hero.jpg": "unreferenced media",
  "images/favicon-16.png": "unreferenced icon variant",
  "images/icon-192.png": "icon variant, no web manifest shipped",
  "images/og-stillcomp.jpg": "unreferenced og image",
  "images/stillcomp-avatar.jpg": "unreferenced media",
  "images/stillcomp-banner.jpg": "unreferenced media",
  "research/data/seed.json":
    "research source data (seed.js is generated from it)",
  "scanner/index.html": "legacy moved-stub (noindex, deliberate)",
};
/* Platform entrypoints: reached by convention (host, crawlers,
 * service-worker registration, error handling), not by markup. */
const ASSET_ENTRYPOINTS = new Set(
  [".nojekyll", "robots.txt", "sitemap.xml", "sw.js", "404.html"]);
/* A94 sitemap pins, measured on the 9454ad1 tree (21 HTML pages,
 * 11 sitemap locs, 5 canonicals, 2 noindex pages). Nothing here
 * deletes, moves, redirects, or canonicalizes a route: the A6
 * duplicate-route resolution is owner-blocked and these pins only
 * freeze the current state so any change is deliberate.
 * Compiled legacy SSR directory pages (same seven as the A87
 * known-legacy pins; React SSR output, no source in this repo,
 * never hand-edited). Every other HTML page is hand-written for
 * this audit; a page absent from the tree does not trip its pin
 * (synthetic fixtures), but the A94 tests assert every pinned
 * page exists in the real tree. */
const COMPILED_LEGACY_PAGES = new Set([
  "annexation/index.html", "disclosure/index.html", "faq/index.html",
  "gallery/index.html", "log/index.html", "projects/index.html",
  "story/index.html",
]);
/* Pages deliberately absent from the sitemap, with the reason and
 * the indexability the reason assumes. A present pinned page that
 * is sitemap-listed, or whose noindex state no longer matches
 * `noindex`, is a stale-pin finding. */
const PINNED_SITEMAP_EXCLUSIONS = {
  "404.html": { noindex: false,
    reason: "error page served for unknown routes, not content" },
  "disclosure.html": { noindex: false,
    reason: "A6 duplicate-route .html twin of disclosure/; " +
      "sitemap lists the directory form, resolution owner-blocked" },
  "faq.html": { noindex: false,
    reason: "A6 duplicate-route .html twin of faq/; " +
      "sitemap lists the directory form, resolution owner-blocked" },
  "gallery.html": { noindex: false,
    reason: "A6 duplicate-route .html twin of gallery/; " +
      "sitemap lists the directory form, resolution owner-blocked" },
  "log.html": { noindex: false,
    reason: "A6 duplicate-route .html twin of log/; " +
      "sitemap lists the directory form, resolution owner-blocked" },
  "projects.html": { noindex: false,
    reason: "A6 duplicate-route .html twin of projects/; " +
      "sitemap lists the directory form, resolution owner-blocked" },
  "story.html": { noindex: false,
    reason: "A6 duplicate-route .html twin of story/; " +
      "sitemap lists the directory form, resolution owner-blocked" },
  "updates.html": { noindex: false,
    reason: "no directory twin; sitemap inclusion is an owner " +
      "decision (A29 pin), not taken here" },
  "research/index.html": { noindex: true,
    reason: "noindex private research workspace" },
  "scanner/index.html": { noindex: true,
    reason: "noindex moved stub; canonical consolidates to home" },
};
/* The one pinned non-self canonical: the scanner stub's content
 * moved into the homepage drawer. Any other cross-page canonical
 * (including an A6 .html twin canonicalizing to its directory
 * form) is a finding until pinned here by owner decision. */
const PINNED_CANONICAL_CONSOLIDATIONS = {
  "scanner/index.html": SELF_ORIGIN + "/",
};
/* A96 meta/social pins, measured on the 78461ad tree (21 HTML
 * pages, 21 titles, 20 descriptions, 19 og pages of which 12
 * complete + 7 pinned-incomplete, 19 twitter cards). No
 * hand-written page defect was found, so no site/ bytes change
 * and no CACHE_VERSION bump is required. The compiled legacy
 * defects are pinned exactly, never hand-edited; regeneration
 * that fixes them must update these pins in the same change
 * (stale-pin findings enforce that). A pinned page absent from
 * the tree does not trip its pin (synthetic fixtures); the A96
 * tests assert every pinned page exists in the real tree. */
const META_TITLE_MIN = 3;
const META_TITLE_MAX = 70;
const META_DESCRIPTION_MIN = 20;
const META_DESCRIPTION_MAX = 320;
const TWITTER_CARD_VALUES = new Set(
  ["summary", "summary_large_image", "app", "player"]);
/* Noindex pages allowed to carry no meta description, with the
 * reason. A present pinned page that gains a description or
 * becomes indexable is a stale-pin finding. */
const PINNED_NO_DESCRIPTION = {
  "scanner/index.html":
    "noindex moved stub; canonical consolidates to home, " +
    "nothing to describe for search/social",
};
/* The seven compiled legacy pages share one <title> (normalized
 * length 26) and one meta description (normalized length 103),
 * and each carries og:title as its only og:* tag. Pinned by
 * exact page set + normalized length: a duplicate group that
 * grows, shrinks, or changes value is a finding. */
const PINNED_META_LEGACY = {
  duplicateTitle: {
    pages: [
      "annexation/index.html", "disclosure/index.html",
      "faq/index.html", "gallery/index.html", "log/index.html",
      "projects/index.html", "story/index.html",
    ],
    length: 26,
  },
  duplicateDescription: {
    pages: [
      "annexation/index.html", "disclosure/index.html",
      "faq/index.html", "gallery/index.html", "log/index.html",
      "projects/index.html", "story/index.html",
    ],
    length: 103,
  },
  ogIncompletePages: [
    "annexation/index.html", "disclosure/index.html",
    "faq/index.html", "gallery/index.html", "log/index.html",
    "projects/index.html", "story/index.html",
  ],
};
/* A98 structured-data pins, measured on the 3f641cd tree
 * (21 HTML pages, 1 JSON-LD block on index.html, 0 hreflang
 * links, 6 robots metas: 4 index,follow + 2 noindex,nofollow,
 * 0 bot-specific metas). No hand-written or compiled-legacy
 * defect was found, so no site/ bytes change and no
 * CACHE_VERSION bump is required. No noindex page carries
 * JSON-LD, so the pin set is empty; adding a page here is an
 * owner decision, and a pinned page that becomes indexable or
 * loses its block is a stale-pin finding. A pinned page absent
 * from the tree does not trip its pin (synthetic fixtures). */
const PINNED_JSONLD_NOINDEX = {};
/* Controlled robots-meta vocabulary (Google-documented
 * directives; obsolete noodp/noydir deliberately excluded so
 * they fail closed). Parameterized forms are shape-checked in
 * the audit: max-snippet/max-video-preview (-1 or a
 * non-negative integer), max-image-preview
 * (none|standard|large), unavailable_after (YYYY-MM-DD, no
 * space after the colon). */
const ROBOTS_META_TOKENS = new Set([
  "index", "noindex", "follow", "nofollow", "all", "none",
  "noarchive", "nosnippet", "noimageindex", "notranslate",
  "nocache",
]);
const ROBOTS_BOT_NAMES = new Set([
  "googlebot", "googlebot-news", "googlebot-image",
  "googlebot-video", "bingbot", "slurp", "duckduckbot",
  "baiduspider", "yandexbot", "applebot",
]);
/* BCP 47 shape (language[-script][-region][-variant...]);
 * x-default is handled separately. Shape only: registry
 * validity of a well-shaped tag is not verified. */
const HREFLANG_RE =
  /^[a-z]{2,3}(?:-[a-z]{4})?(?:-(?:[a-z]{2}|\d{3}))?(?:-(?:[a-z0-9]{5,8}|\d[a-z0-9]{3}))*$/i;
const TEXT_EXTS = new Set([".html", ".js", ".css", ".json", ".xml",
  ".txt", ".svg", ".md", ""]);

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}
function posixRel(root, p) {
  return path.relative(root, p).split(path.sep).join("/");
}
function walkFiles(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}
function readText(p) {
  try { return fs.readFileSync(p, "utf8"); } catch { return null; }
}
function isCompiledBundle(name) {
  const m = name.match(/-([A-Za-z0-9]{8})\.js$/);
  return !!m && /[A-Z]/.test(m[1]);
}
/* Strip comments and script/style bodies (keeping opening tags) so
 * JS/CSS strings cannot pose as markup attributes. */
function markup(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, "$1$2")
    .replace(/(<style\b[^>]*>)[\s\S]*?(<\/style>)/gi, "$1$2");
}

/* A86: decode the character references a browser decodes in an
 * attribute value before URL/target/rel interpretation: numeric
 * (decimal/hex, semicolon optional as browsers tolerate) plus the
 * named references that can spell scheme punctuation or whitespace.
 * Unknown named references are left as-is (fail-closed downstream:
 * an undecoded scheme simply fails internal resolution). */
const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'",
  colon: ":", Tab: "\t", NewLine: "\n",
};
function decodeEntities(value) {
  return value
    .replace(/&#(?:x([0-9a-fA-F]+)|([0-9]+));?/g, (m, hex, dec) => {
      const cp = parseInt(hex ?? dec, hex ? 16 : 10);
      if (!cp || cp > 0x10ffff) return "\ufffd";
      try { return String.fromCodePoint(cp); } catch { return "\ufffd"; }
    })
    .replace(/&([A-Za-z]+);/g, (m, name) =>
      Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, name)
        ? NAMED_ENTITIES[name] : m);
}
/* Normalize an href/src value the way a URL parser does before
 * scheme detection: character references already decoded by the
 * caller, ASCII tab/newline removed anywhere, leading C0 controls
 * and space stripped. Returns the lowercased scheme or null. */
function urlScheme(decodedValue) {
  const normalized = decodedValue
    .replace(/[\t\n\r]/g, "")
    .replace(/^[\u0000-\u0020]+/, "");
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(normalized);
  return m ? m[1].toLowerCase() : null;
}
function isProtocolRelative(decodedValue) {
  const normalized = decodedValue
    .replace(/[\t\n\r]/g, "")
    .replace(/^[\u0000-\u0020]+/, "");
  /* Browsers treat backslashes as slashes for special schemes, so
   * \\host, /\host and \/host are protocol-relative too. */
  return /^[/\\][/\\]/.test(normalized);
}
/* Parse one tag's attributes: lowercased names, entity-decoded
 * values, first occurrence wins (browser semantics — a second rel
 * attribute is ignored by browsers, so it must not satisfy the
 * _blank rule here either). */
function parseAttrs(tag) {
  const inner = tag.replace(/^<[a-z][^\s/>]*/i, "").replace(/\/?>$/, "");
  const attrs = new Map();
  const re = /([^\s"'`=<>\\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g;
  for (const m of inner.matchAll(re)) {
    const name = m[1].toLowerCase();
    if (!attrs.has(name))
      attrs.set(name, decodeEntities(m[2] ?? m[3] ?? m[4] ?? ""));
  }
  return attrs;
}

/* Resolve a local path part (no query/fragment) against site/.
 * fromDirRel is the site-relative directory of the referring page
 * ("" for root). Returns { rel } site-relative file, or { error }. */
function resolveLocal(siteDir, fromDirRel, pathPart) {
  let rel;
  if (pathPart === SELF_ORIGIN || pathPart.startsWith(SELF_ORIGIN + "/")) {
    rel = pathPart.slice(SELF_ORIGIN.length + 1);
  } else if (pathPart === BASE_PATH || pathPart.startsWith(BASE_PATH + "/")) {
    rel = pathPart.slice(BASE_PATH.length + 1);
  } else if (pathPart.startsWith("/")) {
    return { error: "root-relative ref outside " + BASE_PATH +
      "/ base escapes the deployed site" };
  } else {
    rel = path.posix.normalize(path.posix.join(fromDirRel, pathPart));
  }
  if (rel === ".") rel = "";
  if (rel === ".." || rel.startsWith("../") || path.posix.isAbsolute(rel))
    return { error: "resolves outside site/" };
  const candidates = rel === "" ? ["index.html"]
    : rel.endsWith("/") ? [rel + "index.html"]
    : [rel, rel + ".html", rel + "/index.html"];
  for (const c of candidates) {
    const full = path.join(siteDir, c);
    try {
      if (fs.statSync(full).isFile()) return { rel: c };
    } catch { /* keep trying */ }
  }
  return { error: "no file in site/ for " + (rel || "(root)") };
}

function audit(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const add = (check, p, detail) => findings.push({ check, path: p, detail });
  const summary = {
    sha256Entries: 0, precacheEntries: 0, htmlPages: 0,
    sourceJsFiles: 0, sitemapUrls: 0, internalRefs: 0,
    blankTargetAnchors: 0, externalRefs: 0, protocolRelativeRefs: 0,
    a11yImages: 0, a11yButtons: 0, a11yFormControls: 0,
    a11yHeadings: 0, a11yKnownLegacy: 0,
    hsElements: 0, hsForms: 0, hsIframes: 0,
    hsInteractive: 0, hsKnownLegacy: 0,
    cssFiles: 0, cssInlineBlocks: 0, cssBlocks: 0,
    cssUrlRefs: 0, cssLocalUrls: 0, cssFragmentUrls: 0,
    cssImports: 0, cssCharsets: 0, cssKnownLegacy: 0,
    jsonFiles: 0, jsonBytes: 0, jsonKnownFiles: 0,
    jsonUnknownFiles: 0, jsonSignals: 0, jsonStatusEntries: 0,
    jsonSeedMilestones: 0, jsonSeedChecklists: 0,
    jsonSeedChecklistItems: 0, jsonSeedListItems: 0,
    jsonSeedConflicts: 0, jsonSeedDifferences: 0,
    jsonSeedCompareMetrics: 0, jsonSeedCompareWindows: 0,
    jsonSeedCompareHorizons: 0, jsonSeedCompareCoverage: 0,
    jsonSeedJsTwin: 0, jsonKnownLegacy: 0,
    mediaFiles: 0, mediaBytes: 0, mediaPng: 0, mediaJpeg: 0,
    mediaGif: 0, mediaWebp: 0, mediaSvg: 0, mediaIco: 0,
    mediaAvif: 0, mediaMp4: 0, mediaWebm: 0,
    mediaDimensionParsed: 0, mediaEmbeddedDataImages: 0,
    mediaDuplicateFiles: 0, mediaLargestBytes: 0,
    mediaClassificationKnown: 0, mediaReferenced: 0,
    mediaUnreferenced: 0, mediaPinnedUnreferenced: 0,
    mediaKnownLegacy: 0,
    textFiles: 0, textBytes: 0,
    textHtml: 0, textCss: 0, textJs: 0, textJson: 0,
    textTxt: 0, textXml: 0, textSvg: 0, textMd: 0,
    textWebmanifest: 0, textMarkerFiles: 0,
    textEmptyFiles: 0, textBinaryExcluded: 0,
    textLfFiles: 0, textCrlfFiles: 0, textNoLineEndingFiles: 0,
    textKnownLegacy: 0,
    slPages: 0, slScripts: 0, slScriptSrcLocal: 0,
    slScriptSrcExternal: 0, slInlineExecutable: 0,
    slInlineData: 0, slModuleScripts: 0, slDeferScripts: 0,
    slAsyncScripts: 0, slNomoduleScripts: 0,
    slHeadScripts: 0, slRenderBlockingHead: 0,
    slBodyClassicScripts: 0, slHints: 0, slPreload: 0,
    slModulepreload: 0, slPreconnect: 0, slDnsPrefetch: 0,
    slCspHashes: 0, slInlineHashed: 0, slKnownLegacy: 0,
    assetFiles: 0, assetTotalBytes: 0, assetLargestBytes: 0,
    assetLargestPath: null, assetReferencedFiles: 0,
    assetUnreferencedFiles: 0, assetUnreferencedBytes: 0,
    assetPrecachedFiles: 0, assetPrecachedBytes: 0,
    handWrittenPages: 0, compiledLegacyPages: 0,
    indexablePages: 0, noindexPages: 0, sitemapCoveredPages: 0,
    sitemapPinnedExcludedPages: 0, canonicalLinks: 0,
    robotsSitemapDirectives: 0,
    metaTitles: 0, metaDescriptions: 0, metaOgPages: 0,
    metaOgCompletePages: 0, metaOgPinnedIncompletePages: 0,
    metaTwitterPages: 0, metaTwitterCards: 0,
    metaPinnedDuplicateTitlePages: 0,
    metaPinnedDuplicateDescriptionPages: 0,
    metaPinnedNoDescriptionPages: 0,
    sdJsonLdBlocks: 0, sdJsonLdPages: 0, sdJsonLdTypedNodes: 0,
    sdPinnedNoindexJsonLdPages: 0,
    sdHreflangLinks: 0, sdHreflangPages: 0,
    sdRobotsMetas: 0, sdBotRobotsMetas: 0,
    graderSha256: null, graderPinnedSha256: GRADER_SHA256,
  };

  const siteFiles = walkFiles(siteDir);
  const siteRel = (p) => posixRel(siteDir, p);
  if (!fs.existsSync(siteDir))
    add("inventory", "site", "site/ directory missing");
  const htmlFiles = siteFiles.filter((p) => p.endsWith(".html"));
  summary.htmlPages = htmlFiles.length;
  if (htmlFiles.length === 0)
    add("inventory", "site", "no HTML pages found under site/");

  /* ---- sha256sums ---- */
  const manifestText = readText(path.join(root, "SHA256SUMS"));
  if (manifestText === null) {
    add("sha256sums", "SHA256SUMS", "manifest missing or unreadable");
  } else {
    const seen = new Set();
    const lines = manifestText.split("\n");
    if (lines[lines.length - 1] === "") lines.pop();
    if (lines.length === 0)
      add("sha256sums", "SHA256SUMS", "manifest is empty");
    for (const line of lines) {
      const m = /^([0-9a-f]{64})  (\S+)$/.exec(line);
      if (!m) {
        add("sha256sums", "SHA256SUMS",
          "malformed line: " + JSON.stringify(line.slice(0, 80)));
        continue;
      }
      const [, pinned, file] = m;
      if (seen.has(file))
        add("sha256sums", file, "duplicate manifest entry");
      seen.add(file);
      if (path.posix.isAbsolute(file) || file.split("/").includes("..")) {
        add("sha256sums", file, "manifest path escapes the tree");
        continue;
      }
      summary.sha256Entries += 1;
      let bytes;
      try { bytes = fs.readFileSync(path.join(root, file)); }
      catch {
        add("sha256sums", file, "pinned file missing");
        continue;
      }
      const actual = sha256(bytes);
      if (actual !== pinned)
        add("sha256sums", file,
          "hash mismatch: pinned " + pinned + " actual " + actual);
    }
  }

  /* ---- sw-precache ---- */
  const swText = readText(path.join(siteDir, "sw.js"));
  let precache = null;
  if (swText === null) {
    add("sw-precache", "site/sw.js", "service worker missing");
  } else {
    const parseList = (label, re) => {
      const m = re.exec(swText);
      if (!m) return null;
      const body = m[1];
      const items = [...body.matchAll(/"([^"]*)"|'([^']*)'/g)]
        .map((x) => x[1] ?? x[2]);
      const residue = body.replace(/"[^"]*"|'[^']*'/g, "")
        .replace(/[\s,]/g, "");
      if (residue !== "") {
        add("sw-precache", "site/sw.js",
          label + " contains non-string-literal content; refusing to guess");
        return null;
      }
      return items;
    };
    const core = parseList("CORE_PAGES",
      /var\s+CORE_PAGES\s*=\s*\[([\s\S]*?)\]\s*;/);
    const rest = parseList("PRECACHE",
      /var\s+PRECACHE\s*=\s*CORE_PAGES\.concat\(\[([\s\S]*?)\]\)\s*;/);
    if (core === null || rest === null) {
      add("sw-precache", "site/sw.js",
        "CORE_PAGES/PRECACHE literal lists not found in expected form");
    } else {
      precache = [...core, ...rest];
      summary.precacheEntries = precache.length;
      if (new Set(precache).size !== precache.length)
        add("sw-precache", "site/sw.js", "duplicate precache entries");
      for (const rel of precache) {
        const file = rel === "./" ? "index.html"
          : rel.endsWith("/") ? rel + "index.html" : rel;
        if (!fs.existsSync(path.join(siteDir, file)))
          add("sw-precache", "site/" + file,
            "precached entry does not exist: " + rel);
      }
      /* Expected set: core pages + local assets the shell pages
       * reference + local JSON their scripts fetch by literal. */
      const expected = new Set(core);
      for (const page of SHELL_PAGES) {
        const html = readText(path.join(siteDir, page));
        if (html === null) {
          add("sw-precache", "site/" + page, "shell page missing");
          continue;
        }
        const pageDir = path.posix.dirname(page) === "."
          ? "" : path.posix.dirname(page);
        const scriptRels = [];
        for (const tag of markup(html).match(/<(?:script|link|img)\b[^>]*>/gi) || []) {
          const m = tag.match(/(?:src|href)\s*=\s*"([^"]*)"/i) ||
            tag.match(/(?:src|href)\s*=\s*'([^']*)'/i);
          if (!m) continue;
          const ref = m[1].split("#")[0].split("?")[0];
          if (!ref || /^(?:https?:)?\/\//i.test(ref) ||
              /^(?:data|mailto|tel):/i.test(ref)) continue;
          const resolved = resolveLocal(siteDir, pageDir, ref);
          if (resolved.error) {
            add("sw-precache", "site/" + page,
              "shell asset ref " + JSON.stringify(ref) + ": " + resolved.error);
            continue;
          }
          expected.add(resolved.rel);
          if (resolved.rel.endsWith(".js")) scriptRels.push(resolved.rel);
        }
        for (const scriptRel of scriptRels) {
          const js = readText(path.join(siteDir, scriptRel));
          if (js === null) continue;
          const fetchRe =
            /fetch\(\s*(?:new\s+URL\(\s*)?["']([^"']+\.json)["']/g;
          for (const m of js.matchAll(fetchRe)) {
            const ref = m[1];
            if (/^(?:https?:)?\/\//i.test(ref)) continue;
            const resolved = resolveLocal(siteDir, pageDir, ref);
            if (resolved.error) {
              add("sw-precache", "site/" + scriptRel,
                "fetch literal " + JSON.stringify(ref) + " from " + page +
                ": " + resolved.error);
            } else {
              expected.add(resolved.rel);
            }
          }
        }
      }
      /* Core pages are listed in directory form ("./",
       * "intelligence/"); normalize both sides to file form. */
      const toFile = (rel) => rel === "./" ? "index.html"
        : rel.endsWith("/") ? rel + "index.html" : rel;
      const actualSet = new Set(precache.map(toFile));
      for (const rel of [...expected].sort())
        if (!actualSet.has(toFile(rel)))
          add("sw-precache", "site/sw.js",
            "missing precache entry for shell asset: " + toFile(rel));
      for (const rel of [...actualSet].sort())
        if (![...expected].some((e) => toFile(e) === rel))
          add("sw-precache", "site/sw.js",
            "stale precache entry not referenced by shell pages: " + rel);
    }
  }

  /* ---- csp + inline-handler + internal-link (per HTML page) ---- */
  for (const file of htmlFiles) {
    const rel = siteRel(file);
    const html = readText(file);
    if (html === null) {
      add("inventory", "site/" + rel, "HTML page unreadable");
      continue;
    }
    const cspMetas = [...html.matchAll(/<meta\b[^>]*>/gi)]
      .map((m) => m[0])
      .filter((tag) => /http-equiv\s*=\s*"Content-Security-Policy"/i.test(tag) ||
        /http-equiv\s*=\s*'Content-Security-Policy'/i.test(tag));
    if (cspMetas.length !== 1) {
      add("csp", "site/" + rel,
        "expected exactly one CSP meta, found " + cspMetas.length);
    } else {
      const cm = cspMetas[0].match(/content\s*=\s*"([^"]*)"/i) ||
        cspMetas[0].match(/content\s*=\s*'([^']*)'/i);
      const policy = cm ? cm[1] : "";
      if (!policy.trim())
        add("csp", "site/" + rel, "CSP meta has empty content");
      for (const bad of ["'unsafe-inline'", "'unsafe-eval'"])
        if (policy.includes(bad))
          add("csp", "site/" + rel, "CSP allows " + bad);
    }
    /* A87 static-a11y: same page bytes, rules and known-legacy
     * pins live in tools/static-a11y-audit.js. */
    const a11y = staticA11y.auditPage(html);
    summary.a11yImages += a11y.counts.images;
    summary.a11yButtons += a11y.counts.buttons;
    summary.a11yFormControls += a11y.counts.formControls;
    summary.a11yHeadings += a11y.counts.headings;
    const applied = staticA11y.applyKnownLegacy("site/" + rel,
      a11y.violations);
    summary.a11yKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      add("static-a11y", "site/" + rel,
        staticA11y.formatDetail(finding));
    /* A100 html-structure: same page bytes, rules and (empty)
     * known-legacy pins live in tools/html-structure-audit.js. */
    const structure = htmlStructure.auditPage(html);
    summary.hsElements += structure.counts.elements;
    summary.hsForms += structure.counts.forms;
    summary.hsIframes += structure.counts.iframes;
    summary.hsInteractive += structure.counts.interactive;
    const hsApplied = htmlStructure.applyKnownLegacy("site/" + rel,
      structure.violations);
    summary.hsKnownLegacy += hsApplied.knownLegacy;
    for (const finding of hsApplied.findings)
      add("html-structure", "site/" + rel,
        htmlStructure.formatDetail(finding));
    const body = markup(html);
    for (const tag of body.match(/<[a-z][^>]*>/gi) || []) {
      const handler = tag.match(/\s(on[a-z]+)\s*=/i);
      if (handler)
        add("inline-handler", "site/" + rel,
          "inline event handler attribute: " + handler[1].toLowerCase());
    }
    /* A86 external-link: target=_blank anchors must carry both rel
     * tokens. Anchor tag match tolerates quoted ">" in attribute
     * values so an earlier attribute cannot truncate the tag and
     * hide a later target. Detail names missing tokens only. */
    for (const tag of body.match(
        /<a\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) || []) {
      const attrs = parseAttrs(tag);
      const target = (attrs.get("target") ?? "").trim().toLowerCase();
      if (target !== "_blank") continue;
      summary.blankTargetAnchors += 1;
      const relTokens = new Set((attrs.get("rel") ?? "")
        .toLowerCase().split(/\s+/).filter(Boolean));
      const missing = ["noopener", "noreferrer"]
        .filter((token) => !relTokens.has(token));
      if (missing.length > 0)
        add("external-link", "site/" + rel,
          "target=_blank anchor missing rel token(s): " +
          missing.join(", "));
    }
    const pageDir = path.posix.dirname(rel) === "."
      ? "" : path.posix.dirname(rel);
    for (const m of body.matchAll(
        /(?<![-\w])(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      const raw = (m[2] ?? m[3] ?? m[4] ?? "").replace(/&amp;/g, "&").trim();
      const attr = m[1].toLowerCase();
      /* A86 external-link: dangerous schemes are findings. The
       * scheme is read from the entity-decoded, parser-normalized
       * value so &#106;avascript:, leading-space and tab-in-scheme
       * forms cannot evade it. data: is a finding in href only;
       * data: in src stays skipped (A49 pins stricter). The href
       * value itself is never echoed. */
      const decodedRef = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
      const scheme = urlScheme(decodedRef);
      if (scheme === "javascript" || scheme === "vbscript" ||
          (scheme === "data" && attr === "href")) {
        add("external-link", "site/" + rel,
          "dangerous URL scheme in " + attr + ": " + scheme + ":");
        continue;
      }
      if (!raw || raw.startsWith("#") ||
          /^(?:data|mailto|tel|blob):/i.test(raw)) continue;
      if (/^https?:\/\//i.test(raw) &&
          raw !== SELF_ORIGIN && !raw.startsWith(SELF_ORIGIN + "/")) {
        summary.externalRefs += 1;
        continue; /* external: never fetched */
      }
      if (isProtocolRelative(decodedRef)) {
        /* Classified external, counted, documented — not a finding
         * and never resolved against site/ (see header). */
        summary.protocolRelativeRefs += 1;
        summary.externalRefs += 1;
        continue;
      }
      const pathPart = raw.split("#")[0].split("?")[0];
      if (!pathPart) continue;
      summary.internalRefs += 1;
      let decoded = pathPart;
      try { decoded = decodeURIComponent(pathPart); } catch { /* keep raw */ }
      const resolved = resolveLocal(siteDir, pageDir, decoded);
      if (resolved.error)
        add("internal-link", "site/" + rel,
          m[1].toLowerCase() + "=" + JSON.stringify(raw) + ": " +
          resolved.error);
    }
  }

  /* ---- css (A102) ---- */
  const css = cssAudit.auditTree(root);
  summary.cssFiles = css.summary.cssFiles;
  summary.cssInlineBlocks = css.summary.inlineBlocks;
  summary.cssBlocks = css.summary.blocks;
  summary.cssUrlRefs = css.summary.urlRefs;
  summary.cssLocalUrls = css.summary.localUrls;
  summary.cssFragmentUrls = css.summary.fragmentUrls;
  summary.cssImports = css.summary.imports;
  summary.cssCharsets = css.summary.charsets;
  summary.cssKnownLegacy = css.summary.knownLegacy;
  for (const finding of css.findings)
    add("css", finding.path, finding.detail);

  /* ---- json-data (A104) ---- */
  const jsonData = jsonDataAudit.auditTree(root);
  for (const key of Object.keys(jsonData.summary))
    summary[key] = jsonData.summary[key];
  for (const finding of jsonData.findings)
    add("json-data", finding.path, finding.detail);

  /* ---- eval-sink (hand-written source JS only) ---- */
  const sourceJs = siteFiles.filter((p) => p.endsWith(".js") &&
    !(path.dirname(p) === path.join(siteDir, "assets") &&
      isCompiledBundle(path.basename(p))));
  summary.sourceJsFiles = sourceJs.length;
  if (sourceJs.length === 0)
    add("inventory", "site", "no source JS files found under site/");
  const SINKS = [
    [/\beval\s*\(/, "eval("],
    [/\bnew\s+Function\s*\(/, "Function constructor"],
    [/\bset(?:Timeout|Interval)\s*\(\s*["'`]/, "string timer"],
    [/document\.write/, "document.write"],
    [/\.innerHTML\s*[+=]/, "innerHTML assignment"],
    [/\.outerHTML\s*[+=]/, "outerHTML assignment"],
    [/insertAdjacentHTML/, "insertAdjacentHTML"],
    [/\bsrcdoc\b/, "srcdoc"],
    [/dangerouslySetInnerHTML/, "dangerouslySetInnerHTML"],
    [/setAttribute\(\s*['"]on/i, "setAttribute on* handler"],
  ];
  for (const file of sourceJs) {
    const text = readText(file);
    if (text === null) continue;
    for (const [re, label] of SINKS)
      if (re.test(text))
        add("eval-sink", "site/" + siteRel(file),
          "banned sink in source JS: " + label);
  }

  /* ---- signals ---- */
  const signalsRel = "data/intelligence-signals.json";
  const signalsText = readText(path.join(siteDir, signalsRel));
  if (signalsText === null) {
    add("signals", "site/" + signalsRel, "public signals JSON missing");
  } else {
    let data = null;
    try { data = JSON.parse(signalsText); }
    catch (e) {
      add("signals", "site/" + signalsRel, "invalid JSON: " + e.message);
    }
    if (data !== null) {
      const signals = Array.isArray(data.signals) ? data.signals : null;
      if (signals === null) {
        add("signals", "site/" + signalsRel, "no signals array");
      } else {
        const ids = signals.map((s) => s && s.id);
        if (JSON.stringify(ids) !== JSON.stringify(EXPECTED_SIGNAL_IDS))
          add("signals", "site/" + signalsRel,
            "expected exactly " + EXPECTED_SIGNAL_IDS.join(", ") +
            "; found " + (ids.join(", ") || "(none)"));
        for (const s of signals)
          if (!s || s.published !== true)
            add("signals", "site/" + signalsRel,
              "signal " + (s && s.id ? s.id : "(no id)") +
              " is not published:true");
      }
    }
  }

  /* ---- barrow + secret (shipped tree only) ---- */
  const SECRET_PATTERNS = [
    [/-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/, "private-key block"],
    [/\bghp_[A-Za-z0-9]{20,}/, "GitHub personal access token shape"],
    [/\bgithub_pat_[A-Za-z0-9_]{20,}/, "GitHub fine-grained token shape"],
    [/\bsk-[A-Za-z0-9]{20,}/, "sk- API key shape"],
    [/\bAKIA[0-9A-Z]{16}\b/, "AWS access key id shape"],
    [/\bxox[baprs]-[A-Za-z0-9-]{10,}/, "Slack token shape"],
    [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
      "JWT shape"],
    [/\b(?:api[_-]?key|client[_-]?secret|password|passwd)\s*[:=]\s*["'][A-Za-z0-9_\-]{16,}["']/i,
      "credential assignment shape"],
  ];
  const SECRET_FILENAME =
    /(?:^\.env(?:\.|$)|(?:^|\/)(?:id_rsa|id_ed25519|credentials[^/]*)$|\.(?:pem|key|p12|pfx)$)/i;
  for (const file of siteFiles) {
    const rel = siteRel(file);
    if (/barrow/i.test(rel))
      add("barrow", "site/" + rel, "Barrow reference in filename");
    if (SECRET_FILENAME.test(rel))
      add("secret", "site/" + rel, "secret-shaped filename in site/");
    if (!TEXT_EXTS.has(path.extname(file).toLowerCase())) continue;
    const text = readText(file);
    if (text === null) continue;
    if (/barrow/i.test(text))
      add("barrow", "site/" + rel, "Barrow reference in shipped text");
    for (const [re, label] of SECRET_PATTERNS)
      if (re.test(text))
        add("secret", "site/" + rel,
          "secret-shaped string in site/: " + label +
          " (value withheld)");
  }

  /* ---- grader-hash ---- */
  try {
    summary.graderSha256 =
      sha256(fs.readFileSync(path.join(root, GRADER_PATH)));
    if (summary.graderSha256 !== GRADER_SHA256)
      add("grader-hash", GRADER_PATH,
        "frozen grader hash mismatch: pinned " + GRADER_SHA256 +
        " actual " + summary.graderSha256 +
        " — stop and investigate; never re-pin to pass");
  } catch {
    add("grader-hash", GRADER_PATH, "grader file missing or unreadable");
  }

  /* ---- sitemap + robots + canonical (A94) ---- */
  const sitemapText = readText(path.join(siteDir, "sitemap.xml"));
  const sitemapLocs = [];
  const sitemapFiles = new Set(); /* site-relative resolved targets */
  if (sitemapText === null) {
    add("sitemap", "site/sitemap.xml", "sitemap missing");
  } else {
    const locs = [...sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => decodeEntities(m[1].trim()));
    sitemapLocs.push(...locs);
    summary.sitemapUrls = locs.length;
    if (locs.length === 0)
      add("sitemap", "site/sitemap.xml", "sitemap has no loc entries");
    if (new Set(locs).size !== locs.length)
      add("sitemap", "site/sitemap.xml", "duplicate sitemap loc entries");
    for (const loc of locs) {
      if (loc !== SELF_ORIGIN && !loc.startsWith(SELF_ORIGIN + "/")) {
        add("sitemap", "site/sitemap.xml",
          "loc outside canonical base: " + loc);
        continue;
      }
      /* Directory form only: the A6 pin. A .html or slashless loc
       * would list the duplicate-route twin form the sitemap has
       * never listed; query/fragment locs are not routes. */
      if (/[?#]/.test(loc))
        add("sitemap", "site/sitemap.xml",
          "loc carries a query/fragment, not a route: " + loc);
      else if (!loc.endsWith("/"))
        add("sitemap", "site/sitemap.xml",
          "loc not in directory form (trailing slash, never " +
          ".html): " + loc);
      const pathPart = loc.split("#")[0].split("?")[0];
      const resolved = resolveLocal(siteDir, "", pathPart);
      if (resolved.error) {
        add("sitemap", "site/sitemap.xml",
          "loc does not resolve: " + loc + " (" + resolved.error + ")");
      } else if (sitemapFiles.has(resolved.rel)) {
        add("sitemap", "site/sitemap.xml",
          "duplicate sitemap target file: site/" + resolved.rel);
      } else {
        sitemapFiles.add(resolved.rel);
      }
    }
  }
  const sitemapLocSet = new Set(sitemapLocs);

  /* robots.txt: exactly one Sitemap directive naming the canonical
   * sitemap URL, and no blanket Disallow contradicting it. Values
   * are never echoed; counts and classes only. */
  const robotsFileText = readText(path.join(siteDir, "robots.txt"));
  if (robotsFileText === null) {
    add("robots", "site/robots.txt", "robots.txt missing");
  } else {
    const directives = [];
    let starGroup = false;
    let blanketDisallow = 0;
    for (const rawLine of robotsFileText.split("\n")) {
      const line = rawLine.replace(/#.*$/, "").trim();
      if (!line) { starGroup = false; continue; }
      const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
      if (!m) continue;
      const field = m[1].toLowerCase();
      const value = m[2].trim();
      if (field === "user-agent") starGroup = value === "*";
      else if (field === "sitemap") directives.push(value);
      else if (field === "disallow" && starGroup && value === "/")
        blanketDisallow += 1;
    }
    summary.robotsSitemapDirectives = directives.length;
    if (directives.length !== 1)
      add("robots", "site/robots.txt",
        "expected exactly one Sitemap directive, found " +
        directives.length);
    else if (directives[0] !== SELF_ORIGIN + "/sitemap.xml")
      add("robots", "site/robots.txt",
        "Sitemap directive does not name the canonical sitemap " +
        "URL (value withheld)");
    if (blanketDisallow > 0)
      add("robots", "site/robots.txt",
        "Disallow: / under User-agent: * blocks every sitemap " +
        "URL: " + blanketDisallow + " occurrence(s)");
  }

  /* Per-page indexability, sitemap coverage, and canonicals.
   * Indexable = no noindex/none token in a robots meta. More than
   * one robots meta is ambiguous and fails closed. */
  const pageNoindex = new Map();
  const selfUrl = (rel) => rel === "index.html" ? SELF_ORIGIN + "/"
    : rel.endsWith("/index.html")
      ? SELF_ORIGIN + "/" + rel.slice(0, -"index.html".length)
      : SELF_ORIGIN + "/" + rel;
  for (const file of htmlFiles) {
    const rel = siteRel(file);
    const html = readText(file);
    if (html === null) continue; /* inventory already named it */
    const body = markup(html);
    const compiled = COMPILED_LEGACY_PAGES.has(rel);
    if (compiled) summary.compiledLegacyPages += 1;
    else summary.handWrittenPages += 1;
    let robotsMetas = 0;
    let noindex = false;
    for (const tag of body.match(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) || []) {
      const attrs = parseAttrs(tag);
      if ((attrs.get("name") ?? "").trim().toLowerCase() !== "robots")
        continue;
      robotsMetas += 1;
      const tokens = (attrs.get("content") ?? "").toLowerCase()
        .split(/[\s,]+/).filter(Boolean);
      if (tokens.includes("noindex") || tokens.includes("none"))
        noindex = true;
    }
    if (robotsMetas > 1)
      add("robots", "site/" + rel,
        "expected at most one robots meta, found " + robotsMetas);
    pageNoindex.set(rel, noindex);
    if (noindex) summary.noindexPages += 1;
    else summary.indexablePages += 1;

    const listed = sitemapFiles.has(rel);
    const pin = Object.prototype.hasOwnProperty.call(
      PINNED_SITEMAP_EXCLUSIONS, rel)
      ? PINNED_SITEMAP_EXCLUSIONS[rel] : null;
    if (listed) summary.sitemapCoveredPages += 1;
    if (pin && !compiled) {
      if (listed)
        add("sitemap", "site/" + rel,
          "stale pin: pinned sitemap-excluded page is now listed; " +
          "update PINNED_SITEMAP_EXCLUSIONS (pinned reason: " +
          pin.reason + ")");
      else if (noindex !== pin.noindex)
        add("sitemap", "site/" + rel,
          "stale pin: pinned exclusion assumes " +
          (pin.noindex ? "noindex" : "indexable") +
          " but the page is now " +
          (noindex ? "noindex" : "indexable") +
          "; update PINNED_SITEMAP_EXCLUSIONS (pinned reason: " +
          pin.reason + ")");
      else
        summary.sitemapPinnedExcludedPages += 1;
    } else if (!listed) {
      if (noindex) {
        /* Unpinned noindex and unlisted is consistent; counted in
         * noindexPages, no pin required. */
      } else {
        add("sitemap", "site/" + rel,
          "indexable " + (compiled ? "compiled legacy" : "hand-written") +
          " page is neither in sitemap.xml nor pinned-excluded " +
          "with a reason");
      }
    }
    if (listed && noindex)
      add("sitemap", "site/" + rel,
        "noindex page is listed in sitemap.xml (contradiction)");

    const canonicals = [];
    for (const tag of body.match(/<link\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) || []) {
      const attrs = parseAttrs(tag);
      const relTokens = (attrs.get("rel") ?? "").toLowerCase()
        .split(/\s+/).filter(Boolean);
      if (relTokens.includes("canonical"))
        canonicals.push((attrs.get("href") ?? "").trim());
    }
    summary.canonicalLinks += canonicals.length;
    const consolidation = Object.prototype.hasOwnProperty.call(
      PINNED_CANONICAL_CONSOLIDATIONS, rel)
      ? PINNED_CANONICAL_CONSOLIDATIONS[rel] : null;
    if (canonicals.length > 1)
      add("canonical", "site/" + rel,
        "expected exactly one canonical link, found " +
        canonicals.length);
    if (consolidation !== null && canonicals.length === 0)
      add("canonical", "site/" + rel,
        "stale pin: pinned canonical consolidation is missing; " +
        "update PINNED_CANONICAL_CONSOLIDATIONS");
    for (const href of canonicals) {
      /* Class-only findings: the href value is never echoed. */
      if (!href) {
        add("canonical", "site/" + rel, "canonical link has no href");
        continue;
      }
      if (/[?#]/.test(href)) {
        add("canonical", "site/" + rel,
          "canonical carries a query/fragment, not a route " +
          "(value withheld)");
        continue;
      }
      if (href !== SELF_ORIGIN && !href.startsWith(SELF_ORIGIN + "/")) {
        add("canonical", "site/" + rel,
          "canonical is not absolute under the canonical base " +
          "(value withheld)");
        continue;
      }
      if (!href.endsWith("/")) {
        add("canonical", "site/" + rel,
          "canonical not in sitemap directory form (trailing " +
          "slash, never .html; value withheld)");
        continue;
      }
      const resolved = resolveLocal(siteDir, "", href);
      if (resolved.error) {
        add("canonical", "site/" + rel,
          "canonical does not resolve to a file in site/ " +
          "(value withheld)");
        continue;
      }
      if (!sitemapLocSet.has(href))
        add("canonical", "site/" + rel,
          "canonical is not present verbatim in sitemap.xml " +
          "(value withheld)");
      if (href !== selfUrl(rel) && href !== consolidation)
        add("canonical", "site/" + rel,
          "canonical is neither self-referential nor the pinned " +
          "consolidation for this page (value withheld)");
      if (consolidation !== null && href !== consolidation)
        add("canonical", "site/" + rel,
          "stale pin: canonical no longer matches the pinned " +
          "consolidation; update PINNED_CANONICAL_CONSOLIDATIONS " +
          "(value withheld)");
    }
  }


  /* ---- meta-social (A96) ---- */
  {
    const normalizeMeta = (value) => decodeEntities(String(value))
      .replace(/\s+/g, " ").trim();
    const duplicateKey = (value) => normalizeMeta(value).toLowerCase();
    const presentPages = new Set(htmlFiles.map((f) => siteRel(f)));
    const titleGroups = new Map(); /* key -> [{rel, length}] */
    const descriptionGroups = new Map();
    const groupAdd = (groups, value, rel) => {
      const key = duplicateKey(value);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ rel, length: normalizeMeta(value).length });
    };
    const lengthCheck = (rel, rule, label, value, min, max) => {
      const length = normalizeMeta(value).length;
      if (length < min || length > max)
        add("meta-social", "site/" + rel,
          rule + ": " + label + " normalized length " + length +
          " outside sanity bounds " + min + "-" + max +
          " (value withheld)");
      return length;
    };
    for (const file of htmlFiles) {
      const rel = siteRel(file);
      const html = readText(file);
      if (html === null) continue; /* inventory already named it */
      const body = markup(html);
      const noindex = pageNoindex.get(rel) === true;
      /* Titles: opening-tag count must match closed elements so
       * an unclosed second title cannot hide. */
      const titleOpenings = (body.match(/<title\b/gi) || []).length;
      const titles = [...body.matchAll(
        /<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => m[1]);
      summary.metaTitles += titles.length;
      if (titles.length !== 1 || titleOpenings !== titles.length)
        add("meta-social", "site/" + rel,
          "meta/title-count: expected exactly 1 title element, " +
          "found " + titles.length + " closed / " + titleOpenings +
          " opening (value withheld)");
      for (const title of titles) {
        if (!normalizeMeta(title))
          add("meta-social", "site/" + rel,
            "meta/title-empty: title is empty or whitespace only");
        else
          lengthCheck(rel, "meta/title-length", "title", title,
            META_TITLE_MIN, META_TITLE_MAX);
      }
      if (titles.length === 1 && normalizeMeta(titles[0]))
        groupAdd(titleGroups, titles[0], rel);

      /* Meta tags by name/property key, first attribute wins and
       * values entity-decoded via parseAttrs, as browsers read
       * them. A repeated key is counted, never merged. */
      const metas = new Map(); /* key -> [content, ...] */
      for (const tag of body.match(
          /<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) || []) {
        const attrs = parseAttrs(tag);
        const key = (attrs.get("name") ?? attrs.get("property") ?? "")
          .trim().toLowerCase();
        if (!key) continue;
        if (!metas.has(key)) metas.set(key, []);
        metas.get(key).push(attrs.get("content") ?? "");
      }
      const values = (key) => metas.get(key) ?? [];
      const singleCheck = (key, rule, label, min, max) => {
        const found = values(key);
        if (found.length > 1)
          add("meta-social", "site/" + rel,
            rule + ": expected at most 1 " + label + ", found " +
            found.length + " (values withheld)");
        for (const value of found) {
          if (!normalizeMeta(value))
            add("meta-social", "site/" + rel,
              rule + ": " + label + " is empty or whitespace only");
          else if (min !== null)
            lengthCheck(rel, rule, label, value, min, max);
        }
        return found;
      };

      /* Description: required on indexable pages; a noindex page
       * without one must be the pinned exception. */
      const descriptions = values("description");
      summary.metaDescriptions += descriptions.length;
      const noDescPin = Object.prototype.hasOwnProperty.call(
        PINNED_NO_DESCRIPTION, rel) ? PINNED_NO_DESCRIPTION[rel] : null;
      if (descriptions.length === 0) {
        if (noDescPin !== null && noindex)
          summary.metaPinnedNoDescriptionPages += 1;
        else if (noDescPin !== null)
          add("meta-social", "site/" + rel,
            "meta/description-pin-stale: pinned no-description " +
            "page is now indexable; update PINNED_NO_DESCRIPTION " +
            "(pinned reason: " + noDescPin + ")");
        else
          add("meta-social", "site/" + rel,
            "meta/description-missing: " +
            (noindex ? "noindex" : "indexable") +
            " page has 0 meta descriptions and no pinned " +
            "exception");
      } else {
        if (noDescPin !== null)
          add("meta-social", "site/" + rel,
            "meta/description-pin-stale: pinned no-description " +
            "page now carries " + descriptions.length +
            " description(s); update PINNED_NO_DESCRIPTION " +
            "(pinned reason: " + noDescPin + ")");
        singleCheck("description", "meta/description",
          "meta description", META_DESCRIPTION_MIN,
          META_DESCRIPTION_MAX);
        if (descriptions.length === 1 &&
            normalizeMeta(descriptions[0]))
          groupAdd(descriptionGroups, descriptions[0], rel);
      }

      /* Open Graph: all-or-none trio where any og:* exists. The
       * pinned compiled shape is og:title only, exactly one og
       * tag total; any other shape at a pinned path is stale. */
      const ogKeys = [...metas.keys()].filter((k) =>
        k.startsWith("og:"));
      const ogTagCount = ogKeys.reduce(
        (n, k) => n + values(k).length, 0);
      if (ogTagCount > 0) summary.metaOgPages += 1;
      const ogPinned = PINNED_META_LEGACY.ogIncompletePages
        .includes(rel);
      const ogTitle = values("og:title");
      const ogDescription = values("og:description");
      const ogType = values("og:type");
      if (ogPinned) {
        if (ogTagCount === 1 && ogTitle.length === 1 &&
            normalizeMeta(ogTitle[0])) {
          summary.metaOgPinnedIncompletePages += 1;
          lengthCheck(rel, "meta/og-length", "og:title",
            ogTitle[0], META_TITLE_MIN, META_TITLE_MAX);
        } else {
          add("meta-social", "site/" + rel,
            "meta/og-pin-stale: pinned compiled-legacy page no " +
            "longer carries exactly 1 og tag (og:title only); " +
            "found " + ogTagCount + " og tag(s): og:title " +
            ogTitle.length + ", og:description " +
            ogDescription.length + ", og:type " + ogType.length +
            "; update PINNED_META_LEGACY (values withheld)");
        }
      } else if (ogTagCount > 0) {
        const trio = [["og:title", ogTitle],
          ["og:description", ogDescription], ["og:type", ogType]];
        const missing = trio.filter(([, v]) => v.length === 0)
          .map(([k]) => k);
        if (missing.length > 0)
          add("meta-social", "site/" + rel,
            "meta/og-incomplete: " + ogTagCount + " og tag(s) " +
            "present but missing " + missing.join(", ") +
            " (all-or-none; values withheld)");
        else
          summary.metaOgCompletePages += 1;
        singleCheck("og:title", "meta/og-title", "og:title",
          META_TITLE_MIN, META_TITLE_MAX);
        singleCheck("og:description", "meta/og-description",
          "og:description", META_DESCRIPTION_MIN,
          META_DESCRIPTION_MAX);
        singleCheck("og:type", "meta/og-type", "og:type",
          null, null);
      }

      /* Twitter: a card is required wherever twitter:* or og:*
       * exists, exactly once, with a known card value. */
      const twitterKeys = [...metas.keys()].filter((k) =>
        k.startsWith("twitter:"));
      const twitterTagCount = twitterKeys.reduce(
        (n, k) => n + values(k).length, 0);
      if (twitterTagCount > 0) summary.metaTwitterPages += 1;
      const cards = values("twitter:card");
      summary.metaTwitterCards += cards.length;
      if (twitterTagCount > 0 || ogTagCount > 0) {
        if (cards.length !== 1)
          add("meta-social", "site/" + rel,
            "meta/twitter-card-count: expected exactly 1 " +
            "twitter:card where " +
            (twitterTagCount > 0 ? "twitter" : "og") +
            " tags exist, found " + cards.length +
            " (values withheld)");
        for (const card of cards)
          if (!TWITTER_CARD_VALUES.has(
              normalizeMeta(card).toLowerCase()))
            add("meta-social", "site/" + rel,
              "meta/twitter-card-value: twitter:card value is " +
              "not a known card type (normalized length " +
              normalizeMeta(card).length + "; value withheld)");
      }
      singleCheck("twitter:title", "meta/twitter-title",
        "twitter:title", META_TITLE_MIN, META_TITLE_MAX);
      singleCheck("twitter:description", "meta/twitter-description",
        "twitter:description", META_DESCRIPTION_MIN,
        META_DESCRIPTION_MAX);
    }

    /* Duplicate titles/descriptions across pages, with the one
     * pinned known-legacy group allowed only at its exact page
     * set + normalized length. */
    const duplicateCheck = (groups, pin, rule, label, summaryKey) => {
      let exactPinSeen = false;
      let pinnedGroupSeen = false;
      for (const members of groups.values()) {
        if (members.length < 2) continue;
        const pages = members.map((m) => m.rel).sort();
        const length = members[0].length;
        const pinnedMembers = pages.filter((p) =>
          pin.pages.includes(p)).length;
        if (pinnedMembers >= 2) pinnedGroupSeen = true;
        const exactPin = pages.length === pin.pages.length &&
          pages.every((p, i) => p === [...pin.pages].sort()[i]) &&
          length === pin.length;
        if (exactPin) {
          exactPinSeen = true;
          summary[summaryKey] += pages.length;
          continue;
        }
        add("meta-social", "site/" + pages[0],
          rule + ": " + label + " shared by " + pages.length +
          " pages (normalized length " + length + "): " +
          pages.map((p) => "site/" + p).join(", ") +
          " (value withheld)");
      }
      const pinnedPresent = pin.pages.filter((p) =>
        presentPages.has(p)).length;
      if (pinnedPresent === pin.pages.length && !exactPinSeen &&
          !pinnedGroupSeen)
        add("meta-social", "site/" + pin.pages[0],
          rule + "-pin-stale: all " + pin.pages.length +
          " pinned known-legacy pages are present but the pinned " +
          "duplicate " + label + " group (normalized length " +
          pin.length + ") no longer exists; update " +
          "PINNED_META_LEGACY");
    };
    duplicateCheck(titleGroups, PINNED_META_LEGACY.duplicateTitle,
      "meta/duplicate-title", "title",
      "metaPinnedDuplicateTitlePages");
    duplicateCheck(descriptionGroups,
      PINNED_META_LEGACY.duplicateDescription,
      "meta/duplicate-description", "meta description",
      "metaPinnedDuplicateDescriptionPages");
  }

  /* ---- structured-data (A98): JSON-LD + hreflang + robots-meta ---- */
  {
    const isPlainObject = (v) =>
      v !== null && typeof v === "object" && !Array.isArray(v);
    const scriptType = (tag) =>
      (parseAttrs(tag).get("type") ?? "").split(";")[0]
        .trim().toLowerCase();
    const validateNode = (rel, node, requireContext) => {
      if (!isPlainObject(node)) {
        add("structured-data", "site/" + rel,
          "sd/jsonld-node-shape: JSON-LD node is not an object " +
          "(value withheld)");
        return;
      }
      if (requireContext) {
        const ctx = node["@context"];
        const ctxOk = (typeof ctx === "string" && ctx.trim() !== "") ||
          (isPlainObject(ctx) && Object.keys(ctx).length > 0) ||
          (Array.isArray(ctx) && ctx.length > 0);
        if (!ctxOk)
          add("structured-data", "site/" + rel,
            "sd/jsonld-context: top-level JSON-LD node has no " +
            "non-empty @context (value withheld)");
      }
      const hasGraph = Object.prototype.hasOwnProperty.call(
        node, "@graph");
      if (Object.prototype.hasOwnProperty.call(node, "@type")) {
        const type = node["@type"];
        const typeOk = (typeof type === "string" &&
            type.trim() !== "") ||
          (Array.isArray(type) && type.length > 0 &&
            type.every((t) => typeof t === "string" &&
              t.trim() !== ""));
        if (typeOk) summary.sdJsonLdTypedNodes += 1;
        else
          add("structured-data", "site/" + rel,
            "sd/jsonld-type-shape: @type is not a non-empty " +
            "string or array of non-empty strings " +
            "(value withheld)");
      } else if (!hasGraph) {
        add("structured-data", "site/" + rel,
          "sd/jsonld-type-missing: JSON-LD node carries no " +
          "@type (value withheld)");
      }
      if (hasGraph) {
        const graph = node["@graph"];
        if (!Array.isArray(graph) || graph.length === 0)
          add("structured-data", "site/" + rel,
            "sd/jsonld-graph-shape: @graph is not a non-empty " +
            "array (value withheld)");
        else
          for (const item of graph) validateNode(rel, item, false);
      }
    };
    const CONTRADICTIONS = [
      ["index", "noindex"], ["follow", "nofollow"],
      ["all", "none"], ["all", "noindex"], ["all", "nofollow"],
      ["none", "index"], ["none", "follow"],
    ];
    const validateRobotsContent = (rel, content) => {
      const tokens = String(content).toLowerCase()
        .split(/[\s,]+/).filter(Boolean);
      if (tokens.length === 0) {
        add("structured-data", "site/" + rel,
          "sd/robots-empty: robots meta content is empty");
        return;
      }
      const seen = new Set(tokens);
      if (seen.size !== tokens.length)
        add("structured-data", "site/" + rel,
          "sd/robots-duplicate: robots meta carries " +
          tokens.length + " directive(s), " + seen.size +
          " unique (values withheld)");
      let unknown = 0;
      let badParam = 0;
      for (const token of seen) {
        if (ROBOTS_META_TOKENS.has(token)) continue;
        if (/^max-(?:snippet|video-preview):(?:-1|\d+)$/.test(token) ||
            /^max-image-preview:(?:none|standard|large)$/.test(token) ||
            /^unavailable_after:\d{4}-\d{2}-\d{2}$/.test(token))
          continue;
        if (/^(?:max-snippet|max-video-preview|max-image-preview|unavailable_after):/
              .test(token))
          badParam += 1;
        else
          unknown += 1;
      }
      if (unknown > 0)
        add("structured-data", "site/" + rel,
          "sd/robots-vocab: " + unknown + " robots directive(s) " +
          "outside the controlled vocabulary (values withheld)");
      if (badParam > 0)
        add("structured-data", "site/" + rel,
          "sd/robots-param: " + badParam + " parameterized " +
          "robots directive(s) with a malformed value " +
          "(values withheld)");
      const clashes = CONTRADICTIONS.filter(
        ([a, b]) => seen.has(a) && seen.has(b));
      if (clashes.length > 0)
        add("structured-data", "site/" + rel,
          "sd/robots-contradiction: contradictory directive " +
          "pair(s): " +
          clashes.map(([a, b]) => a + "+" + b).join(", "));
    };
    const hreflangByPage = new Map(); /* rel -> [{href, targetRel}] */
    for (const file of htmlFiles) {
      const rel = siteRel(file);
      const html = readText(file);
      if (html === null) continue; /* inventory already named it */
      const noindex = pageNoindex.get(rel) === true;
      /* JSON-LD lives in script bodies, which markup() strips;
       * read the raw page with comments removed so a commented-
       * out block cannot count (or hide). */
      const uncommented = html.replace(/<!--[\s\S]*?-->/g, "");
      const openings = (uncommented.match(
          /<script\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) || [])
        .filter((tag) => scriptType(tag) === "application/ld+json");
      const blocks = [...uncommented.matchAll(
          /<script\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/script\s*>/gi)]
        .filter((m) =>
          scriptType("<script" + m[1] + ">") ===
            "application/ld+json")
        .map((m) => m[2]);
      summary.sdJsonLdBlocks += blocks.length;
      if (blocks.length > 0) summary.sdJsonLdPages += 1;
      if (openings.length !== blocks.length)
        add("structured-data", "site/" + rel,
          "sd/jsonld-unclosed: " + openings.length +
          " JSON-LD script opening(s) but " + blocks.length +
          " closed block(s)");
      const jsonLdPin = Object.prototype.hasOwnProperty.call(
        PINNED_JSONLD_NOINDEX, rel)
        ? PINNED_JSONLD_NOINDEX[rel] : null;
      if (jsonLdPin !== null) {
        if (noindex && blocks.length > 0)
          summary.sdPinnedNoindexJsonLdPages += 1;
        else
          add("structured-data", "site/" + rel,
            "sd/jsonld-pin-stale: pinned noindex JSON-LD page " +
            "is now " + (noindex ? "noindex" : "indexable") +
            " with " + blocks.length + " block(s); update " +
            "PINNED_JSONLD_NOINDEX (pinned reason: " +
            jsonLdPin + ")");
      } else if (noindex && blocks.length > 0) {
        add("structured-data", "site/" + rel,
          "sd/jsonld-noindex: noindex page carries " +
          blocks.length + " JSON-LD block(s) and no pinned " +
          "exception");
      }
      const normalizedBlocks = blocks.map((b) =>
        b.replace(/\s+/g, " ").trim());
      if (new Set(normalizedBlocks).size !== normalizedBlocks.length)
        add("structured-data", "site/" + rel,
          "sd/jsonld-duplicate: " + blocks.length +
          " JSON-LD block(s), " +
          new Set(normalizedBlocks).size +
          " unique (values withheld)");
      for (const block of blocks) {
        if (block.trim() === "") {
          add("structured-data", "site/" + rel,
            "sd/jsonld-empty: JSON-LD block is empty");
          continue;
        }
        let data = null;
        let parsed = true;
        try { data = JSON.parse(block); } catch { parsed = false; }
        if (!parsed) {
          add("structured-data", "site/" + rel,
            "sd/jsonld-parse: JSON-LD block (" +
            Buffer.byteLength(block, "utf8") +
            " bytes) does not parse as JSON (value withheld)");
          continue;
        }
        if (Array.isArray(data)) {
          if (data.length === 0)
            add("structured-data", "site/" + rel,
              "sd/jsonld-shape: top-level JSON-LD array is empty");
          for (const item of data) validateNode(rel, item, true);
        } else if (isPlainObject(data)) {
          validateNode(rel, data, true);
        } else {
          add("structured-data", "site/" + rel,
            "sd/jsonld-shape: top-level JSON-LD is not an object " +
            "or array of objects (value withheld)");
        }
      }

      const body = markup(html);
      /* Hreflang alternates. */
      const entries = [];
      const seenLangs = new Set();
      let duplicateLangs = 0;
      for (const tag of body.match(
          /<link\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) || []) {
        const attrs = parseAttrs(tag);
        if (!attrs.has("hreflang")) continue;
        summary.sdHreflangLinks += 1;
        const lang = (attrs.get("hreflang") ?? "").trim();
        const href = (attrs.get("href") ?? "").trim();
        const relTokens = (attrs.get("rel") ?? "").toLowerCase()
          .split(/\s+/).filter(Boolean);
        if (!relTokens.includes("alternate"))
          add("structured-data", "site/" + rel,
            "sd/hreflang-rel: hreflang link without " +
            "rel=alternate (values withheld)");
        if (lang.toLowerCase() !== "x-default" &&
            !HREFLANG_RE.test(lang))
          add("structured-data", "site/" + rel,
            "sd/hreflang-value: hreflang value is not " +
            "well-formed (normalized length " + lang.length +
            "; value withheld)");
        if (seenLangs.has(lang.toLowerCase())) duplicateLangs += 1;
        seenLangs.add(lang.toLowerCase());
        let targetRel = null;
        if (!href) {
          add("structured-data", "site/" + rel,
            "sd/hreflang-href: hreflang link has no href");
        } else if (!/^https:\/\//i.test(href)) {
          add("structured-data", "site/" + rel,
            "sd/hreflang-href: hreflang href is not a " +
            "fully-qualified https URL (value withheld)");
        } else if (href === SELF_ORIGIN ||
            href.startsWith(SELF_ORIGIN + "/")) {
          const resolved = resolveLocal(siteDir, "",
            href.split("#")[0].split("?")[0]);
          if (resolved.error)
            add("structured-data", "site/" + rel,
              "sd/hreflang-target: hreflang alternate inside " +
              "the canonical base resolves to no file in site/ " +
              "(value withheld)");
          else
            targetRel = resolved.rel;
        }
        entries.push({ href, targetRel });
      }
      if (duplicateLangs > 0)
        add("structured-data", "site/" + rel,
          "sd/hreflang-duplicate: " + duplicateLangs +
          " duplicate hreflang value(s) on one page " +
          "(values withheld)");
      if (entries.length > 0) {
        summary.sdHreflangPages += 1;
        if (noindex)
          add("structured-data", "site/" + rel,
            "sd/hreflang-noindex: noindex page carries " +
            entries.length + " hreflang alternate(s)");
        if (!entries.some((e) => e.href === selfUrl(rel)))
          add("structured-data", "site/" + rel,
            "sd/hreflang-self: " + entries.length +
            " hreflang alternate(s) but none is " +
            "self-referential (values withheld)");
      }
      hreflangByPage.set(rel, entries);

      /* Robots-meta vocabulary (A94 owns the at-most-one
       * generic robots meta count and noindex classification;
       * bot-specific counts are owned here). */
      const botCounts = new Map();
      for (const tag of body.match(
          /<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) || []) {
        const attrs = parseAttrs(tag);
        const name = (attrs.get("name") ?? "").trim().toLowerCase();
        if (name === "robots") {
          summary.sdRobotsMetas += 1;
          validateRobotsContent(rel, attrs.get("content") ?? "");
        } else if (ROBOTS_BOT_NAMES.has(name)) {
          summary.sdBotRobotsMetas += 1;
          botCounts.set(name, (botCounts.get(name) ?? 0) + 1);
          validateRobotsContent(rel, attrs.get("content") ?? "");
        }
      }
      for (const count of botCounts.values())
        if (count > 1)
          add("structured-data", "site/" + rel,
            "sd/robots-bot-count: expected at most 1 " +
            "bot-specific robots meta per bot name, found " +
            count);
    }
    /* Hreflang reciprocity for alternates inside site/: the
     * target page must carry an alternate back to this page. */
    for (const [rel, entries] of hreflangByPage)
      for (const entry of entries) {
        if (entry.targetRel === null || entry.targetRel === rel)
          continue;
        const back = hreflangByPage.get(entry.targetRel) ?? [];
        if (!back.some((e) => e.href === selfUrl(rel)))
          add("structured-data", "site/" + rel,
            "sd/hreflang-reciprocity: alternate site/" +
            entry.targetRel + " carries no hreflang link back " +
            "to this page (values withheld)");
      }
  }

  /* ---- asset-weight + asset-orphan (A92) ---- */
  const assetRows = [];
  {
    const sizes = new Map();
    for (const file of siteFiles) {
      let bytes = 0;
      try { bytes = fs.statSync(file).size; } catch { /* unreadable:
        inventory/other checks name it; count 0 here */ }
      sizes.set(siteRel(file), bytes);
    }
    const sources = new Map(); /* rel -> Set of source classes */
    const mark = (rel, source) => {
      if (!sizes.has(rel)) return;
      if (!sources.has(rel)) sources.set(rel, new Set());
      sources.get(rel).add(source);
    };
    const dirOf = (rel) => path.posix.dirname(rel) === "."
      ? "" : path.posix.dirname(rel);
    const isExternal = (raw) =>
      /^(?:data|mailto|tel|blob|javascript|vbscript):/i.test(raw) ||
      (/^https?:\/\//i.test(raw) && raw !== SELF_ORIGIN &&
        !raw.startsWith(SELF_ORIGIN + "/")) ||
      isProtocolRelative(decodeEntities(raw));
    /* Resolve + mark; optionally name an unresolved local ref.
     * Detail carries the ref path part only (query/fragment
     * stripped), never file contents. */
    const reference = (fromRel, rawValue, source, nameMissing) => {
      const raw = String(rawValue).replace(/&amp;/g, "&").trim();
      if (!raw || raw.startsWith("#") || isExternal(raw)) return;
      const pathPart = raw.split("#")[0].split("?")[0];
      if (!pathPart) return;
      let decoded = pathPart;
      try { decoded = decodeURIComponent(pathPart); }
      catch { /* keep raw */ }
      const resolved = resolveLocal(siteDir, dirOf(fromRel), decoded);
      if (resolved.error) {
        if (nameMissing)
          add("asset-weight", "site/" + fromRel,
            "referenced file missing: " + pathPart +
            " (" + source + " reference resolves to no file in site/)");
      } else {
        mark(resolved.rel, source);
      }
    };
    /* HTML: href/src mark only (internal-link names misses);
     * meta content, srcset, poster and inline-style url() are
     * named here because no other check covers them. */
    for (const file of htmlFiles) {
      const rel = siteRel(file);
      const html = readText(file);
      if (html === null) continue;
      const body = markup(html);
      for (const m of body.matchAll(
          /(?<![-\w])(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi))
        reference(rel, m[2] ?? m[3] ?? m[4] ?? "", "html", false);
      for (const m of body.matchAll(
          /(?<![-\w])(?:srcset|poster)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
        const value = m[1] ?? m[2] ?? "";
        for (const candidate of value.split(","))
          reference(rel, candidate.trim().split(/\s+/)[0] || "",
            "html", true);
      }
      for (const m of body.matchAll(/<meta\b[^>]*>/gi)) {
        const cm = m[0].match(/content\s*=\s*"([^"]*)"/i) ||
          m[0].match(/content\s*=\s*'([^']*)'/i);
        if (!cm) continue;
        const raw = cm[1].trim();
        if (raw === SELF_ORIGIN || raw.startsWith(SELF_ORIGIN + "/") ||
            raw === BASE_PATH || raw.startsWith(BASE_PATH + "/"))
          reference(rel, raw, "html-meta", true);
      }
      for (const m of body.matchAll(
          /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\)/gi))
        reference(rel, (m[1] ?? m[2] ?? m[3] ?? "").trim(),
          "html-style", true);
    }
    /* CSS url() / @import. */
    for (const file of siteFiles.filter((f) => f.endsWith(".css"))) {
      const rel = siteRel(file);
      const css = readText(file);
      if (css === null) continue;
      for (const m of css.matchAll(
          /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\)/gi))
        reference(rel, (m[1] ?? m[2] ?? m[3] ?? "").trim(), "css", true);
      for (const m of css.matchAll(/@import\s+(?:"([^"]*)"|'([^']*)')/gi))
        reference(rel, m[1] ?? m[2] ?? "", "css", true);
    }
    /* JS path-like string literals: mark-only (see header limits).
     * A literal may be relative to the script, the site root, or
     * the page directory above assets/; first resolution wins. */
    for (const file of siteFiles.filter((f) => f.endsWith(".js"))) {
      const rel = siteRel(file);
      const js = readText(file);
      if (js === null) continue;
      const jsDir = dirOf(rel);
      const parentDir = jsDir === "" ? "" : dirOf(jsDir);
      for (const m of js.matchAll(
          /"([^"\\\n]{1,200})"|'([^'\\\n]{1,200})'|`([^`\\$]{1,200})`/g)) {
        const raw = (m[1] ?? m[2] ?? m[3] ?? "").trim();
        if (!raw || raw.includes(" ") || isExternal(raw) ||
            raw.startsWith("#")) continue;
        if (!/[./]/.test(raw)) continue;
        if (!/\.(?:js|css|json|html|svg|png|jpe?g|woff2|xml|txt|webmanifest)(?:[?#].*)?$/i
              .test(raw) && !raw.endsWith("/")) continue;
        const pathPart = raw.split("#")[0].split("?")[0];
        for (const base of [jsDir, "", parentDir]) {
          const resolved = resolveLocal(siteDir, base, pathPart);
          if (!resolved.error) {
            if (resolved.rel !== rel) mark(resolved.rel, "js");
            break;
          }
        }
      }
    }
    /* Sitemap locs (sitemap check names misses). */
    if (sitemapText !== null)
      for (const m of sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g))
        reference("sitemap.xml", m[1].trim(), "sitemap", false);
    /* SW precache (sw-precache check names misses/stale). */
    const precached = new Set();
    if (precache !== null)
      for (const entry of precache) {
        const rel = entry === "./" ? "index.html"
          : entry.endsWith("/") ? entry + "index.html" : entry;
        precached.add(rel);
        mark(rel, "sw-precache");
      }
    /* SHA256SUMS manifest entries under site/ (sha256sums check
     * names misses/mismatches). */
    if (manifestText !== null)
      for (const line of manifestText.split("\n")) {
        const m = /^[0-9a-f]{64}  site\/(.+)$/.exec(line);
        if (m) mark(m[1], "manifest");
      }
    /* Web app manifest icons/start_url, if one is ever shipped. */
    for (const file of siteFiles.filter((f) =>
        f.endsWith(".webmanifest") ||
        path.basename(f) === "manifest.json")) {
      const rel = siteRel(file);
      const text = readText(file);
      let data = null;
      try { data = JSON.parse(text); } catch { /* named below */ }
      if (data === null) {
        add("asset-weight", "site/" + rel,
          "web app manifest is not valid JSON");
        continue;
      }
      if (typeof data.start_url === "string")
        reference(rel, data.start_url, "web-manifest", true);
      for (const icon of Array.isArray(data.icons) ? data.icons : [])
        if (icon && typeof icon.src === "string")
          reference(rel, icon.src, "web-manifest", true);
    }
    /* robots.txt Sitemap lines + platform entrypoints. */
    const robotsText = readText(path.join(siteDir, "robots.txt"));
    if (robotsText !== null)
      for (const m of robotsText.matchAll(/^Sitemap:\s*(\S+)/gim))
        reference("robots.txt", m[1], "robots", true);
    for (const rel of ASSET_ENTRYPOINTS)
      if (sizes.has(rel)) mark(rel, "entrypoint");

    summary.assetFiles = sizes.size;
    if (sizes.size === 0)
      add("asset-weight", "site", "no files found under site/");
    for (const rel of [...sizes.keys()].sort()) {
      const bytes = sizes.get(rel);
      const srcs = [...(sources.get(rel) ?? [])].sort();
      const row = {
        path: "site/" + rel, bytes,
        referenced: srcs.length > 0,
        precached: precached.has(rel), sources: srcs,
      };
      assetRows.push(row);
      summary.assetTotalBytes += bytes;
      if (bytes > summary.assetLargestBytes) {
        summary.assetLargestBytes = bytes;
        summary.assetLargestPath = row.path;
      }
      if (row.referenced) summary.assetReferencedFiles += 1;
      else {
        summary.assetUnreferencedFiles += 1;
        summary.assetUnreferencedBytes += bytes;
        if (!Object.prototype.hasOwnProperty.call(
              PINNED_UNREFERENCED, rel))
          add("asset-orphan", row.path,
            "unreferenced shipped file not in pinned set: " +
            bytes + " bytes (relink it, remove it by owner " +
            "decision, or pin it with a classification)");
      }
      if (row.precached) {
        summary.assetPrecachedFiles += 1;
        summary.assetPrecachedBytes += bytes;
      }
      if (row.referenced &&
          Object.prototype.hasOwnProperty.call(PINNED_UNREFERENCED, rel))
        add("asset-orphan", row.path,
          "stale pin: pinned unreferenced file is now referenced " +
          "via " + srcs.join(", ") + "; update PINNED_UNREFERENCED");
    }
    if (summary.assetTotalBytes > ASSET_TOTAL_BUDGET_BYTES)
      add("asset-weight", "site",
        "total shipped bytes " + summary.assetTotalBytes +
        " exceed pinned budget " + ASSET_TOTAL_BUDGET_BYTES +
        " by " + (summary.assetTotalBytes - ASSET_TOTAL_BUDGET_BYTES) +
        " bytes");
    if (summary.assetLargestBytes > ASSET_LARGEST_BUDGET_BYTES)
      add("asset-weight", summary.assetLargestPath,
        "largest shipped file " + summary.assetLargestBytes +
        " bytes exceeds pinned budget " +
        ASSET_LARGEST_BUDGET_BYTES + " bytes");
  }

  /* ---- media-asset (A106) ----
   * Runs after A92 so the referenced/unreferenced split is
   * A92's classification, tallied for the media subset —
   * never a second reference scan that could contradict it.
   * Orphan findings stay A92's (asset-orphan) alone. */
  const mediaAsset = mediaAssetAudit.auditTree(root, {
    referenced: new Set(assetRows.filter((r) => r.referenced)
      .map((r) => r.path.slice("site/".length))),
    pinnedUnreferenced: new Set(Object.keys(PINNED_UNREFERENCED)),
  });
  for (const key of Object.keys(mediaAsset.summary))
    summary[key] = mediaAsset.summary[key];
  for (const finding of mediaAsset.findings)
    add("media-asset", finding.path, finding.detail);

  /* ---- text-encoding (A108) ----
   * Byte-level encoding of shipped text; independent of
   * A92/A106 classification (binary exclusion is by its
   * own extension/magic tables). */
  const textEncoding = textEncodingAudit.auditTree(root);
  for (const key of Object.keys(textEncoding.summary))
    summary[key] = textEncoding.summary[key];
  for (const finding of textEncoding.findings)
    add("text-encoding", finding.path, finding.detail);

  /* ---- script-loading (A110) ----
   * How each page's scripts and resource hints load,
   * derived from the page's own markup and CSP; target
   * resolution deliberately overlaps internal-link so the
   * loading consequence is named here too. */
  const scriptLoading = scriptLoadingAudit.auditTree(root);
  for (const key of Object.keys(scriptLoading.summary))
    summary[key] = scriptLoading.summary[key];
  for (const finding of scriptLoading.findings)
    add("script-loading", finding.path, finding.detail);

  /* ---- js-syntax (A112) ----
   * Parseability + import-graph resolution of the
   * shipped JS itself; load-kind derivation reuses
   * A110's page scanner inside the tool. */
  const jsSyntax = jsSyntaxAudit.auditTree(root);
  for (const key of Object.keys(jsSyntax.summary))
    summary[key] = jsSyntax.summary[key];
  for (const finding of jsSyntax.findings)
    add("js-syntax", finding.path, finding.detail);

  /* ---- pwa-manifest (A114) ----
   * Manifest/installability semantics plus the icon/
   * theme surface that exists today; the pinned manifest
   * absence is tallied, never silently passed. */
  const pwaManifest = pwaManifestAudit.auditTree(root);
  for (const key of Object.keys(pwaManifest.summary))
    summary[key] = pwaManifest.summary[key];
  for (const finding of pwaManifest.findings)
    add("pwa-manifest", finding.path, finding.detail);

  /* ---- font-loading (A116) ----
   * Font-loading semantics over pages, CSS and shipped
   * font files; CSP font/style consistency derived from
   * each page's own loads. */
  const fontLoading = fontLoadingAudit.auditTree(root);
  for (const key of Object.keys(fontLoading.summary))
    summary[key] = fontLoading.summary[key];
  for (const finding of fontLoading.findings)
    add("font-loading", finding.path, finding.detail);

  /* ---- storage-key (A118) ----
   * Browser-storage key inventory over shipped JS and
   * inline scripts; per-module surface/key/dynamic pins
   * in tools/storage-key-audit.js. */
  const storageKey = storageKeyAudit.auditTree(root);
  for (const key of Object.keys(storageKey.summary))
    summary[key] = storageKey.summary[key];
  for (const finding of storageKey.findings)
    add("storage-key", finding.path, finding.detail);

  /* ---- network-surface (A120) ----
   * Network API + URL-literal inventory over shipped JS
   * and inline scripts; per-module API/target/origin
   * pins in tools/network-surface-audit.js. */
  const networkSurface = networkSurfaceAudit.auditTree(root);
  for (const key of Object.keys(networkSurface.summary))
    summary[key] = networkSurface.summary[key];
  for (const finding of networkSurface.findings)
    add("network-surface", finding.path, finding.detail);

  /* ---- form-input (A122) ----
   * Form/input semantics over shipped HTML; silent-
   * fallback control defects (unknown type, implicit
   * submit button, dangling association, incoherent
   * constraints) fail closed. A87 naming and A100
   * structure stay their own checks. */
  const formInput = formInputAudit.auditTree(root);
  for (const key of Object.keys(formInput.summary))
    summary[key] = formInput.summary[key];
  for (const finding of formInput.findings)
    add("form-input", finding.path, finding.detail);

  /* ---- attribute-applicability (A124) ----
   * Attribute applicability over shipped HTML; an
   * attribute browsers ignore on that element (or in
   * that input type state), and any unclassified
   * attribute, fail closed. The six pinned autocomplete
   * cases live in the audit tool. */
  const attributeApplicability =
    attributeApplicabilityAudit.auditTree(root);
  for (const key of Object.keys(
      attributeApplicability.summary))
    summary[key] = attributeApplicability.summary[key];
  for (const finding of attributeApplicability.findings)
    add("attribute-applicability", finding.path,
      finding.detail);

  /* ---- aria-semantics (A126) ----
   * ARIA semantics over shipped HTML; unknown aria
   * attributes/roles, invalid values, inapplicable
   * non-global aria attributes, dangling references,
   * focusable aria-hidden subtrees, and explicit
   * widget roles missing required properties, names,
   * or owned roles fail closed. The sixteen pinned
   * cases live in the audit tool. */
  const ariaSemantics = ariaSemanticsAudit.auditTree(root);
  for (const key of Object.keys(ariaSemantics.summary))
    summary[key] = ariaSemantics.summary[key];
  for (const finding of ariaSemantics.findings)
    add("aria-semantics", finding.path, finding.detail);

  /* ---- table-semantics (A128) ----
   * Native table content model and header association
   * over shipped HTML; unnamed data tables, misplaced
   * captions/sections/cells, unscoped or empty header
   * cells, invalid spans, dangling headers references,
   * layout-role incoherence, ragged rows, unassociated
   * data cells, and aria grid values disagreeing with
   * the native grid fail closed. The eight pinned
   * disclosure cases live in the audit tool. */
  const tableSemantics =
    tableSemanticsAudit.auditTree(root);
  for (const key of Object.keys(tableSemantics.summary))
    summary[key] = tableSemantics.summary[key];
  for (const finding of tableSemantics.findings)
    add("table-semantics", finding.path, finding.detail);

  /* ---- focus-semantics (A130) ----
   * Tabindex values and focus coherence over shipped
   * HTML; positive/invalid/redundant tabindex,
   * interactive elements removed from the tab order,
   * noninteractive tab stops, focus intent defeated by
   * hidden/inert/inline-display subtrees or aimed into
   * aria-hidden subtrees, accesskey grammar/collisions,
   * autofocus excess beyond A122 and incoherence,
   * skip-link target/position defects, and
   * contenteditable/hidden/inert value traps fail
   * closed. The seven pinned compiled-page skip-link
   * cases live in the audit tool. */
  const focusSemantics =
    focusSemanticsAudit.auditTree(root);
  for (const key of Object.keys(focusSemantics.summary))
    summary[key] = focusSemantics.summary[key];
  for (const finding of focusSemantics.findings)
    add("focus-semantics", finding.path, finding.detail);

  /* ---- list-semantics (A132) ----
   * Native list content model over shipped HTML;
   * orphan items, stray list children, nested lists
   * outside li, dl group/order/completeness defects,
   * empty lists and items, stray list text, ol/li
   * attribute value defects, list-family role
   * incoherence, and aria position/level values
   * disagreeing with the native list fail closed. The
   * one pinned research search-results case lives in
   * the audit tool. */
  const listSemantics =
    listSemanticsAudit.auditTree(root);
  for (const key of Object.keys(listSemantics.summary))
    summary[key] = listSemantics.summary[key];
  for (const finding of listSemantics.findings)
    add("list-semantics", finding.path, finding.detail);

  /* ---- disclosure-dialog (A134) ----
   * Native disclosure/dialog content model and invoker
   * coherence over shipped HTML; orphan/misplaced/
   * duplicate summaries, empty summary/details/dialog/
   * popover shells, open boolean-value traps, broken
   * exclusive-accordion name groups, unnamed dialogs,
   * popover/command invokers resolving nowhere or to
   * the wrong kind of target, aria-expanded
   * contradicting the native open state, disclosure
   * role incoherence, and dialog-method forms outside
   * a dialog fail closed. The one pinned research
   * sheet-dialog case lives in the audit tool. */
  const disclosureDialog =
    disclosureDialogAudit.auditTree(root);
  for (const key of Object.keys(disclosureDialog.summary))
    summary[key] = disclosureDialog.summary[key];
  for (const finding of disclosureDialog.findings)
    add("disclosure-dialog", finding.path,
      finding.detail);

  /* ---- svg-semantics (A136) ----
   * Inline SVG semantics over shipped HTML; unnamed
   * non-decorative roots and role=img elements, dead
   * names on decorative roots, role incoherence,
   * aria-hidden/focusable/tabindex grammar and focus
   * coherence inside SVG, title/desc placement,
   * multiplicity and emptiness, empty ids, unresolved
   * use/fragment/aria references, viewBox/dimension/
   * preserveAspectRatio/xmlns grammar, script/style/
   * foreignObject/event-handler/javascript:/external
   * loads inside inline SVG, unnamed SVG links,
   * unknown aria attributes, and empty svg shells
   * fail closed. Zero defects and zero pins on the
   * a6a8155 tree; the rules live in the audit tool. */
  const svgSemantics = svgSemanticsAudit.auditTree(root);
  for (const key of Object.keys(svgSemantics.summary))
    summary[key] = svgSemantics.summary[key];
  for (const finding of svgSemantics.findings)
    add("svg-semantics", finding.path, finding.detail);

  /* ---- landmark-nav (A138) ----
   * Landmark/navigation semantics over shipped HTML;
   * main missing beside other landmarks, duplicate or
   * nested banner/main/contentinfo, nested navigation,
   * landmarks inside navigation, unnamed navigation/
   * complementary/region/form landmarks, duplicated
   * unnamed search, role-word names, one name shared
   * across roles, aria-hidden/empty landmarks,
   * navigation without links, search without a search
   * control, form landmark without controls, breadcrumb/
   * pagination naming and current-page coherence,
   * duplicate aria-current in one nav, current=page
   * outside navigation, skip links landing off main,
   * landmark roles on controls, and top-level landmark
   * order defects fail closed. The ten pinned compiled-
   * page/research cases live in the audit tool. */
  const landmarkNav = landmarkNavAudit.auditTree(root);
  for (const key of Object.keys(landmarkNav.summary))
    summary[key] = landmarkNav.summary[key];
  for (const finding of landmarkNav.findings)
    add("landmark-nav", finding.path, finding.detail);

  /* ---- link-text (A140) ----
   * Link-text / anchor semantics over shipped HTML;
   * unnamed and image-only-unnamed links, generic,
   * symbol-only, and raw-URL names, one name pointing
   * at several hrefs, one destination plus visible
   * text carrying several names, empty/fragment-only/
   * query-only/whitespace hrefs, missing same-page
   * fragment targets, unwarned or lying new-tab
   * warnings, target typos and redundant _self,
   * generic/redundant image alt, label-in-name
   * mismatch, redundant aria-label, title-only and
   * redundant title names, and mailto/tel name
   * incoherence fail closed. The 137 pinned naming-
   * debt cases live in the audit tool. */
  const linkText = linkTextAudit.auditTree(root);
  for (const key of Object.keys(linkText.summary))
    summary[key] = linkText.summary[key];
  for (const finding of linkText.findings)
    add("link-text", finding.path, finding.detail);

  /* ---- text-semantics (A142) ----
   * Inline text semantics over shipped HTML; datetime
   * grammar/coherence, abbr expansion, address content
   * model, cite URL shape, data/meter/progress/output
   * value coherence, dfn duplication, inline emptiness,
   * redundant emphasis nesting, u/link confusion, cite
   * raw URL, inline lang shape/redundancy, and bdo dir
   * fail closed. Measured clean on the ceee14e tree;
   * zero known-legacy pins live in the audit tool. */
  const textSemantics = textSemanticsAudit.auditTree(root);
  for (const key of Object.keys(textSemantics.summary))
    summary[key] = textSemantics.summary[key];
  for (const finding of textSemantics.findings)
    add("text-semantics", finding.path, finding.detail);

  /* ---- heading-sectioning (A144) ----
   * Heading outline and sectioning coherence over
   * shipped HTML; exactly one h1, h1 first and at page
   * level, empty/aria-hidden/duplicate/generic headings,
   * heading inside interactive content, block content in
   * a heading, aria-level mismatch, semantics-removing
   * roles, role=heading coherence, untitled/empty
   * section/article, header/footer nesting and scoped
   * emptiness, hgroup shape, and sectioning-name
   * coherence fail closed. A87 heading-skip, A126 aria,
   * A138 landmarks, A142 address stay theirs. The 10
   * pinned known-legacy occurrences live in the audit
   * tool. */
  const headingSectioning =
    headingSectioningAudit.auditTree(root);
  for (const key of Object.keys(headingSectioning.summary))
    summary[key] = headingSectioning.summary[key];
  for (const finding of headingSectioning.findings)
    add("heading-sectioning", finding.path,
      finding.detail);

  findings.sort((a, b) =>
    a.check < b.check ? -1 : a.check > b.check ? 1
    : a.path < b.path ? -1 : a.path > b.path ? 1
    : a.detail < b.detail ? -1 : a.detail > b.detail ? 1 : 0);
  return { ok: findings.length === 0, summary, findings,
    assets: assetRows };
}

function main(argv) {
  let root = path.join(__dirname, "..");
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") json = true;
    else if (argv[i] === "--root" && argv[i + 1]) root = argv[++i];
    else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log("Usage: node tools/release-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error("release-audit: unknown argument: " + argv[i]);
      console.error("Usage: node tools/release-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = audit(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("release-audit: " + (result.ok ? "PASS" : "FAIL") +
      " (" + result.findings.length + " finding(s))");
    console.log("  sha256sums entries: " + s.sha256Entries +
      "; precache entries: " + s.precacheEntries +
      "; html pages: " + s.htmlPages +
      "; source JS: " + s.sourceJsFiles +
      "; sitemap urls: " + s.sitemapUrls +
      "; internal refs: " + s.internalRefs +
      "; _blank anchors: " + s.blankTargetAnchors +
      "; external refs: " + s.externalRefs +
      "; protocol-relative refs: " + s.protocolRelativeRefs);
    console.log("  a11y images: " + s.a11yImages +
      "; buttons: " + s.a11yButtons +
      "; form controls: " + s.a11yFormControls +
      "; headings: " + s.a11yHeadings +
      "; known-legacy pinned occurrences: " + s.a11yKnownLegacy);
    console.log("  html-structure: " + s.hsElements +
      " elements; forms " + s.hsForms +
      "; iframes " + s.hsIframes +
      "; interactive elements " + s.hsInteractive +
      "; known-legacy pinned occurrences: " + s.hsKnownLegacy);
    console.log("  css: " + s.cssFiles + " files, " +
      s.cssInlineBlocks + " inline style blocks, " +
      s.cssBlocks + " blocks; url() refs " + s.cssUrlRefs +
      " (local " + s.cssLocalUrls + ", fragment " +
      s.cssFragmentUrls + "); @imports " + s.cssImports +
      "; @charsets " + s.cssCharsets +
      "; known-legacy pinned occurrences: " + s.cssKnownLegacy);
    console.log("  json-data: " + s.jsonFiles + " files (" +
      s.jsonKnownFiles + " known, " + s.jsonUnknownFiles +
      " unknown), " + s.jsonBytes + " bytes; signals " +
      s.jsonSignals + "; status entries " +
      s.jsonStatusEntries + "; seed milestones " +
      s.jsonSeedMilestones + ", checklists " +
      s.jsonSeedChecklists + " (" + s.jsonSeedChecklistItems +
      " items), list items " + s.jsonSeedListItems +
      ", conflicts " + s.jsonSeedConflicts +
      ", differences " + s.jsonSeedDifferences +
      "; seed.js twin checked " + s.jsonSeedJsTwin +
      "; known-legacy pinned occurrences: " +
      s.jsonKnownLegacy);
    console.log("  media-asset: " + s.mediaFiles + " files (" +
      s.mediaJpeg + " jpeg, " + s.mediaSvg + " svg, " +
      s.mediaPng + " png, " + s.mediaGif + " gif, " +
      s.mediaWebp + " webp, " + s.mediaIco + " ico, " +
      s.mediaAvif + " avif, " + s.mediaMp4 + " mp4, " +
      s.mediaWebm + " webm), " + s.mediaBytes + " bytes; " +
      "dimensions parsed " + s.mediaDimensionParsed +
      "; embedded data images " + s.mediaEmbeddedDataImages +
      "; duplicate-content " + s.mediaDuplicateFiles +
      "; referenced " + s.mediaReferenced +
      ", unreferenced " + s.mediaUnreferenced + " (" +
      s.mediaPinnedUnreferenced + " pinned); " +
      "known-legacy pinned occurrences: " + s.mediaKnownLegacy);
    console.log("  text-encoding: " + s.textFiles + " files (" +
      s.textHtml + " html, " + s.textJs + " js, " +
      s.textCss + " css, " + s.textSvg + " svg, " +
      s.textJson + " json, " + s.textTxt + " txt, " +
      s.textXml + " xml, " + s.textMd + " md, " +
      s.textWebmanifest + " webmanifest, " +
      s.textMarkerFiles + " marker), " + s.textBytes +
      " bytes; empty " + s.textEmptyFiles +
      "; binary excluded " + s.textBinaryExcluded +
      "; line endings lf-only " + s.textLfFiles +
      ", crlf-only " + s.textCrlfFiles +
      ", none " + s.textNoLineEndingFiles +
      "; known-legacy pinned occurrences: " +
      s.textKnownLegacy);
    console.log("  script-loading: " + s.slPages +
      " pages; scripts " + s.slScripts + " (" +
      s.slScriptSrcLocal + " local src, " +
      s.slScriptSrcExternal + " external, " +
      s.slInlineExecutable + " inline executable, " +
      s.slInlineData + " inline data); module " +
      s.slModuleScripts + ", defer " + s.slDeferScripts +
      ", async " + s.slAsyncScripts + ", nomodule " +
      s.slNomoduleScripts + "; head scripts " +
      s.slHeadScripts + " (" + s.slRenderBlockingHead +
      " render-blocking), body classic " +
      s.slBodyClassicScripts + "; hints " + s.slHints +
      " (" + s.slPreload + " preload, " +
      s.slModulepreload + " modulepreload, " +
      s.slPreconnect + " preconnect, " + s.slDnsPrefetch +
      " dns-prefetch); CSP hashes " + s.slCspHashes +
      ", inline hashed " + s.slInlineHashed +
      "; known-legacy pinned occurrences: " +
      s.slKnownLegacy);
    console.log("  js-syntax: " + s.jsFiles + " files, " +
      s.jsBytes + " bytes; expected classic " +
      s.jsClassicExpected + ", module " +
      s.jsModuleExpected + ", both " + s.jsBothExpected +
      ", unknown-kind " + s.jsUnknownKind +
      "; parseable both goals " + s.jsBothParseable +
      ", module-only " + s.jsModuleOnlySyntax +
      ", classic-only " + s.jsClassicOnlySyntax +
      "; imports static " + s.jsStaticImports +
      ", re-exports " + s.jsReexports + ", dynamic " +
      s.jsDynamicImports + " (literal " +
      s.jsDynamicLiteral + ", unknown " +
      s.jsDynamicUnknown + "); local specifiers " +
      s.jsLocalSpecifiers + ", resolved " +
      s.jsResolvedSpecifiers + "; import.meta " +
      s.jsImportMeta + "; exported names " +
      s.jsExportedNames + "; require() calls " +
      s.jsRequireCalls + "; inline scripts " +
      s.jsInlineScripts + " (classic " +
      s.jsInlineClassic + ", module " + s.jsInlineModule +
      "), data blocks " + s.jsInlineData +
      "; known-legacy pinned occurrences: " +
      s.jsKnownLegacy);
    console.log("  pwa-manifest: " + s.pwaPages +
      " pages; manifest files " + s.pwaManifestFiles +
      ", links " + s.pwaManifestLinks + " on " +
      s.pwaManifestLinkedPages + " page(s), absence pinned " +
      s.pwaManifestAbsentPinned + ", manifest icons " +
      s.pwaManifestIcons + "; theme-color metas " +
      s.pwaThemeColorMetas + " on " + s.pwaThemeColorPages +
      " page(s), values " + s.pwaThemeColorValues +
      ", minority pages " + s.pwaThemeMinorityPages +
      " (pinned " + s.pwaThemeMinorityPinned +
      "); icon links " + s.pwaIconLinks + " on " +
      s.pwaIconPages + " page(s), targets " +
      s.pwaIconTargets + ", apple-touch " +
      s.pwaAppleTouchIcons + " on " + s.pwaAppleTouchPages +
      " page(s), mask " + s.pwaMaskIcons +
      ", sizes declared " + s.pwaIconSizesDeclared +
      ", dimensions checked " + s.pwaDimensionsChecked +
      "; apple title/status/capable " + s.pwaAppleTitleMetas +
      "/" + s.pwaAppleStatusBarMetas + "/" +
      s.pwaAppleCapableMetas + ", mobile capable " +
      s.pwaMobileCapableMetas + ", msapplication " +
      s.pwaMsApplicationMetas +
      "; CSP manifest-src none/self/other " +
      s.pwaCspManifestNonePages + "/" +
      s.pwaCspManifestSelfPages + "/" +
      s.pwaCspManifestOtherPages +
      "; known-legacy pinned occurrences: " +
      s.pwaKnownLegacy);
    console.log("  font-loading: " + s.fontPages +
      " pages; css files " + s.fontCssFiles +
      " (" + s.fontUnloadedCssFiles + " unloaded)" +
      ", inline style blocks " + s.fontInlineStyleBlocks +
      "; stylesheet links " + s.fontStylesheetLinks +
      " (" + s.fontLocalStylesheets + " local, " +
      s.fontGoogleLinks + " google-fonts on " +
      s.fontGooglePages + " page(s), " +
      s.fontGoogleFamilies + " families)" +
      "; preconnects " + s.fontPreconnectLinks +
      "; font preloads " + s.fontPreloads +
      "; @font-face rules " + s.fontFaceRules +
      ", families " + s.fontFaceFamilies +
      "; src urls " + s.fontSrcUrls +
      " (" + s.fontSrcLocalUrls + " local)" +
      ", local() items " + s.fontSrcLocalItems +
      "; font files " + s.fontFiles +
      ", " + s.fontBytes + " bytes" +
      "; stacks judged " + s.fontStacks +
      " (" + s.fontStacksGeneric + " with generic, " +
      s.fontStacksUnresolvedVar + " unresolved var)" +
      "; referenced families " + s.fontReferencedFamilies +
      " (" + s.fontKnownLocalFamiliesUsed + " known-local)" +
      "; CSP font-src self/none/google/other " +
      s.fontCspFontSelfPages + "/" + s.fontCspFontNonePages +
      "/" + s.fontCspFontGooglePages + "/" +
      s.fontCspFontOtherPages +
      ", style-src self/none/google/other " +
      s.fontCspStyleSelfPages + "/" +
      s.fontCspStyleNonePages + "/" +
      s.fontCspStyleGooglePages + "/" +
      s.fontCspStyleOtherPages +
      "; known-legacy pinned occurrences: " +
      s.fontKnownLegacy);
    console.log("  storage-key: " + s.storageJsFiles +
      " js files (" + s.storageHandWrittenFiles +
      " hand-written, " + s.storageCompiledFiles +
      " compiled), inline scripts " +
      s.storageInlineScripts + "; modules with storage " +
      s.storageModulesWithStorage +
      "; local sites " + s.storageLocalSites +
      " (get " + s.storageLocalGet + ", set " +
      s.storageLocalSet + ", remove " +
      s.storageLocalRemove + ", ref " + s.storageLocalRef +
      "), session sites " + s.storageSessionSites +
      " (get " + s.storageSessionGet + ", set " +
      s.storageSessionSet + ", ref " +
      s.storageSessionRef + "), injected sites " +
      s.storageInjectedSites + " (get " +
      s.storageInjectedGet + ", set " +
      s.storageInjectedSet + ", remove " +
      s.storageInjectedRemove + "), cache sites " +
      s.storageCacheSites + " (open " +
      s.storageCacheOpen + ", delete " +
      s.storageCacheDelete + ", keys " +
      s.storageCacheKeys + "); indexeddb sites " +
      s.storageIndexedDbSites + ", adjacent sites " +
      s.storageAdjacentSites + ", enumeration " +
      s.storageEnumerationSites + ", obfuscated " +
      s.storageObfuscatedSites +
      "; distinct keys local " +
      s.storageDistinctLocalKeys + ", session " +
      s.storageDistinctSessionKeys + ", cache " +
      s.storageDistinctCacheNames + ", compiled " +
      s.storageDistinctCompiledKeys + "; key refs " +
      s.storageKeyRefs + " (pattern " +
      s.storagePatternRefs + "); dynamic-key sites " +
      s.storageDynamicSites + "; direct-write sites " +
      s.storageDirectWriteSites +
      ", injected-write sites " +
      s.storageInjectedWriteSites +
      "; governed-helper calls " + s.storageHelperCalls +
      "; quarantine regexes " +
      s.storageQuarantineRegexes +
      "; known-legacy pinned occurrences: " +
      s.storageKnownLegacy);
    console.log("  network-surface: " + s.netJsFiles +
      " js files (" + s.netHandWrittenFiles +
      " hand-written, " + s.netCompiledFiles +
      " compiled), inline scripts " + s.netInlineScripts +
      "; modules with api " + s.netModulesWithApi +
      ", with url literals " + s.netModulesWithUrlLiterals +
      "; api sites " + s.netApiSites +
      " (fetch call/member/ref " + s.netFetchCall + "/" +
      s.netFetchMember + "/" + s.netFetchRef +
      ", xhr " + s.netXhr + ", xhr-open " + s.netXhrOpen +
      ", websocket " + s.netWebSocket +
      ", eventsource " + s.netEventSource +
      ", send-beacon " + s.netSendBeacon +
      ", import-scripts " + s.netImportScripts +
      ", worker " + s.netWorker +
      ", request " + s.netRequest +
      ", rtc " + s.netRtc +
      ", web-transport " + s.netWebTransport +
      ", sw-register " + s.netSwRegister +
      ", service-worker-ref " + s.netServiceWorkerRef +
      "); targets same-origin " + s.netTargetSameOrigin +
      ", allowlisted " + s.netTargetAllowlisted +
      ", other " + s.netTargetOther +
      ", scheme " + s.netTargetScheme +
      ", dynamic " + s.netTargetDynamic +
      "; url literals " + s.netUrlLiterals +
      " (same-origin " + s.netLiteralSameOrigin +
      ", allowlisted " + s.netLiteralAllowlisted +
      ", other " + s.netLiteralOther +
      ", pattern " + s.netPatternLiterals +
      ", scheme " + s.netSchemeLiterals +
      "); distinct origins " + s.netDistinctOrigins +
      " (allowlisted " + s.netDistinctAllowlistedOrigins +
      ", other " + s.netDistinctOtherOrigins +
      "); allowlist origins " + s.netAllowlistOrigins +
      "; api-name strings " + s.netApiStrings +
      "; credential urls " + s.netCredentialUrls +
      "; known-legacy pinned occurrences: " +
      s.netKnownLegacy);
    console.log("  form-input: " + s.fiPages +
      " pages; forms " + s.fiForms +
      "; inputs " + s.fiInputs +
      " (" + s.fiInputTypes + " types, " +
      s.fiNumericInputs + " numeric, " +
      s.fiFileInputs + " file)" +
      "; selects " + s.fiSelects +
      " (" + s.fiOptions + " options, " +
      s.fiOptgroups + " optgroups, " +
      s.fiSelectedOptions + " selected)" +
      "; textareas " + s.fiTextareas +
      "; buttons " + s.fiButtons +
      "; labels " + s.fiLabels +
      "; fieldsets " + s.fiFieldsets +
      "; datalists " + s.fiDatalists +
      "; outputs " + s.fiOutputs +
      "; controls " + s.fiControls +
      " (" + s.fiFormOwnedControls + " form-owned)" +
      "; required " + s.fiRequired +
      "; disabled " + s.fiDisabled +
      "; readonly " + s.fiReadonly +
      "; checked " + s.fiChecked +
      "; autocomplete attrs " + s.fiAutocompleteAttrs +
      "; pattern attrs " + s.fiPatternAttrs +
      "; known-legacy pinned occurrences: " +
      s.fiKnownLegacy);
    console.log("  attribute-applicability: " +
      s.aaPages + " pages; elements " + s.aaElements +
      "; attributes " + s.aaAttributes +
      " (" + s.aaDistinctAttributes + " distinct, " +
      s.aaCheckedAttributes +
      " applicability-checked, " +
      s.aaGlobalAttributes + " global, " +
      s.aaDataAttributes + " data-*, " +
      s.aaAriaAttributes + " aria-*, " +
      s.aaEventHandlerAttributes + " on*, " +
      s.aaCustomElementAttributes +
      " custom-element)" +
      "; foreign elements skipped " +
      s.aaForeignElements +
      "; inapplicable " + s.aaInapplicableAttributes +
      " (unknown " + s.aaUnknownAttributes + ")" +
      "; known-legacy pinned occurrences: " +
      s.aaKnownLegacy);
    console.log("  aria-semantics: " +
      s.arPages + " pages; elements " + s.arElements +
      "; aria attributes " + s.arAriaAttributes +
      " (" + s.arDistinctAriaAttributes + " distinct)" +
      "; role attributes " + s.arRoleAttributes +
      " (" + s.arDistinctRoles + " distinct roles)" +
      "; references " + s.arReferences +
      " (dangling " + s.arDanglingReferences + ")" +
      "; aria-hidden elements " +
      s.arAriaHiddenElements +
      "; live regions " + s.arLiveRegions +
      "; landmarks " + s.arLandmarks +
      "; foreign elements skipped " +
      s.arForeignElements +
      "; custom elements " + s.arCustomElements +
      "; known-legacy pinned occurrences: " +
      s.arKnownLegacy);
    console.log("  table-semantics: " +
      s.tbPages + " pages; elements " + s.tbElements +
      "; tables " + s.tbTables +
      " (" + s.tbDataTables + " data, " +
      s.tbLayoutTables + " layout)" +
      "; captions " + s.tbCaptions +
      "; sections " + s.tbSections +
      "; rows " + s.tbRows +
      "; cells " + s.tbCells +
      " (" + s.tbHeaderCells + " header)" +
      "; colgroups " + s.tbColgroups +
      "; cols " + s.tbCols +
      "; headers references " + s.tbHeadersReferences +
      "; scope attributes " + s.tbScopeAttributes +
      "; span attributes " + s.tbSpanAttributes +
      "; foreign elements skipped " +
      s.tbForeignElements +
      "; custom elements " + s.tbCustomElements +
      "; known-legacy pinned occurrences: " +
      s.tbKnownLegacy);
    console.log("  focus-semantics: " +
      s.fcPages + " pages; elements " + s.fcElements +
      "; tabindex attributes " +
      s.fcTabindexAttributes +
      "; tabbable " + s.fcTabbable +
      "; programmatic-focusable " +
      s.fcProgrammaticFocusable +
      "; natively interactive " +
      s.fcNativeInteractive +
      "; accesskey attributes " +
      s.fcAccesskeyAttributes +
      "; autofocus attributes " +
      s.fcAutofocusAttributes +
      "; skip links " + s.fcSkipLinks +
      "; hidden attributes " + s.fcHiddenAttributes +
      "; inert attributes " + s.fcInertAttributes +
      "; contenteditable attributes " +
      s.fcContenteditableAttributes +
      "; foreign elements skipped " +
      s.fcForeignElements +
      "; custom elements " + s.fcCustomElements +
      "; known-legacy pinned occurrences: " +
      s.fcKnownLegacy);
    console.log("  list-semantics: " +
      s.lsPages + " pages; elements " + s.lsElements +
      "; lists " + s.lsLists +
      " (" + s.lsUnorderedLists + " ul, " +
      s.lsOrderedLists + " ol, " +
      s.lsMenus + " menu, " +
      s.lsDescriptionLists + " dl)" +
      "; items " + s.lsItems +
      "; terms " + s.lsTerms +
      "; definitions " + s.lsDefinitions +
      "; dl groups " + s.lsGroups +
      "; nested lists " + s.lsNestedLists +
      "; start attributes " + s.lsStartAttributes +
      "; reversed attributes " +
      s.lsReversedAttributes +
      "; ol type attributes " + s.lsTypeAttributes +
      "; li value attributes " + s.lsValueAttributes +
      "; role=list " + s.lsRoleList +
      "; role=listitem " + s.lsRoleListitem +
      "; aria-setsize " + s.lsSetsizeAttributes +
      "; aria-posinset " + s.lsPosinsetAttributes +
      "; aria-level " + s.lsLevelAttributes +
      "; foreign elements skipped " +
      s.lsForeignElements +
      "; custom elements " + s.lsCustomElements +
      "; known-legacy pinned occurrences: " +
      s.lsKnownLegacy);
    console.log("  disclosure-dialog: " +
      s.dcPages + " pages; elements " + s.dcElements +
      "; details " + s.dcDetails +
      "; summaries " + s.dcSummaries +
      "; dialogs " + s.dcDialogs +
      "; popovers " + s.dcPopovers +
      "; open details " + s.dcOpenDetails +
      "; open dialogs " + s.dcOpenDialogs +
      "; named details " + s.dcNamedDetails +
      " (" + s.dcNameGroups + " name groups)" +
      "; popovertarget invokers " +
      s.dcPopovertargetInvokers +
      "; popovertargetaction attributes " +
      s.dcPopovertargetactionAttributes +
      "; command invokers " + s.dcCommandInvokers +
      "; commandfor attributes " +
      s.dcCommandforAttributes +
      "; aria-expanded summaries " +
      s.dcAriaExpandedSummaries +
      "; dialog form methods " + s.dcDialogFormMethods +
      "; role=dialog/alertdialog " + s.dcRoleDialog +
      "; foreign elements skipped " +
      s.dcForeignElements +
      "; custom elements " + s.dcCustomElements +
      "; known-legacy pinned occurrences: " +
      s.dcKnownLegacy);
    console.log("  svg-semantics: " +
      s.svPages + " pages; html elements " +
      s.svHtmlElements +
      "; svg roots " + s.svRoots +
      "; nested svg " + s.svNested +
      "; svg elements " + s.svElements +
      "; decorative roots " + s.svDecorativeRoots +
      "; named roots " + s.svNamedRoots +
      "; role=img/graphics-symbol " +
      s.svRoleImgElements +
      "; titles " + s.svTitles +
      "; descs " + s.svDescs +
      "; uses " + s.svUses +
      "; links " + s.svLinks +
      "; images " + s.svImages +
      "; text elements " + s.svTextElements +
      "; viewBoxes " + s.svViewBoxes +
      "; width/height attributes " +
      s.svDimensionAttributes +
      "; ids inside svg " + s.svIdsInsideSvg +
      "; fragment references " + s.svFragmentReferences +
      "; aria-hidden=true " + s.svAriaHiddenTrue +
      "; focusable attributes " +
      s.svFocusableAttributes +
      "; tabindex attributes " + s.svTabindexAttributes +
      "; math elements skipped " + s.svMathElements +
      "; known-legacy pinned occurrences: " +
      s.svKnownLegacy);
    console.log("  landmark-nav: " +
      s.lmPages + " pages; elements " + s.lmElements +
      "; visible landmarks " + s.lmLandmarks +
      " (banner " + s.lmBanner +
      ", contentinfo " + s.lmContentinfo +
      ", main " + s.lmMain +
      ", navigation " + s.lmNavigation +
      ", complementary " + s.lmComplementary +
      ", region " + s.lmRegion +
      ", search " + s.lmSearch +
      ", form " + s.lmForm + ")" +
      "; named " + s.lmNamedLandmarks +
      ", unnamed " + s.lmUnnamedLandmarks +
      "; hidden landmarks " + s.lmHiddenLandmarks +
      "; aria-hidden landmarks " +
      s.lmAriaHiddenLandmarks +
      "; explicit landmark roles " +
      s.lmExplicitLandmarkRoles +
      "; headers " + s.lmHeaders +
      " (scoped " + s.lmScopedHeaders + ")" +
      "; footers " + s.lmFooters +
      " (scoped " + s.lmScopedFooters + ")" +
      "; nav elements " + s.lmNavElements +
      "; aside elements " + s.lmAsideElements +
      "; main elements " + s.lmMainElements +
      "; sections " + s.lmSections +
      " (named " + s.lmNamedSections + ")" +
      "; forms " + s.lmForms +
      " (named " + s.lmNamedForms + ")" +
      "; breadcrumb navs " + s.lmBreadcrumbNavs +
      "; pagination navs " + s.lmPaginationNavs +
      "; aria-current=page " + s.lmAriaCurrentPage +
      "; skip links " + s.lmSkipLinks +
      "; pages with main/banner/contentinfo/" +
      "navigation " + s.lmPagesWithMain + "/" +
      s.lmPagesWithBanner + "/" +
      s.lmPagesWithContentinfo + "/" +
      s.lmPagesWithNavigation +
      "; foreign elements skipped " +
      s.lmForeignElements +
      "; custom elements " + s.lmCustomElements +
      "; known-legacy pinned occurrences: " +
      s.lmKnownLegacy);
    console.log("  link-text: " +
      s.ltPages + " pages; elements " + s.ltElements +
      "; anchors " + s.ltAnchors +
      " (without href " + s.ltAnchorsWithoutHref + ")" +
      "; areas " + s.ltAreas +
      "; links " + s.ltLinks +
      " (judged " + s.ltJudgedLinks +
      ", hidden " + s.ltHiddenLinks +
      ", aria-hidden " + s.ltAriaHiddenLinks + ")" +
      "; named " + s.ltNamedLinks +
      "; aria-label " + s.ltAriaLabelLinks +
      "; aria-labelledby " + s.ltAriaLabelledbyLinks +
      "; title " + s.ltTitleLinks +
      "; image-only " + s.ltImageOnlyLinks +
      "; images in links " + s.ltImagesInLinks +
      "; svg in links " + s.ltSvgInLinks +
      "; external " + s.ltExternalLinks +
      "; internal " + s.ltInternalLinks +
      "; fragment " + s.ltFragmentLinks +
      "; hash-route " + s.ltHashRouteLinks +
      "; mailto " + s.ltMailtoLinks +
      "; tel " + s.ltTelLinks +
      "; other-scheme " + s.ltOtherSchemeLinks +
      "; dangerous-scheme (A86-owned) " +
      s.ltDangerousSchemeLinks +
      "; target=_blank " + s.ltTargetBlankLinks +
      " (warned " + s.ltTargetBlankWarnedLinks + ")" +
      "; skip links " + s.ltSkipLinks +
      "; same-href multiple-names extra (inventory) " +
      s.ltSameHrefMultipleNamesExtra +
      "; duplicate-name groups " +
      s.ltDuplicateNameGroups +
      "; long names (>100 chars) " + s.ltLongNameLinks +
      "; foreign elements skipped " +
      s.ltForeignElements +
      "; custom elements " + s.ltCustomElements +
      "; known-legacy pinned occurrences: " +
      s.ltKnownLegacy);
    console.log("  text-semantics: " +
      s.tsPages + " pages; elements " + s.tsElements +
      "; time " + s.tsTimes +
      " (datetime " + s.tsTimesWithDatetime + ")" +
      "; ins/del " + s.tsInsDel +
      "; abbr " + s.tsAbbrs +
      " (title " + s.tsAbbrsWithTitle + ")" +
      "; address " + s.tsAddresses +
      "; blockquote " + s.tsBlockquotes +
      "; q " + s.tsQuotes +
      "; cite attrs " + s.tsCiteAttrs +
      "; data " + s.tsDatas +
      "; meter " + s.tsMeters +
      "; progress " + s.tsProgresses +
      "; output " + s.tsOutputs +
      "; dfn " + s.tsDfns +
      "; em/strong " + s.tsEmphasis +
      "; b/i/u/s/small " + s.tsPresentational +
      "; code/kbd/samp/var " + s.tsCodeLike +
      "; mark/sub/sup " + s.tsMarkSubSup +
      "; cite elements " + s.tsCiteElements +
      "; wbr " + s.tsWbrs +
      "; bdi/bdo " + s.tsBdiBdo +
      "; inline lang " + s.tsInlineLang +
      "; html lang " + s.tsHtmlLang +
      "; hidden inline (emptiness-exempt) " +
      s.tsHiddenInline +
      "; foreign elements skipped " +
      s.tsForeignElements +
      "; custom elements " + s.tsCustomElements +
      "; known-legacy pinned occurrences: " +
      s.tsKnownLegacy);
    console.log("  heading-sectioning: " +
      s.hsecPages + " pages; elements " + s.hsecElements +
      "; headings " + s.hsecHeadings +
      " (visible " + s.hsecHeadingsVisible +
      ", hidden " + s.hsecHeadingsHidden +
      ", aria-hidden " + s.hsecHeadingsAriaHidden +
      ", in sectioning roots " + s.hsecHeadingsInRoots +
      "); h1 " + s.hsecH1s +
      "; role=heading " + s.hsecRoleHeadings +
      "; section " + s.hsecSections +
      "; article " + s.hsecArticles +
      "; aside " + s.hsecAsides +
      "; nav " + s.hsecNavs +
      "; header " + s.hsecHeaders +
      "; footer " + s.hsecFooters +
      "; address " + s.hsecAddresses +
      "; hgroup " + s.hsecHgroups +
      "; main " + s.hsecMains +
      "; search " + s.hsecSearches +
      "; sectioning named " + s.hsecSectioningNamed +
      "; foreign elements skipped " +
      s.hsecForeignElements +
      "; custom elements " + s.hsecCustomElements +
      "; known-legacy pinned occurrences: " +
      s.hsecKnownLegacy);
    console.log("  assets: " + s.assetFiles + " files, " +
      s.assetTotalBytes + " bytes total (budget " +
      ASSET_TOTAL_BUDGET_BYTES + "); largest " +
      (s.assetLargestPath || "(none)") + " " + s.assetLargestBytes +
      " bytes (budget " + ASSET_LARGEST_BUDGET_BYTES +
      "); referenced " + s.assetReferencedFiles +
      "; unreferenced " + s.assetUnreferencedFiles + " files, " +
      s.assetUnreferencedBytes + " bytes; precached " +
      s.assetPrecachedFiles + " files, " + s.assetPrecachedBytes +
      " bytes");
    console.log("  sitemap/robots/canonical: " +
      s.handWrittenPages + " hand-written pages, " +
      s.compiledLegacyPages + " compiled legacy; indexable " +
      s.indexablePages + ", noindex " + s.noindexPages +
      "; sitemap-covered " + s.sitemapCoveredPages +
      ", pinned-excluded " + s.sitemapPinnedExcludedPages +
      "; canonical links " + s.canonicalLinks +
      "; robots Sitemap directives " + s.robotsSitemapDirectives);
    console.log("  meta/social: " + s.metaTitles + " titles, " +
      s.metaDescriptions + " descriptions; og pages " +
      s.metaOgPages + " (" + s.metaOgCompletePages + " complete, " +
      s.metaOgPinnedIncompletePages + " pinned-incomplete); " +
      "twitter pages " + s.metaTwitterPages + ", cards " +
      s.metaTwitterCards + "; pinned duplicate title pages " +
      s.metaPinnedDuplicateTitlePages +
      ", duplicate description pages " +
      s.metaPinnedDuplicateDescriptionPages +
      ", pinned no-description pages " +
      s.metaPinnedNoDescriptionPages);
    console.log("  structured-data: " + s.sdJsonLdBlocks +
      " JSON-LD block(s) on " + s.sdJsonLdPages + " page(s), " +
      s.sdJsonLdTypedNodes + " typed node(s), pinned noindex " +
      s.sdPinnedNoindexJsonLdPages + "; hreflang links " +
      s.sdHreflangLinks + " on " + s.sdHreflangPages +
      " page(s); robots metas " + s.sdRobotsMetas +
      ", bot-specific " + s.sdBotRobotsMetas);
    console.log("  grader " + GRADER_PATH + " sha256: " +
      (s.graderSha256 || "(missing)") +
      (s.graderSha256 === s.graderPinnedSha256 ? " (matches frozen pin)"
        : " (PIN MISMATCH, pinned " + s.graderPinnedSha256 + ")"));
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " + f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = { audit, GRADER_PATH, GRADER_SHA256,
  EXPECTED_SIGNAL_IDS, ASSET_TOTAL_BUDGET_BYTES,
  ASSET_LARGEST_BUDGET_BYTES, PINNED_UNREFERENCED,
  COMPILED_LEGACY_PAGES, PINNED_SITEMAP_EXCLUSIONS,
  PINNED_CANONICAL_CONSOLIDATIONS, PINNED_NO_DESCRIPTION,
  PINNED_META_LEGACY, META_TITLE_MIN, META_TITLE_MAX,
  META_DESCRIPTION_MIN, META_DESCRIPTION_MAX,
  TWITTER_CARD_VALUES, PINNED_JSONLD_NOINDEX,
  ROBOTS_META_TOKENS, ROBOTS_BOT_NAMES };
