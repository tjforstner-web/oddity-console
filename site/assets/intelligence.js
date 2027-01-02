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
  var signalsReady = false;
  var results = document.getElementById("published-results");
  var drafts = document.getElementById("draft-results");
  var status = document.getElementById("intelligence-status");
  var writerStatusElement = document.getElementById("workspace-writer-status");
  var workspaceWritable = false;

  function applyWorkspaceWriterState(state) {
    var current = state && state.state || "unsupported";
    var writable = current === "writer";
    workspaceWritable = writable;
    var messages = {
      writer:"This tab is the active browser-local writer. Other same-origin tabs are read-only.",
      reader:"This tab is read-only. Another tab is the active writer; edits and imports are disabled.",
      refreshing:"Writer ownership changed. This tab is reloading to refresh saved state before editing is enabled.",
      unsupported:"Safe writer election is unavailable. This workspace is read-only.",
      pending:"Writer election is pending. Browser-local edits are disabled.",
      stopped:"Writer election is stopped. Browser-local edits are disabled."
    };
    if (writerStatusElement) {
      writerStatusElement.textContent = messages[current] || messages.unsupported;
      writerStatusElement.setAttribute("data-writer-state",current);
    }
    document.body.setAttribute("data-avx-writer-state",current);
    [
      "vault-export-button","signals-export-button",
      "native-lesson-export","learning-kernel-export",
      "unknowns-export","pl-export",
      "native-store-export","native-store-recovery-export"
    ].forEach(function (id) {
      var control = document.getElementById(id);
      if (control) control.disabled = current === "refreshing";
    });
    Array.prototype.forEach.call(document.querySelectorAll("button.signal-promote"),function (button) {
      button.disabled = !writable;
      if (!writable) button.setAttribute("aria-disabled","true");
      else button.removeAttribute("aria-disabled");
    });
    Array.prototype.forEach.call(document.querySelectorAll(
      "#signal-form input, #signal-form textarea, #signal-form select, #signal-form button," +
      "#development-operation-form input, #development-operation-form textarea, #development-operation-form select, #development-operation-form button," +
      "#clr-lesson-proposal-form input, #clr-lesson-proposal-form textarea, #clr-lesson-proposal-form select, #clr-lesson-proposal-form button," +
      "#clr-lesson-validation-form input, #clr-lesson-validation-form textarea, #clr-lesson-validation-form select, #clr-lesson-validation-form button," +
      "#clr-lesson-approval-form input, #clr-lesson-approval-form textarea, #clr-lesson-approval-form select, #clr-lesson-approval-form button," +
      "#clr-lesson-retraction-form input, #clr-lesson-retraction-form textarea, #clr-lesson-retraction-form select, #clr-lesson-retraction-form button," +
      "#clr-lesson-application-correction-form input, #clr-lesson-application-correction-form textarea, #clr-lesson-application-correction-form select, #clr-lesson-application-correction-form button," +
      "#ur-controls input, #ur-controls select, #ur-controls button," +
      "#nb-session-toggle, #nb-auto-initiate, #nb-minutes, #nb-interval," +
      "#ce-run, #ce-claim, #ce-support, #ce-contra, #unknowns-resolve, #unknowns-evidence," +
      ".pl-grid input, #pl-counter, #pl-evidence, #pl-not-resolved, #pl-lock, #pl-import," +
      "#native-store-save, #native-title-input, #native-claim-input, #native-source-input," +
      "#native-store-recovery-run, #native-store-recovery-start-empty, #native-store-recovery-prepare"
    ),function (control) {
      control.disabled = !writable;
    });
    [
      "signals-import-button","signals-import-file",
      "vault-import-button","vault-import-file",
      "native-lesson-import","learning-kernel-import",
      "github-actions-import","owner-recovery-import"
    ].forEach(function (id) {
      var control = document.getElementById(id);
      if (control) control.disabled = !writable;
    });
    ["native-lesson-import","learning-kernel-import","pl-import"].forEach(function (id) {
      var label = document.querySelector('label[for="' + id + '"]');
      if (!label) return;
      label.setAttribute("aria-disabled",String(!writable));
      label.tabIndex = writable ? 0 : -1;
      label.classList.toggle("writer-disabled",!writable);
    });
  }

  var workspaceWriterElection = window.ApexVoidXWriterElectionInstance;
  if (workspaceWriterElection && typeof workspaceWriterElection.subscribe === "function") {
    workspaceWriterElection.subscribe(applyWorkspaceWriterState);
    workspaceWriterElection.whenReady().then(applyWorkspaceWriterState).catch(function () {
      applyWorkspaceWriterState({state:"unsupported"});
    });
  } else {
    applyWorkspaceWriterState({state:"unsupported"});
  }
  var count = document.getElementById("signal-count");
  var publishedCount = document.getElementById("published-count");
  var draftCount = document.getElementById("draft-count");
  var title = document.getElementById("category-title");
  var storageNote = document.getElementById("signal-storage-note");
  var form = document.getElementById("signal-form");
  var tabs = Array.from(document.querySelectorAll("[data-category]"));
  /* Init isolation: panel/control failures are recorded and surfaced,
     never fatal to signals load. Top-level element lookups above remain
     unguarded (page structure itself); claim scoped accordingly. */
  var initErrors = [];
  function safeStep(name, fn) {
    try { fn(); } catch (error) {
      initErrors.push(name + ": " + String(error && error.message || error));
    }
  }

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
      return url.protocol === "https:";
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
    /* Published (trusted data file) records win: a local record with
       a published ID must never shadow/override it in this browser
       (thorough scan 2026-12-22; import already blocked this). */
    var byId = new Map();
    localSignals.forEach(function (signal) { byId.set(signal.id, signal); });
    publishedSignals.forEach(function (signal) { byId.set(signal.id, signal); });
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
      promote.disabled = !workspaceWritable;
      if (!workspaceWritable) promote.setAttribute("aria-disabled","true");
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

  async function persistLocal(nextSignals, recoveryScope) {
    var election = window.ApexVoidXWriterElectionInstance;
    if ((!recoveryScope || typeof recoveryScope.withWriter !== "function") &&
        (!election || typeof election.withWriter !== "function")) {
      storageNote.textContent = "Could not save signals: shared Design A writer election is unavailable.";
      return false;
    }
    try {
      var write = function () {
        var serialized = JSON.stringify(nextSignals);
        localStorage.setItem(STORAGE_KEY, serialized);
        if (localStorage.getItem(STORAGE_KEY) !== serialized)
          throw new Error("Intelligence signals did not verify after write.");
      };
      if (recoveryScope && typeof recoveryScope.withWriter === "function")
        await recoveryScope.withWriter(write);
      else
        await election.withWriter(write);
      localSignals = nextSignals;
      render();
      return true;
    } catch (error) {
      storageNote.textContent = "Could not save signals in this browser: " + error.message;
      return false;
    }
  }

  async function promoteSignal(id) {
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
    if (await persistLocal(nextSignals)) {
      storageNote.textContent = "Promoted locally with owner approval record (" +
        approval.at + "). Export JSON and update the published data file to make it public.";
    }
  }

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  async function saveDraft(event) {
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
    if (await persistLocal([entry].concat(localSignals))) {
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
    link.download = "intelligence-signals-LOCAL-EXPORT-review-before-publishing.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);
    storageNote.textContent = "Exported the current collection. Review it before replacing the published JSON file.";
  }

  /* Pure import merge (AVX-M45 defect fix): intra-file duplicate ids
     are rejected outright (never silent last-wins), trusted published
     records are never copied into local storage (so a record later
     removed from the published file cannot resurrect locally), and
     imports colliding with a published id are skipped and counted. */
  function mergeImportedSignals(local, published, rawImported) {
    var seen = new Set();
    rawImported.forEach(function (raw) {
      if (seen.has(raw.id)) throw new Error("Import file contains duplicate signal id: " + raw.id);
      seen.add(raw.id);
    });
    var publishedIds = new Set(published.map(function (s) { return s.id; }));
    /* Purge pre-existing local copies/shadows of published ids (e.g.
       created by the old import) so removal from the published file
       cannot resurrect them locally. */
    var purgedLocal = 0;
    var byId = new Map();
    local.forEach(function (s) {
      if (publishedIds.has(s.id)) { purgedLocal += 1; return; }
      byId.set(s.id, s);
    });
    var skippedPublished = 0, imported = 0, overwritten = 0;
    rawImported.forEach(function (raw) {
      if (publishedIds.has(raw.id)) { skippedPublished += 1; return; }
      if (byId.has(raw.id)) overwritten += 1;
      byId.set(raw.id, normalizeSignal(raw, true));
      imported += 1;
    });
    return { local: Array.from(byId.values()), imported: imported,
      skippedPublished: skippedPublished, purgedLocal: purgedLocal,
      overwritten: overwritten };
  }

  async function importSignals(file) {
    var payload;
    try {
      if (file.size > 5242880) throw new Error("Import file exceeds 5 MB limit.");
      payload = JSON.parse(await file.text());
    } catch (error) {
      throw new Error("Selected file is not valid JSON.");
    }
    if (!payload || (payload.schemaVersion !== 1 && payload.schemaVersion !== 2) ||
        !Array.isArray(payload.signals) || payload.signals.length > 1000 ||
        !payload.signals.every(function (signal) {
          return isValidSignal(signal) &&
            signal.topic.length <= 500 && signal.observation.length <= 5000 &&
            (signal.verdict === undefined || String(signal.verdict).length <= 2000) &&
            (signal.tags === undefined || signal.tags.length <= 20);
        })) {
      throw new Error("Expected an Oddity Intelligence JSON file (schema v1 or v2) with at most 1000 valid, bounded signals.");
    }
    var result = mergeImportedSignals(localSignals, publishedSignals, payload.signals);
    if (await persistLocal(result.local)) {
      storageNote.textContent = "Imported " + result.imported + " draft signal(s) into this browser" +
        (result.skippedPublished ? "; skipped " + result.skippedPublished +
          " record(s) whose id matches a published signal (import never shadows published records)" : "") +
        (result.purgedLocal ? "; removed " + result.purgedLocal +
          " stale local copy/copies of published records" : "") +
        (result.overwritten ? "; overwrote " + result.overwritten +
          " existing local draft(s) with the same id" : "") + ".";
    }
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
      var localSignalsReadable = true;
      try {
        var stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          var parsed = JSON.parse(stored);
          if (!Array.isArray(parsed) || !parsed.every(isValidSignal)) throw new Error("saved collection has an invalid shape");
          var publishedIds = new Set(publishedSignals.map(function (s) { return s.id; }));
          localSignals = parsed
            .filter(function (signal) { return !publishedIds.has(signal.id); })
            .map(function (signal) { return normalizeSignal(signal); });
        }
      } catch (error) {
        localSignalsReadable = false;
        storageNote.textContent = "Saved local signals could not be read: " + error.message +
          ". Recovery export/import is disabled until this store is repaired.";
      }
      status.textContent = "";
      signalsReady = localSignalsReadable;
      render();
    } catch (error) {
      showError(error.message || "unknown error");
    }
  }


  /* Recovery-package adapter. Only this module's named local draft store
     is exported; the published data file remains the repository's authority. */
  var signalsTransfer = {
    KEY: STORAGE_KEY,
    exportState: function () {
      if (!signalsReady) throw new Error("Published signals have not finished loading; refusing an incomplete backup.");
      return { schemaVersion: 2, signals: localSignals.map(function (signal) {
        return normalizeSignal(signal, false, false);
      }) };
    },
    validateState: function (payload) {
      if (!payload || (payload.schemaVersion !== 1 && payload.schemaVersion !== 2) ||
          !Array.isArray(payload.signals) || payload.signals.length > 1000 ||
          !payload.signals.every(function (signal) {
            return isValidSignal(signal) && signal.topic.length <= 500 &&
              signal.observation.length <= 5000 &&
              (signal.verdict === undefined || String(signal.verdict).length <= 2000) &&
              (signal.tags === undefined || signal.tags.length <= 20);
          })) throw new Error("Recovery package contains an invalid Intelligence signals component.");
      var ids = new Set();
      payload.signals.forEach(function (signal) {
        if (ids.has(signal.id)) throw new Error("Recovery package contains duplicate signal ID: " + signal.id);
        ids.add(signal.id);
      });
      return true;
    },
    importState: async function (payload, recoveryScope) {
      if (!signalsReady) throw new Error("Published signals have not finished loading; restore was not attempted.");
      signalsTransfer.validateState(payload);
      var publishedIds = new Set(publishedSignals.map(function (signal) { return signal.id; }));
      var byId = new Map(localSignals.map(function (signal) { return [signal.id, signal]; }));
      var added = 0, duplicates = 0, skippedPublished = 0;
      payload.signals.forEach(function (raw) {
        if (publishedIds.has(raw.id)) { skippedPublished++; return; }
        var candidate = normalizeSignal(raw, true);
        var prior = byId.get(candidate.id);
        if (prior) {
          if (JSON.stringify(normalizeSignal(prior, false, false)) !==
              JSON.stringify(candidate))
            throw new Error("Intelligence signal ID conflict: " + candidate.id +
              ". Existing local draft was preserved.");
          duplicates++;
          return;
        }
        byId.set(candidate.id, candidate);
        added++;
      });
      var next = Array.from(byId.values());
      if (next.length > 1000)
        throw new Error("Merged Intelligence drafts exceed the 1000-record limit; no records were changed.");
      if (!await persistLocal(next,recoveryScope))
        throw new Error("Intelligence draft merge could not be persisted.");
      return { ok: true, added: added, duplicates: duplicates,
        skippedPublished: skippedPublished, total: next.length };
    }
  };
  window.ApexVoidXSignalsTransfer = signalsTransfer;

  /* Vault ranking (Mission006 B): unresolved verdicts first, sorted
     by investigation priority (not a grade) so the display cap
     shows what most needs investigation, not whatever was filed
     first. Stored priority is NEVER trusted at ranking: a
     grandfathered or crafted record could carry total 9999 and
     pin itself above every genuine verdict. Priority is recomputed
     on the spot via the evidence foundation from the record's own
     inputs (claim, recomputed evidence state, recorded priority
     inputs) — derivation never rewrites the record. Only when the
     evidence foundation is unavailable does ranking fall back to
     the stored value, hard-bounded to the priority scale.
     Deterministic tie-breaks: specificity desc, oldest filedAt
     first (longest waiting), then id, then original position.
     Resolved entries follow, most recently resolved/filed first. */
  function boundedPriorityTotal(priority) {
    if (!priority || !Number.isFinite(priority.total)) return -1;
    return Math.max(0, Math.min(100, priority.total));
  }
  function vaultPriorityOf(entry) {
    if (!entry || typeof entry.claim !== "string") return null;
    var ef = typeof window !== "undefined"
      ? window.ApexEvidenceFoundation : null;
    if (ef && typeof ef.priorityFor === "function") {
      try {
        var cr = entry.claimRecord || null;
        var inputs = (cr && cr.priorityInputs) || {};
        /* Evidence state is recomputed from the record's evidence,
           not read from the stored label, so a tampered
           "contested" cannot buy uncertainty points either. */
        var evidenceState = cr
          ? (typeof ef.evidenceStateOf === "function"
              ? ef.evidenceStateOf(cr) : cr.evidenceState)
          : undefined;
        var recomputed = ef.priorityFor({
          claim: entry.claim,
          evidenceState: evidenceState,
          sourceUrl: inputs.sourceUrl,
          primarySource: cr ? cr.primarySource : undefined,
          resolutionDate: cr && cr.resolution
            ? cr.resolution.expectedObservationDate : undefined,
          significance: inputs.significance });
        if (recomputed && Number.isFinite(recomputed.total)) {
          return { total: boundedPriorityTotal(recomputed),
            components: recomputed.components,
            specificity: recomputed.specificity,
            kind: recomputed.kind, recomputed: true };
        }
        return null;
      } catch (error) { return null; }
    }
    var stored = (entry.claimRecord && entry.claimRecord.priority) ||
      entry.priority || null;
    if (stored && Number.isFinite(stored.total)) {
      return { total: boundedPriorityTotal(stored),
        specificity: stored.specificity, recomputed: false };
    }
    return null;
  }
  function vaultSpecificityOf(priority) {
    if (!priority) return -1;
    var s = priority.specificity;
    var score = Number.isFinite(s) ? s
      : (s && Number.isFinite(s.score) ? s.score : -1);
    return score < 0 ? -1 : Math.min(10, score);
  }
  function sortVaultEntries(entries) {
    return (entries || []).map(function (entry, index) {
      return { entry: entry, index: index, priority: vaultPriorityOf(entry),
        unresolved: !(entry && (entry.outcome === true || entry.outcome === false)) };
    }).sort(function (a, b) {
      if (a.unresolved !== b.unresolved) return a.unresolved ? -1 : 1;
      var idA = String((a.entry && a.entry.id) || "");
      var idB = String((b.entry && b.entry.id) || "");
      if (a.unresolved) {
        var totalA = boundedPriorityTotal(a.priority);
        var totalB = boundedPriorityTotal(b.priority);
        if (totalB !== totalA) return totalB - totalA;
        var specDiff = vaultSpecificityOf(b.priority) -
          vaultSpecificityOf(a.priority);
        if (specDiff) return specDiff;
        var filedA = Date.parse(a.entry && a.entry.filedAt);
        var filedB = Date.parse(b.entry && b.entry.filedAt);
        var okA = !Number.isNaN(filedA), okB = !Number.isNaN(filedB);
        if (okA !== okB) return okA ? -1 : 1;
        if (okA && filedA !== filedB) return filedA - filedB;
      } else {
        var whenA = Date.parse((a.entry &&
          (a.entry.resolvedAt || a.entry.filedAt)) || "");
        var whenB = Date.parse((b.entry &&
          (b.entry.resolvedAt || b.entry.filedAt)) || "");
        var validA = !Number.isNaN(whenA), validB = !Number.isNaN(whenB);
        if (validA !== validB) return validA ? -1 : 1;
        if (validA && whenA !== whenB) return whenB - whenA;
      }
      if (idA !== idB) return idA < idB ? -1 : 1;
      return a.index - b.index;
    }).map(function (row) { return row.entry; });
  }
  /* Pure ranking helpers exposed for tests; no state, no writes. */
  if (typeof window !== "undefined") {
    window.OddityVaultRanking = {
      sortVaultEntries: sortVaultEntries, priorityOf: vaultPriorityOf
    };
  }

  function renderVault() {
    var container = document.getElementById("vault-results");
    var countEl = document.getElementById("vault-count");
    var calEl = document.getElementById("vault-calibration");
    if (!container) return;
    if (!window.OddityLearning) {
      /* Panels must not stay stuck on Loading if learning.js failed;
         they are independent modules (thorough scan 2026-12-22). */
      if (countEl) countEl.textContent = "Vault unavailable (learning module failed to load).";
      try { renderOic([], null); } catch (error) { /* advisory */ }
      return;
    }
    var entries = window.OddityLearning.vault();
    var cal = window.OddityLearning.calibration();
    countEl.textContent = entries.length + (entries.length === 1 ? " verdict" : " verdicts")
      + " · unresolved first, by investigation priority (not a grade)"
      + (window.OddityLearning.vaultCapacity && window.OddityLearning.vaultCapacity().warning
        ? " — at/over 450: export a verified backup; nothing will be silently deleted at 500"
        : "");
    /* Scoring frozen (2026-12-23): click-outcome weights are
       recorded but never applied to grades — label them frozen,
       never "active". */
    var claimCal = cal.claimCalibration || {
      sampleN: 0, brier: null, ece: null,
      excluded: { unresolved: 0, legacyWithoutEvidenceGraph: 0,
        invalidGradeOrOutcome: 0, invalidEvidence: 0, duplicateId: 0 },
      note: "Claim calibration is unavailable."
    };
    var excludedTotal = Object.keys(claimCal.excluded || {}).reduce(function (sum, key) {
      return sum + (claimCal.excluded[key] || 0);
    }, 0);
    var claimCalText = "Vault claim calibration · Brier " +
      (claimCal.brier === null ? "n/a" : claimCal.brier.toFixed(4)) +
      " · 10-bin ECE " + (claimCal.ece === null ? "n/a" : claimCal.ece.toFixed(4)) +
      " · N=" + claimCal.sampleN + " · owner-reported outcomes · " +
      excludedTotal + " excluded. " + claimCal.note;
    var clickCalText = cal.resolved
      ? "Separate click-learning metric (not primary claim calibration): " + cal.resolved +
        " resolved · click-Brier " + cal.brier +
        " · " + Object.keys(cal.weights).filter(function (k) {
          return Math.abs(cal.weights[k]) >= 0.1;
        }).length + " learned check weights (frozen; not applied to grades)."
      : "Separate click-learning metric: no resolved labels; weights remain frozen and are not applied to grades.";
    calEl.textContent = claimCalText + " " + clickCalText;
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
          + ". Scanner-to-ACI evidence adapter: passage stances and "
          + "owner-reported counter-search status are consumed. Source tier "
          + "and corroboration remain unknown to ACI; asserted role/count "
          + "never qualify as verified evidence. independentSources remains "
          + "null until provenance is independently authenticated. A recorded "
          + "contradiction escalates to require-counter-evidence; otherwise "
          + "ACI remains at verify-source-independence. Advisory only; the "
          + "frozen grade, confidence, and publication state are unchanged.";
      }
    } catch (error) { /* summary is advisory */ }
    container.textContent = "";
    if (!entries.length) {
      container.appendChild(textElement("p", "signal-empty",
        "No verdicts filed yet. Grade a claim in the Scanner and it lands here."));
      renderOic(entries, cal);
      return;
    }
    /* Unresolved first by investigation priority (see
       sortVaultEntries); the 30-card cap therefore shows the
       highest-priority unresolved verdicts, not the oldest filed. */
    sortVaultEntries(entries).slice(0, 30).forEach(function (entry) {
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
      if (entry.claimRecord) {
        var cr = entry.claimRecord;
        var graph = cr.independence || {};
        var attestations = cr.captureAttestations || null;
        card.appendChild(textElement("p", "signal-observation",
          "Evidence state: " + cr.evidenceState + " · claim atoms " +
          (cr.atoms || []).length + " · recorded passages " +
          (cr.evidence || []).length + " · source records " +
          (cr.sources || []).length + " · source-origin clusters " +
          (Number.isInteger(graph.independentBase) ? graph.independentBase : "unknown") +
          " (not authenticated independent sources) · priority " +
          (vaultPriorityOf(entry) ? vaultPriorityOf(entry).total : "n/a") +
          " · history events " + (entry.history || []).length + "."));
        if (attestations) {
          card.appendChild(textElement("p", "signal-observation",
            "Capture provenance: owner-confirmed inspection; source role and stance are operator assertions; search activity is owner-reported; remote fetch, source authentication and independence authentication were not performed."));
        }
        if (entry.bayesianAssessment) {
          var ba = entry.bayesianAssessment;
          card.appendChild(textElement("p", "signal-observation",
            "Bayesian evidence assessment " + ba.schema + " · prior " +
            (ba.priorProbability * 100).toFixed(2) + "% · posterior " +
            (ba.posteriorProbability * 100).toFixed(2) + "% · " +
            ba.uniqueEvidenceObservations + " unique evidence observation(s) · " +
            ba.nonNeutralLikelihoodRatios + " non-neutral calibrated LR(s) · " +
            ba.policyStatus + ". Frozen grade remains " + ba.frozenGrade +
            "/100; no score mutation. " + ba.limitation));
        } else {
          card.appendChild(textElement("p", "signal-observation",
            "Bayesian evidence assessment: unavailable — legacy record or calculation not captured; not backfilled."));
        }
        var provenanceGraph = cr.evidenceGraph;
        var graphApi = window.ApexVoidXEvidenceGraph;
        if (provenanceGraph && graphApi &&
            typeof graphApi.validateGraph === "function") {
          var graphValidation = graphApi.validateGraph(provenanceGraph, cr);
          var graphHeadline = document.createElement("p");
          graphHeadline.className = "signal-observation";
          graphHeadline.textContent = "Evidence Graph " + provenanceGraph.version +
            " · " + provenanceGraph.nodes.length + " nodes · " +
            provenanceGraph.edges.length + " edges · provenance DAG " +
            (graphValidation.ok ? "VERIFIED" : "INVALID") +
            " · HODE SHA-256 " +
            String(provenanceGraph.integrity && provenanceGraph.integrity.digest || "").slice(0, 16) +
            "… · source authentication remains unestablished.";
          card.appendChild(graphHeadline);
          var graphDisclosure = document.createElement("details");
          graphDisclosure.className = "evidence-graph-disclosure";
          var graphSummary = document.createElement("summary");
          graphSummary.textContent = "Inspect provenance graph · " +
            provenanceGraph.nodes.length + " nodes / " + provenanceGraph.edges.length + " edges";
          graphDisclosure.appendChild(graphSummary);
          var graphOutput = document.createElement("pre");
          graphOutput.className = "signal-observation";
          graphOutput.textContent = (provenanceGraph.topologicalOrder || []).join(" → ") +
            "\n\n" + (provenanceGraph.edges || []).map(function (edge) {
              return edge.from + " --" + edge.relation + "--> " + edge.to;
            }).join("\n");
          graphDisclosure.appendChild(graphOutput);
          card.appendChild(graphDisclosure);
        } else {
          card.appendChild(textElement("p", "signal-observation",
            "Evidence Graph: unavailable — legacy or incomplete record. Historical claims are not silently backfilled."));
        }
        (cr.sources || []).forEach(function (source) {
          card.appendChild(textElement("p", "signal-observation",
            "Source " + source.id + ": " + String(source.url || "URL not supplied").slice(0, 300) +
            " · claimed role: " + String(source.assertedRole || source.role || "unknown") +
            " (verified role: " + String(source.role || "unknown") + ")"));
        });
        (cr.evidence || []).forEach(function (passage) {
          card.appendChild(textElement("p", "signal-observation",
            "Passage " + passage.sourceId + " · interpreted stance: " +
            passage.stance + " · provenance quality: " + passage.quality +
            (passage.assertedSourceRole
              ? " · claimed source role: " + passage.assertedSourceRole
              : "") + " · " + String(passage.passage || "").slice(0, 1200)));
        });
        var investigation = cr.investigation || {};
        card.appendChild(textElement("p", "signal-observation",
          "Source search: " + (investigation.searched
            ? "owner-reported as performed" : "not recorded") +
          " · counter-search: " + (investigation.counterSearched
            ? "owner-reported as performed" : "not recorded") +
          (investigation.counterQuery ? " · counter-query: " +
            String(investigation.counterQuery).slice(0, 300) : "") +
          " · neither search is independently authenticated."));
        card.appendChild(textElement("p", "signal-observation",
          "Operator-asserted corroborations: " +
          (cr.assertedCorroboration == null ? "not supplied" : cr.assertedCorroboration) +
          " · qualifying, authenticated supporting roots: " +
          (cr.evidenceSummary ? cr.evidenceSummary.qualifyingSupportingRoots : 0) +
          " · discrepancy: " +
          (cr.corroborationDiscrepancy == null ? "unknown" : cr.corroborationDiscrepancy) +
          ". The asserted count does not establish independence."));
        if (entry.aciAction) {
          card.appendChild(textElement("p", "signal-observation",
            "ACI next action: " + entry.aciAction +
            " · advisory only; does not change the frozen grade or publish."));
        }
        card.appendChild(textElement("p", "signal-observation",
          entry.outcome === true || entry.outcome === false
            ? "Lesson feedback: owner-labelled outcome recorded (" +
              (entry.outcome ? "held" : "failed") +
              "). It is retrospective feedback, not independent verification of claim truth."
            : "Lesson feedback: awaiting an owner-labelled outcome when the resolution criteria are met. No outcome has been inferred."));
      } else {
        card.appendChild(textElement("p", "signal-observation",
          "Evidence record: none — filed before ef-v1; evidence state not-investigated (not backfilled)."));
      }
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
        btn.disabled = !workspaceWritable;
        if (!workspaceWritable) btn.setAttribute("aria-disabled","true");
        btn.textContent = pair[0];
        btn.dataset.outcome = pair[1] === null ? "reset" : (pair[1] ? "held" : "failed");
        btn.setAttribute("aria-label",
          pair[1] === null ? "Reset owner-reported outcome label" :
          (pair[1] ? "Record owner-reported outcome: held true" :
            "Record owner-reported outcome: failed"));
        btn.setAttribute("aria-pressed", String(entry.outcome === pair[1]));
        btn.addEventListener("click", async function () {
          var election = window.ApexVoidXWriterElectionInstance;
          if (!election || typeof election.withWriter !== "function") {
            var unavailable = document.getElementById("vault-calibration");
            if (unavailable) unavailable.textContent =
              "Outcome not saved: shared Design A writer election is unavailable.";
            return;
          }
          var marked;
          try {
            marked = await election.withWriter(function () {
              var saved = window.OddityLearning.recordOutcome(entry.id, pair[1]);
              /* Outcome synchronization is owned by OddityLearning so
                 every caller follows the same capture/retract contract.
                 The advisory ACI cycle stays inside the elected write scope. */
              try {
                if (saved && pair[1] !== null && window.ApexACI) {
                  var aciStore = window.ApexACI.createStore(localStorage); aciStore.load();
                  window.ApexACI.runCycle(aciStore);
                }
              } catch (error) {
                if (window.console && console.warn)
                  console.warn("ACI validation cycle failed; saved vault outcome remains available.", error);
              }
              return saved;
            });
          } catch (error) {
            var failure = document.getElementById("vault-calibration");
            if (failure) failure.textContent = "Outcome not saved: " + String(error.message || error);
            return;
          }
          renderVault();
          /* renderVault replaces its card DOM. Move focus to the live
             Vault count so keyboard users retain a stable focus target. */
          var refreshedCount = document.getElementById("vault-count");
          if (refreshedCount && typeof refreshedCount.focus === "function")
            refreshedCount.focus();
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

  /* Refresh System status when a native browsing session finalizes
     in this tab, or another tab writes the native ledger. */
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("apexvoidx-native-browsing-finalized", function () {
      try { renderVault(); } catch (error) { /* advisory */ }
    });
    window.addEventListener("storage", function (e) {
      if (e.key === "apexvoidx-native-browsing-v2") {
        try { renderVault(); } catch (error) { /* advisory */ }
      }
    });
  }

  /* Native browsing status from its own hashed ledger: the last
     task-summary finalization IS the last autonomous run. Chain is
     verified before trusting it; invalid state stays visible. */
  function nativeBrowsingStatus() {
    var out = { loaded: !!window.ApexNativeBrowsing, lastRunAt: null,
      detail: "not loaded", error: null };
    if (!window.ApexNativeBrowsing) return out;
    try {
      var raw = JSON.parse(localStorage.getItem("apexvoidx-native-browsing-v2") || "null");
      if (!raw) { out.detail = "no native browsing session recorded yet"; return out; }
      var mig = window.ApexNativeBrowsing.migrateState(raw);
      if (!mig.ok) { out.error = mig.error; out.detail = "state refused: " + mig.error; return out; }
      var nbState = mig.state;
      if (!window.ApexNativeBrowsing.chainValid(nbState.ledger)) {
        out.error = "ledger chain invalid"; out.detail = "ledger chain INVALID"; return out;
      }
      var summaries = nbState.ledger.filter(function (e) { return e.kind === "task-summary"; });
      var last = summaries.length ? summaries[summaries.length - 1] : null;
      out.lastRunAt = last ? last.at : null;
      var calNb = window.ApexNativeBrowsing.calibrationSummary(nbState.ledger);
      out.detail = "ApexVoidX browses itself · owner-enabled " + nbState.enabled
        + " · ledger " + nbState.ledger.length + " entries, chain valid"
        + " · " + summaries.length + " finalized task(s)"
        + (last ? " · last task " + (last.taskSummary ? last.taskSummary.status : "unknown") : "")
        + " · internal task Brier " + (calNb.success.brier === null
            ? "n/a (no resolved tasks yet)"
            : calNb.success.brier + " over " + calNb.resolvedTasks + " resolved")
        + " (cohort Brier separate)";
      return out;
    } catch (error) {
      out.error = error.message; out.detail = "state unreadable: " + error.message; return out;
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
          + " outcome(s), vault click-outcome weights " +
          (cal.resolved ? "recorded (frozen, not applied to grades)" : "N=0 (frozen)")
          + " (not governed claim Brier)";
        var times = (store.state.events || []).map(function (e) { return e.at; })
          .filter(Boolean).sort();
        aciLast = times.length ? times[times.length - 1] : null;
      }
    } catch (error) { failures.push("ACI state unreadable: " + error.message); }
    var nbStatus = nativeBrowsingStatus();
    if (nbStatus.error) failures.push("Native browsing: " + nbStatus.error);
    var lastAutonomous = [aciLast, nbStatus.lastRunAt].filter(Boolean).sort().slice(-1)[0] || null;
    var traced = entries.filter(function (e) { return e.decision; }).length;
    var report = window.ApexHODE.statusReport({
      subsystems: [
        { name: "Grader", state: "ok", detail: "policy " + (window.OddityGrader ? "loaded" : "scanner page") },
        { name: "Learning/Vault", state: window.OddityLearning ? "ok" : "failed",
          detail: entries.length + " verdict(s), " + cal.resolved + " click-resolved, click-Brier "
            + (cal.brier === null ? "N=0" : cal.brier) },
        { name: "ACI", state: window.ApexACI ? "ok" : "failed", detail: aciDetail,
          lastRunAt: aciLast },
        { name: "Native browsing", state: nbStatus.loaded && !nbStatus.error ? "ok" : "failed",
          detail: nbStatus.detail, lastRunAt: nbStatus.lastRunAt },
        { name: "HODE discovery", state: "ok",
          detail: "mechanism hode-v1, not yet demonstrated on real resolved records; "
            + traced + "/" + entries.length + " verdict(s) carry a decision trace" }
      ],
      failures: failures,
      lastAutonomousRunAt: lastAutonomous,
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

  /* Universal Runtime + ApexVoice (ur-v1) control centre.
     Native core always on; AI opt-in per grant. Browser speech
     recognition and remote synthesis voices may use a vendor
     cloud in some browsers, so Native/Private Offline disable
     both (no local engine is declared by this page; synthesis
     locality comes from the voice the browser reports)
     reports. No external calls: CSP connect-src 'self' holds. */
  var urPermissions = null;
  var urSession = null;
  var urRecognition = null;
  var urLastTranscript = "";
  var urLastTranscriptId = null;
  var urLastRetained = false;

  function urStatus(message) {
    var el = document.getElementById("ur-voice-status");
    if (el) el.textContent = message;
  }
  function urSummaryText() {
    if (!window.ApexRuntime || !urPermissions) return "Runtime unavailable.";
    var eff = window.ApexRuntime.effectivePermissions(urPermissions);
    return "Mode " + eff.mode + ". AI " + (eff.aiEnabled ? "enabled" : "disabled") +
      ". Providers granted: " + (eff.providers.join(", ") || "none") +
      ". Egress " + (eff.dataEgress ? "granted" : "denied") +
      ". Audio retention " + eff.audioRetention + ".";
  }
  function renderRuntime() {
    var el = document.getElementById("ur-panel");
    if (!el) return;
    if (!window.ApexRuntime) {
      el.textContent = "Runtime module failed to load — Universal Runtime " +
        "and ApexVoice unavailable (grading and vault unaffected).";
      return;
    }
    if (!urPermissions) {
      urPermissions = window.ApexRuntime.defaultPermissions();
      urSession = window.ApexRuntime.createVoiceSession(
        { permissions: urPermissions });
    }
    var caps = window.ApexRuntime.detectVoiceCapabilities(window);
    el.textContent = "";
    el.appendChild(textElement("p", "signal-observation", urSummaryText()));
    el.appendChild(textElement("p", "signal-observation",
      "Speech recognition: " + (caps.speechRecognition
        ? "available in this browser" +
          (caps.recognitionMayUseVendorCloud
            ? " (may use a vendor cloud; disabled in Private Offline)"
            : " (local engine declared)")
        : "not available in this browser — push-to-talk will say so honestly") +
      ". Speech synthesis: " + (caps.speechSynthesis
        ? "available, " + caps.voices.length + " voice(s) reported by this browser"
        : "not available in this browser") + "."));
  }
  /* Controls always mirror the real permission state, including
     after a refusal (a refused mode/grant must not leave the UI
     showing a state the runtime never adopted). */
  function urSyncControls() {
    if (!urPermissions) return;
    var modeSelect = document.getElementById("ur-mode");
    if (modeSelect) modeSelect.value = urPermissions.mode;
    [["ur-egress", "dataEgress"], ["ur-ai-actions", "aiActions"],
     ["ur-ai-learning", "aiLearning"],
     ["ur-online-fallback", "onlineFallback"]].forEach(function (pair) {
      var box = document.getElementById(pair[0]);
      if (box) box.checked = urPermissions[pair[1]] === true;
    });
    var retention = document.getElementById("ur-retention");
    if (retention) retention.value = urPermissions.audioRetention;
  }
  function urApply(result, okMessage) {
    if (!result || !result.ok) {
      urStatus("Refused: " + (result && result.reason ? result.reason : "unknown"));
      urSyncControls();
      renderRuntime();
      return false;
    }
    if (result.state && result.state.mode) {
      urPermissions = result.state;
      if (urSession) urSession.setPermissions(urPermissions);
      urSyncControls();
      /* Mode/retention changes bite immediately in the panel:
         cloud recognition aborts in native/private-offline and
         a retention-none transcript is cleared, not kept. */
      if (urPermissions.mode === "private-offline" ||
            urPermissions.mode === "native") {
        if (urRecognition) {
          try { urRecognition.abort(); } catch (e) { /* already ended */ }
          urRecognition = null;
        }
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        if (urSession && urSession.state() === "speaking")
          urSession.finishSpeaking();
      }
      if (urPermissions.audioRetention === "none" && urLastTranscript) {
        urLastTranscript = ""; urLastTranscriptId = null;
        urLastRetained = false;
        var shown = document.getElementById("ur-transcript");
        if (shown) shown.textContent = "";
      }
    }
    if (okMessage) urStatus(okMessage);
    renderRuntime();
    return true;
  }
  function bindRuntimeControls() {
    var panel = document.getElementById("ur-panel");
    if (!panel || !window.ApexRuntime) { renderRuntime(); return; }
    renderRuntime();
    var rt = window.ApexRuntime;
    document.getElementById("ur-mode").addEventListener("change", function (event) {
      urApply(rt.setMode(urPermissions, event.target.value),
        "Mode updated.");
    });
    document.getElementById("ur-grant-provider").addEventListener("click", function () {
      var id = document.getElementById("ur-provider").value.trim();
      urApply(rt.grant(urPermissions, { kind: "provider", provider: id }),
        "Provider granted (opt-in): " + id + ".");
    });
    document.getElementById("ur-revoke-provider").addEventListener("click", function () {
      var id = document.getElementById("ur-provider").value.trim();
      var result = rt.revoke(urPermissions, { kind: "provider", provider: id });
      urApply(result, "Provider revoked immediately: " + id +
        (result.killedAgents && result.killedAgents.length
          ? " (agents killed: " + result.killedAgents.join(", ") + ")" : "") + ".");
    });
    [["ur-egress", "dataEgress"], ["ur-ai-actions", "aiActions"],
     ["ur-ai-learning", "aiLearning"],
     ["ur-online-fallback", "onlineFallback"]].forEach(function (pair) {
      document.getElementById(pair[0]).addEventListener("change", function (event) {
        var result = event.target.checked
          ? rt.grant(urPermissions, { kind: pair[1] })
          : rt.revoke(urPermissions, { kind: pair[1] });
        if (!urApply(result, pair[1] + (event.target.checked
            ? " granted." : " revoked.")))
          event.target.checked = urPermissions[pair[1]] === true;
      });
    });
    document.getElementById("ur-retention").addEventListener("change", function (event) {
      urApply(rt.grant(urPermissions,
        { kind: "audioRetention", value: event.target.value }),
        "Audio retention: " + event.target.value + ".");
    });
    document.getElementById("ur-language").addEventListener("change", function (event) {
      var result = urSession.switchLanguage(event.target.value);
      urStatus(result.ok ? "Voice language: " + event.target.value + "."
        : "Refused: " + result.reason);
    });
    var voiceSelect = document.getElementById("ur-voice");
    function fillVoices() {
      if (!window.speechSynthesis) return;
      var voices = window.speechSynthesis.getVoices() || [];
      voiceSelect.textContent = "";
      var fallback = document.createElement("option");
      fallback.value = ""; fallback.textContent = "Browser default";
      voiceSelect.appendChild(fallback);
      voices.forEach(function (voice) {
        var option = document.createElement("option");
        option.value = voice.name;
        option.textContent = voice.name + " (" + voice.lang + ")" +
          (voice.localService ? " · local" : "");
        voiceSelect.appendChild(option);
      });
    }
    fillVoices();
    if (window.speechSynthesis &&
        typeof window.speechSynthesis.addEventListener === "function")
      window.speechSynthesis.addEventListener("voiceschanged", fillVoices);
    voiceSelect.addEventListener("change", function (event) {
      urSession.setSettings({ voice: event.target.value || null });
    });
    document.getElementById("ur-rate").addEventListener("change", function (event) {
      urSession.setSettings({ rate: Number(event.target.value) });
    });
    document.getElementById("ur-pitch").addEventListener("change", function (event) {
      urSession.setSettings({ pitch: Number(event.target.value) });
    });
    document.getElementById("ur-ptt").addEventListener("click", function () {
      var Recognition = window.SpeechRecognition ||
        window.webkitSpeechRecognition;
      if (!Recognition) {
        urStatus("Speech recognition is not available in this browser; " +
          "no transcript can be captured here. Nothing was sent anywhere.");
        return;
      }
      var started = urSession.startListening({ localEngine: false });
      if (!started.ok) { urStatus("Refused: " + started.reason); return; }
      urRecognition = new Recognition();
      urRecognition.lang = urSession.settings().language;
      urRecognition.interimResults = false;
      urRecognition.continuous = false; /* push-to-talk */
      urRecognition.onresult = function (event) {
        /* Late result after a mode switch revoked listening: drop it. */
        if (urSession.state() !== "listening") return;
        var text = "";
        for (var i = 0; i < event.results.length; i++)
          text += event.results[i][0].transcript;
        urLastTranscript = text.trim();
        var added = urSession.addTranscript({ text: urLastTranscript });
        urLastTranscriptId = added.ok && added.record ? added.record.id : null;
        urLastRetained = !!(added.ok && added.retained);
        document.getElementById("ur-transcript").textContent =
          "Transcript (draft, not proof): " + urLastTranscript;
        urStatus(added.ok
          ? (added.retained ? "Transcript retained per permission."
             : "Transcript ephemeral only (retention none).")
          : "Refused: " + added.reason);
      };
      urRecognition.onerror = function (event) {
        urStatus("Recognition error: " + event.error +
          ". No transcript captured.");
      };
      urRecognition.onend = function () {
        urRecognition = null;
        if (urSession.state() === "listening") {
          urSession.stopListening();
          urSession.finishProcessing();
        }
      };
      urStatus("Listening (push-to-talk, " +
        urSession.settings().language + ")…");
      urRecognition.start();
    });
    document.getElementById("ur-speak").addEventListener("click", function () {
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
        urStatus("Speech synthesis is not available in this browser.");
        return;
      }
      var summary = urSummaryText();
      var settings = urSession.settings();
      var match = settings.voice
        ? (window.speechSynthesis.getVoices() || [])
          .filter(function (v) { return v.name === settings.voice; })[0]
        : null;
      /* Locality from the voice the browser itself reports; the
         browser-default voice is unknown, hence not local. */
      var spoken = urSession.speak(summary,
        { localVoice: !!(match && match.localService === true) });
      if (!spoken.ok) { urStatus("Refused: " + spoken.reason +
        " Pick a local voice or switch to Assisted/Hybrid."); return; }
      var utterance = new window.SpeechSynthesisUtterance(summary);
      utterance.lang = settings.language;
      utterance.rate = settings.rate;
      utterance.pitch = settings.pitch;
      if (match) utterance.voice = match;
      utterance.onend = function () {
        if (urSession.state() === "speaking") urSession.finishSpeaking();
        urStatus("Speech finished.");
      };
      window.speechSynthesis.speak(utterance);
      urStatus("Speaking summary… Interrupt barges in.");
    });
    document.getElementById("ur-interrupt").addEventListener("click", function () {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      var result = urSession.interrupt({ localEngine: false });
      urStatus(result.ok
        ? "Speech interrupted; now listening (barge-in). Push to talk to capture."
        : (result.cancelledSpeech
          ? "Speech interrupted. Listening refused: " + result.reason
          : "Nothing to interrupt."));
      if (result.ok) {
        /* Return to idle: capture still needs an explicit
           push-to-talk press in this panel. */
        urSession.stopListening();
        urSession.finishProcessing();
      }
    });
    document.getElementById("ur-convert").addEventListener("click", async function () {
      if (!urLastTranscript) {
        urStatus("No transcript yet; push to talk first.");
        return;
      }
      var converted = urSession.convert({ text: urLastTranscript,
        kind: "investigation", transcriptId: urLastTranscriptId,
        retained: urLastRetained });
      if (!converted.ok) { urStatus("Refused: " + converted.reason); return; }
      var record = converted.record;
      var entry = {
        id: makeId(),
        date: new Date().toISOString().slice(0, 10),
        category: "signals",
        topic: record.title,
        observation: record.body +
          " [ApexVoice spoken draft — provenance apexvoice-transcript, " +
          "not proof, not verified.]",
        sourceUrl: "",
        signalStrength: 50,
        evidenceGrade: null,
        status: "Draft",
        published: false,
        verdict: "Pending review — spoken draft, not verified.",
        tags: ["apexvoice", "draft-investigation"]
      };
      if (isValidSignal(entry) && await persistLocal([entry].concat(localSignals))) {
        urStatus("Saved as Draft signal in this browser (not published). " +
          "Structured record: " + JSON.stringify(record));
      } else {
        urStatus("Structured record (not saved): " + JSON.stringify(record));
      }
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
        if (file.size > 5242880) throw new Error("Import file exceeds 5 MB limit.");
        var payload = JSON.parse(await file.text());
        var election = window.ApexVoidXWriterElectionInstance;
        if (!election || typeof election.withWriter !== "function")
          throw new Error("Shared Design A writer election is unavailable; Vault import is disabled.");
        var result = await election.withWriter(function () {
          return window.OddityLearning.importState(payload);
        });
        note.textContent = "Imported " + result.added + " new verdict(s); vault now holds " +
          result.total + " (no silent truncation at 500)." + (result.adoptedLearning
            ? " Click calibration adopted from imported records; learned weights not transferred (scoring frozen)." : "")
          + (result.conflicts && result.conflicts.length
            ? " " + result.conflicts.length + " import conflict(s) kept existing record and preserved incoming version in history for owner review." : "")
          + (result.duplicates ? " " + result.duplicates + " semantic duplicate(s) not double-counted." : "")
          + (result.quarantined && result.quarantined.length ? " Corrupt prior state quarantined for review." : "")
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

  safeStep("signal form", function () { form.addEventListener("submit", saveDraft); });
  safeStep("file controls", bindFileControls);
  safeStep("category tabs", function () {
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        activeCategory = tab.dataset.category;
        render();
      });
    });
  });

  /* Continuous Learning & Resilience (clr-v1). Fault-isolated:
     any failure here leaves grading, vault and runtime intact.
     The ledger persists per-browser; historical lessons seed
     once, each session captures a real operation event, and
     the acceptance demo is recomputed live, not asserted. */
  function renderResilience() {
    var el = document.getElementById("clr-panel");
    if (!el) return;
    if (!window.ApexResilience) {
      el.textContent = "Resilience module failed to load — " +
        "learning ledger unavailable (grading and vault unaffected).";
      return;
    }
    try {
      var clr = window.ApexResilience;
      if (!experienceBridge ||
          typeof experienceBridge.initializeSession !== "function") {
        el.textContent = "Shared experience ledger unavailable — " +
          "grading and Vault remain unaffected.";
        return;
      }
      var opened = experienceBridge.initializeSession();
      if (!opened || opened.ok !== true) {
        var bridgeHealth = experienceBridge.status();
        var kernelHealth = bridgeHealth.learningKernel || { available: false };
        el.textContent = "";
        el.appendChild(textElement("p", "signal-observation",
          "APEXVOIDX Learning Kernel: " +
          (kernelHealth.available
            ? kernelHealth.events + " canonical experience record(s), " +
              (kernelHealth.chainValid ? "integrity valid" : "integrity INVALID") +
              "; provider-independent and AI not required."
            : "unavailable — " + (kernelHealth.error || "status unavailable") + ".")));
        el.appendChild(textElement("p", "signal-observation",
          "CLR operational ledger unavailable: " +
          String(opened && opened.reason || "unknown persistence error") +
          ". Canonical APEXVOIDX memory is retained independently where its health above is valid. " +
          "Original specialist data is preserved; grading and Vault remain unaffected."));
        return;
      }
      var ledger = opened.ledger;
      var restored = opened.restored === true;
      /* The APEXVOIDX governance binder owns the lesson picker and
         merges native lessons with explicitly labelled legacy CLR entries.
         Do not clear or repopulate it from this CLR-only panel. */
      var quarantined = false;
      var sup = clr.createSupervisor();
      sup.register("evidence-core", { critical: true });
      sup.register("learning-ledger", { critical: true });
      var demo = clr.acceptanceDemo();
      var backup = sup.verifiedBackup(ledger);
      var st = ledger.status();
      var queueStatus = experienceBridge.status();
      var queueText = !queueStatus.queueValid
        ? "experience queue quarantined or unavailable"
        : (queueStatus.full
          ? "experience queue FULL (" + queueStatus.pending + "/" +
            queueStatus.maxPending + "); new events may be rejected"
          : queueStatus.pending + "/" + queueStatus.maxPending +
            " pending experience events");
      el.textContent = "";
      el.appendChild(textElement("p", "signal-observation",
        "Learning ledger " + (restored ? "restored" : "started") +
        ": " + st.events + " persistent events, " + st.lessons +
        " lessons (" + st.byStage.validated + " validated, " +
        st.byStage.approved + " approved), chain " +
        (st.chainValid ? "valid" : "INVALID") + ", head " +
        st.head + "; " + queueText + "."));
      var kernelStatus = queueStatus.learningKernel || { available: false };
      el.appendChild(textElement("p", "signal-observation",
        "APEXVOIDX Learning Kernel: " +
        (kernelStatus.available
          ? kernelStatus.events + " canonical experience records, chain " +
            (kernelStatus.chainValid ? "valid" : "INVALID") +
            "; provider-independent, AI not required"
          : "unavailable — " + (kernelStatus.error || "not initialized")) +
        ". Specialist ledgers remain authoritative for their own learning."));
      el.appendChild(textElement("p", "signal-observation",
        "Acceptance recomputed live: remembered " +
        demo.rememberedDefects + " historical defects, weakness " +
        "recognition " + (demo.recognizedWeakness ? "yes" : "no") +
        ", measured improvement vs no-lesson control " +
        (demo.measuredImprovement === null ? "none"
          : demo.measuredImprovement.toFixed(3)) +
        " (synthetic attack cases), module crash isolated " +
        (demo.moduleCrashIsolated ? "yes" : "no") +
        ", core continued " +
        (demo.coreContinuedAfterCrash ? "yes" : "no") +
        ", verified backup restore " +
        (backup.ok && backup.verifiedRestore ? "yes" : "no") +
        (quarantined ? ". Stored ledger failed verification: " +
          "preserved under a quarantine key, not overwritten; " +
          "showing a fresh seeded ledger." : "") + "."));
    } catch (err) {
      el.textContent = "Learning ledger error contained: " +
        String(err && err.message || err) +
        " (grading and vault unaffected).";
    }
  }
  /* Manual local emitter for sanitized development/audit metadata.
     There is intentionally no GitHub token, network call or raw-log field. */
  function bindPublicGitHubActionsImport() {
    var button = document.getElementById("github-actions-import");
    var note = document.getElementById("github-actions-import-status");
    if (!button || !note) return;
    button.addEventListener("click", async function (event) {
      event.preventDefault();
      if (!window.ApexGitHubCiImporter ||
          typeof window.ApexGitHubCiImporter.createImporter !== "function" ||
          !window.fetch || !experienceBridge ||
          typeof experienceBridge.capture !== "function") {
        note.textContent = "GitHub import unavailable: public importer, browser fetch, or local APEXVOIDX memory is unavailable. No request was made.";
        return;
      }
      button.disabled = true;
      note.textContent = "Reading up to 20 completed public GitHub Actions run summaries. No token, logs or artifacts are requested.";
      try {
        var importer = window.ApexGitHubCiImporter.createImporter({
          fetch: window.fetch.bind(window),
          capture: function (operationalEvent) {
            return experienceBridge.capture(operationalEvent);
          }
        });
        var result = await importer.importRecent();
        var summary = "Scanned " + (result.scanned || 0) +
          " recent run summary/summaries; accepted " + (result.accepted || 0) +
          " operational observation(s); committed " + (result.committed || 0) +
          "; retained in local retry queue " + (result.queued || 0) +
          "; skipped " + (result.skipped || 0) +
          "; rejected " + (result.failed || 0) + ".";
        if (result.ok !== true) {
          note.textContent = "GitHub import incomplete: " +
            String(result.reason || "one or more observations could not be accepted").slice(0, 200) +
            " " + summary;
        } else if (!result.accepted) {
          note.textContent = "No new eligible completed run summaries were accepted. " +
            summary + " Repeated imports are deduplicated by stable run ID.";
        } else {
          note.textContent = "Read-only GitHub import finished. " + summary +
            " Stable run IDs make repeated imports idempotent; only metadata was saved.";
        }
      } catch (error) {
        note.textContent = "GitHub import failed: " +
          String(error && error.message || error).slice(0, 200) +
          ". Existing APEXVOIDX memory was not replaced.";
      } finally {
        button.disabled = false;
      }
    });
  }

  function bindDevelopmentTaskCapture() {
    var form = document.getElementById("development-operation-form");
    var note = document.getElementById("development-operation-status");
    if (!form || !note) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!experienceBridge ||
          typeof experienceBridge.handleDevelopmentTask !== "function") {
        note.textContent = "Development operation not recorded: local experience bridge unavailable.";
        return;
      }
      function count(id) {
        var input = document.getElementById(id);
        var value = input ? Number(input.value) : 0;
        if (!Number.isSafeInteger(value) || value < 0 || value > 10000)
          throw new Error("Test counts must be whole numbers from 0 to 10,000.");
        return value;
      }
      var taskIdInput = document.getElementById("development-task-id");
      var taskId = taskIdInput ? taskIdInput.value.trim() : "";
      if (!taskId) taskId = "local-task-" + Date.now().toString(36) +
        "-" + Math.random().toString(36).slice(2, 8);
      var componentInput = document.getElementById("development-component");
      var sourceInput = document.getElementById("development-source-ref");
      var lessonInput = document.getElementById("development-applied-lesson-id");
      var applyLessonInput = document.getElementById("development-apply-validated-lesson");
      var detail = {
        taskId: taskId,
        taskType: document.getElementById("development-task-type").value,
        status: document.getElementById("development-task-status").value,
        component: componentInput ? componentInput.value.trim() : "",
        testsPassed: count("development-tests-passed"),
        testsFailed: count("development-tests-failed"),
        sourceRef: sourceInput ? sourceInput.value.trim() : "",
        appliedLessonId: lessonInput ? lessonInput.value.trim() : "",
        applyValidatedLesson: !!(applyLessonInput && applyLessonInput.checked)
      };
      try {
        var result = experienceBridge.handleDevelopmentTask({ detail: detail });
        if (!result || result.ok !== true)
          throw new Error(result && result.reason || "event rejected");
        var kernel = result.learningKernel || {};
        var message = result.status === "committed"
          ? "Operation " + taskId + " committed to the local APEXVOIDX experience index and CLR projection."
          : "Operation " + taskId + " retained locally; CLR projection is queued for retry. " +
            (kernel.available
              ? "Learning Kernel currently holds " + kernel.events + " event(s)."
              : "Kernel health is unavailable; review storage status.");
        if (result.lessonApplication) {
          var application = result.lessonApplication;
          if (application.ok === true) {
            message += application.duplicate
              ? " This task's lesson application was already recorded; no duplicate was added."
              : (application.store === "apexvoidx-native"
                  ? " Validated APEXVOIDX-native lesson application saved"
                  : " Legacy CLR lesson application saved") +
                (application.indexCommitted
                  ? " and indexed in APEXVOIDX memory."
                  : "; its APEXVOIDX index projection is " +
                    (application.indexStatus || "unavailable") + ".");
          } else {
            message += " The task was recorded, but its requested lesson application was NOT recorded: " +
              String(application.reason || "unknown reason").slice(0, 160) + ".";
          }
        }
        note.textContent = message;
        form.reset();
      } catch (error) {
        note.textContent = "Development operation not recorded: " +
          String(error && error.message || error).slice(0, 180);
      }
    });
  }

  /* Owner-reviewed operational lesson lifecycle. Candidates are grounded
     in ALK failure IDs; caller-supplied evaluation data remains labelled. */
  function bindOperationalLessonGovernance() {
    var proposalForm = document.getElementById("clr-lesson-proposal-form");
    var validationForm = document.getElementById("clr-lesson-validation-form");
    var approvalForm = document.getElementById("clr-lesson-approval-form");
    var retractionForm = document.getElementById("clr-lesson-retraction-form");
    var applicationCorrectionForm = document.getElementById("clr-lesson-application-correction-form");
    var sourceSelect = document.getElementById("clr-lesson-source-events");
    var validationSelect = document.getElementById("clr-lesson-validation-id");
    var approvalSelect = document.getElementById("clr-lesson-approval-id");
    var retractionSelect = document.getElementById("clr-lesson-retraction-id");
    var applicationCorrectionSelect = document.getElementById("clr-lesson-application-correction-id");
    var applicationList = document.getElementById("development-validated-lesson-list");
    var exportButton = document.getElementById("native-lesson-export");
    var importInput = document.getElementById("native-lesson-import");
    var transferNote = document.getElementById("native-lesson-transfer-note");
    var status = document.getElementById("clr-lesson-governance-status");
    var lessonInventorySnapshot = null;
    if (!proposalForm || !validationForm || !approvalForm ||
        !retractionForm || !applicationCorrectionForm ||
        !sourceSelect || !validationSelect || !approvalSelect ||
        !retractionSelect || !applicationCorrectionSelect || !status)
      return;

    function option(select, value, label) {
      var item = document.createElement("option");
      item.value = value;
      item.textContent = label;
      select.appendChild(item);
    }
    function refresh() {
      if (!experienceBridge ||
          typeof experienceBridge.lessonInventory !== "function") {
        status.textContent = "Lesson governance unavailable: shared experience bridge is not loaded.";
        return;
      }
      var inventory = experienceBridge.lessonInventory();
      if (!inventory || inventory.ok !== true) {
        status.textContent = "Lesson inventory unavailable: " +
          String(inventory && inventory.reason || "unknown local storage error").slice(0, 180);
        return;
      }
      lessonInventorySnapshot = inventory;
      [sourceSelect, validationSelect, approvalSelect,
        retractionSelect, applicationCorrectionSelect].forEach(function (select) {
        select.textContent = "";
      });
      option(sourceSelect, "", "Select a recorded failure observation");
      option(validationSelect, "", "Select a proposed lesson");
      option(approvalSelect, "", "Select a validated lesson");
      option(retractionSelect, "", "Select a lesson to retract");
      option(applicationCorrectionSelect, "", "Select a recorded application");
      if (applicationList) applicationList.textContent = "";

      (inventory.sourceEvents || []).forEach(function (event) {
        var when = event.at ? new Date(event.at).toLocaleString() : "date unknown";
        var label = when + " · " + event.component + " · " +
          event.outcome + " · " + event.title;
        var item = document.createElement("option");
        item.value = event.id;
        item.textContent = label;
        item.dataset.component = event.component;
        sourceSelect.appendChild(item);
      });
      (inventory.lessons || []).forEach(function (lesson) {
        var native = lesson.store === "apexvoidx-native";
        var label = lesson.title + " [" + lesson.stage + "; " +
          (native ? "APEXVOIDX" : "legacy CLR") + "]";
        if (native &&
            (lesson.stage === "proposed" || lesson.stage === "recorded"))
          option(validationSelect, lesson.id, label);
        if (native && lesson.stage === "validated")
          option(approvalSelect, lesson.id, label);
        if (native && ["proposed", "validated", "approved"].indexOf(lesson.stage) >= 0)
          option(retractionSelect, lesson.id, label);
        if (native && Array.isArray(lesson.applications)) {
          lesson.applications.forEach(function (application) {
            if (!application || !application.taskId ||
                ["success", "failure"].indexOf(application.outcome) < 0) return;
            option(applicationCorrectionSelect,
              JSON.stringify({lessonId: lesson.id, taskId: application.taskId,
                previousOutcome: application.outcome}),
              lesson.title + " · " + application.taskId +
                " (recorded " + application.outcome + ")");
          });
        }
        if (applicationList &&
            (lesson.stage === "validated" || lesson.stage === "approved")) {
          var item = document.createElement("option");
          item.value = lesson.id;
          item.label = String(lesson.title || lesson.id) +
            " (" + lesson.stage + "; " +
            (native ? "APEXVOIDX" : "legacy CLR") + ")";
          applicationList.appendChild(item);
        }
      });
      var retractedCount = (inventory.lessons || []).filter(function (lesson) {
        return lesson.store === "apexvoidx-native" && lesson.stage === "retracted";
      }).length;
      status.textContent = (inventory.sourceEvents || []).length +
        " retained failure/near-failure observations available; " +
        (inventory.lessons || []).length +
        " lesson record(s), " + retractedCount +
        " retracted. Retraction removes guidance but preserves the append-only history.";
    }

    proposalForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var selected = Array.prototype.slice.call(sourceSelect.selectedOptions || [])
        .filter(function (item) { return !!item.value; });
      var components = Array.from(new Set(selected.map(function (item) {
        return item.dataset.component || "";
      })));
      if (selected.length < 1 || selected.length > 3 ||
          components.length !== 1 || !components[0]) {
        status.textContent = "Choose 1–3 failure observations from the same component.";
        return;
      }
      var tagsInput = document.getElementById("clr-lesson-proposal-tags");
      var tags = tagsInput ? tagsInput.value.split(",").map(function (tag) {
        return tag.trim();
      }).filter(Boolean) : [];
      var payload = {
        id: document.getElementById("clr-lesson-proposal-id").value.trim(),
        title: document.getElementById("clr-lesson-proposal-title").value.trim(),
        component: components[0],
        rootCause: document.getElementById("clr-lesson-proposal-root").value.trim(),
        correction: document.getElementById("clr-lesson-proposal-correction").value.trim(),
        prevention: document.getElementById("clr-lesson-proposal-prevention").value.trim(),
        tags: tags,
        sourceEventIds: selected.map(function (item) { return item.value; })
      };
      try {
        var result = experienceBridge.proposeOperationalLesson(payload);
        if (!result || result.ok !== true)
          throw new Error(result && result.reason || "APEXVOIDX native governance refused proposal");
        var proposalMessage = "Candidate " + payload.id +
          " saved in APEXVOIDX native governance as PROPOSED" +
          (result.indexCommitted
            ? " and indexed in APEXVOIDX memory."
            : "; its ALK reference is " + (result.indexStatus || "queued") + ".");
        proposalForm.reset();
        refresh();
        status.textContent = proposalMessage;
      } catch (error) {
        status.textContent = "Lesson proposal not saved: " +
          String(error && error.message || error).slice(0, 200);
      }
    });

    validationForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var id = validationSelect.value;
      var payloadText = document.getElementById("clr-lesson-validation-cases").value;
      try {
        var evidence = JSON.parse(payloadText);
        var result = experienceBridge.validateOperationalLesson({
          id: id, evidence: evidence
        });
        if (result && result.persisted && result.validation) {
          var v = result.validation;
          var validationMessage = "Validation attempt " + v.attempts +
            (v.validated ? " PASSED the APEXVOIDX internal comparison gate: " :
              " FAILED the APEXVOIDX internal comparison gate: ") +
            v.treatmentWins + "/" + v.treatmentN + " treatment vs " +
            v.controlWins + "/" + v.controlN + " control (" +
            (v.improvement * 100).toFixed(1) + " percentage-point difference). " +
            (v.validated
              ? "Lesson is internally validated; owner approval remains a separate step."
              : "Failure was retained. Lesson remains proposed; use fresh case IDs for a new attempt.");
          validationForm.reset();
          refresh();
          status.textContent = validationMessage;
        } else {
          status.textContent = "Validation was not recorded: " +
            String(result && result.reason || "invalid raw case evidence").slice(0, 220);
        }
      } catch (error) {
        status.textContent = "Validation input refused: " +
          String(error && error.message || error).slice(0, 220) +
          ". Use JSON with treatment/control arrays and raw boolean outcomes.";
      }
    });

    approvalForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var confirmation = document.getElementById("clr-lesson-owner-confirmation");
      var result = experienceBridge.approveOperationalLesson({
        id: approvalSelect.value,
        ownerConfirmed: !!(confirmation && confirmation.checked)
      });
      if (!result || result.ok !== true) {
        status.textContent = "Owner approval not recorded: " +
          String(result && result.reason || "approval refused").slice(0, 200);
        return;
      }
      var approvalMessage = "Lesson " + result.lesson.id +
        " is now OWNER-APPROVED for operational guidance. This does not authorize production changes, deployment, or publication.";
      approvalForm.reset();
      refresh();
      status.textContent = approvalMessage;
    });

    retractionForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var reason = document.getElementById("clr-lesson-retraction-reason").value.trim();
      var confirmation = document.getElementById("clr-lesson-retraction-confirmation");
      var result = experienceBridge.retractOperationalLesson({
        id: retractionSelect.value,
        reason: reason,
        ownerConfirmed: !!(confirmation && confirmation.checked)
      });
      if (!result || result.ok !== true) {
        status.textContent = "Lesson retraction not recorded: " +
          String(result && result.reason || "retraction refused").slice(0, 220);
        return;
      }
      retractionForm.reset();
      refresh();
      status.textContent = "Lesson " + result.lesson.id +
        " was retracted. It is no longer retrievable as guidance; its complete prior history remains preserved." +
        (result.indexCommitted ? " Retraction indexed in ALK." :
          " ALK projection: " + (result.indexStatus || "unavailable") + ".");
    });

    applicationCorrectionForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var selected;
      try { selected = JSON.parse(applicationCorrectionSelect.value); }
      catch (error) { selected = null; }
      var reason = document.getElementById("clr-lesson-application-correction-reason").value.trim();
      var outcome = document.getElementById("clr-lesson-application-correction-outcome").value;
      var confirmation = document.getElementById("clr-lesson-application-correction-confirmation");
      if (!selected || !selected.lessonId || !selected.taskId) {
        status.textContent = "Choose an existing recorded application to correct.";
        return;
      }
      var result = experienceBridge.correctOperationalApplication({
        lessonId: selected.lessonId,
        taskId: selected.taskId,
        component: (lessonInventorySnapshot && lessonInventorySnapshot.lessons || []).filter(function (lesson) {
          return lesson.id === selected.lessonId;
        }).map(function (lesson) { return lesson.component; })[0],
        previousOutcome: selected.previousOutcome,
        outcome: outcome,
        reason: reason,
        ownerConfirmed: !!(confirmation && confirmation.checked)
      });
      if (!result || result.ok !== true) {
        status.textContent = "Application correction not recorded: " +
          String(result && result.reason || "correction refused").slice(0, 220);
        return;
      }
      applicationCorrectionForm.reset();
      refresh();
      status.textContent = "Application outcome corrected for task " +
        selected.taskId + ". Previous outcome remains in the append-only history; current recorded outcome is " +
        outcome + "." + (result.indexCommitted
          ? " Correction indexed in ALK."
          : " ALK projection: " + (result.indexStatus || "unavailable") + ".");
    });

    function downloadGovernance(filename, value) {
      var blob = new Blob([JSON.stringify(value, null, 2)],
        { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
    if (exportButton) exportButton.addEventListener("click", function () {
      try {
        if (!experienceBridge || !experienceBridge.learningGovernance)
          throw new Error("APEXVOIDX native governance unavailable");
        var exported = experienceBridge.learningGovernance.exportState();
        if (!exported || exported.ok !== true || !exported.export)
          throw new Error(exported && exported.reason || "lesson history verification failed");
        downloadGovernance("apexvoidx-native-learning-governance-backup.json",
          exported.export);
        if (transferNote) transferNote.textContent =
          "Verified native lesson history exported (" +
          exported.export.length + " lifecycle records). Export the matching Experience Index separately too.";
      } catch (error) {
        if (transferNote) transferNote.textContent =
          "Native lesson export refused: " +
          String(error && error.message || error).slice(0, 180);
      }
    });
    if (importInput) importInput.addEventListener("change", async function () {
      var file = importInput.files && importInput.files[0];
      if (!file) return;
      try {
        if (file.size > 5242880)
          throw new Error("Backup exceeds the 5 MB safety limit.");
        var payload = JSON.parse(await file.text());
        if (!experienceBridge || !experienceBridge.learningGovernance)
          throw new Error("APEXVOIDX native governance unavailable");
        var result = experienceBridge.learningGovernance.importState(payload);
        if (!result || result.ok !== true)
          throw new Error(result && result.reason || "native lesson import refused");
        if (transferNote) transferNote.textContent =
          "Imported " + result.imported +
          " chain-verified native lesson lifecycle record(s). Existing history was preserved. Ensure the matching ALK Experience Index backup is also restored.";
        refresh();
      } catch (error) {
        if (transferNote) transferNote.textContent =
          "Native lesson import refused: " +
          String(error && error.message || error).slice(0, 180) +
          ". Existing lesson history was not replaced.";
      } finally {
        importInput.value = "";
      }
    });

    if (window.addEventListener)
      window.addEventListener("apexvoidx-clr-updated", refresh);
    refresh();
  }

  /* APEXVOIDX-owned operational index backup. This is intentionally
     separate from Vault, ACI, Native Browsing and specialist evidence
     exports; it does not pretend to back up their source records. */
  function bindLearningKernelTransfer() {
    var exportButton = document.getElementById("learning-kernel-export");
    var importInput = document.getElementById("learning-kernel-import");
    var note = document.getElementById("learning-kernel-transfer-note");
    if (!exportButton || !importInput || !note ||
        !window.ApexLearningKernel) {
      if (note) note.textContent = "APEXVOIDX experience index transfer unavailable.";
      return;
    }
    function createKernel() {
      return window.ApexLearningKernel.createKernel({
        storage: localStorage, resilience: window.ApexResilience
      });
    }
    function downloadJson(filename, value) {
      var blob = new Blob([JSON.stringify(value, null, 2)],
        { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
    exportButton.addEventListener("click", function () {
      try {
        var result = createKernel().exportState();
        if (!result || result.ok !== true || !result.export)
          throw new Error(result && result.reason || "verification failed");
        downloadJson("apexvoidx-experience-index-backup.json", result.export);
        note.textContent = "Verified operational experience index exported (" +
          result.export.length + " events). Specialist evidence stores are separate.";
      } catch (error) {
        note.textContent = "Experience index export refused: " +
          String(error && error.message || error).slice(0, 180);
      }
    });
    importInput.addEventListener("change", async function () {
      var file = importInput.files && importInput.files[0];
      if (!file) return;
      try {
        if (file.size > 5242880)
          throw new Error("Backup exceeds the 5 MB safety limit.");
        var payload = JSON.parse(await file.text());
        var result = createKernel().importState(payload);
        if (!result || result.ok !== true)
          throw new Error(result && result.reason || "import refused");
        note.textContent = "Imported " + result.imported +
          " chain-checked operational observation(s). They remain observations, not verified facts; existing history was preserved.";
        if (window.dispatchEvent && window.CustomEvent)
          window.dispatchEvent(new window.CustomEvent("apexvoidx-clr-updated"));
      } catch (error) {
        note.textContent = "Experience index import refused: " +
          String(error && error.message || error).slice(0, 180) +
          ". Existing records were not replaced.";
      } finally {
        importInput.value = "";
      }
    });
  }

  /* One local operational bridge projects redacted Vault outcomes and
     Native Browsing task summaries into the existing CLR ledger. ACI
     retains claim-learning ownership; Native Browsing retains evidence
     and task metrics. */
  var experienceBridge = null;
  try {
    if (window.ApexExperienceBridge) {
      experienceBridge = window.ApexExperienceBridge.createBridge({
        storage: localStorage, eventTarget: window,
        resilience: window.ApexResilience,
        hode: window.ApexHODE,
        requireKernel: true
      });
      experienceBridge.attach();
    }
  } catch (bridgeError) {
    initErrors.push("experience bridge: " +
      String(bridgeError && bridgeError.message || bridgeError));
  }
  if (window.addEventListener)
    window.addEventListener("apexvoidx-clr-updated", function () {
      safeStep("resilience refresh", renderResilience);
    });
  [["vault controls", bindVaultControls],
   ["runtime controls", bindRuntimeControls],
   ["learning kernel transfer", bindLearningKernelTransfer],
   ["development event capture", bindDevelopmentTaskCapture],
   ["public GitHub Actions import", bindPublicGitHubActionsImport],
   ["operational lesson governance", bindOperationalLessonGovernance],
   ["resilience panel", renderResilience],
   ["vault render", renderVault]].forEach(function (step) {
    safeStep(step[0], step[1]);
  });
  if (initErrors.length && storageNote) {
    storageNote.textContent = "Some panels failed to start (" +
      initErrors.join("; ") + "). Signals still load; grading unaffected.";
  }
  loadSignals();
  /* Pure publication-gate functions, exposed for regression tests. */
  window.OdditySignalsGate = { normalizeSignal: normalizeSignal,
    validApproval: validApproval, isValidSignal: isValidSignal,
    mergeImportedSignals: mergeImportedSignals,
    initErrors: initErrors.slice() };
  window.ApexVoidXIntelligenceUI = {
    refresh: function () {
      safeStep("Vault/optional panel refresh", renderVault);
    },
    initializeRuntimeControls: function () {
      safeStep("runtime controls after lazy load", bindRuntimeControls);
    }
  };
})();
