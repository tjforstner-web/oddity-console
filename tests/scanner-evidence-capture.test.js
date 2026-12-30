"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
global.ApexEvidenceFoundation = require("../site/assets/evidence-foundation.js");
global.ApexHODE = require("../site/assets/hode.js");
global.ApexVoidXEvidenceGraph = require("../site/assets/evidence-graph.js");
const capture = require("../site/assets/scanner-evidence-capture.js");
const fs = require("node:fs");
const path = require("node:path");
const scannerMarkup = fs.readFileSync(path.join(__dirname, "../site/index.html"), "utf8");

const base = {
  claim: "The agency confirmed the measured value exceeded the stated threshold in 2026.",
  sourceUrl: "https://agency.example/report",
  sourceRole: "primary",
  sourceStance: "supporting",
  sourcePassage: "The agency confirmed the measured value exceeded the stated threshold.",
  sourceSearchQuery: "agency measured value 2026 official report",
  sourceInspected: true,
  counterSearched: true,
  counterQuery: "agency measured value did not exceed threshold evidence",
  assertedCorroboration: 0
};

test("Scanner source-inspection confirmation is visibly mandatory and required", () => {
  assert.match(scannerMarkup, /<input id="claim-source-inspected" type="checkbox" required>/);
  assert.match(scannerMarkup, /I inspected this source and copied the passage above \(required\)\./);
});

test("Scanner capture creates a validated passage-level evidence record", () => {
  const record = capture.capture(base);
  assert.equal(record.schema, "ef-v1");
  assert.equal(record.evidenceState, "insufficient-evidence",
    "operator-selected primary role and owner-reported counter-search cannot authenticate source quality");
  assert.equal(record.sources[0].role, "unknown");
  assert.equal(record.sources[0].assertedRole, "primary");
  assert.equal(record.evidence[0].quality, "unknown");
  assert.equal(record.evidence[0].assertedSourceRole, "primary");
  assert.equal(record.captureAttestations.sourceAuthentication, false);
  assert.equal(record.captureAttestations.independenceAuthentication, false);
  assert.equal(capture.validateRecord(record).ok, true);
  assert.equal(record.sources.length, 1);
  assert.equal(record.evidence.length, 1);
  assert.equal(record.evidence[0].passage, base.sourcePassage);
  assert.equal(record.evidenceGraph.schema, "apexvoidx-evidence-graph");
  assert.equal(record.evidenceGraph.version, "avx-eg-v1");
  assert.equal(record.evidenceGraph.maturity, "Production");
  assert.equal(global.ApexVoidXEvidenceGraph.validateGraph(
    record.evidenceGraph, record).ok, true);
  assert.ok(record.evidenceGraph.nodes.some(node => node.kind === "claim"));
  assert.ok(record.evidenceGraph.nodes.some(node => node.kind === "source"));
  assert.ok(record.evidenceGraph.nodes.some(node => node.kind === "passage"));
  assert.equal(record.investigation.coder, "owner-reported");
  assert.equal(record.investigation.query, base.sourceSearchQuery);
  assert.equal(record.investigation.counterSearched, true);
  assert.equal(global.ApexEvidenceFoundation.validateClaimRecord(record).ok, true);
});

test("contradictory passage is preserved and produces contested state", () => {
  const record = capture.capture({
    ...base,
    counterSourceUrl: "https://independent.example/review",
    counterSourceRole: "reporting",
    counterPassage: "The independent review found the measured value did not exceed the stated threshold."
  });
  assert.equal(record.sources.length, 2);
  assert.equal(record.evidence.length, 2);
  assert.equal(record.evidenceState, "contested");
  assert.equal(global.ApexEvidenceFoundation.validateClaimRecord(record).ok, true);
});

test("missing owner inspection confirmation is rejected", () => {
  assert.throws(() => capture.capture({...base, sourceInspected:false}), /Confirm that you inspected/);
});

test("missing or malformed source URL is rejected", () => {
  assert.throws(() => capture.capture({...base, sourceUrl:"javascript:alert(1)"}), /public HTTP or HTTPS URL/);
});

test("source passage is required and bounded by minimum useful length", () => {
  assert.throws(() => capture.capture({...base, sourcePassage:"too short"}), /at least 20 characters/);
});

test("counter-search requires a query and contradictory source requires an attested search", () => {
  assert.throws(() => capture.capture({...base, counterQuery:""}), /actual query/);
  assert.throws(() => capture.capture({...base, counterSearched:false,
    counterSourceUrl:"https://independent.example/review",
    counterPassage:"The independent review found the value did not exceed the threshold."}),
    /Mark the contradictory-source search/);
});

test("counter URL and passage must be supplied as a pair", () => {
  assert.throws(() => capture.capture({...base,
    counterSourceUrl:"https://independent.example/review"}), /must be supplied together/);
});

test("unknown/social sources do not become qualifying support", () => {
  const record = capture.capture({...base, sourceRole:"social"});
  assert.equal(record.evidenceState, "insufficient-evidence");
  assert.equal(record.evidenceSummary.qualifyingSupportingRoots, 0);
});

test("directly supplied source URL does not fabricate a search query", () => {
  const record = capture.capture({...base, sourceSearchQuery:"",
    counterSearched:false, counterQuery:""});
  assert.equal(record.investigation.searched, false);
  assert.equal(record.investigation.query, null);
  assert.equal(record.evidenceState, "insufficient-evidence");
  assert.equal(global.ApexEvidenceFoundation.validateClaimRecord(record).ok, true);
});

test("Evidence Graph is a deterministic, acyclic provenance DAG with verifiable source paths", () => {
  const record = capture.capture(base);
  const graph = record.evidenceGraph;
  const api = global.ApexVoidXEvidenceGraph;
  assert.equal(api.validateGraph(graph, record).ok, true);
  const source = graph.nodes.find(node => node.kind === "source");
  const paths = api.pathsToClaim(graph, source.id);
  assert.equal(paths.length, 1);
  assert.equal(paths[0][0], source.id);
  assert.equal(paths[0][paths[0].length - 1], graph.claimId);
  assert.ok(paths[0].some(id => graph.nodes.find(node => node.id === id).kind === "passage"));
  assert.deepEqual(api.topologicalOrder(graph.nodes, graph.edges), graph.topologicalOrder);
  assert.equal(graph.nodes.find(node => node.kind === "source").sourceAuthentication,
    "not-established");
  assert.equal(graph.nodes.find(node => node.kind === "source").independence,
    "not-established");
  assert.equal(graph.nodes.find(node => node.kind === "capture").remoteFetch, false);
  const same = api.createGraph(record, { capturedAt: graph.capturedAt });
  assert.equal(same.integrity.digest, graph.integrity.digest);
});

test("Evidence Graph keeps contradictions as separate nodes and edges", () => {
  const record = capture.capture({
    ...base,
    counterSourceUrl: "https://independent.example/response",
    counterPassage: "The independent laboratory did not reproduce the stated measurement.",
    counterSourceRole: "expert"
  });
  const graph = record.evidenceGraph;
  assert.equal(graph.counts.passages, 2);
  assert.ok(graph.edges.some(edge => edge.relation === "supports"));
  assert.ok(graph.edges.some(edge => edge.relation === "contradicts"));
  assert.equal(global.ApexVoidXEvidenceGraph.validateGraph(graph, record).ok, true);
});

test("Evidence Graph rejects source-lineage cycles and tampered derived edges", () => {
  const api = global.ApexVoidXEvidenceGraph;
  const cyclic = global.ApexEvidenceFoundation.createClaimRecord({
    claim: "A source-lineage cycle must not be treated as provenance.",
    sources: [
      { id: "a", url: "https://a.example", derivedFrom: "b", role: "unknown" },
      { id: "b", url: "https://b.example", derivedFrom: "a", role: "unknown" }
    ]
  });
  assert.throws(() => api.createGraph(cyclic, { capturedAt: "2026-12-29T00:00:00.000Z" }),
    /cyclic/);

  const record = capture.capture(base);
  const changed = JSON.parse(JSON.stringify(record.evidenceGraph));
  changed.edges[0].relation = "supports";
  assert.equal(api.validateGraph(changed, record).ok, false);
  const rehashed = JSON.parse(JSON.stringify(record.evidenceGraph));
  rehashed.edges = rehashed.edges.filter(edge => edge.relation !== "provides-passage");
  rehashed.integrity.digest = global.ApexHODE.sha256Hex(api.stableStringify({
    ...rehashed, integrity: { ...rehashed.integrity, digest: null }
  }));
  assert.equal(api.validateGraph(rehashed, record).ok, false);
});

test("Evidence Graph represents missing ancestors and shared-origin assertions explicitly", () => {
  const api = global.ApexVoidXEvidenceGraph;
  const record = global.ApexEvidenceFoundation.createClaimRecord({
    claim: "A claim can have an unresolved source ancestor.",
    sources: [
      { id: "copy-a", url: "https://a.example", derivedFrom: "wire-missing",
        sharedOriginWith: "copy-b", role: "unknown" },
      { id: "copy-b", url: "https://b.example", role: "unknown" }
    ],
    evidence: [
      { sourceId: "copy-a", stance: "supporting",
        passage: "The recorded passage exists but its origin is unresolved.", quality: "unknown" }
    ]
  });
  const graph = api.createGraph(record, { capturedAt: "2026-12-29T00:00:00.000Z" });
  assert.ok(graph.nodes.some(node => node.kind === "source-ancestor" &&
    node.sourceId === "wire-missing"));
  assert.ok(graph.nodes.some(node => node.kind === "origin-group" &&
    node.memberSourceIds.includes("copy-b")));
  assert.ok(graph.edges.some(edge => edge.relation === "derived-from"));
  assert.ok(graph.edges.some(edge => edge.relation === "shares-origin-with"));
  assert.equal(api.validateGraph(graph, record).ok, true);
});

test("tampering that promotes operator-asserted role or passage quality is rejected", () => {
  const record = capture.capture(base);
  record.sources[0].role = "primary";
  assert.equal(capture.validateRecord(record).ok, false);
  const second = capture.capture(base);
  second.evidence[0].quality = "primary";
  assert.equal(capture.validateRecord(second).ok, false);
});

test("operator role assertion is retained without qualifying support", () => {
  const record = capture.capture({...base, sourceRole:"expert"});
  assert.equal(record.sources[0].assertedRole, "expert");
  assert.equal(record.sources[0].role, "unknown");
  assert.equal(record.evidenceState, "insufficient-evidence");
});
