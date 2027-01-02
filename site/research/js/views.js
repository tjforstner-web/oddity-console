/* Views. Everything is built with DOM calls and textContent; seeded and typed text never goes through innerHTML. */
(function () {
  "use strict";
  var AVX = window.AVX, h = AVX.h, S = AVX.store, SEED = window.AVX_SEED, C = AVX.charts;
  var V = (AVX.views = {});
  var ROOT_ARCHIVE = "chief-of-staff-archive/files/workspace/";

  var FIELDS = [
    { key: "chain_window", label: "Chain window", hint: "e.g. slots 479104242–479105141, or a time span" },
    { key: "launch_count", label: "Launch count", hint: "number of launches counted in the window" },
    { key: "detection_rate", label: "Detection rate", hint: "e.g. 40 of 87 (46%)" },
    { key: "recovered", label: "Recovered launches", hint: "how many launches were recovered" },
    { key: "decode_failures", label: "Decode failures", hint: "decoder could not read the transaction" },
    { key: "unknown_tx", label: "Unknown transactions", hint: "transactions the decoder marks UNKNOWN" },
    { key: "provider_coverage", label: "Provider coverage", hint: "which providers answered, and how many slots each" },
    { key: "cost", label: "Cost (CAD)", hint: "e.g. $0 CAD. Leave blank to keep the value from the files." }
  ];
  var KIND_INFO = {
    verified: { label: "Verified findings", tip: "Checked directly against data. Each seeded item shows its file and line." },
    inferred: { label: "Inferred values", tip: "Worked out from other values or arithmetic, not read directly." },
    unavailable: { label: "Unavailable data", tip: "Data the files say is missing, blocked, not read or unknown." },
    hypotheses: { label: "Hypotheses", tip: "Ideas the files say were not tested or not claimed." },
    observations: { label: "My observations", tip: "Your own notes. Kept apart from everything above." }
  };

  // ------------------------------------------------------------------ small components
  function chip(text, cls) { return h("span.chip" + (cls ? "." + cls : ""), text); }
  function filesChip() { return chip("from files", "files"); }
  function tjChip(t) { return chip(t || "your entry", "tj"); }
  function nodata() { return h("span.avx-nodata", "no data"); }
  function pad(n) { return String(n).padStart(3, "0"); }
  function archivePath(p) { return /\/MILESTONE_\d+\.md$/.test(p) ? ROOT_ARCHIVE + p : null; }

  var sheet;
  function openSheet(title, nodes) {
    sheet = document.getElementById("sheet");
    AVX.clear(sheet);
    sheet.appendChild(h("div.in", [h("h2#sheet-title", title), nodes, h("div.avx-acts", { style: "margin-top:1rem" }, [h("button.avx-btn", { type: "button", onclick: closeSheet }, "Close")])]));
    if (!sheet.open) sheet.showModal();
  }
  function closeSheet() { var s = document.getElementById("sheet"); if (s.open) s.close(); }
  V.closeSheet = closeSheet;

  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { AVX.toast("Copied"); }, function () { AVX.toast("Could not copy"); });
    else AVX.toast("Copy is not available here");
  }
  function sourceBlock(v, heading) {
    var kids = [];
    if (heading) kids.push(h("p.avx-h3", heading));
    kids.push(h("p", { style: "margin:.25rem 0 .75rem;line-height:1.5" }, v.value));
    kids.push(h("p.avx-label", "Source file" + (v.line ? " · line " + v.line + (v.lines && v.lines.length > 1 ? " (+" + (v.lines.length - 1) + " more)" : "") : "")));
    kids.push(h("p.avx-mono", { style: "margin:0 0 .6rem" }, v.src));
    var quotes = v.quotes || [v.quote];
    kids.push(h("p.avx-label", quotes.length > 1 ? "Literal text in the file (" + quotes.length + " lines)" : "Literal text in the file" + (v.quote && v.quote.length >= 160 ? " (first 160 characters of the line)" : "")));
    quotes.forEach(function (q) { kids.push(h("div.avx-quote", { style: "margin-bottom:.4rem" }, q)); });
    var ap = archivePath(v.src);
    if (ap) kids.push(h("p.avx-small.avx-muted", { style: "margin:.6rem 0 0" }, "Same text in the archive snapshot: " + ap + " (byte-identical, checked when this workspace was built)."));
    kids.push(h("div.avx-acts", [h("button.avx-btn.small", { type: "button", onclick: function () { copyText(v.src + (v.line ? ":" + v.line : "")); } }, "Copy path")]));
    return h("div", kids);
  }
  function showSource(v, title) { openSheet(title || "Where this value comes from", [h("p", [filesChip()]), sourceBlock(v)]); }
  V.showSource = showSource;

  // tap-for-source value
  function valBtn(v, opts) {
    opts = opts || {};
    var txt = v.value;
    var b = h("button.avx-val", { type: "button", "aria-label": "Show source of: " + txt.slice(0, 80), onclick: function () { showSource(v); } }, [txt, h("span.src-dot", "ⓘ " + shortSrc(v))]);
    return b;
  }
  function shortSrc(v) { var p = v.src.split("/"); return p[p.length - 1] + (v.line ? ":" + v.line : ""); }
  V.shortSrc = shortSrc;

  function clipItem(node, long) {
    // collapses long text to four lines with a "Show more" toggle
    return node;
  }

  // form sheet
  function formSheet(title, fields, onSubmit, opts) {
    opts = opts || {};
    var form = h("form", { onsubmit: function (e) {
      e.preventDefault();
      var out = {};
      fields.forEach(function (f) { var el = form.elements[f.name]; out[f.name] = el ? el.value : ""; });
      var err = onSubmit(out);
      if (err) { msg.textContent = err; return; }
      closeSheet();
    } });
    var msg = h("p.avx-small", { style: "color:var(--avx-copper);min-height:1.2rem;margin:0 0 .5rem" }, "");
    fields.forEach(function (f) {
      var id = "f-" + f.name, el;
      if (f.type === "textarea") el = h("textarea.avx-textarea", { id: id, name: f.name, maxlength: f.max || 4000, placeholder: f.placeholder || "" });
      else if (f.type === "select") el = h("select.avx-select", { id: id, name: f.name }, f.options.map(function (o) { return h("option", { value: o[0], selected: String(o[0]) === String(f.value) }, o[1]); }));
      else el = h("input.avx-input", { id: id, name: f.name, type: f.type || "text", maxlength: f.max || 300, placeholder: f.placeholder || "", inputmode: f.inputmode || null, step: f.step || null });
      if (f.type !== "select") el.value = f.value == null ? "" : f.value;
      form.appendChild(h("div.avx-field", [h("label.avx-label", { for: id }, f.label), el, f.hint ? h("p.avx-small.avx-muted", { style: "margin:.25rem 0 0" }, f.hint) : null]));
    });
    form.appendChild(msg);
    form.appendChild(h("div.avx-acts", [h("button.avx-btn.primary", { type: "submit" }, opts.submit || "Save"), opts.extra || null]));
    openSheet(title, form);
    var first = form.elements[fields[0].name]; if (first && first.focus && fields[0].type !== "select") setTimeout(function () { first.focus(); }, 30);
  }
  function confirmSheet(title, text, label, fn, danger) {
    openSheet(title, [h("p", { style: "line-height:1.5" }, text), h("div.avx-acts", [h("button.avx-btn" + (danger ? ".danger" : ".primary"), { type: "button", onclick: function () { closeSheet(); fn(); } }, label)])]);
  }

  function pageHead(eyebrow, title, lede, right) {
    return h("div.avx-hero", [h("div.avx-row.between", { style: "align-items:flex-start" }, [h("div", [h("p.avx-eyebrow", eyebrow), h("h1.avx-h1", title)]), right || null]), lede ? h("p.avx-lede", lede) : null]);
  }
  function rerender() { AVX.render(); }

  // ------------------------------------------------------------------ constraints
  function spendText() {
    var sp = S.spend();
    if (!sp.known) return "no data";
    var t = sp.total % 1 === 0 ? "$" + sp.total : "$" + sp.total.toFixed(2);
    return t + " CAD";
  }
  V.spendText = spendText;
  function constraintsList() {
    var sp = S.spend();
    var a1 = SEED.checklists[0].items[0];
    return h("ul.avx-constraints", [
      h("li", [h("span.tick", "✓"), h("div", [h("b", "Original archive unchanged. "), "This workspace only reads copies and never writes to the research folders. Integrity checks recorded in the files: ",
        h("button.avx-more", { type: "button", style: "display:inline;padding:0", onclick: function () { openSheet("Archive integrity, as recorded in the files", a1.sources.map(function (s) { return sourceBlock(s, "Milestone " + pad(s.m)); })); } }, "see the sources"), "."])]),
      h("li", [h("span.tick", "✓"), h("div", [h("b", "Research spend is $0 CAD unless you enter otherwise. "), "Recorded now: " + spendText() + (sp.known ? " (" + sp.known + " of " + sp.count + " milestones have a cost; " + sp.tj + " entered by you)." : ".")])]),
      h("li", [h("span.tick", "✓"), h("div", [h("b", "No invented claims. "), "Where the files give no value the page says “no data”, never 0. Tap a seeded value to see its file and line."])]),
      h("li", [h("span.tick", "✓"), h("div", [h("b", "Observed is not inferred. "), "Verified findings, inferred values, unavailable data, hypotheses and your own observations are kept in separate fields."])])
    ]);
  }
  V.ribbon = function (root) {
    AVX.clear(root);
    var open = root.getAttribute("data-open") === "1";
    root.appendChild(h("div.avx-ribbon-in", [
      h("p.avx-ribbon-text", [h("b", "Constraints "), "Original archive unchanged · Spend " + spendText() + " unless you enter otherwise · No invented claims · Observed ≠ inferred"]),
      h("button.avx-btn.small.ghost", { type: "button", "aria-expanded": open ? "true" : "false", onclick: function () { root.setAttribute("data-open", open ? "0" : "1"); V.ribbon(root); } }, open ? "Hide" : "Details")
    ]));
    if (open) root.appendChild(h("div.avx-ribbon-more", constraintsList()));
  };

  // ------------------------------------------------------------------ overview
  V.overview = function (root) {
    var ms = S.milestones(), sp = S.spend();
    function open(ln) { return S.listItems(ln).filter(function (x) { return x.status === "open"; }).length; }
    root.appendChild(pageHead("ApexVoidX™ · research workspace", "Research log & evidence review",
      "Milestone 032 onward. Record each milestone, keep what was observed apart from what was inferred, and track what is still open. It starts from the research files; everything you add stays on this device until you export it."));
    root.appendChild(h("div.avx-row", { style: "margin:0 0 1rem" }, [
      h("button.avx-btn.primary", { type: "button", onclick: function () { V.addMilestone(); } }, "+ Add new milestone"),
      h("a.avx-btn", { href: "#/timeline" }, "Timeline"),
      h("a.avx-btn", { href: "#/data" }, "Export / import")]));
    root.appendChild(h("div.avx-stats", [
      h("a.avx-stat", { href: "#/milestones" }, [h("b", String(ms.length)), h("span", "milestones (" + SEED.milestones.length + " from files, " + S.state.custom.length + " yours)")]),
      h("a.avx-stat", { href: "#/lists/mismatches" }, [h("b", String(open("mismatches"))), h("span", "unresolved mismatches")]),
      h("a.avx-stat", { href: "#/lists/blocked" }, [h("b", String(open("blocked"))), h("span", "open network limitations")]),
      h("a.avx-stat", { href: "#/lists/actions" }, [h("b", String(open("actions"))), h("span", "next actions open")])]));
    root.appendChild(h("div.avx-grid.two", [
      h("section.avx-card", [h("h2.avx-h2", "Constraints that always apply"), constraintsList()]),
      h("section.avx-card", [h("h2.avx-h2", "How to read this page"), h("ul.avx-items", [
        h("li.avx-item", [filesChip(), " ", "Seeded from the research files. Tap the value to see the file path, line number and the literal text."]),
        h("li.avx-item", [tjChip(), " ", "Typed by you. Saved in this browser, and in your Export file."]),
        h("li.avx-item", [h("span.avx-nodata", "no data"), " ", "The files give no value for that field. It is not zero. You can fill it in."]),
        h("li.avx-item", ["Research spend so far: ", h("b", spendText()), sp.tj ? " (includes " + sp.tj + " cost entered by you)" : " (all from the files)"])])])]));
    var last = ms.slice(-3).reverse();
    root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Latest milestones"), h("ul.avx-items", last.map(function (m) {
      return h("li.avx-item", [h("a", { href: "#/m/" + m.n, style: "text-decoration:none" }, [h("b", m.id + " · "), h("span", m.title)]), h("div.avx-small.avx-muted", writtenText(m))]); }))]));
  };
  function writtenText(m) {
    var t = S.tj(m.n).written;
    if (t) return t;
    if (m.seed) return m.seed.written.value;
    return AVX.fmtLocal(m.custom.written) || "no data";
  }

  // ------------------------------------------------------------------ add / edit milestone
  V.addMilestone = function () {
    formSheet("Add new milestone", [
      { name: "n", label: "Milestone number", type: "number", value: S.nextN(), inputmode: "numeric" },
      { name: "written", label: "Date and time (Toronto time)", type: "datetime-local", value: AVX.nowToronto() },
      { name: "title", label: "Short title", placeholder: "What this milestone is about", max: 300 },
      { name: "question", label: "Research question", type: "textarea", placeholder: "Optional" }],
      function (o) {
        var n = parseInt(o.n, 10);
        if (!n || n < 1 || n > 9999) return "Enter a milestone number.";
        if (S.get(n)) return "Milestone " + pad(n) + " already exists.";
        if (!o.title.trim()) return "Add a short title.";
        S.addMilestone({ n: n, title: o.title.trim(), written: o.written || AVX.nowToronto(), question: o.question.trim() });
        location.hash = "#/m/" + n;
      }, { submit: "Add milestone" });
  };

  // ------------------------------------------------------------------ timeline
  var newestFirst = false;
  V.timeline = function (root) {
    var ms = S.milestones();
    root.appendChild(pageHead("Timeline", "Milestones in order", "When each milestone was written and when the work happened. Work windows come from the research record; tap a row to open the milestone."));
    var items = ms.filter(function (m) { return m.seed; }).map(function (m) {
      var r = m.seed.work_minutes_derived;
      return { label: "M" + pad(m.n), href: "#/m/" + m.n, range: r || null, title: "M" + pad(m.n) + " " + m.title + (m.seed.history ? " · " + m.seed.history.window : "") };
    });
    root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Work windows, 8 December (Toronto time)"), C.gantt(items),
      h("p.avx-small.avx-muted", "Bars are drawn from the “work window” column of research-record/MILESTONE_HISTORY.md (for example 2:05–2:57 PM for 032). Your own milestones are listed below, not drawn here.")]));
    var list = ms.slice(); if (newestFirst) list.reverse();
    root.appendChild(h("div.avx-row.between", { style: "margin:0 0 .6rem" }, [h("h2.avx-h2", { style: "margin:0" }, "Order written"),
      h("button.avx-btn.small", { type: "button", "aria-pressed": newestFirst ? "true" : "false", onclick: function () { newestFirst = !newestFirst; rerender(); } }, newestFirst ? "Show oldest first" : "Show newest first")]));
    root.appendChild(h("ol.avx-vt", list.map(function (m) {
      var c = S.costOf(m.n), ck = checkProgress(m.n), openN = S.listItems("mismatches").filter(function (x) { return x.raised_in === m.n && x.status === "open"; }).length;
      return h("li" + (m.custom ? ".tj" : ""), h("a.node", { href: "#/m/" + m.n }, [
        h("div.t", writtenText(m) + (m.seed && m.seed.history ? " · work " + m.seed.history.window : "")),
        h("div.ti", m.id + " · " + m.title),
        h("div.avx-row", [m.seed ? filesChip() : tjChip("yours"), chip(c ? "cost $" + c.value + " CAD" : "cost: no data"), openN ? chip(openN + " open mismatch" + (openN > 1 ? "es" : ""), "open") : null, ck.done ? chip(ck.done + "/" + ck.total + " ticked", "done") : null])]));
    })));
  };

  function checkProgress(n) {
    var total = 0, done = 0;
    SEED.checklists.forEach(function (cl) {
      var extra = S.state.extraChecks[cl.id] || [];
      cl.items.concat(extra).forEach(function (it) { total++; if (S.checked(n, cl.id, it.id)) done++; });
    });
    return { done: done, total: total };
  }

  // ------------------------------------------------------------------ milestone list
  V.milestones = function (root) {
    root.appendChild(pageHead("Milestone log", "All milestones", "Open one to see its recorded values, evidence and open items.",
      h("button.avx-btn.primary", { type: "button", onclick: V.addMilestone }, "+ Add")));
    var q = h("input.avx-input", { type: "search", placeholder: "Filter by number or title", "aria-label": "Filter milestones", style: "margin:0 0 1rem", oninput: function () { draw(); } });
    root.appendChild(q);
    var box = h("div"); root.appendChild(box);
    function draw() {
      AVX.clear(box);
      var f = q.value.trim().toLowerCase();
      S.milestones().slice().reverse().filter(function (m) { return !f || (m.id + " " + m.title).toLowerCase().indexOf(f) >= 0; }).forEach(function (m) {
        var fl = [];
        FIELDS.forEach(function (fd) {
          var tv = S.tj(m.n).fields[fd.key], sv = m.seed && m.seed.fields[fd.key] && m.seed.fields[fd.key][0];
          if (tv) fl.push(fd.label + ": " + tv); else if (sv && ["launch_count", "detection_rate", "unknown_tx", "decode_failures"].indexOf(fd.key) >= 0) fl.push(fd.label + ": " + sv.value);
        });
        box.appendChild(h("a.avx-card", { href: "#/m/" + m.n, style: "display:block;text-decoration:none;color:var(--color-fg)" }, [
          h("div.avx-row", [chip(m.id, "n"), m.seed ? filesChip() : tjChip("yours")]),
          h("h2.avx-h2", { style: "margin:.4rem 0 .2rem" }, m.title), h("p.avx-small.avx-muted", { style: "margin:0 0 .4rem" }, writtenText(m)),
          fl.length ? h("p.avx-small", { style: "margin:0" }, fl.join(" · ")) : h("p.avx-small.avx-nodata", { style: "margin:0" }, "No launch, detection or decode values in the files for this milestone")]));
      });
    }
    draw();
  };

  // ------------------------------------------------------------------ milestone detail
  var kindTab = {};
  V.milestone = function (root, n) {
    var m = S.get(n);
    if (!m) { root.appendChild(h("section.avx-card", [h("h2.avx-h2", "No milestone " + pad(n)), h("a.avx-btn", { href: "#/milestones" }, "Back to the log")])); return; }
    var all = S.milestones(), idx = all.indexOf(all.filter(function (x) { return x.n === n; })[0]);
    var prev = all[idx - 1], next = all[idx + 1], T = S.tj(n), seed = m.seed;
    root.appendChild(h("div.avx-row.between", { style: "margin:0 0 .75rem" }, [h("a.avx-btn.small", { href: "#/milestones" }, "← Log"),
      h("div.avx-row", [prev ? h("a.avx-btn.small", { href: "#/m/" + prev.n }, "← " + prev.id) : null, next ? h("a.avx-btn.small", { href: "#/m/" + next.n }, next.id + " →") : null])]));
    root.appendChild(h("div.avx-hero", [h("div.avx-row", [chip(m.id, "n"), seed ? filesChip() : tjChip("your milestone")]),
      h("h1.avx-h1", { style: "margin-top:.5rem" }, m.title),
      m.custom ? h("div.avx-acts", [h("button.avx-btn.small", { type: "button", onclick: function () { editCustom(m); } }, "Edit title / date"),
        h("button.avx-btn.small.danger", { type: "button", onclick: function () { confirmSheet("Delete milestone " + pad(n) + "?", "This removes the milestone and everything you entered for it on this device. Export first if you want a copy.", "Delete", function () { S.deleteCustom(n); location.hash = "#/milestones"; }, true); } }, "Delete")]) : null]));

    // recorded values
    var dl = h("dl", { style: "margin:0" });
    function row(label, content, editFn, extra) {
      dl.appendChild(h("div.avx-kv", [h("dt", label), h("dd", [content, extra || null, editFn ? h("div.avx-acts", [h("button.avx-btn.small.ghost", { type: "button", onclick: editFn }, "Edit")]) : null])]));
    }
    // date
    var dateNodes = [];
    if (T.written) dateNodes.push(h("div", [T.written, " ", tjChip()]));
    if (seed) dateNodes.push(h("div", [valBtn(seed.written), seed.history ? valBtn({ value: "Work window " + seed.history.window + " (research record)", src: seed.history.src, line: seed.history.line, quote: seed.history.quote }) : null]));
    else dateNodes.push(h("div", [AVX.fmtLocal(m.custom.written) || nodata()]));
    row("Date / time", dateNodes, function () { formSheet("Date / time for " + m.id, [{ name: "v", label: "Your date or time note", value: T.written, hint: seed ? "Overrides what is shown; the file value stays visible below it." : "" }], function (o) { S.setMsProp(n, "written", o.v.trim()); }); });
    // question
    var qNodes = [];
    if (T.question) qNodes.push(h("div", [T.question, " ", tjChip()]));
    if (m.custom && m.custom.question) qNodes.push(h("div", [m.custom.question, " ", tjChip()]));
    if (seed) seed.question.forEach(function (q) { qNodes.push(valBtn(q)); });
    if (!qNodes.length) qNodes.push(nodata());
    row("Research question", qNodes, function () { formSheet("Research question for " + m.id, [{ name: "v", label: "Your question", type: "textarea", value: T.question }], function (o) { S.setMsProp(n, "question", o.v.trim()); }); });
    // evidence refs
    var ev = [];
    (T.tj.evidence || []).forEach(function (e) { ev.push(entryRow(n, "evidence", e)); });
    if (seed) {
      var ref = seed.evidence_files.filter(function (e) { return e.in_report; }), rest = seed.evidence_files.filter(function (e) { return !e.in_report; });
      ev.push(h("p.avx-small.avx-muted", { style: "margin:.25rem 0" }, ref.length + " files named in the report" + (rest.length ? " · " + rest.length + " other files in the folder" : "") + " (folder: project/apexvoidx-discovery/milestone-" + pad(n) + "/)"));
      var ul = h("ul.avx-items", ref.slice(0, 12).map(function (e) { return fileRow(n, e); }));
      ev.push(ul);
      if (ref.length > 12 || rest.length) ev.push(h("details", [h("summary.avx-more", "Show all " + seed.evidence_files.length + " files"), h("ul.avx-items", seed.evidence_files.map(function (e) { return fileRow(n, e); }))]));
    }
    if (!ev.length) ev.push(nodata());
    row("Evidence files", ev, function () { addEntryForm(n, "evidence", "Add evidence file reference", "Path or name of the file", "Add the path, then a short note if useful."); });
    // field rows
    FIELDS.forEach(function (fd) {
      var tv = T.fields[fd.key], sv = seed && seed.fields[fd.key] || [], nodes = [];
      if (tv) nodes.push(h("div", [tv, " ", tjChip()]));
      sv.forEach(function (v) { nodes.push(h("div", tv ? { style: "opacity:.75" } : null, [tv ? h("span.avx-small.avx-muted", "file value: ") : null, valBtn(v)])); });
      if (!tv && !sv.length) nodes.push(nodata());
      var see = seed && seed.see_also && seed.see_also[fd.key];
      var seeNode = !sv.length && see && see.length ? h("div.avx-seealso", [h("div", "No value for this milestone in its own files. Other files say:"), see.map(function (v) { return h("div", h("button", { type: "button", onclick: function () { showSource(v, "Related value from another file"); } }, v.value + " ⓘ " + shortSrc(v))); })]) : null;
      row(fd.label, nodes, function () {
        formSheet(fd.label + " · " + m.id, [{ name: "v", label: "Your value", value: tv || "", hint: fd.hint + (sv.length ? ". The files give: " + sv.map(function (x) { return x.value; }).join("; ").slice(0, 300) : ". The files give no value; leaving this empty keeps it as “no data”."), max: 2000 }],
          function (o) { S.setField(n, fd.key, o.v.trim()); });
      }, seeNode);
    });
    // limitations
    var limNodes = [];
    (T.tj.limits || []).forEach(function (e) { limNodes.push(entryRow(n, "limits", e)); });
    if (seed) seed.limitations.forEach(function (v) { limNodes.push(h("div", valBtn(v))); });
    if (!limNodes.length) limNodes.push(nodata());
    row("Limitations", limNodes, function () { addEntryForm(n, "limits", "Add limitation", "Limitation", ""); });
    root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Recorded values"), dl]));

    // five kinds of evidence
    var cur = kindTab[n] || "verified";
    var box = h("section.avx-card", [h("h2.avx-h2", "Evidence review"), h("p.avx-small.avx-muted", { style: "margin:0 0 .75rem" }, "Five separate fields. Nothing moves between them unless you move it.")]);
    var tabs = h("div.avx-tabs", { role: "group", "aria-label": "Kind of evidence" });
    Object.keys(KIND_INFO).forEach(function (k) {
      var cnt = (seed ? seed.findings[k].length : 0) + ((T.tj[k] || []).length);
      tabs.appendChild(h("button.avx-btn.small", { type: "button", "aria-pressed": cur === k ? "true" : "false", onclick: function () { kindTab[n] = k; rerender(); } }, KIND_INFO[k].label + " (" + cnt + ")"));
    });
    box.appendChild(tabs);
    box.appendChild(h("p.avx-small.avx-muted", { style: "margin:0 0 .5rem" }, KIND_INFO[cur].tip));
    var listEl = h("ul.avx-items"), seeded = seed ? seed.findings[cur] : [], mine = T.tj[cur] || [];
    mine.forEach(function (e) { listEl.appendChild(h("li.avx-item", entryRow(n, cur, e))); });
    var shown = 8;
    seeded.slice(0, shown).forEach(function (v) { listEl.appendChild(seedItem(v)); });
    box.appendChild(listEl);
    if (seeded.length > shown) {
      var more = h("button.avx-btn.small", { type: "button", onclick: function () { seeded.slice(shown).forEach(function (v) { listEl.appendChild(seedItem(v)); }); more.remove(); } }, "Show all " + seeded.length + " from the files");
      box.appendChild(more);
    }
    if (!seeded.length && !mine.length) box.appendChild(h("p", [nodata(), seed ? " The files for this milestone have nothing under this heading." : ""]));
    box.appendChild(h("div.avx-acts", [h("button.avx-btn.primary", { type: "button", onclick: function () { addEntryForm(n, cur, "Add to " + KIND_INFO[cur].label.toLowerCase(), KIND_INFO[cur].label, KIND_INFO[cur].tip); } }, "+ Add " + (cur === "observations" ? "observation" : "item"))]));
    root.appendChild(box);

    // extras, failed runs, record summary
    if (seed && seed.extras.length) root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Other numbers in the report"), h("ul.avx-items", seed.extras.map(function (v) { return h("li.avx-item", valBtn(v)); }))]));
    if (seed && seed.failed_runs.length) root.appendChild(h("details.avx-acc", [h("summary", [h("span.sum-t", "Failed or superseded runs kept in the files (" + seed.failed_runs.length + ")")]), h("div.body", h("ul.avx-items", seed.failed_runs.map(function (v) { return h("li.avx-item", valBtn(v)); })))]));
    if (seed && seed.history) root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Record summary"), h("p.avx-small.avx-muted", { style: "margin:0 0 .4rem" }, "One-line summary from research-record/MILESTONE_HISTORY.md"),
      valBtn({ value: seed.history.topic, src: seed.history.src, line: seed.history.line, quote: seed.history.quote }), valBtn({ value: seed.history.result, src: seed.history.src, line: seed.history.line, quote: seed.history.quote })]));

    // related running-list items
    var rel = [];
    ["mismatches", "blocked", "actions"].forEach(function (ln) { S.listItems(ln).forEach(function (x) { if (x.raised_in === n || x.resolved_in === n) rel.push({ ln: ln, x: x }); }); });
    root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Running lists touching this milestone"), rel.length ? h("ul.avx-items", rel.map(function (r) {
      return h("li.avx-item", h("a", { href: "#/lists/" + r.ln, style: "text-decoration:none" }, [chip(r.ln === "mismatches" ? "mismatch" : r.ln === "blocked" ? "limitation" : "action"), " ", chip(r.x.status, r.x.status === "open" ? "open" : "done"), " ", r.x.text + (r.x.resolved_in === n && r.x.raised_in !== n ? " (resolved here)" : "")])); }))
      : h("p", [nodata(), " Nothing raised or resolved here yet."]),
      h("div.avx-acts", [h("button.avx-btn.small", { type: "button", onclick: function () { addListForm("mismatches", n); } }, "+ Mismatch"), h("button.avx-btn.small", { type: "button", onclick: function () { addListForm("blocked", n); } }, "+ Limitation"), h("button.avx-btn.small", { type: "button", onclick: function () { addListForm("actions", n); } }, "+ Next action")])]));
    // checklist progress
    var cp = checkProgress(n);
    root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Checklists"), h("p.avx-small.avx-muted", { style: "margin:0 0 .5rem" }, cp.done + " of " + cp.total + " items ticked for this milestone."),
      h("div.avx-prog", h("i", { style: "width:" + (cp.total ? (cp.done / cp.total) * 100 : 0) + "%" })), h("div.avx-acts", [h("a.avx-btn", { href: "#/checklists/" + n }, "Open checklists for " + m.id)])]));
    // notes
    var ta = h("textarea.avx-textarea", { "aria-label": "Notes for " + m.id, placeholder: "Anything else you want to remember about this milestone", onchange: function () { S.setMsProp(n, "notes", ta.value.trim()); AVX.toast("Saved"); } });
    ta.value = T.notes || "";
    root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Your notes"), ta, h("p.avx-small.avx-muted", { style: "margin:.35rem 0 0" }, "Saved when you leave the box.")]));
  };
  function seedItem(v) { return h("li.avx-item", [h("div.avx-row", { style: "margin:0 0 .15rem" }, [filesChip(), v.section ? chip(v.section.length > 46 ? v.section.slice(0, 46) + "…" : v.section) : null]), valBtn(v)]); }
  function fileRow(n, e) { return h("li.avx-item", { style: "padding:.35rem 0" }, [h("span.avx-mono", e.path), e.kind === "dir" ? h("span.avx-small.avx-muted", " · " + e.note) : e.size != null ? h("span.avx-small.avx-muted", " · " + fmtBytes(e.size)) : null, e.in_report ? " " : null, e.in_report ? chip("named in report", "files") : null]); }
  function fmtBytes(b) { return b < 1024 ? b + " B" : b < 1048576 ? (b / 1024).toFixed(1) + " KB" : (b / 1048576).toFixed(1) + " MB"; }
  function entryRow(n, kind, e) {
    return h("div", { style: "margin:.25rem 0" }, [h("div.avx-itemtext", e.text), h("div.avx-row", { style: "margin-top:.3rem" }, [tjChip(), e.ts ? h("span.avx-small.avx-muted", AVX.fmtLocal(e.ts)) : null,
      h("button.avx-btn.small.ghost", { type: "button", onclick: function () { formSheet("Edit entry", [{ name: "v", label: "Text", type: "textarea", value: e.text }], function (o) { if (!o.v.trim()) return "Text can't be empty."; S.editEntry(n, kind, e.id, o.v.trim()); }); } }, "Edit"),
      h("button.avx-btn.small.ghost.danger", { type: "button", onclick: function () { confirmSheet("Delete this entry?", e.text.slice(0, 200), "Delete", function () { S.delEntry(n, kind, e.id); }, true); } }, "Delete")])]);
  }
  function addEntryForm(n, kind, title, label, hint) {
    formSheet(title, [{ name: "v", label: label, type: "textarea", hint: hint }], function (o) { if (!o.v.trim()) return "Type something first."; S.addEntry(n, kind, o.v.trim()); AVX.toast("Saved on this device"); });
  }
  function editCustom(m) {
    formSheet("Edit " + m.id, [{ name: "title", label: "Short title", value: m.custom.title }, { name: "written", label: "Date and time (Toronto time)", type: "datetime-local", value: m.custom.written }, { name: "question", label: "Research question", type: "textarea", value: m.custom.question }],
      function (o) { if (!o.title.trim()) return "Add a short title."; S.updateCustom(m.n, { title: o.title.trim(), written: o.written, question: o.question.trim() }); });
  }

  // ------------------------------------------------------------------ compare
  V.compare = function (root) {
    root.appendChild(pageHead("Short vs long windows", "Compare windows", "Pick two windows. Bars use only the numbers in the files (or numbers you enter). A missing value is shown as “no data”, not as zero. Each bar chart has its own scale.",
      h("button.avx-btn.primary", { type: "button", onclick: function () { windowForm(null); } }, "+ Add window")));
    var wins = S.allWindows(), cmp = S.state.compare;
    function sel(id, val) {
      return h("select.avx-select", { id: id, "aria-label": id === "wa" ? "Window A" : "Window B", onchange: function () { S.setCompareWindow(id === "wa" ? "a" : "b", this.value); } },
        wins.map(function (w) { return h("option", { value: w.id, selected: w.id === val }, w.label + " (" + w.kind + ")"); }));
    }
    var A = wins.filter(function (w) { return w.id === cmp.a; })[0] || wins[0], B = wins.filter(function (w) { return w.id === cmp.b; })[0] || wins[1] || wins[0];
    root.appendChild(h("div.avx-grid.two", [h("div", [h("label.avx-label", { for: "wa" }, "Window A"), sel("wa", A.id)]), h("div", [h("label.avx-label", { for: "wb" }, "Window B"), sel("wb", B.id)])]));
    var metrics = SEED.compare.metrics.filter(function (mt) { return A.metrics[mt.key] !== undefined || B.metrics[mt.key] !== undefined; });
    function val(w, key) { var x = w.metrics[key]; return x === undefined ? null : (typeof x === "number" ? { num: x } : x); }
    // table
    var tb = h("tbody");
    metrics.forEach(function (mt) {
      function cell(w) {
        var v = val(w, mt.key), td = h("td.num");
        if (!v) { td.appendChild(nodata()); return td; }
        var n = typeof v.num === "number" ? v.num : null;
        if (w.seeded) td.appendChild(h("button.avx-val", { type: "button", style: "text-align:right", onclick: function () { showSource(Object.assign({}, v, { value: mt.label + ": " + AVX.fmtInt(n) + (mt.unit === "%" ? "%" : "") })); } }, AVX.fmtInt(n) + (mt.unit === "%" ? "%" : "")));
        else td.appendChild(document.createTextNode(AVX.fmtInt(n) + (mt.unit === "%" ? "%" : "")));
        return td;
      }
      tb.appendChild(h("tr", [h("td", mt.label), cell(A), cell(B)]));
    });
    var tbl = h("table.avx-table", [h("thead", h("tr", [h("th", "Metric"), h("th.num", A.label), h("th.num", B.label)])), tb]);
    root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Side by side"), h("div.avx-row", { style: "margin:0 0 .5rem" }, [chip("A: " + A.kind), chip("B: " + B.kind), A.seeded ? filesChip() : tjChip("yours")]), h("div.avx-tablewrap", tbl),
      h("p.avx-small.avx-muted", { style: "margin:.5rem 0 0" }, "Tap a seeded number for its file and line. “FAILED on-chain” means the transaction failed on chain; it is not a decode failure (MILESTONE_033).")]));
    // charts
    var grid = h("div.avx-grid.two");
    metrics.forEach(function (mt) {
      var a = val(A, mt.key), b = val(B, mt.key);
      grid.appendChild(h("section.avx-card.flat", [h("h3.avx-h3", mt.label), C.bars([{ label: A.label, value: a ? a.num : null }, { label: B.label, value: b ? b.num : null, tone: "b" }], mt.unit === "%" ? "%" : "")]));
    });
    if (!metrics.length) grid.appendChild(h("p", [nodata(), " These two windows have no numbers in common yet."]));
    root.appendChild(h("section", [h("h2.avx-h2", "Charts"), grid]));
    // custom windows
    if (S.state.windows.length) root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Your windows"), h("ul.avx-items", S.state.windows.map(function (w) {
      return h("li.avx-item", [h("div.avx-row.between", [h("div", [h("b", w.label), " ", chip(w.kind), " ", tjChip()]), h("div.avx-row", [h("button.avx-btn.small.ghost", { type: "button", onclick: function () { windowForm(w); } }, "Edit"),
        h("button.avx-btn.small.ghost.danger", { type: "button", onclick: function () { confirmSheet("Delete window?", w.label, "Delete", function () { S.delWindow(w.id); }, true); } }, "Delete")])])]); }))]));

    // horizons (M043)
    var hz = SEED.compare.horizons, cv = SEED.compare.coverage;
    root.appendChild(h("h2.avx-h2", { style: "margin-top:1.5rem" }, "Short vs long horizons after creation (milestone 043)"));
    root.appendChild(h("div.avx-grid.two", [
      h("section.avx-card", [h("h3.avx-h3", "Median price ratio by horizon"), C.horizon(hz),
        h("div.avx-legend", [h("span", [h("i", { style: "background:#d4b06a" }), "normal mode"]), h("span", [h("i", { style: "background:#8a7344" }), "mayhem mode"]), h("span", "n = tokens measured (normal | mayhem)")]),
        h("p.avx-small.avx-muted", { style: "margin:.5rem 0 0" }, "Descriptive only, not a predictor test (MILESTONE_043). Ratio is price at the horizon divided by the price after the creation transaction, SOL-quoted tokens.")]),
      h("section.avx-card", [h("h3.avx-h3", "How many tokens had a measured state"), C.coverage(cv),
        h("div.avx-legend", [h("span", [h("i", { style: "background:#d4b06a" }), "resolved"]), h("span", [h("i", { style: "background:#5d5a4c" }), "not yet reached"]), h("span", [h("i", { style: "background:#c47a5a" }), "unresolved (walk cap)"])]),
        h("p.avx-small.avx-muted", { style: "margin:.5rem 0 0" }, "72h and 7d: 0 resolved, 371 not yet reached (same table).")])]));
    var hb = h("tbody");
    hz.forEach(function (r) {
      hb.appendChild(h("tr", [h("td", h("button.avx-val", { type: "button", onclick: function () { showSource({ value: "Horizon " + r.horizon + ": " + r.quote, src: r.src, line: r.line, quote: r.quote }); } }, r.horizon + " ⓘ")),
        h("td.num", String(r.normal_n)), h("td.num", String(r.normal_median)), h("td.num", r.normal_p10_p90), h("td.num", String(r.normal_lt01)), h("td.num", String(r.on_pumpswap)), h("td.num", String(r.mayhem_n)), h("td.num", String(r.mayhem_median)), h("td.num", String(r.mayhem_lt01))]));
    });
    root.appendChild(h("section.avx-card", [h("h3.avx-h3", "Table behind the charts (MILESTONE_043 §2)"), h("div.avx-tablewrap", h("table.avx-table", [h("thead", h("tr", ["Horizon", "Normal n", "Median", "p10–p90", "< 0.1 SOL", "On PumpSwap", "Mayhem n", "Median", "< 0.1 SOL"].map(function (t, i) { return h("th" + (i ? ".num" : ""), t); }))), hb]))]));
  };
  var METRIC_KEYS = function () { return SEED.compare.metrics; };
  function windowForm(w) {
    var fields = [{ name: "label", label: "Window name", value: w ? w.label : "", max: 120 }, { name: "kind", label: "Short or long", type: "select", value: w ? w.kind : "short", options: [["short", "Short window"], ["long", "Long window"]] },
      { name: "milestone", label: "Milestone number (optional)", type: "number", value: w && w.milestone ? w.milestone : "", inputmode: "numeric" }];
    METRIC_KEYS().forEach(function (mt) { fields.push({ name: "m_" + mt.key, label: mt.label + " (" + mt.unit + ")", type: "number", step: "any", inputmode: "decimal", value: w && w.metrics[mt.key] !== undefined ? w.metrics[mt.key] : "", hint: "" }); });
    fields[3].hint = "Leave a metric blank for “no data”.";
    formSheet(w ? "Edit window" : "Add comparison window", fields, function (o) {
      if (!o.label.trim()) return "Give the window a name.";
      var metrics = {};
      METRIC_KEYS().forEach(function (mt) { var t = o["m_" + mt.key].trim(); if (t !== "" && isFinite(Number(t))) metrics[mt.key] = Number(t); });
      var rec = { label: o.label.trim(), kind: o.kind === "long" ? "long" : "short", milestone: parseInt(o.milestone, 10) || null, metrics: metrics };
      if (w) S.updateWindow(w.id, rec); else S.addWindow(Object.assign({ id: AVX.uid() }, rec));
    });
  }

  // ------------------------------------------------------------------ running lists
  var listState = { tab: "mismatches", filter: "open" };
  var LIST_META = {
    mismatches: { label: "Unresolved mismatches", one: "mismatch", hint: "Something that did not match, or was left unexplained.", resolve: "Mark resolved", reopen: "Reopen" },
    blocked: { label: "Blocked live-network limits", one: "limitation", hint: "A provider, rate limit or missing host that blocked or limited a live check.", resolve: "Mark worked around", reopen: "Reopen" },
    actions: { label: "Next actions", one: "action", hint: "Something still to do.", resolve: "Mark done", reopen: "Reopen" }
  };
  function addListForm(ln, n) {
    formSheet("Add " + LIST_META[ln].one, [{ name: "text", label: LIST_META[ln].label.replace(/s$/, ""), type: "textarea", hint: LIST_META[ln].hint }, { name: "m", label: "Milestone number (optional)", type: "number", value: n || "", inputmode: "numeric" }],
      function (o) { if (!o.text.trim()) return "Type something first."; S.addListItem(ln, o.text.trim(), parseInt(o.m, 10) || null); listState.tab = ln; AVX.toast("Saved on this device"); });
  }
  V.lists = function (root, which) {
    if (LIST_META[which]) listState.tab = which;
    var ln = listState.tab;
    root.appendChild(pageHead("Running lists", "What is still open", "Add, edit and resolve items. Items marked “from files” come from the milestone reports; tap them for the source. Resolving one only changes your copy.",
      h("button.avx-btn.primary", { type: "button", onclick: function () { addListForm(ln); } }, "+ Add")));
    var tabs = h("div.avx-tabs");
    Object.keys(LIST_META).forEach(function (k) {
      var items = S.listItems(k), op = items.filter(function (x) { return x.status === "open"; }).length;
      tabs.appendChild(h("button.avx-btn", { type: "button", "aria-pressed": ln === k ? "true" : "false", onclick: function () { listState.tab = k; history.replaceState(null, "", "#/lists/" + k); rerender(); } }, LIST_META[k].label + " (" + op + ")"));
    });
    root.appendChild(tabs);
    var fl = h("div.avx-tabs");
    [["open", "Open"], ["resolved", "Resolved"], ["all", "All"]].forEach(function (f) { fl.appendChild(h("button.avx-btn.small", { type: "button", "aria-pressed": listState.filter === f[0] ? "true" : "false", onclick: function () { listState.filter = f[0]; rerender(); } }, f[1])); });
    root.appendChild(fl);
    var items = S.listItems(ln).filter(function (x) { return listState.filter === "all" || x.status === listState.filter; });
    var ul = h("ul.avx-items");
    items.forEach(function (x) { ul.appendChild(listRow(ln, x)); });
    root.appendChild(h("section.avx-card", [items.length ? ul : h("p", [nodata(), " Nothing " + (listState.filter === "all" ? "here yet." : listState.filter + " in this list.")])]));
  };
  function listRow(ln, x) {
    var meta = LIST_META[ln], sd = x.seeded;
    var kids = [h("div.avx-row", { style: "margin:0 0 .25rem" }, [sd ? filesChip() : tjChip(), x.raised_in ? chip("raised M" + pad(x.raised_in), "n") : null, chip(x.status === "open" ? "open" : (ln === "blocked" ? "worked around" : ln === "actions" ? "done" : "resolved"), x.status === "open" ? "open" : "done"),
      x.resolved_in && x.status === "resolved" && !x.edited ? chip("in M" + pad(x.resolved_in), "n") : null, x.edited ? chip("edited") : null]),
      h("div.avx-itemtext", x.text)];
    if (sd) {
      kids.push(h("div", h("button.avx-more", { type: "button", onclick: function () { showSource(sd.statement, "Where this item comes from"); } }, "Source ⓘ " + shortSrc(sd.statement))));
      if (sd.resolution && x.status === "resolved") kids.push(h("div.avx-note", [h("div", "What the files say resolved it:"), valBtn(sd.resolution)]));
      if (sd.note) kids.push(h("div.avx-note", sd.note));
    }
    if (x.note) kids.push(h("div.avx-note", [h("span.chip.tj", "your note"), " ", x.note]));
    var acts = [h("button.avx-btn.small", { type: "button", onclick: function () { S.updateListItem(ln, x.id, { status: x.status === "open" ? "resolved" : "open" }); } }, x.status === "open" ? meta.resolve : meta.reopen),
      h("button.avx-btn.small.ghost", { type: "button", onclick: function () {
        formSheet("Edit " + meta.one, [{ name: "text", label: "Text", type: "textarea", value: x.text }, { name: "note", label: "Your note", type: "textarea", value: x.note }],
          function (o) { if (!o.text.trim()) return "Text can't be empty."; S.updateListItem(ln, x.id, { text: o.text.trim(), note: o.note.trim() }); }); } }, "Edit")];
    if (!sd) acts.push(h("button.avx-btn.small.ghost.danger", { type: "button", onclick: function () { confirmSheet("Delete this " + meta.one + "?", x.text.slice(0, 200), "Delete", function () { S.deleteListItem(ln, x.id); }, true); } }, "Delete"));
    else if (x.edited) acts.push(h("button.avx-btn.small.ghost", { type: "button", onclick: function () { S.resetSeededListItem(ln, x.id); } }, "Restore from files"));
    kids.push(h("div.avx-acts", acts));
    return h("li.avx-item" + (x.status === "resolved" ? ".resolved" : ""), kids);
  }

  // ------------------------------------------------------------------ checklists
  var ckState = { only: false };
  V.checklists = function (root, nArg) {
    var ms = S.milestones(), n = nArg && S.get(nArg) ? nArg : ms[ms.length - 1].n;
    var m = S.get(n);
    root.appendChild(pageHead("Reusable checklists", "Check a milestone", "The items are what the milestone files actually check. Ticks are saved per milestone; “Reset” clears one list for that milestone only."));
    var sel = h("select.avx-select", { "aria-label": "Milestone", onchange: function () { location.hash = "#/checklists/" + this.value; } }, ms.slice().reverse().map(function (x) { return h("option", { value: x.n, selected: x.n === n }, x.id + " · " + x.title.slice(0, 60)); }));
    var cp = checkProgress(n);
    root.appendChild(h("section.avx-card", [h("label.avx-label", { for: "ck-ms" }, "Milestone"), (sel.id = "ck-ms", sel),
      h("div.avx-row.between", { style: "margin-top:.75rem" }, [h("span", cp.done + " of " + cp.total + " ticked"), h("button.avx-btn.small.danger", { type: "button", onclick: function () { confirmSheet("Reset all checklists for " + m.id + "?", "Clears every tick for this milestone. Other milestones keep theirs.", "Reset all", function () { S.resetAllChecklists(n); }, true); } }, "Reset all for " + m.id)]),
      h("div.avx-prog", { style: "margin-top:.5rem" }, h("i", { style: "width:" + (cp.total ? (cp.done / cp.total) * 100 : 0) + "%" })),
      m.seed ? h("label.avx-row", { style: "margin-top:.75rem;gap:.6rem" }, [h("input", { type: "checkbox", checked: ckState.only, onchange: function () { ckState.only = this.checked; rerender(); } }), h("span.avx-small", "Only items this milestone's own file checks")]) : null]));
    SEED.checklists.forEach(function (cl, ci) {
      var extra = S.state.extraChecks[cl.id] || [];
      var visible = cl.items.filter(function (it) { return !(ckState.only && m.seed) || it.checked_in.indexOf(n) >= 0; });
      var done = cl.items.concat(extra).filter(function (it) { return S.checked(n, cl.id, it.id); }).length, tot = cl.items.length + extra.length;
      var det = h("details.avx-acc", { open: ci === 0 || done > 0 ? true : null }, [h("summary", [h("div", [h("span.sum-t", cl.title), h("div.avx-small.avx-muted", done + " of " + tot + " ticked")])])]);
      var body = h("div.body", [h("p.avx-small.avx-muted", { style: "margin:0 0 .4rem" }, cl.intro)]);
      visible.forEach(function (it) {
        var id = "ck-" + cl.id + "-" + it.id, here = it.checked_in.indexOf(n) >= 0;
        body.appendChild(h("div.avx-check", [h("input", { type: "checkbox", id: id, checked: S.checked(n, cl.id, it.id), onchange: function () { S.setChecked(n, cl.id, it.id, this.checked); } }),
          h("label", { for: id }, [it.text, h("div.avx-row", { style: "margin-top:.3rem" }, [here ? chip("checked in this milestone's file", "files") : null, it.checked_in.length ? h("span.avx-small.avx-muted", "files: " + it.checked_in.map(function (x) { return "M" + pad(x); }).join(", ")) : h("span.avx-small.avx-muted", "see source")])]),
          h("button.avx-btn.small.ghost", { type: "button", "aria-label": "Sources for: " + it.text, onclick: function () { openSheet(it.text, it.sources.map(function (s) { return sourceBlock(s, s.m ? "Milestone " + pad(s.m) : "Research record"); })); } }, "ⓘ")]));
      });
      if (!visible.length) body.appendChild(h("p", [nodata(), " This milestone's file has no checks in this list."]));
      extra.forEach(function (it) {
        var id = "ck-" + cl.id + "-" + it.id;
        body.appendChild(h("div.avx-check", [h("input", { type: "checkbox", id: id, checked: S.checked(n, cl.id, it.id), onchange: function () { S.setChecked(n, cl.id, it.id, this.checked); } }), h("label", { for: id }, [it.text, h("div.avx-row", { style: "margin-top:.3rem" }, tjChip())]),
          h("button.avx-btn.small.ghost.danger", { type: "button", "aria-label": "Remove item", onclick: function () { S.delCheckItem(cl.id, it.id); } }, "✕")]));
      });
      body.appendChild(h("div.avx-acts", [h("button.avx-btn.small", { type: "button", onclick: function () { formSheet("Add checklist item to " + cl.title, [{ name: "t", label: "Item", max: 400, hint: "Appears for every milestone." }], function (o) { if (!o.t.trim()) return "Type the item."; S.addCheckItem(cl.id, o.t.trim()); }); } }, "+ Add item"),
        h("button.avx-btn.small.danger", { type: "button", onclick: function () { S.resetChecklist(n, cl.id); AVX.toast(cl.title + " reset for " + m.id); } }, "Reset this list for " + m.id)]));
      det.appendChild(body); root.appendChild(det);
    });
  };

  // ------------------------------------------------------------------ data
  V.data = function (root) {
    root.appendChild(pageHead("Your data", "Export, import and sources", "Your entries live in this browser's storage. Export a JSON file to back them up or move them to another device."));
    var st = S.state, bytes = S.bytes();
    var status = h("p.avx-small", { style: "margin:0 0 .75rem" }, S.persisted ? "Saved on this device · " + (bytes ? (bytes / 1024).toFixed(1) + " KB" : "nothing saved yet") + " · " + S.tjCount() + " entries" : "Browser storage is not available, so entries will be lost when you close the tab. Export often.");
    var file = h("input.avx-input", { type: "file", accept: "application/json,.json", id: "imp-file", "aria-label": "Choose an export file" });
    var area = h("textarea.avx-textarea", { id: "imp-text", placeholder: "…or paste exported JSON here", "aria-label": "Paste exported JSON" });
    var msg = h("p.avx-small", { id: "imp-msg", style: "min-height:1.2rem;margin:.5rem 0 0;color:var(--avx-copper)" }, "");
    function review(text) {
      var r = S.parseImport(text);
      if (r.error) { msg.textContent = r.error; return; }
      msg.textContent = "";
      var sm = r.summary;
      openSheet("Import this file?", [h("p", { style: "line-height:1.5" }, "Found " + sm.custom + " milestone(s) of yours, entries for " + sm.ms + " milestone(s), " + sm.windows + " comparison window(s)" + (sm.exported_at ? ", exported " + sm.exported_at : "") + "."),
        h("div.avx-acts", [h("button.avx-btn.primary", { type: "button", onclick: function () { S.applyImport(r.state, "merge"); closeSheet(); AVX.toast("Merged into your entries"); } }, "Merge with what is here"),
          h("button.avx-btn.danger", { type: "button", onclick: function () { S.applyImport(r.state, "replace"); closeSheet(); AVX.toast("Replaced your entries"); } }, "Replace everything")]),
        h("p.avx-small.avx-muted", { style: "margin-top:.6rem" }, "Merge keeps what is already here and adds what is new. Replace swaps your entries for the file's. The seeded record is unaffected.")]);
    }
    file.addEventListener("change", function () { var f = file.files && file.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { review(String(rd.result)); }; rd.onerror = function () { msg.textContent = "Could not read that file."; }; rd.readAsText(f); });
    root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Backup"), status,
      h("div.avx-acts", { style: "margin:0 0 1rem" }, [h("button.avx-btn.primary", { type: "button", id: "btn-export", onclick: function () { AVX.download("apexvoidx-workspace-" + AVX.nowToronto().slice(0, 10) + ".json", S.exportText()); AVX.toast("Exported"); } }, "Export JSON"),
        h("button.avx-btn", { type: "button", id: "btn-copy-export", onclick: function () { copyText(S.exportText()); } }, "Copy JSON")]),
      h("h3.avx-h3", "Import"), file, h("div", { style: "margin-top:.6rem" }, area),
      h("div.avx-acts", h("button.avx-btn", { type: "button", id: "btn-import-text", onclick: function () { if (!area.value.trim()) { msg.textContent = "Paste the JSON first."; return; } review(area.value); } }, "Check pasted JSON")), msg,
      h("hr", { style: "border-color:var(--color-line);margin:1rem 0" }),
      h("button.avx-btn.danger", { type: "button", onclick: function () { confirmSheet("Remove all of your entries?", "This clears your milestones, edits, ticks, lists and windows on this device. The seeded record stays. Export first if you want a copy.", "Remove my entries", function () { S.resetAll(); AVX.toast("Your entries were removed"); }, true); } }, "Remove all my entries")]));
    // seed info
    var dev = SEED.milestones.reduce(function (a, m) { return a + Object.keys(m.fields).filter(function (k) { return m.fields[k].length; }).length; }, 0), tot = SEED.milestones.length * 8;
    root.appendChild(h("section.avx-card", [h("h2.avx-h2", "What was seeded"), h("p", { style: "line-height:1.5" }, SEED.milestones.length + " milestones (032 to 044) from MILESTONE_032.md to MILESTONE_044.md and the files beside them. " + dev + " of " + tot + " recorded fields have a value in the files; the rest show “no data”."),
      h("p.avx-small.avx-muted", "Read from the live research folder (project/apexvoidx-discovery/). The archive snapshot was compared: see the differences below."),
      h("h3.avx-h3", { style: "margin-top:1rem" }, "Status codes used in the files"), valBtn(SEED.status_codes)]));
    root.appendChild(h("details.avx-acc", [h("summary", h("span.sum-t", "Live folder vs archive snapshot (" + SEED.differences.length + ")")), h("div.body", h("ul.avx-items", SEED.differences.map(function (d) { return h("li.avx-item", [h("div.avx-itemtext", d.text), chip(d.kind), d.source ? valBtn(d.source) : null]); })))]));
    root.appendChild(h("details.avx-acc", [h("summary", h("span.sum-t", "Places where the files disagree or correct each other (" + SEED.conflicts.length + ")")), h("div.body", h("ul.avx-items", SEED.conflicts.map(function (c) { return h("li.avx-item", [h("div.avx-itemtext", c.text), c.sources.map(function (s) { return valBtn(s); })]); })))]));
    root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Privacy"), h("p", { style: "line-height:1.5" }, "This page makes no network requests. Fonts, styles and the seeded record are files next to it. It has no wallet connection and no trading features, and nothing you enter leaves this browser unless you export it yourself.")]));
  };

  // ------------------------------------------------------------------ search
  V.search = function (q) {
    q = q.trim().toLowerCase(); var out = [];
    if (q.length < 2) return out;
    function hit(t) { return t && String(t).toLowerCase().indexOf(q) >= 0; }
    S.milestones().forEach(function (m) {
      if (hit(m.id + " " + m.title)) out.push({ t: m.id + " · " + m.title, k: "milestone", href: "#/m/" + m.n });
      if (m.seed) {
        Object.keys(m.seed.findings).forEach(function (k) { m.seed.findings[k].forEach(function (v) { if (hit(v.value)) out.push({ t: v.value, k: m.id + " " + KIND_INFO[k].label.toLowerCase(), href: "#/m/" + m.n }); }); });
        Object.keys(m.seed.fields).forEach(function (k) { m.seed.fields[k].forEach(function (v) { if (hit(v.value)) out.push({ t: v.value, k: m.id + " " + k.replace(/_/g, " "), href: "#/m/" + m.n }); }); });
        m.seed.limitations.forEach(function (v) { if (hit(v.value)) out.push({ t: v.value, k: m.id + " limitation", href: "#/m/" + m.n }); });
      }
      var T = S.tj(m.n);
      Object.keys(T.tj || {}).forEach(function (k) { (T.tj[k] || []).forEach(function (e) { if (hit(e.text)) out.push({ t: e.text, k: m.id + " your " + k, href: "#/m/" + m.n }); }); });
      Object.keys(T.fields || {}).forEach(function (k) { if (hit(T.fields[k])) out.push({ t: T.fields[k], k: m.id + " your " + k.replace(/_/g, " "), href: "#/m/" + m.n }); });
    });
    ["mismatches", "blocked", "actions"].forEach(function (ln) { S.listItems(ln).forEach(function (x) { if (hit(x.text) || hit(x.note)) out.push({ t: x.text, k: LIST_META[ln].one, href: "#/lists/" + ln }); }); });
    return out.slice(0, 40);
  };
})();
