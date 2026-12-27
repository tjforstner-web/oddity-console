/* ApexVoidX Competitive Engine — generalized claim/evidence analysis.
   Deterministic, local, no network, no AI provider, no publication.
   It does not replace the frozen grader and never changes a grade.
   It separates claim structure, evidence direction, passage provenance,
   source independence, contradiction, uncertainty and abstention.

   Evidence records may supply:
     passage/text/quote, stance, quality, source/publisher/organisation,
     author, url, retrievedAt/capturedAt/accessedAt, publishedAt,
     locator (string or {page,section,paragraph,line,start,end,selector}),
     exactPassage, passageSha256/sha256/hash, rootId/originId,
     derivedFrom/syndicatedFrom/copiedFrom, datasetId/wireId/pressReleaseId.
   Incomplete provenance is discounted and warned about, never silently
   upgraded. Hash mismatches, missing passages, impossible retrieval times
   and explicitly non-exact summaries are quarantined from the weights.
   A19 stance quarantine: a directional label whose passage lexically
   points the other way (negation/antonym flips, quoted or framed denial,
   mixed clauses), is substantively irrelevant, or is explicitly ambiguous
   (absence-of-evidence / not-proven phrasing) is stance-quarantined:
   zero effective weight, never counted as an independent root, and the
   assessment abstains with headlineProbability null until a human
   resolves the label. Lexical direction is a consistency check only —
   paraphrase outside the lexicon can still be missed or over-flagged. */
(function (root) {
  "use strict";
  var VERSION = "ce-v3-2026-12-27";
  var STOP = new Set(("a an the and or but if then than that this these those is are was were be been being to of in on at for from by with as it its into over under after before during will would can could should may might do does did have has had not no never").split(" "));
  var NEG = /\b(not|no|never|none|neither|nor|without|fails?|failed|false|denies|denied|refutes?|debunked|doesn't|didn't|isn't|aren't|won't|cannot|can't)\b/i;
  var VAGUE = /\b(soon|secret|huge|massive|many|some|something|someone|they|insider|breaking|guaranteed|always|everyone|nobody|eventually|major|significant)\b/gi;
  var ANTONYMS = [["rise","fall"],["rose","fell"],["increase","decrease"],["increased","decreased"],["higher","lower"],["above","below"],["exceed","miss"],["exceeded","missed"],["win","lose"],["won","lost"],["approve","reject"],["approved","rejected"],["launch","cancel"],["launched","cancelled"],["true","false"],["support","oppose"],["supports","opposes"],["growth","decline"],["profit","loss"],["safe","unsafe"],["effective","ineffective"],["cause","prevent"],["causes","prevents"]];
  var QUALITY = {primary:1,institutional:.85,expert:.8,reporting:.6,social:.3,anonymous:.15,unknown:.25};

  function text(v){return String(v==null?"":v).trim();}
  function isObj(v){return !!v&&typeof v==="object"&&!Array.isArray(v);}
  function normalize(v){return text(v).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9%$.,\s-]/g," ").replace(/\s+/g," ").trim();}
  function tokens(v){return normalize(v).split(/\s+/).filter(function(t){return t&&!STOP.has(t);});}
  function uniq(a){return Array.from(new Set(a));}
  function numbers(v){var m=normalize(v).match(/-?\d[\d,]*(?:\.\d+)?\s*(?:%|percent|million|billion|trillion|usd|cad|dollars?|degrees?|c|f)?/g)||[];return m.map(function(x){return x.replace(/,/g,"").trim();});}
  function dates(v){return uniq((text(v).match(/\b(?:19|20)\d{2}(?:-\d{2}-\d{2})?\b|\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}(?:,\s*(?:19|20)\d{2})?\b/gi)||[]).map(function(x){return x.toLowerCase();}));}
  function firstText(obj,keys){for(var i=0;i<keys.length;i++){var v=obj&&obj[keys[i]];if(typeof v==="string"&&v.trim())return v.trim();if(typeof v==="number"&&isFinite(v))return String(v);}return "";}
  function round(v,n){var p=Math.pow(10,n||4);return Math.round(v*p)/p;}
  function clamp(v,lo,hi){return Math.max(lo,Math.min(hi,v));}

  /* SHA-256 (pure JS, synchronous; passage hashes must recompute locally
     with no network and no async crypto). Hash is over the exact passage
     string after trimming only leading/trailing capture whitespace. */
  function sha256Hex(input){
    var K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    var bytes;
    if(typeof TextEncoder!=="undefined")bytes=new TextEncoder().encode(String(input));
    else{var utf8=unescape(encodeURIComponent(String(input)));bytes=new Uint8Array(utf8.length);for(var j=0;j<utf8.length;j++)bytes[j]=utf8.charCodeAt(j);}
    var bitLen=bytes.length*8,padded=new Uint8Array((((bytes.length+9+63)>>6)<<6));
    padded.set(bytes);padded[bytes.length]=0x80;
    var dv=new DataView(padded.buffer);
    dv.setUint32(padded.length-4,bitLen>>>0);dv.setUint32(padded.length-8,Math.floor(bitLen/4294967296));
    var H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],w=new Uint32Array(64);
    var rotr=function(x,n){return (x>>>n)|(x<<(32-n));};
    for(var off=0;off<padded.length;off+=64){
      var i,t;
      for(i=0;i<16;i++)w[i]=dv.getUint32(off+i*4);
      for(i=16;i<64;i++){var s0=rotr(w[i-15],7)^rotr(w[i-15],18)^(w[i-15]>>>3),s1=rotr(w[i-2],17)^rotr(w[i-2],19)^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;}
      var a=H[0],b=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
      for(t=0;t<64;t++){
        var S1=rotr(e,6)^rotr(e,11)^rotr(e,25),ch=(e&f)^(~e&g),t1=(h+S1+ch+K[t]+w[t])>>>0;
        var S0=rotr(a,2)^rotr(a,13)^rotr(a,22),maj=(a&b)^(a&c)^(b&c),t2=(S0+maj)>>>0;
        h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
      }
      H=[(H[0]+a)>>>0,(H[1]+b)>>>0,(H[2]+c)>>>0,(H[3]+d)>>>0,(H[4]+e)>>>0,(H[5]+f)>>>0,(H[6]+g)>>>0,(H[7]+h)>>>0];
    }
    return H.map(function(x){return x.toString(16).padStart(8,"0");}).join("");
  }
  function passageHash(passage){return sha256Hex(text(passage));}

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
  function antonymHits(a,b){var A=new Set(tokens(a)),B=new Set(tokens(b)),hits=[];ANTONYMS.forEach(function(p){if((A.has(p[0])&&B.has(p[1]))||(A.has(p[1])&&B.has(p[0])))hits.push(p.join(" / "));});return hits;}
  function contradiction(a,b){
    var ov=overlap(a,b), reasons=[], na=NEG.test(a), nb=NEG.test(b);
    if(ov>=0.35&&na!==nb)reasons.push("negation mismatch on overlapping proposition");
    antonymHits(a,b).forEach(function(h){reasons.push("antonym pair: "+h);});
    var numsA=numbers(a).filter(function(x){return !/^(19|20)\d{2}$/.test(x);}),numsB=numbers(b).filter(function(x){return !/^(19|20)\d{2}$/.test(x);});
    if(ov>=0.35&&numsA.length&&numsB.length&&numsA.join("|")!==numsB.join("|"))reasons.push("different numeric values: "+numsA.join(", ")+" vs "+numsB.join(", "));
    return {contradiction:reasons.length>0&&ov>=0.25,overlap:Number(ov.toFixed(3)),reasons:uniq(reasons)};
  }

  /* Direction the passage itself appears to point, independent of the
     stance label a human/agent attached to it. Clause-level lexical
     analysis (A19): negation parity per clause (double negation cancels,
     a negated antonym flips back), antonym/direction-group predicates,
     quoted/reported speech versus endorsed assertion, denial framing
     around a quote, contrast-number negation ("rose 5%, not 9%") and
     idiom negators ("no doubt", "not only") that do not negate the
     proposition. This is a consistency check, not a truth judgement:
     a passage quoting the claim in order to refute it is read through
     its framing, and anything the lexicon cannot settle is reported
     as unclear/ambiguous rather than silently trusted. */
  var MORPH={rose:"rise",risen:"rise",rising:"rise",rises:"rise",
    fell:"fall",fallen:"fall",falling:"fall",falls:"fall",
    increased:"increase",increases:"increase",increasing:"increase",
    decreased:"decrease",decreases:"decrease",decreasing:"decrease",
    exceeded:"exceed",exceeds:"exceed",exceeding:"exceed",
    missed:"miss",misses:"miss",won:"win",wins:"win",lost:"lose",loses:"lose",
    approved:"approve",approves:"approve",rejected:"reject",rejects:"reject",
    launched:"launch",launches:"launch",cancelled:"cancel",canceled:"cancel",cancels:"cancel",
    supports:"support",supported:"support",opposes:"oppose",opposed:"oppose",
    causes:"cause",caused:"cause",prevents:"prevent",prevented:"prevent",
    grew:"growth",grows:"growth",declined:"decline",declines:"decline"};
  function canonToken(t){return MORPH[t]||t;}
  var CANON_ANTONYMS=(function(){
    var seen={},out=[];
    ANTONYMS.forEach(function(p){
      var a=canonToken(p[0]),b=canonToken(p[1]),k=[a,b].sort().join("/");
      if(a!==b&&!seen[k]){seen[k]=true;out.push([a,b]);}
    });
    return out;
  })();
  /* Same-direction predicate groups: "above the threshold" supports an
     "exceeded" claim and "below" contradicts it even though above/below
     is not the antonym pair of exceed/miss. */
  var UP_WORDS=["rise","increase","higher","above","exceed","growth","profit"];
  var DOWN_WORDS=["fall","decrease","lower","below","miss","decline","loss"];
  var NEGATORS={not:1,no:1,never:1,none:1,neither:1,nor:1,cannot:1,
    fail:1,fails:1,failed:1,failing:1,failure:1,
    deny:1,denies:1,denied:1,denial:1,refute:1,refutes:1,refuted:1,refutation:1,
    debunk:1,debunks:1,debunked:1,untrue:1,incorrect:1,lack:1,lacks:1,lacked:1};
  var DENIAL_FRAMING=/\b(deny|denies|denied|denial|refute|refutes|refuted|debunk|debunks|debunked|false|untrue|incorrect)\b/;
  var REPORTING=/\b(said|says|say|claimed|claims|claim|argued|argues|asserted|asserts|alleged|alleges|wrote|writes)\b/;
  var AMBIGUOUS=/\b(no|not|never|without)\b[^.;]{0,40}\b(evidence|proof|record|confirmation)\b|\bnot (necessarily|proven|confirmed|clear|established)\b|\b(unclear|unknown|uncertain) whether\b/;
  function expandNegations(v){
    return text(v).toLowerCase()
      .replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"')
      .replace(/\bcan't\b/g,"can not").replace(/\bwon't\b/g,"will not")
      .replace(/n't\b/g," not").replace(/\bcannot\b/g,"can not");
  }
  function stripIdiomNegations(s){
    return s.replace(/\bno\.\s*\d+/g," ")
      .replace(/\b(no|without) (doubt|question)\b/g," ")
      .replace(/\bnot (only|just|merely|least|surprisingly)\b/g," ")
      .replace(/\bnever been (higher|lower|greater|stronger|weaker)\b/g,"been $1")
      .replace(/\bno less than\b/g,"at least");
  }
  function rawTokens(s){return s.split(/[^a-z0-9%]+/).filter(function(t){return !!t;});}
  function negatorCount(clause,claimCanon){
    var toks=rawTokens(clause),n=0;
    toks.forEach(function(t,i){
      if(NEGATORS[t])n++;
      else if(t==="false"&&claimCanon.indexOf("true")<0)n++;
      else if(t==="without"){
        /* "without interruption" does not negate the proposition;
           "without revenue growth" does. Count only near claim words. */
        var near=toks.slice(i+1,i+5).map(canonToken);
        if(near.some(function(x){return claimCanon.indexOf(x)>=0;}))n++;
      }
    });
    return n;
  }
  function nonYearNumbers(v){
    return numbers(v).filter(function(x){return !/^(19|20)\d{2}\b/.test(x);});
  }
  function passageDirection(claim,passage){
    var c=text(claim),p=text(passage),ov=overlap(c,p);
    var claimNums=nonYearNumbers(c),passNums=nonYearNumbers(p);
    var sharedNums=claimNums.filter(function(x){return passNums.indexOf(x)>=0;});
    var sharedDates=dates(c).filter(function(x){return dates(p).indexOf(x)>=0;});
    var claimCanon=uniq(tokens(c).map(canonToken));
    var claimSign=(negatorCount(stripIdiomNegations(expandNegations(c)),claimCanon)%2)?-1:1;
    var antonymOf={};
    CANON_ANTONYMS.forEach(function(pair){
      if(claimCanon.indexOf(pair[0])>=0)antonymOf[pair[1]]=pair[0];
      if(claimCanon.indexOf(pair[1])>=0)antonymOf[pair[0]]=pair[1];
    });
    var claimUp=claimCanon.some(function(t){return UP_WORDS.indexOf(t)>=0;});
    var claimDown=claimCanon.some(function(t){return DOWN_WORDS.indexOf(t)>=0;});
    var prepared=stripIdiomNegations(expandNegations(p));
    /* Contrast-number negation scopes to the rejected figure, not the
       proposition: "rose 5%, not 9%" still asserts the 5% rise. Only
       strip when the claim figure itself is present in the passage. */
    if(sharedNums.length)
      prepared=prepared.replace(/\bnot\s+(?:by\s+)?-?\d[\d,.]*\s*(?:%|percent)?/g," ");
    var clauseTexts=prepared.replace(/(\d)\.(\d)/g,"$1\u0001$2")
      .split(/[.;!?]+|\bbut\b|\bhowever\b|\byet\b|\balthough\b|\bwhereas\b|\bwhile\b|\band\b|,/i)
      .map(function(x){return x.replace(/\u0001/g,".").trim();})
      .filter(function(x){return rawTokens(x).length>0;});
    var clauses=clauseTexts.map(function(clause){
      var content=uniq(tokens(clause).map(canonToken));
      var shared=content.filter(function(t){return claimCanon.indexOf(t)>=0;});
      var sharedSubject=shared.filter(function(t){return !/^\d/.test(t);});
      var antonyms=content.filter(function(t){return antonymOf[t];});
      var up=content.some(function(t){return UP_WORDS.indexOf(t)>=0;});
      var down=content.some(function(t){return DOWN_WORDS.indexOf(t)>=0;});
      var sameGroup=(claimUp&&up)||(claimDown&&down);
      var oppositeGroup=(claimUp&&down&&!up)||(claimDown&&up&&!down);
      var predicateShared=shared.some(function(t){
        return UP_WORDS.indexOf(t)>=0||DOWN_WORDS.indexOf(t)>=0||
          CANON_ANTONYMS.some(function(pair){return pair[0]===t||pair[1]===t;});
      });
      var clauseNums=nonYearNumbers(clause);
      var clauseSharedNums=claimNums.filter(function(x){return clauseNums.indexOf(x)>=0;});
      var numericIdentity=sharedSubject.length>=1&&clauseSharedNums.length>0;
      var hasPredicate=predicateShared||antonyms.length>0||sameGroup||oppositeGroup||numericIdentity;
      var relevant=hasPredicate&&(sharedSubject.length>=1||clauseSharedNums.length>0);
      var flip=(antonyms.length>0||oppositeGroup)&&!predicateShared&&!sameGroup;
      var mixedClause=(antonyms.length>0||oppositeGroup)&&(predicateShared||sameGroup);
      var negs=negatorCount(clause,claimCanon);
      var sign=((negs+(flip?1:0))%2)?-1:1;
      var numericConflict=relevant&&claimNums.length>0&&clauseNums.length>0&&clauseSharedNums.length===0;
      var direction=null;
      if(relevant&&mixedClause)direction="mixed";
      /* A different magnitude ("rose 9%" vs claim "rose 5%") does not
         flip the stance direction; it is flagged separately as a
         numeric conflict, discounted and abstain-contributing in
         validateEvidence, rather than stance-quarantined. */
      else if(relevant)direction=(sign===claimSign)?"supporting":"contradicting";
      return {text:clause,content:content,shared:shared,sharedSubject:sharedSubject,
        antonyms:antonyms,negators:negs,relevant:relevant,direction:direction,
        numericConflict:numericConflict,sharedNums:clauseSharedNums,
        ambiguous:AMBIGUOUS.test(clause),
        quoted:clause.indexOf('"')>=0,reporting:REPORTING.test(clause),
        denialFraming:DENIAL_FRAMING.test(clause)};
    });
    /* Elliptical contrast clause ("rose in Europe but fell in Asia",
       "rose but not in Asia") inherits the established subject. */
    clauses.forEach(function(cl,i){
      if(cl.relevant||i===0)return;
      var prior=clauses.slice(0,i).some(function(x){return x.relevant;});
      /* A clause carrying its own unshared figures ("unemployment fell
         to 4%") is about another subject, not an elliptical contrast.
         Denial framing ("that statement is false", "officials denied")
         frames the reported proposition; it is not itself a clause
         asserting the opposite predicate. */
      var ownFigures=nonYearNumbers(cl.text).some(function(x){return claimNums.indexOf(x)<0;});
      if(!prior||cl.content.length>4||ownFigures||cl.denialFraming)return;
      var hasAntonym=cl.antonyms.length>0;
      if(hasAntonym||cl.negators>0){
        cl.relevant=true;cl.inheritedSubject=true;
        var sign=((cl.negators+(hasAntonym?1:0))%2)?-1:1;
        cl.direction=(sign===claimSign)?"supporting":"contradicting";
      }
    });
    var reasons=[];
    var directional=clauses.filter(function(cl){return cl.relevant&&cl.direction;});
    var endorsed=directional.filter(function(cl){return !cl.quoted&&!cl.reporting;});
    var pool=endorsed.length?endorsed:directional;
    /* Denial framing around reported/quoted material flips it:
       '"Revenue rose 5%," officials denied.' An endorsed assertion in
       the passage itself outranks the reported material it rebuts. */
    if(!endorsed.length&&directional.length){
      var framed=clauses.some(function(cl){return !cl.relevant&&cl.denialFraming;});
      if(framed){
        pool=directional.map(function(cl){
          var copy=Object.assign({},cl);
          if(copy.direction==="supporting")copy.direction="contradicting";
          else if(copy.direction==="contradicting")copy.direction="supporting";
          return copy;
        });
        reasons.push("quoted/reported proposition is denied or refuted by the passage framing");
      }
    }
    var signs=uniq(pool.map(function(cl){return cl.direction;}));
    var ambiguous=pool.some(function(cl){return cl.ambiguous;})||
      (!directional.length&&clauses.some(function(cl){return cl.ambiguous&&cl.sharedSubject.length>=1;}));
    var lexical="unclear";
    if(ambiguous){lexical="ambiguous";reasons.push("absence-of-evidence or not-proven phrasing is not directional evidence");}
    else if(signs.length>1||signs[0]==="mixed"){lexical="mixed";reasons.push("passage clauses point in opposite directions");}
    else if(signs.length===1)lexical=signs[0];
    pool.forEach(function(cl){
      if(cl.direction==="contradicting"&&cl.negators%2===1)
        reasons.push("negation flips the overlapping proposition");
      if(cl.direction==="contradicting"&&cl.antonyms.length)
        reasons.push("antonym predicate: "+cl.antonyms.join(", "));
      if(cl.numericConflict)
        reasons.push("passage numbers do not match claim numbers: "+claimNums.join(", ")+" vs "+nonYearNumbers(cl.text).join(", "));
      if(cl.negators>=2&&cl.direction==="supporting")
        reasons.push("double negation cancels: passage asserts the proposition");
    });
    var passageContent=uniq(tokens(p).map(canonToken));
    var sharedContent=passageContent.filter(function(t){return claimCanon.indexOf(t)>=0;});
    var substantive=passageContent.length>=6;
    var irrelevant=!directional.length&&substantive&&sharedContent.length<=1&&
      !sharedNums.length&&!sharedDates.length;
    if(irrelevant&&lexical==="unclear"){
      lexical="irrelevant";
      reasons.push("substantive passage has no detectable overlap with the claim proposition");
    }
    var relevance=(lexical==="irrelevant")?"low":
      ((ov>=0.08||sharedNums.length>0||sharedDates.length>0||directional.length)?"related":"low");
    var numericConflict=pool.some(function(cl){return cl.numericConflict;})&&
      !pool.some(function(cl){return cl.sharedNums&&cl.sharedNums.length;});
    return {overlap:round(ov,3),contradictsClaim:lexical==="contradicting",
      numericConflict:!!numericConflict,
      apparentSupport:lexical==="supporting",lexicalDirection:lexical,
      relevance:relevance,sharedNumbers:uniq(sharedNums),sharedDates:sharedDates,
      reasons:uniq(reasons)};
  }

  function normalizeStance(v){
    var s=text(v).toLowerCase().replace(/[\s_]+/g,"-");
    if(["supporting","support","supports","supported","for","confirming","confirms"].indexOf(s)>=0)return "supporting";
    if(["contradicting","contradict","contradicts","contradicted","against","opposing","opposes","refuting","refutes"].indexOf(s)>=0)return "contradicting";
    if(["mixed","both"].indexOf(s)>=0)return "mixed";
    if(["neutral","context","background"].indexOf(s)>=0)return "neutral";
    return "unknown";
  }
  function canonicalUrl(raw){
    var s=text(raw); if(!s)return {url:"",domain:"",fragment:"",valid:false};
    try{
      var u=new URL(s);
      if(u.protocol!=="http:"&&u.protocol!=="https:")return {url:s,domain:"",fragment:"",valid:false,reason:"only http/https URLs are accepted as source locators"};
      var fragment=u.hash?u.hash.slice(1):"";
      var strippedSensitive=!!(u.username||u.password);
      u.username="";u.password="";
      u.hash="";u.hostname=u.hostname.toLowerCase().replace(/^www\./,"");
      if((u.protocol==="https:"&&u.port==="443")||(u.protocol==="http:"&&u.port==="80"))u.port="";
      var drop=[];u.searchParams.forEach(function(v,k){
        if(/^(utm_|fbclid$|gclid$|mc_cid$|mc_eid$|ref$|source$)/i.test(k))drop.push(k);
        /* A49: widened to the native-browsing sensitive-name set
           (jwt/otp/csrf/pwd/bearer/cookie/passphrase/private-key
           were previously recorded verbatim in the canonical URL). */
        else if(/(token|api[-_]?key|auth|password|passwd|pwd|secret|signature|session|credential|jwt|otp|csrf|bearer|cookie|passphrase|private[-_]?key|access[-_]?key)/i.test(k)){drop.push(k);strippedSensitive=true;}
      });
      drop.forEach(function(k){u.searchParams.delete(k);});
      u.searchParams.sort();
      if(u.pathname.length>1)u.pathname=u.pathname.replace(/\/+$/,"");
      return {url:u.toString(),domain:u.hostname,fragment:fragment,valid:true,strippedSensitive:strippedSensitive};
    }catch(e){return {url:s,domain:"",fragment:"",valid:false,reason:"malformed URL"};}
  }
  function locatorText(raw){
    if(typeof raw==="string"||typeof raw==="number")return text(raw);
    if(!isObj(raw))return "";
    var parts=[];
    ["page","section","paragraph","line","selector","anchor","timestamp","chapter","table","figure"].forEach(function(k){
      if(raw[k]!=null&&text(raw[k]))parts.push(k+" "+text(raw[k]));
    });
    if(raw.start!=null||raw.end!=null)parts.push("chars "+text(raw.start)+"-"+text(raw.end));
    return parts.join(", ");
  }
  function parseTime(s){
    if(!s)return null;
    var t=Date.parse(s);return isNaN(t)?null:t;
  }
  function isIsoLike(s){return /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(text(s));}

  function validateEvidence(raw,claim,options){
    options=isObj(options)?options:{};
    var ev=isObj(raw)?raw:{},issues=[];
    function issue(code,severity,message){issues.push({code:code,severity:severity,message:message});}
    var id=firstText(ev,["id","evidenceId"])||("ev-"+((options.index||0)+1));
    var passage=firstText(ev,["passage","text","quote","excerpt"]);
    var passageType=text(ev.passageType||ev.captureType).toLowerCase();
    var exactAttested=ev.exactPassage===true||ev.exact===true||passageType==="exact"||passageType==="verbatim";
    if(!passage)issue("missing-passage","error","no exact evidence passage supplied");
    else{
      if(passage.length<12||tokens(passage).length<2)issue("passage-too-short","warning","passage is too short to audit stance reliably");
      if(passage.length>20000)issue("passage-very-long","warning","passage exceeds 20000 characters; capture the exact supporting excerpt instead");
      if(ev.exactPassage===false||ev.exact===false||["summary","paraphrase","abstract"].indexOf(passageType)>=0)
        issue("passage-not-exact","error","passage is marked as a summary/paraphrase, not an exact passage");
      else if(!exactAttested)issue("exactness-unattested","warning","exact-passage status is not attested");
      if(claim&&normalize(passage)&&normalize(passage)===normalize(claim))
        issue("passage-equals-claim","warning","passage merely repeats the claim; circular evidence");
    }
    var source=firstText(ev,["source","publisher","organisation","organization","outlet","journal"]);
    var author=firstText(ev,["author","creator","byline"]);
    var title=firstText(ev,["title","headline","documentTitle"]);
    var rawUrl=firstText(ev,["url","sourceUrl","link","href"]);
    if(!rawUrl&&/^https?:\/\//i.test(source)){rawUrl=source;source="";}
    var canon=canonicalUrl(rawUrl);
    if(rawUrl&&!canon.valid)issue("invalid-url","error","source URL is invalid: "+(canon.reason||rawUrl));
    if(canon.strippedSensitive)issue("url-credentials-stripped","warning","credentials/token parameters were stripped from the source URL before recording");
    if(!source&&canon.domain)issue("source-name-missing","warning","source name missing (only URL domain recorded)");
    if(!source&&!canon.domain)issue("source-missing","warning","source/publisher missing");
    if(source&&canon.domain&&/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(source)&&source.toLowerCase().replace(/^www\./,"")!==canon.domain)
      issue("source-domain-mismatch","warning","named source domain does not match URL domain");
    if(!rawUrl)issue("url-missing","warning","source URL missing");

    var retrievedAt=firstText(ev,["retrievedAt","capturedAt","accessedAt","retrieved_at","captureTime"]);
    var publishedAt=firstText(ev,["publishedAt","published","publicationDate"]);
    var now=typeof options.now==="number"?options.now:(options.now?parseTime(options.now):Date.now());
    if(now==null)now=Date.now();
    var retrievedMs=parseTime(retrievedAt),publishedMs=parseTime(publishedAt);
    if(!retrievedAt)issue("retrieved-at-missing","warning","retrievedAt timestamp missing");
    else if(retrievedMs==null)issue("retrieved-at-invalid","error","retrievedAt is not a parseable timestamp");
    else{
      if(!isIsoLike(retrievedAt))issue("retrieved-at-non-iso","warning","retrievedAt should be an ISO timestamp");
      if(retrievedMs>now+5*60*1000)issue("retrieved-at-future","error","retrievedAt is in the future");
    }
    if(publishedAt&&publishedMs==null)issue("published-at-invalid","warning","publishedAt is not a parseable timestamp");
    if(retrievedMs!=null&&publishedMs!=null&&retrievedMs<publishedMs-24*60*60*1000)
      issue("retrieved-before-published","error","retrievedAt predates publishedAt by more than a day");

    var locator=locatorText(ev.locator!=null?ev.locator:(ev.location!=null?ev.location:ev.position));
    if(!locator&&canon.fragment)locator="url-fragment #"+canon.fragment;
    if(!locator&&ev.page!=null)locator="page "+text(ev.page);
    if(!locator)issue("locator-missing","warning","passage locator (page/section/paragraph/anchor) missing");
    if(isObj(ev.locator)&&ev.locator.start!=null&&ev.locator.end!=null&&Number(ev.locator.end)<Number(ev.locator.start))
      issue("locator-range-invalid","error","locator end precedes locator start");

    var computedHash=passage?passageHash(passage):"";
    var suppliedHash=firstText(ev,["passageSha256","sha256","passageHash","hash"]).toLowerCase().replace(/^sha256:/,"");
    var hashVerified=false,hashMismatch=false;
    if(suppliedHash){
      if(/^[0-9a-f]{64}$/.test(suppliedHash)){
        hashVerified=!!computedHash&&suppliedHash===computedHash;
        hashMismatch=!!computedHash&&!hashVerified;
        if(hashMismatch)issue("passage-hash-mismatch","error","supplied passage SHA-256 does not match the exact passage");
      }else issue("passage-hash-malformed","warning","supplied passage hash is not a SHA-256 hex digest; ignored");
    }else if(passage)issue("passage-hash-not-supplied","warning","no supplied passage hash to verify (computed hash recorded)");

    var stance=normalizeStance(ev.stance||ev.direction);
    if(stance==="unknown")issue("stance-unknown","warning","evidence stance is missing or unrecognized; not counted directionally");
    if(stance==="mixed"||stance==="neutral")issue("stance-non-directional","warning","mixed/neutral evidence is recorded but not counted for either side");
    var qualityKey=text(ev.quality||ev.sourceQuality||ev.tier).toLowerCase();
    if(qualityKey&&!QUALITY.hasOwnProperty(qualityKey))issue("quality-unknown","warning","unrecognized evidence quality: "+qualityKey);
    var quality=QUALITY[qualityKey]||QUALITY.unknown;

    var direction=passageDirection(claim||"",passage);
    /* A19 stance quarantine: a directional label the passage itself
       contradicts (or that is mixed, substantively irrelevant, or
       explicitly ambiguous) contributes zero weight and forces
       abstention. It is never merely discounted: a discounted flip
       could still tip a settled result. Short/unclear fragments the
       lexicon cannot audit keep the legacy low-relevance discount. */
    var stanceMismatch=false,stanceQuarantined=false,stanceReasons=[];
    var directionalStance=stance==="supporting"||stance==="contradicting";
    if(claim&&passage&&directionalStance){
      var lexical=direction.lexicalDirection;
      if(lexical==="mixed"||(stance==="supporting"&&lexical==="contradicting")||
         (stance==="contradicting"&&lexical==="supporting")){
        stanceMismatch=true;stanceQuarantined=true;
        stanceReasons=direction.reasons.length?direction.reasons.slice():
          ["passage closely matches the claim with compatible negation/numbers"];
        issue("stance-passage-contradiction","warning",
          (stance==="supporting"
            ?"labelled supporting but passage appears to contradict the claim: "
            :"labelled contradicting but passage appears to support the claim: ")+
          stanceReasons.join("; ")+" — stance-quarantined, zero weight");
      }else if(lexical==="irrelevant"){
        stanceQuarantined=true;stanceReasons=direction.reasons.slice();
        issue("stance-passage-irrelevant","warning",
          "labelled "+stance+" but passage is substantively irrelevant to the claim — stance-quarantined, zero weight");
      }else if(lexical==="ambiguous"){
        stanceQuarantined=true;stanceReasons=direction.reasons.slice();
        issue("stance-passage-ambiguous","warning",
          "labelled "+stance+" but passage phrasing is absence-of-evidence/not-proven, not directional — stance-quarantined, zero weight");
      }else if(direction.numericConflict){
        /* Same direction, different magnitude: not a stance flip, so
           not quarantined — but discounted and abstain-contributing
           until the quantity discrepancy is resolved. */
        stanceMismatch=true;stanceReasons=direction.reasons.slice();
        issue("stance-numeric-conflict","warning",
          "passage direction matches its "+stance+" label but its numbers conflict with the claim: "+
          stanceReasons.join("; "));
      }
    }
    var circular=issues.some(function(i){return i.code==="passage-equals-claim";});
    var lowRelevance=!!(claim&&passage&&directionalStance&&direction.relevance==="low"&&!stanceQuarantined);
    if(lowRelevance)issue("passage-low-relevance","warning","passage has little detectable overlap with the claim; relevance needs human confirmation");

    var completeness=0;
    if(passage)completeness+=20;
    if(exactAttested||hashVerified)completeness+=10;
    if(source)completeness+=20;else if(canon.domain)completeness+=8;
    if(retrievedAt&&retrievedMs!=null&&retrievedMs<=now+5*60*1000)completeness+=15;
    if(locator)completeness+=15;
    if(canon.valid)completeness+=10;
    if(hashVerified)completeness+=10;
    var hasError=issues.some(function(i){return i.severity==="error";});
    var status=hasError?"invalid":(completeness>=85&&!stanceQuarantined&&!stanceMismatch?"complete":"incomplete");
    var provenanceFactor=hasError?0:round(0.35+0.65*(completeness/100),4);
    var stanceFactor=stanceQuarantined?0:(stanceMismatch?0.2:(circular?0.5:(lowRelevance?0.7:1)));
    var directional=directionalStance;
    return {
      id:id,index:options.index||0,passage:passage,stance:stance,quality:qualityKey||"unknown",
      qualityWeight:quality,source:source,author:author,title:title,
      url:canon.valid?canon.url:"",canonicalUrl:canon.valid?canon.url:"",domain:canon.domain,
      retrievedAt:retrievedAt||null,publishedAt:publishedAt||null,locator:locator||null,
      exactPassage:exactAttested,passageSha256:computedHash||null,
      suppliedPassageSha256:suppliedHash||null,hashVerified:hashVerified,hashMismatch:hashMismatch,
      rootId:firstText(ev,["rootId","originId","independentRootId","root"]),
      derivedFrom:firstText(ev,["derivedFrom","syndicatedFrom","copiedFrom","republishedFrom","parentId"]),
      datasetId:firstText(ev,["datasetId","wireId","pressReleaseId","sourceDocumentId","documentId"]),
      organisation:firstText(ev,["organisation","organization","publisher","source"]),
      provenanceCompleteness:completeness,provenanceFactor:provenanceFactor,
      stanceFactor:stanceFactor,stanceMismatch:stanceMismatch,
      stanceQuarantined:stanceQuarantined,stanceReasons:stanceReasons,
      direction:direction,effectiveWeight:directional?round(quality*provenanceFactor*stanceFactor,4):0,
      status:status,quarantined:hasError,issues:issues,
      normalizedPassage:normalize(passage),passageTokens:uniq(tokens(passage))
    };
  }

  function assess(input,options){
    input=isObj(input)?input:{};options=isObj(options)?options:(isObj(input.options)?input.options:{});
    var claim=text(input.claim),rawEv=Array.isArray(input.evidence)?input.evidence:[];
    var warnings=[],warningDetails=[];
    function warn(code,message,evidenceId){
      warnings.push(message);
      warningDetails.push({code:code,message:message,evidenceId:evidenceId||null});
    }
    var records=rawEv.map(function(e,i){return validateEvidence(e,claim,Object.assign({},options,{index:i}));});
    /* Duplicate ids make derivation references ambiguous: keep the first
       as the reference target, rename later copies in the audit only. */
    var seenIds={},byId={};
    records.forEach(function(r){
      if(seenIds[r.id]){
        var original=r.id,n=2;while(seenIds[original+"#"+n])n++;
        r.id=original+"#"+n;r.originalId=original;
        r.issues.push({code:"duplicate-evidence-id",severity:"warning",message:"duplicate evidence id renamed in audit: "+original+" -> "+r.id});
      }
      seenIds[r.id]=true;if(!byId[r.originalId||r.id])byId[r.originalId||r.id]=r;
    });
    records.forEach(function(r){
      r.issues.forEach(function(i){warn(i.code,r.id+": "+i.message,r.id);});
      if(r.derivedFrom&&!byId[r.derivedFrom])warn("derived-from-unresolved",r.id+": derivedFrom target not in evidence set: "+r.derivedFrom,r.id);
    });
    /* Derivation cycles cannot establish a root. */
    records.forEach(function(r){
      var seen=new Set(),cur=r;
      while(cur&&cur.derivedFrom&&byId[cur.derivedFrom]){
        if(seen.has(cur.id)){warn("derivation-cycle","derivation cycle detected at "+cur.id,cur.id);break;}
        seen.add(cur.id);cur=byId[cur.derivedFrom];
      }
    });

    var usable=records.filter(function(r){return !r.quarantined;});
    var parent={};usable.forEach(function(r){parent[r.id]=r.id;});
    function find(x){while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x];}return x;}
    var groupReasons={};
    function union(a,b,reason){
      if(!parent.hasOwnProperty(a)||!parent.hasOwnProperty(b)||a===b)return;
      var ra=find(a),rb=find(b);
      if(ra!==rb)parent[rb]=ra;
      var key=[a,b].sort().join("|");
      groupReasons[key]=uniq((groupReasons[key]||[]).concat([reason]));
    }
    function collapseBy(keyFn,reason){
      var first={};
      usable.forEach(function(r){
        var k=keyFn(r);if(!k)return;
        if(first[k])union(first[k],r.id,reason+": "+k);else first[k]=r.id;
      });
    }
    collapseBy(function(r){return r.rootId?"root:"+normalize(r.rootId):"";},"shared declared root");
    collapseBy(function(r){return r.datasetId?"dataset:"+normalize(r.datasetId):"";},"shared dataset/wire/document");
    collapseBy(function(r){return r.canonicalUrl?"url:"+r.canonicalUrl:"";},"same canonical source URL");
    collapseBy(function(r){return r.passageSha256?"hash:"+r.passageSha256:"";},"identical exact passage hash");
    collapseBy(function(r){return r.normalizedPassage?"text:"+r.normalizedPassage:"";},"duplicate normalized passage text");
    collapseBy(function(r){return r.source&&r.locator?"locator:"+normalize(r.source)+"|"+normalize(r.locator):"";},"same source and locator");
    collapseBy(function(r){return r.author&&r.title?"work:"+normalize(r.author)+"|"+normalize(r.title):"";},"same author and title");
    usable.forEach(function(r){
      if(r.derivedFrom&&byId[r.derivedFrom]&&!byId[r.derivedFrom].quarantined)union(r.id,byId[r.derivedFrom].id,"declared derivation/syndication");
      else if(r.derivedFrom)collapseBy(function(x){return x.derivedFrom===r.derivedFrom?"derived:"+r.derivedFrom:"";},"shared declared derivation target");
    });
    /* Near-duplicate passages collapse only when numbers, dates and
       negation also agree; a syndicated copy with altered numbers is a
       contradiction to surface, not a copy to hide. */
    if(usable.length<=250){
      for(var i=0;i<usable.length;i++)for(var j=i+1;j<usable.length;j++){
        var A=usable[i],B=usable[j];
        if(find(A.id)===find(B.id))continue;
        var setA=new Set(A.passageTokens),setB=new Set(B.passageTokens);
        if(Math.min(setA.size,setB.size)<5)continue;
        var shared=0;setA.forEach(function(t){if(setB.has(t))shared++;});
        var containment=shared/Math.min(setA.size,setB.size),jaccard=shared/(setA.size+setB.size-shared);
        if(containment>=0.9&&jaccard>=0.72){
          var sameNums=numbers(A.passage).join("|")===numbers(B.passage).join("|");
          var sameDates=dates(A.passage).join("|")===dates(B.passage).join("|");
          var sameNeg=NEG.test(A.passage)===NEG.test(B.passage);
          if(sameNums&&sameDates&&sameNeg)union(A.id,B.id,"near-duplicate passage text");
          else warn("near-duplicate-conflict","near-duplicate passages differ in numbers/dates/negation and were not collapsed: "+A.id+" / "+B.id,A.id);
        }
      }
    }else warn("near-duplicate-check-skipped","near-duplicate pairwise check skipped above 250 usable evidence records");

    var groupsByRoot={};
    usable.forEach(function(r){var rootKey=find(r.id);(groupsByRoot[rootKey]=groupsByRoot[rootKey]||[]).push(r);});
    var groups=Object.keys(groupsByRoot).map(function(rootKey,gi){
      var members=groupsByRoot[rootKey];
      var directional=members.filter(function(r){return r.stance==="supporting"||r.stance==="contradicting";});
      var stances=uniq(directional.map(function(r){return r.stance;}));
      var conflicted=stances.length>1;
      /* Stance-quarantined members stay in the group for conflict
         detection but can never be its counted representative. */
      var countable=directional.filter(function(r){return !r.stanceQuarantined;});
      var representative=countable.slice().sort(function(a,b){return b.effectiveWeight-a.effectiveWeight;})[0]||
        directional[0]||members[0];
      var reasons=[];
      Object.keys(groupReasons).forEach(function(k){
        var pair=k.split("|");
        if(members.some(function(m){return m.id===pair[0];})&&members.some(function(m){return m.id===pair[1];}))reasons=reasons.concat(groupReasons[k]);
      });
      var group={groupId:"root-"+(gi+1),rootKey:rootKey,memberIds:members.map(function(r){return r.id;}),
        stance:conflicted?"conflicted":(stances[0]||"non-directional"),conflicted:conflicted,
        counted:!conflicted&&countable.length>0&&representative.effectiveWeight>0,
        stanceQuarantinedMemberIds:members.filter(function(r){return r.stanceQuarantined;})
          .map(function(r){return r.id;}),
        representativeId:representative.id,
        weight:(!conflicted&&countable.length)?representative.effectiveWeight:0,
        provenanceCompleteness:representative.provenanceCompleteness,
        collapseReasons:uniq(reasons),
        sources:uniq(members.map(function(r){return r.source||r.domain;}).filter(Boolean))};
      members.forEach(function(r){r.groupId=group.groupId;r.counted=group.counted&&r.id===representative.id;});
      if(conflicted)warn("root-stance-conflict","same independent root carries conflicting stances and contributes to neither side: "+group.memberIds.join(", "));
      if(members.length>1)warn("copies-collapsed",members.length+" evidence records collapsed to one independent root ("+group.memberIds.join(", ")+")"+(group.collapseReasons.length?": "+group.collapseReasons.join("; "):""));
      return group;
    });
    records.forEach(function(r){if(r.quarantined){r.groupId=null;r.counted=false;}});

    var countedGroups=groups.filter(function(g){return g.counted;});
    var support=0,contra=0,supportRoots=new Set(),contraRoots=new Set();
    countedGroups.forEach(function(g){
      if(g.stance==="supporting"){support+=g.weight;supportRoots.add(g.groupId);}
      if(g.stance==="contradicting"){contra+=g.weight;contraRoots.add(g.groupId);}
    });
    /* Dependence between supposedly separate roots: shared publisher,
       author or domain does not fully collapse distinct reporting, but
       it lowers independence confidence and is named. */
    var dependentPairs=[];
    for(var a=0;a<countedGroups.length;a++)for(var b=a+1;b<countedGroups.length;b++){
      var ga=countedGroups[a],gb=countedGroups[b];
      var ma=usable.filter(function(r){return r.id===ga.representativeId;})[0];
      var mb=usable.filter(function(r){return r.id===gb.representativeId;})[0];
      var shared=[];
      [["source",ma.source,mb.source],["author",ma.author,mb.author],["domain",ma.domain,mb.domain],["organisation",ma.organisation,mb.organisation]].forEach(function(x){
        if(x[1]&&x[2]&&normalize(x[1])===normalize(x[2]))shared.push(x[0]+"="+x[1]);
      });
      if(shared.length){
        dependentPairs.push({groups:[ga.groupId,gb.groupId],shared:uniq(shared)});
        warn("possible-dependence","counted roots may not be fully independent ("+ga.groupId+" / "+gb.groupId+"): shared "+uniq(shared).join(", "));
      }
    }
    var independentRoots=countedGroups.length;
    var avgProvenance=countedGroups.length?countedGroups.reduce(function(s,g){return s+g.provenanceCompleteness;},0)/countedGroups.length:0;
    var explicitCoverage=countedGroups.length?countedGroups.filter(function(g){
      var r=usable.filter(function(x){return x.id===g.representativeId;})[0];
      return !!(r.rootId||r.derivedFrom||r.datasetId||r.canonicalUrl||r.source);
    }).length/countedGroups.length:0;
    var maxPairs=independentRoots*(independentRoots-1)/2;
    var separation=maxPairs?1-dependentPairs.length/maxPairs:1;
    var duplicateRatio=usable.length?Math.max(0,usable.length-groups.length)/usable.length:0;
    var conflictedGroups=groups.filter(function(g){return g.conflicted;}).length;
    var stanceConflicts=records.filter(function(r){return r.stanceMismatch;});
    var stanceQuarantinedRecords=records.filter(function(r){return r.stanceQuarantined;});
    var independenceRaw=independentRoots?(
      Math.min(1,independentRoots/3)*0.35+(avgProvenance/100)*0.35+explicitCoverage*0.10+separation*0.20
      -duplicateRatio*0.10-conflictedGroups*0.10-Math.min(0.15,stanceConflicts.length*0.05)):0;
    var rootCap=independentRoots===0?0:(independentRoots===1?0.45:(independentRoots===2?0.8:1));
    var independenceConfidence=round(clamp(Math.min(independenceRaw,rootCap),0,1),4);
    if(independentRoots===1)warn("single-independent-root","only one independent root is counted; corroboration is not established");
    if(countedGroups.length&&avgProvenance<85)warn("provenance-incomplete","counted evidence provenance is incomplete (average completeness "+Math.round(avgProvenance)+"/100)");
    if(dependentPairs.length)warn("independence-reduced","independence confidence reduced by shared source/author/domain between counted roots");

    var total=support+contra;
    var probability=total?clamp(support/total,0.02,0.98):0.5;
    var conflict=total?1-Math.abs(support-contra)/total:1;
    /* Uncertainty widens with few roots, conflict, weak provenance and
       weak independence; copied evidence never narrows it. */
    var width=total?Math.min(.48,.08+.30/Math.sqrt(Math.max(1,independentRoots))+.14*conflict
      +.12*(1-independenceConfidence)+.08*(1-avgProvenance/100)
      +(stanceQuarantinedRecords.length?.06:0)+(conflictedGroups?.06:0)):.48;
    var state="insufficient-evidence";
    if(!rawEv.length)state="not-investigated";
    else if(supportRoots.size&&contraRoots.size&&conflict>=.45)state="contested";
    else if(supportRoots.size>=1&&probability>=.68)state="supported";
    else if(contraRoots.size>=1&&probability<=.32)state="contradicted";
    var abstainReasons=[];
    if(state==="insufficient-evidence"||state==="not-investigated"||state==="contested")abstainReasons.push(state);
    if(stanceConflicts.length)abstainReasons.push("unresolved stance/passage contradiction");
    if(stanceQuarantinedRecords.length)abstainReasons.push(
      "stance-quarantined evidence excluded from weights: "+
      stanceQuarantinedRecords.map(function(r){return r.id;}).join(", "));
    if(conflictedGroups)abstainReasons.push("conflicted independent root");
    if(countedGroups.length&&avgProvenance<50)abstainReasons.push("provenance completeness below 50/100");
    if(countedGroups.length&&independenceConfidence<0.35)abstainReasons.push("independence confidence below 0.35");
    var cls=classify(claim);
    /* Atom-evidence mapping: evidence must cover each material atom.
       Coverage is lexical overlap with counted roots only; an uncovered
       atom is an explicit unknown, never silently carried by the whole. */
    var atomCoverage=cls.atoms.map(function(atom){
      var covering=countedGroups.filter(function(g){
        var rep=usable.filter(function(x){return x.id===g.representativeId;})[0];
        return rep&&rep.direction.relevance!=="low"&&overlap(atom.text,rep.passage)>=0.35;
      });
      return {atomId:atom.id,text:atom.text,
        supportingRoots:covering.filter(function(g){return g.stance==="supporting";}).map(function(g){return g.groupId;}),
        contradictingRoots:covering.filter(function(g){return g.stance==="contradicting";}).map(function(g){return g.groupId;}),
        covered:covering.length>0};
    });
    var uncoveredAtoms=atomCoverage.filter(function(a){return !a.covered;});
    if(uncoveredAtoms.length&&countedGroups.length){
      abstainReasons.push("uncovered claim atom: "+uncoveredAtoms.map(function(a){return a.atomId;}).join(", "));
      warn("uncovered-atom","evidence does not cover atom(s): "+uncoveredAtoms.map(function(a){return a.text;}).join(" | "));
    }
    if(independentRoots===1)abstainReasons.push("single independent root: corroboration not established");
    var missing=[];
    if(!supportRoots.size)missing.push("supporting primary evidence");
    if(!contraRoots.size)missing.push("counter-evidence search");
    if(independentRoots<2)missing.push("second independent root");
    if(records.some(function(r){return !r.source&&!r.domain;}))missing.push("named source for every passage");
    if(records.some(function(r){return !r.retrievedAt;}))missing.push("retrievedAt timestamp for every passage");
    if(records.some(function(r){return !r.locator;}))missing.push("passage locator (page/section/paragraph/anchor)");
    if(records.some(function(r){return r.passage&&!r.hashVerified;}))missing.push("verified passage SHA-256");
    if(stanceConflicts.length)missing.push("resolve stance/passage contradictions");
    if(stanceQuarantinedRecords.length)missing.push("human resolution of stance-quarantined evidence labels");
    if(conflictedGroups)missing.push("resolve conflicting stances within a root");
    var abstain=abstainReasons.length>0;
    return {version:VERSION,claim:claim,classification:cls,state:state,
      /* Uncalibrated evidence balance, not a calibrated probability.
         When abstaining there is no headline number to quote. */
      probability:round(probability,4),probabilityKind:"uncalibrated-evidence-balance",
      headlineProbability:abstain?null:round(probability,4),interval:[round(clamp(probability-width,0,1),4),round(clamp(probability+width,0,1),4)],
      supportWeight:round(support,3),contradictionWeight:round(contra,3),
      independentRoots:independentRoots,totalGroups:groups.length,rawEvidence:rawEv.length,
      usableEvidence:usable.length,quarantinedEvidence:records.length-usable.length,
      stanceQuarantinedEvidence:stanceQuarantinedRecords.length,
      copiesCollapsed:Math.max(0,usable.length-groups.length),
      independenceConfidence:independenceConfidence,
      independence:{confidence:independenceConfidence,rootCap:rootCap,
        components:{rootCount:round(Math.min(1,independentRoots/3),4),provenance:round(avgProvenance/100,4),
          explicitRootMetadata:round(explicitCoverage,4),separation:round(separation,4),duplicateRatio:round(duplicateRatio,4)},
        dependentPairs:dependentPairs},
      provenance:{averageCompleteness:round(avgProvenance,1),
        complete:records.filter(function(r){return r.status==="complete";}).length,
        incomplete:records.filter(function(r){return r.status==="incomplete";}).length,
        invalid:records.filter(function(r){return r.status==="invalid";}).length,
        hashVerified:records.filter(function(r){return r.hashVerified;}).length,
        hashMismatches:records.filter(function(r){return r.hashMismatch;}).length},
      atomCoverage:atomCoverage,uncoveredAtoms:uncoveredAtoms.map(function(a){return a.atomId;}),
      stanceConflictCount:stanceConflicts.length,
      stanceConflicts:stanceConflicts.map(function(r){return {id:r.id,stance:r.stance,reasons:r.stanceReasons};}),
      stanceQuarantine:stanceQuarantinedRecords.map(function(r){
        return {id:r.id,stance:r.stance,lexicalDirection:r.direction.lexicalDirection,reasons:r.stanceReasons};
      }),
      conflictedRoots:conflictedGroups,
      evidenceGroups:groups,
      evidenceAudit:records.map(function(r){
        return {id:r.id,originalId:r.originalId||null,groupId:r.groupId||null,counted:!!r.counted,
          stance:r.stance,quality:r.quality,status:r.status,quarantined:r.quarantined,
          source:r.source||null,author:r.author||null,url:r.url||null,domain:r.domain||null,
          retrievedAt:r.retrievedAt,locator:r.locator,exactPassage:r.exactPassage,
          passageSha256:r.passageSha256,hashVerified:r.hashVerified,
          provenanceCompleteness:r.provenanceCompleteness,effectiveWeight:r.effectiveWeight,
          stanceMismatch:r.stanceMismatch,stanceQuarantined:r.stanceQuarantined,
          stanceReasons:r.stanceReasons,direction:r.direction,issues:r.issues};
      }),
      abstain:abstain,abstainReasons:uniq(abstainReasons),
      warnings:uniq(warnings),warningDetails:warningDetails,
      missingEvidence:uniq(missing.concat(cls.missing)),
      nextChecks:researchPlan(claim).checks};
  }
  function researchPlan(claim){
    var c=text(claim), cls=classify(c);
    return {claim:c,atoms:cls.atoms,checks:[
      {role:"primary",question:"What primary record, dataset, document or measurement directly settles this?",query:c+" primary source data document"},
      {role:"support",question:"What independent evidence supports each atom?",query:c+" evidence confirmed"},
      {role:"counter",question:"What is the strongest evidence against it?",query:c+" false debunked contradiction criticism"},
      {role:"independence",question:"Do apparently separate reports share one wire, dataset, author, publisher or press release? Record root/derivation, exact passage, source, retrievedAt, locator and passage hash for each.",query:c+" original report syndicated"},
      {role:"resolution",question:"What observable result, by what date, would count as true or false?",query:c+" deadline result outcome"}],
      resolutionCriteria:cls.resolutionReady?"Use the stated quantity/date; record exact passage, source, retrieval time, locator and passage hash before outcome is known.":"Not resolution-ready: add an observable outcome and date before locking a prediction."};
  }
  function auc(cases){
    var pos=cases.filter(function(c){return c.label===1;}),neg=cases.filter(function(c){return c.label===0;});
    if(!pos.length||!neg.length)return null; var wins=0;
    pos.forEach(function(p){neg.forEach(function(n){wins+=p.p>n.p?1:p.p===n.p?.5:0;});});
    return wins/(pos.length*neg.length);
  }
  function benchmark(cases){
    var rows=(cases||[]).map(function(c){var a=assess(c);return {label:c.label?1:0,p:a.probability,abstain:a.abstain,state:a.state};});
    function metrics(getP){if(!rows.length)return {accuracy:null,brier:null};
      var b=rows.reduce(function(s,r){var p=getP(r);return s+Math.pow(p-r.label,2);},0)/rows.length;
      var acc=rows.filter(function(r){return (getP(r)>=.5?1:0)===r.label;}).length/rows.length;
      return {accuracy:Number(acc.toFixed(4)),brier:Number(b.toFixed(4))};}
    var sham=rows.map(function(r,i){return {label:r.label,p:((i*2654435761)>>>0)%1000/1000};});
    return {n:rows.length,engine:Object.assign(metrics(function(r){return r.p;}),{auc:auc(rows)==null?null:Number(auc(rows).toFixed(4)),coverage:rows.length?Number((rows.filter(function(r){return !r.abstain;}).length/rows.length).toFixed(4)):null}),
      fixedBaseRate:metrics(function(){return .5;}),sham:rows.length?{accuracy:Number((sham.filter(function(r){return (r.p>=.5?1:0)===r.label;}).length/rows.length).toFixed(4)),brier:Number((sham.reduce(function(s,r){return s+Math.pow(r.p-r.label,2);},0)/rows.length).toFixed(4))}:{accuracy:null,brier:null},
      interpretation:"Benchmark of evidence aggregation on supplied cases only. It does not prove real-world claim accuracy or superiority over other AI systems."};
  }
  function syntheticEvidence(id,passage,stance,quality,source,url,locator){
    return {id:id,passage:passage,exactPassage:true,stance:stance,quality:quality,source:source,
      url:url,retrievedAt:"2026-12-26T12:00:00Z",locator:locator,passageSha256:passageHash(passage)};
  }
  function syntheticCases(){
    var out=[]; for(var i=0;i<20;i++){
      out.push({label:1,claim:"Measured value exceeded "+(10+i)+" units in 2026",evidence:[
        syntheticEvidence("p"+i,"Primary dataset records measured value above the stated threshold","supporting","primary","Synthetic Primary Dataset","https://primary.example.test/dataset-"+i,"table 1, row 1"),
        syntheticEvidence("r"+i,"Independent report confirms the measured value exceeded the threshold","supporting","reporting","Synthetic Independent Report","https://report.example.test/story-"+i,"paragraph 2")]});
      out.push({label:0,claim:"Measured value exceeded "+(30+i)+" units in 2026",evidence:[
        syntheticEvidence("p"+i,"Primary dataset records measured value below the stated threshold","contradicting","primary","Synthetic Primary Dataset","https://primary.example.test/dataset-"+i,"table 1, row 1"),
        syntheticEvidence("r"+i,"Independent report confirms the measured value stayed below the threshold","contradicting","reporting","Synthetic Independent Report","https://report.example.test/story-"+i,"paragraph 2")]});
    } return out;
  }
  var api={VERSION:VERSION,classify:classify,decompose:decompose,contradiction:contradiction,
    passageDirection:passageDirection,validateEvidence:validateEvidence,assess:assess,
    researchPlan:researchPlan,benchmark:benchmark,syntheticCases:syntheticCases,
    passageHash:passageHash,sha256Hex:sha256Hex,canonicalUrl:canonicalUrl};
  root.ApexCompetitiveEngine=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
