"use strict";
/* ApexVoidX A128: table semantics audit over site/
 * HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the `table-semantics`
 * check and runnable standalone, the same integration
 * shape as the A87/A100/A122/A124/A126 audits.
 * Fail-closed: every rule below produces a named
 * finding with a count; findings carry page path +
 * rule name + counts only, never attribute values, ids,
 * captions, or cell content (a value could carry
 * anything).
 *
 * Coverage was checked against the existing gate
 * first. A87 owns accessible naming for buttons and
 * controls, duplicate ids page-wide, and heading order;
 * it never judged whether a data table is named or its
 * header cells associate. A100 owns tag balance and
 * optional-end-tag structure; a <td> outside a <tr> or
 * a <thead> after a <tbody> is balanced markup it does
 * not judge. A122 owns form/input semantics. A124 owns
 * whether table attributes apply at all (colspan/
 * rowspan/headers only on td/th, scope only on th,
 * span only on col/colgroup) and counted their values
 * without judging them. A126 owns aria semantics
 * (aria-sort/aria-rowcount value grammars and role
 * applicability, explicit role=table/grid required
 * children) without judging native table structure or
 * whether aria grid values agree with the native grid.
 * None of them judged the table content model or
 * header association, where browsers and assistive
 * technology fail by silent repair: foster parenting
 * moves stray table children out of the table, a
 * dangling headers reference associates a cell with
 * nothing, an unscoped or empty header cell announces
 * as data, and a layout table carrying header markup
 * (or a data table stripped of it) reads as the
 * opposite of what it is. A128 owns exactly that
 * surface, for native <table> markup.
 *
 * A data table is a <table> whose effective role is
 * not presentation/none. A layout table is one with
 * role="presentation" or role="none" as its first
 * recognized role token. House rules stricter than
 * the HTML minimum are named as such below (explicit
 * scope on every header cell, a name on every data
 * table, positive-integer spans): like A122's explicit
 * button type, the implicit form is where drift hides.
 *
 * Rules (count = defects of that class on the page):
 *   table-unnamed      a data table with no accessible
 *                      name from a non-empty direct-
 *                      child <caption>, a non-empty
 *                      aria-label, or aria-labelledby
 *                      resolving to existing ids with
 *                      non-empty text. A title
 *                      attribute is not a name here.
 *   caption-invalid    a <caption> whose parent is not
 *                      a <table>, a caption that is not
 *                      the first element child of its
 *                      table, an empty caption (no text
 *                      and no image alt), or each
 *                      caption beyond the first in one
 *                      table.
 *   cell-parent-invalid
 *                      a <td>/<th> whose parent is not
 *                      a <tr>.
 *   row-parent-invalid a <tr> whose parent is not
 *                      table/thead/tbody/tfoot.
 *   section-parent-invalid
 *                      a thead/tbody/tfoot/colgroup
 *                      whose parent is not a <table>,
 *                      or a <col> whose parent is not
 *                      a <colgroup>.
 *   table-child-invalid
 *                      a direct element child of table/
 *                      thead/tbody/tfoot/tr/colgroup
 *                      outside that element's content
 *                      model (table: caption, colgroup,
 *                      thead, tbody, tfoot, tr;
 *                      sections: tr; tr: td, th;
 *                      colgroup: col; script/template
 *                      allowed in each). Elements the
 *                      three parent rules above already
 *                      judge are not double-counted
 *                      here; browsers foster-parent
 *                      the rest out of the table.
 *   section-order      direct children of a table out
 *                      of content-model order
 *                      (colgroup, thead, tbody/tr,
 *                      tfoot; caption placement is
 *                      caption-invalid): a thead after
 *                      body content, a tfoot before
 *                      body content, a colgroup after
 *                      the thead, and so on, one per
 *                      misplaced section/row group.
 *   section-count      each thead or tfoot beyond the
 *                      first in one table (tbody may
 *                      repeat).
 *   section-empty      a thead/tbody/tfoot with no
 *                      direct-child <tr>.
 *   colgroup-invalid   a colgroup with neither <col>
 *                      children nor a span attribute,
 *                      or with both (span and col
 *                      children are mutually
 *                      exclusive in the content model).
 *   table-no-rows      a table with no row in its own
 *                      scope (rows of a nested table
 *                      do not count).
 *   row-no-cells       a <tr> with no direct-child
 *                      td/th.
 *   table-no-headers   a data table with data cells
 *                      but no <th> in its own scope.
 *   header-scope-missing
 *                      a <th> in a data table with no
 *                      scope attribute. House rule:
 *                      scope is explicit, never left
 *                      to position inference (the A122
 *                      explicit-button-type shape).
 *   header-scope-invalid
 *                      a th scope value outside row/
 *                      col/rowgroup/colgroup (trimmed,
 *                      ASCII case-insensitive).
 *   header-cell-empty  a <th> with no text, no image
 *                      alt, and no aria-label: it
 *                      announces as an empty header.
 *                      The empty corner cell above row
 *                      headers is not exempt; give it
 *                      a label or make it a <td>.
 *   header-abbr-empty  a th abbr attribute present but
 *                      empty or whitespace-only.
 *   span-invalid       a colspan/rowspan on td/th or
 *                      span on col/colgroup that is
 *                      not a positive integer within
 *                      the HTML clamping limits
 *                      (colspan/span <= 1000, rowspan
 *                      <= 65534). House rule:
 *                      rowspan="0" (span to section
 *                      end in HTML) is not accepted;
 *                      write the explicit count.
 *   headers-reference-invalid
 *                      a td/th headers attribute that
 *                      is empty, repeats a token, or
 *                      carries a token that does not
 *                      resolve to a <th> in the same
 *                      table scope (dangling, a non-th
 *                      target, a th in another table,
 *                      or the cell itself), counted
 *                      per bad token occurrence.
 *   duplicate-id-in-table
 *                      an id value repeated within one
 *                      table scope (nearest ancestor
 *                      table, the table itself
 *                      included), counted per excess
 *                      occurrence. A87 owns duplicate
 *                      ids page-wide; this is the
 *                      table-scoped subset that makes
 *                      headers resolution ambiguous.
 *   layout-role-incoherent
 *                      a layout table (role
 *                      presentation/none) carrying
 *                      data-table semantics — a
 *                      caption, a <th>, scope/headers
 *                      attributes, or an aria-label/
 *                      aria-labelledby — counted once
 *                      per table; or role
 *                      presentation/none on a
 *                      thead/tbody/tfoot/tr/td/th/
 *                      caption/colgroup inside a data
 *                      table, counted per element:
 *                      the presentation role strips
 *                      structure assistive technology
 *                      needs, or is ignored, so the
 *                      markup does not do what it
 *                      reads as.
 *   row-width-inconsistent
 *                      a non-empty row whose effective
 *                      grid width (cells placed with
 *                      colspan/rowspan occupancy) is
 *                      not the table's grid width:
 *                      a ragged row with a missing or
 *                      extra column.
 *   cell-header-unassociated
 *                      a <td> in a data table with
 *                      header cells that no header
 *                      covers: no valid headers
 *                      reference, no th above it in an
 *                      overlapping column with scope
 *                      col/colgroup (or in the thead
 *                      without a row scope), and no th
 *                      to its left in its row with
 *                      scope row/rowgroup (or as the
 *                      row's first cell without a
 *                      column scope). Exempt when the
 *                      table has no th at all
 *                      (table-no-headers
 *                      is the root cause there).
 *   aria-grid-mismatch an aria grid value that
 *                      disagrees with the native grid:
 *                      table aria-rowcount/aria-
 *                      colcount against the actual row
 *                      count / grid width (-1, unknown
 *                      total, exempt), tr or cell
 *                      aria-rowindex against its row
 *                      position, cell aria-colindex
 *                      against its placed column, cell
 *                      aria-colspan/aria-rowspan
 *                      against the native span (default
 *                      1). A126 owns these attributes'
 *                      grammars and applicability; this
 *                      owns their coherence. Values
 *                      that do not parse as integers
 *                      are A126's finding, skipped
 *                      here.
 *   sort-state-incoherent
 *                      more than one th in one table
 *                      carrying aria-sort other than
 *                      "none" (count = excess): a
 *                      table has one sorted column.
 *
 * Grid placement follows the HTML table model in
 * document order: rows are the tr elements in the
 * table's own scope with a valid parent, cells their
 * direct td/th children, each cell placed at the
 * first free column with rowspan occupancy carried
 * into later rows. A cell with an invalid span is
 * placed as span 1 (span-invalid is its finding).
 * Nested tables are separate scopes throughout.
 *
 * Not judged, by design: attributes on custom
 * elements (tag name containing "-"), counted only,
 * as in A124/A126 — but a custom element in table
 * content-model position is still a table-child-
 * invalid finding, because foster parenting applies
 * to it whatever it is. SVG/MathML foreign content is
 * skipped, as in A87/A100/A122/A124/A126, so a table
 * inside inline SVG is out of scope. Explicit
 * role="table"/"grid" on non-table elements is A126's
 * surface (required children, names); this audit owns
 * native tables. Obsolete table attributes (summary,
 * cellpadding, align, ...) are already unknown-
 * attribute findings in A124 and are not repeated.
 *
 * Known-legacy pins: measured on the 206f766 tree
 * (21 pages, 2 tables, both data tables), the only
 * defects are pinned exactly below, zero site/ bytes
 * changed:
 *   - site/disclosure.html: its transaction table has
 *     no caption and no aria name (table-unnamed 1)
 *     and its seven thead header cells carry no scope
 *     (header-scope-missing 7). Hand-written source;
 *     fixing it — a caption and scope="col" on the
 *     seven header cells — is an owner cleanup with
 *     its CACHE_VERSION bump and the A124 attribute-
 *     count pins updated together; not changed here.
 *     Marker-scoped to the table's t-table class.
 * The domains table (site/domains/index.html) is
 * clean: caption present, every th scoped.
 * Pin shrinkage, growth, or any new class is a
 * finding, never re-pinned to pass. A markerless page
 * at a pinned path (the release fixtures build such
 * shells) is judged unpinned, so a defect cannot hide
 * there either.
 *
 * Limits: static markup only, a hand-rolled tokenizer
 * in the A87/A100/A122/A124/A126 shape, not a
 * spec-complete parser. No DOM is built, so JS-created
 * or JS-repaired tables, shadow DOM, custom-element
 * internals, screen-reader announcement, and physical-
 * device behaviour (owner item A8) are invisible and
 * unproven. Implied end tags for table elements are
 * honoured (a cell start closes an open cell, a row
 * start closes cell and row, a section start closes
 * cell/row/section), but there is no foster-parenting
 * or adoption-agency reconstruction: stray content is
 * judged where it is written, not where a browser
 * would move it. <template> contents and <noscript>
 * contents are audited as markup, as in the earlier
 * audits, although template contents are inert until
 * cloned; a fragment root directly inside <template>
 * (a <tr> or <td> awaiting clone into a table) is
 * exempt from the parent rules, since a fragment has
 * no parent context. Header association is the
 * scope/headers model only; whether the associated
 * header text is meaningful is not judged. Same-model tooling is not
 * independent verification; integration is not
 * intelligence; no rating claim follows.
 *
 * Usage:
 *   node tools/table-semantics-audit.js
 *     [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/table-semantics-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");
const { KNOWN_ROLES } =
  require("./aria-semantics-audit.js");

const RULES = [
  "table-unnamed", "caption-invalid",
  "cell-parent-invalid", "row-parent-invalid",
  "section-parent-invalid", "table-child-invalid",
  "section-order", "section-count", "section-empty",
  "colgroup-invalid", "table-no-rows", "row-no-cells",
  "table-no-headers", "header-scope-missing",
  "header-scope-invalid", "header-cell-empty",
  "header-abbr-empty", "span-invalid",
  "headers-reference-invalid", "duplicate-id-in-table",
  "layout-role-incoherent", "row-width-inconsistent",
  "cell-header-unassociated", "aria-grid-mismatch",
  "sort-state-incoherent",
];

const SCOPE_VALUES = new Set(
  ["row", "col", "rowgroup", "colgroup"]);
const SECTION_TAGS = new Set(["thead", "tbody", "tfoot"]);
/* Content models judged by table-child-invalid.
 * script/template are allowed in each, as in HTML. */
const CHILD_MODELS = {
  table: new Set(["caption", "colgroup", "thead",
    "tbody", "tfoot", "tr", "script", "template"]),
  thead: new Set(["tr", "script", "template"]),
  tbody: new Set(["tr", "script", "template"]),
  tfoot: new Set(["tr", "script", "template"]),
  tr: new Set(["td", "th", "script", "template"]),
  colgroup: new Set(["col", "script", "template"]),
};
/* Elements whose parent the parent rules judge; they
 * are never also table-child-invalid. */
const PARENT_JUDGED = new Set(["td", "th", "tr",
  "thead", "tbody", "tfoot", "colgroup", "col",
  "caption"]);
/* Order ranks for a table's direct children; caption
 * placement is caption-invalid, script/template are
 * order-neutral. */
const ORDER_RANK = {
  colgroup: 1, thead: 2, tbody: 3, tr: 3, tfoot: 4,
};
const SPAN_LIMITS = { colspan: 1000, rowspan: 65534,
  span: 1000 };

/* Exact known-legacy counts, keyed by repo-relative
 * page path; see header. Marker-scoped like A124/A126:
 * a pin binds only a page carrying the marker markup,
 * so synthetic shell pages at the same path do not
 * trip a stale-pin finding, and a markerless page is
 * judged unpinned. */
const KNOWN_LEGACY = {
  "site/disclosure.html": {
    "table-unnamed": 1, "header-scope-missing": 7 },
};
const KNOWN_LEGACY_MARKERS = {
  "site/disclosure.html":
    /<table\b[^>]*\bclass\s*=\s*(?:"[^"]*\bt-table\b[^"]*"|'[^']*\bt-table\b[^']*')/,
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
 * contract as A87/A100/A122/A124/A126). Values are
 * entity-decoded but never echoed. */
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
/* Positive-integer span within its clamping limit, or
 * null. Surrounding whitespace is trimmed, as in
 * browsers' integer parsing; a sign or fraction is
 * not a positive integer here. */
function parseSpan(value, limit) {
  const text = String(value ?? "").trim();
  if (!/^[0-9]+$/.test(text)) return null;
  const n = parseInt(text, 10);
  return n >= 1 && n <= limit ? n : null;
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
    elements: 0, tables: 0, dataTables: 0,
    layoutTables: 0, captions: 0, sections: 0,
    rows: 0, cells: 0, headerCells: 0, colgroups: 0,
    cols: 0, headersReferences: 0, scopeAttributes: 0,
    spanAttributes: 0, foreignElements: 0,
    customElements: 0,
  };
  const elements = [];
  const ids = new Map(); /* id -> first element index */

  /* Stack entries mirror elements (plus foreign
   * roots): {tag, foreign, index}. An HTML end tag
   * never reaches past a foreign root it does not
   * name (A122/A124/A126 contract). */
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
  /* Implied end tags for table elements (HTML
   * optional-close rules): a cell start closes an open
   * cell, a row start closes cell and row, a section
   * or caption/colgroup start closes cell, row, and
   * section. The search stops at the nearest table so
   * a nested table's rows never close the outer
   * table's cell. */
  const impliedClose = (tags, boundaries) => {
    let cut = -1;
    for (let i = stack.length - 1; i >= 0; i--) {
      const entry = stack[i];
      if (entry.foreign || boundaries.has(entry.tag))
        break;
      if (tags.has(entry.tag)) cut = i;
    }
    if (cut !== -1) stack.length = cut;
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
    if (tag === "td" || tag === "th")
      impliedClose(new Set(["td", "th"]),
        new Set(["tr", "table", "thead", "tbody",
          "tfoot", "caption", "colgroup", "template"]));
    else if (tag === "tr")
      impliedClose(new Set(["td", "th", "tr"]),
        new Set(["table", "thead", "tbody", "tfoot",
          "caption", "colgroup", "template"]));
    else if (SECTION_TAGS.has(tag) || tag === "caption" ||
        tag === "colgroup")
      impliedClose(new Set(["td", "th", "tr", "thead",
        "tbody", "tfoot", "caption", "colgroup"]),
        new Set(["table", "template"]));
    counts.elements += 1;
    const attrs = parseAttrs(inner || "");
    const parent = parentEntry();
    const custom = tag.includes("-");
    if (custom) counts.customElements += 1;
    const element = {
      tag, attrs, custom, text: "", imgAlt: false,
      parent: parent ? parent.index : -1,
      children: [],
      role: effectiveRole(attrs),
    };
    const index = elements.length;
    elements.push(element);
    if (parent) elements[parent.index].children.push(index);
    const id = attrs.get("id");
    if (id && !ids.has(id)) ids.set(id, index);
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
  /* Nearest ancestor table index, the element itself
   * included when it is a table; -1 outside any
   * table. This is the table scope throughout. */
  const tableScope = elements.map((el, index) => {
    let at = index;
    while (at !== -1) {
      if (elements[at].tag === "table") return at;
      at = elements[at].parent;
    }
    return -1;
  });
  const isLayout = (tableIndex) => {
    const role = elements[tableIndex].role;
    return role === "presentation" || role === "none";
  };
  const hasText = (el) =>
    nonEmpty(el.text) || el.imgAlt;

  /* Inventory. */
  const tables = [];
  elements.forEach((el, index) => {
    switch (el.tag) {
      case "table":
        counts.tables += 1;
        tables.push(index);
        if (isLayout(index)) counts.layoutTables += 1;
        else counts.dataTables += 1;
        break;
      case "caption": counts.captions += 1; break;
      case "thead": case "tbody": case "tfoot":
        counts.sections += 1; break;
      case "tr": counts.rows += 1; break;
      case "td": counts.cells += 1; break;
      case "th":
        counts.cells += 1;
        counts.headerCells += 1;
        break;
      case "colgroup": counts.colgroups += 1; break;
      case "col": counts.cols += 1; break;
    }
    if (el.tag === "th" && el.attrs.has("scope"))
      counts.scopeAttributes += 1;
    for (const name of ["colspan", "rowspan", "span"])
      if ((el.tag === "td" || el.tag === "th" ||
          el.tag === "col" || el.tag === "colgroup") &&
          el.attrs.has(name) &&
          ((name === "span") ===
            (el.tag === "col" || el.tag === "colgroup")))
        counts.spanAttributes += 1;
  });

  /* Parent and content-model rules. A fragment root
   * directly inside <template> has no parent context
   * and is exempt from the parent rules. */
  elements.forEach((el) => {
    const parent = parentTag(el);
    if (parent === "template") return;
    if ((el.tag === "td" || el.tag === "th") &&
        parent !== "tr")
      bump("cell-parent-invalid");
    if (el.tag === "tr" && parent !== "table" &&
        !SECTION_TAGS.has(parent))
      bump("row-parent-invalid");
    if ((SECTION_TAGS.has(el.tag) ||
        el.tag === "colgroup") && parent !== "table")
      bump("section-parent-invalid");
    if (el.tag === "col" && parent !== "colgroup")
      bump("section-parent-invalid");
    const model = CHILD_MODELS[parent];
    if (model && !model.has(el.tag) &&
        !PARENT_JUDGED.has(el.tag))
      bump("table-child-invalid");
  });

  /* Caption rules. */
  const captionsByTable = new Map();
  elements.forEach((el, index) => {
    if (el.tag !== "caption") return;
    if (parentTag(el) === "template") return;
    if (parentTag(el) !== "table") {
      bump("caption-invalid");
      return;
    }
    const table = el.parent;
    const seen = (captionsByTable.get(table) || 0) + 1;
    captionsByTable.set(table, seen);
    /* A caption beyond the first counts once for the
     * excess; it is not also counted for not being
     * first, which the excess already implies. */
    if (seen > 1) bump("caption-invalid");
    else if (elements[table].children[0] !== index)
      bump("caption-invalid");
    if (!hasText(el)) bump("caption-invalid");
  });

  /* Per-table structure: order, counts, emptiness,
   * naming, headers, layout coherence, sort state. */
  const rowsByTable = new Map();
  const cellsByTable = new Map();
  elements.forEach((el, index) => {
    const scope = tableScope[index];
    if (scope === -1) return;
    if (el.tag === "tr" &&
        (parentTag(el) === "table" ||
          SECTION_TAGS.has(parentTag(el)))) {
      if (!rowsByTable.has(scope))
        rowsByTable.set(scope, []);
      rowsByTable.get(scope).push(index);
    }
    if ((el.tag === "td" || el.tag === "th") &&
        parentTag(el) === "tr") {
      if (!cellsByTable.has(scope))
        cellsByTable.set(scope, []);
      cellsByTable.get(scope).push(index);
    }
  });

  for (const tableIndex of tables) {
    const table = elements[tableIndex];
    const layout = isLayout(tableIndex);
    const rows = rowsByTable.get(tableIndex) || [];
    const cells = cellsByTable.get(tableIndex) || [];
    const headerCells = cells.filter(
      (i) => elements[i].tag === "th");
    const dataCells = cells.filter(
      (i) => elements[i].tag === "td");

    /* Section order and count over direct children. */
    let maxRank = 0;
    let theads = 0, tfoots = 0;
    for (const child of table.children) {
      const tag = elements[child].tag;
      if (tag === "thead") {
        theads += 1;
        if (theads > 1) bump("section-count");
      }
      if (tag === "tfoot") {
        tfoots += 1;
        if (tfoots > 1) bump("section-count");
      }
      const rank = ORDER_RANK[tag];
      if (rank === undefined) continue;
      if (rank < maxRank) bump("section-order");
      else maxRank = rank;
    }

    if (rows.length === 0) bump("table-no-rows");
    if (!layout && dataCells.length > 0 &&
        headerCells.length === 0)
      bump("table-no-headers");

    /* Accessible name (data tables only; a name on a
     * layout table is layout-role-incoherent). */
    if (!layout) {
      const caption = table.children
        .map((i) => elements[i])
        .find((el) => el.tag === "caption");
      const labelledby = (table.attrs
        .get("aria-labelledby") || "")
        .trim().split(/\s+/).filter(Boolean);
      const named =
        (caption && hasText(caption)) ||
        nonEmpty(table.attrs.get("aria-label")) ||
        (labelledby.length > 0 &&
          labelledby.every((ref) => ids.has(ref)) &&
          labelledby.some((ref) =>
            hasText(elements[ids.get(ref)])));
      if (!named) bump("table-unnamed");
    } else {
      const scoped = elements.some((el, index) =>
        tableScope[index] === tableIndex &&
        index !== tableIndex &&
        (el.tag === "caption" || el.tag === "th" ||
          el.attrs.has("scope") ||
          el.attrs.has("headers")));
      if (scoped ||
          nonEmpty(table.attrs.get("aria-label")) ||
          nonEmpty(table.attrs.get("aria-labelledby")))
        bump("layout-role-incoherent");
    }

    /* Sort state: one sorted column per table. */
    const sorted = headerCells.filter((i) => {
      const value = normToken(
        elements[i].attrs.get("aria-sort"));
      return value !== "" && value !== "none";
    });
    if (sorted.length > 1)
      bump("sort-state-incoherent", sorted.length - 1);
  }

  /* Section and colgroup emptiness, row emptiness. */
  elements.forEach((el) => {
    if (SECTION_TAGS.has(el.tag) &&
        !el.children.some(
          (i) => elements[i].tag === "tr"))
      bump("section-empty");
    if (el.tag === "colgroup") {
      const cols = el.children.filter(
        (i) => elements[i].tag === "col").length;
      if ((cols === 0 && !el.attrs.has("span")) ||
          (cols > 0 && el.attrs.has("span")))
        bump("colgroup-invalid");
    }
    if (el.tag === "tr" &&
        !el.children.some((i) =>
          elements[i].tag === "td" ||
          elements[i].tag === "th"))
      bump("row-no-cells");
  });

  /* Header-cell rules. */
  elements.forEach((el, index) => {
    if (el.tag !== "th") return;
    const scope = tableScope[index];
    const inDataTable = scope !== -1 && !isLayout(scope);
    if (el.attrs.has("scope")) {
      if (!SCOPE_VALUES.has(normToken(el.attrs.get("scope"))))
        bump("header-scope-invalid");
    } else if (inDataTable) {
      bump("header-scope-missing");
    }
    if (!hasText(el) &&
        !nonEmpty(el.attrs.get("aria-label")))
      bump("header-cell-empty");
    if (el.attrs.has("abbr") &&
        !nonEmpty(el.attrs.get("abbr")))
      bump("header-abbr-empty");
  });

  /* Span values. */
  elements.forEach((el) => {
    const names = el.tag === "td" || el.tag === "th"
      ? ["colspan", "rowspan"]
      : el.tag === "col" || el.tag === "colgroup"
        ? ["span"] : [];
    for (const name of names)
      if (el.attrs.has(name) &&
          parseSpan(el.attrs.get(name),
            SPAN_LIMITS[name]) === null)
        bump("span-invalid");
  });
  const nativeSpan = (el, name) =>
    el.attrs.has(name)
      ? parseSpan(el.attrs.get(name), SPAN_LIMITS[name])
      : 1;

  /* headers references. */
  elements.forEach((el, index) => {
    if ((el.tag !== "td" && el.tag !== "th") ||
        !el.attrs.has("headers"))
      return;
    const tokens = el.attrs.get("headers").trim()
      .split(/\s+/).filter(Boolean);
    counts.headersReferences += tokens.length;
    if (tokens.length === 0) {
      bump("headers-reference-invalid");
      return;
    }
    const seen = new Set();
    for (const token of tokens) {
      if (seen.has(token)) {
        bump("headers-reference-invalid");
        continue;
      }
      seen.add(token);
      const target = ids.get(token);
      if (target === undefined || target === index ||
          elements[target].tag !== "th" ||
          tableScope[target] !== tableScope[index] ||
          tableScope[index] === -1)
        bump("headers-reference-invalid");
    }
  });

  /* Duplicate ids within one table scope. */
  const idsByTable = new Map();
  elements.forEach((el, index) => {
    const scope = tableScope[index];
    const id = el.attrs.get("id");
    if (scope === -1 || !id) return;
    if (!idsByTable.has(scope))
      idsByTable.set(scope, new Map());
    const seen = idsByTable.get(scope);
    const count = (seen.get(id) || 0) + 1;
    seen.set(id, count);
    if (count > 1) bump("duplicate-id-in-table");
  });

  /* Presentation role on table structure inside a
   * data table (the table element itself is judged
   * by the layout-table branch above). */
  elements.forEach((el, index) => {
    if (!["thead", "tbody", "tfoot", "tr", "td", "th",
      "caption", "colgroup"].includes(el.tag))
      return;
    if (el.role !== "presentation" && el.role !== "none")
      return;
    const scope = tableScope[index];
    if (scope !== -1 && !isLayout(scope))
      bump("layout-role-incoherent");
  });

  /* Grid placement, width, header association, and
   * aria grid coherence, per table. */
  for (const tableIndex of tables) {
    const table = elements[tableIndex];
    const layout = isLayout(tableIndex);
    const rows = rowsByTable.get(tableIndex) || [];
    const occupied = new Set();
    const placed = new Map(); /* cell -> {row, col,
      colspan, rowspan} */
    const rowWidths = rows.map(() => 0);
    rows.forEach((rowIndex, row) => {
      let col = 0;
      for (const cellIndex of elements[rowIndex].children) {
        const cell = elements[cellIndex];
        if (cell.tag !== "td" && cell.tag !== "th")
          continue;
        while (occupied.has(row + "," + col)) col += 1;
        const colspan = nativeSpan(cell, "colspan") ?? 1;
        const rowspan = nativeSpan(cell, "rowspan") ?? 1;
        placed.set(cellIndex,
          { row, col, colspan, rowspan });
        for (let r = row; r < row + rowspan; r++)
          for (let c = col; c < col + colspan; c++)
            occupied.add(r + "," + c);
        col += colspan;
      }
    });
    for (const key of occupied) {
      const [r, c] = key.split(",").map(Number);
      if (r < rows.length)
        rowWidths[r] = Math.max(rowWidths[r], c + 1);
    }
    const gridWidth = Math.max(0, ...rowWidths);
    rows.forEach((rowIndex, row) => {
      const hasCells = elements[rowIndex].children.some(
        (i) => elements[i].tag === "td" ||
          elements[i].tag === "th");
      if (hasCells && rowWidths[row] !== gridWidth)
        bump("row-width-inconsistent");
    });

    /* Header association for data cells. */
    const cells = cellsByTable.get(tableIndex) || [];
    const headerCells = cells.filter(
      (i) => elements[i].tag === "th" && placed.has(i));
    if (!layout && headerCells.length > 0) {
      for (const cellIndex of cells) {
        const cell = elements[cellIndex];
        if (cell.tag !== "td" || !placed.has(cellIndex))
          continue;
        const at = placed.get(cellIndex);
        const tokens = (cell.attrs.get("headers") || "")
          .trim().split(/\s+/).filter(Boolean);
        const byReference = tokens.some((token) => {
          const target = ids.get(token);
          return target !== undefined &&
            elements[target].tag === "th" &&
            tableScope[target] === tableScope[cellIndex];
        });
        if (byReference) continue;
        const covered = headerCells.some((h) => {
          const header = elements[h];
          const hat = placed.get(h);
          const scope = normToken(header.attrs.get("scope"));
          const overlap = hat.col < at.col + at.colspan &&
            at.col < hat.col + hat.colspan;
          const columnHeader = overlap && hat.row < at.row &&
            (scope === "col" || scope === "colgroup" ||
              (scope !== "row" && scope !== "rowgroup" &&
                parentTag(elements[rows[hat.row]]) ===
                  "thead"));
          const rowHeader = hat.row === at.row &&
            hat.col + hat.colspan <= at.col &&
            (scope === "row" || scope === "rowgroup" ||
              (scope !== "col" && scope !== "colgroup" &&
                hat.col === 0));
          return columnHeader || rowHeader;
        });
        if (!covered) bump("cell-header-unassociated");
      }
    }

    /* Aria grid coherence. */
    const ariaInt = (el, name) => el.attrs.has(name)
      ? parseAriaInt(el.attrs.get(name)) : undefined;
    const rowcount = ariaInt(table, "aria-rowcount");
    if (rowcount !== undefined && rowcount !== null &&
        rowcount !== -1 && rowcount !== rows.length)
      bump("aria-grid-mismatch");
    const colcount = ariaInt(table, "aria-colcount");
    if (colcount !== undefined && colcount !== null &&
        colcount !== -1 && colcount !== gridWidth)
      bump("aria-grid-mismatch");
    rows.forEach((rowIndex, row) => {
      const rowindex = ariaInt(elements[rowIndex],
        "aria-rowindex");
      if (rowindex !== undefined && rowindex !== null &&
          rowindex >= 1 && rowindex !== row + 1)
        bump("aria-grid-mismatch");
    });
    for (const [cellIndex, at] of placed) {
      const cell = elements[cellIndex];
      const checks = [
        ["aria-rowindex", at.row + 1],
        ["aria-colindex", at.col + 1],
        ["aria-colspan", nativeSpan(cell, "colspan")],
        ["aria-rowspan", nativeSpan(cell, "rowspan")],
      ];
      for (const [name, expected] of checks) {
        const value = ariaInt(cell, name);
        if (value !== undefined && value !== null &&
            value >= 1 && expected !== null &&
            value !== expected)
          bump("aria-grid-mismatch");
      }
    }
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
 * contract as A124/A126. */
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
  return "table-semantics/" + finding.rule + ": " +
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
    tbPages: 0, tbElements: 0, tbTables: 0,
    tbDataTables: 0, tbLayoutTables: 0, tbCaptions: 0,
    tbSections: 0, tbRows: 0, tbCells: 0,
    tbHeaderCells: 0, tbColgroups: 0, tbCols: 0,
    tbHeadersReferences: 0, tbScopeAttributes: 0,
    tbSpanAttributes: 0, tbForeignElements: 0,
    tbCustomElements: 0, tbKnownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.tbPages = files.length;
  if (files.length === 0)
    findings.push({ check: "table-semantics",
      path: "site",
      detail: "table-semantics/inventory: " +
        "1 occurrence(s)" });
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep)
        .join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "table-semantics",
        path: rel,
        detail: "table-semantics/inventory: " +
          "1 occurrence(s)" });
      continue;
    }
    const { counts, violations } = auditPage(html);
    summary.tbElements += counts.elements;
    summary.tbTables += counts.tables;
    summary.tbDataTables += counts.dataTables;
    summary.tbLayoutTables += counts.layoutTables;
    summary.tbCaptions += counts.captions;
    summary.tbSections += counts.sections;
    summary.tbRows += counts.rows;
    summary.tbCells += counts.cells;
    summary.tbHeaderCells += counts.headerCells;
    summary.tbColgroups += counts.colgroups;
    summary.tbCols += counts.cols;
    summary.tbHeadersReferences +=
      counts.headersReferences;
    summary.tbScopeAttributes += counts.scopeAttributes;
    summary.tbSpanAttributes += counts.spanAttributes;
    summary.tbForeignElements += counts.foreignElements;
    summary.tbCustomElements += counts.customElements;
    const applied = applyKnownLegacy(rel, violations,
      html);
    summary.tbKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "table-semantics",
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
        "tools/table-semantics-audit.js " +
        "[--root DIR] [--json]");
      return 0;
    } else {
      console.error("table-semantics-audit: " +
        "unknown argument: " + argv[i]);
      console.error("Usage: node " +
        "tools/table-semantics-audit.js " +
        "[--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("table-semantics-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  html pages: " + s.tbPages +
      "; elements: " + s.tbElements +
      "; tables: " + s.tbTables +
      " (" + s.tbDataTables + " data, " +
      s.tbLayoutTables + " layout)" +
      "; captions: " + s.tbCaptions +
      "; sections: " + s.tbSections +
      "; rows: " + s.tbRows +
      "; cells: " + s.tbCells +
      " (" + s.tbHeaderCells + " header)" +
      "; colgroups: " + s.tbColgroups +
      "; cols: " + s.tbCols +
      "; headers references: " +
      s.tbHeadersReferences +
      "; scope attributes: " + s.tbScopeAttributes +
      "; span attributes: " + s.tbSpanAttributes +
      "; foreign elements skipped: " +
      s.tbForeignElements +
      "; custom elements: " + s.tbCustomElements);
    console.log("  known-legacy pinned occurrences: " +
      s.tbKnownLegacy);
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
  SCOPE_VALUES,
};
