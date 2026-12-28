"use strict";
/* ApexVoidX A106: image/media asset audit over site/.
 *
 * Deterministic, offline, pure-Node, read-only. Wired into
 * tools/release-audit.js as the `media-asset` check and
 * runnable standalone, the same integration shape as the
 * A87/A100/A102/A104 audits. Fail-closed: every rule below
 * produces a named finding with a count; findings carry
 * path + rule name + counts only, never attribute values,
 * URLs, or text (an href query could carry a secret).
 *
 * Coverage was checked against the existing gate first.
 * A92 (asset-weight/asset-orphan) already inventories every
 * shipped file's bytes and referenced-vs-unreferenced state
 * and owns the orphan findings and weight budgets; A106
 * does not re-derive or contradict that classification —
 * release-audit passes A92's referenced set and pinned-
 * unreferenced set in, and A106 only tallies how the media
 * subset splits (summary counts, no orphan findings of its
 * own). Standalone runs have no A92 classification, so the
 * split counts stay 0 with mediaClassificationKnown 0 rather
 * than a second, divergent reference scan. A87 owns img alt
 * text, A86 dangerous href schemes in HTML, A102 CSS url()
 * targets, and the secret/barrow checks scan media bytes as
 * text. What none of them cover, and this audit adds: that
 * each shipped media file's bytes actually are the format
 * its extension claims (magic-byte match, including a media
 * magic hiding under a non-media extension), that headers
 * are not truncated and terminators are present (PNG chunk
 * walk + CRC, JPEG marker walk to EOI, GIF trailer, WebP
 * RIFF size, ICO entry table, ISO-BMFF box walk), that no
 * bytes trail the terminator (a classic polyglot/smuggling
 * shape), that header dimensions parse and are sane where
 * the format carries them (PNG/JPEG/GIF/WebP/ICO/SVG
 * viewBox-or-size/AVIF ispe), and that shipped SVG is inert:
 * no script, event handlers, foreignObject, DOCTYPE/ENTITY
 * (XXE), javascript:/vbscript: hrefs, or external/local
 * subresource references — embedded data:image payloads are
 * allowed only when the base64 decodes to the declared
 * format's magic.
 *
 * Measured on the 63b8941 tree: 32 media files (15 JPEG,
 * 11 SVG, 6 PNG; 0 GIF/WebP/ICO/AVIF/MP4/WebM), all magic-
 * matched, all dimensions parsed, 8 embedded data:image
 * payloads in SVG (6 JPEG + 2 PNG, all magic-matched),
 * 26 referenced / 6 unreferenced per A92 (all 6 in A92's
 * pinned set), zero site/ bytes changed. Two JPEGs carry
 * space padding after EOI (images/apexvoidx-avatar.jpg
 * 2764 bytes, images/stillcomp-avatar.jpg 3848 bytes):
 * decoders ignore it, but trailing bytes are exactly what
 * this audit exists to name, and the binaries are owner
 * media assets, not hand-written source to rewrite here —
 * pinned exactly below as known-legacy, so growth,
 * shrinkage, or removal without a pin update is a finding
 * and the trim stays an owner decision.
 *
 * Rules (count = defects of that class in the file, except
 * trailing-data whose count is trailing bytes):
 *   inventory        no media files under site/, or an
 *                    unreadable file.
 *   zero-byte        an empty media file.
 *   format-mismatch  magic bytes do not match the
 *                    extension's format, or a media magic
 *                    (PNG/JPEG/GIF/WebP/ICO/AVIF/MP4/WebM)
 *                    sits under a non-media extension.
 *   truncated        header/structure ends early: PNG
 *                    chunk overrun or missing IEND, JPEG
 *                    segment overrun / no SOF / no EOI, GIF
 *                    missing trailer, WebP RIFF size past
 *                    EOF, ICO entry table overrun, BMFF
 *                    box overrun or missing ftyp, WebM
 *                    missing EBML DocType, SVG missing
 *                    <svg> root or </svg> close.
 *   checksum-invalid PNG chunk CRC mismatch.
 *   trailing-data    bytes after the terminator (PNG IEND,
 *                    JPEG EOI); count = byte count.
 *   dimension-invalid
 *                    header dimensions missing where the
 *                    format requires them, zero, or absurd
 *                    (> 100000 px on an axis).
 *   svg-script       <script> element in SVG.
 *   svg-event-handler
 *                    on* attribute in an SVG tag.
 *   svg-foreign-object
 *                    <foreignObject> element in SVG.
 *   svg-doctype      DOCTYPE/ENTITY declaration in SVG.
 *   svg-javascript-href
 *                    javascript:/vbscript: href/src in SVG
 *                    (entity/whitespace-normalized).
 *   svg-external-ref href/src/style url() in SVG that is
 *                    not a #fragment or an embedded
 *                    data:image payload (external, protocol-
 *                    relative, and local-file refs alike:
 *                    an <img>-loaded SVG must be inert and
 *                    self-contained).
 *   svg-embedded-data
 *                    data: payload that is not a base64
 *                    data:image/(png|jpeg|gif|webp) whose
 *                    decoded magic matches the declared type.
 *
 * Limits: static header/structure checks only — pixel data
 * is never decoded, so a file with a valid header and
 * corrupt scan data passes; rendering, colour, animation,
 * and physical-device display are owner item A8. SVG
 * checks are tag-scoped regex, not an XML parser (a payload
 * split across entity-encoded tag syntax evades them; CSP
 * img-src 'self' is the runtime backstop, and <img>-loaded
 * SVG cannot script). Dimensions are header claims, not
 * rendered sizes. Same-model tooling is not independent
 * verification; integration is not intelligence; no rating
 * claim follows.
 *
 * Usage:
 *   node tools/media-asset-audit.js [--root DIR] [--json]
 * Exit 0 = clean, 1 = findings, 2 = usage error.
 * Programmatic: const { auditTree } =
 *   require("./tools/media-asset-audit.js");
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const RULES = [
  "inventory", "zero-byte", "format-mismatch", "truncated",
  "checksum-invalid", "trailing-data", "dimension-invalid",
  "svg-script", "svg-event-handler", "svg-foreign-object",
  "svg-doctype", "svg-javascript-href", "svg-external-ref",
  "svg-embedded-data",
];

/* Exact known-legacy counts, keyed by repo-relative path.
 * The two padded JPEGs measured above; count is trailing
 * bytes after EOI. Never re-pin to pass: trimming the
 * padding is an owner decision that updates this pin in
 * the same change. */
const KNOWN_LEGACY = {
  "site/images/apexvoidx-avatar.jpg": { "trailing-data": 2764 },
  "site/images/stillcomp-avatar.jpg": { "trailing-data": 3848 },
};

const EXT_FORMAT = {
  ".png": "png", ".jpg": "jpeg", ".jpeg": "jpeg",
  ".gif": "gif", ".webp": "webp", ".svg": "svg",
  ".ico": "ico", ".avif": "avif", ".mp4": "mp4",
  ".m4v": "mp4", ".mov": "mp4", ".webm": "webm",
};
const MAX_DIMENSION = 100000;

/* ---- CRC32 (PNG chunk checks) ---- */
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++)
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf)
    c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* ---- magic detection ---- */
function detectFormat(buf) {
  if (buf.length >= 8 &&
      buf.subarray(0, 8).equals(Buffer.from(
        [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 &&
      buf[2] === 0xff)
    return "jpeg";
  if (buf.length >= 6 &&
      (buf.toString("latin1", 0, 6) === "GIF87a" ||
       buf.toString("latin1", 0, 6) === "GIF89a"))
    return "gif";
  if (buf.length >= 12 &&
      buf.toString("latin1", 0, 4) === "RIFF" &&
      buf.toString("latin1", 8, 12) === "WEBP")
    return "webp";
  if (buf.length >= 4 && buf[0] === 0x00 && buf[1] === 0x00 &&
      (buf[2] === 0x01 || buf[2] === 0x02) && buf[3] === 0x00)
    return "ico";
  if (buf.length >= 4 &&
      buf.subarray(0, 4).equals(Buffer.from(
        [0x1a, 0x45, 0xdf, 0xa3])))
    return "webm";
  if (buf.length >= 12 &&
      buf.toString("latin1", 4, 8) === "ftyp") {
    const brand = buf.toString("latin1", 8, 12);
    if (brand === "avif" || brand === "avis") return "avif";
    return "mp4";
  }
  return null;
}

function makeChecker() {
  const defects = new Map();
  const bump = (rule, count = 1) => {
    if (count > 0)
      defects.set(rule, (defects.get(rule) || 0) + count);
  };
  return {
    bump,
    violations() {
      return RULES.filter((r) => defects.has(r))
        .map((rule) => ({ rule, count: defects.get(rule) }));
    },
  };
}
function checkDimensions(c, counts, width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) ||
      width <= 0 || height <= 0 ||
      width > MAX_DIMENSION || height > MAX_DIMENSION) {
    c.bump("dimension-invalid");
    return;
  }
  counts.width = width;
  counts.height = height;
  counts.dimensionParsed = 1;
}

/* ---- per-format structure checks ---- */
function checkPng(buf, c, counts) {
  let offset = 8;
  let sawIhdr = false;
  let sawIend = false;
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString("latin1", offset + 4, offset + 8);
    const end = offset + 12 + length;
    if (end > buf.length) { c.bump("truncated"); return; }
    const stored = buf.readUInt32BE(offset + 8 + length);
    if (crc32(buf.subarray(offset + 4, offset + 8 + length)) !== stored)
      c.bump("checksum-invalid");
    if (!sawIhdr) {
      if (type !== "IHDR" || length !== 13) {
        c.bump("truncated");
        return;
      }
      sawIhdr = true;
      checkDimensions(c, counts,
        buf.readUInt32BE(offset + 8),
        buf.readUInt32BE(offset + 12));
    }
    offset = end;
    if (type === "IEND") { sawIend = true; break; }
  }
  if (!sawIend) { c.bump("truncated"); return; }
  if (offset < buf.length)
    c.bump("trailing-data", buf.length - offset);
}

function checkJpeg(buf, c, counts) {
  let offset = 2; /* past SOI */
  let sawSof = false;
  while (offset + 1 < buf.length) {
    if (buf[offset] !== 0xff) { c.bump("truncated"); return; }
    let marker = buf[offset + 1];
    while (marker === 0xff && offset + 2 < buf.length) {
      offset += 1; /* fill bytes */
      marker = buf[offset + 1];
    }
    if (marker === 0xd9) { /* EOI before SOS: no image data */
      c.bump("truncated");
      return;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      offset += 2; /* standalone marker, no payload */
      continue;
    }
    if (offset + 4 > buf.length) { c.bump("truncated"); return; }
    const length = buf.readUInt16BE(offset + 2);
    if (length < 2 || offset + 2 + length > buf.length) {
      c.bump("truncated");
      return;
    }
    const isSof = marker >= 0xc0 && marker <= 0xcf &&
      marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) {
      if (length < 7) { c.bump("truncated"); return; }
      sawSof = true;
      checkDimensions(c, counts,
        buf.readUInt16BE(offset + 7),
        buf.readUInt16BE(offset + 5));
    }
    offset += 2 + length;
    if (marker === 0xda) { /* SOS: entropy data to EOI */
      if (!sawSof) c.bump("truncated");
      let i = offset;
      while (i + 1 < buf.length) {
        if (buf[i] !== 0xff) { i += 1; continue; }
        const next = buf[i + 1];
        if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
          i += 2; /* stuffed byte / restart marker */
          continue;
        }
        if (next === 0xd9) {
          if (i + 2 < buf.length)
            c.bump("trailing-data", buf.length - (i + 2));
          return;
        }
        i += 1; /* fill/other: keep scanning for EOI */
      }
      c.bump("truncated"); /* no EOI */
      return;
    }
  }
  c.bump("truncated");
}

function checkGif(buf, c, counts) {
  if (buf.length < 13) { c.bump("truncated"); return; }
  checkDimensions(c, counts,
    buf.readUInt16LE(6), buf.readUInt16LE(8));
  if (buf[buf.length - 1] !== 0x3b) c.bump("truncated");
}

function checkWebp(buf, c, counts) {
  const riffSize = buf.readUInt32LE(4) + 8;
  if (riffSize > buf.length) { c.bump("truncated"); return; }
  if (riffSize < buf.length)
    c.bump("trailing-data", buf.length - riffSize);
  if (buf.length < 21) { c.bump("truncated"); return; }
  const kind = buf.toString("latin1", 12, 16);
  if (kind === "VP8X" && buf.length >= 30) {
    checkDimensions(c, counts,
      (buf.readUIntLE(24, 3) + 1), (buf.readUIntLE(27, 3) + 1));
  } else if (kind === "VP8L" && buf.length >= 25) {
    const bits = buf.readUInt32LE(21);
    checkDimensions(c, counts,
      (bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
  } else if (kind === "VP8 " && buf.length >= 30) {
    checkDimensions(c, counts,
      buf.readUInt16LE(26) & 0x3fff,
      buf.readUInt16LE(28) & 0x3fff);
  } else {
    c.bump("dimension-invalid");
  }
}

function checkIco(buf, c, counts) {
  if (buf.length < 6) { c.bump("truncated"); return; }
  const entries = buf.readUInt16LE(4);
  if (entries === 0 || 6 + entries * 16 > buf.length) {
    c.bump("truncated");
    return;
  }
  let maxWidth = 0;
  let maxHeight = 0;
  for (let i = 0; i < entries; i++) {
    const at = 6 + i * 16;
    maxWidth = Math.max(maxWidth, buf[at] === 0 ? 256 : buf[at]);
    maxHeight = Math.max(maxHeight,
      buf[at + 1] === 0 ? 256 : buf[at + 1]);
    const size = buf.readUInt32LE(at + 8);
    const offset = buf.readUInt32LE(at + 12);
    if (offset + size > buf.length) c.bump("truncated");
  }
  checkDimensions(c, counts, maxWidth, maxHeight);
}

/* ISO-BMFF (MP4/MOV/AVIF): top-level box walk; AVIF
 * dimensions from the ispe box wherever it nests. */
function checkBmff(buf, c, counts, format) {
  let offset = 0;
  let sawFtyp = false;
  while (offset + 8 <= buf.length) {
    let size = buf.readUInt32BE(offset);
    const type = buf.toString("latin1", offset + 4, offset + 8);
    let header = 8;
    if (size === 1) {
      if (offset + 16 > buf.length) { c.bump("truncated"); return; }
      const big = buf.readBigUInt64BE(offset + 8);
      if (big > BigInt(buf.length)) { c.bump("truncated"); return; }
      size = Number(big);
      header = 16;
    } else if (size === 0) {
      size = buf.length - offset; /* box runs to EOF */
    }
    if (size < header || offset + size > buf.length) {
      c.bump("truncated");
      return;
    }
    if (offset === 0 && type === "ftyp") sawFtyp = true;
    offset += size;
  }
  if (!sawFtyp || offset !== buf.length) c.bump("truncated");
  if (format === "avif") {
    const at = buf.indexOf(Buffer.from("ispe", "latin1"));
    if (at >= 0 && at + 12 <= buf.length)
      checkDimensions(c, counts,
        buf.readUInt32BE(at + 4), buf.readUInt32BE(at + 8));
    else c.bump("dimension-invalid");
  }
}

function checkWebm(buf, c) {
  const head = buf.subarray(0, Math.min(buf.length, 4096))
    .toString("latin1");
  if (!head.includes("webm")) c.bump("truncated");
}

/* ---- SVG safety ---- */
const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'",
  colon: ":", Tab: "\t", NewLine: "\n",
};
function decodeEntities(value) {
  return value
    .replace(/&#(?:x([0-9a-fA-F]+)|([0-9]+));?/g, (m, hex, dec) => {
      const cp = parseInt(hex ?? dec, hex ? 16 : 10);
      if (!cp || cp > 0x10ffff) return "\ufffd";
      try { return String.fromCodePoint(cp); } catch { return "\ufffd"; }
    })
    .replace(/&([A-Za-z]+);/g, (m, name) =>
      Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, name)
        ? NAMED_ENTITIES[name] : m);
}
const DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|gif|webp);base64,([A-Za-z0-9+/=]+)$/i;
function checkSvgRef(rawValue, c, counts) {
  const value = decodeEntities(rawValue)
    .replace(/[\t\n\r]/g, "").replace(/^[\u0000-\u0020]+/, "");
  if (value.startsWith("#")) return; /* fragment: inert */
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(value);
  const scheme = schemeMatch ? schemeMatch[1].toLowerCase() : null;
  if (scheme === "javascript" || scheme === "vbscript") {
    c.bump("svg-javascript-href");
    return;
  }
  if (scheme === "data") {
    const m = DATA_IMAGE_RE.exec(value.replace(/\s+/g, ""));
    if (!m) { c.bump("svg-embedded-data"); return; }
    let decoded;
    try { decoded = Buffer.from(m[2], "base64"); }
    catch { c.bump("svg-embedded-data"); return; }
    if (detectFormat(decoded) !== m[1].toLowerCase())
      c.bump("svg-embedded-data");
    else counts.embeddedDataImages += 1;
    return;
  }
  /* External, protocol-relative, or local-file reference:
   * shipped SVG must be self-contained. */
  c.bump("svg-external-ref");
}
function checkSvg(buf, c, counts) {
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    c.bump("format-mismatch");
    return;
  }
  const body = text.replace(/<!--[\s\S]*?-->/g, "");
  const root = /<svg\b([^>]*)>/i.exec(body);
  if (!root || !/<\/svg\s*>/i.test(body)) {
    c.bump("truncated");
    return;
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(body)) c.bump("svg-doctype",
    (body.match(/<!DOCTYPE|<!ENTITY/gi) || []).length);
  c.bump("svg-script", (body.match(/<script\b/gi) || []).length);
  c.bump("svg-foreign-object",
    (body.match(/<foreignObject\b/gi) || []).length);
  /* Tag-scoped scans so text content and base64 payloads
   * cannot pose as attributes. */
  for (const tagMatch of body.matchAll(/<[a-zA-Z][^>]*>/g)) {
    const tag = tagMatch[0];
    c.bump("svg-event-handler",
      (tag.match(/\son[a-zA-Z]+\s*=/g) || []).length);
    for (const attr of tag.matchAll(
        /\b(?:xlink:href|href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi))
      checkSvgRef(attr[1] ?? attr[2] ?? "", c, counts);
    for (const styleUrl of tag.matchAll(
        /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\)/gi))
      checkSvgRef((styleUrl[1] ?? styleUrl[2] ??
        styleUrl[3] ?? "").trim(), c, counts);
  }
  for (const styleBlock of body.matchAll(
      /<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    if (/@import/i.test(styleBlock[1])) c.bump("svg-external-ref");
    for (const styleUrl of styleBlock[1].matchAll(
        /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\)/gi))
      checkSvgRef((styleUrl[1] ?? styleUrl[2] ??
        styleUrl[3] ?? "").trim(), c, counts);
  }
  /* Dimensions: viewBox wins, else width/height attributes. */
  const attrs = root[1];
  const viewBox = /\bviewBox\s*=\s*"([^"]*)"/i.exec(attrs) ||
    /\bviewBox\s*=\s*'([^']*)'/i.exec(attrs);
  let width = NaN;
  let height = NaN;
  if (viewBox) {
    const parts = viewBox[1].trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4) { width = parts[2]; height = parts[3]; }
  } else {
    const w = /\bwidth\s*=\s*"([\d.]+)"/i.exec(attrs);
    const h = /\bheight\s*=\s*"([\d.]+)"/i.exec(attrs);
    if (w) width = Number(w[1]);
    if (h) height = Number(h[1]);
  }
  checkDimensions(c, counts, width, height);
}

/* Audit one media file's bytes. relPath is site-relative.
 * Returns { counts, violations }; counts carry byte/format/
 * dimension tallies, never values. */
function auditMediaBuffer(relPath, buf) {
  const c = makeChecker();
  const ext = path.posix.extname(relPath).toLowerCase();
  const format = EXT_FORMAT[ext] || null;
  const counts = { bytes: buf.length, format, width: 0,
    height: 0, dimensionParsed: 0, embeddedDataImages: 0 };
  if (buf.length === 0) {
    c.bump("zero-byte");
    return { counts, violations: c.violations() };
  }
  const detected = detectFormat(buf);
  if (format === "svg") {
    if (detected !== null) c.bump("format-mismatch");
    else checkSvg(buf, c, counts);
  } else if (format === null) {
    if (detected !== null) c.bump("format-mismatch");
  } else if (detected !== format) {
    /* AVIF brands mif1/msf1 detect as mp4-family; the ftyp
     * compatible-brand list decides. Accept an .avif whose
     * ftyp box names avif/avis anywhere in its brands. */
    const avifBrand = format === "avif" && detected === "mp4" &&
      buf.length >= 16 &&
      /avif|avis/.test(buf.toString("latin1", 8,
        Math.min(buf.length, 8 + buf.readUInt32BE(0))));
    if (!avifBrand) {
      c.bump("format-mismatch");
      return { counts, violations: c.violations() };
    }
    checkBmff(buf, c, counts, format);
  } else if (format === "png") checkPng(buf, c, counts);
  else if (format === "jpeg") checkJpeg(buf, c, counts);
  else if (format === "gif") checkGif(buf, c, counts);
  else if (format === "webp") checkWebp(buf, c, counts);
  else if (format === "ico") checkIco(buf, c, counts);
  else if (format === "webm") checkWebm(buf, c);
  else checkBmff(buf, c, counts, format); /* mp4/avif */
  return { counts, violations: c.violations() };
}

/* Split violations into findings vs pinned known-legacy.
 * Same contract as A87/A100/A102/A104: a pinned rule whose
 * observed count differs from the pin — including zero —
 * is a finding, so pins cannot go stale silently. */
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
  return "media-asset/" + finding.rule + ": " + finding.count +
    " occurrence(s)" +
    (finding.pinned !== undefined
      ? " (known-legacy pin is " + finding.pinned +
        "; pin stale or defect changed — investigate, " +
        "never re-pin to pass)"
      : "");
}

function walkFiles(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}

/* options.referenced / options.pinnedUnreferenced: Sets of
 * site-relative paths from A92 (release-audit passes them;
 * standalone runs omit them and the split stays unknown). */
function auditTree(rootDir, options = {}) {
  const root = path.resolve(rootDir);
  const siteDir = path.join(root, "site");
  const findings = [];
  const summary = {
    mediaFiles: 0, mediaBytes: 0, mediaPng: 0, mediaJpeg: 0,
    mediaGif: 0, mediaWebp: 0, mediaSvg: 0, mediaIco: 0,
    mediaAvif: 0, mediaMp4: 0, mediaWebm: 0,
    mediaDimensionParsed: 0, mediaEmbeddedDataImages: 0,
    mediaDuplicateFiles: 0, mediaLargestBytes: 0,
    mediaClassificationKnown: 0, mediaReferenced: 0,
    mediaUnreferenced: 0, mediaPinnedUnreferenced: 0,
    mediaKnownLegacy: 0,
  };
  const formatKey = { png: "mediaPng", jpeg: "mediaJpeg",
    gif: "mediaGif", webp: "mediaWebp", svg: "mediaSvg",
    ico: "mediaIco", avif: "mediaAvif", mp4: "mediaMp4",
    webm: "mediaWebm" };
  const hashes = new Set();
  let mediaSeen = 0;
  for (const file of walkFiles(siteDir)) {
    const rel = path.relative(siteDir, file)
      .split(path.sep).join("/");
    const ext = path.posix.extname(rel).toLowerCase();
    const isMediaExt = Object.prototype.hasOwnProperty.call(
      EXT_FORMAT, ext);
    let buf;
    try { buf = fs.readFileSync(file); }
    catch {
      if (isMediaExt)
        findings.push({ check: "media-asset", path: "site/" + rel,
          detail: "media-asset/inventory: 1 occurrence(s)" });
      continue;
    }
    if (!isMediaExt) {
      /* Fail closed on media bytes hiding under another
       * extension; non-media files are other audits' scope. */
      if (buf.length > 0 && detectFormat(buf) !== null) {
        const { violations } = auditMediaBuffer(rel, buf);
        for (const v of violations)
          findings.push({ check: "media-asset",
            path: "site/" + rel, detail: formatDetail(v) });
      }
      continue;
    }
    mediaSeen += 1;
    const { counts, violations } = auditMediaBuffer(rel, buf);
    summary.mediaFiles += 1;
    summary.mediaBytes += counts.bytes;
    summary[formatKey[counts.format]] += 1;
    summary.mediaDimensionParsed += counts.dimensionParsed;
    summary.mediaEmbeddedDataImages += counts.embeddedDataImages;
    summary.mediaLargestBytes = Math.max(
      summary.mediaLargestBytes, counts.bytes);
    const hash = crypto.createHash("sha256").update(buf).digest("hex");
    if (hashes.has(hash)) summary.mediaDuplicateFiles += 1;
    else hashes.add(hash);
    if (options.referenced) {
      summary.mediaClassificationKnown = 1;
      if (options.referenced.has(rel)) summary.mediaReferenced += 1;
      else {
        summary.mediaUnreferenced += 1;
        if (options.pinnedUnreferenced &&
            options.pinnedUnreferenced.has(rel))
          summary.mediaPinnedUnreferenced += 1;
      }
    }
    const applied = applyKnownLegacy("site/" + rel, violations);
    summary.mediaKnownLegacy += applied.knownLegacy;
    for (const finding of applied.findings)
      findings.push({ check: "media-asset", path: "site/" + rel,
        detail: formatDetail(finding) });
  }
  if (mediaSeen === 0)
    findings.push({ check: "media-asset", path: "site",
      detail: "media-asset/inventory: no media files found " +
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
        "Usage: node tools/media-asset-audit.js [--root DIR] [--json]");
      return 0;
    } else {
      console.error("media-asset-audit: unknown argument: " + argv[i]);
      console.error(
        "Usage: node tools/media-asset-audit.js [--root DIR] [--json]");
      return 2;
    }
  }
  const result = auditTree(root);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const s = result.summary;
    console.log("media-asset-audit: " +
      (result.ok ? "PASS" : "FAIL") +
      " (" + result.findings.length + " finding(s))");
    console.log("  media files: " + s.mediaFiles + " (" +
      s.mediaJpeg + " jpeg, " + s.mediaSvg + " svg, " +
      s.mediaPng + " png, " + s.mediaGif + " gif, " +
      s.mediaWebp + " webp, " + s.mediaIco + " ico, " +
      s.mediaAvif + " avif, " + s.mediaMp4 + " mp4, " +
      s.mediaWebm + " webm), " + s.mediaBytes + " bytes; " +
      "dimensions parsed: " + s.mediaDimensionParsed +
      "; embedded data images: " + s.mediaEmbeddedDataImages +
      "; duplicate-content files: " + s.mediaDuplicateFiles +
      "; referenced/unreferenced: " +
      (s.mediaClassificationKnown
        ? s.mediaReferenced + "/" + s.mediaUnreferenced +
          " (" + s.mediaPinnedUnreferenced + " pinned)"
        : "unknown standalone (A92 owns classification)") +
      "; known-legacy pinned occurrences: " + s.mediaKnownLegacy);
    for (const f of result.findings)
      console.log("  [" + f.check + "] " + f.path + ": " + f.detail);
  }
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = {
  auditTree, auditMediaBuffer, detectFormat, applyKnownLegacy,
  formatDetail, RULES, KNOWN_LEGACY, EXT_FORMAT,
};
