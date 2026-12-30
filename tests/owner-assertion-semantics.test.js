"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = relative => fs.readFileSync(path.join(__dirname, "..", relative), "utf8");

test("AVX-07/G-04: owner controls disclose local assertion rather than authentication", () => {
  const html = read("site/intelligence/index.html");
  const ui = read("site/assets/intelligence.js");
  const governance = read("site/assets/learning-governance.js");

  assert.match(html, /Owner assertion \(local, not authenticated\)/);
  assert.match(html, /does not authenticate identity/i);
  assert.match(ui, /Owner assertion not recorded \(local, not authenticated\)/);
  assert.match(ui, /This is not authenticated identity/);
  assert.match(governance, /not authentication or a trusted authorization boundary/);
  assert.match(governance, /historical ownerConfirmed payload key is retained for compatibility/);
  assert.match(governance, /local owner assertion \(not authenticated\)/i);
});

test("AVX-07/G-04: no new authenticated-owner claim is introduced", () => {
  const html = read("site/intelligence/index.html");
  const ui = read("site/assets/intelligence.js");
  assert.doesNotMatch(html, /authenticated owner identity|owner identity verified/i);
  assert.doesNotMatch(ui, /authenticated owner identity|owner identity verified/i);
});


test("AVX-07/G-04: recovery and destructive controls identify local assertions, not authentication", () => {
  const html = read("site/intelligence/index.html");
  const recovery = read("site/assets/recovery-package.js");
  const nativeStore = read("site/assets/native-store.js");
  const nativeStoreUi = read("site/assets/native-store-ui.js");
  const stewardship = read("site/assets/stewardship.js");
  const stewardshipUi = read("site/assets/stewardship-ui.js");

  assert.match(html, /local owner assertion.*not authentication/i);
  assert.match(html, /This checkbox does not authenticate identity/i);
  assert.match(html, /Confirm local owner assertion: recovery copy saved/);
  assert.match(recovery, /backwards-compatible local workflow assertion/);
  assert.match(recovery, /not authenticated identity/);
  assert.match(nativeStore, /explicit local owner assertion is required \(not authenticated\)/);
  assert.match(nativeStoreUi, /This checkbox\/dialog is a local owner assertion, not authenticated identity/);
  assert.match(stewardship, /local owner assertion \(not authenticated identity\)/);
  assert.match(stewardshipUi, /local owner assertion \(not authenticated\)/);
});

test("AVX-07/G-04: local strategy and signal promotions do not imply authenticated approval", () => {
  const intelligence = read("site/assets/intelligence.js");
  const superstructure = read("site/assets/superstructure.js");
  const multiplication = read("site/assets/multiplication.js");
  const resilience = read("site/assets/resilience.js");

  assert.match(intelligence, /Promote locally \(owner assertion, not authenticated\)/);
  assert.match(intelligence, /Local owner assertion \(not authenticated\): promote/);
  assert.match(intelligence, /local owner assertion required \(not authenticated\)/);
  assert.match(superstructure, /local owner assertion required \(not authenticated; no auto-promotion\)/);
  assert.match(multiplication, /local owner assertion required \(not authenticated; no auto-promotion\)/);
  assert.match(resilience, /Local owner assertion recorded \(not authenticated\)/);
});
