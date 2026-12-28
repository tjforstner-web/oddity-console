"use strict";
/* ApexVoidX A114: PWA / web-app-manifest + installability
 * static audit over site/.
 *
 * Deterministic, offline, pure-Node, read-only. Wired into
 * tools/release-audit.js as the `pwa-manifest` check and
 * runnable standalone, the same integration shape as the
 * A100/A102/A104/A106/A108/A110/A112 audits. Fail-closed:
 * every rule below produces a named finding with a count;
 * findings carry path + rule name + counts only, never a
 * manifest value, URL, colour, name, or parser message (a
 * shipped string could carry a secret, and a value is a
 * value like any other). Nothing is fetched; no browser
 * runs, so physical installability stays owner item A8.
 *
 * Coverage was checked against the existing gate first.
 * A92 marks web-manifest start_url/icon references for its
 * referenced/orphan split and names an unparseable
 * .webmanifest/manifest.json, but validates no manifest
 * member; A104 owns the known shipped JSON data files
 * (a manifest is not one of them); A96 owns title/
 * description/og/twitter meta, not theme-color or the
 * apple-mobile-web-app family; A106 owns media magic/
 * structure/dimensions, not whether a declared icon size
 * matches the image it points at; internal-link resolves
 * href/src generically, without icon/manifest semantics;
 * A37/A40 pin the exact CSP text in tests (manifest-src
 * 'none' today) but derive no consequence from it. None
 * of them would catch a manifest that ships tomorrow with
 * a missing name, a start_url escaping the deployed
 * /oddity-console/ base or outside its scope, a browser-
 * display (non-installable) declaration, a malformed
 * theme/background colour, an icon whose declared sizes
 * lie about its pixels, a maskable purpose typo, an
 * external or javascript:/data: URL in a manifest member,
 * a rel=manifest link the page CSP blocks, or theme-color
 * / apple-touch-icon drift between pages. A114 owns
 * exactly that surface, reusing A110's page scanner, CSP
 * parser and reference classifier, A104's strict JSON
 * parser (duplicate keys are defects, not last-wins), and
 * A106's media dimension reader instead of re-deriving
 * any of them.
 *
 * Measured on the 1acb18b tree: NO web app manifest is
 * shipped — 0 manifest files (no .webmanifest, no
 * manifest.json, no *manifest*.json), 0 rel=manifest
 * links on 21 pages, and manifest-src 'none' in the CSP
 * meta of all 21 pages (A37 pins that text; the
 * images/icon-192.png variant is pinned unreferenced in
 * A92 as "icon variant, no web manifest shipped"). That
 * absence is a deliberate known state, pinned explicitly
 * below as PINNED_MANIFEST_ABSENCE and surfaced in every
 * summary/CLI line as pwaManifestAbsentPinned — never a
 * silent pass. Adopting a manifest is therefore a
 * reviewed change: the file must be linked, must satisfy
 * every member rule below, the linking pages' CSP must
 * stop blocking it (manifest-csp-blocked), and the
 * real-tree pins in tests/a114-pwa-manifest-audit.test.js
 * (absence flag, file/link counts) must be updated in
 * the same change. A manifest file nobody links
 * (manifest-unlinked) or a link to a missing/external/
 * scheme target fails closed today, absence pin or not.
 *
 * What does exist is checked as shipped: 36 icon links on
 * 20 of 21 pages (28 rel=icon, 8 apple-touch-icon, 0
 * mask-icon; the noindex scanner stub has none), 5
 * distinct resolved icon targets, 8 declared icon sizes
 * (the 32x32 PNG on the 404 page and seven hand-written
 * root pages) all matching actual pixels, every
 * apple-touch-icon resolving to the same 180x180 PNG.
 * 12 theme-color metas on 12 pages in exactly 2 values:
 * the modal value on 9 pages (seven compiled legacy
 * pages plus intelligence/ and research/) and a minority
 * value on the 3 hand-written pages pinned in
 * PINNED_THEME_MINORITY_PAGES (home, domains/,
 * domains/crypto/). A page joining the minority without
 * a pin, or introducing a third value, is a finding;
 * shrinkage of the pinned split is caught by the exact
 * real-tree counts in the tests (the pinned pages are
 * hand-written paths that synthetic fixtures also use,
 * so — unlike the compiled-page pins — absence of the
 * shape in a fixture cannot stale-trip the gate; the
 * test counts are what keep that tolerance honest).
 * The seven compiled legacy pages carry
 * apple-mobile-web-app-title + -status-bar-style metas
 * (7 + 7) but no apple-touch-icon: that shape is pinned
 * exactly in KNOWN_LEGACY as apple-meta-without-icon,
 * never hand-edited; growth, shrinkage, or a fix without
 * a pin update is a stale-pin finding, and a pinned page
 * absent from the tree does not trip its pin (synthetic
 * fixtures), with the tests asserting every pinned page
 * exists in the real tree. 0 capable metas
 * (apple-mobile-web-app-capable / mobile-web-app-capable),
 * 0 msapplication metas. No defect requiring a site/
 * change was found, so zero site/ bytes changed, no
 * CACHE_VERSION bump (A90), no hash-pin update.
 *
 * Manifest policy if one is ever shipped (fail-closed,
 * site-specific, deliberately stricter than the spec
 * minimum so adoption is one reviewed decision): name
 * and short_name both present (trimmed lengths 1-100 and
 * 1-30), start_url present and resolving inside the
 * deployed base to a shipped page, scope (or the
 * start_url directory default) containing start_url,
 * display present and installable (standalone/minimal-ui/
 * fullscreen; display=browser is named separately),
 * theme_color and background_color both present and
 * valid CSS colours, icons present with at least one
 * raster icon actually covering 192x192 and one covering
 * 512x512 (purpose any/maskable; monochrome and SVG do
 * not count toward coverage), every URL member local
 * under /oddity-console/ (related_applications store
 * URLs are the one documented external exception;
 * dangerous schemes fail everywhere), unknown top-level
 * members fail until classified here, and a linking
 * page's theme-color meta must agree with theme_color.
 *
 * Rules (count = defects of that class in the file/page):
 *   inventory            no HTML pages under site/, or an
 *                        unreadable page/manifest/icon.
 *   manifest-link-external
 *                        rel=manifest href http(s) or
 *                        protocol-relative off-origin.
 *   manifest-link-scheme rel=manifest href with a non-
 *                        http(s) scheme (data:/blob:/
 *                        javascript:/file:/...).
 *   manifest-link-unresolved
 *                        rel=manifest href empty, missing,
 *                        escaping site/, or root-absolute
 *                        outside the deployed base.
 *   manifest-link-duplicate
 *                        more than one rel=manifest on a
 *                        page (extras; browsers use the
 *                        first and ignore the rest).
 *   manifest-unlinked    manifest file no page links to.
 *   manifest-csp-blocked page links a manifest its CSP
 *                        effective manifest-src (else
 *                        default-src) does not allow for
 *                        'self' ('none', host-only, or
 *                        'none' combined with others).
 *   manifest-json-invalid
 *                        manifest is not strict JSON, or
 *                        its root is not an object.
 *   manifest-duplicate-key
 *                        duplicate JSON keys (extras).
 *   manifest-unknown-member
 *                        top-level member outside the
 *                        classified set (count = members).
 *   manifest-member-type-invalid
 *                        known optional member (description,
 *                        lang, dir, orientation, categories,
 *                        screenshots/shortcuts/related/
 *                        protocol/share/file/launch shapes,
 *                        ...) with a wrong type/enum/shape.
 *   manifest-name-invalid /
 *   manifest-short-name-invalid
 *                        missing, non-string, empty, or over
 *                        the length bound.
 *   manifest-start-url-invalid
 *                        start_url missing/non-string/empty.
 *   manifest-scope-invalid
 *                        scope present but non-string/empty.
 *   manifest-id-invalid  id present but non-string/empty.
 *   manifest-url-external
 *                        URL member (start_url, scope, id,
 *                        icon/screenshot/shortcut src/url,
 *                        share/file/protocol action) http(s)
 *                        or protocol-relative off-origin, or
 *                        same-origin outside the base is
 *                        escapes, below.
 *   manifest-url-scheme  URL member with a non-http(s)
 *                        scheme (javascript:/data:/blob:/
 *                        file:/...; related_applications
 *                        https store URLs excepted, their
 *                        dangerous schemes still count).
 *   manifest-url-escapes-base
 *                        URL member resolving outside site/
 *                        or root-absolute/same-origin
 *                        outside /oddity-console/.
 *   manifest-url-invalid URL member containing whitespace,
 *                        controls, or backslashes (browsers
 *                        would reinterpret it).
 *   manifest-start-url-unresolved
 *                        start_url (or shortcut url) inside
 *                        the base resolving to no shipped
 *                        page (exact/.html//index.html).
 *   manifest-start-url-outside-scope
 *                        start_url path not under the
 *                        effective scope path.
 *   manifest-display-invalid
 *                        display missing or not a known
 *                        display value.
 *   manifest-display-not-installable
 *                        display=browser (valid member,
 *                        not an installable app display).
 *   manifest-display-override-invalid
 *                        display_override not an array of
 *                        known override values.
 *   manifest-color-invalid
 *                        theme_color/background_color
 *                        missing, non-string, or not a
 *                        valid CSS colour shape (count =
 *                        bad members of the two).
 *   manifest-theme-meta-mismatch
 *                        linking page theme-color meta
 *                        disagreeing with theme_color
 *                        (count = pages, on the page).
 *   manifest-icons-invalid
 *                        icons missing, not an array, or
 *                        empty.
 *   manifest-icon-entry-invalid
 *                        icon/screenshot/shortcut-icon entry
 *                        not an object, src missing/non-
 *                        string/empty, unknown entry member,
 *                        or label/form_factor/platform
 *                        wrong shape.
 *   manifest-icon-sizes-invalid
 *                        sizes missing (icons/screenshots),
 *                        malformed token, duplicate token,
 *                        or "any" on a raster image.
 *   manifest-icon-purpose-invalid
 *                        purpose token outside any/maskable/
 *                        monochrome, or duplicated.
 *   manifest-icon-type-invalid
 *                        type present but not an image/*
 *                        MIME essence.
 *   manifest-icon-type-mismatch
 *                        type essence disagreeing with the
 *                        target extension's image type.
 *   manifest-icon-format icon target extension not a known
 *                        image format.
 *   manifest-icon-unresolved
 *                        icon/screenshot/shortcut-icon src
 *                        inside the base resolving to no
 *                        shipped file.
 *   manifest-icon-size-mismatch
 *                        declared sizes disagreeing with
 *                        actual image dimensions (raster:
 *                        exact, ICO: a declared size must
 *                        be an ICO entry; SVG: "any" or the
 *                        viewBox size), or dimensions
 *                        unparseable where sizes declare.
 *   manifest-icon-coverage
 *                        missing 192/512 raster coverage
 *                        (count = missing thresholds).
 *   theme-color-invalid  theme-color meta content missing,
 *                        empty, or not a CSS colour shape.
 *   theme-color-duplicate
 *                        theme-color repeated for the same
 *                        media value on a page (extras;
 *                        distinct media variants are
 *                        legitimate).
 *   theme-color-inconsistent
 *                        no-media theme-color value is not
 *                        the modal site value and the page
 *                        is not in the pinned minority set.
 *   icon-link-external / icon-link-scheme /
 *   icon-link-unresolved icon/apple-touch/mask-icon href
 *                        external, scheme, or empty/missing/
 *                        escaping/outside-base (img-src is
 *                        'self'; a data: icon is blocked).
 *   icon-sizes-invalid   link sizes malformed/duplicated,
 *                        or "any" on a raster target.
 *   icon-size-mismatch   link declared sizes vs actual
 *                        dimensions (as manifest icons).
 *   icon-type-invalid / icon-type-mismatch /
 *   icon-format          link type/extension coherence
 *                        (as manifest icons).
 *   icon-duplicate       same rel class + resolved target
 *                        + sizes repeated on a page
 *                        (extras).
 *   apple-touch-icon-format
 *                        apple-touch-icon target not PNG
 *                        (iOS ignores SVG apple icons).
 *   apple-touch-icon-size-invalid
 *                        apple-touch-icon actual image not
 *                        square or under 120px.
 *   apple-touch-icon-inconsistent
 *                        apple-touch-icon target is not the
 *                        modal site apple-touch target.
 *   apple-meta-invalid   apple-mobile-web-app-title empty/
 *                        over-length/duplicated, status-bar-
 *                        style unknown/duplicated, or
 *                        application-name empty/duplicated.
 *   apple-meta-without-icon
 *                        apple web-app metas on a page with
 *                        no apple-touch-icon (pinned exact
 *                        on the seven compiled pages).
 *   web-app-capable-invalid
 *                        capable meta value not yes/no, or
 *                        duplicated.
 *   web-app-capable-incoherent
 *                        capable=yes with neither a linked
 *                        manifest nor an apple-touch-icon
 *                        on the page.
 *   mask-icon-invalid    mask-icon color attribute present
 *                        but not a CSS colour, or target
 *                        not SVG.
 *   msapplication-invalid
 *                        msapplication meta shape (TileColor
 *                        colour, duplicate singleton).
 *   msapplication-unresolved
 *                        msapplication TileImage/config
 *                        content resolving to no file, or
 *                        external/scheme.
 *
 * Limits: static only — no browser ran, so whether any
 * browser would offer install, how it crops maskable
 * icons, splash rendering, and physical-device behaviour
 * (owner item A8) are unproven; with no manifest shipped
 * the site is not installable as a PWA today and this
 * audit does not claim otherwise. Colour validation is
 * shape-only (hex/rgb/hsl/named); lab/oklch/color()
 * colours fail closed until classified. Named-colour
 * equivalence is string-normalized only (red vs #ff0000
 * read as different values). Icon dimensions come from
 * A106 header parsing (pixel data never decoded); SVG
 * size truth is its viewBox. Manifest members beyond
 * the classified set, and nested shapes of exotic
 * members (widgets, translations, scope_extensions),
 * are container-checked only. Meta/link tags injected
 * by JS or served via headers are invisible. Same-model
 * tooling is not independent verification; integration
 * is not intelligence; no rating claim follows.
 *
 * Usage:
 *   node tools/pwa-manifest-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditTree } =
 *   require("./tools/pwa-manifest-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");
const scriptLoading = require("./script-loading-audit.js");
const jsonData = require("./json-data-audit.js");
const mediaAsset = require("./media-asset-audit.js");

const BASE_PATH = scriptLoading.BASE_PATH;
const SELF_ORIGIN = scriptLoading.SELF_ORIGIN;

const RULES = [
  "manifest-link-external", "manifest-link-scheme",
  "manifest-link-unresolved", "manifest-link-duplicate",
  "manifest-unlinked", "manifest-csp-blocked",
  "manifest-json-invalid", "manifest-duplicate-key",
  "manifest-unknown-member", "manifest-member-type-invalid",
  "manifest-name-invalid", "manifest-short-name-invalid",
  "manifest-start-url-invalid", "manifest-scope-invalid",
  "manifest-id-invalid", "manifest-url-external",
  "manifest-url-scheme", "manifest-url-escapes-base",
  "manifest-url-invalid", "manifest-start-url-unresolved",
  "manifest-start-url-outside-scope",
  "manifest-display-invalid",
  "manifest-display-not-installable",
  "manifest-display-override-invalid",
  "manifest-color-invalid", "manifest-theme-meta-mismatch",
  "manifest-icons-invalid", "manifest-icon-entry-invalid",
  "manifest-icon-sizes-invalid",
  "manifest-icon-purpose-invalid",
  "manifest-icon-type-invalid",
  "manifest-icon-type-mismatch", "manifest-icon-format",
  "manifest-icon-unresolved", "manifest-icon-size-mismatch",
  "manifest-icon-coverage",
  "theme-color-invalid", "theme-color-duplicate",
  "theme-color-inconsistent",
  "icon-link-external", "icon-link-scheme",
  "icon-link-unresolved", "icon-sizes-invalid",
  "icon-size-mismatch", "icon-type-invalid",
  "icon-type-mismatch", "icon-format", "icon-duplicate",
  "apple-touch-icon-format", "apple-touch-icon-size-invalid",
  "apple-touch-icon-inconsistent", "apple-meta-invalid",
  "apple-meta-without-icon", "web-app-capable-invalid",
  "web-app-capable-incoherent", "mask-icon-invalid",
  "msapplication-invalid", "msapplication-unresolved",
];

/* The pinned known state: no manifest shipped, none
 * linked. Surfaced as pwaManifestAbsentPinned in every
 * summary; the exact real-tree counts are pinned in
 * tests/a114-pwa-manifest-audit.test.js so adopting a
 * manifest updates this pin deliberately, in the open. */
const PINNED_MANIFEST_ABSENCE = {
  manifestFiles: 0, manifestLinks: 0,
};

/* Hand-written pages carrying the minority theme-color
 * value on the 1acb18b tree (modal value: the other 9
 * theme-color pages). See header for why this is an
 * allowlist plus exact test counts rather than a
 * stale-tripping known-legacy pin. Values themselves are
 * never echoed in findings. */
const PINNED_THEME_MINORITY_PAGES = new Set([
  "index.html", "domains/index.html",
  "domains/crypto/index.html",
]);

/* Known-legacy pins: exact path + rule + count, the
 * A108/A110/A112 pattern. The seven compiled legacy SSR
 * pages carry apple-mobile-web-app title/status metas
 * with no apple-touch-icon (build output, no source in
 * this repo, never hand-edited). Growth, shrinkage, or a
 * fix without a pin update is a stale-pin finding. A
 * pinned page absent from the tree does not trip its pin
 * (synthetic fixtures); the A114 tests assert every
 * pinned page exists in the real tree. */
const COMPILED_LEGACY_PAGES = [
  "annexation/index.html", "disclosure/index.html",
  "faq/index.html", "gallery/index.html", "log/index.html",
  "projects/index.html", "story/index.html",
];
const KNOWN_LEGACY = {};
for (const page of COMPILED_LEGACY_PAGES)
  KNOWN_LEGACY["site/" + page] =
    { "apple-meta-without-icon": 1 };

const DISPLAY_VALUES = new Set([
  "fullscreen", "standalone", "minimal-ui", "browser",
]);
const DISPLAY_OVERRIDE_VALUES = new Set([
  "fullscreen", "standalone", "minimal-ui", "browser",
  "window-controls-overlay", "tabbed",
]);
const PURPOSE_VALUES = new Set(["any", "maskable", "monochrome"]);
const ORIENTATION_VALUES = new Set([
  "any", "natural", "landscape", "landscape-primary",
  "landscape-secondary", "portrait", "portrait-primary",
  "portrait-secondary",
]);
const DIR_VALUES = new Set(["ltr", "rtl", "auto"]);
const STATUS_BAR_VALUES = new Set([
  "default", "black", "black-translucent",
]);
const KNOWN_MEMBERS = new Set([
  "name", "short_name", "description", "lang", "dir",
  "start_url", "scope", "id", "display", "display_override",
  "orientation", "theme_color", "background_color", "icons",
  "screenshots", "shortcuts", "categories", "iarc_rating_id",
  "related_applications", "prefer_related_applications",
  "protocol_handlers", "share_target", "file_handlers",
  "launch_handler", "edge_side_panel", "widgets",
  "note_taking", "handle_links", "scope_extensions",
  "translations", "form_factor", "capture_links",
  "serviceworker", "gcm_sender_id", "gcm_user_visible_only",
]);
const ICON_ENTRY_MEMBERS = new Set([
  "src", "sizes", "type", "purpose", "label", "form_factor",
  "platform",
]);
const EXT_IMAGE_TYPE = {
  ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".webp": "image/webp", ".svg": "image/svg+xml",
  ".ico": "image/x-icon", ".avif": "image/avif",
  ".bmp": "image/bmp",
};
const ICO_TYPE_ALIASES = new Set([
  "image/x-icon", "image/vnd.microsoft.icon",
]);
/* CSS named colours (CSS Color 4) + transparent. Shape
 * validation only; currentcolor/system colours are not
 * absolute colours and are rejected for theme/background. */
const NAMED_COLORS = new Set((
  "aliceblue antiquewhite aqua aquamarine azure beige bisque " +
  "black blanchedalmond blue blueviolet brown burlywood " +
  "cadetblue chartreuse chocolate coral cornflowerblue " +
  "cornsilk crimson cyan darkblue darkcyan darkgoldenrod " +
  "darkgray darkgreen darkgrey darkkhaki darkmagenta " +
  "darkolivegreen darkorange darkorchid darkred darksalmon " +
  "darkseagreen darkslateblue darkslategray darkslategrey " +
  "darkturquoise darkviolet deeppink deepskyblue dimgray " +
  "dimgrey dodgerblue firebrick floralwhite forestgreen " +
  "fuchsia gainsboro ghostwhite gold goldenrod gray green " +
  "greenyellow grey honeydew hotpink indianred indigo ivory " +
  "khaki lavender lavenderblush lawngreen lemonchiffon " +
  "lightblue lightcoral lightcyan lightgoldenrodyellow " +
  "lightgray lightgreen lightgrey lightpink lightsalmon " +
  "lightseagreen lightskyblue lightslategray lightslategrey " +
  "lightsteelblue lightyellow lime limegreen linen magenta " +
  "maroon mediumaquamarine mediumblue mediumorchid " +
  "mediumpurple mediumseagreen mediumslateblue " +
  "mediumspringgreen mediumturquoise mediumvioletred " +
  "midnightblue mintcream mistyrose moccasin navajowhite " +
  "navy oldlace olive olivedrab orange orangered orchid " +
  "palegoldenrod palegreen paleturquoise palevioletred " +
  "papayawhip peachpuff peru pink plum powderblue purple " +
  "rebeccapurple red rosybrown royalblue saddlebrown salmon " +
  "sandybrown seagreen seashell sienna silver skyblue " +
  "slateblue slategray slategrey snow springgreen steelblue " +
  "tan teal thistle tomato turquoise violet wheat white " +
  "whitesmoke yellow yellowgreen transparent"
).split(" "));

const isObj = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const isNonEmptyString = (v) =>
  typeof v === "string" && v.trim().length > 0;

/* CSS colour shape: hex, rgb()/rgba(), hsl()/hsla()
 * (comma and space/slash forms, numeric or percent
 * channels in range), or a named colour. Returns the
 * normalized comparison string, or null when invalid.
 * Normalization expands hex and folds rgb() to hex so
 * equivalent spellings compare equal; named/hsl forms
 * normalize by case/whitespace only (see Limits). */
function normalizeColor(value) {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  if (v === "") return null;
  if (NAMED_COLORS.has(v)) return v;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/
    .exec(v);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4)
      h = [...h].map((c) => c + c).join("");
    if (h.length === 8 && h.endsWith("ff")) h = h.slice(0, 6);
    return "#" + h;
  }
  const fn = /^(rgb|rgba|hsl|hsla)\(([^()]*)\)$/.exec(v);
  if (!fn) return null;
  const body = fn[2].replace(/\//g, " / ");
  const parts = body.split(/[\s,]+/).filter(Boolean);
  const slash = parts.indexOf("/");
  const channels = slash === -1 ? parts : parts.slice(0, slash);
  const alpha = slash === -1 ? null : parts[slash + 1];
  const commaForm = fn[2].includes(",");
  const expected = commaForm
    ? (fn[1].endsWith("a") ? 4 : 3) : 3;
  if (channels.length !== expected) return null;
  if (slash !== -1 && (commaForm || alpha === undefined ||
      parts.length !== slash + 2)) return null;
  const pctOrNum = (tok, max) => {
    const m = /^(\d+(?:\.\d+)?)(%)?$/.exec(tok);
    if (!m) return null;
    const n = Number(m[1]);
    if (m[2]) return n <= 100 ? (n / 100) * max : null;
    return n <= max ? n : null;
  };
  const alphaOk = (tok) => {
    if (tok === undefined || tok === null) return true;
    const m = /^(\d+(?:\.\d+)?)(%)?$/.exec(tok);
    if (!m) return false;
    return m[2] ? Number(m[1]) <= 100 : Number(m[1]) <= 1;
  };
  if (fn[1].startsWith("rgb")) {
    const rgb = channels.slice(0, 3)
      .map((tok) => pctOrNum(tok, 255));
    if (rgb.some((n) => n === null)) return null;
    const a = commaForm && channels.length === 4
      ? channels[3] : alpha;
    if (!alphaOk(a)) return null;
    return "#" + rgb.map((n) =>
      Math.round(n).toString(16).padStart(2, "0")).join("");
  }
  /* hsl: hue degrees (unit optional), saturation/lightness %. */
  const hue = /^(\d+(?:\.\d+)?)(deg|rad|grad|turn)?$/
    .exec(channels[0]);
  if (!hue) return null;
  for (const tok of channels.slice(1, 3)) {
    const m = /^(\d+(?:\.\d+)?)%$/.exec(tok);
    if (!m || Number(m[1]) > 100) return null;
  }
  const a = commaForm && channels.length === 4
    ? channels[3] : alpha;
  if (!alphaOk(a)) return null;
  return v.replace(/\s+/g, " ");
}
const isValidColor = (value) => normalizeColor(value) !== null;

/* sizes attribute/member: whitespace tokens, each "any"
 * or WxH with positive integer dimensions. Returns
 * { tokens: [{w,h}|"any"], invalid, duplicates }. */
function parseSizes(value) {
  const out = { tokens: [], invalid: 0, duplicates: 0 };
  if (typeof value !== "string" || value.trim() === "") {
    out.invalid = 1;
    return out;
  }
  const seen = new Set();
  for (const tok of value.trim().toLowerCase().split(/\s+/)) {
    if (seen.has(tok)) { out.duplicates += 1; continue; }
    seen.add(tok);
    if (tok === "any") { out.tokens.push("any"); continue; }
    const m = /^(\d+)x(\d+)$/.exec(tok);
    if (!m || Number(m[1]) === 0 || Number(m[2]) === 0 ||
        Number(m[1]) > 8192 || Number(m[2]) > 8192) {
      out.invalid += 1;
      continue;
    }
    out.tokens.push({ w: Number(m[1]), h: Number(m[2]) });
  }
  return out;
}

function parsePurpose(value) {
  const out = { tokens: [], invalid: 0, duplicates: 0 };
  if (value === undefined) { out.tokens = ["any"]; return out; }
  if (typeof value !== "string" || value.trim() === "") {
    out.invalid = 1;
    return out;
  }
  const seen = new Set();
  for (const tok of value.trim().toLowerCase().split(/\s+/)) {
    if (seen.has(tok)) { out.duplicates += 1; continue; }
    seen.add(tok);
    if (!PURPOSE_VALUES.has(tok)) { out.invalid += 1; continue; }
    out.tokens.push(tok);
  }
  return out;
}

/* Classify one manifest URL member value against the
 * manifest's site-relative directory. Returns
 * { cls, rel, urlPath } with cls one of local, external,
 * scheme, escapes, invalid, empty. rel/urlPath are set
 * for local only; the value itself is never returned in
 * findings. urlPath is the deployed path used for scope
 * containment (directory form keeps its trailing slash
 * semantics via rel "" / "dir/"). */
function classifyManifestUrl(value, manifestDir) {
  if (typeof value !== "string" || value.trim() === "")
    return { cls: "empty" };
  const v = value.trim();
  if (/[\s\u0000-\u001f\u007f\\]/.test(v))
    return { cls: "invalid" };
  const pathPart = v.split("#")[0].split("?")[0];
  if (/^[/][/]/.test(v)) return { cls: "external" };
  const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(v);
  if (scheme) {
    const name = scheme[1].toLowerCase();
    if (name !== "http" && name !== "https")
      return { cls: "scheme" };
    if (pathPart === SELF_ORIGIN ||
        pathPart.startsWith(SELF_ORIGIN + "/")) {
      const rel = pathPart.slice(SELF_ORIGIN.length + 1);
      return { cls: "local", rel,
        urlPath: BASE_PATH + "/" + rel };
    }
    let origin = null;
    try { origin = new URL(v).origin; } catch { origin = null; }
    const selfOrigin = new URL(SELF_ORIGIN).origin;
    if (origin === selfOrigin) return { cls: "escapes" };
    return { cls: "external" };
  }
  if (pathPart.startsWith("/")) {
    if (pathPart === BASE_PATH)
      return { cls: "local", rel: "", urlPath: BASE_PATH + "/" };
    if (pathPart.startsWith(BASE_PATH + "/")) {
      const rel = pathPart.slice(BASE_PATH.length + 1);
      return { cls: "local", rel, urlPath: pathPart };
    }
    return { cls: "escapes" };
  }
  let decoded = pathPart;
  try { decoded = decodeURIComponent(pathPart); }
  catch { return { cls: "invalid" }; }
  const joined = path.posix.normalize(
    path.posix.join(manifestDir, decoded));
  if (joined === ".." || joined.startsWith("../"))
    return { cls: "escapes" };
  const rel = joined === "." ? "" : joined;
  const dirForm = decoded === "" || decoded.endsWith("/") ||
    decoded === "." || decoded === "..";
  return { cls: "local", rel,
    urlPath: BASE_PATH + "/" + rel +
      (dirForm && rel !== "" && !rel.endsWith("/") ? "/" : "") };
}

function applyKnownLegacy(sitePath, violations) {
  const pins = KNOWN_LEGACY[sitePath] || {};
  const observed = new Map(
    violations.map((v) => [v.rule, v.count]));
  const findings = [];
  let knownLegacy = 0;
  for (const rule of RULES) {
    const count = observed.get(rule) || 0;
    const pinned = pins[rule];
    if (pinned === undefined) {
      if (count > 0) findings.push({ rule, count });
    } else if (count === pinned) {
      knownLegacy += count;
    } else {
      findings.push({ rule, count, pinned });
    }
  }
  return { findings, knownLegacy };
}

function formatDetail(finding) {
  return "pwa-manifest/" + finding.rule + ": " +
    finding.count + " occurrence(s)" +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, " +
        "never re-pin to pass)"
      : "");
}

function walkFiles(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) =>
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}

function makeChecker() {
  const defects = new Map();
  return {
    bump(rule, count = 1) {
      if (count > 0)
        defects.set(rule, (defects.get(rule) || 0) + count);
    },
    violations() {
      return RULES.filter((r) => defects.has(r))
        .map((rule) => ({ rule, count: defects.get(rule) }));
    },
  };
}

function auditTree(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    pwaPages: 0,
    pwaManifestFiles: 0, pwaManifestBytes: 0,
    pwaManifestLinks: 0, pwaManifestLinkedPages: 0,
    pwaManifestAbsentPinned: 0, pwaManifestIcons: 0,
    pwaThemeColorMetas: 0, pwaThemeColorPages: 0,
    pwaThemeColorValues: 0, pwaThemeMinorityPages: 0,
    pwaThemeMinorityPinned: 0,
    pwaIconLinks: 0, pwaIconPages: 0, pwaIconTargets: 0,
    pwaAppleTouchIcons: 0, pwaAppleTouchPages: 0,
    pwaMaskIcons: 0, pwaIconSizesDeclared: 0,
    pwaDimensionsChecked: 0,
    pwaIconWithoutThemePages: 0,
    pwaThemeWithoutIconPages: 0,
    pwaAppleTitleMetas: 0, pwaAppleStatusBarMetas: 0,
    pwaAppleCapableMetas: 0, pwaMobileCapableMetas: 0,
    pwaApplicationNameMetas: 0, pwaMsApplicationMetas: 0,
    pwaCspManifestNonePages: 0, pwaCspManifestSelfPages: 0,
    pwaCspManifestOtherPages: 0,
    pwaKnownLegacy: 0,
  };
  const inventory = (p) => findings.push({
    check: "pwa-manifest", path: p,
    detail: "pwa-manifest/inventory: 1 occurrence(s)" });

  const allFiles = walkFiles(siteDir);
  const relOf = (file) => path.relative(siteDir, file)
    .split(path.sep).join("/");
  const siteFiles = new Set(allFiles.map(relOf));
  const htmlRels = [...siteFiles]
    .filter((rel) => rel.toLowerCase().endsWith(".html"))
    .sort();
  const dirOf = (rel) => path.posix.dirname(rel) === "."
    ? "" : path.posix.dirname(rel);

  const bufferCache = new Map();
  const readBuffer = (rel) => {
    if (!bufferCache.has(rel)) {
      try {
        bufferCache.set(rel,
          fs.readFileSync(path.join(siteDir, rel)));
      } catch { bufferCache.set(rel, null); }
    }
    return bufferCache.get(rel);
  };
  /* Actual image dimensions via A106 header parsing.
   * ICO entry sizes are read directly (A106 reports only
   * the maximum; a declared ICO size must be an entry). */
  const dimensionsOf = (rel) => {
    const buf = readBuffer(rel);
    if (buf === null) return null;
    const { counts } = mediaAsset.auditMediaBuffer(rel, buf);
    let icoSizes = null;
    if (rel.toLowerCase().endsWith(".ico") &&
        buf.length >= 6) {
      const entries = buf.readUInt16LE(4);
      icoSizes = [];
      for (let i = 0; i < entries && 6 + i * 16 + 2 <= buf.length;
          i++) {
        const at = 6 + i * 16;
        icoSizes.push({
          w: buf[at] === 0 ? 256 : buf[at],
          h: buf[at + 1] === 0 ? 256 : buf[at + 1],
        });
      }
    }
    return { width: counts.width, height: counts.height,
      parsed: counts.dimensionParsed === 1, icoSizes };
  };

  /* Declared-vs-actual size coherence shared by link
   * icons and manifest icon entries. rulePrefix is
   * "icon" or "manifest-icon". Returns actual dims. */
  const checkDeclaredSizes = (checker, rulePrefix, sizesValue,
      sizesRequired, targetRel) => {
    const ext = targetRel
      ? path.posix.extname(targetRel).toLowerCase() : "";
    const isSvg = ext === ".svg";
    if (sizesValue === undefined) {
      if (sizesRequired)
        checker.bump(rulePrefix + "-sizes-invalid");
      return targetRel ? dimensionsOf(targetRel) : null;
    }
    summary.pwaIconSizesDeclared += 1;
    const parsed = parseSizes(sizesValue);
    checker.bump(rulePrefix + "-sizes-invalid",
      parsed.invalid + parsed.duplicates);
    if (!isSvg && parsed.tokens.includes("any"))
      checker.bump(rulePrefix + "-sizes-invalid");
    if (!targetRel) return null;
    const dims = dimensionsOf(targetRel);
    if (parsed.invalid > 0 || parsed.tokens.length === 0)
      return dims;
    if (!dims || !dims.parsed) {
      checker.bump(rulePrefix + "-size-mismatch");
      return dims;
    }
    summary.pwaDimensionsChecked += 1;
    let mismatch = 0;
    for (const tok of parsed.tokens) {
      if (tok === "any") continue; /* svg only, checked above */
      if (dims.icoSizes) {
        if (!dims.icoSizes.some((s) => s.w === tok.w &&
            s.h === tok.h)) mismatch += 1;
      } else if (Math.round(dims.width) !== tok.w ||
          Math.round(dims.height) !== tok.h) mismatch += 1;
    }
    checker.bump(rulePrefix + "-size-mismatch", mismatch);
    return dims;
  };

  const checkIconType = (checker, rulePrefix, typeValue,
      targetRel) => {
    const ext = targetRel
      ? path.posix.extname(targetRel).toLowerCase() : null;
    const expected = ext ? EXT_IMAGE_TYPE[ext] : undefined;
    if (targetRel && expected === undefined)
      checker.bump(rulePrefix + "-format");
    if (typeValue === undefined) return;
    const essence = String(typeValue).trim().toLowerCase()
      .split(";")[0].trim();
    if (!/^image\/[a-z0-9.+-]+$/.test(essence)) {
      checker.bump(rulePrefix + "-type-invalid");
      return;
    }
    if (expected !== undefined && essence !== expected &&
        !(ext === ".ico" && ICO_TYPE_ALIASES.has(essence)))
      checker.bump(rulePrefix + "-type-mismatch");
  };

  /* ---- page scan ---- */
  const pages = new Map(); /* rel -> record */
  for (const pageRel of htmlRels) {
    const buf = readBuffer(pageRel);
    if (buf === null) { inventory("site/" + pageRel); continue; }
    const html = buf.toString("utf8");
    const { links, metas } = scriptLoading.scanPage(html);
    const checker = makeChecker();
    const rec = {
      rel: pageRel, checker, links, metas,
      manifestLinks: [], manifestTargets: [],
      iconCount: 0, appleTargets: [],
      themeNoMedia: [], hasAppleIcon: false,
      appleMetaCount: 0, capableYes: 0,
      cspManifest: "other",
    };
    pages.set(pageRel, rec);
    summary.pwaPages += 1;
    const pageDir = dirOf(pageRel);

    /* CSP effective manifest-src classification. */
    const csp = scriptLoading.parseCsp(metas);
    const effective = csp.directives.get("manifest-src") ||
      csp.directives.get("default-src") || null;
    if (effective && effective.length === 1 &&
        effective[0] === "'none'")
      rec.cspManifest = "none";
    else if (effective && effective.includes("'self'") &&
        !effective.includes("'none'"))
      rec.cspManifest = "self";
    if (rec.cspManifest === "none")
      summary.pwaCspManifestNonePages += 1;
    else if (rec.cspManifest === "self")
      summary.pwaCspManifestSelfPages += 1;
    else summary.pwaCspManifestOtherPages += 1;

    const iconSeen = new Set();
    let pageHasIcon = false;
    let pageHasApple = false;
    for (const link of links) {
      const relTokens = (link.attrs.get("rel") || "")
        .trim().toLowerCase().split(/\s+/).filter(Boolean);
      const href = link.attrs.get("href");
      if (relTokens.includes("manifest")) {
        rec.manifestLinks.push(link);
        summary.pwaManifestLinks += 1;
        if (href === undefined || href.trim() === "") {
          checker.bump("manifest-link-unresolved");
          continue;
        }
        const ref = scriptLoading.classifyRef(href, pageDir);
        if (ref.kind === "external")
          checker.bump("manifest-link-external");
        else if (ref.kind === "scheme")
          checker.bump("manifest-link-scheme");
        else if (ref.kind === "empty" || ref.rel === null ||
            !siteFiles.has(ref.rel))
          checker.bump("manifest-link-unresolved");
        else rec.manifestTargets.push(ref.rel);
        continue;
      }
      const isApple = relTokens.includes("apple-touch-icon") ||
        relTokens.includes("apple-touch-icon-precomposed");
      const isMask = relTokens.includes("mask-icon");
      const isIcon = relTokens.includes("icon");
      if (!isApple && !isMask && !isIcon) continue;
      const cls = isApple ? "apple-touch-icon"
        : isMask ? "mask-icon" : "icon";
      summary.pwaIconLinks += 1;
      rec.iconCount += 1;
      pageHasIcon = true;
      if (isApple) {
        summary.pwaAppleTouchIcons += 1;
        pageHasApple = true;
        rec.hasAppleIcon = true;
      }
      if (isMask) summary.pwaMaskIcons += 1;
      let targetRel = null;
      if (href === undefined || href.trim() === "") {
        checker.bump("icon-link-unresolved");
      } else {
        const ref = scriptLoading.classifyRef(href, pageDir);
        if (ref.kind === "external")
          checker.bump("icon-link-external");
        else if (ref.kind === "scheme")
          checker.bump("icon-link-scheme");
        else if (ref.kind === "empty" || ref.rel === null ||
            !siteFiles.has(ref.rel))
          checker.bump("icon-link-unresolved");
        else targetRel = ref.rel;
      }
      if (targetRel) rec.iconTargets ??= new Set();
      if (targetRel) rec.iconTargets.add(targetRel);
      const sizesValue = link.attrs.has("sizes")
        ? link.attrs.get("sizes") : undefined;
      const dims = checkDeclaredSizes(checker, "icon",
        sizesValue, false, targetRel);
      checkIconType(checker, "icon",
        link.attrs.has("type") ? link.attrs.get("type")
          : undefined, targetRel);
      const dupKey = cls + "|" + (targetRel || "") + "|" +
        (sizesValue || "").trim().toLowerCase();
      if (targetRel && iconSeen.has(dupKey))
        checker.bump("icon-duplicate");
      iconSeen.add(dupKey);
      if (isApple && targetRel) {
        rec.appleTargets.push(targetRel);
        if (!targetRel.toLowerCase().endsWith(".png"))
          checker.bump("apple-touch-icon-format");
        else if (!dims || !dims.parsed ||
            Math.round(dims.width) !== Math.round(dims.height) ||
            dims.width < 120)
          checker.bump("apple-touch-icon-size-invalid");
      }
      if (isMask) {
        const color = link.attrs.get("color");
        if (color !== undefined && !isValidColor(color))
          checker.bump("mask-icon-invalid");
        if (targetRel &&
            !targetRel.toLowerCase().endsWith(".svg"))
          checker.bump("mask-icon-invalid");
      }
    }
    if (rec.manifestLinks.length > 1)
      checker.bump("manifest-link-duplicate",
        rec.manifestLinks.length - 1);
    if (rec.manifestLinks.length > 0)
      summary.pwaManifestLinkedPages += 1;
    if (pageHasIcon) summary.pwaIconPages += 1;
    if (pageHasApple) summary.pwaAppleTouchPages += 1;
    rec.pageHasIcon = pageHasIcon;

    /* ---- metas ---- */
    const themeMediaSeen = new Set();
    const singletonSeen = new Set();
    const dupSingleton = (name) => {
      if (singletonSeen.has(name)) return true;
      singletonSeen.add(name);
      return false;
    };
    let pageHasTheme = false;
    for (const meta of metas) {
      const name = (meta.attrs.get("name") || "")
        .trim().toLowerCase();
      const content = meta.attrs.get("content");
      if (name === "theme-color") {
        summary.pwaThemeColorMetas += 1;
        pageHasTheme = true;
        const normalized = content === undefined
          ? null : normalizeColor(content);
        if (normalized === null)
          checker.bump("theme-color-invalid");
        const media = (meta.attrs.get("media") || "")
          .trim().toLowerCase().replace(/\s+/g, " ");
        if (themeMediaSeen.has(media))
          checker.bump("theme-color-duplicate");
        themeMediaSeen.add(media);
        if (media === "" && normalized !== null)
          rec.themeNoMedia.push(normalized);
      } else if (name === "apple-mobile-web-app-title") {
        summary.pwaAppleTitleMetas += 1;
        rec.appleMetaCount += 1;
        if (!isNonEmptyString(content) ||
            content.trim().length > 30 ||
            dupSingleton(name))
          checker.bump("apple-meta-invalid");
      } else if (name ===
          "apple-mobile-web-app-status-bar-style") {
        summary.pwaAppleStatusBarMetas += 1;
        rec.appleMetaCount += 1;
        if (!STATUS_BAR_VALUES.has(
              (content || "").trim().toLowerCase()) ||
            dupSingleton(name))
          checker.bump("apple-meta-invalid");
      } else if (name === "apple-mobile-web-app-capable" ||
          name === "mobile-web-app-capable") {
        if (name.startsWith("apple-")) {
          summary.pwaAppleCapableMetas += 1;
          rec.appleMetaCount += 1;
        } else summary.pwaMobileCapableMetas += 1;
        const v = (content || "").trim().toLowerCase();
        if ((v !== "yes" && v !== "no") || dupSingleton(name))
          checker.bump("web-app-capable-invalid");
        else if (v === "yes") rec.capableYes += 1;
      } else if (name === "application-name") {
        summary.pwaApplicationNameMetas += 1;
        if (!isNonEmptyString(content) || dupSingleton(name))
          checker.bump("apple-meta-invalid");
      } else if (name.startsWith("msapplication-")) {
        summary.pwaMsApplicationMetas += 1;
        if (name === "msapplication-tilecolor") {
          if (!isValidColor(content || "") ||
              dupSingleton(name))
            checker.bump("msapplication-invalid");
        } else if (name === "msapplication-tileimage" ||
            name === "msapplication-config") {
          if (dupSingleton(name))
            checker.bump("msapplication-invalid");
          if (!isNonEmptyString(content)) {
            checker.bump("msapplication-unresolved");
          } else {
            const ref = scriptLoading.classifyRef(
              content, pageDir);
            if (ref.kind !== "local" || ref.rel === null ||
                !siteFiles.has(ref.rel))
              checker.bump("msapplication-unresolved");
          }
        }
      }
    }
    if (pageHasTheme) summary.pwaThemeColorPages += 1;
    if (pageHasIcon && !pageHasTheme)
      summary.pwaIconWithoutThemePages += 1;
    if (pageHasTheme && !pageHasIcon)
      summary.pwaThemeWithoutIconPages += 1;
    if (rec.appleMetaCount > 0 && !rec.hasAppleIcon)
      checker.bump("apple-meta-without-icon");
    if (rec.capableYes > 0 &&
        rec.manifestTargets.length === 0 && !rec.hasAppleIcon)
      checker.bump("web-app-capable-incoherent",
        rec.capableYes);
  }
  if (htmlRels.length === 0) inventory("site");

  /* Cross-page consistency: modal theme value and modal
   * apple-touch target. Ties break lexicographically so
   * the verdict is deterministic. */
  const themeValues = new Map();
  for (const rec of pages.values())
    for (const v of rec.themeNoMedia)
      themeValues.set(v, (themeValues.get(v) || 0) + 1);
  summary.pwaThemeColorValues = themeValues.size;
  const modalOf = (counts) => {
    let best = null;
    for (const [value, count] of counts)
      if (best === null || count > counts.get(best) ||
          (count === counts.get(best) && value < best))
        best = value;
    return best;
  };
  const modalTheme = modalOf(themeValues);
  for (const rec of pages.values()) {
    for (const v of rec.themeNoMedia) {
      if (v === modalTheme) continue;
      summary.pwaThemeMinorityPages += 1;
      if (PINNED_THEME_MINORITY_PAGES.has(rec.rel))
        summary.pwaThemeMinorityPinned += 1;
      else rec.checker.bump("theme-color-inconsistent");
    }
  }
  const appleTargetCounts = new Map();
  const iconTargets = new Set();
  for (const rec of pages.values()) {
    for (const t of rec.appleTargets)
      appleTargetCounts.set(t,
        (appleTargetCounts.get(t) || 0) + 1);
    if (rec.iconTargets)
      for (const t of rec.iconTargets) iconTargets.add(t);
  }
  summary.pwaIconTargets = iconTargets.size;
  const modalApple = modalOf(appleTargetCounts);
  for (const rec of pages.values())
    for (const t of rec.appleTargets)
      if (t !== modalApple)
        rec.checker.bump("apple-touch-icon-inconsistent");

  /* ---- manifest inventory ---- */
  const linkedTargets = new Set();
  for (const rec of pages.values())
    for (const t of rec.manifestTargets) linkedTargets.add(t);
  const isManifestCandidate = (rel) => {
    const base = path.posix.basename(rel).toLowerCase();
    return base.endsWith(".webmanifest") ||
      base === "manifest.json" ||
      (base.includes("manifest") && base.endsWith(".json")) ||
      linkedTargets.has(rel);
  };
  const manifestRels = [...siteFiles]
    .filter(isManifestCandidate).sort();
  summary.pwaManifestFiles = manifestRels.length;
  summary.pwaManifestAbsentPinned =
    manifestRels.length === PINNED_MANIFEST_ABSENCE.manifestFiles &&
    summary.pwaManifestLinks ===
      PINNED_MANIFEST_ABSENCE.manifestLinks ? 1 : 0;

  const manifestThemeByRel = new Map();

  const resolvePageTarget = (rel) => {
    if (rel === "") return siteFiles.has("index.html")
      ? "index.html" : null;
    if (siteFiles.has(rel)) return rel;
    if (siteFiles.has(rel + ".html")) return rel + ".html";
    const idx = (rel.endsWith("/") ? rel : rel + "/") +
      "index.html";
    if (siteFiles.has(idx)) return idx;
    return null;
  };

  for (const manifestRel of manifestRels) {
    const checker = makeChecker();
    const manifestDir = dirOf(manifestRel);
    const buf = readBuffer(manifestRel);
    if (buf === null) {
      inventory("site/" + manifestRel);
      continue;
    }
    summary.pwaManifestBytes += buf.length;
    if (!linkedTargets.has(manifestRel))
      checker.bump("manifest-unlinked");

    let data = null;
    try {
      const parsed = jsonData.parseStrict(buf.toString("utf8"));
      checker.bump("manifest-duplicate-key",
        parsed.stats.duplicateKeys);
      data = parsed.value;
    } catch { data = null; }
    if (!isObj(data)) {
      checker.bump("manifest-json-invalid");
      const applied = applyKnownLegacy(
        "site/" + manifestRel, checker.violations());
      summary.pwaKnownLegacy += applied.knownLegacy;
      for (const f of applied.findings)
        findings.push({ check: "pwa-manifest",
          path: "site/" + manifestRel,
          detail: formatDetail(f) });
      continue;
    }

    for (const key of Object.keys(data))
      if (!KNOWN_MEMBERS.has(key))
        checker.bump("manifest-unknown-member");

    /* URL member helper: classifies, bumps the url-*
     * rules, returns the classification. */
    const checkUrl = (value, options = {}) => {
      const cls = classifyManifestUrl(value, manifestDir);
      if (cls.cls === "external" && !options.allowExternal)
        checker.bump("manifest-url-external");
      else if (cls.cls === "scheme")
        checker.bump("manifest-url-scheme");
      else if (cls.cls === "escapes")
        checker.bump("manifest-url-escapes-base");
      else if (cls.cls === "invalid")
        checker.bump("manifest-url-invalid");
      return cls;
    };

    if (!isNonEmptyString(data.name) ||
        data.name.trim().length > 100)
      checker.bump("manifest-name-invalid");
    if (!isNonEmptyString(data.short_name) ||
        data.short_name.trim().length > 30)
      checker.bump("manifest-short-name-invalid");

    let startCls = null;
    if (!isNonEmptyString(data.start_url)) {
      checker.bump("manifest-start-url-invalid");
    } else {
      startCls = checkUrl(data.start_url);
      if (startCls.cls === "local" &&
          resolvePageTarget(startCls.rel) === null)
        checker.bump("manifest-start-url-unresolved");
    }
    let scopePath = null;
    if (data.scope !== undefined) {
      if (!isNonEmptyString(data.scope)) {
        checker.bump("manifest-scope-invalid");
      } else {
        const scopeCls = checkUrl(data.scope);
        if (scopeCls.cls === "local")
          scopePath = scopeCls.urlPath.endsWith("/")
            ? scopeCls.urlPath : scopeCls.urlPath + "/";
      }
    }
    if (scopePath === null && startCls &&
        startCls.cls === "local") {
      const startPath = startCls.urlPath;
      scopePath = startPath.slice(0,
        startPath.lastIndexOf("/") + 1);
    }
    if (scopePath !== null && startCls &&
        startCls.cls === "local" &&
        !startCls.urlPath.startsWith(scopePath) &&
        startCls.urlPath !== scopePath.replace(/\/$/, ""))
      checker.bump("manifest-start-url-outside-scope");
    if (data.id !== undefined) {
      if (!isNonEmptyString(data.id))
        checker.bump("manifest-id-invalid");
      else checkUrl(data.id);
    }

    if (typeof data.display !== "string" ||
        !DISPLAY_VALUES.has(data.display.trim().toLowerCase()))
      checker.bump("manifest-display-invalid");
    else if (data.display.trim().toLowerCase() === "browser")
      checker.bump("manifest-display-not-installable");
    if (data.display_override !== undefined) {
      const bad = !Array.isArray(data.display_override) ||
        data.display_override.some((v) =>
          typeof v !== "string" ||
          !DISPLAY_OVERRIDE_VALUES.has(v.trim().toLowerCase()));
      if (bad) checker.bump("manifest-display-override-invalid");
    }

    let themeNormalized = null;
    for (const member of ["theme_color", "background_color"]) {
      const normalized = normalizeColor(data[member]);
      if (normalized === null)
        checker.bump("manifest-color-invalid");
      else if (member === "theme_color")
        themeNormalized = normalized;
    }
    manifestThemeByRel.set(manifestRel, themeNormalized);

    /* Icon-like entry validation (icons, screenshots,
     * shortcut icons). Returns coverage-relevant actual
     * size for manifest icons, else null. */
    const checkIconEntry = (entry, options) => {
      if (!isObj(entry)) {
        checker.bump("manifest-icon-entry-invalid");
        return null;
      }
      for (const key of Object.keys(entry))
        if (!ICON_ENTRY_MEMBERS.has(key))
          checker.bump("manifest-icon-entry-invalid");
      if (entry.label !== undefined &&
          !isNonEmptyString(entry.label))
        checker.bump("manifest-icon-entry-invalid");
      if (entry.form_factor !== undefined &&
          !isNonEmptyString(entry.form_factor))
        checker.bump("manifest-icon-entry-invalid");
      if (entry.platform !== undefined &&
          !isNonEmptyString(entry.platform))
        checker.bump("manifest-icon-entry-invalid");
      let targetRel = null;
      if (!isNonEmptyString(entry.src)) {
        checker.bump("manifest-icon-entry-invalid");
      } else {
        const cls = checkUrl(entry.src);
        if (cls.cls === "local") {
          if (siteFiles.has(cls.rel)) targetRel = cls.rel;
          else checker.bump("manifest-icon-unresolved");
        }
      }
      const dims = checkDeclaredSizes(checker, "manifest-icon",
        entry.sizes, options.sizesRequired, targetRel);
      checkIconType(checker, "manifest-icon", entry.type,
        targetRel);
      const purpose = parsePurpose(entry.purpose);
      checker.bump("manifest-icon-purpose-invalid",
        purpose.invalid + purpose.duplicates);
      if (!options.coverage || !targetRel) return null;
      const ext = path.posix.extname(targetRel).toLowerCase();
      if (ext === ".svg") return null;
      if (!purpose.tokens.includes("any") &&
          !purpose.tokens.includes("maskable")) return null;
      if (dims && dims.parsed &&
          Math.round(dims.width) === Math.round(dims.height))
        return Math.round(dims.width);
      const declared = parseSizes(entry.sizes || "");
      let best = 0;
      for (const tok of declared.tokens)
        if (tok !== "any" && tok.w === tok.h)
          best = Math.max(best, tok.w);
      return best > 0 ? best : null;
    };

    if (!Array.isArray(data.icons) || data.icons.length === 0) {
      checker.bump("manifest-icons-invalid");
    } else {
      summary.pwaManifestIcons += data.icons.length;
      const coverage = [];
      for (const entry of data.icons) {
        const size = checkIconEntry(entry,
          { sizesRequired: true, coverage: true });
        if (size !== null) coverage.push(size);
      }
      let missing = 0;
      for (const threshold of [192, 512])
        if (!coverage.some((s) => s >= threshold))
          missing += 1;
      checker.bump("manifest-icon-coverage", missing);
    }

    /* Optional member shapes. */
    const memberBad = (bad) => {
      if (bad) checker.bump("manifest-member-type-invalid");
    };
    if (data.description !== undefined)
      memberBad(!isNonEmptyString(data.description) ||
        data.description.length > 500);
    if (data.lang !== undefined)
      memberBad(typeof data.lang !== "string" ||
        !/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(data.lang));
    if (data.dir !== undefined)
      memberBad(!DIR_VALUES.has(
        String(data.dir).trim().toLowerCase()));
    if (data.orientation !== undefined)
      memberBad(!ORIENTATION_VALUES.has(
        String(data.orientation).trim().toLowerCase()));
    if (data.categories !== undefined)
      memberBad(!Array.isArray(data.categories) ||
        data.categories.some((c) => !isNonEmptyString(c)));
    if (data.iarc_rating_id !== undefined)
      memberBad(!isNonEmptyString(data.iarc_rating_id));
    if (data.prefer_related_applications !== undefined)
      memberBad(typeof data.prefer_related_applications !==
        "boolean");
    if (data.handle_links !== undefined)
      memberBad(!["preferred", "not-preferred", "auto"]
        .includes(String(data.handle_links).trim()
          .toLowerCase()));
    if (data.screenshots !== undefined) {
      if (!Array.isArray(data.screenshots)) memberBad(true);
      else for (const shot of data.screenshots)
        checkIconEntry(shot,
          { sizesRequired: true, coverage: false });
    }
    if (data.shortcuts !== undefined) {
      if (!Array.isArray(data.shortcuts)) memberBad(true);
      else for (const shortcut of data.shortcuts) {
        if (!isObj(shortcut) ||
            !isNonEmptyString(shortcut.name) ||
            !isNonEmptyString(shortcut.url)) {
          memberBad(true);
          continue;
        }
        const cls = checkUrl(shortcut.url);
        if (cls.cls === "local" &&
            resolvePageTarget(cls.rel) === null)
          checker.bump("manifest-start-url-unresolved");
        if (shortcut.icons !== undefined) {
          if (!Array.isArray(shortcut.icons)) memberBad(true);
          else for (const entry of shortcut.icons)
            checkIconEntry(entry,
              { sizesRequired: false, coverage: false });
        }
      }
    }
    if (data.related_applications !== undefined) {
      if (!Array.isArray(data.related_applications))
        memberBad(true);
      else for (const app of data.related_applications) {
        if (!isObj(app) ||
            !isNonEmptyString(app.platform)) {
          memberBad(true);
          continue;
        }
        if (app.url !== undefined) {
          if (!isNonEmptyString(app.url)) memberBad(true);
          /* Store URLs are legitimately external; only
           * dangerous schemes/invalid forms count. */
          else checkUrl(app.url, { allowExternal: true });
        }
        if (app.id !== undefined &&
            !isNonEmptyString(app.id)) memberBad(true);
      }
    }
    if (data.protocol_handlers !== undefined) {
      if (!Array.isArray(data.protocol_handlers))
        memberBad(true);
      else for (const handler of data.protocol_handlers) {
        if (!isObj(handler) ||
            !isNonEmptyString(handler.protocol) ||
            !isNonEmptyString(handler.url)) {
          memberBad(true);
          continue;
        }
        checkUrl(handler.url);
      }
    }
    if (data.share_target !== undefined) {
      if (!isObj(data.share_target) ||
          !isNonEmptyString(data.share_target.action))
        memberBad(true);
      else checkUrl(data.share_target.action);
    }
    if (data.file_handlers !== undefined) {
      if (!Array.isArray(data.file_handlers)) memberBad(true);
      else for (const handler of data.file_handlers) {
        if (!isObj(handler) ||
            !isNonEmptyString(handler.action)) {
          memberBad(true);
          continue;
        }
        checkUrl(handler.action);
      }
    }
    if (data.launch_handler !== undefined)
      memberBad(!isObj(data.launch_handler));
    if (data.edge_side_panel !== undefined)
      memberBad(!isObj(data.edge_side_panel));
    if (data.widgets !== undefined)
      memberBad(!Array.isArray(data.widgets));
    if (data.note_taking !== undefined)
      memberBad(!isObj(data.note_taking));
    if (data.scope_extensions !== undefined)
      memberBad(!Array.isArray(data.scope_extensions));
    if (data.translations !== undefined)
      memberBad(!isObj(data.translations));
    if (data.form_factor !== undefined)
      memberBad(!isNonEmptyString(data.form_factor));

    const applied = applyKnownLegacy(
      "site/" + manifestRel, checker.violations());
    summary.pwaKnownLegacy += applied.knownLegacy;
    for (const f of applied.findings)
      findings.push({ check: "pwa-manifest",
        path: "site/" + manifestRel, detail: formatDetail(f) });
  }

  /* Linking-page coherence: CSP must allow the manifest,
   * theme-color meta must agree with theme_color. */
  for (const rec of pages.values()) {
    if (rec.manifestTargets.length === 0) continue;
    if (rec.cspManifest !== "self")
      rec.checker.bump("manifest-csp-blocked");
    for (const target of rec.manifestTargets) {
      const theme = manifestThemeByRel.get(target);
      if (!theme) continue;
      for (const v of rec.themeNoMedia)
        if (v !== theme)
          rec.checker.bump("manifest-theme-meta-mismatch");
    }
  }

  for (const rec of pages.values()) {
    const applied = applyKnownLegacy(
      "site/" + rec.rel, rec.checker.violations());
    summary.pwaKnownLegacy += applied.knownLegacy;
    for (const f of applied.findings)
      findings.push({ check: "pwa-manifest",
        path: "site/" + rec.rel, detail: formatDetail(f) });
  }

  findings.sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1
    : a.detail < b.detail ? -1 : a.detail > b.detail ? 1 : 0);
  return { ok: findings.length === 0, summary, findings };
}

function main(argv) {
  let root = path.join(__dirname, "..");
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") json = true;
    else if (argv[i] === "--root" && argv[i + 1])
      root = argv[++i];
    else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log(
        "Usage: node tools/pwa-manifest-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error(
        "pwa-manifest-audit: unknown argument: " + argv[i]);
      console.error(
        "Usage: node tools/pwa-manifest-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("pwa-manifest-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  pages " + s.pwaPages +
      "; manifest files " + s.pwaManifestFiles +
      ", links " + s.pwaManifestLinks + " on " +
      s.pwaManifestLinkedPages + " page(s), absence pinned " +
      s.pwaManifestAbsentPinned + ", manifest icons " +
      s.pwaManifestIcons);
    console.log("  theme-color metas " + s.pwaThemeColorMetas +
      " on " + s.pwaThemeColorPages + " page(s), values " +
      s.pwaThemeColorValues + ", minority pages " +
      s.pwaThemeMinorityPages + " (pinned " +
      s.pwaThemeMinorityPinned + ")");
    console.log("  icon links " + s.pwaIconLinks + " on " +
      s.pwaIconPages + " page(s), targets " +
      s.pwaIconTargets + ", apple-touch " +
      s.pwaAppleTouchIcons + " on " + s.pwaAppleTouchPages +
      " page(s), mask " + s.pwaMaskIcons +
      ", sizes declared " + s.pwaIconSizesDeclared +
      ", dimensions checked " + s.pwaDimensionsChecked);
    console.log("  apple title/status/capable metas " +
      s.pwaAppleTitleMetas + "/" + s.pwaAppleStatusBarMetas +
      "/" + s.pwaAppleCapableMetas +
      ", mobile capable " + s.pwaMobileCapableMetas +
      ", msapplication " + s.pwaMsApplicationMetas +
      "; CSP manifest-src none/self/other pages " +
      s.pwaCspManifestNonePages + "/" +
      s.pwaCspManifestSelfPages + "/" +
      s.pwaCspManifestOtherPages +
      "; known-legacy pinned occurrences: " +
      s.pwaKnownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " +
        f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = {
  auditTree, applyKnownLegacy, formatDetail,
  normalizeColor, isValidColor, parseSizes, parsePurpose,
  classifyManifestUrl, RULES, KNOWN_LEGACY,
  PINNED_MANIFEST_ABSENCE, PINNED_THEME_MINORITY_PAGES,
  COMPILED_LEGACY_PAGES, BASE_PATH, SELF_ORIGIN,
};
