"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const site = path.join(__dirname, "..", "site");
const html = fs.readFileSync(path.join(site, "index.html"), "utf8");
const css = fs.readFileSync(path.join(site, "assets/merged-preview.css"), "utf8");
const js = fs.readFileSync(path.join(site, "assets/merged-preview.js"), "utf8");

test("live hero preserves exact cover and wordmark assets", () => {
  const hash = (name) => crypto.createHash("sha256")
    .update(fs.readFileSync(path.join(site, name))).digest("hex");
  assert.strictEqual(hash("cover-gem.jpg"),
    "2f7e26aa9b32399cbf32cf0fab3ad5ec634b3e11fd8e3af70856f2ca745fc89e");
  assert.strictEqual(hash("word-only.png"),
    "5b40e321387dd85babbc659df40f4a0c88b92e2ba5b6d728c0250c850712eab1");
  assert.match(html, /class="design-cover" src="cover-gem\.jpg"/);
  assert.match(html, /class="design-wordmark" src="word-only\.png"/);
});

test("live background and casual blink are transform/opacity only", () => {
  assert.match(html, /design-cover-stage/);
  assert.match(html, /design-eyelid-left/);
  assert.match(html, /design-eyelid-right/);
  assert.match(css, /@keyframes design-cover-drift/);
  assert.match(css, /@keyframes design-live-glow/);
  assert.match(css, /@keyframes design-blink/);
  assert.match(css, /animation:design-blink 12\.8s/);
  assert.match(js, /objectPosition/);
  assert.match(js, /ResizeObserver/);
});

test("reduced motion disables live background and blinking", () => {
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /\.design-eyelid\{transform:rotate\(var\(--tilt,0deg\)\) scaleY\(0\)\}/);
});
