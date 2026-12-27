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
   live under apexvoidx-platform-v1, in the stewardship backup
   inventory/allowlist since A17 together with its quarantine keys
   (apexvoidx-platform-v1.corrupt, .corrupt.2-.100): corrupt stored
   platform bytes are quarantined byte-for-byte into a CAS-claimed
   slot, never silently overwritten, and the load/write refuses.
   Writes to shared keys use atomic-store CAS with bounded
   retry-merge when available. */
(function (root) {
  var VERSION = "platform-flow-v1-2026-12-27";
  var BUNDLE_VERSION = "apexvoidx.platform-bundle.v1";
  var PLATFORM_KEY = "apexvoidx-platform-v1";
  var PLATFORM_CORRUPT_KEY = PLATFORM_KEY + ".corrupt";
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
    if (isObj(actor) && typeof actor.id === "string" && actor.id.trim() &&
        typeof actor.kind === "string" && actor.kind.trim())
      return { id: actor.id.trim().replace(/\s+/g, " "),
        kind: actor.kind.trim().toLowerCase() };
    return fallback || { id: "system", kind: "system" };
  }
  function canonical(v, seen) {
    if (v === null || typeof v === "string" || typeof v === "boolean")
      return JSON.stringify(v);
    if (typeof v === "number") {
      if (!isFinite(v)) throw new Error("canonical: non-finite number");
      return JSON.stringify(v);
    }
    if (typeof v !== "object" || v === undefined)
      throw new Error("canonical: unsupported value type " + typeof v);
    seen = seen || [];
    if (seen.indexOf(v) >= 0) throw new Error("canonical: circular value");
    seen.push(v);
    var out = Array.isArray(v)
      ? "[" + v.map(function (x) { return canonical(x, seen); }).join(",") + "]"
      : "{" + Object.keys(v).filter(function (k) {
          return v[k] !== undefined; }).sort().map(function (k) {
          return JSON.stringify(k) + ":" + canonical(v[k], seen); }).join(",") + "}";
    seen.pop();
    return out;
  }
  function sha256(textValue) {
    var c = ce();
    if (!c || !c.sha256Hex) fail("competitive-engine sha256 unavailable",
      "PLATFORM_DEPENDENCY");
    return c.sha256Hex(textValue);
  }
  function recordSynthetic(rec) {
    if (!isObj(rec)) return false;
    if (core() && core().isSyntheticRecord) return core().isSyntheticRecord(rec);
    return rec.synthetic === true ||
      (isObj(rec.provenance) && rec.provenance.synthetic === true);
  }
  /* A ledger record is synthetic if any durable marker says so —
     including legacy records locked before explicit labelling,
     whose evidence still points at example.* / fixture passages.
     Detection is fail-closed: one synthetic marker labels the
     whole record, so relabelling one field cannot launder it. */
  function ledgerRecordSynthetic(rec, claimById) {
    if (!isObj(rec)) return false;
    if (rec.synthetic === true) return true;
    if (typeof rec.subject === "string" && /^synthetic[-_]/i.test(rec.subject))
      return true;
    if (claimById && rec.claimId && claimById[rec.claimId] &&
        recordSynthetic(claimById[rec.claimId])) return true;
    return (Array.isArray(rec.evidence) ? rec.evidence : []).some(function (e) {
      if (!isObj(e)) return false;
      if (e.synthetic === true || e.provenanceOrigin === "synthetic-fixture")
        return true;
      var parsed = core() && core().parseEvidenceUrl
        ? core().parseEvidenceUrl(e.url) : null;
      if (parsed && core().isExampleHostname(parsed.hostname)) return true;
      return core() && core().hasFixtureMarker &&
        (core().hasFixtureMarker(e.passage) || core().hasFixtureMarker(e.source));
    });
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
  /* Claim a platform quarantine slot without ever overwriting
     different bytes already there (A10/A12 discipline): CAS when
     atomic-store is present, otherwise re-read immediately before
     writing and treat read-back rival bytes as a lost claim (next
     suffix). Slots are ".corrupt", then ".corrupt.2" .. ".corrupt.100"
     — exactly the range the stewardship backup inventory (A17)
     discovers/allowlists; ".corrupt.1" is never created. */
  function quarantinePlatform(storage, raw) {
    for (var n = 1; n <= 100; n++) {
      var qk = PLATFORM_KEY + ".corrupt" + (n === 1 ? "" : "." + n);
      var existing;
      try { existing = storage.getItem(qk); }
      catch (e) { continue; /* unreadable slot: never overwrite unknown bytes */ }
      if (existing === raw) return qk;
      if (existing != null && existing !== "") continue;
      var a = atomic();
      if (a && typeof a.compareAndSwap === "function") {
        var result = a.compareAndSwap(storage,
          { key: qk, expected: existing == null ? null : "", value: raw });
        if (result.ok) return qk;
        if (result.conflict) {
          if (result.actualValue === raw) return qk;
          continue;
        }
        throw new Error("quarantine write failed for " + qk + " (" +
          result.reason + "): " + (result.error || "unknown storage error"));
      }
      var current;
      try { current = storage.getItem(qk); } catch (e) { continue; }
      if (current === raw) return qk;
      if (current != null && current !== "") continue;
      storage.setItem(qk, raw);
      var back = storage.getItem(qk);
      if (back === raw) return qk;
      if (back != null && back !== "") continue;
      throw new Error("quarantine read-back mismatch for " + qk);
    }
    throw new Error("no free quarantine key for " + PLATFORM_KEY);
  }
  /* Corrupt platform bytes: quarantine byte-for-byte, then refuse.
     The main key is never overwritten or deleted here; a failed
     quarantine is reported as failed, never as quarantined. */
  function platformCorruptError(storage, raw, detail) {
    var quarantineKey = null, quarantineError = null;
    try { quarantineKey = quarantinePlatform(storage, raw); }
    catch (e) { quarantineError = e.message; }
    var err = new Error("platform store corrupt — " +
      (quarantineKey
        ? "quarantined at " + quarantineKey
        : "quarantine failed (" + quarantineError + ")") +
      ", refusing silent overwrite: " + detail);
    err.code = "PLATFORM_CORRUPT";
    err.quarantineKey = quarantineKey;
    throw err;
  }
  function assertPlatformShape(storage, parsed, raw) {
    if (!isObj(parsed) || parsed.schemaVersion !== core().SCHEMA_VERSION ||
        !Array.isArray(parsed.claims) || !Array.isArray(parsed.evidence) ||
        !Array.isArray(parsed.assessments) || !Array.isArray(parsed.reviews))
      platformCorruptError(storage, raw,
        "unexpected shape/schema (expected schemaVersion " +
        core().SCHEMA_VERSION + " and claims/evidence/assessments/" +
        "reviews arrays)");
    return parsed;
  }
  /* mutate(parsed) returns the next value to store, or null for
     "already landed / nothing to write". On conflict the mutation
     is re-based onto the fresh value, so a rival tab's entries
     survive; exhaustion is an explicit refusal, never a clobber.
     hooks.validate(parsed, raw) / hooks.corrupt(raw, detail) let a
     store quarantine+refuse corrupt bytes on the write path too,
     not only on load. */
  function updateJson(storage, key, emptyValue, mutate, label, hooks) {
    for (var attempt = 0; attempt < 4; attempt++) {
      var raw = readRaw(storage, key);
      var parsed;
      if (raw == null || raw === "") parsed = clone(emptyValue);
      else {
        try { parsed = JSON.parse(raw); }
        catch (e) {
          if (hooks && hooks.corrupt)
            hooks.corrupt(raw, "unparseable JSON at " + key + ": " + e.message);
          fail(label + " store is corrupt (unparseable JSON at " + key +
            "); refusing silent overwrite: " + e.message, "PLATFORM_CORRUPT");
        }
        if (hooks && hooks.validate) hooks.validate(parsed, raw);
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
      platformCorruptError(storage, raw,
        "unparseable JSON: " + e.message);
    }
    return assertPlatformShape(storage, parsed, raw);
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
  function ledgerRecordToCorePrediction(rec, claimById) {
    var synthetic = ledgerRecordSynthetic(rec, claimById);
    var subject = typeof rec.subject === "string" ? rec.subject : null;
    if (synthetic && subject && !/^synthetic[-_]/i.test(subject))
      subject = ("synthetic-" + subject).slice(0, 41);
    var pred = core().makeRecord("prediction", {
      id: rec.id, proposition: rec.proposition,
      probability: rec.probability,
      comparatorProbability: rec.comparatorProbability,
      status: "locked", lockedAt: rec.lockedAt,
      notAlreadyResolved: rec.notAlreadyResolved === true,
      hash: rec.hash, prevHash: rec.prevHash,
      subject: subject, claimId: rec.claimId || null,
      synthetic: synthetic ? true : undefined,
      resolution: { test: rec.resolutionTest, sourceOfTruth: rec.sourceOfTruth,
        deadline: rec.deadline, timezone: rec.timezone,
        tieRule: rec.tieRule, voidRule: rec.voidRule },
      provenance: synthetic
        ? { origin: "synthetic-fixture", synthetic: true, actorKind: "system",
            source: "prediction ledger (locked synthetic-fixture record; " +
              "labelled synthetic, excluded from real metrics)" }
        : { origin: "system", actorKind: "system",
            source: "prediction ledger (locked record)" },
      unknowns: synthetic
        ? ["synthetic fixture prediction: not a real-world prediction, " +
           "excluded from resolved-N/Brier metrics"] : []
    }, { now: rec.lockedAt });
    if (!synthetic) delete pred.synthetic;
    if (!pred.claimId) delete pred.claimId;
    if (!pred.subject) delete pred.subject;
    return pred;
  }
  function resolutionsToCore(resolutions, records) {
    var byId = {};
    (records || []).forEach(function (r) { byId[r.id] = r; });
    return Object.keys(resolutions || {}).sort().map(function (id) {
      var r = resolutions[id] || {};
      var outcomeType = r.outcome === 0 || r.outcome === 1 ? "resolved"
        : (r.void === true || r.outcomeType === "void") ? "void"
        : (r.tie === true || r.outcomeType === "tie") ? "tie" : "excluded";
      var synthetic = byId[id] ? ledgerRecordSynthetic(byId[id]) : false;
      var coreRes = core().makeRecord("resolution", {
        id: "resolution-" + id, predictionId: id, outcomeType: outcomeType,
        synthetic: synthetic ? true : undefined,
        outcome: outcomeType === "resolved" ? r.outcome : null,
        executedCheck: r.executedCheck === true,
        checkSource: r.checkSource || null,
        resolvedAt: r.resolvedAt || null,
        ruleCitation: r.ruleCitation || r.exclusionReason || null,
        recordHash: r.recordHash || (byId[id] && byId[id].hash) || null,
        provenance: synthetic
          ? { origin: "synthetic-fixture", synthetic: true, actorKind: "system",
              source: "prediction resolutions store (synthetic prediction)" }
          : { origin: "system", actorKind: "system",
              source: "prediction resolutions store" },
        unknowns: synthetic
          ? ["resolution of a synthetic fixture prediction: excluded from metrics"]
          : []
      }, { now: r.resolvedAt || undefined });
      if (!synthetic) delete coreRes.synthetic;
      return coreRes;
    });
  }

  /* ---- honest metrics ------------------------------------------- */
  /* Synthetic records are inventoried and labelled, never counted
     as real performance: Brier/resolved-N/coverage/abstention are
     computed over real records only, with synthetic figures shown
     separately. An invalid ledger is flagged as invalid (Brier
     null), never silently scored or shown as N=0-clean. Small
     resolved N carries an explicit caveat wherever Brier appears. */
  function computeMetrics(input) {
    input = isObj(input) ? input : {};
    var claims = Array.isArray(input.claims) ? input.claims : [];
    var evidence = Array.isArray(input.evidence) ? input.evidence : [];
    var assessments = Array.isArray(input.assessments) ? input.assessments : [];
    var records = Array.isArray(input.ledgerRecords) ? input.ledgerRecords : [];
    var ledgerShapeInvalid = input.ledgerRecords != null &&
      !Array.isArray(input.ledgerRecords);
    var resolutions = isObj(input.resolutions) ? input.resolutions : {};
    var reviews = Array.isArray(input.reviews) ? input.reviews : [];
    var vaultClaims = Array.isArray(input.vaultClaims) ? input.vaultClaims : null;
    var claimById = {};
    claims.forEach(function (c) { if (c && c.id) claimById[c.id] = c; });
    function splitSynthetic(list, isSynth) {
      var real = [], synthetic = [];
      list.forEach(function (x) { (isSynth(x) ? synthetic : real).push(x); });
      return { real: real, synthetic: synthetic };
    }
    var claimSplit = splitSynthetic(claims, recordSynthetic);
    var evidenceSplit = splitSynthetic(evidence, recordSynthetic);
    var assessmentSplit = splitSynthetic(assessments, recordSynthetic);
    var reviewSplit = splitSynthetic(reviews, recordSynthetic);
    var ledgerSplit = splitSynthetic(records, function (r) {
      return ledgerRecordSynthetic(r, claimById); });
    /* Score real and synthetic separately by filtering resolutions:
       the full hash chain still verifies, but synthetic resolutions
       cannot enter the real Brier/resolved-N. */
    function resolutionsFor(list) {
      var out = {};
      list.forEach(function (r) {
        if (r && resolutions[r.id]) out[r.id] = resolutions[r.id]; });
      return out;
    }
    var score = null, syntheticScore = null, scoreError = null;
    var ledgerValid = true, ledgerErrors = [];
    if (ledgerShapeInvalid) {
      ledgerValid = false;
      ledgerErrors = ["ledger records are not an array"];
      scoreError = ledgerErrors[0];
    } else if (!ledger()) {
      ledgerValid = false;
      ledgerErrors = ["prediction-ledger.js not loaded"];
      scoreError = ledgerErrors[0];
    } else {
      try {
        var verification = ledger().verifyLedger(records);
        if (!verification.ok) {
          ledgerValid = false;
          ledgerErrors = verification.errors.slice();
        }
        var scoreOpts = input.now ? { now: input.now } : {};
        score = ledger().scoreResolved(records,
          resolutionsFor(ledgerSplit.real), scoreOpts);
        syntheticScore = ledger().scoreResolved(records,
          resolutionsFor(ledgerSplit.synthetic), scoreOpts);
        if (score && score.invalidLedger) {
          ledgerValid = false;
          if (!ledgerErrors.length)
            ledgerErrors = ["ledger failed verification; no prediction was scored"];
        }
      } catch (e) {
        scoreError = e.message;
        ledgerValid = false;
        ledgerErrors = [e.message];
      }
    }
    var resolvedN = ledgerValid && score ? score.n : 0;
    var syntheticResolvedN = ledgerValid && syntheticScore ? syntheticScore.n : 0;
    function coverageOf(list) {
      if (!list.length) return { coverage: null, abstentionRate: null, abstained: 0 };
      var abstained = list.filter(function (a) { return a.abstain === true; }).length;
      return { coverage: Number(((list.length - abstained) / list.length).toFixed(4)),
        abstentionRate: Number((abstained / list.length).toFixed(4)),
        abstained: abstained };
    }
    var realCoverage = coverageOf(assessmentSplit.real);
    var syntheticCoverage = coverageOf(assessmentSplit.synthetic);
    function reviewCountsOf(list) {
      var counts = { pending: 0, approved: 0, rejected: 0, "request-evidence": 0 };
      list.forEach(function (r) {
        if (counts.hasOwnProperty(r.decision)) counts[r.decision]++; });
      return counts;
    }
    var syntheticClaimIds = {};
    claimSplit.synthetic.forEach(function (c) { syntheticClaimIds[c.id] = true; });
    var syntheticVaultClaims = vaultClaims
      ? vaultClaims.filter(function (c) { return syntheticClaimIds[c.claimId]; })
      : null;
    var cohort = input.cohort || RECORDED_COHORT;
    var smallN = resolvedN > 0 && resolvedN < 20;
    return {
      version: VERSION,
      counts: {
        claims: claims.length, evidence: evidence.length,
        assessments: assessments.length,
        vaultClaims: vaultClaims ? vaultClaims.length : null,
        vaultAssessments: vaultClaims
          ? vaultClaims.reduce(function (sum, c) { return sum + (c.assessments || 0); }, 0)
          : null,
        lockedPredictions: records.length,
        reviews: reviews.length
      },
      realCounts: {
        claims: claimSplit.real.length, evidence: evidenceSplit.real.length,
        assessments: assessmentSplit.real.length,
        lockedPredictions: ledgerSplit.real.length,
        reviews: reviewSplit.real.length
      },
      syntheticCounts: {
        claims: claimSplit.synthetic.length,
        evidence: evidenceSplit.synthetic.length,
        assessments: assessmentSplit.synthetic.length,
        lockedPredictions: ledgerSplit.synthetic.length,
        reviews: reviewSplit.synthetic.length,
        vaultClaims: syntheticVaultClaims ? syntheticVaultClaims.length : null,
        vaultAssessments: syntheticVaultClaims
          ? syntheticVaultClaims.reduce(function (sum, c) {
              return sum + (c.assessments || 0); }, 0) : null,
        label: "synthetic/hypothetical fixture records: labelled and " +
          "excluded from real Brier/resolved-N/coverage metrics"
      },
      resolvedN: resolvedN,
      syntheticResolvedN: syntheticResolvedN,
      ledgerValid: ledgerValid,
      invalidLedger: !ledgerValid,
      ledgerErrors: ledgerErrors,
      /* Brier is null — not 0, not estimated — while nothing real
         has resolved, and null when the ledger is invalid. */
      brier: ledgerValid && resolvedN > 0 && score && score.engine
        ? score.engine.brier : null,
      comparatorBrier: ledgerValid && resolvedN > 0 && score && score.comparator
        ? score.comparator.brier : null,
      beatsComparator: ledgerValid && resolvedN > 0 && score
        ? score.beatsComparator === true : null,
      smallN: smallN,
      smallNCaveat: resolvedN === 0
        ? "N=0: no Brier and no accuracy claim."
        : smallN
          ? "Small N (resolved N=" + resolvedN + " < 20): Brier is " +
            "descriptive only, not proof of accuracy or of beating the comparator."
          : "Resolved N=" + resolvedN + ": Brier over resolved locked " +
            "real predictions only; synthetic resolutions excluded.",
      accuracyClaim: null,
      accuracyNote: !ledgerValid
        ? "INVALID LEDGER: prediction ledger failed verification (" +
          ledgerErrors.join("; ") + "); no Brier, no accuracy claim."
        : resolvedN === 0
          ? "No resolved real predictions yet (N=0" +
            (syntheticResolvedN
              ? "; " + syntheticResolvedN + " synthetic resolution(s) excluded"
              : "") + "): no Brier, no accuracy claim."
          : "Brier over resolved locked real predictions only (N=" + resolvedN +
            "); synthetic predictions/resolutions excluded." +
            (smallN ? " Small N is not proof of accuracy." : ""),
      coverage: realCoverage.coverage,
      abstentionRate: realCoverage.abstentionRate,
      abstainedAssessments: realCoverage.abstained,
      syntheticCoverage: syntheticCoverage.coverage,
      syntheticAbstentionRate: syntheticCoverage.abstentionRate,
      syntheticAbstainedAssessments: syntheticCoverage.abstained,
      reviewQueue: reviewCountsOf(reviews),
      realReviewQueue: reviewCountsOf(reviewSplit.real),
      syntheticReviewQueue: reviewCountsOf(reviewSplit.synthetic),
      cohort: { included: cohort.included, target: cohort.target,
        minimum: cohort.minimum, asOf: cohort.asOf, live: false,
        label: cohort.label || RECORDED_COHORT.label },
      rating: "3.8/5 (unchanged; 4.5 goal not achieved)",
      scoreError: scoreError
    };
  }

  /* ---- bundle export / validate / import ------------------------ */
  /* Bundle integrity: a SHA-256 over the canonical form of every
     section except the integrity block itself (platform records,
     vault, raw ledger + resolutions, core predictions/resolutions,
     metrics, exportedAt). Validation additionally recomputes the
     metrics from the bundle contents and cross-checks raw ledger
     records/resolutions against their core counterparts, so
     re-hashing a tampered metrics block still fails. The hash is
     tamper-evidence, not a signature: anyone can recompute it,
     which is why the semantic cross-checks matter. */
  var BUNDLE_SECTIONS = ["schemaVersion", "bundleVersion", "exportedAt",
    "publicationStatus", "note", "claims", "evidence", "assessments",
    "predictions", "resolutions", "reviews", "vault", "ledger", "metrics",
    "integrity"];
  function bundleIntegrityHash(bundle) {
    var copy = {};
    Object.keys(bundle).forEach(function (k) {
      if (k !== "integrity") copy[k] = bundle[k];
    });
    return sha256(canonical(copy));
  }
  function vaultClaimsFromData(vaultData) {
    if (!isObj(vaultData) || !isObj(vaultData.claims)) return null;
    return Object.keys(vaultData.claims).sort().map(function (claimId) {
      var c = vaultData.claims[claimId] || {};
      return { claimId: claimId, claim: c.claim,
        assessments: Array.isArray(c.history) ? c.history.length : 0 };
    });
  }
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
    var exportedAt = opts.now || new Date().toISOString();
    var claimById = {};
    state.claims.forEach(function (c) { claimById[c.id] = c; });
    var bundle = {
      schemaVersion: core().SCHEMA_VERSION,
      bundleVersion: BUNDLE_VERSION,
      exportedAt: exportedAt,
      publicationStatus: "unpublished",
      note: "Platform feasibility bundle: vault + ledger + reviews + core " +
        "records. Synthetic fixtures, where present, are labelled in " +
        "provenance, in ledger subject/evidence, and in metrics " +
        "syntheticCounts (excluded from real Brier/coverage). Nothing " +
        "in this bundle is published.",
      claims: state.claims, evidence: state.evidence,
      assessments: state.assessments,
      predictions: records.map(function (r) {
        return ledgerRecordToCorePrediction(r, claimById); }),
      resolutions: resolutionsToCore(resolutions, records),
      reviews: state.reviews,
      vault: { ceAssessments: vaultData, error: vaultError },
      ledger: { records: records, resolutions: resolutions },
      metrics: computeMetrics({ claims: state.claims, evidence: state.evidence,
        assessments: state.assessments, ledgerRecords: records,
        resolutions: resolutions, reviews: state.reviews,
        vaultClaims: vaultClaims, now: exportedAt })
    };
    bundle.integrity = { algorithm: "sha256",
      scope: "canonical JSON of all bundle sections except integrity",
      hash: bundleIntegrityHash(bundle) };
    return bundle;
  }
  function validateBundle(bundle, opts) {
    requireDeps();
    var errors = [], warnings = [];
    if (!isObj(bundle))
      return { ok: false, errors: ["bundle must be an object"], warnings: warnings };
    /* Required sections: a bundle missing a section is refused,
       never imported as a partial platform. Unknown sections are
       refused too (extra fields are not silently carried). */
    BUNDLE_SECTIONS.forEach(function (k) {
      if (!(k in bundle)) errors.push("bundle." + k + " section is required");
    });
    Object.keys(bundle).forEach(function (k) {
      if (BUNDLE_SECTIONS.indexOf(k) < 0)
        errors.push("bundle has unknown section " + JSON.stringify(k));
    });
    if (bundle.bundleVersion !== BUNDLE_VERSION)
      errors.push("bundle.bundleVersion must be " + BUNDLE_VERSION);
    if (bundle.publicationStatus !== "unpublished")
      errors.push("bundle.publicationStatus must be \"unpublished\"");
    if (typeof bundle.exportedAt !== "string" || isNaN(Date.parse(bundle.exportedAt)))
      errors.push("bundle.exportedAt must be a parseable date/time");
    ["claims", "evidence", "assessments", "predictions", "resolutions",
     "reviews"].forEach(function (k) {
      if (k in bundle && !Array.isArray(bundle[k]))
        errors.push("bundle." + k + " must be an array");
    });
    if (!isObj(bundle.vault))
      errors.push("bundle.vault section must be an object");
    else {
      Object.keys(bundle.vault).forEach(function (k) {
        if (["ceAssessments", "error"].indexOf(k) < 0)
          errors.push("bundle.vault has unknown field " + JSON.stringify(k));
      });
      if (bundle.vault.error)
        errors.push("bundle.vault carries an export error (" +
          bundle.vault.error + "); refusing a bundle with a missing vault");
      if (!isObj(bundle.vault.ceAssessments))
        errors.push("bundle.vault.ceAssessments is required");
    }
    if (!isObj(bundle.ledger))
      errors.push("bundle.ledger section must be an object");
    else {
      Object.keys(bundle.ledger).forEach(function (k) {
        if (["records", "resolutions"].indexOf(k) < 0)
          errors.push("bundle.ledger has unknown field " + JSON.stringify(k));
      });
      if (!Array.isArray(bundle.ledger.records))
        errors.push("bundle.ledger.records must be an array");
      if (!isObj(bundle.ledger.resolutions))
        errors.push("bundle.ledger.resolutions must be an object");
    }
    if (!isObj(bundle.metrics))
      errors.push("bundle.metrics section must be an object");
    /* Integrity hash over all sections. */
    if (!isObj(bundle.integrity) || bundle.integrity.algorithm !== "sha256" ||
        bundle.integrity.scope !==
          "canonical JSON of all bundle sections except integrity" ||
        Object.keys(bundle.integrity).sort().join(",") !==
          "algorithm,hash,scope" ||
        typeof bundle.integrity.hash !== "string" ||
        !/^[0-9a-f]{64}$/.test(bundle.integrity.hash))
      errors.push("bundle.integrity {algorithm:\"sha256\", scope, hash} is required");
    else {
      try {
        if (bundleIntegrityHash(bundle) !== bundle.integrity.hash)
          errors.push("bundle integrity hash mismatch: a section was " +
            "tampered with after export");
      } catch (e) {
        errors.push("bundle cannot be canonicalized for integrity check: " +
          e.message);
      }
    }
    var v = core().validateBundle(bundle, opts || {});
    errors = errors.concat(v.errors); warnings = warnings.concat(v.warnings);
    /* Global id uniqueness across record types. */
    var seenIds = {};
    ["claims", "evidence", "assessments", "predictions", "resolutions",
     "reviews"].forEach(function (k) {
      (Array.isArray(bundle[k]) ? bundle[k] : []).forEach(function (rec) {
        if (rec && rec.id) {
          if (seenIds[rec.id])
            errors.push("duplicate record id across bundle sections: " + rec.id);
          seenIds[rec.id] = k;
        }
      });
    });
    var claimById = {};
    (Array.isArray(bundle.claims) ? bundle.claims : []).forEach(function (c) {
      if (c && c.id) claimById[c.id] = c;
    });
    /* Every platform claim must still pass its domain adapter
       (domain, text/fields/resolution consistency, id binding,
       extra fields) even if the integrity hash was recomputed. */
    (Array.isArray(bundle.claims) ? bundle.claims : []).forEach(function (c) {
      if (!c) return;
      var adapter = adapters() && adapters().getAdapter(c.domain);
      if (!adapter) {
        errors.push("claim " + c.id + " has unknown domain " +
          JSON.stringify(c.domain) + " (no adapter; domain check refused)");
        return;
      }
      var av = adapter.validate(c, { now: bundle.exportedAt });
      av.errors.forEach(function (e) {
        errors.push("claim " + c.id + ": " + e); });
    });
    var evidenceById = {};
    (Array.isArray(bundle.evidence) ? bundle.evidence : []).forEach(function (e) {
      if (e && e.id) evidenceById[e.id] = e;
    });
    (Array.isArray(bundle.assessments) ? bundle.assessments : [])
      .forEach(function (a) {
        if (!a) return;
        (Array.isArray(a.evidenceIds) ? a.evidenceIds : []).forEach(function (id) {
          var e = evidenceById[id];
          if (!e) errors.push("assessment " + a.id +
            " references unknown evidence " + id);
          else if (e.claimId !== a.claimId)
            errors.push("assessment " + a.id + " evidence " + id +
              " belongs to claim " + e.claimId + ", not " + a.claimId);
        });
      });
    var records = isObj(bundle.ledger) && Array.isArray(bundle.ledger.records)
      ? bundle.ledger.records : null;
    var rawResolutions = isObj(bundle.ledger) &&
      isObj(bundle.ledger.resolutions) ? bundle.ledger.resolutions : null;
    if (records) {
      var lv = ledger().verifyLedger(records);
      if (!lv.ok) errors = errors.concat(lv.errors.map(function (e) {
        return "ledger: " + e; }));
      warnings = warnings.concat((lv.warnings || []).map(function (w) {
        return "ledger: " + w; }));
      /* Raw ledger <-> core prediction cross-check, field by field. */
      var corePreds = Array.isArray(bundle.predictions) ? bundle.predictions : [];
      var coreIds = corePreds.map(function (p) { return p && p.id; }).sort();
      var ledgerIds = records.map(function (r) { return r && r.id; }).sort();
      if (JSON.stringify(coreIds) !== JSON.stringify(ledgerIds))
        errors.push("bundle predictions do not match ledger record ids");
      corePreds.forEach(function (p) {
        if (!p) return;
        var rec = records.filter(function (r) { return r.id === p.id; })[0];
        if (!rec) return;
        var expected = ledgerRecordToCorePrediction(rec, claimById);
        ["proposition", "probability", "comparatorProbability", "lockedAt",
         "hash", "prevHash", "subject", "claimId"].forEach(function (k) {
          if (JSON.stringify(p[k] == null ? null : p[k]) !==
              JSON.stringify(expected[k] == null ? null : expected[k]))
            errors.push("prediction " + p.id + "." + k +
              " does not match its raw ledger record");
        });
        if (canonical(p.resolution || null) !== canonical(expected.resolution))
          errors.push("prediction " + p.id +
            ".resolution does not match its raw ledger record");
        if (recordSynthetic(p) !== ledgerRecordSynthetic(rec, claimById))
          errors.push("prediction " + p.id + " synthetic marking does not " +
            "match its raw ledger record (relabel refused)");
        if (rec.claimId && claimById[rec.claimId] &&
            recordSynthetic(claimById[rec.claimId]) !==
              ledgerRecordSynthetic(rec, claimById))
          errors.push("ledger record " + rec.id + " synthetic marking does " +
            "not match its claim " + rec.claimId);
        if (rec.published === true)
          errors.push("ledger record " + rec.id + " must never carry published:true");
        if (rec.claimId && claimById[rec.claimId]) {
          var claim = claimById[rec.claimId];
          if (rec.proposition !== claim.text)
            errors.push("ledger record " + rec.id +
              " proposition does not match its claim text");
          if (typeof rec.synthetic !== "boolean")
            errors.push("ledger record " + rec.id +
              " synthetic marking is missing (platform-locked records " +
              "must carry synthetic true/false in the ledger)");
          else if (rec.synthetic !== recordSynthetic(claim))
            errors.push("ledger record " + rec.id + ".synthetic does not " +
              "match its claim (relabel refused)");
          (Array.isArray(rec.evidence) ? rec.evidence : []).forEach(function (e, i) {
            if (!e || typeof e.synthetic !== "boolean")
              errors.push("ledger record " + rec.id + " evidence[" + i +
                "] synthetic marking is missing");
            else if (e.synthetic !== recordSynthetic(claim))
              errors.push("ledger record " + rec.id + " evidence[" + i +
                "] synthetic marking does not match its claim");
            if (e && e.published === true)
              errors.push("ledger record " + rec.id + " evidence[" + i +
                "] must never carry published:true");
          });
        }
      });
    }
    if (records && rawResolutions) {
      /* Raw resolutions <-> core resolutions cross-check. */
      var coreRes = Array.isArray(bundle.resolutions) ? bundle.resolutions : [];
      var expectedCore = resolutionsToCore(rawResolutions, records);
      var expectedById = {};
      expectedCore.forEach(function (r) { expectedById[r.id] = r; });
      var coreResIds = coreRes.map(function (r) { return r && r.id; }).sort();
      var expectedIds = expectedCore.map(function (r) { return r.id; }).sort();
      if (JSON.stringify(coreResIds) !== JSON.stringify(expectedIds))
        errors.push("bundle core resolutions do not match raw ledger resolutions");
      coreRes.forEach(function (r) {
        if (!r) return;
        var exp = expectedById[r.id];
        if (!exp) return;
        ["predictionId", "outcomeType", "outcome", "executedCheck",
         "checkSource", "resolvedAt", "ruleCitation", "recordHash"]
          .forEach(function (k) {
            if (JSON.stringify(r[k] == null ? null : r[k]) !==
                JSON.stringify(exp[k] == null ? null : exp[k]))
              errors.push("resolution " + r.id + "." + k +
                " does not match the raw ledger resolution");
          });
        if (recordSynthetic(r) !== recordSynthetic(exp))
          errors.push("resolution " + r.id + " synthetic marking does not " +
            "match its prediction");
      });
      Object.keys(rawResolutions).forEach(function (id) {
        if (!records.some(function (r) { return r.id === id; }))
          errors.push("raw resolution references unknown ledger record " + id);
      });
    }
    if (isObj(bundle.vault) && isObj(bundle.vault.ceAssessments)) {
      var sv = ceStore().validateStoreData(bundle.vault.ceAssessments);
      if (!sv.ok) errors = errors.concat(sv.errors.map(function (e) {
        return "vault: " + e; }));
      warnings = warnings.concat((sv.warnings || []).map(function (w) {
        return "vault: " + w; }));
      /* Core assessments must point at vault entries that exist. */
      var vaultHashes = {};
      var vaultClaimsData = bundle.vault.ceAssessments.claims || {};
      Object.keys(vaultClaimsData).forEach(function (claimId) {
        ((vaultClaimsData[claimId] || {}).history || []).forEach(function (entry) {
          vaultHashes[entry.hash] = claimId;
        });
      });
      (Array.isArray(bundle.assessments) ? bundle.assessments : [])
        .forEach(function (a) {
          if (a && a.vaultEntryHash && !vaultHashes[a.vaultEntryHash])
            errors.push("assessment " + a.id + " vaultEntryHash is not in " +
              "the bundle vault");
          else if (a && a.vaultEntryHash &&
              vaultHashes[a.vaultEntryHash] !== a.claimId)
            errors.push("assessment " + a.id + " vault entry belongs to " +
              "claim " + vaultHashes[a.vaultEntryHash] + ", not " + a.claimId);
        });
    }
    /* Review subjects must be inside the bundle (no dangling queue). */
    var assessmentIds = {};
    (Array.isArray(bundle.assessments) ? bundle.assessments : [])
      .forEach(function (a) { if (a && a.id) assessmentIds[a.id] = true; });
    (Array.isArray(bundle.reviews) ? bundle.reviews : []).forEach(function (r) {
      if (!r) return;
      if (r.publicationStatus !== "unpublished")
        errors.push("review " + r.id + " publicationStatus must stay unpublished");
      if (r.subjectType === "assessment" && !assessmentIds[r.subjectId])
        errors.push("review " + r.id + " subject assessment " + r.subjectId +
          " is not in this bundle");
      var subject = (Array.isArray(bundle.assessments) ? bundle.assessments : [])
        .filter(function (a) { return a.id === r.subjectId; })[0];
      if (subject && recordSynthetic(r) !== recordSynthetic(subject))
        errors.push("review " + r.id + " synthetic marking does not match " +
          "its subject assessment");
      if (subject && r.claimId && r.claimId !== subject.claimId)
        errors.push("review " + r.id + " claimId does not match its " +
          "subject assessment claimId");
    });
    /* Metrics recompute: the exported metrics must be exactly what
       the bundle contents produce at exportedAt. */
    if (isObj(bundle.metrics) && records && rawResolutions &&
        Array.isArray(bundle.claims)) {
      try {
        var recomputed = computeMetrics({
          claims: bundle.claims, evidence: bundle.evidence || [],
          assessments: bundle.assessments || [], ledgerRecords: records,
          resolutions: rawResolutions, reviews: bundle.reviews || [],
          vaultClaims: vaultClaimsFromData(
            isObj(bundle.vault) ? bundle.vault.ceAssessments : null),
          now: bundle.exportedAt });
        if (canonical(recomputed) !== canonical(bundle.metrics))
          errors.push("bundle metrics do not recompute from bundle contents " +
            "(metrics were tampered with or are stale)");
      } catch (e) {
        errors.push("bundle metrics recompute failed: " + e.message);
      }
    }
    return { ok: errors.length === 0, errors: errors, warnings: warnings };
  }
  function sameJson(a, b) {
    try { return canonical(a) === canonical(b); }
    catch (e) { return JSON.stringify(a) === JSON.stringify(b); }
  }
  /* Atomic import: every merge is planned and divergence-checked
     against the current stores BEFORE any write; writes then land
     key by key with CAS, and any failure rolls every touched key
     back to its pre-import raw value. No partial import survives. */
  function importBundle(storage, bundle, opts) {
    checkStorage(storage); requireDeps();
    var v = validateBundle(bundle, opts || {});
    if (!v.ok)
      fail("bundle import refused: " + v.errors.join("; "), "PLATFORM_IMPORT");
    var vaultKey = ceStore().KEY || "apexvoidx-ce-assessments-v1";
    var keys = [PLATFORM_KEY, LEDGER_KEY, RESOLUTIONS_KEY, vaultKey];
    var snapshot = {};
    keys.forEach(function (k) { snapshot[k] = readRaw(storage, k); });
    /* Preflight: parse current stores (corruption refuses here,
       before any write) and plan every merge. */
    var state = loadPlatformState(storage);
    var currentRecords = loadLedgerRecords(storage);
    var currentResolutions = loadResolutions(storage);
    ceStore().loadStore(storage); /* vault corruption refuses pre-write */
    var summary = { claims: 0, evidence: 0, assessments: 0, reviews: 0,
      ledgerRecords: 0, resolutions: 0, vault: null, published: false };
    var plannedState = clone(state);
    [["claims", bundle.claims], ["evidence", bundle.evidence],
     ["assessments", bundle.assessments], ["reviews", bundle.reviews]
    ].forEach(function (pair) {
      var key = pair[0];
      pair[1].forEach(function (rec) {
        var existing = plannedState[key].filter(function (r) {
          return r.id === rec.id; })[0];
        if (!existing) {
          plannedState[key].push(clone(rec)); summary[key]++;
        } else if (!sameJson(existing, rec))
          fail("bundle import refused: " + key + " id " + rec.id +
            " already exists with different content", "PLATFORM_IMPORT");
      });
    });
    var incoming = bundle.ledger.records;
    var shared = Math.min(currentRecords.length, incoming.length);
    for (var i = 0; i < shared; i++) {
      if (!sameJson(currentRecords[i], incoming[i]))
        fail("bundle import refused: ledger diverges at record " + (i + 1) +
          "; append-only merge cannot overwrite locked records",
          "PLATFORM_IMPORT");
    }
    var plannedRecords = incoming.length > currentRecords.length
      ? currentRecords.concat(clone(incoming.slice(currentRecords.length)))
      : currentRecords;
    summary.ledgerRecords = Math.max(0, incoming.length - currentRecords.length);
    var plannedResolutions = clone(currentResolutions);
    Object.keys(bundle.ledger.resolutions).forEach(function (id) {
      if (!(id in plannedResolutions)) {
        plannedResolutions[id] = clone(bundle.ledger.resolutions[id]);
        summary.resolutions++;
      } else if (!sameJson(plannedResolutions[id],
          bundle.ledger.resolutions[id]))
        fail("bundle import refused: resolution for " + id +
          " already exists with different content", "PLATFORM_IMPORT");
    });
    /* Write phase with rollback. Vault goes last (its own import is
       internally atomic); if it refuses, earlier keys roll back. */
    var written = [];
    function writePlanned(key, value) {
      var raw = JSON.stringify(value);
      if (snapshot[key] === raw) return;
      var result = casWrite(storage, key, snapshot[key], raw);
      if (!result.ok)
        fail("bundle import refused: write conflict on " + key +
          "; import rolled back, nothing partially imported",
          "PLATFORM_IMPORT");
      written.push(key);
    }
    try {
      writePlanned(PLATFORM_KEY, plannedState);
      writePlanned(LEDGER_KEY, plannedRecords);
      writePlanned(RESOLUTIONS_KEY, plannedResolutions);
      summary.vault = ceStore().importStore(storage,
        JSON.stringify(bundle.vault.ceAssessments));
      written.push(vaultKey);
    } catch (e) {
      var rollbackErrors = [];
      written.slice().reverse().forEach(function (k) {
        try {
          if (snapshot[k] == null) {
            if (typeof storage.removeItem === "function") storage.removeItem(k);
            else storage.setItem(k, "");
          } else storage.setItem(k, snapshot[k]);
        } catch (re) { rollbackErrors.push(k + ": " + re.message); }
      });
      if (rollbackErrors.length)
        fail("bundle import failed (" + e.message + ") and rollback was " +
          "incomplete for " + rollbackErrors.join(", "), "PLATFORM_IMPORT");
      throw e;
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
        }, "platform", {
          validate: function (parsed, raw) {
            assertPlatformShape(storage, parsed, raw);
          },
          corrupt: function (raw, detail) {
            platformCorruptError(storage, raw, detail);
          }
        });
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
        var origin = opts.origin ||
          (who.kind === "human" ? "human" : "agent");
        if (isObj(input) && input.domain != null &&
            String(input.domain).trim() !== domain)
          fail("claim intake refused: input domain " +
            JSON.stringify(input.domain) + " does not match adapter domain " +
            domain, "PLATFORM_INVALID");
        /* Validate the raw input first: extra fields / wrong types /
           inconsistent text are refused before normalization can
           silently drop them. */
        var iv = adapter.validate(input, { now: now(opts), origin: origin,
          actorId: who.id, actorKind: who.kind });
        if (!iv.ok)
          fail("claim intake refused: " + iv.errors.join("; "),
            "PLATFORM_INVALID");
        var claim = adapter.normalizeClaim(input, {
          now: now(opts), origin: origin,
          actorId: who.id, actorKind: who.kind });
        var v = adapter.validate(claim, { now: now(opts) });
        if (!v.ok)
          fail("claim intake refused: " + v.errors.join("; "), "PLATFORM_INVALID");
        var stored = claim;
        mutateState(function (state) {
          var existing = findClaim(state, claim.id);
          if (existing) {
            /* Identical re-intake is idempotent; a different claim
               under an existing id is a collision and is refused,
               never silently dropped or overwritten. Status may
               have advanced since intake, so compare content with
               status normalized to the incoming draft. */
            var comparable = clone(existing);
            comparable.status = claim.status;
            if (!sameJson(comparable, claim))
              fail("claim intake refused: claim id " + claim.id +
                " already exists with different content (id collision)",
                "PLATFORM_INVALID");
            stored = existing;
            return null;
          }
          state.claims.push(claim);
        });
        return { claim: stored, warnings: v.warnings,
          evidenceRequirements: adapter.evidenceRequirements(stored) };
      },
      addEvidence: function (claimId, evidence, actor, opts) {
        opts = isObj(opts) ? opts : {};
        var state = loadPlatformState(storage);
        var claim = findClaim(state, claimId);
        if (!claim)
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
        if (recordSynthetic(evidence) !== recordSynthetic(claim))
          fail("evidence refused: synthetic marking does not match its claim " +
            "(synthetic evidence cannot support a real claim, and real " +
            "evidence cannot be filed under a synthetic claim)",
            "PLATFORM_INVALID");
        mutateState(function (s) {
          ["claims", "assessments", "reviews"].forEach(function (k) {
            if (s[k].some(function (r) { return r.id === evidence.id; }))
              fail("evidence id " + evidence.id + " collides with an existing " +
                k + " record id", "PLATFORM_INVALID");
          });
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
        var synthetic = recordSynthetic(claim) ||
          evidence.some(recordSynthetic);
        var coreAssessment = core().makeRecord("assessment", {
          id: "asmt-" + claimId.replace(/^claim-/, "") + "-" + entry.seq,
          claimId: claimId, state: assessment.state,
          synthetic: synthetic ? true : undefined,
          probability: assessment.probability,
          headlineProbability: assessment.headlineProbability,
          interval: assessment.interval, abstain: assessment.abstain,
          abstainReasons: assessment.abstainReasons,
          independentRoots: assessment.independentRoots,
          engineVersion: assessment.version,
          evidenceIds: evidence.map(function (e) { return e.id; }),
          vaultEntryHash: entry.hash, vaultSeq: entry.seq,
          provenance: synthetic
            ? { origin: "synthetic-fixture", synthetic: true,
                actorId: who.id, actorKind: who.kind,
                source: "competitive-engine assessment via platform-flow " +
                  "(synthetic fixture claim/evidence; excluded from real metrics)" }
            : { origin: who.kind === "human" ? "human" : "agent",
                actorId: who.id, actorKind: who.kind,
                source: "competitive-engine assessment via platform-flow" },
          unknowns: (assessment.missingEvidence || []).concat(synthetic
            ? ["synthetic fixture assessment: not real-world evidence"] : [])
        }, { now: now(opts) });
        if (!synthetic) delete coreAssessment.synthetic;
        var cv = core().validateRecord(coreAssessment, { now: now(opts) });
        if (!cv.ok)
          fail("core assessment invalid: " + cv.errors.join("; "), "PLATFORM_INVALID");
        var review = core().makeRecord("review", {
          id: "review-" + coreAssessment.id,
          subjectId: coreAssessment.id, subjectType: "assessment",
          claimId: claimId, decision: "pending",
          synthetic: synthetic ? true : undefined,
          submittedBy: who, reviewer: null, decidedAt: null,
          rationale: null, publicationStatus: "unpublished",
          provenance: synthetic
            ? { origin: "synthetic-fixture", synthetic: true,
                actorKind: "system",
                source: "platform review queue (semi-automatic; synthetic fixture)" }
            : { origin: "system", actorKind: "system",
                source: "platform review queue (semi-automatic)" },
          unknowns: (assessment.abstain
            ? ["assessment abstains: " + assessment.abstainReasons.join("; ")] : [])
            .concat(synthetic
              ? ["synthetic fixture review: approval would not be real-world validation"]
              : [])
        }, { now: now(opts) });
        if (!synthetic) delete review.synthetic;
        mutateState(function (s) {
          var existingA = s.assessments.filter(function (a) {
            return a.id === coreAssessment.id; })[0];
          if (existingA && !sameJson(existingA, coreAssessment))
            fail("assessment id " + coreAssessment.id +
              " already exists with different content (id collision)",
              "PLATFORM_INVALID");
          if (!existingA) s.assessments.push(coreAssessment);
          var existingR = s.reviews.filter(function (r) {
            return r.id === review.id; })[0];
          if (existingR && !sameJson(existingR, review))
            fail("review id " + review.id +
              " already exists with different content (id collision)",
              "PLATFORM_INVALID");
          if (!existingR) s.reviews.push(review);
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
        if (!adapter)
          fail("lock refused: no domain adapter for claim domain " +
            claim.domain + " (domain check)", "PLATFORM_INVALID");
        /* Extra lock-spec fields are refused, never silently carried
           into the hashed ledger record. */
        Object.keys(spec).forEach(function (k) {
          if (["id", "subject", "probability", "comparatorProbability",
               "counterSearch", "notAlreadyResolved", "deadline", "timezone",
               "synthetic"].indexOf(k) < 0)
            fail("lock refused: unknown lock spec field " + JSON.stringify(k),
              "PLATFORM_INVALID");
        });
        var resolution = adapter.resolutionSource(claim, spec);
        /* Settler gate: named settler fields + period + future
           deadline are required before locking, not warnings. The
           claim as stored must also still validate (text/fields/
           resolution consistency, domain, id binding); a deadline
           supplied at lock time is checked against the adapter
           derivation with that deadline. */
        var claimForLock = clone(claim);
        claimForLock.resolution = resolution;
        var readiness = adapter.lockReadiness
          ? adapter.lockReadiness(claimForLock, { now: now(opts) })
          : adapter.validate(claimForLock, { now: now(opts) });
        if (!readiness.ok)
          fail("lock refused: " + readiness.errors.join("; "),
            "PLATFORM_INVALID");
        if (!resolution || !resolution.deadline)
          fail("lock refused: claim has no resolution deadline (not prediction-ready)",
            "PLATFORM_INVALID");
        var evidence = state.evidence.filter(function (e) {
          return e.claimId === claimId; });
        if (!evidence.length)
          fail("lock refused: at least one evidence passage with provenance is required",
            "PLATFORM_INVALID");
        evidence.forEach(function (e) {
          var ev = core().validateRecord(e, { now: now(opts) });
          if (!ev.ok)
            fail("lock refused: evidence " + e.id + " is invalid at lock " +
              "time: " + ev.errors.join("; "), "PLATFORM_INVALID");
          if (recordSynthetic(e) !== recordSynthetic(claim))
            fail("lock refused: evidence " + e.id + " synthetic marking " +
              "does not match its claim", "PLATFORM_INVALID");
        });
        /* Synthetic marking is preserved into the ledger subject and
           every evidence entry, and locking a synthetic claim as
           real (synthetic:false, or a real-looking subject that
           would hide the label) is refused outright. */
        var synthetic = recordSynthetic(claim);
        if (spec.synthetic != null && typeof spec.synthetic !== "boolean")
          fail("lock refused: spec.synthetic must be a boolean when present",
            "PLATFORM_INVALID");
        if (synthetic && spec.synthetic === false)
          fail("lock refused: synthetic fixture claim cannot be locked as " +
            "a real prediction (synthetic marking must be preserved)",
            "PLATFORM_INVALID");
        if (!synthetic && spec.synthetic === true)
          fail("lock refused: real claim cannot be locked as synthetic " +
            "(relabel refused)", "PLATFORM_INVALID");
        var subject = typeof spec.subject === "string" && spec.subject.trim()
          ? spec.subject.trim() : claim.domain;
        if (synthetic && !/^synthetic[-_]/i.test(subject))
          subject = ("synthetic-" + subject).slice(0, 41);
        if (!synthetic && /^synthetic[-_]/i.test(subject))
          fail("lock refused: real prediction subject cannot be labelled " +
            "synthetic (relabel refused)", "PLATFORM_INVALID");
        var roots = [];
        evidence.forEach(function (e) {
          var rootId = (e.provenance && (e.provenance.rootId || e.provenance.source)) || e.id;
          if (roots.indexOf(rootId) < 0) roots.push(rootId);
        });
        var locked = null;
        updateJson(storage, LEDGER_KEY, [], function (records) {
          var ids = records.map(function (r) { return r.id; });
          var id = spec.id || ("pred-" + claim.domain + "-" + (records.length + 1));
          if (spec.id && ids.indexOf(id) >= 0)
            fail("lock refused: prediction id " + id +
              " already exists (id collision)", "PLATFORM_INVALID");
          var n = records.length + 1;
          while (ids.indexOf(id) >= 0) { n++; id = "pred-" + claim.domain + "-" + n; }
          var draft = {
            id: id, proposition: claim.text,
            resolutionTest: resolution.test,
            sourceOfTruth: resolution.sourceOfTruth,
            deadline: resolution.deadline, timezone: resolution.timezone || "UTC",
            tieRule: resolution.tieRule, voidRule: resolution.voidRule,
            subject: subject,
            synthetic: synthetic,
            syntheticLabel: synthetic
              ? "synthetic/hypothetical fixture prediction — not a " +
                "real-world prediction; excluded from real metrics"
              : null,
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
                synthetic: recordSynthetic(e),
                provenanceOrigin: p.origin || null,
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
        var claimById = {};
        claimById[claim.id] = claim;
        return { prediction: ledgerRecordToCorePrediction(locked, claimById),
          ledgerRecord: locked, synthetic: synthetic };
      },
      decideReview: function (reviewId, decisionSpec, opts) {
        opts = isObj(opts) ? opts : {};
        decisionSpec = isObj(decisionSpec) ? decisionSpec : {};
        /* A decision must be a decision: "pending" (re-deciding to
           pending), unknown decisions and extra fields are refused
           before any state is touched. Reviewer identity is
           normalized (trim/case) by core validation, so the
           submitter cannot reappear as a "different" reviewer. */
        Object.keys(decisionSpec).forEach(function (k) {
          if (["decision", "reviewer", "rationale"].indexOf(k) < 0)
            fail("review decision refused: unknown field " + JSON.stringify(k),
              "PLATFORM_INVALID");
        });
        var decision = typeof decisionSpec.decision === "string"
          ? decisionSpec.decision.trim().toLowerCase() : "";
        if (["approved", "rejected", "request-evidence"].indexOf(decision) < 0)
          fail("review decision refused: decision must be approved, " +
            "rejected or request-evidence (pending is not a decision; " +
            "a review cannot be re-decided to pending)",
            "PLATFORM_INVALID");
        if (isObj(decisionSpec.reviewer))
          Object.keys(decisionSpec.reviewer).forEach(function (k) {
            if (["id", "kind"].indexOf(k) < 0)
              fail("review decision refused: unknown reviewer field " +
                JSON.stringify(k), "PLATFORM_INVALID");
          });
        var reviewer = isObj(decisionSpec.reviewer)
          ? { id: typeof decisionSpec.reviewer.id === "string"
                ? decisionSpec.reviewer.id.trim().replace(/\s+/g, " ") : "",
              kind: typeof decisionSpec.reviewer.kind === "string"
                ? decisionSpec.reviewer.kind.trim().toLowerCase() : "" }
          : null;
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
          next.decision = decision;
          next.reviewer = reviewer;
          next.decidedAt = now(opts);
          next.rationale = typeof decisionSpec.rationale === "string"
            ? decisionSpec.rationale.trim() : null;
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
    PLATFORM_KEY: PLATFORM_KEY, CORRUPT_KEY: PLATFORM_CORRUPT_KEY,
    LEDGER_KEY: LEDGER_KEY,
    RESOLUTIONS_KEY: RESOLUTIONS_KEY, RECORDED_COHORT: clone(RECORDED_COHORT),
    createPlatform: createPlatform, computeMetrics: computeMetrics,
    buildBundle: buildBundle, validateBundle: validateBundle,
    bundleIntegrityHash: bundleIntegrityHash,
    ledgerRecordSynthetic: ledgerRecordSynthetic,
    importBundle: importBundle,
    loadPlatformState: loadPlatformState,
    loadLedgerRecords: loadLedgerRecords, loadResolutions: loadResolutions,
    ledgerRecordToCorePrediction: ledgerRecordToCorePrediction };
  root.ApexPlatformFlow = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
