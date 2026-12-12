/*!
 * ApexVoidX™ — external data sources (DRAFT)
 *   1. PumpPortal  : ONE WebSocket (free feeds only: subscribeNewToken + subscribeMigration)
 *   2. Solana RPC  : public endpoints with per-method failover (mint authorities, supply, top holders)
 *   3. Helius      : OPTIONAL, visitor-supplied key kept only in this browser's localStorage
 *                    (RPC + DAS getAsset + enhanced transactions → unique buyers / sniper clustering)
 *   4. RugCheck    : public report API (risk score, risks, LP lock %, top holders, insider flags)
 *
 * Exposes window.ApexVoidXSources. No keys live in this file; nothing here is ever sent anywhere
 * except the services named above.
 */
(function () {
  'use strict';

  var LS_KEY = 'avx.v1.heliusKey';
  var B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var num = function (x) { var n = Number(x); return isFinite(n) ? n : null; };

  /* ---------- health registry (global source-health panel) ---------- */
  var HEALTH_ORDER = ['dexscreener', 'pumpportal', 'rugcheck', 'rpc:publicnode', 'rpc:tatum', 'rpc:mainnet-beta', 'helius:rpc', 'helius:das', 'helius:enhanced'];
  var HEALTH_LABEL = {
    'dexscreener': 'DEX Screener API', 'pumpportal': 'PumpPortal WebSocket', 'rugcheck': 'RugCheck API',
    'rpc:publicnode': 'Solana RPC · publicnode', 'rpc:tatum': 'Solana RPC · tatum (anon)', 'rpc:mainnet-beta': 'Solana RPC · mainnet-beta',
    'helius:rpc': 'Helius RPC', 'helius:das': 'Helius DAS getAsset', 'helius:enhanced': 'Helius enhanced tx'
  };
  var health = {};
  HEALTH_ORDER.forEach(function (k) { health[k] = { ok: 0, fail: 0, state: 'idle', note: '', t: 0 }; });

  function classifyErr(e) {
    var st = e && e.status, msg = String((e && e.message) || e);
    if (st === 403 || st === 401) return { state: 'blocked', note: 'HTTP ' + st };
    if (st === 429 || /rate|too many/i.test(msg)) return { state: 'rate-limited', note: 'HTTP 429 / throttled' };
    if (e && e.name === 'TypeError') return { state: 'blocked', note: 'network or CORS blocked' };
    if (/timeout/i.test(msg)) return { state: 'error', note: 'timeout' };
    return { state: 'error', note: msg.slice(0, 80) };
  }
  function hOk(name) { var h = health[name]; if (!h) return; h.ok++; h.state = 'ok'; h.note = ''; h.t = Date.now(); }
  function hFail(name, e, over) {
    var h = health[name]; if (!h) return; var c = over || classifyErr(e);
    h.fail++; h.state = c.state; h.note = c.note; h.t = Date.now();
  }

  /* ---------- tiny sliding-window limiter ---------- */
  function Limiter(max) { this.max = max; this.stamps = []; this.chain = Promise.resolve(); }
  Limiter.prototype.used = function () {
    var now = Date.now(); this.stamps = this.stamps.filter(function (t) { return now - t < 60000; }); return this.stamps.length;
  };
  Limiter.prototype.acquire = function () {
    var self = this;
    var p = this.chain.then(function loop() {
      if (self.used() < self.max) { self.stamps.push(Date.now()); return; }
      return sleep(Math.max(self.stamps[0] + 60000 - Date.now() + 25, 50)).then(loop);
    });
    this.chain = p.catch(function () {}); return p;
  };

  var LIM = {
    rugcheck: new Limiter(30),
    publicnode: new Limiter(40), tatum: new Limiter(15), beta: new Limiter(10),
    heliusRpc: new Limiter(300), heliusDas: new Limiter(100), heliusEnh: new Limiter(60)
  };

  function timedFetch(url, init, ms) {
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, ms || 15000);
    init = init || {}; init.signal = ctl.signal;
    return fetch(url, init).then(function (res) { clearTimeout(timer); return res; },
      function (e) { clearTimeout(timer); if (e && e.name === 'AbortError') { var t = new Error('timeout'); throw t; } throw e; });
  }
  function httpError(res, what) { var e = new Error('HTTP ' + res.status + ' ' + what); e.status = res.status; return e; }

  /* ======================================================================
   * 1. PUMPPORTAL — single WebSocket, free feeds only
   *    subscribeTokenTrade / subscribeAccountTrade need a funded PumpPortal key (paid per message) → not used.
   * ==================================================================== */
  var PP = {
    url: 'wss://pumpportal.fun/api/data', status: 'idle', ws: null, enabled: false, backoff: 2000, lastMsg: 0,
    creates: 0, migrates: 0, launches: [], byMint: {}, migrated: {}, migList: [], onUpdate: null, _watch: null, _t: null
  };
  function ppNotify() { if (PP.onUpdate) { clearTimeout(PP._t); PP._t = setTimeout(function () { PP.onUpdate(); }, 250); } }
  function ppClean(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, n); }
  PP.start = function () {
    if (PP.ws || PP.enabled) return; PP.enabled = true; ppConnect();
    PP._watch = setInterval(function () { // silent-stall guard: new launches arrive many times a minute
      if (PP.ws && PP.status === 'connected' && Date.now() - PP.lastMsg > 90000) { try { PP.ws.close(); } catch (e) { /* ignore */ } }
    }, 15000);
  };
  PP.stop = function () {
    PP.enabled = false; clearInterval(PP._watch);
    if (PP.ws) { try { PP.ws.close(); } catch (e) { /* ignore */ } PP.ws = null; }
    PP.status = 'off'; health.pumpportal.state = 'off'; health.pumpportal.note = 'disabled'; ppNotify();
  };
  function ppConnect() {
    if (!PP.enabled || PP.ws) return;
    var ws;
    try { ws = new WebSocket(PP.url); } catch (e) { hFail('pumpportal', e); PP.status = 'error'; ppRetry(); return; }
    PP.ws = ws; PP.status = 'connecting'; ppNotify();
    ws.onopen = function () {
      PP.status = 'connected'; PP.backoff = 2000; PP.lastMsg = Date.now(); hOk('pumpportal');
      ws.send(JSON.stringify({ method: 'subscribeNewToken' }));
      ws.send(JSON.stringify({ method: 'subscribeMigration' }));
      ppNotify();
    };
    ws.onmessage = function (ev) {
      PP.lastMsg = Date.now();
      var d; try { d = JSON.parse(ev.data); } catch (e) { return; }
      if (!d || typeof d !== 'object') return;
      if (d.txType === 'create' && B58.test(String(d.mint))) {
        var rec = { mint: d.mint, name: ppClean(d.name, 40), symbol: ppClean(d.symbol, 16), t: Date.now(),
          mcapSol: num(d.marketCapSol), devBuySol: num(d.solAmount), pool: ppClean(d.pool, 16) };
        PP.creates++; PP.launches.unshift(rec); PP.byMint[rec.mint] = rec;
        if (PP.launches.length > 300) { var old = PP.launches.pop(); if (PP.byMint[old.mint] === old) delete PP.byMint[old.mint]; }
        ppNotify();
      } else if (d.txType === 'migrate' && B58.test(String(d.mint))) {
        var mg = { mint: d.mint, t: Date.now(), pool: ppClean(d.pool, 16) };
        PP.migrates++; if (!PP.migrated[mg.mint]) { PP.migrated[mg.mint] = mg; PP.migList.unshift(mg); }
        if (PP.migList.length > 100) { var o2 = PP.migList.pop(); delete PP.migrated[o2.mint]; }
        ppNotify();
      }
    };
    ws.onerror = function () { /* onclose follows */ };
    ws.onclose = function () {
      var was = PP.status; PP.ws = null;
      if (!PP.enabled) return;
      PP.status = 'reconnecting'; if (was !== 'connected') hFail('pumpportal', null, { state: 'error', note: 'connection failed' });
      else { health.pumpportal.state = 'error'; health.pumpportal.note = 'dropped, retrying'; }
      ppNotify(); ppRetry();
    };
  }
  function ppRetry() { var w = PP.backoff; PP.backoff = Math.min(PP.backoff * 2, 60000); setTimeout(ppConnect, w); }

  /* ======================================================================
   * 3a. HELIUS key handling (localStorage only)
   * ==================================================================== */
  var heliusCredits = 0;
  function getKey() { try { return localStorage.getItem(LS_KEY) || ''; } catch (e) { return ''; } }
  function setKey(k) {
    k = String(k || '').trim();
    if (!k) { try { localStorage.removeItem(LS_KEY); } catch (e) { /* ignore */ } return true; }
    if (!/^[A-Za-z0-9-]{8,64}$/.test(k)) return false;
    try { localStorage.setItem(LS_KEY, k); } catch (e) { return false; }
    return true;
  }
  function heliusRpcUrl() { return 'https://mainnet.helius-rpc.com/?api-key=' + encodeURIComponent(getKey()); }

  /* ======================================================================
   * 2. SOLANA RPC with failover. Order: Helius (if key) → publicnode → tatum (anonymous) → mainnet-beta.
   *    Live tests (browser Origin header): mainnet-beta returns 403 to browser origins; publicnode serves
   *    getAccountInfo/getMultipleAccounts/getSignaturesForAddress but refuses getTokenLargestAccounts;
   *    tatum's anonymous gateway serves getTokenLargestAccounts/getAccountInfo/getMultipleAccounts.
   * ==================================================================== */
  var ENDPOINTS = [
    { id: 'publicnode', url: 'https://solana-rpc.publicnode.com', lim: LIM.publicnode, h: 'rpc:publicnode' },
    { id: 'tatum', url: 'https://solana-mainnet.gateway.tatum.io', lim: LIM.tatum, h: 'rpc:tatum' },
    { id: 'mainnet-beta', url: 'https://api.mainnet-beta.solana.com', lim: LIM.beta, h: 'rpc:mainnet-beta' }
  ];
  var cooldown = {};
  function rpcOne(ep, method, params) {
    var url = ep.id === 'helius' ? heliusRpcUrl() : ep.url;
    return ep.lim.acquire().then(function () {
      if (ep.id === 'helius') heliusCredits += 1;
      return timedFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: method, params: params }) }, 15000);
    }).then(function (res) {
      if (!res.ok) throw httpError(res, ep.id + ' ' + method);
      return res.json();
    }).then(function (j) {
      if (j && j.error) { var e = new Error(String(j.error.message || 'rpc error').slice(0, 120)); e.rpcCode = j.error.code; e.status = j.error.code === 429 ? 429 : undefined; throw e; }
      return j.result;
    });
  }
  function rpcCall(method, params, opts) {
    opts = opts || {};
    var eps = [];
    if (getKey()) eps.push({ id: 'helius', lim: LIM.heliusRpc, h: 'helius:rpc' });
    if (!opts.only) eps = eps.concat(ENDPOINTS);
    else eps = eps.filter(function (e) { return e.id === opts.only; });
    if (!eps.length) return Promise.reject(new Error('Helius not connected'));
    var errs = [], i = 0;
    function next() {
      if (i >= eps.length) return Promise.reject(new Error('all RPC endpoints failed (' + errs.join('; ') + ')'));
      var ep = eps[i++], ck = ep.id + '|' + method;
      if ((cooldown[ck] && cooldown[ck] > Date.now()) || (cooldown[ep.id + '|*'] && cooldown[ep.id + '|*'] > Date.now())) { errs.push(ep.id + ': cooling down'); return next(); }
      return rpcOne(ep, method, params).then(function (r) { hOk(ep.h); r = { v: r, via: ep.id }; return r; }, function (e) {
        var hard = e.status === 403 || e.status === 401 || /Indexed requests|not available|anonymous|forbidden|not allowed/i.test(String(e.message)) || e.rpcCode === -32602 && /Indexed/.test(e.message) || e.rpcCode === -16401;
        cooldown[ck] = Date.now() + (hard ? 15 * 60e3 : e.status === 429 ? 45e3 : 20e3);
        if (e.status === 403 || e.status === 401) cooldown[ep.id + '|*'] = Date.now() + 15 * 60e3;   // endpoint refuses browser origins: stop hammering it
        // a method-level refusal is not an endpoint-wide failure: only mark the endpoint unhealthy for transport/403/429 errors
        if (!/Indexed requests|not available/i.test(String(e.message)) && e.rpcCode !== -16401) hFail(ep.h, e);
        errs.push(ep.id + ': ' + String(e.message).slice(0, 60)); return next();
      });
    }
    return next();
  }

  /* ======================================================================
   * 4. RUGCHECK
   * ==================================================================== */
  function rugcheckReport(mint) {
    return LIM.rugcheck.acquire().then(function () {
      return timedFetch('https://api.rugcheck.xyz/v1/tokens/' + encodeURIComponent(mint) + '/report', { headers: { Accept: 'application/json' } }, 20000);
    }).then(function (res) {
      if (!res.ok) throw httpError(res, 'rugcheck');
      return res.json();
    }).then(function (j) { hOk('rugcheck'); return j; }, function (e) { hFail('rugcheck', e); throw e; });
  }

  function normRugCheck(r, pairAddress) {
    var known = r.knownAccounts || {}, ex = {};
    (r.markets || []).forEach(function (mk) { [mk.pubkey, mk.liquidityA, mk.liquidityB, mk.mintLP].forEach(function (a) { if (a) ex[a] = 1; }); });
    if (pairAddress) ex[pairAddress] = 1;
    Object.keys(known).forEach(function (a) { var t = known[a] && known[a].type; if (t === 'AMM' || t === 'LOCKER') ex[a] = 1; });
    var hs = (r.topHolders || []).filter(function (h) { return !(ex[h.address] || ex[h.owner]); })
      .map(function (h) { return { owner: h.owner || h.address, pct: num(h.pct) || 0, insider: !!h.insider }; });
    var holders = null;
    if (hs.length) {
      holders = {
        from: 'RugCheck', n: hs.length,
        top1: hs[0].pct,
        top10: hs.slice(0, 10).reduce(function (a, h) { return a + h.pct; }, 0),
        insiderPct: hs.reduce(function (a, h) { return a + (h.insider ? h.pct : 0); }, 0),
        insiderKnown: true, owners: hs.slice(0, 20)
      };
    }
    var best = null, bestV = -1;
    (r.markets || []).forEach(function (mk) {
      var lp = mk.lp || {}, v = (num(lp.quoteUSD) || 0) + (num(lp.baseUSD) || 0);
      if (v > bestV) { bestV = v; best = lp; }
    });
    var tok = r.token || {};
    return {
      holders: holders,
      lpLockedPct: best && num(best.lpLockedPct) != null ? num(best.lpLockedPct) : null,
      mint: { mintActive: !!(r.mintAuthority || tok.mintAuthority), freezeActive: !!(r.freezeAuthority || tok.freezeAuthority),
        supply: num(tok.supply), decimals: num(tok.decimals), ext: [], from: 'RugCheck' },
      rc: {
        score: num(r.score_normalised), rugged: !!r.rugged, totalHolders: num(r.totalHolders),
        risks: (r.risks || []).slice(0, 10).map(function (x) { return { name: String(x.name || '').slice(0, 60), level: String(x.level || ''), value: String(x.value || '').slice(0, 40) }; }),
        insiderNetworks: Array.isArray(r.insiderNetworks) ? r.insiderNetworks.length : 0,
        graphInsiders: num(r.graphInsidersDetected) || 0,
        launchpad: r.launchpad && r.launchpad.name ? String(r.launchpad.name).slice(0, 30) : ''
      }
    };
  }

  /* ---------- RPC-derived facts ---------- */
  function rpcMintInfo(mint) {
    return rpcCall('getAccountInfo', [mint, { encoding: 'jsonParsed', commitment: 'confirmed' }]).then(function (r) {
      var v = r.v && r.v.value, info = v && v.data && v.data.parsed && v.data.parsed.info;
      if (!info) throw new Error('mint account not parsed');
      var ext = (info.extensions || []).map(function (x) { return x.extension; });
      var feeBps = 0; (info.extensions || []).forEach(function (x) {
        if (x.extension === 'transferFeeConfig' && x.state) {
          var nf = x.state.newerTransferFee || {}; feeBps = Math.max(feeBps, num(nf.transferFeeBasisPoints) || 0);
        }
      });
      var owner = v && v.owner;
      var standard = 'unknown';
      if (owner === 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') standard = 'SPL';
      else if (owner === 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb') standard = 'Token-2022';
      return { mintActive: !!info.mintAuthority, freezeActive: !!info.freezeAuthority, supply: num(info.supply), decimals: num(info.decimals),
        ext: ext, feeBps: feeBps, standard: standard, program: owner, from: 'RPC (' + r.via + ')' };
    });
  }
  function rpcHolders(mint, pairAddress, supply) {
    return rpcCall('getTokenLargestAccounts', [mint, { commitment: 'confirmed' }]).then(function (r) {
      var list = (r.v && r.v.value) || [];
      if (!list.length) throw new Error('no largest accounts');
      var addrs = list.map(function (x) { return x.address; });
      return rpcCall('getMultipleAccounts', [addrs, { encoding: 'jsonParsed' }]).then(function (m) {
        var vals = (m.v && m.v.value) || [];
        var rows = list.map(function (x, i) {
          var info = vals[i] && vals[i].data && vals[i].data.parsed && vals[i].data.parsed.info;
          return { acct: x.address, owner: info ? info.owner : x.address, amount: num(x.amount) || 0 };
        }).filter(function (x) { return x.owner !== pairAddress; });
        var sup = supply || list.reduce(function (a, x) { return a + (num(x.amount) || 0); }, 0);
        var hs = rows.map(function (x) { return { owner: x.owner, pct: sup ? x.amount / sup * 100 : 0, insider: false }; });
        return { from: 'RPC (' + m.via + ')', n: hs.length, top1: hs[0] ? hs[0].pct : 0,
          top10: hs.slice(0, 10).reduce(function (a, h) { return a + h.pct; }, 0), insiderPct: null, insiderKnown: false, owners: hs };
      });
    });
  }

  /* ======================================================================
   * 3b. HELIUS: DAS getAsset + trade-pattern analysis (needs key)
   * ==================================================================== */
  function heliusAsset(mint) {
    return LIM.heliusDas.acquire().then(function () {
      heliusCredits += 10;
      return timedFetch(heliusRpcUrl(), { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 'avx', method: 'getAsset', params: { id: mint } }) }, 15000);
    }).then(function (res) {
      if (!res.ok) throw httpError(res, 'helius getAsset'); return res.json();
    }).then(function (j) {
      if (j.error) throw new Error(String(j.error.message || 'DAS error').slice(0, 100));
      var ti = (j.result && j.result.token_info) || {};
      hOk('helius:das');
      return { mintActive: !!ti.mint_authority, freezeActive: !!ti.freeze_authority, supply: num(ti.supply), decimals: num(ti.decimals), ext: [], from: 'Helius DAS' };
    }, function (e) { hFail('helius:das', e); throw e; });
  }
  function heliusParse(sigs) {
    return LIM.heliusEnh.acquire().then(function () {
      heliusCredits += 100;
      return timedFetch('https://api-mainnet.helius-rpc.com/v0/transactions/?api-key=' + encodeURIComponent(getKey()),
        { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ transactions: sigs.slice(0, 100) }) }, 25000);
    }).then(function (res) {
      if (!res.ok) throw httpError(res, 'helius enhanced'); return res.json();
    }).then(function (j) { hOk('helius:enhanced'); return Array.isArray(j) ? j : []; }, function (e) { hFail('helius:enhanced', e); throw e; });
  }
  function buyStats(txs, mint) {
    var counts = {}, total = 0;
    txs.forEach(function (tx) {
      var isBuy = (tx.tokenTransfers || []).some(function (t) { return t.mint === mint && t.toUserAccount && t.toUserAccount === tx.feePayer; });
      if (isBuy) { total++; counts[tx.feePayer] = (counts[tx.feePayer] || 0) + 1; }
    });
    var wallets = Object.keys(counts), rep = 0, top = 0;
    wallets.forEach(function (w) { if (counts[w] >= 3) rep += counts[w]; if (counts[w] > top) top = counts[w]; });
    return { buys: total, unique: wallets.length, repeatShare: total ? rep / total : 0, topShare: total ? top / total : 0, counts: counts };
  }
  function heliusTrades(m, owners) {
    var pair = m.pairAddress, mint = m.addr, all = [], before, complete = false, page = 0;
    function pageSigs() {
      var p = { limit: 1000 }; if (before) p.before = before;
      return rpcCall('getSignaturesForAddress', [pair, p], { only: 'helius' }).then(function (r) {
        var list = r.v || []; all = all.concat(list); page++;
        if (list.length < 1000) { complete = true; return; }
        before = list[list.length - 1].signature;
        if (page < 3 && m.ageMs != null && m.ageMs <= 6 * 3600e3) return pageSigs();
      });
    }
    return pageSigs().then(function () {
      var ok = all.filter(function (s) { return !s.err; });
      var latest = ok.slice(0, 100).map(function (s) { return s.signature; });
      if (!latest.length) throw new Error('no signatures for pair');
      return heliusParse(latest).then(function (txs) {
        var st = buyStats(txs, mint);
        var out = { sampleBuys: st.buys, uniqueBuyers: st.unique, repeatShare: st.repeatShare, topWalletShare: st.topShare, early: null, sampleTx: txs.length };
        if (!complete || m.ageMs == null || m.ageMs > 6 * 3600e3 || ok.length < 5) return out;
        var earliest = ok.slice(-100).reverse(); // oldest first
        var firstSlot = earliest[0].slot;
        return heliusParse(earliest.map(function (s) { return s.signature; })).then(function (etx) {
          var snipers = {}, snipeTx = 0, buys = 0;
          etx.forEach(function (tx) {
            var isBuy = (tx.tokenTransfers || []).some(function (t) { return t.mint === mint && t.toUserAccount && t.toUserAccount === tx.feePayer; });
            if (!isBuy) return; buys++;
            if (tx.slot <= firstSlot + 2) { snipeTx++; snipers[tx.feePayer] = 1; }
          });
          var held = 0; (owners || []).forEach(function (o) { if (snipers[o.owner]) held += o.pct; });
          out.early = { slots: 3, earlyBuys: buys, sniperBuys: snipeTx, sniperWallets: Object.keys(snipers).length, sniperShare: buys ? snipeTx / buys : 0, heldPct: held };
          return out;
        });
      });
    });
  }

  /* ======================================================================
   * DEEP CHECK orchestration (only called for tokens that passed the DEX Screener filters)
   * ==================================================================== */
  var tradesCache = {};
  function deepCheck(m, opts) {
    var hasKey = !!getKey();
    var d = { t: Date.now(), src: { rugcheck: { s: 'skip', note: '' }, rpc: { s: 'skip', note: '' }, helius: { s: hasKey ? 'skip' : 'off', note: hasKey ? '' : 'Helius not connected' } },
      mint: null, holders: null, lpLockedPct: null, rc: null, trades: null };
    var pRug = opts.rugcheck === false ? Promise.resolve() : rugcheckReport(m.addr).then(function (r) {
      var n = normRugCheck(r, m.pairAddress); d.rc = n.rc; d.holders = n.holders; d.lpLockedPct = n.lpLockedPct; d._rcMint = n.mint;
      d.src.rugcheck = { s: 'ok', note: '' };
    }, function (e) { d.src.rugcheck = { s: 'fail', note: classifyErr(e).note }; });

    var pMint = rpcMintInfo(m.addr).then(function (mi) { d.mint = mi; d.src.rpc = { s: 'ok', note: mi.from }; }, function (e) {
      d.src.rpc = { s: 'fail', note: String(e.message).slice(0, 90) };
    });
    var pHel = hasKey ? heliusAsset(m.addr).then(function (a) {
      d.src.helius = { s: 'ok', note: 'getAsset' }; if (!d.mint) d.mint = a;
      else if (a.mintActive !== d.mint.mintActive || a.freezeActive !== d.mint.freezeActive) d.mintDisagree = true;
    }, function (e) { d.src.helius = { s: 'fail', note: classifyErr(e).note }; }) : Promise.resolve();

    return Promise.all([pRug, pMint, pHel]).then(function () {
      if (!d.mint && d._rcMint) d.mint = d._rcMint;
      else if (d.mint && d._rcMint && (d._rcMint.mintActive !== d.mint.mintActive || d._rcMint.freezeActive !== d.mint.freezeActive)) d.mintDisagree = true;
      // top holders: RugCheck first; RPC (getTokenLargestAccounts) fills in if RugCheck had none
      if (d.holders) return;
      return rpcHolders(m.addr, m.pairAddress, d.mint && d.mint.supply).then(function (h) {
        d.holders = h; if (d.src.rpc.s !== 'ok') d.src.rpc = { s: 'ok', note: h.from };
      }, function (e) { if (d.src.rpc.s !== 'ok') d.src.rpc = { s: 'fail', note: String(e.message).slice(0, 90) }; else d.src.rpc.note += ' · holders unavailable'; });
    }).then(function () {
      if (!hasKey || opts.heliusTrades === false) return;
      var c = tradesCache[m.addr];
      if (c && Date.now() - c.t < 30 * 60e3) { d.trades = c.v; return; }
      if (opts.tradesBudget && opts.tradesBudget.left <= 0) { d.src.helius.note += (d.src.helius.note ? ' · ' : '') + 'trade analysis queued'; return; }
      if (opts.tradesBudget) opts.tradesBudget.left--;
      return heliusTrades(m, d.holders && d.holders.owners).then(function (t) {
        d.trades = t; tradesCache[m.addr] = { t: Date.now(), v: t };
        d.src.helius = { s: 'ok', note: 'getAsset + trade pattern' };
      }, function (e) { d.src.helius = { s: d.src.helius.s === 'ok' ? 'ok' : 'fail', note: (d.src.helius.s === 'ok' ? 'getAsset ok · ' : '') + 'trades: ' + String(e.message).slice(0, 70) }; });
    }).then(function () { delete d._rcMint; return d; });
  }

  window.ApexVoidXSources = {
    PumpPortal: PP, health: health, HEALTH_ORDER: HEALTH_ORDER, HEALTH_LABEL: HEALTH_LABEL,
    hOk: hOk, hFail: hFail,
    helius: { getKey: getKey, setKey: setKey, connected: function () { return !!getKey(); }, credits: function () { return heliusCredits; } },
    rpcCall: rpcCall, rugcheckReport: rugcheckReport, deepCheck: deepCheck,
    _normRugCheck: normRugCheck, _buyStats: buyStats, B58: B58
  };
})();
