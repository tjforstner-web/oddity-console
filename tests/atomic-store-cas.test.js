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

/* --- Auditor-defect regressions (A5 fix) --- */

test('exact expected compares strings, not hashes (simulated collision)', () => {
  const { mem, tabA } = twoTabs();
  mem[KEY] = 'bbbx'; mem.k2 = 'dddx';
  // Force same-length/same-final-char hashes to collide: a hash-only
  // check would accept 'aaax' as matching the stored 'bbbx'.
  const realImul = Math.imul;
  Math.imul = () => 0;
  try {
    assert.equal(atomic.valueHash('aaax'), atomic.valueHash('bbbx'));
    const single = atomic.compareAndSwap(tabA,
      { key: KEY, expected: 'aaax', value: 'cccx' });
    assert.deepEqual([single.ok, single.conflict, single.actualValue],
      [false, true, 'bbbx']);
    const batch = atomic.compareAndSwapAll(tabA, [
      { key: KEY, expected: 'bbbx', value: 'cccx' },
      { key: 'k2', expected: 'eeex', value: 'fffx' },
    ]);
    assert.equal(batch.ok, false);
    assert.equal(batch.conflicts[0].key, 'k2');
  } finally { Math.imul = realImul; }
  assert.deepEqual([mem[KEY], mem.k2], ['bbbx', 'dddx'], 'nothing clobbered');
});

test('snapshot revalidation: rival landing after the check refuses, unwritten', () => {
  const { mem, tabA } = twoTabs();
  mem[KEY] = 'v1'; mem.k1 = 'a1'; mem.k2 = 'b1';
  let sets = 0;
  // Single CAS: rival lands between the initial check read and the
  // atomic-write snapshot read.
  let keyReads = 0;
  const racySingle = {
    getItem: k => {
      const v = k in mem ? mem[k] : null;
      if (k === KEY && ++keyReads === 1) mem[KEY] = 'rival';
      return v;
    },
    setItem: (k, v) => { sets++; mem[k] = String(v); },
    removeItem: k => { delete mem[k]; },
  };
  const single = atomic.compareAndSwap(racySingle,
    { key: KEY, expected: 'v1', value: 'mine' });
  assert.deepEqual([single.ok, single.conflict, single.reason, single.actualValue],
    [false, true, 'concurrent-change', 'rival']);
  assert.equal(mem[KEY], 'rival');
  assert.equal(sets, 0, 'refused before any write');

  // Batch: rival moves k2 after its initial read; whole batch refused.
  let k2Reads = 0;
  const racyBatch = {
    getItem: k => {
      const v = k in mem ? mem[k] : null;
      if (k === 'k2' && ++k2Reads === 1) mem.k2 = 'b2-by-B';
      return v;
    },
    setItem: (k, v) => { sets++; mem[k] = String(v); },
    removeItem: k => { delete mem[k]; },
  };
  const batch = atomic.compareAndSwapAll(racyBatch, [
    { key: 'k1', expected: 'a1', value: 'a2' },
    { key: 'k2', expected: 'b1', value: 'b2-by-A' },
  ]);
  assert.deepEqual([batch.ok, batch.reason], [false, 'concurrent-change']);
  assert.equal(batch.conflicts[0].key, 'k2');
  assert.deepEqual([mem.k1, mem.k2], ['a1', 'b2-by-B']);
  assert.equal(sets, 0, 'batch refused before any write');
});

test('batch delete without removeItem refuses before any write', () => {
  const { mem, tabA } = twoTabs();
  mem.k1 = 'a1'; mem.k2 = 'b1';
  const noDelete = { getItem: tabA.getItem, setItem: tabA.setItem };
  const refused = atomic.compareAndSwapAll(noDelete, [
    { key: 'k1', expected: 'a1', value: 'a2' },
    { key: 'k2', expected: 'b1', value: null },
  ]);
  assert.deepEqual([refused.ok, refused.conflict, refused.reason, refused.key],
    [false, false, 'delete-unsupported', 'k2']);
  assert.deepEqual([mem.k1, mem.k2], ['a1', 'b1'],
    'nothing written, delete not turned into empty string');
  // A noop delete (already absent) needs no removeItem.
  const ok = atomic.compareAndSwapAll(noDelete, [
    { key: 'k1', expected: 'a1', value: 'a2' },
    { key: 'missing', expected: null, value: null },
  ]);
  assert.equal(ok.ok, true);
  assert.equal(mem.k1, 'a2');
});

test('batch hashes: __proto__ is a real entry on a null-prototype object', () => {
  const { mem, tabA } = twoTabs();
  const r = atomic.compareAndSwapAll(tabA, [
    { key: '__proto__', expected: null, value: 'p1' },
    { key: 'constructor', expected: null, value: 'c1' },
  ]);
  assert.equal(r.ok, true);
  assert.equal(Object.getPrototypeOf(r.hashes), null);
  assert.equal(Object.prototype.hasOwnProperty.call(r.hashes, '__proto__'), true);
  assert.equal(r.hashes['__proto__'], atomic.valueHash('p1'));
  assert.equal(r.hashes.constructor, atomic.valueHash('c1'));
  assert.ok(JSON.stringify(r.hashes).includes('"__proto__"'));
  assert.deepEqual([mem['__proto__'], mem.constructor], ['p1', 'c1']);
});

test('finite now and TTL cap: invalid clocks/ttls throw, nothing written', () => {
  const { mem, tabA } = twoTabs();
  const t0 = 4_000_000;
  for (const badNow of [NaN, Infinity, -Infinity, 'now', () => NaN, () => Infinity]) {
    assert.throws(() => atomic.acquireLease(tabA,
      { key: KEY, owner: 'tab-A', ttlMs: 1000, now: badNow }), /finite/);
    assert.throws(() => atomic.inspectLease(tabA, { key: KEY, now: badNow }), /finite/);
    assert.throws(() => atomic.releaseLease(tabA,
      { key: KEY, owner: 'tab-A', token: 'x', now: badNow }), /finite/);
    assert.throws(() => atomic.writeUnderLease(tabA,
      { key: KEY, owner: 'tab-A', token: 'x', expected: null, value: 'v', now: badNow }),
      /finite/);
  }
  assert.deepEqual(Object.keys(mem), [], 'invalid now wrote no lease');
  assert.throws(() => atomic.acquireLease(tabA,
    { key: KEY, owner: 'tab-A', ttlMs: Infinity, now: t0 }), /positive finite/);
  assert.throws(() => atomic.acquireLease(tabA,
    { key: KEY, owner: 'tab-A', ttlMs: atomic.MAX_LEASE_TTL_MS + 1, now: t0 }), /cap/);
  assert.throws(() => atomic.renewLease(tabA,
    { key: KEY, owner: 'tab-A', token: 'x', ttlMs: Number.MAX_SAFE_INTEGER, now: t0 }),
    /cap/);
  const atCap = atomic.acquireLease(tabA,
    { key: KEY, owner: 'tab-A', ttlMs: atomic.MAX_LEASE_TTL_MS, now: t0 });
  assert.equal(atCap.ok, true);
  assert.equal(atCap.lease.expiresAt, t0 + atomic.MAX_LEASE_TTL_MS);
  assert.ok(isFinite(atCap.lease.expiresAt));
  // A clock function is accepted and read for the current instant.
  assert.equal(atomic.inspectLease(tabA, { key: KEY, now: () => t0 + 1 }).held, true);
});

test('storage read failures are returned, not thrown, and never read as absent', () => {
  const { mem, tabA } = twoTabs();
  mem[KEY] = 'v1'; mem.k1 = 'a1';
  const dead = {
    getItem: () => { throw new Error('read boom'); },
    setItem: () => { throw new Error('must not write'); },
    removeItem: () => { throw new Error('must not delete'); },
  };
  const rv = atomic.readVersioned(dead, KEY);
  assert.deepEqual([rv.ok, rv.present, rv.hash], [false, null, null]);
  assert.match(rv.error, /read boom/);

  const single = atomic.compareAndSwap(dead, { key: KEY, expected: 'v1', value: 'v2' });
  assert.deepEqual([single.ok, single.conflict, single.reason],
    [false, false, 'read-failed']);
  const batch = atomic.compareAndSwapAll(dead, [
    { key: 'k1', expected: 'a1', value: 'a2' },
    { key: KEY, expected: 'v1', value: 'v2' },
  ]);
  assert.deepEqual([batch.ok, batch.reason, batch.key], [false, 'read-failed', 'k1']);

  assert.equal(atomic.inspectLease(dead, { key: KEY }).state, 'read-failed');
  for (const r of [
    atomic.acquireLease(dead, { key: KEY, owner: 'tab-A', ttlMs: 1000 }),
    atomic.renewLease(dead, { key: KEY, owner: 'tab-A', token: 'x', ttlMs: 1000 }),
    atomic.releaseLease(dead, { key: KEY, owner: 'tab-A', token: 'x' }),
    atomic.writeUnderLease(dead,
      { key: KEY, owner: 'tab-A', token: 'x', expected: 'v1', value: 'v2' }),
  ]) assert.deepEqual([r.ok, r.reason], [false, 'read-failed']);
  assert.deepEqual([mem[KEY], mem.k1], ['v1', 'a1'], 'nothing written or deleted');
});

test('post-write read failures return read-failed with uncertainty, not a verdict', () => {
  const { mem, tabA } = twoTabs();
  const t0 = 5_000_000;
  // Acquire: lease write lands, read-back read throws.
  let failReads = false;
  const flaky = {
    getItem: k => { if (failReads) throw new Error('read boom'); return tabA.getItem(k); },
    setItem: (k, v) => { tabA.setItem(k, v); failReads = true; },
    removeItem: tabA.removeItem,
  };
  const acq = atomic.acquireLease(flaky, { key: KEY, owner: 'tab-A', ttlMs: 1000, now: t0 });
  assert.deepEqual([acq.ok, acq.reason, acq.uncertain], [false, 'read-failed', true]);
  assert.ok(acq.lease.token, 'token returned so the caller can release/retry');
  assert.equal(JSON.parse(mem[KEY + '.lease']).token, acq.lease.token);

  // Release: delete lands, verification read throws.
  failReads = false;
  const flakyRelease = {
    getItem: k => { if (failReads) throw new Error('read boom'); return tabA.getItem(k); },
    setItem: tabA.setItem,
    removeItem: k => { tabA.removeItem(k); failReads = true; },
  };
  const rel = atomic.releaseLease(flakyRelease,
    { key: KEY, owner: 'tab-A', token: acq.lease.token, now: t0 + 1 });
  assert.deepEqual([rel.ok, rel.reason, rel.released, rel.uncertain],
    [false, 'read-failed', null, true]);
  assert.equal(mem[KEY + '.lease'], undefined, 'delete did land');

  // CAS: write lands, read-back + rollback + verification reads throw.
  // Must not fabricate a concurrent-change conflict from assumed null.
  mem[KEY] = 'v1';
  let reads = 0;
  const dying = {
    getItem: k => { if (++reads > 2) throw new Error('read boom'); return tabA.getItem(k); },
    setItem: tabA.setItem, removeItem: tabA.removeItem,
  };
  const cas = atomic.compareAndSwap(dying, { key: KEY, expected: 'v1', value: 'v2' });
  assert.deepEqual([cas.ok, cas.conflict, cas.reason, cas.uncertain],
    [false, false, 'read-failed', true]);
  assert.match(cas.writeError, /atomic write failed/);
});

test('batch snapshot revalidation read failure refuses before any write', () => {
  const { mem, tabA } = twoTabs();
  mem.k1 = 'a1'; mem.k2 = 'b1';
  // k2 is a noop spec: its guard re-read (2nd read of k2) throws.
  let k2Reads = 0, sets = 0;
  const flaky = {
    getItem: k => {
      if (k === 'k2' && ++k2Reads > 1) throw new Error('read boom');
      return tabA.getItem(k);
    },
    setItem: (k, v) => { sets++; tabA.setItem(k, v); },
    removeItem: tabA.removeItem,
  };
  const r = atomic.compareAndSwapAll(flaky, [
    { key: 'k1', expected: 'a1', value: 'a2' },
    { key: 'k2', expected: 'b1', value: 'b1' },
  ]);
  assert.deepEqual([r.ok, r.reason, r.uncertain], [false, 'read-failed', false]);
  assert.deepEqual(r.readFailedKeys, ['k2']);
  assert.deepEqual([mem.k1, sets], ['a1', 0], 'nothing written');
});

test('leaseStillHeld uses fresh time: expiry during the write reads as not held', () => {
  const { mem, tabA } = twoTabs();
  mem[KEY] = 'v1';
  const t0 = 6_000_000;
  let clock = t0;
  const a = atomic.acquireLease(tabA,
    { key: KEY, owner: 'tab-A', ttlMs: 1000, now: () => clock });
  assert.equal(a.ok, true);
  // The write itself takes until after expiry (clock advances in setItem).
  const slow = {
    getItem: tabA.getItem, removeItem: tabA.removeItem,
    setItem: (k, v) => { tabA.setItem(k, v); if (k === KEY) clock = t0 + 2000; },
  };
  const r = atomic.writeUnderLease(slow, { key: KEY, owner: 'tab-A',
    token: a.lease.token, expected: 'v1', value: 'v2', now: () => clock });
  assert.equal(r.ok, true, 'write landed');
  assert.equal(r.leaseStillHeld, false, 'not held at fresh post-write time');
  assert.equal(mem[KEY], 'v2');
});

test('leaseStillHeld is null (unknown) when the post-write lease read fails', () => {
  const { mem, tabA } = twoTabs();
  mem[KEY] = 'v1';
  const t0 = 7_000_000;
  const a = atomic.acquireLease(tabA, { key: KEY, owner: 'tab-A', ttlMs: 5000, now: t0 });
  let written = false;
  const flaky = {
    getItem: k => {
      if (written && k === KEY + '.lease') throw new Error('read boom');
      return tabA.getItem(k);
    },
    setItem: (k, v) => { tabA.setItem(k, v); if (k === KEY) written = true; },
    removeItem: tabA.removeItem,
  };
  const r = atomic.writeUnderLease(flaky, { key: KEY, owner: 'tab-A',
    token: a.lease.token, expected: 'v1', value: 'v2', now: t0 + 1 });
  assert.equal(r.ok, true);
  assert.equal(r.leaseStillHeld, null);
  assert.match(r.leaseReadError, /read boom/);
});

test('snapshot read failure returns read-failed, certain nothing was written', () => {
  const { mem, tabA } = twoTabs();
  mem[KEY] = 'v1'; mem.k1 = 'a1';
  // First read of each key (the CAS check) succeeds; the snapshot
  // re-read inside atomicWrite throws.
  const seen = Object.create(null);
  let sets = 0;
  const flaky = {
    getItem: k => {
      if (seen[k]) throw new Error('read boom');
      seen[k] = 1;
      return tabA.getItem(k);
    },
    setItem: (k, v) => { sets++; tabA.setItem(k, v); },
    removeItem: tabA.removeItem,
  };
  const single = atomic.compareAndSwap(flaky, { key: KEY, expected: 'v1', value: 'v2' });
  assert.deepEqual([single.ok, single.reason, single.uncertain],
    [false, 'read-failed', false]);
  const batch = atomic.compareAndSwapAll(flaky, [
    { key: 'k1', expected: 'a1', value: 'a2' },
  ]);
  assert.deepEqual([batch.ok, batch.reason, batch.uncertain, batch.key],
    [false, 'read-failed', false, 'k1']);
  assert.deepEqual([mem[KEY], mem.k1, sets], ['v1', 'a1', 0]);
});

/* F5 — release failure is explicit; bounded retry is token-safe. */
test('F5 API: committed work exposes an unreleased writer lease', () => {
  const { mem, tabA } = twoTabs();
  let workCalls = 0, releaseAttempts = 0;
  const flaky = {
    getItem: tabA.getItem,
    setItem: tabA.setItem,
    removeItem: (k) => {
      if (k === KEY + '.lease') {
        releaseAttempts++;
        throw new Error('lease delete blocked');
      }
      tabA.removeItem(k);
    },
  };
  const result = atomic.withWriteLease(flaky,
    { key: KEY, owner: 'f5-api', ttlMs: 5000, now: 8_000_000 },
    () => { workCalls++; return 'committed'; });
  assert.equal(result.ok, true, 'work result is not reclassified as failed');
  assert.equal(result.value, 'committed');
  assert.equal(workCalls, 1, 'work must not be replayed');
  assert.equal(result.leaseReleased, false);
  assert.equal(result.leaseUnreleased, true);
  assert.equal(result.leaseReleaseUncertain, false);
  assert.equal(result.leaseReleaseAttempts, 2);
  assert.equal(releaseAttempts, 2, 'one initial release plus one retry');
  assert.ok(mem[KEY + '.lease'], 'failed release leaves the lease visible');
});

test('F5 API: transient release failure is retried exactly once', () => {
  const { mem, tabA } = twoTabs();
  let workCalls = 0, releaseAttempts = 0;
  const flaky = {
    getItem: tabA.getItem,
    setItem: tabA.setItem,
    removeItem: (k) => {
      if (k === KEY + '.lease') {
        releaseAttempts++;
        if (releaseAttempts === 1) throw new Error('transient lease delete fault');
      }
      tabA.removeItem(k);
    },
  };
  /* releaseLease maps the first removeItem exception to the explicit
     reason "write-failed"; this is the only retry-eligible outcome. */
  const result = atomic.withWriteLease(flaky,
    { key: KEY, owner: 'f5-retry', ttlMs: 5000, now: 8_100_000 },
    () => { workCalls++; return 'committed'; });
  assert.equal(result.ok, true);
  assert.equal(result.value, 'committed');
  assert.equal(workCalls, 1, 'release retry must not rerun work');
  assert.equal(releaseAttempts, 2);
  assert.equal(result.leaseReleaseInitialReason, 'write-failed');
  assert.equal(result.leaseReleaseOutcome, null);
  assert.equal(result.leaseReleaseAttempts, 2);
  assert.equal(result.leaseReleaseWarning, false);
  assert.equal(result.leaseReleased, true);
  assert.equal(result.leaseUnreleased, false);
  assert.equal(result.leaseReleaseUncertain, false);
  assert.equal(mem[KEY + '.lease'], undefined);
});


test('F5 API: all terminal release outcomes expose exact warning and lease state', () => {
  const t0 = 8_200_000;
  function check(label, storage, work, expected) {
    const result = atomic.withWriteLease(storage,
      { key: KEY, owner: 'f5-' + label, ttlMs: 5000, now: t0 }, work);
    assert.deepEqual({
      released: result.leaseReleased,
      unreleased: result.leaseUnreleased,
      warning: result.leaseReleaseWarning,
      uncertain: result.leaseReleaseUncertain,
      attempts: result.leaseReleaseAttempts,
      outcome: result.leaseReleaseOutcome
    }, expected, label);
    return result;
  }

  // already-absent: no record remains, so no warning and terminal-ok.
  {
    const { tabA } = twoTabs();
    check('already-absent', tabA,
      ({ leaseKey }) => { tabA.removeItem(leaseKey); },
      { released: true, unreleased: false, warning: false,
        uncertain: false, attempts: 1, outcome: 'already-absent' });
  }

  // lease-held: a successor owns the key; our lease is gone, but warn.
  {
    const { tabA } = twoTabs();
    let workFinished = false, releaseLeaseReads = 0;
    const tracked = {
      getItem: (key) => {
        if (workFinished && key === KEY + '.lease') releaseLeaseReads++;
        return tabA.getItem(key);
      },
      setItem: tabA.setItem,
      removeItem: tabA.removeItem
    };
    const result = check('lease-held', tracked, ({ leaseKey }) => {
      tabA.removeItem(leaseKey);
      const successor = atomic.acquireLease(tabA, {
        key: KEY, owner: 'successor', ttlMs: 5000, now: t0 + 1 });
      assert.equal(successor.ok, true);
      workFinished = true;
    }, { released: true, unreleased: false, warning: true,
      uncertain: false, attempts: 1, outcome: 'lease-held' });
    assert.equal(releaseLeaseReads, 1,
      'lease-held is inspected once and is never retried');
    assert.equal(result.leaseReleaseWarning, true);
    assert.equal(result.leaseReleased, true,
      'our lease is no longer current');
    assert.equal(result.leaseUnreleased, false,
      'the successor lease is not ours and must not be reported as blocking us');
    assert.equal(result.leaseReleaseAttempts, 1);
  }

  // lease-corrupt: state cannot be trusted; no retry, uncertain.
  {
    const { tabA } = twoTabs();
    check('lease-corrupt', tabA,
      ({ leaseKey }) => { tabA.setItem(leaseKey, '{not-json'); },
      { released: false, unreleased: true, warning: true,
        uncertain: true, attempts: 1, outcome: 'lease-corrupt' });
  }

  // delete-unsupported: the lease is still present; no retry.
  {
    const { tabA } = twoTabs();
    const noDelete = { getItem: tabA.getItem, setItem: tabA.setItem };
    check('delete-unsupported', noDelete, () => {},
      { released: false, unreleased: true, warning: true,
        uncertain: false, attempts: 1, outcome: 'delete-unsupported' });
  }

  // read-failed: inspection cannot establish whether the lease remains.
  {
    const { tabA } = twoTabs();
    let failLeaseRead = false;
    const flakyRead = {
      getItem: (key) => {
        if (failLeaseRead && key === KEY + '.lease')
          throw new Error('lease read blocked');
        return tabA.getItem(key);
      },
      setItem: tabA.setItem,
      removeItem: tabA.removeItem
    };
    check('read-failed', flakyRead,
      () => { failLeaseRead = true; },
      { released: false, unreleased: true, warning: true,
        uncertain: true, attempts: 1, outcome: 'read-failed' });
  }

  // write-failed: one bounded retry, still warned if the lease remains.
  {
    const { tabA } = twoTabs();
    let attempts = 0;
    const noRelease = {
      getItem: tabA.getItem, setItem: tabA.setItem,
      removeItem: (key) => {
        if (key === KEY + '.lease') {
          attempts++;
          throw new Error('release write blocked');
        }
        tabA.removeItem(key);
      }
    };
    check('write-failed', noRelease, () => {},
      { released: false, unreleased: true, warning: true,
        uncertain: false, attempts: 2, outcome: 'write-failed' });
    assert.equal(attempts, 2);
  }
});
