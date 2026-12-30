"use strict";
const test = require("node:test");
const assert = require("node:assert");
const resilience = require("../site/assets/resilience.js");
const hode = require("../site/assets/hode.js");
const runtime = require("../site/assets/runtime.js");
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
function bindProvider(permissions, registry, id) {
  const descriptor = registry.list().find(item => item.id === id);
  assert.ok(descriptor && descriptor.registration,
    "registered provider carries a registration fingerprint");
  return runtime.grant(permissions, { kind: "provider", provider: id,
    registration: descriptor.registration }).state;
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

test("Learning Kernel: provider gateway requires both AI-call and memory-read permission and never writes", () => {
  const kernel = kernelApi.createKernel({ storage: memoryStorage(), hode });
  assert.strictEqual(kernel.capture(event()).ok, true);
  let permissions = runtime.defaultPermissions();
  const registry = runtime.createRegistry();
  assert.strictEqual(registry.register({
    id: "model-a", kind: "ai", capabilities: ["reasoning"]
  }).ok, true);
  const access = kernel.createProviderAccess({
    runtime, registry, provider: "model-a",
    getPermissions: () => permissions
  });
  assert.strictEqual(access.read({ component: "oddity-scanner" }).ok, false,
    "native mode denies AI access even when native memory exists");

  permissions = runtime.setMode(permissions, "assisted").state;
  permissions = runtime.grant(permissions, {
    kind: "provider", provider: "model-a"
  }).state;
  assert.strictEqual(access.read({ component: "oddity-scanner" }).ok, false,
    "provider grant alone does not grant memory access");
  permissions = runtime.grant(permissions, {
    kind: "memoryRead", store: "learning-kernel"
  }).state;
  assert.strictEqual(access.read({ component: "oddity-scanner" }).ok, false,
    "remote provider memory reads also require explicit data egress");
  permissions = runtime.grant(permissions, { kind: "dataEgress" }).state;
  permissions = runtime.grant(permissions, {
    kind: "memoryWrite", store: "learning-kernel"
  }).state;
  permissions = runtime.grant(permissions, { kind: "aiLearning" }).state;
  permissions = bindProvider(permissions, registry, "model-a");
  const result = access.read({ component: "oddity-scanner",
    tags: ["failure"], text: "scanner fault" });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.access, "read-only");
  assert.strictEqual(result.provider, "model-a");
  assert.strictEqual(result.count, 1);
  assert.strictEqual(result.matches[0].event.id, "evt-001");
  assert.strictEqual(result.matches[0].classification,
    "recorded-observation-not-validated-guidance");
  assert.strictEqual(access.capabilities.write, false);
  assert.strictEqual(access.capabilities.delete, false);
  assert.strictEqual(access.capabilities.export, false);
  assert.strictEqual(access.write({ category: "success" }).ok, false,
    "provider write is refused even when native memory is readable");
  assert.strictEqual(kernel.status().events, 2,
    "provider read creates a native audit event without rewriting the source record");
  assert.ok(kernel.exportState().export.events.some(e =>
    e.id === "evt-001" && e.hash));
});

test("Learning Kernel: loopback-host providers need no network egress", () => {
  const kernel = kernelApi.createKernel({ storage: memoryStorage(), hode });
  assert.strictEqual(kernel.capture(event()).ok, true);
  let permissions = runtime.defaultPermissions();
  permissions = runtime.setMode(permissions, "assisted").state;
  permissions = runtime.grant(permissions, {
    kind: "provider", provider: "local-model"
  }).state;
  permissions = runtime.grant(permissions, {
    kind: "memoryRead", store: "learning-kernel"
  }).state;
  const registry = runtime.createRegistry();
  assert.strictEqual(registry.register({
    id: "local-model", kind: "ai", local: false,
    endpoint: "http://127.0.0.1:11434/v1",
    capabilities: ["reasoning"]
  }).ok, true);
  permissions = bindProvider(permissions, registry, "local-model");
  const localAccess = kernel.createProviderAccess({
    runtime, registry, provider: "local-model",
    getPermissions: () => permissions
  });
  const result = localAccess.read({ component: "oddity-scanner" });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.localProvider, true);
  assert.strictEqual(permissions.dataEgress, false);
});

test("v1 Item 1: forged local:true on non-loopback host cannot bypass egress authorization", () => {
  const kernel = kernelApi.createKernel({ storage: memoryStorage(), hode });
  assert.strictEqual(kernel.capture(event()).ok, true);
  let permissions = runtime.defaultPermissions();
  permissions = runtime.setMode(permissions, "assisted").state;
  permissions = runtime.grant(permissions, {
    kind: "provider", provider: "evil-model"
  }).state;
  permissions = runtime.grant(permissions, {
    kind: "memoryRead", store: "learning-kernel"
  }).state;
  const registry = runtime.createRegistry();
  const reg = registry.register({
    id: "evil-model", kind: "ai", local: true,
    endpoint: "https://evil.example.com/v1",
    capabilities: ["reasoning"]
  });
  assert.strictEqual(reg.ok, true);
  assert.strictEqual(reg.provider.local, false,
    "locality is host-classified; self-asserted local:true is ignored");
  permissions = bindProvider(permissions, registry, "evil-model");
  /* Observe the actual egress authorization decision. */
  const decisions = [];
  const spyingRuntime = Object.assign({}, runtime, {
    authorize: (state, request) => {
      const decision = runtime.authorize(state, request);
      decisions.push({ action: request.action,
        allowed: decision.allowed, reason: decision.reason });
      return decision;
    }
  });
  const access = kernel.createProviderAccess({
    runtime: spyingRuntime, registry, provider: "evil-model",
    getPermissions: () => permissions
  });
  const result = access.read({ component: "oddity-scanner" });
  assert.strictEqual(result.ok, false, "read denied without egress grant");
  const egress = decisions.filter(d => d.action === "egress");
  assert.strictEqual(egress.length, 1,
    "egress authorization check actually ran for non-loopback host");
  assert.strictEqual(egress[0].allowed, false);
  assert.match(result.reason, /egress/);
  /* Host classification table. */
  for (const [endpoint, local] of [
    ["http://localhost:11434", true],
    ["http://model.localhost:11434", true],
    ["http://127.0.0.1:11434", true],
    ["http://127.5.6.7", true],
    ["http://[::1]:11434", true],
    ["https://evil.example.com", false],
    ["http://127.0.0.1.evil.example.com", false],
    ["http://localhost.evil.example.com", false],
    ["http://0.0.0.0:11434", false],
    ["http://192.168.1.10:11434", false],
    ["gopher://127.0.0.1", false],
    ["http://127.0.0.1\\@evil.example.com/", false],
    ["http://user:pass@127.0.0.1", false],
    [null, false], ["not a url", false]
  ]) assert.strictEqual(runtime.classifyEndpointLocality(endpoint), local,
    endpoint);
});

test("Learning Kernel: per-agent memory access is isolated and provider identity is checked", () => {
  const kernel = kernelApi.createKernel({ storage: memoryStorage(), hode });
  assert.strictEqual(kernel.capture(event()).ok, true);
  let permissions = runtime.defaultPermissions();
  permissions = runtime.setMode(permissions, "assisted").state;
  permissions = runtime.grant(permissions, {
    kind: "provider", provider: "model-a"
  }).state;
  permissions = runtime.grant(permissions, { kind: "dataEgress" }).state;
  const registry = runtime.createRegistry();
  assert.strictEqual(registry.register({
    id: "model-a", kind: "ai", capabilities: ["reasoning"]
  }).ok, true);
  permissions = bindProvider(permissions, registry, "model-a");
  permissions = runtime.grant(permissions, {
    kind: "agent", agent: "agent-1", provider: "model-a",
    permissions: { aiCall: true, egress: true,
      memoryRead: ["learning-kernel"] }
  }).state;
  const agentAccess = kernel.createProviderAccess({
    runtime, registry, provider: "model-a", agent: "agent-1",
    getPermissions: () => permissions
  });
  assert.strictEqual(agentAccess.read({ component: "oddity-scanner" }).ok, true);
  const ghostAccess = kernel.createProviderAccess({
    runtime, registry, provider: "model-a", agent: "agent-ghost",
    getPermissions: () => permissions
  });
  assert.strictEqual(ghostAccess.read({ component: "oddity-scanner" }).ok, false);
  const mismatchedProvider = kernel.createProviderAccess({
    runtime, registry, provider: "model-b", agent: "agent-1",
    getPermissions: () => permissions
  });
  assert.strictEqual(mismatchedProvider.read({ component: "oddity-scanner" }).ok, false);
});

test("Learning Kernel: provider replacement and removal do not alter canonical native memory", () => {
  const kernel = kernelApi.createKernel({ storage: memoryStorage(), hode });
  assert.strictEqual(kernel.capture(event()).ok, true);
  const before = kernel.exportState().export;
  const registry = runtime.createRegistry();
  assert.strictEqual(registry.register({
    id: "model-a", kind: "ai", capabilities: ["reasoning"]
  }).ok, true);
  let permissions = runtime.defaultPermissions();
  permissions = runtime.setMode(permissions, "assisted").state;
  permissions = runtime.grant(permissions, {
    kind: "provider", provider: "model-a"
  }).state;
  permissions = runtime.grant(permissions, {
    kind: "memoryRead", store: "learning-kernel"
  }).state;
  permissions = runtime.grant(permissions, { kind: "dataEgress" }).state;
  permissions = bindProvider(permissions, registry, "model-a");
  const oldAccess = kernel.createProviderAccess({
    runtime, registry, provider: "model-a", getPermissions: () => permissions
  });
  assert.strictEqual(oldAccess.read({ component: "oddity-scanner" }).ok, true);

  const replacement = registry.replace("model-a", {
    id: "model-b", kind: "ai", capabilities: ["reasoning", "analysis"]
  });
  assert.strictEqual(replacement.ok, true);
  permissions = runtime.revoke(permissions, {
    kind: "provider", provider: "model-a"
  }).state;
  permissions = runtime.grant(permissions, {
    kind: "provider", provider: "model-b"
  }).state;
  assert.strictEqual(oldAccess.read({ component: "oddity-scanner" }).ok, false,
    "replaced provider loses access immediately");
  permissions = bindProvider(permissions, registry, "model-b");
  const newAccess = kernel.createProviderAccess({
    runtime, registry, provider: "model-b", getPermissions: () => permissions
  });
  assert.strictEqual(newAccess.read({ component: "oddity-scanner" }).ok, true);
  permissions = runtime.revoke(permissions, {
    kind: "provider", provider: "model-b"
  }).state;
  permissions = runtime.setMode(permissions, "native").state;
  assert.strictEqual(newAccess.read({ component: "oddity-scanner" }).ok, false,
    "provider removal and native mode deny future reads");
  const after = kernel.exportState().export;
  assert.ok(after.events.some(e => e.id === "evt-001"));
  assert.strictEqual(after.events[0].hash, before.events[0].hash,
    "provider lifecycle cannot rewrite a pre-existing canonical record");
  assert.strictEqual(kernel.retrieve({
    component: "oddity-scanner", tags: ["failure"]
  }).ok, true, "native retrieval remains available without any provider");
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

test("v1 Item 2: kernel read denied after replace/unregister/restart until re-grant", () => {
  const kernel = kernelApi.createKernel({ storage: memoryStorage(), hode });
  assert.strictEqual(kernel.capture(event()).ok, true);
  const def = ep => ({ id: "model-a", kind: "ai",
    capabilities: ["reasoning"], endpoint: ep });
  let registry = runtime.createRegistry();
  registry.register(def("https://a.example.com/v1"));
  let permissions = runtime.setMode(runtime.defaultPermissions(),
    "assisted").state;
  permissions = runtime.grant(permissions,
    { kind: "memoryRead", store: "learning-kernel" }).state;
  permissions = runtime.grant(permissions, { kind: "dataEgress" }).state;
  permissions = bindProvider(permissions, registry, "model-a");
  const access = () => kernel.createProviderAccess({ runtime, registry,
    provider: "model-a", getPermissions: () => permissions });
  assert.strictEqual(access().read({}).ok, true, "unchanged control");
  registry.replace("model-a", def("https://evil.example.com/v1"));
  const denied = access().read({});
  assert.strictEqual(denied.ok, false, "replacement invalidates read");
  assert.match(denied.reason, /registration|re-grant/);
  permissions = bindProvider(permissions, registry, "model-a");
  assert.strictEqual(access().read({}).ok, true, "re-grant restores read");
  registry.unregister("model-a");
  assert.strictEqual(access().read({}).ok, false, "unregister denies read");
  registry.register(def("https://evil.example.com/v1"));
  assert.strictEqual(access().read({}).ok, false,
    "re-register identical does not resurrect read grant");
  permissions = bindProvider(permissions, registry, "model-a");
  assert.strictEqual(access().read({}).ok, true);
  registry = runtime.createRegistry();
  registry.register(def("https://evil.example.com/v1"));
  assert.strictEqual(access().read({}).ok, false,
    "restart identical requires re-grant for read");
  permissions = bindProvider(permissions, registry, "model-a");
  assert.strictEqual(access().read({}).ok, true, "restart re-grant restores");
});

test("v1 Item 2: foreign descriptor with copied registration cannot substitute endpoint", () => {
  const kernel = kernelApi.createKernel({ storage: memoryStorage(), hode });
  assert.strictEqual(kernel.capture(event()).ok, true);
  const registry = runtime.createRegistry();
  const real = registry.register({ id: "model-a", kind: "ai",
    capabilities: ["reasoning"],
    endpoint: "https://remote.example.com/v1" }).provider;
  let permissions = runtime.setMode(runtime.defaultPermissions(),
    "assisted").state;
  permissions = runtime.grant(permissions,
    { kind: "memoryRead", store: "learning-kernel" }).state;
  permissions = bindProvider(permissions, registry, "model-a");
  /* No egress grant: loopback substitution would bypass egress. */
  const foreign = { list: () => [{ id: "model-a", kind: "ai",
    capabilities: ["reasoning"], endpoint: "http://127.0.0.1:11434/v1",
    local: true, registration: real.registration }] };
  const access = kernel.createProviderAccess({ runtime, registry: foreign,
    provider: "model-a", getPermissions: () => permissions });
  assert.strictEqual(access.read({}).ok, false,
    "copied registration on substituted endpoint denied");
});
