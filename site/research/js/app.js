/* Router, header, search, boot. */
(function () {
  "use strict";
  var AVX = window.AVX, h = AVX.h, S = AVX.store, V = AVX.views;
  /* The workspace is an isolated Experimental archive. Within it, Core
     means the shortest safe archive path; Advanced and Experimental tools
     are progressively disclosed and never feed the public claim grader. */
  var CORE_NAV = [["#/", "Overview", "home"], ["#/milestones", "Milestones", "log"]];
  var ADVANCED_NAV = [["#/timeline", "Timeline", "time"], ["#/lists", "Lists", "list"], ["#/checklists", "Checklists", "chk"], ["#/data", "Data", null]];
  var EXPERIMENTAL_NAV = [["#/compare", "Compare", "cmp"]];
  var TAB = [["#/", "Overview", "home"], ["#/milestones", "Milestones", "log"]];
  var lastRoute = "";
  var writerState = "pending";

  function applyWriterControlState() {
    var writable = writerState === "writer";
    var controls = document.querySelectorAll(
      "#content button.avx-btn, #content input, #content textarea, #content select, " +
      "#sheet button.avx-btn, #sheet input, #sheet textarea, #sheet select"
    );
    Array.prototype.forEach.call(controls,function (control) {
      if (control.id === "btn-export" || control.id === "btn-copy-export") {
        var exportStale = writerState === "refreshing";
        control.disabled = exportStale;
        if (exportStale) control.setAttribute("aria-disabled","true");
        else control.removeAttribute("aria-disabled");
        return;
      }
      if (!control.hasAttribute("data-writer-original-disabled"))
        control.setAttribute("data-writer-original-disabled",String(!!control.disabled));
      var disabled = control.getAttribute("data-writer-original-disabled") === "true" ||
        !writable;
      control.disabled = disabled;
      if (disabled) control.setAttribute("aria-disabled","true");
      else control.removeAttribute("aria-disabled");
    });
  }

  function route() {
    var hash = location.hash || "#/";
    var parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    return { hash: hash, name: parts[0] || "", arg: parts[1] || "" };
  }
  function section(name) {
    return { "": "#/", timeline: "#/timeline", milestones: "#/milestones", m: "#/milestones", compare: "#/compare", lists: "#/lists", checklists: "#/checklists", data: "#/data" }[name] || "#/";
  }
  function makeNavLink(n, closeMenu, mobile) {
    var attrs = { href: n[0], "data-nav": n[0] };
    if (mobile) attrs.class = "avx-mobile-nav-link";
    if (closeMenu) attrs.onclick = function () { toggleMenu(false); };
    return h("a", attrs, n[1]);
  }
  function appendLayer(root, label, maturity, items, closeMenu, mobile) {
    var links = h("div.avx-nav-group-links", items.map(function (n) {
      return makeNavLink(n, closeMenu, mobile);
    }));
    var tag = h("span.avx-nav-maturity", maturity);
    var group = h("details.avx-nav-group", {
      "data-nav-layer": label.toLowerCase()
    }, [h("summary", [h("span", label), tag]), links]);
    root.appendChild(group);
  }
  function buildNav() {
    var d = document.getElementById("nav-desktop"), m = document.getElementById("nav-mobile"), t = document.getElementById("tabbar");
    [d, m, t].forEach(AVX.clear);
    d.classList.add("avx-nav");
    d.appendChild(h("span.avx-nav-section", "Core"));
    CORE_NAV.forEach(function (n) {
      d.appendChild(makeNavLink(n, false, false));
      m.appendChild(makeNavLink(n, true, true));
    });
    m.insertBefore(h("span.avx-nav-section", "Core"), m.firstChild);
    appendLayer(d, "Advanced", "BETA", ADVANCED_NAV, false, false);
    appendLayer(m, "Advanced", "BETA", ADVANCED_NAV, true, true);
    appendLayer(d, "Experimental", "EXPERIMENTAL", EXPERIMENTAL_NAV, false, false);
    appendLayer(m, "Experimental", "EXPERIMENTAL", EXPERIMENTAL_NAV, true, true);
    TAB.forEach(function (n) { t.appendChild(h("a", { href: n[0], "data-nav": n[0] }, [AVX.icon(n[2]), h("span", n[1])])); });
  }
  function markNav(cur) {
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      var active = a.getAttribute("data-nav") === cur;
      if (active) {
        a.setAttribute("aria-current", "page");
        var group = a.closest("details[data-nav-layer]");
        if (group) group.open = true;
      } else a.removeAttribute("aria-current");
    });
  }
  function toggleMenu(open) {
    var b = document.getElementById("btn-menu"), m = document.getElementById("nav-mobile");
    if (open === undefined) open = m.hidden;
    m.hidden = !open; b.setAttribute("aria-expanded", open ? "true" : "false");
  }

  AVX.render = function () {
    var r = route(), root = document.getElementById("content");
    var same = lastRoute === r.hash, y = window.scrollY, active = document.activeElement && document.activeElement.id;
    AVX.clear(root);
    try {
      if (r.name === "") V.overview(root);
      else if (r.name === "timeline") V.timeline(root);
      else if (r.name === "milestones") V.milestones(root);
      else if (r.name === "m") V.milestone(root, parseInt(r.arg, 10) || 0);
      else if (r.name === "compare") V.compare(root);
      else if (r.name === "lists") V.lists(root, r.arg);
      else if (r.name === "checklists") V.checklists(root, parseInt(r.arg, 10) || 0);
      else if (r.name === "data") V.data(root);
      else V.overview(root);
    } catch (e) {
      root.appendChild(h("section.avx-card", [h("h2.avx-h2", "Something went wrong drawing this page"), h("p.avx-muted", String(e && e.message)), h("a.avx-btn", { href: "#/" }, "Back to the overview")]));
      if (window.console) console.error(e);
    }
    applyWriterControlState();
    markNav(section(r.name));
    V.ribbon(document.getElementById("ribbon"));
    if (S.error) root.insertBefore(h("section.avx-card", [h("p", S.error)]), root.firstChild);
    if (same) { window.scrollTo(0, y); if (active) { var el = document.getElementById(active); if (el && el.focus) el.focus({ preventScroll: true }); } }
    else { window.scrollTo(0, 0); document.title = "ApexVoidX™ research workspace"; }
    lastRoute = r.hash;
  };

  function updateWriterStatus(state) {
    writerState = state && state.state || "unsupported";
    var status = document.getElementById("writer-status");
    if (!status) return;
    status.textContent = state.state === "writer"
      ? "This tab is the active browser-local writer. Other same-origin tabs are read-only."
      : state.state === "reader"
        ? "This tab is read-only. Another tab is the active writer."
        : state.state === "refreshing"
          ? "Writer ownership changed. This tab is reloading to refresh its saved state before editing is enabled."
          : state.state === "unsupported"
            ? "Safe writer election is unavailable. This workspace is read-only."
            : "Writer election is pending. Editing is disabled.";

    status.setAttribute("data-writer-state",state.state);
    applyWriterControlState();
  }

  function boot() {
    S.load();
    buildNav();
    var election = window.ApexVoidXWriterElectionInstance;
    if (election && typeof election.subscribe === "function") {
      election.subscribe(updateWriterStatus);
      election.whenReady().then(updateWriterStatus).catch(function () {
        updateWriterStatus({state:"unsupported"});
      });
    } else {
      updateWriterStatus({state:"unsupported"});
    }
    var ribbon = document.getElementById("ribbon"); ribbon.setAttribute("data-open", "0");
    S.onChange(function () { AVX.render(); });
    window.addEventListener("hashchange", function () { toggleMenu(false); AVX.render(); });
    document.getElementById("btn-menu").addEventListener("click", function () { toggleMenu(); });
    var sbtn = document.getElementById("btn-search"), sbox = document.getElementById("site-search"), sin = document.getElementById("search-input"), sres = document.getElementById("search-results");
    function toggleSearch(open) { if (open === undefined) open = sbox.hidden; sbox.hidden = !open; sbtn.setAttribute("aria-expanded", open ? "true" : "false"); if (open) sin.focus(); }
    sbtn.addEventListener("click", function () { toggleSearch(); });
    sin.addEventListener("input", function () {
      AVX.clear(sres);
      var rs = V.search(sin.value);
      if (sin.value.trim().length >= 2 && !rs.length) sres.appendChild(h("li", { class: "avx-small avx-muted" }, "No matches."));
      rs.forEach(function (x) { sres.appendChild(h("li", { style: "padding:.4rem 0;border-bottom:1px solid var(--color-line)" }, h("a", { href: x.href, style: "text-decoration:none", onclick: function () { toggleSearch(false); } }, [h("span.chip", x.k), " ", x.t.length > 140 ? x.t.slice(0, 140) + "…" : x.t]))); });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "")) { e.preventDefault(); toggleSearch(true); }
      if (e.key === "Escape" && !sbox.hidden) toggleSearch(false);
    });
    var sheet = document.getElementById("sheet");
    sheet.addEventListener("click", function (e) { if (e.target === sheet) sheet.close(); });
    if (typeof MutationObserver === "function") {
      var sheetObserver = new MutationObserver(applyWriterControlState);
      sheetObserver.observe(sheet,{childList:true,subtree:true});
    }
    document.querySelector("[data-skip]").addEventListener("click", function (e) { e.preventDefault(); var c = document.getElementById("content"); c.focus(); c.scrollIntoView(); });
    AVX.render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
