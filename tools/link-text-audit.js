"use strict";
/* ApexVoidX A140: link-text / anchor semantics audit
 * over site/ HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the `link-text`
 * check and runnable standalone, the same integration
 * shape as the A87/A122/A124/A126/A128/A130/A132/A134/
 * A136/A138 audits. Fail-closed: every rule below
 * produces a named finding with a count; findings
 * carry page path + rule name + counts only, never
 * link text, accessible names, hrefs, ids, class
 * names, or attribute values (a query string or name
 * could carry anything).
 *
 * Coverage was checked against the existing gate
 * first. A86 owns target=_blank rel tokens and
 * javascript:/data:/vbscript: href schemes, so A140
 * counts dangerous-scheme links in the inventory and
 * deliberately adds no scheme rule of its own (a
 * second, weaker scheme check could only drift from
 * A86's normalization). A87 owns native button and
 * form-control naming, img alt presence, duplicate
 * ids, and heading order, but never judged an anchor's
 * name. A100 owns interactive content nested in
 * <a>/<button>. A126 owns aria grammars, dangling
 * aria references (including a link's
 * aria-labelledby), empty aria-label, and explicit
 * widget-role naming. A130 owns skip-link target
 * resolution/focusability/position and focus
 * coherence; A138 owns whether a skip link lands on
 * main and aria-current coherence in navigation.
 * internal-link owns whether a local href resolves to
 * a file (it strips the fragment, so a same-page
 * fragment naming no element was invisible). A136
 * owns links inside inline SVG. None of them judged
 * what a link is called: whether it has an accessible
 * name at all, whether that name is generic, a raw
 * URL, or symbols only, whether one name points at
 * several destinations on a page, whether an image
 * link's alt says anything, whether an aria-label
 * contains the visible label (label-in-name), whether
 * title is doing the naming or merely repeating it,
 * whether a new-tab link warns in its name, or
 * whether the href itself is an empty, fragment-only,
 * query-only, or whitespace-carrying placeholder.
 * A140 owns exactly that surface.
 *
 * Definitions. A link is an <a> or <area> element
 * with an href attribute (an <a> without href is
 * counted, not judged; explicit role="link" naming
 * and focusability stay A126/A130's). A link is
 * judged when neither it nor an ancestor carries
 * hidden, inert, or an inline style whose last
 * display declaration is none or whose last
 * visibility declaration is hidden/collapse (the
 * A130/A138 hidden-subtree definition; class-based
 * hiding is not judged, resolving it needs the
 * cascade and responsive utility classes are
 * legitimate), and it is not inside an
 * aria-hidden="true" subtree (A126 owns focusables
 * there). Hidden and aria-hidden links are counted,
 * not judged, so a closed-drawer duplicate cannot
 * manufacture a duplicate-name defect. The accessible
 * name resolves in this order: a non-empty aria-label;
 * else aria-labelledby, when present, resolved
 * against page ids (all references must resolve to
 * elements whose joined subtree text, image alt
 * included, is non-empty — a dangling or empty
 * resolution leaves the link unnamed here while the
 * reference itself stays A126's finding, and content
 * does not fall through, matching how the broken
 * reference presents); else the link's content —
 * descendant text in document order excluding
 * hidden/aria-hidden subtrees, plus descendant img
 * alt text (for <area>, its alt attribute); else a
 * non-empty title attribute. The visible text is the
 * descendant text excluding hidden/aria-hidden
 * subtrees, img alt, and visually-hidden-class text
 * (sr-only / visually-hidden / screen-reader-only
 * tokens), which is name text but not a visible
 * label. Names and visible text are compared
 * entity-decoded, whitespace-collapsed, and case-
 * folded; label-in-name and redundancy comparisons
 * additionally strip punctuation to word sequences,
 * so a quoted visible label matches its unquoted
 * aria-label. Hrefs are compared after trimming,
 * stripping a leading ./, and folding a trailing
 * /index.html (or a bare index.html / ./) to the
 * directory form; no other resolution is attempted,
 * so faq.html and faq/ stay distinct destinations
 * (the A6 duplicate routes) and ../ is never
 * resolved against the page path. A skip link is
 * detected as in A130/A138 (class skip token or text
 * beginning with "skip").
 *
 * The same-href rule is deliberately narrow. One
 * destination carrying several names on a page is
 * usually legitimate context (a logo, a nav item,
 * and a footer item naming one home page), so that
 * broad count is inventory only, pinned exactly in
 * the A140 tests so drift still fails the suite. The
 * rule fires only when the same destination and the
 * same visible text carry different accessible
 * names: identical visible labels that voice control
 * and assistive technology hear differently.
 * House rules stricter than the WCAG minimum are
 * named as such (new-tab warning in the name,
 * redundant aria-label/title/target, mailto/tel name
 * coherence).
 *
 * Rules (count = defects of that class on the page):
 *   link-unnamed       a judged link with no resolved
 *                      accessible name (no aria-label,
 *                      aria-labelledby, content text,
 *                      img alt, or title). Image-only
 *                      links are image-link-unnamed's,
 *                      not repeated.
 *   image-link-unnamed a judged link whose content is
 *                      only image(s) (no descendant
 *                      text) with no resolved name:
 *                      every img alt is missing or
 *                      empty and no aria/title name
 *                      rescues it.
 *   link-name-generic  the whole accessible name is a
 *                      generic phrase (click here, tap
 *                      here, here, more, read more,
 *                      learn more, see more, link,
 *                      this link, this, click, go
 *                      here, details, more info, more
 *                      information, info, view, open),
 *                      or begins with click here / tap
 *                      here: the name states no
 *                      purpose out of context.
 *   link-name-symbol-only
 *                      a non-empty accessible name with
 *                      no letter or digit (an arrow,
 *                      a multiplication sign, a
 *                      bullet): nothing to announce
 *                      or speak to voice control.
 *   link-name-is-url   the accessible name is a raw
 *                      URL (scheme or www. form, or
 *                      the href value itself).
 *   duplicate-link-name-different-href
 *                      per accessible name (warning
 *                      parenthetical and trailing
 *                      arrow/punctuation stripped)
 *                      pointing at more than one
 *                      distinct href on the page, the
 *                      number of extra hrefs: one
 *                      entry in a link list, several
 *                      destinations.
 *   same-href-same-text-different-name
 *                      per destination-plus-visible-
 *                      text pair carrying more than
 *                      one accessible name, the number
 *                      of extra names. The broad
 *                      same-href count is inventory
 *                      only (see Definitions).
 *   href-empty         an href that is empty or
 *                      whitespace only: a placeholder
 *                      that reloads the page.
 *   href-fragment-only an href of exactly "#".
 *   href-query-only    an href beginning with "?": a
 *                      same-page reload placeholder.
 *   href-whitespace    a non-empty href carrying
 *                      leading, trailing, or internal
 *                      whitespace/control characters,
 *                      which URL parsers silently
 *                      strip or encode.
 *   fragment-target-missing
 *                      a non-skip href of the form
 *                      #name where no element on the
 *                      page carries that id. Skip-link
 *                      targets are A130's, hash routes
 *                      (#/...) and the special #top
 *                      fragment are exempt, and a
 *                      fragment on another page's URL
 *                      is not judged.
 *   target-blank-without-warning
 *                      a target="_blank" link whose
 *                      accessible name carries no
 *                      new-tab/new-window/external
 *                      warning. House rule (WCAG
 *                      G201); the rel tokens are
 *                      A86's, the warning is A140's.
 *   warning-without-new-tab
 *                      a link whose name warns of a
 *                      new tab/window/external
 *                      opening but whose target is not
 *                      _blank: the warning lies.
 *   target-blank-typo  a target of blank, new, _new,
 *                      _tab, or _window: a named
 *                      browsing context reused by
 *                      every such link, almost always
 *                      a mistyped _blank.
 *   target-self-redundant
 *                      target="_self", the default,
 *                      stated anyway. House rule.
 *   image-link-alt-generic
 *                      an image-only link named by an
 *                      alt that is a generic word
 *                      (image, img, photo, picture,
 *                      graphic, icon, logo, banner,
 *                      thumbnail, placeholder,
 *                      untitled) or filename-like
 *                      (image extension, the src
 *                      basename, or a spaceless
 *                      underscore-joined token). An
 *                      aria name overriding the alt
 *                      exempts it; <area> alt is
 *                      judged the same way.
 *   image-alt-redundant-phrase
 *                      a contributing img/area alt
 *                      beginning "image of", "picture
 *                      of", "photo of", and kin:
 *                      assistive technology already
 *                      announces the image.
 *   image-alt-redundant-with-link-text
 *                      a contributing img alt that
 *                      repeats the link's whole
 *                      visible text, so the name says
 *                      it twice.
 *   label-in-name-mismatch
 *                      an aria-label whose word
 *                      sequence does not contain the
 *                      visible text's word sequence
 *                      (WCAG 2.5.3): voice control
 *                      speaking the visible label
 *                      cannot target the link.
 *   aria-label-redundant
 *                      an aria-label that merely
 *                      repeats the visible text word
 *                      for word, overriding content
 *                      naming for no gain. House rule.
 *   title-only-name    a link named only by its title
 *                      attribute: unavailable to touch
 *                      and most assistive technology.
 *   title-redundant    a title that repeats the
 *                      accessible name or the visible
 *                      text. House rule; a title-only
 *                      name is title-only-name's.
 *   mailto-link-name-mismatch
 *                      a mailto: link whose name
 *                      contains neither an address nor
 *                      a mail/email word. House rule.
 *   tel-link-name-mismatch
 *                      a tel: link whose name contains
 *                      neither a digit nor a call/
 *                      phone word. House rule.
 *
 * Custom elements are counted, not judged, as in
 * A124/A126/A138 (a custom element's link behaviour
 * may come from its internals; light-DOM text inside
 * a real anchor still counts toward that anchor's
 * name). SVG/MathML foreign content is skipped, as
 * in the earlier audits; A136 owns the inline SVG
 * surface, including SVG links, and an SVG-only
 * anchor with no other name is link-unnamed here.
 *
 * Known-legacy pins: measured on the 9237c01 tree
 * (21 pages; inventory in docs/link-text-audit-a140.md),
 * the only defects are pinned exactly below, zero
 * site/ bytes changed. They are real, pre-existing
 * naming debt on hand-written and compiled pages
 * alike, pinned so the counts can only shrink
 * deliberately, never grow silently; fixing them is
 * owner copy work (and, on compiled pages, source/
 * rebuild work), not changed here:
 *   - target-blank-without-warning: 108 links across
 *     eleven pages open a new tab with no warning in
 *     the name. The compiled log page and the home
 *     page already warn on every _blank link, which
 *     is the shape the fix follows.
 *   - duplicate-link-name-different-href: 26 extra
 *     hrefs across five hand-written pages (one name
 *     reused for several status/token destinations,
 *     and two section names that also point at a
 *     merged homepage section).
 *   - label-in-name-mismatch: 3 (the home page's
 *     pinned-post link and the two domains brand
 *     links, whose aria-labels do not contain their
 *     visible labels).
 * Marker-scoped per page below: hand-written pages
 * bind to their exact <title>, compiled legacy pages
 * to the compiled skip anchor's focus:not-sr-only
 * utility class, as in A130/A138. Pin shrinkage,
 * growth, or any new class is a finding, never
 * re-pinned to pass. A markerless page at a pinned
 * path (the release fixtures build such shells) is
 * judged unpinned, so a defect cannot hide there.
 *
 * Limits: static markup only, a hand-rolled tokenizer
 * in the A87/A122/A124/A126/A128/A130/A138 shape, not
 * a spec-complete parser, and a simplified accessible-
 * name computation (no CSS-generated content, no
 * shadow DOM, no embedded-control values, no
 * name-from-content recursion into nested widgets).
 * No DOM is built and no CSS cascade is resolved, so
 * JS-created or JS-renamed links, runtime hidden/
 * aria-hidden toggling, class- or stylesheet-based
 * hiding (including responsive utility classes and
 * visually-hidden classes beyond the three tokens
 * named above), whether a name actually describes its
 * destination beyond the generic/URL/symbol checks,
 * cross-page name consistency, cross-page fragment
 * targets, external destination liveness (never
 * fetched), screen-reader link-list announcement,
 * voice-control targeting, and physical-device
 * behaviour (owner item A8) are invisible and
 * unproven. <template> and <noscript> contents are
 * audited as markup, as in the earlier audits,
 * although template contents are inert until cloned.
 * Same-model tooling is not independent verification;
 * integration is not intelligence; no rating claim
 * follows.
 *
 * Usage:
 *   node tools/link-text-audit.js
 *     [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/link-text-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");

const RULES = [
  "link-unnamed", "image-link-unnamed",
  "link-name-generic", "link-name-symbol-only",
  "link-name-is-url",
  "duplicate-link-name-different-href",
  "same-href-same-text-different-name",
  "href-empty", "href-fragment-only",
  "href-query-only", "href-whitespace",
  "fragment-target-missing",
  "target-blank-without-warning",
  "warning-without-new-tab", "target-blank-typo",
  "target-self-redundant", "image-link-alt-generic",
  "image-alt-redundant-phrase",
  "image-alt-redundant-with-link-text",
  "label-in-name-mismatch", "aria-label-redundant",
  "title-only-name", "title-redundant",
  "mailto-link-name-mismatch",
  "tel-link-name-mismatch",
];

const GENERIC_NAMES = new Set([
  "click here", "tap here", "here", "more",
  "read more", "learn more", "see more", "link",
  "this link", "this", "click", "go here", "details",
  "more info", "more information", "info", "view",
  "open",
]);
const GENERIC_ALT = new Set([
  "image", "img", "photo", "picture", "graphic",
  "icon", "logo", "banner", "thumbnail",
  "placeholder", "untitled",
]);
const TARGET_TYPOS = new Set([
  "blank", "new", "_new", "_tab", "_window",
]);
const VISUALLY_HIDDEN_TOKENS = new Set([
  "sr-only", "visually-hidden", "screen-reader-only",
]);
const WARNING_RE =
  /\bnew\s+(?:tab|window)\b|\bopens?\b[^.]*\bexternal\b|\(\s*external\s*\)|\bexternal\s+(?:link|site)\b/i;

/* Exact known-legacy counts, keyed by repo-relative
 * page path; see header. Marker-scoped like
 * A124/A126/A128/A130/A138: a pin binds only a page
 * carrying the marker markup, so synthetic shell pages
 * at the same path do not trip a stale-pin finding,
 * and a markerless page is judged unpinned. */
const COMPILED_SKIP_MARKER = /focus:not-sr-only/;
const titleMarker = (title) => new RegExp(
  "<title>" + title.replace(/[.*+?^${}()|[\]\\]/g,
    "\\$&") + "</title>");
const KNOWN_LEGACY = {
  "site/404.html":
    { "target-blank-without-warning": 2 },
  "site/annexation/index.html":
    { "target-blank-without-warning": 3 },
  "site/disclosure.html": {
    "target-blank-without-warning": 25,
    "duplicate-link-name-different-href": 4,
  },
  "site/disclosure/index.html":
    { "target-blank-without-warning": 1 },
  "site/domains/crypto/index.html":
    { "label-in-name-mismatch": 1 },
  "site/domains/index.html":
    { "label-in-name-mismatch": 1 },
  "site/faq.html": {
    "target-blank-without-warning": 5,
    "duplicate-link-name-different-href": 1,
  },
  "site/gallery.html":
    { "target-blank-without-warning": 2 },
  "site/index.html": {
    "duplicate-link-name-different-href": 1,
    "label-in-name-mismatch": 1,
  },
  "site/log.html": {
    "target-blank-without-warning": 18,
    "duplicate-link-name-different-href": 13,
  },
  "site/projects.html":
    { "target-blank-without-warning": 8 },
  "site/projects/index.html":
    { "target-blank-without-warning": 3 },
  "site/story.html":
    { "target-blank-without-warning": 12 },
  "site/updates.html": {
    "target-blank-without-warning": 29,
    "duplicate-link-name-different-href": 7,
  },
};
const KNOWN_LEGACY_MARKERS = {
  "site/404.html":
    titleMarker("Page not found — Oddity Console"),
  "site/annexation/index.html": COMPILED_SKIP_MARKER,
  "site/disclosure.html":
    titleMarker("Disclosure — ApexVoidX"),
  "site/disclosure/index.html": COMPILED_SKIP_MARKER,
  "site/domains/crypto/index.html": titleMarker(
    "Crypto domain — ApexVoidX Oddity Intelligence Engine"),
  "site/domains/index.html": titleMarker(
    "Domains — ApexVoidX Oddity Intelligence Engine"),
  "site/faq.html": titleMarker("FAQ — ApexVoidX"),
  "site/gallery.html":
    titleMarker("The Oddity Gallery — Oddity Console"),
  "site/index.html": titleMarker(
    "ApexVoidX — Oddity Intelligence Engine"),
  "site/log.html":
    titleMarker("Status Log — Oddity Console"),
  "site/projects.html":
    titleMarker("Projects — Oddity Console"),
  "site/projects/index.html": COMPILED_SKIP_MARKER,
  "site/story.html":
    titleMarker("The Story — Oddity Console"),
  "site/updates.html":
    titleMarker("Updates — Oddity Console"),
};

const VOID_TAGS = new Set(["area", "base", "br", "col",
  "embed", "hr", "img", "input", "link", "meta",
  "param", "source", "track", "wbr"]);

const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'",
  nbsp: " ", colon: ":", Tab: "\t", NewLine: "\n",
};
function decodeEntities(value) {
  return value
    .replace(/&#(?:x([0-9a-fA-F]+)|([0-9]+));?/g,
      (m, hex, dec) => {
        const cp = parseInt(hex ?? dec, hex ? 16 : 10);
        if (!cp || cp > 0x10ffff) return "�";
        try { return String.fromCodePoint(cp); }
        catch { return "�"; }
      })
    .replace(/&([A-Za-z]+);/g, (m, name) =>
      Object.prototype.hasOwnProperty.call(
        NAMED_ENTITIES, name)
        ? NAMED_ENTITIES[name] : m);
}
/* First attribute wins, as in browsers (same parsing
 * contract as A87/A122/A124/A126/A128/A130/A138).
 * Values are entity-decoded but never echoed. */
function parseAttrs(inner) {
  const attrs = new Map();
  const re = /([^\s"'`=<>\\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g;
  for (const m of inner.matchAll(re)) {
    const name = m[1].toLowerCase();
    if (!attrs.has(name))
      attrs.set(name,
        decodeEntities(m[2] ?? m[3] ?? m[4] ?? ""));
  }
  return attrs;
}
/* Strip comments and script/style bodies (keeping
 * opening tags) so JS/CSS strings cannot pose as
 * markup. */
function markup(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi,
      "$1$2")
    .replace(/(<style\b[^>]*>)[\s\S]*?(<\/style>)/gi,
      "$1$2");
}
const normToken = (value) =>
  String(value ?? "").trim().toLowerCase();
const nonEmpty = (value) =>
  typeof value === "string" && value.trim() !== "";
const normName = (value) =>
  String(value ?? "").trim().toLowerCase()
    .replace(/\s+/g, " ");
/* Word sequence for label-in-name / redundancy:
 * punctuation stripped, @ and $ kept (handles and
 * tickers are part of the label). */
const normWords = (value) =>
  normName(value)
    .replace(/[^\p{L}\p{N}@$]+/gu, " ")
    .trim().replace(/\s+/g, " ");
/* Grouping name: warning parenthetical and trailing
 * arrow/punctuation are presentation, not identity. */
const groupName = (value) => normName(value)
  .replace(/\s*\(\s*opens?\s+in\s+a\s+new\s+(?:tab|window)\s*\)\s*$/, "")
  .replace(/[\s→↗›»·.…:;!?,]+$/u, "")
  .replace(/^[\s→↗›»·.…:;!?,]+/u, "");
/* Syntactic href identity; see Definitions. */
function normHref(raw) {
  let href = String(raw ?? "").trim();
  if (href.startsWith("./")) href = href.slice(2);
  if (href === "index.html" || href === "./")
    href = "";
  else if (href.endsWith("/index.html"))
    href = href.slice(0, -"index.html".length);
  return href;
}
/* Inline-style hiding, as in A130/A138: the last
 * display / visibility declaration wins. */
function styleHides(attrs) {
  const style = attrs.get("style");
  if (!style) return false;
  let display = null, visibility = null;
  for (const decl of style.split(";")) {
    const colon = decl.indexOf(":");
    if (colon === -1) continue;
    const name = decl.slice(0, colon).trim().toLowerCase();
    const value = decl.slice(colon + 1).trim()
      .toLowerCase().replace(/!important\s*$/, "").trim();
    if (name === "display") display = value;
    else if (name === "visibility") visibility = value;
  }
  return display === "none" ||
    visibility === "hidden" || visibility === "collapse";
}

function auditPage(html) {
  const body = markup(String(html));
  const defects = new Map(RULES.map((rule) => [rule, 0]));
  const bump = (rule, n = 1) =>
    defects.set(rule, defects.get(rule) + n);
  const counts = {
    elements: 0, anchors: 0, areas: 0, links: 0,
    anchorsWithoutHref: 0, judgedLinks: 0,
    hiddenLinks: 0, ariaHiddenLinks: 0, namedLinks: 0,
    ariaLabelLinks: 0, ariaLabelledbyLinks: 0,
    titleLinks: 0, imageOnlyLinks: 0, imagesInLinks: 0,
    svgInLinks: 0, externalLinks: 0, internalLinks: 0,
    fragmentLinks: 0, hashRouteLinks: 0,
    mailtoLinks: 0, telLinks: 0, otherSchemeLinks: 0,
    dangerousSchemeLinks: 0, targetBlankLinks: 0,
    targetBlankWarnedLinks: 0, skipLinks: 0,
    sameHrefMultipleNamesExtra: 0,
    duplicateNameGroups: 0, longNameLinks: 0,
    foreignElements: 0, customElements: 0,
  };
  const elements = [];
  const ids = new Map(); /* id -> first element index */

  /* Stack entries mirror elements (plus foreign
   * roots): {tag, foreign, index}. An HTML end tag
   * never reaches past a foreign root it does not
   * name (A122/A124/A126/A128/A130/A138 contract).
   * Each element records ordered parts (text chunks
   * and child indexes) so descendant text keeps
   * document order around nested elements. */
  const stack = [];
  let rawTextTag = null; /* textarea/title content */
  const inForeign = () =>
    stack.length > 0 && stack[stack.length - 1].foreign;
  const parentEntry = () => {
    for (let i = stack.length - 1; i >= 0; i--)
      if (!stack[i].foreign) return stack[i];
    return null;
  };
  const closeTag = (tag) => {
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i].tag === tag) {
        stack.length = i;
        return;
      }
      if (stack[i].tag === "svg" || stack[i].tag === "math")
        return;
    }
  };

  const tokenRe =
    /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)|</g;
  for (const m of body.matchAll(tokenRe)) {
    const [, closing, rawTag, inner, selfClosing,
      text] = m;
    if (text !== undefined || rawTag === undefined) {
      const parent = parentEntry();
      if (parent && !inForeign())
        elements[parent.index].parts.push(
          decodeEntities(text ?? "<"));
      continue;
    }
    const tag = rawTag.toLowerCase();
    if (rawTextTag && !(closing && tag === rawTextTag)) {
      const parent = parentEntry();
      if (parent && !inForeign())
        elements[parent.index].parts.push(m[0]);
      continue;
    }
    if (closing) {
      if (tag === rawTextTag) rawTextTag = null;
      closeTag(tag);
      continue;
    }
    const foreign = inForeign() || tag === "svg" ||
      tag === "math";
    if (foreign) {
      counts.foreignElements += 1;
      if ((tag === "svg" || tag === "math") &&
          !inForeign() &&
          stack.some((e) => !e.foreign &&
            (elements[e.index].tag === "a" ||
              elements[e.index].tag === "area") &&
            elements[e.index].attrs.has("href")))
        counts.svgInLinks += 1;
      if (!VOID_TAGS.has(tag) && !selfClosing)
        stack.push({ tag, foreign: true });
      continue;
    }
    counts.elements += 1;
    const attrs = parseAttrs(inner || "");
    const parent = parentEntry();
    const custom = tag.includes("-");
    if (custom) counts.customElements += 1;
    const element = {
      tag, attrs, custom, parts: [], children: [],
      parent: parent ? parent.index : -1,
    };
    const index = elements.length;
    elements.push(element);
    if (parent) {
      elements[parent.index].children.push(index);
      elements[parent.index].parts.push(index);
    }
    const id = attrs.get("id");
    if (id && !ids.has(id)) ids.set(id, index);
    if (tag === "br" && parent)
      elements[parent.index].parts.push(" ");
    if (!VOID_TAGS.has(tag) && !selfClosing) {
      stack.push({ tag, foreign: false, index });
      if (tag === "textarea" || tag === "title")
        rawTextTag = tag;
    }
  }

  /* Ancestor-inclusive state, in document order
   * (parents precede children). */
  for (const el of elements) {
    const parent = el.parent === -1
      ? null : elements[el.parent];
    el.hiddenSubtree =
      el.attrs.has("hidden") || el.attrs.has("inert") ||
      styleHides(el.attrs) ||
      (parent ? parent.hiddenSubtree : false);
    el.ariaHiddenSubtree =
      normToken(el.attrs.get("aria-hidden")) === "true" ||
      (parent ? parent.ariaHiddenSubtree : false);
    el.visuallyHiddenSubtree =
      (el.attrs.get("class") || "").split(/\s+/)
        .some((token) =>
          VISUALLY_HIDDEN_TOKENS.has(token.toLowerCase())) ||
      (parent ? parent.visuallyHiddenSubtree : false);
  }

  /* Ordered subtree text. Options select the name
   * view (hidden/aria-hidden excluded, img alt in),
   * the visible view (visually-hidden and alt out),
   * or the referenced view (everything in, for
   * aria-labelledby targets). */
  const subtreeText = (el, view) => {
    const out = [];
    const visit = (node, isRoot) => {
      if (!isRoot) {
        if (view !== "referenced" &&
            (node.hiddenSubtree ||
              node.ariaHiddenSubtree))
          return;
        if (view === "visible" &&
            node.visuallyHiddenSubtree)
          return;
        if (node.tag === "img") {
          if (view !== "visible" &&
              nonEmpty(node.attrs.get("alt")))
            out.push(node.attrs.get("alt"));
          return;
        }
      }
      for (const part of node.parts) {
        if (typeof part === "string") out.push(part);
        else visit(elements[part], false);
      }
    };
    visit(el, true);
    return out.join(" ");
  };
  const descendants = (el) => {
    const out = [];
    const visit = (node) => {
      for (const childIndex of node.children) {
        out.push(elements[childIndex]);
        visit(elements[childIndex]);
      }
    };
    visit(el);
    return out;
  };

  /* Link inventory and name resolution. */
  const links = [];
  for (const el of elements) {
    if (el.tag === "a") counts.anchors += 1;
    if (el.tag === "area") counts.areas += 1;
    if (el.tag !== "a" && el.tag !== "area") continue;
    if (!el.attrs.has("href")) {
      if (el.tag === "a") counts.anchorsWithoutHref += 1;
      continue;
    }
    counts.links += 1;
    const hrefRaw = el.attrs.get("href") ?? "";
    const href = hrefRaw.trim();
    const judged = !el.hiddenSubtree &&
      !el.ariaHiddenSubtree;
    if (el.hiddenSubtree) counts.hiddenLinks += 1;
    else if (el.ariaHiddenSubtree)
      counts.ariaHiddenLinks += 1;
    if (judged) counts.judgedLinks += 1;

    const ariaLabel = el.attrs.get("aria-label");
    const labelledby = el.attrs.get("aria-labelledby");
    const title = el.attrs.get("title");
    if (nonEmpty(ariaLabel)) counts.ariaLabelLinks += 1;
    if (nonEmpty(labelledby))
      counts.ariaLabelledbyLinks += 1;
    if (nonEmpty(title)) counts.titleLinks += 1;

    const contentText = el.tag === "area"
      ? (el.attrs.get("alt") ?? "")
      : subtreeText(el, "name");
    const visibleText = el.tag === "area"
      ? ""
      : subtreeText(el, "visible");
    let name = "", nameSource = "none";
    if (nonEmpty(ariaLabel)) {
      name = ariaLabel; nameSource = "aria-label";
    } else if (nonEmpty(labelledby)) {
      const refs = labelledby.trim().split(/\s+/)
        .filter(Boolean);
      if (refs.length > 0 &&
          refs.every((ref) => ids.has(ref))) {
        const resolved = refs.map((ref) =>
          subtreeText(elements[ids.get(ref)],
            "referenced")).join(" ");
        if (nonEmpty(resolved)) {
          name = resolved; nameSource = "aria-labelledby";
        }
      }
    } else if (nonEmpty(contentText)) {
      name = contentText; nameSource = "content";
    } else if (nonEmpty(title)) {
      name = title; nameSource = "title";
    }
    if (nonEmpty(name)) counts.namedLinks += 1;

    const images = el.tag === "a"
      ? descendants(el).filter((node) =>
          node.tag === "img" && !node.hiddenSubtree &&
          !node.ariaHiddenSubtree)
      : [];
    counts.imagesInLinks += images.length;
    const imageOnly = el.tag === "a" &&
      images.length > 0 && !nonEmpty(visibleText) &&
      !nonEmpty(subtreeText(el, "name")
        .replace(images.map((img) =>
          img.attrs.get("alt") ?? "").join(" "), ""));
    if (imageOnly) counts.imageOnlyLinks += 1;

    const skipLink = el.tag === "a" &&
      ((el.attrs.get("class") || "").split(/\s+/)
        .some((token) => /skip/i.test(token)) ||
        /^\s*skip\b/i.test(visibleText));
    if (skipLink) counts.skipLinks += 1;

    /* Href classification (inventory; A86 owns the
     * dangerous-scheme finding itself). */
    const schemeProbe = href.toLowerCase()
      .replace(/^[\u0000-\u0020]+/, "")
      .replace(/[\t\r\n]/g, "");
    if (/^(?:javascript|data|vbscript):/
        .test(schemeProbe))
      counts.dangerousSchemeLinks += 1;
    if (/^(?:https?:)?\/\//i.test(href) ||
        /^\\\\/.test(href))
      counts.externalLinks += 1;
    else if (href.startsWith("#/"))
      counts.hashRouteLinks += 1;
    else if (href.startsWith("#"))
      counts.fragmentLinks += 1;
    else if (/^mailto:/i.test(href))
      counts.mailtoLinks += 1;
    else if (/^tel:/i.test(href))
      counts.telLinks += 1;
    else if (/^[a-z][a-z0-9+.-]*:/i.test(href))
      counts.otherSchemeLinks += 1;
    else counts.internalLinks += 1;

    const target = normToken(el.attrs.get("target"));
    const warned = WARNING_RE.test(name);
    if (target === "_blank") {
      counts.targetBlankLinks += 1;
      if (warned) counts.targetBlankWarnedLinks += 1;
    }
    if (judged && normName(name).length > 100)
      counts.longNameLinks += 1;

    links.push({
      el, hrefRaw, href, judged, name, nameSource,
      visibleText, images, imageOnly, skipLink,
      target, warned, title,
    });
  }

  /* Per-link rules, judged links only. */
  for (const link of links) {
    if (!link.judged) continue;
    const { el, href, name, visibleText } = link;
    const nameNorm = normName(name);
    const group = groupName(name);

    if (!nameNorm) {
      bump(link.imageOnly
        ? "image-link-unnamed" : "link-unnamed");
    } else {
      if (GENERIC_NAMES.has(group) ||
          /^(?:click|tap) here\b/.test(group))
        bump("link-name-generic");
      if (!/[\p{L}\p{N}]/u.test(nameNorm))
        bump("link-name-symbol-only");
      if (/^(?:https?:\/\/|www\.)/.test(nameNorm) ||
          nameNorm.includes("://") ||
          (href && nameNorm === href.toLowerCase()))
        bump("link-name-is-url");
    }

    if (href === "") bump("href-empty");
    else {
      if (/[\s\u0000-\u001f\u007f]/.test(link.hrefRaw))
        bump("href-whitespace");
      if (href === "#") bump("href-fragment-only");
      else if (href.startsWith("?"))
        bump("href-query-only");
      else if (href.startsWith("#") &&
          !href.startsWith("#/") && !link.skipLink) {
        let fragment = href.slice(1);
        try { fragment = decodeURIComponent(fragment); }
        catch { /* keep the raw fragment */ }
        if (fragment.toLowerCase() !== "top" &&
            !ids.has(fragment))
          bump("fragment-target-missing");
      }
    }

    if (link.target === "_blank" && !link.warned)
      bump("target-blank-without-warning");
    if (link.target !== "_blank" && link.warned)
      bump("warning-without-new-tab");
    if (TARGET_TYPOS.has(link.target))
      bump("target-blank-typo");
    if (link.target === "_self")
      bump("target-self-redundant");

    /* Image alt quality, only where the alt actually
     * contributes to the name (no aria override). */
    const altContributes =
      link.nameSource !== "aria-label" &&
      link.nameSource !== "aria-labelledby";
    const alts = el.tag === "area"
      ? [{ alt: el.attrs.get("alt") ?? "",
           src: el.attrs.get("href") ?? "" }]
      : link.images.map((img) => ({
          alt: img.attrs.get("alt") ?? "",
          src: img.attrs.get("src") ?? "",
        }));
    if (altContributes) {
      for (const { alt, src } of alts) {
        const altNorm = normName(alt);
        if (!altNorm) continue;
        if (/^(?:image|picture|photo|photograph|graphic|icon|logo)\s+of\b/
            .test(altNorm))
          bump("image-alt-redundant-phrase");
        if (nonEmpty(visibleText) &&
            altNorm === normName(visibleText))
          bump("image-alt-redundant-with-link-text");
      }
      if (link.imageOnly || el.tag === "area") {
        for (const { alt, src } of alts) {
          const altNorm = normName(alt);
          if (!altNorm) continue;
          const basename = src.split(/[/?#]/)
            .filter(Boolean).pop() ?? "";
          const stem = basename.replace(/\.[a-z0-9]+$/i,
            "").toLowerCase();
          if (GENERIC_ALT.has(altNorm) ||
              /\.(?:png|jpe?g|gif|svg|webp|avif|ico)$/
                .test(altNorm) ||
              (stem && altNorm === stem) ||
              (!altNorm.includes(" ") &&
                altNorm.includes("_")))
            bump("image-link-alt-generic");
        }
      }
    }

    const ariaLabel = el.attrs.get("aria-label");
    if (nonEmpty(ariaLabel) && nonEmpty(visibleText)) {
      const visibleWords = normWords(visibleText);
      const labelWords = normWords(ariaLabel);
      if (visibleWords && labelWords === visibleWords)
        bump("aria-label-redundant");
      else if (visibleWords &&
          !(" " + labelWords + " ")
            .includes(" " + visibleWords + " "))
        bump("label-in-name-mismatch");
    }

    if (link.nameSource === "title")
      bump("title-only-name");
    else if (nonEmpty(link.title) &&
        (normName(link.title) === nameNorm ||
          (nonEmpty(visibleText) &&
            normName(link.title) ===
              normName(visibleText))))
      bump("title-redundant");

    if (/^mailto:/i.test(href) && nameNorm &&
        !nameNorm.includes("@") &&
        !/\b(?:e-?mail|mail)\b/.test(nameNorm))
      bump("mailto-link-name-mismatch");
    if (/^tel:/i.test(href) && nameNorm &&
        !/\d/.test(nameNorm) &&
        !/\b(?:call|phone|telephone)\b/.test(nameNorm))
      bump("tel-link-name-mismatch");
  }

  /* Page-level name/href coherence, judged links. */
  const judged = links.filter((link) => link.judged);
  const hrefsByName = new Map();
  const namesByHref = new Map();
  const namesByHrefText = new Map();
  for (const link of judged) {
    const group = groupName(link.name);
    if (!group) continue;
    const hrefKey = normHref(link.href);
    if (!hrefsByName.has(group))
      hrefsByName.set(group, new Set());
    hrefsByName.get(group).add(hrefKey);
    if (!namesByHref.has(hrefKey))
      namesByHref.set(hrefKey, new Set());
    namesByHref.get(hrefKey).add(group);
    const visibleNorm = normName(link.visibleText);
    if (visibleNorm) {
      const key = hrefKey + "\n" + visibleNorm;
      if (!namesByHrefText.has(key))
        namesByHrefText.set(key, new Set());
      namesByHrefText.get(key).add(group);
    }
  }
  for (const hrefs of hrefsByName.values())
    if (hrefs.size > 1) {
      counts.duplicateNameGroups += 1;
      bump("duplicate-link-name-different-href",
        hrefs.size - 1);
    }
  for (const names of namesByHref.values())
    if (names.size > 1)
      counts.sameHrefMultipleNamesExtra += names.size - 1;
  for (const names of namesByHrefText.values())
    if (names.size > 1)
      bump("same-href-same-text-different-name",
        names.size - 1);

  const violations = RULES
    .filter((rule) => defects.get(rule) > 0)
    .map((rule) => ({ rule, count: defects.get(rule) }));
  return { counts, violations };
}

/* Split a page's violations into findings vs pinned
 * known-legacy. relPath is repo-relative ("site/...").
 * A pinned rule whose observed count differs from the
 * pin — including zero, i.e. the defect vanished and
 * the pin is stale — is a finding. Marker-scoped pins
 * bind only a page whose markup carries the marker;
 * without it the page is judged unpinned. Same
 * contract as A124/A126/A128/A130/A138. */
function applyKnownLegacy(relPath, violations, html) {
  const marker = KNOWN_LEGACY_MARKERS[relPath];
  const pins = marker && html !== undefined &&
      !marker.test(html)
    ? {}
    : KNOWN_LEGACY[relPath] || {};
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
  return "link-text/" + finding.rule + ": " +
    finding.count + " occurrence(s)" +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, " +
        "never re-pin to pass)"
      : "");
}

function walkHtml(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir,
    { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) =>
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkHtml(p));
    else if (e.isFile() && e.name.endsWith(".html"))
      out.push(p);
  }
  return out;
}

function auditTree(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    ltPages: 0, ltElements: 0, ltAnchors: 0,
    ltAreas: 0, ltLinks: 0, ltAnchorsWithoutHref: 0,
    ltJudgedLinks: 0, ltHiddenLinks: 0,
    ltAriaHiddenLinks: 0, ltNamedLinks: 0,
    ltAriaLabelLinks: 0, ltAriaLabelledbyLinks: 0,
    ltTitleLinks: 0, ltImageOnlyLinks: 0,
    ltImagesInLinks: 0, ltSvgInLinks: 0,
    ltExternalLinks: 0, ltInternalLinks: 0,
    ltFragmentLinks: 0, ltHashRouteLinks: 0,
    ltMailtoLinks: 0, ltTelLinks: 0,
    ltOtherSchemeLinks: 0, ltDangerousSchemeLinks: 0,
    ltTargetBlankLinks: 0, ltTargetBlankWarnedLinks: 0,
    ltSkipLinks: 0, ltSameHrefMultipleNamesExtra: 0,
    ltDuplicateNameGroups: 0, ltLongNameLinks: 0,
    ltForeignElements: 0, ltCustomElements: 0,
    ltKnownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.ltPages = files.length;
  if (files.length === 0)
    findings.push({ check: "link-text",
      path: "site",
      detail: "link-text/inventory: " +
        "1 occurrence(s)" });
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep)
        .join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "link-text",
        path: rel,
        detail: "link-text/inventory: " +
        "1 occurrence(s)" });
      continue;
    }
    const { counts, violations } = auditPage(html);
    summary.ltElements += counts.elements;
    summary.ltAnchors += counts.anchors;
    summary.ltAreas += counts.areas;
    summary.ltLinks += counts.links;
    summary.ltAnchorsWithoutHref +=
      counts.anchorsWithoutHref;
    summary.ltJudgedLinks += counts.judgedLinks;
    summary.ltHiddenLinks += counts.hiddenLinks;
    summary.ltAriaHiddenLinks += counts.ariaHiddenLinks;
    summary.ltNamedLinks += counts.namedLinks;
    summary.ltAriaLabelLinks += counts.ariaLabelLinks;
    summary.ltAriaLabelledbyLinks +=
      counts.ariaLabelledbyLinks;
    summary.ltTitleLinks += counts.titleLinks;
    summary.ltImageOnlyLinks += counts.imageOnlyLinks;
    summary.ltImagesInLinks += counts.imagesInLinks;
    summary.ltSvgInLinks += counts.svgInLinks;
    summary.ltExternalLinks += counts.externalLinks;
    summary.ltInternalLinks += counts.internalLinks;
    summary.ltFragmentLinks += counts.fragmentLinks;
    summary.ltHashRouteLinks += counts.hashRouteLinks;
    summary.ltMailtoLinks += counts.mailtoLinks;
    summary.ltTelLinks += counts.telLinks;
    summary.ltOtherSchemeLinks += counts.otherSchemeLinks;
    summary.ltDangerousSchemeLinks +=
      counts.dangerousSchemeLinks;
    summary.ltTargetBlankLinks += counts.targetBlankLinks;
    summary.ltTargetBlankWarnedLinks +=
      counts.targetBlankWarnedLinks;
    summary.ltSkipLinks += counts.skipLinks;
    summary.ltSameHrefMultipleNamesExtra +=
      counts.sameHrefMultipleNamesExtra;
    summary.ltDuplicateNameGroups +=
      counts.duplicateNameGroups;
    summary.ltLongNameLinks += counts.longNameLinks;
    summary.ltForeignElements += counts.foreignElements;
    summary.ltCustomElements += counts.customElements;
    const applied = applyKnownLegacy(rel, violations,
      html);
    summary.ltKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "link-text",
        path: rel, detail: formatDetail(finding) });
  }
  findings.sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1
    : a.detail < b.detail ? -1 : a.detail > b.detail ? 1
    : 0);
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
      console.log("Usage: node " +
        "tools/link-text-audit.js " +
        "[--root DIR] [--json]");
      return 0;
    } else {
      console.error("link-text-audit: " +
        "unknown argument: " + argv[i]);
      console.error("Usage: node " +
        "tools/link-text-audit.js " +
        "[--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("link-text-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  html pages: " + s.ltPages +
      "; elements: " + s.ltElements +
      "; anchors: " + s.ltAnchors +
      " (without href " + s.ltAnchorsWithoutHref + ")" +
      "; areas: " + s.ltAreas +
      "; links: " + s.ltLinks +
      " (judged " + s.ltJudgedLinks +
      ", hidden " + s.ltHiddenLinks +
      ", aria-hidden " + s.ltAriaHiddenLinks + ")" +
      "; named: " + s.ltNamedLinks +
      "; aria-label: " + s.ltAriaLabelLinks +
      "; aria-labelledby: " + s.ltAriaLabelledbyLinks +
      "; title: " + s.ltTitleLinks +
      "; image-only: " + s.ltImageOnlyLinks +
      "; images in links: " + s.ltImagesInLinks +
      "; svg in links: " + s.ltSvgInLinks);
    console.log("  external: " + s.ltExternalLinks +
      "; internal: " + s.ltInternalLinks +
      "; fragment: " + s.ltFragmentLinks +
      "; hash-route: " + s.ltHashRouteLinks +
      "; mailto: " + s.ltMailtoLinks +
      "; tel: " + s.ltTelLinks +
      "; other-scheme: " + s.ltOtherSchemeLinks +
      "; dangerous-scheme (A86-owned): " +
      s.ltDangerousSchemeLinks +
      "; target=_blank: " + s.ltTargetBlankLinks +
      " (warned " + s.ltTargetBlankWarnedLinks + ")" +
      "; skip links: " + s.ltSkipLinks +
      "; same-href multiple-names extra " +
      "(inventory): " + s.ltSameHrefMultipleNamesExtra +
      "; duplicate-name groups: " +
      s.ltDuplicateNameGroups +
      "; long names (>100 chars): " + s.ltLongNameLinks +
      "; foreign elements skipped: " +
      s.ltForeignElements +
      "; custom elements: " + s.ltCustomElements);
    console.log("  known-legacy pinned occurrences: " +
      s.ltKnownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path +
        ": " + f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module)
  process.exit(main(process.argv.slice(2)));

module.exports = {
  auditPage, applyKnownLegacy, auditTree, formatDetail,
  RULES, KNOWN_LEGACY, KNOWN_LEGACY_MARKERS,
};
