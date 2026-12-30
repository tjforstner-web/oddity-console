/* Scanner-to-Evidence-Foundation adapter.
   Captures owner-reported source passages without claiming remote
   retrieval, source authentication, or independent verification. */
(function (root) {
  "use strict";
  var ROLES = ["primary", "expert", "reporting", "social", "anonymous", "unknown"];
  var STANCES = ["supporting", "contradicting", "neutral", "unknown"];
  function text(value, max) {
    return typeof value === "string" ? value.trim().slice(0, max || 2000) : "";
  }
  function parseUrl(value, label) {
    var raw = text(value, 1000), url;
    try { url = new URL(raw); } catch (error) {
      throw new Error(label + " must be a valid HTTP or HTTPS URL.");
    }
    if (!/^https?:$/.test(url.protocol) || !url.hostname || url.username || url.password)
      throw new Error(label + " must be a public HTTP or HTTPS URL without embedded credentials.");
    url.hash = "";
    return { url: url.toString(), host: url.hostname.toLowerCase() };
  }
  function capture(input) {
    input = input && typeof input === "object" ? input : {};
    var ef = root.ApexEvidenceFoundation;
    if (!ef || typeof ef.createClaimRecord !== "function" ||
        typeof ef.validateClaimRecord !== "function")
      throw new Error("Native Evidence Foundation is unavailable.");
    var claim = text(input.claim, 4000);
    if (claim.length < 8) throw new Error("Claim must contain at least 8 characters.");
    if (input.sourceInspected !== true)
      throw new Error("Confirm that you inspected the source and copied its passage.");
    var primary = parseUrl(input.sourceUrl, "Source URL");
    var passage = text(input.sourcePassage, 2000);
    if (passage.length < 20)
      throw new Error("The inspected source passage must contain at least 20 characters.");
    var role = ROLES.includes(input.sourceRole) ? input.sourceRole : "unknown";
    var stance = STANCES.includes(input.sourceStance) ? input.sourceStance : "unknown";
    var sourceSearchQuery = text(input.sourceSearchQuery, 500);
    if (sourceSearchQuery && sourceSearchQuery.length < 3)
      throw new Error("Source search query must contain at least 3 characters.");
    var now = new Date().toISOString();
    var sources = [{
      id: "source-primary",
      name: primary.host,
      url: primary.url,
      originId: primary.host,
      role: "unknown",
      assertedRole: role,
      roleAssertion: "operator-reported-not-authenticated",
      stance: stance === "supporting" ? "supporting"
        : stance === "contradicting" ? "contradicting" : "unknown"
    }];
    var evidence = [{
      sourceId: "source-primary",
      stance: stance,
      passage: passage,
      url: primary.url,
      quality: "unknown"
    }];
    var counterSearched = input.counterSearched === true;
    var counterQuery = text(input.counterQuery, 500);
    var counterUrlRaw = text(input.counterSourceUrl, 1000);
    var counterPassage = text(input.counterPassage, 2000);
    if (counterSearched && counterQuery.length < 3)
      throw new Error("Enter the actual query used for the contradictory-source search.");
    if (!counterSearched && (counterUrlRaw || counterPassage))
      throw new Error("Mark the contradictory-source search as performed before recording its result.");
    if (!!counterUrlRaw !== !!counterPassage)
      throw new Error("A contradictory source URL and its exact passage must be supplied together.");
    if (counterPassage && counterPassage.length < 20)
      throw new Error("The contradictory passage must contain at least 20 characters.");
    if (counterUrlRaw) {
      var counter = parseUrl(counterUrlRaw, "Contradictory source URL");
      var counterRole = ROLES.includes(input.counterSourceRole)
        ? input.counterSourceRole : "unknown";
      sources.push({
        id: "source-counter",
        name: counter.host,
        url: counter.url,
        originId: counter.host,
        role: "unknown",
        assertedRole: counterRole,
        roleAssertion: "operator-reported-not-authenticated",
        stance: "contradicting"
      });
      evidence.push({
        sourceId: "source-counter",
        stance: "contradicting",
        passage: counterPassage,
        url: counter.url,
        quality: "unknown"
      });
    }
    var asserted = Number.isInteger(input.assertedCorroboration)
      ? Math.max(0, Math.min(3, input.assertedCorroboration)) : 0;
    var record = ef.createClaimRecord({
      claim: claim,
      sourceUrl: primary.url,
      sources: sources,
      evidence: evidence,
      assertedCorroboration: asserted,
      investigation: {
        searched: !!sourceSearchQuery,
        searchedAt: sourceSearchQuery ? now : null,
        query: sourceSearchQuery || null,
        counterSearched: counterSearched,
        counterQuery: counterSearched ? counterQuery : null,
        counterSearchedAt: counterSearched ? now : null,
        coder: "owner-reported"
      },
      missingEvidence: counterSearched
        ? (counterUrlRaw ? [] : ["Counter-search recorded; no contradictory passage was supplied"])
        : ["A contradictory-source search has not been recorded"]
    });
    /* Keep declared source categories visible as assertions, not evidence
       qualification. The EF-v1 record itself receives role/quality=unknown
       until a separate verifier can authenticate source provenance. */
    record.evidence.forEach(function (item) {
      var source = record.sources.find(function (candidate) {
        return candidate.id === item.sourceId;
      });
      item.assertedSourceRole = source ? source.assertedRole : "unknown";
      item.quality = "unknown";
    });
    record.captureAttestations = {
      schema: "scanner-evidence-capture-v1",
      sourceInspection: "owner-confirmed",
      sourceRole: "operator-asserted-unverified",
      passageStance: "operator-interpreted",
      searchActivity: "owner-reported",
      remoteFetch: false,
      sourceAuthentication: false,
      independenceAuthentication: false
    };
    var graphApi = root.ApexVoidXEvidenceGraph;
    if (!graphApi || typeof graphApi.createGraph !== "function" ||
        typeof graphApi.validateGraph !== "function")
      throw new Error("Production Evidence Graph is unavailable. Claim capture refused.");
    record.evidenceGraph = graphApi.createGraph(record, { capturedAt: now });
    var validation = validateRecord(record);
    if (!validation.ok)
      throw new Error("Evidence record failed native validation: " + validation.errors.join("; "));
    return record;
  }
  function validateRecord(record) {
    var ef = root.ApexEvidenceFoundation;
    if (!ef || typeof ef.validateClaimRecord !== "function")
      return { ok: false, errors: ["native evidence foundation unavailable"] };
    var base = ef.validateClaimRecord(record);
    var errors = base && Array.isArray(base.errors) ? base.errors.slice() : [];
    if (!base || base.ok !== true) errors.push("EF-v1 validation failed");
    var graphApi = root.ApexVoidXEvidenceGraph;
    if (!graphApi || typeof graphApi.validateGraph !== "function") {
      errors.push("Production Evidence Graph verifier unavailable");
    } else {
      var graphCheck = graphApi.validateGraph(record && record.evidenceGraph, record);
      if (!graphCheck.ok) errors.push("Evidence Graph invalid: " + graphCheck.errors.join("; "));
    }
    var att = record && record.captureAttestations;
    if (!att || att.schema !== "scanner-evidence-capture-v1" ||
        att.sourceInspection !== "owner-confirmed" ||
        att.sourceRole !== "operator-asserted-unverified" ||
        att.passageStance !== "operator-interpreted" ||
        att.searchActivity !== "owner-reported" ||
        att.remoteFetch !== false || att.sourceAuthentication !== false ||
        att.independenceAuthentication !== false)
      errors.push("capture provenance/attestation metadata invalid");
    var sources = record && Array.isArray(record.sources) ? record.sources : [];
    sources.forEach(function (source) {
      if (source.role !== "unknown" ||
          !ROLES.includes(source.assertedRole) ||
          source.roleAssertion !== "operator-reported-not-authenticated")
        errors.push("source role was promoted beyond operator assertion");
    });
    var evidence = record && Array.isArray(record.evidence) ? record.evidence : [];
    evidence.forEach(function (item) {
      var source = sources.find(function (candidate) {
        return candidate.id === item.sourceId;
      });
      if (!source || item.quality !== "unknown" ||
          item.assertedSourceRole !== source.assertedRole)
        errors.push("passage quality was promoted beyond source provenance");
    });
    return { ok: errors.length === 0, errors: errors };
  }
  var api = { capture: capture, validateRecord: validateRecord };
  root.ApexVoidXScannerEvidenceCapture = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
