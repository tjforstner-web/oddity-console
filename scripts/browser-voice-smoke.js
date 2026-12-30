"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");

const siteRoot = path.resolve(__dirname, "..", "site");
const mime = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon"
};

function serve() {
  const server = http.createServer((req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname); }
    catch (error) { res.writeHead(400); res.end("bad URL"); return; }
    if (pathname.endsWith("/")) pathname += "index.html";
    const target = path.resolve(siteRoot, "." + pathname);
    if (!target.startsWith(siteRoot + path.sep)) {
      res.writeHead(403); res.end("forbidden"); return;
    }
    fs.readFile(target, (error, data) => {
      if (error) { res.writeHead(error.code === "ENOENT" ? 404 : 500); res.end("not found"); return; }
      res.writeHead(200, {
        "Content-Type": mime[path.extname(target)] || "application/octet-stream",
        "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"
      });
      res.end(data);
    });
  });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () =>
    resolve({ server, port: server.address().port })));
}

(async () => {
  const { server, port } = await serve();
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const pageErrors = [];
    const externalRequests = [];
    await page.addInitScript(() => {
      const harness = {
        recognitionStarts: 0, recognitionAborts: 0, recognitionInstance: null,
        throwOnNextRecognitionStart: false,
        speechCalls: 0, speechCancels: 0, lastUtterance: null,
        throwOnNextSpeech: false
      };
      window.__apexVoiceSmoke = harness;
      window.SpeechRecognition = function () {
        harness.recognitionInstance = this;
        this.start = function () {
          harness.recognitionStarts += 1;
          if (harness.throwOnNextRecognitionStart) {
            harness.throwOnNextRecognitionStart = false;
            throw new Error("synthetic recognizer start failure");
          }
        };
        this.abort = function () {
          harness.recognitionAborts += 1;
          if (typeof this.onend === "function") this.onend();
        };
      };
      window.SpeechSynthesisUtterance = function (text) {
        this.text = String(text || "");
      };
      const voices = [
        { name: "Apex Local Test Voice", lang: "en-CA",
          voiceURI: "device://apex-local-test", localService: true },
        { name: "Apex Remote Test Voice", lang: "en-CA",
          voiceURI: "cloud://apex-remote-test", localService: false }
      ];
      Object.defineProperty(window, "speechSynthesis", {
        configurable: true,
        value: {
          getVoices: () => voices.slice(),
          addEventListener: () => {},
          speak: utterance => {
            harness.speechCalls += 1;
            harness.lastUtterance = utterance;
            if (harness.throwOnNextSpeech) {
              harness.throwOnNextSpeech = false;
              throw new Error("synthetic synthesis start failure");
            }
          },
          cancel: () => { harness.speechCancels += 1; }
        }
      });
    });
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("request", request => {
      if (!request.url().startsWith("http://127.0.0.1:")) externalRequests.push(request.url());
    });
    const response = await page.goto("http://127.0.0.1:" + port + "/intelligence/", {
      waitUntil: "domcontentloaded", timeout: 20000
    });
    assert.ok(response && response.ok(), "Intelligence page must load over the local test server");

    /* Universal Runtime is intentionally isolated in the lazy Experimental
       bundle. Open that owner-visible layer before asserting its controls exist. */
    await page.locator("#experimental-layer > summary").click();
    await page.waitForFunction(() => {
      const status = document.getElementById("experimental-load-status");
      return !!status && /Experimental modules ready/.test(status.textContent || "");
    }, { timeout: 20000 });
    await page.waitForFunction(() =>
      !!window.ApexRuntime &&
      !!document.getElementById("ur-egress") &&
      !!document.getElementById("ur-voice-recognition-egress") &&
      !!document.getElementById("ur-voice-synthesis-egress"),
      { timeout: 15000 }
    );
    assert.ok(await page.evaluate(() => !!window.ApexNativeEvaluation),
      "native evaluator must arrive through the actual Experimental module loader");
    const evaluatorBoundary = await page.evaluate(async () => {
      const api = window.ApexNativeEvaluation;
      const result = await api.createEvaluator({
        verifyAttestation: () => true
      }).evaluate({});
      const adapter = window.ApexRuntime.modelAdapter;
      const adapterResult = adapter && await adapter.complete({
        task: "summarize", input: "A short public excerpt", scope: "public"
      });
      return {
        testFactoryVisible: typeof api.createTestEvaluator !== "undefined",
        forgedVerifierAccepted: result.ok === true,
        reason: result.reason,
        runtimeNullAdapter: !!adapter && adapter.id === "null",
        adapterHasNoNetwork: !!adapter && adapter.capabilities.network === false,
        adapterHasNoMemoryAccess: !!adapter && adapter.capabilities.memoryAccess === false,
        adapterReturnsUnavailable: !!adapterResult && adapterResult.code === "unavailable",
        adapterTrustedEvidence: !!adapterResult && adapterResult.trustedEvidence === true
      };
    });
    assert.equal(evaluatorBoundary.runtimeNullAdapter, true,
      "Universal Runtime must expose its actual NullAdapter as the provider default");
    assert.equal(evaluatorBoundary.adapterHasNoNetwork, true);
    assert.equal(evaluatorBoundary.adapterHasNoMemoryAccess, true);
    assert.equal(evaluatorBoundary.adapterReturnsUnavailable, true,
      "NullAdapter returns failure-as-data when no provider is configured");
    assert.equal(evaluatorBoundary.adapterTrustedEvidence, false,
      "NullAdapter never returns trusted evidence");
    assert.equal(evaluatorBoundary.testFactoryVisible, false,
      "the browser global must never expose the synthetic Node test verifier");
    assert.equal(evaluatorBoundary.forgedVerifierAccepted, false,
      "page code cannot inject an always-true evaluator verifier");
    assert.match(evaluatorBoundary.reason, /verifier is not configured/);

    /* Exercise the actual page handlers with deterministic fake browser speech
       APIs. This tests UI authorization/session cleanup without opening a
       microphone or contacting a speech vendor. */
    const voiceHandlers = await page.evaluate(async () => {
      const h = window.__apexVoiceSmoke;
      const mode = document.getElementById("ur-mode");
      const general = document.getElementById("ur-egress");
      const recognition = document.getElementById("ur-voice-recognition-egress");
      const synthesis = document.getElementById("ur-voice-synthesis-egress");
      const voice = document.getElementById("ur-voice");
      const status = document.getElementById("ur-voice-status");
      const change = element => element.dispatchEvent(new Event("change", { bubbles: true }));
      const pause = () => new Promise(resolve => setTimeout(resolve, 30));

      mode.value = "assisted"; change(mode);
      general.checked = true; change(general);
      recognition.checked = true; change(recognition);
      synthesis.checked = true; change(synthesis);

      document.getElementById("ur-ptt").click();
      await pause();
      const firstStart = h.recognitionStarts === 1 &&
        /Listening/.test(status.textContent || "");
      const firstRecognizer = h.recognitionInstance;
      if (firstRecognizer && typeof firstRecognizer.onresult === "function") {
        firstRecognizer.onresult({ results: [[{ transcript: "Synthetic browser speech draft" }]] });
      }
      const transcript = document.getElementById("ur-transcript").textContent;
      if (firstRecognizer && typeof firstRecognizer.onend === "function") firstRecognizer.onend();
      await pause();

      /* Revoke a second live recognition session before testing error recovery. */
      document.getElementById("ur-ptt").click();
      await pause();
      const activeRecognitionBeforeRevoke = h.recognitionStarts === 2 &&
        /Listening/.test(status.textContent || "");
      mode.value = "native"; change(mode);
      await pause();
      const revocationAbortedRecognition = activeRecognitionBeforeRevoke &&
        h.recognitionAborts >= 1 && mode.value === "native";

      mode.value = "assisted"; change(mode);
      general.checked = true; change(general);
      recognition.checked = true; change(recognition);
      synthesis.checked = true; change(synthesis);

      h.throwOnNextRecognitionStart = true;
      document.getElementById("ur-ptt").click();
      await pause();
      const recognitionErrorClosed = /Recognition could not start/.test(status.textContent || "");

      document.getElementById("ur-ptt").click();
      await pause();
      const recognitionRecovered = h.recognitionStarts === 4 &&
        /Listening/.test(status.textContent || "");
      const currentRecognizer = h.recognitionInstance;
      if (currentRecognizer && typeof currentRecognizer.onerror === "function") {
        currentRecognizer.onerror({ error: "synthetic-service-error" });
      }
      await pause();
      const recognitionRuntimeErrorClosed = /Recognition error/.test(status.textContent || "");

      voice.value = "cloud://apex-remote-test"; change(voice);
      h.throwOnNextSpeech = true;
      document.getElementById("ur-speak").click();
      await pause();
      const synthesisErrorClosed = /Speech could not start/.test(status.textContent || "");

      document.getElementById("ur-speak").click();
      await pause();
      const synthesisRecovered = h.speechCalls === 2 &&
        /Speaking summary/.test(status.textContent || "");
      const callsBeforeRevocation = h.speechCancels;
      mode.value = "native"; change(mode);
      await pause();
      const revocationCancelledSpeech = h.speechCancels > callsBeforeRevocation &&
        /Active speech stopped/.test(status.textContent || "");
      return {
        firstStart, transcript,
        recognitionErrorClosed, recognitionRecovered, recognitionRuntimeErrorClosed,
        revocationAbortedRecognition,
        synthesisErrorClosed, synthesisRecovered, revocationCancelledSpeech,
        recognitionAborts: h.recognitionAborts,
        generalReset: general.checked,
        recognitionConsentReset: recognition.checked,
        synthesisConsentReset: synthesis.checked,
        noUnexpectedMode: mode.value === "native"
      };
    });
    assert.equal(voiceHandlers.firstStart, true, "push-to-talk handler must start the browser recognizer");
    assert.match(voiceHandlers.transcript, /Synthetic browser speech draft/,
      "recognition result is rendered as a draft, not evidence");
    assert.equal(voiceHandlers.recognitionErrorClosed, true,
      "recognition startup exceptions must close the active session");
    assert.equal(voiceHandlers.recognitionRecovered, true,
      "recognition must be restartable after a startup exception");
    assert.equal(voiceHandlers.recognitionRuntimeErrorClosed, true,
      "recognition service errors must close the active session");
    assert.equal(voiceHandlers.revocationAbortedRecognition, true,
      "changing to Native must abort an active browser recognition session");
    assert.equal(voiceHandlers.synthesisErrorClosed, true,
      "synthesis startup exceptions must close the active session");
    assert.equal(voiceHandlers.synthesisRecovered, true,
      "synthesis must be restartable after a startup exception");
    assert.equal(voiceHandlers.revocationCancelledSpeech, true,
      "changing to Native must cancel already-running remote speech");
    assert.equal(voiceHandlers.recognitionAborts >= 1, true,
      "mode revocation must abort a live recognition service");
    assert.equal(voiceHandlers.generalReset, false);
    assert.equal(voiceHandlers.recognitionConsentReset, false);
    assert.equal(voiceHandlers.synthesisConsentReset, false);
    assert.equal(voiceHandlers.noUnexpectedMode, true);

    const permissionInteraction = await page.evaluate(async () => {
      const mode = document.getElementById("ur-mode");
      const general = document.getElementById("ur-egress");
      const recognition = document.getElementById("ur-voice-recognition-egress");
      const synthesis = document.getElementById("ur-voice-synthesis-egress");
      mode.value = "assisted";
      mode.dispatchEvent(new Event("change", { bubbles: true }));
      general.checked = true;
      general.dispatchEvent(new Event("change", { bubbles: true }));
      recognition.checked = true;
      recognition.dispatchEvent(new Event("change", { bubbles: true }));
      synthesis.checked = true;
      synthesis.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise(resolve => setTimeout(resolve, 50));
      const assisted = {
        recognition: recognition.checked, synthesis: synthesis.checked,
        summary: document.getElementById("ur-panel").textContent
      };
      mode.value = "native";
      mode.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise(resolve => setTimeout(resolve, 30));
      return {
        assistedRecognition: assisted.recognition,
        assistedSynthesis: assisted.synthesis,
        assistedSummary: assisted.summary,
        nativeGeneral: general.checked,
        nativeRecognition: recognition.checked,
        nativeSynthesis: synthesis.checked
      };
    });
    assert.equal(permissionInteraction.assistedRecognition, true,
      "recognition consent control must grant its runtime permission");
    assert.equal(permissionInteraction.assistedSynthesis, true,
      "synthesis consent control must grant its runtime permission");
    assert.match(permissionInteraction.assistedSummary, /Recognition vendor egress granted/);
    assert.match(permissionInteraction.assistedSummary, /Synthesis vendor egress granted/);
    assert.equal(permissionInteraction.nativeGeneral, false);
    assert.equal(permissionInteraction.nativeRecognition, false);
    assert.equal(permissionInteraction.nativeSynthesis, false,
      "Native mode must visibly reset all network and voice egress controls");

    const result = await page.evaluate(() => {
      const ids = ["ur-egress", "ur-voice-recognition-egress", "ur-voice-synthesis-egress"];
      const controls = ids.map(id => {
        const input = document.getElementById(id);
        return { id, checked: input.checked, disabled: input.disabled,
          labelCount: input.labels ? input.labels.length : 0 };
      });
      const runtime = window.ApexRuntime;
      const permissions = runtime.defaultPermissions();
      const recognition = runtime.authorize(permissions, {
        action: "voice-recognition", localEngine: true
      });
      const synthesis = runtime.authorize(permissions, {
        action: "voice-synthesis", localVoice: true
      });
      const recognitionGrant = runtime.grant(permissions, {
        kind: "voiceRecognitionEgress"
      });
      const synthesisGrant = runtime.grant(permissions, {
        kind: "voiceSynthesisEgress"
      });
      return {
        controls, mode: permissions.mode,
        recognitionAllowed: recognition.allowed === true,
        synthesisAllowed: synthesis.allowed === true,
        recognitionGrantAllowed: recognitionGrant.ok === true,
        synthesisGrantAllowed: synthesisGrant.ok === true,
        voiceRecognitionEgress: permissions.voiceRecognitionEgress,
        voiceSynthesisEgress: permissions.voiceSynthesisEgress
      };
    });
    assert.equal(result.controls.length, 3);
    for (const control of result.controls) {
      assert.equal(control.checked, false, control.id + " must default off");
      assert.ok(control.labelCount > 0, control.id + " must have an accessible label");
    }
    assert.equal(result.recognitionAllowed, false,
      "caller localEngine flag must not enable browser recognition");
    assert.equal(result.synthesisAllowed, false,
      "caller localVoice flag must not enable browser synthesis");
    assert.equal(result.recognitionGrantAllowed, false,
      "voice recognition egress grant must fail closed in Native mode");
    assert.equal(result.synthesisGrantAllowed, false,
      "voice synthesis egress grant must fail closed in Native mode");
    assert.equal(result.voiceRecognitionEgress, false);
    assert.equal(result.voiceSynthesisEgress, false);
    assert.deepEqual(externalRequests, [],
      "this smoke test must not initiate external requests or speech vendor traffic");
    assert.deepEqual(pageErrors, [], "Intelligence page must have no uncaught JavaScript errors");
    process.stdout.write("PASS browser voice privacy smoke: defaults off, labels present, caller locality flags rejected, Native-mode grants refused, no external requests, no page errors\n");
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {
  process.stderr.write((error && error.stack || String(error)) + "\n");
  process.exitCode = 1;
});
