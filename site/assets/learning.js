/* Legacy local calibration module.
   Outcome marks and weight adjustments are caller-supplied local feedback,
   not independently verified learning. The frozen grading path currently
   calls the grader with no learned adjustment; do not describe this module
   as active grading improvement or evidence of real-world learning.
   Governed claim Brier and native-browsing task Brier remain separate.
   All data stays in this browser. */
(function () {
  "use strict";
  var VAULT_KEY = "oddity-intelligence-vault-v1";
  var LEARN_KEY = "oddity-learning-v1";
  var leaseApi = typeof window !== "undefined" ? window.ApexStorageLease
    : (typeof globalThis !== "undefined" ? globalThis.ApexStorageLease : null);
  if (!leaseApi && typeof require === "function") {
    try { leaseApi = require("./storage-lease.js"); } catch (ignore) {}
  }
  var writerLease = leaseApi && typeof leaseApi.createLease === "function" &&
    typeof localStorage !== "undefined"
      ? leaseApi.createLease(localStorage, "apexvoidx-learning.vault-learn.write-lease.v1")
      : null;
  var lastPersistenceFailure = null;
  var LR = 4;          /* learning rate, points per unit error */
  var CAP = 12;        /* max adjustment per check key */
  var TOTAL_CAP = 15;  /* max total learned adjustment per verdict */

  function preserveCorrupt(key, raw, reason) {
    var archive = quarantineRaw(key, raw);
    throw new Error(key + " is corrupt (" + reason + "); " +
      (archive ? "original bytes preserved at " + archive : "quarantine copy failed") +
      "; writes are blocked");
  }
  function read(key, fallback) {
    var raw;
    try { raw = localStorage.getItem(key); }
    catch (error) { throw new Error(key + " could not be read; writes are blocked: " + error.message); }
    if (raw === null || raw === undefined) return fallback;
    try {
      var parsed = JSON.parse(raw);
      if (parsed === null)
        preserveCorrupt(key, String(raw), "literal JSON null is not a valid stored state");
      return parsed;
    } catch (error) {
      if (error && /corrupt/.test(String(error.message || error))) throw error;
      preserveCorrupt(key, String(raw), "unreadable JSON");
    }
  }
  function write(key, value, expectedRaw) {
    if (!writerLease) {
      lastPersistenceFailure = "learning writer lease unavailable; write refused";
      return false;
    }
    var snapshot;
    try { snapshot = snapshotKeys([key])[0]; }
    catch (error) {
      lastPersistenceFailure = String(error && error.message || error);
      return false;
    }
    var serialized;
    try { serialized = JSON.stringify(value); }
    catch (error) {
      lastPersistenceFailure = "learning state serialization failed";
      return false;
    }
    var committed = writerLease.withLease(function () {
      var expected = expectedRaw === undefined ? snapshot.raw : expectedRaw;
      if (localStorage.getItem(key) !== expected)
        throw new Error("learning state changed since read; concurrent write conflict");
      localStorage.setItem(key, serialized);
      if (localStorage.getItem(key) !== serialized)
        throw new Error("learning write read-back mismatch; persistence not confirmed");
      return true;
    });
    if (!committed || committed.ok !== true || committed.value !== true) {
      lastPersistenceFailure = committed && committed.reason ||
        "learning writer lease could not be acquired";
      return false;
    }
    lastPersistenceFailure = null;
    return true;
  }
  function writePairVerified(first, second, expectedRevisions) {
    if (!writerLease) {
      lastPersistenceFailure = "learning writer lease unavailable; paired write refused";
      return false;
    }
    var keys = [VAULT_KEY, LEARN_KEY];
    var snapshot;
    try { snapshot = snapshotKeys(keys); }
    catch (error) {
      lastPersistenceFailure = String(error && error.message || error);
      return false;
    }
    var firstRaw, secondRaw;
    try {
      firstRaw = JSON.stringify(first);
      secondRaw = JSON.stringify(second);
    } catch (error) {
      lastPersistenceFailure = "learning state serialization failed";
      return false;
    }
    var committed = writerLease.withLease(function () {
      for (var i = 0; i < snapshot.length; i++) {
        var key = snapshot[i].key;
        var current = localStorage.getItem(key);
        var expected = expectedRevisions &&
          Object.prototype.hasOwnProperty.call(expectedRevisions, key)
          ? expectedRevisions[key] : snapshot[i].raw;
        if (current !== expected)
          throw new Error("learning state changed since read; concurrent write conflict");
      }
      if (!writeRawVerified(VAULT_KEY, firstRaw) ||
          !writeRawVerified(LEARN_KEY, secondRaw)) {
        var rollbackFailed = restoreSnapshot(snapshot);
        if (rollbackFailed.length)
          throw new Error("paired write failed and rollback could not restore: " +
            rollbackFailed.join(", "));
        throw new Error("paired write failed; previous state restored");
      }
      return true;
    });
    if (!committed || committed.ok !== true || committed.value !== true) {
      lastPersistenceFailure = committed && committed.reason ||
        "learning writer lease could not be acquired";
      return false;
    }
    lastPersistenceFailure = null;
    return true;
  }
  function vault() {
    var v = read(VAULT_KEY, []);
    if (!Array.isArray(v)) preserveCorrupt(VAULT_KEY,
      localStorage.getItem(VAULT_KEY), "stored value is not an array");
    var seen = new Set();
    for (var i = 0; i < v.length; i++) {
      if (!isPlainObject(v[i]) || typeof v[i].id !== "string" ||
          !v[i].id || seen.has(v[i].id) ||
          (v[i].schemaVersion !== undefined && v[i].schemaVersion !== 1))
        preserveCorrupt(VAULT_KEY, localStorage.getItem(VAULT_KEY),
          "malformed entry, duplicate record ID, or unsupported record schema");
      seen.add(v[i].id);
    }
    return v;
  }
  function state() {
    var s = read(LEARN_KEY, null);
    if (s === null) return { weights: {}, resolved: 0, brierSum: 0, events: 0 };
    if (!isPlainObject(s) ||
        (s.schemaVersion !== undefined && s.schemaVersion !== 1) ||
        (s.weights !== undefined &&
         (!isPlainObject(s.weights) ||
          Object.keys(s.weights).some(function (k) { return !Number.isFinite(s.weights[k]); }))) ||
        (s.resolved !== undefined && (!Number.isInteger(s.resolved) || s.resolved < 0)) ||
        (s.brierSum !== undefined && (!Number.isFinite(s.brierSum) || s.brierSum < 0)) ||
        (s.events !== undefined && (!Number.isInteger(s.events) || s.events < 0)))
      preserveCorrupt(LEARN_KEY, localStorage.getItem(LEARN_KEY),
        "invalid or unsupported learning-state schema/shape/values");
    if (s.weights === undefined) s.weights = {};
    if (s.resolved === undefined) s.resolved = 0;
    if (s.brierSum === undefined) s.brierSum = 0;
    if (s.events === undefined) s.events = 0;
    return s;
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  /* Append-only history (ef-v1): original claim/score never rewritten;
     outcomes, regrades and import conflicts are appended events. */
  function appendHistory(entry, event) {
    if (!Array.isArray(entry.history)) entry.history = [];
    entry.history.push(Object.assign({ at: new Date().toISOString() }, event));
    return entry;
  }
  function recomputeClickCalibration(entries) {
    var resolved = 0, brierSum = 0;
    var seenIds = new Set(), seenIdentity = [];
    (entries || []).forEach(function (e) {
      if (!e || (e.outcome !== true && e.outcome !== false)) return;
      var scored = e.originalScore !== undefined ? e.originalScore : e.score;
      if (!Number.isInteger(scored) || scored < 2 || scored > 98 ||
          scored !== e.score) return;
      /* Only checked records count: a grandfathered local record
         that never passed grader-shape validation (no checks, a
         learned adjustment, a tampered claimRecord, ...) must not
         enter calibration adoption just because it was already in
         the vault when an import merged around it. */
      if (validateEntry(e, 0)) return;
      /* The same verdict twice (same id, or same semantic identity
         under another id, filedAt within a day) counts once. */
      if (typeof e.id === "string") {
        if (seenIds.has(e.id)) return;
        seenIds.add(e.id);
      }
      var identity = identityKey(e);
      var duplicate = seenIdentity.some(function (seen) {
        return seen.key === identity &&
          filedAtCompatible(seen.filedAt, e.filedAt);
      });
      if (duplicate) return;
      seenIdentity.push({ key: identity, filedAt: e.filedAt || null });
      var err = (e.outcome ? 1 : 0) - scored / 100;
      brierSum += err * err; resolved += 1;
    });
    return { resolved: resolved, brierSum: brierSum };
  }

  /* Sum of learned adjustments for a set of checks (by stable key). */
  function adjustmentFor(checks) {
    var s = state();
    var total = 0, taught = [];
    (checks || []).forEach(function (check) {
      if (!check.key || check.base) return;
      var w = s.weights[check.key];
      if (typeof w === "number" && Math.abs(w) >= 0.1) {
        total += w;
        taught.push(check.key + " " + (w > 0 ? "+" : "") + w.toFixed(1));
      }
    });
    total = clamp(Math.round(total), -TOTAL_CAP, TOTAL_CAP);
    return { points: total, taught: taught, resolved: s.resolved };
  }

  /* Mark an outcome: true = claim held, false = claim failed.
     Updates Brier calibration and per-check weights. Idempotent per
     entry: re-marking first reverses the previous lesson. */
  function recordOutcome(entryId, outcome) {
    lastPersistenceFailure = null;
    var expectedRevisions;
    try {
      expectedRevisions = {
        [VAULT_KEY]: localStorage.getItem(VAULT_KEY),
        [LEARN_KEY]: localStorage.getItem(LEARN_KEY)
      };
    } catch (error) {
      lastPersistenceFailure = "Could not snapshot learning state before outcome update: " +
        String(error && error.message || error);
      return null;
    }
    var entries;
    try { entries = vault(); }
    catch (error) {
      lastPersistenceFailure = String(error && error.message || error);
      return null;
    }
    var entry = entries.find(function (e) { return e && e.id === entryId; });
    if (!entry) {
      lastPersistenceFailure = "Outcome was not recorded: Vault entry was not found.";
      return null;
    }
    if (outcome !== true && outcome !== false && outcome !== null) {
      lastPersistenceFailure = "Outcome was not recorded: invalid outcome value.";
      return null;
    }
    /* Grandfathered local records are kept, but an unchecked,
       learned-check, or otherwise non-grader-shaped record must
       never be marked: marking is what feeds click calibration
       and per-check weights, so it requires the same grader-shaped
       validation as import and calibration recomputation. Refusal
       happens before any mutation or write. (validateEntry is a
       hoisted declaration below; its tables are initialized at
       load, before any call.) */
    var validationProblem = validateEntry(entry, 0);
    if (validationProblem) {
      lastPersistenceFailure = "Outcome was not recorded: entry validation failed (" +
        String(validationProblem.reason || "invalid record") + ").";
      return null;
    }
    var s;
    try { s = state(); }
    catch (error) {
      lastPersistenceFailure = String(error && error.message || error);
      return null;
    }
    function apply(entry, outcome, direction) {
      var error = (outcome ? 1 : 0) - (entry.originalScore !== undefined ? entry.originalScore : entry.score) / 100;
      s.brierSum += direction * error * error;
      s.resolved += direction;
      (entry.checks || []).forEach(function (check) {
        if (!check.key || check.base) return;
        var w = (s.weights[check.key] || 0) + direction * LR * error;
        s.weights[check.key] = clamp(Math.round(w * 10) / 10, -CAP, CAP);
      });
    }
    if (entry.originalScore === undefined) entry.originalScore = entry.score;
    if (entry.outcome === true || entry.outcome === false) apply(entry, entry.outcome, -1);
    appendHistory(entry, { type: "outcome", from: entry.outcome === undefined ? null : entry.outcome,
      to: outcome, scoreAtMarking: entry.score, system: "retrospective-vault-click" });
    entry.outcome = outcome;
    entry.resolvedAt = new Date().toISOString();
    if (outcome === true || outcome === false) apply(entry, outcome, 1);
    s.events += 1;
    if (!writePairVerified(entries, s, expectedRevisions)) return null;
    /* Close the claim-learning loop only when this exact record has a
       prior ACI investigation. The scanner's fixed grade remains
       untouched; ACI receives the observed owner-marked outcome only.
       Re-marking replaces the prior outcome; clearing it retracts it. */
    var aciSync = "not-available";
    var aciProjection = null;
    try {
      var aciApi = typeof window !== "undefined" ? window.ApexACI
        : (typeof globalThis !== "undefined" ? globalThis.ApexACI : null);
      if (aciApi && typeof aciApi.createStore === "function") {
        var aciStore = aciApi.createStore(localStorage);
        aciStore.load();
        var hasInvestigation = aciStore.state.events.some(function (ev) {
          return ev.kind === "investigation" && ev.id === entry.id;
        });
        aciSync = "no-matching-investigation";
        if (hasInvestigation) {
          if (outcome === null) {
            var retracted = aciStore.retractOutcome(entry.id);
            aciSync = retracted && retracted.persisted === false
              ? "retraction-not-persisted" : "retracted";
            if (retracted && retracted.retracted === true &&
                retracted.persisted === true) {
              aciProjection = { state: "retracted", persisted: true,
                neededAction: null, actionTaken: null,
                signalCount: 0, appliedStrategyCount: Array.isArray(
                  retracted.reverted) ? retracted.reverted.length : 0 };
            }
          } else {
            var aciOutcome = aciStore.captureOutcome({
              id: entry.id, outcome: outcome,
              score: Number.isInteger(entry.originalScore) ? entry.originalScore : entry.score
            });
            aciSync = aciOutcome && aciOutcome.persisted === false
              ? "not-persisted" : "synced";
            if (aciOutcome && aciOutcome.persisted === true) {
              aciProjection = {
                state: outcome === true ? "held" : "failed",
                persisted: true,
                neededAction: aciOutcome.neededAction || null,
                actionTaken: aciOutcome.actionTaken || null,
                signalCount: Array.isArray(aciOutcome.signals)
                  ? aciOutcome.signals.length : 0,
                appliedStrategyCount: Array.isArray(
                  aciOutcome.appliedStrategyIds)
                    ? aciOutcome.appliedStrategyIds.length : 0
              };
            }
          }
        }
      }
    } catch (aciError) {
      aciSync = "failed";
      if (typeof console !== "undefined" && console.warn)
        console.warn("ACI outcome sync failed; vault outcome remains saved.", aciError);
    }
    /* Emit only a redacted outcome projection for the CLR operational
       ledger. The claim text and evidence remain in their owner stores. */
    try {
      if (typeof window !== "undefined" &&
          typeof window.dispatchEvent === "function" &&
          typeof window.CustomEvent === "function") {
        window.dispatchEvent(new window.CustomEvent(
          "apexvoidx-vault-outcome-recorded", { detail: {
            recordId: entry.id,
            outcome: outcome === null ? "reset" : (outcome ? "held" : "failed"),
            score: Number.isInteger(entry.originalScore) ? entry.originalScore : entry.score,
            aciSync: aciSync,
            at: new Date().toISOString()
          } }));
      }
    } catch (eventError) { /* operational trace is best-effort */ }
    /* Project only a persisted ACI outcome label and bounded policy metadata.
       The owner-entered label is not represented as an independently verified fact. */
    try {
      if (aciProjection && aciProjection.persisted === true &&
          typeof window !== "undefined" &&
          typeof window.dispatchEvent === "function" &&
          typeof window.CustomEvent === "function") {
        window.dispatchEvent(new window.CustomEvent(
          "apexvoidx-aci-outcome-recorded", { detail: {
            recordId: entry.id,
            outcomeState: aciProjection.state,
            neededAction: aciProjection.neededAction,
            actionTaken: aciProjection.actionTaken,
            signalCount: aciProjection.signalCount,
            appliedStrategyCount: aciProjection.appliedStrategyCount,
            persisted: true, origin: "native-core",
            labelSource: "owner-entered-vault"
          } }));
      }
    } catch (aciEventError) { /* specialist projection is best-effort */ }
    return entry;
  }

  function calibration() {
    var s = state();
    var entries = vault();
    return {
      filed: entries.length,
      resolved: s.resolved,
      brier: s.resolved ? Math.round((s.brierSum / s.resolved) * 1000) / 1000 : null,
      kind: "vault-click-outcome-calibration",
      label: "Vault click-outcome calibration (not governed claim Brier)",
      governedClaimBrier: { n: 0, status: "separate-governed-ledger-untouched" },
      operationalTaskBrier: "separate-native-browsing-ledger",
      weights: s.weights,
      events: s.events
    };
  }

  /* Mission006 import integrity helpers. Imported records are
     untrusted: a record must be grader-shaped (exactly one base
     check, known check keys with their frozen points, contributions
     summing to the score, band consistent with the score) before it
     can enter the vault, because vault records feed click-outcome
     calibration. When the grader module is loaded its tables are
     authoritative; on pages without it (the Intelligence import UI)
     exact structural mirrors below enforce the same shape —
     including the exact subject priors, never a points range and
     never an unknown subject. */
  var BAND_LABELS = ["Likely true", "Leaning true", "Unresolved",
                     "Leaning false", "Likely false"];
  /* Exact mirror of the frozen grader priors (grader.js PRIORS).
     If the grader tables ever change, this mirror must change in
     the same commit; a range check would let an import invent
     base points the grader never emits. */
  var STRUCT_PRIORS = { science: 55, health: 45, product: 50, news: 50,
                        history: 55, technology: 52, money: 42,
                        crypto: 35, other: 50 };
  var MAX_HISTORY_EVENTS = 1000;
  var MAX_CONFLICT_HISTORY = 50;
  var MAX_CONFLICT_INCOMING_CHARS = 262144;
  var STRUCT_SOURCE_POINTS = { primary: 22, expert: 16, reporting: 10,
                               social: -6, anonymous: -14 };
  var STRUCT_FLAG_POINTS = { urgency: -10, impersonation: -14,
                             recycled: -12, selling: -8, dated: 7,
                             falsifiable: 8 };
  var CORR_POINTS = [-8, 6, 12, 17];
  var EVIDENCE_STATES = ["not-investigated", "investigated-no-support",
    "investigated-contradictory", "insufficient-evidence", "contested",
    "supported", "resolved-observable"];

  function isPlainObject(x) {
    return !!x && typeof x === "object" && !Array.isArray(x);
  }
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function globalApi(name) {
    if (typeof window !== "undefined" && window[name]) return window[name];
    if (typeof globalThis !== "undefined" && globalThis[name]) return globalThis[name];
    return null;
  }
  function bandFor(score) {
    var grader = globalApi("OddityGrader");
    if (grader && typeof grader.band === "function") return grader.band(score);
    if (score >= 80) return "Likely true";
    if (score >= 62) return "Leaning true";
    if (score > 38) return "Unresolved";
    if (score > 20) return "Leaning false";
    return "Likely false";
  }
  function validDateValue(s) {
    return typeof s === "string" && s.length > 0 && s.length <= 64 &&
      !Number.isNaN(Date.parse(s)) && Date.parse(s) <= Date.now() + 86400000;
  }
  function boundedString(x, max) {
    return typeof x === "string" && x.length <= max;
  }
  /* Reject prototype-polluting keys, non-finite numbers, functions,
     and unbounded nesting anywhere inside an imported record. */
  function deepScan(value, depth, budget) {
    budget.nodes += 1;
    if (budget.nodes > 10000 || depth > 14) return false;
    if (value === null || value === undefined) return true;
    var t = typeof value;
    if (t === "string") return value.length <= 20000;
    if (t === "number") return Number.isFinite(value);
    if (t === "boolean") return true;
    if (Array.isArray(value)) {
      if (value.length > 5000) return false;
      return value.every(function (v) { return deepScan(v, depth + 1, budget); });
    }
    if (t === "object") {
      return Object.keys(value).every(function (k) {
        return ["__proto__", "constructor", "prototype"].indexOf(k) === -1 &&
          k.length <= 128 && deepScan(value[k], depth + 1, budget);
      });
    }
    return false;
  }
  function canonical(value) {
    if (value === undefined) return "null";
    if (Array.isArray(value)) {
      return "[" + value.map(canonical).join(",") + "]";
    }
    if (isPlainObject(value)) {
      return "{" + Object.keys(value).sort().filter(function (k) {
        return value[k] !== undefined;
      }).map(function (k) {
        return JSON.stringify(k) + ":" + canonical(value[k]);
      }).join(",") + "}";
    }
    return JSON.stringify(value);
  }
  function cloneJSON(value) { return JSON.parse(JSON.stringify(value)); }
  function hashString(s) {
    var fnv = 0x811c9dc5, djb = 5381;
    for (var i = 0; i < s.length; i++) {
      fnv = Math.imul(fnv ^ s.charCodeAt(i), 0x01000193);
      djb = (Math.imul(djb, 33) + s.charCodeAt(i)) | 0;
    }
    return (fnv >>> 0).toString(16) + "-" + (djb >>> 0).toString(16) +
      "-" + s.length.toString(16);
  }
  /* Fingerprint normalization: case, whitespace, punctuation,
     quoting style and symbol/degree restyling must not let the
     same claim enter twice (100°C == 100C == 100 degrees Celsius,
     $100 == 100 dollars, 5% == 5 percent, <5 == less than 5).
     Apostrophes/quotes are removed outright (don't == dont,
     "quoted" == quoted); other punctuation becomes a word break
     (well-known == well known, 3.5 stays distinct from 35).
     Symbols are mapped to their word forms, never erased, so
     meaning-bearing symbols stay distinct from the bare number
     and from each other ($100 != €100 != 100, 5% != 5, <5 != >5,
     -5 != 5); an unmapped symbol is kept as a codepoint token. */
  function normalizeClaimText(s) {
    /* HTML-entity restyling of a symbol is the same symbol
       (&deg;C == °C, &le; == ≤, &#176; == °). */
    var entities = { amp: "&", lt: "<", gt: ">", quot: "\"",
      apos: "'", nbsp: " ", deg: "°", plusmn: "±", times: "×",
      divide: "÷", le: "≤", ge: "≥", ne: "≠", approx: "≈",
      infin: "∞", alpha: "α", beta: "β", gamma: "γ", delta: "Δ",
      epsilon: "ε", theta: "θ", lambda: "λ", mu: "μ", pi: "π",
      sigma: "σ", phi: "φ", omega: "ω", Ohm: "Ω", micro: "µ",
      cent: "¢", pound: "£", yen: "¥", euro: "€", dollar: "$",
      percnt: "%", num: "#", commat: "@", sect: "§", para: "¶",
      copy: "©", reg: "®", trade: "™", hellip: "…",
      mdash: "—", ndash: "–", minus: "−", radic: "√",
      prime: "′", Prime: "″", permil: "‰", dagger: "†",
      Dagger: "‡", bull: "•", middot: "·", larr: "←",
      rarr: "→", harr: "↔", uarr: "↑", darr: "↓" };
    var text = String(s || "")
      .replace(/&#x([0-9a-f]+);/gi, function (m, hex) {
        var cp = parseInt(hex, 16);
        return cp <= 0x10ffff ? String.fromCodePoint(cp) : " ";
      })
      .replace(/&#(\d+);/g, function (m, dec) {
        var cp = Number(dec);
        return cp <= 0x10ffff ? String.fromCodePoint(cp) : " ";
      })
      .replace(/&([A-Za-z]+);/g, function (m, name) {
        return hasOwn(entities, name) ? entities[name] : m;
      })
      .replace(/[º˚]\s*c\b/gi, " celsius ")
      .replace(/[º˚]\s*f\b/gi, " fahrenheit ")
      /* Pre-NFKD: these decompose into a base symbol plus a
         combining mark that accent-stripping would erase
         (≠ must not collapse into =). Case-sensitive symbols
         whose case is semantic are also mapped first. */
      .replace(/≠|≢/g, " not equal to ")
      .replace(/≉/g, " not approximately ")
      .replace(/∉/g, " not in ")
      .replace(/≮/g, " not less than ")
      .replace(/≯/g, " not greater than ")
      .replace(/™/g, " trademark ")
      .replace(/″/g, " double prime ")
      .replace(/Ω/g, " ohm ")
      .replace(/Δ/g, " delta ")
      .replace(/Σ/g, " sum ")
      .replace(/Π/g, " product ")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[\u200c\u200d\ufe0e\ufe0f\ufeff]/g, "")
      .toLowerCase()
      .replace(/ß/g, "ss").replace(/æ/g, "ae").replace(/œ/g, "oe")
      .replace(/ø/g, "o").replace(/đ/g, "d").replace(/ł/g, "l")
      .replace(/þ/g, "th").replace(/ð/g, "d");
    text = text.replace(/(?<!\d)[-\u2010-\u2015](?!\d)/g, " ").replace(/<\s*=/g, " less than or equal to ").replace(/>\s*=/g, " greater than or equal to ");
    /* Word-form phrases canonicalized to the symbol's word form. */
    text = text
      .replace(/\bper\s+cent\b/g, "percent")
      .replace(/\bper\s+mille\b/g, "permille")
      .replace(/\bpct\b/g, "percent")
      .replace(/\bdegrees?\s+(?:celsius|centigrade)\b/g, "celsius")
      .replace(/\bdegrees?\s+fahrenheit\b/g, "fahrenheit")
      .replace(/\bdegrees?\s+kelvin\b/g, "kelvin")
      .replace(/\bcentigrade\b/g, "celsius")
      .replace(/\bdegrees?\s+c\b/g, "celsius")
      .replace(/\bdegrees?\s+f\b/g, "fahrenheit")
      .replace(/\bdeg\.?\s*c\b/g, "celsius")
      .replace(/\bdeg\.?\s*f\b/g, "fahrenheit")
      .replace(/\bless\s+than\s+or\s+equal\s+to\b/g, "less than or equal to")
      .replace(/\bgreater\s+than\s+or\s+equal\s+to\b/g,
        "greater than or equal to")
      .replace(/\bat\s+most\b/g, "less than or equal to")
      .replace(/\bat\s+least\b/g, "greater than or equal to")
      .replace(/\bnot\s+equal\s+to\b/g, "not equal to")
      .replace(/\bunequal\s+to\b/g, "not equal to")
      .replace(/\bequals\b/g, "equal to")
      .replace(/\bapprox\.?\b/g, "approximately")
      .replace(/\bnegative\s+(?=\d)/g, "minus ")
      .replace(/\bno\.\s*(?=\d)/g, "number ")
      .replace(/\bpound\s+sterling\b/g, "pound")
      .replace(/\broubles?\b/g, "ruble")
      .replace(/\b(dollar|euro|pound|rupee|ruble|franc|cent|bitcoin|lira|hryvnia)s\b/g,
        "$1");
    /* Degree/temperature: °C, ° C, ℃ (NFKD -> °C), 100C and
       100 degrees Celsius are one claim; a bare degree is the
       angle word, so 90° == 90 degrees but stays distinct. */
    text = text
      .replace(/°\s*c\b/g, " celsius ")
      .replace(/°\s*f\b/g, " fahrenheit ")
      .replace(/°\s*k\b/g, " kelvin ")
      .replace(/°/g, " degrees ")
      .replace(/\bdegree\b/g, "degrees")
      .replace(/(\d)\s*c\b/g, "$1 celsius")
      .replace(/(\d)\s*f\b/g, "$1 fahrenheit")
      .replace(/(\d)\s*k\b/g, "$1 kelvin");
    /* Currency: symbol/code and word form canonicalize to
       "<number> [scale] <currency>" whichever side they were on
       ($100 million == 100 million dollars == USD 100 million). */
    var currencySymbols = { "$": "dollar", "€": "euro", "£": "pound",
      "¥": "yen", "₹": "rupee", "₽": "ruble", "₩": "won",
      "₺": "lira", "₴": "hryvnia", "₿": "bitcoin", "¢": "cent" };
    var currencyCodes = { usd: "dollar", eur: "euro", gbp: "pound",
      jpy: "yen", cny: "yuan", inr: "rupee", krw: "won",
      chf: "franc", aud: "australian dollar",
      cad: "canadian dollar", nzd: "new zealand dollar",
      hkd: "hong kong dollar", sgd: "singapore dollar",
      btc: "bitcoin" };
    var scale = "(?:\\s+(thousand|million|billion|trillion))?";
    text = text.replace(
      new RegExp("([$€£¥₹₽₩₺₴₿¢])\\s*(\\d[\\d,]*(?:\\.\\d+)?)" + scale, "g"),
      function (m, sym, num, sc) {
        return num + (sc ? " " + sc : "") + " " + currencySymbols[sym] + " ";
      });
    text = text.replace(
      new RegExp("(\\d[\\d,]*(?:\\.\\d+)?)" + scale +
        "\\s*([$€£¥₹₽₩₺₴₿¢])", "g"),
      function (m, num, sc, sym) {
        return num + (sc ? " " + sc : "") + " " + currencySymbols[sym] + " ";
      });
    text = text.replace(
      new RegExp("\\b(usd|eur|gbp|jpy|cny|inr|krw|chf|aud|cad|nzd|hkd|sgd|btc)" +
        "\\s*(\\d[\\d,]*(?:\\.\\d+)?)" + scale, "g"),
      function (m, code, num, sc) {
        return num + (sc ? " " + sc : "") + " " + currencyCodes[code] + " ";
      });
    text = text.replace(
      new RegExp("(\\d[\\d,]*(?:\\.\\d+)?)" + scale +
        "\\s*(usd|eur|gbp|jpy|cny|inr|krw|chf|aud|cad|nzd|hkd|sgd|btc)\\b", "g"),
      function (m, num, sc, code) {
        return num + (sc ? " " + sc : "") + " " + currencyCodes[code] + " ";
      });
    Object.keys(currencySymbols).forEach(function (sym) {
      text = text.split(sym).join(" " + currencySymbols[sym] + " ");
    });
    Object.keys(currencyCodes).forEach(function (code) {
      text = text.replace(new RegExp("\\b" + code + "\\b", "g"),
        " " + currencyCodes[code] + " ");
    });
    /* Operators and common symbols -> word forms. Multi-character
       ASCII forms first so !=, <=, ->, && are not split apart. */
    text = text
      .replace(/!=|<>/g, " not equal to ")
      .replace(/<=/g, " less than or equal to ")
      .replace(/>=/g, " greater than or equal to ")
      .replace(/==/g, " equal to ")
      .replace(/->|=>/g, " to ")
      .replace(/<-/g, " from ")
      .replace(/&&/g, " and ")
      .replace(/\|\|/g, " or ")
      .replace(/≤/g, " less than or equal to ")
      .replace(/≥/g, " greater than or equal to ")
      .replace(/≈|≃|≅/g, " approximately ")
      .replace(/±/g, " plus or minus ")
      .replace(/×/g, " times ")
      .replace(/÷/g, " divided by ")
      .replace(/√/g, " square root of ")
      .replace(/∛/g, " cube root of ")
      .replace(/∞/g, " infinity ")
      .replace(/%/g, " percent ")
      .replace(/‰/g, " permille ")
      .replace(/&/g, " and ")
      .replace(/@/g, " at ")
      .replace(/§/g, " section ")
      .replace(/¶/g, " paragraph ")
      .replace(/©/g, " copyright ")
      .replace(/®/g, " registered ")
      .replace(/™/g, " trademark ")
      .replace(/†/g, " dagger ")
      .replace(/‡/g, " double dagger ")
      .replace(/′/g, " prime ")
      .replace(/″/g, " double prime ")
      .replace(/→|⟶|➔/g, " to ")
      .replace(/←/g, " from ")
      .replace(/↔/g, " to and from ")
      .replace(/⇒/g, " implies ")
      .replace(/⇔/g, " if and only if ")
      .replace(/↑|↗/g, " up ")
      .replace(/↓|↘/g, " down ")
      .replace(/∈/g, " in ")
      .replace(/∉/g, " not in ")
      .replace(/⊆/g, " subset of or equal to ")
      .replace(/⊂/g, " subset of ")
      .replace(/∪/g, " union ")
      .replace(/∩/g, " intersection ")
      .replace(/∅/g, " empty set ")
      .replace(/∫/g, " integral ")
      .replace(/∂/g, " partial ")
      .replace(/∇/g, " nabla ")
      .replace(/∑/g, " sum ")
      .replace(/∏/g, " product ")
      .replace(/</g, " less than ")
      .replace(/>/g, " greater than ")
      .replace(/=/g, " equal to ")
      .replace(/\+/g, " plus ")
      .replace(/−/g, " minus ")
      /* A leading hyphen before a number is a minus sign
         (-5 == minus 5); a hyphen between words/numbers is a
         separator (well-known == well known, 2026-12-20 and
         ranges keep their parts). */
      .replace(/(^|[\s(=<>+*/,:;[\]{}!?'‘’"“”&|~])-\s*(?=\d|\.\d)/g,
        "$1 minus ")
      .replace(/(\d)\s*\*\s*(?=\d)/g, "$1 times ")
      .replace(/\*/g, " star ")
      .replace(/(\d)\s*x\s*(?=\d)/g, "$1 times ")
      .replace(/(\d)x\b/g, "$1 times")
      .replace(/(\d)\s*\/\s*(?=\d)/g, "$1 over ")
      .replace(/(\d)\s*⁄\s*(?=\d)/g, "$1 over ")
      .replace(/\//g, " slash ")
      .replace(/\\/g, " backslash ")
      .replace(/\|/g, " bar ")
      .replace(/\^/g, " power ")
      .replace(/~/g, " approximately ")
      /* #: number before a digit (#1 == number 1), sharp after a
         letter (c# == c sharp), hashtag marker before a word. */
      .replace(/#\s*(?=\d)/g, " number ")
      .replace(/(\p{L})#/gu, "$1 sharp ")
      .replace(/#/g, " ");
    /* Greek letters -> names (α == alpha, π == pi, µ/μ == micro). */
    var greek = { "α": "alpha", "β": "beta", "γ": "gamma",
      "δ": "delta", "ε": "epsilon", "ζ": "zeta", "η": "eta",
      "θ": "theta", "ι": "iota", "κ": "kappa", "λ": "lambda",
      "μ": "micro", "ν": "nu", "ξ": "xi", "ο": "omicron",
      "π": "pi", "ρ": "rho", "σ": "sigma", "ς": "sigma",
      "τ": "tau", "υ": "upsilon", "φ": "phi", "χ": "chi",
      "ψ": "psi", "ω": "omega" };
    Object.keys(greek).forEach(function (letter) {
      text = text.split(letter).join(" " + greek[letter] + " ");
    });
    /* Numbers: thousands separators and leading zeros are
       restyling (1,000 == 1000, 01 == 1); a decimal point is
       meaning (3.5 == 3 point 5, distinct from 35 and from 3 5),
       with trailing fraction zeros trimmed (3.50 == 3.5). */
    text = text
      .replace(/(\d),(?=\d{3}\b)/g, "$1")
      .replace(/(\d),(?=\d{3}\b)/g, "$1")
      .replace(/(\d+)\.(\d+)/g, function (m, whole, frac) {
        var trimmed = frac.replace(/0+$/, "");
        return trimmed ? whole + " point " + trimmed : whole;
      })
      .replace(/(^|\D)\.(\d)/g, "$1 0 point $2")
      .replace(/\b0+(\d)/g, "$1");
    return text
      .replace(/['‘’`´"“”«»‹›]/g, "")
      /* Remaining punctuation is a word break; any other symbol
         is preserved as a codepoint token so two different
         symbols never collapse into each other or into nothing. */
      .replace(/[^\p{L}\p{N}\s]/gu, function (ch) {
        return ".,;:!?()[]{}<>-–—‐‑•·…_".indexOf(ch) !== -1
          ? " "
          : " sym" + ch.codePointAt(0).toString(16) + " ";
      })
      .replace(/\s+/g, " ").trim();
  }
  /* filedAt day tolerance: the same verdict re-exported with a
     date-only stamp, a timezone shift, or a time-of-day difference
     is one verdict. A re-filing a full day or more later is a new
     verdict. An absent filedAt matches any date, so stripping it
     cannot smuggle a duplicate past the fingerprint. */
  function filedAtCompatible(a, b) {
    if (!a || !b) return true;
    if (a === b) return true;
    var ta = Date.parse(a), tb = Date.parse(b);
    if (Number.isNaN(ta) || Number.isNaN(tb)) return false;
    return Math.abs(ta - tb) < 86400000;
  }
  /* Publication state never travels on import: published / status /
     approval are stripped from the record and from every preserved
     conflict copy inside its history, recursively. Only the owner
     publication gate on this device can set them again. */
  function stripPublicationState(entry) {
    if (!isPlainObject(entry)) return entry;
    delete entry.published;
    delete entry.status;
    delete entry.approval;
    if (Array.isArray(entry.history)) {
      entry.history.forEach(function (h) {
        if (h && isPlainObject(h.incoming)) stripPublicationState(h.incoming);
      });
    }
    return entry;
  }
  function baseSubjectOf(entry) {
    if (entry && typeof entry.subject === "string" && entry.subject) {
      return entry.subject;
    }
    var checks = entry && Array.isArray(entry.checks) ? entry.checks : [];
    for (var i = 0; i < checks.length; i++) {
      if (checks[i] && checks[i].base &&
          typeof checks[i].key === "string" &&
          checks[i].key.indexOf("base:") === 0) {
        return checks[i].key.slice(5);
      }
    }
    return null;
  }
  /* Semantic identity of a verdict: same claim text (normalized,
     punctuation/quote-insensitive), same score, same subject, same
     check contributions. filedAt is compared separately with day
     tolerance (filedAtCompatible). Outcome/history/band are
     deliberately excluded so a divergent copy of the same verdict
     is a conflict to preserve, not a second record to double-count
     in calibration. */
  function identityKey(entry) {
    var checks = (Array.isArray(entry.checks) ? entry.checks : [])
      .map(function (c) {
        return [c && typeof c.key === "string" ? c.key : "",
                c ? c.points : null, c && c.base ? 1 : 0];
      })
      .sort(function (a, b) { return String(a[0]).localeCompare(String(b[0])); });
    return canonical([normalizeClaimText(entry.claim),
      entry.score, baseSubjectOf(entry), checks]);
  }
  /* Comparison form for idempotent re-import: local import /
     import-conflict history events and fields this module itself
     normalizes (originalScore, outcome, history) do not count as
     divergence. */
  function normalizedForCompare(entry, ignoreId, ignoreFiledAt) {
    var copy = cloneJSON(entry);
    if (ignoreId) delete copy.id;
    if (ignoreFiledAt) delete copy.filedAt;
    /* Publication state is stripped on import, so it can never be
       the divergence that turns a duplicate into a conflict. */
    stripPublicationState(copy);
    copy.originalScore = copy.score;
    copy.claim = normalizeClaimText(copy.claim);
    if (isPlainObject(copy.claimRecord)) {
      if (typeof copy.claimRecord.originalClaim === "string") {
        copy.claimRecord.originalClaim =
          normalizeClaimText(copy.claimRecord.originalClaim);
      }
      if (typeof copy.claimRecord.exactText === "string") {
        copy.claimRecord.exactText =
          normalizeClaimText(copy.claimRecord.exactText);
      }
    }
    if (copy.outcome === undefined) copy.outcome = null;
    copy.history = (Array.isArray(copy.history) ? copy.history : [])
      .filter(function (h) {
        return !(h && (h.type === "import" || h.type === "import-conflict"));
      });
    return canonical(copy);
  }

  function validateChecks(entry) {
    var checks = entry.checks;
    if (!Array.isArray(checks) || checks.length < 1 || checks.length > 32) {
      return "checks must be a list of 1-32 contributions";
    }
    var grader = globalApi("OddityGrader");
    var priors = grader && isPlainObject(grader.PRIORS)
      ? grader.PRIORS : STRUCT_PRIORS;
    var sourcePoints = grader && isPlainObject(grader.SOURCE_POINTS)
      ? grader.SOURCE_POINTS : STRUCT_SOURCE_POINTS;
    var flagPoints = grader && isPlainObject(grader.FLAG_POINTS)
      ? grader.FLAG_POINTS : STRUCT_FLAG_POINTS;
    var baseCount = 0, sourceCount = 0, corrCount = 0, clampCount = 0;
    var extraCount = 0, seenCheckKeys = new Set();
    var sum = 0, sumNoClamp = 0;
    for (var i = 0; i < checks.length; i++) {
      var c = checks[i];
      if (!isPlainObject(c) || !boundedString(c.label, 500) || !c.label ||
          !Number.isInteger(c.points) || Math.abs(c.points) > 100) {
        return "check " + i + " is malformed";
      }
      if (c.key !== undefined && !boundedString(c.key, 64)) {
        return "check " + i + " key is malformed";
      }
      /* Canonical grader shape only: the base flag is exactly
         true on the base check and absent everywhere else.
         A truthy/falsy stand-in (1, "yes", false) is a restyled
         record the grader never emits. */
      if (c.base !== undefined && c.base !== true) {
        return "check " + i + " base flag is not canonical";
      }
      if (typeof c.key === "string") {
        if (seenCheckKeys.has(c.key)) return "duplicate check key " + c.key;
        seenCheckKeys.add(c.key);
      }
      sum += c.points;
      if (c.base) {
        baseCount += 1;
        if (typeof c.key !== "string" || c.key.indexOf("base:") !== 0) {
          return "base check must carry a base:<subject> key";
        }
        var subject = c.key.slice(5);
        if (!/^[a-z]{2,20}$/.test(subject)) return "base subject malformed";
        if (entry.subject !== undefined && entry.subject !== subject) {
          return "base subject does not match record subject";
        }
        if (!hasOwn(priors, subject)) return "unknown base subject";
        if (c.points !== priors[subject]) {
          return "base points do not match the grader prior";
        }
        sumNoClamp += c.points;
        continue;
      }
      if (typeof c.key === "string" && c.key.indexOf("base:") === 0) {
        return "base key without base flag";
      }
      if (c.key === undefined) {
        /* The grader's only keyless check is the 2-98 clamp. */
        clampCount += 1;
        if (c.label.indexOf("Score held inside") !== 0) {
          return "keyless check is not the score clamp";
        }
        continue;
      }
      sumNoClamp += c.points;
      var parts = c.key.split(":");
      if (parts[0] === "source" && parts.length === 2) {
        sourceCount += 1;
        if (!hasOwn(sourcePoints, parts[1]) ||
            c.points !== sourcePoints[parts[1]]) {
          return "source check points do not match the frozen table";
        }
      } else if (parts[0] === "corr" && parts.length === 2) {
        corrCount += 1;
        /* Canonical keys only: exactly corr:0, corr:1, corr:2 or
           corr:3. Numeric restylings Number() would accept —
           corr:01, corr:+1, corr:1.0, corr:1e0, corr:0x1,
           corr: 1, corr: (empty) — are different keys for
           fingerprinting and learned weights, so they must not
           enter as a second spelling of the same check. The
           other key families are likewise exact-match only
           (frozen-table lookup / literal comparison), never
           case-, whitespace- or sign-insensitive. */
        if (!/^[0-3]$/.test(parts[1]) ||
            c.points !== CORR_POINTS[Number(parts[1])]) {
          return "corroboration check points do not match the frozen table";
        }
      } else if (parts[0] === "extra" && parts.length === 2) {
        extraCount += 1;
        var extra = parts[1] === "extraordinary" ? -18
          : parts[1] === "surprising" ? -8 : null;
        if (extra === null || c.points !== extra) {
          return "extraordinary check points do not match the frozen table";
        }
      } else if (parts[0] === "flag" && parts.length === 2) {
        if (!hasOwn(flagPoints, parts[1]) ||
            c.points !== flagPoints[parts[1]]) {
          return "flag check points do not match the frozen table";
        }
      } else if (c.key === "secrecy") {
        if (c.points !== -8) return "secrecy check points do not match";
      } else if (c.key === "learned") {
        /* Scoring is frozen and learned weights are never applied
           to grades, so a learned check in an imported record is
           an unverifiable adjustment the grader no longer emits:
           reject it outright instead of cap-checking it. */
        return "learned adjustment check is not importable";
      } else {
        return "unknown check key " + c.key;
      }
    }
    if (baseCount !== 1) return "exactly one base check is required";
    if (sourceCount !== 1) return "exactly one source check is required";
    if (corrCount !== 1) return "exactly one corroboration check is required";
    if (clampCount > 1) return "at most one clamp check is allowed";
    /* The grader emits extraordinary XOR surprising, never both:
       stacking them is a -26 the frozen grader cannot produce. */
    if (extraCount > 1) {
      return "extraordinary and surprising checks are mutually exclusive";
    }
    if (sum !== entry.score) {
      return "check contributions do not sum to the score";
    }
    if (clampCount === 1 &&
        (sumNoClamp >= 2 && sumNoClamp <= 98 ||
         entry.score !== clamp(sumNoClamp, 2, 98))) {
      return "clamp check does not explain the score";
    }
    return null;
  }

  function validateClaimRecord(entry) {
    var rec = entry.claimRecord;
    if (rec === undefined || rec === null) return null;
    if (!isPlainObject(rec)) return "claimRecord must be an object";
    if (rec.schema !== "ef-v1") return "claimRecord schema must be ef-v1";
    if (rec.performanceSystem !== "claim") {
      return "claimRecord performanceSystem must be claim";
    }
    if (EVIDENCE_STATES.indexOf(rec.evidenceState) === -1) {
      return "claimRecord evidenceState invalid";
    }
    var expectedClaim = entry.claim.slice(0, 4000);
    if (rec.originalClaim !== expectedClaim ||
        (rec.exactText !== undefined && rec.exactText !== expectedClaim)) {
      return "claimRecord claim does not match the record claim";
    }
    if (rec.stance !== undefined &&
        ["positive", "negative", "uncertain"].indexOf(rec.stance) === -1) {
      return "claimRecord stance invalid";
    }
    if (!Array.isArray(rec.atoms) || rec.atoms.length < 1 ||
        rec.atoms.length > 500) {
      return "claimRecord atoms out of bounds";
    }
    var atomsOk = rec.atoms.every(function (a) {
      return isPlainObject(a) && boundedString(a.exactText, 4000) &&
        ["positive", "negative", "uncertain"].indexOf(a.stance) !== -1 &&
        (a.numbers === undefined || (Array.isArray(a.numbers) &&
          a.numbers.length <= 12 &&
          a.numbers.every(function (n) { return boundedString(n, 64); }))) &&
        (a.dates === undefined || (Array.isArray(a.dates) &&
          a.dates.length <= 8 &&
          a.dates.every(function (d) { return boundedString(d, 64); })));
    });
    if (!atomsOk) return "claimRecord atom malformed";
    if (rec.sources !== undefined &&
        (!Array.isArray(rec.sources) || rec.sources.length > 50 ||
         !rec.sources.every(function (s) {
           return isPlainObject(s) &&
             (s.id === undefined || boundedString(s.id, 200)) &&
             (s.name === undefined || boundedString(s.name, 200)) &&
             (s.url === undefined || boundedString(s.url, 1000)) &&
             (s.originId === undefined || boundedString(s.originId, 200)) &&
             (s.role === undefined || ["primary", "expert", "reporting",
               "social", "anonymous", "unknown"].indexOf(s.role) !== -1) &&
             (s.stance === undefined || ["supporting", "contradicting",
               "neutral", "unknown"].indexOf(s.stance) !== -1);
         }))) {
      return "claimRecord sources out of bounds";
    }
    if (rec.evidence !== undefined &&
        (!Array.isArray(rec.evidence) || rec.evidence.length > 100 ||
         !rec.evidence.every(function (e) {
           return isPlainObject(e) &&
             (e.sourceId === undefined || boundedString(e.sourceId, 200)) &&
             (e.passage === undefined || boundedString(e.passage, 2000)) &&
             (e.url === undefined || boundedString(e.url, 1000)) &&
             (e.stance === undefined || ["supporting", "contradicting",
               "neutral", "unknown"].indexOf(e.stance) !== -1) &&
             (e.quality === undefined || ["primary", "expert", "reporting",
               "social", "anonymous", "unknown"].indexOf(e.quality) !== -1);
         }))) {
      return "claimRecord evidence out of bounds";
    }
    if (rec.primarySource !== undefined && rec.primarySource !== null &&
        (!isPlainObject(rec.primarySource) ||
         !boundedString(rec.primarySource.id || "", 200) ||
         !boundedString(rec.primarySource.name || "", 200) ||
         !boundedString(rec.primarySource.url || "", 1000) ||
         !boundedString(rec.primarySource.originId || "", 200))) {
      return "claimRecord primarySource malformed";
    }
    if (rec.investigation !== undefined) {
      var inv = rec.investigation;
      if (!isPlainObject(inv) ||
          (inv.searched !== undefined && typeof inv.searched !== "boolean") ||
          (inv.counterSearched !== undefined &&
            typeof inv.counterSearched !== "boolean") ||
          (inv.searchedAt !== undefined && inv.searchedAt !== null &&
            !validDateValue(inv.searchedAt)) ||
          (inv.query !== undefined && inv.query !== null &&
            !boundedString(inv.query, 500)) ||
          (inv.counterQuery !== undefined && inv.counterQuery !== null &&
            !boundedString(inv.counterQuery, 500)) ||
          (inv.coder !== undefined && inv.coder !== null &&
            !boundedString(inv.coder, 100))) {
        return "claimRecord investigation malformed";
      }
    }
    if (rec.independence !== undefined) {
      var ind = rec.independence;
      var counts = ["rawSourceCount", "independentBase",
                    "independentSupporting", "independentContradicting"];
      if (!isPlainObject(ind) || !counts.every(function (k) {
            return ind[k] === undefined ||
              (Number.isInteger(ind[k]) && ind[k] >= 0 && ind[k] <= 10000);
          }) ||
          (ind.independentBase !== undefined &&
            ind.rawSourceCount !== undefined &&
            ind.independentBase > ind.rawSourceCount) ||
          (ind.nodes !== undefined &&
            (!Array.isArray(ind.nodes) || ind.nodes.length > 100)) ||
          (ind.roots !== undefined &&
            (!Array.isArray(ind.roots) || ind.roots.length > 100)) ||
          (ind.warnings !== undefined &&
            (!Array.isArray(ind.warnings) || ind.warnings.length > 100 ||
             !ind.warnings.every(function (w) {
               return boundedString(w, 500);
             })))) {
        return "claimRecord independence out of bounds";
      }
    }
    if (rec.priority !== undefined &&
        (!isPlainObject(rec.priority) ||
         (rec.priority.total !== undefined &&
           (!Number.isFinite(rec.priority.total) ||
            rec.priority.total < 0 || rec.priority.total > 112)))) {
      return "claimRecord priority out of bounds";
    }
    if (rec.resolution !== undefined) {
      var res = rec.resolution;
      if (!isPlainObject(res) ||
          (res.criteria !== undefined && res.criteria !== null &&
            !boundedString(res.criteria, 1000)) ||
          (res.expectedObservationDate !== undefined &&
            res.expectedObservationDate !== null &&
            !boundedString(res.expectedObservationDate, 40)) ||
          (res.outcome !== undefined && res.outcome !== null &&
            typeof res.outcome !== "boolean")) {
        return "claimRecord resolution malformed";
      }
    }
    if (rec.assertedCorroboration !== undefined &&
        rec.assertedCorroboration !== null &&
        (!Number.isInteger(rec.assertedCorroboration) ||
         rec.assertedCorroboration < 0 || rec.assertedCorroboration > 3)) {
      return "claimRecord assertedCorroboration out of bounds";
    }
    if (rec.missingEvidence !== undefined &&
        (!Array.isArray(rec.missingEvidence) ||
         rec.missingEvidence.length > 20 ||
         !rec.missingEvidence.every(function (m) {
           return boundedString(m, 300);
         }))) {
      return "claimRecord missingEvidence out of bounds";
    }
    /* When the evidence foundation is loaded, its own validator is
       authoritative for derived fields (evidence state, independence
       counts recomputed from sources). */
    var ef = globalApi("ApexEvidenceFoundation");
    if (ef && typeof ef.validateClaimRecord === "function") {
      var verdict = ef.validateClaimRecord(rec);
      if (!verdict || !verdict.ok) {
        return "claimRecord failed evidence-foundation validation (" +
          ((verdict && verdict.errors) || []).join(", ") + ")";
      }
    }
    return null;
  }

  function validateHistory(entry, depth) {
    if (entry.history === undefined) return null;
    if (!Array.isArray(entry.history) ||
        entry.history.length > MAX_HISTORY_EVENTS) {
      return "history must be a list of at most 1000 events";
    }
    /* Conflict history is capped at the same bound preserveConflict
       enforces when appending, so a vault this module writes can
       always be exported and re-imported (round-trip), and a
       crafted import cannot arrive with unbounded preserved copies. */
    var conflictCount = entry.history.filter(function (h) {
      return h && h.type === "import-conflict";
    }).length;
    if (conflictCount > MAX_CONFLICT_HISTORY) {
      return "import-conflict history exceeds cap of " +
        MAX_CONFLICT_HISTORY;
    }
    for (var i = 0; i < entry.history.length; i++) {
      var h = entry.history[i];
      if (!isPlainObject(h) || !boundedString(h.type, 64) || !h.type) {
        return "history event " + i + " malformed";
      }
      if (h.at !== undefined && !validDateValue(h.at)) {
        return "history event " + i + " timestamp invalid";
      }
      if (h.system !== undefined && !boundedString(h.system, 64)) {
        return "history event " + i + " system malformed";
      }
      if (h.reason !== undefined && h.reason !== null &&
          !boundedString(h.reason, 500)) {
        return "history event " + i + " reason out of bounds";
      }
      var outcomeFields = ["from", "to"];
      for (var j = 0; j < outcomeFields.length; j++) {
        var v = h[outcomeFields[j]];
        if (v !== undefined && v !== null && typeof v !== "boolean") {
          return "history event " + i + " outcome field malformed";
        }
      }
      var scoreFields = ["score", "scoreAtMarking", "fromScore", "toScore"];
      for (var k = 0; k < scoreFields.length; k++) {
        var sv = h[scoreFields[k]];
        if (sv !== undefined && sv !== null &&
            (!Number.isInteger(sv) || sv < 2 || sv > 98)) {
          return "history event " + i + " score field out of bounds";
        }
      }
      if (h.band !== undefined && h.band !== null &&
          BAND_LABELS.indexOf(h.band) === -1) {
        return "history event " + i + " band invalid";
      }
      if (h.fingerprint !== undefined && !boundedString(h.fingerprint, 128)) {
        return "history event " + i + " fingerprint malformed";
      }
      if (h.incomingOmitted !== undefined &&
          !boundedString(h.incomingOmitted, 64)) {
        return "history event " + i + " incomingOmitted malformed";
      }
      if (h.incoming !== undefined) {
        if (!isPlainObject(h.incoming) || depth >= 2) {
          return "history event " + i + " preserved record malformed";
        }
        if (JSON.stringify(h.incoming).length >
            MAX_CONFLICT_INCOMING_CHARS) {
          return "history event " + i + " preserved record oversized";
        }
        var nested = validateEntry(h.incoming, depth + 1);
        if (nested) {
          return "history event " + i + " preserved record: " + nested.reason;
        }
      }
      if (JSON.stringify(h).length > 524288) {
        return "history event " + i + " oversized";
      }
    }
    return null;
  }

  /* Full imported-record validation. Returns null when valid, else
     {structural, reason}. Structural failures are grader-shape /
     consistency failures; the rest are type/bounds failures. */
  function validateEntry(entry, depth) {
    function fail(reason, structural) {
      return { reason: reason, structural: !!structural };
    }
    if (!isPlainObject(entry)) return fail("record is not an object");
    if (entry.schemaVersion !== undefined && entry.schemaVersion !== 1)
      return fail("record uses an unsupported schema version");
    if (typeof entry.id !== "string" || !entry.id || entry.id.length > 128 ||
        ["__proto__", "constructor", "prototype"].indexOf(entry.id) !== -1) {
      return fail("record id malformed");
    }
    if (typeof entry.claim !== "string" || !entry.claim.trim() ||
        entry.claim.length > 20000) {
      return fail("record claim malformed");
    }
    if (!Number.isInteger(entry.score) || entry.score < 2 || entry.score > 98) {
      return fail("record score outside 2-98");
    }
    /* The scored forecast is immutable: originalScore, when present,
       must be the score itself — never a second, divergent forecast
       that calibration could be computed from. */
    if (entry.originalScore !== undefined &&
        (!Number.isInteger(entry.originalScore) ||
         entry.originalScore < 2 || entry.originalScore > 98 ||
         entry.originalScore !== entry.score)) {
      return fail("originalScore must equal score within 2-98", true);
    }
    if (!deepScan(entry, 0, { nodes: 0 })) {
      return fail("record contains dangerous keys or unbounded data");
    }
    if (JSON.stringify(entry).length > 1048576) {
      return fail("record oversized");
    }
    if (entry.outcome !== undefined && entry.outcome !== null &&
        typeof entry.outcome !== "boolean") {
      return fail("record outcome malformed");
    }
    if (entry.filedAt !== undefined && !validDateValue(entry.filedAt)) {
      return fail("record filedAt invalid or in the future", true);
    }
    if (entry.resolvedAt !== undefined && entry.resolvedAt !== null &&
        !validDateValue(entry.resolvedAt)) {
      return fail("record resolvedAt invalid");
    }
    if (entry.subject !== undefined &&
        !boundedString(entry.subject, 20)) {
      return fail("record subject malformed");
    }
    if (entry.band !== undefined &&
        entry.band !== bandFor(entry.score)) {
      return fail("band inconsistent with score", true);
    }
    if (entry.currentScore !== undefined &&
        (!Number.isInteger(entry.currentScore) ||
         entry.currentScore < 2 || entry.currentScore > 98)) {
      return fail("currentScore outside 2-98");
    }
    if (entry.currentBand !== undefined && entry.currentBand !== null &&
        (BAND_LABELS.indexOf(entry.currentBand) === -1 ||
         (entry.currentScore !== undefined &&
          entry.currentBand !== bandFor(entry.currentScore)))) {
      return fail("currentBand inconsistent with currentScore", true);
    }
    var checksError = validateChecks(entry);
    if (checksError) return fail(checksError, true);
    if (entry.decision !== undefined && entry.decision !== null) {
      var d = entry.decision;
      if (!isPlainObject(d) || !Array.isArray(d.evidence) ||
          d.evidence.length > 100 ||
          !d.evidence.every(function (e) { return isPlainObject(e); }) ||
          !isPlainObject(d.policyVersions) ||
          Object.keys(d.policyVersions).length > 20 ||
          !Object.keys(d.policyVersions).every(function (k) {
            return d.policyVersions[k] === null ||
              boundedString(d.policyVersions[k], 100);
          })) {
        return fail("decision record malformed", true);
      }
    }
    if (entry.evidenceCapture !== undefined &&
        entry.evidenceCapture !== null &&
        !isPlainObject(entry.evidenceCapture)) {
      return fail("evidenceCapture malformed");
    }
    var claimError = validateClaimRecord(entry);
    if (claimError) return fail(claimError, true);
    var historyError = validateHistory(entry, depth || 0);
    if (historyError) return fail(historyError, true);
    return null;
  }

  /* Existing local state is grandfathered (kept as-is) but never
     silently destroyed: unparseable / non-list / duplicate-id /
     malformed-entry vaults are quarantined byte-for-byte before an
     import may overwrite them. */
  function parseExistingVault() {
    var raw = null;
    try { raw = localStorage.getItem(VAULT_KEY); } catch (error) { raw = null; }
    if (raw === null || raw === undefined) {
      return { entries: [], corruptRaw: null, dropped: 0 };
    }
    var parsed;
    try { parsed = JSON.parse(raw); } catch (error) {
      return { entries: [], corruptRaw: String(raw), dropped: 0 };
    }
    if (!Array.isArray(parsed)) {
      return { entries: [], corruptRaw: String(raw), dropped: 0 };
    }
    var seen = new Set(), entries = [], dropped = 0;
    parsed.forEach(function (e) {
      if (!isPlainObject(e) || typeof e.id !== "string" || !e.id ||
          seen.has(e.id)) {
        dropped += 1;
        return;
      }
      seen.add(e.id);
      entries.push(e);
    });
    return { entries: entries, corruptRaw: dropped ? String(raw) : null,
             dropped: dropped };
  }
  function quarantineRaw(key, raw) {
    var base = key + ".quarantine." +
      new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 14);
    var candidate = base, n = 1;
    try {
      while (localStorage.getItem(candidate) !== null &&
             localStorage.getItem(candidate) !== undefined) {
        n += 1;
        candidate = base + "." + n;
      }
      localStorage.setItem(candidate, raw);
      return localStorage.getItem(candidate) === raw ? candidate : null;
    } catch (error) { return null; }
  }
  /* Atomic-ish multi-key save: snapshot every key first, write with
     read-back verification, and roll the whole snapshot back on any
     failure so an import never lands half-applied. localStorage has
     no transactions; this is the strongest guarantee available. */
  function snapshotKeys(keys) {
    return keys.map(function (k) {
      var raw;
      try { raw = localStorage.getItem(k); }
      catch (error) {
        throw new Error("Could not snapshot " + k + " before write: " +
          String(error && error.message || error));
      }
      return { key: k, raw: raw === undefined ? null : raw };
    });
  }
  function restoreSnapshot(snapshot) {
    var failed = [];
    snapshot.forEach(function (s) {
      try {
        var current = localStorage.getItem(s.key);
        current = current === undefined ? null : current;
        if (current !== s.raw) {
          if (s.raw === null) localStorage.removeItem(s.key);
          else localStorage.setItem(s.key, s.raw);
        }
        var restored = localStorage.getItem(s.key);
        restored = restored === undefined ? null : restored;
        if (restored !== s.raw) failed.push(s.key);
      } catch (error) { failed.push(s.key); }
    });
    return failed;
  }
  function writeRawVerified(key, raw) {
    try {
      localStorage.setItem(key, raw);
      return localStorage.getItem(key) === raw;
    } catch (error) { return false; }
  }
  var PRESERVATION_PREFIXES = [
    VAULT_KEY + ".quarantine.",
    VAULT_KEY + ".corrupt-backup.",
    LEARN_KEY + ".quarantine.",
    "apexvoidx.aci.v1.corrupt-backup",
    "apexvoidx.aci.v1.quarantine.",
    "oddity-console-scanner-history-v1.corrupt-backup.",
    "apexvoidx.native-store.v1.corrupt",
    "apexvoidx.native-store.v1.quarantine.v1",
    "apexvoidx.native-store.v1.quarantine-lock.v1",
    "apexvoidx-learning-kernel-v2-quarantine",
    "apexvoidx-learning-governance-v1-quarantine",
    "apexvoidx-clr-ledger-v1-quarantine",
    "apexvoidx-clr-ledger-v1-pending-quarantine",
    "apexvoidx-experience-bridge-v1-quarantine"
  ];
  function isPreservationArchiveKey(key) {
    return typeof key === "string" && PRESERVATION_PREFIXES.some(function (prefix) {
      return key.indexOf(prefix) === 0;
    });
  }
  function collectPreservationArchives() {
    var archives = [];
    try {
      if (typeof localStorage.length !== "number" ||
          typeof localStorage.key !== "function") {
        return { complete: false, archives: [],
          reason: "Storage adapter cannot enumerate every quarantine key" };
      }
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (!isPreservationArchiveKey(key)) continue;
        var raw = localStorage.getItem(key);
        if (raw !== null && raw !== undefined)
          archives.push({ key: key, raw: String(raw) });
      }
      archives.sort(function (a, b) { return a.key.localeCompare(b.key); });
      return { complete: true, archives: archives, reason: null };
    } catch (error) {
      return { complete: false, archives: archives,
        reason: "Quarantine inventory failed: " + String(error && error.message || error) };
    }
  }

  function resolveImportConflict(entryId, fingerprint, decision) {
    lastPersistenceFailure = null;
    if (decision !== "keep-existing" &&
        decision !== "create-alternate-draft") {
      lastPersistenceFailure = "Conflict decision must be keep-existing or create-alternate-draft.";
      return { ok: false, reason: lastPersistenceFailure };
    }
    var expectedRaw;
    try { expectedRaw = localStorage.getItem(VAULT_KEY); }
    catch (error) {
      lastPersistenceFailure = "Could not snapshot Vault before conflict review: " +
        String(error && error.message || error);
      return { ok: false, reason: lastPersistenceFailure };
    }
    var entries;
    try { entries = vault(); }
    catch (error) {
      lastPersistenceFailure = String(error && error.message || error);
      return { ok: false, reason: lastPersistenceFailure };
    }
    var entry = entries.find(function (item) { return item && item.id === entryId; });
    if (!entry) {
      lastPersistenceFailure = "Conflict review refused: current Vault record was not found.";
      return { ok: false, reason: lastPersistenceFailure };
    }
    if (!Array.isArray(entry.history)) entry.history = [];
    var conflict = entry.history.find(function (item) {
      return item && item.type === "import-conflict" &&
        item.fingerprint === fingerprint;
    });
    if (!conflict) {
      lastPersistenceFailure = "Conflict review refused: preserved import conflict was not found.";
      return { ok: false, reason: lastPersistenceFailure };
    }
    var priorResolution = entry.history.find(function (item) {
      return item && item.type === "import-conflict-resolution" &&
        item.fingerprint === fingerprint;
    });
    if (priorResolution) {
      return { ok: true, persisted: true, duplicate: true,
        decision: priorResolution.decision,
        alternateId: priorResolution.alternateId || null };
    }

    var alternate = null;
    if (decision === "create-alternate-draft") {
      if (!isPlainObject(conflict.incoming)) {
        lastPersistenceFailure = "The incoming record was capped to a fingerprint only; it cannot be recreated as a draft.";
        return { ok: false, reason: lastPersistenceFailure };
      }
      if (hashString(canonical(conflict.incoming)) !== fingerprint) {
        lastPersistenceFailure = "Preserved incoming record fingerprint failed verification; no changes were made.";
        return { ok: false, reason: lastPersistenceFailure };
      }
      var incomingProblem = validateEntry(conflict.incoming, 0);
      if (incomingProblem) {
        lastPersistenceFailure = "Preserved incoming record failed validation: " +
          incomingProblem.reason;
        return { ok: false, reason: lastPersistenceFailure };
      }
      alternate = cloneJSON(conflict.incoming);
      stripPublicationState(alternate);
      var baseId = "import-alt-" +
        hashString(String(entry.id) + "|" + String(fingerprint)).slice(0, 20);
      var alternateId = baseId, suffix = 1;
      while (entries.some(function (item) { return item && item.id === alternateId; })) {
        alternateId = baseId + "-" + suffix++;
      }
      alternate.id = alternateId;
      var importedOutcome = alternate.outcome === undefined ? null : alternate.outcome;
      alternate.outcome = null;
      delete alternate.resolvedAt;
      if (!Array.isArray(alternate.history)) alternate.history = [];
      appendHistory(alternate, { type: "import-conflict-alternate-created",
        fingerprint: fingerprint, sourceId: conflict.incoming.id,
        from: importedOutcome, to: null,
        system: "owner-import-conflict-review" });
      var alternateProblem = validateEntry(alternate, 0);
      if (alternateProblem) {
        lastPersistenceFailure = "Alternate draft failed validation: " +
          alternateProblem.reason;
        return { ok: false, reason: lastPersistenceFailure };
      }
    }

    appendHistory(entry, { type: "import-conflict-resolution",
      fingerprint: fingerprint,
      decision: decision === "keep-existing"
        ? "owner-kept-existing" : "owner-created-separate-draft",
      alternateId: alternate ? alternate.id : null,
      currentRecordId: entry.id,
      system: "owner-import-conflict-review" });
    var entryProblem = validateEntry(entry, 0);
    if (entryProblem) {
      lastPersistenceFailure = "Conflict review history failed validation: " +
        entryProblem.reason;
      return { ok: false, reason: lastPersistenceFailure };
    }
    if (alternate) entries.push(alternate);
    if (!write(VAULT_KEY, entries, expectedRaw)) {
      return { ok: false, persisted: false,
        reason: lastPersistenceFailure || "Conflict review was not persisted." };
    }
    return { ok: true, persisted: true, duplicate: false,
      decision: decision, recordId: entry.id,
      alternateId: alternate ? alternate.id : null,
      alternateOutcomeReset: !!alternate };
  }

  var api = {
    vault: vault,
    resolveImportConflict: resolveImportConflict,
    adjustmentFor: adjustmentFor,
    persistenceStatus: function () {
      return { ok: !lastPersistenceFailure, reason: lastPersistenceFailure };
    },
    recordOutcome: recordOutcome,
    calibration: calibration,
    recomputeClickCalibration: recomputeClickCalibration,
    /* Regrade appends a revision; original score/claim preserved. */
    recordRegrade: function (entryId, revision) {
      lastPersistenceFailure = null;
      var expectedVaultRaw;
      try { expectedVaultRaw = localStorage.getItem(VAULT_KEY); }
      catch (error) {
        lastPersistenceFailure = "Could not snapshot Vault before regrade: " +
          String(error && error.message || error);
        return null;
      }
      var entries;
      try { entries = vault(); }
      catch (error) {
        lastPersistenceFailure = String(error && error.message || error);
        return null;
      }
      var entry = entries.find(function (e) { return e && e.id === entryId; });
      if (!entry || !revision || !Number.isInteger(revision.score) ||
          revision.score < 2 || revision.score > 98) return null;
      /* Same gate as recordOutcome: an unchecked, learned-check,
         or otherwise non-grader-shaped grandfathered record is
         kept as-is but never regraded into a current view that
         looks checked. A supplied revision band must also be
         the band for its score, so a regrade cannot leave the
         record in a state validation would then refuse. */
      if (validateEntry(entry, 0)) return null;
      if (revision.band !== undefined && revision.band !== null &&
          revision.band !== bandFor(revision.score)) return null;
      if (entry.originalScore === undefined) entry.originalScore = entry.score;
      appendHistory(entry, { type: "regrade", fromScore: entry.score,
        toScore: revision.score, band: revision.band || null,
        reason: typeof revision.reason === "string" ? revision.reason.slice(0, 500) : null,
        system: "claim" });
      /* Original score stays the scored forecast (no look-ahead);
         revision is current view only. */
      entry.currentScore = revision.score;
      entry.currentBand = revision.band || null;
      if (!write(VAULT_KEY, entries, expectedVaultRaw)) return null;
      return entry;
    },
    /* Unified cross-device transfer (OIC 2026-12-22): vault +
       learned weights + ACI state in ONE export. ACI rides in its
       own hash-checked export format; experience state does not
       exist on the production surface (app-v2 only) and signals
       keep their separate export — both named, never silently
       implied. aci:null means no ACI state was present. */
    exportState: function () {
      var aciExport = null;
      try {
        var rawAci = localStorage.getItem("apexvoidx.aci.v1");
        var aciApi = typeof window !== "undefined" ? window.ApexACI
          : (typeof globalThis !== "undefined" ? globalThis.ApexACI : null);
        if (rawAci && aciApi) {
          aciExport = JSON.parse(aciApi.exportState(JSON.parse(rawAci)));
        }
      } catch (error) { aciExport = null; }
      var preservation = collectPreservationArchives();
      return { schemaVersion: 1, exportedAt: new Date().toISOString(),
               vault: vault(), learning: state(), aci: aciExport,
               preservation: {
                 format: "apexvoidx-preservation-supplement-v1",
                 inventoryComplete: preservation.complete,
                 archives: preservation.archives,
                 reason: preservation.reason
               },
               unified: { includes: ["vault", "learning", "aci", "preservation archives"],
                 experience: "not present on production surface (app-v2 only)",
                 signals: "separate signals export" } };
    },
    /* AVX-003: verified export — re-read, count, checksum. Export is a
       copy; it never overwrites or mutates the original vault. Archival
       or deletion must only follow a verified export. */
    exportVerified: function () {
      var payload;
      try { payload = api.exportState(); }
      catch (error) {
        var reason = "Verified export refused: " +
          String(error && error.message || error);
        lastPersistenceFailure = reason;
        return { payload: null, text: null, count: null, checksum: null,
          verified: false, reason: reason, preservationInventoryComplete: false,
          preservationArchiveCount: 0, capacityWarning: false };
      }
      var text = JSON.stringify(payload);
      var reread = JSON.parse(text);
      var hash = 0;
      for (var i = 0; i < text.length; i++) {
        hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
      }
      var vaultOk = Array.isArray(reread.vault) &&
        reread.vault.length === payload.vault.length;
      var preservationOk = !!(reread.preservation &&
        reread.preservation.format === "apexvoidx-preservation-supplement-v1" &&
        reread.preservation.inventoryComplete === true &&
        Array.isArray(reread.preservation.archives));
      return { payload: payload, text: text, count: payload.vault.length,
               checksum: (hash >>> 0).toString(16),
               checksumNote: "non-cryptographic 32-bit comparison value; not an authenticity signature",
               preservationArchiveCount: reread.preservation &&
                 Array.isArray(reread.preservation.archives)
                   ? reread.preservation.archives.length : 0,
               preservationInventoryComplete: preservationOk,
               verified: vaultOk && preservationOk,
               reason: !vaultOk ? "Vault re-read/count verification failed" :
                 !preservationOk ? (payload.preservation &&
                   payload.preservation.reason || "preservation archive inventory incomplete") : null,
               capacityWarning: payload.vault.length >= 450 };
    },
    vaultCapacity: function () {
      var n = vault().length;
      return { count: n, warnAt: 450, cap: 500, warning: n >= 450, atCap: n >= 500 };
    },
    importState: function (payload) {
      if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.vault)) {
        throw new Error("Expected an Oddity vault export with schemaVersion 1 and a vault list.");
      }
      if (payload.vault.length > 10000) {
        throw new Error("Vault export contains too many records (limit 10000); import rejected.");
      }
      if (payload.exportedAt !== undefined &&
          !validDateValue(payload.exportedAt)) {
        throw new Error("Vault export exportedAt is invalid; import rejected.");
      }
      var preservationArchives = [];
      var preservationInventoryComplete = false;
      if (payload.preservation !== undefined) {
        if (!isPlainObject(payload.preservation) ||
            payload.preservation.format !== "apexvoidx-preservation-supplement-v1" ||
            typeof payload.preservation.inventoryComplete !== "boolean" ||
            !Array.isArray(payload.preservation.archives) ||
            payload.preservation.archives.length > 10000) {
          throw new Error("Preservation archive inventory is invalid; import rejected.");
        }
        preservationInventoryComplete = payload.preservation.inventoryComplete === true;
        var archiveKeysSeen = new Set();
        payload.preservation.archives.forEach(function (archive) {
          if (!isPlainObject(archive) ||
              !isPreservationArchiveKey(archive.key) ||
              typeof archive.raw !== "string" ||
              archiveKeysSeen.has(archive.key)) {
            throw new Error("Preservation archive entry is invalid or duplicated; import rejected.");
          }
          archiveKeysSeen.add(archive.key);
          preservationArchives.push({ key: archive.key, raw: archive.raw });
        });
      }
      /* Basic shape first, then duplicate ids / check keys, then
         full grader-shape validation — duplicate errors keep their
         specific messages. Nothing is written until every record
         and every adoption decision has been computed. */
      var basic = payload.vault.every(function (e) {
        return isPlainObject(e) && typeof e.id === "string" && e.id.length > 0 &&
          typeof e.claim === "string" && e.claim.trim().length > 0 &&
          Number.isInteger(e.score) && Array.isArray(e.checks);
      });
      if (!basic) throw new Error("Vault export contains an invalid verdict record.");
      var seenIds = new Set(), dupId = false, dupKey = false;
      payload.vault.forEach(function (e) {
        if (seenIds.has(e.id)) dupId = true;
        seenIds.add(e.id);
        var keys = new Set();
        e.checks.forEach(function (c) {
          if (c && typeof c.key === "string") {
            if (keys.has(c.key)) dupKey = true;
            keys.add(c.key);
          }
        });
      });
      if (dupId) throw new Error("Vault export contains duplicate entry ids; import rejected.");
      if (dupKey) throw new Error("Vault export contains duplicate check keys; import rejected.");
      for (var vi = 0; vi < payload.vault.length; vi++) {
        var problem = validateEntry(payload.vault[vi], 0);
        if (problem) {
          throw new Error(problem.structural
            ? "Vault export failed structural integrity (" + problem.reason +
              ") in record " + payload.vault[vi].id + "; import rejected."
            : "Vault export contains an invalid verdict record (" +
              problem.reason + ") in record " + payload.vault[vi].id +
              "; import rejected.");
        }
      }
      /* Work on clones: a rejected or rolled-back import never
         mutates the caller's payload. */
      var incoming = payload.vault.map(function (e) {
        var copy = cloneJSON(e);
        /* published/status/approval never arrive on import, on the
           record or inside any preserved conflict copy it carries. */
        stripPublicationState(copy);
        copy.originalScore = copy.score;
        if (!Array.isArray(copy.history)) copy.history = [];
        if (copy.outcome === undefined) copy.outcome = null;
        return copy;
      });

      var existing = parseExistingVault();
      var byId = new Map(), byIdentity = new Map();
      function indexEntry(entry) {
        byId.set(entry.id, entry);
        var key = identityKey(entry);
        if (!byIdentity.has(key)) byIdentity.set(key, []);
        byIdentity.get(key).push(entry);
      }
      existing.entries.forEach(indexEntry);

      var added = 0, duplicates = 0, conflicts = [], merged = existing.entries.slice();
      function preserveConflict(prior, copy, matchedByIdentity) {
        /* Cap what preservation embeds so the merged record always
           round-trips through export/import: nested conflict copies
           inside the incoming history are reduced to a disclosed
           fingerprint marker (depth never grows), an oversized
           incoming is fingerprint-only, and the number of conflict
           events per record is capped. The conflict itself is
           always reported, cap or not. */
        var preservedCopy = cloneJSON(copy);
        stripPublicationState(preservedCopy);
        (Array.isArray(preservedCopy.history) ? preservedCopy.history : [])
          .forEach(function (h) {
            if (h && h.type === "import-conflict" && h.incoming) {
              delete h.incoming;
              h.incomingOmitted = "nested-conflict-history-capped";
            }
          });
        var fingerprint = hashString(canonical(preservedCopy));
        var history = Array.isArray(prior.history) ? prior.history : [];
        var already = history.some(function (h) {
          return h && h.type === "import-conflict" &&
            (h.fingerprint === fingerprint ||
             (h.incoming &&
              canonical(h.incoming) === canonical(preservedCopy)));
        });
        var conflictCount = history.filter(function (h) {
          return h && h.type === "import-conflict";
        }).length;
        var capReached = conflictCount >= MAX_CONFLICT_HISTORY ||
          history.length >= MAX_HISTORY_EVENTS;
        var fingerprintOnly = false, preserved = already;
        if (!already && !capReached) {
          var incomingChars = JSON.stringify(preservedCopy).length;
          /* Full incoming record preserved, not a claim/score/outcome
             subset; re-importing the same divergent copy is a no-op
             (alreadyPreserved) instead of appending forever. */
          if (incomingChars <= MAX_CONFLICT_INCOMING_CHARS &&
              JSON.stringify(prior).length + incomingChars <= 900000) {
            appendHistory(prior, { type: "import-conflict",
              fingerprint: fingerprint, incoming: preservedCopy,
              resolution: "kept-existing-pending-owner-review" });
            preserved = true;
          } else {
            appendHistory(prior, { type: "import-conflict",
              fingerprint: fingerprint,
              incomingOmitted: "oversized-incoming-capped",
              incomingId: copy.id, incomingScore: copy.score,
              resolution: "kept-existing-pending-owner-review" });
            fingerprintOnly = true;
          }
        }
        conflicts.push({ id: copy.id, matchedId: prior.id,
          matchedByIdentity: !!matchedByIdentity,
          keptScore: prior.score, incomingScore: copy.score,
          keptOutcome: prior.outcome === undefined ? null : prior.outcome,
          incomingOutcome: copy.outcome, fingerprint: fingerprint,
          alreadyPreserved: already, preserved: preserved,
          fingerprintOnly: fingerprintOnly,
          capReached: !already && capReached });
      }
      incoming.forEach(function (copy) {
        var prior = byId.get(copy.id);
        if (prior) {
          /* Same id, same record, filedAt merely shifted within a
             day (or punctuation/quoting restyled) is a duplicate,
             not a conflict. */
          if (filedAtCompatible(prior.filedAt, copy.filedAt) &&
              normalizedForCompare(prior, false, true) ===
              normalizedForCompare(copy, false, true)) {
            duplicates += 1;
          } else {
            preserveConflict(prior, copy, false);
          }
          return;
        }
        /* Semantic duplicate under a different id: the same verdict
           must never enter twice and double-count calibration. A
           divergent copy (e.g. different outcome) is preserved as a
           conflict on the existing record instead. filedAt matches
           with day tolerance; a re-filing a full day or more later
           is a new verdict, and an undated copy matches any date,
           so stripping filedAt cannot smuggle a duplicate in. */
        var candidates = byIdentity.get(identityKey(copy)) || [];
        var match = candidates.find(function (candidate) {
          return filedAtCompatible(candidate.filedAt, copy.filedAt);
        });
        if (match) {
          if (normalizedForCompare(match, true, true) ===
              normalizedForCompare(copy, true, true)) {
            duplicates += 1;
          } else {
            preserveConflict(match, copy, true);
          }
          return;
        }
        if (!Array.isArray(copy.history) ||
            copy.history.length < MAX_HISTORY_EVENTS) {
          appendHistory(copy, { type: "import",
            system: "retrospective-vault-click" });
        }
        merged.push(copy);
        indexEntry(copy);
        added += 1;
      });
      /* AVX-003: no silent truncation on import either. */
      merged.sort(function (a, b) {
        return String(b.filedAt || "").localeCompare(String(a.filedAt || ""));
      });

      /* Learned weights and event counts are NOT adopted: they
         cannot be recomputed from vault records (they depend on
         marking order, flips and reversals), so importing them
         would import unverifiable lessons. Only click calibration
         recomputed from checked records themselves may be adopted
         (recomputeClickCalibration excludes grandfathered unchecked
         records already in the vault), and only into a device with
         no learning history of its own. */
      var learnRaw = null;
      try { learnRaw = localStorage.getItem(LEARN_KEY); } catch (error) { learnRaw = null; }
      var localLearn = null, learnCorruptRaw = null;
      if (learnRaw !== null && learnRaw !== undefined) {
        try { localLearn = JSON.parse(learnRaw); } catch (error) { localLearn = null; }
        if (!isPlainObject(localLearn) ||
            !Number.isInteger(localLearn.resolved) || localLearn.resolved < 0 ||
            !Number.isInteger(localLearn.events) || localLearn.events < 0 ||
            !Number.isFinite(localLearn.brierSum) || localLearn.brierSum < 0 ||
            !isPlainObject(localLearn.weights)) {
          learnCorruptRaw = String(learnRaw);
          localLearn = null;
        }
      }
      var localWeightsEmpty = !localLearn ||
        Object.keys(localLearn.weights).every(function (k) {
          return localLearn.weights[k] === 0;
        });
      var localLearnEmpty = !localLearn ||
        (localLearn.resolved === 0 && localLearn.events === 0 &&
         localWeightsEmpty);
      var payloadCalibration = recomputeClickCalibration(incoming);
      var mergedCalibration = recomputeClickCalibration(merged);
      var pendingLearning = null;
      if (payloadCalibration.resolved > 0 && localLearnEmpty) {
        pendingLearning = { weights: {},
          resolved: mergedCalibration.resolved,
          brierSum: mergedCalibration.brierSum, events: 0 };
      }

      /* ACI from a unified export: adopted only into an empty ACI
         store, and only through ACI's own fail-closed import
         (hash-checked, de-privileged, quarantined) — an import can
         never overwrite earned ACI memory or arrive applied. The
         imported value is computed before any write so the save
         below is all-or-nothing. */
      var pendingAci = null, aciCorruptRaw = null;
      if (payload.aci && typeof payload.aci === "object") {
        try {
          var aciApi = globalApi("ApexACI");
          var aciRaw = null;
          try { aciRaw = localStorage.getItem("apexvoidx.aci.v1"); } catch (error) { aciRaw = null; }
          var existingAci = null;
          if (aciRaw !== null && aciRaw !== undefined) {
            try { existingAci = JSON.parse(aciRaw); } catch (error) { existingAci = null; }
            if (!isPlainObject(existingAci)) {
              aciCorruptRaw = String(aciRaw);
              existingAci = null;
            }
          }
          var existingEmpty = !existingAci ||
            (!((existingAci.events || []).length) &&
             !((existingAci.strategies || []).length));
          if (aciApi && existingEmpty) {
            pendingAci = aciApi.importState(JSON.stringify(payload.aci));
          }
        } catch (error) { pendingAci = null; }
      }

      /* Quarantine corrupt existing state byte-for-byte before it
         can be overwritten. A corrupt vault that cannot be
         quarantined aborts the import; corrupt learning/ACI state
         only cancels that adoption. */
      var quarantined = [];
      if (existing.corruptRaw !== null) {
        var vaultQuarantine = quarantineRaw(VAULT_KEY, existing.corruptRaw);
        if (!vaultQuarantine) {
          throw new Error("Existing vault is corrupt and could not be " +
            "quarantined; import aborted without overwriting it.");
        }
        quarantined.push(vaultQuarantine);
      }
      if (pendingLearning && learnCorruptRaw !== null) {
        var learnQuarantine = quarantineRaw(LEARN_KEY, learnCorruptRaw);
        if (learnQuarantine) quarantined.push(learnQuarantine);
        else pendingLearning = null;
      }
      if (pendingAci && aciCorruptRaw !== null) {
        var aciQuarantine = quarantineRaw("apexvoidx.aci.v1", aciCorruptRaw);
        if (aciQuarantine) quarantined.push(aciQuarantine);
        else pendingAci = null;
      }

      /* Preserve imported quarantine/corruption bytes without replacing
         a different local archive. Collisions get a unique imported suffix. */
      var preservationWrites = [];
      preservationArchives.forEach(function (archive) {
        var targetKey = archive.key, existingRaw = localStorage.getItem(targetKey);
        if (existingRaw === archive.raw) return;
        if (existingRaw !== null && existingRaw !== undefined) {
          var suffix = 1, candidate = targetKey + ".imported." + suffix;
          while (localStorage.getItem(candidate) !== null) {
            suffix += 1;
            candidate = targetKey + ".imported." + suffix;
          }
          targetKey = candidate;
        }
        preservationWrites.push({ key: targetKey, raw: archive.raw });
      });

      /* All-or-nothing save with snapshot rollback. */
      var writes = [{ key: VAULT_KEY, raw: JSON.stringify(merged) }];
      if (pendingLearning) {
        writes.push({ key: LEARN_KEY, raw: JSON.stringify(pendingLearning) });
      }
      if (pendingAci) {
        writes.push({ key: "apexvoidx.aci.v1",
                      raw: JSON.stringify(pendingAci) });
      }
      preservationWrites.forEach(function (item) { writes.push(item); });
      var snapshotKeysToRestore = [VAULT_KEY, LEARN_KEY, "apexvoidx.aci.v1"]
        .concat(preservationWrites.map(function (item) { return item.key; }));
      if (!writerLease)
        throw new Error("Import refused: shared writer lease unavailable; no data was changed.");
      var snapshot = snapshotKeys(snapshotKeysToRestore);
      var committedImport = writerLease.withLease(function () {
        snapshot.forEach(function (item) {
          var current = localStorage.getItem(item.key);
          current = current === undefined ? null : current;
          if (current !== item.raw)
            throw new Error("Import conflict: " + item.key +
              " changed after it was read; reload before retrying.");
        });
        var saveFailed = writes.some(function (w) {
          return !writeRawVerified(w.key, w.raw);
        });
        if (saveFailed) {
          var rollbackFailed = restoreSnapshot(snapshot);
          throw new Error("Import validated but could not be saved; " +
            (rollbackFailed.length
              ? "rollback also failed for " + rollbackFailed.join(", ") +
                " — restore from a verified export."
              : "previous state was restored unchanged."));
        }
        return true;
      });
      if (!committedImport || committedImport.ok !== true ||
          committedImport.value !== true)
        throw new Error(committedImport && committedImport.reason ||
          "Import refused: shared writer lease could not be acquired.");
      return { added: added, total: merged.length, conflicts: conflicts,
               duplicates: duplicates,
               adoptedLearning: !!pendingLearning,
               weightsAdopted: false, eventsAdopted: false,
               adoptedAci: !!pendingAci,
               quarantined: quarantined,
               importedPreservationArchives: preservationWrites.length,
               preservationInventoryComplete: preservationInventoryComplete,
               droppedExistingInvalid: existing.dropped };
    }
  };
  if (typeof window !== "undefined") window.OddityLearning = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
