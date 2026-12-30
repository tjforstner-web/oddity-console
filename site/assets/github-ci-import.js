/* Owner-triggered, read-only import of public GitHub Actions summaries.
   No token, repository writes, PR comments, logs, artifacts or source files.
   This module makes no request until importRecent() is explicitly called. */
(function (root) {
  "use strict";

  var REPOSITORY = "tjforstner-web/oddity-console";
  var ENDPOINT = "https://api.github.com/repos/" + REPOSITORY +
    "/actions/runs?per_page=20";
  var MAX_RUNS = 20;
  var CONCLUSIONS = ["success", "failure", "cancelled", "skipped",
    "neutral", "timed_out", "action_required", "stale", "startup_failure"];

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function safeToken(value, max, fallback) {
    if (typeof value !== "string") return fallback;
    var clean = value.replace(/[^A-Za-z0-9._/-]/g, "_").slice(0, max);
    return clean || fallback;
  }
  function validSha(value) {
    return typeof value === "string" && /^[a-f0-9]{40}$/i.test(value);
  }
  function outcomeFor(conclusion) {
    if (conclusion === "success") return "success";
    if (["failure", "timed_out", "startup_failure"].indexOf(conclusion) >= 0)
      return "failure";
    return "neutral";
  }
  function buildEvent(run) {
    if (!isObject(run) || !Number.isSafeInteger(run.id) || run.id <= 0 ||
        !isObject(run.repository) ||
        run.repository.full_name !== REPOSITORY ||
        (run.run_attempt !== undefined &&
          (!Number.isSafeInteger(run.run_attempt) || run.run_attempt < 1)) ||
        run.status !== "completed" ||
        CONCLUSIONS.indexOf(run.conclusion) < 0 ||
        !validSha(run.head_sha) ||
        typeof run.created_at !== "string" || run.created_at.length > 40 ||
        !Number.isFinite(Date.parse(run.created_at)))
      return null;

    var branch = safeToken(run.head_branch, 48, "unknown");
    var eventType = safeToken(run.event, 32, "unknown").toLowerCase();
    var workflow = safeToken(run.name, 52, "workflow");
    var conclusion = run.conclusion;
    var attempt = run.run_attempt === undefined ? 1 : run.run_attempt;
    var sha = run.head_sha.toLowerCase();
    return {
      id: "github-actions-run:" + String(run.id) + ":attempt:" + attempt,
      category: "development",
      title: "GitHub Actions completed: " + workflow,
      detail: "Public GitHub Actions run " + run.id +
        "; repository " + REPOSITORY +
        "; workflow " + workflow +
        "; branch " + branch +
        "; commit " + sha.slice(0, 12) +
        "; event " + eventType +
        "; attempt " + attempt +
        "; conclusion " + conclusion +
        "; created " + run.created_at +
        ". Owner-triggered read-only summary; no source files, artifacts, comments or logs were fetched.",
      component: "github-actions",
      tags: ["github-actions", "ci", "workflow:" + workflow,
        "branch:" + branch, "event:" + eventType,
        "attempt:" + attempt, "conclusion:" + conclusion,
        "commit:" + sha.slice(0, 12)],
      outcome: outcomeFor(conclusion),
      relatedId: sha
    };
  }

  function createImporter(options) {
    options = isObject(options) ? options : {};
    var fetchFn = options.fetch;
    var capture = options.capture;
    var AbortControllerCtor = options.AbortController === null
      ? null : (options.AbortController || (root && root.AbortController));
    var timeoutMs = Number.isInteger(options.timeoutMs) &&
      options.timeoutMs >= 1000 && options.timeoutMs <= 60000
        ? options.timeoutMs : 15000;
    var busy = false;
    function recordImportFailure(phase, failureClass) {
      try {
        if (!root || typeof root.dispatchEvent !== "function" ||
            typeof root.CustomEvent !== "function") return;
        root.dispatchEvent(new root.CustomEvent("apexvoidx-component-failure", {
          detail: {
            component: "github-actions-import",
            phase: phase,
            failureClass: failureClass
          }
        }));
      } catch (_) { /* Import result remains visible to its caller. */ }
    }

    async function importRecent() {
      if (busy) {
        recordImportFailure("already-running", "input-validation");
        return { ok: false, reason: "GitHub Actions import is already running" };
      }
      if (typeof fetchFn !== "function") {
        recordImportFailure("fetch-unavailable", "dependency-unavailable");
        return { ok: false, reason: "browser fetch is unavailable" };
      }
      if (typeof capture !== "function") {
        recordImportFailure("capture-unavailable", "dependency-unavailable");
        return { ok: false, reason: "APEXVOIDX experience capture is unavailable" };
      }
      busy = true;
      var controller = null;
      var timeout = null;
      try {
        if (typeof AbortControllerCtor === "function")
          controller = new AbortControllerCtor();
        var rejectDeadline;
        var deadline = new Promise(function (_, reject) {
          rejectDeadline = reject;
        });
        timeout = setTimeout(function () {
          if (controller) {
            try { controller.abort(); } catch (ignored) {}
          }
          rejectDeadline(new Error(
            "GitHub request timed out; no event was imported."));
        }, timeoutMs);
        var request = fetchFn(ENDPOINT, {
          method: "GET",
          headers: {
            "Accept": "application/vnd.github+json"
          },
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          referrerPolicy: "no-referrer",
          signal: controller ? controller.signal : undefined
        });
        var response = await Promise.race([
          Promise.resolve(request), deadline
        ]);
        if (!response || response.ok !== true) {
          var status = response && Number.isInteger(response.status)
            ? response.status : "unknown";
          throw new Error(status === 403
            ? "GitHub refused the public request (rate limit or access policy); no event was imported."
            : "GitHub public API request failed with HTTP status " + status + ".");
        }
        var payload = await Promise.race([
          Promise.resolve(response.json()), deadline
        ]);
        if (!isObject(payload) || !Array.isArray(payload.workflow_runs))
          throw new Error("GitHub returned an unexpected workflow-runs response.");
        var runs = payload.workflow_runs.slice(0, MAX_RUNS);
        var scanned = runs.length, accepted = 0, committed = 0, queued = 0, skipped = 0, failed = 0;
        var reasons = [];
        for (var i = 0; i < runs.length; i++) {
          var event = buildEvent(runs[i]);
          if (!event) { skipped++; continue; }
          try {
            var result = capture(event);
            if (!result || result.ok !== true) {
              failed++;
              if (reasons.length < 3)
                reasons.push(String(result && result.reason ||
                  "APEXVOIDX rejected workflow event").slice(0, 160));
            } else {
              accepted++;
              if (result.status === "queued") queued++;
              else if (result.status === "committed") committed++;
            }
          } catch (error) {
            failed++;
            if (reasons.length < 3)
              reasons.push(String(error && error.message || error).slice(0, 160));
          }
        }
        if (failed > 0)
          recordImportFailure("event-capture", "execution-error");
        return {
          ok: failed === 0,
          repository: REPOSITORY,
          scanned: scanned,
          accepted: accepted,
          committed: committed,
          queued: queued,
          skipped: skipped,
          failed: failed,
          note: "Only completed public run summaries were considered. Stable run IDs make repeated imports idempotent in APEXVOIDX storage.",
          reason: reasons.length ? reasons.join("; ") : null
        };
      } catch (error) {
        recordImportFailure("public-api-request", "execution-error");
        return {
          ok: false, scanned: 0, accepted: 0, committed: 0, queued: 0, skipped: 0, failed: 0,
          reason: String(error && error.name === "AbortError"
            ? "GitHub request timed out; no event was imported."
            : error && error.message || "GitHub import failed").slice(0, 240)
        };
      } finally {
        if (timeout !== null) clearTimeout(timeout);
        busy = false;
      }
    }

    return { importRecent: importRecent };
  }

  var api = {
    REPOSITORY: REPOSITORY,
    ENDPOINT: ENDPOINT,
    buildEvent: buildEvent,
    createImporter: createImporter
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ApexGitHubCiImporter = api;
})(typeof window !== "undefined" ? window : globalThis);
