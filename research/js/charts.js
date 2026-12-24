/* Small charts drawn from seeded or entered numbers only. A missing value is drawn as the words "no data", never as a zero bar. */
(function () {
  "use strict";
  var AVX = window.AVX, h = AVX.h, NS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, kids) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { e.appendChild(c); });
    return e;
  }
  function stext(x, y, t, attrs) { var e = svg("text", Object.assign({ x: x, y: y }, attrs || {})); e.textContent = AVX.mask(t); return e; }
  var C = (AVX.charts = {});

  // rows: [{label, value:number|null, text?:string, tone?:"b"}]
  C.bars = function (rows, unit) {
    var max = 0;
    rows.forEach(function (r) { if (typeof r.value === "number" && r.value > max) max = r.value; });
    return h("div.avx-bars", rows.map(function (r) {
      var has = typeof r.value === "number";
      var pct = has && max > 0 ? Math.max(1.5, (r.value / max) * 100) : 0;
      return h("div.avx-bar", [
        h("span.nm", { title: r.label }, r.label),
        h("div.tr", [
          has ? h("div.fi" + (r.tone === "b" ? ".b" : ""), { style: "width:" + pct + "%" }) : null,
          h("span.vl" + (has ? "" : ".nd"), has ? (r.text || AVX.fmtInt(r.value) + (unit ? " " + unit : "")) : "no data")
        ])
      ]);
    }));
  };

  // Work-time chart from the research record's work windows (minutes after midnight, PM).
  C.gantt = function (items) {
    var A = 14 * 60, B = 22 * 60, R = B - A;
    var wrap = h("div.avx-gantt", { role: "img", "aria-label": "Work windows of each milestone on 8 December, 2 PM to 10 PM Toronto time" });
    var axis = h("div.avx-gantt-axis");
    [14, 16, 18, 20, 22].forEach(function (hr) {
      axis.appendChild(h("span", { style: "left:" + ((hr * 60 - A) / R) * 100 + "%" }, (hr > 12 ? hr - 12 : hr) + " PM"));
    });
    wrap.appendChild(axis);
    items.forEach(function (it) {
      var track = h("div.track");
      [14, 16, 18, 20].forEach(function (hr) { track.appendChild(h("i.grid", { style: "left:" + ((hr * 60 - A) / R) * 100 + "%" })); });
      if (it.range) {
        var l = Math.max(0, (it.range[0] - A) / R) * 100, w = Math.max(0.6, ((it.range[1] - it.range[0]) / R) * 100);
        track.appendChild(h("div.bar", { style: "left:" + l + "%;width:" + w + "%", title: it.title }));
      }
      wrap.appendChild(h("a.avx-gantt-row", { href: it.href, "aria-label": it.title }, [h("span.lab", it.label), track]));
    });
    return wrap;
  };

  // Grouped vertical bars: normal-mode vs mayhem-mode median price ratio at each horizon (M043 table).
  C.horizon = function (rows) {
    var W = 360, H = 220, L = 34, T = 14, Bt = 52, pw = W - L - 8, ph = H - T - Bt, ymax = 1.1;
    var s = svg("svg", { class: "avx-svg", viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Median price ratio by horizon, normal mode versus mayhem mode" });
    [0, 0.25, 0.5, 0.75, 1].forEach(function (v) {
      var y = T + ph - (v / ymax) * ph;
      s.appendChild(svg("line", { class: "gl", x1: L, x2: W - 8, y1: y, y2: y }));
      s.appendChild(stext(L - 6, y + 4, String(v), { "text-anchor": "end" }));
    });
    var gw = pw / rows.length;
    rows.forEach(function (r, i) {
      var cx = L + gw * i + gw / 2, bw = Math.min(30, gw / 3);
      [[r.normal_median, -bw - 2, "#d4b06a", "normal"], [r.mayhem_median, 2, "#8a7344", "mayhem"]].forEach(function (b) {
        var hgt = (b[0] / ymax) * ph;
        s.appendChild(svg("rect", { x: cx + b[1], y: T + ph - hgt, width: bw, height: hgt, fill: b[2], rx: 2 }));
        s.appendChild(stext(cx + b[1] + bw / 2, T + ph - hgt - 4, String(b[0]), { "text-anchor": "middle", style: "font-size:10px;fill:#f6f1e6" }));
      });
      s.appendChild(stext(cx, H - 32, r.horizon, { "text-anchor": "middle", style: "fill:#f6f1e6;font-size:12px" }));
      s.appendChild(stext(cx, H - 18, "n " + r.normal_n + " | " + r.mayhem_n, { "text-anchor": "middle", style: "font-size:10px" }));
    });
    return s;
  };

  // Stacked coverage bars per horizon: resolved / not yet reached / unresolved (M043 table).
  C.coverage = function (rows) {
    var max = 0; rows.forEach(function (r) { max = Math.max(max, r.ok + r.not_yet + r.unresolved); });
    return h("div.avx-bars", rows.map(function (r) {
      var tot = r.ok + r.not_yet + r.unresolved;
      function seg(v, bg) { return h("div", { style: "height:100%;width:" + (v / max) * 100 + "%;background:" + bg, title: String(v) }); }
      return h("div.avx-bar", [
        h("span.nm", r.horizon),
        h("div.tr", { style: "display:flex" }, [seg(r.ok, "linear-gradient(90deg,#8a7344,#d4b06a)"), seg(r.not_yet, "#5d5a4c"), seg(r.unresolved, "#c47a5a"),
          h("span.vl", { style: "left:.4rem" }, r.ok + " resolved · " + r.not_yet + " not yet · " + r.unresolved + " unresolved")])
      ]);
    }));
  };
})();
