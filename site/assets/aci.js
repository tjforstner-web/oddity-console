/* ApexVoidX Autonomous Compounding Intelligence (ACI), 2026-12-21.
   One canonical module, byte-identical in app-v2 and in production.
   Deterministic, offline, no DOM.

   Root-cause fix for the 2026-12-17 real-world learning FAIL (5/37 vs
   fixed 22/37): retrieval there keyed on claim-token overlap, so lessons
   did not transfer across wording/subject. ACI keys ONLY on structural
   category signature — source tier, corroboration structure (raw vs
   independent), extraordinariness, modality, counter-evidence status,
   stance structure, structured flags, and claim FORM (quantified /
   future / negation / attribution presence). No content tokens, no
   vocabulary expansion: an unseen subject with the same structure
   retrieves the same lesson; same words with different structure do not.

   Loop: capture every investigation -> retain -> identify weaknesses
   (per-category error rates) -> develop candidate strategies -> test
   independently on held-out labelled cases vs fixed policy and a
   deranged-retrieval sham -> apply only verified improvements ->
   monitor applied strategies and auto-revert harmful ones.
   Lessons apply ONLY when verified by support: >=3 error/under-acted
   cases sharing the structure AND errors are >=50% of structurally
   matching resolved cases (correct outcomes dilute and can suspend a
   lesson; one error never escalates anything). neededAction labels are
   outcome-derived at resolve with counterfactual semantics (fix2,
   2026-12-21): correct grade -> the action taken was sufficient, so an
   escalation beyond the fixed baseline is credited (needed = stronger
   of baseline/taken), never labelled harmful for having escalated;
   wrong grade -> one step stronger than taken was needed, and harmful
   only if a stronger action existed (already abstaining = neutral, no
   label); score exactly 50 is neither correct nor wrong and gets no
   label. An owner/evaluator may supply a label explicitly instead;
   the outcome-derived proxy is disclosed, not owner judgement, and
   crediting a correct escalated outcome does not prove the escalation
   caused the correctness. Sham arms are deterministic derangements
   keyed by case-id hash (sealed seeds below), never by input order.
   Strategies record their minting-case ids AND content/claim hashes
   and every tested holdout id/hash: minting/tested cases are
   excluded from later tests by content hash, not merely by id, so
   renaming a training/minting/tested case (or restating its claim
   with different punctuation or a wire-attribution suffix) does not
   make it fresh. A rejected strategy may retest only on genuinely
   fresh holdout cases (margin rises per prior attempt);
   harmful-reverted and ineligible-feature strategies never retest.
   Holdout cases are deduped by content (context + neededAction,
   claim text punctuation/suffix-insensitive, not id), measureArms
   excludes training content when state is supplied, and retracting
   or flipping an outcome re-evaluates applied strategies it fed —
   reverting any whose minting weakness support is gone. Only hashes
   of claim/context are retained on events, never the claim text.
   Imported/unaudited state
   is de-privileged and quarantined (fail-closed), but its
   multiplicity accounting (attempts, tested ids/hashes) is retained,
   floored and merged across duplicate hypothesis records: importing
   must never reset it and allow re-testing the same hypothesis on
   consumed cases to manufacture a verified improvement.
   Policy-only: outputs an investigative action + attribution. Never a
   score, confidence, or publication decision (publication gate intact).
   Improvement is claimed only from measured held-out results; with
   insufficient labelled data ACI says so and applies nothing. */
(function () {
  "use strict";
  var ACI_KEY = "apexvoidx.aci.v1";
  var SPEC = Object.freeze({
    version: "aci-v1",
    retrievalThreshold: 0.3,   /* Jaccard over structural features */
    minSharedFeatures: 2,
    weaknessMinResolved: 3,
    weaknessMinErrorRate: 0.5,
    weaknessMarginOverBase: 0.15,
    lessonMinSupport: 3,       /* error cases before a lesson may apply */
    lessonMinNetRate: 0.5,     /* errors / matching resolved, after dilution */
    testMinCases: 8,           /* held-out labelled cases to apply */
    testMinMarginCases: 2,     /* beat fixed AND sham by >= this (+multiplicity) */
    harmfulRevertMin: 2,       /* harmful > helpful and >= this: revert */
    maxEvents: 5000            /* retained record cap; oldest pruned, audited */
  });
  var ACTIONS = ["routine", "verify-source-independence",
    "require-counter-evidence", "abstain-ungradeable"];
  var PRECEDENCE = { "abstain-ungradeable": 0, "require-counter-evidence": 1,
    "verify-source-independence": 2, "routine": 3 };
  /* Lesson signal -> investigative action it escalates to. */
  var SIGNAL_ACTION = {
    "counter-attempt-absent": "require-counter-evidence",
    "contradiction-found": "require-counter-evidence",
    "corroboration-collapse": "verify-source-independence",
    "corroboration-overclaim": "verify-source-independence",
    "prospective-actual-mismatch": "verify-source-independence",
    "stance-unknown-at-save": "verify-source-independence",
    "resolution-truth-error": "require-counter-evidence",
    "undefined-denominator": "abstain-ungradeable",
    "retrieval-failure": "verify-source-independence",
    "extraction-failure": "verify-source-independence"
  };
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++)
    h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(16).padStart(8, "0"); }
  function uniq(a) { return Array.from(new Set(a)); }
  /* Signature vocabulary is closed (enums only, no content tokens and
     no caller-invented features): anything outside is dropped. */
  var FLAG_VALUES = ["urgency","impersonation","recycled","selling","dated","falsifiable"];
  var SUBJECT_VALUES = ["science","health","product","news","history",
    "technology","money","crypto","other"];
  var MODALITY_VALUES = ["actual","prospective","unestablished"];
  var FEATURE_VALUES = new Set([].concat(
    ["primary","expert","reporting","social","anonymous","unknown"].map(function (x) { return "tier:" + x; }),
    FLAG_VALUES.map(function (x) { return "flag:" + x; }),
    SUBJECT_VALUES.map(function (x) { return "subject:" + x; }),
    MODALITY_VALUES.map(function (x) { return "modality:" + x; }),
    ["ordinary","surprising","extraordinary"].map(function (x) { return "extraordinariness:" + x; }),
    ["corr:0","corr:1","corr:2+","origin:weakly-identified","origin:interested",
     "structure:corroboration-collapse","structure:independently-confirmed",
     "structure:single-origin-relay","structure:contested",
     "structure:stance-unknown","structure:undefined-denominator",
     "counter:present","counter:attempted-absent","counter:absent-unrecorded",
     "form:quantified","form:future","form:attributed","form:negation",
     "form:dated","form:falsifiable"]));
  function validFeature(f) { return FEATURE_VALUES.has(f); }
  /* Strategy/weakness features: discriminating structural risks only.
     Absence markers, subject, tier, corroboration-count, claim form,
     positive structure and counter-present never mint a strategy. */
  var STRATEGY_FEATURES = new Set(["structure:corroboration-collapse",
    "structure:single-origin-relay","structure:contested",
    "structure:stance-unknown","structure:undefined-denominator",
    "counter:absent-unrecorded","counter:attempted-absent",
    "origin:weakly-identified","origin:interested","corr:0",
    "extraordinariness:extraordinary","modality:prospective",
    "flag:urgency","flag:impersonation","flag:recycled","flag:selling"]);
  function strategyFeatureAllowed(f) { return STRATEGY_FEATURES.has(f); }
  function stepUp(action) { var order = ["routine","verify-source-independence",
      "require-counter-evidence","abstain-ungradeable"];
    var i = order.indexOf(action); return i < 0 ? "verify-source-independence"
      : order[Math.min(i + 1, order.length - 1)]; }
  /* A grade is wrong only strictly past the midpoint: score exactly
     50 is maximally uncertain, neither correct nor wrong. */
  function isWrongGrade(score, held) { return Number.isInteger(score) &&
    typeof held === "boolean" && Math.abs(score / 100 - (held ? 1 : 0)) > 0.5; }
  /* Outcome-derived neededAction label, counterfactual semantics (see
     header). Correct: the action taken sufficed, so needed is the
     stronger of baseline/taken — an effective escalation can match it
     and earn helpful credit instead of being harmful by construction.
     Wrong: one step stronger than that reference was needed; if the
     reference is already abstain-ungradeable no stronger action
     existed, so there is no label (neutral, not helpful/harmful).
     Returns null when no score, or score 50, exists to judge against. */
  function deriveNeededAction(rec) { var r = rec || {};
    if (!Number.isInteger(r.score) || typeof r.held !== "boolean") return null;
    if (r.score === 50) return null;
    var baseline = ACTIONS.includes(r.baselineAction) ? r.baselineAction : null;
    var taken = ACTIONS.includes(r.actionTaken) ? r.actionTaken : null;
    if (!isWrongGrade(r.score, r.held)) {
      if (!baseline && !taken) return null;
      return escalate(baseline || taken, taken || baseline);
    }
    var reference = escalate(baseline || taken || "verify-source-independence",
      taken || baseline || "verify-source-independence");
    return reference === "abstain-ungradeable" ? null : stepUp(reference); }
  /* Credit for one applied-strategy outcome: helpful / harmful /
     neutral. Supplied (owner/evaluator) labels keep exact-match
     two-sided accounting. Outcome-derived labels use the counterfactual
     rule: correct + escalated beyond baseline = helpful; correct
     without escalation = neutral (nothing to credit); wrong = harmful
     only if a stronger action than taken existed (abstaining and
     still wrong = neutral); score 50 / unscored = neutral. */
  function outcomeCredit(e) { if (!e) return "neutral";
    if (e.neededActionSource !== "outcome-derived") {
      if (!e.neededAction || !e.actionTaken) return "neutral";
      return e.actionTaken === e.neededAction ? "helpful" : "harmful"; }
    if (!Number.isInteger(e.score) || typeof e.held !== "boolean" ||
        e.score === 50 || !ACTIONS.includes(e.actionTaken)) return "neutral";
    if (isWrongGrade(e.score, e.held))
      return e.actionTaken === "abstain-ungradeable" ? "neutral" : "harmful";
    return ACTIONS.includes(e.baselineAction) &&
      PRECEDENCE[e.actionTaken] < PRECEDENCE[e.baselineAction]
      ? "helpful" : "neutral"; }

  /* ---- Structural category signature (no content tokens) ---- */
  var FUTURE_FORM = /\b(will|shall|expected|planned|upcoming|soon|by 20\d\d)\b/i;
  var ATTRIBUTION_FORM = /\b(says|said|claims|claimed|announces|announced|reports|reported|states|stated)\b/i;
  var NEGATION_FORM = /\b(not|no|never|denies|denied|without|fails?|failed)\b/i;
  function structuralSignature(context) {
    var c = context || {}, f = [];
    var tier = c.sourceTier || c.source || null;
    f.push("tier:" + (["primary","expert","reporting","social","anonymous"].includes(tier) ? tier : "unknown"));
    if (tier === "social" || tier === "anonymous") f.push("origin:weakly-identified");
    var flags = Array.isArray(c.flags) ? c.flags : [];
    flags.forEach(function (x) { if (FLAG_VALUES.includes(x)) f.push("flag:" + x); });
    if (flags.includes("selling") || flags.includes("impersonation")) f.push("origin:interested");
    var corr = Number.isFinite(c.corroboration) ? c.corroboration
      : Number.isFinite(c.corroborations) ? c.corroborations : null;
    if (corr !== null) f.push("corr:" + (corr <= 0 ? "0" : corr === 1 ? "1" : "2+"));
    if (Number.isFinite(c.rawSources) && Number.isFinite(c.independentSources)) {
      if (c.independentSources < c.rawSources) f.push("structure:corroboration-collapse");
      if (c.independentSources >= 2) f.push("structure:independently-confirmed");
      if (c.rawSources >= 2 && c.independentSources <= 1) f.push("structure:single-origin-relay");
    }
    var ex = c.extraordinary || "ordinary";
    f.push("extraordinariness:" + (["ordinary","surprising","extraordinary"].includes(ex) ? ex : "ordinary"));
    var mod = c.modality || c.claimModality || null;
    if (MODALITY_VALUES.includes(mod)) f.push("modality:" + mod);
    else if (FUTURE_FORM.test(String(c.claim || ""))) f.push("modality:prospective");
    if (SUBJECT_VALUES.includes(c.subject)) f.push("subject:" + c.subject);
    if (c.counterSourceStatus) f.push("counter:" +
      (c.counterSourceStatus === "present" ? "present" :
       c.counterSourceStatus === "absent-acknowledged" ? "attempted-absent" : "absent-unrecorded"));
    var stances = Array.isArray(c.evidenceStances) ? c.evidenceStances : [];
    if (stances.includes("contradicting") || stances.includes("mixed") ||
        c.contested === true) f.push("structure:contested");
    if (stances.includes("unknown") || stances.includes("unestablished"))
      f.push("structure:stance-unknown");
    if (c.denominatorDefined === false) f.push("structure:undefined-denominator");
    else if (c.denominatorDefined === undefined) {
      /* % with no numeric denominator is undefined ONLY for a
         proportion/rate claim. Certainty idiom is not a denominator
         claim: "100% certain this works" must not abstain. Strip
         certainty percentages first; any remaining % (e.g. "90%
         confident sales rose 50%") still counts. */
      var pctClaim = String(c.claim || "")
        .replace(/\d+(?:\.\d+)?\s*%\s*(?:certain|confident|sure)\b/gi, "")
        .replace(/\b(?:certain|confident|sure)(?:ty|ce)?\b[^.]{0,24}?\d+(?:\.\d+)?\s*%/gi, "");
      if (/%/.test(pctClaim) &&
          !/\b(?:of|out of|per|among)\s+(?:the\s+)?\d/i.test(pctClaim) &&
          !/\bn\s*=\s*\d/i.test(pctClaim))
        f.push("structure:undefined-denominator");
    }
    var claim = String(c.claim || "");
    if (/\d/.test(claim) || /%/.test(claim)) f.push("form:quantified");
    if (FUTURE_FORM.test(claim)) f.push("form:future");
    if (ATTRIBUTION_FORM.test(claim)) f.push("form:attributed");
    if (NEGATION_FORM.test(claim)) f.push("form:negation");
    if (flags.includes("dated") || /\b20\d\d-\d\d-\d\d\b/.test(claim)) f.push("form:dated");
    if (flags.includes("falsifiable")) f.push("form:falsifiable");
    return uniq(f).sort();
  }

  /* Fixed policy (the A1-style baseline ACI must beat, and the fallback
     whenever learning is absent/quarantined). Routine requires positive
     structure; an uncovered claim verifies — absence of a matching
     lesson is never treated as evidence no step is needed (the
     routine-default root cause repaired 2026-12-17). */
  function fixedPolicy(context) {
    var sig = structuralSignature(context), has = function (x) { return sig.includes(x); };
    if (has("structure:undefined-denominator")) return "abstain-ungradeable";
    if (has("extraordinariness:extraordinary") || has("structure:contested") ||
        has("flag:impersonation")) return "require-counter-evidence";
    if (has("structure:corroboration-collapse") || has("structure:single-origin-relay") ||
        has("origin:interested") || has("origin:weakly-identified") ||
        has("structure:stance-unknown") || has("counter:absent-unrecorded") ||
        has("corr:0")) return "verify-source-independence";
    var positive = (has("tier:primary") || has("tier:expert")) &&
      (has("structure:independently-confirmed") || has("corr:2+") || has("corr:1") ||
       has("form:dated") || has("form:falsifiable"));
    if (positive && !has("form:future")) return "routine";
    if (has("form:attributed") && has("form:dated") && !has("form:future") &&
        (has("tier:reporting") || has("tier:expert") || has("tier:primary")))
      return "routine";
    return "verify-source-independence";
  }
  function escalate(a, b) { return PRECEDENCE[b] < PRECEDENCE[a] ? b : a; }

  /* ---- Store: retain every investigation + outcome, audit-chained ---- */
  function emptyState() { return { version: SPEC.version, events: [],
    strategies: [], audit: [], quarantined: false }; }
  function verifyAudit(state) { var prev = "0";
    for (var i = 0; i < (state.audit || []).length; i++) { var a = state.audit[i];
      if (a.prev !== prev) return false;
      if (a.hash !== hash(JSON.stringify([a.action, a.detail, i, prev]))) return false;
      prev = a.hash; } return true; }
  function stringIds(x) { return Array.isArray(x) &&
    x.every(function (v) { return typeof v === "string"; }) ? x.slice() : null; }
  /* Multiplicity accounting (attempts + tested ids/hashes) belongs to
     the HYPOTHESIS (matchFeatures + action), not to one record of it,
     and it is monotone-restrictive: larger attempts and larger tested
     sets can only raise the required margin / shrink the fresh
     holdout, never privilege a strategy. Sanitising therefore keeps
     every valid entry (one malformed entry must not wipe the set and
     reset the accounting) and drops only invalid entries. */
  function sanitisedStringList(x) { return uniq((Array.isArray(x) ? x : [])
    .filter(function (v) { return typeof v === "string" && !!v; })); }
  function sanitisedHashList(x) { return uniq((Array.isArray(x) ? x : [])
    .filter(validHash)); }
  function validAttempts(x) { return Number.isInteger(x) && x >= 0 ? x : null; }
  /* A strategy that was applied/rejected/reverted, or that carries a
     tested set, has by construction consumed at least one test
     attempt; an edited/missing counter cannot claim fewer. */
  function impliedAttempts(s) {
    return (s && (s.status === "applied" || s.status === "rejected" ||
      s.status === "reverted" ||
      sanitisedStringList(s.testedOnIds).length ||
      sanitisedHashList(s.testedContentHashes).length ||
      sanitisedHashList(s.testedClaimHashes).length)) ? 1 : 0;
  }
  function hypothesisKey(s) {
    return (Array.isArray(s && s.matchFeatures) ? s.matchFeatures.slice() : [])
      .sort().join(",") + "->" + (s && s.action);
  }
  /* Every record of the same hypothesis in state (duplicate records,
     renamed copies), plus the strategy itself. Accounting is folded
     across the group so a duplicate record cannot retest consumed
     cases or restart the attempts margin. */
  function hypothesisGroup(strategy, state) {
    var group = [strategy];
    if (state && Array.isArray(state.strategies) && strategy &&
        Array.isArray(strategy.matchFeatures)) {
      var key = hypothesisKey(strategy);
      state.strategies.forEach(function (x) {
        if (x && x !== strategy && Array.isArray(x.matchFeatures) &&
            hypothesisKey(x) === key) group.push(x);
      });
    }
    return group;
  }
  /* Legacy strategies (pre-fix2) recorded no minting set: conservatively
     assume every retained outcome may have minted them, so only cases
     arriving after this stamp can form a fresh holdout for them.
     Minting content/claim hashes are (re)derived from the retained
     minting outcome events whenever those events carry hashes, so a
     strategy minted before hashes existed still excludes renamed
     copies of its minting content once the events are known. */
  function stampLegacyStrategies(state) {
    var outcomeIds = (state.events || []).filter(function (e) {
      return e.kind === "outcome"; }).map(function (e) { return e.id; });
    var changed = false;
    (state.strategies || []).forEach(function (x) {
      if (!stringIds(x.mintedFromIds)) {
        /* Preserve any valid recorded minting ids; only a strategy
           with no usable minting set at all gets the conservative
           all-retained-outcomes stamp. */
        var keptMinted = sanitisedStringList(x.mintedFromIds);
        x.mintedFromIds = keptMinted.length ? keptMinted : outcomeIds.slice();
        changed = true;
      }
      /* Tested/minting hash sets: keep every valid entry. A malformed
         entry is dropped, never a reason to wipe the whole set and
         reset multiplicity/leakage accounting. */
      [["testedOnIds", sanitisedStringList],
       ["testedContentHashes", sanitisedHashList],
       ["testedClaimHashes", sanitisedHashList],
       ["mintedFromContentHashes", sanitisedHashList],
       ["mintedFromClaimHashes", sanitisedHashList]].forEach(function (pair) {
        var clean = pair[1](x[pair[0]]);
        if (JSON.stringify(clean) !== JSON.stringify(x[pair[0]] || null)) {
          x[pair[0]] = clean; changed = true;
        }
      });
      var derived = mintedHashesFromEvents(state, x.mintedFromIds);
      [["mintedFromContentHashes", derived.content],
       ["mintedFromClaimHashes", derived.claim]].forEach(function (pair) {
        var merged = uniq(x[pair[0]].concat(pair[1]));
        if (merged.length !== x[pair[0]].length) { x[pair[0]] = merged; changed = true; }
      });
      var attempts = validAttempts(x.attempts);
      var floored = Math.max(attempts === null ? 0 : attempts, impliedAttempts(x));
      if (attempts === null || floored !== x.attempts) {
        x.attempts = floored; changed = true;
      }
      if (!Number.isInteger(x.neutral) || x.neutral < 0) { x.neutral = 0; changed = true; }
    });
    return changed;
  }
  function createStore(storage, nowFn) {
    var now = nowFn || function () { return new Date().toISOString(); };
    var state = emptyState();
    function persist() { try { storage.setItem(ACI_KEY, JSON.stringify(state)); return true; } catch (e) { return false; } }
    function audit(action, detail) { var prev = state.audit.length ?
        state.audit[state.audit.length - 1].hash : "0";
      state.audit.push({ at: now(), action: action, detail: String(detail), prev: prev,
        hash: hash(JSON.stringify([action, String(detail), state.audit.length, prev])) }); }
    function deprivilege(reason, auditIt) {
      state.events.forEach(function (e) { if (e.kind === "outcome") {
        e.neededAction = null; e.signals = []; e.score = null;
        e.appliedStrategyIds = []; } });
      state.strategies.forEach(function (x) { if (x.status === "applied")
        x.status = "candidate"; x.test = null; x.helpful = 0; x.harmful = 0;
        x.neutral = 0; /* minted/tested ids+hashes/attempts kept:
          quarantine must not reset leakage or multiplicity accounting */ });
      state.quarantined = true;
      if (auditIt) audit("quarantine", reason);
    }
    function load() {
      try { var raw = storage.getItem(ACI_KEY);
        if (raw) { var p = JSON.parse(raw);
          if (p && Array.isArray(p.events) && Array.isArray(p.strategies) && Array.isArray(p.audit)) {
            p.events = p.events.filter(validEvent);
            p.strategies = p.strategies.filter(validStrategy);
            state = p;
            var stampedLegacy = stampLegacyStrategies(state);
            if (state.audit.length && !verifyAudit(state)) {
              try { storage.setItem(ACI_KEY + ".corrupt-backup", raw); } catch (e) {}
              deprivilege("audit-chain-invalid", false); persist();
            } else {
              /* Fabricated labelled/applied state has no audit entries
                 to vouch for it: de-privilege + quarantine. Legitimate
                 outcomes/applied strategies always audit at capture. */
              var outcomeAudited = function (id) { return state.audit.some(
                function (a) { return a.action === "outcome" &&
                  String(a.detail).startsWith(id + ":"); }); };
              var appliedAudited = function (id) { return state.audit.some(
                function (a) { return a.action === "strategy-applied" &&
                  String(a.detail).startsWith(id + " "); }); };
              var bad = state.events.some(function (e) { return e.kind === "outcome" &&
                    (e.neededAction || (e.signals || []).length ||
                     Number.isInteger(e.score)) && !outcomeAudited(e.id); }) ||
                state.strategies.some(function (x) { return x.status === "applied" &&
                    (!appliedAudited(x.id) ||
                     !x.matchFeatures.every(strategyFeatureAllowed)); });
              state.strategies.forEach(function (x) {
                if (x.status === "candidate" &&
                    !x.matchFeatures.every(strategyFeatureAllowed))
                  x.status = "rejected"; });
              if (bad) { deprivilege("unaudited-labelled-or-applied-state", true);
                persist(); }
              else if (stampedLegacy) persist();
            }
          } else { try { storage.setItem(ACI_KEY + ".corrupt-backup", raw); } catch (e) {}
            state.quarantined = true; } }
      } catch (e) { state.quarantined = true; } /* fail open to fixed policy */
      return state;
    }
    function prune() { if (state.events.length > SPEC.maxEvents) {
      var dropped = state.events.length - SPEC.maxEvents;
      state.events = state.events.slice(dropped);
      audit("prune", dropped + " oldest events pruned at cap " + SPEC.maxEvents); } }
    return {
      load: load, persist: persist, audit: audit,
      get state() { return state; },
      /* Capture EVERY investigation (graded/filed), not only failures. */
      captureInvestigation: function (rec) {
        if (!rec || typeof rec.id !== "string" || !rec.id) throw new Error("investigation id required");
        if (rec.origin === "import" || rec.origin === "restore") return null; /* poisoning defence */
        var sig = structuralSignature(rec.context || rec);
        /* Content identity for later leakage exclusion: hashes only,
           never claim text. Carried onto the outcome event so a
           renamed/restated copy of this case can be recognised as
           training/minting content, not fresh holdout. */
        var hashCase = captureHashCase(rec);
        var ev = { kind: "investigation", id: rec.id, signature: sig,
          contextHash: caseContextHash(hashCase),
          claimHash: caseClaimHash(hashCase),
          action: ACTIONS.includes(rec.action) ? rec.action : fixedPolicy(rec.context || rec),
          baselineAction: fixedPolicy(rec.context || rec),
          score: Number.isInteger(rec.score) ? rec.score : null,
          appliedStrategyIds: Array.isArray(rec.appliedStrategyIds) ? rec.appliedStrategyIds.slice() : [],
          at: now() };
        var i = state.events.findIndex(function (e) { return e.kind === "investigation" && e.id === ev.id; });
        if (i >= 0) state.events[i] = ev; else state.events.push(ev);
        prune(); ev.persisted = persist(); return ev;
      },
      /* Capture a resolved outcome; derives lesson signals from facts.
         neededAction (owner/evaluator label) makes it a labelled case
         usable for independent strategy testing. */
      captureOutcome: function (rec) {
        if (!rec || typeof rec.id !== "string" || !rec.id) throw new Error("outcome id required");
        if (rec.origin === "import" || rec.origin === "restore") return null;
        if (rec.outcome !== true && rec.outcome !== false &&
            rec.outcome !== "supported" && rec.outcome !== "not-supported")
          throw new Error("outcome must be boolean or supported/not-supported");
        var held = rec.outcome === true || rec.outcome === "supported";
        var inv = state.events.find(function (e) { return e.kind === "investigation" && e.id === rec.id; });
        var sig = inv ? inv.signature : structuralSignature(rec.context || rec);
        var score = Number.isInteger(rec.score) ? rec.score : (inv ? inv.score : null);
        var signals = [];
        if (isWrongGrade(score, held)) signals.push("resolution-truth-error");
        if (sig.includes("structure:corroboration-collapse")) signals.push("corroboration-collapse");
        if (sig.includes("counter:absent-unrecorded")) signals.push("counter-attempt-absent");
        if (sig.includes("structure:contested")) signals.push("contradiction-found");
        if (sig.includes("structure:stance-unknown")) signals.push("stance-unknown-at-save");
        if (sig.includes("structure:undefined-denominator")) signals.push("undefined-denominator");
        if (sig.includes("modality:actual") && sig.includes("form:future"))
          signals.push("prospective-actual-mismatch");
        /* Callers pass baseline/actionTaken/applied ids (not a
           pre-derived neededAction) so the label source stays honestly
           "outcome-derived"; only a genuine owner/evaluator label
           should arrive as rec.neededAction ("supplied"). */
        var baselineAction = inv && ACTIONS.includes(inv.baselineAction)
          ? inv.baselineAction
          : ACTIONS.includes(rec.baselineAction) ? rec.baselineAction
          : fixedPolicy(rec.context || rec);
        var actionTaken = inv ? inv.action
          : ACTIONS.includes(rec.actionTaken) ? rec.actionTaken : null;
        var supplied = ACTIONS.includes(rec.neededAction) ? rec.neededAction : null;
        var neededAction = supplied || deriveNeededAction({ score: score, held: held,
          baselineAction: baselineAction, actionTaken: actionTaken });
        /* Content identity: prefer the investigation event's hashes
           (production captureOutcome carries no context); fall back
           to a context supplied with the outcome, then to a prior
           outcome event for the same id (flip/relabel). The full
           content hash binds context hash + neededAction exactly as
           caseContentHash does for a supplied holdout case. */
        var priorOutcome = state.events.find(function (e) {
          return e.kind === "outcome" && e.id === rec.id; });
        var hashCase = (rec.context || rec.claim) ? captureHashCase(rec) : null;
        var contextHash = (inv && validHash(inv.contextHash)) ? inv.contextHash
          : hashCase ? caseContextHash(hashCase)
          : (priorOutcome && validHash(priorOutcome.contextHash))
            ? priorOutcome.contextHash : null;
        var claimHash = (inv && validHash(inv.claimHash)) ? inv.claimHash
          : hashCase ? caseClaimHash(hashCase)
          : (priorOutcome && validHash(priorOutcome.claimHash))
            ? priorOutcome.claimHash : null;
        var ev = { kind: "outcome", id: rec.id, signature: sig, held: held,
          score: score, signals: uniq(signals),
          contextHash: contextHash, claimHash: claimHash,
          contentHash: contextHash
            ? contentHashFromContextHash(contextHash, neededAction) : null,
          neededAction: neededAction,
          neededActionSource: supplied ? "supplied" : "outcome-derived",
          baselineAction: baselineAction, actionTaken: actionTaken,
          appliedStrategyIds: inv ? inv.appliedStrategyIds
            : Array.isArray(rec.appliedStrategyIds) ? rec.appliedStrategyIds.slice() : [],
          at: now() };
        var i = state.events.findIndex(function (e) { return e.kind === "outcome" && e.id === ev.id; });
        var prior = i >= 0 ? state.events[i] : null;
        if (i >= 0) state.events[i] = ev; else state.events.push(ev);
        audit("outcome", ev.id + ":" + (held ? "held" : "failed"));
        prune(); persist();
        monitorHarm(state, audit);
        /* Flip/relabel of an existing outcome re-evaluates applied
           strategies it minted/tested/was credited to: if the
           minting weakness support is gone, the strategy reverts
           instead of escalating forever on corrected labels. A
           brand-new outcome is monitoring data, not a correction,
           and does not trigger support re-evaluation. */
        if (prior) reevaluateAppliedStrategies(state, audit,
          { changedId: ev.id, priorAppliedStrategyIds: prior.appliedStrategyIds,
            appliedStrategyIds: ev.appliedStrategyIds, reason: "outcome-flipped" });
        ev.persisted = persist();
        return ev;
      },
      retractOutcome: function (id) {
        var prior = state.events.find(function (e) {
          return e.kind === "outcome" && e.id === id; });
        if (!prior) return { retracted: false, persisted: true, reverted: [] };
        state.events = state.events.filter(function (e) {
          return !(e.kind === "outcome" && e.id === id); });
        audit("outcome-retracted", String(id));
        monitorHarm(state, audit);
        var reverted = reevaluateAppliedStrategies(state, audit,
          { changedId: String(id),
            priorAppliedStrategyIds: prior.appliedStrategyIds,
            reason: "outcome-retracted" });
        return { retracted: true, persisted: persist(), reverted: reverted };
      },
      quarantineAll: function (reason) { state.quarantined = true;
        audit("quarantine", reason || "manual"); persist(); },
      unquarantine: function () { state.quarantined = false;
        audit("unquarantine", "owner"); persist(); }
    };
  }
  function validEvent(e) { return e && (e.kind === "investigation" || e.kind === "outcome") &&
    typeof e.id === "string" && !!e.id && Array.isArray(e.signature) &&
    e.signature.every(validFeature); }
  function validStrategy(s) { return s && typeof s.id === "string" &&
    Array.isArray(s.matchFeatures) && s.matchFeatures.length >= 1 &&
    s.matchFeatures.every(validFeature) && ACTIONS.includes(s.action) &&
    ["candidate","applied","rejected","reverted"].includes(s.status); }

  /* ---- Lessons: derived from retained error/structure events ---- */
  function deriveLessons(events, onlyIds) {
    var by = {};
    (events || []).filter(function (e) { return e.kind === "outcome" &&
        (!onlyIds || onlyIds.has(e.id)); }).forEach(function (e) {
      (e.signals || []).forEach(function (signal) {
        if (!SIGNAL_ACTION[signal]) return;
        /* A truth-error lesson only from actual errors; structural
           signals only count when the grade was also wrong or the
           labelled needed action was stronger than what was taken —
           otherwise the structure caused no demonstrated harm. */
        var wrong = (e.signals || []).includes("resolution-truth-error");
        var underActed = e.neededAction && e.actionTaken &&
          PRECEDENCE[e.neededAction] < PRECEDENCE[e.actionTaken];
        if (!wrong && !underActed) return;
        by[signal] = by[signal] || { id: "lesson-" + signal, signal: signal,
          action: SIGNAL_ACTION[signal], supportIds: new Set(), featureCounts: {} };
        var L = by[signal]; L.supportIds.add(e.id);
        e.signature.forEach(function (f) { L.featureCounts[f] = (L.featureCounts[f] || 0) + 1; });
      });
    });
    var outcomes = (events || []).filter(function (e) { return e.kind === "outcome" &&
      (!onlyIds || onlyIds.has(e.id)); });
    return Object.values(by).map(function (L) {
      var support = L.supportIds.size;
      /* Lesson structure = features present in >=60% of its cases:
         the recurring category pattern, not one case's specifics. */
      /* Default/absence markers and subject never define a lesson:
         extraordinariness:ordinary is the absence of a signal, and
         lessons must transfer across subjects (the generalisation
         root cause). Subject-specific weakness is handled by
         identifyWeaknesses, not retrieval. */
      var features = Object.keys(L.featureCounts)
        .filter(function (f) { return L.featureCounts[f] >= Math.ceil(support * 0.6) &&
          f !== "extraordinariness:ordinary" && !f.startsWith("subject:"); }).sort();
      /* Dilution/reversal: structurally matching resolved cases that
         were NOT errors (correct grade, not under-acted) count against
         the lesson. Enough correct outcomes suspend it. */
      var diluting = outcomes.filter(function (e) {
        if (L.supportIds.has(e.id)) return false;
        var wrong = (e.signals || []).includes("resolution-truth-error");
        var underActed = e.neededAction && e.actionTaken &&
          PRECEDENCE[e.neededAction] < PRECEDENCE[e.actionTaken];
        if (wrong || underActed) return false;
        var shared = features.filter(function (f) { return e.signature.includes(f); });
        return shared.length >= SPEC.minSharedFeatures &&
          jaccard(e.signature, features) >= SPEC.retrievalThreshold &&
          shared.some(function (f) { return /^(structure|counter|origin|flag):/.test(f); });
      }).length;
      var netRate = support + diluting ? support / (support + diluting) : 0;
      var verified = support >= SPEC.lessonMinSupport &&
        netRate >= SPEC.lessonMinNetRate &&
        features.some(function (f) { return /^(structure|counter|origin|flag):/.test(f); });
      return { id: L.id, signal: L.signal, action: L.action, support: support,
        diluting: diluting, netRate: Math.round(netRate * 1000) / 1000,
        verified: verified,
        supportIds: Array.from(L.supportIds), features: features };
    }).filter(function (L) { return L.features.length >= 1; });
  }
  function jaccard(a, b) { var A = new Set(a), B = new Set(b), inter = 0;
    A.forEach(function (x) { if (B.has(x)) inter++; });
    var union = A.size + B.size - inter; return union ? inter / union : 0; }
  function retrieveLessons(signature, lessons) {
    return (lessons || []).filter(function (L) { return L.verified; })
      .map(function (L) {
      var shared = L.features.filter(function (f) { return signature.includes(f); });
      return { lesson: L, shared: shared, similarity: Math.round(jaccard(signature, L.features) * 1000) / 1000 };
    }).filter(function (x) { return x.shared.length >= SPEC.minSharedFeatures &&
        x.similarity >= SPEC.retrievalThreshold &&
        /* Tier/corroboration-count alone never retrieve: at least one
           shared discriminating structural feature is required. */
        x.shared.some(function (f) { return /^(structure|counter|origin|flag):/.test(f); }); })
      .sort(function (a, b) { return b.similarity - a.similarity; }).slice(0, 3);
  }

  /* ---- Planning: fixed baseline, escalated by lessons + applied
         verified strategies only. Policy-only output. ---- */
  function planWithRetrieved(context, retrieved, appliedStrategies) {
    var sig = structuralSignature(context);
    var baseline = fixedPolicy(context), action = baseline, why = [];
    retrieved.forEach(function (x) { var next = escalate(action, x.lesson.action);
      if (next !== action) why.push(x.lesson.id + " (" + x.shared.join(",") + ")");
      action = next; });
    var applied = [];
    (appliedStrategies || []).forEach(function (s) {
      if (s.status !== "applied") return;
      if (!s.matchFeatures.every(strategyFeatureAllowed)) return;
      if (s.matchFeatures.every(function (f) { return sig.includes(f); })) {
        applied.push(s.id); action = escalate(action, s.action); why.push(s.id); } });
    return { action: action, baselineAction: baseline, signature: sig,
      lessons: retrieved.map(function (x) { return { id: x.lesson.id, signal: x.lesson.signal,
        action: x.lesson.action, support: x.lesson.support,
        diluting: x.lesson.diluting, verified: x.lesson.verified,
        similarity: x.similarity, sharedFeatures: x.shared }; }),
      appliedStrategyIds: applied, rationale: why.length ?
        "Escalated from " + baseline + " by " + why.join("; ") :
        "Fixed policy: " + baseline + " (no retrieved lesson or applied strategy matched)",
      planId: "aci-plan-" + hash(JSON.stringify([sig, action, applied])) };
  }
  function plan(context, state) {
    if (!state || state.quarantined) {
      var p = planWithRetrieved(context, [], []);
      p.reason = state && state.quarantined ? "quarantined: fixed policy" : "no ACI state: fixed policy";
      return p;
    }
    var sig = structuralSignature(context);
    var retrieved = retrieveLessons(sig, deriveLessons(state.events));
    var out = planWithRetrieved(context, retrieved, state.strategies);
    out.reason = retrieved.length || out.appliedStrategyIds.length ?
      "structural experience retrieved" : "no structural lesson matched: fixed policy";
    return out;
  }

  /* ---- Weakness identification: per-category error rates ---- */
  function identifyWeaknesses(state, onlyIds) {
    var outcomes = (state ? state.events : []).filter(function (e) {
      return e.kind === "outcome" && Number.isInteger(e.score) &&
        (!onlyIds || onlyIds.has(e.id)); });
    var errors = outcomes.filter(function (e) { return isWrongGrade(e.score, e.held); });
    var baseRate = outcomes.length ? errors.length / outcomes.length : 0;
    var byFeature = {};
    outcomes.forEach(function (e) { e.signature.forEach(function (f) {
      byFeature[f] = byFeature[f] || { feature: f, resolved: 0, errors: 0 };
      byFeature[f].resolved++;
      if (isWrongGrade(e.score, e.held)) byFeature[f].errors++;
    }); });
    var weaknesses = Object.values(byFeature)
      .filter(function (w) { return strategyFeatureAllowed(w.feature) &&
        w.resolved >= SPEC.weaknessMinResolved; })
      .map(function (w) { w.errorRate = Math.round(w.errors / w.resolved * 1000) / 1000;
        /* Compare against the complement (cases without the feature),
           not the overall base: when every retained case shares the
           feature and failed, that is still a weakness. */
        var compN = outcomes.length - w.resolved, compErr = errors.length - w.errors;
        w.complementErrorRate = compN ? Math.round(compErr / compN * 1000) / 1000 : null;
        return w; })
      .filter(function (w) { return w.errorRate >= SPEC.weaknessMinErrorRate &&
        (w.complementErrorRate === null ||
         w.errorRate > w.complementErrorRate + SPEC.weaknessMarginOverBase); })
      .sort(function (a, b) { return b.errorRate - a.errorRate || b.resolved - a.resolved; });
    return { resolved: outcomes.length, errors: errors.length,
      baseErrorRate: Math.round(baseRate * 1000) / 1000, weaknesses: weaknesses,
      note: outcomes.length ? "Rates over retained resolved investigations only."
        : "No resolved investigations retained yet: no weakness claim." };
  }

  /* ---- Strategy development from weaknesses ---- */
  function developStrategies(state, onlyIds) {
    var report = identifyWeaknesses(state, onlyIds), made = [];
    /* Minting set = every scored outcome weakness identification
       considered. Recorded on the strategy so those cases can never
       later form its holdout (minting-case leakage). */
    var mintingEvents = (state.events || []).filter(function (e) {
      return e.kind === "outcome" && Number.isInteger(e.score) &&
        (!onlyIds || onlyIds.has(e.id)); });
    var mintedFromIds = mintingEvents.map(function (e) { return e.id; });
    /* Minting content identity, recorded on the strategy itself so
       exclusion survives pruning/retraction of the minting events
       and renaming of the minting cases. */
    var mintedFromContentHashes = uniq(mintingEvents
      .map(function (e) { return e.contentHash; }).filter(validHash));
    var mintedFromClaimHashes = uniq(mintingEvents
      .map(function (e) { return e.claimHash; }).filter(validHash));
    var skippedUniversal = [];
    report.weaknesses.forEach(function (w) {
      /* Universal-feature guard (Mission006): a feature present in
         >90% of minting outcomes cannot discriminate — sham matches
         as often as strategy, improvement test unreachable. */
      if (mintedFromIds.length >= 20 && w.resolved / mintedFromIds.length > 0.9 &&
          ["counter:absent-unrecorded","structure:stance-unknown"].includes(w.feature)) {
        skippedUniversal.push(w.feature); return;
      }
      var action = w.feature === "structure:undefined-denominator" ? "abstain-ungradeable"
        : (w.feature === "structure:contested" || w.feature === "extraordinariness:extraordinary" ||
           w.feature === "counter:absent-unrecorded") ? "require-counter-evidence"
        : "verify-source-independence";
      var id = "strategy-" + hash(w.feature + "->" + action);
      /* Never re-mint an existing strategy: re-minting would reset its
         minting/tested sets and attempts. The guard is by hypothesis
         (matchFeatures + action), not id alone, so an imported or
         renamed copy of the same hypothesis cannot be re-minted as a
         fresh candidate with zero attempts. A rejected strategy is
         retested in place, only on fresh holdout cases (runCycle /
         testAndApply); a harmful-reverted rule never returns. */
      if (state.strategies.some(function (s) { return s.id === id ||
          hypothesisKey(s) === hypothesisKey(
            { matchFeatures: [w.feature], action: action }); })) return;
      var s = { id: id, matchFeatures: [w.feature], action: action, status: "candidate",
        rationale: "Weakness: " + w.feature + " error rate " + w.errorRate +
          " over " + w.resolved + " resolved (base " + report.baseErrorRate + ")",
        evidence: { resolved: w.resolved, errors: w.errors, errorRate: w.errorRate,
          baseErrorRate: report.baseErrorRate },
        mintedFromIds: mintedFromIds.slice(),
        mintedFromContentHashes: mintedFromContentHashes.slice(),
        mintedFromClaimHashes: mintedFromClaimHashes.slice(),
        testedOnIds: [], testedContentHashes: [], testedClaimHashes: [],
        attempts: 0,
        test: null, helpful: 0, harmful: 0, neutral: 0 };
      state.strategies = state.strategies.filter(function (x) { return x.id !== id; });
      state.strategies.push(s); made.push(s);
    });
    return { weaknesses: report, candidates: made, skippedUniversal: skippedUniversal };
  }

  /* ---- Independent improvement testing: fixed vs sham vs ACI ----
     Sham = deranged retrieval: each case gets another case's retrieved
     lesson set / feature match, fed to the same planning head.
     Labelled cases: {id, context, neededAction}.
     Order-invariant sealed sham (fix2): donors are assigned by sorting
     cases on hash(seed + ":" + caseId) and taking the next case in
     that hash order — a deterministic derangement (permutation, no
     case keeps its own donor when n>1) that depends only on case ids
     and the recorded seed, never on input order. Grouped vs
     interleaved presentation of the identical dataset therefore gives
     the identical sham. Best accuracy over the sealed seeds is used
     (conservative: the strategy must beat the strongest sham). */
  var SHAM_SEEDS = ["aci-sham-1", "aci-sham-2", "aci-sham-3"];
  /* Avalanche rank (cyrb-style mixing): the plain djb2 audit hash
     clusters similar ids (ca0..ca23 vs rt0..rt23) adjacently, which
     would make hash-order donors same-class and the sham near-perfect.
     This rank is pseudo-random in the id while fully deterministic. */
  function shamRank(str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) { var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
      Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
      Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") +
      (h1 >>> 0).toString(16).padStart(8, "0");
  }
  function shamDonorIndices(cases, seed) {
    var n = cases.length, donor = new Array(n);
    if (n < 2) { for (var i = 0; i < n; i++) donor[i] = i; return donor; }
    var order = cases.map(function (c, idx) {
      var key = c && c.id !== undefined && c.id !== null ? String(c.id)
        : JSON.stringify([c && c.context, c && c.neededAction]);
      return { idx: idx, key: key, rank: shamRank(String(seed) + ":" + key),
        tie: JSON.stringify([c && c.context, c && c.neededAction]) };
    }).sort(function (a, b) {
      return a.rank < b.rank ? -1 : a.rank > b.rank ? 1
        : a.key < b.key ? -1 : a.key > b.key ? 1
        : a.tie < b.tie ? -1 : a.tie > b.tie ? 1 : 0; });
    order.forEach(function (entry, k) {
      donor[entry.idx] = order[(k + 1) % n].idx; });
    return donor;
  }
  function shamBestHits(cases, hitFn) {
    if (cases.length < 2) return 0;
    var best = 0;
    SHAM_SEEDS.forEach(function (seed) {
      var donor = shamDonorIndices(cases, seed), hits = 0;
      cases.forEach(function (c, i) { if (hitFn(c, donor[i])) hits++; });
      best = Math.max(best, hits); });
    return best;
  }
  /* Holdout content identity (Mission006 challenger): a labelled case
     is its context + neededAction, NOT its id. Claim text is
     normalised punctuation- and suffix-insensitively (case, quotes,
     commas/periods/exclamation, hyphenation, decimal/ordinal forms,
     and trailing wire-attribution/boilerplate suffixes such as
     "(Reuters)", "— Reuters", "[Update]" or "#breaking" are not
     content), so renaming a duplicate, reordering context keys,
     re-punctuating it, appending an attribution suffix, or
     re-sourcing it does not mint a new holdout case: duplicated
     content cannot inflate n past testMinCases or pad a margin.
     Meaningful suffixes are content — a different number, entity,
     negation or "variant 3" tail is a distinct claim. Distinct
     claims with the same structure are distinct cases and still
     count separately. Training/minting/tested exclusion uses these
     content hashes (full context+label hash, plus a claim-only hash
     so a restated training claim is excluded even if its context
     metadata was tweaked), never id alone. */
  function stableStringify(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) {
      /* Context arrays (flags, evidenceStances) are sets: order is
         not content. */
      var parts = v.map(stableStringify);
      if (v.every(function (x) { return x === null || typeof x !== "object"; }))
        parts.sort();
      return "[" + parts.join(",") + "]";
    }
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + stableStringify(v[k]); }).join(",") + "}";
  }
  /* Trailing suffixes that are presentation, not claim content:
     wire/outlet attribution and update boilerplate. Stripping is
     bounded (a real claim of >=3 tokens must remain, attribution
     tails are short) and never touches numbers/entities/negation,
     so genuinely distinct claims stay distinct. */
  /* Bare trailing tag words only; "live"/"video"/"watch" etc. are
     stripped in their bracket/dash/hashtag suffix forms above, but
     bare they can be meaningful claim words ("will go live"). */
  var SUFFIX_BOILERPLATE = ["update", "updated", "breaking", "developing"];
  var SUFFIX_OUTLETS = [["associated", "press"], ["ap", "news"],
    ["reuters", "news"], ["staff", "reports"], ["wire", "reports"],
    ["press", "association"], ["reuters"], ["bloomberg"], ["afp"],
    ["cnn"], ["bbc"], ["ap"]];
  function normClaimText(s) {
    if (typeof s !== "string") return s;
    var t = s;
    if (t.normalize) t = t.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    t = t.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
      .replace(/[–—]/g, "-")
      .replace(/^\s*(?:reuters|ap|associated press|bbc|cnn|bloomberg|cnbc|decrypt|cointelegraph)\s*:\s*/, "")
      .replace(/\$\s*(\d[\d.]*)\s*(?:dollars?\b)?/g, "$1 dollars").replace(/(\d)\s*%/g, "$1 percent")
      .replace(/\bper[- ]cent\b/g, "percent")
      .replace(/°\s*c\b/g, " celsius").replace(/\bdegrees?[- ]celsius\b/g, "celsius")
      .replace(/≤/g, " less than or equal to ").replace(/<\s*=/g, " less than or equal to ")
      .replace(/≥/g, " greater than or equal to ").replace(/>\s*=/g, " greater than or equal to ");
    function wordCount(x) {
      var m = x.match(/[a-z0-9]+/g); return m ? m.length : 0;
    }
    for (var iter = 0; iter < 6; iter++) {
      var before = t, m;
      t = t.replace(/[\s.!?…,:;]+$/, "").trim();
      /* trailing hashtag / mention */
      t = t.replace(/\s+[#@][a-z0-9_]+$/, "");
      /* trailing bracketed suffix: "(Reuters)", "[Update]", "(2)" */
      m = t.match(/^(.*?)\s*[\[(][^\])]{1,80}[\])]$/);
      if (m && wordCount(m[1]) >= 3) t = m[1];
      /* trailing attribution after dash/pipe: "— Reuters",
         "- staff reports", "| AP News" (short tail only, so a
         clause after a dash is not stripped) */
      m = t.match(/^(.*?)\s+[-|]\s*(?:via\s+)?([a-z][a-z .&']{0,40})$/);
      if (m && wordCount(m[1]) >= 3 && wordCount(m[2]) <= 4) t = m[1];
      /* trailing "via X" / "source: X" / "reported by X" */
      m = t.match(/^(.*?)\s+(?:via|source:?|reported by|according to)\s+([a-z][a-z .&']{0,40})$/);
      if (m && wordCount(m[1]) >= 3 && wordCount(m[2]) <= 4) t = m[1];
      t = t.replace(/[\s.!?…,:;]+$/, "").trim();
      if (t === before) break;
    }
    /* Punctuation-insensitive tokenisation: apostrophes, commas,
       periods, quotes, hyphens, slashes, currency/percent marks are
       presentation. Decimals and thousands separators keep their
       numeric value; ordinal suffixes (1st/2nd) are presentation. */
    t = t.replace(/'s\b/g, "").replace(/([a-z])'([a-z])/g, "$1$2")
      .replace(/(\d),(?=\d)/g, "$1");
    var tokens = t.match(/[a-z0-9]+(?:\.[0-9]+)?/g) || [];
    tokens = tokens.map(function (tok) {
      var ord = tok.match(/^(\d+)(?:st|nd|rd|th)$/);
      if (ord) tok = ord[1];
      if (/^\d+(?:\.\d+)?$/.test(tok) && tok.replace(".", "").length <= 15)
        tok = String(parseFloat(tok));
      return tok;
    });
    /* Bare trailing attribution/boilerplate with no punctuation
       left to mark it: "... by 2027 reuters", "... threshold update" */
    for (var guard = 0; guard < 4 && tokens.length > 3; guard++) {
      var stripped = false;
      for (var oi = 0; oi < SUFFIX_OUTLETS.length; oi++) {
        var outlet = SUFFIX_OUTLETS[oi];
        if (tokens.length - outlet.length >= 3 &&
            outlet.every(function (w, k) {
              return tokens[tokens.length - outlet.length + k] === w; })) {
          tokens = tokens.slice(0, tokens.length - outlet.length);
          stripped = true; break;
        }
      }
      if (!stripped && SUFFIX_BOILERPLATE.includes(tokens[tokens.length - 1])) {
        tokens = tokens.slice(0, -1); stripped = true;
      }
      if (!stripped) break;
    }
    return tokens.join(" ");
  }
  /* Every string in a context is normalised the same way, so
     "absent-unrecorded" vs "absent unrecorded" or a re-punctuated
     enum/flag is not new content either. Provenance/presentation
     fields (ids, urls, outlet, byline, capture timestamps) are not
     content: re-sourcing the same case does not mint a new one.
     Structural fields (tier, corroboration, flags, dates that are
     part of the claim) remain content. */
  var PROVENANCE_KEYS = new Set(["id", "caseid", "sourceid", "sourceurl",
    "url", "link", "outlet", "publisher", "author", "byline", "filedat",
    "capturedat", "timestamp", "origin", "originid", "domain", "host"]);
  function normalizeContextValue(v) {
    if (typeof v === "string") return normClaimText(v);
    if (Array.isArray(v)) return v.map(normalizeContextValue);
    if (v && typeof v === "object") {
      var out = {};
      Object.keys(v).forEach(function (k) {
        if (!PROVENANCE_KEYS.has(k.toLowerCase()))
          out[k] = normalizeContextValue(v[k]);
      });
      return out;
    }
    return v === undefined ? null : v;
  }
  function caseContextKey(c) {
    var ctx = c && c.context && typeof c.context === "object"
      ? normalizeContextValue(c.context) : null;
    return stableStringify({ context: ctx,
      claim: (typeof (c && c.claim) === "string"
        ? normClaimText(c.claim) : null) || null });
  }
  function caseContentKey(c) {
    return stableStringify({ contextKey: caseContextKey(c),
      neededAction: (c && c.neededAction) || null });
  }
  function validHash(h) {
    return typeof h === "string" && /^[0-9a-f]{16}$/.test(h);
  }
  function caseContextHash(c) { return shamRank(caseContextKey(c)); }
  /* Compositional: an outcome event that retained only the context
     hash can still mint the exact content hash a supplied holdout
     case with that context + neededAction would produce. */
  function contentHashFromContextHash(contextHash, neededAction) {
    return shamRank(contextHash + "|" + (neededAction || ""));
  }
  function caseContentHash(c) {
    return contentHashFromContextHash(caseContextHash(c),
      c && c.neededAction);
  }
  /* Claim-only identity (phrase claims only; short/generic text
     relies on the full content hash). Catches a training/minting/
     tested claim restated under a new id with tweaked context
     metadata or a flipped label. */
  function claimHashOfText(text) {
    if (typeof text !== "string") return null;
    var norm = normClaimText(text);
    return norm && norm.split(" ").length >= 3
      ? shamRank("claim:" + norm) : null;
  }
  function caseClaimHashes(c) {
    var texts = [];
    if (c && c.context && typeof c.context.claim === "string")
      texts.push(c.context.claim);
    if (c && typeof c.claim === "string") texts.push(c.claim);
    return uniq(texts.map(claimHashOfText).filter(validHash));
  }
  function caseClaimHash(c) {
    var hashes = caseClaimHashes(c);
    return hashes.length ? hashes[0] : null;
  }
  /* Hash case for a capture record: its context object when present,
     else the claim/structure fields carried flat on the record
     (id/score/action are identity/presentation, never content). */
  function captureHashCase(rec) {
    if (rec && rec.context && typeof rec.context === "object")
      return { context: rec.context, claim: rec.claim };
    var ctx = {};
    ["claim", "subject", "sourceTier", "source", "corroboration",
     "corroborations", "extraordinary", "flags", "rawSources",
     "independentSources", "counterSourceStatus", "evidenceStances",
     "contested", "denominatorDefined", "modality", "claimModality"]
      .forEach(function (k) { if (rec && rec[k] !== undefined) ctx[k] = rec[k]; });
    return { context: ctx, claim: rec && rec.claim };
  }
  function hashSet(values) {
    return new Set((values || []).filter(validHash));
  }
  /* A supplied case matches an exclusion set by its computed full
     content hash or claim hash, or by hashes it carries itself
     (labelled cases rebuilt from retained events). Carried hashes
     can only exclude, never privilege, so trusting them is safe. */
  function caseMatchesHashes(c, contentSet, claimSet) {
    if (contentSet.has(caseContentHash(c)) ||
        (validHash(c && c.contentHash) && contentSet.has(c.contentHash)))
      return true;
    var claimHashes = caseClaimHashes(c);
    if (validHash(c && c.claimHash)) claimHashes.push(c.claimHash);
    return claimHashes.some(function (h) { return claimSet.has(h); });
  }
  /* Minting hashes for a strategy: those recorded on it, plus any
     derivable from retained minting outcome events in state (covers
     strategies minted before hashes were recorded on the strategy). */
  function mintedHashesFromEvents(state, mintedIds) {
    var ids = new Set(stringIds(mintedIds) || []);
    var content = [], claim = [];
    ((state && state.events) || []).forEach(function (e) {
      if (e.kind === "outcome" && ids.has(e.id)) {
        if (validHash(e.contentHash)) content.push(e.contentHash);
        if (validHash(e.claimHash)) claim.push(e.claimHash);
      }
    });
    return { content: uniq(content), claim: uniq(claim) };
  }
  function strategyMintedHashSets(strategy, state) {
    var derived = mintedHashesFromEvents(state,
      strategy && strategy.mintedFromIds);
    return {
      content: hashSet([].concat(
        stringIds(strategy && strategy.mintedFromContentHashes) || [],
        derived.content)),
      claim: hashSet([].concat(
        stringIds(strategy && strategy.mintedFromClaimHashes) || [],
        derived.claim)) };
  }
  /* Dedupe by id AND by content. Representative choice is
     order-invariant (smallest id per content group; smallest content
     key per id group) so grouped/interleaved presentation of the
     same dataset scores identically, sham included. */
  function dedupeCases(cases) {
    var byContent = new Map(), order = [];
    (cases || []).forEach(function (c) {
      var key = caseContentKey(c), id = String(c && c.id);
      if (!byContent.has(key)) { byContent.set(key, { c: c, id: id }); order.push(key); }
      else if (id < byContent.get(key).id) byContent.set(key, { c: c, id: id });
    });
    var byId = new Map(), kept = [];
    order.forEach(function (key) {
      var entry = byContent.get(key);
      if (!byId.has(entry.id)) { byId.set(entry.id, key); kept.push(entry.c); }
      else if (key < byId.get(entry.id)) {
        var at = kept.findIndex(function (x) { return String(x && x.id) === entry.id; });
        kept[at] = entry.c; byId.set(entry.id, key);
      }
    });
    return { cases: kept,
      excludedDuplicates: (cases || []).length - kept.length };
  }
  /* Fresh holdout for a strategy: supplied cases minus its minting
     cases minus every case already used to test it minus content
     duplicates. Minting/tested exclusion is by content hash (full
     content + claim-only), with id retained only as an identity-
     collision guard: a renamed, re-punctuated, attribution-suffixed
     or context-tweaked copy of minting/tested content is still
     minting/tested content, never fresh. Only fresh, distinct
     cases may test (or retest) it. */
  function freshHoldoutCases(strategy, cases, state) {
    /* Fold accounting across every record of this hypothesis in
       state: a duplicate/renamed copy's minting and tested sets
       exclude cases for this record too, so duplicate experiments
       cannot each spend the same holdout. */
    var group = hypothesisGroup(strategy, state);
    var minted = new Set(), tested = new Set();
    var mintedContent = new Set(), mintedClaim = new Set();
    var testedContent = new Set(), testedClaim = new Set();
    group.forEach(function (s) {
      sanitisedStringList(s && s.mintedFromIds).forEach(function (id) {
        minted.add(id); });
      sanitisedStringList(s && s.testedOnIds).forEach(function (id) {
        tested.add(id); });
      var mh = strategyMintedHashSets(s, state);
      mh.content.forEach(function (h) { mintedContent.add(h); });
      mh.claim.forEach(function (h) { mintedClaim.add(h); });
      sanitisedHashList(s && s.testedContentHashes).forEach(function (h) {
        testedContent.add(h); });
      sanitisedHashList(s && s.testedClaimHashes).forEach(function (h) {
        testedClaim.add(h); });
    });
    var mintedHashes = { content: mintedContent, claim: mintedClaim };
    var fresh = [], excludedMinting = 0, excludedTested = 0;
    (cases || []).forEach(function (c) { var id = String(c && c.id);
      if (minted.has(id) ||
          caseMatchesHashes(c, mintedHashes.content, mintedHashes.claim))
        excludedMinting++;
      else if (tested.has(id) ||
          caseMatchesHashes(c, testedContent, testedClaim))
        excludedTested++;
      else fresh.push(c); });
    var deduped = dedupeCases(fresh);
    return { fresh: deduped.cases, excludedMinting: excludedMinting,
      excludedTested: excludedTested,
      excludedDuplicates: deduped.excludedDuplicates };
  }
  function measureArms(suppliedCases, state) {
    var supplied = suppliedCases || [];
    /* Training leakage (Mission006 challenger): when state is
       supplied, cases whose CONTENT trained the lessons/strategies
       in that state are not holdout and are excluded before
       scoring — by content/claim hash from retained outcome events
       and strategy minting sets, not by id alone, so renaming a
       training case, re-punctuating/suffixing its claim, or
       tweaking its context metadata does not launder it into
       holdout. Id is kept only as an identity-collision guard.
       Without state there is no training set to leak from, so
       nothing is excluded on that ground. Content duplicates
       never count twice. */
    var trainingIds = new Set(), excludedTraining = 0;
    var trainingContent = new Set(), trainingClaim = new Set();
    if (state) {
      (state.events || []).forEach(function (e) {
        if (e.kind !== "outcome") return;
        trainingIds.add(String(e.id));
        if (validHash(e.contentHash)) trainingContent.add(e.contentHash);
        if (validHash(e.claimHash)) trainingClaim.add(e.claimHash);
      });
      (state.strategies || []).forEach(function (s) {
        (stringIds(s.mintedFromIds) || []).forEach(function (id) {
          trainingIds.add(id); });
        var mintedHashes = strategyMintedHashSets(s, state);
        mintedHashes.content.forEach(function (h) { trainingContent.add(h); });
        mintedHashes.claim.forEach(function (h) { trainingClaim.add(h); });
      });
    }
    var eligible = supplied.filter(function (c) {
      if (state && (trainingIds.has(String(c && c.id)) ||
          caseMatchesHashes(c, trainingContent, trainingClaim))) {
        excludedTraining++; return false; }
      return true;
    });
    var deduped = dedupeCases(eligible), cases = deduped.cases;
    var lessons = deriveLessons(state ? state.events : []);
    var retrievedSets = cases.map(function (c) {
      return retrieveLessons(structuralSignature(c.context), lessons); });
    var arms = { fixed: 0, sham: 0, aci: 0 };
    cases.forEach(function (c) {
      if (fixedPolicy(c.context) === c.neededAction) arms.fixed++;
      if (plan(c.context, state).action === c.neededAction) arms.aci++;
    });
    arms.sham = shamBestHits(cases, function (c, donorIdx) {
      return planWithRetrieved(c.context, retrievedSets[donorIdx], [])
        .action === c.neededAction; });
    var n = cases.length;
    return { n: n, suppliedCases: supplied.length,
      excludedTrainingCases: excludedTraining,
      excludedDuplicateCases: deduped.excludedDuplicates,
      caseIds: cases.map(function (c) { return String(c.id); }),
      fixed: arms.fixed, sham: arms.sham, aci: arms.aci,
      fixedAccuracy: n ? arms.fixed / n : null, shamAccuracy: n ? arms.sham / n : null,
      aciAccuracy: n ? arms.aci / n : null,
      shamSeeds: SHAM_SEEDS.slice(),
      shamMethod: "deterministic case-id-hash derangement, best of sealed seeds; order-invariant",
      labelled: "labelled cases supplied by owner/evaluator; not real-world accuracy until prospectively labelled" };
  }
  /* Deterministic holdout split by case id hash (never by outcome). */
  function splitCases(cases) { var train = [], holdout = [];
    cases.forEach(function (c) {
      (parseInt(hash(String(c.id)), 16) % 2 === 0 ? train : holdout).push(c); });
    return { train: train, holdout: holdout }; }
  /* Test ONE strategy on held-out cases: with-strategy vs fixed vs
     sham (strategy applied to a deranged feature match). Only FRESH
     cases count: minting cases and cases already used to test this
     strategy are excluded before any arm is scored, so neither a
     pre-existing candidate developed from all retained data nor a
     rejected strategy retesting on an overlapping holdout can leak. */
  function evaluateStrategy(strategy, holdoutCases, state, opts) {
    var supplied = holdoutCases || [];
    var splitFresh = freshHoldoutCases(strategy, supplied, state);
    /* Invalid/missing labels never count toward the minimum n:
       padding a holdout with unlabelled cases all arms miss must
       not manufacture a verified improvement. */
    var cases = splitFresh.fresh.filter(function (c) {
      return ACTIONS.includes(c.neededAction); });
    var excludedInvalidLabels = splitFresh.fresh.length - cases.length;
    var n = cases.length, fixed = 0, sham = 0, withS = 0;
    var candidatesTested = Math.max(1, (opts && opts.candidatesTested) || 1);
    /* Prior attempts are the hypothesis's, folded across duplicate
       records in state, with the status/tested-set floor applied:
       an edited-down or duplicate record cannot restart the margin. */
    var priorAttempts = hypothesisGroup(strategy, state).reduce(
      function (max, s) {
        return Math.max(max, validAttempts(s && s.attempts) || 0,
          impliedAttempts(s));
      }, 0);
    /* Multiplicity control: each doubling of candidates tested on the
       same holdout raises the required margin by one case, and each
       prior test attempt of this strategy raises it by one more, so
       repeated fresh retests cannot pass by luck alone. */
    var requiredMargin = SPEC.testMinMarginCases +
      Math.floor(Math.log2(candidatesTested)) + priorAttempts;
    var sigs = cases.map(function (c) { return structuralSignature(c.context); });
    cases.forEach(function (c, i) {
      /* Arms are fixed vs sham vs fixed+strategy: the strategy must
         earn its place over the fixed policy, not over lessons that
         may already cover the same structure. */
      var base = fixedPolicy(c.context);
      if (base === c.neededAction) fixed++;
      var matches = strategy.matchFeatures.every(function (f) { return sigs[i].includes(f); });
      if ((matches ? escalate(base, strategy.action) : base) === c.neededAction) withS++;
    });
    sham = shamBestHits(cases, function (c, donorIdx) {
      var base = fixedPolicy(c.context), other = sigs[donorIdx] || [];
      var shamMatches = strategy.matchFeatures.every(function (f) {
        return other.includes(f); });
      return (shamMatches ? escalate(base, strategy.action) : base) ===
        c.neededAction; });
    var verdict = !strategy.matchFeatures.every(strategyFeatureAllowed)
        ? "ineligible-feature"
      : n < SPEC.testMinCases ? "insufficient-held-out-cases"
      : (withS >= fixed + requiredMargin && withS >= sham + requiredMargin)
        ? "verified-improvement" : "not-verified";
    return { n: n, suppliedCases: supplied.length,
      excludedMintingCases: splitFresh.excludedMinting,
      excludedTestedCases: splitFresh.excludedTested,
      excludedDuplicateCases: splitFresh.excludedDuplicates,
      excludedInvalidLabelCases: excludedInvalidLabels,
      freshCaseIds: cases.map(function (c) { return String(c.id); }),
      freshContentHashes: cases.map(caseContentHash),
      freshClaimHashes: uniq(cases.flatMap(caseClaimHashes)),
      fixed: fixed, sham: sham, withStrategy: withS, verdict: verdict,
      requiredMargin: requiredMargin, candidatesTested: candidatesTested,
      priorAttempts: priorAttempts, shamSeeds: SHAM_SEEDS.slice(),
      shamMethod: "deterministic case-id-hash derangement, best of sealed seeds; order-invariant",
      rule: "apply only if fresh distinct-content n>=" + SPEC.testMinCases +
        " (minting/tested/duplicate content excluded by content hash, not id) and beats fixed and sham by >=" +
        requiredMargin + " case(s) (base " + SPEC.testMinMarginCases +
        " + multiplicity for " + candidatesTested + " candidate(s) + " +
        priorAttempts + " prior attempt(s))" };
  }
  /* Test/apply a candidate, or RETEST a rejected strategy — rejected
     is no longer permanent, but a retest consumes only genuinely
     fresh holdout cases (evaluateStrategy excludes minting/tested
     content by hash) and faces a margin raised by its prior attempts. An
     insufficient fresh holdout consumes nothing and changes no
     status, so fresh cases can accumulate. Harmful-reverted and
     ineligible-feature strategies never retest. */
  function testAndApply(store, strategyId, holdoutCases, opts) {
    var state = store.state;
    if (state.quarantined)
      throw new Error("ACI state quarantined: strategies cannot be tested/applied until owner unquarantines");
    var s = state.strategies.find(function (x) { return x.id === strategyId; });
    if (!s) throw new Error("unknown strategy " + strategyId);
    var eligible = s.matchFeatures.every(strategyFeatureAllowed);
    if (s.status === "rejected" && !eligible)
      throw new Error("strategy rejected for ineligible feature; never retestable: " + strategyId);
    if (s.status !== "candidate" && s.status !== "rejected")
      throw new Error("strategy not candidate or rejected-retestable: " + s.status);
    /* Stamp legacy minting sets + derive minting hashes from
       retained events before testing, so a direct testAndApply
       cannot bypass the content-hash exclusion runCycle applies. */
    stampLegacyStrategies(state);
    /* Fold duplicate-hypothesis accounting into this record before
       testing, so the attempts increment below builds on the
       hypothesis's true prior attempts (not this copy's), and the
       consumed sets are written back to every copy afterwards. */
    var group = hypothesisGroup(s, state);
    /* A duplicate record cannot resurrect a hypothesis another
       record already settled: reverted never retests, and an
       already-applied hypothesis needs no second application. */
    if (group.some(function (x) { return x !== s && x.status === "reverted"; }))
      throw new Error("strategy hypothesis reverted; never retestable: " + strategyId);
    if (group.some(function (x) { return x !== s && x.status === "applied"; }))
      throw new Error("strategy hypothesis already applied: " + strategyId);
    group.forEach(function (x) {
      s.attempts = Math.max(validAttempts(s.attempts) || 0,
        validAttempts(x.attempts) || 0, impliedAttempts(x));
      s.testedOnIds = uniq(sanitisedStringList(s.testedOnIds)
        .concat(sanitisedStringList(x.testedOnIds)));
      s.testedContentHashes = uniq(sanitisedHashList(s.testedContentHashes)
        .concat(sanitisedHashList(x.testedContentHashes)));
      s.testedClaimHashes = uniq(sanitisedHashList(s.testedClaimHashes)
        .concat(sanitisedHashList(x.testedClaimHashes)));
      s.mintedFromIds = uniq(sanitisedStringList(s.mintedFromIds)
        .concat(sanitisedStringList(x.mintedFromIds)));
      s.mintedFromContentHashes = uniq(
        sanitisedHashList(s.mintedFromContentHashes)
          .concat(sanitisedHashList(x.mintedFromContentHashes)));
      s.mintedFromClaimHashes = uniq(
        sanitisedHashList(s.mintedFromClaimHashes)
          .concat(sanitisedHashList(x.mintedFromClaimHashes)));
    });
    var wasRejected = s.status === "rejected" ||
      group.some(function (x) { return x.status === "rejected" ||
        x.status === "reverted"; });
    var result = evaluateStrategy(s, holdoutCases, state, opts);
    result.retest = wasRejected;
    s.test = result;
    if (result.verdict === "verified-improvement" ||
        result.verdict === "not-verified") {
      /* Consume exactly the fresh cases this verdict rested on. */
      s.testedOnIds = uniq(s.testedOnIds.concat(result.freshCaseIds));
      s.testedContentHashes = uniq(s.testedContentHashes.concat(result.freshContentHashes));
      s.testedClaimHashes = uniq(s.testedClaimHashes.concat(result.freshClaimHashes || []));
      s.attempts += 1;
      /* Write the consumed accounting back to every duplicate record
         so an export of any copy carries the full multiplicity. */
      group.forEach(function (x) { if (x === s) return;
        x.attempts = Math.max(validAttempts(x.attempts) || 0, s.attempts);
        x.testedOnIds = uniq(sanitisedStringList(x.testedOnIds)
          .concat(s.testedOnIds));
        x.testedContentHashes = uniq(sanitisedHashList(x.testedContentHashes)
          .concat(s.testedContentHashes));
        x.testedClaimHashes = uniq(sanitisedHashList(x.testedClaimHashes)
          .concat(s.testedClaimHashes));
      });
    }
    if (result.verdict === "verified-improvement") { s.status = "applied";
      store.audit("strategy-applied", s.id + (wasRejected ? " retest" : "") +
        " fresh-holdout " + result.withStrategy + "/" + result.n +
        " fixed " + result.fixed + " sham " + result.sham +
        " excluded-minting " + result.excludedMintingCases +
        " excluded-tested " + result.excludedTestedCases);
    } else if (result.verdict === "not-verified") { s.status = "rejected";
      store.audit("strategy-rejected", s.id + (wasRejected ? " retest" : "") +
        " fresh-holdout " + result.withStrategy + "/" + result.n +
        " fixed " + result.fixed + " sham " + result.sham +
        " excluded-minting " + result.excludedMintingCases +
        " excluded-tested " + result.excludedTestedCases);
    } else if (result.verdict === "ineligible-feature") { s.status = "rejected";
      store.audit("strategy-rejected", s.id + " ineligible-feature");
    } else store.audit(wasRejected ? "strategy-retest-deferred" : "strategy-untested",
      s.id + " fresh-n=" + result.n + " supplied=" + result.suppliedCases +
      " excluded-minting " + result.excludedMintingCases +
      " excluded-tested " + result.excludedTestedCases);
    store.persist();
    return { strategy: s, test: result };
  }

  /* ---- Harmful reversal ---- */
  function monitorHarm(state, auditFn) {
    var reverted = [];
    (state.strategies || []).forEach(function (s) {
      if (s.status !== "applied") return;
      var helpful = 0, harmful = 0, neutral = 0;
      state.events.filter(function (e) { return e.kind === "outcome" &&
          (e.appliedStrategyIds || []).includes(s.id) &&
          /* Outcome-derived neutral cases carry no neededAction
             (wrong despite abstaining; score 50) but still count in
             the neutral denominator. */
          (e.neededAction || e.neededActionSource === "outcome-derived"); })
        .forEach(function (e) {
          var credit = outcomeCredit(e);
          if (credit === "helpful") helpful++;
          else if (credit === "harmful") harmful++;
          else neutral++;
        });
      s.helpful = helpful; s.harmful = harmful; s.neutral = neutral;
      if (harmful >= SPEC.harmfulRevertMin && harmful > helpful) {
        s.status = "reverted"; reverted.push(s.id);
        if (auditFn) auditFn("strategy-reverted-harmful",
          s.id + " harmful " + harmful + " helpful " + helpful +
          " neutral " + neutral);
      }
    });
    return reverted;
  }
  /* Support re-evaluation on retract/flip (Mission006 challenger):
     an applied strategy whose minting weakness no longer meets the
     SAME criteria that minted it (identifyWeaknesses: >=
     weaknessMinResolved matching scored minting outcomes, error
     rate >= weaknessMinErrorRate, and > complement +
     weaknessMarginOverBase when a complement exists) reverts
     instead of escalating forever on retracted/corrected labels.
     Only strategies the changed outcome actually fed (minting,
     tested, or credited ids) are re-evaluated, and only when a
     minting set was recorded: externally/manual strategies with no
     recorded minting support are governed by monitorHarm, not by
     absence of retained minting cases. Partial retraction that
     leaves support intact keeps the strategy applied. */
  function reevaluateAppliedStrategies(state, auditFn, change) {
    var reverted = [], ch = change || {};
    var credited = new Set([].concat(ch.priorAppliedStrategyIds || [],
      ch.appliedStrategyIds || []));
    (state.strategies || []).forEach(function (s) {
      if (s.status !== "applied") return;
      var mintedIds = stringIds(s.mintedFromIds) || [];
      if (!mintedIds.length) return;
      var fed = mintedIds.includes(ch.changedId) ||
        (stringIds(s.testedOnIds) || []).includes(ch.changedId) ||
        credited.has(s.id);
      if (!fed) return;
      var minted = new Set(mintedIds);
      var matching = 0, matchingErrors = 0, complement = 0, complementErrors = 0;
      (state.events || []).forEach(function (e) {
        if (e.kind !== "outcome" || !minted.has(e.id) ||
            !Number.isInteger(e.score)) return;
        var wrong = isWrongGrade(e.score, e.held);
        if (s.matchFeatures.every(function (f) {
              return (e.signature || []).includes(f); })) {
          matching++; if (wrong) matchingErrors++;
        } else { complement++; if (wrong) complementErrors++; }
      });
      var errorRate = matching ? matchingErrors / matching : 0;
      var complementRate = complement ? complementErrors / complement : null;
      var supported = matching >= SPEC.weaknessMinResolved &&
        errorRate >= SPEC.weaknessMinErrorRate &&
        (complementRate === null ||
         errorRate > complementRate + SPEC.weaknessMarginOverBase);
      s.support = { matchingResolved: matching, matchingErrors: matchingErrors,
        errorRate: Math.round(errorRate * 1000) / 1000,
        complementResolved: complement,
        complementErrorRate: complementRate === null ? null
          : Math.round(complementRate * 1000) / 1000,
        supported: supported, checkedOn: ch.reason || "reevaluate",
        changedId: ch.changedId || null };
      if (!supported) {
        s.status = "reverted"; reverted.push(s.id);
        if (auditFn) auditFn("strategy-reverted-support-gone",
          s.id + " " + (ch.reason || "reevaluate") + " changed=" +
          ch.changedId + " matching " + matchingErrors + "/" + matching +
          " complement " + complementErrors + "/" + complement);
      }
    });
    return reverted;
  }
  function revertStrategy(store, strategyId, reason) {
    var s = store.state.strategies.find(function (x) { return x.id === strategyId; });
    if (!s) throw new Error("unknown strategy " + strategyId);
    s.status = "reverted";
    store.audit("strategy-reverted", strategyId + " " + (reason || "owner"));
    store.persist(); return s;
  }

  /* ---- Full compounding cycle ----
     labelledCases optional; when >=2*testMinCases, strategies are
     developed from the train half only and tested on the holdout half
     (independent of development data). Otherwise candidates are
     developed from all retained data and remain unapplied — ACI never
     applies an untested improvement. */
  function runCycle(store, labelledCases) {
    var state = store.state;
    if (state.quarantined)
      return { quarantined: true, developed: [], tests: [], deferred: [],
        reason: "quarantined: fixed policy only, no strategy testing/applying" };
    var cases = labelledCases || labelledCasesFromState(state);
    var split = splitCases(cases), developed, tests = [], deferred = [];
    /* Legacy strategies with no recorded minting set: stamp
       conservatively from retained outcomes before any test. */
    stampLegacyStrategies(state);
    if (split.holdout.length >= SPEC.testMinCases && split.train.length >= 1) {
      var trainIds = new Set(split.train.map(function (c) { return c.id; }));
      developed = developStrategies(state, trainIds);
      /* Test every pre-existing candidate too, not only ones minted
         this cycle, AND retest rejected strategies — but only when
         genuinely fresh holdout cases (not minting, not previously
         tested) reach the minimum. Otherwise defer without consuming
         the fresh cases, so they can accumulate. */
      var testable = state.strategies.filter(function (s) {
        return s.status === "candidate" ||
          (s.status === "rejected" &&
           s.matchFeatures.every(strategyFeatureAllowed)); });
      var toTest = [];
      testable.forEach(function (s) {
        var fresh = freshHoldoutCases(s, split.holdout, state);
        if (fresh.fresh.length >= SPEC.testMinCases) toTest.push(s);
        else deferred.push({ id: s.id, status: s.status,
          freshHoldoutCases: fresh.fresh.length,
          excludedMintingCases: fresh.excludedMinting,
          excludedTestedCases: fresh.excludedTested,
          reason: "insufficient fresh holdout; minting/tested content excluded by hash, fresh cases not consumed" });
      });
      toTest.forEach(function (s) {
        tests.push(testAndApply(store, s.id, split.holdout,
          { candidatesTested: toTest.length })); });
    } else {
      developed = developStrategies(state, null);
    }
    var reverted = monitorHarm(state, store.audit);
    store.audit("cycle", "candidates " + developed.candidates.length +
      " tests " + tests.length + " reverted " + reverted.length);
    store.persist();
    return { weaknesses: developed.weaknesses, candidates: developed.candidates,
      tests: tests.map(function (t) { return { id: t.strategy.id,
        status: t.strategy.status, test: t.test }; }),
      deferred: deferred, reverted: reverted, summary: summarise(state) };
  }
  function labelledCasesFromState(state) {
    return state.events.filter(function (e) { return e.kind === "outcome" && e.neededAction; })
      .map(function (e) { return { id: e.id, neededAction: e.neededAction,
        /* Carry the retained content identity: the rebuilt context
           is structural only, so without these hashes a minting
           case rebuilt this way would not match its own minting
           content hash. */
        contentHash: validHash(e.contentHash) ? e.contentHash : null,
        claimHash: validHash(e.claimHash) ? e.claimHash : null,
        context: contextFromSignature(e.signature) }; });
  }
  /* Rebuild a minimal context from a retained signature (features only;
     used so retained labelled cases can be re-planned structurally). */
  function contextFromSignature(sig) {
    var c = { flags: [], evidenceStances: [] };
    sig.forEach(function (f) {
      if (f.startsWith("tier:")) c.sourceTier = f.slice(5);
      else if (f.startsWith("subject:")) c.subject = f.slice(8);
      else if (f.startsWith("extraordinariness:")) c.extraordinary = f.slice(18);
      else if (f.startsWith("modality:")) c.modality = f.slice(9);
      else if (f.startsWith("flag:")) c.flags.push(f.slice(5));
      else if (f === "corr:0") c.corroboration = 0;
      else if (f === "corr:1") c.corroboration = 1;
      else if (f === "corr:2+") c.corroboration = 2;
      else if (f === "structure:corroboration-collapse" || f === "structure:single-origin-relay")
        { c.rawSources = 3; c.independentSources = 1; }
      else if (f === "structure:independently-confirmed")
        { c.rawSources = 2; c.independentSources = 2; }
      else if (f === "structure:contested") c.contested = true;
      else if (f === "structure:stance-unknown") c.evidenceStances.push("unknown");
      else if (f === "structure:undefined-denominator") c.denominatorDefined = false;
      else if (f === "counter:present") c.counterSourceStatus = "present";
      else if (f === "counter:attempted-absent") c.counterSourceStatus = "absent-acknowledged";
      else if (f === "counter:absent-unrecorded") c.counterSourceStatus = "absent-unrecorded";
      else if (f === "form:quantified") c.claim = (c.claim || "") + " 42%";
      else if (f === "form:future") c.claim = (c.claim || "") + " will";
      else if (f === "form:attributed") c.claim = (c.claim || "") + " says";
      else if (f === "form:negation") c.claim = (c.claim || "") + " not";
      else if (f === "form:dated") c.flags.push("dated");
      else if (f === "form:falsifiable") c.flags.push("falsifiable");
    });
    return c;
  }

  function summarise(state) {
    var events = state ? state.events : [];
    var inv = events.filter(function (e) { return e.kind === "investigation"; }).length;
    var out = events.filter(function (e) { return e.kind === "outcome"; }).length;
    var byStatus = {};
    (state ? state.strategies : []).forEach(function (s) {
      byStatus[s.status] = (byStatus[s.status] || 0) + 1; });
    var allLessons = deriveLessons(events);
    return { version: SPEC.version, investigations: inv, outcomes: out,
      labelledOutcomes: events.filter(function (e) {
        return e.kind === "outcome" && e.neededAction; }).length,
      lessons: allLessons.filter(function (L) { return L.verified; }).length,
      lessonCandidates: allLessons.filter(function (L) { return !L.verified; }).length,
      strategies: byStatus, quarantined: !!(state && state.quarantined),
      auditEntries: state ? state.audit.length : 0,
      weaknesses: identifyWeaknesses(state).weaknesses,
      note: "Denominators shown. Lessons are support-verified only " +
        "(>=3 errors, >=50% net after correct-outcome dilution; not " +
        "held-out verified); applied strategies only those verified on " +
        "fresh held-out labelled cases (minting/tested content excluded by hash, not id; " +
        "rejected strategies retest only on fresh cases) vs fixed and " +
        "an order-invariant case-id-hash sham (sealed seeds " +
        SHAM_SEEDS.join("/") + "); neededAction labels are " +
        "outcome-derived counterfactual proxies unless supplied " +
        "(correct + escalated = helpful, wrong = harmful only if a " +
        "stronger action existed, score 50 = no label); where a surface " +
        "does not record counter-source attempts, evidence stances, or " +
        "raw-vs-independent sources, those fields are disclosed " +
        "constants (absent-unrecorded / unknown / raw = independent), " +
        "not fabricated evidence; Brier remains governed separately " +
        "(N=0 until eligible resolutions)." };
  }
  function exportState(state) {
    var body = JSON.stringify({ version: SPEC.version, events: state.events,
      strategies: state.strategies });
    return JSON.stringify({ kind: "apexvoidx-aci", version: SPEC.version,
      events: state.events, strategies: state.strategies, hash: hash(body) });
  }
  function importState(text) {
    var d = JSON.parse(text);
    if (!d || d.kind !== "apexvoidx-aci" || !Array.isArray(d.events))
      throw new Error("not an ACI export");
    var body = JSON.stringify({ version: SPEC.version, events: d.events,
      strategies: d.strategies || [] });
    if (hash(body) !== d.hash) throw new Error("ACI export hash mismatch");
    /* Fail-closed import: fabricated labelled/applied state is rejected.
       Events keep only kind/id/signature/held plus sanitised content
       hashes (hashes can only exclude cases from holdout, never
       privilege anything, so retaining them is fail-closed); score,
       signals, neededAction and applied-strategy credit are stripped,
       strategies demote to candidate (ineligible features reject),
       and the whole import arrives quarantined until the owner
       unquarantines.
       Multiplicity accounting is NOT stripped (A18): attempts and the
       tested ids/content/claim hashes are monotone-restrictive (they
       only raise the required margin and shrink the fresh holdout),
       so retaining them is fail-closed, while resetting them would
       let an export/import cycle retest the same hypothesis on the
       same consumed cases at the base margin and manufacture a
       verified-improvement. Imported accounting is sanitised entry
       by entry, floored (an imported hypothesis is unaudited
       provenance and may have been tested off-record, so it carries
       at least one prior attempt; applied/rejected/reverted or a
       non-empty tested set imply at least one regardless of an
       edited counter), and duplicate records of one hypothesis
       (same id, or same matchFeatures + action under a renamed id)
       are merged into one record with summed attempts, unioned
       minting/tested sets and the most restrictive status, so
       duplicate experiments cannot each spend the same holdout.
       Limit, disclosed: the export hash is an unkeyed integrity
       check, so a deliberately edited-and-rehashed export is
       indistinguishable from a genuine one; the floor above bounds
       what such an edit can reclaim (never the base margin, never
       applied status), it does not authenticate provenance. */
    var detail = "imported state de-privileged and quarantined";
    var importedOutcomes = d.events.filter(function (e) {
      return e && e.kind === "outcome" && typeof e.id === "string"; });
    var statusRank = { candidate: 0, rejected: 1, reverted: 2 };
    var mergedStrategies = [];
    (d.strategies || []).filter(validStrategy).forEach(function (s) {
      /* Imported minting claims are not trusted as complete: every
         imported outcome is treated as a possible minting case
         (ids and content/claim hashes alike), unioned with the
         recorded minting set, so only genuinely new content can
         test an imported strategy. */
      var status = !s.matchFeatures.every(strategyFeatureAllowed)
          ? "rejected"
        : s.status === "applied" ? "candidate" : s.status;
      var record = Object.assign({}, s, { test: null, helpful: 0,
        harmful: 0, neutral: 0,
        attempts: Math.max(validAttempts(s.attempts) || 0,
          impliedAttempts(s)),
        testedOnIds: sanitisedStringList(s.testedOnIds),
        testedContentHashes: sanitisedHashList(s.testedContentHashes),
        testedClaimHashes: sanitisedHashList(s.testedClaimHashes),
        mintedFromIds: uniq(importedOutcomes.map(function (e) { return e.id; })
          .concat(sanitisedStringList(s.mintedFromIds))),
        mintedFromContentHashes: uniq(importedOutcomes
          .map(function (e) { return e.contentHash; }).filter(validHash)
          .concat(sanitisedHashList(s.mintedFromContentHashes))),
        mintedFromClaimHashes: uniq(importedOutcomes
          .map(function (e) { return e.claimHash; }).filter(validHash)
          .concat(sanitisedHashList(s.mintedFromClaimHashes))),
        status: status });
      var existing = mergedStrategies.find(function (x) {
        return x.id === record.id ||
          hypothesisKey(x) === hypothesisKey(record); });
      if (!existing) { mergedStrategies.push(record); return; }
      /* Duplicate experiment record: fold it into the first record.
         Attempts sum (each copy may have spent its own tests),
         sets union, most restrictive status wins. */
      existing.attempts += record.attempts;
      ["testedOnIds", "mintedFromIds"].forEach(function (k) {
        existing[k] = uniq(existing[k].concat(record[k])); });
      ["testedContentHashes", "testedClaimHashes",
       "mintedFromContentHashes", "mintedFromClaimHashes"]
        .forEach(function (k) {
          existing[k] = uniq(existing[k].concat(record[k])); });
      if (statusRank[record.status] > statusRank[existing.status])
        existing.status = record.status;
    });
    mergedStrategies.forEach(function (s) {
      /* Unaudited-provenance floor, applied once per merged
         hypothesis so honest re-import cycles are stable (the
         floored value is what the next export carries). */
      s.attempts = Math.max(s.attempts, 1);
    });
    return { version: SPEC.version,
      events: d.events.filter(validEvent).map(function (e) {
        return e.kind === "outcome"
          ? { kind: "outcome", id: e.id, signature: e.signature.slice(),
              contextHash: validHash(e.contextHash) ? e.contextHash : null,
              claimHash: validHash(e.claimHash) ? e.claimHash : null,
              contentHash: validHash(e.contentHash) ? e.contentHash : null,
              held: e.held === true, score: null, signals: [],
              neededAction: null, neededActionSource: null,
              baselineAction: null, actionTaken: null,
              appliedStrategyIds: [], at: e.at || null }
          : { kind: "investigation", id: e.id, signature: e.signature.slice(),
              contextHash: validHash(e.contextHash) ? e.contextHash : null,
              claimHash: validHash(e.claimHash) ? e.claimHash : null,
              action: null, baselineAction: null, score: null,
              appliedStrategyIds: [], at: e.at || null }; }),
      strategies: mergedStrategies,
      audit: [{ at: null, action: "quarantine", detail: detail, prev: "0",
        hash: hash(JSON.stringify(["quarantine", detail, 0, "0"])) }],
      quarantined: true };
  }

  var api = { SPEC: SPEC, ACI_KEY: ACI_KEY, ACTIONS: ACTIONS,
    structuralSignature: structuralSignature, fixedPolicy: fixedPolicy,
    createStore: createStore, deriveLessons: deriveLessons,
    retrieveLessons: retrieveLessons, plan: plan,
    identifyWeaknesses: identifyWeaknesses, developStrategies: developStrategies,
    measureArms: measureArms, splitCases: splitCases,
    evaluateStrategy: evaluateStrategy, testAndApply: testAndApply,
    monitorHarm: monitorHarm, revertStrategy: revertStrategy,
    reevaluateAppliedStrategies: reevaluateAppliedStrategies,
    dedupeCases: dedupeCases, caseContentHash: caseContentHash,
    caseContextHash: caseContextHash, caseClaimHash: caseClaimHash,
    normClaimText: normClaimText,
    deriveNeededAction: deriveNeededAction, outcomeCredit: outcomeCredit,
    SHAM_SEEDS: SHAM_SEEDS, shamDonorIndices: shamDonorIndices,
    freshHoldoutCases: freshHoldoutCases,
    strategyFeatureAllowed: strategyFeatureAllowed,
    runCycle: runCycle, summarise: summarise,
    exportState: exportState, importState: importState, verifyAudit: verifyAudit };
  if (typeof window !== "undefined") window.ApexACI = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
