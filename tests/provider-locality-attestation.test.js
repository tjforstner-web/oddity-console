"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const rt = require("../site/assets/runtime.js");

test("AVX-05: caller-supplied local:true cannot attest provider locality", () => {
  const reg = rt.createRegistry();
  const registered = reg.register({
    id: "forged-local-audio", kind: "audio",
    capabilities: ["recognition"], local: true
  });
  assert.equal(registered.ok, true);
  const stored = reg.list().find(p => p.id === "forged-local-audio");
  assert.equal(stored.local, false,
    "registry must discard caller-controlled locality assertions");

  let permissions = rt.defaultPermissions();
  permissions = rt.setMode(permissions, "private-offline").state;
  const selected = reg.select({
    kind: "audio", provider: "forged-local-audio",
    capability: "recognition", permissions
  });
  assert.equal(selected.ok, false,
    "forged local:true must not bypass private-offline egress restrictions");
});

test("AVX-05: direct localEngine/localVoice booleans are not host attestations", () => {
  let permissions = rt.defaultPermissions();
  permissions = rt.setMode(permissions, "private-offline").state;
  assert.equal(rt.authorize(permissions, {
    action: "voice-recognition", localEngine: true
  }).allowed, false);
  assert.equal(rt.authorize(permissions, {
    action: "voice-synthesis", localVoice: true
  }).allowed, false);
  assert.equal(rt.SPEC.honestLimits.some(x => x.includes("no host-attested local speech adapter")), true);

  const session = rt.createVoiceSession({ permissions });
  assert.equal(session.startListening({ localEngine: true }).ok, false);
  assert.equal(session.speak("private offline summary", { localVoice: true }).ok, false);
});
