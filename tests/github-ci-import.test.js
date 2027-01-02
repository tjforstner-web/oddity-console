"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const importerApi = require("../site/assets/github-ci-import.js");

function run(overrides) {
  return Object.assign({
    id: 123456789,
    run_attempt: 1,
    name: "Node.js 24 regression suite",
    head_branch: "feature/demo-import",
    head_sha: "a".repeat(40),
    event: "pull_request",
    status: "completed",
    conclusion: "failure",
    created_at: "2026-12-29T08:00:00Z",
    repository: {full_name: importerApi.REPOSITORY},
    logs_url: "https://private.example.invalid/raw-logs",
    pull_requests: [{number: 999, title: "private pull request title"}]
  }, overrides || {});
}

function response(payload, status) {
  return {
    ok: status === undefined || status === 200,
    status: status === undefined ? 200 : status,
    json: async () => payload
  };
}

test("GitHub Actions import is an explicit credential-free GET of public run summaries", async () => {
  const calls = [];
  const events = [];
  const importer = importerApi.createImporter({
    fetch: async (url, options) => {
      calls.push({url, options});
      return response({workflow_runs: [run()]});
    },
    capture: event => {
      events.push(event);
      return {ok: true, status: "committed"};
    }
  });
  const result = await importer.importRecent();
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.scanned, 1);
  assert.strictEqual(result.accepted, 1);
  assert.strictEqual(result.committed, 1);
  assert.strictEqual(result.queued, 0);
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].url, importerApi.ENDPOINT);
  assert.strictEqual(calls[0].options.method, "GET");
  assert.strictEqual(calls[0].options.credentials, "omit");
  assert.strictEqual(calls[0].options.cache, "no-store");
  assert.strictEqual(calls[0].options.redirect, "error");
  assert.strictEqual(calls[0].options.headers.Authorization, undefined);
  assert.strictEqual(calls[0].options.headers["X-GitHub-Api-Version"], undefined);
  assert.strictEqual(events.length, 1);
  assert.strictEqual(events[0].id, "github-actions-run:123456789:attempt:1");
  assert.strictEqual(events[0].component, "github-actions");
  assert.strictEqual(events[0].category, "development");
  assert.strictEqual(events[0].outcome, "failure");
  assert.strictEqual(events[0].relatedId, "a".repeat(40));
  assert.deepStrictEqual(Object.keys(events[0]).sort(), [
    "category", "component", "detail", "id", "outcome",
    "relatedId", "tags", "title"
  ]);
  assert.ok(!events[0].detail.includes("private.example.invalid"));
  assert.ok(!events[0].detail.includes("private pull request title"));
  assert.ok(!events[0].detail.includes("Bearer"));
});

test("importer accepts only completed runs from the pinned repository with valid SHAs", async () => {
  const events = [];
  const importer = importerApi.createImporter({
    fetch: async () => response({workflow_runs: [
      run({id: 1, conclusion: "success"}),
      run({id: 2, conclusion: "cancelled"}),
      run({id: 3, status: "in_progress"}),
      run({id: 4, repository: {full_name: "somebody-else/fork"}}),
      run({id: 5, head_sha: "not-a-sha"}),
      run({id: 6, conclusion: "timed_out"}),
      run({id: 7, created_at: "2026-12-29T08:00:00Z" + "x".repeat(50)}),
      run({id: 8, run_attempt: 0})
    ]}),
    capture: event => {
      events.push(event);
      return {ok: true, status: "queued"};
    }
  });
  const result = await importer.importRecent();
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.scanned, 8);
  assert.strictEqual(result.accepted, 3);
  assert.strictEqual(result.queued, 3);
  assert.strictEqual(result.skipped, 5);
  assert.strictEqual(result.failed, 0);
  assert.deepStrictEqual(events.map(e => e.id), [
    "github-actions-run:1:attempt:1", "github-actions-run:2:attempt:1", "github-actions-run:6:attempt:1"
  ]);
  assert.deepStrictEqual(events.map(e => e.outcome),
    ["success", "neutral", "failure"]);
});

test("repeated imports retain stable run IDs and cannot create duplicate kernel identities", async () => {
  const state = new Map();
  const importer = importerApi.createImporter({
    fetch: async () => response({workflow_runs: [run({id: 77})]}),
    capture: event => {
      if (state.has(event.id)) {
        assert.deepStrictEqual(state.get(event.id), event);
        return {ok: true, duplicate: true, status: "committed"};
      }
      state.set(event.id, event);
      return {ok: true, duplicate: false, status: "committed"};
    }
  });
  const first = await importer.importRecent();
  const second = await importer.importRecent();
  assert.strictEqual(first.accepted, 1);
  assert.strictEqual(second.accepted, 1);
  assert.strictEqual(state.size, 1);
});

test("importer distinguishes public API rate limiting without attempting a write", async () => {
  let captures = 0;
  const importer = importerApi.createImporter({
    fetch: async () => response({}, 403),
    capture: () => { captures++; return {ok: true}; }
  });
  const result = await importer.importRecent();
  assert.strictEqual(result.ok, false);
  assert.match(result.reason, /rate limit|access policy/);
  assert.strictEqual(captures, 0);
});

test("importer rejects malformed responses and capture failures visibly", async () => {
  const malformed = importerApi.createImporter({
    fetch: async () => response({runs: []}),
    capture: () => ({ok: true})
  });
  assert.match((await malformed.importRecent()).reason, /unexpected workflow-runs response/);

  const refused = importerApi.createImporter({
    fetch: async () => response({workflow_runs: [run()]}),
    capture: () => ({ok: false, reason: "Learning Kernel full"})
  });
  const result = await refused.importRecent();
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.failed, 1);
  assert.match(result.reason, /Learning Kernel full/);
});

test("importer refuses concurrent requests and clears busy state after completion", async () => {
  let resolveFetch;
  let calls = 0;
  const importer = importerApi.createImporter({
    fetch: () => {
      calls++;
      if (calls === 1)
        return new Promise(resolve => { resolveFetch = resolve; });
      return Promise.resolve(response({workflow_runs: []}));
    },
    capture: () => ({ok: true, status: "committed"})
  });
  const firstPromise = importer.importRecent();
  const second = await importer.importRecent();
  assert.strictEqual(second.ok, false);
  assert.match(second.reason, /already running/);
  resolveFetch(response({workflow_runs: []}));
  const first = await firstPromise;
  assert.strictEqual(first.ok, true);
  const third = await importer.importRecent();
  assert.strictEqual(third.ok, true);
  assert.strictEqual(calls, 2, "the completed retry performs one fresh request");
});


test("importer recovers its busy state when AbortController construction fails", async () => {
  const importer = importerApi.createImporter({
    AbortController: () => { throw new Error("controller unavailable"); },
    fetch: async () => response({workflow_runs: []}),
    capture: () => ({ok: true})
  });
  const first = await importer.importRecent();
  assert.strictEqual(first.ok, false);
  assert.match(first.reason, /constructor|construct|controller unavailable/i);
  const second = await importer.importRecent();
  assert.strictEqual(second.ok, false);
  assert.doesNotMatch(second.reason, /already running/);
});


test("importer enforces a hard request deadline without AbortController and resets busy state", async () => {
  let calls = 0;
  const importer = importerApi.createImporter({
    AbortController: null,
    timeoutMs: 1000,
    fetch: async () => {
      calls++;
      if (calls === 1) return new Promise(() => {});
      return response({workflow_runs: []});
    },
    capture: () => ({ok: true})
  });
  const timedOut = await importer.importRecent();
  assert.strictEqual(timedOut.ok, false);
  assert.match(timedOut.reason, /request timed out/);
  const retried = await importer.importRecent();
  assert.strictEqual(retried.ok, true);
  assert.strictEqual(retried.scanned, 0);
  assert.strictEqual(calls, 2);
});


test("importer reports failure class to ALK without copying error details", async () => {
  const received = [];
  const priorDispatch = Object.getOwnPropertyDescriptor(globalThis, "dispatchEvent");
  const priorCustomEvent = Object.getOwnPropertyDescriptor(globalThis, "CustomEvent");
  globalThis.CustomEvent = class {
    constructor(type, init) { this.type = type; this.detail = init && init.detail; }
  };
  globalThis.dispatchEvent = event => { received.push(event); return true; };
  try {
    const importer = importerApi.createImporter({
      fetch: async () => { throw new Error("PRIVATE TOKEN AND RESPONSE BODY"); },
      capture: () => ({ok: true})
    });
    const result = await importer.importRecent();
    assert.strictEqual(result.ok, false);
    assert.strictEqual(received.length, 1);
    assert.strictEqual(received[0].type, "apexvoidx-component-failure");
    assert.deepStrictEqual(received[0].detail, {
      component: "github-actions-import",
      phase: "public-api-request",
      failureClass: "execution-error"
    });
    assert.doesNotMatch(JSON.stringify(received), /PRIVATE TOKEN|RESPONSE BODY/);
  } finally {
    if (priorDispatch) Object.defineProperty(globalThis, "dispatchEvent", priorDispatch);
    else delete globalThis.dispatchEvent;
    if (priorCustomEvent) Object.defineProperty(globalThis, "CustomEvent", priorCustomEvent);
    else delete globalThis.CustomEvent;
  }
});

test("workflow reruns create distinct immutable observations by attempt number", async () => {
  const state = new Map();
  const importer = importerApi.createImporter({
    fetch: async () => response({workflow_runs: [
      run({id: 900, run_attempt: 1, conclusion: "failure"}),
      run({id: 900, run_attempt: 2, conclusion: "success"})
    ]}),
    capture: event => {
      if (state.has(event.id)) {
        assert.deepStrictEqual(state.get(event.id), event);
        return {ok: true, duplicate: true, status: "committed"};
      }
      state.set(event.id, event);
      return {ok: true, status: "committed"};
    }
  });
  const result = await importer.importRecent();
  assert.strictEqual(result.accepted, 2);
  assert.strictEqual(state.size, 2);
  assert.strictEqual(state.get("github-actions-run:900:attempt:1").outcome, "failure");
  assert.strictEqual(state.get("github-actions-run:900:attempt:2").outcome, "success");
});


test("importer deadline also covers a response body that never resolves", async () => {
  const importer = importerApi.createImporter({
    AbortController: null,
    timeoutMs: 1000,
    fetch: async () => ({
      ok: true,
      status: 200,
      json: () => new Promise(() => {})
    }),
    capture: () => ({ok: true})
  });
  const result = await importer.importRecent();
  assert.strictEqual(result.ok, false);
  assert.match(result.reason, /request timed out/);
  assert.strictEqual(result.accepted, 0);
  assert.strictEqual(result.failed, 0);
});
