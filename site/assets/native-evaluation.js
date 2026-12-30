(function(root){"use strict";
var PROTOCOL="apexvoidx-independent-evaluation-v1",MIN_N=20,verifiedResults=new WeakSet();
function isPlain(v){if(!v||typeof v!=="object"||Array.isArray(v))return false;var p=Object.getPrototypeOf(v);return p===Object.prototype||p===null;}
function canonical(v,chain){
 if(v===null)return"null";var t=typeof v;
 if(t==="string"||t==="boolean")return JSON.stringify(v);
 if(t==="number"){if(!Number.isFinite(v))throw new Error("non-finite number");return JSON.stringify(v);}
 if(t!=="object")throw new Error("unsupported canonical value");
 if(chain.indexOf(v)>=0)throw new Error("cyclic packet");
 var next=chain.concat([v]);
 if(Array.isArray(v)){
  var items=[];for(var i=0;i<v.length;i++){var d=Object.getOwnPropertyDescriptor(v,String(i));if(!d||!Object.prototype.hasOwnProperty.call(d,"value"))throw new Error("array accessor or hole");items.push(canonical(d.value,next));}
  if(Object.keys(v).length!==v.length)throw new Error("extended array");return"["+items.join(",")+"]";
 }
 if(!isPlain(v))throw new Error("non-plain packet object");
 if(Object.getOwnPropertySymbols&&Object.getOwnPropertySymbols(v).length)throw new Error("symbol key in packet");
 return"{"+Object.keys(v).sort().map(function(k){var d=Object.getOwnPropertyDescriptor(v,k);if(!d||!Object.prototype.hasOwnProperty.call(d,"value"))throw new Error("accessor property in packet");return JSON.stringify(k)+":"+canonical(d.value,next);}).join(",")+"}";
}
function validTime(v){
 if(typeof v!=="string")return false;
 var m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|([+-])(\d{2}):(\d{2}))$/.exec(v);
 if(!m)return false;
 var year=Number(m[1]),month=Number(m[2]),day=Number(m[3]),hour=Number(m[4]),minute=Number(m[5]),second=Number(m[6]);
 var leap=year%4===0&&(year%100!==0||year%400===0),days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
 if(year<1||month<1||month>12||day<1||day>days[month-1]||hour>23||minute>59||second>59)return false;
 if(m[9]&&(Number(m[10])>23||Number(m[11])>59))return false;
 return Number.isFinite(Date.parse(v));
}
function mean(a){return a.reduce(function(s,x){return s+x;},0)/a.length;}
function tCritical95(n){
 var df=Math.max(1,n-1),z=1.959963984540054;
 return z+(z*z*z+z)/(4*df)+(5*Math.pow(z,5)+16*Math.pow(z,3)+3*z)/(96*df*df);
}
function paired(a){
 var m=mean(a),variance=a.reduce(function(s,x){return s+(x-m)*(x-m);},0)/(a.length-1),
  se=Math.sqrt(variance/a.length),critical=tCritical95(a.length);
 return{mean:m,lower95:m-critical*se,upper95:m+critical*se,
  confidence:"95% paired Student-t approximation",criticalValue:critical};
}
function refuse(reason){return{ok:false,verified:false,reason:String(reason||"evaluation refused").slice(0,240),result:null};}
function validateArm(values,name,start,end,training){
 if(!Array.isArray(values)||values.length<MIN_N||values.length>5000)throw new Error(name+" arm must contain 20–5000 paired held-out cases");
 var map=Object.create(null);
 values.forEach(function(c){
  if(!isPlain(c)||typeof c.caseId!=="string"||c.caseId.length<8||c.caseId.length>120||map[c.caseId])throw new Error(name+" case IDs must be unique bounded strings");
  if(training.indexOf(c.caseId)>=0)throw new Error(name+" arm overlaps the training/tuning case manifest");
  if(typeof c.outcome!=="boolean"||typeof c.evidenceRef!=="string"||c.evidenceRef.length<6||c.evidenceRef.length>500||!validTime(c.resolvedAt)||Date.parse(c.resolvedAt)<Date.parse(start)||Date.parse(c.resolvedAt)>Date.parse(end))throw new Error(name+" case lacks valid resolved outcome evidence");
  if(!Number.isFinite(c.resourceUnits)||c.resourceUnits<=0||!Number.isFinite(c.durationMs)||c.durationMs<=0)throw new Error(name+" case has invalid resource/time measurement");
  if(c.probability!==undefined&&(!Number.isFinite(c.probability)||c.probability<0||c.probability>1))throw new Error(name+" probability must be in [0,1]");
  map[c.caseId]=c;
 });
 return map;
}
function deepFreeze(v){if(v&&typeof v==="object"&&!Object.isFrozen(v)){Object.keys(v).forEach(function(k){deepFreeze(v[k]);});Object.freeze(v);}return v;}
function createEvaluatorWithVerifier(verify){
 verify=typeof verify==="function"?verify:null;
 async function evaluate(input){
  try{
   if(!verify)return refuse("trusted external evaluator verifier is not configured");
   var packetText=canonical(input,[]),p=JSON.parse(packetText);
   if(p.protocol!==PROTOCOL)throw new Error("unknown evaluation protocol");
   var pre=p.preregistration,ds=p.dataset,owner=p.owner,ev=p.evaluator,arms=p.arms,att=p.attestation,obj=p.objective;
   if(![pre,ds,owner,ev,arms,att,obj].every(isPlain))throw new Error("evaluation packet sections are malformed");
   var preregistrationFields=["candidateVersion","fixedPolicyVersion","shamPolicyVersion",
    "taskDomain","successCriterion","resourceMetric","resourceUnit","samplingPlan",
    "exclusions","stoppingRule","sourceAdjudication","analysisVersion"];
   if(typeof pre.id!=="string"||pre.id.length<8||!/^[a-f0-9]{64}$/i.test(pre.hash)||
      pre.frozen!==true||!validTime(pre.registeredAt)||!validTime(ds.collectionStartedAt)||
      !validTime(ds.sealedAt)||Date.parse(pre.registeredAt)>=Date.parse(ds.collectionStartedAt)||
      !preregistrationFields.every(function(k){
       return typeof pre[k]==="string"&&pre[k].trim().length>=4&&pre[k].length<=500;
      }))
    throw new Error("preregistration must freeze candidate/fixed/sham versions, task, success and resource metrics, sampling, exclusions, stopping, adjudication and analysis before collection");
   if(ds.heldOut!==true||ds.sealed!==true||!/^[a-f0-9]{64}$/i.test(ds.sealedHash)||typeof ds.manifestRef!=="string"||ds.manifestRef.length<8)throw new Error("dataset is not identified as sealed held-out data");
   if(typeof owner.id!=="string"||typeof owner.organization!=="string"||typeof ev.id!=="string"||typeof ev.organization!=="string"||owner.id===ev.id||owner.organization===ev.organization)throw new Error("evaluator is not separated from owner and candidate author");
   if(typeof pre.candidateAuthorId!=="string"||!pre.candidateAuthorId||pre.candidateAuthorId===ev.id)throw new Error("candidate author identity is missing or not independent from evaluator");
   if(typeof att.keyId!=="string"||att.keyId.length<4||typeof att.signature!=="string"||att.signature.length<32)throw new Error("external evaluator signature metadata missing");
   if(!Number.isFinite(obj.requiredQualityDelta)||obj.requiredQualityDelta<0.01||obj.requiredQualityDelta>0.5||!Number.isFinite(obj.requiredResourceSaving)||obj.requiredResourceSaving<0.01||obj.requiredResourceSaving>0.9)throw new Error("preregistered quality and efficiency thresholds invalid");
   var training=Array.isArray(ds.trainingCaseIds)?ds.trainingCaseIds:[];
   if(!training.every(function(id){return typeof id==="string";}))throw new Error("training case manifest malformed");
   var maps={
    candidate:validateArm(arms.candidate,"candidate",ds.collectionStartedAt,ds.sealedAt,training),
    fixed:validateArm(arms.fixed,"fixed",ds.collectionStartedAt,ds.sealedAt,training),
    sham:validateArm(arms.sham,"sham",ds.collectionStartedAt,ds.sealedAt,training)
   };
   var ids=Object.keys(maps.candidate).sort(),fixedIds=Object.keys(maps.fixed).sort(),shamIds=Object.keys(maps.sham).sort();
   if(ids.length<MIN_N||ids.join("|")!==fixedIds.join("|")||ids.join("|")!==shamIds.join("|"))throw new Error("candidate, fixed and sham arms must contain identical held-out case IDs");
   ids.forEach(function(id){
    var c=maps.candidate[id],f=maps.fixed[id],s=maps.sham[id];
    if(c.evidenceRef!==f.evidenceRef||c.evidenceRef!==s.evidenceRef||
       c.resolvedAt!==f.resolvedAt||c.resolvedAt!==s.resolvedAt)
      throw new Error("paired arms must share the same independent resolution evidence and timestamp for each case");
   });
   var attested;
   try{attested=await verify(packetText,att);}catch(e){return refuse("external evaluator signature verification failed");}
   if(attested!==true)return refuse("complete packet was not authenticated by the trusted independent evaluator");
   var n=ids.length;
   function quality(group){return mean(ids.map(function(id){return maps[group][id].outcome?1:0;}));}
   function resource(group){return mean(ids.map(function(id){return maps[group][id].resourceUnits;}));}
   function duration(group){return mean(ids.map(function(id){return maps[group][id].durationMs;}));}
   function brier(group){if(!ids.every(function(id){return typeof maps[group][id].probability==="number";}))return null;return mean(ids.map(function(id){var c=maps[group][id];return Math.pow(c.probability-(c.outcome?1:0),2);}));}
   var qr=quality("candidate"),fr=quality("fixed"),sr=quality("sham");
   var df=paired(ids.map(function(id){return (maps.candidate[id].outcome?1:0)-(maps.fixed[id].outcome?1:0);}));
   var dsDiff=paired(ids.map(function(id){return (maps.candidate[id].outcome?1:0)-(maps.sham[id].outcome?1:0);}));
   var cr=resource("candidate"),fres=resource("fixed"),sres=resource("sham");
   var qualityPass=qr>=fr+obj.requiredQualityDelta&&qr>=sr+obj.requiredQualityDelta&&df.lower95>0&&dsDiff.lower95>0;
   var efficiencyPass=cr<=fres*(1-obj.requiredResourceSaving)&&cr<=sres*(1-obj.requiredResourceSaving);
   var result={
    protocol:PROTOCOL,verified:true,status:qualityPass&&efficiencyPass?"verified-improvement":"measured-no-improvement",
    benchmark:{id:pre.id,hash:pre.hash,frozen:true,preregistered:true,heldOut:true,n:n,fixed:fr,sham:sr,candidate:qr,requiredMargin:obj.requiredQualityDelta},
    quality:{candidateMinusFixed:df,candidateMinusSham:dsDiff,candidateRate:qr,fixedRate:fr,shamRate:sr},
    efficiency:{candidateMeanResourceUnits:cr,fixedMeanResourceUnits:fres,shamMeanResourceUnits:sres,
     requiredSaving:obj.requiredResourceSaving,savingVsFixed:1-cr/fres,savingVsSham:1-cr/sres,
     candidateMeanDurationMs:duration("candidate"),fixedMeanDurationMs:duration("fixed"),shamMeanDurationMs:duration("sham")},
    calibration:{candidateBrier:brier("candidate"),fixedBrier:brier("fixed"),shamBrier:brier("sham")},
    evaluator:{id:ev.id,organization:ev.organization,keyId:att.keyId},attestationVerified:true,
    caveat:"The trusted host verifier must validate the external key, reviewer independence, preregistration signature, sealed data hash, source adjudication and resource instrumentation. This result never changes the frozen product rating."
   };
   deepFreeze(result);verifiedResults.add(result);
   return{ok:true,verified:true,result:result};
  }catch(e){return refuse(e&&e.message||"evaluation refused");}
 }
 return Object.freeze({evaluate:evaluate});
}
function createEvaluator(){
 return createEvaluatorWithVerifier(null);
}
function createTestEvaluator(options){
 if(typeof module==="undefined"||!module.exports)return createEvaluator();
 var verify=options&&typeof options.verifyAttestation==="function"?options.verifyAttestation:null;
 return createEvaluatorWithVerifier(verify);
}
var api=Object.freeze({VERSION:"native-evaluation-v1",PROTOCOL:PROTOCOL,MIN_N:MIN_N,createEvaluator:createEvaluator,isVerifiedResult:function(v){return !!v&&verifiedResults.has(v);}});
root.ApexNativeEvaluation=api;
if(typeof module!=="undefined"&&module.exports)
 module.exports=Object.freeze({VERSION:api.VERSION,PROTOCOL:PROTOCOL,MIN_N:MIN_N,
  createEvaluator:createEvaluator,createTestEvaluator:createTestEvaluator,isVerifiedResult:api.isVerifiedResult});
})(typeof window!=="undefined"?window:globalThis);
