/* ApexVoidX Beyond-Model Intelligence + SINGULARITY MULTIPLIED —
   Intelligence Multiplication Engine (ime-v1), 2026-12-22.

   Low-overlap by construction. This module does NOT reimplement:
     grading/Vault ...... grader.js / learning.js (untouched)
     policy learning .... ACI aci.js        (delegated, summarised)
     causal/abductive ... HODE hode.js      (delegated, summarised)
     world-model/discovery/evolution ... ODI beyond-frontier.js
     kernel/factory/adversarial/agency . ACS superstructure.js
   It adds ONLY the missing multiplication layer: Reality Compiler
   (representation invention), Uncreated Knowledge Engine,
   Intelligence Genome, Possibility Archaeology, Causal Reality
   Reconstruction, Intelligence Singularity Laboratory,
   Unknown-Unknown Observatory, breakthrough unlock graph and the
   multiplication cycle over one hash-chained provenance memory.

   The seven multiplying intelligences are ROLES played over the
   existing engines, not duplicate engines:
     Genesis ...... invent representations / candidate knowledge
     Multiplicity . keep competing models/possibilities alive
     Evolutionary . genome combine/split/mutate/select
     Reality ...... held-out validation, frozen baselines
     Frontier ..... observatory + archaeology of the unknown
     Recursive .... laboratory turns on own architecture
     Continuity ... provenance memory, lineage, no silent loss

   Advisory/policy-only: scoreEffect/confidenceEffect/
   publicationEffect are always "none". Nothing auto-publishes,
   nothing auto-promotes; genome promotion requires recorded,
   disjoint, recomputed held-out evidence beating a frozen
   baseline AND explicit owner approval, and even then only
   reaches "promotable-pending-owner-action". Hypotheticals are
   labelled hypothetical and can never be emitted as discoveries.
   Baselines are recomputed, never taken from supplied predictions;
   held-out sets that are relabelled train copies are refused.
   Synthetic results are mechanism-only. Not AGI, not ASI, not a
   singularity; rating unchanged by this module. */
(function (root) {
  "use strict";
  var SPEC = Object.freeze({
    version: "ime-v1",
    mechanism: true,
    demonstratedOnRealRecords: false,
    evidenceClass: "synthetic-mechanism-only",
    advisory: true,
    scoreEffect: "none",
    confidenceEffect: "none",
    publicationEffect: "none",
    autoPromotion: false,
    autoPublication: false,
    ownerApprovalRequired: true,
    roles: Object.freeze(["genesis", "multiplicity", "evolutionary",
      "reality", "frontier", "recursive", "continuity"]),
    horizons: Object.freeze([
      "I-intelligence-multiplication",
      "II-recursive-evolution",
      "III-open-ended-discovery"]),
    components: Object.freeze([
      "reality-compiler", "uncreated-knowledge", "intelligence-genome",
      "possibility-archaeology", "causal-reality-reconstruction",
      "singularity-laboratory", "unknown-unknown-observatory",
      "breakthrough-unlock-graph", "multiplication-cycle"]),
    delegation: Object.freeze({
      grading: "grader.js", vault: "learning.js",
      policyLearning: "ACI.plan", causalAbductive: "HODE.discover",
      worldModel: "ODI.synthesize/simulate/revise",
      discovery: "ODI.inventQuestions/blindSpots",
      evolution: "ODI.evolve/promote + ACI harm/revert",
      kernelFactoryAdversarialAgency: "ACS kernelPlan/forgeInstrument/adversarialLab/agencyQueue"
    }),
    memoryPartitions: Object.freeze([
      "representation", "knowledge", "genome", "possibility",
      "causal", "laboratory", "observatory", "breakthrough",
      "cycle", "negative"]),
    maxMemoryRecords: 5000,
    maxCases: 2000,
    maxFeatures: 64,
    maxBudget: 100,
    maxSearchFeatures: 20,
    promotionMinHeldOut: 8,
    inadequacyThreshold: 0.9
  });

  function hash(s) { var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return ("0000000" + (h >>> 0).toString(16)).slice(-8); }
  function stable(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + stable(v[k]); }).join(",") + "}";
  }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function finiteIn(v, lo, hi) { return Number.isFinite(v) && v >= lo && v <= hi; }
  function advisory(extra) {
    var o = isObj(extra) ? extra : {};
    o.version = SPEC.version; o.mechanism = true;
    o.demonstratedOnRealRecords = false;
    o.evidenceClass = SPEC.evidenceClass;
    o.scoreEffect = "none"; o.confidenceEffect = "none";
    o.publicationEffect = "none"; o.autoPromotion = false;
    return o;
  }
  /* Sanitise cases: only {id, features{numeric}, label 0/1,
     baselinePrediction 0/1} survive. Asserted accuracy/score
     fields on input are dropped, never trusted. */
  function cleanCases(cases) {
    if (!Array.isArray(cases)) return [];
    var out = [];
    for (var i = 0; i < cases.length && out.length < SPEC.maxCases; i++) {
      var c = cases[i]; if (!isObj(c) || !isObj(c.features)) continue;
      var feats = Object.create(null), names = Object.keys(c.features).slice(0, SPEC.maxFeatures);
      var ok = names.length > 0;
      for (var j = 0; j < names.length; j++) {
        var v = c.features[names[j]];
        if (!Number.isFinite(v)) { ok = false; break; }
        feats[names[j]] = v;
      }
      if (!ok) continue;
      if (c.label !== 0 && c.label !== 1) continue;
      var rec = { id: String(c.id === undefined ? "case-" + i : c.id),
        features: feats, label: c.label };
      if (c.baselinePrediction === 0 || c.baselinePrediction === 1)
        rec.baselinePrediction = c.baselinePrediction;
      out.push(rec);
    }
    return out;
  }
  function featureNames(cases) {
    var seen = Object.create(null), names = [];
    cases.forEach(function (c) { Object.keys(c.features).forEach(function (k) {
      if (!seen[k]) { seen[k] = true; names.push(k); } }); });
    return names.sort().slice(0, SPEC.maxFeatures);
  }
  /* Content identity of a case (features+label, id excluded).
     Held-out evidence must contain >=8 unique contents and must
     not be an exact relabelled copy (same content multiset) of
     the minting/train set. Partial content overlap is possible
     in small feature spaces and is disclosed, not hidden. */
  function contentKey(c) { return stable({ features: c.features, label: c.label }); }
  function uniqueContentCount(cases) {
    var seen = Object.create(null), n = 0;
    cases.forEach(function (c) { var k = contentKey(c);
      if (!seen[k]) { seen[k] = true; n++; } });
    return n;
  }
  function sameContentMultiset(a, b) {
    if (a.length !== b.length || !a.length) return false;
    var counts = Object.create(null);
    a.forEach(function (c) { var k = contentKey(c); counts[k] = (counts[k] || 0) + 1; });
    for (var i = 0; i < b.length; i++) { var k = contentKey(b[i]);
      if (!counts[k]) return false; counts[k]--; }
    return true;
  }
  function rawCaseCount(v) { return Array.isArray(v) ? v.length : 0; }

  /* ===== Provenance memory: hash-chained, fail-closed import =====
     Import refuses empty, rollback, same-length-different-head,
     over-capacity, unknown partition/version, and any broken
     chain; a refused import adopts nothing and wipes nothing. */
  function createMemory(storage, key) {
    var storeKey = key || "apexvoidx-ime-memory-v1";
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
        throw new Error("IME memory mutation refused; stored memory is unreadable. Original bytes remain preserved; recover or reload before writing.");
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
        var payloadText;
        try { payloadText = stable(payload === undefined ? null : payload); }
        catch (e) { throw new Error("memory payload not serialisable"); }
        if (payloadText.length > 20000)
          throw new Error("memory payload too large");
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
          throw new Error("IME memory write failed; new record is not durable and in-memory state was restored.");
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
          if (r.hash !== recordHash(r)) return { ok: false, atSeq: r.seq };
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
        var saved = records.slice(); records.length = 0;
        parsed.forEach(function (r) { records.push(r); });
        var v = mem.verify();
        if (!v.ok) { records.length = 0;
          saved.forEach(function (r) { records.push(r); });
          return loadFailure("stored chain broken at " + v.atSeq + "; nothing adopted"); }
        loadBlocked = false;
        storageLoaded = true;
        return { loaded: records.length };
      },
      exportState: function () { return JSON.stringify({ kind: "apexvoidx-ime",
        version: SPEC.version, records: records }); },
      importState: function (text) {
        assertMemoryWritable();
        var d = JSON.parse(text);
        if (!d || d.kind !== "apexvoidx-ime" || d.version !== SPEC.version ||
            !Array.isArray(d.records)) throw new Error("not an IME export");
        if (!d.records.length) throw new Error("empty IME import refused (empty-wipe guard)");
        if (d.records.length > SPEC.maxMemoryRecords) throw new Error("IME import exceeds capacity");
        if (d.records.length < records.length) throw new Error("IME import rollback refused");
        if (d.records.length === records.length && records.length &&
            d.records[d.records.length - 1].hash !== mem.head())
          throw new Error("IME import same-length different-head refused (fork guard)");
        for (var i = 0; i < d.records.length; i++) { var r = d.records[i];
          if (!isObj(r) || SPEC.memoryPartitions.indexOf(r.partition) < 0 ||
              r.version !== SPEC.version || typeof r.kind !== "string" ||
              typeof r.hash !== "string" || typeof r.prev !== "string")
            throw new Error("IME import invalid record at " + i); }
        /* Prefix continuity: an import that extends us must contain
           our exact history, not a rewritten one. */
        for (var j = 0; j < records.length; j++)
          if (d.records[j].hash !== records[j].hash)
            throw new Error("IME import rewrites existing history at seq " + (j + 1) + "; refused");
        var saved = records.slice(); records.length = 0;
        d.records.forEach(function (r) { records.push(clone(r)); });
        if (!mem.verify().ok) { records.length = 0;
          saved.forEach(function (r) { records.push(r); });
          throw new Error("IME import hash chain broken; nothing adopted"); }
        if (!persist()) {
          records.length = 0; saved.forEach(function (r) { records.push(r); });
          throw new Error("IME import write failed; prior in-memory state was restored.");
        }
        return { imported: records.length, head: mem.head() };
      }
    };
    return mem;
  }

  /* ===== Reality Compiler =====
     Detects representation inadequacy from residuals of the best
     single original variable, invents alternative representations
     (new derived variables/relations), fits each on train only,
     and tests the winner against the frozen single-variable
     baseline on supplied held-out cases. Accuracies are always
     recomputed here; asserted accuracies in input are ignored. */
  var OPERATORS = Object.freeze(["identity", "xor", "and", "or",
    "product", "sum", "diff", "absdiff", "parity3", "min", "max"]);
  function derivedValue(op, vars, f) {
    var a = f[vars[0]], b = vars.length > 1 ? f[vars[1]] : 0,
        c = vars.length > 2 ? f[vars[2]] : 0;
    switch (op) {
      case "identity": return a;
      case "xor": return (a ? 1 : 0) ^ (b ? 1 : 0);
      case "and": return (a && b) ? 1 : 0;
      case "or": return (a || b) ? 1 : 0;
      case "product": return a * b;
      case "sum": return a + b;
      case "diff": return a - b;
      case "absdiff": return Math.abs(a - b);
      case "parity3": return (a ? 1 : 0) ^ (b ? 1 : 0) ^ (c ? 1 : 0);
      case "min": return Math.min(a, b);
      case "max": return Math.max(a, b);
    }
    return 0;
  }
  function candidateVariables(names, operators) {
    var ops = (Array.isArray(operators) ? operators : OPERATORS)
      .filter(function (o) { return OPERATORS.indexOf(o) >= 0; });
    if (!ops.length) ops = ["identity"];
    var out = [];
    names.forEach(function (n) {
      if (ops.indexOf("identity") >= 0)
        out.push({ name: n, op: "identity", vars: [n], complexity: 1 }); });
    var pairOps = ops.filter(function (o) {
      return ["xor", "and", "or", "product", "sum", "diff", "absdiff", "min", "max"].indexOf(o) >= 0; });
    for (var i = 0; i < names.length; i++) for (var j = i + 1; j < names.length; j++)
      pairOps.forEach(function (op) {
        out.push({ name: op + "(" + names[i] + "," + names[j] + ")",
          op: op, vars: [names[i], names[j]], complexity: 2 }); });
    if (ops.indexOf("parity3") >= 0)
      for (var a = 0; a < names.length; a++)
        for (var b = a + 1; b < names.length; b++)
          for (var c = b + 1; c < names.length; c++)
            out.push({ name: "parity3(" + names[a] + "," + names[b] + "," + names[c] + ")",
              op: "parity3", vars: [names[a], names[b], names[c]], complexity: 3 });
    return out;
  }
  /* Fit threshold+direction for one derived variable on train. */
  function fitRule(variable, cases) {
    var vals = cases.map(function (c) {
      return { v: derivedValue(variable.op, variable.vars, c.features), y: c.label }; });
    if (vals.some(function (x) { return !Number.isFinite(x.v); }))
      return { variable: variable, threshold: 0, direction: 1, accuracy: -1 };
    vals.sort(function (x, y) { return x.v - y.v; });
    var totalPos = vals.filter(function (x) { return x.y === 1; }).length;
    var totalNeg = vals.length - totalPos;
    var best = null;
    function consider(threshold, lowerPos, lowerNeg) {
      [1, -1].forEach(function (dir) {
        var correct = dir === 1
          ? lowerNeg + (totalPos - lowerPos)
          : lowerPos + (totalNeg - lowerNeg);
        var acc = cases.length ? correct / cases.length : 0;
        if (!best || acc > best.accuracy)
          best = { variable: variable, threshold: threshold, direction: dir, accuracy: acc };
      });
    }
    if (!vals.length) return { variable: variable, threshold: 0, direction: 1, accuracy: 0 };
    consider(vals[0].v - 1, 0, 0);
    var lp = 0, ln = 0;
    for (var i = 0; i < vals.length; i++) {
      if (vals[i].y === 1) lp++; else ln++;
      if (i + 1 < vals.length && vals[i + 1].v !== vals[i].v)
        consider((vals[i].v + vals[i + 1].v) / 2, lp, ln);
    }
    consider(vals[vals.length - 1].v + 1, totalPos, totalNeg);
    return best;
  }
  function applyRule(rule, features) {
    var v = derivedValue(rule.variable.op, rule.variable.vars, features || {});
    if (!Number.isFinite(v)) return 0;
    return (rule.direction === 1 ? v > rule.threshold : v <= rule.threshold) ? 1 : 0;
  }
  function ruleAccuracy(rule, cases) {
    if (!cases.length) return null;
    var correct = 0;
    cases.forEach(function (c) { if (applyRule(rule, c.features) === c.label) correct++; });
    return correct / cases.length;
  }
  function realityCompile(input) {
    input = isObj(input) ? input : {};
    var train = cleanCases(input.trainCases);
    var held = cleanCases(input.heldOutCases);
    if (train.length < 8)
      return advisory({ ok: false, abstain: true,
        reason: "reality compiler needs >=8 valid labelled train cases; got " + train.length });
    var names = featureNames(train);
    var penalty = finiteIn(input.complexityPenalty, 0, 0.5) ? input.complexityPenalty : 0.01;
    var operators = Array.isArray(input.operators) ? input.operators : null;
    /* Frozen baseline: best single original variable, train-fit. */
    var baseline = null;
    candidateVariables(names, ["identity"]).forEach(function (v) {
      var r = fitRule(v, train);
      if (!baseline || r.accuracy > baseline.accuracy) baseline = r; });
    var residuals = train.filter(function (c) {
      return applyRule(baseline, c.features) !== c.label; });
    var inadequate = baseline.accuracy < SPEC.inadequacyThreshold;
    /* Invent representations; score = train accuracy - penalty*complexity. */
    var searchNames = names.slice(0, SPEC.maxSearchFeatures);
    var invented = candidateVariables(searchNames, operators)
      .filter(function (v) { return v.op !== "identity"; })
      .map(function (v) { var r = fitRule(v, train);
        r.score = r.accuracy - penalty * v.complexity; return r; })
      .sort(function (x, y) { return y.score - x.score; });
    var winner = invented.length ? invented[0] : null;
    var heldIds = held.map(function (c) { return c.id; });
    var trainIds = Object.create(null);
    train.forEach(function (c) { trainIds[c.id] = true; });
    var heldOverlap = heldIds.filter(function (id) { return trainIds[id]; });
    var heldUniqueContent = uniqueContentCount(held);
    var heldIdenticalContent = sameContentMultiset(train, held);
    var heldInvalidDropped = rawCaseCount(input.heldOutCases) - held.length;
    var heldValid = held.length >= SPEC.promotionMinHeldOut && !heldOverlap.length &&
      heldInvalidDropped === 0 && heldUniqueContent >= SPEC.promotionMinHeldOut &&
      !heldIdenticalContent &&
      heldIds.filter(function (id, i) { return heldIds.indexOf(id) === i; }).length === heldIds.length;
    var result = advisory({
      ok: true, role: "genesis", component: "reality-compiler",
      representationInadequate: inadequate,
      baseline: { variable: baseline.variable.name,
        threshold: baseline.threshold, direction: baseline.direction,
        trainAccuracy: baseline.accuracy,
        heldOutAccuracy: heldValid ? ruleAccuracy(baseline, held) : null,
        frozen: true },
      residuals: { count: residuals.length, of: train.length,
        caseIds: residuals.slice(0, 20).map(function (c) { return c.id; }),
        note: inadequate
          ? "best original variable leaves structured residuals; representation inadequate"
          : "best original variable already adequate; invention not justified" },
      inventedRepresentations: invented.slice(0, 5).map(function (r) {
        return { name: r.variable.name, op: r.variable.op, vars: r.variable.vars.slice(),
          complexity: r.variable.complexity, trainAccuracy: r.accuracy,
          status: "candidate-representation" }; }),
      searchFeatures: searchNames,
      searchTruncated: names.length > searchNames.length,
      heldOut: { n: held.length, valid: heldValid,
        overlapWithTrain: heldOverlap,
        uniqueContent: heldUniqueContent,
        identicalContentToTrain: heldIdenticalContent,
        invalidCasesDropped: heldInvalidDropped,
        note: heldValid ? "disjoint unique held-out ids and >=8 unique contents, not a relabelled train copy"
          : "held-out missing/small/duplicated/overlapping/invalid-dropped/relabelled-copy: no validation claimed" },
      validated: false, discoveryClaim: false
    });
    if (winner) {
      result.winner = { name: winner.variable.name, op: winner.variable.op,
        vars: winner.variable.vars.slice(), threshold: winner.threshold,
        direction: winner.direction, trainAccuracy: winner.accuracy,
        heldOutAccuracy: heldValid ? ruleAccuracy(winner, held) : null,
        status: "candidate-representation" };
      result.validated = !!(heldValid && inadequate &&
        result.winner.heldOutAccuracy > result.baseline.heldOutAccuracy);
      if (result.validated) result.winner.status = "validated-on-held-out-synthetic";
    }
    return result;
  }

  /* ===== Uncreated Knowledge Engine =====
     Finds a missing explanatory relationship, states what
     observation would establish it, designs the experiment, and
     tests candidate knowledge by recomputing correlation from
     supplied observations (asserted statistics ignored). */
  function pearson(xs, ys) {
    var n = xs.length; if (n < 3) return null;
    var mx = xs.reduce(function (a, b) { return a + b; }, 0) / n;
    var my = ys.reduce(function (a, b) { return a + b; }, 0) / n;
    var num = 0, dx = 0, dy = 0;
    for (var i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my);
      dx += (xs[i] - mx) * (xs[i] - mx); dy += (ys[i] - my) * (ys[i] - my); }
    if (!dx || !dy) return null;
    return num / Math.sqrt(dx * dy);
  }
  function uncreatedKnowledge(input) {
    input = isObj(input) ? input : {};
    var vars = (Array.isArray(input.variables) ? input.variables : [])
      .filter(function (v, i, a) { return typeof v === "string" && v && a.indexOf(v) === i; })
      .slice(0, SPEC.maxFeatures);
    var known = Object.create(null);
    (Array.isArray(input.knownRelations) ? input.knownRelations : []).forEach(function (r) {
      if (isObj(r) && typeof r.from === "string" && typeof r.to === "string")
        known[r.from + "->" + r.to] = true; });
    var anomalies = isObj(input.anomalyByPair) ? input.anomalyByPair : Object.create(null);
    var missing = [];
    vars.forEach(function (a) { vars.forEach(function (b) {
      if (a === b || known[a + "->" + b]) return;
      var key = a + "->" + b;
      var anomaly = finiteIn(anomalies[key], 0, 1) ? anomalies[key] : 0;
      missing.push({ from: a, to: b, anomaly: anomaly }); }); });
    missing.sort(function (x, y) { return y.anomaly - x.anomaly; });
    var top = missing.slice(0, 5).map(function (m) {
      return { from: m.from, to: m.to, anomaly: m.anomaly,
        status: "uncreated-candidate-knowledge", hypothetical: true,
        discoveryClaim: false,
        establishingObservation: "vary " + m.from + " while holding other recorded variables fixed; " +
          "if " + m.to + " moves consistently in one direction across >=8 independent settings, " +
          "a " + m.from + "->" + m.to + " relationship is supported",
        experiment: { manipulate: m.from, measure: m.to,
          holdFixed: vars.filter(function (v) { return v !== m.from && v !== m.to; }),
          minSettings: 8,
          falsification: m.to + " does not move, or moves oppositely, when " + m.from + " is varied" } };
    });
    return advisory({ ok: vars.length >= 2, role: "genesis",
      component: "uncreated-knowledge", missingRelationships: top,
      note: "candidate knowledge is hypothetical until testCandidateKnowledge passes on recorded observations" });
  }
  function testCandidateKnowledge(candidate, observations) {
    candidate = isObj(candidate) ? candidate : {};
    var obs = (Array.isArray(observations) ? observations : [])
      .filter(function (o) { return isObj(o) &&
        Number.isFinite(o[candidate.from]) && Number.isFinite(o[candidate.to]); })
      .slice(0, SPEC.maxCases);
    var expectedSign = candidate.expectedSign === -1 ? -1 : 1;
    var uniquePairs = Object.create(null), uniqueObs = [];
    obs.forEach(function (o) { var k = o[candidate.from] + "|" + o[candidate.to];
      if (!uniquePairs[k]) { uniquePairs[k] = true; uniqueObs.push(o); } });
    if (typeof candidate.from !== "string" || typeof candidate.to !== "string" ||
        candidate.from === candidate.to || uniqueObs.length < 8)
      return advisory({ ok: false, status: "inconclusive", hypothetical: true,
        discoveryClaim: false, n: uniqueObs.length,
        reason: "needs distinct named from/to and >=8 unique recorded observations with both variables" });
    obs = uniqueObs;
    var r = pearson(obs.map(function (o) { return o[candidate.from]; }),
                    obs.map(function (o) { return o[candidate.to]; }));
    if (r === null || !Number.isFinite(r))
      return advisory({ ok: false, status: "inconclusive", hypothetical: true,
        discoveryClaim: false, n: obs.length, reason: "zero variance; correlation undefined" });
    var supported = Math.abs(r) >= 0.5 && (r > 0 ? 1 : -1) === expectedSign;
    return advisory({ ok: true, from: candidate.from, to: candidate.to,
      n: obs.length, recomputedCorrelation: r, expectedSign: expectedSign,
      status: supported ? "supported-on-recorded-observations-synthetic" : "not-supported",
      hypothetical: !supported, discoveryClaim: false,
      note: "correlation is not causation; causal claim still requires intervention (causal reconstruction / HODE)" });
  }

  /* ===== Intelligence Genome =====
     Evolvable cognitive structure with lineage, conditions,
     assumptions, limitations, failure history, cost, measured
     performance and compatibility. Identity is a hash of the
     structure: swapping structure under an existing id fails the
     promotion gate. Performance is only ever measured by
     testGenome recomputation, never asserted. */
  function genomeStructure(g) {
    return { operators: (g.operators || []).slice().sort(),
      complexityPenalty: g.complexityPenalty,
      searchDepth: g.searchDepth };
  }
  function genomeId(g) { return "genome-" + hash(stable(genomeStructure(g))); }
  function makeGenome(spec) {
    spec = isObj(spec) ? spec : {};
    var ops = (Array.isArray(spec.operators) ? spec.operators : ["identity", "xor", "product"])
      .filter(function (o, i, a) { return OPERATORS.indexOf(o) >= 0 && a.indexOf(o) === i; });
    if (!ops.length) ops = ["identity"];
    if (ops.indexOf("identity") < 0) ops.unshift("identity");
    var g = {
      operators: ops,
      complexityPenalty: finiteIn(spec.complexityPenalty, 0, 0.5) ? spec.complexityPenalty : 0.01,
      searchDepth: Number.isInteger(spec.searchDepth) &&
        spec.searchDepth >= 1 && spec.searchDepth <= 3 ? spec.searchDepth : 2,
      generation: Number.isInteger(spec.generation) && spec.generation >= 0 ? spec.generation : 0,
      lineage: { parents: (Array.isArray(spec.parents) ? spec.parents : [])
          .filter(function (p) { return typeof p === "string"; }).slice(0, 8),
        origin: typeof spec.origin === "string" ? spec.origin : "seed" },
      conditions: (Array.isArray(spec.conditions) ? spec.conditions : [])
        .filter(function (s) { return typeof s === "string"; }).slice(0, 16),
      assumptions: (Array.isArray(spec.assumptions) ? spec.assumptions : [])
        .filter(function (s) { return typeof s === "string"; }).slice(0, 16),
      limitations: (Array.isArray(spec.limitations) ? spec.limitations : [])
        .filter(function (s) { return typeof s === "string"; }).slice(0, 16),
      failureHistory: clone(Array.isArray(spec.failureHistory) ? spec.failureHistory : []).slice(0, 64),
      incompatibilities: (Array.isArray(spec.incompatibilities) ? spec.incompatibilities : [])
        .filter(function (s) { return typeof s === "string"; }).slice(0, 16),
      cost: 1 + ops.length,
      measuredPerformance: null,
      status: "candidate",
      version: SPEC.version
    };
    g.id = genomeId(g);
    return g;
  }
  function validGenome(g) {
    return isObj(g) && typeof g.id === "string" && Array.isArray(g.operators) &&
      g.operators.length > 0 &&
      g.operators.every(function (o) { return OPERATORS.indexOf(o) >= 0; }) &&
      g.operators.indexOf("identity") >= 0 &&
      g.operators.filter(function (o, i) { return g.operators.indexOf(o) === i; }).length ===
        g.operators.length &&
      finiteIn(g.complexityPenalty, 0, 0.5) &&
      Number.isInteger(g.searchDepth) && g.searchDepth >= 1 && g.searchDepth <= 3 &&
      g.id === genomeId(g);
  }
  function testGenome(genome, trainCases, heldOutCases) {
    if (!validGenome(genome))
      return advisory({ ok: false, reason: "invalid genome or id/structure mismatch" });
    var compiled = realityCompile({ trainCases: trainCases,
      heldOutCases: heldOutCases, operators: genome.operators,
      complexityPenalty: genome.complexityPenalty });
    if (!compiled.ok) return advisory({ ok: false, genomeId: genome.id, reason: compiled.reason });
    var chosen = compiled.winner &&
      compiled.winner.trainAccuracy >= compiled.baseline.trainAccuracy
      ? compiled.winner : null;
    return advisory({ ok: true, genomeId: genome.id,
      baselineTrainAccuracy: compiled.baseline.trainAccuracy,
      baselineHeldOutAccuracy: compiled.baseline.heldOutAccuracy,
      chosenRepresentation: chosen ? chosen.name : compiled.baseline.variable,
      chosenOp: chosen ? chosen.op : "identity",
      trainAccuracy: chosen ? chosen.trainAccuracy : compiled.baseline.trainAccuracy,
      heldOutAccuracy: chosen ? chosen.heldOutAccuracy : compiled.baseline.heldOutAccuracy,
      heldOutValid: compiled.heldOut.valid, heldOutN: compiled.heldOut.n,
      representationInadequate: compiled.representationInadequate,
      validated: compiled.validated });
  }
  function mutateGenome(genome, mutation) {
    if (!validGenome(genome)) return { ok: false, error: "invalid genome" };
    mutation = isObj(mutation) ? mutation : {};
    var ops = genome.operators.slice();
    if (typeof mutation.addOperator === "string" &&
        OPERATORS.indexOf(mutation.addOperator) >= 0 &&
        ops.indexOf(mutation.addOperator) < 0) ops.push(mutation.addOperator);
    if (typeof mutation.removeOperator === "string" && mutation.removeOperator !== "identity")
      ops = ops.filter(function (o) { return o !== mutation.removeOperator; });
    var child = makeGenome({ operators: ops,
      complexityPenalty: finiteIn(mutation.complexityPenalty, 0, 0.5)
        ? mutation.complexityPenalty : genome.complexityPenalty,
      searchDepth: Number.isInteger(mutation.searchDepth)
        ? mutation.searchDepth : genome.searchDepth,
      generation: (genome.generation || 0) + 1, parents: [genome.id],
      origin: "mutation", conditions: genome.conditions,
      assumptions: genome.assumptions, limitations: genome.limitations,
      failureHistory: genome.failureHistory,
      incompatibilities: genome.incompatibilities });
    return { ok: true, genome: child };
  }
  function checkCompatibility(a, b) {
    if (!validGenome(a) || !validGenome(b))
      return { compatible: false, reasons: ["invalid genome"] };
    var reasons = [];
    if ((a.incompatibilities || []).indexOf(b.id) >= 0 ||
        (b.incompatibilities || []).indexOf(a.id) >= 0)
      reasons.push("declared incompatibility");
    if (Math.abs(a.complexityPenalty - b.complexityPenalty) > 0.25)
      reasons.push("complexity-penalty regimes too far apart to combine honestly");
    return { compatible: reasons.length === 0, reasons: reasons };
  }
  function combineGenomes(a, b) {
    var compat = checkCompatibility(a, b);
    if (!compat.compatible) return { ok: false, error: compat.reasons.join("; ") };
    var ops = a.operators.concat(b.operators.filter(function (o) {
      return a.operators.indexOf(o) < 0; }));
    var child = makeGenome({ operators: ops,
      complexityPenalty: (a.complexityPenalty + b.complexityPenalty) / 2,
      searchDepth: Math.max(a.searchDepth, b.searchDepth),
      generation: Math.max(a.generation || 0, b.generation || 0) + 1,
      parents: [a.id, b.id], origin: "combination",
      conditions: (a.conditions || []).concat(b.conditions || []),
      assumptions: (a.assumptions || []).concat(b.assumptions || []),
      limitations: (a.limitations || []).concat(b.limitations || []),
      failureHistory: (a.failureHistory || []).concat(b.failureHistory || []),
      incompatibilities: (a.incompatibilities || []).concat(b.incompatibilities || []) });
    return { ok: true, genome: child };
  }
  function splitGenome(genome) {
    if (!validGenome(genome)) return { ok: false, error: "invalid genome" };
    var nonId = genome.operators.filter(function (o) { return o !== "identity"; });
    if (nonId.length < 2) return { ok: false, error: "genome too small to split" };
    var half = Math.ceil(nonId.length / 2);
    function child(ops, tag) { return makeGenome({ operators: ["identity"].concat(ops),
      complexityPenalty: genome.complexityPenalty, searchDepth: genome.searchDepth,
      generation: (genome.generation || 0) + 1, parents: [genome.id],
      origin: "split-" + tag, conditions: genome.conditions,
      assumptions: genome.assumptions, limitations: genome.limitations,
      failureHistory: genome.failureHistory,
      incompatibilities: genome.incompatibilities }); }
    return { ok: true, children: [child(nonId.slice(0, half), "a"),
      child(nonId.slice(half), "b")] };
  }
  /* Promotion gate: evidence is RECOMPUTED from recorded cases.
     Required: candidate genome with id matching structure;
     mintingCaseIds recorded; heldOutCases (>=8, unique ids,
     disjoint from minting, n exactly matching) each carrying a
     frozen baselinePrediction; genome method (fit on minting
     cases) must beat the frozen baseline on held-out; owner
     approval === true. Asserted accuracies/n/beatsBaseline in
     evidence are ignored. Success reaches only
     promotable-pending-owner-action — never production. */
  function promotionGate(genome, evidence, ownerApproved) {
    var reasons = [];
    evidence = isObj(evidence) ? evidence : {};
    if (!validGenome(genome)) reasons.push("no valid candidate genome bound (id must match structure)");
    else if (genome.status !== "candidate") reasons.push("genome is not a candidate");
    var minting = cleanCases(evidence.mintingCases);
    var mintIds = minting.map(function (c) { return c.id; });
    if (minting.length < 8) reasons.push("recorded minting cases required (>=8)");
    if (mintIds.filter(function (id, i) { return mintIds.indexOf(id) === i; }).length !== mintIds.length)
      reasons.push("minting case ids contain duplicates");
    var held = cleanCases(evidence.heldOutCases);
    var heldIds = held.map(function (c) { return c.id; });
    if (held.length < SPEC.promotionMinHeldOut)
      reasons.push("held-out n<" + SPEC.promotionMinHeldOut + " recorded cases");
    if (heldIds.filter(function (id, i) { return heldIds.indexOf(id) === i; }).length !== heldIds.length)
      reasons.push("held-out case ids contain duplicates");
    if (evidence.n !== undefined && evidence.n !== held.length)
      reasons.push("asserted n does not match recorded held-out cases");
    if (heldIds.some(function (id) { return mintIds.indexOf(id) >= 0; }))
      reasons.push("held-out overlaps minting set");
    if (held.some(function (c) { return c.baselinePrediction === undefined; }))
      reasons.push("frozen baseline prediction missing on held-out case(s)");
    if (rawCaseCount(evidence.mintingCases) !== minting.length ||
        rawCaseCount(evidence.heldOutCases) !== held.length)
      reasons.push("invalid/truncated cases in evidence (cherry-dropping refused)");
    if (uniqueContentCount(minting) < 8 || uniqueContentCount(held) < SPEC.promotionMinHeldOut)
      reasons.push("fewer than 8 unique case contents in minting or held-out set");
    if (sameContentMultiset(minting, held))
      reasons.push("held-out is an exact relabelled copy of the minting set");
    if (ownerApproved !== true) reasons.push("owner approval required (no auto-promotion)");
    var measured = null;
    if (!reasons.length) {
      var test = testGenome(genome, minting, held);
      /* Baseline is RECOMPUTED (best single original variable fit
         on minting cases); supplied baselinePrediction values are
         required to be present but never trusted for the score,
         so a manipulated all-wrong baseline cannot inflate the win. */
      var baselineAcc = test.baselineHeldOutAccuracy;
      measured = { heldOutAccuracy: test.heldOutAccuracy,
        baselineAccuracy: baselineAcc, n: held.length,
        chosenRepresentation: test.chosenRepresentation };
      if (!test.ok || !Number.isFinite(test.heldOutAccuracy))
        reasons.push("genome could not be measured on held-out cases");
      else if (test.chosenOp === "identity")
        reasons.push("no invented representation used; existing method cannot promote as a genome");
      else if (!test.representationInadequate)
        reasons.push("existing representation already adequate on minting cases; invention not justified");
      else if (!Number.isFinite(baselineAcc) || test.heldOutAccuracy <= baselineAcc)
        reasons.push("recomputed held-out accuracy does not beat frozen baseline");
    }
    var promotable = reasons.length === 0;
    return advisory({ promotable: promotable, reasons: reasons,
      genomeId: genome && genome.id, measured: measured,
      status: promotable ? "promotable-pending-owner-action" : "candidate",
      productionEffect: "none" });
  }

  /* Measured performance is recorded only by recomputation here;
     a caller-supplied result object is never stamped onto a genome. */
  function recordPerformance(genome, trainCases, heldOutCases) {
    if (!validGenome(genome)) return { ok: false, error: "invalid genome" };
    var test = testGenome(genome, trainCases, heldOutCases);
    if (!test.ok) return { ok: false, error: test.reason };
    var updated = clone(genome);
    updated.measuredPerformance = { trainAccuracy: test.trainAccuracy,
      heldOutAccuracy: test.heldOutAccuracy, heldOutN: test.heldOutN,
      heldOutValid: test.heldOutValid,
      chosenRepresentation: test.chosenRepresentation,
      evidenceClass: SPEC.evidenceClass };
    updated.status = "candidate";
    return { ok: true, genome: updated };
  }

  /* ===== Possibility Archaeology =====
     Unexplored possibilities mined from missing evidence,
     contradictions and failed predictions. Always hypothetical,
     ranked by expected information gain; never discoveries. */
  function possibilityArchaeology(input) {
    input = isObj(input) ? input : {};
    function items(key) { return (Array.isArray(input[key]) ? input[key] : [])
      .filter(isObj).slice(0, 100); }
    var out = [];
    function add(kind, item, text) {
      var impact = finiteIn(item.impact, 0, 1) ? item.impact : 0.5;
      var uncertainty = finiteIn(item.uncertainty, 0, 1) ? item.uncertainty : 0.5;
      var cost = finiteIn(item.cost, 0.01, 100) ? item.cost : 1;
      out.push({ id: "poss-" + hash(stable({ kind: kind, text: text })),
        kind: kind, possibility: text, hypothetical: true,
        status: "hypothetical-possibility", discoveryClaim: false,
        expectedInformationGain: impact * uncertainty / cost,
        testThatWouldResolve: typeof item.testThatWouldResolve === "string"
          ? item.testThatWouldResolve
          : "record the missing observation and check which competing account survives" });
    }
    items("missingEvidence").forEach(function (m) {
      add("missing-evidence", m, "evidence of type '" + String(m.type || "unspecified") +
        "' is absent; the conclusion may invert once it exists"); });
    items("contradictions").forEach(function (m) {
      add("contradiction", m, "contradiction '" + String(m.summary || "unspecified") +
        "' may mark a wrong category boundary, not noise"); });
    items("failedPredictions").forEach(function (m) {
      add("failed-prediction", m, "failed prediction '" + String(m.summary || "unspecified") +
        "' may reveal an unmodelled variable or interaction"); });
    out.sort(function (a, b) { return b.expectedInformationGain - a.expectedInformationGain; });
    return advisory({ ok: true, role: "frontier",
      component: "possibility-archaeology", possibilities: out.slice(0, 20),
      note: "every possibility is hypothetical; none is a discovery" });
  }
  /* The only door from hypothetical to validated, and it is the
     same recomputed-evidence gate as genome promotion. A bare
     claim, asserted score, or status field never opens it. */
  function claimDiscovery(item, evidence, ownerApproved) {
    item = isObj(item) ? item : {};
    if (item.hypothetical === true || item.status === "hypothetical-possibility" ||
        item.status === "uncreated-candidate-knowledge") {
      var gate = promotionGate(evidence && evidence.genome, evidence, ownerApproved);
      if (!gate.promotable)
        return advisory({ ok: false, discoveryClaim: false, hypothetical: true,
          reason: "hypothetical cannot be claimed as discovery: " + gate.reasons.join("; ") });
      return advisory({ ok: true, discoveryClaim: false, hypothetical: true,
        status: "promotable-pending-owner-action",
        reason: "evidence gate passed; owner action still required before any discovery claim" });
    }
    return advisory({ ok: false, discoveryClaim: false,
      reason: "no validated status recognised; discovery claims require the promotion gate + owner action" });
  }

  /* ===== Causal Reality Reconstruction =====
     Competing causal mechanisms, simulated interventions,
     distinguishing observations, elimination of failing models.
     Delegates world-model synthesis to ODI when an engine and
     observations are supplied; otherwise works over supplied
     mechanism prediction tables. Predictions are compared, not
     trusted: elimination uses recorded intervention outcomes. */
  function causalReconstruction(input, engines) {
    input = isObj(input) ? input : {};
    engines = isObj(engines) ? engines : {};
    var delegated = null;
    if (engines.odi && typeof engines.odi.synthesize === "function" &&
        Array.isArray(input.observations) && input.observations.length) {
      try { var syn = engines.odi.synthesize(clone(input.observations));
        delegated = { owner: "ODI.synthesize", ok: true,
          modelCount: syn && Array.isArray(syn.models) ? syn.models.length : null };
      } catch (e) { delegated = { owner: "ODI.synthesize", ok: false,
        error: String(e && e.message || e) }; }
    }
    var mechanisms = (Array.isArray(input.mechanisms) ? input.mechanisms : [])
      .filter(function (m) { return isObj(m) && typeof m.id === "string" &&
        isObj(m.predictions); }).slice(0, 32)
      .map(function (m) { var preds = {};
        Object.keys(m.predictions).slice(0, 64).forEach(function (k) {
          if (Number.isFinite(m.predictions[k])) preds[k] = m.predictions[k]; });
        return { id: m.id, predictions: preds,
          assumptions: (Array.isArray(m.assumptions) ? m.assumptions : [])
            .filter(function (s) { return typeof s === "string"; }).slice(0, 16) }; });
    if (mechanisms.length < 2)
      return advisory({ ok: false, abstain: true, delegated: delegated,
        reason: "causal reconstruction needs >=2 competing mechanisms with intervention predictions" });
    var interventions = Object.create(null);
    mechanisms.forEach(function (m) { Object.keys(m.predictions).forEach(function (k) {
      interventions[k] = true; }); });
    var distinguishing = Object.keys(interventions).map(function (k) {
      var preds = mechanisms.map(function (m) { return m.predictions[k]; })
        .filter(Number.isFinite);
      var spread = preds.length > 1 ? Math.max.apply(null, preds) - Math.min.apply(null, preds) : 0;
      return { intervention: k, predictionSpread: spread,
        predictions: mechanisms.map(function (m) {
          return { mechanism: m.id, predicted: m.predictions[k] === undefined ? null : m.predictions[k] }; }) };
    }).sort(function (a, b) { return b.predictionSpread - a.predictionSpread; });
    var outcomes = Object.create(null);
    if (isObj(input.observedInterventions))
      Object.keys(input.observedInterventions).slice(0, 256).forEach(function (k) {
        outcomes[k] = input.observedInterventions[k]; });
    var tol = finiteIn(input.tolerance, 0, 1) ? input.tolerance : 0;
    var survivors = [], eliminated = [];
    mechanisms.forEach(function (m) {
      var failures = Object.keys(outcomes).filter(function (k) {
        return Number.isFinite(outcomes[k]) &&
          (!Number.isFinite(m.predictions[k]) ||
           Math.abs(m.predictions[k] - outcomes[k]) > tol); });
      if (failures.length) eliminated.push({ mechanism: m.id,
        failedInterventions: failures, status: "eliminated-by-recorded-intervention" });
      else survivors.push({ mechanism: m.id, status: "surviving-candidate",
        assumptions: m.assumptions });
    });
    return advisory({ ok: true, role: "multiplicity",
      component: "causal-reality-reconstruction", delegated: delegated,
      distinguishingObservations: distinguishing.slice(0, 10),
      survivors: survivors, eliminated: eliminated,
      note: "surviving is not proven; next distinguishing intervention is listed first" });
  }

  /* ===== Intelligence Singularity Laboratory =====
     A measurable limitation of the current architecture, competing
     prototype genomes, unseen problems, frozen-baseline compare,
     transfer check. May conclude the own architecture is
     inadequate. Scores recomputed via testGenome; asserted
     prototype scores ignored. */
  function singularityLab(input) {
    input = isObj(input) ? input : {};
    var limitation = isObj(input.limitation) ? input.limitation : {};
    var prototypes = (Array.isArray(input.prototypes) ? input.prototypes : [])
      .filter(validGenome).slice(0, 16);
    var unseenTrain = cleanCases(input.unseenTrainCases);
    var unseenHeld = cleanCases(input.unseenHeldOutCases);
    var transferTrain = cleanCases(input.transferTrainCases);
    var transferHeld = cleanCases(input.transferHeldOutCases);
    if (typeof limitation.metric !== "string" || !prototypes.length ||
        unseenTrain.length < 8 || unseenHeld.length < SPEC.promotionMinHeldOut)
      return advisory({ ok: false, abstain: true,
        reason: "lab needs a named measurable limitation, >=1 valid prototype genome, " +
          ">=8 unseen train and >=8 unseen held-out recorded cases" });
    var strictCases =
      rawCaseCount(input.unseenTrainCases) === unseenTrain.length &&
      rawCaseCount(input.unseenHeldOutCases) === unseenHeld.length &&
      (rawCaseCount(input.transferTrainCases) === transferTrain.length) &&
      (rawCaseCount(input.transferHeldOutCases) === transferHeld.length);
    function wins(test) {
      return strictCases && test.ok && test.heldOutValid &&
        test.representationInadequate && test.chosenOp !== "identity" &&
        Number.isFinite(test.heldOutAccuracy) &&
        Number.isFinite(test.baselineHeldOutAccuracy) &&
        test.heldOutAccuracy > test.baselineHeldOutAccuracy;
    }
    var results = prototypes.map(function (g) {
      var unseen = testGenome(g, unseenTrain, unseenHeld);
      var transfer = (transferTrain.length >= 8 && transferHeld.length >= SPEC.promotionMinHeldOut)
        ? testGenome(g, transferTrain, transferHeld) : null;
      return { genomeId: g.id,
        unseenHeldOutAccuracy: unseen.heldOutAccuracy,
        baselineUnseenAccuracy: unseen.baselineHeldOutAccuracy,
        beatsBaselineUnseen: wins(unseen),
        transferHeldOutAccuracy: transfer ? transfer.heldOutAccuracy : null,
        baselineTransferAccuracy: transfer ? transfer.baselineHeldOutAccuracy : null,
        beatsBaselineTransfer: !!(transfer && wins(transfer)),
        chosenRepresentation: unseen.chosenRepresentation,
        status: "prototype-candidate" };
    });
    var baseUnseen = results.length ? results[0].baselineUnseenAccuracy : null;
    var baseTransfer = results.length ? results[0].baselineTransferAccuracy : null;
    var anyWin = results.some(function (r) { return r.beatsBaselineUnseen; });
    var anyTransfer = results.some(function (r) {
      return r.beatsBaselineUnseen && r.beatsBaselineTransfer; });
    return advisory({ ok: true, role: "recursive",
      component: "singularity-laboratory",
      limitation: { metric: limitation.metric,
        description: typeof limitation.description === "string" ? limitation.description : "" },
      baselineUnseenAccuracy: baseUnseen, baselineTransferAccuracy: baseTransfer,
      prototypes: results,
      architectureAdequate: anyWin,
      conclusion: anyWin
        ? (anyTransfer ? "prototype beats frozen baseline on unseen problems and transfers (synthetic mechanism only)"
                       : "prototype beats frozen baseline on unseen problems; transfer unproven")
        : "own architecture inadequate for this limitation: no prototype beat the frozen baseline on unseen problems",
      discoveryClaim: false });
  }

  /* ===== Unknown-Unknown Observatory =====
     Shared assumptions across models, inexpressible questions
     (variables no model can express), systematically excluded
     evidence, unexplained residuals, absent research directions. */
  function unknownUnknownObservatory(input) {
    input = isObj(input) ? input : {};
    var models = (Array.isArray(input.models) ? input.models : []).filter(isObj).slice(0, 64);
    var assumptionCounts = Object.create(null);
    models.forEach(function (m) {
      (Array.isArray(m.assumptions) ? m.assumptions : [])
        .filter(function (s, i, a) { return typeof s === "string" && a.indexOf(s) === i; })
        .slice(0, 64)
        .forEach(function (s) { assumptionCounts[s] = (assumptionCounts[s] || 0) + 1; }); });
    var shared = Object.keys(assumptionCounts)
      .filter(function (s) { return models.length > 1 && assumptionCounts[s] === models.length; })
      .map(function (s) { return { assumption: s, sharedByAllModels: true,
        risk: "agreement among models sharing this assumption is not verification" }; });
    var expressible = Object.create(null);
    models.forEach(function (m) {
      (Array.isArray(m.variables) ? m.variables : []).slice(0, 64).forEach(function (v) {
        if (typeof v === "string") expressible[v] = true; }); });
    var residualVars = Object.create(null);
    (Array.isArray(input.residuals) ? input.residuals : []).filter(isObj).slice(0, 500)
      .forEach(function (r) { (Array.isArray(r.variables) ? r.variables : []).slice(0, 64)
        .forEach(function (v) { if (typeof v === "string") residualVars[v] = true; }); });
    var inexpressible = Object.keys(residualVars)
      .filter(function (v) { return !expressible[v]; })
      .map(function (v) { return { variable: v,
        question: "no current model can express '" + v + "'; what representation would?" }; });
    var expected = (Array.isArray(input.expectedEvidenceTypes) ? input.expectedEvidenceTypes : [])
      .filter(function (s) { return typeof s === "string"; }).slice(0, 128);
    var present = Object.create(null);
    (Array.isArray(input.evidence) ? input.evidence : []).filter(isObj).slice(0, 1000)
      .forEach(function (e) { if (typeof e.type === "string") present[e.type] = true; });
    var excluded = expected.filter(function (t) { return !present[t]; })
      .map(function (t) { return { evidenceType: t,
        note: "systematically absent from the record; absence may be selection, not reality" }; });
    var allVars = Object.keys(expressible).concat(Object.keys(residualVars))
      .filter(function (v, i, a) { return a.indexOf(v) === i; }).sort().slice(0, 128);
    var coObserved = Object.create(null);
    (Array.isArray(input.coObservedPairs) ? input.coObservedPairs : []).slice(0, 1000).forEach(function (p) {
      if (Array.isArray(p) && p.length === 2) coObserved[p.slice().sort().join("|")] = true; });
    var absentDirections = [];
    for (var i = 0; i < allVars.length; i++) for (var j = i + 1; j < allVars.length; j++)
      if (!coObserved[allVars[i] + "|" + allVars[j]])
        absentDirections.push({ pair: [allVars[i], allVars[j]],
          note: "never co-observed; interaction unknown" });
    return advisory({ ok: true, role: "frontier",
      component: "unknown-unknown-observatory",
      sharedAssumptions: shared, inexpressibleQuestions: inexpressible,
      systematicallyExcludedEvidence: excluded,
      unexplainedResiduals: (Array.isArray(input.residuals) ? input.residuals.length : 0),
      absentResearchDirections: absentDirections.slice(0, 20),
      note: "observatory output is questions and absences, never findings" });
  }

  /* ===== Breakthrough unlock graph =====
     Only breakthroughs carrying recorded validation (unique
     disjoint held-out cases whose per-case predictions recompute
     to beating the frozen baseline) count as validated nodes; the rest stay
     hypothetical and unlock nothing. Score = weighted reachable
     downstream capabilities; combinations tested for synergy. */
  function validatedBreakthrough(b) {
    if (!isObj(b) || typeof b.id !== "string") return false;
    var v = isObj(b.validation) ? b.validation : null;
    if (!v || !validGenome(v.genome)) return false;
    var minting = cleanCases(v.mintingCases);
    var held = cleanCases(v.heldOutCases);
    var heldIds = held.map(function (c) { return c.id; });
    var mintIds = minting.map(function (c) { return c.id; });
    if (minting.length < 8 || held.length < SPEC.promotionMinHeldOut) return false;
    if (rawCaseCount(v.mintingCases) !== minting.length ||
        rawCaseCount(v.heldOutCases) !== held.length) return false;
    if (v.n !== undefined && v.n !== held.length) return false;
    if (heldIds.filter(function (id, i) { return heldIds.indexOf(id) === i; }).length !== heldIds.length) return false;
    if (heldIds.some(function (id) { return mintIds.indexOf(id) >= 0; })) return false;
    if (uniqueContentCount(minting) < 8 ||
        uniqueContentCount(held) < SPEC.promotionMinHeldOut) return false;
    if (sameContentMultiset(minting, held)) return false;
    /* Candidate and baseline accuracies are RECOMPUTED by fitting
       the bound genome on minting cases and testing on held-out.
       Supplied candidatePrediction/baselinePrediction/asserted
       accuracies are ignored, so copying labels cannot validate. */
    var test = testGenome(v.genome, minting, held);
    return !!(test.ok && test.heldOutValid && test.representationInadequate &&
      test.chosenOp !== "identity" &&
      Number.isFinite(test.heldOutAccuracy) &&
      Number.isFinite(test.baselineHeldOutAccuracy) &&
      test.heldOutAccuracy > test.baselineHeldOutAccuracy);
  }
  function breakthroughGraph(input) {
    input = isObj(input) ? input : {};
    var nodes = (Array.isArray(input.breakthroughs) ? input.breakthroughs : [])
      .filter(function (b) { return isObj(b) && typeof b.id === "string"; }).slice(0, 64);
    var byId = Object.create(null);
    nodes = nodes.filter(function (b) {
      if (byId[b.id]) return false; byId[b.id] = b; return true; });
    function unlocks(b) { return (Array.isArray(b.unlocks) ? b.unlocks : [])
      .filter(function (id) { return typeof id === "string" && byId[id]; }); }
    function reachable(startIds) {
      var seen = Object.create(null), stack = startIds.slice();
      while (stack.length) { var id = stack.pop();
        unlocks(byId[id]).forEach(function (next) {
          if (!seen[next] && startIds.indexOf(next) < 0) {
            seen[next] = true; stack.push(next); } }); }
      return Object.keys(seen);
    }
    var scored = nodes.map(function (b) {
      var validated = validatedBreakthrough(b);
      var reach = validated ? reachable([b.id]) : [];
      var weight = finiteIn(b.capabilityWeight, 0, 10) ? b.capabilityWeight : 1;
      return { id: b.id, validated: validated,
        status: validated ? "validated-breakthrough-synthetic" : "hypothetical-breakthrough",
        hypothetical: !validated, discoveryClaim: false,
        unlocks: unlocks(b), reachableDownstream: reach,
        unlockScore: validated ? weight * reach.length : 0 };
    }).sort(function (a, b) { return b.unlockScore - a.unlockScore; });
    var combinations = [];
    var validNodes = scored.filter(function (s) { return s.validated; });
    for (var i = 0; i < validNodes.length; i++)
      for (var j = i + 1; j < validNodes.length; j++) {
        var a = validNodes[i], b = validNodes[j];
        var union = reachable([a.id, b.id]);
        var separate = Object.create(null);
        a.reachableDownstream.concat(b.reachableDownstream)
          .forEach(function (id) { separate[id] = true; });
        combinations.push({ pair: [a.id, b.id],
          combinedReachable: union.length,
          synergy: union.length - Object.keys(separate).length,
          note: "combination tested on graph reachability only (synthetic)" });
      }
    return advisory({ ok: true, role: "evolutionary",
      component: "breakthrough-unlock-graph", breakthroughs: scored,
      combinations: combinations.slice(0, 20),
      note: "hypothetical breakthroughs unlock nothing and score zero" });
  }

  /* ===== Multiplication cycle =====
     Budget-gated orchestration of the seven roles over existing
     engines (delegated, summarised — raw delegated output never
     passed through, so no score/confidence/publication leakage).
     Budget 0 or invalid runs nothing. Input never mutated.
     Appends provenance to memory when supplied. Never publishes,
     never promotes. */
  function multiplicationCycle(input, engines, memory) {
    var raw = isObj(input) ? input : {};
    try { input = clone(raw); } catch (e) {
      return advisory({ ok: false, abstain: true, stages: [],
        reason: "input not serialisable (circular or non-JSON); nothing run" }); }
    engines = isObj(engines) ? engines : {};
    var budget = Number.isInteger(input.budget) ? input.budget : null;
    if (budget === null || budget < 0 || budget > SPEC.maxBudget)
      return advisory({ ok: false, abstain: true, stages: [],
        reason: "budget must be an integer 0.." + SPEC.maxBudget + "; invalid budget runs nothing" });
    var trace = advisory({ ok: true, component: "multiplication-cycle",
      budget: budget, spent: 0, stages: [], rolesExercised: [] });
    function stage(role, name, cost, fn) {
      if (trace.spent + cost > budget) {
        trace.stages.push({ role: role, stage: name, result: "budget-exceeded",
          cost: cost, spent: trace.spent, budget: budget });
        return null;
      }
      trace.spent += cost;
      function provenance(partition, kind, payload) {
        if (!memory) return;
        try { memory.append(partition, kind, payload, { cycle: input.id || null }); }
        catch (e) { trace.memoryError = String(e && e.message || e); }
      }
      try { var out = fn();
        trace.stages.push({ role: role, stage: name, result: "ok", cost: cost, output: out });
        if (trace.rolesExercised.indexOf(role) < 0) trace.rolesExercised.push(role);
        var outHash = null;
        try { outHash = hash(stable(out === undefined ? null : out)); } catch (e) {}
        provenance(name === "adversarial-challenge" ? "negative" : "cycle",
          name, { ok: true, role: role, outputHash: outHash });
        return out;
      } catch (e) {
        trace.stages.push({ role: role, stage: name, result: "failed", cost: cost,
          error: String(e && e.message || e) });
        provenance("negative", name + "-failure",
          { error: String(e && e.message || e) });
        return null;
      }
    }
    function delegateSummary(owner, fn, summarise) {
      return function () { var r = fn();
        return { delegatedTo: owner, summary: summarise(r) }; };
    }
    if (Array.isArray(input.trainCases) && input.trainCases.length)
      stage("genesis", "reality-compiler", 5, function () {
        return realityCompile(input); });
    if (Array.isArray(input.variables) && input.variables.length)
      stage("genesis", "uncreated-knowledge", 3, function () {
        return uncreatedKnowledge(input); });
    if (Array.isArray(input.mechanisms) && input.mechanisms.length)
      stage("multiplicity", "causal-reconstruction", 4, function () {
        return causalReconstruction(input, engines); });
    stage("frontier", "possibility-archaeology", 2, function () {
      return possibilityArchaeology(input); });
    stage("frontier", "unknown-unknown-observatory", 2, function () {
      return unknownUnknownObservatory(input); });
    if (engines.odi && typeof engines.odi.blindSpots === "function")
      stage("frontier", "odi-blind-spots", 2, delegateSummary("ODI.blindSpots",
        function () { return engines.odi.blindSpots(clone(input.records || [])); },
        function (r) { return { dimensions: r && Array.isArray(r.aggregate) ? r.aggregate.length : null }; }));
    if (engines.hode && typeof engines.hode.discover === "function" && input.claim)
      stage("multiplicity", "hode-causal-abductive", 3, delegateSummary("HODE.discover",
        function () { return engines.hode.discover(clone(input.records || [])); },
        function (r) { return { hypotheses: r && Array.isArray(r.hypotheses) ? r.hypotheses.length : null }; }));
    if (engines.acs && typeof engines.acs.adversarialLab === "function")
      stage("reality", "adversarial-challenge", 3, delegateSummary("ACS.adversarialLab",
        function () { return engines.acs.adversarialLab(clone(input.conclusion || {})); },
        function (r) { return { challenges: r && Array.isArray(r.challenges) ? r.challenges.length : null }; }));
    if (isObj(input.genome) && Array.isArray(input.trainCases) && input.trainCases.length)
      stage("evolutionary", "genome-test", 3, function () {
        return testGenome(input.genome, input.trainCases, input.heldOutCases); });
    if (isObj(input.limitation) && Array.isArray(input.prototypes) && input.prototypes.length)
      stage("recursive", "singularity-laboratory", 4, function () {
        return singularityLab(input); });
    if (Array.isArray(input.breakthroughs) && input.breakthroughs.length)
      stage("evolutionary", "breakthrough-unlock-graph", 2, function () {
        return breakthroughGraph(input); });
    if (memory) stage("continuity", "provenance-verify", 1, function () {
      return memory.verify(); });
    trace.remainingBudget = budget - trace.spent;
    return trace;
  }

  /* Advisory panel summary for the intelligence page / app-v2:
     counts and questions only, no scores. */
  function advise(input) {
    try { input = isObj(input) ? clone(input) : {}; }
    catch (e) { input = {}; }
    var records = Array.isArray(input.records) ? input.records.slice(0, 1000) : [];
    var arch = possibilityArchaeology({
      missingEvidence: records.length ? [] : [{ type: "any-record", impact: 0.8, uncertainty: 0.8 }],
      contradictions: [], failedPredictions: [] });
    var obs = unknownUnknownObservatory({ models: [], residuals: [],
      expectedEvidenceTypes: ["counter-evidence", "base-rate", "resolution-criteria"],
      evidence: records.map(function (r) { return { type: r && r.evidenceType }; }) });
    return advisory({ ok: true, recordsRead: records.length,
      roles: SPEC.roles.slice(), horizons: SPEC.horizons.slice(),
      possibilities: arch.possibilities,
      excludedEvidence: obs.systematicallyExcludedEvidence,
      note: "Advisory only: representation invention, hypothetical possibilities and " +
        "unknown-unknown questions. Never a score, confidence or publication change. " +
        "Synthetic-benchmarked mechanism; not yet demonstrated on real resolved records; not AGI/ASI." });
  }

  var api = { SPEC: SPEC, OPERATORS: OPERATORS,
    createMemory: createMemory,
    realityCompile: realityCompile, applyRule: applyRule,
    uncreatedKnowledge: uncreatedKnowledge,
    testCandidateKnowledge: testCandidateKnowledge,
    makeGenome: makeGenome, validGenome: validGenome,
    testGenome: testGenome, mutateGenome: mutateGenome,
    combineGenomes: combineGenomes, splitGenome: splitGenome,
    checkCompatibility: checkCompatibility, promotionGate: promotionGate,
    recordPerformance: recordPerformance,
    possibilityArchaeology: possibilityArchaeology,
    claimDiscovery: claimDiscovery,
    causalReconstruction: causalReconstruction,
    singularityLab: singularityLab,
    unknownUnknownObservatory: unknownUnknownObservatory,
    breakthroughGraph: breakthroughGraph,
    validatedBreakthrough: validatedBreakthrough,
    multiplicationCycle: multiplicationCycle, advise: advise,
    hash: hash, stableStringify: stable };
  root.ApexIME = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
