"use strict";
/* ApexVoidX domain adapters — feasibility proof that the core schema
   (core-schema.js) is reused across non-crypto domains without
   changing the core, the Competitive Engine, the Vault/CE store or
   the prediction ledger.

   Adapter interface (every adapter must provide all four):
     normalizeClaim(input, opts)   -> core claim record
     evidenceRequirements(claim)   -> [{role, requirement, ...}]
     resolutionSource(claim)       -> core resolution spec
     validate(recordOrInput, opts) -> {ok, errors, warnings}
   Plus: domain (slug), label, fixtures(opts) returning clearly
   labelled synthetic/hypothetical claim+evidence for tests/demo.

   No adapter makes network calls or invents real-world data.
   Fixture passages are hypothetical, carry provenance
   origin "synthetic-fixture", synthetic:true and example.test URLs,
   and must never be presented as real evidence. Real claims enter
   with real provenance supplied by a human/agent capture path.

   Adapter 1: economics-official-statistics (CPI / central-bank
   policy-rate style claims settled by an official release).
   Adapter 2: science-measurement (observational-dataset threshold
   claims settled by a named dataset release + replication check).
   The second adapter is the measured cost of a new domain: see
   docs/architecture/FEASIBILITY-PLATFORM-VS-INTELLIGENCE.md. */
(function (root) {
  var VERSION = "domain-adapters-v1-2026-12-27";
  var nodeCore = null, nodeCe = null, nodeClaimId = null;
  if (typeof module !== "undefined" && module.exports &&
      typeof require === "function") {
    try { nodeCore = require("./core-schema.js"); } catch (e) { nodeCore = null; }
    try { nodeCe = require("./competitive-engine.js"); } catch (e) { nodeCe = null; }
    try { nodeClaimId = require("./claim-id.js"); } catch (e) { nodeClaimId = null; }
  }
  function core() { return nodeCore || root.ApexCoreSchema; }
  function ce() { return nodeCe || root.ApexCompetitiveEngine; }
  function claimIdMod() { return nodeClaimId || root.ApexClaimId; }
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function text(v) { return typeof v === "string" ? v.trim() : ""; }
  function slugify(v) {
    return String(v == null ? "" : v).toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  }
  /* Claim ids come from the shared claim-id module when available so
     adapter claims key identically in the Vault/CE store and ledger;
     otherwise a deterministic slug fallback (never random). */
  function claimRecordId(claimText, fallbackPrefix) {
    var mod = claimIdMod();
    if (mod && mod.safeClaimId) {
      try { return mod.safeClaimId(claimText); } catch (e) { /* fall through */ }
    }
    return fallbackPrefix + "-" + (slugify(claimText) || "claim");
  }
  function fixtureEvidence(id, claimId, passage, stance, quality, source, path, locator, retrievedAt) {
    var c = ce();
    return core().makeRecord("evidence", {
      id: id, claimId: claimId, passage: passage, stance: stance,
      quality: quality,
      provenance: {
        origin: "synthetic-fixture", synthetic: true,
        actorKind: "system", source: source,
        url: "https://example.test/" + path,
        retrievedAt: retrievedAt, locator: locator, exactPassage: true,
        passageSha256: c && c.passageHash ? c.passageHash(passage) : null,
        rootId: "fixture-root-" + id
      },
      unknowns: ["synthetic fixture: no real-world source was consulted"]
    }, { now: retrievedAt });
  }

  /* ===== adapter: economics-official-statistics (begin) ===== */
  var ECON_INDICATORS = {
    "cpi-inflation": { label: "CPI inflation (year over year)", unit: "%",
      settler: "the national statistics agency CPI release (first published value)" },
    "policy-rate": { label: "central-bank policy rate", unit: "%",
      settler: "the central bank policy decision announcement" },
    "unemployment-rate": { label: "unemployment rate", unit: "%",
      settler: "the national statistics agency labour-force release (first published value)" }
  };
  var economicsAdapter = {
    domain: "economics-official-statistics",
    label: "Economics — official statistics (CPI / policy rate)",
    indicators: Object.keys(ECON_INDICATORS),
    normalizeClaim: function (input, opts) {
      opts = isObj(opts) ? opts : {};
      input = isObj(input) ? input : {};
      var indicator = text(input.indicator) || "cpi-inflation";
      var meta = ECON_INDICATORS[indicator] || { label: indicator, unit: "%", settler: "the named official release" };
      var comparator = text(input.comparator) || "at-or-below";
      var threshold = typeof input.threshold === "number" ? input.threshold : null;
      var period = text(input.period);
      var claimText = text(input.text) || (
        meta.label + " will be " +
        (comparator === "at-or-below" ? "at or below " :
         comparator === "at-or-above" ? "at or above " : comparator + " ") +
        (threshold == null ? "the stated threshold" : threshold + meta.unit) +
        (period ? " for " + period : "") + ".");
      var claim = core().makeRecord("claim", {
        id: text(input.id) || claimRecordId(claimText, "claim-econ"),
        text: claimText, domain: this.domain, status: "draft",
        domainFields: { indicator: indicator, comparator: comparator,
          threshold: threshold, unit: meta.unit, period: period || null,
          jurisdiction: text(input.jurisdiction) || null },
        unknowns: [].concat(
          threshold == null ? ["numeric threshold not stated"] : [],
          period ? [] : ["reference period not stated"],
          text(input.jurisdiction) ? [] : ["jurisdiction not stated: which official release settles this?"])
      }, opts);
      claim.resolution = this.resolutionSource(claim, input);
      return claim;
    },
    evidenceRequirements: function (claim) {
      var f = (claim && claim.domainFields) || {};
      var meta = ECON_INDICATORS[f.indicator] || {};
      return [
        { role: "primary", requirement: "Latest official release passage for " +
            (meta.label || "the indicator") + " with exact value, source, URL, retrievedAt, locator and passage hash." },
        { role: "support", requirement: "Independent corroboration (separate root: not a syndication of the same release)." },
        { role: "counter", requirement: "Counter-evidence search: revisions, methodology changes, or contrary official guidance." },
        { role: "independence", requirement: "Collapse wire/syndicated copies of one release to a single root." },
        { role: "resolution", requirement: "Named settler and first-release rule recorded before the outcome is known." }
      ];
    },
    resolutionSource: function (claim, input) {
      input = isObj(input) ? input : {};
      var f = (claim && claim.domainFields) || {};
      var meta = ECON_INDICATORS[f.indicator] || { label: f.indicator || "indicator", unit: "%", settler: "the named official release" };
      var deadline = text(input.deadline) ||
        (claim && claim.resolution && claim.resolution.deadline) || null;
      return {
        test: "First published " + meta.label + " value" +
          (f.period ? " for " + f.period : "") + " is " +
          (f.comparator === "at-or-above" ? "at or above " : "at or below ") +
          (f.threshold == null ? "the stated threshold" : f.threshold + meta.unit) +
          "; later revisions do not change the outcome.",
        sourceOfTruth: meta.settler,
        deadline: deadline,
        timezone: text(input.timezone) || "America/Toronto",
        tieRule: "A value exactly at the threshold counts as " +
          (f.comparator === "at-or-above" ? "true (at-or-above)." : "true (at-or-below)."),
        voidRule: "Void only if the official release is discontinued or " +
          "the series is redefined before the deadline (pre-registered)."
      };
    },
    validate: function (record, opts) {
      opts = isObj(opts) ? opts : {};
      var claim = record && record.recordType === "claim"
        ? record : this.normalizeClaim(record, opts);
      var v = core().validateRecord(claim, opts);
      var errors = v.errors.slice(), warnings = v.warnings.slice();
      var f = claim.domainFields || {};
      if (!ECON_INDICATORS[f.indicator])
        errors.push("economics adapter: unknown indicator " + JSON.stringify(f.indicator) +
          " (known: " + Object.keys(ECON_INDICATORS).join(", ") + ")");
      if (typeof f.threshold !== "number" || !isFinite(f.threshold))
        errors.push("economics adapter: numeric threshold is required");
      if (["at-or-below", "at-or-above"].indexOf(f.comparator) < 0)
        errors.push("economics adapter: comparator must be at-or-below or at-or-above");
      if (!f.period) warnings.push("economics adapter: reference period unstated");
      return { ok: errors.length === 0, errors: errors, warnings: warnings, claim: claim };
    },
    fixtures: function (opts) {
      opts = isObj(opts) ? opts : {};
      var now = opts.now || "2026-12-27T12:00:00.000Z";
      var claim = this.normalizeClaim({
        indicator: "cpi-inflation", comparator: "at-or-below", threshold: 2.4,
        period: "December 2026", jurisdiction: "Canada (hypothetical fixture)",
        deadline: "2027-01-20T13:30:00.000Z"
      }, { now: now, origin: "synthetic-fixture", actorKind: "system" });
      claim.provenance = { origin: "synthetic-fixture", synthetic: true, actorKind: "system" };
      var support = fixtureEvidence("ev-econ-fixture-support", claim.id,
        "Hypothetical fixture passage: the statistics agency reported CPI inflation easing toward the stated threshold in the prior release.",
        "supporting", "institutional", "Hypothetical statistics release (fixture)",
        "fixtures/econ-cpi-support", "paragraph 1", now);
      var contra = fixtureEvidence("ev-econ-fixture-contra", claim.id,
        "Hypothetical fixture passage: an independent forecast expected CPI inflation to remain above the stated threshold for the reference period.",
        "contradicting", "expert", "Hypothetical forecast note (fixture)",
        "fixtures/econ-cpi-contra", "paragraph 2", now);
      return { synthetic: true, label: "synthetic/hypothetical fixture — not real data",
        claim: claim, evidence: [support, contra] };
    }
  };
  /* ===== adapter: economics-official-statistics (end) ===== */

  /* ===== adapter: science-measurement (begin) ===== */
  var SCI_MEASURES = {
    "temperature-anomaly": { label: "global surface temperature anomaly", unit: "°C",
      settler: "the named observational dataset first release for the reference month" },
    "seismic-magnitude": { label: "maximum recorded earthquake magnitude", unit: "Mw",
      settler: "the named seismic catalogue final reviewed magnitude" },
    "co2-concentration": { label: "atmospheric CO2 concentration (monthly mean)", unit: "ppm",
      settler: "the named observatory monthly-mean release" }
  };
  var scienceAdapter = {
    domain: "science-measurement",
    label: "Science — observational measurement",
    indicators: Object.keys(SCI_MEASURES),
    normalizeClaim: function (input, opts) {
      opts = isObj(opts) ? opts : {};
      input = isObj(input) ? input : {};
      var measure = text(input.measure) || text(input.indicator) || "temperature-anomaly";
      var meta = SCI_MEASURES[measure] || { label: measure, unit: "", settler: "the named dataset release" };
      var comparator = text(input.comparator) || "at-or-above";
      var threshold = typeof input.threshold === "number" ? input.threshold : null;
      var period = text(input.period);
      var claimText = text(input.text) || (
        "The " + meta.label + " will be " +
        (comparator === "at-or-above" ? "at or above " :
         comparator === "at-or-below" ? "at or below " : comparator + " ") +
        (threshold == null ? "the stated threshold" : threshold + " " + meta.unit) +
        (period ? " for " + period : "") + ".");
      var claim = core().makeRecord("claim", {
        id: text(input.id) || claimRecordId(claimText, "claim-sci"),
        text: claimText, domain: this.domain, status: "draft",
        domainFields: { measure: measure, comparator: comparator,
          threshold: threshold, unit: meta.unit, period: period || null,
          dataset: text(input.dataset) || null,
          baseline: text(input.baseline) || null },
        unknowns: [].concat(
          threshold == null ? ["numeric threshold not stated"] : [],
          period ? [] : ["reference period not stated"],
          text(input.dataset) ? [] : ["settling dataset not named"],
          text(input.baseline) ? [] : ["baseline/reference period not stated"])
      }, opts);
      claim.resolution = this.resolutionSource(claim, input);
      return claim;
    },
    evidenceRequirements: function (claim) {
      var f = (claim && claim.domainFields) || {};
      var meta = SCI_MEASURES[f.measure] || {};
      return [
        { role: "primary", requirement: "Named dataset passage for " +
            (meta.label || "the measure") + " with value, method/baseline, source, URL, retrievedAt, locator and passage hash." },
        { role: "support", requirement: "Independent dataset or replication using a separate measurement root." },
        { role: "counter", requirement: "Counter-evidence search: dataset revisions, uncertainty range crossing the threshold, contrary analyses." },
        { role: "independence", requirement: "Datasets sharing instruments/inputs are dependent roots, not independent corroboration." },
        { role: "resolution", requirement: "Settling dataset, baseline and first-release rule recorded before the outcome is known." }
      ];
    },
    resolutionSource: function (claim, input) {
      input = isObj(input) ? input : {};
      var f = (claim && claim.domainFields) || {};
      var meta = SCI_MEASURES[f.measure] || { label: f.measure || "measure", unit: "", settler: "the named dataset release" };
      return {
        test: "First released " + meta.label + " value" +
          (f.period ? " for " + f.period : "") +
          (f.baseline ? " against baseline " + f.baseline : "") + " is " +
          (f.comparator === "at-or-below" ? "at or below " : "at or above ") +
          (f.threshold == null ? "the stated threshold" : f.threshold + " " + meta.unit) +
          "; later dataset revisions do not change the outcome.",
        sourceOfTruth: (f.dataset ? f.dataset + " — " : "") + meta.settler,
        deadline: text(input.deadline) ||
          (claim && claim.resolution && claim.resolution.deadline) || null,
        timezone: text(input.timezone) || "UTC",
        tieRule: "A value exactly at the threshold counts as true for the stated comparator.",
        voidRule: "Void only if the settling dataset is discontinued or its " +
          "method is redefined before the deadline (pre-registered)."
      };
    },
    validate: function (record, opts) {
      opts = isObj(opts) ? opts : {};
      var claim = record && record.recordType === "claim"
        ? record : this.normalizeClaim(record, opts);
      var v = core().validateRecord(claim, opts);
      var errors = v.errors.slice(), warnings = v.warnings.slice();
      var f = claim.domainFields || {};
      if (!SCI_MEASURES[f.measure])
        errors.push("science adapter: unknown measure " + JSON.stringify(f.measure) +
          " (known: " + Object.keys(SCI_MEASURES).join(", ") + ")");
      if (typeof f.threshold !== "number" || !isFinite(f.threshold))
        errors.push("science adapter: numeric threshold is required");
      if (["at-or-below", "at-or-above"].indexOf(f.comparator) < 0)
        errors.push("science adapter: comparator must be at-or-below or at-or-above");
      if (!f.dataset) warnings.push("science adapter: settling dataset unnamed");
      if (!f.baseline) warnings.push("science adapter: baseline unstated");
      return { ok: errors.length === 0, errors: errors, warnings: warnings, claim: claim };
    },
    fixtures: function (opts) {
      opts = isObj(opts) ? opts : {};
      var now = opts.now || "2026-12-27T12:00:00.000Z";
      var claim = this.normalizeClaim({
        measure: "temperature-anomaly", comparator: "at-or-above", threshold: 1.5,
        period: "January 2027", dataset: "Hypothetical observational dataset (fixture)",
        baseline: "pre-industrial (fixture)", deadline: "2027-03-31T00:00:00.000Z"
      }, { now: now, origin: "synthetic-fixture", actorKind: "system" });
      claim.provenance = { origin: "synthetic-fixture", synthetic: true, actorKind: "system" };
      var support = fixtureEvidence("ev-sci-fixture-support", claim.id,
        "Hypothetical fixture passage: the observational dataset reported the temperature anomaly at or above the stated threshold in the prior month.",
        "supporting", "institutional", "Hypothetical dataset release (fixture)",
        "fixtures/sci-anomaly-support", "table 1", now);
      var contra = fixtureEvidence("ev-sci-fixture-contra", claim.id,
        "Hypothetical fixture passage: an independent analysis placed the temperature anomaly below the stated threshold once uncertainty was included.",
        "contradicting", "expert", "Hypothetical independent analysis (fixture)",
        "fixtures/sci-anomaly-contra", "paragraph 3", now);
      return { synthetic: true, label: "synthetic/hypothetical fixture — not real data",
        claim: claim, evidence: [support, contra] };
    }
  };
  /* ===== adapter: science-measurement (end) ===== */

  var ADAPTERS = {};
  [economicsAdapter, scienceAdapter].forEach(function (a) { ADAPTERS[a.domain] = a; });

  function validateAdapter(adapter) {
    var errors = [];
    if (!isObj(adapter)) return { ok: false, errors: ["adapter must be an object"] };
    if (typeof adapter.domain !== "string" || !/^[a-z][a-z0-9-]{1,60}$/.test(adapter.domain))
      errors.push("adapter.domain must be a lowercase slug");
    ["normalizeClaim", "evidenceRequirements", "resolutionSource", "validate"]
      .forEach(function (fn) {
        if (typeof adapter[fn] !== "function")
          errors.push("adapter." + fn + " must be a function (adapter interface)");
      });
    return { ok: errors.length === 0, errors: errors };
  }
  function getAdapter(domain) { return ADAPTERS[domain] || null; }
  function listAdapters() {
    return Object.keys(ADAPTERS).sort().map(function (d) {
      return { domain: d, label: ADAPTERS[d].label,
        interfaceOk: validateAdapter(ADAPTERS[d]).ok };
    });
  }

  var api = { VERSION: VERSION, adapters: ADAPTERS,
    getAdapter: getAdapter, listAdapters: listAdapters,
    validateAdapter: validateAdapter };
  root.ApexDomainAdapters = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
