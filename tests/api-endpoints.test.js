"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(
  path.join(__dirname, "..", "site", "assets", "native-browsing.js"),
  "utf8"
);

// Keep the live source registry aligned with the providers' documented APIs.
assert.ok(
  source.includes('url: "https://api.openalex.org/works?sort=publication_date:desc&per_page=10"'),
  "OpenAlex must use its documented per_page parameter"
);
assert.ok(
  source.includes('url: "https://api.crossref.org/v1/works?sort=published&order=desc&rows=10"'),
  "Crossref requests must explicitly select the supported v1 API"
);
assert.ok(
  !source.includes("per-page=10"),
  "Do not regress to the undocumented OpenAlex paging parameter"
);
assert.ok(
  source.includes('"https://api.openalex.org"') &&
  source.includes('"https://api.crossref.org"'),
  "Both source origins must remain explicitly allowlisted"
);

console.log("native browsing API endpoint contract PASS");
