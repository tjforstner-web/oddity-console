/* ApexVoidX experience bridge.
   Projects minimal, redacted operational outcomes into the existing
   CLR ledger. ACI remains the owner of claim/policy learning;
   Native Browsing remains the owner of task evidence and task metrics.
   This bridge does not copy claim text, source passages, URLs or secrets. */
(function (root) {
  "use strict";
  var KEY = "apexvoidx-clr-ledger-v1";
  var PIN = "apexvoidx-clr-pin-v1";
  var QUARANTINE = KEY + "-quarantine";
  var PENDING = KEY + "-pending";
  var PENDING_QUARANTINE = KEY + "-pending-quarantine";
  var QUEUE_KEY = "apexvoidx-experience-bridge-v1";
  var QUEUE_QUARANTINE = QUEUE_KEY + "-quarantine";
  var QUEUE_VERSION = "seb-v2";
  var MAX_QUEUE_EVENTS = 300;
  var MAX_QUEUE_DETAIL = 1200;
  var CATEGORIES = ["scan", "investigation", "development", "bug",
    "bug-fix", "security-audit", "performance", "failure", "success",
    "user-correction", "evaluation", "audio", "offline", "near-failure",
    "recovery", "operation"];
  var OUTCOMES = ["success", "failure", "near-failure", "neutral"];

  function isObject(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function boundedText(v, max) {
    return typeof v === "string" && v.trim().length > 0
      ? v.trim().slice(0, max) : "";
  }
  function boundedCount(v) {
    return Number.isSafeInteger(v) && v >= 0 ? v : 0;
  }

  function createBridge(options) {
    options = isObject(options) ? options : {};
    var storage = options.storage || (root && root.localStorage);
    var target = options.eventTarget || root;
    var resilience = options.resilience || (root && root.ApexResilience);
    var nativeBrowsing = options.nativeBrowsing || (root && root.ApexNativeBrowsing);
    var aci = options.aci || (root && root.ApexACI);
    var hode = options.hode || (root && root.ApexHODE);
    var EventCtor = options.CustomEvent || (root && root.CustomEvent);
    var learningKernel = options.learningKernel ||
      (root && root.ApexLearningKernel &&
       typeof root.ApexLearningKernel.createKernel === "function"
        ? root.ApexLearningKernel.createKernel({
            storage: storage, resilience: resilience,
            hode: options.hode || (root && root.ApexHODE)
          }) : null);
    var learningGovernance = options.learningGovernance ||
      (root && root.ApexLearningGovernance &&
       typeof root.ApexLearningGovernance.createGovernance === "function"
        ? root.ApexLearningGovernance.createGovernance({
            storage: storage, hode: options.hode || (root && root.ApexHODE),
            learningKernel: learningKernel
          }) : null);
    var requireKernel = options.requireKernel === true;
    var attached = false;

    function quarantine(raw) {
      try {
        if (storage && !storage.getItem(QUARANTINE))
          storage.setItem(QUARANTINE, raw);
      } catch (e) { /* preserve original; never overwrite on failure */ }
    }

    function validState(state, pin) {
      if (!isObject(state) || !isObject(pin) ||
          !Number.isInteger(pin.length) || pin.length < 0 ||
          typeof pin.head !== "string" ||
          typeof pin.lessonsDigest !== "string" ||
          state.length !== pin.length || state.head !== pin.head ||
          state.lessonsDigest !== pin.lessonsDigest) return false;
      var verifier = resilience.createLedger();
      var imported = verifier.importState(state);
      return !!(imported && imported.ok === true &&
        verifier.verify && verifier.verify().ok === true);
    }

    function recoverPending() {
      var pendingRaw;
      try { pendingRaw = storage.getItem(PENDING); }
      catch (e) { return { ok: false, reason: "CLR pending-state read failed" }; }
      if (!pendingRaw) return { ok: true, recovered: false };
      var pending;
      try { pending = JSON.parse(pendingRaw); }
      catch (e) {
        try {
          if (!storage.getItem(PENDING_QUARANTINE))
            storage.setItem(PENDING_QUARANTINE, pendingRaw);
        } catch (ignored) {}
        return { ok: false, reason: "pending CLR transaction unreadable; preserved" };
      }
      if (!pending || !validState(pending.state, pending.pin)) {
        try {
          if (!storage.getItem(PENDING_QUARANTINE))
            storage.setItem(PENDING_QUARANTINE, pendingRaw);
        } catch (ignored) {}
        return { ok: false, reason: "pending CLR transaction invalid; preserved" };
      }
      /* Pending is written before either live key. If a previous write
         stopped halfway, replaying this verified transaction is safe. */
      try {
        storage.setItem(KEY, JSON.stringify(pending.state));
        storage.setItem(PIN, JSON.stringify(pending.pin));
        storage.removeItem(PENDING);
        return { ok: true, recovered: true };
      } catch (e) {
        return { ok: false, reason: "CLR transaction recovery deferred: " +
          String(e && e.message || e).slice(0, 100) };
      }
    }

    function queueEventId() {
      return "exp-" + Date.now().toString(36) + "-" +
        Math.random().toString(36).slice(2, 10);
    }

    function validQueuedEvent(event) {
      return isObject(event) && boundedText(event.id, 120) === event.id &&
        CATEGORIES.indexOf(event.category) >= 0 &&
        boundedText(event.title, 240) === event.title &&
        boundedText(event.detail, MAX_QUEUE_DETAIL) === event.detail &&
        boundedText(event.component, 120) === event.component &&
        Array.isArray(event.tags) && event.tags.length <= 12 &&
        event.tags.every(function (tag) {
          return boundedText(tag, 64) === tag;
        }) && OUTCOMES.indexOf(event.outcome) >= 0 &&
        boundedText(event.at, 40) === event.at &&
        isFinite(Date.parse(event.at)) &&
        (event.relatedId === null || boundedText(event.relatedId, 120) === event.relatedId);
    }

    function readQueue() {
      if (!storage) return { ok: false, reason: "experience queue storage unavailable", events: [] };
      var raw;
      try { raw = storage.getItem(QUEUE_KEY); }
      catch (e) { return { ok: false, reason: "experience queue read failed", events: [] }; }
      if (!raw) return { ok: true, events: [] };
      try {
        var parsed = JSON.parse(raw);
        if (!isObject(parsed) || parsed.version !== QUEUE_VERSION ||
            !Array.isArray(parsed.events) ||
            parsed.events.length > MAX_QUEUE_EVENTS ||
            !parsed.events.every(validQueuedEvent))
          throw new Error("invalid queue envelope");
        return { ok: true, events: parsed.events };
      } catch (e) {
        try {
          if (!storage.getItem(QUEUE_QUARANTINE))
            storage.setItem(QUEUE_QUARANTINE, raw);
        } catch (ignored) {}
        return { ok: false, reason: "experience queue invalid; original preserved in quarantine", events: [] };
      }
    }

    function writeQueue(events) {
      if (!storage || !Array.isArray(events) || events.length > MAX_QUEUE_EVENTS)
        return false;
      try {
        if (!events.length) storage.removeItem(QUEUE_KEY);
        else storage.setItem(QUEUE_KEY, JSON.stringify({
          version: QUEUE_VERSION, events: events
        }));
        return true;
      } catch (e) { return false; }
    }

    function normalizeQueueEvent(raw) {
      if (!isObject(raw) || CATEGORIES.indexOf(raw.category) < 0)
        return null;
      function clean(value, max) {
        return typeof value === "string" && value.trim().length > 0 &&
          value.trim().length <= max ? value.trim() : null;
      }
      var title = clean(raw.title, 240);
      var detail = clean(raw.detail, MAX_QUEUE_DETAIL);
      var component = clean(raw.component, 120);
      var id = raw.id === undefined ? queueEventId() : clean(raw.id, 120);
      if (!title || !detail || !component || !id) return null;
      if (raw.tags !== undefined && raw.tags !== null &&
          !Array.isArray(raw.tags)) return null;
      var tags = Array.isArray(raw.tags) ? raw.tags.slice() : [];
      if (tags.length > 12) return null;
      tags = tags.map(function (tag) { return clean(tag, 64); });
      if (tags.some(function (tag) { return !tag; })) return null;
      var outcome = raw.outcome === undefined ? "neutral" : raw.outcome;
      if (OUTCOMES.indexOf(outcome) < 0) return null;
      var relatedId = raw.relatedId == null ? null : clean(raw.relatedId, 120);
      if (raw.relatedId != null && !relatedId) return null;
      return {
        id: id, category: raw.category, title: title, detail: detail,
        component: component, tags: tags, outcome: outcome,
        relatedId: relatedId, at: new Date().toISOString()
      };
    }

    function enqueue(raw) {
      var event = normalizeQueueEvent(raw);
      if (!event) return { ok: false, reason: "invalid or oversized experience event" };
      var queue = readQueue();
      if (!queue.ok) return queue;
      if (queue.events.some(function (existing) { return existing.id === event.id; }))
        return { ok: true, duplicate: true, queued: false };
      if (queue.events.length >= MAX_QUEUE_EVENTS)
        return { ok: false, reason: "experience queue full; drain before adding more" };
      queue.events.push(event);
      if (!writeQueue(queue.events))
        return { ok: false, reason: "experience queue persistence failed" };
      return { ok: true, queued: true, id: event.id };
    }

    function dispatchLedgerUpdated() {
      try {
        if (target && typeof target.dispatchEvent === "function" && EventCtor)
          target.dispatchEvent(new EventCtor("apexvoidx-clr-updated"));
      } catch (e) { /* persistence is authoritative; refresh is best-effort */ }
    }

    function openLedger() {
      if (!storage || !resilience || typeof resilience.createLedger !== "function")
        return { ok: false, reason: "storage or CLR unavailable" };
      var recovered = recoverPending();
      if (!recovered.ok) return recovered;
      var ledger = resilience.createLedger();
      var raw;
      try { raw = storage.getItem(KEY); }
      catch (e) { return { ok: false, reason: "CLR storage read failed" }; }
      if (raw) {
        try {
          var parsed = JSON.parse(raw);
          var pin = null;
          try { pin = JSON.parse(storage.getItem(PIN) || "null"); }
          catch (e) { return { ok: false, reason: "CLR integrity pin read failed" }; }
          if (pin && (!Number.isInteger(pin.length) ||
              typeof pin.head !== "string" ||
              typeof pin.lessonsDigest !== "string" ||
              parsed.length < pin.length ||
              (parsed.length === pin.length && parsed.head !== pin.head) ||
              (pin.length > 0 && Array.isArray(parsed.events) &&
                (!parsed.events[pin.length - 1] ||
                 parsed.events[pin.length - 1].hash !== pin.head)) ||
              (pin.lessonsDigest && parsed.lessonsDigest !== pin.lessonsDigest))) {
            quarantine(raw);
            return { ok: false, reason: "pinned CLR state mismatch; preserved in quarantine" };
          }
          var imported = ledger.importState(parsed);
          if (!imported || imported.ok !== true) {
            quarantine(raw);
            return { ok: false, reason: imported && imported.reason ||
              "CLR chain invalid; preserved in quarantine" };
          }
        } catch (e) {
          quarantine(raw);
          return { ok: false, reason: "CLR state unreadable; preserved in quarantine" };
        }
      }
      ledger.seedHistorical();
      return { ok: true, ledger: ledger, restored: !!raw,
        recovered: recovered.recovered === true };
    }

    function persist(ledger) {
      try {
        var verification = ledger.verify();
        if (!verification || verification.ok !== true)
          return { ok: false, reason: "CLR chain verification failed" };
        var exported = ledger.exportState().state;
        var pin = { length: exported.length, head: exported.head,
          lessonsDigest: exported.lessonsDigest };
        var transaction = JSON.stringify({ state: exported, pin: pin });
        /* The pending envelope is the commit record. It makes interrupted
           two-key writes recoverable without weakening the integrity pin. */
        storage.setItem(PENDING, transaction);
        storage.setItem(KEY, JSON.stringify(exported));
        storage.setItem(PIN, JSON.stringify(pin));
        storage.removeItem(PENDING);
        return { ok: true, length: exported.length, head: exported.head };
      } catch (e) {
        return { ok: false, reason: "CLR persistence deferred; recoverable transaction retained: " +
          String(e && e.message || e).slice(0, 100) };
      }
    }

    function drainQueue(notify) {
      var queue = readQueue();
      if (!queue.ok) return { ok: false, accepted: 0, remaining: 0, reason: queue.reason };
      if (!queue.events.length)
        return { ok: true, status: "empty", accepted: 0, remaining: 0 };
      var ready = [], keep = [];
      queue.events.forEach(function (event) {
        if (learningKernel && typeof learningKernel.capture === "function") {
          var canonical = learningKernel.capture(event);
          if (!canonical || canonical.ok !== true) {
            keep.push(event);
            return;
          }
        } else if (requireKernel) {
          keep.push(event);
          return;
        }
        ready.push(event);
      });
      if (!ready.length)
        return { ok: false, status: "queued", accepted: 0,
          remaining: keep.length,
          reason: "APEXVOIDX Learning Kernel unavailable; events remain queued" };
      var opened = openLedger();
      if (!opened.ok)
        return { ok: false, status: "queued", accepted: 0,
          remaining: queue.events.length,
          reason: opened.reason || "CLR unavailable" };
      var accepted = 0, added = 0;
      ready.forEach(function (event) {
        var marker = "experience-bridge:" + event.id;
        var evidenceRef = marker + (event.relatedId
          ? "|related-record:" + event.relatedId : "");
        var already = opened.ledger._events().some(function (stored) {
          return stored.evidenceRef === evidenceRef;
        });
        if (already) { accepted++; return; }
        var result;
        try {
          result = opened.ledger.capture({
            category: event.category, title: event.title,
            detail: event.detail, component: event.component,
            tags: event.tags, outcome: event.outcome,
            evidenceRef: evidenceRef
          });
        } catch (e) { result = { ok: false }; }
        if (result && result.ok === true) {
          accepted++; added++;
        } else keep.push(event);
      });
      if (added) {
        var saved = persist(opened.ledger);
        if (!saved.ok)
          return { ok: false, status: "queued", accepted: 0,
            remaining: queue.events.length,
            reason: saved.reason || "CLR commit failed" };
      }
      if (!writeQueue(keep))
        return { ok: false, status: "queued", accepted: 0,
          remaining: queue.events.length,
          reason: "experience queue acknowledgement failed" };
      if (accepted && notify !== false) dispatchLedgerUpdated();
      return { ok: true, status: keep.length ? "queued" : "committed",
        accepted: accepted, remaining: keep.length };
    }

    /* Read-only cross-system preflight. CLR and ACI remain the
       authoritative learners. Failure in either one never blocks
       the other, and returned ACI metadata is bounded. */
    function prepareOperation(input) {
      var raw = isObject(input) ? input : {};
      var result = { ok: false, clr: null, aci: null, kernel: null,
        governance: null, queue: null,
        note: "Learning preflight is advisory; core operation remains authoritative." };
      /* Drain durable pending events before querying the kernel so the
         current operation can retrieve the newest committed experience. */
      try {
        result.queue = drainQueue(false);
      } catch (e) {
        result.queue = { ok: false,
          reason: "pending experience drain unavailable" };
      }
      if (learningKernel && typeof learningKernel.retrieve === "function") {
        try {
          result.kernel = learningKernel.retrieve({
            component: boundedText(raw.component, 120),
            tags: Array.isArray(raw.tags) ? raw.tags.slice(0, 12) : [],
            text: boundedText(raw.description, 500),
            limit: 10
          });
        } catch (e) {
          result.kernel = { ok: false, reason: "native kernel retrieval unavailable" };
        }
      } else if (requireKernel) {
        result.kernel = { ok: false, reason: "APEXVOIDX Learning Kernel unavailable" };
      }
      if (learningGovernance &&
          typeof learningGovernance.retrieve === "function") {
        try {
          result.governance = learningGovernance.retrieve({
            component: boundedText(raw.component, 120),
            tags: Array.isArray(raw.tags) ? raw.tags.slice(0, 12) : [],
            text: boundedText(raw.description, 500)
          });
        } catch (e) {
          result.governance = { ok: false,
            reason: "APEXVOIDX lesson retrieval unavailable" };
        }
      } else if (requireKernel) {
        result.governance = { ok: false,
          reason: "APEXVOIDX native lesson governance unavailable" };
      }
      if (raw.clr !== false) {
        try {
          var ledger = raw.ledger && typeof raw.ledger.beginOperation === "function"
            ? raw.ledger : null;
          var internal = !ledger;
          var opened = internal ? openLedger() : null;
          if (internal && !opened.ok) {
            result.clr = { ok: false, error: opened.reason || "CLR unavailable" };
          } else {
            if (internal) ledger = opened.ledger;
            var operation = ledger.beginOperation({
              description: boundedText(raw.description, 500) || "Unspecified operation",
              component: boundedText(raw.component, 120) || "unspecified",
              tags: Array.isArray(raw.tags) ? raw.tags.map(function (tag) {
                return boundedText(tag, 64);
              }).filter(Boolean).slice(0, 24) : []
            });
            if (!operation || operation.ok !== true) {
              result.clr = { ok: false, error: "CLR refused operation preflight" };
            } else {
              var saved = internal ? persist(ledger) : { ok: true, external: true };
              if (internal && !saved.ok)
                result.clr = { ok: false, error: saved.reason || "CLR persistence failed" };
              else {
                var retrieved = Array.isArray(operation.lessons)
                  ? operation.lessons.slice(0, 24) : [];
                var actionable = retrieved.filter(function (item) {
                  var lesson = item && item.lesson;
                  return isObject(lesson) &&
                    (lesson.stage === "validated" || lesson.stage === "approved");
                }).slice(0, 12);
                var candidates = retrieved.filter(function (item) {
                  var lesson = item && item.lesson;
                  return isObject(lesson) &&
                    lesson.stage !== "validated" && lesson.stage !== "approved";
                }).slice(0, 12).map(function (item) {
                  return { id: boundedText(item.lesson.id, 120),
                    stage: boundedText(item.lesson.stage, 40),
                    score: typeof item.score === "number" ? item.score : 0 };
                });
                var recognized = Array.isArray(operation.recognized)
                  ? operation.recognized.filter(function (item) {
                    return item && (item.stage === "validated" ||
                      item.stage === "approved");
                  }).slice(0, 12) : [];
                result.clr = {
                  ok: true,
                  lessons: actionable,
                  candidateLessons: candidates,
                  recognized: recognized,
                  preventionSuggested: recognized.length > 0,
                  saved: saved
                };
                if (internal) dispatchLedgerUpdated();
              }
            }
          }
        } catch (e) {
          result.clr = { ok: false, error: "CLR preflight unavailable" };
        }
      }
      try {
        if (raw.aci && typeof raw.aci.plan === "function" &&
            isObject(raw.context) && raw.aciState) {
          var plan = raw.aci.plan(raw.context, raw.aciState);
          if (plan && isObject(plan)) {
            result.aci = {
              action: boundedText(plan.action, 80) || "verify",
              baselineAction: boundedText(plan.baselineAction, 80) || "verify",
              reason: boundedText(plan.reason, 240) || "ACI policy result",
              lessons: Array.isArray(plan.lessons)
                ? plan.lessons.slice(0, 3).map(function (lesson) {
                  return {
                    id: boundedText(lesson && lesson.id, 120),
                    action: boundedText(lesson && lesson.action, 80),
                    similarity: lesson && typeof lesson.similarity === "number"
                      ? lesson.similarity : null
                  };
                }) : [],
              appliedStrategyIds: Array.isArray(plan.appliedStrategyIds)
                ? plan.appliedStrategyIds.map(function (id) {
                  return boundedText(id, 120);
                }).filter(Boolean).slice(0, 20) : []
            };
          }
        }
      } catch (e) {
        result.aci = { ok: false, error: "ACI preflight unavailable; fixed policy remains authoritative" };
      }
      result.ok = !!((result.clr && result.clr.ok) ||
        (result.aci && result.aci.action) ||
        (result.kernel && result.kernel.ok));
      return result;
    }

    function beginOperation(input) {
      var prepared = prepareOperation(Object.assign({}, isObject(input) ? input : {},
        { clr: true }));
      var clrReady = !!(prepared.clr && prepared.clr.ok === true);
      var kernelReady = !!(prepared.kernel && prepared.kernel.ok === true);
      if (!clrReady && !kernelReady)
        return { ok: false, reason: prepared.clr && prepared.clr.error ||
          prepared.kernel && prepared.kernel.reason ||
          "Native experience preflight unavailable" };
      return { ok: true,
        operation: clrReady ? prepared.clr : {
          ok: false, lessons: [], candidateLessons: [],
          error: prepared.clr && prepared.clr.error || "CLR unavailable"
        },
        clrAvailable: clrReady,
        kernel: prepared.kernel || null,
        governance: prepared.governance || null,
        queue: prepared.queue || null,
        saved: clrReady ? prepared.clr.saved : null };
    }

    function initializeSession() {
      var today = new Date().toISOString().slice(0, 10);
      var sessionEvent = {
        id: "intelligence-session:" + today,
        /* Stable UTC-day identity is reproducible across browser profiles.
           Session markers belong only to the canonical Learning Kernel;
           projecting a page-load marker into each profile's CLR chain
           created incompatible append-only histories during first restore. */
        at: today + "T00:00:00.000Z",
        category: "operation",
        title: "Intelligence page session",
        detail: "Session recorded through the APEXVOIDX-owned experience path; " +
          "this is an operational observation, not a claim outcome.",
        component: "intelligence-page",
        tags: ["session"],
        outcome: "neutral"
      };

      /* APEXVOIDX's native index is the durable session owner. Do not
         create a profile-specific CLR event for a page view: the CLR
         remains a projection of specialist operations, and a visit to
         Intelligence must not fork histories before a backup is restored. */
      var canonical = null;
      if (learningKernel && typeof learningKernel.capture === "function") {
        canonical = learningKernel.capture(sessionEvent);
        if (!canonical || canonical.ok !== true)
          return { ok: false, reason: canonical && canonical.reason ||
            "APEXVOIDX session index refused" };
      } else if (requireKernel) {
        return { ok: false, reason: "APEXVOIDX Learning Kernel unavailable" };
      }
      var kernelStatus = learningKernel && learningKernel.status
        ? learningKernel.status() : { available: false };
      if (requireKernel && kernelStatus.available !== true)
        return { ok: false, reason: kernelStatus.error ||
          "APEXVOIDX Learning Kernel unavailable" };

      /* Open the legacy ledger for its read-only operational panel and
         drain only genuine previously queued operations. openLedger()
         seeds historical lessons in memory but does not persist them
         until an actual CLR event is recorded. */
      var opened = openLedger();
      if (!opened.ok) return { ok: false,
        reason: opened.reason || "CLR unavailable",
        learningKernel: kernelStatus,
        canonicalCommitted: !!(canonical && canonical.ok) };
      var drained = drainQueue(false);
      var latest = openLedger();
      if (!latest.ok) return { ok: false,
        reason: latest.reason || "CLR unavailable after queue recovery",
        learningKernel: kernelStatus,
        canonicalCommitted: !!(canonical && canonical.ok) };
      return { ok: true, ledger: latest.ledger,
        restored: latest.restored, recovered: latest.recovered,
        pendingEvents: drained.remaining || 0,
        canonicalCommitted: !!(canonical && canonical.ok),
        learningKernel: learningKernel && learningKernel.status
          ? learningKernel.status() : { available: false } };
    }

    function capture(event) {
      var normalized = normalizeQueueEvent(event);
      if (!normalized) return {
        ok: false, status: "rejected",
        reason: "invalid or oversized experience event"
      };
      var queued = enqueue(normalized);
      if (!queued.ok) return {
        ok: false,
        status: /quarantine/i.test(queued.reason || "") ? "quarantined" : "rejected",
        reason: queued.reason || "experience event rejected"
      };
      var drained = drainQueue(true);
      var committed = drained.ok === true && drained.remaining === 0;
      var kernelStatus = learningKernel &&
        typeof learningKernel.status === "function"
          ? learningKernel.status() : { available: false };
      return {
        ok: true,
        status: committed ? "committed" : "queued",
        queued: !committed,
        committed: committed,
        duplicate: queued.duplicate === true,
        accepted: drained.accepted || 0,
        remaining: drained.remaining === undefined ? 1 : drained.remaining,
        drainOk: drained.ok === true,
        learningKernel: kernelStatus,
        reason: drained.ok ? null : (drained.reason || "event retained in local queue")
      };
    }

    /* Owner-confirmed application of an existing validated CLR lesson.
       This records an observed application only; it cannot validate,
       approve, promote or alter the lesson or any production strategy. */
    function recordValidatedLessonApplication(input) {
      var raw = isObject(input) ? input : {};
      var lessonId = boundedText(raw.lessonId, 120);
      var taskId = boundedText(raw.taskId, 120);
      var outcome = boundedText(raw.outcome, 40);
      if (!lessonId || !/^[A-Za-z0-9._:-]{1,120}$/.test(lessonId) ||
          !taskId || !/^[A-Za-z0-9._:-]{1,120}$/.test(taskId) ||
          ["success", "failure"].indexOf(outcome) < 0)
        return { ok: false,
          reason: "lesson application requires valid lesson/task identifiers and a resolved success/failure outcome" };
      var nativeLesson = learningGovernance &&
        typeof learningGovernance.getLesson === "function"
          ? learningGovernance.getLesson(lessonId) : null;
      if (nativeLesson && nativeLesson.ok === true) {
        var nativeApplication = learningGovernance.recordApplication({
          lessonId: lessonId, taskId: taskId, outcome: outcome,
          component: boundedText(raw.component, 120),
          ownerConfirmed: raw.ownerConfirmed === true
        });
        if (!nativeApplication || nativeApplication.ok !== true)
          return nativeApplication || { ok: false,
            reason: "APEXVOIDX native lesson application refused" };
        var indexedApplication = capture({
          id: "native-lesson-application:" + lessonId + ":" + taskId,
          relatedId: lessonId, category: "evaluation",
          title: "APEXVOIDX validated lesson application recorded",
          detail: "Native lesson " + lessonId + "; owner-confirmed task " +
            taskId + "; owner-reported operational outcome " + outcome +
            ". This is not independent verification of an external claim.",
          component: "learning-governance",
          tags: ["lesson-application", "owner-confirmed",
            "lesson:" + lessonId, "status:" + outcome],
          outcome: outcome
        });
        return Object.assign({}, nativeApplication, {
          duplicate: nativeApplication.duplicate === true,
          indexCommitted: !!(indexedApplication &&
            indexedApplication.committed === true),
          indexStatus: indexedApplication && indexedApplication.status ||
            "unavailable",
          indexReason: indexedApplication && indexedApplication.reason || null,
          store: "apexvoidx-native"
        });
      }
      var opened = openLedger();
      if (!opened.ok)
        return { ok: false, reason: opened.reason ||
          "CLR unavailable; no lesson application was recorded" };
      var lessons = opened.ledger._lessons();
      var lesson = lessons && lessons[lessonId];
      if (!lesson || (lesson.stage !== "validated" &&
          lesson.stage !== "approved"))
        return { ok: false,
          reason: "only an existing validated/approved CLR lesson can be recorded as applied" };
      var prefix = "owner-confirmed task:" + taskId + ";";
      var prior = (Array.isArray(lesson.applications)
        ? lesson.applications : []).filter(function (item) {
          return item && typeof item.context === "string" &&
            item.context.indexOf(prefix) === 0;
        })[0] || null;
      var context = prefix + " reported outcome:" + outcome;
      if (prior) {
        if (prior.context === context)
          return { ok: true, duplicate: true, persisted: true,
            indexCommitted: true, indexStatus: "already-recorded",
            lessonId: lessonId, taskId: taskId };
        return { ok: false,
          reason: "task reference already has a different recorded application outcome; correction must be handled as a separate audited review" };
      }
      var applied = opened.ledger.recordApplication(lessonId, {
        context: context, success: outcome === "success"
      });
      if (!applied || applied.ok !== true)
        return { ok: false, reason: applied && applied.reason ||
          "CLR refused lesson application" };
      var saved = persist(opened.ledger);
      if (!saved.ok)
        return { ok: false, reason: saved.reason ||
          "lesson application transaction could not be committed" };
      var index = capture({
        id: "lesson-application:" + lessonId + ":" + taskId,
        relatedId: lessonId,
        category: "evaluation",
        title: "Validated lesson application recorded",
        detail: "CLR lesson " + lessonId + "; owner-confirmed task " +
          taskId + "; owner-reported operational outcome " + outcome +
          ". The application remains in the CLR specialist record; this is not independent verification of an external claim.",
        component: "learning-kernel",
        tags: ["lesson-application", "owner-confirmed",
          "lesson:" + lessonId, "status:" + outcome],
        outcome: outcome
      });
      return { ok: true, persisted: true, duplicate: false,
        indexCommitted: !!(index && index.committed === true),
        indexStatus: index && index.status || "unavailable",
        indexReason: index && index.reason || null,
        lessonId: lessonId, taskId: taskId,
        application: applied.application || null };
    }

    function lessonInventory() {
      var inventory = learningGovernance &&
        typeof learningGovernance.inventory === "function"
          ? learningGovernance.inventory()
          : { ok: false, reason: "APEXVOIDX learning governance unavailable" };
      if (!inventory || inventory.ok !== true) return inventory;
      var lessons = (inventory.lessons || []).map(function (lesson) {
        return Object.assign({}, lesson, { store: "apexvoidx-native" });
      });
      /* Legacy historical CLR lessons remain available for their specialist
         application path; newly proposed lessons belong to native APEXVOIDX. */
      var opened = openLedger();
      if (opened.ok) {
        var legacy = opened.ledger._lessons();
        Object.keys(legacy || {}).forEach(function (id) {
          var lesson = legacy[id];
          if (!lesson || lessons.some(function (item) { return item.id === id; }))
            return;
          lessons.push({
            id: lesson.id, title: lesson.title,
            component: lesson.component, stage: lesson.stage,
            evidenceRef: lesson.evidenceRef || null,
            attempts: lesson.attempts || 0,
            applications: Array.isArray(lesson.applications)
              ? lesson.applications.length : 0,
            store: "clr-legacy"
          });
        });
      }
      return { ok: true, lessons: lessons,
        sourceEvents: inventory.sourceEvents || [],
        governanceStatus: learningGovernance.status(),
        note: "New APEXVOIDX lessons are owned by the native governance ledger; legacy CLR lessons retain CLR authority." };
    }

    function proposeOperationalLesson(input) {
      if (!learningGovernance ||
          typeof learningGovernance.propose !== "function")
        return { ok: false, reason: "APEXVOIDX native learning governance unavailable" };
      var result = learningGovernance.propose(input);
      if (!result || result.ok !== true) return result;
      var lesson = result.lesson || {};
      var index = capture({
        id: "native-lesson-proposed:" + lesson.id,
        relatedId: lesson.id, category: "evaluation",
        title: "APEXVOIDX operational lesson proposed",
        detail: "Native lesson " + lesson.id + "; component " +
          lesson.component + "; source ALK failure observations " +
          (lesson.sourceEventIds || []).join(", ") +
          "; status proposed. No prevention guidance is active.",
        component: "learning-governance",
        tags: ["lesson-candidate", "stage:proposed"],
        outcome: "neutral"
      });
      return Object.assign(result, {
        indexCommitted: !!(index && index.committed === true),
        indexStatus: index && index.status || "unavailable",
        indexReason: index && index.reason || null
      });
    }

    function validateOperationalLesson(input) {
      var raw = isObject(input) ? input : {};
      if (!learningGovernance ||
          typeof learningGovernance.validate !== "function")
        return { ok: false, reason: "APEXVOIDX native learning governance unavailable" };
      var result = learningGovernance.validate(raw.id, raw.evidence);
      if (!result || result.persisted !== true || !result.validation)
        return result;
      var v = result.validation;
      var index = capture({
        id: "native-lesson-validation:" + raw.id + ":" + v.attempts,
        relatedId: raw.id, category: "evaluation",
        title: v.validated
          ? "APEXVOIDX operational lesson validation passed"
          : "APEXVOIDX operational lesson validation failed",
        detail: "Native lesson " + raw.id +
          "; caller-supplied cases: treatment " +
          v.treatmentWins + "/" + v.treatmentN + " vs control " +
          v.controlWins + "/" + v.controlN + "; difference " +
          (v.improvement * 100).toFixed(1) +
          " percentage points; attempt " + v.attempts +
          ". Case provenance is not independently verified.",
        component: "learning-governance",
        tags: ["lesson-validation", "attempt:" + v.attempts,
          v.validated ? "gate:passed" : "gate:failed"],
        outcome: v.validated ? "success" : "failure"
      });
      return Object.assign(result, {
        indexCommitted: !!(index && index.committed === true),
        indexStatus: index && index.status || "unavailable",
        indexReason: index && index.reason || null
      });
    }

    function approveOperationalLesson(input) {
      var raw = isObject(input) ? input : {};
      if (!learningGovernance ||
          typeof learningGovernance.approve !== "function")
        return { ok: false, reason: "APEXVOIDX native learning governance unavailable" };
      var result = learningGovernance.approve(raw.id, raw.ownerConfirmed === true);
      if (!result || result.ok !== true) return result;
      var lesson = result.lesson || {};
      var index = capture({
        id: "native-lesson-approved:" + lesson.id,
        relatedId: lesson.id, category: "operation",
        title: "APEXVOIDX operational lesson owner-approved",
        detail: "Native lesson " + lesson.id +
          " passed its internal caller-supplied case gate and was explicitly owner-approved. This is not production-change authorization.",
        component: "learning-governance",
        tags: ["lesson-approved", "owner-confirmed"],
        outcome: "neutral"
      });
      return Object.assign(result, {
        indexCommitted: !!(index && index.committed === true),
        indexStatus: index && index.status || "unavailable",
        indexReason: index && index.reason || null
      });
    }

    function retractOperationalLesson(input) {
      var raw = isObject(input) ? input : {};
      if (!learningGovernance ||
          typeof learningGovernance.retract !== "function")
        return { ok: false, reason: "APEXVOIDX native learning governance unavailable" };
      var result = learningGovernance.retract(
        raw.id, raw.reason, raw.ownerConfirmed === true);
      if (!result || result.ok !== true) return result;
      var lesson = result.lesson || {};
      var index = capture({
        id: "native-lesson-retracted:" + lesson.id + ":" + result.recordId,
        relatedId: lesson.id, category: "evaluation",
        title: "APEXVOIDX operational lesson owner-retracted",
        detail: "Native lesson " + lesson.id + "; prior stage withdrawn from reusable guidance; owner-confirmed retraction recorded. The append-only governance history retains the prior lifecycle.",
        component: "learning-governance",
        tags: ["lesson-retracted", "owner-confirmed"],
        outcome: "neutral"
      });
      return Object.assign(result, {
        indexCommitted: !!(index && index.committed === true),
        indexStatus: index && index.status || "unavailable",
        indexReason: index && index.reason || null
      });
    }

    function correctOperationalApplication(input) {
      var raw = isObject(input) ? input : {};
      if (!learningGovernance ||
          typeof learningGovernance.correctApplication !== "function")
        return { ok: false, reason: "APEXVOIDX native learning governance unavailable" };
      var result = learningGovernance.correctApplication(raw);
      if (!result || result.ok !== true) return result;
      var lesson = result.lesson || {};
      var application = (lesson.applications || []).filter(function (item) {
        return item.taskId === raw.taskId;
      })[0] || {};
      var index = capture({
        id: "native-lesson-application-corrected:" + lesson.id + ":" +
          raw.taskId + ":" + result.recordId,
        relatedId: lesson.id, category: "evaluation",
        title: "APEXVOIDX owner-corrected lesson application outcome",
        detail: "Native lesson " + lesson.id + "; task " + raw.taskId +
          "; prior owner-reported outcome " + raw.previousOutcome +
          "; corrected outcome " + application.outcome +
          ". The correction is append-only and does not alter claim truth or promotion status.",
        component: "learning-governance",
        tags: ["lesson-application-correction", "owner-confirmed"],
        outcome: "neutral"
      });
      return Object.assign(result, {
        indexCommitted: !!(index && index.committed === true),
        indexStatus: index && index.status || "unavailable",
        indexReason: index && index.reason || null
      });
    }

    function handleDevelopmentTask(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var taskId = boundedText(d.taskId, 120);
      var taskType = boundedText(d.taskType, 40);
      var status = boundedText(d.status, 40);
      var categories = {
        development: "development", "bug-scan": "bug",
        "bug-fix": "bug-fix", "security-audit": "security-audit",
        performance: "performance"
      };
      if (!taskId || !/^[A-Za-z0-9._:-]{1,120}$/.test(taskId) ||
          !categories[taskType] || OUTCOMES.indexOf(status) < 0)
        return { ok: false, reason: "invalid development task event or reference format" };
      var component = boundedText(d.component, 80) || "development-workflow";
      if (!/^[A-Za-z0-9._-]{1,80}$/.test(component))
        return { ok: false, reason: "component must be a short identifier, not free text" };
      function readTestCount(value) {
        if (value === undefined || value === null || value === "") return 0;
        return Number.isSafeInteger(value) && value >= 0 && value <= 10000
          ? value : null;
      }
      var passed = readTestCount(d.testsPassed);
      var failed = readTestCount(d.testsFailed);
      if (passed === null || failed === null)
        return { ok: false, reason: "test counts must be whole numbers from 0 to 10,000" };
      var sourceRef = boundedText(d.sourceRef, 80) || "not-supplied";
      if (sourceRef !== "not-supplied" &&
          !/^[A-Za-z0-9._#:-]{1,80}$/.test(sourceRef))
        return { ok: false, reason: "source reference must be a short commit, PR or issue identifier; URLs and free text are refused" };
      var wantsApplication = d.applyValidatedLesson === true;
      if (d.applyValidatedLesson !== undefined &&
          typeof d.applyValidatedLesson !== "boolean")
        return { ok: false, reason: "lesson application confirmation must be an explicit boolean" };
      var lessonId = boundedText(d.appliedLessonId, 120);
      if (wantsApplication && (!lessonId ||
          !/^[A-Za-z0-9._:-]{1,120}$/.test(lessonId) ||
          ["success", "failure"].indexOf(status) < 0))
        return { ok: false, reason: "confirming lesson application requires a valid lesson ID and a resolved success/failure task outcome" };
      var recorded = capture({
        id: "development-task:" + taskId,
        relatedId: sourceRef === "not-supplied" ? taskId : sourceRef,
        category: categories[taskType],
        title: "Development operation recorded: " + taskType,
        detail: "Task " + taskId + "; type " + taskType +
          "; status " + status + "; tests passed " + passed +
          "; tests failed " + failed + "; source ref " + sourceRef +
          ". Owner-entered report; test counts are not CI-attested. Source code, diffs, raw logs and secrets are intentionally omitted.",
        component: component,
        tags: ["development-task", "capture:owner-entered",
          "type:" + taskType, "status:" + status],
        outcome: status
      });
      if (!recorded || recorded.ok !== true || !wantsApplication)
        return recorded;
      var application = recordValidatedLessonApplication({
        lessonId: lessonId, taskId: taskId, outcome: status,
        component: component, ownerConfirmed: wantsApplication
      });
      return Object.assign({}, recorded, {
        lessonApplication: application
      });
    }

    function readAciState() {
      if (!storage || !aci || typeof aci.createStore !== "function")
        return null;
      try {
        var store = aci.createStore(storage);
        var state = store.load();
        if (!isObject(state) || state.quarantined === true ||
            !Array.isArray(state.events) || !Array.isArray(state.audit))
          return null;
        return state;
      } catch (e) { return null; }
    }

    function verifyAciInvestigation(recordId, action, strategyCount) {
      var state = readAciState();
      if (!state) return false;
      var record = state.events.filter(function (item) {
        return item && item.kind === "investigation" &&
          item.id === recordId;
      })[0];
      return !!(record && record.action === action &&
        Array.isArray(record.appliedStrategyIds) &&
        record.appliedStrategyIds.length === strategyCount);
    }

    function verifyAciOutcome(recordId, outcomeState, neededAction,
        actionTaken, signalCount, strategyCount) {
      var state = readAciState();
      if (!state) return false;
      var record = state.events.filter(function (item) {
        return item && item.kind === "outcome" && item.id === recordId;
      })[0];
      if (outcomeState === "retracted") {
        return !record && state.audit.some(function (item) {
          return item && item.action === "outcome-retracted" &&
            item.detail === String(recordId);
        });
      }
      var held = outcomeState === "held";
      return !!(record && record.held === held &&
        record.neededAction === neededAction &&
        record.actionTaken === actionTaken &&
        Array.isArray(record.signals) && record.signals.length === signalCount &&
        Array.isArray(record.appliedStrategyIds) &&
        record.appliedStrategyIds.length === strategyCount &&
        state.audit.some(function (item) {
          return item && item.action === "outcome" &&
            String(item.detail).indexOf(String(recordId) + ":") === 0;
        }));
    }

    function verifyStoredHodeDecision(recordId, decisionId, traceSha256,
        evidenceStatus, counterStatus) {
      if (!storage || !hode ||
          typeof hode.verifyDecisionRecord !== "function") return false;
      try {
        var vault = JSON.parse(storage.getItem(
          "oddity-intelligence-vault-v1") || "[]");
        if (!Array.isArray(vault)) return false;
        var entry = vault.filter(function (item) {
          return item && item.id === recordId;
        })[0];
        var decision = entry && entry.decision;
        if (!isObject(decision) || decision.id !== decisionId ||
            decision.traceSha256 !== traceSha256 ||
            decision.evidenceStatus !== evidenceStatus ||
            decision.counterEvidenceStatus !== counterStatus)
          return false;
        var verified = hode.verifyDecisionRecord(decision);
        return !!(verified && verified.ok === true);
      } catch (e) { return false; }
    }

    function handleAciInvestigation(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var recordId = boundedText(d.recordId, 120);
      var action = boundedText(d.action, 80);
      var count = d.appliedStrategyCount;
      if (!recordId || d.persisted !== true || d.origin !== "native-core" ||
          ["routine", "verify-source-independence",
            "require-counter-evidence", "abstain-ungradeable"].indexOf(action) < 0 ||
          !Number.isSafeInteger(count) || count < 0 || count > 1000 ||
          !verifyAciInvestigation(recordId, action, count))
        return { ok: false, reason: "ACI specialist record is missing, invalid, quarantined or not persisted" };
      return capture({
        id: "aci-investigation:" + recordId,
        relatedId: recordId,
        category: "investigation",
        title: "ACI investigation reference recorded",
        detail: "ACI investigation " + recordId + "; action " + action +
          "; applied strategy count " + count +
          "; persisted in the ACI specialist store. Claim text, context and strategy content remain in ACI.",
        component: "aci",
        tags: ["specialist-record", "aci-investigation", "action:" + action],
        outcome: "neutral"
      });
    }

    function handleHodeDecision(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var recordId = boundedText(d.recordId, 120);
      var decisionId = boundedText(d.decisionId, 120);
      var trace = boundedText(d.traceSha256, 64);
      var evidenceStatus = boundedText(d.evidenceStatus, 40);
      var counterStatus = boundedText(d.counterEvidenceStatus, 40);
      var allowedEvidence = ["recorded", "none-recorded"];
      var allowedCounter = ["present", "absent-unrecorded",
        "absent-acknowledged", "checked-agreeing"];
      if (!recordId || !decisionId || !trace || !/^[a-f0-9]{64}$/i.test(trace) ||
          d.traceVerified !== true || d.origin !== "native-core" ||
          allowedEvidence.indexOf(evidenceStatus) < 0 ||
          allowedCounter.indexOf(counterStatus) < 0 ||
          !verifyStoredHodeDecision(recordId, decisionId, trace,
            evidenceStatus, counterStatus))
        return { ok: false, reason: "HODE decision trace is missing from Vault, invalid or unverified" };
      return capture({
        id: "hode-decision:" + recordId,
        relatedId: recordId,
        category: "investigation",
        title: "HODE decision trace reference recorded",
        detail: "HODE decision " + decisionId + "; trace SHA-256 " + trace +
          "; evidence status " + evidenceStatus +
          "; counter-evidence status " + counterStatus +
          "; trace verified before indexing. Original claim and evidence remain in their specialist record.",
        component: "hode",
        tags: ["specialist-record", "hode-decision",
          "evidence:" + evidenceStatus, "counter:" + counterStatus],
        outcome: "neutral"
      });
    }

    function handleComponentFailure(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var component = boundedText(d.component, 80);
      var phase = boundedText(d.phase, 60);
      var failureClass = boundedText(d.failureClass, 40);
      var allowedComponents = ["oddity-scanner", "oddity-vault",
        "evidence-foundation", "aci", "hode", "native-store",
        "native-browsing", "owner-recovery",
        "intelligence-advanced-loader", "intelligence-experimental-loader",
        "github-actions-import"];
      var allowedClasses = ["input-validation", "dependency-unavailable",
        "execution-error", "module-exception", "storage-write", "module-load"];
      if (allowedComponents.indexOf(component) < 0 ||
          !phase || !/^[A-Za-z0-9._:-]{1,60}$/.test(phase) ||
          allowedClasses.indexOf(failureClass) < 0)
        return { ok: false, reason: "invalid component failure event" };
      var mode = boundedText(d.mode, 40);
      var allowedModes = ["x_high_profile", "x_trending_phrase",
        "copycat_check", "log_lookup", "claim_check"];
      if (mode && allowedModes.indexOf(mode) < 0)
        return { ok: false, reason: "invalid component failure mode" };
      var outcome = ["execution-error", "module-exception", "storage-write",
        "module-load"].indexOf(failureClass) >= 0 ? "failure" : "neutral";
      return capture({
        id: "component-failure:" + component + ":" + phase + ":" +
          Date.now().toString(36),
        category: outcome === "failure" ? "failure" : "operation",
        title: component + " operation did not complete",
        detail: "Component " + component + "; phase " + phase +
          "; class " + failureClass +
          (mode ? "; Scanner mode " + mode : "") +
          ". Raw error text and user content intentionally omitted.",
        component: component,
        tags: ["component-failure", "phase:" + phase,
          "class:" + failureClass],
        outcome: outcome
      });
    }

    /* Specialist adapters may report only bounded lifecycle metadata.
       The authoritative record and its content remain in the specialist store. */
    function handleSpecialistOperation(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var specialist = boundedText(d.specialist, 40);
      var operation = boundedText(d.operation, 40);
      var status = boundedText(d.status, 24);
      var definitions = {
        "unknowns-register": ["assess", "resolve", "export"],
        "prediction-ledger": ["lock", "import", "export"],
        "intelligence-signals": ["draft-save", "promote", "import", "export"],
        "scanner-history": ["import", "export", "clear"],
        "vault-store": ["import", "export"],
        "learning-governance": ["import", "export"],
        "native-store": ["export", "raw-preservation-export", "recovery-confirm",
          "package-validation", "restore-prepare", "restore-commit", "start-empty"],
        "beyond-frontier": ["save"],
        "possibility": ["save"],
        "superstructure": ["save"],
        "multiplication": ["save"]
      };
      if (!definitions[specialist] ||
          definitions[specialist].indexOf(operation) < 0 ||
          ["success", "failure", "aborted"].indexOf(status) < 0 ||
          d.origin !== "native-core")
        return { ok: false, reason: "invalid specialist operation event" };
      var recordCount = d.recordCount === undefined ? 0 : boundedCount(d.recordCount);
      var changedCount = d.changedCount === undefined ? 0 : boundedCount(d.changedCount);
      if (recordCount === null || changedCount === null ||
          recordCount > 50000 || changedCount > 50000)
        return { ok: false, reason: "specialist operation counts exceed bounded metadata limits" };
      var outcome = status === "success" ? "success"
        : status === "failure" ? "failure" : "neutral";
      return capture({
        id: "specialist-operation:" + specialist + ":" + operation + ":" +
          Date.now().toString(36) + ":" + Math.random().toString(36).slice(2, 7),
        category: outcome === "failure" ? "failure" : "operation",
        title: "Specialist operation recorded: " + specialist,
        detail: "Specialist " + specialist + "; operation " + operation +
          "; status " + status + "; record count " + recordCount +
          "; changed count " + changedCount +
          ". Claims, evidence, propositions, URLs, record IDs and error text remain in the specialist store.",
        component: specialist,
        tags: ["specialist-operation", "specialist:" + specialist,
          "operation:" + operation, "status:" + status],
        outcome: outcome
      });
    }

    /* Owner Recovery emits only bounded operation/result counts.
       Raw packages, record content, IDs and exception text never enter ALK. */
    function handleRecoveryOperation(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var operation = boundedText(d.operation, 40);
      var status = boundedText(d.status, 24);
      var operations = ["logical-export", "raw-preservation-export",
        "package-validation", "restore-prepared", "restore-committed",
        "restore-refused", "preservation-export", "native-store-preservation"];
      var statuses = ["success", "failure", "aborted", "raw-only", "refused"];
      if (operations.indexOf(operation) < 0 ||
          statuses.indexOf(status) < 0 ||
          d.origin !== "native-core")
        return { ok: false, reason: "invalid owner recovery operation event" };
      var componentCount = d.componentCount === undefined ? 0
        : boundedCount(d.componentCount);
      var recordCount = d.recordCount === undefined ? 0
        : boundedCount(d.recordCount);
      if (componentCount === null || recordCount === null ||
          componentCount > 100 || recordCount > 50000)
        return { ok: false, reason: "recovery operation counts exceed bounded metadata limits" };
      var outcome = status === "success" ? "success"
        : status === "failure" || status === "refused" ? "failure" : "neutral";
      return capture({
        id: "owner-recovery:" + operation + ":" + Date.now().toString(36) +
          ":" + Math.random().toString(36).slice(2, 7),
        category: "recovery",
        title: "Owner recovery operation recorded: " + operation,
        detail: "Operation " + operation + "; status " + status +
          "; named component count " + componentCount +
          "; record/entry count " + recordCount +
          ". Package contents, record identifiers, raw bytes and error text are not copied.",
        component: "owner-recovery",
        tags: ["owner-recovery", "operation:" + operation,
          "status:" + status],
        outcome: outcome
      });
    }

    function handleNativeStoreRecord(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var id = boundedText(d.recordId, 240);
      var created = boundedText(d.createdAt, 40);
      var createdAt = created && Number.isFinite(Date.parse(created))
        ? new Date(created).toISOString() : "unknown";
      if (!id || d.origin !== "native-core" || d.aiUsed !== false)
        return { ok: false, reason: "invalid Native Store record event" };
      /* Native Store IDs are slug(title)+digest and source is free text.
         Neither is copied into ALK; the specialist record remains authoritative. */
      return capture({
        id: "native-store-created:" + Date.now().toString(36) +
          ":" + Math.random().toString(36).slice(2, 7),
        category: "investigation",
        title: "Native Store investigation created",
        detail: "A native-core owner-entered record was created at " +
          createdAt + "; AI used false. Record identifiers, title, claim, " +
          "source, locator and evidence content remain in Native Store.",
        component: "native-store",
        tags: ["native-store", "record-created", "ai-free"],
        outcome: "neutral"
      });
    }

    function handleScannerOperation(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var id = boundedText(d.scanId, 120);
      var mode = boundedText(d.mode, 40);
      var allowedModes = ["x_high_profile", "x_trending_phrase",
        "copycat_check", "log_lookup", "claim_check"];
      if (!id || allowedModes.indexOf(mode) < 0 || d.historySaved !== true)
        return { ok: false, reason: "invalid or unsaved Scanner operation" };
      var count = boundedCount(d.resultCount);
      var at = boundedText(d.scannedAt, 40) || "unknown";
      return capture({
        id: "scanner:" + id,
        relatedId: id,
        category: "scan",
        title: "Scanner operation recorded",
        detail: "Scan " + id + "; mode " + mode + "; result count " +
          count + "; local history saved at " + at +
          ". Query text, claim text, URLs and result contents are intentionally omitted.",
        component: "oddity-scanner",
        tags: ["scanner", "mode:" + mode, "history-saved"],
        outcome: "neutral"
      });
    }

    function handleVaultOutcome(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var id = boundedText(d.recordId, 120);
      var outcome = ["held", "failed", "reset"].includes(d.outcome) ? d.outcome : "";
      if (!id || !outcome) return { ok: false, reason: "invalid vault outcome event" };
      var score = Number.isInteger(d.score) && d.score >= 0 && d.score <= 100
        ? d.score : null;
      var sync = boundedText(d.aciSync, 60) || "unknown";
      return capture({
        id: "vault:" + id + ":" + outcome + ":" +
          (score === null ? "unknown" : String(score)),
        relatedId: id,
        category: "evaluation",
        title: "Vault outcome recorded: " + outcome,
        detail: "Record " + id + "; outcome " + outcome +
          "; original score " + (score === null ? "unknown" : score) +
          "; ACI synchronization " + sync + ". Claim text and evidence passages intentionally omitted.",
        component: "oddity-vault",
        tags: ["vault-outcome", outcome, "aci-sync:" + sync],
        outcome: "neutral"
      });
    }

    function handleAciOutcome(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var recordId = boundedText(d.recordId, 120);
      var state = boundedText(d.outcomeState, 40);
      var actions = ["routine", "verify-source-independence",
        "require-counter-evidence", "abstain-ungradeable"];
      var needed = d.neededAction == null ? null : boundedText(d.neededAction, 80);
      var taken = d.actionTaken == null ? null : boundedText(d.actionTaken, 80);
      var signalCount = d.signalCount;
      var strategyCount = d.appliedStrategyCount;
      if (!recordId || ["held", "failed", "retracted"].indexOf(state) < 0 ||
          d.persisted !== true || d.origin !== "native-core" ||
          d.labelSource !== "owner-entered-vault" ||
          (needed !== null && actions.indexOf(needed) < 0) ||
          (taken !== null && actions.indexOf(taken) < 0) ||
          !Number.isSafeInteger(signalCount) || signalCount < 0 || signalCount > 1000 ||
          !Number.isSafeInteger(strategyCount) || strategyCount < 0 || strategyCount > 1000 ||
          !verifyAciOutcome(recordId, state, needed, taken,
            signalCount, strategyCount))
        return { ok: false, reason: "ACI outcome reference is missing, quarantined, invalid or not persisted" };
      return capture({
        id: "aci-outcome:" + recordId + ":" + state,
        relatedId: recordId,
        category: "evaluation",
        title: "ACI owner-labelled outcome reference recorded",
        detail: "ACI record " + recordId + "; owner-entered Vault label " + state +
          "; needed action " + (needed || "unavailable") +
          "; action taken " + (taken || "unavailable") +
          "; outcome signal count " + signalCount +
          "; applied strategy count " + strategyCount +
          ". This is an owner-entered label, not an independently verified claim fact; ACI remains authoritative for claim-learning semantics.",
        component: "aci",
        tags: ["specialist-record", "aci-outcome",
          "label-source:owner-entered", "label:" + state],
        outcome: "neutral"
      });
    }

    function handleNativeBrowsing(event) {
      var d = isObject(event && event.detail) ? event.detail : {};
      var eventStatus = boundedText(d.taskStatus, 40);
      if (!eventStatus)
        return { ok: false, reason: "no finalized native task in event" };
      if (["succeeded", "stopped", "completed", "failed", "failure", "error"]
          .indexOf(eventStatus) < 0)
        return { ok: false, reason: "unrecognized Native Browsing task outcome" };
      var ledgerLength = boundedCount(d.ledgerLength);
      var taskId = boundedText(d.taskId, 120);
      var taskSummary = null;
      /* Never trust a task summary merely because it is present in local
         storage. Require the Native Browsing module's own migration and
         hash-chain verification before projecting any operational data. */
      if (!storage || !nativeBrowsing ||
          typeof nativeBrowsing.migrateState !== "function" ||
          typeof nativeBrowsing.chainValid !== "function")
        return { ok: false, reason: "Native Browsing verifier unavailable" };
      try {
        var rawNative = JSON.parse(storage.getItem(
          "apexvoidx-native-browsing-v2") || "null");
        if (!rawNative) return { ok: false, reason: "Native Browsing state missing" };
        var migrated = nativeBrowsing.migrateState(rawNative);
        if (!migrated || migrated.ok !== true || !migrated.state ||
            !Array.isArray(migrated.state.ledger) ||
            !nativeBrowsing.chainValid(migrated.state.ledger))
          return { ok: false, reason: "Native Browsing chain invalid; summary refused" };
        var entries = migrated.state.ledger;
        if (entries.length !== ledgerLength)
          return { ok: false, reason: "Native Browsing ledger length mismatch" };
        for (var i = entries.length - 1; i >= 0; i--) {
          if (entries[i] && entries[i].kind === "task-summary") {
            var candidateId = boundedText(entries[i].taskId, 120);
            var candidateSummary = isObject(entries[i].taskSummary)
              ? entries[i].taskSummary : null;
            if (taskId && candidateId !== taskId)
              return { ok: false, reason: "Native Browsing task id mismatch" };
            taskId = candidateId;
            taskSummary = candidateSummary;
            break;
          }
        }
      } catch (e) { return { ok: false, reason: "Native Browsing state unreadable" }; }
      if (!taskId || !taskSummary)
        return { ok: false, reason: "matching verified Native Browsing task summary unavailable" };
      if (boundedText(taskSummary.status, 40) !== eventStatus)
        return { ok: false, reason: "Native Browsing task status mismatch" };
      var status = eventStatus ||
        boundedText(taskSummary && taskSummary.status, 40) || "unknown";
      var actions = Number.isSafeInteger(d.actionsRun)
        ? boundedCount(d.actionsRun) : boundedCount(taskSummary && taskSummary.actionsRun);
      var evidence = Number.isSafeInteger(d.newEvidence)
        ? boundedCount(d.newEvidence) : boundedCount(taskSummary && taskSummary.newEvidence);
      var rawStopReason = boundedText(d.stopReason, 240) ||
        boundedText(taskSummary && taskSummary.stopReason, 240) || "";
      var stopReasons = ["success criteria met", "max actions",
        "task budget exhausted", "daily budget exhausted", "lease lost",
        "disabled mid-run", "mode denied mid-run", "retry backoff pending",
        "owner stopped", "owner pause", "stopped"];
      var stopReason = stopReasons.indexOf(rawStopReason) >= 0
        ? rawStopReason : "other";
      var outcome = status === "succeeded" ? "success"
        : ["failed", "failure", "error"].indexOf(status) >= 0
          ? "failure" : "neutral";
      var detail = "Task " + taskId + "; status " + status +
        "; actions " + actions + "; new evidence items " + evidence +
        "; native ledger length " + ledgerLength + "; stop reason " + stopReason +
        ". Task evidence, source URLs and unrecognized stop text remain in the Native Browsing ledger.";
      return capture({
        id: "native-browsing:" + taskId,
        relatedId: taskId,
        category: outcome === "failure" ? "failure" : "operation",
        title: "Native Browsing task finalized",
        detail: detail,
        component: "native-browsing",
        tags: ["native-browsing", "task-finalized", "status:" + status,
          "stop-reason:" + stopReason],
        outcome: outcome
      });
    }

    function status() {
      var queue = readQueue();
      return { version: QUEUE_VERSION,
        pending: queue.ok ? queue.events.length : null,
        maxPending: MAX_QUEUE_EVENTS,
        full: queue.ok && queue.events.length >= MAX_QUEUE_EVENTS,
        storage: storage ? "browser-local" : "unavailable",
        queueValid: queue.ok,
        requireKernel: requireKernel,
        learningKernel: learningKernel &&
          typeof learningKernel.status === "function"
            ? learningKernel.status() : { available: false },
        error: queue.ok ? null : queue.reason };
    }

    function exportState() {
      var opened = openLedger();
      if (!opened.ok) return {ok:false, reason:opened.reason || "CLR state unavailable"};
      var queue = readQueue();
      if (!queue.ok) return {ok:false, reason:queue.reason || "experience queue unavailable"};
      var exported = opened.ledger.exportState();
      var state = exported && exported.state;
      if (!isObject(state) || !Array.isArray(state.events))
        return {ok:false, reason:"CLR export returned an invalid state"};
      var pin = {length:state.length, head:state.head,
        lessonsDigest:state.lessonsDigest};
      if (typeof pin.lessonsDigest !== "string" ||
          !Number.isInteger(pin.length) || pin.length !== state.events.length ||
          typeof pin.head !== "string")
        return {ok:false, reason:"CLR export is missing a valid length, head or lessons digest"};
      var directCheck = opened.ledger.verify();
      if (!directCheck || directCheck.ok !== true)
        return {ok:false, reason:"CLR source ledger verification failed: " +
          String(directCheck && directCheck.reason || "unknown chain error")};
      var verifier = resilience.createLedger();
      var imported = verifier.importState(state);
      if (!imported || imported.ok !== true)
        return {ok:false, reason:"CLR export failed round-trip import verification: " +
          String(imported && imported.reason || "import refused")};
      var rechecked = verifier.verify();
      if (!rechecked || rechecked.ok !== true)
        return {ok:false, reason:"CLR export failed round-trip chain verification: " +
          String(rechecked && rechecked.reason || "chain refused")};
      return {ok:true, export:{
        format:"apexvoidx-experience-bridge-v1",
        ledger:state, pin:pin, queue:queue.events.slice()
      }};
    }

    function validateState(input) {
      if (!isObject(input) || input.format !== "apexvoidx-experience-bridge-v1" ||
          !isObject(input.ledger) || !Array.isArray(input.queue) ||
          input.queue.length > MAX_QUEUE_EVENTS ||
          !input.queue.every(validQueuedEvent) ||
          !validState(input.ledger, input.pin))
        return {ok:false, reason:"experience bridge backup failed schema/chain/pin validation"};
      if (!resilience || typeof resilience.createLedger !== "function")
        return {ok:false, reason:"CLR verifier unavailable"};
      var verifier = resilience.createLedger();
      var imported = verifier.importState(input.ledger);
      if (!imported || imported.ok !== true || !verifier.verify ||
          verifier.verify().ok !== true)
        return {ok:false, reason:"imported CLR ledger failed independent chain verification"};
      return {ok:true, ledgerLength:input.ledger.length,
        queueLength:input.queue.length, head:input.pin.head};
    }

    function importState(input) {
      var checked = validateState(input);
      if (!checked.ok) return checked;
      if (!storage || !resilience || typeof resilience.createLedger !== "function")
        return {ok:false, reason:"storage or CLR unavailable"};
      var incomingLedger = resilience.createLedger();
      var incomingImported = incomingLedger.importState(input.ledger);
      if (!incomingImported || incomingImported.ok !== true ||
          !incomingLedger.verify || incomingLedger.verify().ok !== true)
        return {ok:false, reason:"imported CLR ledger failed independent chain verification"};
      /* A brand-new device has no persisted ledger/pin/transaction.
         openLedger() seeds project historical lessons in memory, and those
         seed timestamps are device-local. They are not an earned persisted
         prefix and must not falsely fork a verified imported ledger. */
      var rawCurrent = null, rawPending = null, rawPin = null;
      try {
        rawCurrent = storage.getItem(KEY);
        rawPending = storage.getItem(PENDING);
        rawPin = storage.getItem(PIN);
      } catch (error) {
        return {ok:false, reason:"current CLR persistence metadata could not be read"};
      }
      var currentExport;
      if (!rawCurrent && !rawPending && !rawPin) {
        currentExport = resilience.createLedger().exportState().state;
      } else {
        var current = openLedger();
        if (!current.ok)
          return {ok:false, reason:current.reason || "current CLR state unavailable"};
        currentExport = current.ledger.exportState().state;
      }
      if (input.ledger.length < currentExport.length)
        return {ok:false, reason:"CLR rollback refused; current ledger is longer"};
      for (var i = 0; i < currentExport.events.length; i++) {
        if (currentExport.events[i].id !== input.ledger.events[i].id ||
            currentExport.events[i].hash !== input.ledger.events[i].hash)
          return {ok:false, reason:"CLR divergent history refused; current ledger preserved"};
      }
      var currentQueue = readQueue();
      if (!currentQueue.ok) return {ok:false, reason:currentQueue.reason};
      var byId = new Map(currentQueue.events.map(function (event) {
        return [event.id, event];
      }));
      var mergedQueue = currentQueue.events.slice();
      var queued = 0, duplicates = 0;
      for (var q = 0; q < input.queue.length; q++) {
        var event = input.queue[q], prior = byId.get(event.id);
        if (prior) {
          if (JSON.stringify(prior) !== JSON.stringify(event))
            return {ok:false, reason:"experience queue ID conflict: " + event.id};
          duplicates++;
          continue;
        }
        if (mergedQueue.length >= MAX_QUEUE_EVENTS)
          return {ok:false, reason:"merged experience queue exceeds " + MAX_QUEUE_EVENTS + " events"};
        byId.set(event.id, event);
        mergedQueue.push(event);
        queued++;
      }
      var ledgerResult = {ok:true, length:currentExport.length, head:currentExport.head};
      if (input.ledger.length > currentExport.length) {
        ledgerResult = persist(incomingLedger);
        if (!ledgerResult.ok) return ledgerResult;
      }
      if (!writeQueue(mergedQueue))
        return {ok:false, reason:"experience queue merge could not be persisted"};
      dispatchLedgerUpdated();
      return {ok:true, importedLedgerEvents:Math.max(0,
        input.ledger.length-currentExport.length), queued:queued,
        duplicateQueueEvents:duplicates, totalQueueEvents:mergedQueue.length,
        head:ledgerResult.head};
    }

    function attach() {
      if (attached || !target || typeof target.addEventListener !== "function")
        return { attached: attached };
      target.addEventListener("apexvoidx-development-task-recorded", handleDevelopmentTask);
      target.addEventListener("apexvoidx-component-failure", handleComponentFailure);
      target.addEventListener("apexvoidx-recovery-operation-recorded", handleRecoveryOperation);
      target.addEventListener("apexvoidx-specialist-operation-recorded", handleSpecialistOperation);
      target.addEventListener("apexvoidx-native-store-recorded", handleNativeStoreRecord);
      target.addEventListener("apexvoidx-scanner-operation-recorded", handleScannerOperation);
      target.addEventListener("apexvoidx-vault-outcome-recorded", handleVaultOutcome);
      target.addEventListener("apexvoidx-native-browsing-finalized", handleNativeBrowsing);
      target.addEventListener("apexvoidx-aci-investigation-recorded", handleAciInvestigation);
      target.addEventListener("apexvoidx-hode-decision-recorded", handleHodeDecision);
      target.addEventListener("apexvoidx-aci-outcome-recorded", handleAciOutcome);
      attached = true;
      return { attached: true };
    }

    return { attach: attach, beginOperation: beginOperation,
      prepareOperation: prepareOperation, initializeSession: initializeSession,
      capture: capture, drain: drainQueue, status: status,
      handleDevelopmentTask: handleDevelopmentTask,
      handleRecoveryOperation: handleRecoveryOperation,
      handleSpecialistOperation: handleSpecialistOperation,
      recordValidatedLessonApplication: recordValidatedLessonApplication,
      lessonInventory: lessonInventory,
      learningGovernance: learningGovernance,
      proposeOperationalLesson: proposeOperationalLesson,
      validateOperationalLesson: validateOperationalLesson,
      approveOperationalLesson: approveOperationalLesson,
      retractOperationalLesson: retractOperationalLesson,
      correctOperationalApplication: correctOperationalApplication,
      handleComponentFailure: handleComponentFailure,
      handleNativeStoreRecord: handleNativeStoreRecord,
      handleScannerOperation: handleScannerOperation,
      handleVaultOutcome: handleVaultOutcome,
      handleNativeBrowsing: handleNativeBrowsing,
      handleAciInvestigation: handleAciInvestigation,
      handleHodeDecision: handleHodeDecision,
      handleAciOutcome: handleAciOutcome,
      exportState: exportState, validateState: validateState, importState: importState,
      keys: { ledger: KEY, pin: PIN, pending: PENDING,
        quarantine: QUARANTINE, pendingQuarantine: PENDING_QUARANTINE,
        queue: QUEUE_KEY, queueQuarantine: QUEUE_QUARANTINE } };
  }

  var api = { createBridge: createBridge };
  root.ApexExperienceBridge = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
