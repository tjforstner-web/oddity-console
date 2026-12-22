(function () {
  "use strict";

  var CATEGORIES = {
    signals: "Signals",
    narratives: "Narratives",
    watchlist: "Watchlist"
  };
  var STORAGE_KEY = "oddity-intelligence-signals-v1";
  var activeCategory = "signals";
  var publishedSignals = [];
  var localSignals = [];
  var results = document.getElementById("published-results");
  var drafts = document.getElementById("draft-results");
  var status = document.getElementById("intelligence-status");
  var count = document.getElementById("signal-count");
  var publishedCount = document.getElementById("published-count");
  var draftCount = document.getElementById("draft-count");
  var title = document.getElementById("category-title");
  var storageNote = document.getElementById("signal-storage-note");
  var form = document.getElementById("signal-form");
  var tabs = Array.from(document.querySelectorAll("[data-category]"));

  function validScore(value, min, max) {
    return value === undefined || value === null ||
      (Number.isInteger(value) && value >= min && value <= max);
  }

  function isValidSignal(signal) {
    return signal && typeof signal === "object" &&
      typeof signal.id === "string" && signal.id.length > 0 &&
      typeof signal.date === "string" && !Number.isNaN(Date.parse(signal.date)) &&
      typeof signal.category === "string" && Object.prototype.hasOwnProperty.call(CATEGORIES, signal.category) &&
      typeof signal.topic === "string" && signal.topic.trim().length > 0 &&
      typeof signal.observation === "string" && signal.observation.trim().length > 0 &&
      validScore(signal.signalStrength, 0, 100) && validScore(signal.evidenceGrade, 2, 98) &&
      (signal.signalStrength != null || signal.evidenceGrade != null) &&
      typeof signal.status === "string" && signal.status.length > 0 &&
      typeof signal.verdict === "string" && signal.verdict.length > 0 &&
      (signal.sourceUrl === undefined || signal.sourceUrl === "" || isHttpUrl(signal.sourceUrl)) &&
      (signal.tags === undefined || (Array.isArray(signal.tags) && signal.tags.every(function (tag) { return typeof tag === "string"; })));
    /* `published`/`approval` shape is NOT a validity gate: any
       non-true/absent value normalizes fail-closed to Draft below
       instead of rejecting the whole collection. */
  }

  /* Owner approval record required for a local promotion. A record
     from the published data file (trusted source, committed by the
     owner) needs no separate record; a local/imported record can
     render Published only with explicit published:true AND this
     record. Import strips both. */
  function validApproval(approval) {
    return approval && typeof approval === "object" &&
      approval.actor === "owner-local" &&
      approval.action === "promote-local" &&
      typeof approval.at === "string" && !Number.isNaN(Date.parse(approval.at)) &&
      typeof approval.priorStatus === "string" && approval.priorStatus.length > 0;
  }

  function isHttpUrl(value) {
    if (typeof value !== "string" || !value) return false;
    try {
      var url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch (error) {
      return false;
    }
  }

  function normalizeSignal(signal, imported, trustedPublishedSource) {
    /* Fail-closed publication (OIC 2026-12-22, auditor C §8):
       DS-09 imported records can never arrive published; otherwise
       ONLY explicit boolean true counts, and only from the published
       data file (trustedPublishedSource) or with a valid owner
       approval record from a local promotion. Absent/null/"true"/
       false all render Draft — never auto-publish on a missing field. */
    var approval = !imported && validApproval(signal.approval) ? {
      actor: signal.approval.actor, action: signal.approval.action,
      at: signal.approval.at, priorStatus: signal.approval.priorStatus,
      scope: typeof signal.approval.scope === "string" ? signal.approval.scope : ""
    } : null;
    var published = !imported && signal.published === true &&
      (trustedPublishedSource === true || approval !== null);
    return {
      id: signal.id,
      date: signal.date,
      category: signal.category,
      topic: signal.topic.trim(),
      observation: signal.observation.trim(),
      sourceUrl: signal.sourceUrl || "",
      signalStrength: signal.signalStrength == null ? null : signal.signalStrength,
      evidenceGrade: signal.evidenceGrade == null ? null : signal.evidenceGrade,
      status: published
        ? (signal.status && signal.status !== "Draft" ? signal.status : "Published")
        : (signal.status && signal.status !== "Published" ? signal.status : "Draft"),
      published: published,
      approval: published ? approval : null,
      verdict: signal.verdict || "Pending review.",
      tags: Array.isArray(signal.tags) ? signal.tags : []
    };
  }

  function textElement(tag, className, value) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = value;
    return element;
  }

  function allSignals() {
    var byId = new Map();
    publishedSignals.concat(localSignals).forEach(function (signal) {
      byId.set(signal.id, signal);
    });
    return Array.from(byId.values());
  }

  function makeCard(signal) {
    var card = document.createElement("article");
    card.className = "signal-card";

    var meta = document.createElement("div");
    meta.className = "signal-meta";
    meta.append(
      textElement("span", "signal-badge", signal.published ? "Published" : "Draft"),
      textElement("span", "signal-category-badge", CATEGORIES[signal.category]),
      textElement("time", "", new Date(signal.date).toLocaleDateString())
    );
    meta.lastElementChild.dateTime = signal.date;

    var heading = textElement("h3", "", signal.topic);
    var observation = textElement("p", "signal-observation", signal.observation);

    var strength = document.createElement("div");
    strength.className = "signal-strength";
    function scoreRow(label, value, aria) {
      var row = document.createElement("div");
      row.className = "signal-score-row";
      row.appendChild(textElement("span", "", label));
      var progress = document.createElement("progress");
      progress.max = 100;
      progress.value = value;
      progress.setAttribute("aria-label", aria + " for " + signal.topic);
      row.append(progress, textElement("strong", "", value + "/100"));
      return row;
    }
    if (signal.evidenceGrade != null) {
      strength.appendChild(scoreRow("Evidence grade", signal.evidenceGrade,
        "Evidence grade (probability the claim holds)"));
    }
    if (signal.signalStrength != null) {
      strength.appendChild(scoreRow("Signal strength (editorial)", signal.signalStrength,
        "Editorial signal strength (attention rating, not a probability)"));
    }

    var footer = document.createElement("div");
    footer.className = "signal-card-footer";
    var tags = document.createElement("div");
    tags.className = "signal-tags";
    signal.tags.forEach(function (tag) {
      tags.appendChild(textElement("span", "signal-tag", tag));
    });
    footer.appendChild(tags);

    if (signal.sourceUrl) {
      var source = document.createElement("a");
      source.href = signal.sourceUrl;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      source.textContent = "Open source for “" + signal.topic + "”";
      source.setAttribute("aria-label", "Open source for " + signal.topic + " (opens in a new tab)");
      footer.appendChild(source);
    }

    card.append(meta, heading, observation, strength, footer);
    if (!signal.published) {
      var promote = document.createElement("button");
      promote.type = "button";
      promote.className = "button button-secondary signal-promote";
      promote.textContent = "Promote to Published (owner approval, local only)";
      promote.addEventListener("click", function () { promoteSignal(signal.id); });
      card.appendChild(promote);
    }
    return card;
  }

  function appendCards(container, items, emptyText) {
    container.textContent = "";
    if (!items.length) {
      container.appendChild(textElement("p", "signal-empty", emptyText));
      return;
    }
    items.forEach(function (signal) { container.appendChild(makeCard(signal)); });
  }

  function render() {
    var filtered = allSignals()
      .filter(function (signal) { return signal.category === activeCategory; })
      .sort(function (a, b) { return Date.parse(b.date) - Date.parse(a.date); });
    var published = filtered.filter(function (signal) { return signal.published; });
    var draft = filtered.filter(function (signal) { return !signal.published; });
    title.textContent = CATEGORIES[activeCategory];
    count.textContent = filtered.length + (filtered.length === 1 ? " item" : " items");
    publishedCount.textContent = String(published.length);
    draftCount.textContent = String(draft.length);
    tabs.forEach(function (tab) {
      var selected = tab.dataset.category === activeCategory;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-pressed", selected ? "true" : "false");
    });
    appendCards(results, published, "No published signals in this category.");
    appendCards(drafts, draft, "No draft signals in this category.");
  }

  function showError(message) {
    status.textContent = "Intelligence data could not be loaded: " + message;
  }

  function persistLocal(nextSignals) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSignals));
      localSignals = nextSignals;
      render();
      return true;
    } catch (error) {
      storageNote.textContent = "Could not save signals in this browser: " + error.message;
      return false;
    }
  }

  function promoteSignal(id) {
    var target = allSignals().find(function (signal) { return signal.id === id; });
    if (!target || target.published) return;
    /* Owner approval gate: promotion requires an explicit owner
       confirmation and writes an approval record (actor/at/prior
       status/scope). It is local-browser only; making it public
       still requires the owner to update the published data file. */
    if (!window.confirm("Owner approval: promote “" + target.topic +
        "” to Published in THIS browser only? This does not publish "
        + "anything publicly; that still requires you to export JSON "
        + "and update the published data file yourself.")) {
      storageNote.textContent = "Promotion cancelled — no owner approval given, record stays Draft.";
      return;
    }
    var approval = { actor: "owner-local", action: "promote-local",
      at: new Date().toISOString(), priorStatus: target.status || "Draft",
      scope: "local-browser-only; public requires owner data-file update" };
    var promoted = Object.assign({}, target,
      { published: true, status: "Published", approval: approval });
    var replaced = false;
    var nextSignals = localSignals.map(function (signal) {
      if (signal.id !== id) return signal;
      replaced = true;
      return promoted;
    });
    if (!replaced) nextSignals = [promoted].concat(nextSignals);
    if (persistLocal(nextSignals)) {
      storageNote.textContent = "Promoted locally with owner approval record (" +
        approval.at + "). Export JSON and update the published data file to make it public.";
    }
  }

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  function saveDraft(event) {
    event.preventDefault();
    var formData = new FormData(form);
    var sourceUrl = String(formData.get("sourceUrl") || "").trim();
    var strengthRaw = String(formData.get("signalStrength") || "").trim();
    var gradeRaw = String(formData.get("evidenceGrade") || "").trim();
    var strength = strengthRaw === "" ? null : Number(strengthRaw);
    var grade = gradeRaw === "" ? null : Number(gradeRaw);
    if (!isHttpUrl(sourceUrl)) {
      storageNote.textContent = "Enter a valid http or https source URL.";
      return;
    }
    if (strength !== null && (!Number.isInteger(strength) || strength < 0 || strength > 100)) {
      storageNote.textContent = "Signal strength must be a whole number from 0 to 100, or blank.";
      document.getElementById("signal-strength").focus();
      return;
    }
    if (grade !== null && (!Number.isInteger(grade) || grade < 2 || grade > 98)) {
      storageNote.textContent = "Evidence grade must be a whole number from 2 to 98, or blank.";
      document.getElementById("signal-evidence-grade").focus();
      return;
    }
    if (strength === null && grade === null) {
      storageNote.textContent = "Give the draft a signal strength, an evidence grade, or both.";
      document.getElementById("signal-strength").focus();
      return;
    }
    var tags = String(formData.get("tags") || "").split(",").map(function (tag) { return tag.trim(); }).filter(Boolean);
    var entry = {
      id: makeId(),
      date: new Date().toISOString().slice(0, 10),
      category: String(formData.get("category")),
      topic: String(formData.get("topic")).trim(),
      observation: String(formData.get("observation")).trim(),
      sourceUrl: sourceUrl,
      signalStrength: strength,
      evidenceGrade: grade,
      status: "Draft",
      published: false,
      verdict: "Pending review.",
      tags: Array.from(new Set(tags))
    };
    if (!isValidSignal(entry)) {
      storageNote.textContent = "Check the topic, observation, source URL, and signal strength.";
      return;
    }
    if (persistLocal([entry].concat(localSignals))) {
      form.reset();
      document.getElementById("signal-strength").value = "50";
      storageNote.textContent = "Draft saved in this browser. Export JSON to keep or publish it elsewhere.";
    }
  }

  function exportSignals() {
    /* allSignals() is already normalized (published only if trusted
       data-file true or owner-approved), so export preserves that
       exact state incl. approval records; re-import still forces Draft. */
    var payload = { schemaVersion: 2, signals: allSignals().map(function (signal) { return normalizeSignal(signal, false, true); }) };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var objectUrl = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = objectUrl;
    link.download = "intelligence-signals.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);
    storageNote.textContent = "Exported the current collection. Review it before replacing the published JSON file.";
  }

  async function importSignals(file) {
    var payload;
    try {
      payload = JSON.parse(await file.text());
    } catch (error) {
      throw new Error("Selected file is not valid JSON.");
    }
    if (!payload || (payload.schemaVersion !== 1 && payload.schemaVersion !== 2) ||
        !Array.isArray(payload.signals) || !payload.signals.every(isValidSignal)) {
      throw new Error("Expected an Oddity Intelligence JSON file (schema v1 or v2) with valid signals.");
    }
    var existing = new Map(allSignals().map(function (signal) { return [signal.id, signal]; }));
    payload.signals.forEach(function (raw) {
      var signal = normalizeSignal(raw, true);
      var prior = existing.get(signal.id);
      if (prior && prior.published) return; // DS-09: import never shadows/overwrites a published record
      existing.set(signal.id, signal);
    });
    var merged = Array.from(existing.values());
    if (new Set(merged.map(function (signal) { return signal.id; })).size !== merged.length) {
      throw new Error("Signal IDs must be unique.");
    }
    if (persistLocal(merged)) storageNote.textContent = "Imported and merged " + payload.signals.length + " signal(s) into this browser.";
  }

  function bindFileControls() {
    document.getElementById("signals-export-button").addEventListener("click", exportSignals);
    var importButton = document.getElementById("signals-import-button");
    var importFile = document.getElementById("signals-import-file");
    importButton.addEventListener("click", function () { importFile.click(); });
    importFile.addEventListener("change", async function () {
      var file = importFile.files && importFile.files[0];
      if (!file) return;
      try {
        await importSignals(file);
      } catch (error) {
        storageNote.textContent = error.message;
      } finally {
        importFile.value = "";
      }
    });
  }

  async function loadSignals() {
    try {
      var response = await fetch("../data/intelligence-signals.json", { cache: "no-cache" });
      if (!response.ok) throw new Error("HTTP " + response.status);
      var payload = await response.json();
      if (!payload || (payload.schemaVersion !== 1 && payload.schemaVersion !== 2) ||
          !Array.isArray(payload.signals) ||
          !payload.signals.every(isValidSignal)) {
        throw new Error("data file does not match the supported signal schema");
      }
      var ids = payload.signals.map(function (signal) { return signal.id; });
      if (new Set(ids).size !== ids.length) throw new Error("signal IDs must be unique");
      /* The published data file is the trusted source: only its
         explicit published:true renders Published. */
      publishedSignals = payload.signals.map(function (signal) { return normalizeSignal(signal, false, true); });
      try {
        var stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          var parsed = JSON.parse(stored);
          if (!Array.isArray(parsed) || !parsed.every(isValidSignal)) throw new Error("saved collection has an invalid shape");
          localSignals = parsed.map(function (signal) { return normalizeSignal(signal); });
        }
      } catch (error) {
        storageNote.textContent = "Saved local signals could not be read: " + error.message;
      }
      status.textContent = "";
      render();
    } catch (error) {
      showError(error.message || "unknown error");
    }
  }


  function renderVault() {
    var container = document.getElementById("vault-results");
    var countEl = document.getElementById("vault-count");
    var calEl = document.getElementById("vault-calibration");
    if (!container || !window.OddityLearning) return;
    var entries = window.OddityLearning.vault();
    var cal = window.OddityLearning.calibration();
    countEl.textContent = entries.length + (entries.length === 1 ? " verdict" : " verdicts")
      + (window.OddityLearning.vaultCapacity && window.OddityLearning.vaultCapacity().warning
        ? " — at/over 450: export a verified backup; nothing will be silently deleted at 500"
        : "");
    calEl.textContent = cal.resolved
      ? "Calibration: " + cal.resolved + " resolved · Brier " + cal.brier +
        " (0.25 = coin flip, lower is better) · learned weights active on " +
        Object.keys(cal.weights).filter(function (k) { return Math.abs(cal.weights[k]) >= 0.1; }).length + " checks."
      : "Calibration: no resolved verdicts yet. Mark outcomes below and the engine starts learning.";
    try {
      if (window.ApexACI) {
        var aciStore2 = window.ApexACI.createStore(localStorage); aciStore2.load();
        var aciSum = window.ApexACI.summarise(aciStore2.state);
        calEl.textContent += " ACI: " + aciSum.investigations + " investigation(s) retained, "
          + aciSum.outcomes + " outcome(s) (" + aciSum.labelledOutcomes + " labelled), "
          + aciSum.lessons + " support-verified structural lesson(s) "
          + "(>=3 errors, >=50% net after dilution; not held-out verified; "
          + aciSum.lessonCandidates + " candidate), strategies "
          + JSON.stringify(aciSum.strategies)
          + ". Scanner unknowns disclosed: it records no "
          + "counter-source attempt, evidence stance, or raw-vs-independent "
          + "split, so contested/raw/independent are null (unknown), stance "
          + "unknown, counter absent-unrecorded — never fabricated as "
          + "uncontested or independently confirmed; "
          + "production generalisation is scoped to tier/corroboration/"
          + "extraordinariness/flags/form.";
      }
    } catch (error) { /* summary is advisory */ }
    container.textContent = "";
    if (!entries.length) {
      container.appendChild(textElement("p", "signal-empty",
        "No verdicts filed yet. Grade a claim in the Scanner and it lands here."));
      renderOic(entries, cal);
      return;
    }
    entries.slice(0, 30).forEach(function (entry) {
      var card = document.createElement("article");
      card.className = "signal-card";
      var meta = document.createElement("div");
      meta.className = "signal-meta";
      meta.append(
        textElement("span", "signal-badge", entry.score + "/100 · " + entry.band),
        textElement("span", "signal-category-badge", entry.subject || "other"),
        textElement("span", "signal-category-badge",
          entry.outcome === true ? "Outcome: held" :
          entry.outcome === false ? "Outcome: failed" : "Unresolved")
      );
      card.appendChild(meta);
      card.appendChild(textElement("p", "signal-observation", entry.claim));
      var checks = (entry.checks || []).map(function (c) {
        return c.label + " (" + (c.base ? "" : c.points >= 0 ? "+" : "") + c.points + ")";
      }).join(" · ");
      card.appendChild(textElement("p", "signal-observation", checks));
      /* Decision trace (HODE): policy versions, evidence hashes,
         counter-evidence status — or its visible absence on legacy
         entries filed before traces existed. */
      if (entry.decision) {
        var d = entry.decision;
        card.appendChild(textElement("p", "signal-observation",
          "Decision trace " + d.id + " · filed " + (d.filedAt || "unknown")
          + " · policy grader " + (d.policyVersions.grader || "unrecorded")
          + " / ACI " + (d.policyVersions.aci || "unrecorded")
          + " / HODE " + d.policyVersions.hode
          + " · evidence " + d.evidence.map(function (e) {
              return e.id + " sha256:" + e.sha256.slice(0, 12) + "…"; }).join(", ")
          + " · counter-evidence: " + d.counterEvidenceStatus
          + " · trace sha256:" + String(d.traceSha256 || "").slice(0, 12) + "…"));
      } else {
        card.appendChild(textElement("p", "signal-observation",
          "Decision trace: none — filed before traces existed; evidence and policy version unrecorded (not backfilled)."));
      }
      var actions = document.createElement("div");
      actions.className = "signal-tags";
      [["Held true", true], ["Failed", false], ["Reset", null]].forEach(function (pair) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "button button-secondary signal-promote";
        btn.textContent = pair[0];
        btn.addEventListener("click", function () {
          window.OddityLearning.recordOutcome(entry.id, pair[1]);
          /* ACI: capture the resolved outcome and run the compounding
             cycle (weaknesses -> candidate strategies -> held-out
             fixed/sham testing -> apply verified only -> revert
             harmful). Advisory only; never publishes. */
          try {
            if (window.ApexACI && pair[1] !== null) {
              var aciStore = window.ApexACI.createStore(localStorage); aciStore.load();
              /* neededAction derived inside captureOutcome from
                 baseline/actionTaken (counterfactual outcome-derived
                 proxy, disclosed in aci.js) so its source is honestly
                 "outcome-derived", not "supplied": correct + escalated
                 earns helpful credit, wrong is harmful only if a
                 stronger action existed. */
              aciStore.captureOutcome({ id: entry.id, outcome: pair[1],
                score: entry.score,
                baselineAction: entry.aciBaselineAction,
                actionTaken: entry.aciAction,
                appliedStrategyIds: entry.aciAppliedStrategyIds || [] });
              window.ApexACI.runCycle(aciStore);
            }
          } catch (error) { /* learning failure never blocks the vault */ }
          renderVault();
        });
        actions.appendChild(btn);
      });
      card.appendChild(actions);
      container.appendChild(card);
    });
    renderOic(entries, cal);
  }

  /* OIC status + higher-order discovery panels. Facts only: module
     presence, vault/calibration counts, last ACI event, storage
     failures. Unknown stays unknown; failures stay visible. */
  /* Beyond-frontier ODI panel: blind spots + invented questions over
     the vault record. Read-only advisory; failure never blocks. */
  function renderOdi(entries) {
    var el = document.getElementById("odi-panel");
    if (!el) return;
    if (!window.ApexODI) {
      el.textContent = "ODI module failed to load — beyond-frontier discovery unavailable (grading and vault unaffected).";
      return;
    }
    try {
      var advice = window.ApexODI.advise({ records: entries });
      el.textContent = "";
      var worst = advice.blindSpots.filter(function (b) { return b.missingIn > 0; })
        .slice(0, 4).map(function (b) {
          return b.label + " missing in " + b.missingIn + "/" + b.of; }).join("; ");
      el.appendChild(textElement("p", "signal-observation",
        "Records read: " + advice.recordsRead + ". Blind spots: " +
        (worst || "none above zero on current records") + ". " + advice.note));
      advice.questions.slice(0, 5).forEach(function (q) {
        el.appendChild(textElement("p", "signal-observation",
          "[invented question · worth " + q.worth.toFixed(3) + "] " + q.question +
          " Falsification: " + q.falsificationTest.wouldRefuteIf));
      });
    } catch (error) {
      el.textContent = "ODI advisory unavailable: " + error.message;
    }
  }

  function renderAcs(entries) {
    var el = document.getElementById("acs-panel");
    if (!el) return;
    if (!window.ApexACS) { el.textContent = "ACS module failed to load — superstructure unavailable (grading and vault unaffected)."; return; }
    try {
      var plan = window.ApexACS.kernelPlan({ unknown: true, observations: entries.slice(0, 5).map(function(){return {features:{},label:0};}), budget: 20 });
      var adv = window.ApexACS.adversarialLab({ evidence: [], counterEvidenceStatus: "absent-unrecorded" });
      el.textContent = "";
      el.appendChild(textElement("p", "signal-observation",
        "Kernel plan: " + (plan.ok ? plan.steps.map(function(x){return x.system;}).join(" → ") : "abstained") +
        ". Adversarial Lab challenges on empty evidence: " + adv.challenges.length +
        ". Capability Factory: candidates only, owner approval required. Agency: bounded, never publishes."));
    } catch (error) { el.textContent = "ACS advisory unavailable: " + error.message; }
  }

  function renderIme(entries) {
    var el = document.getElementById("ime-panel");
    if (!el) return;
    if (!window.ApexIME) { el.textContent = "IME module failed to load — multiplication engine unavailable (grading and vault unaffected)."; return; }
    try {
      var advice = window.ApexIME.advise({ records: entries });
      el.textContent = "";
      el.appendChild(textElement("p", "signal-observation",
        "Roles: " + advice.roles.join(", ") + ". Horizons: " + advice.horizons.join(", ") +
        ". Records read: " + advice.recordsRead +
        ". Systematically excluded evidence: " +
        (advice.excludedEvidence.map(function (e) { return e.evidenceType; }).join(", ") || "none") +
        ". " + advice.note));
      advice.possibilities.slice(0, 3).forEach(function (p) {
        el.appendChild(textElement("p", "signal-observation",
          "[hypothetical possibility] " + p.possibility));
      });
    } catch (error) { el.textContent = "IME advisory unavailable: " + error.message; }
  }


  function renderPel(entries) {
    var el = document.getElementById("pel-panel");
    if (!el) return;
    if (!window.ApexPEL) { el.textContent = "PEL module failed to load — possibility laboratory unavailable (grading and vault unaffected)."; return; }
    try {
      var advice = window.ApexPEL.advise({ records: entries });
      el.textContent = "";
      el.appendChild(textElement("p", "signal-observation",
        "Domains: " + advice.domains.join(", ") + ". Cycle: " +
        advice.evolutionCycle.join(" → ") + ". Records read: " +
        advice.recordsRead + ". Limitation mined: " +
        advice.limitation.statement + " " + advice.note));
      el.appendChild(textElement("p", "signal-observation",
        "Universal layer (Beyond the Beyond): " +
        advice.universalCapabilities.join(", ") + ". Powers: " +
        advice.fundamentalPowers.join(", ") + ". Prime directive: " +
        advice.primeDirective + ". Commercial domains (" +
        advice.commercialDomains.join(", ") + ") are intended " +
        "reach, not demonstrated competence; high-consequence " +
        "actions require owner authorization and oversight, and " +
        "money movement, court manipulation, privacy violation " +
        "and system compromise are refused."));
      advice.alternatives.forEach(function (a) {
        el.appendChild(textElement("p", "signal-observation",
          "[hypothetical · mathematical possibility] " + a.family + ": " + a.idea));
      });
    } catch (error) {
      el.textContent = "PEL advisory unavailable: " + error.message;
    }
  }

  function renderOic(entries, cal) {
    renderOdi(entries);
    renderAcs(entries);
    renderIme(entries);
    renderPel(entries);
    var statusEl = document.getElementById("oic-status");
    var discEl = document.getElementById("oic-discovery");
    if (!statusEl || !discEl) return;
    if (!window.ApexHODE) {
      statusEl.textContent = "HODE module failed to load — status and discovery unavailable (grading and vault unaffected).";
      discEl.textContent = "Unavailable: hode.js did not load.";
      return;
    }
    var failures = [];
    var aciLast = null, aciDetail = "not loaded";
    try {
      if (window.ApexACI) {
        var store = window.ApexACI.createStore(localStorage); store.load();
        var sum = window.ApexACI.summarise(store.state);
        aciDetail = sum.investigations + " investigation(s), " + sum.outcomes
          + " outcome(s), Brier-eligible learning " + (cal.resolved ? "active" : "N=0");
        var times = (store.state.events || []).map(function (e) { return e.at; })
          .filter(Boolean).sort();
        aciLast = times.length ? times[times.length - 1] : null;
      }
    } catch (error) { failures.push("ACI state unreadable: " + error.message); }
    var traced = entries.filter(function (e) { return e.decision; }).length;
    var report = window.ApexHODE.statusReport({
      subsystems: [
        { name: "Grader", state: "ok", detail: "policy " + (window.OddityGrader ? "loaded" : "scanner page") },
        { name: "Learning/Vault", state: window.OddityLearning ? "ok" : "failed",
          detail: entries.length + " verdict(s), " + cal.resolved + " resolved, Brier "
            + (cal.brier === null ? "N=0" : cal.brier) },
        { name: "ACI", state: window.ApexACI ? "ok" : "failed", detail: aciDetail,
          lastRunAt: aciLast },
        { name: "HODE discovery", state: "ok",
          detail: "mechanism hode-v1, not yet demonstrated on real resolved records; "
            + traced + "/" + entries.length + " verdict(s) carry a decision trace" }
      ],
      failures: failures,
      lastAutonomousRunAt: aciLast,
      recovery: { exportAvailable: true, restoreAvailable: true }
    });
    statusEl.textContent = "";
    report.subsystems.forEach(function (sub) {
      statusEl.appendChild(textElement("p", "signal-observation",
        sub.name + ": " + sub.state + (sub.detail ? " — " + sub.detail : "")
        + (sub.lastRunAt ? " · last run " + sub.lastRunAt : "")));
    });
    statusEl.appendChild(textElement("p", "signal-observation",
      "Last autonomous run: " + (report.lastAutonomousRunAt || "none recorded")
      + " · Failures: " + (report.failures.length ? report.failures.join("; ") : "none")
      + " · Recovery: verified export + import available above; " + report.recovery.note
      + " Publication gate: " + report.publicationGate + "."));
    var disc = window.ApexHODE.discover(entries);
    discEl.textContent = "";
    discEl.appendChild(textElement("p", "signal-observation",
      "Verdict: " + disc.verdict
      + (disc.abstainReason ? " — " + disc.abstainReason : "")
      + " Cross-mission: " + disc.crossMission.contradictions.length
      + " contradiction(s), " + disc.crossMission.failurePatterns.length
      + " failure pattern(s) above threshold. " + disc.crossMission.note));
    disc.hypotheses.slice(0, 6).forEach(function (h) {
      discEl.appendChild(textElement("p", "signal-observation",
        "[" + h.kind + " · " + h.status + " · strength " + h.strength + "] "
        + h.statement + " Falsification: " + h.falsificationTest.wouldRefuteIf
        + (h.competingIds.length ? " Competing: " + h.competingIds.join(", ") + "." : "")));
    });
    if (disc.nextObservation) {
      discEl.appendChild(textElement("p", "signal-observation",
        "Next most discriminating observation: " + disc.nextObservation.observation
        + " (" + disc.nextObservation.rationale + ")"));
    }
  }

  function bindVaultControls() {
    var exportBtn = document.getElementById("vault-export-button");
    var importBtn = document.getElementById("vault-import-button");
    var importFile = document.getElementById("vault-import-file");
    var note = document.getElementById("vault-transfer-note");
    if (!exportBtn || !window.OddityLearning) return;
    exportBtn.addEventListener("click", function () {
      /* DS-06/AVX-003: verified export is the UI path — re-read,
         count and checksum before download; the exact verified text
         is what downloads, so the checksum matches the file. Export
         is a copy and never deletes/truncates the vault. */
      var exp = window.OddityLearning.exportVerified();
      if (!exp.verified) {
        note.textContent = "Verified export failed its re-read check (" + exp.count
          + " verdicts); nothing was downloaded and the vault is unchanged. Try again.";
        return;
      }
      var blob = new Blob([exp.text], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = "oddity-verdict-vault.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      note.textContent = "Verified vault export downloaded: " + exp.count
        + " verdict(s), checksum " + exp.checksum + ". Confirm the file actually saved — "
        + "a started download is not proof of saving. Nothing was deleted from this vault."
        + (exp.capacityWarning
          ? " Vault is at/over 450 verdicts: keep this verified backup safe; no verdict will be silently deleted at 500."
          : "");
    });
    importBtn.addEventListener("click", function () { importFile.click(); });
    importFile.addEventListener("change", async function () {
      var file = importFile.files && importFile.files[0];
      if (!file) return;
      try {
        var result = window.OddityLearning.importState(JSON.parse(await file.text()));
        note.textContent = "Imported " + result.added + " new verdict(s); vault now holds " +
          result.total + " (no silent truncation at 500)." + (result.adoptedLearning
            ? " Learned weights adopted (this device had none)." : "")
          + (result.total >= 450
            ? " Vault at/over 450: export a verified backup and confirm it saved." : "");
        renderVault();
      } catch (error) {
        note.textContent = "Vault import failed: " + error.message;
      } finally {
        importFile.value = "";
      }
    });
  }

  form.addEventListener("submit", saveDraft);
  bindFileControls();
  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      activeCategory = tab.dataset.category;
      render();
    });
  });
  bindVaultControls();
  renderVault();
  loadSignals();
  /* Pure publication-gate functions, exposed for regression tests. */
  window.OdditySignalsGate = { normalizeSignal: normalizeSignal,
    validApproval: validApproval, isValidSignal: isValidSignal };
})();
