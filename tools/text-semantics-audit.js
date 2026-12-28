"use strict";
/* ApexVoidX A142: inline text-semantics audit over
 * site/ HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the `text-semantics`
 * check and runnable standalone, the same integration
 * shape as the A87/A122/A124/A126/A128/A130/A132/
 * A134/A136/A138/A140 audits. Fail-closed: every rule
 * below produces a named finding with a count;
 * findings carry page path + rule name + counts only,
 * never text, datetime/cite/lang values, titles, or
 * attribute values.
 *
 * Coverage was checked against the existing gate
 * first. A87 owns <html lang> presence, title, heading
 * order, img alt, and native control naming. A100 owns
 * tag balance and interactive nesting. A122 owns
 * form-control semantics including output[for]
 * resolution and labelable-element naming (meter /
 * output included), so A142 adds no naming or
 * output[for] rule. A124 owns attribute applicability
 * (which elements may carry datetime / cite / value /
 * min / max / low / high / optimum / for at all), so
 * A142 judges only the values on elements where the
 * attribute belongs. A126 owns aria grammars and
 * roles, A130 focus coherence, A132 list semantics,
 * A138 landmarks, A140 what a link is called. None of
 * them judged inline text semantics: whether a
 * <time datetime> parses and agrees with its text,
 * whether an <abbr> carries its expansion, whether
 * <address> holds only contact information, whether
 * a blockquote/q cite is a URL, whether <data> carries
 * its machine value, whether meter/progress numbers
 * cohere, whether a term is defined twice, whether
 * mark/sub/sup/kbd/samp/var/code and the emphasis
 * family are empty or redundantly nested, whether
 * <u> masquerades as a link, whether <cite> holds a
 * raw URL, or whether an inline lang change is a
 * valid, non-redundant language tag. A142 owns
 * exactly that surface, 32 rules, split so no defect
 * is double-counted.
 *
 * Definitions. Markup is tokenized in the
 * A87/A122/A124/A126/A128/A130/A138/A140 shape
 * (comments and script/style bodies stripped, first
 * attribute wins, entity-decoded values, textarea/
 * title raw text, SVG/MathML foreign content
 * skipped), with an element tree, ordered descendant
 * text, and ancestor-inclusive hidden / aria-hidden
 * state. Grammar and coherence rules judge every
 * element, hidden or not: a machine-readable datetime
 * or meter value is wrong even in a closed drawer.
 * Emptiness-family rules (inline-semantic-empty,
 * q-manual-quote-marks, emphasis-redundant-nesting,
 * underline-link-confusion) exempt hidden and
 * aria-hidden subtrees, where an empty <i> is the
 * legitimate decorative-icon shape. Text comparisons
 * are entity-decoded, whitespace-collapsed, and
 * case-folded. Numbers use the HTML floating-point
 * shape (optional sign, digits with optional fraction
 * or a leading-dot fraction, optional exponent);
 * anything else present in a numeric attribute is
 * invalid, never silently defaulted. House rules
 * stricter than the HTML minimum are named as such
 * (abbr expansion required, manual quote marks in
 * <q>, redundant same-tag emphasis nesting, <u> /
 * link confusion, cite-element raw URL, redundant
 * inline lang, empty output).
 *
 * Rules (count = defects of that class on the page):
 *   time-datetime-invalid
 *                      a datetime attribute on
 *                      <time>/<ins>/<del> that is not
 *                      a valid HTML date/time string:
 *                      month, date, yearless date,
 *                      time, local or global datetime,
 *                      week, or duration, with real
 *                      calendar ranges (leap years,
 *                      week 01-53, hour 00-23).
 *   time-text-not-datetime
 *                      a <time> with no datetime
 *                      attribute whose text is not
 *                      itself a valid date/time
 *                      string (the spec content
 *                      model; free prose needs the
 *                      attribute). An empty <time> is
 *                      time-empty's, not repeated.
 *   time-datetime-text-mismatch
 *                      a valid datetime whose date
 *                      part disagrees with an ISO
 *                      date in the visible text, or
 *                      whose year disagrees with a
 *                      bare four-digit year text:
 *                      machine and human readings
 *                      point at different days.
 *   time-empty         a <time> with no text at all.
 *   abbr-title-missing an <abbr> with no title or an
 *                      empty/whitespace title: the
 *                      expansion assistive technology
 *                      would announce is absent.
 *                      House rule (spec-optional).
 *   abbr-title-redundant
 *                      a title that merely repeats the
 *                      abbreviation text.
 *   abbr-empty         an <abbr> with no text (a title
 *                      alone expands nothing).
 *   address-empty      an <address> with no text.
 *   address-forbidden-descendant
 *                      an <address> containing heading
 *                      content (h1-h6), sectioning
 *                      content (article/aside/nav/
 *                      section), header, footer, or a
 *                      nested address descendant,
 *                      counted per forbidden
 *                      descendant: contact information
 *                      only, per the content model.
 *   cite-url-invalid   a cite attribute on
 *                      <blockquote>/<q>/<ins>/<del>
 *                      that is empty, carries
 *                      whitespace/control characters,
 *                      or uses a javascript:/data:/
 *                      vbscript: scheme: not a URL a
 *                      reader could follow to the
 *                      source. Absence of cite is
 *                      legitimate and never a defect.
 *   blockquote-empty   a <blockquote> with no text.
 *   q-empty            a <q> with no text.
 *   q-manual-quote-marks
 *                      a <q> whose text begins or ends
 *                      with a quotation mark the
 *                      browser also supplies, so the
 *                      quote renders doubled. House
 *                      rule.
 *   data-value-missing a <data> with no value
 *                      attribute (spec-required: the
 *                      machine-readable form).
 *   data-empty         a <data> with no text.
 *   data-value-text-mismatch
 *                      a <data> whose value and text
 *                      are both plain numbers and
 *                      disagree.
 *   meter-value-invalid
 *                      a value/min/max/low/high/
 *                      optimum attribute on <meter>
 *                      that is present but not a
 *                      number, counted per attribute.
 *   meter-range-incoherent
 *                      meter numbers that do not
 *                      cohere under the spec defaults
 *                      (min 0, max 1, value 0, low =
 *                      min, high = max, optimum =
 *                      midpoint): min above max, value
 *                      outside [min, max], low/high
 *                      outside the range or low above
 *                      high, optimum outside the
 *                      range. One count per incoherent
 *                      meter; a non-numeric attribute
 *                      is meter-value-invalid's and
 *                      suppresses coherence judging
 *                      for that meter.
 *   progress-value-invalid
 *                      a value/max attribute on
 *                      <progress> that is present but
 *                      not a number, or a max that is
 *                      zero or negative, counted per
 *                      attribute.
 *   progress-range-incoherent
 *                      a progress value below zero or
 *                      above its max (default 1).
 *                      An absent value is the
 *                      legitimate indeterminate shape.
 *   output-empty       an <output> with no static
 *                      text. House rule; a script-
 *                      filled output is invisible to
 *                      this audit (see Limits), and
 *                      output naming / output[for]
 *                      stay A122's.
 *   dfn-empty          a <dfn> with no text.
 *   dfn-nested         a <dfn> containing a <dfn>
 *                      descendant (forbidden by the
 *                      content model), counted per
 *                      nested dfn.
 *   dfn-duplicate-definition
 *                      per defined term (the dfn title
 *                      attribute when present, else
 *                      its text) defined more than
 *                      once on the page, the number
 *                      of extra definitions: one term,
 *                      several competing definitions.
 *   inline-semantic-empty
 *                      an empty mark/sub/sup/kbd/samp/
 *                      var/code/em/strong/b/i/u/s/
 *                      small/cite/ins/del element (no
 *                      descendant text and no img
 *                      alt), outside hidden and
 *                      aria-hidden subtrees: semantic
 *                      markup announcing nothing.
 *   emphasis-redundant-nesting
 *                      an em/strong/b/i whose parent
 *                      is the same tag and whose text
 *                      is the parent's whole text:
 *                      nesting that adds no degree.
 *                      House rule; partial nesting
 *                      (greater importance inside) is
 *                      legitimate. One count per
 *                      redundant inner element.
 *   underline-link-confusion
 *                      a <u> inside a link or a link
 *                      inside a <u>: the annotation
 *                      readers mistake for a link.
 *                      House rule. One count per <u>.
 *   cite-text-is-url   a <cite> element whose whole
 *                      text is a raw URL: cite names
 *                      the title of a work, not its
 *                      address. House rule.
 *   lang-invalid       a non-empty lang attribute on
 *                      a non-<html> element that is
 *                      not a well-formed BCP 47 tag
 *                      (simplified grammar: primary
 *                      subtag, optional script,
 *                      region, variants, extensions,
 *                      private use). <html lang>
 *                      presence is A87's; an empty
 *                      lang (language unknown) is
 *                      legitimate and never judged.
 *   lang-redundant     an inline lang identical to
 *                      the nearest ancestor lang: a
 *                      change that changes nothing.
 *                      House rule.
 *   lang-xml-mismatch  lang and xml:lang on the same
 *                      element carrying different
 *                      tags.
 *   bdo-dir-invalid    a <bdo> whose dir is missing
 *                      or neither ltr nor rtl (spec-
 *                      required for the override).
 *
 * Custom elements are counted, not judged, as in
 * A124/A126/A138/A140. SVG/MathML foreign content is
 * skipped; A136 owns the inline SVG surface.
 * <ruby>/<rt>/<rp>, <pre>, and <wbr>/<bdi> beyond
 * inventory counts are not judged: no defensible
 * static rule beyond the content models A100 owns.
 *
 * Known-legacy pins: measured on the ceee14e tree
 * (21 pages; inventory in
 * docs/text-semantics-audit-a142.md), the inline
 * surface is small and clean — strong/small/code/em,
 * one q, one blockquote, one aria-hidden empty icon
 * <i>, no time/abbr/address/data/meter/progress/
 * output/dfn/mark/sub/sup/kbd/samp/var/cite/b/i/u/s
 * at all, lang only on <html> — so KNOWN_LEGACY is
 * empty and every defect is a finding. The pin
 * machinery is kept in the A140 shape so a future
 * deliberate pin binds marker-scoped, exact in both
 * directions, never re-pinned to pass. Zero site/
 * bytes changed.
 *
 * Limits: static markup only, a hand-rolled tokenizer
 * in the A87/A122/A124/A126/A128/A130/A138/A140
 * shape, not a spec-complete parser. No DOM is built
 * and no CSS cascade is resolved, so JS-created or
 * JS-filled inline elements (a script-filled output
 * reads empty here), runtime hidden/aria-hidden
 * toggling, class- or stylesheet-based hiding,
 * whether an abbr expansion is correct, whether a
 * datetime is the right day beyond text agreement,
 * whether emphasis is deserved, language detection
 * (a lang tag is checked for shape and redundancy,
 * never against the actual text), screen-reader
 * announcement of time/abbr/meter/progress, and
 * physical-device behaviour (owner item A8) are
 * invisible and unproven. The BCP 47 check is a
 * simplified grammar, not the IANA registry: a
 * well-formed but unregistered tag passes, and
 * grandfathered tags beyond x-/i- private shapes may
 * fail. <template> and <noscript> contents are
 * audited as markup, as in the earlier audits,
 * although template contents are inert until cloned.
 * Same-model tooling is not independent verification;
 * integration is not intelligence; no rating claim
 * follows.
 *
 * Usage:
 *   node tools/text-semantics-audit.js
 *     [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/text-semantics-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");

const RULES = [
  "time-datetime-invalid", "time-text-not-datetime",
  "time-datetime-text-mismatch", "time-empty",
  "abbr-title-missing", "abbr-title-redundant",
  "abbr-empty", "address-empty",
  "address-forbidden-descendant", "cite-url-invalid",
  "blockquote-empty", "q-empty",
  "q-manual-quote-marks", "data-value-missing",
  "data-empty", "data-value-text-mismatch",
  "meter-value-invalid", "meter-range-incoherent",
  "progress-value-invalid",
  "progress-range-incoherent", "output-empty",
  "dfn-empty", "dfn-nested",
  "dfn-duplicate-definition",
  "inline-semantic-empty",
  "emphasis-redundant-nesting",
  "underline-link-confusion", "cite-text-is-url",
  "lang-invalid", "lang-redundant",
  "lang-xml-mismatch", "bdo-dir-invalid",
];

/* Empty-checked inline family. time/abbr/address/
 * blockquote/q/data/dfn/output have their own empty
 * rules so no defect is double-counted. */
const EMPTY_TAGS = new Set([
  "mark", "sub", "sup", "kbd", "samp", "var", "code",
  "em", "strong", "b", "i", "u", "s", "small", "cite",
  "ins", "del",
]);
const ADDRESS_FORBIDDEN = new Set([
  "h1", "h2", "h3", "h4", "h5", "h6", "article",
  "aside", "nav", "section", "header", "footer",
  "address",
]);
const CITE_ATTR_TAGS = new Set([
  "blockquote", "q", "ins", "del",
]);
const DATETIME_TAGS = new Set(["time", "ins", "del"]);
const NESTING_TAGS = new Set(["em", "strong", "b", "i"]);

/* Exact known-legacy counts, keyed by repo-relative
 * page path; see header. Empty on the ceee14e tree:
 * the measured inline surface is clean, so any defect
 * is a finding. Marker-scoped like A140 if a pin is
 * ever added deliberately. */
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
 * contract as A87/A122/A124/A126/A128/A130/A138/
 * A140). Values are entity-decoded, never echoed. */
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
/* Inline-style hiding, as in A130/A138/A140: the last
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

/* HTML date/time string grammar with real ranges.
 * Returns the kind, or null when invalid. */
const isLeap = (y) =>
  y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31,
  30, 31];
function validDate(y, mo, d) {
  if (y < 1 || mo < 1 || mo > 12 || d < 1) return false;
  const max = mo === 2 && isLeap(y) ? 29 : DAYS[mo - 1];
  return d <= max;
}
function validTime(h, mi, s) {
  return h <= 23 && mi <= 59 && (s === undefined ||
    s <= 59);
}
const DATE_RE = /^(\d{4,})-(\d{2})-(\d{2})$/;
const TIME_RE =
  /^(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;
function datetimeKind(raw) {
  const value = String(raw ?? "").trim();
  let m = /^(\d{4,})-(\d{2})$/.exec(value);
  if (m) return +m[1] >= 1 && +m[2] >= 1 &&
    +m[2] <= 12 ? "month" : null;
  m = DATE_RE.exec(value);
  if (m) return validDate(+m[1], +m[2], +m[3])
    ? "date" : null;
  m = /^(\d{2})-(\d{2})$/.exec(value);
  if (m) return validDate(2000, +m[1], +m[2])
    ? "yearless" : null;
  m = TIME_RE.exec(value);
  if (m) return validTime(+m[1], +m[2],
    m[3] === undefined ? undefined : +m[3])
    ? "time" : null;
  m = /^(\d{4,})-W(\d{2})$/.exec(value);
  if (m) return +m[1] >= 1 && +m[2] >= 1 &&
    +m[2] <= 53 ? "week" : null;
  m = /^(\d{4,})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/
    .exec(value);
  if (m) {
    if (!validDate(+m[1], +m[2], +m[3]) ||
        !validTime(+m[4], +m[5],
          m[6] === undefined ? undefined : +m[6]))
      return null;
    if (m[7] && m[7] !== "Z") {
      const off = /^[+-](\d{2}):(\d{2})$/.exec(m[7]);
      if (+off[1] > 23 || +off[2] > 59) return null;
    }
    return m[7] ? "global" : "local";
  }
  if (/^P(?:\d+(?:\.\d+)?Y)?(?:\d+(?:\.\d+)?M)?(?:\d+(?:\.\d+)?W)?(?:\d+(?:\.\d+)?D)?(?:T(?:\d+(?:\.\d+)?H)?(?:\d+(?:\.\d+)?M)?(?:\d+(?:\.\d+)?S)?)?$/
      .test(value) && /\d/.test(value) &&
      !/T$/.test(value))
    return "duration";
  return null;
}
/* HTML floating-point shape; null when not a number. */
function parseNumber(raw) {
  const value = String(raw ?? "").trim();
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/
      .test(value))
    return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
/* Simplified BCP 47 well-formedness; see Limits. */
const LANG_RE = new RegExp(
  "^(?:[A-Za-z]{2,3}(?:-[A-Za-z]{4})?" +
  "(?:-(?:[A-Za-z]{2}|\\d{3}))?" +
  "(?:-(?:[A-Za-z0-9]{5,8}|\\d[A-Za-z0-9]{3}))*" +
  "(?:-[0-9A-WY-Za-wy-z](?:-[A-Za-z0-9]{2,8})+)*" +
  "(?:-x(?:-[A-Za-z0-9]{1,8})+)?" +
  "|x(?:-[A-Za-z0-9]{1,8})+" +
  "|i(?:-[A-Za-z0-9]{2,8})+)$");

function auditPage(html) {
  const body = markup(String(html));
  const defects = new Map(RULES.map((rule) => [rule, 0]));
  const bump = (rule, n = 1) =>
    defects.set(rule, defects.get(rule) + n);
  const counts = {
    elements: 0, times: 0, timesWithDatetime: 0,
    insDel: 0, abbrs: 0, abbrsWithTitle: 0,
    addresses: 0, blockquotes: 0, quotes: 0,
    citeAttrs: 0, datas: 0, meters: 0, progresses: 0,
    outputs: 0, dfns: 0, emphasis: 0,
    presentational: 0, codeLike: 0, markSubSup: 0,
    citeElements: 0, wbrs: 0, bdiBdo: 0,
    inlineLang: 0, htmlLang: 0, hiddenInline: 0,
    foreignElements: 0, customElements: 0,
  };
  const elements = [];

  /* Stack entries mirror elements (plus foreign
   * roots), the A140 contract: an HTML end tag never
   * reaches past a foreign root it does not name.
   * Each element records ordered parts (text chunks
   * and child indexes) for descendant text. */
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
    };
    const index = elements.length;
    elements.push(element);
    if (parent) {
      elements[parent.index].children.push(index);
      elements[parent.index].parts.push(index);
    }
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
    el.ancestorLang = parent
      ? (nonEmpty(parent.attrs.get("lang"))
          ? normToken(parent.attrs.get("lang"))
          : parent.ancestorLang)
      : "";
  }
  const exempt = (el) =>
    el.hiddenSubtree || el.ariaHiddenSubtree;

  /* Ordered descendant text, img alt included so an
   * image-only inline element is not "empty". */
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
  const hasAncestor = (el, pred) => {
    let node = el.parent === -1
      ? null : elements[el.parent];
    while (node) {
      if (pred(node)) return true;
      node = node.parent === -1
        ? null : elements[node.parent];
    }
    return false;
  };

  const dfnTerms = new Map();
  for (const el of elements) {
    if (el.custom) continue;
    const text = subtreeText(el);
    const textNorm = normText(text);
    const empty = textNorm === "";

    /* Inventory. */
    if (el.tag === "time") {
      counts.times += 1;
      if (el.attrs.has("datetime"))
        counts.timesWithDatetime += 1;
    } else if (el.tag === "ins" || el.tag === "del")
      counts.insDel += 1;
    else if (el.tag === "abbr") {
      counts.abbrs += 1;
      if (nonEmpty(el.attrs.get("title")))
        counts.abbrsWithTitle += 1;
    } else if (el.tag === "address")
      counts.addresses += 1;
    else if (el.tag === "blockquote")
      counts.blockquotes += 1;
    else if (el.tag === "q") counts.quotes += 1;
    else if (el.tag === "data") counts.datas += 1;
    else if (el.tag === "meter") counts.meters += 1;
    else if (el.tag === "progress")
      counts.progresses += 1;
    else if (el.tag === "output") counts.outputs += 1;
    else if (el.tag === "dfn") counts.dfns += 1;
    else if (el.tag === "em" || el.tag === "strong")
      counts.emphasis += 1;
    else if (["b", "i", "u", "s", "small"]
        .includes(el.tag))
      counts.presentational += 1;
    else if (["code", "kbd", "samp", "var"]
        .includes(el.tag))
      counts.codeLike += 1;
    else if (["mark", "sub", "sup"].includes(el.tag))
      counts.markSubSup += 1;
    else if (el.tag === "cite")
      counts.citeElements += 1;
    else if (el.tag === "wbr") counts.wbrs += 1;
    else if (el.tag === "bdi" || el.tag === "bdo")
      counts.bdiBdo += 1;
    if (CITE_ATTR_TAGS.has(el.tag) &&
        el.attrs.has("cite"))
      counts.citeAttrs += 1;
    if (EMPTY_TAGS.has(el.tag) && exempt(el))
      counts.hiddenInline += 1;

    /* time / ins / del datetime grammar. */
    if (DATETIME_TAGS.has(el.tag) &&
        el.attrs.has("datetime") &&
        datetimeKind(el.attrs.get("datetime")) === null)
      bump("time-datetime-invalid");
    if (el.tag === "time") {
      if (empty) bump("time-empty");
      else if (!el.attrs.has("datetime")) {
        if (datetimeKind(text.trim()) === null)
          bump("time-text-not-datetime");
      } else {
        const dt = (el.attrs.get("datetime") ?? "")
          .trim();
        const kind = datetimeKind(dt);
        if (kind === "date" || kind === "local" ||
            kind === "global" || kind === "month" ||
            kind === "week") {
          const dtDate = dt.slice(0, 10);
          const isoInText =
            /\b\d{4,}-\d{2}-\d{2}\b/.exec(text);
          const bareYear = /^\s*(\d{4})\s*$/.exec(text);
          if ((isoInText && (kind === "date" ||
                kind === "local" || kind === "global") &&
              isoInText[0] !== dtDate) ||
              (bareYear && bareYear[1] !== dt.slice(0, 4)))
            bump("time-datetime-text-mismatch");
        }
      }
    }

    /* abbr expansion. */
    if (el.tag === "abbr") {
      if (empty) bump("abbr-empty");
      const title = el.attrs.get("title");
      if (!nonEmpty(title)) bump("abbr-title-missing");
      else if (!empty && normText(title) === textNorm)
        bump("abbr-title-redundant");
    }

    /* address content model. */
    if (el.tag === "address") {
      if (empty) bump("address-empty");
      for (const node of descendants(el))
        if (ADDRESS_FORBIDDEN.has(node.tag))
          bump("address-forbidden-descendant");
    }

    /* blockquote / q and cite URLs. */
    if (CITE_ATTR_TAGS.has(el.tag) &&
        el.attrs.has("cite")) {
      const cite = el.attrs.get("cite") ?? "";
      const probe = cite.trim().toLowerCase()
        .replace(/^[\u0000-\u0020]+/, "")
        .replace(/[\t\r\n]/g, "");
      if (!nonEmpty(cite) ||
          /[\s\u0000-\u001f\u007f]/.test(cite.trim()) ||
          /^(?:javascript|data|vbscript):/.test(probe))
        bump("cite-url-invalid");
    }
    if (el.tag === "blockquote" && empty)
      bump("blockquote-empty");
    if (el.tag === "q") {
      if (empty) bump("q-empty");
      else if (!exempt(el) &&
          /^["'“”‘’«»]/.test(text.trim()) &&
          /["'“”‘’«»]$/.test(text.trim()) &&
          text.trim().length > 1)
        bump("q-manual-quote-marks");
    }

    /* data machine value. */
    if (el.tag === "data") {
      if (!el.attrs.has("value"))
        bump("data-value-missing");
      if (empty) bump("data-empty");
      else if (el.attrs.has("value")) {
        const valueNum =
          parseNumber(el.attrs.get("value"));
        const textNum = parseNumber(text);
        if (valueNum !== null && textNum !== null &&
            valueNum !== textNum)
          bump("data-value-text-mismatch");
      }
    }

    /* meter coherence under spec defaults. */
    if (el.tag === "meter") {
      const names = ["value", "min", "max", "low",
        "high", "optimum"];
      const nums = {};
      let invalid = 0;
      for (const name of names) {
        if (!el.attrs.has(name)) continue;
        const n = parseNumber(el.attrs.get(name));
        if (n === null) invalid += 1;
        else nums[name] = n;
      }
      if (invalid > 0) bump("meter-value-invalid",
        invalid);
      else {
        const min = nums.min ?? 0;
        const max = nums.max ?? 1;
        const value = nums.value ?? 0;
        const low = nums.low ?? min;
        const high = nums.high ?? max;
        const optimum = nums.optimum ??
          (min + max) / 2;
        if (min > max || value < min || value > max ||
            low < min || low > max || high < min ||
            high > max || low > high ||
            optimum < min || optimum > max)
          bump("meter-range-incoherent");
      }
    }

    /* progress coherence; absent value is
     * indeterminate and legitimate. */
    if (el.tag === "progress") {
      let invalid = 0;
      let value = null, max = 1;
      if (el.attrs.has("max")) {
        const n = parseNumber(el.attrs.get("max"));
        if (n === null || n <= 0) invalid += 1;
        else max = n;
      }
      if (el.attrs.has("value")) {
        const n = parseNumber(el.attrs.get("value"));
        if (n === null) invalid += 1;
        else value = n;
      }
      if (invalid > 0)
        bump("progress-value-invalid", invalid);
      else if (value !== null &&
          (value < 0 || value > max))
        bump("progress-range-incoherent");
    }

    if (el.tag === "output" && empty)
      bump("output-empty");

    /* dfn definitions. */
    if (el.tag === "dfn") {
      if (empty) bump("dfn-empty");
      if (hasAncestor(el, (node) => node.tag === "dfn"))
        bump("dfn-nested");
      const term = nonEmpty(el.attrs.get("title"))
        ? normText(el.attrs.get("title")) : textNorm;
      if (term)
        dfnTerms.set(term,
          (dfnTerms.get(term) ?? 0) + 1);
    }

    /* Inline emptiness family. */
    if (EMPTY_TAGS.has(el.tag) && empty && !exempt(el))
      bump("inline-semantic-empty");

    /* Redundant same-tag emphasis nesting. */
    if (NESTING_TAGS.has(el.tag) && !empty &&
        !exempt(el) && el.parent !== -1) {
      const parent = elements[el.parent];
      if (parent.tag === el.tag &&
          normText(subtreeText(parent)) === textNorm)
        bump("emphasis-redundant-nesting");
    }

    /* <u> / link confusion, one count per <u>. */
    if (el.tag === "u" && !exempt(el) &&
        (hasAncestor(el, (node) => node.tag === "a" &&
            node.attrs.has("href")) ||
          descendants(el).some((node) =>
            node.tag === "a" &&
            node.attrs.has("href"))))
      bump("underline-link-confusion");

    /* cite element holding a raw URL. */
    if (el.tag === "cite" && !empty &&
        (/^(?:https?:\/\/|www\.)/.test(textNorm) ||
          textNorm.includes("://")))
      bump("cite-text-is-url");

    /* Inline lang change. <html lang> presence is
     * A87's; empty lang means unknown and is exempt. */
    if (el.tag === "html") {
      if (nonEmpty(el.attrs.get("lang")))
        counts.htmlLang += 1;
    } else if (el.attrs.has("lang")) {
      counts.inlineLang += 1;
      const lang = normToken(el.attrs.get("lang"));
      if (lang) {
        if (!LANG_RE.test(lang)) bump("lang-invalid");
        else if (el.ancestorLang &&
            lang === el.ancestorLang)
          bump("lang-redundant");
      }
    }
    if (el.attrs.has("lang") &&
        el.attrs.has("xml:lang") &&
        normToken(el.attrs.get("lang")) !==
          normToken(el.attrs.get("xml:lang")))
      bump("lang-xml-mismatch");

    if (el.tag === "bdo") {
      const dir = normToken(el.attrs.get("dir"));
      if (dir !== "ltr" && dir !== "rtl")
        bump("bdo-dir-invalid");
    }
  }
  for (const n of dfnTerms.values())
    if (n > 1)
      bump("dfn-duplicate-definition", n - 1);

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
  return "text-semantics/" + finding.rule + ": " +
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
    tsPages: 0, tsElements: 0, tsTimes: 0,
    tsTimesWithDatetime: 0, tsInsDel: 0, tsAbbrs: 0,
    tsAbbrsWithTitle: 0, tsAddresses: 0,
    tsBlockquotes: 0, tsQuotes: 0, tsCiteAttrs: 0,
    tsDatas: 0, tsMeters: 0, tsProgresses: 0,
    tsOutputs: 0, tsDfns: 0, tsEmphasis: 0,
    tsPresentational: 0, tsCodeLike: 0,
    tsMarkSubSup: 0, tsCiteElements: 0, tsWbrs: 0,
    tsBdiBdo: 0, tsInlineLang: 0, tsHtmlLang: 0,
    tsHiddenInline: 0, tsForeignElements: 0,
    tsCustomElements: 0, tsKnownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.tsPages = files.length;
  if (files.length === 0)
    findings.push({ check: "text-semantics",
      path: "site",
      detail: "text-semantics/inventory: " +
        "1 occurrence(s)" });
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep)
        .join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "text-semantics",
        path: rel,
        detail: "text-semantics/inventory: " +
        "1 occurrence(s)" });
      continue;
    }
    const { counts, violations } = auditPage(html);
    summary.tsElements += counts.elements;
    summary.tsTimes += counts.times;
    summary.tsTimesWithDatetime +=
      counts.timesWithDatetime;
    summary.tsInsDel += counts.insDel;
    summary.tsAbbrs += counts.abbrs;
    summary.tsAbbrsWithTitle += counts.abbrsWithTitle;
    summary.tsAddresses += counts.addresses;
    summary.tsBlockquotes += counts.blockquotes;
    summary.tsQuotes += counts.quotes;
    summary.tsCiteAttrs += counts.citeAttrs;
    summary.tsDatas += counts.datas;
    summary.tsMeters += counts.meters;
    summary.tsProgresses += counts.progresses;
    summary.tsOutputs += counts.outputs;
    summary.tsDfns += counts.dfns;
    summary.tsEmphasis += counts.emphasis;
    summary.tsPresentational += counts.presentational;
    summary.tsCodeLike += counts.codeLike;
    summary.tsMarkSubSup += counts.markSubSup;
    summary.tsCiteElements += counts.citeElements;
    summary.tsWbrs += counts.wbrs;
    summary.tsBdiBdo += counts.bdiBdo;
    summary.tsInlineLang += counts.inlineLang;
    summary.tsHtmlLang += counts.htmlLang;
    summary.tsHiddenInline += counts.hiddenInline;
    summary.tsForeignElements += counts.foreignElements;
    summary.tsCustomElements += counts.customElements;
    const applied = applyKnownLegacy(rel, violations,
      html);
    summary.tsKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "text-semantics",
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
        "tools/text-semantics-audit.js " +
        "[--root DIR] [--json]");
      return 0;
    } else {
      console.error("text-semantics-audit: " +
        "unknown argument: " + argv[i]);
      console.error("Usage: node " +
        "tools/text-semantics-audit.js " +
        "[--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("text-semantics-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  html pages: " + s.tsPages +
      "; elements: " + s.tsElements +
      "; time: " + s.tsTimes +
      " (datetime " + s.tsTimesWithDatetime + ")" +
      "; ins/del: " + s.tsInsDel +
      "; abbr: " + s.tsAbbrs +
      " (title " + s.tsAbbrsWithTitle + ")" +
      "; address: " + s.tsAddresses +
      "; blockquote: " + s.tsBlockquotes +
      "; q: " + s.tsQuotes +
      "; cite attrs: " + s.tsCiteAttrs +
      "; data: " + s.tsDatas +
      "; meter: " + s.tsMeters +
      "; progress: " + s.tsProgresses +
      "; output: " + s.tsOutputs +
      "; dfn: " + s.tsDfns);
    console.log("  em/strong: " + s.tsEmphasis +
      "; b/i/u/s/small: " + s.tsPresentational +
      "; code/kbd/samp/var: " + s.tsCodeLike +
      "; mark/sub/sup: " + s.tsMarkSubSup +
      "; cite elements: " + s.tsCiteElements +
      "; wbr: " + s.tsWbrs +
      "; bdi/bdo: " + s.tsBdiBdo +
      "; inline lang: " + s.tsInlineLang +
      "; html lang: " + s.tsHtmlLang +
      "; hidden inline (emptiness-exempt): " +
      s.tsHiddenInline +
      "; foreign elements skipped: " +
      s.tsForeignElements +
      "; custom elements: " + s.tsCustomElements);
    console.log("  known-legacy pinned occurrences: " +
      s.tsKnownLegacy);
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
