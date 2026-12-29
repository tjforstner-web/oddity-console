/* APEXVOIDX Bayesian Evidence Assessment (avx-bayes-v1).
   Production mathematical implementation, separate from the frozen grader.
   The frozen 2-98 score is preserved as the prior estimate. Evidence can move
   the supplementary posterior only when a versioned policy supplies a
   likelihood ratio backed by authenticated source reliability and
   independence. No such calibrated likelihood-ratio policy is currently
   registered, so current unauthenticated evidence receives LR=1 (neutral).
   This is an honest no-update result, not manufactured confidence. */
(function (root) {
  "use strict";

  var VERSION = "avx-bayes-v1";
  var MIN_LR = 0.01;
  var MAX_LR = 100;
  var EPSILON = 1e-9;
  var POLICY = Object.freeze({
    id: "avx-bayes-neutral-v1",
    version: 1,
    maturity: "Production",
    status: "neutral-until-calibrated",
    priorSource: "frozen-grader-probability-estimate",
    evidenceGate: "authenticated-source-and-independence-required",
    uncalibratedLikelihoodRatio: 1,
    calibratedPolicyRegistry: [],
    note: "No real-record source reliability likelihood-ratio policy is registered. Unauthenticated evidence is neutral."
  });

  function object(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }
  function round(value, places) {
    var factor = Math.pow(10, places || 6);
    return Math.round(value * factor) / factor;
  }
  function requireNumber(value, name, min, max) {
    if (typeof value !== "number" || !Number.isFinite(value) ||
        value < min || value > max)
      throw new Error(name + " must be a finite number in [" + min + ", " + max + "].");
    return value;
  }
  function posterior(prior, likelihoodRatios) {
    prior = requireNumber(prior, "prior", 0.02, 0.98);
    if (!Array.isArray(likelihoodRatios))
      throw new Error("likelihoodRatios must be an array.");
    var logOdds = Math.log(prior / (1 - prior));
    likelihoodRatios.forEach(function (ratio) {
      ratio = requireNumber(ratio, "likelihood ratio", MIN_LR, MAX_LR);
      logOdds += Math.log(ratio);
    });
    var probability = logOdds >= 0
      ? 1 / (1 + Math.exp(-logOdds))
      : Math.exp(logOdds) / (1 + Math.exp(logOdds));
    return round(clamp(probability, EPSILON, 1 - EPSILON), 8);
  }
  function evidenceRootKey(record, item, source, ef) {
    var sourceId = String(item.sourceId || "");
    var sourceRoot = record.independence && record.independence.rootOf &&
      record.independence.rootOf[sourceId];
    var fingerprint = ef && typeof ef.passageFingerprint === "function"
      ? ef.passageFingerprint(item.passage || "") : String(item.passage || "");
    return String(sourceRoot || (source && (source.originId || source.id)) || sourceId) +
      "|" + String(item.stance || "unknown") + "|" + fingerprint;
  }
  function inspectEvidence(record) {
    var ef = root.ApexEvidenceFoundation;
    var sources = Array.isArray(record.sources) ? record.sources : [];
    var evidence = Array.isArray(record.evidence) ? record.evidence : [];
    var byId = Object.create(null);
    sources.forEach(function (source) {
      if (source && source.id) byId[String(source.id)] = source;
    });
    var seen = Object.create(null);
    var observations = [];
    var duplicates = 0;
    evidence.forEach(function (item, index) {
      var source = item && byId[String(item.sourceId)];
      var key = evidenceRootKey(record, item || {}, source, ef);
      if (seen[key]) { duplicates++; return; }
      seen[key] = true;
      var authenticated = !!source &&
        source.sourceAuthentication === "authenticated" &&
        source.independenceAuthentication === "authenticated" &&
        source.roleAuthentication === "authenticated";
      observations.push({
        id: "evidence-" + index,
        sourceId: item && item.sourceId || null,
        stance: item && item.stance || "unknown",
        rootKey: key,
        likelihoodRatio: 1,
        likelihoodRatioStatus: "neutral-no-calibrated-policy",
        sourceAuthenticated: authenticated,
        independenceAuthenticated: authenticated,
        applied: false,
        reason: authenticated
          ? "No calibrated likelihood-ratio policy is registered for this source."
          : "Source role, authenticity and/or independence are not authenticated."
      });
    });
    return { observations: observations, duplicateEvidenceExcluded: duplicates };
  }
  function assess(claimRecord, frozenScore) {
    var ef = root.ApexEvidenceFoundation;
    var graphApi = root.ApexVoidXEvidenceGraph;
    if (!ef || typeof ef.validateClaimRecord !== "function")
      throw new Error("Evidence Foundation verifier unavailable.");
    var recordValidation = ef.validateClaimRecord(claimRecord);
    if (!recordValidation || recordValidation.ok !== true)
      throw new Error("Bayesian assessment refused an invalid EF-v1 claim record.");
    if (!graphApi || typeof graphApi.validateGraph !== "function")
      throw new Error("Evidence Graph verifier unavailable.");
    var graphValidation = graphApi.validateGraph(claimRecord.evidenceGraph, claimRecord);
    if (!graphValidation || graphValidation.ok !== true)
      throw new Error("Bayesian assessment refused an invalid Evidence Graph.");
    if (!Number.isInteger(frozenScore) || frozenScore < 2 || frozenScore > 98)
      throw new Error("Frozen grader score must be an integer from 2 to 98.");

    var prior = frozenScore / 100;
    var inspected = inspectEvidence(claimRecord);
    var ratios = inspected.observations.map(function (item) {
      return item.likelihoodRatio;
    });
    var calculatedPosterior = posterior(prior, ratios);
    return {
      schema: VERSION,
      maturity: "Production",
      policy: POLICY.id,
      policyVersion: POLICY.version,
      policyStatus: POLICY.status,
      sourceRecordSchema: claimRecord.schema,
      evidenceGraphVersion: claimRecord.evidenceGraph.version,
      frozenGrade: frozenScore,
      priorProbability: round(prior, 6),
      posteriorProbability: calculatedPosterior,
      appliedLikelihoodRatios: ratios.length,
      nonNeutralLikelihoodRatios: ratios.filter(function (ratio) { return ratio !== 1; }).length,
      uniqueEvidenceObservations: inspected.observations.length,
      duplicateEvidenceExcluded: inspected.duplicateEvidenceExcluded,
      observations: inspected.observations,
      updated: calculatedPosterior !== round(prior, 8),
      gradeMutation: "none",
      status: nonNeutralStatus(ratios),
      limitation: "This posterior is a separate evidence calculation. The frozen grade and its formula are not changed. Because no authenticated, empirically calibrated source likelihood ratios are registered, all current updates are neutral."
    };
  }
  function nonNeutralStatus(ratios) {
    return ratios.some(function (ratio) { return ratio !== 1; })
      ? "evidence-updated-under-calibrated-policy"
      : "neutral-no-calibrated-likelihood-ratios";
  }

  var api = {
    VERSION: VERSION,
    POLICY: POLICY,
    MIN_LR: MIN_LR,
    MAX_LR: MAX_LR,
    posterior: posterior,
    assess: assess
  };
  root.ApexBayesianEvidence = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
