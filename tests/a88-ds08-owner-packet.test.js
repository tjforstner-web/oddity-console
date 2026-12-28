"use strict";
/* A88: DS-08 owner-review packet — synthetic records only.
 * Pins: counts-only output (no claim/id/hash echo in JSON or text),
 * protection exactly as A66 (broken ledger refuses the whole
 * packet), subject breakdown only from the controlled vocabulary
 * (free-text refuses that breakdown, never echoed), option
 * arithmetic (net >=11 at 60/50, growth projection, threshold and
 * pause consequences), determinism, CLI read-only with no write
 * mode and in-repo input refusal. */
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const qp = require("../tools/queue-protection.js");
const pkt = require("../tools/ds08-owner-packet.js");

const AS_OF = "2026-12-28T00:00:00.000Z";
const SUBJECTS = pkt.SUBJECT_VOCABULARY;

function ledgerFor(claims, excludedCount) {
  const rows = [{ seq: 0, type: "freeze", prev_sha256: null }];
  rows[0].entry_sha256 = qp.entryHash(rows[0]);
  claims.forEach((claim, i) => {
    const row = { seq: i + 1, type: "intake_record",
      claim_sha256: qp.sha256Hex(claim),
      eligibility: i >= claims.length - (excludedCount || 0)
        ? "excluded" : "included",
      prev_sha256: rows[rows.length - 1].entry_sha256 };
    row.entry_sha256 = qp.entryHash(row);
    rows.push(row);
  });
  return rows;
}
/* 60 pending mirroring the A66 shape: 54 cohort-derived, 6 exempt
 * (3 overlapping), protected 57, unprotected 3 undated. */
function queue60() {
  const q = [];
  for (let i = 0; i < 60; i++) {
    const rec = { id: "q-secret-" + i, claim: "SECRET-CLAIM-" + i,
      status: "draft-awaiting-tyson", subject: SUBJECTS[i % 9] };
    if (i < 57) {
      rec.filedAt = i < 6 ? "2026-12-27T12:00:00.000Z"
        : i < 18 ? "2026-12-26T00:00:00.000Z"
        : i < 36 ? "2026-12-23T00:00:00.000Z"
        : "2026-12-10T00:00:00.000Z";
    }
    if (i < 10) rec.reviewBy = "2026-12-27T00:00:00.000Z";
    else if (i < 20) rec.reviewBy = "2026-12-28T12:00:00.000Z";
    else if (i < 30) rec.reviewBy = "2026-12-30T00:00:00.000Z";
    else if (i < 40) rec.reviewBy = "2027-01-02T00:00:00.000Z";
    else if (i < 50) rec.reviewBy = "2027-01-10T00:00:00.000Z";
    q.push(rec);
  }
  return q;
}
const ledger60 = () => ledgerFor(
  Array.from({ length: 54 }, (_, i) => "SECRET-CLAIM-" + i), 3);
const EXEMPT60 = ["q-secret-0", "q-secret-1", "q-secret-2",
  "q-secret-54", "q-secret-55", "q-secret-56"];
const build60 = () => pkt.buildPacket(queue60(), ledger60(),
  { asOf: AS_OF, exemptIds: EXEMPT60 });

test("A88 packet counts: 60 pending, 57 protected, expiry 0", () => {
  const p = build60();
  assert.strictEqual(p.ok, true);
  const c = p.counts;
  assert.strictEqual(c.pending, 60);
  assert.strictEqual(c.protectedPending, 57);
  assert.strictEqual(c.unprotectedPending, 3);
  assert.strictEqual(c.cohortDerivedPending, 54);
  assert.strictEqual(c.exemptDerivedPending, 6);
  assert.strictEqual(c.bothDerivedPending, 3);
  assert.strictEqual(c.expiryCandidates, 0);
  assert.ok(c.protectedPastWindow > 0);
  assert.deepStrictEqual(c.ageBucketsPending,
    { "0-1d": 6, "2-3d": 12, "4-7d": 18, "8d+": 21, undated: 3,
      invalidDate: 0, futureDated: 0 });
  assert.deepStrictEqual(c.reviewByBucketsPending,
    { pastDue: 10, dueWithin1d: 10, dueIn2To3d: 10,
      dueIn4To7d: 10, dueIn8dPlus: 10, missing: 10, invalid: 0 });
  assert.strictEqual(c.subjectBreakdownPending.available, true);
  assert.strictEqual(Object.values(
    c.subjectBreakdownPending.counts).reduce((a, b) => a + b, 0), 60);
  assert.strictEqual(c.reconciles, true);
  assert.strictEqual(p.cohort.included, 51);
  assert.strictEqual(p.cohort.excluded, 3);
  assert.strictEqual(p.cohort.minimumMet, true);
  assert.strictEqual(p.cohort.shortfallToTarget, 9);
});

test("A88 option arithmetic: net 11, growth, threshold, pause", () => {
  const p = build60();
  assert.strictEqual(p.ds08.escalated, true);
  assert.strictEqual(p.ds08.overBy, 10);
  assert.strictEqual(p.ds08.netReductionToClear, 11);
  const byId = Object.fromEntries(p.options.map(o => [o.id, o]));
  const a = byId["a-review-release"];
  assert.strictEqual(a.arithmetic.netReductionToClear, 11);
  assert.strictEqual(a.arithmetic.pendingAfterNetClear, 49);
  assert.strictEqual(a.arithmetic.minimumThatMustComeFromProtected, 8);
  assert.strictEqual(
    a.arithmetic.grossReleasesNeededIfIntakeContinues.over7Days,
    11 + 42);
  assert.match(a.consequence, /cohort-integrity/);
  assert.match(a.consequence, /does not recommend it silently/);
  const b = byId["b-raise-threshold"];
  assert.strictEqual(b.arithmetic.minimumThresholdToDeescalateNow, 61);
  assert.strictEqual(b.arithmetic.projectedPending.in7Days, 102);
  assert.strictEqual(b.arithmetic.projectedPending.in30Days, 240);
  assert.match(b.consequence, /warn-only/);
  const cOpt = byId["c-pause-intake"];
  assert.strictEqual(cOpt.arithmetic.pendingStaysAt, 60);
  assert.strictEqual(cOpt.arithmetic.netReductionToClearUnchanged, 11);
  assert.strictEqual(cOpt.arithmetic.cohortIncluded, 51);
  assert.strictEqual(cOpt.arithmetic.cohortShortfallToTarget, 9);
  assert.match(cOpt.consequence, /51\/60/);
  assert.match(cOpt.consequence, /minimum is already met/);
  const d = byId["d-do-nothing"];
  assert.strictEqual(d.arithmetic.projectedPending.in1Day, 66);
  assert.strictEqual(d.arithmetic.projectedPending.in7Days, 102);
  assert.strictEqual(d.arithmetic.netReductionToClearIn7Days, 53);
  for (const o of p.options) {
    assert.ok(o.consequence.length > 0, o.id);
    assert.ok(o.doesNot.length >= 3, o.id);
    assert.ok(o.doesNot.every(x => x.startsWith("does not")), o.id);
  }
});

test("A88 counts-only pin: no claim, id or hash in JSON or text", () => {
  const p = build60();
  for (const out of [JSON.stringify(p), pkt.renderText(p)]) {
    assert.ok(!out.includes("SECRET"), "no claim echo");
    assert.ok(!out.includes("q-secret"), "no id echo");
    assert.ok(!out.includes(qp.sha256Hex("SECRET-CLAIM-0")),
      "no hash echo");
    assert.ok(!/[0-9a-f]{64}/.test(out), "no hex64 anywhere");
  }
  const text = pkt.renderText(p);
  assert.match(text, /net reduction to clear 11/);
  assert.match(text, /protected 57/);
  assert.match(text, /publishes nothing/);
});

test("A88 free-text subject refuses breakdown, never echoes it", () => {
  const q = queue60();
  q[0].subject = "SECRET FREE TEXT SUBJECT";
  const p = pkt.buildPacket(q, ledger60(),
    { asOf: AS_OF, exemptIds: EXEMPT60 });
  assert.strictEqual(p.ok, true);
  const sb = p.counts.subjectBreakdownPending;
  assert.strictEqual(sb.available, false);
  assert.strictEqual(sb.counts, null);
  assert.strictEqual(sb.outOfVocabularyPending, 1);
  assert.ok(!JSON.stringify(p).includes("FREE TEXT"));
  assert.ok(!pkt.renderText(p).includes("FREE TEXT"));
  /* Absent subject field: unavailable, not invented. */
  const q2 = queue60(); q2.forEach(r => delete r.subject);
  const p2 = pkt.buildPacket(q2, ledger60(),
    { asOf: AS_OF, exemptIds: EXEMPT60 });
  assert.strictEqual(p2.counts.subjectBreakdownPending.available,
    false);
  assert.strictEqual(p2.counts.subjectBreakdownPending.missingPending,
    60);
});

test("A88 broken ledger refuses whole packet, never partial", () => {
  const rows = ledger60();
  rows[5].eligibility = "excluded"; /* tamper without rehash */
  const p = pkt.buildPacket(queue60(), rows,
    { asOf: AS_OF, exemptIds: EXEMPT60 });
  assert.strictEqual(p.ok, false);
  assert.strictEqual(p.counts, null);
  assert.strictEqual(p.options, null);
  assert.match(p.errors.join(" "), /hash mismatch/);
  assert.strictEqual(pkt.buildPacket(queue60(), [],
    { asOf: AS_OF }).ok, false);
  assert.match(pkt.renderText(p), /REFUSED/);
});

test("A88 determinism and non-escalated arithmetic", () => {
  assert.deepStrictEqual(build60(), build60());
  const small = queue60().slice(0, 10);
  const p = pkt.buildPacket(small,
    ledgerFor(small.map(r => r.claim), 0), { asOf: AS_OF });
  assert.strictEqual(p.ok, true);
  assert.strictEqual(p.ds08.escalated, false);
  assert.strictEqual(p.ds08.netReductionToClear, 0);
  assert.strictEqual(p.ownerDecisionRequired, false);
});

test("A88 CLI: read-only, no write mode, in-repo inputs refused", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "a88-"));
  const qf = path.join(dir, "queue.json");
  const lf = path.join(dir, "ledger.jsonl");
  const ef = path.join(dir, "exempt.json");
  fs.writeFileSync(qf, JSON.stringify(queue60()));
  fs.writeFileSync(lf,
    ledger60().map(r => JSON.stringify(r)).join("\n"));
  fs.writeFileSync(ef, JSON.stringify(EXEMPT60));
  const tool = path.join(__dirname, "..", "tools",
    "ds08-owner-packet.js");
  const before = fs.readFileSync(qf, "utf8");
  const out = execFileSync("node",
    [tool, qf, lf, "--exempt-ids", ef, "--as-of", AS_OF,
     "--format", "both"], { encoding: "utf8" });
  assert.match(out, /"netReductionToClear": 11/);
  assert.match(out, /DS-08 owner-review packet/);
  assert.ok(!out.includes("SECRET"));
  assert.strictEqual(fs.readFileSync(qf, "utf8"), before);
  assert.deepStrictEqual(fs.readdirSync(dir).sort(),
    ["exempt.json", "ledger.jsonl", "queue.json"],
    "CLI wrote nothing");
  /* No write mode at all, and in-repo queue or ledger refused. */
  const repoFile = path.join(__dirname, "..", "package.json");
  for (const argv of [
      [tool, qf, lf, "--write", path.join(dir, "x.json")],
      [tool, qf, lf, "--out", path.join(dir, "x.json")],
      [tool, repoFile, lf],
      [tool, qf, repoFile]]) {
    assert.throws(() => execFileSync("node", argv,
      { encoding: "utf8", stdio: "pipe" }), undefined,
      argv.join(" "));
  }
  assert.deepStrictEqual(fs.readdirSync(dir).sort(),
    ["exempt.json", "ledger.jsonl", "queue.json"]);
  /* Source pin: no filesystem write calls in the tool. */
  const src = fs.readFileSync(tool, "utf8");
  assert.ok(!/writeFile|createWriteStream|renameSync|unlink|rmSync/
    .test(src), "no write calls");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("A88 doc pins limits: read-only, owner decision, frozen", () => {
  const doc = fs.readFileSync(path.join(__dirname, "..", "docs",
    "ds08-owner-packet-a88.md"), "utf8");
  for (const s of ["3.8/5 frozen", "counts only", "no write mode",
      "cohort-integrity", "not independent verification",
      "human-publication gate", "net"])
    assert.ok(doc.toLowerCase().includes(s.toLowerCase()), s);
});
