/* APEXVOIDX Native Learning Governance.
   Owns the lifecycle of operational prevention lessons independently
   of specialist CLR and all external AI providers.
   Source observations remain ALK-authoritative. Comparison inputs are
   caller-supplied operational cases, recomputed here; they are not signed,
   source-attested, or independent holdout evidence. The historic "validated"
   stage/event token means only that this internal comparison gate passed.
   It does not mean independently validated, statistically conclusive, or
   externally generalized. Owner approval is a separate local assertion.
   No policy is applied to production and no autonomous promotion exists. */
(function (root) {
  "use strict";

  var LEGACY_KEY = "apexvoidx-learning-governance-v1";
  var KEY = "apexvoidx-learning-governance-v2";
  var LEGACY_QUARANTINE = LEGACY_KEY + "-quarantine";
  var QUARANTINE = KEY + "-quarantine";
  var LEGACY_VERSION = "apexvoidx-learning-governance-v1";
  var VERSION = "apexvoidx-learning-governance-v2";
  var MAX_RECORDS = 5000;
  var MAX_LESSONS = 500;
  var MAX_CASES_PER_ARM = 100;
  var MIN_CASES_PER_ARM = 8;
  var MIN_IMPROVEMENT = 0.15;
  var LEGACY_ACTIONS = ["proposed", "validated", "validation-failed",
    "owner-approved", "application-recorded"];
  var ACTIONS = LEGACY_ACTIONS.concat([
    "owner-retracted", "application-corrected"
  ]);

  function isObject(value) {
    return value !== null && typeof value === "object" &&
      !Array.isArray(value);
  }
  function cleanText(value, max) {
    return typeof value === "string" && value.trim() &&
      value.length <= max ? value.trim() : null;
  }
  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }
  function stable(value) {
    if (value === null || typeof value !== "object")
      return JSON.stringify(value);
    if (Array.isArray(value))
      return "[" + value.map(stable).join(",") + "]";
    return "{" + Object.keys(value).sort().map(function (key) {
      return JSON.stringify(key) + ":" + stable(value[key]);
    }).join(",") + "}";
  }
  function makeId() {
    return "alg-" + Date.now().toString(36) + "-" +
      Math.random().toString(36).slice(2, 10);
  }
  function refuse(reason, extra) {
    return Object.assign({ ok: false, reason: reason }, extra || {});
  }

  function createGovernance(options) {
    options = isObject(options) ? options : {};
    var storage = options.storage || (root && root.localStorage);
    var hode = options.hode || (root && root.ApexHODE);
    var kernel = options.learningKernel ||
      (root && root.ApexLearningKernel &&
       typeof root.ApexLearningKernel.createKernel === "function"
        ? root.ApexLearningKernel.createKernel({
            storage: storage, hode: hode
          }) : null);
    var stableFn = hode && typeof hode.stableStringify === "function"
      ? hode.stableStringify : stable;
    var hashFn = hode && typeof hode.sha256Hex === "function"
      ? hode.sha256Hex : null;

    function initial() {
      return { version: VERSION, records: [], length: 0, head: "genesis" };
    }
    function digest(record) {
      return hashFn(stableFn([
        record.seq, record.id, record.at, record.action,
        record.lessonId, record.payload, record.prev
      ]));
    }
    function sourceEvents() {
      if (!kernel || typeof kernel.exportState !== "function")
        return refuse("APEXVOIDX Learning Kernel unavailable");
      var exported = kernel.exportState();
      if (!exported || exported.ok !== true)
        return refuse(exported && exported.reason ||
          "APEXVOIDX source observations unavailable");
      return { ok: true, events: exported.export.events };
    }
    function validateCases(list) {
      if (!Array.isArray(list) || list.length < MIN_CASES_PER_ARM ||
          list.length > MAX_CASES_PER_ARM) return null;
      var seen = Object.create(null), wins = 0, clean = [];
      for (var i = 0; i < list.length; i++) {
        var item = list[i];
        if (!isObject(item) || !cleanText(item.caseId, 120) ||
            typeof item.success !== "boolean") return null;
        var id = item.caseId.trim();
        if (seen[id]) return null;
        seen[id] = true;
        if (item.success) wins++;
        clean.push({ caseId: id, success: item.success });
      }
      return { cases: clean, n: clean.length, wins: wins,
        rate: wins / clean.length, ids: Object.keys(seen) };
    }
    function computeValidation(treatment, control) {
      var t = validateCases(treatment);
      var c = validateCases(control);
      if (!t || !c) return refuse(
        "each arm requires 8–100 unique case IDs with boolean success outcomes");
      var overlap = t.ids.some(function (id) {
        return c.ids.indexOf(id) >= 0;
      });
      if (overlap)
        return refuse("treatment and control case IDs must be disjoint");
      return {
        ok: true, treatment: t, control: c,
        improvement: t.rate - c.rate,
        validated: t.rate - c.rate >= MIN_IMPROVEMENT
      };
    }
    function replay(records) {
      var lessons = Object.create(null);
      var source = sourceEvents();
      if (!source.ok) return source;
      var eventIndex = Object.create(null);
      source.events.forEach(function (event) {
        eventIndex[event.id] = event;
      });
      for (var i = 0; i < records.length; i++) {
        var record = records[i], payload = record.payload || {};
        var lesson = lessons[record.lessonId];
        if (record.action === "proposed") {
          if (lesson || Object.keys(lessons).length >= MAX_LESSONS ||
              !isObject(payload) ||
              !cleanText(payload.title, 300) ||
              !cleanText(payload.component, 120) ||
              !cleanText(payload.rootCause, 1000) ||
              !cleanText(payload.correction, 1000) ||
              !cleanText(payload.prevention, 1000) ||
              !Array.isArray(payload.tags) ||
              payload.tags.length < 1 || payload.tags.length > 12 ||
              !Array.isArray(payload.sourceEventIds) ||
              payload.sourceEventIds.length < 1 ||
              payload.sourceEventIds.length > 3)
            return refuse("lesson proposal history invalid at record " + record.seq);
          var tags = payload.tags.map(function (tag) {
            return cleanText(tag, 64);
          });
          if (tags.some(function (tag) { return !tag; }) ||
              new Set(tags).size !== tags.length)
            return refuse("lesson proposal tags invalid at record " + record.seq);
          var ids = payload.sourceEventIds;
          if (ids.some(function (id) {
            return !cleanText(id, 120) || !eventIndex[id] ||
              eventIndex[id].epistemic !== "operational-observation" ||
              ["failure", "near-failure"].indexOf(eventIndex[id].outcome) < 0 ||
              eventIndex[id].component !== payload.component ||
              !isFinite(Date.parse(eventIndex[id].at)) ||
              Date.parse(eventIndex[id].at) > Date.parse(record.at);
          }) || new Set(ids).size !== ids.length)
            return refuse("lesson source references invalid at record " + record.seq);
          lessons[record.lessonId] = {
            id: record.lessonId, title: payload.title,
            component: payload.component,
            rootCause: payload.rootCause,
            correction: payload.correction,
            prevention: payload.prevention,
            tags: tags.slice(), sourceEventIds: ids.slice(),
            stage: "proposed", attempts: 0, usedCaseIds: [],
            validation: null, applications: []
          };
        } else if (record.action === "validated" ||
            record.action === "validation-failed") {
          if (!lesson || lesson.stage !== "proposed" ||
              !isObject(payload))
            return refuse("validation transition invalid at record " + record.seq);
          var computed = computeValidation(payload.treatment, payload.control);
          if (!computed.ok ||
              computed.validated !== (record.action === "validated"))
            return refuse("validation result cannot be recomputed at record " + record.seq);
          var allIds = computed.treatment.ids.concat(computed.control.ids);
          if (allIds.some(function (id) {
            return lesson.usedCaseIds.indexOf(id) >= 0;
          }))
            return refuse("validation case ID was reused at record " + record.seq);
          lesson.attempts += 1;
          lesson.usedCaseIds = lesson.usedCaseIds.concat(allIds).slice(-2000);
          lesson.validation = {
            treatmentN: computed.treatment.n,
            treatmentWins: computed.treatment.wins,
            treatmentRate: computed.treatment.rate,
            controlN: computed.control.n,
            controlWins: computed.control.wins,
            controlRate: computed.control.rate,
            improvement: computed.improvement,
            validated: computed.validated,
            attempts: lesson.attempts,
            caseProvenance: "caller-supplied cases",
            validationBasis: "internal-caller-supplied-comparison-gate",
            independentHoldout: false,
            independentValidation: false,
            at: record.at
          };
          if (computed.validated) lesson.stage = "validated";
        } else if (record.action === "owner-approved") {
          if (!lesson || lesson.stage !== "validated" ||
              !isObject(payload) || payload.ownerConfirmed !== true)
            return refuse("owner approval transition invalid at record " + record.seq);
          lesson.stage = "approved";
          lesson.approvedAt = record.at;
        } else if (record.action === "application-recorded") {
          if (!lesson ||
              (lesson.stage !== "validated" && lesson.stage !== "approved") ||
              !isObject(payload) || payload.ownerConfirmed !== true ||
              !cleanText(payload.taskId, 120) ||
              payload.component !== lesson.component ||
              ["success", "failure"].indexOf(payload.outcome) < 0)
            return refuse("lesson application transition invalid at record " + record.seq);
          var prior = lesson.applications.filter(function (item) {
            return item.taskId === payload.taskId;
          })[0];
          if (prior) {
            if (prior.outcome !== payload.outcome)
              return refuse("lesson application history changes an existing outcome");
            return refuse("duplicate lesson application record");
          }
          lesson.applications.push({
            taskId: payload.taskId, outcome: payload.outcome,
            at: record.at, ownerConfirmed: true, corrections: []
          });
        } else if (record.action === "owner-retracted") {
          if (!lesson ||
              ["proposed", "validated", "approved"].indexOf(lesson.stage) < 0 ||
              !isObject(payload) || payload.ownerConfirmed !== true ||
              !cleanText(payload.reason, 500))
            return refuse("lesson retraction transition invalid at record " + record.seq);
          lesson.stage = "retracted";
          lesson.retractedAt = record.at;
          lesson.retraction = {
            reason: payload.reason,
            at: record.at,
            ownerConfirmed: true
          };
        } else if (record.action === "application-corrected") {
          if (!lesson || !isObject(payload) ||
              payload.ownerConfirmed !== true ||
              !cleanText(payload.taskId, 120) ||
              payload.component !== lesson.component ||
              ["success", "failure"].indexOf(payload.previousOutcome) < 0 ||
              ["success", "failure"].indexOf(payload.outcome) < 0 ||
              payload.outcome === payload.previousOutcome ||
              !cleanText(payload.reason, 500))
            return refuse("application correction transition invalid at record " + record.seq);
          var correctedApplication = lesson.applications.filter(function (item) {
            return item.taskId === payload.taskId;
          })[0];
          if (!correctedApplication ||
              correctedApplication.outcome !== payload.previousOutcome)
            return refuse("application correction does not match the recorded prior outcome at record " + record.seq);
          if (!Array.isArray(correctedApplication.corrections))
            correctedApplication.corrections = [];
          correctedApplication.corrections.push({
            previousOutcome: payload.previousOutcome,
            outcome: payload.outcome,
            reason: payload.reason,
            at: record.at,
            ownerConfirmed: true
          });
          correctedApplication.outcome = payload.outcome;
        } else {
          return refuse("unknown learning-governance action at record " + record.seq);
        }
      }
      return { ok: true, lessons: lessons };
    }
    function verifyState(state) {
      if (typeof hashFn !== "function")
        return refuse("native HODE SHA-256 unavailable; learning governance fails closed");
      if (!isObject(state) ||
          [VERSION, LEGACY_VERSION].indexOf(state.version) < 0 ||
          !Array.isArray(state.records) || state.records.length > MAX_RECORDS ||
          state.length !== state.records.length ||
          typeof state.head !== "string")
        return refuse("learning-governance envelope invalid");
      var previous = "genesis", seen = Object.create(null);
      for (var i = 0; i < state.records.length; i++) {
        var record = state.records[i];
        if (!isObject(record) || record.seq !== i + 1 ||
            !cleanText(record.id, 120) || seen[record.id] ||
            !cleanText(record.at, 40) || !isFinite(Date.parse(record.at)) ||
            Date.parse(record.at) > Date.now() + 86400000 ||
            (state.version === LEGACY_VERSION
              ? LEGACY_ACTIONS : ACTIONS).indexOf(record.action) < 0 ||
            !cleanText(record.lessonId, 120) ||
            !isObject(record.payload) || record.prev !== previous ||
            typeof record.hash !== "string")
          return refuse("learning-governance record invalid at sequence " + (i + 1));
        if (digest(record) !== record.hash)
          return refuse("learning-governance hash mismatch at sequence " + (i + 1));
        seen[record.id] = true;
        previous = record.hash;
      }
      if (state.head !== previous)
        return refuse("learning-governance head mismatch");
      var semantic = replay(state.records);
      if (!semantic.ok) return semantic;
      return { ok: true, length: state.records.length,
        head: previous, lessons: Object.keys(semantic.lessons).length };
    }
    function quarantine(raw, sourceKey) {
      var quarantineKey = sourceKey === LEGACY_KEY
        ? LEGACY_QUARANTINE : QUARANTINE;
      try {
        if (storage && !storage.getItem(quarantineKey))
          storage.setItem(quarantineKey, raw);
      } catch (e) { /* preserve the original key */ }
    }
    function load() {
      if (!storage)
        return refuse("learning-governance storage unavailable");
      if (typeof hashFn !== "function")
        return refuse("native HODE SHA-256 unavailable; original data not modified");
      var raw, sourceKey = KEY;
      try {
        raw = storage.getItem(KEY);
        if (!raw) {
          sourceKey = LEGACY_KEY;
          raw = storage.getItem(LEGACY_KEY);
        }
      } catch (e) { return refuse("learning-governance storage read failed"); }
      if (!raw) return { ok: true, state: initial(), restored: false,
        sourceKey: null, lessons: Object.create(null) };
      var parsed;
      try { parsed = JSON.parse(raw); }
      catch (e) {
        quarantine(raw, sourceKey);
        return refuse("learning-governance JSON unreadable; original preserved");
      }
      var checked = verifyState(parsed);
      if (!checked.ok || (sourceKey === LEGACY_KEY &&
          parsed.version !== LEGACY_VERSION) ||
          (sourceKey === KEY && parsed.version !== VERSION)) {
        quarantine(raw, sourceKey);
        return refuse((checked.reason || "learning-governance version/key mismatch") +
          "; original preserved in quarantine");
      }
      var semantic = replay(parsed.records);
      return { ok: true, state: parsed, restored: true,
        sourceKey: sourceKey, lessons: semantic.lessons };
    }
    function save(state) {
      var checked = verifyState(state);
      if (!checked.ok) return checked;
      try {
        storage.setItem(KEY, JSON.stringify(state));
        return { ok: true, head: state.head, length: state.length };
      } catch (e) {
        return refuse("learning-governance write failed; prior state retained");
      }
    }
    function commit(current, action, lessonId, payload) {
      if (current.state.records.length >= MAX_RECORDS)
        return refuse("learning-governance record cap reached; export before adding more");
      var record = {
        seq: current.state.records.length + 1,
        id: makeId(), at: new Date().toISOString(),
        action: action, lessonId: lessonId,
        payload: clone(payload), prev: current.state.head
      };
      record.hash = digest(record);
      var candidate = clone(current.state);
      candidate.version = VERSION;
      candidate.records.push(record);
      candidate.length = candidate.records.length;
      candidate.head = record.hash;
      var saved = save(candidate);
      if (!saved.ok) return saved;
      var after = replay(candidate.records);
      return { ok: true, persisted: true,
        recordId: record.id, head: candidate.head,
        lesson: clone(after.lessons[lessonId]) };
    }
    function getLesson(id) {
      var opened = load();
      if (!opened.ok) return opened;
      var lesson = opened.lessons[id];
      return lesson ? { ok: true, lesson: clone(lesson) }
        : { ok: false, reason: "unknown APEXVOIDX lesson" };
    }
    function propose(input) {
      var raw = isObject(input) ? input : {};
      var id = cleanText(raw.id, 120);
      var title = cleanText(raw.title, 300);
      var component = cleanText(raw.component, 120);
      var rootCause = cleanText(raw.rootCause, 1000);
      var correction = cleanText(raw.correction, 1000);
      var prevention = cleanText(raw.prevention, 1000);
      var tags = Array.isArray(raw.tags) ? raw.tags.slice() : [];
      var ids = Array.isArray(raw.sourceEventIds) ? raw.sourceEventIds.slice() : [];
      if (!id || !/^[A-Za-z0-9._:-]{1,120}$/.test(id) ||
          !title || !component || !/^[A-Za-z0-9._-]{1,120}$/.test(component) ||
          !rootCause || !correction || !prevention ||
          tags.length < 1 || tags.length > 12 ||
          ids.length < 1 || ids.length > 3)
        return refuse("proposal requires a valid ID, title, component, root cause, correction, prevention, tags, and 1–3 source event IDs");
      var cleanTags = tags.map(function (tag) {
        return cleanText(tag, 64);
      });
      if (cleanTags.some(function (tag) { return !tag; }) ||
          new Set(cleanTags).size !== cleanTags.length ||
          ids.some(function (eventId) {
            return !cleanText(eventId, 120) ||
              !/^[A-Za-z0-9._:-]{1,120}$/.test(eventId);
          }) || new Set(ids).size !== ids.length)
        return refuse("proposal tags or source IDs are invalid");
      var opened = load();
      if (!opened.ok) return opened;
      if (opened.lessons[id])
        return refuse("lesson ID already exists; history is append-only");
      var source = sourceEvents();
      if (!source.ok) return source;
      var found = ids.map(function (eventId) {
        return source.events.filter(function (event) {
          return event.id === eventId;
        })[0] || null;
      });
      if (found.some(function (event) {
        return !event || event.epistemic !== "operational-observation" ||
          ["failure", "near-failure"].indexOf(event.outcome) < 0 ||
          event.component !== component;
      }))
        return refuse("every source ID must resolve to a retained ALK failure/near-failure observation from the same component");
      var result = commit(opened, "proposed", id, {
        title: title, component: component,
        rootCause: rootCause, correction: correction,
        prevention: prevention, tags: cleanTags,
        sourceEventIds: ids
      });
      return result.ok ? Object.assign(result, {
        note: "Saved as a proposed APEXVOIDX lesson; not validated, approved or applied."
      }) : result;
    }
    function validate(id, evidence) {
      id = cleanText(id, 120);
      if (!id || !isObject(evidence))
        return refuse("lesson ID and raw treatment/control case outcomes are required");
      var opened = load();
      if (!opened.ok) return opened;
      var lesson = opened.lessons[id];
      if (!lesson || lesson.stage !== "proposed")
        return refuse("only an existing proposed APEXVOIDX lesson can be validated");
      var computed = computeValidation(evidence.treatment, evidence.control);
      if (!computed.ok) return computed;
      var allIds = computed.treatment.ids.concat(computed.control.ids);
      if (allIds.some(function (caseId) {
        return lesson.usedCaseIds.indexOf(caseId) >= 0;
      }))
        return refuse("validation case IDs must be fresh; prior attempts cannot be replayed");
      var action = computed.validated ? "validated" : "validation-failed";
      var result = commit(opened, action, id, {
        treatment: computed.treatment.cases,
        control: computed.control.cases
      });
      if (!result.ok) return result;
      var validation = result.lesson.validation;
      return Object.assign(result, {
        validated: computed.validated,
        validation: validation,
        reason: computed.validated ? null :
          "internal improvement threshold not met; failure retained and lesson remains proposed",
        validationBasis: "internal-caller-supplied-comparison-gate",
        independentHoldout: false,
        independentValidation: false,
        note: computed.validated
          ? "Internal caller-supplied comparison gate passed. Case provenance is not independently verified; no independent holdout was run."
          : "Internal caller-supplied comparison gate did not pass. Failure was retained. Case provenance is not independently verified; no independent holdout was run."
      });
    }
    function approve(id, ownerConfirmed) {
      id = cleanText(id, 120);
      if (!id || ownerConfirmed !== true)
        return refuse("lesson approval requires explicit owner confirmation");
      var opened = load();
      if (!opened.ok) return opened;
      var lesson = opened.lessons[id];
      if (!lesson || lesson.stage !== "validated")
        return refuse("only a lesson that passed the internal caller-supplied comparison gate can be owner-approved");
      return commit(opened, "owner-approved", id, {
        ownerConfirmed: true
      });
    }
    function retract(id, reason, ownerConfirmed) {
      id = cleanText(id, 120);
      reason = cleanText(reason, 500);
      if (!id || !reason || ownerConfirmed !== true)
        return refuse("lesson retraction requires a valid lesson ID, reason and explicit owner confirmation");
      var opened = load();
      if (!opened.ok) return opened;
      var lesson = opened.lessons[id];
      if (!lesson || ["proposed", "validated", "approved"].indexOf(lesson.stage) < 0)
        return refuse("only a non-retracted existing lesson can be retracted");
      return commit(opened, "owner-retracted", id, {
        reason: reason, ownerConfirmed: true
      });
    }
    function recordApplication(input) {
      var raw = isObject(input) ? input : {};
      var id = cleanText(raw.lessonId, 120);
      var taskId = cleanText(raw.taskId, 120);
      var component = cleanText(raw.component, 120);
      var outcome = cleanText(raw.outcome, 40);
      if (!id || !taskId || !component ||
          !/^[A-Za-z0-9._:-]{1,120}$/.test(taskId) ||
          ["success", "failure"].indexOf(outcome) < 0 ||
          raw.ownerConfirmed !== true)
        return refuse("lesson application requires lesson/task IDs, matching component, resolved success/failure outcome, and explicit owner confirmation");
      var opened = load();
      if (!opened.ok) return opened;
      var lesson = opened.lessons[id];
      if (!lesson || (lesson.stage !== "validated" &&
          lesson.stage !== "approved"))
        return refuse("only an internal-gate-passed or owner-approved APEXVOIDX lesson can be applied");
      if (lesson.component !== component)
        return refuse("lesson application component must match the lesson component that passed the internal comparison gate");
      var previous = lesson.applications.filter(function (app) {
        return app.taskId === taskId;
      })[0];
      if (previous) {
        if (previous.outcome === outcome)
          return { ok: true, persisted: true, duplicate: true,
            lesson: clone(lesson), note: "identical application already recorded" };
        return refuse("task ID already has a different application outcome; correction requires a separate audit record");
      }
      return commit(opened, "application-recorded", id, {
        taskId: taskId, component: component,
        outcome: outcome, ownerConfirmed: true
      });
    }
    function correctApplication(input) {
      var raw = isObject(input) ? input : {};
      var id = cleanText(raw.lessonId, 120);
      var taskId = cleanText(raw.taskId, 120);
      var component = cleanText(raw.component, 120);
      var previousOutcome = cleanText(raw.previousOutcome, 40);
      var outcome = cleanText(raw.outcome, 40);
      var reason = cleanText(raw.reason, 500);
      if (!id || !taskId || !component ||
          !/^[A-Za-z0-9._:-]{1,120}$/.test(taskId) ||
          ["success", "failure"].indexOf(previousOutcome) < 0 ||
          ["success", "failure"].indexOf(outcome) < 0 ||
          outcome === previousOutcome || !reason ||
          raw.ownerConfirmed !== true)
        return refuse("application correction requires IDs, matching component, prior and corrected outcomes, reason, and explicit owner confirmation");
      var opened = load();
      if (!opened.ok) return opened;
      var lesson = opened.lessons[id];
      if (!lesson || lesson.component !== component)
        return refuse("application correction lesson or component mismatch");
      var application = lesson.applications.filter(function (item) {
        return item.taskId === taskId;
      })[0];
      if (!application || application.outcome !== previousOutcome)
        return refuse("application correction must match an existing recorded outcome");
      return commit(opened, "application-corrected", id, {
        taskId: taskId, component: component,
        previousOutcome: previousOutcome, outcome: outcome,
        reason: reason, ownerConfirmed: true
      });
    }
    function inventory() {
      var opened = load();
      if (!opened.ok) return opened;
      var source = sourceEvents();
      if (!source.ok) return source;
      var failures = source.events.filter(function (event) {
        return event.epistemic === "operational-observation" &&
          ["failure", "near-failure"].indexOf(event.outcome) >= 0;
      }).slice(-200).map(function (event) {
        return { id: event.id, at: event.at, component: event.component,
          outcome: event.outcome, title: event.title };
      });
      var lessons = Object.keys(opened.lessons).map(function (id) {
        return clone(opened.lessons[id]);
      }).slice(-MAX_LESSONS);
      return { ok: true, lessons: lessons, sourceEvents: failures,
        storage: "browser-local", restored: opened.restored };
    }
    function retrieve(query) {
      var opened = load();
      if (!opened.ok) return opened;
      query = isObject(query) ? query : {};
      var component = cleanText(query.component, 120);
      var tags = Array.isArray(query.tags) ? query.tags.slice(0, 12) : [];
      var terms = (cleanText(query.text, 500) || "").toLowerCase()
        .split(/[^a-z0-9_-]+/).filter(function (term) {
          return term.length >= 3;
        }).slice(0, 20);
      var matches = Object.keys(opened.lessons).map(function (id) {
        var lesson = opened.lessons[id], score = 0;
        if (lesson.stage !== "validated" && lesson.stage !== "approved")
          return null;
        if (component && lesson.component === component) score += 3;
        tags.forEach(function (tag) {
          if (lesson.tags.indexOf(tag) >= 0) score += 4;
        });
        var hay = (lesson.title + " " + lesson.prevention + " " +
          lesson.component + " " + lesson.tags.join(" ")).toLowerCase();
        terms.forEach(function (term) {
          if (hay.indexOf(term) >= 0) score += 1;
        });
        return score > 0 ? { lesson: clone(lesson), score: score,
          classification: "APEXVOIDX-internal-caller-supplied-comparison-gate-passed-guidance",
          legacyStage: lesson.stage } : null;
      }).filter(Boolean).sort(function (a, b) {
        return b.score - a.score;
      });
      return { ok: true, matches: matches.slice(0, 10),
        totalMatches: matches.length, advisoryOnly: true,
        source: "apexvoidx-native-learning-governance" };
    }
    function exportState() {
      var opened = load();
      if (!opened.ok) return opened;
      return { ok: true, export: clone(opened.state),
        note: "APEXVOIDX lesson lifecycle records only; source observations remain in the Learning Kernel." };
    }
    function importState(input) {
      var checked = verifyState(input);
      if (!checked.ok) return refuse(checked.reason);
      var opened = load();
      if (!opened.ok) return opened;
      var current = opened.state.records;
      if (input.records.length < current.length)
        return refuse("learning-governance rollback refused");
      for (var i = 0; i < current.length; i++) {
        if (current[i].hash !== input.records[i].hash ||
            current[i].id !== input.records[i].id)
          return refuse("learning-governance divergent history refused");
      }
      var migrated = clone(input);
      migrated.version = VERSION;
      var saved = save(migrated);
      return saved.ok ? { ok: true, imported: input.records.length,
        head: input.head, version: VERSION,
        legacyPreserved: opened.sourceKey === LEGACY_KEY } : saved;
    }
    function status() {
      var opened = load();
      if (!opened.ok) return { available: false,
        storage: storage ? "browser-local" : "unavailable",
        error: opened.reason };
      var lessons = Object.keys(opened.lessons).map(function (id) {
        return opened.lessons[id];
      });
      return { available: true, version: VERSION,
        storage: "browser-local", records: opened.state.records.length,
        lessons: lessons.length,
        proposed: lessons.filter(function (l) { return l.stage === "proposed"; }).length,
        validated: lessons.filter(function (l) { return l.stage === "validated"; }).length,
        approved: lessons.filter(function (l) { return l.stage === "approved"; }).length,
        retracted: lessons.filter(function (l) { return l.stage === "retracted"; }).length,
        head: opened.state.head, chainValid: true,
        providerIndependent: true, aiProviderRequired: false };
    }

    return {
      VERSION: VERSION,
      propose: propose, validate: validate, approve: approve,
      retract: retract, recordApplication: recordApplication,
      correctApplication: correctApplication,
      getLesson: getLesson, inventory: inventory, retrieve: retrieve,
      exportState: exportState, importState: importState,
      verifyExport: verifyState,
      verify: function () {
        var opened = load();
        return opened.ok ? verifyState(opened.state) : opened;
      },
      status: status,
      keys: { state: KEY, quarantine: QUARANTINE,
        legacyState: LEGACY_KEY, legacyQuarantine: LEGACY_QUARANTINE }
    };
  }

  root.ApexLearningGovernance = {
    VERSION: VERSION, createGovernance: createGovernance
  };
  if (typeof module !== "undefined" && module.exports)
    module.exports = root.ApexLearningGovernance;
})(typeof window !== "undefined" ? window : globalThis);
