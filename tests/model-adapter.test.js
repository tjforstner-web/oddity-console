"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const adapters=require("../site/assets/model-adapter.js"),runtime=require("../site/assets/runtime.js");
function prepared(){let permissions=runtime.setMode(runtime.defaultPermissions(),"assisted").state;permissions=runtime.grant(permissions,{kind:"provider",provider:"ext-a"}).state;const registry=runtime.createRegistry();registry.register({id:"ext-a",kind:"ai",capabilities:["reasoning"]});return{registry,getPermissions:()=>permissions,setPermissions:v=>{permissions=v;}};}
test("Universal Runtime is wired to the exact NullAdapter export by default",()=>{
 assert.strictEqual(runtime.modelAdapter,adapters.defaultAdapter);
 assert.equal(runtime.modelAdapter.id,"null");
 assert.equal(runtime.modelAdapter.capabilities.network,false);
});
test("NullAdapter is default, offline and failure-as-data",async()=>{const a=adapters.createDefaultAdapter();assert.equal(a.id,"null");assert.equal(a.capabilities.network,false);const r=await a.complete({task:"summarize",input:"Passage",scope:"public"});assert.equal(r.code,"unavailable");assert.equal(r.reasoningClass,"none");assert.equal(r.trustedEvidence,false);});
test("ModelAdapter requires live registration, AI grant, egress and owner approval",async()=>{const p=prepared();let approvals=0,calls=0;const a=adapters.createModelAdapter({providerId:"ext-a",runtime,registry:p.registry,getPermissions:p.getPermissions,approveRequest:()=>{approvals++;return false;},driver:{complete:()=>{calls++;return{ok:true,output:"candidate"};}}});const q={task:"challenge",input:"Public excerpt",scope:"public"};let r=await a.complete(q);assert.equal(r.code,"refused");assert.equal(approvals,0);assert.equal(calls,0);p.setPermissions(runtime.grant(p.getPermissions(),{kind:"dataEgress"}).state);r=await a.complete(q);assert.equal(r.code,"refused");assert.equal(approvals,1);assert.equal(calls,0);});
test("approved ModelAdapter sends only bounded task/input and labels output untrusted",async()=>{const p=prepared();p.setPermissions(runtime.grant(p.getPermissions(),{kind:"dataEgress"}).state);let review,payload;const a=adapters.createModelAdapter({providerId:"ext-a",runtime,registry:p.registry,getPermissions:p.getPermissions,approveRequest:r=>(review=r,true),driver:{complete:r=>(payload=r,{ok:true,output:"Candidate explanation"})}});const r=await a.complete({task:"explain",input:"Public passage",scope:"owner-approved",timeoutMs:1000});assert.equal(r.ok,true);assert.equal(r.reasoningClass,"external-model");assert.equal(r.trustedEvidence,false);assert.equal(r.scoreEffect,"none");assert.equal(r.publicationEffect,"none");assert.deepEqual(Object.keys(payload).sort(),["input","signal","task","timeoutMs"].sort());assert.equal(review.input,payload.input);assert.equal(payload.kernel,undefined);assert.equal(payload.memory,undefined);});
test("ModelAdapter contains malformed output, thrown failures and timeouts with no retry",async()=>{const p=prepared();p.setPermissions(runtime.grant(p.getPermissions(),{kind:"dataEgress"}).state);const b={providerId:"ext-a",runtime,registry:p.registry,getPermissions:p.getPermissions,approveRequest:()=>true};let calls=0;let a=adapters.createModelAdapter({...b,driver:{complete:()=>({ok:true,output:"x".repeat(12001)})}});let r=await a.complete({task:"summarize",input:"x",scope:"public"});assert.equal(r.code,"malformed");a=adapters.createModelAdapter({...b,driver:{complete:()=>{throw Error("vendor");}}});r=await a.complete({task:"summarize",input:"x",scope:"public"});assert.equal(r.code,"unavailable");a=adapters.createModelAdapter({...b,driver:{complete:()=>{calls++;return new Promise(()=>{});}}});r=await a.complete({task:"summarize",input:"x",scope:"public",timeoutMs:5});assert.equal(r.code,"timeout");assert.equal(calls,1);});

test("ModelAdapter revalidates live grants after asynchronous owner approval",async()=>{
 const p=prepared();
 p.setPermissions(runtime.grant(p.getPermissions(),{kind:"dataEgress"}).state);
 let releaseApproval,driverCalls=0;
 const approval=new Promise(resolve=>{releaseApproval=resolve;});
 const adapter=adapters.createModelAdapter({
  providerId:"ext-a",runtime,registry:p.registry,getPermissions:p.getPermissions,
  approveRequest:()=>approval,
  driver:{complete:()=>{driverCalls++;return{ok:true,output:"must not run"};}}
 });
 const pending=adapter.complete({task:"summarize",input:"A bounded excerpt",scope:"public"});
 await Promise.resolve();await Promise.resolve();
 p.setPermissions(runtime.revoke(p.getPermissions(),{kind:"provider",provider:"ext-a"}).state);
 releaseApproval(true);
 const result=await pending;
 assert.strictEqual(result.ok,false);
 assert.match(result.reason,/revoked during owner approval/i);
 assert.strictEqual(driverCalls,0);
});
test("ModelAdapter refuses unregistered providers and invalid task/scope",async()=>{const p=prepared();p.setPermissions(runtime.grant(p.getPermissions(),{kind:"dataEgress"}).state);p.registry.unregister("ext-a");const a=adapters.createModelAdapter({providerId:"ext-a",runtime,registry:p.registry,getPermissions:p.getPermissions,approveRequest:()=>true,driver:{complete:()=>({ok:true,output:"no"})}});assert.equal((await a.complete({task:"summarize",input:"x",scope:"public"})).code,"unavailable");});


test("ModelAdapter aborts an active request when provider egress permission is revoked",async()=>{
 const p=prepared();p.setPermissions(runtime.grant(p.getPermissions(),{kind:"dataEgress"}).state);
 let signal;const adapter=adapters.createModelAdapter({providerId:"ext-a",runtime,registry:p.registry,getPermissions:p.getPermissions,
  approveRequest:()=>true,driver:{complete:payload=>{signal=payload.signal;return new Promise(()=>{});}}});
 const pending=adapter.complete({task:"summarize",input:"A bounded public excerpt",scope:"public",timeoutMs:5000});
 for(let i=0;i<20&&!signal;i++)await new Promise(resolve=>setTimeout(resolve,5));
 assert.ok(signal);p.setPermissions(runtime.revoke(p.getPermissions(),{kind:"dataEgress"}).state);
 const result=await pending;assert.equal(result.ok,false);assert.equal(result.code,"refused");assert.equal(signal.aborted,true);
 assert.match(result.reason,/revoked during the provider request/i);
});

test("ModelAdapter captures approved driver method before asynchronous owner approval",async()=>{
 const p=prepared();p.setPermissions(runtime.grant(p.getPermissions(),{kind:"dataEgress"}).state);
 let approve,oldCalls=0,newCalls=0;const approval=new Promise(resolve=>{approve=resolve;});
 const driver={complete:()=>{oldCalls++;return{ok:true,output:"original driver"};}};
 const adapter=adapters.createModelAdapter({providerId:"ext-a",runtime,registry:p.registry,getPermissions:p.getPermissions,approveRequest:()=>approval,driver});
 const pending=adapter.complete({task:"summarize",input:"Public excerpt",scope:"public"});
 await Promise.resolve();await Promise.resolve();driver.complete=()=>{newCalls++;return{ok:true,output:"replacement driver"};};
 approve(true);const result=await pending;
 assert.equal(result.output,"original driver");assert.equal(oldCalls,1);assert.equal(newCalls,0);
});


test("ModelAdapter rejects a provider result if egress is revoked immediately before result acceptance",async()=>{
 const p=prepared();p.setPermissions(runtime.grant(p.getPermissions(),{kind:"dataEgress"}).state);
 let resolveDriver;
 const adapter=adapters.createModelAdapter({providerId:"ext-a",runtime,registry:p.registry,getPermissions:p.getPermissions,
  approveRequest:()=>true,driver:{complete:()=>new Promise(resolve=>{resolveDriver=resolve;})}});
 const pending=adapter.complete({task:"summarize",input:"A bounded public excerpt",scope:"public",timeoutMs:5000});
 for(let i=0;i<20&&!resolveDriver;i++)await new Promise(resolve=>setTimeout(resolve,5));
 assert.equal(typeof resolveDriver,"function");
 // Revoke and resolve in the same task, before the 50 ms polling timer can run.
 p.setPermissions(runtime.revoke(p.getPermissions(),{kind:"dataEgress"}).state);
 resolveDriver({ok:true,output:"This response must be rejected after revocation."});
 const result=await pending;
 assert.equal(result.ok,false);
 assert.equal(result.code,"refused");
 assert.match(result.reason,/revoked before response acceptance/i);
});
