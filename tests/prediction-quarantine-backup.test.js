"use strict";
const test=require("node:test");const assert=require("node:assert/strict");
const A=require("../site/assets/atomic-store.js");const S=require("../site/assets/stewardship.js");
const NOW="2026-12-27T02:30:00.000Z";
function fake(seed){const m=new Map(Object.entries(seed||{}));return{map:m,getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}
test("A14 prediction quarantine keys allowlist exact",()=>{
  assert.equal(A.predictionQuarantineKeys().length,200);
  for(const k of ["apexvoidx-prediction-ledger-v1.corrupt.2","apexvoidx-prediction-resolutions-v1.corrupt.100"])
    {assert.ok(A.backupAllowlist().includes(k));assert.ok(A.isPredictionQuarantineKey(k));assert.ok(S.isPredictionQuarantineKey(k));}
  for(const k of ["apexvoidx-prediction-ledger-v1.corrupt.1","apexvoidx-prediction-ledger-v1.corrupt.101","apexvoidx-prediction-ledger-v1.corrupt.02"])
    {assert.ok(!A.backupAllowlist().includes(k));assert.ok(!A.isPredictionQuarantineKey(k));}
});
test("A14 collect export restore byte-exact, secret refused",()=>{
  const raw='{"tampered":  true}';
  const src=fake({"apexvoidx-prediction-ledger-v1.corrupt.5":raw,"apexvoidx-prediction-resolutions-v1.corrupt.2":"{broken"});
  const c=A.collectStores(src);
  assert.deepEqual(c.stores["apexvoidx-prediction-ledger-v1.corrupt.5"],{__corruptRaw:raw});
  const file=S.exportBackupFile(c.stores,{now:NOW});
  const insp=S.inspectBackupFile(file.content,{allowedStoreNames:A.backupAllowlist(),now:NOW});
  assert.ok(insp.warnings.some(w=>/prediction ledger quarantine/.test(w)));
  const r=S.restoreBackupFile(file.content,{},{ownerApproved:true,allowedStoreNames:A.backupAllowlist(),now:NOW});
  const dst=fake();A.atomicWrite(dst,r.writes);
  assert.equal(dst.getItem("apexvoidx-prediction-ledger-v1.corrupt.5"),raw);
  assert.equal(dst.getItem("apexvoidx-prediction-resolutions-v1.corrupt.2"),"{broken");
  const secret=fake({"apexvoidx-prediction-ledger-v1.corrupt.8":"-----BEGIN PRIVATE KEY-----\nx"});
  assert.throws(()=>S.exportBackupFile(A.collectStores(secret).stores,{now:NOW}),/secret-like/);
});
