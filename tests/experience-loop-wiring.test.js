"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");

function read(p) { return fs.readFileSync(path.join(root, p), "utf8"); }
function scriptIndex(html, src) { return html.indexOf('src="' + src + '"'); }

test("experience loop wiring: homepage loads resilience and bridge before Scanner", () => {
  const html = read("site/index.html");
  assert.ok(scriptIndex(html, "assets/hode.js") >= 0);
  assert.ok(scriptIndex(html, "assets/vault-event-store.js") >
    scriptIndex(html, "assets/hode.js"));
  assert.ok(scriptIndex(html, "assets/bayesian-evidence.js") >
    scriptIndex(html, "assets/vault-event-store.js"));
  assert.ok(scriptIndex(html, "assets/learning-kernel.js") >
    scriptIndex(html, "assets/hode.js"));
  assert.ok(scriptIndex(html, "assets/resilience.js") >= 0);
  assert.ok(scriptIndex(html, "assets/learning-kernel.js") >
    scriptIndex(html, "assets/resilience.js"));
  assert.ok(scriptIndex(html, "assets/learning-governance.js") >
    scriptIndex(html, "assets/learning-kernel.js"));
  assert.ok(scriptIndex(html, "assets/experience-bridge.js") >
    scriptIndex(html, "assets/learning-kernel.js"));
  assert.ok(scriptIndex(html, "assets/bayesian-evidence.js") >
    scriptIndex(html, "assets/scanner-evidence-capture.js"));
  assert.ok(scriptIndex(html, "assets/console.js") >
    scriptIndex(html, "assets/bayesian-evidence.js"));
  const scanner = read("site/assets/console.js");
  assert.match(scanner, /apexvoidx-scanner-operation-recorded/);
  assert.match(scanner, /historySaved:\s*true/);
  assert.match(scanner, /scannerExperienceBridge\.beginOperation/);
  assert.match(scanner, /scannerExperienceBridge\.prepareOperation/);
  assert.match(scanner, /aciRetrievedLessons/);
  assert.match(scanner, /mode !== "claim_check"/);
  assert.match(scanner, /APEXVOIDX native memory/);
  assert.match(scanner, /Validated operational guidance/);
  assert.match(scanner, /unvalidated operational lesson candidate/);
  assert.match(scanner, /Operational memory unavailable/);
  assert.match(scanner, /no CLR memory/);
  assert.match(scanner, /recordComponentFailure\("aci"/);
  assert.match(scanner, /recordComponentFailure\("hode"/);
  assert.match(scanner, /recordComponentFailure\("oddity-vault"/);
});

test("experience loop wiring: Intelligence loads verifier before bridge consumers", () => {
  const html = read("site/intelligence/index.html");
  assert.ok(scriptIndex(html, "../assets/hode.js") >= 0);
  assert.ok(scriptIndex(html, "../assets/vault-event-store.js") >
    scriptIndex(html, "../assets/hode.js"));
  assert.ok(scriptIndex(html, "../assets/bayesian-evidence.js") >
    scriptIndex(html, "../assets/vault-event-store.js"));
  assert.ok(scriptIndex(html, "../assets/learning-kernel.js") >
    scriptIndex(html, "../assets/hode.js"));
  assert.ok(scriptIndex(html, "../assets/resilience.js") >= 0);
  assert.ok(scriptIndex(html, "../assets/learning-kernel.js") >
    scriptIndex(html, "../assets/resilience.js"));
  assert.ok(scriptIndex(html, "../assets/learning-governance.js") >
    scriptIndex(html, "../assets/learning-kernel.js"));
  assert.ok(scriptIndex(html, "../assets/experience-bridge.js") >
    scriptIndex(html, "../assets/learning-kernel.js"));
  assert.ok(scriptIndex(html, "../assets/bayesian-evidence.js") >
    scriptIndex(html, "../assets/scanner-evidence-capture.js"));
  assert.ok(scriptIndex(html, "../assets/intelligence.js") >
    scriptIndex(html, "../assets/bayesian-evidence.js"));
  assert.ok(scriptIndex(html, "../assets/intelligence-module-loader.js") >
    scriptIndex(html, "../assets/intelligence.js"));
  const loader = read("site/assets/intelligence-module-loader.js");
  const advancedStart = loader.indexOf("advanced: [");
  const experimentalStart = loader.indexOf("experimental: [");
  const advanced = loader.slice(advancedStart, experimentalStart);
  const experimental = loader.slice(experimentalStart,
    loader.indexOf("var loaded", experimentalStart));
  assert.doesNotMatch(advanced, /native-browsing\.js/,
    "Experimental Native Browsing must not load with Advanced modules");
  assert.ok(advanced.includes('"github-ci-import.js"'));
  assert.ok(advanced.includes('"scanner-history-transfer.js"'));
  assert.ok(advanced.indexOf('"github-ci-import.js"') <
    advanced.indexOf('"recovery-package.js"'));
  assert.ok(experimental.includes('"native-browsing.js"'),
    "Native Browsing must load only after the Experimental disclosure opens");
  assert.ok(experimental.indexOf('"native-browsing.js"') <
    experimental.indexOf('"native-store-ui.js"'));
  assert.ok(experimental.includes('"native-store-ui.js"'));
  assert.ok(experimental.includes('"competitive-engine-ui.js"'));
  assert.doesNotMatch(html, /<script defer src="\.\.\/assets\/(native-browsing|github-ci-import|native-store-ui|recovery-package)\.js"/);
});

test("experience loop wiring: Intelligence uses the shared CLR persistence owner", () => {
  const intelligence = read("site/assets/intelligence.js");
  const bridge = read("site/assets/experience-bridge.js");
  assert.match(intelligence, /experienceBridge\.initializeSession\(\)/);
  assert.doesNotMatch(intelligence, /localStorage\.setItem\(KEY, JSON\.stringify\(exported\)\)/);
  assert.doesNotMatch(intelligence, /localStorage\.setItem\(PIN,/);
  assert.match(bridge, /function initializeSession\(\)/);
  assert.match(bridge, /function recoverPending\(\)/);
  assert.match(bridge, /function prepareOperation\(input\)/);
  assert.match(bridge, /function drainQueue\(notify\)/);
  assert.match(bridge, /function handleDevelopmentTask\(event\)/);
  assert.match(bridge, /apexvoidx-development-task-recorded/);
  assert.match(intelligence, /experienceBridge\.status\(\)/);
  assert.match(intelligence, /pending experience events/);
});

test("experience loop wiring: filed Vault claims are indexed only after the event journal commits", () => {
  const scanner = read("site/assets/console.js");
  const appendAt = scanner.indexOf('type: "claim-filed"');
  const captureAt = scanner.indexOf('title: "Vault claim record filed"', appendAt);
  const vaultCommitAt = scanner.indexOf('if (!commit.ok)', appendAt);
  assert.ok(appendAt >= 0 && vaultCommitAt > appendAt && captureAt > vaultCommitAt);
  const projection = scanner.slice(captureAt, scanner.indexOf("AVX-003", captureAt));
  assert.match(projection, /id: "vault-claim-filed:" \+ entry\.id/);
  assert.match(projection, /category: "investigation"/);
  assert.match(projection, /outcome: "neutral"/);
  assert.match(projection, /claimRecord\.sources\.length/);
  assert.match(projection, /claimRecord\.evidence\.length/);
  assert.doesNotMatch(projection, /claimRecord\.claim|sourceUrl|passage:|url:/);
});

test("experience loop wiring: Scanner and Native Store event payloads omit claim bodies", () => {
  const scanner = read("site/assets/console.js");
  const scanEvent = scanner.slice(
    scanner.indexOf('"apexvoidx-scanner-operation-recorded"'),
    scanner.indexOf('"apexvoidx-scanner-operation-recorded"') + 400
  );
  assert.doesNotMatch(scanEvent, /query:|summary:|sourceUrl|claim:/);
  const nativeStore = read("site/assets/native-store-ui.js");
  const storeEvent = nativeStore.slice(
    nativeStore.indexOf('"apexvoidx-native-store-recorded"'),
    nativeStore.indexOf('"apexvoidx-native-store-recorded"') + 350
  );
  assert.doesNotMatch(storeEvent, /claim:|evidence:/);
  assert.match(nativeStore, /apexvoidx-component-failure/);
  assert.match(nativeStore, /failureClass/);
});

test("experience loop wiring: APEXVOIDX Learning Kernel owns first-party event indexing", () => {
  const kernel = read("site/assets/learning-kernel.js");
  const bridge = read("site/assets/experience-bridge.js");
  const scanner = read("site/assets/console.js");
  const intelligence = read("site/assets/intelligence.js");
  assert.match(kernel, /owner: "APEXVOIDX"/);
  assert.match(kernel, /providerIndependent: true/);
  assert.match(kernel, /aiRequired: false/);
  assert.match(bridge, /learningKernel\.capture\(event\)/);
  assert.match(bridge, /learningKernel\.retrieve\(/);
  assert.match(scanner, /requireKernel: true/);
  assert.match(intelligence, /requireKernel: true/);
  assert.match(intelligence, /APEXVOIDX Learning Kernel:/);
});

test("experience loop wiring: kernel integrity depends on preloaded native HODE SHA-256", () => {
  const kernel = read("site/assets/learning-kernel.js");
  const bridge = read("site/assets/experience-bridge.js");
  const scanner = read("site/assets/console.js");
  const intelligence = read("site/assets/intelligence.js");
  assert.match(kernel, /alk-v2/);
  assert.match(kernel, /ApexHODE/);
  assert.match(kernel, /sha256Hex/);
  assert.match(kernel, /SHA-256/);
  assert.match(kernel, /fails closed/);
  assert.match(bridge, /hode: options\.hode \|\| \(root && root\.ApexHODE\)/);
  assert.match(scanner, /hode: window\.ApexHODE/);
  assert.match(intelligence, /hode: window\.ApexHODE/);
});

test("experience loop wiring: owner can export and restore the operational index separately", () => {
  const html = read("site/intelligence/index.html");
  const intelligence = read("site/assets/intelligence.js");
  assert.match(html, /id="learning-kernel-export"/);
  assert.match(html, /id="learning-kernel-import"/);
  assert.match(html, /Specialist records and their evidence remain in their own stores/);
  assert.match(intelligence, /function bindLearningKernelTransfer\(\)/);
  assert.match(intelligence, /createKernel\(\)\.exportState\(\)/);
  assert.match(intelligence, /createKernel\(\)\.importState\(payload\)/);
  assert.match(intelligence, /Backup exceeds the 5 MB safety limit/);
  assert.match(intelligence, /learning kernel transfer/);
});

test("experience loop wiring: persisted ACI and verified HODE records feed only redacted references into ALK", () => {
  const scanner = read("site/assets/console.js");
  const bridge = read("site/assets/experience-bridge.js");
  assert.match(scanner, /aciSpecialistRecord = aciStore\.captureInvestigation/);
  assert.match(scanner, /aciSpecialistRecord\.persisted === true/);
  assert.match(scanner, /apexvoidx-aci-investigation-recorded/);
  assert.match(scanner, /verifyDecisionRecord\(entry\.decision\)/);
  assert.match(scanner, /vaultPersisted && hodeTraceVerified/);
  assert.match(scanner, /apexvoidx-hode-decision-recorded/);
  assert.match(bridge, /function handleAciInvestigation\(event\)/);
  assert.match(bridge, /function handleHodeDecision\(event\)/);
  assert.match(bridge, /function verifyAciInvestigation\(/);
  assert.match(bridge, /function verifyAciOutcome\(/);
  assert.match(bridge, /function verifyStoredHodeDecision\(/);
  assert.match(bridge, /apexvoidx-aci-investigation-recorded/);
  assert.match(bridge, /apexvoidx-hode-decision-recorded/);
  assert.match(bridge, /traceVerified !== true/);
  assert.match(bridge, /oddity-intelligence-vault-v1/);
  assert.match(bridge, /aci\.createStore\(storage\)/);
});
 
test("experience loop wiring: ACI outcome corrections and retractions feed ALK as owner-labelled observations", () => {
  const learning = read("site/assets/learning.js");
  const bridge = read("site/assets/experience-bridge.js");
  assert.match(learning, /aciProjection = \{ state: "retracted"/);
  assert.match(learning, /aciProjection = \{/);
  assert.match(learning, /aciOutcome\.persisted === true/);
  assert.match(learning, /apexvoidx-aci-outcome-recorded/);
  assert.match(learning, /labelSource: "owner-entered-vault"/);
  assert.match(bridge, /function handleAciOutcome\(event\)/);
  assert.match(bridge, /label-source:owner-entered/);
  assert.match(bridge, /outcome: "neutral"/);
});
 
test("experience loop wiring: manual development and audit capture uses sanitized local metadata", () => {
  const html = read("site/intelligence/index.html");
  const intelligence = read("site/assets/intelligence.js");
  const bridge = read("site/assets/experience-bridge.js");
  assert.match(html, /id="development-operation-form"/);
  assert.match(html, /id="development-task-type"/);
  assert.match(html, /id="development-task-status"/);
  assert.match(html, /id="development-tests-passed"/);
  assert.match(html, /id="development-tests-failed"/);
  assert.match(html, /id="development-source-ref"/);
  assert.match(html, /id="development-applied-lesson-id"/);
  assert.match(html, /list="development-validated-lesson-list"/);
  assert.match(html, /id="development-validated-lesson-list"/);
  assert.match(html, /id="development-apply-validated-lesson"/);
  assert.match(html, /owner-reported operational feedback/);
  assert.match(html, /Do not enter source code, claim text, raw logs/);
  assert.match(intelligence, /development-validated-lesson-list/);
  assert.match(intelligence, /var native = lesson\.store === "apexvoidx-native"/);
  assert.match(intelligence, /lesson\.stage === "validated"/);
  assert.match(intelligence, /lesson\.stage === "approved"/);
  assert.match(intelligence, /applicationList\.appendChild\(item\)/);
  assert.match(intelligence, /function bindDevelopmentTaskCapture\(\)/);
  assert.match(intelligence, /experienceBridge\.handleDevelopmentTask/);
  assert.match(intelligence, /applyValidatedLesson:\s*!!/);
  assert.match(intelligence, /result\.lessonApplication/);
  assert.match(bridge, /recordValidatedLessonApplication/);
  assert.match(bridge, /only an existing validated\/approved CLR lesson/);
  assert.match(bridge, /different recorded application outcome/);
  assert.match(intelligence, /local-task-/);
  assert.match(bridge, /test counts must be whole numbers/);
  assert.match(bridge, /URLs and free text are refused/);
});


test("experience loop wiring: owner-reviewed lesson lifecycle is grounded in ALK and gated by CLR", () => {
  const html = read("site/intelligence/index.html");
  const intelligence = read("site/assets/intelligence.js");
  const bridge = read("site/assets/experience-bridge.js");
  const governance = read("site/assets/learning-governance.js");
  assert.match(html, /id="clr-lesson-proposal-form"/);
  assert.match(html, /id="clr-lesson-source-events"/);
  assert.match(html, /id="clr-lesson-validation-form"/);
  assert.match(html, /id="clr-lesson-validation-cases"/);
  assert.match(html, /id="clr-lesson-approval-form"/);
  assert.match(html, /id="clr-lesson-owner-confirmation"/);
  assert.match(html, /id="native-lesson-export"/);
  assert.match(html, /id="native-lesson-import"/);
  assert.match(html, /restore that index first, then import this file/);
  assert.match(intelligence, /function downloadGovernance/);
  assert.match(intelligence, /learningGovernance\.exportState\(\)/);
  assert.match(intelligence, /learningGovernance\.importState\(payload\)/);
  assert.match(html, /does not authenticate case provenance or prove real-world transfer/);
  assert.match(intelligence, /function bindOperationalLessonGovernance\(\)/);
  assert.match(intelligence, /experienceBridge\.lessonInventory\(\)/);
  assert.match(intelligence, /experienceBridge\.proposeOperationalLesson/);
  assert.match(intelligence, /experienceBridge\.validateOperationalLesson/);
  assert.match(intelligence, /experienceBridge\.approveOperationalLesson/);
  assert.match(bridge, /function lessonInventory\(\)/);
  assert.match(bridge, /learningGovernance\.propose/);
  assert.match(bridge, /learningGovernance\.validate/);
  assert.match(bridge, /learningGovernance\.approve/);
  assert.match(bridge, /ownerConfirmed: wantsApplication/);
  assert.match(governance, /function createGovernance/);
  assert.match(governance, /every source ID must resolve to a retained ALK failure\/near-failure observation/);
  assert.match(governance, /caseProvenance: "caller-supplied cases"/);
  assert.match(governance, /ownerConfirmed !== true/);
  assert.match(governance, /unknown APEXVOIDX lesson/);
});


test("experience loop wiring: owner lesson retraction and application corrections remain durable and visible", () => {
  const html = read("site/intelligence/index.html");
  const intelligence = read("site/assets/intelligence.js");
  const bridge = read("site/assets/experience-bridge.js");
  const governance = read("site/assets/learning-governance.js");
  assert.match(html, /id="clr-lesson-retraction-form"/);
  assert.match(html, /id="clr-lesson-retraction-id"/);
  assert.match(html, /id="clr-lesson-retraction-reason"/);
  assert.match(html, /id="clr-lesson-retraction-confirmation"/);
  assert.match(html, /id="clr-lesson-application-correction-form"/);
  assert.match(html, /id="clr-lesson-application-correction-id"/);
  assert.match(html, /id="clr-lesson-application-correction-outcome"/);
  assert.match(html, /id="clr-lesson-application-correction-reason"/);
  assert.match(intelligence, /experienceBridge\.retractOperationalLesson/);
  assert.match(intelligence, /experienceBridge\.correctOperationalApplication/);
  assert.match(intelligence, /lessonInventorySnapshot/);
  assert.match(bridge, /function retractOperationalLesson\(input\)/);
  assert.match(bridge, /function correctOperationalApplication\(input\)/);
  assert.match(governance, /function retract\(id, reason, ownerConfirmed\)/);
  assert.match(governance, /function correctApplication\(input\)/);
  assert.match(governance, /"owner-retracted"/);
  assert.match(governance, /"application-corrected"/);
  assert.match(governance, /lesson\.stage !== "approved"/);
  assert.match(governance, /caseProvenance: "caller-supplied cases"/);
});


test("experience loop wiring: owner-clicked public GitHub Actions results enter local ALK only", () => {
  const html = read("site/intelligence/index.html");
  const intelligence = read("site/assets/intelligence.js");
  const importer = read("site/assets/github-ci-import.js");
  const bridge = read("site/assets/experience-bridge.js");
  assert.match(html, /https:\/\/api\.github\.com/);
  assert.match(html, /id="github-actions-import"/);
  assert.match(html, /id="github-actions-import-status"/);
  const loader = read("site/assets/intelligence-module-loader.js");
  const advancedStart = loader.indexOf("advanced: [");
  const experimentalStart = loader.indexOf("experimental: [");
  const advanced = loader.slice(advancedStart, experimentalStart);
  assert.ok(scriptIndex(html, "../assets/intelligence.js") >
    scriptIndex(html, "../assets/experience-bridge.js"));
  assert.ok(scriptIndex(html, "../assets/intelligence-module-loader.js") >
    scriptIndex(html, "../assets/intelligence.js"));
  assert.ok(advanced.includes('"github-ci-import.js"'),
    "public GitHub importer belongs to Advanced and is not eager-loaded");
  assert.ok(advanced.indexOf('"github-ci-import.js"') <
    advanced.indexOf('"recovery-package.js"'),
    "Advanced importer is available before the owner recovery module is loaded");
  assert.match(html, /Nothing is fetched automatically/);
  assert.match(intelligence, /function bindPublicGitHubActionsImport\(\)/);
  assert.match(intelligence, /experienceBridge\.capture\(operationalEvent\)/);
  assert.match(intelligence, /bindPublicGitHubActionsImport/);
  assert.match(importer, /credentials: "omit"/);
  assert.match(importer, /method: "GET"/);
  assert.match(importer, /status !== "completed"/);
  assert.match(importer, /run\.repository\.full_name !== REPOSITORY/);
  assert.match(importer, /github-actions-run:/);
  assert.match(importer, /run\.run_attempt/);
  assert.match(importer, /:attempt:/);
  assert.doesNotMatch(importer, /Authorization/);
  assert.doesNotMatch(importer, /logs_url|pull_requests|comments_url/);
  assert.match(bridge, /function capture\(event\)/);
});
