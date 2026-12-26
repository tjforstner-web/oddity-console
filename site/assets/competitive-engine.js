/* ApexVoidX Competitive Engine — generalized claim/evidence analysis.
   Deterministic, local, no network, no AI provider, no publication.
   It does not replace the frozen grader and never changes a grade.
   It separates claim structure, evidence direction, source independence,
   contradiction, uncertainty and abstention. */
(function (root) {
  "use strict";
  var VERSION = "ce-v1-2026-12-26";
  var STOP = new Set(("a an the and or but if then than that this these those is are was were be been being to of in on at for from by with as it its into over under after before during will would can could should may might do does did have has had not no never").split(" "));
  var NEG = /\b(not|no|never|none|neither|nor|without|fails?|failed|false|denies|denied|refutes?|debunked|doesn't|didn't|isn't|aren't|won't|cannot|can't)\b/i;
  var VAGUE = /\b(soon|secret|huge|massive|many|some|something|someone|they|insider|breaking|guaranteed|always|everyone|nobody|eventually|major|significant)\b/gi;
  var ANTONYMS = [["rise","fall"],["rose","fell"],["increase","decrease"],["increased","decreased"],["higher","lower"],["above","below"],["exceed","miss"],["win","lose"],["won","lost"],["approve","reject"],["approved","rejected"],["launch","cancel"],["launched","cancelled"],["true","false"],["support","oppose"],["supports","opposes"],["growth","decline"],["profit","loss"],["safe","unsafe"],["effective","ineffective"],["cause","prevent"],["causes","prevents"]];
  function text(v){return String(v==null?"":v).trim();}
  function normalize(v){return text(v).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9%$.,\s-]/g," ").replace(/\s+/g," ").trim();}
  function tokens(v){return normalize(v).split(/\s+/).filter(function(t){return t&&!STOP.has(t);});}
  function uniq(a){return Array.from(new Set(a));}
  function numbers(v){var m=normalize(v).match(/-?\d[\d,]*(?:\.\d+)?\s*(?:%|percent|million|billion|trillion|usd|cad|dollars?|degrees?|c|f)?/g)||[];return m.map(function(x){return x.replace(/,/g,"").trim();});}
  function dates(v){return uniq((text(v).match(/\b(?:19|20)\d{2}(?:-\d{2}-\d{2})?\b|\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}(?:,\s*(?:19|20)\d{2})?\b/gi)||[]).map(function(x){return x.toLowerCase();}));}
  function decompose(claim){
    var c=text(claim); if(!c)return[];
    return c.split(/\s*(?:;|\band\b|\bbut\b|\bwhile\b|\bwhereas\b)\s*/i).map(text).filter(function(x){return x.length>2;}).slice(0,12).map(function(part,i){
      return {id:"atom-"+(i+1),text:part,negated:NEG.test(part),numbers:numbers(part),dates:dates(part),falsifiable:numbers(part).length>0||dates(part).length>0||/\b(will|by|before|after|exceed|below|above|at least|at most)\b/i.test(part)};
    });
  }
  function classify(claim){
    var c=text(claim), atoms=decompose(c), vague=(c.match(VAGUE)||[]).length;
    var specificity=Math.max(0,Math.min(100,35+numbers(c).length*18+dates(c).length*16+atoms.filter(function(a){return a.falsifiable;}).length*10-vague*12-(c.length<25?15:0)));
    return {version:VERSION,claim:c,atoms:atoms,negated:NEG.test(c),numbers:numbers(c),dates:dates(c),vagueTerms:vague,specificity:specificity,
      falsifiability:atoms.length?Math.round(100*atoms.filter(function(a){return a.falsifiable;}).length/atoms.length):0,
      resolutionReady:specificity>=55&&atoms.some(function(a){return a.falsifiable;}),
      missing:uniq([].concat(numbers(c).length?[]:["measurable quantity or observable outcome"],dates(c).length?[]:["resolution date"],vague?["replace vague terms with named actors, amounts or dates"]:[],atoms.length>1?["grade each atom separately"]:[]))};
  }
  function overlap(a,b){var A=new Set(tokens(a)),B=new Set(tokens(b));if(!A.size||!B.size)return 0;var n=0;A.forEach(function(t){if(B.has(t))n++;});return n/Math.min(A.size,B.size);}
  function contradiction(a,b){
    var ov=overlap(a,b), reasons=[], na=NEG.test(a), nb=NEG.test(b);
    if(ov>=0.35&&na!==nb)reasons.push("negation mismatch on overlapping proposition");
    var A=new Set(tokens(a)),B=new Set(tokens(b));
    ANTONYMS.forEach(function(p){if((A.has(p[0])&&B.has(p[1]))||(A.has(p[1])&&B.has(p[0])))reasons.push("antonym pair: "+p.join(" / "));});
    var numsA=numbers(a).filter(function(x){return !/^(19|20)\d{2}$/.test(x);}),numsB=numbers(b).filter(function(x){return !/^(19|20)\d{2}$/.test(x);});
    if(ov>=0.35&&numsA.length&&numsB.length&&numsA.join("|")!==numsB.join("|"))reasons.push("different numeric values: "+numsA.join(", ")+" vs "+numsB.join(", "));
    return {contradiction:reasons.length>0&&ov>=0.25,overlap:Number(ov.toFixed(3)),reasons:uniq(reasons)};
  }
  function rootOf(ev,byId,seen){
    seen=seen||new Set(); var cur=ev;
    while(cur&&(cur.derivedFrom||cur.syndicatedFrom)&&byId[cur.derivedFrom||cur.syndicatedFrom]&&!seen.has(cur.id)){seen.add(cur.id);cur=byId[cur.derivedFrom||cur.syndicatedFrom];}
    return cur?(cur.id||cur.url||cur.text):(ev.id||ev.url||ev.text);
  }
  var QUALITY={primary:1,institutional:.85,expert:.8,reporting:.6,social:.3,anonymous:.15,unknown:.25};
  function assess(input){
    input=input||{}; var claim=text(input.claim), ev=Array.isArray(input.evidence)?input.evidence:[];
    var byId={}; ev.forEach(function(e,i){e.id=e.id||"ev-"+(i+1);byId[e.id]=e;});
    var roots={}, support=0, contra=0, supportRoots=new Set(), contraRoots=new Set(), warnings=[];
    ev.forEach(function(e){
      var r=rootOf(e,byId), q=QUALITY[text(e.quality).toLowerCase()]||QUALITY.unknown;
      var stance=text(e.stance).toLowerCase();
      if(!text(e.text))warnings.push("evidence without passage: "+e.id);
      if(roots[r]&&roots[r].stance!==stance)warnings.push("same independent root carries conflicting stances: "+r);
      if(roots[r])return; roots[r]={stance:stance,quality:q};
      if(stance==="supporting"){support+=q;supportRoots.add(r);}
      else if(stance==="contradicting"){contra+=q;contraRoots.add(r);}
    });
    var total=support+contra, independentRoots=Object.keys(roots).length;
    var probability=total?Math.max(.02,Math.min(.98,support/total)):0.5;
    // Uncertainty widens with few roots, low quality and conflict; never
    // narrows merely because copied evidence was added.
    var conflict=total?1-Math.abs(support-contra)/total:1;
    var width=total?Math.min(.48,.10+.34/Math.sqrt(Math.max(1,independentRoots))+.14*conflict):.48;
    var state="insufficient-evidence";
    if(!ev.length)state="not-investigated";
    else if(supportRoots.size&&contraRoots.size&&conflict>=.45)state="contested";
    else if(supportRoots.size>=1&&probability>=.68)state="supported";
    else if(contraRoots.size>=1&&probability<=.32)state="contradicted";
    var cls=classify(claim);
    return {version:VERSION,claim:claim,classification:cls,state:state,
      probability:Number(probability.toFixed(4)),interval:[Number(Math.max(0,probability-width).toFixed(4)),Number(Math.min(1,probability+width).toFixed(4))],
      supportWeight:Number(support.toFixed(3)),contradictionWeight:Number(contra.toFixed(3)),
      independentRoots:independentRoots,rawEvidence:ev.length,copiesCollapsed:Math.max(0,ev.length-independentRoots),
      abstain:state==="insufficient-evidence"||state==="not-investigated"||state==="contested",
      warnings:uniq(warnings),
      missingEvidence:uniq([].concat(supportRoots.size?[]:["supporting primary evidence"],contraRoots.size?[]:["counter-evidence search"],independentRoots<2?["second independent root"]:[] ,cls.missing)),
      nextChecks:researchPlan(claim).checks};
  }
  function researchPlan(claim){
    var c=text(claim), cls=classify(c);
    return {claim:c,atoms:cls.atoms,checks:[
      {role:"primary",question:"What primary record, dataset, document or measurement directly settles this?",query:c+" primary source data document"},
      {role:"support",question:"What independent evidence supports each atom?",query:c+" evidence confirmed"},
      {role:"counter",question:"What is the strongest evidence against it?",query:c+" false debunked contradiction criticism"},
      {role:"independence",question:"Do apparently separate reports share one wire, dataset, author or press release?",query:c+" original report syndicated"},
      {role:"resolution",question:"What observable result, by what date, would count as true or false?",query:c+" deadline result outcome"}],
      resolutionCriteria:cls.resolutionReady?"Use the stated quantity/date; record source and retrieval time before outcome is known.":"Not resolution-ready: add an observable outcome and date before locking a prediction."};
  }
  function auc(cases){
    var pos=cases.filter(function(c){return c.label===1;}),neg=cases.filter(function(c){return c.label===0;});
    if(!pos.length||!neg.length)return null; var wins=0;
    pos.forEach(function(p){neg.forEach(function(n){wins+=p.p>n.p?1:p.p===n.p?.5:0;});});
    return wins/(pos.length*neg.length);
  }
  function benchmark(cases){
    var rows=(cases||[]).map(function(c){var a=assess(c);return {label:c.label?1:0,p:a.probability,abstain:a.abstain,state:a.state};});
    function metrics(getP){var b=rows.reduce(function(s,r){var p=getP(r);return s+Math.pow(p-r.label,2);},0)/(rows.length||1);
      var acc=rows.filter(function(r){return (getP(r)>=.5?1:0)===r.label;}).length/(rows.length||1);
      return {accuracy:Number(acc.toFixed(4)),brier:Number(b.toFixed(4))};}
    var sham=rows.map(function(r,i){return {label:r.label,p:((i*2654435761)>>>0)%1000/1000};});
    return {n:rows.length,engine:Object.assign(metrics(function(r){return r.p;}),{auc:auc(rows)==null?null:Number(auc(rows).toFixed(4)),coverage:Number((rows.filter(function(r){return !r.abstain;}).length/(rows.length||1)).toFixed(4))}),
      fixedBaseRate:metrics(function(){return .5;}),sham:{accuracy:Number((sham.filter(function(r){return (r.p>=.5?1:0)===r.label;}).length/(rows.length||1)).toFixed(4)),brier:Number((sham.reduce(function(s,r){return s+Math.pow(r.p-r.label,2);},0)/(rows.length||1)).toFixed(4))},
      interpretation:"Benchmark of evidence aggregation on supplied cases only. It does not prove real-world claim accuracy or superiority over other AI systems."};
  }
  function syntheticCases(){
    var out=[]; for(var i=0;i<20;i++){
      out.push({label:1,claim:"Measured value exceeded "+(10+i)+" units in 2026",evidence:[{id:"p"+i,text:"Primary dataset records value above threshold",stance:"supporting",quality:"primary"},{id:"r"+i,text:"Independent report confirms dataset",stance:"supporting",quality:"reporting"}]});
      out.push({label:0,claim:"Measured value exceeded "+(30+i)+" units in 2026",evidence:[{id:"p"+i,text:"Primary dataset records value below threshold",stance:"contradicting",quality:"primary"},{id:"r"+i,text:"Independent report confirms lower value",stance:"contradicting",quality:"reporting"}]});
    } return out;
  }
  var api={VERSION:VERSION,classify:classify,decompose:decompose,contradiction:contradiction,assess:assess,researchPlan:researchPlan,benchmark:benchmark,syntheticCases:syntheticCases};
  root.ApexCompetitiveEngine=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
