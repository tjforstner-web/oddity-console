/* ApexVoidX Design A writer election.
 * This module owns tab election only. Canonical stores must still route every
 * write through assertWritable/withWriter and must be converted explicitly.
 */
(function (root) {
  "use strict";
  var LOCK_NAME = "avx:writer";
  var CHANGE_KEY = "avx:writer:changed";
  var READ_ONLY_MESSAGE = "This tab is read-only. Another tab is the active writer.";
  function error(name, message) {
    var e = new Error(message); e.name = name; return e;
  }
  function createElection(options) {
    options = options || {};
    var nav = options.navigator || (root && root.navigator);
    var win = options.window || root;
    var locks = Object.prototype.hasOwnProperty.call(options, "locks")
      ? options.locks : (nav && nav.locks);
    var channelFactory = options.BroadcastChannel ||
      (win && win.BroadcastChannel) || null;
    var retryMs = Number.isFinite(options.retryMs) ? Math.max(250, options.retryMs) : 1500;
    var state = "stopped";
    var stopped = false;
    var releaseHold = null;
    var retryTimer = null;
    var attempting = false;
    var channel = null;
    var listeners = new Set();
    var storageListener = null;
    var visibilityListener = null;
    var focusListener = null;

    function snapshot() {
      return { state: state, writable: state === "writer",
        supported: !!(locks && typeof locks.request === "function"),
        message: state === "reader" ? READ_ONLY_MESSAGE :
          state === "unsupported" ? "This browser cannot safely elect a writer. Canonical writes are disabled." : "" };
    }
    function emit(next) {
      state = next;
      var value = snapshot();
      listeners.forEach(function (fn) { try { fn(value); } catch (_) {} });
      if (win && typeof win.dispatchEvent === "function" && typeof win.CustomEvent === "function")
        win.dispatchEvent(new win.CustomEvent("avx:writer-state", { detail: value }));
    }
    function notify() {
      try {
        if (channel) channel.postMessage({ type: "state-changed", at: Date.now() });
        else if (win && win.localStorage)
          win.localStorage.setItem(CHANGE_KEY, String(Date.now()) + ":" + Math.random());
      } catch (_) {}
    }
    function scheduleRetry() {
      if (stopped || retryTimer !== null || state === "writer") return;
      retryTimer = setTimeout(function () {
        retryTimer = null; acquire();
      }, retryMs);
    }
    function acquire() {
      if (stopped || attempting || state === "writer") return;
      if (!locks || typeof locks.request !== "function") {
        emit("unsupported"); return;
      }
      attempting = true;
      var hold = new Promise(function (resolve) { releaseHold = resolve; });
      Promise.resolve().then(function () {
        return locks.request(LOCK_NAME, { mode: "exclusive", ifAvailable: true }, function (lock) {
          if (!lock || stopped) { emit("reader"); return false; }
          emit("writer");
          notify();
          return hold;
        });
      }).catch(function () {
        if (!stopped) emit("unsupported");
      }).finally(function () {
        attempting = false;
        releaseHold = null;
        if (!stopped && state !== "writer") scheduleRetry();
      });
    }
    function onSignal() {
      if (state !== "writer") scheduleRetry();
    }
    function start() {
      if (state !== "stopped") return snapshot();
      stopped = false;
      if (!locks || typeof locks.request !== "function") {
        emit("unsupported"); return snapshot();
      }
      if (channelFactory) {
        try {
          channel = new channelFactory("avx:writer");
          channel.onmessage = onSignal;
        } catch (_) { channel = null; }
      }
      if (!channel && win && win.addEventListener) {
        storageListener = function (event) { if (event && event.key === CHANGE_KEY) onSignal(); };
        win.addEventListener("storage", storageListener);
      }
      if (win && win.addEventListener) {
        visibilityListener = function () { if (!win.document || win.document.visibilityState === "visible") onSignal(); };
        focusListener = onSignal;
        win.addEventListener("visibilitychange", visibilityListener);
        win.addEventListener("focus", focusListener);
      }
      acquire();
      return snapshot();
    }
    function stop() {
      stopped = true;
      if (retryTimer !== null) clearTimeout(retryTimer);
      retryTimer = null;
      if (releaseHold) releaseHold();
      if (channel) { try { channel.close(); } catch (_) {} }
      channel = null;
      if (win && win.removeEventListener) {
        if (storageListener) win.removeEventListener("storage", storageListener);
        if (visibilityListener) win.removeEventListener("visibilitychange", visibilityListener);
        if (focusListener) win.removeEventListener("focus", focusListener);
      }
      storageListener = visibilityListener = focusListener = null;
      emit("stopped");
    }
    function assertWritable() {
      if (state === "unsupported")
        throw error("WriterUnavailableError", snapshot().message);
      if (state !== "writer")
        throw error("ReadOnlyWriterError", READ_ONLY_MESSAGE);
      return true;
    }
    function withWriter(callback) {
      if (typeof callback !== "function") return Promise.reject(new TypeError("withWriter requires a callback"));
      try { assertWritable(); } catch (e) { return Promise.reject(e); }
      return Promise.resolve().then(function () {
        assertWritable();
        return callback();
      });
    }
    return {
      LOCK_NAME: LOCK_NAME,
      start: start,
      stop: stop,
      snapshot: snapshot,
      subscribe: function (fn) {
        if (typeof fn !== "function") throw new TypeError("listener must be a function");
        listeners.add(fn); fn(snapshot());
        return function () { listeners.delete(fn); };
      },
      assertWritable: assertWritable,
      withWriter: withWriter
    };
  }
  root.ApexVoidXWriterElection = { LOCK_NAME: LOCK_NAME, createElection: createElection };
  if (typeof module !== "undefined" && module.exports) module.exports = root.ApexVoidXWriterElection;
})(typeof window !== "undefined" ? window : globalThis);
