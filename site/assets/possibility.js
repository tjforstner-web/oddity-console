/* ApexVoidX ∞ Possibility Engineering — Possibility Engineering
   Laboratory (pel-v1), 2026-12-22.

   Overarching research architecture, deduped: one owner per
   capability, delegate never duplicate.
     Reality Reconstruction ....... HODE causal candidates +
       IME causalReconstruction + ODI world-model (delegated)
     Possibility Engineering ...... PEL (this module, new owner)
     Non-Human Intelligence Evolution  ODI evolve + ACI policy
       learning + IME genome (delegated; PEL only proposes and
       benchmarks alternative capability families)
     Metadiscovery ................ ODI inventQuestions/blindSpots
       + IME observatory/archaeology (delegated; PEL mines
       limitations of existing capability)
     Recursive Transcendence ...... ACS adversarial/factory + IME
       singularity laboratory (delegated; PEL turns the same
       benchmark discipline on ApexVoidX's own grammars)
     Unbounded Frontier / Possibility of the Unthought
       ............................ IME unknown-unknown observatory
       (delegated; PEL keeps an open register, never a closed list)
   Evolution cycle: Observe -> Question -> Reconstruct -> Engineer
   -> Discover -> Challenge -> Evolve.
   Permanent rule: no component defines permanent limits on what
   ApexVoidX may become; evidence, provenance, negative findings
   and human authorization survive every evolution step.

   First milestone: a working laboratory. It identifies an actual,
   documented limitation of existing ApexVoidX capability — IME's
   Reality Compiler emits a single derived variable with a single
   threshold (a decision stump), and ODI's program grammar forbids
   pairing two literals on the same feature and caps thresholds at
   7 quantiles — so neither can directly express an interval/band
   rule (label 1 iff lo < x < hi) or other multi-region structure
   on one variable. Honest caveat: IME can simulate a symmetric
   band via absdiff against a near-constant feature (verified:
   held-out 1.000 synthetic on a symmetric band), so the benchmark
   uses an asymmetric band with large-variance noise, which no
   single-threshold derived variable expresses. PEL proposes
   fundamentally different executable
   alternative families (interval-band grammar, radial-prototype
   geometry, periodic folding), fits them on minting cases only,
   benchmarks them against the existing implementation recomputed
   on disjoint held-out cases, demonstrates the winner on a
   separate unseen problem, and preserves winner + lineage in
   hash-chained provenance memory pending owner promotion. It
   never auto-promotes and never modifies production code.

   Every output distinguishes three tiers, never conflated:
     mathematical-possibility .... a family could express it
     computational-demonstration . code ran and produced numbers
       on supplied (here synthetic) cases
     experimentally-verified-finding  reserved; requires real
       resolved records, which this module does not have, so it
       is never emitted by pel-v1.
   Hypotheticals are labelled hypothetical and can never be
   emitted as discoveries. Asserted scores/accuracies in input
   are dropped, never trusted; baselines are recomputed by
   running the existing engines over the disclosed search-feature
   scope, floored by an always-recomputed internal stump so no
   supplied engine can lowball the baseline, with engine-reported
   accuracies outside [0,1] discarded. Minting, held-out and unseen
   sets must be pairwise disjoint in id and unique content;
   relabelled copies are refused. Owner approval counts only
   when === true, and even then only reaches
   "promotable-pending-owner-action".
   Advisory/policy-only: scoreEffect/confidenceEffect/
   publicationEffect are always "none". Synthetic results are
   mechanism-only. Not AGI, not ASI, no superiority claim;
   rating unchanged by this module. */
(function (root) {
  "use strict";
  var SPEC = Object.freeze({
    version: "pel-v1",
    mechanism: true,
    demonstratedOnRealRecords: false,
    evidenceClass: "synthetic-mechanism-only",
    advisory: true,
    scoreEffect: "none",
    confidenceEffect: "none",
    publicationEffect: "none",
    autoPromotion: false,
    autoPublication: false,
    productionSelfModification: false,
    ownerApprovalRequired: true,
    domains: Object.freeze([
      "reality-reconstruction", "possibility-engineering",
      "non-human-intelligence-evolution", "metadiscovery",
      "recursive-transcendence", "unbounded-frontier-unthought"]),
    evolutionCycle: Object.freeze(["observe", "question",
      "reconstruct", "engineer", "discover", "challenge", "evolve"]),
    permanentRule: "no component defines permanent limits; " +
      "evidence, provenance, negative findings and human " +
      "authorization survive evolution",
    possibilityTiers: Object.freeze(["mathematical-possibility",
      "computational-demonstration",
      "experimentally-verified-finding"]),
    families: Object.freeze(["interval-band", "radial-prototype",
      "periodic-fold"]),
    delegation: Object.freeze({
      realityReconstruction: "HODE + IME.causalReconstruction + ODI world-model",
      possibilityEngineering: "PEL (this module)",
      nonHumanEvolution: "ODI.evolve + ACI policy learning + IME genome",
      metadiscovery: "ODI.inventQuestions/blindSpots + IME observatory/archaeology",
      recursiveTranscendence: "ACS adversarial/factory + IME singularity laboratory",
      unboundedFrontier: "IME unknown-unknown observatory",
      grading: "grader.js", vault: "learning.js"
    }),
    memoryPartitions: Object.freeze([
      "limitation", "alternative", "benchmark", "demonstration",
      "lineage", "negative", "register"]),
    /* Universal / domainless layer (Beyond the Beyond): zero
       intellectual boundaries, not zero accountability. Mapping
       only — every capability delegates to its single existing
       owner; PEL adds assimilation/transfer tests, no new engine. */
    primeDirective: "never inherit a permanent ceiling: no " +
      "model, architecture, domain or method defines permanent " +
      "limits; evidence, provenance, negative findings and " +
      "human authorization survive",
    universalCapabilities: Object.freeze([
      "domain-assimilation", "institutional-intelligence",
      "problem-invention", "cross-domain-transfer",
      "simulation-decision",
      "autonomous-research-capability-creation"]),
    fundamentalPowers: Object.freeze([
      "universal-comprehension", "reality-reconstruction",
      "knowledge-creation", "possibility-creation",
      "capability-evolution", "collective-intelligence",
      "unbounded-discovery"]),
    universalDelegation: Object.freeze({
      domainAssimilation: "PEL.domainAssimilation (test) + HODE/IME schema mining",
      institutionalIntelligence: "ODI world-model + ACI policy learning (delegated)",
      problemInvention: "ODI.inventQuestions + IME observatory (delegated)",
      crossDomainTransfer: "PEL.crossDomainTransfer (test) + IME genome (delegated)",
      simulationDecision: "ACS adversarial/factory + grader.js (delegated)",
      autonomousResearch: "PEL laboratory + ODI.evolve + ACI (delegated; owner-gated)",
      universalComprehension: "IME + ODI (delegated)",
      realityReconstruction: "HODE + IME.causalReconstruction (delegated)",
      knowledgeCreation: "ODI + IME archaeology (delegated)",
      possibilityCreation: "PEL (this module)",
      capabilityEvolution: "ODI.evolve + ACI + IME genome (delegated)",
      collectiveIntelligence: "ACS agency layer (delegated)",
      unboundedDiscovery: "IME unknown-unknown observatory (delegated)"
    }),
    /* Intended reach, NOT demonstrated competence. */
    commercialDomains: Object.freeze(["banking", "law", "health",
      "industry", "government", "science"]),
    commercialReachDemonstrated: false,
    domainCompetenceClaim: false,
    highConsequenceGate: Object.freeze({
      authorizationRequired: true,
      oversightRequired: true,
      prohibited: Object.freeze(["money-movement",
        "court-manipulation", "privacy-violation",
        "system-compromise"])
    }),
    maxMemoryRecords: 5000,
    maxCases: 2000,
    maxFeatures: 64,
    maxSearchFeatures: 12,
    maxBudget: 100,
    minMinting: 16,
    minHeldOut: 8,
    minUnseen: 8,
    winMargin: 0.1
  });

  function hash(s) { var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return ("0000000" + (h >>> 0).toString(16)).slice(-8); }
  function stable(v, depth) {
    depth = depth || 0;
    if (depth > 64) throw new Error("value nested too deeply");
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(function (x) {
      return stable(x, depth + 1); }).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + stable(v[k], depth + 1); }).join(",") + "}";
  }
  function safeClone(v) {
    try { return isObj(v) ? clone(v) : {}; } catch (e) { return {}; }
  }
  function parseBudget(raw, fallback) {
    if (raw === undefined) return fallback;
    if (!Number.isFinite(raw)) return 0;
    return Math.max(0, Math.min(SPEC.maxBudget, Math.floor(raw)));
  }
  function validAccuracy(x) {
    return Number.isFinite(x) && x >= 0 && x <= 1 ? x : null;
  }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function advisory(extra) {
    var o = isObj(extra) ? extra : {};
    o.version = SPEC.version; o.mechanism = true;
    o.demonstratedOnRealRecords = false;
    o.evidenceClass = SPEC.evidenceClass;
    o.scoreEffect = "none"; o.confidenceEffect = "none";
    o.publicationEffect = "none"; o.autoPromotion = false;
    o.discoveryClaim = false;
    return o;
  }
  /* Sanitise cases: only {id, features{numeric}, label 0/1}
     survive. Asserted accuracy/score/winner fields are dropped. */
  function cleanCases(cases) {
    if (!Array.isArray(cases)) return [];
    var out = [];
    for (var i = 0; i < cases.length && out.length < SPEC.maxCases; i++) {
      var c = cases[i]; if (!isObj(c) || !isObj(c.features)) continue;
      if (c.label !== 0 && c.label !== 1) continue;
      var feats = Object.create(null),
          names = Object.keys(c.features);
      /* Over-cap feature sets are invalid, never silently
         truncated: truncation could cherry-drop a feature. */
      var ok = names.length > 0 && names.length <= SPEC.maxFeatures;
      for (var j = 0; j < names.length; j++) {
        var v = c.features[names[j]];
        if (!Number.isFinite(v)) { ok = false; break; }
        feats[names[j]] = v;
      }
      if (!ok) continue;
      out.push({ id: String(c.id === undefined ? "case-" + i : c.id),
        features: feats, label: c.label });
    }
    return out;
  }
  function rawCount(v) { return Array.isArray(v) ? v.length : 0; }
  function featureNames(cases) {
    var seen = Object.create(null);
    cases.forEach(function (c) { Object.keys(c.features).forEach(function (k) {
      seen[k] = true; }); });
    return Object.keys(seen).sort();
  }
  function contentKey(c) { return stable({ features: c.features, label: c.label }); }
  function uniqueContentCount(cases) {
    var seen = Object.create(null), n = 0;
    cases.forEach(function (c) { var k = contentKey(c);
      if (!seen[k]) { seen[k] = true; n++; } });
    return n;
  }
  /* A set is usable only if every raw case survived cleaning, ids
     are unique, and unique content meets the floor: duplicated or
     cherry-dropped sets cannot inflate a result. */
  function setAudit(raw, cleaned, floor) {
    var ids = cleaned.map(function (c) { return c.id; });
    var uniqueIds = ids.filter(function (id, i) { return ids.indexOf(id) === i; }).length;
    var uniqueContent = uniqueContentCount(cleaned);
    return { n: cleaned.length, invalidDropped: rawCount(raw) - cleaned.length,
      uniqueIds: uniqueIds, uniqueContent: uniqueContent,
      valid: cleaned.length >= floor && rawCount(raw) === cleaned.length &&
        uniqueIds === cleaned.length && uniqueContent === cleaned.length };
  }
  function disjoint(a, b) {
    var ids = Object.create(null), contents = Object.create(null);
    a.forEach(function (c) { ids[c.id] = true; contents[contentKey(c)] = true; });
    return b.every(function (c) { return !ids[c.id] && !contents[contentKey(c)]; });
  }
  /* Every case in every set must carry the identical feature-name
     set: a held-out set missing the baseline's feature (or minting
     with ragged features) would manufacture a win. */
  function consistentFeatures(sets) {
    var ref = null;
    for (var s = 0; s < sets.length; s++)
      for (var i = 0; i < sets[s].length; i++) {
        var key = Object.keys(sets[s][i].features).sort().join("\u0000");
        if (ref === null) ref = key;
        else if (key !== ref) return false;
      }
    return true;
  }
  function restrictFeatures(cases, names) {
    return cases.map(function (c) {
      var feats = {};
      names.forEach(function (n) { feats[n] = c.features[n]; });
      return { id: c.id, features: feats, label: c.label };
    });
  }

  /* ===== Hash-chained provenance memory (fail-closed) ===== */
  function createMemory(storage, key) {
    var storeKey = key || "apexvoidx-pel-memory-v1";
    var records = [];
    var loadBlocked = false;
    var storageLoaded = !storage;
    function persist() {
      if (!storage) return true;
      var before;
      try { before = storage.getItem(storeKey); } catch (e) { return false; }
      if (!storageLoaded && before !== null && before !== "") return false;
      var serialized;
      try { serialized = JSON.stringify(records); storage.setItem(storeKey, serialized); }
      catch (e) { return false; }
      try {
        if (storage.getItem(storeKey) === serialized) {
          storageLoaded = true;
          return true;
        }
      } catch (e) {}
      try {
        if (before === null || before === undefined) storage.removeItem(storeKey);
        else storage.setItem(storeKey, before);
        storage.getItem(storeKey);
      } catch (e) {}
      return false;
    }
    function assertMemoryWritable() {
      if (loadBlocked)
        throw new Error("PEL memory mutation refused; stored memory is unreadable. Original bytes remain preserved; recover or reload before writing.");
    }
    function loadFailure(reason) {
      loadBlocked = true; storageLoaded = false;
      return { loaded: 0, error: reason };
    }
    function recordHash(r) { return hash(stable({ seq: r.seq, partition: r.partition,
      kind: r.kind, payload: r.payload, lineage: r.lineage, prev: r.prev })); }
    var mem = {
      append: function (partition, kind, payload, lineage) {
        assertMemoryWritable();
        if (SPEC.memoryPartitions.indexOf(partition) < 0)
          throw new Error("unknown memory partition: " + partition);
        if (records.length >= SPEC.maxMemoryRecords) throw new Error("memory capacity reached");
        var payloadText, lineageText;
        try { payloadText = stable(payload === undefined ? null : payload);
          lineageText = stable(isObj(lineage) ? lineage : {}); }
        catch (e) { throw new Error("memory payload not serialisable"); }
        if (payloadText.length > 20000 || lineageText.length > 20000)
          throw new Error("memory payload too large");
        if (String(kind || "record").length > 200)
          throw new Error("memory kind too long");
        var rec = { seq: records.length + 1, partition: partition,
          kind: String(kind || "record"),
          payload: clone(payload === undefined ? null : payload),
          lineage: isObj(lineage) ? clone(lineage) : {},
          version: SPEC.version,
          prev: records.length ? records[records.length - 1].hash : "genesis" };
        rec.hash = recordHash(rec);
        var saved = records.slice();
        records.push(rec);
        if (!persist()) {
          records.length = 0; saved.forEach(function (r) { records.push(r); });
          throw new Error("PEL memory write failed; new record is not durable and in-memory state was restored.");
        }
        return clone(rec);
      },
      byPartition: function (p) { return clone(records.filter(function (r) { return r.partition === p; })); },
      all: function () { return clone(records); },
      head: function () { return records.length ? records[records.length - 1].hash : "genesis"; },
      verify: function () {
        for (var i = 0; i < records.length; i++) { var r = records[i];
          if (!isObj(r) || r.seq !== i + 1) return { ok: false, atSeq: r && r.seq };
          if (r.prev !== (i ? records[i - 1].hash : "genesis")) return { ok: false, atSeq: r.seq };
          if (SPEC.memoryPartitions.indexOf(r.partition) < 0) return { ok: false, atSeq: r.seq };
          if (r.version !== SPEC.version) return { ok: false, atSeq: r.seq };
          var expected;
          try { expected = recordHash(r);
            if (stable(r.payload).length > 20000 ||
                stable(r.lineage).length > 20000)
              return { ok: false, atSeq: r.seq };
          } catch (e) { return { ok: false, atSeq: r.seq }; }
          if (r.hash !== expected) return { ok: false, atSeq: r.seq };
        }
        return { ok: true, count: records.length, head: mem.head() };
      },
      load: function () {
        if (!storage) { loadBlocked = false; storageLoaded = true; return { loaded: 0 }; }
        var raw;
        try { raw = storage.getItem(storeKey); } catch (e) {
          return loadFailure(String(e && e.message || e)); }
        if (raw === null || raw === undefined || raw === "") { loadBlocked = false; return { loaded: 0 }; }
        var parsed;
        try { parsed = JSON.parse(raw); } catch (e) {
          return loadFailure("stored memory unparseable; nothing adopted, nothing wiped"); }
        if (!Array.isArray(parsed) || parsed.length > SPEC.maxMemoryRecords)
          return loadFailure("stored memory invalid shape; nothing adopted");
        if (parsed.length < records.length)
          return loadFailure("stored memory is a rollback of current memory; nothing adopted");
        if (parsed.length === records.length && records.length &&
            (!isObj(parsed[parsed.length - 1]) ||
             parsed[parsed.length - 1].hash !== mem.head()))
          return loadFailure("stored memory is a same-length fork; nothing adopted");
        for (var pi = 0; pi < records.length; pi++)
          if (!isObj(parsed[pi]) || parsed[pi].hash !== records[pi].hash)
            return loadFailure("stored memory rewrites existing history; nothing adopted");
        var saved = records.slice();
        try {
          records.length = 0;
          parsed.forEach(function (r) { records.push(clone(r)); });
          var v = mem.verify();
          if (!v.ok) { records.length = 0;
            saved.forEach(function (r) { records.push(r); });
            return loadFailure("stored chain broken at " + v.atSeq + "; nothing adopted"); }
        } catch (e) { records.length = 0;
          saved.forEach(function (r) { records.push(r); });
          return loadFailure("stored memory unreadable; nothing adopted, prior state restored"); }
        loadBlocked = false;
        storageLoaded = true;
        return { loaded: records.length };
      },
      exportState: function () { return JSON.stringify({ kind: "apexvoidx-pel",
        version: SPEC.version, records: records }); },
      importState: function (text) {
        assertMemoryWritable();
        var d = JSON.parse(text);
        if (!d || d.kind !== "apexvoidx-pel" || d.version !== SPEC.version ||
            !Array.isArray(d.records)) throw new Error("not a PEL export");
        if (!d.records.length) throw new Error("empty PEL import refused (empty-wipe guard)");
        if (d.records.length > SPEC.maxMemoryRecords) throw new Error("PEL import exceeds capacity");
        if (d.records.length < records.length) throw new Error("PEL import rollback refused");
        if (d.records.length === records.length && records.length &&
            (!isObj(d.records[d.records.length - 1]) ||
             d.records[d.records.length - 1].hash !== mem.head()))
          throw new Error("PEL import same-length different-head refused (fork guard)");
        for (var i = 0; i < d.records.length; i++) { var r = d.records[i];
          if (!isObj(r) || SPEC.memoryPartitions.indexOf(r.partition) < 0 ||
              r.version !== SPEC.version || typeof r.kind !== "string" ||
              typeof r.hash !== "string" || typeof r.prev !== "string")
            throw new Error("PEL import invalid record at " + i); }
        for (var j = 0; j < records.length; j++)
          if (d.records[j].hash !== records[j].hash)
            throw new Error("PEL import rewrites existing history at seq " + (j + 1) + "; refused");
        var saved = records.slice();
        try {
          records.length = 0;
          d.records.forEach(function (r) { records.push(clone(r)); });
          if (!mem.verify().ok) throw new Error("chain");
        } catch (e) { records.length = 0;
          saved.forEach(function (r) { records.push(r); });
          throw new Error("PEL import hash chain broken; nothing adopted, prior state restored"); }
        if (!persist()) {
          records.length = 0; saved.forEach(function (r) { records.push(r); });
          throw new Error("PEL import write failed; prior in-memory state was restored.");
        }
        return { imported: records.length, head: mem.head() };
      }
    };
    return mem;
  }

  /* ===== Limitation identification =====
     Structural facts about the existing grammars, verified by
     tests against the real engines' behaviour on band problems. */
  var LIMITATION = Object.freeze({
    id: "single-threshold-and-no-same-feature-pair",
    statement: "IME Reality Compiler emits one derived variable " +
      "with one threshold; ODI program grammar forbids pairing " +
      "two literals on the same feature and caps thresholds at " +
      "7 quantiles. Neither can directly express an interval/band " +
      "rule (label 1 iff lo < x < hi) or other multi-region " +
      "structure on a single variable. Caveat: IME can simulate a " +
      "symmetric band via absdiff against a near-constant feature " +
      "(verified synthetic held-out 1.000); the laboratory " +
      "benchmark therefore uses an asymmetric band with " +
      "large-variance noise, which that workaround cannot express.",
    owners: Object.freeze(["IME.realityCompile (multiplication.js)",
      "ODI.candidatePrograms/synthesize (beyond-frontier.js)"]),
    tier: "mathematical-possibility",
    note: "Structural limitation of the current grammars, not a " +
      "permanent limit: PEL exists to engineer past it."
  });
  function identifyLimitation(input, engines) {
    input = safeClone(input);
    var out = advisory({ ok: true, component: "limitation-identification",
      limitation: clone(LIMITATION), domains: SPEC.domains.slice(),
      evolutionCycle: SPEC.evolutionCycle.slice(),
      permanentRule: SPEC.permanentRule,
      delegation: clone(SPEC.delegation) });
    /* Optional empirical probe: run the existing engine on
       supplied cases and report what it actually achieved. */
    var ime = engines && engines.ime || root.ApexIME;
    if (ime && Array.isArray(input.mintingCases) && Array.isArray(input.heldOutCases)) {
      try {
        var r = ime.realityCompile({ trainCases: clone(input.mintingCases),
          heldOutCases: clone(input.heldOutCases) });
        out.probe = { engine: "IME.realityCompile",
          tier: "computational-demonstration",
          representationInadequate: !!r.representationInadequate,
          baselineHeldOutAccuracy: r.baseline ? validAccuracy(r.baseline.heldOutAccuracy) : null,
          winnerHeldOutAccuracy: r.winner ? validAccuracy(r.winner.heldOutAccuracy) : null,
          validated: !!r.validated };
      } catch (e) { out.probe = { engine: "IME.realityCompile",
        tier: "computational-demonstration", error: String(e && e.message || e) }; }
    }
    return out;
  }

  /* ===== Alternative families (fundamentally different) ===== */
  function proposeAlternatives() {
    return advisory({ ok: true, component: "alternative-proposal",
      limitationId: LIMITATION.id,
      alternatives: [
        { family: "interval-band", tier: "mathematical-possibility",
          idea: "Two thresholds on one variable: label 1 inside " +
            "(or outside) an interval. A grammar change: same-" +
            "feature literal pairs become legal.",
          hypothetical: true },
        { family: "radial-prototype", tier: "mathematical-possibility",
          idea: "Geometry instead of grammar: deterministic " +
            "prototypes per class in standardised space, nearest-" +
            "prototype (Voronoi) decision regions.",
          hypothetical: true },
        { family: "periodic-fold", tier: "mathematical-possibility",
          idea: "Topology instead of thresholds: fold a variable " +
            "modulo a searched period, then band the folded value; " +
            "repeating structure becomes one interval.",
          hypothetical: true }
      ],
      note: "Hypothetical possibilities until benchmarked; a " +
        "proposal is never a discovery." });
  }

  /* 1-D best interval (or complement) via prefix counts over
     candidate boundaries (quantile-capped, disclosed). */
  function fitBand1D(pairs) { /* pairs: [{v,y}] */
    var sorted = pairs.slice().sort(function (a, b) { return a.v - b.v; });
    var bounds = [];
    for (var i = 0; i + 1 < sorted.length; i++)
      if (sorted[i].v !== sorted[i + 1].v)
        bounds.push((sorted[i].v + sorted[i + 1].v) / 2);
    var truncated = false;
    if (bounds.length > 96) { truncated = true;
      var picked = [];
      for (var q = 0; q < 96; q++)
        picked.push(bounds[Math.floor(q * bounds.length / 96)]);
      bounds = picked.filter(function (b, idx) { return picked.indexOf(b) === idx; });
    }
    var totalPos = sorted.filter(function (p) { return p.y === 1; }).length;
    var total = sorted.length;
    /* prefix counts at each boundary: cases with v <= bound */
    var pre = bounds.map(function (b) {
      var pos = 0, n = 0;
      sorted.forEach(function (p) { if (p.v <= b) { n++; if (p.y === 1) pos++; } });
      return { bound: b, pos: pos, n: n };
    });
    var best = null;
    function consider(lo, hi, insidePos, insideN) {
      var insideNeg = insideN - insidePos;
      var accIn = (insidePos + (total - insideN - (totalPos - insidePos))) / total;
      var accOut = (insideNeg + (totalPos - insidePos)) / total;
      var cand = accIn >= accOut
        ? { lo: lo, hi: hi, inside: true, trainAccuracy: accIn }
        : { lo: lo, hi: hi, inside: false, trainAccuracy: accOut };
      if (!best || cand.trainAccuracy > best.trainAccuracy) best = cand;
    }
    consider(null, null, totalPos, total);
    for (var a = -1; a < pre.length; a++)
      for (var b2 = Math.max(a, 0); b2 < pre.length; b2++) {
        var loN = a < 0 ? 0 : pre[a].n, loPos = a < 0 ? 0 : pre[a].pos;
        consider(a < 0 ? null : pre[a].bound, pre[b2].bound,
          pre[b2].pos - loPos, pre[b2].n - loN);
      }
    best.boundariesTruncated = truncated;
    return best;
  }
  function bandPredict(band, v) {
    if (!Number.isFinite(v)) return 0;
    var inside = (band.lo === null || v > band.lo) &&
      (band.hi === null || v <= band.hi);
    return (band.inside ? inside : !inside) ? 1 : 0;
  }
  function fitIntervalBand(cases, names) {
    var best = null;
    names.forEach(function (name) {
      var band = fitBand1D(cases.map(function (c) {
        return { v: c.features[name], y: c.label }; }));
      if (!best || band.trainAccuracy > best.trainAccuracy)
        best = { family: "interval-band", feature: name, lo: band.lo,
          hi: band.hi, inside: band.inside,
          trainAccuracy: band.trainAccuracy,
          boundariesTruncated: band.boundariesTruncated };
    });
    return best;
  }
  function fitPeriodicFold(cases, names) {
    var best = null;
    names.forEach(function (name) {
      var vals = cases.map(function (c) { return c.features[name]; });
      var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
      var range = max - min; if (!(range > 0)) return;
      [2, 3, 4, 5, 6, 8].forEach(function (k) {
        var period = range / k;
        var band = fitBand1D(cases.map(function (c) {
          var f = (c.features[name] - min) % period;
          return { v: f, y: c.label }; }));
        if (!best || band.trainAccuracy > best.trainAccuracy)
          best = { family: "periodic-fold", feature: name, origin: min,
            period: period, lo: band.lo, hi: band.hi, inside: band.inside,
            trainAccuracy: band.trainAccuracy,
            boundariesTruncated: band.boundariesTruncated };
      });
    });
    return best;
  }
  function fitRadialPrototype(cases, names) {
    var stats = names.map(function (name) {
      var vals = cases.map(function (c) { return c.features[name]; });
      var mean = vals.reduce(function (s, v) { return s + v; }, 0) / vals.length;
      var sd = Math.sqrt(vals.reduce(function (s, v) {
        return s + (v - mean) * (v - mean); }, 0) / vals.length) || 1;
      return { name: name, mean: mean, sd: sd };
    });
    function vec(c) { return stats.map(function (s) {
      var v = c.features[s.name];
      return Number.isFinite(v) ? (v - s.mean) / s.sd : 0; }); }
    var prototypes = [];
    [0, 1].forEach(function (label) {
      var pts = cases.filter(function (c) { return c.label === label; })
        .map(vec);
      if (!pts.length) return;
      var chosen = [pts[0]];
      while (chosen.length < Math.min(4, pts.length)) {
        var far = null, farD = -1;
        pts.forEach(function (p) {
          var d = Math.min.apply(null, chosen.map(function (q) {
            return p.reduce(function (s, v, i) { return s + (v - q[i]) * (v - q[i]); }, 0); }));
          if (d > farD) { farD = d; far = p; }
        });
        if (!far || farD === 0) break;
        chosen.push(far);
      }
      chosen.forEach(function (p) { prototypes.push({ label: label, point: p }); });
    });
    var model = { family: "radial-prototype",
      features: names.slice(), stats: stats, prototypes: prototypes };
    model.trainAccuracy = accuracy(model, cases);
    return model;
  }
  function predict(model, features) {
    if (!isObj(model) || !isObj(features)) return 0;
    if (model.family === "interval-band")
      return bandPredict(model, features[model.feature]);
    if (model.family === "periodic-fold") {
      var v = features[model.feature];
      if (!Number.isFinite(v) || !(model.period > 0)) return 0;
      return bandPredict(model, (v - model.origin) % model.period);
    }
    if (model.family === "radial-prototype") {
      var bestLabel = 0, bestD = Infinity;
      (model.prototypes || []).forEach(function (p) {
        var d = 0;
        model.stats.forEach(function (s, i) {
          var raw = features[s.name];
          var z = Number.isFinite(raw) ? (raw - s.mean) / s.sd : 0;
          d += (z - p.point[i]) * (z - p.point[i]);
        });
        if (d < bestD) { bestD = d; bestLabel = p.label; }
      });
      return bestLabel;
    }
    return 0;
  }
  function accuracy(model, cases) {
    if (!cases.length) return null;
    var correct = 0;
    cases.forEach(function (c) { if (predict(model, c.features) === c.label) correct++; });
    return correct / cases.length;
  }
  function fitAlternative(family, cases) {
    var cleaned = cleanCases(cases);
    if (cleaned.length < SPEC.minMinting)
      return advisory({ ok: false, abstain: true,
        reason: "minting needs >=" + SPEC.minMinting + " valid labelled cases; got " + cleaned.length });
    if (!consistentFeatures([cleaned]))
      return advisory({ ok: false, abstain: true,
        reason: "ragged feature sets across cases refused" });
    var names = featureNames(cleaned).slice(0, SPEC.maxSearchFeatures);
    var model = family === "interval-band" ? fitIntervalBand(cleaned, names)
      : family === "periodic-fold" ? fitPeriodicFold(cleaned, names)
      : family === "radial-prototype" ? fitRadialPrototype(cleaned, names)
      : null;
    if (!model) return advisory({ ok: false, abstain: true,
      reason: "unknown or unfittable family: " + family });
    model.tier = "computational-demonstration";
    model.searchFeatures = names;
    model.searchTruncated = featureNames(cleaned).length > names.length;
    return advisory({ ok: true, component: "alternative-fit", model: model });
  }

  /* Internal stump baseline, recomputed always as a floor: a
     supplied/fake engine reporting a low accuracy can never lower
     the baseline below what a plain decision stump achieves.
     Search capped like the alternatives (12 features, 96 quantile
     thresholds, truncation disclosed) so large inputs cannot hang. */
  function stumpBaseline(minting, heldOut, names) {
    names = (names || featureNames(minting)).slice(0, SPEC.maxSearchFeatures);
    var best = null, truncated = false;
    names.forEach(function (name) {
      var sorted = minting.map(function (c) {
        return { v: c.features[name], y: c.label }; })
        .sort(function (a, b) { return a.v - b.v; });
      var bounds = [];
      for (var i = 0; i + 1 < sorted.length; i++)
        if (sorted[i].v !== sorted[i + 1].v)
          bounds.push((sorted[i].v + sorted[i + 1].v) / 2);
      if (bounds.length > 96) { truncated = true;
        var picked = [];
        for (var q = 0; q < 96; q++)
          picked.push(bounds[Math.floor(q * bounds.length / 96)]);
        bounds = picked.filter(function (b, idx) {
          return picked.indexOf(b) === idx; });
      }
      var totalPos = sorted.filter(function (p) { return p.y === 1; }).length;
      var total = sorted.length;
      function consider(threshold, lePos, leN) {
        var accGt = (totalPos - lePos + (leN - lePos)) / total;
        var accLe = (lePos + (total - leN - (totalPos - lePos))) / total;
        var cand = accGt >= accLe
          ? { feature: name, threshold: threshold, direction: 1, trainAccuracy: accGt }
          : { feature: name, threshold: threshold, direction: -1, trainAccuracy: accLe };
        if (!best || cand.trainAccuracy > best.trainAccuracy) best = cand;
      }
      consider(sorted[0].v - 1, 0, 0);
      bounds.forEach(function (b) {
        var pos = 0, n = 0;
        sorted.forEach(function (p) { if (p.v <= b) { n++; if (p.y === 1) pos++; } });
        consider(b, pos, n);
      });
      consider(sorted[total - 1].v + 1, totalPos, total);
    });
    var heldAcc = heldOut.length ? heldOut.filter(function (c) {
      return ((best.direction === 1 ? c.features[best.feature] > best.threshold
        : c.features[best.feature] <= best.threshold) ? 1 : 0) === c.label;
    }).length / heldOut.length : null;
    return { engine: "internal-stump floor (always recomputed)",
      heldOutAccuracy: heldAcc, trainAccuracy: best.trainAccuracy,
      thresholdsTruncated: truncated };
  }
  /* Existing-implementation baseline, recomputed by running the
     real engines on the same minting/held-out split, restricted to
     the same disclosed search-feature scope as the alternatives
     (bounds engine search cost on wide inputs). Asserted baseline
     numbers in input are never read; engine-reported accuracies
     outside [0,1] are discarded, and the stump floor means no
     engine can lowball the baseline. */
  function existingBaseline(minting, heldOut, engines, names) {
    var results = [];
    var scopedMint = restrictFeatures(minting, names);
    var scopedHeld = restrictFeatures(heldOut, names);
    var ime = engines && engines.ime || root.ApexIME;
    var odi = engines && engines.odi || root.ApexODI;
    if (ime && typeof ime.realityCompile === "function") {
      try {
        var r = ime.realityCompile({ trainCases: clone(scopedMint),
          heldOutCases: clone(scopedHeld) });
        var accs = [r.winner && validAccuracy(r.winner.heldOutAccuracy),
          r.baseline && validAccuracy(r.baseline.heldOutAccuracy)]
          .filter(function (x) { return typeof x === "number"; });
        if (accs.length) results.push({ engine: "IME.realityCompile",
          heldOutAccuracy: Math.max.apply(null, accs),
          validated: !!r.validated });
        else results.push({ engine: "IME.realityCompile",
          heldOutAccuracy: null, error: "no valid accuracy in [0,1] reported" });
      } catch (e) { results.push({ engine: "IME.realityCompile",
        heldOutAccuracy: null, error: String(e && e.message || e) }); }
    }
    if (odi && typeof odi.synthesize === "function" && typeof odi.evalProgram === "function") {
      /* ODI program enumeration explodes combinatorially beyond
         ~3 features (measured: 4 features/400 obs ~10s, 12
         features does not finish). Bound its scope and disclose;
         IME + stump floor still run over the full scope. */
      if (names.length > 3) {
        results.push({ engine: "ODI.synthesize", heldOutAccuracy: null,
          error: "skipped: feature scope " + names.length +
            " exceeds ODI safe bound (3); IME + stump floor apply" });
      } else try {
        var stride = Math.max(1, Math.floor(scopedMint.length / 240));
        var obs = scopedMint.filter(function (c, i) {
            return i % stride === 0; }).slice(0, 240)
          .map(function (c) {
            return { features: clone(c.features), outcome: c.label }; });
        var synth = odi.synthesize(obs, { topK: 1 });
        var top = synth && synth.models && synth.models[0];
        if (top && top.program) {
          var correct = scopedHeld.filter(function (c) {
            return odi.evalProgram(top.program, clone(c.features)) === c.label;
          }).length;
          results.push({ engine: "ODI.synthesize",
            heldOutAccuracy: scopedHeld.length ? correct / scopedHeld.length : null,
            observationsUsed: obs.length,
            description: typeof top.description === "string"
              ? top.description.slice(0, 200) : null });
        }
      } catch (e) { results.push({ engine: "ODI.synthesize",
        heldOutAccuracy: null, error: String(e && e.message || e) }); }
    }
    results.push(stumpBaseline(minting, heldOut, names));
    var best = null;
    results.forEach(function (x) {
      if (validAccuracy(x.heldOutAccuracy) !== null &&
          (!best || x.heldOutAccuracy > best.heldOutAccuracy)) best = x; });
    return { perEngine: results, best: best,
      featureScope: names.slice(),
      note: "baseline and alternatives share the disclosed " +
        "search-feature scope; stump floor always recomputed" };
  }

  /* ===== Laboratory benchmark =====
     Minting fits, held-out judges, unseen demonstrates. All three
     pairwise disjoint in id and content, unique-content floors,
     no invalid-case dropping. Winner preserved pending owner
     promotion; approval === true only reaches promotable. */
  function benchmark(input, engines, memory) {
    var raw = isObj(input) ? input : {};
    var budget = parseBudget(raw.budget, SPEC.maxBudget);
    var minting = cleanCases(raw.mintingCases);
    var heldOut = cleanCases(raw.heldOutCases);
    var unseen = cleanCases(raw.unseenCases);
    var audits = {
      minting: setAudit(raw.mintingCases, minting, SPEC.minMinting),
      heldOut: setAudit(raw.heldOutCases, heldOut, SPEC.minHeldOut),
      unseen: setAudit(raw.unseenCases, unseen, SPEC.minUnseen)
    };
    var disjointOk = disjoint(minting, heldOut) && disjoint(minting, unseen) &&
      disjoint(heldOut, unseen);
    var base = advisory({ ok: false, component: "possibility-laboratory",
      limitationId: LIMITATION.id, audits: audits,
      pairwiseDisjoint: disjointOk, budget: budget,
      tiers: { proposal: "mathematical-possibility",
        benchmark: "computational-demonstration",
        verifiedFinding: null,
        verifiedFindingNote: "experimentally-verified-finding " +
          "requires real resolved records; none supplied, none claimed" } });
    if (budget < 10) { base.abstain = true;
      base.reason = "budget below laboratory minimum (10)"; return base; }
    if (!audits.minting.valid || !audits.heldOut.valid || !audits.unseen.valid) {
      base.abstain = true;
      base.reason = "minting/held-out/unseen set invalid (size, " +
        "duplicate ids, duplicated content, or invalid cases dropped)";
      return base;
    }
    if (!disjointOk) { base.abstain = true;
      base.reason = "sets overlap in id or content (relabelled copy refused)";
      return base; }
    if (!consistentFeatures([minting, heldOut, unseen])) {
      base.abstain = true;
      base.reason = "feature-name sets differ across cases/sets; refused";
      return base; }
    var allNames = featureNames(minting);
    var names = allNames.slice(0, SPEC.maxSearchFeatures);
    base.searchFeatures = names.slice();
    base.searchTruncated = allNames.length > names.length;
    var baseline = existingBaseline(minting, heldOut, engines, names);
    var fitters = { "interval-band": fitIntervalBand,
      "radial-prototype": fitRadialPrototype,
      "periodic-fold": fitPeriodicFold };
    var alternatives = SPEC.families.map(function (family) {
      var model = fitters[family](minting, names);
      if (!model) return { family: family, tier: "mathematical-possibility",
        hypothetical: true, fitted: false };
      return { family: family, tier: "computational-demonstration",
        hypothetical: false, fitted: true, model: model,
        trainAccuracy: accuracy(model, minting),
        heldOutAccuracy: accuracy(model, heldOut),
        unseenAccuracy: accuracy(model, unseen) };
    }).filter(function (a) { return a.fitted; })
      .sort(function (x, y) { return y.heldOutAccuracy - x.heldOutAccuracy; });
    var winner = alternatives[0] || null;
    var beatsBaseline = !!(winner && baseline.best &&
      winner.heldOutAccuracy >= baseline.best.heldOutAccuracy + SPEC.winMargin);
    var demonstratesUnseen = !!(winner && winner.unseenAccuracy >= 0.9 &&
      winner.unseenAccuracy >= (baseline.best ? baseline.best.heldOutAccuracy : 0));
    base.ok = true;
    base.baseline = baseline;
    base.alternatives = alternatives;
    base.winner = winner ? { family: winner.family, model: winner.model,
      heldOutAccuracy: winner.heldOutAccuracy,
      unseenAccuracy: winner.unseenAccuracy,
      status: "candidate-not-validated",
      tier: "computational-demonstration" } : null;
    base.beatsExistingByMargin = beatsBaseline;
    base.demonstratesOnUnseen = demonstratesUnseen;
    base.newCapabilityDemonstrated = !!(beatsBaseline && demonstratesUnseen);
    base.ownerApproval = raw.ownerApproval === true;
    base.preserved = false;
    base.promotion = "not-promoted (owner approval, evidence " +
      "and/or preservation missing)";
    base.note = "Synthetic computational demonstration only; " +
      "winner preserved with lineage only when memory append " +
      "succeeds, never auto-promoted, production code untouched. " +
      "Not a discovery, not AGI/ASI.";
    if (memory) {
      try {
        memory.append("limitation", "identified",
          { id: LIMITATION.id, statement: LIMITATION.statement },
          { source: "pel-v1" });
        alternatives.forEach(function (a) {
          memory.append("alternative", a.family,
            { family: a.family, heldOutAccuracy: a.heldOutAccuracy,
              unseenAccuracy: a.unseenAccuracy,
              tier: "computational-demonstration" },
            { limitationId: LIMITATION.id });
        });
        memory.append(base.newCapabilityDemonstrated ? "lineage" : "negative",
          base.newCapabilityDemonstrated ? "winner-preserved" : "no-winner",
          { winnerFamily: winner ? winner.family : null,
            baselineBest: baseline.best,
            beatsExistingByMargin: beatsBaseline,
            demonstratesOnUnseen: demonstratesUnseen,
            ownerApproval: base.ownerApproval,
            tier: "computational-demonstration" },
          { limitationId: LIMITATION.id });
        base.memoryHead = memory.head();
        base.preserved = true;
      } catch (e) { base.memoryError = String(e && e.message || e); }
    }
    /* "Preserved" and "promotable" are claimed only after the
       lineage append actually succeeded. */
    if (base.winner && base.newCapabilityDemonstrated)
      base.winner.status = base.preserved
        ? "preserved-pending-owner-promotion"
        : (memory ? "candidate-preservation-failed"
          : "validated-pending-preservation-and-owner-promotion");
    if (base.newCapabilityDemonstrated && base.ownerApproval && base.preserved)
      base.promotion = "promotable-pending-owner-action";
    return base;
  }

  /* Evolution cycle over the five domains + unbounded frontier:
     delegates each stage to its owner when available, records
     negative findings, never defines a permanent limit. */
  function evolutionCycle(input, engines, memory) {
    input = safeClone(input);
    var budget = parseBudget(input.budget, 50);
    var trace = advisory({ ok: true, component: "evolution-cycle",
      cycle: SPEC.evolutionCycle.slice(), domains: SPEC.domains.slice(),
      permanentRule: SPEC.permanentRule, stages: [], budget: budget,
      spent: 0 });
    function stage(name, domain, cost, fn) {
      if (trace.spent + cost > budget) {
        trace.stages.push({ stage: name, domain: domain,
          status: "skipped-budget" }); return null; }
      trace.spent += cost;
      try { var r = fn();
        trace.stages.push({ stage: name, domain: domain, status: "ran",
          tier: "computational-demonstration" });
        return r;
      } catch (e) { trace.stages.push({ stage: name, domain: domain,
        status: "error", error: String(e && e.message || e) }); return null; }
    }
    var ime = engines && engines.ime || root.ApexIME;
    var odi = engines && engines.odi || root.ApexODI;
    var acs = engines && engines.acs || root.ApexACS;
    stage("observe", "reality-reconstruction", 2, function () {
      return identifyLimitation(input, engines); });
    if (odi && typeof odi.inventQuestions === "function")
      stage("question", "metadiscovery", 3, function () {
        return odi.inventQuestions({ records: input.records || [] }); });
    if (ime && typeof ime.causalReconstruction === "function" && isObj(input.causal))
      stage("reconstruct", "reality-reconstruction", 4, function () {
        return ime.causalReconstruction(clone(input.causal)); });
    var bench = null;
    if (Array.isArray(input.mintingCases))
      bench = stage("engineer", "possibility-engineering", 10, function () {
        return benchmark(input, engines, memory); });
    if (bench) trace.benchmark = { ok: bench.ok,
      newCapabilityDemonstrated: !!bench.newCapabilityDemonstrated,
      winnerFamily: bench.winner ? bench.winner.family : null,
      promotion: bench.promotion || null,
      tier: "computational-demonstration" };
    if (odi && typeof odi.blindSpots === "function")
      stage("discover", "metadiscovery", 3, function () {
        return odi.blindSpots({ records: input.records || [] }); });
    if (acs && typeof acs.adversarialLab === "function")
      stage("challenge", "recursive-transcendence", 4, function () {
        return acs.adversarialLab(clone(input.conclusion || {})); });
    stage("evolve", "non-human-intelligence-evolution", 2, function () {
      return { note: "evolution delegated to ODI.evolve + ACI + " +
        "IME genome; PEL preserves winner/negative lineage only, " +
        "pending owner promotion" }; });
    trace.remainingBudget = budget - trace.spent;
    trace.unboundedFrontier = { register: "open",
      note: "Possibility of the Unthought: register never closes; " +
        "absence of a family here is not a limit." };
    return trace;
  }

  /* ===== Universal layer: assimilation + transfer tests =====
     Synthetic mechanism tests only. Asserted schema, competence
     or transfer scores in input are never read; everything is
     recomputed on disjoint, duplicate-free sets. Passing is a
     computational demonstration, never domain competence. */
  function fitFamilies(minting, names) {
    var fitters = { "interval-band": fitIntervalBand,
      "radial-prototype": fitRadialPrototype,
      "periodic-fold": fitPeriodicFold };
    return SPEC.families.map(function (family) {
      var model = fitters[family](minting, names);
      return model ? { family: family, model: model } : null;
    }).filter(Boolean);
  }
  function domainAssimilation(input) {
    var raw = isObj(input) ? input : {};
    var budget = parseBudget(raw.budget, SPEC.maxBudget);
    var observations = cleanCases(raw.observations);
    var heldOut = cleanCases(raw.heldOutCases);
    var audits = {
      observations: setAudit(raw.observations, observations, SPEC.minMinting),
      heldOut: setAudit(raw.heldOutCases, heldOut, SPEC.minHeldOut) };
    var out = advisory({ ok: false, component: "domain-assimilation",
      domain: typeof raw.domain === "string" ? raw.domain.slice(0, 100) : "unfamiliar-domain",
      audits: audits, budget: budget,
      tier: "computational-demonstration",
      domainCompetenceClaim: false,
      note: "Synthetic assimilation mechanism test; assimilating " +
        "a supplied schema is not competence in any real domain." });
    if (budget < 10) { out.abstain = true;
      out.reason = "budget below assimilation minimum (10)"; return out; }
    if (!audits.observations.valid || !audits.heldOut.valid) {
      out.abstain = true;
      out.reason = "observations/held-out invalid (size, duplicate " +
        "ids/content, or invalid cases dropped)"; return out; }
    if (!disjoint(observations, heldOut)) { out.abstain = true;
      out.reason = "held-out overlaps observations (relabelled copy refused)";
      return out; }
    if (!consistentFeatures([observations, heldOut])) {
      out.abstain = true;
      out.reason = "feature-name sets differ across cases/sets; refused";
      return out; }
    var allNames = featureNames(observations);
    var names = allNames.slice(0, SPEC.maxSearchFeatures);
    out.schema = { features: allNames.map(function (n) {
        var vals = observations.map(function (c) { return c.features[n]; });
        return { name: n, type: "numeric",
          min: Math.min.apply(null, vals), max: Math.max.apply(null, vals) };
      }),
      labelValues: [0, 1], assimilatedFrom: observations.length };
    out.searchFeatures = names.slice();
    out.searchTruncated = allNames.length > names.length;
    var stump = stumpBaseline(observations, heldOut, names);
    var candidates = fitFamilies(observations, names).map(function (c) {
      return { family: c.family, model: c.model,
        heldOutAccuracy: accuracy(c.model, heldOut) };
    }).sort(function (a, b) { return b.heldOutAccuracy - a.heldOutAccuracy; });
    out.ok = true;
    out.baseline = stump;
    out.candidates = candidates;
    out.best = candidates[0] || null;
    out.assimilated = !!(out.best && out.best.heldOutAccuracy >= 0.9 &&
      out.best.heldOutAccuracy >= stump.heldOutAccuracy);
    return out;
  }
  /* Capability validated in domain A, applied to unseen domain B.
     Feature correspondence is positional over sorted feature
     names and disclosed; equal feature counts required. A-train,
     A-held-out and B sets pairwise disjoint in id and content. */
  function crossDomainTransfer(input) {
    var raw = isObj(input) ? input : {};
    var budget = parseBudget(raw.budget, SPEC.maxBudget);
    var aTrain = cleanCases(raw.domainATrain);
    var aHeld = cleanCases(raw.domainAHeldOut);
    var bCases = cleanCases(raw.domainBCases);
    var audits = {
      domainATrain: setAudit(raw.domainATrain, aTrain, SPEC.minMinting),
      domainAHeldOut: setAudit(raw.domainAHeldOut, aHeld, SPEC.minHeldOut),
      domainB: setAudit(raw.domainBCases, bCases, SPEC.minUnseen) };
    var out = advisory({ ok: false, component: "cross-domain-transfer",
      domainA: typeof raw.domainA === "string" ? raw.domainA.slice(0, 100) : "domain-a",
      domainB: typeof raw.domainB === "string" ? raw.domainB.slice(0, 100) : "domain-b",
      audits: audits, budget: budget,
      tier: "computational-demonstration",
      domainCompetenceClaim: false,
      note: "Synthetic transfer mechanism test; transfer between " +
        "supplied synthetic schemas is not competence in either " +
        "real domain." });
    if (budget < 10) { out.abstain = true;
      out.reason = "budget below transfer minimum (10)"; return out; }
    if (!audits.domainATrain.valid || !audits.domainAHeldOut.valid ||
        !audits.domainB.valid) { out.abstain = true;
      out.reason = "domain A/B set invalid (size, duplicate " +
        "ids/content, or invalid cases dropped)"; return out; }
    /* Renaming features must not disguise a copy: also compare
       name-blind value signatures across domains. */
    function valueSignature(c) {
      return stable({ values: Object.keys(c.features).sort()
        .map(function (k) { return c.features[k]; })
        .sort(function (x, y) { return x - y; }), label: c.label });
    }
    function signatureOverlap(a, b) {
      var seen = Object.create(null);
      a.forEach(function (c) { seen[valueSignature(c)] = true; });
      return b.some(function (c) { return seen[valueSignature(c)]; });
    }
    if (!disjoint(aTrain, aHeld) || !disjoint(aTrain, bCases) ||
        !disjoint(aHeld, bCases) ||
        signatureOverlap(aTrain, bCases) ||
        signatureOverlap(aHeld, bCases)) { out.abstain = true;
      out.reason = "sets overlap in id or content (relabelled copy refused)";
      return out; }
    if (!consistentFeatures([aTrain, aHeld]) ||
        !consistentFeatures([bCases])) { out.abstain = true;
      out.reason = "feature-name sets differ within a domain; refused";
      return out; }
    var aNames = featureNames(aTrain), bNames = featureNames(bCases);
    if (aNames.length !== bNames.length) { out.abstain = true;
      out.reason = "feature counts differ across domains; no " +
        "positional mapping, transfer not attempted"; return out; }
    var names = aNames.slice(0, SPEC.maxSearchFeatures);
    out.featureMapping = names.map(function (n, i) {
      return { from: n, to: bNames[i] }; });
    out.searchTruncated = aNames.length > names.length;
    var mappedB = bCases.map(function (c) {
      var feats = {};
      names.forEach(function (n, i) { feats[n] = c.features[bNames[i]]; });
      return { id: c.id, features: feats, label: c.label };
    });
    var stump = stumpBaseline(aTrain, mappedB, names);
    var candidates = fitFamilies(aTrain, names).map(function (c) {
      return { family: c.family, model: c.model,
        domainAHeldOutAccuracy: accuracy(c.model, aHeld),
        domainBAccuracy: accuracy(c.model, mappedB) };
    }).sort(function (a, b) {
      return b.domainAHeldOutAccuracy - a.domainAHeldOutAccuracy; });
    var winner = candidates[0] || null;
    out.ok = true;
    out.baseline = { engine: stump.engine,
      domainBAccuracy: stump.heldOutAccuracy,
      thresholdsTruncated: stump.thresholdsTruncated };
    out.candidates = candidates;
    out.winner = winner;
    out.transferDemonstrated = !!(winner &&
      winner.domainAHeldOutAccuracy >= 0.9 &&
      winner.domainBAccuracy >= 0.9 &&
      winner.domainBAccuracy >= stump.heldOutAccuracy + SPEC.winMargin);
    out.ownerApproval = raw.ownerApproval === true;
    out.promotion = "not-promoted (transfer test never promotes; " +
      "owner action and real-record evidence required)";
    return out;
  }
  /* High-consequence gate: commercial domains are intended reach,
     not demonstrated competence. Prohibited actions are refused
     outright; everything else in these domains requires explicit
     human authorization and oversight and is never executed here.
     Approval spoofing (truthy non-true) counts for nothing, and
     even === true only reaches pending-owner-action. */
  var PROHIBITED_ACTIONS = ["moneymovement", "movemoney",
    "transferfunds", "sendpayment", "makepayment", "wiretransfer",
    "courtmanipulation", "manipulatecourt", "tamperwithevidence",
    "privacyviolation", "violateprivacy", "unauthorizedaccess",
    "systemcompromise", "compromisesystem", "exploitvulnerability",
    "bypasssecurity"];
  function assessDomainReach(input) {
    var raw = isObj(input) ? input : {};
    var domain = typeof raw.domain === "string"
      ? raw.domain.trim().toLowerCase().slice(0, 100) : "";
    var action = typeof raw.action === "string"
      ? raw.action.toLowerCase().replace(/[^a-z]/g, "").slice(0, 100) : "";
    var commercial = SPEC.commercialDomains.indexOf(domain) >= 0;
    var prohibited = PROHIBITED_ACTIONS.indexOf(action) >= 0;
    var approved = raw.ownerApproval === true;
    return advisory({ ok: true, component: "high-consequence-gate",
      domain: domain || null,
      intendedReach: commercial,
      demonstrated: false,
      domainCompetenceClaim: false,
      prohibited: prohibited,
      executed: false,
      authorizationRequired: commercial || prohibited,
      oversightRequired: commercial || prohibited,
      ownerApproval: approved,
      decision: prohibited ? "refused-prohibited-action"
        : commercial ? (approved
            ? "pending-owner-action-not-executed"
            : "requires-owner-authorization-and-oversight")
        : "advisory-only-no-domain-competence-claimed",
      note: "Banking/law/health/industry/government/science are " +
        "intended reach, not demonstrated competence. No money " +
        "movement, court manipulation, privacy violation or " +
        "system compromise is ever performed." });
  }

  /* Claim gate: hypotheticals and synthetic demonstrations can
     never be emitted as discoveries or verified findings. */
  function claimGate(claim) {
    claim = isObj(claim) ? claim : {};
    var tier = SPEC.possibilityTiers.indexOf(claim.tier) >= 0
      ? claim.tier : "mathematical-possibility";
    /* pel-v1 has no mechanism to ingest or verify real resolved
       records, so asserted n / realResolvedRecords flags are
       never trusted: the verified tier is never emitted here. */
    return advisory({ ok: true, component: "claim-gate",
      tier: tier === "experimentally-verified-finding"
        ? "computational-demonstration" : tier,
      discoveryClaim: false,
      verifiedFinding: false,
      reason: "pel-v1 cannot verify real resolved records; " +
        "asserted record counts are not evidence, so no verified " +
        "finding or discovery is emitted" });
  }

  function advise(input) {
    try { input = isObj(input) ? clone(input) : {}; }
    catch (e) { input = {}; }
    var records = Array.isArray(input.records) ? input.records.slice(0, 1000) : [];
    var proposal = proposeAlternatives();
    return advisory({ ok: true, recordsRead: records.length,
      domains: SPEC.domains.slice(),
      evolutionCycle: SPEC.evolutionCycle.slice(),
      limitation: { id: LIMITATION.id, statement: LIMITATION.statement },
      alternatives: proposal.alternatives,
      primeDirective: SPEC.primeDirective,
      universalCapabilities: SPEC.universalCapabilities.slice(),
      fundamentalPowers: SPEC.fundamentalPowers.slice(),
      universalDelegation: clone(SPEC.universalDelegation),
      commercialDomains: SPEC.commercialDomains.slice(),
      commercialReachDemonstrated: false,
      domainCompetenceClaim: false,
      note: "Advisory only: limitation mining and hypothetical " +
        "alternative families, benchmarked on synthetic problems " +
        "only. Mathematical possibility is not a computational " +
        "demonstration, and neither is an experimentally verified " +
        "finding. Never a score, confidence or publication " +
        "change; not AGI/ASI." });
  }

  var api = { SPEC: SPEC, LIMITATION: LIMITATION,
    createMemory: createMemory,
    identifyLimitation: identifyLimitation,
    proposeAlternatives: proposeAlternatives,
    fitAlternative: fitAlternative, predict: predict,
    benchmark: benchmark, evolutionCycle: evolutionCycle,
    domainAssimilation: domainAssimilation,
    crossDomainTransfer: crossDomainTransfer,
    assessDomainReach: assessDomainReach,
    claimGate: claimGate, advise: advise,
    hash: hash, stableStringify: stable };
  root.ApexPEL = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
