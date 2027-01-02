(function () {
  "use strict";
  var run = document.getElementById("ce-run");
  if (!run || !window.ApexCompetitiveEngine) return;

  function recordUnknownsOperation(operation, status, recordCount, changedCount) {
    try {
      if (!window.dispatchEvent || !window.CustomEvent) return;
      window.dispatchEvent(new window.CustomEvent(
        "apexvoidx-specialist-operation-recorded", { detail: {
          origin: "native-core", specialist: "unknowns-register",
          operation: operation, status: status,
          recordCount: Number.isSafeInteger(recordCount) ? Math.min(50000, Math.max(0, recordCount)) : 0,
          changedCount: Number.isSafeInteger(changedCount) ? Math.min(50000, Math.max(0, changedCount)) : 0
        } }));
    } catch (_) { /* Specialist operation remains authoritative. */ }
  }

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

  run.addEventListener("click", function () {
    var claimEl = document.getElementById("ce-claim");
    var out = document.getElementById("ce-output");
    var claim = claimEl ? claimEl.value.trim() : "";
    if (!claim) { out.textContent = "Enter a claim first."; return; }

    var evidence = lines("ce-support", "supporting").concat(lines("ce-contra", "contradicting"));
    var a = window.ApexCompetitiveEngine.assess({ claim: claim, evidence: evidence });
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
        adapter.save(result.register);
        recordUnknownsOperation("assess", "success",
          result.register.length, result.added.length);
        var summary = window.ApexUnknownsRegister.summarize(result.register);
        unknownsNote = "Unknowns register: +" + result.added.length + " new · open " +
          summary.open + " · investigating " + summary.investigating + " · resolved " + summary.resolved;
        var list = document.getElementById("unknowns-output");
        if (list) list.textContent = result.register.filter(function (e) { return e.status !== "resolved"; })
          .slice(-12).map(function (e) { return "- [" + e.status + "] " + e.unknown + " (owner: " + e.owner + ")"; })
          .join("\n") || "No open unknowns.";
      } catch (e) {
        recordUnknownsOperation("assess", "failure", 0, 0);
        unknownsNote = "Unknowns register error: " + e.message;
      }
    }
    out.textContent = [
      "State: " + a.state + (a.abstain ? " (abstain — do not treat as settled: " + a.abstainReasons.join("; ") + ")" : ""),
      "Evidence probability: " + Math.round(a.probability * 100) + "%  interval " +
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
  });

  var bench = document.getElementById("ce-benchmark");
  if (bench) bench.addEventListener("click", function () {
    var r = window.ApexCompetitiveEngine.benchmark(window.ApexCompetitiveEngine.syntheticCases());
    document.getElementById("ce-output").textContent =
      "Synthetic mechanism benchmark (not real-world accuracy): n=" + r.n +
      ", accuracy=" + r.engine.accuracy + ", Brier=" + r.engine.brier +
      ", AUC=" + r.engine.auc + ", coverage=" + r.engine.coverage +
      "; fixed accuracy=" + r.fixedBaseRate.accuracy + ", Brier=" + r.fixedBaseRate.brier +
      "; sham accuracy=" + r.sham.accuracy + ", Brier=" + r.sham.brier + ". " + r.interpretation;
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
      adapter.save(next);
      recordUnknownsOperation("resolve", "success", next.length, 1);
      render(next, "Resolved: " + oldest.unknown);
    } catch (e) {
      recordUnknownsOperation("resolve", "failure", 0, 0);
      render(adapter.load(), "Not resolved: " + e.message);
    }
  });
  if (exportBtn) exportBtn.addEventListener("click", function () {
    try {
      var register = adapter.load();
      var blob = new Blob([adapter.exportJson(register)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "apexvoidx-unknowns-register.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      recordUnknownsOperation("export", "success", register.length, 0);
    } catch (_) {
      recordUnknownsOperation("export", "failure", 0, 0);
    }
  });
})();
