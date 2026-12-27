/* ApexVoidX three-role blind pipeline (Gate B, B10).
   Discoverer -> Investigator -> Verifier, with blind artifacts:
   each stage output is hash-sealed before the next stage sees anything,
   and the packet handed to a stage is stripped of every other stage's
   conclusion, confidence and identity. Deterministic checks (provenance
   completeness, passage hash, duplicate roots, stance consistency,
   coverage) run in code; any failure, role conflict or disagreement
   forces ABSTAIN rather than a manufactured verdict.

   Agreement is measured, not assumed: raw agreement, Cohen's kappa,
   error correlation (phi) and effective independent votes. Three
   same-model roles agreeing is ONE correlated opinion, never
   independent corroboration: same modelFamily across roles caps the
   verdict at "conditional" and sets independent:false. Human audit
   sampling is deterministic (seeded by artifact hash) and reports an
   error rate with a Wilson interval; no human labels = error rate
   unknown, never zero.
   Mechanism only. No storage, DOM, network, scoring change, rating
   claim. Actor/model identity is caller-asserted; this module enforces
   separation of declared identities, it cannot prove who really ran. */
(function (root) {
  "use strict";
  var ce = (typeof module !== "undefined" && module.exports)
    ? require("./competitive-engine.js") : root.ApexCompetitiveEngine;
  function sha(s) { return ce.sha256Hex(s); }
  function canon(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + canon(v[k]);
    }).join(",") + "}";
  }
  function seal(obj) { return sha(canon(obj)); }
  function isStr(x, n) { return typeof x === "string" && x.trim().length >= (n || 1); }

  var ROLES = ["discoverer", "investigator", "verifier"];
  var VERDICTS = ["supported", "contradicted", "uncertain"];

  function validateActor(a, role) {
    if (!a || !isStr(a.id) || !isStr(a.modelFamily))
      throw new Error(role + " actor requires id and modelFamily");
    return { id: a.id, modelFamily: a.modelFamily, human: a.human === true };
  }

  /* Deterministic checks on a discovered artifact. Pure, no model. */
  function deterministicChecks(artifact) {
    var failures = [], warnings = [];
    if (!artifact || !isStr(artifact.claim, 8)) failures.push("claim-missing-or-trivial");
    var ev = artifact && Array.isArray(artifact.evidence) ? artifact.evidence : [];
    if (!ev.length) failures.push("no-evidence");
    var roots = {}, rootsCount = 0;
    ev.forEach(function (e, i) {
      if (!e || !isStr(e.passage, 10)) failures.push("evidence-" + i + "-passage");
      if (!e || !isStr(e.source)) failures.push("evidence-" + i + "-source");
      if (!e || !/^https?:\/\//.test(e.url || "")) failures.push("evidence-" + i + "-url");
      if (!e || !isStr(e.retrievedAt) || isNaN(Date.parse(e.retrievedAt)))
        failures.push("evidence-" + i + "-retrievedAt");
      if (!e || !isStr(e.locator)) failures.push("evidence-" + i + "-locator");
      if (e && isStr(e.passage, 10)) {
        if (e.passageHash !== sha(e.passage)) failures.push("evidence-" + i + "-hash-mismatch");
      }
      if (!e || ["supporting", "contradicting", "neutral"].indexOf(e.stance) < 0)
        failures.push("evidence-" + i + "-stance");
      var r = e && isStr(e.root) ? e.root : (e && e.source);
      if (r && !roots[r]) { roots[r] = 1; rootsCount++; }
    });
    if (ev.length && rootsCount < 2) warnings.push("single-independent-root");
    var hasCounter = ev.some(function (e) { return e && e.stance === "contradicting"; });
    if (ev.length && !hasCounter && !(artifact && artifact.counterSearch))
      warnings.push("no-counter-evidence-or-counter-search");
    return { pass: failures.length === 0, failures: failures, warnings: warnings,
             independentRoots: rootsCount };
  }

  /* Blind packet: what a stage may see. Conclusions/identities of other
     stages are structurally absent, not merely hidden by convention. */
  function blindPacket(artifact) {
    return { claim: artifact.claim,
      evidence: (artifact.evidence || []).map(function (e) {
        return { passage: e.passage, source: e.source, url: e.url,
          retrievedAt: e.retrievedAt, locator: e.locator, stance: e.stance,
          root: e.root || e.source };
      }),
      counterSearch: artifact.counterSearch || null };
  }

  function createPipeline(opts) {
    opts = opts || {};
    var actors = {};
    ROLES.forEach(function (r) { actors[r] = validateActor(opts[r], r); });
    var ids = ROLES.map(function (r) { return actors[r].id; });
    if (new Set(ids).size !== 3)
      throw new Error("role separation: one actor cannot fill two roles");
    var families = ROLES.map(function (r) { return actors[r].modelFamily; });
    var sameModel = new Set(families).size < 3;
    var stages = {}; // role -> sealed record
    var artifact = null, checks = null;

    function submit(role, output) {
      if (ROLES.indexOf(role) < 0) throw new Error("unknown role " + role);
      if (stages[role]) throw new Error(role + " already sealed; blind stages submit once");
      var idx = ROLES.indexOf(role);
      if (idx > 0 && !stages[ROLES[idx - 1]])
        throw new Error(role + " cannot submit before " + ROLES[idx - 1] + " is sealed");
      if (!output || VERDICTS.indexOf(output.verdict) < 0)
        throw new Error(role + " verdict must be supported|contradicted|uncertain");
      if (typeof output.confidence !== "number" || !(output.confidence >= 0 && output.confidence <= 1))
        throw new Error(role + " confidence must be in [0,1]");
      var rec = { role: role, actorId: actors[role].id, modelFamily: actors[role].modelFamily,
        verdict: output.verdict, confidence: output.confidence,
        rationale: isStr(output.rationale) ? output.rationale : "",
        artifactHash: artifact ? seal(blindPacket(artifact)) : null };
      rec.seal = seal(rec);
      stages[role] = Object.freeze(rec);
      return rec.seal;
    }

    return {
      /* Discoverer registers the artifact; checks run deterministically.
         Returns the blind packet for investigator/verifier. */
      discover: function (art, output) {
        if (artifact) throw new Error("artifact already discovered");
        artifact = art; checks = deterministicChecks(art);
        submit("discoverer", output);
        return blindPacket(art);
      },
      packetFor: function (role) {
        if (!artifact) throw new Error("nothing discovered yet");
        if (role === "discoverer") throw new Error("discoverer does not receive a blind packet");
        return blindPacket(artifact);
      },
      investigate: function (output) { return submit("investigator", output); },
      verify: function (output) { return submit("verifier", output); },
      /* Reveal only after all three sealed. */
      reveal: function () {
        var missing = ROLES.filter(function (r) { return !stages[r]; });
        if (missing.length) throw new Error("cannot reveal before sealing: " + missing.join(","));
        ROLES.forEach(function (r) {
          var rec = stages[r], copy = Object.assign({}, rec); delete copy.seal;
          if (seal(copy) !== rec.seal) throw new Error(r + " seal broken");
        });
        var verdicts = ROLES.map(function (r) { return stages[r].verdict; });
        var agree = verdicts.every(function (v) { return v === verdicts[0]; });
        var abstain = !checks.pass || !agree || verdicts[0] === "uncertain" ||
          checks.independentRoots < 2;
        var reasons = [];
        if (!checks.pass) reasons.push("deterministic-checks-failed:" + checks.failures.join(","));
        if (!agree) reasons.push("role-disagreement");
        if (verdicts[0] === "uncertain") reasons.push("uncertain-verdict");
        if (checks.independentRoots < 2) reasons.push("single-independent-root");
        if (sameModel) reasons.push("same-model-roles-not-independent");
        return { verdict: abstain ? "abstain" : verdicts[0],
          conditional: sameModel, independent: !sameModel,
          agreement: agree, abstain: abstain, reasons: reasons,
          checks: checks, stages: stages,
          disclosure: sameModel
            ? "Same-model agreement is not independent corroboration; verdict capped conditional."
            : "Distinct declared model families; identity caller-asserted, not proven." };
      }
    };
  }

  /* ---- Agreement / decorrelation across many cases ---- */
  function kappa(pairs) { // [[a,b],...] categorical
    var n = pairs.length; if (!n) return null;
    var cats = {}, agree = 0, ca = {}, cb = {};
    pairs.forEach(function (p) {
      cats[p[0]] = cats[p[1]] = 1; if (p[0] === p[1]) agree++;
      ca[p[0]] = (ca[p[0]] || 0) + 1; cb[p[1]] = (cb[p[1]] || 0) + 1;
    });
    var pe = Object.keys(cats).reduce(function (s, c) {
      return s + ((ca[c] || 0) / n) * ((cb[c] || 0) / n);
    }, 0);
    if (pe >= 1) return { raw: agree / n, kappa: null, n: n }; // single category: undefined, not 1
    return { raw: agree / n, kappa: (agree / n - pe) / (1 - pe), n: n };
  }
  /* Error decorrelation: phi coefficient between two roles' error
     indicators vs human/gold labels. phi~1 = same mistakes (correlated),
     phi~0 = decorrelated errors. Effective independent votes shrinks
     toward 1 as correlation rises. */
  function decorrelation(cases) {
    // cases: [{verdicts:{discoverer,investigator,verifier}, gold}]
    var usable = (cases || []).filter(function (c) { return c && c.gold && c.verdicts; });
    if (usable.length < 2) return { n: usable.length, phi: null,
      effectiveIndependentVotes: null, note: "insufficient labelled cases" };
    function err(c, r) { return c.verdicts[r] === c.gold ? 0 : 1; }
    var phis = [];
    [["discoverer","investigator"],["discoverer","verifier"],["investigator","verifier"]]
    .forEach(function (pr) {
      var a=0,b=0,c2=0,d=0;
      usable.forEach(function (cs) {
        var x = err(cs, pr[0]), y = err(cs, pr[1]);
        if (x && y) a++; else if (x) b++; else if (y) c2++; else d++;
      });
      var den = Math.sqrt((a+b)*(c2+d)*(a+c2)*(b+d));
      phis.push(den ? (a*d - b*c2) / den : null);
    });
    var valid = phis.filter(function (p) { return p !== null; });
    var meanPhi = valid.length ? valid.reduce(function(s,p){return s+p;},0)/valid.length : null;
    var eff = meanPhi === null ? null
      : 3 / (1 + 2 * Math.max(0, Math.min(1, meanPhi)));
    return { n: usable.length, pairwisePhi: phis, meanErrorPhi: meanPhi,
      effectiveIndependentVotes: eff,
      note: "phi near 1 = roles make the same errors; agreement then adds little evidence" };
  }

  /* ---- Human audit sample: deterministic, seeded by artifact hash ---- */
  function auditSample(items, rate, seed) {
    if (!(rate > 0 && rate <= 1)) throw new Error("audit rate in (0,1]");
    return (items || []).filter(function (it) {
      var h = sha(String(seed || "apexvoidx-audit") + ":" + it.id);
      return parseInt(h.slice(0, 8), 16) / 0xffffffff < rate;
    });
  }
  function auditErrorRate(audited) {
    // audited: [{systemVerdict, humanVerdict}] human-labelled only
    var rows = (audited || []).filter(function (r) {
      return r && VERDICTS.concat(["abstain"]).indexOf(r.systemVerdict) >= 0 &&
        VERDICTS.indexOf(r.humanVerdict) >= 0;
    });
    if (!rows.length) return { n: 0, errorRate: null, wilson95: null,
      note: "no human audit labels; error rate unknown, not zero" };
    var errors = rows.filter(function (r) {
      return r.systemVerdict !== "abstain" && r.systemVerdict !== r.humanVerdict;
    }).length;
    var decided = rows.filter(function (r) { return r.systemVerdict !== "abstain"; }).length;
    var abstains = rows.length - decided;
    var p = decided ? errors / decided : null, z = 1.96, n = decided;
    var wilson = null;
    if (decided) {
      var den = 1 + z*z/n, centre = (p + z*z/(2*n)) / den;
      var half = z * Math.sqrt(p*(1-p)/n + z*z/(4*n*n)) / den;
      wilson = [Math.max(0, centre-half), Math.min(1, centre+half)];
    }
    return { n: rows.length, decided: decided, abstains: abstains, errors: errors,
      errorRate: p, wilson95: wilson,
      note: "error rate over decided cases only; abstentions reported separately" };
  }

  var api = { ROLES: ROLES, VERDICTS: VERDICTS, createPipeline: createPipeline,
    deterministicChecks: deterministicChecks, blindPacket: blindPacket,
    kappa: kappa, decorrelation: decorrelation,
    auditSample: auditSample, auditErrorRate: auditErrorRate, seal: seal };
  root.ApexThreeRole = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
