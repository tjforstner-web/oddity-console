"use strict";
/* A59: static pins for the properties the headless-browser run of the
   A57 due-queue panel verifies live (desktop 1440x900 + phone
   390x844, evidence in oddity-intelligence/browser-duequeue-a59/).
   These guards catch the regressions a browser run would surface:
   phone horizontal overflow from the long-line <pre> output, a
   refresh button that could submit/reload, and missing live-region
   semantics. They do not replace the browser run. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root,
  "site/intelligence/index.html"), "utf8");
const css = fs.readFileSync(path.join(root,
  "site/assets/intelligence.css"), "utf8");

test("A59 due-queue output wraps inside panel (no phone overflow)", () => {
  // The A27 global pre rule is what keeps the panel's long count /
  // caveat lines inside a 390px viewport; pin it and its guards.
  const rule = css.match(/(^|\n)pre\{([^}]*)\}/);
  assert.ok(rule, "global pre rule present in intelligence.css");
  for (const decl of ["white-space:pre-wrap", "overflow-wrap:anywhere",
      "overflow-x:auto", "max-width:100%", "box-sizing:border-box"]) {
    assert.ok(rule[2].includes(decl), "pre rule keeps " + decl);
  }
});

test("A59 panel semantics: live-region output, non-submit refresh, order", () => {
  const heading = html.indexOf("Resolution due queue");
  const output = html.indexOf('id="resolution-due-queue-output"');
  const refresh = html.indexOf('id="resolution-due-queue-refresh"');
  assert.ok(heading >= 0 && output > heading && refresh > output,
    "heading, output, refresh in order");
  const preTag = html.slice(html.lastIndexOf("<pre", output),
    html.indexOf(">", output));
  assert.match(preTag, /role="status"/);
  assert.match(preTag, /aria-live="polite"/);
  const btnTag = html.slice(html.lastIndexOf("<button", refresh),
    html.indexOf(">", refresh));
  assert.match(btnTag, /type="button"/,
    "refresh never submits/reloads the page");
  assert.match(html.slice(refresh, refresh + 120),
    /Refresh due queue \(read-only\)/);
});

test("A59 due-queue module + UI both precached for offline shell", () => {
  const sw = fs.readFileSync(path.join(root, "site/sw.js"), "utf8");
  assert.match(sw, /"assets\/resolution-due-queue\.js",/);
  assert.match(sw, /"assets\/resolution-due-queue-ui\.js",/);
});
