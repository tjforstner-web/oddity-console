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
      return {
        testFactoryVisible: typeof api.createTestEvaluator !== "undefined",
        forgedVerifierAccepted: result.ok === true,
        reason: result.reason
      };
    });
    assert.equal(evaluatorBoundary.testFactoryVisible, false,
      "the browser global must never expose the synthetic Node test verifier");
    assert.equal(evaluatorBoundary.forgedVerifierAccepted, false,
      "page code cannot inject an always-true evaluator verifier");
    assert.match(evaluatorBoundary.reason, /verifier is not configured/);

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
