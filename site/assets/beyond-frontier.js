/* ApexVoidX Beyond-Frontier / Open-Ended Discovery Intelligence (ODI),
   2026-12-22. ONE unified module, byte-identical in app-v2 and in
   production (hash-pinned like aci.js / hode.js). Deterministic,
   offline, no DOM, no network.

   What it is, honestly: a MECHANISM, not demonstrated intelligence,
   and not AGI/ASI. Three compounding cores share one native,
   hash-chained memory interface:
   (1) World Model Intelligence — executable competing models: a rule
       DSL, program synthesis from observations (enumeration scored by
       fit minus a complexity/MDL penalty), simulation, prediction on
       unseen inputs, and revision/rejection as new observations land.
   (2) Discovery Intelligence — problem-space invention (worthwhile
       questions ranked by expected information gain, falsification
       power, cost and impact), hypothesis-space expansion (negation,
       confounder, reverse causation, scope and mechanism variants),
       experimental agency (choose the next experiment by expected
       entropy reduction over the competing-model posterior), and
       blind-spot discovery (omissions against an explicit checklist).
   (3) Evolutionary Intelligence — an archive of competing
       investigative algorithms (genomes = search-policy weights),
       controlled seeded mutation/recombination/selection, and
       self-expanding research skills mined from successful traces.
       Promotion gate: a skill/algorithm is promoted ONLY with a
       held-out evidence record (disjoint ids, minimum n, beats its
       frozen baseline); without one it stays a candidate, always.

   Advisory / policy-only, like ACI and HODE: it reads evidence,
   provenance, memory, outcomes and ACI/HODE summaries and returns
   questions, models, experiments and traces. It NEVER changes a
   score, a confidence, or a publication decision; the
   human-publication gate is untouched. All benchmark results so far
   are synthetic (demonstratedOnRealRecords: false). */
(function (root) {
  "use strict";
  var SPEC = Object.freeze({
    version: "odi-v1",
    mechanism: true,
    demonstratedOnRealRecords: false,
    advisory: true,
    scoreEffect: "none",
    confidenceEffect: "none",
    publicationEffect: "none",
    complexityPenalty: 0.02,     /* MDL-style penalty per program node */
    memoryShapeDiscount: 0.25,   /* penalty multiplier for known shapes */
    rejectBelowAccuracy: 0.5,    /* revised models below this are rejected */
    promotionMinHeldOut: 8,      /* held-out cases required to promote */
    maxMemoryRecords: 5000
  });

  /* ---- deterministic utilities ---- */
  function rng(seed) { /* mulberry32 */
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(s) { /* FNV-1a 32-bit, hex; chain integrity, not security */
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193);
    }
    return ("0000000" + (h >>> 0).toString(16)).slice(-8);
  }
  function stable(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + stable(v[k]);
    }).join(",") + "}";
  }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function entropy(ps) {
    var h = 0;
    ps.forEach(function (p) { if (p > 0) h -= p * Math.log2(p); });
    return h;
  }

  /* ---- shared native memory: hash-chained, capped at
     SPEC.maxMemoryRecords (oldest records dropped past the cap) ---- */
  function createMemory(storage, key) {
    var records = [];
    var loadBlocked = false;
    var storageLoaded = !storage;
    var storeKey = key || "apexvoidx.odi.v1";
    function persist() {
      if (!storage) return true;
      var before;
      try { before = storage.getItem(storeKey); }
      catch (e) { return false; }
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
        throw new Error("ODI memory mutation refused; stored memory is unreadable. Original bytes remain preserved; recover or reload before writing.");
    }
    var mem = {
      records: records,
      append: function (kind, payload, provenance) {
        assertMemoryWritable();
        var saved = records.slice();
        var prev = records.length ? records[records.length - 1].hash : "0";
        var rec = { seq: records.length, kind: String(kind),
          payload: clone(payload) || null,
          provenance: provenance ? clone(provenance) : null, prev: prev };
        rec.hash = hash(stable([rec.seq, rec.kind, rec.payload, rec.provenance, prev]));
        rec.id = "odi-" + rec.hash + "-" + rec.seq;
        records.push(rec);
        if (records.length > SPEC.maxMemoryRecords)
          records.splice(0, records.length - SPEC.maxMemoryRecords);
        if (!persist()) {
          records.length = 0; saved.forEach(function (r) { records.push(r); });
          throw new Error("ODI memory write failed; new record is not durable and in-memory state was restored.");
        }
        return clone(rec);
      },
      query: function (kind) {
        return records.filter(function (r) { return !kind || r.kind === kind; })
          .map(clone);
      },
      verify: function () {
        for (var i = 0; i < records.length; i++) {
          var r = records[i];
          if (r.hash !== hash(stable([r.seq, r.kind, r.payload, r.provenance, r.prev])))
            return { ok: false, atSeq: r.seq };
          if (i > 0 && r.prev !== records[i - 1].hash)
            return { ok: false, atSeq: r.seq };
        }
        return { ok: true, count: records.length };
      },
      load: function () {
        if (!storage) { loadBlocked = false; storageLoaded = true; return { loaded: 0 }; }
        var saved = records.slice();
        try {
          var raw = storage.getItem(storeKey);
          var parsed = raw ? JSON.parse(raw) : [];
          if (!Array.isArray(parsed)) throw new Error("invalid shape");
          records.length = 0;
          parsed.forEach(function (r) { records.push(r); });
          var v = mem.verify();
          if (!v.ok) throw new Error("chain broken at " + v.atSeq);
          loadBlocked = false;
          storageLoaded = true;
          return { loaded: records.length };
        } catch (e) {
          records.length = 0; saved.forEach(function (r) { records.push(r); });
          loadBlocked = true;
          storageLoaded = false;
          return { loaded: 0, error: String(e && e.message || e) };
        }
      },
      exportState: function () {
        return JSON.stringify({ kind: "apexvoidx-odi", version: SPEC.version,
          records: records });
      },
      /* Fail-closed import: chain must verify or nothing is adopted. */
      importState: function (text) {
        assertMemoryWritable();
        var d = JSON.parse(text);
        if (!d || d.kind !== "apexvoidx-odi" || !Array.isArray(d.records))
          throw new Error("not an ODI export");
        var saved = records.slice();
        records.length = 0;
        d.records.forEach(function (r) { records.push(r); });
        if (!mem.verify().ok) {
          records.length = 0;
          saved.forEach(function (r) { records.push(r); });
          throw new Error("ODI import hash chain broken; nothing adopted");
        }
        if (!persist()) {
          records.length = 0; saved.forEach(function (r) { records.push(r); });
          throw new Error("ODI import write failed; prior in-memory state was restored.");
        }
        return { imported: records.length };
      }
    };
    return mem;
  }

  /* ================= Core 1: World Model Intelligence =================
     Rule DSL (executable programs, JSON-serialisable):
       {op:"const", value:0|1}
       {op:"feature", name}                 binary feature (truthy = 1)
       {op:"cmp", name, threshold, dir}     numeric: dir ">" or "<="
       {op:"not", arg}
       {op:"and"|"or"|"xor", args:[p,q]}
       {op:"parity", names:[...]}           XOR of named binary features
     Synthesis enumerates literals, threshold rules, parity subsets,
     binary combinations of literals, and combinations of a binary
     program with a literal — scored by accuracy minus a per-node
     complexity penalty (discounted for shapes already in memory,
     which is how experience compounds across tasks). Competing
     models are retained side by side with posterior weights. */
  function evalProgram(p, input) {
    input = input || {};
    switch (p.op) {
      case "const": return p.value ? 1 : 0;
      case "feature": return input[p.name] ? 1 : 0;
      case "cmp": {
        var v = Number(input[p.name]);
        if (!Number.isFinite(v)) return 0;
        return (p.dir === "<=" ? v <= p.threshold : v > p.threshold) ? 1 : 0;
      }
      case "not": return evalProgram(p.arg, input) ? 0 : 1;
      case "and": return p.args.every(function (a) { return evalProgram(a, input); }) ? 1 : 0;
      case "or": return p.args.some(function (a) { return evalProgram(a, input); }) ? 1 : 0;
      case "xor": return p.args.reduce(function (acc, a) {
        return acc ^ evalProgram(a, input); }, 0);
      case "parity": return p.names.reduce(function (acc, n) {
        return acc ^ (input[n] ? 1 : 0); }, 0);
      default: throw new Error("unknown DSL op: " + p.op);
    }
  }
  function programSize(p) {
    if (p.op === "not") return 1 + programSize(p.arg);
    if (p.args) return 1 + p.args.reduce(function (s, a) { return s + programSize(a); }, 0);
    if (p.op === "parity") return p.names.length;
    return 1;
  }
  function programShape(p) { /* structure only, feature names erased */
    if (p.op === "not") return "not(" + programShape(p.arg) + ")";
    if (p.args) return p.op + "(" + p.args.map(programShape).sort().join(",") + ")";
    if (p.op === "parity") return "parity" + p.names.length;
    if (p.op === "cmp") return "cmp";
    return p.op;
  }
  function describeProgram(p) {
    switch (p.op) {
      case "const": return String(p.value);
      case "feature": return p.name;
      case "cmp": return p.name + p.dir + p.threshold;
      case "not": return "NOT(" + describeProgram(p.arg) + ")";
      case "parity": return "PARITY(" + p.names.join(",") + ")";
      default: return p.op.toUpperCase() + "(" +
        p.args.map(describeProgram).join(",") + ")";
    }
  }
  function featureNames(observations) {
    var seen = {}, names = [];
    observations.forEach(function (o) {
      Object.keys(o.features || {}).forEach(function (k) {
        if (!seen[k]) { seen[k] = 1; names.push(k); }
      });
    });
    return names.sort();
  }
  function isBinaryFeature(observations, name) {
    return observations.every(function (o) {
      var v = (o.features || {})[name];
      return v === 0 || v === 1 || v === true || v === false || v === undefined;
    });
  }
  function candidatePrograms(observations) {
    var names = featureNames(observations);
    var literals = [];
    names.forEach(function (n) {
      if (isBinaryFeature(observations, n)) {
        literals.push({ op: "feature", name: n });
        literals.push({ op: "not", arg: { op: "feature", name: n } });
      } else {
        var vals = observations.map(function (o) { return Number(o.features[n]); })
          .filter(Number.isFinite).sort(function (a, b) { return a - b; });
        var thresholds = [];
        for (var i = 0; i < vals.length - 1; i++) {
          var mid = (vals[i] + vals[i + 1]) / 2;
          if (vals[i] !== vals[i + 1] && thresholds.indexOf(mid) === -1)
            thresholds.push(mid);
        }
        /* Cap thresholds deterministically (evenly spaced quantiles). */
        if (thresholds.length > 7) {
          var picked = [];
          for (var q = 0; q < 7; q++)
            picked.push(thresholds[Math.floor(q * thresholds.length / 7)]);
          thresholds = picked;
        }
        thresholds.forEach(function (t) {
          literals.push({ op: "cmp", name: n, threshold: t, dir: ">" });
          literals.push({ op: "cmp", name: n, threshold: t, dir: "<=" });
        });
      }
    });
    var programs = [{ op: "const", value: 0 }, { op: "const", value: 1 }]
      .concat(literals);
    var binaryNames = names.filter(function (n) {
      return isBinaryFeature(observations, n); });
    /* parity subsets of size 2..4 */
    function subsets(arr, k, start, cur, out) {
      if (cur.length === k) { out.push(cur.slice()); return; }
      for (var i = start; i < arr.length; i++) {
        cur.push(arr[i]); subsets(arr, k, i + 1, cur, out); cur.pop();
      }
    }
    [2, 3, 4].forEach(function (k) {
      var out = []; subsets(binaryNames, k, 0, [], out);
      out.forEach(function (s) { programs.push({ op: "parity", names: s }); });
    });
    var pairs = [];
    for (var i = 0; i < literals.length; i++)
      for (var j = i + 1; j < literals.length; j++) {
        /* skip literal vs its own negation / same feature pairings */
        var a = literals[i], b = literals[j];
        var fa = a.op === "not" ? a.arg.name : a.name;
        var fb = b.op === "not" ? b.arg.name : b.name;
        if (fa === fb) continue;
        ["and", "or", "xor"].forEach(function (op) {
          pairs.push({ op: op, args: [a, b] });
        });
      }
    programs = programs.concat(pairs);
    /* one more level: binary program combined with a fresh literal */
    var triples = [];
    pairs.forEach(function (p) {
      var used = {};
      (function collect(x) {
        if (x.name) used[x.name] = 1;
        if (x.arg) collect(x.arg);
        if (x.args) x.args.forEach(collect);
      })(p);
      literals.forEach(function (lit) {
        var f = lit.op === "not" ? lit.arg.name : lit.name;
        if (used[f]) return;
        triples.push({ op: "and", args: [p, lit] });
        triples.push({ op: "or", args: [p, lit] });
      });
    });
    return programs.concat(triples);
  }
  function scoreProgram(p, observations, knownShapes) {
    var correct = 0;
    observations.forEach(function (o) {
      if (evalProgram(p, o.features) === (o.outcome ? 1 : 0)) correct++;
    });
    var accuracy = observations.length ? correct / observations.length : 0;
    var discount = knownShapes && knownShapes[programShape(p)]
      ? SPEC.memoryShapeDiscount : 1;
    var penalty = SPEC.complexityPenalty * programSize(p) * discount;
    return { accuracy: accuracy, correct: correct, penalty: penalty,
      score: accuracy - penalty };
  }
  /* Synthesise competing models. Returns top-k by score with distinct
     prediction signatures where possible, posterior weights, and the
     shape of the winner (for memory). Never mutates observations. */
  function synthesize(observations, options) {
    options = options || {};
    var obs = Array.isArray(observations) ? observations : [];
    var knownShapes = {};
    if (options.memory) {
      options.memory.query("world-model").forEach(function (r) {
        if (r.payload && r.payload.shape) knownShapes[r.payload.shape] = 1;
      });
    }
    (options.knownShapes || []).forEach(function (s) { knownShapes[s] = 1; });
    var scored = candidatePrograms(obs).map(function (p) {
      var s = scoreProgram(p, obs, knownShapes);
      return { program: p, description: describeProgram(p),
        shape: programShape(p), size: programSize(p),
        accuracy: s.accuracy, correct: s.correct, penalty: s.penalty,
        score: s.score, status: "candidate" };
    }).sort(function (a, b) {
      return b.score - a.score || a.size - b.size ||
        (a.description < b.description ? -1 : 1);
    });
    var topK = options.topK || 5;
    var models = [], signatures = {};
    for (var i = 0; i < scored.length && models.length < topK; i++) {
      var sig = obs.map(function (o) {
        return evalProgram(scored[i].program, o.features); }).join("");
      if (signatures[sig] && models.length >= 2) continue;
      signatures[sig] = 1;
      models.push(scored[i]);
    }
    /* Posterior over retained models (temperature on score). */
    var max = models.length ? models[0].score : 0;
    var weights = models.map(function (m) {
      return Math.exp((m.score - max) * Math.max(obs.length, 1)); });
    var total = weights.reduce(function (s, w) { return s + w; }, 0) || 1;
    models.forEach(function (m, idx) { m.weight = weights[idx] / total; });
    if (options.memory && models.length) {
      options.memory.append("world-model",
        { shape: models[0].shape, description: models[0].description,
          accuracy: models[0].accuracy, observations: obs.length },
        options.provenance || null);
    }
    return { models: models, observations: obs.length,
      candidatesConsidered: scored.length,
      demonstratedOnRealRecords: false,
      scoreEffect: "none", publicationEffect: "none" };
  }
  function predict(models, input) {
    var p = 0, votes = [];
    (models || []).forEach(function (m) {
      var y = evalProgram(m.program, input);
      p += (m.weight || 0) * y;
      votes.push({ description: m.description, prediction: y, weight: m.weight || 0 });
    });
    return { probability: p, prediction: p >= 0.5 ? 1 : 0, votes: votes };
  }
  function simulate(models, inputs) {
    return (inputs || []).map(function (input) {
      var r = predict(models, input);
      return { input: clone(input), prediction: r.prediction,
        probability: r.probability };
    });
  }
  /* Revise competing models against new observations: reweight by
     likelihood, reject models that fall below the accuracy floor,
     retain the rest side by side. Rejection is recorded, not hidden. */
  function revise(models, newObservations, options) {
    options = options || {};
    var obs = Array.isArray(newObservations) ? newObservations : [];
    var revised = (models || []).map(function (m) {
      var correct = 0;
      obs.forEach(function (o) {
        if (evalProgram(m.program, o.features) === (o.outcome ? 1 : 0)) correct++;
      });
      var acc = obs.length ? correct / obs.length : m.accuracy;
      var out = clone(m);
      out.revisionAccuracy = acc;
      out.revisionObservations = obs.length;
      out.status = acc < SPEC.rejectBelowAccuracy ? "rejected" : "retained";
      out.weight = (m.weight || 0) * Math.pow(Math.max(acc, 0.01), obs.length);
      return out;
    });
    var total = revised.reduce(function (s, m) { return s + m.weight; }, 0);
    revised.forEach(function (m) {
      m.weight = total > 0 ? m.weight / total : 0;
      if (m.status === "rejected") m.weight = 0;
    });
    var kept = revised.filter(function (m) { return m.status === "retained"; });
    var keptTotal = kept.reduce(function (s, m) { return s + m.weight; }, 0);
    kept.forEach(function (m) { m.weight = keptTotal > 0 ? m.weight / keptTotal : 0; });
    if (options.memory) {
      options.memory.append("model-revision",
        { retained: kept.map(function (m) { return m.description; }),
          rejected: revised.filter(function (m) {
            return m.status === "rejected"; })
            .map(function (m) { return m.description; }),
          observations: obs.length }, options.provenance || null);
    }
    return { models: revised, retained: kept.length,
      rejected: revised.length - kept.length,
      scoreEffect: "none", publicationEffect: "none" };
  }

  /* ================= Core 2: Discovery Intelligence ================= */
  var BLIND_SPOT_CHECKLIST = [
    { key: "counter-evidence", label: "Counter-evidence sought",
      present: function (r) {
        return r.counterEvidenceStatus === "present" ||
          (Array.isArray(r.evidence) && r.evidence.some(function (e) {
            return e && e.stance === "contradicting"; })) ||
          r.counterAttempted === true; } },
    { key: "base-rate", label: "Base rate / denominator stated",
      present: function (r) { return r.baseRate != null || r.denominator != null; } },
    { key: "source-independence", label: "Source independence assessed",
      present: function (r) {
        return r.independenceAssessed === true || r.independentSources != null; } },
    { key: "alternative-explanation", label: "Alternative explanation considered",
      present: function (r) {
        return Array.isArray(r.alternatives) && r.alternatives.length > 0; } },
    { key: "resolution-criteria", label: "Resolution criteria defined in advance",
      present: function (r) { return !!r.resolutionCriteria; } },
    { key: "temporal-scope", label: "Temporal scope / deadline stated",
      present: function (r) { return !!r.deadline || !!r.temporalScope; } },
    { key: "selection-effect", label: "Selection effect considered",
      present: function (r) { return r.selectionConsidered === true; } },
    { key: "provenance", label: "Evidence provenance recorded",
      present: function (r) {
        return Array.isArray(r.evidence) && r.evidence.length > 0 &&
          r.evidence.every(function (e) { return e && (e.url || e.provenance); }); } }
  ];
  /* Blind-spot discovery: which checklist dimensions are missing,
     per record and in aggregate. Absence is reported as absence. */
  function blindSpots(records) {
    var recs = Array.isArray(records) ? records : [];
    var perRecord = recs.map(function (r) {
      r = r && typeof r === "object" ? r : {};
      var missing = BLIND_SPOT_CHECKLIST.filter(function (c) {
        return !c.present(r); }).map(function (c) { return c.key; });
      return { id: r.id || null, missing: missing,
        coverage: recs.length
          ? (BLIND_SPOT_CHECKLIST.length - missing.length) / BLIND_SPOT_CHECKLIST.length
          : 0 };
    });
    var aggregate = BLIND_SPOT_CHECKLIST.map(function (c) {
      var missingIn = perRecord.filter(function (p) {
        return p.missing.indexOf(c.key) !== -1; }).length;
      return { key: c.key, label: c.label, missingIn: missingIn,
        of: recs.length,
        rate: recs.length ? missingIn / recs.length : 0 };
    }).sort(function (a, b) { return b.rate - a.rate; });
    return { perRecord: perRecord, aggregate: aggregate,
      checklist: BLIND_SPOT_CHECKLIST.map(function (c) { return c.key; }),
      scoreEffect: "none", publicationEffect: "none" };
  }
  /* Hypothesis-space expansion: structured variants of a hypothesis
     {cause, effect, scope, mechanism}. Each variant carries the
     observation that would falsify it. */
  function expandHypotheses(hypothesis) {
    var h = hypothesis && typeof hypothesis === "object" ? hypothesis : {};
    var cause = h.cause || "X", effect = h.effect || "Y";
    var scope = h.scope || "all cases", mechanism = h.mechanism || "direct";
    function variant(kind, statement, falsifier) {
      return { kind: kind, statement: statement,
        falsificationTest: { wouldRefuteIf: falsifier },
        status: "candidate" };
    }
    return [
      variant("original", cause + " causes " + effect + " via " + mechanism +
        " in " + scope,
        effect + " occurs at the same rate with and without " + cause),
      variant("negation", cause + " does not cause " + effect + " in " + scope,
        "removing " + cause + " reliably removes " + effect),
      variant("confounder", "a third factor drives both " + cause + " and " + effect,
        "the " + cause + "/" + effect + " association survives controlling for every measured confounder"),
      variant("reverse-causation", effect + " causes " + cause + " in " + scope,
        cause + " reliably precedes " + effect + " and intervening on " + effect + " does not move " + cause),
      variant("scope-narrow", cause + " causes " + effect + " only in a sub-scope of " + scope,
        "the effect is uniform across every sub-scope of " + scope),
      variant("scope-widen", cause + " causes " + effect + " beyond " + scope,
        "the effect vanishes immediately outside " + scope),
      variant("mechanism-alternative", cause + " causes " + effect +
        " via a mechanism other than " + mechanism,
        "blocking " + mechanism + " abolishes the effect entirely"),
      variant("threshold", cause + " causes " + effect +
        " only above a threshold level of " + cause,
        "the effect grows smoothly from the smallest level of " + cause)
    ];
  }
  /* Problem-space invention: rank candidate questions. Context:
     {variables:[{name, anomaly, explored}], exploredPairs:["a|b"],
      unresolved:[ids], blindSpotRates:{key:rate}}
     Worth = expected information gain proxy (anomaly product for
     unexplored pairs) x impact / cost, with falsification power.
     Deterministic; ties break by question id. */
  function inventQuestions(context, options) {
    context = context && typeof context === "object" ? context : {};
    options = options || {};
    var vars = Array.isArray(context.variables) ? context.variables : [];
    var explored = {};
    (context.exploredPairs || []).forEach(function (p) { explored[p] = 1; });
    var weights = Object.assign({ infoGain: 1, impact: 1, cost: 1,
      falsification: 1 }, options.weights || {});
    var questions = [];
    for (var i = 0; i < vars.length; i++)
      for (var j = i + 1; j < vars.length; j++) {
        var a = vars[i], b = vars[j];
        var pairKey = [a.name, b.name].sort().join("|");
        var already = !!explored[pairKey];
        var anomaly = Math.sqrt(Math.max(a.anomaly || 0, 0) *
          Math.max(b.anomaly || 0, 0));
        var infoGain = already ? anomaly * 0.1 : 0.2 + anomaly;
        var impact = ((a.impact || 0.5) + (b.impact || 0.5)) / 2;
        var cost = ((a.cost || 0.5) + (b.cost || 0.5)) / 2;
        var falsification = already ? 0.3 : 0.9;
        var worth = (Math.pow(infoGain, weights.infoGain) *
          Math.pow(impact, weights.impact) *
          Math.pow(falsification, weights.falsification)) /
          Math.pow(0.2 + cost, weights.cost);
        questions.push({ id: "q:" + pairKey, kind: "interaction",
          question: "Do " + a.name + " and " + b.name +
            " interact to produce the unexplained residual?",
          variables: [a.name, b.name], alreadyExplored: already,
          expectedInfoGain: infoGain, impact: impact, cost: cost,
          falsificationPower: falsification, worth: worth,
          falsificationTest: { wouldRefuteIf:
            "the joint effect equals the sum of the separate effects" } });
      }
    var rates = context.blindSpotRates || {};
    Object.keys(rates).sort().forEach(function (key) {
      if (!(rates[key] > 0)) return;
      questions.push({ id: "q:blindspot:" + key, kind: "blind-spot",
        question: "What would change if the missing " + key +
          " check were actually performed?",
        variables: [], alreadyExplored: false,
        expectedInfoGain: rates[key], impact: 0.7, cost: 0.3,
        falsificationPower: 0.8,
        worth: (Math.pow(rates[key], weights.infoGain) *
          Math.pow(0.7, weights.impact) *
          Math.pow(0.8, weights.falsification)) /
          Math.pow(0.5, weights.cost),
        falsificationTest: { wouldRefuteIf:
          "performing the " + key + " check leaves every conclusion unchanged" } });
    });
    (context.unresolved || []).forEach(function (id) {
      questions.push({ id: "q:resolve:" + id, kind: "resolution",
        question: "What observation resolves " + id + " before its deadline?",
        variables: [], alreadyExplored: false, expectedInfoGain: 0.6,
        impact: 0.8, cost: 0.4, falsificationPower: 1,
        worth: (Math.pow(0.6, weights.infoGain) *
          Math.pow(0.8, weights.impact)) / Math.pow(0.6, weights.cost),
        falsificationTest: { wouldRefuteIf:
          "no observation available before the deadline distinguishes the outcomes" } });
    });
    questions.sort(function (x, y) {
      return y.worth - x.worth || (x.id < y.id ? -1 : 1); });
    if (options.memory && questions.length) {
      options.memory.append("invented-questions",
        { top: questions.slice(0, 5).map(function (q) { return q.id; }) },
        options.provenance || null);
    }
    return { questions: questions, scoreEffect: "none",
      publicationEffect: "none" };
  }
  /* Experimental agency: choose the candidate experiment (an input to
     observe) maximising expected entropy reduction over the model
     posterior, net of cost. Disagreement between models is what makes
     an experiment falsifying. */
  function expectedInfoGain(models, input) {
    var weights = (models || []).map(function (m) { return m.weight || 0; });
    var prior = entropy(weights);
    var p1 = 0;
    (models || []).forEach(function (m) {
      p1 += (m.weight || 0) * evalProgram(m.program, input); });
    var expected = 0;
    [1, 0].forEach(function (y) {
      var py = y ? p1 : 1 - p1;
      if (py <= 0) return;
      var post = (models || []).map(function (m) {
        return (m.weight || 0) *
          (evalProgram(m.program, input) === y ? 1 : 0) / py;
      });
      expected += py * entropy(post);
    });
    return { gain: prior - expected, pOutcome1: p1, priorEntropy: prior };
  }
  function chooseExperiment(models, candidates, options) {
    options = options || {};
    var scored = (candidates || []).map(function (c, idx) {
      var input = c.input || c;
      var eig = expectedInfoGain(models, input);
      var cost = typeof c.cost === "number" ? c.cost : 0;
      var impact = typeof c.impact === "number" ? c.impact : 1;
      return { index: idx, input: clone(input), cost: cost, impact: impact,
        expectedInfoGain: eig.gain, pOutcome1: eig.pOutcome1,
        falsificationPower: 1 - Math.abs(2 * eig.pOutcome1 - 1),
        value: eig.gain * impact - 0.1 * cost };
    }).sort(function (a, b) {
      return b.value - a.value || a.index - b.index; });
    return { ranked: scored, chosen: scored[0] || null,
      scoreEffect: "none", publicationEffect: "none" };
  }

  /* ================= Core 3: Evolutionary Intelligence =================
     Investigative algorithms as genomes: search-policy weights used
     by inventQuestions/chooseExperiment. Archive keeps every
     generation; mutation/recombination are seeded and controlled
     (bounded weights); selection is by measured fitness only. */
  var GENOME_KEYS = ["infoGain", "impact", "cost", "falsification"];
  function randomGenome(rand) {
    var g = {};
    GENOME_KEYS.forEach(function (k) { g[k] = 0.2 + rand() * 1.6; });
    return g;
  }
  function clampGenome(g) {
    var out = {};
    GENOME_KEYS.forEach(function (k) {
      out[k] = Math.min(3, Math.max(0.05, Number(g[k]) || 1)); });
    return out;
  }
  function mutate(genome, rand, rate) {
    var out = {};
    GENOME_KEYS.forEach(function (k) {
      out[k] = genome[k] * (1 + (rand() * 2 - 1) * (rate || 0.3)); });
    return clampGenome(out);
  }
  function recombine(a, b, rand) {
    var out = {};
    GENOME_KEYS.forEach(function (k) { out[k] = rand() < 0.5 ? a[k] : b[k]; });
    return clampGenome(out);
  }
  /* evolve({seed, populationSize, generations, evaluate}) where
     evaluate(genome) -> fitness number (higher better). Returns the
     archive (every individual ever evaluated, with generation and
     parentage) and the best genome. Deterministic for a given seed. */
  function evolve(options) {
    options = options || {};
    var rand = rng(options.seed || 1);
    var size = options.populationSize || 12;
    var generations = options.generations || 8;
    var evaluate = options.evaluate;
    if (typeof evaluate !== "function")
      throw new Error("evolve requires an evaluate(genome) function");
    var archive = [];
    var population = [];
    var i, g;
    for (i = 0; i < size; i++) {
      g = i === 0 ? clampGenome({ infoGain: 1, impact: 1, cost: 1,
        falsification: 1 }) : randomGenome(rand);
      population.push({ genome: g, origin: i === 0 ? "frozen-baseline" : "seed" });
    }
    var best = null;
    for (var gen = 0; gen < generations; gen++) {
      population.forEach(function (ind) {
        ind.fitness = evaluate(clone(ind.genome));
        ind.generation = gen;
        archive.push({ genome: clone(ind.genome), fitness: ind.fitness,
          generation: gen, origin: ind.origin });
        if (!best || ind.fitness > best.fitness)
          best = { genome: clone(ind.genome), fitness: ind.fitness,
            generation: gen };
      });
      population.sort(function (a, b) { return b.fitness - a.fitness; });
      var elites = population.slice(0, Math.max(2, Math.floor(size / 3)));
      var next = elites.map(function (e) {
        return { genome: clone(e.genome), origin: "elite" }; });
      while (next.length < size) {
        var p1 = elites[Math.floor(rand() * elites.length)];
        var p2 = elites[Math.floor(rand() * elites.length)];
        var child = rand() < 0.5
          ? mutate(p1.genome, rand, options.mutationRate)
          : mutate(recombine(p1.genome, p2.genome, rand), rand,
              (options.mutationRate || 0.3) / 2);
        next.push({ genome: child, origin: "offspring" });
      }
      population = next;
    }
    if (options.memory) {
      options.memory.append("evolution",
        { generations: generations, populationSize: size,
          bestFitness: best ? best.fitness : null,
          archiveSize: archive.length }, options.provenance || null);
    }
    return { best: best, archive: archive,
      baselineFitness: archive.length ? archive[0].fitness : null,
      scoreEffect: "none", publicationEffect: "none" };
  }
  /* Self-expanding research skills: mine recurring successful action
     patterns from traces [{id, actions:[...], success:bool}] into
     skill candidates. Candidates only — promotion needs held-out
     evidence. Minting trace ids are recorded on the candidate so the
     promotion gate can prove held-out cases are disjoint from them;
     traces without ids leave mintedFromIds empty and the gate then
     refuses promotion (disjointness unprovable). */
  function expandSkills(traces, options) {
    options = options || {};
    var counts = {};
    var mintedFromIds = [];
    (traces || []).forEach(function (t) {
      if (!t || t.success !== true || !Array.isArray(t.actions)) return;
      if (t.id != null && mintedFromIds.indexOf(t.id) === -1)
        mintedFromIds.push(t.id);
      for (var i = 0; i + 1 < t.actions.length; i++) {
        var key = t.actions[i] + " -> " + t.actions[i + 1];
        counts[key] = (counts[key] || 0) + 1;
      }
    });
    var minSupport = options.minSupport || 2;
    var skills = Object.keys(counts).filter(function (k) {
      return counts[k] >= minSupport;
    }).sort().map(function (k) {
      return { id: "skill:" + hash(k), name: k, support: counts[k],
        status: "candidate",
        mintedFromIds: mintedFromIds.slice(),
        mintedFromTraceCount: (traces || []).length };
    });
    if (options.memory && skills.length) {
      options.memory.append("skill-candidates",
        { skills: skills.map(function (s) { return s.id; }) },
        options.provenance || null);
    }
    return { skills: skills, scoreEffect: "none",
      publicationEffect: "none" };
  }
  /* Promotion gate. Promote ONLY with a held-out evidence record:
     {heldOut:true, n, beatsBaseline:true, heldOutScore, baselineScore,
      caseIds:[...], mintedFromIds:[...]} where the recorded caseIds
     are unique, number at least the minimum, exactly match n, and are
     disjoint from recorded minting ids, and the recorded held-out
     score actually beats the recorded frozen-baseline score. Asserted
     numbers that contradict the recorded ids/scores do not promote.
     Anything else stays a candidate and says why. This is the same
     discipline as ACI strategy promotion; no evidence, no promotion. */
  function promote(candidate, evidence) {
    var c = clone(candidate) || {};
    var reasons = [];
    var ev = evidence && typeof evidence === "object" ? evidence : null;
    if (!ev) reasons.push("no held-out evidence record supplied");
    else {
      if (ev.heldOut !== true) reasons.push("evidence is not held-out");
      var caseIds = Array.isArray(ev.caseIds) ? ev.caseIds : [];
      var uniqueCaseIds = [];
      caseIds.forEach(function (id) {
        if (uniqueCaseIds.indexOf(id) === -1) uniqueCaseIds.push(id); });
      if (caseIds.length === 0)
        reasons.push("held-out case ids not recorded");
      if (uniqueCaseIds.length !== caseIds.length)
        reasons.push("held-out case ids contain duplicates");
      if (uniqueCaseIds.length < SPEC.promotionMinHeldOut)
        reasons.push("held-out n below " + SPEC.promotionMinHeldOut +
          " (unique recorded case ids: " + uniqueCaseIds.length + ")");
      if (ev.n !== uniqueCaseIds.length)
        reasons.push("held-out n (" + ev.n + ") does not match recorded " +
          "unique case ids (" + uniqueCaseIds.length + ")");
      if (ev.beatsBaseline !== true)
        reasons.push("does not beat its frozen baseline on held-out cases");
      if (!(typeof ev.heldOutScore === "number" &&
            typeof ev.baselineScore === "number" &&
            ev.heldOutScore > ev.baselineScore))
        reasons.push("held-out/baseline scores not recorded or held-out " +
          "score does not beat baseline score");
      var mintedIds = (Array.isArray(ev.mintedFromIds) && ev.mintedFromIds.length)
        ? ev.mintedFromIds
        : (Array.isArray(c.mintedFromIds) ? c.mintedFromIds : []);
      if (mintedIds.length === 0)
        reasons.push("minting case ids not recorded; disjointness unprovable");
      var minted = {};
      mintedIds.forEach(function (id) { minted[id] = 1; });
      var overlap = uniqueCaseIds.filter(function (id) { return minted[id]; });
      if (overlap.length)
        reasons.push("held-out cases overlap minting cases: " + overlap.join(","));
    }
    if (reasons.length) {
      c.status = "candidate";
      c.promotion = { promoted: false, reasons: reasons };
    } else {
      c.status = "promoted";
      c.promotion = { promoted: true, heldOutN: ev.n,
        caseIds: ev.caseIds.slice() };
    }
    c.scoreEffect = "none"; c.publicationEffect = "none";
    return c;
  }

  /* ---- Advisory integration: read-only over records + ACI/HODE
     summaries. Returns blind spots and invented questions. Never
     mutates its input,
     never emits a score/confidence/publication change. ---- */
  function advise(input, options) {
    input = input && typeof input === "object" ? input : {};
    options = options || {};
    var records = Array.isArray(input.records) ? input.records : [];
    var spots = blindSpots(records);
    var rates = {};
    spots.aggregate.forEach(function (a) { rates[a.key] = a.rate; });
    var subjects = {};
    records.forEach(function (r) {
      if (r && r.subject) subjects[r.subject] = (subjects[r.subject] || 0) + 1;
    });
    var variables = Object.keys(subjects).sort().map(function (s) {
      return { name: s, anomaly: Math.min(1, subjects[s] / Math.max(records.length, 1)),
        impact: 0.6, cost: 0.5 };
    });
    var unresolved = records.filter(function (r) {
      return r && (r.outcome === null || r.outcome === undefined) && r.id;
    }).map(function (r) { return r.id; }).slice(0, 10);
    var invented = inventQuestions(
      { variables: variables, blindSpotRates: rates, unresolved: unresolved },
      options);
    return {
      version: SPEC.version,
      mechanism: true,
      demonstratedOnRealRecords: false,
      recordsRead: records.length,
      aciSummaryRead: !!input.aciSummary,
      hodeDiscoveryRead: !!input.hodeDiscovery,
      blindSpots: spots.aggregate,
      questions: invented.questions.slice(0, 8),
      note: "Advisory only: questions and omissions, never a score, " +
        "confidence or publication change. Synthetic-benchmarked " +
        "mechanism; not yet demonstrated on real resolved records.",
      scoreEffect: "none", confidenceEffect: "none",
      publicationEffect: "none"
    };
  }

  var api = { SPEC: SPEC, rng: rng, hash: hash, stableStringify: stable,
    createMemory: createMemory,
    evalProgram: evalProgram, programSize: programSize,
    programShape: programShape, describeProgram: describeProgram,
    candidatePrograms: candidatePrograms, synthesize: synthesize,
    predict: predict, simulate: simulate, revise: revise,
    blindSpots: blindSpots, expandHypotheses: expandHypotheses,
    inventQuestions: inventQuestions, expectedInfoGain: expectedInfoGain,
    chooseExperiment: chooseExperiment,
    evolve: evolve, expandSkills: expandSkills, promote: promote,
    advise: advise, BLIND_SPOT_KEYS: BLIND_SPOT_CHECKLIST.map(function (c) {
      return c.key; }) };
  root.ApexODI = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
