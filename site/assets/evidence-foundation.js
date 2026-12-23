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
   correctness nor learning. */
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
    "investigated-contradictory", "insufficient-evidence", "supported",
    "resolved-observable"];
  var STANCES = ["positive", "negative", "uncertain"];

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
  function specificity(claim) {
    var t = normText(claim), words = t ? t.split(" ") : [];
    var hasNumber = /\d/.test(t), hasDate = /\b(19|20)\d{2}\b/.test(t);
    var hasEntity = /[A-Z][a-z]{2,}/.test(String(claim || "").slice(1));
    var vague = /\b(something|someone|soon|big|huge|massive|secret|they|things?)\b/.test(t);
    var score = 0;
    if (words.length >= 6) score += 2; if (words.length >= 12) score += 1;
    if (hasNumber) score += 3; if (hasDate) score += 2; if (hasEntity) score += 2;
    if (vague) score -= 3;
    return { score: Math.max(0, Math.min(10, score)), hasNumber: hasNumber,
      hasDate: hasDate, hasEntity: hasEntity, vague: vague,
      falsifiable: hasNumber || hasDate || /\b(will|by|before|after|exceed|below|above)\b/.test(t) };
  }
  /* Intelligent prioritization (not a grade): specific, falsifiable,
     significant, verifiable, time-sensitive, contested claims first.
     Deterministic; every component shown. */
  function priorityFor(input) {
    input = isObj(input) ? input : {};
    var spec = specificity(input.claim || "");
    var c = {
      specificity: spec.score * 4,
      falsifiability: spec.falsifiable ? 15 : 0,
      significance: Math.min(15, Math.max(0, Number(input.significance) || 0)),
      verifiability: input.sourceUrl || input.primarySource ? 12 : 0,
      timeSensitivity: input.resolutionDate || spec.hasDate ? 10 : 0,
      uncertainty: input.evidenceState === "investigated-contradictory" ? 12
        : input.evidenceState === "insufficient-evidence" ? 8 : 4,
      feasibility: spec.score >= 5 ? 8 : spec.score >= 3 ? 4 : 0
    };
    var total = Object.keys(c).reduce(function (a, k) { return a + c[k]; }, 0);
    return { total: total, components: c, specificity: spec,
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
     independent base = distinct roots after collapsing derivation —
     syndicated copies of one announcement count once. */
  function independenceGraph(sources) {
    var nodes = {}, edges = [], warnings = [];
    (sources || []).forEach(function (s) {
      if (!isObj(s) || !s.id) { warnings.push("source without id ignored"); return; }
      var id = String(s.id);
      if (nodes[id]) { warnings.push("duplicate source id: " + id); return; }
      nodes[id] = { id: id, name: str(s.name, 200), url: str(s.url, 1000),
        originId: str(s.originId || s.id, 200),
        role: ["primary","expert","reporting","social","anonymous","unknown"].includes(s.role) ? s.role : "unknown",
        stance: ["supporting","contradicting","neutral","unknown"].includes(s.stance) ? s.stance : "unknown" };
      ["derivedFrom","syndicatedFrom","sharedOriginWith"].forEach(function (rel) {
        if (s[rel]) edges.push({ from: id, to: String(s[rel]), relation: rel });
      });
    });
    /* Union-find over derivation/shared-origin/same-URL/same-origin:
       syndicated copies and re-hosts collapse to one root. Ghost
       parents and cycles are warnings, never silent independence. */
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
      var u = n.url.replace(/\/+$/, "").toLowerCase();
      if (u) { if (byUrl[u]) union(n.id, byUrl[u]); else byUrl[u] = n.id; }
      if (byOrigin[n.originId]) union(n.id, byOrigin[n.originId]); else byOrigin[n.originId] = n.id;
    });
    var roots = {}, sup = {}, con = {};
    Object.values(nodes).forEach(function (n) {
      var r = find(n.id); roots[r] = true;
      if (n.stance === "supporting") sup[r] = true;
      if (n.stance === "contradicting") con[r] = true;
    });
    return { nodes: Object.values(nodes), edges: edges, warnings: warnings,
      rawSourceCount: Object.keys(nodes).length,
      independentBase: Object.keys(roots).length,
      independentSupporting: Object.keys(sup).length,
      independentContradicting: Object.keys(con).length,
      roots: Object.keys(roots) };
  }
  function evidenceStateOf(rec) {
    if (!isObj(rec)) return "not-investigated";
    if (rec.resolution && rec.resolution.outcome !== null &&
        rec.resolution.outcome !== undefined && rec.resolution.criteria)
      return "resolved-observable";
    var g = rec.independence || independenceGraph(rec.sources);
    /* Bare boolean is not a search: investigated states require a
       search record (query or searchedAt + coder/method). Supported
       additionally requires a recorded counter-search. */
    var inv = rec.investigation || {};
    var searched = !!(inv.searched && (inv.query || inv.searchedAt));
    var counter = !!(inv.counterSearched && (inv.counterQuery || inv.searchedAt));
    if (!searched && !(rec.evidence || []).length) return "not-investigated";
    if (g.independentContradicting > 0 && g.independentSupporting === 0)
      return "investigated-contradictory";
    if (g.independentSupporting > 0 && g.independentContradicting === 0)
      return counter ? "supported" : "insufficient-evidence";
    if (searched && g.independentSupporting === 0 && g.independentContradicting === 0)
      return "investigated-no-support";
    return "insufficient-evidence";
  }
  function createClaimRecord(input) {
    input = isObj(input) ? input : {};
    var claim = str(input.claim, 4000);
    var sources = Array.isArray(input.sources) ? input.sources.slice(0, 50) : [];
    var rec = {
      schema: VERSION, performanceSystem: "claim",
      originalClaim: claim, exactText: claim,
      atoms: decompose(claim),
      stance: STANCES.includes(input.stance) ? input.stance : stanceOf(claim),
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
          quality: ["primary", "expert", "reporting", "social", "anonymous", "unknown"].includes(e.quality) ? e.quality : "unknown" }; }),
      investigation: { searched: !!(input.investigation && input.investigation.searched),
        searchedAt: input.investigation && input.investigation.searchedAt || null,
        query: str(input.investigation && input.investigation.query, 500) || null,
        counterQuery: str(input.investigation && input.investigation.counterQuery, 500) || null,
        coder: str(input.investigation && input.investigation.coder, 100) || null,
        counterSearched: !!(input.investigation && input.investigation.counterSearched) },
      truncation: { claimTruncated: String(input.claim || "").length > 4000,
        sourcesTruncated: Array.isArray(input.sources) && input.sources.length > 50,
        evidenceTruncated: Array.isArray(input.evidence) && input.evidence.length > 100 },
      missingEvidence: Array.isArray(input.missingEvidence)
        ? input.missingEvidence.slice(0, 20).map(function (m) { return str(m, 300); })
        : ["independent corroboration not yet searched for"],
      resolution: isObj(input.resolution) ? {
        criteria: str(input.resolution.criteria, 1000) || null,
        expectedObservationDate: str(input.resolution.expectedObservationDate, 40) || null,
        outcome: (input.resolution.outcome === true || input.resolution.outcome === false)
          ? input.resolution.outcome : null } : { criteria: null, expectedObservationDate: null, outcome: null },
      assertedCorroboration: Number.isInteger(input.assertedCorroboration)
        ? input.assertedCorroboration : null,
      assertedCorroborationNote: "operator-asserted count; independence unverified until sources are recorded"
    };
    rec.independence = independenceGraph(rec.primarySource
      ? sources.concat([{ id: rec.primarySource.id, name: rec.primarySource.name,
          url: rec.primarySource.url, originId: rec.primarySource.originId,
          role: "primary", stance: "unknown" }]) : sources);
    rec.evidenceState = evidenceStateOf(rec);
    rec.priority = priorityFor({ claim: claim, sourceUrl: input.sourceUrl,
      primarySource: rec.primarySource, evidenceState: rec.evidenceState,
      resolutionDate: rec.resolution.expectedObservationDate,
      significance: input.significance });
    return rec;
  }
  function validateClaimRecord(rec) {
    var errors = [];
    if (!isObj(rec)) return { ok: false, errors: ["not an object"] };
    if (rec.schema !== VERSION) errors.push("schema");
    if (!rec.originalClaim) errors.push("originalClaim missing");
    if (!Array.isArray(rec.atoms) || !rec.atoms.length) errors.push("atoms missing");
    if (!EVIDENCE_STATES.includes(rec.evidenceState)) errors.push("evidenceState invalid");
    if (rec.performanceSystem !== "claim") errors.push("performanceSystem must be claim");
    var g = independenceGraph((rec.sources || []).concat(rec.primarySource
      ? [{ id: rec.primarySource.id, url: rec.primarySource.url,
           originId: rec.primarySource.originId, role: "primary", stance: "unknown" }] : []));
    if (rec.independence && (rec.independence.independentBase !== g.independentBase ||
        rec.independence.independentSupporting !== g.independentSupporting ||
        rec.independence.independentContradicting !== g.independentContradicting))
      errors.push("independence mismatch");
    if (rec.evidenceState !== evidenceStateOf(rec)) errors.push("evidenceState mismatch");
    return { ok: !errors.length, errors: errors };
  }
  var api = { VERSION: VERSION, PERFORMANCE_SYSTEMS: PERFORMANCE_SYSTEMS,
    EVIDENCE_STATES: EVIDENCE_STATES, decompose: decompose, stanceOf: stanceOf,
    specificity: specificity, priorityFor: priorityFor, rankClaims: rankClaims,
    independenceGraph: independenceGraph, evidenceStateOf: evidenceStateOf,
    createClaimRecord: createClaimRecord, validateClaimRecord: validateClaimRecord };
  root.ApexEvidenceFoundation = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
