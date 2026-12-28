"use strict";
/* ApexVoidX B31: unified prediction-ledger inventory/reconciliation.
 * Pure Node, read-only, deterministic, fail-closed.
 *
 * Given prediction-ledger file paths (top-level array, or object with
 * a `records` array and optional `prevLedgerHead`), this tool:
 *   - verifies every chain with the repo's existing verification code
 *     (site/assets/prediction-ledger.js `verifyLedger`) — it does not
 *     reimplement hash/chain rules;
 *   - resolves chain linkage between files: a file whose first
 *     record's prevHash equals another file's head hash is that
 *     file's continuation (a disjoint tranche of one chain), files
 *     anchored at GENESIS start chains, and a file anchored to a
 *     hash no supplied file provides is refused (predecessor not
 *     supplied), never silently treated as a fresh chain;
 *   - reports per-file counts, head hash prefix, lock/deadline
 *     ranges and status counts; cross-file duplicate prediction ids,
 *     duplicate record hashes and duplicate propositions (by
 *     normalized-proposition hash, counts/ids only); total unique
 *     eligible records; and resolved N (0 unless a resolutions map
 *     is supplied, in which case the existing `scoreResolved` rules
 *     decide what counts).
 *
 * Fail-closed: unreadable, unparseable or structurally malformed
 * files throw (no partial report, never a reported zero). A broken
 * chain, missing predecessor, prevLedgerHead mismatch or cross-file
 * duplicate yields ok:false with named errors and
 * uniqueEligible/resolvedN null — counts are still reported so the
 * discrepancy is visible, but nothing is countable from a failed
 * inventory.
 *
 * Content discipline: proposition/claim/evidence text is never
 * printed or returned. Reports carry counts, ids, dates and hash
 * prefixes only.
 *
 * Usage: node tools/ledger-inventory.js <ledger.json> [more...]
 *        node tools/ledger-inventory.js --resolutions <map.json> <ledger.json>...
 * Exit 0 only when ok:true; exit 1 on refusal/failure.
 */
const fs = require("node:fs");
const path = require("node:path");
const pl = require("../site/assets/prediction-ledger.js");
const ce = require("../site/assets/competitive-engine.js");

function refuse(file, message) {
  const err = new Error("ledger-inventory refused " + file + ": " + message);
  err.code = "LEDGER_INVENTORY_REFUSED";
  throw err;
}

function readLedgerFile(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch (e) {
    refuse(file, "unreadable (" + (e.code || e.message) + ")");
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    refuse(file, "malformed JSON");
  }
  const records = Array.isArray(data) ? data : data && data.records;
  if (!Array.isArray(records)) refuse(file, "no records array (not a prediction-ledger file)");
  if (records.length === 0) refuse(file, "records array is empty");
  records.forEach((r, i) => {
    if (!r || typeof r !== "object" || Array.isArray(r))
      refuse(file, "record " + i + " is not an object");
    ["id", "hash", "prevHash", "lockedAt", "deadline", "proposition"].forEach((k) => {
      if (typeof r[k] !== "string" || r[k] === "")
        refuse(file, "record " + i + " missing string field " + k);
    });
  });
  return {
    file,
    name: path.basename(file),
    records,
    prevLedgerHead: !Array.isArray(data) && typeof data.prevLedgerHead === "string"
      ? data.prevLedgerHead : null,
  };
}

function range(values) {
  const sorted = values.slice().sort();
  return { earliest: sorted[0], latest: sorted[sorted.length - 1] };
}

function inventoryLedgers(files, opts) {
  opts = opts || {};
  if (!Array.isArray(files) || files.length === 0)
    refuse("(no files)", "at least one ledger file path is required");
  const ledgers = files.map(readLedgerFile);
  const errors = [];

  ledgers.forEach((l) => {
    l.anchor = l.records[0].prevHash;
    l.head = l.records[l.records.length - 1].hash;
    if (l.prevLedgerHead !== null && l.prevLedgerHead !== l.anchor)
      errors.push(l.name + ": prevLedgerHead does not match first record prevHash");
  });

  /* Chain resolution: follow anchor -> head linkage. Each file may
   * be the continuation of at most one supplied file; ambiguity
   * (two files with the same head, or two continuations of one
   * head) is an error, never a guess. */
  const byHead = new Map();
  ledgers.forEach((l) => {
    if (!byHead.has(l.head)) byHead.set(l.head, []);
    byHead.get(l.head).push(l);
  });
  const continuationOf = new Map(); // ledger -> predecessor ledger
  const continuedBy = new Map(); // ledger -> successor ledger
  ledgers.forEach((l) => {
    if (l.anchor === "GENESIS") return;
    const preds = byHead.get(l.anchor) || [];
    if (preds.length === 0) {
      errors.push(l.name + ": anchor hash " + l.anchor.slice(0, 16) +
        "… has no supplied predecessor file (incomplete chain refused)");
      return;
    }
    if (preds.length > 1) {
      errors.push(l.name + ": anchor hash matches " + preds.length +
        " supplied files (ambiguous linkage refused)");
      return;
    }
    if (continuedBy.has(preds[0])) {
      errors.push(l.name + ": predecessor " + preds[0].name +
        " already has a continuation (" + continuedBy.get(preds[0]).name +
        "); forked chain refused");
      return;
    }
    continuationOf.set(l, preds[0]);
    continuedBy.set(preds[0], l);
  });

  /* Chains: GENESIS-anchored roots in input order, each followed
   * through its continuations. Files in no chain (missing/ambiguous
   * predecessor) are inventoried but never verified as countable. */
  const chains = [];
  const chained = new Set();
  ledgers.filter((l) => l.anchor === "GENESIS").forEach((root) => {
    const chain = [];
    let cur = root;
    while (cur && !chained.has(cur)) {
      chain.push(cur);
      chained.add(cur);
      cur = continuedBy.get(cur);
    }
    chains.push(chain);
  });

  const chainReports = chains.map((chain) => {
    const records = chain.flatMap((l) => l.records);
    const verification = pl.verifyLedger(records);
    if (!verification.ok)
      verification.errors.forEach((e) =>
        errors.push("chain " + chain.map((l) => l.name).join(" -> ") + ": " + e));
    return {
      files: chain.map((l) => l.name),
      records: records.length,
      headPrefix: verification.head.slice(0, 16),
      verifyOk: verification.ok,
      verifyErrors: verification.errors,
      verifyWarnings: verification.warnings.length,
      legacyClaimIds: verification.legacyClaimIds.length,
      _records: records,
    };
  });
  /* Cross-file duplicates: ids, record hashes, propositions.
   * Propositions are compared via the ledger module's own
   * normalization and reported as a hash prefix + ids, never text. */
  function duplicates(keyOf, label) {
    const seen = new Map();
    ledgers.forEach((l) => l.records.forEach((r) => {
      const k = keyOf(r);
      if (!seen.has(k)) seen.set(k, []);
      seen.get(k).push({ id: r.id, file: l.name });
    }));
    return [...seen.entries()]
      .filter(([, occ]) => occ.length > 1)
      .map(([k, occ]) => ({
        key: label === "proposition" ? ce.sha256Hex(k).slice(0, 16) : k,
        count: occ.length,
        ids: [...new Set(occ.map((o) => o.id))].sort(),
        files: [...new Set(occ.map((o) => o.file))].sort(),
      }))
      .sort((a, b) => String(a.key).localeCompare(String(b.key)));
  }
  const duplicateIds = duplicates((r) => r.id, "id");
  const duplicateHashes = duplicates((r) => r.hash, "hash");
  const duplicatePropositions = duplicates(
    (r) => pl.normalizeProposition(r.proposition), "proposition");
  if (duplicateIds.length)
    errors.push(duplicateIds.length + " duplicate prediction id(s) across supplied files");
  if (duplicateHashes.length)
    errors.push(duplicateHashes.length + " duplicate record hash(es) across supplied files");
  if (duplicatePropositions.length)
    errors.push(duplicatePropositions.length + " duplicate proposition(s) across supplied files");

  const allRecords = ledgers.flatMap((l) => l.records);
  const ok = errors.length === 0;

  let resolvedN = null;
  let voidTieN = null;
  if (ok) {
    if (opts.resolutions) {
      resolvedN = 0;
      voidTieN = 0;
      chainReports.forEach((c) => {
        const scored = pl.scoreResolved(c._records, opts.resolutions, opts.scoreOpts || {});
        resolvedN += scored.n;
        voidTieN += scored.voidTieCount;
      });
    } else {
      resolvedN = 0;
      voidTieN = 0;
    }
  }

  const report = {
    ok,
    errors,
    files: ledgers.map((l) => ({
      name: l.name,
      records: l.records.length,
      anchor: l.anchor === "GENESIS" ? "GENESIS" : l.anchor.slice(0, 16) + "…",
      headPrefix: l.head.slice(0, 16),
      prevLedgerHeadPrefix: l.prevLedgerHead ? l.prevLedgerHead.slice(0, 16) : null,
      continuationOf: continuationOf.has(l) ? continuationOf.get(l).name : null,
      lockedAt: range(l.records.map((r) => r.lockedAt)),
      deadline: range(l.records.map((r) => r.deadline)),
      statuses: l.records.reduce((acc, r) => {
        acc[r.status || "(none)"] = (acc[r.status || "(none)"] || 0) + 1;
        return acc;
      }, {}),
    })),
    chains: chainReports.map(({ _records, ...rest }) => rest),
    linkage: ledgers
      .filter((l) => continuationOf.has(l))
      .map((l) => ({ from: continuationOf.get(l).name, to: l.name, linked: true })),
    duplicates: {
      ids: duplicateIds,
      hashes: duplicateHashes,
      propositions: duplicatePropositions,
    },
    totals: {
      files: ledgers.length,
      chains: chains.length,
      records: allRecords.length,
      uniqueIds: new Set(allRecords.map((r) => r.id)).size,
      uniqueHashes: new Set(allRecords.map((r) => r.hash)).size,
      uniquePropositions: new Set(
        allRecords.map((r) => pl.normalizeProposition(r.proposition))).size,
      uniqueEligible: ok ? new Set(allRecords.map((r) => r.id)).size : null,
      resolvedN,
      voidTieN,
      resolutionsSupplied: Boolean(opts.resolutions),
      nextDeadline: range(allRecords.map((r) => r.deadline)).earliest,
      deadlineRange: range(allRecords.map((r) => r.deadline)),
      lockedAtRange: range(allRecords.map((r) => r.lockedAt)),
    },
  };
  return report;
}

function main(argv) {
  const args = argv.slice(2);
  let resolutions = null;
  const files = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--resolutions") {
      const p = args[++i];
      if (!p) { console.error("ledger-inventory: --resolutions needs a path"); return 1; }
      try {
        resolutions = JSON.parse(fs.readFileSync(p, "utf8"));
      } catch (e) {
        console.error("ledger-inventory refused resolutions file: unreadable or malformed JSON");
        return 1;
      }
    } else if (args[i] === "--help" || args[i] === "-h") {
      console.log("Usage: node tools/ledger-inventory.js [--resolutions <map.json>] <ledger.json> [more...]");
      return 0;
    } else {
      files.push(args[i]);
    }
  }
  let report;
  try {
    report = inventoryLedgers(files, { resolutions });
  } catch (e) {
    console.error(e.message);
    return 1;
  }
  console.log(JSON.stringify(report, null, 2));
  return report.ok ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv);
module.exports = { inventoryLedgers };
