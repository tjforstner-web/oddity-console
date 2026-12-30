"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../site/assets/stewardship.js");
const NOW = "2026-12-26T23:40:00.000Z";
const stores = () => ({ native: [{ id: "a", claim: "x" }], unknowns: [{ id: "u1" }] });

test("backup verifies and restore is tested in sandbox, live state untouched", () => {
  const b = S.createBackup(stores(), { now: NOW });
  assert.equal(S.verifyBackup(b).ok, true);
  const t = S.testRestore(b);
  assert.equal(t.ok, true); assert.equal(t.totalRecords, 2);
});
test("corruption detected; corrupted backup restore refused even with owner approval", () => {
  const b = S.createBackup(stores(), { now: NOW });
  b.stores.native[0].claim = "tampered";
  assert.equal(S.verifyBackup(b).ok, false);
  assert.match(S.verifyBackup(b).problems.join(" "), /corruption/);
  assert.throws(() => S.restoreBackup(b, stores(), { ownerApproved: true }), /refused/);
  assert.equal(S.detectCorruption(b.stores, b.manifest).ok, false);
});
test("restore requires owner approval and returns rollback snapshot", () => {
  const b = S.createBackup(stores(), { now: NOW });
  assert.throws(() => S.restoreBackup(b, stores(), {}), /owner approval/);
  const r = S.restoreBackup(b, { native: [] }, { ownerApproved: true, now: NOW });
  assert.deepEqual(r.restored, stores());
  assert.equal(S.verifyBackup(r.rollbackSnapshot).ok, true);
});
test("secret-like fields refused in backup; empty backup refused", () => {
  assert.throws(() => S.createBackup({ x: [{ api_key: "abc" }] }), /secret-like/);
  assert.throws(() => S.createBackup({}), /nothing/);
});
test("self-criticism downgrades leakage/stale/no-counter-search, never raises", () => {
  const bad = S.selfCriticize({ confidence: 0.9, evidenceAsOf: "2025-01-01",
    trainingCaseIds: ["c1"], evaluationCaseIds: ["c1", "c2"] }, { now: NOW });
  assert.equal(bad.verdict, "reject pending remediation");
  assert.ok(bad.confidenceAfter < 0.9);
  const good = S.selfCriticize({ confidence: 0.6, counterEvidenceSearched: true,
    counterEvidence: [], assumptions: ["source is primary"], evidenceAsOf: NOW,
    independentRoots: 3, trainingCaseIds: ["a"], evaluationCaseIds: ["b"] }, { now: NOW });
  assert.equal(good.downgradeSteps, 0); assert.equal(good.confidenceAfter, 0.6);
});
test("authority: protected scopes never delegable, owner+readiness required, expiry/revoke enforced", () => {
  for (const p of S.SPEC.protectedScopes)
    assert.throws(() => S.grantAuthority(p, { owner: true, readinessEvidence: "evidence here ok" }), /protected/);
  assert.throws(() => S.grantAuthority("investigate", { readinessEvidence: "evidence here ok" }), /owner/);
  assert.throws(() => S.grantAuthority("investigate", { owner: true }), /readiness/);
  const g = S.grantAuthority("investigate", { owner: true, now: NOW,
    readinessEvidence: "restore test passed twice" });
  assert.equal(S.checkAuthority([g], "investigate", { now: NOW }).allowed, true);
  assert.equal(S.checkAuthority([g], "investigate", { now: "2027-06-01" }).allowed, false);
  const revoked = S.revokeAuthority(g, { owner: true, now: NOW });
  assert.equal(S.checkAuthority([revoked], "investigate", { now: NOW }).allowed, false);
  assert.equal(S.checkAuthority([g], "deploy", { now: NOW }).allowed, false);
});
test("incident suspends authority; close needs corrective action, recurrence test, owner", () => {
  const g = S.grantAuthority("monitor", { owner: true, now: NOW,
    readinessEvidence: "health checks passing" });
  const d = S.declareIncident({ summary: "store corruption detected on load",
    evidence: { store: "native" } }, [g], { now: NOW });
  assert.equal(S.checkAuthority(d.grants, "monitor", { now: NOW }).allowed, false);
  assert.throws(() => S.closeIncident(d.incident, { correctiveAction: "restored verified backup" },
    d.grants, { owner: true }), /recurrence/);
  const closed = S.closeIncident(d.incident,
    { correctiveAction: "restored verified backup, added load check",
      recurrenceTestPassed: true }, d.grants, { owner: true, now: NOW });
  assert.equal(closed.incident.status, "closed");
  assert.equal(S.checkAuthority(closed.grants, "monitor", { now: NOW }).allowed, true);
});
test("resources: zero verified results and over-budget cost flagged", () => {
  assert.equal(S.assessResources({ costUnits: 10, verifiedResults: 0 }, {}).sustainable, false);
  const r = S.assessResources({ costUnits: 100, verifiedResults: 2 },
    { maxCostPerVerified: 10 });
  assert.equal(r.costPerVerifiedResult, 50); assert.equal(r.sustainable, false);
  assert.equal(S.assessResources({ costUnits: 4, verifiedResults: 2 },
    { maxCostPerVerified: 10 }).sustainable, true);
});
test("acceptance gate: missing criteria FAILED, self-review never VERIFIED", () => {
  assert.equal(S.acceptanceGate({}).status, "FAILED");
  const full = { backupRestoreTested: true, corruptionDetection: true,
    selfCriticism: true, leastPrivilege: true, resourceBudgets: true,
    reversibility: true, incidentFailSafe: true, implementerId: "dev-1" };
  assert.equal(S.acceptanceGate(full).status, "IMPLEMENTED — UNVERIFIED");
  assert.equal(S.acceptanceGate({ ...full, independentAuditor: true,
    auditorId: "dev-1" }).status, "IMPLEMENTED — UNVERIFIED");
  // Gate never emits VERIFIED from self-asserted identity (auditor REJECT fix)
  const claimed = S.acceptanceGate({ ...full, independentAuditor: true, auditorId: "auditor-9" });
  assert.equal(claimed.status, "IMPLEMENTED — UNVERIFIED");
  assert.equal(claimed.auditorClaimRecorded, true);
});
test("inputs not mutated; spec discloses limits, no rating effect", () => {
  const s = stores(); const before = JSON.stringify(s);
  S.createBackup(s, { now: NOW });
  assert.equal(JSON.stringify(s), before);
  assert.equal(S.SPEC.ratingEffect, "none");
  assert.ok(S.SPEC.honestLimits.length >= 4);
});

test("auditor regressions: checkAuthority fails closed (forged/protected/garbage/shadowed)", () => {
  assert.equal(S.checkAuthority([{ scope: "deploy", expiresAt: "2999-01-01" }], "deploy", { now: NOW }).allowed, false);
  assert.equal(S.checkAuthority([{ scope: "investigate", expiresAt: "2999-01-01" }], "investigate", { now: NOW }).allowed, false);
  const g = S.grantAuthority("investigate", { owner: true, now: NOW, readinessEvidence: "restore test passed twice" });
  assert.equal(S.checkAuthority([g], "investigate", { now: "garbage" }).allowed, false);
  const revoked = S.revokeAuthority(g, { owner: true, now: NOW });
  assert.equal(S.checkAuthority([g, revoked], "investigate", { now: NOW }).allowed, false);
  assert.throws(() => S.grantAuthority("investigate", { owner: true, now: NOW,
    expiresAt: "9999-01-01", readinessEvidence: "restore test passed twice" }), /90 days/);
});
test("auditor regressions: multi-incident suspension, fabricated close refused", () => {
  const g = S.grantAuthority("monitor", { owner: true, now: NOW, readinessEvidence: "health checks passing now" });
  const d1 = S.declareIncident({ summary: "first corruption incident here", evidence: {} }, [g], { now: NOW });
  const d2 = S.declareIncident({ summary: "second unrelated incident here", evidence: {} }, d1.grants, { now: NOW });
  const closed2 = S.closeIncident(d2.incident, { correctiveAction: "fixed second incident fully", recurrenceTestPassed: true }, d2.grants, { owner: true, now: NOW });
  assert.equal(S.checkAuthority(closed2.grants, "monitor", { now: NOW }).allowed, false); // incident 1 still contained
  assert.throws(() => S.closeIncident({ id: d1.incident.id },
    { correctiveAction: "fabricated close attempt here", recurrenceTestPassed: true },
    closed2.grants, { owner: true }), /invalid or not contained/);
});
test("auditor regressions: corruption empty manifest, secret names, getter TOCTOU, Date store", () => {
  assert.equal(S.detectCorruption(stores(), {}).ok, false);
  assert.equal(S.detectCorruption(stores(), null).ok, false);
  for (const k of ["token", "refresh_token", "bearer", "authorization", "cookie", "session", "credentials", "pwd", "seed", "api key"])
    assert.throws(() => S.createBackup({ x: [{ [k]: "v" }] }), /secret-like/, k);
  let calls = 0; const evil = {};
  Object.defineProperty(evil, "native", { enumerable: true,
    get() { calls++; return calls < 3 ? [{ id: "a" }] : [{ api_key: "SMUGGLED" }]; } });
  const snap = S.createBackup(evil, { now: NOW }); // snapshot-first: scanned bytes == stored bytes
  assert.equal(JSON.stringify(snap).includes("SMUGGLED"), false);
  assert.equal(S.verifyBackup(snap).ok, true);
  assert.equal(S.verifyBackup(S.createBackup({ x: new Date(NOW) }, { now: NOW })).ok, true);
});
test("auditor regressions: self-criticism confidence bounds, future evidence, omissions", () => {
  assert.throws(() => S.selfCriticize({ confidence: -0.5 }, { now: NOW }), /\[0,1\]/);
  assert.throws(() => S.selfCriticize({ confidence: 5 }, { now: NOW }), /\[0,1\]/);
  const future = S.selfCriticize({ confidence: 0.9, counterEvidenceSearched: true,
    counterEvidence: [], assumptions: ["a"], evidenceAsOf: "2999-01-01",
    independentRoots: 3, trainingCaseIds: [], evaluationCaseIds: [] }, { now: NOW });
  assert.ok(future.downgradeSteps >= 2 && future.confidenceAfter < 0.9);
  const omitted = S.selfCriticize({ confidence: 0.9, counterEvidenceSearched: true,
    counterEvidence: [], assumptions: ["a"], evidenceAsOf: NOW }, { now: NOW });
  assert.ok(omitted.downgradeSteps >= 2);
  assert.throws(() => S.selfCriticize({ confidence: 0.5 }, { now: NOW, maxEvidenceAgeDays: NaN }), /finite/);
});


test("AVX-06/G-05: backup refuses common credential-shaped values in ordinary fields without echoing values", () => {
  const fixtures = [
    ["meetingNotes", "ghp_" + "A".repeat(36)],
    ["supportText", "github_pat_" + "B".repeat(35)],
    ["importDetails", "AKIAIOSFODNN7EXAMPLE"],
    ["docsText", "AIza" + "C".repeat(35)],
    ["chatTranscript", "xoxb-" + "1234567890-abcdefghijklmnop"],
    ["deploymentMemo", "sk_live_" + "D".repeat(24)],
    ["encodedValue", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0." + "E".repeat(24)],
    ["keyMaterial", "-----BEGIN RSA PRIVATE KEY-----\\nsynthetic test bytes"]
  ];
  for (const [field, value] of fixtures) {
    assert.throws(() => S.createBackup({ notes: [{ [field]: value }] }, { now: NOW }),
      error => {
        assert.match(error.message, /secret-like|credential-shaped/i);
        assert.ok(error.message.includes(field), "diagnostic should name the field path");
        assert.equal(error.message.includes(value), false,
          "diagnostic must never echo the credential-shaped value");
        return true;
      });
  }
});

test("AVX-06/G-05: ordinary prose with credential terminology is not automatically blocked", () => {
  const backup = S.createBackup({
    notes: [{
      title: "Credential-handling design discussion",
      body: "The API key is stored outside this report. Token formats and JWT parsing are discussed conceptually."
    }]
  }, { now: NOW });
  assert.equal(S.verifyBackup(backup).ok, true);
});

test("AVX-06/G-05: backup verification reports credential-shaped content without exposing it", () => {
  const backup = S.createBackup({ notes: [{ body: "ordinary note" }] }, { now: NOW });
  const synthetic = "ghp_" + "F".repeat(36);
  backup.stores.notes[0].body = synthetic;
  const result = S.verifyBackup(backup);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /credential-shaped|secret-like/i);
  assert.equal(result.problems.join(" ").includes(synthetic), false);
});
