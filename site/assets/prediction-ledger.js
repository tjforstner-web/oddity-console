"use strict";
/* ApexVoidX prediction ledger: lock-before-resolution evidence tooling.
   Pure functions, no storage, no publication, no scoring-formula change.
   A locked record's original probability is immutable; regrades never
   replace it for Brier. Rating is never computed or awarded here.
   Claim-ID migration (A13): claim-id v2 preserves decimals/symbols
   v1 collapsed (5.5% != 55%). A locked record carrying an exact
   legacy v1 claimId still verifies (its hash binds that ID, so it
   is preserved and disclosed in verifyLedger legacyClaimIds /
   warnings, never rewritten and never reported as tampered), but
   a NEW lock supplied with a legacy claimId is refused. Duplicate
   propositions use v2 normalization for new locks (5.5% vs 55% are
   distinct). Grandfathering in verification is era-bound by
   lockedAt against the A13 cutoff (claim-id A13_CUTOFF_AT): a
   record locked before the cutoff may carry a legacy claimId and
   a pair distinct under pre-v2 duplicate rules (e.g. "1,000" vs
   "1000", duplicate only when duplicate under BOTH eras) is not
   retroactively invalidated; a record locked at/after the cutoff
   must satisfy the v2 rules — a legacy claimId is refused and a
   v2-normalized duplicate of any earlier proposition is a
   duplicate, whatever era the earlier record belongs to. */
(function(root){
  var ce=(typeof module!=="undefined"&&module.exports)?require("./competitive-engine.js"):root.ApexCompetitiveEngine;
  var claimIdMod=(typeof module!=="undefined"&&module.exports)?require("./claim-id.js"):root.ApexClaimId;
  var A13_CUTOFF_AT=(claimIdMod&&claimIdMod.A13_CUTOFF_AT)||"2026-12-27T00:00:00.000Z";
  var A13_CUTOFF_MS=Date.parse(A13_CUTOFF_AT);
  function sha(s){if(!ce||!ce.sha256Hex)throw new Error("competitive-engine sha256 unavailable");return ce.sha256Hex(s);}
  function canonical(v,seen){
    if(v===null||typeof v==="string"||typeof v==="boolean")return JSON.stringify(v);
    if(typeof v==="number"){if(!isFinite(v))throw new Error("canonical: non-finite number");return JSON.stringify(v);}
    if(typeof v!=="object")throw new Error("canonical: unsupported value type "+typeof v);
    seen=seen||[];if(seen.indexOf(v)>=0)throw new Error("canonical: circular value");
    seen.push(v);
    var out=Array.isArray(v)?"["+v.map(function(x){return canonical(x,seen);}).join(",")+"]"
      :"{"+Object.keys(v).sort().map(function(k){return JSON.stringify(k)+":"+canonical(v[k],seen);}).join(",")+"}";
    seen.pop();return out;
  }
  function isDate(s){return typeof s==="string"&&!isNaN(Date.parse(s));}
  var REQUIRED=["id","proposition","resolutionTest","sourceOfTruth","deadline","timezone","tieRule","voidRule","subject","probability","comparatorProbability","counterSearch","independenceRoots","notAlreadyResolved","duplicateCheck"];
  function legacyNormalizeProposition(t){return String(t).toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}
  function normalizeProposition(t){
    return claimIdMod&&claimIdMod.normalizeClaimText
      ? claimIdMod.normalizeClaimText(t) : legacyNormalizeProposition(t);}
  function deepFreeze(o){if(o&&typeof o==="object"){Object.keys(o).forEach(function(k){deepFreeze(o[k]);});Object.freeze(o);}return o;}
  function validateDraft(d,opts){
    opts=opts||{};var errors=[],warnings=[];
    if(!d||typeof d!=="object")return {ok:false,errors:["draft must be an object"],warnings:[]};
    REQUIRED.forEach(function(k){if(d[k]===undefined||d[k]===null||d[k]==="")errors.push("missing "+k);});
    ["probability","comparatorProbability"].forEach(function(k){
      if(typeof d[k]!=="number"||!isFinite(d[k])||d[k]<0.02||d[k]>0.98)errors.push(k+" must be a number in [0.02,0.98] (score/100 as decimal, clamped band)");
    });
    ["proposition","resolutionTest","sourceOfTruth","tieRule","voidRule"].forEach(function(k){
      if(typeof d[k]!=="string"||d[k].trim().length<8)errors.push(k+" must be a substantive string");});
    if(typeof d.subject!=="string"||!/^[A-Za-z][A-Za-z0-9_-]{1,40}$/.test(d.subject))errors.push("subject must be a stable slug");
    try{new Intl.DateTimeFormat("en",{timeZone:d.timezone});}catch(e){errors.push("timezone must be a valid IANA timezone");}
    if(!isDate(d.deadline))errors.push("deadline must be a parseable date/time");
    var now=opts.now?Date.parse(opts.now):Date.now();
    if(isDate(d.deadline)&&Date.parse(d.deadline)<=now)errors.push("deadline must be in the future at locking (no backdating / already-resolved)");
    if(d.notAlreadyResolved!==true)errors.push("notAlreadyResolved must be explicitly true");
    if(typeof d.id!=="string"||!/^[A-Za-z0-9][A-Za-z0-9._-]{1,80}$/.test(d.id))errors.push("id must be a stable slug");
    if(opts.existingIds&&opts.existingIds.indexOf(d.id)>=0)errors.push("duplicate prediction id already locked");
    if(opts.existingPropositions&&typeof d.proposition==="string"&&
      opts.existingPropositions.indexOf(normalizeProposition(d.proposition))>=0)
      errors.push("duplicate proposition already locked (distinct predictions required for gates)");
    if(d.duplicateCheck!=="passed")errors.push("duplicateCheck must be 'passed'");
    if(d.claimId!=null&&claimIdMod&&d.claimId!==claimIdMod.safeClaimId(d.proposition)){
      var claimIdClass=claimIdMod.classifyClaimId
        ? claimIdMod.classifyClaimId(d.proposition,d.claimId) : "mismatch";
      if(claimIdClass==="legacy-v1"&&opts.allowLegacyClaimId)
        warnings.push("claimId is a legacy claim-id v1 ID (v1 collapsed "+
          "decimals/symbols, e.g. 5.5% = 55%); preserved as locked, "+
          "never rewritten; distinct claims may share it");
      else if(claimIdClass==="legacy-v1")
        errors.push("claimId is a legacy claim-id v1 ID for this proposition "+
          "(superseded: v1 collapsed decimals/symbols, e.g. 5.5% = 55%); "+
          "new locks must use the current claimId "+
          claimIdMod.safeClaimId(d.proposition));
      else errors.push("claimId does not match proposition (linkage poisoning refused)");
    }
    if(!Array.isArray(d.evidence)||!d.evidence.length)errors.push("at least one evidence passage with provenance is required");
    else d.evidence.forEach(function(ev,i){
      ["passage","source","url","retrievedAt","locator","passageSha256"].forEach(function(k){
        if(!ev||!ev[k])errors.push("evidence["+i+"] missing "+k);});
      if(ev&&ev.passage&&ev.passageSha256&&sha(String(ev.passage))!==String(ev.passageSha256).toLowerCase())
        errors.push("evidence["+i+"] passage hash mismatch (quarantine)");
      if(ev&&!isDate(ev.retrievedAt))errors.push("evidence["+i+"] retrievedAt must be a parseable date/time");
      if(ev&&isDate(ev.retrievedAt)&&Date.parse(ev.retrievedAt)>now)errors.push("evidence["+i+"] retrievedAt is in the future");
      if(ev&&ev.url&&!/^https?:\/\/[^\s]+\.[^\s]+/.test(String(ev.url)))errors.push("evidence["+i+"] url must be http(s)");
      if(ev&&ev.passage&&String(ev.passage).trim().length<20)errors.push("evidence["+i+"] passage too short to audit");
    });
    if(!Array.isArray(d.independenceRoots)||!d.independenceRoots.length)errors.push("independenceRoots must list at least one root");
    else if(new Set(d.independenceRoots).size!==d.independenceRoots.length)warnings.push("duplicate independence roots listed; count each root once");
    if(typeof d.counterSearch!=="string"||d.counterSearch.length<10)errors.push("counterSearch must describe the counter-evidence search performed");
    if(isDate(d.deadline)){var days=(Date.parse(d.deadline)-now)/86400000;
      if(days<7)warnings.push("horizon under 7 days: check this is not easy base-rate farming");
      if(days>365)warnings.push("horizon over 365 days: slows the resolved-prediction record");}
    return {ok:errors.length===0,errors:errors,warnings:warnings};
  }
  function lockPrediction(d,prevHash,opts){
    opts=opts||{};var v=validateDraft(d,opts);
    if(!v.ok)throw new Error("cannot lock invalid prediction: "+v.errors.join("; "));
    var lockedAt=opts.now||new Date().toISOString();
    /* Deep copy + deep freeze: mutating the caller's draft after
       locking must not mutate the locked record. */
    var record=Object.assign(JSON.parse(JSON.stringify(d)),
      {lockedAt:lockedAt,prevHash:prevHash||"GENESIS",status:"locked"});
    record.hash=sha(canonical(record));
    return deepFreeze(record);
  }
  function verifyLedger(records){
    var prev="GENESIS",errors=[],warnings=[],legacyClaimIds=[],seenIds=[],seenProps=[],prevLockedAt=null;
    if(!Array.isArray(records))return {ok:false,errors:["records must be an array"],warnings:warnings,legacyClaimIds:legacyClaimIds,count:0,head:prev};
    records.forEach(function(r,i){
      if(!r||typeof r!=="object"){errors.push("record "+i+" is not an object");return;}
      if(!r.id||!r.hash)errors.push("record "+i+" missing id/hash");
      if(r.status!=="locked")errors.push("record "+i+" status is not locked");
      if(!isDate(r.lockedAt))errors.push("record "+i+" lockedAt unparseable");
      else{
        if(prevLockedAt!==null&&Date.parse(r.lockedAt)<prevLockedAt)errors.push("record "+i+" lockedAt precedes previous record");
        prevLockedAt=Date.parse(r.lockedAt);
        /* Revalidate the draft as of its own lock time: a rehashed record
           with impossible probability/deadline/provenance must not verify
           merely because its hash was recomputed. Legacy claimId
           grandfathering applies only to records locked before the
           A13 cutoff; at/after it the v2 rule applies. */
        var postCutoff=Date.parse(r.lockedAt)>=A13_CUTOFF_MS;
        var v=validateDraft(r,{now:r.lockedAt,existingIds:seenIds,
          allowLegacyClaimId:!postCutoff});
        v.errors.forEach(function(e){errors.push("record "+i+" invalid at lock time: "+e);});
        (v.warnings||[]).forEach(function(w){
          warnings.push("record "+i+" ("+(r.id||"?")+"): "+w);});
        if(r.claimId!=null&&claimIdMod&&claimIdMod.classifyClaimId&&
           claimIdMod.classifyClaimId(r.proposition,r.claimId)==="legacy-v1"){
          legacyClaimIds.push({id:r.id||null,claimId:r.claimId});
          if(postCutoff)errors.push("record "+i+" lockedAt "+r.lockedAt+
            " is at/after the A13 cutoff "+A13_CUTOFF_AT+
            ": legacy claim-id v1 ID is not grandfathered post-cutoff");
        }
        if(typeof r.proposition==="string"){
          var propNow=normalizeProposition(r.proposition),
              propLegacy=legacyNormalizeProposition(r.proposition);
          /* Era-bound duplicate rule: pre-cutoff, duplicate only
             when duplicate under both eras (grandfathered pairs
             stay valid); at/after the cutoff, v2-normalized
             equality with any earlier proposition is a duplicate. */
          if(seenProps.some(function(p){return postCutoff
              ? p.now===propNow
              : p.now===propNow&&p.legacy===propLegacy;}))
            errors.push("record "+i+" invalid at lock time: duplicate proposition already locked (distinct predictions required for gates)");
        }
      }
      if(r.id)seenIds.push(r.id);
      if(typeof r.proposition==="string")seenProps.push({
        now:normalizeProposition(r.proposition),
        legacy:legacyNormalizeProposition(r.proposition)});
      if(r.prevHash!==prev)errors.push("record "+i+" prevHash break");
      var copy=Object.assign({},r);var h=copy.hash;delete copy.hash;
      try{if(sha(canonical(copy))!==h)errors.push("record "+i+" hash mismatch (tampered or regraded in place)");}
      catch(e){errors.push("record "+i+" cannot canonicalize: "+e.message);}
      prev=h;
    });
    return {ok:errors.length===0,errors:errors,warnings:warnings,
      legacyClaimIds:legacyClaimIds,count:records.length,head:prev};
  }
  function normRule(s){return String(s==null?"":s).trim().replace(/\s+/g," ");}
  /* Does the LOCKED rule text itself authorize an unscored void/tie?
     Fail-closed text check, not natural-language proof: negated,
     forbidding, deterministic ("tie=false", "void counts as false")
     or silent rules refuse, so a post-hoc void/tie cannot borrow a
     rule that never granted one. Refusal is clause-scoped (';' / '.'
     separate clauses) and unbounded within a clause: a prohibition
     word anywhere in a void/tie/unscored clause refuses ("void is
     absolutely ... forbidden"), as does negation governing the
     void/tie/marker itself, before it ("never be treated as void",
     "ties are not void and not unscored") or in the predicate after
     it, up to any conditional ("void must never be used ...",
     "a void never happens"). Negation inside the condition does not
     refuse ("void only if bulletin not published", "if not
     rescheduled, void"), and authorizing negations ("not scored",
     "no score", "neither true nor false") are scrubbed to the
     unscored marker before scanning. A partial prohibition in any
     clause refuses the whole rule. Ambiguous phrasing refuses; write
     rules plainly ("void only if ...", "a tie is void/unscored")
     at lock time. */
  function ruleAuthorizes(kind,rule){
    if(kind!=="void"&&kind!=="tie")return false;
    var t=normRule(rule).toLowerCase().replace(/[‘’]/g,"'")
      .replace(/\bcan'?t\b/g,"can not").replace(/\bcannot\b/g,"can not")
      .replace(/\bwon'?t\b/g,"will not").replace(/n't\b/g," not")
      /* Authorizing / non-governing negations -> unscored marker, so
         the negation scans below see only forbidding negation. */
      .replace(/\bneither true nor false\b/g,"unscored")
      .replace(/\b(?:not|never)\s+(?:scored|counted|treated|resolved|classified)\s+as\s+(?:true|false|0|1|yes|no)\b/g,"unscored")
      .replace(/\b(?:not|never)\s+counts?\s+as\s+(?:true|false|0|1|yes|no)\b/g,"unscored")
      .replace(/\b(?:no|not|never)\s+(?:scored|counted)\b/g,"unscored")
      .replace(/\bno score\b/g,"unscored")
      .replace(/\bnot\s+(?:true|false)\b/g,"unscored")
      .replace(/\bnot only\b/g,"only")
      .replace(/\bno (?:later|earlier|more|less) than\b/g,"by");
    var VOID="void(?:s|ed|ing)?",TIE="tie[ds]?",
      MARKER="(?:void(?:s|ed|ing)?|unscored|excluded)";
    if(kind==="void"&&!new RegExp("\\b"+VOID+"\\b").test(t))return false;
    if(kind==="tie"&&(!new RegExp("\\b"+TIE+"\\b").test(t)||
      !/\b(?:void|unscored|excluded|push)\b/.test(t)))return false;
    /* Unbounded within the clause: distance from the subject is
       irrelevant, only the clause boundary scopes it. */
    var PROHIB=/\b(?:prohibited|prohibition|forbidden|forbids?|forbidding|disallowed|banned|barred|impermissible|inadmissible|unavailable|be avoided|out of the question|off the table)\b/;
    var UNDER_NO=/\b(?:under no circumstances|in no (?:case|circumstances)|on no account|at no (?:time|point)|never under any circumstances)\b/;
    /* Words allowed between a negation and the subject it governs:
       auxiliaries/adverbs and "be treated/used/... as" glue. A
       content word in between ("not published, void") means the
       negation governs that condition, not the void/tie/marker. */
    var GLUE="(?:is|are|was|were|be|been|being|a|an|the|ever|absolutely|strictly|simply|just|really|treated|used|classified|resolved|scored|counted|regarded|considered|as|to|under|in|any|circumstances|case|way|form|manner)";
    function clauseForbids(clause,subject){
      var re=new RegExp("\\b"+subject+"\\b","g");
      if(!re.test(clause))return false;
      if(PROHIB.test(clause)||UNDER_NO.test(clause))return true;
      if(new RegExp("\\b(?:no|never|not|none|neither|nor)\\s+(?:"+GLUE+"\\s+){0,6}"+subject+"\\b").test(clause))
        return true;
      /* Negation (or impossibility) in the predicate after the
         subject. Conditional sub-clauses are exempt (their negation
         governs the condition: "void only if bulletin not
         published", "..., and not rescheduled"), but a later
         non-conditional predicate is not ("void, if cancelled,
         must never be used"). */
      var m;re.lastIndex=0;
      while((m=re.exec(clause))!==null){
        var rest=clause.slice(m.index+m[0].length),inCond=false;
        var parts=rest.split(",");
        for(var p=0;p<parts.length;p++){
          var part=parts[p];
          if(/^\s*(?:if|when|unless|provided that|in the event)\b/.test(part)){inCond=true;continue;}
          var cut=part.search(/\b(?:if|when|unless|provided that|in the event)\b/);
          if(cut>=0){part=part.slice(0,cut);inCond=true;}
          else if(inCond&&/^\s*(?:and|or)\b/.test(part))continue;
          if(/\b(?:never|not|no|none|impossible)\b/.test(part))return true;
        }
      }
      return false;
    }
    var subjects=kind==="void"?[VOID,MARKER]:[TIE,MARKER];
    var clauses=t.split(/[.;\n]+/);
    for(var i=0;i<clauses.length;i++)
      for(var j=0;j<subjects.length;j++)
        if(clauseForbids(clauses[i],subjects[j]))return false;
    /* Deterministic scoring of the void/tie itself ("void counts as
       false", "tie=false"), clause-scoped, unbounded up to any
       conditional: a deterministic phrase inside the condition
       ("a tie is void if the threshold counts as false") is not
       deterministic scoring of the tie. */
    var subject=kind==="void"?VOID:TIE;
    if(new RegExp("\\b"+subject+"\\b(?:(?!\\b(?:if|when|unless)\\b)[^.;])*?\\b(?:counts?|resolves?|scored|treated)\\s+(?:as\\s+|to\\s+)?(?:true|false|0|1|yes|no)\\b").test(t))
      return false;
    if(new RegExp("\\b"+subject+"\\s*[:=]\\s*(?:true|false|0|1|yes|no|none|never|not)\\b").test(t))
      return false;
    if(new RegExp("\\b"+subject+"\\b(?:\\s+(?!(?:if|when|unless)\\b)\\w+){0,3}?\\s+(?:is|are)\\s+(?:true|false|0|1|yes|no)\\b").test(t))
      return false;
    return true;
  }
  /* resolutions: {id: {outcome:0|1|"void"|"tie"|null,
       resolutionType?:"binary"|"void"|"tie", excluded?:bool,
       exclusionReason?:string, ruleCitation?:string,
       ruleConditionEvidence?:string, resolvedAt, executedCheck:true,
       recordHash, checkSource, earlyResolutionEvidence?}}
     A void/tie resolution counts ONLY when bound to the locked record:
     the locked voidRule/tieRule must itself authorize it
     (ruleAuthorizes), ruleCitation must reproduce that locked rule
     exactly (whitespace-normalized), and ruleConditionEvidence must
     state how the pre-registered condition occurred. The same executed
     check / source / record-hash / date binding as a binary outcome
     applies first. A refused void/tie stays unresolved (never scored,
     never silently dropped), so if due it blocks the gates.
     Valid void/tie records are excluded from Brier N and reported
     separately (voided/tied + counts); they never inflate gate N.
     Legacy exclusions count only if the reason is a substantive phrase
     from the locked voidRule and was pre-registered
     (opts.preregisteredExclusions); a generic reason such as "void"
     is a post-hoc void and does not count. */
  function scoreResolved(records,resolutions,opts){
    opts=opts||{};var allowed=opts.preregisteredExclusions||[];
    var verification=verifyLedger(records||[]);
    if(!verification.ok)return {n:0,engine:null,comparator:null,beatsComparator:false,
      calibrationBuckets:{},excluded:[],voided:[],tied:[],voidCount:0,tieCount:0,voidTieCount:0,
      voidTieShare:null,unresolved:(records||[]).map(function(r){return r&&r.id;}).filter(Boolean),
      unresolvedDue:[],gate20:false,gate50:false,invalidLedger:true,verification:verification,
      interpretation:"Ledger failed verification; no prediction was scored. Awards no rating."};
    var rows=[],excluded=[],unresolved=[],voided=[],tied=[];
    (records||[]).forEach(function(r){
      var res=(resolutions||{})[r.id];
      if(!res){unresolved.push(r.id);return;}
      if(res.executedCheck!==true){unresolved.push(r.id+" (no executed resolution check)");return;}
      if(res.recordHash!==r.hash){unresolved.push(r.id+" (resolution not bound to locked record hash)");return;}
      if(isDate(res.resolvedAt)&&Date.parse(res.resolvedAt)>Date.now()&&
        !(opts.now&&Date.parse(res.resolvedAt)<=Date.parse(opts.now))){
        unresolved.push(r.id+" (resolution check is future-dated)");return;}
      if(!isDate(res.resolvedAt)||Date.parse(res.resolvedAt)<Date.parse(r.lockedAt)){
        unresolved.push(r.id+" (resolution check must carry resolvedAt at/after lock)");return;}
      if(typeof res.checkSource!=="string"||res.checkSource.trim().length<8){
        unresolved.push(r.id+" (resolution check must name its source)");return;}
      if(Date.parse(res.resolvedAt)<Date.parse(r.deadline)&&
        (typeof res.earlyResolutionEvidence!=="string"||res.earlyResolutionEvidence.trim().length<20)){
        unresolved.push(r.id+" (pre-deadline resolution requires early-resolution evidence)");return;}
      var kind=null;
      if(res.outcome==="void"||res.outcome==="tie")kind=res.outcome;
      if(res.resolutionType==="void"||res.resolutionType==="tie"){
        if(kind&&kind!==res.resolutionType){
          unresolved.push(r.id+" (conflicting void/tie resolution type)");return;}
        kind=res.resolutionType;
      }else if(res.resolutionType!==undefined&&res.resolutionType!==null&&
        res.resolutionType!=="binary"){
        unresolved.push(r.id+" (unknown resolutionType; outcome must be 0, 1, void or tie)");return;
      }else if(res.resolutionType==="binary"&&kind){
        unresolved.push(r.id+" (conflicting binary/void-tie resolution type)");return;
      }
      if(kind){
        if(res.outcome===0||res.outcome===1||res.excluded){
          unresolved.push(r.id+" (ambiguous resolution: "+kind+" combined with binary outcome/exclusion)");return;}
        var rule=kind==="void"?r.voidRule:r.tieRule;
        if(!ruleAuthorizes(kind,rule)){
          unresolved.push(r.id+" (locked "+kind+"Rule does not authorize a "+kind+
            " resolution; post-hoc "+kind+" refused)");return;}
        if(normRule(res.ruleCitation)!==normRule(rule)){
          unresolved.push(r.id+" ("+kind+" resolution must cite the locked "+kind+"Rule exactly)");return;}
        if(typeof res.ruleConditionEvidence!=="string"||
          res.ruleConditionEvidence.trim().length<20){
          unresolved.push(r.id+" ("+kind+
            " resolution must state how the pre-registered condition occurred)");return;}
        (kind==="void"?voided:tied).push({id:r.id,kind:kind,rule:normRule(rule),
          ruleConditionEvidence:res.ruleConditionEvidence.trim(),
          checkSource:res.checkSource,resolvedAt:res.resolvedAt,recordHash:r.hash});
        return;
      }
      if(res.excluded&&allowed.indexOf(res.exclusionReason)>=0&&
        typeof res.exclusionReason==="string"&&res.exclusionReason.trim().length>=12&&
        String(r.voidRule||"").toLowerCase().indexOf(res.exclusionReason.trim().toLowerCase())>=0){
        excluded.push({id:r.id,reason:res.exclusionReason});return;}
      if(res.outcome!==0&&res.outcome!==1){unresolved.push(r.id+" (outcome must be 0 or 1)");return;}
      rows.push({id:r.id,p:r.probability,c:r.comparatorProbability,y:res.outcome,
        note:res.excluded?"exclusion not pre-registered: counted":undefined});
    });
    function metrics(get){if(!rows.length)return null;
      var b=0,l=0;rows.forEach(function(r){var p=Math.min(.999,Math.max(.001,get(r)));
        b+=Math.pow(p-r.y,2);l+=-(r.y*Math.log(p)+(1-r.y)*Math.log(1-p));});
      return {brier:Number((b/rows.length).toFixed(4)),logLoss:Number((l/rows.length).toFixed(4))};}
    var buckets={};rows.forEach(function(r){var k=Math.floor(r.p*10)/10;
      buckets[k]=buckets[k]||{n:0,predicted:0,observed:0};
      buckets[k].n++;buckets[k].predicted+=r.p;buckets[k].observed+=r.y;});
    Object.keys(buckets).forEach(function(k){var b=buckets[k];
      b.meanPredicted=Number((b.predicted/b.n).toFixed(3));b.observedRate=Number((b.observed/b.n).toFixed(3));
      delete b.predicted;delete b.observed;});
    var engine=metrics(function(r){return r.p;}),comp=metrics(function(r){return r.c;});
    /* Evaluation time is never earlier than the latest scored
       resolution or actual now (opts.now for tests): a past
       evaluationDate must not hide due unresolved records. */
    var evalMs=Math.max(isDate(opts.evaluationDate)?Date.parse(opts.evaluationDate):0,
      isDate(opts.now)?Date.parse(opts.now):Date.now(),
      Math.max.apply(null,[0].concat(Object.keys(resolutions||{}).map(function(k){
        var r=resolutions[k];return r&&isDate(r.resolvedAt)?Date.parse(r.resolvedAt):0;}))));
    var unresolvedIds={};unresolved.forEach(function(u){unresolvedIds[String(u).split(" ")[0]]=1;});
    var unresolvedDue=(records||[]).filter(function(r){
      return unresolvedIds[r.id]&&Date.parse(r.deadline)<=evalMs;}).map(function(r){return r.id;});
    var accounted=rows.length+excluded.length+voided.length+tied.length;
    return {n:rows.length,engine:engine,comparator:comp,verification:verification,
      beatsComparator:!!(engine&&comp&&engine.brier<comp.brier),
      calibrationBuckets:buckets,excluded:excluded,voided:voided,tied:tied,
      voidCount:voided.length,tieCount:tied.length,
      voidTieCount:voided.length+tied.length,
      voidTieShare:accounted?Number(((voided.length+tied.length)/accounted).toFixed(4)):null,
      unresolved:unresolved,
      unresolvedDue:unresolvedDue,
      gate20:rows.length>=20&&unresolvedDue.length===0,
      gate50:rows.length>=50&&unresolvedDue.length===0,
      interpretation:"Resolved locked predictions only. Void/tie records bound to their locked rule are excluded from Brier N, counted separately, and never count toward gate N; a refused post-hoc void/tie stays unresolved and blocks gates while due. Beating the locked comparator at n>=20 is one 4.0 route; n>=50 plus replication/labelling/review is proposed 4.5 evidence. This function awards no rating."};
  }
  function cohortReadiness(c){
    c=c||{};
    function count(v){return Number.isInteger(v)&&v>=0?v:null;}
    var included=count(c.included),excluded=count(c.excluded===undefined?0:c.excluded);
    if(included===null||excluded===null)
      return {valid:false,error:"included/excluded must be non-negative integers",
        included:c.included,excluded:c.excluded,target:60,minimum:48,
        minimumMet:false,targetMet:false,
        nextStep:"Fix counts; do not run arms on invalid cohort accounting."};
    return {valid:true,included:included,excluded:excluded,target:60,minimum:48,
      toMinimum:Math.max(0,48-included),toTarget:Math.max(0,60-included),
      minimumMet:included>=48,targetMet:included>=60,overTarget:included>60,
      earliestDaysAtCap6:Math.ceil(Math.max(0,60-included)/6),
      nextStep:included>60?"OVER TARGET: intake should have stopped at 60. Do not run arms; owner/protocol review of over-intake required before any extension check."
        :included>=60?"STOP intake. Blind extension check before any arms; labels sealed before outputs."
        :"Consecutive intake only, counts-only reporting, no claim content to anyone tuning the system."};
  }
  /* pairs: [[labelA,labelB],...] from two independent human labellers, pre-adjudication.
     Small samples and single-category sets cannot establish kappa:
     report the numbers, cap the verdict, never overstate readiness. */
  function labellingAgreement(pairs){
    if(!Array.isArray(pairs))return {n:0,agreement:null,kappa:null,valid:false,verdict:"invalid: pairs must be an array"};
    var clean=pairs.filter(function(p){return Array.isArray(p)&&p.length===2&&
      typeof p[0]==="string"&&p[0]&&typeof p[1]==="string"&&p[1];});
    if(clean.length!==pairs.length)
      return {n:clean.length,agreement:null,kappa:null,valid:false,
        verdict:"invalid: every pair must be [labelA,labelB] non-empty strings; fix labelling record"};
    pairs=clean;
    if(!pairs.length)return {n:0,agreement:null,kappa:null,valid:true,verdict:"no labels yet"};
    var cats={},agree=0,a={},b={};
    pairs.forEach(function(p){cats[p[0]]=1;cats[p[1]]=1;if(p[0]===p[1])agree++;
      a[p[0]]=(a[p[0]]||0)+1;b[p[1]]=(b[p[1]]||0)+1;});
    var po=agree/pairs.length,pe=0;
    Object.keys(cats).forEach(function(k){pe+=((a[k]||0)/pairs.length)*((b[k]||0)/pairs.length);});
    var singleCategory=Object.keys(cats).length<2||pe===1;
    var kappa=singleCategory?null:(po-pe)/(1-pe);
    var verdict;
    if(singleCategory)verdict="kappa undefined (single category): verdict capped at conditional; agreement alone does not establish labelling reliability";
    else if(pairs.length<20)verdict="insufficient sample (n<20): kappa reported for record only, verdict capped at conditional";
    else if(kappa<0.40)verdict="kappa below 0.40: verdict capped at conditional";
    else verdict="kappa at or above 0.40 floor (report raw agreement too)";
    return {n:pairs.length,agreement:Number(po.toFixed(4)),
      kappa:kappa===null?null:Number(kappa.toFixed(4)),valid:true,verdict:verdict};
  }
  var api={VERSION:"prediction-ledger-v1-2026-12-26",A13_CUTOFF_AT:A13_CUTOFF_AT,canonical:canonical,validateDraft:validateDraft,
    normalizeProposition:normalizeProposition,
    lockPrediction:lockPrediction,verifyLedger:verifyLedger,scoreResolved:scoreResolved,
    ruleAuthorizes:ruleAuthorizes,
    cohortReadiness:cohortReadiness,labellingAgreement:labellingAgreement};
  root.ApexPredictionLedger=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
