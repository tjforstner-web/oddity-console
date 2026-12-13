(function () {
  "use strict";

  var CATEGORIES = {
    signals: "Signals",
    narratives: "Narratives",
    watchlist: "Watchlist"
  };
  var activeCategory = "signals";
  var signals = [];
  var results = document.getElementById("intelligence-results");
  var status = document.getElementById("intelligence-status");
  var count = document.getElementById("signal-count");
  var title = document.getElementById("category-title");
  var tabs = Array.from(document.querySelectorAll("[data-category]"));

  function isValidSignal(signal) {
    return signal && typeof signal === "object" &&
      typeof signal.id === "string" && signal.id.length > 0 &&
      typeof signal.date === "string" && !Number.isNaN(Date.parse(signal.date)) &&
      typeof signal.category === "string" && Object.prototype.hasOwnProperty.call(CATEGORIES, signal.category) &&
      typeof signal.topic === "string" && signal.topic.length > 0 &&
      typeof signal.observation === "string" && signal.observation.length > 0 &&
      Number.isInteger(signal.signalStrength) && signal.signalStrength >= 0 && signal.signalStrength <= 100 &&
      typeof signal.status === "string" && signal.status.length > 0 &&
      typeof signal.verdict === "string" && signal.verdict.length > 0;
  }

  function textElement(tag, className, value) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = value;
    return element;
  }

  function makeCard(signal) {
    var card = document.createElement("article");
    card.className = "signal-card";

    var meta = document.createElement("div");
    meta.className = "signal-meta";
    meta.append(
      textElement("span", "signal-badge", signal.status),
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

    var verdict = document.createElement("p");
    verdict.className = "signal-verdict";
    var verdictLabel = document.createElement("strong");
    verdictLabel.textContent = "Verdict: ";
    verdict.append(verdictLabel, document.createTextNode(signal.verdict));

    card.append(meta, heading, observation, strength, verdict);
    return card;
  }

  function render() {
    var filtered = signals.filter(function (signal) { return signal.category === activeCategory; });
    results.textContent = "";
    title.textContent = CATEGORIES[activeCategory];
    count.textContent = filtered.length + (filtered.length === 1 ? " item" : " items");
    tabs.forEach(function (tab) {
      var selected = tab.dataset.category === activeCategory;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-pressed", selected ? "true" : "false");
    });
    if (!filtered.length) {
      status.textContent = "No entries are currently filed in this category.";
      return;
    }
    status.textContent = "";
    filtered.forEach(function (signal) { results.appendChild(makeCard(signal)); });
  }

  function showError(message) {
    results.textContent = "";
    count.textContent = "Unavailable";
    status.textContent = "Intelligence data could not be loaded: " + message;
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
      signals = payload.signals;
      render();
    } catch (error) {
      showError(error.message || "unknown error");
    }
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      activeCategory = tab.dataset.category;
      render();
    });
  });

  loadSignals();
})();
