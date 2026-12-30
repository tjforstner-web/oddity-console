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
  assert.match(css, /animation:design-blink 8\.6s/);
  assert.match(js, /objectPosition/);
  assert.match(js, /ResizeObserver/);
  assert.match(css, /\.design-orb\{[^}]*visibility:hidden/);
  assert.match(css, /\.design-eyelid\{[^}]*visibility:hidden/);
  assert.match(js, /revealWhenStable\(w,h\)/);
  assert.match(js, /eye\.el\.style\.visibility="visible"/);
  assert.match(js, /orb\.style\.visibility="visible"/);
});

test("reduced motion disables live background and blinking", () => {
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /\.design-eyelid\{transform:rotate\(var\(--tilt,0deg\)\) scaleY\(0\)\}/);
});

test("live 3D theme: recessed smaller hero, flowing DNA, live spheres", () => {
  // hero content pushed further behind + smaller for 3D depth
  assert.match(css, /\.design-hero\{[^}]*perspective:1100px/);
  assert.match(css, /\.design-main\{[^}]*scale\(\.875\)/);
  assert.match(css, /@keyframes design-depth-float/);
  assert.match(css, /\.design-wordmark\{[^}]*width:min\(468px,72vw\)/);
  assert.match(css, /\.design-h1\{[^}]*clamp\(31px,4\.3vw,44px\)/);
  // DNA strand visibly flows, code pulses
  assert.match(html, /design-dna-strands/);
  assert.match(css, /@keyframes design-dna-flow/);
  assert.match(css, /@keyframes design-dna-live/);
  assert.match(css, /stroke-dasharray:19 7/);
  // spheres: 7 cover-aligned orbs + foreground depth orbs, JS crop alignment
  assert.strictEqual((html.match(/class="design-orb orb-/g) || []).length, 7);
  assert.match(html, /design-fg-orbs/);
  assert.match(css, /@keyframes design-orb-live/);
  assert.match(css, /@keyframes design-fg-float/);
  assert.match(js, /querySelectorAll\("\.design-orb"\)/);
  assert.match(js, /data-x/);
});

test("reduced motion stills orbs, DNA flow and depth float", () => {
  const rm = css.slice(css.indexOf("prefers-reduced-motion:reduce"));
  for (const sel of [".design-orb", ".fg-orb", ".design-main", ".design-dna-strands polyline", ".design-dna-code"])
    assert.ok(rm.includes(sel), sel + " must be stilled under reduced motion");
  assert.match(rm, /animation:none!important/);
});

test("navigation: menus support keyboard access and reduced-motion scrolling", () => {
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.match(js, /ArrowDown/);
  assert.match(js, /ArrowUp/);
  assert.match(js, /Home/);
  assert.match(js, /End/);
  assert.match(js, /Escape/);
  assert.match(js, /hero-paused/);
});
