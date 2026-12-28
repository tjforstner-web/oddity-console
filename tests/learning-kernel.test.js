"use strict";
const test = require("node:test");
const assert = require("node:assert");
const resilience = require("../site/assets/resilience.js");
const hode = require("../site/assets/hode.js");
const kernelApi = require("../site/assets/learning-kernel.js");

function memoryStorage() {
  const map = new Map();
  return {
    getItem: key => map.has(key) ? map.get(key) : null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
    map
  };
}
function event(overrides) {
  return Object.assign({
    id: "evt-001", category: "bug",
    title: "Scanner operation fault recorded",
    detail: "Sanitized metadata only; raw claim text is excluded.",
    component: "oddity-scanner", tags: ["scanner", "failure"],
    outcome: "failure", relatedId: "scan-001"
  }, overrides || {});
}

test("Learning Kernel: SHA-256 provider is native HODE and known digest is correct", () => {
  assert.strictEqual(hode.sha256Hex("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  const kernel = kernelApi.createKernel({ storage: memoryStorage(), hode });
  assert.strictEqual(kernel.status().hashAlgorithm, "SHA-256");
  assert.strictEqual(kernel.status().providerIndependent, true);
  assert.strictEqual(kernel.status().aiProviderRequired, false);
});
 
test("Learning Kernel: fails closed if native SHA-256 is missing without quarantining existing bytes", () => {
  const storage = memoryStorage();
  storage.setItem("apexvoidx-learning-kernel-v2", "{legacy-or-unreadable}");
  const original = globalThis.ApexHODE;
  try {
    delete globalThis.ApexHODE;
    const kernel = kernelApi.createKernel({ storage });
    const status = kernel.status();
    assert.strictEqual(status.available, false);
    assert.match(status.error, /SHA-256 unavailable/);
    assert.strictEqual(storage.getItem("apexvoidx-learning-kernel-v2"),
      "{legacy-or-unreadable}");
    assert.strictEqual(storage.getItem("apexvoidx-learning-kernel-v2-quarantine"), null,
      "missing dependency is not evidence of corrupt user data");
  } finally {
    globalThis.ApexHODE = original;
  }
});

test("Learning Kernel: captures and retrieves durable APEXVOIDX-owned experience without AI", () => {
  const storage = memoryStorage();
  const first = kernelApi.createKernel({ storage, resilience, hode });
  const captured = first.capture(event());
  assert.strictEqual(captured.ok, true);
  assert.strictEqual(captured.committed, true);
  assert.strictEqual(first.status().providerIndependent, true);
  assert.strictEqual(first.status().aiProviderRequired, false);
  const exportedChain = first.exportState().export;
  assert.match(exportedChain.head, /^[a-f0-9]{64}$/);
  assert.match(exportedChain.events[0].hash, /^[a-f0-9]{64}$/);

  // Simulate a full application restart and no configured provider.
  const restarted = kernelApi.createKernel({ storage, resilience, hode });
  const found = restarted.retrieve({
    component: "oddity-scanner", tags: ["failure"], text: "scanner fault"
  });
  assert.strictEqual(found.ok, true);
  assert.strictEqual(found.totalMatches, 1);
  assert.strictEqual(found.matches[0].event.id, "evt-001");
  assert.strictEqual(found.matches[0].classification,
    "recorded-observation-not-validated-guidance");
  assert.strictEqual(restarted.verify().ok, true);
});

test("Learning Kernel: provider configuration cannot own or alter canonical records", () => {
  const storage = memoryStorage();
  const nativeOnly = kernelApi.createKernel({ storage, resilience, hode });
  assert.strictEqual(nativeOnly.capture(event()).ok, true);
  const before = nativeOnly.exportState().export;
  // Provider adapters are deliberately not accepted as a kernel dependency.
  const withDifferentProviderLabel = kernelApi.createKernel({
    storage, resilience, hode, provider: { name: "replaceable-test-provider" }
  });
  const after = withDifferentProviderLabel.exportState().export;
  assert.deepStrictEqual(after, before);
  assert.strictEqual(withDifferentProviderLabel.status().providerIndependent, true);
});

test("Learning Kernel: duplicate IDs are idempotent and conflicting reuse is refused", () => {
  const storage = memoryStorage();
  const kernel = kernelApi.createKernel({ storage, resilience, hode });
  assert.strictEqual(kernel.capture(event()).ok, true);
  const duplicate = kernel.capture(event());
  assert.strictEqual(duplicate.ok, true);
  assert.strictEqual(duplicate.duplicate, true);
  const collision = kernel.capture(event({ detail: "Different event reusing same ID." }));
  assert.strictEqual(collision.ok, false);
  assert.strictEqual(kernel.status().events, 1);
});

test("Learning Kernel: malformed supplied IDs are refused instead of silently replaced", () => {
  const kernel = kernelApi.createKernel({ storage: memoryStorage(), resilience, hode });
  assert.strictEqual(kernel.capture(event({ id: "" })).ok, false);
  assert.strictEqual(kernel.capture(event({ id: 42 })).ok, false);
  assert.strictEqual(kernel.capture(event({ id: "x".repeat(121) })).ok, false);
  assert.strictEqual(kernel.capture(event({ id: null })).ok, false);
  assert.strictEqual(kernel.capture(event({ outcome: "invented" })).ok, false);
  assert.strictEqual(kernel.capture(event({ tags: "not-an-array" })).ok, false);
  assert.strictEqual(kernel.capture(event({ tags: Array(13).fill("tag") })).ok, false);
  assert.strictEqual(kernel.status().events, 0);
  assert.strictEqual(kernel.capture(event({ id: undefined })).ok, true,
    "only omitted IDs receive a generated stable identifier");
});
 
test("Learning Kernel: corrupted state is quarantined and original bytes remain untouched", () => {
  const storage = memoryStorage();
  const kernel = kernelApi.createKernel({ storage, resilience, hode });
  assert.strictEqual(kernel.capture(event()).ok, true);
  const original = storage.getItem(kernel.keys.state);
  const changed = JSON.parse(original);
  changed.events[0].detail = "tampered";
  storage.setItem(kernel.keys.state, JSON.stringify(changed));
  const damaged = storage.getItem(kernel.keys.state);
  const read = kernel.retrieve({ component: "oddity-scanner" });
  assert.strictEqual(read.ok, false);
  assert.strictEqual(storage.getItem(kernel.keys.state), damaged);
  assert.strictEqual(storage.getItem(kernel.keys.quarantine), damaged);
  assert.notStrictEqual(original, damaged);
});

test("Learning Kernel: export/import preserves history and rejects rollback or divergent prefixes", () => {
  const sourceStorage = memoryStorage();
  const source = kernelApi.createKernel({ storage: sourceStorage, resilience, hode });
  assert.strictEqual(source.capture(event()).ok, true);
  const exported = source.exportState().export;

  const destinationStorage = memoryStorage();
  const destination = kernelApi.createKernel({ storage: destinationStorage, resilience, hode });
  assert.strictEqual(destination.importState(exported).ok, true);
  assert.strictEqual(destination.status().head, source.status().head);
  assert.strictEqual(destination.capture(event({ id: "evt-002", title: "Second operation" })).ok, true);
  const longer = destination.exportState().export;
  assert.strictEqual(source.importState(longer).ok, true);
  assert.strictEqual(source.status().events, 2);
  assert.strictEqual(source.importState(exported).ok, false,
    "older snapshot cannot roll back newer learning history");

  const forkStorage = memoryStorage();
  const fork = kernelApi.createKernel({ storage: forkStorage, resilience, hode });
  assert.strictEqual(fork.capture(event({ detail: "Independent fork." })).ok, true);
  assert.strictEqual(fork.importState(longer).ok, false,
    "different prefix cannot silently replace a local history");
});

test("Learning Kernel: specialist claim outcomes remain linked observations, not operational failure labels", () => {
  const kernel = kernelApi.createKernel({ storage: memoryStorage(), resilience, hode });
  const recorded = kernel.recordOutcome({
    relatedId: "vault-claim-17", outcomeLabel: "failed",
    component: "claim-outcome"
  });
  assert.strictEqual(recorded.ok, true);
  const result = kernel.retrieve({ tags: ["specialist-outcome"] });
  assert.strictEqual(result.matches[0].event.outcome, "neutral");
  assert.match(result.matches[0].event.detail, /not an operational success\/failure label/);
});
