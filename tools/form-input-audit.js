"use strict";
/* ApexVoidX A122: form/input semantics audit over site/
 * HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the `form-input` check
 * and runnable standalone, the same integration shape as
 * the A87/A100 audits. Fail-closed: every rule below
 * produces a named finding with a count; findings carry
 * page path + rule name + counts only, never attribute
 * values, ids, names, or page content (a value could
 * carry anything).
 *
 * Coverage was checked against the existing gate first.
 * A87 owns accessible naming (labelled controls, named
 * buttons), duplicate ids, and heading order; A100 owns
 * nested forms, form method values, _blank form targets,
 * and interactive nesting; A86 owns dangerous href/src
 * schemes; the release gate bans inline on* handlers;
 * A49 (tests) bans <form action> outright and CSP sets
 * form-action 'none'. None of them judged the semantics
 * of the controls themselves, and HTML's failure mode
 * there is silent fallback: an unknown input type
 * quietly becomes text, a <button> with no type quietly
 * becomes submit, a dangling label[for]/form=/list=
 * quietly associates with nothing, min>max / a bad step
 * / an uncompilable pattern quietly disables the
 * constraint the author declared, required+disabled
 * quietly bars validation, and a boolean attribute
 * written required="false" quietly stays true. A122
 * owns exactly that surface.
 *
 * Rules (count = defects of that class on the page):
 *   input-type-invalid
 *                      an input type attribute whose value
 *                      is not one of the 22 known types
 *                      (browsers fall back to text). An
 *                      absent type is text and is counted,
 *                      not flagged.
 *   button-type-invalid
 *                      a <button> with no type, or a type
 *                      outside button/submit/reset: the
 *                      missing/invalid default is submit,
 *                      so every shipped button must say
 *                      what it is. (Measured tree: all 97
 *                      buttons already do, compiled pages
 *                      included.)
 *   form-enctype-invalid
 *                      form enctype / submitter formenctype
 *                      outside the three encoding values.
 *   form-method-override-invalid
 *                      submitter formmethod outside
 *                      get/post/dialog (A100 owns the
 *                      form's own method).
 *   form-action-override
 *                      a formaction attribute on a button
 *                      or input: a per-submitter
 *                      destination override, banned for
 *                      the same reason A49 bans form
 *                      action (CSP form-action 'none' is
 *                      the runtime backstop).
 *   target-invalid     form target / submitter formtarget
 *                      that is empty, or starts with _
 *                      without being a keyword
 *                      (_self/_blank/_parent/_top). The
 *                      _blank rel rule stays A100's.
 *   boolean-attribute-value
 *                      a form boolean attribute (required,
 *                      disabled, readonly, checked,
 *                      selected, multiple, autofocus,
 *                      novalidate, formnovalidate) whose
 *                      value is neither empty nor the
 *                      attribute name: required="false"
 *                      still means required.
 *   label-association-invalid
 *                      label[for] empty, dangling, or
 *                      pointing at a non-labelable
 *                      element (hidden inputs included);
 *                      a label whose for target differs
 *                      from a labelable descendant it
 *                      wraps; a label wrapping more than
 *                      one labelable descendant with no
 *                      for (only the first is labelled).
 *                      A87 owns whether controls end up
 *                      named; this owns whether the
 *                      association itself resolves.
 *   form-owner-invalid a form= attribute (button, fieldset,
 *                      input, object, output, select,
 *                      textarea) whose non-empty value
 *                      does not resolve to a <form> on
 *                      the page. form="" is an explicit
 *                      no-owner and is valid.
 *   list-reference-invalid
 *                      input[list] empty, dangling, or
 *                      resolving to a non-<datalist>.
 *   output-for-invalid output[for] tokens that dangle,
 *                      resolve to non-labelable elements,
 *                      or repeat.
 *   duplicate-control-name
 *                      within one form owner, a non-empty
 *                      control name shared by submittable
 *                      controls that are not one radio
 *                      group or one checkbox group (count
 *                      = occurrences beyond the first).
 *                      Controls with no form owner are
 *                      JS-read panels on this site and are
 *                      out of scope; a name is never
 *                      required (the shipped forms are
 *                      JS-handled under form-action
 *                      'none').
 *   radio-group-checked
 *                      more than one checked radio in one
 *                      (form owner, name) group; browsers
 *                      keep only the last.
 *   select-no-options  a <select> with no descendant
 *                      <option>.
 *   option-orphan      an <option> whose parent is not
 *                      select/optgroup/datalist.
 *   optgroup-invalid   an <optgroup> whose parent is not
 *                      a <select> (nesting included), or
 *                      with a missing/empty label.
 *   select-multiple-selected
 *                      a non-multiple <select> with more
 *                      than one selected option (count =
 *                      excess; browsers keep the last).
 *   option-duplicate-value
 *                      duplicate option values within one
 *                      <select> (value attribute, else
 *                      normalized text; count = excess).
 *   numeric-constraint-invalid
 *                      number/range/date/month/week/time/
 *                      datetime-local inputs whose min,
 *                      max, step, or value does not parse
 *                      for the type, min>max, value
 *                      outside [min,max], step not
 *                      positive (or "any"), or a
 *                      number/range value off the step
 *                      grid from the step base (min, else
 *                      value, else 0). Date-family step
 *                      alignment is not judged.
 *   length-constraint-invalid
 *                      minlength/maxlength that is not a
 *                      non-negative integer (digits only,
 *                      a stricter local convention than
 *                      browser parsing, like A87's
 *                      decorative marker), minlength>
 *                      maxlength, a default value longer
 *                      than maxlength, or a non-empty
 *                      default shorter than minlength.
 *   dimension-attribute-invalid
 *                      textarea rows/cols, select/input
 *                      size that is not a positive
 *                      integer, or textarea wrap outside
 *                      soft/hard.
 *   value-format-invalid
 *                      a color input value that is not a
 *                      #rrggbb colour (browsers sanitize
 *                      it to black), or a non-empty file
 *                      input value (browsers ignore it).
 *   pattern-invalid    a pattern attribute that does not
 *                      compile as a RegExp with the v
 *                      flag (the HTML pattern grammar);
 *                      browsers then apply no constraint.
 *   autocomplete-invalid
 *                      autocomplete on form/input/select/
 *                      textarea that is not on/off (form:
 *                      on/off only) or a well-formed
 *                      autofill token sequence
 *                      ([section-*] [shipping|billing]
 *                      [contact type] field [webauthn])
 *                      over the controlled field
 *                      vocabulary below. Whether the
 *                      attribute is applicable to the
 *                      element at all is a general HTML
 *                      validity question, out of scope
 *                      here (see docs); the token value
 *                      is judged wherever it appears on
 *                      those four elements.
 *   hint-value-invalid inputmode / enterkeyhint /
 *                      autocapitalize / spellcheck on a
 *                      form control with a value outside
 *                      its controlled vocabulary
 *                      (spellcheck and autocapitalize
 *                      may be empty, their default).
 *   accept-invalid     file-input accept tokens that are
 *                      not audio/*, video/*, image/*, a
 *                      MIME type, or a .extension, empty
 *                      or duplicate tokens, or a capture
 *                      value outside user/environment.
 *   required-barred    required on a control barred from
 *                      constraint validation: disabled,
 *                      readonly, or type=hidden.
 *   autofocus-invalid  more than one autofocus control on
 *                      a page (count = excess), or
 *                      autofocus on a hidden input.
 *   fieldset-legend-invalid
 *                      a legend whose parent is not a
 *                      fieldset, a fieldset with more
 *                      than one legend (count = excess),
 *                      or a legend that is not the
 *                      fieldset's first element child.
 *   control-id-invalid an id on a form-associated or
 *                      labelable element (or label/
 *                      datalist/option/optgroup/legend)
 *                      that is empty or contains
 *                      whitespace, so no for/form=/list=
 *                      reference can name it. Duplicate
 *                      ids stay A87's rule.
 *
 * Known-legacy pins: measured on the 4e6a5ab tree
 * (21 pages, 2 forms, 65 inputs, 12 selects, 50
 * options, 17 textareas, 97 buttons, 91 labels), every
 * page — hand-written and the seven compiled legacy
 * SSR pages alike (buttons only, all type="button") —
 * is clean under these rules, so the pin set is empty
 * and no site/ bytes change. Any defect appearing on a
 * compiled page later is a new-class finding, never
 * hand-edited around; pinning one would be an owner
 * decision recorded here with its exact per-page count,
 * in the A87 shape.
 *
 * Limits: static markup only, a hand-rolled tokenizer
 * in the A87/A100 shape, not a spec-complete parser.
 * No DOM is built, so JS-created or JS-repaired
 * controls, runtime value/validity state, and actual
 * submission or autofill behaviour are invisible and
 * unproven (physical-device behaviour is owner item
 * A8). <template> contents are audited as markup, as in
 * A87/A100, although they are inert until cloned.
 * SVG/MathML foreign content is skipped. Attribute
 * applicability in general (an attribute a browser
 * ignores on that element) is out of scope except
 * where a rule above names it; aria-* semantics beyond
 * A87's naming routes are out of scope. Same-model
 * tooling is not independent verification; integration
 * is not intelligence; no rating claim follows.
 *
 * Usage:
 *   node tools/form-input-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/form-input-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");

const RULES = [
  "input-type-invalid", "button-type-invalid",
  "form-enctype-invalid", "form-method-override-invalid",
  "form-action-override", "target-invalid",
  "boolean-attribute-value", "label-association-invalid",
  "form-owner-invalid", "list-reference-invalid",
  "output-for-invalid", "duplicate-control-name",
  "radio-group-checked", "select-no-options",
  "option-orphan", "optgroup-invalid",
  "select-multiple-selected", "option-duplicate-value",
  "numeric-constraint-invalid",
  "length-constraint-invalid",
  "dimension-attribute-invalid", "value-format-invalid",
  "pattern-invalid",
  "autocomplete-invalid", "hint-value-invalid",
  "accept-invalid", "required-barred",
  "autofocus-invalid", "fieldset-legend-invalid",
  "control-id-invalid",
];

/* Exact known-legacy counts, keyed by repo-relative page
 * path. Empty at A122: the measured tree is clean (see
 * header). */
const KNOWN_LEGACY = {};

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
const BUTTON_TYPES = new Set(["button", "submit", "reset"]);
const ENCTYPES = new Set([
  "application/x-www-form-urlencoded",
  "multipart/form-data", "text/plain",
]);
const FORM_METHODS = new Set(["get", "post", "dialog"]);
const TARGET_KEYWORDS = new Set(
  ["_self", "_blank", "_parent", "_top"]);
const LABELABLE = new Set(["button", "meter", "output",
  "progress", "select", "textarea"]);
const FORM_ATTR_TAGS = new Set(["button", "fieldset",
  "input", "object", "output", "select", "textarea"]);
const ID_TAGS = new Set(["button", "datalist", "fieldset",
  "form", "input", "label", "legend", "meter", "object",
  "optgroup", "option", "output", "progress", "select",
  "textarea"]);
const BOOLEAN_ATTRS = {
  form: ["novalidate"],
  input: ["required", "disabled", "readonly", "checked",
    "multiple", "autofocus", "formnovalidate"],
  select: ["required", "disabled", "multiple",
    "autofocus"],
  textarea: ["required", "disabled", "readonly",
    "autofocus"],
  button: ["disabled", "autofocus", "formnovalidate"],
  option: ["disabled", "selected"],
  optgroup: ["disabled"],
  fieldset: ["disabled"],
};
const AUTOCOMPLETE_FIELDS = new Set([
  "name", "honorific-prefix", "given-name",
  "additional-name", "family-name", "honorific-suffix",
  "nickname", "email", "username", "new-password",
  "current-password", "one-time-code",
  "organization-title", "organization", "street-address",
  "address-line1", "address-line2", "address-line3",
  "address-level1", "address-level2", "address-level3",
  "address-level4", "country", "country-name",
  "postal-code", "cc-name", "cc-given-name",
  "cc-additional-name", "cc-family-name", "cc-number",
  "cc-exp", "cc-exp-month", "cc-exp-year", "cc-csc",
  "cc-type", "transaction-currency",
  "transaction-amount", "language", "bday", "bday-day",
  "bday-month", "bday-year", "sex", "tel",
  "tel-country-code", "tel-national", "tel-area-code",
  "tel-local", "tel-local-prefix", "tel-local-suffix",
  "tel-extension", "impp", "url", "photo",
]);
const CONTACT_TYPES = new Set(
  ["home", "work", "mobile", "fax", "pager"]);
const INPUTMODES = new Set(["none", "text", "decimal",
  "numeric", "tel", "search", "email", "url"]);
const ENTERKEYHINTS = new Set(["enter", "done", "go",
  "next", "previous", "search", "send"]);
const AUTOCAPITALIZE = new Set(["off", "none", "on",
  "sentences", "words", "characters"]);
const NUMERIC_TYPES = new Set(["number", "range", "date",
  "month", "week", "time", "datetime-local"]);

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
 * contract as A87/A100). Values are entity-decoded. */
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
/* Enumerated attribute values are ASCII case-insensitive
 * but are NOT whitespace-trimmed by browsers: type=
 * " button" is an invalid value and falls back to
 * submit, so comparisons here lower-case only. */
const lower = (v) => (v === undefined ? undefined
  : v.toLowerCase());
function inputType(attrs) {
  const raw = attrs.get("type");
  if (raw === undefined) return "text";
  return raw.toLowerCase();
}
function isLabelable(el) {
  if (el.tag === "input") return inputType(el.attrs) !== "hidden";
  return LABELABLE.has(el.tag);
}

/* ---- value grammars (values never leave this file) ---- */
const FLOAT_RE =
  /^-?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/;
function parseFloatAttr(value) {
  if (value === undefined) return undefined;
  const v = value.trim();
  if (!FLOAT_RE.test(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function validDate(y, m, d) {
  if (y < 1 || m < 1 || m > 12 || d < 1 || d > 31)
    return false;
  const dt = new Date(Date.UTC(2000, m - 1, d));
  /* Leap behaviour follows the actual year, not 2000. */
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31,
    31, 30, 31, 30, 31][m - 1];
  return d <= days && dt.getUTCMonth() === m - 1;
}
function dateOrdinal(y, m, d) {
  /* Days since a fixed epoch, proleptic Gregorian. */
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) -
    Math.floor(yoe / 100) + doy;
  return era * 146097 + doe;
}
/* Comparable ordinal for a date-family value, or null. */
function parseTemporal(type, value) {
  const v = value.trim();
  let m;
  if (type === "date" || type === "datetime-local") {
    m = /^([0-9]{4,})-([0-9]{2})-([0-9]{2})(?:[T ](.+))?$/
      .exec(v);
    if (!m || !validDate(+m[1], +m[2], +m[3])) return null;
    const days = dateOrdinal(+m[1], +m[2], +m[3]);
    if (type === "date")
      return m[4] === undefined ? days : null;
    if (m[4] === undefined) return null;
    const t = parseTemporal("time", m[4]);
    return t === null ? null : days * 86400 + t;
  }
  if (type === "month") {
    m = /^([0-9]{4,})-([0-9]{2})$/.exec(v);
    if (!m || +m[1] < 1 || +m[2] < 1 || +m[2] > 12)
      return null;
    return +m[1] * 12 + (+m[2] - 1);
  }
  if (type === "week") {
    m = /^([0-9]{4,})-W([0-9]{2})$/.exec(v);
    if (!m || +m[1] < 1 || +m[2] < 1 || +m[2] > 53)
      return null;
    return +m[1] * 53 + (+m[2] - 1);
  }
  if (type === "time") {
    m = /^([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\.([0-9]+))?)?$/
      .exec(v);
    if (!m || +m[1] > 23 || +m[2] > 59 ||
        (m[3] !== undefined && +m[3] > 59)) return null;
    return +m[1] * 3600 + +m[2] * 60 + +(m[3] || 0) +
      (m[4] ? Number("0." + m[4]) : 0);
  }
  return null;
}
function autocompleteOk(value, isForm) {
  const tokens = value.trim().toLowerCase()
    .split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  if (tokens.length === 1 &&
      (tokens[0] === "on" || tokens[0] === "off"))
    return true;
  if (isForm) return false;
  let i = 0;
  if (tokens[i].startsWith("section-")) {
    if (tokens[i].length === "section-".length)
      return false;
    i += 1;
  }
  if (tokens[i] === "shipping" || tokens[i] === "billing")
    i += 1;
  let contact = false;
  if (CONTACT_TYPES.has(tokens[i])) { contact = true; i += 1; }
  const field = tokens[i];
  if (!AUTOCOMPLETE_FIELDS.has(field)) return false;
  if (contact && !(field === "email" || field === "impp" ||
      field === "tel" || field.startsWith("tel-")))
    return false;
  i += 1;
  if (tokens[i] === "webauthn") i += 1;
  return i === tokens.length;
}
function acceptOk(value) {
  const tokens = value.split(",").map((t) => t.trim());
  if (tokens.length === 0) return false;
  const seen = new Set();
  for (const token of tokens) {
    if (token === "") return false;
    const key = token.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    if (key === "audio/*" || key === "video/*" ||
        key === "image/*") continue;
    if (/^\.[a-z0-9][a-z0-9.+-]*$/i.test(token)) continue;
    if (/^[!#$&^_.+\-0-9a-z]+\/[!#$&^_.+\-0-9a-z]+$/i
        .test(token)) continue;
    return false;
  }
  return true;
}

function auditPage(html) {
  const body = markup(String(html));
  const defects = new Map(RULES.map((rule) => [rule, 0]));
  const bump = (rule, n = 1) => {
    if (n > 0) defects.set(rule, defects.get(rule) + n);
  };
  const counts = {
    forms: 0, inputs: 0, inputTypes: 0, selects: 0,
    options: 0, optgroups: 0, textareas: 0, buttons: 0,
    labels: 0, fieldsets: 0, datalists: 0, outputs: 0,
    controls: 0, formOwnedControls: 0, required: 0,
    disabled: 0, readonly: 0, checked: 0,
    selectedOptions: 0, autocompleteAttrs: 0,
    patternAttrs: 0, numericInputs: 0, fileInputs: 0,
  };

  /* Element records: {tag, attrs, text, parent,
   * children}. Foreign (svg/math) subtrees are stacked
   * for ancestry but never recorded as form elements. */
  const elements = [];
  const stack = []; /* {tag, el|null, foreign} */
  let rawTextTag = null; /* textarea/title content */
  const inForeign = () =>
    stack.length > 0 && stack[stack.length - 1].foreign;
  const popThroughTag = (tag) => {
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i].tag === tag && !stack[i].foreign) {
        stack.length = i;
        return true;
      }
      if (stack[i].foreign) return false;
    }
    return false;
  };
  /* End tag: pop through the matching open element,
   * but never let an HTML end tag reach past a foreign
   * root it does not name (</div> inside <svg> is stray;
   * </svg> itself closes the root and everything the
   * tokenizer left open inside it). */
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
    const [, closing, rawTag, inner, selfClosing, text] = m;
    if (text !== undefined || rawTag === undefined) {
      const chunk = decodeEntities(text ?? "<");
      for (const entry of stack)
        if (entry.el) entry.el.text += chunk;
      continue;
    }
    const tag = rawTag.toLowerCase();
    if (rawTextTag && !(closing && tag === rawTextTag)) {
      for (const entry of stack)
        if (entry.el) entry.el.text += m[0];
      continue;
    }
    if (closing) {
      if (tag === rawTextTag) rawTextTag = null;
      closeTag(tag);
      continue;
    }
    const attrs = parseAttrs(inner || "");
    const foreign = inForeign() || tag === "svg" ||
      tag === "math";
    if (foreign) {
      if (!VOID_TAGS.has(tag) && !selfClosing)
        stack.push({ tag, el: null, foreign: true });
      continue;
    }
    /* A nested <form> start tag is ignored by parsers
     * (A100 flags it); its controls belong to the outer
     * form, so it is not recorded or pushed here. */
    if (tag === "form" &&
        stack.some((e) => e.tag === "form" && !e.foreign))
      continue;
    /* Implied closes that change form grouping. */
    if (tag === "option") popThroughTag("option");
    else if (tag === "optgroup") {
      popThroughTag("option");
      popThroughTag("optgroup");
    } else if (tag === "button") popThroughTag("button");

    const parentEntry = [...stack].reverse()
      .find((e) => e.el);
    const el = {
      tag, attrs, text: "", children: [],
      parent: parentEntry ? parentEntry.el : null,
      ancestors: stack.filter((e) => e.el).map((e) => e.el),
    };
    if (el.parent) el.parent.children.push(el);
    elements.push(el);
    if (!VOID_TAGS.has(tag) && !selfClosing) {
      stack.push({ tag, el, foreign: false });
      if (tag === "textarea" || tag === "title")
        rawTextTag = tag;
    }
  }

  const byId = new Map(); /* first element with an id */
  for (const el of elements) {
    const id = el.attrs.get("id");
    if (id && !byId.has(id)) byId.set(id, el);
  }
  const descendants = (el) => {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        out.push(child);
        walk(child);
      }
    };
    walk(el);
    return out;
  };
  /* Form owner: form= wins over ancestry; form="" is an
   * explicit no-owner; a dangling form= is no owner here
   * and a form-owner-invalid finding below. */
  const formOwner = (el) => {
    if (el.attrs.has("form")) {
      const ref = el.attrs.get("form");
      if (ref === "") return null;
      const target = byId.get(ref);
      return target && target.tag === "form" ? target : null;
    }
    return [...el.ancestors].reverse()
      .find((a) => a.tag === "form") || null;
  };

  const inputTypeSet = new Set();
  let autofocusControls = 0;
  const radioGroups = new Map(); /* key -> checked count */
  const nameGroups = new Map(); /* owner -> Map name->[els] */

  for (const el of elements) {
    const { tag, attrs } = el;
    const has = (name) => attrs.has(name);
    const val = (name) => attrs.get(name);

    if (ID_TAGS.has(tag) && has("id")) {
      const id = val("id");
      if (id === "" || /\s/.test(id))
        bump("control-id-invalid");
    }
    for (const name of BOOLEAN_ATTRS[tag] || []) {
      if (!has(name)) continue;
      const v = val(name);
      if (v !== "" && v.toLowerCase() !== name)
        bump("boolean-attribute-value");
    }
    if (has("disabled") &&
        ["input", "select", "textarea", "button", "option",
          "optgroup", "fieldset"].includes(tag))
      counts.disabled += 1;
    if (has("form") && FORM_ATTR_TAGS.has(tag)) {
      const ref = val("form");
      if (ref !== "") {
        const target = byId.get(ref);
        if (!target || target.tag !== "form")
          bump("form-owner-invalid");
      }
    }
    if ((tag === "form" && has("target")) ||
        ((tag === "button" || tag === "input") &&
          has("formtarget"))) {
      const target = (val("target") ?? val("formtarget"))
        .trim();
      if (target === "" ||
          (target.startsWith("_") &&
            !TARGET_KEYWORDS.has(target.toLowerCase())))
        bump("target-invalid");
    }
    if (tag === "button" || tag === "input") {
      if (has("formaction")) bump("form-action-override");
      if (has("formmethod") &&
          !FORM_METHODS.has(lower(val("formmethod"))))
        bump("form-method-override-invalid");
      if (has("formenctype") &&
          !ENCTYPES.has(lower(val("formenctype"))))
        bump("form-enctype-invalid");
    }
    if (["form", "input", "select", "textarea"]
        .includes(tag) && has("autocomplete")) {
      counts.autocompleteAttrs += 1;
      if (!autocompleteOk(val("autocomplete"), tag === "form"))
        bump("autocomplete-invalid");
    }
    if (["input", "select", "textarea"].includes(tag)) {
      counts.controls += 1;
      if (formOwner(el)) counts.formOwnedControls += 1;
      if (has("required")) counts.required += 1;
      if (has("autofocus")) autofocusControls += 1;
      if (has("inputmode") &&
          !INPUTMODES.has(lower(val("inputmode"))))
        bump("hint-value-invalid");
      if (has("enterkeyhint") &&
          !ENTERKEYHINTS.has(lower(val("enterkeyhint"))))
        bump("hint-value-invalid");
      if (has("autocapitalize") &&
          val("autocapitalize") !== "" &&
          !AUTOCAPITALIZE.has(lower(val("autocapitalize"))))
        bump("hint-value-invalid");
      if (has("spellcheck") &&
          !["", "true", "false"]
            .includes(lower(val("spellcheck"))))
        bump("hint-value-invalid");
      if (has("pattern")) {
        counts.patternAttrs += 1;
        try { new RegExp(val("pattern"), "v"); }
        catch { bump("pattern-invalid"); }
      }
      /* Length constraints (input/textarea). */
      if (tag === "input" || tag === "textarea") {
        let minLen, maxLen;
        for (const name of ["minlength", "maxlength"]) {
          if (!has(name)) continue;
          const raw = val(name).trim();
          if (!/^[0-9]+$/.test(raw)) {
            bump("length-constraint-invalid");
          } else if (name === "minlength") minLen = +raw;
          else maxLen = +raw;
        }
        if (minLen !== undefined && maxLen !== undefined &&
            minLen > maxLen)
          bump("length-constraint-invalid");
        let defaultValue = tag === "input"
          ? (val("value") ?? "") : el.text;
        if (tag === "textarea")
          defaultValue = defaultValue
            .replace(/^\r\n|^\n|^\r/, "");
        if (maxLen !== undefined &&
            defaultValue.length > maxLen)
          bump("length-constraint-invalid");
        if (minLen !== undefined && defaultValue !== "" &&
            defaultValue.length < minLen)
          bump("length-constraint-invalid");
      }
      if (has("required") &&
          (has("disabled") || has("readonly") ||
            (tag === "input" &&
              inputType(attrs) === "hidden")))
        bump("required-barred");
      /* Duplicate-name grouping (form-owned only). */
      const name = val("name");
      const owner = formOwner(el);
      const type = tag === "input" ? inputType(attrs) : tag;
      if (owner && name &&
          !["submit", "reset", "button", "image"]
            .includes(type)) {
        if (!nameGroups.has(owner))
          nameGroups.set(owner, new Map());
        const byName = nameGroups.get(owner);
        if (!byName.has(name)) byName.set(name, []);
        byName.get(name).push(type);
      }
    }

    if (tag === "form") {
      counts.forms += 1;
      if (has("enctype") &&
          !ENCTYPES.has(lower(val("enctype"))))
        bump("form-enctype-invalid");
    } else if (tag === "input") {
      counts.inputs += 1;
      const type = inputType(attrs);
      inputTypeSet.add(type);
      if (has("type") && !INPUT_TYPES.has(type))
        bump("input-type-invalid");
      if (has("readonly")) counts.readonly += 1;
      if (has("checked")) counts.checked += 1;
      if (has("autofocus") && type === "hidden")
        bump("autofocus-invalid");
      if (type === "radio" && val("name")) {
        const owner = formOwner(el);
        const key = (owner ? elements.indexOf(owner) : -1) +
          "\0" + val("name");
        if (!radioGroups.has(key)) radioGroups.set(key, 0);
        if (has("checked"))
          radioGroups.set(key, radioGroups.get(key) + 1);
      }
      if (has("list")) {
        const ref = val("list");
        const target = ref === "" ? null : byId.get(ref);
        if (!target || target.tag !== "datalist")
          bump("list-reference-invalid");
      }
      if (type === "color" && has("value") &&
          !/^#[0-9a-f]{6}$/i.test(val("value")))
        bump("value-format-invalid");
      if (type === "file") {
        counts.fileInputs += 1;
        if (has("value") && val("value") !== "")
          bump("value-format-invalid");
        /* An empty accept allows any file. */
        if (has("accept") && val("accept").trim() !== "" &&
            !acceptOk(val("accept")))
          bump("accept-invalid");
        if (has("capture") &&
            !["", "user", "environment"]
              .includes(lower(val("capture"))))
          bump("accept-invalid");
      }
      if (has("size")) {
        const raw = val("size").trim();
        if (!/^[0-9]+$/.test(raw) || +raw === 0)
          bump("dimension-attribute-invalid");
      }
      if (NUMERIC_TYPES.has(type)) {
        counts.numericInputs += 1;
        const parse = (name) => {
          if (!has(name)) return undefined;
          /* An empty value is the empty default, not a
           * constraint defect. */
          if (name === "value" && val(name) === "")
            return undefined;
          const parsed = (type === "number" ||
              type === "range")
            ? parseFloatAttr(val(name))
            : parseTemporal(type, val(name));
          if (parsed === null || parsed === undefined)
            bump("numeric-constraint-invalid");
          return parsed ?? undefined;
        };
        const min = parse("min");
        const max = parse("max");
        const value = parse("value");
        let step;
        if (has("step")) {
          if (lower(val("step")) === "any") step = "any";
          else {
            step = parseFloatAttr(val("step"));
            if (step === null || step === undefined ||
                step <= 0) {
              bump("numeric-constraint-invalid");
              step = undefined;
            }
          }
        }
        if (min !== undefined && max !== undefined &&
            min > max)
          bump("numeric-constraint-invalid");
        if (value !== undefined &&
            ((min !== undefined && value < min) ||
              (max !== undefined && value > max)))
          bump("numeric-constraint-invalid");
        if (value !== undefined && step !== undefined &&
            step !== "any" &&
            (type === "number" || type === "range")) {
          /* Step base: min, else the value itself
           * (range defaults min to 0). */
          const base = min !== undefined ? min
            : type === "range" ? 0 : value;
          const steps = (value - base) / step;
          if (Math.abs(steps - Math.round(steps)) > 1e-9)
            bump("numeric-constraint-invalid");
        }
      }
    } else if (tag === "select") {
      counts.selects += 1;
      if (has("size")) {
        const raw = val("size").trim();
        if (!/^[0-9]+$/.test(raw) || +raw === 0)
          bump("dimension-attribute-invalid");
      }
      const options = descendants(el)
        .filter((d) => d.tag === "option");
      if (options.length === 0) bump("select-no-options");
      const selected = options
        .filter((o) => o.attrs.has("selected")).length;
      if (!has("multiple") && selected > 1)
        bump("select-multiple-selected", selected - 1);
      const seenValues = new Map();
      for (const option of options) {
        const v = option.attrs.has("value")
          ? option.attrs.get("value")
          : option.text.trim().replace(/\s+/g, " ");
        seenValues.set(v, (seenValues.get(v) || 0) + 1);
      }
      for (const seen of seenValues.values())
        if (seen > 1) bump("option-duplicate-value", seen - 1);
    } else if (tag === "option") {
      counts.options += 1;
      if (has("selected")) counts.selectedOptions += 1;
      const parentTag = el.parent ? el.parent.tag : null;
      if (!["select", "optgroup", "datalist"]
          .includes(parentTag))
        bump("option-orphan");
    } else if (tag === "optgroup") {
      counts.optgroups += 1;
      const parentTag = el.parent ? el.parent.tag : null;
      if (parentTag !== "select" ||
          !has("label") || val("label").trim() === "")
        bump("optgroup-invalid");
    } else if (tag === "textarea") {
      counts.textareas += 1;
      if (has("readonly")) counts.readonly += 1;
      for (const name of ["rows", "cols"]) {
        if (!has(name)) continue;
        const raw = val(name).trim();
        if (!/^[0-9]+$/.test(raw) || +raw === 0)
          bump("dimension-attribute-invalid");
      }
      if (has("wrap") &&
          !["soft", "hard"].includes(lower(val("wrap"))))
        bump("dimension-attribute-invalid");
    } else if (tag === "button") {
      counts.buttons += 1;
      if (has("autofocus")) autofocusControls += 1;
      if (!has("type") ||
          !BUTTON_TYPES.has(lower(val("type"))))
        bump("button-type-invalid");
    } else if (tag === "label") {
      counts.labels += 1;
      const wrapped = descendants(el).filter(isLabelable);
      if (has("for")) {
        const ref = val("for");
        const target = ref === "" ? null : byId.get(ref);
        if (!target || !isLabelable(target))
          bump("label-association-invalid");
        else if (wrapped.some((w) => w !== target))
          bump("label-association-invalid");
      } else if (wrapped.length > 1) {
        bump("label-association-invalid", wrapped.length - 1);
      }
    } else if (tag === "fieldset") {
      counts.fieldsets += 1;
      const legends = el.children
        .filter((c) => c.tag === "legend");
      if (legends.length > 1)
        bump("fieldset-legend-invalid", legends.length - 1);
      if (legends.length > 0 &&
          el.children[0] !== legends[0])
        bump("fieldset-legend-invalid");
    } else if (tag === "legend") {
      if (!el.parent || el.parent.tag !== "fieldset")
        bump("fieldset-legend-invalid");
    } else if (tag === "datalist") {
      counts.datalists += 1;
    } else if (tag === "output") {
      counts.outputs += 1;
      if (has("for")) {
        const tokens = val("for").trim()
          .split(/\s+/).filter(Boolean);
        const seen = new Set();
        for (const token of tokens) {
          if (seen.has(token)) {
            bump("output-for-invalid");
            continue;
          }
          seen.add(token);
          const target = byId.get(token);
          if (!target || !isLabelable(target))
            bump("output-for-invalid");
        }
        if (tokens.length === 0) bump("output-for-invalid");
      }
    }
  }

  counts.inputTypes = inputTypeSet.size;
  if (autofocusControls > 1)
    bump("autofocus-invalid", autofocusControls - 1);
  for (const checked of radioGroups.values())
    if (checked > 1) bump("radio-group-checked", checked - 1);
  for (const byName of nameGroups.values()) {
    for (const types of byName.values()) {
      if (types.length < 2) continue;
      const groupable = types.every((t) => t === "radio") ||
        types.every((t) => t === "checkbox");
      if (!groupable)
        bump("duplicate-control-name", types.length - 1);
    }
  }

  const violations = RULES
    .filter((rule) => defects.get(rule) > 0)
    .map((rule) => ({ rule, count: defects.get(rule) }));
  return { counts, violations,
    inputTypeNames: [...inputTypeSet].sort() };
}

/* Split a page's violations into findings vs pinned
 * known-legacy. relPath is repo-relative ("site/...").
 * A pinned rule whose observed count differs from the
 * pin — including zero, i.e. the defect vanished and
 * the pin is stale — is a finding. Same contract as
 * the A87/A100 audits. */
function applyKnownLegacy(relPath, violations) {
  const pins = KNOWN_LEGACY[relPath] || {};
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
  return "form-input/" + finding.rule + ": " +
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
    fiPages: 0, fiForms: 0, fiInputs: 0, fiInputTypes: 0,
    fiSelects: 0, fiOptions: 0, fiOptgroups: 0,
    fiTextareas: 0, fiButtons: 0, fiLabels: 0,
    fiFieldsets: 0, fiDatalists: 0, fiOutputs: 0,
    fiControls: 0, fiFormOwnedControls: 0, fiRequired: 0,
    fiDisabled: 0, fiReadonly: 0, fiChecked: 0,
    fiSelectedOptions: 0, fiAutocompleteAttrs: 0,
    fiPatternAttrs: 0, fiNumericInputs: 0,
    fiFileInputs: 0, fiKnownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.fiPages = files.length;
  if (files.length === 0)
    findings.push({ check: "form-input", path: "site",
      detail: "form-input/inventory: 1 occurrence(s)" });
  const typeSet = new Set();
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep).join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "form-input", path: rel,
        detail: "form-input/inventory: 1 occurrence(s)" });
      continue;
    }
    const { counts, violations, inputTypeNames } =
      auditPage(html);
    for (const name of inputTypeNames) typeSet.add(name);
    summary.fiForms += counts.forms;
    summary.fiInputs += counts.inputs;
    summary.fiSelects += counts.selects;
    summary.fiOptions += counts.options;
    summary.fiOptgroups += counts.optgroups;
    summary.fiTextareas += counts.textareas;
    summary.fiButtons += counts.buttons;
    summary.fiLabels += counts.labels;
    summary.fiFieldsets += counts.fieldsets;
    summary.fiDatalists += counts.datalists;
    summary.fiOutputs += counts.outputs;
    summary.fiControls += counts.controls;
    summary.fiFormOwnedControls += counts.formOwnedControls;
    summary.fiRequired += counts.required;
    summary.fiDisabled += counts.disabled;
    summary.fiReadonly += counts.readonly;
    summary.fiChecked += counts.checked;
    summary.fiSelectedOptions += counts.selectedOptions;
    summary.fiAutocompleteAttrs += counts.autocompleteAttrs;
    summary.fiPatternAttrs += counts.patternAttrs;
    summary.fiNumericInputs += counts.numericInputs;
    summary.fiFileInputs += counts.fileInputs;
    const applied = applyKnownLegacy(rel, violations);
    summary.fiKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "form-input", path: rel,
        detail: formatDetail(finding) });
  }
  summary.fiInputTypes = typeSet.size;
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
        "Usage: node tools/form-input-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error(
        "form-input-audit: unknown argument: " + argv[i]);
      console.error(
        "Usage: node tools/form-input-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("form-input-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  html pages: " + s.fiPages +
      "; forms: " + s.fiForms +
      "; inputs: " + s.fiInputs +
      " (" + s.fiInputTypes + " types, " +
      s.fiNumericInputs + " numeric, " +
      s.fiFileInputs + " file)" +
      "; selects: " + s.fiSelects +
      " (" + s.fiOptions + " options, " +
      s.fiOptgroups + " optgroups, " +
      s.fiSelectedOptions + " selected)" +
      "; textareas: " + s.fiTextareas +
      "; buttons: " + s.fiButtons +
      "; labels: " + s.fiLabels +
      "; fieldsets: " + s.fiFieldsets +
      "; datalists: " + s.fiDatalists +
      "; outputs: " + s.fiOutputs);
    console.log("  controls: " + s.fiControls +
      " (" + s.fiFormOwnedControls + " form-owned)" +
      "; required: " + s.fiRequired +
      "; disabled: " + s.fiDisabled +
      "; readonly: " + s.fiReadonly +
      "; checked: " + s.fiChecked +
      "; autocomplete attrs: " + s.fiAutocompleteAttrs +
      "; pattern attrs: " + s.fiPatternAttrs +
      "; known-legacy pinned occurrences: " +
      s.fiKnownLegacy);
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
  autocompleteOk, acceptOk, parseTemporal,
  RULES, KNOWN_LEGACY, INPUT_TYPES,
};
