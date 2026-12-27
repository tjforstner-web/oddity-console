"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");

test("B15 packet lists schedule, sources, N=0, no selective exclusion", () => {
  const doc = fs.readFileSync(path.join(root,
    "docs/prediction-resolution-readiness.md"), "utf8");
  for (const s of ["2027-01-18","Statistics Canada","2027-01-27",
    "Bank of Canada","Federal Reserve","2027-02-14","2027-03-31",
    "Copernicus","N=0","No selective exclusion","executed",
    "hash","3.8/5","unresolved-due"])
    assert.ok(doc.includes(s), s);
});

test("A33 pipeline writer UI present with confirm gate", () => {
  const html = fs.readFileSync(path.join(root,
    "site/intelligence/index.html"), "utf8");
  for (const id of ["evaluation-pipeline-spec",
    "evaluation-pipeline-confirm","evaluation-pipeline-save",
    "evaluation-pipeline-clear","evaluation-pipeline-output"])
    assert.ok(html.includes('id="' + id + '"'), id);
  assert.ok(html.includes("capped conditional"));
});

function loadUi(storage) {
  const els = {};
  const mk = () => ({ textContent:"", value:"", checked:false,
    addEventListener(){}, });
  const sandbox = { console, localStorage: storage,
    document: { readyState:"complete",
      getElementById:(id)=>els[id]||(els[id]=mk()),
      addEventListener(){} } };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const f of ["competitive-engine.js","three-role.js","three-role-store.js",
      "evaluation-ui.js"])
    vm.runInContext(fs.readFileSync(path.join(root,
      "site/assets", f), "utf8"), sandbox, { filename:f });
  return sandbox;
}
function memStorage() {
  const m = new Map();
  return { getItem:k=>m.has(k)?m.get(k):null,
    setItem:(k,v)=>m.set(k,String(v)), removeItem:k=>m.delete(k), _m:m };
}

test("A33 save invalid refused, nothing written; clear empty honest", () => {
  const st = memStorage(); const sb = loadUi(st);
  const w = sb.window.ApexEvaluationWriter;
  assert.equal(w.savePipeline("not json").ok, false);
  assert.equal(st._m.size, 0);
  assert.equal(w.savePipeline("").ok, false);
  const c = w.clearPipeline();
  assert.equal(c.ok, true); assert.match(c.message, /Nothing to clear/);
});

test("A33 save valid sealed pipeline then clear", () => {
  const st = memStorage(); const sb = loadUi(st);
  const tr = sb.window.ApexThreeRole;
  const actors = { discoverer:{id:"d1",modelFamily:"fam-a"},
    investigator:{id:"i1",modelFamily:"fam-a"},
    verifier:{id:"v1",modelFamily:"fam-a"} };
  const p = tr.createPipeline(actors);
  const serialized = p.serialize();
  const w = sb.window.ApexEvaluationWriter;
  const r = w.savePipeline(serialized);
  assert.equal(r.ok, true, r.message);
  assert.match(r.message, /No verdict is claimed/);
  assert.ok(st.getItem("apexvoidx-three-role-pipeline-v1"));
  const c = w.clearPipeline();
  assert.equal(c.ok, true); assert.match(c.message, /cleared/);
  assert.equal(st.getItem("apexvoidx-three-role-pipeline-v1"), null);
});
