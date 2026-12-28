"use strict";
/* ApexVoidX A132: list semantics audit over site/
 * HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the `list-semantics`
 * check and runnable standalone, the same integration
 * shape as the A87/A100/A122/A124/A126/A128 audits.
 * Fail-closed: every rule below produces a named
 * finding with a count; findings carry page path +
 * rule name + counts only, never attribute values, ids,
 * or item text (a value could carry anything).
 *
 * Coverage was checked against the existing gate
 * first. A87 owns accessible naming for buttons and
 * controls, duplicate ids page-wide, and heading order;
 * it never judged list structure. A100 owns tag balance
 * and optional-end-tag structure; an <li> outside a
 * list or a <div> inside a <ul> is balanced markup it
 * does not judge. A122 owns form/input semantics. A124
 * owns whether list attributes apply at all (start and
 * reversed only on ol, value only on li among list
 * elements, type on ol) and counted their values
 * without judging them. A126 owns aria semantics
 * (aria-setsize/aria-posinset/aria-level integer
 * grammars and role applicability, redundant roles,
 * explicit role="list" required listitem children)
 * without judging native list structure or whether
 * aria position values agree with the native list.
 * A128 owns native table structure. None of them judged
 * the list content model, where browsers and assistive
 * technology fail by silent repair: an orphan <li>
 * announces as a list of one or as plain text, a nested
 * list that is not inside an <li> flattens into its
 * parent list, a <dd> before any <dt> defines nothing,
 * and reversed="false" still reverses the numbering.
 * A132 owns exactly that surface, for native
 * ul/ol/menu/li/dl/dt/dd markup.
 *
 * House rules stricter than the HTML minimum are named
 * as such below (no empty lists or items, aria position
 * values covering every item of a list they appear in,
 * strict integer grammar): like A122's explicit button
 * type and A128's explicit th scope, the implicit form
 * is where drift hides.
 *
 * Rules (count = defects of that class on the page):
 *   li-parent-invalid  an <li> whose parent is not
 *                      ul/ol/menu.
 *   list-child-invalid a direct element child of
 *                      ul/ol/menu outside the content
 *                      model (li, script, template),
 *                      not double-counting nested
 *                      lists (nested-list-invalid) or
 *                      dt/dd (term-definition-parent-
 *                      invalid judges their parent; a
 *                      dt/dd inside a ul is that
 *                      defect, counted there). A custom
 *                      element in list position is
 *                      judged here whatever it is,
 *                      although custom-element
 *                      attributes are counted, not
 *                      judged, as in A124/A126/A128.
 *   nested-list-invalid
 *                      a ul/ol/menu/dl that is a direct
 *                      child of ul/ol/menu: a nested
 *                      list belongs inside an <li>, or
 *                      assistive technology flattens
 *                      it into the parent list and the
 *                      item counts and levels lie.
 *   dl-child-invalid   a direct element child of dl
 *                      outside the content model (dt,
 *                      dd, div, script, template), not
 *                      double-counting li (li-parent-
 *                      invalid) or nested lists (a
 *                      list directly inside dl is
 *                      nested-list-invalid's sibling
 *                      case, judged here: it is not a
 *                      term, definition, or group).
 *   term-definition-parent-invalid
 *                      a dt/dd whose parent is neither
 *                      dl nor a div whose parent is dl
 *                      (an orphan term or definition).
 *   dl-group-invalid   a div group inside dl carrying
 *                      an element child that is not
 *                      dt/dd/script/template (counted
 *                      per such child), or a div group
 *                      with no dt/dd at all (counted
 *                      once for the empty group).
 *   dl-order-invalid   a dd with no preceding dt in
 *                      its group (bare dl sequence or
 *                      div group): a definition of
 *                      nothing, counted per such dd.
 *   dl-group-incomplete
 *                      a dt run (bare sequence or div
 *                      group) that ends with no dd
 *                      following it, counted once per
 *                      run/group: a term defined by
 *                      nothing.
 *   list-empty         a ul/ol/menu with no li child,
 *                      or a dl with no dt/dd in its
 *                      bare sequence or div groups
 *                      (script/template children do
 *                      not fill a list). House rule:
 *                      an empty list announces as a
 *                      list with nothing in it; a
 *                      JS-populated list is pinned
 *                      known-legacy, never silently
 *                      exempt.
 *   list-item-empty    an li with no text, no image
 *                      alt, no aria-label, and no
 *                      element child other than
 *                      script/template: it announces
 *                      as an empty item and still
 *                      counts in the item total.
 *   term-definition-empty
 *                      a dt/dd with no text, no image
 *                      alt, no aria-label, and no
 *                      element child other than
 *                      script/template.
 *   dt-content-invalid a header, footer, hgroup,
 *                      h1-h6, article, aside, nav, or
 *                      section element whose nearest
 *                      dt/dd ancestor is a dt: the dt
 *                      content model bars heading and
 *                      sectioning content, which
 *                      breaks the term's outline.
 *   list-text-invalid  non-whitespace text directly
 *                      inside ul/ol/menu/dl or a dl
 *                      div group, counted once per
 *                      such container: stray text is
 *                      not an item and assistive
 *                      technology may drop it or read
 *                      it outside the list.
 *   ol-start-invalid   an ol start value that is not
 *                      an integer in the HTML grammar
 *                      (optional minus, digits only,
 *                      surrounding whitespace trimmed;
 *                      a plus sign, fraction, or empty
 *                      value falls back to 1 silently).
 *   ol-type-invalid    an ol type value outside
 *                      1/a/A/i/I, matched exactly (the
 *                      keywords are case-sensitive:
 *                      a and A number differently, and
 *                      enumerated attributes are not
 *                      trimmed).
 *   ol-reversed-invalid
 *                      an ol reversed value that is
 *                      neither empty nor "reversed"
 *                      (ASCII case-insensitive):
 *                      reversed="false" is a boolean-
 *                      attribute trap, the list still
 *                      reverses.
 *   li-value-invalid   an li value that is not an
 *                      integer in the HTML grammar
 *                      (as ol-start-invalid).
 *   li-value-outside-ol
 *                      an li value whose parent list is
 *                      not ol: value only renumbers an
 *                      ordered list, in ul/menu it is
 *                      ignored markup that reads as
 *                      numbering.
 *   list-role-incoherent
 *                      an explicit list-family role
 *                      that contradicts the native
 *                      structure, counted once per
 *                      element: role="list" on li/dt/
 *                      dd (an item as its own
 *                      container), role="listitem" on
 *                      ul/ol/menu/dl/dt/dd (a container
 *                      or term/definition as an item),
 *                      role="listitem" on any other
 *                      element with no list ancestor
 *                      (native ul/ol/menu/dl or
 *                      explicit role="list"), or
 *                      role="term"/"definition"
 *                      swapped onto dd/dt or carried
 *                      by an element with no dl
 *                      ancestor. A126 owns redundant
 *                      roles (role="list" on ul) and
 *                      explicit role="list" required
 *                      children; this owns the
 *                      converse and the swaps.
 *   aria-list-position-mismatch
 *                      an aria-posinset/aria-setsize
 *                      value that disagrees with the
 *                      native list it sits in:
 *                      posinset above a setsize other
 *                      than -1 (unknown total, exempt),
 *                      a setsize smaller than the
 *                      number of items rendered in the
 *                      list, a posinset repeated within
 *                      one list, posinset values not
 *                      strictly increasing in document
 *                      order within one list, or
 *                      setsize values disagreeing
 *                      within one list (counted per
 *                      excess/disagreeing item). A
 *                      partial rendered set (setsize
 *                      above the rendered count,
 *                      posinset offset from 1) is the
 *                      attributes' purpose and is not
 *                      a defect. A126 owns these
 *                      attributes' grammars and
 *                      applicability; values that do
 *                      not parse as in-range integers
 *                      are A126's finding, skipped
 *                      here, as in A128's aria grid
 *                      coherence.
 *   aria-list-position-incomplete
 *                      an item of a list carrying
 *                      neither aria-posinset nor
 *                      aria-setsize, or only one of
 *                      the pair, when any item of the
 *                      same list carries either,
 *                      counted per such item. House
 *                      rule: position values that
 *                      cover only part of a list make
 *                      assistive technology mix two
 *                      numbering schemes.
 *   aria-list-level-mismatch
 *                      an aria-level on an li or
 *                      explicit listitem that is not
 *                      its list nesting depth (1 for a
 *                      top-level list, +1 per ancestor
 *                      list). A126 owns the grammar
 *                      and applicability; this owns
 *                      coherence with the native
 *                      nesting.
 *
 * Not judged, by design: attributes on custom
 * elements, counted only, except that a custom element
 * in list content-model position is still a
 * list-child-invalid/dl-child-invalid finding, because
 * the content model applies to it whatever it is.
 * SVG/MathML foreign content is skipped, as in the
 * earlier audits, so a list inside inline SVG is out
 * of scope. Explicit role="list"/"listitem" structure
 * beyond the coherence above (required children,
 * naming) is A126's surface. Obsolete list attributes
 * (compact, li type, ul type, ...) are already
 * inapplicable/unknown-attribute findings in A124 and
 * are not repeated. Whether item text is meaningful,
 * and whether an ordered list should be ordered, are
 * not judged. Duplicate ordinals from li value are
 * legal HTML and are not judged.
 *
 * Known-legacy pins: measured on the 31cb216 tree
 * (21 pages, 16 ul, 2 ol, 0 menu, 78 li, 5 dl, 35 dt,
 * 35 dd), the only defect is pinned exactly below,
 * zero site/ bytes changed:
 *   - site/research/index.html: its search-results
 *     <ul> is empty in static markup (list-empty 1);
 *     the research sheet script populates it at
 *     runtime, so it fills only after a search.
 *     Hand-written source; removing the empty list
 *     from the static markup (or rendering a
 *     placeholder item) is an owner cleanup with its
 *     CACHE_VERSION bump; not changed here.
 *     Marker-scoped to the list's search-results id.
 * Compiled legacy pages carry lists too (the log
 * page's ol, the disclosure page's dl) and are clean;
 * no compiled defect needed pinning, and no compiled
 * file was hand-edited. Pin shrinkage, growth, or any
 * new class is a finding, never re-pinned to pass. A
 * markerless page at a pinned path (the release
 * fixtures build such shells) is judged unpinned, so a
 * defect cannot hide there either.
 *
 * Limits: static markup only, a hand-rolled tokenizer
 * in the A87/A100/A122/A124/A126/A128 shape, not a
 * spec-complete parser. No DOM is built, so JS-created
 * or JS-repaired lists (including the pinned
 * search-results list filling at runtime), shadow DOM,
 * custom-element internals, screen-reader announcement
 * of item counts and levels, and physical-device
 * behaviour (owner item A8) are invisible and
 * unproven. Implied end tags for li/dt/dd are honoured
 * (an li start closes an open li, a dt/dd start closes
 * an open dt/dd, with address/div/p transparent as in
 * the HTML parser), but there is no adoption-agency
 * reconstruction: stray content is judged where it is
 * written, not where a browser would move it.
 * <template> contents and <noscript> contents are
 * audited as markup, as in the earlier audits, although
 * template contents are inert until cloned; a fragment
 * root directly inside <template> (an <li> or <dt>
 * awaiting clone into a list) is exempt from the parent
 * rules, since a fragment has no parent context.
 * Same-model tooling is not independent verification;
 * integration is not intelligence; no rating claim
 * follows.
 *
 * Usage:
 *   node tools/list-semantics-audit.js
 *     [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/list-semantics-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");
const { KNOWN_ROLES } =
  require("./aria-semantics-audit.js");

const RULES = [
  "li-parent-invalid", "list-child-invalid",
  "nested-list-invalid", "dl-child-invalid",
  "term-definition-parent-invalid", "dl-group-invalid",
  "dl-order-invalid", "dl-group-incomplete",
  "list-empty", "list-item-empty",
  "term-definition-empty", "dt-content-invalid",
  "list-text-invalid", "ol-start-invalid",
  "ol-type-invalid", "ol-reversed-invalid",
  "li-value-invalid", "li-value-outside-ol",
  "list-role-incoherent",
  "aria-list-position-mismatch",
  "aria-list-position-incomplete",
  "aria-list-level-mismatch",
];

const LIST_TAGS = new Set(["ul", "ol", "menu"]);
const ALL_LIST_TAGS = new Set(["ul", "ol", "menu", "dl"]);
const OL_TYPE_VALUES = new Set(["1", "a", "A", "i", "I"]);
const DT_FORBIDDEN = new Set(["header", "footer",
  "hgroup", "h1", "h2", "h3", "h4", "h5", "h6",
  "article", "aside", "nav", "section"]);

/* Exact known-legacy counts, keyed by repo-relative
 * page path; see header. Marker-scoped like
 * A124/A126/A128: a pin binds only a page carrying the
 * marker markup, so synthetic shell pages at the same
 * path do not trip a stale-pin finding, and a
 * markerless page is judged unpinned. */
const KNOWN_LEGACY = {
  "site/research/index.html": { "list-empty": 1 },
};
const KNOWN_LEGACY_MARKERS = {
  "site/research/index.html":
    /<ul\b[^>]*\bid\s*=\s*(?:"search-results"|'search-results')/,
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
 * contract as A87/A100/A122/A124/A126/A128). Values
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
/* Integer in the HTML grammar (optional minus, digits
 * only), or null. Surrounding whitespace is trimmed,
 * as in browsers' integer parsing; a plus sign or
 * fraction is not a valid integer here. */
function parseHtmlInt(value) {
  const text = String(value ?? "").trim();
  if (!/^-?[0-9]+$/.test(text)) return null;
  return parseInt(text, 10);
}
function parseAriaInt(value) {
  const text = normToken(value);
  if (!/^[+-]?[0-9]+$/.test(text)) return null;
  return parseInt(text, 10);
}
/* First recognized role token, as browsers resolve
 * role fallback lists; null when no role attribute or
 * no recognized token (unknown tokens are A126's). */
function effectiveRole(attrs) {
  if (!attrs.has("role")) return null;
  const tokens = normToken(attrs.get("role"))
    .split(/\s+/).filter(Boolean);
  return tokens.find((t) => KNOWN_ROLES.has(t)) || null;
}

function auditPage(html) {
  const body = markup(String(html));
  const defects = new Map(RULES.map((rule) => [rule, 0]));
  const bump = (rule, n = 1) =>
    defects.set(rule, defects.get(rule) + n);
  const counts = {
    elements: 0, lists: 0, unorderedLists: 0,
    orderedLists: 0, menus: 0, descriptionLists: 0,
    items: 0, terms: 0, definitions: 0, groups: 0,
    nestedLists: 0, startAttributes: 0,
    reversedAttributes: 0, typeAttributes: 0,
    valueAttributes: 0, roleList: 0, roleListitem: 0,
    setsizeAttributes: 0, posinsetAttributes: 0,
    levelAttributes: 0, foreignElements: 0,
    customElements: 0,
  };
  const elements = [];

  /* Stack entries mirror elements (plus foreign
   * roots): {tag, foreign, index}. An HTML end tag
   * never reaches past a foreign root it does not
   * name (A122/A124/A126/A128 contract). */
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
  /* Implied end tags for list items (HTML optional-
   * close rules): an li start closes an open li, a
   * dt/dd start closes an open dt/dd. address/div/p
   * are transparent to the search, as in the HTML
   * parser's list-item scope; any other open element
   * (a nested list above all) stops it, so a nested
   * list's items never close the outer item. */
  const impliedCloseItem = (tags) => {
    for (let i = stack.length - 1; i >= 0; i--) {
      const entry = stack[i];
      if (entry.foreign) return;
      if (tags.has(entry.tag)) {
        stack.length = i;
        return;
      }
      if (entry.tag !== "address" &&
          entry.tag !== "div" && entry.tag !== "p")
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
      const top = parentEntry();
      if (top) elements[top.index].directText += chunk;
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
    if (tag === "li") impliedCloseItem(new Set(["li"]));
    else if (tag === "dt" || tag === "dd")
      impliedCloseItem(new Set(["dt", "dd"]));
    counts.elements += 1;
    const attrs = parseAttrs(inner || "");
    const parent = parentEntry();
    const custom = tag.includes("-");
    if (custom) counts.customElements += 1;
    const element = {
      tag, attrs, custom, text: "", directText: "",
      imgAlt: false,
      parent: parent ? parent.index : -1,
      children: [],
      role: effectiveRole(attrs),
    };
    const index = elements.length;
    elements.push(element);
    if (parent) elements[parent.index].children.push(index);
    if (tag === "img" && nonEmpty(attrs.get("alt")))
      for (const entry of stack)
        if (!entry.foreign)
          elements[entry.index].imgAlt = true;
    if (!VOID_TAGS.has(tag) && !selfClosing) {
      stack.push({ tag, foreign: false, index });
      if (tag === "textarea" || tag === "title")
        rawTextTag = tag;
    }
  }

  const parentTag = (el) =>
    el.parent === -1 ? null : elements[el.parent].tag;
  const ancestors = (index) => {
    const out = [];
    let at = elements[index].parent;
    while (at !== -1) {
      out.push(at);
      at = elements[at].parent;
    }
    return out;
  };
  const isListContainer = (el) =>
    ALL_LIST_TAGS.has(el.tag) || el.role === "list";
  const hasText = (el) => nonEmpty(el.text) || el.imgAlt;
  const childTags = (el) =>
    el.children.map((i) => elements[i].tag);

  /* Inventory. */
  elements.forEach((el, index) => {
    switch (el.tag) {
      case "ul":
        counts.lists += 1;
        counts.unorderedLists += 1;
        break;
      case "ol":
        counts.lists += 1;
        counts.orderedLists += 1;
        break;
      case "menu":
        counts.lists += 1;
        counts.menus += 1;
        break;
      case "dl":
        counts.lists += 1;
        counts.descriptionLists += 1;
        break;
      case "li": counts.items += 1; break;
      case "dt": counts.terms += 1; break;
      case "dd": counts.definitions += 1; break;
      case "div":
        if (parentTag(el) === "dl") counts.groups += 1;
        break;
    }
    if (ALL_LIST_TAGS.has(el.tag) &&
        ancestors(index).some((a) =>
          elements[a].tag === "li" ||
          elements[a].tag === "dd"))
      counts.nestedLists += 1;
    if (el.tag === "ol") {
      if (el.attrs.has("start"))
        counts.startAttributes += 1;
      if (el.attrs.has("reversed"))
        counts.reversedAttributes += 1;
      if (el.attrs.has("type"))
        counts.typeAttributes += 1;
    }
    if (el.tag === "li" && el.attrs.has("value"))
      counts.valueAttributes += 1;
    if (!el.custom && el.role === "list")
      counts.roleList += 1;
    if (!el.custom && el.role === "listitem")
      counts.roleListitem += 1;
    if (el.attrs.has("aria-setsize"))
      counts.setsizeAttributes += 1;
    if (el.attrs.has("aria-posinset"))
      counts.posinsetAttributes += 1;
    if ((el.tag === "li" || el.role === "listitem") &&
        el.attrs.has("aria-level"))
      counts.levelAttributes += 1;
  });

  /* Parent and content-model rules. A fragment root
   * directly inside <template> has no parent context
   * and is exempt from the parent rules. */
  elements.forEach((el) => {
    const parent = parentTag(el);
    if (parent === "template") return;
    if (el.tag === "li" && !LIST_TAGS.has(parent))
      bump("li-parent-invalid");
    if ((el.tag === "dt" || el.tag === "dd")) {
      const grandparent = el.parent === -1 ? null
        : parentTag(elements[el.parent]);
      if (parent !== "dl" &&
          !(parent === "div" && grandparent === "dl"))
        bump("term-definition-parent-invalid");
    }
    if (LIST_TAGS.has(parent)) {
      if (ALL_LIST_TAGS.has(el.tag))
        bump("nested-list-invalid");
      else if (el.tag !== "li" && el.tag !== "script" &&
          el.tag !== "template" && el.tag !== "dt" &&
          el.tag !== "dd")
        bump("list-child-invalid");
    }
    if (parent === "dl" && el.tag !== "dt" &&
        el.tag !== "dd" && el.tag !== "div" &&
        el.tag !== "script" && el.tag !== "template" &&
        el.tag !== "li")
      bump("dl-child-invalid");
  });

  /* dl groups: div-group shape, order, completeness,
   * and emptiness. A bare dt/dd sequence between div
   * groups (or invalid children) is one run. */
  const analyzeSequence = (tags) => {
    /* state: 0 no dt yet, 1 dt run awaiting dd,
     * 2 dd seen for the current dt run. */
    let state = 0;
    for (const tag of tags) {
      if (tag === "dt") state = 1;
      else if (tag === "dd") {
        if (state === 0) bump("dl-order-invalid");
        else state = 2;
      }
    }
    if (state === 1) bump("dl-group-incomplete");
  };
  elements.forEach((el) => {
    if (el.tag === "div" && parentTag(el) === "dl") {
      const tags = childTags(el);
      for (const tag of tags)
        if (tag !== "dt" && tag !== "dd" &&
            tag !== "script" && tag !== "template")
          bump("dl-group-invalid");
      const sequence = tags.filter(
        (t) => t === "dt" || t === "dd");
      if (sequence.length === 0)
        bump("dl-group-invalid");
      else analyzeSequence(sequence);
    }
    if (el.tag !== "dl") return;
    let run = [];
    let termsOrDefinitions = 0;
    const flush = () => {
      if (run.length > 0) analyzeSequence(run);
      run = [];
    };
    for (const child of el.children) {
      const childEl = elements[child];
      if (childEl.tag === "dt" || childEl.tag === "dd") {
        run.push(childEl.tag);
        termsOrDefinitions += 1;
      } else if (childEl.tag === "div") {
        flush();
        termsOrDefinitions += childEl.children.filter(
          (i) => elements[i].tag === "dt" ||
            elements[i].tag === "dd").length;
      } else if (childEl.tag !== "script" &&
          childEl.tag !== "template") {
        flush();
      }
    }
    flush();
    if (termsOrDefinitions === 0) bump("list-empty");
  });

  /* Empty lists and items, stray text, dt content. */
  elements.forEach((el, index) => {
    if (LIST_TAGS.has(el.tag) &&
        !el.children.some(
          (i) => elements[i].tag === "li"))
      bump("list-empty");
    const emptyItem = !hasText(el) &&
      !nonEmpty(el.attrs.get("aria-label")) &&
      !el.children.some((i) =>
        elements[i].tag !== "script" &&
        elements[i].tag !== "template");
    if (el.tag === "li" && emptyItem)
      bump("list-item-empty");
    if ((el.tag === "dt" || el.tag === "dd") &&
        emptyItem)
      bump("term-definition-empty");
    if ((ALL_LIST_TAGS.has(el.tag) ||
        (el.tag === "div" && parentTag(el) === "dl")) &&
        nonEmpty(el.directText))
      bump("list-text-invalid");
    if (DT_FORBIDDEN.has(el.tag)) {
      const nearest = ancestors(index).find((a) =>
        elements[a].tag === "dt" ||
        elements[a].tag === "dd");
      if (nearest !== undefined &&
          elements[nearest].tag === "dt")
        bump("dt-content-invalid");
    }
  });

  /* ol/li attribute values. Applicability (start/
   * reversed/type only on ol, value on li) is A124's;
   * the values are judged here. */
  elements.forEach((el) => {
    if (el.tag === "ol") {
      if (el.attrs.has("start") &&
          parseHtmlInt(el.attrs.get("start")) === null)
        bump("ol-start-invalid");
      if (el.attrs.has("type") &&
          !OL_TYPE_VALUES.has(el.attrs.get("type")))
        bump("ol-type-invalid");
      if (el.attrs.has("reversed")) {
        const value = normToken(el.attrs.get("reversed"));
        if (value !== "" && value !== "reversed")
          bump("ol-reversed-invalid");
      }
    }
    if (el.tag === "li" && el.attrs.has("value")) {
      if (parseHtmlInt(el.attrs.get("value")) === null)
        bump("li-value-invalid");
      const parent = parentTag(el);
      if (parent !== "ol" && parent !== "template")
        bump("li-value-outside-ol");
    }
  });

  /* Explicit list-family role coherence. Custom
   * elements are counted, not judged, as in A126. */
  elements.forEach((el, index) => {
    if (el.custom || el.role === null) return;
    const ancestorList = ancestors(index).some((a) =>
      isListContainer(elements[a]));
    const ancestorDl = ancestors(index).some((a) =>
      elements[a].tag === "dl");
    let incoherent = false;
    if (el.role === "list" &&
        (el.tag === "li" || el.tag === "dt" ||
          el.tag === "dd"))
      incoherent = true;
    if (el.role === "listitem" &&
        (ALL_LIST_TAGS.has(el.tag) || el.tag === "dt" ||
          el.tag === "dd"))
      incoherent = true;
    if (el.role === "listitem" && el.tag !== "li" &&
        !ALL_LIST_TAGS.has(el.tag) && el.tag !== "dt" &&
        el.tag !== "dd" && !ancestorList)
      incoherent = true;
    if ((el.role === "term" && el.tag === "dd") ||
        (el.role === "definition" && el.tag === "dt"))
      incoherent = true;
    if ((el.role === "term" || el.role === "definition") &&
        el.tag !== "dt" && el.tag !== "dd" && !ancestorDl)
      incoherent = true;
    if (incoherent) bump("list-role-incoherent");
  });

  /* Aria position coherence. The list scope of an item
   * is its nearest ancestor list container (native
   * ul/ol/menu/dl or explicit role="list"); the items
   * of a scope are its direct li / explicit-listitem
   * children. Values that do not parse as in-range
   * integers are A126's grammar finding, skipped here:
   * posinset must be >= 1, setsize -1 or >= 1. */
  const ariaPosition = (el, name) => {
    if (!el.attrs.has(name)) return undefined;
    const value = parseAriaInt(el.attrs.get(name));
    if (value === null) return null;
    if (name === "aria-posinset" && value < 1)
      return null;
    if (name === "aria-setsize" &&
        value !== -1 && value < 1)
      return null;
    return value;
  };
  const isItem = (el) =>
    el.tag === "li" ||
    (!el.custom && el.role === "listitem" &&
      !ALL_LIST_TAGS.has(el.tag));
  /* Pair check, judged wherever the pair appears. */
  elements.forEach((el) => {
    if (el.custom) return;
    const posinset = ariaPosition(el, "aria-posinset");
    const setsize = ariaPosition(el, "aria-setsize");
    if (typeof posinset === "number" &&
        typeof setsize === "number" && setsize !== -1 &&
        posinset > setsize)
      bump("aria-list-position-mismatch");
  });
  elements.forEach((el) => {
    if (!isListContainer(el) || el.custom) return;
    const items = el.children
      .map((i) => elements[i]).filter(isItem);
    if (items.length === 0) return;
    const carries = (item) =>
      item.attrs.has("aria-posinset") ||
      item.attrs.has("aria-setsize");
    if (!items.some(carries)) return;
    for (const item of items)
      if (!item.attrs.has("aria-posinset") ||
          !item.attrs.has("aria-setsize"))
        bump("aria-list-position-incomplete");
    const posinsets = items
      .map((item) => ariaPosition(item, "aria-posinset"))
      .filter((v) => typeof v === "number");
    for (let i = 1; i < posinsets.length; i++)
      if (posinsets[i] <= posinsets[i - 1])
        bump("aria-list-position-mismatch");
    const setsizes = items
      .map((item) => ariaPosition(item, "aria-setsize"))
      .filter((v) => typeof v === "number" && v !== -1);
    if (setsizes.length > 0) {
      const first = setsizes[0];
      for (const value of setsizes.slice(1))
        if (value !== first)
          bump("aria-list-position-mismatch");
      if (first < items.length)
        bump("aria-list-position-mismatch");
    }
  });

  /* Aria level coherence with native nesting depth. */
  elements.forEach((el, index) => {
    if (el.custom || !el.attrs.has("aria-level")) return;
    if (el.tag !== "li" && el.role !== "listitem")
      return;
    const level = parseAriaInt(el.attrs.get("aria-level"));
    if (level === null || level < 1) return;
    const depth = ancestors(index).filter((a) =>
      isListContainer(elements[a])).length;
    if (depth > 0 && level !== depth)
      bump("aria-list-level-mismatch");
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
 * contract as A124/A126/A128. */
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
  return "list-semantics/" + finding.rule + ": " +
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
    lsPages: 0, lsElements: 0, lsLists: 0,
    lsUnorderedLists: 0, lsOrderedLists: 0,
    lsMenus: 0, lsDescriptionLists: 0, lsItems: 0,
    lsTerms: 0, lsDefinitions: 0, lsGroups: 0,
    lsNestedLists: 0, lsStartAttributes: 0,
    lsReversedAttributes: 0, lsTypeAttributes: 0,
    lsValueAttributes: 0, lsRoleList: 0,
    lsRoleListitem: 0, lsSetsizeAttributes: 0,
    lsPosinsetAttributes: 0, lsLevelAttributes: 0,
    lsForeignElements: 0, lsCustomElements: 0,
    lsKnownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.lsPages = files.length;
  if (files.length === 0)
    findings.push({ check: "list-semantics",
      path: "site",
      detail: "list-semantics/inventory: " +
        "1 occurrence(s)" });
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep)
        .join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "list-semantics",
        path: rel,
        detail: "list-semantics/inventory: " +
          "1 occurrence(s)" });
      continue;
    }
    const { counts, violations } = auditPage(html);
    summary.lsElements += counts.elements;
    summary.lsLists += counts.lists;
    summary.lsUnorderedLists += counts.unorderedLists;
    summary.lsOrderedLists += counts.orderedLists;
    summary.lsMenus += counts.menus;
    summary.lsDescriptionLists +=
      counts.descriptionLists;
    summary.lsItems += counts.items;
    summary.lsTerms += counts.terms;
    summary.lsDefinitions += counts.definitions;
    summary.lsGroups += counts.groups;
    summary.lsNestedLists += counts.nestedLists;
    summary.lsStartAttributes += counts.startAttributes;
    summary.lsReversedAttributes +=
      counts.reversedAttributes;
    summary.lsTypeAttributes += counts.typeAttributes;
    summary.lsValueAttributes += counts.valueAttributes;
    summary.lsRoleList += counts.roleList;
    summary.lsRoleListitem += counts.roleListitem;
    summary.lsSetsizeAttributes +=
      counts.setsizeAttributes;
    summary.lsPosinsetAttributes +=
      counts.posinsetAttributes;
    summary.lsLevelAttributes += counts.levelAttributes;
    summary.lsForeignElements += counts.foreignElements;
    summary.lsCustomElements += counts.customElements;
    const applied = applyKnownLegacy(rel, violations,
      html);
    summary.lsKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "list-semantics",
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
        "tools/list-semantics-audit.js " +
        "[--root DIR] [--json]");
      return 0;
    } else {
      console.error("list-semantics-audit: " +
        "unknown argument: " + argv[i]);
      console.error("Usage: node " +
        "tools/list-semantics-audit.js " +
        "[--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("list-semantics-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  html pages: " + s.lsPages +
      "; elements: " + s.lsElements +
      "; lists: " + s.lsLists +
      " (" + s.lsUnorderedLists + " ul, " +
      s.lsOrderedLists + " ol, " +
      s.lsMenus + " menu, " +
      s.lsDescriptionLists + " dl)" +
      "; items: " + s.lsItems +
      "; terms: " + s.lsTerms +
      "; definitions: " + s.lsDefinitions +
      "; dl groups: " + s.lsGroups +
      "; nested lists: " + s.lsNestedLists +
      "; start attributes: " + s.lsStartAttributes +
      "; reversed attributes: " +
      s.lsReversedAttributes +
      "; ol type attributes: " + s.lsTypeAttributes +
      "; li value attributes: " + s.lsValueAttributes +
      "; role=list: " + s.lsRoleList +
      "; role=listitem: " + s.lsRoleListitem +
      "; aria-setsize: " + s.lsSetsizeAttributes +
      "; aria-posinset: " + s.lsPosinsetAttributes +
      "; aria-level: " + s.lsLevelAttributes +
      "; foreign elements skipped: " +
      s.lsForeignElements +
      "; custom elements: " + s.lsCustomElements);
    console.log("  known-legacy pinned occurrences: " +
      s.lsKnownLegacy);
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
  OL_TYPE_VALUES,
};
