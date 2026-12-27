"use strict";
/* Milestone A9: A2 void/tie resolutions wired into the prediction
   ledger UI. Outcome selector offers 0/1/void/tie; ruleCitation is
   auto-filled verbatim from the locked rule (never typed/trusted
   from the form); rule-condition evidence and an executed check are
   required; a refused post-hoc void/tie is shown honestly, saves
   nothing, and stays unresolved; voided/tied counts are displayed
   and never inflate Brier/gate N. Behavioural: the real UI script
   runs in a vm against a fake DOM + localStorage, scoring through
   the real prediction-ledger.js. */
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");
const root = path.join(__dirname, "..");
const UI = fs.readFileSync(path.join(root, "site/assets/prediction-ledger-ui.js"), "utf8");
const HTML = fs.readFileSync(path.join(root, "site/intelligence/index.html"), "utf8");
const KEY = "apexvoidx-prediction-ledger-v1";
const RES_KEY = "apexvoidx-prediction-resolutions-v1";
const VOID_RULE = "void only if dataset discontinued before deadline (pre-registered)";
const TIE_RULE = "a tie is void and unscored (pre-registered)";

/* Deadline already passed, lock time before it: resolution "now" in
   the UI is post-deadline, so no early-resolution evidence is due. */
const deadlineMs = Date.now() - 3600e3;
const lockMs = deadlineMs - 48 * 3600e3;
function lock(over, prev) {
  const passage = "Primary source states the measured value and reporting date";
  return pl.lockPrediction(Object.assign({
    id: "pred-a9-1", proposition: "Measured value exceeds 10 by the deadline",
    resolutionTest: "Official dataset value exceeds 10",
    sourceOfTruth: "Official dataset first release",
    deadline: new Date(deadlineMs).toISOString(), timezone: "UTC",
    tieRule: TIE_RULE, voidRule: VOID_RULE,
    subject: "science", probability: 0.7, comparatorProbability: 0.5,
    counterSearch: "Searched for contradicting primary measurements and corrections; none found",
    independenceRoots: ["official-dataset"], notAlreadyResolved: true, duplicateCheck: "passed",
    evidence: [{ passage, source: "Official dataset", url: "https://example.test/data",
      retrievedAt: new Date(lockMs - 3600e3).toISOString(), locator: "table 1",
      passageSha256: ce.passageHash(passage) }] }, over || {}),
    prev || "GENESIS", { now: new Date(lockMs).toISOString() });
}

function setup(records, resolutions) {
  const store = new Map();
  store.set(KEY, JSON.stringify(records));
  if (resolutions) store.set(RES_KEY, JSON.stringify(resolutions));
  const els = {};
  function el(id) {
    if (!els[id]) els[id] = { id, value: "", checked: false, textContent: "",
      listeners: {},
      addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
      dispatch(type) { (this.listeners[type] || []).forEach(fn => fn()); } };
    return els[id];
  }
  ["pl-lock", "pl-output", "pl-resolve-id", "pl-resolve-outcome",
   "pl-resolve-rule-citation", "pl-resolve-condition", "pl-resolve-source",
   "pl-resolve-early", "pl-resolve-executed", "pl-resolve"].forEach(el);
  const sandbox = {
    console,
    document: { getElementById: id => els[id] || null },
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)) },
    window: { ApexPredictionLedger: pl, ApexCompetitiveEngine: ce } };
  vm.runInNewContext(UI, sandbox);
  return { els, store,
    savedResolutions() {
      const raw = store.get(RES_KEY);
      return raw ? JSON.parse(raw) : {}; },
    fill(id, outcome, over) {
      els["pl-resolve-id"].value = id;
      els["pl-resolve-outcome"].value = outcome;
      els["pl-resolve-source"].value = "Official dataset discontinuation notice";
      els["pl-resolve-condition"].value =
        "Dataset publisher announced discontinuation before the deadline";
      els["pl-resolve-executed"].checked = true;
      for (const [k, v] of Object.entries(over || {})) els[k].value = v;
      els["pl-resolve-outcome"].dispatch("change");
    },
    click() { els["pl-resolve"].dispatch("click"); },
    output() { return els["pl-output"].textContent; } };
}

test("panel controls: 0/1/void/tie selector, readonly auto-filled citation, condition field", () => {
  for (const v of ['value="1"', 'value="0"', 'value="void"', 'value="tie"'])
    assert.ok(HTML.includes(v), v);
  assert.match(HTML, /id="pl-resolve-rule-citation"[^>]*readonly/);
  assert.ok(HTML.includes('id="pl-resolve-condition"'));
  assert.match(HTML, /Void \(unscored, locked rule only\)/);
  assert.match(HTML, /never count toward Brier or gate N/);
  assert.match(HTML, /post-hoc void\/tie is refused and stays unresolved/);
});

test("valid void: citation auto-filled from locked rule, counts shown, Brier N not inflated", () => {
  const a = lock();
  const b = lock({ id: "pred-a9-2",
    proposition: "Measured value exceeds 20 by the deadline" }, a.hash);
  const ui = setup([a, b], { [a.id]: { outcome: 1, executedCheck: true,
    recordHash: a.hash, resolvedAt: new Date(deadlineMs + 60e3).toISOString(),
    checkSource: "Official dataset first release" } });
  ui.fill(b.id, "void");
  assert.strictEqual(ui.els["pl-resolve-rule-citation"].value, VOID_RULE,
    "citation auto-filled verbatim from the locked voidRule");
  /* A tampered/stale citation field is never trusted. */
  ui.els["pl-resolve-rule-citation"].value = "void if the result looks bad";
  ui.click();
  const saved = ui.savedResolutions()[b.id];
  assert.strictEqual(saved.outcome, "void");
  assert.strictEqual(saved.ruleCitation, VOID_RULE);
  assert.match(saved.ruleConditionEvidence, /discontinuation/);
  assert.strictEqual(saved.executedCheck, true);
  assert.strictEqual(saved.recordHash, b.hash);
  assert.match(ui.output(), /Void resolution recorded for pred-a9-2 \(unscored/);
  assert.match(ui.output(), /Resolved scored: 1 /);
  assert.match(ui.output(), /Voided \(unscored\): 1 \(pred-a9-2\) · Tied \(unscored\): 0/);
  assert.match(ui.output(), /never inflate scored N/);
  const s = pl.scoreResolved([a, b], ui.savedResolutions());
  assert.strictEqual(s.n, 1); assert.strictEqual(s.voidCount, 1);
});

test("valid tie: unscored, tied count shown, scored N stays 0", () => {
  const a = lock();
  const ui = setup([a]);
  ui.fill(a.id, "tie", { "pl-resolve-source": "Official dataset first release",
    "pl-resolve-condition": "Official value landed exactly on the threshold, a tie" });
  assert.strictEqual(ui.els["pl-resolve-rule-citation"].value, TIE_RULE);
  ui.click();
  const saved = ui.savedResolutions()[a.id];
  assert.strictEqual(saved.outcome, "tie");
  assert.strictEqual(saved.ruleCitation, TIE_RULE);
  assert.match(ui.output(), /Tie resolution recorded for pred-a9-1 \(unscored/);
  assert.match(ui.output(), /Resolved scored: 0 /);
  assert.match(ui.output(), /Voided \(unscored\): 0 · Tied \(unscored\): 1 \(pred-a9-1\)/);
  assert.match(ui.output(), /Unresolved: none/);
});

test("post-hoc void refused honestly: nothing saved, stays unresolved", () => {
  const a = lock({ voidRule: "no void under any circumstances; resolve true or false" });
  const ui = setup([a]);
  ui.fill(a.id, "void");
  ui.click();
  assert.match(ui.output(), /post-hoc void refused/);
  assert.match(ui.output(), /stays unresolved and unscored/);
  assert.deepStrictEqual(ui.savedResolutions(), {}, "refused void is not persisted");
  /* A refused void arriving via stored/imported resolutions is also
     displayed honestly on render, never counted as voided. */
  const ui2 = setup([a], { [a.id]: { outcome: "void", executedCheck: true,
    recordHash: a.hash, resolvedAt: new Date(deadlineMs + 60e3).toISOString(),
    checkSource: "Official dataset discontinuation notice",
    ruleCitation: a.voidRule,
    ruleConditionEvidence: "Dataset publisher announced discontinuation before the deadline" } });
  assert.match(ui2.output(), /Voided \(unscored\): 0/);
  assert.match(ui2.output(), /post-hoc void refused/);
  assert.match(ui2.output(), /Resolved scored: 0 /);
});

test("post-hoc tie refused honestly: deterministic locked tieRule", () => {
  const a = lock({ tieRule: "tie=false" });
  const ui = setup([a]);
  ui.fill(a.id, "tie");
  ui.click();
  assert.match(ui.output(), /post-hoc tie refused/);
  assert.deepStrictEqual(ui.savedResolutions(), {});
});

test("executed check and condition evidence are required for void/tie", () => {
  const a = lock();
  const unchecked = setup([a]);
  unchecked.fill(a.id, "void");
  unchecked.els["pl-resolve-executed"].checked = false;
  unchecked.click();
  assert.match(unchecked.output(), /executed-check confirmation required/);
  assert.deepStrictEqual(unchecked.savedResolutions(), {});

  const noCondition = setup([a]);
  noCondition.fill(a.id, "void", { "pl-resolve-condition": "it voided" });
  noCondition.click();
  assert.match(noCondition.output(), /requires rule-condition evidence/);
  assert.deepStrictEqual(noCondition.savedResolutions(), {});
});

test("binary resolution unchanged; void/tie counts render as zero", () => {
  const a = lock();
  const ui = setup([a]);
  assert.match(ui.output(), /Voided \(unscored\): 0 · Tied \(unscored\): 0/);
  ui.fill(a.id, "1", { "pl-resolve-source": "Official dataset first release" });
  assert.strictEqual(ui.els["pl-resolve-rule-citation"].value, "",
    "no citation is filled for a binary outcome");
  ui.click();
  const saved = ui.savedResolutions()[a.id];
  assert.strictEqual(saved.outcome, 1);
  assert.strictEqual(saved.ruleCitation, undefined);
  assert.strictEqual(saved.ruleConditionEvidence, undefined);
  assert.match(ui.output(), /Resolution recorded for pred-a9-1 \(outcome 1\)/);
  assert.match(ui.output(), /Resolved scored: 1 /);
});

test("auditor REJECT regression: forbidding locked rules refused in UI, nothing saved", () => {
  // Negation after void / negated void+unscored for a tie: the UI
  // must refuse these post-hoc resolutions exactly as scoring does.
  const a = lock({ voidRule: "void must never be used for this prediction" });
  const ui = setup([a]);
  ui.fill(a.id, "void");
  ui.click();
  assert.match(ui.output(), /post-hoc void refused/);
  assert.match(ui.output(), /stays unresolved and unscored/);
  assert.deepStrictEqual(ui.savedResolutions(), {}, "forbidden void is not persisted");

  const b = lock({ tieRule: "ties are not void and not unscored" });
  const ui2 = setup([b]);
  ui2.fill(b.id, "tie", { "pl-resolve-source": "Official dataset first release",
    "pl-resolve-condition": "Official value landed exactly on the threshold, a tie" });
  ui2.click();
  assert.match(ui2.output(), /post-hoc tie refused/);
  assert.deepStrictEqual(ui2.savedResolutions(), {}, "forbidden tie is not persisted");
});
