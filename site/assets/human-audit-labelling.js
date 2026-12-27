"use strict";
/* ApexVoidX human audit labelling packet (Milestone B13).
   Mechanism for the independent-labelling protocol
   (docs/independent-labelling-protocol.md) applied to three-role
   pipeline cases. Two halves, deliberately kept apart:

   1. exportAuditPacket(cases, {seed, rate|sampleSize}) draws a
      DETERMINISTIC sample (cases ranked by sha256(seed + ":" + id),
      so the same frozen population + seed always selects the same
      cases in the same order, whatever order the caller listed them
      in) and returns {packet, coordinator}:
      - packet is the only thing handed to labellers. It is BLIND by
        construction: claim + evidence passages/provenance only.
        System verdict, stage verdicts/confidences/rationales, actor
        and model identities, grades, arm, gold/outcome and even the
        evidence stance/root groupings are structurally absent, and
        unrecognised input fields are refused rather than carried
        through, so a conclusion cannot leak via a field this module
        does not know about. Case ids are replaced by opaque refs.
      - coordinator is retained by whoever runs the audit and is
        NEVER sent to labellers: it holds the ref -> case id mapping
        and the system verdicts the error rate is later scored
        against. Both halves are hash-sealed and cross-checked on
        import, so a packet edited after export (or paired with the
        wrong coordinator record) is refused whole.
   2. Label import is two-phase, mirroring the protocol:
      assessLabellers(packet, coordinator, subA, subB) validates the
      two independent labeller submissions and computes raw
      agreement + Cohen's kappa PRE-ADJUDICATION (prediction-ledger
      labellingAgreement, including its n<20 / kappa<0.40 /
      single-category conditional caps), returning only the
      disagreement refs the adjudicator must resolve.
      importLabels(packet, coordinator, subA, subB, subAdjudicator)
      re-validates everything from scratch, recomputes kappa from
      the two labellers BEFORE applying the adjudicator (a supplied
      kappa is never trusted; there is no field for one), requires
      the adjudicator to be a third distinct identity covering
      exactly the disagreement set with written reasons, then scores
      the final human labels against the coordinator-held system
      verdicts via three-role auditErrorRate: error rate over
      DECIDED cases only, Wilson 95% interval, abstentions counted
      and reported separately, never folded into the error rate and
      never read as zero errors. No decided cases = error rate
      null (unknown), not 0.

   Honesty limits (by construction, not fine print):
   - NO LABELLERS ARE SECURED by this module, and none are claimed.
     Labeller/adjudicator identity, humanness, independence and
     blindness are caller-asserted attestations recorded in each
     submission; this module enforces separation of the declared
     identities and completeness/consistency of the labels, it
     cannot prove who really labelled, that they are human, that
     they did not collude, or that they never saw the coordinator
     record. Same-model reviewers do not count as labellers.
   - Hashes are unkeyed: they detect edits not accompanied by
     recomputing every affected hash consistently. Anchoring the
     packet/coordinator/submission hashes somewhere auditable
     before labels are collected is the caller's job.
   - Opaque case refs are deterministic hashes of seed + case id:
     they hide ids from casual reading, they are not anonymisation
     against someone who can guess ids and knows the seed.
   - A completed import is audit evidence about the sampled cases
     only. It awards no rating and proves no independence.
   Mechanism only. No storage, DOM, network, scoring change or
   publication. Persisting/sending packets and submissions, and
   recruiting actual labellers, are outside this module. */
(function (root) {
  var ce = (typeof module !== "undefined" && module.exports)
    ? require("./competitive-engine.js") : root.ApexCompetitiveEngine;
  var tr = (typeof module !== "undefined" && module.exports)
    ? require("./three-role.js") : root.ApexThreeRole;
  var pl = (typeof module !== "undefined" && module.exports)
    ? require("./prediction-ledger.js") : root.ApexPredictionLedger;
  function sha(s) { return ce.sha256Hex(s); }

  var VERSION = "human-audit-labelling-v1";
  var PACKET_KIND = "apexvoidx-human-audit-labelling-packet";
  var COORDINATOR_KIND = "apexvoidx-human-audit-coordinator";
  var LABELS_KIND = "apexvoidx-human-audit-labels";
  var LABEL_VOCABULARY = ["supported", "contradicted", "uncertain"];
  var SYSTEM_VERDICTS = LABEL_VOCABULARY.concat(["abstain"]);
  var MAX_CASES = 10000;
  var MAX_EVIDENCE = 1000;
  var MAX_RATIONALE_CHARS = 4000;

  /* Fixed definitions, frozen into every packet. Import refuses a
     packet whose definitions differ, so definitions cannot drift
     mid-labelling (protocol: disagreements about definitions are
     logged, not resolved by changing them). */
  var DEFINITIONS = {
    supported: "The evidence passages, read plainly, on balance " +
      "support the exact claim as written.",
    contradicted: "The evidence passages, read plainly, on balance " +
      "contradict the exact claim as written.",
    uncertain: "The evidence neither supports nor contradicts the " +
      "exact claim, is insufficient, or conflicts without a plain " +
      "resolution. Topic relevance alone is uncertain.",
    rules: "Label only from the passages shown; do not use outside " +
      "knowledge or guess the outcome. Negation flips stance: a " +
      "passage denying the claim contradicts it."
  };

  function isPlainObject(x) {
    return !!x && typeof x === "object" && !Array.isArray(x);
  }
  function isStr(x, n) { return typeof x === "string" && x.trim().length >= (n || 1); }
  function isHex64(v) { return typeof v === "string" && /^[0-9a-f]{64}$/.test(v); }
  function fail(message) { throw new Error(message); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function deepFreeze(o) {
    if (o && typeof o === "object") {
      Object.keys(o).forEach(function (k) { deepFreeze(o[k]); });
      Object.freeze(o);
    }
    return o;
  }
  /* Strict canonical JSON (three-role convention): identical state,
     identical bytes; non-JSON values fail loudly. */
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
  function checkKeys(obj, allowed, what) {
    Object.keys(obj).forEach(function (k) {
      if (allowed.indexOf(k) === -1)
        fail(what + " has unrecognised field '" + k + "' (refused: " +
          "fields outside the labelling schema cannot be smuggled in)");
    });
  }
  function exactKeys(obj, allowed, what) {
    if (!isPlainObject(obj)) fail(what + " must be an object");
    checkKeys(obj, allowed, what);
    allowed.forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(obj, k))
        fail(what + " is missing field '" + k + "'");
    });
  }

  /* ---- Sample export ---- */
  /* Input cases may carry the pipeline's conclusions (that is the
     point: they are stripped here), but only under known field
     names. Anything else is refused, fail-closed against leakage
     through a field this module has never heard of. */
  var CASE_INPUT_KEYS = ["id", "claim", "evidence", "systemVerdict",
    "verdict", "verdicts", "stages", "confidence", "rationale",
    "grade", "score", "arm", "gold", "outcome", "actors", "checks",
    "conditional", "independent", "agreement", "abstain", "reasons",
    "disclosure", "counterSearch"];
  var EVIDENCE_INPUT_KEYS = ["passage", "source", "url", "retrievedAt",
    "locator", "stance", "root", "passageHash"];

  function validateCaseInput(c, i) {
    var what = "case " + i;
    if (!isPlainObject(c)) fail(what + " must be an object");
    checkKeys(c, CASE_INPUT_KEYS, what);
    if (!isStr(c.id) || c.id.length > 200)
      fail(what + " requires a non-empty string id (max 200 chars)");
    if (!isStr(c.claim, 8)) fail(what + " claim missing or trivial");
    if (SYSTEM_VERDICTS.indexOf(c.systemVerdict) < 0)
      fail(what + " systemVerdict must be supported|contradicted|" +
        "uncertain|abstain (held by the coordinator, never exported)");
    if (!Array.isArray(c.evidence) || !c.evidence.length ||
        c.evidence.length > MAX_EVIDENCE)
      fail(what + " evidence must be a non-empty array (max " +
        MAX_EVIDENCE + ")");
    var evidence = c.evidence.map(function (e, j) {
      var ew = what + " evidence-" + j;
      if (!isPlainObject(e)) fail(ew + " must be an object");
      checkKeys(e, EVIDENCE_INPUT_KEYS, ew);
      if (!isStr(e.passage, 10)) fail(ew + " passage missing or trivial");
      if (!isStr(e.source)) fail(ew + " source required");
      if (!/^https?:\/\//.test(e.url || "")) fail(ew + " url must be http(s)");
      if (!isStr(e.retrievedAt) || isNaN(Date.parse(e.retrievedAt)))
        fail(ew + " retrievedAt must be a parseable timestamp");
      if (!isStr(e.locator)) fail(ew + " locator required");
      if (e.stance !== undefined &&
          ["supporting", "contradicting", "neutral"].indexOf(e.stance) < 0)
        fail(ew + " stance is not a known stance");
      var hash = sha(e.passage);
      if (e.passageHash !== undefined && e.passageHash !== hash)
        fail(ew + " passageHash does not match the passage " +
          "(edited evidence refused, not exported)");
      /* Blind evidence: passage + provenance only. Stance and root
         grouping are system conclusions and are dropped. */
      return { passage: e.passage, source: e.source, url: e.url,
        retrievedAt: e.retrievedAt, locator: e.locator,
        passageHash: hash };
    });
    return { id: c.id, claim: c.claim, evidence: evidence,
      systemVerdict: c.systemVerdict };
  }

  function caseRef(seed, id) {
    return "case-" + sha(VERSION + ":ref:" + seed + ":" + id).slice(0, 16);
  }

  function exportAuditPacket(cases, opts) {
    if (!Array.isArray(cases) || !cases.length || cases.length > MAX_CASES)
      fail("cases must be a non-empty array (max " + MAX_CASES + ")");
    if (!isPlainObject(opts)) fail("export options must be an object");
    checkKeys(opts, ["seed", "rate", "sampleSize"], "export options");
    if (!isStr(opts.seed))
      fail("export requires an explicit seed (the sample freeze is " +
        "deterministic only if the seed is recorded)");
    var hasRate = opts.rate !== undefined;
    var hasSize = opts.sampleSize !== undefined;
    if (hasRate === hasSize)
      fail("export requires exactly one of rate or sampleSize");
    var count;
    if (hasRate) {
      if (!(typeof opts.rate === "number" && opts.rate > 0 && opts.rate <= 1))
        fail("audit rate must be in (0,1]");
      count = Math.max(1, Math.ceil(opts.rate * cases.length));
    } else {
      if (!Number.isInteger(opts.sampleSize) || opts.sampleSize < 1 ||
          opts.sampleSize > cases.length)
        fail("sampleSize must be an integer in [1, " + cases.length + "]");
      count = opts.sampleSize;
    }
    var validated = cases.map(validateCaseInput);
    var seen = {};
    validated.forEach(function (c) {
      if (seen[c.id]) fail("duplicate case id '" + c.id + "' refused");
      seen[c.id] = 1;
    });
    /* Deterministic draw: rank by hash of seed+id. Input order
       cannot move the sample; the packet order is the rank order. */
    var ranked = validated.slice().sort(function (a, b) {
      var ha = sha(opts.seed + ":" + a.id), hb = sha(opts.seed + ":" + b.id);
      return ha < hb ? -1 : ha > hb ? 1 : (a.id < b.id ? -1 : 1);
    });
    var selected = ranked.slice(0, count);
    var packetId = "packet-" + sha(VERSION + ":packet:" + opts.seed +
      ":" + selected.map(function (c) { return c.id; }).join(","))
      .slice(0, 16);
    var packet = {
      kind: PACKET_KIND, version: VERSION, packetId: packetId,
      labelVocabulary: LABEL_VOCABULARY.slice(),
      definitions: clone(DEFINITIONS),
      instructions: "Label each case independently from the " +
        "passages shown, using the fixed definitions. You are " +
        "blind to the system verdict, other labellers and outcomes; " +
        "do not seek them out.",
      cases: selected.map(function (c) {
        return { caseRef: caseRef(opts.seed, c.id), claim: c.claim,
          evidence: c.evidence };
      })
    };
    packet.packetHash = sha(VERSION + ":packet-hash:" + canonical(packet));
    var coordinator = {
      kind: COORDINATOR_KIND, version: VERSION, packetId: packetId,
      packetHash: packet.packetHash, seed: opts.seed,
      rate: hasRate ? opts.rate : null,
      sampleSize: hasSize ? opts.sampleSize : null,
      populationCount: cases.length, selectedCount: count,
      mapping: selected.map(function (c) {
        return { caseRef: caseRef(opts.seed, c.id), caseId: c.id,
          systemVerdict: c.systemVerdict };
      }),
      disclosure: "Coordinator record: holds system verdicts. " +
        "Never send to labellers or the adjudicator."
    };
    coordinator.coordinatorHash =
      sha(VERSION + ":coordinator:" + canonical(coordinator));
    return deepFreeze({ packet: packet, coordinator: coordinator });
  }

  /* ---- Packet / coordinator verification (import side) ---- */
  function verifyPacket(packet) {
    exactKeys(packet, ["kind", "version", "packetId",
      "labelVocabulary", "definitions", "instructions", "cases",
      "packetHash"], "labelling packet");
    if (packet.kind !== PACKET_KIND || packet.version !== VERSION)
      fail("labelling packet has wrong kind/version");
    if (!isStr(packet.packetId)) fail("labelling packet packetId required");
    if (canonical(packet.labelVocabulary) !== canonical(LABEL_VOCABULARY))
      fail("labelling packet labelVocabulary has drifted from the " +
        "fixed vocabulary (refused)");
    if (canonical(packet.definitions) !== canonical(DEFINITIONS))
      fail("labelling packet definitions differ from the fixed " +
        "definitions (refused: definitions do not drift mid-labelling)");
    if (!isStr(packet.instructions))
      fail("labelling packet instructions required");
    if (!Array.isArray(packet.cases) || !packet.cases.length ||
        packet.cases.length > MAX_CASES)
      fail("labelling packet cases out of range");
    var refs = {};
    packet.cases.forEach(function (c, i) {
      var what = "packet case " + i;
      /* Exact schema is the blindness check on the way back in: a
         packet carrying a verdict/grade/arm field is refused even
         if its hash was recomputed. */
      exactKeys(c, ["caseRef", "claim", "evidence"], what);
      if (!isStr(c.caseRef)) fail(what + " caseRef required");
      if (refs[c.caseRef]) fail("duplicate caseRef '" + c.caseRef + "'");
      refs[c.caseRef] = 1;
      if (!isStr(c.claim, 8)) fail(what + " claim missing or trivial");
      if (!Array.isArray(c.evidence) || !c.evidence.length ||
          c.evidence.length > MAX_EVIDENCE)
        fail(what + " evidence out of range");
      c.evidence.forEach(function (e, j) {
        var ew = what + " evidence-" + j;
        exactKeys(e, ["passage", "source", "url", "retrievedAt",
          "locator", "passageHash"], ew);
        if (!isStr(e.passage, 10)) fail(ew + " passage missing or trivial");
        if (!isStr(e.source) || !/^https?:\/\//.test(e.url || "") ||
            !isStr(e.retrievedAt) || isNaN(Date.parse(e.retrievedAt)) ||
            !isStr(e.locator))
          fail(ew + " provenance incomplete");
        if (!isHex64(e.passageHash) || e.passageHash !== sha(e.passage))
          fail(ew + " passageHash mismatch (edited passage refused)");
      });
    });
    if (!isHex64(packet.packetHash))
      fail("labelling packet packetHash malformed");
    var unsigned = clone(packet); delete unsigned.packetHash;
    if (sha(VERSION + ":packet-hash:" + canonical(unsigned)) !==
        packet.packetHash)
      fail("packet hash mismatch (packet edited after export; " +
        "refused whole)");
    return packet;
  }

  function verifyCoordinator(coordinator, packet) {
    exactKeys(coordinator, ["kind", "version", "packetId",
      "packetHash", "seed", "rate", "sampleSize", "populationCount",
      "selectedCount", "mapping", "disclosure", "coordinatorHash"],
      "coordinator record");
    if (coordinator.kind !== COORDINATOR_KIND ||
        coordinator.version !== VERSION)
      fail("coordinator record has wrong kind/version");
    if (coordinator.packetId !== packet.packetId ||
        coordinator.packetHash !== packet.packetHash)
      fail("coordinator record does not belong to this packet " +
        "(mismatched pair refused)");
    if (!isHex64(coordinator.coordinatorHash))
      fail("coordinator record coordinatorHash malformed");
    var unsigned = clone(coordinator); delete unsigned.coordinatorHash;
    if (sha(VERSION + ":coordinator:" + canonical(unsigned)) !==
        coordinator.coordinatorHash)
      fail("coordinator hash mismatch (record edited after export; " +
        "refused whole)");
    if (!Array.isArray(coordinator.mapping) ||
        coordinator.mapping.length !== packet.cases.length ||
        coordinator.selectedCount !== packet.cases.length)
      fail("coordinator mapping does not cover the packet cases");
    if (!isStr(coordinator.seed) ||
        !Number.isInteger(coordinator.populationCount) ||
        coordinator.populationCount < coordinator.selectedCount ||
        (coordinator.rate === null) === (coordinator.sampleSize === null))
      fail("coordinator sample record is inconsistent (seed/" +
        "population/rate/sampleSize)");
    if (coordinator.rate !== null &&
        (!(coordinator.rate > 0 && coordinator.rate <= 1) ||
         Math.max(1, Math.ceil(coordinator.rate *
           coordinator.populationCount)) !== coordinator.selectedCount))
      fail("coordinator rate does not produce the selected count");
    if (coordinator.sampleSize !== null &&
        coordinator.sampleSize !== coordinator.selectedCount)
      fail("coordinator sampleSize does not match the selected count");
    var packetRefs = {};
    packet.cases.forEach(function (c) { packetRefs[c.caseRef] = 1; });
    var seenRefs = {}, seenIds = {};
    coordinator.mapping.forEach(function (m, i) {
      exactKeys(m, ["caseRef", "caseId", "systemVerdict"],
        "coordinator mapping " + i);
      if (!packetRefs[m.caseRef])
        fail("coordinator mapping names a caseRef outside the packet");
      if (seenRefs[m.caseRef] || seenIds[m.caseId])
        fail("coordinator mapping has duplicate caseRef/caseId");
      seenRefs[m.caseRef] = 1; seenIds[m.caseId] = 1;
      if (!isStr(m.caseId)) fail("coordinator mapping caseId required");
      if (SYSTEM_VERDICTS.indexOf(m.systemVerdict) < 0)
        fail("coordinator mapping systemVerdict is not a known verdict");
    });
    return coordinator;
  }

  /* ---- Submissions ---- */
  function labelTemplate(packet, role, caseRefs) {
    verifyPacket(packet);
    if (role !== "labeller" && role !== "adjudicator")
      fail("template role must be labeller|adjudicator");
    var refs = caseRefs || packet.cases.map(function (c) { return c.caseRef; });
    if (!Array.isArray(refs))
      fail("template caseRefs must be an array");
    var known = {};
    packet.cases.forEach(function (c) { known[c.caseRef] = 1; });
    refs.forEach(function (r) {
      if (!known[r]) fail("template caseRef '" + r + "' is not in the packet");
    });
    return { kind: LABELS_KIND, version: VERSION,
      packetId: packet.packetId, packetHash: packet.packetHash,
      role: role, labellerId: null, submittedAt: null,
      attestations: { human: false, independent: false, blind: false },
      labels: refs.map(function (r) {
        return { caseRef: r, label: null, rationale: "" };
      }) };
  }

  function submissionHash(sub) {
    var unsigned = clone(sub); delete unsigned.submissionHash;
    return sha(VERSION + ":labels:" + canonical(unsigned));
  }
  /* Seal a completed submission. Structural completeness (every
     label filled, attestations set) is checked here so an unsealed
     or half-filled form cannot be sealed by accident; packet-level
     checks (coverage, distinct identities) run on import. */
  function sealSubmission(sub) {
    if (!isPlainObject(sub)) fail("submission must be an object");
    checkKeys(sub, ["kind", "version", "packetId", "packetHash",
      "role", "labellerId", "submittedAt", "attestations", "labels"],
      "submission");
    var sealed = clone(sub);
    validateSubmissionShape(sealed, sealed.role);
    sealed.submissionHash = submissionHash(sealed);
    return deepFreeze(sealed);
  }

  function validateSubmissionShape(sub, expectedRole) {
    exactKeys(sub, ["kind", "version", "packetId", "packetHash",
      "role", "labellerId", "submittedAt", "attestations", "labels"]
      .concat(sub.submissionHash !== undefined ? ["submissionHash"] : []),
      "submission");
    if (sub.kind !== LABELS_KIND || sub.version !== VERSION)
      fail("submission has wrong kind/version");
    if (sub.role !== expectedRole ||
        (sub.role !== "labeller" && sub.role !== "adjudicator"))
      fail("submission role must be '" + expectedRole + "' here");
    if (!isStr(sub.labellerId))
      fail(sub.role + " submission requires a labellerId");
    if (!isStr(sub.submittedAt) || isNaN(Date.parse(sub.submittedAt)))
      fail(sub.role + " submission submittedAt must be a parseable timestamp");
    exactKeys(sub.attestations, ["human", "independent", "blind"],
      sub.role + " attestations");
    ["human", "independent", "blind"].forEach(function (k) {
      if (sub.attestations[k] !== true)
        fail(sub.role + " attestation '" + k + "' must be true " +
          "(recorded as caller-asserted; this module cannot prove it)");
    });
    if (!Array.isArray(sub.labels))
      fail(sub.role + " submission labels must be an array");
    sub.labels.forEach(function (l, i) {
      exactKeys(l, ["caseRef", "label", "rationale"],
        sub.role + " label " + i);
      if (!isStr(l.caseRef)) fail(sub.role + " label " + i + " caseRef required");
      if (LABEL_VOCABULARY.indexOf(l.label) < 0)
        fail(sub.role + " label for " + l.caseRef + " must be " +
          "supported|contradicted|uncertain");
      if (typeof l.rationale !== "string" ||
          l.rationale.length > MAX_RATIONALE_CHARS)
        fail(sub.role + " rationale for " + l.caseRef +
          " must be a string (max " + MAX_RATIONALE_CHARS + " chars)");
    });
  }

  function validateSubmission(sub, packet, expectedRole, expectedRefs) {
    if (!isPlainObject(sub)) fail(expectedRole + " submission must be an object");
    if (sub.submissionHash === undefined)
      fail(expectedRole + " submission is unsealed (no submissionHash; " +
        "seal it with sealSubmission on receipt)");
    validateSubmissionShape(sub, expectedRole);
    if (sub.packetId !== packet.packetId ||
        sub.packetHash !== packet.packetHash)
      fail(expectedRole + " submission was made against a different " +
        "packet (packetId/packetHash mismatch)");
    if (!isHex64(sub.submissionHash) ||
        submissionHash(sub) !== sub.submissionHash)
      fail(expectedRole + " submission hash mismatch (labels edited " +
        "after sealing; refused whole)");
    var got = {}, labels = {};
    sub.labels.forEach(function (l) {
      if (got[l.caseRef])
        fail(expectedRole + " submission labels " + l.caseRef + " twice");
      got[l.caseRef] = 1; labels[l.caseRef] = l;
    });
    var missing = expectedRefs.filter(function (r) { return !got[r]; });
    var extra = Object.keys(got).filter(function (r) {
      return expectedRefs.indexOf(r) === -1;
    });
    if (missing.length || extra.length)
      fail(expectedRole + " submission coverage mismatch: missing [" +
        missing.join(",") + "] extra [" + extra.join(",") + "] " +
        "(complete coverage of exactly the expected cases required)");
    return labels;
  }

  function identityKey(id) { return id.trim().toLowerCase(); }
  function checkDistinctIdentities(subs) {
    var seen = {};
    subs.forEach(function (s) {
      var k = identityKey(s.labellerId);
      if (seen[k])
        fail("labeller/adjudicator identities must be three distinct " +
          "people: '" + s.labellerId + "' appears more than once " +
          "(declared identities; distinctness of real people is " +
          "caller-asserted, not proven here)");
      seen[k] = 1;
    });
  }

  /* Phase 1: two labellers -> pre-adjudication agreement + the
     disagreement set. No system verdicts or error rate are revealed
     at this stage; adjudication happens after kappa is recorded. */
  function assessLabellers(packet, coordinator, subA, subB) {
    verifyPacket(packet);
    verifyCoordinator(coordinator, packet);
    var refs = packet.cases.map(function (c) { return c.caseRef; });
    var labelsA = validateSubmission(subA, packet, "labeller", refs);
    var labelsB = validateSubmission(subB, packet, "labeller", refs);
    checkDistinctIdentities([subA, subB]);
    var pairs = refs.map(function (r) {
      return [labelsA[r].label, labelsB[r].label];
    });
    var agreement = pl.labellingAgreement(pairs);
    var disagreements = refs.filter(function (r) {
      return labelsA[r].label !== labelsB[r].label;
    });
    return deepFreeze({
      packetId: packet.packetId,
      labellers: [subA.labellerId, subB.labellerId],
      preAdjudication: {
        n: agreement.n, rawAgreement: agreement.agreement,
        kappa: agreement.kappa, verdict: agreement.verdict,
        conditionalCap: agreement.kappa === null ||
          agreement.n < 20 || agreement.kappa < 0.40,
        disagreementCount: disagreements.length,
        disagreements: disagreements
      },
      disclosure: "Kappa computed pre-adjudication from the two " +
        "labellers only. Identities/humanity/independence are " +
        "caller-asserted; no labellers are secured or verified " +
        "by this module."
    });
  }

  /* Phase 2: full import. Everything is re-validated and kappa is
     recomputed from the labeller submissions before the adjudicator
     labels are applied, so the recorded kappa cannot be moved by
     adjudication or by a caller-supplied number. */
  function importLabels(packet, coordinator, subA, subB, subAdjudicator) {
    var assessed = assessLabellers(packet, coordinator, subA, subB);
    var refs = packet.cases.map(function (c) { return c.caseRef; });
    var labelsA = validateSubmission(subA, packet, "labeller", refs);
    var labelsB = validateSubmission(subB, packet, "labeller", refs);
    var disagreements = assessed.preAdjudication.disagreements;
    var adjLabels = validateSubmission(subAdjudicator, packet,
      "adjudicator", disagreements);
    checkDistinctIdentities([subA, subB, subAdjudicator]);
    if (Date.parse(subAdjudicator.submittedAt) <
        Math.max(Date.parse(subA.submittedAt), Date.parse(subB.submittedAt)))
      fail("adjudicator submission predates a labeller submission " +
        "(adjudication is engaged only after both labellers are in " +
        "and kappa is recorded; timestamps are caller-asserted)");
    disagreements.forEach(function (r) {
      if (!isStr(adjLabels[r].rationale, 8))
        fail("adjudicator must give a written reason for " + r +
          " (protocol: disagreements resolved with written reasons)");
    });
    var byRef = {};
    coordinator.mapping.forEach(function (m) { byRef[m.caseRef] = m; });
    var finalLabels = refs.map(function (r) {
      var agreed = labelsA[r].label === labelsB[r].label;
      return { caseRef: r, caseId: byRef[r].caseId,
        systemVerdict: byRef[r].systemVerdict,
        humanLabel: agreed ? labelsA[r].label : adjLabels[r].label,
        source: agreed ? "agreement" : "adjudicated" };
    });
    var audit = tr.auditErrorRate(finalLabels.map(function (f) {
      return { systemVerdict: f.systemVerdict, humanVerdict: f.humanLabel };
    }));
    return deepFreeze({
      packetId: packet.packetId,
      labellers: [subA.labellerId, subB.labellerId],
      adjudicator: subAdjudicator.labellerId,
      identityStatus: "caller-asserted; labellers and adjudicator " +
        "are not secured, verified human, or proven independent " +
        "by this module",
      preAdjudication: assessed.preAdjudication,
      adjudication: { resolvedCount: disagreements.length },
      finalLabels: finalLabels,
      audit: audit,
      disclosure: "Error rate is over decided system verdicts only; " +
        "abstentions are reported separately in audit.abstains and " +
        "are neither errors nor successes. Sampled cases only; " +
        "this awards no rating." +
        (assessed.preAdjudication.conditionalCap
          ? " Kappa gate caps any verdict drawn from these labels " +
            "at conditional (see preAdjudication.verdict)."
          : "")
    });
  }

  var api = { VERSION: VERSION, PACKET_KIND: PACKET_KIND,
    COORDINATOR_KIND: COORDINATOR_KIND, LABELS_KIND: LABELS_KIND,
    LABEL_VOCABULARY: LABEL_VOCABULARY, SYSTEM_VERDICTS: SYSTEM_VERDICTS,
    DEFINITIONS: DEFINITIONS, canonical: canonical,
    exportAuditPacket: exportAuditPacket, verifyPacket: verifyPacket,
    verifyCoordinator: verifyCoordinator, labelTemplate: labelTemplate,
    sealSubmission: sealSubmission, assessLabellers: assessLabellers,
    importLabels: importLabels };
  root.ApexHumanAuditLabelling = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
