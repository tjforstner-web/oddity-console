const test = require('node:test'), assert = require('node:assert'), path = require('node:path');
const atomic = require(path.join(__dirname, '..', 'site/assets/atomic-store.js'));

/* Two "tabs": distinct storage facades over one shared backing map,
   mirroring two browser tabs sharing one origin's localStorage. */
function twoTabs() {
  const mem = Object.create(null);
  const tab = () => ({
    mem,
    getItem: k => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); },
    removeItem: k => { delete mem[k]; },
  });
  return { mem, tabA: tab(), tabB: tab() };
}
const KEY = 'apexvoidx-prediction-ledger-v1';

test('CAS two-writer: stale writer refused, rival value never clobbered', () => {
  const { mem, tabA, tabB } = twoTabs();
  mem[KEY] = 'v1';
  const readA = atomic.readVersioned(tabA, KEY);
  const readB = atomic.readVersioned(tabB, KEY);
  assert.equal(readA.value, 'v1');
  assert.equal(readA.hash, readB.hash);

  const a = atomic.compareAndSwap(tabA, { key: KEY, expected: readA.value, value: 'v2-by-A' });
  assert.equal(a.ok, true);
  assert.equal(mem[KEY], 'v2-by-A');

  const b = atomic.compareAndSwap(tabB, { key: KEY, expected: readB.value, value: 'v2-by-B' });
  assert.equal(b.ok, false);
  assert.equal(b.conflict, true);
  assert.equal(b.reason, 'stale-expected');
  assert.equal(b.actualValue, 'v2-by-A');
  assert.equal(mem[KEY], 'v2-by-A', 'no silent clobber');

  // B re-reads, merges, retries against the fresh expectation: succeeds.
  const retry = atomic.compareAndSwap(tabB,
    { key: KEY, expected: b.actualValue, value: 'v3-merged' });
  assert.equal(retry.ok, true);
  assert.equal(mem[KEY], 'v3-merged');
});

test('CAS hash-only, create-only, delete, noop, and spec validation', () => {
  const { mem, tabA, tabB } = twoTabs();
  // create-only: expected null means absent
  assert.equal(atomic.compareAndSwap(tabA, { key: KEY, expected: null, value: 'v1' }).ok, true);
  const secondCreate = atomic.compareAndSwap(tabB, { key: KEY, expected: null, value: 'other' });
  assert.equal(secondCreate.conflict, true);
  assert.equal(mem[KEY], 'v1');

  const h = atomic.valueHash('v1');
  assert.equal(atomic.compareAndSwap(tabA, { key: KEY, expectedHash: h, value: 'v2' }).ok, true);
  const staleHash = atomic.compareAndSwap(tabB, { key: KEY, expectedHash: h, value: 'vX' });
  assert.equal(staleHash.conflict, true);
  assert.equal(staleHash.actualHash, atomic.valueHash('v2'));
  assert.equal(mem[KEY], 'v2');

  // absent and empty-string are distinct states
  assert.notEqual(atomic.valueHash(null), atomic.valueHash(''));
  assert.equal(atomic.readVersioned(tabA, 'missing').present, false);
  assert.equal(atomic.readVersioned(tabA, 'missing').hash, 'absent');

  // noop: expectation matches and value unchanged -> ok, nothing written
  const noop = atomic.compareAndSwap(tabA, { key: KEY, expected: 'v2', value: 'v2' });
  assert.deepEqual([noop.ok, noop.noop], [true, true]);

  // delete only against the exact expectation
  assert.equal(atomic.compareAndSwap(tabB, { key: KEY, expected: 'v1', value: null }).conflict, true);
  assert.equal(mem[KEY], 'v2');
  assert.equal(atomic.compareAndSwap(tabA, { key: KEY, expected: 'v2', value: null }).ok, true);
  assert.equal(KEY in mem, false);

  assert.throws(() => atomic.compareAndSwap(tabA, { key: KEY, value: 'x' }), /expected/);
  assert.throws(() => atomic.compareAndSwap(tabA,
    { key: KEY, expected: 'a', expectedHash: atomic.valueHash('b'), value: 'x' }), /disagree/);
  assert.throws(() => atomic.compareAndSwap(tabA,
    { key: KEY, expected: 'a', value: 42 }), /string or null/);
});

test('CAS multi-key: one stale key refuses the whole batch, nothing written', () => {
  const { mem, tabA, tabB } = twoTabs();
  mem.k1 = 'a1'; mem.k2 = 'b1';
  tabB.setItem('k2', 'b2-by-B'); // rival tab moves k2 after A read both
  const refused = atomic.compareAndSwapAll(tabA, [
    { key: 'k1', expected: 'a1', value: 'a2' },
    { key: 'k2', expected: 'b1', value: 'b2-by-A' },
  ]);
  assert.equal(refused.ok, false);
  assert.equal(refused.conflict, true);
  assert.equal(refused.conflicts.length, 1);
  assert.equal(refused.conflicts[0].key, 'k2');
  assert.equal(mem.k1, 'a1', 'batch refused before any write');
  assert.equal(mem.k2, 'b2-by-B');

  const ok = atomic.compareAndSwapAll(tabA, [
    { key: 'k1', expected: 'a1', value: 'a2' },
    { key: 'k2', expected: 'b2-by-B', value: 'b3' },
  ]);
  assert.equal(ok.ok, true);
  assert.deepEqual([mem.k1, mem.k2], ['a2', 'b3']);
  assert.throws(() => atomic.compareAndSwapAll(tabA, [
    { key: 'k1', expected: 'a2', value: 'x' },
    { key: 'k1', expected: 'a2', value: 'y' },
  ]), /duplicate/);
});

test('CAS race caught by read-back: rival landing mid-write is preserved', () => {
  const { mem, tabA } = twoTabs();
  mem[KEY] = 'v1';
  // Simulate the rival tab's write landing after our setItem but before
  // our read-back: the stored value becomes the rival's, not ours.
  let armed = true;
  const racy = {
    getItem: tabA.getItem, removeItem: tabA.removeItem,
    setItem: (k, v) => {
      if (armed && k === KEY) { armed = false; mem[k] = 'rival'; return; }
      mem[k] = String(v);
    },
  };
  const r = atomic.compareAndSwap(racy, { key: KEY, expected: 'v1', value: 'mine' });
  assert.equal(r.ok, false);
  assert.equal(r.conflict, true);
  assert.equal(r.reason, 'concurrent-change');
  assert.equal(r.actualValue, 'rival');
  assert.equal(mem[KEY], 'rival', 'rollback must not clobber the rival write');
});

test('lease lifecycle: acquire blocks rival, renew/release are token-bound', () => {
  const { mem, tabA, tabB } = twoTabs();
  const t0 = 1_000_000;
  const a = atomic.acquireLease(tabA, { key: KEY, owner: 'tab-A', ttlMs: 5000, now: t0 });
  assert.equal(a.ok, true);
  assert.equal(a.leaseKey, KEY + '.lease');
  assert.equal(a.lease.expiresAt, t0 + 5000);
  assert.ok(a.lease.token);

  const b = atomic.acquireLease(tabB, { key: KEY, owner: 'tab-B', ttlMs: 5000, now: t0 + 1 });
  assert.deepEqual([b.ok, b.conflict, b.reason, b.heldBy], [false, true, 'lease-held', 'tab-A']);

  // wrong token cannot renew or release, and the lease survives both attempts
  assert.equal(atomic.renewLease(tabB,
    { key: KEY, owner: 'tab-B', token: 'forged', ttlMs: 5000, now: t0 + 2 }).conflict, true);
  assert.equal(atomic.releaseLease(tabB,
    { key: KEY, owner: 'tab-B', token: 'forged', now: t0 + 2 }).conflict, true);
  assert.equal(atomic.inspectLease(tabB, { key: KEY, now: t0 + 2 }).held, true);

  const renewed = atomic.renewLease(tabA,
    { key: KEY, owner: 'tab-A', token: a.lease.token, ttlMs: 5000, now: t0 + 4000 });
  assert.equal(renewed.ok, true);
  assert.equal(renewed.lease.expiresAt, t0 + 9000);
  assert.equal(renewed.lease.acquiredAt, t0);

  assert.equal(atomic.releaseLease(tabA,
    { key: KEY, owner: 'tab-A', token: a.lease.token, now: t0 + 4500 }).released, true);
  assert.equal(mem[KEY + '.lease'], undefined);
  // idempotent second release; rival can now acquire
  assert.equal(atomic.releaseLease(tabA,
    { key: KEY, owner: 'tab-A', token: a.lease.token, now: t0 + 4501 }).reason, 'already-absent');
  assert.equal(atomic.acquireLease(tabB,
    { key: KEY, owner: 'tab-B', ttlMs: 1000, now: t0 + 4502 }).ok, true);
});

test('lease expiry: takeover only at/after expiry; displaced holder locked out', () => {
  const { tabA, tabB } = twoTabs();
  const t0 = 2_000_000;
  const a = atomic.acquireLease(tabA, { key: KEY, owner: 'tab-A', ttlMs: 1000, now: t0 });
  assert.equal(atomic.acquireLease(tabB,
    { key: KEY, owner: 'tab-B', ttlMs: 1000, now: t0 + 999 }).reason, 'lease-held');
  const b = atomic.acquireLease(tabB, { key: KEY, owner: 'tab-B', ttlMs: 1000, now: t0 + 1000 });
  assert.equal(b.ok, true);
  assert.equal(b.tookOverExpired, true);
  assert.equal(b.previousOwner, 'tab-A');
  // displaced holder can neither renew nor release the new lease
  assert.equal(atomic.renewLease(tabA,
    { key: KEY, owner: 'tab-A', token: a.lease.token, ttlMs: 1000, now: t0 + 1001 }).conflict, true);
  assert.equal(atomic.releaseLease(tabA,
    { key: KEY, owner: 'tab-A', token: a.lease.token, now: t0 + 1001 }).conflict, true);
  const insp = atomic.inspectLease(tabA, { key: KEY, now: t0 + 1001 });
  assert.deepEqual([insp.state, insp.lease.owner], ['held', 'tab-B']);
  // expired but not taken over: the original holder may still renew
  const renewed = atomic.renewLease(tabB,
    { key: KEY, owner: 'tab-B', token: b.lease.token, ttlMs: 1000, now: t0 + 5000 });
  assert.deepEqual([renewed.ok, renewed.wasExpired], [true, true]);
});

test('lease corrupt record is refused, never silently overwritten or deleted', () => {
  const { mem, tabA } = twoTabs();
  mem[KEY + '.lease'] = '{not-json';
  assert.equal(atomic.inspectLease(tabA, { key: KEY }).state, 'corrupt');
  assert.equal(atomic.acquireLease(tabA,
    { key: KEY, owner: 'tab-A', ttlMs: 1000 }).reason, 'lease-corrupt');
  assert.equal(atomic.releaseLease(tabA,
    { key: KEY, owner: 'tab-A', token: 'x' }).reason, 'lease-corrupt');
  assert.equal(mem[KEY + '.lease'], '{not-json');
  assert.throws(() => atomic.acquireLease(tabA, { key: KEY, owner: 'tab-A' }), /ttlMs/);
  assert.throws(() => atomic.acquireLease(tabA,
    { key: KEY, owner: 'tab-A', ttlMs: 0 }), /positive/);
});

test('lease acquisition race caught by read-back reports lease-race', () => {
  const { mem, tabA } = twoTabs();
  // Rival lease record lands after our setItem, before our read-back.
  let armed = true;
  const racy = {
    getItem: tabA.getItem, removeItem: tabA.removeItem,
    setItem: (k, v) => {
      mem[k] = String(v);
      if (armed && k === KEY + '.lease') {
        armed = false;
        mem[k] = JSON.stringify({ version: 1, owner: 'tab-B', token: 'b-token',
          acquiredAt: 0, expiresAt: Date.now() + 60000 });
      }
    },
  };
  const r = atomic.acquireLease(racy, { key: KEY, owner: 'tab-A', ttlMs: 5000 });
  assert.deepEqual([r.ok, r.conflict, r.reason, r.heldBy], [false, true, 'lease-race', 'tab-B']);
});

test('writeUnderLease: valid lease + CAS writes; expired/foreign lease refuses', () => {
  const { mem, tabA, tabB } = twoTabs();
  mem[KEY] = 'v1';
  const t0 = 3_000_000;
  const a = atomic.acquireLease(tabA, { key: KEY, owner: 'tab-A', ttlMs: 1000, now: t0 });

  const foreign = atomic.writeUnderLease(tabB, { key: KEY, owner: 'tab-B', token: 'forged',
    expected: 'v1', value: 'by-B', now: t0 + 1 });
  assert.deepEqual([foreign.ok, foreign.reason], [false, 'lease-not-held']);
  assert.equal(mem[KEY], 'v1');

  const ok = atomic.writeUnderLease(tabA, { key: KEY, owner: 'tab-A', token: a.lease.token,
    expected: 'v1', value: 'v2', now: t0 + 2 });
  assert.equal(ok.ok, true);
  assert.equal(ok.leaseStillHeld, true);
  assert.equal(mem[KEY], 'v2');

  // stale CAS under a valid lease still refuses, no clobber
  const stale = atomic.writeUnderLease(tabA, { key: KEY, owner: 'tab-A', token: a.lease.token,
    expected: 'v1', value: 'vX', now: t0 + 3 });
  assert.deepEqual([stale.ok, stale.reason], [false, 'stale-expected']);
  assert.equal(mem[KEY], 'v2');

  // expired lease must be renewed before writing, even with a fresh expectation
  const expired = atomic.writeUnderLease(tabA, { key: KEY, owner: 'tab-A', token: a.lease.token,
    expected: 'v2', value: 'v3', now: t0 + 1000 });
  assert.deepEqual([expired.ok, expired.reason], [false, 'lease-expired']);
  assert.equal(mem[KEY], 'v2');
});
