/* ApexVoidX Design A writer election.
 * One exclusive origin-wide writer lock is held for the lifetime of the writer tab.
 * Store adapters must receive this shared election instance explicitly.
 */
(function (root) {
  "use strict";
  var LOCK_NAME = "avx:writer";
  var CHANGE_KEY = "avx:writer:changed";
  var READ_ONLY_MESSAGE = "This tab is read-only. Another tab is the active writer.";
  function error(name, message) {
    var e = new Error(message); e.name = name; return e;
  }

  /* Browser-local mutation interposition: every localStorage writer, including
     legacy synchronous modules, passes through the elected writer check.
     sessionStorage is deliberately excluded because it is tab-local. */
  var fencedStorageTargets = new WeakMap();
  var fencedStoragePrototypes = new WeakSet();
  function installLocalStorageFence(storage, StorageCtor, checker) {
    if (!storage || !StorageCtor || !StorageCtor.prototype)
      return { installed:false, applicable:false };
    var prototype = StorageCtor.prototype;
    if (Object.getPrototypeOf(storage) !== prototype)
      return { installed:false, applicable:false };
    fencedStorageTargets.set(storage, checker);
    if (fencedStoragePrototypes.has(prototype))
      return { installed:true, applicable:true };
    var methods = ["setItem", "removeItem", "clear"];
    var originals = {};
    var patched = [];
    try {
      methods.forEach(function (method) {
        var original = prototype[method];
        if (typeof original !== "function")
          throw new Error("Storage." + method + " is unavailable");
        originals[method] = Object.getOwnPropertyDescriptor(prototype, method);
        var wrapped = function () {
          var guard = fencedStorageTargets.get(this);
          if (guard) guard(method, arguments.length ? String(arguments[0]) : null,
            arguments.length > 1 ? arguments[1] : undefined);
          return original.apply(this, arguments);
        };
        Object.defineProperty(prototype, method, {
          configurable:true, enumerable:originals[method] ? originals[method].enumerable : false,
          writable:true, value:wrapped
        });
        patched.push(method);
      });
      fencedStoragePrototypes.add(prototype);
      return { installed:true, applicable:true };
    } catch (patchError) {
      patched.reverse().forEach(function (method) {
        try {
          if (originals[method])
            Object.defineProperty(prototype, method, originals[method]);
          else delete prototype[method];
        } catch (_) {}
      });
      /* Some host objects prevent prototype mutation but still permit an
         own-method shadow on localStorage itself. Prefer that narrow fallback
         over silently leaving a canonical write path unguarded. */
      var instanceOriginals = {}, instancePatched = [], instanceErrorText = null;
      try {
        methods.forEach(function (method) {
          var original = storage[method];
          if (typeof original !== "function")
            throw new Error("localStorage." + method + " is unavailable");
          instanceOriginals[method] = Object.getOwnPropertyDescriptor(storage, method);
          Object.defineProperty(storage, method, {
            configurable:true, enumerable:instanceOriginals[method]
              ? instanceOriginals[method].enumerable : false,
            writable:true,
            value:function () {
              checker(method, arguments.length ? String(arguments[0]) : null,
                arguments.length > 1 ? arguments[1] : undefined);
              return original.apply(storage, arguments);
            }
          });
          instancePatched.push(method);
        });
        fencedStorageTargets.set(storage, function (method, key) {
          if (method === "setItem" && key === CHANGE_KEY) return;
          if (method === "clear")
            throw error("StorageClearForbiddenError",
              "localStorage.clear() is disabled; named store deletion is not permitted.");
          checker(method, key);
        });
        return { installed:true, applicable:true, mode:"instance-fallback" };
      } catch (instanceError) {
        instanceErrorText = String(instanceError && instanceError.message || instanceError);
        instancePatched.reverse().forEach(function (method) {
          try {
            if (instanceOriginals[method])
              Object.defineProperty(storage, method, instanceOriginals[method]);
            else delete storage[method];
          } catch (_) {}
        });
      }
      fencedStorageTargets.delete(storage);
      return { installed:false, applicable:true,
        reason:String(instanceErrorText ||
          patchError && patchError.message || patchError) };
    }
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
    var reloadTimer = null;
    var reloadingForFreshState = false;
    var reloadRequiredAfterRecovery = false;
    var attempting = false;
    var channel = null;
    var listeners = new Set();
    var activeOperations = 0;
    var recoveryTransactionDepth = 0;
    var recoveryWritePermitDepth = 0;
    var recoveryWriteObserver = null;
    var recoveryStorage = null;
    var recoveryStorageUnavailable = false;
    var RECOVERY_TRANSACTION_KEY = "apexvoidx-owner-recovery-transaction-v1";
    try {
      recoveryStorage = Object.prototype.hasOwnProperty.call(options, "storage")
        ? options.storage : (win && win.localStorage);
    } catch (_) {
      recoveryStorageUnavailable = true;
    }
    var storageListener = null;
    var visibilityListener = null;
    var focusListener = null;

    function snapshot() {
      return { state: state, writable: state === "writer",
        supported: !!(locks && typeof locks.request === "function"),
        message: state === "reader" ? READ_ONLY_MESSAGE :
          state === "refreshing" ? "Writer ownership changed. This tab is reloading to refresh browser-local state before writes are enabled." :
          state === "unsupported" ? "This browser cannot safely elect a writer. Canonical writes are disabled." :
          state === "pending" ? "Writer election is pending. Canonical writes are disabled." : "" };
    }
    function emit(next) {
      var previous = state;
      if (previous === "reader" && next === "writer" &&
          win && win.location && typeof win.location.reload === "function") {
        /* A reader tab may hold stale in-memory component state. Keep the
           lifetime lock, remain non-writable, then reload before promotion. */
        state = "refreshing";
        reloadingForFreshState = true;
      } else {
        state = next;
      }
      var value = snapshot();
      listeners.forEach(function (fn) { try { fn(value); } catch (_) {} });
      if (win && typeof win.dispatchEvent === "function" && typeof win.CustomEvent === "function")
        win.dispatchEvent(new win.CustomEvent("avx:writer-state", { detail: value }));
      if (reloadingForFreshState && reloadTimer === null) {
        var reload = function () {
          reloadTimer = null;
          if (!stopped && win && win.location && typeof win.location.reload === "function")
            win.location.reload();
        };
        reloadTimer = win && typeof win.setTimeout === "function"
          ? win.setTimeout(reload, 0) : setTimeout(reload, 0);
      }
    }
    function notify() {
      try {
        if (channel) channel.postMessage({ type: "state-changed", at: Date.now() });
        else if (win && win.localStorage)
          win.localStorage.setItem(CHANGE_KEY, String(Date.now()) + ":" + Math.random());
      } catch (_) {}
    }
    function scheduleRetry() {
      if (stopped || reloadingForFreshState || reloadRequiredAfterRecovery ||
          retryTimer !== null || state === "writer") return;
      retryTimer = setTimeout(function () {
        retryTimer = null; acquire();
      }, retryMs);
    }
    function acquire() {
      if (stopped || reloadingForFreshState || reloadRequiredAfterRecovery ||
          attempting || state === "writer") return;
      if (storageFenceFailure) {
        emit("unsupported");
        return;
      }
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
        if (!stopped && !reloadingForFreshState && state !== "writer") scheduleRetry();
      });
    }
    function onSignal() {
      if (state !== "writer" && !reloadingForFreshState &&
          !reloadRequiredAfterRecovery) scheduleRetry();
    }
    function start() {
      if (state !== "stopped") return snapshot();
      stopped = false;
      if (reloadRequiredAfterRecovery) {
        emit("refreshing");
        return snapshot();
      }
      emit("pending");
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
    function releaseHoldWhenIdle() {
      if (stopped && activeOperations === 0 && releaseHold) releaseHold();
    }
    function stop() {
      stopped = true;
      if (retryTimer !== null) clearTimeout(retryTimer);
      if (reloadTimer !== null) {
        if (win && typeof win.clearTimeout === "function") win.clearTimeout(reloadTimer);
        else clearTimeout(reloadTimer);
      }
      retryTimer = null;
      reloadTimer = null;
      reloadingForFreshState = false;
      releaseHoldWhenIdle();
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
    function isReady(value) {
      return value.state === "writer" || value.state === "reader" ||
        value.state === "unsupported" || value.state === "refreshing";
    }
    function whenReady() {
      var current = snapshot();
      if (isReady(current)) return Promise.resolve(current);
      return new Promise(function (resolve) {
        var unsubscribe = null;
        var settled = false;
        function check(value) {
          if (settled || !isReady(value)) return;
          settled = true;
          if (unsubscribe) unsubscribe();
          resolve(value);
        }
        unsubscribe = subscribe(check);
        check(snapshot());
      });
    }
    function startAndWait() {
      start();
      return whenReady();
    }
    function subscribe(fn) {
      if (typeof fn !== "function") throw new TypeError("listener must be a function");
      listeners.add(fn); fn(snapshot());
      return function () { listeners.delete(fn); };
    }
    function assertWritable() {
      if (reloadRequiredAfterRecovery || state === "refreshing")
        throw error("WriterRefreshRequiredError",
          "this tab must reload to refresh all browser-local state before writes are enabled");
      if (state === "unsupported" || state === "pending" || state === "stopped")
        throw error("WriterUnavailableError",
          state === "pending" ? "writer election has not completed; canonical writes are disabled" :
          state === "stopped" ? "writer election is stopped; canonical writes are disabled" :
          snapshot().message);
      if (state !== "writer")
        throw error("ReadOnlyWriterError", READ_ONLY_MESSAGE);
      return true;
    }
    function assertNoInterruptedRecoveryTransaction() {
      if (recoveryTransactionDepth > 0) {
        if (recoveryWritePermitDepth < 1)
          throw error("RecoveryWriteScopeRequiredError",
            "writes during owner recovery require an explicit synchronous permit from the active recovery scope");
        return true;
      }
      if (recoveryStorageUnavailable)
        throw error("RecoveryTransactionUnavailableError",
          "owner recovery transaction storage cannot be accessed; canonical writes are disabled");
      if (!recoveryStorage || typeof recoveryStorage.getItem !== "function") return true;
      var raw;
      try { raw = recoveryStorage.getItem(RECOVERY_TRANSACTION_KEY); }
      catch (e) {
        throw error("RecoveryTransactionUnavailableError",
          "owner recovery transaction state cannot be inspected; canonical writes are disabled");
      }
      if (raw !== null && raw !== undefined)
        throw error("RecoveryTransactionPendingError",
          "an interrupted owner recovery transaction is present; canonical writes are blocked until writer-authorized recovery completes");
      return true;
    }
    function assertCanMutate() {
      assertWritable();
      assertNoInterruptedRecoveryTransaction();
      return true;
    }
    function runWriterOperation(callback, recoveryOperation) {
      if (typeof callback !== "function") return Promise.reject(new TypeError("writer operation requires a callback"));
      try {
        if (recoveryOperation) {
          assertWritable();
          if (recoveryTransactionDepth > 0)
            throw error("RecoveryTransactionAlreadyActiveError",
              "another owner recovery transaction already holds the recovery scope");
        } else assertCanMutate();
      } catch (e) { return Promise.reject(e); }
      return Promise.resolve().then(function () {
        if (recoveryOperation) {
          assertWritable();
          if (recoveryTransactionDepth > 0)
            throw error("RecoveryTransactionAlreadyActiveError",
              "another owner recovery transaction already holds the recovery scope");
        } else assertCanMutate();
        activeOperations++;
        var previousObserver = recoveryWriteObserver;
        var reloadWhenRecoveryCompletes = false;
        if (recoveryOperation) recoveryTransactionDepth++;
        var scopeToken = { active:recoveryOperation };
        function runRecoveryComponent(callback) {
          if (typeof callback !== "function")
            return Promise.reject(new TypeError("recovery writer scope requires a callback"));
          if (!scopeToken.active || recoveryTransactionDepth < 1)
            return Promise.reject(error("RecoveryScopeUnavailableError",
              "the owner recovery writer scope is no longer active"));
          if (!scopeToken.active || recoveryTransactionDepth < 1)
            return Promise.reject(error("RecoveryScopeUnavailableError",
              "the owner recovery writer scope is no longer active"));
          var result;
          try {
            assertWritable();
            activeOperations++;
            recoveryWritePermitDepth++;
            try {
              result = callback();
              if (result && typeof result.then === "function") {
                /* The async body has already started. Consume its rejection
                   explicitly; the storage fence will reject any post-await
                   write after this synchronous permit has been released. */
                Promise.resolve(result).catch(function () {});
                throw error("RecoveryScopeAsyncOperationError",
                  "a scoped recovery component callback must perform its storage writes synchronously; async continuations are not permitted");
              }
            } finally {
              recoveryWritePermitDepth--;
              activeOperations--;
              releaseHoldWhenIdle();
            }
            return Promise.resolve(result);
          } catch (e) {
            return Promise.reject(e);
          }
        }
        var recoveryScope = {
          setWriteObserver: function (observer) {
            if (!scopeToken.active || recoveryTransactionDepth < 1)
              throw error("RecoveryScopeUnavailableError",
                "a recovery write policy can only be installed inside its own active elected recovery transaction");
            if (observer !== null && typeof observer !== "function")
              throw new TypeError("recovery write policy must be a function or null");
            recoveryWriteObserver = observer;
          },
          withWriter: function (componentCallback) {
            return runRecoveryComponent(componentCallback);
          },
          requireReloadBeforeWrites: function () {
            if (!scopeToken.active || recoveryTransactionDepth < 1)
              throw error("RecoveryScopeUnavailableError",
                "reload requirement can only be set by its own active recovery transaction");
            reloadWhenRecoveryCompletes = true;
            return true;
          }
        };
        var result;
        try { result = recoveryOperation ? callback(recoveryScope) : callback(); }
        catch (e) {
          if (recoveryOperation) {
            scopeToken.active = false;
            recoveryWriteObserver = previousObserver;
            recoveryTransactionDepth--;
            if (reloadWhenRecoveryCompletes) {
              reloadRequiredAfterRecovery = true;
              emit("refreshing");
            }
          }
          activeOperations--;
          releaseHoldWhenIdle();
          throw e;
        }
        return Promise.resolve(result).finally(function () {
          if (recoveryOperation) {
            scopeToken.active = false;
            recoveryWriteObserver = previousObserver;
            recoveryTransactionDepth--;
            if (reloadWhenRecoveryCompletes) {
              reloadRequiredAfterRecovery = true;
              emit("refreshing");
            }
          }
          activeOperations--;
          releaseHoldWhenIdle();
        });
      });
    }
    function withWriter(callback) {
      return runWriterOperation(callback, false);
    }
    function withRecoveryTransaction(callback) {
      return runWriterOperation(callback, true);
    }

    var storageFence = {installed:false,applicable:!!(win && win.document),
      reason:"browser localStorage fencing was not initialized"};
    var storageFenceSetupFailed = false;
    try {
      var StorageCtor = win && win.Storage
        ? win.Storage : (root && root.Storage);
      storageFence = installLocalStorageFence(recoveryStorage, StorageCtor,
        function (method, key, value) {
          if (method === "setItem" && key === CHANGE_KEY) return;
          if (method === "clear")
            throw error("StorageClearForbiddenError",
              "localStorage.clear() is disabled; named store deletion is not permitted.");
          if (key === RECOVERY_TRANSACTION_KEY) {
            if (recoveryTransactionDepth < 1)
              throw error("RecoveryJournalReservedError",
                "the owner recovery journal is reserved for writer-authorized recovery.");
            assertWritable();
            if (recoveryWritePermitDepth < 1)
              throw error("RecoveryWriteScopeRequiredError",
                "the owner recovery journal can only be changed inside the explicit synchronous recovery scope");
            return;
          }
          assertCanMutate();
          if (recoveryTransactionDepth > 0) {
            if (recoveryWritePermitDepth < 1)
              throw error("RecoveryWriteScopeRequiredError",
                "a canonical store write during owner recovery requires an explicit recovery-scope permit");
            if (recoveryWriteObserver)
              recoveryWriteObserver(method, key,
                method === "setItem" ? String(value) : null);
          }
        });
    } catch (fenceError) {
      storageFenceSetupFailed = true;
      recoveryStorageUnavailable = true;
      storageFence.reason = String(fenceError && fenceError.message || fenceError);
    }
    var storageFenceFailure = !!(win && win.document &&
      (storageFenceSetupFailed || recoveryStorageUnavailable || !recoveryStorage ||
       typeof recoveryStorage.getItem !== "function" ||
       !storageFence.installed));
    if (storageFenceFailure)
      recoveryStorageUnavailable = true;

    return {
      LOCK_NAME: LOCK_NAME,
      start: start,
      startAndWait: startAndWait,
      whenReady: whenReady,
      stop: stop,
      snapshot: snapshot,
      subscribe: subscribe,
      assertWritable: assertWritable,
      assertCanMutate: assertCanMutate,
      withWriter: withWriter,
      withRecoveryTransaction: withRecoveryTransaction,
      storageFence: function () {
        return { installed:storageFence.installed,
          applicable:storageFence.applicable,
          mode:storageFence.mode || (storageFence.installed ? "prototype" : "unavailable"),
          reason:storageFence.reason || null };
      }
    };
  }
  root.ApexVoidXWriterElection = { LOCK_NAME: LOCK_NAME, createElection: createElection };
  if (root && root.document && !root.ApexVoidXWriterElectionInstance) {
    root.ApexVoidXWriterElectionInstance = createElection({ window: root });
    root.ApexVoidXWriterElectionInstance.start();
  }
  if (typeof module !== "undefined" && module.exports) module.exports = root.ApexVoidXWriterElection;
})(typeof window !== "undefined" ? window : globalThis);
