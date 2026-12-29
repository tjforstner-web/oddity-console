"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
global.ApexEvidenceFoundation = require("../site/assets/evidence-foundation.js");
const capture = require("../site/assets/scanner-evidence-capture.js");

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
