const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const claimId=require(path.join(root,'site/assets/claim-id.js'));
const atomic=require(path.join(root,'site/assets/atomic-store.js'));
function memStorage(failKey){
  const mem={};
  return {mem,
    getItem:k=>k in mem?mem[k]:null,
    setItem:(k,v)=>{if(k===failKey&&mem.__armed){mem.__armed=false;throw new Error('quota');}mem[k]=String(v);},
    removeItem:k=>{delete mem[k];}};
}
test('shared claim ID deterministic across stores, wording-sensitive',()=>{
  const a=claimId.claimIdFor('Canada CPI will be at most 2.4 percent!');
  const b=claimId.claimIdFor('  CANADA CPI will be at most 2.4 percent. ');
  assert.equal(a,b); assert.match(a,/^claim-[0-9a-f]{16}$/);
  assert.notEqual(a,claimId.claimIdFor('Canada CPI will exceed 2.4 percent'));
  assert.equal(claimId.withClaimId({id:'x'},'Canada CPI will be at most 2.4 percent').claimId,a);
  assert.throws(()=>claimId.claimIdFor('short'),/too short/);
});
test('atomic write: success read-back, failure rolls back vault+ACI pair',()=>{
  const st=memStorage('apexvoidx.aci.v1');
  st.mem['oddity-intelligence-vault-v1']='old-vault';
  st.mem['apexvoidx.aci.v1']='old-aci';
  atomic.atomicWrite(st,[{key:'oddity-intelligence-vault-v1',value:'new-vault'},
    {key:'apexvoidx.aci.v1',value:'new-aci'}]);
  assert.equal(st.mem['oddity-intelligence-vault-v1'],'new-vault');
  st.mem.__armed=true;
  assert.throws(()=>atomic.atomicWrite(st,[
    {key:'oddity-intelligence-vault-v1',value:'v2'},
    {key:'apexvoidx.aci.v1',value:'a2'}]),/rolled back cleanly/);
  assert.equal(st.mem['oddity-intelligence-vault-v1'],'new-vault');
  assert.equal(st.mem['apexvoidx.aci.v1'],'new-aci');
  assert.throws(()=>atomic.atomicWrite(st,[{key:'x',value:'1'},{key:'x',value:'2'}]),/duplicate/);
});
test('backup coverage: all known stores inventoried, corrupt named not hidden',()=>{
  const st=memStorage();
  st.mem['oddity-intelligence-signals-v1']='[{"id":"s1"}]';
  st.mem['apexvoidx-prediction-ledger-v1']='{corrupt';
  const c=atomic.collectStores(st);
  assert.equal(c.present.length,2);
  assert.deepEqual(c.corrupt,['apexvoidx-prediction-ledger-v1']);
  assert.equal(c.coverage,'2/'+atomic.KNOWN_STORES.length);
  assert.ok(atomic.KNOWN_STORES.length>=21);
  assert.ok(c.missing.includes('apexvoidx.aci.v1'));
  const steward=require(path.join(root,'site/assets/stewardship.js'));
  const backup=steward.createBackup(c.stores);
  assert.equal(steward.testRestore(backup).ok,true);
});
test('ledger resolution UI present, append-only, executed-check gated',()=>{
  const html=fs.readFileSync(path.join(root,'site/intelligence/index.html'),'utf8');
  for(const id of ['pl-resolve-id','pl-resolve-outcome','pl-resolve-source','pl-resolve-executed','pl-resolve'])
    assert.ok(html.includes('id="'+id+'"'),id);
  const ui=fs.readFileSync(path.join(root,'site/assets/prediction-ledger-ui.js'),'utf8');
  assert.match(ui,/apexvoidx-prediction-resolutions-v1/);
  assert.match(ui,/append-only; never overwritten/);
  assert.match(ui,/executed-check confirmation required/);
  assert.match(ui,/scoreResolved\(records, resolutions\)/);
  assert.match(ui,/recordHash: target\.hash/);
  assert.match(ui,/safeClaimId\(proposition\)/);
});
test('brand: domain-independent, not crypto project, history preserved',()=>{
  const home=fs.readFileSync(path.join(root,'site/index.html'),'utf8');
  assert.match(home,/domain-independent intelligence engine — not a crypto project/);
  assert.match(home,/Crypto is one supported domain, not its identity/);
  assert.match(home,/ApexVoidX is not a crypto project/);
  assert.match(home,/science, health, economics, technology, public affairs, or crypto as one supported domain/);
  // history/disclosure/functionality preserved, not erased
  assert.match(home,/\$STILLCOMP has not launched/);
  assert.match(home,/DoublePenny/);
  assert.match(home,/id="hero-scanner-button"/);
  assert.match(home,/value="crypto">Crypto/);
  const intel=fs.readFileSync(path.join(root,'site/intelligence/index.html'),'utf8');
  assert.match(intel,/domain-independent intelligence, not a crypto project/);
  assert.ok(intel.indexOf('claim-id.js')<intel.indexOf('intelligence.js'));
  assert.ok(intel.indexOf('atomic-store.js')<intel.indexOf('prediction-ledger-ui.js'));
});

test('auditor regressions: opposite/unicode claims differ, short claim non-fatal',()=>{
  assert.notEqual(claimId.claimIdFor('CPI will be ≤2.4 percent in December'),
    claimId.claimIdFor('CPI will be ≥2.4 percent in December'));
  assert.notEqual(claimId.claimIdFor('growth −5 percent this year'),
    claimId.claimIdFor('growth +5 percent this year'));
  assert.notEqual(claimId.claimIdFor('中国经济增长百分之五'),claimId.claimIdFor('日本经济增长百分之五'));
  assert.equal(claimId.safeClaimId('BTC up'),null);
});
test('auditor regressions: snapshot failure aborts, concurrent write preserved',()=>{
  const st=memStorage(); st.mem['k1']='old1'; st.mem['k2']='old2';
  const bad={getItem:k=>{if(k==='k2')throw new Error('read fail');return st.mem[k]??null;},
    setItem:(k,v)=>st.mem[k]=v,removeItem:k=>delete st.mem[k]};
  assert.throws(()=>atomic.atomicWrite(bad,[{key:'k1',value:'new1'},{key:'k2',value:'new2'}]),/aborted before any write/);
  assert.equal(st.mem['k1'],'old1');
});
