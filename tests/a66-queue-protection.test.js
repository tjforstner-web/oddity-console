"use strict";
/* A66: safe queue-protection flagging — synthetic records only.
 * Pins: protection derived from hash-chain-verified intake ledger
 * (broken chain refuses, never partial), exempt ids/recommendedPick,
 * never downgrade owner true flags, false flags corrected, apply
 * changes only added true flags (status/claim/fields preserved,
 * input untouched), ambiguous identity refuses apply, counts-only
 * output (no claim/id/hash echo), CLI dry-run writes nothing and
 * flagged copy is a new outside-repo path only. Cross-check: A64
 * triage on the flagged copy no longer counts protected records as
 * expiry candidates. */
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const qp = require("../tools/queue-protection.js");
const qt = require("../tools/queue-triage.js");

function ledgerFor(claims) {
  const rows = [{ seq: 0, type: "freeze", prev_sha256: null }];
  rows[0].entry_sha256 = qp.entryHash(rows[0]);
  claims.forEach((claim, i) => {
    const row = { seq: i + 1, type: "intake_record",
      claim_sha256: qp.sha256Hex(claim),
      eligibility: i === claims.length - 1 && claims.length > 2
        ? "excluded" : "included",
      prev_sha256: rows[rows.length - 1].entry_sha256 };
    row.entry_sha256 = qp.entryHash(row);
    rows.push(row);
  });
  return rows;
}
function draft(id, claim, extra) {
  return Object.assign({ id, claim, status: "draft-awaiting-tyson",
    filedAt: "2026-12-10T00:00:00.000Z", score: 50 }, extra || {});
}
const QUEUE = () => [
  draft("q-cohort", "SECRET-CLAIM-ALPHA"),
  draft("q-both", "SECRET-CLAIM-BETA"),
  draft("q-exempt", "SECRET-CLAIM-GAMMA"),
  draft("q-pick", "SECRET-CLAIM-DELTA", { recommendedPick: true }),
  draft("q-owner-flag", "SECRET-CLAIM-EPSILON", { cohortAccounted: true }),
  draft("q-false-flag", "SECRET-CLAIM-ZETA", { cohortAccounted: false }),
  draft("q-plain", "SECRET-CLAIM-ETA"),
  { id: "q-done", claim: "SECRET-CLAIM-THETA", status: "released" },
];
const LEDGER = () => ledgerFor(
  ["SECRET-CLAIM-ALPHA", "SECRET-CLAIM-BETA", "SECRET-CLAIM-ZETA",
   "SECRET-CLAIM-NOT-IN-QUEUE"]);
const EXEMPT = ["q-both", "q-exempt", "q-not-in-queue"];

test("A66 derives cohort/exempt protection counts-only", () => {
  const r = qp.planProtection(QUEUE(), LEDGER(), EXEMPT);
  assert.strictEqual(r.ok, true);
  const c = r.counts;
  assert.strictEqual(c.total, 8);
  assert.strictEqual(c.pending, 7);
  assert.strictEqual(c.otherStatus, 1);
  assert.strictEqual(c.cohortDerivedPending, 3);   // alpha beta zeta
  assert.strictEqual(c.exemptDerivedPending, 3);   // both exempt pick
  assert.strictEqual(c.bothDerivedPending, 1);
  assert.strictEqual(c.protectedPending, 6);       // + owner-flag retained
  assert.strictEqual(c.unprotectedPending, 1);     // q-plain only
  assert.strictEqual(c.ownerFlagsRetained, 1);
  assert.strictEqual(c.falseFlagsCorrected, 1);
  assert.strictEqual(c.ledgerHashesNotInQueue, 1);
  assert.strictEqual(c.exemptIdsNotInQueue, 1);
  assert.strictEqual(c.reconciles, true);
  assert.strictEqual(c.applySafe, true);
  const out = JSON.stringify(r.counts);
  assert.ok(!out.includes("SECRET"), "no claim echo");
  assert.ok(!out.includes("q-cohort"), "no id echo");
  assert.ok(!out.includes(qp.sha256Hex("SECRET-CLAIM-ALPHA")),
    "no hash echo");
});

test("A66 broken ledger chain refuses, never partial protection", () => {
  const rows = LEDGER();
  rows[2].eligibility = "excluded"; // tamper without rehash
  const r = qp.planProtection(QUEUE(), rows, EXEMPT);
  assert.strictEqual(r.ok, false);
  assert.match(r.errors.join(" "), /hash mismatch/);
  assert.strictEqual(qp.planProtection(QUEUE(), [], EXEMPT).ok, false);
  const gap = LEDGER(); gap.splice(1, 1);
  assert.strictEqual(qp.planProtection(QUEUE(), gap, EXEMPT).ok, false);
});

test("A66 apply adds only true flags, preserves everything else", () => {
  const q = QUEUE();
  const before = JSON.stringify(q);
  const r = qp.applyProtectionFlags(q, LEDGER(), EXEMPT);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(JSON.stringify(q), before, "input untouched");
  const byId = Object.fromEntries(r.flagged.map(x => [x.id, x]));
  assert.strictEqual(byId["q-cohort"].cohortAccounted, true);
  assert.strictEqual(byId["q-both"].cohortAccounted, true);
  assert.strictEqual(byId["q-both"].exempt, true);
  assert.strictEqual(byId["q-exempt"].exempt, true);
  assert.strictEqual(byId["q-pick"].exempt, true);
  assert.strictEqual(byId["q-owner-flag"].cohortAccounted, true);
  assert.strictEqual(byId["q-false-flag"].cohortAccounted, true);
  assert.strictEqual(byId["q-plain"].cohortAccounted, undefined);
  assert.strictEqual(byId["q-plain"].exempt, undefined);
  assert.strictEqual(byId["q-done"].cohortAccounted, undefined);
  for (const rec of r.flagged) {
    const orig = QUEUE().find(x => x.id === rec.id);
    assert.strictEqual(rec.status, orig.status);
    assert.strictEqual(rec.claim, orig.claim);
    const strip = o => { const c = { ...o };
      delete c.cohortAccounted; delete c.exempt; return c; };
    assert.deepStrictEqual(strip(rec), strip(orig));
  }
  /* A64 triage cross-check: flagged copy protects past-window
   * records; only q-plain remains an expiry candidate. */
  const t = qt.triageQueue(r.flagged,
    { asOf: "2026-12-27T12:00:00.000Z" });
  assert.strictEqual(t.counts.expiryCandidates, 1);
  assert.strictEqual(t.counts.protectionFlaggedPending, 6);
});

test("A66 ambiguous identity refuses apply but still plans counts", () => {
  const dup = QUEUE(); dup.push(draft("q-plain", "SECRET-CLAIM-IOTA"));
  const plan = qp.planProtection(dup, LEDGER(), EXEMPT);
  assert.strictEqual(plan.ok, true);
  assert.strictEqual(plan.counts.duplicateIds, 1);
  assert.strictEqual(plan.counts.applySafe, false);
  assert.strictEqual(qp.applyProtectionFlags(dup, LEDGER(), EXEMPT).ok,
    false);
  const dupClaim = QUEUE();
  dupClaim.push(draft("q-copy", "SECRET-CLAIM-ETA"));
  assert.strictEqual(
    qp.applyProtectionFlags(dupClaim, LEDGER(), EXEMPT).ok, false);
  const malformed = QUEUE(); malformed.push({ id: "x" });
  assert.strictEqual(
    qp.applyProtectionFlags(malformed, LEDGER(), EXEMPT).ok, false);
});

test("A66 CLI dry-run writes nothing; copy is new outside-repo only", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "a66-"));
  const qf = path.join(dir, "queue.json");
  const lf = path.join(dir, "ledger.jsonl");
  const ef = path.join(dir, "exempt.json");
  fs.writeFileSync(qf, JSON.stringify(QUEUE()));
  fs.writeFileSync(lf, LEDGER().map(r => JSON.stringify(r)).join("\n"));
  fs.writeFileSync(ef, JSON.stringify(EXEMPT));
  const tool = path.join(__dirname, "..", "tools", "queue-protection.js");
  const queueBefore = fs.readFileSync(qf, "utf8");
  const out = execFileSync("node",
    [tool, qf, lf, "--exempt-ids", ef], { encoding: "utf8" });
  const parsed = JSON.parse(out);
  assert.strictEqual(parsed.counts.protectedPending, 6);
  assert.ok(!out.includes("SECRET"));
  assert.strictEqual(fs.readFileSync(qf, "utf8"), queueBefore);
  assert.deepStrictEqual(fs.readdirSync(dir).sort(),
    ["exempt.json", "ledger.jsonl", "queue.json"]);
  const copy = path.join(dir, "flagged.json");
  execFileSync("node", [tool, qf, lf, "--exempt-ids", ef,
    "--write-flagged-copy", copy], { encoding: "utf8" });
  assert.strictEqual(fs.readFileSync(qf, "utf8"), queueBefore,
    "source queue never written");
  const flagged = JSON.parse(fs.readFileSync(copy, "utf8"));
  assert.strictEqual(flagged[0].cohortAccounted, true);
  /* Refuses overwrite, input path, and in-repo destination. */
  for (const dest of [copy, qf,
      path.join(__dirname, "..", "flagged.json")]) {
    assert.throws(() => execFileSync("node",
      [tool, qf, lf, "--write-flagged-copy", dest],
      { encoding: "utf8", stdio: "pipe" }));
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test("A66 doc pins limits: no archive/publish, owner decision stands", () => {
  const doc = fs.readFileSync(path.join(__dirname, "..", "docs",
    "queue-protection-a66.md"), "utf8");
  for (const s of ["3.8/5 frozen", "never downgrade",
      "archives, releases, expires and publishes nothing",
      "human-publication gate", "not independent verification",
      "real queue untouched"])
    assert.ok(doc.toLowerCase().includes(s.toLowerCase()), s);
});
