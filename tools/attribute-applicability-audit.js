"use strict";
/* ApexVoidX A124: attribute-applicability audit over
 * site/ HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the
 * `attribute-applicability` check and runnable
 * standalone, the same integration shape as the
 * A87/A100/A122 audits. Fail-closed: every rule below
 * produces a named finding with a count; findings carry
 * page path + rule name + counts only, never attribute
 * values or page content (a value could carry
 * anything).
 *
 * Background: A122 judged form-control semantics and
 * explicitly left general attribute applicability out
 * of scope, noting autocomplete="off" on five <button>
 * elements and one <pre> on the intelligence page,
 * where browsers ignore it. That is the defect class
 * here: an attribute a browser ignores on that element
 * (or, for <input>, in that type state) silently does
 * nothing, so the author's intent — autofill off, a
 * constraint, a link target, a checked/selected
 * default — is not in effect while the markup reads as
 * if it were. No earlier audit judged it: A87 owns
 * accessible naming, A100 tag structure, A86 dangerous
 * href/src schemes, A110 script loading, A122 control
 * semantics and attribute *values* on the elements
 * where they apply, and the release gate bans inline
 * on* handlers. A124 owns whether the attribute
 * applies at all.
 *
 * Rules: one `<attribute>-inapplicable` rule per
 * element-specific attribute in the applicability
 * table below (the table is the rule list; see
 * ATTRIBUTE_RULES), plus:
 *   unknown-attribute
 *                      an attribute that is neither a
 *                      known global attribute, nor
 *                      data- or aria- prefixed, nor an
 *                      on* handler
 *                      (the gate's inline-handler check
 *                      owns those), nor in the
 *                      applicability table, on a
 *                      non-custom element. Browsers
 *                      ignore it; a new legitimate
 *                      attribute fails closed here until
 *                      it is classified in the table or
 *                      the global list, the same shape
 *                      as A104's unknown-JSON rule.
 *                      Obsolete presentational
 *                      attributes (align, bgcolor,
 *                      border, ...) land here.
 *
 * The table encodes HTML-spec applicability from
 * knowledge, no fetching: e.g. autocomplete only on
 * form/input/select/textarea; href only on
 * a/area/base/link; src only on audio/embed/iframe/
 * img/input/script/source/track/video; alt only on
 * area/img/input; for only on label/output;
 * colspan/rowspan only on td/th; selected only on
 * option; open only on details/dialog; scope only on
 * th. Where applicability depends on the input type
 * state, the table narrows further: checked only
 * checkbox/radio; src/alt/width/height/usemap on
 * input only in the image state; accept/capture only
 * file; multiple only email/file (and select);
 * pattern/minlength/maxlength/size only the text-like
 * states (text/search/url/tel/email/password);
 * placeholder those plus number (and textarea);
 * min/max/step only date/month/week/time/
 * datetime-local/number/range (min/max also meter,
 * max also progress); readonly the text-like, date-
 * family and number states (and textarea); required
 * those plus checkbox/radio/file (and select/
 * textarea) — not hidden/range/color/button states,
 * which cannot be missing a value; list the states
 * with a datalist suggestion list (not hidden/
 * password/checkbox/radio/file/button states);
 * formaction/formenctype/formmethod/formnovalidate/
 * formtarget only button and submit/image inputs;
 * popovertarget/popovertargetaction only button and
 * button/reset/submit/image inputs; dirname only
 * text/search inputs and textarea. An absent or
 * unknown input type is the text state, as in
 * browsers (A122 flags the unknown type itself), so
 * applicability is judged against the effective
 * state. autofocus also applies to any element with
 * contenteditable not set to "false".
 *
 * Not judged, by design: global attributes (class,
 * id, lang, dir, hidden, tabindex, title, style,
 * contenteditable, draggable, inert, popover, slot,
 * part, accesskey, autocapitalize, inputmode,
 * enterkeyhint, spellcheck, translate, microdata
 * itemscope/itemtype/itemid/itemprop/itemref, RDFa
 * about/property/resource/datatype/typeof/vocab/
 * prefix, role, is, exportparts, writingsuggestions,
 * autocorrect, virtualkeyboardpolicy), data-*
 * (author-defined), aria-* (A87 owns the naming
 * routes it checks; aria applicability semantics are
 * a separate surface), and on* handlers (gate-owned,
 * counted here only). Attributes on custom elements
 * (tag name containing "-") are counted, not judged:
 * they may be component properties. SVG/MathML
 * foreign content is skipped, as in A87/A100/A122,
 * so SVG attributes (viewBox, d, fill, ...) are out
 * of scope.
 *
 * Known-legacy pins: measured on the b5af5f3 tree
 * (21 pages), the only inapplicable attributes are
 * the six A122-noted autocomplete cases on
 * site/intelligence/index.html (five <button>, one
 * <pre>), pinned exactly below. They are not changed
 * here: zero site/ bytes change, and removing them is
 * an owner cleanup with its CACHE_VERSION bump. Pin
 * shrinkage (the cleanup landing without a pin
 * update), growth, or any new class is a finding,
 * never re-pinned to pass. The pin is marker-scoped
 * to the human-audit panel markup it lives in, so a
 * synthetic shell page at the same path does not trip
 * a stale-pin finding, while the real panel page
 * changing count still does; a markerless page at
 * that path is judged unpinned. The seven compiled
 * legacy pages are clean under these rules; any defect
 * appearing there later is a new-class finding, never
 * hand-edited around.
 *
 * Limits: static markup only, a hand-rolled tokenizer
 * in the A87/A100/A122 shape, not a spec-complete
 * parser. The applicability table is a defensible
 * local subset of the HTML attribute index, not the
 * index itself: an attribute absent from both the
 * table and the global list fails closed as unknown
 * until classified, and a table entry could in
 * principle be narrower than a future spec addition.
 * No DOM is built, so JS-set attributes, custom-
 * element property semantics, shadow DOM, and
 * runtime/physical-device behaviour (owner item A8)
 * are invisible and unproven. <template> contents and
 * <noscript> contents are audited as markup, as in
 * A87/A100/A122, although template contents are inert
 * until cloned. Attribute values are never judged
 * here (A122 and friends own values where they
 * apply). Same-model tooling is not independent
 * verification; integration is not intelligence; no
 * rating claim follows.
 *
 * Usage:
 *   node tools/attribute-applicability-audit.js
 *     [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/attribute-applicability-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");

const TEXT_LIKE = ["text", "search", "url", "tel",
  "email", "password"];
const DATE_FAMILY = ["date", "month", "week", "time",
  "datetime-local"];
const RANGE_LIKE = [...DATE_FAMILY, "number", "range"];
const SUBMITTER = ["submit", "image"];

/* Applicability table: attribute -> elements it
 * applies to, narrowed by input type state where the
 * spec narrows it. `inputTypes: null` means every
 * input state. The rule for an attribute is
 * "<attribute>-inapplicable". */
const APPLICABILITY = {
  "accept": { tags: ["input"], inputTypes: ["file"] },
  "accept-charset": { tags: ["form"] },
  "action": { tags: ["form"] },
  "allow": { tags: ["iframe"] },
  "allowfullscreen": { tags: ["iframe"] },
  "alt": { tags: ["area", "img", "input"],
    inputTypes: ["image"] },
  "as": { tags: ["link"] },
  "async": { tags: ["script"] },
  "autocomplete": { tags: ["form", "input", "select",
    "textarea"] },
  "autofocus": { tags: ["button", "input", "select",
    "textarea"] },
  "autoplay": { tags: ["audio", "video"] },
  "blocking": { tags: ["link", "script", "style"] },
  "capture": { tags: ["input"], inputTypes: ["file"] },
  "charset": { tags: ["meta"] },
  "checked": { tags: ["input"],
    inputTypes: ["checkbox", "radio"] },
  "cite": { tags: ["blockquote", "del", "ins", "q"] },
  "color": { tags: ["link"] },
  "cols": { tags: ["textarea"] },
  "colspan": { tags: ["td", "th"] },
  "command": { tags: ["button"] },
  "commandfor": { tags: ["button"] },
  "content": { tags: ["meta"] },
  "controls": { tags: ["audio", "video"] },
  "coords": { tags: ["area"] },
  "credentialless": { tags: ["iframe"] },
  "crossorigin": { tags: ["audio", "img", "link",
    "script", "video"] },
  "data": { tags: ["object"] },
  "datetime": { tags: ["del", "ins", "time"] },
  "decoding": { tags: ["img"] },
  "default": { tags: ["track"] },
  "defer": { tags: ["script"] },
  "dirname": { tags: ["input", "textarea"],
    inputTypes: ["text", "search"] },
  "disabled": { tags: ["button", "fieldset", "input",
    "link", "optgroup", "option", "select",
    "textarea"] },
  "download": { tags: ["a", "area"] },
  "enctype": { tags: ["form"] },
  "fetchpriority": { tags: ["img", "link", "script"] },
  "for": { tags: ["label", "output"] },
  "form": { tags: ["button", "fieldset", "input",
    "object", "output", "select", "textarea"] },
  "formaction": { tags: ["button", "input"],
    inputTypes: SUBMITTER },
  "formenctype": { tags: ["button", "input"],
    inputTypes: SUBMITTER },
  "formmethod": { tags: ["button", "input"],
    inputTypes: SUBMITTER },
  "formnovalidate": { tags: ["button", "input"],
    inputTypes: SUBMITTER },
  "formtarget": { tags: ["button", "input"],
    inputTypes: SUBMITTER },
  "headers": { tags: ["td", "th"] },
  "height": { tags: ["canvas", "embed", "iframe",
    "img", "input", "object", "source", "video"],
    inputTypes: ["image"] },
  "high": { tags: ["meter"] },
  "href": { tags: ["a", "area", "base", "link"] },
  "hreflang": { tags: ["a", "area", "link"] },
  "http-equiv": { tags: ["meta"] },
  "imagesizes": { tags: ["link"] },
  "imagesrcset": { tags: ["link"] },
  "integrity": { tags: ["link", "script"] },
  "ismap": { tags: ["img"] },
  "kind": { tags: ["track"] },
  "label": { tags: ["optgroup", "option", "track"] },
  "list": { tags: ["input"],
    inputTypes: [...TEXT_LIKE.slice(0, 5), ...DATE_FAMILY,
      "number", "range", "color"] },
  "loading": { tags: ["iframe", "img"] },
  "loop": { tags: ["audio", "video"] },
  "low": { tags: ["meter"] },
  "manifest": { tags: ["html"] },
  "max": { tags: ["input", "meter", "progress"],
    inputTypes: RANGE_LIKE },
  "maxlength": { tags: ["input", "textarea"],
    inputTypes: TEXT_LIKE },
  "media": { tags: ["a", "area", "link", "meta",
    "source", "style"] },
  "method": { tags: ["form"] },
  "min": { tags: ["input", "meter"],
    inputTypes: RANGE_LIKE },
  "minlength": { tags: ["input", "textarea"],
    inputTypes: TEXT_LIKE },
  "multiple": { tags: ["input", "select"],
    inputTypes: ["email", "file"] },
  "muted": { tags: ["audio", "video"] },
  "name": { tags: ["button", "details", "fieldset",
    "form", "iframe", "input", "map", "meta", "object",
    "output", "select", "slot", "textarea"] },
  "nomodule": { tags: ["script"] },
  "nonce": { tags: ["link", "script", "style"] },
  "novalidate": { tags: ["form"] },
  "open": { tags: ["details", "dialog"] },
  "optimum": { tags: ["meter"] },
  "pattern": { tags: ["input"], inputTypes: TEXT_LIKE },
  "ping": { tags: ["a", "area"] },
  "placeholder": { tags: ["input", "textarea"],
    inputTypes: [...TEXT_LIKE, "number"] },
  "playsinline": { tags: ["video"] },
  "popovertarget": { tags: ["button", "input"],
    inputTypes: ["button", "reset", ...SUBMITTER] },
  "popovertargetaction": { tags: ["button", "input"],
    inputTypes: ["button", "reset", ...SUBMITTER] },
  "poster": { tags: ["video"] },
  "preload": { tags: ["audio", "video"] },
  "readonly": { tags: ["input", "textarea"],
    inputTypes: [...TEXT_LIKE, ...DATE_FAMILY,
      "number"] },
  "referrerpolicy": { tags: ["a", "area", "iframe",
    "img", "link", "script"] },
  "rel": { tags: ["a", "area", "form", "link"] },
  "required": { tags: ["input", "select", "textarea"],
    inputTypes: [...TEXT_LIKE, ...DATE_FAMILY, "number",
      "checkbox", "radio", "file"] },
  "reversed": { tags: ["ol"] },
  "rows": { tags: ["textarea"] },
  "rowspan": { tags: ["td", "th"] },
  "sandbox": { tags: ["iframe"] },
  "scope": { tags: ["th"] },
  "selected": { tags: ["option"] },
  "shadowrootclonable": { tags: ["template"] },
  "shadowrootdelegatesfocus": { tags: ["template"] },
  "shadowrootmode": { tags: ["template"] },
  "shadowrootserializable": { tags: ["template"] },
  "shape": { tags: ["area"] },
  "size": { tags: ["input", "select"],
    inputTypes: TEXT_LIKE },
  "sizes": { tags: ["img", "link", "source"] },
  "span": { tags: ["col", "colgroup"] },
  "src": { tags: ["audio", "embed", "iframe", "img",
    "input", "script", "source", "track", "video"],
    inputTypes: ["image"] },
  "srcdoc": { tags: ["iframe"] },
  "srclang": { tags: ["track"] },
  "srcset": { tags: ["img", "source"] },
  "start": { tags: ["ol"] },
  "step": { tags: ["input"], inputTypes: RANGE_LIKE },
  "target": { tags: ["a", "area", "base", "form"] },
  "type": { tags: ["a", "area", "button", "embed",
    "input", "link", "object", "ol", "script", "source",
    "style"] },
  "usemap": { tags: ["img", "input", "object"],
    inputTypes: ["image"] },
  "value": { tags: ["button", "data", "input", "li",
    "meter", "option", "progress"] },
  "width": { tags: ["canvas", "embed", "iframe", "img",
    "input", "object", "source", "video"],
    inputTypes: ["image"] },
  "wrap": { tags: ["textarea"] },
  "xmlns": { tags: ["html"] },
};

const ATTRIBUTE_RULES = Object.keys(APPLICABILITY)
  .sort()
  .map((attribute) => ({
    attribute,
    rule: attribute + "-inapplicable",
    tags: APPLICABILITY[attribute].tags,
    inputTypes: APPLICABILITY[attribute].inputTypes ||
      null,
  }));
const RULES = [...ATTRIBUTE_RULES.map((r) => r.rule),
  "unknown-attribute"];

/* Global attributes: applicable to every HTML element,
 * so never inapplicable. Includes the microdata and
 * RDFa global vocabularies the shipped pages use
 * (property on meta) and two widely shipped globals
 * (autocorrect, virtualkeyboardpolicy). */
const GLOBAL_ATTRIBUTES = new Set([
  "about", "accesskey", "autocapitalize", "autocorrect",
  "class", "contenteditable", "datatype", "dir",
  "draggable", "enterkeyhint", "exportparts", "hidden",
  "id", "inert", "inputmode", "is", "itemid",
  "itemprop", "itemref", "itemscope", "itemtype",
  "lang", "part", "popover", "prefix", "property",
  "resource", "role", "slot", "spellcheck", "style",
  "tabindex", "title", "translate", "typeof",
  "virtualkeyboardpolicy", "vocab",
  "writingsuggestions",
]);

/* Exact known-legacy counts, keyed by repo-relative
 * page path. The six A122-noted autocomplete cases
 * (five <button>, one <pre>); see header. The pin is
 * marker-scoped: it binds only a page carrying the
 * human-audit panel markup the defect lives in, so a
 * synthetic shell page at the same path (the release
 * fixtures build one) does not trip a stale-pin
 * finding, while cleanup on the real panel page —
 * marker present, count changed — still does. A page
 * at the pinned path without the marker is judged
 * unpinned, so the defect cannot hide there either. */
const KNOWN_LEGACY = {
  "site/intelligence/index.html": {
    "autocomplete-inapplicable": 6,
  },
};
const KNOWN_LEGACY_MARKERS = {
  "site/intelligence/index.html":
    /id\s*=\s*(?:"human-audit-output"|'human-audit-output'|human-audit-output(?=[\s>]))/,
};

const VOID_TAGS = new Set(["area", "base", "br", "col",
  "embed", "hr", "img", "input", "link", "meta", "param",
  "source", "track", "wbr"]);
const INPUT_TYPES = new Set([
  "hidden", "text", "search", "tel", "url", "email",
  "password", "date", "month", "week", "time",
  "datetime-local", "number", "range", "color",
  "checkbox", "radio", "file", "submit", "image",
  "reset", "button",
]);

const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'",
  nbsp: " ", colon: ":", Tab: "\t", NewLine: "\n",
};
function decodeEntities(value) {
  return value
    .replace(/&#(?:x([0-9a-fA-F]+)|([0-9]+));?/g, (m, hex, dec) => {
      const cp = parseInt(hex ?? dec, hex ? 16 : 10);
      if (!cp || cp > 0x10ffff) return "�";
      try { return String.fromCodePoint(cp); } catch { return "�"; }
    })
    .replace(/&([A-Za-z]+);/g, (m, name) =>
      Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, name)
        ? NAMED_ENTITIES[name] : m);
}
/* First attribute wins, as in browsers (same parsing
 * contract as A87/A100/A122). Values are entity-decoded
 * but never echoed; only the effective input type and
 * the contenteditable state are read from them. */
function parseAttrs(inner) {
  const attrs = new Map();
  const re = /([^\s"'`=<>\\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g;
  for (const m of inner.matchAll(re)) {
    const name = m[1].toLowerCase();
    if (!attrs.has(name))
      attrs.set(name, decodeEntities(m[2] ?? m[3] ?? m[4] ?? ""));
  }
  return attrs;
}
/* Strip comments and script/style bodies (keeping
 * opening tags) so JS/CSS strings cannot pose as
 * markup. */
function markup(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, "$1$2")
    .replace(/(<style\b[^>]*>)[\s\S]*?(<\/style>)/gi, "$1$2");
}
/* Effective input type state: absent or unknown type
 * is text, as in browsers. Enumerated values are ASCII
 * case-insensitive but not whitespace-trimmed. */
function effectiveInputType(attrs) {
  const raw = attrs.get("type");
  if (raw === undefined) return "text";
  const type = raw.toLowerCase();
  return INPUT_TYPES.has(type) ? type : "text";
}

function auditPage(html) {
  const body = markup(String(html));
  const defects = new Map(RULES.map((rule) => [rule, 0]));
  const bump = (rule) =>
    defects.set(rule, defects.get(rule) + 1);
  const counts = {
    elements: 0, attributes: 0, checkedAttributes: 0,
    globalAttributes: 0, dataAttributes: 0,
    ariaAttributes: 0, eventHandlerAttributes: 0,
    customElementAttributes: 0, foreignElements: 0,
    inapplicableAttributes: 0, unknownAttributes: 0,
  };
  const attributeNames = new Set();

  /* Ancestry stack for foreign-content skipping only:
   * {tag, foreign}. An HTML end tag never reaches past
   * a foreign root it does not name (same contract as
   * A122). */
  const stack = [];
  let rawTextTag = null; /* textarea/title content */
  const inForeign = () =>
    stack.length > 0 && stack[stack.length - 1].foreign;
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
    /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  for (const m of body.matchAll(tokenRe)) {
    const [, closing, rawTag, inner, selfClosing] = m;
    const tag = rawTag.toLowerCase();
    if (rawTextTag && !(closing && tag === rawTextTag))
      continue;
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
    const custom = tag.includes("-");
    const inputType = tag === "input"
      ? effectiveInputType(attrs) : null;
    const contentEditable = attrs.has("contenteditable") &&
      attrs.get("contenteditable").toLowerCase() !==
        "false";
    for (const name of attrs.keys()) {
      counts.attributes += 1;
      attributeNames.add(name);
      if (custom) {
        counts.customElementAttributes += 1;
        continue;
      }
      if (name.startsWith("data-")) {
        counts.dataAttributes += 1;
        continue;
      }
      if (name.startsWith("aria-")) {
        counts.ariaAttributes += 1;
        continue;
      }
      if (name.startsWith("on")) {
        /* Gate inline-handler check owns these. */
        counts.eventHandlerAttributes += 1;
        continue;
      }
      if (GLOBAL_ATTRIBUTES.has(name)) {
        counts.globalAttributes += 1;
        continue;
      }
      const spec = APPLICABILITY[name];
      if (!spec) {
        counts.unknownAttributes += 1;
        counts.inapplicableAttributes += 1;
        bump("unknown-attribute");
        continue;
      }
      counts.checkedAttributes += 1;
      const applicable = (spec.tags.includes(tag) &&
        (tag !== "input" || !spec.inputTypes ||
          spec.inputTypes.includes(inputType))) ||
        (name === "autofocus" && contentEditable);
      if (!applicable) {
        counts.inapplicableAttributes += 1;
        bump(name + "-inapplicable");
      }
    }
    if (!VOID_TAGS.has(tag) && !selfClosing) {
      stack.push({ tag, foreign: false });
      if (tag === "textarea" || tag === "title")
        rawTextTag = tag;
    }
  }

  const violations = RULES
    .filter((rule) => defects.get(rule) > 0)
    .map((rule) => ({ rule, count: defects.get(rule) }));
  return { counts, violations,
    attributeNames: [...attributeNames].sort() };
}

/* Split a page's violations into findings vs pinned
 * known-legacy. relPath is repo-relative ("site/...").
 * A pinned rule whose observed count differs from the
 * pin — including zero, i.e. the defect vanished and
 * the pin is stale — is a finding. Same contract as
 * the A87/A100/A122 audits, except a marker-scoped
 * pin (KNOWN_LEGACY_MARKERS) binds only a page whose
 * markup carries the marker; without it the page is
 * judged unpinned. */
function applyKnownLegacy(relPath, violations, html) {
  const marker = KNOWN_LEGACY_MARKERS[relPath];
  const pins = marker && html !== undefined &&
      !marker.test(html)
    ? {}
    : KNOWN_LEGACY[relPath] || {};
  const observed = new Map(violations.map((v) => [v.rule, v.count]));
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
  return "attribute-applicability/" + finding.rule +
    ": " + finding.count + " occurrence(s)" +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, " +
        "never re-pin to pass)"
      : "");
}

function walkHtml(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) =>
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkHtml(p));
    else if (e.isFile() && e.name.endsWith(".html")) out.push(p);
  }
  return out;
}

function auditTree(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    aaPages: 0, aaElements: 0, aaAttributes: 0,
    aaDistinctAttributes: 0, aaCheckedAttributes: 0,
    aaGlobalAttributes: 0, aaDataAttributes: 0,
    aaAriaAttributes: 0, aaEventHandlerAttributes: 0,
    aaCustomElementAttributes: 0, aaForeignElements: 0,
    aaInapplicableAttributes: 0, aaUnknownAttributes: 0,
    aaKnownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.aaPages = files.length;
  if (files.length === 0)
    findings.push({ check: "attribute-applicability",
      path: "site",
      detail: "attribute-applicability/inventory: " +
        "1 occurrence(s)" });
  const nameSet = new Set();
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep).join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "attribute-applicability",
        path: rel,
        detail: "attribute-applicability/inventory: " +
          "1 occurrence(s)" });
      continue;
    }
    const { counts, violations, attributeNames } =
      auditPage(html);
    for (const name of attributeNames) nameSet.add(name);
    summary.aaElements += counts.elements;
    summary.aaAttributes += counts.attributes;
    summary.aaCheckedAttributes +=
      counts.checkedAttributes;
    summary.aaGlobalAttributes += counts.globalAttributes;
    summary.aaDataAttributes += counts.dataAttributes;
    summary.aaAriaAttributes += counts.ariaAttributes;
    summary.aaEventHandlerAttributes +=
      counts.eventHandlerAttributes;
    summary.aaCustomElementAttributes +=
      counts.customElementAttributes;
    summary.aaForeignElements += counts.foreignElements;
    summary.aaInapplicableAttributes +=
      counts.inapplicableAttributes;
    summary.aaUnknownAttributes +=
      counts.unknownAttributes;
    const applied = applyKnownLegacy(rel, violations,
      html);
    summary.aaKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "attribute-applicability",
        path: rel, detail: formatDetail(finding) });
  }
  summary.aaDistinctAttributes = nameSet.size;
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
      console.log("Usage: node " +
        "tools/attribute-applicability-audit.js " +
        "[--root DIR] [--json]");
      return 0;
    } else {
      console.error("attribute-applicability-audit: " +
        "unknown argument: " + argv[i]);
      console.error("Usage: node " +
        "tools/attribute-applicability-audit.js " +
        "[--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("attribute-applicability-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  html pages: " + s.aaPages +
      "; elements: " + s.aaElements +
      "; attributes: " + s.aaAttributes +
      " (" + s.aaDistinctAttributes + " distinct, " +
      s.aaCheckedAttributes + " applicability-checked, " +
      s.aaGlobalAttributes + " global, " +
      s.aaDataAttributes + " data-*, " +
      s.aaAriaAttributes + " aria-*, " +
      s.aaEventHandlerAttributes + " on*, " +
      s.aaCustomElementAttributes +
      " custom-element)" +
      "; foreign elements skipped: " +
      s.aaForeignElements);
    console.log("  inapplicable attributes: " +
      s.aaInapplicableAttributes +
      " (unknown: " + s.aaUnknownAttributes +
      "); known-legacy pinned occurrences: " +
      s.aaKnownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " +
        f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module)
  process.exit(main(process.argv.slice(2)));

module.exports = {
  auditPage, applyKnownLegacy, auditTree, formatDetail,
  effectiveInputType, RULES, KNOWN_LEGACY,
  KNOWN_LEGACY_MARKERS,
  ATTRIBUTE_RULES, APPLICABILITY, GLOBAL_ATTRIBUTES,
};
