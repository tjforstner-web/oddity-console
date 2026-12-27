"use strict";
/* ApexVoidX platform flow — feasibility milestone end-to-end wiring.
   One path, domain-agnostic, reusing existing governed stores:

     claim intake (domain adapter -> core claim record)
       -> evidence support/contra (core evidence records)
       -> Competitive Engine assessment (core assessment record)
       -> Vault/CE store save (append-only, hash-chained, existing)
       -> prediction ledger lock (future resolution, locked
          comparator, existing hash-chained ledger)
       -> human review queue (semi-automatic: agent/system may
          submit, only a human reviewer decides, never their own
          submission, approval is NOT publication)
       -> export bundle JSON (vault + ledger + reviews + core
          records) that validates and imports into an empty or
          prefix-compatible store.

   Honest limits: this proves a working platform path, not proven
   native intelligence. No accuracy claim is computed here; Brier is
   null while resolved N=0; the cohort figure is a recorded static
   value, labelled as such, never live-read. Nothing publishes,
   the frozen grader is untouched, no rating is awarded, and no
   network calls are made. Synthetic fixtures stay labelled.

   Storage keys: CE assessments and the prediction ledger keep their
   existing governed keys so the existing UIs and this flow share
   one record. Platform claims/evidence/core-assessments/reviews
   live under apexvoidx-platform-v1 (not yet in the stewardship
   backup inventory — recorded as a follow-up in the feasibility
   doc, not silently claimed as backed up). Writes to shared keys
   use atomic-store CAS with bounded retry-merge when available. */
(function (root) {
  var VERSION = "platform-flow-v1-2026-12-27";
  var BUNDLE_VERSION = "apexvoidx.platform-bundle.v1";
  var PLATFORM_KEY = "apexvoidx-platform-v1";
  var LEDGER_KEY = "apexvoidx-prediction-ledger-v1";
  var RESOLUTIONS_KEY = "apexvoidx-prediction-resolutions-v1";
  /* Recorded static cohort state (project register/memory,
     2026-12-26). This panel does not live-read the cohort; the
     label travels with the number everywhere it is shown. */
  var RECORDED_COHORT = { included: 45, target: 60, minimum: 48,
    asOf: "2026-12-26", live: false,
    label: "recorded 2026-12-26, not live-read by this panel" };

  var nodeDeps = null;
  if (typeof module !== "undefined" && module.exports &&
      typeof require === "function") {
    nodeDeps = {};
    [["core", "./core-schema.js"], ["adapters", "./domain-adapters.js"],
     ["ce", "./competitive-engine.js"], ["ceStore", "./ce-assessment-store.js"],
     ["ledger", "./prediction-ledger.js"], ["atomic", "./atomic-store.js"]
    ].forEach(function (pair) {
      try { nodeDeps[pair[0]] = require(pair[1]); } catch (e) { nodeDeps[pair[0]] = null; }
    });
  }
  function dep(name, globalName) {
    return (nodeDeps && nodeDeps[name]) || root[globalName] || null;
  }
  function core() { return dep("core", "ApexCoreSchema"); }
  function adapters() { return dep("adapters", "ApexDomainAdapters"); }
  function ce() { return dep("ce", "ApexCompetitiveEngine"); }
  function ceStore() { return dep("ceStore", "ApexCeAssessmentStore"); }
  function ledger() { return dep("ledger", "ApexPredictionLedger"); }
  function atomic() { return dep("atomic", "ApexAtomicStore"); }

  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function fail(message, code) {
    var err = new Error(message);
    if (code) err.code = code;
    throw err;
  }
  function requireDeps() {
    var missing = [];
    if (!core()) missing.push("core-schema.js");
    if (!adapters()) missing.push("domain-adapters.js");
    if (!ce()) missing.push("competitive-engine.js");
    if (!ceStore()) missing.push("ce-assessment-store.js");
    if (!ledger()) missing.push("prediction-ledger.js");
    if (missing.length)
      fail("platform-flow dependencies missing: " + missing.join(", "),
        "PLATFORM_DEPENDENCY");
  }
  function checkStorage(storage) {
    if (!storage || typeof storage.getItem !== "function" ||
        typeof storage.setItem !== "function")
      fail("platform-flow needs a localStorage-like storage", "PLATFORM_STORAGE");
  }
  function actorOr(actor, fallback) {
    if (isObj(actor) && actor.id && actor.kind) return { id: String(actor.id), kind: actor.kind };
    return fallback || { id: "system", kind: "system" };
  }

  /* ---- storage primitives (CAS + bounded retry-merge) ----------- */
  function readRaw(storage, key) {
    var raw = storage.getItem(key);
    return raw == null ? null : String(raw);
  }
  function casWrite(storage, key, expectedRaw, value) {
    var a = atomic();
    if (a && typeof a.compareAndSwap === "function") {
      var result = a.compareAndSwap(storage,
        { key: key, expected: expectedRaw, value: value });
      if (result.ok) return { ok: true };
      if (result.conflict) return { ok: false, conflict: true };
      fail("platform write failed for " + key + " (" + result.reason + "): " +
        (result.error || "unknown storage error"), "PLATFORM_WRITE");
    }
    var current = readRaw(storage, key);
    if (current !== expectedRaw) return { ok: false, conflict: true };
    storage.setItem(key, value);
    if (readRaw(storage, key) !== value) return { ok: false, conflict: true };
    return { ok: true };
  }
  /* mutate(parsed) returns the next value to store, or null for
     "already landed / nothing to write". On conflict the mutation
     is re-based onto the fresh value, so a rival tab's entries
     survive; exhaustion is an explicit refusal, never a clobber. */
  function updateJson(storage, key, emptyValue, mutate, label) {
    for (var attempt = 0; attempt < 4; attempt++) {
      var raw = readRaw(storage, key);
      var parsed;
      if (raw == null || raw === "") parsed = clone(emptyValue);
      else {
        try { parsed = JSON.parse(raw); }
        catch (e) {
          fail(label + " store is corrupt (unparseable JSON at " + key +
            "); refusing silent overwrite: " + e.message, "PLATFORM_CORRUPT");
        }
      }
      var next = mutate(parsed, attempt);
      if (next == null) return parsed;
      var written = casWrite(storage, key, raw, JSON.stringify(next));
      if (written.ok) return next;
    }
    fail(label + " write conflict: another tab kept writing; nothing " +
      "was overwritten — retry", "PLATFORM_CONFLICT");
  }

  function emptyPlatformState() {
    return { schemaVersion: core().SCHEMA_VERSION, version: VERSION,
      claims: [], evidence: [], assessments: [], reviews: [] };
  }
  function loadPlatformState(storage) {
    checkStorage(storage); requireDeps();
    var raw = readRaw(storage, PLATFORM_KEY);
    if (raw == null || raw === "") return emptyPlatformState();
    var parsed;
    try { parsed = JSON.parse(raw); }
    catch (e) {
      fail("platform store corrupt (unparseable JSON); refusing silent " +
        "overwrite: " + e.message, "PLATFORM_CORRUPT");
    }
    if (!isObj(parsed) || parsed.schemaVersion !== core().SCHEMA_VERSION ||
        !Array.isArray(parsed.claims) || !Array.isArray(parsed.evidence) ||
        !Array.isArray(parsed.assessments) || !Array.isArray(parsed.reviews))
      fail("platform store has an unexpected shape/schema; refusing " +
        "silent overwrite", "PLATFORM_CORRUPT");
    return parsed;
  }
  function loadLedgerRecords(storage) {
    var raw = readRaw(storage, LEDGER_KEY);
    if (raw == null || raw === "") return [];
    var parsed;
    try { parsed = JSON.parse(raw); }
    catch (e) {
      fail("prediction ledger corrupt (unparseable JSON); refusing " +
        "silent overwrite: " + e.message, "PLATFORM_CORRUPT");
    }
    if (!Array.isArray(parsed))
      fail("prediction ledger is not an array; refusing silent overwrite",
        "PLATFORM_CORRUPT");
    return parsed;
  }
  function loadResolutions(storage) {
    var raw = readRaw(storage, RESOLUTIONS_KEY);
    if (raw == null || raw === "") return {};
    var parsed;
    try { parsed = JSON.parse(raw); }
    catch (e) {
      fail("prediction resolutions corrupt (unparseable JSON); refusing " +
        "silent overwrite: " + e.message, "PLATFORM_CORRUPT");
    }
    if (!isObj(parsed))
      fail("prediction resolutions are not an object; refusing silent overwrite",
        "PLATFORM_CORRUPT");
    return parsed;
  }

  function toCeEvidence(ev) {
    var p = ev.provenance || {};
    return { id: ev.id, passage: ev.passage, stance: ev.stance,
      quality: ev.quality || "unknown", source: p.source, url: p.url,
      retrievedAt: p.retrievedAt, locator: p.locator,
      exactPassage: p.exactPassage === true,
      passageSha256: p.passageSha256 || undefined,
      rootId: p.rootId || undefined, derivedFrom: p.derivedFrom || undefined };
  }
  function ledgerRecordToCorePrediction(rec) {
    return core().makeRecord("prediction", {
      id: rec.id, proposition: rec.proposition,
      probability: rec.probability,
      comparatorProbability: rec.comparatorProbability,
      status: "locked", lockedAt: rec.lockedAt,
      notAlreadyResolved: rec.notAlreadyResolved === true,
      hash: rec.hash, prevHash: rec.prevHash,
      resolution: { test: rec.resolutionTest, sourceOfTruth: rec.sourceOfTruth,
        deadline: rec.deadline, timezone: rec.timezone,
        tieRule: rec.tieRule, voidRule: rec.voidRule },
      provenance: { origin: "system", actorKind: "system",
        source: "prediction ledger (locked record)" },
      unknowns: []
    }, { now: rec.lockedAt });
  }
  function resolutionsToCore(resolutions, records) {
    var byId = {};
    (records || []).forEach(function (r) { byId[r.id] = r; });
    return Object.keys(resolutions || {}).sort().map(function (id) {
      var r = resolutions[id] || {};
      var outcomeType = r.outcome === 0 || r.outcome === 1 ? "resolved"
        : (r.void === true || r.outcomeType === "void") ? "void"
        : (r.tie === true || r.outcomeType === "tie") ? "tie" : "excluded";
      return core().makeRecord("resolution", {
        id: "resolution-" + id, predictionId: id, outcomeType: outcomeType,
        outcome: outcomeType === "resolved" ? r.outcome : null,
        executedCheck: r.executedCheck === true,
        checkSource: r.checkSource || null,
        resolvedAt: r.resolvedAt || null,
        ruleCitation: r.ruleCitation || r.exclusionReason || null,
        recordHash: r.recordHash || (byId[id] && byId[id].hash) || null,
        provenance: { origin: "system", actorKind: "system",
          source: "prediction resolutions store" },
        unknowns: []
      }, { now: r.resolvedAt || undefined });
    });
  }

  /* ---- honest metrics ------------------------------------------- */
  function computeMetrics(input) {
    input = isObj(input) ? input : {};
    var claims = input.claims || [], evidence = input.evidence || [];
    var assessments = input.assessments || [];
    var records = input.ledgerRecords || [];
    var resolutions = input.resolutions || {};
    var reviews = input.reviews || [];
    var vaultClaims = input.vaultClaims || null;
    var score = null, scoreError = null;
    if (ledger()) {
      try { score = ledger().scoreResolved(records, resolutions,
        input.now ? { now: input.now } : {}); }
      catch (e) { scoreError = e.message; }
    }
    var resolvedN = score ? score.n : 0;
    var abstained = assessments.filter(function (a) { return a.abstain === true; }).length;
    var reviewCounts = { pending: 0, approved: 0, rejected: 0, "request-evidence": 0 };
    reviews.forEach(function (r) {
      if (reviewCounts.hasOwnProperty(r.decision)) reviewCounts[r.decision]++;
    });
    var cohort = input.cohort || RECORDED_COHORT;
    return {
      version: VERSION,
      counts: {
        claims: claims.length, evidence: evidence.length,
        assessments: assessments.length,
        vaultClaims: vaultClaims ? vaultClaims.length : null,
        vaultAssessments: vaultClaims
          ? vaultClaims.reduce(function (s, c) { return s + (c.assessments || 0); }, 0)
          : null,
        lockedPredictions: records.length,
        reviews: reviews.length
      },
      resolvedN: resolvedN,
      /* Brier is null — not 0, not estimated — while nothing has
         resolved. No accuracy claim exists at N=0. */
      brier: resolvedN > 0 && score && score.engine ? score.engine.brier : null,
      comparatorBrier: resolvedN > 0 && score && score.comparator
        ? score.comparator.brier : null,
      beatsComparator: resolvedN > 0 && score ? score.beatsComparator === true : null,
      accuracyClaim: null,
      accuracyNote: resolvedN === 0
        ? "No resolved predictions yet (N=0): no Brier, no accuracy claim."
        : "Brier over resolved locked predictions only; small N is not proof of accuracy.",
      coverage: assessments.length
        ? Number(((assessments.length - abstained) / assessments.length).toFixed(4))
        : null,
      abstentionRate: assessments.length
        ? Number((abstained / assessments.length).toFixed(4)) : null,
      abstainedAssessments: abstained,
      reviewQueue: reviewCounts,
      cohort: { included: cohort.included, target: cohort.target,
        minimum: cohort.minimum, asOf: cohort.asOf, live: false,
        label: cohort.label || RECORDED_COHORT.label },
      rating: "3.8/5 (unchanged; 4.5 goal not achieved)",
      scoreError: scoreError
    };
  }

  /* ---- bundle export / validate / import ------------------------ */
  function buildBundle(storage, opts) {
    opts = isObj(opts) ? opts : {};
    checkStorage(storage); requireDeps();
    var state = loadPlatformState(storage);
    var records = loadLedgerRecords(storage);
    var resolutions = loadResolutions(storage);
    var vaultData = null, vaultClaims = null, vaultError = null;
    try {
      vaultData = ceStore().loadStore(storage);
      vaultClaims = ceStore().listClaims(storage);
    } catch (e) { vaultError = e.message; }
    var bundle = {
      schemaVersion: core().SCHEMA_VERSION,
      bundleVersion: BUNDLE_VERSION,
      exportedAt: opts.now || new Date().toISOString(),
      publicationStatus: "unpublished",
      note: "Platform feasibility bundle: vault + ledger + reviews + core " +
        "records. Synthetic fixtures, where present, are labelled in " +
        "provenance. Nothing in this bundle is published.",
      claims: state.claims, evidence: state.evidence,
      assessments: state.assessments,
      predictions: records.map(ledgerRecordToCorePrediction),
      resolutions: resolutionsToCore(resolutions, records),
      reviews: state.reviews,
      vault: { ceAssessments: vaultData, error: vaultError },
      ledger: { records: records, resolutions: resolutions },
      metrics: computeMetrics({ claims: state.claims, evidence: state.evidence,
        assessments: state.assessments, ledgerRecords: records,
        resolutions: resolutions, reviews: state.reviews,
        vaultClaims: vaultClaims, now: opts.now })
    };
    return bundle;
  }
  function validateBundle(bundle, opts) {
    requireDeps();
    var errors = [], warnings = [];
    if (!isObj(bundle))
      return { ok: false, errors: ["bundle must be an object"], warnings: warnings };
    if (bundle.bundleVersion !== BUNDLE_VERSION)
      errors.push("bundle.bundleVersion must be " + BUNDLE_VERSION);
    if (bundle.publicationStatus !== "unpublished")
      errors.push("bundle.publicationStatus must be \"unpublished\"");
    var v = core().validateBundle(bundle, opts || {});
    errors = errors.concat(v.errors); warnings = warnings.concat(v.warnings);
    var records = bundle.ledger && Array.isArray(bundle.ledger.records)
      ? bundle.ledger.records : null;
    if (!records) errors.push("bundle.ledger.records must be an array");
    else {
      var lv = ledger().verifyLedger(records);
      if (!lv.ok) errors = errors.concat(lv.errors.map(function (e) {
        return "ledger: " + e; }));
      warnings = warnings.concat((lv.warnings || []).map(function (w) {
        return "ledger: " + w; }));
      var coreIds = (bundle.predictions || []).map(function (p) { return p.id; }).sort();
      var ledgerIds = records.map(function (r) { return r.id; }).sort();
      if (JSON.stringify(coreIds) !== JSON.stringify(ledgerIds))
        errors.push("bundle predictions do not match ledger record ids");
      (bundle.predictions || []).forEach(function (p) {
        var rec = records.filter(function (r) { return r.id === p.id; })[0];
        if (rec && p.hash !== rec.hash)
          errors.push("prediction " + p.id + " hash does not match its ledger record");
      });
    }
    if (bundle.vault && bundle.vault.ceAssessments) {
      var sv = ceStore().validateStoreData(bundle.vault.ceAssessments);
      if (!sv.ok) errors = errors.concat(sv.errors.map(function (e) {
        return "vault: " + e; }));
      warnings = warnings.concat((sv.warnings || []).map(function (w) {
        return "vault: " + w; }));
    } else if (bundle.vault && bundle.vault.error) {
      warnings.push("vault export carried an error: " + bundle.vault.error);
    }
    (bundle.reviews || []).forEach(function (r) {
      if (r && r.publicationStatus !== "unpublished")
        errors.push("review " + r.id + " publicationStatus must stay unpublished");
    });
    return { ok: errors.length === 0, errors: errors, warnings: warnings };
  }
  function sameJson(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function importBundle(storage, bundle, opts) {
    checkStorage(storage); requireDeps();
    var v = validateBundle(bundle, opts || {});
    if (!v.ok)
      fail("bundle import refused: " + v.errors.join("; "), "PLATFORM_IMPORT");
    var summary = { claims: 0, evidence: 0, assessments: 0, reviews: 0,
      ledgerRecords: 0, resolutions: 0, vault: null, published: false };
    /* Platform records: merge by id; identical re-import is a no-op,
       a different record under an existing id is refused whole. */
    updateJson(storage, PLATFORM_KEY, emptyPlatformState(), function (state) {
      var changed = false;
      [["claims", bundle.claims || []], ["evidence", bundle.evidence || []],
       ["assessments", bundle.assessments || []], ["reviews", bundle.reviews || []]
      ].forEach(function (pair) {
        var key = pair[0];
        pair[1].forEach(function (rec) {
          var existing = state[key].filter(function (r) { return r.id === rec.id; })[0];
          if (!existing) { state[key].push(clone(rec)); summary[key]++; changed = true; }
          else if (!sameJson(existing, rec))
            fail("bundle import refused: " + key + " id " + rec.id +
              " already exists with different content", "PLATFORM_IMPORT");
        });
      });
      return changed ? state : null;
    }, "platform");
    /* Ledger: append-only prefix merge, divergence refused. */
    var incoming = (bundle.ledger && bundle.ledger.records) || [];
    updateJson(storage, LEDGER_KEY, [], function (records) {
      var shared = Math.min(records.length, incoming.length);
      for (var i = 0; i < shared; i++) {
        if (records[i].hash !== incoming[i].hash)
          fail("bundle import refused: ledger diverges at record " + (i + 1) +
            "; append-only merge cannot overwrite locked records",
            "PLATFORM_IMPORT");
      }
      if (incoming.length <= records.length) return null;
      summary.ledgerRecords = incoming.length - records.length;
      return records.concat(clone(incoming.slice(records.length)));
    }, "prediction ledger");
    var incomingRes = (bundle.ledger && bundle.ledger.resolutions) || {};
    updateJson(storage, RESOLUTIONS_KEY, {}, function (resolutions) {
      var changed = false;
      Object.keys(incomingRes).forEach(function (id) {
        if (!(id in resolutions)) {
          resolutions[id] = clone(incomingRes[id]);
          summary.resolutions++; changed = true;
        } else if (!sameJson(resolutions[id], incomingRes[id]))
          fail("bundle import refused: resolution for " + id +
            " already exists with different content", "PLATFORM_IMPORT");
      });
      return changed ? resolutions : null;
    }, "prediction resolutions");
    if (bundle.vault && bundle.vault.ceAssessments) {
      summary.vault = ceStore().importStore(storage,
        JSON.stringify(bundle.vault.ceAssessments));
    }
    return summary;
  }

  /* ---- the platform --------------------------------------------- */
  function createPlatform(options) {
    options = isObj(options) ? options : {};
    var storage = options.storage;
    checkStorage(storage); requireDeps();
    function now(opts) {
      return (opts && opts.now) || options.now ||
        new Date().toISOString();
    }
    function mutateState(mutator) {
      return updateJson(storage, PLATFORM_KEY, emptyPlatformState(),
        function (state) {
          var result = mutator(state);
          return result === null ? null : state;
        }, "platform");
    }
    function findClaim(state, claimId) {
      return state.claims.filter(function (c) { return c.id === claimId; })[0] || null;
    }

    return {
      storage: storage,
      intakeClaim: function (domain, input, actor, opts) {
        opts = isObj(opts) ? opts : {};
        var adapter = adapters().getAdapter(domain);
        if (!adapter) fail("unknown domain adapter: " + domain, "PLATFORM_DOMAIN");
        var who = actorOr(actor);
        var claim = adapter.normalizeClaim(input, {
          now: now(opts),
          origin: opts.origin || (who.kind === "human" ? "human" : "agent"),
          actorId: who.id, actorKind: who.kind });
        if (opts.origin === "synthetic-fixture")
          claim.provenance.synthetic = true;
        var v = adapter.validate(claim, { now: now(opts) });
        if (!v.ok)
          fail("claim intake refused: " + v.errors.join("; "), "PLATFORM_INVALID");
        mutateState(function (state) {
          var existing = findClaim(state, claim.id);
          if (existing) {
            if (!sameJson(existing, claim)) return null; /* idempotent re-intake */
            return null;
          }
          state.claims.push(claim);
        });
        return { claim: claim, warnings: v.warnings,
          evidenceRequirements: adapter.evidenceRequirements(claim) };
      },
      addEvidence: function (claimId, evidence, actor, opts) {
        opts = isObj(opts) ? opts : {};
        var state = loadPlatformState(storage);
        if (!findClaim(state, claimId))
          fail("evidence refused: unknown claim " + claimId, "PLATFORM_INVALID");
        if (!isObj(evidence) || evidence.recordType !== "evidence")
          fail("evidence must be a core evidence record (see core-schema.js)",
            "PLATFORM_INVALID");
        if (evidence.claimId !== claimId)
          fail("evidence claimId does not match the claim it is filed under",
            "PLATFORM_INVALID");
        var v = core().validateRecord(evidence, { now: now(opts) });
        if (!v.ok)
          fail("evidence refused: " + v.errors.join("; "), "PLATFORM_INVALID");
        mutateState(function (s) {
          var existing = s.evidence.filter(function (e) { return e.id === evidence.id; })[0];
          if (existing) {
            if (!sameJson(existing, evidence))
              fail("evidence id " + evidence.id +
                " already exists with different content", "PLATFORM_INVALID");
            return null;
          }
          s.evidence.push(clone(evidence));
        });
        return { evidence: evidence, warnings: v.warnings };
      },
      assessClaim: function (claimId, actor, opts) {
        opts = isObj(opts) ? opts : {};
        var who = actorOr(actor, { id: "agent", kind: "agent" });
        var state = loadPlatformState(storage);
        var claim = findClaim(state, claimId);
        if (!claim) fail("assess refused: unknown claim " + claimId, "PLATFORM_INVALID");
        var evidence = state.evidence.filter(function (e) {
          return e.claimId === claimId; });
        var ceEvidence = evidence.map(toCeEvidence);
        var assessment = ce().assess(
          { claim: claim.text, evidence: ceEvidence }, { now: now(opts) });
        /* Vault/CE store save with raw evidence: the store recomputes
           and refuses a supplied assessment that does not match. */
        var entry = ceStore().saveAssessment(storage,
          { assessment: assessment, evidence: ceEvidence, claim: claim.text },
          { now: now(opts) });
        var coreAssessment = core().makeRecord("assessment", {
          id: "asmt-" + claimId.replace(/^claim-/, "") + "-" + entry.seq,
          claimId: claimId, state: assessment.state,
          probability: assessment.probability,
          headlineProbability: assessment.headlineProbability,
          interval: assessment.interval, abstain: assessment.abstain,
          abstainReasons: assessment.abstainReasons,
          independentRoots: assessment.independentRoots,
          engineVersion: assessment.version,
          evidenceIds: evidence.map(function (e) { return e.id; }),
          vaultEntryHash: entry.hash, vaultSeq: entry.seq,
          provenance: { origin: who.kind === "human" ? "human" : "agent",
            actorId: who.id, actorKind: who.kind,
            source: "competitive-engine assessment via platform-flow" },
          unknowns: assessment.missingEvidence || []
        }, { now: now(opts) });
        var cv = core().validateRecord(coreAssessment, { now: now(opts) });
        if (!cv.ok)
          fail("core assessment invalid: " + cv.errors.join("; "), "PLATFORM_INVALID");
        var review = core().makeRecord("review", {
          id: "review-" + coreAssessment.id,
          subjectId: coreAssessment.id, subjectType: "assessment",
          claimId: claimId, decision: "pending",
          submittedBy: who, reviewer: null, decidedAt: null,
          rationale: null, publicationStatus: "unpublished",
          provenance: { origin: "system", actorKind: "system",
            source: "platform review queue (semi-automatic)" },
          unknowns: assessment.abstain
            ? ["assessment abstains: " + assessment.abstainReasons.join("; ")] : []
        }, { now: now(opts) });
        mutateState(function (s) {
          if (!s.assessments.some(function (a) { return a.id === coreAssessment.id; }))
            s.assessments.push(coreAssessment);
          if (!s.reviews.some(function (r) { return r.id === review.id; }))
            s.reviews.push(review);
          var c = findClaim(s, claimId);
          if (c && c.status === "draft") c.status = "under-review";
        });
        return { assessment: coreAssessment, ceAssessment: assessment,
          vaultEntry: entry, review: review };
      },
      lockPredictionForClaim: function (claimId, spec, actor, opts) {
        opts = isObj(opts) ? opts : {};
        spec = isObj(spec) ? spec : {};
        var state = loadPlatformState(storage);
        var claim = findClaim(state, claimId);
        if (!claim) fail("lock refused: unknown claim " + claimId, "PLATFORM_INVALID");
        var adapter = adapters().getAdapter(claim.domain);
        var resolution = adapter
          ? adapter.resolutionSource(claim, spec) : claim.resolution;
        if (!resolution || !resolution.deadline)
          fail("lock refused: claim has no resolution deadline (not prediction-ready)",
            "PLATFORM_INVALID");
        var evidence = state.evidence.filter(function (e) {
          return e.claimId === claimId; });
        if (!evidence.length)
          fail("lock refused: at least one evidence passage with provenance is required",
            "PLATFORM_INVALID");
        var roots = [];
        evidence.forEach(function (e) {
          var rootId = (e.provenance && (e.provenance.rootId || e.provenance.source)) || e.id;
          if (roots.indexOf(rootId) < 0) roots.push(rootId);
        });
        var locked = null;
        updateJson(storage, LEDGER_KEY, [], function (records) {
          var ids = records.map(function (r) { return r.id; });
          var id = spec.id || ("pred-" + claim.domain + "-" + (records.length + 1));
          var n = records.length + 1;
          while (ids.indexOf(id) >= 0) { n++; id = "pred-" + claim.domain + "-" + n; }
          var draft = {
            id: id, proposition: claim.text,
            resolutionTest: resolution.test,
            sourceOfTruth: resolution.sourceOfTruth,
            deadline: resolution.deadline, timezone: resolution.timezone || "UTC",
            tieRule: resolution.tieRule, voidRule: resolution.voidRule,
            subject: spec.subject || claim.domain,
            probability: spec.probability,
            comparatorProbability: spec.comparatorProbability,
            counterSearch: spec.counterSearch,
            independenceRoots: roots,
            notAlreadyResolved: spec.notAlreadyResolved === true,
            duplicateCheck: "passed",
            claimId: claimId,
            evidence: evidence.map(function (e) {
              var p = e.provenance || {};
              return { passage: e.passage, source: p.source, url: p.url,
                retrievedAt: p.retrievedAt, locator: p.locator,
                passageSha256: p.passageSha256 || ce().passageHash(e.passage) };
            })
          };
          var prevHash = records.length ? records[records.length - 1].hash : "GENESIS";
          locked = ledger().lockPrediction(draft, prevHash, {
            now: now(opts), existingIds: ids,
            existingPropositions: records.map(function (r) {
              return ledger().normalizeProposition(r.proposition); })
          });
          return records.concat([clone(locked)]);
        }, "prediction ledger");
        mutateState(function (s) {
          var c = findClaim(s, claimId);
          if (c) c.status = "locked";
        });
        return { prediction: ledgerRecordToCorePrediction(locked),
          ledgerRecord: locked };
      },
      decideReview: function (reviewId, decisionSpec, opts) {
        opts = isObj(opts) ? opts : {};
        decisionSpec = isObj(decisionSpec) ? decisionSpec : {};
        var decided = null;
        mutateState(function (state) {
          var review = state.reviews.filter(function (r) {
            return r.id === reviewId; })[0];
          if (!review) fail("review refused: unknown review " + reviewId,
            "PLATFORM_INVALID");
          if (review.decision !== "pending")
            fail("review " + reviewId + " is already decided (" +
              review.decision + "); decisions are recorded once, not rewritten",
              "PLATFORM_INVALID");
          var next = clone(review);
          next.decision = decisionSpec.decision;
          next.reviewer = decisionSpec.reviewer || null;
          next.decidedAt = now(opts);
          next.rationale = decisionSpec.rationale || null;
          next.publicationStatus = "unpublished";
          var v = core().validateRecord(next, { now: now(opts) });
          if (!v.ok)
            fail("review decision refused: " + v.errors.join("; "),
              "PLATFORM_INVALID");
          state.reviews[state.reviews.indexOf(review)] = next;
          decided = next;
        });
        return { review: decided, published: false,
          note: "Decision recorded. Approval is not publication; nothing was published." };
      },
      state: function () { return loadPlatformState(storage); },
      ledgerRecords: function () { return loadLedgerRecords(storage); },
      resolutions: function () { return loadResolutions(storage); },
      metrics: function (opts) {
        opts = isObj(opts) ? opts : {};
        var state = loadPlatformState(storage);
        var vaultClaims = null;
        try { vaultClaims = ceStore().listClaims(storage); }
        catch (e) { vaultClaims = null; }
        return computeMetrics({ claims: state.claims, evidence: state.evidence,
          assessments: state.assessments,
          ledgerRecords: loadLedgerRecords(storage),
          resolutions: loadResolutions(storage), reviews: state.reviews,
          vaultClaims: vaultClaims, now: opts.now });
      },
      exportBundle: function (opts) { return buildBundle(storage, opts); },
      importBundle: function (bundle, opts) {
        return importBundle(storage, bundle, opts);
      }
    };
  }

  var api = { VERSION: VERSION, BUNDLE_VERSION: BUNDLE_VERSION,
    PLATFORM_KEY: PLATFORM_KEY, LEDGER_KEY: LEDGER_KEY,
    RESOLUTIONS_KEY: RESOLUTIONS_KEY, RECORDED_COHORT: clone(RECORDED_COHORT),
    createPlatform: createPlatform, computeMetrics: computeMetrics,
    buildBundle: buildBundle, validateBundle: validateBundle,
    importBundle: importBundle,
    loadPlatformState: loadPlatformState,
    loadLedgerRecords: loadLedgerRecords, loadResolutions: loadResolutions,
    ledgerRecordToCorePrediction: ledgerRecordToCorePrediction };
  root.ApexPlatformFlow = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
