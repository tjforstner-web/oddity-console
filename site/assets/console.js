(function () {
  "use strict";

  var HISTORY_KEY = "oddity-console-scanner-history-v1";
  var HISTORY_LIMIT = 100;
  var MODES = ["x_high_profile", "x_trending_phrase", "copycat_check", "log_lookup", "claim_check"];
  var statusEntries = [];
  var statusLogReady = false;
  var history = [];
  var elements = {};
  var drawerReturnFocus = null;

  /* Large advisory learning/reliability engines are loaded only when the
     Scanner is opened. The frozen grader, evidence foundation, Vault event
     store and writer election remain on the initial page path. */
  var scannerExperienceBridge = null;
  var scannerRuntimePromise = null;
  var scannerRuntimeLoaded = Object.create(null);
  var SCANNER_RUNTIME_SCRIPTS = Object.freeze([
    "assets/learning.js",
    "assets/aci.js",
    "assets/resilience.js",
    "assets/learning-kernel.js",
    "assets/learning-governance.js",
    "assets/experience-bridge.js"
  ]);

  function loadScannerRuntimeScript(asset) {
    if (scannerRuntimeLoaded[asset]) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.async = false;
      script.src = new URL(asset, document.baseURI).href;
      script.onload = function () {
        scannerRuntimeLoaded[asset] = true;
        resolve();
      };
      script.onerror = function () {
        script.remove();
        reject(new Error("Could not load local Scanner module: " + asset));
      };
      document.head.appendChild(script);
    });
  }

  function ensureScannerRuntime() {
    if (scannerExperienceBridge) return Promise.resolve({ ok: true });
    if (scannerRuntimePromise) return scannerRuntimePromise;

    var chain = Promise.resolve();
    SCANNER_RUNTIME_SCRIPTS.forEach(function (asset) {
      chain = chain.then(function () { return loadScannerRuntimeScript(asset); });
    });

    scannerRuntimePromise = chain.then(function () {
      var bridgeApi = window.ApexExperienceBridge;
      if (!bridgeApi || typeof bridgeApi.createBridge !== "function" ||
          !window.ApexResilience || !window.ApexLearningKernel ||
          !window.ApexLearningGovernance || !window.ApexACI ||
          !window.OddityLearning) {
        throw new Error("One or more local Scanner intelligence modules did not initialize.");
      }
      scannerExperienceBridge = bridgeApi.createBridge({
        storage: localStorage, eventTarget: window,
        resilience: window.ApexResilience,
        hode: window.ApexHODE,
        requireKernel: true
      });
      if (!scannerExperienceBridge ||
          typeof scannerExperienceBridge.attach !== "function") {
        scannerExperienceBridge = null;
        throw new Error("The local Scanner experience bridge is unavailable.");
      }
      var attached = scannerExperienceBridge.attach();
      if (!attached || attached.attached !== true) {
        scannerExperienceBridge = null;
        throw new Error("The local Scanner experience bridge could not attach.");
      }
      return { ok: true };
    }).catch(function (error) {
      scannerRuntimePromise = null;
      recordComponentFailure("scanner-runtime", "lazy-load", "module-unavailable");
      terminal("Some optional local learning/reliability modules are unavailable. The Scanner can continue with its frozen core path, but missing memory or guidance will not be assumed. " +
        String(error && error.message || error).slice(0, 180), "MODULE-WARN");
      return { ok: false, reason: String(error && error.message || error) };
    });

    return scannerRuntimePromise;
  }

  function recordComponentFailure(component, phase, failureClass, mode) {
    try {
      if (window.dispatchEvent && window.CustomEvent)
        window.dispatchEvent(new window.CustomEvent(
          "apexvoidx-component-failure", { detail: {
            component: component, phase: phase,
            failureClass: failureClass, mode: mode || null
          } }));
    } catch (e) { /* failure reporting must never break the Scanner */ }
  }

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

  function readHistory() {
    try {
      var stored = localStorage.getItem(HISTORY_KEY);
      if (!stored) return [];
      var parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) throw new Error("Saved history is not a list.");
      return parsed.filter(validHistoryEntry).slice(0, HISTORY_LIMIT);
    } catch (error) {
      terminal("Could not read local history: " + error.message, "ERROR");
      return [];
    }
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

  async function saveHistory(nextHistory) {
    var entries = Array.isArray(nextHistory) ? nextHistory : history;
    var election = window.ApexVoidXWriterElectionInstance;
    if (!election || typeof election.withWriter !== "function") {
      terminal("Could not save local history: shared Design A writer election is unavailable.", "ERROR");
      return false;
    }
    try {
      await election.withWriter(function () {
        var serialized = JSON.stringify(entries);
        localStorage.setItem(HISTORY_KEY, serialized);
        if (localStorage.getItem(HISTORY_KEY) !== serialized)
          throw new Error("Scanner history did not verify after write.");
      });
      history = entries;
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
      summary.textContent = safeText(item.summary, 1100);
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

  function gradeClaim(claim) {
    var subject = elements.claimSubject.value;
    var sourceUrl = elements.claimUrl.value.trim();
    if (!/^https?:\/\/\S+$/i.test(sourceUrl)) throw new Error("Enter the URL of the source you inspected.");
    var evidenceCapture = window.ApexVoidXScannerEvidenceCapture;
    if (!evidenceCapture || typeof evidenceCapture.capture !== "function" ||
        !window.ApexEvidenceFoundation)
      throw new Error("Core evidence capture is unavailable. The claim was not graded or filed.");
    var claimRecord = evidenceCapture.capture({
      recordId: "claim-" + Date.now().toString(36),
      claim: claim, sourceUrl: sourceUrl,
      sourceRole: elements.claimSource.value,
      sourceStance: elements.claimStance.value,
      sourcePassage: elements.claimPassage.value,
      sourceSearchQuery: elements.claimSourceQuery.value,
      assertedCorroboration: Number(elements.claimCorroboration.value),
      sourceInspected: elements.claimSourceInspected.checked,
      counterSearched: elements.claimCounterSearched.checked,
      counterQuery: elements.claimCounterQuery.value,
      counterSourceUrl: elements.claimCounterUrl.value,
      counterSourceRole: elements.claimCounterSource.value,
      counterPassage: elements.claimCounterPassage.value
    });
    var flags = [];
    elements.claimFlags.querySelectorAll("input:checked").forEach(function (box) {
      flags.push(box.value);
    });
    var input = {
      claim: claim, subject: subject, source: elements.claimSource.value,
      corroboration: Number(elements.claimCorroboration.value),
      extraordinary: elements.claimExtraordinary.value, flags: flags
    };
    /* Learned adjustment needs the check keys first: grade once to learn
       the keys, then re-grade with the adjustment applied. */
    /* Scoring frozen (Tyson 2026-12-23): vault click-outcome weights
       no longer move grades. Click outcomes are retrospective-local
       only; feeding them into scoring mixed performance systems and
       risked cohort label leakage. Formula and inputs unchanged. */
    var graded = window.OddityGrader.grade(input, null);
    var bayesianAssessment = null;
    try {
      if (window.ApexBayesianEvidence &&
          typeof window.ApexBayesianEvidence.assess === "function") {
        bayesianAssessment = window.ApexBayesianEvidence.assess(claimRecord, graded.score);
      } else {
        recordComponentFailure("bayesian-evidence", "assess", "module-unavailable");
      }
    } catch (bayesianError) {
      recordComponentFailure("bayesian-evidence", "assess", "calculation-invalid");
    }
    var aciSpecialistRecord = null;
    var hodeTraceVerified = false;
    var vaultPersisted = false;
    var entry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      claim: claim, subject: subject, score: graded.score, band: graded.band,
      checks: graded.checks, filedAt: new Date().toISOString(), outcome: null,
      originalScore: graded.score, history: [{ type: "filed", at: new Date().toISOString(),
        score: graded.score, system: "claim" }],
      bayesianAssessment: bayesianAssessment
    };
    if (sourceUrl) entry.sourceUrl = sourceUrl;
    /* Evidence capture is part of the Core Loop. The native EF record is
       validated before grading and is stored beside the unchanged grade. */
    entry.claimRecord = claimRecord;
    entry.evidenceCapture = {
      evidenceState: claimRecord.evidenceState,
      sourceCount: claimRecord.sources.length,
      passageCount: claimRecord.evidence.length,
      counterSearched: claimRecord.investigation.counterSearched,
      provenance: "owner-reported source inspection; not externally attested",
      sourceRoleVerified: false,
      independentSources: null
    };
    /* ACI (2026-12-21): structural compounding learning. Plan first,
       capture every investigation; policy-only, never alters the grade
       or publishes. Failure here never blocks grading. */
    try {
      if (window.ApexACI) {
        var aciStore = window.ApexACI.createStore(localStorage); aciStore.load();
        /* ACI consumes EF facts, but never trusts the operator's source-role
           or corroboration assertions as verified evidence. Source host
           counts are retained as raw capture only; independence remains
           unknown until an independent provenance verifier exists. */
        var hasContradiction = claimRecord.evidence.some(function (item) {
          return item.stance === "contradicting";
        });
        var counterStatus = hasContradiction ? "present"
          : claimRecord.investigation.counterSearched
            ? "absent-acknowledged" : "absent-unrecorded";
        var aciStances = claimRecord.evidence.map(function (item) {
          return item.stance;
        });
        if (!aciStances.length) aciStances = ["unknown"];
        var aciCtx = {
          claim: claim, subject: subject, sourceTier: "unknown",
          corroboration: null, extraordinary: input.extraordinary,
          flags: flags,
          rawSources: claimRecord.sources.length,
          independentSources: null,
          counterSourceStatus: counterStatus,
          evidenceStances: aciStances,
          contested: claimRecord.evidenceState === "contested"
        };
        entry.evidenceCapture = {
          evidenceState: claimRecord.evidenceState,
          assertedSourceRole: input.source,
          sourceRoleVerified: false,
          stance: aciStances,
          contested: aciCtx.contested,
          counterSourceStatus: counterStatus,
          counterSearchOwnerReported: claimRecord.investigation.counterSearched,
          rawSources: claimRecord.sources.length,
          independentSources: null,
          corroborationAsserted: input.corroboration,
          corroborationVerified: false,
          basis: "Source role, search activity and passages are owner-reported; no external source authentication or independent provenance verification was performed"
        };
        /* The shared coordinator owns cross-system preflight. It reads
           ACI policy state without mutating it; if unavailable, retain the
           direct ACI fallback and never block the frozen grading path. */
        var coordinated = scannerExperienceBridge &&
          typeof scannerExperienceBridge.prepareOperation === "function"
          ? scannerExperienceBridge.prepareOperation({
              description: "Assess scanner evidence and provenance",
              component: "oddity-scanner",
              tags: ["scanner", "evidence", "provenance"],
              aci: window.ApexACI,
              aciState: aciStore.state, context: aciCtx
            }) : null;
        if (coordinated && coordinated.kernel && coordinated.kernel.ok) {
          var kernelObservations = Array.isArray(coordinated.kernel.matches)
            ? coordinated.kernel.matches.length : 0;
          terminal("Native APEXVOIDX index: " + kernelObservations +
            " related operational observation(s); these are not validated guidance.", "KERNEL");
        } else {
          terminal("Native APEXVOIDX index unavailable; no prior experience is assumed.",
            "KERNEL-WARN");
        }
        var claimGovernance = coordinated && coordinated.governance &&
          coordinated.governance.ok &&
          Array.isArray(coordinated.governance.matches)
            ? coordinated.governance.matches : [];
        entry.apexvoidxLessonGuidance = claimGovernance.map(function (match) {
          return { id: match.lesson.id, stage: match.lesson.stage,
            component: match.lesson.component, score: match.score };
        });
        terminal("APEXVOIDX native governance retrieved " +
          claimGovernance.length +
          " validated lesson(s); advice is separate from claim grading.", "APEXVOIDX-GOVERNANCE");
        claimGovernance.forEach(function (match) {
          var lesson = match && match.lesson;
          if (!lesson) return;
          terminal("APEXVOIDX validated prevention guidance [" + lesson.id + "]: " +
            String(lesson.prevention || lesson.title || "Review prior lesson")
              .slice(0, 260), "APEXVOIDX-GUIDANCE");
        });
        if (coordinated && coordinated.clr && coordinated.clr.ok) {
          var clrLessons = Array.isArray(coordinated.clr.lessons)
            ? coordinated.clr.lessons : [];
          terminal("Claim-check preflight retrieved " + clrLessons.length +
            " validated CLR lesson(s); ACI planning remains advisory.", "MEMORY");
          clrLessons.forEach(function (item) {
            var lesson = item && item.lesson;
            if (!lesson) return;
            terminal("Validated operational guidance [" + lesson.id + "]: " +
              String(lesson.prevention || lesson.title || "Review prior lesson")
                .slice(0, 260), "MEMORY-GUIDANCE");
          });
          var candidateCount = Array.isArray(coordinated.clr.candidateLessons)
            ? coordinated.clr.candidateLessons.length : 0;
          if (candidateCount)
            terminal(candidateCount + " unvalidated lesson candidate(s) withheld from operational guidance.",
              "MEMORY-CAUTION");
        } else {
          terminal("CLR retrieval unavailable for this claim-check; no CLR memory " +
            "is assumed. ACI planning continues independently.", "MEMORY-WARN");
        }
        var aciPlan = coordinated && coordinated.aci &&
          typeof coordinated.aci.action === "string"
          ? coordinated.aci : window.ApexACI.plan(aciCtx, aciStore.state);
        entry.aciAction = aciPlan.action;
        entry.aciBaselineAction = aciPlan.baselineAction;
        entry.aciPlanReason = aciPlan.reason || "reason unavailable";
        entry.aciRetrievedLessons = Array.isArray(aciPlan.lessons)
          ? aciPlan.lessons.slice(0, 3).map(function (lesson) {
            return { id: lesson.id || null, action: lesson.action || null,
              similarity: typeof lesson.similarity === "number"
                ? lesson.similarity : null };
          }) : [];
        entry.aciAppliedStrategyIds = aciPlan.appliedStrategyIds;
        aciSpecialistRecord = aciStore.captureInvestigation({
          id: entry.id, context: aciCtx, action: aciPlan.action,
          score: graded.score,
          appliedStrategyIds: aciPlan.appliedStrategyIds });
        if (aciSpecialistRecord && aciSpecialistRecord.persisted === true &&
            window.dispatchEvent && window.CustomEvent) {
          window.dispatchEvent(new window.CustomEvent(
            "apexvoidx-aci-investigation-recorded", { detail: {
              recordId: entry.id, action: aciSpecialistRecord.action,
              appliedStrategyCount: Array.isArray(
                aciSpecialistRecord.appliedStrategyIds)
                  ? aciSpecialistRecord.appliedStrategyIds.length : 0,
              persisted: true, origin: "native-core"
            } }));
        }
      }
    } catch (error) {
      recordComponentFailure("aci", "investigation-capture", "module-exception");
      /* ACI is advisory; grading proceeds on fixed policy. */
    }
    /* HODE binds the unchanged grade to the validated EF record.
       Source URLs/passages and search activity remain owner-reported;
       no remote content is fetched or authenticated here. Advisory;
       never alters the frozen grade. */
    try {
      if (window.ApexHODE) {
        entry.decision = window.ApexHODE.decisionRecord({
          recordId: entry.id, claim: claim, score: graded.score,
          band: graded.band, checks: graded.checks, filedAt: entry.filedAt,
          policyVersions: {
            grader: window.OddityGrader.VERSION || null,
            aci: window.ApexACI ? window.ApexACI.SPEC.version : null },
          counterEvidenceStatus: claimRecord.investigation.counterSearched
            ? "checked-agreeing" : "absent-unrecorded",
          evidence: claimRecord.evidence.map(function (item) {
            var source = claimRecord.sources.find(function (candidate) {
              return candidate.id === item.sourceId;
            });
            return {
              label: source ? source.name + " · " + source.url : "Unresolved source",
              stance: item.stance,
              sourceRole: source ? source.role : "unknown",
              passage: item.passage,
              provenance: "owner-reported capture; source content not independently authenticated"
            };
          })
        });
        if (entry.decision &&
            typeof window.ApexHODE.verifyDecisionRecord === "function") {
          var traceCheck = window.ApexHODE.verifyDecisionRecord(entry.decision);
          hodeTraceVerified = !!(traceCheck && traceCheck.ok === true);
        }
      }
    } catch (error) {
      recordComponentFailure("hode", "decision-record", "module-exception");
      /* Trace failure never blocks grading; absence is visible in Vault. */
    }
    try {
      var eventApi = window.ApexVaultEventStore;
      if (!eventApi || typeof eventApi.createStore !== "function")
        throw new Error("Production Vault event store unavailable.");
      var vaultEvents = eventApi.createStore(localStorage);
      var currentVault = vaultEvents.query();
      /* Set the state before serializing so the immutable event itself
         carries its persistence fact. A failed journal/projection commit
         must never claim a completed Core Loop. */
      entry.vaultPersisted = true;
      var commit = vaultEvents.append({
        type: "claim-filed",
        recordId: entry.id,
        at: entry.filedAt,
        idempotencyKey: "claim-filed:" + entry.id,
        payload: { record: entry }
      });
      if (!commit.ok) throw new Error(commit.reason || "Vault event commit failed.");
      vaultPersisted = true;
      /* AVX-003: never silently truncate the historical record.
         Warn at 450; at/over 500 keep everything and demand export. */
      if (commit.records.length >= 500) {
        terminal("Vault at " + commit.records.length + " verdicts: export a verified backup from Oddity Intelligence before archiving anything. Nothing was deleted.", "WARN");
      } else if (commit.records.length >= 450) {
        terminal("Vault at " + commit.records.length + "/500 verdicts: export soon; no verdict will be silently deleted.", "WARN");
      }
    } catch (error) {
      vaultPersisted = false;
      entry.vaultPersisted = false;
      recordComponentFailure("oddity-vault", "persist", "storage-write");
      terminal("Verdict graded but NOT filed: Vault storage failed. Free browser storage and run the claim check again.", "WARN");
    }
    if (vaultPersisted && hodeTraceVerified && entry.decision &&
        window.dispatchEvent && window.CustomEvent) {
      window.dispatchEvent(new window.CustomEvent(
        "apexvoidx-hode-decision-recorded", { detail: {
          recordId: entry.id, decisionId: entry.decision.id,
          traceSha256: entry.decision.traceSha256,
          evidenceStatus: entry.decision.evidenceStatus,
          counterEvidenceStatus: entry.decision.counterEvidenceStatus,
          traceVerified: true, origin: "native-core"
        } }));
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
      var vaultStatus = entry.vaultPersisted === true
        ? "Vault: SAVED to this browser."
        : "Vault: NOT SAVED. No Vault record exists for this result.";
      var sourceStatus = "Source type, stance, corroboration and inspection are operator-reported inputs; " +
        "source content and independence are not authenticated.";
      var gradeStatus = "The frozen grade is a probability estimate, not source-authentication confidence or verified truth.";
      var passageStatus = entry.claimRecord.evidence.length + " passage(s) recorded; counter-search " +
        (entry.claimRecord.investigation.counterSearched
          ? "owner-reported as performed" : "not recorded") + ".";
      var bayesStatus = entry.bayesianAssessment
        ? "Bayesian evidence posterior " +
          (entry.bayesianAssessment.posteriorProbability * 100).toFixed(2) +
          "% from prior " +
          (entry.bayesianAssessment.priorProbability * 100).toFixed(2) +
          "%; policy " + entry.bayesianAssessment.policyStatus +
          "; non-neutral LRs " + entry.bayesianAssessment.nonNeutralLikelihoodRatios +
          ". This is separate from the frozen grade."
        : "Bayesian evidence update unavailable; frozen grade is unchanged.";
      var resultSummary = gradeStatus + " Evidence state: " +
        entry.claimRecord.evidenceState + ". " + passageStatus + " " +
        bayesStatus + " " + vaultStatus + " " + sourceStatus + " Checks: " + checkText +
        (entry.aciAction ? ". ACI next action: " + entry.aciAction +
          " (advisory; does not alter the frozen grade)." : "");
      return {
        results: [{
          title: "Frozen evidence grade: " + entry.score + "/100 · " + entry.band,
          summary: resultSummary,
          date: new Date(entry.filedAt).toLocaleDateString("en-CA") + " · " + entry.subject,
          url: "intelligence/#vault-title",
          linkLabel: entry.vaultPersisted === true
            ? "Open filed verdict in Vault" : "Open Vault status (result was not saved)"
        }],
        summary: "Frozen probability estimate " + entry.score + "/100 (" + entry.band +
          "); evidence state " + entry.claimRecord.evidenceState + "; " +
          (entry.vaultPersisted === true
            ? "saved to the local Vault."
            : "NOT saved to the local Vault; no completed Vault filing is claimed.")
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

  async function recordScan(mode, query, summary, results) {
    var item = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      scannedAt: new Date().toISOString(),
      mode: mode,
      query: query,
      summary: summary,
      resultCount: results.length
    };
    history.unshift(item);
    history = history.slice(0, HISTORY_LIMIT);
    var saved = await saveHistory();
    if (!saved) recordComponentFailure("oddity-scanner", "history-save",
      "storage-write", mode);
    if (saved && window.dispatchEvent && window.CustomEvent) {
      try {
        window.dispatchEvent(new window.CustomEvent(
          "apexvoidx-scanner-operation-recorded", { detail: {
            scanId: item.id, scannedAt: item.scannedAt, mode: item.mode,
            resultCount: item.resultCount, historySaved: true
          } }));
      } catch (e) { /* local Scanner history remains authoritative */ }
    }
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
  }

  async function executeScan() {
    var mode = elements.mode.value;
    var query = elements.query.value.trim();
    var profile = elements.profile.value;
    clearFieldErrors();
    try {
      /* Load advisory memory/reliability code before taking the writer lock.
         A slow network must never extend the elected mutation window. */
      var scannerRuntime = await ensureScannerRuntime();
      var election = window.ApexVoidXWriterElectionInstance;
      if (!election || typeof election.withWriter !== "function")
        throw new Error("Shared Design A writer election is unavailable; Scanner mutations are disabled.");
      await election.withWriter(async function () {
      if ((mode === "log_lookup" || mode === "copycat_check") && !statusLogReady) {
        throw new Error("Status data has not loaded. Wait for the log source or reload the page.");
      }
      /* Retrieve relevant operational lessons before each valid Scanner
         operation. This is advisory only and never changes the grader,
         selected mode, or Scanner result. */
      try {
        if (mode !== "claim_check" && scannerExperienceBridge &&
            typeof scannerExperienceBridge.beginOperation === "function") {
          var memoryPreflight = scannerExperienceBridge.beginOperation({
            description: "Run Oddity Scanner mode " + mode,
            component: "oddity-scanner",
            tags: ["scanner", mode]
          });
          if (memoryPreflight && memoryPreflight.ok) {
            var operationMemory = memoryPreflight.operation || {};
            var recalledLessons = Array.isArray(operationMemory.lessons)
              ? operationMemory.lessons : [];
            var nativeGuidance = memoryPreflight.governance &&
              memoryPreflight.governance.ok &&
              Array.isArray(memoryPreflight.governance.matches)
                ? memoryPreflight.governance.matches : [];
            var recalled = recalledLessons.length + nativeGuidance.length;
            var kernelCount = memoryPreflight.kernel &&
              memoryPreflight.kernel.ok &&
              Array.isArray(memoryPreflight.kernel.matches)
                ? memoryPreflight.kernel.matches.length : 0;
            terminal("APEXVOIDX native memory: " + kernelCount +
              " related prior experience record(s); " +
              nativeGuidance.length + " validated APEXVOIDX prevention lesson(s); " +
              recalledLessons.length + " legacy CLR lessons. All guidance is advisory.", "MEMORY");
            nativeGuidance.forEach(function (item) {
              var lesson = item && item.lesson;
              if (!lesson) return;
              terminal("APEXVOIDX validated operational guidance [" + lesson.id + "]: " +
                String(lesson.prevention || lesson.title || "Review prior lesson")
                  .slice(0, 260), "APEXVOIDX-GUIDANCE");
            });
            recalledLessons.forEach(function (item) {
              var lesson = item && item.lesson;
              if (!lesson) return;
              terminal("Legacy CLR validated guidance [" + lesson.id + "]: " +
                String(lesson.prevention || lesson.title || "Review prior lesson")
                  .slice(0, 260), "MEMORY-GUIDANCE");
            });
            var withheld = Array.isArray(operationMemory.candidateLessons)
              ? operationMemory.candidateLessons.length : 0;
            if (withheld)
              terminal(withheld + " unvalidated operational lesson candidate(s) withheld from guidance.",
                "MEMORY-CAUTION");
          } else {
            terminal("Operational memory unavailable; proceeding without CLR retrieval. " +
              "No memory result is assumed and scan policy is unchanged.", "MEMORY-WARN");
          }
        }
      } catch (memoryError) { /* retrieval failure never blocks a scan */ }
      var outcome = runMode(mode, query, profile);
      renderResults(outcome.results, mode === "copycat_check"
        ? "No likely phrase overlap in the local status log."
        : "No matching records.");
      await recordScan(mode, query, outcome.summary, outcome.results);
      terminal(mode + ": " + outcome.summary, "OK");
      if (!scannerRuntime.ok) {
        terminal("Core scan completed without optional native memory/reliability modules. No unavailable guidance was used.", "MODULE-WARN");
      }
      });
    } catch (error) {
      var failureClass = /Status data has not loaded/.test(error.message)
        ? "dependency-unavailable"
        : (/Enter a phrase|username|phrase|claim|Source link/.test(error.message)
          ? "input-validation" : "execution-error");
      recordComponentFailure("oddity-scanner", "execute-scan",
        failureClass, mode);
      terminal(error.message, "ERROR");
      if (/username/i.test(error.message)) {
        showFieldError(elements.profile, elements.profileError, error.message);
        elements.profile.focus();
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
    [elements.claimUrl, elements.claimPassage, elements.claimSourceInspected].forEach(function (field) {
      field.required = mode === "claim_check";
    });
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

  function focusIfVisible(target) {
    if (!target || typeof target.focus !== "function" || !target.isConnected ||
        target.closest("[hidden]") || !target.getClientRects().length) return false;
    try { target.focus({ preventScroll: true }); }
    catch (e) { target.focus(); }
    return true;
  }

  function setMobileMenuOpen(open, restoreFocus) {
    elements.nav.classList.toggle("is-open", open);
    elements.menuButton.setAttribute("aria-expanded", open ? "true" : "false");
    elements.menuButton.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    elements.menuButton.textContent = open ? "Close" : "Menu";
    elements.nav.setAttribute("aria-hidden", open ? "false" :
      (window.matchMedia && window.matchMedia("(max-width: 760px)").matches ? "true" : "false"));
    if (!open && restoreFocus) focusIfVisible(elements.menuButton);
  }

  function setDrawerOpen(open, focusSearch) {
    if (open && elements.drawer.hidden) {
      drawerReturnFocus = document.activeElement;
      if (!drawerReturnFocus || drawerReturnFocus === document.body) drawerReturnFocus = elements.heroButton;
    }
    elements.drawer.hidden = !open;
    elements.drawer.setAttribute("aria-hidden", open ? "false" : "true");
    [elements.scannerButton, elements.searchButton, elements.heroButton].forEach(function (button) {
      button.setAttribute("aria-expanded", open ? "true" : "false");
    });
    if (open) {
      if (!scannerExperienceBridge && !scannerRuntimePromise) {
        terminal("Loading local Scanner intelligence modules…", "LOAD");
        ensureScannerRuntime();
      }
      if (focusSearch) setMode("log_lookup");
      var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      elements.drawer.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
      window.setTimeout(function () { focusIfVisible(elements.query); }, 0);
    } else {
      var target = drawerReturnFocus;
      drawerReturnFocus = null;
      if (!focusIfVisible(target)) focusIfVisible(elements.heroButton);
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
    var transfer = window.ApexVoidXScannerHistoryTransfer;
    if (!transfer || typeof transfer.merge !== "function")
      throw new Error("Shared Scanner history validator is unavailable.");
    var merged = transfer.merge(history, payload);
    history = merged.history;
    if (!await saveHistory(merged.history)) throw new Error("Import was validated but could not be saved to localStorage.");
    terminal("Imported " + merged.added + " new history record(s); " +
      merged.duplicates + " exact duplicate(s) retained once.", "OK");
  }

  function bindEvents() {
    elements.scannerButton.addEventListener("click", function () { setDrawerOpen(elements.drawer.hidden); });
    elements.searchButton.addEventListener("click", function () { setDrawerOpen(true, true); });
    elements.heroButton.addEventListener("click", function () { setDrawerOpen(elements.drawer.hidden); });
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
    elements.clearButton.addEventListener("click", async function () {
      if (!history.length) { terminal("History is already empty."); return; }
      if (!window.confirm("Clear all local scan history? This cannot be undone.")) return;
      var election = window.ApexVoidXWriterElectionInstance;
      if (!election || typeof election.withWriter !== "function") {
        terminal("Could not clear local history: shared Design A writer election is unavailable.", "ERROR");
        return;
      }
      try {
        await election.withWriter(function () {
          localStorage.removeItem(HISTORY_KEY);
          if (localStorage.getItem(HISTORY_KEY) !== null)
            throw new Error("Scanner history removal did not verify.");
        });
        history = [];
        renderHistory();
        updateTelemetry();
        renderResults([], "History cleared.");
        terminal("Local scan history cleared.");
      } catch (error) {
        terminal("Could not clear local history: " + error.message, "ERROR");
      }
    });
    elements.menuButton.addEventListener("click", function () {
      setMobileMenuOpen(!elements.nav.classList.contains("is-open"), false);
    });
    elements.nav.addEventListener("click", function (event) {
      // Ordinary navigation links close the mobile menu. In-page Scanner
      // actions keep it open so the drawer can return focus to their visible
      // disclosure trigger when it closes.
      var navigationLink = event.target && event.target.closest
        ? event.target.closest("a") : null;
      if (navigationLink && elements.nav.classList.contains("is-open"))
        setMobileMenuOpen(false, false);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (!elements.drawer.hidden) {
        setDrawerOpen(false);
        return;
      }
      // Dropdown disclosures handle Escape themselves so they can restore
      // focus to the exact disclosure button before the mobile nav closes.
      if (document.querySelector(".dd.open")) return;
      if (elements.nav.classList.contains("is-open")) setMobileMenuOpen(false, true);
    });
  }

  function boot() {
    elements = {
      drawer: byId("oddity-scanner-drawer"),
      writerStatus: byId("writer-status"),
      runButton: byId("scanner-run-button"),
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
      claimUrl: byId("claim-url"),
      claimPassage: byId("claim-passage"),
      claimSourceQuery: byId("claim-source-query"),
      claimStance: byId("claim-stance"),
      claimSourceInspected: byId("claim-source-inspected"),
      claimCounterSearched: byId("claim-counter-searched"),
      claimCounterQuery: byId("claim-counter-query"),
      claimCounterUrl: byId("claim-counter-url"),
      claimCounterSource: byId("claim-counter-source"),
      claimCounterPassage: byId("claim-counter-passage"),
      claimCorroboration: byId("claim-corroboration"),
      claimExtraordinary: byId("claim-extraordinary"),
      claimFlags: byId("claim-flags"),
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
    function updateWriterStatus(state) {
      var writable = !!state && state.state === "writer";
      var messages = {
        writer:"This tab is the active browser-local writer. Other same-origin tabs are read-only.",
        reader:"This tab is read-only. Another tab is the active writer; scanner writes are disabled.",
        refreshing:"Writer ownership changed. This tab is reloading to refresh saved state before writes are enabled.",
        unsupported:"Safe writer election is unavailable. Scanner writes are disabled.",
        pending:"Writer election is pending. Scanner writes are disabled.",
        stopped:"Writer election is stopped. Scanner writes are disabled."
      };
      var current = state && state.state || "unsupported";
      elements.writerStatus.textContent = messages[current] || messages.unsupported;
      elements.writerStatus.setAttribute("data-writer-state",current);
      elements.runButton.disabled = !writable;
      elements.importButton.disabled = !writable;
      elements.importFile.disabled = !writable;
      elements.clearButton.disabled = !writable;
      elements.exportButton.disabled = current === "refreshing";
    }
    var writerElection = window.ApexVoidXWriterElectionInstance;
    if (writerElection && typeof writerElection.subscribe === "function") {
      writerElection.subscribe(updateWriterStatus);
      writerElection.whenReady().then(updateWriterStatus).catch(function () {
        updateWriterStatus({state:"unsupported"});
      });
    } else {
      updateWriterStatus({state:"unsupported"});
    }
    var isMobileNav = window.matchMedia && window.matchMedia("(max-width: 760px)").matches;
    elements.nav.setAttribute("aria-hidden", isMobileNav ? "true" : "false");
    elements.menuButton.setAttribute("aria-expanded", "false");
    elements.menuButton.setAttribute("aria-label", "Open menu");
    elements.menuButton.textContent = "Menu";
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
