/* Owner-triggered, read-only public GitHub pull-request review importer.
   Stores sanitized review metadata only. Never requests review bodies, issue
   comments, diffs, patches, source files, logs, artifacts, tokens or writes. */
(function(root){"use strict";
var REPOSITORY="tjforstner-web/oddity-console";
var API="https://api.github.com/repos/"+REPOSITORY;
var MAX_PULLS=10,MAX_REVIEWS=20;
var STATES=["APPROVED","CHANGES_REQUESTED","COMMENTED","DISMISSED"];
function object(v){return v!==null&&typeof v==="object"&&!Array.isArray(v);}
function sha(v){return typeof v==="string"&&/^[a-f0-9]{40}$/i.test(v);}
function buildEvent(pull,review){
 if(!object(pull)||!Number.isSafeInteger(pull.number)||pull.number<1||
    !object(pull.base)||!object(pull.base.repo)||
    pull.base.repo.full_name!==REPOSITORY||
    !object(review)||!Number.isSafeInteger(review.id)||review.id<1||
    STATES.indexOf(review.state)<0||!sha(review.commit_id)||
    typeof review.submitted_at!=="string"||review.submitted_at.length>40||
    !Number.isFinite(Date.parse(review.submitted_at)))return null;
 var number=pull.number,id=review.id,state=review.state.toLowerCase(),commit=review.commit_id.toLowerCase();
 return {
  id:"github-review:"+number+":"+id,
  category:"development",
  title:"GitHub code review recorded: "+state,
  detail:"Public GitHub review metadata; repository "+REPOSITORY+
   "; pull request "+number+"; review "+id+"; state "+state+
   "; reviewed commit "+commit.slice(0,12)+
   "; submitted "+review.submitted_at+
   ". Review text, diff, reviewer identity and source material were not imported. This is a workflow observation, not proof of code correctness.",
  component:"github-review",
  tags:["github-review","state:"+state,"pull-request:"+number,"commit:"+commit.slice(0,12)],
  outcome:"neutral",
  relatedId:commit
 };
}
function createImporter(options){
 options=object(options)?options:{};
 var fetchFn=options.fetch, capture=options.capture;
 var Controller=options.AbortController===null?null:(options.AbortController||(root&&root.AbortController));
 var timeoutMs=Number.isInteger(options.timeoutMs)&&options.timeoutMs>=1000&&options.timeoutMs<=60000?options.timeoutMs:12000;
 var busy=false;
 async function getJSON(url){
  if(typeof fetchFn!=="function")throw new Error("browser fetch unavailable");
  var controller=null,timer=null;
  try{if(typeof Controller==="function")controller=new Controller();}catch(e){throw new Error("request controller unavailable");}
  try{
   var deadline=new Promise(function(_,reject){timer=setTimeout(function(){if(controller)try{controller.abort();}catch(e){}reject(new Error("public GitHub request timed out"));},timeoutMs);});
   var request=fetchFn(url,{method:"GET",headers:{Accept:"application/vnd.github+json"},
    credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",
    signal:controller?controller.signal:undefined});
   var response=await Promise.race([Promise.resolve(request),deadline]);
   if(!response||response.ok!==true){
    var status=response&&Number.isInteger(response.status)?response.status:"unknown";
    throw new Error(status===403?"GitHub public API rate limit or access policy refused the request":"GitHub public API returned HTTP "+status);
   }
   var payload=await Promise.race([Promise.resolve(response.json()),deadline]);
   return payload;
  }finally{if(timer!==null)clearTimeout(timer);}
 }
 async function importRecent(){
  if(busy)return{ok:false,reason:"GitHub review import already running",scanned:0,accepted:0,committed:0,queued:0,skipped:0,failed:0};
  if(typeof fetchFn!=="function"||typeof capture!=="function")
   return{ok:false,reason:"public fetch or local APEXVOIDX capture unavailable",scanned:0,accepted:0,committed:0,queued:0,skipped:0,failed:0};
  busy=true;
  var scanned=0,accepted=0,committed=0,queued=0,skipped=0,failed=0,reasons=[];
  try{
   var pulls=await getJSON(API+"/pulls?state=all&sort=updated&direction=desc&per_page="+MAX_PULLS);
   if(!Array.isArray(pulls))throw new Error("GitHub returned an unexpected pull-request response");
   var selected=pulls.slice(0,MAX_PULLS).filter(function(p){
    return object(p)&&Number.isSafeInteger(p.number)&&p.number>0&&object(p.base)&&
     object(p.base.repo)&&p.base.repo.full_name===REPOSITORY;
   });
   skipped+=pulls.length-selected.length;
   var reviewLists=await Promise.all(selected.map(async function(p){
    try{
     var reviews=await getJSON(API+"/pulls/"+p.number+"/reviews?per_page="+MAX_REVIEWS);
     if(!Array.isArray(reviews))throw new Error("unexpected review list");
     return{pull:p,reviews:reviews.slice(0,MAX_REVIEWS)};
    }catch(e){failed++;if(reasons.length<3)reasons.push(String(e.message||e).slice(0,140));return{pull:p,reviews:[]};}
   }));
   for(var i=0;i<reviewLists.length;i++){
    var item=reviewLists[i];
    for(var j=0;j<item.reviews.length;j++){
     scanned++;
     var event=buildEvent(item.pull,item.reviews[j]);
     if(!event){skipped++;continue;}
     try{
      var result=capture(event);
      if(!result||result.ok!==true){failed++;if(reasons.length<3)reasons.push(String(result&&result.reason||"APEXVOIDX capture refused review").slice(0,140));}
      else{accepted++;if(result.status==="committed")committed++;else if(result.status==="queued")queued++;}
     }catch(e){failed++;if(reasons.length<3)reasons.push(String(e&&e.message||e).slice(0,140));}
    }
   }
   return{ok:failed===0,repository:REPOSITORY,pullRequests:selected.length,scanned:scanned,
    accepted:accepted,committed:committed,queued:queued,skipped:skipped,failed:failed,
    note:"Owner-triggered import of public review metadata only. Every review outcome is neutral; no code-quality or correctness inference is made.",
    reason:reasons.length?reasons.join("; "):null};
  }catch(e){
   return{ok:false,repository:REPOSITORY,pullRequests:0,scanned:scanned,accepted:accepted,
    committed:committed,queued:queued,skipped:skipped,failed:failed,
    reason:String(e&&e.message||"GitHub review import failed").slice(0,220)};
  }finally{busy=false;}
 }
 return{importRecent:importRecent};
}
var api={REPOSITORY:REPOSITORY,API:API,buildEvent:buildEvent,createImporter:createImporter};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(root)root.ApexGitHubReviewImporter=api;
})(typeof window!=="undefined"?window:globalThis);
