(function () {
  "use strict";

  var HISTORY_KEY = "oddity-console-scanner-history-v1";
  var HISTORY_LIMIT = 100;
  var MODES = ["x_high_profile", "x_trending_phrase", "copycat_check", "log_lookup", "claim_check"];
  var statusEntries = [];
  var statusLogReady = false;
  var history = [];
  var historyState = "ok";
  var historyRaw = null;
  var historyQuarantineKey = null;
  var elements = {};
  var lastDrawerOpener = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function terminal(message, level) {
    var stamp = new Date().toLocaleTimeString();
    var prefix = level ? "[" + level + "] " : "[INFO] ";
    var lines = (elements.terminal.textContent + "\n[" + stamp + "] " + prefix + String(message)).trim().split("\n");
    elements.terminal.textContent = lines.slice(-80).join("\n");
    elements.terminal.scrollTop = elements.terminal.scrollHeight;
  }

  function setStatusSource(text) {
    elements.source.textContent = text;
  }

  function formatDate(value) {
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return safeText(String(value || ""), 40);
    return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) +
      ", " + date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }

  function safeText(value, maxLength) {
    return typeof value === "string" ? value.slice(0, maxLength || 1000) : "";
  }

  function validLogEntry(entry) {
    return entry && typeof entry === "object" &&
      typeof entry.id === "string" &&
      typeof entry.date === "string" &&
      typeof entry.category === "string" &&
      typeof entry.title === "string" &&
      typeof entry.summary === "string" &&
      typeof entry.url === "string" &&
      /^https:\/\/x\.com\/ApexVoidX\/status\/\d+$/.test(entry.url);
  }

  async function loadStatusLog() {
    try {
      var response = await fetch(new URL("data/status-log.json", document.baseURI), { cache: "no-cache" });
      if (!response.ok) throw new Error("Status log request failed (HTTP " + response.status + ").");
      var payload = await response.json();
      if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.entries) ||
          !payload.entries.every(validLogEntry)) {
        throw new Error("Status log has an invalid data shape.");
      }
      statusEntries = payload.entries.slice().sort(function (a, b) {
        return Date.parse(b.date) - Date.parse(a.date);
      });
      statusLogReady = true;
      elements.logCount.textContent = String(statusEntries.length);
      setStatusSource("Loaded");
      terminal("Loaded " + statusEntries.length + " status-log records from data/status-log.json.");
    } catch (error) {
      statusEntries = [];
      statusLogReady = false;
      elements.logCount.textContent = "Unavailable";
      setStatusSource("Error");
      terminal(error.message || "Could not load the status log.", "ERROR");
    }
  }

  function quarantineHistoryBytes(raw) {
    if (typeof raw !== "string") return null;
    var atomic = window.ApexAtomicStore;
    if (!atomic || typeof atomic.compareAndSwap !== "function")
      return null;
    var base = HISTORY_KEY + ".quarantine." +
      new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 14);
    /* Allocate each candidate through CAS. No localStorage enumeration,
       direct write, or wildcard key lookup is needed. A conflict means
       the slot is occupied; reuse is allowed only when its exact bytes
       already equal the corrupt payload. */
    for (var suffix = 0; suffix < 1000; suffix++) {
      var candidate = base + (suffix ? "." + suffix : "");
      var result = atomic.compareAndSwap(localStorage, {
        key: candidate, expected: null, value: raw
      });
      if (result && result.ok) return candidate;
      if (result && result.conflict) {
        if (result.actualValue === raw) return candidate;
        continue;
      }
      return null;
    }
    return null;
  }

  function readHistory() {
    var stored;
    try {
      stored = localStorage.getItem(HISTORY_KEY);
    } catch (error) {
      historyState = "read-failed";
      historyRaw = null;
      historyQuarantineKey = null;
      terminal("Local scan history could not be read (" + error.message +
        "). History writes are disabled until browser storage is accessible.", "ERROR");
      return [];
    }
    historyRaw = stored === undefined ? null : stored;
    historyQuarantineKey = null;
    if (historyRaw === null || historyRaw === "") {
      historyState = "ok";
      return [];
    }

    var parsed;
    try {
      parsed = JSON.parse(historyRaw);
    } catch (error) {
      parsed = null;
    }
    var valid = Array.isArray(parsed);
    var seen = Object.create(null);
    if (valid) {
      for (var i = 0; i < parsed.length; i++) {
        var item = parsed[i];
        if (!validHistoryEntry(item) || seen[item.id]) {
          valid = false;
          break;
        }
        seen[item.id] = true;
      }
    }
    if (!valid) {
      historyState = "corrupt";
      history = [];
      historyQuarantineKey = quarantineHistoryBytes(historyRaw);
      terminal("Local scan history is corrupt (" +
        (Array.isArray(parsed) ? "malformed or duplicate records" : "invalid JSON or non-list data") +
        "). Original bytes " +
        (historyQuarantineKey
          ? "preserved byte-exactly at " + historyQuarantineKey
          : "could not be quarantined and remain untouched") +
        ". New history writes are blocked; import a valid history backup or explicitly clear history after preserving it.",
        "WARN");
      return [];
    }
    historyState = "ok";
    return parsed.slice(0, HISTORY_LIMIT);
  }

  function validHistoryEntry(entry) {
    return entry && typeof entry === "object" &&
      typeof entry.id === "string" &&
      typeof entry.scannedAt === "string" &&
      !Number.isNaN(Date.parse(entry.scannedAt)) &&
      MODES.indexOf(entry.mode) !== -1 &&
      typeof entry.query === "string" &&
      typeof entry.summary === "string";
  }

  function saveHistory(allowCorruptRecovery) {
    if (historyState === "read-failed") {
      terminal("Scan history was not saved: local storage is still unreadable.", "ERROR");
      return false;
    }
    if (historyState === "corrupt") {
      if (allowCorruptRecovery !== true) {
        terminal("Scan history was not saved: corrupt original data is preserved; use an explicit import or clear action to recover.", "WARN");
        return false;
      }
      if (!historyQuarantineKey) {
        terminal("Scan history recovery refused: the original corrupt bytes could not be quarantined, so they remain untouched.", "ERROR");
        return false;
      }
    }

    var nextRaw = JSON.stringify(history);
    try {
      var actual = localStorage.getItem(HISTORY_KEY);
      actual = actual === undefined ? null : actual;
      if (actual !== historyRaw) {
        terminal("Scan history changed in another tab. Reload this page before saving to avoid overwriting newer data.", "ERROR");
        return false;
      }
      var atomic = window.ApexAtomicStore;
      if (atomic && typeof atomic.compareAndSwap === "function") {
        var result = atomic.compareAndSwap(localStorage, {
          key: HISTORY_KEY, expected: historyRaw, value: nextRaw
        });
        if (!result || !result.ok) {
          terminal("Could not save scan history safely (" +
            (result && result.reason || "concurrent change") +
            "). Existing bytes were left in place.", "ERROR");
          return false;
        }
      } else {
        localStorage.setItem(HISTORY_KEY, nextRaw);
        if (localStorage.getItem(HISTORY_KEY) !== nextRaw) {
          terminal("Could not verify the saved scan history. Persistence is unconfirmed.", "ERROR");
          return false;
        }
      }
      historyRaw = nextRaw;
      historyState = "ok";
      historyQuarantineKey = null;
      renderHistory();
      updateTelemetry();
      return true;
    } catch (error) {
      terminal("Could not save local history: " + error.message, "ERROR");
      return false;
    }
  }

  function updateTelemetry() {
    elements.scanCount.textContent = String(history.length);
    elements.lastScan.textContent = history.length
      ? new Date(history[0].scannedAt).toLocaleString()
      : "Never";
  }

  function renderHistory() {
    elements.historyList.textContent = "";
    if (!history.length) {
      var empty = document.createElement("li");
      empty.className = "empty-state";
      empty.textContent = "No scans saved yet.";
      elements.historyList.appendChild(empty);
      return;
    }
    history.forEach(function (item) {
      var row = document.createElement("li");
      var label = document.createElement("span");
      var date = document.createElement("small");
      label.textContent = item.mode + " · " + (item.query || "recent log records");
      date.textContent = new Date(item.scannedAt).toLocaleString() + " — " + item.summary;
      row.append(label, date);
      elements.historyList.appendChild(row);
    });
  }

  function renderResults(items, emptyMessage) {
    elements.results.textContent = "";
    if (!items.length) {
      var empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = emptyMessage;
      elements.results.appendChild(empty);
      return;
    }
    items.forEach(function (item) {
      var article = document.createElement("article");
      var heading = document.createElement("h4");
      var summary = document.createElement("p");
      var meta = document.createElement("p");
      var link = document.createElement("a");
      article.className = "result-item";
      heading.textContent = safeText(item.title, 180);
      summary.textContent = safeText(item.summary, 500);
      meta.textContent = safeText(item.date || item.source || "", 100);
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = item.linkLabel || "Open result";
      link.setAttribute("aria-label", (item.linkLabel || "Open result") + ": " + safeText(item.title, 180) + " (opens in a new tab)");
      article.append(heading, summary, meta, link);
      elements.results.appendChild(article);
    });
  }

  function logLookup(query) {
    var terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    var all = statusEntries.filter(function (entry) {
      var searchable = [entry.category, entry.title, entry.summary, entry.date, (entry.tags || []).join(" ")]
        .join(" ").toLowerCase();
      return !terms.length || terms.every(function (term) { return searchable.indexOf(term) !== -1; });
    });
    var matches = all.slice(0, 12);
    return {
      results: matches.map(function (entry) {
        return {
          title: entry.title,
          summary: entry.summary,
          date: formatDate(entry.date) + " · " + entry.category,
          url: entry.url,
          linkLabel: "Open “" + entry.title + "” on X"
        };
      }),
      summary: all.length > matches.length
        ? "Showing " + matches.length + " of " + all.length + " status-log matches"
        : all.length + " status-log match" + (all.length === 1 ? "" : "es")
    };
  }

  function makeXSearch(query, profile) {
    var xQuery = profile ? "from:" + profile + " " + query : query;
    var url = new URL("https://x.com/search");
    url.searchParams.set("q", xQuery);
    url.searchParams.set("src", "typed_query");
    url.searchParams.set("f", "live");
    return {
      title: profile ? "Search @" + profile + " for “" + query + "”" : "Search X for “" + query + "”",
      summary: "Live public search link. X controls the results and may require sign-in.",
      date: "X search · not fetched by Oddity Console",
      url: url.toString(),
      linkLabel: "Open live X search"
    };
  }

  function copycatMatches(query) {
    var words = query.toLowerCase().match(/[a-z0-9$@]{3,}/g) || [];
    var queryWords = Array.from(new Set(words));
    if (queryWords.length < 2) return [];
    return statusEntries.map(function (entry) {
      var recordWords = new Set((entry.title + " " + entry.summary + " " + (entry.tags || []).join(" "))
        .toLowerCase().match(/[a-z0-9$@]{3,}/g) || []);
      var shared = queryWords.filter(function (word) { return recordWords.has(word); });
      return { entry: entry, shared: shared };
    }).filter(function (match) {
      return match.shared.length >= 2 && match.shared.length / queryWords.length >= 0.35;
    }).sort(function (a, b) { return b.shared.length - a.shared.length; }).slice(0, 8);
  }


  var VAULT_KEY = "oddity-intelligence-vault-v1";

  /* Fallback vault filing when learning.js is unavailable.
     Same contract as OddityLearning.fileEntry: absent/"" is
     empty; corrupt, non-array, or unknown-version bytes are
     quarantined byte-exactly and capture is refused (main key
     untouched); the append is CAS against the exact bytes read
     (ApexAtomicStore when loaded) with reload-and-retry. */
  function fileEntryFallback(entry) {
    for (var attempt = 0; attempt < 4; attempt++) {
      var raw = localStorage.getItem(VAULT_KEY);
      if (raw === undefined) raw = null;
      var vault = [];
      if (raw !== null && raw !== "") {
        var parsed = null, corruptReason = null;
        try { parsed = JSON.parse(raw); }
        catch (error) { corruptReason = "unparseable JSON"; }
        if (!corruptReason && !Array.isArray(parsed)) {
          var v = parsed && typeof parsed === "object"
            ? (parsed.schemaVersion !== undefined ? parsed.schemaVersion
               : parsed.version) : undefined;
          corruptReason = v !== undefined && v !== 1
            ? "unknown vault schema version " + JSON.stringify(v)
            : "stored vault is not a record list";
        }
        if (corruptReason) {
          var qk = quarantineVaultBytes(raw);
          throw new Error("vault is corrupt (" + corruptReason + ")" +
            (qk ? "; preserved byte-exactly at " + qk : "") +
            "; refusing to overwrite it");
        }
        vault = parsed;
      }
      if (vault.some(function (e) { return e && e.id === entry.id; }))
        return vault.length;
      vault.unshift(entry);
      var serialized = JSON.stringify(vault);
      var atomic = window.ApexAtomicStore;
      if (atomic && typeof atomic.compareAndSwap === "function") {
        var result = atomic.compareAndSwap(localStorage,
          { key: VAULT_KEY, expected: raw, value: serialized });
        if (result.ok) return vault.length;
        if (result.conflict) continue;
        throw new Error("vault save failed (" + result.reason + "): " +
          (result.error || "unknown storage error"));
      }
      if (localStorage.getItem(VAULT_KEY) !== raw &&
          !(raw === null && localStorage.getItem(VAULT_KEY) === undefined))
        continue;
      localStorage.setItem(VAULT_KEY, serialized);
      if (localStorage.getItem(VAULT_KEY) !== serialized) continue;
      return vault.length;
    }
    throw new Error("vault kept changing in another tab; nothing overwritten");
  }
  function quarantineVaultBytes(raw) {
    var base = VAULT_KEY + ".quarantine." +
      new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 14);
    var candidate = base, n = 1;
    try {
      while (true) {
        var existing = localStorage.getItem(candidate);
        if (existing === raw) return candidate;
        if (existing === null || existing === undefined) break;
        n += 1;
        candidate = base + "." + n;
        if (n > 1000) return null;
      }
      localStorage.setItem(candidate, raw);
      return localStorage.getItem(candidate) === raw ? candidate : null;
    } catch (error) { return null; }
  }

  function captureClaimEvidence() {
    function readSlot(suffix, required) {
      var suffixText = suffix ? "-" + suffix : "";
      var name = byId("claim-evidence-name" + suffixText).value.trim();
      var urlText = byId("claim-evidence-url" + suffixText).value.trim();
      var role = byId("claim-evidence-role" + suffixText).value;
      var stance = byId("claim-evidence-stance" + suffixText).value;
      var origin = byId("claim-evidence-origin" + suffixText).value.trim();
      var passage = byId("claim-evidence-passage" + suffixText).value.trim();
      var supplied = !!(name || urlText || origin || passage);
      if (!supplied && !required) return null;
      if (!name || name.length < 2)
        throw new Error("Evidence source " + (suffix || "1") + ": enter the source name.");
      if (!urlText)
        throw new Error("Evidence source " + (suffix || "1") + ": enter its HTTPS URL.");
      if (!passage || passage.length < 20 || passage.length > 2000)
        throw new Error("Evidence source " + (suffix || "1") + ": the exact passage must be 20–2,000 characters.");
      if (!["primary", "expert", "reporting", "social", "anonymous", "unknown"].includes(role))
        throw new Error("Evidence source " + (suffix || "1") + ": source role is invalid.");
      if (!["supporting", "contradicting", "neutral", "unknown"].includes(stance))
        throw new Error("Evidence source " + (suffix || "1") + ": evidence stance is invalid.");
      var parsed;
      try { parsed = new URL(urlText); }
      catch (error) { throw new Error("Evidence source " + (suffix || "1") + ": URL is not valid."); }
      if (parsed.protocol !== "https:" || !parsed.hostname ||
          parsed.username || parsed.password || /[\\s\\\\]/.test(urlText))
        throw new Error("Evidence source " + (suffix || "1") + ": use a public HTTPS URL without credentials or whitespace.");
      var id = "source-" + (suffix || "1");
      return {
        source: {
          id: id,
          name: name,
          url: parsed.href,
          originId: origin || ("domain:" + parsed.hostname.toLowerCase()),
          role: role,
          stance: stance
        },
        evidence: {
          sourceId: id,
          stance: stance,
          passage: passage,
          url: parsed.href,
          quality: role
        }
      };
    }

    var first = readSlot("", true);
    var second = readSlot("2", false);
    var sources = [first.source];
    var evidence = [first.evidence];
    if (second) {
      sources.push(second.source);
      evidence.push(second.evidence);
    }
    return {
      sources: sources,
      evidence: evidence,
      missingEvidence: [
        "Source names, roles, URLs, passages, stances, and origin groups are operator-supplied; ApexVoidX did not fetch or independently verify them.",
        "No automated independent-source discovery or counter-evidence search was performed."
      ]
    };
  }

  function gradeClaim(claim) {
    var subject = elements.claimSubject.value;
    var flags = [];
    elements.claimFlags.querySelectorAll("input:checked").forEach(function (box) {
      flags.push(box.value);
    });
    var input = {
      claim: claim, subject: subject, source: elements.claimSource.value,
      corroboration: Number(elements.claimCorroboration.value),
      extraordinary: elements.claimExtraordinary.value, flags: flags
    };
    var capturedEvidence = captureClaimEvidence();
    if (!window.ApexEvidenceFoundation)
      throw new Error("Evidence foundation is unavailable; this claim was not graded or filed.");
    var claimRecord = window.ApexEvidenceFoundation.createClaimRecord({
      claim: claim,
      sources: capturedEvidence.sources,
      evidence: capturedEvidence.evidence,
      sourceUrl: capturedEvidence.sources[0].url,
      assertedCorroboration: input.corroboration,
      investigation: { searched: false, counterSearched: false },
      missingEvidence: capturedEvidence.missingEvidence
    });
    var claimRecordCheck = window.ApexEvidenceFoundation.validateClaimRecord(claimRecord);
    if (!claimRecordCheck.ok)
      throw new Error("Evidence record validation failed; claim was not graded or filed (" +
        claimRecordCheck.errors.join("; ") + ").");
    var evidenceSummary = claimRecord.evidenceSummary;
    /* The frozen heuristic score is preserved. Evidence is now stored
       beside it, with independently recomputed roots and an honest
       insufficient/contested state until a separately recorded search. */
    /* Scoring frozen (Tyson 2026-12-23): vault click-outcome weights
       no longer move grades. Click outcomes are retrospective-local
       only; feeding them into scoring mixed performance systems and
       risked cohort label leakage. Formula and inputs unchanged. */
    var graded = window.OddityGrader.grade(input, null);
    var entry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      claim: claim, subject: subject, score: graded.score, band: graded.band,
      checks: graded.checks, filedAt: new Date().toISOString(), outcome: null,
      originalScore: graded.score, history: [{ type: "filed", at: new Date().toISOString(),
        score: graded.score, system: "claim" }]
    };
    /* A validated, provenance-labelled evidence record accompanies
       the frozen score. Operator-supplied source roles and passages
       remain unverified; no source URL is fetched by this static app. */
    entry.claimRecord = claimRecord;
    entry.evidenceCapture = {
      provenance: "operator-supplied; not fetched or independently verified",
      automatedSearchPerformed: false,
      counterSearchPerformed: false,
      evidenceState: claimRecord.evidenceState,
      sourceCount: capturedEvidence.sources.length,
      supportingRoots: evidenceSummary.supportingRoots,
      contradictingRoots: evidenceSummary.contradictingRoots,
      qualifyingSupportingRoots: evidenceSummary.qualifyingSupportingRoots,
      qualifyingContradictingRoots: evidenceSummary.qualifyingContradictingRoots,
      nonQualifyingPassages: evidenceSummary.nonQualifyingPassages,
      orphanedPassages: evidenceSummary.orphanedPassages,
      corroborationDiscrepancy: claimRecord.corroborationDiscrepancy
    };
    /* ACI (2026-12-21): structural compounding learning. Plan first,
       capture every investigation; policy-only, never alters the grade
       or publishes. Failure here never blocks grading. */
    try {
      if (window.ApexACI) {
        var aciStore = window.ApexACI.createStore(localStorage); aciStore.load();
        /* ACI receives no inferred independence or verified stance.
           The captured URL/passage metadata is operator-supplied only;
           it remains absent from automated retrieval and counter-search
           evidence until a separate, auditable browsing operation runs. */
        var aciCtx = { claim: claim, subject: subject, sourceTier: input.source,
          corroboration: input.corroboration, extraordinary: input.extraordinary,
          flags: flags,
          rawSources: null,
          independentSources: null,
          counterSourceStatus: "absent-unrecorded",
          evidenceStances: ["unknown"], contested: null };
        entry.aciEvidenceState = {
          counterSourceStatus: "not-searched",
          sourceRetrieval: "not-performed",
          independenceVerification: "not-performed",
          basis: "Evidence capture is operator-supplied; no automated retrieval or counter-search occurred"
        };
        var aciPlan = window.ApexACI.plan(aciCtx, aciStore.state);
        entry.aciAction = aciPlan.action;
        entry.aciBaselineAction = aciPlan.baselineAction;
        entry.aciAppliedStrategyIds = aciPlan.appliedStrategyIds;
        var aciEvent = aciStore.captureInvestigation({ id: entry.id, context: aciCtx,
          action: aciPlan.action, score: graded.score,
          appliedStrategyIds: aciPlan.appliedStrategyIds });
        /* Persist return checked and surfaced same-interaction:
           an ACI capture that did not persist must not read as
           recorded memory. */
        entry.aciPersisted = !!(aciEvent && aciEvent.persisted);
        if (!entry.aciPersisted)
          terminal("ACI investigation capture did NOT persist (storage full or unavailable); grading and vault filing continue, but this investigation will not be in ACI memory after reload.", "WARN");
      }
    } catch (error) {
      /* ACI is advisory; grading proceeds on fixed policy — but
         the failure is surfaced, never silent. */
      entry.aciPersisted = false;
      terminal("ACI capture failed (" + error.message + "); grading proceeds on fixed policy and this investigation is not in ACI memory.", "WARN");
    }
    /* HODE decision trace binds the score to the actual captured
       source descriptors. Every passage remains explicitly operator-
       supplied and unverified; no retrieval is implied. Advisory only. */
    try {
      if (window.ApexHODE) {
        entry.decision = window.ApexHODE.decisionRecord({
          recordId: entry.id, claim: claim, score: graded.score,
          band: graded.band, checks: graded.checks, filedAt: entry.filedAt,
          policyVersions: {
            grader: window.OddityGrader.VERSION || null,
            aci: window.ApexACI ? window.ApexACI.SPEC.version : null },
          counterEvidenceStatus: "not-searched",
          evidence: capturedEvidence.sources.map(function (source, index) {
            return {
              label: source.name + " — " + source.url,
              stance: "unknown",
              assertedStance: source.stance,
              sourceRole: source.role,
              provenance: "operator-supplied URL and passage; not fetched or independently verified",
              passageHash: window.ApexEvidenceFoundation.passageFingerprint(
                capturedEvidence.evidence[index].passage)
            };
          })
        });
      }
    } catch (error) { /* trace failure never blocks grading; absence is visible in Vault */ }
    /* Vault filing (RSI Step 1): corrupt is never empty. The
       learning module owns the vault write — CAS append with
       cross-tab retry, capture refused while corrupt with the
       bytes quarantined byte-exactly. The inline fallback (only
       if learning.js failed to load) keeps the same contract:
       a non-array/corrupt vault is preserved and refused, never
       overwritten with a fresh list. Persist failure is
       surfaced same-interaction and the summary must not claim
       the verdict was filed. */
    /* Set true before filing so the stored copy does not claim
       false; the catch below resets it on any failure. */
    entry.filedToVault = true;
    try {
      var filedCount;
      if (window.OddityLearning &&
          typeof window.OddityLearning.fileEntry === "function") {
        filedCount = window.OddityLearning.fileEntry(entry).count;
      } else {
        filedCount = fileEntryFallback(entry);
      }
      /* AVX-003: never silently truncate the historical record.
         Warn at 450; at/over 500 keep everything and demand export. */
      if (filedCount >= 500) {
        terminal("Vault at " + filedCount + " verdicts: export a verified backup from Oddity Intelligence before archiving anything. Nothing was deleted.", "WARN");
      } else if (filedCount >= 450) {
        terminal("Vault at " + filedCount + "/500 verdicts: export soon; no verdict will be silently deleted.", "WARN");
      }
    } catch (error) {
      entry.filedToVault = false;
      entry.vaultError = error.message;
      terminal("Verdict graded but NOT filed to the vault: " + error.message, "WARN");
    }
    return entry;
  }

  function runMode(mode, query, profile) {
    if (!MODES.includes(mode)) throw new Error("Choose a supported scanner mode.");
    if (mode === "log_lookup") {
      var logResult = logLookup(query);
      return { results: logResult.results, summary: logResult.summary };
    }
    if (!query) throw new Error("Enter a phrase before running this scan.");
    if (mode === "claim_check") {
      var entry = gradeClaim(query);
      var checkText = entry.checks.map(function (check) {
        return check.label + " (" + (check.base ? "" : check.points >= 0 ? "+" : "") + check.points + ")";
      }).join(" · ");
      var evidence = entry.evidenceCapture;
      var evidenceLine = "Evidence state: " + evidence.evidenceState +
        " · sources " + evidence.sourceCount +
        " · supporting roots " + evidence.supportingRoots +
        " · contradicting roots " + evidence.contradictingRoots +
        " · qualifying support " + evidence.qualifyingSupportingRoots +
        " · qualifying contradiction " + evidence.qualifyingContradictingRoots + ".";
      var provenanceLine = "Evidence passages are operator-supplied, not fetched or independently verified; no automated search or counter-search occurred. The frozen heuristic score still uses the selected source tier and asserted corroboration.";
      return {
        results: [{
          title: "Heuristic assessment: " + entry.score + "/100 · " + entry.band,
          summary: checkText + ". " + evidenceLine + " " + provenanceLine +
            (entry.filedToVault
              ? " Filed to the local vault; record the outcome when reality resolves it."
              : " NOT filed to the local vault: " + (entry.vaultError || "vault save failed") + " This record will not survive reload.") +
            (entry.aciAction ? " ACI next action (advisory): " + entry.aciAction + "." : ""),
          date: new Date(entry.filedAt).toLocaleDateString("en-CA") + " · " + entry.subject,
          url: "intelligence/#vault",
          linkLabel: "Open Verdict Vault"
        }],
        summary: "Heuristic assessment " + entry.score + "/100 (" + entry.band + "); " +
          evidenceLine + (entry.filedToVault ? " filed to local vault." : " NOT filed to local vault.")
      };
    }
    if (mode === "x_high_profile") {
      var username = profile.trim().replace(/^@/, "");
      if (!/^[A-Za-z0-9_]{1,15}$/.test(username)) {
        throw new Error("Enter an X username using 1–15 letters, numbers, or underscores.");
      }
      var xResult = makeXSearch(query, username);
      return { results: [xResult], summary: "Prepared a live X search for @" + username + "." };
    }
    if (mode === "x_trending_phrase") {
      var trending = makeXSearch(query, "");
      trending.title = "Recent X posts matching “" + query + "”";
      return { results: [trending], summary: "Prepared a recent-post X search. Trending rank is not available from this static site." };
    }
    var matches = copycatMatches(query);
    return {
      results: matches.map(function (match) {
        return {
          title: match.entry.title,
          summary: "Possible wording overlap (" + match.shared.length + " shared terms: " + match.shared.join(", ") + "). This is a local comparison, not proof of copying.",
          date: formatDate(match.entry.date) + " · " + match.entry.category,
          url: match.entry.url,
          linkLabel: "Compare with “" + match.entry.title + "” on X"
        };
      }),
      summary: matches.length
        ? matches.length + " possible overlap(s) in the local status log."
        : "No close wording overlap in the local status log; this is not a platform-wide check."
    };
  }

  function recordScan(mode, query, summary, results) {
    if (historyState !== "ok") {
      terminal("Scan completed, but scan history was not changed because stored history is " +
        historyState + ". Recover it explicitly with a valid import or confirmed clear.",
        "WARN");
      return false;
    }
    var previous = history.slice();
    history.unshift({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      scannedAt: new Date().toISOString(),
      mode: mode,
      query: query,
      summary: summary,
      resultCount: results.length
    });
    history = history.slice(0, HISTORY_LIMIT);
    if (saveHistory()) return true;
    history = previous;
    renderHistory();
    updateTelemetry();
    return false;
  }

  function showFieldError(field, errorEl, message) {
    if (!errorEl) return;
    errorEl.textContent = message || "";
    errorEl.hidden = !message;
    if (field) field.setAttribute("aria-invalid", message ? "true" : "false");
  }
  function clearFieldErrors() {
    showFieldError(elements.query, elements.queryError, "");
    showFieldError(elements.profile, elements.profileError, "");
    showFieldError(elements.claimEvidencePassage, elements.claimEvidenceError, "");
  }

  function executeScan() {
    var mode = elements.mode.value;
    var query = elements.query.value.trim();
    var profile = elements.profile.value;
    clearFieldErrors();
    try {
      if ((mode === "log_lookup" || mode === "copycat_check") && !statusLogReady) {
        throw new Error("Status data has not loaded. Wait for the log source or reload the page.");
      }
      var outcome = runMode(mode, query, profile);
      renderResults(outcome.results, mode === "copycat_check"
        ? "No likely phrase overlap in the local status log."
        : "No matching records.");
      var historySaved = recordScan(mode, query, outcome.summary, outcome.results);
      terminal(mode + ": " + outcome.summary +
        (historySaved ? " Scan history saved."
          : " Scan history NOT saved; see the storage warning."),
        historySaved ? "OK" : "WARN");
    } catch (error) {
      terminal(error.message, "ERROR");
      if (/username/i.test(error.message)) {
        showFieldError(elements.profile, elements.profileError, error.message);
        elements.profile.focus();
      } else if (/evidence source|evidence foundation|evidence record/i.test(error.message)) {
        showFieldError(elements.claimEvidencePassage, elements.claimEvidenceError, error.message);
        elements.claimEvidencePassage.focus();
        if (/source 2/i.test(error.message)) {
          byId("claim-evidence-passage-2").focus();
        }
      } else if (/phrase|claim/i.test(error.message)) {
        showFieldError(elements.query, elements.queryError, error.message);
        elements.query.focus();
      }
      renderResults([], error.message);
    }
  }

  function setMode(mode) {
    elements.mode.value = mode;
    clearFieldErrors();
    var highProfile = mode === "x_high_profile";
    elements.profileLabel.hidden = !highProfile;
    elements.profile.hidden = !highProfile;
    elements.claimFields.hidden = mode !== "claim_check";
    renderResults([], "Run a scan to see results.");
    if (mode === "x_trending_phrase") {
      elements.queryLabel.textContent = "Trending phrase";
      elements.query.placeholder = "Enter the phrase to search on X";
      elements.help.textContent = "Creates a recent-post X search link. The static site cannot read X trend rankings.";
    } else if (mode === "copycat_check") {
      elements.queryLabel.textContent = "Phrase to compare";
      elements.query.placeholder = "Paste a phrase to compare";
      elements.help.textContent = "Checks wording overlap against this site's status-log records only; it cannot search all of X.";
    } else if (mode === "claim_check") {
      elements.queryLabel.textContent = "Claim to evaluate";
      elements.query.placeholder = "Paste the claim exactly as you saw it";
      elements.help.textContent = "Scanner submits the claim to the Intelligence engine: evidence is graded, a scored verdict with cited checks is filed to your local vault. Nothing leaves this device.";
    } else if (mode === "log_lookup") {
      elements.queryLabel.textContent = "Search status log";
      elements.query.placeholder = "Search titles, summaries, dates, or tags";
      elements.help.textContent = "Searches the local data/status-log.json records. Leave blank to list the latest entries.";
    } else {
      elements.queryLabel.textContent = "Search phrase";
      elements.query.placeholder = "Enter a phrase, project, or ticker";
      elements.help.textContent = "Enter any X username (with or without @). Results are provided by X, not fetched by this site.";
    }
  }

  function setDrawerOpen(open, focusSearch, opener) {
    if (open && opener) lastDrawerOpener = opener;
    /* Closing while focus is inside the drawer (Close button, Escape)
       would drop focus to <body> when the drawer hides; remember to
       return it to the control that opened the drawer. */
    var returnFocus = !open && document.activeElement &&
      elements.drawer.contains(document.activeElement);
    elements.drawer.hidden = !open;
    elements.drawer.setAttribute("aria-hidden", open ? "false" : "true");
    [elements.scannerButton, elements.searchButton, elements.heroButton].forEach(function (button) {
      button.setAttribute("aria-expanded", open ? "true" : "false");
    });
    if (open) {
      if (focusSearch) setMode("log_lookup");
      var reduceMotion = window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      elements.drawer.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      window.setTimeout(function () { elements.query.focus(); }, 0);
    } else if (returnFocus) {
      var target = lastDrawerOpener && !lastDrawerOpener.hidden
        ? lastDrawerOpener : elements.scannerButton;
      if (target) target.focus();
    }
  }

  function exportHistory() {
    var file = new Blob([JSON.stringify({
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      history: history
    }, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(file);
    var link = document.createElement("a");
    link.href = url;
    link.download = "oddity-scanner-history.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    terminal("Downloaded " + history.length + " history record(s) as JSON.");
  }

  function normalizeImportedEntry(entry) {
    if (!validHistoryEntry(entry)) throw new Error("Import contains an invalid history record.");
    return {
      id: safeText(entry.id, 100),
      scannedAt: new Date(entry.scannedAt).toISOString(),
      mode: entry.mode,
      query: safeText(entry.query, 240),
      summary: safeText(entry.summary, 500),
      resultCount: Number.isInteger(entry.resultCount) && entry.resultCount >= 0
        ? Math.min(entry.resultCount, 1000)
        : 0
    };
  }

  async function importHistory(file) {
    var payload;
    try {
      if (file.size > 5242880) throw new Error("Import file exceeds 5 MB limit.");
      payload = JSON.parse(await file.text());
    } catch (error) {
      throw new Error("Selected file is not valid JSON: " + error.message);
    }
    if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.history) ||
        payload.history.length > 1000) {
      throw new Error("Expected an Oddity Scanner JSON export with schemaVersion 1 and a history list.");
    }
    var imported = payload.history.map(normalizeImportedEntry);
    var previous = history.slice();
    var recoveringCorrupt = historyState === "corrupt";
    var recoveredQuarantineKey = historyQuarantineKey;
    if (historyState === "read-failed")
      throw new Error("History import refused: existing scan history cannot be read. Restore browser storage access and reload before importing.");
    var seen = new Set();
    history = (recoveringCorrupt ? imported : imported.concat(history))
      .filter(function (entry) {
        if (seen.has(entry.id)) return false;
        seen.add(entry.id);
        return true;
      }).slice(0, HISTORY_LIMIT);
    if (!saveHistory(recoveringCorrupt)) {
      history = previous;
      throw new Error("Import was validated but could not be saved safely. Existing local history was left unchanged.");
    }
    terminal("Imported " + imported.length + " valid history record(s)." +
      (recoveringCorrupt ? " Corrupt original remains in quarantine at " +
        recoveredQuarantineKey + "." : ""), "OK");
  }

  function bindEvents() {
    elements.scannerButton.addEventListener("click", function () { setDrawerOpen(elements.drawer.hidden, false, elements.scannerButton); });
    elements.searchButton.addEventListener("click", function () { setDrawerOpen(true, true, elements.searchButton); });
    elements.heroButton.addEventListener("click", function () { setDrawerOpen(elements.drawer.hidden, false, elements.heroButton); });
    elements.closeButton.addEventListener("click", function () { setDrawerOpen(false); });
    elements.mode.addEventListener("change", function () { setMode(elements.mode.value); });
    elements.query.addEventListener("input", function () { showFieldError(elements.query, elements.queryError, ""); });
    elements.profile.addEventListener("input", function () { showFieldError(elements.profile, elements.profileError, ""); });
    elements.form.addEventListener("submit", function (event) {
      event.preventDefault();
      executeScan();
    });
    elements.exportButton.addEventListener("click", exportHistory);
    elements.importButton.addEventListener("click", function () { elements.importFile.click(); });
    elements.importFile.addEventListener("change", async function () {
      var file = elements.importFile.files && elements.importFile.files[0];
      if (!file) return;
      try {
        await importHistory(file);
      } catch (error) {
        terminal(error.message, "ERROR");
      } finally {
        elements.importFile.value = "";
      }
    });
    elements.clearButton.addEventListener("click", function () {
      if (historyState === "ok" && !history.length) {
        terminal("History is already empty.");
        return;
      }
      if (!window.confirm("Clear local scan history? This cannot be undone. Corrupt data, when present, must already have an exact quarantine copy.")) return;
      try {
        var actual = localStorage.getItem(HISTORY_KEY);
        actual = actual === undefined ? null : actual;
        if (historyState === "read-failed") {
          terminal("Could not clear history: browser storage is still unreadable.", "ERROR");
          return;
        }
        if (actual !== historyRaw) {
          terminal("History changed in another tab. Reload before clearing to avoid deleting newer data.", "ERROR");
          return;
        }
        if (historyState === "corrupt" && !historyQuarantineKey) {
          terminal("Clear refused: the corrupt original could not be quarantined and remains untouched.", "ERROR");
          return;
        }
        var atomic = window.ApexAtomicStore;
        if (atomic && typeof atomic.compareAndSwap === "function") {
          var result = atomic.compareAndSwap(localStorage, {
            key: HISTORY_KEY, expected: historyRaw, value: null
          });
          if (!result || !result.ok) {
            terminal("Could not clear history safely; existing bytes were left in place.", "ERROR");
            return;
          }
        } else {
          localStorage.removeItem(HISTORY_KEY);
          if (localStorage.getItem(HISTORY_KEY) !== null) {
            terminal("Could not verify that local history was cleared.", "ERROR");
            return;
          }
        }
        history = [];
        historyRaw = null;
        historyState = "ok";
        historyQuarantineKey = null;
        renderHistory();
        updateTelemetry();
        renderResults([], "History cleared.");
        terminal("Local scan history cleared. Any corrupt original remains in its quarantine copy.");
      } catch (error) {
        terminal("Could not clear local history: " + error.message, "ERROR");
      }
    });
    elements.menuButton.addEventListener("click", function () {
      var open = elements.nav.classList.toggle("is-open");
      elements.menuButton.setAttribute("aria-expanded", open ? "true" : "false");
      elements.menuButton.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
    // Collapse the mobile nav behind the toggle only now that the toggle
    // actually works; without JS the nav stays visible (p0-identity.css).
    document.documentElement.classList.add("js");
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      // Layered Escape: an open dropdown closes first (merged-preview.js
      // returns focus to its toggle); only a second Escape, with no
      // dropdown open, closes the drawer/mobile nav. Without this the
      // nav handler stole focus to the menu button on phones (A35).
      if (document.querySelector(".dd.open")) return;
      if (!elements.drawer.hidden) { setDrawerOpen(false); return; }
      if (elements.nav.classList.contains("is-open")) {
        elements.nav.classList.remove("is-open");
        elements.menuButton.setAttribute("aria-expanded", "false");
        elements.menuButton.setAttribute("aria-label", "Open menu");
        elements.menuButton.focus();
      }
    });
  }

  function boot() {
    elements = {
      drawer: byId("oddity-scanner-drawer"),
      scannerButton: byId("scanner-nav-button"),
      searchButton: byId("search-nav-button"),
      heroButton: byId("hero-scanner-button"),
      closeButton: byId("scanner-close-button"),
      form: byId("scanner-form"),
      mode: byId("scanner-mode"),
      query: byId("scanner-query"),
      queryLabel: byId("scanner-query-label"),
      queryError: byId("scanner-query-error"),
      profileError: byId("scanner-profile-error"),
      profile: byId("scanner-profile"),
      claimFields: byId("claim-fields"),
      claimSubject: byId("claim-subject"),
      claimSource: byId("claim-source"),
      claimCorroboration: byId("claim-corroboration"),
      claimExtraordinary: byId("claim-extraordinary"),
      claimFlags: byId("claim-flags"),
      claimEvidenceName: byId("claim-evidence-name"),
      claimEvidenceUrl: byId("claim-evidence-url"),
      claimEvidenceRole: byId("claim-evidence-role"),
      claimEvidenceStance: byId("claim-evidence-stance"),
      claimEvidenceOrigin: byId("claim-evidence-origin"),
      claimEvidencePassage: byId("claim-evidence-passage"),
      claimEvidenceName2: byId("claim-evidence-name-2"),
      claimEvidenceUrl2: byId("claim-evidence-url-2"),
      claimEvidenceRole2: byId("claim-evidence-role-2"),
      claimEvidenceStance2: byId("claim-evidence-stance-2"),
      claimEvidenceOrigin2: byId("claim-evidence-origin-2"),
      claimEvidencePassage2: byId("claim-evidence-passage-2"),
      claimEvidenceError: byId("claim-evidence-error"),
      profileLabel: byId("scanner-profile-label"),
      help: byId("scanner-mode-help"),
      terminal: byId("scanner-terminal"),
      results: byId("scanner-results"),
      scanCount: byId("telemetry-scans"),
      logCount: byId("telemetry-log-count"),
      lastScan: byId("telemetry-last-scan"),
      source: byId("telemetry-source"),
      historyList: byId("history-list"),
      exportButton: byId("history-export-button"),
      importButton: byId("history-import-button"),
      importFile: byId("history-import-file"),
      clearButton: byId("history-clear-button"),
      menuButton: byId("mobile-menu-toggle"),
      nav: byId("primary-nav")
    };
    if (Object.keys(elements).some(function (key) { return !elements[key]; })) {
      throw new Error("Oddity Console is missing required scanner markup.");
    }
    history = readHistory();
    bindEvents();
    setMode(elements.mode.value);
    renderHistory();
    updateTelemetry();
    loadStatusLog();
    if (window.location.hash === "#oddity-scanner-drawer") setDrawerOpen(true, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
