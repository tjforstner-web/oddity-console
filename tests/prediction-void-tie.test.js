"use strict";
/* Milestone A2 (Gate A): void/tie resolution path for the prediction
   ledger. A void/tie counts only when bound to the locked record's
   pre-registered voidRule/tieRule; post-hoc void/tie is refused in
   scoring (stays unresolved, blocks gates while due). Valid void/tie
   is excluded from Brier N and reported separately. */
const test = require("node:test"), assert = require("node:assert");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const NOW = "2026-12-26T22:30:00Z";
const EVAL = { now: "2027-03-03T00:00:00Z" };
const VOID_RULE = "void only if dataset discontinued before deadline (pre-registered)";
const TIE_RULE = "a tie is void and unscored (pre-registered)";
function draft(over) {
  const passage = "Primary source states the measured value and reporting date";
  return Object.assign({ id: "pred-test-1", proposition: "Measured value exceeds 10 by 2027-03-01",
    resolutionTest: "Official dataset value for 2027-02 exceeds 10",
    sourceOfTruth: "Official dataset first release", deadline: "2027-03-01T00:00:00Z", timezone: "UTC",
    tieRule: TIE_RULE, voidRule: VOID_RULE,
    subject: "science", probability: 0.7, comparatorProbability: 0.5,
    counterSearch: "Searched for contradicting primary measurements and corrections; none found",
    independenceRoots: ["official-dataset"], notAlreadyResolved: true, duplicateCheck: "passed",
    evidence: [{ passage, source: "Official dataset", url: "https://example.test/data",
      retrievedAt: "2026-12-26T12:00:00Z", locator: "table 1", passageSha256: ce.passageHash(passage) }] }, over || {});
}
function lock(over, prev) { return pl.lockPrediction(draft(over), prev || "GENESIS", { now: NOW }); }
function binaryRes(r, outcome) {
  return { outcome, executedCheck: true, recordHash: r.hash,
    resolvedAt: "2027-03-02T00:00:00Z", checkSource: "Official dataset first release" };
}
function voidRes(r, over) {
  return Object.assign({ outcome: "void", executedCheck: true, recordHash: r.hash,
    resolvedAt: "2027-03-02T00:00:00Z", checkSource: "Official dataset discontinuation notice",
    ruleCitation: r.voidRule,
    ruleConditionEvidence: "Dataset publisher announced discontinuation before the deadline" }, over || {});
}
function tieRes(r, over) {
  return Object.assign({ outcome: "tie", executedCheck: true, recordHash: r.hash,
    resolvedAt: "2027-03-02T00:00:00Z", checkSource: "Official dataset first release",
    ruleCitation: r.tieRule,
    ruleConditionEvidence: "Official value landed exactly on the threshold, a tie" }, over || {});
}

test("valid void bound to locked voidRule: excluded from Brier N, reported separately", () => {
  const a = lock();
  const b = lock({ id: "pred-test-2", proposition: "Measured value exceeds 20 by 2027-03-01" }, a.hash);
  const s = pl.scoreResolved([a, b],
    { [a.id]: binaryRes(a, 1), [b.id]: voidRes(b) }, EVAL);
  assert.strictEqual(s.n, 1);
  assert.strictEqual(s.voidCount, 1); assert.strictEqual(s.tieCount, 0);
  assert.strictEqual(s.voidTieCount, 1); assert.strictEqual(s.voidTieShare, 0.5);
  assert.strictEqual(s.voided[0].id, b.id);
  assert.strictEqual(s.voided[0].rule, VOID_RULE);
  assert.strictEqual(s.voided[0].recordHash, b.hash);
  assert.deepStrictEqual(s.unresolved, []);
  assert.deepStrictEqual(s.unresolvedDue, []);
  // Brier identical to scoring the binary record alone: void adds no row.
  const alone = pl.scoreResolved([a], { [a.id]: binaryRes(a, 1) }, EVAL);
  assert.strictEqual(s.engine.brier, alone.engine.brier);
  // resolutionType alias with outcome null is the same path.
  const solo = lock();
  const alias = pl.scoreResolved([solo],
    { [solo.id]: voidRes(solo, { outcome: null, resolutionType: "void" }) }, EVAL);
  assert.strictEqual(alias.voidCount, 1); assert.strictEqual(alias.n, 0);
});

test("valid tie bound to locked tieRule: excluded from Brier N, reported separately", () => {
  const a = lock();
  const s = pl.scoreResolved([a], { [a.id]: tieRes(a) }, EVAL);
  assert.strictEqual(s.n, 0); assert.strictEqual(s.engine, null);
  assert.strictEqual(s.tieCount, 1); assert.strictEqual(s.voidCount, 0);
  assert.strictEqual(s.tied[0].rule, TIE_RULE);
  assert.deepStrictEqual(s.unresolved, []);
});

test("post-hoc void refused: locked rule never granted one", () => {
  for (const voidRule of [
    "no void under any circumstances; resolve true or false",
    "late or missing data counts false at the deadline",
    "void: none; every locked prediction resolves 0 or 1",
    "void counts as false if the dataset is discontinued",
  ]) {
    const a = lock({ voidRule });
    // Even an exact citation of that locked rule cannot create a void.
    const s = pl.scoreResolved([a], { [a.id]: voidRes(a) }, EVAL);
    assert.strictEqual(s.voidCount, 0, voidRule);
    assert.strictEqual(s.n, 0, voidRule);
    assert.strictEqual(s.unresolved.length, 1, voidRule);
    assert.match(s.unresolved[0], /post-hoc void refused/);
    assert.deepStrictEqual(s.unresolvedDue, [a.id], "refused void stays due");
  }
});

test("void refused without exact locked-rule citation or condition evidence", () => {
  const a = lock();
  const cases = [
    voidRes(a, { ruleCitation: undefined }),
    voidRes(a, { ruleCitation: "void if the result looks bad for the engine" }),
    voidRes(a, { ruleCitation: VOID_RULE.replace("dataset", "data set") }),
    voidRes(a, { ruleConditionEvidence: undefined }),
    voidRes(a, { ruleConditionEvidence: "it voided" }),
  ];
  for (const res of cases) {
    const s = pl.scoreResolved([a], { [a.id]: res }, EVAL);
    assert.strictEqual(s.voidCount, 0);
    assert.strictEqual(s.unresolved.length, 1);
  }
  // Whitespace-only citation differences are normalized, wording is not.
  const ok = pl.scoreResolved([a],
    { [a.id]: voidRes(a, { ruleCitation: "  " + VOID_RULE.replace(/ /g, "  ") + " " }) }, EVAL);
  assert.strictEqual(ok.voidCount, 1);
});

test("post-hoc tie refused: deterministic or impossible-tie locked rules", () => {
  for (const tieRule of [
    "tie=false",
    "exactly 10 counts true (at or above threshold)",
    "no tie possible; cancelled game void rule applies",
    "a tie resolves as false at the deadline",
  ]) {
    const a = lock({ tieRule });
    const s = pl.scoreResolved([a], { [a.id]: tieRes(a) }, EVAL);
    assert.strictEqual(s.tieCount, 0, tieRule);
    assert.strictEqual(s.n, 0, tieRule);
    assert.match(s.unresolved[0], /post-hoc tie refused/);
  }
});

test("executed check, source, hash and date binding preserved for void/tie", () => {
  const a = lock();
  const refused = [
    voidRes(a, { executedCheck: false }),
    voidRes(a, { recordHash: "0".repeat(64) }),
    voidRes(a, { checkSource: "" }),
    voidRes(a, { resolvedAt: "2027-04-01T00:00:00Z" }), // future vs EVAL.now
    voidRes(a, { resolvedAt: "2026-12-27T00:00:00Z" }), // pre-deadline, no early evidence
    tieRes(a, { executedCheck: undefined }),
    tieRes(a, { recordHash: undefined }),
  ];
  for (const res of refused) {
    const s = pl.scoreResolved([a], { [a.id]: res }, EVAL);
    assert.strictEqual(s.voidTieCount, 0);
    assert.strictEqual(s.n, 0);
    assert.strictEqual(s.unresolved.length, 1);
  }
  // Pre-deadline void counts only with early-resolution evidence, as binary does.
  const early = pl.scoreResolved([a], { [a.id]: voidRes(a, {
    resolvedAt: "2026-12-27T00:00:00Z",
    earlyResolutionEvidence: "Publisher notice dated 2026-12-27 discontinued the dataset" }) }, EVAL);
  assert.strictEqual(early.voidCount, 1);
});

test("ambiguous or unknown resolution shapes are refused, never scored", () => {
  const a = lock();
  const cases = [
    Object.assign(binaryRes(a, 1), { resolutionType: "void" }),
    voidRes(a, { resolutionType: "tie" }),
    voidRes(a, { resolutionType: "binary" }),
    voidRes(a, { excluded: true }),
    Object.assign(binaryRes(a, 1), { resolutionType: "cancelled" }),
    Object.assign(binaryRes(a, 1), { outcome: "cancelled" }),
  ];
  for (const res of cases) {
    const s = pl.scoreResolved([a], { [a.id]: res }, EVAL);
    assert.strictEqual(s.n, 0);
    assert.strictEqual(s.voidTieCount, 0);
    assert.strictEqual(s.unresolved.length, 1);
  }
});

test("selective voiding cannot pass gates; valid voids never inflate gate N", () => {
  function build(count, over) {
    const recs = []; let prev = "GENESIS";
    for (let i = 0; i < count; i++) {
      const r = lock(Object.assign({ id: "g" + i,
        proposition: "Measured value exceeds " + (100 + i) + " by 2027-03-01" }, over || {}), prev);
      recs.push(r); prev = r.hash;
    }
    return recs;
  }
  // 20 scored + 1 due post-hoc void attempt (rule grants no void): gate blocked.
  const recs = build(21, { voidRule: "no void under any circumstances; resolve true or false" });
  const res = {}; recs.slice(0, 20).forEach(r => { res[r.id] = binaryRes(r, 1); });
  res[recs[20].id] = voidRes(recs[20]);
  const blocked = pl.scoreResolved(recs, res, EVAL);
  assert.strictEqual(blocked.n, 20);
  assert.strictEqual(blocked.voidCount, 0);
  assert.deepStrictEqual(blocked.unresolvedDue, ["g20"]);
  assert.strictEqual(blocked.gate20, false);

  // 20 scored + 1 due valid void: gate passes on scored N alone.
  const recs2 = build(21);
  const res2 = {}; recs2.slice(0, 20).forEach(r => { res2[r.id] = binaryRes(r, 1); });
  res2[recs2[20].id] = voidRes(recs2[20]);
  const passed = pl.scoreResolved(recs2, res2, EVAL);
  assert.strictEqual(passed.n, 20); assert.strictEqual(passed.voidCount, 1);
  assert.deepStrictEqual(passed.unresolvedDue, []);
  assert.strictEqual(passed.gate20, true); assert.strictEqual(passed.gate50, false);

  // 19 scored + 5 valid voids: voids do not top N up to the gate.
  const recs3 = build(24);
  const res3 = {};
  recs3.slice(0, 19).forEach(r => { res3[r.id] = binaryRes(r, 1); });
  recs3.slice(19).forEach(r => { res3[r.id] = voidRes(r); });
  const short = pl.scoreResolved(recs3, res3, EVAL);
  assert.strictEqual(short.n, 19); assert.strictEqual(short.voidCount, 5);
  assert.strictEqual(short.gate20, false);

  // Voiding some records while another due record is left unresolved: blocked.
  const res4 = Object.assign({}, res2); delete res4[recs2[19].id];
  const selective = pl.scoreResolved(recs2, res4, EVAL);
  assert.strictEqual(selective.n, 19);
  assert.deepStrictEqual(selective.unresolvedDue, ["g19"]);
  assert.strictEqual(selective.gate20, false);
});

test("legacy exclusion: generic post-hoc reason no longer counts as a void", () => {
  const a = lock();
  const generic = pl.scoreResolved([a], { [a.id]: { outcome: null, excluded: true,
    exclusionReason: "void", executedCheck: true, recordHash: a.hash,
    resolvedAt: "2027-03-02T00:00:00Z", checkSource: "Official dataset notice" } },
    Object.assign({ preregisteredExclusions: ["void"] }, EVAL));
  assert.strictEqual(generic.excluded.length, 0);
  assert.strictEqual(generic.unresolved.length, 1);
  const substantive = pl.scoreResolved([a], { [a.id]: { outcome: null, excluded: true,
    exclusionReason: "dataset discontinued", executedCheck: true, recordHash: a.hash,
    resolvedAt: "2027-03-02T00:00:00Z", checkSource: "Official dataset notice" } },
    Object.assign({ preregisteredExclusions: ["dataset discontinued"] }, EVAL));
  assert.strictEqual(substantive.excluded.length, 1);
});

test("ruleAuthorizes matches real locked-rule phrasings, fail-closed", () => {
  // Void rules as locked 2026-12-26 (prediction-ledger-2026-12-26.json).
  assert.strictEqual(pl.ruleAuthorizes("void",
    "void only if announcement cancelled and not rescheduled within 7 days (pre-registered)"), true);
  assert.strictEqual(pl.ruleAuthorizes("void",
    "void only if bulletin not published by 2027-03-31 (pre-registered)"), true);
  // Tie rules as locked 2026-12-26: none authorizes an unscored tie.
  assert.strictEqual(pl.ruleAuthorizes("tie",
    "no tie possible; unchanged=true, changed=false"), false);
  assert.strictEqual(pl.ruleAuthorizes("tie",
    "exactly 2.4% counts true (at or below)"), false);
  assert.strictEqual(pl.ruleAuthorizes("tie",
    "joint-warmest ranking stated by C3S counts true; otherwise false"), false);
  assert.strictEqual(pl.ruleAuthorizes("tie",
    "no tie possible under NFL overtime rules; cancelled game void rule applies"), false);
  // Plain authorizing tie phrasings.
  assert.strictEqual(pl.ruleAuthorizes("tie", "tie: void, unscored"), true);
  assert.strictEqual(pl.ruleAuthorizes("tie",
    "in the event of a tie the prediction is void"), true);
  assert.strictEqual(pl.ruleAuthorizes("tie",
    "a tie counts as neither true nor false; unscored"), true);
  // Negated / deterministic void phrasings refuse.
  assert.strictEqual(pl.ruleAuthorizes("void", "never void; late data counts false"), false);
  assert.strictEqual(pl.ruleAuthorizes("void", "void is not permitted for this prediction"), false);
  assert.strictEqual(pl.ruleAuthorizes("void", "resolve true or false at deadline"), false);
});

test("auditor REJECT regression: forbidding rules refuse, clause-scoped", () => {
  // The five auditor examples (ellipses expanded) plus variants:
  // negation after void/tie, prohibition unbounded within its
  // clause, and negated void/unscored for a tie all refuse.
  const forbiddingVoid = [
    "void must never be used for this prediction",
    "void is absolutely and without exception forbidden",
    "voiding is prohibited; a void never happens",
    "void shall not apply under any circumstances",
    "a void is never permitted",
    "forbidden: void for this prediction",
    "void is under no circumstances available",
    "this prediction cannot be void",
    "voiding must be avoided; resolve true or false",
    "void, if cancelled, must never be used",
  ];
  const forbiddingTie = [
    "a tie must never be treated as void or unscored",
    "ties are not void and not unscored",
    "a tie is never void",
    "ties must not be unscored",
    "unscored ties are prohibited",
    "voiding a tie is forbidden",
    "a tie is not excluded from scoring",
  ];
  for (const voidRule of forbiddingVoid) {
    assert.strictEqual(pl.ruleAuthorizes("void", voidRule), false, voidRule);
    // End to end: even an exact citation of that locked rule cannot
    // create a void; it stays unresolved and due, blocking gates.
    const a = lock({ voidRule });
    const s = pl.scoreResolved([a], { [a.id]: voidRes(a) }, EVAL);
    assert.strictEqual(s.voidCount, 0, voidRule);
    assert.strictEqual(s.n, 0, voidRule);
    assert.match(s.unresolved[0], /post-hoc void refused/, voidRule);
    assert.deepStrictEqual(s.unresolvedDue, [a.id], voidRule);
  }
  for (const tieRule of forbiddingTie) {
    assert.strictEqual(pl.ruleAuthorizes("tie", tieRule), false, tieRule);
    const a = lock({ tieRule });
    const s = pl.scoreResolved([a], { [a.id]: tieRes(a) }, EVAL);
    assert.strictEqual(s.tieCount, 0, tieRule);
    assert.strictEqual(s.n, 0, tieRule);
    assert.match(s.unresolved[0], /post-hoc tie refused/, tieRule);
    assert.deepStrictEqual(s.unresolvedDue, [a.id], tieRule);
  }
  // Legitimate authorizing rules still pass, including negation
  // that governs the condition rather than the void/tie itself and
  // authorizing negations ("not scored").
  for (const voidRule of [
    VOID_RULE,
    "void only if announcement cancelled and not rescheduled within 7 days (pre-registered)",
    "void only if bulletin not published by 2027-03-31 (pre-registered)",
    "prediction is void if bulletin is not published by the deadline",
    "if bulletin is not published, prediction is void",
    "void is not scored if the dataset is discontinued",
    "void only if cancelled, and not rescheduled within 7 days",
  ]) assert.strictEqual(pl.ruleAuthorizes("void", voidRule), true, voidRule);
  for (const tieRule of [
    TIE_RULE,
    "tie: void, unscored",
    "in the event of a tie the prediction is void",
    "a tie counts as neither true nor false; unscored",
    "a tie is not scored",
    "a tie is void if no winner is declared",
    "a tie is void if the source is not published",
  ]) assert.strictEqual(pl.ruleAuthorizes("tie", tieRule), true, tieRule);
});
