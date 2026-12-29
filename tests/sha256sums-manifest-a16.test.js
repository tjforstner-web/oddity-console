"use strict";
/* Milestone A16: SHA256SUMS manifest integrity.
   Provenance (verified against git history at 7786ea1):
   - SHA256SUMS was created in 5ba9a9c ("CI: pin canonical aci.js hash
     manifest, verify site vs gh-pages byte identity"); entries were
     added as each engine landed. Its purpose, per
     .github/workflows/aci-hash-manifest.yml, is to pin the canonical
     current bytes of the nine engine files in site/assets/ and to
     require the gh-pages copies to be byte-identical.
   - Last pre-F1 manifest update: 74d1152 (2026-12-23, native-browsing.js).
     At that commit all nine entries verified, aci.js pinned at
     a7dd4700... .
   - site/assets/aci.js then changed in two intentional, committed
     source changes that did not update the manifest:
     afd788c (2026-12-23, Mission005/006 operational integrity;
     aci.js -> 44e889af...) and a2417f0 (2026-12-27, AVX-M45
     hardening ACI label+quarantine; aci.js -> 6526c797...).
     The aci.js at HEAD is byte-identical to the a2417f0 blob, so
     the source is accounted for and the pin is what went stale.
   - F1 remediation (2026-12-29): resilience.js changed to strip
     untrusted historical-ID collision authority before retrieval and
     rebuild collisions from canonical historical data while preserving
     usage history. Only the resilience.js line is regenerated here;
     no other engine pin changes. gh-pages remains unchanged until an
     explicitly authorized deployment.
   Regeneration is therefore justified for the aci.js line only:
   a permanently stale pin makes CI's `sha256sum -c SHA256SUMS`
   meaningless. The other eight lines are untouched. Note the
   gh-pages copy of aci.js is still the afd788c bytes (44e889af...),
   so CI's site-vs-gh-pages byte-identity check fails until an
   authorized deploy mirrors current site/ — it already failed
   against both the old pin and current source; A16 does not deploy.
   This test asserts the manifest matches the files exactly, with
   an explicit empty stale list: any future intentional change to a
   pinned file must regenerate its line and document provenance
   here, or add the path to STALE with the reason.
   - A49+A50 integrated (2026-12-27): native-browsing.js changed
     intentionally (credentials:"omit" + offline SW shell registration
     on intelligence load; periodic sync stays owner-enabled); merged
     line regenerated -> a72990ce... . Other eight lines untouched;
     gh-pages copy remains pre-A49/A50 bytes until authorized deploy. */
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const MANIFEST = path.join(ROOT, "SHA256SUMS");

/* The canonical pinned set. Adding/removing a pinned file is a
   conscious change: update this list and the provenance above. */
const PINNED = [
  "site/assets/aci.js",
  "site/assets/hode.js",
  "site/assets/beyond-frontier.js",
  "site/assets/superstructure.js",
  "site/assets/multiplication.js",
  "site/assets/possibility.js",
  "site/assets/runtime.js",
  "site/assets/resilience.js",
  "site/assets/native-browsing.js",
];

/* Entries known stale, with reasons. Empty: every entry must match.
   A non-empty entry here is a documented, deliberate exception —
   never a silent mismatch. */
const STALE = {};

function parseManifest(text) {
  const entries = [];
  const seen = new Set();
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  for (const line of lines) {
    const m = /^([0-9a-f]{64})  (\S+)$/.exec(line);
    assert.ok(m, "malformed SHA256SUMS line: " + JSON.stringify(line));
    assert.ok(!seen.has(m[2]), "duplicate SHA256SUMS entry: " + m[2]);
    seen.add(m[2]);
    entries.push({ hash: m[1], file: m[2] });
  }
  return entries;
}

test("manifest parses strictly and pins exactly the canonical set", () => {
  const entries = parseManifest(fs.readFileSync(MANIFEST, "utf8"));
  assert.deepEqual(entries.map((e) => e.file), PINNED);
  for (const e of entries)
    assert.ok(fs.existsSync(path.join(ROOT, e.file)), "missing pinned file: " + e.file);
});

test("every manifest entry matches the file bytes (stale list empty)", () => {
  assert.deepEqual(STALE, {}, "stale entries must be documented, not silent");
  const entries = parseManifest(fs.readFileSync(MANIFEST, "utf8"));
  const mismatches = [];
  for (const e of entries) {
    const actual = crypto.createHash("sha256")
      .update(fs.readFileSync(path.join(ROOT, e.file))).digest("hex");
    if (actual !== e.hash) mismatches.push(e.file + " pinned " + e.hash + " actual " + actual);
  }
  assert.deepEqual(mismatches, [],
    "SHA256SUMS mismatch — regenerate the line with documented provenance " +
    "or record it in STALE with a reason:\n" + mismatches.join("\n"));
});

test("parser refuses malformed, duplicate, and uppercase-hash lines", () => {
  const good = "a".repeat(64) + "  site/assets/aci.js\n";
  assert.equal(parseManifest(good).length, 1);
  assert.throws(() => parseManifest("xyz  site/assets/aci.js\n"), /malformed/);
  assert.throws(() => parseManifest("A".repeat(64) + "  site/assets/aci.js\n"), /malformed/);
  assert.throws(() => parseManifest("a".repeat(64) + " site/assets/aci.js\n"), /malformed/);
  assert.throws(() => parseManifest(good + good), /duplicate/);
});

test("CI workflow still verifies the manifest with sha256sum -c", () => {
  const wf = fs.readFileSync(
    path.join(ROOT, ".github/workflows/aci-hash-manifest.yml"), "utf8");
  assert.ok(wf.includes("sha256sum -c SHA256SUMS"),
    "workflow must keep verifying SHA256SUMS");
});
