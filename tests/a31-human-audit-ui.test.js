"use strict";
/* A31: B13 human-audit UI wiring. Fake DOM + real browser scripts.
   Mechanism only; no labellers secured/verified, nothing stored. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");

function loadUi() {
  const ids = ["human-audit-cases","human-audit-seed","human-audit-sample-size",
    "human-audit-rate","human-audit-export-confirm","human-audit-export-button",
    "human-audit-packet","human-audit-coordinator","human-audit-role",
    "human-audit-refs","human-audit-template-button","human-audit-workspace",
    "human-audit-seal-button","human-audit-sub-a","human-audit-sub-b",
    "human-audit-assess-button","human-audit-sub-adjudicator",
    "human-audit-import-confirm","human-audit-import-button","human-audit-output",
    "human-audit-record","human-audit-clear-button"];
  const elements = {};
  for (const id of ids) elements[id] = { id, value: "", checked: false,
    textContent: "", handlers: {},
    addEventListener(ev, fn) { this.handlers[ev] = fn; },
    click() { this.handlers.click(); } };
  elements["human-audit-role"].value = "labeller";
  let writes = 0;
  const sandbox = { console, URL, TextEncoder,
    document: { readyState: "complete",
      getElementById: (id) => elements[id] || null, addEventListener() {} },
    localStorage: { getItem: () => null,
      setItem() { writes++; }, removeItem() { writes++; } } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const name of ["competitive-engine.js","prediction-ledger.js",
      "three-role.js","human-audit-labelling.js","human-audit-ui.js"]) {
    vm.runInContext(fs.readFileSync(
      path.join(root, "site/assets", name), "utf8"), sandbox,
      { filename: name });
  }
  return { elements, sandbox, writes: () => writes };
}
function cases(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: "case-" + i,
    claim: "Claim number " + i + " is supported by evidence",
    systemVerdict: i % 4 === 3 ? "abstain" : "supported",
    evidence: [{ passage: "Evidence passage " + i +
        " plainly supports the claim as written here.",
      source: "Example Source", url: "https://example.com/" + i,
      retrievedAt: "2026-12-27T00:00:00Z", locator: "para 1",
      stance: "supporting" }] }));
}
function fillTemplate(ui, id, labelFor, at) {
  const t = JSON.parse(ui.elements["human-audit-workspace"].value);
  t.labellerId = id; t.submittedAt = at;
  t.attestations = { human: true, independent: true, blind: true };
  t.labels = t.labels.map((l, i) => ({ caseRef: l.caseRef,
    label: labelFor(i, l.caseRef), rationale: "passage reading" }));
  ui.elements["human-audit-workspace"].value = JSON.stringify(t);
  ui.elements["human-audit-seal-button"].click();
  assert.match(ui.elements["human-audit-output"].textContent,
    /caller-asserted/);
  return ui.elements["human-audit-workspace"].value;
}

test("static wiring: scripts once in dependency order, honest section, no storage/innerHTML in UI", () => {
  const html = fs.readFileSync(path.join(root,
    "site/intelligence/index.html"), "utf8");
  const srcs = [...html.matchAll(/src="\.\.\/assets\/([^"]+)"/g)].map(m => m[1]);
  for (const n of ["human-audit-labelling.js", "human-audit-ui.js"]) {
    assert.strictEqual(srcs.filter(s => s === n).length, 1, n);
  }
  assert.ok(srcs.indexOf("three-role.js") <
    srcs.indexOf("human-audit-labelling.js"));
  assert.ok(srcs.indexOf("prediction-ledger.js") <
    srcs.indexOf("human-audit-labelling.js"));
  assert.ok(srcs.indexOf("human-audit-labelling.js") <
    srcs.indexOf("human-audit-ui.js"));
  const section = html.slice(html.indexOf("Human audit labelling packet"),
    html.indexOf('id="method-title"'));
  assert.match(section, /never be sent to labellers/);
  assert.match(section, /No labellers are secured/);
  assert.match(section, /unknown, never zero/);
  assert.match(section, /Rating remains 3\.8\/5/);
  assert.strictEqual((html.match(/id="human-audit-output"/g) || []).length, 1);
  const ui = fs.readFileSync(path.join(root,
    "site/assets/human-audit-ui.js"), "utf8");
  assert.doesNotMatch(ui, /localStorage\.|innerHTML|outerHTML|document\.write/);
});

test("export requires confirm, packet blind, coordinator separate, nothing stored", () => {
  const ui = loadUi();
  const e = ui.elements;
  e["human-audit-cases"].value = JSON.stringify(cases(4));
  e["human-audit-seed"].value = "seed-one-1";
  e["human-audit-sample-size"].value = "4";
  e["human-audit-export-button"].click();
  assert.match(e["human-audit-output"].textContent, /confirm coordinator/);
  assert.strictEqual(e["human-audit-packet"].value, "");
  e["human-audit-export-confirm"].checked = true;
  e["human-audit-export-button"].click();
  const packet = JSON.parse(e["human-audit-packet"].value);
  const coord = JSON.parse(e["human-audit-coordinator"].value);
  assert.strictEqual(packet.cases.length, 4);
  assert.doesNotMatch(JSON.stringify(packet),
    /\"systemVerdict\"|\"stance\"|\"case-0\"/);
  assert.strictEqual(coord.mapping.length, 4);
  assert.match(e["human-audit-output"].textContent, /never send it/);
  assert.match(e["human-audit-output"].textContent, /No labellers are secured/);
  assert.strictEqual(ui.writes(), 0);
});

test("full flow: template/seal x2, assess kappa, adjudicate, import Wilson/abstain", () => {
  const ui = loadUi(); const e = ui.elements;
  e["human-audit-cases"].value = JSON.stringify(cases(4));
  e["human-audit-seed"].value = "seed-two-2";
  e["human-audit-rate"].value = "1";
  e["human-audit-export-confirm"].checked = true;
  e["human-audit-export-button"].click();
  assert.ok(e["human-audit-packet"].value);
  e["human-audit-template-button"].click();
  e["human-audit-sub-a"].value = fillTemplate(ui, "alice",
    () => "supported", "2026-12-27T01:00:00Z");
  e["human-audit-template-button"].click();
  e["human-audit-sub-b"].value = fillTemplate(ui, "bob",
    (i) => i === 0 ? "uncertain" : "supported", "2026-12-27T02:00:00Z");
  e["human-audit-assess-button"].click();
  assert.match(e["human-audit-output"].textContent, /Pre-adjudication/);
  assert.match(e["human-audit-output"].textContent, /Disagreements 1/);
  assert.match(e["human-audit-output"].textContent, /conditional cap/);
  const refs = e["human-audit-output"].textContent
    .match(/Disagreements 1: (case-[0-9a-f]+)/)[1];
  e["human-audit-role"].value = "adjudicator";
  e["human-audit-refs"].value = refs;
  e["human-audit-template-button"].click();
  e["human-audit-sub-adjudicator"].value = fillTemplate(ui, "carol",
    () => "supported", "2026-12-27T03:00:00Z");
  e["human-audit-import-button"].click();
  assert.match(e["human-audit-output"].textContent, /confirm identities/);
  e["human-audit-import-confirm"].checked = true;
  e["human-audit-import-button"].click();
  const out = e["human-audit-output"].textContent;
  assert.match(out, /assessed and scored/);
  assert.ok(JSON.parse(e["human-audit-record"].value).finalLabels.length === 4);
  assert.match(out, /Wilson 95%/);
  assert.match(out, /Abstentions: 1/);
  assert.match(out, /labellers not secured/);
  assert.match(out, /rating remains 3\.8\/5/);
  assert.strictEqual(ui.writes(), 0);
});

test("tampered packet and same identity refused through UI", () => {
  const ui = loadUi(); const e = ui.elements;
  const api = ui.sandbox.ApexHumanAuditUi;
  const exp = api.exportPacket(cases(2), { seed: "s", sampleSize: 2 });
  assert.ok(exp.ok);
  const tampered = JSON.parse(JSON.stringify(exp.packet));
  tampered.cases[0].claim = "A different claim entirely here";
  const t = api.makeTemplate(tampered, "labeller");
  assert.strictEqual(t.ok, false);
  assert.match(t.message, /Refused/);
  const bad = api.exportPacket(cases(2), { seed: "s", rate: 0.5, sampleSize: 1 });
  assert.strictEqual(bad.ok, false);
});

test("auditor regressions: confirm reuse, stale clear, adjudicator refs, empty seal, clear button", () => {
  const ui = loadUi(); const e = ui.elements; const api = ui.sandbox.ApexHumanAuditUi;
  e["human-audit-cases"].value = JSON.stringify(cases(2));
  e["human-audit-seed"].value = "long-seed-1";
  e["human-audit-sample-size"].value = "2";
  e["human-audit-export-confirm"].checked = true;
  e["human-audit-export-button"].click();
  assert.ok(e["human-audit-packet"].value);
  assert.strictEqual(e["human-audit-export-confirm"].checked, false);
  assert.strictEqual(e["human-audit-cases"].value, "");
  // second export without fresh confirm clears stale packet
  e["human-audit-cases"].value = JSON.stringify(cases(2));
  e["human-audit-export-button"].click();
  assert.strictEqual(e["human-audit-packet"].value, "");
  const exp = api.exportPacket(cases(2), { seed: "long-seed-2", sampleSize: 2 });
  assert.strictEqual(api.makeTemplate(exp.packet, "adjudicator").ok, false);
  assert.strictEqual(api.seal({ labels: [] }).ok, false);
  e["human-audit-coordinator"].value = "secret";
  e["human-audit-clear-button"].click();
  assert.strictEqual(e["human-audit-coordinator"].value, "");
});
