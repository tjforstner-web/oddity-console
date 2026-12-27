"use strict";
const test=require("node:test"),assert=require("node:assert");
const pl=require("../site/assets/prediction-ledger.js");
const ce=require("../site/assets/competitive-engine.js");
const NOW="2026-12-26T22:30:00Z";
function draft(over){
  const passage="Primary source states the measured value and reporting date";
  return Object.assign({id:"pred-test-1",proposition:"Measured value exceeds 10 by 2027-03-01",
    resolutionTest:"Official dataset value for 2027-02 exceeds 10; tie at exactly 10 counts false",
    sourceOfTruth:"Official dataset first release",deadline:"2027-03-01T00:00:00Z",timezone:"UTC",
    tieRule:"tie=false",voidRule:"void only if dataset discontinued before deadline (pre-registered)",
    subject:"science",probability:0.7,comparatorProbability:0.5,
    counterSearch:"Searched for contradicting primary measurements and corrections; none found",
    independenceRoots:["official-dataset"],notAlreadyResolved:true,duplicateCheck:"passed",
    evidence:[{passage,source:"Official dataset",url:"https://example.test/data",
      retrievedAt:"2026-12-26T12:00:00Z",locator:"table 1",passageSha256:ce.passageHash(passage)}]},over||{});
}
test("valid draft locks with hash chain; tamper breaks verification",()=>{
  const a=pl.lockPrediction(draft(),"GENESIS",{now:NOW});
  const b=pl.lockPrediction(draft({id:"pred-test-2",proposition:"Measured value exceeds 20 by 2027-03-01"}),a.hash,{now:NOW});
  assert.strictEqual(pl.verifyLedger([a,b]).ok,true);
  const tampered=Object.assign({},a,{probability:0.99});
  assert.strictEqual(pl.verifyLedger([tampered,b]).ok,false);
});
test("backdating, already-resolved, missing provenance and hash mismatch are refused",()=>{
  assert.strictEqual(pl.validateDraft(draft({deadline:"2026-12-01T00:00:00Z"}),{now:NOW}).ok,false);
  assert.strictEqual(pl.validateDraft(draft({notAlreadyResolved:false}),{now:NOW}).ok,false);
  assert.strictEqual(pl.validateDraft(draft({evidence:[{passage:"x"}]}),{now:NOW}).ok,false);
  const bad=draft();bad.evidence[0].passageSha256="0".repeat(64);
  assert.strictEqual(pl.validateDraft(bad,{now:NOW}).ok,false);
  assert.throws(()=>pl.lockPrediction(draft({probability:1}),"GENESIS",{now:NOW}),/cannot lock/);
});
test("scoring: Brier vs locked comparator, calibration, exclusion discipline",()=>{
  const recs=[];let prev="GENESIS";
  for(let i=0;i<20;i++){const r=pl.lockPrediction(draft({id:"p"+i,proposition:"Measured value exceeds "+(10+i)+" by 2027-03-01",probability:i<15?0.8:0.2}),prev,{now:NOW});recs.push(r);prev=r.hash;}
  const res={};recs.forEach((r,i)=>res[r.id]={outcome:i<15?1:0,executedCheck:true,recordHash:r.hash,resolvedAt:"2027-03-02T00:00:00Z",checkSource:"Official dataset first release"});
  const s=pl.scoreResolved(recs,res,{now:"2027-03-03T00:00:00Z"});
  assert.strictEqual(s.n,20);assert.strictEqual(s.gate20,true);assert.strictEqual(s.gate50,false);
  assert.ok(s.engine.brier<s.comparator.brier);assert.strictEqual(s.beatsComparator,true);
  assert.ok(Object.keys(s.calibrationBuckets).length>=2);
  const sneaky=Object.assign({},res);sneaky.p0={outcome:0,excluded:true,exclusionReason:"looked bad",executedCheck:true,recordHash:recs[0].hash,resolvedAt:"2027-03-02T00:00:00Z",checkSource:"Official dataset first release"};
  const s2=pl.scoreResolved(recs,sneaky,{now:"2027-03-03T00:00:00Z"});
  assert.strictEqual(s2.n,20,"non-pre-registered exclusion must still count");
  const legit=Object.assign({},res);legit.p0={outcome:null,excluded:true,exclusionReason:"dataset discontinued",executedCheck:true,recordHash:recs[0].hash,resolvedAt:"2027-03-02T00:00:00Z",checkSource:"Official dataset discontinuation notice"};
  assert.strictEqual(pl.scoreResolved(recs,legit,{preregisteredExclusions:["dataset discontinued"],now:"2027-03-03T00:00:00Z"}).n,19);
});
test("cohort readiness arithmetic and stop rule",()=>{
  const c=pl.cohortReadiness({included:45,excluded:3});
  assert.strictEqual(c.toMinimum,3);assert.strictEqual(c.toTarget,15);assert.strictEqual(c.earliestDaysAtCap6,3);
  assert.match(pl.cohortReadiness({included:60}).nextStep,/STOP/);
});
test("labelling agreement kappa with conditional cap",()=>{
  const good=pl.labellingAgreement([["t","t"],["f","f"],["t","t"],["f","f"],["t","f"],["f","f"]]);
  assert.ok(good.kappa>0.4);
  const bad=pl.labellingAgreement([["t","f"],["f","t"],["t","f"],["f","t"]]);
  assert.ok(bad.kappa<0.4);assert.match(bad.verdict,/conditional/);
});

test("reliability: duplicate ids, bad urls/dates, exclusion without executed check refused",()=>{
  assert.strictEqual(pl.validateDraft(draft(),{now:NOW,existingIds:["pred-test-1"]}).ok,false);
  const badUrl=draft();badUrl.evidence[0].url="javascript:alert(1)";
  assert.strictEqual(pl.validateDraft(badUrl,{now:NOW}).ok,false);
  const badDate=draft();badDate.evidence[0].retrievedAt="not-a-date";
  assert.strictEqual(pl.validateDraft(badDate,{now:NOW}).ok,false);
  const a=pl.lockPrediction(draft(),"GENESIS",{now:NOW});
  const dup=pl.lockPrediction(draft(),a.hash,{now:NOW});
  assert.strictEqual(pl.verifyLedger([a,dup]).ok,false,"duplicate id in ledger must fail");
  const s=pl.scoreResolved([a],{"pred-test-1":{outcome:null,excluded:true,exclusionReason:"dataset discontinued"}},
    {preregisteredExclusions:["dataset discontinued"]});
  assert.strictEqual(s.excluded.length,0,"exclusion without executed check must not count");
  assert.strictEqual(s.unresolved.length,1);
  const s2=pl.scoreResolved([a],{"pred-test-1":{outcome:2,executedCheck:true,recordHash:a.hash,resolvedAt:"2027-03-02T00:00:00Z",checkSource:"Official dataset first release"}});
  assert.strictEqual(s2.n,0,"non-binary outcome must not score");
});

test("AVX-M45 auditor: rehashed invalid record neither verifies nor scores",()=>{
  const a=pl.lockPrediction(draft(),"GENESIS",{now:NOW});
  const forged=Object.assign({},a,{probability:0.99,deadline:"2020-01-01T00:00:00Z"});
  delete forged.hash;forged.hash=ce.sha256Hex(pl.canonical(forged));
  assert.strictEqual(pl.verifyLedger([forged]).ok,false);
  const s=pl.scoreResolved([forged],{"pred-test-1":{outcome:1,executedCheck:true,recordHash:forged.hash,
    resolvedAt:"2027-03-02T00:00:00Z",checkSource:"Official dataset first release"}});
  assert.strictEqual(s.n,0);assert.strictEqual(s.invalidLedger,true);
  assert.throws(()=>pl.canonical({x:undefined}),/unsupported/);
  assert.throws(()=>pl.canonical({x:NaN}),/non-finite/);
  const noProv=pl.scoreResolved([a],{"pred-test-1":{outcome:1,executedCheck:true,recordHash:a.hash}});
  assert.strictEqual(noProv.n,0,"resolution without date/source must stay unresolved");
});

test("AVX-M45 auditor: pre-deadline resolution needs early evidence",()=>{
  const a=pl.lockPrediction(draft(),"GENESIS",{now:NOW});
  const early=pl.scoreResolved([a],{"pred-test-1":{outcome:1,executedCheck:true,recordHash:a.hash,
    resolvedAt:"2026-12-27T00:00:00Z",checkSource:"Official dataset first release"}});
  assert.strictEqual(early.n,0);
  const justified=pl.scoreResolved([a],{"pred-test-1":{outcome:1,executedCheck:true,recordHash:a.hash,
    resolvedAt:"2026-12-27T00:00:00Z",checkSource:"Official dataset first release",
    earlyResolutionEvidence:"Official dataset published final value early with release note"}});
  assert.strictEqual(justified.n,1);
});

test("auditor: duplicate copies and selective resolution cannot pass gates",()=>{
  const one=pl.lockPrediction(draft(),"GENESIS",{now:NOW});
  const dup=pl.scoreResolved(Array(20).fill(one),
    {"pred-test-1":{outcome:1,executedCheck:true,recordHash:one.hash,resolvedAt:"2027-03-02T00:00:00Z",checkSource:"Official dataset first release"}});
  assert.strictEqual(dup.n,0);assert.strictEqual(dup.gate20,false);
  const recs=[];let prev="GENESIS";
  for(let i=0;i<21;i++){const r=pl.lockPrediction(draft({id:"s"+i,proposition:"Measured value exceeds "+(100+i)+" by 2027-03-01"}),prev,{now:NOW});recs.push(r);prev=r.hash;}
  const res={};recs.slice(0,20).forEach(r=>res[r.id]={outcome:1,executedCheck:true,recordHash:r.hash,
    resolvedAt:"2027-03-02T00:00:00Z",checkSource:"Official dataset first release"});
  const selective=pl.scoreResolved(recs,res,{now:"2027-03-03T00:00:00Z"});
  assert.strictEqual(selective.n,20);
  assert.deepStrictEqual(selective.unresolvedDue,["s20"]);
  assert.strictEqual(selective.gate20,false);
  const posthoc=Object.assign({},res);
  posthoc.s0={outcome:null,excluded:true,exclusionReason:"invented reason",executedCheck:true,recordHash:recs[0].hash,
    resolvedAt:"2027-03-02T00:00:00Z",checkSource:"Official dataset first release"};
  assert.strictEqual(pl.scoreResolved(recs,posthoc,
    {preregisteredExclusions:["invented reason"]}).excluded.length,0);
});
