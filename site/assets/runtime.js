/* ApexVoidX Universal Runtime + ApexVoice (ur-v1), 2026-12-22.

   Dual intelligence, one governed runtime:
     Native core ......... always on, no provider, no network.
       Grading/vault/discovery owners stay where they are
       (grader.js, learning.js, ACI/HODE/ODI/ACS/IME/PEL);
       this module owns modes, permissions, voice session
       logic, mission continuity, sync conflict discipline,
       provider interchange and local sealing. Delegate,
       never duplicate.
     AI extensions ....... opt-in only. Every AI contribution
       is tagged ai:<provider>, native work is tagged
       native, and both must carry shared evidence, memory,
       permission and provenance ids or they are refused.
   Five modes: native, assisted, hybrid, autonomous,
   private-offline. Defaults: all AI off. Grants are
   granular (provider, per-agent, per-memory-store, egress,
   AI actions, AI learning, audio retention, online
   fallback), revocable immediately, never inherited
   between agents, and spoof-proof: only === true counts,
   truthy strings/1/objects are refused. Unknown modes,
   permissions and actions are refused (fail closed).

   ApexVoice is session logic only. Capability detection
   reports what the supplied environment actually has and
   claims nothing more: browser speech recognition and
   remote synthesis voices may use a vendor cloud in some
   browsers, so in native and private-offline modes both
   are disabled unless a local engine/voice is explicitly
   declared; text-to-speech is claimed only for
   voices the environment itself reports. Push-to-talk is
   the default; continuous listening requires explicit
   enable. Transcripts are provenance records with
   isProof:false, never verified fact, retained only as
   the audio-retention permission allows.

   Continuity: mission state is hash-chained; tamper,
   rollback and same-length fork restores are refused.
   Sync never silently overwrites newer state: older or
   equal-divergent/concurrent records become recorded
   conflicts with both versions retained. Private-offline
   flush is always denied and the queue is preserved.
   Sealing uses WebCrypto AES-GCM with a PBKDF2-derived
   key where available; where it is not, the result says
   encrypted:false with a reason — never fake encryption.

   Advisory re scores: scoreEffect/confidenceEffect/
   publicationEffect are always "none". Asserted scores,
   verified flags and approvals in input are dropped,
   never trusted. Inputs are never mutated. Mechanism
   only, not demonstrated on real resolved records, not
   AGI/ASI, rating unchanged by this module. */
(function (root) {
  "use strict";
  var SPEC = Object.freeze({
    version: "ur-v1",
    mechanism: true,
    demonstratedOnRealRecords: false,
    evidenceClass: "mechanism-only",
    advisory: true,
    scoreEffect: "none",
    confidenceEffect: "none",
    publicationEffect: "none",
    autoPromotion: false,
    autoPublication: false,
    ownerApprovalRequired: true,
    nativeCapabilities: Object.freeze([
      "claim-grading", "verdict-vault", "discovery",
      "investigation", "mission-continuity", "voice-session",
      "permission-governance", "local-sealing",
      "sync-conflict-discipline", "provenance-ledger"]),
    aiExtensions: Object.freeze([
      "ai-provider-call", "ai-agent-action", "ai-learning",
      "cloud-sync", "online-fallback"]),
    aiOptInOnly: true,
    modes: Object.freeze(["native", "assisted", "hybrid",
      "autonomous", "private-offline"]),
    defaultMode: "native",
    permissionKinds: Object.freeze(["provider", "agent",
      "memoryRead", "memoryWrite", "dataEgress", "aiActions",
      "aiLearning", "audioRetention", "onlineFallback"]),
    authorizeActions: Object.freeze(["native-op", "ai-call",
      "agent-action", "ai-learning", "memory-read", "memory-write",
      "egress", "online-fallback", "audio-retain",
      "voice-recognition", "voice-synthesis"]),
    audioRetentionLevels: Object.freeze(["none", "transcript",
      "audio"]),
    voiceStates: Object.freeze(["idle", "listening",
      "processing", "speaking", "interrupted"]),
    pushToTalkDefault: true,
    continuousListeningDefault: false,
    providerKinds: Object.freeze(["ai", "audio", "cloud"]),
    delegation: Object.freeze({
      grading: "grader.js", vault: "learning.js",
      learning: "aci.js", discovery: "hode.js + beyond-frontier.js",
      runtime: "runtime.js (this module)",
      voice: "runtime.js ApexVoice session logic + browser speech APIs where present"
    }),
    honestLimits: Object.freeze([
      "browser speech recognition and remote synthesis voices may use a vendor cloud; native and private-offline disable both unless a local engine/voice is declared",
      "text-to-speech is claimed only for voices the environment reports; no voice quality or language coverage claim",
      "sealing is real AES-GCM only where WebCrypto subtle is available; otherwise encrypted:false is reported",
      "sync transport is caller-supplied; this module governs permission and conflicts, it makes no network calls",
      "transcripts and spoken conversions are drafts with isProof:false, never verified fact"]),
    maxProviders: 32,
    maxAgents: 64,
    maxStores: 64,
    maxRegistryProviders: 64,
    maxQueueItems: 1000,
    maxMissionEvents: 5000,
    maxTranscripts: 1000,
    maxTextLength: 4000,
    maxIdLength: 80
  });

  function hash(s) { var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return ("0000000" + (h >>> 0).toString(16)).slice(-8); }
  function stable(v, depth) {
    depth = depth || 0;
    if (depth > 64) throw new Error("value nested too deeply");
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(function (x) {
      return stable(x, depth + 1); }).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + stable(v[k], depth + 1); }).join(",") + "}";
  }
  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  /* Own-property lookup: ids like "constructor"/"toString" are
     valid ids and must never resolve to inherited members. */
  function own(obj, key) {
    return isObj(obj) && Object.prototype.hasOwnProperty.call(obj, key)
      ? obj[key] : undefined;
  }
  /* stable() throws past depth 64; internal callers use this
     so deep/circular-shaped input is refused, never thrown. */
  function safeStable(v) {
    try { return stable(v); } catch (e) { return null; }
  }
  function validVersionVector(v) {
    if (v === undefined) return true;
    if (!isObj(v) || Object.keys(v).length > 64) return false;
    return Object.keys(v).every(function (k) {
      return validId(k) && Number.isInteger(v[k]) &&
        v[k] >= 0 && v[k] <= 1000000000;
    });
  }
  var MAX_PAYLOAD_CHARS = 100000;
  function payloadOk(payload) {
    if (payload === undefined || payload === null) return true;
    var s = safeStable(payload);
    return s !== null && s.length <= MAX_PAYLOAD_CHARS;
  }
  /* Deep clone via JSON; circular/over-deep input returns null
     so callers refuse instead of throwing or mutating input. */
  function clone(v) {
    if (v === undefined) return undefined;
    try { return JSON.parse(JSON.stringify(v)); }
    catch (e) { return null; }
  }
  function advisory(extra) {
    var o = isObj(extra) ? extra : {};
    o.version = SPEC.version; o.mechanism = true;
    o.demonstratedOnRealRecords = false;
    o.evidenceClass = SPEC.evidenceClass;
    o.scoreEffect = "none"; o.confidenceEffect = "none";
    o.publicationEffect = "none"; o.autoPromotion = false;
    o.discoveryClaim = false;
    return o;
  }
  function refuse(reason, extra) {
    var o = isObj(extra) ? extra : {};
    o.ok = false; o.reason = reason;
    return advisory(o);
  }
  function validId(v) {
    return typeof v === "string" && v.length > 0 &&
      v.length <= SPEC.maxIdLength &&
      /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(v);
  }
  function cleanText(v, max) {
    return typeof v === "string" ? v.trim().slice(0, max || SPEC.maxTextLength) : "";
  }
  function cleanIdList(v, cap) {
    if (!Array.isArray(v) || v.length > 4096) return null;
    var out = [], seen = Object.create(null);
    for (var i = 0; i < v.length; i++) {
      if (!validId(v[i])) return null;
      if (!seen[v[i]]) { seen[v[i]] = true; out.push(v[i]); }
      if (out.length > (cap || 64)) return null;
    }
    return out;
  }
  function nowIso(now) {
    if (typeof now === "string" && !isNaN(Date.parse(now))) return new Date(now).toISOString();
    if (typeof now === "number" && isFinite(now)) return new Date(now).toISOString();
    return new Date().toISOString();
  }

  /* ===== 1. Dual intelligence: tagged contributions =====
     Native and AI work share one evidence/memory/permission/
     provenance discipline and stay distinguishable forever.
     Asserted score/verified/approval fields are dropped. */
  function tagContribution(input) {
    var raw = clone(input);
    if (!isObj(raw)) return refuse("contribution must be an object (circular input refused)");
    var source = raw.source;
    var provider = null;
    if (source === "native") { /* native core */ }
    else if (typeof source === "string" && source.indexOf("ai:") === 0 &&
        validId(source.slice(3))) provider = source.slice(3);
    else return refuse("untagged or unknown contribution source refused; " +
      "source must be native or ai:<provider>");
    var evidenceIds = cleanIdList(raw.evidenceIds);
    var memoryIds = cleanIdList(raw.memoryIds);
    if (!evidenceIds || evidenceIds.length === 0)
      return refuse("shared evidence ids required");
    if (!memoryIds || memoryIds.length === 0)
      return refuse("shared memory ids required");
    if (!validId(raw.permissionId))
      return refuse("shared permission id required");
    if (!validId(raw.provenanceId))
      return refuse("shared provenance id required");
    var text = cleanText(raw.text);
    if (!text) return refuse("contribution text required");
    return advisory({ ok: true, component: "contribution",
      contribution: {
        id: validId(raw.id) ? raw.id
          : "contrib-" + hash(stable({ source: source, text: text,
              provenanceId: raw.provenanceId })),
        source: source,
        origin: provider ? "ai-extension" : "native-core",
        provider: provider,
        text: text,
        evidenceIds: evidenceIds,
        memoryIds: memoryIds,
        permissionId: raw.permissionId,
        provenanceId: raw.provenanceId,
        at: nowIso(raw.at),
        isProof: false,
        verified: false,
        status: "draft"
      },
      note: "Tagged " + source + "; distinguishable from " +
        (provider ? "native" : "AI") + " work, same evidence " +
        "standard. A contribution is never proof." });
  }

  /* ===== 2. Modes + granular permission state machine ===== */
  function validRegistration(v) {
    return typeof v === "string" && v.length <= 80 &&
      /^reg-[A-Za-z0-9-]+$/.test(v);
  }
  /* Live registration tokens issued by registries in this
     process. Replace/unregister retire the token; a restarted
     process starts empty, so persisted grants cannot authorize
     until the provider is re-registered and re-granted. */
  var liveRegistrations = Object.create(null);
  function registrationLive(state, provider, registration) {
    return validRegistration(registration) &&
      own(liveRegistrations, registration) === provider &&
      own(registrationsOf(state), provider) === registration;
  }
  function registrationsOf(s) {
    if (!isObj(s.providerRegistrations)) s.providerRegistrations = {};
    return s.providerRegistrations;
  }
  function defaultPermissions() {
    return { version: SPEC.version, mode: SPEC.defaultMode,
      providers: [], providerRegistrations: {}, agents: {},
      memoryRead: {}, memoryWrite: {},
      dataEgress: false, aiActions: false, aiLearning: false,
      audioRetention: "none", onlineFallback: false };
  }
  /* Strict shape check: a hand-crafted state with truthy
     non-true grants, unknown mode or wrong types is invalid
     and every authorize() against it denies (fail closed). */
  function validPermissionState(s) {
    if (!isObj(s)) return false;
    if (s.version !== SPEC.version) return false;
    if (SPEC.modes.indexOf(s.mode) < 0) return false;
    if (!Array.isArray(s.providers) ||
        s.providers.length > SPEC.maxProviders ||
        !s.providers.every(validId)) return false;
    if (new Set(s.providers).size !== s.providers.length) return false;
    if (s.providerRegistrations !== undefined) {
      if (!isObj(s.providerRegistrations) ||
          Object.keys(s.providerRegistrations).length > SPEC.maxProviders)
        return false;
      for (var rp in s.providerRegistrations) {
        if (!validId(rp) || s.providers.indexOf(rp) < 0 ||
            !validRegistration(s.providerRegistrations[rp])) return false;
      }
    }
    if (!isObj(s.agents) ||
        Object.keys(s.agents).length > SPEC.maxAgents) return false;
    for (var a in s.agents) {
      if (!Object.prototype.hasOwnProperty.call(s.agents, a)) continue;
      var ag = s.agents[a];
      if (!validId(a) || !isObj(ag) || !validId(ag.provider)) return false;
      /* An agent whose provider is not granted is a forged or
         stale state: invalid, so nothing is inherited from it. */
      if (s.providers.indexOf(ag.provider) < 0) return false;
      if (ag.aiCall !== true && ag.aiCall !== false) return false;
      if (ag.actions !== true && ag.actions !== false) return false;
      if (ag.egress !== true && ag.egress !== false) return false;
      if (!cleanIdList(ag.memoryRead) ||
          !cleanIdList(ag.memoryWrite)) return false;
    }
    var stores = ["memoryRead", "memoryWrite"];
    for (var i = 0; i < stores.length; i++) {
      var m = s[stores[i]];
      if (!isObj(m) || Object.keys(m).length > SPEC.maxStores) return false;
      for (var k in m) if (!validId(k) || m[k] !== true) return false;
    }
    if (s.dataEgress !== true && s.dataEgress !== false) return false;
    if (s.aiActions !== true && s.aiActions !== false) return false;
    if (s.aiLearning !== true && s.aiLearning !== false) return false;
    if (s.onlineFallback !== true && s.onlineFallback !== false) return false;
    if (SPEC.audioRetentionLevels.indexOf(s.audioRetention) < 0) return false;
    /* Private-offline state can never carry live egress/fallback
       grants, so leaving the mode cannot silently restore them. */
    if (s.mode === "private-offline" &&
        (s.dataEgress === true || s.onlineFallback === true)) return false;
    return true;
  }
  function aiModePermits(mode) {
    return mode === "assisted" || mode === "hybrid" || mode === "autonomous";
  }
  function grant(state, request) {
    var s = clone(state), r = clone(request);
    if (!validPermissionState(s))
      return refuse("invalid permission state; grant refused", { state: null });
    if (!isObj(r) || SPEC.permissionKinds.indexOf(r.kind) < 0)
      return refuse("unknown permission kind refused", { state: s });
    /* Spoof-proof: an explicit value must be === true. */
    if (r.value !== undefined && r.kind !== "audioRetention" && r.value !== true)
      return refuse("grant value must be exactly true; truthy spoofs refused",
        { state: s });
    if (r.kind === "provider") {
      if (!validId(r.provider)) return refuse("valid provider id required", { state: s });
      if (r.registration !== undefined && !validRegistration(r.registration))
        return refuse("valid provider registration required", { state: s });
      if (s.providers.indexOf(r.provider) < 0) {
        if (s.providers.length >= SPEC.maxProviders)
          return refuse("provider capacity cap reached", { state: s });
        s.providers.push(r.provider);
      }
      /* Authorization binds to one registration instance. An
         unbound (id-only) grant clears any prior binding, so
         registry-mediated use fails closed until re-grant. */
      if (r.registration === undefined)
        delete registrationsOf(s)[r.provider];
      else registrationsOf(s)[r.provider] = r.registration;
    } else if (r.kind === "agent") {
      if (!validId(r.agent) || !validId(r.provider))
        return refuse("valid agent and provider ids required", { state: s });
      if (s.providers.indexOf(r.provider) < 0)
        return refuse("agent provider is not granted; grant the provider first",
          { state: s });
      var p = isObj(r.permissions) ? r.permissions : {};
      var fields = ["aiCall", "actions", "egress"];
      for (var i = 0; i < fields.length; i++)
        if (p[fields[i]] !== undefined && p[fields[i]] !== true &&
            p[fields[i]] !== false)
          return refuse("agent permission " + fields[i] +
            " must be exactly true or false; spoof refused", { state: s });
      var mr = cleanIdList(p.memoryRead || []);
      var mw = cleanIdList(p.memoryWrite || []);
      if (!mr || !mw) return refuse("agent memory stores must be valid id lists",
        { state: s });
      if (own(s.agents, r.agent) === undefined &&
          Object.keys(s.agents).length >= SPEC.maxAgents)
        return refuse("agent capacity cap reached", { state: s });
      /* Per-agent grant only; nothing is inherited from the
         provider grant or from any other agent. */
      s.agents[r.agent] = { provider: r.provider,
        aiCall: p.aiCall === true, actions: p.actions === true,
        egress: p.egress === true, memoryRead: mr, memoryWrite: mw };
    } else if (r.kind === "memoryRead" || r.kind === "memoryWrite") {
      if (!validId(r.store)) return refuse("valid memory store id required", { state: s });
      if (own(s[r.kind], r.store) === undefined &&
          Object.keys(s[r.kind]).length >= SPEC.maxStores)
        return refuse("memory store capacity cap reached", { state: s });
      s[r.kind][r.store] = true;
    } else if (r.kind === "audioRetention") {
      if (SPEC.audioRetentionLevels.indexOf(r.value) < 0)
        return refuse("audioRetention must be none, transcript or audio",
          { state: s });
      s.audioRetention = r.value;
    } else { /* dataEgress / aiActions / aiLearning / onlineFallback */
      if (s.mode === "private-offline" &&
          (r.kind === "dataEgress" || r.kind === "onlineFallback"))
        return refuse("private-offline: egress/online-fallback grants " +
          "refused so leaving the mode cannot restore them",
          { state: s });
      s[r.kind] = true;
    }
    return advisory({ ok: true, component: "permission-grant",
      kind: r.kind, state: s,
      note: "Grant applies immediately; revoke takes effect immediately too." });
  }
  function revoke(state, request) {
    var s = clone(state), r = clone(request);
    if (!validPermissionState(s))
      return refuse("invalid permission state; revoke refused", { state: null });
    if (!isObj(r) || SPEC.permissionKinds.indexOf(r.kind) < 0)
      return refuse("unknown permission kind refused", { state: s });
    var killedAgents = [];
    if (r.kind === "provider") {
      if (!validId(r.provider)) return refuse("valid provider id required", { state: s });
      s.providers = s.providers.filter(function (x) { return x !== r.provider; });
      delete registrationsOf(s)[r.provider];
      /* Revoking a provider kills its agents immediately. */
      Object.keys(s.agents).forEach(function (a) {
        if (s.agents[a].provider === r.provider) {
          killedAgents.push(a); delete s.agents[a];
        }
      });
    } else if (r.kind === "agent") {
      if (!validId(r.agent)) return refuse("valid agent id required", { state: s });
      if (own(s.agents, r.agent) !== undefined) {
        killedAgents.push(r.agent); delete s.agents[r.agent]; }
    } else if (r.kind === "memoryRead" || r.kind === "memoryWrite") {
      if (!validId(r.store)) return refuse("valid memory store id required", { state: s });
      delete s[r.kind][r.store];
    } else if (r.kind === "audioRetention") {
      s.audioRetention = "none";
    } else {
      s[r.kind] = false;
    }
    /* Autonomous without its aiActions grant must not persist:
       revoking the grant downgrades the mode immediately. */
    var downgraded = false;
    if (r.kind === "aiActions" && s.mode === "autonomous") {
      s.mode = "hybrid"; downgraded = true;
    }
    return advisory({ ok: true, component: "permission-revoke",
      kind: r.kind, state: s, killedAgents: killedAgents,
      modeDowngraded: downgraded,
      note: "Revocation is immediate; no grace period, no inheritance." +
        (downgraded ? " Autonomous downgraded to hybrid." : "") });
  }
  function setMode(state, mode) {
    var s = clone(state);
    if (!validPermissionState(s))
      return refuse("invalid permission state; mode change refused", { state: null });
    if (SPEC.modes.indexOf(mode) < 0)
      return refuse("unknown mode refused", { state: s });
    if (mode === "autonomous" && s.aiActions !== true)
      return refuse("autonomous mode requires an explicit aiActions grant",
        { state: s });
    s.mode = mode;
    if (mode === "private-offline") {
      /* Forced off in state, not merely denied at authorize
         time, so leaving the mode cannot silently restore
         egress or online fallback. */
      s.onlineFallback = false;
      s.dataEgress = false;
    }
    return advisory({ ok: true, component: "mode", mode: mode, state: s,
      aiEnabled: aiModePermits(mode),
      note: mode === "native" || mode === "private-offline"
        ? "AI disabled in this mode; native core remains fully available."
        : "AI extensions remain opt-in per provider/agent grant." });
  }
  function deny(action, reason) {
    return advisory({ ok: true, component: "authorize", action: action,
      allowed: false, decision: "deny", reason: reason });
  }
  function allow(action, reason) {
    return advisory({ ok: true, component: "authorize", action: action,
      allowed: true, decision: "allow", reason: reason });
  }
  function authorize(state, request) {
    var s = clone(state), r = clone(request);
    if (!isObj(r) || SPEC.authorizeActions.indexOf(r.action) < 0)
      return deny(isObj(r) ? r.action : null, "unknown action refused");
    if (!validPermissionState(s))
      return deny(r.action, "invalid permission state; fail closed");
    var mode = s.mode, action = r.action;
    if (action === "native-op")
      return allow(action, "native core is always on, in every mode");
    if (action === "audio-retain") {
      var want = r.retention;
      if (SPEC.audioRetentionLevels.indexOf(want) < 0)
        return deny(action, "unknown retention level refused");
      if (want === "none") return allow(action, "retaining nothing needs no grant");
      if (want === "transcript" && s.audioRetention !== "none")
        return allow(action, "transcript retention granted");
      if (want === "audio" && s.audioRetention === "audio")
        return allow(action, "audio retention explicitly granted");
      return deny(action, "audio retention is " + s.audioRetention +
        "; " + want + " retention not granted");
    }
    if (action === "voice-recognition" || action === "voice-synthesis") {
      /* Native and private-offline make no network calls, and
         browser recognition / remote synthesis voices may use a
         vendor cloud: local engine/voice only in those modes. */
      var local = action === "voice-recognition"
        ? r.localEngine === true : r.localVoice === true;
      if ((mode === "private-offline" || mode === "native") && !local)
        return deny(action, mode + ": browser speech may use a vendor " +
          "cloud and no local " +
          (action === "voice-recognition" ? "engine" : "voice") +
          " is declared");
      return allow(action, local
        ? "local speech declared"
        : "speech permitted; vendor-cloud possibility disclosed");
    }
    if (action === "egress" || action === "online-fallback") {
      if (mode === "private-offline")
        return deny(action, "private-offline: network denied, egress denied, " +
          "online fallback forced off");
      if (mode === "native")
        return deny(action, "native mode makes no network calls");
      if (r.agent !== undefined) {
        var agE = validId(r.agent) ? own(s.agents, r.agent) : null;
        if (!agE) return deny(action, "unknown agent; no inherited egress");
        if (s.providers.indexOf(agE.provider) < 0)
          return deny(action, "agent provider not granted; no egress");
        if (!registrationLive(s, agE.provider, r.registration))
          return deny(action, "provider registration changed or unbound; " +
            "prior authorization invalidated, re-grant required");
        if (agE.egress !== true)
          return deny(action, "agent has no egress grant (no inheritance)");
      }
      if (s.dataEgress !== true)
        return deny(action, "data egress not granted");
      if (action === "online-fallback" && s.onlineFallback !== true)
        return deny(action, "online fallback not granted");
      return allow(action, "egress granted in " + mode + " mode");
    }
    if (action === "memory-read" || action === "memory-write") {
      if (!validId(r.store)) return deny(action, "valid memory store id required");
      if (r.agent !== undefined) {
        if (!aiModePermits(mode))
          return deny(action, "AI disabled in " + mode + " mode");
        var agM = validId(r.agent) ? own(s.agents, r.agent) : null;
        if (!agM) return deny(action, "unknown agent; no inherited memory access");
        if (s.providers.indexOf(agM.provider) < 0)
          return deny(action, "agent provider not granted; no memory access");
        if (!registrationLive(s, agM.provider, r.registration))
          return deny(action, "provider registration changed or unbound; " +
            "prior authorization invalidated, re-grant required");
        var list = action === "memory-read" ? agM.memoryRead : agM.memoryWrite;
        if (list.indexOf(r.store) < 0)
          return deny(action, "agent has no " + action + " grant for store " +
            r.store + " (no inheritance)");
        return allow(action, "per-agent memory grant for " + r.store);
      }
      var map = action === "memory-read" ? s.memoryRead : s.memoryWrite;
      if (own(map, r.store) !== true)
        return deny(action, "no " + action + " grant for store " + r.store);
      return allow(action, "memory grant for " + r.store);
    }
    /* ai-call / agent-action / ai-learning */
    if (!aiModePermits(mode))
      return deny(action, "AI disabled in " + mode + " mode");
    if (!validId(r.provider) || s.providers.indexOf(r.provider) < 0)
      return deny(action, "provider not granted (AI is opt-in)");
    /* Registry-mediated calls carry the current registration;
       replacement/removal/restart changes it and prior grants
       no longer authorize. Explicit re-grant is required. */
    if (!registrationLive(s, r.provider, r.registration))
      return deny(action, "provider registration changed or unbound; " +
        "prior authorization invalidated, re-grant required");
    if (action === "ai-learning" && s.aiLearning !== true)
      return deny(action, "AI learning not granted");
    if (action === "agent-action" && r.agent === undefined)
      return deny(action, "agent-action requires an identified agent");
    if (r.agent !== undefined) {
      var ag = validId(r.agent) ? own(s.agents, r.agent) : null;
      if (!ag) return deny(action, "unknown agent; provider grant is not inherited");
      if (ag.provider !== r.provider)
        return deny(action, "agent belongs to provider " + ag.provider +
          ", not " + r.provider);
      if (action === "ai-call" && ag.aiCall !== true)
        return deny(action, "agent has no ai-call grant (no inheritance)");
      if (action === "agent-action") {
        if (mode === "assisted")
          return deny(action, "assisted mode: AI advises, the owner acts");
        if (s.aiActions !== true)
          return deny(action, "AI actions not granted");
        if (ag.actions !== true)
          return deny(action, "agent has no actions grant (no inheritance)");
      }
    } else if (action === "agent-action") {
      return deny(action, "agent-action requires an identified agent");
    }
    return allow(action, "provider " + r.provider + " granted in " + mode + " mode");
  }
  function effectivePermissions(state) {
    var s = clone(state);
    if (!validPermissionState(s))
      return refuse("invalid permission state", { state: null });
    return advisory({ ok: true, component: "effective-permissions",
      mode: s.mode, aiEnabled: aiModePermits(s.mode),
      networkPermitted: aiModePermits(s.mode) && s.dataEgress === true,
      providers: s.providers.slice(),
      agents: Object.keys(s.agents).sort(),
      memoryReadStores: Object.keys(s.memoryRead).sort(),
      memoryWriteStores: Object.keys(s.memoryWrite).sort(),
      dataEgress: s.dataEgress, aiActions: s.aiActions,
      aiLearning: s.aiLearning, audioRetention: s.audioRetention,
      onlineFallback: s.onlineFallback, state: s });
  }

  /* ===== 3. ApexVoice session logic (no unsupported claims) ===== */
  function detectVoiceCapabilities(env) {
    var e = isObj(env) || (env && typeof env === "object") ? env : {};
    var recognitionCtor = typeof e.SpeechRecognition === "function"
      ? e.SpeechRecognition
      : (typeof e.webkitSpeechRecognition === "function"
        ? e.webkitSpeechRecognition : null);
    var synth = e.speechSynthesis && typeof e.speechSynthesis === "object"
      ? e.speechSynthesis : null;
    var localDeclared = e.localSpeechRecognition === true ||
      e.speechRecognitionLocal === true;
    var voices = [];
    if (synth && typeof synth.getVoices === "function") {
      try {
        var rawVoices = synth.getVoices();
        if (Array.isArray(rawVoices))
          voices = rawVoices.slice(0, 200).map(function (v) {
            return { name: cleanText(v && v.name, 100),
              lang: cleanText(v && v.lang, 20),
              localService: !!(v && v.localService === true) };
          }).filter(function (v) { return v.name; });
      } catch (err) { voices = []; }
    }
    return advisory({ ok: true, component: "voice-capabilities",
      speechRecognition: !!recognitionCtor,
      recognitionVendorPrefixed: !!recognitionCtor &&
        typeof e.SpeechRecognition !== "function",
      recognitionLocalDeclared: localDeclared,
      recognitionMayUseVendorCloud: !!recognitionCtor && !localDeclared,
      speechSynthesis: !!(synth && typeof synth.speak === "function" &&
        typeof synth.cancel === "function"),
      utteranceConstructor: typeof e.SpeechSynthesisUtterance === "function",
      microphone: !!(e.navigator && e.navigator.mediaDevices &&
        typeof e.navigator.mediaDevices.getUserMedia === "function"),
      voices: voices,
      localVoices: voices.filter(function (v) { return v.localService; }),
      note: "Flags report only what this environment exposes. " +
        "Browser recognition may use a vendor cloud unless a local " +
        "engine is declared; synthesis is claimed only for voices " +
        "the environment itself reports." });
  }
  function validLanguage(v) {
    return typeof v === "string" &&
      /^[A-Za-z]{2,3}(-[A-Za-z]{2,4})?$/.test(v.trim());
  }
  function cleanVoiceSettings(input, prior) {
    var raw = isObj(input) ? input : {};
    var out = prior ? clone(prior)
      : { language: "en-CA", voice: null, rate: 1, pitch: 1, volume: 1 };
    var refused = [];
    if (raw.language !== undefined) {
      if (validLanguage(raw.language)) out.language = raw.language.trim();
      else refused.push("language");
    }
    if (raw.voice !== undefined) {
      if (raw.voice === null) out.voice = null;
      else if (typeof raw.voice === "string" && raw.voice.trim() &&
          raw.voice.length <= 100) out.voice = raw.voice.trim();
      else refused.push("voice");
    }
    var ranges = { rate: [0.5, 2], pitch: [0, 2], volume: [0, 1] };
    Object.keys(ranges).forEach(function (k) {
      if (raw[k] === undefined) return;
      if (typeof raw[k] === "number" && isFinite(raw[k]))
        out[k] = Math.max(ranges[k][0], Math.min(ranges[k][1], raw[k]));
      else refused.push(k);
    });
    return { settings: out, refused: refused };
  }
  function makeTranscript(input, permissions) {
    var raw = clone(input);
    if (!isObj(raw)) return refuse("transcript input must be an object");
    var text = cleanText(raw.text);
    if (!text) return refuse("transcript text required");
    var s = clone(permissions);
    var retention = validPermissionState(s) ? s.audioRetention : "none";
    var retained = retention !== "none";
    var record = {
      id: validId(raw.id) ? raw.id
        : "transcript-" + hash(stable({ text: text,
            at: typeof raw.at === "string" ? raw.at : "" })),
      text: text,
      at: nowIso(raw.at),
      language: validLanguage(raw.language) ? raw.language.trim() : "en-CA",
      final: raw.final === true,
      provenance: { source: "apexvoice-transcript", isProof: false,
        retained: retained, retention: retention },
      ephemeral: !retained,
      isProof: false,
      verified: false
    };
    /* Text-only retention drops any audio reference; audio is
       kept only under the explicit audio grant. */
    if (retention === "audio" && typeof raw.audioRef === "string" &&
        raw.audioRef.length <= 500) record.audioRef = raw.audioRef;
    return advisory({ ok: true, component: "transcript",
      record: record, retained: retained,
      note: retained
        ? "Retained as " + retention + " per permission; still not proof."
        : "Retention is none: ephemeral only, the store refuses it." });
  }
  /* Store enforcement: retention none => store refuses outright. */
  function storeTranscript(store, record, permissions) {
    if (!Array.isArray(store)) return refuse("transcript store must be an array");
    /* Always rebuild through makeTranscript: a pre-made record's
       asserted isProof/verified/text/audioRef are never trusted. */
    var raw = clone(record);
    if (!isObj(raw)) return refuse("invalid transcript record");
    var made = makeTranscript({ id: raw.id, text: raw.text, at: raw.at,
      language: raw.language, final: raw.final,
      audioRef: raw.audioRef }, permissions);
    if (!made.ok) return refuse(made.reason);
    var rec = made.record;
    var s = clone(permissions);
    var retention = validPermissionState(s) ? s.audioRetention : "none";
    if (retention === "none")
      return refuse("audioRetention is none; transcript store refuses",
        { retained: false, record: rec });
    if (store.length >= SPEC.maxTranscripts)
      return refuse("transcript capacity cap reached", { retained: false });
    var kept = clone(rec);
    kept.ephemeral = false;
    kept.isProof = false; kept.verified = false;
    kept.provenance = { source: "apexvoice-transcript", isProof: false,
      retained: true, retention: retention };
    if (retention !== "audio") delete kept.audioRef;
    store.push(kept);
    return advisory({ ok: true, component: "transcript-store",
      retained: true, record: clone(kept), count: store.length });
  }
  var SPOKEN_KINDS = ["investigation", "task", "evidence", "question"];
  function convertSpoken(input) {
    var raw = clone(input);
    if (!isObj(raw)) return refuse("spoken conversion input must be an object");
    var text = cleanText(raw.text);
    if (!text) return refuse("spoken text required");
    var kind = raw.kind === undefined
      ? (/\?\s*$/.test(text) ? "question" : "investigation") : raw.kind;
    if (SPOKEN_KINDS.indexOf(kind) < 0)
      return refuse("unknown spoken record kind refused");
    /* Asserted score/verified/published fields are dropped:
       speech becomes a draft, never a verified fact. */
    return advisory({ ok: true, component: "spoken-conversion",
      record: {
        id: validId(raw.id) ? raw.id
          : "spoken-" + hash(stable({ text: text, kind: kind,
            at: typeof raw.at === "string" ? raw.at : "" })),
        kind: kind,
        title: text.slice(0, 80),
        body: text,
        status: "draft",
        published: false,
        verified: false,
        isProof: false,
        at: nowIso(raw.at),
        language: validLanguage(raw.language) ? raw.language.trim() : "en-CA",
        provenance: { source: "apexvoice-transcript", isProof: false,
          /* Retained is never asserted bare: it requires the
             transcript id it claims to be retained under. */
          retained: raw.retained === true && validId(raw.transcriptId),
          transcriptId: validId(raw.transcriptId) ? raw.transcriptId : null }
      },
      note: "Structured draft from speech; provenance retained, " +
        "never emitted as verified fact." });
  }
  function createVoiceSession(options) {
    var opts = isObj(clone(options)) ? clone(options) : {};
    var cleaned = cleanVoiceSettings(opts.settings);
    var settings = cleaned.settings;
    var permissions = validPermissionState(clone(opts.permissions))
      ? clone(opts.permissions) : defaultPermissions();
    var state = "idle";
    var continuous = false;
    var listeningLocal = false;
    var transcripts = [];
    var events = [];
    var speakingText = null;
    function log(type, at) {
      events.push({ type: type, state: state, at: nowIso(at) });
      if (events.length > SPEC.maxTranscripts) events.shift();
    }
    function result(ok, extra) {
      var o = isObj(extra) ? extra : {};
      o.ok = ok; o.state = state; o.continuous = continuous;
      o.settings = clone(settings);
      return advisory(o);
    }
    var session = {
      state: function () { return state; },
      settings: function () { return clone(settings); },
      isContinuous: function () { return continuous; },
      transcripts: function () { return clone(transcripts); },
      events: function () { return clone(events); },
      setPermissions: function (next) {
        var s = clone(next);
        if (!validPermissionState(s))
          return result(false, { reason: "invalid permission state refused" });
        permissions = s;
        /* Revocation is immediate inside the live session too:
           listening stops if recognition is no longer authorized,
           and stored transcripts obey the new retention at once. */
        var stoppedListening = false, purged = 0;
        if (state === "listening" &&
            !authorize(permissions, { action: "voice-recognition",
              localEngine: listeningLocal }).allowed) {
          state = "idle"; listeningLocal = false;
          stoppedListening = true; log("listen-revoked");
        }
        if (s.audioRetention === "none") {
          purged = transcripts.length; transcripts = [];
        } else if (s.audioRetention === "transcript") {
          transcripts.forEach(function (tr) { delete tr.audioRef; });
        }
        return result(true, { mode: s.mode,
          stoppedListening: stoppedListening, purgedTranscripts: purged });
      },
      setSettings: function (patch) {
        var c = cleanVoiceSettings(clone(patch), settings);
        settings = c.settings;
        return result(c.refused.length === 0,
          { refused: c.refused,
            reason: c.refused.length
              ? "invalid settings refused, prior values kept: " +
                c.refused.join(", ") : undefined });
      },
      switchLanguage: function (language) {
        if (!validLanguage(language))
          return result(false, { reason: "invalid language tag refused" });
        settings.language = language.trim();
        log("language-switch");
        return result(true, { language: settings.language });
      },
      enableContinuous: function (explicit) {
        if (explicit !== true)
          return result(false, { reason: "continuous listening requires " +
            "explicit enable (exactly true); push-to-talk stays default" });
        continuous = true;
        return result(true, { note: "continuous listening explicitly enabled" });
      },
      disableContinuous: function () {
        continuous = false;
        return result(true, { note: "push-to-talk" });
      },
      startListening: function (input) {
        var raw = isObj(clone(input)) ? clone(input) : {};
        if (state !== "idle" && state !== "interrupted")
          return result(false, { reason: "cannot start listening from " + state });
        var auth = authorize(permissions,
          { action: "voice-recognition", localEngine: raw.localEngine === true });
        if (!auth.allowed) return result(false, { reason: auth.reason });
        state = "listening";
        listeningLocal = raw.localEngine === true;
        log("listen-start", raw.at);
        return result(true, { mode: continuous ? "continuous" : "push-to-talk",
          language: settings.language });
      },
      stopListening: function (input) {
        if (state !== "listening")
          return result(false, { reason: "not listening" });
        state = continuous ? "listening" : "processing";
        if (!continuous) listeningLocal = false;
        log("listen-stop", isObj(input) ? input.at : undefined);
        return result(true, {});
      },
      finishProcessing: function () {
        if (state !== "processing")
          return result(false, { reason: "not processing" });
        state = "idle"; log("processing-done");
        return result(true, {});
      },
      speak: function (text, input) {
        var clean = cleanText(text);
        if (!clean) return result(false, { reason: "nothing to speak" });
        if (state === "listening")
          return result(false, { reason: "stop listening before speaking" });
        var rawIn = isObj(clone(input)) ? clone(input) : {};
        var auth = authorize(permissions, { action: "voice-synthesis",
          localVoice: rawIn.localVoice === true });
        if (!auth.allowed) return result(false, { reason: auth.reason });
        state = "speaking"; speakingText = clean;
        log("speak-start", isObj(input) ? input.at : undefined);
        return result(true, { text: clean, settings: clone(settings),
          note: "Caller drives the actual synthesis; interrupt() barges in." });
      },
      finishSpeaking: function () {
        if (state !== "speaking")
          return result(false, { reason: "not speaking" });
        state = "idle"; speakingText = null; log("speak-done");
        return result(true, {});
      },
      /* Barge-in: cancel speech and go straight to listening. */
      interrupt: function (input) {
        if (state !== "speaking")
          return result(false, { reason: "nothing to interrupt" });
        var rawIn = isObj(clone(input)) ? clone(input) : {};
        var cancelled = speakingText;
        speakingText = null;
        state = "interrupted"; log("interrupted", rawIn.at);
        /* Barge-in still needs recognition authorization: in
           native/private-offline a cloud engine stays denied. */
        var auth = authorize(permissions,
          { action: "voice-recognition",
            localEngine: rawIn.localEngine === true });
        if (!auth.allowed) {
          state = "idle"; listeningLocal = false;
          return result(false, { cancelledSpeech: true,
            cancelledText: cancelled, reason: auth.reason,
            note: "Speech cancelled; listening denied." });
        }
        state = "listening";
        listeningLocal = rawIn.localEngine === true;
        log("listen-start", rawIn.at);
        return result(true, { cancelledSpeech: true,
          cancelledText: cancelled,
          note: "Speech cancelled; now listening (barge-in)." });
      },
      addTranscript: function (input) {
        var made = makeTranscript(
          Object.assign({}, isObj(clone(input)) ? clone(input) : {},
            { language: settings.language }), permissions);
        if (!made.ok) return result(false, { reason: made.reason });
        if (!made.retained)
          return result(true, { record: made.record, retained: false,
            note: made.note });
        var stored = storeTranscript(transcripts, made.record, permissions);
        if (!stored.ok) return result(false, { reason: stored.reason });
        return result(true, { record: stored.record, retained: true });
      },
      convert: function (input) {
        var raw = isObj(clone(input)) ? clone(input) : {};
        if (raw.language === undefined) raw.language = settings.language;
        /* Provenance from the actual store, never asserted:
           retained only when the transcript is really held. */
        var held = null;
        for (var i = 0; i < transcripts.length; i++)
          if ((validId(raw.transcriptId) &&
                transcripts[i].id === raw.transcriptId) ||
              (!validId(raw.transcriptId) &&
                transcripts[i].text === cleanText(raw.text)))
            held = transcripts[i];
        if (held) { raw.transcriptId = held.id; raw.retained = true; }
        else raw.retained = false;
        return convertSpoken(raw);
      },
      serialize: function () {
        var body = { version: SPEC.version, kind: "voice-session",
          settings: clone(settings), continuous: continuous,
          permissions: clone(permissions),
          transcripts: clone(transcripts), events: clone(events) };
        body.hash = hash(safeStable(body) || "");
        return JSON.stringify(body);
      },
      restore: function (json) {
        var parsed;
        try { parsed = typeof json === "string" ? JSON.parse(json) : clone(json); }
        catch (e) { return result(false, { reason: "session unreadable; nothing adopted" }); }
        if (!isObj(parsed) || parsed.kind !== "voice-session" ||
            parsed.version !== SPEC.version)
          return result(false, { reason: "not a ur-v1 voice session; refused" });
        var body = clone(parsed); var claimed = body.hash; delete body.hash;
        var bodyStable = safeStable(body);
        if (bodyStable === null || claimed !== hash(bodyStable))
          return result(false, { reason: "session hash mismatch (tamper); refused" });
        if (!validPermissionState(parsed.permissions))
          return result(false, { reason: "session permissions invalid; refused" });
        settings = cleanVoiceSettings(parsed.settings).settings;
        /* Continuous listening is never restored: it needs a
           fresh explicit enable, like listening itself. */
        continuous = false;
        permissions = clone(parsed.permissions);
        /* Transcripts are rebuilt under the restored retention:
           none drops them all, transcript strips audio refs,
           asserted proof flags never survive. */
        transcripts = [];
        if (Array.isArray(parsed.transcripts) &&
            permissions.audioRetention !== "none") {
          var rawList = parsed.transcripts.slice(0, SPEC.maxTranscripts);
          for (var i = 0; i < rawList.length; i++) {
            var made = makeTranscript(rawList[i], permissions);
            if (made.ok) {
              var rec = made.record;
              rec.ephemeral = false;
              rec.provenance.retained = true;
              transcripts.push(rec);
            }
          }
        }
        events = Array.isArray(parsed.events)
          ? parsed.events.slice(0, SPEC.maxTranscripts)
            .filter(function (e) { return isObj(e) &&
              typeof e.type === "string" && e.type.length <= 40; })
            .map(function (e) { return { type: e.type,
              state: SPEC.voiceStates.indexOf(e.state) >= 0
                ? e.state : "idle", at: nowIso(e.at) }; }) : [];
        state = "idle"; speakingText = null; listeningLocal = false;
        return result(true, { restoredTranscripts: transcripts.length,
          note: "Session resumed idle; listening never auto-resumes." });
      }
    };
    return session;
  }

  /* ===== 4. Mission continuity + sync discipline ===== */
  function cleanMissionFields(raw) {
    var steps = [];
    if (Array.isArray(raw.steps)) {
      for (var i = 0; i < raw.steps.length && i < 1000 &&
          steps.length < 200; i++) {
        var st = raw.steps[i];
        if (isObj(st) && cleanText(st.label, 200))
          steps.push({ id: validId(st.id) ? st.id : "step-" + (i + 1),
            label: cleanText(st.label, 200),
            done: st.done === true });
        else if (typeof st === "string" && st.trim())
          steps.push({ id: "step-" + (i + 1),
            label: cleanText(st, 200), done: false });
      }
    }
    return {
      title: cleanText(raw.title, 200) || "Untitled mission",
      status: ["active", "paused", "complete", "abandoned"]
        .indexOf(raw.status) >= 0 ? raw.status : "active",
      notes: cleanText(raw.notes, 2000),
      steps: steps
    };
  }
  function missionEventHash(ev) {
    var s = safeStable({ seq: ev.seq, type: ev.type, at: ev.at,
      deviceId: ev.deviceId, fields: ev.fields, prevHash: ev.prevHash });
    return s === null ? null : hash(s);
  }
  function verifyMissionChain(m) {
    if (!isObj(m) || m.kind !== "mission" || m.version !== SPEC.version ||
        !validId(m.id) || !Array.isArray(m.events) ||
        m.events.length === 0 || m.events.length > SPEC.maxMissionEvents)
      return { ok: false, reason: "not a ur-v1 mission record" };
    var prev = "genesis";
    for (var i = 0; i < m.events.length; i++) {
      var ev = m.events[i];
      if (!isObj(ev) || ev.seq !== i + 1 || ev.prevHash !== prev ||
          ev.hash !== missionEventHash(ev))
        return { ok: false, reason: "mission hash chain broken at seq " + (i + 1) };
      prev = ev.hash;
    }
    if (m.head !== prev)
      return { ok: false, reason: "mission head hash mismatch (tamper)" };
    /* Snapshot fields/vector/updatedAt must match the chain,
       not merely ride along beside it. */
    var last = m.events[m.events.length - 1];
    if (safeStable(m.fields) !== safeStable(last.fields) ||
        m.updatedAt !== last.at)
      return { ok: false, reason: "mission snapshot fields mismatch (tamper)" };
    var vector = Object.create(null);
    m.events.forEach(function (ev) {
      vector[ev.deviceId] = (vector[ev.deviceId] || 0) + 1;
    });
    if (safeStable(m.versionVector || {}) !== safeStable(vector))
      return { ok: false, reason: "mission version vector mismatch (tamper)" };
    return { ok: true, head: prev };
  }
  function createMission(input) {
    var raw = isObj(clone(input)) ? clone(input) : {};
    var id = validId(raw.id) ? raw.id
      : "mission-" + hash(stable({
          title: typeof raw.title === "string" ? raw.title : "",
          at: typeof raw.at === "string" ? raw.at : "" }));
    var deviceId = validId(raw.deviceId) ? raw.deviceId : "local";
    var fields = cleanMissionFields(raw);
    var events = [];
    var vector = Object.create(null);
    function append(type, nextFields, at, device) {
      var ev = { seq: events.length + 1, type: type, at: nowIso(at),
        deviceId: validId(device) ? device : deviceId,
        fields: clone(nextFields),
        prevHash: events.length ? events[events.length - 1].hash : "genesis" };
      ev.hash = missionEventHash(ev);
      events.push(ev);
      vector[ev.deviceId] = (vector[ev.deviceId] || 0) + 1;
      fields = clone(nextFields);
      return ev;
    }
    append("created", fields, raw.at, deviceId);
    function snapshot() {
      return { version: SPEC.version, kind: "mission", id: id,
        fields: clone(fields), events: clone(events),
        head: events[events.length - 1].hash,
        versionVector: clone(vector),
        updatedAt: events[events.length - 1].at };
    }
    var mission = {
      id: id,
      state: function () { return advisory({ ok: true,
        component: "mission", mission: snapshot() }); },
      update: function (patch, opts) {
        var p = isObj(clone(patch)) ? clone(patch) : {};
        var o = isObj(clone(opts)) ? clone(opts) : {};
        if (events.length >= SPEC.maxMissionEvents)
          return refuse("mission event capacity cap reached");
        var merged = Object.assign({}, clone(fields), p);
        var ev = append(cleanText(o.type, 40) || "updated",
          cleanMissionFields(merged), o.at, o.deviceId);
        return advisory({ ok: true, component: "mission-update",
          seq: ev.seq, head: ev.hash, mission: snapshot() });
      },
      serialize: function () { return JSON.stringify(snapshot()); },
      restore: function (json) {
        var parsed;
        try { parsed = typeof json === "string" ? JSON.parse(json) : clone(json); }
        catch (e) { return refuse("mission unreadable; nothing adopted"); }
        var check = verifyMissionChain(parsed);
        if (!check.ok)
          return refuse(check.reason + "; nothing adopted");
        if (parsed.id !== id)
          return refuse("mission id mismatch; nothing adopted");
        /* Rollback/fork guards, same discipline as prior modules.
           A longer chain must extend the current head exactly:
           a longer fork is still a fork, never an upgrade. */
        if (parsed.events.length < events.length)
          return refuse("stored mission is a rollback of current mission; " +
            "nothing adopted");
        if (parsed.events.length === events.length &&
            parsed.head !== events[events.length - 1].hash)
          return refuse("stored mission is a same-length fork; nothing adopted");
        if (parsed.events.length > events.length &&
            parsed.events[events.length - 1].hash !==
              events[events.length - 1].hash)
          return refuse("stored mission is a divergent fork, not an " +
            "extension of current mission; nothing adopted");
        events = clone(parsed.events);
        fields = cleanMissionFields(parsed.events[parsed.events.length - 1].fields);
        vector = Object.create(null);
        events.forEach(function (ev) {
          vector[ev.deviceId] = (vector[ev.deviceId] || 0) + 1;
        });
        return advisory({ ok: true, component: "mission-restore",
          mission: snapshot(),
          note: "Mission recovered from hash-chained state." });
      }
    };
    return mission;
  }
  function restoreMission(json) {
    var parsed;
    try { parsed = typeof json === "string" ? JSON.parse(json) : clone(json); }
    catch (e) { return refuse("mission unreadable; nothing adopted"); }
    var check = verifyMissionChain(parsed);
    if (!check.ok) return refuse(check.reason + "; nothing adopted");
    var genesis = isObj(parsed.events[0].fields)
      ? parsed.events[0].fields : {};
    var mission = createMission(Object.assign({}, genesis,
      { id: parsed.id, at: parsed.events[0].at,
        deviceId: parsed.events[0].deviceId }));
    var r = mission.restore(parsed);
    if (!r.ok) return r;
    return advisory({ ok: true, component: "mission-restore",
      mission: r.mission, handle: mission });
  }
  function compareVersionVectors(a, b) {
    var va = isObj(a) ? a : {}, vb = isObj(b) ? b : {};
    var keys = {};
    Object.keys(va).concat(Object.keys(vb)).forEach(function (k) {
      keys[k] = true; });
    var aGreater = false, bGreater = false;
    Object.keys(keys).forEach(function (k) {
      var x = typeof va[k] === "number" && isFinite(va[k]) ? va[k] : 0;
      var y = typeof vb[k] === "number" && isFinite(vb[k]) ? vb[k] : 0;
      if (x > y) aGreater = true;
      if (y > x) bGreater = true;
    });
    if (aGreater && bGreater) return "concurrent";
    if (aGreater) return "a-newer";
    if (bGreater) return "b-newer";
    return "equal";
  }
  function recordHash(rec) {
    var s = safeStable({ id: rec.id, versionVector: rec.versionVector || {},
      updatedAt: rec.updatedAt || "", payload: rec.payload || null });
    return s === null ? null : hash(s);
  }
  function validSyncRecord(rec) {
    return isObj(rec) && validId(rec.id) &&
      validVersionVector(rec.versionVector) && payloadOk(rec.payload);
  }
  /* Never silently overwrite newer state. Older, concurrent or
     equal-but-divergent incoming records become conflicts with
     both versions retained; only a strictly newer incoming
     record replaces the current one. */
  function reconcileRecord(current, incoming) {
    var cur = clone(current), inc = clone(incoming);
    if (!validSyncRecord(inc))
      return refuse("incoming record invalid (id, version vector " +
        "or payload); reconcile refused");
    inc.hash = recordHash(inc);
    if (inc.hash === null) return refuse("incoming record unhashable; refused");
    if (cur === null || cur === undefined)
      return advisory({ ok: true, component: "sync-reconcile",
        outcome: "adopted-new", record: inc, conflict: null });
    if (!validSyncRecord(cur))
      return refuse("current record invalid; reconcile refused, nothing overwritten");
    if (cur.id !== inc.id)
      return refuse("record id mismatch; reconcile refused");
    cur.hash = recordHash(cur);
    if (cur.hash === null) return refuse("current record unhashable; refused");
    if (cur.hash === inc.hash)
      return advisory({ ok: true, component: "sync-reconcile",
        outcome: "duplicate-noop", record: cur, conflict: null });
    var cmp = compareVersionVectors(cur.versionVector, inc.versionVector);
    if (cmp === "b-newer")
      return advisory({ ok: true, component: "sync-reconcile",
        outcome: "adopted-newer", record: inc, conflict: null });
    var conflict = { id: inc.id, kind: cmp === "a-newer"
        ? "incoming-older" : (cmp === "equal"
          ? "equal-divergent" : "concurrent"),
      kept: cur, incoming: inc,
      note: "Both versions retained; newer state was not overwritten. " +
        "Owner resolution required." };
    return advisory({ ok: true, component: "sync-reconcile",
      outcome: "conflict", record: cur, conflict: conflict });
  }
  function createSyncQueue() {
    var queue = [], conflicts = [], records = Object.create(null);
    var engine = {
      pending: function () { return clone(queue); },
      conflicts: function () { return clone(conflicts); },
      records: function () { return clone(records); },
      enqueue: function (item) {
        var raw = clone(item);
        if (!validSyncRecord(raw))
          return refuse("queue item invalid (id, version vector or payload)");
        if (queue.length >= SPEC.maxQueueItems)
          return refuse("sync queue capacity cap reached; item not queued");
        var entry = { id: raw.id,
          versionVector: isObj(raw.versionVector) ? raw.versionVector : {},
          updatedAt: nowIso(raw.updatedAt),
          payload: raw.payload === undefined ? null : raw.payload,
          queuedAt: nowIso(raw.queuedAt) };
        entry.hash = recordHash(entry);
        queue.push(entry);
        return advisory({ ok: true, component: "sync-enqueue",
          queued: queue.length, entry: clone(entry),
          note: "Queued locally; nothing sent while offline." });
      },
      applyRemote: function (incoming) {
        var inc = clone(incoming);
        if (!validSyncRecord(inc))
          return refuse("incoming record invalid (id, version vector or payload)");
        var existing = own(records, inc.id);
        if (existing === undefined &&
            Object.keys(records).length >= SPEC.maxQueueItems)
          return refuse("sync record capacity cap reached; record not adopted");
        var r = reconcileRecord(existing || null, inc);
        if (!r.ok) return r;
        if (r.conflict && conflicts.length >= SPEC.maxQueueItems)
          return refuse("sync conflict capacity cap reached; current " +
            "record kept, incoming not adopted");
        records[inc.id] = r.record;
        if (r.conflict) conflicts.push(r.conflict);
        return r;
      },
      /* Flush only when online AND mode permits AND egress is
         granted. Private-offline always denies; the queue is
         preserved on every denial. Transport is caller-owned;
         without one, delivery is recorded as simulated. */
      flush: function (input) {
        var raw = isObj(input) ? input : {};
        if (raw.online !== true)
          return advisory({ ok: false, component: "sync-flush",
            reason: "offline; queue preserved", sent: 0,
            pending: queue.length, queuePreserved: true });
        var auth = authorize(raw.permissions, { action: "egress" });
        if (!auth.allowed)
          return advisory({ ok: false, component: "sync-flush",
            reason: auth.reason, sent: 0, pending: queue.length,
            queuePreserved: true });
        var sent = [], failed = [];
        var remaining = [];
        queue.forEach(function (entry) {
          var delivered = true, simulated = true;
          if (typeof raw.transport === "function") {
            simulated = false;
            try { delivered = raw.transport(clone(entry)) === true; }
            catch (e) { delivered = false; }
          }
          if (delivered) sent.push({ id: entry.id, hash: entry.hash,
            simulated: simulated });
          else { failed.push(entry.id); remaining.push(entry); }
        });
        queue = remaining;
        return advisory({ ok: failed.length === 0,
          component: "sync-flush", sent: sent.length, sentItems: sent,
          failed: failed, pending: queue.length,
          simulated: typeof raw.transport !== "function",
          note: typeof raw.transport === "function"
            ? "Delivered via caller transport."
            : "No transport supplied; delivery simulated, no network call made." });
      },
      serialize: function () {
        var body = { version: SPEC.version, kind: "sync-queue",
          queue: clone(queue), conflicts: clone(conflicts),
          records: clone(records) };
        body.hash = hash(safeStable(body) || "");
        return JSON.stringify(body);
      },
      restore: function (json) {
        var parsed;
        try { parsed = typeof json === "string" ? JSON.parse(json) : clone(json); }
        catch (e) { return refuse("sync queue unreadable; nothing adopted"); }
        if (!isObj(parsed) || parsed.kind !== "sync-queue" ||
            parsed.version !== SPEC.version)
          return refuse("not a ur-v1 sync queue; refused");
        var body = clone(parsed); var claimed = body.hash; delete body.hash;
        var bodyStable = safeStable(body);
        if (bodyStable === null || claimed !== hash(bodyStable))
          return refuse("sync queue hash mismatch (tamper); refused");
        /* Every restored entry is re-validated; a hash-valid but
           malformed queue is refused whole, nothing adopted. */
        if (!Array.isArray(parsed.queue) ||
            parsed.queue.length > SPEC.maxQueueItems ||
            !parsed.queue.every(validSyncRecord) ||
            !Array.isArray(parsed.conflicts) ||
            parsed.conflicts.length > SPEC.maxQueueItems ||
            !parsed.conflicts.every(function (c) {
              return isObj(c) && validId(c.id) &&
                validSyncRecord(c.kept) && validSyncRecord(c.incoming);
            }) ||
            !isObj(parsed.records) ||
            Object.keys(parsed.records).length > SPEC.maxQueueItems ||
            !Object.keys(parsed.records).every(function (k) {
              return validId(k) && validSyncRecord(parsed.records[k]) &&
                parsed.records[k].id === k;
            }))
          return refuse("sync queue contents invalid; nothing adopted");
        queue = clone(parsed.queue);
        conflicts = clone(parsed.conflicts);
        records = Object.create(null);
        Object.keys(parsed.records).forEach(function (k) {
          records[k] = clone(parsed.records[k]);
        });
        return advisory({ ok: true, component: "sync-restore",
          pending: queue.length, conflicts: conflicts.length });
      }
    };
    return engine;
  }

  /* ===== 5. Encrypted local storage where feasible =====
     Real AES-GCM + PBKDF2 via WebCrypto subtle when present;
     honest encrypted:false otherwise. Wrong passphrase and
     tampered ciphertext fail closed with no plaintext. */
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function bytesToB64(bytes) {
    var out = "";
    for (var i = 0; i < bytes.length; i += 3) {
      var a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0,
        c = i + 2 < bytes.length ? bytes[i + 2] : 0;
      out += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] +
        (i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : "=") +
        (i + 2 < bytes.length ? B64[c & 63] : "=");
    }
    return out;
  }
  function b64ToBytes(text) {
    if (typeof text !== "string" || text.length % 4 !== 0 ||
        /[^A-Za-z0-9+/=]/.test(text)) return null;
    var out = [];
    for (var i = 0; i < text.length; i += 4) {
      var a = B64.indexOf(text[i]), b = B64.indexOf(text[i + 1]);
      var c = text[i + 2] === "=" ? 0 : B64.indexOf(text[i + 2]);
      var d = text[i + 3] === "=" ? 0 : B64.indexOf(text[i + 3]);
      if (a < 0 || b < 0 || c < 0 || d < 0) return null;
      out.push((a << 2) | (b >> 4));
      if (text[i + 2] !== "=") out.push(((b & 15) << 4) | (c >> 2));
      if (text[i + 3] !== "=") out.push(((c & 3) << 6) | d);
    }
    return new Uint8Array(out);
  }
  function subtleOf(env) {
    var e = env && typeof env === "object" ? env : root;
    var cryptoObj = e.crypto && typeof e.crypto === "object" ? e.crypto : null;
    if (cryptoObj && cryptoObj.subtle &&
        typeof cryptoObj.subtle.encrypt === "function" &&
        typeof cryptoObj.subtle.decrypt === "function" &&
        typeof cryptoObj.subtle.importKey === "function" &&
        typeof cryptoObj.subtle.deriveKey === "function" &&
        typeof cryptoObj.getRandomValues === "function")
      return cryptoObj;
    return null;
  }
  var SEAL_ITERATIONS = 150000;
  function deriveKey(cryptoObj, passphrase, salt, iterations) {
    var enc = new TextEncoder();
    return cryptoObj.subtle.importKey("raw", enc.encode(passphrase),
      "PBKDF2", false, ["deriveKey"]).then(function (base) {
      return cryptoObj.subtle.deriveKey(
        { name: "PBKDF2", salt: salt, iterations: iterations,
          hash: "SHA-256" },
        base, { name: "AES-GCM", length: 256 }, false,
        ["encrypt", "decrypt"]);
    });
  }
  function seal(plaintext, passphrase, env) {
    var cryptoObj = subtleOf(env);
    if (!cryptoObj)
      return Promise.resolve(advisory({ ok: false, component: "seal",
        encrypted: false,
        reason: "WebCrypto subtle unavailable in this environment; " +
          "nothing was encrypted and no fake seal is claimed" }));
    if (typeof passphrase !== "string" || passphrase.length < 8)
      return Promise.resolve(advisory({ ok: false, component: "seal",
        encrypted: false,
        reason: "passphrase must be a string of at least 8 characters" }));
    var text = typeof plaintext === "string" ? plaintext
      : safeStable(plaintext === undefined ? null : plaintext);
    if (text === null)
      return Promise.resolve(advisory({ ok: false, component: "seal",
        encrypted: false,
        reason: "plaintext circular or nested too deeply; refused" }));
    if (text.length > 1000000)
      return Promise.resolve(advisory({ ok: false, component: "seal",
        encrypted: false, reason: "plaintext over capacity cap" }));
    var salt = cryptoObj.getRandomValues(new Uint8Array(16));
    var iv = cryptoObj.getRandomValues(new Uint8Array(12));
    return deriveKey(cryptoObj, passphrase, salt, SEAL_ITERATIONS)
      .then(function (key) {
        return cryptoObj.subtle.encrypt({ name: "AES-GCM", iv: iv },
          key, new TextEncoder().encode(text));
      }).then(function (cipher) {
        return advisory({ ok: true, component: "seal", encrypted: true,
          algorithm: "AES-GCM-256", kdf: "PBKDF2-SHA-256",
          iterations: SEAL_ITERATIONS,
          salt: bytesToB64(salt), iv: bytesToB64(iv),
          ciphertext: bytesToB64(new Uint8Array(cipher)),
          note: "Sealed locally; passphrase never stored." });
      }).catch(function () {
        return advisory({ ok: false, component: "seal", encrypted: false,
          reason: "sealing failed; no partial output retained" });
      });
  }
  function unseal(sealed, passphrase, env) {
    var cryptoObj = subtleOf(env);
    if (!cryptoObj)
      return Promise.resolve(advisory({ ok: false, component: "unseal",
        encrypted: false,
        reason: "WebCrypto subtle unavailable; cannot unseal here" }));
    var s = clone(sealed);
    if (!isObj(s) || s.encrypted !== true ||
        s.algorithm !== "AES-GCM-256" || s.kdf !== "PBKDF2-SHA-256" ||
        typeof passphrase !== "string" || passphrase.length < 8 ||
        typeof s.ciphertext !== "string" || s.ciphertext.length > 1400000)
      return Promise.resolve(advisory({ ok: false, component: "unseal",
        encrypted: false, reason: "invalid sealed record or passphrase" }));
    var salt = b64ToBytes(s.salt), iv = b64ToBytes(s.iv),
      cipher = b64ToBytes(s.ciphertext);
    var iterations = Number.isInteger(s.iterations) &&
      s.iterations >= 10000 && s.iterations <= 2000000
      ? s.iterations : null;
    if (!salt || salt.length !== 16 || !iv || iv.length !== 12 ||
        !cipher || cipher.length === 0 || !iterations)
      return Promise.resolve(advisory({ ok: false, component: "unseal",
        encrypted: true, reason: "sealed record malformed; fail closed" }));
    return deriveKey(cryptoObj, passphrase, salt, iterations)
      .then(function (key) {
        return cryptoObj.subtle.decrypt({ name: "AES-GCM", iv: iv },
          key, cipher);
      }).then(function (plain) {
        return advisory({ ok: true, component: "unseal", encrypted: true,
          plaintext: new TextDecoder().decode(plain) });
      }).catch(function () {
        return advisory({ ok: false, component: "unseal", encrypted: true,
          reason: "decryption failed (wrong passphrase or tampered " +
            "ciphertext); fail closed, no plaintext" });
      });
  }

  /* ===== 6. Universal Runtime provider registry =====
     Interchangeable ai/audio/cloud providers with declared
     capabilities. Selection is permission+mode gated;
     replacement preserves attached runtime state. */
  /* Locality is host-classified, never self-asserted: a caller-supplied
     local flag is ignored. Only loopback hosts are local; a missing or
     unparseable endpoint is non-local (egress authorization required). */
  function canonicalEndpoint(endpoint) {
    if (typeof endpoint !== "string" || !endpoint ||
        endpoint.length > 500 || /[\\\s\x00-\x1f]/.test(endpoint))
      return null;
    var url;
    try { url = new URL(endpoint); } catch (e) { return null; }
    if (["http:", "https:", "ws:", "wss:"].indexOf(url.protocol) < 0 ||
        url.username || url.password || !url.hostname) return null;
    return url.href;
  }
  function classifyEndpointLocality(endpoint) {
    var canonical = canonicalEndpoint(endpoint);
    if (!canonical) return false;
    var host = new URL(canonical).hostname;
    host = host.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
    if (host === "localhost" || /\.localhost$/.test(host)) return true;
    if (host === "::1") return true;
    var m = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    return !!m && m.slice(1).every(function (o) { return +o <= 255; });
  }
  function cleanProvider(raw) {
    if (!isObj(raw) || !validId(raw.id)) return null;
    if (SPEC.providerKinds.indexOf(raw.kind) < 0) return null;
    var caps = cleanIdList(raw.capabilities || [], 32);
    if (!caps || caps.length === 0) return null;
    /* Stored endpoint is the canonical form that was classified;
       invalid/oversized endpoints refuse registration, never truncate. */
    var endpoint = raw.endpoint === undefined ? null
      : canonicalEndpoint(raw.endpoint);
    if (raw.endpoint !== undefined && !endpoint) return null;
    return { id: raw.id, kind: raw.kind, capabilities: caps,
      endpoint: endpoint,
      local: classifyEndpointLocality(endpoint),
      label: cleanText(raw.label, 100) || raw.id };
  }
  var registryEpoch = 0;
  function createRegistry() {
    var providers = Object.create(null);
    var attachedState = null;
    var generation = 0;
    /* Per-instance epoch: a restarted registry (new instance,
       even identical provider) issues different registrations. */
    var epochBytes = "";
    try {
      var buf = new Uint8Array(12);
      (typeof crypto !== "undefined" ? crypto : root.crypto)
        .getRandomValues(buf);
      epochBytes = Array.prototype.map.call(buf, function (b) {
        return ("0" + b.toString(16)).slice(-2); }).join("");
    } catch (e) {
      epochBytes = hash(String(Date.now()) + ":" + Math.random()) +
        hash(String(Math.random()) + ":" + Date.now());
    }
    var epoch = (++registryEpoch).toString(36) + "-" + epochBytes;
    function issueRegistration(p) {
      p.registration = "reg-" + epoch + "-" + (++generation) + "-" +
        hash(stable({ id: p.id, kind: p.kind,
          endpoint: p.endpoint, capabilities: p.capabilities }));
      liveRegistrations[p.registration] = p.id;
      return p;
    }
    function retire(provider) {
      if (provider && provider.registration)
        delete liveRegistrations[provider.registration];
    }
    function stateHash() {
      if (attachedState === null || attachedState === undefined) return null;
      var st = safeStable(attachedState);
      return typeof st === "string" ? hash(st) : null;
    }
    var registry = {
      attachState: function (state) {
        var s = clone(state);
        if ((s === null && state !== null) ||
            typeof safeStable(s) !== "string")
          return refuse("circular or over-deep state refused");
        attachedState = s === undefined ? null : s;
        return advisory({ ok: true, component: "registry-state",
          stateHash: stateHash() });
      },
      state: function () { return clone(attachedState); },
      list: function () {
        return Object.keys(providers).sort().map(function (id) {
          return clone(providers[id]); });
      },
      register: function (provider) {
        var p = cleanProvider(clone(provider));
        if (!p) return refuse("provider needs valid id, known kind " +
          "(ai/audio/cloud) and declared capabilities");
        if (own(providers, p.id) !== undefined)
          return refuse("provider already registered; use replace");
        if (Object.keys(providers).length >= SPEC.maxRegistryProviders)
          return refuse("registry capacity cap reached");
        providers[p.id] = issueRegistration(p);
        return advisory({ ok: true, component: "provider-register",
          provider: clone(p) });
      },
      unregister: function (id) {
        if (!validId(id) || own(providers, id) === undefined)
          return refuse("unknown provider; nothing unregistered");
        retire(providers[id]);
        delete providers[id];
        return advisory({ ok: true, component: "provider-unregister",
          provider: id, stateHash: stateHash(),
          note: "Runtime state preserved." });
      },
      replace: function (oldId, provider) {
        if (!validId(oldId) || own(providers, oldId) === undefined)
          return refuse("unknown provider to replace");
        var p = cleanProvider(clone(provider));
        if (!p) return refuse("replacement provider invalid");
        if (p.id !== oldId && own(providers, p.id) !== undefined)
          return refuse("replacement id already registered");
        var before = stateHash();
        retire(providers[oldId]);
        delete providers[oldId];
        providers[p.id] = issueRegistration(p);
        return advisory({ ok: true, component: "provider-replace",
          replaced: oldId, provider: clone(p),
          statePreserved: before === stateHash(), stateHash: stateHash(),
          note: "Provider swapped; attached runtime state untouched." });
      },
      select: function (input) {
        var raw = isObj(clone(input)) ? clone(input) : {};
        if (SPEC.providerKinds.indexOf(raw.kind) < 0)
          return refuse("unknown provider kind refused");
        if (raw.capability !== undefined && !validId(raw.capability))
          return refuse("invalid capability refused");
        var perms = raw.permissions;
        var candidates = Object.keys(providers).sort()
          .map(function (id) { return providers[id]; })
          .filter(function (p) {
            return p.kind === raw.kind &&
              (raw.capability === undefined ||
                p.capabilities.indexOf(raw.capability) >= 0) &&
              (raw.provider === undefined || p.id === raw.provider);
          });
        if (raw.provider !== undefined &&
            own(providers, raw.provider) === undefined)
          return refuse("unregistered provider denied");
        for (var i = 0; i < candidates.length; i++) {
          var p = candidates[i];
          var auth;
          if (p.kind === "ai")
            auth = authorize(perms, { action: "ai-call", provider: p.id,
              registration: p.registration });
          else if (p.kind === "cloud") {
            /* Cloud needs both: this provider granted AND egress. */
            var permsClone = clone(perms);
            auth = validPermissionState(permsClone) &&
                permsClone.providers.indexOf(p.id) >= 0 &&
                own(registrationsOf(permsClone), p.id) === p.registration
              ? authorize(perms, { action: "egress" })
              : { allowed: false,
                  reason: "cloud provider not granted" };
          }
          else /* audio: same registration binding as ai/cloud */
            auth = validPermissionState(clone(perms)) &&
                registrationLive(clone(perms), p.id, p.registration)
              ? authorize(perms, { action: "voice-recognition",
                  localEngine: p.local === true })
              : { allowed: false,
                  reason: "audio provider not granted for current " +
                    "registration; re-grant required" };
          if (auth.allowed)
            return advisory({ ok: true, component: "provider-select",
              provider: clone(p), reason: auth.reason });
        }
        return refuse("no registered " + raw.kind + " provider is " +
          "authorized under current mode/permissions",
          { candidates: candidates.map(function (p) { return p.id; }) });
      }
    };
    return registry;
  }

  /* ModelAdapter contract (v1 item 3): the only surface a
     provider may touch. NullAdapter is the default: native
     operation needs no provider, network, or key, and a
     completion request resolves as data, never throws and
     never fabricates model output. */
  /* Structural shape check only, not authenticity/trust. */
  function isModelAdapter(a) {
    try {
      return isObj(a) && validId(a.id) &&
        ["none", "local", "external"].indexOf(a.kind) >= 0 &&
        typeof a.capabilities === "function" &&
        typeof a.complete === "function";
    } catch (e) { return false; }
  }
  function createNullAdapter() {
    return Object.freeze({
      id: "null", kind: "none",
      capabilities: function () {
        return Object.freeze({ tasks: Object.freeze([]),
          maxInputChars: 0, offline: true, transport: "none",
          providerRequired: false, networkRequired: false,
          keyRequired: false });
      },
      complete: function (request) {
        var raw = isObj(clone(request)) ? clone(request) : {};
        var reason = typeof raw.task === "string" && raw.task &&
          typeof raw.input === "string" ? "unavailable" : "refused";
        return Promise.resolve(Object.freeze({ ok: false,
          reason: reason, providerId: "null", untrusted: true,
          reasoningClass: "none",
          label: "no provider configured; native operation only" }));
      }
    });
  }

  /* MockAdapter (v1 item 5): deterministic in-process stand-in
     proving substitution. No model, no network, no key, and no
     transport/endpoint at all; output is a pure hash of the
     request (input is never echoed) and stays untrusted and
     attributable to providerId "mock", reasoningClass "mock" —
     never native reasoning.
     Item 1 caveat trigger: kind "local" here asserts nothing
     about endpoint locality and this adapter must not be read
     as satisfying item 1. It needs no egress authorization only
     because it has no transport. Adding any real transport
     adapter (local or external, with an endpoint) triggers the
     item 1 requirement first: host-classified locality via
     classifyEndpointLocality plus egress authorization wired
     before invocation — invokeAdapter alone does not grant
     egress, and a self-asserted local flag never suffices. */
  function createMockAdapter() {
    return Object.freeze({
      id: "mock", kind: "local",
      capabilities: function () {
        return Object.freeze({ tasks: Object.freeze(["summarize"]),
          maxInputChars: 10000, offline: true, transport: "none",
          providerRequired: false, networkRequired: false,
          keyRequired: false });
      },
      complete: function (request) {
        var raw = isObj(clone(request)) ? clone(request) : {};
        if (raw.task !== "summarize" ||
            typeof raw.input !== "string" || !raw.input ||
            raw.input.length > 10000)
          return Promise.resolve(Object.freeze({ ok: false,
            reason: "refused", providerId: "mock", untrusted: true,
            reasoningClass: "mock",
            label: "deterministic mock; not model output" }));
        return Promise.resolve(Object.freeze({ ok: true,
          output: "mock summarize (deterministic; no model): fnv1a=" +
            hash(raw.task + "\n" + raw.input) +
            " inputChars=" + raw.input.length,
          providerId: "mock", untrusted: true,
          reasoningClass: "mock",
          label: "deterministic mock; not model output" }));
      }
    });
  }


  /* Failure-as-data guard (v1 item 4): invocation path for
     an adapter. Every failure mode resolves as data
     {ok:false, reason} with no output; nothing throws, the
     adapter receives a frozen clone (never live canonical
     references), and a late settlement after timeout is
     discarded. Success output stays untrusted/attributable.
     In-process adapters are trusted code, not sandboxed:
     this guard contains failure modes, not hostile code.
     A synchronously blocking complete() cannot be preempted;
     its result is still discarded if past the deadline. */
  function deepFreeze(v) {
    if (v && typeof v === "object") {
      Object.keys(v).forEach(function (k) { deepFreeze(v[k]); });
      Object.freeze(v);
    }
    return v;
  }
  var ADAPTER_FAILURES = ["unavailable", "offline", "refused"];
  function adapterFailure(reason, providerId) {
    return Object.freeze({ ok: false, reason: reason,
      providerId: providerId || "null", untrusted: true });
  }
  function errorReason(e) {
    try { return e && e.code === "OFFLINE" ? "offline" : "unavailable"; }
    catch (x) { return "unavailable"; }
  }
  function invokeAdapter(adapter, request, options) {
    var clonedOptions = options === undefined ? {} : clone(options);
    if (!isObj(clonedOptions))
      return Promise.resolve(adapterFailure("refused", "null"));
    var opts = clonedOptions;
    var id, kind, capsFn, completeFn;
    try {
      if (!isObj(adapter)) throw new Error("adapter");
      id = adapter.id; kind = adapter.kind;
      capsFn = adapter.capabilities; completeFn = adapter.complete;
    } catch (e) {
      return Promise.resolve(adapterFailure("unavailable", "null"));
    }
    if (!validId(id) ||
        ["none", "local", "external"].indexOf(kind) < 0 ||
        typeof capsFn !== "function" ||
        typeof completeFn !== "function")
      return Promise.resolve(adapterFailure("unavailable", "null"));
    if (opts.offline !== undefined && opts.offline !== false)
      return Promise.resolve(adapterFailure("offline", id));
    if (kind === "none")
      return Promise.resolve(adapterFailure("unavailable", id));
    var timeoutMs = typeof opts.timeoutMs === "number" &&
      isFinite(opts.timeoutMs) && opts.timeoutMs > 0
      ? Math.min(opts.timeoutMs, 120000) : 30000;
    var rawReq = clone(request);
    if (!isObj(rawReq) || !payloadOk(rawReq) ||
        typeof rawReq.task !== "string" || !rawReq.task ||
        rawReq.task.length > 80 ||
        typeof rawReq.input !== "string" ||
        rawReq.input.length > MAX_PAYLOAD_CHARS)
      return Promise.resolve(adapterFailure("refused", id));
    var caps;
    try { caps = capsFn.call(adapter); }
    catch (e) {
      return Promise.resolve(adapterFailure("unavailable", id));
    }
    if (!isObj(caps) || !Array.isArray(caps.tasks) ||
        !caps.tasks.every(function (t) {
          return typeof t === "string" && t.length <= 80; }) ||
        (caps.maxInputChars !== undefined &&
          (typeof caps.maxInputChars !== "number" ||
           !isFinite(caps.maxInputChars) || caps.maxInputChars < 0)))
      return Promise.resolve(adapterFailure("malformed", id));
    if (caps.tasks.indexOf(rawReq.task) < 0 ||
        (caps.maxInputChars !== undefined &&
          rawReq.input.length > caps.maxInputChars))
      return Promise.resolve(adapterFailure("refused", id));
    var frozenReq = deepFreeze(rawReq);
    var settled = false;
    var deadline = Date.now() + timeoutMs;
    return new Promise(function (resolve) {
      var timer = setTimeout(function () {
        if (!settled) { settled = true;
          resolve(adapterFailure("timeout", id)); }
      }, timeoutMs);
      function done(result) {
        if (settled) return; settled = true;
        clearTimeout(timer);
        resolve(Date.now() > deadline && result.ok
          ? adapterFailure("timeout", id) : result);
      }
      var pending;
      try { pending = completeFn.call(adapter, frozenReq); }
      catch (e) { return done(adapterFailure(errorReason(e), id)); }
      Promise.resolve(pending).then(function (raw) {
        var ok, output, pid, reason, rclass;
        try {
          if (!isObj(raw)) return done(adapterFailure("malformed", id));
          ok = raw.ok; pid = raw.providerId; reason = raw.reason;
          if (ok === true) { output = raw.output; rclass = raw.reasoningClass; }
        } catch (e) { return done(adapterFailure("malformed", id)); }
        if (typeof ok !== "boolean")
          return done(adapterFailure("malformed", id));
        if (pid !== undefined && pid !== id)
          return done(adapterFailure("malformed", id));
        if (!ok) {
          return done(adapterFailure(
            ADAPTER_FAILURES.indexOf(reason) >= 0
              ? reason : "malformed", id));
        }
        if (typeof output !== "string" || !output ||
            output.length > MAX_PAYLOAD_CHARS)
          return done(adapterFailure("malformed", id));
        /* Attribution is stamped here, never trusted from the
           adapter: providerId is the invoked adapter's id,
           untrusted is forced, and a claimed reasoningClass
           inconsistent with the invoked adapter (e.g. "native",
           or "mock" from a non-mock adapter) is downgraded to
           "provider" so output can never label itself native
           reasoning or another adapter's class. */
        var classOk = rclass === "provider" ||
          (rclass === "mock" && id === "mock" && kind === "local") ||
          (rclass === "local-model" && kind === "local") ||
          (rclass === "external-model" && kind === "external");
        done(Object.freeze({ ok: true, output: output,
          providerId: id, untrusted: true,
          reasoningClass: classOk ? rclass : "provider" }));
      }, function (e) {
        done(adapterFailure(errorReason(e), id));
      });
    });
  }

  /* Production caller (v1 item 5): the one shipped call site
     for invokeAdapter. The adapter is held in closure and
     swapped by construction or setAdapter; call sites keep
     calling assist(request, options) unchanged whether the
     current adapter is NullAdapter (default), MockAdapter, or
     a future approved adapter. setAdapter refuses a
     structurally invalid adapter and keeps the current one
     (fail closed, no silent downgrade). Results are whatever
     invokeAdapter stamps: untrusted and attributable, failure
     as data. This caller grants no permission or egress; see
     the item 1 caveat trigger on createMockAdapter before any
     real transport adapter is swapped in. */
  function createModelAssist(adapter) {
    var current = adapter === undefined ? createNullAdapter() : adapter;
    var generation = 0;
    function currentId() {
      try {
        return isModelAdapter(current) ? current.id : "null";
      } catch (e) { return "null"; }
    }
    return Object.freeze({
      adapterId: currentId,
      assist: function (request, options) {
        return invokeAdapter(current, request, options);
      },
      /* Admission gate (v1 item 4): the production path from an
         adapter result into canonical stores. The admit callback
         performs the actual store writes (see
         createCanonicalAdmission for the shipped atomic writer);
         this gate invokes it only for a validated ok result and
         only if the adapter that produced the result is still
         current — swapping adapters mid-flight revokes admission.
         Every provider failure resolves admitted:false and admit
         is never called. Async admit is awaited; a throwing or
         rejecting admit reports admitted:"unknown" (its writes,
         if any, are the admit implementation's responsibility —
         the shipped canonical admission is atomic by design). */
      assistAndAdmit: function (request, options, admit) {
        var snapshot = current, snapshotGeneration = generation;
        return invokeAdapter(snapshot, request, options)
          .then(function (result) {
            if (!result.ok)
              return Object.freeze({ ok: false, reason: result.reason,
                providerId: result.providerId, untrusted: true,
                admitted: false });
            if (current !== snapshot || generation !== snapshotGeneration ||
                typeof admit !== "function")
              return Object.freeze({ ok: false, reason: "refused",
                providerId: result.providerId, untrusted: true,
                admitted: false });
            var admitTimeout = 30000;
            try {
              if (options && typeof options.timeoutMs === "number" &&
                  isFinite(options.timeoutMs) && options.timeoutMs > 0)
                admitTimeout = Math.min(options.timeoutMs, 120000);
            } catch (e) { /* default timeout */ }
            var admitTimer = null;
            return Promise.race([
              Promise.resolve().then(function () { return admit(result); }),
              new Promise(function (_, reject) {
                admitTimer = setTimeout(function () {
                  reject(new Error("admit timeout")); }, admitTimeout);
              })]).then(function (v) {
                clearTimeout(admitTimer); return v;
              }, function (e) {
                clearTimeout(admitTimer); throw e;
              })
              .then(function (admission) {
                if (generation !== snapshotGeneration)
                  return Object.freeze({ ok: false, reason: "refused",
                    providerId: result.providerId, untrusted: true,
                    admitted: "unknown" });
                return Object.freeze({ ok: true, output: result.output,
                  providerId: result.providerId, untrusted: true,
                  reasoningClass: result.reasoningClass, admitted: true,
                  admission: admission });
              }, function () {
                return Object.freeze({ ok: false, reason: "refused",
                  providerId: result.providerId, untrusted: true,
                  admitted: "unknown" });
              });
          });
      },
      setAdapter: function (next) {
        if (!isModelAdapter(next))
          return Object.freeze({ ok: false, reason: "refused",
            providerId: currentId(), untrusted: true });
        current = next; generation++;
        return Object.freeze({ ok: true,
          providerId: currentId(), untrusted: true });
      }
    });
  }

  /* Shipped canonical admission writer (v1 item 4): the actual
     memory/evidence/scoring writes behind assistAndAdmit. This
     object is a trusted-caller capability (like kernel.capture
     itself), never handed to a provider; providers only ever
     see the frozen request clone inside invokeAdapter.
     deps: {kernel, evidenceFoundation, grader, claim,
     gradeInput, evidenceRecord, storage?, storageKey?}.
     Atomic by construction: next evidence/scoring are computed
     and validated first, evidence/scoring are persisted next
     (when storage is supplied), the fallible kernel capture
     runs after, and in-memory assignment is last. Provider
     output enters evidence only as an unknown-quality neutral
     passage attributed to its providerId; scoring is recomputed
     by the frozen grader from the caller's gradeInput unchanged
     — untrusted output never boosts corroboration or score.
     Claim/gradeInput/evidence coherence is required, and
     construction never throws: invalid deps yield an admission
     whose admit() throws before any write. */
  function createCanonicalAdmission(deps) {
    var kernel = null, ef = null, grader = null, storage = null,
      claim = "", gradeInput = {}, evidence = null, depsOk = true;
    try {
      deps = isObj(deps) ? deps : {};
      kernel = deps.kernel; ef = deps.evidenceFoundation;
      grader = deps.grader; storage = deps.storage || null;
      claim = typeof deps.claim === "string" ? deps.claim : "";
      gradeInput = isObj(clone(deps.gradeInput))
        ? clone(deps.gradeInput) : {};
      evidence = clone(deps.evidenceRecord);
    } catch (e) { depsOk = false; }
    /* Per-claim storage slot: admissions for different claims
       never overwrite each other. */
    var storageKey = "apexvoidx-model-assist-admission-v1:" +
      (claim ? encodeURIComponent(claim) : "invalid");
    var scoring = null, valid = true;
    function rebuild(rec) {
      return ef.createClaimRecord({ claim: rec.originalClaim,
        stance: rec.assertedStance, primarySource: rec.primarySource,
        sources: rec.sources, investigation: rec.investigation,
        resolution: rec.resolution,
        missingEvidence: rec.missingEvidence,
        assertedCorroboration: rec.assertedCorroboration,
        sourceUrl: rec.priorityInputs && rec.priorityInputs.sourceUrl,
        significance: rec.priorityInputs &&
          rec.priorityInputs.significance,
        evidence: rec.evidence });
    }
    function isExtension(prior, base) {
      if (!prior || prior.originalClaim !== claim ||
          (prior.assertedCorroboration || 0) !==
            (gradeInput.corroboration || 0) ||
          !ef.validateClaimRecord(prior).ok ||
          stable(rebuild(prior)) !== stable(prior)) return false;
      var pe = prior.evidence || [], be = base.evidence || [];
      if (pe.length < be.length) return false;
      for (var i = 0; i < be.length; i++)
        if (stable(pe[i]) !== stable(be[i])) return false;
      return true;
    }
    try {
      var canonicalKeys = ["schema", "performanceSystem",
        "originalClaim", "exactText", "atoms", "stance",
        "assertedStance", "primarySource", "sources", "evidence",
        "investigation", "truncation", "missingEvidence",
        "resolution", "assertedCorroboration",
        "assertedCorroborationNote", "priorityInputs",
        "independence", "evidenceSummary",
        "corroborationDiscrepancy", "evidenceState", "priority"];
      if (!depsOk || !kernel || !ef || !grader || !claim ||
          !evidence || evidence.originalClaim !== claim ||
          gradeInput.claim !== claim ||
          (gradeInput.corroboration || 0) !==
            (evidence.assertedCorroboration || 0) ||
          Object.keys(evidence).some(function (k) {
            return canonicalKeys.indexOf(k) < 0; }) ||
          (evidence.evidence || []).some(function (e) {
            return Object.keys(e).some(function (k) {
              return ["sourceId", "stance", "passage", "url",
                "quality"].indexOf(k) < 0; }); }) ||
          (evidence.truncation &&
            (evidence.truncation.claimTruncated ||
             evidence.truncation.sourcesTruncated ||
             evidence.truncation.evidenceTruncated)) ||
          !ef.validateClaimRecord(evidence).ok ||
          stable(rebuild(evidence)) !== stable(evidence))
        valid = false;
      else scoring = grader.grade(clone(gradeInput));
    } catch (e) { valid = false; scoring = null; }
    if (valid && storage) {
      try {
        var raw = storage.getItem(storageKey);
        if (raw) {
          var prior = JSON.parse(raw);
          if (prior && prior.evidence) {
            if (isExtension(prior.evidence, evidence)) {
              evidence = prior.evidence;
              scoring = grader.grade(clone(gradeInput));
            } else if (stable(prior.evidence) !== stable(evidence))
              valid = false;
          }
        }
      } catch (e) { /* prior admission unreadable: keep supplied */ }
    }
    var seq = 0;
    return Object.freeze({
      snapshot: function () {
        var memory = null;
        try {
          memory = kernel && kernel.exportState
            ? kernel.exportState().export : null;
        } catch (e) { memory = null; }
        return { memory: memory,
          evidence: clone(evidence), scoring: clone(scoring) };
      },
      admit: function (result) {
        if (!valid) throw new Error("canonical admission unavailable");
        if (storage) {
          try {
            var rawNow = storage.getItem(storageKey);
            var priorNow = rawNow ? JSON.parse(rawNow) : null;
            if (priorNow && priorNow.evidence &&
                stable(priorNow.evidence) !== stable(evidence)) {
              if (isExtension(priorNow.evidence, evidence))
                evidence = priorNow.evidence;
              else throw new Error("divergent prior admission refused");
            }
          } catch (e) {
            if (e && /divergent prior/.test(e.message)) throw e;
          }
        }
        if ((evidence.evidence || []).length >= 100)
          throw new Error("evidence admission cap reached");
        var nextEvidence = ef.createClaimRecord({
          claim: claim,
          stance: evidence.assertedStance,
          primarySource: evidence.primarySource,
          sources: evidence.sources,
          investigation: evidence.investigation,
          resolution: evidence.resolution,
          missingEvidence: evidence.missingEvidence,
          assertedCorroboration: evidence.assertedCorroboration,
          sourceUrl: evidence.priorityInputs &&
            evidence.priorityInputs.sourceUrl,
          significance: evidence.priorityInputs &&
            evidence.priorityInputs.significance,
          evidence: (evidence.evidence || []).concat([{
            sourceId: result.providerId, stance: "neutral",
            passage: String(result.output).slice(0, 200),
            quality: "unknown" }]) });
        if (!ef.validateClaimRecord(nextEvidence).ok)
          throw new Error("evidence admission invalid");
        var nextScoring = grader.grade(clone(gradeInput));
        var priorRaw = null;
        if (storage) {
          priorRaw = storage.getItem(storageKey);
          storage.setItem(storageKey, JSON.stringify(
            { evidence: nextEvidence, scoring: nextScoring }));
        }
        var cap;
        try { cap = kernel.capture({ id: "mem-ai-" + Date.now().toString(36) +
            "-" + (++seq) + "-" +
            Math.random().toString(36).slice(2, 10) + "-" +
            result.providerId,
          category: "investigation", title: "Model assist admission",
          detail: "untrusted output from " + result.providerId + ": " +
            String(result.output).slice(0, 200),
          component: "model-assist", outcome: "neutral" });
        } catch (e) { cap = null; }
        if (!cap || cap.ok !== true) {
          if (storage) {
            try {
              if (priorRaw === null) storage.removeItem(storageKey);
              else storage.setItem(storageKey, priorRaw);
            } catch (e) { /* rollback best effort */ }
          }
          throw new Error("canonical memory admission refused");
        }
        evidence = nextEvidence; scoring = nextScoring;
        return Object.freeze({ memoryId: cap.id,
          providerId: result.providerId, untrusted: true,
          evidence: clone(evidence), scoring: clone(scoring) });
      }
    });
  }

  function advise(input) {
    var raw = isObj(clone(input)) ? clone(input) : {};
    var perms = validPermissionState(clone(raw.permissions))
      ? clone(raw.permissions) : defaultPermissions();
    var eff = effectivePermissions(perms);
    return advisory({ ok: true, component: "runtime-advise",
      mode: eff.mode, aiEnabled: eff.aiEnabled,
      nativeCapabilities: SPEC.nativeCapabilities.slice(),
      aiExtensions: SPEC.aiExtensions.slice(),
      modes: SPEC.modes.slice(),
      honestLimits: SPEC.honestLimits.slice(),
      note: "Native core always on; AI extensions opt-in per grant. " +
        "Advisory only: never a score, confidence or publication " +
        "change; not AGI/ASI." });
  }

  var api = { SPEC: SPEC,
    tagContribution: tagContribution,
    defaultPermissions: defaultPermissions,
    validPermissionState: validPermissionState,
    grant: grant, revoke: revoke, setMode: setMode,
    authorize: authorize, effectivePermissions: effectivePermissions,
    detectVoiceCapabilities: detectVoiceCapabilities,
    cleanVoiceSettings: cleanVoiceSettings,
    makeTranscript: makeTranscript, storeTranscript: storeTranscript,
    convertSpoken: convertSpoken, createVoiceSession: createVoiceSession,
    createMission: createMission, restoreMission: restoreMission,
    verifyMissionChain: verifyMissionChain,
    compareVersionVectors: compareVersionVectors,
    reconcileRecord: reconcileRecord, createSyncQueue: createSyncQueue,
    seal: seal, unseal: unseal,
    createRegistry: createRegistry,
    createNullAdapter: createNullAdapter,
    createMockAdapter: createMockAdapter,
    isModelAdapter: isModelAdapter,
    invokeAdapter: invokeAdapter,
    createModelAssist: createModelAssist,
    createCanonicalAdmission: createCanonicalAdmission,
    classifyEndpointLocality: classifyEndpointLocality,
    advise: advise, hash: hash, stableStringify: stable };
  root.ApexRuntime = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
