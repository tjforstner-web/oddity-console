"use strict";
/* ApexVoidX A100: HTML structure audit over site/ HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired into
 * tools/release-audit.js as the `html-structure` check and
 * runnable standalone, the same integration shape as the A87
 * static-a11y audit. Fail-closed: every rule below produces a
 * named finding with a count; findings carry page path + rule
 * name + counts only, never attribute values, tag text, or page
 * content (a value could carry a secret).
 *
 * Coverage was checked against the existing gate first, and this
 * audit deliberately does not repeat it: duplicate ids and html
 * lang are A87 (tools/static-a11y-audit.js); title/viewport are
 * A87+A96; dangerous href/src schemes and _blank anchor rel are
 * A86; JSON-LD closure is A98. A49 (tests/a49-security.test.js)
 * is stricter than this audit in two places and stays the
 * authority there: it bans <iframe> outright and bans any form
 * action, so neither is re-checked here beyond the iframe-title
 * and form rules below, which are the release-gate floor if
 * those bans are ever relaxed by owner decision.
 *
 * Rules (count = number of defects of that class on the page):
 *   doctype            exactly one <!DOCTYPE html>, before any
 *                      content (comments/whitespace aside), with
 *                      no legacy PUBLIC/SYSTEM identifiers
 *                      (quirks-mode triggers). Missing = 1;
 *                      each extra/misplaced/legacy one counts.
 *   duplicate-attribute
 *                      an attribute name repeats on one tag
 *                      (count = occurrences beyond the first,
 *                      case-insensitive: the HTML tokenizer
 *                      lowercases attribute names even in
 *                      SVG/MathML foreign content, adjusting
 *                      known camelCase names back, so viewBox
 *                      and viewbox collide). Browsers
 *                      keep the first and drop the rest, so a
 *                      repeat can silently hide the intended
 *                      value from every first-wins check.
 *   unclosed-tag       a non-optional-end-tag element is still
 *                      open at end of file (one per element).
 *   mismatched-close   an end tag (or an implied-close start
 *                      tag) forces a non-optional element shut
 *                      without its own end tag, e.g.
 *                      <div><span></div> counts 1.
 *   stray-close        an end tag with no matching open element,
 *                      including void-element end tags (</br>,
 *                      </img>) and optional-element end tags
 *                      with nothing open (</p> with no <p>).
 *   self-closing-non-void
 *                      <div/>-style syntax on a non-void HTML
 *                      element: browsers ignore the slash and
 *                      the element stays open, so the source
 *                      does not mean what it looks like. The
 *                      element is then tracked as open, so a
 *                      later forced close also counts under
 *                      mismatched-close. Honoured, and not a
 *                      finding, in SVG/MathML foreign content.
 *   nested-interactive interactive content inside <a> or
 *                      <button>, which must not have interactive
 *                      descendants: a, button, input (except
 *                      type=hidden), select, textarea, details,
 *                      summary, label, iframe, embed,
 *                      img[usemap], audio/video[controls].
 *                      One per offending descendant element.
 *   nested-form        a <form> start tag while a form is open
 *                      (parsers ignore the inner form, so its
 *                      controls belong to the outer form).
 *   form-method-invalid
 *                      a method attribute whose value is not
 *                      get/post/dialog. An absent method is not
 *                      a finding: the shipped forms are
 *                      JS-handled under CSP form-action 'none'
 *                      and A49 bans form action outright, so
 *                      requiring action/method would fail the
 *                      correct tree.
 *   form-blank-target  a form with target=_blank whose rel does
 *                      not carry both noopener and noreferrer
 *                      (the A86 anchor rule, which explicitly
 *                      left form targets out of scope).
 *   iframe-title       an <iframe> with no non-empty title.
 *   root-structure     a second <head> or <body> start tag
 *                      (parsers merge/ignore it). <html> count
 *                      is A87's html-lang rule, not repeated.
 *   malformed-markup   bogus markup declarations (<?...>,
 *                      <!foo>, CDATA in HTML content), end tags
 *                      carrying attributes, or attributes not
 *                      separated by whitespace.
 *   unterminated-markup
 *                      a comment or tag that runs to end of file
 *                      without its closing delimiter.
 *
 * Optional end tags are honoured, not flagged: html, head, body,
 * p, li, dt, dd, rp, rt, optgroup, option, thead, tbody, tfoot,
 * tr, td, th, colgroup, caption may be left open where the HTML
 * standard allows implied closure, and the implied-close start
 * tags (a block closing <p>, <li> closing <li>, a cell closing a
 * cell, <body> closing <head>, a heading closing a heading, ...)
 * pop them silently. A non-optional element caught above the
 * implied-closed one still counts as mismatched-close, because
 * its own end tag was required and omitted.
 *
 * Known-legacy pins: measured on the e1c5bd8 tree (21 pages),
 * every page — hand-written and the seven compiled legacy SSR
 * pages alike — is structurally clean under these rules, so the
 * pin set is empty and no site/ bytes change. Any defect
 * appearing on a compiled page later is a new-class finding,
 * never hand-edited around; pinning one would be an owner
 * decision recorded here with its exact per-page count, in the
 * A87 shape.
 *
 * Limits: static markup only, a hand-rolled tokenizer, not a
 * spec-complete HTML parser. No adoption-agency reconstruction
 * beyond closing an open <a>/<button> when a new one starts, no
 * table foster parenting, no active-formatting-element
 * reconstruction, no template-content fragment semantics beyond
 * balanced tags, foreign-content integration points limited to
 * foreignObject/desc/title (SVG) and annotation-xml (MathML).
 * <noscript> content is audited as markup (it is the no-JS
 * fallback other agents read), although a scripting-enabled
 * browser treats it as raw text. DOM built or repaired by JS is
 * invisible. Same-model tooling is not independent verification;
 * integration is not intelligence; no rating claim follows.
 *
 * Usage:
 *   node tools/html-structure-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/html-structure-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");

const RULES = [
  "doctype", "duplicate-attribute", "unclosed-tag",
  "mismatched-close", "stray-close", "self-closing-non-void",
  "nested-interactive", "nested-form", "form-method-invalid",
  "form-blank-target", "iframe-title", "root-structure",
  "malformed-markup", "unterminated-markup",
];

/* Exact known-legacy counts, keyed by repo-relative page path.
 * Empty at A100: the measured tree is clean (see header). */
const KNOWN_LEGACY = {};

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed",
  "hr", "img", "input", "link", "meta", "param", "source",
  "track", "wbr"]);
/* Elements whose end tag the HTML standard makes optional. */
const OPTIONAL_CLOSE = new Set(["html", "head", "body", "p",
  "li", "dt", "dd", "rp", "rt", "optgroup", "option", "thead",
  "tbody", "tfoot", "tr", "td", "th", "colgroup", "caption"]);
/* Start tags that imply </p> (HTML "close a p element" list,
 * trimmed to elements this site could plausibly ship). */
const P_CLOSERS = new Set(["address", "article", "aside",
  "blockquote", "details", "div", "dl", "fieldset", "figcaption",
  "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6",
  "header", "hgroup", "hr", "main", "menu", "nav", "ol", "p",
  "pre", "search", "section", "table", "ul"]);
/* Scope boundaries that stop the search for an open <p>/<li>. */
const SCOPE_BOUNDARY = new Set(["applet", "button", "caption",
  "html", "marquee", "object", "table", "td", "template", "th"]);
const RAW_TEXT = new Set(["script", "style", "xmp", "iframe",
  "noembed", "noframes"]);
const RCDATA = new Set(["title", "textarea"]);
const FORM_METHODS = new Set(["get", "post", "dialog"]);
/* SVG/MathML elements whose children are HTML content again. */
const INTEGRATION_POINTS = new Set(["foreignobject", "desc",
  "annotation-xml"]);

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

function auditPage(html) {
  const source = String(html);
  const defects = new Map(RULES.map((rule) => [rule, 0]));
  const bump = (rule, n = 1) => defects.set(rule, defects.get(rule) + n);
  const counts = { elements: 0, forms: 0, iframes: 0,
    interactive: 0 };

  /* Open-element stack: {tag (lowercase), name (as written),
   * foreign}. `foreign` marks SVG/MathML content, where
   * self-closing is honoured and names are case-sensitive. */
  const stack = [];
  const inForeign = () =>
    stack.length > 0 && stack[stack.length - 1].foreign;
  let seenDoctype = false;
  let seenContent = false; /* start tag or non-whitespace text */
  let headTags = 0, bodyTags = 0;

  /* Pop through stack index `at` (inclusive). Non-optional HTML
   * elements above `at` were forced shut without their end tag:
   * mismatched. The element at `at` itself is the one being
   * closed deliberately, so it never counts. */
  const popThrough = (at) => {
    while (stack.length > at + 1) {
      const entry = stack.pop();
      if (entry.foreign || !OPTIONAL_CLOSE.has(entry.tag))
        bump("mismatched-close");
    }
    stack.pop();
  };
  /* Find an open element by lowercase tag, searching from the
   * top and stopping (exclusive) at a scope boundary if given. */
  const findOpen = (tags, boundaries) => {
    for (let i = stack.length - 1; i >= 0; i--) {
      if (tags.has(stack[i].tag) && !stack[i].foreign) return i;
      if (boundaries && boundaries.has(stack[i].tag)) return -1;
    }
    return -1;
  };
  const impliedClose = (tags, boundaries) => {
    const at = findOpen(tags, boundaries);
    if (at !== -1) popThrough(at);
    return at !== -1;
  };

  const isInteractive = (tag, attrs) => {
    if (tag === "a" || tag === "button" || tag === "select" ||
        tag === "textarea" || tag === "details" ||
        tag === "summary" || tag === "label" || tag === "iframe" ||
        tag === "embed") return true;
    if (tag === "input")
      return (attrs.get("type") || "text").trim().toLowerCase() !==
        "hidden";
    if (tag === "img") return attrs.has("usemap");
    if (tag === "audio" || tag === "video") return attrs.has("controls");
    return false;
  };

  const onStartTag = (name, attrs, selfClosing) => {
    const tag = name.toLowerCase();
    counts.elements += 1;
    seenContent = true;
    const foreign = inForeign() || tag === "svg" || tag === "math";

    /* Duplicate attributes were counted by the tokenizer, which
     * knows the foreign context of the tag itself. */

    if (!foreign) {
      /* Implied end tags, before this element opens. */
      if (P_CLOSERS.has(tag))
        impliedClose(new Set(["p"]), SCOPE_BOUNDARY);
      if (tag === "li")
        impliedClose(new Set(["li"]),
          new Set([...SCOPE_BOUNDARY, "ol", "ul"]));
      else if (tag === "dt" || tag === "dd")
        impliedClose(new Set(["dt", "dd"]),
          new Set([...SCOPE_BOUNDARY, "dl"]));
      else if (tag === "rp" || tag === "rt")
        impliedClose(new Set(["rp", "rt"]), SCOPE_BOUNDARY);
      else if (tag === "option")
        impliedClose(new Set(["option"]), SCOPE_BOUNDARY);
      else if (tag === "optgroup") {
        impliedClose(new Set(["option"]), SCOPE_BOUNDARY);
        impliedClose(new Set(["optgroup"]), SCOPE_BOUNDARY);
      } else if (tag === "td" || tag === "th")
        impliedClose(new Set(["td", "th"]),
          new Set(["table", "thead", "tbody", "tfoot", "tr"]));
      else if (tag === "tr") {
        impliedClose(new Set(["td", "th"]),
          new Set(["table", "thead", "tbody", "tfoot"]));
        impliedClose(new Set(["tr"]),
          new Set(["table", "thead", "tbody", "tfoot"]));
      } else if (tag === "thead" || tag === "tbody" ||
                 tag === "tfoot") {
        impliedClose(new Set(["td", "th", "tr", "thead", "tbody",
          "tfoot", "caption", "colgroup"]), new Set(["table"]));
      } else if (/^h[1-6]$/.test(tag) && stack.length > 0 &&
          /^h[1-6]$/.test(stack[stack.length - 1].tag) &&
          !stack[stack.length - 1].foreign) {
        stack.pop(); /* heading start closes an open heading */
      }
      if (tag === "body") impliedClose(new Set(["head"]), null);

      if (tag === "head") { headTags += 1; if (headTags > 1) bump("root-structure"); }
      if (tag === "body") { bodyTags += 1; if (bodyTags > 1) bump("root-structure"); }

      /* Nested-interactive is judged on the source nesting,
       * before the parser's implied close of an open <a>/<button>
       * below removes the ancestor from the stack. */
      if (isInteractive(tag, attrs)) {
        counts.interactive += 1;
        if (stack.some((e) => !e.foreign &&
            (e.tag === "a" || e.tag === "button")))
          bump("nested-interactive");
      }
      /* A new <a>/<button> closes an open one (parser behaviour),
       * so following content is not inside the first. */
      if (tag === "a") impliedClose(new Set(["a"]), SCOPE_BOUNDARY);
      if (tag === "button")
        impliedClose(new Set(["button"]), SCOPE_BOUNDARY);
      if (tag === "form") {
        counts.forms += 1;
        if (attrs.has("method") &&
            !FORM_METHODS.has(
              decodeEntities(attrs.get("method")).trim().toLowerCase()))
          bump("form-method-invalid");
        if ((attrs.get("target") || "").trim().toLowerCase() ===
            "_blank") {
          const rel = new Set((attrs.get("rel") || "")
            .toLowerCase().split(/\s+/).filter(Boolean));
          if (!rel.has("noopener") || !rel.has("noreferrer"))
            bump("form-blank-target");
        }
        if (findOpen(new Set(["form"]), null) !== -1) {
          bump("nested-form");
          return; /* parser ignores the inner form element */
        }
      }
      if (tag === "iframe") {
        counts.iframes += 1;
        const title = attrs.get("title");
        if (title === undefined ||
            decodeEntities(title).trim() === "")
          bump("iframe-title");
      }
      if (VOID_TAGS.has(tag)) return;
      if (selfClosing) bump("self-closing-non-void");
      /* Slash ignored by browsers: element stays open. */
      stack.push({ tag, name, foreign: false });
      return;
    }

    /* Foreign content (svg/math and descendants). */
    if (selfClosing) return;
    const integration = INTEGRATION_POINTS.has(tag) ||
      (tag === "title" && stack.some((e) => e.tag === "svg"));
    stack.push({ tag, name, foreign: !integration });
  };

  const onEndTag = (name) => {
    const tag = name.toLowerCase();
    seenContent = true;
    if (!inForeign() && VOID_TAGS.has(tag)) {
      bump("stray-close");
      return;
    }
    /* Match from the top by lowercase tag: the HTML tokenizer
     * lowercases tag names even in foreign content (adjusting
     * known camelCase SVG names back), so </foreignobject>
     * closes <foreignObject> in a browser and here. */
    for (let i = stack.length - 1; i >= 0; i--) {
      const entry = stack[i];
      if (entry.tag === tag) { popThrough(i); return; }
      /* Do not let an HTML end tag reach past a foreign root it
       * does not name: </div> inside <svg> is stray, not a close
       * of an ancestor div. */
      if ((entry.tag === "svg" || entry.tag === "math") &&
          entry.tag !== tag)
        break;
    }
    bump("stray-close");
  };

  /* ---- tokenizer ---- */
  let i = 0;
  const n = source.length;
  while (i < n) {
    const lt = source.indexOf("<", i);
    if (lt === -1) {
      if (/\S/.test(source.slice(i))) seenContent = true;
      break;
    }
    if (/\S/.test(source.slice(i, lt))) seenContent = true;
    i = lt;
    if (source.startsWith("<!--", i)) {
      /* Abruptly closed comments <!--> and <!---> are complete. */
      if (source.startsWith("<!-->", i)) { i += 5; continue; }
      if (source.startsWith("<!--->", i)) { i += 6; continue; }
      const end = source.indexOf("-->", i + 4);
      if (end === -1) { bump("unterminated-markup"); break; }
      i = end + 3;
      continue;
    }
    if (/^<!doctype[\s>]/i.test(source.slice(i, i + 10))) {
      const end = source.indexOf(">", i);
      if (end === -1) { bump("unterminated-markup"); break; }
      const inner = source.slice(i + 9, end).trim();
      const parts = inner.split(/\s+/).filter(Boolean);
      const legacy = parts.some((p) =>
        /^(public|system)$/i.test(p));
      if (seenDoctype || seenContent ||
          (parts[0] || "").toLowerCase() !== "html" || legacy)
        bump("doctype");
      seenDoctype = true;
      i = end + 1;
      continue;
    }
    if (source.startsWith("<![CDATA[", i) && inForeign()) {
      const end = source.indexOf("]]>", i + 9);
      if (end === -1) { bump("unterminated-markup"); break; }
      i = end + 3;
      continue;
    }
    if (source.startsWith("<!", i) || source.startsWith("<?", i)) {
      /* Bogus markup declaration / processing instruction: a
       * parse error in HTML, swallowed to the next '>'. */
      bump("malformed-markup");
      const end = source.indexOf(">", i);
      if (end === -1) { bump("unterminated-markup"); break; }
      i = end + 1;
      continue;
    }
    if (source.startsWith("</", i)) {
      const m = /^<\/([a-zA-Z][^\s/>]*)/.exec(source.slice(i));
      if (!m) {
        if (source.startsWith("</>", i)) {
          bump("malformed-markup");
          i += 3;
          continue;
        }
        /* "</" + non-letter: bogus comment. */
        bump("malformed-markup");
        const end = source.indexOf(">", i);
        if (end === -1) { bump("unterminated-markup"); break; }
        i = end + 1;
        continue;
      }
      const end = source.indexOf(">", i + 2 + m[1].length);
      if (end === -1) { bump("unterminated-markup"); break; }
      const inner = source.slice(i + 2 + m[1].length, end).trim();
      if (inner !== "" && inner !== "/") bump("malformed-markup");
      onEndTag(m[1]);
      i = end + 1;
      continue;
    }
    const nameMatch = /^<([a-zA-Z][^\s/>]*)/.exec(source.slice(i));
    if (!nameMatch) { i += 1; continue; } /* literal '<' in text */
    const name = nameMatch[1];
    const tag = name.toLowerCase();
    let j = i + 1 + name.length;
    const attrs = new Map(); /* first occurrence wins */
    const seenAttrs = new Set();
    const foreignTag = inForeign() || tag === "svg" || tag === "math";
    let selfClosing = false;
    let closed = false;
    let prevQuoted = false;
    while (j < n) {
      let skippedWs = false;
      while (j < n && /[\t\n\f\r ]/.test(source[j])) {
        j += 1; skippedWs = true;
      }
      if (j >= n) break;
      if (source[j] === ">") { closed = true; j += 1; break; }
      if (source[j] === "/" && source[j + 1] === ">") {
        selfClosing = true; closed = true; j += 2; break;
      }
      if (source[j] === "/") { j += 1; continue; } /* stray slash */
      if (prevQuoted && !skippedWs) bump("malformed-markup");
      prevQuoted = false;
      const attrMatch = /^[^\s"'`=<>\\/]+/.exec(source.slice(j));
      if (!attrMatch) { j += 1; continue; }
      const attrName = attrMatch[0];
      j += attrName.length;
      while (j < n && /[\t\n\f\r ]/.test(source[j])) j += 1;
      let value = "";
      if (source[j] === "=") {
        j += 1;
        while (j < n && /[\t\n\f\r ]/.test(source[j])) j += 1;
        const quote = source[j];
        if (quote === "\"" || quote === "'") {
          const endQuote = source.indexOf(quote, j + 1);
          if (endQuote === -1) { j = n; break; }
          value = source.slice(j + 1, endQuote);
          j = endQuote + 1;
          prevQuoted = true;
        } else {
          const valueMatch = /^[^\s>]*/.exec(source.slice(j));
          value = valueMatch[0];
          j += value.length;
        }
      }
      const key = attrName.toLowerCase();
      if (seenAttrs.has(key)) bump("duplicate-attribute");
      else {
        seenAttrs.add(key);
        const mapKey = attrName.toLowerCase();
        if (!attrs.has(mapKey)) attrs.set(mapKey, value);
      }
    }
    if (!closed) { bump("unterminated-markup"); break; }
    i = j;
    onStartTag(name, attrs, selfClosing);

    /* Raw-text / RCDATA content is text, not markup: skip to the
     * matching end tag and let the main loop process it. An
     * element with no end tag stays open and counts at EOF. */
    if (!foreignTag && !VOID_TAGS.has(tag) &&
        (RAW_TEXT.has(tag) || RCDATA.has(tag))) {
      const closeRe = new RegExp("</" + tag + "(?=[\\s/>])", "gi");
      closeRe.lastIndex = i;
      const m = closeRe.exec(source);
      i = m ? m.index : n;
    } else if (!foreignTag && tag === "plaintext") {
      stack.pop(); /* plaintext has no end tag by definition */
      i = n;
    }
  }

  if (!seenDoctype) bump("doctype");
  while (stack.length) {
    const entry = stack.pop();
    if (entry.foreign || !OPTIONAL_CLOSE.has(entry.tag))
      bump("unclosed-tag");
  }

  const violations = RULES
    .filter((rule) => defects.get(rule) > 0)
    .map((rule) => ({ rule, count: defects.get(rule) }));
  return { counts, violations };
}

/* Split a page's violations into findings vs pinned known-legacy.
 * relPath is repo-relative ("site/..."). A pinned rule whose
 * observed count differs from the pin — including zero, i.e. the
 * defect vanished and the pin is stale — is a finding. Same
 * contract as the A87 audit. */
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
  return "structure/" + finding.rule + ": " + finding.count +
    " occurrence(s)" +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, never re-pin to pass)"
      : "");
}

function walkHtml(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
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
    htmlPages: 0, elements: 0, forms: 0, iframes: 0,
    interactive: 0, knownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.htmlPages = files.length;
  if (files.length === 0)
    findings.push({ check: "html-structure", path: "site",
      detail: "structure/inventory: no HTML pages found under site/" });
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep).join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "html-structure", path: rel,
        detail: "structure/inventory: HTML page unreadable" });
      continue;
    }
    const { counts, violations } = auditPage(html);
    summary.elements += counts.elements;
    summary.forms += counts.forms;
    summary.iframes += counts.iframes;
    summary.interactive += counts.interactive;
    const applied = applyKnownLegacy(rel, violations);
    summary.knownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "html-structure", path: rel,
        detail: formatDetail(finding) });
  }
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
    else if (argv[i] === "--root" && argv[i + 1]) root = argv[++i];
    else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log(
        "Usage: node tools/html-structure-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error("html-structure-audit: unknown argument: " + argv[i]);
      console.error(
        "Usage: node tools/html-structure-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("html-structure-audit: " +
      (result.ok ? "PASS" : "FAIL") +
      " (" + result.findings.length + " finding(s))");
    console.log("  html pages: " + s.htmlPages +
      "; elements: " + s.elements +
      "; forms: " + s.forms +
      "; iframes: " + s.iframes +
      "; interactive elements: " + s.interactive +
      "; known-legacy pinned occurrences: " + s.knownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " + f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = {
  auditPage, applyKnownLegacy, auditTree, formatDetail,
  RULES, KNOWN_LEGACY,
};
