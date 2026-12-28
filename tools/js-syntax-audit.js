"use strict";
/* ApexVoidX A112: JavaScript syntax + module-graph audit
 * over site/.
 *
 * Deterministic, offline, pure-Node, read-only. Wired into
 * tools/release-audit.js as the `js-syntax` check and
 * runnable standalone, the same integration shape as the
 * A100/A102/A104/A106/A108/A110 audits. Fail-closed: every
 * rule below produces a named finding with a count;
 * findings carry path + rule name + counts only, never
 * source text, specifier values, or parser error messages
 * (a shipped string literal could carry a secret, and a
 * specifier is a value like any other). Shipped code is
 * parsed, never executed: no eval, no import() of site
 * files, no child processes.
 *
 * Coverage was checked against the existing gate first.
 * A110 owns how pages load scripts (external srcs, CSP
 * hashes, duplicate loads, async/defer/module coherence,
 * hints) from markup; A41 owns JS-constructed URLs; A92
 * mark-only JS string references can mark a target
 * referenced but never fail on a dangling one. None of
 * them parse the shipped JavaScript itself: a syntax
 * error in a hand-written asset, module-only syntax
 * (import/export/import.meta/top-level await) in a file
 * a page loads as a classic script, a static import
 * whose target was renamed away, a bare specifier no
 * importmap can resolve, or a duplicated export name
 * would ship green and throw in the browser. A112 owns
 * exactly that: parseability of every shipped JS file
 * and inline executable script under the goal (classic
 * script vs module) it is actually loaded as, plus the
 * static/dynamic import graph's specifier resolution.
 * It reuses A110's page scanner and reference classifier
 * for load-kind derivation instead of re-deriving markup
 * rules, and does not re-check anything A110 names.
 *
 * Load-kind derivation (expected goal per file):
 *   - <script src> type classic/module on any page, and
 *     <link rel="modulepreload"> targets (module);
 *   - .mjs is module, .cjs is classic, a service-worker
 *     basename (sw.js / service-worker.js) is classic
 *     (module workers need an explicit registration type
 *     this tree does not use);
 *   - the import graph: a literal local static, re-export
 *     or dynamic-import target of any shipped file is a
 *     module (dynamic import() loads a module even from
 *     a classic script), propagated to a fixpoint;
 *   - a file expected as both goals must parse as both;
 *   - a file with no derived expectation (unreferenced)
 *     must parse as at least one goal and is tallied by
 *     which goals it satisfies — reachability/orphan
 *     findings stay A92/A110's, not duplicated here.
 * Inline executable scripts (no src) are parsed under
 * their declared type; data blocks (JSON-LD, importmap,
 * speculation rules) are tallied, not parsed as JS. A
 * script element with both src and a body executes only
 * the src in browsers, so the body is not a unit here.
 *
 * Parsing: classic goal is exact — vm.Script compiles
 * without executing. Module goal is exact when
 * vm.SourceTextModule is available (Node flag
 * --experimental-vm-modules) and otherwise a documented
 * transform approximation: import declarations and
 * export lists/star re-exports are removed by token
 * span, `export` keywords on declarations are stripped,
 * `export default <expr>` is wrapped as an expression
 * statement, and import.meta is replaced by an object
 * literal. The remainder is compiled as a strict-mode
 * classic script, which judges module strictness
 * (octal literals, `with`, duplicate parameters,
 * reserved-word bindings, illegal top-level return and
 * yield) exactly as a module does; only a file with a
 * top-level-await candidate is compiled inside an async
 * strict wrapper instead, where top-level return is
 * checked lexically (return outside any function body;
 * reserved words used as method names — `return(e){}`,
 * `with(...e){}`, `catch(e){}` in the compiled bundle —
 * are definitions, not statements). Known transform
 * limits are listed under Limits
 * below; the transform never rewrites files, only the
 * in-memory copy handed to the compiler.
 *
 * Specifier policy follows the shipped CSP
 * (script-src 'self' + inline hashes) and the absence
 * of any importmap: a local relative specifier must
 * resolve to an existing shipped .js/.mjs file exactly
 * as written (browsers do not guess extensions or
 * directory indexes); a root-absolute specifier is
 * accepted only under the deployed base path
 * (/oddity-console/...) and otherwise escapes the
 * deployment; bare specifiers cannot resolve without
 * an importmap; http(s)/protocol-relative specifiers
 * are external and CSP-blocked; data:/blob:/node: and
 * other schemes are non-file specifiers. A resolved
 * target that is not .js/.mjs (JSON/CSS/wasm module)
 * is a finding unless the declaration carries an
 * import assertion/attribute (`with { type: ... }`),
 * in which case it is tallied only. Dynamic import()
 * with a literal string or substitution-free template
 * specifier is resolved the same way; a non-literal
 * specifier is counted unknown and is a finding, never
 * assumed safe — runtime-assembled specifiers are
 * exactly what a static gate cannot clear, so shipping
 * one stays a deliberate, pinnable decision.
 *
 * Measured on the 700d1ca tree: 63 shipped JS files,
 * 2,347,843 bytes (53 classic-expected, 10
 * module-expected, 0 both, 0 unknown-kind), every file
 * parseable under its expected goal — 53 parse under
 * both goals, 10 module-only, 0 classic-only; the 10
 * module files are the compiled hashed bundles (index
 * entry loaded type=module by the seven compiled
 * legacy pages, nine chunks reached through the
 * graph), parse-only and never hand-edited. Extraction
 * was cross-checked against vm.SourceTextModule
 * dependencySpecifiers under --experimental-vm-modules:
 * identical specifier sets for all 63 files, and the
 * exact-module run of this audit also passes. 12
 * static imports, 0 re-exports, 8 dynamic imports (all
 * literal template specifiers in the compiled index
 * bundle), every one of the 20 specifiers local and
 * resolved; 3 import.meta uses (compiled index
 * bundle); 14 exported names; 20 require() calls
 * tallied in dual-load classic files; 14 inline
 * executable scripts, all classic, all parseable, plus
 * 1 inline data block. No defect found, no
 * known-legacy pins,
 * zero site/ bytes changed, so no CACHE_VERSION bump
 * (A90) and no hash-pin update was required.
 *
 * Rules (count = defects of that class in the file/page):
 *   inventory            no JS files under site/, or an
 *                        unreadable JS/HTML file.
 *   syntax-error         source does not parse under an
 *                        expected goal (count = failed
 *                        expected goals; an unknown-kind
 *                        file failing both goals counts
 *                        1). Parser messages never echoed.
 *   module-syntax-in-classic
 *                        classic-expected source parses
 *                        only as a module (import/export
 *                        declarations, import.meta, or
 *                        top-level await in a classic
 *                        load — a browser SyntaxError).
 *   missing-import-target
 *                        literal local specifier resolves
 *                        inside site/ to no shipped file.
 *   specifier-escapes-site
 *                        local relative specifier resolves
 *                        outside site/.
 *   root-absolute-specifier
 *                        root-absolute specifier outside
 *                        the deployed base path.
 *   bare-specifier       bare specifier (package name,
 *                        @scope/name, #imports) with no
 *                        importmap to resolve it.
 *   external-specifier   http:/https:/protocol-relative
 *                        specifier (CSP script-src 'self'
 *                        blocks it; never fetched).
 *   non-file-specifier   data:/blob:/node:/file: or any
 *                        other scheme specifier.
 *   empty-specifier      empty-string specifier.
 *   non-js-import-target resolved target is not .js/.mjs
 *                        and the declaration carries no
 *                        import assertion/attribute.
 *   duplicate-export     an exported name declared more
 *                        than once (count = occurrences
 *                        beyond the first per name;
 *                        `export default` is the name
 *                        "default"). Star re-exports add
 *                        no names here (see Limits).
 *   dynamic-import-unknown
 *                        dynamic import() whose specifier
 *                        is not a literal string or
 *                        substitution-free template.
 *
 * Limits: static only — runtime behaviour, execution
 * order, and whether code paths ever run are unproven,
 * and physical-device behaviour is owner item A8.
 * Without --experimental-vm-modules the module goal is
 * the transform approximation above: it can in
 * principle misjudge exotic forms (an `export default`
 * expression relying on ASI with no semicolon before a
 * following statement, `new.target` at module top
 * level, export of an undeclared name — a link-time
 * error the transform cannot see, duplicate exports
 * arriving only through star re-exports, and binding
 * names inside destructuring export patterns are
 * collected heuristically). The lexer is hand-rolled:
 * regex-vs-division uses the standard previous-token
 * heuristic (a regex immediately after a block-closing
 * `}` is read as division), identifiers with non-ASCII
 * characters are approximated, and a specifier hidden
 * in a mis-lexed region could be missed — the compiler
 * remains the authority on syntax, the lexer only
 * extracts declarations and specifiers. Dynamic-import
 * specifiers in classic scripts resolve against the
 * document base in browsers; here they resolve against
 * the importing file, an approximation that can
 * misjudge a page-relative classic dynamic import.
 * Worker construction and service-worker registration
 * string paths are not followed (A92/A110 reference
 * rules cover shipped-file reachability); only the
 * sw.js/service-worker.js basename implies classic.
 * require() calls are tallied, not resolved: shipped
 * classic files dual-load under Node tests where
 * require is real, and browsers never provide it.
 * Same-model tooling is not independent verification;
 * integration is not intelligence; no rating claim
 * follows.
 *
 * Usage:
 *   node tools/js-syntax-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditTree } =
 *   require("./tools/js-syntax-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const scriptLoading = require("./script-loading-audit.js");

const BASE_PATH = scriptLoading.BASE_PATH;
const JS_EXTS = new Set([".js", ".mjs", ".cjs"]);
const MODULE_TARGET_EXTS = new Set([".js", ".mjs"]);
const SW_BASENAMES = new Set(["sw.js", "service-worker.js"]);

const RULES = [
  "syntax-error", "module-syntax-in-classic",
  "missing-import-target", "specifier-escapes-site",
  "root-absolute-specifier", "bare-specifier",
  "external-specifier", "non-file-specifier",
  "empty-specifier", "non-js-import-target",
  "duplicate-export", "dynamic-import-unknown",
];

/* Known-legacy pins: exact path + rule + count, the
 * A108/A110 pattern. Empty on the 700d1ca tree — every
 * shipped JS file parses under its expected goal and
 * every specifier resolves, including the ten compiled
 * hashed bundles (parse-only, never hand-edited). If a
 * future compiled bundle ships a defect this audit
 * names, pin its exact count/class here with the reason
 * in docs/js-syntax-audit-a112.md; never re-pin to pass.
 * Growth, shrinkage, or a fix without a pin update is a
 * stale-pin finding. A pinned file absent from the tree
 * does not trip its pin (synthetic fixtures). */
const KNOWN_LEGACY = {};

/* ---------------- lexer ----------------
 * Token: { t, v, start, end } with t one of id, str,
 * tpl (substitution-free template, v = literal value),
 * tplpart, num, regex, priv, punct. String/template
 * values are unescaped only enough for specifier
 * resolution; they are never echoed in findings. */
const REGEX_AFTER_ID = new Set([
  "return", "typeof", "case", "delete", "void", "in",
  "instanceof", "new", "do", "else", "yield", "await",
  "throw",
]);
const PUNCTS = [
  ">>>=", "...", "===", "!==", ">>>", "**=", "<<=",
  ">>=", "&&=", "||=", "??=", "=>", "==", "!=", "<=",
  ">=", "&&", "||", "??", "?.", "++", "--", "+=", "-=",
  "*=", "/=", "%=", "&=", "|=", "^=", "<<", ">>", "**",
];

function unescapeLiteral(raw) {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c !== "\\" || i + 1 >= raw.length) { out += c; continue; }
    const n = raw[++i];
    if (n === "n") out += "\n";
    else if (n === "r") out += "\r";
    else if (n === "t") out += "\t";
    else if (n === "b") out += "\b";
    else if (n === "f") out += "\f";
    else if (n === "v") out += "\v";
    else if (n === "0") out += "\0";
    else if (n === "x" &&
        /^[0-9a-fA-F]{2}$/.test(raw.slice(i + 1, i + 3))) {
      out += String.fromCharCode(
        parseInt(raw.slice(i + 1, i + 3), 16));
      i += 2;
    } else if (n === "u" && raw[i + 1] === "{") {
      const close = raw.indexOf("}", i + 2);
      if (close > 0) {
        const cp = parseInt(raw.slice(i + 2, close), 16);
        if (Number.isFinite(cp) && cp <= 0x10ffff)
          out += String.fromCodePoint(cp);
        i = close;
      } else out += n;
    } else if (n === "u" &&
        /^[0-9a-fA-F]{4}$/.test(raw.slice(i + 1, i + 5))) {
      out += String.fromCharCode(
        parseInt(raw.slice(i + 1, i + 5), 16));
      i += 4;
    } else if (n === "\n") { /* line continuation */ }
    else if (n === "\r") { if (raw[i + 1] === "\n") i += 1; }
    else out += n;
  }
  return out;
}

const isIdStart = (c) =>
  /[A-Za-z_$]/.test(c) || c.charCodeAt(0) >= 128;
const isIdChar = (c) =>
  /[A-Za-z0-9_$]/.test(c) || c.charCodeAt(0) >= 128;

function regexAllowed(prev) {
  if (!prev) return true;
  if (prev.t === "id") return REGEX_AFTER_ID.has(prev.v);
  if (prev.t === "punct")
    return !([")", "]", "}", "++", "--", "`"]
      .includes(prev.v));
  return false;
}

function lexJs(src) {
  const tokens = [];
  const stack = []; /* {kind:"tpl",...} | {kind:"subst",braces} */
  let i = 0;
  if (src.startsWith("#!")) {
    const nl = src.indexOf("\n");
    i = nl === -1 ? src.length : nl + 1;
  }
  if (src.charCodeAt(i) === 0xfeff) i += 1;
  const push = (t, v, start, end) =>
    tokens.push({ t, v, start, end });

  while (i < src.length) {
    const top = stack[stack.length - 1];
    if (top && top.kind === "tpl") {
      /* Template raw text until ` or ${ or EOF. */
      const start = i;
      let raw = "";
      let closed = null;
      while (i < src.length) {
        const c = src[i];
        if (c === "\\") { raw += src.slice(i, i + 2); i += 2; continue; }
        if (c === "`") { closed = "`"; break; }
        if (c === "$" && src[i + 1] === "{") { closed = "${"; break; }
        raw += c; i += 1;
      }
      if (closed === "`") {
        stack.pop();
        if (top.hadSubst) {
          push("tplpart", null, start, i);
          push("punct", "`", i, i + 1);
        } else {
          push("tpl", unescapeLiteral(raw), top.start, i + 1);
        }
        i += 1;
      } else if (closed === "${") {
        if (!top.hadSubst) {
          top.hadSubst = true;
          push("punct", "`", top.start, top.start + 1);
        }
        push("tplpart", null, start, i);
        push("punct", "${", i, i + 2);
        stack.push({ kind: "subst", braces: 0 });
        i += 2;
      } else {
        /* Unterminated template: compiler reports it. */
        stack.pop();
        push("tplpart", null, start, i);
      }
      continue;
    }

    const c = src[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r" ||
        c === "\v" || c === "\f" || c === "\u00a0" ||
        c === "\ufeff") { i += 1; continue; }
    if (c === "/" && src[i + 1] === "/") {
      const nl = src.indexOf("\n", i + 2);
      i = nl === -1 ? src.length : nl + 1;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const close = src.indexOf("*/", i + 2);
      i = close === -1 ? src.length : close + 2;
      continue;
    }
    if (c === '"' || c === "'") {
      const start = i;
      i += 1;
      let raw = "";
      while (i < src.length && src[i] !== c && src[i] !== "\n") {
        if (src[i] === "\\") {
          raw += src.slice(i, i + 2); i += 2; continue;
        }
        raw += src[i]; i += 1;
      }
      if (src[i] === c) i += 1;
      push("str", unescapeLiteral(raw), start, i);
      continue;
    }
    if (c === "`") {
      stack.push({ kind: "tpl", start: i, hadSubst: false });
      i += 1;
      continue;
    }
    if (c === "}" && top && top.kind === "subst" &&
        top.braces === 0) {
      stack.pop();
      push("punct", "}", i, i + 1);
      i += 1;
      continue;
    }
    if (c === "/" && regexAllowed(tokens[tokens.length - 1])) {
      /* Tentative regex literal; a newline before the
       * closing slash means it was division after all. */
      let j = i + 1;
      let inClass = false;
      let ok = false;
      while (j < src.length) {
        const d = src[j];
        if (d === "\n") break;
        if (d === "\\") { j += 2; continue; }
        if (d === "[") inClass = true;
        else if (d === "]") inClass = false;
        else if (d === "/" && !inClass) { ok = true; break; }
        j += 1;
      }
      if (ok) {
        let k = j + 1;
        while (k < src.length && isIdChar(src[k])) k += 1;
        push("regex", null, i, k);
        i = k;
        continue;
      }
      /* fall through to punctuator handling */
    }
    if (/[0-9]/.test(c) ||
        (c === "." && /[0-9]/.test(src[i + 1] || ""))) {
      /* Manual scan: a regex over src.slice(i) would
       * copy the rest of a large bundle per number. */
      let j = i;
      if (src[j] === "0" && /[xXbBoO]/.test(src[j + 1] || "")) {
        j += 2;
        while (j < src.length &&
            /[0-9a-fA-F_]/.test(src[j])) j += 1;
      } else {
        while (j < src.length && /[0-9_]/.test(src[j])) j += 1;
        if (src[j] === "." &&
            !/[A-Za-z_$]/.test(src[j + 1] || "")) {
          j += 1;
          while (j < src.length && /[0-9_]/.test(src[j]))
            j += 1;
        }
        if (/[eE]/.test(src[j] || "")) {
          let k = j + 1;
          if (src[k] === "+" || src[k] === "-") k += 1;
          if (/[0-9]/.test(src[k] || "")) {
            j = k;
            while (j < src.length && /[0-9_]/.test(src[j]))
              j += 1;
          }
        }
      }
      if (src[j] === "n") j += 1;
      push("num", null, i, j);
      i = j;
      continue;
    }
    if (c === "#" && isIdStart(src[i + 1] || "")) {
      let j = i + 2;
      while (j < src.length && isIdChar(src[j])) j += 1;
      push("priv", src.slice(i, j), i, j);
      i = j;
      continue;
    }
    if (isIdStart(c) || (c === "\\" && src[i + 1] === "u")) {
      let j = i;
      let value = "";
      while (j < src.length) {
        if (src[j] === "\\" && src[j + 1] === "u") {
          /* Escaped identifier char: keep raw so a
           * spelled-out keyword never equals the keyword
           * (keywords may not contain escapes). */
          let k = j + 2;
          if (src[k] === "{") {
            while (k < src.length && src[k] !== "}") k += 1;
            k += 1;
          } else k += 4;
          value += src.slice(j, k);
          j = k;
          continue;
        }
        if (!isIdChar(src[j])) break;
        value += src[j];
        j += 1;
      }
      push("id", value, i, j);
      i = j;
      continue;
    }
    let punct = null;
    for (const p of PUNCTS) {
      if (!src.startsWith(p, i)) continue;
      if (p === "?." && /[0-9]/.test(src[i + 2] || ""))
        continue;
      punct = p;
      break;
    }
    if (punct === null) punct = c;
    if (punct === "{" && top && top.kind === "subst")
      top.braces += 1;
    if (punct === "}" && top && top.kind === "subst" &&
        top.braces > 0)
      top.braces -= 1;
    push("punct", punct, i, i + punct.length);
    i += punct.length;
  }
  return tokens;
}

/* ---------------- extraction ----------------
 * Walk tokens once: static import / re-export
 * specifiers, dynamic import specifiers (literal or
 * unknown), import.meta count, exported names, require()
 * tally, top-level return count, and the token-span
 * edits the module transform needs. Values (specifiers,
 * names) stay inside the audit; findings never echo
 * them. */
const CONTROL_PAREN_KEYWORDS = new Set([
  "if", "for", "while", "switch", "catch", "with",
]);

function extractModuleInfo(tokens) {
  const info = {
    staticImports: [], /* {spec, assertion} */
    reexports: [],     /* {spec, assertion} */
    dynamic: [],       /* {spec|null} */
    importMeta: 0,
    exportedNames: [],
    requireCalls: 0,
    topLevelReturns: 0,
    topLevelAwaitCandidates: 0,
    hasModuleSyntax: false,
    edits: [],         /* {start, end, text} */
  };
  const at = (idx) => tokens[idx] || null;
  const isPunct = (tok, v) => tok && tok.t === "punct" &&
    tok.v === v;
  const isId = (tok, v) => tok && tok.t === "id" &&
    (v === undefined || tok.v === v);

  /* Matching-close index for an opening punct token. */
  function matchClose(idx) {
    const open = tokens[idx].v;
    const close = open === "{" || open === "${" ? "}"
      : open === "(" ? ")" : "]";
    let depth = 0;
    for (let j = idx; j < tokens.length; j++) {
      const tok = tokens[j];
      if (tok.t !== "punct") continue;
      if (tok.v === open || (close === "}" && tok.v === "${"))
        depth += 1;
      else if (tok.v === close) {
        depth -= 1;
        if (depth === 0) return j;
      }
    }
    return tokens.length - 1;
  }

  /* End index (exclusive) of an import/export-from
   * declaration whose specifier string token is at
   * specIdx: optional assertion/attribute clause and
   * optional semicolon. Returns {endIdx, assertion}. */
  function declarationEnd(specIdx) {
    let j = specIdx + 1;
    let assertion = false;
    if ((isId(at(j), "with") || isId(at(j), "assert")) &&
        isPunct(at(j + 1), "{")) {
      assertion = true;
      j = matchClose(j + 1) + 1;
    }
    if (isPunct(at(j), ";")) j += 1;
    return { endIdx: j, assertion };
  }

  /* Exported names from a { ... } export list whose
   * opening brace is at idx. */
  function exportListNames(idx) {
    const close = matchClose(idx);
    const names = [];
    let j = idx + 1;
    while (j < close) {
      const tok = tokens[j];
      if (tok.t === "id" || tok.t === "str") {
        if (isId(at(j + 1), "as")) {
          const alias = at(j + 2);
          if (alias && (alias.t === "id" || alias.t === "str"))
            names.push(alias.v);
          j += 3;
        } else {
          if (tok.t === "id") names.push(tok.v);
          j += 1;
        }
      } else j += 1;
    }
    return { names, closeIdx: close };
  }

  /* Binding names in a destructuring pattern spanning
   * tokens [startIdx, closeIdx]. Heuristic (see Limits):
   * an identifier is a binding when the previous token
   * is { , [ : or ... and it is not a property key
   * (next token is not :), and not a default value. */
  function patternNames(startIdx, closeIdx) {
    const names = [];
    for (let j = startIdx + 1; j < closeIdx; j++) {
      const tok = tokens[j];
      if (tok.t !== "id") continue;
      const prev = tokens[j - 1];
      const next = tokens[j + 1];
      const prevOk = prev && prev.t === "punct" &&
        ["{", ",", "[", ":", "..."].includes(prev.v);
      const keyOnly = isPunct(next, ":");
      if (prevOk && !keyOnly) names.push(tok.v);
    }
    return names;
  }

  /* Names bound by an export var/let/const declaration;
   * idx is the keyword token index. */
  function declarationNames(idx) {
    const names = [];
    let j = idx + 1;
    while (j < tokens.length) {
      const tok = tokens[j];
      if (tok.t === "id") { names.push(tok.v); j += 1; }
      else if (isPunct(tok, "{") || isPunct(tok, "[")) {
        const close = matchClose(j);
        names.push(...patternNames(j, close));
        j = close + 1;
      } else break;
      /* Skip initializer to a depth-0 comma/semicolon. */
      let depth = 0;
      let more = false;
      while (j < tokens.length) {
        const t = tokens[j];
        if (t.t === "punct") {
          if (["(", "[", "{", "${"].includes(t.v)) depth += 1;
          else if ([")", "]", "}"].includes(t.v)) {
            if (depth === 0) break;
            depth -= 1;
          } else if (depth === 0 && t.v === ",") {
            more = true; j += 1; break;
          } else if (depth === 0 && t.v === ";") break;
        } else if (depth === 0 && t.t === "id" &&
            (t.v === "export" || t.v === "import")) break;
        j += 1;
      }
      if (!more) break;
    }
    return names;
  }

  let braceDepth = 0;
  const braceStack = []; /* true = function body */
  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    const prev = at(idx - 1);
    const next = at(idx + 1);
    const prevIsDot = isPunct(prev, ".") || isPunct(prev, "?.");

    if (tok.t === "punct" &&
        (tok.v === "{" || tok.v === "${")) {
      let fnBody = false;
      if (tok.v === "{") {
        if (isPunct(prev, "=>")) fnBody = true;
        else if (isPunct(prev, ")")) {
          /* Method/function body unless the paren group
           * belongs to a control-flow keyword. */
          let depth = 0;
          let openIdx = idx - 1;
          for (let j = idx - 1; j >= 0; j--) {
            const t = tokens[j];
            if (t.t !== "punct") continue;
            if (t.v === ")") depth += 1;
            else if (t.v === "(") {
              depth -= 1;
              if (depth === 0) { openIdx = j; break; }
            }
          }
          const before = at(openIdx - 1);
          fnBody = !(before && before.t === "id" &&
            CONTROL_PAREN_KEYWORDS.has(before.v));
          /* A control keyword in method-definition
           * position is a method name, not control flow:
           * `with(...e){...}` / `catch(e){...}` after a
           * comma in an object literal (compiled bundle),
           * or after static/get/set/async/*. A statement
           * cannot follow a comma, so this is unambiguous
           * for the comma case. */
          if (!fnBody && before && before.t === "id") {
            const beforeKw = at(openIdx - 2);
            if (isPunct(beforeKw, ",") ||
                isPunct(beforeKw, "*") ||
                isId(beforeKw, "static") ||
                isId(beforeKw, "get") ||
                isId(beforeKw, "set") ||
                isId(beforeKw, "async"))
              fnBody = true;
          }
          /* `function name() {` / `function() {`: the
           * token before ( is a name or `function`. */
          if (isId(before, "function")) fnBody = true;
          const before2 = at(openIdx - 2);
          if (isId(before2, "function")) fnBody = true;
        }
      }
      braceStack.push(fnBody);
      braceDepth += 1;
      continue;
    }
    if (isPunct(tok, "}")) {
      braceStack.pop();
      braceDepth = Math.max(0, braceDepth - 1);
      continue;
    }
    if (tok.t !== "id" || prevIsDot) continue;

    /* Reserved words are legal method/property names:
     * `return(e){...}`, `with(...e){...}`, `{import: 1}`
     * in the compiled bundle are definitions, not
     * statements or dynamic imports. A name followed by
     * a parenthesized list and a body brace, in
     * definition position, is a method definition. */
    if (isPunct(next, "(") &&
        (isPunct(prev, "{") || isPunct(prev, ",") ||
         isPunct(prev, ";") || isPunct(prev, "}") ||
         isPunct(prev, "*") || isId(prev, "static") ||
         isId(prev, "get") || isId(prev, "set") ||
         isId(prev, "async"))) {
      const close = matchClose(idx + 1);
      if (isPunct(at(close + 1), "{")) continue;
    }
    if (isPunct(next, ":") &&
        (isPunct(prev, "{") || isPunct(prev, ",")))
      continue;

    if (tok.v === "return") {
      if (!braceStack.some(Boolean))
        info.topLevelReturns += 1;
      continue;
    }
    if (tok.v === "await" && !braceStack.some(Boolean)) {
      info.topLevelAwaitCandidates += 1;
      continue;
    }
    if (tok.v === "require" && isPunct(next, "(")) {
      info.requireCalls += 1;
      continue;
    }
    if (tok.v === "import") {
      if (isPunct(next, "(")) {
        const arg = at(idx + 2);
        if (arg && (arg.t === "str" || arg.t === "tpl"))
          info.dynamic.push({ spec: arg.v });
        else info.dynamic.push({ spec: null });
        continue;
      }
      if (isPunct(next, ".") && isId(at(idx + 2), "meta")) {
        info.importMeta += 1;
        info.hasModuleSyntax = true;
        info.edits.push({ start: tok.start,
          end: at(idx + 2).end, text: "({})" });
        continue;
      }
      if (braceDepth === 0 && next &&
          (next.t === "str" || next.t === "id" ||
           isPunct(next, "{") || isPunct(next, "*"))) {
        /* Static import declaration: first string token
         * before any semicolon is the specifier. */
        let specIdx = -1;
        for (let j = idx + 1; j < tokens.length; j++) {
          if (tokens[j].t === "str") { specIdx = j; break; }
          if (isPunct(tokens[j], ";")) break;
        }
        if (specIdx !== -1) {
          const { endIdx, assertion } =
            declarationEnd(specIdx);
          info.staticImports.push(
            { spec: tokens[specIdx].v, assertion });
          info.hasModuleSyntax = true;
          info.edits.push({ start: tok.start,
            end: tokens[endIdx - 1].end, text: ";" });
          idx = endIdx - 1;
        }
      }
      continue;
    }
    if (tok.v === "export" && braceDepth === 0 && next) {
      if (isPunct(next, "{")) {
        const { names, closeIdx } = exportListNames(idx + 1);
        info.exportedNames.push(...names);
        info.hasModuleSyntax = true;
        if (isId(at(closeIdx + 1), "from") &&
            at(closeIdx + 2) &&
            at(closeIdx + 2).t === "str") {
          const specIdx = closeIdx + 2;
          const { endIdx, assertion } =
            declarationEnd(specIdx);
          info.reexports.push(
            { spec: tokens[specIdx].v, assertion });
          info.edits.push({ start: tok.start,
            end: tokens[endIdx - 1].end, text: ";" });
          idx = endIdx - 1;
        } else {
          let endIdx = closeIdx + 1;
          if (isPunct(at(endIdx), ";")) endIdx += 1;
          info.edits.push({ start: tok.start,
            end: tokens[endIdx - 1].end, text: ";" });
          idx = endIdx - 1;
        }
        continue;
      }
      if (isPunct(next, "*")) {
        info.hasModuleSyntax = true;
        let j = idx + 2;
        if (isId(at(j), "as")) {
          const alias = at(j + 1);
          if (alias && (alias.t === "id" || alias.t === "str"))
            info.exportedNames.push(alias.v);
          j += 2;
        }
        if (isId(at(j), "from") && at(j + 1) &&
            at(j + 1).t === "str") {
          const { endIdx, assertion } = declarationEnd(j + 1);
          info.reexports.push(
            { spec: tokens[j + 1].v, assertion });
          info.edits.push({ start: tok.start,
            end: tokens[endIdx - 1].end, text: ";" });
          idx = endIdx - 1;
        }
        continue;
      }
      if (isId(next, "default")) {
        info.exportedNames.push("default");
        info.hasModuleSyntax = true;
        const after = at(idx + 2);
        const after2 = at(idx + 3);
        if (isId(after, "function") || isId(after, "class") ||
            (isId(after, "async") && isId(after2, "function"))) {
          info.edits.push({ start: tok.start,
            end: next.end, text: "" });
        } else {
          /* export default <expr>; -> void (<expr>); */
          info.edits.push({ start: tok.start,
            end: next.end, text: "void (" });
          let depth = 0;
          let insertAt = null;
          for (let j = idx + 2; j < tokens.length; j++) {
            const t = tokens[j];
            if (t.t === "punct") {
              if (["(", "[", "{", "${"].includes(t.v))
                depth += 1;
              else if ([")", "]", "}"].includes(t.v))
                depth -= 1;
              else if (depth === 0 && t.v === ";") {
                insertAt = t.start;
                break;
              }
            } else if (depth === 0 && t.t === "id" &&
                (t.v === "export" || t.v === "import") &&
                j > idx + 2) {
              insertAt = t.start;
              break;
            }
          }
          if (insertAt === null)
            insertAt = tokens.length
              ? tokens[tokens.length - 1].end : tok.end;
          info.edits.push({ start: insertAt, end: insertAt,
            text: "\n);" });
        }
        continue;
      }
      if (isId(next, "const") || isId(next, "let") ||
          isId(next, "var")) {
        info.exportedNames.push(
          ...declarationNames(idx + 1));
        info.hasModuleSyntax = true;
        info.edits.push({ start: tok.start, end: tok.end,
          text: "" });
        continue;
      }
      if (isId(next, "function") || isId(next, "class") ||
          (isId(next, "async") &&
           isId(at(idx + 2), "function"))) {
        let nameIdx = idx + 2;
        if (isId(next, "async")) nameIdx = idx + 3;
        if (isPunct(at(nameIdx), "*")) nameIdx += 1;
        const nameTok = at(nameIdx);
        if (nameTok && nameTok.t === "id")
          info.exportedNames.push(nameTok.v);
        info.hasModuleSyntax = true;
        info.edits.push({ start: tok.start, end: tok.end,
          text: "" });
        continue;
      }
    }
  }
  return info;
}

/* ---------------- parsing ---------------- */
function parseClassic(src) {
  try {
    new vm.Script(src);
    return true;
  } catch {
    return false;
  }
}

function parseModule(src, info) {
  if (typeof vm.SourceTextModule === "function") {
    try {
      new vm.SourceTextModule(src);
      return true;
    } catch {
      return false;
    }
  }
  let body = src;
  if (body.startsWith("#!")) {
    const nl = body.indexOf("\n");
    body = nl === -1 ? "" : body.slice(nl + 1);
    /* Edits were computed on the original offsets; a
     * hashbang shifts them. Recompute is overkill: a
     * shipped browser file with a hashbang is already
     * outside the measured tree, so fail closed by
     * blanking the hashbang line in place instead. */
    body = src.replace(/^#[^\n]*/,
      (m) => " ".repeat(m.length));
  }
  const edits = [...info.edits]
    .sort((a, b) => b.start - a.start);
  for (const edit of edits)
    body = body.slice(0, edit.start) + edit.text +
      body.slice(edit.end);
  try {
    if (info.topLevelAwaitCandidates === 0) {
      /* No top-level await: a strict classic script
       * judges the transformed body exactly as a module
       * does, including illegal top-level return and
       * reserved yield. */
      new vm.Script("\"use strict\";\n" + body);
    } else {
      /* Top-level await needs the async wrapper, which
       * would wrongly allow a top-level return; that
       * one case is checked lexically. */
      if (info.topLevelReturns > 0) return false;
      new vm.Script("(async () => { \"use strict\";\n" +
        body + "\n})");
    }
    return true;
  } catch {
    return false;
  }
}

/* ---------------- specifiers ----------------
 * Classify one literal specifier from a unit whose
 * site-relative directory is importerDir ("" for site
 * root). siteFiles is the set of site-relative paths.
 * Returns { cls, rel } where cls is "local" (resolved
 * to rel, a shipped .js/.mjs or assertion-carrying
 * target) or a RULES name. The specifier value itself
 * is never returned. */
function classifySpecifier(spec, importerDir, siteFiles,
    assertion) {
  const normalized = spec.replace(/\\/g, "/");
  if (normalized === "") return { cls: "empty-specifier" };
  if (normalized.startsWith("//"))
    return { cls: "external-specifier" };
  const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):/
    .exec(normalized);
  if (scheme) {
    const name = scheme[1].toLowerCase();
    return { cls: name === "http" || name === "https"
      ? "external-specifier" : "non-file-specifier" };
  }
  const pathPart = normalized.split("#")[0].split("?")[0];
  let rel = null;
  if (pathPart.startsWith("/")) {
    if (pathPart === BASE_PATH ||
        pathPart.startsWith(BASE_PATH + "/"))
      rel = pathPart.slice(BASE_PATH.length + 1);
    else return { cls: "root-absolute-specifier" };
  } else if (pathPart === "." || pathPart === ".." ||
      pathPart.startsWith("./") || pathPart.startsWith("../")) {
    let decoded = pathPart;
    try { decoded = decodeURIComponent(pathPart); }
    catch { /* keep raw; lookup will miss */ }
    rel = path.posix.normalize(
      path.posix.join(importerDir, decoded));
    if (rel === ".." || rel.startsWith("../"))
      return { cls: "specifier-escapes-site" };
  } else {
    return { cls: "bare-specifier" };
  }
  if (rel === "" || rel === ".")
    return { cls: "missing-import-target" };
  if (!siteFiles.has(rel))
    return { cls: "missing-import-target" };
  const ext = path.posix.extname(rel).toLowerCase();
  if (!MODULE_TARGET_EXTS.has(ext) && !assertion)
    return { cls: "non-js-import-target", rel };
  return { cls: "local", rel };
}

function applyKnownLegacy(sitePath, violations) {
  const pins = KNOWN_LEGACY[sitePath] || {};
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
  return "js-syntax/" + finding.rule + ": " + finding.count +
    " occurrence(s)" +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, " +
        "never re-pin to pass)"
      : "");
}

function walkFiles(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) =>
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}

/* Audit one source unit (a JS file or one inline script
 * body). expected is a Set drawn from {"classic",
 * "module"}; empty means unknown-kind. Returns
 * { violations: Map rule->count, classicOk, moduleOk,
 *   info, specifierResults } — specifierResults carries
 * classifications only, for graph propagation. */
function auditUnit(src, expected, importerDir, siteFiles,
    precomputedInfo) {
  const info = precomputedInfo ||
    extractModuleInfo(lexJs(src));
  const classicOk = parseClassic(src);
  const moduleOk = parseModule(src, info);
  const violations = new Map();
  const hit = (rule, n = 1) =>
    violations.set(rule, (violations.get(rule) || 0) + n);

  if (expected.size === 0) {
    if (!classicOk && !moduleOk) hit("syntax-error");
  } else {
    let failedGoals = 0;
    if (expected.has("classic") && !classicOk) {
      if (moduleOk) hit("module-syntax-in-classic");
      else failedGoals += 1;
    }
    if (expected.has("module") && !moduleOk)
      failedGoals += 1;
    if (failedGoals > 0) hit("syntax-error", failedGoals);
  }

  const specifierResults = [];
  const checkSpecifier = (spec, assertion) => {
    const result = classifySpecifier(
      spec, importerDir, siteFiles, assertion);
    specifierResults.push(result);
    if (result.cls !== "local") hit(result.cls);
    return result;
  };
  for (const imp of info.staticImports)
    checkSpecifier(imp.spec, imp.assertion);
  for (const imp of info.reexports)
    checkSpecifier(imp.spec, imp.assertion);
  for (const dyn of info.dynamic) {
    if (dyn.spec === null) hit("dynamic-import-unknown");
    else checkSpecifier(dyn.spec, false);
  }

  const seen = new Set();
  let duplicates = 0;
  for (const name of info.exportedNames) {
    if (seen.has(name)) duplicates += 1;
    else seen.add(name);
  }
  if (duplicates > 0) hit("duplicate-export", duplicates);

  return { violations, classicOk, moduleOk, info,
    specifierResults };
}

function auditTree(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    jsFiles: 0, jsBytes: 0,
    jsClassicExpected: 0, jsModuleExpected: 0,
    jsBothExpected: 0, jsUnknownKind: 0,
    jsModuleOnlySyntax: 0, jsClassicOnlySyntax: 0,
    jsBothParseable: 0,
    jsStaticImports: 0, jsReexports: 0,
    jsDynamicImports: 0, jsDynamicLiteral: 0,
    jsDynamicUnknown: 0,
    jsLocalSpecifiers: 0, jsResolvedSpecifiers: 0,
    jsImportMeta: 0, jsExportedNames: 0,
    jsRequireCalls: 0,
    jsInlineScripts: 0, jsInlineClassic: 0,
    jsInlineModule: 0, jsInlineData: 0,
    jsKnownLegacy: 0,
  };

  const allFiles = walkFiles(siteDir);
  const relOf = (file) => path.relative(siteDir, file)
    .split(path.sep).join("/");
  const siteFiles = new Set(allFiles.map(relOf));
  const jsRels = [...siteFiles]
    .filter((rel) =>
      JS_EXTS.has(path.posix.extname(rel).toLowerCase()))
    .sort();
  const htmlRels = [...siteFiles]
    .filter((rel) => rel.toLowerCase().endsWith(".html"))
    .sort();

  const readText = (rel) => {
    try {
      return fs.readFileSync(path.join(siteDir, rel), "utf8");
    } catch {
      findings.push({ check: "js-syntax",
        path: "site/" + rel,
        detail: "js-syntax/inventory: 1 occurrence(s)" });
      return null;
    }
  };

  /* Expected goals from markup + extension + basename. */
  const expected = new Map(); /* rel -> Set */
  const expect = (rel, kind) => {
    if (!siteFiles.has(rel)) return;
    if (!expected.has(rel)) expected.set(rel, new Set());
    expected.get(rel).add(kind);
  };
  for (const rel of jsRels) {
    const ext = path.posix.extname(rel).toLowerCase();
    if (ext === ".mjs") expect(rel, "module");
    else if (ext === ".cjs") expect(rel, "classic");
    if (SW_BASENAMES.has(path.posix.basename(rel)))
      expect(rel, "classic");
  }

  const inlineUnits = []; /* {pageRel, kind, body} */
  for (const pageRel of htmlRels) {
    const html = readText(pageRel);
    if (html === null) continue;
    const pageDir = path.posix.dirname(pageRel) === "."
      ? "" : path.posix.dirname(pageRel);
    const { scripts, links } = scriptLoading.scanPage(html);
    for (const script of scripts) {
      const kind = scriptLoading.classifyScriptType(
        script.attrs);
      const src = script.attrs.get("src");
      if (src !== undefined && src.trim() !== "") {
        if (kind === "classic" || kind === "module") {
          const ref = scriptLoading.classifyRef(src, pageDir);
          if (ref.kind === "local" && ref.rel)
            expect(ref.rel, kind);
        }
        continue;
      }
      if (kind === "classic" || kind === "module")
        inlineUnits.push({ pageRel, kind, body: script.body });
      else summary.jsInlineData += 1;
    }
    for (const link of links) {
      const relAttr = (link.attrs.get("rel") || "")
        .toLowerCase().split(/\s+/);
      if (!relAttr.includes("modulepreload")) continue;
      const href = link.attrs.get("href");
      if (!href) continue;
      const ref = scriptLoading.classifyRef(href, pageDir);
      if (ref.kind === "local" && ref.rel)
        expect(ref.rel, "module");
    }
  }

  /* Read + lex every JS file once; graph propagation
   * then derives module expectation for import targets
   * before any parse verdict is issued. */
  const units = new Map(); /* rel -> {src, info, results} */
  for (const rel of jsRels) {
    const src = readText(rel);
    if (src === null) continue;
    const dir = path.posix.dirname(rel) === "."
      ? "" : path.posix.dirname(rel);
    const info = extractModuleInfo(lexJs(src));
    const results = [];
    const classify = (spec, assertion) =>
      results.push(classifySpecifier(
        spec, dir, siteFiles, assertion));
    for (const imp of info.staticImports)
      classify(imp.spec, imp.assertion);
    for (const imp of info.reexports)
      classify(imp.spec, imp.assertion);
    for (const dyn of info.dynamic)
      if (dyn.spec !== null) classify(dyn.spec, false);
    units.set(rel, { src, dir, info, results });
  }
  /* Inline module/classic dynamic+static targets are
   * modules too; classify inline specifiers for the
   * graph before verdicts. */
  for (const unit of inlineUnits) {
    const dir = path.posix.dirname(unit.pageRel) === "."
      ? "" : path.posix.dirname(unit.pageRel);
    unit.dir = dir;
    unit.info = extractModuleInfo(lexJs(unit.body));
    unit.results = [];
    const classify = (spec, assertion) =>
      unit.results.push(classifySpecifier(
        spec, dir, siteFiles, assertion));
    for (const imp of unit.info.staticImports)
      classify(imp.spec, imp.assertion);
    for (const imp of unit.info.reexports)
      classify(imp.spec, imp.assertion);
    for (const dyn of unit.info.dynamic)
      if (dyn.spec !== null) classify(dyn.spec, false);
  }
  let grew = true;
  while (grew) {
    grew = false;
    const propagate = (results) => {
      for (const result of results) {
        if (result.cls !== "local" || !result.rel) continue;
        const before = expected.has(result.rel) &&
          expected.get(result.rel).has("module");
        expect(result.rel, "module");
        if (!before && expected.has(result.rel)) grew = true;
      }
    };
    for (const unit of units.values()) propagate(unit.results);
    for (const unit of inlineUnits) propagate(unit.results);
  }

  const tallySpecifiers = (info, results) => {
    summary.jsStaticImports += info.staticImports.length;
    summary.jsReexports += info.reexports.length;
    summary.jsDynamicImports += info.dynamic.length;
    summary.jsDynamicLiteral +=
      info.dynamic.filter((d) => d.spec !== null).length;
    summary.jsDynamicUnknown +=
      info.dynamic.filter((d) => d.spec === null).length;
    for (const result of results) {
      if (result.cls === "local") {
        summary.jsLocalSpecifiers += 1;
        summary.jsResolvedSpecifiers += 1;
      } else if (result.cls === "missing-import-target" ||
          result.cls === "specifier-escapes-site" ||
          result.cls === "non-js-import-target") {
        summary.jsLocalSpecifiers += 1;
      }
    }
    summary.jsImportMeta += info.importMeta;
    summary.jsExportedNames += info.exportedNames.length;
    summary.jsRequireCalls += info.requireCalls;
  };

  for (const rel of jsRels) {
    const unit = units.get(rel);
    if (!unit) continue;
    summary.jsFiles += 1;
    summary.jsBytes += Buffer.byteLength(unit.src, "utf8");
    const kinds = expected.get(rel) || new Set();
    if (kinds.has("classic") && kinds.has("module"))
      summary.jsBothExpected += 1;
    else if (kinds.has("classic"))
      summary.jsClassicExpected += 1;
    else if (kinds.has("module"))
      summary.jsModuleExpected += 1;
    else summary.jsUnknownKind += 1;

    const audited = auditUnit(unit.src, kinds, unit.dir,
      siteFiles, unit.info);
    if (audited.classicOk && audited.moduleOk)
      summary.jsBothParseable += 1;
    else if (audited.moduleOk)
      summary.jsModuleOnlySyntax += 1;
    else if (audited.classicOk)
      summary.jsClassicOnlySyntax += 1;
    tallySpecifiers(unit.info, unit.results);

    const violations = [...audited.violations.entries()]
      .map(([rule, count]) => ({ rule, count }));
    const applied = applyKnownLegacy("site/" + rel,
      violations);
    summary.jsKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "js-syntax",
        path: "site/" + rel, detail: formatDetail(finding) });
  }

  /* Inline units aggregate per page. */
  const inlineByPage = new Map();
  for (const unit of inlineUnits) {
    summary.jsInlineScripts += 1;
    if (unit.kind === "classic") summary.jsInlineClassic += 1;
    else summary.jsInlineModule += 1;
    tallySpecifiers(unit.info, unit.results);
    const audited = auditUnit(unit.body,
      new Set([unit.kind]), unit.dir, siteFiles, unit.info);
    if (!inlineByPage.has(unit.pageRel))
      inlineByPage.set(unit.pageRel, new Map());
    const pageViolations = inlineByPage.get(unit.pageRel);
    for (const [rule, count] of audited.violations)
      pageViolations.set(rule,
        (pageViolations.get(rule) || 0) + count);
  }
  for (const [pageRel, pageViolations] of inlineByPage) {
    const violations = [...pageViolations.entries()]
      .map(([rule, count]) => ({ rule, count }));
    const applied = applyKnownLegacy("site/" + pageRel,
      violations);
    summary.jsKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "js-syntax",
        path: "site/" + pageRel,
        detail: formatDetail(finding) });
  }

  if (jsRels.length === 0)
    findings.push({ check: "js-syntax", path: "site",
      detail: "js-syntax/inventory: no JS files found " +
        "under site/" });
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
        "Usage: node tools/js-syntax-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error(
        "js-syntax-audit: unknown argument: " + argv[i]);
      console.error(
        "Usage: node tools/js-syntax-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("js-syntax-audit: " +
      (result.ok ? "PASS" : "FAIL") +
      " (" + result.findings.length + " finding(s))");
    console.log("  js files: " + s.jsFiles + ", " +
      s.jsBytes + " bytes; expected classic " +
      s.jsClassicExpected + ", module " +
      s.jsModuleExpected + ", both " + s.jsBothExpected +
      ", unknown-kind " + s.jsUnknownKind +
      "; parseable both goals " + s.jsBothParseable +
      ", module-only " + s.jsModuleOnlySyntax +
      ", classic-only " + s.jsClassicOnlySyntax);
    console.log("  imports: static " + s.jsStaticImports +
      ", re-exports " + s.jsReexports + ", dynamic " +
      s.jsDynamicImports + " (literal " +
      s.jsDynamicLiteral + ", unknown " +
      s.jsDynamicUnknown + "); local specifiers " +
      s.jsLocalSpecifiers + ", resolved " +
      s.jsResolvedSpecifiers + "; import.meta " +
      s.jsImportMeta + "; exported names " +
      s.jsExportedNames + "; require() calls " +
      s.jsRequireCalls);
    console.log("  inline scripts: " + s.jsInlineScripts +
      " (classic " + s.jsInlineClassic + ", module " +
      s.jsInlineModule + "), data blocks " +
      s.jsInlineData + "; known-legacy pinned " +
      "occurrences: " + s.jsKnownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " +
        f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module)
  process.exit(main(process.argv.slice(2)));

module.exports = {
  auditTree, auditUnit, lexJs, extractModuleInfo,
  parseClassic, parseModule, classifySpecifier,
  applyKnownLegacy, formatDetail,
  RULES, KNOWN_LEGACY, JS_EXTS, BASE_PATH,
};
