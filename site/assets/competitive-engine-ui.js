(function () {
  "use strict";
  var run = document.getElementById("ce-run");
  if (!run || !window.ApexCompetitiveEngine) return;

  var FIELD_ALIASES = {
    source: "source", publisher: "source", organisation: "source", organization: "source",
    author: "author", title: "title", url: "url", link: "url",
    retrievedat: "retrievedAt", retrieved: "retrievedAt", capturedat: "retrievedAt", accessedat: "retrievedAt",
    publishedat: "publishedAt", locator: "locator", location: "locator", page: "locator",
    quality: "quality", root: "rootId", rootid: "rootId", originid: "rootId",
    derivedfrom: "derivedFrom", syndicatedfrom: "derivedFrom", copiedfrom: "derivedFrom",
    datasetid: "datasetId", wireid: "datasetId", pressreleaseid: "datasetId",
    hash: "passageSha256", sha256: "passageSha256", passagesha256: "passageSha256",
    exact: "exactPassage", exactpassage: "exactPassage"
  };

  function parseLine(line, stance, index) {
    var trimmed = line.trim();
    if (trimmed.charAt(0) === "{") {
      try {
        var parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === "object") {
          if (!parsed.id) parsed.id = stance + "-" + (index + 1);
          if (!parsed.stance) parsed.stance = stance;
          if (!parsed.quality) parsed.quality = "unknown";
          return parsed;
        }
      } catch (e) { /* fall through: treat as a plain passage */ }
    }
    var parts = trimmed.split(/\s*\|\|\s*/);
    var record = {
      id: stance + "-" + (index + 1),
      passage: parts[0],
      stance: stance,
      quality: "unknown"
    };
    var recognized = 0;
    parts.slice(1).forEach(function (part) {
      var match = part.match(/^([A-Za-z][A-Za-z0-9_-]*)\s*=\s*(.+)$/);
      if (!match) return;
      var field = FIELD_ALIASES[match[1].toLowerCase().replace(/[-_]/g, "")];
      if (!field) return;
      recognized++;
      var value = match[2].trim();
      record[field] = field === "exactPassage" ? /^(true|yes|1)$/i.test(value) : value;
    });
    /* A passage containing "||" but no provenance fields stays intact. */
    if (!recognized) record.passage = trimmed;
    return record;
  }

  function lines(id, stance) {
    var el = document.getElementById(id);
    if (!el) return [];
    return el.value.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean)
      .map(function (line, i) { return parseLine(line, stance, i); });
  }

  /* Milestone A3: wire the A1 CE assessment store into this panel.
     Analyse saves an append-only, hash-chained entry keyed by the
     shared claim ID; the history element shows what is stored. A
     corrupt store is reported as corrupt — quarantined only when
     that write actually succeeded, otherwise the quarantine failure
     is stated plainly; bytes left untouched either way, never shown
     as empty and never silently replaced. A failed save never hides
     the analysis itself. */

  /* Claim and error text are untrusted and the history element is
     line-oriented: collapse control characters and newlines so
     embedded text cannot spoof extra history lines. */
  function oneLine(text) {
    return String(text == null ? "" : text)
      .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ");
  }

  function storeErrorNote(prefix, e) {
    if (e && e.code === "CE_STORE_CORRUPT") {
      return prefix + " — stored assessment history is CORRUPT and " +
        (e.quarantineKey
          ? "was quarantined at " + oneLine(e.quarantineKey)
          : "could NOT be quarantined (the quarantine write failed)") +
        "; the stored bytes were left untouched and will not be silently overwritten. (" +
        oneLine(e.message) + ")";
    }
    if (e && e.code === "CE_STORE_CONFLICT") {
      return prefix + " — another tab kept saving first (concurrent-write " +
        "conflict); this assessment was NOT saved and the other tab's " +
        "entries were not overwritten. Run Analyze again to append after " +
        "them. (" + oneLine(e.message) + ")";
    }
    return prefix + " — " + oneLine(e && e.message ? e.message : String(e));
  }

  function renderHistory(focusClaimId) {
    var el = document.getElementById("ce-history");
    if (!el) return;
    if (!window.ApexCeAssessmentStore) {
      el.textContent = "Assessment history unavailable: ce-assessment-store.js is not " +
        "loaded, so assessments are NOT being saved in this browser.";
      return;
    }
    try {
      var claims = window.ApexCeAssessmentStore.listClaims(localStorage);
      if (!claims.length) {
        el.textContent = "No saved CE assessments in this browser yet. " +
          "Run Analyze claim to save the first append-only entry.";
        return;
      }
      var total = claims.reduce(function (sum, c) { return sum + c.assessments; }, 0);
      var out = ["Saved CE assessments in this browser: " + total +
        (total === 1 ? " entry" : " entries") + " across " + claims.length +
        (claims.length === 1 ? " claim" : " claims") +
        ", append-only (prior entries are never overwritten)."];
      claims.forEach(function (c) {
        var flatClaim = oneLine(c.claim);
        var claimText = flatClaim.length > 160 ? flatClaim.slice(0, 157) + "…" : flatClaim;
        out.push("- " + c.claimId +
          (c.legacyClaimId ? " [legacy claim-id v1 — decimals/symbols " +
            "were collapsed when minted, e.g. 5.5% = 55%; preserved " +
            "as stored, new saves use the current ID separately]" : "") +
          " · " + c.assessments +
          (c.assessments === 1 ? " assessment" : " assessments") +
          " · latest " + c.latestState + " at " + c.latestSavedAt + " · " + claimText);
      });
      if (focusClaimId) {
        var history = window.ApexCeAssessmentStore.historyFor(localStorage, focusClaimId);
        if (history.length) {
          out.push("History for this claim (" + focusClaimId + "):");
          history.forEach(function (entry) {
            out.push("- #" + entry.seq + " " + entry.savedAt + " · " +
              entry.assessment.state +
              (entry.assessment.abstain ? " (abstain)" : "") +
              " · evidence balance " +
              Math.round(entry.assessment.probability * 100) +
              "% (uncalibrated) · hash " + entry.hash.slice(0, 12) + "…");
          });
        }
      }
      el.textContent = out.join("\n");
    } catch (e) {
      el.textContent = storeErrorNote("Assessment history unavailable", e);
    }
  }

  function saveAssessment(claim, evidence, assessment, assessedAt) {
    if (!window.ApexCeAssessmentStore) {
      return { claimId: null, note: "Assessment store: NOT SAVED — " +
        "ce-assessment-store.js is not loaded, so this assessment is not persisted." };
    }
    try {
      /* Same timestamp as assess() above: the store recomputes the
         assessment from the raw evidence and refuses a mismatch, so
         the recomputation must see the identical "now". */
      var conflicts = 0;
      var entry = window.ApexCeAssessmentStore.saveAssessment(localStorage,
        { claim: claim, evidence: evidence, assessment: assessment },
        { now: assessedAt, onConflict: function () { conflicts++; } });
      return { claimId: entry.claimId, note: "Assessment store: saved append-only entry #" +
        entry.seq + " for " + entry.claimId + " at " + entry.savedAt +
        " (hash " + entry.hash.slice(0, 12) + "…). " +
        (conflicts
          ? "Another tab saved first; this entry was reloaded and appended " +
            "after theirs — no entry was overwritten. "
          : "") +
        "Prior entries are never overwritten; nothing is published." };
    } catch (e) {
      return { claimId: null, note: storeErrorNote("Assessment store: NOT SAVED", e) };
    }
  }

  /* Show any history already stored in this browser (or its honest
     corrupt/unavailable state) before the first analysis runs. */
  renderHistory(null);

  run.addEventListener("click", function () {
    var claimEl = document.getElementById("ce-claim");
    var out = document.getElementById("ce-output");
    var claim = claimEl ? claimEl.value.trim() : "";
    if (!claim) { out.textContent = "Enter a claim first."; return; }

    var evidence = lines("ce-support", "supporting").concat(lines("ce-contra", "contradicting"));
    var assessedAt = new Date().toISOString();
    var a = window.ApexCompetitiveEngine.assess({ claim: claim, evidence: evidence },
      { now: assessedAt });
    var saved = saveAssessment(claim, evidence, a, assessedAt);
    var shownWarnings = a.warnings.slice(0, 14);
    if (a.warnings.length > shownWarnings.length) {
      shownWarnings.push("…and " + (a.warnings.length - shownWarnings.length) + " more provenance/independence warnings");
    }
    var groupLines = a.evidenceGroups.map(function (g) {
      return "- " + g.groupId + " [" + g.stance + (g.counted ? ", counted" : ", not counted") + "] " +
        g.memberIds.join(", ") +
        (g.collapseReasons.length ? " — collapsed: " + g.collapseReasons.join("; ") : "");
    });

    var unknownsNote = "Unknowns register: not loaded";
    if (window.ApexUnknownsRegister) {
      try {
        var adapter = window.ApexUnknownsRegister.storageAdapter(localStorage);
        var result = window.ApexUnknownsRegister.fromAssessment(a, adapter.load(), { owner: "owner" });
        /* A12: save() CAS-merges against another tab's unknowns and
           returns the register actually stored; summary/list show
           that, not the pre-merge local copy. */
        var unknownsConflicts = 0;
        var savedRegister = adapter.save(result.register,
          { onConflict: function () { unknownsConflicts++; } });
        var summary = window.ApexUnknownsRegister.summarize(savedRegister);
        /* Deduplicated cross-tab duplicates were not added by this
           save; count only added entries present exactly as opened. */
        var actuallyAdded = result.added.filter(function (added) {
          return savedRegister.some(function (e) {
            return e.id === added.id && e.openedAt === added.openedAt &&
              e.unknown === added.unknown;
          });
        }).length;
        unknownsNote = "Unknowns register: +" + actuallyAdded + " new · open " +
          summary.open + " · investigating " + summary.investigating + " · resolved " + summary.resolved +
          (unknownsConflicts
            ? " · another tab wrote first; merged after it — no unknown was overwritten"
            : "");
        var list = document.getElementById("unknowns-output");
        if (list) list.textContent = savedRegister.filter(function (e) { return e.status !== "resolved"; })
          .slice(-12).map(function (e) { return "- [" + e.status + "] " + e.unknown + " (owner: " + e.owner + ")"; })
          .join("\n") || "No open unknowns.";
      } catch (e) { unknownsNote = "Unknowns register error: " + e.message; }
    }
    out.textContent = [
      "State: " + a.state + (a.abstain ? " (abstain — do not treat as settled: " + a.abstainReasons.join("; ") + ")" : ""),
      (a.abstain ? "Evidence balance (uncalibrated, abstaining — no headline probability): "
        : "Evidence balance (uncalibrated): ") + Math.round(a.probability * 100) + "%  interval " +
        Math.round(a.interval[0] * 100) + "–" + Math.round(a.interval[1] * 100) + "%",
      "Independent roots counted: " + a.independentRoots + " · evidence groups: " + a.totalGroups +
        " · raw evidence: " + a.rawEvidence + " · copies collapsed: " + a.copiesCollapsed +
        " · quarantined: " + a.quarantinedEvidence,
      "Independence confidence: " + Math.round(a.independenceConfidence * 100) + "%" +
        (a.independence.dependentPairs.length ? " · possible dependence between " + a.independence.dependentPairs.length + " root pair(s)" : ""),
      "Provenance: average completeness " + Math.round(a.provenance.averageCompleteness) + "/100 · complete " +
        a.provenance.complete + " · incomplete " + a.provenance.incomplete + " · invalid " + a.provenance.invalid +
        " · passage hashes verified " + a.provenance.hashVerified,
      "Stance/passage contradictions: " + a.stanceConflictCount + " · conflicted roots: " + a.conflictedRoots,
      "Specificity: " + a.classification.specificity + "/100 · falsifiability: " + a.classification.falsifiability + "/100",
      "Atoms: " + a.classification.atoms.map(function (x) { return x.text; }).join(" | "),
      "Atom coverage: " + a.atomCoverage.map(function (x) {
        return x.atomId + "=" + (x.covered ? "covered" : "UNCOVERED"); }).join(", "),
      unknownsNote,
      saved.note,
      "Reconciliation: this evidence probability is not the frozen 2–98 grader score; the grader uses entered checks and a subject prior, this panel aggregates supplied passages and independence roots. Neither overrides the other.",
      "Evidence roots:",
      groupLines.length ? groupLines.join("\n") : "- none counted",
      "Warnings:",
      shownWarnings.length ? shownWarnings.map(function (w) { return "- " + w; }).join("\n") : "- none",
      "Missing: " + (a.missingEvidence.join("; ") || "none identified"),
      "Provenance format (one passage per line): exact passage || source=Name || url=https://… || retrievedAt=2026-12-26T12:00:00Z || locator=paragraph 3 || quality=primary || exact=true",
      "Next checks:",
      a.nextChecks.map(function (x) { return "- " + x.role + ": " + x.question; }).join("\n")
    ].join("\n");
    /* Refresh history after every analysis: on success this shows the
       new entry in context; on a corrupt store it re-states the
       corrupt state (quarantined, or quarantine failed) instead of
       a stale or empty history. */
    renderHistory(saved.claimId);
  });

  var bench = document.getElementById("ce-benchmark");
  if (bench) bench.addEventListener("click", function () {
    var r = window.ApexCompetitiveEngine.benchmark(window.ApexCompetitiveEngine.syntheticCases());
    document.getElementById("ce-output").textContent =
      "Synthetic mechanism benchmark (not real-world accuracy): n=" + r.n +
      ", accuracy=" + r.engine.accuracy + ", Brier=" + r.engine.brier +
      ", AUC=" + r.engine.auc + ", coverage=" + r.engine.coverage +
      "; fixed accuracy=" + r.fixedBaseRate.accuracy + ", Brier=" + r.fixedBaseRate.brier +
      "; sham accuracy=" + r.sham.accuracy + ", Brier=" + r.sham.brier + ". " + r.interpretation +
      " Synthetic benchmark results are not saved to assessment history.";
  });
})();

(function () {
  "use strict";
  var resolveBtn = document.getElementById("unknowns-resolve");
  var exportBtn = document.getElementById("unknowns-export");
  if (!window.ApexUnknownsRegister || (!resolveBtn && !exportBtn)) return;
  var adapter = window.ApexUnknownsRegister.storageAdapter(localStorage);
  function render(register, message) {
    var list = document.getElementById("unknowns-output");
    if (!list) return;
    if (!register) { list.textContent = message || ""; return; }
    var open = register.filter(function (e) { return e.status !== "resolved"; });
    list.textContent = (message ? message + "\n" : "") + (open.slice(-12).map(function (e) {
      return "- [" + e.status + "] " + e.unknown + " (owner: " + e.owner + ")";
    }).join("\n") || "No open unknowns.");
  }
  if (resolveBtn) resolveBtn.addEventListener("click", function () {
    try {
      var register = adapter.load();
      var oldest = register.filter(function (e) { return e.status === "open" || e.status === "investigating"; })[0];
      if (!oldest) { render(register, "No open unknown to resolve."); return; }
      var evidence = document.getElementById("unknowns-evidence").value.trim();
      var next = window.ApexUnknownsRegister.transition(register, oldest.id, "resolved", { evidence: evidence });
      /* A12: CAS-merge save; render the register actually stored. A
         same-unknown rival change refuses explicitly (caught below)
         with the rival resolution standing. */
      var conflicts = 0;
      var saved = adapter.save(next,
        { onConflict: function () { conflicts++; } });
      render(saved, "Resolved: " + oldest.unknown +
        (conflicts
          ? " (another tab wrote first; merged after it — no unknown was overwritten)"
          : ""));
    } catch (e) {
      /* The register itself may be corrupt/unreadable: never let the
         error path throw or render a false empty register. */
      try { render(adapter.load(), "Not resolved: " + e.message); }
      catch (loadErr) {
        render(null, "Not resolved: " + e.message +
          " Register unavailable: " + loadErr.message);
      }
    }
  });
  if (exportBtn) exportBtn.addEventListener("click", function () {
    var blob = new Blob([adapter.exportJson(adapter.load())], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "apexvoidx-unknowns-register.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
})();
