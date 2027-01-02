"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadWorkspaceStore(writerAvailable, failReadbackOnce, initialRaw) {
  const map = new Map();
  if (initialRaw !== undefined) map.set("avx-workspace-v1", String(initialRaw));
  let failNextReadback = false;
  let failReadbackPending = !!failReadbackOnce;
  const writes = [];
  const messages = [];
  const storage = {
    getItem(key) {
      if (failNextReadback && key === "avx-workspace-v1") {
        failNextReadback = false;
        return "synthetic-readback-mismatch";
      }
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      writes.push([String(key), String(value)]);
      map.set(String(key), String(value));
      if (failReadbackPending && key === "avx-workspace-v1") {
        failNextReadback = true;
        failReadbackPending = false;
      }
    },
    removeItem(key) {
      writes.push([String(key), null]);
      map.delete(String(key));
    }
  };
  const window = {
    AVX: { toast(message) { messages.push(String(message)); } },
    AVX_SEED: { milestones: [], lists: {}, compare: { windows: [] } },
    localStorage: storage,
    ApexVoidXWriterElectionInstance: {
      assertCanMutate() {
        if (!writerAvailable) {
          const error = new Error("This tab is read-only. Another tab is the active writer.");
          error.name = "ReadOnlyWriterError";
          throw error;
        }
        return true;
      },
      withWriter(callback) {
        if (!writerAvailable) {
          const error = new Error("This tab is read-only. Another tab is the active writer.");
          error.name = "ReadOnlyWriterError";
          return Promise.reject(error);
        }
        return Promise.resolve().then(callback);
      }
    }
  };
  const source = fs.readFileSync(
    path.join(__dirname, "../site/research/js/store.js"), "utf8");
  vm.runInNewContext(source, { window });
  return { store: window.AVX.store, map, writes, messages, storage };
}

test("Research workspace persists only through the shared elected writer and verifies bytes", async () => {
  const { store, map, writes } = loadWorkspaceStore(true);
  store.state.custom.push({ n: 45, title: "local-only test" });

  assert.equal(await store.save(), true);
  assert.equal(store.persisted, true);
  assert.equal(writes.length, 1);
  assert.equal(writes[0][0], "avx-workspace-v1");
  assert.equal(map.get("avx-workspace-v1"), JSON.stringify(store.state));
});

test("Research workspace does not persist from a read-only tab", async () => {
  const { store, map, writes, messages } = loadWorkspaceStore(false);
  store.state.custom.push({ n: 45, title: "unsaved reader copy" });

  assert.equal(await store.save(), false);
  assert.equal(store.persisted, false);
  assert.equal(writes.length, 0);
  assert.equal(map.has("avx-workspace-v1"), false);
  assert.match(messages.join("\n"), /read-only/i);
});

test("Research workspace loads the shared writer election before its local store", () => {
  const html = fs.readFileSync(
    path.join(__dirname, "../site/research/index.html"), "utf8");
  const electionAt = html.indexOf('src="../assets/single-writer-election.js"');
  const seedAt = html.indexOf('src="data/seed.js"');
  const storeAt = html.indexOf('src="js/store.js"');
  assert.ok(electionAt >= 0 && electionAt < seedAt && seedAt < storeAt);
});


test("Research workspace mutators refuse a reader before altering the in-memory view", () => {
  const { store, map, writes, messages } = loadWorkspaceStore(false);
  const before = JSON.stringify(store.state);
  assert.throws(() => store.addMilestone({
    n: 45, title: "reader-only mutation", written: "today", question: "test"
  }), {name:"ReadOnlyWriterError"});
  assert.throws(() => store.applyImport({
    custom:[{n:46,title:"reader import"}], ms:{}, lists:{}, checks:{},
    extraChecks:{}, windows:[]
  }, "merge"), {name:"ReadOnlyWriterError"});
  assert.throws(() => store.setCompareWindow("a","window-1"),
    {name:"ReadOnlyWriterError"});
  assert.throws(() => store.ensure(44),
    {name:"ReadOnlyWriterError"},
    "the public in-memory helper must not create reader-only local state");
  assert.equal(JSON.stringify(store.state),before);
  assert.equal(map.size,0);
  assert.equal(writes.length,0);
  assert.match(messages.join("\n"),/read-only/i);
});


test("Research workspace visibly reports writer, reader, refreshing and unsupported states", () => {
  const html = fs.readFileSync(
    path.join(__dirname, "../site/research/index.html"), "utf8");
  const app = fs.readFileSync(
    path.join(__dirname, "../site/research/js/app.js"), "utf8");
  const css = fs.readFileSync(
    path.join(__dirname, "../site/research/css/workspace.css"), "utf8");
  assert.match(html,/<div id="writer-status" class="avx-writer-status" role="status" aria-live="polite">/);
  assert.match(app,/state\.state === "writer"/);
  assert.match(app,/state\.state === "reader"/);
  assert.match(app,/state\.state === "refreshing"/);
  assert.match(app,/state\.state === "unsupported"/);
  assert.match(app,/election\.subscribe\(updateWriterStatus\)/);
  assert.match(css,/\.avx-writer-status\[data-writer-state="refreshing"\]/);
});


test("Research workspace visibly disables mutation controls for readers but retains export", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const app = fs.readFileSync(path.join(__dirname,"../site/research/js/app.js"),"utf8");
  const views = fs.readFileSync(path.join(__dirname,"../site/research/js/views.js"),"utf8");
  assert.match(app,/writerState = state && state\.state/);
  assert.match(app,/applyWriterControlState\(\)/);
  assert.match(app,/#content button\.avx-btn, #content input, #content textarea, #content select/);
  assert.match(app,/control\.disabled = disabled/);
  assert.match(app,/var exportStale = writerState === "refreshing"/);
  assert.match(app,/control\.disabled = exportStale/);
  assert.match(app,/new MutationObserver\(applyWriterControlState\)/);
  assert.match(views,/id: "btn-export"/);
  assert.match(views,/id: "btn-copy-export"/);
});


test("Research workspace rolls back and verifies original bytes after a failed save read-back", async () => {
  const { store, map, writes } = loadWorkspaceStore(true,true);
  store.state.custom.push({ n: 45, title: "failed unacknowledged save" });
  assert.equal(await store.save(),false);
  assert.equal(store.persisted,false);
  assert.equal(map.has("avx-workspace-v1"),false,
    "the unacknowledged new value is removed when the prior value was absent");
  assert.deepEqual(writes.map(write => write[0]),["avx-workspace-v1","avx-workspace-v1"]);
  assert.match(store.error,/prior bytes were restored and verified/);
});

test("Research store mutation guards enumerate every public state-changing method", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../site/research/js/store.js"), "utf8");
  [
    "ensure","addMilestone","updateCustom","deleteCustom",
    "setField","setMsProp","addEntry","editEntry","delEntry",
    "addListItem","updateListItem","deleteListItem","resetSeededListItem",
    "setChecked","resetChecklist","resetAllChecklists","addCheckItem",
    "delCheckItem","addWindow","updateWindow","delWindow",
    "setCompareWindow","applyImport","resetAll"
  ].forEach(method => {
    assert.ok(source.includes('"' + method + '"'),
      method + " must remain behind the synchronous writer assertion");
  });
});

test("Research workspace preserves malformed stored bytes and blocks mutation/save", async () => {
  const original = "{corrupt-research-workspace-bytes";
  const { store, map, writes, messages } = loadWorkspaceStore(true, false, original);
  store.load();
  assert.strictEqual(store.persisted, false);
  assert.match(store.error, /Original bytes are preserved/);
  assert.throws(() => store.addMilestone({
    n: 45, title: "must not replace corrupt workspace", written: "today", question: "test"
  }), { name: "WorkspacePersistenceBlockedError" });
  assert.strictEqual(await store.save(), false);
  assert.strictEqual(map.get("avx-workspace-v1"), original,
    "the exact unreadable workspace bytes remain unchanged");
  assert.strictEqual(writes.length, 0,
    "the rejected mutation and save must not invoke localStorage.setItem");
  assert.match(messages.join("\\n"), /preserved|blocked/i);
});


test("Research workspace mutators return the verified persistence result instead of dropping the async save", async () => {
  const healthy = loadWorkspaceStore(true);
  const pending = healthy.store.addMilestone({
    n: 45, title: "awaitable mutation", written: "today", question: "test"
  });
  assert.equal(typeof pending.then, "function",
    "a caller must be able to await the durable write result");
  assert.equal(await pending, true);
  assert.equal(healthy.store.persisted, true);
  assert.ok(healthy.map.has("avx-workspace-v1"));

  const failing = loadWorkspaceStore(true, true);
  const failed = failing.store.addMilestone({
    n: 46, title: "unacknowledged mutation", written: "today", question: "test"
  });
  assert.equal(typeof failed.then, "function");
  assert.equal(await failed, false,
    "a failed read-back must propagate false to the mutator caller");
  assert.equal(failing.store.persisted, false);
  assert.equal(failing.map.has("avx-workspace-v1"), false,
    "the failed write is rolled back when no prior value existed");
});
