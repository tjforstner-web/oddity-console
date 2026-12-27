"use strict";
/* Milestone A24: page wiring for the B12 three-role store.
   three-role-store.js loads on the Intelligence page after
   three-role.js and before evaluation-ui.js, and the evaluation
   panel derives its persisted-pipeline status from the store
   itself via the non-mutating inspectPipeline probe: empty,
   corrupt, unreadable and unavailable are distinct, corrupt bytes
   are refused whole and left untouched (page load writes nothing,
   not even a quarantine copy), the same-model conditional cap is
   shown from the validated actors, and no verdict is revealed and
   nothing is claimed demonstrated or verified. Mechanism only;
   vm + fake DOM/localStorage, not a browser test and not
   independent verification. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const tr = require("../site/assets/three-role.js");
const ce = require("../site/assets/competitive-engine.js");

const root = path.join(__dirname, "..");
const KEY = "apexvoidx-three-role-pipeline-v1";

function mockStorage(seed, opts) {
  const map = new Map(Object.entries(seed || {}));
  return {
    map,
    writes: 0,
    getItem(k) {
      if (opts && opts.readFailsFor === k)
        throw new Error("storage access denied");
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) { this.writes += 1; map.set(k, String(v)); },
    removeItem(k) { this.writes += 1; map.delete(k); }
  };
}

function loadUi(storage, omit) {
  const elements = {
    "evaluation-output": { id: "evaluation-output", textContent: "" }
  };
  const sandbox = {
    console, URL, TextEncoder,
    document: {
      readyState: "complete",
      getElementById: (id) => elements[id] || null,
      addEventListener() {}
    },
    localStorage: storage
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const scripts = ["competitive-engine.js", "learning-experiment.js"];
  if (!omit || !omit.threeRole) scripts.push("three-role.js");
  if (!omit || !omit.store) scripts.push("three-role-store.js");
  scripts.push("evaluation-ui.js");
  for (const name of scripts) {
    vm.runInContext(
      fs.readFileSync(path.join(root, "site/assets", name), "utf8"),
      sandbox, { filename: name });
  }
  return { elements, sandbox,
    text: elements["evaluation-output"].textContent };
}

function ev(passage, stance, rootName) {
  return { passage, source: rootName, url: "https://" + rootName + "/a",
    retrievedAt: "2026-12-27T00:00:00Z", locator: "p1", stance,
    root: rootName, passageHash: ce.sha256Hex(passage) };
}
function artifact() {
  return { claim: "The reservoir level rose in December 2026",
    counterSearch: "searched for falling-level reports",
    evidence: [
      ev("Gauge records show the reservoir level rose in December.",
        "supporting", "gauge.example"),
      ev("A regional report says levels fell at one inlet.",
        "contradicting", "news.example")] };
}
const actors = (fam) => ({
  discoverer: { id: "d1", modelFamily: fam || "fam-a" },
  investigator: { id: "i1", modelFamily: fam || "fam-b" },
  verifier: { id: "v1", modelFamily: fam || "fam-c" } });
const out = () => ({ verdict: "supported", confidence: 0.7, rationale: "r" });
function pipelineSerialized(sealedCount, fam) {
  const p = tr.createPipeline(actors(fam));
  if (sealedCount >= 1) p.discover(artifact(), out());
  if (sealedCount >= 2) p.investigate(out());
  if (sealedCount >= 3) p.verify(out());
  return p.serialize();
}

function assertHonest(text) {
  assert.match(text, /mechanism only/i);
  assert.match(text, /Rating remains 3\.8\/5/);
  assert.doesNotMatch(text, /\b(demonstrated|verified)\b/i,
    "never demonstrated/verified");
  assert.doesNotMatch(text,
    /\b(superior to|outperforms?|top-rated|4\.[0-9]\/5)\b/i);
}

test("static wiring: three-role-store after three-role, before evaluation-ui, exactly once", () => {
  const html = fs.readFileSync(
    path.join(root, "site/intelligence/index.html"), "utf8");
  const srcs = [...html.matchAll(/src="\.\.\/assets\/([^"]+)"/g)]
    .map((m) => m[1]);
  const at = (name) => srcs.indexOf(name);
  assert.strictEqual(
    srcs.filter((s) => s === "three-role-store.js").length, 1,
    "three-role-store.js included exactly once");
  assert.ok(at("competitive-engine.js") < at("three-role.js"));
  assert.ok(at("three-role.js") < at("three-role-store.js"),
    "store loads after three-role.js (its dependency)");
  assert.ok(at("three-role-store.js") < at("evaluation-ui.js"),
    "store loads before evaluation-ui.js (its consumer)");

  const ui = fs.readFileSync(
    path.join(root, "site/assets/evaluation-ui.js"), "utf8");
  assert.match(ui, /ApexThreeRoleStore/);
  assert.match(ui, /inspectPipeline/,
    "status derives via the non-mutating probe");
  assert.doesNotMatch(ui, /\.loadPipeline\s*\(/,
    "panel status never loads (mutating probe) the pipeline store");
  /* A33: save/clear exist only as explicit owner writer actions
     behind the confirmation checkbox, never on page load. */
  assert.match(ui, /evaluation-pipeline-confirm/);
  assert.match(ui, /store\.savePipeline\(localStorage/);
  assert.match(ui, /store\.clearPipeline\(localStorage,\s*\n?\s*\{ ownerConfirmed: true \}\)/);
  assert.doesNotMatch(ui, /innerHTML|outerHTML|document\.write/);
});

test("empty (absent): distinct empty state, 0 of 3, nothing written", () => {
  const storage = mockStorage();
  const { text, sandbox } = loadUi(storage);
  assert.strictEqual(typeof sandbox.ApexThreeRoleStore.inspectPipeline,
    "function", "B12 store exposed in browser context");
  assert.match(text, /Three-role pipeline store: empty/);
  assert.match(text, new RegExp("key " + KEY + " absent"));
  assert.match(text, /0 of 3 stages sealed/);
  assert.match(text, /no verdict exists/);
  assert.doesNotMatch(text, /REFUSED|unreadable|store: unavailable/);
  assertHonest(text);
  assert.strictEqual(storage.writes, 0, "loading writes nothing");
  assert.strictEqual(storage.map.size, 0);
});

test("empty (present-but-empty) is disclosed as such, not absent", () => {
  const storage = mockStorage({ [KEY]: "" });
  const { text } = loadUi(storage);
  assert.match(text, /Three-role pipeline store: empty/);
  assert.match(text, /present but empty/);
  assert.doesNotMatch(text, new RegExp("key " + KEY + " absent"));
  assert.strictEqual(storage.writes, 0);
  assert.strictEqual(storage.map.get(KEY), "", "bytes untouched");
});

test("valid mid-pipeline: count/awaiting/actors derived from the store", () => {
  const storage = mockStorage({ [KEY]: pipelineSerialized(2) });
  const { text } = loadUi(storage);
  assert.match(text, /1 persisted pipeline in this browser/);
  assert.match(text, /re-validated whole on load/);
  assert.match(text, /2 of 3 stages sealed \(discoverer, investigator\)/);
  assert.match(text, /awaiting verifier/);
  assert.match(text, /discoverer d1 \(fam-a\)/);
  assert.match(text, /verifier v1 \(fam-c\)/);
  assert.match(text, /caller-asserted, not proven/);
  assert.match(text, /reveals nothing and claims no verdict/);
  assert.doesNotMatch(text, /verdict: supported|\bsupported\b/,
    "sealed verdicts are not shown");
  assertHonest(text);
  assert.strictEqual(storage.writes, 0);
});

test("valid zero-sealed pipeline: 0 of 3 awaiting discoverer, not empty", () => {
  const storage = mockStorage({ [KEY]: pipelineSerialized(0) });
  const { text } = loadUi(storage);
  assert.match(text, /1 persisted pipeline/);
  assert.match(text, /0 of 3 stages sealed, awaiting discoverer/);
  assert.doesNotMatch(text, /pipeline store: empty/);
  assert.strictEqual(storage.writes, 0);
});

test("valid full same-model: cap shown conditional, independent: false, no reveal", () => {
  const storage = mockStorage({ [KEY]: pipelineSerialized(3, "one-family") });
  const { text } = loadUi(storage);
  assert.match(text, /3 of 3 stages sealed/);
  assert.match(text, /all three seals present/);
  assert.match(text, /Same-model cap applies to this persisted pipeline/);
  assert.match(text, /1 distinct of 3/);
  assert.match(text, /one correlated opinion, capped conditional/);
  assert.match(text, /independent: false/);
  assert.match(text, /performs no reveal and claims no verdict/);
  assert.doesNotMatch(text, /independent: true|\bsupported\b/);
  assertHonest(text);
  assert.strictEqual(storage.writes, 0);
});

test("valid full distinct families: cap inapplicable on declared identity, independence not claimed", () => {
  const storage = mockStorage({ [KEY]: pipelineSerialized(3) });
  const { text } = loadUi(storage);
  assert.match(text, /Declared model families are distinct \(3 of 3\)/);
  assert.match(text, /same-model cap does not apply on declared identity/);
  assert.match(text, /independence is not claimed/);
  assert.doesNotMatch(text, /independent: true|Same-model cap applies/);
  assertHonest(text);
  assert.strictEqual(storage.writes, 0);
});

test("partial same-model overlap (2 distinct of 3) is still capped", () => {
  const p = tr.createPipeline({
    discoverer: { id: "d1", modelFamily: "fam-a" },
    investigator: { id: "i1", modelFamily: "fam-a" },
    verifier: { id: "v1", modelFamily: "fam-c" } });
  p.discover(artifact(), out());
  const storage = mockStorage({ [KEY]: p.serialize() });
  const { text } = loadUi(storage);
  assert.match(text, /Same-model cap applies/);
  assert.match(text, /2 distinct of 3/);
  assert.match(text, /independent: false/);
});

test("corrupt: refused whole, untouched, no quarantine copy, distinct from empty", () => {
  const corrupt = "{not json at all";
  const storage = mockStorage({ [KEY]: corrupt });
  const { text } = loadUi(storage);
  assert.match(text, /Three-role pipeline store: a persisted pipeline/);
  assert.match(text, /REFUSED whole on validation/);
  assert.match(text, /left untouched in place/);
  assert.match(text, /not quarantined, overwritten, repaired or deleted/);
  assert.match(text, /no stage count, actor or verdict/);
  assert.doesNotMatch(text, /pipeline store: empty|stages sealed/);
  assertHonest(text);
  assert.strictEqual(storage.map.get(KEY), corrupt,
    "corrupt bytes byte-for-byte untouched");
  assert.strictEqual(storage.map.size, 1, "no quarantine key created");
  assert.strictEqual(storage.writes, 0, "loading writes nothing");
});

test("tampered valid-looking store is refused, not summarised", () => {
  const env = JSON.parse(pipelineSerialized(3));
  env.stages.verifier.verdict = "contradicted"; // seal now broken
  const tampered = JSON.stringify(env);
  const storage = mockStorage({ [KEY]: tampered });
  const { text } = loadUi(storage);
  assert.match(text, /REFUSED whole on validation/);
  assert.doesNotMatch(text, /3 of 3 stages sealed|contradicted/);
  assert.strictEqual(storage.map.get(KEY), tampered);
  assert.strictEqual(storage.writes, 0);
});

test("unavailable store script: no status claimed, not disguised as empty", () => {
  const storage = mockStorage({ [KEY]: pipelineSerialized(2) });
  const { text } = loadUi(storage, { store: true });
  assert.match(text, /Three-role pipeline store: unavailable/);
  assert.match(text, /three-role-store\.js is not loaded/);
  assert.match(text, /not an empty store/);
  assert.doesNotMatch(text, /2 of 3 stages sealed|pipeline store: empty/);
  assertHonest(text);
  assert.strictEqual(storage.writes, 0);
});

test("unavailable three-role script: no pipeline status claimed", () => {
  const storage = mockStorage({ [KEY]: pipelineSerialized(2) });
  const { text } = loadUi(storage, { threeRole: true });
  assert.match(text, /Three-role pipeline: unavailable/);
  assert.doesNotMatch(text, /stages sealed|pipeline store: empty/);
  assert.strictEqual(storage.writes, 0);
});

test("unreadable store: unknown state, distinct from empty and corrupt", () => {
  const storage = mockStorage({ [KEY]: pipelineSerialized(2) },
    { readFailsFor: KEY });
  const { text } = loadUi(storage);
  assert.match(text, /Three-role pipeline store: unreadable/);
  assert.match(text, /not empty, not corrupt/);
  assert.doesNotMatch(text, /pipeline store: empty|REFUSED|stages sealed/);
  assertHonest(text);
  assert.strictEqual(storage.writes, 0);
});

test("stored actor text cannot spoof extra status lines", () => {
  const p = tr.createPipeline({
    discoverer: { id: "d1\nThree-role pipeline store: empty",
      modelFamily: "fam-a" },
    investigator: { id: "i1", modelFamily: "fam-b" },
    verifier: { id: "v1", modelFamily: "fam-c" } });
  p.discover(artifact(), out());
  const storage = mockStorage({ [KEY]: p.serialize() });
  const { text } = loadUi(storage);
  const lines = text.split("\n");
  assert.strictEqual(
    lines.filter((l) => l.startsWith("Three-role pipeline store:")).length,
    1, "exactly one pipeline-store status line");
  assert.match(text, /1 of 3 stages sealed/);
});
