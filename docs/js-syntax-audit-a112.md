# A112 — JavaScript syntax + module-graph audit in the release gate

Status: milestone branch only (`milestone/a112-js-syntax-audit`,
from `700d1ca`). Not merged, not deployed, not published.
Rating stays 3.8/5 (frozen); this is integration/mechanism
work, not intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.

## What was added

- `tools/js-syntax-audit.js` — deterministic, offline,
  pure-Node, read-only audit over every shipped JS file
  (`.js`/`.mjs`/`.cjs`) and inline executable script under
  `site/`. Runnable standalone
  (`node tools/js-syntax-audit.js [--root DIR] [--json]`,
  exit 0 clean / 1 findings / 2 usage error). Shipped code
  is compiled, never executed: no eval, no `import()` of
  site files, no child processes.
- `tools/release-audit.js` — wired in as the `js-syntax`
  check with a summary line, following the
  A100/A102/A104/A106/A108/A110 pattern. Findings carry
  path + rule + counts only; source text, specifier
  values, and parser error messages are never echoed (a
  shipped string literal could carry a secret).
- `tests/a112-js-syntax-audit.test.js` — real-tree pins
  plus seeded mutation tests (temp fixture trees and
  rule-level units); every rule is caught by name with
  exact counts. The real `site/` is never mutated by
  tests.
- Zero `site/` bytes changed, so no CACHE_VERSION bump
  (A90) and no hash-pin update was required. No compiled
  file was hand-edited; no Barrow reference added.

## Why

A110 owns how pages load scripts from markup (external
srcs, CSP hashes, duplicate loads, async/defer/module
coherence, resource hints), A41 owns JS-constructed URLs,
and A92's mark-only JS string references can mark a
target referenced but never fail on a dangling one. None
of them parse the shipped JavaScript itself. A syntax
error in a hand-written asset, module-only syntax
(import/export declarations, `import.meta`, top-level
await) in a file a page loads as a classic script, a
static import whose target was renamed away, a bare
specifier no importmap can resolve, or a duplicated
export name would ship green and throw in the browser.
A112 owns exactly that defect class and reuses A110's
page scanner and reference classifier for load-kind
derivation instead of re-deriving markup rules.

## How the expected goal is derived

Each file's expected goal (classic script vs module)
comes from: `<script src>` types on any page,
`<link rel="modulepreload">` targets (module), extension
(`.mjs` module, `.cjs` classic), service-worker basename
(`sw.js`/`service-worker.js` classic — module workers
need an explicit registration type this tree does not
use), and the import graph — a literal local static,
re-export, or dynamic-import target of any shipped file
or inline script is a module (dynamic `import()` loads a
module even from a classic script), propagated to a
fixpoint. A file expected as both goals must parse as
both. A file with no derived expectation (unreferenced)
must parse as at least one goal and is tallied by which
goals it satisfies; orphan/reachability findings stay
A92/A110's and are not duplicated. Inline executable
scripts (no `src`) are parsed under their declared type;
data blocks (JSON-LD, importmap, speculation rules) are
tallied, not parsed as JS. A script element with both
`src` and a body executes only the `src` in browsers, so
the body is not a unit here.

## Parsing

The classic goal is exact: `vm.Script` compiles without
executing. The module goal is exact when
`vm.SourceTextModule` is available (Node flag
`--experimental-vm-modules`) and otherwise a documented
transform approximation: import declarations and export
lists/star re-exports are removed by token span, `export`
keywords on declarations are stripped, `export default
<expr>` is wrapped as an expression statement, and
`import.meta` is replaced by an object literal. The
remainder is compiled as a strict-mode classic script,
which judges module strictness (octal literals, `with`,
duplicate parameters, reserved-word bindings, illegal
top-level `return`/`yield`) exactly as a module does;
only a file with a top-level-await candidate is compiled
inside an async strict wrapper instead, where top-level
`return` is checked lexically (return outside any
function body). Reserved words used as method names —
`return(e){}`, `with(...e){}`, `catch(e){}` in the
compiled bundle — are definitions, not statements, and
the lexer/extractor treats them as such. The transform
only ever rewrites the in-memory copy handed to the
compiler, never files.

Specifier policy follows the shipped CSP (`script-src
'self'` + inline hashes) and the absence of any
importmap: a local relative specifier must resolve to an
existing shipped `.js`/`.mjs` file exactly as written
(browsers do not guess extensions or directory indexes);
a root-absolute specifier is accepted only under the
deployed base path (`/oddity-console/...`); bare
specifiers cannot resolve without an importmap;
http(s)/protocol-relative specifiers are external and
CSP-blocked (never fetched); `data:`/`blob:`/`node:` and
other schemes are non-file. A resolved non-JS target
(JSON/CSS/wasm module) is a finding unless the
declaration carries an import assertion/attribute
(`with { type: ... }`), in which case it is tallied
only. Dynamic `import()` with a literal string or
substitution-free template specifier resolves the same
way; a non-literal specifier is counted unknown and is a
finding, never assumed safe — shipping a
runtime-assembled specifier stays a deliberate, pinnable
decision.

## Rules

`inventory` (no JS files / unreadable file),
`syntax-error` (does not parse under an expected goal;
count = failed expected goals), `module-syntax-in-classic`
(classic-expected source parses only as a module),
`missing-import-target`, `specifier-escapes-site`,
`root-absolute-specifier` (outside the deployed base),
`bare-specifier`, `external-specifier`,
`non-file-specifier`, `empty-specifier`,
`non-js-import-target` (resolved target not `.js`/`.mjs`
with no import assertion), `duplicate-export` (exported
name declared more than once, `export default` counting
as the name `default`; count = occurrences beyond the
first), and `dynamic-import-unknown` (non-literal dynamic
import specifier).

## Measured real tree (700d1ca)

63 shipped JS files, 2,347,843 bytes: 53
classic-expected, 10 module-expected, 0 both, 0
unknown-kind. Every file parses under its expected goal
— 53 parse under both goals, 10 are module-only, 0
classic-only. The 10 module files are the compiled
hashed bundles (the index entry loaded `type=module` by
the seven compiled legacy pages, nine chunks reached
through the graph); they are parse-only here and were
not hand-edited. 12 static imports, 0 re-exports, 8
dynamic imports (all literal template specifiers in the
compiled index bundle); all 20 specifiers are local and
resolved. 3 `import.meta` uses (compiled index bundle),
14 exported names, 20 `require()` calls tallied in
dual-load classic files (resolved under Node tests,
never provided by browsers — tallied, not resolved).
14 inline executable scripts, all classic, all
parseable, plus 1 inline data block — the same split
A110 derives from markup, cross-checked in the tests.

Extraction was cross-checked against the exact parser:
under `--experimental-vm-modules`,
`vm.SourceTextModule` dependency specifiers are identical
to this tool's extracted static/re-export specifier sets
for all 63 files, and the exact-module run of the audit
also passes. No defect was found, so there are no
known-legacy pins (`KNOWN_LEGACY` is empty; the pin
mechanism is present and unit-tested so a future
compiled-bundle defect can be pinned exactly, path +
rule + count, rather than hand-edited or silently
passed). No hand-written source defect was found, so no
source fix was made.

## Limits

Static parse/graph only: shipped code is never executed,
so runtime behaviour, execution order, and whether code
paths ever run are unproven; physical-device behaviour
is owner item A8. Without `--experimental-vm-modules`
the module goal is the transform approximation above: it
can in principle misjudge exotic forms (an `export
default` expression relying on ASI with no semicolon
before a following statement, `new.target` at module top
level, export of an undeclared name — a link-time error
the transform cannot see, duplicate exports arriving
only through star re-exports, and binding names inside
destructuring export patterns are collected
heuristically). The lexer is hand-rolled: regex-vs-
division uses the standard previous-token heuristic (a
regex immediately after a block-closing `}` is read as
division), identifiers with non-ASCII characters are
approximated, and a specifier hidden in a mis-lexed
region could be missed — the compiler remains the
authority on syntax, the lexer only extracts
declarations and specifiers. Dynamic-import specifiers
in classic scripts resolve against the document base in
browsers; here they resolve against the importing file.
Worker construction and service-worker registration
string paths are not followed (A92/A110 reference rules
cover shipped-file reachability); only the
`sw.js`/`service-worker.js` basename implies classic.
Integration is not intelligence; no rating claim follows.

## Undo

Revert the milestone commit (or drop the branch). The
change is additive tooling plus release-gate wiring; no
`site/` file, frozen grader, or production state is
touched, so undo has no shipped-byte consequences.

## Re-measure 2026-12-29 (F1 resilience hardening)

The F1 historical-lesson collision repair adds 3,437 bytes to `site/assets/resilience.js`. The exact JavaScript inventory is now 2,573,794 bytes (previous pin 2,570,357); file counts and syntax classifications are unchanged. The updated byte pin records measured source growth only; it is not evidence of capability improvement.

## Re-measure 2026-12-29 (scanner-history integrity)

The scanner history quarantine and CAS safeguards change the JavaScript inventory by a net +7,312 bytes from the F1 pin. Exact JavaScript bytes are 2,581,106; file counts and syntax classifications remain unchanged. The byte pin is a measured inventory, not evidence of improved intelligence.

## Final CAS-only scanner-history inventory 2026-12-29

Exact JavaScript inventory is **2,580,739 bytes** after the CAS-only scanner-history allocator removed the previous enumeration loop. File counts and syntax classifications remain unchanged. This is a measured inventory adjustment, not an intelligence claim.
