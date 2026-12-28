"use strict";
/* ApexVoidX A136: inline SVG semantics audit over
 * site/ HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the `svg-semantics`
 * check and runnable standalone, the same integration
 * shape as the A87/A100/A122/A124/A126/A128/A130/
 * A132/A134 audits. Fail-closed: every rule below
 * produces a named finding with a count; findings
 * carry page path + rule name + counts only, never
 * attribute values, ids, or label/title text (a value
 * could carry anything).
 *
 * Coverage was checked against the existing gate
 * first. Every earlier semantics audit (A122 form,
 * A124 attribute applicability, A126 aria, A128
 * table, A130 focus, A132 list, A134 disclosure)
 * explicitly skips SVG/MathML foreign content, so
 * the inline <svg> surface was counted but never
 * judged: an unnamed role="img" icon, a decorative
 * icon that is still keyboard-focusable, a <use>
 * pointing at a fragment that does not exist, a
 * malformed viewBox, or a <script> inside inline SVG
 * all passed the gate silently. A87 owns page-wide
 * duplicate ids (its tokenizer does not skip foreign
 * content, so ids inside SVG are already counted
 * there) and button/control naming; it never judged
 * svg naming. A100 owns tag balance inside foreign
 * content. A106 owns shipped .svg *files* (inertness,
 * dimensions from viewBox); inline svg in HTML is a
 * different surface it never reads. A136 owns exactly
 * the inline surface: accessible naming and
 * decorative coherence of svg roots, title/desc
 * placement, use/fragment/aria reference resolution,
 * viewBox/dimension/preserveAspectRatio grammar,
 * role/aria/focus coherence inside SVG, and
 * inertness (no script, style, foreignObject, event
 * handlers, javascript: hrefs, or external loads
 * from inline SVG).
 *
 * House rules stricter than the HTML/SVG minimum are
 * named as such below (every non-decorative svg root
 * carries an accessible name, no empty svg shell, no
 * <style> inside inline SVG, image/use references
 * are fragment or raster-data only, width/height
 * must be positive): like A122's explicit button
 * type and A134's named dialog, the implicit form is
 * where drift hides. A JS-populated shell would be
 * pinned known-legacy, never silently exempt.
 *
 * Rules (count = defects of that class on the page).
 * "Svg root" means every <svg> element (nested svg
 * included; the inventory splits outermost roots
 * from nested). Name sources are a non-empty
 * aria-label, a non-empty aria-labelledby (whether
 * its targets exist is svg-aria-reference-unresolved,
 * not double-counted), or a direct-child <title>
 * with non-empty text. Decorative means
 * aria-hidden="true" or role="presentation"/"none"
 * on the element itself.
 *   svg-name-missing   a non-decorative svg root with
 *                      no name source and no
 *                      aria-hidden ancestor, whose
 *                      role is not img/graphics-symbol
 *                      (that case is
 *                      svg-role-img-name-missing, so
 *                      no defect is double-counted).
 *                      House rule: an unnamed graphic
 *                      announces as an unlabelled
 *                      image or as stray text.
 *   svg-role-img-name-missing
 *                      an svg element (root or inner)
 *                      with role="img" or
 *                      role="graphics-symbol" and no
 *                      name source, outside an
 *                      aria-hidden subtree: the role
 *                      promises an image, the markup
 *                      supplies no name for it.
 *   svg-decorative-named
 *                      a decorative svg root carrying
 *                      a name source: aria-hidden /
 *                      presentation removes it from
 *                      the accessibility tree, so the
 *                      name is dead markup that reads
 *                      as labelled.
 *   svg-role-incoherent
 *                      an svg root whose effective
 *                      role (first recognized token)
 *                      is outside the house set img,
 *                      presentation, none, group,
 *                      graphics-document,
 *                      graphics-symbol, graphics-object:
 *                      a widget/landmark role on a
 *                      graphic container announces a
 *                      control that is not there.
 *   svg-role-unknown   an svg element whose role
 *                      attribute carries a token that
 *                      is neither a known ARIA role
 *                      (A126's table) nor a graphics
 *                      role, counted once per element:
 *                      unknown roles fail closed, as
 *                      in A126 for HTML.
 *   svg-aria-hidden-invalid
 *                      an aria-hidden value inside SVG
 *                      (root included) that is neither
 *                      "true" nor "false" (trimmed,
 *                      ASCII case-insensitive):
 *                      aria-hidden="yes" hides nothing.
 *                      A126 owns this grammar for HTML
 *                      and skips foreign content.
 *   svg-aria-hidden-focusable
 *                      a keyboard-focusable element
 *                      inside SVG (a with href,
 *                      focusable="true", tabindex >= 0,
 *                      or a natively interactive
 *                      element; tabindex < 0 and
 *                      focusable="false" exempt) in an
 *                      aria-hidden="true" subtree,
 *                      itself and HTML ancestors
 *                      included: it stays in the tab
 *                      order while hidden from
 *                      assistive technology. A126 owns
 *                      the HTML form of this rule.
 *   svg-presentation-focusable
 *                      a role="presentation"/"none"
 *                      svg element that is itself
 *                      keyboard-focusable: the
 *                      presentation role is ignored on
 *                      focusable elements, so the
 *                      markup does not do what it
 *                      reads as (A126's
 *                      presentation-conflict analogue
 *                      for foreign content; a named
 *                      presentation root is
 *                      svg-decorative-named instead).
 *   svg-focusable-invalid
 *                      a focusable attribute inside SVG
 *                      whose value is outside
 *                      true/false/auto (trimmed, ASCII
 *                      case-insensitive).
 *   svg-tabindex-invalid
 *                      a tabindex inside SVG that is
 *                      not an integer. A130 owns
 *                      tabindex grammar for HTML and
 *                      skips foreign content.
 *   svg-tabindex-positive
 *                      a tabindex > 0 inside SVG: it
 *                      reorders the tab sequence, as
 *                      in A130's house rule for HTML.
 *   svg-title-desc-position
 *                      the first direct-child <title>
 *                      of an svg root is not its first
 *                      element child, or the first
 *                      direct-child <desc> is neither
 *                      first nor immediately after the
 *                      title, counted per misplaced
 *                      element: title/desc name the
 *                      graphic only from the head of
 *                      the subtree, later ones are
 *                      inert text to most consumers.
 *   svg-title-desc-multiple
 *                      direct-child title/desc elements
 *                      of one svg root beyond the first
 *                      of each kind, counted per excess
 *                      element: only the first names.
 *   svg-title-desc-empty
 *                      a direct-child title/desc of an
 *                      svg root with no text: an empty
 *                      name/description shell.
 *   svg-id-empty       an id attribute inside SVG
 *                      (root included) that is empty
 *                      or whitespace only: it can be
 *                      referenced by nothing. Duplicate
 *                      ids are A87's page-wide finding
 *                      (its tokenizer counts ids inside
 *                      SVG) and are not repeated here.
 *   svg-use-href-missing
 *                      a <use> with neither href nor
 *                      xlink:href, or with an empty
 *                      one: it renders nothing.
 *   svg-use-href-unresolved
 *                      a <use> fragment href naming no
 *                      element id on the page: it
 *                      renders nothing, silently.
 *   svg-fragment-unresolved
 *                      a fragment reference inside SVG
 *                      other than a use href that
 *                      resolves to no element id on
 *                      the page, counted per reference:
 *                      url(#...) in any attribute
 *                      (fill, clip-path, mask, filter,
 *                      markers, style) and href="#..."
 *                      on non-use elements (a, image,
 *                      animate, ...). An empty "#"
 *                      fragment resolves nowhere.
 *   svg-viewbox-invalid
 *                      a viewBox on an svg root that is
 *                      not exactly four numbers, or
 *                      whose width/height numbers are
 *                      not positive: the viewport
 *                      mapping silently falls back.
 *                      (Attribute names are matched
 *                      case-insensitively, as the HTML
 *                      parser adjusts viewbox to
 *                      viewBox in foreign content;
 *                      A100 owns duplicate-attribute
 *                      spelling defects.)
 *   svg-dimension-invalid
 *                      a width/height attribute on an
 *                      svg root that is not "auto" and
 *                      not a positive length or
 *                      percentage, counted per
 *                      attribute. House rule: zero
 *                      renders nothing and is counted
 *                      invalid here.
 *   svg-preserve-aspect-ratio-invalid
 *                      a preserveAspectRatio on an svg
 *                      root outside the grammar
 *                      [defer] (none | align [meet |
 *                      slice]) with align one of the
 *                      nine x/y Min/Mid/Max tokens.
 *   svg-xmlns-invalid  an xmlns attribute on an svg
 *                      root whose value is not the SVG
 *                      namespace: unnecessary in HTML,
 *                      and a wrong value reads as a
 *                      different vocabulary.
 *   svg-script         a <script> element inside
 *                      inline SVG, counted per element:
 *                      inline SVG must be inert, as
 *                      A106 requires of shipped .svg
 *                      files.
 *   svg-style-element  a <style> element inside
 *                      inline SVG. House rule: styling
 *                      belongs in the page stylesheet
 *                      where A102 judges it; a style
 *                      block inside SVG can carry
 *                      @import/url() loads no audit
 *                      reads.
 *   svg-event-handler  an on* attribute on an svg
 *                      element, counted per attribute:
 *                      inertness, as svg-script.
 *   svg-foreign-object a <foreignObject> element
 *                      inside inline SVG: it embeds
 *                      HTML the semantics audits skip
 *                      as foreign content, so nothing
 *                      inside it would be judged.
 *   svg-javascript-href
 *                      an href/xlink:href/src inside
 *                      SVG whose scheme, after removing
 *                      tab/newline characters and
 *                      leading controls as browsers do,
 *                      is javascript:, vbscript:, or
 *                      data:text/html, counted once per
 *                      element.
 *   svg-external-ref   a <use>/<image> href (or any
 *                      src attribute inside SVG) that
 *                      is neither a fragment nor a
 *                      raster data: URL (png/jpeg/gif/
 *                      webp), counted once per element.
 *                      House rule: inline SVG is
 *                      self-contained, as A106 requires
 *                      of shipped .svg files; an <a>
 *                      href to another page is a link,
 *                      not a load, and is not judged
 *                      here beyond the javascript:
 *                      rule.
 *   svg-link-name-missing
 *                      an <a> with href inside SVG,
 *                      outside an aria-hidden subtree,
 *                      with no name source and no
 *                      descendant text: the link
 *                      announces with no name. A87 owns
 *                      <button> naming; SVG link naming
 *                      is judged here.
 *   svg-aria-reference-unresolved
 *                      an aria IDREF(S) attribute inside
 *                      SVG (activedescendant, controls,
 *                      describedby, details,
 *                      errormessage, flowto, labelledby,
 *                      owns) naming an id that does not
 *                      exist on the page, counted per
 *                      missing reference. A126 owns
 *                      this for HTML and skips foreign
 *                      content.
 *   svg-aria-reference-empty
 *                      an aria IDREF(S) attribute inside
 *                      SVG present but empty
 *                      (activedescendant excepted, as in
 *                      A126: empty there means no
 *                      active descendant).
 *   svg-aria-attribute-unknown
 *                      an aria-* attribute inside SVG
 *                      outside A126's known-attribute
 *                      table, counted per attribute:
 *                      unknown aria fails closed.
 *   svg-empty          an svg root with no element
 *                      children and no text. House
 *                      rule: a JS-populated shell is
 *                      pinned known-legacy, never
 *                      silently exempt, as in A134.
 *
 * Not judged, by design: MathML content (counted
 * only), geometry/path data and presentation
 * attributes (d, fill, stroke, transform, ...),
 * width/height/viewBox on non-root elements, title/
 * desc that are not direct children of an svg root
 * (they name their parent container; only the root
 * placement is judged), whether a name or
 * description is meaningful, and duplicate ids
 * (A87, page-wide including SVG interiors).
 * Cross-audit note: A87 counts every <title> element
 * on a page, including one inside inline SVG, toward
 * its exactly-one-title rule, so naming an inline
 * svg with a <title> child currently also needs an
 * A87 change; aria-label/aria-labelledby naming
 * does not. That interaction is recorded here, not
 * changed here.
 *
 * Known-legacy pins: measured on the a6a8155 tree
 * (21 pages, 3199 HTML elements, 49 svg roots, 0
 * nested, 151 svg elements, all 49 decorative via
 * aria-hidden="true", 1 focusable="false", 49 valid
 * viewBox, 96 width/height attributes, 8 text
 * elements, 0 title/desc/use/link/image/role/id/
 * fragment-reference markup inside SVG), there are
 * zero defects and therefore zero pins: the compiled
 * lucide icons and the hand-written decorative
 * marks are already coherent, and no compiled file
 * was hand-edited. The pin machinery is kept in the
 * A124/A126/A128/A132/A134 shape so a future
 * JS-shell or compiled defect is pinned exact and
 * marker-scoped rather than exempted; pin shrinkage,
 * growth, or any new class is a finding, never
 * re-pinned to pass. Zero site/ bytes changed.
 *
 * Limits: static markup only, a hand-rolled tokenizer
 * in the A87/A100/A122/A124/A126/A128/A132/A134
 * shape, not a spec-complete parser. No DOM is built,
 * so JS-created or JS-populated SVG, runtime
 * aria-hidden/focus state, shadow DOM (including
 * <use> shadow trees), CSS-based hiding, keyboard
 * and screen-reader announcement of graphics, and
 * physical-device behaviour (owner item A8) are
 * invisible and unproven. There is no
 * adoption-agency or implied-end-tag reconstruction
 * beyond the tokenizer contract: stray content is
 * judged where it is written, not where a browser
 * would move it; HTML integration points inside
 * foreignObject/desc/title are not modelled beyond
 * the foreignObject ban. <template> and <noscript>
 * contents are audited as markup, as in the earlier
 * audits, although template contents are inert until
 * cloned. The naming, no-empty-shell, no-style, and
 * self-contained-reference rules are house rules
 * stricter than the SVG minimum, named as such
 * above. Same-model tooling is not independent
 * verification; integration is not intelligence; no
 * rating claim follows.
 *
 * Usage:
 *   node tools/svg-semantics-audit.js
 *     [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/svg-semantics-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");
const { KNOWN_ROLES, KNOWN_ARIA_ATTRIBUTES } =
  require("./aria-semantics-audit.js");

const RULES = [
  "svg-name-missing", "svg-role-img-name-missing",
  "svg-decorative-named", "svg-role-incoherent",
  "svg-role-unknown", "svg-aria-hidden-invalid",
  "svg-aria-hidden-focusable",
  "svg-presentation-focusable",
  "svg-focusable-invalid", "svg-tabindex-invalid",
  "svg-tabindex-positive", "svg-title-desc-position",
  "svg-title-desc-multiple", "svg-title-desc-empty",
  "svg-id-empty", "svg-use-href-missing",
  "svg-use-href-unresolved",
  "svg-fragment-unresolved", "svg-viewbox-invalid",
  "svg-dimension-invalid",
  "svg-preserve-aspect-ratio-invalid",
  "svg-xmlns-invalid", "svg-script",
  "svg-style-element", "svg-event-handler",
  "svg-foreign-object", "svg-javascript-href",
  "svg-external-ref", "svg-link-name-missing",
  "svg-aria-reference-unresolved",
  "svg-aria-reference-empty",
  "svg-aria-attribute-unknown", "svg-empty",
];

const GRAPHICS_ROLES = new Set(["graphics-document",
  "graphics-object", "graphics-symbol"]);
const ROOT_ROLES = new Set(["img", "presentation",
  "none", "group", ...GRAPHICS_ROLES]);
const IMG_ROLES = new Set(["img", "graphics-symbol"]);
const REFERENCE_ATTRIBUTES = [
  "aria-activedescendant", "aria-controls",
  "aria-describedby", "aria-details",
  "aria-errormessage", "aria-flowto",
  "aria-labelledby", "aria-owns",
];
const PAR_ALIGN = new Set(["xMinYMin", "xMidYMin",
  "xMaxYMin", "xMinYMid", "xMidYMid", "xMaxYMid",
  "xMinYMax", "xMidYMax", "xMaxYMax"]);
const SVG_XMLNS = "http://www.w3.org/2000/svg";

/* Exact known-legacy counts, keyed by repo-relative
 * page path; see header. Empty on the a6a8155 tree:
 * zero defects, zero pins. Marker-scoped like
 * A124/A126/A128/A132/A134 when a pin exists. */
const KNOWN_LEGACY = {};
const KNOWN_LEGACY_MARKERS = {};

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
 * contract as A87/A100/A122/A124/A126/A128/A132/
 * A134). Attribute names are lowercased, so viewBox
 * and preserveAspectRatio are matched as viewbox /
 * preserveaspectratio. Values are entity-decoded but
 * never echoed. */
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
 * markup. A script/style element inside SVG is still
 * seen as an element and judged by the inertness
 * rules. */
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
/* First recognized role token, as browsers resolve
 * role fallback lists; null when no role attribute or
 * no recognized token. Graphics roles are recognized
 * here although A126's HTML table omits them. */
function roleTokens(attrs) {
  if (!attrs.has("role")) return [];
  return normToken(attrs.get("role"))
    .split(/\s+/).filter(Boolean);
}
const isKnownRole = (token) =>
  KNOWN_ROLES.has(token) || GRAPHICS_ROLES.has(token);
function effectiveRole(attrs) {
  return roleTokens(attrs).find(isKnownRole) || null;
}

const NUMBER_RE =
  /^[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/;
function viewBoxValid(value) {
  const parts = String(value).trim()
    .split(/[\s,]+/).filter(Boolean);
  if (parts.length !== 4) return false;
  if (!parts.every((p) => NUMBER_RE.test(p)))
    return false;
  return Number(parts[2]) > 0 && Number(parts[3]) > 0;
}
function dimensionValid(value) {
  const v = String(value).trim();
  if (v.toLowerCase() === "auto") return true;
  const m = /^([0-9]+\.?[0-9]*|\.[0-9]+)(?:px|em|rem|%|pt|pc|mm|cm|in|ex|ch|vw|vh|vmin|vmax)?$/i
    .exec(v);
  return m !== null && Number(m[1]) > 0;
}
function preserveAspectRatioValid(value) {
  const parts = String(value).trim().split(/\s+/)
    .filter(Boolean);
  if (parts[0] === "defer") parts.shift();
  if (parts.length === 1 && parts[0] === "none")
    return true;
  if (parts.length < 1 || parts.length > 2)
    return false;
  if (!PAR_ALIGN.has(parts[0])) return false;
  return parts.length === 1 || parts[1] === "meet" ||
    parts[1] === "slice";
}
/* Scheme check the way browsers normalize URLs:
 * tab/newline characters are removed anywhere in the
 * value and leading C0 controls/space are stripped. */
function dangerousHref(value) {
  const v = String(value).replace(/[\t\n\r]/g, "")
    .replace(/^[\x00-\x20]+/, "").toLowerCase();
  return v.startsWith("javascript:") ||
    v.startsWith("vbscript:") ||
    v.startsWith("data:text/html");
}
function rasterDataHref(value) {
  return /^data:image\/(?:png|jpeg|gif|webp)[;,]/i
    .test(String(value).trim());
}

function auditPage(html) {
  const body = markup(String(html));
  const defects = new Map(RULES.map((rule) => [rule, 0]));
  const bump = (rule, n = 1) =>
    defects.set(rule, defects.get(rule) + n);
  const counts = {
    htmlElements: 0, svgRoots: 0, svgNested: 0,
    svgElements: 0, decorativeRoots: 0, namedRoots: 0,
    roleImgElements: 0, titles: 0, descs: 0, uses: 0,
    links: 0, images: 0, textElements: 0, viewBoxes: 0,
    dimensionAttributes: 0, idsInsideSvg: 0,
    fragmentReferences: 0, ariaHiddenTrue: 0,
    focusableAttributes: 0, tabindexAttributes: 0,
    mathElements: 0,
  };
  const elements = [];
  const stack = []; /* element indexes */
  let rawTextTag = null; /* textarea/title content */

  const tokenRe =
    /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)|</g;
  for (const m of body.matchAll(tokenRe)) {
    const [, closing, rawTag, inner, selfClosing,
      text] = m;
    if (text !== undefined || rawTag === undefined) {
      const chunk = text ?? "<";
      for (const index of stack)
        elements[index].text += chunk;
      continue;
    }
    const tag = rawTag.toLowerCase();
    if (rawTextTag && !(closing && tag === rawTextTag)) {
      for (const index of stack)
        elements[index].text += m[0];
      continue;
    }
    if (closing) {
      if (tag === rawTextTag) rawTextTag = null;
      for (let i = stack.length - 1; i >= 0; i--) {
        if (elements[stack[i]].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const attrs = parseAttrs(inner || "");
    const parent = stack.length > 0
      ? stack[stack.length - 1] : -1;
    /* SVG context: an element is inside SVG when it
     * is an <svg> or descends from one without
     * crossing a foreignObject (whose children are
     * HTML again) — the foreignObject itself is
     * inside SVG and banned by rule. */
    let inSvg = tag === "svg";
    let svgDepth = tag === "svg" ? 1 : 0;
    if (parent !== -1) {
      const p = elements[parent];
      if (tag !== "svg" && p.inSvg &&
          p.tag !== "foreignobject")
        inSvg = true;
      svgDepth = p.svgDepth + (tag === "svg" ? 1 : 0);
      if (p.tag === "foreignobject" && tag === "svg")
        svgDepth = 1;
    }
    const element = {
      tag, attrs, text: "", parent, children: [],
      inSvg, svgDepth, role: effectiveRole(attrs),
    };
    const index = elements.length;
    elements.push(element);
    if (parent !== -1)
      elements[parent].children.push(index);
    if (!VOID_TAGS.has(tag) && !selfClosing) {
      stack.push(index);
      if (tag === "textarea" || tag === "title")
        rawTextTag = tag;
    }
  }

  const ancestors = (index) => {
    const out = [];
    let at = elements[index].parent;
    while (at !== -1) {
      out.push(at);
      at = elements[at].parent;
    }
    return out;
  };
  const isAriaHidden = (el) =>
    normToken(el.attrs.get("aria-hidden")) === "true";
  const inAriaHiddenSubtree = (index) =>
    isAriaHidden(elements[index]) ||
    ancestors(index).some((a) =>
      isAriaHidden(elements[a]));
  const isDecorative = (el) =>
    isAriaHidden(el) || el.role === "presentation" ||
    el.role === "none";
  const directTitle = (el) => el.children
    .map((i) => elements[i])
    .find((child) => child.tag === "title");
  const hasNameSource = (el) =>
    nonEmpty(el.attrs.get("aria-label")) ||
    nonEmpty(el.attrs.get("aria-labelledby")) ||
    (directTitle(el) !== undefined &&
      nonEmpty(directTitle(el).text));
  const tabindexValue = (el) => {
    if (!el.attrs.has("tabindex")) return null;
    const v = String(el.attrs.get("tabindex")).trim();
    return /^[+-]?[0-9]+$/.test(v) ? Number(v) : NaN;
  };
  const isFocusable = (el) => {
    const tabindex = tabindexValue(el);
    if (tabindex !== null && !Number.isNaN(tabindex))
      return tabindex >= 0;
    const focusable = normToken(el.attrs.get("focusable"));
    if (focusable === "true") return true;
    if (focusable === "false") return false;
    switch (el.tag) {
      case "a": case "area":
        return el.attrs.has("href") ||
          el.attrs.has("xlink:href");
      case "button": case "select": case "textarea":
      case "summary": case "iframe":
        return true;
      case "input":
        return normToken(el.attrs.get("type")) !== "hidden";
      case "audio": case "video":
        return el.attrs.has("controls");
      default:
        return false;
    }
  };
  /* Page-wide ids, as references resolve in browsers;
   * empty id="" is not an id. Duplicate ids are
   * A87's finding, not repeated here. */
  const pageIds = new Set();
  for (const el of elements) {
    const id = el.attrs.get("id");
    if (typeof id === "string" && id !== "")
      pageIds.add(id);
  }
  const hrefValue = (el) => {
    if (el.attrs.has("href")) return el.attrs.get("href");
    if (el.attrs.has("xlink:href"))
      return el.attrs.get("xlink:href");
    return null;
  };

  /* Inventory. */
  for (const el of elements) {
    if (el.tag === "math" && !el.inSvg)
      counts.mathElements += 1;
    if (!el.inSvg) {
      counts.htmlElements += 1;
      continue;
    }
    counts.svgElements += 1;
    if (el.tag === "svg") {
      if (el.svgDepth <= 1) counts.svgRoots += 1;
      else counts.svgNested += 1;
      if (isDecorative(el)) counts.decorativeRoots += 1;
      if (hasNameSource(el)) counts.namedRoots += 1;
      if (el.attrs.has("viewbox")) counts.viewBoxes += 1;
      for (const dim of ["width", "height"])
        if (el.attrs.has(dim))
          counts.dimensionAttributes += 1;
    }
    if (IMG_ROLES.has(el.role))
      counts.roleImgElements += 1;
    if (el.tag === "title") counts.titles += 1;
    if (el.tag === "desc") counts.descs += 1;
    if (el.tag === "use") counts.uses += 1;
    if (el.tag === "a") counts.links += 1;
    if (el.tag === "image") counts.images += 1;
    if (el.tag === "text") counts.textElements += 1;
    if (nonEmpty(el.attrs.get("id")))
      counts.idsInsideSvg += 1;
    if (isAriaHidden(el)) counts.ariaHiddenTrue += 1;
    if (el.attrs.has("focusable"))
      counts.focusableAttributes += 1;
    if (el.attrs.has("tabindex"))
      counts.tabindexAttributes += 1;
  }

  elements.forEach((el, index) => {
    if (!el.inSvg) return;

    /* Attribute-level rules, every svg element. */
    for (const name of el.attrs.keys()) {
      if (/^on[a-z]/.test(name))
        bump("svg-event-handler");
      if (name.startsWith("aria-") &&
          !KNOWN_ARIA_ATTRIBUTES.has(name))
        bump("svg-aria-attribute-unknown");
    }
    if (el.attrs.has("aria-hidden")) {
      const value = normToken(el.attrs.get("aria-hidden"));
      if (value !== "true" && value !== "false")
        bump("svg-aria-hidden-invalid");
    }
    if (el.attrs.has("focusable")) {
      const value = normToken(el.attrs.get("focusable"));
      if (value !== "true" && value !== "false" &&
          value !== "auto")
        bump("svg-focusable-invalid");
    }
    if (el.attrs.has("tabindex")) {
      const tabindex = tabindexValue(el);
      if (Number.isNaN(tabindex))
        bump("svg-tabindex-invalid");
      else if (tabindex > 0)
        bump("svg-tabindex-positive");
    }
    if (el.attrs.has("id") &&
        !nonEmpty(el.attrs.get("id")))
      bump("svg-id-empty");
    if (roleTokens(el.attrs).some((t) => !isKnownRole(t)))
      bump("svg-role-unknown");

    /* Focus coherence. */
    if (isFocusable(el) && inAriaHiddenSubtree(index))
      bump("svg-aria-hidden-focusable");
    if ((el.role === "presentation" ||
        el.role === "none") && isFocusable(el))
      bump("svg-presentation-focusable");

    /* Inertness. */
    if (el.tag === "script") bump("svg-script");
    if (el.tag === "style") bump("svg-style-element");
    if (el.tag === "foreignobject")
      bump("svg-foreign-object");
    let dangerous = false;
    for (const name of ["href", "xlink:href", "src"]) {
      const value = el.attrs.get(name);
      if (typeof value === "string" &&
          dangerousHref(value))
        dangerous = true;
    }
    if (dangerous) bump("svg-javascript-href");

    /* Aria references. */
    for (const name of REFERENCE_ATTRIBUTES) {
      if (!el.attrs.has(name)) continue;
      const refs = String(el.attrs.get(name)).trim()
        .split(/\s+/).filter(Boolean);
      if (refs.length === 0) {
        if (name !== "aria-activedescendant")
          bump("svg-aria-reference-empty");
        continue;
      }
      for (const ref of refs)
        if (!pageIds.has(ref))
          bump("svg-aria-reference-unresolved");
    }

    /* Fragment references: url(#...) anywhere, plus
     * href="#..." on non-use elements. Use hrefs are
     * judged by the use rules below. */
    for (const [name, value] of el.attrs) {
      for (const m of String(value)
          .matchAll(/url\(\s*["']?#([^)"'\s]*)/gi)) {
        counts.fragmentReferences += 1;
        if (!pageIds.has(m[1]))
          bump("svg-fragment-unresolved");
      }
      if ((name === "href" || name === "xlink:href") &&
          el.tag !== "use" &&
          String(value).trim().startsWith("#")) {
        counts.fragmentReferences += 1;
        if (!pageIds.has(String(value).trim().slice(1)))
          bump("svg-fragment-unresolved");
      }
    }

    /* Use / image references. */
    if (el.tag === "use") {
      const href = hrefValue(el);
      if (href === null || String(href).trim() === "")
        bump("svg-use-href-missing");
      else if (String(href).trim().startsWith("#")) {
        counts.fragmentReferences += 1;
        if (!pageIds.has(String(href).trim().slice(1)))
          bump("svg-use-href-unresolved");
      } else if (!rasterDataHref(href) &&
          !dangerousHref(href))
        bump("svg-external-ref");
    }
    if (el.tag === "image") {
      const href = hrefValue(el);
      if (href !== null && String(href).trim() !== "" &&
          !String(href).trim().startsWith("#") &&
          !rasterDataHref(href) && !dangerousHref(href))
        bump("svg-external-ref");
    }
    if (el.attrs.has("src") && el.tag !== "image") {
      const src = el.attrs.get("src");
      if (String(src).trim() !== "" &&
          !String(src).trim().startsWith("#") &&
          !rasterDataHref(src) && !dangerousHref(src))
        bump("svg-external-ref");
    }

    /* Link naming. */
    if (el.tag === "a" && hrefValue(el) !== null &&
        !inAriaHiddenSubtree(index) &&
        !hasNameSource(el) && !nonEmpty(el.text))
      bump("svg-link-name-missing");

    /* role=img naming, root or inner. */
    if (IMG_ROLES.has(el.role) &&
        !inAriaHiddenSubtree(index) &&
        !hasNameSource(el))
      bump("svg-role-img-name-missing");

    /* Svg-root rules. */
    if (el.tag !== "svg") return;
    if (isDecorative(el)) {
      if (hasNameSource(el)) bump("svg-decorative-named");
    } else if (!IMG_ROLES.has(el.role) &&
        !inAriaHiddenSubtree(index) &&
        !hasNameSource(el)) {
      bump("svg-name-missing");
    }
    if (el.role !== null && !ROOT_ROLES.has(el.role))
      bump("svg-role-incoherent");
    if (el.attrs.has("viewbox") &&
        !viewBoxValid(el.attrs.get("viewbox")))
      bump("svg-viewbox-invalid");
    for (const dim of ["width", "height"])
      if (el.attrs.has(dim) &&
          !dimensionValid(el.attrs.get(dim)))
        bump("svg-dimension-invalid");
    if (el.attrs.has("preserveaspectratio") &&
        !preserveAspectRatioValid(
          el.attrs.get("preserveaspectratio")))
      bump("svg-preserve-aspect-ratio-invalid");
    if (el.attrs.has("xmlns") &&
        el.attrs.get("xmlns") !== SVG_XMLNS)
      bump("svg-xmlns-invalid");
    if (el.children.length === 0 && !nonEmpty(el.text))
      bump("svg-empty");

    /* Title/desc placement, multiplicity, emptiness
     * among direct children. */
    const children = el.children.map((i) => elements[i]);
    const titles = children.filter((c) => c.tag === "title");
    const descs = children.filter((c) => c.tag === "desc");
    if (titles.length > 1)
      bump("svg-title-desc-multiple", titles.length - 1);
    if (descs.length > 1)
      bump("svg-title-desc-multiple", descs.length - 1);
    if (titles.length > 0 && children[0] !== titles[0])
      bump("svg-title-desc-position");
    if (descs.length > 0) {
      const at = children.indexOf(descs[0]);
      const afterTitle = titles.length > 0 &&
        children[0] === titles[0] && at === 1;
      if (at !== 0 && !afterTitle)
        bump("svg-title-desc-position");
    }
    for (const child of [...titles, ...descs])
      if (!nonEmpty(child.text))
        bump("svg-title-desc-empty");
  });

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
 * contract as A124/A126/A128/A132/A134. */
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
  return "svg-semantics/" + finding.rule + ": " +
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
    svPages: 0, svHtmlElements: 0, svRoots: 0,
    svNested: 0, svElements: 0, svDecorativeRoots: 0,
    svNamedRoots: 0, svRoleImgElements: 0, svTitles: 0,
    svDescs: 0, svUses: 0, svLinks: 0, svImages: 0,
    svTextElements: 0, svViewBoxes: 0,
    svDimensionAttributes: 0, svIdsInsideSvg: 0,
    svFragmentReferences: 0, svAriaHiddenTrue: 0,
    svFocusableAttributes: 0, svTabindexAttributes: 0,
    svMathElements: 0, svKnownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.svPages = files.length;
  if (files.length === 0)
    findings.push({ check: "svg-semantics",
      path: "site",
      detail: "svg-semantics/inventory: " +
        "1 occurrence(s)" });
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep)
        .join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "svg-semantics",
        path: rel,
        detail: "svg-semantics/inventory: " +
          "1 occurrence(s)" });
      continue;
    }
    const { counts, violations } = auditPage(html);
    summary.svHtmlElements += counts.htmlElements;
    summary.svRoots += counts.svgRoots;
    summary.svNested += counts.svgNested;
    summary.svElements += counts.svgElements;
    summary.svDecorativeRoots += counts.decorativeRoots;
    summary.svNamedRoots += counts.namedRoots;
    summary.svRoleImgElements += counts.roleImgElements;
    summary.svTitles += counts.titles;
    summary.svDescs += counts.descs;
    summary.svUses += counts.uses;
    summary.svLinks += counts.links;
    summary.svImages += counts.images;
    summary.svTextElements += counts.textElements;
    summary.svViewBoxes += counts.viewBoxes;
    summary.svDimensionAttributes +=
      counts.dimensionAttributes;
    summary.svIdsInsideSvg += counts.idsInsideSvg;
    summary.svFragmentReferences +=
      counts.fragmentReferences;
    summary.svAriaHiddenTrue += counts.ariaHiddenTrue;
    summary.svFocusableAttributes +=
      counts.focusableAttributes;
    summary.svTabindexAttributes +=
      counts.tabindexAttributes;
    summary.svMathElements += counts.mathElements;
    const applied = applyKnownLegacy(rel, violations,
      html);
    summary.svKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "svg-semantics",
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
        "tools/svg-semantics-audit.js " +
        "[--root DIR] [--json]");
      return 0;
    } else {
      console.error("svg-semantics-audit: " +
        "unknown argument: " + argv[i]);
      console.error("Usage: node " +
        "tools/svg-semantics-audit.js " +
        "[--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("svg-semantics-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  html pages: " + s.svPages +
      "; html elements: " + s.svHtmlElements +
      "; svg roots: " + s.svRoots +
      "; nested svg: " + s.svNested +
      "; svg elements: " + s.svElements +
      "; decorative roots: " + s.svDecorativeRoots +
      "; named roots: " + s.svNamedRoots +
      "; role=img/graphics-symbol: " +
      s.svRoleImgElements +
      "; titles: " + s.svTitles +
      "; descs: " + s.svDescs +
      "; uses: " + s.svUses +
      "; links: " + s.svLinks +
      "; images: " + s.svImages +
      "; text elements: " + s.svTextElements +
      "; viewBoxes: " + s.svViewBoxes +
      "; width/height attributes: " +
      s.svDimensionAttributes +
      "; ids inside svg: " + s.svIdsInsideSvg +
      "; fragment references: " +
      s.svFragmentReferences +
      "; aria-hidden=true: " + s.svAriaHiddenTrue +
      "; focusable attributes: " +
      s.svFocusableAttributes +
      "; tabindex attributes: " +
      s.svTabindexAttributes +
      "; math elements skipped: " + s.svMathElements);
    console.log("  known-legacy pinned occurrences: " +
      s.svKnownLegacy);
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
  GRAPHICS_ROLES, ROOT_ROLES, IMG_ROLES,
  REFERENCE_ATTRIBUTES, SVG_XMLNS,
};
