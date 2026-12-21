/* Regression (2026-12-21): assets/styles-Cj09lGWE.css referenced
   url(/oddity-console/oddity-console/media/gold-mask.svg) — double project
   prefix, 404 in production, breaking the .mark-sheen mask on the 7 SSR
   directory pages. Every local CSS url() must resolve to a real file. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

test("CSS url() local references resolve to existing files", () => {
  const siteDir = path.join(__dirname, "..", "site");
  const cssFiles = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(dir, e.name));
      else if (e.name.endsWith(".css")) cssFiles.push(path.join(dir, e.name));
    }
  })(siteDir);
  assert.ok(cssFiles.length > 0);
  for (const file of cssFiles) {
    const css = fs.readFileSync(file, "utf8");
    for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
      const url = m[1].trim();
      if (/^(data:|https?:|\/\/|#)/.test(url)) continue;
      const clean = url.split(/[?#]/)[0];
      const target = clean.startsWith("/oddity-console/")
        ? path.join(siteDir, clean.slice("/oddity-console/".length))
        : path.resolve(path.dirname(file), clean);
      assert.ok(fs.existsSync(target),
        `${path.relative(siteDir, file)}: url(${url}) -> missing ${path.relative(siteDir, target)}`);
    }
  }
});
