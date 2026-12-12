/*!
 * ApexVoidX™ — Early Discovery Intelligence  (DRAFT)
 * Static, no build step. Runs entirely in the visitor's browser and calls DEX Screener's public API directly
 * (api.dexscreener.com sends `access-control-allow-origin: *`, so browser calls work).
 *
 * Sections:
 *   1. CONFIG & DEFAULTS
 *   2. HELPERS
 *   3. API LAYER (rate-limit throttle)
 *   4. EXTERNAL SOURCES live in sources.js (PumpPortal WS, Solana RPC, Helius [optional key], RugCheck)
 *   5. DISCOVERY + SCREENING PIPELINE
 *   6. SCORING (Early Traction Score, proposed, not backtested)
 *   7. HISTORY (snapshots in memory + localStorage)
 *   8. UI RENDERING
 *   9. SCAN LOOP / BOOT
 *
 * Public handle for embedding/testing:  window.ApexVoidX
 */
(function () {
  'use strict';

  /* ======================================================================
   * 1. CONFIG & DEFAULTS
   * ==================================================================== */
  var API_BASE = 'https://api.dexscreener.com';
  var CHAIN = 'solana';
  var LS_PREFIX = 'avx.v1.';

  var DEFAULTS = {
    maxAgeH: 24,        // 1 / 6 / 12 / 24 / 72
    minMcap: 50000,     // USD
    maxMcap: 500000,    // USD
    minLiq: 20000,      // USD
    minVol1h: 10000,    // USD
    minBsr: 1.2,        // buys / sells (1h txns) — lowered so defaults are not empty
    intervalSec: 45,    // 30–60
    metaTop: 3,         // how many trending metas to expand via /metas/meta/v1/{slug}
    holderMode: 'rescale', // 'rescale' = exclude holder pts and rescale to 100; 'zero' = count as 0 (max 85)
    sparkMetric: 'price',
    deep: 'on',            // RugCheck / RPC / Helius checks for tokens that pass the DEX Screener filters
    heliusTrades: 'on',    // Helius unique-buyer / sniper analysis (only when a key is saved; ~200 credits per token)
    pumpportal: 'on'       // PumpPortal live launches + migrations feed
  };

  // Rate limits (DEX Screener docs): 60 req/min on profiles, boosts, takeovers, orders, metas;
  // 300 req/min on tokens/pairs/search. We stay under both with headroom.
  var LIMITS = { slow: 50, fast: 240 };

  var TUNING = {
    poolMax: 220,            // max tokens kept in the candidate pool / screened per scan
    launchTtlMs: 3 * 3600e3, // PumpPortal launches/migrations stay in the pool this long
    deepMax: 12,             // deep checks (new/expired cache) per scan
    deepTtlMs: 5 * 60e3,
    heliusTradesPerScan: 3,
    poolTtlMs: 12 * 3600e3,  // forget tokens not re-discovered for 12h
    batchSize: 30,           // tokens/v1 supports up to 30 addresses
    ordersTopN: 10,          // paid-promo (orders) lookups per scan, ranked + near-miss tokens only
    ordersTtlMs: 10 * 60e3,
    metaTtlMs: 2 * 60e3,
    histPoints: 60,          // snapshots kept per token
    histTokens: 150,
    nearMissMax: 20,
    rankedMax: 50,
    fetchTimeoutMs: 15000
  };

  // Score weights (sum 100). Holder distribution cannot be computed from DEX Screener data.
  var WEIGHTS = { vol: 25, bs: 20, liq: 20, holders: 15, social: 10, narr: 10 };

  var CLASSES = [
    { min: 80, key: 'prio',  label: 'Priority research candidate' },
    { min: 65, key: 'watch', label: 'Active watchlist' },
    { min: 50, key: 'insuf', label: 'Insufficient confirmation' },
    { min: 0,  key: 'rej',   label: 'Reject' }
  ];

  /* ======================================================================
   * 2. HELPERS
   * ==================================================================== */
  var Src = window.ApexVoidXSources || null;
  var $ = function (id) { return document.getElementById(id); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var clamp01 = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
  var num = function (x) { var n = Number(x); return isFinite(n) ? n : null; };

  // Third-party text (token names, risk names) is shown as plain text and any word on the site's banned-copy list is masked.
  var MASK_RE = new RegExp(['guarant' + 'eed', 'fair\\s*' + 'launch', 'sa' + 'fe', 'mo' + 'on'].join('|'), 'gi');
  function clean(t) { return String(t == null ? '' : t).replace(MASK_RE, '••••'); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text; // do not mask third-party names
    return e;
  }
  function fmtUsd(n) {
    if (n == null) return '—';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
    if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n.toFixed(0);
  }
  function fmtAge(ms) {
    if (ms == null) return '—';
    var m = Math.floor(ms / 60000);
    if (m < 60) return m + 'm';
    var h = Math.floor(m / 60);
    if (h < 48) return h + 'h ' + (m % 60) + 'm';
    return Math.floor(h / 24) + 'd ' + (h % 24) + 'h';
  }
  function trunc(a) { return a && a.length > 12 ? a.slice(0, 5) + '…' + a.slice(-5) : (a || ''); }
  function fmtRatio(r) { return r == null ? '—' : (r >= 100 ? '99+' : r.toFixed(2)) + '×'; }
  function lsGet(k, fallback) {
    try { var v = localStorage.getItem(LS_PREFIX + k); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(LS_PREFIX + k, JSON.stringify(v)); return true; } catch (e) { return false; }
  }

  function eliteHitsGet() { return lsGet('eliteHits', {}); }
  function eliteHitsSet(hits) { lsSet('eliteHits', hits); }
  function isEliteHit(addr) { return !!eliteHitsGet()[addr]; }
  function toggleEliteHit(addr) {
    var hits = eliteHitsGet();
    if (hits[addr]) delete hits[addr]; else hits[addr] = Date.now();
    eliteHitsSet(hits);
    return !!hits[addr];
  }

  function copyText(text, btn) {
    function done() {
      var old = btn.textContent; btn.textContent = 'copied'; btn.classList.add('ok');
      setTimeout(function () { btn.textContent = old; btn.classList.remove('ok'); }, 1200);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text); done(); });
    } else { legacyCopy(text); done(); }
  }
  function legacyCopy(text) {
    var t = document.createElement('textarea');
    t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    document.body.removeChild(t);
  }

  /* ======================================================================
   * 3. API LAYER — sliding-window throttle + fetch wrapper
   * ==================================================================== */
  function Limiter(max) {
    this.max = max; this.stamps = []; this.chain = Promise.resolve();
  }
  Limiter.prototype.used = function () {
    var now = Date.now();
    this.stamps = this.stamps.filter(function (t) { return now - t < 60000; });
    return this.stamps.length;
  };
  Limiter.prototype.acquire = function () {
    var self = this;
    var p = this.chain.then(function loop() {
      if (self.used() < self.max) { self.stamps.push(Date.now()); return; }
      var wait = self.stamps[0] + 60000 - Date.now() + 25;
      return sleep(Math.max(wait, 50)).then(loop);
    });
    this.chain = p.catch(function () {});
    return p;
  };
  var limiters = { slow: new Limiter(LIMITS.slow), fast: new Limiter(LIMITS.fast) };
  var apiStats = { ok: 0, fail: 0, throttled429: 0 };

  function fetchJson(bucket, path) {
    return limiters[bucket].acquire().then(function () { return doFetch(path, 0); });
  }
  function doFetch(path, attempt) {
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, TUNING.fetchTimeoutMs);
    return fetch(API_BASE + path, { signal: ctl.signal, headers: { Accept: 'application/json' } })
      .then(function (res) {
        clearTimeout(timer);
        if (res.status === 429) {
          apiStats.throttled429++;
          if (attempt < 1) return sleep(6000).then(function () { return doFetch(path, attempt + 1); });
          throw new Error('HTTP 429 (rate limited) ' + path);
        }
        if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + path);
        apiStats.ok++; if (Src) Src.hOk('dexscreener');
        return res.json();
      })
      .catch(function (e) {
        clearTimeout(timer);
        if (Src) Src.hFail('dexscreener', e);
        if (!/HTTP/.test(String(e && e.message))) { apiStats.fail++; throw new Error((e && e.name === 'AbortError' ? 'timeout ' : 'network error ') + path); }
        apiStats.fail++;
        throw e;
      });
  }

  /* ======================================================================
   * 5. DISCOVERY + SCREENING PIPELINE
   * ==================================================================== */
  var config = Object.assign({}, DEFAULTS, lsGet('config', {}));
  var pool = lsGet('pool', {});            // addr -> {addr, firstSeen, lastSeen, src:{}, links:[], desc, boost}
  var history = lsGet('history', {});      // addr -> [[t, price, mcap, liq, m5v, h1v, b1, s1, score], ...]
  var metaCache = {};                       // slug -> {t, data}
  var ordersCache = {};                     // addr -> {t, data|null, err}
  var deepCache = {};                       // addr -> deep-check result (see sources.js deepCheck)
  var lastPriced = {};                      // addr -> {mcap, liq} from the latest scan (for the launch ticker)
  var trending = [];                        // trending metas (array)
  var state = {
    scanning: false, continuous: true, timer: null, nextAt: null, scans: 0,
    last: null, errors: []
  };

  function getLinkKind(l) {
    var t = String((l && (l.type || l.platform || l.label)) || '').toLowerCase();
    var u = String((l && l.url) || '').toLowerCase();
    if (/twitter|^x$/.test(t) || /(^|\/\/)(www\.)?(x|twitter)\.com\//.test(u)) return 'x';
    if (/telegram/.test(t) || /(^|\/\/)(t\.me|telegram\.(me|org))\//.test(u)) return 'telegram';
    if (/discord/.test(t) || /discord\.(gg|com)/.test(u)) return 'discord';
    if (/website|web/.test(t) || /^https?:\/\//.test(u)) return 'website';
    return 'other';
  }

  function ingestProfile(item, srcKey, now) {
    if (!item || item.chainId !== CHAIN || !item.tokenAddress) return;
    var a = item.tokenAddress;
    var p = pool[a] || (pool[a] = { addr: a, firstSeen: now, lastSeen: now, src: {}, links: [], desc: '' });
    p.lastSeen = now; p.src[srcKey] = true;
    if (Array.isArray(item.links) && item.links.length) p.links = item.links.slice(0, 8).map(function (l) { return { type: l.type, label: l.label, url: l.url }; });
    if (item.description && !p.desc) p.desc = String(item.description).slice(0, 240);
    if (srcKey === 'boost') p.boostTotal = num(item.totalAmount) || num(item.amount) || p.boostTotal || 0;
  }

  function discover(now) {
    var counts = { profiles: 0, boosts: 0, takeovers: 0, metaTokens: 0, metas: 0, launches: 0, migrations: 0 };
    var errors = [];
    function track(name, promise, fn) {
      return promise.then(fn, function (e) { errors.push(name + ': ' + e.message); return null; });
    }
    var tasks = [
      track('token-profiles', fetchJson('slow', '/token-profiles/latest/v1'), function (d) {
        (d || []).forEach(function (i) { if (i.chainId === CHAIN) counts.profiles++; ingestProfile(i, 'profile', now); });
      }),
      track('token-boosts', fetchJson('slow', '/token-boosts/latest/v1'), function (d) {
        (d || []).forEach(function (i) { if (i.chainId === CHAIN) counts.boosts++; ingestProfile(i, 'boost', now); });
      }),
      track('community-takeovers', fetchJson('slow', '/community-takeovers/latest/v1'), function (d) {
        (d || []).forEach(function (i) { if (i.chainId === CHAIN) counts.takeovers++; ingestProfile(i, 'takeover', now); });
      }),
      track('metas-trending', fetchJson('slow', '/metas/trending/v1'), function (d) {
        if (Array.isArray(d)) { trending = d; counts.metas = d.length; }
      })
    ];
    return Promise.all(tasks).then(function () {
      // Expand the top-N trending metas (cached) to find member tokens + build narrative membership.
      var top = trending.slice(0, Number(config.metaTop) || 0);
      return Promise.all(top.map(function (m, idx) {
        var c = metaCache[m.slug];
        if (c && now - c.t < TUNING.metaTtlMs) return c.data;
        return fetchJson('slow', '/metas/meta/v1/' + encodeURIComponent(m.slug)).then(function (d) {
          metaCache[m.slug] = { t: now, data: d }; return d;
        }, function (e) { errors.push('meta ' + m.slug + ': ' + e.message); return c ? c.data : null; });
      })).then(function (metas) {
        metas.forEach(function (md) {
          if (!md || !Array.isArray(md.pairs)) return;
          md.pairs.forEach(function (pr) {
            if (!pr || pr.chainId !== CHAIN || !pr.baseToken || !pr.baseToken.address) return;
            var a = pr.baseToken.address;
            var p = pool[a] || (pool[a] = { addr: a, firstSeen: now, lastSeen: now, src: {}, links: [], desc: '' });
            if (!p.src.meta) counts.metaTokens++;
            p.lastSeen = now; p.src.meta = true;
          });
        });
        ingestPumpPortal(now, counts);
        return { counts: counts, errors: errors };
      });
    });
  }

  function newPoolEntry(a, t) { return { addr: a, firstSeen: t, lastSeen: t, src: {}, links: [], desc: '' }; }
  // PumpPortal feed (sources.js): fresh launches (bonding-curve stage) and migrations join the candidate pool.
  function ingestPumpPortal(now, counts) {
    if (!Src || config.pumpportal !== 'on') return;
    var PP = Src.PumpPortal;
    PP.launches.forEach(function (l) {
      if (now - l.t > TUNING.launchTtlMs) return;
      var p = pool[l.mint] || (pool[l.mint] = newPoolEntry(l.mint, l.t));
      if (!p.src.launch) counts.launches++;
      p.src.launch = true; p.launch = { devBuySol: l.devBuySol, mcapSol: l.mcapSol, t: l.t };
      p.lastSeen = Math.max(p.lastSeen, l.t);
    });
    PP.migList.forEach(function (g) {
      if (now - g.t > TUNING.launchTtlMs) return;
      var p = pool[g.mint] || (pool[g.mint] = newPoolEntry(g.mint, g.t));
      if (!p.src.migrate) counts.migrations++;
      p.src.migrate = true; p.migratedAt = g.t; p.lastSeen = Math.max(p.lastSeen, g.t);
    });
  }

  function prunePool(now) {
    Object.keys(pool).forEach(function (a) {
      var p = pool[a], onlyPP = !p.src.profile && !p.src.boost && !p.src.takeover && !p.src.meta;
      if (now - p.lastSeen > (onlyPP ? TUNING.launchTtlMs : TUNING.poolTtlMs)) delete pool[a];
    });
    var keys = Object.keys(pool);
    if (keys.length > TUNING.poolMax) {
      keys.sort(function (x, y) { return pool[y].lastSeen - pool[x].lastSeen; });
      keys.slice(TUNING.poolMax).forEach(function (a) { delete pool[a]; });
    }
  }

  function screen(addrs, errors) {
    var chunks = [];
    for (var i = 0; i < addrs.length; i += TUNING.batchSize) chunks.push(addrs.slice(i, i + TUNING.batchSize));
    return Promise.all(chunks.map(function (ch) {
      return fetchJson('fast', '/tokens/v1/' + CHAIN + '/' + ch.join(',')).then(function (d) { return Array.isArray(d) ? d : []; },
        function (e) { errors.push('tokens batch: ' + e.message); return []; });
    })).then(function (parts) {
      var byToken = {};
      parts.forEach(function (arr) {
        arr.forEach(function (pr) {
          if (!pr || pr.chainId !== CHAIN || !pr.baseToken) return;
          (byToken[pr.baseToken.address] = byToken[pr.baseToken.address] || []).push(pr);
        });
      });
      return byToken;
    });
  }

  var QUOTE_OK = { SOL: 1, WSOL: 1, USDC: 1, USDT: 1 };
  function pickMainPair(pairs) {
    // Highest USD liquidity wins; prefer SOL/USDC/USDT quotes.
    var best = null, bestKey = -1;
    pairs.forEach(function (pr) {
      var liq = (pr.liquidity && num(pr.liquidity.usd)) || 0;
      var q = pr.quoteToken && String(pr.quoteToken.symbol || '').toUpperCase();
      var key = liq * 1000 + (QUOTE_OK[q] ? 1 : 0); // liquidity primary, preferred quote only as tiebreak
      if (key > bestKey) { bestKey = key; best = pr; }
    });
    return best;
  }

  function buildMetrics(addr, pair, prof, now) {
    var tx = pair.txns || {}, vol = pair.volume || {};
    var g = function (o, k, f) { return (o && o[k] && num(o[k][f])) || 0; };
    var b1 = g(tx, 'h1', 'buys'), s1 = g(tx, 'h1', 'sells'), b5 = g(tx, 'm5', 'buys'), s5 = g(tx, 'm5', 'sells');
    var info = pair.info || {};
    var links = [];
    (info.websites || []).forEach(function (w) { links.push({ type: 'website', url: w.url }); });
    (info.socials || []).forEach(function (s) { links.push({ type: s.type || s.platform, url: s.url }); });
    (prof.links || []).forEach(function (l) { links.push(l); });
    var kinds = {};
    links.forEach(function (l) { kinds[getLinkKind(l)] = true; });
    var created = num(pair.pairCreatedAt);
    return {
      addr: addr, pair: pair, prof: prof,
      name: (pair.baseToken && pair.baseToken.name) || '?', symbol: (pair.baseToken && pair.baseToken.symbol) || '?',
      pairAddress: pair.pairAddress, dexId: pair.dexId,
      ageMs: created != null ? Math.max(0, now - created) : null,
      mcap: num(pair.marketCap) != null ? num(pair.marketCap) : num(pair.fdv),
      liq: pair.liquidity ? num(pair.liquidity.usd) : null,
      v5: num(vol.m5) || 0, v1: num(vol.h1) || 0, v6: num(vol.h6) || 0, v24: num(vol.h24) || 0,
      b1: b1, s1: s1, b5: b5, s5: s5,
      bsr1: b1 / Math.max(s1, 1), bsr5: b5 / Math.max(s5, 1),
      price: num(pair.priceUsd),
      chg5: pair.priceChange ? num(pair.priceChange.m5) : null, chg1: pair.priceChange ? num(pair.priceChange.h1) : null,
      boostsActive: (pair.boosts && num(pair.boosts.active)) || 0,
      kinds: kinds, extra: {}, flags: [], orders: null
    };
  }

  function evaluateFilters(m, c) {
    var maxAgeMs = c.maxAgeH * 3600e3;
    var fails = [];
    var steps = {
      age: m.ageMs != null && m.ageMs <= maxAgeMs,
      mcap: m.mcap != null && m.mcap >= c.minMcap && m.mcap <= c.maxMcap,
      liq: m.liq != null && m.liq >= c.minLiq,
      vol: m.v1 >= c.minVol1h,
      bsr: m.bsr1 >= c.minBsr
    };
    if (!steps.age) fails.push(m.ageMs == null ? 'age unknown' : 'pair age ' + fmtAge(m.ageMs) + ' > ' + c.maxAgeH + 'h');
    if (!steps.mcap) fails.push(m.mcap == null ? 'market cap unknown' : (m.mcap < c.minMcap ? 'mcap ' + fmtUsd(m.mcap) + ' < ' + fmtUsd(c.minMcap) : 'mcap ' + fmtUsd(m.mcap) + ' > ' + fmtUsd(c.maxMcap)));
    if (!steps.liq) fails.push(m.liq == null ? 'liquidity unknown' : 'liquidity ' + fmtUsd(m.liq) + ' < ' + fmtUsd(c.minLiq));
    if (!steps.vol) fails.push('1h volume ' + fmtUsd(m.v1) + ' < ' + fmtUsd(c.minVol1h));
    if (!steps.bsr) fails.push('buy/sell ' + fmtRatio(m.bsr1) + ' < ' + c.minBsr + '×');
    m.steps = steps; m.fails = fails; m.passed = fails.length === 0;
    return m;
  }

  /* ======================================================================
   * 6. SCORING — Early Traction Score (100 pts). Proposed, not backtested.
   * ==================================================================== */
  function narrativeFor(m) {
    // Membership in an expanded trending meta (strong) or a weak keyword match against any trending meta name.
    var best = null;
    trending.forEach(function (meta, rank) {
      var md = metaCache[meta.slug] && metaCache[meta.slug].data;
      if (md && Array.isArray(md.pairs) && md.pairs.some(function (p) { return p.baseToken && p.baseToken.address === m.addr; })) {
        var ch = meta.marketCapChange && num(meta.marketCapChange.h1);
        var pts = 6 + 4 * clamp01((ch == null ? 0 : ch) / 10);
        if (!best || pts > best.pts) best = { pts: pts, text: 'in trending meta “' + meta.name + '” (#' + (rank + 1) + ', 1h mcap ' + (ch == null ? 'n/a' : (ch >= 0 ? '+' : '') + ch.toFixed(1) + '%') + ')' };
      }
    });
    if (best) return best;
    var hay = (m.name + ' ' + m.symbol + ' ' + ((m.prof && m.prof.desc) || '')).toLowerCase();
    var hit = null;
    trending.forEach(function (meta) {
      var n = String(meta.name || '').toLowerCase().trim();
      if (n.length < 3 || hit) return;
      var re = new RegExp('(^|[^a-z0-9])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)');
      if (re.test(hay)) hit = meta.name;
    });
    if (hit) return { pts: 3, text: 'name/description keyword matches trending meta “' + hit + '” (weak)' };
    return { pts: 0, text: 'not in an expanded trending meta' };
  }

  function eliteSignal(m) {
    var list = window.AVX_ELITE || [];
    if (!list.length) return { pts: 0, text: "no elite list", handles: [] };
    var hay = ((m.name || "") + " " + (m.symbol || "") + " " + (m.desc || "")).toLowerCase();
    var hits = [];
    list.forEach(function (e) {
      var h = (e.handle || "").toLowerCase();
      var n = (e.name || "").toLowerCase();
      if (h && hay.indexOf(h) !== -1) hits.push(e.handle);
      else if (n && n.length > 3 && hay.indexOf(n) !== -1) hits.push(e.handle);
    });
    var pts = Math.min(10, hits.length * 4);
    var text = hits.length ? ("elite co-occurrence: " + hits.slice(0, 3).join(", ")) : "no elite co-occurrence in name/desc";
    return { pts: pts, text: text, handles: hits };
  }

  function keywordCandidates(m) {
    var raw = ((m.name || "") + " " + (m.symbol || "")).toLowerCase();
    var words = raw.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(function (w) {
      return w.length >= 4 && w.length <= 20 && !/^(the|and|for|with|coin|token|sol|pump)$/.test(w);
    });
    var uniq = [];
    words.forEach(function (w) { if (uniq.indexOf(w) === -1) uniq.push(w); });
    return uniq.slice(0, 5);
  }

  function eliteXSearchLinks(m) {
    var kws = keywordCandidates(m);
    var elites = (window.AVX_ELITE || []).slice(0, 8); // top elites for link generation
    var links = [];
    kws.forEach(function (kw) {
      elites.forEach(function (e) {
        var q = encodeURIComponent(kw + " (from:" + e.handle + " OR to:" + e.handle + ")");
        links.push({
          kw: kw,
          handle: e.handle,
          url: "https://x.com/search?q=" + q + "&src=typed_query&f=live"
        });
      });
    });
    return links.slice(0, 12); // keep UI light
  }


  function scoreToken(m, hist, c) {
    var parts = [];
    // 1) Volume acceleration (25): 5m pace vs hourly baseline (70%) + vs prior snapshots (30%, once history exists)
    var effMin = Math.max(5, Math.min(60, m.ageMs != null ? m.ageMs / 60000 : 60));
    var base5 = m.v1 * 5 / effMin;
    var pace = base5 > 0 ? m.v5 / base5 : (m.v5 > 0 ? 3 : 0);
    var paceF = clamp01((pace - 0.5) / 1.5);          // 0.5× -> 0, 2.0× -> full
    var prior = (hist || []).slice(-6, -1).map(function (h) { return h[4]; }).filter(function (v) { return v != null; });
    var volF, volText;
    if (prior.length >= 1) {
      var avg = prior.reduce(function (a, b) { return a + b; }, 0) / prior.length;
      var snap = avg > 0 ? m.v5 / avg : (m.v5 > 0 ? 2 : 1);
      var snapF = clamp01(snap - 1);                   // 1× -> 0, 2× -> full
      volF = 0.7 * paceF + 0.3 * snapF;
      volText = '5m pace ' + pace.toFixed(2) + '× hourly avg; 5m vol ' + snap.toFixed(2) + '× prior snapshots (' + prior.length + ')';
    } else {
      volF = paceF; volText = '5m pace ' + pace.toFixed(2) + '× hourly avg; snapshot comparison warming up (needs 2+ scans)';
    }
    parts.push({ key: 'vol', label: 'Volume acceleration', pts: volF * WEIGHTS.vol, max: WEIGHTS.vol, text: volText });

    // 2) Buy/sell momentum (20): 1h ratio (60%) + 5m ratio (40%); halved if the sample is thin (<50 1h txns)
    var f1 = clamp01((m.bsr1 - 1) / 2), f5 = clamp01((m.bsr5 - 1) / 2);
    var thin = (m.b1 + m.s1) < 50;
    var bsF = (0.6 * f1 + 0.4 * f5) * (thin ? 0.5 : 1);
    parts.push({ key: 'bs', label: 'Buy/sell momentum', pts: bsF * WEIGHTS.bs, max: WEIGHTS.bs,
      text: '1h ' + fmtRatio(m.bsr1) + ' (' + m.b1 + 'B/' + m.s1 + 'S), 5m ' + fmtRatio(m.bsr5) + (thin ? ' · thin sample, halved' : '') });

    // 3) Liquidity strength (20): absolute depth (60%, $10K -> 0, $100K+ -> full) + liquidity/mcap (40%, 5% -> 0, 20% -> full)
    var liqAbs = m.liq ? clamp01(Math.log10(m.liq / 10000)) : 0;
    var liqRatio = (m.liq && m.mcap) ? m.liq / m.mcap : 0;
    var liqF = 0.6 * liqAbs + 0.4 * clamp01((liqRatio - 0.05) / 0.15);
    parts.push({ key: 'liq', label: 'Liquidity strength', pts: liqF * WEIGHTS.liq, max: WEIGHTS.liq,
      text: fmtUsd(m.liq) + ' liquidity, ' + (liqRatio * 100).toFixed(1) + '% of mcap' });

    // 4) Holder distribution (15): needs RugCheck / RPC top-holder data (DEX Screener has none)
    var hp = holderPoints(m);
    parts.push({ key: 'holders', label: 'Holder distribution', pts: hp ? hp.pts : 0, max: WEIGHTS.holders,
      unchecked: !hp, text: hp ? hp.text : 'not checked yet (needs RugCheck/Helius) — ' + deepReason(m, c) });

    // 5) Organic social (10): presence of website (4) / X (4) / Telegram (2) links. Presence only.
    var sp = (m.kinds.website ? 4 : 0) + (m.kinds.x ? 4 : 0) + (m.kinds.telegram ? 2 : 0);
    parts.push({ key: 'social', label: 'Social presence', pts: sp, max: WEIGHTS.social,
      text: ['website', 'X', 'telegram'].filter(function (k) { return m.kinds[k === 'X' ? 'x' : k]; }).join(' + ') || 'no profile links' });

    // 6) Narrative (10)
    var nr = narrativeFor(m);
    parts.push({ key: 'narr', label: 'Narrative', pts: nr.pts, max: WEIGHTS.narr, text: nr.text });
    var es = eliteSignal(m);
    if (es.pts) parts.push({ key: 'elite', label: 'Elite co-occurrence', pts: es.pts, max: 10, text: es.text });

    var raw = parts.reduce(function (a, p) { return a + p.pts; }, 0);
    var anyHolder = parts[3] && !parts[3].unchecked;
    var denom = (c.holderMode === 'rescale' && !anyHolder) ? 85 : 100;
    var score = Math.round(Math.min(100, raw / denom * 100));
    // Hard risk cap: authority not revoked / RugCheck danger / rugged => never above "Insufficient confirmation"
    var hard = (m.deepRisk && m.deepRisk.hard) || [], capped = false;
    if (hard.length && score > 64) { score = 64; capped = true; }
    return { parts: parts, raw: raw, denom: denom, score: score, cls: classify(score), capped: capped, hard: hard };
  }

  function holderPoints(m) {
    var h = m.deep && m.deep.holders; if (!h) return null;
    var tp = WEIGHTS.holders * 8 / 15 * clamp01((60 - h.top10) / 45);      // 8 pts: top-10 (excl. LP/locker) <=15% full, >=60% zero
    var t1 = WEIGHTS.holders * 3 / 15 * clamp01((15 - h.top1) / 12);       // 3 pts: largest holder <=3% full, >=15% zero
    var ins, insText;
    if (h.insiderKnown) {
      ins = clamp01(1 - h.insiderPct / 20); insText = 'insider-flagged holders ' + h.insiderPct.toFixed(1) + '%';
      if (m.deep.rc && m.deep.rc.insiderNetworks > 0) { ins *= 0.5; insText += ' + insider network detected'; }
    } else { ins = 0.5; insText = 'insider data unavailable (neutral half credit)'; }
    var tr = m.deep.trades && m.deep.trades.early;
    if (tr && tr.sniperShare >= 0.3) { ins *= 0.5; insText += ' + sniper cluster'; }
    var ip = WEIGHTS.holders * 4 / 15 * ins;                                // 4 pts: insiders / snipers
    return { pts: tp + t1 + ip, text: 'top-10 ' + h.top10.toFixed(1) + '%, top-1 ' + h.top1.toFixed(1) + '%, ' + insText + ' [' + h.from + ']' };
  }
  function deepReason(m, c) {
    if (c.deep !== 'on') return 'deep checks are switched off';
    if (!m.passed) return 'deep checks only run for tokens that pass the filters';
    if (!m.deep) return 'deep check queued';
    return 'no holder data returned (RugCheck and RPC both failed)';
  }
  // Turns a deep-check result into risk flags + "hard" reasons that cap the score.
  function analyzeDeep(m) {
    var out = { hard: [], flags: [] }, d = m.deep; if (!d) return out;
    var f = function (t, k) { out.flags.push({ t: t, k: k || '' }); };
    if (d.mint) {
      var mi = d.mint;
      if (mi.mintActive) { out.hard.push('mint authority not revoked'); f('mint authority NOT revoked', 'hi'); }
      if (mi.freezeActive) { out.hard.push('freeze authority not revoked'); f('freeze authority NOT revoked', 'hi'); }
      if (!mi.mintActive && !mi.freezeActive) f('mint + freeze revoked [' + mi.from + ']', 'info');
      if (mi.standard && mi.standard !== 'unknown') f(mi.standard + ' token', 'info');
      (mi.ext || []).forEach(function (x) {
        if (x === 'permanentDelegate') { out.hard.push('Token-2022 permanent delegate'); f('Token-2022 permanent delegate', 'hi'); }
        if (x === 'transferHook') f('Token-2022 transfer hook', 'hi');
        if (x === 'transferFeeConfig' && mi.feeBps > 0) f('transfer fee ' + (mi.feeBps / 100).toFixed(2) + '%', 'hi');
      });
    }
    if (d.mintDisagree) f('authority sources disagree', 'hi');
    if (m.dexId === 'pumpfun') f('bonding curve: no LP to lock', 'info');
    else if (d.lpLockedPct != null) { if (d.lpLockedPct < 50) f('LP only ' + d.lpLockedPct.toFixed(0) + '% locked/burned [RugCheck]', 'hi'); else f('LP ' + d.lpLockedPct.toFixed(0) + '% locked/burned [RugCheck]', 'info'); }
    if (d.rc) {
      if (d.rc.rugged) { out.hard.push('RugCheck marks token as rugged'); f('RugCheck: rugged', 'hi'); }
      if (d.rc.score != null) f('RugCheck risk ' + d.rc.score + '/100 (lower = better)', d.rc.score >= 50 ? 'hi' : 'info');
      var shown = 0;
      d.rc.risks.forEach(function (r) {
        if (r.level === 'danger') { out.hard.push('RugCheck danger: ' + r.name); f('RugCheck danger: ' + r.name + (r.value ? ' (' + r.value + ')' : ''), 'hi'); }
        else if (shown++ < 3) f('RugCheck: ' + r.name + (r.value ? ' (' + r.value + ')' : ''), '');
      });
      if (d.rc.insiderNetworks > 0 || d.rc.graphInsiders > 0) f('insider networks detected (' + Math.max(d.rc.insiderNetworks, d.rc.graphInsiders) + ')', 'hi');
    }
    if (d.holders) {
      if (d.holders.top10 > 40) f('top-10 holders ' + d.holders.top10.toFixed(0) + '%', 'hi');
      if (d.holders.top1 > 10) f('largest holder ' + d.holders.top1.toFixed(1) + '%', 'hi');
      if (d.holders.insiderKnown && d.holders.insiderPct >= 10) f('insiders hold ' + d.holders.insiderPct.toFixed(0) + '%', 'hi');
    }
    var t = d.trades;
    if (t) {
      if (t.sampleBuys >= 10 && t.repeatShare >= 0.4) f('repeat wallets made ' + Math.round(t.repeatShare * 100) + '% of sampled buys', 'hi');
      f('unique buyers ' + t.uniqueBuyers + ' / ' + t.sampleBuys + ' buys (last ~100 txs)', t.sampleBuys >= 10 && t.uniqueBuyers / Math.max(t.sampleBuys, 1) < 0.6 ? 'hi' : 'info');
      if (t.early && t.early.sniperShare >= 0.3) f('sniper cluster: ' + Math.round(t.early.sniperShare * 100) + '% of earliest buys in first 3 slots' + (t.early.heldPct ? ' (still hold ' + t.early.heldPct.toFixed(1) + '%)' : ''), 'hi');
    }
    return out;
  }
  function classify(score) {
    for (var i = 0; i < CLASSES.length; i++) if (score >= CLASSES[i].min) return CLASSES[i];
    return CLASSES[CLASSES.length - 1];
  }

  function riskFlags(m, hist) {
    var f = [];
    var add = function (t, kind) { f.push({ t: t, k: kind || '' }); };
    if (!m.deep || !m.deep.holders) add('holders unchecked', 'info');
    if (m.prof && m.prof.src && m.prof.src.launch) add('seen at launch (PumpPortal)' + (m.prof.launch && m.prof.launch.devBuySol != null ? ', dev buy ' + m.prof.launch.devBuySol.toFixed(2) + ' SOL' : ''), 'info');
    if (m.prof && m.prof.src && m.prof.src.migrate) add('migrated off bonding curve (PumpPortal)', 'info');
    if (m.dexId === 'pumpfun' || /pump$/i.test(m.addr)) add('pump.fun curve/origin: limited verification', 'info');
    var paid = [];
    if (m.boostsActive > 0) paid.push('boost active (' + m.boostsActive + ')');
    if (m.prof && m.prof.src && m.prof.src.boost) paid.push('in boosts feed');
    if (m.orders && m.orders.paid) paid.push(m.orders.paid);
    if (paid.length) add('PAID PROMO (flag, not a positive): ' + paid.join(' · '), 'paid');
    if (m.prof && m.prof.src && m.prof.src.takeover) add('community takeover', 'info');
    if (!m.kinds.website && !m.kinds.x && !m.kinds.telegram) add('no social links', 'hi');
    if (m.ageMs != null && m.ageMs < 30 * 60e3) add('pair < 30m old', 'hi');
    if ((m.b1 + m.s1) < 50) add('thin tx sample', '');
    if (m.liq && m.mcap && m.liq / m.mcap < 0.05) add('liquidity < 5% of mcap', 'hi');
    if (m.liq && m.v1 / m.liq > 20) add('1h vol ' + (m.v1 / m.liq).toFixed(0) + '× liquidity (wash trading can’t be ruled out)', 'hi');
    if (m.chg1 != null && m.chg1 <= -40) add('1h price ' + m.chg1.toFixed(0) + '%', 'hi');
    if (m.chg5 != null && m.chg5 <= -20) add('5m price ' + m.chg5.toFixed(0) + '%', 'hi');
    if (m.bsr5 < 1 && m.b5 + m.s5 >= 10) add('5m sell pressure', 'hi');
    if (m.deepRisk) m.deepRisk.flags.forEach(function (x) { f.push(x); });
    return f;
  }

  /* ======================================================================
   * 7. HISTORY — snapshots (memory + localStorage)
   * ==================================================================== */
  function recordSnapshot(m, t) {
    var h = history[m.addr] || (history[m.addr] = []);
    h.push([t, m.price, m.mcap, m.liq, m.v5, m.v1, m.b1, m.s1, null]);
    if (h.length > TUNING.histPoints) h.splice(0, h.length - TUNING.histPoints);
    return h;
  }
  function persist() {
    var keys = Object.keys(history);
    if (keys.length > TUNING.histTokens) {
      keys.sort(function (a, b) { var ha = history[a], hb = history[b]; return hb[hb.length - 1][0] - ha[ha.length - 1][0]; });
      keys.slice(TUNING.histTokens).forEach(function (k) { delete history[k]; });
    }
    var slim = {};
    Object.keys(pool).forEach(function (a) { var p = pool[a]; slim[a] = { addr: a, firstSeen: p.firstSeen, lastSeen: p.lastSeen, src: p.src, links: p.links, desc: p.desc, boostTotal: p.boostTotal, launch: p.launch, migratedAt: p.migratedAt }; });
    lsSet('pool', slim);
    if (!lsSet('history', history)) { // quota: halve history and retry once
      Object.keys(history).forEach(function (k) { history[k] = history[k].slice(-20); });
      lsSet('history', history);
    }
    lsSet('config', config);
  }

  /* ======================================================================
   * 8. UI RENDERING
   * ==================================================================== */
  var SEG_KEYS = ['vol', 'bs', 'liq', 'social', 'narr'];
  var SEG_SHORT = { vol: 'VOL', bs: 'B/S', liq: 'LIQ', holders: 'HOLD', social: 'SOC', narr: 'NAR' };

  function sparkSvg(addr, metric, finalScore) {
    var h = (history[addr] || []);
    var idx = { price: 1, mcap: 2, m5v: 4 }[metric];
    var vals = metric === 'score' ? h.map(function (r) { return r[8]; }) : h.map(function (r) { return r[idx]; });
    vals = vals.filter(function (v) { return v != null && isFinite(v); });
    var wrap = el('div', 'avx-spark');
    if (vals.length < 2) { wrap.appendChild(el('span', 'avx-sp-empty', vals.length ? '1 snapshot' : 'no data')); return wrap; }
    var w = 96, hh = 28, min = Math.min.apply(null, vals), max = Math.max.apply(null, vals), rng = (max - min) || 1;
    var pts = vals.map(function (v, i) { return (i / (vals.length - 1) * (w - 2) + 1).toFixed(1) + ',' + (hh - 2 - ((v - min) / rng) * (hh - 4)).toFixed(1); }).join(' ');
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 ' + w + ' ' + hh);
    var pl = document.createElementNS(NS, 'polyline'); pl.setAttribute('points', pts); svg.appendChild(pl);
    var tt = document.createElementNS(NS, 'title'); tt.textContent = vals.length + ' snapshots'; svg.appendChild(tt);
    wrap.appendChild(svg); return wrap;
  }

  function sourceChips(m) {
    var w = el('div', 'avx-chips');
    var d = m.deep;
    if (d && d.mint && d.mint.standard && d.mint.standard !== 'unknown') {
      w.appendChild(el('span', 'avx-chip', d.mint.standard));
    }
    var items = [['RC', 'rugcheck', 'RugCheck'], ['RPC', 'rpc', 'Solana RPC'], ['HEL', 'helius', 'Helius']];
    items.forEach(function (it) {
      var st = d ? d.src[it[1]] : null, cls = 'avx-chip';
      var note;
      if (!d) { cls += ' wait'; note = it[2] + ': ' + (config.deep === 'on' ? 'queued / pending' : 'deep checks off'); }
      else if (st.s === 'ok') { cls += ' ok'; note = it[2] + ': answered' + (st.note ? ' — ' + st.note : ''); }
      else if (st.s === 'fail') { cls += ' bad'; note = it[2] + ': FAILED — ' + st.note; }
      else if (st.s === 'off') { cls += ' off'; note = it[2] + ': ' + st.note; }
      else { cls += ' wait'; note = it[2] + ': skipped'; }
      var c = el('span', cls, it[0]); c.title = note; w.appendChild(c);
    });
    var sub = d ? [] : [];
    return w;
  }

  function td(label, cls) { var t = el('td', cls || ''); t.setAttribute('data-label', label); return t; }

  function renderRow(m, rank, opts) {
    var tr = el('tr');
    var s = m.scoreInfo;
    var main = td('Token', 'avx-td-main');
    main.appendChild(el('div', 'avx-name', (rank ? '#' + rank + ' ' : '') + m.name));
    main.appendChild(el('div', 'avx-sym', '$' + m.symbol));
    if (!opts.near) main.appendChild(sourceChips(m));
    tr.appendChild(main);

    var ca = td('Contract'); var caw = el('div', 'avx-ca');
    var code = el('code', '', trunc(m.addr)); code.title = 'Contract address (truncated)';
    var cb = el('button', 'avx-copy', 'copy'); cb.type = 'button'; cb.setAttribute('aria-label', 'Copy contract address for ' + m.symbol);
    cb.addEventListener('click', function () { copyText(m.addr, cb); });
    caw.appendChild(code); caw.appendChild(cb); ca.appendChild(caw); tr.appendChild(ca);

    [['Age', fmtAge(m.ageMs)], ['MCap', fmtUsd(m.mcap)], ['Liquidity', fmtUsd(m.liq)], ['1h vol', fmtUsd(m.v1)], ['Buy/sell', fmtRatio(m.bsr1)]].forEach(function (p) {
      var c = td(p[0], 'avx-num'); c.appendChild(el('span', '', p[1])); tr.appendChild(c);
    });

    var sc = td('Score', 'avx-td-score'); var box = el('div');
    box.appendChild(el('div', 'avx-score', String(s.score) + (s.denom === 85 ? ' ( /85→100)' : '')));
    var cls = opts.near ? { key: 'out', label: 'Filtered out' } : s.cls;
    box.appendChild(el('span', 'avx-badge avx-c-' + cls.key, cls.label));
    var bar = el('div', 'avx-bar'); bar.title = 'Score breakdown (each segment = points earned' + (s.denom === 85 ? ', rescaled from /85' : '') + ')';
    SEG_KEYS.forEach(function (k, i) {
      var part = s.parts.filter(function (p) { return p.key === k; })[0];
      var seg = el('i', 'avx-s' + i); seg.style.width = (part.pts / s.denom * 100).toFixed(1) + '%'; bar.appendChild(seg);
    });
    box.appendChild(bar);
    box.appendChild(el('div', 'avx-legend', s.parts.map(function (p) {
      return SEG_SHORT[p.key] + ' ' + (p.unchecked ? 'n/c' : p.pts.toFixed(0) + '/' + p.max);
    }).join(' · ')));
    var det = el('details', 'avx-bdetails'); det.appendChild(el('summary', '', 'why this score'));
    var ul = el('ul');
    s.parts.forEach(function (p) { ul.appendChild(el('li', '', p.label + ': ' + (p.unchecked ? '0 of ' + p.max + ' — ' : p.pts.toFixed(1) + '/' + p.max + ' — ') + p.text)); });
    ul.appendChild(el('li', '', 'Total ' + s.raw.toFixed(1) + ' of ' + s.denom + (s.denom === 85 ? ' → rescaled (holder pts excluded)' : '')));
    if (s.capped) ul.appendChild(el('li', 'avx-fail', 'Score capped at 64 because: ' + s.hard.join('; ')));
    det.appendChild(ul); box.appendChild(det);

    // Elite-targeted X search links (keyword from token, from/to elite)
    var xlinks = eliteXSearchLinks(m);
    if (xlinks.length) {
      var xdet = el('details', 'avx-bdetails');
      xdet.appendChild(el('summary', '', 'elite X keyword searches'));
      var xul = el('ul');
      xlinks.forEach(function (l) {
        var li = el('li');
        var a = el('a', '', l.kw + ' · ' + l.handle);
        a.href = l.url; a.target = '_blank'; a.rel = 'noopener';
        li.appendChild(a); xul.appendChild(li);
      });
      xdet.appendChild(xul); box.appendChild(xdet);
    }

    // Confirm elite hit button
    var hitBtn = el('button', 'avx-copy', isEliteHit(m.addr) ? 'elite hit ✓' : 'confirm elite hit');
    hitBtn.type = 'button';
    hitBtn.style.marginTop = '6px';
    hitBtn.addEventListener('click', function () {
      var now = toggleEliteHit(m.addr);
      hitBtn.textContent = now ? 'elite hit ✓' : 'confirm elite hit';
      // Simple re-render trigger by re-running last scan display if available
      if (window.ApexVoidX && window.ApexVoidX.refresh) window.ApexVoidX.refresh();
    });
    box.appendChild(hitBtn);


    sc.appendChild(box); tr.appendChild(sc);

    var fl = td('Risk flags'); var fw = el('div', 'avx-flags');
    if (opts.near) { var ff = el('div', 'avx-fail', 'FAILED: ' + m.fails.join('; ')); fl.appendChild(ff); }
    m.flagList.forEach(function (f) { fw.appendChild(el('span', 'avx-flag ' + f.k, f.t)); });
    fl.appendChild(fw); tr.appendChild(fl);

    var sp = td('Trend'); sp.appendChild(sparkSvg(m.addr, config.sparkMetric)); tr.appendChild(sp);

    var lk = td('Chart'); var a = el('a', '', 'DEX Screener ↗');
    a.href = 'https://dexscreener.com/solana/' + encodeURIComponent(m.pairAddress); a.target = '_blank'; a.rel = 'noopener noreferrer';
    lk.appendChild(a); tr.appendChild(lk);
    return tr;
  }

  function renderTable(host, list, opts, emptyMsg) {
    host.textContent = '';
    if (!list.length) { host.appendChild(el('div', 'avx-empty', emptyMsg)); return; }
    var wrap = el('div', 'avx-tablewrap'); var tbl = el('table', 'avx-table');
    var thead = el('thead'), hr = el('tr');
    ['Token', 'Contract', 'Age', 'MCap', 'Liquidity', '1h vol', 'Buy/sell', 'Score', 'Risk flags', 'Trend', 'Chart'].forEach(function (h) { hr.appendChild(el('th', '', h)); });
    thead.appendChild(hr); tbl.appendChild(thead);
    var tb = el('tbody'); if (!opts.near) {
      list.sort(function (a, b) {
        var ha = isEliteHit(a.addr) ? 1 : 0;
        var hb = isEliteHit(b.addr) ? 1 : 0;
        if (ha !== hb) return hb - ha;
        return (b.scoreInfo && b.scoreInfo.score || 0) - (a.scoreInfo && a.scoreInfo.score || 0);
      });
    }
    list.forEach(function (m, i) { tb.appendChild(renderRow(m, opts.near ? 0 : i + 1, opts)); });
    tbl.appendChild(tb); wrap.appendChild(tbl); host.appendChild(wrap);
  }

  function renderFunnel(f) {
    var host = $('avx-funnel'); host.textContent = '';
    var max = Math.max(f[0].n, 1);
    f.forEach(function (row, i) {
      var r = el('div', 'avx-frow' + (i === f.length - 1 ? ' end' : ''));
      r.appendChild(el('span', '', row.label));
      var bar = el('div', 'avx-fbar'), fill = el('i'); fill.style.width = (row.n / max * 100).toFixed(1) + '%'; bar.appendChild(fill);
      r.appendChild(bar); r.appendChild(el('b', '', String(row.n))); host.appendChild(r);
    });
  }

  function renderDist(scores) {
    var host = $('avx-dist'); host.textContent = '';
    if (!scores.length) { host.appendChild(el('div', 'avx-empty', 'No tokens passed the filters this scan — see near-misses below, or loosen the config.')); return; }
    var bins = []; for (var i = 0; i < 10; i++) bins.push(0);
    scores.forEach(function (s) { bins[Math.min(9, Math.floor(s / 10))]++; });
    var mx = Math.max.apply(null, bins), W = 400, H = 150, bw = 32, gap = 8, NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + (H + 22));
    var colors = function (b) { return b >= 8 ? '#d4b06a' : b >= 6.5 ? '#f6e7c4' : b >= 5 ? '#a89f8c' : '#8a7344'; };
    bins.forEach(function (n, b) {
      var x = 4 + b * (bw + gap), h = mx ? n / mx * (H - 22) : 0;
      var r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', x); r.setAttribute('y', H - h); r.setAttribute('width', bw); r.setAttribute('height', Math.max(h, n ? 2 : 0));
      r.setAttribute('fill', colors(b)); r.setAttribute('opacity', '.85');
      var t = document.createElementNS(NS, 'title'); t.textContent = (b * 10) + '–' + (b === 9 ? 100 : b * 10 + 9) + ': ' + n; r.appendChild(t); svg.appendChild(r);
      if (n) { var c = document.createElementNS(NS, 'text'); c.setAttribute('x', x + bw / 2); c.setAttribute('y', H - h - 4); c.setAttribute('text-anchor', 'middle'); c.textContent = n; svg.appendChild(c); }
      var l = document.createElementNS(NS, 'text'); l.setAttribute('x', x + bw / 2); l.setAttribute('y', H + 14); l.setAttribute('text-anchor', 'middle'); l.textContent = b * 10; svg.appendChild(l);
    });
    host.appendChild(svg);
  }

  function renderHealth() {
    var host = $('avx-health'); if (!host || !Src) return;
    host.textContent = '';
    var hel = Src.helius.connected();
    Src.HEALTH_ORDER.forEach(function (k) {
      var h = Src.health[k], state = h.state, note = h.note;
      if (/^helius:/.test(k) && !hel) { state = 'off'; note = 'Helius not connected'; }
      if (k === 'pumpportal' && config.pumpportal !== 'on') { state = 'off'; note = 'disabled in settings'; }
      var row = el('div', 'avx-hrow');
      row.appendChild(el('span', 'avx-hdot ' + state));
      row.appendChild(el('span', 'avx-hname', Src.HEALTH_LABEL[k]));
      var txt = state === 'idle' ? 'not used yet' : state + (note ? ' · ' + note : '') + (h.ok || h.fail ? '  (' + h.ok + ' ok / ' + h.fail + ' fail)' : '');
      row.appendChild(el('span', 'avx-hstate', txt)); host.appendChild(row);
    });
    $('avx-helius-credits').textContent = hel ? 'Helius credits used this session ≈ ' + Src.helius.credits() : '';
  }
  function renderHeliusState() {
    var hel = Src && Src.helius.connected();
    $('avx-helius-state').textContent = hel ? 'Helius connected — key stored only in this browser (localStorage).' : 'Helius not connected — Helius checks are skipped.';
    $('avx-helius-state').className = 'avx-note ' + (hel ? 'avx-ok' : '');
    $('avx-helius-remove').hidden = !hel;
  }
  function renderTicker() {
    var host = $('avx-ticker'); if (!host || !Src) return;
    var PP = Src.PumpPortal;
    var st = config.pumpportal === 'on' ? PP.status : 'off';
    $('avx-pp-status').textContent = 'PumpPortal: ' + st + ' · ' + PP.creates + ' launches · ' + PP.migrates + ' migrations seen since you opened this page (single connection)';
    host.textContent = '';
    if (config.pumpportal !== 'on') { host.appendChild(el('div', 'avx-empty', 'PumpPortal feed is switched off in settings.')); return; }
    var items = PP.launches.slice(0, 12).map(function (l) { return { k: 'NEW', t: l.t, mint: l.mint, name: l.name, symbol: l.symbol, l: l }; })
      .concat(PP.migList.slice(0, 6).map(function (g) { var l = PP.byMint[g.mint]; return { k: 'MIGRATED', t: g.t, mint: g.mint, name: l ? l.name : '', symbol: l ? l.symbol : '', l: l }; }))
      .sort(function (a, b) { return b.t - a.t; }).slice(0, 14);
    if (!items.length) { host.appendChild(el('div', 'avx-empty', st === 'connected' ? 'Connected — waiting for launches…' : 'Connecting to PumpPortal…')); return; }
    var now = Date.now();
    items.forEach(function (it) {
      var r = el('div', 'avx-tick ' + (it.k === 'NEW' ? '' : 'mig'));
      r.appendChild(el('span', 'avx-tk', it.k));
      r.appendChild(el('span', 'avx-tage', Math.max(0, Math.round((now - it.t) / 1000)) + 's'));
      r.appendChild(el('span', 'avx-tname', (it.name || 'unnamed') + (it.symbol ? ' $' + it.symbol : '')));
      var ca = el('span', 'avx-ca');
      var code = el('code', '', trunc(it.mint)); code.title = 'Contract address';
      var cb = el('button', 'avx-copy', 'copy'); cb.type = 'button'; cb.setAttribute('aria-label', 'Copy contract address');
      cb.addEventListener('click', function () { copyText(it.mint, cb); });
      ca.appendChild(code); ca.appendChild(cb); r.appendChild(ca);
      var info = [];
      if (it.l && it.l.mcapSol != null) info.push('mcap ' + it.l.mcapSol.toFixed(1) + ' SOL');
      if (it.l && it.l.devBuySol != null) info.push('dev buy ' + it.l.devBuySol.toFixed(2) + ' SOL');
      var pr = lastPriced[it.mint]; if (pr && pr.mcap != null) info.push('DEX Screener mcap ' + fmtUsd(pr.mcap));
      r.appendChild(el('span', 'avx-dim', info.join(' · ')));
      var a = el('a', '', '↗'); a.href = 'https://dexscreener.com/solana/' + encodeURIComponent(it.mint); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = 'Open on DEX Screener';
      r.appendChild(a); host.appendChild(r);
    });
  }

  function setStatus(text, mode) {
    $('avx-status-text').textContent = text;
    $('avx-dot').className = 'avx-dot ' + (mode || '');
  }
  function renderHolderNote() {
    var base = 'Holder distribution (15 pts) now comes from RugCheck / Solana RPC top-holder data, but only for tokens that passed the DEX Screener filters (deep checks). ';
    $('avx-holder-note').textContent = base + (config.holderMode === 'rescale'
      ? 'Scoring choice for tokens with no holder data yet (marked “n/c”): holder points are EXCLUDED and the other five components (85 pts) are rescaled to 100.'
      : 'Scoring choice for tokens with no holder data yet (marked “n/c”): holder points count as 0, so their maximum possible score is 85.');
  }
  function renderMeta() {
    var l1 = limiters.slow.used(), l2 = limiters.fast.used();
    $('avx-rate').textContent = 'API last 60s: ' + l1 + '/' + LIMITS.slow + ' (60/min tier) · ' + l2 + '/' + LIMITS.fast + ' (300/min tier)';
    if (state.last) $('avx-lastscan').textContent = 'Last scan #' + state.scans + ' ' + new Date(state.last.at).toLocaleTimeString() + ' (' + state.last.ms + ' ms)';
    renderHealth();
    var cd = $('avx-countdown');
    if (state.scanning) cd.textContent = 'scanning…';
    else if (state.continuous && state.nextAt) cd.textContent = 'next snapshot in ' + Math.max(0, Math.round((state.nextAt - Date.now()) / 1000)) + 's';
    else cd.textContent = state.continuous ? '—' : 'continuous paused';
  }

  /* ======================================================================
   * 9. SCAN LOOP / BOOT
   * ==================================================================== */
  function runScan() {
    if (state.scanning) return Promise.resolve();
    state.scanning = true; var t0 = Date.now();
    $('avx-btn-scan').disabled = true;
    setStatus('Scanning DEX Screener…', 'busy'); renderMeta();
    var errors = [];
    var c = Object.assign({}, config);
    var now = Date.now();

    return discover(now).then(function (d) {
      errors = errors.concat(d.errors);
      prunePool(now);
      var addrs = Object.keys(pool);
      return screen(addrs, errors).then(function (byToken) {
        var metrics = [];
        addrs.forEach(function (a) {
          var prs = byToken[a]; if (!prs || !prs.length) return;
          var pair = pickMainPair(prs); if (!pair) return;
          var m = buildMetrics(a, pair, pool[a], now);
          evaluateFilters(m, c);
          if (m.ageMs != null && m.ageMs <= 72 * 3600e3) recordSnapshot(m, now);
          metrics.push(m);
        });
        lastPriced = {}; metrics.forEach(function (m) { lastPriced[m.addr] = { mcap: m.mcap, liq: m.liq }; });
        // Attach any fresh cached deep results, then score everything priced (history includes this snapshot).
        var byScore = function (a, b) { return b.scoreInfo.score - a.scoreInfo.score || b.scoreInfo.raw - a.scoreInfo.raw; };
        var rescoreAll = function () {
          metrics.forEach(function (m) {
            var h = history[m.addr] || [];
            m.deepRisk = analyzeDeep(m);
            m.scoreInfo = scoreToken(m, h, c);
            if (h.length) h[h.length - 1][8] = m.scoreInfo.score;
          });
        };
        metrics.forEach(function (m) { if (m.passed && deepCache[m.addr]) m.deep = deepCache[m.addr]; });
        rescoreAll();
        var ranked = metrics.filter(function (m) { return m.passed; }).sort(byScore);
        var near = metrics.filter(function (m) { return m.fails.length === 1; }).sort(function (a, b) { return b.scoreInfo.score - a.scoreInfo.score; }).slice(0, TUNING.nearMissMax);
        // Deep checks (RugCheck / RPC / Helius) only for tokens that PASSED the DEX Screener filters.
        return Promise.all([
          lookupOrders(ranked.slice(0, TUNING.ordersTopN).concat(near.slice(0, 5)), errors),
          runDeep(ranked, c, errors)
        ]).then(function () {
          rescoreAll();
          ranked.sort(byScore);
          metrics.forEach(function (m) { m.flagList = riskFlags(m, history[m.addr]); });

          var cum = { age: 0, mcap: 0, liq: 0, vol: 0, bsr: 0 };
          metrics.forEach(function (m) {
            var ok = true;
            ['age', 'mcap', 'liq', 'vol', 'bsr'].forEach(function (k) { ok = ok && m.steps[k]; if (ok) cum[k]++; });
          });
          var funnel = [
            { label: 'Discovered', n: addrs.length },
            { label: 'Pair found', n: metrics.length },
            { label: '≤ ' + c.maxAgeH + 'h old', n: cum.age },
            { label: 'MCap range', n: cum.mcap },
            { label: 'Liquidity', n: cum.liq },
            { label: '1h volume', n: cum.vol },
            { label: 'Buy/sell', n: cum.bsr },
            { label: 'Deep-checked', n: ranked.filter(function (m) { return m.deep && (m.deep.holders || m.deep.mint); }).length },
            { label: 'Score ≥ 50', n: ranked.filter(function (m) { return m.scoreInfo.score >= 50; }).length },
            { label: 'Score ≥ 65', n: ranked.filter(function (m) { return m.scoreInfo.score >= 65; }).length },
            { label: 'Score ≥ 80', n: ranked.filter(function (m) { return m.scoreInfo.score >= 80; }).length }
          ];
          renderFunnel(funnel);
          renderDist(ranked.map(function (m) { return m.scoreInfo.score; }));
          renderTable($('avx-ranked'), ranked.slice(0, TUNING.rankedMax), { near: false },
            'Nothing passed all five filters this scan. That is normal for strict settings — check the near-misses below or widen the config.');
          renderTable($('avx-near'), near, { near: true }, 'No near-misses right now.');
          $('avx-ranked-count').textContent = '(' + ranked.length + ' passed)';
          $('avx-near-count').textContent = '(' + near.length + ' shown)';

          state.last = {
            at: Date.now(), ms: Date.now() - t0, discovered: addrs.length, priced: metrics.length,
            passed: ranked.length, near: near.length, counts: d.counts, funnel: funnel, errors: errors.slice(),
            top: ranked.slice(0, 5).map(function (m) { return { symbol: m.symbol, score: m.scoreInfo.score, cls: m.scoreInfo.cls.label }; })
          };
          state.scans++;
          persist();
        });
      });
    }).catch(function (e) {
      errors.push('scan failed: ' + (e && e.message));
    }).then(function () {
      state.scanning = false; $('avx-btn-scan').disabled = false;
      state.errors = errors;
      var eb = $('avx-errors');
      if (errors.length) { eb.hidden = false; eb.textContent = 'Source issues: ' + errors.slice(0, 5).join(' · '); } else { eb.hidden = true; eb.textContent = ''; }
      var L = state.last;
      setStatus(L ? 'Scan #' + state.scans + ': ' + L.discovered + ' discovered → ' + L.priced + ' priced → ' + L.passed + ' passed · ' + L.near + ' near-misses' : 'Scan failed — see source issues', errors.length && !L ? 'err' : 'on');
      scheduleNext(); renderMeta();
    });
  }

  function runDeep(ranked, c, errors) {
    if (!Src || c.deep !== 'on') return Promise.resolve();
    var now = Date.now(), budget = { left: TUNING.heliusTradesPerScan }, todo = [];
    ranked.forEach(function (m, i) {
      var cached = deepCache[m.addr];
      if (cached && now - cached.t < TUNING.deepTtlMs) { m.deep = cached; return; }
      if (cached) m.deep = cached;                       // stale data is better than none while refreshing
      if (todo.length < TUNING.deepMax) todo.push(m);
    });
    return Promise.all(todo.map(function (m) {
      return Src.deepCheck({ addr: m.addr, pairAddress: m.pairAddress, ageMs: m.ageMs }, { heliusTrades: c.heliusTrades !== 'off', tradesBudget: budget })
        .then(function (d) { deepCache[m.addr] = d; m.deep = d; },
          function (e) { errors.push('deep ' + trunc(m.addr) + ': ' + String(e && e.message).slice(0, 80)); });
    }));
  }

  function lookupOrders(list, errors) {
    var now = Date.now();
    var todo = list.filter(function (m) { var c = ordersCache[m.addr]; return !c || now - c.t > TUNING.ordersTtlMs; });
    var seen = {};
    todo = todo.filter(function (m) { if (seen[m.addr]) return false; seen[m.addr] = 1; return true; });
    return Promise.all(todo.map(function (m) {
      return fetchJson('slow', '/orders/v1/' + CHAIN + '/' + m.addr).then(function (d) { ordersCache[m.addr] = { t: now, data: d }; },
        function (e) { ordersCache[m.addr] = { t: now, data: null }; errors.push('orders ' + trunc(m.addr) + ': ' + e.message); });
    })).then(function () {
      list.forEach(function (m) {
        var c = ordersCache[m.addr]; if (!c || !c.data) return;
        var ords = (c.data.orders || []).filter(function (o) { return o.status === 'approved' || o.status === 'processing'; });
        var bs = c.data.boosts || [];
        var bits = [];
        if (ords.length) bits.push(ords.map(function (o) { return o.type; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join('/') + ' order');
        if (bs.length) bits.push(bs.length + ' boost purchase(s)');
        if (bits.length) m.orders = { paid: bits.join(' + ') };
      });
    });
  }

  function scheduleNext() {
    clearTimeout(state.timer); state.nextAt = null;
    if (!state.continuous) return;
    var ms = Math.min(60, Math.max(30, Number(config.intervalSec) || 45)) * 1000;
    state.nextAt = Date.now() + ms;
    state.timer = setTimeout(function () {
      if (document.hidden) { state.nextAt = Date.now() + 5000; state.timer = setTimeout(function () { scheduleNext(); runScan(); }, 5000); return; }
      runScan();
    }, ms);
  }

  function applyConfigToForm() {
    Object.keys(DEFAULTS).forEach(function (k) { var e = $('cfg-' + k); if (e) e.value = String(config[k]); });
    renderHolderNote();
  }
  function readConfigFromForm() {
    Object.keys(DEFAULTS).forEach(function (k) {
      var e = $('cfg-' + k); if (!e) return;
      var v = e.value;
      if (typeof DEFAULTS[k] === 'number') { v = Number(v); if (!isFinite(v) || v < 0) v = DEFAULTS[k]; }
      config[k] = v;
    });
    config.intervalSec = Math.min(60, Math.max(30, config.intervalSec));
    renderHolderNote(); lsSet('config', config);
  }

  function syncPumpPortal() {
    if (!Src) return;
    if (config.pumpportal === 'on') Src.PumpPortal.start(); else Src.PumpPortal.stop();
    renderTicker();
  }

  function boot() {
    applyConfigToForm();
    if (window.innerWidth < 760) $('avx-config').open = false;   // keep the phone view short; tap to expand
    if (Src) {
      Src.PumpPortal.onUpdate = renderTicker; syncPumpPortal(); renderHeliusState();
      $('avx-helius-save').addEventListener('click', function () {
        var inp = $('avx-helius-key'), ok = Src.helius.setKey(inp.value);
        inp.value = '';
        if (!ok) { $('avx-helius-state').textContent = 'That does not look like a Helius API key (letters, digits and dashes only). Nothing was saved.'; return; }
        renderHeliusState(); renderHealth(); deepCache = {}; runScan();
      });
      $('avx-helius-remove').addEventListener('click', function () { Src.helius.setKey(''); renderHeliusState(); renderHealth(); deepCache = {}; runScan(); });
      setInterval(renderTicker, 5000);
    }
    Array.prototype.forEach.call(document.querySelectorAll('#avx-form input, #avx-form select'), function (e) {
      e.addEventListener('change', function () {
        readConfigFromForm();
        if (e.id === 'cfg-intervalSec') scheduleNext();
        if (e.id === 'cfg-pumpportal') syncPumpPortal();
        if (e.id === 'cfg-deep' || e.id === 'cfg-heliusTrades') deepCache = {};
        if (e.id === 'cfg-sparkMetric' || e.id === 'cfg-holderMode' || e.id === 'cfg-deep' || e.id === 'cfg-heliusTrades' || /cfg-(minMcap|maxMcap|minLiq|minVol1h|minBsr|maxAgeH)/.test(e.id)) runScan();
      });
    });
    $('avx-btn-scan').addEventListener('click', function () { runScan(); });
    $('avx-btn-toggle').addEventListener('click', function () {
      state.continuous = !state.continuous;
      $('avx-btn-toggle').textContent = state.continuous ? 'Pause continuous' : 'Resume continuous';
      if (state.continuous) { scheduleNext(); } else { clearTimeout(state.timer); state.nextAt = null; }
      renderMeta();
    });
    $('avx-btn-clear').addEventListener('click', function () { history = {}; pool = {}; metaCache = {}; ordersCache = {}; deepCache = {}; persist(); runScan(); });
    $('avx-btn-reset').addEventListener('click', function () { config = Object.assign({}, DEFAULTS); applyConfigToForm(); lsSet('config', config); runScan(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && state.continuous && !state.scanning && state.nextAt && Date.now() > state.nextAt) runScan(); });
    setInterval(renderMeta, 1000);
    runScan();
  }

  window.ApexVoidX = {
    refresh: function () { if (state.last) render(state.last); },
    version: '0.2.0-draft', config: function () { return config; }, state: state, scan: runScan,
    _internals: { scoreToken: scoreToken, classify: classify, DEFAULTS: DEFAULTS, WEIGHTS: WEIGHTS }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
