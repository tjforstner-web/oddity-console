"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const siteRoot = path.join(__dirname, "..", "site");

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

test("repository static validation: every site JavaScript file parses", () => {
  const files = walk(siteRoot).filter(file => file.endsWith(".js"));
  assert.ok(files.length > 0, "site JavaScript files discovered");
  const failures = [];
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    const checked = spawnSync(process.execPath,
      ["--check", "--input-type=module"],
      { input: source, encoding: "utf8" });
    if (checked.status !== 0) {
      failures.push(path.relative(siteRoot, file) + ": " +
        String(checked.stderr || checked.error || "syntax check failed").trim());
    }
  }
  assert.deepStrictEqual(failures, [], failures.join("\n"));
});

test("repository static validation: every site JSON file parses", () => {
  const files = walk(siteRoot).filter(file => file.endsWith(".json"));
  assert.ok(files.length > 0, "site JSON files discovered");
  const failures = [];
  for (const file of files) {
    try {
      JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (error) {
      failures.push(path.relative(siteRoot, file) + ": " + error.message);
    }
  }
  assert.deepStrictEqual(failures, [], failures.join("\n"));
});
