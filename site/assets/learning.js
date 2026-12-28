/* Oddity Learning Engine — records outcomes and recomputes
   per-check weights from them. It does NOT demonstrably get
   smarter with use: real-world learning improvement is
   unproven (Dec 17, 2026 measurement failed: learning 5/37 vs
   fixed 22/37), governed resolved predictions are N=0, and
   scoring is frozen — weights are recorded, never applied to
   grades. Every graded claim is filed to the local vault. When
   an outcome is marked, each cited check earns a small weight
   adjustment toward reality (online learning, shared credit,
   capped) in the record only.
   Vault click-outcome calibration is tracked so local marking is
   visible, never asserted as governed claim Brier: governed claim
   Brier (locked test/due/eligibility) is a separate retrospective
   system, and native-browsing task Brier is operational only.
   The three must never be mixed. All data stays in this browser. */
(function () {
  "use strict";
  var VAULT_KEY = "oddity-intelligence-vault-v1";
  var LEARN_KEY = "oddity-learning-v1";
  var LR = 4;          /* learning rate, points per unit error */
  var CAP = 12;        /* max adjustment per check key */
  var TOTAL_CAP = 15;  /* max total learned adjustment per verdict */

  /* RSI Step 1 storage integrity (2026-12-28). Corrupt is never
     empty: absent/"" is empty, anything else unparseable,
     non-list, or carrying dropped malformed/duplicate records
     is a distinct corrupt state, and an unknown/newer schema
     version is refused whole. Corrupt bytes are preserved
     byte-exactly in a timestamped quarantine key before any
     overwrite (quarantineRaw below), export refuses over
     corrupt bytes, capture is refused while the vault is
     corrupt, and writers are compare-and-swap against the
     exact bytes they read (ApexAtomicStore when loaded,
     checked read-back otherwise) with reload-and-reapply on
     conflict, so two tabs cannot silently lose each other's
     records. When ApexAtomicStore is loaded the CAS also runs
     under its cooperative writer lease on the vault key
     (recon-C, porting the remote storage-lease property onto
     the local lease): a rival tab holding the lease makes this
     write a retryable conflict, and a corrupt lease fails
     closed — refused, never overwritten — instead of writing
     unserialised. Without atomic-store there is no lease and
     the fallback is check-write-readback only. The
     platform has no true atomic CAS; the residual race window is
     documented in atomic-store.js. */
  var lastEvent = null;
  function noteEvent(type, message, extra) {
    lastEvent = Object.assign({ type: type, message: message,
      at: new Date().toISOString() }, extra || {});
    return lastEvent;
  }
  function storageError(code, message, extra) {
    var e = new Error(message); e.code = code;
    if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    return e;
  }
  /* Raw read that distinguishes absent (null) from unreadable
     (throws): unknown is never treated as empty. */
  function readRaw(key) {
    var raw = localStorage.getItem(key);
    return raw === undefined ? null : raw;
  }
  function versionOf(parsed) {
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return undefined;
    return parsed.schemaVersion !== undefined ? parsed.schemaVersion
      : parsed.version;
  }
  function parseVaultRaw(raw) {
    if (raw === null || raw === "")
      return { status: "empty", entries: [], corruptRaw: null, dropped: 0, raw: raw };
    var parsed;
    try { parsed = JSON.parse(raw); }
    catch (error) {
      return { status: "corrupt", entries: [], corruptRaw: String(raw),
        dropped: 0, raw: raw, reason: "unparseable JSON" };
    }
    if (!Array.isArray(parsed)) {
      var v = versionOf(parsed);
      if (v !== undefined && v !== 1)
        return { status: "unsupported-version", entries: [],
          corruptRaw: String(raw), dropped: 0, raw: raw,
          reason: "unknown vault schema version " + JSON.stringify(v) };
      return { status: "corrupt", entries: [], corruptRaw: String(raw),
        dropped: 0, raw: raw, reason: "stored vault is not a record list" };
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
    if (dropped)
      return { status: "corrupt", entries: entries,
        corruptRaw: String(raw), dropped: dropped, raw: raw,
        reason: dropped + " malformed/duplicate record(s) in stored vault" };
    return { status: entries.length ? "ok" : "empty", entries: entries,
      corruptRaw: null, dropped: 0, raw: raw };
  }
  function defaultLearnState() {
    return { weights: {}, resolved: 0, brierSum: 0, events: 0 };
  }
  function parseLearnRaw(raw) {
    if (raw === null || raw === "")
      return { status: "empty", state: defaultLearnState(),
        corruptRaw: null, raw: raw };
    var parsed;
    try { parsed = JSON.parse(raw); }
    catch (error) {
      return { status: "corrupt", state: defaultLearnState(),
        corruptRaw: String(raw), raw: raw, reason: "unparseable JSON" };
    }
    if (!isPlainObject(parsed))
      return { status: "corrupt", state: defaultLearnState(),
        corruptRaw: String(raw), raw: raw,
        reason: "stored learning state is not an object" };
    var v = versionOf(parsed);
    if (v !== undefined && v !== 1)
      return { status: "unsupported-version", state: defaultLearnState(),
        corruptRaw: String(raw), raw: raw,
        reason: "unknown learning schema version " + JSON.stringify(v) };
    return { status: "ok", state: sanitizeLearnState(parsed),
      corruptRaw: null, raw: raw };
  }
  function sanitizeLearnState(s) {
    if (!s.weights || typeof s.weights !== "object" || Array.isArray(s.weights)) s.weights = {};
    /* Tampered/corrupt weights must never move a verdict: keep only
       finite numbers, clamped to the per-check cap, no proto keys. */
    Object.keys(s.weights).forEach(function (k) {
      var w = s.weights[k];
      if (k === "__proto__" || k === "constructor" || k === "prototype" ||
          typeof w !== "number" || !Number.isFinite(w)) delete s.weights[k];
      else s.weights[k] = clamp(Math.round(w * 10) / 10, -CAP, CAP);
    });
    if (!Number.isInteger(s.resolved) || s.resolved < 0) s.resolved = 0;
    if (!Number.isFinite(s.brierSum) || s.brierSum < 0) s.brierSum = 0;
    if (!Number.isInteger(s.events) || s.events < 0) s.events = 0;
    return s;
  }
  /* Distinct corrupt state: vault() throws rather than reading
     corrupt bytes as an empty vault. Callers that render must
     surface the refusal (intelligence.js does); the bytes are
     left untouched by reads. */
  function vault() {
    var raw;
    try { raw = readRaw(VAULT_KEY); }
    catch (error) {
      throw storageError("vault-read-failed",
        "Vault could not be read (" + error.message +
        "); treating it as unknown, never as empty.");
    }
    var parsed = parseVaultRaw(raw);
    if (parsed.status === "corrupt" ||
        parsed.status === "unsupported-version") {
      noteEvent(parsed.status,
        "Vault is " + parsed.status + " (" + parsed.reason +
        "); refusing to read it as empty. Stored bytes untouched.",
        { key: VAULT_KEY, dropped: parsed.dropped });
      throw storageError(
        parsed.status === "unsupported-version"
          ? "vault-unsupported-version" : "vault-corrupt",
        "Vault is " + parsed.status + " (" + parsed.reason +
        "); refusing to read it as empty or overwrite it.",
        { status: parsed.status, dropped: parsed.dropped });
    }
    return parsed.entries;
  }
  function state() {
    var raw;
    try { raw = readRaw(LEARN_KEY); }
    catch (error) { return defaultLearnState(); }
    var parsed = parseLearnRaw(raw);
    if (parsed.status === "corrupt" ||
        parsed.status === "unsupported-version")
      noteEvent(parsed.status,
        "Learning state is " + parsed.status + " (" + parsed.reason +
        "); weights read as none (frozen, never applied to grades).",
        { key: LEARN_KEY });
    return parsed.state;
  }
  function storageStatus() {
    function probe(key, parse) {
      var raw;
      try { raw = readRaw(key); }
      catch (error) {
        return { key: key, status: "read-failed", reason: error.message };
      }
      var parsed = parse(raw);
      var out = { key: key, status: parsed.status,
        reason: parsed.reason || null };
      if (parsed.entries) out.count = parsed.entries.length;
      if (parsed.dropped) out.dropped = parsed.dropped;
      return out;
    }
    return { vault: probe(VAULT_KEY, parseVaultRaw),
             learning: probe(LEARN_KEY, parseLearnRaw),
             lastEvent: lastEvent };
  }
  function atomicMod() {
    var a = globalApi("ApexAtomicStore");
    return (a && typeof a.compareAndSwapAll === "function") ? a : null;
  }
  /* Compare-and-swap a set of keys against the exact bytes the
     caller read. Returns {ok} / {conflict, keys} /
     {error, uncertain}. On failure mid-write, rollback restores
     only keys still holding our written value — a rival tab's
     newer value is never rolled back over. */
  function casWriteAll(writes) {
    var atomic = atomicMod();
    if (atomic) {
      var specs = writes.map(function (w) {
        return { key: w.key, expected: w.expected, value: w.value };
      });
      var result, store = localStorage;
      if (typeof atomic.withWriteLease === "function") {
        /* Lease + exact-revision CAS + read-back (inside CAS):
           the stale tab either merges on retry or is refused;
           it never overwrites under a rival's lease. */
        var leased = atomic.withWriteLease(store,
          { key: VAULT_KEY, owner: "oddity-learning", ttlMs: 5000 },
          function () {
            return atomic.compareAndSwapAll(store, specs);
          });
        if (!leased.ok) {
          if (leased.reason === "lease-held" ||
              leased.reason === "lease-race")
            return { ok: false, conflict: true, lease: true,
              keys: writes.map(function (w) { return w.key; }) };
          return { ok: false, conflict: false, lease: true,
            error: "writer lease refused the write (" + leased.reason +
              (leased.error ? ": " + leased.error : "") +
              "); nothing written" +
              (leased.reason === "lease-corrupt"
                ? " — the lease record is corrupt and was left " +
                  "untouched; remove the vault lease key only " +
                  "after confirming no tab is mid-write" : ""),
            uncertain: leased.uncertain === true };
        }
        result = leased.value;
        if (result.ok && !leased.leaseReleased)
          noteEvent("lease-release-failed",
            "Write persisted but the writer lease could not be " +
            "released; other tabs may be refused until it expires.");
      } else {
        result = atomic.compareAndSwapAll(store, specs);
      }
      if (result.ok) return { ok: true, viaCas: true };
      if (result.conflict)
        return { ok: false, conflict: true,
          keys: (result.conflicts || []).map(function (c) { return c.key; }) };
      return { ok: false, conflict: false,
        error: "CAS write failed (" + result.reason + "): " +
          (result.error || "unknown storage error"),
        uncertain: result.uncertain === true };
    }
    var i, current;
    for (i = 0; i < writes.length; i++) {
      try { current = readRaw(writes[i].key); }
      catch (error) {
        return { ok: false, conflict: false,
          error: "store unreadable before write (" + error.message +
            "); nothing written" };
      }
      if (current !== writes[i].expected)
        return { ok: false, conflict: true, keys: [writes[i].key] };
    }
    var written = [];
    for (i = 0; i < writes.length; i++) {
      if (!writeRawVerified(writes[i].key, writes[i].value)) {
        var rollbackFailed = [];
        written.forEach(function (w) {
          try {
            if (readRaw(w.key) !== w.value) return; /* rival value: keep */
            if (w.expected === null) localStorage.removeItem(w.key);
            else localStorage.setItem(w.key, w.expected);
            if (readRaw(w.key) !== w.expected) rollbackFailed.push(w.key);
          } catch (error) { rollbackFailed.push(w.key); }
        });
        return { ok: false, conflict: false,
          error: "write failed for " + writes[i].key +
            (rollbackFailed.length
              ? "; rollback also failed for " + rollbackFailed.join(", ")
              : "; previous state restored") };
      }
      written.push(writes[i]);
    }
    /* Read-back: a rival write landing after ours is a conflict
       to surface, not a success to claim. */
    for (i = 0; i < writes.length; i++) {
      try { current = readRaw(writes[i].key); }
      catch (error) {
        return { ok: false, conflict: false, uncertain: true,
          error: "write reported success but read-back failed (" +
            error.message + "); persistence is UNVERIFIED" };
      }
      if (current !== writes[i].value)
        return { ok: false, conflict: true, keys: [writes[i].key],
          readBackMismatch: true };
    }
    return { ok: true, viaCas: false };
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  /* Append-only history (ef-v1): original claim/score never rewritten;
     outcomes, regrades and import conflicts are appended events. */
  function appendHistory(entry, event) {
    if (!Array.isArray(entry.history)) entry.history = [];
    entry.history.push(Object.assign({ at: new Date().toISOString() }, event));
    return entry;
  }
  /* Deduped, validated, resolved entries: same id or same semantic
     identity (filedAt within a day) counts once, so duplicate
     marking/import copies cannot mint extra lessons or calibration. */
  function resolvedEntries(entries) {
    var out = [], seenIds = new Set(), seenIdentity = [];
    (entries || []).forEach(function (e) {
      if (!e || (e.outcome !== true && e.outcome !== false)) return;
      var scored = e.originalScore !== undefined ? e.originalScore : e.score;
      if (!Number.isInteger(scored) || scored < 2 || scored > 98 ||
          scored !== e.score) return;
      if (validateEntry(e, 0)) return;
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
      out.push(e);
    });
    return out;
  }
  function recomputeClickCalibration(entries) {
    var resolved = 0, brierSum = 0;
    resolvedEntries(entries).forEach(function (e) {
      var scored = e.originalScore !== undefined ? e.originalScore : e.score;
      var err = (e.outcome ? 1 : 0) - scored / 100;
      brierSum += err * err; resolved += 1;
    });
    return { resolved: resolved, brierSum: brierSum };
  }
  /* Weights recomputed from the vault record, clamped once at the
     end. Incremental apply/reverse was not invertible at the cap:
     marking, unmarking and re-marking drifted weights away from
     what the resolved record actually teaches. */
  function recomputeWeights(entries, priorWeights) {
    var weights = {};
    Object.keys(priorWeights || {}).forEach(function (k) { weights[k] = 0; });
    resolvedEntries(entries).forEach(function (e) {
      var scored = e.originalScore !== undefined ? e.originalScore : e.score;
      var error = (e.outcome ? 1 : 0) - scored / 100;
      var seenKeys = new Set();
      (e.checks || []).forEach(function (check) {
        if (!check.key || check.base || seenKeys.has(check.key)) return;
        seenKeys.add(check.key);
        weights[check.key] = (weights[check.key] || 0) + LR * error;
      });
    });
    Object.keys(weights).forEach(function (k) {
      weights[k] = clamp(Math.round(weights[k] * 10) / 10, -CAP, CAP);
    });
    return weights;
  }

  /* Sum of learned adjustments for a set of checks (by stable key). */
  function adjustmentFor(checks) {
    var s = state();
    var total = 0, taught = [], seenKeys = new Set();
    (checks || []).forEach(function (check) {
      if (!check.key || check.base || seenKeys.has(check.key)) return;
      seenKeys.add(check.key);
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
    if (outcome !== true && outcome !== false && outcome !== null) return null;
    /* Cross-tab-safe: read exact bytes, mutate, CAS both keys;
       on conflict reload and re-apply to the rival tab's state
       instead of overwriting it. Capture is refused while the
       vault is corrupt/unsupported (bytes quarantined
       byte-exactly, main key untouched) and while the learning
       schema is unknown/newer. A merely corrupt learning state
       is derived data: quarantined, then recomputed from the
       vault record, with the recovery surfaced in lastEvent.
       Returns the entry on persisted success, null on any
       refusal/failure — callers must check and surface null
       same-interaction (intelligence.js does). */
    for (var attempt = 0; attempt < 4; attempt++) {
      var vaultRaw, learnRaw;
      try {
        vaultRaw = readRaw(VAULT_KEY);
        learnRaw = readRaw(LEARN_KEY);
      } catch (error) {
        noteEvent("read-failed",
          "Outcome NOT recorded: store unreadable (" + error.message + ").");
        return null;
      }
      var parsedVault = parseVaultRaw(vaultRaw);
      if (parsedVault.status === "corrupt" ||
          parsedVault.status === "unsupported-version") {
        var qk = quarantineRaw(VAULT_KEY, parsedVault.corruptRaw);
        noteEvent(parsedVault.status,
          "Outcome NOT recorded: vault is " + parsedVault.status +
          " (" + parsedVault.reason + "); bytes " +
          (qk ? "quarantined byte-exactly at " + qk
              : "could not be quarantined and were left in place") +
          ", vault not overwritten.",
          { key: VAULT_KEY, quarantineKey: qk });
        return null;
      }
      var entries = parsedVault.entries;
      var entry = entries.find(function (e) { return e && e.id === entryId; });
      if (!entry) return null;
      /* Grandfathered local records are kept, but an unchecked,
         learned-check, or otherwise non-grader-shaped record must
         never be marked: marking is what feeds click calibration
         and per-check weights, so it requires the same grader-shaped
         validation as import and calibration recomputation. Refusal
         happens before any mutation or write. (validateEntry is a
         hoisted declaration below; its tables are initialized at
         load, before any call.) */
      if (validateEntry(entry, 0)) return null;
      var parsedLearn = parseLearnRaw(learnRaw);
      if (parsedLearn.status === "unsupported-version") {
        var lqk = quarantineRaw(LEARN_KEY, parsedLearn.corruptRaw);
        noteEvent("unsupported-version",
          "Outcome NOT recorded: learning state schema is unknown/newer (" +
          parsedLearn.reason + "); bytes " +
          (lqk ? "quarantined byte-exactly at " + lqk : "left in place") +
          ", not overwritten by this older build.",
          { key: LEARN_KEY, quarantineKey: lqk });
        return null;
      }
      var learnWarning = null;
      if (parsedLearn.status === "corrupt") {
        var cqk = quarantineRaw(LEARN_KEY, parsedLearn.corruptRaw);
        if (!cqk) {
          noteEvent("corrupt",
            "Outcome NOT recorded: learning state is corrupt (" +
            parsedLearn.reason + ") and could not be quarantined; " +
            "refusing to overwrite it.", { key: LEARN_KEY });
          return null;
        }
        learnWarning = "corrupt learning state quarantined at " + cqk +
          " and recomputed from the vault record (event count reset)";
      }
      var s = parsedLearn.state;
      if (entry.originalScore === undefined) entry.originalScore = entry.score;
      appendHistory(entry, { type: "outcome", from: entry.outcome === undefined ? null : entry.outcome,
        to: outcome, scoreAtMarking: entry.score, system: "retrospective-vault-click" });
      entry.outcome = outcome;
      entry.resolvedAt = new Date().toISOString();
      var cal = recomputeClickCalibration(entries);
      s.resolved = cal.resolved; s.brierSum = cal.brierSum;
      s.weights = recomputeWeights(entries, s.weights);
      s.events += 1;
      /* All-or-nothing CAS: vault and learning state must not
         diverge, and a rival tab's write must not be clobbered. */
      var result = casWriteAll([
        { key: VAULT_KEY, expected: vaultRaw, value: JSON.stringify(entries) },
        { key: LEARN_KEY, expected: learnRaw, value: JSON.stringify(s) }
      ]);
      if (result.ok) {
        noteEvent(learnWarning ? "recovered" : "persisted",
          "Outcome recorded and persisted." +
          (learnWarning ? " Note: " + learnWarning + "." : ""));
        return entry;
      }
      if (result.conflict) continue; /* reload + re-apply */
      noteEvent("persist-failed",
        "Outcome NOT recorded: " + result.error +
        (result.uncertain ? " Persistence UNVERIFIED — reload to check." : ""));
      return null;
    }
    noteEvent("conflict",
      "Outcome NOT recorded: vault kept changing in another tab; " +
      "nothing was overwritten. Try again.");
    return null;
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
      events: s.events,
      storage: storageStatus()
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
     import may overwrite them. An unknown/newer schema version is
     refused whole instead (importState checks status). A read
     failure is unknown, never empty: status "read-failed". */
  function parseExistingVault() {
    var raw;
    try { raw = readRaw(VAULT_KEY); }
    catch (error) {
      return { entries: [], corruptRaw: null, dropped: 0, raw: null,
        status: "read-failed", reason: error.message };
    }
    return parseVaultRaw(raw);
  }
  /* Byte-exact numbered quarantine under
     "<key>.quarantine.<yyyymmddhhmmss>[.n]": never overwrites an
     existing slot, reuses a slot already holding identical
     bytes (found by enumeration when supported), CAS-claims the
     slot when atomic-store is loaded, and verifies the copy by
     read-back. Returns the slot key, or null when preservation
     failed — callers then refuse to overwrite the original. */
  function quarantineRaw(key, raw) {
    if (typeof raw !== "string") return null;
    try {
      if (typeof localStorage.key === "function" &&
          typeof localStorage.length === "number") {
        for (var i = 0; i < localStorage.length; i++) {
          var name = localStorage.key(i);
          if (name && name.indexOf(key + ".quarantine.") === 0 &&
              localStorage.getItem(name) === raw) return name;
        }
      }
    } catch (error) { /* enumeration is best-effort dedupe only */ }
    var base = key + ".quarantine." +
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
      var atomic = atomicMod();
      if (atomic) {
        var result = atomic.compareAndSwap(localStorage,
          { key: candidate, expected: null, value: raw });
        if (result.ok) return candidate;
        if (result.conflict && result.actualValue === raw) return candidate;
        return null;
      }
      localStorage.setItem(candidate, raw);
      return localStorage.getItem(candidate) === raw ? candidate : null;
    } catch (error) { return null; }
  }
  function writeRawVerified(key, raw) {
    try {
      localStorage.setItem(key, raw);
      return localStorage.getItem(key) === raw;
    } catch (error) { return false; }
  }

  var api = {
    vault: vault,
    adjustmentFor: adjustmentFor,
    recordOutcome: recordOutcome,
    calibration: calibration,
    recomputeClickCalibration: recomputeClickCalibration,
    storageStatus: storageStatus,
    lastStorageEvent: function () { return lastEvent; },
    VAULT_KEY: VAULT_KEY,
    LEARN_KEY: LEARN_KEY,
    /* File one graded entry (Scanner capture). CAS append with
       reload-and-retry on cross-tab conflict; capture refused
       while the vault is corrupt/unsupported (bytes quarantined
       byte-exactly, main key untouched, entry NOT filed — the
       caller must surface the throw same-interaction).
       Re-filing an id already present is a no-op duplicate. */
    fileEntry: function (entry) {
      if (!isPlainObject(entry) || typeof entry.id !== "string" || !entry.id)
        throw new Error("fileEntry requires a record with an id");
      var problem = validateEntry(entry, 0);
      if (problem)
        throw new Error("refusing to file non-grader-shaped record (" +
          problem.reason + ")");
      for (var attempt = 0; attempt < 4; attempt++) {
        var vaultRaw;
        try { vaultRaw = readRaw(VAULT_KEY); }
        catch (error) {
          throw storageError("vault-read-failed",
            "Verdict NOT filed: vault unreadable (" + error.message + ").");
        }
        var parsed = parseVaultRaw(vaultRaw);
        if (parsed.status === "corrupt" ||
            parsed.status === "unsupported-version") {
          var qk = quarantineRaw(VAULT_KEY, parsed.corruptRaw);
          noteEvent(parsed.status,
            "Verdict NOT filed: vault is " + parsed.status + " (" +
            parsed.reason + "); bytes " +
            (qk ? "quarantined byte-exactly at " + qk
                : "could not be quarantined and were left in place") +
            ", vault not overwritten.",
            { key: VAULT_KEY, quarantineKey: qk });
          throw storageError(
            parsed.status === "unsupported-version"
              ? "vault-unsupported-version" : "vault-corrupt",
            "Verdict NOT filed: vault is " + parsed.status + " (" +
            parsed.reason + ")" +
            (qk ? "; preserved byte-exactly at " + qk : "") +
            ". Resolve the vault state before filing.",
            { status: parsed.status, quarantineKey: qk });
        }
        var entries = parsed.entries;
        if (entries.some(function (e) { return e.id === entry.id; }))
          return { ok: true, duplicate: true, count: entries.length };
        var stored = cloneJSON(entry);
        /* Caller-side filing flags must not persist as record
           facts (a stored filedToVault:false would be a lie). */
        delete stored.filedToVault;
        delete stored.vaultError;
        entries.unshift(stored);
        var result = casWriteAll([
          { key: VAULT_KEY, expected: vaultRaw,
            value: JSON.stringify(entries) }]);
        if (result.ok) {
          noteEvent("persisted", "Verdict filed to vault (" +
            entries.length + " verdicts).");
          return { ok: true, duplicate: false, count: entries.length };
        }
        if (result.conflict) continue;
        noteEvent("persist-failed",
          "Verdict NOT filed: " + result.error);
        throw storageError("vault-persist-failed",
          "Verdict NOT filed: " + result.error +
          (result.uncertain ? " Persistence UNVERIFIED — reload to check." : ""));
      }
      throw storageError("vault-conflict",
        "Verdict NOT filed: vault kept changing in another tab; " +
        "nothing was overwritten. Try again.");
    },
    /* Import conflicts awaiting owner resolution (§6A9): count
       and identity surfaced, resolution history-appended via
       resolveImportConflict — never silently merged away. */
    importConflicts: function () {
      var out = [];
      vault().forEach(function (entry) {
        var history = Array.isArray(entry.history) ? entry.history : [];
        var resolved = {};
        history.forEach(function (h) {
          if (h && h.type === "import-conflict-resolution" && h.fingerprint)
            resolved[h.fingerprint] = h.decision;
        });
        history.forEach(function (h) {
          if (h && h.type === "import-conflict")
            out.push({ entryId: entry.id, fingerprint: h.fingerprint || null,
              keptScore: entry.score,
              incomingScore: h.incoming ? h.incoming.score
                : (h.incomingScore !== undefined ? h.incomingScore : null),
              incomingPreserved: !!h.incoming,
              resolved: h.fingerprint && resolved[h.fingerprint]
                ? resolved[h.fingerprint] : null });
        });
      });
      return out;
    },
    /* Owner resolution of one preserved import conflict.
       "keep-existing" appends a resolution event and keeps the
       stored record; "adopt-incoming" replaces the record with
       the preserved incoming copy (publication state stripped,
       grader-shape re-validated) while retaining the full prior
       history plus the resolution event, and recomputes click
       calibration/weights. CAS write with reload-and-retry;
       throws on unknown/already-resolved/unadoptable conflicts
       and on corrupt vault state. */
    resolveImportConflict: function (entryId, fingerprint, decision) {
      if (decision !== "keep-existing" && decision !== "adopt-incoming")
        throw new Error("decision must be keep-existing or adopt-incoming");
      for (var attempt = 0; attempt < 4; attempt++) {
        var vaultRaw, learnRaw;
        try {
          vaultRaw = readRaw(VAULT_KEY);
          learnRaw = readRaw(LEARN_KEY);
        } catch (error) {
          throw storageError("vault-read-failed",
            "Conflict NOT resolved: store unreadable (" + error.message + ").");
        }
        var parsed = parseVaultRaw(vaultRaw);
        if (parsed.status === "corrupt" ||
            parsed.status === "unsupported-version") {
          var qk = quarantineRaw(VAULT_KEY, parsed.corruptRaw);
          throw storageError("vault-corrupt",
            "Conflict NOT resolved: vault is " + parsed.status + " (" +
            parsed.reason + ")" +
            (qk ? "; preserved byte-exactly at " + qk : "") + ".",
            { status: parsed.status, quarantineKey: qk });
        }
        var entries = parsed.entries;
        var idx = entries.findIndex(function (e) { return e.id === entryId; });
        if (idx < 0) throw new Error("no vault record with id " + entryId);
        var entry = entries[idx];
        var history = Array.isArray(entry.history) ? entry.history : [];
        var conflict = history.find(function (h) {
          return h && h.type === "import-conflict" &&
            h.fingerprint === fingerprint;
        });
        if (!conflict)
          throw new Error("no import conflict with that fingerprint on " + entryId);
        if (history.some(function (h) {
          return h && h.type === "import-conflict-resolution" &&
            h.fingerprint === fingerprint;
        })) throw new Error("import conflict already resolved on " + entryId);
        if (history.length >= MAX_HISTORY_EVENTS)
          throw new Error("history is at its cap; resolution cannot be appended");
        var writes;
        if (decision === "keep-existing") {
          if (!Array.isArray(entry.history)) entry.history = history;
          appendHistory(entry, { type: "import-conflict-resolution",
            fingerprint: fingerprint, decision: decision,
            system: "owner-resolution" });
          writes = [{ key: VAULT_KEY, expected: vaultRaw,
                      value: JSON.stringify(entries) }];
        } else {
          if (!conflict.incoming)
            throw new Error("incoming copy was fingerprint-only (oversized); " +
              "adopt-incoming unavailable — keep-existing or re-import");
          var adopted = cloneJSON(conflict.incoming);
          stripPublicationState(adopted);
          adopted.originalScore = adopted.score;
          if (adopted.outcome === undefined) adopted.outcome = null;
          var problem = validateEntry(adopted, 0);
          if (problem)
            throw new Error("preserved incoming record no longer validates (" +
              problem.reason + "); not adopted");
          adopted.history = history.slice();
          appendHistory(adopted, { type: "import-conflict-resolution",
            fingerprint: fingerprint, decision: decision,
            system: "owner-resolution" });
          entries[idx] = adopted;
          var parsedLearn = parseLearnRaw(learnRaw);
          if (parsedLearn.status === "unsupported-version")
            throw storageError("learning-unsupported-version",
              "Conflict NOT resolved: learning schema is unknown/newer (" +
              parsedLearn.reason + "); not overwritten.");
          var s = parsedLearn.state;
          var cal = recomputeClickCalibration(entries);
          s.resolved = cal.resolved; s.brierSum = cal.brierSum;
          s.weights = recomputeWeights(entries, s.weights);
          writes = [
            { key: VAULT_KEY, expected: vaultRaw,
              value: JSON.stringify(entries) },
            { key: LEARN_KEY, expected: learnRaw,
              value: JSON.stringify(s) }];
        }
        var result = casWriteAll(writes);
        if (result.ok) {
          noteEvent("persisted", "Import conflict on " + entryId +
            " resolved (" + decision + ") and persisted.");
          return { ok: true, entryId: entryId, decision: decision,
            fingerprint: fingerprint };
        }
        if (result.conflict) continue;
        throw storageError("vault-persist-failed",
          "Conflict NOT resolved: " + result.error);
      }
      throw storageError("vault-conflict",
        "Conflict NOT resolved: vault kept changing in another tab; " +
        "nothing was overwritten. Try again.");
    },
    /* Regrade appends a revision; original score/claim preserved.
       CAS write with reload-and-reapply; refused (null) while
       the vault is corrupt/unsupported. */
    recordRegrade: function (entryId, revision) {
      if (!revision || !Number.isInteger(revision.score) ||
          revision.score < 2 || revision.score > 98) return null;
      if (revision.band !== undefined && revision.band !== null &&
          revision.band !== bandFor(revision.score)) return null;
      for (var attempt = 0; attempt < 4; attempt++) {
        var vaultRaw;
        try { vaultRaw = readRaw(VAULT_KEY); }
        catch (error) {
          noteEvent("read-failed",
            "Regrade NOT recorded: vault unreadable (" + error.message + ").");
          return null;
        }
        var parsed = parseVaultRaw(vaultRaw);
        if (parsed.status === "corrupt" ||
            parsed.status === "unsupported-version") {
          var qk = quarantineRaw(VAULT_KEY, parsed.corruptRaw);
          noteEvent(parsed.status,
            "Regrade NOT recorded: vault is " + parsed.status + " (" +
            parsed.reason + "); bytes " +
            (qk ? "quarantined byte-exactly at " + qk : "left in place") + ".",
            { key: VAULT_KEY, quarantineKey: qk });
          return null;
        }
        var entries = parsed.entries;
        var entry = entries.find(function (e) { return e && e.id === entryId; });
        if (!entry) return null;
        /* Same gate as recordOutcome: an unchecked, learned-check,
           or otherwise non-grader-shaped grandfathered record is
           kept as-is but never regraded into a current view that
           looks checked. A supplied revision band must also be
           the band for its score, so a regrade cannot leave the
           record in a state validation would then refuse. */
        if (validateEntry(entry, 0)) return null;
        if (entry.originalScore === undefined) entry.originalScore = entry.score;
        appendHistory(entry, { type: "regrade", fromScore: entry.score,
          toScore: revision.score, band: revision.band || null,
          reason: typeof revision.reason === "string" ? revision.reason.slice(0, 500) : null,
          system: "claim" });
        /* Original score stays the scored forecast (no look-ahead);
           revision is current view only. */
        entry.currentScore = revision.score;
        entry.currentBand = revision.band || null;
        var result = casWriteAll([
          { key: VAULT_KEY, expected: vaultRaw,
            value: JSON.stringify(entries) }]);
        if (result.ok) return entry;
        if (result.conflict) continue;
        noteEvent("persist-failed",
          "Regrade NOT recorded: " + result.error);
        return null;
      }
      noteEvent("conflict",
        "Regrade NOT recorded: vault kept changing in another tab.");
      return null;
    },
    /* Unified cross-device transfer (OIC 2026-12-22): vault +
       learned weights + ACI state in ONE export. ACI rides in its
       own hash-checked export format; experience state does not
       exist on the production surface (app-v2 only) and signals
       keep their separate export — both named, never silently
       implied. aci:null means no ACI state was present. */
    exportState: function () {
      /* Export refuses over corrupt/unsupported bytes: exporting
         an empty-looking vault over corrupt state would let a
         "verified" backup vouch for data loss. Reads never
         quarantine or mutate; the refusal names the store. */
      var entries = vault(); /* throws distinct corrupt state */
      var learnRaw;
      try { learnRaw = readRaw(LEARN_KEY); }
      catch (error) {
        throw storageError("learning-read-failed",
          "Export refused: learning state unreadable (" + error.message + ").");
      }
      var parsedLearn = parseLearnRaw(learnRaw);
      if (parsedLearn.status === "corrupt" ||
          parsedLearn.status === "unsupported-version")
        throw storageError(
          parsedLearn.status === "unsupported-version"
            ? "learning-unsupported-version" : "learning-corrupt",
          "Export refused: learning state is " + parsedLearn.status +
          " (" + parsedLearn.reason + "); stored bytes untouched, " +
          "nothing exported over them.",
          { status: parsedLearn.status });
      var aciExport = null;
      var rawAci;
      try { rawAci = readRaw("apexvoidx.aci.v1"); }
      catch (error) {
        throw storageError("aci-read-failed",
          "Export refused: ACI state unreadable (" + error.message + ").");
      }
      if (rawAci) {
        var aciApi = globalApi("ApexACI");
        if (!aciApi || typeof aciApi.exportState !== "function")
          throw storageError("aci-unavailable",
            "Export refused: ACI state is present but the ACI module " +
            "is unavailable to verify/export it; refusing to export " +
            "as if it were absent.");
        try {
          aciExport = JSON.parse(aciApi.exportState(JSON.parse(rawAci)));
        } catch (error) {
          throw storageError("aci-corrupt",
            "Export refused: ACI state could not be verified/exported (" +
            error.message + "); stored bytes untouched.");
        }
      }
      return { schemaVersion: 1, exportedAt: new Date().toISOString(),
               vault: entries, learning: parsedLearn.state, aci: aciExport,
               unified: { includes: ["vault", "learning", "aci"],
                 experience: "not present on production surface (app-v2 only)",
                 signals: "separate signals export" } };
    },
    /* AVX-003: verified export — re-read, count, checksum. Export is a
       copy; it never overwrites or mutates the original vault. Archival
       or deletion must only follow a verified export. */
    exportVerified: function () {
      var payload = api.exportState();
      var text = JSON.stringify(payload);
      var reread = JSON.parse(text);
      var hash = 0;
      for (var i = 0; i < text.length; i++) {
        hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
      }
      var ok = Array.isArray(reread.vault) && reread.vault.length === payload.vault.length;
      return { payload: payload, text: text, count: payload.vault.length,
               checksum: (hash >>> 0).toString(16), verified: ok,
               capacityWarning: payload.vault.length >= 450 };
    },
    vaultCapacity: function () {
      var status = storageStatus().vault;
      if (status.status === "corrupt" ||
          status.status === "unsupported-version" ||
          status.status === "read-failed")
        return { count: null, warnAt: 450, cap: 500, warning: true,
          atCap: false, storageStatus: status.status,
          reason: status.reason };
      var n = status.count || 0;
      return { count: n, warnAt: 450, cap: 500, warning: n >= 450,
        atCap: n >= 500, storageStatus: status.status };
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
      if (existing.status === "read-failed")
        throw storageError("vault-read-failed",
          "Import aborted: existing vault unreadable (" + existing.reason +
          "); unknown is never treated as empty, nothing overwritten.");
      if (existing.status === "unsupported-version") {
        var unsupportedQk = quarantineRaw(VAULT_KEY, existing.corruptRaw);
        throw storageError("vault-unsupported-version",
          "Import refused: existing vault schema is unknown/newer (" +
          existing.reason + "); refused whole" +
          (unsupportedQk
            ? ", preserved byte-exactly at " + unsupportedQk : "") +
          ", not overwritten by this older build.",
          { quarantineKey: unsupportedQk });
      }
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
      var learnRaw = null, learnReadFailed = false;
      try { learnRaw = readRaw(LEARN_KEY); }
      catch (error) { learnRaw = null; learnReadFailed = true; }
      var localLearn = null, learnCorruptRaw = null;
      if (learnRaw !== null && learnRaw !== undefined) {
        try { localLearn = JSON.parse(learnRaw); } catch (error) { localLearn = null; }
        if (!isPlainObject(localLearn) ||
            (versionOf(localLearn) !== undefined &&
             versionOf(localLearn) !== 1) ||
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
      if (!learnReadFailed && payloadCalibration.resolved > 0 && localLearnEmpty) {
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
      var aciRaw = null, aciReadFailed = false;
      if (payload.aci && typeof payload.aci === "object") {
        try {
          var aciApi = globalApi("ApexACI");
          try { aciRaw = readRaw("apexvoidx.aci.v1"); }
          catch (error) { aciRaw = null; aciReadFailed = true; }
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
          if (aciApi && existingEmpty && !aciReadFailed) {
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

      /* All-or-nothing CAS save against the exact bytes this
         import read. A rival tab's intervening write conflicts
         and refuses the import whole — rival state preserved,
         owner retries the import to merge against fresh state —
         instead of silently overwriting it. */
      var writes = [{ key: VAULT_KEY, expected: existing.raw,
                      value: JSON.stringify(merged) }];
      if (pendingLearning) {
        writes.push({ key: LEARN_KEY, expected: learnRaw,
                      value: JSON.stringify(pendingLearning) });
      }
      if (pendingAci) {
        writes.push({ key: "apexvoidx.aci.v1", expected: aciRaw,
                      value: JSON.stringify(pendingAci) });
      }
      var saveResult = casWriteAll(writes);
      if (!saveResult.ok && saveResult.conflict)
        throw storageError("storage-conflict",
          "Import NOT applied: " + (saveResult.keys || []).join(", ") +
          " changed in another tab during import; that state was " +
          "preserved and nothing was overwritten. Retry the import.");
      if (!saveResult.ok)
        throw storageError("storage-persist-failed",
          "Import validated but could not be saved: " + saveResult.error +
          (saveResult.uncertain
            ? " Persistence UNVERIFIED — reload to check."
            : " (previous state was restored unchanged)"));
      noteEvent("persisted", "Import persisted: " + added + " added, " +
        conflicts.length + " conflict(s) preserved for owner review.");
      return { added: added, total: merged.length, conflicts: conflicts,
               conflictCount: conflicts.length,
               duplicates: duplicates,
               adoptedLearning: !!pendingLearning,
               weightsAdopted: false, eventsAdopted: false,
               adoptedAci: !!pendingAci,
               quarantined: quarantined,
               droppedExistingInvalid: existing.dropped };
    }
  };
  if (typeof window !== "undefined") window.OddityLearning = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
