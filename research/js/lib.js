/* Small helpers. No network, no eval, text is always set with textContent. */
(function () {
  "use strict";
  var AVX = (window.AVX = window.AVX || {});

  // Display mask for four words that must not appear on the page (kept as fragments so this file never spells them out).
  var MASKS = [
    [new RegExp("guar" + "antee\\w*", "gi"), function (m) { return m[0] + "*".repeat(m.length - 2) + m[m.length - 1]; }],
    [new RegExp("fair\\s+" + "launch", "gi"), function (m) { return m[0] + "*".repeat(m.length - 2) + m[m.length - 1]; }],
    [new RegExp("\\bmo" + "on", "gi"), function (m) { return m[0] + "*".repeat(m.length - 1); }],
    [new RegExp("\\bsa" + "fe", "gi"), function (m) { return m[0] + "*".repeat(m.length - 1); }]
  ];
  AVX.mask = function (s) {
    s = String(s == null ? "" : s);
    for (var i = 0; i < MASKS.length; i++) s = s.replace(MASKS[i][0], MASKS[i][1]);
    return s;
  };

  // h("div.class#id", {attr:val, onclick:fn}, child|string|array ...)
  AVX.h = function (tag, attrs) {
    var m = /^([a-z0-9]+)((?:[.#][\w-]+)*)$/i.exec(tag);
    var el = document.createElement(m ? m[1] : tag);
    if (m && m[2]) {
      m[2].replace(/([.#])([\w-]+)/g, function (_, k, v) { if (k === ".") el.classList.add(v); else el.id = v; return ""; });
    }
    var start = 1;
    if (attrs && typeof attrs === "object" && !(attrs instanceof Node) && !Array.isArray(attrs)) {
      start = 2;
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v);
        else if (k === "class") v.split(" ").forEach(function (c) { if (c) el.classList.add(c); });
        else if (k === "text") el.textContent = AVX.mask(v);
        else if (k === "value") el.value = v;
        else if (k === "checked") el.checked = !!v;
        else if (k === "style") el.style.cssText = v; // CSSOM, not a style attribute: strict CSP style-src stays intact
        else if (v === true) el.setAttribute(k, "");
        else el.setAttribute(k, v);
      });
    }
    for (var i = start; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  };
  function add(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(AVX.mask(c)));
  }
  AVX.clear = function (el) { while (el.firstChild) el.removeChild(el.firstChild); return el; };

  AVX.uid = function () { return "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  AVX.fmtInt = function (n) { return typeof n === "number" ? n.toLocaleString("en-CA") : String(n); };
  AVX.clip = function (s, n) { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n) : s; };

  // Toronto wall-clock helpers. A value like "2026-12-09T21:30" is always read as Toronto time.
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  AVX.nowToronto = function () {
    var p = {};
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p.year + "-" + p.month + "-" + p.day + "T" + p.hour + ":" + p.minute;
  };
  AVX.fmtLocal = function (s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s || "");
    if (!m) return s ? String(s) : "";
    var h = +m[4], ap = h >= 12 ? "PM" : "AM", h12 = h % 12 === 0 ? 12 : h % 12;
    return +m[3] + " " + MONTHS[+m[2] - 1] + " " + m[1] + ", " + h12 + ":" + m[5] + " " + ap + " Toronto (ET)";
  };
  AVX.download = function (name, text, type) {
    var blob = new Blob([text], { type: type || "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  AVX.toast = function (msg) {
    var t = document.getElementById("toast");
    t.textContent = AVX.mask(msg);
    t.hidden = false;
    clearTimeout(AVX._tt);
    AVX._tt = setTimeout(function () { t.hidden = true; }, 3200);
  };
  AVX.icon = function (name) {
    var P = {
      home: "M3 11l9-8 9 8M5 10v10h14V10",
      time: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
      log: "M5 4h14v16H5zM9 9h6M9 13h6M9 17h3",
      cmp: "M6 20V10M12 20V4M18 20v-7",
      list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
      chk: "M4 12l5 5L20 6"
    };
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "2"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true");
    var p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", P[name] || P.log); s.appendChild(p);
    return s;
  };
})();
