"use strict";
/* A64: DS-08 draft-queue triage — read-only, counts only.
 * Synthetic records only; no real queue content. Pins: DS-08
 * arithmetic at the live 60/50 shape (10 over, net -11 to clear,
 * B28), age/expiry buckets with cohort/exempt protection, no
 * content or id echo, no silent drops (malformed/undated/future
 * counted, totals reconcile), refusal instead of fake-empty, CLI
 * read-only + refuses in-repo queue files. */
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const qt = require("../tools/queue-triage.js");

const AS_OF = "2026-12-27T12:00:00.000Z";
function draft(id, queuedAt, extra) {
  return Object.assign(
    { id, status: "draft-awaiting-tyson", queuedAt }, extra || {});
}

test("A64 DS-08 arithmetic at 60 pending: 10 over, net -11 to clear", () => {
  const q = Array.from({ length: 60 }, (_, i) =>
    draft("q" + i, "2026-12-27T00:00:00.000Z"));
  const r = qt.triageQueue(q, { asOf: AS_OF });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.counts.pending, 60);
  assert.strictEqual(r.ds08.escalated, true);
  assert.strictEqual(r.ds08.overBy, 10);
  assert.strictEqual(r.ds08.netReductionToClear, 11);
  assert.match(r.ownerAction, /at least 11 net/);
  assert.match(r.ds08.rule, /Stopping new drafts alone does not clear/);
});

test("A64 below threshold: 49 pending not escalated, 50 escalates", () => {
  const mk = n => Array.from({ length: n }, (_, i) =>
    draft("q" + i, "2026-12-27T00:00:00.000Z"));
  assert.strictEqual(
    qt.triageQueue(mk(49), { asOf: AS_OF }).ds08.escalated, false);
  const at = qt.triageQueue(mk(50), { asOf: AS_OF });
  assert.strictEqual(at.ds08.escalated, true);
  assert.strictEqual(at.ds08.overBy, 0);
  assert.strictEqual(at.ds08.netReductionToClear, 1);
});

test("A64 age buckets + expiry candidates protect cohort/exempt/undated", () => {
  const q = [
    draft("a", "2026-12-27T00:00:00.000Z"),                    // 0-1d
    draft("b", "2026-12-25T00:00:00.000Z"),                    // 2-3d
    draft("c", "2026-12-22T00:00:00.000Z"),                    // 4-7d, candidate
    draft("d", "2026-12-10T00:00:00.000Z"),                    // 8d+, candidate
    draft("e", "2026-12-10T00:00:00.000Z",
      { cohortAccounted: true }),                             // protected
    draft("f", "2026-12-10T00:00:00.000Z", { exempt: true }), // protected
    { id: "g", status: "draft-awaiting-tyson" },               // undated
    draft("h", "not-a-date"),                                  // invalid
    draft("i", "2027-01-05T00:00:00.000Z"),                    // future
    draft("j", "2026-12-27T00:00:00.000Z",
      { expiresAt: "2026-12-26T00:00:00.000Z" }),              // expired by date
  ];
  const r = qt.triageQueue(q, { asOf: AS_OF });
  assert.deepStrictEqual(r.counts.ageBucketsPending,
    { "0-1d": 2, "2-3d": 1, "4-7d": 1, "8d+": 3,
      undated: 1, invalidDate: 1, futureDated: 1 });
  assert.strictEqual(r.counts.expiryCandidates, 3); // c, d, j only
  assert.strictEqual(r.counts.cohortAccountedPending, 1);
  assert.strictEqual(r.counts.exemptPending, 1);
  assert.strictEqual(r.counts.expiredByDatePending, 1);
  assert.strictEqual(r.counts.reconciles, true);
});

test("A64 no silent drops: malformed/other counted, totals reconcile", () => {
  const q = [
    draft("a", "2026-12-27T00:00:00.000Z"),
    { id: "b", status: "released" },
    { id: "c" }, null, "junk", 42, { status: "  " },
    draft("a", "2026-12-27T00:00:00.000Z"),       // duplicate id
    { status: "draft", queuedAt: "2026-12-27T00:00:00.000Z" }, // no id
  ];
  const r = qt.triageQueue({ records: q }, { asOf: AS_OF });
  assert.strictEqual(r.counts.total, 9);
  assert.strictEqual(r.counts.pending, 3);
  assert.strictEqual(r.counts.otherStatus, 1);
  assert.strictEqual(r.counts.malformed, 5);
  assert.strictEqual(r.counts.duplicateIds, 1);
  assert.strictEqual(r.counts.missingId, 1);
  assert.strictEqual(r.counts.reconciles, true);
  assert.deepStrictEqual(Object.keys(r.counts.byStatus),
    ["draft", "draft-awaiting-tyson", "released"]);
});

test("A64 counts only: claim content and ids never echoed", () => {
  const marker = "SECRET-CLAIM-TEXT-MARKER";
  const q = [draft("secret-id-123", "2026-12-20T00:00:00.000Z",
    { claim: marker, proposition: marker, grade: 87,
      url: "https://example.invalid/" + marker })];
  const out = JSON.stringify(qt.triageQueue(q, { asOf: AS_OF }));
  assert.ok(!out.includes(marker), "content marker leaked");
  assert.ok(!out.includes("secret-id-123"), "id leaked");
  assert.ok(!out.includes("example.invalid"), "url leaked");
});

test("A64 unreadable queue refused, never reported empty/clear", () => {
  for (const bad of [null, 42, "x", {}, { records: "nope" }]) {
    const r = qt.triageQueue(bad, { asOf: AS_OF });
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.ds08, null);
    assert.match(r.note, /never reported as empty/);
  }
  assert.strictEqual(
    qt.triageQueue([], { asOf: "junk" }).ok, false);
  assert.strictEqual(
    qt.triageQueue([], { asOf: AS_OF, ds08Threshold: 0 }).ok, false);
  const empty = qt.triageQueue([], { asOf: AS_OF });
  assert.strictEqual(empty.ok, true);
  assert.strictEqual(empty.ds08.escalated, false);
});

test("A64 real schema: filedAt dates records, reviewBy counts review-due", () => {
  const q = [
    { id: "a", status: "draft-awaiting-tyson",
      filedAt: "2026-12-20T00:00:00.000Z",
      reviewBy: "2026-12-26T00:00:00.000Z" },
    { id: "b", status: "draft-awaiting-tyson",
      filedAt: "2026-12-27T00:00:00.000Z",
      reviewBy: "2027-01-10T00:00:00.000Z" },
    { id: "c", status: "draft-awaiting-tyson" },
  ];
  const r = qt.triageQueue(q, { asOf: AS_OF });
  assert.strictEqual(r.counts.ageBucketsPending["8d+"], 1); // 7.5d
  assert.strictEqual(r.counts.ageBucketsPending.undated, 1);
  assert.strictEqual(r.counts.reviewDuePending, 1);
  assert.strictEqual(r.counts.expiryCandidates, 1);
});

test("A64 deterministic: same input + asOf, identical output", () => {
  const q = [draft("a", "2026-12-20T00:00:00.000Z"),
    { id: "b", status: "released" }];
  assert.deepStrictEqual(
    qt.triageQueue(q, { asOf: AS_OF }),
    qt.triageQueue(q, { asOf: AS_OF }));
});

test("A64 CLI: read-only on temp queue, refuses in-repo queue file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "a64-"));
  const file = path.join(dir, "claim-queue.json");
  const body = JSON.stringify(Array.from({ length: 60 }, (_, i) =>
    draft("q" + i, "2026-12-20T00:00:00.000Z")));
  fs.writeFileSync(file, body);
  const tool = path.join(__dirname, "..", "tools", "queue-triage.js");
  const out = JSON.parse(execFileSync(process.execPath,
    [tool, file, "--as-of", AS_OF], { encoding: "utf8" }));
  assert.strictEqual(out.ds08.netReductionToClear, 11);
  assert.strictEqual(out.counts.expiryCandidates, 60);
  assert.strictEqual(fs.readFileSync(file, "utf8"), body,
    "CLI must not modify the queue file");
  assert.throws(() => execFileSync(process.execPath,
    [tool, path.join(__dirname, "..", "site", "data",
      "intelligence-signals.json")], { encoding: "utf8" }),
    /Command failed/, "in-repo queue path must be refused");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("A64 doc pins gate, limits, frozen rating; no Barrow in tool", () => {
  const doc = fs.readFileSync(path.join(__dirname, "..", "docs",
    "queue-triage-a64.md"), "utf8");
  for (const s of ["DS-08", "net reduction of 11", "read-only",
      "counts only", "human-publication gate", "3.8/5",
      "releases, archives and publishes nothing"])
    assert.ok(doc.includes(s), "doc missing: " + s);
  const src = fs.readFileSync(path.join(__dirname, "..", "tools",
    "queue-triage.js"), "utf8");
  assert.doesNotMatch(src, /barrow/i);
  assert.doesNotMatch(src, /writeFile|unlink|renameSync|rmSync/,
    "triage tool must contain no write/delete calls");
});
