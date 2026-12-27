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
   here. CAS with an exact expected value is exact; hash-only CAS
   additionally accepts the (small) collision risk of a 64-bit
   non-cryptographic hash. */
(function (root) {
  var KNOWN_STORES = [
    "oddity-intelligence-signals-v1", "oddity-intelligence-vault-v1",
    "oddity-learning-v1", "apexvoidx.aci.v1",
    "apexvoidx-prediction-ledger-v1", "apexvoidx-prediction-resolutions-v1",
    "apexvoidx-unknowns-register-v1", "apexvoidx.native-store.v1",
    "apexvoidx-native-browsing-v2", "apexvoidx.odi.v1",
    "apexvoidx-pel-memory-v1", "apexvoidx-ime-memory-v1",
    "apexvoidx-acs-memory-v1", "apexvoidx-clr-ledger-v1",
    "apexvoidx-clr-pin-v1", "oddity-console-scanner-history-v1",
    "apexvoidx-prediction-ledger-v1.corrupt",
    "apexvoidx-prediction-resolutions-v1.corrupt",
    "apexvoidx-clr-ledger-v1-quarantine", "apexvoidx.aci.v1.corrupt-backup",
    "apexvoidx-native-browsing-v2-lease"
  ];
  function atomicWrite(storage, writes) {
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
      catch (e) { throw new Error("atomic write aborted before any write: " +
        "snapshot read failed for " + w.key + " (" + e.message + ")"); }
      return { key: w.key, raw: raw == null ? null : String(raw) };
    });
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
    keys = keys || KNOWN_STORES;
    var stores = {}, present = [], missing = [], corrupt = [];
    keys.forEach(function (k) {
      var raw = null;
      try { raw = storage.getItem(k); }
      catch (e) { present.push(k); corrupt.push(k + " (read error: " + e.message + ")");
        stores[k] = { __readError: e.message }; return; }
      if (raw == null || raw === "") { missing.push(k); return; }
      present.push(k);
      try { stores[k] = JSON.parse(raw); }
      catch (e) { corrupt.push(k); stores[k] = { __corruptRaw: String(raw) }; }
    });
    return { stores: stores, present: present, missing: missing, corrupt: corrupt,
      coverage: present.length + "/" + keys.length };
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
  function readVersioned(storage, key) {
    requireStorage(storage);
    if (typeof key !== "string" || !key) throw new Error("key required");
    var raw = normRaw(storage.getItem(key));
    return { key: key, value: raw, present: raw !== null, hash: valueHash(raw) };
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
    return hasExpected ? valueHash(spec.expected) : spec.expectedHash;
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
    var expectedHash = checkCasSpec(spec);
    var actual = normRaw(storage.getItem(spec.key));
    if (valueHash(actual) !== expectedHash)
      return casConflict(spec, expectedHash, actual);
    if (Object.prototype.hasOwnProperty.call(spec, "expected") &&
        spec.expected === spec.value)
      return { ok: true, conflict: false, noop: true, key: spec.key,
        previousHash: expectedHash, hash: expectedHash, value: spec.value };
    if (spec.value === null && typeof storage.removeItem !== "function")
      return { ok: false, conflict: false, reason: "delete-unsupported",
        key: spec.key, expectedHash: expectedHash };
    try {
      atomicWrite(storage, [{ key: spec.key, value: spec.value }]);
    } catch (err) {
      var nowRaw = null;
      try { nowRaw = normRaw(storage.getItem(spec.key)); } catch (e) { /* keep null */ }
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
      var expectedHash = checkCasSpec(spec);
      if (seen[spec.key]) throw new Error("duplicate key in CAS write: " + spec.key);
      seen[spec.key] = 1;
      return { spec: spec, expectedHash: expectedHash,
        actual: normRaw(storage.getItem(spec.key)) };
    });
    var conflicts = prepared.filter(function (p) {
      return valueHash(p.actual) !== p.expectedHash;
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
    try {
      atomicWrite(storage, writes);
    } catch (err) {
      var raced = prepared.filter(function (p) {
        var cur = null;
        try { cur = normRaw(storage.getItem(p.spec.key)); } catch (e) { /* keep null */ }
        p.current = cur;
        return cur !== p.actual && cur !== p.spec.value;
      }).map(function (p) {
        return casConflict(p.spec, p.expectedHash, p.current, "concurrent-change");
      });
      return { ok: false, conflict: raced.length > 0,
        reason: raced.length ? "concurrent-change" : "write-failed",
        conflicts: raced, error: err.message };
    }
    var hashes = {};
    specs.forEach(function (s) { hashes[s.key] = valueHash(s.value); });
    return { ok: true, conflict: false,
      keys: specs.map(function (s) { return s.key; }), hashes: hashes };
  }
  /* Cooperative cross-tab lease stored at "<key>.lease" (or an explicit
     leaseKey). Token, not owner label, is the identity. A corrupt lease
     record is never silently overwritten or deleted. */
  var leaseCounter = 0;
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
          typeof lease.expiresAt !== "number" || !isFinite(lease.expiresAt))
        return { state: "corrupt", lease: null, raw: raw };
      return { state: "present", lease: lease };
    } catch (e) { return { state: "corrupt", lease: null, raw: raw }; }
  }
  function inspectLease(storage, spec) {
    requireStorage(storage);
    spec = spec || {};
    var leaseKey = resolveLeaseKey(spec);
    var now = typeof spec.now === "number" ? spec.now : Date.now();
    var parsed = parseLease(normRaw(storage.getItem(leaseKey)));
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
      throw new Error("lease ttlMs must be a positive number");
  }
  function writeLeaseRecord(storage, leaseKey, lease) {
    storage.setItem(leaseKey, JSON.stringify(lease));
    var back = parseLease(normRaw(storage.getItem(leaseKey)));
    return back.state === "present" && back.lease.token === lease.token
      ? null : back;
  }
  function acquireLease(storage, spec) {
    requireStorage(storage);
    checkLeaseSpec(spec, false);
    if (spec.ttlMs === undefined) throw new Error("lease acquire needs ttlMs");
    var leaseKey = resolveLeaseKey(spec);
    var now = typeof spec.now === "number" ? spec.now : Date.now();
    var existing = inspectLease(storage, { leaseKey: leaseKey, now: now });
    if (existing.state === "corrupt")
      return { ok: false, conflict: true, reason: "lease-corrupt", leaseKey: leaseKey };
    if (existing.held && !(spec.token && existing.lease.token === spec.token))
      return { ok: false, conflict: true, reason: "lease-held", leaseKey: leaseKey,
        heldBy: existing.lease.owner, expiresAt: existing.lease.expiresAt };
    var token = spec.token || (spec.owner + ":" + now.toString(36) + ":" +
      (++leaseCounter).toString(36) + ":" +
      Math.floor(Math.random() * 0xffffffff).toString(16));
    var lease = { version: 1, owner: spec.owner, token: token,
      acquiredAt: existing.held ? existing.lease.acquiredAt : now,
      expiresAt: now + spec.ttlMs };
    try {
      var raced = writeLeaseRecord(storage, leaseKey, lease);
      if (raced)
        return { ok: false, conflict: true, reason: "lease-race", leaseKey: leaseKey,
          heldBy: raced.lease ? raced.lease.owner : null,
          expiresAt: raced.lease ? raced.lease.expiresAt : null };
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
    var now = typeof spec.now === "number" ? spec.now : Date.now();
    var existing = inspectLease(storage, { leaseKey: leaseKey, now: now });
    if (existing.state === "corrupt")
      return { ok: false, conflict: true, reason: "lease-corrupt", leaseKey: leaseKey };
    if (existing.state === "absent")
      return { ok: false, conflict: true, reason: "lease-lost", leaseKey: leaseKey };
    if (existing.lease.token !== spec.token)
      return { ok: false, conflict: true, reason: "lease-held", leaseKey: leaseKey,
        heldBy: existing.lease.owner, expiresAt: existing.lease.expiresAt };
    /* Still our record even if expired-but-not-taken-over: renewing is safe. */
    var lease = { version: 1, owner: spec.owner, token: spec.token,
      acquiredAt: existing.lease.acquiredAt, renewedAt: now,
      expiresAt: now + spec.ttlMs };
    try {
      var raced = writeLeaseRecord(storage, leaseKey, lease);
      if (raced)
        return { ok: false, conflict: true, reason: "lease-race", leaseKey: leaseKey,
          heldBy: raced.lease ? raced.lease.owner : null,
          expiresAt: raced.lease ? raced.lease.expiresAt : null };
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
    var now = typeof spec.now === "number" ? spec.now : Date.now();
    var existing = inspectLease(storage, { leaseKey: leaseKey, now: now });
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
    var back = parseLease(normRaw(storage.getItem(leaseKey)));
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
    var now = typeof spec.now === "number" ? spec.now : Date.now();
    var existing = inspectLease(storage, { leaseKey: leaseKey, now: now });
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
    var after = inspectLease(storage, { leaseKey: leaseKey, now: now });
    result.leaseStillHeld = after.state === "held" &&
      after.lease.token === spec.token;
    return result;
  }
  var api = { VERSION: "atomic-store-v2-2026-12-27", KNOWN_STORES: KNOWN_STORES.slice(),
    atomicWrite: atomicWrite, collectStores: collectStores,
    valueHash: valueHash, readVersioned: readVersioned,
    compareAndSwap: compareAndSwap, compareAndSwapAll: compareAndSwapAll,
    leaseKeyFor: leaseKeyFor, inspectLease: inspectLease,
    acquireLease: acquireLease, renewLease: renewLease,
    releaseLease: releaseLease, writeUnderLease: writeUnderLease };
  root.ApexAtomicStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
