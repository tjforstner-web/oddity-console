/* ApexVoidX Continuous Learning & Self-Preservation (clr-v1),
   2026-12-22. Permanent directive: learn from everything,
   including development, defects, corrections and audits;
   compounding intelligence AND compounding reliability.

   Ownership (dedupe): ACI owns outcome/policy learning,
   learning.js owns verdict weights, runtime.js owns modes/
   permissions/continuity. This module owns ONLY the
   operational learning ledger (events, lessons, governance
   stages, retrieval-before-operation, measured application)
   and the Resilience Engine (fault isolation, health and
   near-failure monitoring, checkpoints, corruption and
   regression detection, safe mode, verified backup restore,
   last-known-good). It delegates; it never duplicates a
   grader, a memory store or a promotion gate.

   Governance stages are distinct and enforced in order:
   recorded -> proposed -> validated -> approved.
   Caller-supplied control/treatment cases are recomputed from
   raw outcomes, never from asserted rates, but their provenance
   is unverifiable here, so passing them caps at candidate/
   unverified: the stage stays proposed and approval/application
   remain unreachable from caller cases (adversarial review).
   Only report-backed historical lessons carry stage validated.
   Approval requires owner === true exactly. This module can
   never promote, publish or modify production: those requests
   are refused
   with requires-owner-authorization, always.

   The ledger is hash-chained (FNV-1a, tamper-evident, not
   cryptographic). Import verifies the whole chain and
   refuses tamper, rollback and same-length forks against
   a pinned head. Asserted verified/approved/score fields
   in input are dropped, never trusted. Inputs are never
   mutated. Advisory re scores: scoreEffect /
   confidenceEffect / publicationEffect are always "none".
   Mechanism only; genuine improvement on real records is
   measured, never assumed. Rating unchanged. Not AGI/ASI.

   Lesson Loop v1 (Step 2, 2026-12-28): operational loop inside
   this CLR authority only (ACI structural policy lessons stay
   candidate-capped in aci.js; no third authority, no new stage
   vocabulary). Experience episode -> candidate lesson (closed
   failure-class catalogue, caller text/validation never accepted)
   -> retrieval (validated/approved drive prevention; candidates
   are labelled advisory guards only) -> application + outcome ->
   evaluation disposition retain/revise/quarantine/reject computed
   from recorded outcomes (owner === true may direct
   revise/quarantine/reject; quarantined/rejected/revised is
   sticky and evaluation never resurrects it). Application
   outcomes and caller booleans never validate or promote a
   lesson: stage is unchanged by the loop. Evidence classes
   synthetic / simulated / independently-observed /
   caller-asserted stay distinct; every non-caller-asserted
   class needs a valid mechanism token (bare caller strings
   never confer synthetic/simulated either, import downgrades
   all three, declared provenance is preserved).
   createLedgerStore is the Step 1-standard writer: corrupt /
   exact-pin-mismatch / rollback bytes refused whole and
   copied byte-exact to numbered quarantine slots (claimed only
   when the copy verifiably landed), corrupt pin fails closed,
   CAS on exact ledger+pin bytes under the cooperative lease
   with merge-retry and read-back verification, persist failure
   surfaced to the caller, never swallowed. Provider-independent:
   no AI/fetch/network in the loop. */
(function (root) {
  "use strict";
  var CATEGORIES = ["scan", "investigation", "development", "bug",
    "bug-fix", "security-audit", "performance", "failure",
    "success", "user-correction", "evaluation", "audio",
    "offline", "near-failure", "recovery", "operation"];
  var STAGES = ["recorded", "proposed", "validated", "approved"];
  var SPEC = Object.freeze({
    version: "clr-v1",
    mechanism: true,
    demonstratedOnRealRecords: false,
    evidenceClass: "mechanism-only",
    advisory: true,
    scoreEffect: "none",
    confidenceEffect: "none",
    publicationEffect: "none",
    autoPromotion: false,
    autoPublication: false,
    autoProductionModification: false,
    categories: Object.freeze(CATEGORIES.slice()),
    stages: Object.freeze(STAGES.slice()),
    directive: "Every experience must have the opportunity to " +
      "become knowledge; every failure a preventative lesson; " +
      "every improvement tested before promotion.",
    honestLimits: Object.freeze([
      "Hash chain is FNV-1a tamper-evidence, not cryptography.",
      "Seeded historical lessons are recorded from project " +
        "reports; their fixes were verified then, not re-proven here.",
      "Measured improvement requires raw case outcomes; " +
        "asserted rates are refused.",
      "Browser persistence is per-browser local storage; " +
        "export a backup to move or preserve the ledger."
    ])
  });

  function isObj(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }
  function clone(v, depth) {
    depth = depth || 0;
    if (depth > 12) return null;
    if (v === null || typeof v !== "object") return v;
    if (Array.isArray(v))
      return v.map(function (x) {
        try { return clone(x, depth + 1); }
        catch (err) { return null; }
      });
    var out = {};
    Object.keys(v).forEach(function (k) {
      if (k === "__proto__" || k === "constructor" || k === "prototype")
        return;
      try { out[k] = clone(v[k], depth + 1); }
      catch (err) { out[k] = null; /* hostile getter contained */ }
    });
    return out;
  }
  function stable(v, depth) {
    depth = depth || 0;
    if (depth > 12) return "null";
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v))
      return "[" + v.map(function (x) {
        return stable(x, depth + 1); }).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + stable(v[k], depth + 1);
    }).join(",") + "}";
  }
  function hash(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ("0000000" + h.toString(16)).slice(-8);
  }
  function str(v, max) {
    return typeof v === "string" && v.trim().length > 0 &&
      v.length <= (max || 2000) ? v.trim() : null;
  }
  function strList(v, maxItems, maxLen) {
    if (!Array.isArray(v) || v.length > (maxItems || 24)) return null;
    var out = [];
    for (var i = 0; i < v.length; i++) {
      var s = str(v[i], maxLen || 120);
      if (!s) return null;
      if (out.indexOf(s) < 0) out.push(s);
    }
    return out;
  }
  function refuse(reason, extra) {
    var out = { ok: false, reason: reason,
      scoreEffect: "none", confidenceEffect: "none",
      publicationEffect: "none" };
    if (isObj(extra)) Object.keys(extra).forEach(function (k) {
      out[k] = extra[k]; });
    return out;
  }
  function advisory(extra) {
    var out = { ok: true, scoreEffect: "none",
      confidenceEffect: "none", publicationEffect: "none" };
    if (isObj(extra)) Object.keys(extra).forEach(function (k) {
      out[k] = extra[k]; });
    return out;
  }

  /* ---- Historical lessons: real defects from project reports.
     Recorded with root cause, correction and prevention.
     Stage "validated": each fix was independently verified
     in its own build report; approval/promotion of any new
     change remains the owner's, never this module's. ---- */
  var HISTORICAL = [
    { id: "lesson-signal-demotion-2026-12-21",
      category: "bug",
      title: "Signal demotion: .map index passed as imported flag",
      component: "intelligence-signals",
      rootCause: "Bare .map(normalizeSignal) passed the array " +
        "index as the imported flag, forcing every published " +
        "signal after the first to Draft on load/reload/export.",
      correction: "Explicit single-argument wrapper at all three " +
        "call sites; import path still passes imported=true so " +
        "the publication gate stayed intact. Regression test added.",
      prevention: "Never pass a multi-parameter function bare to " +
        ".map/.forEach; wrap it. Any status-flag parameter must " +
        "be set explicitly and regression-tested at index > 0.",
      tags: ["map-callback-arity", "status-flag", "publication-gate",
        "silent-demotion"],
      evidenceRef: "PRESTIGE_BUILD_COMPLETION_2026-12-21.md",
      occurredAt: "2026-12-21" },
    { id: "lesson-asserted-promotion-2026-12-22",
      category: "security-audit",
      title: "Promotion gates trusted asserted fields",
      component: "promotion-gates",
      rootCause: "ACS/IME/ODI promotion and certification gates " +
        "trusted caller-asserted n, scores and case ids; a forged " +
        "n=999 with one case id promoted. Baselines could be " +
        "lowballed and held-out sets relabelled copies of training.",
      correction: "Gates recompute from recorded raw cases, " +
        "require unique disjoint case ids exactly matching n, " +
        "unique held-out content, and recorded scores beating " +
        "baseline; attack regression probes added.",
      prevention: "Never trust asserted counts, rates, baselines " +
        "or approvals. Recompute from raw recorded evidence; " +
        "require disjoint unique ids and content; owner approval " +
        "only as === true.",
      tags: ["asserted-fields", "promotion-gate", "recompute",
        "held-out", "forgery"],
      evidenceRef: "COGNITIVE_SUPERSTRUCTURE_2026-12-22.md; " +
        "SINGULARITY_MULTIPLIED_2026-12-22.md; " +
        "BEYOND_FRONTIER_2026-12-22.md",
      occurredAt: "2026-12-22" },
    { id: "lesson-stale-hash-2026-12-21",
      category: "bug",
      title: "Stale hashes shipped in a deliverable report",
      component: "release-integrity",
      rootCause: "ENGINEERING.md was generated pre-fix and " +
        "circulated with superseded hashes; byte-identity across " +
        "app-v2, site/ and gh-pages was a manual claim, not enforced.",
      correction: "Report banner-regenerated with superseding " +
        "values; SHA256SUMS manifest pinned and checked in CI " +
        "(push, PR and weekly scheduled, fetching gh-pages) plus " +
        "a local three-copy check binding app-v2.",
      prevention: "Every deliverable hash must be regenerated " +
        "post-fix and enforced by a manifest check, never " +
        "asserted. Drift in any copy must fail a check.",
      tags: ["stale-hash", "manifest", "byte-identity", "ci-check",
        "deliverable"],
      evidenceRef: "ACI_BUILD_2026-12-21.md",
      occurredAt: "2026-12-21" },
    { id: "lesson-memory-rollback-2026-12-22",
      category: "security-audit",
      title: "Memory load allowed rollback and fork adoption",
      component: "native-memory",
      rootCause: "Hash-chained stores accepted load() of an " +
        "older or same-length forked chain, silently discarding " +
        "newer lessons and negative evidence.",
      correction: "Import/load pins head hash and length; " +
        "rollback, empty-wipe and fork restores are refused; " +
        "conflicts retain both versions.",
      prevention: "Any chained store must pin its head and " +
        "refuse shorter or divergent restores; never adopt a " +
        "longer fork without owner authorization.",
      tags: ["rollback", "fork", "hash-chain", "memory", "provenance"],
      evidenceRef: "SINGULARITY_MULTIPLIED_2026-12-22.md; " +
        "UNIVERSAL_RUNTIME_APEXVOICE_2026-12-22.md",
      occurredAt: "2026-12-22" }
  ];

  /* Weakness signatures: how a subsequent operation is
     recognized as the same failure class before it runs. */
  var SIGNATURES = [
    { lessonId: "lesson-signal-demotion-2026-12-21",
      any: ["map-callback", ".map(", "foreach", "status-flag",
        "normalize", "demot"] },
    { lessonId: "lesson-asserted-promotion-2026-12-22",
      any: ["promot", "asserted", "certif", "baseline", "held-out",
        "heldout", "approval", " gate", "gates"] },
    { lessonId: "lesson-stale-hash-2026-12-21",
      any: ["hash", "manifest", "sha256", "byte-identical",
        "deliverable", "deploy"] },
    { lessonId: "lesson-memory-rollback-2026-12-22",
      any: ["rollback", "fork", "restore", "import", "load(",
        "memory", "chain"] }
  ];

  /* Lesson Loop v1 closed vocabularies. A candidate lesson is
     derived only from a recorded episode whose failureClass is in
     this catalogue; prescription actions come from the catalogue,
     never from caller text. */
  var EVIDENCE_CLASSES = ["synthetic", "simulated",
    "independently-observed", "caller-asserted"];
  /* Sources that imply a real mechanism observed the event.
     The synthetic harness is deliberately NOT one: it labels
     synthetic evidence only and confers no mechanism claim. */
  var MECHANISM_SOURCES = ["aci-persist-result",
    "clr-store-persist-result", "intelligence-operation-hook"];
  /* Mechanism tokens (unforgeable by caller strings): only
     module-internal code mints independently-observed tokens;
     the public synthetic token labels synthetic/simulated only
     and refuses mechanism source identities, so a caller can
     never use it to label a record as mechanism-sourced. */
  var mechanismTokens = typeof WeakMap === "function"
    ? new WeakMap() : null;
  function mintMechanismToken(sourceIdentity, classes) {
    var token = Object.freeze({});
    if (mechanismTokens) mechanismTokens.set(token,
      { sourceIdentity: sourceIdentity, classes: classes.slice() });
    return token;
  }
  function isMechanismSource(source) {
    return !!source && MECHANISM_SOURCES.indexOf(
      String(source).trim().toLowerCase()) >= 0;
  }
  function syntheticMechanismToken(sourceIdentity) {
    var source = str(sourceIdentity, 120);
    return source && !isMechanismSource(source)
      ? mintMechanismToken(source, ["synthetic", "simulated"])
      : null;
  }
  var CLR_PERSIST_TOKEN = mintMechanismToken(
    "clr-store-persist-result",
    ["independently-observed", "synthetic"]);
  var PRESCRIPTION_ACTIONS = ["check-persist-result",
    "verify-readback", "surface-failure", "retry-transient-once",
    "escalate-unrecovered", "preserve-evidence",
    "quarantine-byte-exact", "refuse-capture", "surface-corruption",
    "pin-head", "refuse-rollback", "preserve-both-versions",
    "recompute-from-raw", "refuse-asserted-approval"];
  var FAILURE_CATALOGUE = {
    "persistence-result-unchecked": {
      title: "Persistence result unchecked or failure swallowed",
      rootCause: "A persist/write result was not checked or its " +
        "failure was swallowed, so unrecorded state could read " +
        "as recorded memory.",
      correction: "Check every persist result same-interaction, " +
        "verify read-back, surface failure, retry a transient " +
        "failure once, escalate what does not recover, and " +
        "preserve the failure evidence.",
      prevention: "Before any persistence-bearing operation, " +
        "retrieve this lesson; after it, check the persist " +
        "result and read-back before claiming anything was " +
        "recorded; surface and escalate unrecovered failure.",
      tags: ["persistence", "persist-result", "readback",
        "surface-failure"],
      actions: ["check-persist-result", "verify-readback",
        "surface-failure", "retry-transient-once",
        "escalate-unrecovered", "preserve-evidence"] },
    "corrupt-state-treated-as-empty": {
      title: "Corrupt stored state treated as empty",
      rootCause: "Corrupt or unknown-schema stored bytes were " +
        "treated as empty state and overwritten, destroying " +
        "the preserved record.",
      correction: "Refuse corrupt bytes whole, leave them in " +
        "place, copy byte-exact to a numbered quarantine slot, " +
        "and surface the corruption for an owner decision.",
      prevention: "Corrupt is never empty: quarantine byte-exact, " +
        "refuse capture/persist, and surface corruption before " +
        "any overwrite.",
      tags: ["corrupt-state", "quarantine", "storage"],
      actions: ["quarantine-byte-exact", "refuse-capture",
        "surface-corruption", "preserve-evidence"] },
    "rollback-or-fork-accepted": {
      title: "Rollback or forked memory accepted",
      rootCause: "A shorter or divergent chained store was " +
        "adopted, silently discarding newer lessons and " +
        "negative evidence.",
      correction: "Pin head and length, refuse shorter/divergent " +
        "restores, and preserve both versions for the owner.",
      prevention: "Pin the head; refuse rollback/fork adoption; " +
        "preserve both versions and escalate.",
      tags: ["rollback", "fork", "hash-chain", "memory"],
      actions: ["pin-head", "refuse-rollback",
        "preserve-both-versions", "escalate-unrecovered"] },
    "asserted-validation-trusted": {
      title: "Asserted validation or approval trusted",
      rootCause: "Caller-asserted counts, rates, validation or " +
        "approval fields were trusted instead of recomputed " +
        "from raw recorded evidence.",
      correction: "Recompute from raw cases, cap caller-supplied " +
        "evidence at candidate/unverified, and require owner " +
        "approval as === true exactly.",
      prevention: "Never trust asserted validation/approval; " +
        "recompute from raw evidence and cap caller cases.",
      tags: ["asserted-fields", "validation", "approval"],
      actions: ["recompute-from-raw",
        "refuse-asserted-approval", "preserve-evidence"] }
  };
  var LEDGER_KEY = "apexvoidx-clr-ledger-v1";
  var PIN_KEY = "apexvoidx-clr-pin-v1";
  /* Redundant sentinel (whole-medium loss, best possible in
     one medium): written with every persist, separate from
     ledger+pin, so clearing ledger+pin alone is detectable.
     Clearing ALL keys including the sentinel remains
     indistinguishable from first run in principle. */
  var SENTINEL_KEY = "apexvoidx-clr-sentinel-v1";
  var MAX_EVENTS = 50000, MAX_LESSONS = 5000, MAX_EPISODES = 5000;
  /* Evaluation thresholds: no disposition is computed below
     this many decisive (success+failure) applications, so a
     single failure can never auto-quarantine a lesson the
     production hook evaluates after every application. */
  var MIN_EVALUATION_APPLICATIONS = 3;
  /* Timestamp bound, consistent with verifyChain events:
     parseable and not more than one day in the future. */
  var MAX_FUTURE_MS = 86400000;
  function validTimestamp(v) {
    return typeof v === "string" && v.length <= 40 &&
      isFinite(Date.parse(v)) &&
      Date.parse(v) <= Date.now() + MAX_FUTURE_MS;
  }

  function evidenceClassOf(raw, token) {
    var declared = EVIDENCE_CLASSES.indexOf(raw.evidenceClass) >= 0
      ? raw.evidenceClass : "caller-asserted";
    var source = str(raw.sourceIdentity, 120);
    var mech = token && mechanismTokens
      ? mechanismTokens.get(token) : null;
    var honoured = !!mech && mech.classes.indexOf(declared) >= 0;
    /* Synthetic/simulated/independently-observed are honoured
       ONLY from a valid token; bare caller strings with an
       arbitrary sourceIdentity downgrade to caller-asserted
       with the declaration preserved. */
    return { declared: declared, mechanismHonoured: honoured,
      effective: honoured ? declared : "caller-asserted",
      sourceIdentity: honoured ? mech.sourceIdentity
        : "caller-asserted",
      declaredSourceIdentity: honoured ? null : source };
  }
  /* Imported bytes cannot prove mechanism provenance (unkeyed):
     synthetic/simulated/independently-observed and mechanism
     source identities all downgrade to caller-asserted,
     declared provenance preserved. Historical report-backed
     lessons are the sole allowObserved exception. */
  function importedEvidence(clsRaw, declaredRaw, sourceRaw,
      declaredSourceRaw, allowObserved) {
    var cls = EVIDENCE_CLASSES.indexOf(clsRaw) >= 0
      ? clsRaw : "caller-asserted";
    var source = str(sourceRaw, 120);
    var mechSource = !allowObserved &&
      isMechanismSource(source);
    var downgraded = !allowObserved && cls !== "caller-asserted";
    return { evidenceClass: downgraded ? "caller-asserted" : cls,
      declaredEvidenceClass:
        EVIDENCE_CLASSES.indexOf(declaredRaw) >= 0
          ? declaredRaw : cls,
      sourceIdentity: !source || mechSource || downgraded
        ? "caller-asserted" : source,
      declaredSourceIdentity: str(declaredSourceRaw, 120) ||
        (mechSource || downgraded ? source : null) };
  }
  function boundedConfidence(v) {
    return typeof v === "number" && isFinite(v) && v >= 0 && v <= 1
      ? Math.min(v, 0.95) : null;
  }
  function stringRefs(v) {
    if (v === undefined) return [];
    var out = strList(v, 24, 300);
    return out || null;
  }
  /* Import normalization must disclose evidence loss. */
  function noteImportLoss(report, field, id, raw, normalized) {
    var hadRaw = Array.isArray(raw) ? raw.length > 0
      : raw !== undefined && raw !== null && raw !== "";
    var lost = hadRaw && (!Array.isArray(raw) ||
      !Array.isArray(normalized) ||
      stable(raw) !== stable(normalized));
    if (!lost) return;
    var bucket = report[field + "Dropped"];
    if (!Array.isArray(bucket)) bucket = report[field + "Dropped"] = [];
    if (bucket.indexOf(id) < 0) bucket.push(id);
  }
  /* Canonical application counting: success and outcome are one
     fact in two fields. Only a consistent pair counts, in either
     direction, so success:false + outcome:"success" (or
     success:true + outcome:"neutral") can never manufacture a
     success, and one record can never count as both. */
  function applicationCounts(apps) {
    var counts = { successes: 0, failures: 0, nearFailures: 0,
      neutral: 0, inconsistent: 0 };
    (apps || []).forEach(function (a) {
      if (!isObj(a)) { counts.inconsistent++; return; }
      if (a.outcome === "success" && a.success === true)
        counts.successes++;
      else if (a.outcome === "failure" && a.success === false)
        counts.failures++;
      else if (a.outcome === "near-failure" && a.success === false)
        counts.nearFailures++;
      else if (a.outcome === "neutral" && a.success === false)
        counts.neutral++;
      else if (a.outcome === undefined &&
          typeof a.success === "boolean") {
        /* Legacy recordApplication shape: boolean only. */
        if (a.success) counts.successes++; else counts.failures++;
      } else counts.inconsistent++;
    });
    return counts;
  }
  function retainedCriteriaMet(apps) {
    var counts = applicationCounts(apps);
    return counts.successes >= MIN_EVALUATION_APPLICATIONS &&
      counts.failures === 0 && counts.inconsistent === 0;
  }
  function sanitizeApplication(a, allowObserved, report) {
    /* Invalid or far-future application timestamps are refused
       (record dropped/refused with disclosure), never silently
       rewritten to now or preserved as garbage. An inconsistent
       success/outcome pair is likewise rejected whole (counted
       in the import report), never normalized into a success:
       outcome is canonical when present and success must agree
       with it exactly; a legacy boolean-only record derives its
       outcome from the boolean. */
    if (!isObj(a) || typeof a.success !== "boolean" ||
        !str(a.context, 500) || !validTimestamp(a.at)) return null;
    var outcome;
    if (a.outcome === undefined) {
      outcome = a.success ? "success" : "failure";
    } else if (["success", "failure", "near-failure", "neutral"]
        .indexOf(a.outcome) < 0 ||
        a.success !== (a.outcome === "success")) {
      if (report) report.inconsistentApplicationsDropped =
        (report.inconsistentApplicationsDropped || 0) + 1;
      return null;
    } else outcome = a.outcome;
    var actions = Array.isArray(a.actionsTaken)
      ? a.actionsTaken.filter(function (x) {
          return PRESCRIPTION_ACTIONS.indexOf(x) >= 0; }) : [];
    var baseline = Array.isArray(a.baselineActions)
      ? a.baselineActions.filter(function (x) {
          return PRESCRIPTION_ACTIONS.indexOf(x) >= 0; }) : [];
    if (report) {
      var filtered = (Array.isArray(a.actionsTaken)
          ? a.actionsTaken.length - actions.length
          : a.actionsTaken === undefined ? 0 : 1) +
        (Array.isArray(a.baselineActions)
          ? a.baselineActions.length - baseline.length
          : a.baselineActions === undefined ? 0 : 1) +
        (a.evidenceRefs !== undefined &&
          !stringRefs(a.evidenceRefs) ? 1 : 0);
      if (filtered) report.filteredApplicationFieldsDropped =
        (report.filteredApplicationFieldsDropped || 0) + filtered;
    }
    var ev = importedEvidence(a.evidenceClass,
      a.declaredEvidenceClass, a.sourceIdentity,
      a.declaredSourceIdentity, allowObserved === true);
    return { at: a.at, context: a.context,
      idempotencyKey: str(a.idempotencyKey, 160),
      success: a.success === true, outcome: outcome,
      evidenceClass: ev.evidenceClass,
      declaredEvidenceClass: ev.declaredEvidenceClass,
      sourceIdentity: ev.sourceIdentity,
      declaredSourceIdentity: ev.declaredSourceIdentity,
      evidenceRefs: stringRefs(a.evidenceRefs) || [],
      actionsTaken: actions, baselineActions: baseline,
      materialChange: actions.some(function (x) {
        return baseline.indexOf(x) < 0; }),
      candidate: a.candidate === true };
  }
  function sanitizeEpisode(e) {
    if (!isObj(e) || !str(e.id, 160) ||
        !FAILURE_CATALOGUE[e.failureClass] ||
        ["failure", "near-failure", "success", "neutral"]
          .indexOf(e.outcome) < 0 || !str(e.detail, 2000) ||
        !validTimestamp(e.at)) return null;
    var facts = isObj(e.observedFacts) ? e.observedFacts : {};
    var ev = importedEvidence(e.evidenceClass,
      e.declaredEvidenceClass, e.sourceIdentity,
      e.declaredSourceIdentity, false);
    return { id: e.id, at: e.at,
      operationKind: str(e.operationKind, 120) || "unspecified",
      component: str(e.component, 120) || "unspecified",
      failureClass: e.failureClass, outcome: e.outcome,
      detail: e.detail,
      evidenceClass: ev.evidenceClass,
      declaredEvidenceClass: ev.declaredEvidenceClass,
      sourceIdentity: ev.sourceIdentity,
      declaredSourceIdentity: ev.declaredSourceIdentity,
      evidenceRefs: stringRefs(e.evidenceRefs) || [],
      confidence: boundedConfidence(e.confidence),
      uncertainty: str(e.uncertainty, 500),
      contradictions: stringRefs(e.contradictions) || [],
      triggerTags: strList(e.triggerTags, 24, 120) || [],
      observedFacts: {
        persistOk: typeof facts.persistOk === "boolean"
          ? facts.persistOk : null,
        persistResultChecked:
          typeof facts.persistResultChecked === "boolean"
            ? facts.persistResultChecked : null,
        surfaced: typeof facts.surfaced === "boolean"
          ? facts.surfaced : null,
        readbackVerified: typeof facts.readbackVerified === "boolean"
          ? facts.readbackVerified : null,
        errorReason: str(facts.errorReason, 200) } };
  }
  /* Application idempotency: a supplied idempotencyKey is the
     identity; without one, exact content (context, outcome,
     actions, evidence) is. Callers recording genuinely
     distinct but identical operations must supply distinct
     keys (the production hook does, per operation). The
     timestamp is excluded so a retry at a later clock time
     is still the same application. */
  function applicationFingerprint(a) {
    if (a && a.idempotencyKey) return "key:" + a.idempotencyKey;
    return "content:" + hash(stable([a && a.context,
      a && a.outcome, a && a.success, a && a.actionsTaken,
      a && a.baselineActions, a && a.evidenceRefs,
      a && a.declaredEvidenceClass,
      a && a.declaredSourceIdentity]));
  }
  /* Import/merge dedupe is narrower: exact duplicate records
     and repeated idempotency keys only, so genuinely distinct
     legacy applications that differ only by timestamp are
     never collapsed. */
  function dedupeApplications(apps) {
    var seen = Object.create(null), out = [], dropped = 0;
    (apps || []).forEach(function (a) {
      var key = a && a.idempotencyKey
        ? "key:" + a.idempotencyKey : null;
      var exact = stable(a);
      if ((key && seen[key]) || seen[exact]) {
        dropped++; return;
      }
      if (key) seen[key] = true;
      seen[exact] = true; out.push(a);
    });
    return { applications: out, dropped: dropped };
  }
  function lessonExcluded(l) {
    return !!l && (l.disposition === "quarantined" ||
      l.disposition === "rejected" || l.disposition === "revised" ||
      !!l.supersededBy);
  }
  function loopConfidence(l) {
    var support = (l.supportEpisodeIds || []).length;
    var counts = applicationCounts(l.applications || []);
    var succ = counts.successes;
    var fail = counts.failures;
    var base = support / (support + 2);
    var adj = succ + fail ? (succ - fail) / (succ + fail) * 0.2 : 0;
    return Math.round(Math.max(0, Math.min(0.8, base * 0.8 + adj))
      * 1000) / 1000;
  }

  function cleanEvent(raw) {
    if (!isObj(raw)) return null;
    if (CATEGORIES.indexOf(raw.category) < 0) return null;
    var title = str(raw.title, 300);
    var detail = str(raw.detail, 2000);
    if (!title || !detail) return null;
    var tags = raw.tags === undefined ? [] : strList(raw.tags);
    if (!tags) return null;
    var ev = { category: raw.category, title: title, detail: detail,
      component: str(raw.component, 120) || "unspecified",
      tags: tags,
      outcome: ["success", "failure", "near-failure", "neutral"]
        .indexOf(raw.outcome) >= 0 ? raw.outcome : "neutral",
      rootCause: str(raw.rootCause, 1000),
      correction: str(raw.correction, 1000),
      prevention: str(raw.prevention, 1000),
      evidenceRef: str(raw.evidenceRef, 300) };
    return ev;
  }

  function createLedger(options) {
    var opts = isObj(options) ? options : {};
    var nowFn = typeof opts.now === "function" ? opts.now
      : function () { return new Date().toISOString(); };
    var events = [];       /* hash-chained learning events */
    var lessons = Object.create(null); /* id -> lesson record */
    var episodes = [];     /* Lesson Loop v1 experience episodes */
    var pinnedLessons = null; /* id -> prevention digest pin */
    var pinnedEpisodes = null; /* id -> episode digest pin */
    var retrievals = [];   /* retrieval-before-operation log */
    var retrievalsPruned = 0; /* counted, never silent */
    var pinnedHead = null; /* {length, head} anti-rollback pin */

    function refreshPins() {
      pinnedHead = { length: events.length, head: head() };
      pinnedLessons = Object.create(null);
      Object.keys(lessons).forEach(function (id) {
        pinnedLessons[id] = hash(stable(lessons[id]));
      });
      pinnedEpisodes = Object.create(null);
      episodes.forEach(function (e) {
        pinnedEpisodes[e.id] = hash(stable(e));
      });
    }
    function head() {
      return events.length ? events[events.length - 1].hash : "genesis";
    }
    /* Resolving support: ids that name a present failure /
       near-failure episode (matching the lesson failure class
       when claimed). A candidate lesson with none is an orphan:
       it cannot record applications, be evaluated to a
       disposition, or be retrieved as an advisory guard, however
       it arrived (stripped failureClass, caller proposal, ghost
       support). Historical validated lessons are exempt. */
    function resolvingSupport(lesson) {
      return (lesson.supportEpisodeIds || []).filter(function (sid) {
        var ep = episodes.filter(function (e) {
          return e.id === sid; })[0];
        return !!ep &&
          (ep.outcome === "failure" ||
            ep.outcome === "near-failure") &&
          (!lesson.failureClass ||
            ep.failureClass === lesson.failureClass);
      });
    }
    function isCandidate(lesson) {
      return lesson.stage === "proposed" ||
        lesson.stage === "recorded";
    }
    function optField(v, max) {
      return v === null || (typeof v === "string" &&
        v.length > 0 && v.length <= max && v === v.trim());
    }
    /* Append-time validation mirrors fresh-load verification. */
    function boundedEventTitle(prefix, value) {
      var head = String(prefix || "");
      var tail = String(value || "");
      var room = Math.max(0, 300 - head.length);
      if (tail.length > room)
        tail = room > 0 ? tail.slice(0, room - 1) + "…" : "";
      return (head + tail).slice(0, 300);
    }
    function summarizeIds(items, maxChars) {
      var ids = items.map(function (x) { return x.lessonId; });
      var out = "", used = 0;
      for (var i = 0; i < ids.length; i++) {
        var part = (used ? ", " : "") + ids[i];
        if (out.length + part.length > maxChars) break;
        out += part; used++;
      }
      var omitted = ids.length - used;
      return (out || "none") + (omitted
        ? " … (" + omitted + " additional IDs omitted from event summary)" : "");
    }
    function validEventFields(r) {
      return isObj(r) && CATEGORIES.indexOf(r.category) >= 0 &&
        typeof r.title === "string" &&
        typeof r.detail === "string" &&
        typeof r.component === "string" &&
        Array.isArray(r.tags) &&
        !r.tags.some(function (x) { return typeof x !== "string"; }) &&
        r.title.length <= 300 && r.detail.length <= 2000 &&
        r.component.length <= 120 && r.tags.length <= 24 &&
        !!r.title.trim() && !!r.detail.trim() && !!r.component.trim() &&
        !r.tags.some(function (x) {
          return !x.trim() || x.length > 120 || x !== x.trim(); }) &&
        typeof r.at === "string" && r.at.length <= 40 &&
        isFinite(Date.parse(r.at)) &&
        Date.parse(r.at) <= Date.now() + MAX_FUTURE_MS &&
        ["success", "failure", "near-failure", "neutral"]
          .indexOf(r.outcome) >= 0 &&
        optField(r.rootCause, 1000) &&
        optField(r.correction, 1000) &&
        optField(r.prevention, 1000) &&
        optField(r.evidenceRef, 300) &&
        r.title === r.title.trim() &&
        r.detail === r.detail.trim() &&
        r.component === r.component.trim();
    }
    function append(ev) {
      if (events.length >= MAX_EVENTS)
        throw new Error("CLR ledger event cap reached (" +
          MAX_EVENTS + "); append refused without mutation");
      var rec = clone(ev);
      rec.seq = events.length + 1;
      rec.at = nowFn();
      rec.prev = head();
      if (!validEventFields(rec))
        throw new Error("CLR ledger append refused: event fields " +
          "would fail fresh-load verification");
      rec.hash = hash(stable([rec.seq, rec.at, rec.prev,
        rec.category, rec.title, rec.detail, rec.component,
        rec.tags, rec.outcome, rec.rootCause, rec.correction,
        rec.prevention, rec.evidenceRef]));
      events.push(rec);
      refreshPins();
      return clone(rec);
    }
    function verifyChain(list) {
      var prev = "genesis";
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (!isObj(r) || r.seq !== i + 1 || r.prev !== prev)
          return { ok: false, at: i + 1, reason: "chain link broken" };
        if (!validEventFields(r))
          return { ok: false, at: i + 1,
            reason: "event field types invalid" };
        var expect = hash(stable([r.seq, r.at, r.prev, r.category,
          r.title, r.detail, r.component, r.tags, r.outcome,
          r.rootCause, r.correction, r.prevention, r.evidenceRef]));
        if (expect !== r.hash)
          return { ok: false, at: i + 1, reason: "event hash mismatch" };
        prev = r.hash;
      }
      return { ok: true, length: list.length, head: prev };
    }

    function shapeValidValidation(v) {
      return isObj(v) &&
        Number.isInteger(v.treatmentN) && v.treatmentN >= 8 &&
        Number.isInteger(v.controlN) && v.controlN >= 8 &&
        Number.isInteger(v.treatmentWins) &&
        v.treatmentWins >= 0 && v.treatmentWins <= v.treatmentN &&
        Number.isInteger(v.controlWins) &&
        v.controlWins >= 0 && v.controlWins <= v.controlN &&
        typeof v.treatmentRate === "number" &&
        Math.abs(v.treatmentRate -
          v.treatmentWins / v.treatmentN) < 1e-9 &&
        typeof v.controlRate === "number" &&
        Math.abs(v.controlRate - v.controlWins / v.controlN) < 1e-9 &&
        typeof v.improvement === "number" &&
        Math.abs(v.improvement -
          (v.treatmentRate - v.controlRate)) < 1e-9 &&
        v.improvement >= 0.15;
    }
    function importStateInner(input) {
        if (isObj(input) && Array.isArray(input.events) &&
            input.events.length > 50000)
          return refuse("ledger import cap: 50000 events");
        if (isObj(input) && isObj(input.lessons) &&
            Object.keys(input.lessons).length > 5000)
          return refuse("ledger import cap: 5000 lessons");
        if (isObj(input) && Array.isArray(input.episodes) &&
            input.episodes.length > MAX_EPISODES)
          return refuse("ledger import cap: " + MAX_EPISODES +
            " episodes");
        var raw = clone(input);
        if (!isObj(raw) || raw.version !== "clr-v1" ||
            !Array.isArray(raw.events) || !isObj(raw.lessons))
          return refuse("invalid ledger state");
        var check = verifyChain(raw.events);
        if (!check.ok)
          return refuse("ledger chain invalid at seq " + check.at +
            ": " + check.reason);
        if (raw.length !== raw.events.length ||
            raw.head !== check.head)
          return refuse("ledger head/length mismatch; asserted " +
            "head is not trusted");
        if (raw.lessonsDigest !== undefined &&
            raw.lessonsDigest !== hash(stable(raw.lessons)))
          return refuse("lessons digest mismatch; lessons are " +
            "bound to the exported state");
        if (raw.episodes !== undefined && !Array.isArray(raw.episodes))
          return refuse("invalid ledger state: episodes must be a list");
        if (raw.episodesDigest !== undefined &&
            raw.episodesDigest !== hash(stable(raw.episodes || [])))
          return refuse("episodes digest mismatch; episodes are " +
            "bound to the exported state");
        if (pinnedHead && raw.events.length < pinnedHead.length)
          return refuse("rollback refused: imported ledger is " +
            "shorter than the pinned head");
        if (pinnedHead && pinnedHead.length > 0 &&
            raw.events.length === pinnedHead.length &&
            check.head !== pinnedHead.head)
          return refuse("fork refused: same length, different head");
        if (pinnedHead && pinnedHead.length > 0 &&
            raw.events.length > pinnedHead.length &&
            raw.events[pinnedHead.length - 1].hash !== pinnedHead.head)
          return refuse("divergent history refused: imported " +
            "chain does not extend the pinned head");
        /* Episodes rebuilt clean FIRST so lesson support can be
           resolved against episodes actually present. Malformed
           / invalid-timestamp / duplicate records are dropped
           and disclosed in the import report; a pinned episode
           may never be lost (checked below). */
        /* Full import accounting: every drop, demotion, strip and
           truncation below is counted or named here, never silent.
           Additive fields; the original counters keep their
           meaning (droppedEpisodes is invalid + duplicate). */
        var importReport = { droppedEpisodes: 0,
          invalidEpisodesDropped: 0, duplicateEpisodesDropped: 0,
          droppedApplicationsInvalid: 0,
          inconsistentApplicationsDropped: 0,
          filteredApplicationFieldsDropped: 0,
          applicationsTruncated: 0,
          duplicateApplicationsDropped: 0,
          duplicateSupportIdsDropped: 0,
          invalidSupportIdsDropped: 0, supportIdsTruncated: 0,
          unresolvedSupportEpisodeIds: [],
          orphanApplicationsDropped: 0, lessonsDemoted: [],
          droppedLessonsInvalid: 0, stageDemoted: [],
          approvalClaimsRejected: [], retainedDemoted: [],
          historicalLoopFieldsStripped: [],
          tagsDropped: [], contradictionsDropped: [],
          occurredAtDropped: [], candidateValidationDropped: [],
          candidateValidationAtDropped: [],
          usedCaseIdsDropped: 0, prescriptionActionsDropped: 0,
          linkageFieldsDropped: 0,
          importedEpisodes: 0, importedLessons: 0,
          importedApplications: 0 };
        var cleanEpisodes = [];
        var seenEpisode = Object.create(null);
        (raw.episodes || []).forEach(function (e) {
          var cleanEp = sanitizeEpisode(e);
          if (cleanEp && !seenEpisode[cleanEp.id]) {
            seenEpisode[cleanEp.id] = cleanEp;
            cleanEpisodes.push(cleanEp);
          } else {
            importReport.droppedEpisodes++;
            if (cleanEp) importReport.duplicateEpisodesDropped++;
            else importReport.invalidEpisodesDropped++;
          }
        });
        importReport.importedEpisodes = cleanEpisodes.length;
        /* Lessons rebuilt in known stages. Imported approval is
           never trusted: approved demotes to validated only
           with a shape-valid validation record, else proposed.
           Applications are sanitized, never preserved verbatim. */
        var cleanLessons = Object.create(null);
        Object.keys(raw.lessons).forEach(function (id) {
          if (id === "__proto__" || id === "constructor" ||
              id === "prototype") {
            importReport.droppedLessonsInvalid++; return;
          }
          var l = raw.lessons[id];
          if (!isObj(l) || l.id !== id || !str(l.title, 300) ||
              !str(l.prevention, 1000)) {
            importReport.droppedLessonsInvalid++; return;
          }
          var stage = STAGES.indexOf(l.stage) >= 0 ? l.stage
            : "proposed";
          var validVal = shapeValidValidation(l.validation);
          var hist = HISTORICAL.filter(function (h) {
            return h.id === id && h.prevention === l.prevention &&
              h.evidenceRef === l.evidenceRef &&
              h.title === l.title && h.rootCause === l.rootCause &&
              h.correction === l.correction;
          })[0];
          var importedStage = stage;
          if (stage === "approved" || stage === "validated")
            stage = "proposed";
          if (hist) {
            stage = "validated"; validVal = true;
            /* Approved historical restores approved only when the
               hash-chained owner-approval event is present in this
               ledger AND matches the exact shape approveLesson
               appends (category, detail, component, tags, outcome,
               prevention, evidenceRef) — a forged event carrying
               only the approval title restores nothing. A bare
               stage claim never restores approval. (Unkeyed chain:
               a fully shape-consistent rewrite remains
               indistinguishable without an external anchor.) */
            if (importedStage === "approved" && raw.events.some(
                function (e) {
                  return e.category === "operation" &&
                    e.title ===
                      "Lesson approved by owner: " + hist.title &&
                    e.detail === "Owner approval recorded. " +
                      "Approval of a lesson is not a production " +
                      "change; production changes still require " +
                      "separate explicit authorization." &&
                    e.component === hist.component &&
                    Array.isArray(e.tags) &&
                    e.tags.length === hist.tags.length &&
                    e.tags.every(function (t, i) {
                      return t === hist.tags[i]; }) &&
                    e.outcome === "neutral" &&
                    e.rootCause === null && e.correction === null &&
                    e.prevention === hist.prevention &&
                    e.evidenceRef === hist.evidenceRef;
                })) stage = "approved";
          }
          if (stage !== importedStage) {
            importReport.stageDemoted.push(id);
            if (importedStage === "approved")
              importReport.approvalClaimsRejected.push(id);
          }
          /* Imported validation is caller-asserted; only
             historical report-backed lessons restore validated. */
          var apps = [];
          if (Array.isArray(l.applications)) {
            if (l.applications.length > 1000)
              importReport.applicationsTruncated +=
                l.applications.length - 1000;
            l.applications.slice(0, 1000).forEach(function (a) {
              var cleanApp = sanitizeApplication(a, false,
                importReport);
              if (cleanApp) apps.push(cleanApp);
              else importReport.droppedApplicationsInvalid++;
            });
          }
          var dedupedApps = dedupeApplications(apps);
          apps = dedupedApps.applications;
          importReport.duplicateApplicationsDropped +=
            dedupedApps.dropped;
          /* Support must resolve to failure/near-failure episodes
             present (matching the failure class when one is
             claimed): duplicate ids dedupe, ghost ids drop with
             disclosure. The orphan/retention rules below do NOT
             depend on the removable failureClass field: every
             non-historical lesson imports as a candidate, and a
             candidate with no resolving support confers no
             applications, confidence or retained disposition —
             stripping failureClass (or proposing a caller lesson)
             cannot bypass that. Historical report-backed lessons
             are the sole support-exempt class. Restrictive
             dispositions (quarantined/rejected/revised) stay. */
          var rawSupport = Array.isArray(l.supportEpisodeIds)
            ? l.supportEpisodeIds : [];
          var claimedSupport = rawSupport.filter(function (x) {
                return str(x, 160); })
                .map(function (x) { return x.trim(); });
          importReport.invalidSupportIdsDropped +=
            rawSupport.length - claimedSupport.length;
          if (claimedSupport.length > MAX_EPISODES) {
            importReport.supportIdsTruncated +=
              claimedSupport.length - MAX_EPISODES;
            claimedSupport = claimedSupport.slice(0, MAX_EPISODES);
          }
          var dedupedSupport = Array.from(new Set(claimedSupport));
          importReport.duplicateSupportIdsDropped +=
            claimedSupport.length - dedupedSupport.length;
          var lessonFailureClass =
            FAILURE_CATALOGUE[l.failureClass]
              ? l.failureClass : null;
          var resolvedSupport = dedupedSupport.filter(
            function (sid) {
              var ep = seenEpisode[sid];
              return !!ep &&
                (ep.outcome === "failure" ||
                  ep.outcome === "near-failure") &&
                (!lessonFailureClass ||
                  ep.failureClass === lessonFailureClass);
            });
          dedupedSupport.forEach(function (sid) {
            if (resolvedSupport.indexOf(sid) < 0 &&
                importReport.unresolvedSupportEpisodeIds
                  .indexOf(sid) < 0 &&
                importReport.unresolvedSupportEpisodeIds.length < 100)
              importReport.unresolvedSupportEpisodeIds.push(sid);
          });
          /* Historical restore strips loop fields: a historical
             lesson never legitimately carries a failureClass,
             prescription, trigger or support episodes (the loop
             mints a separate candidate), so imported ones are
             forged loop privilege on a validated lesson and are
             removed, disclosed. Canonical historical content
             (component/tags/evidence/occurredAt) is restored
             from the catalogue, not from imported bytes. */
          var failureClass = hist ? null : lessonFailureClass;
          var prescriptionActions = Array.isArray(
              l.prescriptionActions)
            ? l.prescriptionActions.filter(function (x) {
                return PRESCRIPTION_ACTIONS.indexOf(x) >= 0; }) : [];
          importReport.prescriptionActionsDropped +=
            (Array.isArray(l.prescriptionActions)
              ? l.prescriptionActions.length : 0) -
            prescriptionActions.length;
          var trigger = isObj(l.trigger) ? {
            operationKind: str(l.trigger.operationKind, 120),
            component: str(l.trigger.component, 120),
            tags: strList(l.trigger.tags, 24, 120) || [] } : null;
          /* A historical ID with altered canonical content is still
             a historical identity collision. Strip loop authority before
             the later seedHistorical() repair runs; the UI may retrieve
             lessons between import and seeding. */
          var historicalById = HISTORICAL.filter(function (h) {
            return h.id === id;
          })[0];
          var historicalCollision = !!historicalById && !hist;
          if (historicalCollision) {
            if (lessonFailureClass || prescriptionActions.length ||
                trigger || dedupedSupport.length ||
                l.candidateValidation !== undefined)
              importReport.historicalLoopFieldsStripped.push(id);
            prescriptionActions = [];
            trigger = null;
            resolvedSupport = [];
            dedupedSupport = [];
            lessonFailureClass = null;
            failureClass = null;
            l.candidateValidation = undefined;
            validVal = false;
            stage = "proposed";
          }
          if (hist) {
            if (lessonFailureClass || prescriptionActions.length ||
                trigger || dedupedSupport.length ||
                l.candidateValidation !== undefined)
              importReport.historicalLoopFieldsStripped.push(id);
            prescriptionActions = [];
            trigger = null;
            resolvedSupport = [];
            dedupedSupport = [];
            lessonFailureClass = null;
            l.candidateValidation = undefined;
            /* Exact canonical match remains independently validated. */
          }
          var disposition = ["retained", "revised", "quarantined",
            "rejected"].indexOf(l.disposition) >= 0
            ? l.disposition : null;
          if (!hist && resolvedSupport.length === 0 && apps.length) {
            importReport.orphanApplicationsDropped += apps.length;
            apps = [];
          }
          /* Retained is recomputed on import, never trusted: it
             survives only when the canonical consistency-checked
             applications still meet the evaluation retain
             criteria (>= MIN decisive successes, zero failures)
             and, for candidates, resolving support is present.
             Import never confers a retained disposition that was
             not claimed. Restrictive dispositions stay sticky. */
          if (disposition === "retained" &&
              !(retainedCriteriaMet(apps) &&
                (hist || resolvedSupport.length > 0))) {
            disposition = null;
            importReport.retainedDemoted.push(id);
            if (importReport.lessonsDemoted.indexOf(id) < 0)
              importReport.lessonsDemoted.push(id);
          }
          /* occurredAt: a valid supplied value is preserved; an
             invalid one, or a historical value that is not the
             catalogue date, is dropped/replaced with disclosure,
             never silently rewritten. */
          var occurredAt;
          if (hist) {
            occurredAt = hist.occurredAt;
            if (l.occurredAt !== undefined &&
                l.occurredAt !== hist.occurredAt)
              importReport.occurredAtDropped.push(id);
          } else if (l.occurredAt === undefined) {
            occurredAt = null;
          } else if (validTimestamp(l.occurredAt)) {
            occurredAt = l.occurredAt;
          } else {
            occurredAt = null;
            importReport.occurredAtDropped.push(id);
          }
          var rawUsed = Array.isArray(l.usedCaseIds)
            ? l.usedCaseIds : [];
          var usedCaseIds = rawUsed.filter(function (x) {
                return str(x, 120); })
              .map(function (x) { return x.trim(); });
          importReport.usedCaseIdsDropped +=
            rawUsed.length - usedCaseIds.length +
            Math.max(0, usedCaseIds.length - 2000);
          usedCaseIds = usedCaseIds.slice(-2000);
          /* Linkage consistency: supersededBy only on a revised
             lesson, supersedes only on a revision. A forged
             linkage field cannot exclude or re-parent a lesson. */
          var revision = Number.isInteger(l.revision) &&
            l.revision >= 0 ? l.revision : 0;
          var supersedes = str(l.supersedes, 160);
          var supersededBy = str(l.supersededBy, 160);
          if (supersededBy && disposition !== "revised") {
            supersededBy = null;
            importReport.linkageFieldsDropped++;
          }
          if (supersedes && revision === 0) {
            supersedes = null;
            importReport.linkageFieldsDropped++;
          }
          var ev = importedEvidence(l.evidenceClass,
            l.declaredEvidenceClass, l.sourceIdentity,
            l.declaredSourceIdentity, !!hist);
          var normalizedTags = hist ? hist.tags.slice()
            : strList(l.tags);
          var normalizedContradictions = stringRefs(l.contradictions);
          noteImportLoss(importReport, "tags", id, l.tags,
            normalizedTags);
          noteImportLoss(importReport, "contradictions", id,
            l.contradictions, normalizedContradictions);
          var clean = { id: id,
            title: hist ? hist.title : l.title,
            component: hist ? hist.component
              : str(l.component, 120) || "unspecified",
            tags: hist ? hist.tags.slice() : normalizedTags || [],
            rootCause: hist ? hist.rootCause
              : str(l.rootCause, 1000),
            correction: hist ? hist.correction
              : str(l.correction, 1000),
            prevention: hist ? hist.prevention : l.prevention,
            evidenceRef: hist ? hist.evidenceRef
              : str(l.evidenceRef, 300),
            occurredAt: occurredAt,
            stage: stage,
            validation: hist
              ? { source: "independent build report",
                  evidenceRef: hist.evidenceRef }
              : null,
            attempts: Number.isInteger(l.attempts) &&
              l.attempts >= 0 ? l.attempts : 0,
            usedCaseIds: usedCaseIds,
            applications: apps,
            /* Lesson Loop v1 fields, sanitised closed. Confidence
               is recomputed below, never imported as asserted. */
            failureClass: failureClass,
            prescriptionActions: prescriptionActions,
            trigger: trigger,
            supportEpisodeIds: resolvedSupport,
            evidenceClass: hist ? "independently-observed"
              : ev.evidenceClass,
            declaredEvidenceClass: hist
              ? "independently-observed" : ev.declaredEvidenceClass,
            sourceIdentity: hist ? "independent build report"
              : ev.sourceIdentity,
            declaredSourceIdentity: hist ? null
              : ev.declaredSourceIdentity,
            evidenceRefs: hist ? [hist.evidenceRef]
              : stringRefs(l.evidenceRefs) || [],
            uncertainty: hist ? null : str(l.uncertainty, 500),
            contradictions: normalizedContradictions || [],
            disposition: disposition,
            revision: revision,
            supersedes: supersedes,
            supersededBy: supersededBy,
            usedCaseIdsPruned: Number.isInteger(l.usedCaseIdsPruned) &&
              l.usedCaseIdsPruned >= 0 ? l.usedCaseIdsPruned : 0,
            confidence: 0 };
          clean.confidence = loopConfidence(clean);
          importReport.importedApplications += apps.length;
          /* Candidate record retained as unverified provenance
             only; it never restores a validated stage. A present
             but unusable record, and a dropped invalid `at`, are
             disclosed in the import report. */
          if (l.candidateValidation !== undefined) {
            if (!hist &&
                shapeValidValidation(l.candidateValidation) &&
                l.candidateValidation.validated === false &&
                l.candidateValidation.callerSuppliedCasesPassed ===
                  true) {
              if (l.candidateValidation.at !== undefined &&
                  !validTimestamp(l.candidateValidation.at))
                importReport.candidateValidationAtDropped.push(id);
              clean.candidateValidation = {
                treatmentN: l.candidateValidation.treatmentN,
                treatmentWins: l.candidateValidation.treatmentWins,
                treatmentRate: l.candidateValidation.treatmentRate,
                controlN: l.candidateValidation.controlN,
                controlWins: l.candidateValidation.controlWins,
                controlRate: l.candidateValidation.controlRate,
                improvement: l.candidateValidation.improvement,
                effectiveBar: typeof l.candidateValidation
                    .effectiveBar === "number" &&
                    isFinite(l.candidateValidation.effectiveBar)
                  ? l.candidateValidation.effectiveBar : 0.15,
                validated: false, callerSuppliedCasesPassed: true,
                status: "candidate-unverified",
                attempts: Number.isInteger(
                  l.candidateValidation.attempts)
                  ? l.candidateValidation.attempts : 0,
                caseProvenance: "caller-supplied cases (unverified)",
                at: validTimestamp(l.candidateValidation.at)
                  ? l.candidateValidation.at : null };
            } else {
              importReport.candidateValidationDropped.push(id);
            }
          }
          cleanLessons[id] = clean;
        });
        /* Negative evidence cannot be dropped or rewritten
           against a pinned state. Comparison is against the
           CANONICAL (import-sanitised) form of the pinned
           records, so re-importing this ledger's own export —
           whose mechanism/synthetic evidence classes downgrade
           on import by design — is not refused as a rewrite,
           while any real content change still is. */
        var canonicalLessons = null, canonicalEpisodes = null;
        if (pinnedLessons || pinnedEpisodes) {
          try {
            var canon = createLedger({ now: nowFn });
            if (canon.importState({ version: "clr-v1",
                events: clone(events), lessons: clone(lessons),
                lessonsDigest: hash(stable(lessons)),
                episodes: clone(episodes),
                episodesDigest: hash(stable(episodes)),
                head: head(), length: events.length }).ok) {
              canonicalLessons = canon._lessons();
              canonicalEpisodes = canon._episodes();
            }
          } catch (err) { /* fall back to raw pinned hashes */ }
        }
        function pinnedLessonHash(id) {
          return canonicalLessons && canonicalLessons[id]
            ? hash(stable(canonicalLessons[id]))
            : pinnedLessons[id];
        }
        if (pinnedLessons) {
          var dropped = Object.keys(pinnedLessons).filter(
            function (id) {
              if (!cleanLessons[id]) return true;
              var merged = clone(cleanLessons[id]);
              merged.attempts = Math.max(merged.attempts || 0,
                (lessons[id] && lessons[id].attempts) || 0);
              merged.usedCaseIds = Array.from(new Set(
                (merged.usedCaseIds || []).concat(
                  (lessons[id] && lessons[id].usedCaseIds) || [])));
              cleanLessons[id] = merged;
              var expect = pinnedLessonHash(id);
              return hash(stable(merged)) !== expect &&
                hash(stable(Object.assign({}, merged,
                  { stage: lessons[id] ? lessons[id].stage
                      : merged.stage }))) !== expect;
            });
          if (dropped.length)
            return refuse("import drops or rewrites pinned " +
              "lessons (" + dropped.join(", ") +
              "); negative evidence is preserved");
        }
        if (pinnedEpisodes) {
          var droppedEp = Object.keys(pinnedEpisodes).filter(
            function (id) {
              var found = cleanEpisodes.filter(function (e) {
                return e.id === id; })[0];
              if (!found) return true;
              var canonEp = canonicalEpisodes &&
                canonicalEpisodes.filter(function (e) {
                  return e.id === id; })[0];
              var expect = canonEp ? hash(stable(canonEp))
                : pinnedEpisodes[id];
              return hash(stable(found)) !== expect;
            });
          if (droppedEp.length)
            return refuse("import drops or rewrites pinned " +
              "episodes (" + droppedEp.join(", ") +
              "); negative evidence is preserved");
        }
        /* Events rebuilt clean: unknown/asserted fields stripped. */
        Object.keys(cleanLessons).forEach(function (id) {
          if (lessons[id] && Number.isInteger(lessons[id].attempts))
            cleanLessons[id].attempts = Math.max(
              cleanLessons[id].attempts, lessons[id].attempts);
        });
        events = raw.events.map(function (r) {
          return { seq: r.seq, at: r.at, prev: r.prev,
            hash: r.hash, category: r.category, title: r.title,
            detail: r.detail, component: r.component,
            tags: r.tags.slice(), outcome: r.outcome,
            rootCause: str(r.rootCause, 1000),
            correction: str(r.correction, 1000),
            prevention: str(r.prevention, 1000),
            evidenceRef: str(r.evidenceRef, 300) };
        });
        lessons = cleanLessons;
        episodes = cleanEpisodes;
        importReport.importedLessons =
          Object.keys(cleanLessons).length;
        importReport.summary = {
          tagsDropped: importReport.tagsDropped.length,
          contradictionsDropped:
            importReport.contradictionsDropped.length
        };
        refreshPins();
        return advisory({ imported: events.length,
          lessons: Object.keys(lessons).length,
          importReport: importReport });
    }
    var ledger = {
      capture: function (input) {
        if (events.length >= MAX_EVENTS)
          return refuse("ledger event cap reached (" + MAX_EVENTS +
            "); capture refused, nothing pruned silently");
        var ev = cleanEvent(clone(input));
        if (!ev) return refuse("invalid learning event: category, " +
          "title and detail are required; asserted verified/" +
          "approved/score fields are dropped");
        return advisory({ event: append(ev) });
      },
      seedHistorical: function () {
        var added = [];
        var neededEvents = HISTORICAL.filter(function (h) {
          var existing = lessons[h.id];
          return !existing || existing.prevention !== h.prevention ||
            existing.title !== h.title || existing.rootCause !== h.rootCause ||
            existing.correction !== h.correction || existing.evidenceRef !== h.evidenceRef;
        }).length;
        if (events.length + neededEvents > MAX_EVENTS)
          return refuse("ledger event cap reached (" + MAX_EVENTS +
            "); historical seed refused without mutation");
        HISTORICAL.forEach(function (h) {
          var existing = lessons[h.id];
          if (existing) {
            /* Never demote or wipe on reload: an approved (or
               validated) historical lesson keeps its stage,
               applications, attempts and loop fields. Only a
               content-collision copy is restored to historical
               content, preserving applications/attempts and
               dropping approval that was granted to other
               content. No event is appended when nothing changed,
               so panel load/seed is idempotent. */
            var contentMatches =
              existing.prevention === h.prevention &&
              existing.title === h.title &&
              existing.rootCause === h.rootCause &&
              existing.correction === h.correction &&
              existing.evidenceRef === h.evidenceRef;
            if (contentMatches) {
              if (existing.stage !== "validated" &&
                  existing.stage !== "approved") {
                existing.stage = "validated";
                existing.validation = {
                  source: "independent build report",
                  evidenceRef: h.evidenceRef };
              }
              return;
            }
            append({ category: h.category, title: h.title,
              detail: "Historical defect content restored over a " +
                "colliding copy; applications and attempts " +
                "preserved, approval of other content dropped.",
              component: h.component, tags: h.tags.slice(),
              outcome: "failure", rootCause: h.rootCause,
              correction: h.correction, prevention: h.prevention,
              evidenceRef: h.evidenceRef });
            lessons[h.id] = Object.assign({}, existing, {
              title: h.title, component: h.component,
              tags: h.tags.slice(), rootCause: h.rootCause,
              correction: h.correction, prevention: h.prevention,
              evidenceRef: h.evidenceRef, occurredAt: h.occurredAt,
              stage: "validated",
              validation: { source: "independent build report",
                evidenceRef: h.evidenceRef },
              /* Collision data is untrusted. Preserve usage history only;
                 never carry loop authority or imported provenance into a
                 report-backed historical lesson. */
              failureClass: null,
              prescriptionActions: [],
              trigger: null,
              supportEpisodeIds: [],
              candidateValidation: undefined,
              evidenceClass: "independently-observed",
              declaredEvidenceClass: "independently-observed",
              sourceIdentity: "independent build report",
              declaredSourceIdentity: null,
              evidenceRefs: [h.evidenceRef],
              uncertainty: null,
              contradictions: [],
              disposition: null,
              revision: 0,
              supersedes: null,
              supersededBy: null,
              usedCaseIdsPruned: 0,
              confidence: 0 });
            added.push(h.id);
            return;
          }
          append({ category: h.category, title: h.title,
            detail: "Historical defect recorded from project " +
              "reports. Root cause, correction and prevention " +
              "preserved so the failure class is recognized " +
              "before it recurs.",
            component: h.component, tags: h.tags.slice(),
            outcome: "failure", rootCause: h.rootCause,
            correction: h.correction, prevention: h.prevention,
            evidenceRef: h.evidenceRef });
          lessons[h.id] = { id: h.id, title: h.title,
            component: h.component, tags: h.tags.slice(),
            rootCause: h.rootCause, correction: h.correction,
            prevention: h.prevention, evidenceRef: h.evidenceRef,
            occurredAt: h.occurredAt, stage: "validated",
            validation: { source: "independent build report",
              evidenceRef: h.evidenceRef },
            attempts: 0, usedCaseIds: [], applications: [],
            failureClass: null, prescriptionActions: [],
            trigger: null, supportEpisodeIds: [],
            evidenceClass: "independently-observed",
            declaredEvidenceClass: "independently-observed",
            sourceIdentity: "independent build report",
            declaredSourceIdentity: null,
            evidenceRefs: [h.evidenceRef], uncertainty: null,
            contradictions: [], disposition: null, revision: 0,
            supersedes: null, supersededBy: null,
            usedCaseIdsPruned: 0, confidence: 0 };
          added.push(h.id);
        });
        refreshPins();
        return advisory({ seeded: added,
          note: "Seeded lessons are validated by their original " +
            "reports, not re-proven here; no promotion implied. " +
            "Existing approved lessons and applications are " +
            "preserved across reloads." });
      },
      proposeLesson: function (input) {
        if (events.length >= MAX_EVENTS)
          return refuse("ledger event cap reached (" + MAX_EVENTS +
            "); proposal refused without mutation");
        var raw = clone(input);
        if (!isObj(raw)) return refuse("lesson must be an object");
        var id = str(raw.id, 120), title = str(raw.title, 300);
        var prevention = str(raw.prevention, 1000);
        var tags = raw.tags === undefined ? [] : strList(raw.tags);
        if (!id || !title || !prevention || !tags ||
            id === "__proto__" || id === "constructor" ||
            id === "prototype")
          return refuse("lesson requires valid id, title, " +
            "prevention, tags");
        if (lessons[id]) return refuse("lesson id already exists");
        if (Object.keys(lessons).length >= MAX_LESSONS)
          return refuse("ledger lesson cap reached (" + MAX_LESSONS +
            "); proposal refused, nothing pruned silently");
        lessons[id] = { id: id, title: title,
          component: str(raw.component, 120) || "unspecified",
          tags: tags, rootCause: str(raw.rootCause, 1000),
          correction: str(raw.correction, 1000),
          prevention: prevention,
          evidenceRef: str(raw.evidenceRef, 300),
          stage: "proposed", validation: null, applications: [],
          attempts: 0, usedCaseIds: [], failureClass: null,
          prescriptionActions: [], trigger: null,
          supportEpisodeIds: [], evidenceClass: "caller-asserted",
          declaredEvidenceClass: "caller-asserted",
          sourceIdentity: "unspecified",
          declaredSourceIdentity: null, evidenceRefs: [],
          uncertainty: null, contradictions: [], disposition: null,
          revision: 0, supersedes: null, supersededBy: null,
          usedCaseIdsPruned: 0, confidence: 0 };
        append({ category: "operation",
          title: "Lesson proposed",
          detail: "Proposed lesson recorded: " + title +
            ". Not validated, not approved, not applied to production.",
          component: lessons[id].component, tags: tags,
          outcome: "neutral", rootCause: lessons[id].rootCause,
          correction: lessons[id].correction,
          prevention: prevention,
          evidenceRef: lessons[id].evidenceRef });
        return advisory({ lesson: clone(lessons[id]) });
      },
      /* Caller-supplied cases recomputed from raw outcomes only;
         passing caps at candidate/unverified (stage stays
         proposed). treatment/control: arrays of
         {caseId, success===true}. Case ids must be unique and
         disjoint across arms. */
      validateLesson: function (id, evidence) {
        if (events.length >= MAX_EVENTS)
          return refuse("ledger event cap reached (" + MAX_EVENTS +
            "); validation refused without mutation");
        var lesson = lessons[id];
        if (!lesson) return refuse("unknown lesson");
        if (lesson.stage !== "proposed" && lesson.stage !== "recorded")
          return refuse("lesson is " + lesson.stage +
            "; validation requires proposed stage");
        if (lessonExcluded(lesson))
          return refuse("lesson is " + lesson.disposition +
            "; validation refused");
        var raw = clone(evidence);
        if (!isObj(raw) || !Array.isArray(raw.treatment) ||
            !Array.isArray(raw.control))
          return refuse("validation requires raw treatment and " +
            "control case outcomes; asserted rates are refused");
        function arm(list, name) {
          if (list.length < 8 || list.length > 10000) return null;
          var ids = Object.create(null), wins = 0;
          for (var i = 0; i < list.length; i++) {
            var c = list[i];
            if (!isObj(c) || !str(c.caseId, 120) ||
                typeof c.success !== "boolean") return null;
            var cid = c.caseId.trim();
            if (ids[cid]) return null;
            ids[cid] = true;
            if (c.success === true) wins++;
          }
          return { n: list.length, wins: wins, ids: ids,
            rate: wins / list.length, name: name };
        }
        var t = arm(raw.treatment, "treatment");
        var c = arm(raw.control, "control");
        if (!t || !c) return refuse("each arm needs >=8 unique " +
          "cases with boolean success; duplicates refused");
        var overlap = Object.keys(t.ids).some(function (k) {
          return c.ids[k]; });
        var used = lesson.usedCaseIds || [];
        var reused = Object.keys(t.ids).concat(Object.keys(c.ids))
          .some(function (k) { return used.indexOf(k) >= 0; });
        if (reused) return refuse("validation case ids must be " +
          "fresh per attempt; retrying flipped outcomes refused");
        if (overlap) return refuse("treatment/control case ids " +
          "must be disjoint");
        var improvement = t.rate - c.rate;
        /* Multiplicity honesty: each prior attempt raises the
           bar, so retrying until a pass cannot manufacture a
           candidate at the base margin. */
        var effectiveBar = Math.min(0.5,
          0.15 + 0.05 * (lesson.attempts || 0));
        lesson.attempts = (lesson.attempts || 0) + 1;
        var usedAll = (lesson.usedCaseIds || [])
          .concat(Object.keys(t.ids), Object.keys(c.ids));
        if (usedAll.length > 2000)
          lesson.usedCaseIdsPruned =
            (lesson.usedCaseIdsPruned || 0) + usedAll.length - 2000;
        lesson.usedCaseIds = usedAll.slice(-2000);
        /* Cap (adversarial review): cases are caller-supplied with
           unverifiable provenance, so even a passing recomputation
           is candidate/unverified evidence only. It never sets
           stage validated, never enables approval/application.
           Arithmetic and provenance are retained on the record. */
        var record = { treatmentN: t.n, treatmentWins: t.wins,
          treatmentRate: t.rate, controlN: c.n,
          controlWins: c.wins, controlRate: c.rate,
          improvement: improvement,
          validated: false,
          callerSuppliedCasesPassed: improvement >= effectiveBar,
          effectiveBar: effectiveBar,
          status: "candidate-unverified",
          attempts: lesson.attempts,
          caseProvenance: "caller-supplied cases (unverified)",
          at: nowFn() };
        append({ category: "evaluation",
          title: boundedEventTitle(
            "Lesson caller-supplied cases " +
            (record.callerSuppliedCasesPassed
              ? "passed bar (candidate/unverified; stage stays proposed)"
              : "failed bar") + ": ", lesson.title),
          detail: "Recomputed from raw caller-supplied cases: " +
            "treatment " + t.wins + "/" + t.n + " vs control " +
            c.wins + "/" + c.n + "; improvement " +
            improvement.toFixed(4) + ". Case provenance " +
            "unverified; not validation.",
          component: lesson.component, tags: lesson.tags.slice(),
          outcome: record.callerSuppliedCasesPassed
            ? "neutral" : "failure",
          rootCause: null, correction: null,
          prevention: lesson.prevention,
          evidenceRef: lesson.evidenceRef });
        if (!record.callerSuppliedCasesPassed)
          return refuse("improvement below the " + effectiveBar +
            " effective bar (0.15 base + multiplicity) " +
            "over control; " +
            "lesson stays proposed and the failure is retained",
            { validation: record });
        lesson.candidateValidation = record;
        return advisory({ lesson: clone(lesson),
          validation: record,
          note: "caller-supplied cases passed the bar; candidate/" +
            "unverified only, stage stays proposed, not validated, " +
            "not approvable from caller cases" });
      },
      approveLesson: function (id, approval) {
        if (events.length >= MAX_EVENTS)
          return refuse("ledger event cap reached (" + MAX_EVENTS +
            "); approval refused without mutation");
        var lesson = lessons[id];
        if (!lesson) return refuse("unknown lesson");
        if (lesson.stage !== "validated")
          return refuse("only a validated lesson can be approved; " +
            "current stage " + lesson.stage);
        if (lessonExcluded(lesson))
          return refuse("lesson is " + lesson.disposition +
            "; approval refused");
        if (!isObj(approval) || approval.owner !== true)
          return refuse("approval requires owner === true exactly; " +
            "asserted/truthy approvals are refused");
        lesson.stage = "approved";
        append({ category: "operation",
          title: boundedEventTitle("Lesson approved by owner: ", lesson.title),
          detail: "Owner approval recorded. Approval of a lesson " +
            "is not a production change; production changes " +
            "still require separate explicit authorization.",
          component: lesson.component, tags: lesson.tags.slice(),
          outcome: "neutral", rootCause: null, correction: null,
          prevention: lesson.prevention,
          evidenceRef: lesson.evidenceRef });
        return advisory({ lesson: clone(lesson) });
      },
      /* Production self-modification is never this module's
         to grant, at any stage, with any asserted approval. */
      requestProductionChange: function () {
        return refuse("requires-owner-authorization: production " +
          "changes are never auto-applied by the learning system",
          { requiresOwnerAuthorization: true });
      },
      retrieve: function (query) {
        var q = isObj(clone(query)) ? clone(query) : {};
        var tags = Array.isArray(q.tags) ? q.tags : [];
        var text = (str(q.text, 500) || "").toLowerCase();
        /* Stage filter: only validated/approved lessons are
           prevention-grade. Candidates are returned only when
           explicitly requested, labelled candidate-unverified,
           and quarantined/rejected/superseded lessons never
           retrieve. */
        var includeCandidates = q.includeCandidates === true;
        var scored = Object.keys(lessons).filter(function (id) {
          var l = lessons[id];
          if (lessonExcluded(l)) return false;
          if (l.stage === "validated" || l.stage === "approved")
            return true;
          /* An orphan loop candidate (failureClass claimed, no
             resolving support) never retrieves, even as an
             advisory guard. */
          if (l.failureClass && resolvingSupport(l).length === 0)
            return false;
          return includeCandidates && l.stage === "proposed";
        }).map(function (id) {
          var l = lessons[id], score = 0;
          tags.forEach(function (t) {
            if (l.tags.indexOf(t) >= 0) score += 3; });
          if (q.component && l.component === q.component) score += 2;
          if (text && (l.title + " " + l.prevention).toLowerCase()
              .indexOf(text) >= 0) score += 1;
          var out = clone(l);
          out.candidateUnverified = l.stage === "proposed";
          return { lesson: out, score: score };
        }).filter(function (x) { return x.score > 0; })
          .sort(function (a, b) { return b.score - a.score; });
        retrievals.push({ at: nowFn(), query: clone(q),
          returned: scored.map(function (x) { return x.lesson.id; }) });
        if (retrievals.length > 200) {
          retrievals.shift(); retrievalsPruned++;
        }
        return advisory({ lessons: scored,
          retrievalLogged: true });
      },
      /* Retrieval BEFORE a related operation, plus weakness
         recognition against historical failure signatures. */
      beginOperation: function (input) {
        if (events.length >= MAX_EVENTS)
          return refuse("ledger event cap reached (" + MAX_EVENTS +
            "); operation refused without mutation");
        var raw = clone(input);
        if (!isObj(raw) || !str(raw.description, 500))
          return refuse("operation requires a description");
        var desc = raw.description.toLowerCase();
        var includeCandidates = raw.includeCandidates === true;
        var tags = raw.tags === undefined ? [] : strList(raw.tags);
        if (!tags) return refuse("operation tags must be strings");
        var recognized = [], candidateRecognized = [];
        SIGNATURES.forEach(function (sig) {
          var hit = sig.any.some(function (needle) {
            var re = new RegExp("(^|[^a-z])" +
              needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
              "([^a-z]|$)");
            return re.test(desc) || tags.indexOf(needle) >= 0 ||
              tags.indexOf(needle.trim()) >= 0;
          });
          var lesson = lessons[sig.lessonId];
          if (!hit || !lesson || lessonExcluded(lesson)) return;
          var entry = { lessonId: sig.lessonId,
            prevention: lesson.prevention, stage: lesson.stage };
          if (lesson.stage === "validated" ||
              lesson.stage === "approved") recognized.push(entry);
          else if (includeCandidates)
            candidateRecognized.push(entry);
        });
        /* Dynamic Lesson Loop matches: trigger operationKind /
           component / tags. Candidate matches are advisory guards
           only; they never set applyPrevention. */
        Object.keys(lessons).forEach(function (id) {
          var l = lessons[id];
          if (!l.failureClass || lessonExcluded(l)) return;
          /* Orphan candidate: no resolving support, no guard. */
          if (isCandidate(l) && resolvingSupport(l).length === 0)
            return;
          var trig = l.trigger || {};
          var hit = (raw.operationKind &&
              trig.operationKind === raw.operationKind) ||
            (raw.component && trig.component === raw.component &&
              (trig.tags || []).some(function (t) {
                return tags.indexOf(t) >= 0; })) ||
            (trig.tags || []).filter(function (t) {
              return tags.indexOf(t) >= 0; }).length >= 2;
          if (!hit) return;
          var entry = { lessonId: id, prevention: l.prevention,
            stage: l.stage, failureClass: l.failureClass,
            prescriptionActions: (l.prescriptionActions || []).slice(),
            candidateUnverified: l.stage === "proposed" };
          var governed = l.stage === "validated" ||
            l.stage === "approved";
          if (!governed && !includeCandidates) return;
          var list = governed ? recognized : candidateRecognized;
          if (!list.some(function (r) { return r.lessonId === id; }))
            list.push(entry);
        });
        var found = ledger.retrieve({ tags: tags,
          component: raw.component, text: raw.description,
          includeCandidates: includeCandidates });
        append({ category: "operation",
          title: "Operation begun: " + raw.description.slice(0, 200),
          detail: "Lessons retrieved before operation: " +
            summarizeIds(found.lessons.map(function (x) {
              return { lessonId: x.lesson.id }; }), 420) +
            ". Recognized validated weakness classes: " +
            summarizeIds(recognized, 420) +
            ". Candidate advisory guards (unverified, not " +
            "prevention): " + summarizeIds(candidateRecognized, 420) + ".",
          component: str(raw.component, 120) || "unspecified",
          tags: tags.slice(0, 24), outcome: "neutral",
          rootCause: null, correction: null, prevention: null,
          evidenceRef: null });
        return advisory({ recognized: recognized,
          candidateRecognized: candidateRecognized,
          advisoryGuards: candidateRecognized,
          lessons: found.lessons,
          applyPrevention: recognized.length > 0 });
      },
      recordApplication: function (lessonId, input) {
        if (events.length >= MAX_EVENTS)
          return refuse("ledger event cap reached (" + MAX_EVENTS +
            "); application refused without mutation");
        var lesson = lessons[lessonId];
        if (!lesson) return refuse("unknown lesson");
        if (lesson.stage !== "validated" &&
            lesson.stage !== "approved")
          return refuse("only validated/approved lessons can " +
            "record applications; stage " + lesson.stage);
        if (lessonExcluded(lesson))
          return refuse("lesson is " + lesson.disposition +
            "; applications refused");
        if (lesson.applications.length >= 1000)
          return refuse("application record cap reached");
        var raw = clone(input);
        if (!isObj(raw) || typeof raw.success !== "boolean" ||
            !str(raw.context, 500))
          return refuse("application requires context and " +
            "boolean success");
        if (raw.at !== undefined && !validTimestamp(raw.at))
          return refuse("application timestamp invalid or " +
            "far-future; refused, never silently rewritten");
        /* A valid supplied timestamp is preserved exactly;
           only an absent one means now. */
        var rec = { at: raw.at !== undefined ? raw.at : nowFn(),
          context: raw.context,
          idempotencyKey: str(raw.idempotencyKey, 160),
          success: raw.success === true,
          outcome: raw.success ? "success" : "failure" };
        var dupLegacy = lesson.applications.filter(function (a) {
          return applicationFingerprint(a) ===
            applicationFingerprint(rec) ||
            (rec.idempotencyKey &&
              a.idempotencyKey === rec.idempotencyKey);
        })[0];
        if (dupLegacy) {
          if (dupLegacy.context !== rec.context ||
              (dupLegacy.outcome || (dupLegacy.success
                ? "success" : "failure")) !== rec.outcome)
            return refuse("idempotency key already recorded " +
              "with a different context/outcome; refused");
          return advisory({ application: clone(dupLegacy),
            applications: lesson.applications.length,
            duplicate: true,
            note: "duplicate application ignored (idempotent)" });
        }
        lesson.applications.push(rec);
        append({ category: "operation",
          title: boundedEventTitle("Lesson applied: ", lesson.title),
          detail: raw.context + " Outcome: " +
            (rec.success ? "success" : "failure") + ".",
          component: lesson.component, tags: lesson.tags.slice(),
          outcome: rec.success ? "success" : "failure",
          rootCause: null, correction: null,
          prevention: lesson.prevention,
          evidenceRef: lesson.evidenceRef });
        return advisory({ application: rec,
          applications: lesson.applications.length });
      },
      /* ---- Lesson Loop v1 ---- */
      captureEpisode: function (input) {
        if (events.length >= MAX_EVENTS)
          return refuse("ledger event cap reached (" + MAX_EVENTS +
            "); episode capture refused without mutation");
        var token = isObj(input) ? input.mechanismToken : null;
        var raw = clone(input);
        if (!isObj(raw)) return refuse("episode must be an object");
        if (!FAILURE_CATALOGUE[raw.failureClass])
          return refuse("episode failureClass must be in the " +
            "closed catalogue: " +
            Object.keys(FAILURE_CATALOGUE).join(", "));
        if (["failure", "near-failure", "success", "neutral"]
            .indexOf(raw.outcome) < 0)
          return refuse("episode outcome must be failure, " +
            "near-failure, success or neutral");
        if (!str(raw.detail, 2000))
          return refuse("episode requires substantive detail");
        if (episodes.length >= MAX_EPISODES)
          return refuse("ledger episode cap reached (" +
            MAX_EPISODES + "); capture refused, nothing pruned");
        /* A supplied timestamp must be parseable and not
           far-future (event bound); invalid is refused, never
           silently rewritten to now. Absent means now. */
        if (raw.at !== undefined && !validTimestamp(raw.at))
          return refuse("episode timestamp invalid or " +
            "far-future; refused, never silently rewritten");
        var ec = evidenceClassOf(raw, token);
        var at = raw.at !== undefined ? raw.at : nowFn();
        var refs = stringRefs(raw.evidenceRefs);
        var contradictions = stringRefs(raw.contradictions);
        if (!refs || !contradictions)
          return refuse("evidenceRefs/contradictions must be " +
            "string lists");
        var facts = isObj(raw.observedFacts) ? raw.observedFacts : {};
        var ep = { id: str(raw.id, 160) ||
            "episode-" + hash(stable([at, raw.failureClass,
              raw.detail, episodes.length])) + "-" +
              (episodes.length + 1),
          at: at,
          operationKind: str(raw.operationKind, 120) || "unspecified",
          component: str(raw.component, 120) || "unspecified",
          failureClass: raw.failureClass, outcome: raw.outcome,
          detail: raw.detail.trim(),
          evidenceClass: ec.effective,
          declaredEvidenceClass: ec.declared,
          sourceIdentity: ec.sourceIdentity,
          declaredSourceIdentity: ec.declaredSourceIdentity,
          evidenceRefs: refs,
          confidence: boundedConfidence(raw.confidence),
          uncertainty: str(raw.uncertainty, 500),
          contradictions: contradictions,
          triggerTags: strList(raw.triggerTags, 24, 120) || [],
          observedFacts: {
            persistOk: typeof facts.persistOk === "boolean"
              ? facts.persistOk : null,
            persistResultChecked:
              typeof facts.persistResultChecked === "boolean"
                ? facts.persistResultChecked : null,
            surfaced: typeof facts.surfaced === "boolean"
              ? facts.surfaced : null,
            readbackVerified:
              typeof facts.readbackVerified === "boolean"
                ? facts.readbackVerified : null,
            errorReason: str(facts.errorReason, 200) } };
        if (episodes.some(function (e) { return e.id === ep.id; }))
          return refuse("episode id already exists");
        episodes.push(ep);
        append({ category: ep.outcome === "failure" ? "failure"
            : ep.outcome === "near-failure" ? "near-failure"
            : "operation",
          title: "Episode captured: " + ep.failureClass,
          detail: ep.detail + " Evidence class " +
            ep.evidenceClass + " (declared " +
            ep.declaredEvidenceClass + ", source " +
            ep.sourceIdentity + ").",
          component: ep.component,
          tags: ep.triggerTags.slice(0, 24),
          outcome: ep.outcome === "success" ? "success"
            : ep.outcome,
          rootCause: null, correction: null, prevention: null,
          evidenceRef: ep.evidenceRefs[0] || null });
        refreshPins();
        return advisory({ episode: clone(ep) });
      },
      proposeLessonFromEpisode: function (episodeId) {
        if (events.length >= MAX_EVENTS)
          return refuse("ledger event cap reached (" + MAX_EVENTS +
            "); episode lesson proposal refused without mutation");
        var ep = episodes.filter(function (e) {
          return e.id === episodeId; })[0];
        if (!ep) return refuse("unknown episode");
        if (ep.outcome !== "failure" && ep.outcome !== "near-failure")
          return refuse("candidate lesson requires a failure or " +
            "near-failure episode; outcome was " + ep.outcome);
        var cat = FAILURE_CATALOGUE[ep.failureClass];
        var id = "lesson-" + ep.failureClass + "-" +
          ep.component.toLowerCase().replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "").slice(0, 60);
        var existing = lessons[id];
        if (existing && existing.failureClass !== ep.failureClass)
          return refuse("lesson id " + id + " already exists " +
            "without this failure class; a caller/historical " +
            "lesson cannot acquire episode support or loop " +
            "standing by id collision");
        if (existing && !lessonExcluded(existing)) {
          if (existing.supportEpisodeIds.indexOf(ep.id) < 0)
            existing.supportEpisodeIds.push(ep.id);
          ep.contradictions.forEach(function (c) {
            if (existing.contradictions.indexOf(c) < 0)
              existing.contradictions.push(c);
          });
          existing.confidence = loopConfidence(existing);
          append({ category: "operation",
            title: boundedEventTitle(
            "Candidate lesson supported by episode: ", existing.title),
            detail: "Episode " + ep.id + " (" + ep.evidenceClass +
              ") supports candidate lesson " + id +
              "; stage stays proposed, unvalidated.",
            component: ep.component, tags: existing.tags.slice(),
            outcome: "neutral", rootCause: existing.rootCause,
            correction: existing.correction,
            prevention: existing.prevention,
            evidenceRef: ep.evidenceRefs[0] || null });
          refreshPins();
          return advisory({ lesson: clone(existing),
            supported: true, candidateUnverified: true });
        }
        if (existing && lessonExcluded(existing))
          return refuse("lesson " + id + " is " +
            existing.disposition + "; a new episode does not " +
            "resurrect it (revise via evaluateLesson/owner)");
        if (Object.keys(lessons).length >= MAX_LESSONS)
          return refuse("ledger lesson cap reached (" + MAX_LESSONS +
            "); proposal refused, nothing pruned silently");
        var lesson = { id: id, title: cat.title,
          component: ep.component, tags: cat.tags.slice(),
          rootCause: cat.rootCause, correction: cat.correction,
          prevention: cat.prevention,
          evidenceRef: ep.evidenceRefs[0] || null,
          occurredAt: ep.at, stage: "proposed", validation: null,
          attempts: 0, usedCaseIds: [], applications: [],
          failureClass: ep.failureClass,
          prescriptionActions: cat.actions.slice(),
          trigger: { operationKind: ep.operationKind,
            component: ep.component,
            tags: Array.from(new Set(cat.tags.concat(
              ep.triggerTags))) },
          supportEpisodeIds: [ep.id],
          evidenceClass: ep.evidenceClass,
          declaredEvidenceClass: ep.declaredEvidenceClass,
          sourceIdentity: ep.sourceIdentity,
          declaredSourceIdentity: ep.declaredSourceIdentity || null,
          evidenceRefs: ep.evidenceRefs.slice(),
          uncertainty: ep.uncertainty ||
            "Single-episode candidate; transfer and effect " +
            "unproven until held-out evaluation.",
          contradictions: ep.contradictions.slice(),
          disposition: null, revision: 0, supersedes: null,
          supersededBy: null, usedCaseIdsPruned: 0, confidence: 0 };
        lesson.confidence = loopConfidence(lesson);
        lessons[id] = lesson;
        append({ category: "operation",
          title: boundedEventTitle(
            "Candidate lesson proposed from episode: ", cat.title),
          detail: "Derived from episode " + ep.id + " (" +
            ep.evidenceClass + ", source " + ep.sourceIdentity +
            ") via the closed failure-class catalogue. Candidate/" +
            "unverified: not validated, does not drive prevention.",
          component: ep.component, tags: cat.tags.slice(),
          outcome: "neutral", rootCause: cat.rootCause,
          correction: cat.correction, prevention: cat.prevention,
          evidenceRef: lesson.evidenceRef });
        refreshPins();
        return advisory({ lesson: clone(lesson),
          candidateUnverified: true });
      },
      recordLessonApplication: function (lessonId, input) {
        if (events.length >= MAX_EVENTS)
          return refuse("ledger event cap reached (" + MAX_EVENTS +
            "); application outcome refused without mutation");
        var lesson = lessons[lessonId];
        if (!lesson) return refuse("unknown lesson");
        if (lessonExcluded(lesson))
          return refuse("lesson is " + lesson.disposition +
            "; applications refused");
        /* Support is required at application for candidates:
           an orphan/caller lesson with no resolving failure
           episode cannot accumulate application outcomes toward
           a retained disposition. */
        if (isCandidate(lesson) &&
            resolvingSupport(lesson).length === 0)
          return refuse("candidate lesson has no resolving " +
            "support episode; applications refused until a " +
            "recorded failure episode supports it");
        if (lesson.applications.length >= 1000)
          return refuse("application record cap reached");
        var token = isObj(input) ? input.mechanismToken : null;
        var raw = clone(input);
        if (!isObj(raw) || !str(raw.context, 500) ||
            ["success", "failure", "near-failure", "neutral"]
              .indexOf(raw.outcome) < 0)
          return refuse("application requires context and " +
            "outcome success/failure/near-failure/neutral");
        if (raw.at !== undefined && !validTimestamp(raw.at))
          return refuse("application timestamp invalid or " +
            "far-future; refused, never silently rewritten");
        var ec = evidenceClassOf(raw, token);
        var rec = sanitizeApplication({
          /* Valid supplied timestamp preserved exactly. */
          at: raw.at !== undefined ? raw.at : nowFn(),
          context: raw.context,
          idempotencyKey: str(raw.idempotencyKey, 160),
          success: raw.outcome === "success",
          outcome: raw.outcome, evidenceClass: ec.effective,
          declaredEvidenceClass: ec.declared,
          sourceIdentity: ec.sourceIdentity,
          declaredSourceIdentity: ec.declaredSourceIdentity,
          evidenceRefs: stringRefs(raw.evidenceRefs) || [],
          actionsTaken: raw.actionsTaken,
          baselineActions: raw.baselineActions,
          candidate: lesson.stage === "proposed" },
          ec.mechanismHonoured);
        if (!rec)
          return refuse("application record invalid " +
            "(timestamp bound); refused");
        /* Idempotency: retrying the same application outcome
           (same key, or exact same content without a key)
           records it once. A reused key with a different
           context/outcome is a conflict, refused. */
        var dup = lesson.applications.filter(function (a) {
          return applicationFingerprint(a) ===
              applicationFingerprint(rec) ||
            (rec.idempotencyKey &&
              a.idempotencyKey === rec.idempotencyKey);
        })[0];
        if (dup) {
          if (dup.context !== rec.context ||
              dup.outcome !== rec.outcome)
            return refuse("idempotency key already recorded " +
              "with a different context/outcome; refused");
          return advisory({ application: clone(dup),
            applications: lesson.applications.length,
            duplicate: true, stage: lesson.stage,
            candidateUnverified: lesson.stage === "proposed",
            note: "duplicate application ignored (idempotent); " +
              "supply a distinct idempotencyKey for a genuinely " +
              "distinct identical operation" });
        }
        lesson.applications.push(rec);
        (stringRefs(raw.contradictions) || []).forEach(function (c) {
          if (lesson.contradictions.indexOf(c) < 0)
            lesson.contradictions.push(c);
        });
        lesson.confidence = loopConfidence(lesson);
        append({ category: "operation",
          title: boundedEventTitle("Lesson application outcome: ", lesson.title),
          detail: raw.context + " Outcome: " + raw.outcome +
            " (stage " + lesson.stage + ", evidence " +
            rec.evidenceClass + ", material change " +
            (rec.materialChange ? "yes" : "no") +
            "). Application outcomes never validate a lesson.",
          component: lesson.component, tags: lesson.tags.slice(),
          outcome: raw.outcome === "success" ? "success"
            : raw.outcome === "failure" ? "failure"
            : raw.outcome === "near-failure" ? "near-failure"
            : "neutral",
          rootCause: null, correction: null,
          prevention: lesson.prevention,
          evidenceRef: rec.evidenceRefs[0] || lesson.evidenceRef });
        refreshPins();
        return advisory({ application: clone(rec),
          applications: lesson.applications.length,
          stage: lesson.stage,
          candidateUnverified: lesson.stage === "proposed" });
      },
      evaluateLesson: function (lessonId, input) {
        if (events.length >= MAX_EVENTS)
          return refuse("ledger event cap reached (" + MAX_EVENTS +
            "); evaluation refused without mutation");
        var lesson = lessons[lessonId];
        if (!lesson) return refuse("unknown lesson");
        var raw = isObj(clone(input)) ? clone(input) : {};
        var ownerDirected = ["revised", "quarantined", "rejected"]
          .indexOf(raw.disposition) >= 0;
        if (ownerDirected && raw.owner !== true)
          return refuse("owner-directed disposition requires " +
            "owner === true exactly; asserted disposition refused");
        var apps = lesson.applications || [];
        var counts = applicationCounts(apps);
        var succ = counts.successes;
        var fail = counts.failures;
        /* Sticky disposition: quarantined/rejected/revised is
           never resurrected or loosened by re-evaluation. The
           only exits are owner-directed revise (supersede with
           a fresh candidate) and, from quarantine, owner reject. */
        var current = lesson.disposition;
        if (current === "quarantined" || current === "rejected" ||
            current === "revised") {
          var allowed = raw.owner === true &&
            ((raw.disposition === "revised" &&
              current !== "revised") ||
             (current === "quarantined" &&
              (raw.disposition === "rejected" ||
               raw.disposition === "quarantined")));
          if (!allowed) {
            if (raw.disposition !== undefined)
              return refuse("lesson disposition " + current +
                " is sticky; evaluation cannot resurrect or " +
                "loosen it (owner === true may revise to " +
                "supersede" + (current === "quarantined"
                  ? " or reject" : "") + ")");
            return advisory({ disposition: current, sticky: true,
              stage: lesson.stage, successes: succ,
              failures: fail,
              note: "sticky disposition preserved; evaluation " +
                "does not resurrect a quarantined/rejected/" +
                "revised lesson, stage unchanged" });
          }
        }
        var disposition, basis;
        if (ownerDirected) {
          disposition = raw.disposition;
          basis = "owner-directed (owner === true)";
        } else if (isCandidate(lesson) &&
            resolvingSupport(lesson).length === 0) {
          /* Support is required at evaluation for candidates:
             no disposition (retained or otherwise) is computed
             for an orphan/caller lesson, whatever applications
             it somehow carries. Owner-directed restrictive
             disposition above remains available. */
          return advisory({
            disposition: "insufficient-evidence",
            currentDisposition: current || null,
            stage: lesson.stage, successes: succ, failures: fail,
            decisiveApplications: succ + fail,
            supportRequired: true,
            minEvaluationApplications:
              MIN_EVALUATION_APPLICATIONS,
            note: "candidate lesson has no resolving support " +
              "episode; no disposition computed or written, " +
              "stage unchanged" });
        } else if (succ + fail < MIN_EVALUATION_APPLICATIONS) {
          /* Below the defined N of decisive applications no
             disposition is computed or written: a single
             failure (the production hook evaluates after every
             application) must not auto-quarantine the lesson
             and stop the loop accumulating evidence. Owner
             quarantine above is unaffected and stays sticky. */
          return advisory({
            disposition: "insufficient-evidence",
            currentDisposition: current || null,
            stage: lesson.stage, successes: succ, failures: fail,
            decisiveApplications: succ + fail,
            minEvaluationApplications:
              MIN_EVALUATION_APPLICATIONS,
            note: "fewer than " + MIN_EVALUATION_APPLICATIONS +
              " decisive (success+failure) applications; no " +
              "disposition computed or written, lesson remains " +
              "applicable, stage unchanged" });
        } else if (fail >= 3 && fail > succ) {
          disposition = "rejected";
          basis = "failures " + fail + " > successes " + succ +
            " over " + (succ + fail) + " decisive applications";
        } else if (fail >= 2 && fail > succ) {
          /* Quarantine only on repeated failure dominating
             successes at/above the evaluation N. */
          disposition = "quarantined";
          basis = "repeated failures " + fail +
            " > successes " + succ + ", contradictions " +
            lesson.contradictions.length;
        } else if (lesson.contradictions.length >= 2 &&
            fail >= 1 && fail >= succ) {
          disposition = "quarantined";
          basis = "failures " + fail + ", successes " + succ +
            ", contradictions " + lesson.contradictions.length;
        } else if (fail >= 1 && succ >= 1) {
          disposition = "revised";
          basis = "mixed outcomes: successes " + succ +
            ", failures " + fail;
        } else if (succ >= MIN_EVALUATION_APPLICATIONS &&
            fail === 0) {
          disposition = "retained";
          basis = "successes " + succ + ", failures 0";
        } else {
          return advisory({
            disposition: "insufficient-evidence",
            currentDisposition: current || null,
            stage: lesson.stage, successes: succ, failures: fail,
            decisiveApplications: succ + fail,
            minEvaluationApplications:
              MIN_EVALUATION_APPLICATIONS,
            note: "no disposition criteria met; stage unchanged" });
        }
        var revisedLesson = null;
        if (disposition === "revised") {
          var revision = (lesson.revision || 0) + 1;
          var newId = lessonId.replace(/-r\d+$/, "") +
            "-r" + revision;
          if (lessons[newId])
            return refuse("revision id already exists: " + newId);
          revisedLesson = clone(lesson);
          revisedLesson.id = newId;
          revisedLesson.stage = "proposed";
          revisedLesson.validation = null;
          revisedLesson.applications = [];
          revisedLesson.disposition = null;
          revisedLesson.revision = revision;
          revisedLesson.supersedes = lessonId;
          revisedLesson.supersededBy = null;
          revisedLesson.confidence = loopConfidence(revisedLesson);
          lessons[newId] = revisedLesson;
          lesson.supersededBy = newId;
        }
        lesson.disposition = disposition;
        lesson.confidence = loopConfidence(lesson);
        append({ category: "evaluation",
          title: boundedEventTitle(
            "Lesson evaluated (" + disposition + "): ", lesson.title),
          detail: "Disposition " + disposition + " from " + basis +
            ". Stage stays " + lesson.stage +
            "; evaluation never validates or promotes." +
            (revisedLesson ? " Superseded by candidate " +
              revisedLesson.id + "." : ""),
          component: lesson.component, tags: lesson.tags.slice(),
          outcome: disposition === "retained" ? "success"
            : disposition === "rejected" ? "failure" : "neutral",
          rootCause: null, correction: null,
          prevention: lesson.prevention,
          evidenceRef: lesson.evidenceRef });
        refreshPins();
        return advisory({ disposition: disposition, basis: basis,
          stage: lesson.stage, successes: succ, failures: fail,
          lesson: clone(lesson),
          revisedLesson: revisedLesson ? clone(revisedLesson) : null,
          candidateUnverified: lesson.stage === "proposed" });
      },
      verify: function () { return advisory(verifyChain(events)); },
      exportState: function () {
        return advisory({ state: { version: "clr-v1",
          events: clone(events), lessons: clone(lessons),
          lessonsDigest: hash(stable(lessons)),
          episodes: clone(episodes),
          episodesDigest: hash(stable(episodes)),
          head: head(), length: events.length } });
      },
      importState: function (input) {
        try { return importStateInner(input); }
        catch (err) {
          return refuse("malformed ledger state refused: " +
            String(err && err.message || err).slice(0, 200));
        }
      },
      status: function () {
        var byStage = {};
        STAGES.forEach(function (s) { byStage[s] = 0; });
        Object.keys(lessons).forEach(function (id) {
          byStage[lessons[id].stage]++; });
        var byCategory = {};
        events.forEach(function (e) {
          byCategory[e.category] = (byCategory[e.category] || 0) + 1;
        });
        var byDisposition = {};
        Object.keys(lessons).forEach(function (id) {
          var d = lessons[id].disposition || "none";
          byDisposition[d] = (byDisposition[d] || 0) + 1; });
        return advisory({ events: events.length,
          lessons: Object.keys(lessons).length, byStage: byStage,
          byDisposition: byDisposition,
          episodes: episodes.length,
          byCategory: byCategory, retrievals: retrievals.length,
          retrievalsPruned: retrievalsPruned,
          head: head(), chainValid: verifyChain(events).ok });
      },
      _events: function () { return clone(events); },
      _lessons: function () { return clone(lessons); },
      _episodes: function () { return clone(episodes); }
    };
    return ledger;
  }


  /* ---- Lesson Loop v1 writer: Step 1-standard CLR store ----
     Merge rival + local ledger states against the loaded
     baseline: event chains merge append-only (rival chain kept,
     local post-baseline events re-chained onto it, exact
     duplicates deduped), lessons merge by id with monotone /
     restrictive accounting (attempts max, usedCaseIds and
     support/contradictions unioned, applications unioned,
     most restrictive disposition/stage wins), episodes unioned
     by id (divergent same-id episode keeps rival and is counted
     as a conflict, never silently overwritten). */
  function mergeLedgerStates(base, ours, rival) {
    var conflicts = 0;
    var applicationLosses = [];
    var baseLen = base && Array.isArray(base.events)
      ? base.events.length : 0;
    var events = clone(rival.events || []);
    var seenEvent = Object.create(null);
    events.forEach(function (e) {
      seenEvent[stable([e.at, e.category, e.title, e.detail,
        e.component, e.tags, e.outcome])] = true;
    });
    (ours.events || []).slice(baseLen).forEach(function (e) {
      var key = stable([e.at, e.category, e.title, e.detail,
        e.component, e.tags, e.outcome]);
      if (seenEvent[key]) return;
      seenEvent[key] = true;
      var rec = clone(e);
      rec.seq = events.length + 1;
      rec.prev = events.length
        ? events[events.length - 1].hash : "genesis";
      rec.hash = hash(stable([rec.seq, rec.at, rec.prev,
        rec.category, rec.title, rec.detail, rec.component,
        rec.tags, rec.outcome, rec.rootCause, rec.correction,
        rec.prevention, rec.evidenceRef]));
      events.push(rec);
    });
    var stageRank = { recorded: 0, proposed: 1, validated: 2,
      approved: 3 };
    var dispRank = { retained: 0, revised: 1, quarantined: 2,
      rejected: 3 };
    function mergeLesson(o, r) {
      if (!o) return clone(r);
      if (!r) return clone(o);
      if (stable(o) === stable(r)) return clone(o);
      var winner = clone(
        (stageRank[o.stage] || 0) >= (stageRank[r.stage] || 0)
          ? o : r);
      winner.attempts = Math.max(o.attempts || 0, r.attempts || 0);
      winner.usedCaseIds = Array.from(new Set(
        (o.usedCaseIds || []).concat(r.usedCaseIds || [])));
      winner.usedCaseIdsPruned = Math.max(
        o.usedCaseIdsPruned || 0, r.usedCaseIdsPruned || 0);
      /* Unioned applications are re-sanitised canonical.
         Failures receive retention priority; within each class,
         newest timestamps win, with stable content tie-breaks.
         Every item beyond the cap is recorded as a merge loss. */
      var dedupedMergedApps = dedupeApplications(
        clone((r.applications || []).concat(
          o.applications || [])).map(function (a) {
            return sanitizeApplication(a);
          }).filter(Boolean));
      var allMergedApps = dedupedMergedApps.applications;
      function appOrder(a, b) {
        var at = Date.parse(a.at), bt = Date.parse(b.at);
        if (at !== bt) return at - bt;
        var ak = stable(a), bk = stable(b);
        return ak < bk ? -1 : ak > bk ? 1 : 0;
      }
      var orderedFailures = allMergedApps.filter(function (a) {
        return a.outcome === "failure";
      }).sort(appOrder);
      var orderedOthers = allMergedApps.filter(function (a) {
        return a.outcome !== "failure";
      }).sort(appOrder);
      var droppedApps = [];
      if (allMergedApps.length > 1000) {
        var keepFailures = orderedFailures.slice(-1000);
        var remainingSlots = Math.max(0, 1000 - keepFailures.length);
        var keepOthers = remainingSlots > 0
          ? orderedOthers.slice(-remainingSlots) : [];
        var keepApps = keepFailures.concat(keepOthers).sort(appOrder);
        var keepFingerprints = Object.create(null);
        keepApps.forEach(function (a) {
          keepFingerprints[stable(a)] = true;
        });
        droppedApps = allMergedApps.filter(function (a) {
          return !keepFingerprints[stable(a)];
        });
        winner.applications = keepApps;
      } else {
        winner.applications = allMergedApps.slice().sort(appOrder);
      }
      if (dedupedMergedApps.dropped || droppedApps.length) {
        applicationLosses.push({
          lessonId: winner.id,
          duplicatesDropped: dedupedMergedApps.dropped,
          droppedTotal: droppedApps.length,
          droppedFailures: droppedApps.filter(function (a) {
            return a.outcome === "failure";
          }).length,
          retained: winner.applications.length,
          mergeLimit: 1000
        });
      }
      ["supportEpisodeIds", "contradictions", "evidenceRefs"]
        .forEach(function (k) {
          winner[k] = Array.from(new Set(
            (o[k] || []).concat(r[k] || [])));
        });
      var od = o.disposition, rd = r.disposition;
      winner.disposition = !od ? rd : !rd ? od
        : (dispRank[od] || 0) >= (dispRank[rd] || 0) ? od : rd;
      /* Orphan/retention rules apply at merge too, independent
         of failureClass: a non-historical lesson with no support
         ids keeps no applications, and retained is recomputed
         from the merged canonical applications (a rival failure
         application demotes a retained claim). The merged
         import then re-checks support resolution. */
      var isHist = HISTORICAL.some(function (h) {
        return h.id === winner.id; });
      if (!isHist && !(winner.supportEpisodeIds || []).length)
        winner.applications = [];
      if (winner.disposition === "retained" &&
          !(retainedCriteriaMet(winner.applications) &&
            (isHist ||
              (winner.supportEpisodeIds || []).length > 0)))
        winner.disposition = null;
      winner.supersededBy = o.supersededBy || r.supersededBy || null;
      winner.revision = Math.max(o.revision || 0, r.revision || 0);
      winner.confidence = loopConfidence(winner);
      return winner;
    }
    var lessons = Object.create(null);
    var ids = Object.create(null);
    [rival.lessons || {}, ours.lessons || {}].forEach(function (m) {
      Object.keys(m).forEach(function (id) { ids[id] = true; });
    });
    Object.keys(ids).forEach(function (id) {
      lessons[id] = mergeLesson(
        (ours.lessons || {})[id], (rival.lessons || {})[id]);
    });
    var episodeById = Object.create(null), episodes = [];
    (rival.episodes || []).concat(ours.episodes || [])
      .forEach(function (e) {
        if (!episodeById[e.id]) {
          episodeById[e.id] = e; episodes.push(clone(e));
        } else if (stable(episodeById[e.id]) !== stable(e)) {
          conflicts++;
        }
      });
    /* Make truncation durable in the same hash-chained ledger.
       If the ledger has no room for the loss event, refuse the
       merge rather than returning a lossy successful merge. */
    if (events.length + applicationLosses.filter(function (x) {
          return x.droppedTotal > 0;
        }).length > 50000)
      return { refused: true,
        reason: "merge loss audit cannot be appended: ledger event cap reached",
        conflicts: conflicts, conflictDetails: applicationLosses };
    applicationLosses.filter(function (x) {
      return x.droppedTotal > 0;
    }).forEach(function (loss) {
      var rec = {
        seq: events.length + 1,
        at: new Date().toISOString(),
        prev: events.length ? events[events.length - 1].hash : "genesis",
        category: "operation",
        title: "CLR merge application truncation",
        detail: "Lesson " + loss.lessonId + ": " +
          loss.droppedTotal + " applications not retained (" +
          loss.droppedFailures + " failure records); retained " +
          loss.retained + " of merged cap " + loss.mergeLimit + ".",
        component: "resilience-ledger-merge",
        tags: ["merge-loss", "applications-truncated"],
        outcome: "neutral", rootCause: null, correction: null,
        prevention: "Review merge loss details before relying on this lesson's application history.",
        evidenceRef: "clr-merge:" + loss.lessonId
      };
      rec.hash = hash(stable([rec.seq, rec.at, rec.prev,
        rec.category, rec.title, rec.detail, rec.component,
        rec.tags, rec.outcome, rec.rootCause, rec.correction,
        rec.prevention, rec.evidenceRef]));
      events.push(rec);
    });
    var merged = { version: "clr-v1", events: events,
      lessons: lessons, lessonsDigest: hash(stable(lessons)),
      episodes: episodes,
      episodesDigest: hash(stable(episodes)),
      head: events.length ? events[events.length - 1].hash
        : "genesis",
      length: events.length };
    return { state: merged, conflicts: conflicts,
      conflictDetails: applicationLosses };
  }

  function atomicModFor(opts) {
    var a = (opts && opts.atomicStore) ||
      (typeof root !== "undefined" ? root.ApexAtomicStore : null);
    if (!a && typeof module !== "undefined" && module.exports &&
        typeof require === "function") {
      try { a = require("./atomic-store.js"); }
      catch (e) { a = null; }
    }
    return a && typeof a.compareAndSwapAll === "function" ? a : null;
  }

  function parsePinRaw(pinRaw) {
    if (pinRaw === null || pinRaw === undefined || pinRaw === "")
      return { pin: null };
    var pin;
    try { pin = JSON.parse(pinRaw); }
    catch (e) { return { error: "pin is unparseable" }; }
    if (!isObj(pin) || !Number.isInteger(pin.length) ||
        pin.length < 0 || typeof pin.head !== "string" ||
        typeof pin.lessonsDigest !== "string" ||
        (pin.episodesDigest !== undefined &&
          typeof pin.episodesDigest !== "string"))
      return { error: "pin is misshapen" };
    return { pin: pin };
  }
  /* Exact pin: length, head and lessons digest must all match
     the stored ledger (episodes digest too when the pin carries
     one; legacy pins without it load, new pins always carry it,
     and a rival may not strip it). Longer is not "extending"
     the pin: a ledger ahead of its pin is a partial write or a
     rewrite, refused whole. */
  function pinExactMatch(parsed, pin, requireEpisodesDigest) {
    return isObj(parsed) && Array.isArray(parsed.events) &&
      parsed.length === pin.length &&
      parsed.events.length === pin.length &&
      parsed.head === pin.head &&
      (pin.length === 0 ? pin.head === "genesis"
        : !!parsed.events[pin.length - 1] &&
          parsed.events[pin.length - 1].hash === pin.head) &&
      parsed.lessonsDigest === pin.lessonsDigest &&
      (pin.episodesDigest === undefined
        ? !requireEpisodesDigest
        : parsed.episodesDigest === pin.episodesDigest);
  }

  function parseSentinelRaw(sentinelRaw) {
    if (sentinelRaw === null || sentinelRaw === undefined ||
        sentinelRaw === "") return { sentinel: null };
    var sentinel;
    try { sentinel = JSON.parse(sentinelRaw); }
    catch (e) { return { error: "sentinel is unparseable" }; }
    if (!isObj(sentinel) || sentinel.version !== 1 ||
        !Number.isInteger(sentinel.length) ||
        sentinel.length < 0 ||
        typeof sentinel.head !== "string" ||
        typeof sentinel.lessonsDigest !== "string" ||
        typeof sentinel.episodesDigest !== "string")
      return { error: "sentinel is misshapen" };
    return { sentinel: sentinel };
  }
  function sentinelRecordsHistory(sentinel) {
    return !!sentinel && !(sentinel.length === 0 &&
      sentinel.head === "genesis" &&
      sentinel.lessonsDigest === hash(stable({})) &&
      sentinel.episodesDigest === hash(stable([])));
  }

  /* Hardened CLR persistence. load() classifies stored bytes
     whole: corrupt ledger/pin/sentinel, pin/sentinel mismatch,
     rollback and sentinel-evidenced loss fail closed with
     byte-exact numbered quarantine copies (claimed only when
     verified landed; originals left in place). The sentinel
     is a redundant third key written with every persist, so
     clearing ledger+pin alone is detectable as loss; clearing
     every key including the sentinel is indistinguishable
     from first run in principle and is never claimed detected.
     persist() CAS-writes ledger+pin+sentinel on exact expected
     bytes under the cooperative lease when atomic-store is
     present, merge-retries rival writes, verifies exact
     read-back, and returns the verdict; failure is never
     swallowed and a genuine persist-failure episode is
     captured (once per identical failure) into the ledger
     for the next successful persist. */
  function createLedgerStore(storage, options) {
    var opts = isObj(options) ? options : {};
    var nowFn = typeof opts.now === "function" ? opts.now
      : function () { return new Date().toISOString(); };
    var ledger = createLedger({ now: nowFn });
    var baselineRaw = undefined, baselinePinRaw = undefined;
    var baselineSentinelRaw = undefined;
    var baselineState = ledger.exportState().state;
    var corruptInfo = null, loadReport = null, lastPersist = null;
    var lastPersistFailureFingerprint = null;

    function quarantineCopy(key, raw) {
      for (var n = 1; n <= 100; n++) {
        var qk = key + ".corrupt" + (n === 1 ? "" : "." + n);
        var existing;
        try { existing = storage.getItem(qk); }
        catch (e) { continue; }
        if (existing === raw) return { key: qk, already: true };
        if (existing !== null && existing !== "") continue;
        var atomic = atomicModFor(opts);
        if (atomic && typeof atomic.compareAndSwap === "function") {
          var res = atomic.compareAndSwap(storage,
            { key: qk, expected: existing === null ? null : "",
              value: raw });
          if (res.ok) return { key: qk, already: false };
          if (res.conflict) {
            if (res.actualValue === raw)
              return { key: qk, already: true };
            continue;
          }
          return { key: null, error: "quarantine write failed " +
            "for " + qk + " (" + res.reason + ")" };
        }
        try { storage.setItem(qk, raw); }
        catch (e2) {
          return { key: null, error: "quarantine write failed " +
            "for " + qk + ": " + e2.message };
        }
        var back;
        try { back = storage.getItem(qk); }
        catch (e3) { continue; }
        if (back === raw) return { key: qk, already: false };
        if (back !== null && back !== "") continue;
        return { key: null,
          error: "quarantine read-back mismatch for " + qk };
      }
      return { key: null, error: "no free quarantine key for " + key };
    }
    function failClosed(status, reason, raw, pinRaw, sentinelRaw) {
      var q = raw !== null && raw !== undefined && raw !== ""
        ? quarantineCopy(LEDGER_KEY, raw)
        : { key: null, error: null };
      var qp = pinRaw !== null && pinRaw !== undefined &&
          pinRaw !== "" && (status.indexOf("pin") === 0 ||
            status === "rollback")
        ? quarantineCopy(PIN_KEY, pinRaw)
        : { key: null, error: null };
      var qs = sentinelRaw !== null &&
          sentinelRaw !== undefined && sentinelRaw !== "" &&
          (status.indexOf("sentinel") === 0 ||
            status === "rollback")
        ? quarantineCopy(SENTINEL_KEY, sentinelRaw)
        : { key: null, error: null };
      corruptInfo = { status: status, reason: reason,
        quarantineKey: q.key, quarantineError: q.error || null,
        pinQuarantineKey: qp.key,
        pinQuarantineError: qp.error || null,
        sentinelQuarantineKey: qs.key,
        sentinelQuarantineError: qs.error || null };
      ledger = createLedger({ now: nowFn });
      baselineRaw = raw === undefined ? null : raw;
      baselinePinRaw = pinRaw === undefined ? null : pinRaw;
      baselineSentinelRaw = sentinelRaw === undefined
        ? null : sentinelRaw;
      baselineState = ledger.exportState().state;
      loadReport = corruptInfo;
      var note = "stored CLR state refused whole and preserved; " +
        "capture/persist refuse until the owner resolves it";
      if (q.key)
        note += "; byte-exact ledger copy quarantined at " + q.key;
      else if (raw)
        note += "; ledger quarantine copy FAILED: " + q.error;
      else note += "; no ledger bytes present to copy";
      if (qp.key)
        note += "; byte-exact pin copy quarantined at " + qp.key;
      else if (qp.error)
        note += "; pin quarantine copy FAILED: " + qp.error;
      if (qs.key)
        note += "; byte-exact sentinel copy quarantined at " +
          qs.key;
      else if (qs.error)
        note += "; sentinel quarantine copy FAILED: " + qs.error;
      return advisory({ loaded: false, corrupt: corruptInfo,
        note: note });
    }
    function pinFor(state) {
      return JSON.stringify({ length: state.length,
        head: state.head, lessonsDigest: state.lessonsDigest,
        episodesDigest: state.episodesDigest });
    }
    function sentinelFor(state) {
      return JSON.stringify({ version: 1, length: state.length,
        head: state.head, lessonsDigest: state.lessonsDigest,
        episodesDigest: state.episodesDigest });
    }
    function load() {
      corruptInfo = null;
      var raw, pinRaw, sentinelRaw;
      try {
        raw = storage.getItem(LEDGER_KEY);
        pinRaw = storage.getItem(PIN_KEY);
        sentinelRaw = storage.getItem(SENTINEL_KEY);
      } catch (e) {
        return failClosed("unreadable",
          "store unreadable: " + e.message, null, null, null);
      }
      if (raw === undefined) raw = null;
      if (pinRaw === undefined) pinRaw = null;
      if (sentinelRaw === undefined) sentinelRaw = null;
      var pinParsed = parsePinRaw(pinRaw);
      if (pinParsed.error)
        return failClosed("pin-corrupt", pinParsed.error +
          "; failing closed, never trusting an unverifiable " +
          "ledger", raw, pinRaw, sentinelRaw);
      var pin = pinParsed.pin;
      var sentinelParsed = parseSentinelRaw(sentinelRaw);
      if (sentinelParsed.error)
        return failClosed("sentinel-corrupt",
          sentinelParsed.error +
          "; failing closed, never trusting an unverifiable " +
          "ledger", raw, pinRaw, sentinelRaw);
      var sentinel = sentinelParsed.sentinel;
      if (raw === null || raw === "") {
        if (pin && !(pin.length === 0 && pin.head === "genesis" &&
            pin.lessonsDigest === hash(stable({})) &&
            (pin.episodesDigest === undefined ||
              pin.episodesDigest === hash(stable([])))))
          return failClosed("rollback",
            "ledger absent but pin records length " + pin.length +
            " head " + pin.head +
            "; deletion/rollback refused", raw, pinRaw, sentinelRaw);
        if (sentinelRecordsHistory(sentinel))
          return failClosed("sentinel-loss",
            "ledger and pin absent but the redundant sentinel " +
            "records length " + sentinel.length + " head " +
            sentinel.head + "; stored CLR history was lost or " +
            "cleared and this is NOT a first run; refused whole " +
            "until the owner resolves it",
            raw, pinRaw, sentinelRaw);
        ledger = createLedger({ now: nowFn });
        baselineRaw = raw; baselinePinRaw = pinRaw;
        baselineSentinelRaw = sentinelRaw;
        baselineState = ledger.exportState().state;
        /* No sentinel, pin or ledger: first run and a
           whole-medium clear of every key are indistinguishable
           in principle. Disclosed, never claimed detected. */
        var emptyAmbiguous = !sentinel && !pin;
        loadReport = { status: "empty",
          emptyAmbiguous: emptyAmbiguous,
          note: emptyAmbiguous
            ? "no ledger, pin or sentinel present: first run " +
              "and whole-medium clear are indistinguishable"
            : null };
        return advisory({ loaded: true, empty: true,
          emptyAmbiguous: emptyAmbiguous,
          note: loadReport.note });
      }
      var parsed;
      try { parsed = JSON.parse(raw); }
      catch (e3) {
        return failClosed("corrupt", "ledger unparseable-json",
          raw, pinRaw, sentinelRaw);
      }
      if (pin && !pinExactMatch(parsed, pin, false))
        return failClosed("pin-mismatch",
          "ledger does not exactly match the pinned length/head/" +
          "lessons digest; longer, shorter, forked or " +
          "lesson-wiped state refused whole",
          raw, pinRaw, sentinelRaw);
      if (sentinel && !pinExactMatch(parsed, sentinel, true))
        return failClosed("sentinel-mismatch",
          "ledger does not exactly match the redundant sentinel " +
          "length/head/digests; partial write, rollback or " +
          "rewrite refused whole", raw, pinRaw, sentinelRaw);
      var fresh = createLedger({ now: nowFn });
      var imported = fresh.importState(parsed);
      if (!imported.ok)
        return failClosed("corrupt",
          "ledger refused: " + imported.reason,
          raw, pinRaw, sentinelRaw);
      ledger = fresh;
      baselineRaw = raw; baselinePinRaw = pinRaw;
      baselineSentinelRaw = sentinelRaw;
      baselineState = ledger.exportState().state;
      var sentinelVerified = !!sentinel;
      var pinAbsentUnverifiable = !pin && !sentinelVerified;
      loadReport = { status: "ok",
        pinAbsent: !pin,
        pinAbsentUnverifiable: pinAbsentUnverifiable,
        sentinelVerified: sentinelVerified,
        sentinelAbsentLegacy: !sentinel,
        importReport: imported.importReport || null,
        note: pinAbsentUnverifiable
          ? "no pin or sentinel present: first-load trust is " +
            "unverifiable; pin and sentinel written on next persist"
          : !pin
            ? "pin absent but redundant sentinel verifies the " +
              "ledger exactly; pin rewritten on next persist"
            : !sentinel
              ? "no sentinel present (legacy state); sentinel " +
                "written on next persist"
              : null };
      return advisory({ loaded: true, empty: false,
        pinAbsent: !pin,
        pinAbsentUnverifiable: pinAbsentUnverifiable,
        sentinelVerified: sentinelVerified,
        sentinelAbsentLegacy: !sentinel,
        importReport: imported.importReport || null,
        note: loadReport.note });
    }
    function capturePersistFailure(result) {
      if (opts.capturePersistFailureEpisode === false) return;
      /* Retrying the same failed persist (same reason/error
         against the same stored baseline) mints ONE failure
         episode, not one per retry inflating lesson support.
         A successful persist clears the fingerprint, so a
         later genuine failure captures afresh. */
      var fingerprint = stable([result.reason || null,
        result.error || null, baselineRaw, baselinePinRaw,
        baselineSentinelRaw]);
      if (fingerprint === lastPersistFailureFingerprint) return;
      lastPersistFailureFingerprint = fingerprint;
      try {
        var ep = ledger.captureEpisode({
          operationKind: "clr-persist", component: "clr-ledger",
          failureClass: "persistence-result-unchecked",
          outcome: "failure",
          detail: "CLR ledger persist failed (" +
            (result.reason || "unknown") +
            "); failure surfaced to the caller, state in memory " +
            "only until a later persist succeeds.",
          evidenceClass: opts.synthetic === true
            ? "synthetic" : "independently-observed",
          mechanismToken: CLR_PERSIST_TOKEN,
          sourceIdentity: "clr-store-persist-result",
          evidenceRefs: [LEDGER_KEY],
          uncertainty: "Cause may be transient; retry and " +
            "read-back decide.",
          observedFacts: { persistOk: false,
            persistResultChecked: true, surfaced: true,
            readbackVerified: false,
            errorReason: result.reason || null } });
        if (ep.ok) ledger.proposeLessonFromEpisode(ep.episode.id);
      } catch (e) { /* episode capture never masks the failure */ }
    }
    function persist() {
      if (corruptInfo) {
        lastPersist = { ok: false, corrupt: true,
          status: corruptInfo.status, reason: corruptInfo.reason,
          quarantineKey: corruptInfo.quarantineKey,
          quarantineError: corruptInfo.quarantineError || null,
          pinQuarantineKey: corruptInfo.pinQuarantineKey,
          pinQuarantineError:
            corruptInfo.pinQuarantineError || null,
          sentinelQuarantineKey:
            corruptInfo.sentinelQuarantineKey,
          sentinelQuarantineError:
            corruptInfo.sentinelQuarantineError || null };
        return lastPersist;
      }
      for (var attempt = 1; attempt <= 5; attempt++) {
        var current, currentPin, currentSentinel;
        try {
          current = storage.getItem(LEDGER_KEY);
          currentPin = storage.getItem(PIN_KEY);
          currentSentinel = storage.getItem(SENTINEL_KEY);
        } catch (e) {
          lastPersist = { ok: false, reason: "read-failed",
            error: e.message, uncertain: true };
          capturePersistFailure(lastPersist);
          return lastPersist;
        }
        if (current === undefined) current = null;
        if (currentPin === undefined) currentPin = null;
        if (currentSentinel === undefined) currentSentinel = null;
        var mergeNote = null;
        var rivalFail = function (reason, error) {
          var q = current ? quarantineCopy(LEDGER_KEY, current)
            : { key: null, error: null };
          var qp = currentPin
            ? quarantineCopy(PIN_KEY, currentPin)
            : { key: null, error: null };
          var qs = currentSentinel
            ? quarantineCopy(SENTINEL_KEY, currentSentinel)
            : { key: null, error: null };
          lastPersist = { ok: false, corrupt: true,
            reason: reason, error: error || null,
            quarantineKey: q.key,
            quarantineError: q.error || null,
            pinQuarantineKey: qp.key,
            pinQuarantineError: qp.error || null,
            sentinelQuarantineKey: qs.key,
            sentinelQuarantineError: qs.error || null };
          return lastPersist;
        };
        if (current === baselineRaw &&
            currentPin === baselinePinRaw &&
            currentSentinel !== baselineSentinelRaw) {
          /* Sentinel-only change: adopt it only when it exactly
             verifies the unchanged ledger; deletion, corruption
             or mismatch fails closed with no rewrite. */
          var sentinelOnly = parseSentinelRaw(currentSentinel);
          var currentParsed = null;
          try {
            currentParsed = current ? JSON.parse(current) : null;
          } catch (e0) { currentParsed = null; }
          if (sentinelOnly.sentinel && currentParsed &&
              pinExactMatch(currentParsed,
                sentinelOnly.sentinel, true)) {
            baselineSentinelRaw = currentSentinel;
            mergeNote = { sentinelAdopted: true };
          } else if (!currentSentinel && baselineSentinelRaw) {
            return rivalFail("rival-sentinel-absent",
              "redundant sentinel deleted while ledger/pin " +
              "record history; loss/tamper refused, nothing " +
              "rewritten");
          } else {
            return rivalFail(sentinelOnly.error
              ? "rival-sentinel-corrupt"
              : "rival-sentinel-mismatch",
              "sentinel does not exactly verify the ledger; " +
              "refused, nothing rewritten");
          }
        }
        if (current !== baselineRaw ||
            currentPin !== baselinePinRaw) {
          /* Rival write: pin-validate exact, require the rival
             chain to extend the baseline head, then merge.
             Absent/shorter/forked/pin-mismatched rival fails
             closed with NO rewrite; bytes preserved and copied
             byte-exact to quarantine where present. */
          if (!current)
            return rivalFail("rival-absent-rollback",
              "ledger absent while pin/baseline records history; " +
              "deletion/rollback refused, nothing rewritten");
          var rivalPin = parsePinRaw(currentPin);
          if (!rivalPin.pin)
            return rivalFail(rivalPin.error
              ? "rival-pin-corrupt" : "rival-pin-absent",
              "rival ledger cannot be pin-validated; refused, " +
              "nothing rewritten");
          var rivalParsed = null;
          try { rivalParsed = JSON.parse(current); }
          catch (e2) { rivalParsed = null; }
          if (!rivalParsed)
            return rivalFail("rival-corrupt",
              "rival ledger unparseable-json");
          var baselinePin = parsePinRaw(baselinePinRaw).pin;
          if (!pinExactMatch(rivalParsed, rivalPin.pin,
              !!(baselinePin && baselinePin.episodesDigest)))
            return rivalFail("rival-pin-mismatch",
              "rival ledger does not exactly match its pin " +
              "(length/head/lessons digest); rollback, fork or " +
              "lesson wipe refused, nothing rewritten");
          var rivalSentinel = parseSentinelRaw(currentSentinel);
          if (rivalSentinel.error)
            return rivalFail("rival-sentinel-corrupt",
              "rival sentinel cannot be validated; refused, " +
              "nothing rewritten");
          if (!rivalSentinel.sentinel && baselineSentinelRaw)
            return rivalFail("rival-sentinel-absent",
              "redundant sentinel deleted by a rival write; " +
              "refused, nothing rewritten");
          if (rivalSentinel.sentinel &&
              !pinExactMatch(rivalParsed,
                rivalSentinel.sentinel, true))
            return rivalFail("rival-sentinel-mismatch",
              "rival ledger does not exactly match its sentinel; " +
              "refused, nothing rewritten");
          var rivalLedger = createLedger({ now: nowFn });
          var rivalImport = rivalLedger.importState(rivalParsed);
          if (!rivalImport.ok)
            return rivalFail("rival-corrupt", rivalImport.reason);
          var rivalState = rivalLedger.exportState().state;
          if (rivalState.length < baselineState.length ||
              (baselineState.length > 0 &&
                rivalState.events[baselineState.length - 1].hash !==
                  baselineState.head))
            return rivalFail("rival-rollback-or-fork",
              "rival chain is shorter than or diverges from the " +
              "baseline head; refused, nothing rewritten");
          var merged = mergeLedgerStates(baselineState,
            ledger.exportState().state, rivalState);
          if (merged.refused) {
            lastPersist = { ok: false, reason: "merge-refused",
              error: merged.reason,
              conflictDetails: merged.conflictDetails || [] };
            capturePersistFailure(lastPersist);
            return lastPersist;
          }
          mergeNote = { conflicts: merged.conflicts,
            conflictDetails: merged.conflictDetails || [],
            rivalLength: rivalState.length,
            rivalImportReport: rivalImport.importReport || null,
            restoredLessons: Object.keys(
              baselineState.lessons || {}).filter(function (id) {
                return !(rivalState.lessons || {})[id]; }).length };
          var mergedLedger = createLedger({ now: nowFn });
          var imp = mergedLedger.importState(merged.state);
          mergeNote.importReport = imp.importReport || null;
          if (!imp.ok) {
            lastPersist = { ok: false, reason: "merge-refused",
              error: imp.reason };
            capturePersistFailure(lastPersist);
            return lastPersist;
          }
          ledger = mergedLedger;
          baselineRaw = current; baselinePinRaw = currentPin;
          baselineSentinelRaw = currentSentinel;
          baselineState = rivalState;
        }
        var state = ledger.exportState().state;
        var serialized = JSON.stringify(state);
        var pinSerialized = pinFor(state);
        var sentinelSerialized = sentinelFor(state);
        if (serialized === baselineRaw &&
            pinSerialized === baselinePinRaw &&
            sentinelSerialized === baselineSentinelRaw) {
          lastPersistFailureFingerprint = null;
          lastPersist = { ok: true, noop: true, attempts: attempt,
            merge: mergeNote };
          return lastPersist;
        }
        var atomic = atomicModFor(opts);
        var result;
        if (atomic) {
          var specs = [
            { key: LEDGER_KEY, expected: baselineRaw,
              value: serialized },
            { key: PIN_KEY, expected: baselinePinRaw,
              value: pinSerialized },
            { key: SENTINEL_KEY, expected: baselineSentinelRaw,
              value: sentinelSerialized }];
          if (typeof atomic.withWriteLease === "function") {
            var leased = atomic.withWriteLease(storage,
              { key: LEDGER_KEY, owner: "apex-clr", ttlMs: 5000 },
              function () {
                return atomic.compareAndSwapAll(storage, specs);
              });
            if (!leased.ok) {
              if (leased.reason === "lease-held" ||
                  leased.reason === "lease-race") continue;
              lastPersist = { ok: false, lease: true,
                reason: leased.reason,
                error: "writer lease refused the write (" +
                  leased.reason + "); nothing written",
                uncertain: leased.uncertain === true };
              capturePersistFailure(lastPersist);
              return lastPersist;
            }
            result = leased.value;
          } else {
            result = atomic.compareAndSwapAll(storage, specs);
          }
          if (!result.ok) {
            if (result.conflict) continue;
            lastPersist = { ok: false, reason: result.reason,
              error: result.error || null,
              uncertain: result.uncertain === true };
            capturePersistFailure(lastPersist);
            return lastPersist;
          }
        } else {
          /* No atomic-store: check-write-readback fallback; the
             check-to-write race window remains, disclosed. */
          var check, checkPin, checkSentinel;
          try {
            check = storage.getItem(LEDGER_KEY);
            checkPin = storage.getItem(PIN_KEY);
            checkSentinel = storage.getItem(SENTINEL_KEY);
          } catch (e3) {
            lastPersist = { ok: false, reason: "read-failed",
              error: e3.message, uncertain: false };
            capturePersistFailure(lastPersist);
            return lastPersist;
          }
          if ((check === undefined ? null : check) !== baselineRaw ||
              (checkPin === undefined ? null : checkPin) !==
                baselinePinRaw ||
              (checkSentinel === undefined ? null : checkSentinel) !==
                baselineSentinelRaw) continue;
          try {
            storage.setItem(LEDGER_KEY, serialized);
            storage.setItem(PIN_KEY, pinSerialized);
            storage.setItem(SENTINEL_KEY, sentinelSerialized);
          } catch (e4) {
            lastPersist = { ok: false, reason: "write-failed",
              error: e4.message, uncertain: true };
            capturePersistFailure(lastPersist);
            return lastPersist;
          }
        }
        var back, backPin, backSentinel;
        try {
          back = storage.getItem(LEDGER_KEY);
          backPin = storage.getItem(PIN_KEY);
          backSentinel = storage.getItem(SENTINEL_KEY);
        } catch (e5) {
          lastPersist = { ok: false, reason: "read-back-failed",
            error: e5.message, uncertain: true };
          capturePersistFailure(lastPersist);
          return lastPersist;
        }
        if (back !== serialized || backPin !== pinSerialized ||
            backSentinel !== sentinelSerialized)
          continue;
        var probe = createLedger({ now: nowFn });
        var reparsed;
        try { reparsed = JSON.parse(back); }
        catch (e6) { reparsed = null; }
        if (!reparsed || !probe.importState(reparsed).ok) {
          lastPersist = { ok: false, reason: "read-back-invalid",
            uncertain: true };
          capturePersistFailure(lastPersist);
          return lastPersist;
        }
        baselineRaw = serialized; baselinePinRaw = pinSerialized;
        baselineSentinelRaw = sentinelSerialized;
        baselineState = state;
        lastPersistFailureFingerprint = null;
        lastPersist = { ok: true, attempts: attempt,
          viaCas: !!atomic, merge: mergeNote };
        return lastPersist;
      }
      lastPersist = { ok: false, conflict: true,
        reason: "cross-tab-conflict-exhausted", attempts: 5 };
      capturePersistFailure(lastPersist);
      return lastPersist;
    }
    return {
      load: load, persist: persist,
      get ledger() { return ledger; },
      get corrupt() { return corruptInfo; },
      get loadReport() { return loadReport; },
      get lastPersist() { return lastPersist; },
      isDirty: function () {
        if (corruptInfo) return false;
        /* Compare canonical state, not raw stored bytes:
           import sanitisation (evidence downgrade, field
           completion, legacy pin) must not make a freshly
           loaded ledger read dirty and write on render. */
        var state = ledger.exportState().state;
        return stable(state) !== stable(baselineState);
      }
    };
  }

  /* ---- Resilience Engine ---- */
  function createSupervisor(options) {
    var opts = isObj(options) ? options : {};
    var failureThreshold = typeof opts.failureThreshold === "number" &&
      isFinite(opts.failureThreshold) && opts.failureThreshold >= 1
      ? Math.min(100, Math.floor(opts.failureThreshold)) : 3;
    var modules = Object.create(null); /* name -> health record */
    var checkpoints = [];
    var lastKnownGood = null;
    var safeMode = false;
    var running = false;
    var checkpointSeq = 0;
    var minAccuracy = null;
    var samples = [];
    var cumulative = Object.create(null);

    function jsonSafe(v, depth) {
      depth = depth || 0;
      if (depth > 12) return false;
      if (typeof v === "number") return isFinite(v);
      if (v === null || typeof v === "string" ||
          typeof v === "boolean") return true;
      if (Array.isArray(v)) return v.every(function (x) {
        return jsonSafe(x, depth + 1); });
      if (isObj(v)) return Object.keys(v).every(function (k) {
        try { return jsonSafe(v[k], depth + 1); }
        catch (err) { return false; }
      });
      return false;
    }
    function cleanName(name) {
      var n = str(name, 120);
      if (!n || n === "__proto__" || n === "constructor" ||
          n === "prototype") return null;
      return n.toLowerCase();
    }
    function record(name) {
      if (!modules[name]) modules[name] = { name: name, runs: 0,
        failures: 0, consecutiveFailures: 0, lastError: null,
        circuitOpen: false, critical: false };
      return modules[name];
    }
    var sup = {
      register: function (name, regOpts) {
        var n = cleanName(name);
        if (!n) return refuse("valid module name required");
        var existed = !!modules[n];
        var m = record(n);
        /* Criticality is set once; re-registering cannot
           escalate a suspended module past safe mode. */
        if (!existed)
          m.critical = isObj(regOpts) && regOpts.critical === true;
        return advisory({ module: clone(m) });
      },
      /* Fault isolation: a throwing module is contained,
         recorded, and never propagates to the core. */
      run: function (name, fn) {
        var n = cleanName(name);
        if (!n || typeof fn !== "function")
          return refuse("run requires module name and function");
        name = n;
        if (running)
          return refuse("re-entrant module execution refused; " +
            "fault isolation boundary preserved",
            { isolated: true });
        var m = record(name);
        if (safeMode && !m.critical)
          return refuse("safe mode: non-critical module " + name +
            " suspended; core continues", { safeMode: true });
        if (m.circuitOpen)
          return refuse("circuit open for " + name + " after " +
            m.consecutiveFailures + " consecutive failures; " +
            "core continues", { circuitOpen: true });
        m.runs++;
        running = true;
        try {
          var value = fn();
          if (value && typeof value.then === "function") {
            /* Async work is refused explicitly rather than
               escaping isolation; swallow its rejection. */
            value.then(null, function () {});
            m.failures++;
            m.consecutiveFailures++;
            m.lastError = "async module refused: isolation " +
              "requires synchronous execution";
            if (m.consecutiveFailures >= failureThreshold)
              m.circuitOpen = true;
            running = false;
            return refuse("module " + name + " returned a " +
              "promise; async execution is refused so failures " +
              "cannot escape isolation; core continues",
              { module: name, isolated: true,
                circuitOpen: m.circuitOpen });
          }
          m.consecutiveFailures = 0;
          running = false;
          return advisory({ module: name, value: value,
            isolated: true });
        } catch (err) {
          running = false;
          m.failures++;
          m.consecutiveFailures++;
          m.lastError = String(err && err.message || err).slice(0, 300);
          if (m.consecutiveFailures >= failureThreshold)
            m.circuitOpen = true;
          return refuse("module " + name + " failed in isolation: " +
            m.lastError + "; core and other modules continue",
            { module: name, isolated: true,
              circuitOpen: m.circuitOpen,
              consecutiveFailures: m.consecutiveFailures });
        }
      },
      resetCircuit: function (name) {
        var m = modules[cleanName(name) || ""];
        if (!m) return refuse("unknown module");
        m.circuitOpen = false;
        m.consecutiveFailures = 0;
        return advisory({ module: clone(m) });
      },
      setSafeMode: function (on) {
        safeMode = on === true;
        return advisory({ safeMode: safeMode,
          note: safeMode ? "Safe mode: critical core only."
            : "Safe mode off." });
      },
      checkpoint: function (label, state) {
        label = str(label, 200);
        if (!label) return refuse("checkpoint label required");
        if (!jsonSafe(state))
          return refuse("checkpoint state exceeds depth 12 or " +
            "carries non-JSON values; refused, not truncated");
        var snap;
        try { snap = clone(state); stable(snap); }
        catch (err) {
          return refuse("checkpoint state is not JSON-safe; refused");
        }
        var roundTrips = false;
        try {
          roundTrips = stable(snap) === stable(state) &&
            stable(JSON.parse(JSON.stringify(state))) ===
              stable(state);
        } catch (err) { roundTrips = false; }
        if (!roundTrips)
          return refuse("checkpoint state does not round-trip " +
            "unchanged (depth/type loss); refused, nothing stored");
        var rec = { label: label, state: snap,
          hash: hash(stable(snap)), seq: ++checkpointSeq };
        checkpoints.push(rec);
        if (checkpoints.length > 50) checkpoints.shift();
        return advisory({ checkpoint: { label: label,
          hash: rec.hash, seq: rec.seq } });
      },
      restoreCheckpoint: function (label) {
        label = str(label, 200) || label;
        for (var i = checkpoints.length - 1; i >= 0; i--) {
          if (checkpoints[i].label === label) {
            var rec = checkpoints[i];
            if (hash(stable(rec.state)) !== rec.hash)
              return refuse("checkpoint corrupted: hash mismatch; " +
                "restore refused, current state untouched");
            return advisory({ label: label,
              state: clone(rec.state), hash: rec.hash });
          }
        }
        return refuse("no checkpoint labelled " + label);
      },
      /* Last-known-good updates only on a passing health
         check; a failing state can never overwrite it. */
      markLastKnownGood: function (state, health) {
        if (!isObj(health) || health.ok !== true)
          return refuse("last-known-good requires a passing " +
            "health check (ok === true); asserted health refused");
        var anyCircuit = Object.keys(modules).some(function (k) {
          return modules[k].circuitOpen; });
        if (anyCircuit)
          return refuse("last-known-good refused while a module " +
            "circuit is open; health is recomputed, not asserted");
        if (!jsonSafe(state))
          return refuse("last-known-good state exceeds depth 12 " +
            "or carries non-JSON values; refused");
        var snap;
        try {
          snap = clone(state);
          if (stable(snap) !== stable(state) ||
              stable(JSON.parse(JSON.stringify(state))) !==
                stable(state))
            return refuse("last-known-good state does not " +
              "round-trip unchanged; refused");
        } catch (err) {
          return refuse("last-known-good state is not JSON-safe; " +
            "refused");
        }
        lastKnownGood = { state: snap, hash: hash(stable(snap)) };
        return advisory({ hash: lastKnownGood.hash });
      },
      restoreLastKnownGood: function () {
        if (!lastKnownGood) return refuse("no last-known-good recorded");
        if (hash(stable(lastKnownGood.state)) !== lastKnownGood.hash)
          return refuse("last-known-good corrupted; restore refused");
        return advisory({ state: clone(lastKnownGood.state),
          hash: lastKnownGood.hash });
      },
      /* Verified backup: export, then prove restore by
         re-importing into a throwaway ledger and verifying
         chain, head and lesson count before trusting it. */
      verifiedBackup: function (ledger) {
        if (!ledger || typeof ledger.exportState !== "function")
          return refuse("verified backup requires a ledger");
        var exported;
        try { exported = ledger.exportState(); }
        catch (err) {
          return refuse("backup export threw; contained: " +
            String(err && err.message || err).slice(0, 200));
        }
        if (!exported.ok) return refuse("export failed");
        var probe = createLedger();
        var imported = probe.importState(clone(exported.state));
        if (!imported.ok)
          return refuse("backup restore verification failed: " +
            imported.reason);
        var st = probe.status();
        var srcLessons = isObj(exported.state.lessons)
          ? Object.keys(exported.state.lessons).length : -1;
        if (!st.chainValid ||
            st.events !== exported.state.length ||
            st.lessons !== srcLessons ||
            st.head !== exported.state.head)
          return refuse("backup restore verification failed: " +
            "chain, length, lesson count or head mismatch");
        return advisory({ backup: probe.exportState().state,
          verifiedRestore: true, events: st.events,
          lessons: st.lessons, head: st.head });
      },
      detectRegression: function (baseline, current) {
        if (!isObj(baseline) || !isObj(current))
          return refuse("regression check requires baseline and " +
            "current result maps");
        var regressed = [], missing = [];
        Object.keys(baseline).forEach(function (k) {
          if (!Object.prototype.hasOwnProperty.call(current, k))
            missing.push(k);
          else if (baseline[k] === true && current[k] !== true)
            regressed.push(k);
        });
        return advisory({ regressed: regressed, missing: missing,
          ok: regressed.length === 0 && missing.length === 0 });
      },
      detectCorruption: function (ledger) {
        if (!ledger || typeof ledger.verify !== "function")
          return refuse("corruption check requires a ledger");
        var v = ledger.verify();
        return advisory({ corrupted: !v.ok, chain: v });
      },
      /* Near-failure monitoring: trend and threshold warnings
         before breakage. Samples are caller-supplied numbers;
         non-finite values are refused, never banked. */
      sample: function (input) {
        var raw = clone(input);
        if (!isObj(raw)) return refuse("sample must be an object");
        var keys = ["memoryBytes", "storageBytes", "delayMs",
          "apiFailures", "extractionErrors", "inconsistencies",
          "regressions", "accuracy"];
        var clean = {};
        for (var i = 0; i < keys.length; i++) {
          var v = raw[keys[i]];
          if (v === undefined) continue;
          if (typeof v !== "number" || !isFinite(v) || v < 0)
            return refuse("sample field " + keys[i] +
              " must be a finite non-negative number");
          if (keys[i] === "accuracy" && v > 1)
            return refuse("accuracy must be within [0,1]");
          if (["apiFailures", "extractionErrors",
               "inconsistencies", "regressions"]
              .indexOf(keys[i]) >= 0 && !Number.isInteger(v))
            return refuse("sample field " + keys[i] +
              " must be an integer count");
          clean[keys[i]] = v;
        }
        if (!Object.keys(clean).length)
          return refuse("sample carries no recognized metrics");
        if (typeof clean.accuracy === "number")
          minAccuracy = minAccuracy === null ? clean.accuracy
            : Math.min(minAccuracy, clean.accuracy);
        samples.push(clean);
        if (samples.length > 200) samples.shift();
        ["apiFailures", "extractionErrors", "inconsistencies",
         "regressions"].forEach(function (k) {
          if (typeof clean[k] === "number")
            cumulative[k] = (cumulative[k] || 0) + clean[k];
        });
        return advisory({ warnings: sup.warnings(),
          samples: samples.length });
      },
      warnings: function () {
        var out = [];
        function series(key) {
          return samples.filter(function (s) {
            return typeof s[key] === "number";
          }).map(function (s) { return s[key]; });
        }
        function rising(key, label, minGrowth) {
          var s = series(key);
          if (s.length >= 3 && s[s.length - 1] > s[s.length - 2] &&
              s[s.length - 2] > s[s.length - 3] &&
              s[0] > 0 && s[s.length - 1] >= s[0] * (1 + minGrowth))
            out.push(label + " rising across samples (" +
              s[0] + " -> " + s[s.length - 1] + ")");
        }
        if ((series("memoryBytes").slice(-1)[0] || 0) >= 1048576)
          rising("memoryBytes", "memory consumption", 0.25);
        if ((series("storageBytes").slice(-1)[0] || 0) >= 1048576)
          rising("storageBytes", "storage usage", 0.25);
        if ((series("delayMs").slice(-1)[0] || 0) >= 100)
          rising("delayMs", "processing delay", 0.5);
        [["apiFailures", "repeated API failures"],
         ["extractionErrors", "repeated extraction errors"],
         ["inconsistencies", "inconsistent records"],
         ["regressions", "regression frequency"]].forEach(
          function (pair) {
            var s = series(pair[0]);
            var total = Math.max(
              s.reduce(function (a, b) { return a + b; }, 0),
              cumulative[pair[0]] || 0);
            if (total >= 5)
              out.push(pair[1] + ": " + total + " cumulative");
          });
        var acc = series("accuracy");
        if (acc.length >= 3 &&
            acc[acc.length - 1] < acc[acc.length - 2] &&
            acc[acc.length - 2] < acc[acc.length - 3] &&
            acc[0] - acc[acc.length - 1] >= 0.02)
          out.push("analysis accuracy deteriorating (" +
            acc[0] + " -> " + acc[acc.length - 1] + ")");
        else if (minAccuracy !== null && acc.length &&
            acc[acc.length - 1] <= minAccuracy &&
            acc[acc.length - 1] < 0.9)
          out.push("analysis accuracy at recorded low (" +
            acc[acc.length - 1] + ")");
        Object.keys(modules).forEach(function (name) {
          var m = modules[name];
          if (m.circuitOpen)
            out.push("circuit open: " + name);
          else if (m.consecutiveFailures > 0)
            out.push("module " + name + " failing (" +
              m.consecutiveFailures + " consecutive)");
        });
        return out;
      },
      health: function () {
        var mods = Object.keys(modules).map(function (k) {
          return clone(modules[k]); });
        var degraded = mods.some(function (m) {
          return m.circuitOpen || m.consecutiveFailures > 0; });
        return advisory({ safeMode: safeMode, modules: mods,
          degraded: degraded, warnings: sup.warnings(),
          checkpoints: checkpoints.length,
          lastKnownGood: !!lastKnownGood,
          coreOperational: !mods.some(function (m) {
            return m.critical && m.circuitOpen; }) });
      }
    };
    return sup;
  }

  /* Acceptance demonstration, recomputed end to end:
     remember a defect, retrieve it, recognize the same
     weakness in a subsequent operation, apply the validated
     prevention, beat a no-lesson control on raw cases, and
     recover from an intentionally introduced module failure
     with evidence intact. Synthetic control cases are
     labelled as such; historical lessons are real records. */
  function acceptanceDemo() {
    var ledger = createLedger();
    ledger.seedHistorical();
    var before = ledger.status();
    var begun = ledger.beginOperation({
      description: "Add a promotion gate that trusts asserted " +
        "held-out scores and baseline",
      component: "promotion-gates", tags: ["promotion-gate"] });
    var recognized = begun.ok && begun.recognized.some(
      function (r) {
        return r.lessonId === "lesson-asserted-promotion-2026-12-22";
      });
    /* Control: gate trusts asserted fields -> forged
       promotions succeed (failure). Treatment: prevention
       applied, recompute from raw cases -> forgeries refused.
       Cases are synthetic attack probes, labelled. */
    /* Actual gates run over the same forged probes:
       control = the old asserted-field gate (trusts asserted
       n/rate), treatment = the prevention (recompute from
       recorded unique case ids). Constructed synthetic
       contrast, labelled; not a real-record measurement. */
    function assertedGate(probe) {
      return probe.assertedN >= 8 && probe.assertedRate > 0.5;
    }
    function recomputeGate(probe) {
      var unique = Object.create(null);
      probe.caseIds.forEach(function (id) { unique[id] = true; });
      return Object.keys(unique).length >= 8 &&
        Object.keys(unique).length === probe.assertedN;
    }
    var treatment = [], control = [];
    for (var i = 0; i < 12; i++) {
      var forged = { assertedN: 999, caseIds: ["only-" + i],
        assertedRate: 1 };
      control.push({ caseId: "ctrl-" + i,
        success: !assertedGate(forged) });
      treatment.push({ caseId: "treat-" + i,
        success: !recomputeGate(forged) });
    }
    ledger.proposeLesson({ id: "lesson-demo-recompute",
      title: "Recompute promotion evidence (demo)",
      prevention: "Recompute from raw disjoint cases; refuse " +
        "asserted n/rates/baselines.",
      tags: ["promotion-gate", "recompute"],
      component: "promotion-gates" });
    var validated = ledger.validateLesson("lesson-demo-recompute",
      { treatment: treatment, control: control });
    var sup = createSupervisor();
    sup.register("evidence-core", { critical: true });
    sup.register("audio-engine", { critical: false });
    var crash = sup.run("audio-engine", function () {
      throw new Error("simulated audio crash"); });
    var coreAfter = sup.run("evidence-core", function () {
      return ledger.status().events; });
    var backup = sup.verifiedBackup(ledger);
    var after = ledger.status();
    return advisory({
      rememberedDefects: before.lessons,
      recognizedWeakness: recognized,
      preventionApplied: begun.applyPrevention === true,
      measuredImprovement: validated.ok
        ? validated.validation.improvement : null,
      syntheticControlCases: true,
      moduleCrashIsolated: crash.ok === false &&
        crash.isolated === true,
      coreContinuedAfterCrash: coreAfter.ok === true,
      evidencePreserved: after.chainValid &&
        after.events >= before.events,
      verifiedBackupRestore: backup.ok &&
        backup.verifiedRestore === true,
      note: "Historical lessons are real project records; " +
        "control/treatment is a constructed synthetic contrast " +
        "running the actual old asserted-field gate vs the " +
        "recompute prevention over forged probes, not a " +
        "real-record measurement. " +
        "Mechanism demonstrated, real-record improvement " +
        "still measured by the cohort/Brier evidence." });
  }


  /* ---- Six permanent additions (2026-12-22), same module,
     no new subsystem: learning verification, failure
     anticipation, mistake analysis, independent thinking,
     knowledge expiry, performance against alternatives, and
     capability self-assessment. ---- */

  /* 1. Learning verification: prove stored -> retrieved ->
     used, and alert on silent stop or inconsistency. */
  function verifyLearningLoop(ledger, options) {
    try { return verifyLearningLoopInner(ledger, options); }
    catch (err) { return refuse("verifyLearningLoop contained: " + String(err && err.message || err).slice(0, 200)); }
  }
  function verifyLearningLoopInner(ledger, options) {
    if (!ledger || typeof ledger.status !== "function" ||
        typeof ledger._events !== "function" ||
        typeof ledger._lessons !== "function" ||
        typeof ledger.exportState !== "function")
      return refuse("learning verification requires a real ledger");
    var opts = isObj(options) ? options : {};
    var st = ledger.status();
    var events = ledger._events();
    var lessons = ledger._lessons();
    var alerts = [];
    var nowMs = typeof opts.nowMs === "number" && isFinite(opts.nowMs)
      ? opts.nowMs : Date.now();
    var maxSilenceMs = typeof opts.maxSilenceMs === "number" &&
      isFinite(opts.maxSilenceMs) && opts.maxSilenceMs > 0
      ? Math.min(opts.maxSilenceMs, 30 * 24 * 3600 * 1000)
      : 7 * 24 * 3600 * 1000;
    var lastAt = events.length
      ? Date.parse(events[events.length - 1].at) : NaN;
    if (isFinite(lastAt) && nowMs < lastAt) nowMs = lastAt;
    if (!events.length)
      alerts.push("silent-stop: no learning events recorded");
    else if (isFinite(lastAt) && nowMs - lastAt > maxSilenceMs)
      alerts.push("silent-stop: last learning event " +
        Math.round((nowMs - lastAt) / 86400000) +
        " days ago exceeds the silence window");
    if (!st.chainValid)
      alerts.push("inconsistency: ledger chain invalid");
    var applied = 0, validated = 0;
    Object.keys(lessons).forEach(function (id) {
      var l = lessons[id];
      if (!isObj(l)) { alerts.push("inconsistency: lesson " +
        id + " malformed"); return; }
      if (l.stage === "validated" || l.stage === "approved")
        validated++;
      if (l.stage === "validated" || l.stage === "approved")
        applied += (l.applications || []).length;
      if (!l.prevention)
        alerts.push("inconsistency: lesson " + id +
          " has no prevention");
    });
    if (st.lessons > 0 && st.retrievals === 0)
      alerts.push("stored-not-retrieved: lessons exist but no " +
        "retrieval before operation is recorded");
    if (validated > 0 && applied === 0)
      alerts.push("retrieved-not-used: validated lessons exist " +
        "but no application is recorded");
    /* Stored proof: export and re-import into a probe. */
    var probe = createLedger();
    var stored = probe.importState(
      clone(ledger.exportState().state)).ok;
    if (!stored)
      alerts.push("inconsistency: exported ledger does not " +
        "re-import cleanly");
    return advisory({ stored: stored,
      retrieved: st.retrievals > 0, used: applied > 0,
      events: st.events, lessons: st.lessons,
      validated: validated, applications: applied,
      alerts: alerts, healthy: alerts.length === 0 });
  }

  /* 2. Failure anticipation: near-failure warnings plus
     recurring mistake patterns become predicted risks with
     the recorded prevention attached. */
  function anticipateFailures(ledger, supervisor) {
    try { return anticipateFailuresInner(ledger, supervisor); }
    catch (err) { return refuse("anticipateFailures contained: " + String(err && err.message || err).slice(0, 200)); }
  }
  function anticipateFailuresInner(ledger, supervisor) {
    if (!ledger && !supervisor)
      return refuse("failure anticipation requires a ledger " +
        "or supervisor; empty input is not an all-clear");
    var risks = [];
    var warnings = [];
    try {
      if (supervisor && typeof supervisor.warnings === "function")
        warnings = supervisor.warnings();
      if (!Array.isArray(warnings)) warnings = [];
    } catch (err) {
      risks.push({ risk: "supervisor warnings unavailable: " +
          String(err && err.message || err).slice(0, 200),
        source: "near-failure-monitor",
        prevention: "Treat monitor failure itself as a risk." });
    }
    warnings.forEach(function (w) {
        risks.push({ risk: w, source: "near-failure-monitor",
          prevention: "Investigate before it becomes a failure; " +
            "checkpoint state and verify backup restore." });
      });
    if (ledger && typeof ledger._events === "function") {
      var byComponent = Object.create(null);
      ledger._events().forEach(function (e) {
        if (e.outcome === "failure" || e.outcome === "near-failure") {
          byComponent[e.component] =
            (byComponent[e.component] || 0) + 1;
        }
      });
      var totalFailures = Object.keys(byComponent).reduce(
        function (a, c) { return a + byComponent[c]; }, 0);
      if (totalFailures >= 6)
        risks.push({ risk: "elevated total failures (" +
            totalFailures + " recorded across components)",
          source: "mistake-history",
          prevention: "Review recurring patterns before new work." });
      Object.keys(byComponent).forEach(function (c) {
        if (byComponent[c] >= 3)
          risks.push({ risk: "recurring failures in " + c +
              " (" + byComponent[c] + " recorded)",
            source: "mistake-history",
            prevention: "Retrieve lessons for " + c +
              " before the next operation; recurrence test " +
              "required before promotion of any fix." });
      });
    }
    return advisory({ risks: risks,
      note: "Anticipation is a warning, not a prediction " +
        "claim; each risk carries its prevention." });
  }

  /* 3. Mistake analysis: root-cause grouping, recurring
     detection, correction on record, recurrence test via
     weakness recognition on a subsequent operation. */
  function analyzeMistakes(ledger) {
    try { return analyzeMistakesInner(ledger); }
    catch (err) { return refuse("analyzeMistakes contained: " + String(err && err.message || err).slice(0, 200)); }
  }
  function analyzeMistakesInner(ledger) {
    if (!ledger || typeof ledger._events !== "function")
      return refuse("mistake analysis requires a ledger");
    var groups = Object.create(null);
    ledger._events().forEach(function (e) {
      if (!isObj(e)) return;
      if (e.outcome !== "failure" &&
          e.outcome !== "near-failure") return;
      var key = e.component;
      if (!groups[key]) groups[key] = { key: key,
        component: e.component, count: 0, nearFailures: 0,
        rootCauses: [], corrections: [], preventions: [] };
      var g = groups[key];
      if (e.outcome === "near-failure") g.nearFailures++;
      else g.count++;
      if (e.rootCause && g.rootCauses.indexOf(e.rootCause) < 0)
        g.rootCauses.push(e.rootCause);
      if (e.correction && g.corrections.indexOf(e.correction) < 0)
        g.corrections.push(e.correction);
      if (e.prevention && g.preventions.indexOf(e.prevention) < 0)
        g.preventions.push(e.prevention);
    });
    var list = Object.keys(groups).map(function (k) {
      var g = groups[k];
      g.recurring = g.count >= 2;
      g.correctionRecorded = g.corrections.length > 0;
      return g;
    }).sort(function (a, b) { return b.count - a.count; });
    return advisory({ mistakes: list,
      recurring: list.filter(function (g) { return g.recurring; })
        .length,
      note: "Recurrence test: beginOperation recognition " +
        "against historical signatures before related work." });
  }

  /* 4. Independent thinking: challenge a conclusion.
     Anti-echo-chamber: sources sharing one origin are one
     voice, not corroboration. Disagreement is generated,
     assumptions named, falsification test required. */
  function challengeConclusion(input) {
    var raw = clone(input);
    if (!isObj(raw) || !str(raw.conclusion, 1000))
      return refuse("challenge requires a conclusion");
    var sources = Array.isArray(raw.sources)
      ? raw.sources.slice(0, 100) : [];
    var origins = Object.create(null);
    sources.forEach(function (src) {
      if (isObj(src) && str(src.origin, 120))
        origins[src.origin.normalize("NFKC").replace(/[\u200b-\u200d\ufeff]/g, "").trim().toLowerCase()] = true;
    });
    var originCount = Object.keys(origins).length;
    var echo = sources.length > 1 && originCount <= 1;
    var assumptions = Array.isArray(raw.assumptions)
      ? raw.assumptions.slice(0, 100).filter(function (a) {
          return str(a, 300) && a.trim().length >= 10; }) : [];
    return advisory({
      conclusion: raw.conclusion,
      independentOrigins: originCount,
      echoChamberRisk: echo,
      disagreement: [
        "What evidence would make this conclusion false?",
        "Which assumption, if wrong, collapses it?",
        "What alternative explanation fits the same evidence?",
        "Is any supporting source repeating another source?"
      ],
      assumptionsNamed: assumptions,
      assumptionsMissing: assumptions.length === 0,
      falsificationTest: str(raw.falsificationTest, 500) ||
        "MISSING: no falsification test supplied; conclusion " +
        "stays unvalidated until one exists.",
      verdict: echo ? "echo-chamber risk: agreement is not " +
          "independent corroboration"
        : (assumptions.length === 0
          ? "assumptions unnamed: challenge incomplete"
          : "challenge recorded; conclusion not endorsed") });
  }

  /* 5. Knowledge expiry: old assumptions are never fact.
     Lessons/knowledge carry review dates; expired items are
     queued for reconsideration, never silently trusted. */
  function staleKnowledge(ledger, options) {
    try { return staleKnowledgeInner(ledger, options); }
    catch (err) { return refuse("staleKnowledge contained: " + String(err && err.message || err).slice(0, 200)); }
  }
  function staleKnowledgeInner(ledger, options) {
    if (!ledger || typeof ledger._lessons !== "function")
      return refuse("knowledge expiry requires a ledger");
    var opts = isObj(options) ? options : {};
    var nowMs = typeof opts.nowMs === "number" && isFinite(opts.nowMs)
      ? opts.nowMs : Date.now();
    var maxAgeMs = typeof opts.maxAgeMs === "number" &&
      isFinite(opts.maxAgeMs) && opts.maxAgeMs > 0
      ? Math.min(opts.maxAgeMs, 365 * 24 * 3600 * 1000)
      : 180 * 24 * 3600 * 1000;
    var lessons = ledger._lessons();
    var stale = [];
    Object.keys(lessons).forEach(function (id) {
      var l = lessons[id];
      if (!isObj(l)) { stale.push({ id: id, title: null,
        stage: null, occurredAt: null,
        action: "reconsider: malformed record" }); return; }
      var when = Date.parse(l.occurredAt || "");
      if (!isFinite(when) || when > nowMs ||
          nowMs - when > maxAgeMs)
        stale.push({ id: id, title: l.title, stage: l.stage,
          occurredAt: l.occurredAt || null,
          action: "reconsider: re-validate against current " +
            "evidence or retire; never treat as fact by age" });
    });
    return advisory({ stale: stale, checked:
      Object.keys(lessons).length,
      principle: "An old assumption is a hypothesis with a " +
        "history, never a fact." });
  }

  /* 6. Performance against alternatives: benchmark across
     accuracy, reliability, discovery, reasoning, efficiency
     and improvement. Failed comparisons are preserved in
     the ledger, not discarded. */
  function benchmarkAlternatives(ledger, input) {
    var raw = clone(input);
    if (!isObj(raw) || !Array.isArray(raw.alternatives) ||
        raw.alternatives.length < 2 ||
        raw.alternatives.length > 50)
      return refuse("benchmark requires at least two alternatives");
    var dims = ["accuracy", "reliability", "discovery",
      "reasoning", "efficiency", "improvement"];
    var scored = [];
    for (var i = 0; i < raw.alternatives.length; i++) {
      var alt = raw.alternatives[i];
      if (!isObj(alt) || !str(alt.name, 120))
        return refuse("each alternative requires a name");
      if (scored.some(function (x) {
            return x.name.toLowerCase() ===
              alt.name.trim().toLowerCase(); }))
        return refuse("duplicate alternative name refused: " +
          alt.name);
      var total = 0, per = {};
      for (var j = 0; j < dims.length; j++) {
        var v = alt[dims[j]];
        if (typeof v !== "number" || !isFinite(v) ||
            v < 0 || v > 1)
          return refuse("alternative " + alt.name + " dimension " +
            dims[j] + " must be a number in [0,1]; asserted " +
            "superiority without measured dimensions refused");
        per[dims[j]] = v;
        total += v;
      }
      scored.push({ name: alt.name, dimensions: per,
        mean: total / dims.length });
    }
    scored.sort(function (a, b) { return b.mean - a.mean; });
    var winner = scored[0];
    var self = scored.filter(function (x) {
      return x.name.trim().toLowerCase() === "apexvoidx"; })[0];
    var result = { ranking: scored, winner: winner.name,
      apexVoidXWon: !!self &&
        winner.name.trim().toLowerCase() === "apexvoidx" &&
        scored.length > 1 && winner.mean > scored[1].mean,
      dimensions: dims.slice(),
      note: "Caller-measured dimensions; failed comparisons " +
        "are preserved as evidence, not discarded." };
    try {
    if (ledger && typeof ledger.capture === "function")
      ledger.capture({ category: "evaluation",
        title: "Benchmark vs alternatives: winner " + winner.name,
        detail: scored.map(function (x) {
          return x.name + " mean " + x.mean.toFixed(3);
        }).join("; ") + ". " + (result.apexVoidXWon
          ? "ApexVoidX led this comparison."
          : "ApexVoidX did NOT lead; failure preserved."),
        component: "benchmark", tags: ["benchmark", "alternatives"],
        outcome: "neutral" });
    } catch (err) { /* benchmark result stands; capture contained */ }
    return advisory(result);
  }

  /* Capability self-assessment: improved / not improved /
     regressed / insufficient evidence, detecting declining
     accuracy, false positives, memory degradation,
     regressions and overconfidence. Never inflated. */
  function assessCapability(input) {
    var raw = clone(input);
    if (!isObj(raw) || !Array.isArray(raw.history) ||
        raw.history.length > 1000)
      return refuse("history capped at 1000 periods");
    if (!isObj(raw) || !Array.isArray(raw.history) ||
        raw.history.length < 4)
      return advisory({ assessment: "insufficient evidence",
        reason: "fewer than four measured periods; no " +
          "capability claim is made" });
    var dims = ["accuracy", "falsePositiveRate",
      "retrievalHitRate", "regressions", "confidence"];
    for (var i = 0; i < raw.history.length; i++) {
      var h = raw.history[i];
      if (!isObj(h)) return refuse("history entries must be objects");
      for (var j = 0; j < dims.length; j++) {
        if (h[dims[j]] !== undefined &&
            (typeof h[dims[j]] !== "number" ||
             !isFinite(h[dims[j]]) || h[dims[j]] < 0 ||
             (dims[j] !== "regressions" && h[dims[j]] > 1) ||
             (dims[j] === "regressions" &&
              (!Number.isInteger(h[dims[j]]) ||
               h[dims[j]] > 10000))))
          return refuse("history dimension " + dims[j] +
            " out of range");
      }
    }
    var first = raw.history[0];
    var last = raw.history[raw.history.length - 1];
    var signals = [];
    function delta(key) {
      return typeof first[key] === "number" &&
        typeof last[key] === "number" ? last[key] - first[key]
        : null;
    }
    var dAcc = delta("accuracy");
    var accSeries = raw.history.map(function (h) {
      return h.accuracy; }).filter(function (v) {
        return typeof v === "number"; });
    if (accSeries.length >= 3 &&
        Math.min.apply(null, accSeries) <=
          accSeries[0] - 0.1)
      signals.push("intermediate accuracy collapse (min " +
        Math.min.apply(null, accSeries).toFixed(3) + ")");
    if (dAcc !== null && dAcc <= -0.02)
      signals.push("declining accuracy (" + dAcc.toFixed(3) + ")");
    var dFp = delta("falsePositiveRate");
    if (dFp !== null && dFp >= 0.02)
      signals.push("rising false positives (" +
        dFp.toFixed(3) + ")");
    var dRet = delta("retrievalHitRate");
    if (dRet !== null && dRet <= -0.02)
      signals.push("memory degradation: retrieval hit rate " +
        dRet.toFixed(3));
    var dReg = delta("regressions");
    if (dReg !== null && dReg > 0)
      signals.push("regressions increasing (+" + dReg + ")");
    if (typeof last.confidence === "number" &&
        typeof last.accuracy === "number" &&
        last.confidence - last.accuracy >= 0.15)
      signals.push("overconfidence: confidence exceeds " +
        "accuracy by " +
        (last.confidence - last.accuracy).toFixed(3));
    var assessment;
    if (signals.length >= 2) assessment = "regressed";
    else if (signals.length === 1) assessment = "not improved";
    else if (dAcc !== null && dAcc >= 0.02 &&
             dFp !== null && dFp <= 0 &&
             dRet !== null && dRet >= 0 &&
             dReg !== null && dReg <= 0 &&
             typeof last.confidence === "number")
      assessment = "improved";
    else assessment = "not improved";
    return advisory({ assessment: assessment, signals: signals,
      periods: raw.history.length,
      note: "Self-assessment from caller-measured history; " +
        "insufficient evidence is a valid verdict and is " +
        "never upgraded by architecture or synthetic tests." });
  }


  /* Competitor-informed gaps (2026-12-22), existing module:
     ProjectMem-style file/component precheck before an edit,
     Hermes-style periodic review/curator nudge, Letta-style
     read-only lessons. Documented competitor capabilities
     were not hands-on tested; see COMPETITOR_BENCHMARK. */
  function precheck(ledger, input) {
    var raw = clone(input);
    if (!ledger || typeof ledger._events !== "function" ||
        !isObj(raw) || !str(raw.target, 300))
      return refuse("precheck requires a ledger and target");
    var target = raw.target.toLowerCase();
    var warnings = [];
    ledger._events().forEach(function (e) {
      if (!isObj(e)) return;
      var hay = (e.component + " " + e.title + " " +
        e.tags.join(" ")).toLowerCase();
      if (hay.indexOf(target) >= 0 &&
          (e.outcome === "failure" ||
           e.outcome === "near-failure"))
        warnings.push({ title: e.title, outcome: e.outcome,
          rootCause: e.rootCause, prevention: e.prevention });
    });
    var begun = ledger.beginOperation({
      description: "precheck " + raw.target,
      component: raw.component, tags: raw.tags });
    return advisory({ target: raw.target, warnings: warnings,
      recognized: begun.ok ? begun.recognized : [],
      proceed: warnings.length === 0,
      note: "Advisory precheck before edit/operation; " +
        "recorded failures surface first, not after." });
  }
  function reviewDue(ledger, options) {
    if (!ledger || typeof ledger._lessons !== "function")
      return refuse("review requires a ledger");
    var opts = isObj(options) ? options : {};
    var nowMs = typeof opts.nowMs === "number" &&
      isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    var intervalMs = 7 * 24 * 3600 * 1000;
    var lessons = ledger._lessons();
    var due = Object.keys(lessons).filter(function (id) {
      var l = lessons[id];
      if (!isObj(l)) return true;
      var when = Date.parse(l.occurredAt || "");
      return l.stage === "proposed" ||
        (isFinite(when) && nowMs - when > intervalMs &&
         !(l.applications || []).length);
    });
    return advisory({ reviewDue: due,
      curatorNote: "Periodic review: validate, apply, retire " +
        "or archive proposed/unused lessons; nothing is " +
        "auto-promoted or auto-deleted." });
  }

  /* Final strategic layer (2026-12-22), existing module:
     causal memory, intelligence health score, knowledge
     self-challenge, canonical record with rebuildable
     derived indexes, compounding test, limitation discovery.
     Stop building bigger; prove capable/independent/reliable. */

  /* Causal memory first-class: cause -> effect links over
     recorded events/lessons, queryable both directions.
     Correlation is labelled; causation requires a recorded
     intervention or validated lesson, never asserted. */
  function causalMemory(ledger) {
    if (!ledger || typeof ledger._events !== "function")
      return refuse("causal memory requires a ledger");
    var links = [];
    ledger._events().forEach(function (e) {
      if (!isObj(e)) return;
      if (e.rootCause)
        links.push({ cause: e.rootCause, effect: e.title,
          component: e.component, outcome: e.outcome,
          correction: e.correction, prevention: e.prevention,
          evidenceClass: e.correction
            ? "recorded-intervention" : "recorded-association" });
    });
    return advisory({ links: links,
      note: "Recorded association is not causation; only a " +
        "recorded intervention/correction upgrades the class." });
  }

  /* Intelligence health score: dimensions kept separate,
     each with sample size and uncertainty; no dimension
     hides another's failure behind a composite. */
  function intelligenceHealth(input) {
    var raw = clone(input);
    if (!isObj(raw) || !isObj(raw.dimensions))
      return refuse("health requires dimension measurements");
    var names = ["accuracy", "learning", "evidence", "research",
      "security", "offline", "efficiency"];
    var out = {}, weakest = null;
    for (var i = 0; i < names.length; i++) {
      var d = raw.dimensions[names[i]];
      if (!isObj(d) || typeof d.score !== "number" ||
          !isFinite(d.score) || d.score < 0 || d.score > 1 ||
          !Number.isInteger(d.sample) || d.sample < 0)
        return refuse("dimension " + names[i] +
          " requires score in [0,1] and integer sample");
      var uncertainty = d.sample === 0 ? 1
        : Math.min(1, 1.96 * Math.sqrt(
            d.score * (1 - d.score) / d.sample));
      out[names[i]] = { score: d.score, sample: d.sample,
        uncertainty: uncertainty,
        evidence: d.sample === 0 ? "insufficient evidence"
          : (d.synthetic === true ? "synthetic" : "measured") };
      if (!weakest || d.score < out[weakest].score)
        weakest = names[i];
    }
    return advisory({ dimensions: out, weakest: weakest,
      composite: null,
      note: "No composite: a strong dimension never hides a " +
        "failing one. Sample and uncertainty travel with " +
        "every score; synthetic stays labelled." });
  }

  /* Knowledge challenges itself: revise a lesson/conclusion
     only with recorded reason and new evidence; the change
     of mind and why are preserved, never overwritten. */
  function reviseKnowledge(ledger, input) {
    var raw = clone(input);
    if (!ledger || typeof ledger.capture !== "function" ||
        !isObj(raw) || !str(raw.subject, 300) ||
        !str(raw.previous, 1000) || !str(raw.revised, 1000) ||
        !str(raw.why, 1000) || !str(raw.evidenceRef, 300))
      return refuse("revision requires subject, previous, " +
        "revised, why and evidenceRef; changing mind without " +
        "a recorded reason is refused");
    if (raw.previous.trim() === raw.revised.trim())
      return refuse("revision identical to previous position");
    var captured = ledger.capture({ category: "user-correction",
      title: "Knowledge revised: " + raw.subject,
      detail: "Previous: " + raw.previous + " Revised: " +
        raw.revised + " Why: " + raw.why,
      component: str(raw.component, 120) || "knowledge",
      tags: ["revision", "self-challenge"], outcome: "neutral",
      evidenceRef: raw.evidenceRef });
    return advisory({ revised: captured.ok,
      event: captured.event || null,
      note: "Previous position preserved in the record; " +
        "the change and its reason are the evidence." });
  }

  /* Long-lifetime canonical record: events are canonical;
     every derived index is rebuildable from them alone and
     rebuild is verified against the live status. */
  function rebuildIndexes(ledger) {
    if (!ledger || typeof ledger._events !== "function")
      return refuse("rebuild requires a ledger");
    var events = ledger._events();
    var byCategory = Object.create(null);
    var byComponent = Object.create(null);
    var failures = 0;
    events.forEach(function (e) {
      if (!isObj(e)) return;
      byCategory[e.category] = (byCategory[e.category] || 0) + 1;
      byComponent[e.component] =
        (byComponent[e.component] || 0) + 1;
      if (e.outcome === "failure") failures++;
    });
    var st = ledger.status();
    return advisory({ rebuilt: { byCategory: byCategory,
        byComponent: byComponent, failures: failures,
        events: events.length },
      matchesLive: st.events === events.length &&
        JSON.stringify(st.byCategory) ===
          JSON.stringify(byCategory),
      note: "Canonical record is the event chain; indexes " +
        "are derived and disposable." });
  }

  /* Compounding test: repeated, unseen, control, no-learning
     and longitudinal restart/update arms, recomputed from
     raw cases. Synthetic unless real cases are supplied and
     labelled; improvement must beat BOTH controls. */
  function compoundingTest(input) {
    var raw = clone(input);
    if (!isObj(raw)) return refuse("compounding test input required");
    var arms = ["repeated", "unseen", "control", "noLearning",
      "longitudinal"];
    var rates = {};
    for (var i = 0; i < arms.length; i++) {
      var list = raw[arms[i]];
      if (!Array.isArray(list) || list.length < 8 ||
          list.length > 10000)
        return refuse("arm " + arms[i] +
          " requires >=8 raw cases");
      var ids = Object.create(null), wins = 0;
      for (var j = 0; j < list.length; j++) {
        var c = list[j];
        if (!isObj(c) || !str(c.caseId, 120) ||
            typeof c.success !== "boolean")
          return refuse("arm " + arms[i] + " cases invalid");
        var cid = c.caseId.trim();
        if (ids[cid]) return refuse("duplicate case id in " +
          arms[i]);
        ids[cid] = true;
        if (c.success === true) wins++;
      }
      rates[arms[i]] = wins / list.length;
    }
    var compounding = rates.unseen > rates.control &&
      rates.unseen > rates.noLearning &&
      rates.longitudinal >= rates.unseen - 0.05;
    return advisory({ rates: rates, compounding: compounding,
      evidenceClass: raw.realRecords === true
        ? "caller-supplied real records" : "synthetic",
      note: "Compounding requires unseen transfer beating " +
        "both controls and surviving longitudinal restart/" +
        "update; repeated-task gains alone are memorization." });
  }

  /* Discover own limitations; propose isolated experiments.
     Proposals never auto-run in production. */
  function discoverLimitations(ledger, supervisor) {
    var limits = [];
    var loop = ledger ? verifyLearningLoop(ledger) : null;
    if (loop && loop.alerts)
      loop.alerts.forEach(function (a) {
        limits.push({ limitation: a,
          experiment: "Isolated: reproduce the alert condition " +
            "in a sandbox ledger, fix, re-verify loop healthy " +
            "before any production change." });
      });
    var risks = anticipateFailures(ledger, supervisor);
    if (risks.ok) risks.risks.forEach(function (r) {
      limits.push({ limitation: r.risk,
        experiment: "Isolated: " + r.prevention });
    });
    var stale = ledger ? staleKnowledge(ledger) : null;
    if (stale && stale.stale.length)
      limits.push({ limitation: stale.stale.length +
          " knowledge items past review age",
        experiment: "Isolated: re-validate stale lessons " +
          "against current evidence; retire or renew." });
    return advisory({ limitations: limits,
      note: "Experiments are proposals for isolated testing; " +
        "promotion requires measured improvement and owner " +
        "authorization." });
  }
  function advise() {
    return advisory({ component: "continuous-learning-resilience",
      version: SPEC.version, categories: CATEGORIES.slice(),
      stages: STAGES.slice(), directive: SPEC.directive,
      honestLimits: SPEC.honestLimits.slice(),
      note: "Compounding intelligence and compounding " +
        "reliability. Advisory only: never a score, confidence " +
        "or publication change; no auto-promotion or production " +
        "self-modification; not AGI/ASI." });
  }

  var api = { SPEC: SPEC, HISTORICAL: clone(HISTORICAL),
    LEDGER_KEY: LEDGER_KEY, PIN_KEY: PIN_KEY,
    SENTINEL_KEY: SENTINEL_KEY,
    MIN_EVALUATION_APPLICATIONS: MIN_EVALUATION_APPLICATIONS,
    FAILURE_CATALOGUE: clone(FAILURE_CATALOGUE),
    EVIDENCE_CLASSES: EVIDENCE_CLASSES.slice(),
    createLedger: createLedger, createLedgerStore: createLedgerStore,
    syntheticMechanismToken: syntheticMechanismToken,
    mergeLedgerStates: mergeLedgerStates,
    createSupervisor: createSupervisor,
    acceptanceDemo: acceptanceDemo, advise: advise,
    verifyLearningLoop: verifyLearningLoop,
    anticipateFailures: anticipateFailures,
    analyzeMistakes: analyzeMistakes,
    challengeConclusion: challengeConclusion,
    staleKnowledge: staleKnowledge,
    benchmarkAlternatives: benchmarkAlternatives,
    assessCapability: assessCapability,
    precheck: precheck, reviewDue: reviewDue,
    causalMemory: causalMemory,
    intelligenceHealth: intelligenceHealth,
    reviseKnowledge: reviseKnowledge,
    rebuildIndexes: rebuildIndexes,
    compoundingTest: compoundingTest,
    discoverLimitations: discoverLimitations,
    hash: hash, stableStringify: stable };
  root.ApexResilience = api;
  if (typeof module !== "undefined" && module.exports)
    module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
