"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const tr = require("../site/assets/three-role.js");
const ce = require("../site/assets/competitive-engine.js");

/* B11: persistent three-role pipeline. Mechanism only — these tests
   prove serialize/restore integrity, refusal of tampered/wrong-kind/
   oversized stores, no re-seal or alteration after restore, reveal
   rules after restore, and that the same-model conditional cap is
   preserved (recomputed, never stored). They do not prove role
   independence or learning, and the hash is unkeyed: the documented
   rollback limit is tested as a limit, not hidden. */

function ev(passage, stance, root) {
  return { passage, source: root, url: "https://" + root + "/a",
    retrievedAt: "2026-12-27T00:00:00Z", locator: "p1", stance, root,
    passageHash: ce.sha256Hex(passage) };
}
function artifact() {
  return { claim: "The reservoir level rose in December 2026",
    counterSearch: "searched for falling-level reports",
    evidence: [ev("Gauge records show the reservoir level rose in December.", "supporting", "gauge.example"),
               ev("A regional report says levels fell at one inlet.", "contradicting", "news.example")] };
}
const actors = (fam) => ({
  discoverer: { id: "d1", modelFamily: fam || "fam-a" },
  investigator: { id: "i1", modelFamily: fam || "fam-b" },
  verifier: { id: "v1", modelFamily: fam || "fam-c" } });
const out = (v) => ({ verdict: v || "supported", confidence: 0.7, rationale: "r" });
function midPipeline(fam) { // discoverer + investigator sealed
  const p = tr.createPipeline(actors(fam));
  p.discover(artifact(), out());
  p.investigate(out());
  return p;
}
function fullPipeline(fam) {
  const p = midPipeline(fam);
  p.verify(out());
  return p;
}

/* Attacker model: hash formulas are public (unkeyed), so tests
   include editors who recompute the outer integrity hash after
   editing. Refusal must come from the cross-checks (stage seals,
   artifact hash, recomputed checks, actor agreement, stage prefix),
   not from hoping the editor cannot hash. */
function resign(env) {
  delete env.integrityHash;
  env.integrityHash = ce.sha256Hex(
    tr.VERSION + ":pipeline:" + tr.canonical(env));
  return JSON.stringify(env);
}
function tamper(serialized, mutate, resignOuter) {
  const env = JSON.parse(serialized);
  mutate(env);
  return resignOuter ? resign(env) : JSON.stringify(env);
}

test("round-trip mid-pipeline: sealed stages survive reload, then verify + reveal", () => {
  const p = midPipeline();
  const serialized = p.serialize();
  assert.strictEqual(typeof serialized, "string");
  assert.strictEqual(p.serialize(), serialized, "serialize is deterministic");
  const env = JSON.parse(serialized);
  assert.strictEqual(env.kind, "apexvoidx-three-role-pipeline");
  assert.strictEqual(env.version, tr.VERSION);
  assert.match(env.integrityHash, /^[0-9a-f]{64}$/);
  assert.deepStrictEqual(Object.keys(env.stages).sort(),
    ["discoverer", "investigator"]);
  // The cap is recomputed from actors, never stored as a liftable flag.
  assert.ok(!("conditional" in env) && !("independent" in env) &&
    !("sameModel" in env));

  const p2 = tr.restorePipeline(serialized);
  assert.strictEqual(p2.serialize(), serialized, "byte-stable round-trip");
  // Blindness survives restore: verifier packet has no conclusions/ids.
  const packet = p2.packetFor("verifier");
  const s = JSON.stringify(packet);
  assert.ok(!s.includes("d1") && !s.includes("i1") &&
    !s.includes("confidence") && !s.includes("verdict"));
  assert.throws(() => p2.reveal(), /cannot reveal before sealing: verifier/);
  p2.verify(out());
  const r = p2.reveal();
  assert.strictEqual(r.verdict, "supported");
  assert.strictEqual(r.independent, true);
  assert.strictEqual(r.conditional, false);
  assert.strictEqual(r.abstain, false);
  // Fully sealed state round-trips and reveals identically.
  const p3 = tr.restorePipeline(p2.serialize());
  assert.strictEqual(p3.serialize(), p2.serialize());
  assert.deepStrictEqual(p3.reveal(), r);
  // createPipeline({serialized}) is the same restore path.
  const p4 = tr.createPipeline({ serialized });
  assert.strictEqual(p4.serialize(), serialized);
});

test("round-trip fresh and discoverer-only pipelines stay live", () => {
  const fresh = tr.createPipeline(actors());
  const restoredFresh = tr.restorePipeline(fresh.serialize());
  assert.strictEqual(restoredFresh.serialize(), fresh.serialize());
  restoredFresh.discover(artifact(), out());
  restoredFresh.investigate(out());
  restoredFresh.verify(out());
  assert.strictEqual(restoredFresh.reveal().verdict, "supported");

  const p = tr.createPipeline(actors());
  p.discover(artifact(), out());
  const p2 = tr.restorePipeline(p.serialize());
  assert.throws(() => p2.verify(out()), /before investigator/);
  p2.investigate(out()); p2.verify(out());
  assert.strictEqual(p2.reveal().verdict, "supported");
});

test("deserialize: untouched pipeline only, atomic, count returned", () => {
  const serialized = midPipeline().serialize();
  const target = tr.createPipeline(actors("other-family"));
  assert.strictEqual(target.deserialize(serialized), 2);
  assert.strictEqual(target.serialize(), serialized,
    "actors adopted from the store, not the placeholder pipeline");
  assert.throws(() => target.deserialize(serialized),
    /only into an untouched pipeline/);
  // A refused store leaves the receiving pipeline untouched and usable.
  const target2 = tr.createPipeline(actors());
  const bad = tamper(serialized, env => {
    env.stages.investigator.verdict = "contradicted";
  });
  assert.throws(() => target2.deserialize(bad),
    /persisted pipeline refused/);
  assert.strictEqual(target2.deserialize(serialized), 2);
  // Tampered store at construction: no pipeline is handed back.
  assert.throws(() => tr.restorePipeline(bad), /persisted pipeline refused/);
  assert.throws(() => tr.createPipeline({ serialized: bad }),
    /persisted pipeline refused/);
  // Ambiguous or misspelled options cannot silently start fresh.
  assert.throws(() => tr.createPipeline(
    Object.assign(actors(), { serialized })), /either actors or serialized/);
  assert.throws(() => tr.createPipeline({ serialised: serialized }),
    /unrecognised field/);
});

test("re-seal and alteration are refused after restore", () => {
  const p2 = tr.restorePipeline(midPipeline().serialize());
  assert.throws(() => p2.discover(artifact(), out()),
    /artifact already discovered/);
  assert.throws(() => p2.investigate(out()), /already sealed/);
  p2.verify(out());
  assert.throws(() => p2.verify(out()), /already sealed/);
  const r = p2.reveal();
  // Sealed records are frozen; the reveal map is a copy.
  assert.ok(Object.isFrozen(r.stages.discoverer));
  assert.throws(() => { r.stages.discoverer.verdict = "contradicted"; },
    TypeError);
  delete r.stages.verifier;
  r.checks.pass = false;
  const r2 = p2.reveal();
  assert.strictEqual(r2.verdict, "supported");
  assert.ok(r2.stages.verifier);
  assert.strictEqual(r2.checks.pass, true);
  // Mutating the caller's artifact after discover cannot move a seal.
  const art = artifact();
  const p = tr.createPipeline(actors());
  p.discover(art, out());
  art.evidence[0].passage = "Gauge records show something else entirely now.";
  art.claim = "A completely different claim altogether";
  const p3 = tr.restorePipeline(p.serialize());
  p3.investigate(out()); p3.verify(out());
  assert.strictEqual(p3.reveal().verdict, "supported");
  assert.match(p3.packetFor("verifier").claim, /reservoir level rose/);
});

test("reveal rules preserved after restore: disagreement and bad checks abstain", () => {
  const p = tr.createPipeline(actors());
  p.discover(artifact(), out());
  const p2 = tr.restorePipeline(p.serialize());
  p2.investigate(out("contradicted")); p2.verify(out());
  const r = p2.reveal();
  assert.strictEqual(r.verdict, "abstain");
  assert.ok(r.reasons.includes("role-disagreement"));

  const bad = artifact(); bad.evidence[0].passageHash = "0".repeat(64);
  const q = tr.createPipeline(actors());
  q.discover(bad, out()); q.investigate(out());
  const q2 = tr.restorePipeline(q.serialize());
  q2.verify(out());
  const qr = q2.reveal();
  assert.strictEqual(qr.verdict, "abstain");
  assert.ok(qr.reasons.some(x => x.startsWith("deterministic-checks-failed")));
  // Uncertain verdict still abstains after a full round-trip.
  const u = tr.createPipeline(actors());
  u.discover(artifact(), out("uncertain"));
  u.investigate(out("uncertain")); u.verify(out("uncertain"));
  const ur = tr.restorePipeline(u.serialize()).reveal();
  assert.strictEqual(ur.verdict, "abstain");
  assert.ok(ur.reasons.includes("uncertain-verdict"));
});

test("same-model conditional cap preserved across restore, cannot be edited away", () => {
  const p2 = tr.restorePipeline(midPipeline("same-family").serialize());
  p2.verify(out());
  const r = p2.reveal();
  assert.strictEqual(r.verdict, "supported");
  assert.strictEqual(r.independent, false);
  assert.strictEqual(r.conditional, true);
  assert.match(r.disclosure, /not independent corroboration/);
  assert.ok(r.reasons.includes("same-model-roles-not-independent"));
  // Relabelling families as distinct, outer hash recomputed: the
  // sealed stages still carry the original family, so actor/stage
  // agreement refuses it. Editing the stages too breaks their seals.
  const serialized = fullPipeline("same-family").serialize();
  assert.throws(() => tr.restorePipeline(tamper(serialized, env => {
    env.actors.investigator.modelFamily = "fam-b";
    env.actors.verifier.modelFamily = "fam-c";
  }, true)), /actor does not match/);
  assert.throws(() => tr.restorePipeline(tamper(serialized, env => {
    env.actors.investigator.modelFamily = "fam-b";
    env.stages.investigator.modelFamily = "fam-b";
    env.actors.verifier.modelFamily = "fam-c";
    env.stages.verifier.modelFamily = "fam-c";
  }, true)), /seal broken/);
});

test("naive tampering is refused whole (integrity hash mismatch)", () => {
  const serialized = fullPipeline().serialize();
  const mutations = [
    ["flip a sealed verdict", env => {
      env.stages.verifier.verdict = "contradicted"; }],
    ["raise sealed confidence", env => {
      env.stages.discoverer.confidence = 0.99; }],
    ["rewrite the claim", env => {
      env.artifact.claim = "The reservoir level fell in December 2026"; }],
    ["swap evidence passage", env => {
      env.artifact.evidence[0].passage =
        "Gauge records show the reservoir level fell in December."; }],
    ["delete the verifier stage to re-seal", env => {
      delete env.stages.verifier; }],
    ["delete all stages", env => { env.stages = {}; }],
    ["change an actor family", env => {
      env.actors.verifier.modelFamily = "fam-z"; }],
    ["flip checks to passing", env => { env.checks.pass = false; }],
    // Smuggled fields are refused by exact-schema validation, which
    // runs before the integrity check; either way, refused whole.
    ["smuggle a field", env => { env.note = "trust me"; },
      /unrecognised field 'note'/],
    ["smuggle a stage field", env => {
      env.stages.verifier.independent = true; }]
  ];
  for (const [name, mutate, pattern] of mutations)
    assert.throws(() => tr.restorePipeline(tamper(serialized, mutate)),
      pattern || /persisted pipeline refused: integrity hash mismatch/,
      name);
});

test("recomputing the outer hash does not save an edited store", () => {
  const serialized = fullPipeline().serialize();
  const cases = [
    ["flipped verdict breaks the stage seal", env => {
      env.stages.verifier.verdict = "contradicted";
    }, /verifier seal broken/],
    ["edited rationale breaks the stage seal", env => {
      env.stages.investigator.rationale = "rewritten after the fact";
    }, /investigator seal broken/],
    ["edited claim breaks the artifact hash", env => {
      env.artifact.claim = "The reservoir level fell in December 2026";
    }, /artifact hash mismatch/],
    ["edited evidence breaks the artifact hash", env => {
      env.artifact.evidence[1].stance = "supporting";
    }, /artifact hash mismatch/],
    ["edited checks fail recomputation", env => {
      env.checks.independentRoots = 9;
    }, /checks do not match/],
    ["actor id swap breaks actor/stage agreement", env => {
      env.actors.verifier.id = "someone-else";
    }, /actor does not match/],
    ["one actor in two roles", env => {
      env.actors.verifier.id = env.actors.discoverer.id;
    }, /role separation/],
    ["unknown envelope field", env => { env.extra = 1; },
      /unrecognised field/],
    ["unknown stage field", env => { env.stages.verifier.extra = 1; },
      /unrecognised field/],
    ["unknown actor field", env => { env.actors.verifier.extra = 1; },
      /unrecognised field/],
    ["missing stage field", env => { delete env.stages.verifier.seal; },
      /missing field 'seal'/],
    ["stage role relabelled", env => {
      env.stages.verifier.role = "investigator";
    }, /carries role/],
    ["confidence out of range", env => {
      env.stages.verifier.confidence = 2;
    }, /confidence must be in/],
    ["unknown verdict", env => { env.stages.verifier.verdict = "proven"; },
      /not a known verdict/]
  ];
  for (const [name, mutate, pattern] of cases)
    assert.throws(() => tr.restorePipeline(tamper(serialized, mutate, true)),
      pattern, name);

  // Non-prefix stages: verifier sealed with investigator deleted, or
  // investigator sealed with discoverer deleted (re-seal laundering).
  assert.throws(() => tr.restorePipeline(tamper(serialized, env => {
    delete env.stages.investigator;
  }, true)), /not a sealed prefix/);
  assert.throws(() => tr.restorePipeline(tamper(serialized, env => {
    delete env.stages.discoverer;
  }, true)), /not a sealed prefix/);
  // Stages without an artifact, and artifactHash/checks without one.
  assert.throws(() => tr.restorePipeline(tamper(serialized, env => {
    env.artifact = null; env.artifactHash = null; env.checks = null;
  }, true)), /not sealed against the persisted artifact/);
  const fresh = tr.createPipeline(actors()).serialize();
  assert.throws(() => tr.restorePipeline(tamper(fresh, env => {
    env.checks = { pass: true, failures: [], warnings: [],
      independentRoots: 2 };
  }, true)), /artifactHash\/checks but no artifact/);
});

test("corrupt, wrong-kind and oversized stores are refused, never partially loaded", () => {
  const serialized = fullPipeline().serialize();
  for (const bad of ["", "not json", "[]", "{}", "null", "42",
      serialized.slice(0, serialized.length - 20)])
    assert.throws(() => tr.restorePipeline(bad),
      /persisted pipeline refused/, JSON.stringify(bad).slice(0, 40));
  for (const bad of [null, 42, {}, []])
    assert.throws(() => tr.restorePipeline(bad),
      /persisted pipeline refused/);
  assert.throws(() => tr.restorePipeline(tamper(serialized, env => {
    env.kind = "apexvoidx-learning-experiment-store";
  }, true)), /wrong kind\/version/);
  assert.throws(() => tr.restorePipeline(tamper(serialized, env => {
    env.version = "three-role-v999";
  }, true)), /wrong kind\/version/);
  assert.throws(() => tr.restorePipeline(tamper(serialized, env => {
    delete env.integrityHash;
  })), /missing field 'integrityHash'/);
  assert.throws(() => tr.restorePipeline(
    "x".repeat(tr.MAX_SERIALIZED_CHARS + 1)),
    /persisted pipeline refused: serialized pipeline exceeds the size limit/);
  // Oversized evidence list, outer hash recomputed.
  assert.throws(() => tr.restorePipeline(tamper(serialized, env => {
    env.artifact.evidence = Array.from({ length: 1001 },
      () => env.artifact.evidence[0]);
  }, true)), /evidence list is out of range/);
});

test("documented limit: rollback to an earlier snapshot needs an anchor", () => {
  /* The integrity hash is unkeyed and this module keeps no external
     anchor, so reloading the pre-verifier bytes presents an
     unsealed verifier again. That is exactly why the header
     requires anchoring the hashes somewhere auditable before later
     stages seal; this test pins the limit so it cannot be
     overclaimed. No-re-seal holds for reloads of the latest store. */
  const p = midPipeline();
  const preVerifier = p.serialize();
  p.verify(out("contradicted"));
  assert.strictEqual(p.reveal().verdict, "abstain");
  const rolledBack = tr.restorePipeline(preVerifier);
  rolledBack.verify(out());
  assert.strictEqual(rolledBack.reveal().verdict, "supported");
});

test("mechanism only: no storage, network, AI or publication surface", () => {
  const src = fs.readFileSync(
    __dirname + "/../site/assets/three-role.js", "utf8");
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|localStorage|openai|anthropic/i
    .test(src));
  assert.match(src, /integrity hash is unkeyed/);
  assert.deepStrictEqual(Object.keys(tr).sort(),
    ["MAX_SERIALIZED_CHARS", "ROLES", "VERDICTS", "VERSION",
     "auditErrorRate", "auditSample", "blindPacket", "canonical",
     "createPipeline", "decorrelation", "deterministicChecks",
     "kappa", "restorePipeline", "seal"]);
  const p = tr.createPipeline(actors());
  assert.deepStrictEqual(Object.keys(p).sort(),
    ["deserialize", "discover", "investigate", "packetFor",
     "reveal", "serialize", "verify"]);
});
