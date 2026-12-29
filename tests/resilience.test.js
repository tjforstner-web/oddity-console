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
  /* Adversarial cap: caller-supplied cases have unverifiable
     provenance, so passing caps at candidate/unverified — stage
     stays proposed, never validated, approval/application stay
     unreachable. Arithmetic + provenance retained. */
  assert.strictEqual(v.validation.validated, false);
  assert.strictEqual(v.validation.callerSuppliedCasesPassed, true);
  assert.strictEqual(v.validation.status, 'candidate-unverified');
  assert.match(v.validation.caseProvenance, /caller-supplied/);
  assert.strictEqual(l._lessons()['l1'].stage, 'proposed');
  assert.strictEqual(l._lessons()['l1'].validation, null);
  assert.strictEqual(
    l._lessons()['l1'].candidateValidation.improvement, 0.75);
  assert.strictEqual(l.approveLesson('l1', { owner: true }).ok, false);
  assert.strictEqual(l.recordApplication('l1',
    { context: 'x', success: true }).ok, false);
});

t('approval owner===true only; production change always refused', () => {
  const l = clr.createLedger();
  l.proposeLesson({ id: 'l2', title: 'T', prevention: 'P', tags: [] });
  assert.strictEqual(l.approveLesson('l2', { owner: true }).ok, false);
  /* Fabricated perfect caller cases cannot reach validated, so
     even owner===true cannot approve a caller-case lesson. */
  l.validateLesson('l2',
    { treatment: cases('a', 8, 8), control: cases('b', 0, 8) });
  assert.strictEqual(l._lessons()['l2'].stage, 'proposed');
  assert.strictEqual(l.approveLesson('l2', { owner: true }).ok, false);
  /* Approval path remains only for report-backed historical
     (stage validated) lessons, owner===true exactly. */
  l.seedHistorical();
  const histId = Object.keys(l._lessons())
    .find(id => l._lessons()[id].stage === 'validated');
  assert.ok(histId);
  for (const bad of ['true', 1, {}, null])
    assert.strictEqual(l.approveLesson(histId, { owner: bad }).ok, false);
  assert.strictEqual(l.approveLesson(histId, { owner: true }).ok, true);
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


t('F1: historical ID content collision strips loop authority before seed', () => {
  const source = clr.createLedger();
  source.seedHistorical();
  const state = JSON.parse(JSON.stringify(source.exportState().state));
  const id = 'lesson-signal-demotion-2026-12-21';
  const forged = state.lessons[id];
  assert.ok(forged, 'historical fixture exists');
  forged.title = 'Attacker-controlled replacement title';
  forged.prevention = 'Attacker-controlled prevention';
  forged.rootCause = 'Attacker-controlled root cause';
  forged.correction = 'Attacker-controlled correction';
  forged.attempts = 7;
  forged.usedCaseIds = ['case-keep'];
  forged.applications = [];
  forged.failureClass = 'persistence-result-unchecked';
  forged.lessonFailureClass = 'persistence-result-unchecked';
  forged.prescriptionActions = ['check-persist-result',
    'verify-readback', 'surface-failure'];
  forged.trigger = { operationKind: 'aci-capture', component: 'aci-store',
    tags: ['persistence'] };
  forged.supportEpisodeIds = ['ghost-episode'];
  forged.evidenceClass = 'independently-observed';
  forged.declaredEvidenceClass = 'independently-observed';
  forged.sourceIdentity = 'attacker-controlled-source';
  forged.declaredSourceIdentity = 'attacker-controlled-declaration';
  forged.evidenceRefs = ['attacker://evidence'];
  forged.candidateValidation = { validated: false,
    callerSuppliedCasesPassed: true, treatmentN: 100,
    treatmentWins: 100, treatmentRate: 1, controlN: 100,
    controlWins: 0, controlRate: 0, improvement: 1,
    effectiveBar: 0.01, attempts: 1, at: Date.now() };
  state.lessonsDigest = clr.hash(clr.stableStringify(state.lessons));

  const restored = clr.createLedger();
  const imported = restored.importState(state);
  assert.strictEqual(imported.ok, true);
  const beforeSeed = restored._lessons()[id];
  assert.strictEqual(beforeSeed.stage, 'proposed');
  assert.deepStrictEqual(beforeSeed.prescriptionActions, []);
  assert.strictEqual(beforeSeed.trigger, null);
  assert.strictEqual(beforeSeed.failureClass, null);
  assert.deepStrictEqual(beforeSeed.supportEpisodeIds, []);
  assert.strictEqual(beforeSeed.candidateValidation, undefined);
  assert.ok(imported.importReport.historicalLoopFieldsStripped.includes(id));
  const neutral = restored.beginOperation({ description: 'ordinary note',
    component: 'neutral-test', tags: ['neutral-test'] });
  assert.strictEqual(neutral.applyPrevention, false);

  const seeded = restored.seedHistorical();
  assert.ok(seeded.seeded.includes(id));
  const afterSeed = restored._lessons()[id];
  assert.strictEqual(afterSeed.stage, 'validated');
  assert.strictEqual(afterSeed.failureClass, null);
  assert.deepStrictEqual(afterSeed.prescriptionActions, []);
  assert.strictEqual(afterSeed.trigger, null);
  assert.deepStrictEqual(afterSeed.supportEpisodeIds, []);
  assert.strictEqual(afterSeed.candidateValidation, undefined);
  assert.strictEqual(afterSeed.evidenceClass, 'independently-observed');
  assert.strictEqual(afterSeed.declaredEvidenceClass,
    'independently-observed');
  assert.strictEqual(afterSeed.sourceIdentity, 'independent build report');
  assert.strictEqual(afterSeed.declaredSourceIdentity, null);
  assert.deepStrictEqual(afterSeed.evidenceRefs, [afterSeed.evidenceRef]);
  assert.strictEqual(afterSeed.uncertainty, null);
  assert.deepStrictEqual(afterSeed.contradictions, []);
  assert.strictEqual(afterSeed.disposition, null);
  assert.strictEqual(afterSeed.revision, 0);
  assert.strictEqual(afterSeed.supersedes, null);
  assert.strictEqual(afterSeed.supersededBy, null);
  assert.strictEqual(afterSeed.confidence, 0);
  assert.strictEqual(afterSeed.attempts, 7);
  assert.deepStrictEqual(afterSeed.usedCaseIds, ['case-keep']);
  assert.deepStrictEqual(afterSeed.applications, []);
  const afterSeedOperation = restored.beginOperation({
    description: 'Persist ACI capture', component: 'aci-store',
    operationKind: 'aci-capture', tags: ['persistence'],
    includeCandidates: true });
  assert.strictEqual(afterSeedOperation.applyPrevention, false);
  assert.strictEqual(afterSeedOperation.recognized.some(
    (r) => r.lessonId === id), false);
});

t('F1: historical collision preserves usage history and repeated seed is idempotent', () => {
  const source = clr.createLedger();
  source.seedHistorical();
  const state = JSON.parse(JSON.stringify(source.exportState().state));
  const id = 'lesson-signal-demotion-2026-12-21';
  const forged = state.lessons[id];
  forged.title = 'collision';
  forged.prevention = 'collision';
  forged.attempts = 11;
  forged.usedCaseIds = ['used-a', 'used-b'];
  forged.applications = [];
  state.lessonsDigest = clr.hash(clr.stableStringify(state.lessons));
  const restored = clr.createLedger();
  assert.strictEqual(restored.importState(state).ok, true);
  assert.strictEqual(restored.seedHistorical().seeded.length, 1);
  const once = JSON.parse(JSON.stringify(restored._lessons()[id]));
  assert.strictEqual(restored.seedHistorical().seeded.length, 0);
  const twice = restored._lessons()[id];
  assert.strictEqual(restored.status().events, source.status().events + 1);
  assert.strictEqual(twice.attempts, 11);
  assert.deepStrictEqual(twice.usedCaseIds, ['used-a', 'used-b']);
  assert.deepStrictEqual(twice.applications, []);
  assert.deepStrictEqual(twice.prescriptionActions, []);
  assert.deepStrictEqual(twice.trigger, null);
  assert.strictEqual(twice.failureClass, null);
  assert.strictEqual(twice.sourceIdentity, 'independent build report');
  assert.deepStrictEqual(twice, once);
});


t('F2: append validation rejects oversized event detail without ledger damage', () => {
  const l = clr.createLedger();
  const before = l.status().events;
  const rejected = l.capture({ category: 'scan', title: 'Oversized detail',
    detail: 'x'.repeat(2001), component: 'test', tags: [],
    outcome: 'neutral' });
  assert.strictEqual(rejected.ok, false);
  assert.strictEqual(l.status().events, before);
  assert.strictEqual(l.status().chainValid, true);
  const roundTrip = clr.createLedger();
  assert.strictEqual(roundTrip.importState(l.exportState().state).ok, true);
});

t('F2: 300-character lesson title creates a verifiable bounded event', () => {
  const l = clr.createLedger();
  const title = 'T'.repeat(300);
  const proposed = l.proposeLesson({ id: 'f2-max-title',
    title, prevention: 'Keep event records within the verifier limits.',
    tags: [] });
  assert.strictEqual(proposed.ok, true);
  assert.strictEqual(proposed.lesson.title, title);
  const state = l.exportState().state;
  assert.strictEqual(state.events[state.events.length - 1].title,
    'Lesson proposed');
  assert.strictEqual(l.status().chainValid, true);
  const roundTrip = clr.createLedger();
  assert.strictEqual(roundTrip.importState(state).ok, true);
});

t('F2: operation at 50,000-event cap refuses without appending or corrupting export', () => {
  const l = clr.createLedger();
  for (let i = 0; i < 50000; i++) {
    const result = l.capture({ category: 'scan',
      title: 'cap-' + i, detail: 'valid event ' + i,
      component: 'f2-cap-test', tags: [], outcome: 'neutral' });
    assert.strictEqual(result.ok, true, 'capture ' + i);
  }
  assert.strictEqual(l.status().events, 50000);
  assert.strictEqual(l.status().chainValid, true);
  const refused = l.beginOperation({ description: 'operation after cap',
    component: 'f2-cap-test', tags: [] });
  assert.strictEqual(refused.ok, false);
  assert.match(refused.reason, /event cap reached/);
  assert.strictEqual(l.status().events, 50000);
  assert.strictEqual(l.status().chainValid, true);
  const exported = l.exportState().state;
  assert.strictEqual(exported.events.length, 50000);
  const restored = clr.createLedger();
  assert.strictEqual(restored.importState(exported).ok, true);
  assert.strictEqual(restored.status().events, 50000);
  assert.strictEqual(restored.status().chainValid, true);
});


function f3ImportFixture(tags, contradictions) {
  const source = clr.createLedger();
  source.capture({ category: 'scan', title: 'fixture', detail: 'fixture' });
  const state = JSON.parse(JSON.stringify(source.exportState().state));
  state.lessons = { 'f3-fixture': {
    id: 'f3-fixture', title: 'F3 fixture',
    prevention: 'Preserve evidence normalization loss.',
    stage: 'proposed', tags, contradictions,
    applications: [], supportEpisodeIds: []
  } };
  state.lessonsDigest = clr.hash(clr.stableStringify(state.lessons));
  return state;
}

t('F3: invalid tags are explicitly reported as dropped', () => {
  const state = f3ImportFixture(['valid', 'x'.repeat(121)], []);
  const result = clr.createLedger().importState(state);
  assert.strictEqual(result.ok, true);
  assert.ok(result.importReport.tagsDropped.includes('f3-fixture'));
  assert.strictEqual(result.importReport.summary.tagsDropped, 1);
  assert.deepStrictEqual(
    clr.createLedger().importState(state).ok, true);
});

t('F3: invalid contradictions are explicitly reported as dropped', () => {
  const state = f3ImportFixture([], ['x'.repeat(301)]);
  const result = clr.createLedger().importState(state);
  assert.strictEqual(result.ok, true);
  assert.ok(result.importReport.contradictionsDropped.includes('f3-fixture'));
  assert.strictEqual(result.importReport.summary.contradictionsDropped, 1);
});

t('F3: valid evidence, empty arrays, and valid duplicates are not false-positive losses', () => {
  const valid = f3ImportFixture(['tag-a', 'tag-b'], ['ref-a', 'ref-b']);
  const result = clr.createLedger().importState(valid);
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(result.importReport.tagsDropped, []);
  assert.deepStrictEqual(result.importReport.contradictionsDropped, []);
  assert.strictEqual(result.importReport.summary.tagsDropped, 0);
  assert.strictEqual(result.importReport.summary.contradictionsDropped, 0);

  const empty = f3ImportFixture([], []);
  const emptyResult = clr.createLedger().importState(empty);
  assert.strictEqual(emptyResult.ok, true);
  assert.deepStrictEqual(emptyResult.importReport.tagsDropped, []);
  assert.deepStrictEqual(emptyResult.importReport.contradictionsDropped, []);
});

function f4Application(id, outcome, at) {
  return { idempotencyKey: id, at, context: 'merge fixture ' + id,
    success: outcome === 'success', outcome,
    actionsTaken: [], baselineActions: [], evidenceRefs: [] };
}
function f4State(applications) {
  return { version: 'clr-v1', events: [], length: 0, head: 'genesis',
    lessons: { 'f4-fixture': {
      id: 'f4-fixture', title: 'F4 fixture',
      prevention: 'Preserve negative evidence during merge.',
      stage: 'proposed', attempts: 0, usedCaseIds: [],
      supportEpisodeIds: ['episode-fixture'],
      applications, failureClass: null, prescriptionActions: [],
      trigger: null, evidenceRefs: [], contradictions: [],
      disposition: null, revision: 0, confidence: 0
    } }, episodes: [] };
}

t('F4: rival successes cannot evict local failure; loss is hash-chained', () => {
  const rivalApps = [];
  for (let i = 0; i < 1000; i++)
    rivalApps.push(f4Application('r-' + i, 'success',
      new Date(Date.UTC(2026, 0, 1, 0, i % 60, i % 60)).toISOString()));
  const localFailure = f4Application('local-failure', 'failure',
    '2026-12-20T00:00:00.000Z');
  const merged = clr.mergeLedgerStates(
    f4State([]), f4State([localFailure]), f4State(rivalApps));
  assert.strictEqual(merged.refused, undefined);
  const apps = merged.state.lessons['f4-fixture'].applications;
  assert.strictEqual(apps.length, 1000);
  assert.ok(apps.some(a => a.idempotencyKey === 'local-failure'));
  assert.strictEqual(apps.filter(a => a.outcome === 'failure').length, 1);
  const loss = merged.conflictDetails.find(x => x.lessonId === 'f4-fixture');
  assert.strictEqual(loss.droppedTotal, 1);
  assert.strictEqual(loss.droppedFailures, 0);
  assert.strictEqual(loss.retained, 1000);
  const audit = merged.state.events.find(e =>
    e.title === 'CLR merge application truncation');
  assert.ok(audit);
  assert.match(audit.detail, /1 applications not retained/);
  const restored = clr.createLedger();
  const imported = restored.importState(merged.state);
  assert.strictEqual(imported.ok, true);
  assert.strictEqual(restored.status().chainValid, true);
});

t('F4: failures are prioritised up to the cap and overflow is disclosed', () => {
  const failures = [], successes = [];
  for (let i = 0; i < 1200; i++)
    failures.push(f4Application('f-' + i, 'failure',
      new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString()));
  for (let i = 0; i < 200; i++)
    successes.push(f4Application('s-' + i, 'success',
      new Date(Date.UTC(2026, 1, 1) + i * 1000).toISOString()));
  const merged = clr.mergeLedgerStates(
    f4State([]), f4State(failures), f4State(successes));
  const apps = merged.state.lessons['f4-fixture'].applications;
  assert.strictEqual(apps.length, 1000);
  assert.strictEqual(apps.filter(a => a.outcome === 'failure').length, 1000);
  assert.strictEqual(apps.filter(a => a.outcome === 'success').length, 0);
  const loss = merged.conflictDetails.find(x => x.lessonId === 'f4-fixture');
  assert.strictEqual(loss.droppedTotal, 400);
  assert.strictEqual(loss.droppedFailures, 200);
  assert.strictEqual(loss.retained, 1000);
  assert.ok(merged.state.events.some(e =>
    /400 applications not retained \(200 failure records\)/.test(e.detail)));
});

t('F4: deduplication precedes cap and under-cap merge creates no loss event', () => {
  const duplicate = f4Application('same-key', 'failure',
    '2026-12-20T00:00:00.000Z');
  const merged = clr.mergeLedgerStates(
    f4State([]), f4State([duplicate]), f4State([duplicate]));
  assert.strictEqual(merged.state.lessons['f4-fixture'].applications.length, 1);
  assert.strictEqual(merged.state.events.length, 0);
  assert.strictEqual(merged.conflictDetails[0].duplicatesDropped, 1);
});

t('F4: merge retention order is deterministic for identical inputs', () => {
  const rival = [], ours = [];
  for (let i = 0; i < 700; i++)
    rival.push(f4Application('r-' + i, i % 3 === 0 ? 'failure' : 'success',
      new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString()));
  for (let i = 0; i < 700; i++)
    ours.push(f4Application('o-' + i, i % 4 === 0 ? 'failure' : 'success',
      new Date(Date.UTC(2026, 1, 1) + i * 1000).toISOString()));
  const a = clr.mergeLedgerStates(f4State([]), f4State(ours), f4State(rival));
  const b = clr.mergeLedgerStates(f4State([]), f4State(ours), f4State(rival));
  assert.deepStrictEqual(a.state.lessons['f4-fixture'].applications,
    b.state.lessons['f4-fixture'].applications);
  assert.deepStrictEqual(a.conflictDetails, b.conflictDetails);
});

console.log(n + ' resilience tests passed');
