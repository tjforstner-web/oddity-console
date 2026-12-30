/* ApexVoidX origin-wide local-store transaction coordinator.
 * All canonical browser-local writers/readers must route through this API.
 * No localStorage lease or unlocked fallback is provided.
 */
(function (root) {
  "use strict";
  var FORMAT = "apexvoidx-store-write-journal-v1";
  var LOCK_NAME = "avx:store:transaction";
  var JOURNAL_KEY = "apexvoidx.store-write-journal.v1";

  function fail(message, cause) {
    var error = new Error(message);
    if (cause) error.cause = cause;
    return error;
  }
  function createCoordinator(options) {
    options = options || {};
    var storage = options.storage || (root && root.localStorage);
    var locks = Object.prototype.hasOwnProperty.call(options, "locks")
      ? options.locks : (root && root.navigator && root.navigator.locks);
    var AbortSignalApi = options.AbortSignal || (root && root.AbortSignal) ||
      (typeof AbortSignal !== "undefined" ? AbortSignal : null);
    var timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : 10000;
    var journalKey = options.journalKey || JOURNAL_KEY;

    if (!storage || typeof storage.getItem !== "function" ||
        typeof storage.setItem !== "function" ||
        typeof storage.removeItem !== "function")
      throw fail("origin store coordinator requires a complete storage adapter");

    function signal() {
      if (!AbortSignalApi || typeof AbortSignalApi.timeout !== "function")
        throw fail("origin store writes are disabled because AbortSignal.timeout is unavailable");
      return AbortSignalApi.timeout(timeoutMs);
    }
    function request(mode, callback) {
      if (!locks || typeof locks.request !== "function")
        return Promise.reject(fail("canonical store access is disabled because the Web Locks API is unavailable"));
      var abortSignal;
      try { abortSignal = signal(); }
      catch (error) { return Promise.reject(error); }
      return locks.request(LOCK_NAME, { mode: mode, signal: abortSignal }, callback);
    }
    function normalizeRaw(value) {
      return value === undefined ? null : value;
    }
    function applyJournal() {
      var raw = storage.getItem(journalKey);
      if (raw === null || raw === undefined) return { recovered: false, operations: 0 };
      var journal;
      try { journal = JSON.parse(raw); }
      catch (error) { throw fail("store write journal is unreadable; canonical reads and writes are blocked", error); }
      if (!journal || journal.format !== FORMAT || journal.version !== 1 ||
          !Array.isArray(journal.storeNames) || !journal.storeNames.length ||
          journal.storeNames.length > 64 || !Array.isArray(journal.operations) || journal.operations.length > 1000)
        throw fail("store write journal is invalid; canonical reads and writes are blocked");
      journal.operations.forEach(function (operation) {
        if (!operation || typeof operation.storeName !== "string" ||
            journal.storeNames.indexOf(operation.storeName) < 0 || typeof operation.key !== "string" ||
            !(operation.before === null || typeof operation.before === "string") ||
            !(operation.after === null || typeof operation.after === "string"))
          throw fail("store write journal contains an invalid operation; recovery is blocked");
        var current = normalizeRaw(storage.getItem(operation.key));
        if (current !== operation.before && current !== operation.after)
          throw fail("store write journal found a divergent key; refusing to overwrite newer or unrelated bytes: " + operation.key);
        if (current !== operation.after) {
          if (operation.after === null) storage.removeItem(operation.key);
          else storage.setItem(operation.key, operation.after);
        }
        if (normalizeRaw(storage.getItem(operation.key)) !== operation.after)
          throw fail("store write journal replay did not verify: " + operation.key);
      });
      storage.removeItem(journalKey);
      if (normalizeRaw(storage.getItem(journalKey)) !== null)
        throw fail("store write journal cleanup did not verify; recovery remains pending");
      return { recovered: true, operations: journal.operations.length };
    }

    function recover() {
      return request("exclusive", function () { return applyJournal(); });
    }
    function read(storeName, callback) {
      if (typeof storeName !== "string" || !storeName || typeof callback !== "function")
        return Promise.reject(fail("read requires a store name and callback"));
      function readUnderSharedLock() {
        return callback({
          get: function (key) { return storage.getItem(key); }
        });
      }
      // The common no-journal read path takes only a shared lock, so readers
      // can proceed concurrently. If a WAL is present, release shared mode,
      // recover under exclusive mode, then retry the read.
      return request("shared", function () {
        var pending = storage.getItem(journalKey);
        if (pending !== null && pending !== undefined)
          return { coordinatorRecoveryRequired: true };
        return Promise.resolve(readUnderSharedLock()).then(function (value) {
          return { coordinatorReadValue: value };
        });
      }).then(function (result) {
        if (!result || result.coordinatorRecoveryRequired !== true)
          return result && result.coordinatorReadValue;
        return recover().then(function () {
          return request("shared", readUnderSharedLock);
        });
      });
    }
    function transact(storeNames, callback) {
      if (!Array.isArray(storeNames) || !storeNames.length ||
          storeNames.some(function (name) { return typeof name !== "string" || !name; }) ||
          typeof callback !== "function")
        return Promise.reject(fail("transaction requires named stores and a callback"));
      var names = Array.from(new Set(storeNames)).sort();
      return request("exclusive", async function () {
        applyJournal();
        var staged = new Map();
        var tx = {
          get: function (storeName, key) {
            if (names.indexOf(storeName) < 0) throw fail("transaction read used an undeclared store: " + storeName);
            var stagedValue = staged.get(key);
            return stagedValue ? stagedValue.after : storage.getItem(key);
          },
          set: function (storeName, key, value) {
            if (names.indexOf(storeName) < 0) throw fail("transaction write used an undeclared store: " + storeName);
            if (typeof key !== "string" || !key || typeof value !== "string")
              throw fail("transaction set requires a non-empty key and string value");
            var prior = staged.get(key);
            if (prior && prior.storeName !== storeName)
              throw fail("one localStorage key cannot belong to two declared stores: " + key);
            staged.set(key, {
              storeName: storeName,
              key: key,
              before: prior ? prior.before : normalizeRaw(storage.getItem(key)),
              after: value
            });
          },
          remove: function (storeName, key) {
            if (names.indexOf(storeName) < 0) throw fail("transaction removal used an undeclared store: " + storeName);
            if (typeof key !== "string" || !key)
              throw fail("transaction remove requires a non-empty key");
            var prior = staged.get(key);
            if (prior && prior.storeName !== storeName)
              throw fail("one localStorage key cannot belong to two declared stores: " + key);
            staged.set(key, {
              storeName: storeName,
              key: key,
              before: prior ? prior.before : normalizeRaw(storage.getItem(key)),
              after: null
            });
          }
        };
        var value = await callback(tx);
        if (!staged.size) return { value: value, committed: true, recoveryPending: false };
        if (staged.size > 1000)
          throw fail("transaction exceeds the 1000-key journal limit; no target write was attempted");
        var journal = {
          format: FORMAT,
          version: 1,
          storeNames: names,
          createdAt: new Date().toISOString(),
          operations: Array.from(staged.values())
        };
        var journalRaw = JSON.stringify(journal);
        storage.setItem(journalKey, journalRaw);
        if (normalizeRaw(storage.getItem(journalKey)) !== journalRaw)
          throw fail("store write journal did not verify; no target write was attempted");
        // The durable journal is written before any target key. If an operation
        // fails partway, it remains for roll-forward on the next store open.
        applyJournal();
        return { value: value, committed: true, recoveryPending: false };
      });
    }

    return {
      LOCK_NAME: LOCK_NAME,
      JOURNAL_KEY: journalKey,
      read: read,
      transact: transact,
      recover: recover
    };
  }

  var api = { LOCK_NAME: LOCK_NAME, JOURNAL_KEY: JOURNAL_KEY,
    createCoordinator: createCoordinator };
  root.ApexStoreWriteCoordinator = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
