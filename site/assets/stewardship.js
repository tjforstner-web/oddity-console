"use strict";
/* AVX-ASC-01 Autonomous Stewardship Safeguards & Continuity.
   Backup + tested restore, corruption detection, self-criticism,
   least-privilege authority, resource intelligence, reversibility,
   incident fail-safe. Mechanism only: hashes are tamper-evidence
   (FNV-1a/cyrb53), NOT cryptography or external anchoring.
   This module can never deploy, publish, spend, expand its own
   authority, or award a rating. Owner retains protected decisions. */
(function (root) {
  var VERSION = "stewardship-v1-2026-12-26";
  var PROTECTED = ["deploy", "publish", "spend", "credentials",
    "permissions", "destroy-history", "change-frozen-scoring"];
  var GRANTABLE = ["investigate", "draft", "test", "backup",
    "restore-test", "monitor", "propose-improvement"];
  var SECRET_KEY = /(secret|password|passwd|\bpwd\b|api[\s_-]?key|private[\s_-]?key|token|bearer|authorization|cookie|session|credential|seed|mnemonic)/i;

  function text(v) { return String(v == null ? "" : v).trim(); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function canonical(v, seen) {
    if (v === null) return "null";
    var t = typeof v;
    if (t === "number") {
      if (!isFinite(v)) throw new Error("non-finite number refused");
      return String(v);
    }
    if (t === "string" || t === "boolean") return JSON.stringify(v);
    if (t !== "object") throw new Error("unsupported value refused: " + t);
    seen = seen || [];
    if (seen.indexOf(v) >= 0) throw new Error("circular value refused");
    if (!Array.isArray(v)) {
      var proto = Object.getPrototypeOf(v);
      if (proto !== Object.prototype && proto !== null)
        throw new Error("non-plain object refused (Date/Map/Set/class instance)");
    }
    seen.push(v);
    var out;
    if (Array.isArray(v)) {
      out = "[" + v.map(function (x) { return canonical(x, seen); }).join(",") + "]";
    } else {
      out = "{" + Object.keys(v).sort().map(function (k) {
        if (v[k] === undefined) throw new Error("undefined value refused: " + k);
        return JSON.stringify(k) + ":" + canonical(v[k], seen);
      }).join(",") + "}";
    }
    seen.pop();
    return out;
  }
  function hash(s) { // cyrb53 pair; tamper-evidence only, labelled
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
  function findSecretKeys(v, path, found) {
    if (typeof v === "string") {
      if (/(api[_\s-]?key|password|passwd|private[_\s-]?key|bearer\s+[A-Za-z0-9._-]{8,}|sk-[A-Za-z0-9]{16,})/i.test(v))
        found.push(path || "(string value)");
      return found;
    }
    if (!v || typeof v !== "object") return found;
    Object.keys(v).forEach(function (k) {
      var p = path ? path + "." + k : k;
      if (SECRET_KEY.test(k) && text(v[k])) found.push(p);
      else findSecretKeys(v[k], p, found);
    });
    return found;
  }

  /* 1. Continuity: backup, corruption detection, tested restore */
  function createBackup(stores, opts) {
    opts = opts || {};
    if (!stores || typeof stores !== "object" || Array.isArray(stores))
      throw new Error("stores object required");
    var names = Object.keys(stores).sort();
    if (!names.length) throw new Error("backup of nothing refused");
    stores = clone(stores); // snapshot first: scan/hash/store the same bytes (no getter TOCTOU)
    var secrets = findSecretKeys(stores, "", []);
    if (secrets.length)
      throw new Error("backup refused: secret-like fields present at " + secrets.join(", "));
    var createdAt = opts.now || new Date().toISOString();
    if (isNaN(Date.parse(createdAt))) throw new Error("createdAt must parse");
    var manifest = {};
    names.forEach(function (n) {
      manifest[n] = { count: Array.isArray(stores[n]) ? stores[n].length : 1,
        hash: hash(canonical(stores[n])) };
    });
    var backup = { version: VERSION, createdAt: createdAt,
      manifest: manifest, stores: stores };
    backup.integrity = hash(canonical({ createdAt: createdAt, manifest: manifest }));
    return backup;
  }
  function verifyBackup(backup) {
    var problems = [];
    if (!backup || backup.version !== VERSION) return { ok: false, problems: ["unknown backup version"] };
    if (isNaN(Date.parse(backup.createdAt || ""))) problems.push("createdAt unparseable");
    var names = Object.keys(backup.manifest || {}).sort();
    if (!names.length) problems.push("empty manifest");
    names.forEach(function (n) {
      if (!(n in (backup.stores || {}))) { problems.push("missing store: " + n); return; }
      var actual;
      try { actual = hash(canonical(backup.stores[n])); }
      catch (e) { problems.push("unhashable store " + n + ": " + e.message); return; }
      if (actual !== backup.manifest[n].hash) problems.push("corruption detected in store: " + n);
      var count = Array.isArray(backup.stores[n]) ? backup.stores[n].length : 1;
      if (count !== backup.manifest[n].count) problems.push("count mismatch in store: " + n);
    });
    Object.keys(backup.stores || {}).forEach(function (n) {
      if (!(n in (backup.manifest || {}))) problems.push("unmanifested store: " + n);
    });
    var expect = hash(canonical({ createdAt: backup.createdAt, manifest: backup.manifest }));
    if (backup.integrity !== expect) problems.push("backup integrity tag mismatch");
    if (findSecretKeys(backup.stores || {}, "", []).length)
      problems.push("secret-like fields present in backup");
    return { ok: problems.length === 0, problems: problems };
  }
  function testRestore(backup) { // dry-run: restoration tested, not asserted
    var v = verifyBackup(backup);
    if (!v.ok) return { ok: false, problems: v.problems, restoredStores: 0 };
    var sandbox = clone(backup.stores); // isolated; live state untouched
    var recheck = createBackup(sandbox, { now: backup.createdAt });
    var match = canonical(recheck.manifest) === canonical(backup.manifest);
    return { ok: match, problems: match ? [] : ["restored manifest differs from backup"],
      restoredStores: Object.keys(sandbox).length,
      totalRecords: Object.keys(sandbox).reduce(function (a, n) {
        return a + (Array.isArray(sandbox[n]) ? sandbox[n].length : 1); }, 0) };
  }
  function restoreBackup(backup, currentStores, opts) {
    opts = opts || {};
    if (opts.ownerApproved !== true)
      throw new Error("restore requires explicit owner approval");
    var t = testRestore(backup);
    if (!t.ok) // never sacrifice integrity to make recovery appear successful
      throw new Error("restore refused, backup failed verification: " + t.problems.join("; "));
    var rollback = currentStores ? createBackup(currentStores, opts) : null;
    return { restored: clone(backup.stores), rollbackSnapshot: rollback,
      restoredAt: opts.now || new Date().toISOString() };
  }
  function detectCorruption(stores, manifest) {
    var problems = [];
    if (!manifest || typeof manifest !== "object" || !Object.keys(manifest).length)
      return { ok: false, problems: ["manifest missing or empty: corruption check cannot pass"] };
    Object.keys(stores || {}).forEach(function (n) {
      if (!(n in manifest)) problems.push("unmanifested store: " + n);
    });
    Object.keys(manifest || {}).forEach(function (n) {
      if (!stores || !(n in stores)) { problems.push("missing store: " + n); return; }
      try {
        if (hash(canonical(stores[n])) !== manifest[n].hash)
          problems.push("corruption detected in store: " + n);
      } catch (e) { problems.push("unhashable store " + n + ": " + e.message); }
    });
    return { ok: problems.length === 0, problems: problems };
  }

  /* 1b. Persisted backup file: export (download) + import-restore.
     A backup exists outside this page ONLY once the owner downloads
     the file and keeps it; creating/serializing one persists nothing.
     Import is refused on corrupt JSON, wrong shape/version, secret-like
     fields, tamper-evidence mismatch, unknown store names (when an
     allowlist is given), or read-error placeholders. Overwrite requires
     explicit owner approval and yields a rollback snapshot first. */
  var MAX_BACKUP_FILE_CHARS = 16 * 1024 * 1024;
  var BACKUP_FILE_KEYS = ["version", "createdAt", "manifest", "stores", "integrity"];

  function backupFilename(createdAt) {
    return "apexvoidx-stewardship-backup-" +
      String(createdAt).replace(/[^0-9A-Za-z]+/g, "-").replace(/^-|-$/g, "") + ".json";
  }
  function serializeBackupFile(backup) {
    var v = verifyBackup(backup);
    if (!v.ok)
      throw new Error("backup file refused, backup failed verification: " + v.problems.join("; "));
    var t = testRestore(backup);
    if (!t.ok)
      throw new Error("backup file refused, restore test failed: " + t.problems.join("; "));
    return { filename: backupFilename(backup.createdAt),
      mimeType: "application/json",
      content: JSON.stringify(backup, null, 2) + "\n",
      createdAt: backup.createdAt, totalRecords: t.totalRecords,
      storeNames: Object.keys(backup.stores).sort(),
      persisted: false,
      note: "not persisted until downloaded and kept by the owner" };
  }
  function exportBackupFile(stores, opts) {
    // createBackup refuses secret-like fields and empty backups.
    return serializeBackupFile(createBackup(stores, opts || {}));
  }
  function parseBackupFile(content) {
    if (typeof content !== "string")
      throw new Error("backup file refused: empty or not text");
    if (content.length > MAX_BACKUP_FILE_CHARS)
      throw new Error("backup file refused: exceeds " + MAX_BACKUP_FILE_CHARS + " character limit");
    if (!text(content))
      throw new Error("backup file refused: empty or not text");
    var backup;
    try { backup = JSON.parse(content); }
    catch (e) { throw new Error("backup file refused: corrupt JSON (" + e.message + ")"); }
    if (!backup || typeof backup !== "object" || Array.isArray(backup))
      throw new Error("backup file refused: top level must be a backup object");
    var keys = Object.keys(backup).sort();
    var expect = BACKUP_FILE_KEYS.slice().sort();
    if (canonical(keys) !== canonical(expect))
      throw new Error("backup file refused: unexpected or missing fields (" +
        keys.join(", ") + ")");
    if (!backup.manifest || typeof backup.manifest !== "object" || Array.isArray(backup.manifest) ||
        !backup.stores || typeof backup.stores !== "object" || Array.isArray(backup.stores))
      throw new Error("backup file refused: manifest and stores must be objects");
    var v = verifyBackup(backup); // version, hashes, counts, integrity, secret scan
    if (!v.ok)
      throw new Error("backup file refused: " + v.problems.join("; "));
    var t = testRestore(backup);
    if (!t.ok)
      throw new Error("backup file refused, restore test failed: " + t.problems.join("; "));
    return backup;
  }
  function checkRestorable(backup, opts) {
    opts = opts || {};
    var names = Object.keys(backup.stores).sort();
    if (opts.allowedStoreNames != null) {
      if (!Array.isArray(opts.allowedStoreNames) || !opts.allowedStoreNames.length)
        throw new Error("allowedStoreNames must be a non-empty array when given");
      var unknown = names.filter(function (n) {
        return opts.allowedStoreNames.indexOf(n) < 0; });
      if (unknown.length)
        throw new Error("restore refused: unknown store name(s) not in allowlist: " +
          unknown.join(", "));
    }
    names.forEach(function (n) {
      var s = backup.stores[n];
      if (s && typeof s === "object" && !Array.isArray(s) &&
          Object.keys(s).length === 1 && "__readError" in s)
        throw new Error("restore refused: store " + n +
          " holds a read-error placeholder, not backed-up data");
    });
    return names;
  }
  function inspectBackupFile(content, opts) { // preview only; changes nothing
    var backup = parseBackupFile(content);
    var names = checkRestorable(backup, opts);
    return { createdAt: backup.createdAt, version: backup.version,
      stores: names.map(function (n) {
        return { name: n, count: backup.manifest[n].count }; }),
      totalRecords: names.reduce(function (a, n) { return a + backup.manifest[n].count; }, 0),
      integrity: backup.integrity, verified: true,
      note: "verified preview only; live state unchanged until owner confirms overwrite" };
  }
  function restoreWrites(restoredStores, opts) {
    // Map restored stores to storage writes. A lone __corruptRaw wrapper
    // restores its original raw bytes; anything else is JSON-encoded.
    checkRestorable({ stores: restoredStores || {} }, opts);
    return Object.keys(restoredStores || {}).sort().map(function (n) {
      var s = restoredStores[n];
      var raw = s && typeof s === "object" && !Array.isArray(s) &&
        Object.keys(s).length === 1 && typeof s.__corruptRaw === "string";
      var value = raw ? s.__corruptRaw : JSON.stringify(s);
      if (typeof value !== "string")
        throw new Error("restore refused: store " + n + " is not JSON-serializable");
      return { key: n, value: value };
    });
  }
  function restoreBackupFile(content, currentStores, opts) {
    opts = opts || {};
    if (opts.ownerApproved !== true)
      throw new Error("restore-from-file requires explicit owner confirmation before overwrite");
    var backup = parseBackupFile(content); // corrupt/tampered/secret refused here
    checkRestorable(backup, opts);
    var hasCurrent = currentStores && typeof currentStores === "object" &&
      Object.keys(currentStores).length > 0;
    var result;
    try {
      result = restoreBackup(backup, hasCurrent ? currentStores : null, opts);
    } catch (e) {
      // No rollback snapshot (e.g. secret-like fields in live stores)
      // means no overwrite: fail safe, name the reason.
      throw new Error("restore-from-file refused before overwrite: " + e.message);
    }
    return { restored: result.restored,
      writes: restoreWrites(result.restored, opts),
      rollbackSnapshot: result.rollbackSnapshot,
      rollbackFile: result.rollbackSnapshot
        ? serializeBackupFile(result.rollbackSnapshot) : null,
      restoredAt: result.restoredAt, backupCreatedAt: backup.createdAt,
      note: result.rollbackSnapshot
        ? "rollback snapshot held in memory only until downloaded and kept"
        : "no prior live stores existed, so no rollback snapshot" };
  }

  /* 2. Self-criticism: can only downgrade, never raise confidence */
  function selfCriticize(assessment, opts) {
    assessment = assessment || {}; opts = opts || {};
    var now = Date.parse(opts.now || new Date().toISOString());
    if (isNaN(now)) throw new Error("opts.now must parse");
    var challenges = [], downgrade = 0;
    if (assessment.counterEvidenceSearched !== true) {
      challenges.push("no counter-evidence search recorded"); downgrade += 2;
    } else if (!Array.isArray(assessment.counterEvidence)) {
      challenges.push("counter-evidence result not recorded (empty list required if none found)");
      downgrade += 1;
    }
    if (!Array.isArray(assessment.assumptions) || !assessment.assumptions.length) {
      challenges.push("assumptions not stated"); downgrade += 1;
    }
    var evAt = Date.parse(assessment.evidenceAsOf || "");
    var maxAgeDays = opts.maxEvidenceAgeDays == null ? 90 : opts.maxEvidenceAgeDays;
    if (typeof maxAgeDays !== "number" || !isFinite(maxAgeDays) || maxAgeDays < 0)
      throw new Error("maxEvidenceAgeDays must be a finite non-negative number");
    if (isNaN(evAt)) { challenges.push("evidence date missing: staleness unknown"); downgrade += 1; }
    else if (evAt > now) {
      challenges.push("evidence future-dated: provenance suspect"); downgrade += 2;
    } else if (now - evAt > maxAgeDays * 864e5) {
      challenges.push("evidence stale beyond " + maxAgeDays + " days"); downgrade += 1;
    }
    if (!Array.isArray(assessment.trainingCaseIds) || !Array.isArray(assessment.evaluationCaseIds)) {
      challenges.push("training/evaluation case IDs not recorded: leakage cannot be excluded");
      downgrade += 1;
    }
    var train = assessment.trainingCaseIds || [], test = assessment.evaluationCaseIds || [];
    var overlap = test.filter(function (id) { return train.indexOf(id) >= 0; });
    if (overlap.length) {
      challenges.push("evaluation leakage: " + overlap.length + " case(s) in both training and evaluation");
      downgrade += 3;
    }
    if (assessment.independentRoots == null) {
      challenges.push("independent root count not recorded"); downgrade += 1;
    } else if (assessment.independentRoots < 2) {
      challenges.push("fewer than two independent evidence roots"); downgrade += 1;
    }
    var base = null;
    if (assessment.confidence != null) {
      if (typeof assessment.confidence !== "number" || !isFinite(assessment.confidence) ||
          assessment.confidence < 0 || assessment.confidence > 1)
        throw new Error("confidence must be a finite number in [0,1]");
      base = assessment.confidence;
    }
    return { challenges: challenges, downgradeSteps: downgrade,
      confidenceBefore: base,
      confidenceAfter: base == null ? null : Math.max(0, base - downgrade * 0.1),
      verdict: downgrade === 0 ? "survives self-criticism (not proof)"
        : downgrade >= 3 ? "reject pending remediation" : "downgraded pending remediation" };
  }

  /* 3+5. Least-privilege authority, reversibility, revocation */
  function grantAuthority(scope, opts) {
    opts = opts || {};
    if (PROTECTED.indexOf(scope) >= 0)
      throw new Error("protected scope can never be delegated: " + scope);
    if (GRANTABLE.indexOf(scope) < 0) throw new Error("unknown scope refused: " + scope);
    if (opts.owner !== true) throw new Error("only the owner can grant authority");
    if (text(opts.readinessEvidence).length < 12 ||
        text(opts.readinessEvidence).split(/\s+/).length < 3)
      throw new Error("readiness evidence required before autonomy expands");
    var grantedAt = opts.now || new Date().toISOString();
    var expiresAt = opts.expiresAt || new Date(Date.parse(grantedAt) + 30 * 864e5).toISOString();
    if (isNaN(Date.parse(grantedAt)) || isNaN(Date.parse(expiresAt)) ||
        Date.parse(expiresAt) <= Date.parse(grantedAt))
      throw new Error("expiry must be after grant");
    if (Date.parse(expiresAt) - Date.parse(grantedAt) > 90 * 864e5)
      throw new Error("grant duration capped at 90 days; re-earn authority");
    return { scope: scope, grantedAt: grantedAt, expiresAt: expiresAt,
      readinessEvidence: text(opts.readinessEvidence), revokedAt: null,
      suspendedByIncidents: [] };
  }
  function revokeAuthority(grant, opts) {
    opts = opts || {};
    if (opts.owner !== true) throw new Error("only the owner can revoke authority");
    var next = clone(grant); next.revokedAt = opts.now || new Date().toISOString();
    return next;
  }
  function checkAuthority(grants, scope, opts) {
    opts = opts || {};
    var now = Date.parse(opts.now || new Date().toISOString());
    if (PROTECTED.indexOf(scope) >= 0)
      return { allowed: false, reason: "protected scope can never be delegated" };
    if (GRANTABLE.indexOf(scope) < 0)
      return { allowed: false, reason: "unknown scope refused" };
    if (isNaN(now)) return { allowed: false, reason: "check time unparseable: fail closed" };
    var matching = (grants || []).filter(function (x) { return x && x.scope === scope; });
    if (!matching.length) return { allowed: false, reason: "no grant for scope" };
    // Any revoked/suspended matching grant denies (no shadowing); a grant
    // must re-validate owner-readiness shape, dates and duration.
    for (var i = 0; i < matching.length; i++) {
      var g = matching[i];
      if (g.revokedAt) return { allowed: false, reason: "grant revoked" };
      var susp = g.suspendedByIncidents || (g.suspendedByIncident ? [g.suspendedByIncident] : []);
      if (susp.length) return { allowed: false, reason: "suspended by incident " + susp.join(", ") };
    }
    var valid = matching.some(function (g) {
      var granted = Date.parse(g.grantedAt || ""), expires = Date.parse(g.expiresAt || "");
      return text(g.readinessEvidence).length >= 12 && !isNaN(granted) && !isNaN(expires) &&
        granted <= now && now < expires && expires - granted <= 90 * 864e5;
    });
    return valid ? { allowed: true, reason: "within granted scope and expiry" }
      : { allowed: false, reason: "no currently valid grant (dates/readiness/duration)" };
  }

  /* 4. Resource intelligence */
  function assessResources(usage, budgets) {
    usage = usage || {}; budgets = budgets || {};
    var verified = usage.verifiedResults || 0;
    var cost = usage.costUnits || 0;
    var flags = [];
    var costPerVerified = verified > 0 ? cost / verified : null;
    if (cost > 0 && verified === 0)
      flags.push("resources consumed with zero verified results");
    if (budgets.maxCostPerVerified != null && costPerVerified != null &&
        costPerVerified > budgets.maxCostPerVerified)
      flags.push("cost per verified result exceeds budget");
    ["computeUnits", "storageBytes", "processingMs"].forEach(function (k) {
      var cap = budgets["max" + k[0].toUpperCase() + k.slice(1)];
      if (cap != null && (usage[k] || 0) > cap) flags.push(k + " exceeds budget");
    });
    return { costPerVerifiedResult: costPerVerified, flags: flags,
      sustainable: flags.length === 0 };
  }

  /* 6. Incident fail-safe */
  function declareIncident(input, grants, opts) {
    input = input || {}; opts = opts || {};
    if (text(input.summary).length < 12) throw new Error("incident summary must be substantive");
    var at = opts.now || new Date().toISOString();
    var incident = { id: "inc-" + hash(text(input.summary) + at),
      summary: text(input.summary), declaredAt: at, status: "contained",
      evidenceHash: hash(canonical(input.evidence || {})),
      correctiveAction: null, recurrenceTest: null };
    var suspended = (grants || []).map(function (g) {
      var next = clone(g);
      next.suspendedByIncidents = (next.suspendedByIncidents || [])
        .concat(next.suspendedByIncident ? [next.suspendedByIncident] : []);
      if (next.suspendedByIncidents.indexOf(incident.id) < 0)
        next.suspendedByIncidents.push(incident.id);
      delete next.suspendedByIncident;
      return next;
    });
    return { incident: incident, grants: suspended,
      note: "affected authority suspended; evidence preserved; nothing concealed" };
  }
  function closeIncident(incident, resolution, grants, opts) {
    resolution = resolution || {}; opts = opts || {};
    if (text(resolution.correctiveAction).length < 12)
      throw new Error("corrective action required to close incident");
    if (resolution.recurrenceTestPassed !== true)
      throw new Error("recurrence test must pass before incident closes");
    if (opts.owner !== true) throw new Error("only the owner closes an incident / lifts suspension");
    if (!incident || incident.status !== "contained" || !text(incident.id) ||
        isNaN(Date.parse(incident.declaredAt || "")) || !text(incident.evidenceHash))
      throw new Error("incident record invalid or not contained: close refused");
    var next = clone(incident);
    next.status = "closed"; next.correctiveAction = text(resolution.correctiveAction);
    next.recurrenceTest = "passed"; next.closedAt = opts.now || new Date().toISOString();
    var lifted = (grants || []).map(function (g) {
      var n = clone(g);
      n.suspendedByIncidents = (n.suspendedByIncidents || [])
        .filter(function (id) { return id !== incident.id; });
      if (n.suspendedByIncident === incident.id) delete n.suspendedByIncident;
      return n;
    });
    return { incident: next, grants: lifted };
  }

  /* 7. Acceptance: self-review can never mark VERIFIED */
  function acceptanceGate(evidence) {
    evidence = evidence || {};
    var required = ["backupRestoreTested", "corruptionDetection", "selfCriticism",
      "leastPrivilege", "resourceBudgets", "reversibility", "incidentFailSafe"];
    var missing = required.filter(function (k) { return evidence[k] !== true; });
    var independent = evidence.independentAuditor === true &&
      text(evidence.auditorId) && text(evidence.auditorId) !== text(evidence.implementerId);
    if (missing.length)
      return { status: "FAILED", missing: missing,
        note: "stewardship criteria unmet; autonomy must not expand" };
    // This module cannot distinguish a real auditor from a self-asserted
    // string, so it never emits VERIFIED. Independent verification is
    // recorded externally by the auditor, not self-awarded here.
    return { status: "IMPLEMENTED — UNVERIFIED", missing: [],
      auditorClaimRecorded: independent,
      note: independent
        ? "auditor claim recorded; VERIFIED status must be awarded externally, never by this gate"
        : "same-model/self review only; not independent verification" };
  }

  var SPEC = Object.freeze({ version: VERSION, mechanism: true,
    demonstratedOnRealRecords: false, ratingEffect: "none",
    protectedScopes: Object.freeze(PROTECTED.slice()),
    grantableScopes: Object.freeze(GRANTABLE.slice()),
    honestLimits: Object.freeze([
      "Hashes are tamper-evidence, not cryptography or external anchoring.",
      "Secret-field refusal is name-based; it cannot detect every secret.",
      "Authority records are local and self-asserted until externally anchored.",
      "Self-criticism downgrades only; surviving it is not proof of correctness.",
      "Acceptance VERIFIED requires a genuinely independent auditor; identity here is self-asserted.",
      "A backup file persists nothing until the owner downloads and keeps it; the page cannot confirm the file was saved."
    ]) });

  var api = { VERSION: VERSION, SPEC: SPEC, createBackup: createBackup,
    verifyBackup: verifyBackup, testRestore: testRestore,
    restoreBackup: restoreBackup, detectCorruption: detectCorruption,
    exportBackupFile: exportBackupFile, serializeBackupFile: serializeBackupFile,
    parseBackupFile: parseBackupFile, inspectBackupFile: inspectBackupFile,
    restoreBackupFile: restoreBackupFile, restoreWrites: restoreWrites,
    MAX_BACKUP_FILE_CHARS: MAX_BACKUP_FILE_CHARS,
    selfCriticize: selfCriticize, grantAuthority: grantAuthority,
    revokeAuthority: revokeAuthority, checkAuthority: checkAuthority,
    assessResources: assessResources, declareIncident: declareIncident,
    closeIncident: closeIncident, acceptanceGate: acceptanceGate };
  Object.freeze(api);
  root.ApexStewardship = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
