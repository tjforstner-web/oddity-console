"use strict";
/* ApexVoidX A138: landmark/navigation semantics audit
 * over site/ HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the `landmark-nav`
 * check and runnable standalone, the same integration
 * shape as the A87/A122/A124/A126/A128/A130/A132/A134/
 * A136 audits. Fail-closed: every rule below produces
 * a named finding with a count; findings carry page
 * path + rule name + counts only, never attribute
 * values, ids, class names, link text, or accessible
 * names (a value could carry anything).
 *
 * Coverage was checked against the existing gate
 * first. A87 owns accessible naming routes for native
 * buttons/controls, duplicate ids, and heading order.
 * A100 owns tag balance and interactive nesting. A122
 * owns form/input semantics. A124 owns whether
 * attributes apply at all. A126 owns aria semantics:
 * unknown/redundant/abstract roles, aria value
 * grammars, dangling aria references (including a
 * landmark's aria-labelledby), naming-prohibited
 * roles, focusables inside aria-hidden subtrees, and
 * two same-role landmarks sharing one accessible
 * name. A130 owns tabindex/focus coherence and
 * skip-link target resolution, target focusability,
 * tab-order position, and duplication. A132 owns list
 * structure (including any list inside a breadcrumb).
 * None of them judged the landmark map itself: how
 * many banner/main/contentinfo landmarks a page
 * exposes, whether duplicated landmarks are named so
 * they can be told apart, whether top-level landmarks
 * are nested inside other landmarks or sectioning
 * content, whether a navigation landmark contains
 * links, whether breadcrumb/pagination navigation
 * marks exactly one current page in the right place,
 * whether aria-current="page" sits inside navigation
 * at all, or whether a skip link lands on the main
 * landmark. A138 owns exactly that surface, with rule
 * ownership split so no defect is double-counted
 * against A126/A130 (named per rule below).
 *
 * Definitions. A landmark is an element whose
 * effective role (explicit first known role token,
 * else the implicit native role from A126's ARIA-in-
 * HTML table) is banner, complementary, contentinfo,
 * form, main, navigation, region, or search. Native
 * header/footer are banner/contentinfo only when not
 * scoped inside article/aside/main/nav/section (scoped
 * ones are generic section headers/footers, counted in
 * the inventory); section is a region only when named
 * and form is a form landmark only when named, exactly
 * as A126 classifies them. A landmark is visible when
 * neither it nor an ancestor carries hidden, inert, or
 * an inline style whose last display declaration is
 * none or whose last visibility declaration is hidden/
 * collapse (the A130 hidden-subtree definition; class-
 * based hiding is not judged, resolving it needs the
 * cascade and responsive utility classes are
 * legitimate), and it is not inside an
 * aria-hidden="true" subtree. Hidden landmarks are
 * counted, not judged (the closed-drawer / mobile-nav
 * pattern toggles them at runtime); a landmark hidden
 * only from assistive technology is a defect
 * (landmark-aria-hidden). An accessible name resolves
 * from a non-empty aria-label, else from
 * aria-labelledby references that all resolve to
 * elements whose joined text is non-empty (the A126
 * resolution); a dangling reference itself is A126's
 * finding, the resulting unnamed landmark is A138's.
 * A breadcrumb (pagination) navigation is a visible
 * navigation landmark whose class carries a breadcrumb
 * (pagination) token or whose accessible name contains
 * that word. A skip link is detected as in A130 (class
 * skip token or text beginning with "skip").
 *
 * Landmark absence is not a per-page finding by
 * itself: the scanner moved stub legitimately carries
 * no landmarks and the release fixtures build landmark-
 * free shell pages, the same absence scope A130 chose
 * for skip links. Instead main-missing fires when a
 * page exposes other visible landmarks but no visible
 * main, and the real-tree presence inventory (pages
 * with main/banner/contentinfo/navigation, per-role
 * counts) is pinned exactly in the A138 tests, so
 * losing a landmark from a real page fails the suite.
 * House rules stricter than the ARIA minimum are named
 * as such (every navigation/complementary landmark
 * named, breadcrumb/pagination names carrying the
 * pattern word, aria-current="page" inside navigation,
 * skip target is the main landmark).
 *
 * Rules (count = defects of that class on the page):
 *   main-missing       visible landmarks exist but no
 *                      visible main landmark: landmark
 *                      navigation has nowhere to land.
 *   main-duplicate     each visible main beyond the
 *                      first. banner-duplicate /
 *                      contentinfo-duplicate likewise:
 *                      exactly one of each is exposed.
 *                      Hidden duplicates are exempt
 *                      (HTML allows extra mains when
 *                      hidden); aria-hidden ones are
 *                      landmark-aria-hidden instead.
 *   banner-not-top-level
 *                      a visible banner with a landmark
 *                      ancestor (a banner inside a
 *                      banner is banner-duplicate's).
 *                      contentinfo-not-top-level
 *                      likewise. Native scoped header/
 *                      footer are generic and never
 *                      fire this; an explicit
 *                      role="banner" inside sectioning
 *                      content or another landmark
 *                      does.
 *   main-not-top-level a visible main with a landmark
 *                      ancestor other than main, or
 *                      inside article/aside/nav/
 *                      section/header/footer: main is
 *                      the page's primary content, not
 *                      a subsection of something else.
 *   nested-navigation  a visible navigation landmark
 *                      inside another navigation
 *                      landmark.
 *   landmark-inside-navigation
 *                      a visible non-navigation
 *                      landmark inside a navigation
 *                      landmark: navigation contains
 *                      links, not page regions.
 *   navigation-unnamed a visible navigation landmark
 *                      with no resolved accessible
 *                      name. House rule: every nav is
 *                      named (Primary, Breadcrumb,
 *                      Sections, ...), so the landmark
 *                      list is self-describing even
 *                      when a second nav appears.
 *   complementary-unnamed
 *                      a visible complementary landmark
 *                      with no resolved name. House
 *                      rule, same reasoning.
 *   region-unnamed     a visible region landmark with
 *                      no resolved name: an explicit
 *                      role="region" without a name is
 *                      not a landmark at all in
 *                      assistive technology, and a
 *                      named section whose
 *                      aria-labelledby resolves to
 *                      empty text is the same defect.
 *   form-landmark-unnamed
 *                      a visible form landmark with no
 *                      resolved name (explicit
 *                      role="form" unnamed, or a named
 *                      form whose name resolves
 *                      empty).
 *   search-unnamed-duplicate
 *                      each unnamed visible search
 *                      landmark when more than one
 *                      search landmark is visible: a
 *                      lone search landmark needs no
 *                      name, duplicated ones must be
 *                      tellable apart. (Duplicated
 *                      navigation/complementary/
 *                      region/form landmarks are owned
 *                      by their always-named rules
 *                      above; same-role landmarks
 *                      sharing one name are A126's
 *                      landmark-label-duplicate.)
 *   landmark-name-is-role-word
 *                      a visible landmark whose whole
 *                      accessible name is its role word
 *                      (navigation, banner, main,
 *                      complementary, contentinfo,
 *                      region, search, form, or nav):
 *                      assistive technology already
 *                      announces the role, so the name
 *                      adds nothing and collides with
 *                      every other such landmark.
 *   landmark-name-duplicate-across-roles
 *                      per accessible name shared by
 *                      visible landmarks of more than
 *                      one role, the number of extra
 *                      roles: a navigation and a region
 *                      with one name cannot be told
 *                      apart in the landmark list.
 *                      Same-role sharing is A126's.
 *   landmark-aria-hidden
 *                      a landmark inside an
 *                      aria-hidden="true" subtree that
 *                      is not otherwise hidden:
 *                      sighted users get the region,
 *                      assistive technology does not.
 *                      A126 owns focusables there; the
 *                      landmark itself is A138's.
 *   landmark-empty     a visible landmark with no
 *                      descendant text and no
 *                      descendant image/control/link:
 *                      an empty region in the landmark
 *                      list. Script-populated shells
 *                      are pinned exactly below, never
 *                      assumed filled.
 *   navigation-without-links
 *                      a non-empty visible navigation
 *                      landmark with no descendant
 *                      link (a/area with href):
 *                      navigation that navigates
 *                      nowhere. Empty navigation is
 *                      landmark-empty's, not repeated.
 *   search-without-search-control
 *                      a non-empty visible search
 *                      landmark with no descendant
 *                      search control (input
 *                      type=search or role=searchbox).
 *                      Empty search is landmark-
 *                      empty's, not repeated.
 *   form-landmark-without-controls
 *                      a non-empty visible form
 *                      landmark with no descendant
 *                      form control (input, select,
 *                      textarea, button).
 *   breadcrumb-misnamed
 *                      a breadcrumb navigation (by
 *                      class) that is named but whose
 *                      name does not contain the
 *                      breadcrumb word. House rule
 *                      (APG pattern name). An unnamed
 *                      breadcrumb is navigation-
 *                      unnamed's, not repeated.
 *   breadcrumb-current-missing
 *                      a breadcrumb navigation with no
 *                      descendant aria-current="page".
 *   breadcrumb-current-multiple
 *                      each aria-current="page" beyond
 *                      the first inside one breadcrumb
 *                      navigation.
 *   breadcrumb-current-not-last
 *                      the single aria-current="page"
 *                      in a breadcrumb navigation is
 *                      followed by another link: the
 *                      current page is the last item.
 *                      Multiple currents are
 *                      breadcrumb-current-multiple's.
 *   pagination-misnamed
 *                      a pagination navigation (by
 *                      class) named without the
 *                      pagination word; unnamed is
 *                      navigation-unnamed's.
 *   pagination-current-missing
 *                      a pagination navigation with no
 *                      descendant aria-current="page".
 *   pagination-current-multiple
 *                      each aria-current="page" beyond
 *                      the first inside one pagination
 *                      navigation.
 *   aria-current-duplicate-in-navigation
 *                      each aria-current="page" beyond
 *                      the first inside one visible
 *                      navigation landmark that is
 *                      neither breadcrumb nor
 *                      pagination (those own theirs):
 *                      one current page per nav.
 *                      Currents in different navs (a
 *                      primary nav and a breadcrumb)
 *                      are legitimate and clean.
 *   aria-current-page-outside-navigation
 *                      an aria-current="page" element
 *                      with no visible navigation
 *                      landmark ancestor (itself
 *                      included): the current-page
 *                      marker belongs to navigation.
 *                      House rule; aria-current value
 *                      grammar is A126's.
 *   skip-target-not-main
 *                      a skip link whose fragment
 *                      target exists but is not the
 *                      main landmark. A130 owns target
 *                      existence/focusability/position;
 *                      landing on main is A138's. A
 *                      missing target is A130's only.
 *   landmark-role-on-interactive
 *                      an explicit landmark role on a
 *                      natively interactive element
 *                      (a/area with href, button,
 *                      input, select, textarea,
 *                      summary): the element cannot be
 *                      both a control and a region.
 *   landmark-order     the first visible banner comes
 *                      after the first visible main, or
 *                      the first visible contentinfo
 *                      comes before it: document order
 *                      is the landmark reading order.
 *
 * Custom elements are counted, not judged, as in
 * A124/A126 (their landmark role may come from element
 * internals). SVG/MathML foreign content is skipped,
 * as in A87/A122/A124/A126/A128/A130; A136 owns the
 * inline SVG surface.
 *
 * Known-legacy pins: measured on the 39251db tree
 * (21 pages; per-role counts and presence inventory in
 * docs/landmark-nav-audit-a138.md), the only defects
 * are pinned exactly below, zero site/ bytes changed:
 *   - the seven compiled legacy directory pages
 *     (site/annexation, disclosure, faq, gallery, log,
 *     projects, story index.html): each skip link
 *     targets a <div id="content">, not a main landmark
 *     (skip-target-not-main 1 each; the same target is
 *     A130's pinned non-focusable case). Compiled React
 *     SSR output with no source in this repo, never
 *     hand-edited; fixing it — a <main id="content">
 *     as the five hand-written skip pages already have
 *     — is an owner cleanup at the source/rebuild, not
 *     changed here. Marker-scoped to the compiled skip
 *     anchor's focus:not-sr-only utility class, as in
 *     A130.
 *   - site/research/index.html: the main landmark and
 *     two visible navigation landmarks (desktop primary
 *     nav, sections tabbar) are empty in static markup
 *     and populated by the research scripts at runtime
 *     (landmark-empty 3). The hidden mobile nav is
 *     exempt as hidden. Marker-scoped to the tabbar
 *     class. Runtime population itself is unproven by
 *     this audit; owner cleanup, no site/ bytes
 *     changed.
 * The scanner moved stub carries no landmarks at all;
 * absence is inventory-pinned in the tests (20 of 21
 * pages expose main/banner/contentinfo/navigation),
 * not a finding. Pin shrinkage, growth, or any new
 * class is a finding, never re-pinned to pass. A
 * markerless page at a pinned path (the release
 * fixtures build such shells) is judged unpinned, so
 * a defect cannot hide there either.
 *
 * Limits: static markup only, a hand-rolled tokenizer
 * in the A87/A122/A124/A126/A128/A130 shape, not a
 * spec-complete parser. No DOM is built and no CSS
 * cascade is resolved, so JS-created or JS-populated
 * landmarks (including the pinned research shells
 * filling at runtime), runtime hidden/aria-hidden
 * toggling, class- or stylesheet-based hiding
 * (including responsive utility classes), shadow DOM,
 * custom-element internals, whether an aria-current
 * link actually points at the page it sits on, name
 * meaning beyond the role-word and pattern-word
 * checks, screen-reader landmark announcement, and
 * physical-device behaviour (owner item A8) are
 * invisible and unproven. <template> and <noscript>
 * contents are audited as markup, as in the earlier
 * audits, although template contents are inert until
 * cloned. Same-model tooling is not independent
 * verification; integration is not intelligence; no
 * rating claim follows.
 *
 * Usage:
 *   node tools/landmark-nav-audit.js
 *     [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/landmark-nav-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");
const { KNOWN_ROLES, implicitRole } =
  require("./aria-semantics-audit.js");

const RULES = [
  "main-missing", "main-duplicate", "banner-duplicate",
  "contentinfo-duplicate", "banner-not-top-level",
  "contentinfo-not-top-level", "main-not-top-level",
  "nested-navigation", "landmark-inside-navigation",
  "navigation-unnamed", "complementary-unnamed",
  "region-unnamed", "form-landmark-unnamed",
  "search-unnamed-duplicate",
  "landmark-name-is-role-word",
  "landmark-name-duplicate-across-roles",
  "landmark-aria-hidden", "landmark-empty",
  "navigation-without-links",
  "search-without-search-control",
  "form-landmark-without-controls",
  "breadcrumb-misnamed", "breadcrumb-current-missing",
  "breadcrumb-current-multiple",
  "breadcrumb-current-not-last", "pagination-misnamed",
  "pagination-current-missing",
  "pagination-current-multiple",
  "aria-current-duplicate-in-navigation",
  "aria-current-page-outside-navigation",
  "skip-target-not-main",
  "landmark-role-on-interactive", "landmark-order",
];

const LANDMARK_ROLES = new Set([
  "banner", "complementary", "contentinfo", "form",
  "main", "navigation", "region", "search",
]);
const ROLE_WORDS = new Set([
  "banner", "complementary", "contentinfo", "form",
  "main", "navigation", "nav", "region", "search",
]);
const SECTIONING_TAGS = new Set([
  "article", "aside", "main", "nav", "section",
]);
const MAIN_FORBIDDEN_ANCESTORS = new Set([
  "article", "aside", "footer", "header", "nav",
  "section",
]);
const INTERACTIVE_TAGS = new Set([
  "button", "input", "select", "summary", "textarea",
]);
const FORM_CONTROL_TAGS = new Set([
  "button", "input", "select", "textarea",
]);

/* Exact known-legacy counts, keyed by repo-relative
 * page path; see header. Marker-scoped like
 * A124/A126/A128/A130: a pin binds only a page
 * carrying the marker markup, so synthetic shell pages
 * at the same path do not trip a stale-pin finding,
 * and a markerless page is judged unpinned. */
const COMPILED_SKIP_MARKER = /focus:not-sr-only/;
const KNOWN_LEGACY = {
  "site/research/index.html": { "landmark-empty": 3 },
};
const KNOWN_LEGACY_MARKERS = {
  "site/research/index.html":
    /class\s*=\s*(?:"[^"]*\bavx-tabbar\b[^"]*"|'[^']*\bavx-tabbar\b[^']*')/,
};
for (const dir of ["annexation", "disclosure", "faq",
  "gallery", "log", "projects", "story"]) {
  const rel = "site/" + dir + "/index.html";
  KNOWN_LEGACY[rel] = { "skip-target-not-main": 1 };
  KNOWN_LEGACY_MARKERS[rel] = COMPILED_SKIP_MARKER;
}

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
 * contract as A87/A122/A124/A126/A128/A130). Values
 * are entity-decoded but never echoed. */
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
/* Inline-style hiding, as in A130: the last display /
 * visibility declaration wins, !important tolerated. */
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
    elements: 0, landmarks: 0, banner: 0,
    contentinfo: 0, main: 0, navigation: 0,
    complementary: 0, region: 0, search: 0, form: 0,
    namedLandmarks: 0, unnamedLandmarks: 0,
    hiddenLandmarks: 0, ariaHiddenLandmarks: 0,
    explicitLandmarkRoles: 0, headers: 0, footers: 0,
    scopedHeaders: 0, scopedFooters: 0, navElements: 0,
    asideElements: 0, mainElements: 0, sections: 0,
    namedSections: 0, forms: 0, namedForms: 0,
    breadcrumbNavs: 0, paginationNavs: 0,
    ariaCurrentPage: 0, skipLinks: 0,
    foreignElements: 0, customElements: 0,
  };
  const elements = [];
  const ids = new Map(); /* id -> first element index */

  /* Stack entries mirror elements (plus foreign
   * roots): {tag, foreign, index}. An HTML end tag
   * never reaches past a foreign root it does not
   * name (A122/A124/A126/A128/A130 contract). */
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
      const chunk = text ?? "<";
      for (const entry of stack)
        if (!entry.foreign)
          elements[entry.index].text += chunk;
      continue;
    }
    const tag = rawTag.toLowerCase();
    if (rawTextTag && !(closing && tag === rawTextTag)) {
      for (const entry of stack)
        if (!entry.foreign)
          elements[entry.index].text += m[0];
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
      if (!VOID_TAGS.has(tag) && !selfClosing)
        stack.push({ tag, foreign: true });
      continue;
    }
    counts.elements += 1;
    const attrs = parseAttrs(inner || "");
    const parent = parentEntry();
    const custom = tag.includes("-");
    if (custom) counts.customElements += 1;
    const named = nonEmpty(attrs.get("aria-label")) ||
      nonEmpty(attrs.get("aria-labelledby"));
    const scoped = stack.some((e) => !e.foreign &&
      SECTIONING_TAGS.has(e.tag));
    const implicit = implicitRole(tag, attrs, named,
      scoped);
    const roleTokens = attrs.has("role")
      ? normToken(attrs.get("role")).split(/\s+/)
          .filter(Boolean)
      : null;
    const explicit = roleTokens
      ? roleTokens.find((t) => KNOWN_ROLES.has(t)) || null
      : null;
    const element = {
      tag, attrs, custom, scoped, named, implicit,
      explicit, role: explicit || implicit,
      text: "", parent: parent ? parent.index : -1,
      children: [],
    };
    const index = elements.length;
    elements.push(element);
    if (parent) elements[parent.index].children.push(index);
    const id = attrs.get("id");
    if (id && !ids.has(id)) ids.set(id, index);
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
    el.landmark = !el.custom &&
      LANDMARK_ROLES.has(el.role);
    el.visibleLandmark = el.landmark &&
      !el.hiddenSubtree && !el.ariaHiddenSubtree;
    el.ancestorLandmarkRoles = parent
      ? [...parent.ancestorLandmarkRoles,
          ...(parent.visibleLandmark ? [parent.role] : [])]
      : [];
    el.ancestorTags = parent
      ? [...parent.ancestorTags, parent.tag] : [];
    el.skipLink = el.tag === "a" &&
      ((el.attrs.get("class") || "").split(/\s+/)
        .some((token) => /skip/i.test(token)) ||
        /^\s*skip\b/i.test(el.text));
    el.currentPage =
      normToken(el.attrs.get("aria-current")) === "page";
  }

  /* Accessible-name resolution, as in A126. */
  const accessibleName = (el) => {
    if (nonEmpty(el.attrs.get("aria-label")))
      return normName(el.attrs.get("aria-label"));
    const refs = (el.attrs.get("aria-labelledby") || "")
      .trim().split(/\s+/).filter(Boolean);
    if (refs.length > 0 &&
        refs.every((ref) => ids.has(ref))) {
      const name = refs
        .map((ref) => elements[ids.get(ref)].text)
        .join(" ");
      if (nonEmpty(name)) return normName(name);
    }
    return "";
  };
  for (const el of elements)
    el.name = el.landmark ? accessibleName(el) : "";

  /* Subtree facts, children before parents. */
  const isLink = (el) =>
    (el.tag === "a" || el.tag === "area") &&
    el.attrs.has("href");
  const isSearchControl = (el) =>
    (el.tag === "input" &&
      normToken(el.attrs.get("type")) === "search") ||
    el.role === "searchbox";
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    el.subtreeText = nonEmpty(el.text);
    el.subtreeContent = el.subtreeText ||
      el.tag === "img" || isLink(el) ||
      FORM_CONTROL_TAGS.has(el.tag);
    el.subtreeLinks = isLink(el) ? 1 : 0;
    el.subtreeSearchControls =
      isSearchControl(el) ? 1 : 0;
    el.subtreeFormControls =
      FORM_CONTROL_TAGS.has(el.tag) ? 1 : 0;
    el.subtreeCurrentPage = el.currentPage ? 1 : 0;
    for (const childIndex of el.children) {
      const child = elements[childIndex];
      el.subtreeContent =
        el.subtreeContent || child.subtreeContent;
      el.subtreeLinks += child.subtreeLinks;
      el.subtreeSearchControls +=
        child.subtreeSearchControls;
      el.subtreeFormControls +=
        child.subtreeFormControls;
      el.subtreeCurrentPage += child.subtreeCurrentPage;
    }
    /* A landmark's own tag never makes it non-empty:
     * content must come from text or descendants. */
    el.emptyLandmark = !el.subtreeText &&
      !el.children.some((childIndex) =>
        elements[childIndex].subtreeContent);
  }

  const landmarks = elements.filter((el) => el.landmark);
  const visible = landmarks.filter(
    (el) => el.visibleLandmark);
  const byRole = (role) =>
    visible.filter((el) => el.role === role);

  /* Inventory. */
  for (const el of elements) {
    if (el.tag === "header") {
      counts.headers += 1;
      if (el.scoped) counts.scopedHeaders += 1;
    }
    if (el.tag === "footer") {
      counts.footers += 1;
      if (el.scoped) counts.scopedFooters += 1;
    }
    if (el.tag === "nav") counts.navElements += 1;
    if (el.tag === "aside") counts.asideElements += 1;
    if (el.tag === "main") counts.mainElements += 1;
    if (el.tag === "section") {
      counts.sections += 1;
      if (el.named) counts.namedSections += 1;
    }
    if (el.tag === "form") {
      counts.forms += 1;
      if (el.named) counts.namedForms += 1;
    }
    if (el.currentPage) counts.ariaCurrentPage += 1;
    if (el.skipLink) counts.skipLinks += 1;
    if (!el.custom && el.explicit &&
        LANDMARK_ROLES.has(el.explicit))
      counts.explicitLandmarkRoles += 1;
  }
  counts.landmarks = visible.length;
  for (const role of LANDMARK_ROLES)
    counts[role] = byRole(role).length;
  counts.namedLandmarks =
    visible.filter((el) => el.name).length;
  counts.unnamedLandmarks =
    visible.length - counts.namedLandmarks;
  counts.hiddenLandmarks =
    landmarks.filter((el) => el.hiddenSubtree).length;
  counts.ariaHiddenLandmarks = landmarks.filter(
    (el) => el.ariaHiddenSubtree &&
      !el.hiddenSubtree).length;

  /* Presence and uniqueness. */
  if (visible.length > 0 && counts.main === 0)
    bump("main-missing");
  if (counts.main > 1)
    bump("main-duplicate", counts.main - 1);
  if (counts.banner > 1)
    bump("banner-duplicate", counts.banner - 1);
  if (counts.contentinfo > 1)
    bump("contentinfo-duplicate",
      counts.contentinfo - 1);

  /* Nesting and scoping. */
  for (const el of visible) {
    const ancestors = el.ancestorLandmarkRoles;
    if (el.role === "banner" && ancestors.length > 0 &&
        !ancestors.every((r) => r === "banner"))
      bump("banner-not-top-level");
    if (el.role === "contentinfo" &&
        ancestors.length > 0 &&
        !ancestors.every((r) => r === "contentinfo"))
      bump("contentinfo-not-top-level");
    if (el.role === "main" &&
        (ancestors.some((r) => r !== "main") ||
          el.ancestorTags.some((t) =>
            MAIN_FORBIDDEN_ANCESTORS.has(t))))
      bump("main-not-top-level");
    if (el.role === "navigation" &&
        ancestors.includes("navigation"))
      bump("nested-navigation");
    if (el.role !== "navigation" &&
        ancestors.includes("navigation"))
      bump("landmark-inside-navigation");
  }

  /* Naming. */
  for (const el of visible) {
    if (!el.name) {
      if (el.role === "navigation")
        bump("navigation-unnamed");
      else if (el.role === "complementary")
        bump("complementary-unnamed");
      else if (el.role === "region")
        bump("region-unnamed");
      else if (el.role === "form")
        bump("form-landmark-unnamed");
    } else if (ROLE_WORDS.has(el.name)) {
      bump("landmark-name-is-role-word");
    }
  }
  if (counts.search > 1)
    bump("search-unnamed-duplicate",
      byRole("search").filter((el) => !el.name).length);
  const nameRoles = new Map();
  for (const el of visible) {
    if (!el.name) continue;
    if (!nameRoles.has(el.name))
      nameRoles.set(el.name, new Set());
    nameRoles.get(el.name).add(el.role);
  }
  for (const roles of nameRoles.values())
    if (roles.size > 1)
      bump("landmark-name-duplicate-across-roles",
        roles.size - 1);

  /* Aria-hidden and empty landmarks; content shape. */
  bump("landmark-aria-hidden",
    counts.ariaHiddenLandmarks);
  for (const el of visible) {
    if (el.emptyLandmark) {
      bump("landmark-empty");
      continue;
    }
    if (el.role === "navigation" &&
        el.subtreeLinks === 0)
      bump("navigation-without-links");
    if (el.role === "search" &&
        el.subtreeSearchControls === 0)
      bump("search-without-search-control");
    if (el.role === "form" &&
        el.subtreeFormControls === 0)
      bump("form-landmark-without-controls");
  }

  /* Breadcrumb / pagination navigation and
   * aria-current coherence. Descendant currents are
   * counted through the subtree; a current element
   * inside a nested navigation belongs to both, and
   * nested-navigation already names that shape. */
  const classTokens = (el) =>
    (el.attrs.get("class") || "").split(/\s+/)
      .filter(Boolean).map((t) => t.toLowerCase());
  const isBreadcrumb = (el) =>
    el.role === "navigation" &&
    (classTokens(el).some((t) => t.includes("breadcrumb")) ||
      el.name.includes("breadcrumb"));
  const isPagination = (el) =>
    el.role === "navigation" &&
    (classTokens(el).some((t) => t.includes("pagination")) ||
      el.name.includes("pagination"));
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
  for (const el of byRole("navigation")) {
    const breadcrumb = isBreadcrumb(el);
    const pagination = !breadcrumb && isPagination(el);
    if (breadcrumb) counts.breadcrumbNavs += 1;
    if (pagination) counts.paginationNavs += 1;
    const currents = descendants(el).filter(
      (node) => node.currentPage &&
        !node.hiddenSubtree && !node.ariaHiddenSubtree);
    if (breadcrumb) {
      if (el.name && !el.name.includes("breadcrumb"))
        bump("breadcrumb-misnamed");
      if (currents.length === 0)
        bump("breadcrumb-current-missing");
      else if (currents.length > 1)
        bump("breadcrumb-current-multiple",
          currents.length - 1);
      else {
        const at = elements.indexOf(currents[0]);
        const linkAfter = descendants(el).some(
          (node) => isLink(node) &&
            elements.indexOf(node) > at &&
            !node.hiddenSubtree &&
            !node.ariaHiddenSubtree);
        if (linkAfter)
          bump("breadcrumb-current-not-last");
      }
    } else if (pagination) {
      if (el.name && !el.name.includes("pagination"))
        bump("pagination-misnamed");
      if (currents.length === 0)
        bump("pagination-current-missing");
      else if (currents.length > 1)
        bump("pagination-current-multiple",
          currents.length - 1);
    } else if (currents.length > 1) {
      bump("aria-current-duplicate-in-navigation",
        currents.length - 1);
    }
  }
  for (const el of elements) {
    if (!el.currentPage || el.custom ||
        el.hiddenSubtree || el.ariaHiddenSubtree)
      continue;
    if (!el.visibleLandmark ||
        el.role !== "navigation") {
      if (!el.ancestorLandmarkRoles
          .includes("navigation"))
        bump("aria-current-page-outside-navigation");
    }
  }

  /* Skip-link landing landmark (A130 owns the rest). */
  for (const el of elements) {
    if (!el.skipLink) continue;
    const href = (el.attrs.get("href") || "").trim();
    if (!href.startsWith("#") || href.length <= 1)
      continue;
    let fragment = href.slice(1);
    try { fragment = decodeURIComponent(fragment); }
    catch { /* keep the raw fragment */ }
    const index = ids.get(fragment);
    if (index === undefined) continue;
    if (elements[index].role !== "main")
      bump("skip-target-not-main");
  }

  /* Explicit landmark role on a control. */
  for (const el of elements) {
    if (el.custom || !el.explicit ||
        !LANDMARK_ROLES.has(el.explicit))
      continue;
    if (INTERACTIVE_TAGS.has(el.tag) || isLink(el))
      bump("landmark-role-on-interactive");
  }

  /* Document order of the top-level landmarks. */
  const firstIndex = (role) => {
    const found = byRole(role)[0];
    return found ? elements.indexOf(found) : -1;
  };
  const mainAt = firstIndex("main");
  if (mainAt !== -1) {
    const bannerAt = firstIndex("banner");
    const contentinfoAt = firstIndex("contentinfo");
    if (bannerAt !== -1 && bannerAt > mainAt)
      bump("landmark-order");
    if (contentinfoAt !== -1 && contentinfoAt < mainAt)
      bump("landmark-order");
  }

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
 * contract as A124/A126/A128/A130. */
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
  return "landmark-nav/" + finding.rule + ": " +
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
    lmPages: 0, lmElements: 0, lmLandmarks: 0,
    lmBanner: 0, lmContentinfo: 0, lmMain: 0,
    lmNavigation: 0, lmComplementary: 0, lmRegion: 0,
    lmSearch: 0, lmForm: 0, lmNamedLandmarks: 0,
    lmUnnamedLandmarks: 0, lmHiddenLandmarks: 0,
    lmAriaHiddenLandmarks: 0,
    lmExplicitLandmarkRoles: 0, lmHeaders: 0,
    lmFooters: 0, lmScopedHeaders: 0,
    lmScopedFooters: 0, lmNavElements: 0,
    lmAsideElements: 0, lmMainElements: 0,
    lmSections: 0, lmNamedSections: 0, lmForms: 0,
    lmNamedForms: 0, lmBreadcrumbNavs: 0,
    lmPaginationNavs: 0, lmAriaCurrentPage: 0,
    lmSkipLinks: 0, lmPagesWithMain: 0,
    lmPagesWithBanner: 0, lmPagesWithContentinfo: 0,
    lmPagesWithNavigation: 0, lmForeignElements: 0,
    lmCustomElements: 0, lmKnownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.lmPages = files.length;
  if (files.length === 0)
    findings.push({ check: "landmark-nav",
      path: "site",
      detail: "landmark-nav/inventory: " +
        "1 occurrence(s)" });
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep)
        .join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "landmark-nav",
        path: rel,
        detail: "landmark-nav/inventory: " +
        "1 occurrence(s)" });
      continue;
    }
    const { counts, violations } = auditPage(html);
    summary.lmElements += counts.elements;
    summary.lmLandmarks += counts.landmarks;
    summary.lmBanner += counts.banner;
    summary.lmContentinfo += counts.contentinfo;
    summary.lmMain += counts.main;
    summary.lmNavigation += counts.navigation;
    summary.lmComplementary += counts.complementary;
    summary.lmRegion += counts.region;
    summary.lmSearch += counts.search;
    summary.lmForm += counts.form;
    summary.lmNamedLandmarks += counts.namedLandmarks;
    summary.lmUnnamedLandmarks +=
      counts.unnamedLandmarks;
    summary.lmHiddenLandmarks += counts.hiddenLandmarks;
    summary.lmAriaHiddenLandmarks +=
      counts.ariaHiddenLandmarks;
    summary.lmExplicitLandmarkRoles +=
      counts.explicitLandmarkRoles;
    summary.lmHeaders += counts.headers;
    summary.lmFooters += counts.footers;
    summary.lmScopedHeaders += counts.scopedHeaders;
    summary.lmScopedFooters += counts.scopedFooters;
    summary.lmNavElements += counts.navElements;
    summary.lmAsideElements += counts.asideElements;
    summary.lmMainElements += counts.mainElements;
    summary.lmSections += counts.sections;
    summary.lmNamedSections += counts.namedSections;
    summary.lmForms += counts.forms;
    summary.lmNamedForms += counts.namedForms;
    summary.lmBreadcrumbNavs += counts.breadcrumbNavs;
    summary.lmPaginationNavs += counts.paginationNavs;
    summary.lmAriaCurrentPage += counts.ariaCurrentPage;
    summary.lmSkipLinks += counts.skipLinks;
    if (counts.main > 0) summary.lmPagesWithMain += 1;
    if (counts.banner > 0)
      summary.lmPagesWithBanner += 1;
    if (counts.contentinfo > 0)
      summary.lmPagesWithContentinfo += 1;
    if (counts.navigation > 0)
      summary.lmPagesWithNavigation += 1;
    summary.lmForeignElements += counts.foreignElements;
    summary.lmCustomElements += counts.customElements;
    const applied = applyKnownLegacy(rel, violations,
      html);
    summary.lmKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "landmark-nav",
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
        "tools/landmark-nav-audit.js " +
        "[--root DIR] [--json]");
      return 0;
    } else {
      console.error("landmark-nav-audit: " +
        "unknown argument: " + argv[i]);
      console.error("Usage: node " +
        "tools/landmark-nav-audit.js " +
        "[--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("landmark-nav-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  html pages: " + s.lmPages +
      "; elements: " + s.lmElements +
      "; visible landmarks: " + s.lmLandmarks +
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
      "; hidden landmarks: " + s.lmHiddenLandmarks +
      "; aria-hidden landmarks: " +
      s.lmAriaHiddenLandmarks +
      "; explicit landmark roles: " +
      s.lmExplicitLandmarkRoles);
    console.log("  headers: " + s.lmHeaders +
      " (scoped " + s.lmScopedHeaders + ")" +
      "; footers: " + s.lmFooters +
      " (scoped " + s.lmScopedFooters + ")" +
      "; nav elements: " + s.lmNavElements +
      "; aside elements: " + s.lmAsideElements +
      "; main elements: " + s.lmMainElements +
      "; sections: " + s.lmSections +
      " (named " + s.lmNamedSections + ")" +
      "; forms: " + s.lmForms +
      " (named " + s.lmNamedForms + ")" +
      "; breadcrumb navs: " + s.lmBreadcrumbNavs +
      "; pagination navs: " + s.lmPaginationNavs +
      "; aria-current=page: " + s.lmAriaCurrentPage +
      "; skip links: " + s.lmSkipLinks +
      "; pages with main/banner/contentinfo/" +
      "navigation: " + s.lmPagesWithMain + "/" +
      s.lmPagesWithBanner + "/" +
      s.lmPagesWithContentinfo + "/" +
      s.lmPagesWithNavigation +
      "; foreign elements skipped: " +
      s.lmForeignElements +
      "; custom elements: " + s.lmCustomElements);
    console.log("  known-legacy pinned occurrences: " +
      s.lmKnownLegacy);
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
  LANDMARK_ROLES,
};
