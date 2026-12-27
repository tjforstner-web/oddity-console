"use strict";
/* A35 browser + accessibility check (headless Chromium, desktop
   1440x900 + phone 390x844, home + intelligence): skip link first
   Tab with visible outline, one h1, ordered headings, all visible
   fields labelled / buttons+links named / img alt, contrast samples
   WCAG AA, dropdown ArrowDown/Escape, three-role writer save/clear
   click flow, no overflow, zero JS errors — 66/66 after fix.
   Defect found: on phone, one Escape closed BOTH the open dropdown
   and the mobile nav, and focus landed on the menu button instead
   of returning to the dropdown toggle (two Escape handlers). Fix:
   layered Escape in console.js — dropdown first, nav second.
   Evidence: workspace oddity-intelligence/
   browser-accessibility-2026-12-27 (run.mjs, results.json, shots).
   Physical devices / screen reader still untested (A8). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

test("A35 layered Escape: dropdown closes before mobile nav steals focus", () => {
  const js = read("site/assets/console.js");
  const guardAt = js.indexOf('if (document.querySelector(".dd.open")) return;');
  const handler = js.slice(Math.max(0, guardAt - 600));
  const ddGuard = handler.indexOf('document.querySelector(".dd.open")');
  const navClose = handler.indexOf('elements.nav.classList.contains("is-open")');
  assert.ok(ddGuard >= 0, "dropdown-open guard present in Escape handler");
  assert.ok(navClose > ddGuard,
    "guard runs before mobile-nav close, so first Escape is dropdown-only");
  assert.match(handler, /if \(document\.querySelector\("\.dd\.open"\)\) return;/);
});

test("A35 three-role writer controls labelled with live output", () => {
  const html = read("site/intelligence/index.html");
  assert.match(html, /<label for="evaluation-pipeline-spec">/);
  assert.match(html, /id="evaluation-pipeline-confirm"/);
  assert.match(html, /id="evaluation-pipeline-output" role="status" aria-live="polite"/);
});
