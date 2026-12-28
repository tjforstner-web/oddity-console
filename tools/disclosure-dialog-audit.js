"use strict";
/* ApexVoidX A134: disclosure/dialog semantics audit
 * over site/ HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired
 * into tools/release-audit.js as the
 * `disclosure-dialog` check and runnable standalone,
 * the same integration shape as the A87/A100/A122/
 * A124/A126/A128/A130/A132 audits. Fail-closed: every
 * rule below produces a named finding with a count;
 * findings carry page path + rule name + counts only,
 * never attribute values, ids, or label text (a value
 * could carry anything).
 *
 * Coverage was checked against the existing gate
 * first. A87 owns accessible naming for <button> and
 * form controls, duplicate ids page-wide, and heading
 * order; it never judged summary naming or native
 * disclosure structure. A100 owns tag balance; a
 * <summary> outside <details> or a second <summary>
 * is balanced markup it does not judge. A122 owns
 * form/input semantics, including the method/
 * formmethod value grammar (get/post/dialog) without
 * judging whether a dialog method sits inside a
 * dialog it can close. A124 owns whether disclosure
 * attributes apply at all (open only on details/
 * dialog, name on details, popovertarget/
 * popovertargetaction on button/input, command/
 * commandfor on button, popover as a global
 * attribute) and counted their values without judging
 * them. A126 owns aria semantics (aria-expanded
 * grammar and role applicability, aria-modal only on
 * dialog/alertdialog, redundant roles such as
 * role="button" on summary, dangling aria-labelledby
 * references) without judging whether aria-expanded
 * agrees with the native open state. A130 owns focus
 * semantics (summary is natively tabbable) without
 * judging what a summary contains. None of them
 * judged the native disclosure/dialog content model,
 * where browsers and assistive technology fail by
 * silent repair: a summary that is not the first
 * child of its details is not the disclosure control
 * at all, a second summary is inert text, an
 * exclusive-accordion name group with two open
 * members closes one on parse, open="false" still
 * opens, a popovertarget naming a non-popover does
 * nothing when clicked, and a form method="dialog"
 * outside a dialog submits nowhere. A134 owns exactly
 * that surface, for native details/summary/dialog
 * markup, the popover attribute and its invokers,
 * command/commandfor invokers, and dialog-method
 * forms.
 *
 * House rules stricter than the HTML minimum are
 * named as such below (every details carries a
 * summary, no empty summary/details content/dialog/
 * popover, every dialog carries an accessible-name
 * attribute): like A122's explicit button type and
 * A132's no-empty-list rule, the implicit form (the
 * browser-supplied "Details" label, a JS-filled empty
 * shell) is where drift hides. A JS-populated shell
 * is pinned known-legacy, never silently exempt.
 *
 * Rules (count = defects of that class on the page):
 *   summary-parent-invalid
 *                      a summary whose parent is not
 *                      details: it is not a disclosure
 *                      control and announces as plain
 *                      text (or a button that toggles
 *                      nothing).
 *   details-summary-missing
 *                      a details with no summary child.
 *                      House rule: the browser supplies
 *                      a generic "Details" label that
 *                      names nothing about the content.
 *   details-summary-multiple
 *                      summary children of one details
 *                      beyond the first, counted per
 *                      excess summary: only the first
 *                      is the control, the rest are
 *                      inert.
 *   details-summary-position
 *                      the first summary child of a
 *                      details is not its first element
 *                      child (script/template children
 *                      may precede it): a summary that
 *                      is not first is not the control.
 *   summary-empty      a summary with no text, no image
 *                      alt, and no non-empty aria-label
 *                      or aria-labelledby: the control
 *                      announces with no name. A87 owns
 *                      <button> naming; summary naming
 *                      is judged here.
 *   summary-interactive-content
 *                      an interactive element (a/area
 *                      with href, button, details,
 *                      embed, iframe, input, label,
 *                      select, textarea, audio/video
 *                      with controls, img with usemap)
 *                      descended from a summary,
 *                      counted per such element: nested
 *                      interactive content inside the
 *                      button-role summary makes the
 *                      click target and the announced
 *                      role ambiguous. Heading content
 *                      inside summary is explicitly
 *                      allowed by HTML and not judged.
 *   details-content-empty
 *                      a details whose content beyond
 *                      its summary carries no text, no
 *                      image alt, and no interactive/
 *                      media element (script/template
 *                      and empty shell elements do not
 *                      fill it). House rule: expanding
 *                      it reveals nothing.
 *   details-open-invalid
 *                      a details open value that is
 *                      neither empty nor "open" (ASCII
 *                      case-insensitive): open="false"
 *                      is a boolean-attribute trap, the
 *                      disclosure still starts open.
 *   details-name-empty a details name attribute that is
 *                      empty or whitespace only: an
 *                      empty name joins no exclusive
 *                      accordion group, so the grouping
 *                      the markup reads as does not
 *                      happen.
 *   details-name-multiple-open
 *                      open details beyond the first in
 *                      one non-empty name group,
 *                      counted per excess member: an
 *                      exclusive accordion can hold one
 *                      open member, the rest close on
 *                      parse and the static markup
 *                      lies about the initial state.
 *   dialog-empty       a dialog carrying no text, no
 *                      image alt, and no interactive/
 *                      media element (script/template
 *                      and empty shell elements do not
 *                      fill it). House rule: a
 *                      JS-populated dialog shell is
 *                      pinned known-legacy, never
 *                      silently exempt.
 *   dialog-name-missing
 *                      a dialog with neither a non-empty
 *                      aria-label nor a non-empty
 *                      aria-labelledby. House rule: a
 *                      dialog announces by its name.
 *                      Whether aria-labelledby targets
 *                      exist is A126's dangling-
 *                      reference surface, not repeated
 *                      here; title alone does not count,
 *                      as in A87.
 *   dialog-open-invalid
 *                      a dialog open value that is
 *                      neither empty nor "open" (ASCII
 *                      case-insensitive), the same
 *                      boolean-attribute trap as
 *                      details-open-invalid.
 *   popover-value-invalid
 *                      a popover value outside "", auto,
 *                      manual, hint, matched exactly
 *                      after ASCII lowercasing
 *                      (enumerated attributes are not
 *                      trimmed; an invalid value falls
 *                      back to manual silently, losing
 *                      light-dismiss).
 *   popover-empty      an element carrying popover with
 *                      no text, no image alt, and no
 *                      interactive/media element, as
 *                      dialog-empty. House rule.
 *   popovertarget-unresolved
 *                      a popovertarget value (empty
 *                      included) naming no element id on
 *                      the page: the invoker does
 *                      nothing when activated. A124
 *                      owns where popovertarget applies;
 *                      A126 owns aria references; this
 *                      owns the native reference.
 *   popovertarget-not-popover
 *                      a popovertarget resolving to an
 *                      element that carries no popover
 *                      attribute: the invoker does
 *                      nothing. Duplicate ids resolve
 *                      to the first element, as in
 *                      browsers; the duplication itself
 *                      is A87's finding.
 *   popovertargetaction-invalid
 *                      a popovertargetaction value
 *                      outside show/hide/toggle, matched
 *                      exactly after ASCII lowercasing
 *                      (empty included): an invalid
 *                      value falls back to toggle
 *                      silently.
 *   popovertargetaction-without-target
 *                      a popovertargetaction with no
 *                      popovertarget attribute: the
 *                      action has nothing to act on.
 *   commandfor-unresolved
 *                      a commandfor value (empty
 *                      included) naming no element id
 *                      on the page, as
 *                      popovertarget-unresolved.
 *   command-value-invalid
 *                      a command value that is neither a
 *                      known command (show-modal, close,
 *                      request-close, show-popover,
 *                      hide-popover, toggle-popover,
 *                      matched exactly after ASCII
 *                      lowercasing) nor a custom command
 *                      (a "--" prefixed name): an
 *                      unknown command does nothing.
 *   command-target-mismatch
 *                      a known command whose resolved
 *                      target is the wrong kind:
 *                      show-modal/close/request-close
 *                      aimed at a non-dialog, or
 *                      show-popover/hide-popover/
 *                      toggle-popover aimed at an
 *                      element with no popover
 *                      attribute. Custom commands may
 *                      target anything and are not
 *                      judged here; an unresolved
 *                      target is commandfor-unresolved,
 *                      not double-counted.
 *   command-without-target
 *                      a command with no commandfor
 *                      attribute: the invoker commands
 *                      nothing.
 *   commandfor-without-command
 *                      a commandfor with no command
 *                      attribute: the target is named
 *                      but never commanded.
 *   aria-expanded-mismatch
 *                      an aria-expanded true/false on a
 *                      summary that disagrees with its
 *                      parent details open state
 *                      (presence of open, whatever its
 *                      value). The native control
 *                      already exposes the state; a
 *                      contradicting aria-expanded
 *                      announces the opposite. A126 owns
 *                      the grammar and applicability;
 *                      values other than true/false are
 *                      its finding, skipped here.
 *   disclosure-role-incoherent
 *                      an explicit role contradicting the
 *                      native disclosure structure,
 *                      counted once per element:
 *                      role="dialog"/"alertdialog" on
 *                      details/summary, role="button"
 *                      on details/dialog, or
 *                      role="group" on summary/dialog
 *                      (downgrading the control or the
 *                      dialog to a plain group). A126
 *                      owns redundant roles (role=
 *                      "button" on summary, role=
 *                      "group" on details, role=
 *                      "dialog" on dialog); this owns
 *                      the contradictions. An explicit
 *                      role="dialog" on a popover
 *                      element is a legitimate pattern
 *                      and is not judged.
 *   form-method-dialog-outside-dialog
 *                      a form method="dialog" or a
 *                      submitter formmethod="dialog"
 *                      (ASCII case-insensitive) with no
 *                      dialog ancestor: there is no
 *                      dialog to close, so submission
 *                      does nothing. A122 owns the
 *                      method value grammar; this owns
 *                      the ancestor coherence. A form=
 *                      association into a dialog is not
 *                      modelled (see limits).
 *
 * Not judged, by design: attributes on custom
 * elements, counted only, as in A124/A126/A132 (a
 * custom element may still be a popover/command
 * target, judged by its tag and popover attribute,
 * because the invoker's reference resolves to it
 * whatever it is). SVG/MathML foreign content is
 * skipped, as in the earlier audits, so disclosure
 * markup inside inline SVG is out of scope. Whether
 * summary or dialog text is meaningful, whether a
 * dialog should be modal, and aria-modal coherence
 * with runtime showModal() state are not judged;
 * A126 owns aria-modal applicability. Obsolete or
 * inapplicable disclosure attributes are already
 * A124 findings and are not repeated.
 *
 * Known-legacy pins: measured on the 363841e tree
 * (21 pages, 3199 elements, 12 details, 12 summaries,
 * 1 dialog, 0 popover/invoker/command attributes),
 * the only defect is pinned exactly below, zero
 * site/ bytes changed:
 *   - site/research/index.html: its sheet <dialog> is
 *     empty in static markup (dialog-empty 1); the
 *     research sheet script populates it at runtime
 *     before showing it, the same JS-shell class as
 *     A132's pinned search-results list and A126's
 *     pinned dangling aria-labelledby on the same
 *     dialog. Hand-written source; rendering a static
 *     placeholder inside the dialog is an owner
 *     cleanup with its CACHE_VERSION bump; not
 *     changed here. Marker-scoped to the dialog's
 *     sheet id.
 * The hand-written FAQ disclosures are clean (12
 * details, first-child summaries, one open, no name
 * groups), and no compiled legacy page carries
 * details/summary/dialog markup at all, so no
 * compiled defect needed pinning and no compiled
 * file was hand-edited. Pin shrinkage, growth, or
 * any new class is a finding, never re-pinned to
 * pass. A markerless page at a pinned path (the
 * release fixtures build such shells) is judged
 * unpinned, so a defect cannot hide there either.
 *
 * Limits: static markup only, a hand-rolled tokenizer
 * in the A87/A100/A122/A124/A126/A128/A132 shape, not
 * a spec-complete parser. No DOM is built, so
 * JS-created or JS-populated disclosure content
 * (including the pinned sheet dialog filling at
 * runtime), runtime open/popover/modal state,
 * shadow DOM, custom-element internals, keyboard and
 * screen-reader announcement of expanded state, and
 * physical-device behaviour (owner item A8) are
 * invisible and unproven. There is no adoption-agency
 * or implied-end-tag reconstruction beyond the
 * tokenizer contract: stray content is judged where
 * it is written, not where a browser would move it.
 * <template> contents and <noscript> contents are
 * audited as markup, as in the earlier audits,
 * although template contents are inert until cloned;
 * a fragment root directly inside <template> (a
 * <summary> awaiting clone into a details) is exempt
 * from the parent rule, since a fragment has no
 * parent context. A submitter associated into a
 * dialog by a form= attribute rather than ancestry
 * is judged by ancestry only. The summary-required,
 * no-empty-shell, and dialog-name rules are house
 * rules stricter than the HTML minimum, named as
 * such above. Same-model tooling is not independent
 * verification; integration is not intelligence; no
 * rating claim follows.
 *
 * Usage:
 *   node tools/disclosure-dialog-audit.js
 *     [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/disclosure-dialog-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");
const { KNOWN_ROLES } =
  require("./aria-semantics-audit.js");

const RULES = [
  "summary-parent-invalid",
  "details-summary-missing",
  "details-summary-multiple",
  "details-summary-position",
  "summary-empty",
  "summary-interactive-content",
  "details-content-empty",
  "details-open-invalid",
  "details-name-empty",
  "details-name-multiple-open",
  "dialog-empty", "dialog-name-missing",
  "dialog-open-invalid",
  "popover-value-invalid", "popover-empty",
  "popovertarget-unresolved",
  "popovertarget-not-popover",
  "popovertargetaction-invalid",
  "popovertargetaction-without-target",
  "commandfor-unresolved", "command-value-invalid",
  "command-target-mismatch", "command-without-target",
  "commandfor-without-command",
  "aria-expanded-mismatch",
  "disclosure-role-incoherent",
  "form-method-dialog-outside-dialog",
];

const POPOVER_VALUES = new Set(["", "auto", "manual",
  "hint"]);
const POPOVERTARGET_ACTIONS = new Set(["show", "hide",
  "toggle"]);
const DIALOG_COMMANDS = new Set(["show-modal", "close",
  "request-close"]);
const POPOVER_COMMANDS = new Set(["show-popover",
  "hide-popover", "toggle-popover"]);
const KNOWN_COMMANDS = new Set([...DIALOG_COMMANDS,
  ...POPOVER_COMMANDS]);
/* Elements whose presence fills a disclosure shell
 * even without text (see header). */
const CONTENT_ELEMENTS = new Set(["a", "area", "audio",
  "button", "canvas", "details", "embed", "iframe",
  "img", "input", "object", "select", "summary",
  "textarea", "video"]);

/* Exact known-legacy counts, keyed by repo-relative
 * page path; see header. Marker-scoped like
 * A124/A126/A128/A132: a pin binds only a page
 * carrying the marker markup, so synthetic shell
 * pages at the same path do not trip a stale-pin
 * finding, and a markerless page is judged
 * unpinned. */
const KNOWN_LEGACY = {
  "site/research/index.html": { "dialog-empty": 1 },
};
const KNOWN_LEGACY_MARKERS = {
  "site/research/index.html":
    /<dialog\b[^>]*\bid\s*=\s*(?:"sheet"|'sheet')/,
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
 * contract as A87/A100/A122/A124/A126/A128/A132).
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
    elements: 0, details: 0, summaries: 0, dialogs: 0,
    popovers: 0, openDetails: 0, openDialogs: 0,
    namedDetails: 0, nameGroups: 0,
    popovertargetInvokers: 0,
    popovertargetactionAttributes: 0,
    commandInvokers: 0, commandforAttributes: 0,
    ariaExpandedSummaries: 0, dialogFormMethods: 0,
    roleDialog: 0, foreignElements: 0,
    customElements: 0,
  };
  const elements = [];

  /* Stack entries mirror elements (plus foreign
   * roots): {tag, foreign, index}. An HTML end tag
   * never reaches past a foreign root it does not
   * name (A122/A124/A126/A128/A132 contract). */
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
  const descendants = (index) => {
    const out = [];
    const walk = (at) => {
      for (const child of elements[at].children) {
        out.push(child);
        walk(child);
      }
    };
    walk(index);
    return out;
  };
  /* Content beyond empty shells: descendant text,
   * image alt, or an interactive/media element.
   * Script/template subtrees do not fill a shell.
   * excludeChild drops one child subtree (the
   * summary, when judging details content). */
  const hasContent = (index, excludeChild = -1) => {
    const el = elements[index];
    if (nonEmpty(el.directText)) return true;
    for (const child of el.children) {
      if (child === excludeChild) continue;
      const childEl = elements[child];
      if (childEl.tag === "script" ||
          childEl.tag === "template") continue;
      if (nonEmpty(childEl.text) || childEl.imgAlt)
        return true;
      if (CONTENT_ELEMENTS.has(childEl.tag)) return true;
      if (descendants(child).some((d) =>
          CONTENT_ELEMENTS.has(elements[d].tag) &&
          !ancestors(d).some((a) =>
            elements[a].tag === "template" &&
            a !== index)))
        return true;
    }
    return false;
  };
  const isInteractive = (el) => {
    switch (el.tag) {
      case "a": case "area":
        return el.attrs.has("href");
      case "audio": case "video":
        return el.attrs.has("controls");
      case "img":
        return el.attrs.has("usemap");
      case "button": case "details": case "embed":
      case "iframe": case "input": case "label":
      case "select": case "textarea":
        return true;
      default:
        return false;
    }
  };
  /* First element per id, as browsers resolve
   * references; empty id="" is not an id. */
  const byId = new Map();
  elements.forEach((el, index) => {
    const id = el.attrs.get("id");
    if (typeof id === "string" && id !== "" &&
        !byId.has(id))
      byId.set(id, index);
  });

  /* Inventory. */
  const nameGroupSet = new Set();
  elements.forEach((el) => {
    switch (el.tag) {
      case "details":
        counts.details += 1;
        if (el.attrs.has("open")) counts.openDetails += 1;
        if (el.attrs.has("name")) {
          counts.namedDetails += 1;
          if (nonEmpty(el.attrs.get("name")))
            nameGroupSet.add(el.attrs.get("name"));
        }
        break;
      case "summary": counts.summaries += 1; break;
      case "dialog":
        counts.dialogs += 1;
        if (el.attrs.has("open")) counts.openDialogs += 1;
        break;
    }
    if (el.attrs.has("popover")) counts.popovers += 1;
    if (el.attrs.has("popovertarget"))
      counts.popovertargetInvokers += 1;
    if (el.attrs.has("popovertargetaction"))
      counts.popovertargetactionAttributes += 1;
    if (el.attrs.has("command"))
      counts.commandInvokers += 1;
    if (el.attrs.has("commandfor"))
      counts.commandforAttributes += 1;
    if (el.tag === "summary" &&
        el.attrs.has("aria-expanded"))
      counts.ariaExpandedSummaries += 1;
    if ((el.tag === "form" &&
        normToken(el.attrs.get("method")) ===
          "dialog") ||
        ((el.tag === "button" || el.tag === "input") &&
          normToken(el.attrs.get("formmethod")) ===
            "dialog"))
      counts.dialogFormMethods += 1;
    if (!el.custom &&
        (el.role === "dialog" ||
          el.role === "alertdialog"))
      counts.roleDialog += 1;
  });
  counts.nameGroups = nameGroupSet.size;

  /* Summary parent, emptiness, interactive content,
   * and aria-expanded coherence. A fragment root
   * directly inside <template> has no parent context
   * and is exempt from the parent rule. */
  elements.forEach((el, index) => {
    if (el.tag !== "summary") return;
    const parent = parentTag(el);
    if (parent !== "details" && parent !== "template")
      bump("summary-parent-invalid");
    if (!nonEmpty(el.text) && !el.imgAlt &&
        !nonEmpty(el.attrs.get("aria-label")) &&
        !nonEmpty(el.attrs.get("aria-labelledby")))
      bump("summary-empty");
    for (const d of descendants(index))
      if (isInteractive(elements[d]))
        bump("summary-interactive-content");
    if (parent === "details" &&
        el.attrs.has("aria-expanded")) {
      const value = normToken(el.attrs.get("aria-expanded"));
      if (value === "true" || value === "false") {
        const open = elements[el.parent].attrs.has("open");
        if ((value === "true") !== open)
          bump("aria-expanded-mismatch");
      }
    }
  });

  /* Details structure: summary presence, multiplicity,
   * position, content, open/name values. */
  const openByName = new Map();
  elements.forEach((el, index) => {
    if (el.tag !== "details") return;
    const summaries = el.children.filter(
      (i) => elements[i].tag === "summary");
    if (summaries.length === 0)
      bump("details-summary-missing");
    else {
      if (summaries.length > 1)
        bump("details-summary-multiple",
          summaries.length - 1);
      const firstChild = el.children.find((i) =>
        elements[i].tag !== "script" &&
        elements[i].tag !== "template");
      if (firstChild !== summaries[0])
        bump("details-summary-position");
    }
    if (!hasContent(index, summaries[0] ?? -1))
      bump("details-content-empty");
    if (el.attrs.has("open")) {
      const value = normToken(el.attrs.get("open"));
      if (value !== "" && value !== "open")
        bump("details-open-invalid");
    }
    if (el.attrs.has("name")) {
      const name = el.attrs.get("name");
      if (!nonEmpty(name)) bump("details-name-empty");
      else if (el.attrs.has("open"))
        openByName.set(name,
          (openByName.get(name) || 0) + 1);
    }
  });
  for (const openCount of openByName.values())
    if (openCount > 1)
      bump("details-name-multiple-open", openCount - 1);

  /* Dialog structure: content, name, open value. */
  elements.forEach((el, index) => {
    if (el.tag !== "dialog") return;
    if (!hasContent(index)) bump("dialog-empty");
    if (!nonEmpty(el.attrs.get("aria-label")) &&
        !nonEmpty(el.attrs.get("aria-labelledby")))
      bump("dialog-name-missing");
    if (el.attrs.has("open")) {
      const value = normToken(el.attrs.get("open"));
      if (value !== "" && value !== "open")
        bump("dialog-open-invalid");
    }
  });

  /* Popover values and emptiness. Custom-element
   * attributes are counted, not judged, as in
   * A124/A126/A132. */
  elements.forEach((el, index) => {
    if (el.custom || !el.attrs.has("popover")) return;
    const value = String(el.attrs.get("popover"))
      .toLowerCase();
    if (!POPOVER_VALUES.has(value))
      bump("popover-value-invalid");
    if (!hasContent(index)) bump("popover-empty");
  });

  /* Popover invokers. Applicability (button/input)
   * is A124's; the reference and action values are
   * judged here. */
  elements.forEach((el) => {
    if (el.custom) return;
    if (el.attrs.has("popovertarget")) {
      const target = byId.get(el.attrs.get("popovertarget"));
      if (target === undefined)
        bump("popovertarget-unresolved");
      else if (!elements[target].attrs.has("popover"))
        bump("popovertarget-not-popover");
    }
    if (el.attrs.has("popovertargetaction")) {
      const action = String(
        el.attrs.get("popovertargetaction")).toLowerCase();
      if (!POPOVERTARGET_ACTIONS.has(action))
        bump("popovertargetaction-invalid");
      if (!el.attrs.has("popovertarget"))
        bump("popovertargetaction-without-target");
    }
  });

  /* Command invokers. Applicability (button) is
   * A124's; the reference, command value, and target
   * kind are judged here. */
  elements.forEach((el) => {
    if (el.custom) return;
    const hasCommand = el.attrs.has("command");
    const hasTarget = el.attrs.has("commandfor");
    if (!hasCommand && !hasTarget) return;
    if (hasCommand && !hasTarget)
      bump("command-without-target");
    if (hasTarget && !hasCommand)
      bump("commandfor-without-command");
    let target;
    if (hasTarget) {
      target = byId.get(el.attrs.get("commandfor"));
      if (target === undefined)
        bump("commandfor-unresolved");
    }
    if (hasCommand) {
      const command = String(el.attrs.get("command"))
        .toLowerCase();
      const custom = command.startsWith("--") &&
        command.length > 2;
      if (!KNOWN_COMMANDS.has(command) && !custom)
        bump("command-value-invalid");
      else if (target !== undefined &&
          DIALOG_COMMANDS.has(command) &&
          elements[target].tag !== "dialog")
        bump("command-target-mismatch");
      else if (target !== undefined &&
          POPOVER_COMMANDS.has(command) &&
          !elements[target].attrs.has("popover"))
        bump("command-target-mismatch");
    }
  });

  /* Explicit role coherence with the native
   * disclosure structure. Custom elements are
   * counted, not judged, as in A126. */
  elements.forEach((el) => {
    if (el.custom || el.role === null) return;
    let incoherent = false;
    if ((el.role === "dialog" ||
        el.role === "alertdialog") &&
        (el.tag === "details" || el.tag === "summary"))
      incoherent = true;
    if (el.role === "button" &&
        (el.tag === "details" || el.tag === "dialog"))
      incoherent = true;
    if (el.role === "group" &&
        (el.tag === "summary" || el.tag === "dialog"))
      incoherent = true;
    if (incoherent) bump("disclosure-role-incoherent");
  });

  /* Dialog-method forms need a dialog ancestor to
   * close. The method value grammar is A122's. */
  elements.forEach((el, index) => {
    const dialogMethod =
      (el.tag === "form" &&
        normToken(el.attrs.get("method")) ===
          "dialog") ||
      ((el.tag === "button" || el.tag === "input") &&
        normToken(el.attrs.get("formmethod")) ===
          "dialog");
    if (!dialogMethod) return;
    if (!ancestors(index).some((a) =>
        elements[a].tag === "dialog"))
      bump("form-method-dialog-outside-dialog");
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
 * contract as A124/A126/A128/A132. */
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
  return "disclosure-dialog/" + finding.rule + ": " +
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
    dcPages: 0, dcElements: 0, dcDetails: 0,
    dcSummaries: 0, dcDialogs: 0, dcPopovers: 0,
    dcOpenDetails: 0, dcOpenDialogs: 0,
    dcNamedDetails: 0, dcNameGroups: 0,
    dcPopovertargetInvokers: 0,
    dcPopovertargetactionAttributes: 0,
    dcCommandInvokers: 0, dcCommandforAttributes: 0,
    dcAriaExpandedSummaries: 0, dcDialogFormMethods: 0,
    dcRoleDialog: 0, dcForeignElements: 0,
    dcCustomElements: 0, dcKnownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.dcPages = files.length;
  if (files.length === 0)
    findings.push({ check: "disclosure-dialog",
      path: "site",
      detail: "disclosure-dialog/inventory: " +
        "1 occurrence(s)" });
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep)
        .join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "disclosure-dialog",
        path: rel,
        detail: "disclosure-dialog/inventory: " +
          "1 occurrence(s)" });
      continue;
    }
    const { counts, violations } = auditPage(html);
    summary.dcElements += counts.elements;
    summary.dcDetails += counts.details;
    summary.dcSummaries += counts.summaries;
    summary.dcDialogs += counts.dialogs;
    summary.dcPopovers += counts.popovers;
    summary.dcOpenDetails += counts.openDetails;
    summary.dcOpenDialogs += counts.openDialogs;
    summary.dcNamedDetails += counts.namedDetails;
    summary.dcNameGroups += counts.nameGroups;
    summary.dcPopovertargetInvokers +=
      counts.popovertargetInvokers;
    summary.dcPopovertargetactionAttributes +=
      counts.popovertargetactionAttributes;
    summary.dcCommandInvokers += counts.commandInvokers;
    summary.dcCommandforAttributes +=
      counts.commandforAttributes;
    summary.dcAriaExpandedSummaries +=
      counts.ariaExpandedSummaries;
    summary.dcDialogFormMethods +=
      counts.dialogFormMethods;
    summary.dcRoleDialog += counts.roleDialog;
    summary.dcForeignElements += counts.foreignElements;
    summary.dcCustomElements += counts.customElements;
    const applied = applyKnownLegacy(rel, violations,
      html);
    summary.dcKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "disclosure-dialog",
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
        "tools/disclosure-dialog-audit.js " +
        "[--root DIR] [--json]");
      return 0;
    } else {
      console.error("disclosure-dialog-audit: " +
        "unknown argument: " + argv[i]);
      console.error("Usage: node " +
        "tools/disclosure-dialog-audit.js " +
        "[--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("disclosure-dialog-audit: " +
      (result.ok ? "PASS" : "FAIL") + " (" +
      result.findings.length + " finding(s))");
    console.log("  html pages: " + s.dcPages +
      "; elements: " + s.dcElements +
      "; details: " + s.dcDetails +
      "; summaries: " + s.dcSummaries +
      "; dialogs: " + s.dcDialogs +
      "; popovers: " + s.dcPopovers +
      "; open details: " + s.dcOpenDetails +
      "; open dialogs: " + s.dcOpenDialogs +
      "; named details: " + s.dcNamedDetails +
      " (" + s.dcNameGroups + " name groups)" +
      "; popovertarget invokers: " +
      s.dcPopovertargetInvokers +
      "; popovertargetaction attributes: " +
      s.dcPopovertargetactionAttributes +
      "; command invokers: " + s.dcCommandInvokers +
      "; commandfor attributes: " +
      s.dcCommandforAttributes +
      "; aria-expanded summaries: " +
      s.dcAriaExpandedSummaries +
      "; dialog form methods: " + s.dcDialogFormMethods +
      "; role=dialog/alertdialog: " + s.dcRoleDialog +
      "; foreign elements skipped: " +
      s.dcForeignElements +
      "; custom elements: " + s.dcCustomElements);
    console.log("  known-legacy pinned occurrences: " +
      s.dcKnownLegacy);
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
  POPOVER_VALUES, POPOVERTARGET_ACTIONS,
  KNOWN_COMMANDS,
};
