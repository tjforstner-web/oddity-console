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

function completeEvidence(overrides) {
 const passage=(overrides&&overrides.passage)||"Company revenue rose 5% in 2026 according to the audited filing";
 return Object.assign({
  id:"ev-complete",passage,exactPassage:true,stance:"supporting",quality:"primary",
  source:"Example Filing Service",author:"A. Reporter",
  url:"https://www.example.com/filings/revenue-2026/?utm_source=newsletter#results",
  retrievedAt:"2026-12-26T12:00:00Z",publishedAt:"2026-12-20T12:00:00Z",
  locator:{section:"Results",paragraph:3},passageSha256:ce.passageHash(passage)
 },overrides||{});
}
test("passage provenance validation: exact passage, source, retrievedAt, locator and hash",()=>{
 assert.strictEqual(ce.passageHash("abc"),"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
 const v=ce.validateEvidence(completeEvidence(),"Revenue rose 5% in 2026",{now:"2026-12-26T13:00:00Z"});
 assert.strictEqual(v.status,"complete"); assert.strictEqual(v.provenanceCompleteness,100);
 assert.strictEqual(v.hashVerified,true); assert.strictEqual(v.canonicalUrl,"https://example.com/filings/revenue-2026");
 assert.match(v.locator,/section Results/); assert.strictEqual(v.quarantined,false);
 const fragment=ce.validateEvidence(completeEvidence({locator:""}),"Revenue rose 5% in 2026",{now:"2026-12-26T13:00:00Z"});
 assert.strictEqual(fragment.locator,"url-fragment #results");
 const credentialed=ce.canonicalUrl("https://user:pass@example.com/story?token=secret&id=7");
 assert.strictEqual(credentialed.url,"https://example.com/story?id=7");
 assert.strictEqual(credentialed.strippedSensitive,true);
});
test("incomplete provenance is discounted and warned; invalid provenance is quarantined",()=>{
 const plain=ce.assess({claim:"Revenue rose 5% in 2026",evidence:[
  {id:"plain",passage:"Company revenue rose 5% in 2026 according to the audited filing",stance:"supporting",quality:"primary"}]},
  {now:"2026-12-26T13:00:00Z"});
 assert.strictEqual(plain.provenance.averageCompleteness,20);
 assert.ok(plain.supportWeight<1); assert.strictEqual(plain.abstain,true);
 assert.ok(plain.warnings.some(w=>/source\/publisher missing/.test(w)));
 assert.ok(plain.missingEvidence.includes("retrievedAt timestamp for every passage"));
 assert.ok(plain.independenceConfidence<=0.45);
 const badHash=completeEvidence({id:"bad-hash",passageSha256:"0".repeat(64)});
 const future=completeEvidence({id:"future",passage:"Auditors reported revenue rose 5% in fiscal 2026",retrievedAt:"2027-01-01T00:00:00Z"});
 future.passageSha256=ce.passageHash(future.passage);
 const summary=completeEvidence({id:"summary",passage:"A summary says revenue rose 5% in 2026",exactPassage:false});
 summary.passageSha256=ce.passageHash(summary.passage);
 const a=ce.assess({claim:"Revenue rose 5% in 2026",evidence:[badHash,future,summary]},{now:"2026-12-26T13:00:00Z"});
 assert.strictEqual(a.quarantinedEvidence,3); assert.strictEqual(a.independentRoots,0);
 assert.strictEqual(a.provenance.hashMismatches,1); assert.strictEqual(a.abstain,true);
 assert.ok(a.warningDetails.some(w=>w.code==="passage-hash-mismatch"));
 assert.ok(a.warningDetails.some(w=>w.code==="retrieved-at-future"));
 assert.ok(a.warningDetails.some(w=>w.code==="passage-not-exact"));
});
test("stance labels are checked against the passage itself",()=>{
 const claim="Revenue rose 5% in 2026";
 const wrongSupport=completeEvidence({id:"wrong-support",passage:"Company revenue fell 5% in 2026 according to the audited filing",stance:"supporting"});
 wrongSupport.passageSha256=ce.passageHash(wrongSupport.passage);
 const wrongContra=completeEvidence({id:"wrong-contra",passage:"Company revenue rose 5% in 2026 according to the audited filing",stance:"contradicting",
  source:"Other Filing Service",url:"https://other.example.net/revenue"});
 wrongContra.passageSha256=ce.passageHash(wrongContra.passage);
 const a=ce.assess({claim,evidence:[wrongSupport,wrongContra]},{now:"2026-12-26T13:00:00Z"});
 assert.strictEqual(a.stanceConflictCount,2); assert.strictEqual(a.abstain,true);
 assert.ok(a.abstainReasons.includes("unresolved stance/passage contradiction"));
 assert.ok(a.evidenceAudit.every(e=>e.stanceMismatch&&e.effectiveWeight<=0.2));
 assert.ok(a.warnings.some(w=>/labelled supporting but passage appears to contradict/.test(w)));
 assert.ok(a.warnings.some(w=>/labelled contradicting but passage appears to support/.test(w)));
});
test("duplicate text, canonical URL and near-duplicates collapse to one root",()=>{
 const claim="Revenue rose 5% in 2026";
 const passage="Company revenue rose 5% in 2026 according to the audited annual filing released Monday";
 const a=ce.assess({claim,evidence:[
  completeEvidence({id:"original",passage,url:"https://example.com/story?utm_source=a"}),
  completeEvidence({id:"exact-copy",passage,source:"Copy Outlet",author:"B. Writer",url:"https://copy.example.net/story"}),
  completeEvidence({id:"url-copy",passage:"Auditors reported revenue rose 5% in fiscal 2026",source:"Example Filing Service",
   author:"C. Writer",url:"https://www.example.com/story/?utm_medium=email#top",locator:"paragraph 9"}),
  completeEvidence({id:"near-copy",passage:passage+" today",source:"Near Outlet",author:"D. Writer",
   url:"https://near.example.org/story",locator:"paragraph 1"})
 ]},{now:"2026-12-26T13:00:00Z"});
 /* url-copy shares the original URL; exact/near copies share its text. */
 assert.strictEqual(a.independentRoots,1); assert.strictEqual(a.copiesCollapsed,3);
 assert.ok(a.evidenceGroups[0].collapseReasons.some(r=>/identical exact passage hash|duplicate normalized/.test(r)));
 assert.ok(a.evidenceGroups[0].collapseReasons.some(r=>/same canonical source URL/.test(r)));
 const altered=ce.assess({claim,evidence:[
  completeEvidence({id:"five",passage}),
  completeEvidence({id:"nine",passage:"Company revenue rose 9% in 2026 according to the audited annual filing released Monday",
   source:"Other Outlet",author:"E. Writer",url:"https://other.example.org/story"})
 ]},{now:"2026-12-26T13:00:00Z"});
 assert.strictEqual(altered.independentRoots,2);
 assert.ok(altered.warningDetails.some(w=>w.code==="near-duplicate-conflict"));
});
test("conflicting stances inside one root contribute to neither side",()=>{
 const claim="Revenue rose 5% in 2026";
 const a=ce.assess({claim,evidence:[
  completeEvidence({id:"root-support",rootId:"wire-1"}),
  completeEvidence({id:"root-contra",passage:"Auditors reported revenue rose 5% in fiscal 2026",stance:"contradicting",
   rootId:"wire-1",source:"Other Outlet",author:"F. Writer",url:"https://other.example.org/wire"})
 ]},{now:"2026-12-26T13:00:00Z"});
 assert.strictEqual(a.conflictedRoots,1); assert.strictEqual(a.independentRoots,0);
 assert.strictEqual(a.supportWeight,0); assert.strictEqual(a.contradictionWeight,0);
 assert.strictEqual(a.abstain,true);
 assert.ok(a.warnings.some(w=>/same independent root carries conflicting stances/.test(w)));
});
test("shared publisher/author/domain lowers independence confidence",()=>{
 const claim="Revenue rose 5% in 2026";
 const first=completeEvidence({id:"first"});
 const dependent=completeEvidence({id:"dependent",passage:"Auditors reported revenue rose 5% in fiscal 2026",
  url:"https://example.com/filings/revenue-audit",locator:"paragraph 2"});
 const independent=completeEvidence({id:"independent",passage:"Auditors reported revenue rose 5% in fiscal 2026",
  source:"Independent Audit Journal",author:"G. Analyst",url:"https://audit.example.org/revenue",locator:"paragraph 2"});
 const dep=ce.assess({claim,evidence:[first,dependent]},{now:"2026-12-26T13:00:00Z"});
 const ind=ce.assess({claim,evidence:[first,independent]},{now:"2026-12-26T13:00:00Z"});
 assert.strictEqual(dep.independentRoots,2); assert.strictEqual(ind.independentRoots,2);
 assert.strictEqual(dep.independence.dependentPairs.length,1);
 assert.ok(dep.independenceConfidence<ind.independenceConfidence);
 assert.ok(dep.warnings.some(w=>/may not be fully independent/.test(w)));
});
test("duplicate ids, unresolved derivation and cycles are surfaced without mutating input",()=>{
 const evidence=[
  {passage:"Company revenue rose 5% in 2026 according to the audited filing",stance:"supporting",quality:"reporting"},
  {id:"dup",passage:"Auditors reported revenue rose 5% in fiscal 2026",stance:"supporting",quality:"reporting",derivedFrom:"missing-root"},
  {id:"dup",passage:"Regulators confirmed revenue rose 5% during 2026",stance:"supporting",quality:"reporting"},
  {id:"cycle-a",passage:"Analysts noted revenue rose 5% across 2026",stance:"supporting",quality:"reporting",derivedFrom:"cycle-b"},
  {id:"cycle-b",passage:"Investors saw revenue rose 5% through 2026",stance:"supporting",quality:"reporting",derivedFrom:"cycle-a"}
 ];
 const a=ce.assess({claim:"Revenue rose 5% in 2026",evidence},{now:"2026-12-26T13:00:00Z"});
 assert.strictEqual(evidence[0].id,undefined);
 assert.ok(a.warningDetails.some(w=>w.code==="duplicate-evidence-id"));
 assert.ok(a.warningDetails.some(w=>w.code==="derived-from-unresolved"));
 assert.ok(a.warningDetails.some(w=>w.code==="derivation-cycle"));
});

test("AVX-M45: uncovered atom and single root abstain; empty benchmark is null not perfect",()=>{
  const passage="Revenue rose 5% in 2026 according to the audited filing";
  const ev={id:"a",passage,exactPassage:true,stance:"supporting",quality:"primary",
    source:"Audited filing",url:"https://example.test/filing",retrievedAt:"2026-12-26T12:00:00Z",
    locator:"page 4",passageSha256:ce.passageHash(passage)};
  const a=ce.assess({claim:"Revenue rose 5% in 2026 and profit doubled in 2026",evidence:[ev]});
  assert.strictEqual(a.abstain,true);
  assert.ok(a.uncoveredAtoms.length>=1);
  assert.ok(a.abstainReasons.some(r=>/single independent root|uncovered/.test(r)));
  const empty=ce.benchmark([]);
  assert.strictEqual(empty.engine.brier,null);
  assert.strictEqual(empty.engine.accuracy,null);
  assert.strictEqual(empty.sham.brier,null);
});

test("AVX-M45 auditor: single-atom irrelevant evidence abstains",()=>{
  function ev(id,passage,source){return{id,passage,exactPassage:true,stance:"supporting",quality:"primary",
    source,url:"https://"+source+".test/x",retrievedAt:"2026-12-26T12:00:00Z",locator:"p1",
    passageSha256:ce.passageHash(passage)}}
  const a=ce.assess({claim:"Revenue rose 5% in 2026",evidence:[
    ev("a","Ocean temperature anomaly measured by buoy network","weather"),
    ev("b","Mountain snowfall totals exceeded seasonal averages","alpine")]});
  assert.deepStrictEqual(a.uncoveredAtoms,["atom-1"]);
  assert.strictEqual(a.abstain,true);
});
