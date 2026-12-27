"use strict";
/* A32: headless browser desktop+phone check of the A31 human-audit panel.
   Defect found 2026-12-27: #human-audit-record (and clear button/output)
   sat OUTSIDE the .signal-form grid, so the record textarea rendered at
   default width (181px of a 1120px panel desktop, 170px of 358px phone)
   with 13.3px phone font while every other panel field is full-width /
   16px on phone. Pin record+clear+output inside .signal-form so the
   existing .signal-form textarea and phone font rules apply. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");

test("human-audit record/clear/output inside .signal-form (A32 browser defect)", () => {
  const html = fs.readFileSync(path.join(root,
    "site/intelligence/index.html"), "utf8");
  const start = html.indexOf("Human audit labelling packet");
  const end = html.indexOf('id="method-title"');
  assert.ok(start >= 0 && end > start, "panel section found");
  const panel = html.slice(start, end);
  assert.strictEqual((panel.match(/class="signal-form"/g) || []).length, 1,
    "exactly one signal-form in panel");
  const formOpen = panel.indexOf('class="signal-form"');
  const formClose = panel.lastIndexOf("</div>");
  assert.ok(formOpen >= 0 && formClose > formOpen, "signal-form closes");
  for (const id of ["human-audit-cases", "human-audit-export-button",
      "human-audit-packet", "human-audit-coordinator",
      "human-audit-import-button", "human-audit-record",
      "human-audit-clear-button", "human-audit-output"]) {
    const at = panel.indexOf('id="' + id + '"');
    assert.ok(at > formOpen && at < formClose,
      id + " inside .signal-form (full-width + phone font rules apply)");
  }
  // No stray closing div between import button and record field.
  const between = panel.slice(panel.indexOf('id="human-audit-import-button"'),
    panel.indexOf('id="human-audit-record"'));
  assert.doesNotMatch(between, /<\/div>/);
  // The CSS rules this relies on must still exist.
  const css = fs.readFileSync(path.join(root,
    "site/assets/intelligence.css"), "utf8");
  assert.match(css, /\.signal-form input, \.signal-form textarea/);
  assert.match(css, /@media\(max-width:680px\)\{\.signal-form input,\.signal-form textarea/);
});
