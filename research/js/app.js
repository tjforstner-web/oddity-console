/* Router, header, search, boot. */
(function () {
  "use strict";
  var AVX = window.AVX, h = AVX.h, S = AVX.store, V = AVX.views;
  var NAV = [["#/", "Overview", "home"], ["#/timeline", "Timeline", "time"], ["#/milestones", "Milestones", "log"], ["#/compare", "Compare", "cmp"], ["#/lists", "Lists", "list"], ["#/checklists", "Checklists", "chk"], ["#/data", "Data", null]];
  var TAB = [["#/", "Home", "home"], ["#/timeline", "Timeline", "time"], ["#/milestones", "Log", "log"], ["#/compare", "Compare", "cmp"], ["#/lists", "Lists", "list"], ["#/checklists", "Checks", "chk"]];
  var lastRoute = "";

  function route() {
    var hash = location.hash || "#/";
    var parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    return { hash: hash, name: parts[0] || "", arg: parts[1] || "" };
  }
  function section(name) {
    return { "": "#/", timeline: "#/timeline", milestones: "#/milestones", m: "#/milestones", compare: "#/compare", lists: "#/lists", checklists: "#/checklists", data: "#/data" }[name] || "#/";
  }
  function buildNav() {
    var d = document.getElementById("nav-desktop"), m = document.getElementById("nav-mobile"), t = document.getElementById("tabbar");
    [d, m, t].forEach(AVX.clear);
    d.classList.add("avx-nav");
    NAV.forEach(function (n) {
      d.appendChild(h("a", { href: n[0], "data-nav": n[0] }, n[1]));
      m.appendChild(h("a", { class: "block rounded-md px-2 py-3 text-fg no-underline", href: n[0], "data-nav": n[0], onclick: function () { toggleMenu(false); } }, n[1]));
    });
    TAB.forEach(function (n) { t.appendChild(h("a", { href: n[0], "data-nav": n[0] }, [AVX.icon(n[2]), h("span", n[1])])); });
  }
  function markNav(cur) {
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      if (a.getAttribute("data-nav") === cur) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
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
    markNav(section(r.name));
    V.ribbon(document.getElementById("ribbon"));
    if (S.error) root.insertBefore(h("section.avx-card", [h("p", S.error)]), root.firstChild);
    if (same) { window.scrollTo(0, y); if (active) { var el = document.getElementById(active); if (el && el.focus) el.focus({ preventScroll: true }); } }
    else { window.scrollTo(0, 0); document.title = "ApexVoidX™ research workspace"; }
    lastRoute = r.hash;
  };

  function boot() {
    S.load();
    buildNav();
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
    document.querySelector("[data-skip]").addEventListener("click", function (e) { e.preventDefault(); var c = document.getElementById("content"); c.focus(); c.scrollIntoView(); });
    AVX.render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
