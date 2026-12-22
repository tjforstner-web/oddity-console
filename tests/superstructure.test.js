const assert=require('assert');const acs=require('../site/assets/superstructure.js');
const odi=require('../site/assets/beyond-frontier.js');const hode=require('../site/assets/hode.js');
let n=0;function t(name,fn){fn();n++;console.log('ok',name)}
t('spec advisory no auto',()=>{assert.strictEqual(acs.SPEC.autoPromotion,false);assert.strictEqual(acs.SPEC.publicationEffect,'none');assert.strictEqual(acs.SPEC.systems.length,8)});
t('kernel abstains underspecified',()=>{assert.strictEqual(acs.kernelPlan({}).abstain,true)});
t('kernel plan owners unique systems',()=>{const p=acs.kernelPlan({claim:'x',evidence:[{source:'a'}],observations:[{features:{a:1},label:1}],unknown:true,budget:100});assert(p.ok&&p.withinBudget);assert(p.steps.every(s=>s.owner));assert(p.steps.some(s=>s.system==='adversarial-laboratory'))});
t('kernel budget truncation named',()=>{const p=acs.kernelPlan({claim:'x',budget:3});assert.strictEqual(p.withinBudget,false);assert(p.truncated.length>0)});
t('memory partitions+chain+tamper import refused',()=>{const m=acs.createMemory(null);m.append('evidence','e',{a:1},{src:'x'});m.append('negative','f',{b:2});assert(m.verify().ok);assert.throws(()=>m.append('bogus','x',{}));const bad=JSON.parse(m.exportState());bad.records[0].payload.a=99;assert.throws(()=>m.importState(JSON.stringify(bad)));assert.strictEqual(m.all().length,2)});
t('factory forge/test candidate',()=>{const f=acs.forgeInstrument({name:'det',terms:[{feature:'a',weight:2},{feature:'b',weight:-1}],threshold:2});assert(f.ok);assert.strictEqual(f.instrument.status,'candidate');const r=acs.testInstrument(f.instrument,[{id:'1',features:{a:1},label:1},{id:'2',features:{b:1},label:0}]);assert.strictEqual(r.accuracy,1)});
t('promotion gate blocks overlap/no-owner/weak',()=>{const f=acs.forgeInstrument({terms:[{feature:'a',weight:1}]}).instrument;
 assert.strictEqual(acs.promotionGate(f,{heldOutCaseIds:['1','2','3','4','5','6','7','8'],mintingCaseIds:['1'],heldOutAccuracy:.9,baselineAccuracy:.5},true).promotable,false);
 assert.strictEqual(acs.promotionGate(f,{heldOutCaseIds:['1','2','3','4','5','6','7','8'],mintingCaseIds:[],heldOutAccuracy:.9,baselineAccuracy:.5},false).promotable,false);
 assert.strictEqual(acs.promotionGate(f,{heldOutCaseIds:['1','2','3','4','5','6','7','8'],mintingCaseIds:['m1'],heldOutAccuracy:.9,baselineAccuracy:.5,recordedTest:{instrumentId:f.id,caseIds:['1','2','3','4','5','6','7','8']}},true).promotable,true)});
t('adversarial catches single-source+overfit+agreement',()=>{const r=acs.adversarialLab({evidence:[{source:'s'},{source:'s'}],fitAccuracy:1,fitN:5,agreementOnly:true});const k=r.challenges.map(c=>c.kind);assert(k.includes('single-source-dependence')&&k.includes('fabricated-pattern-risk')&&k.includes('agreement-is-not-verification')&&k.includes('counter-evidence-unrecorded'))});
t('agency bounded budget value order',()=>{const q=acs.agencyQueue([{id:'a',cost:10,impact:1,falsificationPower:.1,infoGain:.1},{id:'b',cost:5,impact:2,falsificationPower:1,infoGain:1}],10);assert.strictEqual(q.accepted[0].id,'b');assert(q.spent<=10)});
t('certify superiority only where wins synthetic labelled',()=>{const cases=Array.from({length:20},(_,i)=>({features:{a:i%2},label:i%2}));const r=acs.certify(f=>f.a,{majority:()=>0,perfect:f=>f.a},cases,{matchedBudget:true,blind:true});assert.deepStrictEqual(r.wins,['majority']);assert.deepStrictEqual(r.ties,['perfect']);assert.strictEqual(r.evidenceClass,'synthetic-mechanism-only');assert.strictEqual(r.demonstratedOnRealRecords,false)});
t('runCycle delegates ODI/HODE records failures',()=>{const m=acs.createMemory(null);const obs=Array.from({length:16},(_,i)=>({features:{a:i%2,b:(i>>1)%2},label:(i%2)^((i>>1)%2)}));const tr=acs.runCycle({id:'c1',observations:obs,claim:'test claim',evidence:[{source:'x',stance:'supporting'}],conclusion:{evidence:[{source:'x'}]}},{odi,hode},m);assert(tr.stages.length>=3);assert(m.verify().ok);const tr2=acs.runCycle({claim:'x'},{hode:{discover(){throw new Error('boom')}}},m);assert(tr2.stages.some(s=>s.result==='failed'))});
t('input not mutated',()=>{const inp={claim:'x',evidence:[{source:'a'}]};const s=JSON.stringify(inp);acs.kernelPlan(inp);acs.adversarialLab(inp);assert.strictEqual(JSON.stringify(inp),s)});

t('verifier attacks blocked',()=>{
 assert.strictEqual(acs.promotionGate(null,{heldOutCaseIds:[1,2,3,4,5,6,7,8],mintingCaseIds:[],heldOutAccuracy:999,baselineAccuracy:-5},true).promotable,false);
 const c=acs.certify(()=>1,{base:()=>0},[{features:{},label:1}],{realRecords:true,blind:false,matchedBudget:false});
 assert.strictEqual(c.demonstratedOnRealRecords,false);assert.deepStrictEqual(c.superiorityClaimedOnlyWhere,[]);
 const m=acs.createMemory(null);m.append('evidence','e',{a:1});
 assert.throws(()=>m.importState(JSON.stringify({kind:'apexvoidx-acs',records:[]})));
 assert.strictEqual(acs.agencyQueue([{id:'a',cost:5}],0).accepted.length,0);
 assert.strictEqual(acs.kernelPlan({claim:'x',budget:0}).budget,0);
 const tr=acs.runCycle({claim:'x',budget:1},{hode:{discover(){throw new Error('should not run')}}},null);
 assert.strictEqual(tr.stages[0].result,'budget-exceeded');
 assert.strictEqual(acs.adversarialLab({evidence:[{source:'s',capturedAt:'1990-01-01'}],counterEvidenceStatus:'checked-agreeing'}).survives,false);
 assert.strictEqual(acs.adversarialLab({evidence:[{}],counterEvidenceStatus:'checked-agreeing'}).survives,false);
});
console.log(n+'/'+n+' superstructure tests pass');
