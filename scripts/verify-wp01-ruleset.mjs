import { strict as assert } from "node:assert";

const owner = process.env.GITHUB_REPOSITORY_OWNER;
const repo = process.env.GITHUB_REPOSITORY?.split("/")[1];
const token = process.env.GITHUB_TOKEN;
const api = process.env.GITHUB_API_URL || "https://api.github.com";

if (!owner || !repo || !token) {
  console.error("WP-01 FAIL-CLOSED: missing repository context or GITHUB_TOKEN.");
  process.exit(1);
}

const expectedRefs = new Set(["refs/heads/main", "refs/heads/gh-pages"]);
const expectedChecks = new Set([
  "Node.js 22 regression suite",
  "Node.js 24 regression suite",
  "Node.js 26 regression suite",
  "aci-hash",
  "browser-smoke"
]);

function fail(message) {
  console.error(`WP-01 FAIL-CLOSED: ${message}`);
  process.exit(1);
}

async function get(path) {
  const response = await fetch(`${api}/repos/${owner}/${repo}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    }
  });
  const body = await response.text();
  if (!response.ok) {
    fail(`GitHub API ${response.status} for ${path}; administration:read may be missing. Body: ${body.slice(0, 1000)}`);
  }
  try { return JSON.parse(body); }
  catch { fail(`non-JSON response for ${path}`); }
}

const rulesets = await get("/rulesets?per_page=100");
if (!Array.isArray(rulesets)) fail("rulesets collection is not an array.");
const candidates = rulesets.filter(r => r.name === "APEXVOIDX V1 — main and gh-pages protection");
if (candidates.length !== 1) fail(`expected exactly one named ruleset; found ${candidates.length}`);

const ruleset = await get(`/rulesets/${candidates[0].id}`);
if (ruleset.enforcement !== "active") fail("ruleset enforcement is not active.");
if (ruleset.target !== "branch") fail("ruleset target is not branch.");
const include = new Set(ruleset.conditions?.ref_name?.include || []);
for (const ref of expectedRefs) if (!include.has(ref)) fail(`missing target ${ref}`);
if ((ruleset.bypass_actors || []).length !== 0) fail("bypass_actors is non-empty; administrator bypass is prohibited.");

const rules = ruleset.rules || [];
const has = type => rules.find(r => r.type === type);
if (!has("deletion")) fail("deletion blocking rule is missing.");
if (!has("non_fast_forward")) fail("force-push/non-fast-forward blocking rule is missing.");
const checksRule = has("required_status_checks");
if (!checksRule) fail("required_status_checks rule is missing.");
const actualChecks = new Set((checksRule.parameters?.required_status_checks || []).map(x => x.context));
for (const check of expectedChecks) if (!actualChecks.has(check)) fail(`required check missing: ${check}`);

const pr = has("pull_request");
if (!pr) fail("pull_request rule is missing.");
const p = pr.parameters || {};
if (p.required_approving_review_count < 1) fail("at least one approval is not required.");
if (p.dismiss_stale_reviews_on_push !== true) fail("stale approvals are not dismissed.");
if (p.required_review_thread_resolution !== true) fail("conversation resolution is not required.");

console.log(JSON.stringify({
  status: "PASS",
  ruleset_id: ruleset.id,
  name: ruleset.name,
  enforcement: ruleset.enforcement,
  targets: [...expectedRefs],
  required_checks: [...actualChecks],
  bypass_actors: ruleset.bypass_actors,
  checks: {
    one_approval: p.required_approving_review_count >= 1,
    stale_approval_dismissal: p.dismiss_stale_reviews_on_push === true,
    conversation_resolution: p.required_review_thread_resolution === true,
    deletion_blocked: Boolean(has("deletion")),
    force_push_blocked: Boolean(has("non_fast_forward"))
  }
}, null, 2));
