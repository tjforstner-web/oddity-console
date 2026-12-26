"use strict";
const test=require("node:test"),assert=require("node:assert");
const ce=require("../site/assets/competitive-engine.js");
test("generalized decomposition, specificity and missing resolution",()=>{
 const a=ce.classify("Central bank raised rates 0.25% on 2026-12-01 and unemployment fell to 4%");
 assert.ok(a.atoms.length>=2); assert.ok(a.specificity>=55); assert.strictEqual(a.resolutionReady,true);
 const v=ce.classify("Secret huge thing they will do soon");
 assert.ok(v.specificity<a.specificity); assert.ok(v.missing.length>=2);
});
test("contradiction: negation, antonym and numeric conflict",()=>{
 assert.strictEqual(ce.contradiction("Water boils at 100 degrees","Water does not boil at 100 degrees").contradiction,true);
 assert.strictEqual(ce.contradiction("Revenue rose in 2026","Revenue fell in 2026").contradiction,true);
 assert.strictEqual(ce.contradiction("Revenue rose 5% in 2026","Revenue rose 9% in 2026").contradiction,true);
 assert.strictEqual(ce.contradiction("Revenue rose in 2026","Weather changed in 2026").contradiction,false);
});
test("copied evidence collapses; contested and abstention explicit",()=>{
 const a=ce.assess({claim:"Value exceeded 5 in 2026",evidence:[
  {id:"wire",text:"wire passage",stance:"supporting",quality:"reporting"},
  {id:"copy",text:"copy passage",stance:"supporting",quality:"reporting",derivedFrom:"wire"},
  {id:"primary",text:"primary passage",stance:"contradicting",quality:"primary"}]});
 assert.strictEqual(a.independentRoots,2); assert.strictEqual(a.copiesCollapsed,1);
 assert.strictEqual(a.state,"contested"); assert.strictEqual(a.abstain,true);
 const none=ce.assess({claim:"Something happened"});
 assert.strictEqual(none.state,"not-investigated"); assert.strictEqual(none.abstain,true);
});
test("research plan includes counter and independence checks",()=>{
 const p=ce.researchPlan("Drug X reduces deaths by 20% by 2027");
 assert.deepStrictEqual(p.checks.map(x=>x.role),["primary","support","counter","independence","resolution"]);
});
test("benchmark reports engine vs fixed and sham, synthetic labelled",()=>{
 const b=ce.benchmark(ce.syntheticCases());
 assert.strictEqual(b.n,40); assert.ok(b.engine.accuracy>b.fixedBaseRate.accuracy);
 assert.ok(b.engine.brier<b.fixedBaseRate.brier); assert.match(b.interpretation,/does not prove/);
});
