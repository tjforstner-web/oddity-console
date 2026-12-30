"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const detector = require("../scripts/check-release-gate.js");

function fixture(branch, extraRules) {
  return {
    id: branch === "main" ? 1 : 2,
    target: "branch",
    enforcement: "active",
    conditions: { ref_name: { include: ["refs/heads/" + branch], exclude: [] } },
    rules: [
      { type: "pull_request", parameters: {
        required_approving_review_count: 1,
        required_review_thread_resolution: true
      }},
      { type: "required_status_checks", parameters: {
        required_status_checks: detector.REQUIRED_CHECKS.map(context => ({ context }))
      }},
      { type: "non_fast_forward" },
      { type: "deletion" },
      ...(extraRules || [])
    ],
    bypass_actors: []
  };
}

test("AVX-03/WP-01: detector accepts only active rulesets covering the exact protected branch", () => {
  const ruleset = fixture("main");
  assert.equal(detector.branchIsCovered(ruleset, "main"), true);
  assert.equal(detector.branchIsCovered(ruleset, "gh-pages"), false);
  assert.equal(detector.branchIsCovered({ ...ruleset, enforcement: "evaluate" }, "main"), false);
});

test("AVX-03/WP-01: complete required ruleset passes for a branch", () => {
  const ruleset = fixture("main");
  const result = detector.inspectRulesets("main", [ruleset], { "1": ruleset });
  assert.equal(result.pass, true);
  assert.deepEqual(result.failures, []);
});

test("AVX-03/WP-01: missing ruleset or any required protection fails closed", () => {
  assert.equal(detector.inspectRulesets("main", [], {}).pass, false);
  const ruleset = fixture("main");
  ruleset.rules = ruleset.rules.filter(r => r.type !== "non_fast_forward");
  const result = detector.inspectRulesets("main", [ruleset], { "1": ruleset });
  assert.equal(result.pass, false);
  assert.ok(result.failures.some(x => x.includes("force-push prevention")));
});

test("AVX-03/WP-01: fewer than one approval or unresolved conversations fail", () => {
  const ruleset = fixture("main");
  ruleset.rules[0].parameters.required_approving_review_count = 0;
  ruleset.rules[0].parameters.required_review_thread_resolution = false;
  const result = detector.inspectRulesets("main", [ruleset], { "1": ruleset });
  assert.ok(result.failures.some(x => x.includes("approving review")));
  assert.ok(result.failures.some(x => x.includes("conversation resolution")));
});

test("AVX-03/WP-01: missing any baseline CI context fails", () => {
  const ruleset = fixture("main");
  ruleset.rules[1].parameters.required_status_checks.pop();
  const result = detector.inspectRulesets("main", [ruleset], { "1": ruleset });
  assert.equal(result.pass, false);
  assert.ok(result.failures.some(x => x.includes("browser-smoke")));
});

test("AVX-03/WP-01: visible bypass actors fail; hidden bypass metadata is explicitly warned", () => {
  const ruleset = fixture("main");
  ruleset.bypass_actors = [{ actor_type: "RepositoryRole", bypass_mode: "always" }];
  assert.ok(detector.inspectRulesets("main", [ruleset], { "1": ruleset }).failures
    .some(x => x.includes("bypass actors")));
  delete ruleset.bypass_actors;
  const result = detector.inspectRulesets("main", [ruleset], { "1": ruleset });
  assert.equal(result.pass, true);
  assert.ok(result.warnings.some(x => x.includes("not exposed")));
});
