"use strict";
/* A112 JavaScript syntax + module-graph audit — pins +
 * mutation tests for the release-gate check in
 * tools/release-audit.js (js-syntax, rules in
 * tools/js-syntax-audit.js).
 *
 * Coverage checked first, not duplicated blindly: A110
 * owns how pages load scripts from markup (external
 * srcs, CSP hashes, duplicate loads, async/defer/module
 * coherence, hints), A41 owns JS-constructed URLs, and
 * A92's mark-only JS string references never fail on a
 * dangling target. None parse the shipped JavaScript
 * itself, so a syntax error, module-only syntax in a
 * classic load, a renamed-away import target, a bare
 * specifier no importmap can resolve, or a duplicated
 * export would ship green and throw in the browser.
 * A112 derives each file's expected goal (classic vs
 * module) from page script types, modulepreload hints,
 * extension, SW basename and the import graph, compiles
 * (never executes) every shipped JS file and inline
 * executable script, and resolves every literal
 * specifier against the CSP 'self' + no-importmap
 * policy. Non-literal dynamic import() is counted
 * unknown and fails, never assumed safe.
 *
 * Real tree: exact measured state pinned below (63 JS
 * files, 53 classic-expected, 10 module-expected
 * compiled hashed bundles, 12 static + 8 literal
 * dynamic imports all resolved, 14 inline classic
 * scripts parseable, zero pins). No site/ bytes
 * changed, no CACHE_VERSION bump required.
 *
 * Mutations run on temp fixture trees only; the real
 * site/ is never mutated. Findings must carry path +
 * rule + counts only — source, specifier values and
 * parser messages never echoed.
 *
 * Limits: static parse/graph only; shipped code is
 * never executed, runtime behaviour is unproven, and
 * without --experimental-vm-modules the module goal is
 * a documented transform approximation. Same-model
 * tests are not independent verification. Rating stays
 * 3.8/5. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const { audit } = require(path.join(ROOT, "tools/release-audit.js"));
const js = require(path.join(ROOT, "tools/js-syntax-audit.js"));

const PAGE = (extra = "") =>
  "<!DOCTYPE html>\n<html><head></head><body>" +
  '<script src="app.js"></script>' +
  '<script type="module" src="mod.js"></script>' +
  extra + "</body></html>\n";
function fixtureTree(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avx-a112-"));
  const all = {
    "site/index.html": PAGE(),
    "site/app.js": "\"use strict\";\nvar x = 1;\n",
    "site/mod.js": "import \"./chunk.js\";\nexport const y = 2;\n",
    "site/chunk.js": "export const z = 3;\n",
    ...files,
  };
  for (const [rel, content] of Object.entries(all)) {
    if (content === null) continue;
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}
function auditFixture(files) {
  const dir = fixtureTree(files);
  try { return js.auditTree(dir); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const details = (result) =>
  result.findings.map((f) => f.path + " " + f.detail);
function expectRule(result, rule, count = 1, atPath) {
  assert.equal(result.ok, false,
    "expected failure for " + rule);
  assert.ok(details(result).some((d) =>
    d.includes("js-syntax/" + rule + ": " + count +
      " occurrence(s)") &&
    (atPath === undefined || d.startsWith(atPath + " "))),
    rule + ":" + count + " in " + JSON.stringify(details(result)));
}
function expectClean(result) {
  assert.deepEqual(result.findings, [],
    "expected clean: " + JSON.stringify(details(result)));
  assert.equal(result.ok, true);
}

test("A112 real tree: exact JS inventory pinned", () => {
  const result = audit(ROOT);
  assert.equal(result.ok, true,
    "release gate must pass; findings: " +
    JSON.stringify(result.findings));
  const s = result.summary;
  assert.equal(s.jsFiles, 63);
  assert.equal(s.jsBytes, 2518936); // Step 2 Lesson Loop v1 CLR loop + hardened writer (2457616 after RSI Step 1)
  assert.equal(s.jsClassicExpected, 53);
  assert.equal(s.jsModuleExpected, 10);
  assert.equal(s.jsBothExpected, 0);
  assert.equal(s.jsUnknownKind, 0);
  assert.equal(s.jsClassicExpected + s.jsModuleExpected +
    s.jsBothExpected + s.jsUnknownKind, s.jsFiles);
  assert.equal(s.jsBothParseable, 53);
  assert.equal(s.jsModuleOnlySyntax, 10);
  assert.equal(s.jsClassicOnlySyntax, 0);
  assert.equal(s.jsStaticImports, 12);
  assert.equal(s.jsReexports, 0);
  assert.equal(s.jsDynamicImports, 8);
  assert.equal(s.jsDynamicLiteral, 8);
  assert.equal(s.jsDynamicUnknown, 0);
  assert.equal(s.jsLocalSpecifiers, 20);
  assert.equal(s.jsResolvedSpecifiers, 20);
  assert.equal(s.jsStaticImports + s.jsReexports +
    s.jsDynamicLiteral, s.jsLocalSpecifiers);
  assert.equal(s.jsImportMeta, 3);
  assert.equal(s.jsExportedNames, 14);
  assert.equal(s.jsRequireCalls, 21); // Step 2: resilience.js requires atomic-store.js for CAS/lease
  assert.equal(s.jsInlineScripts, 14);
  assert.equal(s.jsInlineClassic, 14);
  assert.equal(s.jsInlineModule, 0);
  assert.equal(s.jsInlineData, 1);
  /* Cross-check against A110's markup inventory: the
   * same inline executable/data split, derived
   * independently there. */
  assert.equal(s.jsInlineScripts, s.slInlineExecutable);
  assert.equal(s.jsInlineData, s.slInlineData);
  assert.equal(s.jsKnownLegacy, 0);
  assert.deepEqual(js.KNOWN_LEGACY, {});
  const standalone = js.auditTree(ROOT);
  expectClean(standalone);
  assert.equal(standalone.summary.jsFiles, 63);
});

test("A112 fixture baseline is clean with exact counts", () => {
  const result = auditFixture({});
  expectClean(result);
  const s = result.summary;
  assert.equal(s.jsFiles, 3);
  assert.equal(s.jsClassicExpected, 1);
  /* mod.js via page type, chunk.js via the graph. */
  assert.equal(s.jsModuleExpected, 2);
  assert.equal(s.jsUnknownKind, 0);
  assert.equal(s.jsStaticImports, 1);
  assert.equal(s.jsResolvedSpecifiers, 1);
  assert.equal(s.jsExportedNames, 2);
});

test("A112 mutation: syntax-error in classic, module, unknown", () => {
  expectRule(auditFixture({ "site/app.js": "var = ;\n" }),
    "syntax-error", 1, "site/app.js");
  expectRule(auditFixture({
    "site/mod.js": "export const = 1;\n",
  }), "syntax-error", 1, "site/mod.js");
  /* Classic-only syntax (with) in a module load. */
  expectRule(auditFixture({
    "site/mod.js": "with (obj) { x(); }\n",
  }), "syntax-error", 1, "site/mod.js");
  /* Unreferenced file parsing under neither goal. */
  const orphan = auditFixture({
    "site/orphan.js": "function ( {\n",
  });
  expectRule(orphan, "syntax-error", 1, "site/orphan.js");
  assert.equal(orphan.summary.jsUnknownKind, 1);
  /* Top-level return is illegal in a module, with and
   * without top-level await beside it. */
  expectRule(auditFixture({ "site/mod.js": "return 1;\n" }),
    "syntax-error", 1, "site/mod.js");
  expectRule(auditFixture({
    "site/mod.js": "await Promise.resolve();\nreturn 1;\n",
  }), "syntax-error", 1, "site/mod.js");
});

test("A112 mutation: module-syntax-in-classic", () => {
  expectRule(auditFixture({
    "site/app.js": "import \"./chunk.js\";\n",
  }), "module-syntax-in-classic", 1, "site/app.js");
  expectRule(auditFixture({
    "site/app.js": "await Promise.resolve();\n",
  }), "module-syntax-in-classic", 1, "site/app.js");
  expectRule(auditFixture({
    "site/app.js": "var u = import.meta.url;\n",
  }), "module-syntax-in-classic", 1, "site/app.js");
  expectRule(auditFixture({
    "site/app.js": "export const q = 1;\n",
  }), "module-syntax-in-classic", 1, "site/app.js");
  /* Top-level await is legal in the module load. */
  expectClean(auditFixture({
    "site/mod.js": "await Promise.resolve();\n" +
      "export const y = 2;\n",
  }));
});

test("A112 mutation: specifier resolution classes", () => {
  const mod = (spec) => auditFixture({
    "site/mod.js": "import " + JSON.stringify(spec) + ";\n",
  });
  expectRule(mod("./nope.js"), "missing-import-target", 1,
    "site/mod.js");
  expectRule(mod("../outside.js"), "specifier-escapes-site");
  expectRule(mod("/assets/chunk.js"),
    "root-absolute-specifier");
  expectRule(mod("react"), "bare-specifier");
  expectRule(mod("@scope/pkg"), "bare-specifier");
  expectRule(mod("#imports"), "bare-specifier");
  expectRule(mod("https://example.com/x.js"),
    "external-specifier");
  expectRule(mod("//example.com/x.js"), "external-specifier");
  expectRule(mod("data:text/javascript,export default 1"),
    "non-file-specifier");
  expectRule(mod("node:fs"), "non-file-specifier");
  expectRule(mod(""), "empty-specifier");
  /* Root-absolute under the deployed base resolves. */
  expectClean(mod("/oddity-console/chunk.js"));
  /* Query/hash suffixes resolve to the same file. */
  expectClean(mod("./chunk.js?v=1#frag"));
  /* No extension guessing, no directory index. */
  expectRule(mod("./chunk"), "missing-import-target");
  expectRule(mod("./"), "missing-import-target");
});

test("A112 mutation: non-js-import-target and assertion", () => {
  expectRule(auditFixture({
    "site/mod.js": "import data from \"./data.json\";\n",
    "site/data.json": "{}\n",
  }), "non-js-import-target", 1, "site/mod.js");
  expectClean(auditFixture({
    "site/mod.js": "import data from \"./data.json\" " +
      "with { type: \"json\" };\n",
    "site/data.json": "{}\n",
  }));
});

test("A112 mutation: duplicate-export", () => {
  expectRule(auditFixture({
    "site/chunk.js": "export const a = 1;\nexport { a };\n",
  }), "duplicate-export", 1, "site/chunk.js");
  expectRule(auditFixture({
    "site/chunk.js": "export default 1;\nexport default 2;\n",
  }), "duplicate-export", 1, "site/chunk.js");
  expectRule(auditFixture({
    "site/chunk.js":
      "const a = 1, b = 2;\nexport { a as c, b as c };\n",
  }), "duplicate-export", 1, "site/chunk.js");
  /* Three occurrences of one name count two duplicates. */
  expectRule(auditFixture({
    "site/chunk.js": "export const a = 1;\n" +
      "export { a };\nexport { a as a };\n",
  }), "duplicate-export", 2, "site/chunk.js");
});

test("A112 mutation: dynamic import literal vs unknown", () => {
  expectRule(auditFixture({
    "site/app.js": "import(name);\n",
  }), "dynamic-import-unknown", 1, "site/app.js");
  expectRule(auditFixture({
    "site/app.js": "import(`./${name}.js`);\n",
  }), "dynamic-import-unknown", 1, "site/app.js");
  expectRule(auditFixture({
    "site/app.js": "import(\"./nope.js\");\n",
  }), "missing-import-target", 1, "site/app.js");
  expectRule(auditFixture({
    "site/app.js": "import(\"https://example.com/x.js\");\n",
  }), "external-specifier", 1, "site/app.js");
  /* A literal dynamic target is a module even from a
   * classic script: export syntax there is expected,
   * classic-only syntax there is a syntax error. */
  const dyn = auditFixture({
    "site/app.js": "import(\"./lazy.js\");\n",
    "site/lazy.js": "export const l = 1;\n",
  });
  expectClean(dyn);
  assert.equal(dyn.summary.jsModuleExpected, 3);
  assert.equal(dyn.summary.jsDynamicLiteral, 1);
  expectRule(auditFixture({
    "site/app.js": "import(\"./lazy.js\");\n",
    "site/lazy.js": "with (obj) { x(); }\n",
  }), "syntax-error", 1, "site/lazy.js");
  /* Substitution-free template literal resolves. */
  expectClean(auditFixture({
    "site/app.js": "import(`./chunk.js`);\n",
  }));
});

test("A112 mutation: re-exports resolve and count", () => {
  const ok = auditFixture({
    "site/mod.js": "export { z } from \"./chunk.js\";\n" +
      "export * from \"./chunk.js\";\n",
  });
  expectClean(ok);
  assert.equal(ok.summary.jsReexports, 2);
  expectRule(auditFixture({
    "site/mod.js": "export { z } from \"./nope.js\";\n",
  }), "missing-import-target", 1, "site/mod.js");
});

test("A112 kind derivation: both, unknown, ext, SW, preload", () => {
  /* Loaded classic by the page and imported as a
   * module: must parse as both. */
  const both = {
    "site/index.html": PAGE(
      '<script src="shared.js"></script>'),
    "site/mod.js": "import \"./shared.js\";\n",
    "site/shared.js": "var shared = 1;\n",
  };
  const bothOk = auditFixture(both);
  expectClean(bothOk);
  assert.equal(bothOk.summary.jsBothExpected, 1);
  expectRule(auditFixture({
    ...both,
    "site/shared.js": "export const shared = 1;\n",
  }), "module-syntax-in-classic", 1, "site/shared.js");
  /* Unreferenced module-only file: tallied, not failed
   * (orphan findings are A92/A110's). */
  const orphan = auditFixture({
    "site/orphan.js": "export const q = 1;\n",
  });
  expectClean(orphan);
  assert.equal(orphan.summary.jsUnknownKind, 1);
  /* Extension and SW basename expectations. */
  expectClean(auditFixture({
    "site/lib.mjs": "export const m = 1;\n",
  }));
  expectRule(auditFixture({
    "site/sw.js": "export const s = 1;\n",
  }), "module-syntax-in-classic", 1, "site/sw.js");
  expectClean(auditFixture({
    "site/sw.js": "self.addEventListener(\"fetch\", () => {});\n",
  }));
  /* modulepreload target is module-expected. */
  const preload = auditFixture({
    "site/index.html": "<!DOCTYPE html>\n<html><head>" +
      '<link rel="modulepreload" href="pre.js"></head>' +
      "<body></body></html>\n",
    "site/app.js": null, "site/mod.js": null,
    "site/chunk.js": null,
    "site/pre.js": "export const p = 1;\n",
  });
  expectClean(preload);
  assert.equal(preload.summary.jsModuleExpected, 1);
});

test("A112 inline scripts parse under their declared type", () => {
  expectRule(auditFixture({
    "site/index.html": PAGE("<script>var = ;</script>"),
  }), "syntax-error", 1, "site/index.html");
  expectRule(auditFixture({
    "site/index.html": PAGE(
      '<script type="module">import "./nope.js";</script>'),
  }), "missing-import-target", 1, "site/index.html");
  expectRule(auditFixture({
    "site/index.html": PAGE(
      "<script>import \"./chunk.js\";</script>"),
  }), "module-syntax-in-classic", 1, "site/index.html");
  const ok = auditFixture({
    "site/index.html": PAGE(
      '<script type="module">import "./chunk.js";</script>' +
      '<script type="application/ld+json">' +
      '{"@type":"Thing"}</script>'),
  });
  expectClean(ok);
  assert.equal(ok.summary.jsInlineModule, 1);
  assert.equal(ok.summary.jsInlineData, 1);
});

test("A112 lexer: strings, comments, regex, templates, methods", () => {
  /* Import/export text inside strings, comments and a
   * regex literal is not a declaration. */
  expectClean(auditFixture({
    "site/app.js": "var s = \"import x from './nope.js'\";\n" +
      "/* export const a = 1; import('./nope.js') */\n" +
      "// import \"./nope.js\"\n" +
      "var r = /import\\(export/;\n" +
      "var t = `export {a} ${s}`;\n",
  }));
  /* Dynamic import inside a template substitution is
   * real code and resolves. */
  const tpl = auditFixture({
    "site/app.js": "var t = `${import(\"./chunk.js\")}`;\n",
  });
  expectClean(tpl);
  assert.equal(tpl.summary.jsDynamicLiteral, 1);
  /* Reserved words as method/property names (the
   * compiled-bundle shape) are definitions. */
  expectClean(auditFixture({
    "site/mod.js": "class C { return(e) { return e; } " +
      "with(...e) { return e; } catch(e) { return e; } }\n" +
      "var o = { import(x) { return x; }, export: 1, " +
      "return: 2, with(...e) { return e; }, " +
      "catch(e) { return e; } };\n" +
      "export const y = 2;\n",
  }));
  /* Division is not a regex; a regex after return is. */
  expectClean(auditFixture({
    "site/app.js": "var a = 10 / 2 / 5;\n" +
      "function f(s) { return /import/.test(s); }\n",
  }));
});

test("A112 export forms all parse as modules", () => {
  const unit = js.auditUnit(
    "export default function main() {}\n" +
    "export async function load() {}\n" +
    "export class Widget {}\n" +
    "export var a = 1, b = 2;\n" +
    "export const { c, d: e } = obj;\n" +
    "export let f;\n",
    new Set(["module"]), "", new Set());
  assert.deepEqual([...unit.violations.entries()], []);
  assert.deepEqual(unit.info.exportedNames.sort(),
    ["Widget", "a", "b", "c", "default", "e", "f", "load"]);
  const star = js.auditUnit(
    "export * as ns from \"./chunk.js\";\n" +
    "export { z as \"str-name\" } from \"./chunk.js\";\n",
    new Set(["module"]), "", new Set(["chunk.js"]));
  assert.deepEqual([...star.violations.entries()], []);
  assert.deepEqual(star.info.exportedNames,
    ["ns", "str-name"]);
  const defExpr = js.auditUnit(
    "export default { a: 1, b: 2 };\n",
    new Set(["module"]), "", new Set());
  assert.deepEqual([...defExpr.violations.entries()], []);
});

test("A112 findings never echo source or specifier values", () => {
  const marker = "SECRET-MARKER-VALUE";
  const result = auditFixture({
    "site/mod.js": "import \"./" + marker + ".js\";\n" +
      "var broken = \"" + marker + "\" + ;\n",
  });
  assert.equal(result.ok, false);
  assert.ok(!JSON.stringify(result.findings)
    .includes(marker),
    "findings must not echo values: " +
    JSON.stringify(result.findings));
});

test("A112 inventory: no JS files fails closed; CLI codes", () => {
  const empty = auditFixture({
    "site/index.html": "<!DOCTYPE html>\n<html></html>\n",
    "site/app.js": null, "site/mod.js": null,
    "site/chunk.js": null,
  });
  assert.equal(empty.ok, false);
  assert.ok(details(empty).some((d) =>
    d.includes("js-syntax/inventory")));
  const run = (args) => {
    try {
      const out = execFileSync(process.execPath,
        [path.join(ROOT, "tools/js-syntax-audit.js"), ...args],
        { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      return { code: 0, out };
    } catch (err) {
      return { code: err.status, out: String(err.stdout || "") };
    }
  };
  assert.equal(run(["--root", ROOT]).code, 0);
  assert.equal(run(["--bogus"]).code, 2);
  const json = run(["--root", ROOT, "--json"]);
  assert.equal(json.code, 0);
  assert.equal(JSON.parse(json.out).summary.jsFiles, 63);
});

test("A112 known-legacy pin mechanism is exact both ways", () => {
  js.KNOWN_LEGACY["site/pinned.js"] =
    { "dynamic-import-unknown": 2 };
  try {
    const exact = js.applyKnownLegacy("site/pinned.js",
      [{ rule: "dynamic-import-unknown", count: 2 }]);
    assert.deepEqual(exact.findings, []);
    assert.equal(exact.knownLegacy, 2);
    const shrunk = js.applyKnownLegacy("site/pinned.js",
      [{ rule: "dynamic-import-unknown", count: 1 }]);
    assert.equal(shrunk.findings.length, 1);
    assert.equal(shrunk.findings[0].pinned, 2);
    const grown = js.applyKnownLegacy("site/pinned.js",
      [{ rule: "dynamic-import-unknown", count: 3 }]);
    assert.equal(grown.findings.length, 1);
    const fixed = js.applyKnownLegacy("site/pinned.js", []);
    assert.equal(fixed.findings.length, 1);
  } finally {
    delete js.KNOWN_LEGACY["site/pinned.js"];
  }
  assert.deepEqual(js.KNOWN_LEGACY, {});
});
