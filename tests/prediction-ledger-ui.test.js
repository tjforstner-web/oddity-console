"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("Prediction Ledger UI preserves corrupt bytes and refuses lock, import and export", async () => {
  const KEY = "apexvoidx-prediction-ledger-v1";
  const original = "{corrupt-prediction-ledger-bytes";
  let stored = original;
  let writeCount = 0;
  const handlers = {};
  function element(id) {
    return elements[id] || (elements[id] = {
      id, value: "", checked: true, disabled: false, files: [],
      textContent: "",
      addEventListener(type, fn) { handlers[id + ":" + type] = fn; },
      click() {},
      remove() {}
    });
  }
  const elements = {};
  const document = {
    getElementById: element,
    createElement: element,
    body: { appendChild() {} }
  };
  const window = {
    ApexPredictionLedger: {
      VERSION: "test",
      verifyLedger() { return { ok: true, errors: [] }; },
      scoreResolved() { return { n: 0, engine: null }; },
      lockPrediction() { throw new Error("lockPrediction must not run for corrupt storage"); }
    },
    ApexCompetitiveEngine: { passageHash() { return "0".repeat(64); } },
    ApexVoidXWriterElectionInstance: { assertCanMutate() { return true; } }
  };
  const localStorage = {
    getItem(key) { return key === KEY ? stored : null; },
    setItem(key, value) { writeCount++; stored = String(value); }
  };
  const source = fs.readFileSync(
    path.join(__dirname, "../site/assets/prediction-ledger-ui.js"), "utf8");
  vm.runInNewContext(source, {
    window, document, localStorage, Blob: class Blob {},
    URL: { createObjectURL() { return "blob:test"; }, revokeObjectURL() {} },
    setTimeout() {}, Date, JSON, console
  });

  assert.match(element("pl-output").textContent, /Prediction ledger unavailable/);
  handlers["pl-lock:click"]();
  assert.match(element("pl-output").textContent, /Not locked:.*JSON is unreadable/);

  element("pl-import").files = [{ text: () => Promise.resolve(JSON.stringify({ records: [] })) }];
  handlers["pl-import:change"]();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(element("pl-output").textContent, /Import refused:.*JSON is unreadable/);

  handlers["pl-export:click"]();
  assert.match(element("pl-output").textContent, /Export unavailable:.*JSON is unreadable/);
  assert.strictEqual(stored, original, "corrupt ledger bytes remain exact");
  assert.strictEqual(writeCount, 0, "no lock/import/export path writes replacement data");
});
