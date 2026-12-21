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
      (signal.tags === undefined || (Array.isArray(signal.tags) && signal.tags.every(function (tag) { return typeof tag === "string"; }))) &&
      (signal.published === undefined || typeof signal.published === "boolean");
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

  function normalizeSignal(signal, imported) {
    // DS-09: imported records can never arrive published; publication is a local human act.
    var published = imported ? false : signal.published !== false;
    return {
      id: signal.id,
      date: signal.date,
      category: signal.category,
      topic: signal.topic.trim(),
      observation: signal.observation.trim(),
      sourceUrl: signal.sourceUrl || "",
      signalStrength: signal.signalStrength == null ? null : signal.signalStrength,
      evidenceGrade: signal.evidenceGrade == null ? null : signal.evidenceGrade,
      status: imported ? "Draft" : (signal.status || (published ? "Published" : "Draft")),
      published: published,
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
      promote.textContent = "Promote to Published";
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
    var nextSignals = localSignals.map(function (signal) {
      if (signal.id !== id || signal.published) return signal;
      return Object.assign({}, signal, { published: true, status: "Published" });
    });
    if (persistLocal(nextSignals)) {
      storageNote.textContent = "Promoted locally. Export JSON and update the published data file to make it public.";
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
    var payload = { schemaVersion: 2, signals: allSignals().map(function (signal) { return normalizeSignal(signal); }) };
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
      publishedSignals = payload.signals.map(function (signal) { return normalizeSignal(signal); });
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
          + ". Production constants disclosed: the Scanner records no "
          + "counter-source attempt, evidence stance, or raw-vs-independent "
          + "split, so those ACI fields are constants (absent-unrecorded / "
          + "unknown / raw = independent), not fabricated evidence; "
          + "production generalisation is scoped to tier/corroboration/"
          + "extraordinariness/flags/form.";
      }
    } catch (error) { /* summary is advisory */ }
    container.textContent = "";
    if (!entries.length) {
      container.appendChild(textElement("p", "signal-empty",
        "No verdicts filed yet. Grade a claim in the Scanner and it lands here."));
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
})();
