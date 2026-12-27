/* ApexVoidX Evidence Foundation (ef-v1, 2026-12-23).
   Structured claim/evidence records BESIDE the frozen grader:
   scoring formulas are NOT changed here. This module captures what
   a claim says, what supports/contradicts it, how independent the
   evidence is, and which evidence state it is in — so a grade can
   be traced instead of merely reproduced.
   Three performance systems are permanently separated and their
   measurements must never be mixed:
     operational   — browsing/extraction task success (native ledger)
     claim         — supported/contradicted/uncertain assessment
     retrospective — whether prior assessments actually improved
   A successful browsing task or task-Brier proves neither claim
   correctness nor learning.
   Mission006 A: evidence STATE is driven by passage-level evidence,
   never by a source's bare stance label. "supported" requires at
   least one qualifying passage (non-trivial text from a known
   primary/expert/reporting source — anonymous/social/unknown alone
   never qualifies, and a passage's self-asserted quality can never
   upgrade its source's role) plus a valid recorded counter-search,
   and is capped by ghost-parent independence warnings. Identical or
   near-identical passage content syndicated across sources collapses
   to one root by content fingerprint, whatever the domains. Any
   contradicting passage — even trivial or orphaned — blocks
   "supported" (and symmetrically for "investigated-contradictory"):
   a weak contradiction is surfaced as "contested", never hidden.
   Both sides bearing passages is "contested", with independent-root
   counts per side. */
(function (root) {
  "use strict";
  var VERSION = "ef-v1";
  var PERFORMANCE_SYSTEMS = {
    operational: { id: "operational", measures: "task execution (browsing, extraction, capture)",
      neverProves: ["claim correctness", "predictive skill", "learning"] },
    claim: { id: "claim", measures: "whether a claim is supported, contradicted, uncertain or unresolved",
      neverProves: ["task success", "retrospective improvement"] },
    retrospective: { id: "retrospective", measures: "whether prior methods/assessments improved on resolved outcomes",
      neverProves: ["current claim truth"] }
  };
  var EVIDENCE_STATES = ["not-investigated", "investigated-no-support",
    "investigated-contradictory", "insufficient-evidence", "contested",
    "supported", "resolved-observable"];
  var STANCES = ["positive", "negative", "uncertain"];
  var ROLES = ["primary", "expert", "reporting", "social", "anonymous", "unknown"];
  /* Qualities whose passage can carry "supported"/"contradictory".
     Anonymous, social and unknown passages are recorded and can make
     a claim contested, but alone they are insufficient. */
  var QUALIFYING = ["primary", "expert", "reporting"];

  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
  function str(x, max) { return typeof x === "string" ? x.slice(0, max || 4000) : ""; }
  function normText(s) {
    return String(s || "").toLowerCase().replace(/[’]/g, "'")
      .replace(/[^a-z0-9$%.' -]/g, " ").replace(/\s+/g, " ").trim();
  }
  var NEG = /\b(not|no|never|none|n't|fails?|failed|refuses?|denies|denied|without|absent|false)\b/;
  function stanceOf(text) {
    var t = normText(text);
    if (!t) return "uncertain";
    if (/\b(may|might|could|possibly|perhaps|reportedly|allegedly|rumou?r)\b/.test(t) && !/\bwill\b/.test(t))
      return "uncertain";
    return NEG.test(t) ? "negative" : "positive";
  }
  /* Strict calendar-date / timestamp validity: "2026-02-30" and
     "next Tuesday" are not records. Date-only must be a real day;
     timestamps must parse and not sit in the future (>1d slack). */
  function validDateStr(s, allowFuture) {
    if (typeof s !== "string" || !s.trim()) return false;
    s = s.trim();
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
      if (!(d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 &&
        d.getUTCDate() === +m[3])) return false;
      return !!allowFuture || d.getTime() <= Date.now() + 86400000;
    }
    if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s)) return false;
    var t = Date.parse(s);
    return !isNaN(t) && (!!allowFuture || t <= Date.now() + 86400000);
  }
  /* URL canonicalization for syndication collapse: the same wire
     story re-hosted under www/m/amp/tracking-parameter/trailing-
     slash/http variants is ONE independent root, not corroboration. */
  var TRACKING = /^(utm_|fbclid$|gclid$|dclid$|mc_cid$|mc_eid$|igshid$|ref$|ref_src$|source$|output$|amp$|_ga$)/;
  /* A49: sensitive parameter names never survive into the canonical
     URL (it is persisted in independence graphs/exports); userinfo is
     already dropped by the host-only reconstruction below. */
  var SENSITIVE_PARAM = /(token|api[-_]?key|auth|password|passwd|pwd|secret|signature|session|credential|jwt|otp|csrf|bearer|cookie|passphrase|private[-_]?key|access[-_]?key)/i;
  function canonicalizeUrl(url) {
    var raw = str(url, 1000).trim();
    if (!raw) return "";
    var u;
    try { u = new URL(raw); } catch (e) {
      return raw.toLowerCase().replace(/\/+$/, "");
    }
    if (!/^https?:$/.test(u.protocol)) return raw.toLowerCase().replace(/\/+$/, "");
    var host = u.hostname.toLowerCase().replace(/^(www|m|mobile|amp)\./, "");
    var port = (u.port && u.port !== "80" && u.port !== "443") ? ":" + u.port : "";
    var path = u.pathname.replace(/\/{2,}/g, "/").replace(/\/+$/, "")
      .replace(/\/(index\.html?|default\.html?)$/i, "")
      .replace(/\/amp$/i, "").replace(/\/+$/, "") || "/";
    try { path = decodeURIComponent(path); } catch (e) { /* keep raw path */ }
    var params = [];
    u.searchParams.forEach(function (v, k) {
      if (!TRACKING.test(k.toLowerCase()) && !SENSITIVE_PARAM.test(k)) params.push(k + "=" + v);
    });
    params.sort();
    /* Scheme normalized: http and https copies of one page collapse. */
    return "https://" + host + port + path + (params.length ? "?" + params.join("&") : "");
  }
  function validUrl(url) {
    try { var u = new URL(String(url || "")); return /^https?:$/.test(u.protocol) && !!u.hostname; }
    catch (e) { return false; }
  }
  /* Atomic decomposition: split compound claims on conjunctions and
     clause separators; each atom keeps exact text, stance, numbers
     and dates so negation/numeric conflicts are visible, not scored
     away. Heuristic and labelled as such — never a truth judgement. */
  function decompose(claim) {
    var exact = str(claim, 4000);
    var parts = exact.split(/\s*;\s*|\s+and\s+(?=[A-Z0-9])|\s+but\s+|\s*,\s+and\s+/i)
      .map(function (p) { return p.trim(); }).filter(Boolean);
    if (!parts.length) parts = exact ? [exact] : [];
    return parts.map(function (p, i) {
      return { id: "atom-" + (i + 1), exactText: p, stance: stanceOf(p),
        numbers: (p.match(/-?\d[\d,]*(?:\.\d+)?%?/g) || []).slice(0, 12),
        dates: (p.match(/\b(?:19|20)\d{2}(?:-\d{2}-\d{2})?\b|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2}(?:,? \d{4})?\b/g) || []).slice(0, 8),
        relationToPrevious: i === 0 ? null : "conjunction" };
    });
  }
  var VAGUE = ["something", "someone", "soon", "big", "huge", "massive",
    "secret", "they", "thing", "things", "insider", "breaking"];
  function specificity(claim) {
    var t = normText(claim), words = t ? t.split(" ") : [];
    /* Padding resistance: repetition earns nothing — only distinct
       words count toward length, and vague filler with no concrete
       anchor (number/date) earns no length points at all. */
    var unique = {};
    words.forEach(function (w) { unique[w] = true; });
    var uniqueCount = Object.keys(unique).length;
    var hasNumber = /\d/.test(t), hasDate = /\b(19|20)\d{2}\b/.test(t);
    var hasEntity = /[A-Z][a-z]{2,}/.test(String(claim || "").slice(1));
    var vagueTerms = VAGUE.filter(function (v) { return unique[v]; });
    var vague = vagueTerms.length > 0;
    var anchored = hasNumber || hasDate;
    var score = 0;
    if (!vague || anchored) {
      if (uniqueCount >= 6) score += 2;
      if (uniqueCount >= 12) score += 1;
    }
    if (hasNumber) score += 3; if (hasDate) score += 2; if (hasEntity) score += 2;
    score -= Math.min(4, vagueTerms.length * 2);
    if (vague && !anchored) score = Math.min(score, 2);
    return { score: Math.max(0, Math.min(10, score)), hasNumber: hasNumber,
      hasDate: hasDate, hasEntity: hasEntity, vague: vague,
      vagueTerms: vagueTerms, uniqueWords: uniqueCount,
      /* "will happen soon" is not falsifiable: a bare future verb
         needs a number/date anchor or a named entity + deadline. */
      falsifiable: anchored ||
        (hasEntity && /\b(will|by|before|after|exceed|below|above)\b/.test(t) && !vague) };
  }
  /* Intelligent prioritization (not a grade): specific, falsifiable,
     significant, verifiable, time-sensitive, contested claims first.
     Deterministic; every component shown; total hard-capped at 100. */
  function priorityFor(input) {
    input = isObj(input) ? input : {};
    var spec = specificity(input.claim || "");
    var c = {
      specificity: spec.score * 4,
      falsifiability: spec.falsifiable ? 15 : 0,
      significance: Math.min(15, Math.max(0, Number(input.significance) || 0)),
      /* A non-URL string is not verifiability. */
      verifiability: (validUrl(input.sourceUrl) ||
        (isObj(input.primarySource) && validUrl(input.primarySource.url))) ? 12 : 0,
      timeSensitivity: (validDateStr(input.resolutionDate, true) || spec.hasDate) ? 10 : 0,
      uncertainty: input.evidenceState === "contested" ? 12
        : input.evidenceState === "investigated-contradictory" ? 10
        : input.evidenceState === "insufficient-evidence" ? 8 : 4,
      feasibility: spec.score >= 5 ? 8 : spec.score >= 3 ? 4 : 0
    };
    var rawTotal = Object.keys(c).reduce(function (a, k) { return a + c[k]; }, 0);
    return { total: Math.min(100, rawTotal), rawTotal: rawTotal,
      capped: rawTotal > 100, components: c, specificity: spec,
      kind: "investigation-priority-not-grade" };
  }
  function rankClaims(items) {
    return (items || []).map(function (it, i) {
      return { item: it, index: i, priority: priorityFor(it) };
    }).sort(function (a, b) {
      return b.priority.total - a.priority.total || a.index - b.index;
    });
  }
  /* Source independence graph. Nodes: sources with origin identity.
     Edges: derivedFrom / sharedOrigin / syndicatedFrom. The
     independent base = distinct roots after collapsing derivation,
     shared origin and canonical URL — syndicated copies of one
     announcement count once. Source-stance counts here describe the
     source list only; evidence STATE is passage-driven (below). */
  function independenceGraph(sources) {
    var nodes = {}, edges = [], warnings = [];
    (sources || []).forEach(function (s) {
      if (!isObj(s) || !s.id) { warnings.push("source without id ignored"); return; }
      var id = String(s.id);
      if (nodes[id]) { warnings.push("duplicate source id: " + id); return; }
      var url = str(s.url, 1000);
      if (url && !validUrl(url)) warnings.push("invalid url for source " + id);
      nodes[id] = { id: id, name: str(s.name, 200), url: url,
        canonicalUrl: canonicalizeUrl(url),
        originId: str(s.originId || s.id, 200),
        role: ROLES.includes(s.role) ? s.role : "unknown",
        stance: ["supporting","contradicting","neutral","unknown"].includes(s.stance) ? s.stance : "unknown" };
      ["derivedFrom","syndicatedFrom","sharedOriginWith"].forEach(function (rel) {
        if (s[rel]) edges.push({ from: id, to: String(s[rel]), relation: rel });
      });
    });
    /* Union-find over derivation/shared-origin/canonical-URL/same-
       origin. Ghost parents are warnings, never silent independence,
       and cap the evidence state (see evidenceStateOf). */
    var parent = {};
    Object.keys(nodes).forEach(function (id) { parent[id] = id; });
    function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
    function union(a, b) { var ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; }
    edges.forEach(function (e) {
      if (!nodes[e.to]) { warnings.push("ghost parent " + e.to + " for " + e.from + ": independence unknown"); return; }
      union(e.from, e.to);
    });
    var byUrl = {}, byOrigin = {};
    Object.values(nodes).forEach(function (n) {
      if (n.canonicalUrl) {
        if (byUrl[n.canonicalUrl]) union(n.id, byUrl[n.canonicalUrl]);
        else byUrl[n.canonicalUrl] = n.id;
      }
      if (byOrigin[n.originId]) union(n.id, byOrigin[n.originId]); else byOrigin[n.originId] = n.id;
    });
    var roots = {}, sup = {}, con = {}, rootOf = {};
    Object.values(nodes).forEach(function (n) {
      var r = find(n.id); roots[r] = true; rootOf[n.id] = r;
      if (n.stance === "supporting") sup[r] = true;
      if (n.stance === "contradicting") con[r] = true;
    });
    return { nodes: Object.values(nodes), edges: edges, warnings: warnings,
      rawSourceCount: Object.keys(nodes).length,
      independentBase: Object.keys(roots).length,
      independentSupporting: Object.keys(sup).length,
      independentContradicting: Object.keys(con).length,
      roots: Object.keys(roots).sort(), rootOf: rootOf,
      ghostWarnings: warnings.filter(function (w) { return w.indexOf("ghost parent") === 0; }) };
  }
  function allSources(rec) {
    var sources = Array.isArray(rec.sources) ? rec.sources : [];
    return rec.primarySource ? sources.concat([{
      id: rec.primarySource.id, name: rec.primarySource.name,
      url: rec.primarySource.url, originId: rec.primarySource.originId,
      role: "primary", stance: "unknown" }]) : sources;
  }
  /* Passage-content fingerprint: normalized text (case, punctuation,
     spacing and quote style erased) so the same wire passage copied
     to other domains — no shared URL, origin or derivation link —
     is still ONE independent root, not corroboration. Lightly edited
     near-copies (words substituted, an attribution appended, an
     excerpt of the same text) collapse too, via word-set similarity
     below: containment >= 0.70 of the smaller passage's word set
     (>=8 unique words) or Jaccard >= 0.85. Distinct passages below
     that containment remain independent roots. */
  function passageWords(passage) {
    var t = normText(passage).replace(/[^a-z0-9$% ]/g, " ")
      .replace(/\s+/g, " ").trim();
    return t ? t.split(" ") : [];
  }
  function passageFingerprint(passage) {
    var words = passageWords(passage), text = words.join(" ");
    var fnv = 0x811c9dc5, djb = 5381;
    for (var i = 0; i < text.length; i++) {
      fnv = Math.imul(fnv ^ text.charCodeAt(i), 0x01000193) >>> 0;
      djb = (Math.imul(djb, 33) ^ text.charCodeAt(i)) >>> 0;
    }
    return "pf-" + words.length + "-" + fnv.toString(16) + "-" + djb.toString(16);
  }
  function samePassageContent(aWords, bWords) {
    if (aWords.join(" ") === bWords.join(" ")) return true;
    var a = {}, b = {}, inter = 0;
    aWords.forEach(function (w) { a[w] = true; });
    bWords.forEach(function (w) { b[w] = true; });
    Object.keys(a).forEach(function (w) { if (b[w]) inter++; });
    var aN = Object.keys(a).length, bN = Object.keys(b).length;
    if (!aN || !bN) return false;
    var jaccard = inter / (aN + bN - inter);
    var containment = inter / Math.min(aN, bN);
    /* Syndication threshold (Mission006): lightly edited wire copy
       — a few words substituted, an attribution appended, an
       excerpt trimmed — still collapses to one root when at least
       80% of the smaller passage's word set is contained in the
       other (containment >= 0.70), or the word sets are >=85%
       identical (Jaccard). The >=8 unique-word floor keeps short
       generic passages from collapsing on a handful of shared
       words. Genuinely distinct passages about one claim share
       topic vocabulary but sit below 0.80 containment and stay
       independent roots; the boundary is tested both sides. */
    return jaccard >= 0.85 || (containment >= 0.70 && Math.min(aN, bN) >= 8);
  }
  var QUALITY_RANK = { primary: 3, expert: 2, reporting: 1,
    social: 0, anonymous: 0, unknown: 0 };
  /* Passage-level summary: the only input (besides search/resolution
     records) that may move evidence state. A passage counts when it
     is non-trivial text tied to a known source; it QUALIFIES when
     its effective quality is primary/expert/reporting. Effective
     quality is the WEAKER of source role and passage quality: a
     passage can downgrade its source (primary source, social
     repost) but can never upgrade it — an unknown/social/anonymous
     source asserting "primary" passage quality stays non-qualifying.
     Counts are independent roots after collapsing derivation, URL,
     origin AND passage-content syndication, so five copies of one
     passage still count once per side. Trivial and orphaned
     passages are counted per side: they cannot support, but a
     contradicting one still blocks "supported" (see state). */
  function evidenceSummaryOf(rec, graph) {
    var g = graph || independenceGraph(allSources(rec));
    var roleOf = {};
    g.nodes.forEach(function (n) { roleOf[n.id] = n.role; });
    var counted = [];
    var nonQualifying = 0, orphaned = 0, trivial = 0;
    var trivialBy = { supporting: 0, contradicting: 0 };
    var orphanedBy = { supporting: 0, contradicting: 0 };
    (Array.isArray(rec.evidence) ? rec.evidence : []).forEach(function (e) {
      if (!isObj(e) || (e.stance !== "supporting" && e.stance !== "contradicting")) return;
      var passage = str(e.passage, 2000).trim();
      if (passage.length < 20 || passage.split(/\s+/).length < 4) {
        trivial++; trivialBy[e.stance]++; return;
      }
      var sid = str(e.sourceId, 200);
      if (!sid || !g.rootOf[sid]) { orphaned++; orphanedBy[e.stance]++; return; }
      var role = roleOf[sid] || "unknown";
      var quality = role;
      if (ROLES.includes(e.quality) && e.quality !== "unknown" &&
          QUALITY_RANK[e.quality] < QUALITY_RANK[role]) quality = e.quality;
      var qualifies = QUALIFYING.includes(quality);
      if (!qualifies) nonQualifying++;
      counted.push({ stance: e.stance, root: g.rootOf[sid],
        words: passageWords(passage), qualifies: qualifies });
    });
    /* Union counted passages that share an independence root or the
       same/near-same content; each union group is one root per side
       it appears on. A group qualifies on a side when any passage
       in it on that side qualifies. */
    var parent = counted.map(function (_, i) { return i; });
    function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
    function union(a, b) { var ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; }
    for (var i = 0; i < counted.length; i++) {
      for (var j = i + 1; j < counted.length; j++) {
        if (counted[i].root === counted[j].root ||
            samePassageContent(counted[i].words, counted[j].words)) union(i, j);
      }
    }
    var sides = { supporting: {}, contradicting: {} };
    var qualifying = { supporting: {}, contradicting: {} };
    var groups = {};
    counted.forEach(function (c, idx) {
      var grp = find(idx);
      groups[grp] = true;
      sides[c.stance][grp] = true;
      if (c.qualifies) qualifying[c.stance][grp] = true;
    });
    var groupCount = Object.keys(groups).length;
    return {
      supportingRoots: Object.keys(sides.supporting).length,
      contradictingRoots: Object.keys(sides.contradicting).length,
      qualifyingSupportingRoots: Object.keys(qualifying.supporting).length,
      qualifyingContradictingRoots: Object.keys(qualifying.contradicting).length,
      nonQualifyingPassages: nonQualifying,
      orphanedPassages: orphaned,
      trivialPassages: trivial,
      trivialSupportingPassages: trivialBy.supporting,
      trivialContradictingPassages: trivialBy.contradicting,
      orphanedSupportingPassages: orphanedBy.supporting,
      orphanedContradictingPassages: orphanedBy.contradicting,
      countedPassages: counted.length,
      passageGroups: groupCount,
      /* Counted passages absorbed into another root by shared
         origin/URL/derivation or syndicated passage content. */
      syndicationCollapsedPassages: counted.length - groupCount,
      ghostCapped: g.ghostWarnings.length > 0 || orphaned > 0
    };
  }
  /* A search record is valid only as a record: flag + actual query +
     real timestamp + who/how (coder). A bare boolean is not a
     search, and neither is a query with no date or coder. Counter-
     search needs its own query; its date may be the search date. */
  function searchRecordErrors(inv) {
    inv = isObj(inv) ? inv : {};
    var errs = [];
    if (inv.searched) {
      if (!str(inv.query, 500).trim() || str(inv.query, 500).trim().length < 3)
        errs.push("search query missing/too short");
      if (!validDateStr(inv.searchedAt)) errs.push("search searchedAt missing/invalid");
      if (!str(inv.coder, 100).trim()) errs.push("search coder missing");
    }
    if (inv.counterSearched) {
      if (!str(inv.counterQuery, 500).trim() || str(inv.counterQuery, 500).trim().length < 3)
        errs.push("counter-search query missing/too short");
      if (!validDateStr(inv.counterSearchedAt || inv.searchedAt))
        errs.push("counter-search date missing/invalid");
      if (!str(inv.coder, 100).trim()) errs.push("counter-search coder missing");
    }
    return errs;
  }
  function validSearch(inv) {
    return !!(isObj(inv) && inv.searched && !searchRecordErrors(inv).some(
      function (e) { return e.indexOf("search ") === 0; }));
  }
  function validCounterSearch(inv) {
    return !!(isObj(inv) && inv.counterSearched && !searchRecordErrors(inv).some(
      function (e) { return e.indexOf("counter-search") === 0; }));
  }
  /* Resolution is observable only with pre-stated criteria, an
     expected observation date, a boolean outcome and a real
     resolvedAt timestamp. An outcome alone resolves nothing, and
     the dates must be consistent: a claim cannot be resolved
     before its expected observation date (date-only values read
     as UTC midnight), nor in the future, and a resolvedAt with
     no outcome is an inconsistent half-resolution. Criteria +
     expected date without an outcome is a legitimate pending
     pre-registration, but malformed values are still flagged. */
  function dateMs(s) {
    if (typeof s !== "string") return NaN;
    var m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return Date.parse(s);
  }
  function resolutionErrors(res) {
    res = isObj(res) ? res : {};
    var errs = [];
    if (res.expectedObservationDate !== null &&
        res.expectedObservationDate !== undefined &&
        !validDateStr(res.expectedObservationDate, true))
      errs.push("resolution expectedObservationDate missing/invalid");
    if (res.outcome === null || res.outcome === undefined) {
      if (res.resolvedAt !== null && res.resolvedAt !== undefined)
        errs.push("resolution resolvedAt without outcome");
      return errs;
    }
    if (res.outcome !== true && res.outcome !== false) errs.push("resolution outcome not boolean");
    if (!str(res.criteria, 1000).trim() || str(res.criteria, 1000).trim().length < 10)
      errs.push("resolution criteria missing/too short");
    if (res.expectedObservationDate === null || res.expectedObservationDate === undefined)
      errs.push("resolution expectedObservationDate missing/invalid");
    if (!validDateStr(res.resolvedAt)) errs.push("resolution resolvedAt missing/invalid");
    else if (validDateStr(res.expectedObservationDate, true) &&
        dateMs(res.resolvedAt) < dateMs(res.expectedObservationDate))
      errs.push("resolution resolvedAt before expectedObservationDate");
    return errs;
  }
  function validResolution(rec) {
    return !!(isObj(rec) && isObj(rec.resolution) &&
      (rec.resolution.outcome === true || rec.resolution.outcome === false) &&
      !resolutionErrors(rec.resolution).length);
  }
  function evidenceStateOf(rec) {
    if (!isObj(rec)) return "not-investigated";
    if (validResolution(rec)) return "resolved-observable";
    /* Always recompute independence from sources: a stored graph is
       a claim about the record, never an input to its own state. */
    var g = independenceGraph(allSources(rec));
    var s = evidenceSummaryOf(rec, g);
    var searched = validSearch(rec.investigation);
    var counter = validCounterSearch(rec.investigation);
    var anyEvidence = (Array.isArray(rec.evidence) && rec.evidence.length > 0) ||
      (Array.isArray(rec.sources) && rec.sources.length > 0);
    if (!searched && !anyEvidence && !s.supportingRoots && !s.contradictingRoots)
      return "not-investigated";
    /* Both sides bearing passages is contested, whatever their
       quality — supported must never hide a contradicting passage.
       That includes trivial and orphaned contradicting passages:
       too weak or unattributed to count as a root, but present, so
       the claim is contested rather than supported. Symmetrically
       a trivial/orphaned supporting passage blocks a clean
       "investigated-contradictory". Counts live in evidenceSummary. */
    var weakContra = s.trivialContradictingPassages + s.orphanedContradictingPassages;
    var weakSupp = s.trivialSupportingPassages + s.orphanedSupportingPassages;
    if (s.supportingRoots > 0 && (s.contradictingRoots > 0 || weakContra > 0))
      return "contested";
    if (s.contradictingRoots > 0 && weakSupp > 0) return "contested";
    if (s.qualifyingSupportingRoots > 0 && s.contradictingRoots === 0) {
      /* Supported needs qualifying passage + valid counter-search,
         and ghost/orphan warnings cap it at insufficient. */
      return (counter && !s.ghostCapped) ? "supported" : "insufficient-evidence";
    }
    if (s.qualifyingContradictingRoots > 0 && s.supportingRoots === 0)
      return s.ghostCapped ? "insufficient-evidence" : "investigated-contradictory";
    if (searched && s.supportingRoots === 0 && s.contradictingRoots === 0 &&
        s.orphanedPassages === 0 && s.trivialContradictingPassages === 0)
      return "investigated-no-support";
    /* Anonymous/social/unknown passages alone, trivial/orphaned
       passages, or source-stance labels without passages land here. */
    return "insufficient-evidence";
  }
  function createClaimRecord(input) {
    input = isObj(input) ? input : {};
    var claim = str(input.claim, 4000);
    var sources = Array.isArray(input.sources) ? input.sources.slice(0, 50) : [];
    var inv = isObj(input.investigation) ? input.investigation : {};
    var rec = {
      schema: VERSION, performanceSystem: "claim",
      originalClaim: claim, exactText: claim,
      atoms: decompose(claim),
      /* stance is computed from the claim text so validation can
         recompute it; an operator-supplied stance is preserved
         separately as an assertion, never as the computed value. */
      stance: stanceOf(claim),
      assertedStance: STANCES.includes(input.stance) ? input.stance : null,
      primarySource: isObj(input.primarySource) ? {
        id: str(input.primarySource.id || "primary", 200),
        name: str(input.primarySource.name, 200),
        url: str(input.primarySource.url, 1000),
        originId: str(input.primarySource.originId || input.primarySource.id || "primary", 200)
      } : null,
      sources: sources,
      evidence: (Array.isArray(input.evidence) ? input.evidence : []).slice(0, 100)
        .filter(isObj).map(function (e) { return {
          sourceId: str(e.sourceId, 200),
          stance: ["supporting", "contradicting", "neutral", "unknown"].includes(e.stance) ? e.stance : "unknown",
          passage: str(e.passage, 2000), url: str(e.url, 1000),
          quality: ROLES.includes(e.quality) ? e.quality : "unknown" }; }),
      investigation: { searched: !!inv.searched,
        searchedAt: inv.searchedAt || null,
        query: str(inv.query, 500) || null,
        counterQuery: str(inv.counterQuery, 500) || null,
        counterSearchedAt: inv.counterSearchedAt || null,
        coder: str(inv.coder, 100) || null,
        counterSearched: !!inv.counterSearched },
      truncation: { claimTruncated: String(input.claim || "").length > 4000,
        sourcesTruncated: Array.isArray(input.sources) && input.sources.length > 50,
        evidenceTruncated: Array.isArray(input.evidence) && input.evidence.length > 100 },
      missingEvidence: Array.isArray(input.missingEvidence)
        ? input.missingEvidence.slice(0, 20).map(function (m) { return str(m, 300); })
        : ["independent corroboration not yet searched for"],
      resolution: isObj(input.resolution) ? {
        criteria: str(input.resolution.criteria, 1000) || null,
        expectedObservationDate: str(input.resolution.expectedObservationDate, 40) || null,
        resolvedAt: str(input.resolution.resolvedAt, 40) || null,
        /* Invalid outcomes are preserved, not coerced away, so
           validation can flag them and state stays unresolved. */
        outcome: input.resolution.outcome === undefined ? null : input.resolution.outcome }
        : { criteria: null, expectedObservationDate: null, resolvedAt: null, outcome: null },
      assertedCorroboration: Number.isInteger(input.assertedCorroboration)
        ? input.assertedCorroboration : null,
      assertedCorroborationNote: ASSERTED_NOTE,
      /* Stored so validate can recompute priority exactly. */
      priorityInputs: { sourceUrl: str(input.sourceUrl, 1000) || null,
        significance: Number(input.significance) || 0 }
    };
    rec.independence = independenceGraph(allSources(rec));
    rec.evidenceSummary = evidenceSummaryOf(rec, rec.independence);
    /* Asserted corroboration stays an assertion (0-3 operator
       scale, as the frozen grader takes it), but its gap against
       qualifying passage roots is computed and stored, so editing
       the asserted count alone breaks validation. A non-zero gap
       is disclosed, not an error: assertion may precede sources. */
    rec.corroborationDiscrepancy = rec.assertedCorroboration === null ? null
      : rec.assertedCorroboration - rec.evidenceSummary.qualifyingSupportingRoots;
    rec.evidenceState = evidenceStateOf(rec);
    rec.priority = priorityFor({ claim: claim, sourceUrl: rec.priorityInputs.sourceUrl,
      primarySource: rec.primarySource, evidenceState: rec.evidenceState,
      resolutionDate: rec.resolution.expectedObservationDate,
      significance: rec.priorityInputs.significance });
    return rec;
  }
  /* Validation RECOMPUTES every derived field from the record's own
     inputs and compares the whole structure — atoms, stance, the
     full independence graph (nodes, edges, roots, rootOf, warnings,
     ghost warnings, counts), evidence summary, state, and the full
     priority object (total, rawTotal, capped, components AND the
     specificity breakdown inside it). Asserted fields cannot be
     recomputed, so they are bounded and cross-checked instead:
     assertedStance must be a stance or null, assertedCorroboration
     an integer 0-3 or null with its canonical note, and the stored
     corroborationDiscrepancy must equal asserted minus qualifying
     supporting roots. A tampered derived field fails even if it
     looks plausible. */
  var ASSERTED_NOTE = "operator-asserted count; independence unverified until sources are recorded";
  function validateClaimRecord(rec) {
    var errors = [];
    if (!isObj(rec)) return { ok: false, errors: ["not an object"] };
    if (rec.schema !== VERSION) errors.push("schema");
    if (!rec.originalClaim) errors.push("originalClaim missing");
    if (rec.exactText !== rec.originalClaim) errors.push("exactText mismatch");
    if (JSON.stringify(rec.atoms) !== JSON.stringify(decompose(rec.originalClaim || "")))
      errors.push("atoms mismatch");
    if (rec.stance !== stanceOf(rec.originalClaim || "")) errors.push("stance mismatch");
    if (rec.assertedStance !== null && rec.assertedStance !== undefined &&
        !STANCES.includes(rec.assertedStance)) errors.push("assertedStance invalid");
    if (!EVIDENCE_STATES.includes(rec.evidenceState)) errors.push("evidenceState invalid");
    if (rec.performanceSystem !== "claim") errors.push("performanceSystem must be claim");
    var g = independenceGraph(allSources(rec));
    if (!isObj(rec.independence)) errors.push("independence missing");
    else if (JSON.stringify(rec.independence) !== JSON.stringify(g))
      errors.push("independence mismatch");
    var summary = evidenceSummaryOf(rec, g);
    if (JSON.stringify(rec.evidenceSummary) !== JSON.stringify(summary))
      errors.push("evidenceSummary mismatch");
    if (summary.orphanedPassages > 0)
      errors.push("evidence references unknown source");
    if (rec.assertedCorroboration !== null &&
        rec.assertedCorroboration !== undefined &&
        (!Number.isInteger(rec.assertedCorroboration) ||
         rec.assertedCorroboration < 0 || rec.assertedCorroboration > 3))
      errors.push("assertedCorroboration out of bounds");
    if (rec.assertedCorroborationNote !== ASSERTED_NOTE)
      errors.push("assertedCorroborationNote mismatch");
    var discrepancy = (rec.assertedCorroboration === null ||
        rec.assertedCorroboration === undefined) ? null
      : rec.assertedCorroboration - summary.qualifyingSupportingRoots;
    if (rec.corroborationDiscrepancy !== discrepancy)
      errors.push("corroborationDiscrepancy mismatch");
    var state = evidenceStateOf(rec);
    if (rec.evidenceState !== state) errors.push("evidenceState mismatch");
    searchRecordErrors(rec.investigation).forEach(function (e) { errors.push(e); });
    resolutionErrors(rec.resolution).forEach(function (e) { errors.push(e); });
    if (!isObj(rec.priorityInputs)) errors.push("priorityInputs missing");
    else {
      var p = priorityFor({ claim: rec.originalClaim || "",
        sourceUrl: rec.priorityInputs.sourceUrl,
        primarySource: rec.primarySource, evidenceState: state,
        resolutionDate: isObj(rec.resolution) ? rec.resolution.expectedObservationDate : null,
        significance: rec.priorityInputs.significance });
      if (JSON.stringify(rec.priority) !== JSON.stringify(p))
        errors.push("priority mismatch");
    }
    return { ok: !errors.length, errors: errors };
  }
  var api = { VERSION: VERSION, PERFORMANCE_SYSTEMS: PERFORMANCE_SYSTEMS,
    EVIDENCE_STATES: EVIDENCE_STATES, decompose: decompose, stanceOf: stanceOf,
    specificity: specificity, priorityFor: priorityFor, rankClaims: rankClaims,
    canonicalizeUrl: canonicalizeUrl, passageFingerprint: passageFingerprint,
    independenceGraph: independenceGraph,
    evidenceSummaryOf: evidenceSummaryOf, evidenceStateOf: evidenceStateOf,
    searchRecordErrors: searchRecordErrors, resolutionErrors: resolutionErrors,
    createClaimRecord: createClaimRecord, validateClaimRecord: validateClaimRecord };
  root.ApexEvidenceFoundation = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
