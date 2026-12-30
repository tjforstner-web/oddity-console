(function(root){"use strict";
var TASKS=["summarize","challenge","explain","extract"],MAX_IN=5000,MAX_OUT=12000,MAX_MS=15000;
function failure(code,reason,id){return{ok:false,code:code,reason:reason,providerId:id||"null",reasoningClass:"none",trustedEvidence:false,scoreEffect:"none",publicationEffect:"none"};}
function createNullAdapter(){return Object.freeze({id:"null",kind:"none",capabilities:Object.freeze({tasks:[],offline:true,network:false,memoryAccess:false}),complete:function(){return Promise.resolve(failure("unavailable","No ModelAdapter configured; native APEXVOIDX operation remains available.","null"));}});}
function createModelAdapter(config){
 config=config&&typeof config==="object"?config:{};
 var id=typeof config.providerId==="string"?config.providerId.trim():"",rt=config.runtime||(root&&root.ApexRuntime),registry=config.registry,getPermissions=typeof config.getPermissions==="function"?config.getPermissions:null,approve=typeof config.approveRequest==="function"?config.approveRequest:null,driver=config.driver,driverComplete=driver&&typeof driver.complete==="function"?driver.complete.bind(driver):null,defaultMs=typeof config.timeoutMs==="number"&&isFinite(config.timeoutMs)?Math.max(1,Math.min(MAX_MS,Math.floor(config.timeoutMs))):8000;
 function fail(code,reason){return failure(code,reason,id||"unconfigured");}
 function complete(input){return Promise.resolve().then(function(){
  if(!id||!registry||typeof registry.list!=="function"||!rt||typeof rt.authorize!=="function"||!getPermissions||!driverComplete)return fail("unavailable","ModelAdapter is not fully configured.");
  var r=input&&typeof input==="object"?input:{};
  if(TASKS.indexOf(r.task)<0||typeof r.input!=="string"||!r.input.length||r.input.length>MAX_IN||(r.scope!=="public"&&r.scope!=="owner-approved"))return fail("malformed","Task, input length or data scope is invalid.");
  var list,perms;try{list=registry.list();perms=getPermissions();}catch(e){return fail("refused","Registry or live permissions unavailable.");}
  if(!Array.isArray(list)||!list.some(function(p){return p&&p.id===id&&p.kind==="ai";}))return fail("unavailable","Provider is not currently registered.");
  var ai,egress;try{ai=rt.authorize(perms,{action:"ai-call",provider:id});egress=rt.authorize(perms,{action:"egress"});}catch(e){return fail("refused","Permission verification failed.");}
  if(!ai||ai.allowed!==true)return fail("refused","AI provider permission denied.");
  if(!egress||egress.allowed!==true)return fail("refused","External data egress is not authorized.");
  if(!approve)return fail("refused","Trusted owner approval required for every request.");
  var approval;try{approval=approve(Object.freeze({providerId:id,task:r.task,input:r.input,scope:r.scope,inputCharacters:r.input.length,classification:"untrusted-provider-input"}));}catch(e){return fail("refused","Owner approval callback failed.");}
  return Promise.resolve(approval).then(function(ok){
   if(ok!==true)return fail("refused","Owner declined or did not confirm this exact request.");
   /* Approval may be asynchronous. Re-read live registration and grants
      immediately before driver invocation so revocation during approval wins. */
   var latestList,latestPermissions,latestAi,latestEgress;
   try {
    latestList=registry.list();
    latestPermissions=getPermissions();
    latestAi=rt.authorize(latestPermissions,{action:"ai-call",provider:id});
    latestEgress=rt.authorize(latestPermissions,{action:"egress"});
   } catch(e) {
    return fail("refused","Live permissions could not be revalidated after owner approval; no provider call was made.");
   }
   if(!Array.isArray(latestList)||!latestList.some(function(p){return p&&p.id===id&&p.kind==="ai";}))
    return fail("refused","Provider registration was revoked during owner approval.");
   if(!latestAi||latestAi.allowed!==true||!latestEgress||latestEgress.allowed!==true)
    return fail("refused","AI or egress permission was revoked during owner approval; no provider call was made.");
   var ms=typeof r.timeoutMs==="number"&&isFinite(r.timeoutMs)?Math.max(1,Math.min(MAX_MS,Math.floor(r.timeoutMs))):defaultMs;
   var controller=null;try{var C=root&&root.AbortController?root.AbortController:(typeof AbortController==="function"?AbortController:null);if(C)controller=new C();}catch(e){}
   var payload=Object.freeze({task:r.task,input:r.input,timeoutMs:ms,signal:controller?controller.signal:null});
   return new Promise(function(resolve){
    var done=false,watch=null,
     timer=(root&&root.setTimeout?root.setTimeout.bind(root):setTimeout)(function(){if(controller)try{controller.abort();}catch(e){}settle(fail("timeout","Hard timeout; no automatic retry."));},ms),
     clear=root&&root.clearTimeout?root.clearTimeout.bind(root):clearTimeout,
     setIntervalFn=root&&root.setInterval?root.setInterval.bind(root):setInterval,
     clearIntervalFn=root&&root.clearInterval?root.clearInterval.bind(root):clearInterval;
    function settle(v){if(done)return;done=true;clear(timer);if(watch!==null)clearIntervalFn(watch);resolve(v);}
    function stillAuthorized(){
     var currentList=registry.list(),currentPermissions=getPermissions();
     var currentAi=rt.authorize(currentPermissions,{action:"ai-call",provider:id});
     var currentEgress=rt.authorize(currentPermissions,{action:"egress"});
     return Array.isArray(currentList)&&currentList.some(function(p){return p&&p.id===id&&p.kind==="ai";})&&
      !!currentAi&&currentAi.allowed===true&&!!currentEgress&&currentEgress.allowed===true;
    }
    watch=setIntervalFn(function(){
     try{if(!stillAuthorized()){
       if(controller)try{controller.abort();}catch(e){}
       settle(fail("refused","AI or egress permission was revoked during the provider request; abort was requested."));
      }}catch(e){
       if(controller)try{controller.abort();}catch(ignore){}
       settle(fail("refused","Provider permissions became unavailable during the request; abort was requested."));
      }
    },50);
    var op;try{op=driverComplete(payload);}catch(e){settle(fail("unavailable","Provider exception contained as data."));return;}
    Promise.resolve(op).then(function(v){
     // Revalidate at the acceptance point as well as on the periodic watcher:
     // a provider result must not be accepted after a just-revoked grant.
     var allowedNow=false;
     try{allowedNow=stillAuthorized();}catch(ignore){}
     if(!allowedNow){
      if(controller)try{controller.abort();}catch(ignore){}
      return settle(fail("refused","Provider or egress permission was revoked before response acceptance."));
     }
     try{
      if(!v||v.ok!==true||typeof v.output!=="string")return settle(fail("malformed","Provider response shape invalid."));
      var out=v.output.trim();
      if(!out||out.length>MAX_OUT)return settle(fail("malformed","Output empty or above safety limit."));
      settle({ok:true,code:"candidate",providerId:id,output:out,reasoningClass:"external-model",classification:"untrusted-candidate-material",trustedEvidence:false,scoreEffect:"none",publicationEffect:"none",note:"Candidate output is not verified evidence, a grade or publication authority."});
     }catch(e){settle(fail("malformed","Provider response could not be inspected safely."));}
    },function(){settle(fail("unavailable","Provider failed; native operation remains available."));});
   });
  });
 }).catch(function(){return fail("unavailable","Unexpected adapter-boundary error contained.");});}
 return Object.freeze({id:id||"unconfigured",kind:"external",capabilities:Object.freeze({tasks:TASKS.slice(),offline:false,network:true,memoryAccess:false}),complete:complete});
}
function createDefaultAdapter(config){return config&&config.driver?createModelAdapter(config):createNullAdapter();}
var api=Object.freeze({VERSION:"model-adapter-v1",TASKS:TASKS.slice(),createNullAdapter:createNullAdapter,createModelAdapter:createModelAdapter,createDefaultAdapter:createDefaultAdapter,defaultAdapter:createNullAdapter()});
root.ApexModelAdapter=api;if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
