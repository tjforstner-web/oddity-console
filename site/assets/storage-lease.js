"use strict";
/* Cooperative short-lived writer lease for browser-local stores.
   This is not an atomic compare-and-swap primitive: localStorage does not
   expose transactions. Stores must also compare their last-read revision
   and verify the exact post-write bytes. Conflicts fail closed. */
(function (root) {
  var VERSION = "storage-lease-v1";
  var DEFAULT_TTL_MS = 5000;
  function makeId() {
    return "lease-" + Date.now().toString(36) + "-" +
      Math.random().toString(36).slice(2, 12);
  }
  function createLease(storage, key, options) {
    options = options || {};
    var now = typeof options.now === "function" ? options.now
      : function () { return Date.now(); };
    var owner = options.ownerId || makeId();
    var ttl = Number.isFinite(options.ttlMs)
      ? Math.max(250, Math.min(30000, options.ttlMs)) : DEFAULT_TTL_MS;

    function withLease(work) {
      if (!storage || typeof storage.getItem !== "function" ||
          typeof storage.setItem !== "function" || typeof work !== "function")
        return { ok: false, reason: "writer lease storage or callback unavailable" };
      var before;
      try { before = storage.getItem(key); }
      catch (error) {
        return { ok: false, reason: "writer lease could not be read: " +
          String(error && error.message || error) };
      }
      if (before !== null && before !== undefined) {
        var prior;
        try { prior = JSON.parse(before); }
        catch (error) {
          return { ok: false, reason: "writer lease is corrupt; refusing to overwrite it" };
        }
        if (!prior || typeof prior.token !== "string" ||
            !Number.isFinite(prior.expiresAt))
          return { ok: false, reason: "writer lease has an invalid schema; refusing to overwrite it" };
        if (prior.expiresAt > now())
          return { ok: false, reason: "another tab holds the writer lease" };
      }
      var token = owner + ":" + now().toString(36) + ":" +
        Math.random().toString(36).slice(2, 10);
      var leaseRaw = JSON.stringify({ version: VERSION, owner: owner,
        token: token, acquiredAt: now(), expiresAt: now() + ttl });
      try {
        storage.setItem(key, leaseRaw);
        if (storage.getItem(key) !== leaseRaw)
          return { ok: false, reason: "writer lease could not be confirmed" };
      } catch (error) {
        return { ok: false, reason: "writer lease acquisition failed: " +
          String(error && error.message || error) };
      }
      var value, failure = null;
      try { value = work({ token: token, owner: owner }); }
      catch (error) { failure = error; }
      var released = false;
      try {
        var current = storage.getItem(key);
        if (current === leaseRaw) {
          if (typeof storage.removeItem === "function") {
            storage.removeItem(key);
            released = storage.getItem(key) === null ||
              storage.getItem(key) === undefined;
          } else {
            var expired = JSON.stringify({ version: VERSION, owner: owner,
              token: token, acquiredAt: now(), expiresAt: now() - 1 });
            storage.setItem(key, expired);
            released = storage.getItem(key) === expired;
          }
        }
      } catch (error) { released = false; }
      if (failure) return { ok: false,
        reason: String(failure && failure.message || failure),
        leaseReleased: released };
      return { ok: true, value: value, leaseReleased: released };
    }
    return { key: key, ownerId: owner, withLease: withLease };
  }
  var api = { VERSION: VERSION, createLease: createLease };
  root.ApexStorageLease = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
