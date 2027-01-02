/* State, persistence (localStorage), export / import. Seeded data lives in window.AVX_SEED and is never modified. */
(function () {
  "use strict";
  var AVX = window.AVX, SEED = window.AVX_SEED;
  var KEY = "avx-workspace-v1";
  var KINDS = ["verified", "inferred", "unavailable", "hypotheses", "observations", "limits", "evidence"];
  var FIELD_KEYS = ["chain_window", "launch_count", "detection_rate", "recovered", "decode_failures", "unknown_tx", "provider_coverage", "cost"];
  var LISTS = ["mismatches", "blocked", "actions"];

  function str(x, max) { return typeof x === "string" ? x.slice(0, max || 4000) : ""; }
  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
  function def() {
    return { v: 1, custom: [], ms: {}, lists: { mismatches: { items: [], over: {} }, blocked: { items: [], over: {} }, actions: { items: [], over: {} } },
      checks: {}, extraChecks: {}, windows: [], compare: { a: "w_m027", b: "w_m033" } };
  }
  function sanEntries(a) {
    if (!Array.isArray(a)) return [];
    return a.filter(isObj).slice(0, 500).map(function (e) { return { id: str(e.id, 40) || AVX.uid(), text: str(e.text, 4000), ts: str(e.ts, 40) }; }).filter(function (e) { return e.text; });
  }
  function sanitize(s) {
    var d = def();
    if (!isObj(s)) return d;
    if (Array.isArray(s.custom)) d.custom = s.custom.filter(isObj).slice(0, 200).map(function (c) {
      return { n: Math.max(1, Math.min(9999, parseInt(c.n, 10) || 0)), title: str(c.title, 300), written: str(c.written, 40), question: str(c.question, 4000), origin: "tj" };
    }).filter(function (c) { return c.n > 44 || !seedHas(c.n); });
    if (isObj(s.ms)) Object.keys(s.ms).slice(0, 400).forEach(function (k) {
      var m = s.ms[k]; if (!isObj(m)) return;
      var o = { question: str(m.question, 4000), written: str(m.written, 80), fields: {}, tj: {}, notes: str(m.notes, 4000) };
      FIELD_KEYS.forEach(function (fk) { var v = isObj(m.fields) ? str(m.fields[fk], 2000) : ""; if (v) o.fields[fk] = v; });
      KINDS.forEach(function (kd) { o.tj[kd] = sanEntries(isObj(m.tj) ? m.tj[kd] : []); });
      d.ms[String(parseInt(k, 10))] = o;
    });
    if (isObj(s.lists)) LISTS.forEach(function (ln) {
      var L = s.lists[ln]; if (!isObj(L)) return;
      d.lists[ln].items = (Array.isArray(L.items) ? L.items : []).filter(isObj).slice(0, 500).map(function (x) {
        return { id: str(x.id, 40) || AVX.uid(), text: str(x.text, 2000), raised_in: parseInt(x.raised_in, 10) || null, status: x.status === "resolved" ? "resolved" : "open", note: str(x.note, 2000), ts: str(x.ts, 40) };
      }).filter(function (x) { return x.text; });
      if (isObj(L.over)) Object.keys(L.over).slice(0, 500).forEach(function (id) {
        var x = L.over[id]; if (!isObj(x)) return;
        d.lists[ln].over[str(id, 40)] = { status: x.status === "resolved" ? "resolved" : x.status === "open" ? "open" : "", text: str(x.text, 2000), note: str(x.note, 2000), ts: str(x.ts, 40) };
      });
    });
    if (isObj(s.checks)) Object.keys(s.checks).slice(0, 400).forEach(function (n) {
      if (!isObj(s.checks[n])) return; d.checks[String(parseInt(n, 10))] = {};
      Object.keys(s.checks[n]).forEach(function (l) { if (!isObj(s.checks[n][l])) return; d.checks[String(parseInt(n, 10))][str(l, 20)] = {};
        Object.keys(s.checks[n][l]).slice(0, 300).forEach(function (it) { if (s.checks[n][l][it] === true) d.checks[String(parseInt(n, 10))][str(l, 20)][str(it, 40)] = true; }); });
    });
    if (isObj(s.extraChecks)) Object.keys(s.extraChecks).slice(0, 10).forEach(function (l) { d.extraChecks[str(l, 20)] = sanEntries(s.extraChecks[l]); });
    if (Array.isArray(s.windows)) d.windows = s.windows.filter(isObj).slice(0, 100).map(function (w) {
      var o = { id: str(w.id, 40) || AVX.uid(), label: str(w.label, 120), kind: w.kind === "long" ? "long" : "short", milestone: parseInt(w.milestone, 10) || null, metrics: {} };
      if (isObj(w.metrics)) Object.keys(w.metrics).slice(0, 40).forEach(function (k) { var v = w.metrics[k]; if (typeof v === "number" && isFinite(v)) o.metrics[str(k, 30)] = v; });
      return o; }).filter(function (w) { return w.label; });
    if (isObj(s.compare)) { d.compare.a = str(s.compare.a, 40) || d.compare.a; d.compare.b = str(s.compare.b, 40) || d.compare.b; }
    return d;
  }
  function seedHas(n) { return SEED.milestones.some(function (m) { return m.n === n; }); }

  function assertWorkspaceWriter() {
    if (store && store.persisted === false && store.error) {
      var blocked = new Error("Research workspace persistence is blocked: " + store.error +
        " Original stored bytes are preserved; export or recover before further edits.");
      blocked.name = "WorkspacePersistenceBlockedError";
      AVX.toast(blocked.message);
      throw blocked;
    }
    var election = window.ApexVoidXWriterElectionInstance;
    if (!election || typeof election.assertCanMutate !== "function") {
      var unavailable = new Error("Shared Design A writer election is unavailable; this workspace is read-only.");
      unavailable.name = "WriterUnavailableError";
      AVX.toast(unavailable.message);
      throw unavailable;
    }
    try {
      election.assertCanMutate();
    } catch (error) {
      AVX.toast(String(error && error.message ||
        "This Research Workspace tab is read-only; local changes were not saved."));
      throw error;
    }
  }

  var store = AVX.store = { KEY: KEY, KINDS: KINDS, FIELD_KEYS: FIELD_KEYS, state: def(), error: "", persisted: true };
  store.load = function () {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (!isObj(parsed))
          throw new Error("Saved Research workspace has an invalid stored shape.");
        store.state = sanitize(parsed);
      }
      store.error = "";
      store.persisted = true;
    } catch (e) {
      store.error = "Saved entries could not be read (" + (e && e.name) +
        "). Original bytes are preserved; edits remain disabled until export or recovery.";
      store.state = def();
      store.persisted = false;
    }
  };
  var listeners = [];
  store.onChange = function (fn) { listeners.push(fn); };
  store.save = function () {
    if (store.persisted === false && store.error) {
      AVX.toast("Research workspace save refused; original stored bytes are preserved. Export or recover before editing.");
      return Promise.resolve(false);
    }
    var election = window.ApexVoidXWriterElectionInstance;
    if (!election || typeof election.withWriter !== "function") {
      store.persisted = false;
      store.error = "Shared Design A writer election is unavailable; this workspace is read-only.";
      AVX.toast(store.error + " Use Export to keep your entries.");
      listeners.forEach(function (fn) { fn(); });
      return Promise.resolve(false);
    }
    return election.withWriter(function () {
      var before = window.localStorage.getItem(KEY);
      if (before === undefined) before = null;
      var serialized = JSON.stringify(store.state);
      try {
        window.localStorage.setItem(KEY, serialized);
        if (window.localStorage.getItem(KEY) !== serialized)
          throw new Error("Research workspace save did not verify after write.");
      } catch (writeError) {
        var rollbackError = null;
        try {
          if (before === null) window.localStorage.removeItem(KEY);
          else window.localStorage.setItem(KEY, before);
          if (window.localStorage.getItem(KEY) !== before)
            throw new Error("Research workspace prior bytes did not verify after rollback.");
        } catch (error) { rollbackError = String(error && error.message || error); }
        throw new Error("Research workspace save failed: " +
          String(writeError && writeError.message || writeError) +
          (rollbackError ? "; rollback incomplete: " + rollbackError
            : "; prior bytes were restored and verified."));
      }
    }).then(function () {
      store.persisted = true;
      store.error = "";
      return true;
    }).catch(function (e) {
      store.persisted = false;
      store.error = String(e && e.message || e);
      AVX.toast((/read-only/i.test(store.error)
        ? "This Research Workspace tab is read-only because another tab owns browser-local writes. "
        : "Could not save in this browser (storage blocked or full). ") +
        "Use Export to keep your entries.");
      return false;
    }).then(function (saved) {
      listeners.forEach(function (fn) { fn(); });
      return saved;
    });
  };
  store.bytes = function () { try { return (window.localStorage.getItem(KEY) || "").length; } catch (e) { return 0; } };

  // ---- milestones
  store.milestones = function () {
    var out = SEED.milestones.map(function (m) { return { n: m.n, id: m.id, title: m.title, seed: m, custom: null }; });
    store.state.custom.forEach(function (c) { out.push({ n: c.n, id: "M" + String(c.n).padStart(3, "0"), title: c.title || "(untitled)", seed: null, custom: c }); });
    out.sort(function (a, b) { return a.n - b.n; });
    return out;
  };
  store.get = function (n) { return store.milestones().filter(function (m) { return m.n === n; })[0] || null; };
  store.nextN = function () { var ms = store.milestones(); return ms.length ? ms[ms.length - 1].n + 1 : 45; };
  store.ensure = function (n) {
    var k = String(n);
    if (!store.state.ms[k]) { store.state.ms[k] = { question: "", written: "", fields: {}, tj: {}, notes: "" }; }
    var m = store.state.ms[k];
    KINDS.forEach(function (kd) { if (!m.tj[kd]) m.tj[kd] = []; });
    return m;
  };
  store.tj = function (n) { var m = store.state.ms[String(n)]; return m || { question: "", written: "", fields: {}, tj: {}, notes: "" }; };
  store.addMilestone = function (o) {
    store.state.custom.push({ n: o.n, title: o.title, written: o.written, question: o.question, origin: "tj" });
    return store.save();
  };
  store.updateCustom = function (n, patch) {
    store.state.custom.forEach(function (c) { if (c.n === n) Object.keys(patch).forEach(function (k) { c[k] = patch[k]; }); });
    return store.save();
  };
  store.deleteCustom = function (n) {
    store.state.custom = store.state.custom.filter(function (c) { return c.n !== n; });
    delete store.state.ms[String(n)]; delete store.state.checks[String(n)];
    return store.save();
  };
  store.setField = function (n, key, val) {
    var m = store.ensure(n);
    if (val) m.fields[key] = AVX.clip(val, 2000); else delete m.fields[key];
    return store.save();
  };
  store.setMsProp = function (n, prop, val) { store.ensure(n)[prop] = AVX.clip(val, 4000); return store.save(); };
  store.addEntry = function (n, kind, text) {
    store.ensure(n).tj[kind].push({ id: AVX.uid(), text: AVX.clip(text, 4000), ts: AVX.nowToronto() });
    return store.save();
  };
  store.editEntry = function (n, kind, id, text) {
    store.ensure(n).tj[kind].forEach(function (e) { if (e.id === id) { e.text = AVX.clip(text, 4000); e.ts = AVX.nowToronto(); } });
    return store.save();
  };
  store.delEntry = function (n, kind, id) {
    var m = store.ensure(n); m.tj[kind] = m.tj[kind].filter(function (e) { return e.id !== id; }); return store.save();
  };

  // ---- running lists (mismatches / blocked / actions)
  store.listItems = function (ln) {
    var L = store.state.lists[ln];
    var seeded = SEED.lists[ln].map(function (x) {
      var o = L.over[x.id] || {};
      return { id: x.id, seeded: x, text: o.text || x.text, status: o.status || x.status, note: o.note || "", edited: !!(o.text || o.note || o.status), raised_in: x.raised_in, resolved_in: x.resolved_in || null };
    });
    var mine = L.items.map(function (x) { return { id: x.id, seeded: null, text: x.text, status: x.status, note: x.note, edited: false, raised_in: x.raised_in, mine: x }; });
    return seeded.concat(mine);
  };
  store.addListItem = function (ln, text, raised) {
    store.state.lists[ln].items.push({ id: AVX.uid(), text: AVX.clip(text, 2000), raised_in: raised || null, status: "open", note: "", ts: AVX.nowToronto() });
    return store.save();
  };
  store.updateListItem = function (ln, id, patch) {
    var L = store.state.lists[ln], mine = L.items.filter(function (x) { return x.id === id; })[0];
    if (mine) { Object.keys(patch).forEach(function (k) { mine[k] = patch[k]; }); }
    else { var o = L.over[id] || (L.over[id] = { status: "", text: "", note: "", ts: "" }); Object.keys(patch).forEach(function (k) { o[k] = patch[k]; }); o.ts = AVX.nowToronto(); }
    return store.save();
  };
  store.deleteListItem = function (ln, id) {
    var L = store.state.lists[ln]; L.items = L.items.filter(function (x) { return x.id !== id; }); return store.save();
  };
  store.resetSeededListItem = function (ln, id) { delete store.state.lists[ln].over[id]; return store.save(); };

  // ---- checklists
  store.checked = function (n, list, item) { var c = store.state.checks[String(n)]; return !!(c && c[list] && c[list][item]); };
  store.setChecked = function (n, list, item, v) {
    var k = String(n), c = store.state.checks;
    c[k] = c[k] || {}; c[k][list] = c[k][list] || {};
    if (v) c[k][list][item] = true; else delete c[k][list][item];
    return store.save();
  };
  store.resetChecklist = function (n, list) { var c = store.state.checks[String(n)]; if (c) delete c[list]; return store.save(); };
  store.resetAllChecklists = function (n) { delete store.state.checks[String(n)]; return store.save(); };
  store.addCheckItem = function (list, text) { (store.state.extraChecks[list] = store.state.extraChecks[list] || []).push({ id: AVX.uid(), text: AVX.clip(text, 400), ts: AVX.nowToronto() }); return store.save(); };
  store.delCheckItem = function (list, id) { store.state.extraChecks[list] = (store.state.extraChecks[list] || []).filter(function (x) { return x.id !== id; }); return store.save(); };

  // ---- comparison windows
  store.addWindow = function (w) { store.state.windows.push(w); return store.save(); };
  store.updateWindow = function (id, patch) { store.state.windows.forEach(function (w) { if (w.id === id) Object.keys(patch).forEach(function (k) { w[k] = patch[k]; }); }); return store.save(); };
  store.delWindow = function (id) { store.state.windows = store.state.windows.filter(function (w) { return w.id !== id; }); return store.save(); };
  store.setCompareWindow = function (which, id) {
    var key = which === "a" ? "a" : "b";
    store.state.compare[key] = String(id || "");
    return store.save();
  };
  store.allWindows = function () { return SEED.compare.windows.map(function (w) { return { id: w.id, label: w.label, kind: w.kind, milestone: w.milestone, metrics: w.metrics, seeded: true }; })
    .concat(store.state.windows.map(function (w) { return { id: w.id, label: w.label, kind: w.kind, milestone: w.milestone, metrics: w.metrics, seeded: false }; })); };

  // ---- spend ($0 CAD unless TJ enters otherwise)
  function parseCad(s) { var m = /\$\s*([\d,]+(?:\.\d+)?)\s*CAD/i.exec(s || ""); if (m) return parseFloat(m[1].replace(/,/g, "")); var n = parseFloat(String(s || "").replace(/[^0-9.]/g, "")); return isFinite(n) && /\d/.test(s || "") ? n : null; }
  store.costOf = function (n) {
    var t = store.state.ms[String(n)], tv = t && t.fields.cost, v;
    if (tv) { v = parseCad(tv); if (v !== null) return { value: v, from: "tj" }; }
    var m = store.get(n);
    if (m && m.seed && m.seed.fields.cost && m.seed.fields.cost.length) { v = parseCad(m.seed.fields.cost[0].value); if (v !== null) return { value: v, from: "files" }; }
    return null;
  };
  store.spend = function () {
    var total = 0, known = 0, tj = 0, ms = store.milestones();
    ms.forEach(function (m) { var c = store.costOf(m.n); if (c) { total += c.value; known++; if (c.from === "tj") tj++; } });
    return { total: total, known: known, count: ms.length, tj: tj };
  };

  // ---- counts of TJ entries
  store.tjCount = function () {
    var c = store.state.custom.length + store.state.windows.length;
    Object.keys(store.state.ms).forEach(function (k) {
      var m = store.state.ms[k]; c += Object.keys(m.fields).length + (m.question ? 1 : 0) + (m.notes ? 1 : 0);
      KINDS.forEach(function (kd) { c += (m.tj[kd] || []).length; });
    });
    LISTS.forEach(function (ln) { c += store.state.lists[ln].items.length + Object.keys(store.state.lists[ln].over).length; });
    Object.keys(store.state.checks).forEach(function (k) { Object.keys(store.state.checks[k]).forEach(function (l) { c += Object.keys(store.state.checks[k][l]).length; }); });
    Object.keys(store.state.extraChecks).forEach(function (l) { c += store.state.extraChecks[l].length; });
    return c;
  };

  // ---- export / import
  store.exportObject = function () {
    return { app: "apexvoidx-workspace", format: 1, exported_at: new Date().toISOString(), exported_at_toronto: AVX.nowToronto(),
      note: "TJ's own entries only. The seeded record (from the research files) is built into the page and is not repeated here.",
      seed_version: SEED.seed_version, state: store.state };
  };
  store.exportText = function () { return JSON.stringify(store.exportObject(), null, 1); };
  store.parseImport = function (text) {
    var o;
    try { o = JSON.parse(text); } catch (e) { return { error: "That is not valid JSON." }; }
    if (!isObj(o) || o.app !== "apexvoidx-workspace" || !isObj(o.state)) return { error: "This file is not an ApexVoidX workspace export." };
    var s = sanitize(o.state);
    var count = s.custom.length + s.windows.length + Object.keys(s.ms).length;
    return { state: s, summary: { custom: s.custom.length, ms: Object.keys(s.ms).length, windows: s.windows.length, exported_at: o.exported_at_toronto || o.exported_at || "" } };
  };
  function unionById(a, b) { var seen = {}; a.forEach(function (x) { seen[x.id] = 1; }); return a.concat(b.filter(function (x) { return !seen[x.id]; })); }
  store.applyImport = function (s, mode) {
    if (mode === "replace") { store.state = s; return store.save(); return; }
    var cur = store.state, have = {};
    cur.custom.forEach(function (c) { have[c.n] = 1; });
    s.custom.forEach(function (c) { if (!have[c.n]) cur.custom.push(c); });
    Object.keys(s.ms).forEach(function (k) {
      var inc = s.ms[k], mine = store.ensure(parseInt(k, 10));
      if (!mine.question) mine.question = inc.question; if (!mine.written) mine.written = inc.written; if (!mine.notes) mine.notes = inc.notes;
      Object.keys(inc.fields).forEach(function (fk) { if (!mine.fields[fk]) mine.fields[fk] = inc.fields[fk]; });
      KINDS.forEach(function (kd) { mine.tj[kd] = unionById(mine.tj[kd] || [], inc.tj[kd] || []); });
    });
    LISTS.forEach(function (ln) {
      cur.lists[ln].items = unionById(cur.lists[ln].items, s.lists[ln].items);
      Object.keys(s.lists[ln].over).forEach(function (id) { if (!cur.lists[ln].over[id]) cur.lists[ln].over[id] = s.lists[ln].over[id]; });
    });
    Object.keys(s.checks).forEach(function (k) { Object.keys(s.checks[k]).forEach(function (l) { Object.keys(s.checks[k][l]).forEach(function (it) {
      cur.checks[k] = cur.checks[k] || {}; cur.checks[k][l] = cur.checks[k][l] || {}; cur.checks[k][l][it] = true; }); }); });
    Object.keys(s.extraChecks).forEach(function (l) { cur.extraChecks[l] = unionById(cur.extraChecks[l] || [], s.extraChecks[l]); });
    cur.windows = unionById(cur.windows, s.windows);
    return store.save();
  };
  store.resetAll = function () { store.state = def(); return store.save(); };

  /* All mutation APIs fail synchronously before changing the reader's
     in-memory view. Persistence remains async and independently verified. */
  [
    "ensure", "addMilestone", "updateCustom", "deleteCustom",
    "setField", "setMsProp", "addEntry", "editEntry", "delEntry",
    "addListItem", "updateListItem", "deleteListItem", "resetSeededListItem",
    "setChecked", "resetChecklist", "resetAllChecklists", "addCheckItem",
    "delCheckItem", "addWindow", "updateWindow", "delWindow",
    "setCompareWindow", "applyImport", "resetAll"
  ].forEach(function (method) {
    var original = store[method];
    if (typeof original !== "function") return;
    store[method] = function () {
      assertWorkspaceWriter();
      return original.apply(store, arguments);
    };
  });
})();
