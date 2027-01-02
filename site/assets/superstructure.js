/* ApexVoidX Artificial Cognitive Evolution & Discovery Intelligence —
   Native Cognitive Superstructure (acs-v1), 2026-12-22.

   ONE unified architecture, zero/low overlap by construction: this
   module does NOT reimplement ACI (policy learning), HODE (causal/
   abductive hypotheses, decision records) or ODI (world-model
   synthesis, discovery, evolution). It is the missing layer above
   them — Cognitive Kernel orchestration, Heterogeneous Reasoning
   routing, Capability Factory, Adversarial Laboratory, Autonomous
   Research Agency, one shared partitioned native memory, and a
   competitive-certification harness — delegating to the existing
   engines through injected adapters so each capability has exactly
   one owner:

     01 Cognitive Kernel .......... this module (route/plan/evaluate)
     02 Heterogeneous Reasoning ... routing table -> ACI/HODE/ODI/statistical
     03 Open-Ended Discovery ...... ODI.inventQuestions/blindSpots (delegated)
     04 Capability Factory ........ this module (instrument synthesis+test)
     05 Multi-Reality Modelling ... ODI.synthesize/simulate/revise (delegated)
     06 Adversarial Laboratory .... this module (falsification challenges)
     07 Evolution Laboratory ...... ODI.evolve/promote + ACI (delegated)
     08 Autonomous Research Agency  this module (bounded mission queue)

   Advisory/policy-only: never changes a score, confidence or
   publication decision. No auto-promotion (factory instruments and
   evolved skills stay candidates until held-out evidence + owner
   approval), no self-modification of production, reversible and
   versioned, synthetic results are never real-world proof, not
   AGI/ASI. Rating unchanged by this module. */
(function (root) {
  "use strict";
  var SPEC = Object.freeze({
    version: "acs-v1",
    mechanism: true,
    demonstratedOnRealRecords: false,
    advisory: true,
    scoreEffect: "none",
    confidenceEffect: "none",
    publicationEffect: "none",
    autoPromotion: false,
    ownerApprovalRequired: true,
    systems: Object.freeze([
      "cognitive-kernel", "heterogeneous-reasoning", "open-ended-discovery",
      "capability-factory", "multi-reality-world-modelling",
      "adversarial-laboratory", "evolution-laboratory",
      "autonomous-research-agency"
    ]),
    memoryPartitions: Object.freeze([
      "evidence", "episodic", "semantic", "procedural",
      "experimental", "negative", "predictive", "meta-learning"
    ]),
    maxMemoryRecords: 5000,
    maxAgencyBudget: 100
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

  /* ===== Shared Native Cognitive Memory =====
     One hash-chained store, eight partitions, full lineage on every
     record. Fail-closed import. This is the ONLY new memory; ACI/HODE/
     ODI stores remain theirs and are referenced by id, not copied. */
  function createMemory(storage, key) {
    var storeKey = key || "apexvoidx-acs-memory-v1";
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
        throw new Error("ACS memory mutation refused; stored memory is unreadable. Original bytes remain preserved; recover or reload before writing.");
    }
    var mem = {
      append: function (partition, kind, payload, lineage) {
        assertMemoryWritable();
        if (SPEC.memoryPartitions.indexOf(partition) < 0)
          throw new Error("unknown memory partition: " + partition);
        if (records.length >= SPEC.maxMemoryRecords) throw new Error("memory capacity reached");
        var rec = { seq: records.length + 1, partition: partition, kind: String(kind || "record"),
          payload: clone(payload === undefined ? null : payload),
          lineage: isObj(lineage) ? clone(lineage) : {},
          version: SPEC.version,
          prev: records.length ? records[records.length - 1].hash : "genesis" };
        rec.hash = hash(stable({ seq: rec.seq, partition: rec.partition, kind: rec.kind,
          payload: rec.payload, lineage: rec.lineage, prev: rec.prev }));
        var saved = records.slice();
        records.push(rec);
        if (!persist()) {
          records.length = 0; saved.forEach(function (r) { records.push(r); });
          throw new Error("ACS memory write failed; new record is not durable and in-memory state was restored.");
        }
        return clone(rec);
      },
      byPartition: function (p) { return clone(records.filter(function (r) { return r.partition === p; })); },
      all: function () { return clone(records); },
      verify: function () {
        for (var i = 0; i < records.length; i++) { var r = records[i];
          if (r.seq !== i + 1) return { ok: false, atSeq: r.seq };
          if (r.prev !== (i ? records[i - 1].hash : "genesis")) return { ok: false, atSeq: r.seq };
          if (r.hash !== hash(stable({ seq: r.seq, partition: r.partition, kind: r.kind,
            payload: r.payload, lineage: r.lineage, prev: r.prev }))) return { ok: false, atSeq: r.seq };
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
          records.length = 0; parsed.forEach(function (r) { records.push(r); });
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
      exportState: function () { return JSON.stringify({ kind: "apexvoidx-acs", version: SPEC.version, records: records }); },
      importState: function (text) {
        assertMemoryWritable();
        var d = JSON.parse(text);
        if (!d || d.kind !== "apexvoidx-acs" || !Array.isArray(d.records)) throw new Error("not an ACS export");
        if (!d.records.length) throw new Error("empty ACS import refused");
        if (d.records.length > SPEC.maxMemoryRecords) throw new Error("ACS import exceeds capacity");
        if (d.records.length < records.length) throw new Error("ACS import rollback refused");
        for (var i=0;i<d.records.length;i++){var r=d.records[i];
          if(!r||SPEC.memoryPartitions.indexOf(r.partition)<0||r.version!==SPEC.version||typeof r.kind!=="string")
            throw new Error("ACS import invalid record at "+i);}
        var saved = records.slice(); records.length = 0;
        d.records.forEach(function (r) { records.push(r); });
        if (!mem.verify().ok) { records.length = 0;
          saved.forEach(function (r) { records.push(r); });
          throw new Error("ACS import hash chain broken; nothing adopted"); }
        if (!persist()) {
          records.length = 0; saved.forEach(function (r) { records.push(r); });
          throw new Error("ACS import write failed; prior in-memory state was restored.");
        }
        return { imported: records.length };
      }
    };
    return mem;
  }

  /* ===== 02 Heterogeneous Reasoning: one routing table =====
     Each reasoning mode has exactly one owner engine. The kernel
     selects modes; it never reimplements them. */
  var REASONING_MODES = Object.freeze({
    symbolic:      { owner: "ODI.synthesize",        use: "executable rule induction from observations" },
    causal:        { owner: "HODE.discover",         use: "causal candidates + abductive rivals" },
    statistical:   { owner: "grader/Brier",          use: "calibrated probability + outcome scoring" },
    evolutionary:  { owner: "ODI.evolve",            use: "strategy search by mutation/selection" },
    policy:        { owner: "ACI.plan",              use: "learned investigation policy, escalation-only" },
    adversarial:   { owner: "ACS.adversarialLab",    use: "falsification of own conclusions" },
    experimental:  { owner: "ODI.chooseExperiment",  use: "next observation by expected information gain" }
  });

  /* ===== 01 Cognitive Kernel =====
     Understands the problem shape, selects reasoning modes, allocates
     a bounded budget, and emits an execution plan whose every step
     names its owning system. Deterministic; abstains (empty plan +
     reason) when the problem is underspecified. */
  function kernelPlan(problem) {
    problem = isObj(problem) ? problem : {};
    var signals = [];
    if (Array.isArray(problem.observations) && problem.observations.length) signals.push("observations");
    if (typeof problem.claim === "string" && problem.claim.trim()) signals.push("claim");
    if (Array.isArray(problem.evidence) && problem.evidence.length) signals.push("evidence");
    if (problem.unknown === true) signals.push("unknown");
    if (!signals.length) return { ok: false, abstain: true,
      reason: "underspecified problem: no observations, claim, evidence or declared unknown",
      version: SPEC.version };
    var steps = [], budget = Math.min(SPEC.maxAgencyBudget,
      Math.max(0, Math.floor(Number.isFinite(problem.budget)?problem.budget:30)));
    function step(system, mode, action, cost) {
      steps.push({ n: steps.length + 1, system: system, mode: mode,
        owner: REASONING_MODES[mode] ? REASONING_MODES[mode].owner : system,
        action: action, cost: cost }); }
    if (signals.indexOf("unknown") >= 0 || signals.indexOf("observations") >= 0)
      step("open-ended-discovery", "experimental", "invent questions + blind-spot scan", 3);
    if (signals.indexOf("observations") >= 0)
      step("multi-reality-world-modelling", "symbolic", "synthesize competing executable models", 5);
    if (signals.indexOf("claim") >= 0 || signals.indexOf("evidence") >= 0)
      step("heterogeneous-reasoning", "causal", "causal candidates + abductive rivals", 4);
    if (signals.indexOf("claim") >= 0)
      step("heterogeneous-reasoning", "statistical", "calibrated grade + resolution test", 2);
    step("capability-factory", "symbolic", "forge/test instrument if existing methods inadequate", 4);
    step("adversarial-laboratory", "adversarial", "attempt falsification of strongest conclusion", 3);
    step("evolution-laboratory", "evolutionary", "record outcome; evolve strategies on held-out evidence only", 2);
    var total = steps.reduce(function (a, s) { return a + s.cost; }, 0);
    var within = total <= budget;
    return { ok: true, abstain: false, version: SPEC.version, signals: signals,
      steps: steps, totalCost: total, budget: budget, withinBudget: within,
      truncated: within ? [] : steps.filter(function (s, i) {
        return steps.slice(0, i + 1).reduce(function (a, x) { return a + x.cost; }, 0) > budget;
      }).map(function (s) { return s.n; }),
      publicationEffect: "none", autoPromotion: false };
  }

  /* ===== 04 Capability Factory =====
     Forges analytical instruments (detectors over binary/numeric
     features) in isolation, tests them on supplied cases, and keeps
     them CANDIDATES. Promotion requires disjoint held-out evidence
     beating a frozen baseline AND explicit owner approval — the
     factory itself can never promote. */
  function evalInstrument(inst, features) {
    features = isObj(features) ? features : {};
    var score = 0;
    inst.terms.forEach(function (t) {
      var v = features[t.feature];
      var hit = t.op === "gt" ? (typeof v === "number" && v > t.threshold)
        : t.op === "lt" ? (typeof v === "number" && v < t.threshold)
        : !!v;
      if (hit) score += t.weight;
    });
    return score >= inst.threshold ? 1 : 0;
  }
  function forgeInstrument(spec) {
    spec = isObj(spec) ? spec : {};
    var terms = (Array.isArray(spec.terms) ? spec.terms : []).filter(function (t) {
      return isObj(t) && typeof t.feature === "string" && Number.isFinite(t.weight); })
      .map(function (t) { return { feature: t.feature, weight: t.weight,
        op: t.op === "gt" || t.op === "lt" ? t.op : "truthy",
        threshold: Number.isFinite(t.threshold) ? t.threshold : null }; });
    if (!terms.length) return { ok: false, error: "instrument needs at least one valid term" };
    var inst = { id: "inst-" + hash(stable({ terms: terms, name: spec.name || "" })),
      name: typeof spec.name === "string" ? spec.name : "unnamed instrument",
      terms: terms, threshold: Number.isFinite(spec.threshold) ? spec.threshold : 1,
      status: "candidate", version: SPEC.version,
      lineage: isObj(spec.lineage) ? clone(spec.lineage) : {} };
    return { ok: true, instrument: inst };
  }
  function testInstrument(inst, cases) {
    cases = Array.isArray(cases) ? cases : [];
    if (!cases.length) return { ok: false, error: "no test cases" };
    var correct = 0;
    cases.forEach(function (c) {
      if (evalInstrument(inst, c.features) === (c.label ? 1 : 0)) correct++; });
    return { ok: true, n: cases.length, correct: correct,
      accuracy: correct / cases.length,
      caseIds: cases.map(function (c) { return String(c.id); }) };
  }
  function promotionGate(inst, evidence, ownerApproved) {
    evidence = isObj(evidence) ? evidence : {};
    var held = Array.isArray(evidence.heldOutCaseIds) ? evidence.heldOutCaseIds.map(String) : [];
    var mint = Array.isArray(evidence.mintingCaseIds) ? evidence.mintingCaseIds.map(String) : [];
    var uniq = {}; held.forEach(function (id) { uniq[id] = true; });
    var reasons = [];
    if (!inst || typeof inst.id !== "string" || inst.status !== "candidate") reasons.push("no candidate instrument bound");
    if (!mint.length) reasons.push("recorded minting case ids required");
    if (!evidence.recordedTest || evidence.recordedTest.instrumentId !== (inst&&inst.id)
        || !Array.isArray(evidence.recordedTest.caseIds)) reasons.push("recorded test result bound to instrument required");
    else if (evidence.recordedTest.caseIds.map(String).sort().join(",") !== held.slice().sort().join(","))
      reasons.push("recorded test cases do not match held-out ids");
    if ([evidence.heldOutAccuracy,evidence.baselineAccuracy].some(function(x){return Number.isFinite(x)&&(x<0||x>1);}))
      reasons.push("accuracy out of range 0..1");
    if (Object.keys(uniq).length < 8) reasons.push("held-out n<8 unique cases");
    if (held.some(function (id) { return mint.indexOf(id) >= 0; })) reasons.push("held-out overlaps minting set");
    if (!Number.isFinite(evidence.heldOutAccuracy) || !Number.isFinite(evidence.baselineAccuracy)
        || evidence.heldOutAccuracy <= evidence.baselineAccuracy)
      reasons.push("held-out accuracy does not beat frozen baseline");
    if (ownerApproved !== true) reasons.push("owner approval required (no auto-promotion)");
    return { promotable: reasons.length === 0, reasons: reasons,
      status: reasons.length === 0 ? "promotable-pending-owner-action" : "candidate" };
  }

  /* ===== 06 Adversarial Laboratory =====
     Attacks a conclusion: hidden assumptions, single-source
     dependence, counter-evidence absence, fabricated-pattern risk
     (perfect fit on tiny n), stale evidence, shared-assumption
     agreement. Returns challenges, never a verdict override. */
  function adversarialLab(conclusion) {
    conclusion = isObj(conclusion) ? conclusion : {};
    var challenges = [];
    var evidence = Array.isArray(conclusion.evidence) ? conclusion.evidence : [];
    var sources = {}; evidence.forEach(function (e) {
      if (e && e.source) sources[e.source] = true; });
    if (!evidence.length) challenges.push({ kind: "no-evidence",
      detail: "conclusion has no recorded evidence" });
    if (evidence.length && evidence.some(function(e){return !e||!e.source;}))
      challenges.push({ kind: "sourceless-evidence", detail: "evidence item without a source" });
    if (Object.keys(sources).length === 1 && evidence.length >= 1)
      challenges.push({ kind: "single-source-dependence",
        detail: "all evidence traces to one source: " + Object.keys(sources)[0] });
    if (!evidence.some(function (e) { return e && (e.stance === "contradicting" || e.stance === "mixed"); })
        && conclusion.counterEvidenceStatus !== "absent-acknowledged"
        && conclusion.counterEvidenceStatus !== "checked-agreeing")
      challenges.push({ kind: "counter-evidence-unrecorded",
        detail: "no counter-evidence and absence not acknowledged" });
    if (Number.isFinite(conclusion.fitAccuracy) && conclusion.fitAccuracy >= 0.99
        && Number.isFinite(conclusion.fitN) && conclusion.fitN < 20)
      challenges.push({ kind: "fabricated-pattern-risk",
        detail: "perfect fit on n=" + conclusion.fitN + " — likely overfit, not discovery" });
    (Array.isArray(conclusion.assumptions) ? conclusion.assumptions : []).forEach(function (a) {
      if (a && a.sharedByAllModels) challenges.push({ kind: "shared-assumption",
        detail: "assumption shared by every competing model: " + String(a.text || a) }); });
    var nowMs = Number.isFinite(conclusion.nowMs) ? conclusion.nowMs : Date.now();
    evidence.forEach(function(e){ if(e&&e.capturedAt){ var t=Date.parse(e.capturedAt);
      if (Number.isFinite(t) && nowMs-t > 365*24*3600*1000)
        challenges.push({kind:"stale-evidence",detail:"evidence older than 1 year: "+e.capturedAt}); }});
    if (conclusion.agreementOnly === true)
      challenges.push({ kind: "agreement-is-not-verification",
        detail: "evaluators share model/context; agreement is not independent verification" });
    return { version: SPEC.version, challenges: challenges,
      survives: challenges.length === 0,
      note: "challenges only — score/confidence/publication unchanged" };
  }

  /* ===== 08 Autonomous Research Agency =====
     Bounded mission queue: prioritises by expected value per cost,
     respects a hard budget, never publishes, never promotes.
     Missions are proposals for the existing engines, executed only
     through the kernel plan. */
  function agencyQueue(missions, budget) {
    missions = (Array.isArray(missions) ? missions : []).filter(isObj);
    var cap = Math.min(SPEC.maxAgencyBudget, Math.max(0, Math.floor(Number.isFinite(budget)?budget:20)));
    var seenIds={}; missions=missions.filter(function(m){var id=String(m.id||""); if(id&&seenIds[id])return false; seenIds[id]=true;
      var v=(Number.isFinite(m.impact)?m.impact:1)*(Number.isFinite(m.falsificationPower)?m.falsificationPower:0.5)*(Number.isFinite(m.infoGain)?m.infoGain:0.5);
      return v>0;});
    var scored = missions.map(function (m) {
      var cost = Math.max(1, Math.floor(m.cost || 5));
      var value = (Number.isFinite(m.impact) ? m.impact : 1)
        * (Number.isFinite(m.falsificationPower) ? m.falsificationPower : 0.5)
        * (Number.isFinite(m.infoGain) ? m.infoGain : 0.5);
      return { id: String(m.id || hash(stable(m))), title: String(m.title || "untitled mission"),
        cost: cost, value: value, valuePerCost: value / cost,
        bounded: true, publicationEffect: "none", autoPromotion: false };
    }).sort(function (a, b) { return b.valuePerCost - a.valuePerCost; });
    var spent = 0, accepted = [], deferred = [];
    scored.forEach(function (m) {
      if (spent + m.cost <= cap) { spent += m.cost; accepted.push(m); }
      else deferred.push(m); });
    return { version: SPEC.version, budget: cap, spent: spent,
      accepted: accepted, deferred: deferred };
  }

  /* ===== Competitive Certification =====
     Matched-budget, blind, unseen-case comparison against frozen
     baselines. Superiority is claimed ONLY where the candidate
     actually wins; ties/losses reported as such. Synthetic cases
     certify mechanism only — real-record slot stays explicit. */
  function certify(candidateFn, baselines, cases, opts) {
    opts = isObj(opts) ? opts : {};
    cases = Array.isArray(cases) ? cases : [];
    baselines = isObj(baselines) ? baselines : {};
    function run(fn) { var c = 0;
      cases.forEach(function (cs) { if ((fn(clone(cs.features)) ? 1 : 0) === (cs.label ? 1 : 0)) c++; });
      return cases.length ? c / cases.length : 0; }
    var candAcc = run(candidateFn), results = {}, wins = [], losses = [], ties = [];
    Object.keys(baselines).forEach(function (name) {
      var acc = run(baselines[name]);
      results[name] = { accuracy: acc, candidateAccuracy: candAcc };
      if (candAcc > acc) wins.push(name); else if (candAcc < acc) losses.push(name); else ties.push(name);
    });
    return { version: SPEC.version, n: cases.length, candidateAccuracy: candAcc,
      baselines: results, wins: wins, losses: losses, ties: ties,
      superiorityClaimedOnlyWhere: (opts.blind===true&&opts.matchedBudget===true&&cases.length>=20)?wins:[],
      matchedBudget: opts.matchedBudget === true,
      blind: opts.blind === true,
      evidenceClass: "synthetic-mechanism-only",
      certificationValid: opts.blind === true && opts.matchedBudget === true && cases.length >= 20,
      demonstratedOnRealRecords: false };
  }

  /* ===== Unified cycle: observe -> kernel -> challenge -> memory =====
     Delegates discovery/modelling/evolution to injected engines when
     present; records every stage in shared memory with lineage.
     Failure of any delegated engine is recorded, never hidden. */
  function runCycle(input, engines, memory) {
    input = isObj(input) ? clone(input) : {}; engines = isObj(engines) ? engines : {};
    var plan = kernelPlan(input);
    var trace = { version: SPEC.version, plan: plan, stages: [],
      publicationEffect: "none", autoPromotion: false,
      demonstratedOnRealRecords: false };
    if (!plan.ok) { trace.stages.push({ stage: "kernel", result: "abstained", reason: plan.reason });
      return trace; }
    if (!plan.withinBudget) { trace.stages.push({ stage: "kernel", result: "budget-exceeded",
      totalCost: plan.totalCost, budget: plan.budget, truncated: plan.truncated }); return trace; }
    function stage(name, fn) {
      try { var r = fn(); trace.stages.push({ stage: name, result: "ok", output: r });
        if (memory) memory.append(name === "adversarial" ? "negative" : "episodic",
          name, { ok: true }, { cycle: input.id || null });
        return r;
      } catch (e) { trace.stages.push({ stage: name, result: "failed",
          error: String(e && e.message || e) });
        if (memory) memory.append("negative", name + "-failure",
          { error: String(e && e.message || e) }, { cycle: input.id || null });
        return null; }
    }
    if (engines.odi && Array.isArray(input.observations) && input.observations.length)
      stage("world-modelling", function () { return engines.odi.synthesize(input.observations); });
    if (engines.hode && input.claim)
      stage("heterogeneous-causal", function () { return engines.hode.discover(input); });
    if (engines.odi && input.unknown)
      stage("discovery", function () { return engines.odi.blindSpots(input); });
    stage("adversarial", function () { return adversarialLab(input.conclusion || input); });
    return trace;
  }

  var api = { SPEC: SPEC, REASONING_MODES: REASONING_MODES,
    createMemory: createMemory, kernelPlan: kernelPlan,
    forgeInstrument: forgeInstrument, evalInstrument: evalInstrument,
    testInstrument: testInstrument, promotionGate: promotionGate,
    adversarialLab: adversarialLab, agencyQueue: agencyQueue,
    certify: certify, runCycle: runCycle, hash: hash, stableStringify: stable };
  root.ApexACS = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
