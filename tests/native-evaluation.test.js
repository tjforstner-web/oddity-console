"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const api=require("../site/assets/native-evaluation.js");
function arm(prefix,n,successes,cost,duration,probability){return Array.from({length:n},function(_,i){return{caseId:"heldout-case-"+String(i+1).padStart(3,"0"),outcome:i<successes,evidenceRef:"independent-resolution:"+i,resolvedAt:"2026-12-20T12:00:00Z",resourceUnits:cost,durationMs:duration,probability:probability};});}
function packet(){return{protocol:api.PROTOCOL,preregistration:{id:"pre-reg-2026-12-01-01",hash:"a".repeat(64),frozen:true,registeredAt:"2026-12-01T12:00:00Z",candidateAuthorId:"owner-apexvoidx",candidateVersion:"candidate-policy-v1",fixedPolicyVersion:"fixed-policy-v1",
 shamPolicyVersion:"sham-policy-v1",taskDomain:"bounded intelligence triage",
 successCriterion:"independent resolution success per case",
 resourceMetric:"measured compute and human review units",resourceUnit:"normalized resource units",
 samplingPlan:"consecutive eligible cases with blinded random arm assignment",
 exclusions:"duplicate, unresolvable or training-overlap cases excluded before unblinding",
 stoppingRule:"fixed N=20 minimum and no optional stopping",
 sourceAdjudication:"independent two-reviewer adjudication with tie-break",
 analysisVersion:"paired-student-t-v1"},owner:{id:"owner-apexvoidx",organization:"ApexVoidX"},evaluator:{id:"external-reviewer",organization:"External Research Lab"},dataset:{heldOut:true,sealed:true,sealedHash:"b".repeat(64),manifestRef:"external-eval:sealed-dataset",collectionStartedAt:"2026-12-10T00:00:00Z",sealedAt:"2026-12-21T00:00:00Z",trainingCaseIds:["training-case-001"]},objective:{requiredQualityDelta:0.05,requiredResourceSaving:0.1},arms:{candidate:arm("c",20,15,7,7000,0.8),fixed:arm("f",20,8,10,10000,0.6),sham:arm("s",20,7,12,11000,0.55)},attestation:{keyId:"external-key-2026",signature:"s".repeat(64)}};}
test("browser-facing evaluator refuses caller-supplied verifier callbacks",async()=>{
 const r=await api.createEvaluator({verifyAttestation:()=>true}).evaluate(packet());
 assert.equal(r.ok,false);assert.match(r.reason,/verifier is not configured/);
 assert.equal(globalThis.ApexNativeEvaluation.createTestEvaluator,undefined);
});
test("Node-only synthetic verifier factory exercises mechanism paths, not production trust",async()=>{
 const r=await api.createTestEvaluator({verifyAttestation:()=>true}).evaluate(packet());
 assert.equal(r.ok,true);assert.equal(api.isVerifiedResult(r.result),true);
});
test("authenticated paired held-out evaluation measures quality, efficiency, duration and calibration",async()=>{const r=await api.createTestEvaluator({verifyAttestation:async(text,att)=>typeof text==="string"&&att.keyId==="external-key-2026"}).evaluate(packet());assert.equal(r.ok,true);assert.equal(api.isVerifiedResult(r.result),true);assert.equal(r.result.status,"verified-improvement");assert.equal(r.result.benchmark.n,20);assert.equal(r.result.benchmark.candidate,0.75);assert.equal(r.result.benchmark.fixed,0.4);assert.equal(r.result.benchmark.sham,0.35);assert.equal(r.result.efficiency.candidateMeanResourceUnits,7);assert.ok(Math.abs(r.result.calibration.candidateBrier-0.19)<1e-12,
  "Brier score must match within floating-point tolerance");assert.equal(api.isVerifiedResult(JSON.parse(JSON.stringify(r.result))),false);});
test("evaluation rejects training overlap, nonpaired arms, undersized cohorts and dependent reviewer",async()=>{const e=api.createTestEvaluator({verifyAttestation:()=>true});let p=packet();p.dataset.trainingCaseIds.push("heldout-case-001");assert.equal((await e.evaluate(p)).ok,false);p=packet();p.arms.fixed[0].caseId="different-heldout-case-001";assert.match((await e.evaluate(p)).reason,/identical held-out case IDs/);p=packet();p.arms.candidate=p.arms.candidate.slice(0,19);assert.match((await e.evaluate(p)).reason,/20–5000/);p=packet();p.evaluator.organization=p.owner.organization;assert.match((await e.evaluate(p)).reason,/not separated/);});
test("evaluation rejects false signature, late preregistration and invalid probabilities",async()=>{let p=packet();assert.equal((await api.createTestEvaluator({verifyAttestation:()=>false}).evaluate(p)).ok,false);p=packet();p.preregistration.registeredAt="2026-12-15T00:00:00Z";assert.match((await api.createTestEvaluator({verifyAttestation:()=>true}).evaluate(p)).reason,/preregistration must freeze/);p=packet();p.arms.candidate[0].probability=1.2;assert.match((await api.createTestEvaluator({verifyAttestation:()=>true}).evaluate(p)).reason,/probability must be in/);});
test("authenticated negative results are retained but never reported as improvement",async()=>{const p=packet();p.arms.candidate=arm("c",20,12,11,7000,0.6);const r=await api.createTestEvaluator({verifyAttestation:()=>true}).evaluate(p);assert.equal(r.ok,true);assert.equal(r.result.status,"measured-no-improvement");assert.equal(api.isVerifiedResult(r.result),true);});

test("evaluation requires complete preregistration and paired case evidence",async()=>{
 const e=api.createTestEvaluator({verifyAttestation:()=>true});
 let p=packet();delete p.preregistration.resourceUnit;
 assert.match((await e.evaluate(p)).reason,/preregistration must freeze/i);
 p=packet();p.arms.candidate[0].evidenceRef="different-resolution-ref";
 assert.match((await e.evaluate(p)).reason,/same independent resolution evidence/i);
 p=packet();p.arms.sham[1].resolvedAt="2026-12-20T12:01:00Z";
 assert.match((await e.evaluate(p)).reason,/same independent resolution evidence/i);
});


test("evaluation timestamps reject impossible calendar dates and missing timezone",async()=>{
 const evaluator=api.createTestEvaluator({verifyAttestation:()=>true});
 let p=packet();p.dataset.collectionStartedAt="2026-02-30T00:00:00Z";
 assert.match((await evaluator.evaluate(p)).reason,/preregistration must freeze/i);
 p=packet();p.dataset.sealedAt="2026-12-21";
 assert.match((await evaluator.evaluate(p)).reason,/preregistration must freeze/i);
 p=packet();p.arms.candidate[0].resolvedAt="2026-02-30T12:00:00Z";
 assert.match((await evaluator.evaluate(p)).reason,/resolved outcome evidence/i);
});
