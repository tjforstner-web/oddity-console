"use strict";
/* ApexVoidX A116: font-loading audit over site/.
 *
 * Deterministic, offline, pure-Node, read-only. Wired into
 * tools/release-audit.js as the `font-loading` check and
 * runnable standalone, the same integration shape as the
 * A100/A102/A104/A106/A108/A110/A112/A114 audits.
 * Fail-closed: every rule below produces a named finding
 * with a count; findings carry path + rule name + counts
 * only, never a URL, href, family name, descriptor value,
 * or CSP token (a query string could carry a secret, and
 * a font finding must not echo it). Nothing is fetched;
 * no browser runs, so rendering, FOUT/FOIT behaviour and
 * physical-device text rendering stay owner item A8.
 *
 * Coverage was checked against the existing gate first.
 * A102 owns CSS tokenization balance and generic url()/
 * @import classification (external/data:/scheme targets
 * are findings there because CSP is 'self'-only), A110
 * owns resource-hint loading mechanics (preload `as`
 * coherence, as=font crossorigin, preconnect origin form,
 * dangling origins, crossorigin fetch-mode coherence),
 * A92 owns referenced/orphan asset marking, A106 owns
 * image/media magic (font files are not media there),
 * A108 excludes font binaries from text checks by
 * extension, and A37/A40 pin the exact CSP text in tests
 * without deriving a consequence from it. None of them
 * would catch a @font-face with a missing/unknown
 * font-display, a format() hint lying about its file, a
 * src resolving to a missing or non-font target, a
 * duplicate face identity, a Google Fonts stylesheet
 * whose family/display parameters are malformed or whose
 * preconnect pair is missing or wrongly CORS-flagged, a
 * font-src/style-src that blocks the fonts/styles the
 * page actually loads (or allows origins it never uses),
 * a font preload nothing uses, a font stack with no
 * generic fallback, a stack naming a family nothing
 * loads, or a shipped font file whose magic bytes lie
 * about its extension. A116 owns exactly that surface,
 * reusing A110's page scanner, CSP parser and reference
 * classifier and A102's inline-style extraction instead
 * of re-deriving any of them. Target resolution for
 * stylesheet/@font-face refs deliberately overlaps
 * A92/A102/internal-link (the A104 signals pattern): the
 * font-loading consequence is named here even if a
 * generic check is ever narrowed.
 *
 * Font policy (fail-closed, site-specific): the only
 * approved external font stylesheet is Google Fonts
 * (https, the css/css2 endpoints, family/display/text
 * parameters in the documented grammar, display always
 * declared); @font-face srcs are local files only
 * (external/data:/scheme srcs fail here and in A102);
 * every @font-face declares a known font-display; every
 * font stack ends in a generic family; a stack family
 * must be @font-face-defined in CSS the page loads,
 * requested from Google Fonts by that page, generic, or
 * in the explicit KNOWN_LOCAL_FAMILIES list below (a
 * stack name is not a download — CSP font-src governs
 * @font-face loads, not locally installed fonts — but an
 * unlisted name is indistinguishable from a typo, so
 * additions to that list are reviewed changes); CSP
 * font-src/style-src must allow exactly the font/style
 * origins the page uses, no wildcard or scheme sources.
 *
 * Measured on the 43a91a7 tree: 21 pages, 11 CSS files,
 * 0 inline <style> blocks, 47 stylesheet links (40 local,
 * 7 Google Fonts — one on each compiled legacy page,
 * 3 families each, display=swap, each with the correct
 * preconnect pair: stylesheet origin plain, font origin
 * crossorigin), 14 preconnects, 0 font preloads.
 * 71 @font-face rules (67 in css/fonts.css across
 * 4 families with unicode-range subsets, 4 in
 * research/css/fonts.css across 3 families), every src a
 * local woff2 with a matching format() hint, every
 * font-display swap, all 71 srcs resolving to the
 * 23 shipped woff2 files (684212 bytes, magic and
 * declared length exact, no duplicate content, none
 * unreferenced). CSP: font-src 'self' on the 9 pages
 * loading local @font-face CSS, the Google font origin
 * only on the 7 compiled pages, 'none' on the 5 pages
 * loading no @font-face CSS; style-src 'self' plus the
 * Google stylesheet origin exactly where used. The one
 * defect class found is font-stack-no-generic: two
 * single-family stacks with no generic fallback in each
 * copy of the compiled hashed CSS bundle (build output,
 * no source in this repo, never hand-edited), pinned
 * exactly below as known-legacy. Zero site/ bytes
 * changed, so no CACHE_VERSION bump (A90) and no
 * hash-pin update was required.
 *
 * Rules (count = defects of that class in the file/page):
 *   inventory            no HTML pages under site/, or an
 *                        unreadable page/CSS/font file.
 *   stylesheet-external-unapproved
 *                        stylesheet link to an external
 *                        origin that is not the approved
 *                        Google Fonts stylesheet endpoint.
 *   stylesheet-scheme    stylesheet href with a non-
 *                        http(s) scheme (data:/blob:/
 *                        javascript:/file:/...).
 *   stylesheet-unresolved
 *                        stylesheet href empty, missing,
 *                        escaping site/, or root-absolute
 *                        outside the deployed base.
 *   duplicate-stylesheet same resolved local target or
 *                        same external URL linked twice on
 *                        one page (extras).
 *   google-fonts-url-invalid
 *                        Google Fonts link shape: not
 *                        https, path not /css or /css2,
 *                        unknown or duplicated parameter,
 *                        missing/empty family, or a family
 *                        value outside the css/css2
 *                        grammar (axis order, tuple shape,
 *                        ital/wght ranges).
 *   google-fonts-display-invalid
 *                        display parameter missing,
 *                        duplicated, or not one of
 *                        auto/block/swap/fallback/optional.
 *   google-fonts-preconnect-missing
 *                        Google Fonts page missing part of
 *                        the preconnect pair (stylesheet
 *                        origin without crossorigin, font
 *                        origin with crossorigin), counting
 *                        each missing/wrongly-flagged half.
 *   font-preconnect-unpaired
 *                        preconnect to a Google Fonts
 *                        origin on a page with no Google
 *                        Fonts stylesheet.
 *   duplicate-font-request
 *                        same family requested from Google
 *                        Fonts more than once on a page
 *                        (extras), or a family both
 *                        Google-requested and @font-face-
 *                        defined in loaded CSS (loaded two
 *                        ways; count = such families).
 *   csp-font-src-blocked effective font-src (font-src,
 *                        else default-src) does not allow
 *                        a font origin class the page uses
 *                        ('self' for local @font-face srcs,
 *                        the Google font origin, data:, or
 *                        an external src origin). Count =
 *                        blocked origin classes.
 *   csp-font-src-broad   effective font-src carries *,
 *                        http:, https:, data:, blob:, or
 *                        filesystem: — a source admitting
 *                        fonts this audit cannot inventory.
 *   csp-font-src-unused  effective font-src allows 'self'
 *                        or a host origin the page never
 *                        loads fonts from (widened policy).
 *   csp-style-src-blocked
 *                        effective style-src (style-src-
 *                        elem, else style-src, else
 *                        default-src) does not allow a
 *                        stylesheet origin the page uses,
 *                        or an inline <style> block with
 *                        no 'unsafe-inline', matching hash,
 *                        or nonce. Count = blocked origin
 *                        classes + blocked inline blocks.
 *   csp-style-src-broad  effective style-src carries *,
 *                        http:, https:, data:, blob:, or
 *                        filesystem:.
 *   csp-style-src-unused-origin
 *                        effective style-src allows a host
 *                        origin no stylesheet loads from.
 *   csp-font-directive-incoherent
 *                        duplicate font-src/style-src/
 *                        style-src-elem directive (extras;
 *                        browsers use the first), 'none'
 *                        combined with other tokens, or no
 *                        effective font/style directive on
 *                        a page that loads styles/fonts.
 *   font-preload-invalid preload as=font whose target is
 *                        not a font file (extension), whose
 *                        type is not a font MIME essence or
 *                        disagrees with the extension, or
 *                        an external/scheme target that is
 *                        not the Google font origin.
 *   font-preload-unused  font preload target no loaded
 *                        @font-face src references (local),
 *                        or a Google-origin font preload on
 *                        a page with no Google Fonts
 *                        stylesheet.
 *   page-font-family-undefined
 *                        distinct stack families referenced
 *                        by CSS the page loads that are
 *                        neither @font-face-defined there,
 *                        Google-requested, generic, nor in
 *                        KNOWN_LOCAL_FAMILIES.
 *   duplicate-font-face  @font-face identity (family +
 *                        style + weight + stretch +
 *                        unicode-range) defined more than
 *                        once across the CSS a page loads
 *                        (extras; within-file duplicates
 *                        also count under
 *                        font-face-duplicate).
 *   font-face-descriptor-invalid
 *                        @font-face descriptor defects:
 *                        unknown descriptor, duplicated
 *                        descriptor, missing/empty/generic
 *                        font-family, missing src, or a
 *                        font-style/font-weight/font-
 *                        stretch/unicode-range/override
 *                        value outside its grammar.
 *   font-face-src-invalid
 *                        src list defects: malformed item,
 *                        empty list, unknown format()/tech()
 *                        value, format() disagreeing with
 *                        the target extension, or an
 *                        external/protocol-relative/data:/
 *                        scheme src url (local-only policy).
 *   font-face-src-unresolved
 *                        local src url resolving to no
 *                        shipped file, escaping site/ or
 *                        the deployed base, or resolving
 *                        to a non-font extension.
 *   font-display-invalid @font-face font-display missing
 *                        or not auto/block/swap/fallback/
 *                        optional.
 *   font-face-duplicate  same @font-face identity defined
 *                        more than once in one CSS source
 *                        (extras).
 *   font-face-family-unused
 *                        @font-face family defined in a CSS
 *                        file no stack on any page loading
 *                        that file references (count =
 *                        families; unloaded CSS is A92's
 *                        orphan surface, skipped here).
 *   font-stack-no-generic
 *                        font-family/font declaration whose
 *                        resolved stack has no generic
 *                        family.
 *   font-stack-duplicate-family
 *                        same family named more than once
 *                        in one stack (extras; the repeat
 *                        can never be reached). Generic
 *                        position is deliberately not a
 *                        rule: system-ui/ui-* generics
 *                        legitimately head stacks, and
 *                        per-character fallback makes even
 *                        a named family after a terminal
 *                        generic reachable for missing
 *                        glyphs.
 *   font-family-declaration-invalid
 *                        empty font-family value or stack
 *                        item, or a font shorthand with no
 *                        font-size token to split the
 *                        family list from.
 *   font-file-format-invalid
 *                        shipped font file whose magic
 *                        bytes disagree with its extension,
 *                        zero-byte/truncated, declared
 *                        woff/woff2 length disagreeing with
 *                        the file size, or distinctive font
 *                        magic (wOF2/wOFF/OTTO/ttcf) under
 *                        a non-font extension.
 *   font-file-unreferenced
 *                        font-extension file no @font-face
 *                        src in any CSS source references.
 *   font-file-duplicate-content
 *                        byte-identical font files (extras
 *                        beyond the first by path order).
 *
 * Limits: static only — no font or stylesheet is
 * fetched, so Google Fonts liveness, the CSS it would
 * return for a given UA, and whether its unicode-range
 * subsets cover the page text are unverified; rendering,
 * swap/fallback timing, synthetic bold/italic, and
 * physical-device behaviour (owner item A8) are
 * unproven. CSS parsing is a hand-rolled tokenizer, not
 * a spec-complete parser: var() resolution is same-source
 * and depth-bounded (an unresolvable var() stack is
 * counted, not judged), cascade/specificity/media
 * evaluation are not modelled, font stacks in style=
 * attributes and JS-injected CSS/fonts (FontFace API,
 * document.fonts) are invisible, and @import font
 * loading is A102/A49's surface, not re-judged here.
 * Family-name comparison is case/whitespace-normalized
 * only; a KNOWN_LOCAL_FAMILIES name is a classification,
 * not proof the font is installed anywhere. Font magic
 * checks are header truth; glyph/table validity inside
 * the font is not decoded. Same-model tooling is not
 * independent verification; integration is not
 * intelligence; no rating claim follows.
 *
 * Usage:
 *   node tools/font-loading-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditTree } =
 *   require("./tools/font-loading-audit.js");
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const scriptLoading = require("./script-loading-audit.js");
const cssAudit = require("./css-audit.js");

const BASE_PATH = scriptLoading.BASE_PATH;
const SELF_ORIGIN = scriptLoading.SELF_ORIGIN;
const SELF_HOST_ORIGIN = new URL(SELF_ORIGIN).origin;
const GF_CSS_ORIGIN = "https://fonts.googleapis.com";
const GF_FONT_ORIGIN = "https://fonts.gstatic.com";

const RULES = [
  "stylesheet-external-unapproved", "stylesheet-scheme",
  "stylesheet-unresolved", "duplicate-stylesheet",
  "google-fonts-url-invalid", "google-fonts-display-invalid",
  "google-fonts-preconnect-missing",
  "font-preconnect-unpaired", "duplicate-font-request",
  "csp-font-src-blocked", "csp-font-src-broad",
  "csp-font-src-unused", "csp-style-src-blocked",
  "csp-style-src-broad", "csp-style-src-unused-origin",
  "csp-font-directive-incoherent", "font-preload-invalid",
  "font-preload-unused", "page-font-family-undefined",
  "duplicate-font-face",
  "font-face-descriptor-invalid", "font-face-src-invalid",
  "font-face-src-unresolved", "font-display-invalid",
  "font-face-duplicate", "font-face-family-unused",
  "font-stack-no-generic", "font-stack-duplicate-family",
  "font-family-declaration-invalid",
  "font-file-format-invalid", "font-file-unreferenced",
  "font-file-duplicate-content",
];

/* Known-legacy pins: measured on the 43a91a7 tree, all
 * 21 pages and 11 CSS files — hand-written, compiled
 * legacy pages, and hashed bundles alike — are clean
 * under these rules, so the pin set is empty (the A102
 * shape). Any defect appearing in a compiled page or
 * bundle later is a new-class finding, never
 * hand-edited around; pinning one would be an owner
 * decision recorded here with its exact per-file count.
 * applyKnownLegacy keeps the stale-pin contract ready
 * for that day. */
const KNOWN_LEGACY = {};

const GENERIC_FAMILIES = new Set([
  "serif", "sans-serif", "monospace", "cursive", "fantasy",
  "system-ui", "ui-serif", "ui-sans-serif", "ui-monospace",
  "ui-rounded", "math", "emoji", "fangsong",
]);
/* Stack names accepted as locally-installed/system fonts
 * without a loader. Explicit and reviewed: an unlisted
 * name fails page-font-family-undefined until classified
 * here, because a typo and an uninstalled local font are
 * statically indistinguishable. "inter" is the family
 * the compiled pages load from Google Fonts; the
 * hand-written pages naming it in a stack load no
 * webfont (font-src 'none'), so it can only ever match a
 * locally installed copy before the system fallbacks. */
const KNOWN_LOCAL_FAMILIES = new Set([
  "-apple-system", "blinkmacsystemfont", "segoe ui",
  "segoe ui emoji", "segoe ui symbol", "apple color emoji",
  "noto color emoji", "georgia", "times new roman", "times",
  "arial", "arial narrow", "helvetica", "helvetica neue",
  "verdana", "tahoma", "trebuchet ms", "courier new",
  "courier", "menlo", "monaco", "consolas",
  "sfmono-regular", "liberation mono", "liberation serif",
  "liberation sans", "dejavu sans", "dejavu serif",
  "dejavu sans mono", "noto sans", "noto serif", "roboto",
  "inter", "palatino", "book antiqua", "garamond",
  "impact", "comic sans ms", "lucida grande",
  "lucida sans unicode", "geneva", "optima", "futura",
  "century gothic", "cambria", "calibri", "candara",
  "constantia", "corbel", "franklin gothic medium",
]);
const FONT_DISPLAY_VALUES = new Set([
  "auto", "block", "swap", "fallback", "optional",
]);
const FONT_FORMATS = new Map([
  ["woff2", ".woff2"], ["woff", ".woff"],
  ["truetype", ".ttf"], ["opentype", ".otf"],
  ["embedded-opentype", ".eot"], ["svg", ".svg"],
  ["collection", ".ttc"],
]);
const FONT_EXTENSIONS = new Set([
  ".woff2", ".woff", ".ttf", ".otf", ".eot", ".ttc",
]);
const EXT_FONT_MIME = {
  ".woff2": "font/woff2", ".woff": "font/woff",
  ".ttf": "font/ttf", ".otf": "font/otf",
  ".eot": "application/vnd.ms-fontobject",
  ".ttc": "font/collection",
};
const FONT_MIME_ESSENCES = new Set([
  ...Object.values(EXT_FONT_MIME),
  "application/font-woff", "application/font-woff2",
  "application/x-font-ttf", "application/x-font-otf",
  "application/x-font-woff", "font/sfnt",
]);
const KNOWN_DESCRIPTORS = new Set([
  "font-family", "src", "font-style", "font-weight",
  "font-stretch", "font-width", "font-display",
  "unicode-range", "font-variation-settings",
  "font-feature-settings", "font-named-instance",
  "ascent-override", "descent-override",
  "line-gap-override", "size-adjust",
]);
const KNOWN_TECH = new Set([
  "variations", "palettes", "incremental", "color-colrv0",
  "color-colrv1", "color-svg", "color-sbix", "color-cbdt",
  "features-opentype", "features-aat", "features-graphite",
]);
const CSS_WIDE = new Set([
  "inherit", "initial", "unset", "revert", "revert-layer",
]);
const FONT_SYSTEM_KEYWORDS = new Set([
  "caption", "icon", "menu", "message-box", "small-caption",
  "status-bar",
]);
const STRETCH_KEYWORDS = new Set([
  "ultra-condensed", "extra-condensed", "condensed",
  "semi-condensed", "normal", "semi-expanded", "expanded",
  "extra-expanded", "ultra-expanded",
]);
const SIZE_KEYWORDS = new Set([
  "xx-small", "x-small", "small", "medium", "large",
  "x-large", "xx-large", "xxx-large", "smaller", "larger",
  "math",
]);

const normalizeFamily = (name) => name.trim()
  .replace(/^["']|["']$/g, "").replace(/\s+/g, " ")
  .toLowerCase();

/* ---- CSS source parsing --------------------------------
 * Hand-rolled, string/comment aware. Produces @font-face
 * blocks (descriptor list) and style declarations
 * (prop/value) from style rules, recursing into grouping
 * at-rules. @keyframes/@font-feature-values/@counter-
 * style/@property bodies are skipped: font-family there
 * is not a text stack. A102 owns balance/tokenizer
 * defects; this parser is deliberately tolerant of them
 * and judges only font semantics. */
function stripComments(css) {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const c = css[i];
    if (c === "\"" || c === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== c) {
        if (css[j] === "\\") j += 1;
        j += 1;
      }
      out += css.slice(i, Math.min(j + 1, css.length));
      i = j + 1;
    } else if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      const stop = end === -1 ? css.length : end + 2;
      out += " ".repeat(stop - i);
      i = stop;
    } else {
      out += c;
      i += 1;
    }
  }
  return out;
}
/* Split on a top-level separator, respecting strings and
 * ()/[] nesting. */
function splitTopLevel(text, separator) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\"" || c === "'") {
      i += 1;
      while (i < text.length && text[i] !== c) {
        if (text[i] === "\\") i += 1;
        i += 1;
      }
    } else if (c === "(" || c === "[") depth += 1;
    else if (c === ")" || c === "]") depth -= 1;
    else if (c === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}
function parseDeclarations(body) {
  const declarations = [];
  for (const segment of splitTopLevel(body, ";")) {
    const trimmed = segment.trim();
    if (trimmed === "") continue;
    /* A nested rule segment contains a top-level brace;
     * its inner declarations are not this rule's. */
    if (/[{}]/.test(trimmed)) continue;
    const colon = trimmed.indexOf(":");
    if (colon === -1) continue;
    declarations.push({
      prop: trimmed.slice(0, colon).trim().toLowerCase(),
      value: trimmed.slice(colon + 1).trim()
        .replace(/!\s*important\s*$/i, "").trim(),
    });
  }
  return declarations;
}
const SKIP_AT_RULES = new Set([
  "keyframes", "-webkit-keyframes", "-moz-keyframes",
  "font-feature-values", "counter-style", "property",
  "font-palette-values", "position-try",
]);
function parseCssSource(css) {
  const text = stripComments(String(css));
  const fontFaces = [];
  const declarations = [];
  const walk = (chunk) => {
    let i = 0;
    while (i < chunk.length) {
      /* Read a prelude up to a top-level { or ;. */
      let depth = 0;
      const start = i;
      while (i < chunk.length) {
        const c = chunk[i];
        if (c === "\"" || c === "'") {
          i += 1;
          while (i < chunk.length && chunk[i] !== c) {
            if (chunk[i] === "\\") i += 1;
            i += 1;
          }
        } else if (c === "(" || c === "[") depth += 1;
        else if (c === ")" || c === "]") depth -= 1;
        else if (depth === 0 && (c === "{" || c === ";"))
          break;
        i += 1;
      }
      const prelude = chunk.slice(start, i).trim();
      if (i >= chunk.length) break;
      if (chunk[i] === ";") { i += 1; continue; }
      /* chunk[i] === "{" — find the matching close. */
      let braceDepth = 0;
      const bodyStart = i + 1;
      let j = i;
      while (j < chunk.length) {
        const c = chunk[j];
        if (c === "\"" || c === "'") {
          j += 1;
          while (j < chunk.length && chunk[j] !== c) {
            if (chunk[j] === "\\") j += 1;
            j += 1;
          }
        } else if (c === "{") braceDepth += 1;
        else if (c === "}") {
          braceDepth -= 1;
          if (braceDepth === 0) break;
        }
        j += 1;
      }
      const body = chunk.slice(bodyStart, j);
      i = j + 1;
      const at = /^@([a-z-]+)/i.exec(prelude);
      if (at) {
        const name = at[1].toLowerCase();
        if (name === "font-face")
          fontFaces.push(parseDeclarations(body));
        else if (!SKIP_AT_RULES.has(name)) walk(body);
      } else if (prelude !== "") {
        declarations.push(...parseDeclarations(body));
        /* Nested rules inside a style rule: recurse so
         * their declarations are seen too. */
        if (body.includes("{")) walk(body);
      }
    }
  };
  walk(text);
  return { fontFaces, declarations };
}

/* Resolve var(--x[, fallback]) against same-source custom
 * properties, depth-bounded. Returns null when a var()
 * cannot be resolved (counted, not judged). */
function resolveVars(value, customProps, depth = 0) {
  if (!/var\(/i.test(value)) return value;
  if (depth > 5) return null;
  let failed = false;
  const replaced = value.replace(
    /var\(\s*(--[\w-]+)\s*(?:,((?:[^()]|\([^()]*\))*)?)?\)/gi,
    (match, name, fallback) => {
      if (customProps.has(name))
        return customProps.get(name);
      if (fallback !== undefined && fallback.trim() !== "")
        return fallback.trim();
      failed = true;
      return match;
    });
  if (failed) return null;
  return resolveVars(replaced, customProps, depth + 1);
}

/* Parse a font-family stack value (already var-resolved).
 * Returns { families: [{name, generic}], invalid } where
 * a quoted generic name is a named family, not generic. */
function parseStack(value) {
  const families = [];
  let invalid = 0;
  for (const item of splitTopLevel(value, ",")) {
    const trimmed = item.trim();
    if (trimmed === "") { invalid += 1; continue; }
    const quoted = /^"([^"]*)"$/.exec(trimmed) ||
      /^'([^']*)'$/.exec(trimmed);
    if (quoted) {
      const name = normalizeFamily(quoted[1]);
      if (name === "") { invalid += 1; continue; }
      families.push({ name, generic: false });
    } else if (/["']/.test(trimmed)) {
      invalid += 1;
    } else {
      const name = normalizeFamily(trimmed);
      if (name === "" || !/^-?[a-z_][\w-]*(\s+-?[a-z_][\w-]*)*$/
          .test(name)) {
        invalid += 1;
        continue;
      }
      families.push({ name,
        generic: GENERIC_FAMILIES.has(name) });
    }
  }
  return { families, invalid };
}

/* Family-list part of a font shorthand value, or null
 * when no font-size token splits it. */
function shorthandFamilyPart(value) {
  const tokens = [];
  let depth = 0;
  let current = "";
  for (const c of value) {
    if (c === "(") depth += 1;
    else if (c === ")") depth -= 1;
    if (/\s/.test(c) && depth === 0) {
      if (current !== "") tokens.push(current);
      current = "";
    } else current += c;
  }
  if (current !== "") tokens.push(current);
  const isSize = (token) => {
    const base = token.split("/")[0].toLowerCase();
    return SIZE_KEYWORDS.has(base) ||
      /^(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem|pt|pc|%|vw|vh|vmin|vmax|ch|ex|cap|ic|lh|rlh|cm|mm|in|q|svw|svh|lvw|lvh|dvw|dvh)$/
        .test(base) || base === "0" ||
      /^(?:clamp|min|max|calc)\(/.test(base);
  };
  for (let i = 0; i < tokens.length; i++) {
    if (isSize(tokens[i])) {
      /* A line-height may be a separate /-token. */
      let rest = tokens.slice(i + 1);
      if (rest.length > 0 && rest[0].startsWith("/"))
        rest = rest.slice(1);
      return rest.join(" ");
    }
  }
  return null;
}

/* ---- @font-face descriptor grammar -------------------- */
function validFontStyle(value) {
  const v = value.trim().toLowerCase();
  if (v === "normal" || v === "italic") return true;
  const m = /^oblique(?:\s+(-?\d+(?:\.\d+)?(?:deg|grad|rad|turn))(?:\s+(-?\d+(?:\.\d+)?(?:deg|grad|rad|turn)))?)?$/
    .exec(v);
  return m !== null;
}
function validFontWeight(value) {
  const v = value.trim().toLowerCase();
  if (v === "normal" || v === "bold") return true;
  const parts = v.split(/\s+/);
  if (parts.length > 2) return false;
  const nums = parts.map((p) =>
    /^\d+(?:\.\d+)?$/.test(p) ? Number(p) : NaN);
  if (nums.some((n) => !(n >= 1 && n <= 1000))) return false;
  return nums.length === 1 || nums[0] <= nums[1];
}
function validFontStretch(value) {
  const v = value.trim().toLowerCase();
  if (STRETCH_KEYWORDS.has(v)) return true;
  const parts = v.split(/\s+/);
  if (parts.length > 2) return false;
  const nums = parts.map((p) => {
    const m = /^(\d+(?:\.\d+)?)%$/.exec(p);
    return m ? Number(m[1]) : NaN;
  });
  if (nums.some((n) => !(n > 0 && n <= 1000))) return false;
  return nums.length === 1 || nums[0] <= nums[1];
}
function validUnicodeRange(value) {
  const tokens = value.split(",").map((t) => t.trim());
  if (tokens.length === 0 || tokens.some((t) => t === ""))
    return false;
  for (const token of tokens) {
    const single = /^u\+([0-9a-f]{1,6})$/i.exec(token);
    const wild = /^u\+([0-9a-f]{0,5})\?+$/i.exec(token);
    const range = /^u\+([0-9a-f]{1,6})-([0-9a-f]{1,6})$/i
      .exec(token);
    if (single) {
      if (parseInt(single[1], 16) > 0x10ffff) return false;
    } else if (wild) {
      if (token.length > 8) return false;
    } else if (range) {
      const lo = parseInt(range[1], 16);
      const hi = parseInt(range[2], 16);
      if (lo > hi || hi > 0x10ffff) return false;
    } else return false;
  }
  return true;
}
const unquote = (value) => {
  const m = /^\s*"([^"]*)"\s*$/.exec(value) ||
    /^\s*'([^']*)'\s*$/.exec(value);
  return m ? m[1] : null;
};

/* Parse one src descriptor value into items:
 * [{ kind: "local", name } |
 *  { kind: "url", url, format, tech }] plus invalid
 * count for malformed items/unknown format/tech. */
function parseSrcList(value) {
  const items = [];
  let invalid = 0;
  for (const rawItem of splitTopLevel(value, ",")) {
    const item = rawItem.trim();
    if (item === "") { invalid += 1; continue; }
    const fns = [];
    let rest = item;
    let malformed = false;
    while (rest.trim() !== "") {
      const m = /^\s*([a-z-]+)\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^()]*?)\s*\)/i
        .exec(rest);
      if (!m) { malformed = true; break; }
      fns.push({ name: m[1].toLowerCase(),
        arg: m[2].trim() });
      rest = rest.slice(m[0].length);
    }
    if (malformed || fns.length === 0) {
      invalid += 1;
      continue;
    }
    const first = fns[0];
    if (first.name === "local") {
      if (fns.length !== 1) invalid += 1;
      const name = unquote(first.arg) ?? first.arg;
      if (name.trim() === "") invalid += 1;
      else items.push({ kind: "local", name });
    } else if (first.name === "url") {
      const url = unquote(first.arg) ?? first.arg;
      let format = null;
      let tech = null;
      for (const fn of fns.slice(1)) {
        if (fn.name === "format" && format === null) {
          format = (unquote(fn.arg) ?? fn.arg).toLowerCase();
          if (!FONT_FORMATS.has(format)) invalid += 1;
        } else if (fn.name === "tech" && tech === null) {
          tech = (unquote(fn.arg) ?? fn.arg).toLowerCase();
          if (!KNOWN_TECH.has(tech)) invalid += 1;
        } else invalid += 1;
      }
      if (url.trim() === "") invalid += 1;
      else items.push({ kind: "url", url: url.trim(),
        format, tech });
    } else {
      invalid += 1;
    }
  }
  if (items.length === 0 && invalid === 0) invalid = 1;
  return { items, invalid };
}

/* ---- Google Fonts URL grammar ------------------------- */
/* Returns { invalid, displayInvalid, families } — family
 * names normalized, never echoed in findings. */
function parseGoogleFontsUrl(url) {
  const out = { invalid: 0, displayInvalid: 0, families: [] };
  if (url.protocol !== "https:") out.invalid += 1;
  const isCss2 = url.pathname === "/css2";
  const isCss = url.pathname === "/css";
  if (!isCss2 && !isCss) out.invalid += 1;
  const allowed = isCss
    ? new Set(["family", "display", "subset", "text"])
    : new Set(["family", "display", "text"]);
  const seen = new Map();
  for (const key of url.searchParams.keys()) {
    if (!allowed.has(key)) out.invalid += 1;
    seen.set(key, (seen.get(key) || 0) + 1);
  }
  for (const key of ["text", "subset"])
    if ((seen.get(key) || 0) > 1) out.invalid += 1;
  const displays = url.searchParams.getAll("display");
  if (displays.length !== 1 ||
      !FONT_DISPLAY_VALUES.has(displays[0] || ""))
    out.displayInvalid += 1;
  const text = url.searchParams.get("text");
  if (text !== null && text === "") out.invalid += 1;
  const subset = url.searchParams.get("subset");
  if (subset !== null &&
      !/^[a-z-]+(,[a-z-]+)*$/.test(subset))
    out.invalid += 1;
  const familyValues = url.searchParams.getAll("family");
  if (familyValues.length === 0) out.invalid += 1;
  for (const rawValue of familyValues) {
    /* css v1 packs families pipe-separated in one param. */
    const specs = isCss ? rawValue.split("|") : [rawValue];
    for (const spec of specs) {
      const colon = spec.indexOf(":");
      const name = (colon === -1 ? spec : spec.slice(0, colon))
        .replace(/\+/g, " ");
      if (!/^[A-Za-z0-9][A-Za-z0-9 .'-]*$/.test(name) ||
          name.trim() !== name)
        out.invalid += 1;
      else out.families.push(normalizeFamily(name));
      if (colon === -1) continue;
      const rest = spec.slice(colon + 1);
      if (isCss) {
        const styles = rest.split(",");
        if (styles.some((s) =>
            !/^(\d{3})?(italic|bold|normal)?$/.test(s) ||
            s === ""))
          out.invalid += 1;
        continue;
      }
      const at = rest.indexOf("@");
      if (at === -1) { out.invalid += 1; continue; }
      const axes = rest.slice(0, at).split(",");
      const tuples = rest.slice(at + 1).split(";");
      if (axes.some((a) => !/^[A-Za-z]{4}$/.test(a)))
        out.invalid += 1;
      /* Google requires lowercase axes first, each group
       * alphabetical. */
      const sorted = [...axes].sort((a, b) => {
        const rank = (x) => (x === x.toLowerCase() ? 0 : 1);
        return rank(a) - rank(b) ||
          (a < b ? -1 : a > b ? 1 : 0);
      });
      if (axes.join(",") !== sorted.join(",") ||
          new Set(axes).size !== axes.length)
        out.invalid += 1;
      for (const tuple of tuples) {
        const values = tuple.split(",");
        if (values.length !== axes.length) {
          out.invalid += 1;
          continue;
        }
        values.forEach((value, idx) => {
          const range = /^(\d+(?:\.\d+)?)\.\.(\d+(?:\.\d+)?)$/
            .exec(value);
          const single = /^\d+(?:\.\d+)?$/.test(value)
            ? Number(value) : null;
          if (!range && single === null) {
            out.invalid += 1;
            return;
          }
          const lo = range ? Number(range[1]) : single;
          const hi = range ? Number(range[2]) : single;
          if (lo > hi) out.invalid += 1;
          if (axes[idx] === "ital" &&
              (!(lo === 0 || lo === 1) || hi > 1))
            out.invalid += 1;
          if (axes[idx] === "wght" &&
              (lo < 1 || hi > 1000))
            out.invalid += 1;
        });
      }
    }
  }
  return out;
}

/* ---- CSP helpers -------------------------------------- */
/* Full directive map with duplicate counts (A110's
 * parseCsp tracks only duplicate script-src). */
function parseCspFull(metas) {
  const cspMetas = metas.filter((meta) =>
    (meta.attrs.get("http-equiv") ?? "").trim().toLowerCase() ===
      "content-security-policy");
  const directives = new Map();
  const duplicates = new Map();
  if (cspMetas.length > 0) {
    const policy = cspMetas[0].attrs.get("content") ?? "";
    for (const part of policy.split(";")) {
      const tokens = part.trim().split(/\s+/).filter(Boolean);
      if (tokens.length === 0) continue;
      const name = tokens[0].toLowerCase();
      if (directives.has(name))
        duplicates.set(name, (duplicates.get(name) || 0) + 1);
      else directives.set(name, tokens.slice(1));
    }
  }
  return { metaCount: cspMetas.length, directives,
    duplicates };
}
function hostSourceOrigin(token) {
  if (token.startsWith("'") || token === "*") return null;
  if (/^[a-z][a-z0-9+.-]*:$/i.test(token)) return null;
  let value = token;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value))
    value = "https://" + value;
  try {
    const url = new URL(value.replace("://*.", "://wildcard."));
    return url.origin;
  } catch { return null; }
}
function directiveAllowsOrigin(tokens, origin) {
  if (!tokens || !origin) return false;
  for (const token of tokens) {
    if (token === "*") return true;
    const lower = token.toLowerCase();
    if (lower === "https:" &&
        origin.startsWith("https://")) return true;
    if (lower === "http:") return true;
    if (hostSourceOrigin(token) === origin) return true;
    const m = /^(?:https?:\/\/)?\*\.(.+)$/i.exec(token);
    if (m) {
      try {
        const host = new URL(origin).hostname;
        if (host.endsWith("." +
            m[1].split("/")[0].split(":")[0]))
          return true;
      } catch { /* not an origin */ }
    }
  }
  return false;
}
const BROAD_TOKENS = new Set([
  "*", "http:", "https:", "data:", "blob:", "filesystem:",
]);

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
  return "font-loading/" + finding.rule + ": " +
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

/* Font-file magic vs extension. Returns true when the
 * header is consistent. woff/woff2 also carry a declared
 * total length that must equal the file size. */
function fontMagicOk(ext, buf) {
  if (buf.length === 0) return false;
  const magic = buf.slice(0, 4).toString("latin1");
  switch (ext) {
    case ".woff2":
      return magic === "wOF2" && buf.length >= 48 &&
        buf.readUInt32BE(8) === buf.length;
    case ".woff":
      return magic === "wOFF" && buf.length >= 44 &&
        buf.readUInt32BE(8) === buf.length;
    case ".ttf":
      return buf.length >= 12 &&
        (magic === "\x00\x01\x00\x00" || magic === "true" ||
         magic === "typ1");
    case ".otf":
      return buf.length >= 12 && magic === "OTTO";
    case ".ttc":
      return buf.length >= 12 && magic === "ttcf";
    case ".eot":
      return buf.length >= 36 &&
        buf[34] === 0x4c && buf[35] === 0x50;
    default:
      return false;
  }
}
const DISTINCTIVE_FONT_MAGIC = new Set([
  "wOF2", "wOFF", "OTTO", "ttcf",
]);

function auditTree(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    fontPages: 0, fontCssFiles: 0, fontInlineStyleBlocks: 0,
    fontStylesheetLinks: 0, fontLocalStylesheets: 0,
    fontGoogleLinks: 0, fontGooglePages: 0,
    fontGoogleFamilies: 0, fontPreconnectLinks: 0,
    fontPreloads: 0, fontFaceRules: 0, fontFaceFamilies: 0,
    fontSrcUrls: 0, fontSrcLocalUrls: 0, fontSrcLocalItems: 0,
    fontFiles: 0, fontBytes: 0, fontStacks: 0,
    fontStacksGeneric: 0, fontStacksUnresolvedVar: 0,
    fontReferencedFamilies: 0, fontKnownLocalFamiliesUsed: 0,
    fontCspFontSelfPages: 0, fontCspFontNonePages: 0,
    fontCspFontGooglePages: 0, fontCspFontOtherPages: 0,
    fontCspStyleSelfPages: 0, fontCspStyleGooglePages: 0,
    fontCspStyleNonePages: 0, fontCspStyleOtherPages: 0,
    fontUnloadedCssFiles: 0, fontKnownLegacy: 0,
  };
  const inventory = (p) => findings.push({
    check: "font-loading", path: p,
    detail: "font-loading/inventory: 1 occurrence(s)" });

  const allFiles = walkFiles(siteDir);
  const relOf = (file) => path.relative(siteDir, file)
    .split(path.sep).join("/");
  const siteFiles = new Set(allFiles.map(relOf));
  const htmlRels = [...siteFiles]
    .filter((rel) => rel.toLowerCase().endsWith(".html"))
    .sort();
  const cssRels = [...siteFiles]
    .filter((rel) => rel.toLowerCase().endsWith(".css"))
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

  /* ---- CSS source audit (file or inline block) ----
   * Returns { checker, definedFamilies, referencedFamilies,
   * faceIdentities, srcTargets, needsSelf, needsData,
   * externalOrigins } and bumps summary stack/face counts
   * once per source. srcTargets are resolved site-relative
   * font files; needs* feed the page CSP checks. */
  const auditCssSource = (cssText, sourceDirRel) => {
    const checker = makeChecker();
    const { fontFaces, declarations } = parseCssSource(cssText);
    const customProps = new Map();
    for (const decl of declarations)
      if (decl.prop.startsWith("--"))
        customProps.set(decl.prop, decl.value);

    const definedFamilies = new Set();
    const faceIdentities = [];
    const srcTargets = new Set();
    let needsSelf = false;
    let needsData = false;
    const externalOrigins = new Set();

    for (const descriptors of fontFaces) {
      summary.fontFaceRules += 1;
      const byProp = new Map();
      for (const desc of descriptors) {
        if (!KNOWN_DESCRIPTORS.has(desc.prop))
          checker.bump("font-face-descriptor-invalid");
        if (byProp.has(desc.prop))
          checker.bump("font-face-descriptor-invalid");
        else byProp.set(desc.prop, desc.value);
      }
      const familyRaw = byProp.get("font-family");
      let family = null;
      if (familyRaw === undefined) {
        checker.bump("font-face-descriptor-invalid");
      } else {
        const parsed = parseStack(
          resolveVars(familyRaw, customProps) ?? familyRaw);
        if (parsed.invalid > 0 ||
            parsed.families.length !== 1 ||
            GENERIC_FAMILIES.has(
              parsed.families[0]?.name ?? ""))
          checker.bump("font-face-descriptor-invalid");
        else {
          family = parsed.families[0].name;
          definedFamilies.add(family);
        }
      }
      const style = byProp.get("font-style");
      if (style !== undefined && !validFontStyle(style))
        checker.bump("font-face-descriptor-invalid");
      const weight = byProp.get("font-weight");
      if (weight !== undefined && !validFontWeight(weight))
        checker.bump("font-face-descriptor-invalid");
      for (const prop of ["font-stretch", "font-width"]) {
        const stretch = byProp.get(prop);
        if (stretch !== undefined &&
            !validFontStretch(stretch))
          checker.bump("font-face-descriptor-invalid");
      }
      const unicodeRange = byProp.get("unicode-range");
      if (unicodeRange !== undefined &&
          !validUnicodeRange(unicodeRange))
        checker.bump("font-face-descriptor-invalid");
      for (const prop of ["ascent-override",
          "descent-override", "line-gap-override",
          "size-adjust"]) {
        const override = byProp.get(prop);
        if (override !== undefined &&
            !/^\d+(?:\.\d+)?%$/.test(override.trim()) &&
            override.trim().toLowerCase() !== "normal")
          checker.bump("font-face-descriptor-invalid");
      }
      const display = byProp.get("font-display");
      if (display === undefined ||
          !FONT_DISPLAY_VALUES.has(
            display.trim().toLowerCase()))
        checker.bump("font-display-invalid");

      const src = byProp.get("src");
      if (src === undefined) {
        checker.bump("font-face-descriptor-invalid");
      } else {
        const { items, invalid } = parseSrcList(src);
        checker.bump("font-face-src-invalid", invalid);
        for (const item of items) {
          if (item.kind === "local") {
            summary.fontSrcLocalItems += 1;
            continue;
          }
          summary.fontSrcUrls += 1;
          const ref = scriptLoading.classifyRef(
            item.url, sourceDirRel);
          if (ref.kind === "scheme") {
            checker.bump("font-face-src-invalid");
            if (/^data:/i.test(item.url.trim()))
              needsData = true;
            continue;
          }
          if (ref.kind === "external") {
            checker.bump("font-face-src-invalid");
            if (ref.origin) externalOrigins.add(ref.origin);
            continue;
          }
          if (ref.kind === "empty" || ref.rel === null ||
              !siteFiles.has(ref.rel)) {
            checker.bump("font-face-src-unresolved");
            continue;
          }
          const ext = path.posix.extname(ref.rel)
            .toLowerCase();
          if (!FONT_EXTENSIONS.has(ext)) {
            checker.bump("font-face-src-unresolved");
            continue;
          }
          summary.fontSrcLocalUrls += 1;
          needsSelf = true;
          srcTargets.add(ref.rel);
          if (item.format !== null &&
              FONT_FORMATS.has(item.format) &&
              FONT_FORMATS.get(item.format) !== ext)
            checker.bump("font-face-src-invalid");
        }
      }
      faceIdentities.push([
        family ?? "",
        (style ?? "normal").trim().toLowerCase()
          .replace(/\s+/g, " "),
        (weight ?? "normal").trim().toLowerCase()
          .replace(/\s+/g, " ")
          .replace(/^normal$/, "400")
          .replace(/^bold$/, "700"),
        (byProp.get("font-stretch") ??
          byProp.get("font-width") ?? "normal")
          .trim().toLowerCase().replace(/\s+/g, " "),
        (unicodeRange ?? "").trim().toLowerCase()
          .replace(/\s+/g, ""),
      ].join("|"));
    }
    {
      const seen = new Set();
      for (const identity of faceIdentities) {
        if (seen.has(identity))
          checker.bump("font-face-duplicate");
        seen.add(identity);
      }
    }

    const referencedFamilies = new Set();
    const judgeStack = (rawValue) => {
      const resolved = resolveVars(rawValue, customProps);
      if (resolved === null) {
        summary.fontStacksUnresolvedVar += 1;
        return;
      }
      const value = resolved.trim();
      if (CSS_WIDE.has(value.toLowerCase())) return;
      const { families, invalid } = parseStack(value);
      checker.bump("font-family-declaration-invalid",
        invalid);
      if (families.length === 0) {
        if (invalid === 0)
          checker.bump("font-family-declaration-invalid");
        return;
      }
      summary.fontStacks += 1;
      if (!families.some((f) => f.generic))
        checker.bump("font-stack-no-generic");
      else summary.fontStacksGeneric += 1;
      {
        const seen = new Set();
        let extras = 0;
        for (const f of families) {
          if (seen.has(f.name)) extras += 1;
          seen.add(f.name);
        }
        checker.bump("font-stack-duplicate-family", extras);
      }
      for (const f of families)
        if (!f.generic) referencedFamilies.add(f.name);
    };
    for (const decl of declarations) {
      if (decl.prop === "font-family") {
        judgeStack(decl.value);
      } else if (decl.prop === "font") {
        const resolved = resolveVars(decl.value, customProps);
        if (resolved === null) {
          summary.fontStacksUnresolvedVar += 1;
          continue;
        }
        const value = resolved.trim();
        if (CSS_WIDE.has(value.toLowerCase()) ||
            FONT_SYSTEM_KEYWORDS.has(value.toLowerCase()))
          continue;
        const familyPart = shorthandFamilyPart(value);
        if (familyPart === null || familyPart.trim() === "")
          checker.bump("font-family-declaration-invalid");
        else judgeStack(familyPart);
      }
    }
    return { checker, definedFamilies, referencedFamilies,
      faceIdentities, srcTargets, needsSelf, needsData,
      externalOrigins };
  };

  /* CSS files first: pages union their results. */
  const cssResults = new Map(); /* rel -> auditCssSource */
  for (const cssRel of cssRels) {
    const buf = readBuffer(cssRel);
    if (buf === null) { inventory("site/" + cssRel); continue; }
    summary.fontCssFiles += 1;
    cssResults.set(cssRel,
      auditCssSource(buf.toString("utf8"), dirOf(cssRel)));
  }

  /* ---- page audit ---- */
  const cssLoadedBy = new Map(); /* css rel -> [page rel] */
  const pageReferenced = new Map(); /* page rel -> Set */
  const allReferenced = new Set();
  const allDefined = new Set();
  const knownLocalUsed = new Set();
  const referencedFontTargets = new Set();
  for (const result of cssResults.values()) {
    for (const f of result.definedFamilies) allDefined.add(f);
    for (const t of result.srcTargets)
      referencedFontTargets.add(t);
  }

  for (const pageRel of htmlRels) {
    const buf = readBuffer(pageRel);
    if (buf === null) { inventory("site/" + pageRel); continue; }
    const html = buf.toString("utf8");
    summary.fontPages += 1;
    const checker = makeChecker();
    const pageDir = dirOf(pageRel);
    const { links, metas } = scriptLoading.scanPage(html);
    const relsOf = (link) => (link.attrs.get("rel") ?? "")
      .trim().toLowerCase().split(/\s+/).filter(Boolean);

    const loadedCss = [];
    const googleFamilies = [];
    let googleLinks = 0;
    const sheetKeys = new Set();
    const preconnects = [];
    const fontPreloads = [];
    for (const link of links) {
      const rels = relsOf(link);
      const href = link.attrs.get("href");
      if (rels.includes("preconnect")) {
        summary.fontPreconnectLinks += 1;
        const ref = href === undefined
          ? { kind: "empty" }
          : scriptLoading.classifyRef(href, pageDir);
        preconnects.push({ link,
          origin: ref.kind === "external" ? ref.origin : null });
      }
      if (rels.includes("preload") &&
          (link.attrs.get("as") ?? "").trim().toLowerCase() ===
            "font")
        fontPreloads.push(link);
      if (!rels.includes("stylesheet")) continue;
      summary.fontStylesheetLinks += 1;
      if (href === undefined || href.trim() === "") {
        checker.bump("stylesheet-unresolved");
        continue;
      }
      const ref = scriptLoading.classifyRef(href, pageDir);
      if (ref.kind === "scheme") {
        checker.bump("stylesheet-scheme");
        continue;
      }
      if (ref.kind === "empty") {
        checker.bump("stylesheet-unresolved");
        continue;
      }
      if (ref.kind === "external") {
        const key = "ext:" + (ref.url ? ref.url.href : href);
        if (sheetKeys.has(key))
          checker.bump("duplicate-stylesheet");
        sheetKeys.add(key);
        if (ref.origin === GF_CSS_ORIGIN && ref.url) {
          googleLinks += 1;
          summary.fontGoogleLinks += 1;
          const parsed = parseGoogleFontsUrl(ref.url);
          checker.bump("google-fonts-url-invalid",
            parsed.invalid);
          checker.bump("google-fonts-display-invalid",
            parsed.displayInvalid);
          googleFamilies.push(...parsed.families);
        } else {
          checker.bump("stylesheet-external-unapproved");
        }
        continue;
      }
      if (ref.rel === null || !siteFiles.has(ref.rel)) {
        checker.bump("stylesheet-unresolved");
        continue;
      }
      summary.fontLocalStylesheets += 1;
      if (sheetKeys.has(ref.rel))
        checker.bump("duplicate-stylesheet");
      sheetKeys.add(ref.rel);
      if (cssResults.has(ref.rel)) {
        loadedCss.push(ref.rel);
        if (!cssLoadedBy.has(ref.rel))
          cssLoadedBy.set(ref.rel, []);
        cssLoadedBy.get(ref.rel).push(pageRel);
      }
    }
    if (googleLinks > 0) summary.fontGooglePages += 1;
    summary.fontGoogleFamilies += googleFamilies.length;

    /* Inline <style> blocks belong to the page. */
    const inlineBlocks = cssAudit.extractInlineStyles(html);
    summary.fontInlineStyleBlocks += inlineBlocks.length;
    const inlineResults = inlineBlocks.map((block) =>
      auditCssSource(block, pageDir));
    for (const result of inlineResults) {
      for (const v of result.checker.violations())
        checker.bump(v.rule, v.count);
      for (const f of result.definedFamilies)
        allDefined.add(f);
      for (const t of result.srcTargets)
        referencedFontTargets.add(t);
    }

    /* Union of what the page loads. */
    const defined = new Set();
    const referenced = new Set();
    const identities = [];
    const srcTargets = new Set();
    let needsSelfFont = false;
    let needsDataFont = false;
    const externalFontOrigins = new Set();
    const absorb = (result) => {
      for (const f of result.definedFamilies) defined.add(f);
      for (const f of result.referencedFamilies)
        referenced.add(f);
      identities.push(...result.faceIdentities);
      for (const t of result.srcTargets) srcTargets.add(t);
      if (result.needsSelf) needsSelfFont = true;
      if (result.needsData) needsDataFont = true;
      for (const o of result.externalOrigins)
        externalFontOrigins.add(o);
    };
    for (const cssRel of new Set(loadedCss))
      absorb(cssResults.get(cssRel));
    for (const result of inlineResults) absorb(result);
    pageReferenced.set(pageRel, referenced);
    for (const f of referenced) {
      allReferenced.add(f);
      if (KNOWN_LOCAL_FAMILIES.has(f)) knownLocalUsed.add(f);
    }

    /* Google Fonts preconnect pairing. */
    const gfPreconnects = preconnects.filter((p) =>
      p.origin === GF_CSS_ORIGIN ||
      p.origin === GF_FONT_ORIGIN);
    if (googleLinks > 0) {
      const corsState = (p) => {
        if (!p.link.attrs.has("crossorigin")) return "none";
        const v = p.link.attrs.get("crossorigin")
          .trim().toLowerCase();
        return v === "" || v === "anonymous"
          ? "anonymous" : v;
      };
      const cssHalf = gfPreconnects.some((p) =>
        p.origin === GF_CSS_ORIGIN &&
        corsState(p) === "none");
      const fontHalf = gfPreconnects.some((p) =>
        p.origin === GF_FONT_ORIGIN &&
        corsState(p) === "anonymous");
      checker.bump("google-fonts-preconnect-missing",
        (cssHalf ? 0 : 1) + (fontHalf ? 0 : 1));
    } else if (gfPreconnects.length > 0) {
      checker.bump("font-preconnect-unpaired",
        gfPreconnects.length);
    }

    /* Duplicate font requests. */
    {
      const seen = new Set();
      let extras = 0;
      for (const family of googleFamilies) {
        if (seen.has(family)) extras += 1;
        seen.add(family);
      }
      let bothWays = 0;
      for (const family of seen)
        if (defined.has(family)) bothWays += 1;
      checker.bump("duplicate-font-request",
        extras + bothWays);
    }
    /* Duplicate @font-face identity across loaded CSS. */
    {
      const seen = new Set();
      let extras = 0;
      for (const identity of identities) {
        if (seen.has(identity)) extras += 1;
        seen.add(identity);
      }
      checker.bump("duplicate-font-face", extras);
    }
    /* Undefined stack families. */
    {
      const googleSet = new Set(googleFamilies);
      let undefinedCount = 0;
      for (const family of referenced)
        if (!defined.has(family) &&
            !googleSet.has(family) &&
            !KNOWN_LOCAL_FAMILIES.has(family))
          undefinedCount += 1;
      checker.bump("page-font-family-undefined",
        undefinedCount);
    }

    /* Font preloads. */
    summary.fontPreloads += fontPreloads.length;
    for (const link of fontPreloads) {
      const href = link.attrs.get("href");
      const type = link.attrs.has("type")
        ? link.attrs.get("type").trim().toLowerCase()
            .split(";")[0].trim()
        : null;
      if (href === undefined || href.trim() === "") {
        checker.bump("font-preload-invalid");
        continue;
      }
      const ref = scriptLoading.classifyRef(href, pageDir);
      if (ref.kind === "external") {
        if (ref.origin !== GF_FONT_ORIGIN) {
          checker.bump("font-preload-invalid");
        } else if (googleLinks === 0) {
          checker.bump("font-preload-unused");
        }
        if (type !== null && !FONT_MIME_ESSENCES.has(type))
          checker.bump("font-preload-invalid");
        continue;
      }
      if (ref.kind !== "local" || ref.rel === null ||
          !siteFiles.has(ref.rel)) {
        checker.bump("font-preload-invalid");
        continue;
      }
      const ext = path.posix.extname(ref.rel).toLowerCase();
      if (!FONT_EXTENSIONS.has(ext))
        checker.bump("font-preload-invalid");
      else if (type !== null &&
          type !== EXT_FONT_MIME[ext] &&
          !(ext === ".ttf" &&
            type === "application/x-font-ttf"))
        checker.bump("font-preload-invalid");
      if (!srcTargets.has(ref.rel))
        checker.bump("font-preload-unused");
    }

    /* CSP font/style consistency. */
    const csp = parseCspFull(metas);
    const effective = (names) => {
      for (const name of names)
        if (csp.directives.has(name))
          return csp.directives.get(name);
      return null;
    };
    const fontTokens = effective(
      ["font-src", "default-src"]);
    const styleTokens = effective(
      ["style-src-elem", "style-src", "default-src"]);
    const loadsStyles =
      (loadedCss.length > 0 || googleLinks > 0 ||
       inlineBlocks.length > 0 ||
       links.some((l) => relsOf(l).includes("stylesheet")));
    if (csp.metaCount >= 1) {
      let incoherent = 0;
      for (const name of ["font-src", "style-src",
          "style-src-elem"])
        incoherent += csp.duplicates.get(name) || 0;
      for (const tokens of [fontTokens, styleTokens])
        if (tokens && tokens.includes("'none'") &&
            tokens.length > 1)
          incoherent += 1;
      if (loadsStyles && fontTokens === null)
        incoherent += 1;
      if (loadsStyles && styleTokens === null)
        incoherent += 1;
      checker.bump("csp-font-directive-incoherent",
        incoherent);
    }
    const classifyTokens = (tokens) => {
      if (!tokens) return "other";
      if (tokens.length === 1 && tokens[0] === "'none'")
        return "none";
      const origins = new Set(tokens
        .map(hostSourceOrigin).filter(Boolean));
      const self = tokens.includes("'self'");
      if (self && origins.size === 0) return "self";
      if (!self && origins.size === 1 &&
          origins.has(GF_FONT_ORIGIN)) return "google";
      if (self && origins.size === 1 &&
          origins.has(GF_CSS_ORIGIN)) return "google";
      return "other";
    };
    const fontClass = classifyTokens(fontTokens);
    if (fontClass === "self")
      summary.fontCspFontSelfPages += 1;
    else if (fontClass === "none")
      summary.fontCspFontNonePages += 1;
    else if (fontClass === "google")
      summary.fontCspFontGooglePages += 1;
    else summary.fontCspFontOtherPages += 1;
    const styleClass = classifyTokens(styleTokens);
    if (styleClass === "self")
      summary.fontCspStyleSelfPages += 1;
    else if (styleClass === "none")
      summary.fontCspStyleNonePages += 1;
    else if (styleClass === "google")
      summary.fontCspStyleGooglePages += 1;
    else summary.fontCspStyleOtherPages += 1;

    if (csp.metaCount >= 1 && fontTokens !== null) {
      let blocked = 0;
      if (needsSelfFont &&
          !fontTokens.includes("'self'") &&
          !directiveAllowsOrigin(fontTokens,
            SELF_HOST_ORIGIN))
        blocked += 1;
      if (googleLinks > 0 &&
          !directiveAllowsOrigin(fontTokens,
            GF_FONT_ORIGIN))
        blocked += 1;
      if (needsDataFont &&
          !fontTokens.includes("data:"))
        blocked += 1;
      for (const origin of externalFontOrigins)
        if (!directiveAllowsOrigin(fontTokens, origin))
          blocked += 1;
      checker.bump("csp-font-src-blocked", blocked);
      checker.bump("csp-font-src-broad",
        fontTokens.filter((t) =>
          BROAD_TOKENS.has(t.toLowerCase())).length);
      let unused = 0;
      if (fontTokens.includes("'self'") && !needsSelfFont)
        unused += 1;
      for (const token of fontTokens) {
        const origin = hostSourceOrigin(token);
        if (!origin) continue;
        const used =
          (origin === GF_FONT_ORIGIN && googleLinks > 0) ||
          (origin === SELF_HOST_ORIGIN && needsSelfFont) ||
          externalFontOrigins.has(origin);
        if (!used) unused += 1;
      }
      checker.bump("csp-font-src-unused", unused);
    }
    if (csp.metaCount >= 1 && styleTokens !== null) {
      let blocked = 0;
      const hasLocalSheet = loadedCss.length > 0 ||
        links.some((l) => {
          if (!relsOf(l).includes("stylesheet")) return false;
          const href = l.attrs.get("href");
          if (href === undefined) return false;
          const ref = scriptLoading.classifyRef(
            href, pageDir);
          return ref.kind === "local" && ref.rel !== null &&
            siteFiles.has(ref.rel);
        });
      if (hasLocalSheet &&
          !styleTokens.includes("'self'") &&
          !directiveAllowsOrigin(styleTokens,
            SELF_HOST_ORIGIN))
        blocked += 1;
      if (googleLinks > 0 &&
          !directiveAllowsOrigin(styleTokens,
            GF_CSS_ORIGIN))
        blocked += 1;
      if (inlineBlocks.length > 0 &&
          !styleTokens.includes("'unsafe-inline'")) {
        const hashTokens = new Set(styleTokens
          .map((t) =>
            /^'(sha256|sha384|sha512)-([^']+)'$/.exec(t))
          .filter(Boolean)
          .map((m) => m[1] + "-" + m[2]));
        const nonceTokens = new Set(styleTokens
          .map((t) => /^'nonce-([^']+)'$/.exec(t))
          .filter(Boolean).map((m) => m[1]));
        /* Nonces live on the style element; scanPage does
         * not return style attrs, so a nonce token alone
         * is credited (documented limit). */
        if (nonceTokens.size === 0) {
          for (const block of inlineBlocks) {
            const hashed = ["sha256", "sha384", "sha512"]
              .some((algo) => hashTokens.has(algo + "-" +
                crypto.createHash(algo).update(block, "utf8")
                  .digest("base64")));
            if (!hashed) blocked += 1;
          }
        }
      }
      checker.bump("csp-style-src-blocked", blocked);
      checker.bump("csp-style-src-broad",
        styleTokens.filter((t) =>
          BROAD_TOKENS.has(t.toLowerCase())).length);
      let unusedOrigin = 0;
      for (const token of styleTokens) {
        const origin = hostSourceOrigin(token);
        if (!origin) continue;
        const used =
          (origin === GF_CSS_ORIGIN && googleLinks > 0) ||
          (origin === SELF_HOST_ORIGIN && hasLocalSheet);
        if (!used) unusedOrigin += 1;
      }
      checker.bump("csp-style-src-unused-origin",
        unusedOrigin);
    }

    const applied = applyKnownLegacy(
      "site/" + pageRel, checker.violations());
    summary.fontKnownLegacy += applied.knownLegacy;
    for (const f of applied.findings)
      findings.push({ check: "font-loading",
        path: "site/" + pageRel, detail: formatDetail(f) });
  }
  if (htmlRels.length === 0) inventory("site");

  /* CSS-file findings, including family usage across the
   * pages that load each file. */
  for (const [cssRel, result] of cssResults) {
    const loaders = cssLoadedBy.get(cssRel) || [];
    if (loaders.length === 0) {
      summary.fontUnloadedCssFiles += 1;
    } else if (result.definedFamilies.size > 0) {
      const referenced = new Set(result.referencedFamilies);
      for (const pageRel of loaders)
        for (const f of pageReferenced.get(pageRel) || [])
          referenced.add(f);
      let unused = 0;
      for (const family of result.definedFamilies)
        if (!referenced.has(family)) unused += 1;
      result.checker.bump("font-face-family-unused", unused);
    }
    const applied = applyKnownLegacy(
      "site/" + cssRel, result.checker.violations());
    summary.fontKnownLegacy += applied.knownLegacy;
    for (const f of applied.findings)
      findings.push({ check: "font-loading",
        path: "site/" + cssRel, detail: formatDetail(f) });
  }

  /* ---- shipped font files ---- */
  const fontFileRels = [...siteFiles].filter((rel) =>
    FONT_EXTENSIONS.has(
      path.posix.extname(rel).toLowerCase())).sort();
  const contentHashes = new Map();
  for (const rel of fontFileRels) {
    const buf = readBuffer(rel);
    const checker = makeChecker();
    if (buf === null) { inventory("site/" + rel); continue; }
    summary.fontFiles += 1;
    summary.fontBytes += buf.length;
    const ext = path.posix.extname(rel).toLowerCase();
    if (!fontMagicOk(ext, buf))
      checker.bump("font-file-format-invalid");
    if (!referencedFontTargets.has(rel))
      checker.bump("font-file-unreferenced");
    const hash = crypto.createHash("sha256").update(buf)
      .digest("hex");
    if (contentHashes.has(hash))
      checker.bump("font-file-duplicate-content");
    else contentHashes.set(hash, rel);
    const applied = applyKnownLegacy(
      "site/" + rel, checker.violations());
    summary.fontKnownLegacy += applied.knownLegacy;
    for (const f of applied.findings)
      findings.push({ check: "font-loading",
        path: "site/" + rel, detail: formatDetail(f) });
  }
  /* Distinctive font magic under a non-font extension. */
  for (const rel of [...siteFiles].sort()) {
    const ext = path.posix.extname(rel).toLowerCase();
    if (FONT_EXTENSIONS.has(ext)) continue;
    const buf = readBuffer(rel);
    if (buf === null || buf.length < 4) continue;
    if (DISTINCTIVE_FONT_MAGIC.has(
        buf.slice(0, 4).toString("latin1")))
      findings.push({ check: "font-loading",
        path: "site/" + rel,
        detail: formatDetail(
          { rule: "font-file-format-invalid", count: 1 }) });
  }

  summary.fontFaceFamilies = allDefined.size;
  summary.fontReferencedFamilies = allReferenced.size;
  summary.fontKnownLocalFamiliesUsed = knownLocalUsed.size;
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
        "Usage: node tools/font-loading-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error(
        "font-loading-audit: unknown argument: " + argv[i]);
      console.error(
        "Usage: node tools/font-loading-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("font-loading-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  pages " + s.fontPages +
      "; css files " + s.fontCssFiles +
      " (" + s.fontUnloadedCssFiles + " unloaded)" +
      ", inline style blocks " + s.fontInlineStyleBlocks +
      "; stylesheet links " + s.fontStylesheetLinks +
      " (" + s.fontLocalStylesheets + " local, " +
      s.fontGoogleLinks + " google-fonts on " +
      s.fontGooglePages + " page(s), " +
      s.fontGoogleFamilies + " families)" +
      "; preconnects " + s.fontPreconnectLinks +
      "; font preloads " + s.fontPreloads);
    console.log("  @font-face rules " + s.fontFaceRules +
      ", families " + s.fontFaceFamilies +
      "; src urls " + s.fontSrcUrls +
      " (" + s.fontSrcLocalUrls + " local)" +
      ", local() items " + s.fontSrcLocalItems +
      "; font files " + s.fontFiles +
      ", " + s.fontBytes + " bytes");
    console.log("  stacks judged " + s.fontStacks +
      " (" + s.fontStacksGeneric + " with generic, " +
      s.fontStacksUnresolvedVar + " unresolved var)" +
      "; referenced families " + s.fontReferencedFamilies +
      " (" + s.fontKnownLocalFamiliesUsed +
      " known-local)" +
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
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " +
        f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = {
  auditTree, applyKnownLegacy, formatDetail,
  parseCssSource, parseStack, parseSrcList,
  parseGoogleFontsUrl, shorthandFamilyPart, fontMagicOk,
  RULES, KNOWN_LEGACY, GENERIC_FAMILIES,
  KNOWN_LOCAL_FAMILIES, BASE_PATH, SELF_ORIGIN,
};
