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

  function isValidSignal(signal) {
    return signal && typeof signal === "object" &&
      typeof signal.id === "string" && signal.id.length > 0 &&
      typeof signal.date === "string" && !Number.isNaN(Date.parse(signal.date)) &&
      typeof signal.category === "string" && Object.prototype.hasOwnProperty.call(CATEGORIES, signal.category) &&
      typeof signal.topic === "string" && signal.topic.trim().length > 0 &&
      typeof signal.observation === "string" && signal.observation.trim().length > 0 &&
      Number.isInteger(signal.signalStrength) && signal.signalStrength >= 0 && signal.signalStrength <= 100 &&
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

  function normalizeSignal(signal) {
    var published = signal.published !== false;
    return {
      id: signal.id,
      date: signal.date,
      category: signal.category,
      topic: signal.topic.trim(),
      observation: signal.observation.trim(),
      sourceUrl: signal.sourceUrl || "",
      signalStrength: signal.signalStrength,
      status: signal.status || (published ? "Published" : "Draft"),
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
    strength.appendChild(textElement("span", "", "Signal strength"));
    var progress = document.createElement("progress");
    progress.max = 100;
    progress.value = signal.signalStrength;
    progress.setAttribute("aria-label", "Editorial signal strength");
    strength.append(progress, textElement("strong", "", signal.signalStrength + "/100"));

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
      source.textContent = "Open source";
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
    var filtered = allSignals().filter(function (signal) { return signal.category === activeCategory; });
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
    var strength = Number(formData.get("signalStrength"));
    if (!isHttpUrl(sourceUrl)) {
      storageNote.textContent = "Enter a valid http or https source URL.";
      return;
    }
    if (!Number.isInteger(strength) || strength < 0 || strength > 100) {
      storageNote.textContent = "Signal strength must be a whole number from 0 to 100.";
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
    var payload = { schemaVersion: 1, signals: allSignals().map(normalizeSignal) };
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
    if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.signals) ||
        !payload.signals.every(isValidSignal)) {
      throw new Error("Expected an Oddity Intelligence JSON file with valid signals.");
    }
    var existing = new Map(allSignals().map(function (signal) { return [signal.id, signal]; }));
    payload.signals.map(normalizeSignal).forEach(function (signal) { existing.set(signal.id, signal); });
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
      if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.signals) ||
          !payload.signals.every(isValidSignal)) {
        throw new Error("data file does not match the supported signal schema");
      }
      var ids = payload.signals.map(function (signal) { return signal.id; });
      if (new Set(ids).size !== ids.length) throw new Error("signal IDs must be unique");
      publishedSignals = payload.signals.map(normalizeSignal);
      try {
        var stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          var parsed = JSON.parse(stored);
          if (!Array.isArray(parsed) || !parsed.every(isValidSignal)) throw new Error("saved collection has an invalid shape");
          localSignals = parsed.map(normalizeSignal);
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
    countEl.textContent = entries.length + (entries.length === 1 ? " verdict" : " verdicts");
    calEl.textContent = cal.resolved
      ? "Calibration: " + cal.resolved + " resolved · Brier " + cal.brier +
        " (0.25 = coin flip, lower is better) · learned weights active on " +
        Object.keys(cal.weights).filter(function (k) { return Math.abs(cal.weights[k]) >= 0.1; }).length + " checks."
      : "Calibration: no resolved verdicts yet. Mark outcomes below and the engine starts learning.";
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
          renderVault();
        });
        actions.appendChild(btn);
      });
      card.appendChild(actions);
      container.appendChild(card);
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
  renderVault();
  loadSignals();
})();
