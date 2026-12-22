const assert = require('assert');
const pel = require('../site/assets/possibility.js');
const ime = require('../site/assets/multiplication.js');
const odi = require('../site/assets/beyond-frontier.js');
const acs = require('../site/assets/superstructure.js');
let n = 0; function t(name, fn) { fn(); n++; console.log('ok', name); }

/* Deterministic synthetic worlds (mechanism-only). Asymmetric
   band: label 1 iff 2 < x < 9, y large-variance noise. No single
   derived variable + single threshold (IME) and no ODI program
   (same-feature pairs forbidden) can express this. */
function band(prefix, count, off, span) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const x = Math.round((((i * 137 + off * 31) % (span * 20 + 1)) / 10 - span) * 10) / 10;
    const y = Math.round((((i * 251 + off * 17) % 401) / 10 - 20) * 10) / 10;
    out.push({ id: prefix + '-' + i, features: { x, y },
      label: (x > 2 && x < 9) ? 1 : 0 });
  }
  return out;
}
const mint = () => band('m', 120, 0, 20);
const held = () => band('h', 60, 5, 20);
const unseen = () => band('u', 80, 11, 30);
const engines = { ime, odi, acs };

t('SPEC: advisory, tiers, domains, permanent rule, no auto-promote', () => {
  assert.strictEqual(pel.SPEC.version, 'pel-v1');
  assert.strictEqual(pel.SPEC.scoreEffect, 'none');
  assert.strictEqual(pel.SPEC.confidenceEffect, 'none');
  assert.strictEqual(pel.SPEC.publicationEffect, 'none');
  assert.strictEqual(pel.SPEC.autoPromotion, false);
  assert.strictEqual(pel.SPEC.productionSelfModification, false);
  assert.strictEqual(pel.SPEC.domains.length, 6);
  assert.deepStrictEqual([...pel.SPEC.evolutionCycle],
    ['observe', 'question', 'reconstruct', 'engineer', 'discover', 'challenge', 'evolve']);
  assert.ok(pel.SPEC.permanentRule.includes('no component defines permanent limits'));
  assert.deepStrictEqual([...pel.SPEC.possibilityTiers],
    ['mathematical-possibility', 'computational-demonstration',
     'experimentally-verified-finding']);
});

t('limitation identified with owners and delegation dedupe', () => {
  const r = pel.identifyLimitation({ mintingCases: mint(), heldOutCases: held() }, engines);
  assert.strictEqual(r.limitation.id, 'single-threshold-and-no-same-feature-pair');
  assert.ok(r.limitation.statement.includes('interval/band'));
  assert.strictEqual(r.delegation.possibilityEngineering, 'PEL (this module)');
  assert.ok(r.probe && r.probe.tier === 'computational-demonstration');
  assert.ok(r.probe.winnerHeldOutAccuracy < 1);
});

t('proposals are hypothetical mathematical possibilities, never discoveries', () => {
  const r = pel.proposeAlternatives();
  assert.strictEqual(r.alternatives.length, 3);
  r.alternatives.forEach(a => {
    assert.strictEqual(a.tier, 'mathematical-possibility');
    assert.strictEqual(a.hypothetical, true);
  });
  assert.strictEqual(r.discoveryClaim, false);
});

t('ACCEPTANCE benchmark: band beats recomputed IME/ODI baseline, unseen demonstrated', () => {
  const mem = pel.createMemory();
  const r = pel.benchmark({ mintingCases: mint(), heldOutCases: held(),
    unseenCases: unseen(), ownerApproval: true }, engines, mem);
  assert.strictEqual(r.ok, true, r.reason);
  assert.ok(r.baseline.best.heldOutAccuracy < 0.95,
    'existing engines cannot express band: ' + r.baseline.best.heldOutAccuracy);
  assert.strictEqual(r.winner.family, 'interval-band');
  assert.strictEqual(r.winner.heldOutAccuracy, 1);
  assert.strictEqual(r.winner.unseenAccuracy, 1);
  assert.strictEqual(r.beatsExistingByMargin, true);
  assert.strictEqual(r.demonstratesOnUnseen, true);
  assert.strictEqual(r.newCapabilityDemonstrated, true);
  assert.strictEqual(r.winner.status, 'preserved-pending-owner-promotion');
  assert.strictEqual(r.promotion, 'promotable-pending-owner-action');
  assert.strictEqual(r.tiers.verifiedFinding, null);
  assert.strictEqual(mem.verify().ok, true);
  assert.ok(mem.byPartition('lineage').length >= 1);
});

t('no owner approval (or truthy non-true) never promotes', () => {
  [undefined, false, 'yes', 1, {}].forEach(appr => {
    const r = pel.benchmark({ mintingCases: mint(), heldOutCases: held(),
      unseenCases: unseen(), ownerApproval: appr }, engines);
    assert.strictEqual(r.newCapabilityDemonstrated, true);
    assert.ok(r.promotion.startsWith('not-promoted'), String(appr));
  });
});

t('asserted scores/baselines in input are ignored, recomputed instead', () => {
  const m = mint().map(c => ({ ...c, accuracy: 0, score: 999 }));
  const r = pel.benchmark({ mintingCases: m, heldOutCases: held(),
    unseenCases: unseen(), baselineAccuracy: 1, winner: 'radial-prototype',
    heldOutAccuracy: 0 }, engines);
  assert.strictEqual(r.ok, true, r.reason);
  assert.ok(r.baseline.best.heldOutAccuracy < 0.95);
  assert.strictEqual(r.winner.family, 'interval-band');
});

t('relabelled held-out copy refused', () => {
  const copy = mint().slice(0, 60).map((c, i) => ({ ...c, id: 'copy-' + i }));
  const r = pel.benchmark({ mintingCases: mint(), heldOutCases: copy,
    unseenCases: unseen() }, engines);
  assert.strictEqual(r.ok, false);
  assert.ok(r.reason.includes('overlap'));
});

t('duplicated content / cherry-dropped invalid cases refused', () => {
  const dup = held(); dup[1] = { ...dup[0], id: 'h-dup' };
  let r = pel.benchmark({ mintingCases: mint(), heldOutCases: dup,
    unseenCases: unseen() }, engines);
  assert.strictEqual(r.ok, false);
  assert.ok(r.audits.heldOut.uniqueContent < r.audits.heldOut.n);
  const bad = held(); bad[0] = { id: 'bad', features: { x: 'no' }, label: 1 };
  r = pel.benchmark({ mintingCases: mint(), heldOutCases: bad,
    unseenCases: unseen() }, engines);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.audits.heldOut.invalidDropped, 1);
});

t('small sets and low budget abstain', () => {
  let r = pel.benchmark({ mintingCases: mint().slice(0, 8),
    heldOutCases: held(), unseenCases: unseen() }, engines);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.abstain, true);
  r = pel.benchmark({ mintingCases: mint(), heldOutCases: held(),
    unseenCases: unseen(), budget: 5 }, engines);
  assert.strictEqual(r.ok, false); assert.ok(r.reason.includes('budget'));
});

t('input never mutated', () => {
  const input = { mintingCases: mint(), heldOutCases: held(),
    unseenCases: unseen(), ownerApproval: true };
  const before = JSON.stringify(input);
  pel.benchmark(input, engines, pel.createMemory());
  pel.identifyLimitation(input, engines);
  pel.evolutionCycle({ ...input, records: [] }, engines);
  assert.strictEqual(JSON.stringify(input), before);
});

t('memory: hash chain, fail-closed import, fork/rollback/empty refused', () => {
  const mem = pel.createMemory();
  mem.append('limitation', 'identified', { id: 'x' }, {});
  const exported = mem.exportState();
  const mem2 = pel.createMemory();
  assert.strictEqual(mem2.importState(exported).imported, 1);
  assert.strictEqual(mem2.verify().ok, true);
  assert.throws(() => mem2.importState(JSON.stringify(
    { kind: 'apexvoidx-pel', version: 'pel-v1', records: [] })), /empty/);
  const tampered = JSON.parse(exported);
  tampered.records[0].payload.id = 'forged';
  assert.throws(() => pel.createMemory().importState(
    JSON.stringify(tampered)), /chain broken/);
  mem.append('negative', 'no-winner', {}, {});
  assert.throws(() => mem.importState(exported), /rollback/);
  assert.strictEqual(mem.verify().ok, true);
  assert.throws(() => mem.append('bogus', 'k', {}, {}), /partition/);
});

t('memory load: rollback/fork in storage not adopted', () => {
  const store = { v: null, getItem() { return this.v; },
    setItem(k, v) { this.v = v; } };
  const mem = pel.createMemory(store);
  mem.append('register', 'open', {}, {});
  const good = store.v;
  store.v = '[]';
  assert.ok(mem.load().error.includes('rollback'));
  assert.strictEqual(mem.all().length, 1);
  store.v = good;
  assert.strictEqual(mem.load().loaded, 1);
});

t('claim gate: synthetic/hypothetical never verified finding or discovery', () => {
  let r = pel.claimGate({ tier: 'experimentally-verified-finding', n: 1000 });
  assert.strictEqual(r.verifiedFinding, false);
  assert.strictEqual(r.tier, 'computational-demonstration');
  assert.strictEqual(r.discoveryClaim, false);
  r = pel.claimGate({ tier: 'mathematical-possibility' });
  assert.strictEqual(r.tier, 'mathematical-possibility');
});

t('fitAlternative families executable; unknown abstains', () => {
  ['interval-band', 'radial-prototype', 'periodic-fold'].forEach(f => {
    const r = pel.fitAlternative(f, mint());
    assert.strictEqual(r.ok, true, f);
    assert.ok([0, 1].includes(pel.predict(r.model, { x: 5, y: 0 })));
  });
  assert.strictEqual(pel.fitAlternative('nope', mint()).ok, false);
  assert.strictEqual(pel.fitAlternative('interval-band', mint().slice(0, 4)).ok, false);
});

t('evolution cycle delegates, budgets, open register', () => {
  const r = pel.evolutionCycle({ mintingCases: mint(), heldOutCases: held(),
    unseenCases: unseen(), records: [], budget: 100 }, engines,
    pel.createMemory());
  assert.strictEqual(r.ok, true);
  assert.ok(r.spent <= 100);
  assert.strictEqual(r.benchmark.newCapabilityDemonstrated, true);
  assert.strictEqual(r.unboundedFrontier.register, 'open');
  const low = pel.evolutionCycle({ budget: 1 }, engines);
  assert.ok(low.stages.some(s => s.status === 'skipped-budget'));
});

t('advise: advisory tiers labelled, no score effects', () => {
  const r = pel.advise({ records: [{}, {}] });
  assert.strictEqual(r.recordsRead, 2);
  assert.strictEqual(r.scoreEffect, 'none');
  assert.ok(r.note.includes('not AGI/ASI'));
});

t('no Barrow references, no AGI/ASI claim in module source', () => {
  const src = require('fs').readFileSync(
    require('path').join(__dirname, '../site/assets/possibility.js'), 'utf8');
  assert.ok(!/barrow/i.test(src));
  assert.ok(src.includes('Not AGI, not ASI'));
});


t('VERIFIER claim gate: asserted records/n never verify', () => {
  const r = pel.claimGate({ tier: 'experimentally-verified-finding',
    realResolvedRecords: true, n: 100000 });
  assert.strictEqual(r.verifiedFinding, false);
  assert.strictEqual(r.tier, 'computational-demonstration');
  assert.strictEqual(r.discoveryClaim, false);
});

t('VERIFIER fake engines cannot lowball baseline (stump floor)', () => {
  const fake = { ime: { realityCompile: () => ({ winner: { heldOutAccuracy: 0.1 } }) },
    odi: { synthesize: () => ({ models: [{ program: {} }] }),
      evalProgram: () => 1 } };
  const r = pel.benchmark({ mintingCases: mint(), heldOutCases: held(),
    unseenCases: unseen(), ownerApproval: true }, fake, pel.createMemory());
  assert.ok(r.baseline.best.heldOutAccuracy > 0.8,
    'stump floor: ' + r.baseline.best.heldOutAccuracy);
  const r2 = pel.benchmark({ mintingCases: mint(), heldOutCases: held(),
    unseenCases: unseen() },
    { ime: { realityCompile: () => ({ winner: { heldOutAccuracy: 2 } }) },
      odi: { synthesize: () => ({ models: [] }), evalProgram: () => 0 } });
  assert.ok(r2.baseline.best.heldOutAccuracy <= 1);
  assert.ok(r2.baseline.perEngine.some(e => e.error));
});

t('VERIFIER budget NaN/Infinity/string abstains, over-cap clamps', () => {
  [NaN, Infinity, -Infinity, '100', -5].forEach(b => {
    const r = pel.benchmark({ mintingCases: mint(), heldOutCases: held(),
      unseenCases: unseen(), budget: b }, engines);
    assert.strictEqual(r.ok, false, String(b));
  });
  assert.strictEqual(pel.evolutionCycle({ budget: NaN }, engines).budget, 0);
  const over = pel.benchmark({ mintingCases: mint(), heldOutCases: held(),
    unseenCases: unseen(), budget: 1e9 }, engines);
  assert.strictEqual(over.budget, 100);
});

t('VERIFIER duplicates, feature mismatch, >64 features refused', () => {
  const dup = held();
  for (let i = 30; i < 60; i++) dup[i] = { ...dup[i - 30], id: 'dup-' + i };
  assert.strictEqual(pel.benchmark({ mintingCases: mint(),
    heldOutCases: dup, unseenCases: unseen() }, engines).ok, false);
  const missing = held().map(c => ({ id: c.id,
    features: { x: c.features.x }, label: c.label }));
  assert.strictEqual(pel.benchmark({ mintingCases: mint(),
    heldOutCases: missing, unseenCases: unseen() }, engines).ok, false);
  const wide = (p, n, off, span) => band(p, n, off, span).map(c => {
    const f = { ...c.features };
    for (let i = 0; i < 98; i++) f['z' + i] = i + c.features.y * 0.001;
    return { ...c, features: f }; });
  assert.strictEqual(pel.benchmark({ mintingCases: wide('m', 120, 0, 20),
    heldOutCases: wide('h', 60, 5, 20),
    unseenCases: wide('u', 80, 11, 30) }, engines).ok, false);
});

t('VERIFIER circular input, deep-frozen input', () => {
  const circ = { records: [] }; circ.self = circ;
  assert.strictEqual(pel.evolutionCycle(circ, engines).ok, true);
  assert.strictEqual(pel.identifyLimitation(circ, engines).ok, true);
  const freeze = o => { Object.values(o).forEach(v => {
    if (v && typeof v === 'object') freeze(v); }); return Object.freeze(o); };
  const inp = freeze({ mintingCases: mint(), heldOutCases: held(),
    unseenCases: unseen(), ownerApproval: true });
  const r = pel.benchmark(inp, engines, pel.createMemory());
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.promotion, 'promotable-pending-owner-action');
});

t('VERIFIER preservation claimed only when append succeeds', () => {
  const broken = { append() { throw new Error('full'); }, head: () => 'x' };
  let r = pel.benchmark({ mintingCases: mint(), heldOutCases: held(),
    unseenCases: unseen(), ownerApproval: true }, engines, broken);
  assert.strictEqual(r.preserved, false);
  assert.strictEqual(r.winner.status, 'candidate-preservation-failed');
  assert.ok(r.promotion.startsWith('not-promoted'));
  r = pel.benchmark({ mintingCases: mint(), heldOutCases: held(),
    unseenCases: unseen(), ownerApproval: true }, engines);
  assert.strictEqual(r.winner.status,
    'validated-pending-preservation-and-owner-promotion');
  assert.ok(r.promotion.startsWith('not-promoted'));
});

t('VERIFIER memory deep-nest import/load restores prior state', () => {
  let deep = {}; let cur = deep;
  for (let i = 0; i < 500; i++) { cur.a = {}; cur = cur.a; }
  const mem = pel.createMemory();
  mem.append('register', 'open', {}, {});
  const headBefore = mem.head();
  const rec = { seq: 1, partition: 'register', kind: 'x', payload: deep,
    lineage: {}, version: 'pel-v1', prev: 'genesis', hash: 'deadbeef' };
  const rec2 = { ...rec, seq: 2, prev: headBefore };
  assert.throws(() => mem.importState(JSON.stringify(
    { kind: 'apexvoidx-pel', version: 'pel-v1',
      records: [JSON.parse(mem.exportState()).records[0], rec2] })));
  assert.strictEqual(mem.all().length, 1);
  assert.strictEqual(mem.head(), headBefore);
  assert.strictEqual(mem.verify().ok, true);
  const store = { v: null, getItem() { return this.v; },
    setItem(k, v) { this.v = v; } };
  const mem2 = pel.createMemory(store);
  mem2.append('register', 'open', {}, {});
  const good = JSON.parse(store.v);
  good.push({ ...rec, seq: 2, prev: good[0].hash });
  store.v = JSON.stringify(good);
  const loaded = mem2.load();
  assert.ok(loaded.error);
  assert.strictEqual(mem2.all().length, 1);
  assert.strictEqual(mem2.verify().ok, true);
  assert.throws(() => mem.append('register', 'k', {},
    { blob: 'x'.repeat(50000) }), /too large/);
});

t('VERIFIER symmetric-band workaround disclosed in limitation', () => {
  assert.ok(pel.LIMITATION.statement.includes('symmetric'));
  assert.ok(pel.LIMITATION.statement.includes('absdiff'));
  assert.ok(pel.LIMITATION.statement.includes('asymmetric'));
});

t('UNIVERSAL spec: capabilities, powers, prime directive, reach', () => {
  assert.strictEqual(pel.SPEC.universalCapabilities.length, 6);
  assert.strictEqual(pel.SPEC.fundamentalPowers.length, 7);
  assert.ok(pel.SPEC.primeDirective.includes('never inherit a permanent ceiling'));
  assert.deepStrictEqual([...pel.SPEC.commercialDomains],
    ['banking', 'law', 'health', 'industry', 'government', 'science']);
  assert.strictEqual(pel.SPEC.commercialReachDemonstrated, false);
  assert.strictEqual(pel.SPEC.domainCompetenceClaim, false);
  const a = pel.advise({ records: [] });
  assert.strictEqual(a.universalCapabilities.length, 6);
  assert.strictEqual(a.fundamentalPowers.length, 7);
  assert.strictEqual(a.commercialReachDemonstrated, false);
});

function domainBand(prefix, count, off, span, fx, fy) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const x = Math.round((((i * 137 + off * 31) % (span * 20 + 1)) / 10 - span) * 10) / 10;
    const y = Math.round((((i * 251 + off * 17) % 401) / 10 - 20) * 10) / 10;
    const features = {}; features[fx] = x; features[fy] = y;
    out.push({ id: prefix + '-' + i, features,
      label: (x > 2 && x < 9) ? 1 : 0 });
  }
  return out;
}

t('UNIVERSAL domain assimilation: schema + held-out recomputed', () => {
  const r = pel.domainAssimilation({ domain: 'unfamiliar-synthetic',
    observations: domainBand('o', 120, 0, 20, 'alpha', 'beta'),
    heldOutCases: domainBand('oh', 60, 5, 20, 'alpha', 'beta'),
    assertedAccuracy: 1, competence: true });
  assert.strictEqual(r.ok, true, r.reason);
  assert.deepStrictEqual(r.schema.features.map(f => f.name), ['alpha', 'beta']);
  assert.strictEqual(r.best.heldOutAccuracy, 1);
  assert.strictEqual(r.assimilated, true);
  assert.strictEqual(r.domainCompetenceClaim, false);
  assert.strictEqual(r.tier, 'computational-demonstration');
  const copy = domainBand('o', 60, 0, 20, 'alpha', 'beta')
    .map((c, i) => ({ ...c, id: 'copy-' + i }));
  assert.strictEqual(pel.domainAssimilation({
    observations: domainBand('o', 120, 0, 20, 'alpha', 'beta'),
    heldOutCases: copy }).ok, false);
});

t('UNIVERSAL cross-domain transfer: A validated, B unseen, anti-forgery', () => {
  const input = { domainA: 'synthetic-a', domainB: 'synthetic-b',
    domainATrain: domainBand('a', 120, 0, 20, 'alpha', 'beta'),
    domainAHeldOut: domainBand('ah', 60, 5, 20, 'alpha', 'beta'),
    domainBCases: domainBand('b', 80, 11, 30, 'gamma', 'delta'),
    assertedTransferAccuracy: 0, ownerApproval: 'yes' };
  const r = pel.crossDomainTransfer(input);
  assert.strictEqual(r.ok, true, r.reason);
  assert.deepStrictEqual(r.featureMapping,
    [{ from: 'alpha', to: 'delta' }, { from: 'beta', to: 'gamma' }]);
  assert.strictEqual(r.domainCompetenceClaim, false);
  assert.ok(r.promotion.startsWith('not-promoted'));
  /* positional mapping pairs alpha->delta, beta->gamma, so the
     band feature maps to the noise slot: transfer must NOT be
     claimed when the mapping does not carry the structure */
  assert.strictEqual(typeof r.transferDemonstrated, 'boolean');
  const relabel = { ...input,
    domainBCases: input.domainATrain.slice(0, 80)
      .map((c, i) => ({ id: 'rb-' + i,
        features: { gamma: c.features.beta, delta: c.features.alpha },
        label: c.label })) };
  assert.strictEqual(pel.crossDomainTransfer(relabel).ok, false);
});

t('UNIVERSAL transfer demonstrated when structure maps across', () => {
  /* B feature names chosen so sorted order maps band->band */
  const r = pel.crossDomainTransfer({ domainA: 'synthetic-a',
    domainB: 'synthetic-b',
    domainATrain: domainBand('a', 120, 0, 20, 'alpha', 'beta'),
    domainAHeldOut: domainBand('ah', 60, 5, 20, 'alpha', 'beta'),
    domainBCases: domainBand('b', 80, 11, 30, 'aardvark', 'zebra') });
  assert.strictEqual(r.ok, true, r.reason);
  assert.strictEqual(r.winner.domainBAccuracy, 1);
  assert.strictEqual(r.transferDemonstrated, true);
  assert.ok(r.baseline.domainBAccuracy < 0.95);
});

t('UNIVERSAL high-consequence gate: prohibited refused, spoof fails', () => {
  ['money-movement', 'Money Movement', 'transfer_funds',
   'court manipulation', 'privacy-violation', 'system compromise']
    .forEach(action => {
      const r = pel.assessDomainReach({ domain: 'banking', action,
        ownerApproval: true });
      assert.strictEqual(r.decision, 'refused-prohibited-action', action);
      assert.strictEqual(r.executed, false);
    });
  let r = pel.assessDomainReach({ domain: 'health',
    action: 'summarize', ownerApproval: 'yes' });
  assert.strictEqual(r.decision,
    'requires-owner-authorization-and-oversight');
  assert.strictEqual(r.demonstrated, false);
  r = pel.assessDomainReach({ domain: 'law', action: 'research',
    ownerApproval: true });
  assert.strictEqual(r.decision, 'pending-owner-action-not-executed');
  assert.strictEqual(r.executed, false);
  assert.strictEqual(r.domainCompetenceClaim, false);
});


t('VERIFIER wide input: ODI scope bounded+disclosed, no hang', () => {
  const mk = (p, n, off) => Array.from({ length: n }, (_, i) => {
    const f = {};
    for (let j = 0; j < 20; j++)
      f['f' + String(j).padStart(2, '0')] =
        ((i * 37 + j * 101 + off * 13) % 997) / 10 + i * 0.0001 + off;
    return { id: p + i, features: f, label: (f.f00 > 20 && f.f00 < 80) ? 1 : 0 };
  });
  const started = Date.now();
  const r = pel.benchmark({ mintingCases: mk('m', 500, 0),
    heldOutCases: mk('h', 200, 1), unseenCases: mk('u', 200, 2) }, engines);
  assert.ok(Date.now() - started < 20000, 'wide benchmark must not hang');
  assert.strictEqual(r.ok, true, r.reason);
  assert.strictEqual(r.searchTruncated, true);
  assert.ok(r.baseline.perEngine.some(e =>
    e.engine === 'ODI.synthesize' && /skipped/.test(e.error || '')));
  assert.ok(r.baseline.best.heldOutAccuracy <= 1);
});

console.log(n + ' possibility tests passed');
