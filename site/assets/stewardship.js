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
  var nodeAtomic = null;
  if (typeof module !== "undefined" && module.exports &&
      typeof require === "function") {
    try { nodeAtomic = require("./atomic-store.js"); } catch (e) { nodeAtomic = null; }
  }
  function atomicMod() { return nodeAtomic || root.ApexAtomicStore || null; }
  var PROTECTED = ["deploy", "publish", "spend", "credentials",
    "permissions", "destroy-history", "change-frozen-scoring"];
  var GRANTABLE = ["investigate", "draft", "test", "backup",
    "restore-test", "monitor", "propose-improvement"];
  var SECRET_KEY = /(secret|password|passwd|passphrase|\bpwd\b|api[\s_-]?key|private[\s_-]?key|token|bearer|authorization|cookie|session|credential|seed|mnemonic)/i;
  /* Secret-like content inside string values (incl. __corruptRaw bytes):
     a secret label with an assigned value, or a named secret phrase.
     Bare prose mentions ("token launch", "seed funding") do not match. */
  var SECRET_STRING = /(\b(?:api[\s_-]?key|private[\s_-]?key|password|passwd|passphrase|secret|token|seed|mnemonic|cookie|session|credentials?|authorization)\b\s*["']?\s*[:=]|\b(?:seed|mnemonic)\s+phrase\b|\b(?:mnemonic|seed|passphrase|password)\s+is\s+\S|\b(?:token|secret|credentials?|cookie|session)\s+is\s+(?:["'][^"']+["']|\S*\d\S*)|\b(?:access|refresh|auth|bearer|session)\s+token\b|\bsession\s+cookie\b|\bclient\s+secret\b|\bbearer\s+[A-Za-z0-9._-]{8,}|\bsk-[A-Za-z0-9]{16,}|-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----)/i;
  var MAX_NESTING_DEPTH = 200;

  function text(v) { return String(v == null ? "" : v).trim(); }
  function clone(v) {
    try { return JSON.parse(JSON.stringify(v)); }
    catch (e) { throw new Error("value refused: not JSON-cloneable (" + e.message + ")"); }
  }
  function assertDepth(v) { // iterative: deep input refused cleanly, no stack overflow
    var stack = [[v, 0]], seen = new Set();
    while (stack.length) {
      var item = stack.pop(), cur = item[0], depth = item[1];
      if (!cur || typeof cur !== "object") continue;
      if (depth > MAX_NESTING_DEPTH)
        throw new Error("nesting too deep refused (over " + MAX_NESTING_DEPTH + " levels)");
      if (seen.has(cur)) continue;
      seen.add(cur);
      Object.keys(cur).forEach(function (k) { stack.push([cur[k], depth + 1]); });
    }
  }
  /* Single-read snapshot of plain data: getters fire once, so the bytes
     verified are the bytes serialized/restored (no getter TOCTOU).
     Non-plain values pass through by reference so canonical() still
     refuses them. */
  function snapshotValue(v, depth, ancestors) {
    depth = depth || 0; ancestors = ancestors || [];
    if (depth > MAX_NESTING_DEPTH)
      throw new Error("nesting too deep refused (over " + MAX_NESTING_DEPTH + " levels)");
    if (!v || typeof v !== "object") return v;
    if (ancestors.indexOf(v) >= 0) throw new Error("circular value refused");
    if (!Array.isArray(v)) {
      var proto = Object.getPrototypeOf(v);
      if (proto !== Object.prototype && proto !== null) return v;
    }
    ancestors.push(v);
    var out = Array.isArray(v) ? [] : {};
    Object.keys(v).forEach(function (k) {
      out[k] = snapshotValue(v[k], depth + 1, ancestors);
    });
    ancestors.pop();
    return out;
  }
  function isReadErrorStore(s) {
    return !!(s && typeof s === "object" && !Array.isArray(s) &&
      Object.keys(s).length === 1 && "__readError" in s);
  }
  function isCorruptRawStore(s) {
    return !!(s && typeof s === "object" && !Array.isArray(s) &&
      Object.keys(s).length === 1 && typeof s.__corruptRaw === "string");
  }
  function canonical(v, seen, depth) {
    depth = depth || 0;
    if (depth > MAX_NESTING_DEPTH)
      throw new Error("nesting too deep refused (over " + MAX_NESTING_DEPTH + " levels)");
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
      out = "[" + v.map(function (x) { return canonical(x, seen, depth + 1); }).join(",") + "]";
    } else {
      out = "{" + Object.keys(v).sort().map(function (k) {
        if (v[k] === undefined) throw new Error("undefined value refused: " + k);
        return JSON.stringify(k) + ":" + canonical(v[k], seen, depth + 1);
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
  function findSecretKeys(v, path, found, depth) {
    depth = depth || 0;
    if (depth > MAX_NESTING_DEPTH)
      throw new Error("nesting too deep refused (over " + MAX_NESTING_DEPTH + " levels)");
    if (typeof v === "string") {
      var unescaped = v.replace(/\\u([0-9a-fA-F]{4})/g, function (m, h) {
        return String.fromCharCode(parseInt(h, 16)); });
      if (SECRET_STRING.test(v) || SECRET_STRING.test(unescaped))
        found.push(path || "(string value)");
      return found;
    }
    if (!v || typeof v !== "object") return found;
    Object.keys(v).forEach(function (k) {
      var p = path ? path + "." + k : k;
      if (SECRET_KEY.test(k) && text(v[k])) found.push(p);
      else findSecretKeys(v[k], p, found, depth + 1);
    });
    return found;
  }

  /* 1. Continuity: backup, corruption detection, tested restore.
     Absence representation (Milestone A15): a backup may carry an
     optional top-level `absentStores` list — store names recorded
     as NOT EXISTING when the backup was taken. Restoring such a
     backup DELETES those live keys (value:null writes), instead of
     leaving whatever a later restore created in place. This is what
     makes restore-then-rollback exact: the rollback snapshot taken
     before an overwrite records every touched store that was absent
     live, so rolling back removes stores the restore created.
     Ordinary backups record no absences (field omitted, byte-for-byte
     the pre-A15 format) and leave unlisted stores as-is; absence is
     only ever recorded explicitly (rollback capture, or a caller
     passing opts.absentStores). Pre-A15 backups have no field and
     still parse/verify/restore, with absentStores = []. The list is
     covered by the integrity tag whenever present, must be sorted,
     unique, non-empty strings disjoint from stores/manifest, and an
     absence-only backup (no stores, only recorded absences — the
     rollback of a restore onto empty live state) is valid. */
  function normalizeAbsentStores(input, stores) {
    if (input == null) return [];
    input = snapshotValue(input); // getters fire once: checked == stored
    if (!Array.isArray(input))
      throw new Error("absentStores must be an array of store names");
    var seen = Object.create(null), out = [];
    input.forEach(function (n) {
      if (typeof n !== "string" || !n)
        throw new Error("absentStores entries must be non-empty store names");
      if (seen[n]) throw new Error("absentStores has duplicate store: " + n);
      seen[n] = 1;
      if (stores && Object.prototype.hasOwnProperty.call(stores, n))
        throw new Error("store recorded both present and absent: " + n);
      out.push(n);
    });
    return out.sort();
  }
  function backupAbsentStores(backup) {
    return backup && Array.isArray(backup.absentStores)
      ? backup.absentStores.slice() : [];
  }
  function integrityTag(createdAt, manifest, absentStores) {
    /* No recorded absences: the exact pre-A15 tag input, so old
       backups verify and new no-absence backups stay old-format.
       With absences, the list is inside the tag: stripping or
       editing it breaks the tag instead of silently turning a
       deletion into a leave-as-is. */
    return absentStores && absentStores.length
      ? hash(canonical({ createdAt: createdAt, manifest: manifest,
          absentStores: absentStores }))
      : hash(canonical({ createdAt: createdAt, manifest: manifest }));
  }
  function createBackup(stores, opts) {
    opts = opts || {};
    if (!stores || typeof stores !== "object" || Array.isArray(stores))
      throw new Error("stores object required");
    stores = snapshotValue(stores); // getters fire once: scanned == stored
    var names = Object.keys(stores).sort();
    var absentStores = normalizeAbsentStores(opts.absentStores, stores);
    if (!names.length && !absentStores.length)
      throw new Error("backup of nothing refused");
    assertDepth(stores);
    stores = clone(stores);
    /* A read-error placeholder is not data and can never be restored;
       refuse here so no export or rollback snapshot is unrestorable. */
    var readErrors = names.filter(function (n) { return isReadErrorStore(stores[n]); });
    if (readErrors.length)
      throw new Error("backup refused: store(s) " + readErrors.join(", ") +
        " hold a read-error placeholder, not backed-up data (unrestorable)");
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
    if (absentStores.length) backup.absentStores = absentStores;
    backup.integrity = integrityTag(createdAt, manifest, absentStores);
    return backup;
  }
  function verifyBackup(backup) {
    var problems = [];
    if (!backup || typeof backup !== "object" || Array.isArray(backup))
      return { ok: false, problems: ["backup is not an object"] };
    try { backup = snapshotValue(backup); } // verified bytes are one snapshot
    catch (e) { return { ok: false, problems: [e.message] }; }
    if (backup.version !== VERSION) return { ok: false, problems: ["unknown backup version"] };
    if (typeof backup.createdAt !== "string" || isNaN(Date.parse(backup.createdAt)))
      problems.push("createdAt unparseable");
    var manifestOk = backup.manifest && typeof backup.manifest === "object" &&
      !Array.isArray(backup.manifest);
    var storesOk = backup.stores && typeof backup.stores === "object" &&
      !Array.isArray(backup.stores);
    if (!manifestOk) problems.push("manifest is not an object");
    if (!storesOk) problems.push("stores is not an object");
    var manifest = manifestOk ? backup.manifest : {};
    var stores = storesOk ? backup.stores : {};
    var names = Object.keys(manifest).sort();
    /* absentStores is optional (absent = pre-A15 backup, no recorded
       absences). When present it must be in the exact canonical form
       createBackup emits: non-empty, sorted, unique, non-empty
       strings, disjoint from stores and manifest. */
    var hasAbsent = Object.prototype.hasOwnProperty.call(backup, "absentStores");
    var absentStores = [];
    if (hasAbsent) {
      if (!Array.isArray(backup.absentStores) || !backup.absentStores.length)
        problems.push("absentStores must be a non-empty array when present");
      else {
        absentStores = backup.absentStores;
        var seenAbsent = Object.create(null);
        absentStores.forEach(function (n) {
          if (typeof n !== "string" || !n) {
            problems.push("absentStores entry is not a store name"); return;
          }
          if (seenAbsent[n])
            problems.push("absentStores has duplicate store: " + n);
          seenAbsent[n] = 1;
          if (Object.prototype.hasOwnProperty.call(stores, n) ||
              Object.prototype.hasOwnProperty.call(manifest, n))
            problems.push("store recorded both present and absent: " + n);
        });
        try {
          var sortedAbsent = absentStores.slice().sort();
          if (canonical(absentStores) !== canonical(sortedAbsent))
            problems.push("absentStores is not sorted");
        } catch (e) { problems.push("absentStores is not canonical: " + e.message); }
      }
    }
    if (!names.length && !absentStores.length)
      problems.push("empty manifest");
    names.forEach(function (n) {
      var entry = manifest[n];
      if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
          typeof entry.hash !== "string" ||
          typeof entry.count !== "number" || !isFinite(entry.count) ||
          entry.count < 0 || Math.floor(entry.count) !== entry.count) {
        problems.push("manifest entry malformed for store: " + n); return;
      }
      if (!(n in stores)) { problems.push("missing store: " + n); return; }
      if (isReadErrorStore(stores[n]))
        problems.push("store " + n + " holds a read-error placeholder, not backed-up data (unrestorable)");
      var actual;
      try { actual = hash(canonical(stores[n])); }
      catch (e) { problems.push("unhashable store " + n + ": " + e.message); return; }
      if (actual !== entry.hash) problems.push("corruption detected in store: " + n);
      var count = Array.isArray(stores[n]) ? stores[n].length : 1;
      if (count !== entry.count) problems.push("count mismatch in store: " + n);
    });
    Object.keys(stores).forEach(function (n) {
      if (!(n in manifest)) problems.push("unmanifested store: " + n);
    });
    try {
      /* Present-but-malformed absentStores still goes into the tag
         input, so it cannot pass by being ignored here. */
      var expect = hasAbsent
        ? hash(canonical({ createdAt: backup.createdAt, manifest: manifest,
            absentStores: backup.absentStores }))
        : integrityTag(backup.createdAt, manifest, []);
      if (backup.integrity !== expect) problems.push("backup integrity tag mismatch");
    } catch (e) { problems.push("unhashable manifest: " + e.message); }
    try {
      if (findSecretKeys(stores, "", []).length)
        problems.push("secret-like fields present in backup");
    } catch (e) { problems.push(e.message); }
    return { ok: problems.length === 0, problems: problems };
  }
  function testRestore(backup) { // dry-run: restoration tested, not asserted
    try { backup = snapshotValue(backup); }
    catch (e) { return { ok: false, problems: [e.message], restoredStores: 0,
      absentStores: [] }; }
    var v = verifyBackup(backup);
    if (!v.ok) return { ok: false, problems: v.problems, restoredStores: 0,
      absentStores: backupAbsentStores(backup) };
    var sandbox = clone(backup.stores); // isolated; live state untouched
    var absentStores = backupAbsentStores(backup);
    var recheck = createBackup(sandbox,
      { now: backup.createdAt, absentStores: absentStores });
    var match = canonical(recheck.manifest) === canonical(backup.manifest) &&
      canonical(backupAbsentStores(recheck)) === canonical(absentStores);
    return { ok: match, problems: match ? [] : ["restored manifest differs from backup"],
      restoredStores: Object.keys(sandbox).length,
      absentStores: absentStores,
      totalRecords: Object.keys(sandbox).reduce(function (a, n) {
        return a + (Array.isArray(sandbox[n]) ? sandbox[n].length : 1); }, 0) };
  }
  function restoreBackup(backup, currentStores, opts) {
    opts = opts || {};
    if (opts.ownerApproved !== true)
      throw new Error("restore requires explicit owner approval");
    backup = snapshotValue(backup); // tested bytes are the restored bytes
    var t = testRestore(backup);
    if (!t.ok) // never sacrifice integrity to make recovery appear successful
      throw new Error("restore refused, backup failed verification: " + t.problems.join("; "));
    var absentStores = backupAbsentStores(backup);
    /* Rollback capture (A15): currentStores is the caller's snapshot
       of live state — an empty object means "known empty", not
       "unknown", so it still yields a rollback (absence-only when
       nothing was present). Only null/undefined means no snapshot
       was supplied and no rollback can be claimed. The rollback
       records as absent every store this restore touches (present
       in the backup or recorded absent there) that is absent from
       the snapshot, so restoring the rollback removes stores this
       restore created instead of leaving them behind. Stores the
       restore does not touch keep the existing semantics: present
       ones are in the rollback snapshot, absent ones are not
       recorded and are left as-is by a rollback. */
    var rollback = null;
    if (currentStores != null) {
      var current = snapshotValue(currentStores);
      if (!current || typeof current !== "object" || Array.isArray(current))
        throw new Error("stores object required");
      var touched = Object.keys(backup.stores).concat(absentStores);
      var rollbackAbsent = touched.filter(function (n) {
        return !Object.prototype.hasOwnProperty.call(current, n);
      });
      rollback = createBackup(current,
        { now: opts.now, absentStores: rollbackAbsent });
    }
    return { restored: clone(backup.stores), absentStores: absentStores,
      rollbackSnapshot: rollback,
      restoredAt: opts.now || new Date().toISOString() };
  }
  function detectCorruption(stores, manifest, absentStores) {
    var problems = [];
    var absent = Array.isArray(absentStores) ? absentStores : [];
    if (!manifest || typeof manifest !== "object" ||
        (!Object.keys(manifest).length && !absent.length))
      return { ok: false, problems: ["manifest missing or empty: corruption check cannot pass"] };
    absent.forEach(function (n) {
      if (stores && Object.prototype.hasOwnProperty.call(stores, n))
        problems.push("store recorded absent is present: " + n);
      if (Object.prototype.hasOwnProperty.call(manifest, n))
        problems.push("store recorded both present and absent: " + n);
    });
    Object.keys(stores || {}).forEach(function (n) {
      if (!(n in manifest) && absent.indexOf(n) < 0)
        problems.push("unmanifested store: " + n);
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
     allowlist and/or allowedStoreNamePredicate is given — the
     predicate covers backup-only quarantine/corrupt keys a static
     list cannot enumerate), or read-error placeholders. Overwrite
     requires explicit owner approval and yields a rollback
     snapshot first.
     File shape is the pre-A15 five fields, plus `absentStores` only
     when recorded absences exist (A15); both shapes parse, anything
     else is refused. Recorded-absent names pass the same
     allowlist/predicate as present stores — a backup must never
     delete a key outside it. */
  var MAX_BACKUP_FILE_CHARS = 16 * 1024 * 1024;
  var BACKUP_FILE_KEYS = ["version", "createdAt", "manifest", "stores", "integrity"];
  var BACKUP_FILE_KEYS_WITH_ABSENT = BACKUP_FILE_KEYS.concat(["absentStores"]);
  function backupFileKeysOk(keys) {
    var sorted = keys.slice().sort();
    return canonical(sorted) === canonical(BACKUP_FILE_KEYS.slice().sort()) ||
      canonical(sorted) ===
        canonical(BACKUP_FILE_KEYS_WITH_ABSENT.slice().sort());
  }
  /* Hashes prove internal consistency only. They are not a signature:
     anyone can create a hash-valid file, so a matching hash says
     nothing about who made the file or whether it is genuine. */
  var AUTHENTICITY_CAVEAT = "not authenticated: hashes prove only internal " +
    "consistency (contents match the manifest), not who created this file " +
    "or that it is genuine — anyone can create a hash-valid file. Only " +
    "restore a backup file you created yourself and kept.";
  /* Known-store shapes, warning-only: a mismatch is flagged for the
     owner before overwrite, never silently accepted, but a legitimate
     future shape change is not hard-blocked by this table. */
  var EXPECTED_ARRAY_STORES = ["oddity-intelligence-signals-v1",
    "oddity-intelligence-vault-v1", "apexvoidx-unknowns-register-v1",
    "apexvoidx.native-store.v1", "oddity-console-scanner-history-v1"];
  /* CE assessment store (A11) is a state object
     {version, schema, claims} — see ce-assessment-store.js.
     Platform store (A17) is a state object {schemaVersion,
     version, claims, evidence, assessments, reviews} — see
     platform-flow.js; the structural check below mirrors that
     loader's exact refusal criteria. Learning-experiment store
     (A23) is an envelope {kind, version, entries, integrityHash}
     — see learning-experiment.js parseStore; the structural check
     mirrors its envelope refusal criteria (exact fields, kind,
     version, entries list within cap, hex integrityHash). Deep
     entry/hash validation stays the loader's job: a structurally
     plausible but tampered envelope draws no warning here and is
     still refused whole on load. Three-role pipeline store (A24)
     is an envelope {kind, version, actors, artifact,
     artifactHash, checks, stages, integrityHash} — see
     three-role.js parsePipeline; the structural check mirrors its
     envelope refusal criteria (exact fields, kind, version,
     actors/stages objects, artifact/artifactHash/checks null-
     coupling, hex integrityHash). Deep seal/hash/check validation
     stays the loader's job: a structurally plausible but tampered
     envelope draws no warning here and is still quarantined and
     refused whole on load by three-role-store.js. */
  var EXPECTED_OBJECT_STORES = ["apexvoidx.aci.v1",
    "apexvoidx-ce-assessments-v1", "apexvoidx-platform-v1",
    "apexvoidx-learning-experiment-store-v1",
    "apexvoidx-three-role-pipeline-v1",
    "apexvoidx-clr-ledger-v1", "apexvoidx-clr-pin-v1",
    "apexvoidx-clr-sentinel-v1"];
  var CE_ASSESSMENTS_KEY = "apexvoidx-ce-assessments-v1";
  var CE_ASSESSMENTS_SCHEMA = "apexvoidx.ce-assessments.v1";
  var PLATFORM_KEY = "apexvoidx-platform-v1";
  var PLATFORM_SCHEMA_VERSION = "apexvoidx.core.v1";
  var LEARNING_EXPERIMENT_KEY = "apexvoidx-learning-experiment-store-v1";
  var LEARNING_EXPERIMENT_KIND = "apexvoidx-learning-experiment-store";
  var LEARNING_EXPERIMENT_VERSION = "learning-experiment-v1";
  var LEARNING_EXPERIMENT_MAX_ENTRIES = 10000;
  var THREE_ROLE_KEY = "apexvoidx-three-role-pipeline-v1";
  var THREE_ROLE_KIND = "apexvoidx-three-role-pipeline";
  var THREE_ROLE_VERSION = "three-role-v1";
  var THREE_ROLE_ROLES = ["discoverer", "investigator", "verifier"];
  /* Quarantine/corrupt keys producers can create (Step 1 recon B):
     CE / unknowns / prediction / platform / learning-experiment /
     three-role / native-store / ACI numbered slots (".corrupt",
     then ".corrupt.2" .. ".corrupt.100"; ".corrupt.1" never — the
     native-store and ACI bases are dotted, so their dots are
     escaped, never wildcards), timestamped learning quarantine
     ("<vault|learning|aci>.quarantine.<14-digit timestamp>[.n]",
     mirroring atomic-store.js LEARNING_QUARANTINE_RE exactly), and
     two exact legacy preservation keys (no suffix pattern: a
     suffixed lookalike is unknown and refused). Atomic-store owns
     the static inventory; this copy drives preview warnings AND,
     when a caller passes it (or atomic isKnownStoreName) as
     opts.allowedStoreNamePredicate, restore acceptance for
     backup-only keys a static allowlist cannot enumerate (a
     timestamped learning-quarantine key created in another
     browser). Every pattern is anchored: traversal, prefix/suffix
     smuggling and unknown bases never match. */
  var CE_QUARANTINE_RE =
    /^apexvoidx-ce-assessments-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var UNKNOWNS_QUARANTINE_RE =
    /^apexvoidx-unknowns-register-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var PREDICTION_QUARANTINE_RE =
    /^apexvoidx-prediction-(?:ledger|resolutions)-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var PLATFORM_QUARANTINE_RE =
    /^apexvoidx-platform-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var LEARNING_EXPERIMENT_QUARANTINE_RE =
    /^apexvoidx-learning-experiment-store-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var THREE_ROLE_QUARANTINE_RE =
    /^apexvoidx-three-role-pipeline-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var NATIVE_STORE_QUARANTINE_RE =
    /^apexvoidx\.native-store\.v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var ACI_QUARANTINE_RE =
    /^apexvoidx\.aci\.v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var CLR_QUARANTINE_RE =
    /^apexvoidx-clr-(?:ledger|pin|sentinel)-v1\.corrupt(?:\.(?:[2-9]|[1-9][0-9]|100))?$/;
  var LEARNING_QUARANTINE_RE =
    /^(?:oddity-intelligence-vault-v1|oddity-learning-v1|apexvoidx\.aci\.v1)\.quarantine\.[0-9]{14}(?:\.[1-9][0-9]*)?$/;
  var LEGACY_PRESERVATION_KEYS = ["apexvoidx-clr-ledger-v1-quarantine",
    "apexvoidx.aci.v1.corrupt-backup"];
  function isCeQuarantineKey(name) {
    return typeof name === "string" && CE_QUARANTINE_RE.test(name);
  }
  function isUnknownsQuarantineKey(name) {
    return typeof name === "string" && UNKNOWNS_QUARANTINE_RE.test(name);
  }
  function isPredictionQuarantineKey(name) {
    return typeof name === "string" && PREDICTION_QUARANTINE_RE.test(name);
  }
  function isPlatformQuarantineKey(name) {
    return typeof name === "string" && PLATFORM_QUARANTINE_RE.test(name);
  }
  function isLearningExperimentQuarantineKey(name) {
    return typeof name === "string" &&
      LEARNING_EXPERIMENT_QUARANTINE_RE.test(name);
  }
  function isThreeRoleQuarantineKey(name) {
    return typeof name === "string" &&
      THREE_ROLE_QUARANTINE_RE.test(name);
  }
  function isNativeStoreQuarantineKey(name) {
    return typeof name === "string" &&
      NATIVE_STORE_QUARANTINE_RE.test(name);
  }
  function isAciQuarantineKey(name) {
    return typeof name === "string" && ACI_QUARANTINE_RE.test(name);
  }
  function isClrQuarantineKey(name) {
    return typeof name === "string" && CLR_QUARANTINE_RE.test(name);
  }
  function isLearningQuarantineKey(name) {
    return typeof name === "string" &&
      LEARNING_QUARANTINE_RE.test(name);
  }
  function isLegacyPreservationKey(name) {
    return LEGACY_PRESERVATION_KEYS.indexOf(name) >= 0;
  }
  function isQuarantineKey(name) {
    return isCeQuarantineKey(name) || isUnknownsQuarantineKey(name) ||
      isPredictionQuarantineKey(name) || isPlatformQuarantineKey(name) ||
      isLearningExperimentQuarantineKey(name) ||
      isThreeRoleQuarantineKey(name) ||
      isNativeStoreQuarantineKey(name) || isAciQuarantineKey(name) ||
      isClrQuarantineKey(name) ||
      isLearningQuarantineKey(name) || isLegacyPreservationKey(name);
  }
  function quarantineLabel(name) {
    return isCeQuarantineKey(name) ? "CE assessment quarantine"
      : isPredictionQuarantineKey(name) ? "prediction ledger quarantine"
      : isPlatformQuarantineKey(name) ? "platform quarantine"
      : isLearningExperimentQuarantineKey(name)
        ? "learning-experiment quarantine"
      : isThreeRoleQuarantineKey(name) ? "three-role quarantine"
      : isNativeStoreQuarantineKey(name) ? "native-store quarantine"
      : isLearningQuarantineKey(name) ? "learning quarantine"
      : isAciQuarantineKey(name) ? "ACI quarantine"
      : isClrQuarantineKey(name) ? "CLR quarantine"
      : isLegacyPreservationKey(name) ? "legacy quarantine"
      : "unknowns register quarantine";
  }
  /* Hard shape gate applied under any allowlist/predicate: even a
     permissive caller predicate (e.g. () => true) can never make a
     traversal or prototype-polluting name restorable. No legitimate
     store name contains whitespace, a slash/backslash, a control
     character, a leading/trailing dot or consecutive dots. */
  function isSafeStoreName(name) {
    return typeof name === "string" && !!name &&
      name !== "__proto__" && name !== "constructor" &&
      name !== "prototype" &&
      !/[\s\/\\\u0000-\u001f\u007f]/.test(name) &&
      name.charAt(0) !== "." &&
      name.charAt(name.length - 1) !== "." &&
      name.indexOf("..") < 0;
  }
  /* Allowlist opts (Step 1 recon B): opts.allowedStoreNames (static
     array, as before) and/or opts.allowedStoreNamePredicate
     (function name -> exactly true) are a union. The predicate is
     how backup-only quarantine/corrupt keys — timestamped learning
     quarantine above all — become restorable without enumerating
     them statically; pass isQuarantineKey above or atomic-store
     isKnownStoreName. Fail-closed throughout: a non-function
     predicate, a predicate that throws, or a truthy-but-not-true
     return never allows a name. Neither opt given preserves the
     historical no-allowlist behaviour for internal callers. */
  function hasStoreAllowlist(opts) {
    return !!opts && (opts.allowedStoreNames != null ||
      opts.allowedStoreNamePredicate != null);
  }
  function validateStoreAllowlist(opts) {
    if (opts.allowedStoreNames != null &&
        (!Array.isArray(opts.allowedStoreNames) ||
         !opts.allowedStoreNames.length))
      throw new Error("allowedStoreNames must be a non-empty array when given");
    if (opts.allowedStoreNamePredicate != null &&
        typeof opts.allowedStoreNamePredicate !== "function")
      throw new Error("allowedStoreNamePredicate must be a function when given");
  }
  function storeNameAllowed(name, opts) {
    if (!isSafeStoreName(name)) return false;
    if (Array.isArray(opts.allowedStoreNames) &&
        opts.allowedStoreNames.indexOf(name) >= 0) return true;
    if (typeof opts.allowedStoreNamePredicate === "function") {
      var verdict;
      try { verdict = opts.allowedStoreNamePredicate(name); }
      catch (e) {
        throw new Error("restore refused: allowedStoreNamePredicate " +
          "failed for store " + name + " (" +
          (e && e.message ? e.message : String(e)) +
          "); failing closed, nothing allowed on a predicate error");
      }
      return verdict === true;
    }
    return false;
  }
  function looksLikeCeStore(s) {
    return !!(s && typeof s === "object" && !Array.isArray(s) &&
      typeof s.version === "string" && s.schema === CE_ASSESSMENTS_SCHEMA &&
      s.claims && typeof s.claims === "object" && !Array.isArray(s.claims));
  }
  function looksLikeLearningExperimentStore(s) {
    if (!s || typeof s !== "object" || Array.isArray(s)) return false;
    var keys = Object.keys(s).sort();
    return canonical(keys) === canonical(
        ["entries", "integrityHash", "kind", "version"]) &&
      s.kind === LEARNING_EXPERIMENT_KIND &&
      s.version === LEARNING_EXPERIMENT_VERSION &&
      Array.isArray(s.entries) &&
      s.entries.length <= LEARNING_EXPERIMENT_MAX_ENTRIES &&
      typeof s.integrityHash === "string" &&
      /^[0-9a-f]{64}$/.test(s.integrityHash);
  }
  function looksLikeThreeRoleStore(s) {
    if (!s || typeof s !== "object" || Array.isArray(s)) return false;
    var keys = Object.keys(s).sort();
    if (canonical(keys) !== canonical(
        ["actors", "artifact", "artifactHash", "checks",
         "integrityHash", "kind", "stages", "version"]) ||
        s.kind !== THREE_ROLE_KIND ||
        s.version !== THREE_ROLE_VERSION ||
        !s.actors || typeof s.actors !== "object" ||
        Array.isArray(s.actors) ||
        !s.stages || typeof s.stages !== "object" ||
        Array.isArray(s.stages) ||
        typeof s.integrityHash !== "string" ||
        !/^[0-9a-f]{64}$/.test(s.integrityHash)) return false;
    /* Stage slots are a sealed prefix of the three roles; any
       other stage key is refused by parsePipeline. */
    var stageKeys = Object.keys(s.stages);
    for (var i = 0; i < stageKeys.length; i++)
      if (THREE_ROLE_ROLES.indexOf(stageKeys[i]) < 0) return false;
    /* Artifact coupling parsePipeline enforces: no artifact means
       no artifactHash/checks; an artifact means a hex artifactHash
       and a checks object. */
    if (s.artifact === null)
      return s.artifactHash === null && s.checks === null;
    return typeof s.artifact === "object" &&
      !Array.isArray(s.artifact) &&
      typeof s.artifactHash === "string" &&
      /^[0-9a-f]{64}$/.test(s.artifactHash) &&
      !!s.checks && typeof s.checks === "object" &&
      !Array.isArray(s.checks);
  }
  function looksLikePlatformStore(s) {
    return !!(s && typeof s === "object" && !Array.isArray(s) &&
      s.schemaVersion === PLATFORM_SCHEMA_VERSION &&
      Array.isArray(s.claims) &&
      Array.isArray(s.evidence) && Array.isArray(s.assessments) &&
      Array.isArray(s.reviews));
  }

  function scanJsonDepth(content) { // string-aware bracket depth, pre-parse
    var depth = 0, max = 0, inString = false, escaped = false;
    for (var i = 0; i < content.length; i++) {
      var c = content[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (c === "\\") escaped = true;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === "{" || c === "[") { depth++; if (depth > max) max = depth; }
      else if (c === "}" || c === "]") depth--;
    }
    return max;
  }
  function findDuplicateKey(content) {
    /* JSON.parse silently keeps the last duplicate key; a file with
       duplicate keys is ambiguous (other parsers may keep the first),
       so refuse it. Runs only on text JSON.parse already accepted.
       Keys are compared decoded, so "stores" vs "stor\u0065s" counts. */
    var stack = [], i = 0;
    while (i < content.length) {
      var c = content[i];
      if (c === '"') {
        var j = i + 1;
        while (j < content.length) {
          if (content[j] === "\\") j += 2;
          else if (content[j] === '"') break;
          else j++;
        }
        var top = stack[stack.length - 1];
        if (top && top.object && top.expectKey) {
          var key;
          try { key = JSON.parse(content.slice(i, j + 1)); }
          catch (e) { key = content.slice(i, j + 1); }
          if (top.keys[key]) return key;
          top.keys[key] = 1;
          top.expectKey = false;
        }
        i = j + 1;
      } else if (c === "{") { stack.push({ object: true, expectKey: true, keys: Object.create(null) }); i++; }
      else if (c === "[") { stack.push({ object: false }); i++; }
      else if (c === "}" || c === "]") { stack.pop(); i++; }
      else if (c === ",") {
        var t2 = stack[stack.length - 1];
        if (t2 && t2.object) t2.expectKey = true;
        i++;
      } else i++;
    }
    return null;
  }
  function storeShape(s) {
    if (isCorruptRawStore(s)) return "corrupt-raw";
    if (isReadErrorStore(s)) return "read-error";
    if (Array.isArray(s)) return "array";
    if (s && typeof s === "object") return "object";
    return "scalar";
  }
  function backupWarnings(backup, opts) {
    opts = opts || {};
    var warnings = [];
    var created = Date.parse(backup.createdAt || "");
    var now = opts.now != null ? Date.parse(opts.now) : Date.now();
    if (isNaN(now)) throw new Error("opts.now must parse");
    if (!isNaN(created) && created > now + 24 * 3600 * 1000)
      warnings.push("createdAt " + backup.createdAt + " is implausibly " +
        "future-dated (over a day ahead): provenance suspect");
    if (!isNaN(created) && created < Date.parse("2020-01-01T00:00:00.000Z"))
      warnings.push("createdAt " + backup.createdAt + " is implausibly old " +
        "(before 2020, predating this project): provenance suspect");
    Object.keys(backup.stores || {}).sort().forEach(function (n) {
      var s = backup.stores[n], shape = storeShape(s);
      if (shape === "corrupt-raw")
        warnings.push("store " + n + " holds corrupt raw bytes: restoring " +
          "overwrites live " + n + " with those exact bytes" +
          (isQuarantineKey(n)
            ? " (" + quarantineLabel(n) + " evidence the store refused)"
            : ""));
      else if (isQuarantineKey(n))
        /* Quarantined bytes may parse as JSON (tampered schema/hash)
           or be a scalar; any shape is plausible evidence here, so
           flag what it is instead of calling the shape implausible. */
        warnings.push("store " + n + " is a " + quarantineLabel(n) +
          " key holding parseable " + shape +
          " data: restoring overwrites live " + n +
          " with quarantined bytes the store refused");
      else if (n === CE_ASSESSMENTS_KEY && shape === "object" &&
          !looksLikeCeStore(s))
        warnings.push("store " + n + " is an object but does not look " +
          "like a CE assessment store (expected version string, schema " +
          CE_ASSESSMENTS_SCHEMA + ", claims object): restoring would " +
          "overwrite live CE assessments with data the CE store will " +
          "quarantine and refuse on load");
      else if (n === PLATFORM_KEY && shape === "object" &&
          !looksLikePlatformStore(s))
        warnings.push("store " + n + " is an object but does not look " +
          "like a platform store (expected schemaVersion " +
          PLATFORM_SCHEMA_VERSION + " and claims/" +
          "evidence/assessments/reviews arrays): restoring would " +
          "overwrite live platform state with data the platform flow " +
          "will quarantine and refuse on load");
      else if (n === LEARNING_EXPERIMENT_KEY && shape === "object" &&
          !looksLikeLearningExperimentStore(s))
        warnings.push("store " + n + " is an object but does not look " +
          "like a learning-experiment store (expected exactly kind " +
          LEARNING_EXPERIMENT_KIND + ", version " +
          LEARNING_EXPERIMENT_VERSION + ", entries array, hex " +
          "integrityHash): restoring would overwrite live " +
          "pre-registrations with data the learning-experiment " +
          "loader will refuse whole on load");
      else if (n === THREE_ROLE_KEY && shape === "object" &&
          !looksLikeThreeRoleStore(s))
        warnings.push("store " + n + " is an object but does not look " +
          "like a three-role pipeline store (expected exactly kind " +
          THREE_ROLE_KIND + ", version " + THREE_ROLE_VERSION +
          ", actors/artifact/artifactHash/checks/stages, hex " +
          "integrityHash): restoring would overwrite the live " +
          "three-role pipeline with data the three-role loader " +
          "will quarantine and refuse whole on load");
      else if (EXPECTED_ARRAY_STORES.indexOf(n) >= 0 && shape !== "array")
        warnings.push("store " + n + " shape is " + shape +
          ", expected a record array for this known store");
      else if (EXPECTED_OBJECT_STORES.indexOf(n) >= 0 && shape !== "object")
        warnings.push("store " + n + " shape is " + shape +
          ", expected a state object for this known store");
      else if (shape === "scalar" && hasStoreAllowlist(opts) &&
          storeNameAllowed(n, opts))
        warnings.push("store " + n + " holds a scalar/null value, not a " +
          "record list or state object: shape implausible for a known store");
    });
    /* Recorded absences delete on restore: flag every one by name so
       the preview/confirm step can never present a rollback file as
       a plain overwrite. */
    backupAbsentStores(backup).forEach(function (n) {
      warnings.push("store " + n + " is recorded absent in this backup: " +
        "restoring DELETES live " + n + " if present (it does not " +
        "leave it as-is)");
    });
    return warnings;
  }

  function backupFilename(createdAt) {
    return "apexvoidx-stewardship-backup-" +
      String(createdAt).replace(/[^0-9A-Za-z]+/g, "-").replace(/^-|-$/g, "") + ".json";
  }
  function serializeBackupFile(backup) {
    /* Snapshot first (getters fire once): the bytes verified and
       restore-tested are exactly the bytes serialized — no TOCTOU
       swap between verification and JSON.stringify. */
    backup = snapshotValue(backup);
    if (!backup || typeof backup !== "object" || Array.isArray(backup) ||
        !backupFileKeysOk(Object.keys(backup)))
      throw new Error("backup file refused: unexpected or missing fields (" +
        (backup && typeof backup === "object"
          ? Object.keys(backup).sort().join(", ") : "not an object") + ")");
    var v = verifyBackup(backup);
    if (!v.ok)
      throw new Error("backup file refused, backup failed verification: " + v.problems.join("; "));
    var t = testRestore(backup);
    if (!t.ok)
      throw new Error("backup file refused, restore test failed: " + t.problems.join("; "));
    var content = JSON.stringify(backup, null, 2) + "\n";
    return { filename: backupFilename(backup.createdAt),
      mimeType: "application/json",
      content: content,
      createdAt: backup.createdAt, totalRecords: t.totalRecords,
      storeNames: Object.keys(backup.stores).sort(),
      absentStoreNames: backupAbsentStores(backup),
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
    if (scanJsonDepth(content) > MAX_NESTING_DEPTH)
      throw new Error("backup file refused: nesting too deep (over " +
        MAX_NESTING_DEPTH + " levels)");
    var backup;
    try { backup = JSON.parse(content); }
    catch (e) { throw new Error("backup file refused: corrupt JSON (" + e.message + ")"); }
    var duplicate = findDuplicateKey(content);
    if (duplicate != null)
      throw new Error("backup file refused: duplicate key \"" + duplicate +
        "\" (ambiguous file; parsers disagree on which value wins)");
    if (!backup || typeof backup !== "object" || Array.isArray(backup))
      throw new Error("backup file refused: top level must be a backup object");
    var keys = Object.keys(backup).sort();
    if (!backupFileKeysOk(keys))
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
    /* Returns present store names; recorded-absent names are
       validated here too (same allowlist/predicate — deleting a key
       outside it is refused exactly like overwriting one, including
       a recorded-absent quarantine key). */
    opts = opts || {};
    var names = Object.keys(backup.stores).sort();
    var absentStores = normalizeAbsentStores(backup.absentStores, backup.stores);
    if (hasStoreAllowlist(opts)) {
      validateStoreAllowlist(opts);
      var unknown = names.concat(absentStores).filter(function (n) {
        return !storeNameAllowed(n, opts); });
      if (unknown.length)
        throw new Error("restore refused: unknown store name(s) not in allowlist: " +
          unknown.join(", "));
    }
    names.forEach(function (n) {
      if (isReadErrorStore(backup.stores[n]))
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
        return { name: n, count: backup.manifest[n].count,
          shape: storeShape(backup.stores[n]),
          corruptRaw: isCorruptRawStore(backup.stores[n]) }; }),
      /* Recorded absences: restoring deletes these live stores.
         Pre-A15 backups preview with an empty list. */
      absentStores: backupAbsentStores(backup),
      totalRecords: names.reduce(function (a, n) { return a + backup.manifest[n].count; }, 0),
      integrity: backup.integrity,
      /* "verified" means internal consistency ONLY (see caveat). */
      verified: true, internallyConsistent: true,
      authenticity: AUTHENTICITY_CAVEAT,
      warnings: backupWarnings(backup, opts),
      note: "preview only; hashes prove internal consistency, not " +
        "authenticity; live state unchanged until owner confirms overwrite" };
  }
  function restoreWrites(restoredStores, opts) {
    /* Map restored stores to storage writes. A lone __corruptRaw
       wrapper restores its original raw bytes; anything else is
       JSON-encoded. opts.absentStores (A15) become delete writes
       {key, value:null} — the atomic-store/CAS delete form — merged
       in key order with the value writes. Executing delete writes
       needs removeItem-capable storage; the CAS path refuses
       pre-write when a needed delete is unsupported. */
    opts = opts || {};
    restoredStores = snapshotValue(restoredStores || {}); // checked == written
    var absentStores = normalizeAbsentStores(opts.absentStores, restoredStores);
    checkRestorable({ stores: restoredStores, absentStores: absentStores }, opts);
    var writes = Object.keys(restoredStores).map(function (n) {
      var s = restoredStores[n];
      var raw = isCorruptRawStore(s);
      var value = raw ? s.__corruptRaw : JSON.stringify(s);
      if (typeof value !== "string")
        throw new Error("restore refused: store " + n + " is not JSON-serializable");
      return { key: n, value: value };
    });
    absentStores.forEach(function (n) {
      writes.push({ key: n, value: null });
    });
    return writes.sort(function (a, b) {
      return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    });
  }
  function restoreBackupFile(content, currentStores, opts) {
    opts = opts || {};
    if (opts.ownerApproved !== true)
      throw new Error("restore-from-file requires explicit owner confirmation before overwrite");
    var backup = parseBackupFile(content); // corrupt/tampered/secret refused here
    checkRestorable(backup, opts);
    var result, writes, rollbackFile = null;
    try {
      /* currentStores {} is a known-empty live state and still gets
         an (absence-only) rollback; only null/undefined claims no
         snapshot and no rollback. */
      result = restoreBackup(backup,
        currentStores == null ? null : currentStores, opts);
      writes = restoreWrites(result.restored,
        { allowedStoreNames: opts.allowedStoreNames,
          allowedStoreNamePredicate: opts.allowedStoreNamePredicate,
          absentStores: result.absentStores });
      if (result.rollbackSnapshot) {
        rollbackFile = serializeBackupFile(result.rollbackSnapshot);
        /* Prove the rollback file itself restores through this same
           path (parse + allowlist incl. recorded absences +
           read-error + writes incl. deletes) BEFORE any overwrite.
           An unrestorable rollback means no restore. */
        var rollbackParsed = parseBackupFile(rollbackFile.content);
        checkRestorable(rollbackParsed, opts);
        restoreWrites(rollbackParsed.stores,
          { allowedStoreNames: opts.allowedStoreNames,
            allowedStoreNamePredicate: opts.allowedStoreNamePredicate,
            absentStores: backupAbsentStores(rollbackParsed) });
      }
    } catch (e) {
      // No restorable rollback snapshot (secret-like or read-error
      // live stores, unknown live store names, ...) means no
      // overwrite: fail safe, name the reason.
      throw new Error("restore-from-file refused before overwrite: " + e.message);
    }
    return { restored: result.restored,
      absentStores: result.absentStores,
      writes: writes,
      rollbackSnapshot: result.rollbackSnapshot,
      rollbackFile: rollbackFile,
      authenticity: AUTHENTICITY_CAVEAT,
      warnings: backupWarnings(backup, opts),
      restoredAt: result.restoredAt, backupCreatedAt: backup.createdAt,
      note: result.rollbackSnapshot
        ? "rollback snapshot held in memory only until downloaded and kept" +
          (backupAbsentStores(result.rollbackSnapshot).length
            ? "; restoring it also removes store(s) recorded absent " +
              "before this restore: " +
              backupAbsentStores(result.rollbackSnapshot).join(", ")
            : "")
        : "no current-state snapshot was supplied, so no rollback snapshot" };
  }

  /* 1c. CAS restore execution (Milestone A12). restoreBackupFile()
     above only PLANS a restore (writes + rollback); executing those
     writes with an unconditional atomicWrite would silently clobber
     a rival tab that wrote after the current-state snapshot. Here
     the snapshot and the CAS expectations come from the SAME single
     reads (collectStores raw), and the writes execute via
     compareAndSwapAll against those exact bytes:
     - a rival write to any restored store after the snapshot refuses
       the whole restore before any write (status
       "conflict-refused"); nothing is overwritten, the rival data
       stands, and the owner may re-confirm against fresh state
       (fresh snapshot + fresh rollback). Restore is an owner-approved
       overwrite, so there is deliberately NO retry-merge: merging a
       rival's newer data into a restore would defeat both.
     - recorded-absent stores (A15) are touched keys exactly like
       present ones: snapshot, CAS expectation, unreadable refusal
       and classification all cover them, and their write is a CAS
       delete (value:null, expected = exact pre-restore bytes or
       null when already absent). A rival creating/modifying a
       store slated for deletion after the snapshot refuses or
       partials the restore with the rival bytes preserved, never
       silently deleted. A present-but-empty ("") touched store is
       captured byte-exactly as __corruptRaw:"" in the rollback, so
       rolling back restores "" rather than deleting the key.
     - a rival write landing mid-batch / after our setItem surfaces
       as a CAS conflict or a post-write verification mismatch; the
       outcome is then classified from a fresh read of every restored
       key, never assumed: all keys hold the backup state (bytes, or
       absence for recorded-absent stores) = "own-landed" (the
       restore is in place despite the conflict, never falsely
       reported NOT restored); some keys hold backup state and
       others hold rival/unchanged bytes = "partial" (rival bytes
       preserved, rollback offered, no blind retry); no key holds
       backup state = "conflict-refused" / "failed".
     - verification read failures yield "uncertain" (or "partial"
       when some keys are known landed): unknown is never reported
       as restored or as cleanly refused.
     Pre-write refusals (no owner approval, corrupt/tampered/secret
     backup, unknown store incl. recorded-absent, unrestorable
     rollback, unreadable live store, storage that cannot delete a
     present recorded-absent store, atomic-store unavailable) throw
     before anything is written. Honest limit: localStorage has no true atomic CAS (see
     atomic-store.js header); a rival write in the snapshot-read to
     setItem window for the LAST written key can still land after
     verification and is invisible until the next read. */
  function restoreBackupToStorage(storage, content, opts) {
    opts = opts || {};
    if (opts.ownerApproved !== true)
      throw new Error("restore-from-file requires explicit owner confirmation before overwrite");
    if (!storage || typeof storage.getItem !== "function" ||
        typeof storage.setItem !== "function")
      throw new Error("storage with getItem/setItem required");
    var atomic = atomicMod();
    if (!atomic || typeof atomic.compareAndSwapAll !== "function" ||
        typeof atomic.collectStores !== "function")
      throw new Error("restore refused before overwrite: atomic-store " +
        "compareAndSwapAll unavailable — refusing an unconditional " +
        "overwrite that could clobber another tab");
    var backup = parseBackupFile(content); // corrupt/tampered/secret refused
    /* Touched = present stores + recorded-absent stores (A15):
       both are snapshot/CAS-guarded, both can be clobbered. */
    var writeNames = checkRestorable(backup, opts)
      .concat(backupAbsentStores(backup));
    /* One snapshot: parsed stores for the rollback AND exact raw
       bytes for the CAS expectations, from the same reads. */
    var collected = atomic.collectStores(storage);
    var currentStores = {};
    Object.keys(collected.stores).forEach(function (k) {
      currentStores[k] = collected.stores[k];
    });
    var expected = Object.create(null);
    var readErrorKeys = (collected.readErrorKeys || []).slice();
    writeNames.forEach(function (name) {
      if (Object.prototype.hasOwnProperty.call(collected.raw, name)) {
        expected[name] = collected.raw[name];
        /* Present-but-empty: collectStores treats "" as missing and
           omits it from stores, but the key EXISTS. Capture it
           byte-exactly so the rollback restores "" instead of
           recording the store absent and deleting it (A15). */
        if (collected.raw[name] === "" &&
            !Object.prototype.hasOwnProperty.call(currentStores, name))
          currentStores[name] = { __corruptRaw: "" };
        return;
      }
      if (readErrorKeys.indexOf(name) >= 0) return; // refused below
      /* Allowlisted write key outside the collected inventory (not a
         discovered quarantine slot): probe it directly so the
         rollback covers exactly what will be overwritten/deleted. */
      var raw;
      try { raw = storage.getItem(name); }
      catch (e) { readErrorKeys.push(name); return; }
      expected[name] = raw == null ? null : String(raw);
      if (raw != null) {
        if (raw === "" ||
            (atomic.isQuarantineKey && atomic.isQuarantineKey(name)))
          currentStores[name] = { __corruptRaw: String(raw) };
        else {
          try { currentStores[name] = JSON.parse(raw); }
          catch (e) { currentStores[name] = { __corruptRaw: String(raw) }; }
        }
      }
    });
    var unreadableWrites = writeNames.filter(function (name) {
      return readErrorKeys.indexOf(name) >= 0;
    });
    if (unreadableWrites.length)
      throw new Error("restore refused before overwrite: live store(s) " +
        unreadableWrites.join(", ") + " could not be read, so their " +
        "current bytes are unknown and cannot be CAS-guarded or " +
        "rolled back; nothing was overwritten");
    /* A recorded-absent store that is present live needs a real
       delete; without removeItem the CAS layer would refuse the
       whole batch anyway — refuse here, pre-write, naming it.
       Already-absent recorded absences are noops and need none. */
    var deletesNeeded = backupAbsentStores(backup).filter(function (name) {
      return expected[name] !== null;
    });
    if (deletesNeeded.length && typeof storage.removeItem !== "function")
      throw new Error("restore refused before overwrite: store(s) " +
        deletesNeeded.join(", ") + " are recorded absent in this " +
        "backup and present live, but this storage cannot delete " +
        "keys (no removeItem); nothing was overwritten");
    /* Plans writes + proves a restorable rollback from the snapshot
       before any write; throws (pre-write) when it cannot. */
    var result = restoreBackupFile(content, currentStores, opts);
    var specs = result.writes.map(function (w) {
      return { key: w.key, value: w.value,
        expected: Object.prototype.hasOwnProperty.call(expected, w.key)
          ? expected[w.key] : null };
    });
    var cas = atomic.compareAndSwapAll(storage, specs);
    /* Classify from fresh reads, whatever CAS reported. */
    var landedKeys = [], notLandedKeys = [], rivalKeys = [],
        unchangedKeys = [], verifyReadErrors = [];
    specs.forEach(function (spec) {
      var cur;
      try { cur = storage.getItem(spec.key); }
      catch (e) { verifyReadErrors.push(spec.key); return; }
      cur = cur == null ? null : String(cur);
      if (cur === spec.value) {
        if (spec.value !== spec.expected) landedKeys.push(spec.key);
      } else {
        notLandedKeys.push(spec.key);
        if (cur === spec.expected) unchangedKeys.push(spec.key);
        else rivalKeys.push(spec.key);
      }
    });
    var casConflictKeys = [];
    (cas.conflicts || []).forEach(function (c) {
      if (c && c.key && casConflictKeys.indexOf(c.key) < 0)
        casConflictKeys.push(c.key);
    });
    if (cas.conflict && cas.key && casConflictKeys.indexOf(cas.key) < 0)
      casConflictKeys.push(cas.key);
    rivalKeys.forEach(function (k) {
      if (casConflictKeys.indexOf(k) < 0) casConflictKeys.push(k);
    });
    var status, note;
    if (!notLandedKeys.length && !verifyReadErrors.length) {
      if (cas.ok) {
        status = "restored";
        note = "every restored store verified holding the backup state " +
          "(recorded-absent stores removed)";
      } else {
        status = "own-landed";
        note = "a concurrent write conflicted with the restore, but " +
          "verification shows every restored store already holds the " +
          "backup state (the restore landed; it is not reported as failed)";
      }
    } else if (landedKeys.length || (cas.ok && rivalKeys.length)) {
      status = "partial";
      note = "restore partially applied: " +
        (landedKeys.length ? landedKeys.join(", ") + " hold backup state; "
          : "no store was changed by the restore; ") +
        notLandedKeys.concat(verifyReadErrors).join(", ") +
        " do not (rival bytes preserved where present) — verify live " +
        "state and use the rollback snapshot before any further restore";
    } else if (verifyReadErrors.length) {
      status = "uncertain";
      note = "restore outcome uncertain: verification read failed for " +
        verifyReadErrors.join(", ") + " — the restore may or may not " +
        "have landed there; verify live state before retrying";
    } else if (cas.conflict) {
      status = "conflict-refused";
      note = "another tab changed " +
        (casConflictKeys.length ? casConflictKeys.join(", ") : "a restored store") +
        " after the pre-restore snapshot; the restore was NOT applied, " +
        "nothing was overwritten, and the other tab's data was preserved";
    } else {
      status = "failed";
      note = "restore write failed (" + (cas.reason || "write-failed") +
        (cas.error ? ": " + cas.error : "") +
        "); no restored store holds backup state";
    }
    result.status = status;
    result.ok = status === "restored" || status === "own-landed";
    result.conflict = !!cas.conflict || rivalKeys.length > 0;
    result.conflictKeys = casConflictKeys;
    result.landedKeys = landedKeys;
    result.notLandedKeys = notLandedKeys;
    result.rivalKeys = rivalKeys;
    result.unchangedKeys = unchangedKeys;
    result.verifyReadErrorKeys = verifyReadErrors;
    result.casReason = cas.ok ? null : (cas.reason || null);
    result.uncertain = status === "uncertain" || !!cas.uncertain;
    result.note = note + "; " + result.note;
    return result;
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
      "A backup file persists nothing until the owner downloads and keeps it; the page cannot confirm the file was saved.",
      "Backup hashes prove internal consistency only, not authenticity: anyone can create a hash-valid file.",
      "Recorded-absent stores are deleted on restore; ordinary backups record no absences and leave unlisted stores as-is. Rollback snapshots record absences only for stores the restore touched."
    ]) });

  var api = { VERSION: VERSION, SPEC: SPEC, createBackup: createBackup,
    verifyBackup: verifyBackup, testRestore: testRestore,
    restoreBackup: restoreBackup, detectCorruption: detectCorruption,
    exportBackupFile: exportBackupFile, serializeBackupFile: serializeBackupFile,
    parseBackupFile: parseBackupFile, inspectBackupFile: inspectBackupFile,
    restoreBackupFile: restoreBackupFile, restoreWrites: restoreWrites,
    restoreBackupToStorage: restoreBackupToStorage,
    EXPECTED_ARRAY_STORES: EXPECTED_ARRAY_STORES.slice(),
    EXPECTED_OBJECT_STORES: EXPECTED_OBJECT_STORES.slice(),
    isCeQuarantineKey: isCeQuarantineKey,
    isUnknownsQuarantineKey: isUnknownsQuarantineKey,
    isPredictionQuarantineKey: isPredictionQuarantineKey,
    isPlatformQuarantineKey: isPlatformQuarantineKey,
    isLearningExperimentQuarantineKey: isLearningExperimentQuarantineKey,
    isThreeRoleQuarantineKey: isThreeRoleQuarantineKey,
    isNativeStoreQuarantineKey: isNativeStoreQuarantineKey,
    isAciQuarantineKey: isAciQuarantineKey,
    isLearningQuarantineKey: isLearningQuarantineKey,
    isLegacyPreservationKey: isLegacyPreservationKey,
    isQuarantineKey: isQuarantineKey,
    isSafeStoreName: isSafeStoreName,
    MAX_BACKUP_FILE_CHARS: MAX_BACKUP_FILE_CHARS,
    MAX_NESTING_DEPTH: MAX_NESTING_DEPTH,
    selfCriticize: selfCriticize, grantAuthority: grantAuthority,
    revokeAuthority: revokeAuthority, checkAuthority: checkAuthority,
    assessResources: assessResources, declareIncident: declareIncident,
    closeIncident: closeIncident, acceptanceGate: acceptanceGate };
  Object.freeze(api);
  root.ApexStewardship = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
