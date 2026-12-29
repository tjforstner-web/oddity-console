"use strict";
/* Atomic-ish multi-key localStorage writes + full store inventory.
   localStorage has no transactions: snapshot every key, write with
   read-back verification, roll the whole snapshot back on any
   failure. Rollback failure is reported, never hidden.

   Cross-tab CAS + lease (Milestone A5). HONEST LIMITS: localStorage
   offers no true atomic compare-and-swap and no lock primitive.
   Each getItem/setItem is individually atomic, but the
   check-then-write sequence is not: another tab (separate process)
   can write between our final read and our setItem, and in that
   race window the later setItem wins. Read-back verification
   catches a rival write that lands after ours and before our
   read-back (reported as a conflict, rival value preserved), but
   a rival write that lands before ours is silently overwritten by
   ours, and one that lands after our read-back is invisible until
   the next read/CAS. The lease narrows the window cooperatively —
   writers that honour it serialise in the common case — but lease
   acquisition itself is check-then-write, so two tabs can both
   observe an absent/expired lease and both believe they hold it
   if their writes and read-backs interleave unfavourably. Lease
   expiry uses each tab's wall clock; a lease is a cooperative
   convention, not a security boundary: any same-origin script can
   ignore, overwrite or delete it. Real mutual exclusion would need
   the Web Locks API (navigator.locks, async, not universally
   available); that is an integration decision, not implemented
   here. CAS with an exact expected value compares the stored
   string exactly (never via its hash) and revalidates that
   expectation against the atomic-write snapshot — the last read
   before writing — so a rival write landing between the initial
   check and the snapshot refuses the write instead of being
   overwritten; the remaining window is snapshot-read to setItem.
   Hash-only CAS additionally accepts the (small) collision risk
   of a 64-bit non-cryptographic hash. Storage read failures in
   the CAS/lease APIs are returned as explicit read-failed
   results (uncertain:true when a write may already have landed),
   never thrown and never treated as "absent"; programming errors
   (bad spec, non-finite now, ttlMs over the 1-hour cap) throw.
   spec.now may be a finite number (a frozen instant, for tests)
   or a clock function returning one, called afresh wherever the
   current time is needed — notably leaseStillHeld after a write. */
(function (root) {
  /* Quarantine stores (Milestones A11/A12/A14/A17/A23/A24): for
     the CE assessment store, the unknowns register, the prediction
     ledger/resolutions, the platform store, the learning-
     experiment store, the three-role pipeline store, the native
     store, and the ACI store, the main
     key and
     its first quarantine key are static inventory. Numbered
     quarantine keys (".corrupt.2" .. ".corrupt.100", the exact
     range those stores can create; ".corrupt.1" is never used)
     are dynamic: listing all 99
     slots per store would swamp coverage/missing with slots that
     should normally not exist, so collectStores discovers the ones
     actually present (gap-tolerant) and backupAllowlist() names every
     legitimate one for restore. */
  var CE_ASSESSMENTS_KEY = "apexvoidx-ce-assessments-v1";
  var UNKNOWNS_KEY = "apexvoidx-unknowns-register-v1";
  var CE_QUARANTINE_RE =
    /^apexvoidx-ce-assessments-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var UNKNOWNS_QUARANTINE_RE =
    /^apexvoidx-unknowns-register-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var PREDICTION_LEDGER_KEY = "apexvoidx-prediction-ledger-v1";
  var PREDICTION_RESOLUTIONS_KEY = "apexvoidx-prediction-resolutions-v1";
  var PREDICTION_QUARANTINE_RE =
    /^apexvoidx-prediction-(?:ledger|resolutions)-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var PLATFORM_KEY = "apexvoidx-platform-v1";
  var PLATFORM_QUARANTINE_RE =
    /^apexvoidx-platform-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  /* Learning-experiment store (A23): read by evaluation-ui.js,
     which refuses a corrupt store whole and leaves it untouched —
     it does not itself quarantine. The .corrupt slots are in the
     inventory/allowlist following the A11/A17 pattern so any such
     bytes present (future producer, manual preservation) are
     collected/restored byte-exactly instead of silently dropped;
     normally they do not exist. */
  var LEARNING_EXPERIMENT_KEY = "apexvoidx-learning-experiment-store-v1";
  var LEARNING_EXPERIMENT_QUARANTINE_RE =
    /^apexvoidx-learning-experiment-store-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  /* Three-role pipeline store (A24): three-role-store.js (B12)
     quarantines corrupt/tampered pipeline bytes byte-for-byte
     under ".corrupt" .. ".corrupt.100" and leaves the main key
     untouched. Main + quarantine slots join the inventory/
     allowlist following the A11/A17/A23 pattern so stewardship
     backup/restore covers the sealed pipeline and its quarantine
     evidence instead of silently dropping them. */
  var THREE_ROLE_KEY = "apexvoidx-three-role-pipeline-v1";
  var THREE_ROLE_QUARANTINE_RE =
    /^apexvoidx-three-role-pipeline-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  /* Native store (RSI Step 1): native-store.js quarantines
     corrupt/unsupported-version bytes byte-for-byte under
     ".corrupt" .. ".corrupt.100". Main + quarantine slots join
     the inventory/allowlist following the A11/A17/A23/A24
     pattern so stewardship backup/restore covers them instead
     of silently dropping the preserved evidence. */
  var NATIVE_STORE_KEY = "apexvoidx.native-store.v1";
  var NATIVE_STORE_QUARANTINE_RE =
    /^apexvoidx\.native-store\.v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  /* ACI store (Step 1 reconciled): aci.js quarantines corrupt /
     version-refused bytes byte-for-byte under ".corrupt" ..
     ".corrupt.100" (dotted base, dots escaped). Main + first
     quarantine slot are static inventory and numbered slots are
     discovered by collectStores, following the native-store
     pattern, so stewardship backup creation covers the preserved
     ACI evidence instead of silently dropping it (stewardship.js
     already recognised these names on restore, recon B; without
     discovery here a backup could never contain them). The
     legacy "apexvoidx.aci.v1.corrupt-backup" key stays a separate
     exact inventory entry, never matched by this pattern. */
  var ACI_KEY = "apexvoidx.aci.v1";
  var ACI_QUARANTINE_RE =
    /^apexvoidx\.aci\.v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  /* Learning quarantine (RSI Step 1): learning.js preserves
     corrupt vault / learning / ACI bytes under timestamped
     "<key>.quarantine.<14-digit timestamp>[.n]" keys. Those
     names cannot be enumerated in a static allowlist, so
     collectStores discovers the ones actually present by
     enumerating storage keys (when the storage object supports
     length/key) and backupAllowlist(storage) names the ones
     present in that storage for restore. A learning-quarantine
     key present only in a backup file (created in another
     browser) is recognised by isKnownStoreName /
     isLearningQuarantineKey, but a restore path that only
     passes the static allowlist array will still refuse it —
     that caller must pass backupAllowlist(localStorage) or a
     predicate; named here, not hidden. */
  /* CLR ledger/pin/sentinel (Lesson Loop v1): resilience.js
     createLedgerStore quarantines corrupt/pin/sentinel-mismatch/
     rollback/loss bytes byte-for-byte under "<key>.corrupt" ..
     ".corrupt.100" for the ledger, pin and sentinel keys.
     Main keys are already static inventory; first quarantine slots join them and
     numbered slots are discovered, following the ACI pattern.
     The legacy "apexvoidx-clr-ledger-v1-quarantine" key stays a
     separate exact inventory entry, never matched here. */
  var CLR_LEDGER_KEY = "apexvoidx-clr-ledger-v1";
  var CLR_PIN_KEY = "apexvoidx-clr-pin-v1";
  var CLR_SENTINEL_KEY = "apexvoidx-clr-sentinel-v1";
  var CLR_QUARANTINE_RE =
    /^apexvoidx-clr-(?:ledger|pin|sentinel)-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var LEARNING_QUARANTINE_RE =
    /^(?:oddity-intelligence-vault-v1|oddity-learning-v1|apexvoidx\.aci\.v1)\.quarantine\.[0-9]{14}(?:\.[1-9][0-9]*)?$/;
  function isCeQuarantineKey(name) {
    return typeof name === "string" && CE_QUARANTINE_RE.test(name);
  }
  function isUnknownsQuarantineKey(name) {
    return typeof name === "string" && UNKNOWNS_QUARANTINE_RE.test(name);
  }
  function isPredictionQuarantineKey(name) {
    return typeof name === "string" && PREDICTION_QUARANTINE_RE.test(name);
  }
  function isPlatformQuarantineKey(name) {
    return typeof name === "string" && PLATFORM_QUARANTINE_RE.test(name);
  }
  function isLearningExperimentQuarantineKey(name) {
    return typeof name === "string" &&
      LEARNING_EXPERIMENT_QUARANTINE_RE.test(name);
  }
  function isThreeRoleQuarantineKey(name) {
    return typeof name === "string" &&
      THREE_ROLE_QUARANTINE_RE.test(name);
  }
  function isNativeStoreQuarantineKey(name) {
    return typeof name === "string" &&
      NATIVE_STORE_QUARANTINE_RE.test(name);
  }
  function isAciQuarantineKey(name) {
    return typeof name === "string" && ACI_QUARANTINE_RE.test(name);
  }
  function isClrQuarantineKey(name) {
    return typeof name === "string" && CLR_QUARANTINE_RE.test(name);
  }
  function isLearningQuarantineKey(name) {
    return typeof name === "string" &&
      LEARNING_QUARANTINE_RE.test(name);
  }
  function isQuarantineKey(name) {
    return isCeQuarantineKey(name) || isUnknownsQuarantineKey(name) ||
      isPredictionQuarantineKey(name) || isPlatformQuarantineKey(name) ||
      isLearningExperimentQuarantineKey(name) ||
      isThreeRoleQuarantineKey(name) ||
      isNativeStoreQuarantineKey(name) || isAciQuarantineKey(name) ||
      isClrQuarantineKey(name) || isLearningQuarantineKey(name);
  }
  /* Learning-quarantine keys actually present in a storage
     object, via key enumeration. Returns [] when enumeration
     is unsupported; throws only when enumeration itself fails
     partway, so callers can surface incomplete discovery
     instead of silently omitting preserved bytes. */
  function discoverLearningQuarantineKeys(storage) {
    if (!storage || typeof storage.key !== "function" ||
        typeof storage.length !== "number") return [];
    var found = [];
    for (var i = 0; i < storage.length; i++) {
      var name = storage.key(i);
      if (isLearningQuarantineKey(name)) found.push(name);
    }
    return found.sort();
  }
  function quarantineKeysFor(mainKey) { // every slot that store can claim
    var keys = [mainKey + ".corrupt"];
    for (var n = 2; n <= 100; n++) keys.push(mainKey + ".corrupt." + n);
    return keys;
  }
  function ceQuarantineKeys() { return quarantineKeysFor(CE_ASSESSMENTS_KEY); }
  function unknownsQuarantineKeys() { return quarantineKeysFor(UNKNOWNS_KEY); }
  function predictionQuarantineKeys() {
    return quarantineKeysFor(PREDICTION_LEDGER_KEY)
      .concat(quarantineKeysFor(PREDICTION_RESOLUTIONS_KEY));
  }
  function platformQuarantineKeys() { return quarantineKeysFor(PLATFORM_KEY); }
  function learningExperimentQuarantineKeys() {
    return quarantineKeysFor(LEARNING_EXPERIMENT_KEY);
  }
  function threeRoleQuarantineKeys() {
    return quarantineKeysFor(THREE_ROLE_KEY);
  }
  function nativeStoreQuarantineKeys() {
    return quarantineKeysFor(NATIVE_STORE_KEY);
  }
  function aciQuarantineKeys() {
    return quarantineKeysFor(ACI_KEY);
  }
  function clrQuarantineKeys() {
    return quarantineKeysFor(CLR_LEDGER_KEY)
      .concat(quarantineKeysFor(CLR_PIN_KEY),
        quarantineKeysFor(CLR_SENTINEL_KEY));
  }
  function allQuarantineKeys() {
    return ceQuarantineKeys().concat(unknownsQuarantineKeys(),
      predictionQuarantineKeys(), platformQuarantineKeys(),
      learningExperimentQuarantineKeys(), threeRoleQuarantineKeys(),
      nativeStoreQuarantineKeys(), aciQuarantineKeys(),
      clrQuarantineKeys());
  }
  var KNOWN_STORES = [
    "oddity-intelligence-signals-v1", "oddity-intelligence-vault-v1",
    "oddity-learning-v1", "apexvoidx.aci.v1",
    "apexvoidx-prediction-ledger-v1", "apexvoidx-prediction-resolutions-v1",
    UNKNOWNS_KEY, "apexvoidx.native-store.v1",
    "apexvoidx-native-browsing-v2", "apexvoidx.odi.v1",
    "apexvoidx-pel-memory-v1", "apexvoidx-ime-memory-v1",
    "apexvoidx-acs-memory-v1", "apexvoidx-clr-ledger-v1",
    "apexvoidx-clr-pin-v1", "apexvoidx-clr-sentinel-v1",
    "oddity-console-scanner-history-v1",
    CE_ASSESSMENTS_KEY,
    "apexvoidx-prediction-ledger-v1.corrupt",
    "apexvoidx-prediction-resolutions-v1.corrupt",
    "apexvoidx-clr-ledger-v1-quarantine", "apexvoidx.aci.v1.corrupt-backup",
    "apexvoidx-native-browsing-v2-lease",
    CE_ASSESSMENTS_KEY + ".corrupt",
    UNKNOWNS_KEY + ".corrupt",
    PLATFORM_KEY, PLATFORM_KEY + ".corrupt",
    LEARNING_EXPERIMENT_KEY, LEARNING_EXPERIMENT_KEY + ".corrupt",
    THREE_ROLE_KEY, THREE_ROLE_KEY + ".corrupt",
    NATIVE_STORE_KEY + ".corrupt",
    ACI_KEY + ".corrupt",
    CLR_LEDGER_KEY + ".corrupt", CLR_PIN_KEY + ".corrupt",
    CLR_SENTINEL_KEY + ".corrupt"
  ];
  /* Restore allowlist: static inventory plus every legitimate CE /
     unknowns / prediction / platform / learning-experiment /
     three-role quarantine key, including
     ones present only in the backup file (e.g. created in
     another browser), not just locally.
     Keys those stores can never create (".corrupt.1", ".corrupt.101",
     ...) stay refused as unknown. */
  /* With a storage object, also name the timestamped
     learning-quarantine keys actually present there (they
     cannot be listed statically). Enumeration failure is
     surfaced by throwing, never by silently returning an
     allowlist that would refuse preserved bytes on restore. */
  function backupAllowlist(storage) {
    var names = KNOWN_STORES.slice();
    allQuarantineKeys().forEach(function (k) {
      if (names.indexOf(k) < 0) names.push(k);
    });
    if (storage) {
      discoverLearningQuarantineKeys(storage).forEach(function (k) {
        if (names.indexOf(k) < 0) names.push(k);
      });
    }
    return names;
  }
  function isKnownStoreName(name) {
    return KNOWN_STORES.indexOf(name) >= 0 || isQuarantineKey(name);
  }
  function atomicWrite(storage, writes) {
    return atomicWriteGuarded(storage, writes, null);
  }
  /* snapshotGuard(snapshot), when given, runs after the snapshot
     reads and before any write; throwing from it aborts the write
     with nothing written and no rollback attempted. CAS uses it to
     revalidate expectations at snapshot time. */
  function atomicWriteGuarded(storage, writes, snapshotGuard) {
    if (!storage || typeof storage.getItem !== "function" ||
        typeof storage.setItem !== "function")
      throw new Error("storage with getItem/setItem required");
    if (!Array.isArray(writes) || !writes.length)
      throw new Error("at least one write required");
    var seen = Object.create(null);
    writes.forEach(function (w) {
      if (!w || typeof w.key !== "string" || !w.key)
        throw new Error("every write needs a key");
      if (seen[w.key]) throw new Error("duplicate key in atomic write: " + w.key);
      seen[w.key] = 1;
      if (w.value !== null && typeof w.value !== "string")
        throw new Error("write value must be string or null (delete): " + w.key);
    });
    var snapshot = writes.map(function (w) {
      var raw;
      try { raw = storage.getItem(w.key); }
      catch (e) {
        var abort = new Error("atomic write aborted before any write: " +
          "snapshot read failed for " + w.key + " (" + e.message + ")");
        abort.snapshotReadFailedKey = w.key;
        abort.snapshotReadError = e.message;
        throw abort;
      }
      return { key: w.key, raw: raw == null ? null : String(raw) };
    });
    if (snapshotGuard) snapshotGuard(snapshot);
    try {
      writes.forEach(function (w) {
        if (w.value === null) {
          if (typeof storage.removeItem === "function") storage.removeItem(w.key);
          else storage.setItem(w.key, "");
        } else storage.setItem(w.key, w.value);
        var back = storage.getItem(w.key);
        var expect = w.value === null ? null : w.value;
        if ((back == null ? null : String(back)) !== expect)
          throw new Error("read-back mismatch for " + w.key);
      });
    } catch (err) {
      var rollbackFailed = [];
      snapshot.forEach(function (s, i) {
        try {
          var cur = storage.getItem(s.key);
          var written = writes[i].value;
          if ((cur == null ? null : String(cur)) !== written &&
              (cur == null ? null : String(cur)) !== s.raw) {
            rollbackFailed.push(s.key + " (concurrent change preserved)"); return;
          }
          if (s.raw === null) {
            if (typeof storage.removeItem === "function") storage.removeItem(s.key);
          } else storage.setItem(s.key, s.raw);
          var back = storage.getItem(s.key);
          if ((back == null ? null : String(back)) !== s.raw)
            rollbackFailed.push(s.key);
        } catch (e) { rollbackFailed.push(s.key); }
      });
      throw new Error("atomic write failed (" + err.message + "); rolled back" +
        (rollbackFailed.length ? " EXCEPT rollback failed for " + rollbackFailed.join(", ")
          : " cleanly"));
    }
    return { ok: true, keys: writes.map(function (w) { return w.key; }) };
  }
  function collectStores(storage, keys) {
    /* Default inventory only: also discover numbered CE / unknowns
       quarantine keys actually present (probed across the full
       .2-.100 range, so a gap left by a manual deletion cannot hide
       a later key). An explicit keys list is respected exactly, no
       discovery. Absent quarantine slots are not "missing stores";
       discovered ones extend the coverage denominator so coverage
       stays <= 1. The result also carries `raw`: the exact stored
       string (or null when absent, "" when present-but-empty) for
       every probed key, from the same single read that produced
       `stores` — stewardship restore (A12) uses it as the CAS
       expectation so the rollback snapshot and the expectation can
       never describe different live states. Keys whose read failed
       are listed in readErrorKeys and absent from `raw` (unknown,
       never treated as absent). */
    var discover = !keys;
    keys = keys || KNOWN_STORES;
    var stores = {}, present = [], missing = [], corrupt = [], discovered = [];
    var rawByKey = Object.create(null), readErrorKeys = [];
    function collectOne(k, isDiscoveredSlot) {
      var raw = null;
      try { raw = storage.getItem(k); }
      catch (e) { present.push(k); corrupt.push(k + " (read error: " + e.message + ")");
        stores[k] = { __readError: e.message };
        readErrorKeys.push(k);
        if (isDiscoveredSlot) discovered.push(k);
        return; }
      rawByKey[k] = raw == null ? null : String(raw);
      if (raw == null || raw === "") {
        if (!isDiscoveredSlot) missing.push(k);
        return;
      }
      present.push(k);
      if (isDiscoveredSlot) discovered.push(k);
      /* Quarantine slots hold bytes the store refused,
         preserved byte-for-byte there; keep them byte-for-byte here
         too via __corruptRaw, even when they happen to parse as JSON
         (tampered schema/hash) — re-serializing parsed JSON would
         silently rewrite the evidence (whitespace/key order). */
      if (isQuarantineKey(k)) {
        corrupt.push(k); stores[k] = { __corruptRaw: String(raw) }; return;
      }
      try { stores[k] = JSON.parse(raw); }
      catch (e) { corrupt.push(k); stores[k] = { __corruptRaw: String(raw) }; }
    }
    keys.forEach(function (k) { collectOne(k, false); });
    var discoveryError = null;
    if (discover) {
      allQuarantineKeys().forEach(function (k) {
        if (keys.indexOf(k) < 0) collectOne(k, true);
      });
      /* Timestamped learning-quarantine keys cannot be probed;
         discover the ones present by enumeration. If
         enumeration fails, say so in discoveryError instead of
         presenting an inventory that silently omits them. */
      try {
        discoverLearningQuarantineKeys(storage).forEach(function (k) {
          if (keys.indexOf(k) < 0 &&
              !Object.prototype.hasOwnProperty.call(rawByKey, k))
            collectOne(k, true);
        });
      } catch (e) { discoveryError = e.message; }
    }
    return { stores: stores, present: present, missing: missing, corrupt: corrupt,
      discoveredQuarantineKeys: discovered,
      discoveryError: discoveryError,
      raw: rawByKey, readErrorKeys: readErrorKeys,
      coverage: present.length + "/" + (keys.length + discovered.length) };
  }
  function requireStorage(storage) {
    if (!storage || typeof storage.getItem !== "function" ||
        typeof storage.setItem !== "function")
      throw new Error("storage with getItem/setItem required");
  }
  function normRaw(raw) { return raw == null ? null : String(raw); }
  /* Two-lane 32-bit FNV over UTF-16 code units; deterministic across
     tabs/engines. null (absent) hashes distinctly from "" (present). */
  function valueHash(raw) {
    if (raw == null) return "absent";
    var s = String(raw), h1 = 0x811c9dc5, h2 = 0x811c9dc5, i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193);
      h2 = Math.imul(h2, 0x01000193) ^ c;
    }
    function hex(h) { return ("0000000" + (h >>> 0).toString(16)).slice(-8); }
    return "fnv64:" + hex(h1) + hex(h2) + ":" + s.length;
  }
  function readRaw(storage, key) { return normRaw(storage.getItem(key)); }
  /* A read failure is returned (ok:false, present/hash null =
     unknown), never thrown and never disguised as an absent key. */
  function readVersioned(storage, key) {
    requireStorage(storage);
    if (typeof key !== "string" || !key) throw new Error("key required");
    var raw;
    try { raw = readRaw(storage, key); }
    catch (e) {
      return { ok: false, key: key, value: null, present: null, hash: null,
        error: e.message };
    }
    return { ok: true, key: key, value: raw, present: raw !== null,
      hash: valueHash(raw) };
  }
  function checkCasSpec(spec) {
    if (!spec || typeof spec.key !== "string" || !spec.key)
      throw new Error("CAS write needs a key");
    if (!Object.prototype.hasOwnProperty.call(spec, "value") ||
        (spec.value !== null && typeof spec.value !== "string"))
      throw new Error("CAS value must be string or null (delete): " + spec.key);
    var hasExpected = Object.prototype.hasOwnProperty.call(spec, "expected");
    var hasHash = Object.prototype.hasOwnProperty.call(spec, "expectedHash");
    if (!hasExpected && !hasHash)
      throw new Error("CAS write must state expected value or expectedHash " +
        "(use atomicWrite for an unconditional write): " + spec.key);
    if (hasExpected && spec.expected !== null && typeof spec.expected !== "string")
      throw new Error("CAS expected must be string or null (absent): " + spec.key);
    if (hasHash && typeof spec.expectedHash !== "string")
      throw new Error("CAS expectedHash must be a string: " + spec.key);
    if (hasExpected && hasHash && valueHash(spec.expected) !== spec.expectedHash)
      throw new Error("CAS expected and expectedHash disagree: " + spec.key);
    return { expectedHash: hasExpected ? valueHash(spec.expected) : spec.expectedHash,
      hasExpected: hasExpected };
  }
  /* Exact expected values compare as strings, so a hash collision
     can never satisfy them; only hash-only specs compare hashes. */
  function expectationMet(prepared, actual) {
    return prepared.hasExpected ? actual === prepared.spec.expected
      : valueHash(actual) === prepared.expectedHash;
  }
  function prepareCas(spec) {
    var checked = checkCasSpec(spec);
    return { spec: spec, expectedHash: checked.expectedHash,
      hasExpected: checked.hasExpected, actual: null };
  }
  function casConflict(spec, expectedHash, actualRaw, reason) {
    return { ok: false, conflict: true, reason: reason || "stale-expected",
      key: spec.key, expectedHash: expectedHash,
      actualHash: valueHash(actualRaw), actualValue: actualRaw };
  }
  /* Compare-and-swap one key. Refuses (writes nothing) when the stored
     value no longer matches the caller's expectation, returning an
     explicit conflict result instead of silently clobbering a rival
     tab's write. Programming errors throw; conflicts and storage
     failures are returned. See header for the unavoidable race window. */
  function compareAndSwap(storage, spec) {
    requireStorage(storage);
    var prepared = prepareCas(spec), expectedHash = prepared.expectedHash;
    try { prepared.actual = readRaw(storage, spec.key); }
    catch (e) {
      return { ok: false, conflict: false, reason: "read-failed", key: spec.key,
        expectedHash: expectedHash, error: e.message };
    }
    var actual = prepared.actual;
    if (!expectationMet(prepared, actual))
      return casConflict(spec, expectedHash, actual);
    if (Object.prototype.hasOwnProperty.call(spec, "expected") &&
        spec.expected === spec.value)
      return { ok: true, conflict: false, noop: true, key: spec.key,
        previousHash: expectedHash, hash: expectedHash, value: spec.value };
    if (spec.value === null && typeof storage.removeItem !== "function")
      return { ok: false, conflict: false, reason: "delete-unsupported",
        key: spec.key, expectedHash: expectedHash };
    try {
      /* Revalidate at snapshot time: a rival write landing after the
         check above but before the snapshot refuses here, unwritten. */
      atomicWriteGuarded(storage, [{ key: spec.key, value: spec.value }],
        function (snapshot) {
          if (!expectationMet(prepared, snapshot[0].raw)) {
            var abort = new Error("CAS expectation changed before write: " + spec.key);
            abort.casConflicts = [casConflict(spec, expectedHash,
              snapshot[0].raw, "concurrent-change")];
            throw abort;
          }
        });
    } catch (err) {
      if (err.casConflicts) return err.casConflicts[0];
      if (err.snapshotReadFailedKey)
        return { ok: false, conflict: false, reason: "read-failed", key: spec.key,
          expectedHash: expectedHash, error: err.snapshotReadError,
          uncertain: false };
      var nowRaw;
      try { nowRaw = readRaw(storage, spec.key); }
      catch (e) {
        /* The write may have landed; do not fabricate a conflict
           (or a success) from an assumed absent value. */
        return { ok: false, conflict: false, reason: "read-failed", key: spec.key,
          expectedHash: expectedHash, error: e.message,
          writeError: err.message, uncertain: true };
      }
      if (nowRaw !== actual && nowRaw !== spec.value)
        return casConflict(spec, expectedHash, nowRaw, "concurrent-change");
      return { ok: false, conflict: false, reason: "write-failed",
        key: spec.key, expectedHash: expectedHash, error: err.message };
    }
    return { ok: true, conflict: false, key: spec.key,
      previousHash: expectedHash, hash: valueHash(spec.value), value: spec.value };
  }
  /* Multi-key CAS: every expectation is checked before any write; one
     stale key refuses the whole batch (nothing written). */
  function compareAndSwapAll(storage, specs) {
    requireStorage(storage);
    if (!Array.isArray(specs) || !specs.length)
      throw new Error("at least one CAS write required");
    var seen = Object.create(null), prepared = specs.map(function (spec) {
      var p = prepareCas(spec);
      if (seen[spec.key]) throw new Error("duplicate key in CAS write: " + spec.key);
      seen[spec.key] = 1;
      return p;
    });
    for (var i = 0; i < prepared.length; i++) {
      try { prepared[i].actual = readRaw(storage, prepared[i].spec.key); }
      catch (e) {
        return { ok: false, conflict: false, reason: "read-failed",
          key: prepared[i].spec.key, conflicts: [], error: e.message };
      }
    }
    var conflicts = prepared.filter(function (p) {
      return !expectationMet(p, p.actual);
    }).map(function (p) { return casConflict(p.spec, p.expectedHash, p.actual); });
    if (conflicts.length)
      return { ok: false, conflict: true, reason: "stale-expected", conflicts: conflicts };
    var writes = prepared.filter(function (p) {
      return !(Object.prototype.hasOwnProperty.call(p.spec, "expected") &&
        p.spec.expected === p.spec.value);
    }).map(function (p) { return { key: p.spec.key, value: p.spec.value }; });
    if (!writes.length)
      return { ok: true, conflict: false, noop: true,
        keys: specs.map(function (s) { return s.key; }) };
    /* A delete in the batch needs removeItem, exactly as single CAS:
       refuse before any write rather than letting atomicWrite turn
       the delete into an empty-string write that then rolls back. */
    var deletes = writes.filter(function (w) { return w.value === null; });
    if (deletes.length && typeof storage.removeItem !== "function")
      return { ok: false, conflict: false, reason: "delete-unsupported",
        key: deletes[0].key,
        keys: deletes.map(function (w) { return w.key; }), conflicts: [] };
    try {
      /* Revalidate every expectation at snapshot time (noop keys,
         absent from the snapshot, are re-read); any change aborts
         the whole batch before any write. */
      atomicWriteGuarded(storage, writes, function (snapshot) {
        var atSnapshot = Object.create(null), raced = [], readFailed = [];
        snapshot.forEach(function (s) { atSnapshot[s.key] = s.raw; });
        prepared.forEach(function (p) {
          var at;
          if (Object.prototype.hasOwnProperty.call(atSnapshot, p.spec.key))
            at = atSnapshot[p.spec.key];
          else {
            try { at = readRaw(storage, p.spec.key); }
            catch (e) { readFailed.push({ key: p.spec.key, error: e.message }); return; }
          }
          if (!expectationMet(p, at))
            raced.push(casConflict(p.spec, p.expectedHash, at, "concurrent-change"));
        });
        if (readFailed.length || raced.length) {
          var abort = new Error(readFailed.length
            ? "CAS snapshot revalidation read failed for " +
              readFailed.map(function (r) { return r.key; }).join(", ")
            : "CAS expectation changed before write: " +
              raced.map(function (r) { return r.key; }).join(", "));
          abort.casConflicts = raced;
          abort.casReadFailures = readFailed;
          throw abort;
        }
      });
    } catch (err) {
      if (err.casReadFailures && err.casReadFailures.length)
        return { ok: false, conflict: err.casConflicts.length > 0,
          reason: "read-failed", conflicts: err.casConflicts,
          readFailedKeys: err.casReadFailures.map(function (r) { return r.key; }),
          error: err.casReadFailures[0].error, uncertain: false };
      if (err.casConflicts)
        return { ok: false, conflict: true, reason: "concurrent-change",
          conflicts: err.casConflicts };
      if (err.snapshotReadFailedKey)
        return { ok: false, conflict: false, reason: "read-failed",
          key: err.snapshotReadFailedKey, conflicts: [],
          readFailedKeys: [err.snapshotReadFailedKey],
          error: err.snapshotReadError, uncertain: false };
      var raced = [], readFailed = [];
      prepared.forEach(function (p) {
        var cur;
        try { cur = readRaw(storage, p.spec.key); }
        catch (e) { readFailed.push({ key: p.spec.key, error: e.message }); return; }
        if (cur !== p.actual && cur !== p.spec.value)
          raced.push(casConflict(p.spec, p.expectedHash, cur, "concurrent-change"));
      });
      if (readFailed.length)
        return { ok: false, conflict: raced.length > 0, reason: "read-failed",
          conflicts: raced,
          readFailedKeys: readFailed.map(function (r) { return r.key; }),
          error: readFailed[0].error, writeError: err.message, uncertain: true };
      return { ok: false, conflict: raced.length > 0,
        reason: raced.length ? "concurrent-change" : "write-failed",
        conflicts: raced, error: err.message };
    }
    /* Null-prototype: a "__proto__" key must be a real entry. */
    var hashes = Object.create(null);
    specs.forEach(function (s) { hashes[s.key] = valueHash(s.value); });
    return { ok: true, conflict: false,
      keys: specs.map(function (s) { return s.key; }), hashes: hashes };
  }
  /* Cooperative cross-tab lease stored at "<key>.lease" (or an explicit
     leaseKey). Token, not owner label, is the identity. A corrupt lease
     record is never silently overwritten or deleted. */
  var leaseCounter = 0;
  /* A cooperative write lease is seconds-to-minutes; the cap stops
     an absurd ttlMs from locking a store effectively forever (and
     keeps now + ttlMs finite for any sane now). */
  var MAX_LEASE_TTL_MS = 3600000;
  function resolveNow(spec) {
    var now = spec && spec.now !== undefined
      ? (typeof spec.now === "function" ? spec.now() : spec.now)
      : Date.now();
    if (typeof now !== "number" || !isFinite(now))
      throw new Error("now must be a finite number " +
        "(or a clock function returning one)");
    return now;
  }
  function leaseExpiry(now, ttlMs) {
    var expiresAt = now + ttlMs;
    if (!isFinite(expiresAt))
      throw new Error("lease expiry (now + ttlMs) must be finite");
    return expiresAt;
  }
  function leaseReadFailed(existing, leaseKey) {
    return { ok: false, conflict: false, reason: "read-failed",
      leaseKey: leaseKey, error: existing.error };
  }
  function leaseKeyFor(key) {
    if (typeof key !== "string" || !key) throw new Error("key required");
    return key + ".lease";
  }
  function resolveLeaseKey(spec) {
    if (spec && typeof spec.leaseKey === "string" && spec.leaseKey) return spec.leaseKey;
    if (spec && typeof spec.key === "string" && spec.key) return leaseKeyFor(spec.key);
    throw new Error("lease needs a key or leaseKey");
  }
  function parseLease(raw) {
    if (raw === null) return { state: "absent", lease: null };
    try {
      var lease = JSON.parse(raw);
      if (!lease || typeof lease.owner !== "string" || !lease.owner ||
          typeof lease.token !== "string" || !lease.token ||
          typeof lease.expiresAt !== "number" || !isFinite(lease.expiresAt) ||
          (lease.acquiredAt !== undefined &&
            (typeof lease.acquiredAt !== "number" || !isFinite(lease.acquiredAt))) ||
          (lease.renewedAt !== undefined &&
            (typeof lease.renewedAt !== "number" || !isFinite(lease.renewedAt))))
        return { state: "corrupt", lease: null, raw: raw };
      return { state: "present", lease: lease };
    } catch (e) { return { state: "corrupt", lease: null, raw: raw }; }
  }
  function inspectLease(storage, spec) {
    requireStorage(storage);
    spec = spec || {};
    var leaseKey = resolveLeaseKey(spec);
    var now = resolveNow(spec), raw;
    try { raw = readRaw(storage, leaseKey); }
    catch (e) {
      /* Unknown, not absent: callers must not overwrite on this. */
      return { leaseKey: leaseKey, state: "read-failed", held: false,
        lease: null, error: e.message };
    }
    var parsed = parseLease(raw);
    if (parsed.state !== "present")
      return { leaseKey: leaseKey, state: parsed.state, held: false, lease: null };
    var expired = parsed.lease.expiresAt <= now;
    return { leaseKey: leaseKey, state: expired ? "expired" : "held",
      held: !expired, expired: expired, lease: parsed.lease };
  }
  function checkLeaseSpec(spec, needToken) {
    if (!spec || typeof spec.owner !== "string" || !spec.owner)
      throw new Error("lease needs an owner label");
    if (needToken && (typeof spec.token !== "string" || !spec.token))
      throw new Error("lease operation needs the holder token");
    if (spec.ttlMs !== undefined &&
        (typeof spec.ttlMs !== "number" || !isFinite(spec.ttlMs) || spec.ttlMs <= 0))
      throw new Error("lease ttlMs must be a positive finite number");
    if (spec.ttlMs !== undefined && spec.ttlMs > MAX_LEASE_TTL_MS)
      throw new Error("lease ttlMs must not exceed " + MAX_LEASE_TTL_MS +
        " ms (1 hour cap)");
  }
  /* Returns null when the record read back as ours, the parsed
     rival/corrupt record on a race, or {readError} when the
     post-write read itself failed (the lease may be ours). */
  function writeLeaseRecord(storage, leaseKey, lease) {
    storage.setItem(leaseKey, JSON.stringify(lease));
    var raw;
    try { raw = readRaw(storage, leaseKey); }
    catch (e) { return { state: "read-failed", lease: null, readError: e.message }; }
    var back = parseLease(raw);
    return back.state === "present" && back.lease.token === lease.token
      ? null : back;
  }
  function leaseWriteOutcome(raced, leaseKey, lease) {
    if (!raced) return null;
    if (raced.readError)
      return { ok: false, conflict: false, reason: "read-failed",
        leaseKey: leaseKey, lease: lease, uncertain: true, error: raced.readError };
    return { ok: false, conflict: true, reason: "lease-race", leaseKey: leaseKey,
      heldBy: raced.lease ? raced.lease.owner : null,
      expiresAt: raced.lease ? raced.lease.expiresAt : null };
  }
  function acquireLease(storage, spec) {
    requireStorage(storage);
    checkLeaseSpec(spec, false);
    if (spec.ttlMs === undefined) throw new Error("lease acquire needs ttlMs");
    var leaseKey = resolveLeaseKey(spec);
    var now = resolveNow(spec), expiresAt = leaseExpiry(now, spec.ttlMs);
    var existing = inspectLease(storage, { leaseKey: leaseKey, now: now });
    if (existing.state === "read-failed") return leaseReadFailed(existing, leaseKey);
    if (existing.state === "corrupt")
      return { ok: false, conflict: true, reason: "lease-corrupt", leaseKey: leaseKey };
    if (existing.held && !(spec.token && existing.lease.token === spec.token))
      return { ok: false, conflict: true, reason: "lease-held", leaseKey: leaseKey,
        heldBy: existing.lease.owner, expiresAt: existing.lease.expiresAt };
    var token = spec.token || (spec.owner + ":" + now.toString(36) + ":" +
      (++leaseCounter).toString(36) + ":" +
      Math.floor(Math.random() * 0xffffffff).toString(16));
    var lease = { version: 1, owner: spec.owner, token: token,
      acquiredAt: existing.held &&
        typeof existing.lease.acquiredAt === "number"
        ? existing.lease.acquiredAt : now,
      expiresAt: expiresAt };
    try {
      var outcome = leaseWriteOutcome(
        writeLeaseRecord(storage, leaseKey, lease), leaseKey, lease);
      if (outcome) return outcome;
    } catch (err) {
      return { ok: false, conflict: false, reason: "write-failed",
        leaseKey: leaseKey, error: err.message };
    }
    return { ok: true, conflict: false, leaseKey: leaseKey, lease: lease,
      reacquired: !!existing.held,
      tookOverExpired: existing.state === "expired",
      previousOwner: existing.state === "expired" ? existing.lease.owner : null };
  }
  function renewLease(storage, spec) {
    requireStorage(storage);
    checkLeaseSpec(spec, true);
    if (spec.ttlMs === undefined) throw new Error("lease renew needs ttlMs");
    var leaseKey = resolveLeaseKey(spec);
    var now = resolveNow(spec), expiresAt = leaseExpiry(now, spec.ttlMs);
    var existing = inspectLease(storage, { leaseKey: leaseKey, now: now });
    if (existing.state === "read-failed") return leaseReadFailed(existing, leaseKey);
    if (existing.state === "corrupt")
      return { ok: false, conflict: true, reason: "lease-corrupt", leaseKey: leaseKey };
    if (existing.state === "absent")
      return { ok: false, conflict: true, reason: "lease-lost", leaseKey: leaseKey };
    if (existing.lease.token !== spec.token)
      return { ok: false, conflict: true, reason: "lease-held", leaseKey: leaseKey,
        heldBy: existing.lease.owner, expiresAt: existing.lease.expiresAt };
    /* Still our record even if expired-but-not-taken-over: renewing is safe. */
    var lease = { version: 1, owner: spec.owner, token: spec.token,
      acquiredAt: typeof existing.lease.acquiredAt === "number"
        ? existing.lease.acquiredAt : now,
      renewedAt: now, expiresAt: expiresAt };
    try {
      var outcome = leaseWriteOutcome(
        writeLeaseRecord(storage, leaseKey, lease), leaseKey, lease);
      if (outcome) return outcome;
    } catch (err) {
      return { ok: false, conflict: false, reason: "write-failed",
        leaseKey: leaseKey, error: err.message };
    }
    return { ok: true, conflict: false, leaseKey: leaseKey, lease: lease,
      wasExpired: !!existing.expired };
  }
  function releaseLease(storage, spec) {
    requireStorage(storage);
    checkLeaseSpec(spec, true);
    var leaseKey = resolveLeaseKey(spec);
    var now = resolveNow(spec);
    var existing = inspectLease(storage, { leaseKey: leaseKey, now: now });
    if (existing.state === "read-failed") return leaseReadFailed(existing, leaseKey);
    if (existing.state === "corrupt")
      return { ok: false, conflict: true, reason: "lease-corrupt", leaseKey: leaseKey };
    if (existing.state === "absent")
      return { ok: true, conflict: false, released: false,
        reason: "already-absent", leaseKey: leaseKey };
    if (existing.lease.token !== spec.token)
      return { ok: false, conflict: true, reason: "lease-held", leaseKey: leaseKey,
        heldBy: existing.lease.owner, expiresAt: existing.lease.expiresAt };
    if (typeof storage.removeItem !== "function")
      return { ok: false, conflict: false, reason: "delete-unsupported",
        leaseKey: leaseKey };
    try { storage.removeItem(leaseKey); }
    catch (err) {
      return { ok: false, conflict: false, reason: "write-failed",
        leaseKey: leaseKey, error: err.message };
    }
    var backRaw;
    try { backRaw = readRaw(storage, leaseKey); }
    catch (e) {
      /* The delete may have landed; released is unknown, not false. */
      return { ok: false, conflict: false, reason: "read-failed",
        leaseKey: leaseKey, released: null, uncertain: true, error: e.message };
    }
    var back = parseLease(backRaw);
    if (back.state === "present" && back.lease.token === spec.token)
      return { ok: false, conflict: false, reason: "write-failed",
        leaseKey: leaseKey, error: "lease still present after release" };
    return { ok: true, conflict: false, released: true, leaseKey: leaseKey };
  }
  /* CAS guarded by a held, unexpired lease. Refuses without writing when
     the lease is absent, expired, corrupt, or held under another token. */
  function writeUnderLease(storage, spec) {
    requireStorage(storage);
    checkLeaseSpec(spec, true);
    var leaseKey = resolveLeaseKey(spec);
    var now = resolveNow(spec);
    var existing = inspectLease(storage, { leaseKey: leaseKey, now: now });
    if (existing.state === "read-failed") return leaseReadFailed(existing, leaseKey);
    if (existing.state !== "held" || existing.lease.token !== spec.token)
      return { ok: false, conflict: true, leaseKey: leaseKey,
        reason: existing.state === "corrupt" ? "lease-corrupt"
          : existing.state === "expired" && existing.lease.token === spec.token
            ? "lease-expired" : "lease-not-held",
        heldBy: existing.lease ? existing.lease.owner : null,
        expiresAt: existing.lease ? existing.lease.expiresAt : null };
    var result = compareAndSwap(storage, spec);
    result.leaseKey = leaseKey;
    result.leaseExpiresAt = existing.lease.expiresAt;
    /* Fresh time, not the pre-write instant: a lease that expired
       (or was taken over) during the write must not read as held.
       A numeric spec.now is a caller-frozen instant and stays so;
       a clock function / Date.now() is re-read here. A post-write
       read/clock failure leaves leaseStillHeld null (unknown). */
    try {
      var after = inspectLease(storage,
        { leaseKey: leaseKey, now: resolveNow(spec) });
      if (after.state === "read-failed") {
        result.leaseStillHeld = null;
        result.leaseReadError = after.error;
      } else {
        result.leaseStillHeld = after.state === "held" &&
          after.lease.token === spec.token;
      }
    } catch (e) {
      result.leaseStillHeld = null;
      result.leaseReadError = e.message;
    }
    return result;
  }
  /* Run work() while holding the cooperative writer lease for a
     store key (Step 1 recon-C: ported property of the remote
     storage-lease.js withLease, on this module's stronger lease
     semantics — token identity, corrupt lease fails closed and
     is never overwritten, read-back-confirmed acquire/release).
     The lease serialises cooperating writers around the caller's
     revision check + CAS + read-back; it does not make that
     sequence atomic (see header). Acquisition failure returns
     the acquire result unwritten (work never runs). The lease
     is released even when work throws; the throw then propagates
     with leaseReleased attached. A release failure is reported
     in the result, never hidden: the lease then blocks other
     writers until it expires (ttlMs, default 5000) or is taken
     over after expiry. Lease keys ("<key>.lease") are transient
     coordination state, deliberately absent from KNOWN_STORES /
     backupAllowlist: restoring a stale lease would resurrect a
     dead holder. A corrupt lease therefore blocks that store's
     writers until the owner removes the lease key after
     confirming no tab is mid-write — fail-closed by design. */
  function withWriteLease(storage, spec, work) {
    requireStorage(storage);
    if (typeof work !== "function")
      throw new Error("withWriteLease needs a work function");
    spec = spec || {};
    var acquired = acquireLease(storage, {
      key: spec.key, leaseKey: spec.leaseKey,
      owner: spec.owner,
      ttlMs: spec.ttlMs === undefined ? 5000 : spec.ttlMs,
      now: spec.now });
    if (!acquired.ok) {
      acquired.leaseReleased = false;
      acquired.leaseUnreleased = false;
      acquired.leaseReleaseWarning = false;
      acquired.leaseReleaseUncertain = false;
      acquired.leaseReleaseAttempts = 0;
      return acquired;
    }
    var value, failure = null;
    try {
      value = work({ token: acquired.lease.token,
        owner: acquired.lease.owner, leaseKey: acquired.leaseKey,
        expiresAt: acquired.lease.expiresAt });
    } catch (err) { failure = err; }
    var releaseSpec = {
      leaseKey: acquired.leaseKey, owner: acquired.lease.owner,
      token: acquired.lease.token, now: spec.now };
    var release = releaseLease(storage, releaseSpec);
    var initialReleaseReason = release.reason || null;
    var attempts = 1;
    function releaseState(result) {
      var reason = result && result.reason;
      /* A token mismatch proves our old lease is no longer current,
         although it is still a coordination warning: another owner
         holds the key. This differs from an unreleased lease. */
      if (reason === "lease-held")
        return { released: true, unreleased: false,
          warning: true, uncertain: false };
      /* No record means no writer can be blocked by our lease. */
      if (reason === "already-absent")
        return { released: true, unreleased: false,
          warning: false, uncertain: false };
      if (result && result.ok === true && result.released === true)
        return { released: true, unreleased: false,
          warning: false, uncertain: false };
      var uncertain = !!result && (result.uncertain === true ||
        result.released === null || reason === "read-failed" ||
        reason === "lease-corrupt");
      return { released: false, unreleased: true,
        warning: true, uncertain: uncertain };
    }
    var state = releaseState(release);
    if (state.unreleased && release.reason === "write-failed") {
      /* Retry only explicit write-failed. Token mismatch, corrupt,
         unsupported, and uncertain reads are terminal: retrying those
         could target a successor or hide an unknown lease state. */
      var retry = releaseLease(storage, releaseSpec);
      attempts++;
      release = retry;
      state = releaseState(release);
    }
    var released = state.released;
    var unreleased = state.unreleased;
    var releaseWarning = state.warning;
    var uncertain = state.uncertain;
    if (failure) {
      if (failure && typeof failure === "object") {
        failure.leaseReleased = released;
        failure.leaseUnreleased = unreleased;
        failure.leaseReleaseWarning = releaseWarning;
        failure.leaseReleaseUncertain = uncertain;
        failure.leaseReleaseAttempts = attempts;
        failure.leaseReleaseInitialReason = initialReleaseReason;
        failure.leaseReleaseOutcome = release.reason || null;
        failure.leaseRelease = release;
        failure.leaseKey = acquired.leaseKey;
      }
      throw failure;
    }
    return { ok: true, conflict: false, value: value,
      leaseKey: acquired.leaseKey, leaseReleased: released,
      leaseUnreleased: unreleased,
      leaseReleaseWarning: releaseWarning,
      leaseReleaseUncertain: uncertain,
      leaseReleaseAttempts: attempts,
      leaseReleaseInitialReason: initialReleaseReason,
      leaseReleaseOutcome: release.reason || null,
      release: release };
  }
  var api = { VERSION: "atomic-store-v4-2026-12-27", KNOWN_STORES: KNOWN_STORES.slice(),
    CE_ASSESSMENTS_KEY: CE_ASSESSMENTS_KEY, UNKNOWNS_KEY: UNKNOWNS_KEY,
    isCeQuarantineKey: isCeQuarantineKey, ceQuarantineKeys: ceQuarantineKeys,
    isUnknownsQuarantineKey: isUnknownsQuarantineKey,
    unknownsQuarantineKeys: unknownsQuarantineKeys,
    isPredictionQuarantineKey: isPredictionQuarantineKey,
    predictionQuarantineKeys: predictionQuarantineKeys,
    PLATFORM_KEY: PLATFORM_KEY,
    isPlatformQuarantineKey: isPlatformQuarantineKey,
    platformQuarantineKeys: platformQuarantineKeys,
    LEARNING_EXPERIMENT_KEY: LEARNING_EXPERIMENT_KEY,
    isLearningExperimentQuarantineKey: isLearningExperimentQuarantineKey,
    learningExperimentQuarantineKeys: learningExperimentQuarantineKeys,
    THREE_ROLE_KEY: THREE_ROLE_KEY,
    isThreeRoleQuarantineKey: isThreeRoleQuarantineKey,
    threeRoleQuarantineKeys: threeRoleQuarantineKeys,
    NATIVE_STORE_KEY: NATIVE_STORE_KEY,
    isNativeStoreQuarantineKey: isNativeStoreQuarantineKey,
    nativeStoreQuarantineKeys: nativeStoreQuarantineKeys,
    ACI_KEY: ACI_KEY,
    isAciQuarantineKey: isAciQuarantineKey,
    aciQuarantineKeys: aciQuarantineKeys,
    CLR_LEDGER_KEY: CLR_LEDGER_KEY, CLR_PIN_KEY: CLR_PIN_KEY,
    CLR_SENTINEL_KEY: CLR_SENTINEL_KEY,
    isClrQuarantineKey: isClrQuarantineKey,
    clrQuarantineKeys: clrQuarantineKeys,
    isLearningQuarantineKey: isLearningQuarantineKey,
    discoverLearningQuarantineKeys: discoverLearningQuarantineKeys,
    isQuarantineKey: isQuarantineKey,
    backupAllowlist: backupAllowlist, isKnownStoreName: isKnownStoreName,
    MAX_LEASE_TTL_MS: MAX_LEASE_TTL_MS,
    atomicWrite: atomicWrite, collectStores: collectStores,
    valueHash: valueHash, readVersioned: readVersioned,
    compareAndSwap: compareAndSwap, compareAndSwapAll: compareAndSwapAll,
    leaseKeyFor: leaseKeyFor, inspectLease: inspectLease,
    acquireLease: acquireLease, renewLease: renewLease,
    releaseLease: releaseLease, writeUnderLease: writeUnderLease,
    withWriteLease: withWriteLease };
  root.ApexAtomicStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
