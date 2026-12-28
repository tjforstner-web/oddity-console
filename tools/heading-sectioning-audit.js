"use strict";
/* ApexVoidX A144: heading/sectioning semantics audit
 * over site/ HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the
 * `heading-sectioning` check and runnable standalone,
 * the same integration shape as the A87/A122/A124/
 * A126/A128/A130/A132/A134/A136/A138/A140/A142
 * audits. Fail-closed: every rule below produces a
 * named finding with a count; findings carry page
 * path + rule name + counts only, never heading text,
 * label text, ids, or attribute values.
 *
 * Coverage was checked against the existing gate
 * first. A87 owns exactly one heading rule,
 * heading-skip (level increases by more than one),
 * and its header explicitly leaves first-heading
 * level and multiple h1 out of scope. A100 owns tag
 * balance and interactive nesting. A126 owns aria
 * grammars (including aria-level below 1 and
 * non-integer), unknown/abstract/redundant roles,
 * dangling aria references, and presentation-
 * conflict on focusable or aria-carrying elements.
 * A138 owns the landmark map: banner/main/
 * contentinfo counts and top-level placement,
 * navigation/complementary/region naming,
 * landmark-empty, and scoped header/footer
 * classification. A142 owns the address content
 * model (empty address, forbidden heading/sectioning
 * descendants). None of them judged the heading
 * outline itself — whether a page has exactly one
 * h1, whether it comes first and at page level,
 * whether headings are empty, duplicated, generic,
 * hidden from assistive technology, inside
 * interactive content, holding block content, or
 * stripped of heading semantics — or sectioning
 * coherence: whether a section/article is titled,
 * whether sectioning content is empty, whether
 * header/footer nest inside header/footer, whether
 * an hgroup is well formed, or whether a sectioning
 * element's accessible name points at a heading or
 * merely repeats it. A144 owns exactly that surface,
 * * 26 rules, split so no defect is double-counted
 * against A87/A126/A138/A142 (named per rule).
 *
 * Definitions. Markup is tokenized in the A87/A122/
 * A124/A126/A128/A130/A138/A140/A142 shape (comments
 * and script/style bodies stripped, first attribute
 * wins, entity-decoded values, textarea/title raw
 * text, SVG/MathML foreign content skipped), with an
 * element tree and ordered descendant text. A
 * heading is visible when neither it nor an ancestor
 * carries hidden, inert, or an inline style whose
 * last display declaration is none or whose last
 * visibility declaration is hidden/collapse (the
 * A130/A138 hidden-subtree definition; class-based
 * hiding is not judged), and it is not inside an
 * aria-hidden="true" subtree. The page outline is
 * the visible native h1-h6 headings in document
 * order, excluding headings inside sectioning roots
 * (blockquote, details, dialog, fieldset, figure,
 * td), whose headings belong to the root, not the
 * page. Hidden headings are counted in the inventory,
 * not judged for outline/emptiness/duplication (the
 * closed-drawer pattern toggles them at runtime); a
 * heading hidden only from assistive technology is a
 * defect (heading-aria-hidden). Content-model rules
 * (heading inside interactive content, block content
 * inside a heading, header/footer nesting, hgroup
 * shape, aria-level mismatch, semantics-removing
 * roles) judge every element, hidden or not: invalid
 * markup in a closed drawer is still invalid.
 * A section/article is titled when it has a resolved
 * accessible name (non-empty aria-label, or
 * aria-labelledby references that all resolve to
 * elements whose joined text is non-empty — the A126
 * resolution; a dangling reference itself is A126's)
 * or a visible descendant heading whose nearest
 * sectioning ancestor (section/article/aside/nav) is
 * the element itself, so a nested article's heading
 * does not title its parent section. Text
 * comparisons are entity-decoded, whitespace-
 * collapsed, and case-folded. House rules stricter
 * than the HTML minimum are named as such (exactly
 * one h1, h1 first and at page level, duplicate and
 * generic heading text, explicit aria-level on
 * role="heading", section/article always titled,
 * sectioning name pointing at a heading, name not
 * repeating the heading).
 *
 * Rules (count = defects of that class on the page):
 *   h1-missing         no visible h1 in the page
 *                      outline. House rule: exactly
 *                      one h1 per page; the two
 *                      heading-less shells are pinned
 *                      known-legacy below.
 *   h1-multiple        each visible outline h1
 *                      beyond the first.
 *   h1-not-first-heading
 *                      an outline h1 exists but is
 *                      not the first outline heading:
 *                      subheadings precede the page
 *                      title. One count per page.
 *   h1-nested-in-sectioning
 *                      a visible h1 with an article/
 *                      aside/nav/section/footer/
 *                      address or sectioning-root
 *                      ancestor: the page title is
 *                      scoped inside a subsection.
 *                      House rule. (A top-level
 *                      header/main ancestor is the
 *                      legitimate shape.)
 *   heading-empty      a visible native heading with
 *                      no descendant text, no img
 *                      alt, and no resolved accessible
 *                      name: a heading announcing
 *                      nothing.
 *   heading-aria-hidden
 *                      a native or role="heading"
 *                      heading inside an
 *                      aria-hidden="true" subtree
 *                      that is not otherwise hidden:
 *                      sighted users get the heading,
 *                      assistive technology does not.
 *   heading-duplicate-text
 *                      per normalized heading text
 *                      shared by more than one
 *                      outline heading, the number of
 *                      extra occurrences: heading
 *                      navigation cannot tell them
 *                      apart. House rule; empty
 *                      headings are heading-empty's.
 *   heading-generic-text
 *                      an outline heading whose whole
 *                      text is a generic placeholder
 *                      (heading, title, section,
 *                      untitled, ...). House rule.
 *   heading-inside-interactive
 *                      a heading with an a[href],
 *                      button, or explicit
 *                      role="button"/"link" ancestor:
 *                      heading content is not phrasing
 *                      content. (A link inside a
 *                      heading is legitimate; a
 *                      heading inside summary is
 *                      allowed by its content model
 *                      and never fires.)
 *   heading-block-descendant
 *                      a block-level descendant (div,
 *                      p, section, ul, table, ...)
 *                      of a heading, counted per
 *                      descendant: headings hold
 *                      phrasing content only.
 *   heading-aria-level-mismatch
 *                      a native hN whose integer
 *                      aria-level differs from N
 *                      (including above 6): the
 *                      announced level contradicts
 *                      the markup. A non-integer or
 *                      below-1 aria-level is A126's
 *                      grammar finding, not repeated.
 *   heading-role-removed
 *                      a native heading with explicit
 *                      role="presentation"/"none"/
 *                      "generic": heading semantics
 *                      stripped while the visual
 *                      heading remains. A126's
 *                      presentation-conflict covers
 *                      focusable/aria-carrying cases;
 *                      this is the silent case.
 *   role-heading-empty a visible non-native
 *                      role="heading" element with no
 *                      text, img alt, or resolved
 *                      name.
 *   role-heading-level-missing
 *                      a visible role="heading"
 *                      element with no aria-level: it
 *                      silently defaults to level 2.
 *                      House rule: state the level.
 *   role-heading-level-out-of-range
 *                      a role="heading" element whose
 *                      integer aria-level is above 6:
 *                      outside the heading outline
 *                      assistive technology exposes.
 *                      Below 1 / non-integer is
 *                      A126's.
 *   section-untitled   a visible non-empty section
 *                      with no resolved accessible
 *                      name and no belonging visible
 *                      heading. House rule. An empty
 *                      section is sectioning-empty's;
 *                      a named section is A138's
 *                      region landmark.
 *   article-untitled   likewise for article.
 *   sectioning-empty   a visible section/article with
 *                      no descendant text and no
 *                      descendant image/control/link.
 *                      Empty nav/aside and top-level
 *                      header/footer are A138's
 *                      landmark-empty, not repeated.
 *   header-footer-nested
 *                      a header/footer with a header
 *                      or footer ancestor, counted
 *                      per nested element: the
 *                      content model forbids it.
 *                      (Inside address is A142's.)
 *   header-footer-empty
 *                      a visible scoped header/footer
 *                      (inside article/aside/main/
 *                      nav/section, hence generic, not
 *                      a landmark) with no text and
 *                      no image/control/link
 *                      descendant. Top-level empty
 *                      banner/contentinfo is A138's.
 *   hgroup-without-heading
 *                      an hgroup with no h1-h6 child:
 *                      it groups nothing.
 *   hgroup-multiple-headings
 *                      each h1-h6 child of an hgroup
 *                      beyond the first.
 *   hgroup-invalid-child
 *                      an element child of hgroup that
 *                      is neither h1-h6 nor p,
 *                      counted per child.
 *   sectioning-label-not-heading
 *                      a visible section/article/aside
 *                      whose aria-labelledby resolves
 *                      (all references) but at least
 *                      one referenced element is not
 *                      a native or role heading: the
 *                      region is named by something
 *                      that is not its heading.
 *                      House rule. Dangling
 *                      references are A126's and
 *                      suppress this rule.
 *   sectioning-label-duplicates-heading
 *                      a visible section/article/aside
 *                      whose aria-label merely repeats
 *                      its belonging first heading's
 *                      text: the name and the heading
 *                      announce the same thing twice.
 *                      House rule.
 *   sectioning-role-removed
 *                      a section/article/aside/nav/
 *                      header/footer with explicit
 *                      role="presentation"/"none"/
 *                      "generic": sectioning/landmark
 *                      semantics stripped. The silent
 *                      case A126 does not cover.
 *   heading-in-address a heading with an address
 *                      ancestor is A142's
 *                      address-forbidden-descendant
 *                      and deliberately has no rule
 *                      here; address elements are
 *                      inventory only.
 *
 * Custom elements are counted, not judged, as in
 * A124/A126/A138/A140/A142. SVG/MathML foreign
 * content is skipped; A136 owns the inline SVG
 * surface. <search> and <main> placement/naming stay
 * A138's; aside/nav naming stays A138's
 * (complementary/navigation-unnamed), so A144 adds
 * no aside/nav untitled rule.
 *
 * Known-legacy pins: measured on the a8dd84b tree
 * (21 pages; inventory in
 * docs/heading-sectioning-audit-a144.md). Two pages
 * carry no static heading at all —
 * site/research/index.html (headings are created by
 * its runtime shell) and site/scanner/index.html
 * (the noindex moved stub) — pinned h1-missing: 1
 * each, marker-scoped by exact title. One page,
 * site/updates.html, repeats one h2 text verbatim
 * across two update entries, pinned
 * heading-duplicate-text: 1, marker-scoped. Three
 * pages scope their h1 inside a hero section
 * (site/domains/index.html,
 * site/domains/crypto/index.html,
 * site/intelligence/index.html), pinned
 * h1-nested-in-sectioning: 1 each. Three sections
 * carry an aria-label repeating their heading
 * (site/index.html and both domains pages), pinned
 * sectioning-label-duplicates-heading: 1 each. One
 * gallery placeholder article on site/gallery.html
 * has text but no heading or name, pinned
 * article-untitled: 1. Every other rule is clean on
 * the measured tree, so any other defect is a
 * finding. Pins bind exact counts
 * in both directions, never re-pinned to pass. Zero
 * site/ bytes changed.
 *
 * Limits: static markup only, a hand-rolled tokenizer
 * in the A87/A122/A124/A126/A128/A130/A138/A140/
 * A142 shape, not a spec-complete parser. No DOM is
 * built and no CSS cascade is resolved, so
 * JS-created headings (the research shell reads
 * heading-less here), runtime hidden/aria-hidden
 * toggling, class- or stylesheet-based hiding
 * (including visually-hidden heading classes, which
 * read as visible outline headings), shadow DOM,
 * custom-element internals, whether a heading text
 * truly describes its section beyond the generic/
 * duplicate checks, whether heading levels match
 * the visual hierarchy, screen-reader heading-list
 * announcement, and physical-device behaviour
 * (owner item A8) are invisible and unproven.
 * <template> and <noscript> contents are audited as
 * markup, as in the earlier audits, although
 * template contents are inert until cloned.
 * Same-model tooling is not independent verification;
 * integration is not intelligence; no rating claim
 * follows.
 *
 * Usage:
 *   node tools/heading-sectioning-audit.js
 *     [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/heading-sectioning-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");

const RULES = [
  "h1-missing", "h1-multiple",
  "h1-not-first-heading", "h1-nested-in-sectioning",
  "heading-empty", "heading-aria-hidden",
  "heading-duplicate-text", "heading-generic-text",
  "heading-inside-interactive",
  "heading-block-descendant",
  "heading-aria-level-mismatch",
  "heading-role-removed", "role-heading-empty",
  "role-heading-level-missing",
  "role-heading-level-out-of-range",
  "section-untitled", "article-untitled",
  "sectioning-empty", "header-footer-nested",
  "header-footer-empty", "hgroup-without-heading",
  "hgroup-multiple-headings", "hgroup-invalid-child",
  "sectioning-label-not-heading",
  "sectioning-label-duplicates-heading",
  "sectioning-role-removed",
];

const HEADING_TAGS = new Set([
  "h1", "h2", "h3", "h4", "h5", "h6",
]);
const SECTIONING_TAGS = new Set([
  "article", "aside", "nav", "section",
]);
const SECTIONING_ROOTS = new Set([
  "blockquote", "details", "dialog", "fieldset",
  "figure", "td",
]);
const H1_SCOPE_TAGS = new Set([
  "article", "aside", "nav", "section", "footer",
  "address", "blockquote", "details", "dialog",
  "fieldset", "figure", "td",
]);
const HEADER_FOOTER_SCOPE = new Set([
  "article", "aside", "main", "nav", "section",
]);
const ROLE_REMOVED_TAGS = new Set([
  "section", "article", "aside", "nav", "header",
  "footer",
]);
const BLOCK_TAGS = new Set([
  "address", "article", "aside", "blockquote", "div",
  "dl", "fieldset", "figure", "footer", "form",
  "header", "hgroup", "hr", "main", "menu", "nav",
  "ol", "p", "pre", "search", "section", "table",
  "ul",
]);
const GENERIC_HEADINGS = new Set([
  "heading", "title", "section", "subsection",
  "untitled", "untitled section", "header", "content",
  "text", "info", "information", "details", "more",
  "overview heading", "page title", "main heading",
]);

/* Exact known-legacy counts, keyed by repo-relative
 * page path; see header. Marker-scoped like
 * A124/A126/A128/A130/A138/A140: a pin binds only a
 * page carrying the marker markup, so synthetic shell
 * pages at the same path do not trip a stale-pin
 * finding, and a markerless page is judged unpinned. */
const titleMarker = (title) => new RegExp(
  "<title>" + title.replace(/[.*+?^${}()|[\]\\]/g,
    "\\$&") + "</title>");
const KNOWN_LEGACY = {
  "site/domains/crypto/index.html": {
    "h1-nested-in-sectioning": 1,
    "sectioning-label-duplicates-heading": 1,
  },
  "site/domains/index.html": {
    "h1-nested-in-sectioning": 1,
    "sectioning-label-duplicates-heading": 1,
  },
  "site/gallery.html": { "article-untitled": 1 },
  "site/index.html":
    { "sectioning-label-duplicates-heading": 1 },
  "site/intelligence/index.html":
    { "h1-nested-in-sectioning": 1 },
  "site/research/index.html": { "h1-missing": 1 },
  "site/scanner/index.html": { "h1-missing": 1 },
  "site/updates.html":
    { "heading-duplicate-text": 1 },
};
const KNOWN_LEGACY_MARKERS = {
  "site/domains/crypto/index.html": titleMarker(
    "Crypto domain — ApexVoidX Oddity Intelligence Engine"),
  "site/domains/index.html": titleMarker(
    "Domains — ApexVoidX Oddity Intelligence Engine"),
  "site/gallery.html":
    titleMarker("The Oddity Gallery — Oddity Console"),
  "site/index.html": titleMarker(
    "ApexVoidX — Oddity Intelligence Engine"),
  "site/intelligence/index.html": titleMarker(
    "Oddity Intelligence Engine (Beta) — ApexVoidX"),
  "site/research/index.html": titleMarker(
    "ApexVoidX™ research workspace · milestone 032 onward"),
  "site/scanner/index.html":
    titleMarker("Oddity Scanner moved"),
  "site/updates.html":
    titleMarker("Updates — Oddity Console"),
};

const VOID_TAGS = new Set(["area", "base", "br", "col",
  "embed", "hr", "img", "input", "link", "meta",
  "param", "source", "track", "wbr"]);

const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'",
  nbsp: " ", colon: ":", Tab: "\t", NewLine: "\n",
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
 * contract as A87/A122/A124/A126/A128/A130/A138/
 * A140/A142). Values are entity-decoded, never
 * echoed. */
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
const normText = (value) =>
  String(value ?? "").trim().toLowerCase()
    .replace(/\s+/g, " ");
/* Inline-style hiding, as in A130/A138/A140/A142: the
 * last display / visibility declaration wins. */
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
    elements: 0, headings: 0, headingsVisible: 0,
    headingsHidden: 0, headingsAriaHidden: 0,
    headingsInRoots: 0, h1s: 0, roleHeadings: 0,
    sections: 0, articles: 0, asides: 0, navs: 0,
    headers: 0, footers: 0, addresses: 0, hgroups: 0,
    mains: 0, searches: 0, sectioningNamed: 0,
    foreignElements: 0, customElements: 0,
  };
  const elements = [];

  /* Stack entries mirror elements (plus foreign
   * roots), the A140/A142 contract: an HTML end tag
   * never reaches past a foreign root it does not
   * name. Each element records ordered parts (text
   * chunks and child indexes) for descendant text. */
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
      index: elements.length,
    };
    elements.push(element);
    if (parent) {
      elements[parent.index].children.push(element.index);
      elements[parent.index].parts.push(element.index);
    }
    if (tag === "br" && parent)
      elements[parent.index].parts.push(" ");
    if (!VOID_TAGS.has(tag) && !selfClosing) {
      stack.push({ tag, foreign: false,
        index: element.index });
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
    el.visible = !el.hiddenSubtree &&
      !el.ariaHiddenSubtree;
    el.role = normToken(
      (el.attrs.get("role") ?? "").split(/\s+/)[0]);
  }
  const ancestors = (el) => {
    const out = [];
    let node = el.parent === -1
      ? null : elements[el.parent];
    while (node) {
      out.push(node);
      node = node.parent === -1
        ? null : elements[node.parent];
    }
    return out;
  };
  const hasAncestor = (el, pred) =>
    ancestors(el).some(pred);

  /* Ordered descendant text, img alt included so an
   * image-only heading is not "empty". */
  const subtreeText = (el) => {
    const out = [];
    const visit = (node) => {
      for (const part of node.parts) {
        if (typeof part === "string") out.push(part);
        else {
          const child = elements[part];
          if (child.tag === "img") {
            if (nonEmpty(child.attrs.get("alt")))
              out.push(child.attrs.get("alt"));
          } else visit(child);
        }
      }
    };
    visit(el);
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

  /* id map for aria-labelledby resolution (first id
   * wins; duplicate ids are A87's finding). */
  const byId = new Map();
  for (const el of elements) {
    const id = el.attrs.get("id");
    if (nonEmpty(id) && !byId.has(id)) byId.set(id, el);
  }
  /* Resolved accessible name, the A126/A138 shape:
   * non-empty aria-label, else aria-labelledby
   * references that all resolve to non-empty joined
   * text. Returns "" when unnamed. */
  const accessibleName = (el) => {
    if (nonEmpty(el.attrs.get("aria-label")))
      return normText(el.attrs.get("aria-label"));
    const refs = (el.attrs.get("aria-labelledby") ?? "")
      .trim().split(/\s+/).filter(Boolean);
    if (refs.length === 0) return "";
    const parts = [];
    for (const ref of refs) {
      const target = byId.get(ref);
      if (!target) return "";
      parts.push(subtreeText(target));
    }
    return normText(parts.join(" "));
  };
  const isEmptyShell = (el) =>
    normText(subtreeText(el)) === "" &&
    !descendants(el).some((node) =>
      node.tag === "img" || node.tag === "input" ||
      node.tag === "select" || node.tag === "textarea" ||
      node.tag === "button" ||
      (node.tag === "a" && node.attrs.has("href")));

  const isHeading = (el) => HEADING_TAGS.has(el.tag);
  const isRoleHeading = (el) =>
    !isHeading(el) && el.role === "heading";
  const headingLevel = (el) => Number(el.tag[1]);
  const inSectioningRoot = (el) =>
    hasAncestor(el, (node) =>
      SECTIONING_ROOTS.has(node.tag));

  /* Inventory. */
  for (const el of elements) {
    if (el.custom) continue;
    if (isHeading(el)) {
      counts.headings += 1;
      if (el.tag === "h1") counts.h1s += 1;
      if (el.visible) counts.headingsVisible += 1;
      else if (el.hiddenSubtree)
        counts.headingsHidden += 1;
      else counts.headingsAriaHidden += 1;
      if (inSectioningRoot(el))
        counts.headingsInRoots += 1;
    } else if (isRoleHeading(el))
      counts.roleHeadings += 1;
    else if (el.tag === "section") counts.sections += 1;
    else if (el.tag === "article") counts.articles += 1;
    else if (el.tag === "aside") counts.asides += 1;
    else if (el.tag === "nav") counts.navs += 1;
    else if (el.tag === "header") counts.headers += 1;
    else if (el.tag === "footer") counts.footers += 1;
    else if (el.tag === "address")
      counts.addresses += 1;
    else if (el.tag === "hgroup") counts.hgroups += 1;
    else if (el.tag === "main") counts.mains += 1;
    else if (el.tag === "search") counts.searches += 1;
    if (SECTIONING_TAGS.has(el.tag) &&
        accessibleName(el) !== "")
      counts.sectioningNamed += 1;
  }

  /* The page outline: visible native headings outside
   * sectioning roots, in document order. */
  const outline = elements.filter((el) =>
    !el.custom && isHeading(el) && el.visible &&
    !inSectioningRoot(el));
  const outlineH1s = outline.filter(
    (el) => el.tag === "h1");
  if (outlineH1s.length === 0) bump("h1-missing");
  else {
    if (outlineH1s.length > 1)
      bump("h1-multiple", outlineH1s.length - 1);
    if (outline[0].tag !== "h1")
      bump("h1-not-first-heading");
  }
  const headingTexts = new Map();
  for (const el of outline) {
    const text = normText(subtreeText(el));
    if (text) {
      headingTexts.set(text,
        (headingTexts.get(text) ?? 0) + 1);
      if (GENERIC_HEADINGS.has(text))
        bump("heading-generic-text");
    }
  }
  for (const n of headingTexts.values())
    if (n > 1) bump("heading-duplicate-text", n - 1);

  /* Belonging first heading of a sectioning element:
   * first visible descendant heading whose nearest
   * sectioning ancestor is the element itself. */
  const belongingHeading = (el) => {
    for (const node of descendants(el)) {
      if (!isHeading(node) || !node.visible) continue;
      const nearest = ancestors(node).find((anc) =>
        SECTIONING_TAGS.has(anc.tag));
      if (nearest === el) return node;
    }
    return null;
  };

  for (const el of elements) {
    if (el.custom) continue;
    const text = normText(subtreeText(el));

    /* Native headings. */
    if (isHeading(el)) {
      if (el.ariaHiddenSubtree && !el.hiddenSubtree)
        bump("heading-aria-hidden");
      if (el.visible && text === "" &&
          accessibleName(el) === "")
        bump("heading-empty");
      if (el.tag === "h1" && el.visible &&
          hasAncestor(el, (node) =>
            H1_SCOPE_TAGS.has(node.tag)))
        bump("h1-nested-in-sectioning");
      if (hasAncestor(el, (node) =>
            (node.tag === "a" &&
              node.attrs.has("href")) ||
            node.tag === "button" ||
            node.role === "button" ||
            node.role === "link"))
        bump("heading-inside-interactive");
      for (const node of descendants(el))
        if (BLOCK_TAGS.has(node.tag))
          bump("heading-block-descendant");
      if (el.attrs.has("aria-level")) {
        const raw = normToken(el.attrs.get("aria-level"));
        if (/^[+-]?\d+$/.test(raw) &&
            Number(raw) >= 1 &&
            Number(raw) !== headingLevel(el))
          bump("heading-aria-level-mismatch");
      }
      if (el.role === "presentation" ||
          el.role === "none" || el.role === "generic")
        bump("heading-role-removed");
      continue;
    }

    /* Explicit role="heading" on a non-native
     * element. */
    if (isRoleHeading(el)) {
      if (el.ariaHiddenSubtree && !el.hiddenSubtree)
        bump("heading-aria-hidden");
      if (el.visible && text === "" &&
          accessibleName(el) === "")
        bump("role-heading-empty");
      if (!el.attrs.has("aria-level")) {
        if (el.visible)
          bump("role-heading-level-missing");
      } else {
        const raw = normToken(el.attrs.get("aria-level"));
        if (/^[+-]?\d+$/.test(raw) && Number(raw) > 6)
          bump("role-heading-level-out-of-range");
      }
      continue;
    }

    /* Section/article titling and emptiness. */
    if (el.tag === "section" || el.tag === "article") {
      if (el.visible) {
        if (isEmptyShell(el)) bump("sectioning-empty");
        else if (accessibleName(el) === "" &&
            !belongingHeading(el))
          bump(el.tag === "section"
            ? "section-untitled" : "article-untitled");
      }
    }

    /* Sectioning name coherence (section/article/
     * aside; nav naming is A138's). */
    if ((el.tag === "section" || el.tag === "article" ||
          el.tag === "aside") && el.visible) {
      const refs =
        (el.attrs.get("aria-labelledby") ?? "")
          .trim().split(/\s+/).filter(Boolean);
      if (refs.length > 0 &&
          refs.every((ref) => byId.has(ref)) &&
          refs.some((ref) => {
            const target = byId.get(ref);
            return !isHeading(target) &&
              !isRoleHeading(target);
          }))
        bump("sectioning-label-not-heading");
      if (nonEmpty(el.attrs.get("aria-label"))) {
        const heading = belongingHeading(el);
        if (heading &&
            normText(el.attrs.get("aria-label")) ===
              normText(subtreeText(heading)) &&
            normText(subtreeText(heading)) !== "")
          bump("sectioning-label-duplicates-heading");
      }
    }

    /* Header/footer coherence. */
    if (el.tag === "header" || el.tag === "footer") {
      if (hasAncestor(el, (node) =>
            node.tag === "header" ||
            node.tag === "footer"))
        bump("header-footer-nested");
      if (el.visible && isEmptyShell(el) &&
          hasAncestor(el, (node) =>
            HEADER_FOOTER_SCOPE.has(node.tag)))
        bump("header-footer-empty");
    }

    /* hgroup shape. */
    if (el.tag === "hgroup") {
      const children = el.children.map(
        (i) => elements[i]);
      const headingChildren = children.filter(
        (node) => isHeading(node));
      if (headingChildren.length === 0)
        bump("hgroup-without-heading");
      else if (headingChildren.length > 1)
        bump("hgroup-multiple-headings",
          headingChildren.length - 1);
      for (const child of children)
        if (!isHeading(child) && child.tag !== "p")
          bump("hgroup-invalid-child");
    }

    /* Sectioning semantics stripped by role. */
    if (ROLE_REMOVED_TAGS.has(el.tag) &&
        (el.role === "presentation" ||
          el.role === "none" || el.role === "generic"))
      bump("sectioning-role-removed");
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
 * contract as A124/A126/A128/A130/A138/A140/A142. */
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
  return "heading-sectioning/" + finding.rule + ": " +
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
    hsecPages: 0, hsecElements: 0, hsecHeadings: 0,
    hsecHeadingsVisible: 0, hsecHeadingsHidden: 0,
    hsecHeadingsAriaHidden: 0, hsecHeadingsInRoots: 0,
    hsecH1s: 0, hsecRoleHeadings: 0, hsecSections: 0,
    hsecArticles: 0, hsecAsides: 0, hsecNavs: 0,
    hsecHeaders: 0, hsecFooters: 0, hsecAddresses: 0,
    hsecHgroups: 0, hsecMains: 0, hsecSearches: 0,
    hsecSectioningNamed: 0, hsecForeignElements: 0,
    hsecCustomElements: 0, hsecKnownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.hsecPages = files.length;
  if (files.length === 0)
    findings.push({ check: "heading-sectioning",
      path: "site",
      detail: "heading-sectioning/inventory: " +
        "1 occurrence(s)" });
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep)
        .join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "heading-sectioning",
        path: rel,
        detail: "heading-sectioning/inventory: " +
        "1 occurrence(s)" });
      continue;
    }
    const { counts, violations } = auditPage(html);
    summary.hsecElements += counts.elements;
    summary.hsecHeadings += counts.headings;
    summary.hsecHeadingsVisible += counts.headingsVisible;
    summary.hsecHeadingsHidden += counts.headingsHidden;
    summary.hsecHeadingsAriaHidden +=
      counts.headingsAriaHidden;
    summary.hsecHeadingsInRoots += counts.headingsInRoots;
    summary.hsecH1s += counts.h1s;
    summary.hsecRoleHeadings += counts.roleHeadings;
    summary.hsecSections += counts.sections;
    summary.hsecArticles += counts.articles;
    summary.hsecAsides += counts.asides;
    summary.hsecNavs += counts.navs;
    summary.hsecHeaders += counts.headers;
    summary.hsecFooters += counts.footers;
    summary.hsecAddresses += counts.addresses;
    summary.hsecHgroups += counts.hgroups;
    summary.hsecMains += counts.mains;
    summary.hsecSearches += counts.searches;
    summary.hsecSectioningNamed += counts.sectioningNamed;
    summary.hsecForeignElements += counts.foreignElements;
    summary.hsecCustomElements += counts.customElements;
    const applied = applyKnownLegacy(rel, violations,
      html);
    summary.hsecKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "heading-sectioning",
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
        "tools/heading-sectioning-audit.js " +
        "[--root DIR] [--json]");
      return 0;
    } else {
      console.error("heading-sectioning-audit: " +
        "unknown argument: " + argv[i]);
      console.error("Usage: node " +
        "tools/heading-sectioning-audit.js " +
        "[--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("heading-sectioning-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  html pages: " + s.hsecPages +
      "; elements: " + s.hsecElements +
      "; headings: " + s.hsecHeadings +
      " (visible " + s.hsecHeadingsVisible +
      ", hidden " + s.hsecHeadingsHidden +
      ", aria-hidden " + s.hsecHeadingsAriaHidden +
      ", in sectioning roots " + s.hsecHeadingsInRoots +
      "); h1: " + s.hsecH1s +
      "; role=heading: " + s.hsecRoleHeadings);
    console.log("  section: " + s.hsecSections +
      "; article: " + s.hsecArticles +
      "; aside: " + s.hsecAsides +
      "; nav: " + s.hsecNavs +
      "; header: " + s.hsecHeaders +
      "; footer: " + s.hsecFooters +
      "; address: " + s.hsecAddresses +
      "; hgroup: " + s.hsecHgroups +
      "; main: " + s.hsecMains +
      "; search: " + s.hsecSearches +
      "; sectioning named: " + s.hsecSectioningNamed +
      "; foreign elements skipped: " +
      s.hsecForeignElements +
      "; custom elements: " + s.hsecCustomElements);
    console.log("  known-legacy pinned occurrences: " +
      s.hsecKnownLegacy);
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
