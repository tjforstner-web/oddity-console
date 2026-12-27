"use strict";
/* Shared claim identity: deterministic linkage ID from normalized
   claim text so signals, predictions, unknowns and assessments can
   reference the same claim across siloed stores. Linkage only —
   hash is cyrb53 (not cryptography, not proof of truth/identity).
   Same normalized text => same ID; different wording => different
   ID (paraphrase matching is NOT claimed). */
(function (root) {
  function normalizeClaimText(t) {
    return String(t == null ? "" : t).toLowerCase()
      .replace(/≤/g, " <= ").replace(/≥/g, " >= ")
      .replace(/[−–—]/g, "-").replace(/\+/g, " + ")
      .replace(/(\d)\.(\d)/g, "$1$2").replace(/[^\p{L}\p{N}<>%=+-]+/gu, " ")
      .trim().replace(/\s+/g, " ");
  }
  function safeClaimId(text) {
    try { return claimIdFor(text); } catch (e) { return null; }
  }
  function hash(s) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }
  function claimIdFor(text) {
    var n = normalizeClaimText(text);
    if (n.length < 8) throw new Error("claim text too short for a shared claim ID");
    return "claim-" + hash(n);
  }
  function withClaimId(record, text) {
    if (!record || typeof record !== "object") throw new Error("record object required");
    var copy = Object.assign({}, record);
    copy.claimId = claimIdFor(text != null ? text
      : (record.proposition || record.topic || record.claim || record.observation || ""));
    return copy;
  }
  var api = { VERSION: "claim-id-v1-2026-12-27", normalizeClaimText: normalizeClaimText,
    claimIdFor: claimIdFor, safeClaimId: safeClaimId, withClaimId: withClaimId };
  root.ApexClaimId = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
