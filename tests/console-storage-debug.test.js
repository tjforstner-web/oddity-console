"use strict";
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { auditUnit } = require("../tools/storage-key-audit.js");
test("temporary scanner storage inventory diagnostic", () => {
  const source = fs.readFileSync(path.join(__dirname, "../site/assets/console.js"), "utf8");
  const inv = auditUnit(source);
  console.log("SCANNER_STORAGE_DEBUG " + JSON.stringify({
    surface: inv.surface,
    keys: [...inv.keys].map(([key, entry]) => ({ key, count: entry.count, types: [...entry.types] })),
    dynamic: [...inv.dynamic.entries()],
    keyRefs: inv.keyRefs,
    patternRefs: inv.patternRefs,
    enumeration: inv.enumeration,
    helperCalls: inv.helperCalls
  }));
});
