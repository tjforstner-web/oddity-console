/* Oddity Grader — pure evidence-grading logic, no DOM.
   Shared by the Scanner UI (console.js) and automated tests.
   Score is an evidence grade 2-98: a probability, never certainty. */
(function (root) {
  "use strict";
  var PRIORS = { science: 55, health: 45, product: 50, news: 50, history: 55,
                 technology: 52, money: 42, crypto: 35, other: 50 };
  var SOURCE_POINTS = { primary: 22, expert: 16, reporting: 10, social: -6, anonymous: -14 };
  var SOURCE_LABEL = { primary: "Primary evidence behind the claim",
    expert: "Expert/institutional consensus behind it",
    reporting: "Reputable reporting behind it",
    social: "Only a social post behind it",
    anonymous: "Anonymous or unknown sourcing" };
  var FLAG_POINTS = { urgency: -10, impersonation: -14, recycled: -12,
                      selling: -8, dated: 7, falsifiable: 8 };
  var FLAG_LABEL = { urgency: "Urgency pressure present",
    impersonation: "Impersonation risk",
    recycled: "Recycled/out-of-context media suspected",
    selling: "Someone profits if believed",
    dated: "Dated and checkable specifics",
    falsifiable: "Falsifiable — states its own failure condition" };

  function band(score) {
    if (score >= 80) return "Likely true";
    if (score >= 62) return "Leaning true";
    if (score > 38) return "Unresolved";
    if (score > 20) return "Leaning false";
    return "Likely false";
  }

  /* input: {claim, subject, source, corroboration 0-3,
             extraordinary: ordinary|surprising|extraordinary,
             flags: [names]}; learning: optional {points, taught, resolved} */
  function grade(input, learning) {
    var checks = [];
    if (!input || typeof input !== "object") throw new Error("Invalid input: expected object");
    if (typeof input.subject !== "string" || !Object.prototype.hasOwnProperty.call(PRIORS, input.subject)) throw new Error("Unknown subject: " + input.subject);
    var score = PRIORS[input.subject];
    checks.push({ key: "base:" + input.subject, label: "Base rate for " + input.subject + " claims", points: score, base: true });
    if (typeof input.source !== "string" || !Object.prototype.hasOwnProperty.call(SOURCE_POINTS, input.source)) throw new Error("Unknown source: " + input.source);
    score += SOURCE_POINTS[input.source];
    checks.push({ key: "source:" + input.source, label: SOURCE_LABEL[input.source], points: SOURCE_POINTS[input.source] });
    if (input.corroboration !== undefined && input.corroboration !== null &&
        (!Number.isInteger(input.corroboration) || input.corroboration < 0 || input.corroboration > 3))
      throw new Error("Invalid corroboration: expected integer 0-3");
    var corr = input.corroboration || 0;
    var corrPoints = [-8, 6, 12, 17][corr];
    score += corrPoints;
    checks.push({ key: "corr:" + corr, label: corr === 0 ? "No independent corroboration"
      : corr + " independent corroboration(s)", points: corrPoints });
    var extraPoints = input.extraordinary === "extraordinary" ? -18
      : input.extraordinary === "surprising" ? -8 : 0;
    if (extraPoints) {
      score += extraPoints;
      checks.push({ key: "extra:" + input.extraordinary, label: input.extraordinary === "extraordinary"
        ? "Extraordinary claim — needs extraordinary evidence"
        : "Surprising claim — evidence bar raised", points: extraPoints });
    }
    var flagged = {};
    (input.flags || []).forEach(function (flag) {
      if (typeof flag === "string" && Object.prototype.hasOwnProperty.call(FLAG_POINTS, flag)) flagged[flag] = true;
    });
    var lower = String(input.claim || "").toLowerCase();
    if (/\burgent\b|act now|do not ignore|don't ignore/.test(lower)) flagged.urgency = true;
        if (/briefed|can't give|can’t give|\bsecret(s|ly|ive)?\b|they don't want you to know/.test(lower)) {
      checks.push({ key: "secrecy", label: "Secrecy framing (briefed / details withheld)", points: -8 });
      score -= 8;
    }
    Object.keys(flagged).forEach(function (flag) {
      score += FLAG_POINTS[flag];
      checks.push({ key: "flag:" + flag, label: FLAG_LABEL[flag], points: FLAG_POINTS[flag] });
    });
    if (learning && learning.points !== 0) {
      if (!Number.isFinite(learning.points) || Math.abs(learning.points) > 15) throw new Error("Invalid learning.points: expected finite, |points|<=15");
      if (!Array.isArray(learning.taught) || !Number.isInteger(learning.resolved) || learning.resolved < 0) throw new Error("Invalid learning: taught[] + resolved>=0 required");
      score += learning.points;
      checks.push({ key: "learned", label: "Learned adjustment from " + learning.resolved +
        " resolved verdict(s): " + learning.taught.join(", "), points: learning.points });
    }
    var rawScore = Math.round(score);
    score = Math.max(2, Math.min(98, rawScore));
    if (score !== rawScore) {
      checks.push({ label: "Score held inside 2–98 — never absolute certainty", points: score - rawScore });
    }
    return { score: score, band: band(score), checks: checks };
  }

  var api = { VERSION: "grader-v1", PRIORS: PRIORS, SOURCE_POINTS: SOURCE_POINTS, FLAG_POINTS: FLAG_POINTS, band: band, grade: grade };
  root.OddityGrader = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
