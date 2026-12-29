const test = require('node:test');
const assert = require('node:assert/strict');
const atomic = require('../site/assets/atomic-store.js');
const clr = require('../site/assets/resilience.js');

const KEY = 'f5-test-ledger';

function memoryStorage() {
  const mem = Object.create(null);
  return {
    mem,
    getItem(key) { return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null; },
    setItem(key, value) { mem[key] = String(value); },
    removeItem(key) { delete mem[key]; }
  };
}

test('F5 API: persistent release failure remains explicit after one retry', () => {
  const storage = memoryStorage();
  let releaseAttempts = 0;
  const failing = {
    getItem: storage.getItem.bind(storage),
    setItem: storage.setItem.bind(storage),
    removeItem(key) {
      if (key === KEY + '.lease') {
        releaseAttempts++;
        throw new Error('injected lease removal failure');
      }
      storage.removeItem(key);
    }
  };

  const result = atomic.withWriteLease(failing,
    { key: KEY, owner: 'f5-test', ttlMs: 5000, now: 1000 },
    () => {
      failing.setItem(KEY, 'committed');
      return 'committed';
    });

  assert.equal(result.ok, true, 'the write did commit');
  assert.equal(result.value, 'committed');
  assert.equal(storage.getItem(KEY), 'committed');
  assert.equal(result.leaseReleased, false);
  assert.equal(result.leaseUnreleased, true);
  assert.equal(releaseAttempts, 2, 'release is retried exactly once');
  assert.notEqual(storage.getItem(KEY + '.lease'), null,
    'the failed release leaves the lease present');
});

test('F5 API: one-shot release failure is recovered by the retry', () => {
  const storage = memoryStorage();
  let releaseAttempts = 0;
  const failOnce = {
    getItem: storage.getItem.bind(storage),
    setItem: storage.setItem.bind(storage),
    removeItem(key) {
      if (key === KEY + '.lease' && releaseAttempts++ === 0)
        throw new Error('one-shot lease removal failure');
      storage.removeItem(key);
    }
  };

  const result = atomic.withWriteLease(failOnce,
    { key: KEY, owner: 'f5-test', ttlMs: 5000, now: 2000 },
    () => {
      failOnce.setItem(KEY, 'committed');
      return 'committed';
    });

  assert.equal(result.ok, true);
  assert.equal(result.value, 'committed');
  assert.equal(result.leaseReleased, true);
  assert.equal(result.leaseUnreleased, false);
  assert.equal(releaseAttempts, 2);
  assert.equal(storage.getItem(KEY + '.lease'), null);
});

test('F5 CLR caller: committed and read-back-verified write carries lease warning', () => {
  const storage = memoryStorage();
  const atomicMock = {
    compareAndSwapAll: atomic.compareAndSwapAll,
    withWriteLease(_storage, _spec, work) {
      const value = work();
      return {
        ok: true, conflict: false, value,
        leaseKey: clr.LEDGER_KEY + '.lease',
        leaseReleased: false, leaseUnreleased: true,
        release: { ok: false, released: false, reason: 'write-failed' }
      };
    }
  };
  const store = clr.createLedgerStore(storage, {
    atomicStore: atomicMock,
    now: () => '2026-12-29T00:00:00.000Z'
  });
  const loaded = store.load();
  assert.equal(loaded.loaded, true);
  const captured = store.ledger.capture({
    category: 'bug', title: 'F5 caller test',
    detail: 'exercise lease-release warning propagation',
    component: 'clr-persist', outcome: 'failure'
  });
  assert.equal(captured.ok, true);

  const result = store.persist();
  assert.equal(result.ok, true, 'the committed write remains a successful persist');
  assert.equal(result.leaseUnreleased, true);
  assert.equal(result.leaseReleased, false);
  assert.equal(result.written, true);
  assert.equal(result.readbackVerified, true);
  assert.match(result.leaseWarning, /write committed but writer lease was not released/);
  assert.equal(store.lastPersist.leaseUnreleased, true);
  assert.equal(store.isDirty(), true,
    'the lease warning episode is queued for the next persist');
  assert.notEqual(storage.getItem(clr.LEDGER_KEY), null);
  assert.notEqual(storage.getItem(clr.PIN_KEY), null);
  assert.notEqual(storage.getItem(clr.SENTINEL_KEY), null);
});
