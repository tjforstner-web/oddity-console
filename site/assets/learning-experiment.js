/* ApexVoidX pre-registered learning experiment harness (Gate B,
   B1 + B9 persistent store). Mechanism only: this module registers an
   experiment BEFORE results exist, seals the held-out case set by
   hash, refuses leakage, and computes a retain-unverified/reject
   decision
   against the fixed AND sham comparators under the pre-registered
   success bar. B9 adds a persistent pre-registration store:
   harness.serialize() returns the whole registry (registrations,
   recorded results, decisions, invalidations) as one canonical JSON
   string sealed by an integrity hash, and a fresh harness restores
   it via createHarness({serialized}) or harness.deserialize(...)
   into an empty harness. Loading is all-or-nothing and re-validates
   every registration hash, seal, effective bar, results hash and
   decision from scratch, so a tampered or post-hoc-edited store is
   refused whole rather than partially trusted, results-once and
   invalidations survive reload, and synthetic results still cannot
   verify after reload. One exact exception: a decision persisted
   in the pre-demotion legacy shape (retain/verified-improvement)
   that recomputes exactly under the legacy wording loads demoted
   to the current unverified wording, with registration and
   results preserved — no owner-data migration, loading writes
   nothing. This module does not run any candidate,
   label any case, publish anything, or claim that learning
   improved. Correctness rows and the dataKind declaration are
   caller-asserted supplied labels: this harness has no
   independently checkable provenance for them, so NO path here
   emits a verified improvement verdict. The strongest status is
   "caller-asserted-bar-met-unverified": supplied labels declared
   real (non-synthetic), recorded once for a previously registered
   experiment, covering exactly the sealed held-out set, beat both
   comparators by the effective pre-registered margin.
   verifiedImprovement is therefore always false in this module;
   earning a verified verdict requires provenance this harness
   cannot check (independent labels / resolvable artefacts) and is
   out of scope here. Synthetic or mixed results are labelled as
   such and can never yield even the caller-asserted status,
   however large the margin.

   Honesty limits (by construction, not fine print):
   - Registration-before-results is enforced inside one harness and
     across reloads of its serialized store (results for an
     unregistered id, a second results recording, and
     re-registration of an id under a changed bar are all refused,
     before and after reload). It is not a trusted timestamp: a
     caller who registers after secretly peeking at outcomes, or who
     starts a fresh harness and re-registers from scratch, is
     outside what this mechanism can detect.
   - The integrity hash is unkeyed. It detects any edit that is not
     accompanied by recomputing every affected hash while keeping
     all cross-checks (registration hash, seals, effective bar,
     results hash, recomputed decision) mutually consistent. A
     fully consistent rewrite of the whole store, deleting the
     store, or rolling back to an earlier snapshot (e.g. the
     pre-results bytes, then recording different results) cannot be
     detected by this module alone: that needs an external anchor,
     such as recording the registration/integrity hash somewhere
     auditable and append-only before results exist. Anchoring and
     actually persisting the serialized string are the caller's
     job; this module touches no storage itself.
     verifyRegistration likewise only proves a record is internally
     consistent with its hash, not when it was made.
   - Case ids are caller-asserted. Leakage refusal compares ids (by
     hash); renamed copies of the same underlying case under fresh ids
     are not detected here (ACI's content-hash exclusion is the layer
     for that). Declaring training/burned ids honestly is required.
   - Correctness booleans and dataKind are caller-asserted; this
     harness checks their shape and coverage, not their truth, and
     caps every verdict at unverified for exactly that reason.
     Hand-typed rows plus dataKind:"real" can meet the numeric bar
     on supplied labels; they cannot mint verified improvement.
   No storage access, no DOM, no network, no scoring-formula change. */
(function (root) {
  "use strict";
  var ce = (typeof module !== "undefined" && module.exports)
    ? require("./competitive-engine.js") : root.ApexCompetitiveEngine;
  function sha(s) {
    if (!ce || !ce.sha256Hex)
      throw new Error("competitive-engine sha256 unavailable");
    return ce.sha256Hex(s);
  }
  var VERSION = "learning-experiment-v1";
  var DATA_KINDS = ["real", "synthetic", "mixed"];
  var SPEC_KEYS = ["id", "hypothesis", "candidateId", "frozenBaselineId",
    "comparators", "heldOutCaseIds", "trainingCaseIds", "burnedCaseIds",
    "successBar", "multiplicity", "dataKind"];
  var RESULT_KEYS = ["dataKind", "cases", "trainingCaseIds", "burnedCaseIds"];
  var CASE_KEYS = ["caseId", "candidateCorrect", "fixedCorrect",
    "shamCorrect", "synthetic"];
  var MAX_CASES = 10000;
  var STORE_KIND = "apexvoidx-learning-experiment-store";
  var MAX_STORE_ENTRIES = 10000;
  var MAX_SERIALIZED_CHARS = 32 * 1024 * 1024;

  function isPlainObject(x) {
    return !!x && typeof x === "object" && !Array.isArray(x);
  }
  function fail(message) { throw new Error(message); }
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
          "' (refused: fields outside the pre-registration schema " +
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
  function isCanonicalIso(v) {
    return typeof v === "string" && isFinite(Date.parse(v)) &&
      new Date(Date.parse(v)).toISOString() === v;
  }
  function slug(v, what) {
    if (typeof v !== "string" ||
        !/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/.test(v))
      fail(what + " must be a stable slug");
    return v;
  }
  function substantive(v, what, min) {
    if (typeof v !== "string" || v.trim().length < min || v.length > 2000)
      fail(what + " must be a substantive string (" + min + "-2000 chars)");
    return v.trim();
  }
  /* Case ids are sealed by hash: the registration record retains only
     hashes and counts, never the plaintext held-out/training/burned
     ids, so a persisted record does not itself disclose the set. */
  function caseIdHash(caseId) {
    return sha(VERSION + ":case:" + caseId);
  }
  function sealCaseIds(ids, what, allowEmpty) {
    if (!Array.isArray(ids) || ids.length > MAX_CASES ||
        (!allowEmpty && ids.length === 0))
      fail(what + " must be a list of " +
        (allowEmpty ? "0" : "1") + "-" + MAX_CASES + " case ids");
    var seen = new Set(), hashes = [];
    ids.forEach(function (id) {
      if (typeof id !== "string" || !id || id.length > 200 ||
          ["__proto__", "constructor", "prototype"].indexOf(id) !== -1)
        fail(what + " contains a malformed case id");
      if (seen.has(id)) fail(what + " contains duplicate case id '" + id + "'");
      seen.add(id);
      hashes.push(caseIdHash(id));
    });
    hashes.sort();
    return { count: ids.length, caseIdHashes: hashes,
      seal: sha(VERSION + ":seal:" + canonical(hashes)) };
  }
  function overlapCount(aHashes, bHashes) {
    var b = new Set(bHashes), n = 0;
    aHashes.forEach(function (h) { if (b.has(h)) n += 1; });
    return n;
  }
  /* Multiplicity adjustment mirrors ACI evaluateStrategy: each
     doubling of candidates tested on the same holdout raises the
     required margin by one case, and each prior attempt raises it by
     one more, so repeated retests cannot pass by luck alone. The
     adjustment is computed from pre-registered counts at registration
     time and frozen into the record; it cannot be lowered later. */
  function effectiveBar(successBar, multiplicity) {
    var adjustment = Math.floor(Math.log2(multiplicity.candidatesTested)) +
      multiplicity.priorAttempts;
    return {
      metric: successBar.metric,
      minCases: successBar.minCases,
      minMarginVsFixed: successBar.minMarginVsFixed + adjustment,
      minMarginVsSham: successBar.minMarginVsSham + adjustment,
      multiplicityAdjustmentCases: adjustment
    };
  }
  function validateComparator(c, what, extraKeys) {
    if (!isPlainObject(c)) fail(what + " comparator must be an object");
    checkKeys(c, ["id", "description"].concat(extraKeys || []),
      what + " comparator");
    var out = { id: slug(c.id, what + " comparator id"),
      description: substantive(c.description, what + " comparator description", 10) };
    (extraKeys || []).forEach(function (k) {
      out[k] = substantive(c[k], what + " comparator " + k, 10);
    });
    return out;
  }

  /* Validate a registration spec and build the sealed record. Pure
     apart from the supplied timestamp; the harness assigns the
     timestamp from its own clock so a caller cannot backdate a
     registration inside this mechanism. */
  function buildRegistration(spec, registeredAt) {
    if (!isPlainObject(spec)) fail("experiment spec must be an object");
    checkKeys(spec, SPEC_KEYS, "experiment spec");
    var id = slug(spec.id, "experiment id");
    var hypothesis = substantive(spec.hypothesis, "hypothesis", 20);
    var candidateId = slug(spec.candidateId, "candidateId");
    var frozenBaselineId = slug(spec.frozenBaselineId, "frozenBaselineId");
    if (candidateId === frozenBaselineId)
      fail("candidateId must differ from the frozen baseline it is tested against");
    if (!isPlainObject(spec.comparators))
      fail("comparators must name both a fixed and a sham comparator");
    checkKeys(spec.comparators, ["fixed", "sham"], "comparators");
    var fixed = validateComparator(spec.comparators.fixed, "fixed");
    var sham = validateComparator(spec.comparators.sham, "sham", ["method"]);
    if (sham.id === fixed.id || sham.id === candidateId ||
        sham.id === frozenBaselineId)
      fail("sham comparator must be distinct from candidate, frozen baseline and fixed comparator");
    if (fixed.id === candidateId)
      fail("fixed comparator must differ from the candidate");
    /* The fixed comparator may BE the frozen baseline (the usual
       design); any other fixed id must still be declared, not assumed. */
    if (!isPlainObject(spec.successBar)) fail("successBar must be an object");
    checkKeys(spec.successBar,
      ["metric", "minCases", "minMarginVsFixed", "minMarginVsSham"],
      "successBar");
    if (spec.successBar.metric !== "correct-cases")
      fail("successBar.metric must be 'correct-cases' (the only metric " +
        "this harness computes; other metrics are refused, not reinterpreted)");
    ["minCases", "minMarginVsFixed", "minMarginVsSham"].forEach(function (k) {
      if (!Number.isInteger(spec.successBar[k]) || spec.successBar[k] < 1)
        fail("successBar." + k + " must be an integer >= 1 " +
          "(a zero margin would retain a candidate that merely ties)");
    });
    var successBar = { metric: "correct-cases",
      minCases: spec.successBar.minCases,
      minMarginVsFixed: spec.successBar.minMarginVsFixed,
      minMarginVsSham: spec.successBar.minMarginVsSham };
    if (!isPlainObject(spec.multiplicity))
      fail("multiplicity must be an object with a note and counts");
    checkKeys(spec.multiplicity,
      ["note", "candidatesTested", "priorAttempts"], "multiplicity");
    var multiplicity = {
      note: substantive(spec.multiplicity.note, "multiplicity note", 10),
      candidatesTested: spec.multiplicity.candidatesTested,
      priorAttempts: spec.multiplicity.priorAttempts
    };
    if (!Number.isInteger(multiplicity.candidatesTested) ||
        multiplicity.candidatesTested < 1)
      fail("multiplicity.candidatesTested must be an integer >= 1");
    if (!Number.isInteger(multiplicity.priorAttempts) ||
        multiplicity.priorAttempts < 0)
      fail("multiplicity.priorAttempts must be an integer >= 0");
    if (DATA_KINDS.indexOf(spec.dataKind) === -1)
      fail("dataKind must be declared as 'real', 'synthetic' or 'mixed' " +
        "at registration, before results");
    var heldOut = sealCaseIds(spec.heldOutCaseIds, "heldOutCaseIds", false);
    /* Training/burned sets must be declared explicitly (possibly
       empty): silence about what the candidate trained on, or which
       cases are already burned, is not accepted as "none". */
    var training = sealCaseIds(spec.trainingCaseIds, "trainingCaseIds", true);
    var burned = sealCaseIds(spec.burnedCaseIds, "burnedCaseIds", true);
    var leakTrain = overlapCount(training.caseIdHashes, heldOut.caseIdHashes);
    var leakBurned = overlapCount(burned.caseIdHashes, heldOut.caseIdHashes);
    if (leakTrain || leakBurned)
      fail("leakage refused: " + leakTrain + " training and " + leakBurned +
        " burned case id(s) overlap the held-out set; held-out cases " +
        "must be untouched by training and prior testing");
    if (heldOut.count < successBar.minCases)
      fail("held-out set (" + heldOut.count + ") is smaller than " +
        "successBar.minCases (" + successBar.minCases +
        "): the bar would be unreachable, so registration is refused " +
        "rather than recorded as a foregone rejection");
    var record = {
      kind: "apexvoidx-learning-experiment",
      version: VERSION,
      id: id,
      hypothesis: hypothesis,
      candidateId: candidateId,
      frozenBaselineId: frozenBaselineId,
      comparators: { fixed: fixed, sham: sham },
      heldOut: heldOut,
      training: training,
      burned: burned,
      successBar: successBar,
      multiplicity: multiplicity,
      effectiveBar: effectiveBar(successBar, multiplicity),
      dataKind: spec.dataKind,
      registeredAt: registeredAt,
      status: "registered"
    };
    record.registrationHash = sha(VERSION + ":registration:" +
      canonical(record));
    return record;
  }
  function verifyRegistration(record) {
    if (!isPlainObject(record) || record.kind !== "apexvoidx-learning-experiment" ||
        record.version !== VERSION ||
        typeof record.registrationHash !== "string") return false;
    var copy = clone(record), hash = copy.registrationHash;
    delete copy.registrationHash;
    try {
      return sha(VERSION + ":registration:" + canonical(copy)) === hash;
    } catch (e) { return false; }
  }

  /* Effective kind is the most synthetic of what was registered,
     what was declared at recording, and what the per-case flags
     show: any synthetic contamination labels the whole result,
     and a declaration can only downgrade, never upgrade. Shared by
     recording and by load-time re-validation so the two cannot
     drift apart. */
  function computeEffectiveKind(registeredKind, declaredKind,
      syntheticCases, n) {
    return (registeredKind === "synthetic" || declaredKind === "synthetic" ||
        syntheticCases === n) ? "synthetic"
      : (registeredKind === "mixed" || declaredKind === "mixed" ||
         syntheticCases > 0) ? "mixed"
      : "real";
  }
  /* The decision is a pure function of the sealed registration and
     the recorded rows. Recording uses it to decide; loading uses it
     to recompute and compare, so a stored decision that was edited
     after the fact (flipped verdict, synthetic relabelled verified,
     margins restated) is refused even if its hashes were recomputed
     to match the edited bytes.
     Legacy compatibility (Step 1 recon B): decisions persisted
     before the verdict-honesty demotion carry the old shape —
     decision "retain"/"reject", status "verified-improvement"
     when the bar was met on real-labelled rows,
     verifiedImprovement possibly true, no evidenceClass/
     provenance/suppliedLabels/evidenceLabel fields, old reasons
     and rule wording. Loading recognises that shape ONLY by exact
     recomputation (computeLegacyDecision below, never used to
     record) and demotes it in memory to the current unverified
     wording, preserving registration, results, margins and every
     other field. Anything merely resembling legacy — a flipped
     field, verifiedImprovement true where the legacy arithmetic
     would not have produced it, an extra/missing field — is still
     refused whole. Loading writes nothing and migrates no owner
     data; serialize() thereafter emits the current shape because
     the in-memory decision is the demoted one. */
  function computeDecision(reg, rows, effectiveKind, recordedAt, resultsHash) {
    return computeDecisionShape(reg, rows, effectiveKind, recordedAt,
      resultsHash, false);
  }
  function computeLegacyDecision(reg, rows, effectiveKind, recordedAt,
      resultsHash) {
    return computeDecisionShape(reg, rows, effectiveKind, recordedAt,
      resultsHash, true);
  }
  function computeDecisionShape(reg, rows, effectiveKind, recordedAt,
      resultsHash, legacy) {
    var bar = reg.effectiveBar;
    var candidate = 0, fixedHits = 0, shamHits = 0;
    rows.forEach(function (r) {
      if (r.candidateCorrect) candidate += 1;
      if (r.fixedCorrect) fixedHits += 1;
      if (r.shamCorrect) shamHits += 1;
    });
    var n = rows.length;
    var marginVsFixed = candidate - fixedHits;
    var marginVsSham = candidate - shamHits;
    var barMet = n >= bar.minCases &&
      marginVsFixed >= bar.minMarginVsFixed &&
      marginVsSham >= bar.minMarginVsSham;
    /* Verdict honesty cap: rows and dataKind are caller-asserted
       supplied labels with no independently checkable provenance
       in this harness, so a met bar is never verified improvement
       here. Arithmetic, gates and multiplicity are unchanged.
       The legacy shape reproduces the pre-demotion wording exactly
       and exists only so load can recognise-and-demote it. */
    var callerAssertedBarMet = barMet && effectiveKind === "real";
    var verified = legacy ? callerAssertedBarMet : false;
    var reasons = [];
    if (n < bar.minCases)
      reasons.push("n=" + n + " below pre-registered minCases " + bar.minCases);
    if (marginVsFixed < bar.minMarginVsFixed)
      reasons.push("margin vs fixed " + marginVsFixed +
        " below required " + bar.minMarginVsFixed);
    if (marginVsSham < bar.minMarginVsSham)
      reasons.push("margin vs sham " + marginVsSham +
        " below required " + bar.minMarginVsSham);
    if (!legacy && callerAssertedBarMet)
      reasons.push("supplied correctness labels and caller-asserted " +
        "dataKind 'real' met the numeric bar; no independently " +
        "checkable provenance, so improvement is unverified");
    else if (barMet && !callerAssertedBarMet)
      reasons.push(effectiveKind + " results met the numeric bar but " +
        "synthetic/mixed data cannot yield verified improvement");
    var decision = {
      experimentId: reg.id,
      registrationHash: reg.registrationHash,
      decidedAt: recordedAt,
      decision: callerAssertedBarMet
        ? (legacy ? "retain" : "retain-unverified-supplied-labels")
        : "reject",
      status: callerAssertedBarMet
        ? (legacy ? "verified-improvement"
          : "caller-asserted-bar-met-unverified")
        : barMet ? effectiveKind + "-bar-met-not-verified"
        : "not-verified",
      verifiedImprovement: verified
    };
    if (!legacy) {
      decision.evidenceClass = "caller-asserted";
      decision.provenance = "unverified";
      decision.suppliedLabels = true;
      decision.evidenceLabel = effectiveKind === "real"
        ? "CALLER-ASSERTED RESULTS — correctness and dataKind " +
          "supplied by caller; improvement unverified"
        : effectiveKind.toUpperCase() +
          " RESULTS — mechanism exercise only, not evidence of " +
          "learning improvement";
    }
    decision.barMet = barMet;
    decision.dataKind = effectiveKind;
    decision.syntheticLabel = effectiveKind === "real" ? null
      : effectiveKind.toUpperCase() +
        " RESULTS — mechanism exercise only, not evidence of learning improvement";
    decision.n = n;
    decision.candidateCorrect = candidate;
    decision.fixedCorrect = fixedHits;
    decision.shamCorrect = shamHits;
    decision.marginVsFixed = marginVsFixed;
    decision.marginVsSham = marginVsSham;
    decision.effectiveBar = clone(bar);
    decision.reasons = reasons;
    decision.rule = legacy
      ? "retain only if real results on exactly the sealed " +
        "held-out set (n>=" + bar.minCases + ") beat fixed by >=" +
        bar.minMarginVsFixed + " and sham by >=" + bar.minMarginVsSham +
        " correct case(s) (pre-registered margins plus multiplicity " +
        "adjustment " + bar.multiplicityAdjustmentCases + ")"
      : "retain-unverified-supplied-labels only if caller-" +
        "asserted real results on exactly the sealed " +
        "held-out set (n>=" + bar.minCases + ") beat fixed by >=" +
        bar.minMarginVsFixed + " and sham by >=" + bar.minMarginVsSham +
        " correct case(s) (pre-registered margins plus multiplicity " +
        "adjustment " + bar.multiplicityAdjustmentCases + ")";
    decision.resultsHash = resultsHash;
    return decision;
  }

  /* ---- Persistent store (B9) ----
     Envelope: {kind, version, entries, integrityHash}, serialized as
     canonical JSON so identical registry state serializes to
     identical bytes. Each entry mirrors the in-memory record
     {registration, results, decision, invalidated}; results rows
     carry case-id hashes only, so the persisted bytes disclose no
     plaintext case ids, exactly like the registration record. */
  var REGISTRATION_KEYS = ["kind", "version", "id", "hypothesis",
    "candidateId", "frozenBaselineId", "comparators", "heldOut",
    "training", "burned", "successBar", "multiplicity",
    "effectiveBar", "dataKind", "registeredAt", "status",
    "registrationHash"];
  function validateSealedSet(set, what, allowEmpty) {
    exactKeys(set, ["count", "caseIdHashes", "seal"], what);
    if (!Number.isInteger(set.count) || set.count > MAX_CASES ||
        (!allowEmpty && set.count === 0) || set.count < 0)
      fail(what + ".count is out of range");
    if (!Array.isArray(set.caseIdHashes) ||
        set.caseIdHashes.length !== set.count)
      fail(what + ".caseIdHashes does not match its count");
    set.caseIdHashes.forEach(function (h, i) {
      if (!isHex64(h)) fail(what + ".caseIdHashes[" + i + "] is malformed");
      if (i > 0 && !(set.caseIdHashes[i - 1] < h))
        fail(what + ".caseIdHashes is not strictly sorted/unique");
    });
    if (set.seal !== sha(VERSION + ":seal:" + canonical(set.caseIdHashes)))
      fail(what + " seal mismatch (sealed case set was edited)");
  }
  /* Re-validate a loaded registration against every invariant
     buildRegistration enforces, not just its hash: an editor who
     recomputes the registration hash after lowering the effective
     bar below successBar+multiplicity, introducing leakage, or
     breaking comparator distinctness is still refused here. */
  function validateRegistrationRecord(record) {
    exactKeys(record, REGISTRATION_KEYS, "persisted registration");
    if (record.kind !== "apexvoidx-learning-experiment" ||
        record.version !== VERSION || record.status !== "registered")
      fail("persisted registration has wrong kind/version/status");
    if (!verifyRegistration(record))
      fail("registration hash mismatch for experiment '" + record.id +
        "' (tampered or post-hoc-edited registration refused)");
    slug(record.id, "experiment id");
    if (substantive(record.hypothesis, "hypothesis", 20) !== record.hypothesis)
      fail("persisted hypothesis is not in registered (trimmed) form");
    slug(record.candidateId, "candidateId");
    slug(record.frozenBaselineId, "frozenBaselineId");
    if (record.candidateId === record.frozenBaselineId)
      fail("candidateId must differ from the frozen baseline");
    exactKeys(record.comparators, ["fixed", "sham"], "comparators");
    var fixed = validateComparator(record.comparators.fixed, "fixed");
    var sham = validateComparator(record.comparators.sham, "sham", ["method"]);
    if (canonical(fixed) !== canonical(record.comparators.fixed) ||
        canonical(sham) !== canonical(record.comparators.sham))
      fail("persisted comparators are not in registered (trimmed) form");
    if (sham.id === fixed.id || sham.id === record.candidateId ||
        sham.id === record.frozenBaselineId || fixed.id === record.candidateId)
      fail("persisted comparators are not distinct as registered");
    exactKeys(record.successBar,
      ["metric", "minCases", "minMarginVsFixed", "minMarginVsSham"],
      "successBar");
    if (record.successBar.metric !== "correct-cases")
      fail("successBar.metric must be 'correct-cases'");
    ["minCases", "minMarginVsFixed", "minMarginVsSham"].forEach(function (k) {
      if (!Number.isInteger(record.successBar[k]) || record.successBar[k] < 1)
        fail("successBar." + k + " must be an integer >= 1");
    });
    exactKeys(record.multiplicity,
      ["note", "candidatesTested", "priorAttempts"], "multiplicity");
    if (substantive(record.multiplicity.note, "multiplicity note", 10) !==
        record.multiplicity.note)
      fail("persisted multiplicity note is not in registered (trimmed) form");
    if (!Number.isInteger(record.multiplicity.candidatesTested) ||
        record.multiplicity.candidatesTested < 1 ||
        !Number.isInteger(record.multiplicity.priorAttempts) ||
        record.multiplicity.priorAttempts < 0)
      fail("persisted multiplicity counts are out of range");
    if (canonical(record.effectiveBar) !== canonical(
        effectiveBar(record.successBar, record.multiplicity)))
      fail("effectiveBar does not match successBar + multiplicity " +
        "for experiment '" + record.id +
        "' (post-hoc bar edit refused)");
    if (DATA_KINDS.indexOf(record.dataKind) === -1)
      fail("persisted dataKind is not real/synthetic/mixed");
    if (!isCanonicalIso(record.registeredAt))
      fail("persisted registeredAt is not a canonical timestamp");
    validateSealedSet(record.heldOut, "heldOut", false);
    validateSealedSet(record.training, "training", true);
    validateSealedSet(record.burned, "burned", true);
    if (overlapCount(record.training.caseIdHashes,
          record.heldOut.caseIdHashes) ||
        overlapCount(record.burned.caseIdHashes,
          record.heldOut.caseIdHashes))
      fail("persisted registration leaks training/burned cases into " +
        "the held-out set (refused)");
    if (record.heldOut.count < record.successBar.minCases)
      fail("persisted held-out set is smaller than successBar.minCases");
    return record;
  }
  function validateEntry(entry) {
    exactKeys(entry, ["registration", "results", "decision", "invalidated"],
      "persisted entry");
    var reg = validateRegistrationRecord(entry.registration);
    if (entry.invalidated !== null &&
        (typeof entry.invalidated !== "string" ||
         !entry.invalidated || entry.invalidated.length > 2000))
      fail("persisted invalidated reason is malformed");
    if (entry.invalidated && (entry.results || entry.decision))
      fail("experiment '" + reg.id + "' is both invalidated and decided " +
        "(state this harness never produces; refused)");
    if (!!entry.results !== !!entry.decision)
      fail("experiment '" + reg.id + "' has results without a decision " +
        "or a decision without results (partial edit refused)");
    if (entry.results) {
      var results = entry.results;
      exactKeys(results, ["recordedAt", "dataKind", "effectiveDataKind",
        "syntheticCases", "cases", "resultsHash"], "persisted results");
      if (!isCanonicalIso(results.recordedAt) ||
          Date.parse(results.recordedAt) < Date.parse(reg.registeredAt))
        fail("persisted results predate their registration");
      if (DATA_KINDS.indexOf(results.dataKind) === -1)
        fail("persisted results.dataKind is not real/synthetic/mixed");
      if (reg.dataKind !== "real" && results.dataKind === "real")
        fail("persisted results upgrade dataKind from '" + reg.dataKind +
          "' to 'real' (that state invalidates; it is never stored)");
      if (!Array.isArray(results.cases) ||
          results.cases.length !== reg.heldOut.count)
        fail("persisted results do not cover exactly the sealed " +
          "held-out set");
      var sealed = new Set(reg.heldOut.caseIdHashes);
      var syntheticCases = 0;
      results.cases.forEach(function (row, i) {
        exactKeys(row, ["caseIdHash", "candidateCorrect", "fixedCorrect",
          "shamCorrect", "synthetic"], "persisted results.cases[" + i + "]");
        if (!isHex64(row.caseIdHash) || !sealed.has(row.caseIdHash))
          fail("persisted result case is outside the sealed held-out set");
        if (i > 0 && !(results.cases[i - 1].caseIdHash < row.caseIdHash))
          fail("persisted result cases are not strictly sorted/unique");
        ["candidateCorrect", "fixedCorrect", "shamCorrect", "synthetic"]
          .forEach(function (k) {
            if (typeof row[k] !== "boolean")
              fail("persisted results.cases[" + i + "]." + k +
                " must be boolean");
          });
        if (row.synthetic) syntheticCases += 1;
      });
      if (results.syntheticCases !== syntheticCases)
        fail("persisted syntheticCases count does not match its rows");
      var effectiveKind = computeEffectiveKind(reg.dataKind,
        results.dataKind, syntheticCases, results.cases.length);
      if (results.effectiveDataKind !== effectiveKind)
        fail("persisted effectiveDataKind '" + results.effectiveDataKind +
          "' does not match recomputed '" + effectiveKind +
          "' (synthetic relabelling refused)");
      var resultsHash = sha(VERSION + ":results:" + canonical(
        { registrationHash: reg.registrationHash, rows: results.cases,
          dataKind: results.dataKind }));
      if (results.resultsHash !== resultsHash)
        fail("results hash mismatch for experiment '" + reg.id +
          "' (tampered results refused)");
      var expected = computeDecision(reg, results.cases, effectiveKind,
        results.recordedAt, resultsHash);
      if (canonical(entry.decision) !== canonical(expected)) {
        /* Exact legacy shape only: demote in memory to the current
           unverified decision (registration/results untouched, no
           data loss, no owner-data migration — this load writes
           nothing). Any other mismatch is a post-hoc edit. */
        var legacy = computeLegacyDecision(reg, results.cases,
          effectiveKind, results.recordedAt, resultsHash);
        if (canonical(entry.decision) === canonical(legacy))
          entry = Object.assign(clone(entry), { decision: expected });
        else
          fail("stored decision for experiment '" + reg.id +
            "' does not match the decision recomputed from its sealed " +
            "registration and results (post-hoc decision edit refused)");
      }
    }
    return clone(entry);
  }
  function serializeStore(experiments) {
    var envelope = { kind: STORE_KIND, version: VERSION,
      entries: Array.from(experiments.values()).map(clone) };
    envelope.integrityHash = sha(VERSION + ":store:" + canonical(envelope));
    return canonical(envelope);
  }
  /* All-or-nothing: every entry is validated before any of it is
     handed back, so a refused store leaves the receiving harness
     exactly as it was. */
  function parseStore(serialized) {
    try {
      if (typeof serialized !== "string" || !serialized)
        fail("serialized store must be a non-empty string");
      if (serialized.length > MAX_SERIALIZED_CHARS)
        fail("serialized store exceeds the size limit");
      var envelope;
      try { envelope = JSON.parse(serialized); }
      catch (e) { fail("serialized store is not valid JSON"); }
      exactKeys(envelope, ["kind", "version", "entries", "integrityHash"],
        "persisted store");
      if (envelope.kind !== STORE_KIND || envelope.version !== VERSION)
        fail("persisted store has wrong kind/version");
      if (!Array.isArray(envelope.entries) ||
          envelope.entries.length > MAX_STORE_ENTRIES)
        fail("persisted store entries list is out of range");
      if (!isHex64(envelope.integrityHash))
        fail("persisted store integrityHash is malformed");
      var unsigned = clone(envelope);
      delete unsigned.integrityHash;
      if (sha(VERSION + ":store:" + canonical(unsigned)) !==
          envelope.integrityHash)
        fail("integrity hash mismatch (store was edited after " +
          "serialization; refused whole, nothing loaded)");
      var experiments = new Map();
      envelope.entries.forEach(function (entry) {
        var validated = validateEntry(entry);
        var id = validated.registration.id;
        if (experiments.has(id))
          fail("duplicate experiment id '" + id + "' in persisted store");
        experiments.set(id, validated);
      });
      return experiments;
    } catch (e) {
      if (/^persisted store refused:/.test(e.message)) throw e;
      fail("persisted store refused: " + e.message);
    }
  }

  function createHarness(opts) {
    opts = opts || {};
    if (!isPlainObject(opts)) fail("harness options must be an object");
    checkKeys(opts, ["now", "serialized"], "harness options");
    var nowFn = typeof opts.now === "function" ? opts.now
      : function () { return new Date().toISOString(); };
    function now() {
      var v = nowFn();
      var t = v instanceof Date ? v.getTime()
        : typeof v === "number" ? v : Date.parse(v);
      if (!isFinite(t)) fail("harness clock returned an unparseable time");
      return new Date(t).toISOString();
    }
    /* Restoring at construction: a tampered store throws here and no
       harness is handed back at all. */
    var experiments = opts.serialized !== undefined
      ? parseStore(opts.serialized) : new Map();

    function registerExperiment(spec) {
      /* Duplicate check first: an id, once registered, can never be
         re-registered — in particular not under a lowered bar, a
         swapped held-out set, or a relabelled dataKind after results
         are known. A failed validation does not consume the id. */
      if (isPlainObject(spec) && typeof spec.id === "string" &&
          experiments.has(spec.id))
        fail("experiment '" + spec.id + "' is already registered; " +
          "pre-registration is immutable (no post-hoc bar, held-out " +
          "set or dataKind change under the same id)");
      var record = buildRegistration(spec, now());
      experiments.set(record.id, { registration: record, results: null,
        decision: null, invalidated: null });
      return deepFreeze(clone(record));
    }

    function recordResults(experimentId, results) {
      var entry = experiments.get(experimentId);
      if (!entry)
        fail("results refused: experiment '" + experimentId +
          "' was never registered in this harness; results can only " +
          "be recorded for a pre-registered experiment");
      if (entry.invalidated)
        fail("results refused: experiment '" + experimentId +
          "' was invalidated (" + entry.invalidated + ") and cannot " +
          "be re-run under the same registration");
      if (entry.results)
        fail("results refused: experiment '" + experimentId +
          "' already has recorded results; a second recording would " +
          "allow re-rolling until the bar is met");
      if (!isPlainObject(results)) fail("results must be an object");
      checkKeys(results, RESULT_KEYS, "results");
      var reg = entry.registration;
      if (DATA_KINDS.indexOf(results.dataKind) === -1)
        fail("results.dataKind must be 'real', 'synthetic' or 'mixed'");
      /* Upgrading the declared data kind after the fact (registered
         synthetic/mixed, results claimed real) is an integrity
         failure, not a clerical error: it invalidates the experiment.
         Downgrading (registered real, results synthetic/mixed) is
         accepted and labelled, and caps the status below. */
      if (reg.dataKind !== "real" && results.dataKind === "real") {
        entry.invalidated = "dataKind upgrade attempted: registered as '" +
          reg.dataKind + "', results claimed 'real'";
        fail("results refused and experiment invalidated: " +
          entry.invalidated);
      }
      var recordedAt = now();
      if (Date.parse(recordedAt) < Date.parse(reg.registeredAt))
        fail("results refused: recording time precedes registration " +
          "time (clock regression); results cannot predate their " +
          "pre-registration");
      /* Leakage declared at results time (training/burned ids learned
         of after registration) invalidates rather than merely
         refusing, so the overlap cannot be quietly edited away and
         the same registration re-presented as clean. */
      var extraTraining = sealCaseIds(
        results.trainingCaseIds === undefined ? [] : results.trainingCaseIds,
        "results.trainingCaseIds", true);
      var extraBurned = sealCaseIds(
        results.burnedCaseIds === undefined ? [] : results.burnedCaseIds,
        "results.burnedCaseIds", true);
      var leak = overlapCount(extraTraining.caseIdHashes, reg.heldOut.caseIdHashes) +
        overlapCount(extraBurned.caseIdHashes, reg.heldOut.caseIdHashes);
      if (leak) {
        entry.invalidated = "leakage: " + leak +
          " training/burned case id(s) declared at results time " +
          "overlap the sealed held-out set";
        fail("results refused and experiment invalidated: " + entry.invalidated);
      }
      if (!Array.isArray(results.cases))
        fail("results.cases must be a list covering exactly the sealed held-out set");
      var sealed = new Set(reg.heldOut.caseIdHashes);
      var seen = new Set(), rows = [];
      var syntheticCases = 0;
      results.cases.forEach(function (c, i) {
        if (!isPlainObject(c)) fail("results.cases[" + i + "] must be an object");
        checkKeys(c, CASE_KEYS, "results.cases[" + i + "]");
        if (typeof c.caseId !== "string" || !c.caseId)
          fail("results.cases[" + i + "].caseId must be a non-empty string");
        ["candidateCorrect", "fixedCorrect", "shamCorrect"].forEach(function (k) {
          if (typeof c[k] !== "boolean")
            fail("results.cases[" + i + "]." + k + " must be boolean " +
              "(truthy stand-ins are refused, not coerced)");
        });
        if (c.synthetic !== undefined && typeof c.synthetic !== "boolean")
          fail("results.cases[" + i + "].synthetic must be boolean when present");
        var h = caseIdHash(c.caseId);
        if (!sealed.has(h))
          fail("results refused: case '" + c.caseId + "' is not in the " +
            "sealed held-out set (extra or substituted cases cannot " +
            "be scored under this registration)");
        if (seen.has(h))
          fail("results refused: duplicate result for case '" + c.caseId + "'");
        seen.add(h);
        if (c.synthetic) syntheticCases += 1;
        rows.push({ caseIdHash: h, candidateCorrect: c.candidateCorrect,
          fixedCorrect: c.fixedCorrect, shamCorrect: c.shamCorrect,
          synthetic: c.synthetic === true });
      });
      /* Exact coverage: a partial recording would let unfavourable
         held-out cases be silently dropped. Refusal here does not
         consume the experiment, so a clerical omission can be fixed
         by recording the complete set. */
      if (seen.size !== sealed.size)
        fail("results refused: recorded " + seen.size + " of " +
          sealed.size + " sealed held-out cases; partial results " +
          "cannot be decided (dropping cases is cherry-picking)");
      rows.sort(function (a, b) {
        return a.caseIdHash < b.caseIdHash ? -1 : 1;
      });
      var effectiveKind = computeEffectiveKind(reg.dataKind,
        results.dataKind, syntheticCases, rows.length);
      var resultsHash = sha(VERSION + ":results:" + canonical(
        { registrationHash: reg.registrationHash, rows: rows,
          dataKind: results.dataKind }));
      var decision = computeDecision(reg, rows, effectiveKind,
        recordedAt, resultsHash);
      entry.results = { recordedAt: recordedAt, dataKind: results.dataKind,
        effectiveDataKind: effectiveKind, syntheticCases: syntheticCases,
        cases: rows, resultsHash: resultsHash };
      entry.decision = decision;
      return deepFreeze(clone(decision));
    }

    function getExperiment(experimentId) {
      var entry = experiments.get(experimentId);
      if (!entry) return null;
      return deepFreeze(clone({
        registration: entry.registration,
        status: entry.invalidated ? "invalidated"
          : entry.decision ? "decided" : "registered",
        invalidatedReason: entry.invalidated,
        results: entry.results ? {
          recordedAt: entry.results.recordedAt,
          dataKind: entry.results.dataKind,
          effectiveDataKind: entry.results.effectiveDataKind,
          syntheticCases: entry.results.syntheticCases,
          n: entry.results.cases.length,
          resultsHash: entry.results.resultsHash
        } : null,
        decision: entry.decision
      }));
    }
    function listExperiments() {
      return Array.from(experiments.keys()).map(getExperiment);
    }
    /* Persisting the returned string (and anchoring its hash) is the
       caller's job; this module touches no storage itself. */
    function serialize() { return serializeStore(experiments); }
    /* Load only into an empty harness, atomically: merging into or
       overwriting a live registry could resurrect a spent
       registration or erase an invalidation, so both are refused.
       A refused store leaves this harness untouched. Returns the
       number of experiments loaded. */
    function deserialize(serialized) {
      if (experiments.size)
        fail("deserialize refused: harness already holds " +
          experiments.size + " experiment(s); load a persisted store " +
          "only into an empty harness");
      experiments = parseStore(serialized);
      return experiments.size;
    }
    return { registerExperiment: registerExperiment,
      recordResults: recordResults, getExperiment: getExperiment,
      listExperiments: listExperiments, serialize: serialize,
      deserialize: deserialize };
  }

  var api = { VERSION: VERSION, createHarness: createHarness,
    buildRegistration: buildRegistration,
    verifyRegistration: verifyRegistration,
    effectiveBar: effectiveBar, caseIdHash: caseIdHash,
    canonical: canonical };
  root.ApexLearningExperiment = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
