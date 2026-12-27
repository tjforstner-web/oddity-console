"use strict";
/* Shared claim identity: deterministic linkage ID from normalized
   claim text so signals, predictions, unknowns and assessments can
   reference the same claim across siloed stores. Linkage only —
   hash is cyrb53 (not cryptography, not proof of truth/identity).
   Same normalized text => same ID; different wording => different
   ID (paraphrase matching is NOT claimed).

   Normalization v2 (Milestone A13, 2026-12-27): v1 deleted the
   decimal point between digits, so "5.5%" and "55%" shared an ID,
   and likewise collapsed other meaning-bearing symbols: "!=" and
   "≠" onto "=" / nothing, "$5" onto "€5" onto "5", "2×3" onto
   "2÷3", "1:2" onto "1/2", "~5"/"≈5" onto "5", an em dash onto a
   minus sign, and "a_b" onto "a b". v2 preserves those distinctions
   (decimal point, ratio/fraction slash, colon, operators, currency,
   approximation, underscore) while still folding case, sentence
   punctuation, spacing around operators/%/currency, thousands
   commas ("1,000" = "1000"), leading decimals (".5" = "0.5"),
   "≤" = "<=", "×" = "*", "÷" = "/", en-dash ranges = hyphen ranges.
   The v2 hash input is version-tagged: without that, the v2 ID of
   "55%" would equal the v1 ID of "5.5%" (identical normalized text
   reaching the same hash), so a new 55% history would append into
   a legacy 5.5% container. Tagging makes the eras disjoint in ID
   space; consequently every pre-A13 ID is a legacy ID, including
   plain claims whose normalized text did not change.

   Migration honesty: IDs minted under v1 for claims containing the
   symbols above will NOT recompute to the v2 ID. They are never
   silently rewritten (stored records hash-bind their claimId, so
   rewriting would falsify history). legacyClaimIdFor() reproduces
   the v1 ID exactly and classifyClaimId() reports "current",
   "legacy-v1" or "mismatch" so stores can accept-and-disclose a
   legacy ID in existing records while refusing it for new writes.
   A legacy ID carries the v1 collision risk: distinct claims may
   already share it, and that cannot be undone retroactively.
   Grandfathering is era-bound by A13_CUTOFF_AT: a legacy ID (or a
   pair distinct only under pre-v2 duplicate rules) is honoured
   only in records dated before the cutoff; records dated at/after
   it must satisfy the v2 rules, so a post-cutoff record cannot
   borrow legacy treatment by carrying a legacy ID. */
(function (root) {
  var A13_CUTOFF_AT = "2026-12-27T00:00:00.000Z";
  /* v1 normalization, preserved byte-for-byte for legacy ID
     recognition only. Do not use for new IDs. */
  function legacyNormalizeClaimText(t) {
    return String(t == null ? "" : t).toLowerCase()
      .replace(/≤/g, " <= ").replace(/≥/g, " >= ")
      .replace(/[−–—]/g, "-").replace(/\+/g, " + ")
      .replace(/(\d)\.(\d)/g, "$1$2").replace(/[^\p{L}\p{N}<>%=+-]+/gu, " ")
      .trim().replace(/\s+/g, " ");
  }
  var SUPER = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4",
    "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-" };
  var SUB = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4",
    "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9", "₋": "-" };
  function normalizeClaimText(t) {
    var s = String(t == null ? "" : t)
      /* Superscript/subscript digits keep their position meaning
         ("x²" != "x2") instead of NFKC flattening them. */
      .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, function (m) {
        return "^" + m.split("").map(function (c) { return SUPER[c]; }).join(""); })
      .replace(/[₀₁₂₃₄₅₆₇₈₉₋]+/g, function (m) {
        return "_" + m.split("").map(function (c) { return SUB[c]; }).join(""); })
      .normalize("NFKC").toLowerCase()
      /* Arabic-Indic / Eastern Arabic digits and the Arabic decimal
         (٫), thousands (٬) and percent (٪) signs are the same
         numbers as their ASCII spellings: "٥٫٥٪" = "5.5%", and
         never "٥٥" = "55". */
      .replace(/[٠-٩]/g, function (c) {
        return String(c.charCodeAt(0) - 0x660); })
      .replace(/[۰-۹]/g, function (c) {
        return String(c.charCodeAt(0) - 0x6f0); })
      .replace(/٪\s*(\d[\d٫٬]*\d|\d)/g, "$1%").replace(/٪/g, "%")
      .replace(/٫/g, ".").replace(/٬/g, ",")
      .replace(/⁄/g, "/")
      .replace(/[≤≦]/g, " <= ").replace(/[≥≧]/g, " >= ")
      .replace(/[≠≢]/g, " != ").replace(/[≈≃∼∽]/g, " ~ ")
      /* Plus-minus / minus-plus are meaning-bearing operators, not
         decoration: "±5" is neither "5" nor "+5". */
      .replace(/±/g, " ± ").replace(/∓/g, " ∓ ")
      .replace(/−/g, "-").replace(/×/g, " * ").replace(/÷/g, " / ")
      /* En dash is hyphen-like in every position (range "5–10",
         compound "well–known", minus "–5" / "– 5"); an em dash is
         sentence punctuation, never a minus sign. */
      .replace(/–/g, "-").replace(/—/g, " ")
      .replace(/\+/g, " + ")
      /* Comparison/assignment operators are spaced tokens, so
         "a<=b" = "a ≤ b" but "a != b" never equals "a = b".
         Brackets are spaced tokens too: "[5]", "(5)", "{5}" and a
         bare "5" (and interval "[5,10)" vs "(5,10]") are distinct,
         while "[ 5 ]" = "[5]". */
      .replace(/<=|>=|!=|==|<|>|=/g, " $& ")
      .replace(/[*^~]/g, " $& ")
      .replace(/([\p{Ps}\p{Pe}])/gu, " $1 ");
    /* Spacing around a digit comma does not change it, then
       thousands commas fold ("1,000" = "1, 000" = "1000"); any
       other comma between digits (e.g. decimal comma "5,5") is
       preserved. */
    s = s.replace(/(\d)\s*,\s*(\d)/g, "$1,$2");
    var prev;
    do { prev = s; s = s.replace(/(\d),(\d{3})(?!\d)/g, "$1$2"); } while (s !== prev);
    s = s
      /* Leading decimal: ".5" = "0.5", never "5", and the sign
         stays attached: "-.5" = "-0.5", not "- 0.5". A letter
         before the point keeps its word boundary ("a.5" is the
         word "a" then 0.5, not "a0.5"). */
      .replace(/(^|[^\d])\.(\d)/g, function (m, before, digit) {
        if (!before || /\s/.test(before)) return before + "0." + digit;
        if (/[\p{L}\p{N}]/u.test(before)) return before + " 0." + digit;
        return before + "0." + digit;
      })
      /* Spacing around fraction slash, ratio colon, % and currency
         does not change meaning — including one-sided spacing:
         "1 /2" = "1/ 2" = "1/2", "1 :2" = "1: 2" = "1:2". */
      .replace(/([\p{L}\p{N}%])\s*\/\s*([\p{L}\p{N}])/gu, "$1/$2")
      .replace(/(\d)\s*:\s*(\d)/g, "$1:$2")
      .replace(/\s+%/g, "%")
      .replace(/([$€£¥₹¢])\s+(?=\d)/g, "$1")
      .replace(/(\d)\s*([$€£¥₹¢])(?!\d)/g, "$2$1")
      /* "#" and "°" are preserved wherever they occur ("# 5" =
         "#5", never a bare "5"; "5 °C" = "5°C", never "5 C"), with
         their spacing folded. */
      .replace(/#\s+(?=[\p{L}\p{N}])/gu, "#")
      .replace(/(\d)\s*°\s*([\p{L}])/gu, "$1°$2")
      .replace(/(\d)\s+°/g, "$1°")
      .replace(/°\s+(?=[\p{L}\p{N}])/gu, "°")
      /* Hyphen/minus spacing does not change meaning: "a-b" =
         "a - b" = "a- b" = "a -b", and "- 5" = "-5". */
      .replace(/\s*-\s*/g, "-");
    /* Context scan over code points (not UTF-16 units, so astral
       letters such as 𠀀 survive instead of vanishing): decimal
       point / decimal comma / ratio colon survive only between
       digits, underscore only between alphanumerics. Brackets,
       slash, "#", "°", "±"/"∓" and currency (incl. ¢) always
       survive. Everything else that is not a letter, number or
       preserved operator/currency symbol is sentence punctuation
       and becomes a space. */
    var chars = Array.from(s), out = "";
    for (var i = 0; i < chars.length; i++) {
      var c = chars[i], before = chars[i - 1] || "", after = chars[i + 1] || "";
      var digitBefore = /\p{Nd}/u.test(before), digitAfter = /\p{Nd}/u.test(after);
      var alnumBefore = /[\p{L}\p{N}]/u.test(before);
      var alnumAfter = /[\p{L}\p{N}]/u.test(after);
      if (/[\p{L}\p{N}\p{So}\p{Ps}\p{Pe}<>%=+\-$€£¥₹¢*^~±∓\/#°]/u.test(c)) out += c;
      else if ((c === "." || c === "," || c === ":") && digitBefore && digitAfter) out += c;
      else if (c === "_" && alnumBefore && alnumAfter) out += c;
      else if (c === "!" && after === "=") out += c;
      else out += " ";
    }
    return out.trim().replace(/\s+/g, " ");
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
  function idForNormalized(n) {
    if (n.length < 8) throw new Error("claim text too short for a shared claim ID");
    return "claim-" + hash(n);
  }
  function claimIdFor(text) {
    var n = normalizeClaimText(text);
    if (n.length < 8) throw new Error("claim text too short for a shared claim ID");
    return "claim-" + hash("claim-id-v2\0" + n);
  }
  function legacyClaimIdFor(text) {
    return idForNormalized(legacyNormalizeClaimText(text));
  }
  function safeLegacyClaimId(text) {
    try { return legacyClaimIdFor(text); } catch (e) { return null; }
  }
  /* "current" when id is the v2 ID for text, "legacy-v1" when it
     is exactly the superseded v1 ID, otherwise "mismatch". */
  function classifyClaimId(text, id) {
    if (typeof id !== "string" || !id) return "mismatch";
    if (safeClaimId(text) === id) return "current";
    if (safeLegacyClaimId(text) === id) return "legacy-v1";
    return "mismatch";
  }
  function withClaimId(record, text) {
    if (!record || typeof record !== "object") throw new Error("record object required");
    var copy = Object.assign({}, record);
    copy.claimId = claimIdFor(text != null ? text
      : (record.proposition || record.topic || record.claim || record.observation || ""));
    return copy;
  }
  var api = { VERSION: "claim-id-v2-2026-12-27",
    LEGACY_VERSION: "claim-id-v1-2026-12-27",
    A13_CUTOFF_AT: A13_CUTOFF_AT,
    normalizeClaimText: normalizeClaimText,
    legacyNormalizeClaimText: legacyNormalizeClaimText,
    claimIdFor: claimIdFor, safeClaimId: safeClaimId,
    legacyClaimIdFor: legacyClaimIdFor, safeLegacyClaimId: safeLegacyClaimId,
    classifyClaimId: classifyClaimId, withClaimId: withClaimId };
  root.ApexClaimId = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
