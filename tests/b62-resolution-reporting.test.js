"use strict";
/* B62 synthetic fixtures only: records, outcomes and numbers
 * are generated in-code by the tool. No real prediction ledger,
 * cohort, queue or claim content is read here (counts only:
 * resolved N=0, cohort 51/60 included, 3 excluded, queue 60,
 * labellers unsecured, Gate B FAIL/BLOCKED, rating 3.8/5
 * frozen). */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b62 = require("../tools/resolution-reporting-dry-run.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/resolution-reporting-b62.md"), "utf8");

function mutated(fn, opts) {
  opts = opts || {};
  const s = b62.syntheticSections();
  fn(s);
  if (opts.refresh !== false) b62.refreshDisclosure(s);
  return b62.sealPacket(s, opts);
}
function refused(fn, pattern) {
  assert.throws(fn, pattern);
}
function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-12,
    actual + " != " + expected);
}
function unscoredSections() {
  const s = b62.syntheticSections();
  for (const r of s.records)
    if (r.disposition === "scored") {
      r.disposition = "unresolved"; r.outcome = null;
      r.resolutionDate = null; r.flagged = false;
      r.excluded = false;
    }
  b62.refreshDisclosure(s);
  return s;
}

test("B62 main walk: hand-verified Brier/ECE arithmetic", () => {
  const out = b62.runReportingDryRun(b62.syntheticPacket());
  assert.strictEqual(out.synthetic, true);
  assert.strictEqual(out.evidenceClass, "synthetic-plumbing-only");
  assert.match(out.notice, /SYNTHETIC/);
  assert.strictEqual(out.status, "reported");
  /* Partition by hand: 12 = 6 scored + 1 void + 1 tie +
   * 2 unresolved + 2 missing-due. */
  assert.deepStrictEqual(out.partition, { totalLocked: 12,
    scored: 6, void: 1, tie: 1, unresolved: 2, missingDue: 2,
    reconciles: true });
  /* Engine Brier by hand: (.81+.09+.25+.09+.81+.04)/6 = 2.09/6.
   * Paired (first five; flagged/excluded sixth out): engine
   * 2.05/5 = 0.41, comparator 1.85/5 = 0.37. Comparator wins. */
  close(out.metrics.engineBrier, 2.09 / 6);
  assert.strictEqual(out.metrics.n, 6);
  assert.strictEqual(out.metrics.pairedN, 5);
  close(out.metrics.enginePairedBrier, 0.41);
  close(out.metrics.comparatorBrier, 0.37);
  assert.strictEqual(out.metrics.winner, "comparator");
  assert.strictEqual(out.metrics.comparatorWins, true);
  /* ECE by hand: gaps .90/.30/.50/.30 over n=1 buckets and
   * .35 over the n=2 top bucket: (.9+.3+.5+.3+2*.35)/6
   * = 2.7/6 = 0.45 exactly. */
  close(out.metrics.ece, 0.45);
  const buckets = out.disclosure.calibrationBuckets;
  assert.deepStrictEqual(buckets.map(b => b.n), [1, 1, 1, 1, 2]);
  close(buckets[0].meanForecast, 0.10);
  close(buckets[0].observedFrequency, 1);
  close(buckets[0].absGap, 0.90);
  close(buckets[4].meanForecast, 0.85);
  close(buckets[4].observedFrequency, 0.50);
  close(buckets[4].absGap, 0.35);
  /* Disclosure by hand. */
  assert.strictEqual(out.disclosure.nScored, 6);
  assert.strictEqual(out.disclosure.voidCount, 1);
  assert.strictEqual(out.disclosure.tieCount, 1);
  assert.strictEqual(out.disclosure.unresolvedCount, 2);
  assert.strictEqual(out.disclosure.missingDueCount, 2);
  assert.strictEqual(out.disclosure.flaggedCount, 1);
  assert.strictEqual(out.disclosure.excludedCount, 1);
  assert.strictEqual(out.disclosure.dateRangeStart, "2027-01-10");
  assert.strictEqual(out.disclosure.dateRangeEnd, "2027-06-10");
  assert.strictEqual(out.disclosure.windowStart, "2027-01-01");
  assert.strictEqual(out.disclosure.windowEnd, "2027-06-30");
  assert.match(out.disclosure.methodologyHash, /^[0-9a-f]{64}$/);
  assert.deepStrictEqual(out.flags, { unresolvedPresent: true,
    missingDuePresent: true,
    fullSetComparatorClaimBlocked: true });
  assert.deepStrictEqual(out.discrepancies, []);
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
});

test("B62 honesty pins: synthetic never verified/gate/rating", () => {
  const out = b62.runReportingDryRun(b62.syntheticPacket());
  assert.strictEqual(out.verified, false);
  assert.strictEqual(out.gatePass, false);
  assert.strictEqual(out.ratingChange, false);
  assert.strictEqual(out.selfScorePublished, false);
  assert.deepStrictEqual(out.realState, { cohort: "51/60",
    cohortExcluded: 3, queue: 60, resolvedN: 0,
    labellersSecured: false, gateB: "FAIL/BLOCKED",
    rating: "3.8/5 frozen" });
  /* Maximal synthetic engine win still pins everything false. */
  const max = b62.runReportingDryRun(mutated(s => {
    for (const r of s.records)
      if (r.disposition === "scored") {
        r.p = r.outcome === 1 ? 0.98 : 0.02;
        r.comparatorP = r.outcome === 1 ? 0.02 : 0.98;
        r.flagged = false; r.excluded = false;
      }
  }));
  assert.strictEqual(max.metrics.winner, "engine");
  assert.strictEqual(max.metrics.comparatorWins, false);
  close(max.metrics.engineBrier, 0.0004);
  close(max.metrics.comparatorBrier, 0.9604);
  assert.strictEqual(max.verdict, "SYNTHETIC-ONLY");
  assert.strictEqual(max.verified, false);
  assert.strictEqual(max.gatePass, false);
  assert.strictEqual(max.ratingChange, false);
  assert.strictEqual(max.selfScorePublished, false);
  for (const claim of ["VERIFIED", "PASS", "GATE-PASS",
      "PUBLISHED"])
    refused(() => b62.runReportingDryRun(b62.sealPacket(
      b62.syntheticSections(), { claimedVerdict: claim })),
      /claimedVerdict refused/);
});

test("B62 N=0: unscored, null metrics, never 0.0", () => {
  const out = b62.runReportingDryRun(
    b62.sealPacket(unscoredSections()));
  assert.strictEqual(out.status, "unscored");
  assert.strictEqual(out.verdict, "SYNTHETIC-ONLY");
  /* 12 = 0 scored + 1 void + 1 tie + 8 unresolved + 2
   * missing-due: the partition still reconciles and discloses. */
  assert.deepStrictEqual(out.partition, { totalLocked: 12,
    scored: 0, void: 1, tie: 1, unresolved: 8, missingDue: 2,
    reconciles: true });
  assert.strictEqual(out.metrics.n, 0);
  assert.strictEqual(out.metrics.engineBrier, null);
  assert.strictEqual(out.metrics.enginePairedBrier, null);
  assert.strictEqual(out.metrics.comparatorBrier, null);
  assert.strictEqual(out.metrics.ece, null);
  assert.strictEqual(out.metrics.winner, null);
  assert.strictEqual(out.metrics.comparatorWins, null);
  assert.strictEqual(out.disclosure.dateRangeStart, null);
  assert.strictEqual(out.disclosure.dateRangeEnd, null);
  assert.deepStrictEqual(
    out.disclosure.calibrationBuckets.map(b => b.n),
    [0, 0, 0, 0, 0]);
  for (const b of out.disclosure.calibrationBuckets) {
    assert.strictEqual(b.meanForecast, null);
    assert.strictEqual(b.observedFrequency, null);
    assert.strictEqual(b.absGap, null);
  }
  /* Claiming 0.0 at N=0 is a discrepancy; nulls still emitted. */
  const s = unscoredSections();
  s.claimed.engineBrier = 0.0;
  const claimed = b62.runReportingDryRun(b62.sealPacket(s));
  assert.strictEqual(claimed.verdict, "FAIL-DISCREPANCY");
  assert.strictEqual(claimed.status, "unscored");
  assert.strictEqual(claimed.metrics.engineBrier, null);
  assert.deepStrictEqual(claimed.discrepancies,
    [{ metric: "engineBrier", claimed: 0, recomputed: null }]);
  /* An empty locked set is refused outright, not unscored. */
  refused(() => b62.runReportingDryRun(mutated(s2 => {
    s2.records = [];
  })), /non-empty/);
});

test("B62 exact partition: no selective omission", () => {
  refused(() => b62.runReportingDryRun(mutated(s => {
    s.records = s.records.slice(0, 11); /* drop a missing-due */
  })), /partition does not reconcile/);
  refused(() => b62.runReportingDryRun(mutated(s => {
    s.preDeclaration.totalLocked = 13;
  })), /partition does not reconcile/);
  refused(() => b62.runReportingDryRun(mutated(s => {
    s.records[11].idHash = s.records[10].idHash;
  })), /duplicate idHashes/);
  /* Reclassifying missing-due as scored without an outcome is
   * refused; with an outcome it changes the disclosed counts,
   * which the hand fixture disclosure then contradicts. */
  refused(() => b62.runReportingDryRun(mutated(s => {
    s.records[10].disposition = "scored";
  })), /scored outcome/);
  refused(() => b62.runReportingDryRun(mutated(s => {
    s.records[6].outcome = 1; /* void carrying an outcome */
  })), /carrying an outcome/);
});

test("B62 cherry-picked subsets/windows refused", () => {
  const anchor = b62.syntheticPacket().preDeclarationAnchorHash;
  refused(() => b62.runReportingDryRun(mutated(s => {
    s.disclosure.reportedIdHashes =
      s.disclosure.reportedIdHashes.slice(0, 5);
  }, { refresh: false })), /not exactly the locked set/);
  refused(() => b62.runReportingDryRun(mutated(s => {
    s.preDeclaration.subsetRule = "winners-only";
  })), /subsetRule refused/);
  refused(() => b62.runReportingDryRun(mutated(s => {
    s.disclosure.windowEnd = "2027-03-31";
  }, { refresh: false })), /not the pre-declared window/);
  /* Window narrowed and fully resealed, anchor held: refused. */
  refused(() => b62.runReportingDryRun(mutated(s => {
    s.preDeclaration.windowEnd = "2027-03-31";
  }, { anchor })), /anchor mismatch/);
  refused(() => b62.runReportingDryRun(mutated(s => {
    s.preDeclaration.declaredAt = "2027-02-01";
  })), /precede the window/);
  refused(() => b62.runReportingDryRun(mutated(s => {
    s.preDeclaration.bucketScheme = "deciles-post-hoc";
  })), /bucketScheme refused/);
  refused(() => b62.runReportingDryRun(mutated(s => {
    s.records[5].resolutionDate = "2027-07-15";
  })), /outside the pre-declared window/);
});

test("B62 comparator paired on identical records, wins honest",
  () => {
    refused(() => b62.runReportingDryRun(mutated(s => {
      s.preDeclaration.comparatorRule = "best-available";
    })), /comparatorRule refused/);
    /* All-scored Brier passed off as the paired Brier. */
    const unpaired = b62.runReportingDryRun(mutated(s => {
      s.claimed.enginePairedBrier = s.claimed.engineBrier;
    }, { refresh: false }));
    assert.strictEqual(unpaired.verdict, "FAIL-DISCREPANCY");
    assert.strictEqual(unpaired.discrepancies[0].metric,
      "enginePairedBrier");
    close(unpaired.discrepancies[0].recomputed, 0.41);
    /* Suppressing the comparator win is a discrepancy. */
    const suppressed = b62.runReportingDryRun(mutated(s => {
      s.claimed.winner = "engine";
    }, { refresh: false }));
    assert.strictEqual(suppressed.verdict, "FAIL-DISCREPANCY");
    assert.deepStrictEqual(suppressed.discrepancies,
      [{ metric: "winner", claimed: "engine",
        recomputed: "comparator" }]);
    assert.strictEqual(suppressed.metrics.winner, "comparator");
    /* Equal paired Briers report a tie. */
    const tie = b62.runReportingDryRun(mutated(s => {
      for (const r of s.records)
        if (r.disposition === "scored" && !r.flagged)
          r.comparatorP = r.p;
    }));
    assert.strictEqual(tie.metrics.winner, "tie");
    assert.strictEqual(tie.metrics.comparatorWins, false);
    close(tie.metrics.comparatorBrier,
      tie.metrics.enginePairedBrier);
    /* No paired records: null comparator metrics, never 0.0,
     * engine headline still reported, full-set claim blocked. */
    const none = b62.runReportingDryRun(mutated(s => {
      for (const r of s.records)
        if (r.disposition === "scored") {
          r.comparatorP = null; r.flagged = false;
          r.excluded = false;
        }
    }));
    assert.strictEqual(none.status, "reported");
    assert.strictEqual(none.metrics.pairedN, 0);
    assert.strictEqual(none.metrics.comparatorBrier, null);
    assert.strictEqual(none.metrics.enginePairedBrier, null);
    assert.strictEqual(none.metrics.winner, null);
    assert.strictEqual(none.metrics.comparatorWins, null);
    close(none.metrics.engineBrier, 2.09 / 6);
    assert.strictEqual(none.flags.fullSetComparatorClaimBlocked,
      true);
  });

test("B62 disclosure mandatory and exact, else refused", () => {
  const tamper = (fn, pattern) => refused(
    () => b62.runReportingDryRun(mutated(fn,
      { refresh: false })), pattern);
  tamper(s => { s.disclosure.missingDueCount = 0; },
    /disclosure\.missingDueCount/);
  tamper(s => { s.disclosure.voidCount = 0; },
    /disclosure\.voidCount/);
  tamper(s => { s.disclosure.tieCount = 0; },
    /disclosure\.tieCount/);
  tamper(s => { s.disclosure.unresolvedCount = 0; },
    /disclosure\.unresolvedCount/);
  tamper(s => { s.disclosure.nScored = 12; },
    /disclosure\.nScored/);
  tamper(s => { s.disclosure.flaggedCount = 0; },
    /disclosure\.flaggedCount/);
  tamper(s => { s.disclosure.excludedCount = 0; },
    /disclosure\.excludedCount/);
  tamper(s => { delete s.disclosure.ece; },
    /missing required field: ece/);
  tamper(s => { delete s.disclosure.methodologyHash; },
    /missing required field: methodologyHash/);
  tamper(s => { delete s.disclosure.calibrationBuckets; },
    /missing required field: calibrationBuckets/);
  tamper(s => {
    s.disclosure.calibrationBuckets =
      s.disclosure.calibrationBuckets.slice(0, 4);
  }, /all 5 fixed buckets/);
  tamper(s => { s.disclosure.calibrationBuckets[4].n = 1; },
    /bucket 4 disagrees/);
  tamper(s => { s.disclosure.ece = 0.10; },
    /disclosure ECE disagrees/);
  tamper(s => { s.disclosure.dateRangeEnd = "2027-05-10"; },
    /date range disagrees/);
  tamper(s => {
    s.disclosure.methodologyHash =
      "0".repeat(64);
  }, /methodology hash does not match/);
});

test("B62 claimed-metric discrepancy, content, tamper, synthetic",
  () => {
    const out = b62.runReportingDryRun(mutated(s => {
      s.claimed.engineBrier = 0.10;
    }, { refresh: false }));
    assert.strictEqual(out.verdict, "FAIL-DISCREPANCY");
    assert.strictEqual(out.discrepancies.length, 1);
    assert.strictEqual(out.discrepancies[0].claimed, 0.10);
    close(out.discrepancies[0].recomputed, 2.09 / 6);
    refused(() => b62.runReportingDryRun(mutated(s => {
      s.records[0].claim = "synthetic placeholder text";
    })), /field refused/);
    refused(() => b62.runReportingDryRun(mutated(s => {
      s.records[0].p = 0.99; /* outside locked grading range */
    })), /probability in range/);
    const p = b62.syntheticPacket();
    p.sections.records[0].outcome = 0; /* unresealed tamper */
    refused(() => b62.runReportingDryRun(p), /seal hash mismatch/);
    const q = b62.syntheticPacket();
    q.synthetic = false;
    refused(() => b62.runReportingDryRun(q), /non-synthetic/);
  });

test("B62 determinism: permutation-invariant, non-mutating", () => {
  const packet = b62.syntheticPacket();
  const before = JSON.stringify(packet);
  const a = b62.runReportingDryRun(packet);
  assert.strictEqual(JSON.stringify(packet), before);
  const s = b62.syntheticSections();
  s.records.reverse();
  s.disclosure.reportedIdHashes.reverse();
  const b = b62.runReportingDryRun(b62.sealPacket(s));
  assert.deepStrictEqual(b.metrics, a.metrics);
  assert.deepStrictEqual(b.partition, a.partition);
  assert.deepStrictEqual(b.disclosure, a.disclosure);
});

test("B62 simulate scenarios and CLI exit codes", () => {
  const sim = b62.simulate();
  assert.strictEqual(sim.summary.total, 33);
  assert.strictEqual(sim.summary.passed, 33);
  assert.strictEqual(sim.summary.allPassed, true);
  const tool = path.join(__dirname, "..", "tools",
    "resolution-reporting-dry-run.js");
  const run = args => spawnSync(process.execPath,
    [tool].concat(args), { encoding: "utf8" });
  assert.strictEqual(run(["simulate"]).status, 0);
  assert.strictEqual(run([]).status, 2);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b62-"));
  try {
    const good = path.join(dir, "good.json");
    fs.writeFileSync(good, JSON.stringify(b62.syntheticPacket()));
    assert.strictEqual(run(["check", good]).status, 0);
    const unscored = path.join(dir, "unscored.json");
    fs.writeFileSync(unscored,
      JSON.stringify(b62.sealPacket(unscoredSections())));
    assert.strictEqual(run(["check", unscored]).status, 1);
    const bad = b62.syntheticPacket();
    bad.sections.records[0].claim = "synthetic placeholder";
    const badFile = path.join(dir, "bad.json");
    fs.writeFileSync(badFile, JSON.stringify(bad));
    const res = run(["check", badFile]);
    assert.strictEqual(res.status, 2);
    assert.ok(!res.stderr.includes("synthetic placeholder"),
      "refused content value must never be echoed");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("B62 doc pins", () => {
  for (const pin of ["IMPLEMENTED-UNVERIFIED", "SYNTHETIC-ONLY",
      "resolved **N=0**", "51/60", "queue 60", "3.8/5",
      "Gate B", "FAIL/BLOCKED", "2.09/6", "0.45",
      "comparator wins", "missingDue", "never 0.0",
      "33 scenarios", "milestone/b62-resolution-reporting"])
    assert.ok(doc.includes(pin), "doc missing pin: " + pin);
});
