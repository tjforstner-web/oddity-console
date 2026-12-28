"use strict";
/* ApexVoidX A130: focus/tabindex semantics audit over
 * site/ HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the `focus-semantics`
 * check and runnable standalone, the same integration
 * shape as the A87/A122/A124/A126/A128 audits.
 * Fail-closed: every rule below produces a named
 * finding with a count; findings carry page path +
 * rule name + counts only, never attribute values, ids,
 * class names, link text, or hrefs (a value could carry
 * anything).
 *
 * Coverage was checked against the existing gate
 * first. A87 owns accessible naming, duplicate ids, and
 * heading order; it never judged tab order. A100 owns
 * interactive-content nesting. A122 owns form/input
 * semantics, including autofocus duplicates among form
 * controls (input/select/textarea/button) and autofocus
 * on a hidden input. A124 owns whether attributes
 * apply at all (tabindex/accesskey are global, counted
 * without judging values; autofocus applicability is
 * its table). A126 owns aria semantics, including
 * focusable elements inside aria-hidden subtrees
 * (native focusables and tabindex >= 0, exempting
 * hidden/inert subtrees, disabled controls, and
 * tabindex="-1"). None of them judged tabindex values,
 * whether explicit focus intent survives the hidden/
 * inert/inline-display patterns detectable statically,
 * accesskey grammar or collisions, autofocus coherence
 * beyond form controls, contenteditable values, the
 * boolean-attribute trap on hidden/inert, or skip-link
 * target resolution — where browsers fail silently: a
 * positive tabindex quietly reorders the whole page's
 * tab sequence, an invalid tabindex is dropped to the
 * default, a skip link to a non-focusable target moves
 * nothing in some browsers, and hidden="false" still
 * hides. A130 owns exactly that surface, with rule
 * ownership split so no defect is double-counted
 * against A122/A126 (named per rule below).
 *
 * Definitions. Natively interactive: a/area with href,
 * button, input whose type is not hidden (an unknown
 * type falls back to text, as in browsers), select,
 * textarea, summary, iframe, audio/video with controls,
 * or contenteditable not set to "false". Tabbable:
 * natively interactive or valid tabindex >= 0, not
 * disabled, no valid tabindex < 0, and not in a hidden
 * subtree. A hidden subtree is the element or an
 * ancestor carrying the hidden attribute (any value —
 * hidden="false" still hides), the inert attribute, or
 * an inline style whose last display declaration is
 * none or whose last visibility declaration is hidden/
 * collapse. Class-based hiding is not judged: resolving
 * it needs the cascade, and responsive utility classes
 * (hidden below a breakpoint, shown above it) are a
 * legitimate pattern static markup cannot settle.
 * Native focusables inside a hidden subtree are not a
 * defect by themselves — the closed-drawer pattern
 * toggles hidden at runtime; only explicit focus intent
 * (tabindex/accesskey/autofocus) defeated by hiding is
 * judged. A skip link is an <a> whose class carries a
 * skip token or whose text begins with "skip".
 * House rules stricter than the HTML minimum are named
 * as such (no positive tabindex, tabindex only 0/-1,
 * no redundant tabindex, skip target focusable).
 *
 * Rules (count = defects of that class on the page):
 *   tabindex-invalid   a tabindex value that is not an
 *                      integer (trimmed, optional sign,
 *                      digits only): browsers drop it
 *                      to the default, so the written
 *                      intent does nothing.
 *   tabindex-positive  tabindex > 0. House rule: a
 *                      positive tabindex jumps the
 *                      element ahead of the whole
 *                      document-order tab sequence.
 *   tabindex-negative-excess
 *                      tabindex < -1. House rule: only
 *                      -1 (programmatic focus) is
 *                      written; browsers clamp the
 *                      rest to -1, hiding drift.
 *   tabindex-redundant tabindex="0" on an element
 *                      already tabbable natively
 *                      (outside a hidden subtree):
 *                      the attribute restates the
 *                      default and rots when the
 *                      element changes.
 *   tabindex-on-disabled
 *                      a valid tabindex on a disabled
 *                      button/input/select/textarea/
 *                      fieldset/optgroup/option:
 *                      disabled elements are not
 *                      focusable, tabindex is ignored.
 *   interactive-removed-from-tab-order
 *                      a natively interactive element
 *                      with tabindex="-1": reachable
 *                      by pointer, removed from the
 *                      keyboard sequence. Exempt:
 *                      disabled, hidden-subtree, and
 *                      aria-hidden-subtree elements
 *                      (removal is the point there),
 *                      roving-tabindex widget roles
 *                      (tab, menuitem family, option,
 *                      radio, treeitem, gridcell),
 *                      and skip links (owned by
 *                      skip-link-not-tabbable).
 *   noninteractive-tab-stop
 *                      tabindex="0" on an element that
 *                      is not natively interactive,
 *                      carries no interactive role,
 *                      and is not a named region/group
 *                      (the scrollable-region
 *                      pattern): a tab stop that does
 *                      nothing. Hidden-subtree
 *                      elements are exempt (not a tab
 *                      stop; focus-intent-in-hidden-
 *                      subtree owns them).
 *   focus-intent-in-hidden-subtree
 *                      explicit focus intent — valid
 *                      tabindex >= 0 or a non-empty
 *                      accesskey — on an element in a
 *                      hidden subtree (hidden/inert/
 *                      inline display:none or
 *                      visibility:hidden), counted
 *                      once per element: the intent is
 *                      statically defeated. Autofocus
 *                      in a hidden subtree is owned by
 *                      autofocus-incoherent.
 *   aria-hidden-focus-intent
 *                      tabindex="-1" or a non-empty
 *                      accesskey on an element in an
 *                      aria-hidden="true" subtree that
 *                      is not otherwise hidden and not
 *                      disabled: programmatic focus or
 *                      a keyboard shortcut into content
 *                      hidden from assistive
 *                      technology. A126 owns native
 *                      focusables and tabindex >= 0
 *                      there, so an accesskey on a
 *                      natively focusable element is
 *                      A126's finding, not repeated.
 *   accesskey-invalid  an accesskey that is empty,
 *                      repeats a token, or carries a
 *                      token that is not exactly one
 *                      Unicode code point, counted
 *                      once per element.
 *   accesskey-duplicate
 *                      the same accesskey token
 *                      (ASCII case-insensitive)
 *                      claimed by more than one
 *                      element, counted per excess
 *                      claim: the shortcut is
 *                      ambiguous.
 *   autofocus-duplicate
 *                      autofocus excess beyond what
 *                      A122 already counts: A122 owns
 *                      duplicates among form controls;
 *                      this counts the remaining
 *                      excess when autofocus also sits
 *                      on contenteditable or other
 *                      non-control elements (total
 *                      autofocus minus the larger of
 *                      1 and the control count, when
 *                      positive), so the gate never
 *                      double-reports one excess.
 *   autofocus-incoherent
 *                      autofocus on an element that
 *                      cannot receive focus statically:
 *                      disabled, or in a hidden
 *                      subtree. Judged only where
 *                      autofocus applies (button/
 *                      input/select/textarea/
 *                      contenteditable; applicability
 *                      elsewhere is A124) and excluding
 *                      input type=hidden (A122).
 *                      Autofocus in an aria-hidden
 *                      subtree is A126's finding.
 *   skip-link-target-missing
 *                      a skip link whose href is not a
 *                      same-page fragment, whose
 *                      fragment is empty, or whose
 *                      fragment resolves to no id on
 *                      the page.
 *   skip-link-target-not-focusable
 *                      a skip link whose target exists
 *                      but cannot receive focus: no
 *                      valid tabindex, not natively
 *                      interactive, not
 *                      contenteditable. House rule:
 *                      the target carries
 *                      tabindex="-1" so activating the
 *                      link actually moves focus, in
 *                      every browser.
 *   skip-link-not-first
 *                      a tabbable skip link preceded in
 *                      document order by a tabbable
 *                      non-skip element: keyboard
 *                      users tab past other stops
 *                      before reaching the bypass.
 *   skip-link-not-tabbable
 *                      a skip link removed from the tab
 *                      order (tabindex="-1") or in a
 *                      hidden subtree. An aria-hidden
 *                      skip link is A126's finding.
 *   skip-link-duplicate
 *                      each skip link beyond the first
 *                      on a page.
 *   contenteditable-invalid
 *                      a contenteditable value outside
 *                      "", "true", "false",
 *                      "plaintext-only" (trimmed,
 *                      ASCII case-insensitive):
 *                      browsers fall back to editable,
 *                      so a mistyped "false" leaves
 *                      the element editable and
 *                      tabbable.
 *   hidden-value-invalid
 *                      a hidden attribute value outside
 *                      "", "hidden", "until-found":
 *                      hidden="false" still hides.
 *   inert-value-invalid
 *                      an inert attribute value that is
 *                      neither "" nor "inert" (the
 *                      A122 boolean-attribute
 *                      convention): inert="false"
 *                      still inerts.
 *
 * Skip-link absence is not judged: the scope is
 * presence/target coherence where a skip link exists,
 * and the real-tree skip-link inventory is pinned in
 * the A130 tests instead. Global focus attributes on
 * custom elements are judged (tabindex/accesskey/
 * autofocus/contenteditable/hidden/inert are host-
 * element semantics in the light DOM, unlike the
 * component-internal attributes A124/A126 count only);
 * a custom element is never natively interactive here.
 * SVG/MathML foreign content is skipped, as in
 * A87/A122/A124/A126/A128.
 *
 * Known-legacy pins: measured on the f4a810a tree
 * (21 pages, 7 tabindex attributes, all -1; 12 skip
 * links; 0 accesskey, 0 autofocus, 0 inert, 0
 * contenteditable, 12 hidden attributes, 0 inline
 * display/visibility styles), the only defects are
 * pinned exactly below, zero site/ bytes changed:
 *   - the seven compiled legacy directory pages
 *     (site/annexation, disclosure, faq, gallery, log,
 *     projects, story index.html): each skip link
 *     targets a <div id="content"> with no tabindex
 *     (skip-link-target-not-focusable 1 each). Compiled
 *     React SSR output with no source in this repo,
 *     never hand-edited; fixing it — tabindex="-1" on
 *     the target, or a <main tabindex="-1"> as the five
 *     hand-written pages already have — is an owner
 *     cleanup at the source/rebuild, not changed here.
 *     Marker-scoped to the compiled skip anchor's
 *     focus:not-sr-only utility class.
 * The five hand-written skip links (home, intelligence,
 * research, domains, domains/crypto) target a
 * <main id="content" tabindex="-1"> and are clean.
 * Pin shrinkage, growth, or any new class is a
 * finding, never re-pinned to pass. A markerless page
 * at a pinned path (the release fixtures build such
 * shells) is judged unpinned, so a defect cannot hide
 * there either.
 *
 * Limits: static markup only, a hand-rolled tokenizer
 * in the A87/A122/A124/A126/A128 shape, not a
 * spec-complete parser. No DOM is built and no CSS
 * cascade is resolved, so JS-created or JS-repaired
 * focusables, runtime hidden/inert toggling, class- or
 * stylesheet-based hiding (including responsive
 * utility classes and sr-only patterns), shadow DOM,
 * custom-element internals, actual tab order, focus
 * visibility, keyboard behaviour, screen-reader
 * announcement, and physical-device behaviour (owner
 * item A8) are invisible and unproven. A disabled
 * fieldset barring descendant controls is not modelled
 * (only an element's own disabled attribute). <template>
 * and <noscript> contents are audited as markup, as in
 * the earlier audits, although template contents are
 * inert until cloned. Same-model tooling is not
 * independent verification; integration is not
 * intelligence; no rating claim follows.
 *
 * Usage:
 *   node tools/focus-semantics-audit.js
 *     [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/focus-semantics-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");
const { KNOWN_ROLES } =
  require("./aria-semantics-audit.js");

const RULES = [
  "tabindex-invalid", "tabindex-positive",
  "tabindex-negative-excess", "tabindex-redundant",
  "tabindex-on-disabled",
  "interactive-removed-from-tab-order",
  "noninteractive-tab-stop",
  "focus-intent-in-hidden-subtree",
  "aria-hidden-focus-intent", "accesskey-invalid",
  "accesskey-duplicate", "autofocus-duplicate",
  "autofocus-incoherent", "skip-link-target-missing",
  "skip-link-target-not-focusable",
  "skip-link-not-first", "skip-link-not-tabbable",
  "skip-link-duplicate", "contenteditable-invalid",
  "hidden-value-invalid", "inert-value-invalid",
];

const INTERACTIVE_ROLES = new Set([
  "button", "link", "checkbox", "radio", "switch",
  "tab", "menuitem", "menuitemcheckbox",
  "menuitemradio", "option", "textbox", "searchbox",
  "combobox", "listbox", "slider", "spinbutton",
  "scrollbar", "treeitem", "gridcell",
]);
const ROVING_ROLES = new Set([
  "tab", "menuitem", "menuitemcheckbox",
  "menuitemradio", "option", "radio", "treeitem",
  "gridcell",
]);
const DISABLED_TAGS = new Set(["button", "input",
  "select", "textarea", "fieldset", "optgroup",
  "option"]);
const AUTOFOCUS_TAGS = new Set(["button", "input",
  "select", "textarea"]);
const CONTENTEDITABLE_VALUES = new Set(
  ["", "true", "false", "plaintext-only"]);
const HIDDEN_VALUES = new Set(
  ["", "hidden", "until-found"]);

/* Exact known-legacy counts, keyed by repo-relative
 * page path; see header. Marker-scoped like
 * A124/A126/A128: a pin binds only a page carrying the
 * marker markup, so synthetic shell pages at the same
 * path do not trip a stale-pin finding, and a
 * markerless page is judged unpinned. */
const COMPILED_SKIP_MARKER = /focus:not-sr-only/;
const KNOWN_LEGACY = {};
const KNOWN_LEGACY_MARKERS = {};
for (const dir of ["annexation", "disclosure", "faq",
  "gallery", "log", "projects", "story"]) {
  const rel = "site/" + dir + "/index.html";
  KNOWN_LEGACY[rel] =
    { "skip-link-target-not-focusable": 1 };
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
 * contract as A87/A122/A124/A126/A128). Values are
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
/* Integer tabindex, or null when the attribute is
 * absent or not an integer. Surrounding whitespace is
 * trimmed, as in browsers' integer parsing; a fraction
 * or trailing junk is not an integer here. */
function parseTabindex(attrs) {
  if (!attrs.has("tabindex")) return null;
  const text = attrs.get("tabindex").trim();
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
function inputType(attrs) {
  return normToken(attrs.get("type")) || "text";
}
function isContentEditable(attrs) {
  return attrs.has("contenteditable") &&
    normToken(attrs.get("contenteditable")) !== "false";
}
function isNativeInteractive(el) {
  const { tag, attrs } = el;
  if (isContentEditable(attrs)) return true;
  switch (tag) {
    case "a": case "area": return attrs.has("href");
    case "button": case "select": case "textarea":
    case "summary": case "iframe": return true;
    case "input": return inputType(attrs) !== "hidden";
    case "audio": case "video":
      return attrs.has("controls");
    default: return false;
  }
}
function isDisabled(el) {
  return DISABLED_TAGS.has(el.tag) &&
    el.attrs.has("disabled");
}
/* Inline-style hiding: the last display / visibility
 * declaration wins, !important tolerated. Stylesheet
 * and class hiding are out of scope (see header). */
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
function selfHidden(el) {
  return el.attrs.has("hidden") || el.attrs.has("inert") ||
    styleHides(el.attrs);
}
function selfAriaHidden(el) {
  return normToken(el.attrs.get("aria-hidden")) === "true";
}

function auditPage(html) {
  const body = markup(String(html));
  const defects = new Map(RULES.map((rule) => [rule, 0]));
  const bump = (rule, n = 1) =>
    defects.set(rule, defects.get(rule) + n);
  const counts = {
    elements: 0, tabindexAttributes: 0, tabbable: 0,
    programmaticFocusable: 0, nativeInteractive: 0,
    accesskeyAttributes: 0, autofocusAttributes: 0,
    skipLinks: 0, hiddenAttributes: 0,
    inertAttributes: 0, contenteditableAttributes: 0,
    foreignElements: 0, customElements: 0,
  };
  const elements = [];
  const ids = new Map(); /* id -> first element index */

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
    const element = {
      tag, attrs, custom, text: "",
      parent: parent ? parent.index : -1,
      role: effectiveRole(attrs),
      tabindex: parseTabindex(attrs),
    };
    const index = elements.length;
    elements.push(element);
    const id = attrs.get("id");
    if (id && !ids.has(id)) ids.set(id, index);
    if (!VOID_TAGS.has(tag) && !selfClosing) {
      stack.push({ tag, foreign: false, index });
      if (tag === "textarea" || tag === "title")
        rawTextTag = tag;
    }
  }

  /* Ancestor-inclusive hidden / aria-hidden state. */
  for (const el of elements) {
    const parent = el.parent === -1
      ? null : elements[el.parent];
    el.hiddenSubtree = selfHidden(el) ||
      (parent ? parent.hiddenSubtree : false);
    el.ariaHiddenSubtree = selfAriaHidden(el) ||
      (parent ? parent.ariaHiddenSubtree : false);
    el.nativeInteractive = isNativeInteractive(el);
    el.disabled = isDisabled(el);
    el.tabbable = !el.disabled && !el.hiddenSubtree &&
      (el.tabindex !== null
        ? el.tabindex >= 0
        : el.nativeInteractive);
    el.skipLink = el.tag === "a" &&
      ((el.attrs.get("class") || "").split(/\s+/)
        .some((token) => /skip/i.test(token)) ||
        /^\s*skip\b/i.test(el.text));
  }

  /* Inventory. */
  for (const el of elements) {
    if (el.attrs.has("tabindex"))
      counts.tabindexAttributes += 1;
    if (el.tabbable) counts.tabbable += 1;
    if (el.tabindex === -1 && !el.disabled &&
        !el.hiddenSubtree)
      counts.programmaticFocusable += 1;
    if (el.nativeInteractive)
      counts.nativeInteractive += 1;
    if (el.attrs.has("accesskey"))
      counts.accesskeyAttributes += 1;
    if (el.attrs.has("autofocus"))
      counts.autofocusAttributes += 1;
    if (el.skipLink) counts.skipLinks += 1;
    if (el.attrs.has("hidden"))
      counts.hiddenAttributes += 1;
    if (el.attrs.has("inert"))
      counts.inertAttributes += 1;
    if (el.attrs.has("contenteditable"))
      counts.contenteditableAttributes += 1;
  }

  /* Tabindex value and coherence rules. */
  for (const el of elements) {
    const { attrs, tabindex } = el;
    if (attrs.has("tabindex") && tabindex === null)
      bump("tabindex-invalid");
    if (tabindex !== null && tabindex > 0)
      bump("tabindex-positive");
    if (tabindex !== null && tabindex < -1)
      bump("tabindex-negative-excess");
    if (tabindex !== null && el.disabled)
      bump("tabindex-on-disabled");
    if (tabindex === 0 && el.nativeInteractive &&
        !el.disabled && !el.hiddenSubtree)
      bump("tabindex-redundant");
    if (tabindex === -1 && el.nativeInteractive &&
        !el.disabled && !el.hiddenSubtree &&
        !el.ariaHiddenSubtree && !el.skipLink &&
        !ROVING_ROLES.has(el.role))
      bump("interactive-removed-from-tab-order");
    if (tabindex === 0 && !el.nativeInteractive &&
        !el.hiddenSubtree &&
        !INTERACTIVE_ROLES.has(el.role) &&
        !((el.role === "region" || el.role === "group") &&
          nonEmpty(attrs.get("aria-label"))))
      bump("noninteractive-tab-stop");
    const accesskey = attrs.get("accesskey");
    const focusIntent =
      (tabindex !== null && tabindex >= 0) ||
      nonEmpty(accesskey);
    if (focusIntent && el.hiddenSubtree)
      bump("focus-intent-in-hidden-subtree");
    if (!el.hiddenSubtree && !el.disabled &&
        el.ariaHiddenSubtree &&
        (tabindex === -1 ||
          (nonEmpty(accesskey) &&
            !el.nativeInteractive &&
            !(tabindex !== null && tabindex >= 0))))
      bump("aria-hidden-focus-intent");
    if (attrs.has("contenteditable") &&
        !CONTENTEDITABLE_VALUES.has(
          normToken(attrs.get("contenteditable"))))
      bump("contenteditable-invalid");
    if (attrs.has("hidden") &&
        !HIDDEN_VALUES.has(normToken(attrs.get("hidden"))))
      bump("hidden-value-invalid");
    if (attrs.has("inert")) {
      const value = normToken(attrs.get("inert"));
      if (value !== "" && value !== "inert")
        bump("inert-value-invalid");
    }
  }

  /* Accesskey grammar and collisions. Tokens are
   * claimed once per element per key; a token that is
   * not one code point claims nothing. */
  const accesskeyClaims = new Map();
  for (const el of elements) {
    if (!el.attrs.has("accesskey")) continue;
    const tokens = el.attrs.get("accesskey").trim()
      .split(/\s+/).filter(Boolean);
    const seen = new Set();
    let invalid = tokens.length === 0;
    for (const token of tokens) {
      const key = token.toLowerCase();
      if ([...token].length !== 1 || seen.has(key))
        invalid = true;
      seen.add(key);
    }
    if (invalid) bump("accesskey-invalid");
    for (const key of seen)
      if ([...key].length === 1)
        accesskeyClaims.set(key,
          (accesskeyClaims.get(key) || 0) + 1);
  }
  for (const claims of accesskeyClaims.values())
    if (claims > 1)
      bump("accesskey-duplicate", claims - 1);

  /* Autofocus: duplicate excess beyond A122's control
   * count, plus static incoherence. */
  let autofocusTotal = 0, autofocusControls = 0;
  for (const el of elements) {
    if (!el.attrs.has("autofocus")) continue;
    autofocusTotal += 1;
    if (AUTOFOCUS_TAGS.has(el.tag))
      autofocusControls += 1;
    const applicable = AUTOFOCUS_TAGS.has(el.tag) ||
      isContentEditable(el.attrs);
    const hiddenInput = el.tag === "input" &&
      inputType(el.attrs) === "hidden";
    if (applicable && !hiddenInput &&
        (el.disabled || el.hiddenSubtree))
      bump("autofocus-incoherent");
  }
  const autofocusExcess = autofocusTotal -
    Math.max(1, autofocusControls);
  if (autofocusExcess > 0)
    bump("autofocus-duplicate", autofocusExcess);

  /* Skip links: target resolution, target focusability,
   * tab-order position, duplicates. */
  const skipLinks = elements.filter((el) => el.skipLink);
  if (skipLinks.length > 1)
    bump("skip-link-duplicate", skipLinks.length - 1);
  for (const el of skipLinks) {
    if (el.tabindex === -1 || el.hiddenSubtree)
      bump("skip-link-not-tabbable");
    const href = (el.attrs.get("href") || "").trim();
    let target = null;
    if (href.startsWith("#") && href.length > 1) {
      let fragment = href.slice(1);
      try { fragment = decodeURIComponent(fragment); }
      catch { /* keep the raw fragment */ }
      const index = ids.get(fragment);
      if (index !== undefined) target = elements[index];
    }
    if (!target) {
      bump("skip-link-target-missing");
    } else if (target.tabindex === null &&
        !target.nativeInteractive) {
      bump("skip-link-target-not-focusable");
    }
    if (el.tabbable) {
      const at = elements.indexOf(el);
      const preceded = elements.slice(0, at).some(
        (other) => other.tabbable && !other.skipLink);
      if (preceded) bump("skip-link-not-first");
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
  return "focus-semantics/" + finding.rule + ": " +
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
    fcPages: 0, fcElements: 0,
    fcTabindexAttributes: 0, fcTabbable: 0,
    fcProgrammaticFocusable: 0, fcNativeInteractive: 0,
    fcAccesskeyAttributes: 0, fcAutofocusAttributes: 0,
    fcSkipLinks: 0, fcHiddenAttributes: 0,
    fcInertAttributes: 0, fcContenteditableAttributes: 0,
    fcForeignElements: 0, fcCustomElements: 0,
    fcKnownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.fcPages = files.length;
  if (files.length === 0)
    findings.push({ check: "focus-semantics",
      path: "site",
      detail: "focus-semantics/inventory: " +
        "1 occurrence(s)" });
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep)
        .join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "focus-semantics",
        path: rel,
        detail: "focus-semantics/inventory: " +
        "1 occurrence(s)" });
      continue;
    }
    const { counts, violations } = auditPage(html);
    summary.fcElements += counts.elements;
    summary.fcTabindexAttributes +=
      counts.tabindexAttributes;
    summary.fcTabbable += counts.tabbable;
    summary.fcProgrammaticFocusable +=
      counts.programmaticFocusable;
    summary.fcNativeInteractive +=
      counts.nativeInteractive;
    summary.fcAccesskeyAttributes +=
      counts.accesskeyAttributes;
    summary.fcAutofocusAttributes +=
      counts.autofocusAttributes;
    summary.fcSkipLinks += counts.skipLinks;
    summary.fcHiddenAttributes += counts.hiddenAttributes;
    summary.fcInertAttributes += counts.inertAttributes;
    summary.fcContenteditableAttributes +=
      counts.contenteditableAttributes;
    summary.fcForeignElements += counts.foreignElements;
    summary.fcCustomElements += counts.customElements;
    const applied = applyKnownLegacy(rel, violations,
      html);
    summary.fcKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "focus-semantics",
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
        "tools/focus-semantics-audit.js " +
        "[--root DIR] [--json]");
      return 0;
    } else {
      console.error("focus-semantics-audit: " +
        "unknown argument: " + argv[i]);
      console.error("Usage: node " +
        "tools/focus-semantics-audit.js " +
        "[--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("focus-semantics-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  html pages: " + s.fcPages +
      "; elements: " + s.fcElements +
      "; tabindex attributes: " +
      s.fcTabindexAttributes +
      "; tabbable: " + s.fcTabbable +
      "; programmatic-focusable (tabindex=-1): " +
      s.fcProgrammaticFocusable +
      "; natively interactive: " +
      s.fcNativeInteractive +
      "; accesskey attributes: " +
      s.fcAccesskeyAttributes +
      "; autofocus attributes: " +
      s.fcAutofocusAttributes +
      "; skip links: " + s.fcSkipLinks +
      "; hidden attributes: " + s.fcHiddenAttributes +
      "; inert attributes: " + s.fcInertAttributes +
      "; contenteditable attributes: " +
      s.fcContenteditableAttributes +
      "; foreign elements skipped: " +
      s.fcForeignElements +
      "; custom elements: " + s.fcCustomElements);
    console.log("  known-legacy pinned occurrences: " +
      s.fcKnownLegacy);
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
  INTERACTIVE_ROLES, ROVING_ROLES,
};
