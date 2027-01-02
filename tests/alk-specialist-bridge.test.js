"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const adapterApi = require("../site/assets/alk-specialist-bridge.js");

function target() {
  const listeners = Object.create(null);
  return {
    addEventListener(type, fn) {
      (listeners[type] || (listeners[type] = [])).push(fn);
    },
    emit(type, detail) {
      (listeners[type] || []).forEach(fn => fn({ type, detail }));
    }
  };
}
function fixture() {
  const events = [];
  const bus = target();
  const adapter = adapterApi.createAdapter({
    eventTarget: bus,
    capture(record) {
      events.push(record);
      return { ok: true };
    }
  });
  adapter.attach();
  return { events, bus, adapter };
}

test("optional ALK adapter records only allowlisted component failure metadata", () => {
  const f = fixture();
  f.bus.emit("apexvoidx-component-failure", {
    component: "intelligence-experimental-loader",
    phase: "load-native-browsing.js",
    failureClass: "module-load",
    error: "PRIVATE SOURCE AND STACK TRACE"
  });
  assert.equal(f.events.length, 1);
  assert.equal(f.events[0].outcome, "failure");
  assert.equal(f.events[0].component, "intelligence-experimental-loader");
  assert.doesNotMatch(JSON.stringify(f.events), /PRIVATE SOURCE|STACK TRACE/);
  assert.equal(f.adapter.handleFailure({ detail: {
    component: "other", phase: "load", failureClass: "module-load"
  }}).ok, false);
  assert.equal(f.adapter.handleFailure({ detail: {
    component: "native-browsing",
    phase: "private-token-123",
    failureClass: "execution-error"
  }}).ok, false);
  assert.equal(f.adapter.handleFailure({ detail: {
    component: "intelligence-experimental-loader",
    phase: "load-possibility.js",
    failureClass: "module-load"
  }}).ok, true);
});

test("optional ALK adapter records recovery success, failure and abort as distinct outcomes", () => {
  const f = fixture();
  for (const [operation, status] of [
    ["restore-committed", "success"],
    ["restore-committed", "failure"],
    ["restore-committed", "aborted"]
  ]) {
    f.bus.emit("apexvoidx-recovery-operation-recorded", {
      origin: "native-core", operation, status,
      componentCount: 8, recordCount: 25,
      rawPackage: "PRIVATE RECOVERY JSON"
    });
  }
  assert.deepEqual(f.events.map(x => x.outcome).sort(),
    ["failure", "neutral", "success"]);
  assert.ok(f.events.every(x => x.component === "owner-recovery"));
  assert.doesNotMatch(JSON.stringify(f.events), /PRIVATE RECOVERY JSON/);
  assert.equal(f.adapter.handleRecovery({ detail: {
    origin: "native-core", operation: "invented", status: "success"
  }}).ok, false);
  assert.equal(f.adapter.handleRecovery({ detail: {
    origin: "native-core", operation: "package-validation", status: "success"
  }}).ok, false, "preflight validation is not projected into ALK");
  assert.equal(f.adapter.handleRecovery({ detail: {
    origin: "native-core", operation: "restore-prepared", status: "success"
  }}).ok, false, "pre-commit snapshot preparation is not projected into ALK");
  assert.equal(f.adapter.handleRecovery({ detail: {
    origin: "native-core", operation: "restore-committed",
    status: "success", componentCount: 101, recordCount: 0
  }}).ok, false);
});

test("specialist events allow fixed operations only and redact content, URLs and credentials", () => {
  const f = fixture();
  const cases = [
    ["unknowns-register", "assess"],
    ["unknowns-register", "resolve"],
    ["prediction-ledger", "lock"],
    ["prediction-ledger", "import"],
    ["intelligence-signals", "draft-save"],
    ["intelligence-signals", "promote"],
    ["scanner-history", "clear"],
    ["vault-store", "export"],
    ["learning-governance", "import"],
    ["native-store", "restore-commit"],
    ["beyond-frontier", "save"],
    ["possibility", "save"],
    ["superstructure", "save"],
    ["multiplication", "save"]
  ];
  cases.forEach(([specialist, operation]) => f.bus.emit(
    "apexvoidx-specialist-operation-recorded", {
      origin: "native-core", specialist, operation, status: "success",
      recordCount: 20, changedCount: 1,
      claim: "PRIVATE CLAIM", evidence: "PRIVATE EVIDENCE",
      url: "https://private.example/record", credential: "PRIVATE TOKEN"
    }));
  assert.equal(f.events.length, cases.length);
  assert.ok(f.events.every(x => x.outcome === "success"));
  assert.doesNotMatch(JSON.stringify(f.events),
    /PRIVATE CLAIM|PRIVATE EVIDENCE|private\.example|PRIVATE TOKEN/);
  for (const invalid of [
    { specialist: "unknowns-register", operation: "arbitrary", status: "success" },
    { specialist: "prediction-ledger", operation: "lock", status: "made-up" },
    { specialist: "prediction-ledger", operation: "lock", status: "success", recordCount: 50001 },
    { specialist: "intelligence-signals", operation: "promote", status: "success", origin: "untrusted" },
    { specialist: "__proto__", operation: "toString", status: "success" }
  ]) {
    assert.equal(f.adapter.handleSpecialist({ detail: {
      origin: "native-core", ...invalid
    }}).ok, false);
  }
});

test("Native Store creation event omits title-derived IDs and free-form source", () => {
  const f = fixture();
  f.bus.emit("apexvoidx-native-store-recorded-g07", {
    origin: "native-core", aiUsed: false,
    recordId: "private-title-derived-slug-abcdef123",
    source: "PRIVATE SOURCE https://private.example",
    createdAt: "2026-12-30T12:00:00Z",
    claim: "PRIVATE CLAIM"
  });
  assert.equal(f.events.length, 1);
  assert.equal(f.events[0].component, "native-store");
  assert.match(f.events[0].detail, /Record IDs, titles, claims, sources/);
  assert.doesNotMatch(JSON.stringify(f.events),
    /private-title-derived|PRIVATE SOURCE|private\.example|PRIVATE CLAIM/);
});

test("Native Browsing adapter verifies the local task chain and normalizes free-form stop text", () => {
  const priorBrowsing = Object.getOwnPropertyDescriptor(globalThis, "ApexNativeBrowsing");
  const priorStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const ledger = [{
    kind: "task-summary",
    taskSummary: {
      status: "succeeded", actionsRun: 4, newEvidence: 3,
      stopReason: "PRIVATE STOP REASON https://private.example/path"
    }
  }];
  globalThis.ApexNativeBrowsing = {
    migrateState: () => ({ ok: true, state: { ledger } }),
    chainValid: entries => Array.isArray(entries) && entries.length === 1
  };
  globalThis.localStorage = {
    getItem: key => key === "apexvoidx-native-browsing-v2"
      ? JSON.stringify({ ledger }) : null
  };
  try {
    const f = fixture();
    f.bus.emit("apexvoidx-native-browsing-finalized-g07", {
      taskStatus: "succeeded", ledgerLength: 1
    });
    assert.equal(f.events.length, 1);
    assert.equal(f.events[0].outcome, "success");
    assert.match(f.events[0].detail, /new evidence items 3/);
    assert.match(f.events[0].detail, /stop reason other/);
    assert.doesNotMatch(JSON.stringify(f.events),
      /PRIVATE STOP REASON|private\.example/);
  } finally {
    if (priorBrowsing) Object.defineProperty(globalThis, "ApexNativeBrowsing", priorBrowsing);
    else delete globalThis.ApexNativeBrowsing;
    if (priorStorage) Object.defineProperty(globalThis, "localStorage", priorStorage);
    else delete globalThis.localStorage;
  }
});
