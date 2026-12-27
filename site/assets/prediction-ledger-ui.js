(function () {
  "use strict";
  var lockBtn = document.getElementById("pl-lock");
  if (!lockBtn || !window.ApexPredictionLedger || !window.ApexCompetitiveEngine) return;
  var KEY = "apexvoidx-prediction-ledger-v1";
  var RES_KEY = "apexvoidx-prediction-resolutions-v1";
  var out = document.getElementById("pl-output");
  /* Cross-tab CAS (Milestone A10): every write is compare-and-swap
     against the exact raw bytes the caller loaded (atomic-store.js
     compareAndSwap when present — the intelligence page loads it
     before this script — otherwise an equivalent re-read-and-compare
     before writing). If another tab wrote first, the write is
     refused, never a silent clobber, and the handler reloads and
     retries a bounded number of times, merging onto the rival tab's
     records/resolutions where that is still valid (append-only
     lock, resolution for a different prediction, import that still
     contains the full chain) and refusing explicitly where it is
     not (same prediction already resolved/locked, import that would
     now erase a rival record). A rival merging after our setItem
     but before the CAS read-back also surfaces as a conflict even
     though our write landed; each retry loop therefore checks for
     its own landed record/resolution/import before refusing as a
     duplicate or declaring exhaustion, so it never falsely reports
     NOT locked/resolved/imported for a write that is in the store.
     Exhaustion (own-landed ruled out) is reported as NOT
     locked/resolved/imported with nothing overwritten. Corrupt
     ledger/resolutions bytes are quarantined into a CAS-claimed
     ".corrupt" slot (".corrupt.2", ... when a slot already holds
     different bytes) — a previous quarantine is never overwritten.
     Honest limit: localStorage has no true atomic CAS (see
     atomic-store.js header for the remaining check-then-write race
     window). */
  var MAX_CONFLICT_RETRIES = 3;
  var CONFLICT_NOTE = " Note: another tab wrote first; reloaded and " +
    "merged after it — no record or resolution was overwritten.";
  /* Claim a quarantine slot without ever overwriting different
     bytes already there: CAS when atomic-store is present,
     otherwise re-read immediately before writing and treat a
     read-back showing a rival's bytes as a lost slot claim (move
     to the next suffix, rival preserved). Returns the slot key,
     or throws when no slot could be claimed. */
  function quarantine(key, raw) {
    for (var n = 1; n <= 100; n++) {
      var qk = key + ".corrupt" + (n === 1 ? "" : "." + n);
      var existing;
      try { existing = localStorage.getItem(qk); }
      catch (e) { continue; /* unreadable slot: never overwrite unknown bytes */ }
      if (existing === raw) return qk;
      if (existing != null && existing !== "") continue;
      var atomic = window.ApexAtomicStore;
      if (atomic && typeof atomic.compareAndSwap === "function") {
        var result = atomic.compareAndSwap(localStorage,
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
      try { current = localStorage.getItem(qk); } catch (e) { continue; }
      if (current === raw) return qk;
      if (current != null && current !== "") continue;
      localStorage.setItem(qk, raw);
      var back = localStorage.getItem(qk);
      if (back === raw) return qk;
      if (back != null && back !== "") continue;
      throw new Error("quarantine read-back mismatch for " + qk);
    }
    throw new Error("no free quarantine key for " + key);
  }
  function corruptError(label, key, raw) {
    var qk = null, qError = null;
    try { qk = quarantine(key, raw); } catch (e) { qError = e.message; }
    return new Error(label + " corrupt — " +
      (qk ? "quarantined at " + qk
          : "quarantine failed (" + qError + ")") +
      ", refusing silent overwrite");
  }
  function loadWithRaw() {
    var raw = localStorage.getItem(KEY); if (!raw) return { records: [], raw: raw == null ? null : String(raw) };
    try { var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error("not array");
      return { records: parsed, raw: String(raw) }; }
    catch (e) { throw corruptError("prediction ledger", KEY, String(raw)); }
  }
  function load() { return loadWithRaw().records; }
  function loadResolutionsWithRaw() {
    var raw = localStorage.getItem(RES_KEY);
    if (!raw) return { resolutions: {}, raw: raw == null ? null : String(raw) };
    try { var p = JSON.parse(raw);
      if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("not object");
      return { resolutions: p, raw: String(raw) }; }
    catch (e) { throw corruptError("resolutions", RES_KEY, String(raw)); }
  }
  function loadResolutions() { return loadResolutionsWithRaw().resolutions; }
  /* Returns {ok:true} or {conflict:true, reason}; storage failures
     throw. A conflict means the rival tab's bytes were preserved
     and nothing of ours was written. */
  function casSave(key, expectedRaw, raw, label) {
    var atomic = window.ApexAtomicStore;
    if (atomic && typeof atomic.compareAndSwap === "function") {
      var result = atomic.compareAndSwap(localStorage,
        { key: key, expected: expectedRaw, value: raw });
      if (result.ok) return { ok: true };
      if (result.conflict) return { conflict: true, reason: result.reason };
      throw new Error(label + " save failed (" + result.reason + "): " +
        (result.error || "unknown storage error") +
        (result.uncertain
          ? "; the write may or may not have landed — reload before retrying"
          : "; nothing was written"));
    }
    var current = localStorage.getItem(key);
    current = current == null ? null : String(current);
    if (current !== expectedRaw) return { conflict: true, reason: "stale-expected" };
    localStorage.setItem(key, raw);
    if (localStorage.getItem(key) !== raw)
      /* Rival landed after our setItem, before the read-back: a
         conflict for the retry loop (own-landed check, then merge),
         not a plain failure — our write may be in the store under
         the rival's merged entries. */
      return { conflict: true, reason: "concurrent-change" };
    return { ok: true };
  }
  /* Plain-JSON deep equality (key order irrelevant), for recognising
     our own landed resolution after a rival merge re-serialised it. */
  function sameJson(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    var ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    if (ka.length !== kb.length) return false;
    for (var i = 0; i < ka.length; i++)
      if (ka[i] !== kb[i] || !sameJson(a[ka[i]], b[kb[i]])) return false;
    return true;
  }
  function conflictExhausted(what, attempts) {
    return new Error("another tab kept writing (concurrent-write conflict " +
      "after " + attempts + " attempts); " + what +
      " and no existing record or resolution was overwritten — try again");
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
      (v.legacyClaimIds && v.legacyClaimIds.length
        ? "Legacy claim-ID disclosure: " + v.legacyClaimIds.length +
          " locked record(s) carry a legacy claim-id v1 ID (" +
          v.legacyClaimIds.map(function (x) { return x.id; }).join(", ") +
          "), minted before decimals/symbols were preserved (5.5% = 55% " +
          "under v1). Preserved exactly as locked, never rewritten; " +
          "distinct claims may share a legacy ID."
        : null),
      "Resolved scored: " + score.n + " · Brier: " + (score.engine ? score.engine.brier : "not yet available (N=0 is disclosed, never filled in)"),
      "Voided (unscored): " + (score.voidCount || 0) +
        ((score.voided && score.voided.length) ? " (" + score.voided.map(function (v) { return v.id; }).join(", ") + ")" : "") +
        " · Tied (unscored): " + (score.tieCount || 0) +
        ((score.tied && score.tied.length) ? " (" + score.tied.map(function (v) { return v.id; }).join(", ") + ")" : "") +
        (score.voidTieShare != null ? " · void/tie share of accounted: " + score.voidTieShare : "") +
        " — void/tie are excluded from Brier N and gate N; they never inflate scored N.",
      "Unresolved: " + (score.unresolved.length ? score.unresolved.join(", ") : "none"),
      resError ? "Resolutions unavailable: " + resError : "Resolutions are self-attested by the operator and bound to the locked record hash; they are not independent verification.",
      "Rating is not computed or awarded here. Frozen grader unchanged.",
      "Integrity note: hash chain is self-attested until the head hash is anchored externally (export and timestamp it); it is not tamper-proof against the operator."
    ].filter(function (line) { return line != null; }).join("\n");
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
      /* CAS + bounded retry-merge: on conflict, reload and lock onto
         the rival tab's chain head (fresh prevHash/lockedAt); a rival
         lock of the same id/proposition surfaces as an explicit
         duplicate refusal on the retry, never an overwrite. But a
         rival merging after our setItem conflicts although our
         record landed — recognise our own attempted hash in the
         verified chain first, or the retry would falsely refuse
         our own lock as another tab's duplicate. */
      var attemptedLock = null;
      function renderLocked(locked) {
        render("Locked prediction " + locked.id + " at " + locked.lockedAt +
          ". Original probability is immutable." + CONFLICT_NOTE);
      }
      for (var attempt = 0; ; attempt++) {
        var loaded = loadWithRaw();
        var records = loaded.records;
        var verification = window.ApexPredictionLedger.verifyLedger(records);
        if (!verification.ok) throw new Error("existing ledger fails verification; refusing to append");
        if (attemptedLock && records.some(function (r) {
              return r.hash === attemptedLock.hash; })) {
          renderLocked(attemptedLock);
          return;
        }
        var proposition = value("pl-proposition");
        var normalizeProp = window.ApexPredictionLedger.normalizeProposition ||
          function (t) { return String(t).trim().toLowerCase(); };
        var duplicate = records.some(function (r) {
          return normalizeProp(r.proposition) === normalizeProp(proposition);
        });
        if (duplicate) throw new Error((attempt > 0
          ? "another tab locked this proposition first; yours was NOT locked " +
            "and theirs was not overwritten — "
          : "") + "duplicate proposition already locked");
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
        var locked;
        try {
          locked = window.ApexPredictionLedger.lockPrediction(draft, prev, {
            existingIds: records.map(function (r) { return r.id; }),
            existingPropositions: records.map(function (r) {
              return normalizeProp(r.proposition); })
          });
        } catch (e) {
          if (attempt > 0 && /duplicate prediction id/.test(e.message))
            throw new Error("another tab locked prediction id " + draft.id +
              " first; yours was NOT locked and theirs was not overwritten");
          throw e;
        }
        records.push(locked);
        attemptedLock = locked;
        var saved = casSave(KEY, loaded.raw, JSON.stringify(records), "ledger");
        if (saved.ok) {
          render("Locked prediction " + locked.id + " at " + locked.lockedAt +
            ". Original probability is immutable." +
            (attempt > 0 ? CONFLICT_NOTE : ""));
          return;
        }
        if (attempt >= MAX_CONFLICT_RETRIES) {
          /* Final attempt conflicted: our record may still have
             landed under a rival merge after setItem. Verify the
             fresh chain before reporting NOT locked. */
          var finalRecords = load();
          var finalVerification =
            window.ApexPredictionLedger.verifyLedger(finalRecords);
          if (!finalVerification.ok)
            throw new Error("existing ledger fails verification; refusing to append");
          if (finalRecords.some(function (r) {
                return r.hash === attemptedLock.hash; })) {
            renderLocked(attemptedLock);
            return;
          }
          throw conflictExhausted("this prediction was NOT locked", attempt + 1);
        }
      }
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
    /* A49: same 5 MB import cap as history/signals/vault imports —
       this was the one uncapped file read (a crafted oversize file
       would be fully read and JSON-parsed before any check). */
    if (file.size > 5242880) {
      out.textContent = "Import refused: file exceeds 5 MB limit; nothing was overwritten.";
      importEl.value = "";
      return;
    }
    file.text().then(function (text) {
      var parsed = JSON.parse(text);
      var records = Array.isArray(parsed) ? parsed : parsed.records;
      var v = window.ApexPredictionLedger.verifyLedger(records || []);
      if (!v.ok) throw new Error("import refused, ledger verification failed: " + v.errors.join("; "));
      /* CAS + bounded retry: the existing chain is verified and the
         full-chain erase check is re-run against the fresh ledger
         on every attempt, so a record another tab locked mid-import
         makes the import refuse explicitly rather than erase it,
         and an existing chain that fails verification (e.g. a
         forged "__proto__" hash) is never silently overwritten.
         The hash set is null-prototype: a plain {} would answer
         truthy for "__proto__"/"constructor" hashes that were never
         imported, bypassing the erase check. Own-landed: a rival
         merging after our setItem conflicts although the import
         landed; if every imported record is in the verified fresh
         chain, the import succeeded and the rival record stands. */
      var importedHashes = Object.create(null);
      (records || []).forEach(function (r) { importedHashes[r.hash] = 1; });
      var attemptedImport = false;
      function ownImportLanded(existing) {
        if (!attemptedImport) return false;
        var present = Object.create(null);
        existing.forEach(function (r) { present[r.hash] = 1; });
        return (records || []).every(function (r) { return !!present[r.hash]; });
      }
      for (var attempt = 0; ; attempt++) {
        var loaded = loadWithRaw();
        var existingVerification =
          window.ApexPredictionLedger.verifyLedger(loaded.records);
        if (!existingVerification.ok) throw new Error(
          "existing ledger fails verification (" +
          existingVerification.errors.join("; ") +
          "); refusing to import over it, nothing was overwritten");
        if (ownImportLanded(loaded.records)) {
          render("Imported and verified " + records.length +
            " locked record(s)." + CONFLICT_NOTE);
          return;
        }
        var missing = loaded.records.filter(function (r) { return !importedHashes[r.hash]; });
        if (missing.length) throw new Error("it would erase " + missing.length +
          " existing locked record(s)" +
          (attempt > 0 ? " (including record(s) another tab locked during the import)" : "") +
          "; imports must contain the full existing chain; nothing was overwritten");
        attemptedImport = true;
        var saved = casSave(KEY, loaded.raw, JSON.stringify(records), "ledger");
        if (saved.ok) {
          render("Imported and verified " + records.length + " locked record(s)." +
            (attempt > 0 ? CONFLICT_NOTE : ""));
          return;
        }
        if (attempt >= MAX_CONFLICT_RETRIES) {
          var finalRecords = load();
          var finalVerification =
            window.ApexPredictionLedger.verifyLedger(finalRecords);
          if (!finalVerification.ok) throw new Error(
            "existing ledger fails verification (" +
            finalVerification.errors.join("; ") +
            "); refusing to import over it, nothing was overwritten");
          if (ownImportLanded(finalRecords)) {
            render("Imported and verified " + records.length +
              " locked record(s)." + CONFLICT_NOTE);
            return;
          }
          throw conflictExhausted("this import was NOT applied", attempt + 1);
        }
      }
    }).catch(function (e) { out.textContent = "Import refused: " + e.message; })
      .finally(function () { importEl.value = ""; });
  });
  /* Void/tie (A2): the citation is never typed or trusted from the
     form — it is auto-filled verbatim from the locked record's
     voidRule/tieRule, and scoring re-checks that the locked rule
     itself authorizes an unscored void/tie. A post-hoc void/tie is
     refused before anything is saved, so the prediction stays
     unresolved (and blocks gates while due), never silently dropped
     or counted toward Brier/gate N. */
  function lockedRule(target, kind) {
    return kind === "void" ? target.voidRule : target.tieRule;
  }
  function refreshRuleCitation() {
    var el = document.getElementById("pl-resolve-rule-citation");
    if (!el) return;
    var outcomeRaw = value("pl-resolve-outcome");
    if (outcomeRaw !== "void" && outcomeRaw !== "tie") { el.value = ""; return; }
    var target = null;
    try {
      var id = value("pl-resolve-id");
      target = load().filter(function (r) { return r.id === id; })[0] || null;
    } catch (e) { target = null; }
    el.value = target ? String(lockedRule(target, outcomeRaw) || "") : "";
  }
  ["pl-resolve-id", "pl-resolve-outcome"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) { el.addEventListener("change", refreshRuleCitation);
      el.addEventListener("input", refreshRuleCitation); }
  });
  var resolveBtn = document.getElementById("pl-resolve");
  if (resolveBtn) resolveBtn.addEventListener("click", function () {
    try {
      /* CAS + bounded retry-merge on the resolutions store: a rival
         tab's resolution for a different prediction is merged under
         ours; a rival resolution for THIS prediction surfaces on the
         retry as an explicit already-recorded refusal and is never
         overwritten. But a rival merging a different resolution
         after our setItem conflicts although ours landed — recognise
         our own attempted resolution (exact JSON equality) before
         the already-recorded refusal, or the retry would falsely
         report ours NOT saved. The ledger itself is only read here
         (the resolution is bound to the locked record hash). */
      var attemptedResolution = null;
      function renderResolved(id, outcomeRaw, resolution, records, resolutions) {
        var check = window.ApexPredictionLedger.scoreResolved(records, resolutions);
        if (outcomeRaw === "void" || outcomeRaw === "tie")
          render((outcomeRaw === "void" ? "Void" : "Tie") + " resolution recorded for " + id +
            " (unscored; excluded from Brier N and gate N). Locked rule cited: \"" +
            resolution.ruleCitation + "\". Locked record unchanged; scored N=" + check.n +
            " · voided=" + check.voidCount + " · tied=" + check.tieCount + "." + CONFLICT_NOTE);
        else
          render("Resolution recorded for " + id + " (outcome " + outcomeRaw +
            "). Locked record unchanged; scored N=" + check.n + "." + CONFLICT_NOTE);
      }
      for (var attempt = 0; ; attempt++) {
        var records = load();
        var id = value("pl-resolve-id");
        var target = records.filter(function (r) { return r.id === id; })[0];
        if (!target) throw new Error("no locked prediction with that ID");
        var outcomeRaw = value("pl-resolve-outcome");
        if (outcomeRaw !== "0" && outcomeRaw !== "1" &&
            outcomeRaw !== "void" && outcomeRaw !== "tie")
          throw new Error("select outcome True (1), False (0), Void or Tie");
        if (!document.getElementById("pl-resolve-executed").checked)
          throw new Error("executed-check confirmation required; unchecked = unresolved");
        var loadedRes = loadResolutionsWithRaw();
        var resolutions = loadedRes.resolutions;
        if (attemptedResolution &&
            sameJson(resolutions[id], attemptedResolution)) {
          renderResolved(id, outcomeRaw, attemptedResolution,
            records, resolutions);
          return;
        }
        if (Object.prototype.hasOwnProperty.call(resolutions, id))
          throw new Error((attempt > 0
            ? "another tab recorded a resolution for " + id + " first; yours " +
              "was NOT saved and theirs was not overwritten — "
            : "") +
            "resolution already recorded for " + id + " (append-only; never overwritten)");
        var resolution = { outcome: outcomeRaw, executedCheck: true,
          recordHash: target.hash, claimId: target.claimId || null,
          resolvedAt: new Date().toISOString(),
          checkSource: value("pl-resolve-source"),
          earlyResolutionEvidence: value("pl-resolve-early") || undefined };
        if (outcomeRaw === "0" || outcomeRaw === "1") {
          resolution.outcome = Number(outcomeRaw);
        } else {
          refreshRuleCitation();
          var rule = String(lockedRule(target, outcomeRaw) || "");
          if (!window.ApexPredictionLedger.ruleAuthorizes(outcomeRaw, rule))
            throw new Error("post-hoc " + outcomeRaw + " refused: locked " +
              outcomeRaw + "Rule does not authorize a " + outcomeRaw +
              " resolution (\"" + rule + "\"). Nothing was saved; " + id +
              " stays unresolved and unscored — resolve it 0/1 under its locked rules.");
          var condition = value("pl-resolve-condition");
          if (condition.length < 20)
            throw new Error(outcomeRaw + " resolution requires rule-condition evidence " +
              "(state how the pre-registered condition occurred, at least 20 characters)");
          resolution.ruleCitation = rule;
          resolution.ruleConditionEvidence = condition;
        }
        resolutions[id] = resolution;
        var check = window.ApexPredictionLedger.scoreResolved(records, resolutions);
        var bad = check.unresolved.filter(function (u) {
          return String(u).split(" ")[0] === id; });
        if (bad.length) throw new Error("resolution refused: " + bad.join("; ") +
          ". Nothing was saved; " + id + " stays unresolved.");
        /* Normalised copy: undefined fields drop out, exactly as
           stored, so sameJson recognises it after a rival merge. */
        attemptedResolution = JSON.parse(JSON.stringify(resolution));
        var saved = casSave(RES_KEY, loadedRes.raw,
          JSON.stringify(resolutions), "resolutions");
        if (saved.ok) {
          var note = attempt > 0 ? CONFLICT_NOTE : "";
          if (outcomeRaw === "void" || outcomeRaw === "tie")
            render((outcomeRaw === "void" ? "Void" : "Tie") + " resolution recorded for " + id +
              " (unscored; excluded from Brier N and gate N). Locked rule cited: \"" +
              resolution.ruleCitation + "\". Locked record unchanged; scored N=" + check.n +
              " · voided=" + check.voidCount + " · tied=" + check.tieCount + "." + note);
          else
            render("Resolution recorded for " + id + " (outcome " + outcomeRaw +
              "). Locked record unchanged; scored N=" + check.n + "." + note);
          return;
        }
        if (attempt >= MAX_CONFLICT_RETRIES) {
          /* Final attempt conflicted: our resolution may still have
             landed under a rival merge after setItem. Verify before
             reporting NOT recorded. */
          var finalResolutions = loadResolutions();
          if (sameJson(finalResolutions[id], attemptedResolution)) {
            renderResolved(id, outcomeRaw, attemptedResolution,
              load(), finalResolutions);
            return;
          }
          throw conflictExhausted("this resolution was NOT recorded", attempt + 1);
        }
      }
    } catch (e) { out.textContent = "Not resolved: " + e.message; }
  });
  render();
})();
