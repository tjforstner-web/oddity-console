# A86 — External-link safety in the release audit

`tools/release-audit.js` gains an `external-link` check so the release
gate itself (not only the A49 test pins) fails closed on unsafe
external-link markup in `site/` HTML. Read-only, deterministic,
offline; findings name the class only and never echo an href value
(a query string could carry a secret). Rating stays 3.8/5; nothing
here is deployment or publication.

## Rules

| Case | Verdict |
|---|---|
| `target=_blank` anchor whose `rel` lacks `noopener` and/or `noreferrer` | Finding, naming the missing token(s) |
| `href` with `javascript:`, `data:`, or `vbscript:` scheme | Finding, naming the scheme |
| `src` with `javascript:` or `vbscript:` scheme | Finding (coverage carried over from the old `inline-handler` label) |
| `src` with `data:` scheme | Out of scope here; A49 pins stricter |
| Protocol-relative `href`/`src` (`//host`, incl. `\\host`, `/\host`, `\/host`) | Classified external, counted as `protocolRelativeRefs`, never resolved against `site/`, never fetched — **not** a finding |
| `https:`/`http:` href/src outside the self origin | Classified external, counted as `externalRefs`, never fetched |

Protocol-relative refs are documented rather than failed: the
deployed page is https, so they inherit https and cannot downgrade.
Counting them keeps the class visible in every release record; if a
future policy wants explicit schemes only, promoting the counter to
a finding is a one-line change plus a test flip.

## Browser-accurate parsing (anti-evasion)

- Attribute values are character-reference decoded before
  interpretation (`&#95;blank`, `&#106;avascript:`, `javascript&#58;`
  are all caught), including numeric references without semicolons.
- Scheme detection strips leading C0 controls/space and removes
  tab/newline anywhere in the value, as URL parsers do
  (`java<TAB>script:` is caught).
- `rel` is token-exact (`noopenerx` does not satisfy `noopener`),
  case-insensitive, and the first `rel`/`target` attribute wins —
  browsers ignore later duplicates, so
  `rel="noopener" rel="noreferrer"` still misses `noreferrer`.
- Anchor tag matching tolerates quoted `>` in earlier attribute
  values so a `title=">"` cannot truncate the tag and hide `target`.
- Summary counters: `blankTargetAnchors`, `externalRefs`,
  `protocolRelativeRefs` (also printed by the CLI).

## Real tree at introduction

Verified on the branch base (`e3ec246`): 124 `target=_blank`
anchors, every one already carrying `rel="noopener noreferrer"`;
145 external refs; 0 protocol-relative refs; 0 dangerous-scheme
hrefs; no `window.open` in `site/assets`. No source fix was needed
and no compiled bundle was touched. Release audit: PASS, internal
refs unchanged at 446.

## Limits

Static/regex inventory: links assembled at runtime (JS-constructed
URLs, A41's scope) can evade it; CSP is the runtime backstop. The
`_blank` rel rule covers anchors only — `<area>`/`<form>` targets
are out of scope (A49 pins no `<base>` and inventories forms).
External liveness is never fetched. Same-model tooling and tests are
not independent verification.

## Run / undo

```
node tools/release-audit.js          # human summary, exit 0/1/2
node tools/release-audit.js --json   # deterministic JSON
node --test tests/a62-release-audit.test.js
```

Undo: revert the A86 commit on `milestone/a86-external-link-audit`
(tool, tests, and this doc); no site bytes, grader, or production
state are involved.
