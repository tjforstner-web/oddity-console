"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const api=require("../site/assets/github-review-import.js");
function pull(number,overrides){return Object.assign({number,base:{repo:{full_name:api.REPOSITORY}}},overrides||{});}
function review(id,state,overrides){return Object.assign({id,state,commit_id:"a".repeat(40),submitted_at:"2026-12-29T12:00:00Z",body:"PRIVATE review content"},overrides||{});}
function response(payload,status){return{ok:status===undefined||status===200,status:status===undefined?200:status,json:async()=>payload};}
test("review importer requests only public PR/review metadata and never stores review bodies",async()=>{
 const calls=[],events=[];
 const importer=api.createImporter({fetch:async(url,options)=>{
  calls.push({url,options});
  if(url.includes("/reviews?"))return response([review(11,"APPROVED"),review(12,"CHANGES_REQUESTED"),review(13,"COMMENTED")]);
  return response([pull(7)]);
 },capture:e=>{events.push(e);return{ok:true,status:"committed"};}});
 const result=await importer.importRecent();
 assert.equal(result.ok,true);assert.equal(result.scanned,3);assert.equal(result.accepted,3);assert.equal(result.committed,3);
 assert.equal(calls.length,2);assert.ok(calls.every(c=>c.options.method==="GET"&&c.options.credentials==="omit"&&c.options.redirect==="error"));
 assert.ok(calls.every(c=>c.options.headers.Authorization===undefined));
 assert.equal(events[0].id,"github-review:7:11");assert.equal(events[0].component,"github-review");
 assert.equal(events.every(e=>e.outcome==="neutral"),true);
 assert.ok(events.some(e=>e.detail.includes("approved")));assert.ok(!JSON.stringify(events).includes("PRIVATE review content"));
 assert.ok(events.every(e=>!Object.keys(e).some(k=>/reviewer|user|login|body|diff/i.test(k))));
 assert.ok(events.every(e=>!e.detail.includes("PRIVATE review content")));
});
test("review importer validates repository, PR number, review state, commit and time",async()=>{
 const events=[];
 const importer=api.createImporter({fetch:async(url)=>url.includes("/reviews?")?response([
  review(1,"APPROVED"),review(2,"APPROVED",{commit_id:"bad"}),
  review(3,"PENDING"),review(4,"COMMENTED",{submitted_at:"bad"})
 ]):response([pull(1),pull(2,{base:{repo:{full_name:"fork/other"}}}),pull(0)]),
 capture:e=>{events.push(e);return{ok:true,status:"queued"};}});
 const result=await importer.importRecent();
 assert.equal(result.accepted,1);assert.equal(result.skipped,5);assert.equal(result.queued,1);
 assert.equal(events[0].relatedId,"a".repeat(40));
});
test("review importer records no conclusion when API/capture fails and resets busy state",async()=>{
 let count=0;
 const importer=api.createImporter({fetch:async(url)=>{count++;if(url.includes("/reviews?"))return response({},403);return response([pull(3)]);},capture:()=>({ok:true})});
 const first=await importer.importRecent();assert.equal(first.ok,false);assert.equal(first.failed,1);
 const second=await importer.importRecent();assert.equal(second.ok,false);assert.equal(count,4);
});
test("review importer refuses overlap and does not call capture for invalid APIs",async()=>{
 let resolve;
 const importer=api.createImporter({fetch:()=>new Promise(r=>{resolve=r;}),capture:()=>({ok:true})});
 const first=importer.importRecent();const second=await importer.importRecent();
 assert.equal(second.ok,false);assert.match(second.reason,/already running/);
 resolve(response([]));assert.equal((await first).ok,true);
});
