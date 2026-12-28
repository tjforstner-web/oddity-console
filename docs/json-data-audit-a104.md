# A104 — Public JSON/data audit in the release gate

Status: milestone branch only (`milestone/a104-json-data-audit`,
from `9780eac`). Not merged, not deployed, not published.
Rating stays 3.8/5 (frozen); this is integration/mechanism
work, not intelligence evidence. Same-model tooling is
IMPLEMENTED-UNVERIFIED as independent verification.

## What was added

- `tools/json-data-audit.js` — deterministic, offline,
  pure-Node, read-only audit over every `.json` file under
  `site/`. Runnable standalone
  (`node tools/json-data-audit.js [--root DIR] [--json]`,
  exit 0 clean / 1 findings / 2 usage error).
- `tools/release-audit.js` — wired in as the `json-data`
  check with a summary line, following the A87/A100/A102
  pattern. Findings carry path + rule + counts only; keys'
  values, URLs, and text are never echoed (a URL query or a
  text field could carry a secret). The pre-existing
  `signals` check (exactly sig-001..sig-003, each
  `published:true`) is preserved unweakened and overlaps on
  published shape deliberately.
- `tests/a104-json-data-audit.test.js` — real-tree pins plus
  seeded mutation tests (gate-level on temp fixture trees,
  rule-level in memory); every rule is caught by name. The
  real `site/` is never mutated by tests.
- Eight existing fixture trees (a62, a87, a92, a94, a96,
  a98, a100, a102) had stub JSON (`{"entries": []}`, signals
  with only `id`/`published`); they now carry schema-valid
  fixture records, because the gate legitimately enforces
  the known-file schema when a known file is present. No
  assertion was weakened. (The a87 fixture also lacked
  `schemaVersion` entirely.)
- Zero `site/` bytes changed: no defect was found, so no
  CACHE_VERSION bump / A90 hash-pin update was required.

## Measured real tree (9780eac)

3 JSON files, all known, 315,778 bytes total, 0 violations,
empty known-legacy pin set, generated `seed.js` twin exact.

| file | bytes | records |
| --- | ---: | --- |
| `site/data/intelligence-signals.json` | 1,501 | schemaVersion 2, 3 signals (sig-001..003, all published) |
| `site/data/status-log.json` | 5,452 | schemaVersion 1, 14 entries |
| `site/research/data/seed.json` | 308,825 | seed_version 1, 13 milestones, 5 checklists (45 items), 52 list items (22 mismatches / 16 blocked / 14 actions), 8 conflicts, 5 differences, compare 15 metrics / 4 windows / 4 horizons / 6 coverage rows |

Exact inventory, per-file bytes, and record counts are
pinned in the A104 tests, not as gate constants: appending
a legitimate status entry is a deliberate test-pin update,
while the gate enforces schema/shape on whatever is present.
A known file absent from a tree is not a `json-data` finding
(synthetic fixtures; absence of the two fetched files is
already named by `signals`/`sw-precache`, and the test pins
make silent deletion fail the suite).

## Rules

Inventory/parse: `inventory` (no JSON under `site/`, or an
unreadable / non-UTF-8 file), `unknown-file` (a `.json` not
in the known set — unclassified shipped data fails closed
until pinned in the tool with its schema; unknown files are
still strict-parsed), `parse-error` (strict RFC 8259
grammar: trailing content/comma, bad escape, unescaped
control character, malformed number, nesting past depth
512), `duplicate-key` (extra occurrences of a repeated
object key — `JSON.parse` silently collapses these, so a
duplicated `"published"` could hide a draft marker from
every `JSON.parse`-based check), `non-finite-number`
(`1e999` overflowing to Infinity), `lone-surrogate`
(unpaired `\u` escape).

Schema/shape: `top-level-shape` (exact top-level key sets
for all three known files, plus the seed's nested
`lists`/`compare`/`status_codes` objects),
`schema-version` (`schemaVersion` 2 / 1, `seed_version` 1,
seed `app` pin), `field-type` (required field/record wrong
type, empty string where non-empty is required, missing
required record key, unexpected record key in the two
hand-maintained files; seed sub-records are
required-subset because the generator emits optional keys),
`duplicate-id` (within each id-bearing array; checklist
item ids unique across all checklists; compare metric keys
unique), `id-shape` (`sig-NNN`, status digits, milestone
`Mnnn` matching `n`), `date-shape` (real calendar
`YYYY-MM-DD` for signals; ISO datetime with offset and real
calendar/clock components for status entries and seed
milestones), `url-shape` (status url exactly
`https://x.com/ApexVoidX/status/<digits>` with digits equal
to the record id — the consumer's shape plus the
correspondence), `category-shape` (signal category in the
consumer's `signals|narratives|watchlist`), `status-shape`
(signal status non-empty and not Draft; seed list-item
status in `open|resolved`), `published-shape` (signal
`published` exactly `true`), `score-shape`
(`signalStrength` integer 0–100 or null, `evidenceGrade`
integer 2–98 or null, at least one present — the
consumer's `isValidSignal` rule), `tag-shape` (status tags
an array of non-empty duplicate-free strings),
`seed-js-drift` (the generated `research/data/seed.js`
twin — what the research page actually loads — must carry
exactly the `seed.json` payload, compared canonically so
formatting/key order cannot false-positive).

## Overlap checked first

- Release-audit `signals` already pins the published set;
  kept, not replaced (a mutation test asserts both checks
  fire on an unpublished signal).
- `tests/public-json-drafts.test.js` bans draft markers in
  any public JSON and pins the status-log length; A104 is
  the gate-level schema/inventory layer under it.
- A92 inventories `seed.json` as a pinned unreferenced
  file; sw-precache owns the two fetched files' precache
  presence; A98 owns JSON-LD inside HTML. None of those
  parse the JSON payloads' schema, detect duplicate keys,
  or compare the `seed.js` twin.

## Known-legacy pins

Empty. All three shipped files are clean under these rules
at baseline, so any defect appearing later is a new-class
finding; pinning one would be an owner decision recorded in
`tools/json-data-audit.js` with its exact per-file count
(A87 shape). A stale pin (count changed or vanished) is
itself a finding.

## Limits

Shape, not truth: text content, link liveness (never
fetched), and claim accuracy are unverified. The seed's
deep nested payload (`fields`/`findings`/`evidence_files`
contents) is type-checked at the container level only.
JSON built or fetched at runtime from elsewhere is
invisible. Record counts are test pins, not gate constants
(see above), so the gate alone does not fail on a count
change — the suite does.

## Verify / undo

```sh
node tools/json-data-audit.js
node tools/release-audit.js
node --test tests/a104-json-data-audit.test.js
node --test tests/*.test.js
```

Undo: revert the milestone commit (or delete the branch).
Nothing under `site/` changed, so no precache,
CACHE_VERSION, or hash-pin rollback is needed.
