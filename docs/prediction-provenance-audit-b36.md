# B36 — Prediction provenance / comparator audit

Deterministic, read-only audit tool:
`tools/prediction-provenance-audit.js`
(`node tools/prediction-provenance-audit.js <ledger.json> [more...]`,
exit 0 only when `ok:true`). Nothing here scores, resolves,
publishes or deploys. Rating remains **3.8/5** frozen; the frozen
grader is untouched. Prediction ledgers stay workspace-only — this
doc and the tool contain no record content.

## What it reuses (no reimplementation)

Chain linkage, hash-chain verification and duplicate
id/hash/proposition detection come from `tools/ledger-inventory.js`,
which reuses `site/assets/prediction-ledger.js` `verifyLedger`.
Tie/void classification reuses that module's `ruleAuthorizes`;
passage hashing reuses `competitive-engine.js` `sha256Hex`.
Supply the full chain (any file order): a tranche whose predecessor
is not supplied fails chain linkage by design and is never counted
as a fresh chain. Unreadable/malformed/structurally invalid files
are refused outright (no partial report).

## What it adds, per record / evidence item

- **Provenance completeness** — evidence `source`, URL
  (`canonicalUrl` if present else `url`; must parse as http(s),
  no embedded credentials; fragment/tracking-param/non-lowercase
  host are named non-canonical warnings), `retrievedAt` (parseable,
  not after `lockedAt`), `locator`, and `passageSha256` (64-hex and
  equal to SHA-256 of the passage).
- **Counter-search / independence** — `counterSearch` substantive;
  `independenceRoots` non-empty, duplicates within a record warned;
  root reuse across records counted (distinct roots, shared roots,
  largest sharing set) without printing root strings.
- **Comparator presence/type** — explicit `comparatorType`/
  `comparatorKind` reported as-is; otherwise
  `documented-derivation` when a substantive `comparatorDerivation`
  exists, else `undocumented`. A market/base-rate type is never
  invented. A locked (scorable) record with comparator exactly
  0.50 and no documentation is the error
  `comparator-default-050-undocumented` — 0.50 is never silently
  accepted as a default; documented exact-0.50 stays a visible
  warning.
- **Probability band** — probability and comparator must lie in
  the open band (0.02, 0.98), or carry a documented
  `probabilityRange`/`comparatorRange`. (Stricter than the lock-time
  closed band [0.02, 0.98]: a record locked exactly at a bound is
  flagged here, not silently passed.)
- **Tie/void rules** — present and substantive (missing/thin is an
  error), classified `authorizes-unscored` vs
  `deterministic-or-silent`. A deterministic rule (e.g. tie=false)
  is legitimate and is reported, not penalised.
- **Duplicates** — id, proposition (normalized) and record-hash
  duplicate groups across all supplied files.
- **Cluster/domain counts** — subject-cluster histogram (distinct
  subjects, largest cluster, size histogram; subject strings never
  printed). Domain is counted only from an explicit `domain`
  field; absent means domain-unknown, never inferred.
- **Excerpt vs direct-fetch** — classified only from explicit
  `fetchMode`/`provenanceMode`/`retrievalMode`/`sourceAccess`
  fields; absent means `unknown`, counted and never invented.

## Output discipline and failure mode

Counts, finding codes, record ids and hash prefixes only — no
proposition, claim, passage, derivation, counter-search, root or
subject text is printed or returned. Error-severity findings make
`ok:false` and exit 1; warnings are named and counted but do not
flip `ok`. The tool only reads the supplied files; it writes
nothing and makes no network calls.

## Limits

- Presence/substance checks are structural, not semantic: a
  substantive-looking derivation can still be wrong, and
  `ruleAuthorizes` is a fail-closed text check, not proof the rule
  means what its author intended.
- URL canonicality is syntactic; link liveness and whether the
  passage actually appears at the URL are not fetched or verified.
- Comparator "type" without an explicit field is only
  documented-vs-undocumented; this audit cannot tell a market price
  from a base rate, and does not guess.
- Fetch provenance is unknown wherever records carry no explicit
  field; closing that gap requires a future lock-time field, not
  backfill by inference.
- Same-model tooling is not independent verification; a passing
  audit is provenance hygiene, not evidence of predictive skill,
  and awards no rating.

Tests: `tests/b36-provenance-audit.test.js` (synthetic ledgers and
mutations only, including tamper, duplicate, missing-predecessor
and malformed-input refusal).
