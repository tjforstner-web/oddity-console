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
