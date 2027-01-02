"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const os = require("node:os");
const { chromium } = require("playwright");

const SITE = path.resolve(__dirname, "..", "site");
const BASELINE_SITE = path.resolve(__dirname, "..", "baseline", "site");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

function startStaticServer(siteRoot = SITE) {
  const server = http.createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    } catch (_) {
      res.writeHead(400).end("Bad request");
      return;
    }
    if (pathname === "/") pathname = "/index.html";
    if (pathname.endsWith("/")) pathname += "index.html";
    const file = path.resolve(siteRoot, "." + pathname);
    if (file !== siteRoot && !file.startsWith(siteRoot + path.sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(err.code === "ENOENT" ? 404 : 500).end("Not found");
        return;
      }
      res.writeHead(200, {
        "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
        "cache-control": "public, max-age=0, must-revalidate",
        "x-content-type-options": "nosniff"
      });
      res.end(data);
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({ server, origin: "http://127.0.0.1:" + address.port });
    });
  });
}

function kernelEvents(raw) {
  assert.ok(raw, "APEXVOIDX Learning Kernel state exists");
  const state = JSON.parse(raw);
  assert.ok(Array.isArray(state.events), "kernel event array exists");
  return state.events;
}

async function openExperimentalModules(page) {
  await page.locator("#experimental-layer > summary").click();
  await page.waitForFunction(() => {
    const loader = window.ApexVoidXIntelligenceModuleLoader;
    if (!loader || typeof loader.status !== "function") return false;
    const loaded = loader.status().loadedFiles || [];
    return loader.status().experimental === true &&
      loaded.includes("native-store.js") &&
      loaded.includes("native-store-ui.js") &&
      window.ApexNativeStore &&
      typeof window.ApexNativeStore.createRecord === "function";
  });
}

async function openAdvancedModules(page) {
  await page.locator("#advanced-layer > summary").click();
  await page.waitForFunction(() => {
    const loader = window.ApexVoidXIntelligenceModuleLoader;
    if (!loader || typeof loader.status !== "function") return false;
    const loaded = loader.status().loadedFiles || [];
    return loader.status().advanced === true &&
      loaded.includes("recovery-package.js") &&
      window.ApexVoidXRecoveryPackage &&
      typeof window.ApexVoidXRecoveryPackage.createManager === "function";
  });
}




async function verifyScannerHistoryImportFailure(browser, origin) {
  const context = await browser.newContext({ acceptDownloads: true });
  try {
    const page = await context.newPage();
    const prior = {
      id: "wp03-history-before",
      scannedAt: "2026-12-31T12:00:00.000Z",
      mode: "log_lookup",
      query: "existing synthetic history",
      summary: "Pre-existing record must remain the only export after failed import.",
      resultCount: 1
    };
    const incoming = {
      id: "wp03-history-import",
      scannedAt: "2026-12-31T12:01:00.000Z",
      mode: "log_lookup",
      query: "incoming synthetic history",
      summary: "This record must not appear in export when persistence fails.",
      resultCount: 1
    };
    await page.addInitScript(seed => {
      const key = "oddity-console-scanner-history-v1";
      const nativeSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (String(name) === key)
          throw new DOMException("synthetic scanner history quota failure", "QuotaExceededError");
        return nativeSetItem.call(this, name, value);
      };
      nativeSetItem.call(localStorage, key, JSON.stringify(seed));
    }, [prior]);
    await page.goto(origin + "/", { waitUntil: "networkidle" });
    await page.waitForFunction(() => {
      const status = document.getElementById("writer-status");
      return status && status.getAttribute("data-writer-state") === "writer";
    });
    const before = await page.evaluate(() =>
      localStorage.getItem("oddity-console-scanner-history-v1"));
    assert.deepStrictEqual(JSON.parse(before), [prior],
      "fixture starts with exactly the original durable history");
    await page.locator("#history-import-file").setInputFiles({
      name: "wp03-failed-history-import.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ schemaVersion: 1, history: [incoming] }))
    });
    await page.waitForFunction(() =>
      document.getElementById("scanner-terminal").textContent.includes(
        "Import was validated but could not be saved to localStorage"));
    const after = await page.evaluate(() =>
      localStorage.getItem("oddity-console-scanner-history-v1"));
    assert.equal(after, before,
      "failed elected persistence must leave the exact durable history bytes unchanged");
    await page.locator("#hero-scanner-button").click({ force: true });
    await page.waitForFunction(() => {
      const drawer = document.getElementById("oddity-scanner-drawer");
      return drawer && drawer.hidden === false;
    });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#history-export-button").click()
    ]);
    const exportPath = path.join(os.tmpdir(), "wp03-failed-history-import-export.json");
    await download.saveAs(exportPath);
    const exported = JSON.parse(fs.readFileSync(exportPath, "utf8"));
    assert.deepStrictEqual(exported.history.map(entry => entry.id), [prior.id],
      "failed import must not leak an unpersisted record into the in-memory export");
    fs.rmSync(exportPath, { force: true });
    await page.close();
  } finally {
    await context.close();
  }
}

async function verifyNativeStoreDesignAPersistentProfile(chromium, origin) {
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "apexvoidx-wp03-design-a-"));
  let persistent;
  const key = "apexvoidx.native-store.v1";
  try {
    persistent = await chromium.launchPersistentContext(profileDir, {
      headless: true,
      acceptDownloads: true,
      args: ["--site-per-process"]
    });
    const writerPage = await persistent.newPage();
    await writerPage.goto(origin + "/intelligence/", { waitUntil: "networkidle" });
    await openExperimentalModules(writerPage);
    await openAdvancedModules(writerPage);
    await writerPage.waitForFunction(() =>
      window.ApexVoidXWriterElectionInstance &&
      window.ApexVoidXWriterElectionInstance.snapshot().state === "writer");

    const readerPage = await persistent.newPage();
    await readerPage.goto(origin + "/intelligence/", { waitUntil: "networkidle" });
    await openExperimentalModules(readerPage);
    await openAdvancedModules(readerPage);
    await readerPage.waitForFunction(() =>
      window.ApexVoidXWriterElectionInstance &&
      window.ApexVoidXWriterElectionInstance.snapshot().state === "reader");
    const intelligenceReaderUi = await readerPage.evaluate(() => ({
      state:document.getElementById("workspace-writer-status").getAttribute("data-writer-state"),
      message:document.getElementById("workspace-writer-status").textContent,
      signalFormDisabled:Array.from(document.querySelectorAll("#signal-form input, #signal-form textarea, #signal-form select, #signal-form button")).every(el => el.disabled),
      developmentFormDisabled:Array.from(document.querySelectorAll("#development-operation-form input, #development-operation-form button")).every(el => el.disabled),
      governanceFormDisabled:Array.from(document.querySelectorAll("#clr-lesson-proposal-form input, #clr-lesson-proposal-form button, #clr-lesson-validation-form textarea, #clr-lesson-validation-form button")).every(el => el.disabled),
      signalImportDisabled:document.getElementById("signals-import-button").disabled &&
        document.getElementById("signals-import-file").disabled,
      vaultImportDisabled:document.getElementById("vault-import-button").disabled &&
        document.getElementById("vault-import-file").disabled,
      otherBackupImportsDisabled:document.getElementById("native-lesson-import").disabled &&
        document.getElementById("learning-kernel-import").disabled &&
        document.querySelector('label[for="native-lesson-import"]').getAttribute("aria-disabled") === "true" &&
        document.querySelector('label[for="learning-kernel-import"]').getAttribute("aria-disabled") === "true",
      runtimeControlsDisabled:Array.from(document.querySelectorAll("#ur-controls input, #ur-controls select, #ur-controls button")).every(el => el.disabled),
      experimentalControlsDisabled:
        document.getElementById("nb-session-toggle").disabled &&
        document.getElementById("nb-auto-initiate").disabled &&
        document.getElementById("ce-run").disabled &&
        document.getElementById("unknowns-resolve").disabled &&
        document.getElementById("pl-lock").disabled &&
        document.getElementById("pl-import").disabled &&
        document.querySelector('label[for="pl-import"]').getAttribute("aria-disabled") === "true" &&
        document.getElementById("native-store-save").disabled &&
        document.getElementById("native-store-recovery-run").disabled &&
        document.getElementById("native-store-recovery-prepare").disabled &&
        document.getElementById("native-store-recovery-start-empty").disabled &&
        document.getElementById("github-actions-import").disabled,
      ownerRecoveryCommitDisabled:document.getElementById("owner-recovery-commit").disabled,
      exportButtonsRemainEnabled:!document.getElementById("vault-export-button").disabled &&
        !document.getElementById("signals-export-button").disabled
    }));
    assert.equal(intelligenceReaderUi.state,"reader");
    assert.match(intelligenceReaderUi.message,/read-only/i);
    assert.equal(intelligenceReaderUi.signalFormDisabled,true);
    assert.equal(intelligenceReaderUi.developmentFormDisabled,true);
    assert.equal(intelligenceReaderUi.governanceFormDisabled,true);
    assert.equal(intelligenceReaderUi.signalImportDisabled,true);
    assert.equal(intelligenceReaderUi.vaultImportDisabled,true);
    assert.equal(intelligenceReaderUi.otherBackupImportsDisabled,true);
    assert.equal(intelligenceReaderUi.runtimeControlsDisabled,true);
    assert.equal(intelligenceReaderUi.experimentalControlsDisabled,true,
      "reader tabs cannot run, import, lock, resolve or recover records through any Experimental writer UI");
    assert.equal(intelligenceReaderUi.ownerRecoveryCommitDisabled,true,
      "a reader cannot commit an Owner Recovery restore");
    assert.equal(intelligenceReaderUi.exportButtonsRemainEnabled,true,
      "reader tabs retain non-mutating export controls");

    await writerPage.locator("#signal-topic").fill("WP-03 reader control smoke");
    await writerPage.locator("#signal-observation").fill("Synthetic UI-only draft used to test cross-tab reader control gating.");
    await writerPage.locator("#signal-source-url").fill("https://example.com/apexvoidx-wp03-reader-control");
    await writerPage.locator("#signal-form button[type='submit']").click();
    await writerPage.waitForFunction(() => {
      const raw = localStorage.getItem("oddity-intelligence-signals-v1");
      return raw && JSON.parse(raw).some(signal => signal.topic === "WP-03 reader control smoke");
    });
    await readerPage.reload({waitUntil:"networkidle"});
    await openExperimentalModules(readerPage);
    await openAdvancedModules(readerPage);
    await readerPage.waitForFunction(() =>
      window.ApexVoidXWriterElectionInstance &&
      window.ApexVoidXWriterElectionInstance.snapshot().state === "reader" &&
      document.querySelector("#draft-results button.signal-promote"));
    const dynamicDraftReader = await readerPage.locator("#draft-results button.signal-promote").first().evaluate(button => ({
      disabled:button.disabled,
      ariaDisabled:button.getAttribute("aria-disabled")
    }));
    assert.equal(dynamicDraftReader.disabled,true,
      "a draft promotion button created after cross-tab state refresh is disabled for a reader");
    assert.equal(dynamicDraftReader.ariaDisabled,"true");

    const homeReaderPage = await persistent.newPage();
    await homeReaderPage.goto(origin + "/", { waitUntil:"networkidle" });
    await homeReaderPage.waitForFunction(() =>
      window.ApexVoidXWriterElectionInstance &&
      window.ApexVoidXWriterElectionInstance.snapshot().state === "reader");
    const homeReaderUi = await homeReaderPage.evaluate(() => ({
      status:document.getElementById("writer-status").textContent,
      state:document.getElementById("writer-status").getAttribute("data-writer-state"),
      runDisabled:document.getElementById("scanner-run-button").disabled,
      importDisabled:document.getElementById("history-import-button").disabled,
      clearDisabled:document.getElementById("history-clear-button").disabled,
      exportDisabled:document.getElementById("history-export-button").disabled
    }));
    assert.equal(homeReaderUi.state,"reader");
    assert.match(homeReaderUi.status,/read-only/i);
    assert.equal(homeReaderUi.runDisabled,true);
    assert.equal(homeReaderUi.importDisabled,true);
    assert.equal(homeReaderUi.clearDisabled,true);
    assert.equal(homeReaderUi.exportDisabled,false,
      "a reader keeps non-mutating export available");
    await homeReaderPage.close();

    const researchReaderPage = await persistent.newPage();
    await researchReaderPage.goto(origin + "/research/#/milestones", { waitUntil:"networkidle" });
    await researchReaderPage.waitForFunction(() =>
      window.ApexVoidXWriterElectionInstance &&
      window.ApexVoidXWriterElectionInstance.snapshot().state === "reader");
    await researchReaderPage.waitForFunction(() =>
      document.getElementById("writer-status") &&
      document.getElementById("writer-status").getAttribute("data-writer-state") === "reader");
    const researchMutationUi = await researchReaderPage.evaluate(() => ({
      state:document.getElementById("writer-status").getAttribute("data-writer-state"),
      disabledActions:Array.from(document.querySelectorAll("#content button.avx-btn")).every(el => el.disabled),
      disabledInputs:Array.from(document.querySelectorAll("#content input, #content textarea, #content select")).every(el => el.disabled)
    }));
    assert.equal(researchMutationUi.state,"reader");
    assert.equal(researchMutationUi.disabledActions,true);
    assert.equal(researchMutationUi.disabledInputs,true);

    await researchReaderPage.evaluate(() => { location.hash = "#/data"; });
    await researchReaderPage.waitForFunction(() => document.getElementById("btn-export") &&
      document.getElementById("btn-copy-export") && document.getElementById("btn-import-text"));
    const researchBackupUi = await researchReaderPage.evaluate(() => ({
      exportEnabled:!document.getElementById("btn-export").disabled,
      copyEnabled:!document.getElementById("btn-copy-export").disabled,
      importFileDisabled:document.getElementById("imp-file").disabled,
      importTextDisabled:document.getElementById("imp-text").disabled,
      importButtonDisabled:document.getElementById("btn-import-text").disabled,
      destructiveDisabled:Array.from(document.querySelectorAll("#content button.avx-btn")).filter(el =>
        el.id !== "btn-export" && el.id !== "btn-copy-export").every(el => el.disabled)
    }));
    assert.equal(researchBackupUi.exportEnabled,true);
    assert.equal(researchBackupUi.copyEnabled,true);
    assert.equal(researchBackupUi.importFileDisabled,true);
    assert.equal(researchBackupUi.importTextDisabled,true);
    assert.equal(researchBackupUi.importButtonDisabled,true);
    assert.equal(researchBackupUi.destructiveDisabled,true,
      "read-only Research tabs retain export/copy but cannot import or clear local entries");
    const researchReaderWrite = await researchReaderPage.evaluate(async () => {
      const key = "avx-workspace-v1";
      const before = localStorage.getItem(key);
      let blocked = false, errorName = "";
      try { await window.AVX.store.addListItem("mismatches",
        "WP-03 read-only research mutation must be refused", null); }
      catch (error) { blocked = true; errorName = error && error.name || ""; }
      return { blocked, errorName, before, after:localStorage.getItem(key) };
    });
    assert.equal(researchReaderWrite.blocked,true,
      "Research public mutation API must refuse a same-profile reader, not just disable its UI");
    assert.equal(researchReaderWrite.after,researchReaderWrite.before,
      "Research reader mutation must leave canonical bytes unchanged");
    await researchReaderPage.close();

    // Exercise the three previously missing paired-profile write paths:
    // CLR legacy bridge, Prediction Ledger UI, and Native Browsing session/lease.
    const clrWriterResult = await writerPage.evaluate(() => {
      const bridge = window.ApexExperienceBridge.createBridge({
        storage:localStorage, eventTarget:window,
        resilience:window.ApexResilience, hode:window.ApexHODE,
        requireKernel:true
      });
      const result = bridge.capture({
        id:"wp03-profile-clr-writer",
        category:"operation",
        title:"WP-03 paired-profile CLR writer event",
        detail:"Synthetic browser acceptance proves the elected writer can persist a CLR legacy bridge event.",
        component:"wp03-profile",
        tags:["wp03","clr","writer"],
        outcome:"neutral"
      });
      const keys = [
        bridge.keys.ledger,bridge.keys.pin,bridge.keys.pending,
        bridge.keys.queue,bridge.keys.quarantine,bridge.keys.pendingQuarantine,
        "apexvoidx-learning-kernel-v2"
      ];
      return {
        result, keys,
        bytes:keys.map(key => [key,localStorage.getItem(key)])
      };
    });
    assert.equal(clrWriterResult.result.ok,true,
      "CLR legacy bridge capture must succeed in the elected writer tab");
    assert.equal(clrWriterResult.result.committed,true,
      "CLR legacy bridge event must drain and commit in the elected writer tab");
    assert.ok(clrWriterResult.bytes.some(([key,raw]) =>
      key === "apexvoidx-clr-ledger-v1" && raw !== null),
      "CLR ledger must persist for the elected writer");

    const clrReaderResult = await readerPage.evaluate(keys => {
      const before = keys.map(key => [key,localStorage.getItem(key)]);
      const bridge = window.ApexExperienceBridge.createBridge({
        storage:localStorage, eventTarget:window,
        resilience:window.ApexResilience, hode:window.ApexHODE,
        requireKernel:true
      });
      const result = bridge.capture({
        id:"wp03-profile-clr-reader",
        category:"operation",
        title:"WP-03 paired-profile CLR reader attempt",
        detail:"This synthetic reader event must not reach the shared CLR or experience index.",
        component:"wp03-profile",
        tags:["wp03","clr","reader"],
        outcome:"neutral"
      });
      const after = keys.map(key => [key,localStorage.getItem(key)]);
      return {result,before,after,unchanged:JSON.stringify(before)===JSON.stringify(after)};
    },clrWriterResult.keys);
    assert.equal(clrReaderResult.result.ok,false,
      "CLR legacy bridge actual capture API must refuse a same-profile reader");
    assert.equal(clrReaderResult.unchanged,true,
      "CLR reader capture must preserve every captured canonical byte");

    const predictionWriter = await writerPage.evaluate(() => {
      const now = Date.now();
      const fieldValues = {
        "pl-id":"wp03-profile-prediction",
        "pl-subject":"software_test",
        "pl-proposition":"The isolated browser acceptance will preserve this synthetic local fixture.",
        "pl-resolution":"Confirm the synthetic prediction record remains in the isolated local ledger.",
        "pl-source":"APEXVOIDX isolated browser smoke fixture",
        "pl-deadline":new Date(now + 14 * 86400000).toISOString().slice(0,16),
        "pl-timezone":"America/Toronto",
        "pl-probability":"50",
        "pl-comparator":"50",
        "pl-tie":"Exact parity is recorded as a tie.",
        "pl-void":"Void only if fixture setup fails before locking.",
        "pl-counter":"Checked the existing ledger for duplicate fixture IDs and counter-cases.",
        "pl-roots":"isolated-browser-smoke"
      };
      Object.keys(fieldValues).forEach(id => {
        document.getElementById(id).value = fieldValues[id];
      });
      document.getElementById("pl-evidence").value =
        "The synthetic fixture is written only to validate local Prediction Ledger writer and reader controls. || source=APEXVOIDX isolated browser smoke fixture || url=https://example.com/apexvoidx-wp03-prediction-fixture || retrievedAt=" +
        new Date(now - 60000).toISOString() + " || locator=synthetic-test-record-001";
      document.getElementById("pl-not-resolved").checked = true;
      document.getElementById("pl-lock").click();
      const raw = localStorage.getItem("apexvoidx-prediction-ledger-v1");
      return {raw,status:document.getElementById("pl-output").textContent};
    });
    const predictionRecords = JSON.parse(predictionWriter.raw || "null");
    assert.equal(Array.isArray(predictionRecords),true,
      "the Prediction Ledger writer UI must persist an array");
    assert.equal(predictionRecords.length,1,
      "the Prediction Ledger lock control must create exactly one synthetic record");
    assert.match(predictionWriter.status,/Locked prediction wp03-profile-prediction/);
    const predictionJson = JSON.stringify({records:predictionRecords});
    const predictionImportPath = path.join(profileDir,"wp03-prediction-import.json");
    fs.writeFileSync(predictionImportPath,predictionJson,"utf8");
    await writerPage.locator("#pl-import").setInputFiles(predictionImportPath);
    await writerPage.waitForFunction(() =>
      document.getElementById("pl-output").textContent.includes("Imported and verified 1 locked record"));
    const predictionBeforeReader = await writerPage.evaluate(() =>
      localStorage.getItem("apexvoidx-prediction-ledger-v1"));
    const predictionReaderResult = await readerPage.evaluate(json => {
      const before = localStorage.getItem("apexvoidx-prediction-ledger-v1");
      document.getElementById("pl-lock").dispatchEvent(
        new MouseEvent("click",{bubbles:true,cancelable:true}));
      const transfer = new DataTransfer();
      transfer.items.add(new File([json],"wp03-prediction-import.json",
        {type:"application/json"}));
      const input = document.getElementById("pl-import");
      input.files = transfer.files;
      input.dispatchEvent(new Event("change",{bubbles:true}));
      return {before,disabled:input.disabled,lockDisabled:document.getElementById("pl-lock").disabled};
    },predictionJson);
    await readerPage.waitForFunction(() =>
      document.getElementById("pl-output").textContent.includes("Import refused:"));
    const predictionAfterReader = await readerPage.evaluate(() =>
      localStorage.getItem("apexvoidx-prediction-ledger-v1"));
    assert.equal(predictionReaderResult.lockDisabled,true,
      "Prediction Ledger lock UI must be disabled for a reader");
    assert.equal(predictionReaderResult.disabled,true,
      "Prediction Ledger import UI must be disabled for a reader");
    assert.match(await readerPage.locator("#pl-output").innerText(),/Import refused:/,
      "a programmatically dispatched reader import must reach the explicit fail-closed handler");
    assert.equal(predictionAfterReader,predictionBeforeReader,
      "Prediction Ledger reader lock/import attempts must preserve exact shared bytes");

    // Install a non-networking pending fetch in the elected writer tab. It
    // remains pending until the owner stops the session and aborts the request.
    await writerPage.evaluate(() => {
      window.__wp03NativeBrowsingFetchCalls = 0;
      window.fetch = function (_url, options) {
        window.__wp03NativeBrowsingFetchCalls += 1;
        return new Promise((resolve,reject) => {
          if (options && options.signal) {
            if (options.signal.aborted) {
              reject(new DOMException("Synthetic Native Browsing stop","AbortError"));
              return;
            }
            options.signal.addEventListener("abort",() => {
              reject(new DOMException("Synthetic Native Browsing stop","AbortError"));
            },{once:true});
          }
        });
      };
    });
    await writerPage.locator("#ur-mode").selectOption("native");
    await writerPage.locator("#nb-minutes").fill("60");
    await writerPage.locator("#nb-interval").fill("5");
    await writerPage.locator("#nb-session-toggle").click();
    await writerPage.waitForFunction(() => {
      const state = JSON.parse(localStorage.getItem("apexvoidx-native-browsing-v2") || "null");
      return state && state.enabled === true &&
        !!localStorage.getItem("apexvoidx-native-browsing-v2-lease") &&
        window.__wp03NativeBrowsingFetchCalls > 0;
    },null,{timeout:10000});
    const nativeBrowsingReaderBefore = await readerPage.evaluate(() => ({
      stateRaw:localStorage.getItem("apexvoidx-native-browsing-v2"),
      leaseRaw:localStorage.getItem("apexvoidx-native-browsing-v2-lease"),
      buttonDisabled:document.getElementById("nb-session-toggle").disabled,
      fetchCalls:window.__wp03NativeBrowsingFetchCalls || 0
    }));
    const nativeBrowsingReaderAttempt = await readerPage.evaluate(() => {
      document.getElementById("nb-session-toggle").dispatchEvent(
        new MouseEvent("click",{bubbles:true,cancelable:true}));
      const sessionMessage = document.getElementById("nb-panel").textContent;
      const autoToggle = document.getElementById("nb-auto-initiate");
      autoToggle.checked = true;
      autoToggle.dispatchEvent(new Event("change",{bubbles:true}));
      return {
        stateRaw:localStorage.getItem("apexvoidx-native-browsing-v2"),
        leaseRaw:localStorage.getItem("apexvoidx-native-browsing-v2-lease"),
        message:sessionMessage,
        autoMessage:document.getElementById("nb-panel").textContent,
        autoChecked:autoToggle.checked,
        fetchCalls:window.__wp03NativeBrowsingFetchCalls || 0
      };
    });
    const forgedStopMessage = await readerPage.evaluate(async () => {
      const channel = new BroadcastChannel("apexvoidx-native-browsing");
      channel.postMessage({
        type:"apexvoidx-native-browsing-stop",
        tabId:"forged-reader-notification"
      });
      await new Promise(resolve => setTimeout(resolve,250));
      channel.close();
      return document.getElementById("nb-panel").textContent;
    });
    assert.match(forgedStopMessage,/unverified cross-tab stop notification ignored/i,
      "a reader-forged BroadcastChannel stop message is rejected unless saved state verifies owner shutdown");
    assert.equal(nativeBrowsingReaderBefore.buttonDisabled,true,
      "Native Browsing session control must be disabled in a read-only tab");
    assert.equal(nativeBrowsingReaderAttempt.stateRaw,nativeBrowsingReaderBefore.stateRaw,
      "a programmatically dispatched reader stop attempt must not change shared session state");
    assert.equal(nativeBrowsingReaderAttempt.leaseRaw,nativeBrowsingReaderBefore.leaseRaw,
      "a reader stop attempt must not remove or alter the active writer lease");
    assert.equal(nativeBrowsingReaderAttempt.fetchCalls,0,
      "the read-only tab must never initiate a Native Browsing fetch");
    assert.match(nativeBrowsingReaderAttempt.message,/control refused.*read-only/i,
      "the reader receives an explicit refusal instead of broadcasting a stop");
    assert.equal(nativeBrowsingReaderAttempt.autoChecked,false,
      "the reader cannot change the persisted Native Browsing auto-initiate setting");
    assert.match(nativeBrowsingReaderAttempt.autoMessage,/auto-initiate change refused.*read-only/i,
      "read-only auto-initiate changes are explicitly refused");
    const nativeBrowsingWriterStillActive = await writerPage.evaluate(() => ({
      state:JSON.parse(localStorage.getItem("apexvoidx-native-browsing-v2") || "null"),
      lease:JSON.parse(localStorage.getItem("apexvoidx-native-browsing-v2-lease") || "null"),
      fetchCalls:window.__wp03NativeBrowsingFetchCalls
    }));
    assert.equal(nativeBrowsingWriterStillActive.state.enabled,true,
      "a reader cannot broadcast a stop that disables the active writer's session");
    assert.ok(nativeBrowsingWriterStillActive.lease &&
      nativeBrowsingWriterStillActive.lease.leaseOwnerInstanceId,
      "the elected writer retains its live Native Browsing lease");
    assert.ok(nativeBrowsingWriterStillActive.fetchCalls>0,
      "the writer's synthetic in-flight fetch remains active after the reader attempt");
    await writerPage.locator("#nb-session-toggle").click();
    await writerPage.waitForFunction(() => {
      const state = JSON.parse(localStorage.getItem("apexvoidx-native-browsing-v2") || "null");
      return state && state.enabled === false &&
        localStorage.getItem("apexvoidx-native-browsing-v2-lease") === null;
    },null,{timeout:10000});
    await readerPage.waitForFunction(() => {
      const state = JSON.parse(localStorage.getItem("apexvoidx-native-browsing-v2") || "null");
      return state && state.enabled === false;
    },null,{timeout:5000});

    // Directly challenge the recovery API from the reader tab, not only its
    // disabled controls. Preparation is read-only; commit must fail closed.
    const recoveryBundle = await writerPage.evaluate(() => {
      const storage = localStorage;
      const election = window.ApexVoidXWriterElectionInstance;
      const kernel = window.ApexLearningKernel.createKernel({
        storage, resilience:window.ApexResilience, hode:window.ApexHODE
      });
      const bridge = window.ApexExperienceBridge.createBridge({
        storage, eventTarget:window, resilience:window.ApexResilience,
        hode:window.ApexHODE, nativeBrowsing:window.ApexNativeBrowsing,
        aci:window.ApexACI, learningKernel:kernel, requireKernel:true
      });
      const manager = window.ApexVoidXRecoveryPackage.createManager({
        storage, hode:window.ApexHODE, oddityLearning:window.OddityLearning,
        kernel, governance:bridge.learningGovernance, bridge,
        nativeBrowsing:window.ApexNativeBrowsing,
        nativeStoreAdapter:window.ApexNativeStore.createWriterAdapter(storage,election),
        writerElection:election, signalsTransfer:window.ApexVoidXSignalsTransfer,
        scannerTransfer:window.ApexVoidXScannerHistoryTransfer
      });
      return manager.exportBundle();
    });
    const recoveryReaderResult = await readerPage.evaluate(async bundle => {
      const storage = localStorage;
      const election = window.ApexVoidXWriterElectionInstance;
      const before = Object.keys(storage).sort().map(key => [key,storage.getItem(key)]);
      const kernel = window.ApexLearningKernel.createKernel({
        storage, resilience:window.ApexResilience, hode:window.ApexHODE
      });
      const bridge = window.ApexExperienceBridge.createBridge({
        storage, eventTarget:window, resilience:window.ApexResilience,
        hode:window.ApexHODE, nativeBrowsing:window.ApexNativeBrowsing,
        aci:window.ApexACI, learningKernel:kernel, requireKernel:true
      });
      const manager = window.ApexVoidXRecoveryPackage.createManager({
        storage, hode:window.ApexHODE, oddityLearning:window.OddityLearning,
        kernel, governance:bridge.learningGovernance, bridge,
        nativeBrowsing:window.ApexNativeBrowsing,
        nativeStoreAdapter:window.ApexNativeStore.createWriterAdapter(storage,election),
        writerElection:election, signalsTransfer:window.ApexVoidXSignalsTransfer,
        scannerTransfer:window.ApexVoidXScannerHistoryTransfer
      });
      const prepared = manager.prepareRestore(bundle);
      const result = await manager.commitRestore(true);
      const after = Object.keys(storage).sort().map(key => [key,storage.getItem(key)]);
      return {prepared, result,
        byteForByteUnchanged:JSON.stringify(before)===JSON.stringify(after),
        electionState:election.snapshot().state};
    },recoveryBundle);
    assert.equal(recoveryReaderResult.electionState,"reader");
    assert.equal(recoveryReaderResult.prepared.ok,true,
      "same-profile Recovery Package preview should be available to the reader without writing");
    assert.equal(recoveryReaderResult.result.ok,false,
      "a direct Recovery Package commit call must be denied to the read-only tab even with ownerConfirmed=true");
    assert.match(recoveryReaderResult.result.reason,/writer|read-only|recovery/i,
      "the direct recovery API returns an explicit writer-authority refusal");
    assert.equal(recoveryReaderResult.byteForByteUnchanged,true,
      "a reader's prepare/commit attempt leaves every localStorage key byte-for-byte unchanged");

    await writerPage.locator("#native-title-input").fill("Design A persistent writer record");
    await writerPage.locator("#native-claim-input").fill(
      "The elected writer stores one verified record in the shared browser profile");
    await writerPage.locator("#native-source-input").fill("browser-smoke");
    await writerPage.locator("#native-store-save").click();
    await writerPage.waitForFunction(k => {
      const raw = localStorage.getItem(k);
      return raw && JSON.parse(raw).length === 1;
    }, key);

    const readerResult = await readerPage.evaluate(async k => {
      const election = window.ApexVoidXWriterElectionInstance;
      const adapter = window.ApexNativeStore.createWriterAdapter(localStorage, election);
      const before = localStorage.getItem(k);
      const existing = adapter.load()[0];
      let refused = 0;
      for (let i = 0; i < 100; i++) {
        try { await adapter.append(existing); }
        catch (error) { if (error && error.name === "ReadOnlyWriterError") refused++; else throw error; }
      }
      for (let i = 0; i < 100; i++) {
        const record = window.ApexNativeStore.createRecord({
          title: "Reader attempted record " + i,
          claim: "A non-writer tab must never append this independent record " + i,
          source: "browser-smoke-reader"
        });
        try { await adapter.append(record); }
        catch (error) { if (error && error.name === "ReadOnlyWriterError") refused++; else throw error; }
      }
      let directAdapterDenied = false;
      try { window.ApexNativeStore.storageAdapter(localStorage); }
      catch (_) { directAdapterDenied = true; }

      /* Probe every named same-origin canonical store through both the
         normal Storage methods and direct prototype invocation. The fence
         is the last-resort boundary for the legacy synchronous callsites. */
      // Probe the managed localStorage records; static site scan found no IndexedDB writer.
      const keys = [
        "oddity-intelligence-vault-v1",
        "apexvoidx-vault-event-log-v1",
        "oddity-learning-v1",
        "apexvoidx.aci.v1",
        "apexvoidx-learning-kernel-v2",
        "apexvoidx-learning-kernel-v1",
        "apexvoidx-learning-governance-v2",
        "apexvoidx-learning-governance-v1",
        "apexvoidx-clr-ledger-v1",
        "apexvoidx-clr-pin-v1",
        "apexvoidx-clr-ledger-v1-pending",
        "apexvoidx-experience-bridge-v1",
        "apexvoidx-native-browsing-v2",
        "apexvoidx-native-browsing-v2-lease",
        "oddity-intelligence-signals-v1",
        "oddity-console-scanner-history-v1",
        "apexvoidx.native-store.v1",
        "avx-workspace-v1",
        "apexvoidx-ime-memory-v1",
        "apexvoidx-pel-memory-v1",
        "apexvoidx-acs-memory-v1",
        "apexvoidx.odi.v1",
        "apexvoidx-owner-recovery-transaction-v1",
        "apexvoidx.aci.v1.corrupt-backup",
        "apexvoidx-learning-kernel-v2-quarantine",
        "apexvoidx-learning-governance-v1-quarantine",
        "apexvoidx-learning-governance-v2-quarantine",
        "apexvoidx-clr-ledger-v1-quarantine",
        "apexvoidx-clr-ledger-v1-pending-quarantine",
        "apexvoidx-experience-bridge-v1-quarantine",
        "apexvoidx.native-store.v1.quarantine.v1",
        "apexvoidx.native-store.v1.quarantine.v1.1",
        "apexvoidx.native-store.v1.quarantine-lock.v1",
        "apexvoidx-unknowns-register-v1",
        "apexvoidx-prediction-ledger-v1",
        "oddity-intelligence-vault-v1.quarantine.20270101210000",
        "apexvoidx-vault-event-log-v1.projection-quarantine.20270101210000"
      ];
      const beforeAll = keys.map(key => [key, localStorage.getItem(key)]);
      let directWriteRefusals = 0, directRemoveRefusals = 0;
      let prototypeWriteRefusals = 0, prototypeRemoveRefusals = 0;
      const refusalNames = [];
      keys.forEach((key, index) => {
        try { localStorage.setItem(key, "reader-write-" + index); }
        catch (error) {
          directWriteRefusals++;
          refusalNames.push(error && error.name);
        }
        try { localStorage.removeItem(key); }
        catch (error) {
          directRemoveRefusals++;
          refusalNames.push(error && error.name);
        }
        try { Storage.prototype.setItem.call(localStorage, key, "prototype-reader-write-" + index); }
        catch (error) {
          prototypeWriteRefusals++;
          refusalNames.push(error && error.name);
        }
        try { Storage.prototype.removeItem.call(localStorage, key); }
        catch (error) {
          prototypeRemoveRefusals++;
          refusalNames.push(error && error.name);
        }
      });
      const afterAll = keys.map(key => [key, localStorage.getItem(key)]);
      let clearRefused = false;
      try { localStorage.clear(); }
      catch (error) { clearRefused = error && error.name === "StorageClearForbiddenError"; }
      sessionStorage.setItem("apexvoidx-reader-session-only","tab-local");
      return {
        refused,
        directAdapterDenied,
        before,
        after: localStorage.getItem(k),
        directWriteRefusals, directRemoveRefusals,
        prototypeWriteRefusals, prototypeRemoveRefusals,
        allCanonicalBytesUnchanged: JSON.stringify(beforeAll) === JSON.stringify(afterAll),
        // Return the count with the result; the keys array is page-context local.
        canonicalProbeCount: keys.length,
        clearRefused,
        sessionStorageUnaffected: sessionStorage.getItem("apexvoidx-reader-session-only") === "tab-local",
        refusalNames: Array.from(new Set(refusalNames)),
        saveButtonDisabled: document.getElementById("native-store-save").disabled
      };
    }, key);
    assert.equal(readerResult.refused, 200,
      "all same-record and distinct-record reader mutations must be refused");
    assert.equal(readerResult.directAdapterDenied, true,
      "the browser legacy synchronous adapter must not be exposed as a write bypass");
    assert.equal(readerResult.after, readerResult.before,
      "reader attempts must leave canonical bytes byte-for-byte unchanged");
    const canonicalProbeCount = readerResult.canonicalProbeCount;
    assert.equal(readerResult.directWriteRefusals,canonicalProbeCount,
      "every direct legacy localStorage setItem call must be refused in the reader");
    assert.equal(readerResult.directRemoveRefusals,canonicalProbeCount,
      "every direct legacy localStorage removeItem call must be refused in the reader");
    assert.equal(readerResult.prototypeWriteRefusals,canonicalProbeCount,
      "direct Storage.prototype.setItem invocation must not bypass the fence");
    assert.equal(readerResult.prototypeRemoveRefusals,canonicalProbeCount,
      "direct Storage.prototype.removeItem invocation must not bypass the fence");
    assert.equal(readerResult.allCanonicalBytesUnchanged,true,
      "every named canonical store and recovery key must remain byte-for-byte unchanged");
    assert.equal(readerResult.clearRefused,true,
      "localStorage.clear is never permitted, including from the elected writer");
    assert.equal(readerResult.sessionStorageUnaffected,true,
      "tab-local sessionStorage is not part of cross-tab canonical storage");
    assert.equal(readerResult.saveButtonDisabled, true,
      "read-only UI must disable the canonical save control");

    // The Intelligence route lazy-loads the grader; load the canonical asset for this synthetic verdict fixture.
    await writerPage.addScriptTag({url:origin + "/assets/grader.js"});
    // Exercise actual specialist module writer APIs in the elected writer tab.
    const moduleWriterResult = await writerPage.evaluate(() => {
      const aci = window.ApexACI.createStore(localStorage);
      aci.load();
      const aciEvent = aci.captureInvestigation({
        id:"wp03-profile-aci-writer",
        context:{ claim:"Synthetic profile-only ACI writer check" }
      });
      const kernel = window.ApexLearningKernel.createKernel({
        storage:localStorage, hode:window.ApexHODE
      });
      const alkEvent = kernel.capture({
        id:"wp03-profile-alk-writer", category:"failure",
        title:"WP-03 profile writer event",
        detail:"Synthetic failure observation proving elected-writer memory persistence.",
        component:"wp03-profile", tags:["wp03","profile"], outcome:"failure"
      });
      if (!alkEvent.ok) throw new Error("ALK writer capture failed: " + alkEvent.reason);
      const governance = window.ApexLearningGovernance.createGovernance({
        storage:localStorage, hode:window.ApexHODE, learningKernel:kernel
      });
      const lesson = governance.propose({
        id:"wp03-profile-lesson",
        title:"WP-03 persistent-profile writer lesson",
        component:"wp03-profile",
        rootCause:"Synthetic test-only cause for the two-context writer check.",
        correction:"Use the elected writer for canonical module persistence.",
        prevention:"Exercise the same module API from both elected and reader tabs.",
        tags:["wp03","profile"],
        sourceEventIds:[alkEvent.id]
      });
      const unknowns = window.ApexUnknownsRegister.storageAdapter(localStorage);
      const priorUnknowns = unknowns.load();
      const entry = window.ApexUnknownsRegister.openUnknown({
        unknown:"WP-03 profile-only unknown register writer acceptance",
        resolutionTest:"Confirm the actual Unknowns Register writer saves this test entry.",
        owner:"browser-smoke", source:"browser-smoke"
      }, priorUnknowns, {now:"2027-01-02T00:00:00.000Z"});
      unknowns.save(priorUnknowns.concat([entry]));
      const vault = window.ApexVaultEventStore.createStore(localStorage);
      const ready = vault.ensure();
      if (!ready.ok) throw new Error("Vault writer precondition failed: " + ready.reason);
      // A Vault event must contain a fully valid, grader-shaped verdict.
      // A partial metadata stub can be persisted as a projection but must
      // never be treated as a restorable claim record.
      const vaultClaim = "Synthetic WP-03 profile writer acceptance claim.";
      const vaultClaimRecord = window.ApexVoidXScannerEvidenceCapture.capture({
        recordId:"wp03-profile-vault-record",
        claim:vaultClaim,
        sourceUrl:"https://wp03-profile.example/report",
        sourceRole:"primary",
        sourceStance:"supporting",
        sourcePassage:"The synthetic acceptance source reports the test fixture value.",
        sourceInspected:true,
        sourceSearchQuery:"",
        assertedCorroboration:0,
        counterSearched:false,
        counterQuery:""
      });
      const vaultGrade = window.OddityGrader.grade({
        claim:vaultClaim, subject:"science", source:"primary",
        corroboration:0, extraordinary:"ordinary", flags:[]
      }, null);
      const vaultEntry = {
        id:"wp03-profile-vault-record",
        claim:vaultClaim, subject:"science",
        score:vaultGrade.score, originalScore:vaultGrade.score,
        band:vaultGrade.band, checks:vaultGrade.checks,
        filedAt:"2027-01-02T00:00:00.000Z", outcome:null,
        history:[{type:"filed",at:"2027-01-02T00:00:00.000Z",
          score:vaultGrade.score,system:"claim"}],
        claimRecord:vaultClaimRecord
      };
      const vaultWrite = vault.append({
        type:"record-snapshot-upserted",
        recordId:"wp03-profile-vault-record",
        idempotencyKey:"wp03-profile-vault-record",
        payload:{record:vaultEntry}
      });
      if (!vaultWrite.ok || !vaultWrite.persisted)
        throw new Error("Vault writer append failed: " + vaultWrite.reason);
      const moduleKeys = [
        "apexvoidx.aci.v1", "apexvoidx-learning-kernel-v2",
        "apexvoidx-learning-governance-v2", "apexvoidx-unknowns-register-v1",
        "apexvoidx-vault-event-log-v1", "oddity-intelligence-vault-v1"
      ];
      return {
        aciPersisted:aciEvent.persisted === true,
        alkPersisted:alkEvent.ok === true,
        governancePersisted:lesson.ok === true && lesson.persisted === true,
        unknownsPersisted:localStorage.getItem("apexvoidx-unknowns-register-v1") !== null,
        vaultPersisted:vaultWrite.persisted === true,
        keys:moduleKeys,
        bytes:moduleKeys.map(key => [key,localStorage.getItem(key)])
      };
    });
    assert.equal(moduleWriterResult.aciPersisted,true,
      "ACI actual writer API must persist from the elected tab");
    assert.equal(moduleWriterResult.alkPersisted,true,
      "ALK actual writer API must persist from the elected tab");
    assert.equal(moduleWriterResult.governancePersisted,true,
      "Learning Governance actual proposal API must persist from the elected tab");
    assert.equal(moduleWriterResult.unknownsPersisted,true,
      "Unknowns Register actual adapter must persist from the elected tab");
    assert.equal(moduleWriterResult.vaultPersisted,true,
      "Vault actual event append API must persist from the elected tab");

    const moduleReaderResult = await readerPage.evaluate(keys => {
      const before = keys.map(key => [key,localStorage.getItem(key)]);
      const aci = window.ApexACI.createStore(localStorage);
      aci.load();
      const aciEvent = aci.captureInvestigation({
        id:"wp03-profile-aci-reader",
        context:{ claim:"Synthetic reader attempt against ACI actual API" }
      });
      const kernel = window.ApexLearningKernel.createKernel({
        storage:localStorage, hode:window.ApexHODE
      });
      const alkEvent = kernel.capture({
        id:"wp03-profile-alk-reader", category:"failure",
        title:"WP-03 reader attempt",
        detail:"This reader memory event must not reach canonical storage.",
        component:"wp03-profile", tags:["wp03","reader"], outcome:"failure"
      });
      const governance = window.ApexLearningGovernance.createGovernance({
        storage:localStorage, hode:window.ApexHODE, learningKernel:kernel
      });
      const lesson = governance.propose({
        id:"wp03-profile-reader-lesson",
        title:"WP-03 reader lesson attempt",
        component:"wp03-profile",
        rootCause:"Synthetic test reader attempt.",
        correction:"Use the elected writer.",
        prevention:"Retain the single-writer invariant.",
        tags:["wp03","reader"], sourceEventIds:["wp03-profile-alk-writer"]
      });
      const unknowns = window.ApexUnknownsRegister.storageAdapter(localStorage);
      const existing = unknowns.load();
      const entry = window.ApexUnknownsRegister.openUnknown({
        unknown:"WP-03 reader must not save Unknowns Register",
        resolutionTest:"Prove the same-profile reader is blocked.",
        owner:"browser-smoke", source:"browser-smoke"
      }, existing, {now:"2027-01-02T00:00:01.000Z"});
      let unknownBlocked = false;
      try { unknowns.save(existing.concat([entry])); }
      catch (_) { unknownBlocked = true; }
      const vault = window.ApexVaultEventStore.createStore(localStorage);
      const vaultWrite = vault.append({
        type:"record-snapshot-upserted",
        recordId:"wp03-profile-reader-vault-record",
        idempotencyKey:"wp03-profile-reader-vault-record",
        payload:{record:{id:"wp03-profile-reader-vault-record"}}
      });
      const after = keys.map(key => [key,localStorage.getItem(key)]);
      return {
        aciBlocked:aciEvent.persisted === false,
        alkBlocked:alkEvent.ok === false,
        governanceBlocked:lesson.ok === false,
        unknownBlocked,
        vaultBlocked:vaultWrite.ok === false,
        before, after, unchanged:JSON.stringify(before) === JSON.stringify(after)
      };
    }, moduleWriterResult.keys);
    assert.equal(moduleReaderResult.aciBlocked,true,
      "ACI actual mutator must fail closed in a reader tab");
    assert.equal(moduleReaderResult.alkBlocked,true,
      "ALK actual capture API must fail closed in a reader tab");
    assert.equal(moduleReaderResult.governanceBlocked,true,
      "Learning Governance actual proposal API must fail closed in a reader tab");
    assert.equal(moduleReaderResult.unknownBlocked,true,
      "Unknowns Register actual adapter must fail closed in a reader tab");
    assert.equal(moduleReaderResult.vaultBlocked,true,
      "Vault actual event append API must fail closed in a reader tab");
    assert.equal(moduleReaderResult.unchanged,true,
      "all module canonical bytes must remain exactly unchanged after actual reader mutator attempts");

    // Preserve a real v1 Native Store record, deny migration to the reader,
    // then apply and roll it back only through the elected writer adapter.
    const migrationSeed = await writerPage.evaluate(async k => {
      const election = window.ApexVoidXWriterElectionInstance;
      const adapter = window.ApexNativeStore.createWriterAdapter(localStorage,election);
      const record = window.ApexNativeStore.createRecord({
        title:"WP-03 Legacy Migration Profile Record",
        claim:"This synthetic v1 record exists only to exercise writer-gated migration.",
        source:"browser-smoke", locator:"wp03-profile-migration"
      }, {now:"2027-01-02T00:01:00.000Z"});
      delete record.integrityVersion;
      delete record.integrityAlgorithm;
      const canonical = [
        record.id,record.title,record.claim,record.createdAt,record.origin,
        record.provenance.source,record.provenance.locator,
        record.provenance.capturedAt
      ].join("|");
      let digest = 0x811c9dc5;
      for (let i = 0; i < canonical.length; i++) {
        digest ^= canonical.charCodeAt(i);
        digest = Math.imul(digest,0x01000193) >>> 0;
      }
      record.integrity = ("0000000" + digest.toString(16)).slice(-8);
      await adapter.append(record);
      return { originalRaw:localStorage.getItem(k), legacyId:record.id };
    }, key);
    const migrationReaderResult = await readerPage.evaluate(async k => {
      const adapter = window.ApexNativeStore.createWriterAdapter(
        localStorage,window.ApexVoidXWriterElectionInstance);
      const preview = adapter.previewIntegrityMigration();
      let denied = false, errorName = "";
      try {
        await adapter.applyIntegrityMigration({
          ownerConfirmed:true, reviewedLegacyFields:true,
          reviewNote:"A reader must not migrate the shared Native Store."
        });
      } catch (error) {
        denied = true;
        errorName = error && error.name || "";
      }
      return {
        migratableCount:preview.migratableCount,
        requiresLegacyOwnerReview:preview.requiresLegacyOwnerReview,
        denied, errorName, raw:localStorage.getItem(k)
      };
    }, key);
    assert.equal(migrationReaderResult.migratableCount,1);
    assert.equal(migrationReaderResult.requiresLegacyOwnerReview,true);
    assert.equal(migrationReaderResult.denied,true,
      "Native Store migration apply must be refused by a same-profile reader");
    assert.equal(migrationReaderResult.raw,migrationSeed.originalRaw,
      "reader migration attempts must preserve exact original Native Store bytes");
    const migrationWriterResult = await writerPage.evaluate(async k => {
      const adapter = window.ApexNativeStore.createWriterAdapter(
        localStorage,window.ApexVoidXWriterElectionInstance);
      const applied = await adapter.applyIntegrityMigration({
        ownerConfirmed:true, reviewedLegacyFields:true,
        reviewNote:"Synthetic browser acceptance: inspect and approve every unprotected legacy field before applying the reversible v2 format.",
        now:"2027-01-02T00:02:00.000Z"
      });
      const migrated = adapter.load();
      const backupRaw = localStorage.getItem(applied.backupKey);
      const backup = JSON.parse(backupRaw);
      const rollback = await adapter.rollbackIntegrityMigration(applied.migrationId);
      return {
        applied:applied.applied,
        v2Records:migrated.filter(record => record.integrityVersion === 2).length,
        backupOriginalMatches:backup.originalRaw === k.originalRaw,
        rollbackOk:rollback.rolledBack,
        restoredRaw:localStorage.getItem(k.key)
      };
    }, {key:key,originalRaw:migrationSeed.originalRaw});
    assert.equal(migrationWriterResult.applied,true);
    assert.equal(migrationWriterResult.v2Records,2);
    assert.equal(migrationWriterResult.backupOriginalMatches,true,
      "migration backup must contain exact pre-migration bytes");
    assert.equal(migrationWriterResult.rollbackOk,true);
    assert.equal(migrationWriterResult.restoredRaw,migrationSeed.originalRaw,
      "writer rollback must restore the exact pre-migration serialized value");

    await writerPage.close();
    await readerPage.waitForFunction(() =>
      window.ApexVoidXWriterElectionInstance.snapshot().state === "writer",
      null, { timeout: 12000 });
    /* Reader promotion forces a full reload to refresh in-memory stores;
       reopen the lazy Experimental layer in the newly hydrated document. */
    await openExperimentalModules(readerPage);
    await readerPage.locator("#native-title-input").fill("Design A re-elected writer record");
    await readerPage.locator("#native-claim-input").fill(
      "A reader may write only after it acquires the exclusive lifetime lock");
    await readerPage.locator("#native-source-input").fill("browser-smoke-re-election");
    await readerPage.locator("#native-store-save").click();
    await readerPage.waitForFunction(k => {
      const raw = localStorage.getItem(k);
      return raw && JSON.parse(raw).length === 3;
    }, key);

    await readerPage.goto(origin + "/research/#/milestones", {waitUntil:"networkidle"});
    await readerPage.waitForFunction(() => window.AVX && window.AVX.store &&
      window.ApexVoidXWriterElectionInstance &&
      window.ApexVoidXWriterElectionInstance.snapshot().state === "writer");
    const researchWriterResult = await readerPage.evaluate(async () => {
      const saved = await window.AVX.store.addListItem(
        "mismatches","WP-03 re-elected Research writer mutation",null);
      return {saved:saved === true, raw:localStorage.getItem("avx-workspace-v1")};
    });
    assert.equal(researchWriterResult.saved,true,
      "Research actual mutator must persist after the second tab is elected writer");
    assert.ok(researchWriterResult.raw.includes("WP-03 re-elected Research writer mutation"));
    await persistent.close();
    persistent = null;

    persistent = await chromium.launchPersistentContext(profileDir, {
      headless: true,
      acceptDownloads: true,
      args: ["--site-per-process"]
    });
    const reopenedPage = await persistent.newPage();
    await reopenedPage.goto(origin + "/intelligence/", { waitUntil: "networkidle" });
    await openExperimentalModules(reopenedPage);
    await reopenedPage.waitForFunction(() =>
      window.ApexVoidXWriterElectionInstance.snapshot().state === "writer");
    const reopened = await reopenedPage.evaluate(k => {
      const records = window.ApexNativeStore.createWriterAdapter(
        localStorage, window.ApexVoidXWriterElectionInstance).load();
      return { count: records.length, titles: records.map(record => record.title) };
    }, key);
    assert.equal(reopened.count, 3, "all elected-writer records must survive profile close/reopen");
    assert.deepEqual(reopened.titles, [
      "Design A persistent writer record",
      "WP-03 Legacy Migration Profile Record",
      "Design A re-elected writer record"
    ]);
    // Recovery fixture uses the canonical grader API, which is not a Core Intelligence-route dependency.
    await reopenedPage.addScriptTag({url:origin + "/assets/grader.js"});
    // After closing/reopening the persistent profile, exercise the actual
    // elected-writer Recovery Package commit while a second same-profile tab
    // remains read-only. This is a synthetic profile-only round trip: no
    // owner data, external backup or production profile is involved.
    await openAdvancedModules(reopenedPage);
    const recoveryWriterBundle = await reopenedPage.evaluate(() => {
      const storage = localStorage;
      const election = window.ApexVoidXWriterElectionInstance;
      const kernel = window.ApexLearningKernel.createKernel({
        storage, resilience:window.ApexResilience, hode:window.ApexHODE
      });
      const bridge = window.ApexExperienceBridge.createBridge({
        storage, eventTarget:window, resilience:window.ApexResilience,
        hode:window.ApexHODE, nativeBrowsing:window.ApexNativeBrowsing,
        aci:window.ApexACI, learningKernel:kernel, requireKernel:true
      });
      const manager = window.ApexVoidXRecoveryPackage.createManager({
        storage, hode:window.ApexHODE, oddityLearning:window.OddityLearning,
        kernel, governance:bridge.learningGovernance, bridge,
        nativeBrowsing:window.ApexNativeBrowsing,
        nativeStoreAdapter:window.ApexNativeStore.createWriterAdapter(storage,election),
        writerElection:election, signalsTransfer:window.ApexVoidXSignalsTransfer,
        scannerTransfer:window.ApexVoidXScannerHistoryTransfer
      });
      return manager.exportBundle();
    });

    const recoveryReaderPage = await persistent.newPage();
    await recoveryReaderPage.goto(origin + "/intelligence/", {waitUntil:"networkidle"});
    await openExperimentalModules(recoveryReaderPage);
    await openAdvancedModules(recoveryReaderPage);
    await recoveryReaderPage.waitForFunction(() =>
      window.ApexVoidXWriterElectionInstance &&
      window.ApexVoidXWriterElectionInstance.snapshot().state === "reader");
    const recoveryReaderRoundTripResult = await recoveryReaderPage.evaluate(async bundle => {
      const before = Object.keys(localStorage).sort().map(key =>
        [key,localStorage.getItem(key)]);
      const storage = localStorage;
      const election = window.ApexVoidXWriterElectionInstance;
      const kernel = window.ApexLearningKernel.createKernel({
        storage, resilience:window.ApexResilience, hode:window.ApexHODE
      });
      const bridge = window.ApexExperienceBridge.createBridge({
        storage, eventTarget:window, resilience:window.ApexResilience,
        hode:window.ApexHODE, nativeBrowsing:window.ApexNativeBrowsing,
        aci:window.ApexACI, learningKernel:kernel, requireKernel:true
      });
      const manager = window.ApexVoidXRecoveryPackage.createManager({
        storage, hode:window.ApexHODE, oddityLearning:window.OddityLearning,
        kernel, governance:bridge.learningGovernance, bridge,
        nativeBrowsing:window.ApexNativeBrowsing,
        nativeStoreAdapter:window.ApexNativeStore.createWriterAdapter(storage,election),
        writerElection:election, signalsTransfer:window.ApexVoidXSignalsTransfer,
        scannerTransfer:window.ApexVoidXScannerHistoryTransfer
      });
      const preview = manager.prepareRestore(bundle);
      const commit = await manager.commitRestore(true);
      const after = Object.keys(localStorage).sort().map(key =>
        [key,localStorage.getItem(key)]);
      return {
        state:election.snapshot().state, previewOk:preview.ok,
        commitOk:commit.ok, reason:commit.reason,
        byteForByteUnchanged:JSON.stringify(before)===JSON.stringify(after)
      };
    },recoveryWriterBundle);
    assert.equal(recoveryReaderRoundTripResult.state,"reader");
    assert.equal(recoveryReaderRoundTripResult.previewOk,true,
      "a read-only tab can inspect a valid recovery bundle without mutation");
    assert.equal(recoveryReaderRoundTripResult.commitOk,false,
      "a read-only tab cannot commit a recovery bundle through the production manager");
    assert.equal(recoveryReaderRoundTripResult.byteForByteUnchanged,true,
      "reader recovery preview/commit refusal preserves every same-profile key exactly");

    const recoveryWriterResult = await reopenedPage.evaluate(async bundle => {
      const storage = localStorage;
      const election = window.ApexVoidXWriterElectionInstance;
      const kernel = window.ApexLearningKernel.createKernel({
        storage, resilience:window.ApexResilience, hode:window.ApexHODE
      });
      const bridge = window.ApexExperienceBridge.createBridge({
        storage, eventTarget:window, resilience:window.ApexResilience,
        hode:window.ApexHODE, nativeBrowsing:window.ApexNativeBrowsing,
        aci:window.ApexACI, learningKernel:kernel, requireKernel:true
      });
      const manager = window.ApexVoidXRecoveryPackage.createManager({
        storage, hode:window.ApexHODE, oddityLearning:window.OddityLearning,
        kernel, governance:bridge.learningGovernance, bridge,
        nativeBrowsing:window.ApexNativeBrowsing,
        nativeStoreAdapter:window.ApexNativeStore.createWriterAdapter(storage,election),
        writerElection:election, signalsTransfer:window.ApexVoidXSignalsTransfer,
        scannerTransfer:window.ApexVoidXScannerHistoryTransfer
      });
      const prepared = manager.prepareRestore(bundle);
      if (!prepared.ok) throw new Error("Synthetic writer recovery preview failed: " + prepared.reason);
      const committed = await manager.commitRestore(true);
      return {
        state:election.snapshot().state, prepared:prepared.ok,
        ok:committed.ok, refreshRequired:committed.refreshRequired,
        journalCleanupPending:committed.journalCleanupPending === true,
        journalPresent:storage.getItem("apexvoidx-owner-recovery-transaction-v1") !== null,
        reason:committed.reason || null
      };
    },recoveryWriterBundle);
    assert.equal(recoveryWriterResult.prepared,true);
    assert.equal(recoveryWriterResult.ok,true,
      "the elected writer must complete the same-profile Recovery Package import: " + JSON.stringify(recoveryWriterResult));
    assert.equal(recoveryWriterResult.refreshRequired,true,
      "a successful restore must require a full reload before further ordinary writes");
    assert.equal(recoveryWriterResult.journalCleanupPending,false,
      "successful same-profile recovery must finalize and clear its transaction journal");
    assert.equal(recoveryWriterResult.journalPresent,false,
      "successful same-profile recovery leaves no committed journal behind");
    console.log("Design A same-profile recovery acceptance:", JSON.stringify({
      readerPreview:true, readerCommitDenied:true,
      readerBytesUnchanged:recoveryReaderRoundTripResult.byteForByteUnchanged,
      electedWriterCommit:recoveryWriterResult.ok,
      reloadRequired:recoveryWriterResult.refreshRequired,
      journalCleared:!recoveryWriterResult.journalPresent
    }));
    await recoveryReaderPage.close();

    console.log("Design A persistent-profile acceptance:", JSON.stringify({
      readerRefusals: readerResult.refused,
      directAdapterDenied: readerResult.directAdapterDenied,
      byteForByteUnchanged: readerResult.before === readerResult.after,
      writerCloseReelection: true,
      reopenedRecords: reopened.count
    }));
  } finally {
    if (persistent) await persistent.close();
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
}

async function main() {
  const { server, origin } = await startStaticServer();
  let browser;
  let baselineServer;
  const pageErrors = [];
  const externalRequests = [];
  const githubRequests = [];
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      acceptDownloads: true,
      reducedMotion: "reduce"
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      const vitals = { fcp: null, lcp: null, cls: 0, inp: null, interactions: 0, shifts: [] };
      window.__apexVoidXVitals = vitals;
      if (!("PerformanceObserver" in window)) return;
      try {
        new PerformanceObserver(list => {
          list.getEntries().forEach(entry => {
            if (entry.name === "first-contentful-paint" && vitals.fcp === null)
              vitals.fcp = entry.startTime;
          });
        }).observe({ type: "paint", buffered: true });
      } catch (_) {}
      try {
        new PerformanceObserver(list => {
          list.getEntries().forEach(entry => { vitals.lcp = entry.startTime; });
        }).observe({ type: "largest-contentful-paint", buffered: true });
      } catch (_) {}
      try {
        let sessionStart = 0, sessionValue = 0, lastShift = 0;
        new PerformanceObserver(list => {
          list.getEntries().forEach(entry => {
            if (entry.hadRecentInput) return;
            if (entry.startTime - lastShift < 1000 &&
                entry.startTime - sessionStart < 5000) {
              sessionValue += entry.value;
            } else {
              sessionStart = entry.startTime;
              sessionValue = entry.value;
            }
            lastShift = entry.startTime;
            vitals.cls = Math.max(vitals.cls, sessionValue);
            if (vitals.shifts.length < 30) {
              vitals.shifts.push({
                value: entry.value,
                startTime: entry.startTime,
                hadRecentInput: entry.hadRecentInput,
                sources: (entry.sources || []).slice(0, 5).map(source => {
                  const node = source.node;
                  return {
                    node: node && node.nodeType === 1
                      ? node.tagName.toLowerCase() +
                        (node.id ? "#" + node.id : "") +
                        (node.className && typeof node.className === "string"
                          ? "." + node.className.trim().replace(/\\s+/g, ".").slice(0, 90) : "")
                      : null,
                    previousRect: source.previousRect,
                    currentRect: source.currentRect
                  };
                })
              });
            }
          });
        }).observe({ type: "layout-shift", buffered: true });
      } catch (_) {}
      try {
        new PerformanceObserver(list => {
          list.getEntries().forEach(entry => {
            if (entry.interactionId && entry.duration > 0) {
              vitals.interactions += 1;
              vitals.inp = Math.max(vitals.inp || 0, entry.duration);
            }
          });
        }).observe({ type: "event", buffered: true, durationThreshold: 16 });
      } catch (_) {}
    });
    await page.setViewportSize({ width: 375, height: 812 });
    page.on("pageerror", error => pageErrors.push(String(error.message || error)));
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.origin === "https://api.github.com") {
        githubRequests.push({
          url: request.url(), method: request.method(),
          authorization: request.headers().authorization || null
        });
        return;
      }
      if (url.origin !== origin && !["data:", "blob:"].includes(url.protocol))
        externalRequests.push(request.url());
    });
    await page.route(
      "https://api.github.com/repos/tjforstner-web/oddity-console/actions/runs?per_page=20",
      route => route.fulfill({
        status: 200,
        contentType: "application/vnd.github+json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify({
          total_count: 1,
          workflow_runs: [{
            id: 52600123456,
            run_attempt: 1,
            name: "GitHub CI import browser smoke",
            head_branch: "tests/github-ci-import",
            head_sha: "b".repeat(40),
            event: "pull_request",
            status: "completed",
            conclusion: "failure",
            created_at: "2026-12-29T08:00:00Z",
            repository: { full_name: "tjforstner-web/oddity-console" },
            logs_url: "https://api.github.com/private-smoke-logs",
            pull_requests: [{ number: 999, title: "Must not be imported" }]
          }]
        })
      }));

    const responsiveArtifactDir = path.join(process.cwd(), "artifacts");
    fs.mkdirSync(responsiveArtifactDir, { recursive: true });
    assert.ok(fs.existsSync(path.join(BASELINE_SITE, "index.html")),
      "the main-branch baseline checkout must be present for a genuine before screenshot");
    const baseline = await startStaticServer(BASELINE_SITE);
    baselineServer = baseline.server;
    const baselinePage = await context.newPage();
    await baselinePage.setViewportSize({ width: 375, height: 812 });
    await baselinePage.goto(baseline.origin + "/", { waitUntil: "networkidle" });
    await baselinePage.screenshot({
      path: path.join(responsiveArtifactDir, "console-before-375.png"),
      animations: "disabled"
    });
    const responsiveBaseline = await baselinePage.evaluate(() => {
      const toggle = document.querySelector("#mobile-menu-toggle");
      const nav = document.querySelector("#primary-nav");
      return {
        viewportWidth: innerWidth,
        menuToggleDisplay: toggle && getComputedStyle(toggle).display,
        navDisplay: nav && getComputedStyle(nav).display,
        navClientWidth: nav && nav.clientWidth,
        navScrollWidth: nav && nav.scrollWidth,
        documentScrollWidth: document.documentElement.scrollWidth,
        dropdownButtons: Array.from(document.querySelectorAll(".dd > button")).map(b => ({
          label: b.textContent.trim(),
          expanded: b.getAttribute("aria-expanded"),
          controls: b.getAttribute("aria-controls")
        }))
      };
    });
    console.log("Main-branch responsive baseline at 375px:", JSON.stringify(responsiveBaseline));
    const baselineKeyboard = [];
    for (let i = 0; i < 3; i++) {
      await baselinePage.keyboard.press("Tab");
      baselineKeyboard.push(await baselinePage.evaluate(() => ({
        id: document.activeElement && document.activeElement.id,
        text: (document.activeElement && document.activeElement.textContent || "").trim().slice(0, 45)
      })));
    }
    await baselinePage.keyboard.press("ArrowDown");
    const baselineMenuItem = await baselinePage.evaluate(() => ({
      text: (document.activeElement && document.activeElement.textContent || "").trim(),
      visible: !!(document.activeElement && document.activeElement.getClientRects().length)
    }));
    await baselinePage.keyboard.press("Escape");
    const baselineEscapeFocus = await baselinePage.evaluate(() => ({
      text: (document.activeElement && document.activeElement.textContent || "").trim(),
      expanded: document.activeElement && document.activeElement.getAttribute("aria-expanded")
    }));
    console.log("Main-branch keyboard baseline:", JSON.stringify({
      tabSequence: baselineKeyboard,
      menuItemAfterArrowDown: baselineMenuItem,
      focusAfterEscape: baselineEscapeFocus
    }));
    await baselinePage.close();

    await page.goto(origin + "/", { waitUntil: "networkidle" });
    await page.screenshot({
      path: path.join(responsiveArtifactDir, "console-after-375.png"),
      animations: "disabled"
    });
    await page.waitForTimeout(300);
    const initialVitals = await page.evaluate(() => window.__apexVoidXVitals);
    console.log("Initial-load Web Vitals before interaction:", JSON.stringify(initialVitals));
    const responsiveAfter = await page.evaluate(() => ({
      viewportWidth: innerWidth,
      menuToggleDisplay: getComputedStyle(document.querySelector("#mobile-menu-toggle")).display,
      navDisplay: getComputedStyle(document.querySelector("#primary-nav")).display,
      navClientWidth: document.querySelector("#primary-nav").clientWidth,
      navScrollWidth: document.querySelector("#primary-nav").scrollWidth,
      documentScrollWidth: document.documentElement.scrollWidth
    }));
    assert.strictEqual(responsiveAfter.viewportWidth, 375);
    assert.ok(responsiveAfter.menuToggleDisplay !== "none",
      "mobile menu toggle is visible at 375px");
    assert.ok(responsiveAfter.documentScrollWidth <= 375,
      "candidate page has no horizontal overflow at 375px");
    console.log("Candidate responsive state at 375px:", JSON.stringify(responsiveAfter));

    // Keyboard-only navigation: no pointer clicks are used in this sequence.
    const candidateTabSequence = [];
    var menuToggleFocused = false;
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      const activeId = await page.evaluate(() => document.activeElement && document.activeElement.id);
      candidateTabSequence.push(activeId);
      if (activeId === "mobile-menu-toggle") { menuToggleFocused = true; break; }
    }
    assert.ok(menuToggleFocused, "mobile menu button is reachable using Tab");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() =>
      document.querySelector("#mobile-menu-toggle").getAttribute("aria-expanded") === "true");
    const openMenuState = await page.evaluate(() => ({
      navDisplay: getComputedStyle(document.querySelector("#primary-nav")).display,
      navWidth: document.querySelector("#primary-nav").clientWidth,
      navScrollWidth: document.querySelector("#primary-nav").scrollWidth,
      navAriaHidden: document.querySelector("#primary-nav").getAttribute("aria-hidden")
    }));
    assert.notStrictEqual(openMenuState.navDisplay, "none");
    assert.ok(openMenuState.navWidth >= openMenuState.navScrollWidth,
      "expanded mobile menu fits within its own 375px viewport");
    assert.strictEqual(openMenuState.navAriaHidden, "false");
    await page.screenshot({
      path: path.join(responsiveArtifactDir, "console-menu-open-375.png"),
      animations: "disabled"
    });
    await page.keyboard.press("Tab");
    assert.strictEqual(await page.evaluate(() => document.activeElement.textContent.trim()), "Scan");
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    const menuItemBeforeEscape = await page.evaluate(() => ({
      text: document.activeElement.textContent.trim(),
      visible: !!document.activeElement.getClientRects().length
    }));
    assert.ok(menuItemBeforeEscape.visible, "keyboard arrow opens the Scan disclosure and focuses a visible item");
    await page.keyboard.press("Escape");
    const focusAfterEscape = await page.evaluate(() => ({
      text: document.activeElement.textContent.trim(),
      expanded: document.activeElement.getAttribute("aria-expanded")
    }));
    assert.strictEqual(focusAfterEscape.text, "Scan",
      "Escape closes the disclosure and restores focus to its trigger");
    assert.strictEqual(focusAfterEscape.expanded, "false");
    console.log("Candidate keyboard-only navigation:", JSON.stringify({
      tabSequence: candidateTabSequence,
      menuItemBeforeEscape,
      focusAfterEscape
    }));
    /* The preceding keyboard navigation generated real discrete
       interactions for INP. Do not click the menu here: preserving focus on
       the Scan disclosure is part of the subsequent keyboard-only flow. */
    const vitals = await page.evaluate(() => window.__apexVoidXVitals);
    console.log("Core Web Vitals budget:", JSON.stringify(vitals));
    console.log("Initial CLS vs final CLS:", JSON.stringify({
      initial: initialVitals.cls, final: vitals.cls,
      shifts: vitals.shifts
    }));
    assert.ok(Number.isFinite(vitals.fcp) && vitals.fcp <= 1800,
      "FCP must remain at or below 1.8 seconds");
    assert.ok(Number.isFinite(vitals.lcp) && vitals.lcp <= 2500,
      "LCP must remain at or below 2.5 seconds");
    assert.ok(Number.isFinite(vitals.cls) && vitals.cls <= 0.1,
      "CLS must remain at or below 0.1");
    assert.ok(vitals.interactions > 0 && Number.isFinite(vitals.inp),
      "Chromium must report at least one measured interaction");
    assert.ok(vitals.inp <= 200,
      "measured interaction latency must remain at or below 200 ms");
    // Escape above already restored keyboard focus to the Scan trigger.
    // Keep that focus while reading Web Vitals, then open its mode list.
    assert.strictEqual(await page.locator("#mobile-menu-toggle").getAttribute("aria-expanded"), "true");
    assert.strictEqual(await page.evaluate(() => document.activeElement.textContent.trim()), "Scan");
    await page.keyboard.press("ArrowDown");
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown");
    const scannerModeMenuItem = await page.evaluate(() => ({
      text: document.activeElement.textContent.trim(),
      visible: !!document.activeElement.getClientRects().length
    }));
    assert.match(scannerModeMenuItem.text, /X trending phrase/i);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() =>
      document.querySelector("#oddity-scanner-drawer") &&
      !document.querySelector("#oddity-scanner-drawer").hidden);
    await page.waitForFunction(() => document.activeElement &&
      document.activeElement.id === "scanner-query");
    const scannerLabels = await page.evaluate(() => ({
      mode: document.querySelector("#scanner-mode").labels.length,
      query: document.querySelector("#scanner-query").labels.length,
      queryLabel: document.querySelector("#scanner-query-label").textContent.trim()
    }));
    assert.ok(scannerLabels.mode > 0 && scannerLabels.query > 0,
      "scanner mode and query controls expose associated visible labels");
    await page.keyboard.type("APEXVOIDX browser smoke");
    await page.keyboard.press("Tab");
    assert.strictEqual(await page.evaluate(() => document.activeElement.id),
      "scanner-run-button", "Run scan is the next keyboard stop after the query");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() =>
      document.querySelector("#scanner-results") &&
      document.querySelector("#scanner-results").children.length > 0);
    await page.screenshot({
      path: path.join(responsiveArtifactDir, "console-scanner-375.png"),
      animations: "disabled"
    });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() =>
      document.querySelector("#oddity-scanner-drawer").hidden);
    assert.strictEqual(await page.evaluate(() => document.activeElement.textContent.trim()),
      "Scan", "closing the scanner returns focus to its visible menu trigger");

    // Canonical claim capture: owner-entered evidence must be stored and
    // independently validated; a URL alone must not imply a search or support.
    await page.goto(origin + "/?scanner-acceptance=claim#oddity-scanner-drawer", { waitUntil: "networkidle" });
    await page.waitForFunction(() =>
      document.querySelector("#oddity-scanner-drawer") &&
      !document.querySelector("#oddity-scanner-drawer").hidden);
    await page.locator("#scanner-mode").selectOption("claim_check");
    const claimText = "The agency confirmed the measured threshold was exceeded in 2026.";
    await page.locator("#scanner-query").fill(claimText);
    await page.locator("#claim-subject").selectOption("science");
    await page.locator("#claim-source").selectOption("primary");
    await page.locator("#claim-corroboration").selectOption("3");
    await page.locator("#claim-url").fill("https://agency.example/reports/threshold-2026");
    await page.locator("#claim-passage").fill(
      "The agency confirmed the measured threshold was exceeded during its 2026 review.");
    await page.locator("#claim-stance").selectOption("supporting");
    await page.locator("#claim-source-inspected").check();
    await page.locator("#scanner-run-button").click();
    await page.waitForFunction(text => {
      const vault = JSON.parse(localStorage.getItem("oddity-intelligence-vault-v1") || "[]");
      return vault.some(entry => entry.claim === text &&
        entry.claimRecord && entry.claimRecord.evidence &&
        entry.claimRecord.evidence.length === 1);
    }, claimText);
    const claimCapture = await page.evaluate(text => {
      const vault = JSON.parse(localStorage.getItem("oddity-intelligence-vault-v1") || "[]");
      const entry = vault.find(item => item.claim === text);
      const recordCheck = window.ApexVoidXScannerEvidenceCapture.validateRecord(entry.claimRecord);
      const baseline = window.OddityGrader.grade({
        claim: text, subject: "science", source: "primary",
        corroboration: 3, extraordinary: "ordinary", flags: []
      }, null);
      return {
        score: entry.score,
        unchangedScore: baseline.score,
        evidenceState: entry.claimRecord.evidenceState,
        assertedCorroboration: entry.claimRecord.assertedCorroboration,
        corroborationDiscrepancy: entry.claimRecord.corroborationDiscrepancy,
        passageCount: entry.claimRecord.evidence.length,
        sourceCount: entry.claimRecord.sources.length,
        searched: entry.claimRecord.investigation.searched,
        counterSearched: entry.claimRecord.investigation.counterSearched,
        validated: recordCheck.ok,
        bayesianAssessment: entry.bayesianAssessment,
        graph: entry.claimRecord.evidenceGraph,
        graphValidation: window.ApexVoidXEvidenceGraph.validateGraph(
          entry.claimRecord.evidenceGraph, entry.claimRecord),
        aciAction: entry.aciAction,
        sourceRoleVerified: entry.evidenceCapture.sourceRoleVerified,
        independentSources: entry.evidenceCapture.independentSources,
        corroborationVerified: entry.evidenceCapture.corroborationVerified,
        assertedSourceRole: entry.evidenceCapture.assertedSourceRole
      };
    }, claimText);
    assert.strictEqual(claimCapture.validated, true,
      "Scanner persists a structurally valid EF-v1 record");
    assert.strictEqual(claimCapture.graph.version, "avx-eg-v1");
    assert.strictEqual(claimCapture.graphValidation.ok, true,
      "the persisted claim carries a recomputable Evidence Graph");
    assert.ok(claimCapture.graph.edges.some(edge => edge.relation === "provides-passage"));
    assert.ok(claimCapture.graph.edges.some(edge => edge.relation === "supports" ||
      edge.relation === "contradicts" || edge.relation === "unknown-stance"));
    assert.strictEqual(claimCapture.evidenceState, "insufficient-evidence",
      "one owner-entered passage without a recorded counter-search cannot be labelled supported");
    assert.strictEqual(claimCapture.searched, false,
      "direct URL entry is not represented as a performed search");
    assert.strictEqual(claimCapture.counterSearched, false,
      "no counter-search is fabricated");
    assert.strictEqual(claimCapture.passageCount, 1);
    assert.strictEqual(claimCapture.sourceCount, 1);
    assert.strictEqual(claimCapture.assertedCorroboration, 3);
    assert.strictEqual(claimCapture.corroborationDiscrepancy, 3,
      "three operator-asserted corroborations remain discrepant from zero qualifying passage roots");
    assert.strictEqual(claimCapture.score, claimCapture.unchangedScore,
      "evidence integration must not change the frozen grade");
    assert.strictEqual(claimCapture.bayesianAssessment.schema, "avx-bayes-v1");
    assert.strictEqual(claimCapture.bayesianAssessment.frozenGrade, claimCapture.score);
    assert.strictEqual(claimCapture.bayesianAssessment.priorProbability, claimCapture.score / 100);
    assert.strictEqual(claimCapture.bayesianAssessment.posteriorProbability, claimCapture.score / 100);
    assert.strictEqual(claimCapture.bayesianAssessment.nonNeutralLikelihoodRatios, 0);
    assert.strictEqual(claimCapture.bayesianAssessment.gradeMutation, "none");
    assert.strictEqual(claimCapture.sourceRoleVerified, false,
      "operator-selected primary source type remains explicitly unverified");
    assert.strictEqual(claimCapture.assertedSourceRole, "primary");
    assert.strictEqual(claimCapture.independentSources, null,
      "host-derived source counts never become verified independent-source counts");
    assert.strictEqual(claimCapture.corroborationVerified, false,
      "operator-asserted corroboration is not a verified ACI input");
    assert.strictEqual(claimCapture.aciAction, "verify-source-independence",
      "ACI must conservatively request source-independence verification");

    const homeKernel = await page.evaluate(() => ({
      learning: !!window.ApexLearningKernel,
      bridge: !!window.ApexExperienceBridge,
      grader: !!window.OddityGrader,
      state: localStorage.getItem("apexvoidx-learning-kernel-v2")
    }));
    assert.ok(homeKernel.learning && homeKernel.bridge && homeKernel.grader,
      "native modules and frozen grader load together");
    assert.ok(kernelEvents(homeKernel.state).some(event =>
      event.component === "oddity-scanner"),
      "Scanner completion is captured by APEXVOIDX memory");

    // A failed localStorage write must not be described as a completed Vault filing.
    const quotaPage = await browser.newPage();
    await quotaPage.addInitScript(() => {
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "oddity-intelligence-vault-v1") {
          throw new DOMException("storage quota exceeded", "QuotaExceededError");
        }
        return originalSetItem.call(this, key, value);
      };
    });
    await quotaPage.goto(origin + "/?scanner-quota-acceptance=1#oddity-scanner-drawer",
      { waitUntil: "networkidle" });
    await quotaPage.waitForFunction(() =>
      document.querySelector("#oddity-scanner-drawer") &&
      !document.querySelector("#oddity-scanner-drawer").hidden);
    await quotaPage.locator("#scanner-mode").selectOption("claim_check");
    const quotaClaim = "The public agency confirmed the 2026 threshold measurement.";
    await quotaPage.locator("#scanner-query").fill(quotaClaim);
    await quotaPage.locator("#claim-subject").selectOption("science");
    await quotaPage.locator("#claim-source").selectOption("primary");
    await quotaPage.locator("#claim-corroboration").selectOption("2");
    await quotaPage.locator("#claim-url").fill("https://agency.example/reports/2026-threshold");
    await quotaPage.locator("#claim-passage").fill(
      "The public agency confirmed the 2026 threshold measurement in its annual report.");
    await quotaPage.locator("#claim-stance").selectOption("supporting");
    await quotaPage.locator("#claim-source-inspected").check();
    await quotaPage.locator("#scanner-run-button").click();
    await quotaPage.waitForFunction(text =>
      document.querySelector("#scanner-results").textContent.includes(text),
      "NOT SAVED");
    const failedVaultStatus = await quotaPage.locator("#scanner-results").innerText();
    const failedVaultRecordCount = await quotaPage.evaluate(() =>
      JSON.parse(localStorage.getItem("oddity-intelligence-vault-v1") || "[]").length);
    assert.match(failedVaultStatus, /Frozen evidence grade:/);
    assert.match(failedVaultStatus, /NOT SAVED/);
    assert.match(failedVaultStatus, /not source-authentication confidence or verified truth/);
    assert.match(await quotaPage.locator("#scanner-terminal").innerText(),
      /NOT filed: Vault storage failed/);
    assert.strictEqual(failedVaultRecordCount, 0,
      "storage failure must not leave a false-success Vault record");
    assert.doesNotMatch(failedVaultStatus, /Filed to the local vault/i);
    await quotaPage.close();

    // Fresh profile proves optional Intelligence modules are not requested
    // until their corresponding native disclosure is opened.
    const lazyContext = await browser.newContext({ reducedMotion: "reduce" });
    const lazyPage = await lazyContext.newPage();
    const lazyRequests = [];
    lazyPage.on("request", request => {
      const url = new URL(request.url());
      if (url.origin === origin && url.pathname.endsWith(".js"))
        lazyRequests.push(url.pathname.split("/").pop());
    });
    await lazyPage.goto(origin + "/intelligence/", { waitUntil: "networkidle" });
    const advancedFiles = [
      "github-ci-import.js", "scanner-history-transfer.js",
      "native-store.js", "recovery-package.js"
    ];
    const experimentalFiles = [
      "native-browsing.js",
      "beyond-frontier.js", "superstructure.js", "multiplication.js",
      "possibility.js", "runtime.js", "competitive-engine.js",
      "unknowns-register.js", "competitive-engine-ui.js", "prediction-ledger.js",
      "prediction-ledger-ui.js", "native-intelligence.js",
      "native-intelligence-ui.js", "native-store-ui.js",
      "stewardship.js", "stewardship-ui.js"
    ];
    assert.deepStrictEqual(lazyRequests.filter(file =>
      advancedFiles.includes(file) || experimentalFiles.includes(file)), [],
      "Advanced and Experimental modules are not part of the Core initial request set");
    assert.strictEqual(await lazyPage.locator("#advanced-layer").evaluate(el => el.open), false);
    assert.strictEqual(await lazyPage.locator("#experimental-layer").evaluate(el => el.open), false);
    await lazyPage.locator("#advanced-layer > summary").click();
    await lazyPage.waitForFunction(() =>
      document.querySelector("#advanced-load-status").textContent.includes("Advanced modules ready"));
    const advancedLoaded = await lazyPage.evaluate(files =>
      files.filter(file => Array.from(document.scripts).some(script =>
        script.src.endsWith("/" + file))), advancedFiles);
    assert.deepStrictEqual(advancedLoaded.sort(), advancedFiles.slice().sort());
    assert.deepStrictEqual(lazyRequests.filter(file => experimentalFiles.includes(file)), [],
      "Advanced disclosure does not preload Experimental modules, including Native Browsing");
    assert.strictEqual(await lazyPage.evaluate(() =>
      Array.from(document.scripts).some(script => script.src.endsWith("/native-browsing.js"))),
      false, "Experimental Native Browsing remains unloaded while only Advanced is open");
    await lazyPage.locator("#experimental-layer > summary").click();
    await lazyPage.waitForFunction(() =>
      document.querySelector("#experimental-load-status").textContent.includes("Experimental modules ready"));
    const experimentalLoaded = await lazyPage.evaluate(files =>
      files.filter(file => Array.from(document.scripts).some(script =>
        script.src.endsWith("/" + file))), experimentalFiles);
    assert.deepStrictEqual(experimentalLoaded.sort(), experimentalFiles.slice().sort());
    assert.match(await lazyPage.locator("#nb-panel").innerText(), /Autonomous Native Browsing/,
      "Native Browsing initializes visibly only after its Experimental layer opens");
    assert.ok(await lazyPage.locator("#vault-results").count() === 1,
      "Core Vault stays mounted while optional modules load");

    // Fault-inject Native Browsing state and lease writes in the real browser.
    // No external requests are issued: the fetch stub remains pending until the
    // injected heartbeat failure aborts it.
    const nativeBrowsingStateFailure = await lazyPage.evaluate(() => {
      const stateKey = "apexvoidx-native-browsing-v2";
      const originalSet = Storage.prototype.setItem;
      try {
        Storage.prototype.setItem = function (key, value) {
          if (key === stateKey)
            throw new DOMException("Synthetic Native Browsing quota failure", "QuotaExceededError");
          return originalSet.call(this, key, value);
        };
        document.querySelector("#nb-session-toggle").click();
        return document.querySelector("#nb-panel").textContent;
      } finally {
        Storage.prototype.setItem = originalSet;
      }
    });
    assert.match(nativeBrowsingStateFailure,
      /state persistence failed; browsing not started/i,
      "failed Native Browsing state writes are visible and stop before browsing");

    const nativeBrowsingHeartbeatSetup = await lazyPage.evaluate(() => {
      const api = window.ApexNativeBrowsing;
      if (!api) throw new Error("Native Browsing API missing for heartbeat fault injection.");
      window.__nbOriginalFetch = window.fetch;
      window.__nbOriginalSetInterval = window.setInterval;
      window.__nbSyntheticFetches = 0;
      window.fetch = function (_url, options) {
        window.__nbSyntheticFetches += 1;
        return new Promise((resolve, reject) => {
          const signal = options && options.signal;
          if (signal) {
            const abort = () => reject(new DOMException("Synthetic fetch aborted", "AbortError"));
            if (signal.aborted) abort();
            else signal.addEventListener("abort", abort, { once:true });
          }
        });
      };
      window.setInterval = function (callback, delay, ...args) {
        const timerDelay = delay === api.POLICY.leaseHeartbeatMs ? 60000 : delay;
        const id = window.__nbOriginalSetInterval.call(window, callback, timerDelay, ...args);
        if (delay === api.POLICY.leaseHeartbeatMs)
          window.__nbHeartbeatFaultTick = callback;
        return id;
      };
      document.querySelector("#nb-session-toggle").click();
      return {
        stateKey:"apexvoidx-native-browsing-v2",
        leaseKey:"apexvoidx-native-browsing-v2-lease"
      };
    });
    await lazyPage.waitForFunction(keys =>
      !!localStorage.getItem(keys.leaseKey) &&
      typeof window.__nbHeartbeatFaultTick === "function" &&
      window.__nbSyntheticFetches > 0, nativeBrowsingHeartbeatSetup, { timeout:10000 });
    const nativeBrowsingHeartbeatFailure = await lazyPage.evaluate(keys => {
      const originalSet = Storage.prototype.setItem;
      try {
        Storage.prototype.setItem = function (key, value) {
          if (key === keys.leaseKey)
            throw new DOMException("Synthetic lease heartbeat quota failure", "QuotaExceededError");
          return originalSet.call(this, key, value);
        };
        window.__nbHeartbeatFaultTick();
        return document.querySelector("#nb-panel").textContent;
      } finally {
        Storage.prototype.setItem = originalSet;
      }
    }, nativeBrowsingHeartbeatSetup);
    assert.match(nativeBrowsingHeartbeatFailure,
      /paused fail-closed: lease heartbeat was not verified/i,
      "lease heartbeat storage failure is surfaced and stops Native Browsing");
    await lazyPage.waitForFunction(key => {
      const state = JSON.parse(localStorage.getItem(key) || "null");
      return state && state.enabled === false;
    }, nativeBrowsingHeartbeatSetup.stateKey, { timeout:5000 });
    await lazyPage.evaluate(() => {
      window.fetch = window.__nbOriginalFetch;
      window.setInterval = window.__nbOriginalSetInterval;
      delete window.__nbOriginalFetch;
      delete window.__nbOriginalSetInterval;
      delete window.__nbHeartbeatFaultTick;
      delete window.__nbSyntheticFetches;
    });
    await lazyContext.close();

    // A deliberately missing Experimental asset must not break the Core Vault.
    const moduleFailureContext = await browser.newContext({
      reducedMotion: "reduce", serviceWorkers: "block"
    });
    const moduleFailurePage = await moduleFailureContext.newPage();
    let blockedExperimentalAsset = false;
    await moduleFailurePage.route("**/assets/possibility.js", route => {
      blockedExperimentalAsset = true;
      return route.abort();
    });
    await moduleFailurePage.goto(origin + "/intelligence/", { waitUntil: "networkidle" });
    await moduleFailurePage.locator("#experimental-layer > summary").click();
    await moduleFailurePage.waitForFunction(() =>
      document.querySelector("#experimental-load-status").textContent.includes("unavailable"));
    assert.strictEqual(blockedExperimentalAsset, true,
      "fault injection must actually block an Experimental module request");
    assert.ok(await moduleFailurePage.locator("#vault-count").isVisible(),
      "Experimental load failure never hides the Core Vault");
    await moduleFailureContext.close();

    // Vault display must not visually promote source-host clusters into
    // authenticated independence or conceal the owner-reported provenance.
    await page.goto(origin + "/intelligence/", { waitUntil: "networkidle" });
    await page.waitForFunction(text => Array.from(
      document.querySelectorAll("#vault-results .signal-card")
    ).some(card => card.textContent.includes(text)), claimText);
    const disclosureState = await page.evaluate(() => {
      const core = document.querySelector("#core-loop-overview");
      const vault = document.querySelector("#vault-title");
      const advanced = document.querySelector("#advanced-layer");
      const experimental = document.querySelector("#experimental-layer");
      return {
        coreVisible: !!core,
        vaultBeforeAdvanced: !!(vault && advanced &&
          (vault.compareDocumentPosition(advanced) & Node.DOCUMENT_POSITION_FOLLOWING)),
        advancedOpen: advanced.open,
        experimentalOpen: experimental.open,
        coreText: core ? core.textContent : ""
      };
    });
    assert.strictEqual(disclosureState.coreVisible, true);
    assert.strictEqual(disclosureState.vaultBeforeAdvanced, true,
      "Core Vault must appear before optional Advanced workspaces");
    assert.strictEqual(disclosureState.advancedOpen, false);
    assert.strictEqual(disclosureState.experimentalOpen, false);
    assert.ok(disclosureState.coreText.includes("Claim → Evidence → Grade → Vault → Lesson"));
    assert.ok(disclosureState.coreText.includes("MECHANISM-ONLY"));
    await page.locator("#advanced-layer > summary").click();
    assert.strictEqual(await page.locator("#advanced-layer").evaluate(el => el.open), true);
    await page.locator("#experimental-layer > summary").focus();
    await page.keyboard.press("Enter");
    assert.strictEqual(await page.locator("#experimental-layer").evaluate(el => el.open), true);

    const vaultCardText = await page.evaluate(text => {
      const card = Array.from(document.querySelectorAll("#vault-results .signal-card"))
        .find(item => item.textContent.includes(text));
      return card ? card.textContent : "";
    }, claimText);
    assert.ok(vaultCardText.includes("source-origin clusters"));
    assert.ok(vaultCardText.includes("Evidence Graph avx-eg-v1"));
    assert.ok(vaultCardText.includes("Bayesian evidence assessment avx-bayes-v1"));
    assert.ok(vaultCardText.includes("non-neutral calibrated LR(s)"));
    assert.ok(vaultCardText.includes("provenance DAG VERIFIED"));
    const graphSummaryText = await page.locator("#vault-results .signal-card")
      .filter({ hasText: claimText })
      .locator(".evidence-graph-disclosure summary").innerText();
    assert.match(graphSummaryText, /Inspect provenance graph/);
    assert.ok(vaultCardText.includes("not authenticated independent sources"));
    assert.ok(vaultCardText.includes("claimed role: primary"));
    assert.ok(vaultCardText.includes("verified role: unknown"));
    assert.ok(vaultCardText.includes("qualifying, authenticated supporting roots: 0"));
    assert.ok(vaultCardText.includes("ACI next action: verify-source-independence"));
    assert.ok(vaultCardText.includes("The agency confirmed the measured threshold was exceeded during its 2026 review."));
    assert.doesNotMatch(vaultCardText, /independent evidence base/i,
      "Vault must not label unauthenticated host clusters as an independent evidence base");

    const vaultAccessibility = await page.evaluate(() => ({
      countRole: document.querySelector("#vault-count").getAttribute("role"),
      countLive: document.querySelector("#vault-count").getAttribute("aria-live"),
      resultsRole: document.querySelector("#vault-results").getAttribute("role"),
      resultLabel: document.querySelector("#vault-results").getAttribute("aria-label")
    }));
    assert.deepStrictEqual(vaultAccessibility, {
      countRole: "status", countLive: "polite",
      resultsRole: "region", resultLabel: "Filed Verdict Vault records"
    });
    const claimCard = page.locator("#vault-results .signal-card")
      .filter({ hasText: claimText });
    await claimCard.locator('button[data-outcome="held"]').click();
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), "vault-count",
      "Vault retains a stable keyboard focus target after outcome rerender");
    const primaryCalibration = await page.locator("#vault-calibration").innerText();
    assert.match(primaryCalibration, /Vault claim calibration/);
    assert.match(primaryCalibration, /Brier/);
    assert.match(primaryCalibration, /10-bin ECE/);
    assert.match(primaryCalibration, /N=1/);
    assert.match(primaryCalibration, /owner-reported outcomes/);
    assert.strictEqual(await page.locator("#vault-count").getAttribute("role"), "status");
    const restoredClaimCard = page.locator("#vault-results .signal-card")
      .filter({ hasText: claimText });
    assert.strictEqual(await restoredClaimCard.locator('button[data-outcome="held"]').getAttribute("aria-pressed"), "true");
    await restoredClaimCard.locator('button[data-outcome="reset"]').click();
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), "vault-count");

    // Intelligence workflow: session persistence, validated lesson discovery,
    // owner-confirmed lesson application, and reload persistence.
    await page.goto(origin + "/intelligence/", { waitUntil: "networkidle" });
    await page.locator("#advanced-layer > summary").click();
    await page.locator("#experimental-layer > summary").click();
    await page.locator("#clr-panel").waitFor({ state: "visible" });
    await page.waitForFunction(() =>
      (document.querySelector("#clr-panel") || {}).textContent.includes("APEXVOIDX Learning Kernel"));
    // Public GitHub CI summaries are fetched only after an owner click.
    assert.strictEqual(githubRequests.length, 0,
      "page load must not contact GitHub automatically");
    await page.locator("#github-actions-import").click();
    await page.waitForFunction(() =>
      document.querySelector("#github-actions-import-status").textContent
        .includes("Read-only GitHub import finished"));
    let githubImported = await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem("apexvoidx-learning-kernel-v2"));
      return state.events.filter(event =>
        event.id === "github-actions-run:52600123456:attempt:1");
    });
    assert.strictEqual(githubImported.length, 1,
      "owner-clicked CI summary is added to canonical ALK");
    assert.strictEqual(githubImported[0].component, "github-actions");
    assert.strictEqual(githubImported[0].outcome, "failure");
    assert.ok(!githubImported[0].detail.includes("private-smoke-logs"));
    assert.ok(!githubImported[0].detail.includes("Must not be imported"));
    assert.strictEqual(githubRequests.length, 1);
    assert.strictEqual(githubRequests[0].method, "GET");
    assert.strictEqual(githubRequests[0].authorization, null,
      "public CI import must never send an authorization token");
    await page.locator("#github-actions-import").click();
    await page.waitForFunction(() =>
      document.querySelector("#github-actions-import-status").textContent
        .includes("Read-only GitHub import finished"));
    githubImported = await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem("apexvoidx-learning-kernel-v2"));
      return state.events.filter(event =>
        event.id === "github-actions-run:52600123456:attempt:1");
    });
    assert.strictEqual(githubImported.length, 1,
      "reimporting the same run must not duplicate its stable event ID");
    assert.strictEqual(githubRequests.length, 2,
      "each import request requires a separate explicit owner click");
    assert.ok(githubRequests.every(request =>
      request.method === "GET" && request.authorization === null));

    // Exercise the entire APEXVOIDX-owned lifecycle in Chromium:
    // ALK failures -> native candidate -> raw case gate -> owner approval
    // -> retrieval after reload -> explicit task application.
    const nativeLessonId = "browser-native-persistence-lesson";
    const seeded = await page.evaluate(() => {
      const kernel = window.ApexLearningKernel.createKernel({
        storage: window.localStorage, hode: window.ApexHODE
      });
      const inputs = [
        {
          id: "browser-native-failure-001", category: "bug",
          title: "Browser Scanner persistence failure",
          detail: "Synthetic browser-smoke operational failure fixture.",
          component: "scanner-runtime", tags: ["browser-smoke", "storage"],
          outcome: "failure"
        },
        {
          id: "browser-native-failure-002", category: "bug",
          title: "Browser Scanner retry failure",
          detail: "Synthetic browser-smoke operational retry fixture.",
          component: "scanner-runtime", tags: ["browser-smoke", "retry"],
          outcome: "near-failure"
        }
      ];
      return inputs.map(event => kernel.capture(event).ok);
    });
    assert.deepStrictEqual(seeded, [true, true],
      "smoke fixtures are committed to the real browser-local ALK");
    await page.reload({ waitUntil: "networkidle" });
    await page.locator("#advanced-layer > summary").click();
    await page.locator("#experimental-layer > summary").click();
    await page.waitForFunction(() =>
      document.querySelector("#clr-lesson-governance-status") &&
      document.querySelector("#clr-lesson-source-events").options.length >= 3);

    await page.locator("#clr-lesson-source-events").selectOption([
      "browser-native-failure-001", "browser-native-failure-002"
    ]);
    await page.locator("#clr-lesson-proposal-id").fill(nativeLessonId);
    await page.locator("#clr-lesson-proposal-title").fill(
      "Verify Scanner persistence before retry");
    await page.locator("#clr-lesson-proposal-root").fill(
      "Persistence state was not verified before retry.");
    await page.locator("#clr-lesson-proposal-correction").fill(
      "Verify the durable record before retrying.");
    await page.locator("#clr-lesson-proposal-prevention").fill(
      "Run a persistence integrity precheck before retry.");
    await page.locator("#clr-lesson-proposal-tags").fill(
      "browser-smoke,storage,retry");
    await page.locator('#clr-lesson-proposal-form button[type="submit"]').click();
    await page.waitForTimeout(300);
    const proposalDiagnostic = await page.evaluate(() => ({
      status: document.querySelector("#clr-lesson-governance-status").textContent,
      selected: Array.from(document.querySelector("#clr-lesson-source-events").selectedOptions)
        .map(option => ({ value: option.value, component: option.dataset.component })),
      initErrors: window.OdditySignalsGate && window.OdditySignalsGate.initErrors,
      bridgePresent: !!window.ApexExperienceBridge,
      governancePresent: !!window.ApexLearningGovernance
    }));
    console.log("Native lesson proposal diagnostics:", JSON.stringify(proposalDiagnostic));
    assert.ok(proposalDiagnostic.status.includes(
      "saved in APEXVOIDX native governance as PROPOSED"),
      "native lesson proposal must save: " + JSON.stringify(proposalDiagnostic));

    const treatment = Array.from({ length: 8 }, (_, i) => ({
      caseId: "browser-treatment-" + (i + 1), success: true
    }));
    const control = Array.from({ length: 8 }, (_, i) => ({
      caseId: "browser-control-" + (i + 1), success: i < 4
    }));
    await page.locator("#clr-lesson-validation-id").selectOption(nativeLessonId);
    await page.locator("#clr-lesson-validation-cases").fill(JSON.stringify({
      treatment, control
    }));
    await page.locator('#clr-lesson-validation-form button[type="submit"]').click();
    await page.waitForFunction(() =>
      document.querySelector("#clr-lesson-governance-status").textContent
        .includes("PASSED the APEXVOIDX internal comparison gate"));

    await page.locator("#clr-lesson-approval-id").selectOption(nativeLessonId);
    await page.locator("#clr-lesson-owner-confirmation").check();
    await page.locator('#clr-lesson-approval-form button[type="submit"]').click();
    await page.waitForFunction(() =>
      document.querySelector("#clr-lesson-governance-status").textContent
        .includes("OWNER-APPROVED for operational guidance"));

    const nativeState = await page.evaluate(() => ({
      governance: JSON.parse(localStorage.getItem(
        "apexvoidx-learning-governance-v2") || "null"),
      kernel: localStorage.getItem("apexvoidx-learning-kernel-v2")
    }));
    assert.ok(nativeState.governance &&
      nativeState.governance.records.some(record =>
        record.action === "owner-approved" &&
        record.lessonId === "browser-native-persistence-lesson"),
      "native owner approval is persisted in APEXVOIDX governance state");
    assert.ok(kernelEvents(nativeState.kernel).some(event =>
      event.id === "native-lesson-approved:" + nativeLessonId),
      "native lesson approval is indexed in APEXVOIDX operational memory");

    await page.reload({ waitUntil: "networkidle" });
    await page.locator("#advanced-layer > summary").click();
    await page.locator("#experimental-layer > summary").click();
    await page.waitForTimeout(400);
    const pickerDiagnostic = await page.evaluate(id => {
      const kernel = window.ApexLearningKernel.createKernel({
        storage: window.localStorage, hode: window.ApexHODE
      });
      const governance = window.ApexLearningGovernance.createGovernance({
        storage: window.localStorage, hode: window.ApexHODE,
        learningKernel: kernel
      });
      return {
        picker: Array.from(document.querySelector("#development-validated-lesson-list").options)
          .map(option => ({ value: option.value, label: option.label })),
        nativeStatus: governance.status(),
        nativeLesson: governance.getLesson(id),
        panelStatus: document.querySelector("#clr-lesson-governance-status").textContent,
        initErrors: window.OdditySignalsGate && window.OdditySignalsGate.initErrors
      };
    }, nativeLessonId);
    console.log("Native lesson picker diagnostics:", JSON.stringify(pickerDiagnostic));
    assert.ok(pickerDiagnostic.picker.some(option => option.value === nativeLessonId),
      "approved native lesson must be available for owner-confirmed task application: " +
      JSON.stringify(pickerDiagnostic));
    await page.locator("#development-task-type").selectOption("bug-fix");
    await page.locator("#development-task-status").selectOption("success");
    await page.locator("#development-task-id").fill("browser-native-task-01");
    await page.locator("#development-component").fill("scanner-runtime");
    await page.locator("#development-applied-lesson-id").fill(nativeLessonId);
    await page.locator("#development-apply-validated-lesson").check();
    await page.locator('#development-operation-form button[type="submit"]').click();
    await page.waitForFunction(() =>
      document.querySelector("#development-operation-status").textContent
        .includes("Validated APEXVOIDX-native lesson application saved"));
    const nativeApplication = await page.evaluate(() => JSON.parse(
      localStorage.getItem("apexvoidx-learning-governance-v2") || "null"));
    assert.ok(nativeApplication.records.some(record =>
      record.action === "application-recorded" &&
      record.lessonId === "browser-native-persistence-lesson" &&
      record.payload.taskId === "browser-native-task-01"),
      "owner-confirmed application is recorded in native governance");

    await page.reload({ waitUntil: "networkidle" });
    await page.locator("#advanced-layer > summary").click();
    await page.locator("#experimental-layer > summary").click();
    const nativeAfterReload = await page.evaluate(() => JSON.parse(
      localStorage.getItem("apexvoidx-learning-governance-v2") || "null"));
    assert.ok(nativeAfterReload.records.some(record =>
      record.action === "application-recorded" &&
      record.lessonId === "browser-native-persistence-lesson"),
      "native lesson application survives browser reload");

    // Correct a deliberately misclassified owner-reported application.
    await page.locator("#clr-lesson-application-correction-id").selectOption({
      value: JSON.stringify({
        lessonId: nativeLessonId,
        taskId: "browser-native-task-01",
        previousOutcome: "success"
      })
    });
    await page.locator("#clr-lesson-application-correction-outcome").selectOption("failure");
    await page.locator("#clr-lesson-application-correction-reason").fill(
      "Browser smoke corrects a deliberately misclassified owner-reported outcome.");
    await page.locator("#clr-lesson-application-correction-confirmation").check();
    await page.locator('#clr-lesson-application-correction-form button[type="submit"]').click();
    await page.waitForFunction(() =>
      document.querySelector("#clr-lesson-governance-status").textContent
        .includes("Application outcome corrected for task browser-native-task-01"));
    const correctedApplication = await page.evaluate(() => JSON.parse(
      localStorage.getItem("apexvoidx-learning-governance-v2") || "null"));
    const correctionRecord = correctedApplication.records.find(record =>
      record.action === "application-corrected" &&
      record.lessonId === "browser-native-persistence-lesson");
    assert.ok(correctionRecord &&
      correctionRecord.payload.previousOutcome === "success" &&
      correctionRecord.payload.outcome === "failure",
      "application correction is persisted as a separate audit record");

    await page.reload({ waitUntil: "networkidle" });
    await page.locator("#advanced-layer > summary").click();
    await page.locator("#experimental-layer > summary").click();
    const correctedAfterReload = await page.evaluate(() => {
      const api = window.ApexLearningGovernance.createGovernance({
        storage: window.localStorage,
        hode: window.ApexHODE,
        learningKernel: window.ApexLearningKernel.createKernel({
          storage: window.localStorage, hode: window.ApexHODE
        })
      });
      return api.getLesson("browser-native-persistence-lesson");
    });
    assert.strictEqual(correctedAfterReload.lesson.applications[0].outcome, "failure",
      "corrected application result survives browser reload");
    assert.strictEqual(correctedAfterReload.lesson.applications[0].corrections.length, 1,
      "correction history survives browser reload");

    // Retraction must remove guidance without deleting the audit trail.
    await page.locator("#clr-lesson-retraction-id").selectOption(nativeLessonId);
    await page.locator("#clr-lesson-retraction-reason").fill(
      "Browser smoke verifies a withdrawn lesson stops appearing as guidance.");
    await page.locator("#clr-lesson-retraction-confirmation").check();
    await page.locator('#clr-lesson-retraction-form button[type="submit"]').click();
    await page.waitForFunction(() =>
      document.querySelector("#clr-lesson-governance-status").textContent
        .includes("was retracted"));
    const retractedState = await page.evaluate(() => {
      const api = window.ApexLearningGovernance.createGovernance({
        storage: window.localStorage,
        hode: window.ApexHODE,
        learningKernel: window.ApexLearningKernel.createKernel({
          storage: window.localStorage, hode: window.ApexHODE
        })
      });
      return {
        state: JSON.parse(localStorage.getItem("apexvoidx-learning-governance-v2")),
        lesson: api.getLesson("browser-native-persistence-lesson"),
        guidance: api.retrieve({component:"scanner-runtime", tags:["browser-smoke"]})
      };
    });
    assert.strictEqual(retractedState.lesson.lesson.stage, "retracted");
    assert.strictEqual(retractedState.guidance.matches.length, 0,
      "retracted lesson is no longer available to operational retrieval");
    assert.ok(retractedState.state.records.some(record =>
      record.action === "owner-retracted" &&
      record.lessonId === nativeLessonId),
      "owner retraction is persisted in the append-only governance chain");
    assert.strictEqual(retractedState.lesson.lesson.applications[0].outcome, "failure",
      "retraction preserves corrected application history");

    // Exercise the owner-visible verified backup/export and prefix-safe import.
    const nativeBackupDownload = page.waitForEvent("download");
    await page.locator("#native-lesson-export").click();
    const nativeBackup = await nativeBackupDownload;
    const backupPath = await nativeBackup.path();
    assert.ok(backupPath, "native governance export produced a local JSON file");
    const exportedGovernance = JSON.parse(fs.readFileSync(backupPath, "utf8"));
    assert.ok(Array.isArray(exportedGovernance.records) &&
      exportedGovernance.records.some(record =>
        record.action === "owner-approved" &&
        record.lessonId === nativeLessonId),
      "exported native lesson backup contains the owner-approved lesson");
    await page.locator("#native-lesson-import").setInputFiles({
      name: "apexvoidx-native-learning-governance-backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(exportedGovernance))
    });
    await page.waitForFunction(() =>
      document.querySelector("#native-lesson-transfer-note").textContent
        .includes("chain-verified native lesson lifecycle record"));

    const lessonId = "lesson-stale-hash-2026-12-21";
    await page.waitForFunction(id =>
      !!document.querySelector('#development-validated-lesson-list option[value="' + id + '"]'),
      lessonId);
    const sessionId = "intelligence-session:" +
      new Date().toISOString().slice(0, 10);
    const firstIndex = await page.evaluate(() =>
      localStorage.getItem("apexvoidx-learning-kernel-v2"));
    assert.ok(kernelEvents(firstIndex).some(event => event.id === sessionId),
      "Intelligence session is committed to canonical APEXVOIDX memory");

    const taskId = "browser-smoke-task-01";
    await page.locator("#development-task-type").selectOption("bug-fix");
    await page.locator("#development-task-status").selectOption("success");
    await page.locator("#development-task-id").fill(taskId);
    await page.locator("#development-tests-passed").fill("3");
    await page.locator("#development-tests-failed").fill("0");
    await page.locator("#development-component").fill("browser-smoke");
    await page.locator("#development-source-ref").fill("pr:2");
    await page.locator("#development-applied-lesson-id").fill(lessonId);
    await page.locator("#development-apply-validated-lesson").check();
    await page.locator('#development-operation-form button[type="submit"]').click();
    await page.waitForFunction(() =>
      (document.querySelector("#development-operation-status") || {})
        .textContent.includes("Legacy CLR lesson application saved"));
    const applicationState = await page.evaluate(() => ({
      kernel: localStorage.getItem("apexvoidx-learning-kernel-v2"),
      clr: localStorage.getItem("apexvoidx-clr-ledger-v1")
    }));
    const indexedEvents = kernelEvents(applicationState.kernel);
    assert.ok(indexedEvents.some(event =>
      event.id === "development-task:" + taskId));
    assert.ok(indexedEvents.some(event =>
      event.id === "lesson-application:" + lessonId + ":" + taskId));
    const clrState = JSON.parse(applicationState.clr);
    assert.strictEqual(clrState.lessons[lessonId].applications.filter(app =>
      app.context === "owner-confirmed task:" + taskId + "; reported outcome:success").length, 1,
      "CLR holds exactly one owner-confirmed validated lesson application");

    await page.reload({ waitUntil: "networkidle" });
    await page.locator("#advanced-layer > summary").click();
    await page.locator("#experimental-layer > summary").click();
    const persisted = await page.evaluate(() => ({
      kernel: localStorage.getItem("apexvoidx-learning-kernel-v2"),
      clr: localStorage.getItem("apexvoidx-clr-ledger-v1")
    }));
    assert.ok(kernelEvents(persisted.kernel).some(event =>
      event.id === "lesson-application:" + lessonId + ":" + taskId),
      "kernel application reference survives reload");
    assert.strictEqual(JSON.parse(persisted.clr).lessons[lessonId].applications.length, 1,
      "CLR application survives reload without duplication");

    // The separate research workspace is explicitly Experimental and
    // groups archive navigation by maturity; it remains offline and isolated.
    const labPage = await browser.newPage();
    const labExternalRequests = [];
    labPage.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== origin && !["data:", "blob:"].includes(url.protocol))
        labExternalRequests.push(request.url());
    });
    await labPage.goto(origin + "/research/", { waitUntil: "networkidle" });
    assert.match(await labPage.locator(".avx-lab-status").innerText(), /EXPERIMENTAL[\s\S]*isolated research archive/i);
    assert.match(await labPage.locator("#lab-workspace-title").innerText(), /Research archive/);
    const labLayers = await labPage.evaluate(() => ({
      core: Array.from(document.querySelectorAll("#nav-desktop > a")).map(a => a.textContent.trim()),
      advancedOpen: document.querySelector('#nav-desktop details[data-nav-layer="advanced"]').open,
      experimentalOpen: document.querySelector('#nav-desktop details[data-nav-layer="experimental"]').open,
      advanced: Array.from(document.querySelectorAll('#nav-desktop details[data-nav-layer="advanced"] a')).map(a => a.textContent.trim()),
      experimental: Array.from(document.querySelectorAll('#nav-desktop details[data-nav-layer="experimental"] a')).map(a => a.textContent.trim())
    }));
    assert.deepStrictEqual(labLayers.core, ["Overview", "Milestones"]);
    assert.strictEqual(labLayers.advancedOpen, false);
    assert.strictEqual(labLayers.experimentalOpen, false);
    assert.deepStrictEqual(labLayers.advanced, ["Timeline", "Lists", "Checklists", "Data"]);
    assert.deepStrictEqual(labLayers.experimental, ["Compare"]);
    await labPage.locator('#nav-desktop details[data-nav-layer="advanced"] > summary').focus();
    await labPage.keyboard.press("Enter");
    assert.strictEqual(await labPage.locator('#nav-desktop details[data-nav-layer="advanced"]').evaluate(el => el.open), true);
    await labPage.locator('#nav-desktop details[data-nav-layer="experimental"] > summary').focus();
    await labPage.keyboard.press("Enter");
    assert.strictEqual(await labPage.locator('#nav-desktop details[data-nav-layer="experimental"]').evaluate(el => el.open), true);
    await labPage.goto(origin + "/research/#/compare", { waitUntil: "networkidle" });
    assert.strictEqual(await labPage.locator('#nav-desktop details[data-nav-layer="experimental"]').evaluate(el => el.open), true,
      "direct navigation to an Experimental route opens its layer");
    assert.deepStrictEqual(labExternalRequests, [],
      "the isolated research workspace makes no external network requests");

    // Failure isolation: a deliberately damaged CLR copy in a fresh test
    // context must not stop canonical ALK capture. This context is ephemeral;
    // no user browser data or deployed site is touched.
    const isolated = await browser.newPage();
    isolated.on("pageerror", error => pageErrors.push(String(error.message || error)));
    isolated.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== origin && !["data:", "blob:"].includes(url.protocol))
        externalRequests.push(request.url());
    });
    await isolated.goto(origin + "/intelligence/", { waitUntil: "networkidle" });
    await isolated.locator("#advanced-layer > summary").click();
    await isolated.locator("#experimental-layer > summary").click();
    await isolated.evaluate(() =>
      localStorage.setItem("apexvoidx-clr-ledger-v1", "{intentionally-corrupt"));
    await isolated.reload({ waitUntil: "networkidle" });
    await isolated.locator("#advanced-layer > summary").click();
    await isolated.locator("#experimental-layer > summary").click();
    await isolated.waitForFunction(() =>
      (document.querySelector("#clr-panel") || {}).textContent.includes("CLR operational ledger unavailable"));
    assert.match(await isolated.locator("#clr-panel").innerText(),
      /APEXVOIDX Learning Kernel:.*integrity valid/s,
      "native kernel remains healthy while CLR is quarantined");

    const outageTask = "browser-clr-outage-01";
    await isolated.locator("#development-task-status").selectOption("success");
    await isolated.locator("#development-task-id").fill(outageTask);
    await isolated.locator("#development-component").fill("browser-smoke");
    await isolated.locator("#development-operation-form button[type=" + '"submit"' + "]").click();
    await isolated.waitForFunction(id =>
      (document.querySelector("#development-operation-status") || {})
        .textContent.includes("CLR projection is queued"),
      outageTask);
    const outageState = await isolated.evaluate(() => ({
      kernel: localStorage.getItem("apexvoidx-learning-kernel-v2"),
      queue: localStorage.getItem("apexvoidx-experience-bridge-v1")
    }));
    assert.ok(kernelEvents(outageState.kernel).some(event =>
      event.id === "development-task:" + outageTask),
      "canonical event is retained despite CLR corruption");
    assert.ok(JSON.parse(outageState.queue).events.some(event =>
      event.id === "development-task:" + outageTask),
      "secondary CLR projection remains queued for recovery");


    // The main Intelligence page is no longer needed. Close it to release
    // its origin-wide writer lock so the dedicated recovery page can exercise
    // the elected-writer quarantine path rather than correctly behaving as a reader.
    await page.close();

    // Native Store recovery UI: a damaged record remains exportable after the
    // elected writer quarantines it; recovery is blocked until the browser
    // download and explicit owner confirmation, then uses a selected backup.
    const recoveryPage = await context.newPage();
    recoveryPage.on("pageerror", error => pageErrors.push(String(error.message || error)));
    recoveryPage.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== origin && !["data:", "blob:"].includes(url.protocol))
        externalRequests.push(request.url());
    });
    await recoveryPage.goto(origin + "/intelligence/", { waitUntil: "networkidle" });
    await openExperimentalModules(recoveryPage);
    await recoveryPage.waitForFunction(() =>
      window.ApexVoidXWriterElectionInstance &&
      window.ApexVoidXWriterElectionInstance.snapshot().state === "writer");
    const damagedNativeStore = await recoveryPage.evaluate(() => {
      const record = window.ApexNativeStore.createRecord({
        title: "Browser recovery source",
        claim: "Original integrity-valid claim before the deliberate edit"
      });
      const originalClaim = record.claim;
      record.claim = "Deliberately altered claim that fails the stored integrity check";
      const raw = JSON.stringify([record]);
      localStorage.setItem(window.ApexNativeStore.KEY, raw);
      return { key: window.ApexNativeStore.KEY, raw: raw, originalClaim: originalClaim };
    });
    await recoveryPage.reload({ waitUntil: "networkidle" });
    await openExperimentalModules(recoveryPage);
    await recoveryPage.waitForFunction(() =>
      (document.querySelector("#native-store-output") || {}).textContent
        .includes("Native Store unavailable"));
    const [recoveryDownload] = await Promise.all([
      recoveryPage.waitForEvent("download"),
      recoveryPage.locator("#native-store-recovery-export").click()
    ]);
    assert.strictEqual(recoveryDownload.suggestedFilename(),
      "apexvoidx-native-store-recovery.json");
    const recoveryStream = await recoveryDownload.createReadStream();
    const recoveryChunks = [];
    for await (const chunk of recoveryStream) recoveryChunks.push(chunk);
    const recoveryPackage = JSON.parse(Buffer.concat(recoveryChunks).toString("utf8"));
    assert.strictEqual(recoveryPackage.original.raw, damagedNativeStore.raw,
      "download includes the exact original damaged localStorage value");
    assert.ok(recoveryPackage.quarantine.length >= 1,
      "download includes the quarantine archive created while loading");
    assert.ok(recoveryPackage.lock.raw,
      "download includes the quarantine lock marker");
    assert.strictEqual(await recoveryPage.evaluate(key => localStorage.getItem(key),
      damagedNativeStore.key), damagedNativeStore.raw,
      "downloading the recovery copy must not change the original value");

    const backupReminder = await recoveryPage.locator("#native-store-backup-reminder").innerText();
    assert.match(backupReminder, /export native store/i);
    assert.match(backupReminder, /outside this browser/i);
    assert.match(await recoveryPage.getByRole("button", {
      name: "Choose recovery package or healthy backup"
    }).innerText(), /Choose recovery package/);

    // Use the preservation package as the recovery source; no earlier healthy
    // backup is supplied. Review the exact count and repair the known test edit.
    await recoveryPage.locator("#native-store-recovery-import").setInputFiles({
      name: "apexvoidx-native-store-recovery.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(recoveryPackage))
    });
    await recoveryPage.waitForFunction(() =>
      (document.querySelector("#native-store-recovery-preview") || {}).textContent
        .includes("1 record(s) preserved"));
    const packageRecordPreview = await recoveryPage.locator("#native-store-recovery-preview").innerText();
    assert.match(packageRecordPreview, /1 record\(s\) preserved/);
    assert.match(packageRecordPreview, /1 require manual review/);
    const editableRecoveryRecords = await recoveryPage.locator("#native-store-recovery-records").inputValue();
    const correctedRecoveryRecords = JSON.parse(editableRecoveryRecords);
    correctedRecoveryRecords[0].claim = damagedNativeStore.originalClaim;
    await recoveryPage.locator("#native-store-recovery-records").fill(
      JSON.stringify(correctedRecoveryRecords, null, 2));
    await recoveryPage.locator("#native-store-recovery-review-note").fill(
      "Compared the claim with the primary source captured before the deliberate corruption; the corrected text matches that source exactly.");
    await recoveryPage.locator("#native-store-recovery-reviewed").check();
    await recoveryPage.locator("#native-store-recovery-prepare").click();
    await recoveryPage.waitForFunction(() =>
      (document.querySelector("#native-store-recovery-note") || {}).textContent
        .includes("Records prepared"));

    recoveryPage.once("dialog", dialog => dialog.accept());
    await recoveryPage.locator("#native-store-recovery-confirm").click();
    await recoveryPage.waitForFunction(() =>
      (document.querySelector("#native-store-recovery-note") || {}).textContent
        .includes("Export confirmed"));
    let restoreCountWarning = "";
    recoveryPage.once("dialog", dialog => {
      restoreCountWarning = dialog.message();
      dialog.accept();
    });
    await recoveryPage.locator("#native-store-recovery-run").click();
    await recoveryPage.waitForFunction(() =>
      (document.querySelector("#native-store-recovery-note") || {}).textContent
        .includes("Recovery completed"));
    assert.match(restoreCountWarning, /Restore 1 record\(s\)/);
    assert.match(restoreCountWarning, /records added after this backup/i);
    const restoredNativeStore = await recoveryPage.evaluate(key => ({
      records: JSON.parse(localStorage.getItem(key)),
      quarantine: localStorage.getItem(key + ".quarantine.v1"),
      lock: localStorage.getItem(key + ".quarantine-lock.v1")
    }), damagedNativeStore.key);
    assert.strictEqual(restoredNativeStore.records.length, 1);
    assert.strictEqual(restoredNativeStore.records[0].claim, damagedNativeStore.originalClaim);
    assert.strictEqual(restoredNativeStore.records[0].recoveryReview.method,
      "owner-reviewed-preservation-restore-v2",
      "a record corrected back to its original valid content is retained and re-sealed under the full-record v2 integrity envelope");
    assert.strictEqual(restoredNativeStore.records[0].integrityVersion, 2);
    assert.match(restoredNativeStore.records[0].recoveryReview.reviewNote,
      /primary source captured before the deliberate corruption/);
    assert.strictEqual(restoredNativeStore.records[0].recoveryReview.integrityValidBeforePreparation,
      true);
    assert.ok(restoredNativeStore.quarantine,
      "the original in-browser quarantine archive remains after recovery");
    assert.strictEqual(restoredNativeStore.lock, null,
      "successful recovery clears the active lock");

    await recoveryPage.close();

    // No usable backup: Start empty must stay hidden until the raw recovery
    // package has been downloaded and explicitly confirmed.
    const emptyRecoveryPage = await context.newPage();
    await emptyRecoveryPage.setViewportSize({ width: 375, height: 812 });
    emptyRecoveryPage.on("pageerror", error => pageErrors.push(String(error.message || error)));
    await emptyRecoveryPage.goto(origin + "/intelligence/", { waitUntil: "networkidle" });
    await openExperimentalModules(emptyRecoveryPage);
    const emptySource = await emptyRecoveryPage.evaluate(() => {
      const record = window.ApexNativeStore.createRecord({
        title: "Empty-start source record",
        claim: "Original claim text preserved before the empty-store test"
      });
      record.claim = "Deliberately damaged claim requiring a no-backup decision";
      const raw = JSON.stringify([record]);
      localStorage.setItem(window.ApexNativeStore.KEY, raw);
      return { key: window.ApexNativeStore.KEY, raw: raw };
    });
    await emptyRecoveryPage.reload({ waitUntil: "networkidle" });
    await openExperimentalModules(emptyRecoveryPage);
    await emptyRecoveryPage.waitForFunction(() =>
      (document.querySelector("#native-store-output") || {}).textContent
        .includes("Native Store unavailable"));
    assert.strictEqual(await emptyRecoveryPage.locator("#native-store-recovery-start-empty").isHidden(), true,
      "Start empty is not offered before the recovery export is confirmed");
    const [emptyExportDownload] = await Promise.all([
      emptyRecoveryPage.waitForEvent("download"),
      emptyRecoveryPage.locator("#native-store-recovery-export").click()
    ]);
    assert.strictEqual(emptyExportDownload.suggestedFilename(),
      "apexvoidx-native-store-recovery.json");
    const emptyExportStream = await emptyExportDownload.createReadStream();
    const emptyExportChunks = [];
    for await (const chunk of emptyExportStream) emptyExportChunks.push(chunk);
    const emptyRecoveryPackage = JSON.parse(Buffer.concat(emptyExportChunks).toString("utf8"));
    assert.strictEqual(emptyRecoveryPackage.original.raw, emptySource.raw);
    emptyRecoveryPage.once("dialog", dialog => dialog.accept());
    await emptyRecoveryPage.locator("#native-store-recovery-confirm").click();
    await emptyRecoveryPage.waitForFunction(() =>
      (document.querySelector("#native-store-recovery-start-empty") || {}).hidden === false);
    let emptyCountWarning = "";
    emptyRecoveryPage.once("dialog", dialog => {
      emptyCountWarning = dialog.message();
      dialog.accept();
    });
    await emptyRecoveryPage.locator("#native-store-recovery-start-empty").click();
    await emptyRecoveryPage.waitForFunction(() =>
      (document.querySelector("#native-store-recovery-note") || {}).textContent
        .includes("started empty with 0 records"));
    assert.match(emptyCountWarning, /0 records/);
    const emptyRecoveryResult = await emptyRecoveryPage.evaluate(key => ({
      raw: localStorage.getItem(key),
      quarantine: localStorage.getItem(key + ".quarantine.v1"),
      lock: localStorage.getItem(key + ".quarantine-lock.v1")
    }), emptySource.key);
    assert.strictEqual(emptyRecoveryResult.raw, "[]");
    assert.ok(emptyRecoveryResult.quarantine,
      "the damaged record remains in the quarantine archive after the explicit empty start");
    assert.strictEqual(emptyRecoveryResult.lock, null);
    // Verify the Intelligence route and its local engine scripts are cached
    // before testing an offline reopen.
    await emptyRecoveryPage.evaluate(async () => {
      const offline = window.ApexVoidXOfflineShell;
      if (!offline || !offline.ready)
        throw new Error("Offline shell registrar was not loaded on Intelligence.");
      const registration = await offline.ready;
      if (!registration || !registration.active)
        throw new Error("Offline shell did not activate: " +
          String(offline.state) + "; " + String(offline.reason || "no diagnostic"));
      return true;
    });
    await emptyRecoveryPage.reload({ waitUntil: "networkidle" });
    await emptyRecoveryPage.waitForFunction(() =>
      !!navigator.serviceWorker.controller);
    await emptyRecoveryPage.waitForFunction(async () => {
      const cache = await caches.open("apexvoidx-static-shell-v1");
      const page = await cache.match(location.href, { ignoreSearch: true });
      const script = await cache.match(
        new URL("../assets/intelligence.js", location.href).href);
      const scanner = await cache.match(
        new URL("../scanner/", location.href).href);
      return !!page && !!script && !!scanner;
    });
    const offlineCacheAudit = await emptyRecoveryPage.evaluate(async () => {
      const cache = await caches.open("apexvoidx-static-shell-v1");
      const keys = await cache.keys();
      return keys.map(key => key.url);
    });
    assert.ok(offlineCacheAudit.length > 0);
    assert.ok(offlineCacheAudit.includes(new URL("../scanner/", emptyRecoveryPage.url()).href),
      "the explicit Scanner entry route is cached for offline navigation");
    assert.ok(offlineCacheAudit.every(url =>
      new URL(url).origin === new URL(emptyRecoveryPage.url()).origin),
      "offline cache contains same-origin resources only");
    assert.ok(!offlineCacheAudit.some(url =>
      url.includes("api.github.com") || url.includes("actions/runs")),
      "external GitHub API responses are never cached");

    // Exercise the portable recovery UI across two independent browser profiles.
    // The target profile must save a pre-restore safety package and explicitly
    // confirm before a merge; this must never upload either file.
    const recoveryErrors = [];
    const recoverySourceContext = await browser.newContext({
      acceptDownloads: true, reducedMotion: "reduce"
    });
    const recoveryTargetContext = await browser.newContext({
      acceptDownloads: true, reducedMotion: "reduce"
    });
    const recoverySourcePage = await recoverySourceContext.newPage();
    const recoveryTargetPage = await recoveryTargetContext.newPage();
    recoverySourcePage.on("pageerror", error =>
      recoveryErrors.push("source: " + String(error.message || error)));
    recoveryTargetPage.on("pageerror", error =>
      recoveryErrors.push("target: " + String(error.message || error)));
    try {
      await recoverySourcePage.goto(origin + "/intelligence/", {waitUntil:"networkidle"});
      await openAdvancedModules(recoverySourcePage);
      await openExperimentalModules(recoverySourcePage);
      await recoverySourcePage.waitForFunction(() =>
        !!document.querySelector("#owner-recovery-export") &&
        !!document.querySelector("#owner-recovery-export-raw") &&
        !!window.ApexVoidXRecoveryPackage &&
        !!window.ApexNativeBrowsing);
      // Fail-closed browser acceptance: a failed quarantine write must not
      // overwrite the damaged projection or mutate the canonical event journal.
      const browserQuarantineFailure = await recoverySourcePage.evaluate(() => {
        const api = window.ApexVaultEventStore;
        if (!api || typeof api.createStore !== "function")
          throw new Error("Vault event store API unavailable for quarantine failure acceptance.");
        const store = api.createStore(localStorage);
        const ready = store.ensure();
        if (!ready.ok)
          throw new Error("Vault event store could not be verified before failure injection: " + ready.reason);
        const journalBefore = localStorage.getItem(store.EVENT_KEY);
        const projectionBefore = localStorage.getItem(store.PROJECTION_KEY);
        const damagedRecords = JSON.parse(projectionBefore);
        damagedRecords.push({id:"browser-quarantine-failure",claim:"synthetic valid-JSON mismatch"});
        const damagedRaw = JSON.stringify(damagedRecords);
        localStorage.setItem(store.PROJECTION_KEY, damagedRaw);

        const originalSetItem = Storage.prototype.setItem;
        let injectedWrites = 0;
        Storage.prototype.setItem = function (key, value) {
          if (key.startsWith(store.EVENT_KEY + ".projection-quarantine.")) {
            injectedWrites += 1;
            throw new DOMException("Synthetic quarantine quota failure", "QuotaExceededError");
          }
          return originalSetItem.call(this, key, value);
        };
        let refused;
        try {
          refused = store.ensure();
        } finally {
          Storage.prototype.setItem = originalSetItem;
        }

        const journalAfter = localStorage.getItem(store.EVENT_KEY);
        const projectionAfter = localStorage.getItem(store.PROJECTION_KEY);
        let archiveCount = 0;
        for (let index = 0; index < localStorage.length; index += 1) {
          const key = localStorage.key(index);
          if (key && key.startsWith(store.EVENT_KEY + ".projection-quarantine."))
            archiveCount += 1;
        }
        // Restore the known-good fixture after capturing the refusal state so
        // subsequent owner-recovery export tests start from a healthy profile.
        localStorage.setItem(store.PROJECTION_KEY, projectionBefore);
        return {
          ok: refused.ok,
          reason: refused.reason,
          journalUnchanged: journalAfter === journalBefore,
          damagedProjectionUnchanged: projectionAfter === damagedRaw,
          archiveCount,
          injectedWrites
        };
      });
      assert.strictEqual(browserQuarantineFailure.ok, false,
        "a browser quarantine quota failure must refuse projection repair");
      assert.match(browserQuarantineFailure.reason, /could not be preserved/,
        "the operation returns an explicit recoverable preservation error");
      assert.strictEqual(browserQuarantineFailure.journalUnchanged, true,
        "the canonical event journal remains untouched on quarantine failure");
      assert.strictEqual(browserQuarantineFailure.damagedProjectionUnchanged, true,
        "the original damaged projection remains available for recovery");
      assert.strictEqual(browserQuarantineFailure.archiveCount, 0,
        "no incomplete quarantine archive is reported as successful");
      assert.strictEqual(browserQuarantineFailure.injectedWrites, 1,
        "the browser failure injection hit the quarantine write exactly once");

      // If quarantine succeeds but the projection rebuild fails, retain the
      // archive and journal; a later ensure() must reuse that archive on retry.
      const browserRebuildFailure = await recoverySourcePage.evaluate(() => {
        const api = window.ApexVaultEventStore;
        const store = api.createStore(localStorage);
        const ready = store.ensure();
        if (!ready.ok) throw new Error("Vault event store unavailable before rebuild failure injection.");
        const journalBefore = localStorage.getItem(store.EVENT_KEY);
        const canonicalProjection = localStorage.getItem(store.PROJECTION_KEY);
        const damagedRecords = JSON.parse(canonicalProjection || "[]");
        damagedRecords.push({id:"browser-projection-rebuild-failure",claim:"synthetic repair failure"});
        const damagedRaw = JSON.stringify(damagedRecords);
        localStorage.setItem(store.PROJECTION_KEY, damagedRaw);

        const originalSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key === store.PROJECTION_KEY)
            throw new Error("Synthetic projection rebuild failure");
          return originalSetItem.call(this, key, value);
        };
        let refused;
        try {
          refused = store.ensure();
        } finally {
          Storage.prototype.setItem = originalSetItem;
        }

        const afterRefusal = {
          ok: refused.ok,
          reason: refused.reason,
          journalUnchanged: localStorage.getItem(store.EVENT_KEY) === journalBefore,
          projectionUnchanged: localStorage.getItem(store.PROJECTION_KEY) === damagedRaw,
          archives: []
        };
        for (let index = 0; index < localStorage.length; index += 1) {
          const key = localStorage.key(index);
          if (key && key.startsWith(store.EVENT_KEY + ".projection-quarantine."))
            afterRefusal.archives.push({key,raw:localStorage.getItem(key)});
        }

        const retried = store.ensure();
        const finalArchives = [];
        for (let index = 0; index < localStorage.length; index += 1) {
          const key = localStorage.key(index);
          if (key && key.startsWith(store.EVENT_KEY + ".projection-quarantine."))
            finalArchives.push({key,raw:localStorage.getItem(key)});
        }
        const final = {
          retryOk:retried.ok,
          journalUnchanged:localStorage.getItem(store.EVENT_KEY) === journalBefore,
          projectionRestored:localStorage.getItem(store.PROJECTION_KEY) === JSON.stringify(ready.projection),
          archiveCount:finalArchives.length,
          archiveRaw:finalArchives[0] && finalArchives[0].raw,
          verified:store.verify().ok
        };
        return {afterRefusal,final,damagedRaw};
      });
      assert.strictEqual(browserRebuildFailure.afterRefusal.ok, false,
        "a failed projection rebuild is surfaced as a recoverable error");
      assert.match(browserRebuildFailure.afterRefusal.reason,
        /projection rebuild could not be verified/i);
      assert.strictEqual(browserRebuildFailure.afterRefusal.journalUnchanged, true);
      assert.strictEqual(browserRebuildFailure.afterRefusal.projectionUnchanged, true);
      assert.strictEqual(browserRebuildFailure.afterRefusal.archives.length, 1,
        "the successful quarantine archive remains after repair fails");
      assert.strictEqual(browserRebuildFailure.afterRefusal.archives[0].raw,
        browserRebuildFailure.damagedRaw);
      assert.strictEqual(browserRebuildFailure.final.retryOk, true);
      assert.strictEqual(browserRebuildFailure.final.journalUnchanged, true);
      assert.strictEqual(browserRebuildFailure.final.projectionRestored, true);
      assert.strictEqual(browserRebuildFailure.final.archiveCount, 1,
        "retry reuses the original archive without overwriting it");
      assert.strictEqual(browserRebuildFailure.final.archiveRaw,
        browserRebuildFailure.damagedRaw);
      assert.strictEqual(browserRebuildFailure.final.verified, true);

      const preservationSeeds = await recoverySourcePage.evaluate(() => {
        const api = window.ApexVaultEventStore;
        if (!api || typeof api.createStore !== "function")
          throw new Error("Vault event store API unavailable in recovery source profile.");
        const store = api.createStore(localStorage);
        const ready = store.ensure();
        if (!ready.ok) throw new Error("Vault event store could not be verified: " + ready.reason);
        const eventLogRaw = localStorage.getItem(store.EVENT_KEY);
        const quarantineKey = store.EVENT_KEY + ".projection-quarantine.20261229123456";
        const quarantineRaw = "{exact-projection-quarantine-bytes";
        localStorage.setItem(quarantineKey, quarantineRaw);
        localStorage.setItem("unrelated-private-test-key", "must-not-be-exported");
        localStorage.setItem("apexvoidx-native-browsing-v2-lease",
          JSON.stringify({tabId:"source-tab",leaseOwnerInstanceId:"source-owner"}));
        return {eventKey:store.EVENT_KEY,eventLogRaw,quarantineKey,quarantineRaw};
      });
      const rawDownload = await Promise.all([
        recoverySourcePage.waitForEvent("download"),
        recoverySourcePage.locator("#owner-recovery-export-raw").click()
      ]).then(result => result[0]);
      const rawRecoveryPath = path.join(responsiveArtifactDir,
        "apexvoidx-managed-store-preservation-smoke.json");
      await rawDownload.saveAs(rawRecoveryPath);
      const rawPackage = JSON.parse(fs.readFileSync(rawRecoveryPath, "utf8"));
      assert.strictEqual(rawPackage.format, "apexvoidx-managed-store-preservation-v1");
      assert.strictEqual(rawPackage.checksumAlgorithm, "HODE-SHA-256");
      assert.strictEqual(rawPackage.schemaVersion, 2,
        "new raw-preservation exports use schema v2");
      assert.ok(rawPackage.checksum);
      assert.strictEqual(rawPackage.items.find(item =>
        item.key === preservationSeeds.eventKey)?.raw, preservationSeeds.eventLogRaw,
        "the canonical Vault event journal is preserved byte-for-byte");
      assert.strictEqual(rawPackage.items.find(item =>
        item.key === preservationSeeds.quarantineKey)?.raw, preservationSeeds.quarantineRaw,
        "Vault projection-quarantine bytes are preserved byte-for-byte");
      assert.ok(rawPackage.items.some(item =>
        item.key === "apexvoidx-native-browsing-v2"));
      assert.strictEqual(rawPackage.items.some(item =>
        item.key === "apexvoidx-native-browsing-v2-lease"), false,
        "portable preservation excludes separate cross-tab leases");
      assert.strictEqual(rawPackage.items.some(item =>
        item.key === "unrelated-private-test-key"), false,
        "raw preservation does not enumerate arbitrary localStorage keys");
      const recoveryExport = await Promise.all([
        recoverySourcePage.waitForEvent("download"),
        recoverySourcePage.locator("#owner-recovery-export").click()
      ]).then(result => result[0]);
      const recoveryBundlePath = path.join(responsiveArtifactDir,
        "apexvoidx-owner-recovery-smoke.json");
      await recoveryExport.saveAs(recoveryBundlePath);
      let recoveryBundle = JSON.parse(fs.readFileSync(recoveryBundlePath, "utf8"));
      assert.strictEqual(recoveryBundle.format, "apexvoidx-owner-recovery-package");
      assert.strictEqual(recoveryBundle.checksumAlgorithm, "HODE-SHA-256");
      assert.ok(recoveryBundle.checksum);
      assert.ok(recoveryBundle.rawPreservation &&
        recoveryBundle.rawPreservation.checksum,
        "full package carries a separately checksummed raw preservation component");
      assert.strictEqual(recoveryBundle.rawPreservation.schemaVersion, 2);
      assert.strictEqual(recoveryBundle.rawPreservation.items.find(item =>
        item.key === preservationSeeds.eventKey)?.raw, preservationSeeds.eventLogRaw,
        "complete recovery also carries the exact canonical Vault event journal");
      assert.strictEqual(recoveryBundle.rawPreservation.items.find(item =>
        item.key === preservationSeeds.quarantineKey)?.raw, preservationSeeds.quarantineRaw,
        "complete recovery also carries exact Vault projection-quarantine bytes");
      assert.deepStrictEqual(Object.keys(recoveryBundle.components).sort(), [
        "experienceBridge", "experienceIndex", "intelligenceSignals",
        "lessonGovernance", "nativeBrowsing", "nativeStore",
        "scannerHistory", "vault"
      ].sort());

      await recoveryTargetPage.goto(origin + "/intelligence/", {waitUntil:"networkidle"});
      await openAdvancedModules(recoveryTargetPage);
      await openExperimentalModules(recoveryTargetPage);
      await recoveryTargetPage.waitForFunction(() =>
        !!document.querySelector("#owner-recovery-import") &&
        !!window.ApexVoidXRecoveryPackage &&
        !!window.ApexNativeBrowsing);

      // Page boot records one local ALK operational event in the target profile.
      // A source backup must include that target prefix, or the kernel correctly
      // refuses to roll the target append-only history backward.
      const targetKernelBeforeRestore = await recoveryTargetPage.evaluate(() => {
        const api = window.ApexLearningKernel;
        if (!api || typeof api.createKernel !== "function")
          throw new Error("Target Learning Kernel API unavailable.");
        return api.createKernel({
          storage: localStorage, hode: window.ApexHODE
        }).exportState();
      });
      assert.strictEqual(targetKernelBeforeRestore.ok, true,
        "target Learning Kernel must be readable before recovery import");
      // Seed the isolated source fixture before its application scripts run.
      // This is test setup, not a production write-path bypass: it makes the
      // portable backup's ALK history include the target's existing prefix.
      await recoverySourcePage.addInitScript(state => {
        Storage.prototype.setItem.call(
          localStorage, "apexvoidx-learning-kernel-v2", JSON.stringify(state));
      }, targetKernelBeforeRestore.export);
      await recoverySourcePage.reload({ waitUntil: "networkidle" });
      await openAdvancedModules(recoverySourcePage);
      await openExperimentalModules(recoverySourcePage);
      const sourceKernelAlignment = await recoverySourcePage.evaluate(() => {
        const api = window.ApexLearningKernel;
        if (!api || typeof api.createKernel !== "function")
          throw new Error("Source Learning Kernel API unavailable.");
        return api.createKernel({
          storage: localStorage, hode: window.ApexHODE
        }).exportState();
      });
      assert.strictEqual(sourceKernelAlignment.ok, true,
        "source fixture must contain a valid Learning Kernel state");
      assert.ok(sourceKernelAlignment.export.events.length >=
        targetKernelBeforeRestore.export.events.length,
        "source fixture may extend but must not shorten the target's append-only kernel chain");
      assert.ok(targetKernelBeforeRestore.export.events.every((event, index) =>
        sourceKernelAlignment.export.events[index] &&
        sourceKernelAlignment.export.events[index].id === event.id &&
        sourceKernelAlignment.export.events[index].hash === event.hash),
        "source fixture must preserve the target's exact append-only kernel prefix");
      console.log("Owner Recovery ALK fixture prefix:",
        JSON.stringify({
          targetLength: targetKernelBeforeRestore.export.events.length,
          sourceLength: sourceKernelAlignment.export.events.length,
          prefixPreserved: true
        }));
      const refreshedRawExport = await Promise.all([
        recoverySourcePage.waitForEvent("download"),
        recoverySourcePage.locator("#owner-recovery-export-raw").click()
      ]).then(result => result[0]);
      await refreshedRawExport.saveAs(rawRecoveryPath);
      const refreshedRecoveryExport = await Promise.all([
        recoverySourcePage.waitForEvent("download"),
        recoverySourcePage.locator("#owner-recovery-export").click()
      ]).then(result => result[0]);
      await refreshedRecoveryExport.saveAs(recoveryBundlePath);
      recoveryBundle = JSON.parse(fs.readFileSync(recoveryBundlePath, "utf8"));
      assert.deepStrictEqual(Object.keys(recoveryBundle.components).sort(), [
        "experienceBridge", "experienceIndex", "intelligenceSignals",
        "lessonGovernance", "nativeBrowsing", "nativeStore",
        "scannerHistory", "vault"
      ].sort());
      const alignedKernel = recoveryBundle.components.experienceIndex;
      assert.ok(alignedKernel.events.length >=
        targetKernelBeforeRestore.export.events.length,
        "portable recovery package may extend but must not shorten the ALK chain");
      assert.ok(targetKernelBeforeRestore.export.events.every((event, index) =>
        alignedKernel.events[index] &&
        alignedKernel.events[index].id === event.id &&
        alignedKernel.events[index].hash === event.hash),
        "recovery package preserves the target's exact append-only ALK prefix");
      await recoveryTargetPage.evaluate(() => {
        localStorage.setItem("unrelated-private-target-key", "must-survive-restore");
        localStorage.setItem("apexvoidx-native-browsing-v2-lease",
          JSON.stringify({tabId:"target-tab",leaseOwnerInstanceId:"target-owner"}));
      });
      await recoveryTargetPage.locator("#owner-recovery-import")
        .setInputFiles(rawRecoveryPath);
      await recoveryTargetPage.waitForFunction(() =>
        (document.querySelector("#owner-recovery-status") || {}).textContent
          .includes("Raw preservation file validated"));
      assert.strictEqual(await recoveryTargetPage.locator(
        "#owner-recovery-commit").isDisabled(), true,
        "raw preservation-only file can never enable automatic restore");
      await recoveryTargetPage.locator("#owner-recovery-import")
        .setInputFiles(recoveryBundlePath);
      await recoveryTargetPage.waitForFunction(() =>
        (document.querySelector("#owner-recovery-status") || {}).textContent
          .includes("Package checksum and component preflight passed"));
      assert.match(await recoveryTargetPage.locator("#owner-recovery-preview").innerText(),
        /Experience Index events/);
      const kernelAlignment = await recoveryTargetPage.evaluate(source => {
        const api = window.ApexLearningKernel;
        if (!api || typeof api.createKernel !== "function")
          throw new Error("Learning Kernel API unavailable for pre-restore alignment diagnostics.");
        const target = api.createKernel({
          storage: localStorage, hode: window.ApexHODE
        }).exportState();
        return {
          sourceOk: !!source && Array.isArray(source.events),
          sourceLength: source && source.events && source.events.length,
          sourceHead: source && source.head,
          targetOk: !!target && target.ok === true,
          targetLength: target && target.export && target.export.events.length,
          targetHead: target && target.export && target.export.head,
          prefixMatches: !!(target && target.ok === true && source &&
            Array.isArray(source.events) &&
            target.export.events.every((event, index) =>
              source.events[index] &&
              event.id === source.events[index].id &&
              event.hash === source.events[index].hash))
        };
      }, recoveryBundle.components.experienceIndex);
      console.log("Owner Recovery Learning Kernel source/target alignment:",
        JSON.stringify(kernelAlignment));
      const safetyDownload = await Promise.all([
        recoveryTargetPage.waitForEvent("download"),
        recoveryTargetPage.locator("#owner-recovery-prepare").click()
      ]).then(result => result[0]);
      const safetyPath = path.join(responsiveArtifactDir,
        "apexvoidx-recovery-before-restore-smoke.json");
      await safetyDownload.saveAs(safetyPath);
      const safetyPackage = JSON.parse(fs.readFileSync(safetyPath, "utf8"));
      assert.strictEqual(safetyPackage.format, "apexvoidx-owner-recovery-package");
      const confirmation = recoveryTargetPage.locator("#owner-recovery-confirm");
      assert.strictEqual(await confirmation.isEnabled(), true);
      assert.strictEqual(await confirmation.isChecked(), false,
        "the confirmation control starts unchecked after safety download");
      await confirmation.check();
      assert.strictEqual(await recoveryTargetPage.locator(
        "#owner-recovery-commit").isEnabled(), true);
      await recoveryTargetPage.locator("#owner-recovery-commit").click();
      try {
        await recoveryTargetPage.waitForFunction(() =>
          (document.querySelector("#owner-recovery-status") || {}).textContent
            .includes("Recovery merge completed"), null, { timeout: 10000 });
      } catch (error) {
        const recoveryDiagnostic = await recoveryTargetPage.evaluate(() => ({
          status: (document.querySelector("#owner-recovery-status") || {}).textContent || "",
          commitDisabled: !!(document.querySelector("#owner-recovery-commit") || {}).disabled,
          reloadVisible: !!(document.querySelector("#owner-recovery-reload") &&
            !document.querySelector("#owner-recovery-reload").hidden),
          restored: !!(document.querySelector("#owner-recovery-restore") &&
            document.querySelector("#owner-recovery-restore").dataset.restored === "true")
        }));
        throw new Error("Owner Recovery browser acceptance failed: " +
          JSON.stringify(recoveryDiagnostic) + "; " + String(error && error.message || error));
      }
      const importedNative = await recoveryTargetPage.evaluate(() => {
        const state = JSON.parse(localStorage.getItem(
          "apexvoidx-native-browsing-v2") || "null");
        return state && {
          enabled:state.enabled,
          autoInitiate:state.autoInitiate,
          running:state.running,
          lease:state.lease,
          pendingIntent:state.pendingIntent
        };
      });
      assert.ok(importedNative, "Native Browsing state is present after portable restore");
      assert.strictEqual(importedNative.enabled, false);
      assert.strictEqual(importedNative.autoInitiate, false);
      assert.strictEqual(importedNative.running, false);
      assert.strictEqual(importedNative.lease, null);
      assert.strictEqual(importedNative.pendingIntent, null);
      const leaseAfterRestore = await recoveryTargetPage.evaluate(() =>
        localStorage.getItem("apexvoidx-native-browsing-v2-lease"));
      assert.strictEqual(leaseAfterRestore, null,
        "successful portable restore invalidates the target profile's separate lease");
      const unrelatedAfterRestore = await recoveryTargetPage.evaluate(() =>
        localStorage.getItem("unrelated-private-target-key"));
      assert.strictEqual(unrelatedAfterRestore, "must-survive-restore",
        "portable restore never touches unrelated browser storage");
      await Promise.all([
        recoverySourceContext.close(),
        recoveryTargetContext.close()
      ]);
      assert.deepStrictEqual(recoveryErrors, [],
        "portable recovery pages have no uncaught JavaScript errors");
    } catch (error) {
      await Promise.all([
        recoverySourceContext.close(),
        recoveryTargetContext.close()
      ]);
      throw error;
    }
    await verifyScannerHistoryImportFailure(browser, origin);
    await verifyNativeStoreDesignAPersistentProfile(chromium, origin);

    // Verify local operational capture remains usable without network.
    // This is done last because offline mode intentionally blocks navigation.
    const offlineGitHubRequests = [];
    emptyRecoveryPage.on("request", request => {
      if (request.url().startsWith("https://api.github.com/"))
        offlineGitHubRequests.push(request.url());
    });
    await context.setOffline(true);
    await emptyRecoveryPage.reload({ waitUntil: "networkidle" });
    /* The importer and development form live inside the optional Advanced
       disclosure. A page reload closes that disclosure by design, so reopen
       it before asserting visibility or attempting the owner-triggered call.
       The browser profile has already loaded these local assets earlier. */
    await openAdvancedModules(emptyRecoveryPage);
    await emptyRecoveryPage.waitForFunction(() =>
      !!document.querySelector("#github-actions-import") &&
      !!document.querySelector("#development-operation-form") &&
      document.querySelector("#github-actions-import").getClientRects().length > 0);
    await emptyRecoveryPage.locator("#github-actions-import").click();
    await emptyRecoveryPage.waitForFunction(() =>
      (document.querySelector("#github-actions-import-status") || {}).textContent
        .includes("GitHub import incomplete"));
    const offlineImportStatus = await emptyRecoveryPage.locator(
      "#github-actions-import-status").innerText();
    assert.match(offlineImportStatus, /GitHub import (?:incomplete|failed)/i,
      "public CI importer reports a network failure without crashing");
    assert.strictEqual(offlineGitHubRequests.length, 1,
      "the only offline GitHub request was caused by the explicit user click");

    await emptyRecoveryPage.locator("#development-task-type").selectOption("bug-scan");
    await emptyRecoveryPage.locator("#development-task-status").selectOption("near-failure");
    await emptyRecoveryPage.locator("#development-task-id").fill("offline-operations-demo-01");
    await emptyRecoveryPage.locator("#development-tests-passed").fill("1");
    await emptyRecoveryPage.locator("#development-tests-failed").fill("0");
    await emptyRecoveryPage.locator("#development-component").fill("offline-runtime");
    await emptyRecoveryPage.locator("#development-operation-form button[type='submit']").click();
    await emptyRecoveryPage.waitForFunction(() =>
      (document.querySelector("#development-operation-status") || {}).textContent
        .includes("committed to the local APEXVOIDX experience index"));
    const offlineCapture = await emptyRecoveryPage.evaluate(() => {
      const state = JSON.parse(localStorage.getItem("apexvoidx-learning-kernel-v2") || "null");
      return state && state.events.find(event =>
        event.id === "development-task:offline-operations-demo-01");
    });
    assert.ok(offlineCapture,
      "local operational observation commits to ALK with network disconnected");
    assert.strictEqual(offlineCapture.outcome, "near-failure");
    assert.strictEqual(offlineCapture.component, "offline-runtime");
    await emptyRecoveryPage.close();


    assert.deepStrictEqual(pageErrors, [], "no uncaught browser runtime errors");
    assert.deepStrictEqual(externalRequests, [],
      "smoke tests must not cause external data egress");
    console.log("Browser smoke passed: Scanner, explicit tokenless GitHub CI summary import + repeat deduplication, offline app-shell reopen + local operational capture, ALK persistence/reload, native lesson proposal/validation/approval/application, owner correction + reload, owner retraction + guidance exclusion, legacy CLR application, CLR-outage isolation, preservation-package repair, record-count warning, and confirmed Start empty.");
  } finally {
    if (browser) await browser.close();
    if (baselineServer) await new Promise(resolve => baselineServer.close(resolve));
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => {
  console.error(error && error.stack || error);
  process.exitCode = 1;
});
