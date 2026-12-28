"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const aci = require("../site/assets/aci.js");
const grader = require("../site/assets/grader.js");

function memStorage() {
  const m = new Map();
  return { getItem: k => m.has(k) ? m.get(k) : null,
           setItem: (k, v) => m.set(k, String(v)), _map: m };
}
const collapseCtx = { claim: "Acme token will exceed 10 dollars by 2027", subject: "crypto",
  sourceTier: "reporting", corroboration: 3, extraordinary: "ordinary", flags: [],
  rawSources: 4, independentSources: 1, counterSourceStatus: "attempted-absent",
  evidenceStances: ["supporting"], contested: false };
const soundCtx = { claim: "Agency reported rainfall rose 12 percent in 2026", subject: "science",
  sourceTier: "primary", corroboration: 2, extraordinary: "ordinary", flags: [],
  rawSources: 2, independentSources: 2, counterSourceStatus: "attempted-absent",
  evidenceStances: ["supporting"], contested: false };

test("mission006: experience survives restart and retrieves on unseen claim", () => {
  const storage = memStorage();
  const store = aci.createStore(storage); store.load();
  for (let i = 0; i < 6; i++) {
    store.captureInvestigation({ id: "train-" + i, context: collapseCtx, score: 80 });
    store.captureOutcome({ id: "train-" + i, outcome: false, score: 80 });
  }
  for (let i = 0; i < 6; i++) {
    store.captureInvestigation({ id: "sound-" + i, context: soundCtx, score: 80 });
    store.captureOutcome({ id: "sound-" + i, outcome: true, score: 80 });
  }
  // Restart: fresh store over same persisted bytes.
  const store2 = aci.createStore(storage); store2.load();
  const plan = aci.plan(Object.assign({}, collapseCtx, { claim: "Unseen subject claim 2027" }), store2.state);
  assert.ok(plan.lessons.length >= 1, "candidate lesson retrieved after restart");
  // RSI Step 1: support-only lessons are candidates, labelled
  // unvalidated, and never escalate — escalation requires an
  // applied held-out-tested strategy.
  assert.strictEqual(plan.action, plan.baselineAction,
    "candidate lesson does not escalate");
  assert.ok(plan.lessons.every((L) => L.status === "candidate" &&
    L.supportVerified === true && L.heldOutValidated === false &&
    L.escalated === false));
  assert.match(plan.rationale, /retrieved but not escalating/);
  assert.match(plan.rationale, /unvalidated candidate/);
  const control = aci.plan(soundCtx, store2.state);
  assert.strictEqual(control.action, control.baselineAction, "sound control not escalated");
});

test("mission006: improvement arms predefined, fixed vs sham vs ACI", () => {
  const storage = memStorage();
  const store = aci.createStore(storage); store.load();
  for (let i = 0; i < 8; i++) {
    store.captureInvestigation({ id: "t" + i, context: collapseCtx, score: 80 });
    store.captureOutcome({ id: "t" + i, outcome: false, score: 80 });
    store.captureInvestigation({ id: "s" + i, context: soundCtx, score: 80 });
    store.captureOutcome({ id: "s" + i, outcome: true, score: 80 });
  }
  const cases = [];
  for (let i = 0; i < 10; i++) {
    // Distinct claim text per case: identical content under new ids
    // is one holdout case, not ten (content dedupe).
    cases.push({ id: "h-collapse-" + i,
      context: Object.assign({}, collapseCtx, { claim: collapseCtx.claim + " variant " + i }),
      neededAction: "require-counter-evidence" });
    cases.push({ id: "h-sound-" + i,
      context: Object.assign({}, soundCtx, { claim: soundCtx.claim + " variant " + i }),
      neededAction: aci.fixedPolicy(soundCtx) });
  }
  const arms = aci.measureArms(cases, store.state);
  assert.strictEqual(arms.n, 20);
  assert.ok(arms.aci >= arms.fixed, JSON.stringify(arms));
  assert.ok(arms.aci >= arms.sham, JSON.stringify(arms));
});

test("mission006: retract outcome, universal guard, persist honesty", () => {
  const storage = memStorage();
  const store = aci.createStore(storage); store.load();
  store.captureInvestigation({ id: "x1", context: collapseCtx, score: 80 });
  store.captureOutcome({ id: "x1", outcome: false, score: 80 });
  assert.strictEqual(store.retractOutcome("x1").retracted, true);
  assert.strictEqual(store.state.events.filter(e => e.kind === "outcome").length, 0);
  const failing = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
  const storeF = aci.createStore(failing); storeF.load();
  const ev = storeF.captureInvestigation({ id: "q1", context: collapseCtx, score: 50 });
  assert.strictEqual(ev.persisted, false);
});

test("mission006: frozen grader invariant and no AI/network in native core", () => {
  const input = { claim: "Acme will exceed 10 by 2027", subject: "crypto", source: "reporting",
    corroboration: 0, extraordinary: "ordinary", flags: [] };
  assert.strictEqual(grader.grade(input, null).score, grader.grade(input, null).score);
  for (const f of ["aci.js", "grader.js", "learning.js", "evidence-foundation.js"]) {
    const src = fs.readFileSync(__dirname + "/../site/assets/" + f, "utf8");
    assert.ok(!/\bfetch\s*\(|XMLHttpRequest|openai|anthropic/i.test(src), f + " AI/network free");
  }
});

test("mission006 challenger: holdout deduped by content, training ids excluded", () => {
  const strat = { id: "s-dedupe", matchFeatures: ["structure:corroboration-collapse"],
    action: "require-counter-evidence", status: "candidate",
    mintedFromIds: [], testedOnIds: [], testedContentHashes: [], attempts: 0 };
  // 20 renamed copies of one case (key order + claim case/space
  // variants) are ONE distinct holdout case: cannot reach n>=8.
  const dupes = [];
  for (let i = 0; i < 20; i++) {
    const ctx = Object.assign({}, collapseCtx,
      { claim: (i % 2 ? "  ACME   token will exceed 10 dollars by 2027 " : collapseCtx.claim) });
    dupes.push({ id: "dupe-" + i, context: ctx, neededAction: "require-counter-evidence" });
  }
  const ev = aci.evaluateStrategy(strat, dupes, null);
  assert.strictEqual(ev.n, 1, JSON.stringify(ev));
  assert.strictEqual(ev.excludedDuplicateCases, 19);
  assert.strictEqual(ev.verdict, "insufficient-held-out-cases");
  const armsDupes = aci.measureArms(dupes, null);
  assert.strictEqual(armsDupes.n, 1);
  assert.strictEqual(armsDupes.excludedDuplicateCases, 19);
  // Same id repeated with different content also counts once.
  assert.strictEqual(aci.dedupeCases([
    { id: "same", context: collapseCtx, neededAction: "require-counter-evidence" },
    { id: "same", context: soundCtx, neededAction: "routine" }]).cases.length, 1);

  // measureArms with state excludes training (outcome/minting) ids;
  // without state there is no training set to exclude from.
  const storage = memStorage();
  const store = aci.createStore(storage); store.load();
  store.captureInvestigation({ id: "train-0", context: collapseCtx, score: 80 });
  store.captureOutcome({ id: "train-0", outcome: false, score: 80 });
  const mixed = [
    { id: "train-0", context: Object.assign({}, collapseCtx, { claim: "Training case restated 2027" }),
      neededAction: "require-counter-evidence" },
    { id: "h1", context: Object.assign({}, collapseCtx, { claim: "Fresh collapse one 2027" }),
      neededAction: "require-counter-evidence" },
    { id: "h1-renamed", context: Object.assign({}, collapseCtx, { claim: "Fresh collapse one 2027" }),
      neededAction: "require-counter-evidence" },
    { id: "h2", context: Object.assign({}, soundCtx, { claim: "Fresh sound two 2026" }),
      neededAction: aci.fixedPolicy(soundCtx) }];
  const arms = aci.measureArms(mixed, store.state);
  assert.strictEqual(arms.n, 2, JSON.stringify(arms));
  assert.strictEqual(arms.excludedTrainingCases, 1);
  assert.strictEqual(arms.excludedDuplicateCases, 1);
  assert.ok(!arms.caseIds.includes("train-0"));
  assert.strictEqual(aci.measureArms(mixed, null).excludedTrainingCases, 0);
});

function appliedCollapseStrategy() {
  const storage = memStorage();
  const store = aci.createStore(storage); store.load();
  // Sound control has counter-evidence present, so the
  // counter:absent-unrecorded weakness (fixed verify -> strategy
  // require-counter-evidence) is minted by the collapse cases only.
  const soundPresent = Object.assign({}, soundCtx, { counterSourceStatus: "present" });
  for (let i = 0; i < 6; i++) {
    store.captureInvestigation({ id: "train-" + i, context: collapseCtx, score: 80 });
    store.captureOutcome({ id: "train-" + i, outcome: false, score: 80 });
    store.captureInvestigation({ id: "sound-" + i, context: soundPresent, score: 80 });
    store.captureOutcome({ id: "sound-" + i, outcome: true, score: 80 });
  }
  const dev = aci.developStrategies(store.state);
  const cand = dev.candidates.find(s => s.action === "require-counter-evidence" &&
    s.matchFeatures.includes("counter:absent-unrecorded"));
  assert.ok(cand, JSON.stringify(dev.candidates));
  const holdout = [];
  for (let i = 0; i < 10; i++) {
    holdout.push({ id: "hh-collapse-" + i,
      context: Object.assign({}, collapseCtx, { claim: "Holdout collapse claim " + i + " by 2027" }),
      neededAction: "require-counter-evidence" });
    holdout.push({ id: "hh-sound-" + i,
      context: Object.assign({}, soundPresent, { claim: "Holdout sound claim " + i + " in 2026" }),
      neededAction: aci.fixedPolicy(soundPresent) });
  }
  const applied = aci.testAndApply(store, cand.id, holdout);
  assert.strictEqual(applied.strategy.status, "applied", JSON.stringify(applied.test));
  assert.strictEqual(applied.test.n, 20);
  // Consumed content cannot retest under renamed ids.
  const renamed = holdout.map((c, i) => Object.assign({}, c, { id: "renamed-" + i }));
  assert.strictEqual(aci.freshHoldoutCases(applied.strategy, renamed).fresh.length, 0);
  return { store, id: cand.id };
}

test("mission006 challenger: flip/retract re-evaluates applied strategy support", () => {
  // Flip: correcting the minting errors removes the weakness support.
  const flipped = appliedCollapseStrategy();
  for (let i = 0; i < 6; i++)
    flipped.store.captureOutcome({ id: "train-" + i, outcome: true, score: 80 });
  const fs1 = flipped.store.state.strategies.find(s => s.id === flipped.id);
  assert.strictEqual(fs1.status, "reverted", JSON.stringify(fs1.support));
  assert.strictEqual(fs1.support.supported, false);
  assert.ok(flipped.store.state.audit.some(a =>
    a.action === "strategy-reverted-support-gone"));
  assert.ok(!aci.plan(collapseCtx, flipped.store.state)
    .appliedStrategyIds.includes(flipped.id));

  // Retract: partial retraction with support intact keeps it applied;
  // retracting the rest reverts it.
  const retracted = appliedCollapseStrategy();
  const partial = retracted.store.retractOutcome("train-0");
  assert.deepStrictEqual(partial.reverted, []);
  assert.strictEqual(retracted.store.state.strategies
    .find(s => s.id === retracted.id).status, "applied");
  const revertedIds = [];
  for (let i = 1; i < 6; i++)
    revertedIds.push(...retracted.store.retractOutcome("train-" + i).reverted);
  assert.ok(revertedIds.includes(retracted.id), JSON.stringify(revertedIds));
  assert.strictEqual(retracted.store.state.strategies
    .find(s => s.id === retracted.id).status, "reverted");
  assert.ok(aci.verifyAudit(retracted.store.state));
});

test("mission006 final: holdout dedupe punctuation/suffix-insensitive, distinct claims separate", () => {
  const strat = { id: "s-punct", matchFeatures: ["structure:corroboration-collapse"],
    action: "require-counter-evidence", status: "candidate",
    mintedFromIds: [], mintedFromContentHashes: [], mintedFromClaimHashes: [],
    testedOnIds: [], testedContentHashes: [], testedClaimHashes: [], attempts: 0 };
  // Same case restated with punctuation, quoting, hyphenation,
  // decimal form and wire-attribution/boilerplate suffixes is ONE
  // holdout case, however many ids it is given.
  const variantClaims = [
    collapseCtx.claim,
    "ACME token will exceed 10 dollars, by 2027!",
    "\"Acme token will exceed 10 dollars by 2027.\"",
    "Acme token will exceed 10 dollars by 2027 (Reuters)",
    "Acme token will exceed 10 dollars by 2027 — Reuters",
    "Acme token will exceed 10 dollars by 2027 [Update]",
    "Acme token will exceed 10 dollars by 2027 #breaking",
    "Acme token will exceed 10 dollars by 2027 via Reuters",
    "Acme token will exceed 10 dollars by 2027 Reuters",
    "Acme-token will exceed $10.0 dollars by 2027...",
  ];
  const dupes = variantClaims.map((claim, i) => ({
    id: "punct-dupe-" + i,
    // One copy also re-punctuates a context enum; another is merely
    // re-sourced (provenance fields are not content).
    context: Object.assign({}, collapseCtx, { claim },
      i === 3 ? { counterSourceStatus: "attempted absent" } : {},
      i === 4 ? { id: "elsewhere", sourceUrl: "https://other.example/story",
        outlet: "Other Outlet" } : {}),
    neededAction: "require-counter-evidence" }));
  const baseHash = aci.caseContentHash(dupes[0]);
  const baseClaimHash = aci.caseClaimHash(dupes[0]);
  for (const dupe of dupes) {
    assert.strictEqual(aci.caseContentHash(dupe), baseHash, dupe.context.claim);
    assert.strictEqual(aci.caseClaimHash(dupe), baseClaimHash, dupe.context.claim);
  }
  assert.strictEqual(aci.dedupeCases(dupes).cases.length, 1);
  const ev = aci.evaluateStrategy(strat, dupes, null);
  assert.strictEqual(ev.n, 1, JSON.stringify(ev));
  assert.strictEqual(ev.excludedDuplicateCases, variantClaims.length - 1);
  assert.strictEqual(ev.verdict, "insufficient-held-out-cases");
  assert.strictEqual(aci.measureArms(dupes, null).n, 1);

  // Meaningful differences are NOT suffixes: a different number,
  // negation, year or variant tail is a distinct case.
  const distinctClaims = [
    collapseCtx.claim,
    "Acme token will exceed 11 dollars by 2027",
    "Acme token will not exceed 10 dollars by 2027",
    "Acme token will exceed 10 dollars by 2028",
    "Acme token will exceed 10 dollars by 2027 variant 3",
  ];
  const distinct = distinctClaims.map((claim, i) => ({
    id: "distinct-" + i,
    context: Object.assign({}, collapseCtx, { claim }),
    neededAction: "require-counter-evidence" }));
  assert.strictEqual(aci.dedupeCases(distinct).cases.length, distinctClaims.length);
  assert.strictEqual(new Set(distinct.map(c => aci.caseClaimHash(c))).size,
    distinctClaims.length);
});

test("mission006 final: training/minting exclusion by content hash, not id", () => {
  // measureArms: renamed training content is excluded even with a
  // fresh id, re-punctuated/suffixed claim, tweaked context metadata
  // and a flipped label (claim hash), and after a restart.
  const storage = memStorage();
  const store = aci.createStore(storage); store.load();
  store.captureInvestigation({ id: "train-0", context: collapseCtx, score: 80 });
  store.captureOutcome({ id: "train-0", outcome: false, score: 80 });
  assert.ok(!JSON.stringify(store.state).includes("Acme token"),
    "only hashes retained, never claim text");
  const supplied = [
    { id: "fresh-looking-1", context: collapseCtx,
      neededAction: "require-counter-evidence" },
    { id: "fresh-looking-2",
      context: Object.assign({}, collapseCtx,
        { claim: collapseCtx.claim + "! (Reuters)", corroboration: 9, rawSources: 9 }),
      neededAction: "routine" },
    { id: "genuine-1",
      context: Object.assign({}, collapseCtx, { claim: "Different collapse claim by 2028" }),
      neededAction: "require-counter-evidence" }];
  for (const state of [store.state,
      (() => { const s2 = aci.createStore(storage); s2.load(); return s2.state; })()]) {
    const arms = aci.measureArms(supplied, state);
    assert.strictEqual(arms.excludedTrainingCases, 2, JSON.stringify(arms));
    assert.strictEqual(arms.n, 1);
    assert.deepStrictEqual(arms.caseIds, ["genuine-1"]);
  }

  // Minting: a developed strategy records minting content/claim
  // hashes; renamed minting copies are excluded from its holdout
  // with or without state, and via minted ids + state derivation
  // for a strategy whose hash arrays were never recorded.
  const store2 = aci.createStore(memStorage()); store2.load();
  const soundPresent = Object.assign({}, soundCtx, { counterSourceStatus: "present" });
  for (let i = 0; i < 6; i++) {
    store2.captureInvestigation({ id: "train-" + i, context: collapseCtx, score: 80 });
    store2.captureOutcome({ id: "train-" + i, outcome: false, score: 80 });
    store2.captureInvestigation({ id: "sound-" + i, context: soundPresent, score: 80 });
    store2.captureOutcome({ id: "sound-" + i, outcome: true, score: 80 });
  }
  const dev = aci.developStrategies(store2.state);
  const cand = dev.candidates.find(s => s.action === "require-counter-evidence" &&
    s.matchFeatures.includes("counter:absent-unrecorded"));
  assert.ok(cand, JSON.stringify(dev.candidates));
  assert.ok(cand.mintedFromContentHashes.length >= 1, JSON.stringify(cand));
  assert.ok(cand.mintedFromClaimHashes.includes(
    aci.caseClaimHash({ context: collapseCtx })), JSON.stringify(cand));
  const genuine = [];
  for (let i = 0; i < 8; i++) genuine.push({ id: "genuine-fresh-" + i,
    context: Object.assign({}, collapseCtx,
      { claim: "Genuine fresh collapse claim " + i + " by 2028" }),
    neededAction: "require-counter-evidence" });
  const mintingCopies = [
    { id: "renamed-minting-1",
      context: Object.assign({}, collapseCtx, { claim: collapseCtx.claim + " — Reuters" }),
      neededAction: "require-counter-evidence" },
    { id: "renamed-minting-2",
      context: Object.assign({}, soundPresent, { claim: soundCtx.claim + "!" }),
      neededAction: aci.fixedPolicy(soundPresent) }];
  const holdout = mintingCopies.concat(genuine);
  for (const [strategy, state] of [
      [cand, store2.state], [cand, null],
      [Object.assign({}, cand, { mintedFromContentHashes: [], mintedFromClaimHashes: [] }),
        store2.state]]) {
    const fresh = aci.freshHoldoutCases(strategy, holdout, state);
    assert.strictEqual(fresh.excludedMinting, 2, JSON.stringify(fresh));
    assert.strictEqual(fresh.fresh.length, 8);
  }
  assert.strictEqual(
    aci.evaluateStrategy(cand, holdout, store2.state).excludedMintingCases, 2);
  // Imported (de-privileged) strategy still excludes minting content.
  const imported = aci.importState(aci.exportState(store2.state));
  const importedCand = imported.strategies.find(s => s.id === cand.id);
  assert.ok(importedCand);
  assert.strictEqual(
    aci.freshHoldoutCases(importedCand, holdout).excludedMinting, 2);

  // Tested content likewise: a suffixed, context-tweaked, relabelled
  // copy of a consumed holdout claim is not fresh for a retest.
  const applied = appliedCollapseStrategy();
  const retestCopy = [{ id: "retest-copy",
    context: Object.assign({}, collapseCtx,
      { claim: "Holdout collapse claim 0 by 2027! — Reuters", corroboration: 7 }),
    neededAction: "routine" }];
  const appliedStrategy = applied.store.state.strategies.find(s => s.id === applied.id);
  const retestFresh = aci.freshHoldoutCases(appliedStrategy, retestCopy);
  assert.strictEqual(retestFresh.fresh.length, 0, JSON.stringify(retestFresh));
  assert.strictEqual(retestFresh.excludedTested, 1);
});
