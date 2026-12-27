"use strict";
/* Milestone A31: B13 human-audit labelling UI wiring.
   Owner-operated, in-memory only: export a blind packet + separate
   coordinator record, generate/seal label submissions, assess two
   labellers (kappa pre-adjudication), then import adjudicated labels
   for Wilson error rate with abstentions separate.
   - Nothing is written to localStorage: coordinator holds system
     verdicts and must never be sent to labellers/adjudicator, so
     persisting it beside the packet would invite leakage. Owner
     copies/downloads JSON manually and anchors hashes externally.
   - No labellers are secured, verified human, independent or blind
     by this UI; identities/attestations are caller-asserted.
     Same-model reviewers do not count as labellers.
   - Mechanism only, awards no rating; rating remains 3.8/5.
   Dynamic text via textContent / textarea value only. */
(function () {
  function clean(v) {
    return String(v == null ? "" : v)
      .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]+/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  function mod() {
    var m = window.ApexHumanAuditLabelling;
    return (m && typeof m.exportAuditPacket === "function") ? m : null;
  }
  function refused(action, e) {
    return { ok: false, message: "Refused: " + action + " — " +
      clean(e && e.message) + " Nothing was stored or published." };
  }
  function need() {
    if (!mod()) throw new Error("human-audit-labelling.js is not loaded");
    return mod();
  }

  function exportPacket(cases, opts) {
    try {
      var out = need().exportAuditPacket(cases, opts);
      var leak = [];
      out.packet.cases.forEach(function (c) { c.evidence.forEach(function (e) {
        if (/system\s*verdict|grade\s*[:=]?\s*\d|confidence|verifier rationale|arm\s*=/i
            .test(e.source + " " + e.url + " " + e.locator)) leak.push(c.caseRef);
      }); });
      return { ok: true, packet: out.packet, coordinator: out.coordinator,
        message: "Blind packet exported: " + out.packet.cases.length +
          " of " + out.coordinator.populationCount + " case(s), packet " +
          clean(out.packet.packetId) + ". Send ONLY the packet to " +
          "labellers. The coordinator record holds system verdicts — " +
          "never send it to labellers or the adjudicator. Nothing " +
          "was explicitly stored by this panel; anchor packetHash " +
          clean(out.packet.packetHash) + " and coordinatorHash " +
          clean(out.coordinator.coordinatorHash) + " somewhere " +
          "auditable before labels are collected. Provenance text " +
          "passes verbatim — check source/url/locator/passage do not " +
          "themselves reveal a verdict" + (leak.length
            ? " (WARNING: verdict-like provenance text in " +
              leak.map(clean).join(", ") + ")" : "") +
          ". Labellers/adjudicator must not use this panel. " +
          "No labellers are " +
          "secured by this export. Rating remains 3.8/5." };
    } catch (e) { return refused("packet export", e); }
  }
  function makeTemplate(packet, role, refs) {
    try {
      if (role === "adjudicator" && (!refs || !refs.length))
        throw new Error("adjudicator template requires explicit " +
          "disagreement refs (all-case template refused)");
      if (role === "labeller" && refs && packet && packet.cases &&
          refs.length !== packet.cases.length)
        throw new Error("labeller template must cover all packet cases");
      if (refs && new Set(refs).size !== refs.length)
        throw new Error("duplicate template refs refused");
      var t = need().labelTemplate(packet, role, refs);
      return { ok: true, template: t, message: "Blank " + clean(role) +
        " template for " + t.labels.length + " case(s). It is not a " +
        "submission: a real human must fill identity, timestamp, " +
        "attestations and every label, then seal it. Same-model " +
        "reviewers do not count as labellers." };
    } catch (e) { return refused("template generation", e); }
  }
  function seal(submission) {
    try {
      if (!submission || !Array.isArray(submission.labels) ||
          !submission.labels.length)
        throw new Error("empty submission cannot be sealed");
      var refs = submission.labels.map(function (l) { return l && l.caseRef; });
      if (new Set(refs).size !== refs.length)
        throw new Error("duplicate label refs refused at seal");
      var s = need().sealSubmission(submission);
      return { ok: true, submission: s, message: "Submission sealed " +
        "for " + clean(s.labellerId) + " (" + clean(s.role) + ", " +
        s.labels.length + " label(s)). Unkeyed seal: anyone can edit " +
        "and reseal, so anchor submissionHash " +
        clean(s.submissionHash) + " externally on receipt; identity, " +
        "humanness, independence " +
        "and blindness remain caller-asserted, not verified." };
    } catch (e) { return refused("sealing", e); }
  }
  function assess(packet, coordinator, subA, subB) {
    try {
      var r = need().assessLabellers(packet, coordinator, subA, subB);
      var p = r.preAdjudication;
      return { ok: true, result: r, message: "Pre-adjudication: n=" +
        p.n + ", raw agreement " + p.rawAgreement + ", kappa " +
        (p.kappa === null ? "null (single-category; not 1)" : p.kappa) +
        ", verdict " + clean(p.verdict) + (p.conditionalCap
          ? " (conditional cap applies)" : "") + ". Disagreements " +
        p.disagreementCount + ": " +
        (p.disagreements.map(clean).join(", ") || "none") + ". Kappa was " +
        "computed before adjudication; no system verdict or error " +
        "rate is revealed at this stage. Identities are " +
        "caller-asserted; no labellers are secured or verified." };
    } catch (e) { return refused("labeller assessment", e); }
  }
  function importLabels(packet, coordinator, subA, subB, subAdj) {
    try {
      var r = need().importLabels(packet, coordinator, subA, subB, subAdj);
      var a = r.audit, p = r.preAdjudication;
      var rate = (a.errorRate === null || a.errorRate === undefined)
        ? "unknown (null — no decided cases, never zero)"
        : a.errorRate + " over " + a.decided + " decided case(s)" +
          (a.wilson95 ? ", Wilson 95% [" + a.wilson95[0] + ", " +
            a.wilson95[1] + "]" : "");
      return { ok: true, result: r, message: "Labels assessed and scored in this page view (record JSON below; nothing stored). " +
        "Pre-adjudication kappa " +
        (p.kappa === null ? "null" : p.kappa) + " (n=" + p.n + ")" +
        (p.conditionalCap ? ", conditional cap applies" : "") +
        ". Adjudicated " + r.adjudication.resolvedCount +
        " disagreement(s). Human audit error rate: " + rate +
        ". Abstentions: " + a.abstains + " (separate — neither " +
        "errors nor successes). Sampled cases only; identity/" +
        "independence caller-asserted, labellers not secured or " +
        "verified by this import. Awards no rating; rating " +
        "remains 3.8/5." };
    } catch (e) { return refused("label import", e); }
  }

  window.ApexHumanAuditUi = { exportPacket: exportPacket,
    makeTemplate: makeTemplate, seal: seal, assess: assess,
    importLabels: importLabels };

  /* ---- DOM wiring (elements optional) ---- */
  function el(id) { return document.getElementById(id); }
  function out(msg) { var o = el("human-audit-output"); if (o) o.textContent = msg; }
  function parseField(id, what) {
    var e = el(id), text = e ? String(e.value || "").trim() : "";
    if (!text) return { error: "Refused: " + what + " field is empty. Nothing was stored or published." };
    try { return { value: JSON.parse(text) }; }
    catch (err) { return { error: "Refused: " + what + " is not valid JSON (" + clean(err && err.message) + "). Nothing was stored or published." }; }
  }
  function setField(id, value) {
    var e = el(id); if (e) e.value = JSON.stringify(value, null, 2);
  }
  function confirmed(id) { var e = el(id); return !!(e && e.checked); }
  function resetConfirm(id) { var e = el(id); if (e) e.checked = false; }
  function blank(id) { var e = el(id); if (e) e.value = ""; }

  function wire() {
    var exportBtn = el("human-audit-export-button");
    if (exportBtn) exportBtn.addEventListener("click", function () {
      if (!confirmed("human-audit-export-confirm")) {
        blank("human-audit-packet"); blank("human-audit-coordinator");
        return out("Refused: confirm coordinator separation first — packet to labellers only, coordinator never sent to them. Stale packet/coordinator cleared; nothing was exported.");
      }
      var cases = parseField("human-audit-cases", "cases");
      if (cases.error) return out(cases.error);
      var seedEl = el("human-audit-seed");
      var sizeEl = el("human-audit-sample-size");
      var rateEl = el("human-audit-rate");
      var opts = { seed: seedEl ? String(seedEl.value || "").trim() : "" };
      var size = sizeEl ? String(sizeEl.value || "").trim() : "";
      var rate = rateEl ? String(rateEl.value || "").trim() : "";
      if (size) opts.sampleSize = Number(size);
      if (rate) opts.rate = Number(rate);
      if (opts.seed.length < 8) {
        resetConfirm("human-audit-export-confirm");
        blank("human-audit-packet"); blank("human-audit-coordinator");
        return out("Refused: seed must be at least 8 characters (weak seeds make refs brute-forceable). Stale packet/coordinator cleared; nothing exported.");
      }
      var r = exportPacket(cases.value, opts);
      resetConfirm("human-audit-export-confirm");
      if (r.ok) {
        setField("human-audit-packet", r.packet);
        setField("human-audit-coordinator", r.coordinator);
        blank("human-audit-cases"); blank("human-audit-sub-a");
        blank("human-audit-sub-b"); blank("human-audit-sub-adjudicator");
        blank("human-audit-workspace"); blank("human-audit-record");
      } else {
        blank("human-audit-packet"); blank("human-audit-coordinator");
      }
      out(r.message);
    });
    var templateBtn = el("human-audit-template-button");
    if (templateBtn) templateBtn.addEventListener("click", function () {
      var packet = parseField("human-audit-packet", "packet");
      if (packet.error) return out(packet.error);
      var roleEl = el("human-audit-role");
      var refsEl = el("human-audit-refs");
      var refsText = refsEl ? String(refsEl.value || "").trim() : "";
      var refs = refsText ? refsText.split(",").map(function (s) {
        return s.trim();
      }).filter(Boolean) : undefined;
      var r = makeTemplate(packet.value,
        roleEl ? String(roleEl.value || "labeller") : "labeller", refs);
      if (r.ok) setField("human-audit-workspace", r.template);
      else blank("human-audit-workspace");
      out(r.message);
    });
    var sealBtn = el("human-audit-seal-button");
    if (sealBtn) sealBtn.addEventListener("click", function () {
      var sub = parseField("human-audit-workspace", "submission workspace");
      if (sub.error) return out(sub.error);
      var r = seal(sub.value);
      if (r.ok) setField("human-audit-workspace", r.submission);
      out(r.message);
    });
    function packetCoordinator() {
      var packet = parseField("human-audit-packet", "packet");
      if (packet.error) return packet;
      var coord = parseField("human-audit-coordinator", "coordinator");
      if (coord.error) return coord;
      var a = parseField("human-audit-sub-a", "labeller A submission");
      if (a.error) return a;
      var b = parseField("human-audit-sub-b", "labeller B submission");
      if (b.error) return b;
      return { packet: packet.value, coordinator: coord.value,
        a: a.value, b: b.value };
    }
    var assessBtn = el("human-audit-assess-button");
    if (assessBtn) assessBtn.addEventListener("click", function () {
      var f = packetCoordinator();
      if (f.error) return out(f.error);
      var ar = assess(f.packet, f.coordinator, f.a, f.b);
      if (ar.ok) setField("human-audit-record", ar.result);
      else blank("human-audit-record");
      out(ar.message);
    });
    var importBtn = el("human-audit-import-button");
    if (importBtn) importBtn.addEventListener("click", function () {
      if (!confirmed("human-audit-import-confirm"))
        return out("Refused: confirm identities/attestations are caller-asserted and no labellers are claimed secured. Nothing was imported.");
      var f = packetCoordinator();
      if (f.error) return out(f.error);
      var adj = parseField("human-audit-sub-adjudicator",
        "adjudicator submission");
      if (adj.error) return out(adj.error);
      var ir = importLabels(f.packet, f.coordinator, f.a, f.b, adj.value);
      resetConfirm("human-audit-import-confirm");
      if (ir.ok) setField("human-audit-record", ir.result);
      else blank("human-audit-record");
      out(ir.message);
    });
    var clearBtn = el("human-audit-clear-button");
    if (clearBtn) clearBtn.addEventListener("click", function () {
      ["human-audit-cases","human-audit-coordinator","human-audit-workspace",
       "human-audit-sub-a","human-audit-sub-b","human-audit-sub-adjudicator",
       "human-audit-record"].forEach(blank);
      resetConfirm("human-audit-export-confirm");
      resetConfirm("human-audit-import-confirm");
      out("Sensitive fields cleared from this page view. Packet field kept. Browser form restoration/extensions are outside this panel's control.");
    });
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", wire);
  else wire();
})();
