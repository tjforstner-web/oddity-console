"use strict";

const REQUIRED_CHECKS = [
  "Node.js 22 regression suite",
  "Node.js 24 regression suite",
  "Node.js 26 regression suite",
  "aci-hash",
  "browser-smoke",
  "Release gate protection detector / verify"
];
const BRANCHES = ["main", "gh-pages"];
const API = "https://api.github.com";
const API_VERSION = "2026-03-10";

function branchIsCovered(ruleset, branch) {
  if (!ruleset || ruleset.target !== "branch" ||
      !["active", "enabled"].includes(ruleset.enforcement)) return false;
  const include = ruleset.conditions && ruleset.conditions.ref_name &&
    ruleset.conditions.ref_name.include;
  if (!Array.isArray(include)) return false;
  return include.includes("refs/heads/" + branch) ||
    (branch === "main" && include.includes("~DEFAULT_BRANCH"));
}

function inspectRulesets(branch, rulesets, detailsById) {
  const failures = [];
  const warnings = [];
  const applicable = (rulesets || []).filter(r => branchIsCovered(r, branch))
    .map(r => detailsById[String(r.id)]).filter(Boolean);
  if (!applicable.length) {
    failures.push("no active branch ruleset targets " + branch);
    return { branch, pass: false, failures, warnings, rulesetIds: [] };
  }
  const rules = applicable.flatMap(r => Array.isArray(r.rules) ? r.rules : []);
  const types = new Set(rules.map(r => r.type));
  const pr = rules.find(r => r.type === "pull_request");
  const prParams = pr && pr.parameters || {};
  if (!pr) failures.push("pull_request rule missing for " + branch);
  else {
    if (!(Number(prParams.required_approving_review_count) >= 1))
      failures.push("at least one approving review is not required for " + branch);
    if (prParams.required_review_thread_resolution !== true)
      failures.push("conversation resolution is not required for " + branch);
  }
  if (!types.has("non_fast_forward"))
    failures.push("force-push prevention rule missing for " + branch);
  if (!types.has("deletion"))
    failures.push("deletion prevention rule missing for " + branch);

  const statusRule = rules.find(r => r.type === "required_status_checks");
  const contexts = statusRule && statusRule.parameters &&
    Array.isArray(statusRule.parameters.required_status_checks)
      ? statusRule.parameters.required_status_checks.map(x => x.context) : [];
  for (const context of REQUIRED_CHECKS) {
    if (!contexts.includes(context))
      failures.push("required status check missing for " + branch + ": " + context);
  }
  if (!statusRule) failures.push("required_status_checks rule missing for " + branch);

  for (const r of applicable) {
    if (Array.isArray(r.bypass_actors) && r.bypass_actors.length)
      failures.push("ruleset " + r.id + " has bypass actors; no-bypass policy required");
    else if (!Array.isArray(r.bypass_actors))
      warnings.push("ruleset " + r.id + " bypass_actors are not exposed by the public API; owner evidence is required");
  }
  return {
    branch, pass: failures.length === 0, failures, warnings,
    rulesetIds: applicable.map(r => r.id), requiredChecks: contexts
  };
}

async function apiGet(path) {
  const response = await fetch(API + path, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": API_VERSION
    }
  });
  if (!response.ok)
    throw new Error("GitHub API " + response.status + " for " + path);
  return response.json();
}

async function getAllRulesets(repository) {
  const all = [];
  for (let page = 1; page <= 10; page++) {
    const items = await apiGet("/repos/" + repository +
      "/rulesets?per_page=100&includes_parents=true&targets=branch&page=" + page);
    if (!Array.isArray(items)) throw new Error("rulesets API returned a non-array response");
    all.push(...items);
    if (items.length < 100) return all;
  }
  throw new Error("rulesets pagination exceeded the safety limit");
}

async function run() {
  const repository = process.env.GITHUB_REPOSITORY || "tjforstner-web/oddity-console";
  const rulesets = await getAllRulesets(repository);
  const details = {};
  for (const ruleset of rulesets) {
    if (ruleset && ruleset.id != null &&
        ["active", "enabled"].includes(ruleset.enforcement) &&
        ruleset.target === "branch") {
      details[String(ruleset.id)] = await apiGet(
        "/repos/" + repository + "/rulesets/" + ruleset.id +
        "?includes_parents=true"
      );
    }
  }
  const results = BRANCHES.map(branch =>
    inspectRulesets(branch, rulesets, details));
  console.log(JSON.stringify({
    detector: "release-gate-protection",
    apiVersion: API_VERSION,
    repository,
    results
  }, null, 2));
  const failed = results.filter(x => !x.pass);
  if (failed.length) {
    console.error("Release gate detector failed closed: " +
      failed.map(x => x.branch + ": " + x.failures.join("; ")).join(" | "));
    process.exitCode = 1;
  } else {
    console.log("Required branch rulesets and status checks are active for main and gh-pages.");
    console.log("Manual evidence is still required for hidden bypass actors and Netlify deploy-context restrictions.");
  }
}

if (require.main === module) {
  run().catch(error => {
    console.error("Release gate detector could not verify enforcement; failing closed:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { REQUIRED_CHECKS, branchIsCovered, inspectRulesets };
