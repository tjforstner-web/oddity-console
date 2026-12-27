"use strict";
/* ApexVoidX core schema — versioned, domain-agnostic records.
   Feasibility milestone: a working platform needs one record shape
   that every domain adapter, the Competitive Engine, the Vault/CE
   store, the prediction ledger and the human review queue can share,
   instead of each subsystem inventing its own fields.

   Record types: claim, evidence, assessment, prediction, resolution,
   review. Every record carries:
     schemaVersion  "apexvoidx.core.v1" (exact; unknown versions are
                    refused, never silently reinterpreted)
     recordType     one of the six types above
     id             stable slug
     createdAt      ISO timestamp
     provenance     { origin, actorId?, actorKind?, source?,
                      capturedAt?, synthetic? } — origin is one of
                      human | agent | system | import |
                      synthetic-fixture. Synthetic/hypothetical
                      fixtures must say so in provenance; a fixture
                      presented as real evidence is a validation
                      error (see evidence rules).
     unknowns       array of strings or {id, question, owner?,
                      resolutionTest?} — explicit, never omitted.
     abstain        assessments (and optionally claims) state
                    abstention explicitly; an abstaining assessment
                    must have headlineProbability === null and named
                    abstainReasons. No headline number to quote.

   This module validates shape and cross-field honesty rules only.
   It does not grade claims (frozen grader untouched), does not
   publish anything, computes no rating, and makes no network calls.
   Domain adapters (domain-adapters.js) normalize domain inputs into
   these records; platform-flow.js moves them end to end. */
(function (root) {
  var SCHEMA_VERSION = "apexvoidx.core.v1";
  var VERSION = "core-schema-v1-2026-12-27";
  var RECORD_TYPES = ["claim", "evidence", "assessment", "prediction",
    "resolution", "review"];
  var ORIGINS = ["human", "agent", "system", "import", "synthetic-fixture"];
  var ACTOR_KINDS = ["human", "agent", "system"];
  var STANCES = ["supporting", "contradicting", "mixed", "neutral"];
  var QUALITIES = ["primary", "institutional", "expert", "reporting",
    "social", "anonymous", "unknown"];
  var ASSESSMENT_STATES = ["not-investigated", "insufficient-evidence",
    "contested", "supported", "contradicted"];
  var CLAIM_STATUSES = ["draft", "under-review", "assessed", "locked",
    "resolved", "withdrawn"];
  var REVIEW_DECISIONS = ["pending", "approved", "rejected",
    "request-evidence"];
  var ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,120}$/;
  var SLUG_RE = /^[a-z][a-z0-9-]{1,60}$/;
  var SHA256_RE = /^[0-9a-f]{64}$/;

  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function isDate(s) { return typeof s === "string" && !isNaN(Date.parse(s)); }
  function text(v) { return typeof v === "string" ? v.trim() : ""; }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  /* Identity comparison is normalized: surrounding/internal
     whitespace and case never turn the submitter into a different
     reviewer (" Owner " / "OWNER" is still "owner"). */
  function normalizeActorId(v) {
    return typeof v === "string" ? v.trim().replace(/\s+/g, " ").toLowerCase() : "";
  }
  function isSyntheticRecord(r) {
    return !!r && (r.synthetic === true ||
      (isObj(r.provenance) && (r.provenance.synthetic === true ||
        r.provenance.origin === "synthetic-fixture")));
  }
  /* Parse the URL and judge the hostname, never a substring: a
     synthetic fixture URL must actually resolve (syntactically) to
     an example.* host, with no userinfo that could disguise the
     real host (https://example.test@evil.example/ is evil.example). */
  function parseEvidenceUrl(url) {
    if (typeof url !== "string" || url !== url.trim() || /[\s\\]/.test(url))
      return null;
    try {
      var u = new URL(url);
      if (u.protocol !== "http:" && u.protocol !== "https:") return null;
      if (u.username || u.password) return null;
      var host = u.hostname.toLowerCase().replace(/\.$/, "");
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
      return u;
    } catch (e) { return null; }
  }
  function isExampleHostname(hostname) {
    var h = String(hostname || "").toLowerCase().replace(/\.$/, "");
    return ["example.test", "example.com", "example.org", "example.net"]
      .some(function (base) { return h === base || h.endsWith("." + base); });
  }
  var FIXTURE_MARKER_RE =
    /(hypothetical|synthetic)[^a-z0-9]{0,24}fixture|fixture[^a-z0-9]{0,24}(passage|evidence|claim|data)|\(fixture\)/i;
  function hasFixtureMarker(v) {
    if (typeof v === "string") return FIXTURE_MARKER_RE.test(v);
    if (Array.isArray(v)) return v.some(hasFixtureMarker);
    if (isObj(v)) return Object.keys(v).some(function (k) {
      return hasFixtureMarker(v[k]); });
    return false;
  }
  var ALLOWED_FIELDS = {
    claim: ["schemaVersion", "recordType", "id", "createdAt", "provenance",
      "unknowns", "text", "domain", "status", "abstain", "resolution",
      "domainFields", "synthetic"],
    evidence: ["schemaVersion", "recordType", "id", "createdAt", "provenance",
      "unknowns", "claimId", "passage", "stance", "quality", "synthetic"],
    assessment: ["schemaVersion", "recordType", "id", "createdAt", "provenance",
      "unknowns", "claimId", "state", "probability", "headlineProbability",
      "interval", "abstain", "abstainReasons", "independentRoots",
      "engineVersion", "evidenceIds", "vaultEntryHash", "vaultSeq", "synthetic"],
    prediction: ["schemaVersion", "recordType", "id", "createdAt", "provenance",
      "unknowns", "proposition", "probability", "comparatorProbability",
      "resolution", "status", "lockedAt", "notAlreadyResolved", "hash",
      "prevHash", "subject", "claimId", "synthetic"],
    resolution: ["schemaVersion", "recordType", "id", "createdAt", "provenance",
      "unknowns", "predictionId", "outcomeType", "outcome", "executedCheck",
      "checkSource", "resolvedAt", "ruleCitation", "recordHash", "synthetic"],
    review: ["schemaVersion", "recordType", "id", "createdAt", "provenance",
      "unknowns", "subjectId", "subjectType", "claimId", "decision",
      "submittedBy", "reviewer", "decidedAt", "rationale",
      "publicationStatus", "synthetic"]
  };
  var PROVENANCE_FIELDS = ["origin", "actorId", "actorKind", "source",
    "capturedAt", "synthetic"];
  var EVIDENCE_PROVENANCE_FIELDS = PROVENANCE_FIELDS.concat(
    ["url", "retrievedAt", "locator", "exactPassage", "passageSha256",
     "rootId", "derivedFrom"]);
  function refuseExtraFields(obj, allowed, errors, label) {
    if (!isObj(obj)) return;
    Object.keys(obj).forEach(function (k) {
      if (allowed.indexOf(k) < 0)
        errors.push(label + " has unknown field " + JSON.stringify(k) +
          " (extra fields are refused, never silently carried)");
    });
  }

  /* Optional passage-hash verification: reuse the Competitive
     Engine's SHA-256 when it is loaded (Node sibling or browser
     global). Absence downgrades to a warning, never a silent pass
     claimed as verified. */
  var nodeCe = null;
  if (typeof module !== "undefined" && module.exports &&
      typeof require === "function") {
    try { nodeCe = require("./competitive-engine.js"); } catch (e) { nodeCe = null; }
  }
  function ceMod() { return nodeCe || root.ApexCompetitiveEngine || null; }

  function validateUnknowns(unknowns, errors, label) {
    if (!Array.isArray(unknowns)) {
      errors.push(label + ".unknowns must be an array (explicit, possibly empty)");
      return;
    }
    unknowns.forEach(function (u, i) {
      if (typeof u === "string") {
        if (!u.trim()) errors.push(label + ".unknowns[" + i + "] must not be empty");
      } else if (isObj(u)) {
        refuseExtraFields(u, ["id", "question", "owner", "resolutionTest"],
          errors, label + ".unknowns[" + i + "]");
        if (!text(u.question) && !text(u.id))
          errors.push(label + ".unknowns[" + i + "] needs a question or id");
      } else {
        errors.push(label + ".unknowns[" + i + "] must be a string or object");
      }
    });
  }

  function validateProvenance(p, errors, label, recordType) {
    if (!isObj(p)) {
      errors.push(label + ".provenance must be an object");
      return;
    }
    refuseExtraFields(p, recordType === "evidence"
      ? EVIDENCE_PROVENANCE_FIELDS : PROVENANCE_FIELDS, errors,
      label + ".provenance");
    if (p.actorId != null && (typeof p.actorId !== "string" || !p.actorId.trim()))
      errors.push(label + ".provenance.actorId must be a non-empty string when present");
    if (p.source != null && typeof p.source !== "string")
      errors.push(label + ".provenance.source must be a string when present");
    if (p.synthetic != null && typeof p.synthetic !== "boolean")
      errors.push(label + ".provenance.synthetic must be a boolean when present");
    if (ORIGINS.indexOf(p.origin) < 0)
      errors.push(label + ".provenance.origin must be one of " + ORIGINS.join(", "));
    if (p.actorKind != null && ACTOR_KINDS.indexOf(p.actorKind) < 0)
      errors.push(label + ".provenance.actorKind must be human, agent or system");
    if (p.capturedAt != null && !isDate(p.capturedAt))
      errors.push(label + ".provenance.capturedAt must be a parseable date/time");
    if (p.origin === "synthetic-fixture" && p.synthetic !== true)
      errors.push(label + ".provenance.synthetic must be true for synthetic-fixture origin");
    if (p.synthetic === true && p.origin !== "synthetic-fixture")
      errors.push(label + " is marked synthetic but provenance.origin is not synthetic-fixture");
  }

  function validateEnvelope(r, errors, label, opts) {
    opts = isObj(opts) ? opts : {};
    if (r.schemaVersion !== SCHEMA_VERSION)
      errors.push(label + ".schemaVersion must be " + SCHEMA_VERSION +
        " (got " + JSON.stringify(r.schemaVersion == null ? null : r.schemaVersion) + ")");
    if (RECORD_TYPES.indexOf(r.recordType) < 0)
      errors.push(label + ".recordType must be one of " + RECORD_TYPES.join(", "));
    if (typeof r.id !== "string" || !ID_RE.test(r.id))
      errors.push(label + ".id must be a stable slug");
    if (!isDate(r.createdAt))
      errors.push(label + ".createdAt must be a parseable date/time");
    validateProvenance(r.provenance, errors, label, r.recordType);
    /* Synthetic marking must be consistent wherever it appears:
       relabelling provenance alone cannot launder a fixture. */
    if (r.synthetic != null && typeof r.synthetic !== "boolean")
      errors.push(label + ".synthetic must be a boolean when present");
    if (r.synthetic === true && !(isObj(r.provenance) &&
        r.provenance.origin === "synthetic-fixture" &&
        r.provenance.synthetic === true))
      errors.push(label + " is marked synthetic but provenance is not synthetic-fixture");
    if (isObj(r.provenance) && r.provenance.synthetic === true &&
        r.synthetic === false)
      errors.push(label + ".synthetic=false contradicts synthetic provenance (relabel refused)");
    if (ALLOWED_FIELDS[r.recordType])
      refuseExtraFields(r, ALLOWED_FIELDS[r.recordType], errors, label);
    validateUnknowns(r.unknowns, errors, label);
    if (r.published === true)
      errors.push(label + ".published must never be true on a core record " +
        "(publication is a separate owner-gated act, not a record field)");
  }

  function validateResolutionSpec(spec, errors, label, required, warnings) {
    if (spec == null) {
      if (required) errors.push(label + ".resolution is required");
      return;
    }
    if (!isObj(spec)) { errors.push(label + ".resolution must be an object"); return; }
    refuseExtraFields(spec, ["test", "sourceOfTruth", "deadline", "timezone",
      "tieRule", "voidRule"], errors, label + ".resolution");
    ["test", "sourceOfTruth", "tieRule", "voidRule"].forEach(function (k) {
      if (text(spec[k]).length < 8)
        errors.push(label + ".resolution." + k + " must be a substantive string");
    });
    if (!isDate(spec.deadline)) {
      /* A draft claim may carry a resolution spec before its deadline
         is set (warning, not prediction-ready); a prediction may not. */
      if (required || spec.deadline != null)
        errors.push(label + ".resolution.deadline must be a parseable date/time");
      else if (warnings)
        warnings.push(label + ".resolution.deadline not set yet: not prediction-ready");
    }
    if (spec.timezone != null) {
      try { new Intl.DateTimeFormat("en", { timeZone: spec.timezone }); }
      catch (e) { errors.push(label + ".resolution.timezone must be a valid IANA timezone"); }
    }
  }

  function probInBand(v) {
    return typeof v === "number" && isFinite(v) && v >= 0.02 && v <= 0.98;
  }

  var validators = {
    claim: function (r, errors, warnings, opts) {
      if (text(r.text).length < 8)
        errors.push("claim.text must be a substantive string");
      if (typeof r.domain !== "string" || !SLUG_RE.test(r.domain))
        errors.push("claim.domain must be a lowercase slug (domain-agnostic core, named domain)");
      if (r.status != null && CLAIM_STATUSES.indexOf(r.status) < 0)
        errors.push("claim.status must be one of " + CLAIM_STATUSES.join(", "));
      if (r.abstain != null && typeof r.abstain !== "boolean")
        errors.push("claim.abstain must be a boolean when present");
      validateResolutionSpec(r.resolution, errors, "claim", false, warnings);
      if (!r.resolution)
        warnings.push("claim has no resolution spec yet: not prediction-ready");
      if (r.domainFields != null && !isObj(r.domainFields))
        errors.push("claim.domainFields must be an object when present");
      if (!isSyntheticRecord(r) &&
          (hasFixtureMarker(r.text) || hasFixtureMarker(r.domainFields)))
        errors.push("claim carries synthetic/hypothetical fixture markers " +
          "but provenance is not synthetic-fixture (relabel refused)");
    },
    evidence: function (r, errors, warnings, opts) {
      if (typeof r.claimId !== "string" || !ID_RE.test(r.claimId))
        errors.push("evidence.claimId must reference a claim id");
      if (text(r.passage).length < 20)
        errors.push("evidence.passage must be an auditable exact passage (>= 20 chars)");
      if (STANCES.indexOf(r.stance) < 0)
        errors.push("evidence.stance must be one of " + STANCES.join(", "));
      if (r.quality != null && QUALITIES.indexOf(r.quality) < 0)
        errors.push("evidence.quality must be one of " + QUALITIES.join(", "));
      var p = isObj(r.provenance) ? r.provenance : {};
      /* Evidence provenance is stricter than the envelope: a passage
         without source/url/retrievedAt/locator cannot be audited and
         must not enter the platform as evidence. Synthetic fixtures
         use example.test URLs and say so. */
      if (!text(p.source)) errors.push("evidence.provenance.source is required");
      var parsedUrl = parseEvidenceUrl(p.url);
      if (!parsedUrl)
        errors.push("evidence.provenance.url must be an http(s) URL with a " +
          "parseable hostname and no userinfo");
      if (!isDate(p.retrievedAt))
        errors.push("evidence.provenance.retrievedAt must be a parseable date/time");
      else if (Date.parse(p.retrievedAt) >
          (isDate(opts.now) ? Date.parse(opts.now) : Date.now()))
        errors.push("evidence.provenance.retrievedAt is in the future");
      if (!text(p.locator)) errors.push("evidence.provenance.locator is required");
      if (p.exactPassage !== true)
        warnings.push("evidence passage is not attested exact (exactPassage !== true): discounted, never upgraded");
      if (p.passageSha256 != null) {
        if (typeof p.passageSha256 !== "string" || !SHA256_RE.test(p.passageSha256))
          errors.push("evidence.provenance.passageSha256 must be a SHA-256 hex digest");
        else {
          var ce = ceMod();
          if (ce && ce.passageHash) {
            if (ce.passageHash(r.passage) !== p.passageSha256)
              errors.push("evidence passage hash mismatch (quarantine)");
          } else {
            warnings.push("passage hash present but unverified (competitive-engine not loaded)");
          }
        }
      } else {
        warnings.push("evidence has no passageSha256: provenance incomplete");
      }
      if (parsedUrl && isSyntheticRecord(r) &&
          !isExampleHostname(parsedUrl.hostname))
        errors.push("synthetic fixture evidence must use an example.test/example.* " +
          "hostname, never a real-looking source URL");
      if (parsedUrl && !isSyntheticRecord(r) &&
          isExampleHostname(parsedUrl.hostname))
        errors.push("evidence URL hostname is example.* but provenance is not " +
          "synthetic-fixture (relabel refused)");
      if (!isSyntheticRecord(r) &&
          (hasFixtureMarker(r.passage) || hasFixtureMarker(p.source)))
        errors.push("evidence carries synthetic/hypothetical fixture markers " +
          "but provenance is not synthetic-fixture (relabel refused)");
    },
    assessment: function (r, errors, warnings, opts) {
      if (typeof r.claimId !== "string" || !ID_RE.test(r.claimId))
        errors.push("assessment.claimId must reference a claim id");
      if (ASSESSMENT_STATES.indexOf(r.state) < 0)
        errors.push("assessment.state must be one of " + ASSESSMENT_STATES.join(", "));
      if (!probInBand(r.probability))
        errors.push("assessment.probability must be in [0.02, 0.98] (uncalibrated evidence balance)");
      if (typeof r.abstain !== "boolean")
        errors.push("assessment.abstain must be an explicit boolean");
      if (r.abstain === true) {
        if (r.headlineProbability !== null)
          errors.push("abstaining assessment must have headlineProbability === null (no number to quote)");
        if (!Array.isArray(r.abstainReasons) || !r.abstainReasons.length)
          errors.push("abstaining assessment must name abstainReasons");
      } else if (r.abstain === false) {
        if (!probInBand(r.headlineProbability))
          errors.push("non-abstaining assessment must carry headlineProbability in [0.02, 0.98]");
      }
      if (r.interval != null) {
        var iv = r.interval;
        if (!Array.isArray(iv) || iv.length !== 2 ||
            iv.some(function (x) { return typeof x !== "number" || x < 0 || x > 1; }) ||
            iv[0] > iv[1])
          errors.push("assessment.interval must be [low, high] within [0,1]");
      }
      if (r.independentRoots != null &&
          (!Number.isInteger(r.independentRoots) || r.independentRoots < 0))
        errors.push("assessment.independentRoots must be a non-negative integer");
      if (!text(r.engineVersion))
        warnings.push("assessment.engineVersion missing: which engine produced this is unknown");
      if (r.evidenceIds != null && !Array.isArray(r.evidenceIds))
        errors.push("assessment.evidenceIds must be an array when present");
    },
    prediction: function (r, errors, warnings, opts) {
      if (text(r.proposition).length < 8)
        errors.push("prediction.proposition must be a substantive string");
      if (!probInBand(r.probability))
        errors.push("prediction.probability must be in [0.02, 0.98]");
      if (!probInBand(r.comparatorProbability))
        errors.push("prediction.comparatorProbability must be in [0.02, 0.98] (locked comparator required)");
      validateResolutionSpec(r.resolution, errors, "prediction", true);
      if (r.status != null && ["draft", "locked"].indexOf(r.status) < 0)
        errors.push("prediction.status must be draft or locked");
      if (r.status === "locked") {
        if (!isDate(r.lockedAt))
          errors.push("locked prediction must carry lockedAt");
        else if (r.resolution && isDate(r.resolution.deadline) &&
                 Date.parse(r.lockedAt) >= Date.parse(r.resolution.deadline))
          errors.push("lockedAt must precede the resolution deadline (no backdating / already-resolved)");
        if (r.notAlreadyResolved !== true)
          errors.push("locked prediction must assert notAlreadyResolved === true");
      }
      if (r.subject != null && (typeof r.subject !== "string" ||
          !/^[A-Za-z][A-Za-z0-9_-]{1,40}$/.test(r.subject)))
        errors.push("prediction.subject must be a stable slug when present");
      if (isSyntheticRecord(r) && r.subject != null &&
          !/^synthetic[-_]/.test(r.subject))
        errors.push("synthetic prediction subject must be labelled synthetic-* " +
          "(synthetic marking must survive into the ledger subject)");
      if (!isSyntheticRecord(r) && typeof r.subject === "string" &&
          /^synthetic[-_]/.test(r.subject))
        errors.push("prediction subject is labelled synthetic but provenance " +
          "is not synthetic-fixture (relabel refused)");
      if (r.hash != null && (typeof r.hash !== "string" || !SHA256_RE.test(r.hash)))
        errors.push("prediction.hash must be a SHA-256 hex digest when present");
      if (r.prevHash != null && r.prevHash !== "GENESIS" &&
          (typeof r.prevHash !== "string" || !SHA256_RE.test(r.prevHash)))
        errors.push("prediction.prevHash must be GENESIS or a SHA-256 hex digest");
    },
    resolution: function (r, errors, warnings, opts) {
      if (typeof r.predictionId !== "string" || !ID_RE.test(r.predictionId))
        errors.push("resolution.predictionId must reference a prediction id");
      var types = ["resolved", "void", "tie", "excluded"];
      if (types.indexOf(r.outcomeType) < 0)
        errors.push("resolution.outcomeType must be one of " + types.join(", "));
      if (r.outcomeType === "resolved") {
        if (r.outcome !== 0 && r.outcome !== 1)
          errors.push("resolved outcome must be 0 or 1");
        if (r.executedCheck !== true)
          errors.push("a scored resolution requires executedCheck === true (no check, no score)");
        if (!text(r.checkSource))
          errors.push("resolution.checkSource must name the source actually checked");
        if (!isDate(r.resolvedAt))
          errors.push("resolution.resolvedAt must be a parseable date/time");
      } else if (types.indexOf(r.outcomeType) >= 0) {
        if (r.outcome != null)
          errors.push(r.outcomeType + " resolution is unscored: outcome must be null");
        if (!text(r.ruleCitation))
          errors.push(r.outcomeType + " resolution must cite the locked pre-registered rule");
      }
      if (r.recordHash != null &&
          (typeof r.recordHash !== "string" || !SHA256_RE.test(r.recordHash)))
        errors.push("resolution.recordHash must bind the locked record hash when present");
    },
    review: function (r, errors, warnings, opts) {
      if (typeof r.subjectId !== "string" || !ID_RE.test(r.subjectId))
        errors.push("review.subjectId must reference the reviewed record id");
      if (RECORD_TYPES.indexOf(r.subjectType) < 0 || r.subjectType === "review")
        errors.push("review.subjectType must name the reviewed record type");
      if (REVIEW_DECISIONS.indexOf(r.decision) < 0)
        errors.push("review.decision must be one of " + REVIEW_DECISIONS.join(", "));
      var sub = isObj(r.submittedBy) ? r.submittedBy : null;
      if (sub) refuseExtraFields(sub, ["id", "kind"], errors, "review.submittedBy");
      if (!sub || !normalizeActorId(sub.id) || ACTOR_KINDS.indexOf(sub.kind) < 0)
        errors.push("review.submittedBy must be {id, kind: human|agent|system}");
      if (r.decision === "pending") {
        /* A pending review carries no decision artefacts: it cannot
           be "re-decided" to pending to smuggle a reviewer/rationale
           or to overwrite a recorded decision. */
        if (r.reviewer != null || r.decidedAt != null || r.rationale != null)
          errors.push("pending review must have reviewer/decidedAt/rationale null");
      } else if (REVIEW_DECISIONS.indexOf(r.decision) >= 0) {
        var rev = isObj(r.reviewer) ? r.reviewer : null;
        if (rev) refuseExtraFields(rev, ["id", "kind"], errors, "review.reviewer");
        if (!rev || !normalizeActorId(rev.id))
          errors.push("decided review must record reviewer {id, kind}");
        else {
          /* Semi-automatic queue, human decision: an agent may
             prepare and submit, never approve — least of all its
             own submission. */
          if (rev.kind !== "human")
            errors.push("review decision must come from a human reviewer (agent/system cannot decide)");
          if (sub && normalizeActorId(rev.id) === normalizeActorId(sub.id))
            errors.push("reviewer cannot decide their own submission (no self-approval)");
        }
        if (!isDate(r.decidedAt))
          errors.push("decided review must carry decidedAt");
        if (text(r.rationale).length < 4)
          errors.push("decided review must record a rationale");
      }
      if (r.publicationStatus != null && r.publicationStatus !== "unpublished")
        errors.push("review.publicationStatus must stay \"unpublished\": approval is not publication");
    }
  };

  function validateRecord(record, opts) {
    opts = isObj(opts) ? opts : {};
    var errors = [], warnings = [];
    if (!isObj(record))
      return { ok: false, errors: ["record must be an object"], warnings: warnings };
    try { JSON.stringify(record); }
    catch (e) { errors.push("record is not JSON-safe: " + e.message); }
    validateEnvelope(record, errors, record.recordType || "record", opts);
    var fn = validators[record.recordType];
    if (fn) fn(record, errors, warnings, opts);
    return { ok: errors.length === 0, errors: errors, warnings: warnings,
      recordType: record.recordType || null, id: record.id || null };
  }

  /* Bundle validation: every record valid, ids unique per type, and
     cross-references (evidence->claim, assessment->claim,
     resolution->prediction, review->subject) resolve inside the
     bundle when the referenced collection is present. */
  function validateBundle(bundle, opts) {
    opts = isObj(opts) ? opts : {};
    var errors = [], warnings = [];
    if (!isObj(bundle))
      return { ok: false, errors: ["bundle must be an object"], warnings: warnings };
    if (bundle.schemaVersion !== SCHEMA_VERSION)
      errors.push("bundle.schemaVersion must be " + SCHEMA_VERSION);
    var collections = { claims: "claim", evidence: "evidence",
      assessments: "assessment", predictions: "prediction",
      resolutions: "resolution", reviews: "review" };
    var ids = {};
    Object.keys(collections).forEach(function (key) {
      var type = collections[key];
      ids[type] = {};
      var arr = bundle[key];
      if (arr == null) return;
      if (!Array.isArray(arr)) { errors.push("bundle." + key + " must be an array"); return; }
      arr.forEach(function (rec, i) {
        var v = validateRecord(rec, opts);
        v.errors.forEach(function (e) {
          errors.push(key + "[" + i + "]" + (rec && rec.id ? " (" + rec.id + ")" : "") + ": " + e);
        });
        v.warnings.forEach(function (w) { warnings.push(key + "[" + i + "]: " + w); });
        if (isObj(rec)) {
          if (rec.recordType !== type)
            errors.push(key + "[" + i + "] recordType must be " + type);
          if (rec.id) {
            if (ids[type][rec.id]) errors.push("duplicate " + type + " id in bundle: " + rec.id);
            ids[type][rec.id] = true;
          }
        }
      });
    });
    function refExists(type, id) {
      return !bundle[{ claim: "claims", evidence: "evidence",
        assessment: "assessments", prediction: "predictions",
        resolution: "resolutions", review: "reviews" }[type]] ||
        !!ids[type][id];
    }
    (bundle.evidence || []).forEach(function (e) {
      if (e && e.claimId && !refExists("claim", e.claimId))
        errors.push("evidence " + e.id + " references unknown claim " + e.claimId);
    });
    (bundle.assessments || []).forEach(function (a) {
      if (a && a.claimId && !refExists("claim", a.claimId))
        errors.push("assessment " + a.id + " references unknown claim " + a.claimId);
    });
    (bundle.resolutions || []).forEach(function (r) {
      if (r && r.predictionId && !refExists("prediction", r.predictionId))
        errors.push("resolution " + r.id + " references unknown prediction " + r.predictionId);
    });
    (bundle.reviews || []).forEach(function (r) {
      if (r && r.subjectId && r.subjectType && !refExists(r.subjectType, r.subjectId))
        warnings.push("review " + r.id + " subject " + r.subjectType + "/" +
          r.subjectId + " is not in this bundle (may live in the Vault/ledger store)");
    });
    /* Synthetic consistency across the bundle: synthetic evidence /
       assessments cannot be attached to a real claim (or vice versa)
       to launder the label away. */
    var claimById = {};
    (bundle.claims || []).forEach(function (c) { if (c && c.id) claimById[c.id] = c; });
    [["evidence", bundle.evidence || []], ["assessment", bundle.assessments || []]]
      .forEach(function (pair) {
        pair[1].forEach(function (rec) {
          var claim = rec && claimById[rec.claimId];
          if (claim && isSyntheticRecord(rec) !== isSyntheticRecord(claim))
            errors.push(pair[0] + " " + rec.id + " synthetic marking does not " +
              "match its claim " + claim.id + " (relabel refused)");
        });
      });
    return { ok: errors.length === 0, errors: errors, warnings: warnings };
  }

  /* Constructors stamp the envelope; validation stays explicit so a
     constructed-but-invalid record fails loudly at validateRecord. */
  function makeRecord(recordType, fields, opts) {
    opts = isObj(opts) ? opts : {};
    var rec = Object.assign({}, fields || {});
    rec.schemaVersion = SCHEMA_VERSION;
    rec.recordType = recordType;
    if (!rec.createdAt) rec.createdAt = opts.now || new Date().toISOString();
    if (!rec.provenance)
      rec.provenance = { origin: opts.origin || "system",
        actorId: opts.actorId || null, actorKind: opts.actorKind || "system" };
    if (!Array.isArray(rec.unknowns)) rec.unknowns = rec.unknowns || [];
    return rec;
  }

  var api = {
    VERSION: VERSION, SCHEMA_VERSION: SCHEMA_VERSION,
    RECORD_TYPES: RECORD_TYPES.slice(), ORIGINS: ORIGINS.slice(),
    STANCES: STANCES.slice(), QUALITIES: QUALITIES.slice(),
    ASSESSMENT_STATES: ASSESSMENT_STATES.slice(),
    REVIEW_DECISIONS: REVIEW_DECISIONS.slice(),
    validateRecord: validateRecord, validateBundle: validateBundle,
    makeRecord: makeRecord, normalizeActorId: normalizeActorId,
    isSyntheticRecord: isSyntheticRecord, parseEvidenceUrl: parseEvidenceUrl,
    isExampleHostname: isExampleHostname, hasFixtureMarker: hasFixtureMarker,
    clone: clone
  };
  root.ApexCoreSchema = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
