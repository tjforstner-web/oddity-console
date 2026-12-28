"use strict";
/* ApexVoidX A87: static accessibility audit over site/ HTML pages.
 *
 * Deterministic, offline, pure-Node, read-only. Wired into
 * tools/release-audit.js as the `static-a11y` check and runnable
 * standalone. Fail-closed: every rule below produces a named
 * finding with a count; findings carry page path + rule name +
 * counts only, never attribute values or page content (an id,
 * label, or title could carry anything).
 *
 * Rules (count = number of defects of that class on the page):
 *   html-lang          exactly one <html> with a non-empty lang.
 *   title              exactly one <title> with non-empty text.
 *   meta-viewport      exactly one <meta name="viewport"> with
 *                      non-empty content.
 *   img-alt-missing    every <img> carries an alt attribute.
 *   img-empty-alt      empty/whitespace alt only with an explicit
 *                      decorative marker: aria-hidden="true" or
 *                      role="presentation"/"none" on the <img>,
 *                      or an aria-hidden="true" ancestor. Bare
 *                      alt="" is sufficient for WCAG decorative
 *                      images; this codebase additionally requires
 *                      the marker so a forgotten alt cannot hide
 *                      behind the decorative form. That is a
 *                      stricter local convention, not a claim
 *                      that bare alt="" fails WCAG.
 *   duplicate-id       no id value repeats on a page (count =
 *                      occurrences beyond the first; empty id=""
 *                      is not an id and is ignored).
 *   heading-skip       heading level never increases by more than
 *                      one over the previous heading (h1->h3 is a
 *                      finding, not a warning: the one real-tree
 *                      case was hand-written and fixable).
 *   form-control-label every input/select/textarea has an
 *                      accessible name from a <label for=id>, a
 *                      wrapping <label>, a non-empty aria-label,
 *                      or aria-labelledby referencing ids that
 *                      exist on the page. Placeholder and title
 *                      alone do not count. input[type=hidden] is
 *                      exempt (not rendered or labelable);
 *                      submit/button/reset name from non-empty
 *                      value, image from non-empty alt, each as
 *                      an alternative to the label routes above.
 *   button-name        every <button> has an accessible name from
 *                      non-empty text content, a contained <img>
 *                      with non-empty alt, a non-empty aria-label,
 *                      or aria-labelledby referencing existing
 *                      ids. Title alone does not count.
 *
 * Known-legacy pins: the seven compiled legacy SSR directory
 * pages (React SSR output, no source in this repo, never
 * hand-edited — the A6 duplicate-route class) each carry exactly
 * one bare-alt="" brand mark. Those exact per-page counts are
 * pinned below: matching counts are reported as known-legacy in
 * the summary, any other count (more, fewer, or a new rule class
 * on those pages) is a finding, so the legacy defect can neither
 * grow nor silently change shape. A pin for a page absent from
 * the tree is not applied here; the A87 tests assert every pinned
 * page still exists in the real tree with its exact count.
 *
 * Limits: static markup only. No DOM, no JS-rendered content, no
 * screen reader, no focus/contrast/keyboard behaviour, no
 * physical device — A8 physical UAT remains owner-blocked and
 * nothing here substitutes for it. First-heading level, multiple
 * h1, landmark structure, and aria reference validity outside
 * the naming rules above are out of scope (A34 pins landmarks /
 * heading order on the two shell pages). Same-model tooling is
 * not independent verification; no rating claim follows.
 *
 * Usage:
 *   node tools/static-a11y-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditPage } =
 *   require("./tools/static-a11y-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");

const RULES = [
  "html-lang", "title", "meta-viewport", "img-alt-missing",
  "img-empty-alt", "duplicate-id", "heading-skip",
  "form-control-label", "button-name",
];

/* Exact known-legacy counts, keyed by repo-relative page path.
 * Provenance: measured on base 11f84f8; each page is compiled
 * React SSR output (<!--$--> markers, hashed bundles) with no
 * hand-written source in this repo. */
const KNOWN_LEGACY = {
  "site/annexation/index.html": { "img-empty-alt": 1 },
  "site/disclosure/index.html": { "img-empty-alt": 1 },
  "site/faq/index.html": { "img-empty-alt": 1 },
  "site/gallery/index.html": { "img-empty-alt": 1 },
  "site/log/index.html": { "img-empty-alt": 1 },
  "site/projects/index.html": { "img-empty-alt": 1 },
  "site/story/index.html": { "img-empty-alt": 1 },
};

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed",
  "hr", "img", "input", "link", "meta", "param", "source",
  "track", "wbr"]);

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
function nonEmpty(value) {
  return typeof value === "string" && decodeEntities(value).trim() !== "";
}
/* First attribute wins, as in browsers (same parsing contract as
 * release-audit's A86 checks). Values are entity-decoded. */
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
/* Strip comments and script/style bodies (keeping opening tags)
 * so JS/CSS strings cannot pose as markup. */
function markup(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, "$1$2")
    .replace(/(<style\b[^>]*>)[\s\S]*?(<\/style>)/gi, "$1$2");
}

function auditPage(html) {
  const body = markup(String(html));
  const defects = new Map(RULES.map((rule) => [rule, 0]));
  const bump = (rule, n = 1) => defects.set(rule, defects.get(rule) + n);
  const counts = { images: 0, buttons: 0, formControls: 0, headings: 0 };

  let htmlTags = 0, htmlWithoutLang = 0;
  let titles = 0, emptyTitles = 0;
  let viewports = 0, emptyViewports = 0;
  const ids = new Map();
  const labelFors = new Set();
  const controls = []; /* resolved after the pass: labels/ids may follow */
  let prevHeading = 0;

  const stack = []; /* {tag, attrs, text, imgName} open elements */
  /* Buttons and controls are judged after the pass: a label or an
   * aria-labelledby target may appear later in the page. */
  const pendingButtons = [];
  const finalize = (entry) => {
    if (entry.tag === "title" && !nonEmpty(entry.text)) emptyTitles += 1;
  };

  const tokenRe =
    /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)|</g;
  let rawTextTag = null; /* title/textarea: content is text, not markup */
  for (const m of body.matchAll(tokenRe)) {
    const [, closing, rawTag, inner, selfClosing, text] = m;
    if (text !== undefined || rawTag === undefined) {
      const chunk = text ?? "<";
      for (const entry of stack)
        if (entry.tag === "button" || entry.tag === "title")
          entry.text += chunk;
      continue;
    }
    const tag = rawTag.toLowerCase();
    if (rawTextTag && !(closing && tag === rawTextTag)) {
      for (const entry of stack)
        if (entry.tag === "button" || entry.tag === "title")
          entry.text += m[0];
      continue;
    }
    if (closing) {
      if (tag === rawTextTag) rawTextTag = null;
      const at = stack.map((e) => e.tag).lastIndexOf(tag);
      if (at !== -1)
        while (stack.length > at) {
          const entry = stack.pop();
          if (entry.tag === "button") pendingButtons.push(entry);
          else finalize(entry);
        }
      continue;
    }
    const attrs = parseAttrs(inner || "");
    const id = attrs.get("id");
    if (id) ids.set(id, (ids.get(id) || 0) + 1);

    if (tag === "html") {
      htmlTags += 1;
      if (!nonEmpty(attrs.get("lang"))) htmlWithoutLang += 1;
    } else if (tag === "title") {
      titles += 1;
    } else if (tag === "meta" &&
        (attrs.get("name") || "").trim().toLowerCase() === "viewport") {
      viewports += 1;
      if (!nonEmpty(attrs.get("content"))) emptyViewports += 1;
    } else if (tag === "img") {
      counts.images += 1;
      if (!attrs.has("alt")) {
        bump("img-alt-missing");
      } else if (!nonEmpty(attrs.get("alt"))) {
        const role = (attrs.get("role") || "").trim().toLowerCase();
        const marked =
          (attrs.get("aria-hidden") || "").trim().toLowerCase() === "true" ||
          role === "presentation" || role === "none" ||
          stack.some((e) =>
            (e.attrs.get("aria-hidden") || "").trim().toLowerCase() === "true");
        if (!marked) bump("img-empty-alt");
      }
      if (nonEmpty(attrs.get("alt")))
        for (const entry of stack)
          if (entry.tag === "button") entry.imgName = true;
    } else if (/^h[1-6]$/.test(tag)) {
      counts.headings += 1;
      const level = Number(tag[1]);
      if (prevHeading && level > prevHeading + 1) bump("heading-skip");
      prevHeading = level;
    } else if (tag === "label") {
      if (attrs.get("for")) labelFors.add(attrs.get("for"));
    } else if (tag === "button") {
      counts.buttons += 1;
    }
    if (tag === "input" || tag === "select" || tag === "textarea") {
      const type = tag === "input"
        ? (attrs.get("type") || "text").trim().toLowerCase() : tag;
      if (type !== "hidden") {
        counts.formControls += 1;
        controls.push({
          tag, type, attrs,
          wrappedInLabel: stack.some((e) => e.tag === "label"),
        });
      }
    }

    if (!VOID_TAGS.has(tag) && !selfClosing) {
      stack.push({ tag, attrs, text: "", imgName: false });
      if (tag === "title" || tag === "textarea") rawTextTag = tag;
    } else if (tag === "button") {
      pendingButtons.push({ tag, attrs, text: "", imgName: false });
    } else if (tag === "title") {
      emptyTitles += 1; /* self-closing title has no text */
    }
  }
  while (stack.length) {
    const entry = stack.pop();
    if (entry.tag === "button") pendingButtons.push(entry);
    else finalize(entry);
  }

  const labelledByOk = (attrs) => {
    const refs = (attrs.get("aria-labelledby") || "")
      .trim().split(/\s+/).filter(Boolean);
    return refs.length > 0 && refs.every((ref) => ids.has(ref));
  };
  for (const entry of pendingButtons) {
    const named = nonEmpty(entry.text) || entry.imgName ||
      nonEmpty(entry.attrs.get("aria-label")) ||
      labelledByOk(entry.attrs);
    if (!named) bump("button-name");
  }
  for (const control of controls) {
    const { attrs, type } = control;
    const named = control.wrappedInLabel ||
      (attrs.get("id") && labelFors.has(attrs.get("id"))) ||
      nonEmpty(attrs.get("aria-label")) || labelledByOk(attrs) ||
      ((type === "submit" || type === "button" || type === "reset") &&
        nonEmpty(attrs.get("value"))) ||
      (type === "image" && nonEmpty(attrs.get("alt")));
    if (!named) bump("form-control-label");
  }

  if (htmlTags === 0) bump("html-lang");
  else bump("html-lang", htmlWithoutLang + Math.max(0, htmlTags - 1));
  if (titles === 0) bump("title");
  else bump("title", emptyTitles + Math.max(0, titles - 1));
  if (viewports === 0) bump("meta-viewport");
  else bump("meta-viewport", emptyViewports + Math.max(0, viewports - 1));
  for (const seen of ids.values())
    if (seen > 1) bump("duplicate-id", seen - 1);

  const violations = RULES
    .filter((rule) => defects.get(rule) > 0)
    .map((rule) => ({ rule, count: defects.get(rule) }));
  return { counts, violations };
}

/* Split a page's violations into findings vs pinned known-legacy.
 * relPath is repo-relative ("site/..."). A pinned rule whose
 * observed count differs from the pin — including zero, i.e. the
 * defect vanished and the pin is stale — is a finding. */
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
  return "a11y/" + finding.rule + ": " + finding.count +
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
    htmlPages: 0, images: 0, buttons: 0, formControls: 0,
    headings: 0, knownLegacy: 0,
  };
  const files = walkHtml(siteDir);
  summary.htmlPages = files.length;
  if (files.length === 0)
    findings.push({ check: "static-a11y", path: "site",
      detail: "a11y/inventory: no HTML pages found under site/" });
  for (const file of files) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep).join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "static-a11y", path: rel,
        detail: "a11y/inventory: HTML page unreadable" });
      continue;
    }
    const { counts, violations } = auditPage(html);
    summary.images += counts.images;
    summary.buttons += counts.buttons;
    summary.formControls += counts.formControls;
    summary.headings += counts.headings;
    const applied = applyKnownLegacy(rel, violations);
    summary.knownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "static-a11y", path: rel,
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
      console.log("Usage: node tools/static-a11y-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error("static-a11y-audit: unknown argument: " + argv[i]);
      console.error("Usage: node tools/static-a11y-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("static-a11y-audit: " + (result.ok ? "PASS" : "FAIL") +
      " (" + result.findings.length + " finding(s))");
    console.log("  html pages: " + s.htmlPages +
      "; images: " + s.images +
      "; buttons: " + s.buttons +
      "; form controls: " + s.formControls +
      "; headings: " + s.headings +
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
