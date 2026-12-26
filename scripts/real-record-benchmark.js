#!/usr/bin/env node
"use strict";
/*
 * Blind real-record benchmark for the competitive engine.
 *
 * Protocol:
 *   1. Load ONLY tests/real-record-benchmark.cases.json (no labels in it;
 *      asserted recursively).
 *   2. Compute engine predictions, hash-lock them (sha256 printed).
 *   3. Only then load tests/real-record-benchmark.labels.sealed.json and score.
 *
 * Controls: fixed p=0.5 for every case, and a deterministic sham whose
 * probability is a hash of the case id (label- and order-independent).
 *
 * Honesty limits (also printed with results):
 *   - Evidence passages are operator-written paraphrases with operator-coded
 *     stance/quality. Stance often encodes the known resolution, so a high
 *     score shows evidence aggregation given coded evidence. It does NOT
 *     show autonomous discovery, reading comprehension, blind forecasting,
 *     real-world claim accuracy, or superiority over any other system.
 *   - Cases are operator-selected, balanced by construction, myth-heavy on
 *     the false side. Claim style may leak the label.
 *   - Label separation is procedural, not cryptographic blinding against
 *     the operator who authored both files.
 *   - n is small; the sham is a single deterministic draw, so beating it
 *     once is weak evidence. Bootstrap intervals are reported.
 *   - No cohort cases are used, nothing is tuned on this set, and no
 *     cohort/rating claim may be derived from it.
 *
 * Usage: node scripts/real-record-benchmark.js [--json]
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const engine = require("../site/assets/competitive-engine.js");

const CASES_PATH = path.join(__dirname, "..", "tests", "real-record-benchmark.cases.json");
const LABELS_PATH = path.join(__dirname, "..", "tests", "real-record-benchmark.labels.sealed.json");
const FORBIDDEN_KEYS = new Set(["label", "outcome", "resolution", "truth", "answer"]);

function assertNoLabelKeys(value, trail) {
  if (Array.isArray(value)) { value.forEach((v, i) => assertNoLabelKeys(v, trail + "[" + i + "]")); return; }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(k.toLowerCase())) throw new Error("label-like key '" + k + "' in cases file at " + trail);
      assertNoLabelKeys(v, trail + "." + k);
    }
  }
}

function shamP(id) {
  const h = crypto.createHash("sha256").update("apexvoidx-sham:" + id).digest();
  return 0.02 + 0.96 * (h.readUInt32BE(0) / 4294967296);
}

function auc(rows, getP) {
  const pos = rows.filter(r => r.label === 1), neg = rows.filter(r => r.label === 0);
  if (!pos.length || !neg.length) return null;
  let wins = 0;
  for (const p of pos) for (const n of neg) wins += getP(p) > getP(n) ? 1 : getP(p) === getP(n) ? 0.5 : 0;
  return wins / (pos.length * neg.length);
}

function metrics(rows, getP) {
  const n = rows.length || 1;
  const clip = p => Math.min(0.999, Math.max(0.001, p));
  return {
    accuracy: rows.filter(r => (getP(r) >= 0.5 ? 1 : 0) === r.label).length / n,
    brier: rows.reduce((s, r) => s + Math.pow(getP(r) - r.label, 2), 0) / n,
    logLoss: rows.reduce((s, r) => { const p = clip(getP(r)); return s - (r.label ? Math.log(p) : Math.log(1 - p)); }, 0) / n,
    auc: auc(rows, getP)
  };
}

// Deterministic bootstrap (mulberry32, fixed seed) for engine-minus-fixed
// Brier difference; negative means engine Brier is lower (better).
function bootstrapBrierDiff(rows, iters) {
  let seed = 0xA9E5C0DE;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const diffs = [];
  for (let i = 0; i < iters; i++) {
    let d = 0;
    for (let j = 0; j < rows.length; j++) {
      const r = rows[Math.floor(rnd() * rows.length)];
      d += Math.pow(r.p - r.label, 2) - Math.pow(0.5 - r.label, 2);
    }
    diffs.push(d / rows.length);
  }
  diffs.sort((a, b) => a - b);
  return { ci95: [diffs[Math.floor(0.025 * iters)], diffs[Math.floor(0.975 * iters)]],
           fracEngineBetter: diffs.filter(d => d < 0).length / iters, iters };
}

function run() {
  // Phase 1: cases only. Labels file is not touched yet.
  const casesDoc = JSON.parse(fs.readFileSync(CASES_PATH, "utf8"));
  assertNoLabelKeys(casesDoc, "cases");
  const cases = casesDoc.cases;
  const ids = new Set();
  for (const c of cases) {
    if (!c.id || ids.has(c.id)) throw new Error("duplicate/missing case id: " + c.id);
    ids.add(c.id);
    if (!Array.isArray(c.evidence) || !c.evidence.length) throw new Error("case " + c.id + " has no evidence");
    for (const e of c.evidence) {
      if (!["supporting", "contradicting"].includes(e.stance)) throw new Error("bad stance in " + c.id);
      if (!e.text || !e.quality) throw new Error("evidence missing text/quality in " + c.id);
    }
  }
  const predictions = cases.map(c => {
    const a = engine.assess({ claim: c.claim, evidence: c.evidence.map(e => ({ ...e })) });
    return { id: c.id, p: a.probability, abstain: a.abstain, state: a.state,
             independentRoots: a.independentRoots, copiesCollapsed: a.copiesCollapsed };
  });
  const lockHash = crypto.createHash("sha256")
    .update(JSON.stringify(predictions.map(p => [p.id, p.p]))).digest("hex");

  // Phase 2: unseal labels and score.
  const labelsDoc = JSON.parse(fs.readFileSync(LABELS_PATH, "utf8"));
  const labelIds = Object.keys(labelsDoc.labels);
  if (labelIds.length !== cases.length || !labelIds.every(id => ids.has(id)))
    throw new Error("sealed labels do not match case ids exactly");
  const rows = predictions.map(p => ({ ...p, label: labelsDoc.labels[p.id].label ? 1 : 0, sham: shamP(p.id) }));
  const covered = rows.filter(r => !r.abstain);

  return {
    benchmark: "blind real-record (operator-coded evidence)",
    engineVersion: engine.VERSION,
    n: rows.length,
    positives: rows.filter(r => r.label === 1).length,
    negatives: rows.filter(r => r.label === 0).length,
    predictionLockSha256: lockHash,
    engine: { ...metrics(rows, r => r.p),
              coverage: covered.length / rows.length,
              abstentions: rows.length - covered.length,
              accuracyWhenNotAbstaining: covered.length
                ? covered.filter(r => (r.p >= 0.5 ? 1 : 0) === r.label).length / covered.length : null },
    fixed05: metrics(rows, () => 0.5),
    deterministicSham: metrics(rows, r => r.sham),
    bootstrapEngineMinusFixedBrier: bootstrapBrierDiff(rows, 10000),
    rows: rows.map(r => ({ id: r.id, label: r.label, p: r.p, sham: Number(r.sham.toFixed(4)),
                            abstain: r.abstain, state: r.state,
                            correct: (r.p >= 0.5 ? 1 : 0) === r.label })),
    interpretation: "Operator-coded evidence limitation: stance/quality were coded by an operator who knew these public resolutions, and cases were operator-selected (balanced, myth-heavy false side). A strong score demonstrates evidence aggregation given coded evidence only. It is not proof of autonomous discovery, blind forecasting, real-world claim accuracy, or superiority over other AI systems. No cohort cases used; nothing tuned on this set; no cohort or rating claim follows."
  };
}

if (require.main === module) {
  const result = run();
  if (process.argv.includes("--json")) { console.log(JSON.stringify(result, null, 2)); }
  else {
    const f = x => x === null ? "n/a" : Number(x).toFixed(4);
    console.log("Blind real-record benchmark — engine " + result.engineVersion);
    console.log("n=" + result.n + " (" + result.positives + " true / " + result.negatives + " false), prediction lock sha256=" + result.predictionLockSha256);
    for (const [name, m] of [["engine", result.engine], ["fixed 0.5", result.fixed05], ["deterministic sham", result.deterministicSham]])
      console.log(name.padEnd(20) + "accuracy=" + f(m.accuracy) + " brier=" + f(m.brier) + " logLoss=" + f(m.logLoss) + " auc=" + f(m.auc));
    console.log("engine coverage=" + f(result.engine.coverage) + " abstentions=" + result.engine.abstentions +
                " accuracyWhenNotAbstaining=" + f(result.engine.accuracyWhenNotAbstaining));
    const b = result.bootstrapEngineMinusFixedBrier;
    console.log("bootstrap engine-fixed Brier diff 95% CI [" + f(b.ci95[0]) + ", " + f(b.ci95[1]) + "], frac engine better=" + f(b.fracEngineBetter) + " (" + b.iters + " resamples)");
    console.log("misses: " + (result.rows.filter(r => !r.correct).map(r => r.id + " p=" + r.p + " label=" + r.label).join(", ") || "none"));
    console.log("\n" + result.interpretation);
  }
}
module.exports = { run, shamP, metrics };
