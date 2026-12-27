(function () {
  "use strict";
  var lockBtn = document.getElementById("pl-lock");
  if (!lockBtn || !window.ApexPredictionLedger || !window.ApexCompetitiveEngine) return;
  var KEY = "apexvoidx-prediction-ledger-v1";
  var RES_KEY = "apexvoidx-prediction-resolutions-v1";
  var out = document.getElementById("pl-output");
  function load() {
    var raw = localStorage.getItem(KEY); if (!raw) return [];
    try { var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error("not array"); return parsed; }
    catch (e) { try{localStorage.setItem(KEY+".corrupt",raw);}catch(_){}
      throw new Error("prediction ledger corrupt — quarantined, refusing silent overwrite"); }
  }
  function save(records) {
    var raw = JSON.stringify(records);
    if (window.ApexAtomicStore)
      window.ApexAtomicStore.atomicWrite(localStorage, [{ key: KEY, value: raw }]);
    else { localStorage.setItem(KEY, raw);
      if (localStorage.getItem(KEY) !== raw) throw new Error("ledger save read-back mismatch"); }
  }
  function loadResolutions() {
    var raw = localStorage.getItem(RES_KEY); if (!raw) return {};
    try { var p = JSON.parse(raw);
      if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("not object");
      return p; }
    catch (e) { try{localStorage.setItem(RES_KEY+".corrupt",raw);}catch(_){}
      throw new Error("resolutions corrupt — quarantined, refusing silent overwrite"); }
  }
  function saveResolutions(res) {
    var raw = JSON.stringify(res);
    if (window.ApexAtomicStore)
      window.ApexAtomicStore.atomicWrite(localStorage, [{ key: RES_KEY, value: raw }]);
    else localStorage.setItem(RES_KEY, raw);
  }
  function value(id) { var el = document.getElementById(id); return el ? el.value.trim() : ""; }
  function render(message) {
    var records = load();
    var v = window.ApexPredictionLedger.verifyLedger(records);
    var resolutions = {}; var resError = null;
    try { resolutions = loadResolutions(); } catch (e) { resError = e.message; }
    var score = window.ApexPredictionLedger.scoreResolved(records, resolutions);
    out.textContent = [
      message || "Prediction ledger (local only; nothing is published).",
      "Locked records: " + records.length + " · verification: " + (v.ok ? "PASS" : "FAIL — " + v.errors.join("; ")),
      "Resolved scored: " + score.n + " · Brier: " + (score.engine ? score.engine.brier : "not yet available (N=0 is disclosed, never filled in)"),
      "Unresolved: " + (score.unresolved.length ? score.unresolved.join(", ") : "none"),
      resError ? "Resolutions unavailable: " + resError : "Resolutions are self-attested by the operator and bound to the locked record hash; they are not independent verification.",
      "Rating is not computed or awarded here. Frozen grader unchanged.",
      "Integrity note: hash chain is self-attested until the head hash is anchored externally (export and timestamp it); it is not tamper-proof against the operator."
    ].join("\n");
  }
  function parseEvidence() {
    return value("pl-evidence").split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean)
      .map(function (line) {
        if (line.charAt(0) === "{") return JSON.parse(line);
        var parts = line.split(/\s*\|\|\s*/);
        var ev = { passage: parts[0] };
        parts.slice(1).forEach(function (part) {
          var m = part.match(/^([A-Za-z][A-Za-z0-9_-]*)\s*=\s*(.+)$/);
          if (!m) return;
          var key = m[1].toLowerCase().replace(/[-_]/g, "");
          var field = { source: "source", url: "url", retrievedat: "retrievedAt",
            locator: "locator", hash: "passageSha256", sha256: "passageSha256" }[key];
          if (field) ev[field] = m[2].trim();
        });
        if (!ev.passageSha256) ev.passageSha256 = window.ApexCompetitiveEngine.passageHash(ev.passage);
        return ev;
      });
  }
  lockBtn.addEventListener("click", function () {
    try {
      var records = load();
      var verification = window.ApexPredictionLedger.verifyLedger(records);
      if (!verification.ok) throw new Error("existing ledger fails verification; refusing to append");
      var proposition = value("pl-proposition");
      var duplicate = records.some(function (r) {
        return String(r.proposition).trim().toLowerCase() === proposition.toLowerCase();
      });
      if (duplicate) throw new Error("duplicate proposition already locked");
      var deadlineRaw = value("pl-deadline");
      var draft = {
        id: value("pl-id") || ("pred-" + Date.now().toString(36)),
        proposition: proposition,
        claimId: window.ApexClaimId ? window.ApexClaimId.safeClaimId(proposition) : null,
        resolutionTest: value("pl-resolution"),
        sourceOfTruth: value("pl-source"),
        deadline: deadlineRaw ? new Date(deadlineRaw).toISOString() : "",
        timezone: value("pl-timezone") || "America/Toronto",
        tieRule: value("pl-tie"), voidRule: value("pl-void"),
        subject: value("pl-subject") || "other",
        probability: Number(value("pl-probability")) / 100,
        comparatorProbability: Number(value("pl-comparator") || "50") / 100,
        counterSearch: value("pl-counter"),
        independenceRoots: value("pl-roots").split(",").map(function (x) { return x.trim(); }).filter(Boolean),
        notAlreadyResolved: document.getElementById("pl-not-resolved").checked,
        duplicateCheck: "passed",
        evidence: parseEvidence()
      };
      var prev = records.length ? records[records.length - 1].hash : "GENESIS";
      var locked = window.ApexPredictionLedger.lockPrediction(draft, prev, {
        existingIds: records.map(function (r) { return r.id; })
      });
      records.push(locked); save(records);
      render("Locked prediction " + locked.id + " at " + locked.lockedAt + ". Original probability is immutable.");
    } catch (e) { out.textContent = "Not locked: " + e.message; }
  });
  var exportBtn = document.getElementById("pl-export");
  if (exportBtn) exportBtn.addEventListener("click", function () {
    var blob = new Blob([JSON.stringify({ version: window.ApexPredictionLedger.VERSION,
      exportedAt: new Date().toISOString(), records: load(),
      resolutions: loadResolutions() }, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "apexvoidx-prediction-ledger.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
  var importEl = document.getElementById("pl-import");
  if (importEl) importEl.addEventListener("change", function () {
    var file = importEl.files && importEl.files[0];
    if (!file) return;
    file.text().then(function (text) {
      var parsed = JSON.parse(text);
      var records = Array.isArray(parsed) ? parsed : parsed.records;
      var v = window.ApexPredictionLedger.verifyLedger(records || []);
      if (!v.ok) throw new Error("import refused, ledger verification failed: " + v.errors.join("; "));
      var existing = load();
      var importedHashes = {}; (records || []).forEach(function (r) { importedHashes[r.hash] = 1; });
      var missing = existing.filter(function (r) { return !importedHashes[r.hash]; });
      if (missing.length) throw new Error("import refused: it would erase " + missing.length +
        " existing locked record(s); imports must contain the full existing chain");
      save(records); render("Imported and verified " + records.length + " locked record(s).");
    }).catch(function (e) { out.textContent = "Import refused: " + e.message; });
  });
  var resolveBtn = document.getElementById("pl-resolve");
  if (resolveBtn) resolveBtn.addEventListener("click", function () {
    try {
      var records = load();
      var id = value("pl-resolve-id");
      var target = records.filter(function (r) { return r.id === id; })[0];
      if (!target) throw new Error("no locked prediction with that ID");
      var outcomeRaw = value("pl-resolve-outcome");
      if (outcomeRaw !== "0" && outcomeRaw !== "1")
        throw new Error("select outcome True (1) or False (0)");
      if (!document.getElementById("pl-resolve-executed").checked)
        throw new Error("executed-check confirmation required; unchecked = unresolved");
      var resolutions = loadResolutions();
      if (Object.prototype.hasOwnProperty.call(resolutions, id))
        throw new Error("resolution already recorded for " + id + " (append-only; never overwritten)");
      resolutions[id] = { outcome: Number(outcomeRaw), executedCheck: true,
        recordHash: target.hash, claimId: target.claimId || null,
        resolvedAt: new Date().toISOString(),
        checkSource: value("pl-resolve-source"),
        earlyResolutionEvidence: value("pl-resolve-early") || undefined };
      var check = window.ApexPredictionLedger.scoreResolved(records, resolutions);
      var bad = check.unresolved.filter(function (u) {
        return String(u).split(" ")[0] === id; });
      if (bad.length) throw new Error("resolution refused: " + bad.join("; "));
      saveResolutions(resolutions);
      render("Resolution recorded for " + id + " (outcome " + outcomeRaw +
        "). Locked record unchanged; scored N=" + check.n + ".");
    } catch (e) { out.textContent = "Not resolved: " + e.message; }
  });
  render();
})();
