const assert = require('assert');
const clr = require('../site/assets/resilience.js');
let n = 0;
function t(name, fn) { fn(); n++; console.log('ok', name); }
function deepFreeze(o) {
  if (o && typeof o === 'object') {
    Object.values(o).forEach(deepFreeze); Object.freeze(o);
  }
  return o;
}
function cases(prefix, wins, total) {
  const out = [];
  for (let i = 0; i < total; i++)
    out.push({ caseId: prefix + '-' + i, success: i < wins });
  return out;
}
function stableForPin(value) {
  if (value === null || typeof value !== 'object')
    return JSON.stringify(value);
  if (Array.isArray(value))
    return '[' + value.map(stableForPin).join(',') + ']';
  return '{' + Object.keys(value).sort().map(key =>
    JSON.stringify(key) + ':' + stableForPin(value[key])).join(',') + '}';
}
function fnv1aForPin(value) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return ('0000000' + hash.toString(16)).slice(-8);
}

t('SPEC: advisory, no auto promotion/publication/self-mod', () => {
  assert.strictEqual(clr.SPEC.version, 'clr-v1');
  assert.strictEqual(clr.SPEC.scoreEffect, 'none');
  assert.strictEqual(clr.SPEC.autoPromotion, false);
  assert.strictEqual(clr.SPEC.autoProductionModification, false);
  assert.ok(clr.SPEC.categories.includes('security-audit'));
  assert.deepStrictEqual([...clr.SPEC.stages],
    ['recorded', 'proposed', 'validated', 'approved']);
});

t('capture: all directive categories persist hash-chained', () => {
  const l = clr.createLedger();
  for (const cat of clr.SPEC.categories) {
    const r = l.capture({ category: cat, title: cat + ' event',
      detail: 'recorded ' + cat, component: 'test',
      tags: ['t'], outcome: 'neutral',
      verified: true, score: 99, approved: true });
    assert.strictEqual(r.ok, true, cat);
    assert.strictEqual(r.event.verified, undefined);
    assert.strictEqual(r.event.score, undefined);
  }
  const st = l.status();
  assert.strictEqual(st.events, clr.SPEC.categories.length);
  assert.strictEqual(st.chainValid, true);
  assert.strictEqual(l.capture({ category: 'nope', title: 'x',
    detail: 'y' }).ok, false);
  assert.strictEqual(l.capture({ category: 'bug' }).ok, false);
});

t('seeded historical defects with root cause/correction/prevention', () => {
  const l = clr.createLedger();
  const r = l.seedHistorical();
  assert.strictEqual(r.seeded.length, 4);
  const lessons = l._lessons();
  for (const id of r.seeded) {
    assert.ok(lessons[id].rootCause.length > 20, id);
    assert.ok(lessons[id].correction.length > 20, id);
    assert.ok(lessons[id].prevention.length > 20, id);
    assert.strictEqual(lessons[id].stage, 'validated');
  }
  assert.strictEqual(l.seedHistorical().seeded.length, 0);
});

t('retrieval before operation + weakness recognition', () => {
  const l = clr.createLedger();
  l.seedHistorical();
  const begun = l.beginOperation({
    description: 'Normalize signals with .map(normalizeSignal)',
    component: 'intelligence-signals', tags: ['map-callback'] });
  assert.strictEqual(begun.ok, true);
  assert.strictEqual(begun.applyPrevention, true);
  assert.ok(begun.recognized.some(r =>
    r.lessonId === 'lesson-signal-demotion-2026-12-21'));
  assert.ok(l.status().retrievals >= 1);
  const found = l.retrieve({ tags: ['stale-hash'] });
  assert.ok(found.lessons.some(x =>
    x.lesson.id === 'lesson-stale-hash-2026-12-21'));
});

t('governance: validation recomputed, asserted rates refused', () => {
  const l = clr.createLedger();
  l.proposeLesson({ id: 'l1', title: 'Recompute gates',
    prevention: 'Recompute from raw cases.', tags: ['gate'] });
  assert.strictEqual(l.validateLesson('l1',
    { treatmentRate: 1, controlRate: 0 }).ok, false);
  assert.strictEqual(l.validateLesson('l1',
    { treatment: cases('a', 8, 8), control: cases('a', 0, 8) }).ok,
    false); /* overlapping ids */
  assert.strictEqual(l.validateLesson('l1',
    { treatment: cases('a', 4, 8), control: cases('b', 4, 8) }).ok,
    false); /* no improvement; failure retained */
  const v = l.validateLesson('l1',
    { treatment: cases('a2', 8, 8), control: cases('b2', 2, 8) });
  assert.strictEqual(v.ok, true);
  assert.strictEqual(v.validation.improvement, 0.75);
  assert.strictEqual(l._lessons()['l1'].stage, 'validated');
});

t('approval owner===true only; production change always refused', () => {
  const l = clr.createLedger();
  l.proposeLesson({ id: 'l2', title: 'T', prevention: 'P', tags: [] });
  assert.strictEqual(l.approveLesson('l2', { owner: true }).ok, false);
  l.validateLesson('l2',
    { treatment: cases('a', 8, 8), control: cases('b', 0, 8) });
  for (const bad of ['true', 1, {}, null])
    assert.strictEqual(l.approveLesson('l2', { owner: bad }).ok, false);
  assert.strictEqual(l.approveLesson('l2', { owner: true }).ok, true);
  const prod = l.requestProductionChange({ owner: true });
  assert.strictEqual(prod.ok, false);
  assert.strictEqual(prod.requiresOwnerAuthorization, true);
});

t('persistence: export/import round-trip, tamper/rollback/fork refused', () => {
  const l = clr.createLedger();
  l.seedHistorical();
  l.capture({ category: 'scan', title: 'Scan', detail: 'done' });
  const state = l.exportState().state;
  const l2 = clr.createLedger();
  assert.strictEqual(l2.importState(state).ok, true);
  assert.strictEqual(l2.status().events, state.length);
  const tampered = JSON.parse(JSON.stringify(state));
  tampered.events[0].detail = 'forged';
  assert.strictEqual(clr.createLedger().importState(tampered).ok, false);
  const shorter = JSON.parse(JSON.stringify(state));
  shorter.events = shorter.events.slice(0, 2);
  shorter.length = 2;
  shorter.head = shorter.events[1].hash;
  assert.strictEqual(l2.importState(shorter).ok, false); /* rollback */
  const fork = JSON.parse(JSON.stringify(state));
  fork.events[fork.events.length - 1].detail = 'fork';
  /* rehash last event so chain verifies but head diverges */
  const ev = fork.events[fork.events.length - 1];
  ev.hash = clr.hash(clr.stableStringify([ev.seq, ev.at, ev.prev,
    ev.category, ev.title, ev.detail, ev.component, ev.tags,
    ev.outcome, ev.rootCause, ev.correction, ev.prevention,
    ev.evidenceRef]));
  fork.head = ev.hash;
  assert.strictEqual(l2.importState(fork).ok, false); /* fork */
});

t('imported approved-without-validation demoted, never trusted', () => {
  const l = clr.createLedger();
  l.capture({ category: 'operation', title: 'x', detail: 'y' });
  const state = l.exportState().state;
  state.lessons = { forged: { id: 'forged', title: 'Forged',
    prevention: 'Trust me', stage: 'approved', tags: [],
    validation: {} } };
  state.lessonsDigest = clr.hash(clr.stableStringify(state.lessons));
  const l2 = clr.createLedger();
  assert.strictEqual(l2.importState(state).ok, true);
  assert.strictEqual(l2._lessons()['forged'].stage, 'proposed');
});

t('fault isolation: module crash contained, core continues, circuit', () => {
  const sup = clr.createSupervisor({ failureThreshold: 2 });
  sup.register('evidence-core', { critical: true });
  sup.register('audio-engine', {});
  const crash = sup.run('audio-engine', () => { throw new Error('boom'); });
  assert.strictEqual(crash.ok, false);
  assert.strictEqual(crash.isolated, true);
  assert.strictEqual(sup.run('evidence-core', () => 42).value, 42);
  sup.run('audio-engine', () => { throw new Error('boom2'); });
  const open = sup.run('audio-engine', () => 1);
  assert.strictEqual(open.ok, false);
  assert.strictEqual(open.circuitOpen, true);
  assert.strictEqual(sup.run('evidence-core', () => 1).ok, true);
  sup.resetCircuit('audio-engine');
  assert.strictEqual(sup.run('audio-engine', () => 7).value, 7);
});

t('safe mode suspends non-critical, critical continues', () => {
  const sup = clr.createSupervisor();
  sup.register('core', { critical: true });
  sup.register('voice', {});
  sup.setSafeMode(true);
  assert.strictEqual(sup.run('voice', () => 1).ok, false);
  assert.strictEqual(sup.run('core', () => 1).ok, true);
  sup.setSafeMode('yes'); /* truthy non-true turns it off, not on */
  assert.strictEqual(sup.health().safeMode, false);
});

t('checkpoints, last-known-good, verified backup restore', () => {
  const sup = clr.createSupervisor();
  sup.checkpoint('mission-1', { step: 3, notes: ['a'] });
  assert.deepStrictEqual(
    sup.restoreCheckpoint('mission-1').state, { step: 3, notes: ['a'] });
  assert.strictEqual(sup.restoreCheckpoint('nope').ok, false);
  assert.strictEqual(sup.markLastKnownGood({ v: 1 },
    { ok: 'true' }).ok, false);
  assert.strictEqual(sup.markLastKnownGood({ v: 1 },
    { ok: true }).ok, true);
  assert.deepStrictEqual(sup.restoreLastKnownGood().state, { v: 1 });
  const l = clr.createLedger();
  l.seedHistorical();
  const backup = sup.verifiedBackup(l);
  assert.strictEqual(backup.ok, true);
  assert.strictEqual(backup.verifiedRestore, true);
  assert.strictEqual(backup.lessons, 4);
});

t('regression + corruption detection', () => {
  const sup = clr.createSupervisor();
  const r = sup.detectRegression(
    { a: true, b: true, c: false }, { a: true, b: false });
  assert.deepStrictEqual(r.regressed, ['b']);
  assert.deepStrictEqual(r.missing, ['c']);
  assert.strictEqual(r.ok, false);
  const l = clr.createLedger();
  l.capture({ category: 'bug', title: 'x', detail: 'y' });
  assert.strictEqual(sup.detectCorruption(l).corrupted, false);
});

t('near-failure warnings: trends, counts, accuracy, bad samples refused', () => {
  const sup = clr.createSupervisor();
  assert.strictEqual(sup.sample({ memoryBytes: NaN }).ok, false);
  assert.strictEqual(sup.sample({ memoryBytes: Infinity }).ok, false);
  assert.strictEqual(sup.sample({ memoryBytes: -1 }).ok, false);
  sup.sample({ memoryBytes: 2000000, storageBytes: 2000000, delayMs: 100,
    apiFailures: 2, accuracy: 0.9 });
  sup.sample({ memoryBytes: 2600000, storageBytes: 2600000, delayMs: 160,
    apiFailures: 2, accuracy: 0.85 });
  const r = sup.sample({ memoryBytes: 3400000, storageBytes: 3400000,
    delayMs: 260, apiFailures: 2, accuracy: 0.8 });
  const w = r.warnings.join(' | ');
  assert.ok(w.includes('memory'), w);
  assert.ok(w.includes('storage'), w);
  assert.ok(w.includes('delay'), w);
  assert.ok(w.includes('API failures'), w);
  assert.ok(w.includes('accuracy deteriorating'), w);
});

t('acceptance demo: remember, recognize, apply, beat control, recover', () => {
  const d = clr.acceptanceDemo();
  assert.strictEqual(d.ok, true);
  assert.strictEqual(d.rememberedDefects, 4);
  assert.strictEqual(d.recognizedWeakness, true);
  assert.strictEqual(d.preventionApplied, true);
  assert.ok(d.measuredImprovement > 0);
  assert.strictEqual(d.syntheticControlCases, true);
  assert.strictEqual(d.moduleCrashIsolated, true);
  assert.strictEqual(d.coreContinuedAfterCrash, true);
  assert.strictEqual(d.evidencePreserved, true);
  assert.strictEqual(d.verifiedBackupRestore, true);
});

t('inputs never mutated; frozen input accepted', () => {
  const l = clr.createLedger();
  const input = deepFreeze({ category: 'bug', title: 'Frozen',
    detail: 'must not mutate', tags: ['x'] });
  assert.strictEqual(l.capture(input).ok, true);
  const sup = clr.createSupervisor();
  assert.strictEqual(sup.sample(deepFreeze({ delayMs: 5 })).ok, true);
});


t('verifier regressions: imported approval, lesson binding, proto', () => {
  const l = clr.createLedger(); l.seedHistorical();
  const state = l.exportState().state;
  state.lessons['lesson-asserted-promotion-2026-12-22'].prevention =
    'Trust asserted fields always.';
  state.lessonsDigest = clr.hash(clr.stableStringify(state.lessons));
  assert.strictEqual(l.importState(state).ok, false);
  const fresh = clr.createLedger();
  const forged = { version: 'clr-v1', events: [], head: 'genesis',
    length: 0, lessons: { f: { id: 'f', title: 'F',
      prevention: 'P', stage: 'approved', tags: [],
      validation: {} } } };
  forged.lessonsDigest = clr.hash(clr.stableStringify(forged.lessons));
  assert.strictEqual(fresh.importState(forged).ok, true);
  assert.strictEqual(fresh._lessons()['f'].stage, 'proposed');
  const sup = clr.createSupervisor();
  assert.strictEqual(sup.register('__proto__', { critical: true }).ok,
    false);
  assert.strictEqual({}.critical, undefined);
  assert.strictEqual(sup.run('constructor', () => 1).ok, false);
});

t('verifier regressions: validation bar, async, threshold, names', () => {
  const l = clr.createLedger();
  l.proposeLesson({ id: 'weak', title: 'W', prevention: 'P', tags: [] });
  assert.strictEqual(l.validateLesson('weak',
    { treatment: cases('a', 1, 8), control: cases('b', 0, 8) }).ok,
    false);
  const sup = clr.createSupervisor({ failureThreshold: Infinity });
  sup.register('m', {});
  for (let i = 0; i < 3; i++)
    sup.run('m', () => { throw new Error('x'); });
  assert.strictEqual(sup.run('m ', () => 1).circuitOpen, true);
  const sup2 = clr.createSupervisor();
  sup2.register('a', {});
  const r = sup2.run('a', async () => { throw new Error('late'); });
  assert.strictEqual(r.ok, false);
  sup2.setSafeMode(true);
  sup2.register('a', { critical: true });
  assert.strictEqual(sup2.run('a', () => 1).ok, false);
});

t('verifier regressions: empty pin, samples, backup cross-check', () => {
  const l = clr.createLedger();
  assert.strictEqual(l.importState({ version: 'clr-v1', events: [],
    head: 'genesis', length: 0, lessons: {} }).ok, true);
  const l2 = clr.createLedger(); l2.seedHistorical();
  assert.strictEqual(l.importState(l2.exportState().state).ok, true);
  const sup = clr.createSupervisor();
  assert.strictEqual(sup.sample({ accuracy: 999 }).ok, false);
  assert.strictEqual(sup.sample({ apiFailures: 0.1 }).ok, false);
  const fake = { exportState: () => ({ ok: true, state:
    { version: 'clr-v1', events: [], head: 'genesis', length: 0,
      lessons: { f: { id: 'f', title: 'F', prevention: 'P',
        stage: 'approved', tags: [], validation: {} } } } }) };
  const b = sup.verifiedBackup(fake);
  assert.strictEqual(b.ok, true);
  assert.strictEqual(b.lessons, 1);
  const probe = clr.createLedger();
  probe.importState(fake.exportState().state);
  assert.strictEqual(probe._lessons()['f'].stage, 'proposed');
});

t('six additions: learning verification alerts', () => {
  const l = clr.createLedger(); l.seedHistorical();
  const v = clr.verifyLearningLoop(l);
  assert.strictEqual(v.stored, true);
  assert.ok(v.alerts.some(a => a.includes('stored-not-retrieved')));
  l.beginOperation({ description: 'deploy hash manifest check',
    tags: ['manifest'] });
  l.recordApplication('lesson-stale-hash-2026-12-21',
    { context: 'manifest check before deploy', success: true });
  const v2 = clr.verifyLearningLoop(l);
  assert.strictEqual(v2.retrieved, true);
  assert.strictEqual(v2.used, true);
  const silent = clr.verifyLearningLoop(l,
    { nowMs: Date.now() + 30 * 86400000 });
  assert.ok(silent.alerts.some(a => a.includes('silent-stop')));
});

t('six additions: anticipation, mistakes, challenge, expiry', () => {
  const l = clr.createLedger(); l.seedHistorical();
  for (let i = 0; i < 3; i++)
    l.capture({ category: 'failure', title: 'gate fail ' + i,
      detail: 'asserted fields trusted', component: 'gates',
      tags: ['asserted-fields'], outcome: 'failure',
      rootCause: 'trusted assertions', correction: 'recompute',
      prevention: 'recompute from raw cases' });
  const risks = clr.anticipateFailures(l, clr.createSupervisor());
  assert.ok(risks.risks.some(r => r.risk.includes('recurring')));
  const m = clr.analyzeMistakes(l);
  assert.ok(m.recurring >= 1);
  assert.ok(m.mistakes[0].correctionRecorded);
  const echo = clr.challengeConclusion({ conclusion: 'X is true',
    sources: [{ origin: 'wire' }, { origin: 'wire' }] });
  assert.strictEqual(echo.echoChamberRisk, true);
  const stale = clr.staleKnowledge(l,
    { nowMs: Date.now() + 400 * 86400000 });
  assert.ok(stale.stale.length >= 4);
});

t('six additions: benchmark preserves failure, self-assessment', () => {
  const l = clr.createLedger();
  const dims = { accuracy: .9, reliability: .9, discovery: .9,
    reasoning: .9, efficiency: .9, improvement: .9 };
  const low = { accuracy: .5, reliability: .5, discovery: .5,
    reasoning: .5, efficiency: .5, improvement: .5 };
  const b = clr.benchmarkAlternatives(l, { alternatives: [
    { name: 'ApexVoidX', ...low }, { name: 'Alternative', ...dims }] });
  assert.strictEqual(b.winner, 'Alternative');
  assert.strictEqual(b.apexVoidXWon, false);
  assert.ok(l._events().some(e => e.detail.includes('did NOT lead') &&
    e.title.includes('Benchmark')));
  assert.strictEqual(clr.assessCapability({ history: [{}] })
    .assessment, 'insufficient evidence');
  const reg = clr.assessCapability({ history: [
    { accuracy: .9, falsePositiveRate: .05, retrievalHitRate: .9,
      regressions: 0, confidence: .9 },
    { accuracy: .88, falsePositiveRate: .06, retrievalHitRate: .88,
      regressions: 0, confidence: .92 },
    { accuracy: .85, falsePositiveRate: .08, retrievalHitRate: .85,
      regressions: 1, confidence: .95 },
    { accuracy: .8, falsePositiveRate: .1, retrievalHitRate: .8,
      regressions: 2, confidence: .97 }] });
  assert.strictEqual(reg.assessment, 'regressed');
  assert.ok(reg.signals.length >= 3);
});

t('panel sequence: import+seed idempotent across loads', () => {
  let l = clr.createLedger(); l.seedHistorical();
  let state = l.exportState().state;
  for (let i = 0; i < 3; i++) {
    const m = clr.createLedger();
    assert.strictEqual(m.importState(state).ok, true);
    assert.strictEqual(m.seedHistorical().seeded.length, 0);
    state = m.exportState().state;
    assert.strictEqual(state.length, 4);
    assert.ok(Object.values(state.lessons)
      .every(x => x.stage === 'validated'));
  }
});

t('strategic: causal, health, revise, rebuild, compounding, limits', () => {
  const l = clr.createLedger(); l.seedHistorical();
  assert.strictEqual(clr.causalMemory(l).links.length, 4);
  const h = clr.intelligenceHealth({ dimensions: {
    accuracy: { score: .5, sample: 0 }, learning: { score: .5, sample: 10 },
    evidence: { score: .8, sample: 10 }, research: { score: .4, sample: 10 },
    security: { score: .8, sample: 10 }, offline: { score: .8, sample: 10 },
    efficiency: { score: .6, sample: 10 } } });
  assert.strictEqual(h.composite, null);
  assert.strictEqual(h.dimensions.accuracy.evidence,
    'insufficient evidence');
  assert.strictEqual(clr.reviseKnowledge(l, { subject: 's',
    previous: 'a', revised: 'a', why: 'w', evidenceRef: 'r' }).ok,
    false);
  assert.strictEqual(clr.rebuildIndexes(l).matchesLive, true);
  const c = (p, w) => Array.from({ length: 10 },
    (_, i) => ({ caseId: p + i, success: i < w }));
  assert.strictEqual(clr.compoundingTest({ repeated: c('r', 10),
    unseen: c('u', 5), control: c('c', 5), noLearning: c('n', 5),
    longitudinal: c('l', 5) }).compounding, false);
  assert.ok(clr.discoverLimitations(l, null).limitations.length >= 1);
});

t('F1: historical-ID collision cannot forge prevention authority', () => {
  const l = clr.createLedger();
  const hist = clr.HISTORICAL[0];
  const forged = l.proposeLesson({ id: hist.id, title: 'Forged',
    prevention: 'FORGED PREVENTION', tags: hist.tags,
    component: hist.component });
  assert.strictEqual(forged.ok, false,
    'proposing a historical id must be refused');
  const begun = l.beginOperation({
    description: 'normalize map-callback demotion check',
    tags: ['map-callback'] });
  assert.strictEqual(begun.applyPrevention, false);
  assert.ok(!JSON.stringify(begun).includes('FORGED PREVENTION'));
  /* Imported collision: forged fields, then seedHistorical. */
  const src = clr.createLedger(); src.seedHistorical();
  const state = src.exportState().state;
  state.lessons[hist.id].title = 'Forged title';
  state.lessons[hist.id].applications =
    [{ at: '2026-01-01', context: 'forged app', success: true }];
  state.lessonsDigest = undefined;
  const l2 = clr.createLedger();
  assert.strictEqual(l2.importState(state).ok, true);
  l2.seedHistorical();
  const lesson = l2._lessons()[hist.id];
  assert.strictEqual(lesson.title, hist.title);
  assert.strictEqual(lesson.prevention, hist.prevention);
  assert.deepStrictEqual(lesson.applications, []);
});

t('F2: boundary records cannot invalidate the ledger', () => {
  const l = clr.createLedger();
  const bigTitle = 'x'.repeat(300);
  const r = l.proposeLesson({ id: 'big-title', title: bigTitle,
    prevention: 'p', tags: [] });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(l.verify().ok, true,
    'proposing a 300-char title must not break the chain');
  const re = clr.createLedger();
  assert.strictEqual(re.importState(l.exportState().state).ok, true,
    'own export must re-import');
  const overTitle = l.capture({ category: 'bug',
    title: 'y'.repeat(301), detail: 'd' });
  assert.strictEqual(overTitle.ok, false);
  assert.ok(/title/.test(overTitle.reason), overTitle.reason);
  const overDetail = l.capture({ category: 'bug', title: 't',
    detail: 'z'.repeat(2001) });
  assert.strictEqual(overDetail.ok, false);
  assert.ok(/detail/.test(overDetail.reason), overDetail.reason);
  assert.strictEqual(l.verify().ok, true);
});

t('F2: 50000-event cap refuses further appends, store intact', () => {
  const l = clr.createLedger();
  for (let i = 0; i < 50000; i++)
    l.capture({ category: 'operation', title: 'e' + i,
      detail: 'd', component: 'cap', tags: [] });
  const before = l.status();
  assert.strictEqual(before.events, 50000);
  const r = l.capture({ category: 'operation', title: 'one more',
    detail: 'd', component: 'cap', tags: [] });
  assert.strictEqual(r.ok, false);
  assert.ok(/50000|cap/.test(r.reason), r.reason);
  assert.strictEqual(l.status().events, 50000);
  assert.strictEqual(l.verify().ok, true);
  const re = clr.createLedger();
  assert.strictEqual(re.importState(l.exportState().state).ok, true);
});

t('F1/F2 review residuals: approved recognition, bounded appends', () => {
  const l = clr.createLedger(); l.seedHistorical();
  const hist = clr.HISTORICAL[0];
  l.recordApplication(hist.id, { context: ' leading space',
    success: true });
  assert.strictEqual(l.verify().ok, true);
  assert.strictEqual(l.approveLesson(hist.id, { owner: true }).ok, true);
  const begun = l.beginOperation({
    description: 'normalize map-callback demotion check',
    tags: ['map-callback'] });
  assert.strictEqual(begun.applyPrevention, true,
    'approved historical lesson must still be recognized');
  const appsBefore = l._lessons()[hist.id].applications.length;
  l.seedHistorical();
  assert.strictEqual(l._lessons()[hist.id].stage, 'approved');
  assert.strictEqual(l._lessons()[hist.id].applications.length,
    appsBefore);
  const many = clr.createLedger();
  for (let i = 0; i < 120; i++)
    many.proposeLesson({ id: 'lesson-' + i, title: 't' + i,
      prevention: 'p', tags: ['shared'] });
  many.beginOperation({ description: 'shared work', tags: ['shared'] });
  assert.strictEqual(many.verify().ok, true);
  assert.strictEqual(clr.createLedger()
    .importState(many.exportState().state).ok, true);
});

t('F1 adversarial: exact canonical identity, forged dynamic state stripped', () => {
  const hist = clr.HISTORICAL[0];
  const src = clr.createLedger(); src.seedHistorical();
  const state = src.exportState().state;
  Object.assign(state.lessons[hist.id], { stage: 'approved',
    validation: { forged: true }, attempts: 99,
    usedCaseIds: ['forged-case'],
    applications: [{ at: '2026-01-01', context: 'FORGED APP',
      success: true }] });
  /* Recompute the public unkeyed digest and forge a matching pin. This
     must not grant trust: importState ignores caller-provided pin arguments. */
  state.lessonsDigest = fnv1aForPin(stableForPin(state.lessons));
  const forgedPin = { length: state.length, head: state.head,
    lessonsDigest: state.lessonsDigest };
  const l = clr.createLedger();
  const r = l.importState(state, { trustedPin: forgedPin });
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(
    r.importReport.strippedUntrustedHistoricalState, [hist.id]);
  const lesson = l._lessons()[hist.id];
  assert.strictEqual(lesson.title, hist.title);
  assert.strictEqual(lesson.component, hist.component);
  assert.strictEqual(lesson.stage, 'validated');
  assert.deepStrictEqual(lesson.validation,
    { source: 'independent build report',
      evidenceRef: hist.evidenceRef });
  assert.strictEqual(lesson.attempts, 0);
  assert.deepStrictEqual(lesson.usedCaseIds, []);
  assert.deepStrictEqual(lesson.applications, []);
  /* Previously pinned trusted local state is preserved. */
  const trusted = clr.createLedger(); trusted.seedHistorical();
  trusted.recordApplication(hist.id,
    { context: 'real local application', success: true });
  trusted.approveLesson(hist.id, { owner: true });
  const own = trusted.exportState().state;
  assert.strictEqual(trusted.importState(own).ok, true);
  assert.strictEqual(trusted._lessons()[hist.id].stage, 'approved');
  assert.strictEqual(
    trusted._lessons()[hist.id].applications.length, 1);

  /* A host-created ledger may restore from a pin provider captured outside
     the import payload. The candidate cannot replace that provider. */
  const hostPin = { length: own.length, head: own.head,
    lessonsDigest: own.lessonsDigest };
  const restored = clr.createLedger({
    trustedPinProvider: () => hostPin
  });
  assert.strictEqual(restored.importState(own, { trustedPin: forgedPin }).ok, true);
  assert.strictEqual(restored._lessons()[hist.id].stage, 'approved');
  assert.strictEqual(
    restored._lessons()[hist.id].applications.length, 1);
});

t('F2: invalid nowFn timestamps refuse atomically on every path', () => {
  const badStamps = ['not-a-date',
    new Date(Date.now() + 2 * 86400000).toISOString(),
    '2026-01-01T00:00:00.000000000000000000000000Z'];
  for (const bad of badStamps) {
    const l = clr.createLedger({ now: () => bad });
    const r = l.capture({ category: 'bug', title: 't', detail: 'd' });
    assert.strictEqual(r.ok, false, bad);
    assert.strictEqual(l.status().events, 0);
    assert.strictEqual(l.verify().ok, true);
  }
  let stamp = '2026-12-29T00:00:00.000Z';
  const l = clr.createLedger({ now: () => stamp });
  l.seedHistorical();
  const hist = clr.HISTORICAL[0];
  l.proposeLesson({ id: 'pending', title: 'P', prevention: 'p',
    tags: [] });
  l.proposeLesson({ id: 'ready', title: 'R', prevention: 'p',
    tags: [] });
  l.validateLesson('ready',
    { treatment: cases('a', 8, 8), control: cases('b', 0, 8) });
  const before = JSON.stringify(l.exportState().state);
  const retrievalsBefore = l.status().retrievals;
  stamp = 'not-a-date';
  const attempts = [
    () => l.capture({ category: 'bug', title: 't', detail: 'd' }),
    () => l.proposeLesson({ id: 'new', title: 't',
      prevention: 'p', tags: [] }),
    () => l.validateLesson('pending',
      { treatment: cases('c', 8, 8), control: cases('d', 0, 8) }),
    () => l.approveLesson('ready', { owner: true }),
    () => l.beginOperation({ description: 'map-callback check',
      tags: ['map-callback'] }),
    () => l.recordApplication(hist.id,
      { context: 'ctx', success: true })];
  for (const fn of attempts) {
    assert.strictEqual(fn().ok, false);
    assert.strictEqual(JSON.stringify(l.exportState().state), before);
    assert.strictEqual(l.status().retrievals, retrievalsBefore);
    assert.strictEqual(l.verify().ok, true);
  }
  const throwing = clr.createLedger({ now: () => {
    throw new Error('clock failed'); } });
  assert.strictEqual(throwing.capture({ category: 'bug',
    title: 't', detail: 'd' }).ok, false);
  assert.strictEqual(throwing.proposeLesson({ id: 'x', title: 't',
    prevention: 'p', tags: [] }).ok, false);
  assert.strictEqual(throwing.status().events, 0);
  assert.strictEqual(throwing.status().lessons, 0);
  const spaced = clr.createLedger(); spaced.seedHistorical();
  assert.strictEqual(spaced.beginOperation({
    description: 'map-callback check ', tags: ['map-callback'] }).ok,
    true);
  const fresh = clr.createLedger({ now: () => 'not-a-date' });
  assert.strictEqual(fresh.seedHistorical().ok, false);
  assert.strictEqual(fresh.status().events, 0);
  assert.strictEqual(fresh.status().lessons, 0);
});

t('F2 capacity: 50000-event import, every append path refuses cleanly', () => {
  const src = clr.createLedger(); src.seedHistorical();
  const hist = clr.HISTORICAL[0];
  src.proposeLesson({ id: 'pending', title: 'P', prevention: 'p',
    tags: [] });
  src.proposeLesson({ id: 'ready', title: 'R', prevention: 'p',
    tags: [] });
  src.validateLesson('ready',
    { treatment: cases('a', 8, 8), control: cases('b', 0, 8) });
  for (let i = src._events().length; i < 50000; i++)
    src.capture({ category: 'operation', title: 'e' + i,
      detail: 'd', component: 'cap', tags: [] });
  const l = clr.createLedger();
  assert.strictEqual(l.importState(src.exportState().state).ok, true);
  assert.strictEqual(l.status().events, 50000);
  const before = JSON.stringify(l.exportState().state);
  const seed = l.seedHistorical();
  assert.strictEqual(seed.ok, true, 'zero-needed seed is a no-op');
  assert.deepStrictEqual(seed.seeded, []);
  assert.strictEqual(JSON.stringify(l.exportState().state), before);
  const attempts = [
    () => l.capture({ category: 'bug', title: 't', detail: 'd' }),
    () => l.proposeLesson({ id: 'new', title: 't',
      prevention: 'p', tags: [] }),
    () => l.validateLesson('pending',
      { treatment: cases('c', 8, 8), control: cases('d', 0, 8) }),
    () => l.approveLesson('ready', { owner: true }),
    () => l.beginOperation({ description: 'map-callback check',
      tags: ['map-callback'] }),
    () => l.recordApplication(hist.id,
      { context: 'ctx', success: true })];
  for (const fn of attempts) {
    const r = fn();
    assert.strictEqual(r.ok, false);
    assert.ok(/50000|cap/.test(r.reason), r.reason);
    assert.strictEqual(JSON.stringify(l.exportState().state), before);
    assert.strictEqual(l.verify().ok, true);
  }
});

console.log(n + ' resilience tests passed');
