"use strict";
/* ApexVoidX prediction-resolution due-queue (B24).
   Pure, deterministic accounting over locked ledger records plus
   caller-supplied resolutions at an explicit as-of date. This module
   NEVER resolves, scores beyond delegating classification to
   prediction-ledger.scoreResolved, publishes, or mutates its inputs:
   a deadline passing changes only the due listing, never an outcome.
   No selective exclusion: every record is accounted for exactly once
   as resolved / voided / tied / excluded / unresolved, and every
   unresolved record whose deadline has passed is listed as due and
   blocks gate20/gate50 readiness. Locked is not resolved; void/tie/
   excluded records never inflate resolved N or gate counts.
   Backdated as-of refusal: the effective date is never earlier than
   the latest lockedAt, the latest resolution resolvedAt, or a
   caller-supplied now/floor (opts.now / opts.floorDate /
   opts.knownThrough). If the requested as-of is earlier, the report
   is refused (ok:false, refusedBackdatedAsOf:true) and the queue is
   still computed at the floor date so due records are never hidden.
   Production callers must pass opts.now (their real clock); without
   it the floor still covers everything the inputs themselves prove.
   A date-only as-of ("2026-12-27") means the end of that UTC day.
   Rating is never computed or awarded here. */
(function(root){
  var pl=(typeof module!=="undefined"&&module.exports)
    ?require("./prediction-ledger.js"):root.ApexPredictionLedger;
  function isDate(s){return typeof s==="string"&&!isNaN(Date.parse(s));}
  function parseAsOf(s){
    if(typeof s!=="string"||!s.trim())return null;
    s=s.trim();
    if(/^\d{4}-\d{2}-\d{2}$/.test(s)){
      var ms=Date.parse(s+"T23:59:59.999Z");
      /* Reject impossible dates Date.parse would roll over. */
      if(isNaN(ms)||new Date(ms).toISOString().slice(0,10)!==s)return null;
      return ms;
    }
    var t=Date.parse(s);return isNaN(t)?null:t;
  }
  function iso(ms){return ms===null||ms===undefined?null:new Date(ms).toISOString();}
  function entry(r,extra){
    var e={id:r&&r.id!=null?String(r.id):null,
      deadline:r&&isDate(r.deadline)?new Date(Date.parse(r.deadline)).toISOString():(r?r.deadline||null:null),
      subject:r&&typeof r.subject==="string"?r.subject:null};
    var cluster=clusterOf(r);if(cluster)e.cluster=cluster;
    if(extra)Object.keys(extra).forEach(function(k){e[k]=extra[k];});
    return e;
  }
  var CLUSTER_FIELDS=["correlationCluster","cluster","clusterId","correlationGroup"];
  function clusterOf(r){
    if(!r||typeof r!=="object")return null;
    for(var i=0;i<CLUSTER_FIELDS.length;i++){
      var v=r[CLUSTER_FIELDS[i]];
      if(typeof v==="string"&&v.trim())return v.trim();
    }
    return null;
  }
  function byDeadlineThenId(a,b){
    var da=isDate(a.deadline)?Date.parse(a.deadline):Infinity;
    var db=isDate(b.deadline)?Date.parse(b.deadline):Infinity;
    if(da!==db)return da-db;
    return String(a.id)<String(b.id)?-1:String(a.id)>String(b.id)?1:0;
  }
  function sortedCounts(map){
    var out={};Object.keys(map).sort().forEach(function(k){out[k]=map[k];});
    return out;
  }
  function gate(target,ctx){
    var maxPossible=ctx.resolvedN+ctx.unresolved;
    var arithmeticReady=ctx.resolvedN>=target&&ctx.dueUnresolved===0;
    return {target:target,locked:ctx.locked,resolvedN:ctx.resolvedN,
      voidTieCount:ctx.voidTieCount,excludedCount:ctx.excludedCount,
      unresolved:ctx.unresolved,dueUnresolved:ctx.dueUnresolved,
      shortfallResolved:Math.max(0,target-ctx.resolvedN),
      maxPossibleResolvedFromCurrentLocks:maxPossible,
      reachableFromCurrentLocks:maxPossible>=target,
      voidBufferRemaining:Math.max(0,maxPossible-target),
      beatsComparator:ctx.beatsComparator,
      arithmeticReady:arithmeticReady,
      /* Queue readiness only: count + no due-unresolved + clean
         accounting. Beating the locked comparator, calibration,
         replication and labelling are separate evidence gates;
         readyForGateClaim additionally requires the comparator. */
      ready:arithmeticReady&&ctx.accountingClean,
      readyForGateClaim:arithmeticReady&&ctx.accountingClean&&ctx.beatsComparator,
      blockedByDueUnresolved:ctx.dueUnresolved>0};
  }
  function resolutionDueQueue(records,resolutions,opts){
    opts=opts||{};resolutions=resolutions||{};
    var errors=[],warnings=[];
    if(!Array.isArray(records))errors.push("records must be an array of locked ledger records");
    records=Array.isArray(records)?records:[];
    if(!resolutions||typeof resolutions!=="object"||Array.isArray(resolutions)){
      errors.push("resolutions must be an object keyed by prediction id");resolutions={};}
    var requestedMs=parseAsOf(opts.asOf);
    if(requestedMs===null)
      errors.push("explicit asOf date is required (YYYY-MM-DD or ISO date-time); no implicit today");
    /* Floor: nothing the inputs prove may be hidden by as-of. */
    var floorMs=null,floorReasons=[];
    function raiseFloor(ms,why){
      if(ms===null||isNaN(ms))return;
      if(floorMs===null||ms>floorMs){floorMs=ms;floorReasons=[why];}
      else if(ms===floorMs)floorReasons.push(why);
    }
    records.forEach(function(r){if(r&&isDate(r.lockedAt))raiseFloor(Date.parse(r.lockedAt),"latest lockedAt");});
    Object.keys(resolutions).forEach(function(k){
      var r=resolutions[k];
      if(r&&isDate(r.resolvedAt))raiseFloor(Date.parse(r.resolvedAt),"latest resolution resolvedAt");});
    ["now","floorDate","knownThrough"].forEach(function(k){
      if(opts[k]!==undefined){
        var ms=parseAsOf(opts[k]);
        if(ms===null)errors.push(k+" must be a parseable date/date-time");
        else raiseFloor(ms,"caller-supplied "+k);
      }});
    var refusedBackdatedAsOf=false,effectiveMs=requestedMs;
    if(requestedMs!==null&&floorMs!==null&&requestedMs<floorMs){
      refusedBackdatedAsOf=true;effectiveMs=floorMs;
      errors.push("backdated asOf "+iso(requestedMs)+" refused: earlier than "+
        floorReasons.join("/")+" "+iso(floorMs)+
        "; queue computed at the floor date so due records are not hidden");
    }
    if(effectiveMs===null)effectiveMs=floorMs;
    /* Classification is delegated, never re-invented: scoreResolved
       decides which resolutions are valid binary/void/tie/excluded
       and which stay unresolved (post-hoc voids, unbound hashes,
       missing executed checks, ...). now=effective keeps it
       deterministic and consistent with the floor above. */
    var score=pl.scoreResolved(records,resolutions,{
      now:effectiveMs===null?undefined:iso(effectiveMs),
      evaluationDate:effectiveMs===null?undefined:iso(effectiveMs),
      preregisteredExclusions:opts.preregisteredExclusions||[]});
    var byId={};records.forEach(function(r){if(r&&r.id!=null&&!(r.id in byId))byId[r.id]=r;});
    var unresolvedReason={};
    (score.unresolved||[]).forEach(function(u){
      var s=String(u),sp=s.indexOf(" ");
      unresolvedReason[sp<0?s:s.slice(0,sp)]=sp<0?null:s.slice(sp+1).replace(/^\(|\)$/g,"");});
    var voidedIds={},tiedIds={},excludedIds={};
    (score.voided||[]).forEach(function(v){voidedIds[v.id]=v;});
    (score.tied||[]).forEach(function(v){tiedIds[v.id]=v;});
    (score.excluded||[]).forEach(function(v){excludedIds[v.id]=v;});
    var resolved=[],voided=[],tied=[],excluded=[],unresolvedAll=[],
        due=[],overdue=[],dueToday=[],upcoming=[],invalidResolutions=[];
    var asOfDayStart=effectiveMs===null?null:
      Date.parse(iso(effectiveMs).slice(0,10)+"T00:00:00.000Z");
    records.slice().sort(byDeadlineThenId).forEach(function(r){
      var id=r&&r.id;
      if(voidedIds[id]){voided.push(entry(r,{kind:"void",
        resolvedAt:voidedIds[id].resolvedAt||null}));return;}
      if(tiedIds[id]){tied.push(entry(r,{kind:"tie",
        resolvedAt:tiedIds[id].resolvedAt||null}));return;}
      if(excludedIds[id]){excluded.push(entry(r,{
        reason:excludedIds[id].reason||null}));return;}
      if(!(id in unresolvedReason)){
        var res=resolutions[id]||{};
        resolved.push(entry(r,{outcome:res.outcome,
          resolvedAt:isDate(res.resolvedAt)?iso(Date.parse(res.resolvedAt)):null}));
        return;
      }
      var e=entry(r,{});
      if(resolutions[id]!==undefined){
        e.resolutionAttemptRefused=unresolvedReason[id]||"resolution did not validate";
        invalidResolutions.push(entry(r,{reason:e.resolutionAttemptRefused}));
      }
      unresolvedAll.push(e);
      var dms=r&&isDate(r.deadline)?Date.parse(r.deadline):null;
      if(dms===null||effectiveMs===null||dms<=effectiveMs){
        /* Unparseable deadline fails closed: listed due, never dropped. */
        due.push(e);
        if(dms!==null&&asOfDayStart!==null&&dms<asOfDayStart)overdue.push(e);
        else dueToday.push(e);
      }else upcoming.push(e);
    });
    var orphanResolutions=Object.keys(resolutions).filter(function(k){
      return !(k in byId);}).sort();
    if(orphanResolutions.length)
      errors.push("resolutions supplied for unknown prediction ids (never counted): "+
        orphanResolutions.join(", "));
    if(score.invalidLedger)
      errors.push("ledger failed verification; nothing is scored or resolved from it");
    /* Correlation/cluster accounting, only from fields present.
       Subject counts are reported separately and are not clusters. */
    var clusterMap={},clustered=0,subjectMap={};
    records.forEach(function(r){
      var c=clusterOf(r);
      if(c){clustered++;clusterMap[c]=(clusterMap[c]||0)+1;}
      if(r&&typeof r.subject==="string"&&r.subject)
        subjectMap[r.subject]=(subjectMap[r.subject]||0)+1;
    });
    var largestCluster=null;
    Object.keys(clusterMap).sort().forEach(function(k){
      if(!largestCluster||clusterMap[k]>largestCluster.count)
        largestCluster={cluster:k,count:clusterMap[k],
          shareOfLocked:records.length?Number((clusterMap[k]/records.length).toFixed(4)):null};});
    var resolvedN=score.n||0;
    var accountingClean=!refusedBackdatedAsOf&&!score.invalidLedger&&
      orphanResolutions.length===0&&requestedMs!==null;
    var ctx={locked:records.length,resolvedN:resolvedN,
      voidTieCount:voided.length+tied.length,excludedCount:excluded.length,
      unresolved:unresolvedAll.length,dueUnresolved:due.length,
      beatsComparator:!!score.beatsComparator,accountingClean:accountingClean};
    var nextDue=upcoming.length?upcoming[0]:null;
    return {
      ok:errors.length===0,
      refusedBackdatedAsOf:refusedBackdatedAsOf,
      errors:errors,warnings:warnings,
      asOf:requestedMs===null?null:iso(requestedMs),
      effectiveAsOf:effectiveMs===null?null:iso(effectiveMs),
      floor:floorMs===null?null:iso(floorMs),
      floorReasons:floorReasons,
      ledgerVerified:!!(score.verification&&score.verification.ok),
      verification:score.verification||null,
      counts:{locked:records.length,resolved:resolvedN,
        voided:voided.length,tied:tied.length,
        voidTie:voided.length+tied.length,excluded:excluded.length,
        unresolved:unresolvedAll.length,due:due.length,
        overdue:overdue.length,dueToday:dueToday.length,
        upcoming:upcoming.length,
        invalidResolutionAttempts:invalidResolutions.length,
        orphanResolutions:orphanResolutions.length,
        accounted:resolvedN+voided.length+tied.length+excluded.length+unresolvedAll.length},
      resolved:resolved,voided:voided,tied:tied,excluded:excluded,
      unresolved:unresolvedAll,due:due,overdue:overdue,dueToday:dueToday,
      upcoming:upcoming,invalidResolutions:invalidResolutions,
      orphanResolutions:orphanResolutions,
      nextDue:nextDue,
      nextDueDate:nextDue?nextDue.deadline:null,
      clusters:{fieldsChecked:CLUSTER_FIELDS.slice(),
        present:clustered>0,clusteredRecords:clustered,
        unclusteredRecords:records.length-clustered,
        counts:sortedCounts(clusterMap),largest:largestCluster},
      subjects:sortedCounts(subjectMap),
      gates:{gate20:gate(20,ctx),gate50:gate(50,ctx)},
      scoring:{n:resolvedN,engine:score.engine||null,
        comparator:score.comparator||null,
        beatsComparator:!!score.beatsComparator,
        voidTieShare:score.voidTieShare===undefined?null:score.voidTieShare},
      interpretation:"Due-queue accounting only: this module resolves nothing. "+
        "Locked != resolved; void/tie/excluded never inflate resolved N. "+
        "Every due unresolved record is listed and blocks gate20/gate50 "+
        "readiness. Gate readiness here is queue arithmetic plus clean "+
        "accounting; beating the locked comparator, calibration, "+
        "replication and labelling remain separate evidence gates. "+
        "Awards no rating."
    };
  }
  var api={VERSION:"resolution-due-queue-v1-2026-12-27",
    resolutionDueQueue:resolutionDueQueue,parseAsOf:parseAsOf};
  root.ApexResolutionDueQueue=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
