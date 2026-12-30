"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../site/assets/stewardship.js");

function captureError(operation) {
  let caught = null;
  try { operation(); } catch (error) { caught = error; }
  assert.ok(caught instanceof Error, "expected operation to throw");
  return caught;
}

const token = "ghp_" + "A".repeat(36);
const fineGrained = "github_pat_" + "Z".repeat(35);
const aws = "AKIA" + "B".repeat(16);
const bearer = "Bearer " + "C".repeat(40);
const pem = "-----BEGIN PRIVATE KEY-----\n" + "D".repeat(48) + "\n-----END PRIVATE KEY-----";

test("AVX-06/G-05: credential-shaped values in ordinary fields are refused", () => {
  for (const stores of [
    { notes: token },
    { configurationNotes: fineGrained },
    { diagnostics: { opaqueValue: aws } },
    { comments: ["operator note", bearer] },
    { importedText: pem }
  ]) {
    const error = captureError(() => S.createBackup(stores));
    assert.match(error.message, /secret-like/);
    assert.equal(error.message.includes(token), false);
    assert.equal(error.message.includes(aws), false);
    assert.equal(error.message.includes(bearer), false);
    assert.equal(error.message.includes(pem), false);
  }
});

test("AVX-06/G-05: nested common credential formats are detected without exposing values", () => {
  const google = "AIza" + "E".repeat(35);
  const slack = "xoxb-" + "F".repeat(30);
  const stripe = "sk_live_" + "G".repeat(24);
  for (const value of [google, slack, stripe]) {
    const error = captureError(() => S.createBackup({
      imported: [{ sourceText: value }]
    }));
    assert.match(error.message, /secret-like/);
    assert.equal(error.message.includes(value), false,
      "error output must contain only a path/category, never the credential value");
  }
});

test("AVX-06/G-05: benign identifiers and ordinary text remain backup-compatible", () => {
  const benign = {
    title: "Example configuration record",
    description: "This is a documentation example with a redacted key.",
    commitSha: "a".repeat(40),
    uuid: "123e4567-e89b-12d3-a456-426614174000",
    url: "https://example.invalid/api/documentation"
  };
  const backup = S.createBackup({ diagnostics: [benign] },
    { now: "2026-12-30T12:00:00.000Z" });
  assert.equal(S.verifyBackup(backup).ok, true);
});

test("AVX-06/G-05: scanner disclosure states detection is heuristic and incomplete", () => {
  assert.equal(S.SPEC.honestLimits.some(x =>
    /cannot detect every secret|not guarantee.*secret|heuristic secret/i.test(x)), true);
});
