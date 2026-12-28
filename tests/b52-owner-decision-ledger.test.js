"use strict";
/* B52 synthetic mutation fixtures only: counts/metadata copied
 * from the published B51 accountings and owner checklist, then
 * mutated. No real cohort, queue, claim, label or ledger content
 * is read here, and no owner decision is made or implied. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const b52 = require("../tools/owner-decision-ledger.js");
const doc = fs.readFileSync(path.join(__dirname, "..",
  "docs/owner-decision-ledger-b52.md"), "utf8");
const src = fs.readFileSync(path.join(__dirname, "..",
  "tools/owner-decision-ledger.js"), "utf8");

const clone = () =>
  JSON.parse(JSON.stringify(b52.CANONICAL_LEDGER));
const HASH = "a".repeat(64);
function mutated(fn) {
  const input = clone();
  fn(input);
  return b52.validateLedger(input);
}
function item(input, id) {
  return input.items.find(i => i.id === id);
}
function refused(fn, pattern) {
  const r = mutated(fn);
  assert.strictEqual(r.ok, false, JSON.stringify(r));
  assert.strictEqual(r.verdict, "BLOCKED");
  assert.ok(r.errors.some(e => pattern.test(e)),
    pattern + " not in: " + r.errors.join("; "));
  return r;
}

test("B52 canonical ledger: BLOCKED, 14 items, 11/0/3, clocks pinned", () => {
  const input = clone();
  const before = JSON.stringify(input);
  const r = b52.validateLedger(input);
  assert.strictEqual(r.ok, true, r.errors.join("; "));
  assert.strictEqual(r.verdict, "BLOCKED");
  assert.strictEqual(r.gateA, "BLOCKED");
  assert.strictEqual(r.gateB, "FAIL/BLOCKED");
  assert.strictEqual(r.ratingFrozen, "3.8/5");
  assert.strictEqual(r.boundsNotForecasts, true);
  assert.deepStrictEqual(r.summary, {
    totalItems: 14, ownerOnly: 11, agentUnblocked: 0,
    timeBound: 3, open: 14, decided: 0, withDeadline: 2,
    explicitlyNoDeadline: 12, expiredOpen: 0,
    gateBBlockersActive: 7, gateAItemsOpen: 4,
    nextDeadline: {
      itemId: "flagged-records-earn-no-gate-n",
      deadline: "2027-01-18T15:00:00Z",
      deadlineKind: "strictly-before", daysFromAsOf: 21,
    },
  });
  assert.deepStrictEqual(r.gateBBlockers.map(b => b.id), [
    "resolved-n-below-gate20", "resolved-n-below-gate50",
    "flagged-records-earn-no-gate-n",
    "refused-seeds-earn-no-gate-n", "cohort-below-target",
    "labellers-unsecured", "queue-ds08-escalated"]);
  assert.strictEqual(r.blockers.length, 14);
  const byId = {};
  for (const i of r.items) byId[i.id] = i;
  /* Gate B blockers mapped once each; Gate A items unmapped. */
  for (const b of r.gateBBlockers) {
    assert.strictEqual(byId[b.id].gateBBlockerId, b.id);
    assert.strictEqual(byId[b.id].blockerActive, true);
  }
  for (const id of ["a6-route-react418", "a7-ledger-anchoring",
      "a8-physical-uat", "a59-browser-download",
      "deploy-go-no-go", "a92-orphan-prune", "a106-jpeg-trim"]) {
    assert.strictEqual(byId[id].gateBBlockerId, null, id);
    assert.strictEqual(byId[id].actorClass, "owner-only", id);
    assert.deepStrictEqual(byId[id].deadlines, [], id);
    assert.strictEqual(byId[id].deadlineKind, "none", id);
    assert.strictEqual(byId[id].deadlineState, "none", id);
  }
  /* Hard clocks and bounds, exactly as published. */
  const b37 = byId["flagged-records-earn-no-gate-n"];
  assert.deepStrictEqual(b37.deadlines,
    ["2027-01-18T15:00:00Z"]);
  assert.strictEqual(b37.deadlineKind, "strictly-before");
  assert.strictEqual(b37.deadlinesComplete, false);
  assert.strictEqual(b37.affectedCount, 5);
  assert.strictEqual(b37.daysToEarliestDeadline, 21);
  const seeds = byId["refused-seeds-earn-no-gate-n"];
  assert.deepStrictEqual(seeds.deadlines, ["2027-02-28",
    "2027-03-17", "2027-03-17", "2028-02-29"]);
  assert.strictEqual(seeds.deadlinesComplete, true);
  assert.strictEqual(seeds.affectedCount, 4);
  assert.strictEqual(seeds.daysToEarliestDeadline, 62);
  const cohort = byId["cohort-below-target"];
  assert.strictEqual(cohort.actorClass, "time-bound");
  assert.strictEqual(cohort.earliestBound, "2026-12-29");
  assert.strictEqual(cohort.latestBound, null);
  assert.strictEqual(cohort.boundNotForecast, true);
  assert.strictEqual(cohort.daysToEarliestBound, 1);
  assert.strictEqual(cohort.affectedCount, 9);
  assert.strictEqual(byId["resolved-n-below-gate20"]
    .earliestBound, "2027-03-13");
  assert.strictEqual(byId["resolved-n-below-gate20"]
    .daysToEarliestBound, 75);
  assert.strictEqual(byId["resolved-n-below-gate50"]
    .earliestBound, "2027-06-03");
  assert.strictEqual(byId["resolved-n-below-gate50"]
    .daysToEarliestBound, 157);
  assert.strictEqual(byId["queue-ds08-escalated"]
    .affectedCount, 11);
  assert.strictEqual(byId["labellers-unsecured"]
    .affectedCount, 0);
  assert.strictEqual(byId["a6-route-react418"].affectedCount, 7);
  assert.strictEqual(byId["a59-browser-download"]
    .affectedCount, 37);
  assert.strictEqual(byId["a92-orphan-prune"].affectedCount, 8);
  assert.strictEqual(byId["a106-jpeg-trim"].affectedCount, 6612);
  for (const i of r.items) {
    assert.ok(i.consequence.length > 40, i.id);
    assert.strictEqual(i.status, "open", i.id);
    assert.strictEqual(i.decisionRecordHash, null, i.id);
  }
  /* Counts carried through from B51, never re-derived. */
  assert.strictEqual(r.counts.b49.total, 74);
  assert.strictEqual(r.counts.b49.documented +
    r.counts.b49.flagged + r.counts.b49.refusedSeeds +
    r.counts.b49.sourceIneligible, 74);
  assert.strictEqual(r.counts.b50.included, 51);
  assert.strictEqual(r.counts.b50.excluded, 3);
  assert.strictEqual(r.counts.b50.target, 60);
  assert.strictEqual(r.counts.a88.pending, 60);
  assert.strictEqual(r.counts.a88.protected, 57);
  assert.strictEqual(r.counts.a88.unprotected, 3);
  assert.strictEqual(r.counts.a88.expiryCandidates, 0);
  assert.strictEqual(JSON.stringify(input), before,
    "input unmutated");
  assert.deepStrictEqual(b52.validateLedger(clone()), r,
    "deterministic");
});

test("B52 inconsistent counts refused via B51 delegation", () => {
  refused(i => { i.counts.b49.documented = 63; },
    /B51 counts cross-check refused: b49\.total/);
  refused(i => { i.counts.b49.flagged = 4; }, /b49\.total/);
  refused(i => { i.counts.b50.included = 52; },
    /intakeRecords/);
  refused(i => { i.counts.b50.excluded = 4; },
    /intakeRecords/);
  refused(i => { i.counts.b50.target = 61; }, /b50\.target/);
  refused(i => { i.counts.a88.protected = 56; },
    /a88\.pending/);
  refused(i => { i.counts.a88.unprotected = 4; },
    /a88\.pending/);
  refused(i => { i.counts.a88.expiryCandidates = 4; },
    /expiryCandidates .* exceeds unprotected/);
  refused(i => { i.counts.a88.pending = 61; }, /a88\.pending/);
  refused(i => { i.asOf = "2026-12-27"; },
    /counts\.asOf .* does not equal ledger asOf/);
  refused(i => { i.ratingFrozen = "4.5/5"; },
    /rating is frozen/);
  /* Affected counts cannot drift from the counts either. */
  refused(i => {
    item(i, "flagged-records-earn-no-gate-n").affectedCount = 4;
  }, /affectedCount inconsistent/);
  refused(i => {
    item(i, "queue-ds08-escalated").affectedCount = 10;
  }, /affectedCount inconsistent/);
  refused(i => {
    item(i, "a106-jpeg-trim").affectedCount = 0;
  }, /affectedCount inconsistent/);
});

test("B52 content/label fields refused everywhere, never echoed", () => {
  const secret = "SYNTHETIC-CONTENT-MUST-NOT-ECHO";
  for (const [where, key] of [
      ["top", "claim"], ["top", "label"], ["top", "notes"],
      ["counts", "claimText"], ["item", "label"],
      ["item", "proposition"], ["item", "source"],
      ["item", "ownerName"], ["item", "consequence"]]) {
    const r = mutated(i => {
      if (where === "top") i[key] = secret;
      else if (where === "counts") i.counts[key] = secret;
      else i.items[0][key] = secret;
    });
    assert.strictEqual(r.ok, false, where + "." + key);
    assert.ok(r.errors.some(e =>
      e.includes("refused field") && e.includes(key)),
      key + ": " + r.errors.join("; "));
    assert.ok(!JSON.stringify(r).includes(secret),
      "value echoed for " + key);
  }
  /* Free text cannot ride in through slug fields. */
  refused(i => {
    item(i, "deploy-go-no-go").consequenceCode =
      "owner said go ahead please";
  }, /slug code \(free text refused\)/);
  refused(i => {
    item(i, "deploy-go-no-go").nextMilestone =
      "just deploy it now";
  }, /slug code/);
  refused(i => { i.items = "all open"; }, /item array/);
  refused(i => { i.items[0] = ["open"]; }, /metadata object/);
  refused(i => {
    item(i, "refused-seeds-earn-no-gate-n").deadlines =
      "2027-02-28";
  }, /array of dates/);
  assert.strictEqual(b52.validateLedger(null).ok, false);
  assert.strictEqual(b52.validateLedger("ledger").ok, false);
});

test("B52 deadline in the past presented as future is refused", () => {
  const advance = i => {
    i.asOf = "2027-01-19";
    i.counts.asOf = "2027-01-19";
  };
  refused(advance,
    /deadlineState presented as future.*is past at asOf/);
  /* Honestly expired: validates, flagged, still BLOCKED, and
   * the next deadline moves to the seeds. */
  const r = mutated(i => {
    advance(i);
    item(i, "flagged-records-earn-no-gate-n")
      .deadlineState = "past";
  });
  assert.strictEqual(r.ok, true, r.errors.join("; "));
  assert.strictEqual(r.verdict, "BLOCKED");
  assert.strictEqual(r.summary.expiredOpen, 1);
  assert.strictEqual(r.items.find(x =>
    x.id === "flagged-records-earn-no-gate-n").expired, true);
  assert.strictEqual(r.summary.nextDeadline.itemId,
    "refused-seeds-earn-no-gate-n");
  assert.strictEqual(r.summary.nextDeadline.deadline,
    "2027-02-28");
  /* On the deadline day itself the strictly-before clock is
   * still future (reference instant is start of the UTC day). */
  const day = mutated(i => {
    i.asOf = "2027-01-18";
    i.counts.asOf = "2027-01-18";
  });
  assert.strictEqual(day.ok, true, day.errors.join("; "));
  assert.strictEqual(day.summary.expiredOpen, 0);
});

test("B52 decided requires a hash-bound owner record before deadline", () => {
  refused(i => {
    const b37 = item(i, "flagged-records-earn-no-gate-n");
    b37.status = "decided";
    b37.decidedAt = "2026-12-28";
  }, /marked decided without an owner-decision record hash/);
  refused(i => {
    const b37 = item(i, "flagged-records-earn-no-gate-n");
    b37.status = "decided";
    b37.decisionRecordHash = "not-a-hash";
    b37.decidedAt = "2026-12-28";
  }, /64-hex owner-decision record hash/);
  refused(i => {
    const b37 = item(i, "flagged-records-earn-no-gate-n");
    b37.status = "decided";
    b37.decisionRecordHash = HASH;
  }, /marked decided without decidedAt/);
  refused(i => {
    const b37 = item(i, "flagged-records-earn-no-gate-n");
    b37.status = "decided";
    b37.decisionRecordHash = HASH;
    b37.decidedAt = "2027-01-19";
    i.asOf = "2027-01-19";
    i.counts.asOf = "2027-01-19";
    b37.deadlineState = "past";
  }, /not before its deadline/);
  refused(i => {
    const seeds = item(i, "refused-seeds-earn-no-gate-n");
    seeds.status = "decided";
    seeds.decisionRecordHash = HASH;
    seeds.decidedAt = "2027-03-01";
    i.asOf = "2027-03-01";
    i.counts.asOf = "2027-03-01";
    seeds.deadlineState = "past";
    item(i, "flagged-records-earn-no-gate-n")
      .deadlineState = "past";
  }, /refused-seeds.*not before its deadline 2027-02-28/);
  refused(i => {
    const a6 = item(i, "a6-route-react418");
    a6.status = "decided";
    a6.decisionRecordHash = HASH;
    a6.decidedAt = "2026-12-29";
  }, /future-dated decision record/);
  refused(i => {
    item(i, "a6-route-react418").decisionRecordHash = HASH;
  }, /open but carries a decision hash/);
  /* A properly recorded decision validates; the rest still
   * block, and the flagged count staying at 5 (exclusion
   * accounting) is not an inconsistency. */
  const r = mutated(i => {
    const b37 = item(i, "flagged-records-earn-no-gate-n");
    b37.status = "decided";
    b37.decisionRecordHash = HASH;
    b37.decidedAt = "2026-12-28";
  });
  assert.strictEqual(r.ok, true, r.errors.join("; "));
  assert.strictEqual(r.verdict, "BLOCKED");
  assert.strictEqual(r.summary.decided, 1);
  assert.strictEqual(r.summary.nextDeadline.itemId,
    "refused-seeds-earn-no-gate-n");
});

test("B52 agent-unblocked needs a next milestone; owner items cannot be reclassified", () => {
  refused(i => {
    item(i, "a6-route-react418").actorClass =
      "agent-unblocked";
  }, /agent-unblocked with no nextMilestone/);
  refused(i => {
    const a6 = item(i, "a6-route-react418");
    a6.actorClass = "agent-unblocked";
    a6.nextMilestone = "a109-route-fix";
  }, /a6-route-react418\.actorClass drifted from the registry/);
  refused(i => {
    item(i, "deploy-go-no-go").nextMilestone = "deploy-now";
  }, /owner-only but names nextMilestone/);
  refused(i => {
    item(i, "cohort-below-target").nextMilestone =
      "intake-push";
  }, /time-bound but names nextMilestone/);
  refused(i => {
    item(i, "a8-physical-uat").actorClass = "agent";
  }, /actorClass must be one of/);
});

test("B52 registry drift fails closed", () => {
  refused(i => {
    i.items = i.items.filter(x => x.id !== "a92-orphan-prune");
  }, /missing ledger item a92-orphan-prune/);
  refused(i => {
    i.items.push(JSON.parse(JSON.stringify(i.items[0])));
  }, /duplicate ledger item/);
  refused(i => {
    item(i, "a92-orphan-prune").id = "a92-prune-everything";
  }, /unknown ledger item a92-prune-everything/);
  refused(i => {
    item(i, "flagged-records-earn-no-gate-n").deadlines =
      ["2027-02-18T15:00:00Z"];
  }, /deadlines drifted from the registry/);
  refused(i => {
    item(i, "refused-seeds-earn-no-gate-n").deadlines =
      ["2027-02-28", "2027-03-17", "2028-02-29"];
  }, /deadlines drifted from the registry/);
  refused(i => {
    item(i, "refused-seeds-earn-no-gate-n").deadlines =
      ["2027-03-17", "2027-02-28", "2027-03-17",
       "2028-02-29"];
  }, /ascending order/);
  refused(i => {
    const deploy = item(i, "deploy-go-no-go");
    deploy.deadlineKind = "before-date";
  }, /no deadline must be explicit/);
  refused(i => {
    item(i, "flagged-records-earn-no-gate-n").deadlineKind =
      "none";
  }, /deadline cannot be hidden as none/);
  refused(i => {
    item(i, "cohort-below-target").earliestBound =
      "2026-12-30";
  }, /earliestBound drifted from the registry/);
  refused(i => {
    const gate = item(i, "resolved-n-below-gate20");
    gate.latestBound = "2027-01-01";
  }, /bounds inverted/);
  refused(i => {
    item(i, "labellers-unsecured").consequenceCode =
      "no-consequence";
  }, /consequenceCode drifted from the registry/);
  refused(i => {
    item(i, "queue-ds08-escalated").gateBBlockerId = null;
  }, /gateBBlockerId drifted from the registry/);
  refused(i => {
    delete item(i, "a7-ledger-anchoring").consequenceCode;
  }, /missing required metadata/);
});

test("B52 counts cleared without a recorded decision fail closed", () => {
  refused(i => {
    i.counts.b49.flagged = 0;
    i.counts.b49.documented = 69;
  }, /flagged-records.*open but the counts show flagged = 0/);
  refused(i => {
    i.counts.b49.refusedSeeds = 0;
    i.counts.b49.documented = 68;
  }, /refused-seeds.*open but the counts show/);
  refused(i => {
    i.counts.labellers.secured = true;
    i.counts.labellers.labellerCount = 2;
    i.counts.labellers.adjudicatorCount = 1;
    item(i, "labellers-unsecured").affectedCount = 3;
  }, /labellers-unsecured is open but the counts show/);
  refused(i => {
    i.counts.a88.pending = 49;
    i.counts.a88.protected = 46;
    i.counts.b50.queueCount = 49;
    delete i.counts.a88.cohortDerivedProtected;
    delete i.counts.a88.exemptDerivedProtected;
    delete i.counts.a88.bothDerivedProtected;
    item(i, "queue-ds08-escalated").affectedCount = 0;
  }, /queue-ds08-escalated is open but the counts show/);
});

test("B52 PASS from counts refused; all-clear earns only COUNTS-CONSISTENT-ONLY", () => {
  refused(i => { i.claimedVerdict = "PASS"; },
    /claimedVerdict PASS refused/);
  refused(i => { i.claimedVerdict = "Gate A PASS"; },
    /claimedVerdict PASS refused/);
  refused(i => { i.claimedVerdict = "COUNTS-CONSISTENT-ONLY"; },
    /does not equal the derived verdict BLOCKED/);
  const r = mutated(i => {
    /* Counts cleared consistently, as in the B51 all-clear. */
    i.counts.b49.resolvedN = 50;
    i.counts.b49.flagged = 0;
    i.counts.b49.documented = 69;
    i.counts.b49.refusedSeeds = 0;
    i.counts.b49.total = 70;
    i.counts.b49.eligible = 69;
    i.counts.b50.included = 60;
    i.counts.b50.intakeRecords = 63;
    i.counts.b50.toTarget = 0;
    i.counts.b50.earliestBoundDate = null;
    i.counts.b50.queueCount = 49;
    i.counts.a88.pending = 49;
    i.counts.a88.protected = 46;
    i.counts.a88.cohortIncluded = 60;
    delete i.counts.a88.cohortDerivedProtected;
    delete i.counts.a88.exemptDerivedProtected;
    delete i.counts.a88.bothDerivedProtected;
    i.counts.labellers.secured = true;
    i.counts.labellers.labellerCount = 2;
    i.counts.labellers.adjudicatorCount = 1;
    /* Every owner item decided under a hash-bound record;
     * time-bound items stay open and stop blocking only
     * because their blockers cleared. */
    for (const it of i.items) {
      if (it.actorClass === "owner-only") {
        it.status = "decided";
        it.decisionRecordHash = HASH;
        it.decidedAt = "2026-12-28";
      }
    }
    item(i, "resolved-n-below-gate20").affectedCount = 0;
    item(i, "resolved-n-below-gate50").affectedCount = 0;
    item(i, "flagged-records-earn-no-gate-n")
      .affectedCount = 0;
    item(i, "refused-seeds-earn-no-gate-n").affectedCount = 0;
    item(i, "cohort-below-target").affectedCount = 0;
    item(i, "labellers-unsecured").affectedCount = 3;
    item(i, "queue-ds08-escalated").affectedCount = 0;
    i.claimedVerdict = "COUNTS-CONSISTENT-ONLY";
  });
  assert.strictEqual(r.ok, true, r.errors.join("; "));
  assert.strictEqual(r.verdict, "COUNTS-CONSISTENT-ONLY");
  assert.strictEqual(r.gateA, "COUNTS-CONSISTENT-ONLY");
  assert.strictEqual(r.gateB, "COUNTS-CONSISTENT-ONLY");
  assert.ok(!/PASS/.test(r.verdict));
  assert.deepStrictEqual(r.blockers, []);
  assert.strictEqual(r.summary.decided, 11);
  assert.strictEqual(r.summary.open, 3);
});

test("B52 CLI: canonical/check exit codes, no write mode", () => {
  const tool = path.join(__dirname, "..",
    "tools/owner-decision-ledger.js");
  const canon = spawnSync(process.execPath, [tool, "canonical"],
    { encoding: "utf8" });
  assert.strictEqual(canon.status, 0, canon.stderr);
  const out = JSON.parse(canon.stdout);
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.verdict, "BLOCKED",
    "exit 0 is consistency, never a gate pass");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "b52-"));
  try {
    const good = path.join(dir, "ledger.json");
    fs.writeFileSync(good, JSON.stringify(clone()));
    assert.strictEqual(spawnSync(process.execPath,
      [tool, "check", good], { encoding: "utf8" }).status, 0);
    const badInput = clone();
    badInput.claimedVerdict = "PASS";
    const bad = path.join(dir, "bad.json");
    fs.writeFileSync(bad, JSON.stringify(badInput));
    const badRun = spawnSync(process.execPath,
      [tool, "check", bad], { encoding: "utf8" });
    assert.strictEqual(badRun.status, 1);
    assert.strictEqual(JSON.parse(badRun.stdout).ok, false);
    assert.strictEqual(spawnSync(process.execPath,
      [tool, "check", path.join(dir, "missing.json")],
      { encoding: "utf8" }).status, 2);
    assert.strictEqual(spawnSync(process.execPath,
      [tool, "--write", good], { encoding: "utf8" }).status, 2);
    assert.strictEqual(spawnSync(process.execPath, [tool],
      { encoding: "utf8" }).status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.ok(!/writeFileSync|createWriteStream|appendFileSync/
    .test(src), "tool has no write calls");
});

test("B52 doc pins: items, clocks, bounds, frozen rating, limits", () => {
  for (const pin of [
      "IMPLEMENTED-UNVERIFIED", "BLOCKED", "FAIL/BLOCKED",
      "3.8/5", "74 = 64", "51/60", "60 pending",
      "57 protected", "expiry candidates 0",
      "2027-01-18T15:00:00Z", "strictly before",
      "2027-02-28", "2027-03-17", "2028-02-29",
      "2026-12-29", "2027-03-13", "2027-06-03",
      "bounds, not forecasts", "11 owner-only",
      "0 agent-unblocked", "3 time-bound",
      "COUNTS-CONSISTENT-ONLY", "nothing is resolved",
      "nothing is labelled", "no labellers are contacted",
      "no real content was opened", "silence is never consent",
      "a6-route-react418", "a106-jpeg-trim",
      "deploy-go-no-go"]) {
    assert.ok(doc.includes(pin), "doc missing pin: " + pin);
  }
});
