/* ApexVoidX Higher-Order Discovery Engine (HODE), 2026-12-22.
   ONE unified module, byte-identical in app-v2 and in production
   (hash-pinned like aci.js). Deterministic, offline, no DOM.

   What it is, honestly: a MECHANISM, not demonstrated intelligence.
   It (1) binds every graded conclusion to a decision record —
   evidence ids + SHA-256 hashes, counter-evidence (or its recorded
   absence), timestamps, confidence as supplied, and the exact
   policy versions that produced the conclusion; (2) surfaces
   cross-mission contradictions, failure patterns and recurring
   structure ONLY above stated thresholds (no forced connections —
   below threshold it returns nothing and says so); and (3) runs one
   hypothesis loop uniting causal-candidate, abductive, anticipatory/
   scientific, active-inference (next most discriminating observation)
   and metacognitive-priority reasoning. Every hypothesis carries a
   falsification test, competing hypotheses are retained side by side,
   and the engine abstains when support is weak. Re-evaluating against
   newly resolved records can mark its own strongest hypothesis
   weakened or refuted — that is a designed capability, tested on
   synthetic fixtures, NOT yet demonstrated on real resolved records
   (Brier N=0 at time of writing).

   Advisory only, like ACI: outputs hypotheses, priorities and traces.
   Never a score, never a confidence change, never a publication
   decision. The human-publication gate is untouched. Association is
   labelled association; causal language is "causal candidate" until a
   falsification test survives on resolved records. */
(function (root) {
  "use strict";
  var SPEC = Object.freeze({
    version: "hode-v1",
    mechanism: true,
    demonstratedOnRealRecords: false,
    minPatternResolved: 3,      /* resolved records before a pattern may surface */
    minFailureRate: 0.5,        /* failure share for a failure pattern */
    contradictionScoreGap: 40,  /* score divergence on overlapping claims */
    contradictionMinSharedTerms: 3,
    abstainBelowStrength: 0.6,  /* top-hypothesis strength floor */
    abstainBelowMargin: 0.1,    /* top-vs-runner-up strength margin floor */
    refuteAtCounterRate: 0.5    /* counter/(support+counter) at/above = refuted */
  });

  /* ---- SHA-256 (pure JS, synchronous; evidence hashes must recompute
     on file:// with no network and no async crypto) ---- */
  function sha256Hex(text) {
    var K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    var bytes = new TextEncoder().encode(String(text));
    var bitLen = bytes.length * 8;
    var padded = new Uint8Array((((bytes.length + 9 + 63) >> 6) << 6));
    padded.set(bytes); padded[bytes.length] = 0x80;
    var dv = new DataView(padded.buffer);
    dv.setUint32(padded.length - 4, bitLen >>> 0);
    dv.setUint32(padded.length - 8, Math.floor(bitLen / 4294967296));
    var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var w = new Uint32Array(64);
    var rotr = function (x, n) { return (x >>> n) | (x << (32 - n)); };
    for (var off = 0; off < padded.length; off += 64) {
      var i, t;
      for (i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
      for (i = 16; i < 64; i++) {
        var s0 = rotr(w[i-15],7) ^ rotr(w[i-15],18) ^ (w[i-15] >>> 3);
        var s1 = rotr(w[i-2],17) ^ rotr(w[i-2],19) ^ (w[i-2] >>> 10);
        w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0;
      }
      var a=H[0],b=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
      for (t = 0; t < 64; t++) {
        var S1 = rotr(e,6) ^ rotr(e,11) ^ rotr(e,25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
        var S0 = rotr(a,2) ^ rotr(a,13) ^ rotr(a,22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) >>> 0;
        h=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0;
      }
      H = [(H[0]+a)>>>0,(H[1]+b)>>>0,(H[2]+c)>>>0,(H[3]+d)>>>0,
           (H[4]+e)>>>0,(H[5]+f)>>>0,(H[6]+g)>>>0,(H[7]+h)>>>0];
    }
    return H.map(function (x) { return x.toString(16).padStart(8, "0"); }).join("");
  }
  function stableStringify(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(stableStringify).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + stableStringify(v[k]);
    }).join(",") + "}";
  }
  function isIso(s) { return typeof s === "string" && !Number.isNaN(Date.parse(s)); }

  /* ---- Decision record: evidence-to-decision trace ----
     Copies score/band/confidence as supplied (never recomputes or
     alters them). Evidence refs get a stable id and a SHA-256 over
     the original evidence descriptor, so a later reader can verify
     the exact evidence the conclusion rested on — or see, explicitly,
     that none was recorded. Counter-evidence absence is recorded as
     absence, never dressed up as a checked-and-clear result. */
  function evidenceRef(ev, index) {
    ev = ev && typeof ev === "object" ? ev : {};
    var descriptor = {
      label: typeof ev.label === "string" ? ev.label : null,
      url: typeof ev.url === "string" ? ev.url : null,
      passage: typeof ev.passage === "string" ? ev.passage : null,
      stance: typeof ev.stance === "string" ? ev.stance : "unknown",
      sourceRole: typeof ev.sourceRole === "string" ? ev.sourceRole : "unspecified",
      organisation: typeof ev.organisation === "string" ? ev.organisation : null,
      originator: typeof ev.originator === "string" ? ev.originator : null,
      derivedFrom: typeof ev.derivedFrom === "string" ? ev.derivedFrom : null,
      provenance: typeof ev.provenance === "string" ? ev.provenance : null,
      capturedAt: isIso(ev.capturedAt) ? ev.capturedAt
        : (ev.provenanceState && isIso(ev.provenanceState.attestedAt)
           ? ev.provenanceState.attestedAt : null)
    };
    var hash = (typeof ev.passageSha256 === "string" && /^[0-9a-f]{64}$/.test(ev.passageSha256)
                && descriptor.passage && sha256Hex(descriptor.passage) === ev.passageSha256)
      ? ev.passageSha256 : sha256Hex(stableStringify(descriptor));
    return {
      id: typeof ev.id === "string" && ev.id ? ev.id : "ev-" + hash.slice(0, 16),
      index: index, sha256: hash,
      label: descriptor.label, url: descriptor.url,
      stance: descriptor.stance, sourceRole: descriptor.sourceRole,
      capturedAt: descriptor.capturedAt,
      provenance: descriptor.provenance,
      quarantined: ev.quarantined === true
    };
  }
  function isCounterRef(ref) {
    return ref.stance === "contradicting" || ref.stance === "mixed"
      || ref.sourceRole === "counter-source";
  }
  function decisionRecord(input) {
    input = input && typeof input === "object" ? input : {};
    var evidence = (Array.isArray(input.evidence) ? input.evidence : [])
      .map(evidenceRef);
    var counter = evidence.filter(isCounterRef);
    var counterStatus = counter.length ? "present"
      : (input.counterEvidenceStatus === "absent-acknowledged"
         || input.counterEvidenceStatus === "checked-agreeing"
         ? input.counterEvidenceStatus : "absent-unrecorded");
    var filedAt = isIso(input.filedAt) ? input.filedAt : null;
    var claim = typeof input.claim === "string" ? input.claim : "";
    var rec = {
      kind: "apexvoidx-decision-record", version: SPEC.version,
      id: "dec-" + sha256Hex(stableStringify({
        claim: claim, filedAt: filedAt, score: input.score ?? null,
        evidence: evidence.map(function (r) { return r.sha256; })
      })).slice(0, 16),
      recordId: typeof input.recordId === "string" ? input.recordId : null,
      claimSha256: sha256Hex(claim),
      score: Number.isFinite(input.score) ? input.score : null,
      band: typeof input.band === "string" ? input.band : null,
      confidence: Number.isFinite(input.confidence) ? input.confidence : null,
      confidenceModelVersion: typeof input.confidenceModelVersion === "string"
        ? input.confidenceModelVersion : null,
      policyVersions: {
        grader: input.policyVersions && typeof input.policyVersions.grader === "string"
          ? input.policyVersions.grader : null,
        aci: input.policyVersions && typeof input.policyVersions.aci === "string"
          ? input.policyVersions.aci : null,
        hode: SPEC.version
      },
      checks: (Array.isArray(input.checks) ? input.checks : []).map(function (c) {
        return { key: c && typeof c.key === "string" ? c.key : null,
                 label: c && typeof c.label === "string" ? c.label : null,
                 points: c && Number.isFinite(c.points) ? c.points : null };
      }),
      evidence: evidence,
      evidenceStatus: evidence.length ? "recorded" : "none-recorded",
      counterEvidence: counter,
      counterEvidenceStatus: counterStatus,
      lineage: input.lineage && typeof input.lineage === "object" ? {
        bundleRefSha256: typeof input.lineage.bundleRefSha256 === "string"
          ? input.lineage.bundleRefSha256 : null,
        attemptId: typeof input.lineage.attemptId === "string" ? input.lineage.attemptId : null,
        missionId: typeof input.lineage.missionId === "string" ? input.lineage.missionId : null,
        attested: input.lineage.attested === true
      } : null,
      filedAt: filedAt,
      advisory: true, scoreEffect: "none", publicationEffect: "none"
    };
    rec.traceSha256 = sha256Hex(stableStringify(rec));
    return rec;
  }
  /* Recompute the trace hash and (when original evidence is supplied)
     every evidence hash. Any tampering or drift reports, never passes
     silently. */
  function verifyDecisionRecord(rec, originalEvidence) {
    var problems = [];
    if (!rec || rec.kind !== "apexvoidx-decision-record") {
      return { ok: false, problems: ["not a decision record"] };
    }
    var copy = Object.assign({}, rec); delete copy.traceSha256;
    if (sha256Hex(stableStringify(copy)) !== rec.traceSha256) {
      problems.push("trace hash mismatch — record changed since filing");
    }
    if (Array.isArray(originalEvidence)) {
      var refs = originalEvidence.map(evidenceRef);
      if (refs.length !== (rec.evidence || []).length) {
        problems.push("evidence count differs from decision record");
      } else {
        refs.forEach(function (r, i) {
          if (r.sha256 !== rec.evidence[i].sha256) {
            problems.push("evidence[" + i + "] hash differs from decision record");
          }
        });
      }
    }
    return { ok: problems.length === 0, problems: problems };
  }

  /* ---- Cross-mission records, normalised across production vault
     entries and app-v2 findings. Outcome: true = held/supported,
     false = failed/not-supported, null = unresolved. ---- */
  function normaliseRecord(r, i) {
    r = r && typeof r === "object" ? r : {};
    var outcome = r.outcome === true || r.outcome === "supported" ? true
      : r.outcome === false || r.outcome === "not-supported" ? false : null;
    var features = [];
    (Array.isArray(r.checks) ? r.checks : []).forEach(function (c) {
      if (c && typeof c.key === "string" && !c.base) features.push("check:" + c.key);
    });
    if (typeof r.subject === "string") features.push("subject:" + r.subject);
    if (typeof r.counterSourceStatus === "string") {
      features.push("counter:" + r.counterSourceStatus);
    }
    if (r.decision && typeof r.decision.counterEvidenceStatus === "string") {
      features.push("counter:" + r.decision.counterEvidenceStatus);
    }
    var stances = (Array.isArray(r.evidence) ? r.evidence : [])
      .map(function (e) { return e && e.stance; }).filter(Boolean);
    if (stances.includes("contradicting")) features.push("stance:contradicting-present");
    return {
      id: typeof (r.discoveryId || r.id) === "string" ? (r.discoveryId || r.id) : "rec-" + i,
      claim: typeof r.claim === "string" ? r.claim : "",
      subject: typeof r.subject === "string" ? r.subject : "other",
      score: Number.isFinite(r.score) ? r.score : null,
      outcome: outcome,
      features: Array.from(new Set(features)).sort(),
      missionId: r.lineage && typeof r.lineage.missionId === "string"
        ? r.lineage.missionId : null,
      filedAt: isIso(r.filedAt) ? r.filedAt : (isIso(r.timestamp) ? r.timestamp : null),
      resolutionDueAt: isIso(r.resolutionDueAt) ? r.resolutionDueAt : null,
      resolutionTest: typeof r.resolutionTest === "string" ? r.resolutionTest : null
    };
  }
  function claimTerms(claim) {
    return new Set(String(claim).toLowerCase().match(/[a-z0-9$@]{4,}/g) || []);
  }
  /* A grade "failed" when reality went the other way: scored >=50 and
     outcome false, or scored <50 and outcome true. Score exactly 50
     or missing is neither — no label invented. */
  function gradeFailed(r) {
    if (r.outcome === null || r.score === null || r.score === 50) return null;
    return (r.score > 50) !== r.outcome;
  }

  function crossMission(records) {
    var recs = (Array.isArray(records) ? records : []).map(normaliseRecord);
    var contradictions = [];
    for (var i = 0; i < recs.length; i++) {
      for (var j = i + 1; j < recs.length; j++) {
        var a = recs[i], b = recs[j];
        var termsA = claimTerms(a.claim);
        var shared = Array.from(claimTerms(b.claim))
          .filter(function (t) { return termsA.has(t); }).sort();
        if (shared.length < SPEC.contradictionMinSharedTerms) continue;
        var oppositeOutcomes = a.outcome !== null && b.outcome !== null
          && a.outcome !== b.outcome;
        var scoreGap = a.score !== null && b.score !== null
          ? Math.abs(a.score - b.score) : 0;
        if (oppositeOutcomes || scoreGap >= SPEC.contradictionScoreGap) {
          contradictions.push({ a: a.id, b: b.id, sharedTerms: shared,
            oppositeOutcomes: oppositeOutcomes, scoreGap: scoreGap,
            missions: [a.missionId, b.missionId] });
        }
      }
    }
    /* Failure patterns: a structural feature whose resolved records
       fail at >= minFailureRate over >= minPatternResolved. Below
       threshold: not surfaced. No connection is forced. */
    var byFeature = {};
    recs.forEach(function (r) {
      var failed = gradeFailed(r);
      if (failed === null) return;
      r.features.forEach(function (f) {
        byFeature[f] = byFeature[f] || { feature: f, resolved: 0, failed: 0,
          failedIds: [], heldIds: [] };
        byFeature[f].resolved += 1;
        if (failed) { byFeature[f].failed += 1; byFeature[f].failedIds.push(r.id); }
        else byFeature[f].heldIds.push(r.id);
      });
    });
    var failurePatterns = Object.values(byFeature)
      .filter(function (p) {
        return p.resolved >= SPEC.minPatternResolved
          && p.failed / p.resolved >= SPEC.minFailureRate;
      })
      .map(function (p) {
        return Object.assign({}, p, { failureRate: p.failed / p.resolved });
      })
      .sort(function (x, y) {
        return y.failureRate - x.failureRate || y.resolved - x.resolved
          || x.feature.localeCompare(y.feature);
      });
    return { records: recs.length, contradictions: contradictions,
             failurePatterns: failurePatterns,
             note: (contradictions.length || failurePatterns.length)
               ? "Surfaced above stated thresholds only; association, not proven causation."
               : "No contradiction or failure pattern above threshold — no connection forced." };
  }

  /* ---- The unified hypothesis loop ----
     Kinds: causal-candidate (feature->failure association),
     abductive (competing explanations of a contradiction),
     anticipatory (prediction for unresolved records sharing a
     failure feature, with its resolution test), plus
     active-inference next-observation and metacognitive priority
     computed over the retained set. Strength is support shrunk by
     counter-evidence: support/(support+counter+1) — more records
     alone never raise it past what the balance justifies. */
  function strength(support, counter) {
    return support / (support + counter + 1);
  }
  function hypothesis(kind, statement, supportIds, counterIds, falsification) {
    var s = supportIds.length, c = counterIds.length;
    var counterRate = s + c ? c / (s + c) : 0;
    return {
      id: "hyp-" + sha256Hex(kind + "|" + statement).slice(0, 12),
      kind: kind, statement: statement,
      support: supportIds.slice().sort(), counter: counterIds.slice().sort(),
      strength: Math.round(strength(s, c) * 1000) / 1000,
      status: s + c >= SPEC.minPatternResolved && counterRate >= SPEC.refuteAtCounterRate
        ? "refuted" : c > 0 ? "weakened" : "retained",
      falsificationTest: falsification,
      competingIds: []
    };
  }
  function discover(records) {
    var recs = (Array.isArray(records) ? records : []).map(normaliseRecord);
    var cross = crossMission(records);
    var hyps = [];
    cross.failurePatterns.forEach(function (p) {
      hyps.push(hypothesis("causal-candidate",
        "Records carrying " + p.feature + " fail at " + p.failed + "/" + p.resolved
          + " — candidate cause: this structure misleads the grade (association only until tested).",
        p.failedIds, p.heldIds,
        { observation: "Resolve further records carrying " + p.feature + " under their stated tests.",
          wouldRefuteIf: "New resolved records with " + p.feature
            + " hold at a rate that drops the failure share below "
            + SPEC.refuteAtCounterRate + ".",
          checkBy: null }));
      var unresolved = recs.filter(function (r) {
        return r.outcome === null && r.features.includes(p.feature);
      });
      if (unresolved.length) {
        hyps.push(hypothesis("anticipatory",
          "Unresolved records carrying " + p.feature + " (" + unresolved.length
            + ") will resolve against their grade more often than with it.",
          p.failedIds, p.heldIds,
          { observation: "Resolve " + unresolved.map(function (r) { return r.id; }).join(", ")
              + " under their pre-stated resolution tests.",
            wouldRefuteIf: "A majority of those records resolve with their grade.",
            checkBy: unresolved.map(function (r) { return r.resolutionDueAt; })
              .filter(Boolean).sort()[0] || null }));
      }
    });
    cross.contradictions.forEach(function (con) {
      var pair = [con.a, con.b];
      var explanations = [
        "The two records rest on different evidence quality, and the weaker-evidence grade is the wrong one.",
        "The claim changed over time (timing/definition drift), so both grades were right when filed.",
        "One record's source structure (syndication, single origin, absent counter-evidence) inflated its grade."
      ];
      var made = explanations.map(function (text) {
        return hypothesis("abductive",
          "Contradiction " + con.a + " vs " + con.b + ": " + text,
          pair, [],
          { observation: "Compare the two decision records: evidence hashes, counter-evidence status, policy versions, timestamps.",
            wouldRefuteIf: "Evidence, timestamps and policy versions match while outcomes still oppose.",
            checkBy: null });
      });
      made.forEach(function (h) {
        h.competingIds = made.filter(function (o) { return o.id !== h.id; })
          .map(function (o) { return o.id; });
        hyps.push(h);
      });
    });
    /* Causal candidates compete with each other when they share
       supporting records (rival explanations of the same failures). */
    hyps.forEach(function (h) {
      if (h.kind !== "causal-candidate") return;
      hyps.forEach(function (o) {
        if (o !== h && o.kind === "causal-candidate"
            && o.support.some(function (id) { return h.support.includes(id); })
            && !h.competingIds.includes(o.id)) h.competingIds.push(o.id);
      });
    });
    hyps.sort(function (x, y) {
      return y.strength - x.strength || x.id.localeCompare(y.id);
    });
    var top = hyps[0] || null, runnerUp = hyps[1] || null;
    var abstain = !top || top.status === "refuted"
      || top.strength < SPEC.abstainBelowStrength
      || (runnerUp && top.strength - runnerUp.strength < SPEC.abstainBelowMargin
          && top.competingIds.includes(runnerUp.id));
    /* Active inference: the observation that best separates the top
       competing hypotheses is resolving a record they disagree on;
       absent that, resolving the oldest unresolved record in the top
       hypothesis's scope. Metacognitive priority ranks retained
       hypotheses by strength x unresolved-scope (reducible
       uncertainty), never by novelty alone. */
    var nextObservation = null;
    if (top) {
      nextObservation = {
        hypothesisId: top.id,
        observation: top.falsificationTest.observation,
        wouldRefuteIf: top.falsificationTest.wouldRefuteIf,
        rationale: abstain
          ? "Engine abstains; this observation is the cheapest way to break the tie or refute the leader."
          : "Strongest retained hypothesis; test it where it can fail, not where it can only confirm."
      };
    }
    var priorities = hyps.map(function (h) {
      var unresolvedScope = recs.filter(function (r) {
        return r.outcome === null && h.support.concat(h.counter).includes(r.id);
      }).length;
      return { hypothesisId: h.id, kind: h.kind, status: h.status,
               priority: Math.round(h.strength * (1 + unresolvedScope) * 1000) / 1000 };
    }).sort(function (x, y) { return y.priority - x.priority; });
    return {
      version: SPEC.version, mechanism: true,
      demonstratedOnRealRecords: SPEC.demonstratedOnRealRecords,
      records: recs.length, crossMission: cross,
      hypotheses: hyps,
      verdict: abstain ? "abstain" : "strongest-retained",
      strongestHypothesisId: top ? top.id : null,
      abstainReason: !top ? "No hypothesis above threshold; nothing forced."
        : top.status === "refuted" ? "Strongest hypothesis is refuted by counter-evidence in the record."
        : abstain ? "Support too weak or too close to a competitor to prefer one explanation."
        : null,
      nextObservation: nextObservation,
      priorities: priorities,
      advisory: true, scoreEffect: "none", publicationEffect: "none"
    };
  }
  /* Re-evaluate retained hypotheses against a (possibly grown) record
     set. This is how the engine discovers its own strongest
     hypothesis is wrong: counter-evidence that arrived after the
     hypothesis was formed demotes or refutes it, in the open. */
  function evaluateHypotheses(hypotheses, records) {
    var recs = (Array.isArray(records) ? records : []).map(normaliseRecord);
    var byId = {};
    recs.forEach(function (r) { byId[r.id] = r; });
    return (Array.isArray(hypotheses) ? hypotheses : []).map(function (h) {
      var support = [], counter = [];
      recs.forEach(function (r) {
        var failed = gradeFailed(r);
        if (failed === null) return;
        var inScope = h.support.includes(r.id) || h.counter.includes(r.id)
          || h.statement.includes(r.id);
        /* Feature-scoped hypotheses re-test on every resolved record
           carrying the named feature, including ones filed after the
           hypothesis — that is the falsification path. */
        var feature = (h.statement.match(/(?:check|subject|counter|stance):[a-z0-9:_-]+/i) || [])[0];
        if (feature && r.features.includes(feature)) inScope = true;
        if (!inScope) return;
        (failed ? support : counter).push(r.id);
      });
      var fresh = hypothesis(h.kind, h.statement, support, counter, h.falsificationTest);
      fresh.id = h.id; fresh.competingIds = h.competingIds || [];
      fresh.previousStatus = h.status;
      fresh.changed = fresh.status !== h.status;
      return fresh;
    });
  }

  /* ---- Coherent status: only supplied facts, unknown stays
     unknown. Failures are listed, never averaged away. ---- */
  function statusReport(input) {
    input = input && typeof input === "object" ? input : {};
    var subsystems = (Array.isArray(input.subsystems) ? input.subsystems : [])
      .map(function (s) {
        s = s && typeof s === "object" ? s : {};
        return {
          name: typeof s.name === "string" ? s.name : "unnamed",
          state: ["ok", "degraded", "failed"].includes(s.state) ? s.state : "unknown",
          detail: typeof s.detail === "string" ? s.detail : null,
          lastRunAt: isIso(s.lastRunAt) ? s.lastRunAt : null
        };
      });
    var failures = subsystems.filter(function (s) { return s.state === "failed"; })
      .map(function (s) { return s.name + (s.detail ? ": " + s.detail : ""); })
      .concat(Array.isArray(input.failures)
        ? input.failures.filter(function (f) { return typeof f === "string"; }) : []);
    var lastRuns = subsystems.map(function (s) { return s.lastRunAt; })
      .filter(Boolean).sort();
    return {
      version: SPEC.version,
      subsystems: subsystems,
      failures: failures,
      degraded: subsystems.filter(function (s) { return s.state === "degraded"; })
        .map(function (s) { return s.name; }),
      lastAutonomousRunAt: isIso(input.lastAutonomousRunAt)
        ? input.lastAutonomousRunAt : (lastRuns[lastRuns.length - 1] || null),
      recovery: {
        exportAvailable: input.recovery && input.recovery.exportAvailable === true,
        restoreAvailable: input.recovery && input.recovery.restoreAvailable === true,
        lastExportAt: input.recovery && isIso(input.recovery.lastExportAt)
          ? input.recovery.lastExportAt : null,
        note: "Export is a copy and never deletes; restore replaces only on explicit owner confirmation."
      },
      publicationGate: "human-only — nothing auto-publishes",
      advisory: true, scoreEffect: "none", publicationEffect: "none"
    };
  }

  var api = { SPEC: SPEC, sha256Hex: sha256Hex, stableStringify: stableStringify,
    evidenceRef: evidenceRef, decisionRecord: decisionRecord,
    verifyDecisionRecord: verifyDecisionRecord,
    normaliseRecord: normaliseRecord, crossMission: crossMission,
    discover: discover, evaluateHypotheses: evaluateHypotheses,
    statusReport: statusReport };
  root.ApexHODE = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
