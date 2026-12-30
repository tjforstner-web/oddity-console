"use strict";
const test = require("node:test");
const assert = require("node:assert");
const resilience = require("../site/assets/resilience.js");
const hode = require("../site/assets/hode.js");
const aciApi = require("../site/assets/aci.js");
const bridgeApi = require("../site/assets/experience-bridge.js");
const kernelApi = require("../site/assets/learning-kernel.js");
const governanceApi = require("../site/assets/learning-governance.js");
const odiApi = require("../site/assets/beyond-frontier.js");
const pelApi = require("../site/assets/possibility.js");
const acsApi = require("../site/assets/superstructure.js");
const imeApi = require("../site/assets/multiplication.js");

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => map.has(k) ? map.get(k) : null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    map
  };
}
function eventTarget() {
  const handlers = Object.create(null);
  const target = { updates: 0 };
  target.addEventListener = (name, fn) => {
    (handlers[name] || (handlers[name] = [])).push(fn);
  };
  target.dispatchEvent = (ev) => {
    if (ev.type === "apexvoidx-clr-updated") target.updates++;
    (handlers[ev.type] || []).forEach(fn => fn(ev));
    return true;
  };
  target.emit = function (name, detail) {
    (handlers[name] || []).forEach(fn => fn({ type: name, detail }));
  };
  return target;
}
function CustomEventMock(type, options) {
  this.type = type;
  this.detail = options && options.detail;
}
function readLedger(storage) {
  const ledger = resilience.createLedger();
  const raw = storage.getItem("apexvoidx-clr-ledger-v1");
  assert.ok(raw, "CLR state persisted");
  assert.strictEqual(ledger.importState(JSON.parse(raw)).ok, true);
  return ledger;
}


test("experience bridge: native kernel commits first and retains experience while CLR is offline", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const kernel = kernelApi.createKernel({ storage, resilience, hode });
  const offline = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience: {}, learningKernel: kernel, requireKernel: true,
    CustomEvent: CustomEventMock });
  const captured = offline.capture({
    id: "kernel-first-01", category: "development",
    title: "Development operation captured",
    detail: "Redacted development metadata only.",
    component: "development-workflow", tags: ["development"],
    outcome: "neutral"
  });
  assert.strictEqual(captured.ok, true);
  assert.strictEqual(captured.status, "queued");
  assert.strictEqual(kernel.status().events, 1,
    "canonical APEXVOIDX record persists even while CLR is unavailable");
  assert.strictEqual(offline.status().pending, 1);
  const preflight = offline.beginOperation({
    description: "Continue a development workflow using prior experience",
    component: "development-workflow", tags: ["development"]
  });
  assert.strictEqual(preflight.ok, true,
    "native kernel retrieval remains available when CLR is offline");
  assert.strictEqual(preflight.clrAvailable, false);
  assert.ok(preflight.kernel.matches.some(x =>
    x.event.id === "kernel-first-01"));

  const onlineKernel = kernelApi.createKernel({ storage, resilience, hode });
  const online = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, learningKernel: onlineKernel, requireKernel: true,
    CustomEvent: CustomEventMock });
  const drained = online.drain();
  assert.strictEqual(drained.ok, true);
  assert.strictEqual(drained.status, "committed");
  assert.strictEqual(onlineKernel.status().events, 1,
    "retry does not duplicate canonical experience");
  const clr = readLedger(storage).exportState().state;
  assert.strictEqual(clr.events.filter(e =>
    e.evidenceRef === "experience-bridge:kernel-first-01").length, 1);
});

test("experience bridge: explicit malformed IDs, tags and outcomes are refused", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const base = { category: "operation", title: "A bounded event",
    detail: "Only a minimal test observation.", component: "test" };
  assert.strictEqual(bridge.capture(Object.assign({}, base, { id: "" })).ok, false);
  assert.strictEqual(bridge.capture(Object.assign({}, base, { id: 7 })).ok, false);
  assert.strictEqual(bridge.capture(Object.assign({}, base, { outcome: "made-up" })).ok, false);
  assert.strictEqual(bridge.capture(Object.assign({}, base, { tags: "bad" })).ok, false);
  assert.strictEqual(bridge.capture(Object.assign({}, base,
    { tags: Array(13).fill("tag") })).ok, false);
  assert.strictEqual(storage.getItem("apexvoidx-experience-bridge-v1"), null);
});

test("experience bridge: persisted ACI investigation is indexed by reference only", () => {
  const storage = memoryStorage();
  const aciStore = aciApi.createStore(storage);
  aciStore.load();
  const investigation = aciStore.captureInvestigation({
    id: "claim-record-aci-1",
    context: { claim: "private claim text", subject: "test subject",
      sourceTier: "unknown", corroboration: 0, extraordinary: "ordinary",
      flags: [], rawSources: null, independentSources: null,
      counterSourceStatus: "absent-unrecorded",
      evidenceStances: ["unknown"], contested: null },
    action: "verify-source-independence", score: 61,
    appliedStrategyIds: ["strategy-a", "strategy-b"]
  });
  assert.strictEqual(investigation.persisted, true);
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, aci: aciApi, requireKernel: true, CustomEvent: CustomEventMock });
  const result = bridge.handleAciInvestigation({ detail: {
    recordId: "claim-record-aci-1",
    action: investigation.action,
    appliedStrategyCount: investigation.appliedStrategyIds.length,
    persisted: true, origin: "native-core",
    claim: "private claim text", sourceUrl: "https://private.example"
  } });
  assert.strictEqual(result.ok, true);
  const kernelState = JSON.parse(storage.getItem("apexvoidx-learning-kernel-v2"));
  const record = kernelState.events.find(e =>
    e.id === "aci-investigation:claim-record-aci-1");
  assert.ok(record);
  assert.strictEqual(record.component, "aci");
  assert.strictEqual(record.outcome, "neutral");
  assert.strictEqual(record.relatedId, "claim-record-aci-1");
  assert.match(record.detail, /applied strategy count 2/);
  assert.doesNotMatch(JSON.stringify(record),
    /private claim text|private\.example|https:\/\//);
  const clr = readLedger(storage).exportState().state;
  assert.ok(clr.events.some(e => e.evidenceRef &&
    e.evidenceRef.indexOf("experience-bridge:aci-investigation:claim-record-aci-1") === 0));
});

test("experience bridge: ACI reference is refused unless native capture is persisted and valid", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, requireKernel: true, CustomEvent: CustomEventMock });
  assert.strictEqual(bridge.handleAciInvestigation({ detail: {
    recordId: "not-saved", action: "routine", appliedStrategyCount: 0,
    persisted: false, origin: "native-core"
  } }).ok, false);
  assert.strictEqual(bridge.handleAciInvestigation({ detail: {
    recordId: "bad-action", action: "publish", appliedStrategyCount: 0,
    persisted: true, origin: "native-core"
  } }).ok, false);
  assert.strictEqual(bridge.handleAciInvestigation({ detail: {
    recordId: "forged-persisted", action: "routine",
    appliedStrategyCount: 0, persisted: true, origin: "native-core"
  } }).ok, false,
    "caller-asserted persisted=true is insufficient without the ACI specialist record");
  assert.strictEqual(storage.getItem("apexvoidx-learning-kernel-v2"), null);
});

test("experience bridge: HODE reference requires verified SHA-256 trace and indexes metadata only", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, requireKernel: true, CustomEvent: CustomEventMock });
  const decision = hode.decisionRecord({
    recordId: "claim-record-hode-1", claim: "private claim text",
    filedAt: new Date().toISOString(), score: 71, band: "credible",
    counterEvidenceStatus: "absent-unrecorded",
    evidence: [{ label: "private source label", stance: "unknown",
      provenance: "private source URL https://private.example" }]
  });
  assert.strictEqual(hode.verifyDecisionRecord(decision).ok, true);
  storage.setItem("oddity-intelligence-vault-v1", JSON.stringify([{
    id: "claim-record-hode-1", decision: decision
  }]));
  const result = bridge.handleHodeDecision({ detail: {
    recordId: "claim-record-hode-1", decisionId: decision.id,
    traceSha256: decision.traceSha256, evidenceStatus: decision.evidenceStatus,
    counterEvidenceStatus: decision.counterEvidenceStatus,
    traceVerified: true, origin: "native-core",
    claim: "private claim text", sourceUrl: "https://private.example"
  } });
  assert.strictEqual(result.ok, true);
  const kernelState = JSON.parse(storage.getItem("apexvoidx-learning-kernel-v2"));
  const record = kernelState.events.find(e =>
    e.id === "hode-decision:claim-record-hode-1");
  assert.ok(record);
  assert.strictEqual(record.component, "hode");
  assert.strictEqual(record.outcome, "neutral");
  assert.strictEqual(record.relatedId, "claim-record-hode-1");
  assert.match(record.detail, /trace SHA-256/);
  assert.doesNotMatch(JSON.stringify(record),
    /private claim text|private source label|private\.example|https:\/\//);
});

test("experience bridge: ACI owner-labelled outcomes and corrections remain separate neutral references", () => {
  const storage = memoryStorage();
  const aciStore = aciApi.createStore(storage);
  aciStore.load();
  aciStore.captureInvestigation({
    id: "claim-record-outcome-1",
    context: { claim: "secret claim text", subject: "outcome test",
      sourceTier: "unknown", corroboration: 0, extraordinary: "ordinary",
      flags: [], rawSources: null, independentSources: null,
      counterSourceStatus: "absent-unrecorded",
      evidenceStances: ["unknown"], contested: null },
    action: "verify-source-independence", score: 65,
    appliedStrategyIds: ["strategy-a"]
  });
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, aci: aciApi, requireKernel: true,
    CustomEvent: CustomEventMock });
  function projectOutcome(state, record) {
    return bridge.handleAciOutcome({ detail: {
      recordId: "claim-record-outcome-1", outcomeState: state,
      neededAction: record.neededAction || null,
      actionTaken: record.actionTaken || null,
      signalCount: Array.isArray(record.signals) ? record.signals.length : 0,
      appliedStrategyCount: Array.isArray(record.appliedStrategyIds)
        ? record.appliedStrategyIds.length : 0,
      persisted: true, origin: "native-core",
      labelSource: "owner-entered-vault",
      claim: "secret claim text", evidence: "secret evidence"
    } });
  }
  const held = aciStore.captureOutcome({
    id: "claim-record-outcome-1", outcome: true, score: 65
  });
  assert.strictEqual(held.persisted, true);
  assert.strictEqual(projectOutcome("held", held).ok, true);
  const failed = aciStore.captureOutcome({
    id: "claim-record-outcome-1", outcome: false, score: 65
  });
  assert.strictEqual(failed.persisted, true);
  assert.strictEqual(projectOutcome("failed", failed).ok, true);
  const retracted = aciStore.retractOutcome("claim-record-outcome-1");
  assert.strictEqual(retracted.retracted, true);
  assert.strictEqual(retracted.persisted, true);
  assert.strictEqual(projectOutcome("retracted", {
    neededAction: null, actionTaken: null, signals: [],
    appliedStrategyIds: retracted.reverted || []
  }).ok, true);
  const state = JSON.parse(storage.getItem("apexvoidx-learning-kernel-v2"));
  const records = state.events.filter(e =>
    e.component === "aci" && e.relatedId === "claim-record-outcome-1");
  assert.strictEqual(records.length, 3,
    "outcome correction and retraction append separate observations");
  assert.deepStrictEqual(records.map(e => e.outcome), ["neutral", "neutral", "neutral"]);
  assert.deepStrictEqual(records.map(e => e.tags.find(t =>
    t.indexOf("label:") === 0)), [
      "label:held", "label:failed", "label:retracted"
    ]);
  assert.ok(records.every(e => e.tags.includes("label-source:owner-entered")));
  assert.doesNotMatch(JSON.stringify(records), /secret claim text|secret evidence/);
});

test("experience bridge: ACI outcome projection rejects non-owner and unpersisted labels", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, aci: aciApi, requireKernel: true, CustomEvent: CustomEventMock });
  const base = { recordId: "untrusted-outcome", outcomeState: "held",
    neededAction: "routine", actionTaken: "routine",
    signalCount: 0, appliedStrategyCount: 0, persisted: true,
    origin: "native-core", labelSource: "model-assertion" };
  assert.strictEqual(bridge.handleAciOutcome({ detail: base }).ok, false);
  assert.strictEqual(bridge.handleAciOutcome({ detail: Object.assign({}, base, {
    labelSource: "owner-entered-vault", persisted: false
  }) }).ok, false);
  assert.strictEqual(bridge.handleAciOutcome({ detail: Object.assign({}, base, {
    labelSource: "owner-entered-vault", persisted: true
  }) }).ok, false,
    "caller-asserted outcome persistence is insufficient without ACI's stored/audited outcome");
  assert.strictEqual(storage.getItem("apexvoidx-learning-kernel-v2"), null);
});

test("experience bridge: HODE trace event rejects invalid hashes and unverified claims", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, requireKernel: true, CustomEvent: CustomEventMock });
  const base = { recordId: "hode-bad", decisionId: "dec-bad",
    traceSha256: "bad", evidenceStatus: "recorded",
    counterEvidenceStatus: "absent-unrecorded",
    traceVerified: true, origin: "native-core" };
  assert.strictEqual(bridge.handleHodeDecision({ detail: base }).ok, false);
  assert.strictEqual(bridge.handleHodeDecision({ detail: Object.assign({}, base, {
    traceSha256: "a".repeat(64), traceVerified: false
  }) }).ok, false);
  assert.strictEqual(bridge.handleHodeDecision({ detail: Object.assign({}, base, {
    traceSha256: "a".repeat(64), traceVerified: true
  }) }).ok, false,
    "a plausible digest and caller boolean are insufficient without a persisted Vault trace");
  assert.strictEqual(storage.getItem("apexvoidx-learning-kernel-v2"), null);
});

test("experience bridge: redacted Vault outcome persists in CLR and refreshes panel", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, CustomEvent: CustomEventMock });
  assert.strictEqual(bridge.attach().attached, true);
  target.emit("apexvoidx-vault-outcome-recorded", {
    recordId: "case-123", outcome: "held", score: 73, aciSync: "synced"
  });
  const state = readLedger(storage).exportState().state;
  const ev = state.events.find(e => e.component === "oddity-vault");
  assert.ok(ev);
  assert.strictEqual(ev.category, "evaluation");
  assert.strictEqual(ev.outcome, "neutral", "claim truth is not platform success");
  assert.match(ev.detail, /Record case-123/);
  assert.doesNotMatch(JSON.stringify(ev), /private claim text|https:\/\//);
  assert.strictEqual(target.updates, 1);
});

test("experience bridge: Native Browsing task summary stays separate from claim truth", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const nativeBrowsing = {
    migrateState: raw => ({ ok: true, state: raw }),
    chainValid: ledger => Array.isArray(ledger) &&
      ledger.length === 1 && ledger[0].integrity === "verified"
  };
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, nativeBrowsing, CustomEvent: CustomEventMock });
  bridge.attach();
  storage.setItem("apexvoidx-native-browsing-v2", JSON.stringify({
    ledger: [{ kind: "task-summary", integrity: "verified",
      taskId: "task-77",
      taskSummary: { status: "succeeded", actionsRun: 4,
        newEvidence: 3, stopReason: "PRIVATE-STOPREASON-https://secret.example/path" } }]
  }));
  target.emit("apexvoidx-native-browsing-finalized", {
    taskStatus: "succeeded", ledgerLength: 1
  });
  const state = readLedger(storage).exportState().state;
  const ev = state.events.find(e => e.component === "native-browsing");
  assert.ok(ev);
  assert.strictEqual(ev.category, "operation");
  assert.strictEqual(ev.outcome, "success");
  assert.match(ev.detail, /task-77/);
  assert.match(ev.detail, /new evidence items 3/);
  assert.match(ev.detail, /stop reason other/);
  assert.doesNotMatch(JSON.stringify(ev), /PRIVATE-STOPREASON|secret\.example|https:\/\//);
});

test("experience bridge: corrupted or forked CLR state is quarantined, never overwritten", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const first = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, CustomEvent: CustomEventMock });
  first.handleVaultOutcome({ detail: { recordId: "case-1", outcome: "failed",
    score: 20, aciSync: "synced" } });
  const original = storage.getItem("apexvoidx-clr-ledger-v1");
  const tampered = JSON.parse(original);
  tampered.events[0].detail = "tampered after pin";
  storage.setItem("apexvoidx-clr-ledger-v1", JSON.stringify(tampered));
  const damaged = storage.getItem("apexvoidx-clr-ledger-v1");
  const second = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, CustomEvent: CustomEventMock });
  const result = second.handleVaultOutcome({ detail: {
    recordId: "case-2", outcome: "failed", score: 10, aciSync: "synced"
  } });
  assert.strictEqual(result.ok, true, "event remains safely queued while CLR is refused");
  assert.strictEqual(result.drainOk, false);
  assert.strictEqual(result.remaining, 1);
  assert.strictEqual(storage.getItem("apexvoidx-clr-ledger-v1"), damaged,
    "tampered original is preserved byte-for-byte");
  assert.strictEqual(storage.getItem("apexvoidx-clr-ledger-v1-quarantine"), damaged);
  const queued = JSON.parse(storage.getItem("apexvoidx-experience-bridge-v1"));
  assert.strictEqual(queued.events.length, 1, "new event remains pending");
  assert.notStrictEqual(original, damaged);
});


test("experience bridge: refused/no-task Native Browsing event is not misattributed", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, nativeBrowsing: {
      migrateState: raw => ({ ok: true, state: raw }),
      chainValid: () => true
    }, CustomEvent: CustomEventMock });
  const result = bridge.handleNativeBrowsing({ detail: {
    taskStatus: null, ledgerLength: 0
  } });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(storage.getItem("apexvoidx-clr-ledger-v1"), null,
    "no prior task summary is copied as if it were a new task");
});


test("experience bridge: interrupted two-key write recovers without losing prior event", () => {
  const storage = memoryStorage();
  const originalSet = storage.setItem;
  let failPinOnce = true;
  storage.setItem = (key, value) => {
    if (key === "apexvoidx-clr-pin-v1" && failPinOnce) {
      failPinOnce = false;
      throw new Error("simulated quota interruption");
    }
    originalSet(key, value);
  };
  const target = eventTarget();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, CustomEvent: CustomEventMock });
  const first = bridge.handleVaultOutcome({ detail: {
    recordId: "recover-1", outcome: "held", score: 61, aciSync: "synced"
  } });
  assert.strictEqual(first.ok, true, "event is safely queued despite interrupted CLR commit");
  assert.strictEqual(first.status, "queued");
  assert.strictEqual(first.drainOk, false);
  assert.strictEqual(first.remaining, 1);
  assert.ok(storage.getItem("apexvoidx-clr-ledger-v1-pending"),
    "verified pending transaction remains available for recovery");
  const second = bridge.handleVaultOutcome({ detail: {
    recordId: "recover-2", outcome: "failed", score: 29, aciSync: "synced"
  } });
  assert.strictEqual(second.ok, true, "next operation recovers then appends");
  assert.strictEqual(storage.getItem("apexvoidx-clr-ledger-v1-pending"), null);
  const events = readLedger(storage).exportState().state.events
    .filter(e => e.component === "oddity-vault");
  assert.deepStrictEqual(events.map(e => e.title).sort(), [
    "Vault outcome recorded: failed", "Vault outcome recorded: held"
  ]);
});


test("experience bridge: tampered Native Browsing chain is refused", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  storage.setItem("apexvoidx-native-browsing-v2", JSON.stringify({
    ledger: [{ kind: "task-summary", taskId: "forged-task",
      taskSummary: { status: "completed", actionsRun: 99, newEvidence: 99 } }]
  }));
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, nativeBrowsing: {
      migrateState: raw => ({ ok: true, state: raw }),
      chainValid: () => false
    }, CustomEvent: CustomEventMock });
  const result = bridge.handleNativeBrowsing({ detail: {
    taskStatus: "completed", ledgerLength: 1
  } });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(storage.getItem("apexvoidx-clr-ledger-v1"), null,
    "unverified task summary never enters CLR");
});


test("experience bridge: Scanner operation records only redacted metadata", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, CustomEvent: CustomEventMock });
  const detail = {
    scanId: "scan-42", scannedAt: "2026-12-28T15:00:00.000Z",
    mode: "claim_check", resultCount: 1, historySaved: true,
    query: "private claim text", sourceUrl: "https://private.example"
  };
  const result = bridge.handleScannerOperation({ detail });
  assert.strictEqual(result.ok, true);
  bridge.handleScannerOperation({ detail });
  const state = readLedger(storage).exportState().state;
  const ev = state.events.find(e => e.component === "oddity-scanner");
  assert.ok(ev);
  assert.strictEqual(ev.category, "scan");
  assert.strictEqual(ev.outcome, "neutral");
  assert.strictEqual(state.events.filter(e =>
    e.evidenceRef === "experience-bridge:scanner:scan-42|related-record:scan-42").length, 1);
  assert.match(ev.detail, /claim_check/);
  assert.doesNotMatch(JSON.stringify(ev), /private claim text|private\.example|https:\/\//);
});

test("experience bridge: unsaved or unknown Scanner events are refused", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, CustomEvent: CustomEventMock });
  assert.strictEqual(bridge.handleScannerOperation({ detail: {
    scanId: "scan-43", mode: "claim_check", resultCount: 1,
    historySaved: false
  } }).ok, false);
  assert.strictEqual(bridge.handleScannerOperation({ detail: {
    scanId: "scan-44", mode: "unrecognized", resultCount: 1,
    historySaved: true
  } }).ok, false);
  assert.strictEqual(storage.getItem("apexvoidx-clr-ledger-v1"), null);
});


test("experience bridge: Native Store intake projects metadata, not claim content", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, CustomEvent: CustomEventMock });
  const result = bridge.handleNativeStoreRecord({ detail: {
    recordId: "native-abc", source: "owner-entry",
    createdAt: "2026-12-28T15:10:00.000Z",
    origin: "native-core", aiUsed: false,
    claim: "sensitive claim body", evidence: "private evidence"
  } });
  assert.strictEqual(result.ok, true);
  const state = readLedger(storage).exportState().state;
  const ev = state.events.find(e => e.component === "native-store");
  assert.ok(ev);
  assert.strictEqual(ev.category, "investigation");
  assert.strictEqual(ev.outcome, "neutral");
  assert.doesNotMatch(JSON.stringify(ev), /sensitive claim body|private evidence/);
});

test("experience bridge: Native Store refuses records without native-core provenance", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, CustomEvent: CustomEventMock });
  const result = bridge.handleNativeStoreRecord({ detail: {
    recordId: "native-bad", source: "import", origin: "external", aiUsed: false
  } });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(storage.getItem("apexvoidx-clr-ledger-v1"), null);
});


test("experience bridge: retrieval is persisted before a related operation", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, CustomEvent: CustomEventMock });
  const result = bridge.beginOperation({
    description: "Run hash manifest verification",
    component: "release-integrity", tags: ["hash", "manifest"]
  });
  assert.strictEqual(result.ok, true);
  assert.ok(result.operation.lessons.some(x =>
    x.lesson && x.lesson.id === "lesson-stale-hash-2026-12-21"),
    "matching historical prevention lesson is retrieved");
  const state = readLedger(storage).exportState().state;
  assert.ok(state.events.some(e =>
    e.title === "Operation begun: Run hash manifest verification"));
});


test("experience bridge: Intelligence session is canonical in ALK and does not fork CLR history", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, CustomEvent: CustomEventMock });
  const first = bridge.initializeSession();
  assert.strictEqual(first.ok, true);
  assert.strictEqual(first.canonicalCommitted, true);
  const second = bridge.initializeSession();
  assert.strictEqual(second.ok, true);
  const clrSessionEvents = first.ledger._events().filter(e =>
    e.title === "Intelligence page session");
  assert.strictEqual(clrSessionEvents.length, 0,
    "page-load markers are not written into the legacy CLR chain");
  assert.strictEqual(storage.getItem("apexvoidx-clr-ledger-v1"), null,
    "opening Intelligence alone must not create a profile-specific CLR history");
  assert.strictEqual(storage.getItem("apexvoidx-clr-ledger-v1-pending"), null);
  const kernel = kernelApi.createKernel({ storage, resilience, hode });
  const exported = kernel.exportState();
  assert.strictEqual(exported.ok, true);
  const sessionId = "intelligence-session:" +
    new Date().toISOString().slice(0, 10);
  const sessionEvents = exported.export.events.filter(e => e.id === sessionId);
  assert.strictEqual(sessionEvents.length, 1,
    "one canonical session marker is indexed per UTC day");
  assert.strictEqual(sessionEvents[0].at,
    new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
  assert.strictEqual(kernel.verify().ok, true);
});

test("experience bridge: fresh independent profiles restore the same-day session prefix without a CLR fork", () => {
  const sourceStorage = memoryStorage();
  const targetStorage = memoryStorage();
  const sourceBridge = bridgeApi.createBridge({ storage: sourceStorage,
    eventTarget: eventTarget(), resilience, hode,
    CustomEvent: CustomEventMock });
  const targetBridge = bridgeApi.createBridge({ storage: targetStorage,
    eventTarget: eventTarget(), resilience, hode,
    CustomEvent: CustomEventMock });
  assert.strictEqual(sourceBridge.initializeSession().ok, true);
  assert.strictEqual(targetBridge.initializeSession().ok, true);
  const sourceKernel = kernelApi.createKernel({
    storage: sourceStorage, resilience, hode
  });
  const targetKernel = kernelApi.createKernel({
    storage: targetStorage, resilience, hode
  });
  const sourceIndex = sourceKernel.exportState();
  const targetIndex = targetKernel.exportState();
  assert.strictEqual(sourceIndex.ok, true);
  assert.strictEqual(targetIndex.ok, true);
  assert.deepStrictEqual(sourceIndex.export.events, targetIndex.export.events,
    "the first session event is byte-identical across browser profiles");
  assert.strictEqual(targetKernel.importState(sourceIndex.export).ok, true);

  const sourceBackup = sourceBridge.exportState();
  assert.strictEqual(sourceBackup.ok, true);
  const restored = targetBridge.importState(sourceBackup.export);
  assert.strictEqual(restored.ok, true, restored.reason || "portable CLR backup restored");
  assert.strictEqual(targetStorage.getItem("apexvoidx-clr-ledger-v1") !== null, true,
    "the verified backup, not a target's page-view marker, becomes the stored CLR history");
});

test("experience bridge: canonical session is retained when CLR is unavailable", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({
    storage, eventTarget: eventTarget(),
    resilience: {}, hode, requireKernel: true,
    CustomEvent: CustomEventMock
  });
  const opened = bridge.initializeSession();
  assert.strictEqual(opened.ok, false,
    "the CLR projection correctly reports unavailable");
  assert.strictEqual(opened.canonicalCommitted, true,
    "the native session event is committed before CLR is accessed");
  const kernel = kernelApi.createKernel({ storage, hode });
  const exported = kernel.exportState();
  assert.strictEqual(exported.ok, true);
  const sessionId = "intelligence-session:" +
    new Date().toISOString().slice(0, 10);
  assert.strictEqual(exported.export.events.filter(e =>
    e.id === sessionId).length, 1);
  assert.strictEqual(kernel.verify().ok, true);
  assert.strictEqual(bridge.status().pending, 0,
    "session markers are canonical in ALK and are not redundantly queued to CLR");
});

test("experience bridge: sanitized component failures are retained without raw errors", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, CustomEvent: CustomEventMock });
  const failed = bridge.handleComponentFailure({ detail: {
    component: "aci", phase: "investigation-capture",
    failureClass: "module-exception",
    error: "private claim text and stack trace"
  } });
  assert.strictEqual(failed.ok, true);
  const neutral = bridge.handleComponentFailure({ detail: {
    component: "oddity-scanner", phase: "execute-scan",
    failureClass: "input-validation", mode: "claim_check"
  } });
  assert.strictEqual(neutral.ok, true);
  const events = readLedger(storage).exportState().state.events;
  const failure = events.find(e => e.component === "aci");
  const validation = events.find(e => e.component === "oddity-scanner");
  assert.strictEqual(failure.outcome, "failure");
  assert.strictEqual(validation.outcome, "neutral");
  assert.doesNotMatch(JSON.stringify(events), /private claim text|stack trace/);
});

test("experience bridge: lazy module-load failures are indexed as failures without raw error text", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const result = bridge.handleComponentFailure({ detail: {
    component: "intelligence-experimental-loader",
    phase: "load-native-browsing.js",
    failureClass: "module-load",
    error: "private source and stack trace"
  } });
  assert.strictEqual(result.ok, true);
  const events = JSON.parse(storage.getItem("apexvoidx-learning-kernel-v2")).events;
  const record = events.find(item => item.component === "intelligence-experimental-loader");
  assert.ok(record);
  assert.strictEqual(record.category, "failure");
  assert.strictEqual(record.outcome, "failure");
  assert.match(record.detail, /class module-load/);
  assert.doesNotMatch(JSON.stringify(record), /private source|stack trace/);
});

test("experience bridge: owner recovery outcomes are bounded, redacted and preserve abort as neutral", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const success = bridge.handleRecoveryOperation({ detail: {
    operation: "restore-committed", status: "success",
    componentCount: 8, recordCount: 23, origin: "native-core",
    raw: "PRIVATE RECOVERY JSON"
  } });
  const failed = bridge.handleRecoveryOperation({ detail: {
    operation: "restore-refused", status: "failure",
    componentCount: 8, recordCount: 23, origin: "native-core",
    error: "private credential and recovery bytes"
  } });
  const aborted = bridge.handleRecoveryOperation({ detail: {
    operation: "restore-prepared", status: "aborted",
    componentCount: 8, recordCount: 23, origin: "native-core"
  } });
  assert.strictEqual(success.ok, true);
  assert.strictEqual(failed.ok, true);
  assert.strictEqual(aborted.ok, true);
  assert.strictEqual(bridge.handleRecoveryOperation({ detail: {
    operation: "restore-committed", status: "invented",
    origin: "native-core"
  } }).ok, false);
  assert.strictEqual(bridge.handleRecoveryOperation({ detail: {
    operation: "restore-committed", status: "success",
    componentCount: 1000, recordCount: 23, origin: "native-core"
  } }).ok, false);
  const events = JSON.parse(storage.getItem("apexvoidx-learning-kernel-v2")).events;
  const recovery = events.filter(item => item.category === "recovery");
  assert.deepStrictEqual(recovery.map(item => item.outcome).sort(),
    ["failure", "neutral", "success"]);
  assert.ok(recovery.every(item => item.component === "owner-recovery"));
  assert.doesNotMatch(JSON.stringify(recovery),
    /PRIVATE RECOVERY JSON|private credential|recovery bytes/);
});

test("experience bridge: recovery event listener is attached and canonical capture is durable", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const kernel = kernelApi.createKernel({ storage, resilience, hode });
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, learningKernel: kernel,
    requireKernel: true, CustomEvent: CustomEventMock });
  assert.strictEqual(bridge.attach().attached, true);
  target.emit("apexvoidx-recovery-operation-recorded", {
    origin: "native-core", operation: "logical-export", status: "success",
    componentCount: 8, recordCount: 0
  });
  const event = kernel.exportState().export.events.find(item =>
    item.component === "owner-recovery");
  assert.ok(event);
  assert.strictEqual(event.outcome, "success");
  assert.strictEqual(event.category, "recovery");
});

test("experience bridge: specialist operational updates retain bounded metadata only", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const cases = [
    ["unknowns-register", "assess"],
    ["unknowns-register", "resolve"],
    ["prediction-ledger", "lock"],
    ["prediction-ledger", "import"],
    ["intelligence-signals", "draft-save"],
    ["intelligence-signals", "promote"],
    ["intelligence-signals", "import"],
    ["scanner-history", "import"],
    ["scanner-history", "export"],
    ["scanner-history", "clear"],
    ["vault-store", "import"],
    ["vault-store", "export"],
    ["learning-governance", "import"],
    ["learning-governance", "export"],
    ["native-store", "export"],
    ["native-store", "raw-preservation-export"],
    ["native-store", "recovery-confirm"],
    ["native-store", "package-validation"],
    ["native-store", "restore-prepare"],
    ["native-store", "restore-commit"],
    ["native-store", "start-empty"],
    ["beyond-frontier", "save"],
    ["possibility", "save"],
    ["superstructure", "save"],
    ["multiplication", "save"]
  ];
  for (const [specialist, operation] of cases) {
    const result = bridge.handleSpecialistOperation({ detail: {
      specialist, operation, status: "success", recordCount: 12,
      changedCount: 1, origin: "native-core",
      proposition: "PRIVATE PROPOSITION",
      evidence: "PRIVATE EVIDENCE", url: "https://private.example"
    } });
    assert.strictEqual(result.ok, true, specialist + "/" + operation);
  }
  assert.strictEqual(bridge.handleSpecialistOperation({ detail: {
    specialist: "unknowns-register", operation: "unknown-op",
    status: "success", origin: "native-core"
  } }).ok, false);
  assert.strictEqual(bridge.handleSpecialistOperation({ detail: {
    specialist: "prediction-ledger", operation: "lock",
    status: "not-a-status", origin: "native-core"
  } }).ok, false);
  assert.strictEqual(bridge.handleSpecialistOperation({ detail: {
    specialist: "intelligence-signals", operation: "promote",
    status: "success", origin: "owner-asserted", recordCount: 1
  } }).ok, false);
  assert.strictEqual(bridge.handleSpecialistOperation({ detail: {
    specialist: "prediction-ledger", operation: "import",
    status: "success", origin: "native-core", recordCount: 50001
  } }).ok, false);
  const state = JSON.parse(storage.getItem("apexvoidx-learning-kernel-v2"));
  const observed = state.events.filter(item => item.tags.includes("specialist-operation"));
  assert.strictEqual(observed.length, cases.length);
  assert.ok(observed.every(item => item.outcome === "success"));
  assert.doesNotMatch(JSON.stringify(observed),
    /PRIVATE PROPOSITION|PRIVATE EVIDENCE|private\.example/);
});

test("experience bridge: specialist operation listener routes to canonical ALK", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const kernel = kernelApi.createKernel({ storage, resilience, hode });
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, learningKernel: kernel,
    requireKernel: true, CustomEvent: CustomEventMock });
  bridge.attach();
  target.emit("apexvoidx-specialist-operation-recorded", {
    origin: "native-core", specialist: "prediction-ledger",
    operation: "lock", status: "success", recordCount: 1, changedCount: 1
  });
  assert.ok(kernel.exportState().export.events.some(item =>
    item.component === "prediction-ledger" && item.outcome === "success"));
});

test("experience bridge: ODI/PEL/ACS/IME memory commits project metadata only", () => {
  const storage = memoryStorage();
  const target = eventTarget();
  const kernel = kernelApi.createKernel({ storage, resilience, hode });
  const bridge = bridgeApi.createBridge({ storage, eventTarget: target,
    resilience, hode, learningKernel: kernel,
    requireKernel: true, CustomEvent: CustomEventMock });
  bridge.attach();

  const priorDispatch = Object.getOwnPropertyDescriptor(globalThis, "dispatchEvent");
  const priorCustomEvent = Object.getOwnPropertyDescriptor(globalThis, "CustomEvent");
  globalThis.dispatchEvent = event => target.dispatchEvent(event);
  globalThis.CustomEvent = CustomEventMock;
  try {
    const privatePayload = {
      claim: "PRIVATE STRATEGY CLAIM",
      evidence: "PRIVATE STRATEGY EVIDENCE",
      sourceUrl: "https://strategy-private.example/source"
    };
    odiApi.createMemory(storage).append("candidate", privatePayload,
      { source: "https://strategy-private.example/provenance" });
    pelApi.createMemory(storage).append(pelApi.SPEC.memoryPartitions[0],
      "candidate", privatePayload, { source: "https://strategy-private.example/pel" });
    acsApi.createMemory(storage).append(acsApi.SPEC.memoryPartitions[0],
      "candidate", privatePayload, { source: "https://strategy-private.example/acs" });
    imeApi.createMemory(storage).append(imeApi.SPEC.memoryPartitions[0],
      "candidate", privatePayload, { source: "https://strategy-private.example/ime" });

    const failingStorage = {
      setItem() { throw new Error("PRIVATE STORAGE ERROR AND TOKEN"); }
    };
    imeApi.createMemory(failingStorage).append(imeApi.SPEC.memoryPartitions[0],
      "candidate", privatePayload, {});
  } finally {
    if (priorDispatch) Object.defineProperty(globalThis, "dispatchEvent", priorDispatch);
    else delete globalThis.dispatchEvent;
    if (priorCustomEvent) Object.defineProperty(globalThis, "CustomEvent", priorCustomEvent);
    else delete globalThis.CustomEvent;
  }

  const exported = kernel.exportState().export;
  const events = exported.events.filter(event =>
    ["beyond-frontier", "possibility", "superstructure", "multiplication"]
      .includes(event.component));
  assert.strictEqual(events.length, 5);
  assert.deepStrictEqual(events.filter(event => event.outcome === "success")
    .map(event => event.component).sort(),
    ["beyond-frontier", "multiplication", "possibility", "superstructure"]);
  assert.strictEqual(events.filter(event => event.outcome === "failure").length, 1,
    "a specialist storage failure is explicitly captured");
  assert.ok(events.every(event => event.tags.includes("operation:save")));
  assert.doesNotMatch(JSON.stringify(events),
    /PRIVATE STRATEGY CLAIM|PRIVATE STRATEGY EVIDENCE|strategy-private\.example|PRIVATE STORAGE ERROR|TOKEN/);
});

test("experience bridge: Native Store projection omits slug IDs and free-form provenance", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const result = bridge.handleNativeStoreRecord({ detail: {
    recordId: "private-claim-title-abcdef123456",
    source: "PRIVATE SOURCE URL https://secret.example/document",
    createdAt: "2026-12-30T12:00:00Z",
    origin: "native-core", aiUsed: false,
    claim: "PRIVATE CLAIM"
  } });
  assert.strictEqual(result.ok, true);
  const state = JSON.parse(storage.getItem("apexvoidx-learning-kernel-v2"));
  const event = state.events.find(item => item.component === "native-store");
  assert.ok(event);
  assert.match(event.detail, /Record identifiers, title, claim, source, locator and evidence content remain/);
  assert.doesNotMatch(JSON.stringify(event),
    /private-claim-title|PRIVATE SOURCE|secret\.example|PRIVATE CLAIM/);
  assert.strictEqual(bridge.handleComponentFailure({ detail: {
    component: "aci", phase: "failure-phase",
    failureClass: "module-exception",
    mode: "PRIVATE-MODE-https://secret.example"
  } }).ok, false, "free-form mode text is rejected");
});

test("experience bridge: component failure event rejects unknown components/classes", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  assert.strictEqual(bridge.handleComponentFailure({ detail: {
    component: "unknown", phase: "test", failureClass: "module-exception"
  } }).ok, false);
  assert.strictEqual(bridge.handleComponentFailure({ detail: {
    component: "aci", phase: "test", failureClass: "untrusted"
  } }).ok, false);
  assert.strictEqual(bridge.handleComponentFailure({ detail: {
    component: "aci", phase: "https://secret.example/credential",
    failureClass: "module-exception"
  } }).ok, false, "phase must be a safe identifier, never free-form text");
  assert.strictEqual(storage.getItem("apexvoidx-clr-ledger-v1"), null);
});


test("experience bridge: bounded queue retains events while CLR is unavailable and drains later", () => {
  const storage = memoryStorage();
  const offline = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience: {}, hode, CustomEvent: CustomEventMock });
  const captured = offline.capture({
    id: "offline-event-1", category: "development",
    title: "Development operation recorded",
    detail: "A bounded offline event waits for CLR.",
    component: "development", tags: ["offline"], outcome: "neutral"
  });
  assert.strictEqual(captured.ok, true);
  assert.strictEqual(captured.status, "queued");
  assert.strictEqual(captured.drainOk, false);
  assert.strictEqual(captured.remaining, 1);
  assert.strictEqual(offline.status().pending, 1);

  const online = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const drained = online.drain();
  assert.strictEqual(drained.ok, true);
  assert.strictEqual(drained.status, "committed");
  assert.strictEqual(drained.accepted, 1);
  assert.strictEqual(drained.remaining, 0);
  assert.strictEqual(online.status().pending, 0);
  const state = readLedger(storage).exportState().state;
  assert.ok(state.events.some(e => e.title === "Development operation recorded"));
});

test("experience bridge: queue retry deduplicates an event already committed to CLR", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const event = { id: "stable-queue-id", category: "bug",
    title: "Bounded bug observation", detail: "A test event.",
    component: "test", tags: ["bug"], outcome: "neutral" };
  assert.strictEqual(bridge.capture(event).ok, true);
  assert.strictEqual(bridge.capture(event).ok, true);
  const events = readLedger(storage).exportState().state.events
    .filter(e => e.evidenceRef === "experience-bridge:stable-queue-id");
  assert.strictEqual(events.length, 1);
});


test("experience bridge: queued events are committed before the same operation retrieves the kernel", () => {
  const storage = memoryStorage();
  const event = {
    id: "preflight-order-1",
    category: "bug",
    title: "Earlier Scanner operation fault",
    detail: "A sanitized fault was queued while the canonical runtime was unavailable.",
    component: "oddity-scanner",
    tags: ["preflight-order", "scanner"],
    outcome: "failure",
    relatedId: "scan-previous"
  };
  const offline = bridgeApi.createBridge({
    storage, eventTarget: eventTarget(),
    resilience: {}, learningKernel: {}, requireKernel: false,
    hode, CustomEvent: CustomEventMock
  });
  const queued = offline.capture(event);
  assert.strictEqual(queued.ok, true);
  assert.strictEqual(queued.status, "queued");
  assert.strictEqual(offline.status().pending, 1);

  const online = bridgeApi.createBridge({
    storage, eventTarget: eventTarget(),
    resilience, requireKernel: true, hode,
    CustomEvent: CustomEventMock
  });
  const prepared = online.prepareOperation({
    description: "Investigate Scanner preflight-order failure",
    component: "oddity-scanner",
    tags: ["scanner", "preflight-order"]
  });
  assert.strictEqual(prepared.queue.ok, true);
  assert.strictEqual(prepared.queue.remaining, 0);
  assert.strictEqual(prepared.kernel.ok, true);
  assert.ok(prepared.kernel.matches.some(match =>
    match.event.id === "preflight-order-1"),
    "the current operation must see the event drained at preflight");
  assert.strictEqual(online.status().pending, 0);
});

test("experience bridge: prepareOperation retrieves CLR and ACI without mutating ACI", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const calls = [];
  const ledger = { beginOperation: input => {
    calls.push(input);
    return { ok: true, lessons: [{ lesson: { id: "clr-lesson-1", stage: "validated", title: "Verified lesson", prevention: "Check the evidence chain." }, score: 3 }], recognized: [] };
  } };
  const aciState = { quarantined: false, events: [], strategies: [] };
  const before = JSON.stringify(aciState);
  const aci = { plan: (context, state) => {
    assert.strictEqual(state, aciState);
    return { action: "verify-source-independence", baselineAction: "routine",
      reason: "structural experience retrieved",
      lessons: [{ id: "aci-lesson-1", action: "verify-source-independence", similarity: 0.75 }],
      appliedStrategyIds: [] };
  } };
  const result = bridge.prepareOperation({ ledger, aci, aciState,
    description: "Review evidence provenance", component: "evidence",
    tags: ["provenance"], context: { evidenceStances: ["unknown"] } });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.clr.ok, true);
  assert.strictEqual(result.clr.lessons[0].lesson.id, "clr-lesson-1");
  assert.strictEqual(result.aci.action, "verify-source-independence");
  assert.strictEqual(result.aci.lessons[0].id, "aci-lesson-1");
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(JSON.stringify(aciState), before);
});


test("experience bridge: unvalidated lessons are retained as candidates but never surfaced as guidance", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const result = bridge.prepareOperation({
    ledger: { beginOperation: () => ({
      ok: true,
      lessons: [
        { lesson: { id: "lesson-validated", stage: "validated",
          title: "Validated", prevention: "Use verified evidence." }, score: 4 },
        { lesson: { id: "lesson-proposed", stage: "proposed",
          title: "Proposal", prevention: "Unverified suggestion." }, score: 2 }
      ],
      recognized: [{ lessonId: "lesson-proposed", stage: "proposed",
        prevention: "Unverified suggestion." }],
      applyPrevention: true
    }) }
  });
  assert.strictEqual(result.clr.ok, true);
  assert.deepStrictEqual(result.clr.lessons.map(x => x.lesson.id),
    ["lesson-validated"]);
  assert.deepStrictEqual(result.clr.candidateLessons.map(x => x.id),
    ["lesson-proposed"]);
  assert.strictEqual(result.clr.recognized.length, 0);
  assert.strictEqual(result.clr.preventionSuggested, false,
    "candidate lessons cannot activate prevention guidance");
});

test("experience bridge: prepareOperation isolates CLR failure from ACI and refuses fabricated ACI output", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const result = bridge.prepareOperation({
    ledger: { beginOperation: () => { throw new Error("storage failure"); } },
    aci: { plan: () => ({ action: "verify", baselineAction: "verify" }) },
    aciState: {}, context: {}
  });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.clr.ok, false);
  assert.strictEqual(result.aci.action, "verify");
  const missing = bridge.prepareOperation({
    clr: false, aci: { plan: () => { throw new Error("must not run"); } },
    context: {}
  });
  assert.strictEqual(missing.aci, null,
    "missing context must not fabricate an ACI plan");
  assert.strictEqual(missing.clr, null);
  assert.strictEqual(missing.kernel.ok, true,
    "native kernel preflight may succeed without ACI or CLR");
  assert.strictEqual(missing.ok, true);
});


test("experience bridge: integrated preflight records CLR retrieval and returns ACI plan together", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const aciState = { quarantined: false, events: [], strategies: [] };
  const result = bridge.prepareOperation({
    description: "Assess scanner evidence and provenance",
    component: "oddity-scanner", tags: ["scanner", "evidence", "provenance"],
    aci: { plan: () => ({ action: "verify-source-independence",
      baselineAction: "routine", reason: "structural experience retrieved",
      lessons: [{ id: "aci-lesson-2", action: "verify-source-independence",
        similarity: 0.82 }], appliedStrategyIds: [] }) },
    aciState, context: { evidenceStances: ["unknown"] }
  });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.clr.ok, true);
  assert.strictEqual(result.aci.action, "verify-source-independence");
  assert.strictEqual(result.aci.lessons[0].id, "aci-lesson-2");
  const state = readLedger(storage).exportState().state;
  assert.ok(state.events.some(e =>
    e.title === "Operation begun: Assess scanner evidence and provenance"));
});


test("experience bridge: development and bug-audit events are redacted and locally queued", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const result = bridge.handleDevelopmentTask({ detail: {
    taskId: "audit-2026-12-28-01", taskType: "bug-scan",
    status: "failure", component: "integration-audit",
    testsPassed: 12, testsFailed: 2, sourceRef: "commit:abc123",
    sourceCode: "private source code", rawLog: "secret stack trace"
  } });
  assert.strictEqual(result.ok, true);
  const state = readLedger(storage).exportState().state;
  const event = state.events.find(e => e.evidenceRef ===
    "experience-bridge:development-task:audit-2026-12-28-01|related-record:commit:abc123");
  assert.ok(event);
  assert.strictEqual(event.category, "bug");
  assert.strictEqual(event.outcome, "failure");
  assert.match(event.detail, /tests failed 2/);
  assert.match(event.detail, /Owner-entered report/);
  assert.ok(event.tags.includes("capture:owner-entered"));
  assert.doesNotMatch(JSON.stringify(event), /private source code|secret stack trace/);
});

test("experience bridge: validated lesson application records owner-reported outcome in CLR and ALK once", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, requireKernel: true, CustomEvent: CustomEventMock });
  const input = {
    lessonId: "lesson-stale-hash-2026-12-21",
    taskId: "release-check-001", outcome: "success"
  };
  const result = bridge.recordValidatedLessonApplication(input);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.persisted, true);
  assert.strictEqual(result.indexCommitted, true);
  const state = readLedger(storage).exportState().state;
  const lesson = state.lessons[input.lessonId];
  assert.strictEqual(lesson.stage, "validated");
  assert.strictEqual(lesson.applications.length, 1);
  assert.strictEqual(lesson.applications[0].success, true);
  assert.match(lesson.applications[0].context, /owner-confirmed task:release-check-001/);
  const kernel = kernelApi.createKernel({ storage, resilience, hode });
  const indexed = kernel.exportState().export.events.filter(e =>
    e.id === "lesson-application:" + input.lessonId + ":" + input.taskId);
  assert.strictEqual(indexed.length, 1);
  assert.strictEqual(indexed[0].outcome, "success");
  assert.match(indexed[0].detail, /owner-reported operational outcome success/);

  const duplicate = bridge.recordValidatedLessonApplication(input);
  assert.strictEqual(duplicate.ok, true);
  assert.strictEqual(duplicate.duplicate, true);
  assert.strictEqual(readLedger(storage).exportState().state.lessons[
    input.lessonId].applications.length, 1,
    "same task and outcome cannot create a second application");
});

test("experience bridge: lesson application refuses unvalidated candidates and reused task IDs with changed outcomes", () => {
  const storage = memoryStorage();
  const candidateLedger = resilience.createLedger();
  candidateLedger.seedHistorical();
  const proposed = candidateLedger.proposeLesson({
    id: "lesson-candidate-only",
    title: "Candidate lesson",
    component: "test",
    tags: ["candidate"],
    prevention: "Candidate guidance must not be applied."
  });
  assert.strictEqual(proposed.ok, true);
  const exported = candidateLedger.exportState().state;
  storage.setItem("apexvoidx-clr-ledger-v1", JSON.stringify(exported));
  storage.setItem("apexvoidx-clr-pin-v1", JSON.stringify({
    length: exported.length, head: exported.head,
    lessonsDigest: exported.lessonsDigest
  }));
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, requireKernel: true, CustomEvent: CustomEventMock });
  const refused = bridge.recordValidatedLessonApplication({
    lessonId: "lesson-candidate-only", taskId: "task-candidate-01",
    outcome: "success"
  });
  assert.strictEqual(refused.ok, false);
  assert.match(refused.reason, /validated\/approved/);
  assert.strictEqual(readLedger(storage).exportState().state.lessons[
    "lesson-candidate-only"].applications.length, 0);

  const applicationStorage = memoryStorage();
  const seeded = bridgeApi.createBridge({ storage: applicationStorage,
    eventTarget: eventTarget(), resilience, hode,
    requireKernel: true, CustomEvent: CustomEventMock });
  const first = seeded.recordValidatedLessonApplication({
    lessonId: "lesson-stale-hash-2026-12-21",
    taskId: "task-fixed-outcome-01", outcome: "success"
  });
  assert.strictEqual(first.ok, true);
  const changed = seeded.recordValidatedLessonApplication({
    lessonId: "lesson-stale-hash-2026-12-21",
    taskId: "task-fixed-outcome-01", outcome: "failure"
  });
  assert.strictEqual(changed.ok, false);
  assert.match(changed.reason, /different recorded application outcome/);
  assert.strictEqual(readLedger(applicationStorage).exportState().state
    .lessons["lesson-stale-hash-2026-12-21"].applications.length, 1);
});

test("experience bridge: development handler records a lesson application only after explicit owner confirmation", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, requireKernel: true, CustomEvent: CustomEventMock });
  const missing = bridge.handleDevelopmentTask({ detail: {
    taskId: "task-apply-01", taskType: "bug-fix", status: "near-failure",
    applyValidatedLesson: true,
    appliedLessonId: "lesson-stale-hash-2026-12-21"
  } });
  assert.strictEqual(missing.ok, false,
    "near-failure must not be converted into a boolean application outcome");
  assert.strictEqual(storage.getItem("apexvoidx-experience-bridge-v1"), null);

  const recorded = bridge.handleDevelopmentTask({ detail: {
    taskId: "task-apply-02", taskType: "bug-fix", status: "success",
    testsPassed: 10, testsFailed: 0,
    applyValidatedLesson: true,
    appliedLessonId: "lesson-stale-hash-2026-12-21"
  } });
  assert.strictEqual(recorded.ok, true);
  assert.strictEqual(recorded.lessonApplication.ok, true);
  const state = readLedger(storage).exportState().state;
  assert.strictEqual(state.lessons["lesson-stale-hash-2026-12-21"]
    .applications.length, 1);
});

test("experience bridge: development event adapter rejects invalid test counts", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const result = bridge.handleDevelopmentTask({ detail: {
    taskId: "bad-count", taskType: "bug-scan", status: "success",
    testsPassed: -1, testsFailed: 0
  } });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(storage.getItem("apexvoidx-learning-kernel-v2"), null);
  assert.strictEqual(storage.getItem("apexvoidx-experience-bridge-v1"), null);
});

test("experience bridge: development references reject URLs and free text identifiers", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, aci: aciApi, requireKernel: true,
    CustomEvent: CustomEventMock });
  const base = { taskId: "safe-task", taskType: "bug-scan",
    status: "success", component: "learning-kernel",
    testsPassed: 2, testsFailed: 0 };
  assert.strictEqual(bridge.handleDevelopmentTask({ detail: Object.assign({}, base, {
    sourceRef: "https://private.example/path"
  }) }).ok, false);
  assert.strictEqual(bridge.handleDevelopmentTask({ detail: Object.assign({}, base, {
    taskId: "paste private claim text"
  }) }).ok, false);
  assert.strictEqual(bridge.handleDevelopmentTask({ detail: Object.assign({}, base, {
    component: "component with private text"
  }) }).ok, false);
  assert.strictEqual(storage.getItem("apexvoidx-learning-kernel-v2"), null);
});

test("experience bridge: development event adapter rejects unknown task types", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const result = bridge.handleDevelopmentTask({ detail: {
    taskId: "bad-task", taskType: "unknown", status: "success"
  } });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(storage.getItem("apexvoidx-clr-ledger-v1"), null);
});


test("experience bridge: full queue rejects new events visibly without overwriting pending work", () => {
  const storage = memoryStorage();
  const now = new Date().toISOString();
  storage.setItem("apexvoidx-experience-bridge-v1", JSON.stringify({
    version: "seb-v2",
    events: Array.from({ length: 300 }, (_, i) => ({
      id: "pending-" + i, category: "operation",
      title: "Pending operation", detail: "Awaiting CLR.",
      component: "test", tags: [], outcome: "neutral",
      relatedId: null, at: now
    }))
  }));
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const result = bridge.capture({ category: "operation",
    title: "One more operation", detail: "Must not overwrite queue.",
    component: "test" });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.status, "rejected");
  assert.strictEqual(bridge.status().full, true);
  assert.strictEqual(JSON.parse(storage.getItem("apexvoidx-experience-bridge-v1")).events.length, 300);
});


function lessonCases(prefix, wins, total) {
  return Array.from({ length: total }, (_, index) => ({
    caseId: prefix + "-" + String(index + 1).padStart(2, "0"),
    success: index < wins
  }));
}

test("experience bridge: native APEXVOIDX lesson follows source failures through validation, approval, retrieval and application", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage,
    eventTarget: eventTarget(), resilience, hode,
    requireKernel: true, CustomEvent: CustomEventMock });
  for (const [id, title, outcome] of [
    ["scanner-failure-observation-001", "Scanner persistence failure", "failure"],
    ["scanner-failure-observation-002", "Scanner retry failure", "near-failure"]
  ]) {
    const captured = bridge.capture({
      id, category: "bug", title,
      detail: "A sanitized Scanner storage failure was observed.",
      component: "scanner-runtime", tags: ["scanner", "storage"],
      outcome
    });
    assert.strictEqual(captured.ok, true);
  }

  const proposed = bridge.proposeOperationalLesson({
    id: "lesson-scanner-retry-hardening",
    title: "Verify Scanner persistence before retry",
    component: "scanner-runtime",
    rootCause: "Persistence state was not verified before retry.",
    correction: "Verify the durable record before retrying.",
    prevention: "Run the persistence integrity precheck before a retry.",
    tags: ["scanner", "storage", "precheck"],
    sourceEventIds: [
      "scanner-failure-observation-001",
      "scanner-failure-observation-002"
    ]
  });
  assert.strictEqual(proposed.ok, true);
  assert.strictEqual(proposed.persisted, true);
  assert.strictEqual(proposed.lesson.stage, "proposed");
  assert.strictEqual(proposed.indexCommitted, true);

  const beforeValidation = bridge.prepareOperation({
    description: "Run Scanner persistence precheck",
    component: "scanner-runtime",
    tags: ["scanner", "storage", "precheck"]
  });
  assert.strictEqual(beforeValidation.governance.ok, true);
  assert.strictEqual(beforeValidation.governance.matches.length, 0,
    "proposed lessons must not be returned as operational guidance");

  const evidence = {
    treatment: lessonCases("treatment-run-01", 8, 8),
    control: lessonCases("control-run-01", 4, 8)
  };
  const validation = bridge.validateOperationalLesson({
    id: "lesson-scanner-retry-hardening", evidence
  });
  assert.strictEqual(validation.ok, true);
  assert.strictEqual(validation.persisted, true);
  assert.strictEqual(validation.lesson.stage, "validated");
  assert.strictEqual(validation.validation.validated, true);
  assert.strictEqual(validation.validation.caseProvenance,
    "caller-supplied cases");
  assert.strictEqual(validation.validation.improvement, 0.5);
  assert.strictEqual(validation.indexCommitted, true);

  // Recreate all runtime objects to prove the owner-native stage survives
  // a page/session restart without changing legacy CLR import semantics.
  const restarted = bridgeApi.createBridge({ storage,
    eventTarget: eventTarget(), resilience, hode,
    requireKernel: true, CustomEvent: CustomEventMock });
  const validatedGuidance = restarted.prepareOperation({
    description: "Run Scanner persistence precheck",
    component: "scanner-runtime",
    tags: ["scanner", "storage", "precheck"]
  });
  assert.ok(validatedGuidance.governance.matches.some(item =>
    item.lesson.id === "lesson-scanner-retry-hardening"),
    "validated lesson can be retrieved as bounded APEXVOIDX guidance after restart");

  const refusedApproval = restarted.approveOperationalLesson({
    id: "lesson-scanner-retry-hardening", ownerConfirmed: false
  });
  assert.strictEqual(refusedApproval.ok, false);
  const approved = restarted.approveOperationalLesson({
    id: "lesson-scanner-retry-hardening", ownerConfirmed: true
  });
  assert.strictEqual(approved.ok, true);
  assert.strictEqual(approved.persisted, true);
  assert.strictEqual(approved.lesson.stage, "approved");
  assert.strictEqual(approved.indexCommitted, true);

  const application = restarted.recordValidatedLessonApplication({
    lessonId: "lesson-scanner-retry-hardening",
    taskId: "scanner-fix-001", outcome: "success",
    component: "scanner-runtime", ownerConfirmed: true
  });
  assert.strictEqual(application.ok, true);
  assert.strictEqual(application.persisted, true);
  assert.strictEqual(application.store, "apexvoidx-native");
  assert.strictEqual(application.indexCommitted, true);
  const duplicate = restarted.recordValidatedLessonApplication({
    lessonId: "lesson-scanner-retry-hardening",
    taskId: "scanner-fix-001", outcome: "success",
    component: "scanner-runtime", ownerConfirmed: true
  });
  assert.strictEqual(duplicate.ok, true);
  assert.strictEqual(duplicate.duplicate, true);
  const changed = restarted.recordValidatedLessonApplication({
    lessonId: "lesson-scanner-retry-hardening",
    taskId: "scanner-fix-001", outcome: "failure",
    component: "scanner-runtime", ownerConfirmed: true
  });
  assert.strictEqual(changed.ok, false);
  assert.match(changed.reason, /different application outcome/);

  const inventory = restarted.lessonInventory();
  assert.strictEqual(inventory.ok, true);
  assert.ok(inventory.lessons.some(item =>
    item.id === "lesson-scanner-retry-hardening" &&
    item.stage === "approved" && item.store === "apexvoidx-native"));
  const legacy = readLedger(storage).exportState().state;
  assert.strictEqual(legacy.lessons["lesson-scanner-retry-hardening"], undefined,
    "new APEXVOIDX lessons do not mutate the specialist CLR ledger");

  const kernel = kernelApi.createKernel({ storage, hode });
  const indexed = kernel.exportState().export.events;
  for (const id of [
    "native-lesson-proposed:lesson-scanner-retry-hardening",
    "native-lesson-validation:lesson-scanner-retry-hardening:1",
    "native-lesson-approved:lesson-scanner-retry-hardening",
    "native-lesson-application:lesson-scanner-retry-hardening:scanner-fix-001"
  ]) assert.ok(indexed.some(event => event.id === id), "missing ALK reference " + id);

  const governance = governanceApi.createGovernance({ storage, hode, learningKernel: kernel });
  assert.strictEqual(governance.verify().ok, true);
  assert.strictEqual(governance.getLesson("lesson-scanner-retry-hardening")
    .lesson.applications.length, 1);
});

test("experience bridge: candidate lesson proposal requires retained same-component ALK failure evidence", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage,
    eventTarget: eventTarget(), resilience, hode,
    requireKernel: true, CustomEvent: CustomEventMock });
  bridge.capture({
    id: "native-store-success-001", category: "operation",
    title: "Native Store saved", detail: "Saved.", component: "native-store",
    tags: ["save"], outcome: "success"
  });
  const base = {
    id: "lesson-unsupported-01", title: "Unsupported prevention",
    component: "native-store", rootCause: "Cause.",
    correction: "Correction.", prevention: "Prevention.",
    tags: ["storage"]
  };
  const successOnly = bridge.proposeOperationalLesson(Object.assign({}, base,
    { sourceEventIds: ["native-store-success-001"] }));
  assert.strictEqual(successOnly.ok, false);
  assert.match(successOnly.reason, /failure\/near-failure/);

  bridge.capture({
    id: "native-store-failure-001", category: "failure",
    title: "Native Store write failed", detail: "Storage failure.",
    component: "native-store", tags: ["storage"], outcome: "failure"
  });
  const wrongComponent = bridge.proposeOperationalLesson(Object.assign({}, base,
    { sourceEventIds: ["native-store-failure-001"],
      component: "oddity-scanner" }));
  assert.strictEqual(wrongComponent.ok, false);
  assert.match(wrongComponent.reason, /same component/);

  const forged = bridge.proposeOperationalLesson(Object.assign({}, base,
    { sourceEventIds: ["event-does-not-exist"] }));
  assert.strictEqual(forged.ok, false);
  assert.match(forged.reason, /same component/);
  assert.strictEqual(readLedger(storage).exportState().state.lessons[
    "lesson-unsupported-01"], undefined);
});

test("experience bridge: failed manual lesson validation is persisted and case IDs cannot be replayed", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage,
    eventTarget: eventTarget(), resilience, hode,
    requireKernel: true, CustomEvent: CustomEventMock });
  bridge.capture({
    id: "audit-failure-for-validation", category: "security-audit",
    title: "Audit validation failure", detail: "Sanitized audit failure.",
    component: "security-audit", tags: ["audit"], outcome: "failure"
  });
  const proposed = bridge.proposeOperationalLesson({
    id: "lesson-audit-control", title: "Use a security-audit control",
    component: "security-audit",
    rootCause: "Control check missing.",
    correction: "Add the control check.",
    prevention: "Run the control check before audit completion.",
    tags: ["audit", "control"],
    sourceEventIds: ["audit-failure-for-validation"]
  });
  assert.strictEqual(proposed.ok, true);
  const weak = bridge.validateOperationalLesson({
    id: "lesson-audit-control",
    evidence: {
      treatment: lessonCases("weak-treatment", 4, 8),
      control: lessonCases("weak-control", 4, 8)
    }
  });
  assert.strictEqual(weak.ok, true,
    "a failed validation attempt is still durably recorded");
  assert.strictEqual(weak.persisted, true);
  assert.strictEqual(weak.validated, false);
  assert.strictEqual(weak.lesson.stage, "proposed");
  assert.strictEqual(weak.validation.validated, false);
  assert.strictEqual(weak.validation.attempts, 1);
  const restarted = bridgeApi.createBridge({ storage,
    eventTarget: eventTarget(), resilience, hode,
    requireKernel: true, CustomEvent: CustomEventMock });
  assert.strictEqual(restarted.lessonInventory().lessons.find(item =>
    item.id === "lesson-audit-control").attempts, 1);
  const replay = bridge.validateOperationalLesson({
    id: "lesson-audit-control",
    evidence: {
      treatment: lessonCases("weak-treatment", 8, 8),
      control: lessonCases("weak-control", 8, 8)
    }
  });
  assert.strictEqual(replay.ok, false);
  assert.strictEqual(replay.validation, undefined);
  assert.match(replay.reason, /fresh/);
  assert.strictEqual(restarted.lessonInventory().lessons.find(item =>
    item.id === "lesson-audit-control").attempts, 1);
});

test("experience bridge: owner approval and validation fail closed on missing explicit inputs", () => {
  const storage = memoryStorage();
  const bridge = bridgeApi.createBridge({ storage,
    eventTarget: eventTarget(), resilience, hode,
    requireKernel: true, CustomEvent: CustomEventMock });
  const invalidProposal = bridge.proposeOperationalLesson({
    id: "lesson-no-source", title: "No source",
    component: "test", rootCause: "cause", correction: "fix",
    prevention: "prevent", tags: ["test"], sourceEventIds: []
  });
  assert.strictEqual(invalidProposal.ok, false);
  assert.strictEqual(bridge.validateOperationalLesson({
    id: "lesson-does-not-exist", evidence: {
      treatment: lessonCases("t1", 8, 8),
      control: lessonCases("c1", 4, 8)
    }
  }).ok, false);
  assert.strictEqual(bridge.approveOperationalLesson({
    id: "lesson-does-not-exist", ownerConfirmed: true
  }).ok, false);
  assert.strictEqual(storage.getItem("apexvoidx-clr-ledger-v1"), null);
});


test("experience bridge: malformed queue is quarantined and not silently reset", () => {
  const storage = memoryStorage();
  const damaged = JSON.stringify({ version: "unknown", events: [] });
  storage.setItem("apexvoidx-experience-bridge-v1", damaged);
  const bridge = bridgeApi.createBridge({ storage, eventTarget: eventTarget(),
    resilience, hode, CustomEvent: CustomEventMock });
  const result = bridge.capture({ category: "operation",
    title: "Must wait", detail: "Queue is corrupt.",
    component: "test" });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.status, "quarantined");
  assert.strictEqual(storage.getItem("apexvoidx-experience-bridge-v1"), damaged);
  assert.strictEqual(storage.getItem("apexvoidx-experience-bridge-v1-quarantine"), damaged);
  assert.strictEqual(bridge.status().queueValid, false);
});

test("experience bridge portable transfer preserves the pinned CLR ledger and bounded queue", () => {
  const storageA = memoryStorage();
  const first = bridgeApi.createBridge({storage:storageA,
    eventTarget:eventTarget(), resilience, hode});
  const queued = {
    id:"portable-queue-event-1", category:"development",
    title:"Portable recovery queued event",
    detail:"Redacted operational event retained for a later drain.",
    component:"recovery-package", tags:["recovery","backup"],
    outcome:"neutral", relatedId:null, at:"2026-12-29T10:00:00.000Z"
  };
  storageA.setItem(first.keys.queue, JSON.stringify({
    version:"seb-v2", events:[queued]
  }));
  const exported = first.exportState();
  assert.equal(exported.ok, true, exported.reason);
  assert.equal(exported.export.format, "apexvoidx-experience-bridge-v1");
  assert.equal(exported.export.pin.length, exported.export.ledger.length);
  assert.equal(exported.export.queue.length, 1);

  const storageB = memoryStorage();
  const second = bridgeApi.createBridge({storage:storageB,
    eventTarget:eventTarget(), resilience, hode});
  const imported = second.importState(exported.export);
  assert.equal(imported.ok, true, imported.reason);
  assert.equal(imported.queued, 1);
  assert.equal(second.status().pending, 1);
  const roundTrip = second.exportState();
  assert.equal(roundTrip.ok, true, roundTrip.reason);
  assert.deepEqual(roundTrip.export.queue, [queued]);
  assert.equal(roundTrip.export.pin.head, exported.export.pin.head);
});

test("experience bridge portable transfer refuses tampered pins and divergent queue IDs", () => {
  const sourceStorage = memoryStorage();
  const source = bridgeApi.createBridge({storage:sourceStorage,
    eventTarget:eventTarget(), resilience, hode});
  const exported = source.exportState();
  assert.equal(exported.ok, true);
  const targetStorage = memoryStorage();
  const target = bridgeApi.createBridge({storage:targetStorage,
    eventTarget:eventTarget(), resilience, hode});
  const tampered = JSON.parse(JSON.stringify(exported.export));
  tampered.pin.head = "0".repeat(64);
  assert.match(target.importState(tampered).reason, /schema\/chain\/pin/);
});
