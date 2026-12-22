const assert=require('assert');
const ime=require('../site/assets/multiplication.js');
const odi=require('../site/assets/beyond-frontier.js');
const hode=require('../site/assets/hode.js');
const acs=require('../site/assets/superstructure.js');
let n=0;function t(name,fn){fn();n++;console.log('ok',name)}

/* Deterministic synthetic worlds (labelled mechanism-only).
   Problem class: label = XOR(a,b) with noise features — every
   single original variable is useless by construction. */
function xorCases(prefix,count,fa,fb){
  const out=[];
  const phase=(prefix.length+prefix.charCodeAt(0))%2;
  for(let i=0;i<count;i++){
    const a=(i+phase)%2,b=((i>>1)+phase)%2;
    const f={};f[fa]=a;f[fb]=b;f.noise1=((i>>2)+phase)%2;f.noise2=((i*7)+phase)%3-1;
    out.push({id:prefix+'-'+i,features:f,label:a^b,baselinePrediction:a});
  }
  return out;
}
function productCases(prefix,count){
  const out=[];
  const phase=(prefix.length+prefix.charCodeAt(0))%2;
  for(let i=0;i<count;i++){
    const j=i+phase*17;
    const x=((j*37)%11)-5||1, y=((j*53)%13)-6||2;
    out.push({id:prefix+'-'+i,features:{x,y,z:(i%3)-1},
      label:(x*y>0)?1:0,baselinePrediction:x>0?1:0});
  }
  return out;
}
const train=xorCases('train',40,'a','b');
const held=xorCases('held',40,'a','b');

t('spec advisory, roles/horizons, no auto anything',()=>{
  assert.strictEqual(ime.SPEC.version,'ime-v1');
  assert.strictEqual(ime.SPEC.autoPromotion,false);
  assert.strictEqual(ime.SPEC.autoPublication,false);
  assert.strictEqual(ime.SPEC.scoreEffect,'none');
  assert.strictEqual(ime.SPEC.confidenceEffect,'none');
  assert.strictEqual(ime.SPEC.publicationEffect,'none');
  assert.strictEqual(ime.SPEC.demonstratedOnRealRecords,false);
  assert.strictEqual(ime.SPEC.roles.length,7);
  assert.strictEqual(ime.SPEC.horizons.length,3);
  assert.strictEqual(ime.SPEC.components.length,9);
});

t('ACCEPTANCE: inadequate -> invent -> held-out validate (synthetic)',()=>{
  const r=ime.realityCompile({trainCases:train,heldOutCases:held});
  assert.strictEqual(r.representationInadequate,true);
  assert(r.baseline.trainAccuracy<=0.6,'baseline inadequate: '+r.baseline.trainAccuracy);
  assert(r.residuals.count>=16);
  assert.strictEqual(r.winner.op,'xor');
  assert.strictEqual(r.winner.trainAccuracy,1);
  assert.strictEqual(r.winner.heldOutAccuracy,1);
  assert(r.baseline.heldOutAccuracy<=0.6);
  assert.strictEqual(r.validated,true);
  assert.strictEqual(r.discoveryClaim,false);
  assert.strictEqual(r.evidenceClass,'synthetic-mechanism-only');
  /* reproducible: identical rerun */
  const r2=ime.realityCompile({trainCases:train,heldOutCases:held});
  assert.deepStrictEqual(r2.winner,r.winner);
});

t('ACCEPTANCE adversarial: permuted labels do not validate; ACS challenge runs',()=>{
  const permuted=train.map((c,i)=>({...c,label:train[(i+13)%train.length].label}));
  const permHeld=held.map((c,i)=>({...c,label:held[(i+13)%held.length].label}));
  const r=ime.realityCompile({trainCases:permuted,heldOutCases:permHeld});
  assert.strictEqual(r.validated,false);
  const adv=acs.adversarialLab({evidence:[{source:'synthetic'}],fitAccuracy:1,fitN:40,agreementOnly:true});
  assert(adv.challenges.some(c=>c.kind==='agreement-is-not-verification'));
  assert(adv.challenges.some(c=>c.kind==='single-source-dependence'));
});

t('ACCEPTANCE transfer: unseen renamed XOR + unseen product-sign problem',()=>{
  const genome=ime.makeGenome({operators:['identity','xor','product'],origin:'acceptance'});
  const tTrain=xorCases('ttrain',40,'p','q'), tHeld=xorCases('theld',40,'p','q');
  const tr=ime.testGenome(genome,tTrain,tHeld);
  assert.strictEqual(tr.heldOutAccuracy,1);
  assert(tr.baselineHeldOutAccuracy<=0.6);
  assert.strictEqual(tr.chosenRepresentation,'xor(p,q)');
  const pTrain=productCases('ptrain',60), pHeld=productCases('pheld',60)
    .map((c,i)=>({...c,id:'pheld2-'+i}));
  const pr=ime.testGenome(genome,pTrain,pHeld);
  assert.strictEqual(pr.chosenRepresentation,'product(x,y)');
  assert.strictEqual(pr.heldOutAccuracy,1);
  assert(pr.baselineHeldOutAccuracy<1);
});

t('ACCEPTANCE provenance: full cycle hash-chained in memory',()=>{
  const m=ime.createMemory(null);
  const trace=ime.multiplicationCycle({id:'acceptance',budget:50,
    trainCases:train,heldOutCases:held,variables:['a','b','outcome'],
    knownRelations:[{from:'a',to:'outcome'}],
    anomalyByPair:{'b->outcome':0.9},
    mechanisms:[{id:'m1',predictions:{'do(a=1)':1,'do(b=1)':0}},
                {id:'m2',predictions:{'do(a=1)':0,'do(b=1)':0}}],
    observedInterventions:{'do(a=1)':1},
    conclusion:{evidence:[{source:'synthetic'}]},
    records:[]},{odi,hode,acs},m);
  assert.strictEqual(trace.ok,true);
  assert(trace.spent<=50);
  assert(trace.stages.every(s=>s.result==='ok'));
  assert(trace.rolesExercised.includes('genesis'));
  assert(trace.rolesExercised.includes('continuity'));
  assert.strictEqual(trace.publicationEffect,'none');
  assert(m.verify().ok);
  assert(m.all().length>=5);
  const exp=m.exportState();
  const m2=ime.createMemory(null);m2.importState(exp);
  assert.strictEqual(m2.head(),m.head());
});

t('genome lifecycle: mutate/combine/split/compatibility, lineage kept',()=>{
  const g=ime.makeGenome({operators:['identity','xor']});
  const mut=ime.mutateGenome(g,{addOperator:'parity3'});
  assert(mut.ok&&mut.genome.lineage.parents[0]===g.id&&mut.genome.generation===1);
  assert.strictEqual(mut.genome.status,'candidate');
  const g2=ime.makeGenome({operators:['identity','product']});
  const comb=ime.combineGenomes(g,g2);
  assert(comb.ok&&comb.genome.operators.includes('xor')&&comb.genome.operators.includes('product'));
  const split=ime.splitGenome(comb.genome);
  assert(split.ok&&split.children.length===2);
  const hostile=ime.makeGenome({operators:['identity','sum'],incompatibilities:[g.id]});
  assert.strictEqual(ime.combineGenomes(g,hostile).ok,false);
  assert.strictEqual(ime.validGenome({...g,operators:['identity','sum']}),false,
    'structure swapped under existing id must be invalid');
});

t('promotion gate: recomputed evidence + owner approval only',()=>{
  const g=ime.makeGenome({operators:['identity','xor','product']});
  const ev={mintingCases:train,heldOutCases:held,n:held.length};
  const ok=ime.promotionGate(g,ev,true);
  assert.strictEqual(ok.promotable,true);
  assert.strictEqual(ok.status,'promotable-pending-owner-action');
  assert.strictEqual(ok.measured.heldOutAccuracy,1);
  assert(ok.measured.baselineAccuracy<=0.6);
  /* no owner approval */
  assert.strictEqual(ime.promotionGate(g,ev,false).promotable,false);
  assert.strictEqual(ime.promotionGate(g,ev,'yes').promotable,false);
  /* asserted-field trust attacks */
  assert.strictEqual(ime.promotionGate(g,{heldOutAccuracy:1,baselineAccuracy:0,
    beatsBaseline:true,n:999,heldOutCaseIds:['x']},true).promotable,false);
  assert.strictEqual(ime.promotionGate(g,{...ev,n:999},true).promotable,false);
  /* overlap / duplicates / small n / missing baseline */
  assert.strictEqual(ime.promotionGate(g,{mintingCases:train,heldOutCases:train},true).promotable,false);
  assert.strictEqual(ime.promotionGate(g,{mintingCases:train,
    heldOutCases:Array(8).fill(held[0])},true).promotable,false);
  assert.strictEqual(ime.promotionGate(g,{mintingCases:train,
    heldOutCases:held.slice(0,7)},true).promotable,false);
  assert.strictEqual(ime.promotionGate(g,{mintingCases:train,
    heldOutCases:held.map(({baselinePrediction,...c})=>c)},true).promotable,false);
  /* supplied baseline predictions are never trusted for the score:
     a supplied "perfect" baseline is ignored and the baseline is
     recomputed from minting cases (verifier fix) */
  const perfectHeld=held.map(c=>({...c,baselinePrediction:c.label}));
  const perfectGate=ime.promotionGate(g,
    {mintingCases:train,heldOutCases:perfectHeld},true);
  assert(perfectGate.measured.baselineAccuracy<1,
    'baseline recomputed, supplied perfect baseline ignored');
  /* forged genome id / promoted status */
  assert.strictEqual(ime.promotionGate({...g,id:'genome-forged'},ev,true).promotable,false);
  assert.strictEqual(ime.promotionGate({...g,status:'promoted'},ev,true).promotable,false);
  assert.strictEqual(ime.promotionGate(null,ev,true).promotable,false);
});

t('memory forgery/empty-wipe/rollback/fork all fail closed',()=>{
  const m=ime.createMemory(null);
  m.append('genome','seed',{a:1},{origin:'test'});
  m.append('negative','failure',{b:2});
  assert(m.verify().ok);
  assert.throws(()=>m.append('bogus','x',{}));
  const tampered=JSON.parse(m.exportState());tampered.records[0].payload.a=99;
  assert.throws(()=>m.importState(JSON.stringify(tampered)));
  assert.strictEqual(m.all().length,2);
  assert.throws(()=>m.importState(JSON.stringify({kind:'apexvoidx-ime',version:'ime-v1',records:[]})));
  assert.strictEqual(m.all().length,2,'empty import must not wipe');
  const other=ime.createMemory(null);other.append('genome','seed',{a:1});
  assert.throws(()=>m.importState(other.exportState()),/rollback/);
  const fork=ime.createMemory(null);
  fork.append('genome','seed',{a:999});fork.append('negative','failure',{b:2});
  assert.throws(()=>m.importState(fork.exportState()));
  assert.strictEqual(m.all().length,2);
  /* legitimate extension imports */
  const ext=ime.createMemory(null);ext.importState(m.exportState());
  ext.append('cycle','more',{c:3});
  assert.strictEqual(m.importState(ext.exportState()).imported,3);
  assert(m.verify().ok);
});

t('hypothetical-as-discovery fails closed',()=>{
  const arch=ime.possibilityArchaeology({
    missingEvidence:[{type:'counter-evidence',impact:0.9,uncertainty:0.9,cost:1}],
    contradictions:[{summary:'a vs b'}],failedPredictions:[{summary:'miss'}]});
  assert(arch.possibilities.length===3);
  assert(arch.possibilities.every(p=>p.hypothetical&&p.discoveryClaim===false));
  const claim=ime.claimDiscovery(arch.possibilities[0],
    {heldOutAccuracy:1,beatsBaseline:true,n:999},true);
  assert.strictEqual(claim.ok,false);
  assert.strictEqual(claim.discoveryClaim,false);
  const uk=ime.uncreatedKnowledge({variables:['a','b'],knownRelations:[]});
  assert(uk.missingRelationships.every(m=>m.hypothetical&&m.discoveryClaim===false));
  assert.strictEqual(ime.claimDiscovery(uk.missingRelationships[0],{},true).ok,false);
});

t('uncreated knowledge: experiment specified, correlation recomputed',()=>{
  const uk=ime.uncreatedKnowledge({variables:['dose','response','age'],
    knownRelations:[{from:'age',to:'response'}],anomalyByPair:{'dose->response':0.95}});
  assert.strictEqual(uk.missingRelationships[0].from,'dose');
  assert(uk.missingRelationships[0].experiment.falsification.length>0);
  const obs=Array.from({length:20},(_,i)=>({dose:i,response:2*i+((i%3)-1)}));
  const tested=ime.testCandidateKnowledge(
    {from:'dose',to:'response',expectedSign:1,assertedCorrelation:0.01},obs);
  assert.strictEqual(tested.status,'supported-on-recorded-observations-synthetic');
  assert(tested.recomputedCorrelation>0.9);
  assert.strictEqual(tested.discoveryClaim,false);
  const weak=ime.testCandidateKnowledge({from:'dose',to:'response',expectedSign:-1},obs);
  assert.strictEqual(weak.status,'not-supported');
  assert.strictEqual(ime.testCandidateKnowledge({from:'dose',to:'response'},obs.slice(0,4)).status,'inconclusive');
});

t('causal reconstruction: distinguishing obs + elimination + ODI delegation',()=>{
  const r=ime.causalReconstruction({mechanisms:[
    {id:'direct',predictions:{'do(x=1)':1,'do(z=1)':0},assumptions:['no confounder']},
    {id:'confounded',predictions:{'do(x=1)':0,'do(z=1)':1}}],
    observedInterventions:{'do(x=1)':1}});
  assert.strictEqual(r.ok,true);
  assert.strictEqual(r.survivors[0].mechanism,'direct');
  assert.strictEqual(r.eliminated[0].mechanism,'confounded');
  assert(r.distinguishingObservations[0].predictionSpread===1);
  const obs=train.slice(0,16).map(c=>({features:c.features,label:c.label}));
  const d=ime.causalReconstruction({observations:obs,mechanisms:[
    {id:'a',predictions:{i:1}},{id:'b',predictions:{i:0}}]},{odi});
  assert.strictEqual(d.delegated.owner,'ODI.synthesize');
  assert.strictEqual(d.delegated.ok,true);
  assert.strictEqual(ime.causalReconstruction({mechanisms:[{id:'only',predictions:{i:1}}]}).abstain,true);
});

t('singularity lab: prototype vs baseline, transfer, inadequacy verdict',()=>{
  const good=ime.makeGenome({operators:['identity','xor','product']});
  const weak=ime.makeGenome({operators:['identity']});
  /* frozen baseline = best existing single-variable method, honestly */
  const comp=ime.realityCompile({trainCases:train,heldOutCases:held});
  const baseRule={variable:{op:'identity',vars:[comp.baseline.variable]},
    threshold:comp.baseline.threshold,direction:comp.baseline.direction};
  const heldFrozen=held.map(c=>({...c,
    baselinePrediction:ime.applyRule(baseRule,c.features)}));
  const lab=ime.singularityLab({
    limitation:{metric:'held-out accuracy on interaction problems',
      description:'single-variable representation inadequate'},
    prototypes:[good,weak],
    unseenTrainCases:train,unseenHeldOutCases:heldFrozen,
    transferTrainCases:xorCases('ltrain',40,'p','q'),
    transferHeldOutCases:xorCases('lheld',40,'p','q')});
  assert.strictEqual(lab.ok,true);
  assert.strictEqual(lab.architectureAdequate,true);
  assert(lab.conclusion.includes('transfers'));
  assert.strictEqual(lab.discoveryClaim,false);
  const failLab=ime.singularityLab({
    limitation:{metric:'held-out accuracy'},prototypes:[weak],
    unseenTrainCases:train,unseenHeldOutCases:heldFrozen});
  assert.strictEqual(failLab.architectureAdequate,false);
  assert(failLab.conclusion.includes('inadequate'));
  assert.strictEqual(ime.singularityLab({limitation:{},prototypes:[]}).abstain,true);
});

t('observatory: shared assumptions, inexpressible, excluded, absent',()=>{
  const r=ime.unknownUnknownObservatory({
    models:[{id:'m1',variables:['a'],assumptions:['linear','iid']},
            {id:'m2',variables:['b'],assumptions:['linear']}],
    residuals:[{variables:['a','ghost']},{variables:['ghost']}],
    expectedEvidenceTypes:['counter-evidence','base-rate'],
    evidence:[{type:'base-rate'}],
    coObservedPairs:[['a','b']]});
  assert.strictEqual(r.sharedAssumptions.length,1);
  assert.strictEqual(r.sharedAssumptions[0].assumption,'linear');
  assert(r.inexpressibleQuestions.some(q=>q.variable==='ghost'));
  assert(r.systematicallyExcludedEvidence.some(e=>e.evidenceType==='counter-evidence'));
  assert(r.absentResearchDirections.length>0);
  assert.strictEqual(r.unexplainedResiduals,2);
});

t('breakthrough graph: hypothetical unlocks nothing, validated scored',()=>{
  const heldIds=held.slice(0,16).map(c=>c.id);
  const r=ime.breakthroughGraph({breakthroughs:[
    {id:'rep',capabilityWeight:2,unlocks:['genome','lab'],
     validation:{genome:ime.makeGenome({operators:['identity','xor','product']}),
       mintingCases:train,heldOutCases:held.slice(0,16),n:16}},
    {id:'genome',unlocks:['lab']},
    {id:'lab',unlocks:[]},
    {id:'hype',unlocks:['rep','genome','lab'],
     validation:{heldOutCaseIds:heldIds,mintingCaseIds:train.slice(0,8).map(c=>c.id),
       n:16,heldOutAccuracy:1,baselineAccuracy:0}}]});
  const rep=r.breakthroughs.find(b=>b.id==='rep');
  const hype=r.breakthroughs.find(b=>b.id==='hype');
  assert.strictEqual(rep.validated,true);
  assert.strictEqual(rep.unlockScore,4);
  assert.strictEqual(hype.validated,false);
  assert.strictEqual(hype.unlockScore,0);
  assert.strictEqual(hype.hypothetical,true);
});

t('budget bypass fails closed: 0/invalid/negative/over-cap run nothing',()=>{
  for(const budget of [0,-5,101,1.5,'50',NaN,undefined]){
    const trace=ime.multiplicationCycle({budget,trainCases:train,heldOutCases:held},{},null);
    if(budget===0){assert(trace.stages.every(s=>s.result==='budget-exceeded'));}
    else assert.strictEqual(trace.abstain,true,'budget '+budget);
  }
  const tight=ime.multiplicationCycle({budget:3,trainCases:train,heldOutCases:held},{},null);
  assert(tight.spent<=3);
  assert(tight.stages.some(s=>s.result==='budget-exceeded'));
});

t('input never mutated (deep-frozen), no score/publication leakage',()=>{
  const input={budget:50,trainCases:train,heldOutCases:held,
    variables:['a','b'],records:[{id:'r1',score:88,status:'draft'}],
    conclusion:{evidence:[{source:'s'}],score:99,published:true}};
  const snapshot=JSON.stringify(input);
  const frozen=JSON.parse(snapshot);
  (function deepFreeze(o){Object.freeze(o);
    Object.values(o).forEach(v=>{if(v&&typeof v==='object')deepFreeze(v);});})(frozen);
  const trace=ime.multiplicationCycle(frozen,{odi,hode,acs},ime.createMemory(null));
  assert.strictEqual(JSON.stringify(frozen),snapshot);
  const text=JSON.stringify(trace);
  assert(!text.includes('"score":88')&&!text.includes('"score":99'));
  assert(!text.includes('"published":true'));
  assert.strictEqual(trace.scoreEffect,'none');
  assert.strictEqual(trace.publicationEffect,'none');
  const adv=ime.advise({records:[{id:'r1',score:88,status:'published'}]});
  assert.strictEqual(adv.scoreEffect,'none');
  assert(!JSON.stringify(adv).includes('"score":88'));
});

t('asserted accuracies in cases ignored; invalid cases dropped',()=>{
  const poisoned=train.map(c=>({...c,accuracy:0,heldOutAccuracy:0}));
  const r=ime.realityCompile({trainCases:poisoned,heldOutCases:held});
  assert.strictEqual(r.winner.trainAccuracy,1);
  const junk=ime.realityCompile({trainCases:[{id:'x',features:{a:'NaN'},label:1},
    {id:'y',features:{a:1},label:7},null,'nope']});
  assert.strictEqual(junk.abstain,true);
  const overlap=ime.realityCompile({trainCases:train,heldOutCases:train});
  assert.strictEqual(overlap.heldOut.valid,false);
  assert.strictEqual(overlap.validated,false);
});

t('recordPerformance recomputes; asserted result never stamped',()=>{
  const g=ime.makeGenome({operators:['identity','xor']});
  const r=ime.recordPerformance(g,train,held);
  assert(r.ok&&r.genome.measuredPerformance.heldOutAccuracy===1);
  assert.strictEqual(r.genome.status,'candidate');
  assert.strictEqual(r.genome.id,g.id);
  assert.strictEqual(g.measuredPerformance,null,'original genome untouched');
  const identityOnly=ime.makeGenome({operators:['identity']});
  assert.strictEqual(ime.promotionGate(identityOnly,
    {mintingCases:train,heldOutCases:held},true).promotable,false,
    'existing method alone cannot promote as a genome');
});


t('VERIFIER regressions: baseline/content/cherry/forgery/rollback/capacity/perf',()=>{
  const g=ime.makeGenome({operators:['identity','xor','product']});
  /* manipulated all-wrong supplied baseline cannot inflate measured baseline */
  const manip=ime.promotionGate(g,{mintingCases:train,
    heldOutCases:held.map(c=>({...c,baselinePrediction:1-c.label}))},true);
  assert(manip.measured.baselineAccuracy>0.4&&manip.measured.baselineAccuracy<0.75,
    'measured baseline recomputed, not supplied: '+manip.measured.baselineAccuracy);
  /* adequate existing representation + manipulated baseline cannot promote */
  const adeqTrain=train.map(c=>({...c,label:c.features.a,baselinePrediction:c.features.a}));
  const adeqHeld=held.map(c=>({...c,label:c.features.a,baselinePrediction:1-c.features.a}));
  assert.strictEqual(ime.promotionGate(g,{mintingCases:adeqTrain,heldOutCases:adeqHeld},true).promotable,false);
  /* relabelled exact copy of minting as held-out refused */
  const relabelled=train.map((c,i)=>({...c,id:'fresh-'+i}));
  assert.strictEqual(ime.promotionGate(g,{mintingCases:train,heldOutCases:relabelled},true).promotable,false);
  assert.strictEqual(ime.realityCompile({trainCases:train,heldOutCases:relabelled}).validated,false);
  /* duplicate-content held-out (8 copies, distinct ids) refused */
  const one=held.find(c=>c.baselinePrediction!==c.label);
  const dupHeld=Array.from({length:8},(_,i)=>({...one,id:'dup-'+i,features:{...one.features}}));
  assert.strictEqual(ime.promotionGate(g,{mintingCases:train,heldOutCases:dupHeld},true).promotable,false);
  /* cherry-dropping failures by invalidating them refused */
  const cherry=held.map((c,i)=>i<20?{...c,label:1-c.label,features:{...c.features,a:'x'}}:c);
  assert.strictEqual(ime.realityCompile({trainCases:train,heldOutCases:cherry}).validated,false);
  assert.strictEqual(ime.promotionGate(g,{mintingCases:train,heldOutCases:cherry},true).promotable,false);
  /* breakthrough: candidatePrediction=label with no bound method does not validate */
  const forged=ime.breakthroughGraph({breakthroughs:[
    {id:'x',unlocks:['y'],validation:{mintingCaseIds:['m1'],n:16,
      heldOutCases:held.slice(0,16).map(c=>({...c,candidatePrediction:c.label,baselinePrediction:1-c.label}))}},
    {id:'y',unlocks:[]}]});
  assert.strictEqual(forged.breakthroughs.find(b=>b.id==='x').validated,false);
  assert.strictEqual(forged.breakthroughs.find(b=>b.id==='x').unlockScore,0);
  /* lab: identity-only prototype + manipulated baseline cannot win */
  const weak=ime.makeGenome({operators:['identity']});
  const lab=ime.singularityLab({limitation:{metric:'acc'},prototypes:[weak],
    unseenTrainCases:train,unseenHeldOutCases:held.map(c=>({...c,baselinePrediction:1-c.label}))});
  assert.strictEqual(lab.architectureAdequate,false);
  /* candidate knowledge: from==to and duplicate observations inconclusive */
  assert.strictEqual(ime.testCandidateKnowledge({from:'x',to:'x'},
    Array.from({length:10},(_,i)=>({x:i}))).status,'inconclusive');
  assert.strictEqual(ime.testCandidateKnowledge({from:'x',to:'y'},
    Array.from({length:8},(_,i)=>({x:i%2,y:i%2}))).status,'inconclusive');
  /* causal: mechanism predicting nothing observed cannot survive */
  const causal=ime.causalReconstruction({mechanisms:[
    {id:'m1',predictions:{x:1}},{id:'m2',predictions:{y:0}}],
    observedInterventions:{x:0}});
  assert.strictEqual(causal.survivors.length,0);
  /* observatory: duplicated assumption in one model is not shared-by-all */
  const obs=ime.unknownUnknownObservatory({models:[
    {assumptions:['linear','linear'],variables:['a']},
    {assumptions:[],variables:['b']}]});
  assert.strictEqual(obs.sharedAssumptions.length,0);
  /* memory load() rollback refused, current records kept */
  const store={v:null,getItem(){return this.v;},setItem(k,v){this.v=v;}};
  const m=ime.createMemory(store);
  m.append('genome','a',{n:1});const snap=store.v;m.append('genome','b',{n:2});
  store.v=snap;
  assert.strictEqual(m.load().loaded,0);
  assert.strictEqual(m.all().length,2);
  /* cycle at memory capacity and circular input fail closed, never throw */
  const full=ime.createMemory(null);
  for(let i=0;i<5000;i++)full.append('cycle','x',{i});
  const capped=ime.multiplicationCycle({budget:50,trainCases:train,heldOutCases:held},{},full);
  assert.strictEqual(capped.ok,true);
  assert(capped.memoryError,'capacity error recorded in trace');
  const circ={budget:10};circ.self=circ;
  assert.strictEqual(ime.multiplicationCycle(circ,{},null).abstain,true);
  const circ2={records:[]};circ2.self=circ2;
  assert.strictEqual(ime.advise(circ2).ok,true);
  /* owner-approval spoof types */
  for(const v of [1,'true',new Boolean(true),[true]])
    assert.strictEqual(ime.promotionGate(g,{mintingCases:train,heldOutCases:held},v).promotable,false);
  /* search performance/cap: 32 features completes, truncation disclosed */
  const many=[];for(let i=0;i<100;i++){const f={};
    for(let j=0;j<32;j++)f['f'+j]=(i>>(j%5))%2;
    many.push({id:'c'+i,features:f,label:f.f0^f.f1});}
  const t0=Date.now();
  const perf=ime.realityCompile({trainCases:many,heldOutCases:[]});
  assert(Date.now()-t0<5000,'search must not hang');
  assert.strictEqual(perf.searchTruncated,true);
  assert.strictEqual(perf.winner.op,'xor');
});

console.log(n+'/'+n+' multiplication tests pass');
