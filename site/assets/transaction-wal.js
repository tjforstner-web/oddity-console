/* APEXVOIDX Transaction WAL v1.
   A reusable, storage-adapter-neutral journal primitive. It provides durable,
   checksummed before/after images and read-back verification. It does NOT make
   independent localStorage keys physically atomic; callers must serialize
   writers and keep the WAL authoritative until recovery verifies completion. */
(function (root) {
  "use strict";
  var FORMAT = "apexvoidx-owner-recovery-transaction";
  var MAX_BYTES = 20 * 1024 * 1024;

  function isObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }
  function ownCopy(value) {
    return JSON.parse(JSON.stringify(value));
  }
  function withoutChecksum(value) {
    var copy = {};
    Object.keys(value).forEach(function (key) {
      if (key !== "checksum") copy[key] = value[key];
    });
    return copy;
  }
  function byteLength(value) {
    if (typeof TextEncoder !== "undefined")
      return new TextEncoder().encode(value).length;
    return unescape(encodeURIComponent(value)).length;
  }
  function createJournal(options) {
    options = isObject(options) ? options : {};
    var storage = options.storage;
    var key = options.key;
    var checksum = options.checksum;
    var snapshotHash = options.snapshotHash;
    var validateSnapshot = options.validateSnapshot;
    var maxBytes = Number.isFinite(options.maxBytes) ? options.maxBytes : MAX_BYTES;
    var format = options.format || FORMAT;
    if (!storage || typeof storage.getItem !== "function" ||
        typeof storage.setItem !== "function" ||
        typeof storage.removeItem !== "function" ||
        typeof key !== "string" || !key ||
        typeof checksum !== "function" ||
        typeof snapshotHash !== "function" ||
        typeof validateSnapshot !== "function")
      throw new Error("Transaction WAL requires storage, key, checksum, snapshotHash and validateSnapshot.");

    function validate(raw) {
      var journal;
      try { journal = typeof raw === "string" ? JSON.parse(raw) : raw; }
      catch (error) { throw new Error("transaction WAL is corrupt JSON; participant stores were not changed"); }
      if (!isObject(journal) || journal.format !== format ||
          [1, 2].indexOf(journal.schemaVersion) < 0 ||
          ["prepared", "committed"].indexOf(journal.state) < 0 ||
          typeof journal.transactionId !== "string" || !journal.transactionId ||
          typeof journal.preparedAt !== "string" ||
          !Number.isFinite(Date.parse(journal.preparedAt)) ||
          typeof journal.snapshotHash !== "string" ||
          !/^[a-f0-9]{64}$/.test(journal.snapshotHash) ||
          typeof journal.checksum !== "string" ||
          !/^[a-f0-9]{64}$/.test(journal.checksum))
        throw new Error("transaction WAL envelope is invalid; participant stores were not changed");
      validateSnapshot(journal.snapshot);
      if (snapshotHash(journal.snapshot) !== journal.snapshotHash)
        throw new Error("transaction WAL before-image hash mismatch; participant stores were not changed");
      if (journal.schemaVersion === 2) {
        if (journal.state === "committed") {
          validateSnapshot(journal.afterSnapshot);
          if (typeof journal.afterSnapshotHash !== "string" ||
              !/^[a-f0-9]{64}$/.test(journal.afterSnapshotHash) ||
              snapshotHash(journal.afterSnapshot) !== journal.afterSnapshotHash)
            throw new Error("transaction WAL after-image hash mismatch; participant stores were not changed");
        } else if (journal.afterSnapshot !== undefined ||
                   journal.afterSnapshotHash !== undefined) {
          throw new Error("prepared transaction WAL must not contain committed after-images");
        }
      }
      if (checksum(withoutChecksum(journal)) !== journal.checksum)
        throw new Error("transaction WAL checksum mismatch; participant stores were not changed");
      if (journal.state === "committed" &&
          (typeof journal.committedAt !== "string" ||
           !Number.isFinite(Date.parse(journal.committedAt))))
        throw new Error("committed transaction WAL has no valid commit timestamp");
      return journal;
    }

    function write(journal) {
      var copy = ownCopy(journal);
      delete copy.checksum;
      copy.checksum = checksum(copy);
      var serialized = JSON.stringify(copy);
      if (byteLength(serialized) > maxBytes)
        throw new Error("transaction WAL exceeds its configured size limit; transaction was not started");
      storage.setItem(key, serialized);
      if (storage.getItem(key) !== serialized)
        throw new Error("transaction WAL write/read-back verification failed");
      return validate(serialized);
    }

    function createPrepared(snapshot, transactionId) {
      var copy = ownCopy(snapshot);
      var digest = snapshotHash(copy);
      return {
        format:format,
        schemaVersion:2,
        transactionId:transactionId || ("wal-" + Date.now() + "-" + digest.slice(0, 16)),
        state:"prepared",
        preparedAt:new Date().toISOString(),
        snapshotHash:digest,
        snapshot:copy
      };
    }

    function prepare(snapshot, transactionId) {
      return write(createPrepared(snapshot, transactionId));
    }

    function commit(journal, afterSnapshot) {
      var next = ownCopy(journal);
      if (next.state !== "prepared")
        throw new Error("only a prepared transaction WAL can be committed");
      next.afterSnapshot = ownCopy(afterSnapshot);
      next.afterSnapshotHash = snapshotHash(next.afterSnapshot);
      next.state = "committed";
      next.committedAt = new Date().toISOString();
      return write(next);
    }

    function read() {
      var raw = storage.getItem(key);
      return raw === null || raw === undefined ? null : validate(raw);
    }

    function clear() {
      storage.removeItem(key);
      if (storage.getItem(key) !== null)
        throw new Error("transaction WAL removal did not verify");
      return true;
    }

    return Object.freeze({
      key:key,
      createPrepared:createPrepared,
      prepare:prepare,
      commit:commit,
      write:write,
      read:read,
      validate:validate,
      clear:clear
    });
  }

  var api = Object.freeze({createJournal:createJournal,FORMAT:FORMAT,MAX_BYTES:MAX_BYTES});
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ApexVoidXTransactionWAL = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
