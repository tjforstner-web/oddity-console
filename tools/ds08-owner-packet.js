"use strict";
/* ApexVoidX A88: DS-08 owner-review packet generator.
 *
 * Context (A64/A66): the draft queue reached 60 pending against the
 * DS-08 escalation threshold of 50, expiry candidates are 0 because
 * 57/60 pending are protected (cohort-accounted and/or exempt), so
 * expiry cannot clear DS-08. Clearing needs an owner decision:
 * review/release a net >=11, change the threshold policy, pause
 * intake, or accept continued escalation. This tool turns that
 * decision into a deterministic, counts-only packet with the
 * arithmetic and consequences of each option spelled out.
 *
 * Hard limits, enforced in code:
 *  - READ-ONLY, NO WRITE MODE AT ALL. Nothing here releases,
 *    archives, publishes, expires or edits any record, and the CLI
 *    has no output-file option (unknown/write flags are refused).
 *    The human-publication gate is untouched.
 *  - COUNTS ONLY. Claim text, ids and hashes are read solely to
 *    derive protection (exactly as A66: hash-chain-verified intake
 *    ledger; a broken chain refuses the whole packet, never a
 *    partial one) and are never echoed. Subject breakdown uses
 *    category labels only when every present subject value is in
 *    the controlled vocabulary below (the queue_store SUBJECTS
 *    enum); any free-text/out-of-vocabulary value refuses that
 *    breakdown rather than echoing it.
 *  - Queue/ledger data never belongs in git: the CLI refuses any
 *    input file located inside this repository.
 *  - No option is silently recommended. In particular option (a)
 *    states that releasing cohort-accounted records has
 *    cohort-integrity consequences requiring an explicit owner
 *    decision.
 *
 * Same-model work is not independent verification. Rating frozen
 * 3.8/5; frozen grader untouched. */

const qp = require("./queue-protection.js");

const VERSION = "ds08-owner-packet-v1-2026-12-28";
const DS08_THRESHOLD = 50;      /* escalate at >=50 pending (B28) */
const DRAFT_EXPIRY_DAYS = 3;    /* owner-approved draft expiry */
const DEFAULT_INTAKE_PER_DAY = 6; /* scanner adds <=6/day (A64/B28) */
const COHORT_TARGET = 60;
const COHORT_MINIMUM = 48;
/* Controlled vocabulary: queue_store.py SUBJECTS enum, identical to
 * the grader PRIORS keys. Anything outside it is treated as
 * free-text and refuses the subject breakdown. */
const SUBJECT_VOCABULARY = ["crypto", "health", "history", "money",
  "news", "other", "product", "science", "technology"];
const DATE_FIELDS = ["queuedAt", "createdAt", "draftedAt", "filedAt",
  "date"];
const DAY_MS = 86400000;

function plainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function extractRecords(input) {
  if (Array.isArray(input)) return input;
  if (plainObject(input)) {
    for (const k of ["records", "queue", "items", "drafts"])
      if (Array.isArray(input[k])) return input[k];
  }
  return null;
}
function recordDateMs(rec) {
  for (const f of DATE_FIELDS) {
    if (typeof rec[f] === "string" && rec[f].trim()) {
      const t = Date.parse(rec[f]);
      return isNaN(t) ? { invalid: true } : { t };
    }
  }
  return { missing: true };
}

/* buildPacket(queue, ledgerRows, opts)
 * opts: {asOf, exemptIds, ds08Threshold, intakePerDay,
 *        cohortTarget, cohortMinimum}
 * Pure and deterministic for a fixed asOf. Counts only. */
function buildPacket(queue, ledgerRows, opts) {
  opts = opts || {};
  const errors = [];
  const threshold = opts.ds08Threshold === undefined
    ? DS08_THRESHOLD : opts.ds08Threshold;
  const intakePerDay = opts.intakePerDay === undefined
    ? DEFAULT_INTAKE_PER_DAY : opts.intakePerDay;
  const cohortTarget = opts.cohortTarget === undefined
    ? COHORT_TARGET : opts.cohortTarget;
  const cohortMinimum = opts.cohortMinimum === undefined
    ? COHORT_MINIMUM : opts.cohortMinimum;
  if (!Number.isInteger(threshold) || threshold < 1)
    errors.push("ds08Threshold must be a positive integer");
  if (!(typeof intakePerDay === "number" && intakePerDay >= 0))
    errors.push("intakePerDay must be a non-negative number");
  if (!Number.isInteger(cohortTarget) || cohortTarget < 1)
    errors.push("cohortTarget must be a positive integer");
  if (!Number.isInteger(cohortMinimum) || cohortMinimum < 0 ||
      cohortMinimum > cohortTarget)
    errors.push("cohortMinimum must be an integer in [0, cohortTarget]");
  const asOfMs = opts.asOf === undefined ? Date.now()
    : Date.parse(opts.asOf);
  if (isNaN(asOfMs)) errors.push("asOf must be a parseable date/time");

  /* Protection exactly as A66: hash-chain-verified ledger, broken
   * chain refuses everything (never partial protection). */
  const plan = qp.planProtection(queue, ledgerRows, opts.exemptIds);
  if (!plan.ok) errors.push.apply(errors, plan.errors || []);
  if (errors.length) {
    return { ok: false, version: VERSION, errors, counts: null,
      options: null,
      note: "refused: no packet is built from a broken ledger, an " +
        "unreadable queue, or invalid options — a partial packet " +
        "must never read as a decision basis" };
  }

  const records = extractRecords(queue);
  const pc = plan.counts;
  const ageBuckets = { "0-1d": 0, "2-3d": 0, "4-7d": 0, "8d+": 0,
    undated: 0, invalidDate: 0, futureDated: 0 };
  const reviewByBuckets = { pastDue: 0, dueWithin1d: 0,
    dueIn2To3d: 0, dueIn4To7d: 0, dueIn8dPlus: 0,
    missing: 0, invalid: 0 };
  const subjectCounts = {};
  let subjectPresent = 0, subjectMissing = 0, subjectOutOfVocab = 0;
  let expiryCandidates = 0, protectedPastWindow = 0;
  let protectedDated = 0, unprotectedDated = 0;

  records.forEach((rec, i) => {
    const decision = plan.decisions[i];
    if (!decision) return; /* malformed or non-pending */
    const isProtected = decision.cohortFinal || decision.exemptFinal;
    const d = recordDateMs(rec);
    let ageDays = null;
    if (d.missing) ageBuckets.undated++;
    else if (d.invalid) ageBuckets.invalidDate++;
    else if (d.t > asOfMs) ageBuckets.futureDated++;
    else {
      ageDays = (asOfMs - d.t) / DAY_MS;
      if (ageDays <= 1) ageBuckets["0-1d"]++;
      else if (ageDays <= 3) ageBuckets["2-3d"]++;
      else if (ageDays <= 7) ageBuckets["4-7d"]++;
      else ageBuckets["8d+"]++;
      if (isProtected) protectedDated++; else unprotectedDated++;
    }
    /* Expiry candidate mirrors A64/A66: past the 3-day window and
     * unprotected. Undated/invalid/future-dated never candidates. */
    if (ageDays !== null && ageDays > DRAFT_EXPIRY_DAYS) {
      if (isProtected) protectedPastWindow++;
      else expiryCandidates++;
    }
    if (typeof rec.reviewBy === "string" && rec.reviewBy.trim()) {
      const rb = Date.parse(rec.reviewBy);
      if (isNaN(rb)) reviewByBuckets.invalid++;
      else if (rb <= asOfMs) reviewByBuckets.pastDue++;
      else if (rb - asOfMs <= DAY_MS) reviewByBuckets.dueWithin1d++;
      else if (rb - asOfMs <= 3 * DAY_MS) reviewByBuckets.dueIn2To3d++;
      else if (rb - asOfMs <= 7 * DAY_MS) reviewByBuckets.dueIn4To7d++;
      else reviewByBuckets.dueIn8dPlus++;
    } else reviewByBuckets.missing++;

    if (typeof rec.subject === "string" && rec.subject.trim()) {
      subjectPresent++;
      const s = rec.subject.trim().toLowerCase();
      if (SUBJECT_VOCABULARY.indexOf(s) >= 0)
        subjectCounts[s] = (subjectCounts[s] || 0) + 1;
      else subjectOutOfVocab++;
    } else subjectMissing++;
  });

  const sortedSubjects = {};
  Object.keys(subjectCounts).sort()
    .forEach(k => { sortedSubjects[k] = subjectCounts[k]; });
  const subjectBreakdown = subjectOutOfVocab > 0
    ? { available: false,
        reason: "refused: " + subjectOutOfVocab + " pending record(s) " +
          "carry a subject outside the controlled vocabulary " +
          "(free-text is never echoed); breakdown withheld",
        presentPending: subjectPresent,
        missingPending: subjectMissing,
        outOfVocabularyPending: subjectOutOfVocab,
        counts: null }
    : subjectPresent === 0
      ? { available: false,
          reason: "no pending record carries a subject field",
          presentPending: 0, missingPending: subjectMissing,
          outOfVocabularyPending: 0, counts: null }
      : { available: true,
          vocabulary: SUBJECT_VOCABULARY.slice(),
          presentPending: subjectPresent,
          missingPending: subjectMissing,
          outOfVocabularyPending: 0,
          counts: sortedSubjects };

  const pending = pc.pending;
  const escalated = pending >= threshold;
  const overBy = escalated ? pending - threshold : 0;
  /* To clear, pending must fall to threshold-1: at 60/50 a net
   * reduction of 11, not 10. */
  const netReductionToClear = escalated ? pending - (threshold - 1) : 0;
  const cohortIncluded = pc.ledgerIncluded;
  const cohortExcluded = pc.ledgerExcluded;
  const growth = days => pending + intakePerDay * days;
  const protectedPool = pc.protectedPending;
  const unprotectedPool = pc.unprotectedPending;
  const minFromProtected = Math.max(0,
    netReductionToClear - unprotectedPool);

  const options = [
    {
      id: "a-review-release",
      title: "Owner review/release, oldest-first, net >= " +
        netReductionToClear,
      arithmetic: {
        netReductionToClear,
        pendingAfterNetClear: pending - netReductionToClear,
        protectedPending: protectedPool,
        unprotectedPending: unprotectedPool,
        minimumThatMustComeFromProtected: minFromProtected,
        grossReleasesNeededIfIntakeContinues: {
          sameDay: netReductionToClear,
          over1Day: netReductionToClear + intakePerDay,
          over7Days: netReductionToClear + intakePerDay * 7,
        },
        expiryCandidatesAvailable: expiryCandidates,
      },
      consequence: escalated
        ? "The only option that both clears DS-08 (pending <= " +
          (threshold - 1) + ") and shrinks the actual backlog. " +
          "Oldest-first among protected records means at least " +
          minFromProtected + " of the " + netReductionToClear +
          " must come from the protected pool, because only " +
          unprotectedPool + " pending are unprotected and expiry " +
          "candidates are " + expiryCandidates + ". Releasing " +
          "cohort-accounted records has cohort-integrity " +
          "consequences (cohort intake records must not be " +
          "orphaned) and therefore requires an explicit owner " +
          "decision per record or per named batch — this packet " +
          "does not recommend it silently and selects no records."
        : "DS-08 is not escalated; no net reduction is required.",
      doesNot: [
        "does not publish anything by itself: each record still " +
          "needs the owner's publish/reject/archive decision " +
          "(human-publication gate unchanged)",
        "does not advance the cohort or any gate",
        "does not stop new intake refilling the queue at up to " +
          intakePerDay + "/day",
      ],
    },
    {
      id: "b-raise-threshold",
      title: "Raise the DS-08 threshold (warn-only policy change)",
      arithmetic: {
        currentThreshold: threshold,
        minimumThresholdToDeescalateNow: pending + 1,
        pending, intakePerDay,
        projectedPending: { in7Days: growth(7),
          in14Days: growth(14), in30Days: growth(30) },
        daysToReEscalateAtMinimumNewThreshold: intakePerDay > 0
          ? Math.ceil(((pending + 1) - pending) / intakePerDay)
          : null,
      },
      consequence: "DS-08 is warn-only, so raising the threshold " +
        "to at least " + (pending + 1) + " de-escalates the " +
        "warning immediately, but the queue itself keeps growing " +
        "at up to " + intakePerDay + "/day (projected " +
        growth(7) + " in 7 days, " + growth(30) + " in 30 days " +
        "if nothing is released) and re-escalates against any " +
        "fixed new threshold once intake reaches it.",
      doesNot: [
        "does not reduce the pending backlog by a single record",
        "does not review, release, archive or publish anything",
        "does not change cohort accounting or protection",
      ],
    },
    {
      id: "c-pause-intake",
      title: "Pause scanner intake",
      arithmetic: {
        pendingStaysAt: pending,
        netReductionToClearUnchanged: netReductionToClear,
        cohortIncluded, cohortExcluded, cohortTarget,
        cohortMinimum,
        cohortShortfallToTarget:
          Math.max(0, cohortTarget - cohortIncluded),
        cohortMinimumMet: cohortIncluded >= cohortMinimum,
      },
      consequence: "Pending stops growing but stays at " + pending +
        ", so DS-08 stays escalated until a net reduction of " +
        netReductionToClear + " also happens. Cohort intake " +
        "stalls at " + cohortIncluded + "/" + cohortTarget +
        " included (" + cohortExcluded + " excluded): the " +
        cohortMinimum + "-record minimum is " +
        (cohortIncluded >= cohortMinimum ? "already met" : "not met") +
        ", but the " + cohortTarget + " target (" +
        Math.max(0, cohortTarget - cohortIncluded) +
        " short) is put at risk for as long as intake is paused.",
      doesNot: [
        "does not clear DS-08 by itself (stopping intake never " +
          "clears an already-escalated queue)",
        "does not review or release any pending record",
        "does not advance the cohort toward its target",
      ],
    },
    {
      id: "d-do-nothing",
      title: "Do nothing",
      arithmetic: {
        pending, intakePerDay, expiryCandidates,
        projectedPending: { in1Day: growth(1), in7Days: growth(7),
          in14Days: growth(14), in30Days: growth(30) },
        netReductionToClearIn7Days: escalated
          ? growth(7) - (threshold - 1) : 0,
      },
      consequence: "The queue grows by up to " + intakePerDay +
        "/day (projected " + growth(7) + " in 7 days, " +
        growth(30) + " in 30 days), DS-08 stays escalated, and " +
        "the net reduction eventually required grows with it. " +
        "Expiry does not offset this while expiry candidates " +
        "are " + expiryCandidates + " (protected records are " +
        "never expiry candidates).",
      doesNot: [
        "does not clear or de-escalate DS-08",
        "does not shrink the backlog or advance the cohort",
        "does not preserve the current net-reduction figure",
      ],
    },
  ];

  const counts = {
    total: pc.total, pending, otherStatus: pc.otherStatus,
    malformed: pc.malformed,
    protectedPending: protectedPool,
    unprotectedPending: unprotectedPool,
    cohortDerivedPending: pc.cohortDerivedPending,
    exemptDerivedPending: pc.exemptDerivedPending,
    bothDerivedPending: pc.bothDerivedPending,
    ownerFlagsRetained: pc.ownerFlagsRetained,
    expiryCandidates, protectedPastWindow,
    protectedDatedPending: protectedDated,
    unprotectedDatedPending: unprotectedDated,
    ageBucketsPending: ageBuckets,
    reviewByBucketsPending: reviewByBuckets,
    subjectBreakdownPending: subjectBreakdown,
    ledgerEntries: pc.ledgerEntries,
    ledgerIncluded: cohortIncluded,
    ledgerExcluded: cohortExcluded,
    reconciles: pc.reconciles &&
      pending === Object.values(ageBuckets).reduce((a, b) => a + b, 0) &&
      pending === Object.values(reviewByBuckets)
        .reduce((a, b) => a + b, 0) &&
      pending === subjectPresent + subjectMissing,
  };

  return {
    ok: true,
    version: VERSION,
    asOf: new Date(asOfMs).toISOString(),
    counts,
    ds08: {
      threshold, pending, escalated, overBy, netReductionToClear,
      intakePerDayAssumed: intakePerDay,
      rule: "DS-08 escalates at >=" + threshold + " pending " +
        "drafts; clearing needs pending <= " + (threshold - 1) +
        " (net reduction " + netReductionToClear + " at current " +
        "count). Stopping new drafts alone does not clear it.",
    },
    cohort: {
      included: cohortIncluded, excluded: cohortExcluded,
      target: cohortTarget, minimum: cohortMinimum,
      minimumMet: cohortIncluded >= cohortMinimum,
      shortfallToTarget: Math.max(0, cohortTarget - cohortIncluded),
    },
    options,
    ownerDecisionRequired: escalated,
    limits: [
      "counts only: claim content, ids and hashes are never echoed",
      "read-only packet: it releases, archives, expires and " +
        "publishes nothing, and has no write mode",
      "protection derived exactly as A66 from a hash-chain-" +
        "verified intake ledger; a broken chain refuses the packet",
      "subject labels appear only from the controlled vocabulary; " +
        "free-text subjects refuse that breakdown",
      "growth projections assume intake at up to " + intakePerDay +
        "/day and zero releases; they are arithmetic, not forecasts",
      "counts prove nothing about claim quality, cohort readiness " +
        "or any gate; rating is not computed here",
    ],
  };
}

/* Deterministic human-readable rendering of the same counts. */
function renderText(packet) {
  if (!packet || !packet.ok) {
    return "DS-08 owner packet REFUSED: " +
      ((packet && packet.errors) || ["unknown error"]).join("; ") +
      "\nNo counts are reported from a refused packet.\n";
  }
  const c = packet.counts, d = packet.ds08, co = packet.cohort;
  const lines = [];
  lines.push("DS-08 owner-review packet (counts only, read-only)");
  lines.push("as of " + packet.asOf + "  version " + packet.version);
  lines.push("pending " + c.pending + " / threshold " + d.threshold +
    "  escalated " + d.escalated + "  over by " + d.overBy +
    "  net reduction to clear " + d.netReductionToClear);
  lines.push("protected " + c.protectedPending + "  unprotected " +
    c.unprotectedPending + "  (cohort-derived " +
    c.cohortDerivedPending + ", exempt-derived " +
    c.exemptDerivedPending + ", both " + c.bothDerivedPending + ")");
  lines.push("expiry candidates " + c.expiryCandidates +
    "  protected past 3-day window " + c.protectedPastWindow);
  lines.push("age buckets " + JSON.stringify(c.ageBucketsPending));
  lines.push("reviewBy buckets " +
    JSON.stringify(c.reviewByBucketsPending));
  const sb = c.subjectBreakdownPending;
  lines.push(sb.available
    ? "subject counts " + JSON.stringify(sb.counts) +
      "  missing " + sb.missingPending
    : "subject breakdown unavailable: " + sb.reason);
  lines.push("cohort included " + co.included + "/" + co.target +
    "  excluded " + co.excluded + "  minimum " + co.minimum +
    " met " + co.minimumMet + "  shortfall to target " +
    co.shortfallToTarget);
  lines.push("");
  lines.push("Owner options (no option is recommended silently):");
  for (const o of packet.options) {
    lines.push("");
    lines.push("[" + o.id + "] " + o.title);
    lines.push("  arithmetic " + JSON.stringify(o.arithmetic));
    lines.push("  consequence: " + o.consequence);
    for (const x of o.doesNot) lines.push("  " + x);
  }
  lines.push("");
  lines.push("This packet releases, archives, expires and " +
    "publishes nothing. Owner decision required: " +
    packet.ownerDecisionRequired + ".");
  return lines.join("\n") + "\n";
}

module.exports = { VERSION, DS08_THRESHOLD, DRAFT_EXPIRY_DAYS,
  DEFAULT_INTAKE_PER_DAY, COHORT_TARGET, COHORT_MINIMUM,
  SUBJECT_VOCABULARY, buildPacket, renderText };

/* CLI (offline, read-only, NO write mode):
 *   node tools/ds08-owner-packet.js <queue.json> <intake-ledger.jsonl>
 *        [--exempt-ids <ids.json|ids.txt>] [--as-of <ISO>]
 *        [--intake-per-day <n>] [--format json|text|both]
 * Exit 0 = packet built (escalated or not; escalation is in the
 * packet), 2 = usage/parse/refusal. Refuses any input inside this
 * repository and any write/output flag. Writes nothing, ever. */
if (require.main === module) {
  const fs = require("node:fs");
  const path = require("node:path");
  const args = process.argv.slice(2);
  const positional = [];
  let exemptFile = null, asOf, intakePerDay, format = "both";
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--exempt-ids" && args[i + 1]) exemptFile = args[++i];
    else if (args[i] === "--as-of" && args[i + 1]) asOf = args[++i];
    else if (args[i] === "--intake-per-day" && args[i + 1])
      intakePerDay = Number(args[++i]);
    else if (args[i] === "--format" && args[i + 1]) format = args[++i];
    else if (!args[i].startsWith("--")) positional.push(args[i]);
    else {
      console.error("refused: unexpected argument " + args[i] +
        " (this tool is read-only and has no write mode)");
      process.exit(2);
    }
  }
  if (positional.length !== 2 ||
      ["json", "text", "both"].indexOf(format) < 0) {
    console.error("usage: node tools/ds08-owner-packet.js " +
      "<queue.json> <intake-ledger.jsonl> [--exempt-ids <file>] " +
      "[--as-of <ISO>] [--intake-per-day <n>] " +
      "[--format json|text|both]");
    process.exit(2);
  }
  const repoRoot = path.resolve(__dirname, "..");
  const insideRepo = p => {
    const r = path.resolve(p);
    return r === repoRoot || r.startsWith(repoRoot + path.sep);
  };
  const [queueFile, ledgerFile] = positional;
  for (const f of [queueFile, ledgerFile, exemptFile].filter(Boolean)) {
    if (insideRepo(f)) {
      console.error("refused: input inside repository; queue/ledger " +
        "data must never be committed");
      process.exit(2);
    }
  }
  let queue, ledgerRows, exemptIds;
  try {
    queue = JSON.parse(fs.readFileSync(path.resolve(queueFile), "utf8"));
    ledgerRows = fs.readFileSync(path.resolve(ledgerFile), "utf8")
      .split("\n").filter(l => l.trim()).map(l => JSON.parse(l));
    if (exemptFile) {
      const raw = fs.readFileSync(path.resolve(exemptFile), "utf8");
      exemptIds = raw.trim().startsWith("[")
        ? JSON.parse(raw)
        : raw.split("\n").map(s => s.trim()).filter(Boolean);
    }
  } catch (e) {
    console.error("refused: unreadable input (" + e.message + ")");
    process.exit(2);
  }
  const packet = buildPacket(queue, ledgerRows,
    { asOf, exemptIds, intakePerDay });
  if (!packet.ok) {
    console.log(JSON.stringify(packet, null, 2));
    process.exit(2);
  }
  if (format === "json" || format === "both")
    process.stdout.write(JSON.stringify(packet, null, 2) + "\n");
  if (format === "text" || format === "both")
    process.stdout.write(renderText(packet));
}
