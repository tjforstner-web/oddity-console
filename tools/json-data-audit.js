"use strict";
/* ApexVoidX A104: public JSON/data audit over site/.
 *
 * Deterministic, offline, pure-Node, read-only. Wired into
 * tools/release-audit.js as the `json-data` check and runnable
 * standalone, the same integration shape as the A87/A100/A102
 * audits. Fail-closed: every rule below produces a named
 * finding with a count; findings carry path + rule name +
 * counts only, never keys' values, URLs, or text (a URL query
 * or a text field could carry a secret).
 *
 * Coverage was checked against the existing gate first. The
 * release-audit `signals` check already pins
 * data/intelligence-signals.json to exactly sig-001..sig-003,
 * each published:true, and stays in place unweakened; A104
 * overlaps it on published shape intentionally (the schema
 * view and the publication view check each other).
 * tests/public-json-drafts.test.js bans draft markers in any
 * public JSON and pins the status-log length; the A92 asset
 * audit inventories seed.json as a pinned unreferenced file;
 * the sw-precache check owns the two fetched JSON files'
 * presence in the precache. What none of them cover, and this
 * audit adds: an inventory of every .json file under site/
 * with unknown files failing closed until classified here, a
 * strict RFC 8259 parse that detects duplicate object keys
 * (JSON.parse silently collapses them, so a duplicated
 * "published" key could hide a draft marker from every
 * JSON.parse-based check), top-level shape and
 * schemaVersion/seed_version pins for the three known files,
 * per-record field/type/shape checks mirroring the shipped
 * consumers (site/assets/intelligence.js isValidSignal,
 * site/assets/console.js validLogEntry, the research store's
 * seed access), unique ids in every id-bearing array, and
 * the generated research/data/seed.js twin still carrying
 * exactly the seed.json payload (drift there would ship data
 * this audit never saw).
 *
 * Known files (site-relative) and their pins:
 *   data/intelligence-signals.json
 *     {schemaVersion:2, signals:[...]} exact top-level and
 *     record key sets; category in the consumer's
 *     signals|narratives|watchlist; date a real YYYY-MM-DD
 *     calendar date; signalStrength integer 0-100 or null,
 *     evidenceGrade integer 2-98 or null, at least one
 *     present (consumer rule); status non-empty and not
 *     Draft; published exactly true.
 *   data/status-log.json
 *     {schemaVersion:1, entries:[...]} exact key sets; id
 *     all digits; date an ISO datetime with offset and real
 *     calendar/clock components; url exactly the consumer's
 *     https://x.com/ApexVoidX/status/<digits> shape with the
 *     digits equal to the record id; tags an array of
 *     non-empty strings, duplicate-free per entry.
 *   research/data/seed.json
 *     exact top-level key set; app/seed_version pinned;
 *     milestones/checklists/differences/conflicts arrays,
 *     lists/compare/status_codes objects with pinned key
 *     sets; unique ids (milestones also n<->id Mnnn
 *     correspondence, checklist items unique across all
 *     checklists, compare metric keys unique); list-item
 *     status in open|resolved; field types as measured.
 *     Sub-record key sets are required-subset, not exact:
 *     the seed generator emits optional keys (note, owner,
 *     resolution, ...) and pinning exact sets there would
 *     fail on legitimate generator variation. The two
 *     hand-maintained files above are exact-set.
 * A known file absent from the tree is not a json-data
 * finding (synthetic fixtures; absence of the two fetched
 * files is already named by signals/sw-precache, and the
 * A104 tests pin the real tree's exact inventory and counts
 * so silent deletion or growth fails the suite). A present
 * known file must satisfy its full schema. Record counts
 * are summary data pinned exactly in the A104 tests, not
 * gate constants: appending a legitimate status entry is a
 * deliberate test-pin update, not a gate edit.
 *
 * Rules (count = defects of that class in the file):
 *   inventory        no .json files under site/, or an
 *                    unreadable / non-UTF-8 file.
 *   unknown-file     a .json file not in the known set:
 *                    unclassified shipped data fails closed
 *                    until pinned here with its schema.
 *   parse-error      strict grammar failure (trailing
 *                    content/comma, bad escape, unescaped
 *                    control character, malformed number,
 *                    nesting past the depth cap, ...).
 *   duplicate-key    an object key repeated in one object
 *                    (count = extra occurrences).
 *   non-finite-number
 *                    a number literal overflowing to
 *                    Infinity (1e999); JSON.parse accepts it
 *                    silently and re-serialization would
 *                    corrupt it to null.
 *   lone-surrogate   a \u escape forming an unpaired
 *                    surrogate.
 *   top-level-shape  known file's top level is not an
 *                    object, or its key set differs from the
 *                    pin (count = missing + extra keys), or
 *                    a pinned nested object (lists, compare,
 *                    status_codes) has the wrong key set.
 *   schema-version   schemaVersion / seed_version / app pin
 *                    mismatch (count = wrong pins).
 *   field-type       a required field/record has the wrong
 *                    type, an empty string where non-empty
 *                    is required, a missing required record
 *                    key, or (exact-set files) an unexpected
 *                    record key.
 *   duplicate-id     an id repeated within one id-bearing
 *                    array (count = extra occurrences).
 *   id-shape         id malformed for its file (signal
 *                    sig-NNN, status digits, milestone
 *                    Mnnn matching n, empty seed id).
 *   date-shape       date/datetime malformed or not a real
 *                    calendar/clock value.
 *   url-shape        status url not the pinned shape, or
 *                    its status digits differ from the id.
 *   category-shape   signal category outside the consumer's
 *                    category set.
 *   status-shape     signal status empty/Draft, or a seed
 *                    list-item status outside open|resolved.
 *   published-shape  a signal whose published is not
 *                    exactly true.
 *   score-shape      signalStrength/evidenceGrade out of
 *                    the consumer's integer ranges, or both
 *                    absent/null.
 *   tag-shape        tags not an array of non-empty
 *                    duplicate-free strings.
 *   seed-js-drift    research/data/seed.js present beside
 *                    seed.json but its window.AVX_SEED
 *                    payload is not exactly the seed.json
 *                    value (or does not strict-parse).
 *
 * Measured on the 9780eac tree: 3 JSON files, all known,
 * clean under every rule, empty known-legacy pin set, zero
 * site/ bytes changed. Any defect appearing later is a
 * new-class finding; pinning one would be an owner decision
 * recorded here with its exact per-file count (A87 shape).
 *
 * Limits: shape, not truth. Text content, link liveness
 * (never fetched), and whether a record's claims are
 * accurate are out of scope; the seed's deep nested payload
 * (fields/findings/evidence arrays) is type-checked at the
 * container level only, not field-by-field. JSON embedded
 * in HTML (JSON-LD) is A98's scope; JSON built or fetched
 * at runtime from elsewhere is invisible. Same-model
 * tooling is not independent verification; integration is
 * not intelligence; no rating claim follows.
 *
 * Usage:
 *   node tools/json-data-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditTree } =
 *   require("./tools/json-data-audit.js");
 */
const fs = require("node:fs");
const path = require("node:path");

const RULES = [
  "inventory", "unknown-file", "parse-error", "duplicate-key",
  "non-finite-number", "lone-surrogate", "top-level-shape",
  "schema-version", "field-type", "duplicate-id", "id-shape",
  "date-shape", "url-shape", "category-shape", "status-shape",
  "published-shape", "score-shape", "tag-shape", "seed-js-drift",
];

/* Exact known-legacy counts, keyed by repo-relative path.
 * Empty at A104: the measured tree is clean (see header). */
const KNOWN_LEGACY = {};

const KNOWN_FILES = [
  "data/intelligence-signals.json",
  "data/status-log.json",
  "research/data/seed.json",
];
const SIGNAL_CATEGORIES = new Set(
  ["signals", "narratives", "watchlist"]);
const SEED_LIST_STATUSES = new Set(["open", "resolved"]);
const MAX_DEPTH = 512;

/* ---- strict JSON parser (RFC 8259 + duplicate keys) ---- */
/* JSON.parse collapses duplicate keys (last wins) and accepts
 * overflowing numbers and lone surrogates without a word;
 * shipped data must not rely on any of that. This parser
 * returns the value plus counts of those three classes, and
 * throws { offset } on any grammar failure. Objects are
 * null-prototype so a "__proto__" key is data, not a
 * prototype mutation. */
function parseStrict(text) {
  const s = String(text);
  const n = s.length;
  let i = 0;
  const stats = { duplicateKeys: 0, nonFinite: 0,
    loneSurrogates: 0 };
  const fail = () => {
    const e = new Error("strict JSON parse error at offset " + i);
    e.offset = i;
    throw e;
  };
  const ws = () => {
    while (i < n && (s[i] === " " || s[i] === "\t" ||
        s[i] === "\n" || s[i] === "\r")) i += 1;
  };
  function parseString() {
    /* s[i] is the opening quote. */
    i += 1;
    let out = "";
    for (;;) {
      if (i >= n) fail();
      const ch = s[i];
      if (ch === "\"") { i += 1; return out; }
      if (ch < " ") fail(); /* unescaped control character */
      if (ch !== "\\") { out += ch; i += 1; continue; }
      i += 1;
      if (i >= n) fail();
      const esc = s[i];
      i += 1;
      if (esc === "\"") out += "\"";
      else if (esc === "\\") out += "\\";
      else if (esc === "/") out += "/";
      else if (esc === "b") out += "\b";
      else if (esc === "f") out += "\f";
      else if (esc === "n") out += "\n";
      else if (esc === "r") out += "\r";
      else if (esc === "t") out += "\t";
      else if (esc === "u") {
        const hex = s.slice(i, i + 4);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail();
        i += 4;
        const cp = parseInt(hex, 16);
        if (cp >= 0xd800 && cp <= 0xdbff) {
          /* High surrogate: only a following \uDC00-\uDFFF
           * escape pairs with it. */
          const m = /^\\u([0-9a-fA-F]{4})/.exec(s.slice(i, i + 6));
          const lo = m ? parseInt(m[1], 16) : -1;
          if (lo >= 0xdc00 && lo <= 0xdfff) {
            i += 6;
            out += String.fromCodePoint(
              0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00));
          } else {
            stats.loneSurrogates += 1;
            out += String.fromCharCode(cp);
          }
        } else {
          if (cp >= 0xdc00 && cp <= 0xdfff)
            stats.loneSurrogates += 1;
          out += String.fromCharCode(cp);
        }
      } else fail();
    }
  }
  function parseNumber() {
    const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/
      .exec(s.slice(i));
    if (!m) fail();
    i += m[0].length;
    const value = Number(m[0]);
    if (!Number.isFinite(value)) stats.nonFinite += 1;
    return value;
  }
  function parseValue(depth) {
    if (depth > MAX_DEPTH) fail();
    ws();
    if (i >= n) fail();
    const ch = s[i];
    if (ch === "{") {
      i += 1;
      const obj = Object.create(null);
      const seen = new Set();
      ws();
      if (s[i] === "}") { i += 1; return obj; }
      for (;;) {
        ws();
        if (s[i] !== "\"") fail();
        const key = parseString();
        if (seen.has(key)) stats.duplicateKeys += 1;
        seen.add(key);
        ws();
        if (s[i] !== ":") fail();
        i += 1;
        obj[key] = parseValue(depth + 1);
        ws();
        if (s[i] === ",") { i += 1; continue; }
        if (s[i] === "}") { i += 1; return obj; }
        fail();
      }
    }
    if (ch === "[") {
      i += 1;
      const arr = [];
      ws();
      if (s[i] === "]") { i += 1; return arr; }
      for (;;) {
        arr.push(parseValue(depth + 1));
        ws();
        if (s[i] === ",") { i += 1; continue; }
        if (s[i] === "]") { i += 1; return arr; }
        fail();
      }
    }
    if (ch === "\"") return parseString();
    if (ch === "-" || (ch >= "0" && ch <= "9"))
      return parseNumber();
    if (s.startsWith("true", i)) { i += 4; return true; }
    if (s.startsWith("false", i)) { i += 5; return false; }
    if (s.startsWith("null", i)) { i += 4; return null; }
    fail();
    return null; /* unreachable */
  }
  const value = parseValue(0);
  ws();
  if (i !== n) fail(); /* trailing content */
  return { value, stats };
}

/* ---- shape helpers ---- */
const isObj = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const isNonEmptyString = (v) =>
  typeof v === "string" && v.trim().length > 0;
const isIntIn = (v, lo, hi) =>
  Number.isInteger(v) && v >= lo && v <= hi;

function daysInMonth(year, month) {
  if (month === 2)
    return (year % 4 === 0 && year % 100 !== 0) ||
      year % 400 === 0 ? 29 : 28;
  return [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}
function validDateParts(y, mo, d) {
  return mo >= 1 && mo <= 12 && d >= 1 &&
    d <= daysInMonth(y, mo);
}
function isDateString(v) {
  if (typeof v !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return !!m && validDateParts(+m[1], +m[2], +m[3]);
}
function isDateTimeString(v) {
  if (typeof v !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(Z|[+-]\d{2}:\d{2})$/
    .exec(v);
  if (!m) return false;
  if (!validDateParts(+m[1], +m[2], +m[3])) return false;
  if (+m[4] > 23 || +m[5] > 59 || +m[6] > 59) return false;
  if (m[7] !== "Z") {
    const off = /^[+-](\d{2}):(\d{2})$/.exec(m[7]);
    if (+off[1] > 14 || +off[2] > 59) return false;
  }
  return true;
}

/* Per-file defect accumulator: rule -> count. */
function makeChecker() {
  const defects = new Map();
  const bump = (rule, count = 1) => {
    if (count > 0)
      defects.set(rule, (defects.get(rule) || 0) + count);
  };
  return {
    bump,
    /* Exact key set: count missing + extra. */
    exactKeys(obj, keys, rule) {
      const have = new Set(Object.keys(obj));
      let bad = 0;
      for (const k of keys) if (!have.has(k)) bad += 1;
      for (const k of have) if (!keys.includes(k)) bad += 1;
      bump(rule, bad);
      return bad === 0;
    },
    /* Required-subset keys present (types checked by caller). */
    requiredKeys(obj, keys) {
      let bad = 0;
      for (const k of keys)
        if (!Object.prototype.hasOwnProperty.call(obj, k))
          bad += 1;
      bump("field-type", bad);
    },
    uniqueIds(ids) {
      const seen = new Set();
      let dup = 0;
      for (const id of ids) {
        if (seen.has(id)) dup += 1;
        seen.add(id);
      }
      bump("duplicate-id", dup);
    },
    violations() {
      return RULES.filter((r) => defects.has(r))
        .map((rule) => ({ rule, count: defects.get(rule) }));
    },
  };
}

/* ---- known-file schemas ---- */
/* Each returns summary counts for the file (zeros when the
 * shape is too broken to count) and records defects. */
function checkSignals(data, c) {
  const counts = { signals: 0 };
  if (!isObj(data)) { c.bump("top-level-shape"); return counts; }
  c.exactKeys(data, ["schemaVersion", "signals"],
    "top-level-shape");
  if (data.schemaVersion !== 2) c.bump("schema-version");
  if (!Array.isArray(data.signals)) {
    c.bump("field-type");
    return counts;
  }
  counts.signals = data.signals.length;
  const ids = [];
  for (const sig of data.signals) {
    if (!isObj(sig)) { c.bump("field-type"); continue; }
    c.exactKeys(sig, ["id", "date", "category", "topic",
      "observation", "signalStrength", "evidenceGrade",
      "status", "published", "verdict"], "field-type");
    if (typeof sig.id !== "string" ||
        !/^sig-\d{3}$/.test(sig.id)) c.bump("id-shape");
    else ids.push(sig.id);
    if (!isDateString(sig.date)) c.bump("date-shape");
    if (!SIGNAL_CATEGORIES.has(sig.category))
      c.bump("category-shape");
    for (const k of ["topic", "observation", "verdict"])
      if (!isNonEmptyString(sig[k])) c.bump("field-type");
    const strengthOk = sig.signalStrength === null ||
      isIntIn(sig.signalStrength, 0, 100);
    const gradeOk = sig.evidenceGrade === null ||
      isIntIn(sig.evidenceGrade, 2, 98);
    if (!strengthOk || !gradeOk ||
        (sig.signalStrength == null &&
         sig.evidenceGrade == null))
      c.bump("score-shape");
    if (!isNonEmptyString(sig.status) ||
        sig.status.trim().toLowerCase() === "draft")
      c.bump("status-shape");
    if (sig.published !== true) c.bump("published-shape");
  }
  c.uniqueIds(ids);
  return counts;
}

function checkStatusLog(data, c) {
  const counts = { statusEntries: 0 };
  if (!isObj(data)) { c.bump("top-level-shape"); return counts; }
  c.exactKeys(data, ["schemaVersion", "entries"],
    "top-level-shape");
  if (data.schemaVersion !== 1) c.bump("schema-version");
  if (!Array.isArray(data.entries)) {
    c.bump("field-type");
    return counts;
  }
  counts.statusEntries = data.entries.length;
  const ids = [];
  for (const entry of data.entries) {
    if (!isObj(entry)) { c.bump("field-type"); continue; }
    c.exactKeys(entry, ["id", "date", "category", "title",
      "summary", "url", "tags"], "field-type");
    const idOk = typeof entry.id === "string" &&
      /^\d+$/.test(entry.id);
    if (!idOk) c.bump("id-shape");
    else ids.push(entry.id);
    if (!isDateTimeString(entry.date)) c.bump("date-shape");
    for (const k of ["category", "title", "summary"])
      if (!isNonEmptyString(entry[k])) c.bump("field-type");
    const urlMatch = typeof entry.url === "string"
      ? /^https:\/\/x\.com\/ApexVoidX\/status\/(\d+)$/
          .exec(entry.url)
      : null;
    if (!urlMatch || (idOk && urlMatch[1] !== entry.id))
      c.bump("url-shape");
    if (!Array.isArray(entry.tags) ||
        entry.tags.some((t) => !isNonEmptyString(t)) ||
        new Set(entry.tags).size !== entry.tags.length)
      c.bump("tag-shape");
  }
  c.uniqueIds(ids);
  return counts;
}

function checkSeed(data, c) {
  const counts = { seedMilestones: 0, seedChecklists: 0,
    seedChecklistItems: 0, seedListItems: 0, seedConflicts: 0,
    seedDifferences: 0, seedCompareMetrics: 0,
    seedCompareWindows: 0, seedCompareHorizons: 0,
    seedCompareCoverage: 0 };
  if (!isObj(data)) { c.bump("top-level-shape"); return counts; }
  c.exactKeys(data, ["app", "seed_version", "built_from",
    "archive_snapshot", "label", "milestones", "lists",
    "checklists", "compare", "differences", "conflicts",
    "status_codes"], "top-level-shape");
  if (data.app !== "apexvoidx-workspace")
    c.bump("schema-version");
  if (data.seed_version !== 1) c.bump("schema-version");
  for (const k of ["built_from", "archive_snapshot", "label"])
    if (!isNonEmptyString(data[k])) c.bump("field-type");

  if (!Array.isArray(data.milestones)) c.bump("field-type");
  else {
    counts.seedMilestones = data.milestones.length;
    const ids = [];
    const ns = [];
    for (const ms of data.milestones) {
      if (!isObj(ms)) { c.bump("field-type"); continue; }
      c.requiredKeys(ms, ["n", "id", "title", "title_src",
        "written", "written_iso_derived", "history",
        "work_minutes_derived", "question", "fields",
        "see_also", "limitations", "findings", "failed_runs",
        "extras", "evidence_files", "report", "origin"]);
      const nOk = Number.isInteger(ms.n) && ms.n > 0;
      if (!nOk) c.bump("field-type");
      else ns.push(ms.n);
      if (typeof ms.id !== "string" ||
          !/^M\d{3}$/.test(ms.id) ||
          (nOk && ms.id !==
            "M" + String(ms.n).padStart(3, "0")))
        c.bump("id-shape");
      else ids.push(ms.id);
      for (const k of ["title", "report", "origin"])
        if (!isNonEmptyString(ms[k])) c.bump("field-type");
      if (!isDateTimeString(ms.written_iso_derived))
        c.bump("date-shape");
      for (const k of ["title_src", "written", "history",
          "fields", "see_also", "findings"])
        if (!isObj(ms[k])) c.bump("field-type");
      for (const k of ["work_minutes_derived", "question",
          "limitations", "failed_runs", "extras",
          "evidence_files"])
        if (!Array.isArray(ms[k])) c.bump("field-type");
    }
    c.uniqueIds(ids);
    c.uniqueIds(ns);
  }

  if (!isObj(data.lists)) c.bump("field-type");
  else {
    c.exactKeys(data.lists, ["mismatches", "blocked",
      "actions"], "top-level-shape");
    for (const name of ["mismatches", "blocked", "actions"]) {
      const list = data.lists[name];
      if (!Array.isArray(list)) { c.bump("field-type"); continue; }
      counts.seedListItems += list.length;
      const ids = [];
      for (const item of list) {
        if (!isObj(item)) { c.bump("field-type"); continue; }
        c.requiredKeys(item, ["id", "raised_in", "text",
          "status", "statement"]);
        if (!isNonEmptyString(item.id)) c.bump("id-shape");
        else ids.push(item.id);
        if (!Number.isInteger(item.raised_in))
          c.bump("field-type");
        if (!isNonEmptyString(item.text)) c.bump("field-type");
        if (!SEED_LIST_STATUSES.has(item.status))
          c.bump("status-shape");
        if (!isObj(item.statement)) c.bump("field-type");
      }
      c.uniqueIds(ids);
    }
  }

  if (!Array.isArray(data.checklists)) c.bump("field-type");
  else {
    counts.seedChecklists = data.checklists.length;
    const ids = [];
    const itemIds = [];
    for (const list of data.checklists) {
      if (!isObj(list)) { c.bump("field-type"); continue; }
      c.requiredKeys(list, ["id", "title", "intro", "items"]);
      if (!isNonEmptyString(list.id)) c.bump("id-shape");
      else ids.push(list.id);
      for (const k of ["title", "intro"])
        if (!isNonEmptyString(list[k])) c.bump("field-type");
      if (!Array.isArray(list.items)) {
        c.bump("field-type");
        continue;
      }
      counts.seedChecklistItems += list.items.length;
      for (const item of list.items) {
        if (!isObj(item)) { c.bump("field-type"); continue; }
        c.requiredKeys(item, ["id", "text", "checked_in",
          "sources"]);
        if (!isNonEmptyString(item.id)) c.bump("id-shape");
        else itemIds.push(item.id);
        if (!isNonEmptyString(item.text)) c.bump("field-type");
        for (const k of ["checked_in", "sources"])
          if (!Array.isArray(item[k])) c.bump("field-type");
      }
    }
    c.uniqueIds(ids);
    /* Item ids are unique across all checklists in the
     * measured tree; a repeat anywhere is ambiguous. */
    c.uniqueIds(itemIds);
  }

  if (!isObj(data.compare)) c.bump("field-type");
  else {
    c.exactKeys(data.compare, ["metrics", "windows",
      "horizons", "coverage", "note"], "top-level-shape");
    if (!isNonEmptyString(data.compare.note))
      c.bump("field-type");
    const metrics = data.compare.metrics;
    if (!Array.isArray(metrics)) c.bump("field-type");
    else {
      counts.seedCompareMetrics = metrics.length;
      const keys = [];
      for (const metric of metrics) {
        if (!isObj(metric)) { c.bump("field-type"); continue; }
        c.requiredKeys(metric, ["key", "label", "unit"]);
        if (!isNonEmptyString(metric.key)) c.bump("id-shape");
        else keys.push(metric.key);
        for (const k of ["label", "unit"])
          if (typeof metric[k] !== "string")
            c.bump("field-type");
      }
      c.uniqueIds(keys);
    }
    const windows = data.compare.windows;
    if (!Array.isArray(windows)) c.bump("field-type");
    else {
      counts.seedCompareWindows = windows.length;
      const ids = [];
      for (const win of windows) {
        if (!isObj(win)) { c.bump("field-type"); continue; }
        c.requiredKeys(win, ["id", "label", "kind",
          "milestone", "metrics"]);
        if (!isNonEmptyString(win.id)) c.bump("id-shape");
        else ids.push(win.id);
        for (const k of ["label", "kind"])
          if (!isNonEmptyString(win[k])) c.bump("field-type");
        if (!Number.isInteger(win.milestone))
          c.bump("field-type");
        if (!isObj(win.metrics)) c.bump("field-type");
      }
      c.uniqueIds(ids);
    }
    const horizons = data.compare.horizons;
    if (!Array.isArray(horizons)) c.bump("field-type");
    else {
      counts.seedCompareHorizons = horizons.length;
      for (const row of horizons) {
        if (!isObj(row)) { c.bump("field-type"); continue; }
        c.requiredKeys(row, ["horizon", "src", "line",
          "quote", "normal_n", "normal_median",
          "normal_p10_p90", "normal_lt01", "on_pumpswap",
          "mayhem_n", "mayhem_median", "mayhem_lt01"]);
        for (const k of ["horizon", "src", "quote",
            "normal_p10_p90"])
          if (!isNonEmptyString(row[k])) c.bump("field-type");
        for (const k of ["line", "normal_n", "normal_median",
            "normal_lt01", "on_pumpswap", "mayhem_n",
            "mayhem_median", "mayhem_lt01"])
          if (typeof row[k] !== "number" ||
              !Number.isFinite(row[k]))
            c.bump("field-type");
      }
    }
    const coverage = data.compare.coverage;
    if (!Array.isArray(coverage)) c.bump("field-type");
    else {
      counts.seedCompareCoverage = coverage.length;
      for (const row of coverage) {
        if (!isObj(row)) { c.bump("field-type"); continue; }
        c.requiredKeys(row, ["horizon", "src", "line",
          "quote", "ok", "not_yet", "unresolved"]);
        for (const k of ["horizon", "src", "quote"])
          if (!isNonEmptyString(row[k])) c.bump("field-type");
        for (const k of ["line", "ok", "not_yet",
            "unresolved"])
          if (typeof row[k] !== "number" ||
              !Number.isFinite(row[k]))
            c.bump("field-type");
      }
    }
  }

  if (!Array.isArray(data.differences)) c.bump("field-type");
  else {
    counts.seedDifferences = data.differences.length;
    for (const diff of data.differences) {
      if (!isObj(diff)) { c.bump("field-type"); continue; }
      c.requiredKeys(diff, ["text", "kind"]);
      for (const k of ["text", "kind"])
        if (!isNonEmptyString(diff[k])) c.bump("field-type");
    }
  }

  if (!Array.isArray(data.conflicts)) c.bump("field-type");
  else {
    counts.seedConflicts = data.conflicts.length;
    const ids = [];
    for (const conflict of data.conflicts) {
      if (!isObj(conflict)) { c.bump("field-type"); continue; }
      c.requiredKeys(conflict, ["id", "text", "sources"]);
      if (!isNonEmptyString(conflict.id)) c.bump("id-shape");
      else ids.push(conflict.id);
      if (!isNonEmptyString(conflict.text))
        c.bump("field-type");
      if (!Array.isArray(conflict.sources))
        c.bump("field-type");
    }
    c.uniqueIds(ids);
  }

  if (!isObj(data.status_codes)) c.bump("field-type");
  else {
    c.exactKeys(data.status_codes,
      ["value", "src", "line", "quote"], "top-level-shape");
    for (const k of ["value", "src", "quote"])
      if (!isNonEmptyString(data.status_codes[k]))
        c.bump("field-type");
    if (!Number.isInteger(data.status_codes.line) ||
        data.status_codes.line <= 0)
      c.bump("field-type");
  }
  return counts;
}

const SCHEMAS = {
  "data/intelligence-signals.json": checkSignals,
  "data/status-log.json": checkStatusLog,
  "research/data/seed.json": checkSeed,
};

/* Canonical serialization for the seed.js twin comparison:
 * object keys sorted, so formatting/key order in the
 * generated file cannot false-positive, but any value
 * difference is drift. */
function canonical(value) {
  if (Array.isArray(value))
    return "[" + value.map(canonical).join(",") + "]";
  if (isObj(value))
    return "{" + Object.keys(value).sort()
      .map((k) => JSON.stringify(k) + ":" +
        canonical(value[k])).join(",") + "}";
  return JSON.stringify(value);
}

/* Audit one JSON file's text. relPath is site-relative.
 * Returns { counts, violations }; counts carry byte/record
 * tallies for the summary, never values. */
function auditJsonText(relPath, text) {
  const c = makeChecker();
  const counts = { bytes: Buffer.byteLength(text, "utf8"),
    signals: 0, statusEntries: 0, seedMilestones: 0,
    seedChecklists: 0, seedChecklistItems: 0, seedListItems: 0,
    seedConflicts: 0, seedDifferences: 0, seedCompareMetrics: 0,
    seedCompareWindows: 0, seedCompareHorizons: 0,
    seedCompareCoverage: 0 };
  const schema = SCHEMAS[relPath];
  if (!schema) c.bump("unknown-file");
  let parsed;
  try {
    parsed = parseStrict(text);
  } catch {
    c.bump("parse-error");
    return { counts, violations: c.violations(), value: null };
  }
  c.bump("duplicate-key", parsed.stats.duplicateKeys);
  c.bump("non-finite-number", parsed.stats.nonFinite);
  c.bump("lone-surrogate", parsed.stats.loneSurrogates);
  if (schema)
    Object.assign(counts, schema(parsed.value, c));
  return { counts, violations: c.violations(),
    value: parsed.value };
}

/* Split violations into findings vs pinned known-legacy.
 * relPath is repo-relative ("site/..."). Same contract as
 * the A87/A100/A102 audits: a pinned rule whose observed
 * count differs from the pin — including zero — is a
 * finding, so pins cannot go stale silently. */
function applyKnownLegacy(relPath, violations) {
  const pins = KNOWN_LEGACY[relPath] || {};
  const observed = new Map(violations.map((v) => [v.rule, v.count]));
  const findings = [];
  let knownLegacy = 0;
  for (const rule of RULES) {
    const count = observed.get(rule) || 0;
    const pinned = pins[rule];
    if (pinned === undefined) {
      if (count > 0) findings.push({ rule, count });
    } else if (count === pinned) {
      knownLegacy += count;
    } else {
      findings.push({ rule, count, pinned });
    }
  }
  return { findings, knownLegacy };
}

function formatDetail(finding) {
  return "json-data/" + finding.rule + ": " + finding.count +
    " occurrence(s)" +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, " +
        "never re-pin to pass)"
      : "");
}

function walkByExt(dir, ext) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkByExt(p, ext));
    else if (e.isFile() && e.name.endsWith(ext)) out.push(p);
  }
  return out;
}

const utf8Strict = new TextDecoder("utf-8", { fatal: true });

function auditTree(rootDir) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    jsonFiles: 0, jsonBytes: 0, jsonKnownFiles: 0,
    jsonUnknownFiles: 0, jsonSignals: 0, jsonStatusEntries: 0,
    jsonSeedMilestones: 0, jsonSeedChecklists: 0,
    jsonSeedChecklistItems: 0, jsonSeedListItems: 0,
    jsonSeedConflicts: 0, jsonSeedDifferences: 0,
    jsonSeedCompareMetrics: 0, jsonSeedCompareWindows: 0,
    jsonSeedCompareHorizons: 0, jsonSeedCompareCoverage: 0,
    jsonSeedJsTwin: 0, jsonKnownLegacy: 0,
  };
  const files = walkByExt(siteDir, ".json");
  summary.jsonFiles = files.length;
  let seedValue = null;
  let seedSeen = false;
  for (const file of files) {
    const rel = path.relative(siteDir, file)
      .split(path.sep).join("/");
    const repoRel = "site/" + rel;
    let text;
    try {
      text = utf8Strict.decode(fs.readFileSync(file));
    } catch {
      findings.push({ check: "json-data", path: repoRel,
        detail: "json-data/inventory: 1 occurrence(s)" });
      continue;
    }
    const { counts, violations, value } =
      auditJsonText(rel, text);
    summary.jsonBytes += counts.bytes;
    if (SCHEMAS[rel]) summary.jsonKnownFiles += 1;
    else summary.jsonUnknownFiles += 1;
    summary.jsonSignals += counts.signals;
    summary.jsonStatusEntries += counts.statusEntries;
    summary.jsonSeedMilestones += counts.seedMilestones;
    summary.jsonSeedChecklists += counts.seedChecklists;
    summary.jsonSeedChecklistItems += counts.seedChecklistItems;
    summary.jsonSeedListItems += counts.seedListItems;
    summary.jsonSeedConflicts += counts.seedConflicts;
    summary.jsonSeedDifferences += counts.seedDifferences;
    summary.jsonSeedCompareMetrics += counts.seedCompareMetrics;
    summary.jsonSeedCompareWindows += counts.seedCompareWindows;
    summary.jsonSeedCompareHorizons +=
      counts.seedCompareHorizons;
    summary.jsonSeedCompareCoverage +=
      counts.seedCompareCoverage;
    if (rel === "research/data/seed.json") {
      seedSeen = true;
      seedValue = value;
    }
    const applied = applyKnownLegacy(repoRel, violations);
    summary.jsonKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "json-data", path: repoRel,
        detail: formatDetail(finding) });
  }
  /* Generated twin: seed.js is what the research page
   * actually loads; it must carry exactly the audited
   * seed.json payload. Only checked when both are present
   * (absence of either is owned elsewhere / test-pinned). */
  const seedJsPath = path.join(siteDir, "research/data/seed.js");
  if (seedSeen && seedValue !== null &&
      fs.existsSync(seedJsPath)) {
    summary.jsonSeedJsTwin = 1;
    let drift = false;
    try {
      const js = utf8Strict.decode(fs.readFileSync(seedJsPath));
      const m = /window\.AVX_SEED\s*=\s*([\s\S]*?);\s*$/
        .exec(js);
      if (!m) drift = true;
      else {
        const twin = parseStrict(m[1]);
        if (twin.stats.duplicateKeys > 0 ||
            canonical(twin.value) !== canonical(seedValue))
          drift = true;
      }
    } catch { drift = true; }
    if (drift)
      findings.push({ check: "json-data",
        path: "site/research/data/seed.js",
        detail: "json-data/seed-js-drift: 1 occurrence(s)" });
  }
  if (files.length === 0)
    findings.push({ check: "json-data", path: "site",
      detail: "json-data/inventory: no JSON files found " +
        "under site/" });
  findings.sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1
    : a.detail < b.detail ? -1 : a.detail > b.detail ? 1 : 0);
  return { ok: findings.length === 0, summary, findings };
}

function main(argv) {
  let root = path.join(__dirname, "..");
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") json = true;
    else if (argv[i] === "--root" && argv[i + 1]) root = argv[++i];
    else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log(
        "Usage: node tools/json-data-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error("json-data-audit: unknown argument: " + argv[i]);
      console.error(
        "Usage: node tools/json-data-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("json-data-audit: " +
      (result.ok ? "PASS" : "FAIL") +
      " (" + result.findings.length + " finding(s))");
    console.log("  json files: " + s.jsonFiles +
      " (" + s.jsonKnownFiles + " known, " +
      s.jsonUnknownFiles + " unknown), " + s.jsonBytes +
      " bytes; signals: " + s.jsonSignals +
      "; status entries: " + s.jsonStatusEntries +
      "; seed milestones: " + s.jsonSeedMilestones +
      ", checklists: " + s.jsonSeedChecklists +
      " (" + s.jsonSeedChecklistItems + " items)" +
      ", list items: " + s.jsonSeedListItems +
      ", conflicts: " + s.jsonSeedConflicts +
      ", differences: " + s.jsonSeedDifferences +
      "; seed.js twin checked: " + s.jsonSeedJsTwin +
      "; known-legacy pinned occurrences: " +
      s.jsonKnownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " + f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = {
  auditTree, auditJsonText, parseStrict, applyKnownLegacy,
  formatDetail, canonical, RULES, KNOWN_LEGACY, KNOWN_FILES,
};
