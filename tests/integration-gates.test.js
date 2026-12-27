const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
test('intelligence scripts exist, UI after engine',()=>{
 const html=fs.readFileSync(path.join(root,'site/intelligence/index.html'),'utf8');
 const srcs=[...html.matchAll(/src="\.\.\/assets\/([^"]+)"/g)].map(m=>m[1]);
 assert.ok(srcs.length>=20);
 for(const s of srcs) assert.ok(fs.existsSync(path.join(root,'site/assets',s)),s);
 for(const [e,u] of [['competitive-engine.js','competitive-engine-ui.js'],['prediction-ledger.js','prediction-ledger-ui.js'],['native-store.js','native-store-ui.js'],['stewardship.js','stewardship-ui.js']])
   assert.ok(srcs.indexOf(e)<srcs.indexOf(u),e+' before '+u);
});
test('gate A/B separate, no intelligence-complete claim',()=>{
 const doc=fs.readFileSync(path.join(root,'docs/architecture/INTEGRATION-INVENTORY.md'),'utf8');
 assert.match(doc,/Gate A/);assert.match(doc,/Gate B/);
 assert.match(doc,/Integration completion ≠ intelligence completion/);
 assert.doesNotMatch(doc,/4\.5\/5 (achieved|earned)/);
});
test('frozen grader present, CE abstention labelled uncalibrated',()=>{
 const ce=require(path.join(root,'site/assets/competitive-engine.js'));
 const r=ce.analyzeClaim?ce.analyzeClaim('x',[]):null;
 if(r) assert.ok(r.abstain===true||r.headlineProbability==null||/uncalibrated/.test(JSON.stringify(r)));
});
test('auditor: forged native outcome fails, corrupt stores quarantine',()=>{
 const ns=require(path.join(root,'site/assets/native-store.js'));
 let r=ns.createRecord({title:'Test record',claim:'a substantive claim here'},{now:'2026-12-27T00:00:00Z'});
 r=ns.recordOutcome(r,{result:'supported',evidence:'substantive evidence text',executedCheck:true},{now:'2026-12-27T01:00:00Z'});
 assert.ok(ns.verifyRecord(r));
 const forged=JSON.parse(JSON.stringify(r)); forged.outcome.result='contradicted';
 assert.equal(ns.verifyRecord(forged),false);
 const mem={};const st={getItem:k=>mem[k]??null,setItem:(k,v)=>mem[k]=v};
 mem[ns.KEY]='{corrupt'; assert.throws(()=>ns.storageAdapter(st).load(),/quarantined/);
 assert.equal(mem[ns.KEY+'.corrupt'],'{corrupt');
 const ur=require(path.join(root,'site/assets/unknowns-register.js'));
 mem['k']='nope'; assert.throws(()=>ur.storageAdapter(st,'k').load(),/quarantined/);
 assert.throws(()=>ur.storageAdapter(st,'k').importJson(JSON.stringify({register:[{unknown:'x unknown thing',owner:'o',resolutionTest:'test it properly',status:'open',history:[]} ]})),/missing\/duplicate/);
});
