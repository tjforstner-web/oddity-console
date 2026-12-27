"use strict";
/* ApexVoidX platform panel (feasibility milestone): visible Vault /
   Ledger / review-queue / honest-metrics summary plus bundle export.
   Reads the same governed stores the flow writes; renders text only
   (no innerHTML with stored data). Review decisions here are human
   decisions recorded in the queue — approval is not publication,
   and nothing on this panel publishes anything. Brier shows as
   null while resolved N=0; the cohort figure is a recorded static
   value, labelled not-live. */
(function () {
  if (typeof document === "undefined") return;
  var panel = document.getElementById("platform-panel");
  if (!panel) return;
  var note = document.getElementById("platform-note");
  var queueEl = document.getElementById("platform-review-queue");

  function platform() {
    if (!window.ApexPlatformFlow)
      throw new Error("platform-flow.js not loaded");
    return window.ApexPlatformFlow.createPlatform({ storage: localStorage });
  }
  function line(label, value) { return label + ": " + value; }
  function render() {
    var p, m, state;
    try {
      p = platform();
      m = p.metrics();
      state = p.state();
    } catch (e) {
      panel.textContent = "Platform panel unavailable: " + e.message;
      return;
    }
    var lines = [
      "Working-platform feasibility — not proven native intelligence.",
      line("Vault (CE assessments)", (m.counts.vaultClaims == null
        ? "unavailable (store error)" : m.counts.vaultClaims + " claim(s), " +
          m.counts.vaultAssessments + " assessment(s)" +
          (m.syntheticCounts && m.syntheticCounts.vaultClaims
            ? " (" + m.syntheticCounts.vaultClaims + " synthetic fixture claim(s))"
            : ""))),
      line("Platform claims / evidence / assessments",
        m.counts.claims + " / " + m.counts.evidence + " / " + m.counts.assessments +
        " (real " + m.realCounts.claims + "/" + m.realCounts.evidence + "/" +
        m.realCounts.assessments + "; synthetic fixture " +
        m.syntheticCounts.claims + "/" + m.syntheticCounts.evidence + "/" +
        m.syntheticCounts.assessments + ", excluded from real metrics)"),
      line("Prediction ledger", m.counts.lockedPredictions + " locked, resolved N=" +
        m.resolvedN + " (real " + m.realCounts.lockedPredictions + " locked; " +
        "synthetic fixture " + m.syntheticCounts.lockedPredictions +
        " locked, synthetic resolved N=" + m.syntheticResolvedN +
        ", excluded from Brier)"),
      line("Ledger validity", m.invalidLedger
        ? "INVALID LEDGER — verification failed (" +
          (m.ledgerErrors || []).join("; ") + "); no Brier, no accuracy claim"
        : "valid (hash chain verifies)"),
      line("Brier", m.invalidLedger
        ? "null (INVALID LEDGER — no accuracy claim)"
        : m.brier == null
          ? "null (N=" + m.resolvedN + " — no accuracy claim)"
          : m.brier + " vs comparator " + m.comparatorBrier +
            " (resolved N=" + m.resolvedN + ")" +
            (m.smallN
              ? " — small N caveat: N<20, descriptive only, not proof of accuracy"
              : "")),
      line("Coverage / abstention (real assessments only)",
        (m.coverage == null ? "null (no real assessments)"
        : m.coverage + " / " + m.abstentionRate) +
        " (" + m.abstainedAssessments + " abstained; synthetic fixture " +
        "assessments excluded" +
        (m.syntheticCoverage == null ? "" :
          ", synthetic coverage " + m.syntheticCoverage) + ")"),
      line("Review queue", "pending " + m.reviewQueue.pending +
        ", approved " + m.reviewQueue.approved +
        ", rejected " + m.reviewQueue.rejected +
        ", request-evidence " + m.reviewQueue["request-evidence"] +
        " — approval is not publication"),
      line("Cohort", m.cohort.included + "/" + m.cohort.target +
        " (minimum " + m.cohort.minimum + "; " + m.cohort.label + ")"),
      line("Rating", m.rating)
    ];
    panel.textContent = lines.join("\n");
    renderQueue(p, state);
  }
  function renderQueue(p, state) {
    if (!queueEl || typeof document.createElement !== "function") return;
    while (queueEl.firstChild) queueEl.removeChild(queueEl.firstChild);
    var pending = state.reviews.filter(function (r) {
      return r.decision === "pending"; });
    if (!pending.length) {
      var empty = document.createElement("p");
      empty.className = "field-help";
      empty.textContent = "Review queue: no pending reviews in this browser.";
      queueEl.appendChild(empty);
      return;
    }
    pending.forEach(function (review) {
      var row = document.createElement("div");
      var label = document.createElement("span");
      label.textContent = review.id + " — " + review.subjectType + " " +
        review.subjectId +
        (review.synthetic === true ||
            (review.provenance && review.provenance.synthetic === true)
          ? " [synthetic fixture] " : " ") +
        "(submitted by " +
        (review.submittedBy ? review.submittedBy.id + "/" + review.submittedBy.kind : "?") +
        "; unpublished) ";
      row.appendChild(label);
      [["approved", "Approve"], ["rejected", "Reject"],
       ["request-evidence", "Request evidence"]].forEach(function (pair) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "button button-secondary";
        btn.textContent = pair[1];
        if (btn.setAttribute) btn.setAttribute("aria-label",
          pair[1] + " review " + review.id +
          " (" + review.subjectType + " " + review.subjectId + ")");
        btn.addEventListener("click", function () {
          var reviewerEl = document.getElementById("platform-reviewer");
          var rationaleEl = document.getElementById("platform-rationale");
          try {
            var result = p.decideReview(review.id, {
              decision: pair[0],
              reviewer: { id: reviewerEl ? reviewerEl.value.trim() : "",
                kind: "human" },
              rationale: rationaleEl ? rationaleEl.value.trim() : ""
            });
            if (note) note.textContent = "Review " + review.id + ": " +
              result.review.decision + " recorded by " +
              result.review.reviewer.id + ". " + result.note;
          } catch (e) {
            if (note) note.textContent = "Review decision refused: " + e.message;
          }
          render();
          /* render() rebuilds the queue and removes the clicked
             button; focus the status note (result/refusal) instead
             of dropping focus to <body>. */
          if (note && note.focus) note.focus();
        });
        row.appendChild(btn);
      });
      queueEl.appendChild(row);
    });
  }
  var exportBtn = document.getElementById("platform-export");
  if (exportBtn) exportBtn.addEventListener("click", function () {
    try {
      var bundle = platform().exportBundle();
      var validation = window.ApexPlatformFlow.validateBundle(bundle);
      if (!validation.ok)
        throw new Error("bundle failed validation: " + validation.errors.join("; "));
      var blob = new Blob([JSON.stringify(bundle, null, 2)],
        { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "apexvoidx-platform-bundle.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      if (note) note.textContent =
        "Exported validated platform bundle (vault + ledger + reviews). " +
        "Unpublished; synthetic fixtures, where present, are labelled in provenance.";
    } catch (e) {
      if (note) note.textContent = "Export refused: " + e.message;
    }
  });
  var refreshBtn = document.getElementById("platform-refresh");
  if (refreshBtn) refreshBtn.addEventListener("click", render);
  render();
})();
