/* ApexVoidX three-role blind pipeline (Gate B, B10 + B11 persistence).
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
   B11 adds persistent serialize/restore, analogous to B9 learning-
   experiment persistence: pipeline.serialize() returns actors, the
   normalized artifact, deterministic checks and every sealed stage
   as one canonical JSON string sealed by an integrity hash, and
   restorePipeline(serialized) / createPipeline({serialized}) /
   pipeline.deserialize(...) into an untouched pipeline restores it.
   Loading is all-or-nothing and re-validates every stage seal, the
   artifact hash, the recomputed checks, stage order (a prefix of
   discoverer->investigator->verifier), and actor/stage identity
   agreement from scratch, so a tampered, wrong-kind or oversized
   store is refused whole. Sealed stages stay sealed after restore
   (no re-seal, records frozen), reveal still requires all three
   seals, and the same-model conditional cap is recomputed from the
   restored actors, never read from the store. Persisting the string
   is the caller's job; this module touches no storage itself.

   Honesty limits (by construction, not fine print):
   - The integrity hash is unkeyed. It detects any edit that is not
     accompanied by recomputing every affected hash (envelope, stage
     seals, artifact hash) while keeping all cross-checks mutually
     consistent. A fully consistent rewrite of the whole store,
     deleting the store, or rolling back to an earlier snapshot
     (e.g. the pre-verifier bytes, then sealing a different verifier
     verdict) cannot be detected by this module alone: that needs an
     external anchor, such as recording the integrity/stage hashes
     somewhere auditable and append-only before later stages seal.
   - Persistence proves nothing about independence or learning:
     restored same-model agreement is still one correlated opinion,
     capped conditional, and distinct declared families are still
     caller-asserted identity, not proven separate models/humans.
   Mechanism only. No storage, DOM, network, scoring change, rating
   or independence claim. Actor/model identity is caller-asserted;
   this module enforces separation of declared identities, it cannot
   prove who really ran. */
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

  var VERSION = "three-role-v1";
  var STORE_KIND = "apexvoidx-three-role-pipeline";
  var MAX_SERIALIZED_CHARS = 8 * 1024 * 1024;
  var MAX_EVIDENCE = 1000;
  var ROLES = ["discoverer", "investigator", "verifier"];
  var VERDICTS = ["supported", "contradicted", "uncertain"];

  function isPlainObject(x) {
    return !!x && typeof x === "object" && !Array.isArray(x);
  }
  function fail(message) { throw new Error(message); }
  /* Strict canonical JSON for the persisted envelope (B9 convention):
     identical state serializes to identical bytes, and non-JSON
     values (undefined, functions, non-finite numbers, cycles) fail
     loudly instead of being silently dropped or altered. Stage seals
     keep the original seal()/canon() formula for B10 compatibility;
     every value in a sealed record is plain JSON, where the two
     canonical forms agree. */
  function canonical(v, seen) {
    if (v === null || typeof v === "string" || typeof v === "boolean")
      return JSON.stringify(v);
    if (typeof v === "number") {
      if (!isFinite(v)) fail("canonical: non-finite number");
      return JSON.stringify(v);
    }
    if (typeof v !== "object")
      fail("canonical: unsupported value type " + typeof v);
    seen = seen || [];
    if (seen.indexOf(v) >= 0) fail("canonical: circular value");
    seen.push(v);
    var out = Array.isArray(v)
      ? "[" + v.map(function (x) { return canonical(x, seen); }).join(",") + "]"
      : "{" + Object.keys(v).sort().map(function (k) {
          return JSON.stringify(k) + ":" + canonical(v[k], seen);
        }).join(",") + "}";
    seen.pop();
    return out;
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function deepFreeze(o) {
    if (o && typeof o === "object") {
      Object.keys(o).forEach(function (k) { deepFreeze(o[k]); });
      Object.freeze(o);
    }
    return o;
  }
  function checkKeys(obj, allowed, what) {
    Object.keys(obj).forEach(function (k) {
      if (allowed.indexOf(k) === -1)
        fail(what + " has unrecognised field '" + k +
          "' (refused: fields outside the pipeline schema " +
          "cannot be smuggled in)");
    });
  }
  /* Exact schema: no smuggled fields and no missing ones. Used on
     load, where a deleted field is as much an edit as an added one. */
  function exactKeys(obj, allowed, what) {
    if (!isPlainObject(obj)) fail(what + " must be an object");
    checkKeys(obj, allowed, what);
    allowed.forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(obj, k))
        fail(what + " is missing field '" + k + "'");
    });
  }
  function isHex64(v) {
    return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
  }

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

  /* Normalized artifact: exactly the fields checks/packets use, with
     non-string values folded to null so deterministic-check outcomes
     are preserved (a malformed artifact still fails its checks and
     forces abstain; it is not laundered into a passing one) while
     the persisted form is exact-schema and JSON-safe. Applied at
     discover() time, so the caller's object is never aliased:
     mutating it afterwards cannot move the sealed pipeline. */
  var EVIDENCE_KEYS = ["passage", "source", "url", "retrievedAt",
    "locator", "stance", "root", "passageHash"];
  function strOrNull(v) { return typeof v === "string" ? v : null; }
  function normalizeArtifact(art) {
    var a = isPlainObject(art) ? art : {};
    var cs = a.counterSearch;
    return {
      claim: strOrNull(a.claim),
      counterSearch: (typeof cs === "string" || typeof cs === "number" ||
        typeof cs === "boolean") ? cs : (cs ? true : null),
      evidence: (Array.isArray(a.evidence) ? a.evidence : []).map(function (e) {
        var src = isPlainObject(e) ? e : {}, out = {};
        EVIDENCE_KEYS.forEach(function (k) { out[k] = strOrNull(src[k]); });
        return out;
      })
    };
  }

  /* ---- Persistent pipeline (B11) ----
     Envelope: {kind, version, actors, artifact, artifactHash, checks,
     stages, integrityHash}, serialized as canonical JSON. The
     same-model cap is deliberately NOT stored: it is recomputed from
     the restored actors, so no stored flag can lift it. */
  var STAGE_KEYS = ["role", "actorId", "modelFamily", "verdict",
    "confidence", "rationale", "artifactHash", "seal"];
  function serializeState(state) {
    var envelope = { kind: STORE_KIND, version: VERSION,
      actors: clone(state.actors),
      artifact: state.artifact ? clone(state.artifact) : null,
      artifactHash: state.artifact ? seal(blindPacket(state.artifact)) : null,
      checks: state.checks ? clone(state.checks) : null,
      stages: clone(state.stages) };
    envelope.integrityHash =
      sha(VERSION + ":pipeline:" + canonical(envelope));
    return canonical(envelope);
  }
  /* All-or-nothing: every cross-check runs before any state is handed
     back, so a refused store leaves the receiving pipeline exactly as
     it was. An editor who recomputes only the outer integrity hash
     still fails the stage seals, artifact hash, recomputed checks,
     actor/stage agreement, or stage-prefix checks below. */
  function parsePipeline(serialized) {
    try {
      if (typeof serialized !== "string" || !serialized)
        fail("serialized pipeline must be a non-empty string");
      if (serialized.length > MAX_SERIALIZED_CHARS)
        fail("serialized pipeline exceeds the size limit (" +
          MAX_SERIALIZED_CHARS + " chars)");
      var env;
      try { env = JSON.parse(serialized); }
      catch (e) { fail("serialized pipeline is not valid JSON"); }
      exactKeys(env, ["kind", "version", "actors", "artifact",
        "artifactHash", "checks", "stages", "integrityHash"],
        "persisted pipeline");
      if (env.kind !== STORE_KIND || env.version !== VERSION)
        fail("persisted pipeline has wrong kind/version");
      if (!isHex64(env.integrityHash))
        fail("persisted pipeline integrityHash is malformed");
      var unsigned = clone(env);
      delete unsigned.integrityHash;
      if (sha(VERSION + ":pipeline:" + canonical(unsigned)) !==
          env.integrityHash)
        fail("integrity hash mismatch (pipeline was edited after " +
          "serialization; refused whole, nothing loaded)");

      exactKeys(env.actors, ROLES, "persisted actors");
      var actors = {};
      ROLES.forEach(function (r) {
        exactKeys(env.actors[r], ["id", "modelFamily", "human"],
          "persisted " + r + " actor");
        if (typeof env.actors[r].human !== "boolean")
          fail("persisted " + r + " actor human flag must be boolean");
        actors[r] = validateActor(env.actors[r], r);
      });
      var ids = ROLES.map(function (r) { return actors[r].id; });
      if (new Set(ids).size !== 3)
        fail("role separation: one actor cannot fill two roles");

      var artifact = null, checks = null;
      if (env.artifact !== null) {
        exactKeys(env.artifact, ["claim", "counterSearch", "evidence"],
          "persisted artifact");
        if (env.artifact.claim !== null &&
            typeof env.artifact.claim !== "string")
          fail("persisted artifact claim must be a string or null");
        var cs = env.artifact.counterSearch;
        if (cs !== null && ["string", "number", "boolean"].indexOf(typeof cs) < 0)
          fail("persisted artifact counterSearch has an unsupported type");
        if (!Array.isArray(env.artifact.evidence) ||
            env.artifact.evidence.length > MAX_EVIDENCE)
          fail("persisted artifact evidence list is out of range");
        env.artifact.evidence.forEach(function (e, i) {
          exactKeys(e, EVIDENCE_KEYS, "persisted evidence-" + i);
          EVIDENCE_KEYS.forEach(function (k) {
            if (e[k] !== null && typeof e[k] !== "string")
              fail("persisted evidence-" + i + " " + k +
                " must be a string or null");
          });
        });
        artifact = clone(env.artifact);
        if (!isHex64(env.artifactHash) ||
            env.artifactHash !== seal(blindPacket(artifact)))
          fail("artifact hash mismatch (artifact was edited after " +
            "its stages sealed against it; refused whole)");
        checks = deterministicChecks(artifact);
        exactKeys(env.checks,
          ["pass", "failures", "warnings", "independentRoots"],
          "persisted checks");
        if (canonical(env.checks) !== canonical(checks))
          fail("persisted checks do not match checks recomputed " +
            "from the artifact (edited checks refused)");
      } else {
        if (env.artifactHash !== null || env.checks !== null)
          fail("persisted pipeline has artifactHash/checks but no artifact");
      }

      if (!isPlainObject(env.stages))
        fail("persisted stages must be an object");
      checkKeys(env.stages, ROLES, "persisted stages");
      var sealedCount = 0, stages = {};
      ROLES.forEach(function (r, idx) {
        if (!Object.prototype.hasOwnProperty.call(env.stages, r)) return;
        if (idx !== sealedCount)
          fail("persisted stages are not a sealed prefix: " + r +
            " is sealed before " + ROLES[idx - 1]);
        sealedCount++;
        var rec = env.stages[r];
        exactKeys(rec, STAGE_KEYS, "persisted " + r + " stage");
        if (rec.role !== r)
          fail("persisted " + r + " stage carries role '" + rec.role + "'");
        if (rec.actorId !== actors[r].id ||
            rec.modelFamily !== actors[r].modelFamily)
          fail("persisted " + r + " stage actor does not match the " +
            "persisted " + r + " actor (identity swap refused)");
        if (VERDICTS.indexOf(rec.verdict) < 0)
          fail("persisted " + r + " verdict is not a known verdict");
        if (typeof rec.confidence !== "number" ||
            !(rec.confidence >= 0 && rec.confidence <= 1))
          fail("persisted " + r + " confidence must be in [0,1]");
        if (typeof rec.rationale !== "string")
          fail("persisted " + r + " rationale must be a string");
        if (!artifact || rec.artifactHash !== env.artifactHash)
          fail("persisted " + r + " stage was not sealed against " +
            "the persisted artifact");
        if (!isHex64(rec.seal))
          fail("persisted " + r + " seal is malformed");
        var copy = clone(rec); delete copy.seal;
        if (seal(copy) !== rec.seal)
          fail(r + " seal broken (sealed stage was edited after " +
            "sealing; refused whole)");
        stages[r] = deepFreeze(clone(rec));
      });
      return { actors: actors,
        artifact: artifact ? deepFreeze(artifact) : null,
        checks: checks, stages: stages };
    } catch (e) {
      if (/^persisted pipeline refused:/.test(e.message)) throw e;
      fail("persisted pipeline refused: " + e.message);
    }
  }

  function buildPipeline(state) {
    var actors = state.actors;
    var stages = state.stages; // role -> sealed record
    var artifact = state.artifact, checks = state.checks;
    function sameModel() {
      var families = ROLES.map(function (r) { return actors[r].modelFamily; });
      return new Set(families).size < 3;
    }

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
        artifact = deepFreeze(normalizeArtifact(art));
        checks = deterministicChecks(artifact);
        try { submit("discoverer", output); }
        catch (e) { artifact = null; checks = null; throw e; }
        return blindPacket(artifact);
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
          if (!artifact || rec.artifactHash !== seal(blindPacket(artifact)))
            throw new Error(r + " was not sealed against the current artifact");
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
        var capped = sameModel();
        if (capped) reasons.push("same-model-roles-not-independent");
        return { verdict: abstain ? "abstain" : verdicts[0],
          conditional: capped, independent: !capped,
          agreement: agree, abstain: abstain, reasons: reasons,
          checks: clone(checks),
          /* Copy of the stage map (records themselves frozen): a
             caller mutating the reveal cannot alter sealed stages. */
          stages: Object.assign({}, stages),
          disclosure: capped
            ? "Same-model agreement is not independent corroboration; verdict capped conditional."
            : "Distinct declared model families; identity caller-asserted, not proven." };
      },
      /* Persisting the returned string (and anchoring its hash) is
         the caller's job; this module touches no storage itself. */
      serialize: function () {
        return serializeState({ actors: actors, artifact: artifact,
          checks: checks, stages: stages });
      },
      /* Load only into an untouched pipeline, atomically: merging
         into or overwriting a live pipeline could resurrect a spent
         stage or erase a seal, so both are refused. A refused store
         leaves this pipeline untouched. Returns the number of
         sealed stages restored. Actors are adopted from the store. */
      deserialize: function (serialized) {
        if (artifact || Object.keys(stages).length)
          fail("deserialize refused: pipeline already holds " +
            "discovered/sealed state; load a persisted pipeline " +
            "only into an untouched pipeline");
        var restored = parsePipeline(serialized);
        actors = restored.actors; artifact = restored.artifact;
        checks = restored.checks; stages = restored.stages;
        return Object.keys(stages).length;
      }
    };
  }

  function createPipeline(opts) {
    opts = opts || {};
    if (!isPlainObject(opts)) fail("pipeline options must be an object");
    checkKeys(opts, ROLES.concat(["serialized"]), "pipeline options");
    /* Restoring at construction: a tampered store throws here and no
       pipeline is handed back at all. Serialized state already
       carries its actors; supplying both is ambiguous, refused. */
    if (opts.serialized !== undefined) {
      if (ROLES.some(function (r) { return opts[r] !== undefined; }))
        fail("pipeline options: pass either actors or serialized, not both");
      return buildPipeline(parsePipeline(opts.serialized));
    }
    var actors = {};
    ROLES.forEach(function (r) { actors[r] = validateActor(opts[r], r); });
    var ids = ROLES.map(function (r) { return actors[r].id; });
    if (new Set(ids).size !== 3)
      throw new Error("role separation: one actor cannot fill two roles");
    return buildPipeline({ actors: actors, artifact: null,
      checks: null, stages: {} });
  }
  function restorePipeline(serialized) {
    return buildPipeline(parsePipeline(serialized));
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

  var api = { VERSION: VERSION, MAX_SERIALIZED_CHARS: MAX_SERIALIZED_CHARS,
    ROLES: ROLES, VERDICTS: VERDICTS, createPipeline: createPipeline,
    restorePipeline: restorePipeline, canonical: canonical,
    deterministicChecks: deterministicChecks, blindPacket: blindPacket,
    kappa: kappa, decorrelation: decorrelation,
    auditSample: auditSample, auditErrorRate: auditErrorRate, seal: seal };
  root.ApexThreeRole = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
