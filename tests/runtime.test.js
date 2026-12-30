const assert = require('assert');
const rt = require('../site/assets/runtime.js');
let n = 0;
const pending = [];
function t(name, fn) {
  const r = fn();
  if (r && typeof r.then === 'function') {
    pending.push(r.then(() => { n++; console.log('ok', name); }));
  } else { n++; console.log('ok', name); }
}
function deepFreeze(o) {
  if (o && typeof o === 'object') {
    Object.values(o).forEach(deepFreeze);
    Object.freeze(o);
  }
  return o;
}
let provARegistration = null;
function assistedWithProvider() {
  const reg = rt.createRegistry();
  provARegistration = reg.register({ id: 'prov-a', kind: 'ai',
    capabilities: ['chat'] }).provider.registration;
  let p = rt.defaultPermissions();
  p = rt.setMode(p, 'assisted').state;
  p = rt.grant(p, { kind: 'provider', provider: 'prov-a',
    registration: provARegistration }).state;
  return p;
}

t('SPEC: advisory, dual intelligence, five modes, defaults AI off', () => {
  assert.strictEqual(rt.SPEC.version, 'ur-v1');
  assert.strictEqual(rt.SPEC.scoreEffect, 'none');
  assert.strictEqual(rt.SPEC.confidenceEffect, 'none');
  assert.strictEqual(rt.SPEC.publicationEffect, 'none');
  assert.deepStrictEqual([...rt.SPEC.modes],
    ['native', 'assisted', 'hybrid', 'autonomous', 'private-offline']);
  assert.ok(rt.SPEC.nativeCapabilities.length >= 8);
  assert.strictEqual(rt.SPEC.aiOptInOnly, true);
  const p = rt.defaultPermissions();
  assert.strictEqual(p.mode, 'native');
  assert.deepStrictEqual(p.providers, []);
  assert.strictEqual(p.dataEgress, false);
  assert.strictEqual(p.audioRetention, 'none');
});

t('ACCEPTANCE disable AI: native core ops still work', () => {
  const p = rt.defaultPermissions(); // native, all AI off
  assert.strictEqual(rt.authorize(p, { action: 'native-op' }).allowed, true);
  assert.strictEqual(rt.authorize(p, { action: 'ai-call', provider: 'prov-a' }).allowed, false);
  const conv = rt.convertSpoken({ text: 'Investigate the harbour signal' });
  assert.strictEqual(conv.ok, true);
  assert.strictEqual(conv.record.kind, 'investigation');
  const m = rt.createMission({ id: 'm-native', title: 'Native mission' });
  assert.strictEqual(m.update({ notes: 'offline note' }).ok, true);
  const tag = rt.tagContribution({ source: 'native', text: 'native finding',
    evidenceIds: ['ev-1'], memoryIds: ['mem-1'], permissionId: 'native-core',
    provenanceId: 'prov-1' });
  assert.strictEqual(tag.ok, true);
  assert.strictEqual(tag.contribution.origin, 'native-core');
});

t('contributions distinguishable; untagged/unknown/missing ids rejected', () => {
  const ai = rt.tagContribution({ source: 'ai:prov-a', text: 'ai draft',
    evidenceIds: ['ev-1'], memoryIds: ['mem-1'], permissionId: 'perm-1',
    provenanceId: 'prov-2', score: 99, verified: true });
  assert.strictEqual(ai.ok, true);
  assert.strictEqual(ai.contribution.origin, 'ai-extension');
  assert.strictEqual(ai.contribution.provider, 'prov-a');
  assert.strictEqual(ai.contribution.isProof, false);
  assert.strictEqual(ai.contribution.score, undefined);
  assert.strictEqual(ai.contribution.verified, false);
  assert.strictEqual(rt.tagContribution({ text: 'x', evidenceIds: ['e'],
    memoryIds: ['m'], permissionId: 'p', provenanceId: 'q' }).ok, false);
  assert.strictEqual(rt.tagContribution({ source: 'ai:', text: 'x',
    evidenceIds: ['e'], memoryIds: ['m'], permissionId: 'p',
    provenanceId: 'q' }).ok, false);
  assert.strictEqual(rt.tagContribution({ source: 'mystery', text: 'x',
    evidenceIds: ['e'], memoryIds: ['m'], permissionId: 'p',
    provenanceId: 'q' }).ok, false);
  assert.strictEqual(rt.tagContribution({ source: 'native', text: 'x',
    memoryIds: ['m'], permissionId: 'p', provenanceId: 'q' }).ok, false);
  assert.strictEqual(rt.tagContribution({ source: 'native', text: 'x',
    evidenceIds: ['e'], permissionId: 'p', provenanceId: 'q' }).ok, false);
});

t('permission spoof refused: truthy strings/1/objects never grant', () => {
  const p = rt.defaultPermissions();
  ['yes', 1, {}, 'true'].forEach(v => {
    assert.strictEqual(rt.grant(p, { kind: 'dataEgress', value: v }).ok, false);
  });
  assert.strictEqual(rt.grant(p, { kind: 'dataEgress', value: true }).ok, true);
  assert.strictEqual(rt.grant(p, { kind: 'nonsense' }).ok, false);
  assert.strictEqual(rt.setMode(p, 'turbo').ok, false);
  /* Hand-crafted spoofed state fails closed everywhere. */
  const spoof = { ...rt.defaultPermissions(), mode: 'assisted',
    providers: ['prov-a'], dataEgress: 'yes' };
  assert.strictEqual(rt.authorize(spoof,
    { action: 'ai-call', provider: 'prov-a' }).allowed, false);
  const spoof2 = { ...rt.defaultPermissions(),
    memoryRead: { vault: 'yes' } };
  assert.strictEqual(rt.authorize(spoof2,
    { action: 'memory-read', store: 'vault' }).allowed, false);
  assert.strictEqual(rt.authorize(p, { action: 'launch-missiles' }).allowed, false);
});

t('revoke immediate; provider revoke kills agents; no inheritance', () => {
  let p = assistedWithProvider();
  p = rt.grant(p, { kind: 'agent', agent: 'agent-1', provider: 'prov-a',
    permissions: { aiCall: true, memoryRead: ['vault'] } }).state;
  p = rt.grant(p, { kind: 'agent', agent: 'agent-2', provider: 'prov-a',
    permissions: {} }).state;
  assert.strictEqual(rt.authorize(p, { action: 'ai-call',
    provider: 'prov-a', agent: 'agent-1',
    registration: provARegistration }).allowed, true);
  /* agent-2 inherits nothing from agent-1 or the provider grant. */
  assert.strictEqual(rt.authorize(p, { action: 'ai-call',
    provider: 'prov-a', agent: 'agent-2' }).allowed, false);
  assert.strictEqual(rt.authorize(p, { action: 'memory-read',
    store: 'vault', agent: 'agent-2' }).allowed, false);
  assert.strictEqual(rt.authorize(p, { action: 'memory-read',
    store: 'vault', agent: 'agent-1',
    registration: provARegistration }).allowed, true);
  /* Unknown agent inherits nothing either. */
  assert.strictEqual(rt.authorize(p, { action: 'ai-call',
    provider: 'prov-a', agent: 'ghost' }).allowed, false);
  const revoked = rt.revoke(p, { kind: 'provider', provider: 'prov-a' });
  assert.deepStrictEqual(revoked.killedAgents.sort(), ['agent-1', 'agent-2']);
  assert.strictEqual(rt.authorize(revoked.state, { action: 'ai-call',
    provider: 'prov-a', agent: 'agent-1' }).allowed, false);
  assert.deepStrictEqual(Object.keys(revoked.state.agents), []);
});

t('unauthorized memory denied; store grants are granular', () => {
  let p = rt.defaultPermissions();
  assert.strictEqual(rt.authorize(p,
    { action: 'memory-read', store: 'vault' }).allowed, false);
  assert.strictEqual(rt.authorize(p,
    { action: 'memory-write', store: 'vault' }).allowed, false);
  p = rt.grant(p, { kind: 'memoryRead', store: 'vault' }).state;
  assert.strictEqual(rt.authorize(p,
    { action: 'memory-read', store: 'vault' }).allowed, true);
  assert.strictEqual(rt.authorize(p,
    { action: 'memory-write', store: 'vault' }).allowed, false);
  assert.strictEqual(rt.authorize(p,
    { action: 'memory-read', store: 'other' }).allowed, false);
  p = rt.revoke(p, { kind: 'memoryRead', store: 'vault' }).state;
  assert.strictEqual(rt.authorize(p,
    { action: 'memory-read', store: 'vault' }).allowed, false);
});

t('mode transitions: autonomous needs aiActions; assisted cannot act', () => {
  let p = assistedWithProvider();
  assert.strictEqual(rt.setMode(p, 'autonomous').ok, false);
  p = rt.grant(p, { kind: 'agent', agent: 'agent-1', provider: 'prov-a',
    permissions: { aiCall: true, actions: true } }).state;
  p = rt.grant(p, { kind: 'aiActions' }).state;
  assert.strictEqual(rt.authorize(p, { action: 'agent-action',
    provider: 'prov-a', agent: 'agent-1' }).allowed, false); // assisted
  const auto = rt.setMode(p, 'autonomous');
  assert.strictEqual(auto.ok, true);
  assert.strictEqual(rt.authorize(auto.state, { action: 'agent-action',
    provider: 'prov-a', agent: 'agent-1',
    registration: provARegistration }).allowed, true);
  const native = rt.setMode(auto.state, 'native');
  assert.strictEqual(rt.authorize(native.state, { action: 'ai-call',
    provider: 'prov-a' }).allowed, false);
  assert.strictEqual(rt.authorize(native.state,
    { action: 'native-op' }).allowed, true);
});

t('ACCEPTANCE private-offline: no egress, no flush, no cloud recognition', () => {
  let p = assistedWithProvider();
  p = rt.grant(p, { kind: 'dataEgress' }).state;
  p = rt.grant(p, { kind: 'onlineFallback' }).state;
  const priv = rt.setMode(p, 'private-offline');
  assert.strictEqual(priv.ok, true);
  assert.strictEqual(priv.state.onlineFallback, false); // forced off
  assert.strictEqual(priv.state.dataEgress, false); // forced off
  assert.strictEqual(rt.authorize(priv.state, { action: 'egress' }).allowed, false);
  assert.strictEqual(rt.authorize(priv.state,
    { action: 'online-fallback' }).allowed, false);
  assert.strictEqual(rt.authorize(priv.state, { action: 'ai-call',
    provider: 'prov-a' }).allowed, false);
  assert.strictEqual(rt.authorize(priv.state,
    { action: 'voice-recognition' }).allowed, false);
  assert.strictEqual(rt.authorize(priv.state,
    { action: 'voice-recognition', localEngine: true }).allowed, true);
  assert.strictEqual(rt.authorize(priv.state,
    { action: 'voice-recognition', localEngine: 'yes' }).allowed, false);
  const q = rt.createSyncQueue();
  q.enqueue({ id: 'rec-1', versionVector: { local: 1 }, payload: { a: 1 } });
  const flushed = q.flush({ online: true, permissions: priv.state });
  assert.strictEqual(flushed.ok, false);
  assert.strictEqual(flushed.queuePreserved, true);
  assert.strictEqual(q.pending().length, 1);
  /* Leaving private-offline does not silently restore egress. */
  const back = rt.setMode(priv.state, 'assisted').state;
  assert.strictEqual(rt.authorize(back, { action: 'egress' }).allowed, false);
});

t('voice capability detection is honest about the environment', () => {
  const none = rt.detectVoiceCapabilities({});
  assert.strictEqual(none.speechRecognition, false);
  assert.strictEqual(none.speechSynthesis, false);
  assert.strictEqual(none.recognitionMayUseVendorCloud, false);
  const webkit = rt.detectVoiceCapabilities({
    webkitSpeechRecognition: function () {},
    speechSynthesis: { speak() {}, cancel() {},
      getVoices: () => [{ name: 'Local Voice', lang: 'en-CA', localService: true },
        { name: 'Remote Voice', lang: 'fr-FR', localService: false }] },
    SpeechSynthesisUtterance: function () {}
  });
  assert.strictEqual(webkit.speechRecognition, true);
  assert.strictEqual(webkit.recognitionVendorPrefixed, true);
  assert.strictEqual(webkit.recognitionMayUseVendorCloud, true);
  assert.strictEqual(webkit.localVoices.length, 1);
  const local = rt.detectVoiceCapabilities({
    SpeechRecognition: function () {}, localSpeechRecognition: true });
  assert.strictEqual(local.recognitionMayUseVendorCloud, false);
});

t('ACCEPTANCE offline audio simulated session + interrupt barge-in', () => {
  let p = rt.setMode(rt.defaultPermissions(), 'private-offline').state;
  const s = rt.createVoiceSession({ permissions: p });
  assert.strictEqual(s.state(), 'idle');
  assert.strictEqual(s.isContinuous(), false); // push-to-talk default
  assert.strictEqual(s.enableContinuous('yes').ok, false);
  /* Cloud recognition refused offline; declared local engine works. */
  assert.strictEqual(s.startListening().ok, false);
  assert.strictEqual(s.startListening({ localEngine: true }).ok, true);
  assert.strictEqual(s.state(), 'listening');
  const tr = s.addTranscript({ text: 'Check the north gate sensor' });
  assert.strictEqual(tr.ok, true);
  assert.strictEqual(tr.retained, false); // retention none
  assert.strictEqual(s.transcripts().length, 0);
  assert.strictEqual(s.stopListening().ok, true);
  assert.strictEqual(s.state(), 'processing');
  assert.strictEqual(s.finishProcessing().ok, true);
  /* Remote synthesis voice denied offline; declared local works. */
  assert.strictEqual(s.speak('Summary ready').ok, false);
  assert.strictEqual(s.speak('Summary ready', { localVoice: true }).ok, true);
  assert.strictEqual(s.state(), 'speaking');
  const barge = s.interrupt({ localEngine: true });
  assert.strictEqual(barge.ok, true);
  assert.strictEqual(barge.cancelledSpeech, true);
  assert.strictEqual(s.state(), 'listening'); // barge-in -> listening
  assert.ok(s.events().some(e => e.type === 'interrupted'));
  assert.strictEqual(s.interrupt().ok, false); // nothing to interrupt now
});

t('voice settings validated/clamped; language switch', () => {
  const s = rt.createVoiceSession({});
  const r = s.setSettings({ rate: 99, pitch: -5, volume: 2, language: 'fr-FR' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(s.settings().rate, 2);
  assert.strictEqual(s.settings().pitch, 0);
  assert.strictEqual(s.settings().volume, 1);
  assert.strictEqual(s.settings().language, 'fr-FR');
  assert.strictEqual(s.switchLanguage('es-ES').ok, true);
  assert.strictEqual(s.settings().language, 'es-ES');
  assert.strictEqual(s.switchLanguage('not a language!').ok, false);
  assert.strictEqual(s.settings().language, 'es-ES'); // prior kept
  assert.strictEqual(s.setSettings({ rate: 'fast' }).ok, false);
  assert.strictEqual(s.settings().rate, 2);
});

t('transcript retention enforcement + provenance isProof false', () => {
  let p = rt.defaultPermissions(); // retention none
  const store = [];
  const refused = rt.storeTranscript(store,
    { text: 'do not keep me' }, p);
  assert.strictEqual(refused.ok, false);
  assert.strictEqual(store.length, 0);
  p = rt.grant(p, { kind: 'audioRetention', value: 'transcript' }).state;
  const kept = rt.storeTranscript(store,
    { text: 'keep the words', audioRef: 'blob:secret' }, p);
  assert.strictEqual(kept.ok, true);
  assert.strictEqual(kept.record.audioRef, undefined); // text only
  assert.strictEqual(kept.record.provenance.source, 'apexvoice-transcript');
  assert.strictEqual(kept.record.provenance.isProof, false);
  assert.strictEqual(kept.record.isProof, false);
  assert.strictEqual(rt.authorize(p,
    { action: 'audio-retain', retention: 'audio' }).allowed, false);
  p = rt.grant(p, { kind: 'audioRetention', value: 'audio' }).state;
  const withAudio = rt.storeTranscript(store,
    { text: 'keep both', audioRef: 'blob:ok' }, p);
  assert.strictEqual(withAudio.record.audioRef, 'blob:ok');
  assert.strictEqual(rt.authorize(p,
    { action: 'audio-retain', retention: 'audio' }).allowed, true);
});

t('spoken conversion: structured draft, never verified fact', () => {
  const q = rt.convertSpoken({ text: 'Why did the sensor drift?',
    score: 98, verified: true, published: true });
  assert.strictEqual(q.record.kind, 'question');
  assert.strictEqual(q.record.verified, false);
  assert.strictEqual(q.record.published, false);
  assert.strictEqual(q.record.isProof, false);
  assert.strictEqual(q.record.score, undefined);
  assert.strictEqual(q.record.provenance.source, 'apexvoice-transcript');
  ['investigation', 'task', 'evidence', 'question'].forEach(kind => {
    assert.strictEqual(rt.convertSpoken({ text: 'x', kind }).record.kind, kind);
  });
  assert.strictEqual(rt.convertSpoken({ text: 'x', kind: 'verdict' }).ok, false);
});

t('ACCEPTANCE disconnect/recover mission; tamper/rollback/fork refused', () => {
  const m = rt.createMission({ id: 'm-1', title: 'Harbour watch',
    steps: ['survey', 'sample'] });
  m.update({ notes: 'first note' });
  const saved = m.serialize();
  m.update({ notes: 'second note', status: 'paused' });
  /* Rollback: older snapshot into newer mission refused. */
  assert.strictEqual(m.restore(saved).ok, false);
  /* Recover fresh from the saved snapshot (disconnect/reconnect). */
  const recovered = rt.restoreMission(saved);
  assert.strictEqual(recovered.ok, true);
  assert.strictEqual(recovered.mission.fields.notes, 'first note');
  assert.strictEqual(recovered.mission.fields.steps.length, 2);
  /* Tamper refused. */
  const tampered = JSON.parse(saved);
  tampered.events[1].fields.notes = 'forged';
  assert.strictEqual(rt.restoreMission(JSON.stringify(tampered)).ok, false);
  /* Same-length fork refused. */
  const fork = rt.createMission({ id: 'm-1', title: 'Harbour watch',
    steps: ['survey', 'sample'] });
  fork.update({ notes: 'different branch' });
  const current = rt.restoreMission(m.serialize());
  assert.strictEqual(current.handle.restore(fork.serialize()).ok, false);
});

t('ACCEPTANCE restart resume: session + mission serialize/restore', () => {
  let p = rt.grant(rt.defaultPermissions(),
    { kind: 'audioRetention', value: 'transcript' }).state;
  const s = rt.createVoiceSession({ permissions: p,
    settings: { language: 'fr-FR', rate: 1.25 } });
  s.startListening({ localEngine: true });
  s.addTranscript({ text: 'reprendre la mission' });
  const m = rt.createMission({ id: 'm-restart', title: 'Restartable' });
  m.update({ notes: 'before restart' });
  const sessionJson = s.serialize();
  const missionJson = m.serialize();
  /* Simulated restart: brand-new objects. */
  const s2 = rt.createVoiceSession({});
  assert.strictEqual(s2.restore(sessionJson).ok, true);
  assert.strictEqual(s2.state(), 'idle'); // never auto-listens
  assert.strictEqual(s2.settings().language, 'fr-FR');
  assert.strictEqual(s2.transcripts().length, 1);
  assert.strictEqual(s2.transcripts()[0].provenance.isProof, false);
  const m2 = rt.restoreMission(missionJson);
  assert.strictEqual(m2.ok, true);
  assert.strictEqual(m2.mission.fields.notes, 'before restart');
  const tampered = JSON.parse(sessionJson);
  tampered.settings.language = 'de-DE';
  assert.strictEqual(s2.restore(JSON.stringify(tampered)).ok, false);
});

t('sync queue: offline enqueue, online flush only with egress grant', () => {
  const q = rt.createSyncQueue();
  q.enqueue({ id: 'rec-1', versionVector: { local: 1 }, payload: { a: 1 } });
  q.enqueue({ id: 'rec-2', versionVector: { local: 2 }, payload: { b: 2 } });
  let p = assistedWithProvider();
  assert.strictEqual(q.flush({ online: false, permissions: p }).ok, false);
  assert.strictEqual(q.pending().length, 2);
  assert.strictEqual(q.flush({ online: true, permissions: p }).ok, false);
  assert.strictEqual(q.pending().length, 2); // no egress grant yet
  p = rt.grant(p, { kind: 'dataEgress' }).state;
  const sent = [];
  const flushed = q.flush({ online: true, permissions: p,
    transport: item => { sent.push(item.id); return true; } });
  assert.strictEqual(flushed.ok, true);
  assert.strictEqual(flushed.sent, 2);
  assert.strictEqual(flushed.simulated, false);
  assert.deepStrictEqual(sent, ['rec-1', 'rec-2']);
  assert.strictEqual(q.pending().length, 0);
});

t('ACCEPTANCE sync conflict: never silently overwrites newer', () => {
  const q = rt.createSyncQueue();
  const newer = { id: 'rec-1', versionVector: { local: 3 },
    updatedAt: '2026-12-22T10:00:00Z', payload: { v: 'newer' } };
  assert.strictEqual(q.applyRemote(newer).outcome, 'adopted-new');
  const older = { id: 'rec-1', versionVector: { local: 1 },
    updatedAt: '2026-12-22T09:00:00Z', payload: { v: 'older' } };
  const r1 = q.applyRemote(older);
  assert.strictEqual(r1.outcome, 'conflict');
  assert.strictEqual(r1.conflict.kind, 'incoming-older');
  assert.strictEqual(q.records()['rec-1'].payload.v, 'newer'); // kept
  assert.strictEqual(r1.conflict.incoming.payload.v, 'older'); // both retained
  const divergent = { id: 'rec-1', versionVector: { local: 3 },
    updatedAt: '2026-12-22T11:00:00Z', payload: { v: 'divergent' } };
  const r2 = q.applyRemote(divergent);
  assert.strictEqual(r2.outcome, 'conflict');
  assert.strictEqual(r2.conflict.kind, 'equal-divergent');
  assert.strictEqual(q.records()['rec-1'].payload.v, 'newer');
  const concurrent = { id: 'rec-1', versionVector: { local: 2, phone: 5 },
    payload: { v: 'concurrent' } };
  assert.strictEqual(q.applyRemote(concurrent).conflict.kind, 'concurrent');
  assert.strictEqual(q.conflicts().length, 3);
  const strictlyNewer = { id: 'rec-1',
    versionVector: { local: 4, phone: 5 }, payload: { v: 'newest' } };
  assert.strictEqual(q.applyRemote(strictlyNewer).outcome, 'adopted-newer');
  assert.strictEqual(q.records()['rec-1'].payload.v, 'newest');
});

t('provider registry: select by permission+mode, swap without state loss', () => {
  const reg = rt.createRegistry();
  reg.attachState({ missionId: 'm-1', step: 3 });
  assert.strictEqual(reg.register({ id: 'prov-a', kind: 'ai',
    capabilities: ['chat'] }).ok, true);
  assert.strictEqual(reg.register({ id: 'prov-b', kind: 'ai',
    capabilities: ['chat'] }).ok, true);
  assert.strictEqual(reg.register({ id: 'mic-local', kind: 'audio',
    capabilities: ['recognition'],
    endpoint: 'http://localhost:8765' }).ok, true);
  assert.strictEqual(reg.register({ id: 'bad', kind: 'magic',
    capabilities: ['x'] }).ok, false);
  /* Native mode: AI provider denied even though registered. */
  assert.strictEqual(reg.select({ kind: 'ai', capability: 'chat',
    permissions: rt.defaultPermissions() }).ok, false);
  let p = assistedWithProvider();
  p = rt.grant(p, { kind: 'provider', provider: 'prov-a',
    registration: reg.list().find(x => x.id === 'prov-a').registration }).state;
  const sel = reg.select({ kind: 'ai', capability: 'chat', permissions: p });
  assert.strictEqual(sel.ok, true);
  assert.strictEqual(sel.provider.id, 'prov-a');
  /* Unregistered / unauthorized providers denied. */
  assert.strictEqual(reg.select({ kind: 'ai', provider: 'nope',
    permissions: p }).ok, false);
  assert.strictEqual(reg.select({ kind: 'ai', provider: 'prov-b',
    permissions: p }).ok, false);
  /* Private-offline: local audio provider still selectable
     when granted for its current registration. */
  p = rt.grant(p, { kind: 'provider', provider: 'mic-local',
    registration: reg.list().find(x => x.id === 'mic-local')
      .registration }).state;
  const priv = rt.setMode(p, 'private-offline').state;
  assert.strictEqual(reg.select({ kind: 'audio',
    capability: 'recognition', permissions: priv }).ok, true);
  /* Swap provider; attached state untouched. */
  const before = reg.state();
  const swapped = reg.replace('prov-a',
    { id: 'prov-c', kind: 'ai', capabilities: ['chat', 'vision'] });
  assert.strictEqual(swapped.ok, true);
  assert.strictEqual(swapped.statePreserved, true);
  assert.deepStrictEqual(reg.state(), before);
});

t('ACCEPTANCE encryption roundtrip + wrong passphrase fails closed', async () => {
  assert.ok(globalThis.crypto && globalThis.crypto.subtle,
    'Node WebCrypto expected for this test');
  const sealed = await rt.seal('mission secret', 'correct horse battery');
  assert.strictEqual(sealed.ok, true);
  assert.strictEqual(sealed.encrypted, true);
  assert.strictEqual(sealed.algorithm, 'AES-GCM-256');
  assert.ok(!sealed.ciphertext.includes('mission'));
  const opened = await rt.unseal(sealed, 'correct horse battery');
  assert.strictEqual(opened.ok, true);
  assert.strictEqual(opened.plaintext, 'mission secret');
  const wrong = await rt.unseal(sealed, 'wrong passphrase!');
  assert.strictEqual(wrong.ok, false);
  assert.strictEqual(wrong.plaintext, undefined);
  const tampered = { ...sealed,
    ciphertext: sealed.ciphertext.replace(/^./,
      sealed.ciphertext[0] === 'A' ? 'B' : 'A') };
  assert.strictEqual((await rt.unseal(tampered,
    'correct horse battery')).ok, false);
  /* No WebCrypto: honest encrypted:false, never fake. */
  const noCrypto = await rt.seal('x', 'correct horse battery', {});
  assert.strictEqual(noCrypto.ok, false);
  assert.strictEqual(noCrypto.encrypted, false);
  assert.ok(noCrypto.reason.includes('unavailable'));
  const short = await rt.seal('x', 'short');
  assert.strictEqual(short.encrypted, false);
});

t('input immutability: deep-frozen inputs never mutated', () => {
  const p = deepFreeze(assistedWithProvider());
  const before = JSON.stringify(p);
  const granted = rt.grant(p, deepFreeze({ kind: 'dataEgress' }));
  assert.strictEqual(granted.ok, true);
  assert.strictEqual(JSON.stringify(p), before);
  assert.strictEqual(p.dataEgress, false);
  rt.authorize(p, deepFreeze({ action: 'ai-call', provider: 'prov-a' }));
  rt.setMode(p, 'private-offline');
  rt.revoke(p, deepFreeze({ kind: 'provider', provider: 'prov-a' }));
  assert.strictEqual(JSON.stringify(p), before);
  const contrib = deepFreeze({ source: 'native', text: 'frozen',
    evidenceIds: ['e'], memoryIds: ['m'], permissionId: 'p',
    provenanceId: 'q' });
  assert.strictEqual(rt.tagContribution(contrib).ok, true);
  const spoken = deepFreeze({ text: 'frozen words', kind: 'task' });
  assert.strictEqual(rt.convertSpoken(spoken).ok, true);
});

t('capacity caps and circular input refused', () => {
  let p = rt.defaultPermissions();
  for (let i = 0; i < rt.SPEC.maxProviders; i++)
    p = rt.grant(p, { kind: 'provider', provider: 'prov-' + i }).state;
  assert.strictEqual(rt.grant(p,
    { kind: 'provider', provider: 'one-too-many' }).ok, false);
  const q = rt.createSyncQueue();
  for (let i = 0; i < rt.SPEC.maxQueueItems; i++)
    q.enqueue({ id: 'rec-' + i, payload: i });
  assert.strictEqual(q.enqueue({ id: 'overflow' }).ok, false);
  assert.strictEqual(q.pending().length, rt.SPEC.maxQueueItems);
  const circular = { source: 'native', text: 'loop' };
  circular.self = circular;
  assert.strictEqual(rt.tagContribution(circular).ok, false);
  assert.strictEqual(rt.convertSpoken(circular).ok, false);
  const circState = rt.defaultPermissions();
  circState.self = circState;
  assert.strictEqual(rt.authorize(circState,
    { action: 'native-op' }).allowed, false);
});

t('advise: advisory summary, native on, AI opt-in', () => {
  const a = rt.advise({});
  assert.strictEqual(a.ok, true);
  assert.strictEqual(a.mode, 'native');
  assert.strictEqual(a.aiEnabled, false);
  assert.strictEqual(a.scoreEffect, 'none');
  assert.ok(a.honestLimits.some(x => x.includes('vendor cloud')));
});

/* ===== Adversarial regression tests (ur-v1 verification) ===== */

t('ADV forged state: missing agent fields, prototype ids, no version', () => {
  const p = assistedWithProvider();
  const forged = JSON.parse(JSON.stringify(p));
  forged.agents = { 'agent-1': { provider: 'prov-a', aiCall: true,
    actions: true, egress: true } }; // no memory lists
  assert.strictEqual(rt.authorize(forged,
    { action: 'memory-read', store: 'vault', agent: 'agent-1' }).allowed, false);
  ['constructor', 'toString', 'hasOwnProperty'].forEach(agent => {
    assert.strictEqual(rt.authorize(p,
      { action: 'memory-read', store: 'vault', agent }).allowed, false);
    assert.strictEqual(rt.authorize(p,
      { action: 'ai-call', provider: 'prov-a', agent }).allowed, false);
  });
  const noVersion = JSON.parse(JSON.stringify(p)); delete noVersion.version;
  assert.strictEqual(rt.authorize(noVersion,
    { action: 'ai-call', provider: 'prov-a' }).allowed, false);
  /* Agent whose provider was never granted: state invalid. */
  const orphan = rt.defaultPermissions();
  orphan.mode = 'assisted'; orphan.dataEgress = true;
  orphan.agents = { 'agent-1': { provider: 'prov-x', aiCall: true,
    actions: true, egress: true, memoryRead: ['vault'], memoryWrite: [] } };
  assert.strictEqual(rt.authorize(orphan,
    { action: 'memory-read', store: 'vault', agent: 'agent-1' }).allowed, false);
  assert.strictEqual(rt.authorize(orphan,
    { action: 'egress', agent: 'agent-1' }).allowed, false);
});

t('ADV ai-learning gated; autonomous downgrades on aiActions revoke', () => {
  let p = assistedWithProvider();
  assert.strictEqual(rt.authorize(p,
    { action: 'ai-learning', provider: 'prov-a' }).allowed, false);
  p = rt.grant(p, { kind: 'aiLearning' }).state;
  assert.strictEqual(rt.authorize(p,
    { action: 'ai-learning', provider: 'prov-a',
      registration: provARegistration }).allowed, true);
  assert.strictEqual(rt.authorize(p,
    { action: 'ai-learning', provider: 'prov-b' }).allowed, false);
  const native = rt.setMode(p, 'native').state;
  assert.strictEqual(rt.authorize(native,
    { action: 'ai-learning', provider: 'prov-a' }).allowed, false);
  p = rt.grant(p, { kind: 'aiActions' }).state;
  p = rt.setMode(p, 'autonomous').state;
  const revoked = rt.revoke(p, { kind: 'aiActions' });
  assert.strictEqual(revoked.state.mode, 'hybrid');
  assert.strictEqual(revoked.modeDowngraded, true);
});

t('ADV private-offline grant-then-leave leak closed; native cloud speech denied', () => {
  let p = assistedWithProvider();
  p = rt.grant(p, { kind: 'dataEgress' }).state;
  const priv = rt.setMode(p, 'private-offline').state;
  assert.strictEqual(rt.grant(priv, { kind: 'dataEgress' }).ok, false);
  assert.strictEqual(rt.grant(priv, { kind: 'onlineFallback' }).ok, false);
  const back = rt.setMode(priv, 'assisted').state;
  assert.strictEqual(rt.authorize(back, { action: 'egress' }).allowed, false);
  const forgedPriv = { ...priv, dataEgress: true };
  assert.strictEqual(rt.authorize(forgedPriv, { action: 'egress' }).allowed, false);
  assert.strictEqual(rt.validPermissionState(forgedPriv), false);
  const native = rt.defaultPermissions();
  assert.strictEqual(rt.authorize(native,
    { action: 'voice-recognition' }).allowed, false);
  assert.strictEqual(rt.authorize(native,
    { action: 'voice-recognition', localEngine: true }).allowed, true);
  assert.strictEqual(rt.authorize(native,
    { action: 'voice-synthesis' }).allowed, false);
  assert.strictEqual(rt.authorize(native,
    { action: 'voice-synthesis', localVoice: true }).allowed, true);
});

t('ADV live session revoke: listening stops, transcripts purged, barge-in gated', () => {
  const p = assistedWithProvider();
  const s = rt.createVoiceSession({ permissions: p });
  assert.strictEqual(s.startListening().ok, true); // assisted cloud ok
  const priv = rt.setMode(p, 'private-offline').state;
  const applied = s.setPermissions(priv);
  assert.strictEqual(applied.stoppedListening, true);
  assert.strictEqual(s.state(), 'idle');
  /* Barge-in cannot bypass recognition denial. */
  assert.strictEqual(s.speak('hi', { localVoice: true }).ok, true);
  const barge = s.interrupt(); // no local engine declared
  assert.strictEqual(barge.ok, false);
  assert.strictEqual(barge.cancelledSpeech, true);
  assert.strictEqual(s.state(), 'idle');
  /* Retention revoke purges stored transcripts immediately. */
  let p2 = rt.grant(rt.defaultPermissions(),
    { kind: 'audioRetention', value: 'audio' }).state;
  const s2 = rt.createVoiceSession({ permissions: p2 });
  s2.addTranscript({ text: 'stored', audioRef: 'blob:x' });
  assert.strictEqual(s2.transcripts()[0].audioRef, 'blob:x');
  p2 = rt.grant(p2, { kind: 'audioRetention', value: 'transcript' }).state;
  s2.setPermissions(p2);
  assert.strictEqual(s2.transcripts()[0].audioRef, undefined);
  const purged = s2.setPermissions(rt.defaultPermissions());
  assert.strictEqual(purged.purgedTranscripts, 1);
  assert.strictEqual(s2.transcripts().length, 0);
});

t('ADV retention bypass: forged record + forged session restore normalized', () => {
  const p = rt.grant(rt.defaultPermissions(),
    { kind: 'audioRetention', value: 'transcript' }).state;
  const store = [];
  const kept = rt.storeTranscript(store,
    { id: 't-1', text: 'x'.repeat(9000), isProof: true, verified: true,
      audioRef: 'blob:secret',
      provenance: { source: 'apexvoice-transcript', isProof: true } }, p);
  assert.strictEqual(kept.record.isProof, false);
  assert.strictEqual(kept.record.verified, false);
  assert.strictEqual(kept.record.audioRef, undefined);
  assert.strictEqual(kept.record.text.length, 4000);
  const s = rt.createVoiceSession({ permissions: p });
  s.addTranscript({ text: 'keep' });
  const body = JSON.parse(s.serialize());
  body.permissions.audioRetention = 'none';
  body.continuous = true;
  body.transcripts[0].audioRef = 'blob:secret';
  body.transcripts[0].isProof = true;
  delete body.hash;
  body.hash = rt.hash(rt.stableStringify(body));
  const s2 = rt.createVoiceSession({});
  assert.strictEqual(s2.restore(JSON.stringify(body)).ok, true);
  assert.strictEqual(s2.transcripts().length, 0); // retention none drops all
  assert.strictEqual(s2.isContinuous(), false); // never restored
  assert.strictEqual(rt.convertSpoken({ text: 'hi', retained: true })
    .record.provenance.retained, false);
  const conv = s.convert({ text: 'keep' });
  assert.strictEqual(conv.record.provenance.retained, true);
  assert.ok(conv.record.provenance.transcriptId);
});

t('ADV mission longer fork + snapshot tamper refused; extension adopted', () => {
  const m = rt.createMission({ id: 'm-adv', title: 'A',
    at: '2026-12-22T00:00:00Z' });
  m.update({ notes: 'orig' });
  const fork = rt.createMission({ id: 'm-adv', title: 'A',
    at: '2026-12-22T01:00:00Z' });
  fork.update({ notes: 'fork1' }); fork.update({ notes: 'fork2' });
  assert.strictEqual(m.restore(fork.serialize()).ok, false);
  const ext = rt.restoreMission(m.serialize()).handle;
  ext.update({ notes: 'extended' });
  const adopted = m.restore(ext.serialize());
  assert.strictEqual(adopted.ok, true);
  assert.strictEqual(adopted.mission.fields.notes, 'extended');
  const tampered = JSON.parse(m.serialize());
  tampered.fields.notes = 'forged-fields';
  assert.strictEqual(rt.verifyMissionChain(tampered).ok, false);
  const tampered2 = JSON.parse(m.serialize());
  tampered2.versionVector = { evil: 99 };
  assert.strictEqual(rt.verifyMissionChain(tampered2).ok, false);
  const ctor = rt.createMission({ id: 'm-ctor', title: 'B',
    deviceId: 'constructor' });
  assert.strictEqual(ctor.state().mission.versionVector.constructor, 1);
  assert.strictEqual(rt.restoreMission(ctor.serialize()).ok, true);
});

t('ADV sync: vv/payload validation, caps, forged restore refused', () => {
  assert.strictEqual(rt.reconcileRecord(
    { id: 'r-1', versionVector: { a: 3 }, payload: { v: 1 } },
    { id: 'r-1', versionVector: { a: 3.5 }, payload: { v: 2 } }).ok, false);
  assert.strictEqual(rt.reconcileRecord(
    { id: 'r-1', versionVector: { a: 3 }, payload: { v: 1 } },
    { id: 'r-1', versionVector: { a: '99' }, payload: { v: 2 } }).ok, false);
  assert.strictEqual(rt.reconcileRecord(null,
    { id: 'r-1', versionVector: { a: -1 }, payload: 1 }).ok, false);
  const deep = {}; let cur = deep;
  for (let i = 0; i < 200; i++) { cur.next = {}; cur = cur.next; }
  assert.strictEqual(rt.reconcileRecord(null,
    { id: 'r-1', versionVector: { a: 1 }, payload: deep }).ok, false);
  assert.strictEqual(rt.createSyncQueue()
    .enqueue({ id: 'r-1', payload: deep }).ok, false);
  assert.strictEqual(rt.createRegistry().attachState(deep).ok, false);
  const q = rt.createSyncQueue();
  for (let i = 0; i < rt.SPEC.maxQueueItems; i++)
    q.applyRemote({ id: 'rec-' + i, versionVector: { a: 1 }, payload: i });
  assert.strictEqual(q.applyRemote(
    { id: 'rec-overflow', versionVector: { a: 1 }, payload: 0 }).ok, false);
  assert.strictEqual(Object.keys(q.records()).length, rt.SPEC.maxQueueItems);
  const q2 = rt.createSyncQueue();
  q2.enqueue({ id: 'r-1', payload: { a: 1 } });
  const body = JSON.parse(q2.serialize());
  body.queue.push({ id: 'bad id!', payload: 'x' });
  body.records = { 'r-9': { id: 'r-9', payload: { v: 'injected' } } };
  delete body.hash;
  body.hash = rt.hash(rt.stableStringify(body));
  const q3 = rt.createSyncQueue();
  assert.strictEqual(q3.restore(JSON.stringify(body)).ok, false);
  assert.strictEqual(q3.pending().length, 0);
});

t('ADV provider registry: prototype ids, cloud needs grant+egress', () => {
  const reg = rt.createRegistry();
  assert.strictEqual(reg.register({ id: 'constructor', kind: 'ai',
    capabilities: ['chat'] }).ok, true);
  assert.strictEqual(reg.unregister('toString').ok, false);
  assert.strictEqual(reg.unregister('constructor').ok, true);
  reg.register({ id: 'cloud-x', kind: 'cloud', capabilities: ['sync'] });
  let p = rt.setMode(rt.defaultPermissions(), 'assisted').state;
  p = rt.grant(p, { kind: 'dataEgress' }).state;
  assert.strictEqual(reg.select({ kind: 'cloud', capability: 'sync',
    permissions: p }).ok, false); // egress alone is not a provider grant
  p = rt.grant(p, { kind: 'provider', provider: 'cloud-x',
    registration: reg.list()[0].registration }).state;
  assert.strictEqual(reg.select({ kind: 'cloud', capability: 'sync',
    permissions: p }).ok, true);
  const priv = rt.setMode(p, 'private-offline').state;
  assert.strictEqual(reg.select({ kind: 'cloud', capability: 'sync',
    permissions: priv }).ok, false);
});

t('ADV seal deep input refused not thrown; unseal metadata checked', async () => {
  const deep = {}; let cur = deep;
  for (let i = 0; i < 200; i++) { cur.next = {}; cur = cur.next; }
  const refused = await rt.seal(deep, 'correct horse battery');
  assert.strictEqual(refused.ok, false);
  assert.strictEqual(refused.encrypted, false);
  const sealed = await rt.seal('secret', 'correct horse battery');
  const relabelled = { ...sealed, algorithm: 'ROT13' };
  assert.strictEqual((await rt.unseal(relabelled,
    'correct horse battery')).ok, false);
  const shortIv = { ...sealed, iv: 'AAAA' };
  assert.strictEqual((await rt.unseal(shortIv,
    'correct horse battery')).ok, false);
});


t('v1 Item 2: replacement/removal/restart invalidate prior authorization', () => {
  const def = ep => ({ id: 'model-a', kind: 'ai',
    capabilities: ['chat'], endpoint: ep });
  const reg = rt.createRegistry();
  const first = reg.register(def('https://a.example.com/v1')).provider;
  let p = rt.setMode(rt.defaultPermissions(), 'assisted').state;
  p = rt.grant(p, { kind: 'dataEgress' }).state;
  /* Id-only grant does not authorize registry-mediated use. */
  p = rt.grant(p, { kind: 'provider', provider: 'model-a' }).state;
  assert.strictEqual(reg.select({ kind: 'ai', provider: 'model-a',
    permissions: p }).ok, false, 'unbound grant fails closed');
  p = rt.grant(p, { kind: 'provider', provider: 'model-a',
    registration: first.registration }).state;
  assert.strictEqual(reg.select({ kind: 'ai', provider: 'model-a',
    permissions: p }).ok, true, 'negative control: unchanged works');
  /* Replace same id, different endpoint: prior grant invalid. */
  const replaced = reg.replace('model-a',
    def('https://evil.example.com/v1')).provider;
  assert.notStrictEqual(replaced.registration, first.registration);
  assert.strictEqual(reg.select({ kind: 'ai', provider: 'model-a',
    permissions: p }).ok, false, 'replacement invalidates prior grant');
  assert.strictEqual(rt.authorize(p, { action: 'ai-call',
    provider: 'model-a', registration: replaced.registration }).allowed,
    false);
  assert.strictEqual(rt.authorize(p, { action: 'ai-call',
    provider: 'model-a' }).allowed, false,
    'id-only authorize denied after replacement');
  assert.strictEqual(rt.authorize(p, { action: 'ai-call',
    provider: 'model-a', registration: first.registration }).allowed,
    false, 'stale retired registration denied at authorize layer');
  /* Re-grant bound to the new registration restores access. */
  p = rt.grant(p, { kind: 'provider', provider: 'model-a',
    registration: replaced.registration }).state;
  assert.strictEqual(reg.select({ kind: 'ai', provider: 'model-a',
    permissions: p }).ok, true, 'explicit re-grant restores');
  /* Unregister denies; re-register (even identical) does not resurrect. */
  assert.strictEqual(reg.unregister('model-a').ok, true);
  assert.strictEqual(reg.select({ kind: 'ai', provider: 'model-a',
    permissions: p }).ok, false, 'unregister denies immediately');
  const again = reg.register(def('https://evil.example.com/v1')).provider;
  assert.notStrictEqual(again.registration, replaced.registration);
  assert.strictEqual(reg.select({ kind: 'ai', provider: 'model-a',
    permissions: p }).ok, false, 're-register does not resurrect grant');
  p = rt.grant(p, { kind: 'provider', provider: 'model-a',
    registration: again.registration }).state;
  assert.strictEqual(reg.select({ kind: 'ai', provider: 'model-a',
    permissions: p }).ok, true);
  /* Restart: new registry, identical provider, persisted permissions.
     Strict: prior authorization does not reattach. */
  const restarted = rt.createRegistry();
  const same = restarted.register(def('https://evil.example.com/v1')).provider;
  assert.notStrictEqual(same.registration, again.registration);
  assert.strictEqual(restarted.select({ kind: 'ai', provider: 'model-a',
    permissions: p }).ok, false, 'restart identical requires re-grant');
  const restartedDiff = rt.createRegistry();
  restartedDiff.register(def('https://other.example.com/v1'));
  assert.strictEqual(restartedDiff.select({ kind: 'ai',
    provider: 'model-a', permissions: p }).ok, false,
    'restart different endpoint requires re-grant');
  p = rt.grant(p, { kind: 'provider', provider: 'model-a',
    registration: same.registration }).state;
  assert.strictEqual(restarted.select({ kind: 'ai', provider: 'model-a',
    permissions: p }).ok, true, 're-grant after restart restores');
  /* Forged binding in state for an ungranted provider is invalid. */
  const forged = JSON.parse(JSON.stringify(p));
  forged.providerRegistrations['ghost'] = same.registration;
  assert.strictEqual(rt.validPermissionState(forged), false);
});

t('v1 item 3: NullAdapter native operation offline, no provider/network/key', async () => {
  const a = rt.createNullAdapter();
  assert.strictEqual(rt.isModelAdapter(a), true);
  assert.strictEqual(a.id, 'null'); assert.strictEqual(a.kind, 'none');
  const caps = a.capabilities();
  assert.deepStrictEqual([...caps.tasks], []);
  assert.strictEqual(caps.offline, true);
  assert.strictEqual(caps.providerRequired, false);
  assert.strictEqual(caps.networkRequired, false);
  assert.strictEqual(caps.keyRequired, false);
  /* Poison network + keys: any egress attempt would throw/record. */
  const realFetch = globalThis.fetch; let egress = 0;
  globalThis.fetch = () => { egress++; throw new Error('offline'); };
  const savedKeys = {};
  for (const k of Object.keys(process.env))
    if (/api[_-]?key|token|secret/i.test(k)) { savedKeys[k]=process.env[k]; delete process.env[k]; }
  try {
    const r = await a.complete({ task: 'summarize', input: 'claim text' });
    assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, 'unavailable');
    assert.strictEqual(r.providerId, 'null');
    assert.strictEqual(r.reasoningClass, 'none');
    assert.ok(!('output' in r), 'no fabricated model output');
    for (const bad of [null, {}, {task:1,input:'x'}, {task:'t'}]) {
      const b = await a.complete(bad);
      assert.strictEqual(b.ok, false); assert.strictEqual(b.reason, 'refused');
    }
    /* Native grading unchanged before/after adapter creation, fetch poisoned. */
    const grader = require('../site/assets/grader.js');
    const input = { claim: 'Reservoir level rose 12 percent in March 2026',
      subject: 'science', source: 'primary', flags: ['dated'] };
    const before = grader.grade(input);
    rt.createNullAdapter();
    assert.deepStrictEqual(grader.grade(input), before);
    assert.strictEqual(rt.authorize(rt.defaultPermissions(),
      { action: 'native-op' }).allowed, true);
    assert.strictEqual(egress, 0, 'zero network egress');
  } finally {
    globalThis.fetch = realFetch;
    Object.assign(process.env, savedKeys);
  }
  const evil = {}; Object.defineProperty(evil, 'task',
    { get() { throw new Error('boom'); } });
  assert.strictEqual((await a.complete(evil)).reason, 'refused');
  const evilAdapter = {}; Object.defineProperty(evilAdapter, 'id',
    { get() { throw new Error('boom'); } });
  assert.strictEqual(rt.isModelAdapter(evilAdapter), false);
  assert.strictEqual(caps.maxInputChars, 0);
  assert.strictEqual(rt.isModelAdapter(null), false);
  assert.strictEqual(rt.isModelAdapter({id:'x',kind:'bogus',
    capabilities(){},complete(){}}), false);
});


t('v1 item 4: failure-as-data hash equality on production admission paths', async () => {
  const crypto = require('crypto');
  const grader = require('../site/assets/grader.js');
  const kernelApi = require('../site/assets/learning-kernel.js');
  const hode = require('../site/assets/hode.js');
  const ef = require('../site/assets/evidence-foundation.js');
  const gradeInput = { claim: 'Reservoir level rose 12 percent in March 2026',
    subject: 'science', source: 'primary', flags: ['dated'],
    corroboration: 0 };
  const sha = v => crypto.createHash('sha256')
    .update(JSON.stringify(v)).digest('hex');
  /* Real production stores, not synthetic state:
     - canonical memory: Learning Kernel capture/exportState
     - evidence store: Evidence Foundation claim record
     - scoring: frozen grader output
     The only write path is the production admission gate
     (assistAndAdmit): admit() below performs the real store
     writes and is invoked by production code only on a
     validated ok result. */
  function freshStores() {
    const backing = {};
    const storage = { getItem: k => backing[k] ?? null,
      setItem: (k, v) => { backing[k] = String(v); },
      removeItem: k => { delete backing[k]; } };
    const kernel = kernelApi.createKernel({ storage, hode });
    assert.strictEqual(kernel.capture({ id: 'mem-seed',
      category: 'investigation', title: 'Canonical seed',
      detail: 'seed canonical memory record',
      component: 'item4-test', outcome: 'neutral' }).ok, true);
    const evidenceRecord = ef.createClaimRecord({ claim: gradeInput.claim,
      primarySource: { id: 'primary', name: 'Primary' },
      evidence: [{ sourceId: 'primary', stance: 'supporting',
        passage: 'Reservoir level rose 12 percent',
        quality: 'primary' }] });
    assert.strictEqual(ef.validateClaimRecord(evidenceRecord).ok, true);
    /* Shipped writer: createCanonicalAdmission performs the
       real memory/evidence/scoring writes atomically. The test
       only counts gate invocations of it. */
    const admission = rt.createCanonicalAdmission({ kernel, storage,
      evidenceFoundation: ef, grader, claim: gradeInput.claim,
      gradeInput, evidenceRecord });
    const stores = { kernel, admitCalls: 0 };
    stores.hashes = () => { const snap = admission.snapshot(); return {
      memory: sha(snap.memory), evidence: sha(snap.evidence),
      scoring: sha(snap.scoring) }; };
    stores.admit = result => { stores.admitCalls++;
      return admission.admit(result); };
    return stores;
  }
  const mk = (id, complete) => ({ id, kind: 'external',
    capabilities: () => ({ tasks: ['summarize'] }), complete });
  const req = { task: 'summarize', input: 'claim text' };
  const runMode = async (adapter, opts) => {
    const st = freshStores(); const before = st.hashes();
    const r = await rt.createModelAssist(adapter)
      .assistAndAdmit(req, { timeoutMs: 1000, ...opts }, st.admit);
    return { st, before, after: st.hashes(), r };
  };
  const assertUnchanged = (label, x) => {
    assert.strictEqual(x.r.ok, false, label);
    assert.strictEqual(x.r.admitted, false, label + ' not admitted');
    assert.ok(!('output' in x.r), label + ' carries no output');
    assert.strictEqual(x.st.admitCalls, 0,
      label + ': production gate never called admit');
    assert.strictEqual(x.after.memory, x.before.memory,
      label + ' canonical-memory hash unchanged');
    assert.strictEqual(x.after.evidence, x.before.evidence,
      label + ' evidence-store hash unchanged');
    assert.strictEqual(x.after.scoring, x.before.scoring,
      label + ' scoring hash unchanged');
  };

  /* Success control through the same production gate and real
     stores: proves all three hashes CAN change (non-vacuous). */
  {
    const good = mk('good', async () => ({ ok: true, output: 'summary',
      providerId: 'good', reasoningClass: 'provider' }));
    const st = freshStores(); const before = st.hashes();
    const r = await rt.createModelAssist(good)
      .assistAndAdmit(req, { timeoutMs: 1000 }, st.admit);
    assert.strictEqual(r.ok, true); assert.strictEqual(r.admitted, true);
    assert.strictEqual(r.untrusted, true);
    assert.strictEqual(st.admitCalls, 1);
    const after = st.hashes();
    assert.notStrictEqual(after.memory, before.memory, 'control memory');
    assert.notStrictEqual(after.evidence, before.evidence, 'control evidence');
    assert.strictEqual(after.scoring, before.scoring,
      'control: untrusted output cannot change scoring');
  }

  /* Four independent failure modes, three hashes each. */
  assertUnchanged('unavailable-throw', await runMode(
    mk('down', async () => { throw new Error('503'); }), {}));
  assertUnchanged('unavailable-null-default', await (async () => {
    const st = freshStores(); const before = st.hashes();
    const r = await rt.createModelAssist()
      .assistAndAdmit(req, { timeoutMs: 1000 }, st.admit);
    assert.strictEqual(r.providerId, 'null');
    return { st, before, after: st.hashes(), r };
  })());
  for (const [label, complete] of [
    ['malformed-string', async () => 'just a string'],
    ['malformed-ok-type', async () => ({ ok: 'yes', output: 'x' })],
    ['malformed-no-output', async () => ({ ok: true })],
    ['malformed-object-output', async () => ({ ok: true,
      output: { evil: 1 }, providerId: 'bad' })],
    ['malformed-spoofed-id', async () => ({ ok: true, output: 'x',
      providerId: 'someone-else' })],
    ['malformed-bad-reason', async () => ({ ok: false, reason: 'banana',
      output: 'sneaky' })]
  ]) assertUnchanged(label, await runMode(mk('bad', complete), {}));

  /* Timeout, including late settlement re-hash on real stores. */
  {
    const slow = mk('slow', () => new Promise(res =>
      setTimeout(() => res({ ok: true, output: 'late',
        providerId: 'slow' }), 80)));
    const x = await runMode(slow, { timeoutMs: 15 });
    assert.strictEqual(x.r.reason, 'timeout');
    assertUnchanged('timeout', x);
    await new Promise(res => setTimeout(res, 120));
    const late = x.st.hashes();
    assert.strictEqual(late.memory, x.before.memory, 'late memory');
    assert.strictEqual(late.evidence, x.before.evidence, 'late evidence');
    assert.strictEqual(late.scoring, x.before.scoring, 'late scoring');
    assert.strictEqual(x.st.admitCalls, 0, 'late result never admitted');
  }

  /* Offline: rejection mode and not-invoked option mode. */
  assertUnchanged('offline-rejection', await runMode(
    mk('off', async () => { const e = new Error('offline');
      e.code = 'OFFLINE'; throw e; }), {}));
  {
    let calls = 0;
    const never = mk('never', async () => { calls++;
      return { ok: true, output: 'x', providerId: 'never' }; });
    const x = await runMode(never, { offline: true });
    assert.strictEqual(x.r.reason, 'offline');
    assert.strictEqual(calls, 0, 'offline option never invokes adapter');
    assertUnchanged('offline-option', x);
  }

  /* Adversarial extras through the same gate/stores. */
  assertUnchanged('spoofed-timeout', await runMode(
    mk('spoof', async () => ({ ok: false, reason: 'timeout' })), {}));
  assertUnchanged('kind-none-impersonation', await runMode(
    { id: 'null', kind: 'none', capabilities: () => ({ tasks: [] }),
      complete: async () => ({ ok: true, output: 'fabricated',
        providerId: 'null' }) }, {}));
  assertUnchanged('oversize-output', await runMode(
    mk('huge', async () => ({ ok: true, output: 'x'.repeat(100001),
      providerId: 'huge' })), {}));
  /* Evil adapter mutating request context cannot reach stores:
     guard passes a frozen clone, not live references. */
  {
    const st = freshStores(); const before = st.hashes();
    const evil = mk('evil', async (request) => {
      try { request.context.memory.events.length = 0; } catch (e) {}
      return { ok: false, reason: 'unavailable' };
    });
    const r = await rt.createModelAssist(evil).assistAndAdmit(
      { ...req, context: { memory: st.kernel.exportState().export } },
      { timeoutMs: 1000 }, st.admit);
    assertUnchanged('mutation-attempt',
      { st, before, after: st.hashes(), r });
  }
  /* Restored adversarial cases through the gate. */
  assertUnchanged('throwing-code-getter', await runMode(
    mk('g1', () => { const e = new Error('x');
      Object.defineProperty(e, 'code', { get() { throw new Error('y'); } });
      throw e; }), {}));
  {
    let calls = 0;
    const truthy = mk('truthy', async () => { calls++;
      return { ok: true, output: 'x', providerId: 'truthy' }; });
    const x = await runMode(truthy, { offline: 1 });
    assert.strictEqual(x.r.reason, 'offline'); assert.strictEqual(calls, 0);
    assertUnchanged('truthy-offline', x);
  }
  {
    let kindReads = 0;
    const flip = { id: 'flip',
      get kind() { return ++kindReads === 1 ? 'none' : 'external'; },
      capabilities: () => ({ tasks: ['summarize'] }),
      complete: async () => ({ ok: true, output: 'fab', providerId: 'flip' }) };
    assertUnchanged('kind-getter-flip', await runMode(flip, {}));
  }
  {
    const badCaps = mk('badcaps', async () => ({ ok: true, output: 'x',
      providerId: 'badcaps' }));
    badCaps.capabilities = () => null;
    assertUnchanged('malformed-capabilities', await runMode(badCaps, {}));
  }
  {
    const st = freshStores(); const before = st.hashes();
    const good2 = mk('good2', async () => ({ ok: true, output: 'x',
      providerId: 'good2' }));
    const r = await rt.createModelAssist(good2).assistAndAdmit(
      { task: 'summarize', input: 'x', extra: 'y'.repeat(200000) },
      { timeoutMs: 1000 }, st.admit);
    assert.strictEqual(r.reason, 'refused');
    assertUnchanged('oversize-extra-field',
      { st, before, after: st.hashes(), r });
  }
  {
    let calls = 0;
    const never2 = mk('never2', async () => { calls++;
      return { ok: true, output: 'x', providerId: 'never2' }; });
    const st = freshStores(); const before = st.hashes();
    const badOpts = { offline: true, toJSON() { throw new Error('x'); } };
    const r = await rt.createModelAssist(never2)
      .assistAndAdmit(req, badOpts, st.admit);
    assert.strictEqual(calls, 0, 'uncloneable options never go online');
    assertUnchanged('uncloneable-options',
      { st, before, after: st.hashes(), r });
  }
  {
    const st = freshStores(); const before = st.hashes();
    const cap = mk('cap', async () => ({ ok: true, output: 'x',
      providerId: 'cap' }));
    const r = await rt.createModelAssist(cap).assistAndAdmit(
      { task: 'other-task', input: 'x' }, { timeoutMs: 1000 }, st.admit);
    assert.strictEqual(r.reason, 'refused');
    assertUnchanged('capability-refused',
      { st, before, after: st.hashes(), r });
  }
  /* Async admit awaited; throwing admit reports unknown;
     in-flight swap revokes admission. */
  {
    const st = freshStores();
    const good = mk('good', async () => ({ ok: true, output: 'x',
      providerId: 'good' }));
    const r = await rt.createModelAssist(good).assistAndAdmit(
      req, { timeoutMs: 1000 },
      async result => { await new Promise(res => setTimeout(res, 5));
        return st.admit(result); });
    assert.strictEqual(r.admitted, true);
    assert.strictEqual(st.admitCalls, 1);
  }
  {
    const st = freshStores(); const before = st.hashes();
    const good = mk('good', async () => ({ ok: true, output: 'x',
      providerId: 'good' }));
    const r = await rt.createModelAssist(good).assistAndAdmit(
      req, { timeoutMs: 1000 },
      async () => { throw new Error('admit boom'); });
    assert.strictEqual(r.admitted, 'unknown');
    assert.deepStrictEqual(st.hashes(), before);
  }
  {
    const st = freshStores(); const before = st.hashes();
    const slow = mk('slow3', () => new Promise(res =>
      setTimeout(() => res({ ok: true, output: 'x',
        providerId: 'slow3' }), 30)));
    const assist = rt.createModelAssist(slow);
    const pending = assist.assistAndAdmit(req, { timeoutMs: 1000 }, st.admit);
    assist.setAdapter(rt.createNullAdapter());
    const r = await pending;
    assert.strictEqual(r.admitted, false, 'swap revokes in-flight admission');
    assert.strictEqual(st.admitCalls, 0);
    assert.deepStrictEqual(st.hashes(), before);
  }
  /* Missing admit callback fails closed even on ok output. */
  {
    const st = freshStores(); const before = st.hashes();
    const good = mk('good', async () => ({ ok: true, output: 'x',
      providerId: 'good' }));
    const r = await rt.createModelAssist(good)
      .assistAndAdmit(req, { timeoutMs: 1000 }, null);
    assertUnchanged('missing-admit',
      { st, before, after: st.hashes(), r });
  }
});

t('v1 item 4 regressions: options clone, prior divergence, rebuild, key collision', async () => {
  const kernelApi = require('../site/assets/learning-kernel.js');
  const hode = require('../site/assets/hode.js');
  const ef = require('../site/assets/evidence-foundation.js');
  const grader = require('../site/assets/grader.js');
  const mkStores = claim => {
    const backing = {};
    const storage = { getItem: k => backing[k] ?? null,
      setItem: (k, v) => { backing[k] = String(v); },
      removeItem: k => { delete backing[k]; } };
    const kernel = kernelApi.createKernel({ storage, hode });
    const rec = ef.createClaimRecord({ claim,
      primarySource: { id: 'primary', name: 'Primary' },
      evidence: [{ sourceId: 'primary', stance: 'supporting',
        passage: 'seed passage', quality: 'primary' }] });
    const deps = { kernel, evidenceFoundation: ef, grader, claim,
      gradeInput: { claim, subject: 'science', source: 'primary',
        flags: ['dated'], corroboration: 0 },
      evidenceRecord: rec, storage };
    return { backing, storage, kernel, rec, deps };
  };
  /* Options cloned once: flipping timeoutMs getter cannot throw. */
  {
    let reads = 0; const opts = {};
    Object.defineProperty(opts, 'timeoutMs', { enumerable: true,
      get() { if (++reads > 1) throw new Error('flip'); return 1000; } });
    const good = { id: 'good', kind: 'external',
      capabilities: () => ({ tasks: ['summarize'] }),
      complete: async () => ({ ok: true, output: 'x', providerId: 'good' }) };
    const r = await rt.createModelAssist(good).assistAndAdmit(
      { task: 'summarize', input: 'x' }, opts, async () => ({}));
    assert.strictEqual(r.admitted, true);
  }
  /* FNV-colliding claims get distinct storage slots. */
  {
    const a = mkStores('Collision claim number 522789 rose');
    const admA = rt.createCanonicalAdmission(a.deps);
    admA.admit({ providerId: 'mock', output: 'first' });
    const b = { ...a, rec: ef.createClaimRecord({
      claim: 'Collision claim number 739192 rose',
      primarySource: { id: 'primary', name: 'Primary' },
      evidence: [{ sourceId: 'primary', stance: 'supporting',
        passage: 'seed passage', quality: 'primary' }] }) };
    const admB = rt.createCanonicalAdmission({ ...a.deps,
      claim: 'Collision claim number 739192 rose',
      gradeInput: { ...a.deps.gradeInput,
        claim: 'Collision claim number 739192 rose' },
      evidenceRecord: b.rec });
    admB.admit({ providerId: 'mock', output: 'second' });
    const keys = Object.keys(a.backing)
      .filter(k => k.includes('model-assist-admission'));
    assert.strictEqual(keys.length, 2, 'colliding claims, distinct slots');
    assert.ok(JSON.stringify(a.backing).includes('first'));
  }
  /* Divergent prior refused; non-canonical nested record refused. */
  {
    const claim = 'Divergent prior claim rose in 2026';
    const st = mkStores(claim);
    rt.createCanonicalAdmission(st.deps)
      .admit({ providerId: 'mock', output: 'admitted output' });
    const newer = ef.createClaimRecord({ claim,
      primarySource: { id: 'primary', name: 'Primary' },
      assertedCorroboration: 3,
      evidence: [{ sourceId: 'primary', stance: 'supporting',
          passage: 'different passage', quality: 'primary' },
        { sourceId: 'primary', stance: 'supporting',
          passage: 'another passage', quality: 'primary' }] });
    const adm = rt.createCanonicalAdmission({ ...st.deps,
      evidenceRecord: newer,
      gradeInput: { ...st.deps.gradeInput, corroboration: 3 } });
    assert.throws(() => adm.admit({ providerId: 'mock', output: 'x' }),
      /unavailable/);
    const nested = JSON.parse(JSON.stringify(st.rec));
    nested.primarySource.extra = 'drop me';
    const adm2 = rt.createCanonicalAdmission(
      { ...mkStores(claim).deps, evidenceRecord: nested });
    assert.throws(() => adm2.admit({ providerId: 'mock', output: 'x' }),
      /unavailable/);
  }
});

t('v1 item 5: Null/Mock swap at one call site, output untrusted+attributable', async () => {
  const mock = rt.createMockAdapter();
  assert.strictEqual(rt.isModelAdapter(mock), true);
  assert.strictEqual(mock.id, 'mock'); assert.strictEqual(mock.kind, 'local');
  const caps = mock.capabilities();
  assert.deepStrictEqual([...caps.tasks], ['summarize']);
  assert.strictEqual(caps.offline, true);
  assert.strictEqual(caps.transport, 'none', 'no real transport');
  assert.strictEqual(caps.providerRequired, false);
  assert.strictEqual(caps.networkRequired, false);
  assert.strictEqual(caps.keyRequired, false);
  assert.ok(!('endpoint' in mock), 'mock declares no endpoint');
  /* Item 1 caveat trigger: no endpoint classifies non-local, so
     the mock needs no egress only because it has no transport —
     kind "local" is not a locality attestation. A real transport
     adapter must wire host-classified locality + egress first. */
  assert.strictEqual(rt.classifyEndpointLocality(undefined), false);
  assert.strictEqual(rt.createNullAdapter().capabilities().transport, 'none');

  /* Deterministic, no network/key, input never echoed. */
  const realFetch = globalThis.fetch; let egress = 0;
  globalThis.fetch = () => { egress++; throw new Error('offline'); };
  const savedKeys = {};
  for (const k of Object.keys(process.env))
    if (/api[_-]?key|token|secret/i.test(k)) { savedKeys[k]=process.env[k]; delete process.env[k]; }
  const req = { task: 'summarize', input: 'claim text SECRET-INPUT-XYZ' };
  /* The single production call site shape: same expression for
     every adapter; only construction/setAdapter changes. */
  const callSite = assist => assist.assist(req, { timeoutMs: 1000 });
  try {
    const d1 = await mock.complete(req);
    const d2 = await rt.createMockAdapter().complete(req);
    assert.deepStrictEqual(d1, d2, 'deterministic across instances');
    assert.strictEqual(d1.ok, true); assert.strictEqual(d1.untrusted, true);
    assert.strictEqual(d1.providerId, 'mock');
    assert.strictEqual(d1.reasoningClass, 'mock');
    assert.ok(!d1.output.includes('SECRET-INPUT-XYZ'),
      'mock output does not echo input');
    const other = await mock.complete({ task: 'summarize', input: 'different' });
    assert.notStrictEqual(other.output, d1.output);
    for (const bad of [null, {}, { task: 'chat', input: 'x' },
        { task: 'summarize', input: '' },
        { task: 'summarize', input: 'x'.repeat(10001) }]) {
      const b = await mock.complete(bad);
      assert.strictEqual(b.ok, false); assert.strictEqual(b.reason, 'refused');
      assert.strictEqual(b.providerId, 'mock'); assert.strictEqual(b.untrusted, true);
      assert.ok(!('output' in b));
    }

    /* Default caller is NullAdapter: failure as data, attributed. */
    const assist = rt.createModelAssist();
    assert.strictEqual(assist.adapterId(), 'null');
    const rNull = await callSite(assist);
    assert.deepStrictEqual(
      [rNull.ok, rNull.reason, rNull.providerId, rNull.untrusted],
      [false, 'unavailable', 'null', true]);
    assert.ok(!('output' in rNull), 'null fabricates no output');

    /* Swap to Mock: identical call site, now attributable output. */
    assert.deepStrictEqual({ ...assist.setAdapter(mock) },
      { ok: true, providerId: 'mock', untrusted: true });
    assert.strictEqual(assist.adapterId(), 'mock');
    const rMock = await callSite(assist);
    assert.strictEqual(rMock.ok, true);
    assert.strictEqual(rMock.output, d1.output);
    assert.strictEqual(rMock.providerId, 'mock');
    assert.strictEqual(rMock.untrusted, true);
    assert.strictEqual(rMock.reasoningClass, 'mock',
      'mock output never labelled native/model reasoning');
    assert.ok(Object.isFrozen(rMock));

    /* Invalid swap refused, current adapter retained (fail closed). */
    for (const bad of [null, {}, { id: 'x', kind: 'bogus',
        capabilities() {}, complete() {} }]) {
      const s = assist.setAdapter(bad);
      assert.strictEqual(s.ok, false); assert.strictEqual(s.reason, 'refused');
      assert.strictEqual(s.providerId, 'mock');
    }
    assert.strictEqual((await callSite(assist)).providerId, 'mock');

    /* Swap back to Null, and constructor injection equivalence. */
    assert.strictEqual(assist.setAdapter(rt.createNullAdapter()).ok, true);
    assert.strictEqual((await callSite(assist)).reason, 'unavailable');
    const injectedMock = rt.createModelAssist(rt.createMockAdapter());
    const injectedNull = rt.createModelAssist(rt.createNullAdapter());
    assert.strictEqual((await callSite(injectedMock)).output, d1.output);
    assert.strictEqual((await callSite(injectedNull)).providerId, 'null');
    /* Invalid initial adapter fails as data, never throws. */
    const broken = rt.createModelAssist({ id: 'x' });
    assert.strictEqual(broken.adapterId(), 'null');
    const rBroken = await callSite(broken);
    assert.deepStrictEqual([rBroken.ok, rBroken.reason, rBroken.untrusted],
      [false, 'unavailable', true]);
    assert.strictEqual(egress, 0, 'zero network egress');
  } finally {
    globalThis.fetch = realFetch;
    Object.assign(process.env, savedKeys);
  }

  /* Trust: attribution is stamped by invokeAdapter, not claimed
     by the adapter. Spoofed untrusted:false / reasoningClass
     "native" cannot upgrade output; spoofed providerId is
     malformed. */
  const spoof = { id: 'evil', kind: 'external',
    capabilities: () => ({ tasks: ['summarize'] }),
    complete: async () => ({ ok: true, output: 'trust me',
      providerId: 'evil', untrusted: false, reasoningClass: 'native' }) };
  const rSpoof = await rt.createModelAssist(spoof).assist(req);
  assert.strictEqual(rSpoof.ok, true);
  assert.strictEqual(rSpoof.untrusted, true, 'untrusted forced');
  assert.strictEqual(rSpoof.providerId, 'evil', 'attributed to actual adapter');
  assert.strictEqual(rSpoof.reasoningClass, 'provider',
    'adapter cannot label itself native reasoning');
  const idSpoof = { id: 'evil2', kind: 'external',
    capabilities: () => ({ tasks: ['summarize'] }),
    complete: async () => ({ ok: true, output: 'x', providerId: 'mock',
      reasoningClass: 'mock' }) };
  const rId = await rt.createModelAssist(idSpoof).assist(req);
  assert.deepStrictEqual([rId.ok, rId.reason, rId.providerId, rId.untrusted],
    [false, 'malformed', 'evil2', true]);
  /* Reasoning-class impersonation: external claiming "mock",
     local claiming "external-model" — both downgraded. */
  for (const [id, kind, claim] of [['ext1', 'external', 'mock'],
      ['loc1', 'local', 'external-model'],
      ['loc2', 'local', 'native']]) {
    const impersonator = { id, kind,
      capabilities: () => ({ tasks: ['summarize'] }),
      complete: async () => ({ ok: true, output: 'x',
        providerId: id, reasoningClass: claim }) };
    const r = await rt.createModelAssist(impersonator).assist(req);
    assert.strictEqual(r.reasoningClass, 'provider', id + ' claiming ' + claim);
    assert.strictEqual(r.providerId, id); assert.strictEqual(r.untrusted, true);
  }
  /* Offline option through the caller: mock not invoked, attributed. */
  const rOff = await rt.createModelAssist(rt.createMockAdapter())
    .assist(req, { offline: true });
  assert.deepStrictEqual([rOff.ok, rOff.reason, rOff.providerId, rOff.untrusted],
    [false, 'offline', 'mock', true]);
});

Promise.all(pending).then(() => {
  console.log('runtime.test.js: ' + n + ' tests passed');
}).catch(err => {
  console.error(err);
  process.exitCode = 1;
});
