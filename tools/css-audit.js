"use strict";
/* ApexVoidX A102: CSS audit over site/ stylesheets + inline
 * <style> blocks.
 *
 * Deterministic, offline, pure-Node, read-only. Wired into
 * tools/release-audit.js as the `css` check and runnable
 * standalone, the same integration shape as the A87 static-a11y
 * and A100 html-structure audits. Fail-closed: every rule below
 * produces a named finding with a count; findings carry path +
 * rule name + counts only, never selectors, declarations, or
 * url()/@import values (a query string could carry a secret).
 *
 * Coverage was checked against the existing gate first. A92
 * (asset-weight) already regex-extracts CSS url()/@import refs
 * to mark referenced files and names a missing local target;
 * A49 (tests/a49-security.test.js) is stricter than this audit
 * in one place and stays the authority there: it bans @import
 * outright in shipped CSS, so a local @import that passes this
 * gate floor still fails A49 until an owner decision relaxes
 * it. What neither covers, and this audit adds: tokenizer-aware
 * balance (braces/parens/brackets/comments/strings, so a brace
 * inside a string or comment cannot pose as structure, and a
 * url() inside a comment is not a reference), @charset and
 * @import position/duplication rules, external/protocol-
 * relative/data:/dangerous-scheme classification of url() and
 * @import targets (A49's regex sees only http(s) url() and
 * literal @import; protocol-relative, data: and escaped forms
 * evade it), malformed url() tokens, empty rules, and the
 * contents of inline <style> blocks (A92 reads style=
 * attributes only). Local-target resolution intentionally
 * overlaps A92: A92 resolves regex matches, this audit resolves
 * tokenizer-confirmed references relative to the CSS file (or
 * the page, for inline blocks), so the two extractions check
 * each other (A92's regex is comment/string-blind, so a
 * commented-out @import can draw an A92 asset-weight finding
 * this audit correctly does not repeat). External/data:
 * references are findings, not just
 * classifications, because every shipped page's CSP is
 * style-src/img-src/font-src 'self' with no 'unsafe-inline':
 * such a reference is blocked at runtime and can only be a
 * defect or an unreviewed policy change.
 *
 * Rules (count = number of defects of that class in the file,
 * or across the page's inline blocks):
 *   unbalanced-brace   a stray } or a { still open at EOF.
 *   unbalanced-paren   a stray ) or a ( still open at EOF
 *                      (url() parentheses included).
 *   unbalanced-bracket a stray ] or a [ still open at EOF.
 *   unterminated-comment
 *                      a /* comment with no closing *\/.
 *   unterminated-string
 *                      a string ended by an unescaped newline
 *                      or by EOF (CSS bad-string).
 *   empty-rule         a block with no declarations and no
 *                      nested rules (comments/semicolons only
 *                      still counts as empty).
 *   charset-position   @charset anywhere except as the very
 *                      first bytes of a stylesheet (an optional
 *                      BOM aside); any @charset in an inline
 *                      <style> block, where the spec ignores it.
 *   charset-duplicate  a second @charset.
 *   charset-malformed  @charset with no string before its ;/{.
 *   import-external    @import of an http(s) or protocol-
 *                      relative target.
 *   import-position    @import after any rule other than
 *                      @charset, @import, or an @layer
 *                      statement, or nested inside a block
 *                      (browsers ignore it there).
 *   import-malformed   @import with no string/url() target, an
 *                      empty target, or a block instead of ;.
 *   import-unresolved  a local @import target that resolves to
 *                      no file in site/ (or escapes it).
 *   url-external       url() with an http(s) or protocol-
 *                      relative target.
 *   url-data           url() with a data: target (CSP-blocked
 *                      here; see header).
 *   url-dangerous-scheme
 *                      url() with a javascript:/vbscript:
 *                      target (scheme read after CSS-escape
 *                      decoding and URL-parser normalization:
 *                      tab/newline removed, leading C0/space
 *                      stripped).
 *   url-unknown-scheme url() with any other scheme (blob:,
 *                      file:, ftp:, ...): fail-closed.
 *   url-malformed      an empty url(), an unquoted url() with
 *                      whitespace/quotes/parens/control chars,
 *                      junk after a quoted target, or a url()
 *                      with no closing ).
 *   url-unresolved     a local url() target that resolves to
 *                      no file in site/ (or escapes it, or is
 *                      root-relative outside the deployed
 *                      base). Fragment-only url(#id) is a
 *                      same-document reference: counted, not
 *                      resolved, not a finding.
 *   inventory          no CSS files and no inline blocks, or
 *                      an unreadable file (tree level).
 *
 * Known-legacy pins: measured on the 5cd650b tree, all 11 CSS
 * files — hand-written and the two compiled hashed bundles
 * (site/assets/styles-Cj09lGWE.css and its research/ twin,
 * build output with no source in this repo, never hand-edited)
 * alike — are clean under these rules, and no page carries an
 * inline <style> block, so the pin set is empty and no site/
 * bytes change. Any defect appearing in a compiled bundle
 * later is a new-class finding, never hand-edited around;
 * pinning one would be an owner decision recorded here with
 * its exact per-file count, in the A87 shape.
 *
 * Limits: a hand-rolled static tokenizer, not a spec-complete
 * CSS parser. It checks balance, statement position, reference
 * classification/resolution, and emptiness; it does not
 * validate selectors, property names, or declaration values,
 * and knows nothing of the cascade, specificity, inheritance,
 * media/supports evaluation, or computed style. A declaration
 * a browser drops as invalid can pass here; rendering in a
 * real browser (and on physical devices, owner item A8) is
 * unproven by this audit. CSS injected or rewritten by JS is
 * invisible. Same-model tooling is not independent
 * verification; integration is not intelligence; no rating
 * claim follows.
 *
 * Usage:
 *   node tools/css-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditCss } =
 *   require("./tools/css-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");

const RULES = [
  "unbalanced-brace", "unbalanced-paren", "unbalanced-bracket",
  "unterminated-comment", "unterminated-string", "empty-rule",
  "charset-position", "charset-duplicate", "charset-malformed",
  "import-external", "import-position", "import-malformed",
  "import-unresolved", "url-external", "url-data",
  "url-dangerous-scheme", "url-unknown-scheme", "url-malformed",
  "url-unresolved",
];

/* Exact known-legacy counts, keyed by repo-relative path.
 * Empty at A102: the measured tree is clean (see header). */
const KNOWN_LEGACY = {};

const BASE_PATH = "/oddity-console";
const SELF_ORIGIN = "https://tjforstner-web.github.io" + BASE_PATH;

/* Decode CSS escapes in an identifier or string/url value:
 * \HHHHHH (1-6 hex digits, one optional whitespace terminator)
 * is a code point; \<newline> is a line continuation (removed);
 * \<char> is that char. A NUL/out-of-range escape is U+FFFD,
 * as in browsers. */
function decodeCssEscapes(value) {
  return value.replace(
    /\\(?:([0-9a-fA-F]{1,6})(?:\r\n|[\t\n\f\r ])?|(\r\n|[\n\f\r])|([\s\S]))/g,
    (m, hex, newline, ch) => {
      if (hex !== undefined) {
        const cp = parseInt(hex, 16);
        if (!cp || cp > 0x10ffff) return "\ufffd";
        try { return String.fromCodePoint(cp); }
        catch { return "\ufffd"; }
      }
      if (newline !== undefined) return "";
      return ch;
    });
}

/* Classify one url()/@import target value (CSS escapes already
 * decoded). Scheme detection normalizes as URL parsers do:
 * tab/newline removed anywhere, leading C0/space stripped.
 * Returns { kind, pathPart } where kind is local, fragment,
 * external, data, dangerous, unknown-scheme, or malformed.
 * The value itself is never echoed into a finding. */
function classifyRef(rawValue, opts) {
  const selfOrigin = (opts && opts.selfOrigin) || SELF_ORIGIN;
  const normalized = String(rawValue)
    .replace(/[\t\n\r]/g, "")
    .replace(/^[\u0000-\u0020]+/, "")
    .replace(/[\u0000-\u0020]+$/, "");
  if (normalized === "") return { kind: "malformed" };
  if (normalized.startsWith("#")) return { kind: "fragment" };
  /* Browsers treat backslashes as slashes for special schemes,
   * so \\host, /\host and \/host are protocol-relative too. */
  if (/^[/\\][/\\]/.test(normalized)) return { kind: "external" };
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(normalized);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme === "http" || scheme === "https") {
      if (normalized === selfOrigin ||
          normalized.startsWith(selfOrigin + "/"))
        return { kind: "local", pathPart: normalized };
      return { kind: "external" };
    }
    if (scheme === "data") return { kind: "data" };
    if (scheme === "javascript" || scheme === "vbscript")
      return { kind: "dangerous" };
    return { kind: "unknown-scheme" };
  }
  return { kind: "local", pathPart: normalized };
}

/* Resolve a local target against site/. fromDirRel is the
 * site-relative directory of the CSS file (or of the page, for
 * inline blocks); "" for root. CSS targets name files exactly:
 * no .html or directory-index fallback (a directory is not a
 * stylesheet/font/image). Returns { rel } or { error }. */
function resolveLocalRef(siteDir, fromDirRel, pathPart, opts) {
  const basePath = (opts && opts.basePath) || BASE_PATH;
  const selfOrigin = (opts && opts.selfOrigin) || SELF_ORIGIN;
  const noQuery = pathPart.split("#")[0].split("?")[0];
  let decoded = noQuery;
  try { decoded = decodeURIComponent(noQuery); } catch { /* raw */ }
  let rel;
  if (decoded === selfOrigin ||
      decoded.startsWith(selfOrigin + "/")) {
    rel = decoded.slice(selfOrigin.length + 1);
  } else if (decoded === basePath ||
      decoded.startsWith(basePath + "/")) {
    rel = decoded.slice(basePath.length + 1);
  } else if (decoded.startsWith("/")) {
    return { error: "root-relative ref outside base" };
  } else {
    rel = path.posix.normalize(path.posix.join(fromDirRel, decoded));
  }
  if (rel === "." || rel === "" || rel === ".." ||
      rel.startsWith("../") || path.posix.isAbsolute(rel))
    return { error: "resolves outside site/" };
  try {
    if (fs.statSync(path.join(siteDir, rel)).isFile())
      return { rel };
  } catch { /* fall through */ }
  return { error: "no file in site/" };
}

function auditCss(css, opts) {
  const inline = !!(opts && opts.inline);
  const source = String(css);
  const defects = new Map(RULES.map((rule) => [rule, 0]));
  const bump = (rule, n = 1) => defects.set(rule, defects.get(rule) + n);
  const counts = { blocks: 0, urlRefs: 0, localUrls: 0,
    fragmentUrls: 0, imports: 0, charsets: 0 };
  /* Local references for the caller to resolve: { kind:
   * "url"|"import", pathPart }. Values stay programmatic;
   * findings carry counts only. */
  const localRefs = [];

  const n = source.length;
  let i = source.charCodeAt(0) === 0xfeff ? 1 : 0;
  const sheetStart = i;
  const braceStack = []; /* { hasContent } per open block */
  let parenDepth = 0;
  let bracketDepth = 0;
  let importsClosed = false; /* a non-@charset/@import/@layer-
                                statement rule has started */
  let statement = null; /* "import" | "charset" | "layer" while
                           a top-level statement is open */
  let pendingImport = false; /* @import seen, target not yet */
  let pendingCharset = false;
  let seenAnyToken = false;

  const markContent = () => {
    if (braceStack.length > 0)
      braceStack[braceStack.length - 1].hasContent = true;
  };
  /* A significant token at top level outside an open
   * @import/@charset/@layer statement closes @import. */
  const topLevelToken = () => {
    if (braceStack.length === 0 && statement === null)
      importsClosed = true;
  };

  const recordRef = (kind, rawValue) => {
    const classified = classifyRef(rawValue, opts);
    if (kind === "import") {
      if (classified.kind === "local")
        localRefs.push({ kind, pathPart: classified.pathPart });
      else if (classified.kind === "malformed")
        bump("import-malformed");
      else if (classified.kind === "fragment")
        bump("import-malformed");
      else bump("import-external");
      return;
    }
    counts.urlRefs += 1;
    if (classified.kind === "local") {
      counts.localUrls += 1;
      localRefs.push({ kind, pathPart: classified.pathPart });
    } else if (classified.kind === "fragment") {
      counts.fragmentUrls += 1;
    } else if (classified.kind === "external") {
      bump("url-external");
    } else if (classified.kind === "data") {
      bump("url-data");
    } else if (classified.kind === "dangerous") {
      bump("url-dangerous-scheme");
    } else if (classified.kind === "unknown-scheme") {
      bump("url-unknown-scheme");
    } else {
      bump("url-malformed");
    }
  };

  /* Consume a string starting at source[i] (a quote). Returns
   * the escape-decoded value, or null on a bad string. */
  const consumeString = () => {
    const quote = source[i];
    i += 1;
    let raw = "";
    while (i < n) {
      const ch = source[i];
      if (ch === quote) { i += 1; return decodeCssEscapes(raw); }
      if (ch === "\n" || ch === "\r" || ch === "\f") {
        bump("unterminated-string");
        return null; /* bad string ends before the newline */
      }
      if (ch === "\\" && i + 1 < n) {
        raw += source.slice(i, i + 2);
        i += 2;
        continue;
      }
      raw += ch;
      i += 1;
    }
    bump("unterminated-string");
    return null;
  };

  /* Skip whitespace and comments. Returns false on an
   * unterminated comment (counted; input exhausted). */
  const skipWsComments = () => {
    for (;;) {
      while (i < n && /[\t\n\f\r ]/.test(source[i])) i += 1;
      if (source.startsWith("/*", i)) {
        const end = source.indexOf("*/", i + 2);
        if (end === -1) {
          bump("unterminated-comment");
          i = n;
          return false;
        }
        i = end + 2;
        continue;
      }
      return true;
    }
  };

  /* Consume a url( ... ) token; source[i] is just past "(".
   * Records the reference under `kind`. */
  const consumeUrl = (kind) => {
    if (!skipWsComments()) {
      bump(kind === "import" ? "import-malformed" : "url-malformed");
      return;
    }
    if (i >= n) {
      bump("unbalanced-paren");
      bump(kind === "import" ? "import-malformed" : "url-malformed");
      return;
    }
    let value = null;
    let malformed = false;
    if (source[i] === "\"" || source[i] === "'") {
      value = consumeString();
      if (value === null) malformed = true;
      if (!skipWsComments()) malformed = true;
      if (i < n && source[i] === ")") i += 1;
      else {
        malformed = true;
        /* Resync at the closing paren if one is near. */
        while (i < n && source[i] !== ")" && source[i] !== ";" &&
            source[i] !== "}") i += 1;
        if (source[i] === ")") i += 1;
        else bump("unbalanced-paren");
      }
    } else {
      let raw = "";
      let closed = false;
      while (i < n) {
        const ch = source[i];
        if (ch === ")") { closed = true; i += 1; break; }
        if (ch === "\\" && i + 1 < n) {
          raw += source.slice(i, i + 2);
          i += 2;
          continue;
        }
        raw += ch;
        i += 1;
      }
      if (!closed) bump("unbalanced-paren");
      const trimmed = raw.replace(/[\t\n\f\r ]+$/, "");
      /* Unquoted url() may not contain whitespace, quotes,
       * parens, or control characters (CSS Syntax: bad-url). */
      if (/[\t\n\f\r "'()]/u.test(trimmed) ||
          /[\u0000-\u0008\u000b\u000e-\u001f\u007f]/.test(trimmed))
        malformed = true;
      value = decodeCssEscapes(trimmed);
    }
    if (malformed || value === null || value === "") {
      bump(kind === "import" ? "import-malformed" : "url-malformed");
      if (kind === "url") counts.urlRefs += 1;
      return;
    }
    recordRef(kind, value);
  };

  const IDENT_START = /[a-zA-Z_\u0080-\uffff-]/;
  const IDENT_CHAR = /[a-zA-Z0-9_\u0080-\uffff-]/;
  /* Consume an identifier (escapes included), decoded+lowered. */
  const consumeIdent = () => {
    let raw = "";
    while (i < n) {
      const ch = source[i];
      if (ch === "\\" && i + 1 < n && source[i + 1] !== "\n") {
        /* An escape may carry up to 6 hex digits + terminator;
         * consume generously, decodeCssEscapes validates. */
        const m = /^\\[0-9a-fA-F]{1,6}(?:\r\n|[\t\n\f\r ])?|^\\[\s\S]/
          .exec(source.slice(i));
        raw += m[0];
        i += m[0].length;
        continue;
      }
      if (!IDENT_CHAR.test(ch)) break;
      raw += ch;
      i += 1;
    }
    return decodeCssEscapes(raw).toLowerCase();
  };

  while (i < n) {
    const ch = source[i];
    if (/[\t\n\f\r ]/.test(ch)) { i += 1; continue; }
    if (source.startsWith("/*", i)) {
      const end = source.indexOf("*/", i + 2);
      if (end === -1) { bump("unterminated-comment"); i = n; break; }
      i = end + 2;
      continue;
    }
    /* CDO/CDC (<!-- and -->) are legacy top-level tokens. */
    if (braceStack.length === 0 &&
        (source.startsWith("<!--", i) ||
         source.startsWith("-->", i))) {
      i += source.startsWith("<!--", i) ? 4 : 3;
      continue;
    }

    if (ch === "\"" || ch === "'") {
      markContent();
      topLevelToken();
      const value = consumeString();
      seenAnyToken = true;
      if (pendingImport) {
        pendingImport = false;
        if (value === null || value === "")
          bump("import-malformed");
        else recordRef("import", value);
      } else if (pendingCharset) {
        pendingCharset = false;
        if (value === null || value === "")
          bump("charset-malformed");
      }
      continue;
    }

    if (ch === "@" && i + 1 < n &&
        (IDENT_START.test(source[i + 1]) || source[i + 1] === "\\")) {
      const atIndex = i;
      i += 1;
      const name = consumeIdent();
      markContent();
      seenAnyToken = true;
      if (name === "charset") {
        counts.charsets += 1;
        if (counts.charsets > 1) bump("charset-duplicate");
        else if (inline || braceStack.length > 0 ||
            atIndex !== sheetStart)
          bump("charset-position");
        if (braceStack.length === 0) statement = "charset";
        pendingCharset = true;
        importsClosed = true; /* nothing may precede a later
                                 @import except @import/@layer
                                 statements; @charset after the
                                 start is already a finding */
        if (counts.charsets === 1 && !inline &&
            braceStack.length === 0 && atIndex === sheetStart)
          importsClosed = false;
      } else if (name === "import") {
        counts.imports += 1;
        if (braceStack.length > 0 || importsClosed)
          bump("import-position");
        if (braceStack.length === 0) statement = "import";
        pendingImport = true;
      } else if (name === "layer" && braceStack.length === 0 &&
          statement === null) {
        statement = "layer"; /* statement form keeps @import
                                open; block form closes it at { */
      } else {
        topLevelToken();
      }
      continue;
    }

    if (IDENT_START.test(ch) || ch === "\\") {
      const ident = consumeIdent();
      markContent();
      topLevelToken();
      seenAnyToken = true;
      if (ident === "url" && source[i] === "(") {
        i += 1; /* consume "("; url parens are not depth-tracked
                   separately, consumeUrl owns the close */
        if (pendingImport) {
          pendingImport = false;
          consumeUrl("import");
        } else {
          consumeUrl("url");
        }
      }
      continue;
    }

    /* Punctuation. */
    i += 1;
    seenAnyToken = true;
    if (ch === "{") {
      if (pendingImport) {
        bump("import-malformed");
        pendingImport = false;
      }
      if (pendingCharset) {
        bump("charset-malformed");
        pendingCharset = false;
      }
      if (braceStack.length === 0) {
        /* A block at top level is a rule: @import is closed,
         * including an @layer block. */
        importsClosed = true;
        statement = null;
      }
      counts.blocks += 1;
      braceStack.push({ hasContent: false });
    } else if (ch === "}") {
      if (braceStack.length === 0) bump("unbalanced-brace");
      else {
        const block = braceStack.pop();
        if (!block.hasContent) bump("empty-rule");
        markContent(); /* a nested rule is parent content */
      }
      if (braceStack.length === 0) statement = null;
    } else if (ch === "(") {
      markContent();
      topLevelToken();
      parenDepth += 1;
    } else if (ch === ")") {
      markContent();
      if (parenDepth === 0) bump("unbalanced-paren");
      else parenDepth -= 1;
    } else if (ch === "[") {
      markContent();
      topLevelToken();
      bracketDepth += 1;
    } else if (ch === "]") {
      markContent();
      if (bracketDepth === 0) bump("unbalanced-bracket");
      else bracketDepth -= 1;
    } else if (ch === ";") {
      if (braceStack.length === 0) {
        if (pendingImport) {
          bump("import-malformed");
          pendingImport = false;
        }
        if (pendingCharset) {
          bump("charset-malformed");
          pendingCharset = false;
        }
        statement = null;
      }
      /* A lone ; is not block content (see empty-rule). */
    } else {
      markContent();
      topLevelToken();
    }
  }

  if (pendingImport) bump("import-malformed");
  if (pendingCharset) bump("charset-malformed");
  if (braceStack.length > 0)
    bump("unbalanced-brace", braceStack.length);
  if (parenDepth > 0) bump("unbalanced-paren", parenDepth);
  if (bracketDepth > 0) bump("unbalanced-bracket", bracketDepth);
  void seenAnyToken;

  const violations = RULES
    .filter((rule) => defects.get(rule) > 0)
    .map((rule) => ({ rule, count: defects.get(rule) }));
  return { counts, violations, localRefs };
}

/* Extract inline <style> block bodies from HTML. Style is raw
 * text: the first </style ends the block, exactly as browsers
 * parse it. An unclosed <style> is A100's unclosed-tag, not
 * re-counted here. */
function extractInlineStyles(html) {
  const blocks = [];
  for (const m of String(html).matchAll(
      /<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi))
    blocks.push(m[1]);
  return blocks;
}

/* Audit one stylesheet or one page's inline blocks and resolve
 * its local references. Returns { counts, violations } with
 * url-unresolved/import-unresolved folded in. */
function auditSource(css, siteDir, fromDirRel, opts) {
  const result = auditCss(css, opts);
  const extra = new Map();
  for (const ref of result.localRefs) {
    const resolved = resolveLocalRef(siteDir, fromDirRel,
      ref.pathPart, opts);
    if (resolved.error) {
      const rule = ref.kind === "import"
        ? "import-unresolved" : "url-unresolved";
      extra.set(rule, (extra.get(rule) || 0) + 1);
    }
  }
  if (extra.size > 0) {
    const merged = new Map(result.violations.map(
      (v) => [v.rule, v.count]));
    for (const [rule, count] of extra)
      merged.set(rule, (merged.get(rule) || 0) + count);
    result.violations = RULES.filter((rule) => merged.has(rule))
      .map((rule) => ({ rule, count: merged.get(rule) }));
  }
  return result;
}

/* Split violations into findings vs pinned known-legacy.
 * relPath is repo-relative ("site/..."). A pinned rule whose
 * observed count differs from the pin — including zero, i.e.
 * the defect vanished and the pin is stale — is a finding.
 * Same contract as the A87/A100 audits. */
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

function formatDetail(finding, inline) {
  return "css/" + finding.rule + ": " + finding.count +
    " occurrence(s)" +
    (inline ? " in inline <style> block(s)" : "") +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, never re-pin to pass)"
      : "");
}

function walkByExt(dir, ext) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkByExt(p, ext));
    else if (e.isFile() && e.name.endsWith(ext)) out.push(p);
  }
  return out;
}

function auditTree(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    cssFiles: 0, inlineBlocks: 0, blocks: 0, urlRefs: 0,
    localUrls: 0, fragmentUrls: 0, imports: 0, charsets: 0,
    knownLegacy: 0,
  };
  const addCounts = (counts) => {
    summary.blocks += counts.blocks;
    summary.urlRefs += counts.urlRefs;
    summary.localUrls += counts.localUrls;
    summary.fragmentUrls += counts.fragmentUrls;
    summary.imports += counts.imports;
    summary.charsets += counts.charsets;
  };
  const cssFiles = walkByExt(siteDir, ".css");
  const htmlFiles = walkByExt(siteDir, ".html");
  summary.cssFiles = cssFiles.length;
  for (const file of cssFiles) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep).join("/");
    let css;
    try { css = fs.readFileSync(file, "utf8"); }
    catch {
      findings.push({ check: "css", path: rel,
        detail: "css/inventory: stylesheet unreadable" });
      continue;
    }
    const dirRel = path.posix.dirname(rel.slice("site/".length));
    const { counts, violations } = auditSource(css, siteDir,
      dirRel === "." ? "" : dirRel, {});
    addCounts(counts);
    const applied = applyKnownLegacy(rel, violations);
    summary.knownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "css", path: rel,
        detail: formatDetail(finding, false) });
  }
  for (const file of htmlFiles) {
    const rel = "site/" +
      path.relative(siteDir, file).split(path.sep).join("/");
    let html;
    try { html = fs.readFileSync(file, "utf8"); }
    catch { continue; } /* A100/release inventory owns this */
    const blocks = extractInlineStyles(html);
    if (blocks.length === 0) continue;
    summary.inlineBlocks += blocks.length;
    const dirRel = path.posix.dirname(rel.slice("site/".length));
    const merged = new Map();
    for (const block of blocks) {
      const { counts, violations } = auditSource(block, siteDir,
        dirRel === "." ? "" : dirRel, { inline: true });
      addCounts(counts);
      for (const v of violations)
        merged.set(v.rule, (merged.get(v.rule) || 0) + v.count);
    }
    const violations = RULES.filter((rule) => merged.has(rule))
      .map((rule) => ({ rule, count: merged.get(rule) }));
    const applied = applyKnownLegacy(rel, violations);
    summary.knownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "css", path: rel,
        detail: formatDetail(finding, true) });
  }
  if (cssFiles.length === 0 && summary.inlineBlocks === 0)
    findings.push({ check: "css", path: "site",
      detail: "css/inventory: no CSS files or inline <style> " +
        "blocks found under site/" });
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
        "Usage: node tools/css-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error("css-audit: unknown argument: " + argv[i]);
      console.error(
        "Usage: node tools/css-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("css-audit: " +
      (result.ok ? "PASS" : "FAIL") +
      " (" + result.findings.length + " finding(s))");
    console.log("  css files: " + s.cssFiles +
      "; inline style blocks: " + s.inlineBlocks +
      "; blocks: " + s.blocks +
      "; url() refs: " + s.urlRefs +
      " (local " + s.localUrls +
      ", fragment " + s.fragmentUrls + ")" +
      "; @imports: " + s.imports +
      "; @charsets: " + s.charsets +
      "; known-legacy pinned occurrences: " + s.knownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " + f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = {
  auditCss, auditSource, auditTree, applyKnownLegacy,
  extractInlineStyles, classifyRef, resolveLocalRef,
  formatDetail, RULES, KNOWN_LEGACY, BASE_PATH, SELF_ORIGIN,
};
