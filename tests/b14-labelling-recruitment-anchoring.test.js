"use strict";
/* B14: independent-labelling recruitment/anchoring packet (docs only).
   Pins the owner checklist so it cannot drift into claiming labellers,
   sending anything, or weakening the B13/A31 blindness + hash rules.
   No labellers are secured by this packet; B6 stays owner-blocked. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const packet = () =>
  read("docs/independent-labelling-recruitment-anchoring-packet.md");

test("packet exists, is prep-only, and claims no labellers", () => {
  const d = packet();
  assert.match(d, /Milestone B14/);
  assert.match(d, /No labellers are secured/);
  assert.match(d, /nobody has been contacted/i);
  assert.match(d, /templates? (?:in this packet )?(?:are|is) unsent/i);
  assert.match(d, /B6[^.\n]*BLOCKED \(owner\)/);
  assert.match(d, /rating (?:remains|stays) 3\.8\/5/i);
  assert.match(d, /same-model reviewers do not count/i);
  assert.match(d, /caller-asserted/);
  // Never present recruitment/anchoring as already done.
  assert.doesNotMatch(d,
    /(?<!No )labellers are (?:secured|recruited|engaged|hired)/i);
  assert.doesNotMatch(d,
    /labellers (?:were|have been) (?:secured|recruited|engaged|hired)/i);
  assert.doesNotMatch(d, /invitations? (?:were|have been) sent/i);
  assert.doesNotMatch(d, /hashes (?:were|have been) anchored/i);
});

test("owner checklist secures two labellers plus a distinct adjudicator", () => {
  const d = packet();
  for (const re of [
    /two independent human labellers/i,
    /third distinct (?:human )?adjudicator/i,
    /conflict/i, /financial interest/i, /prior exposure/i,
    /must not (?:use|delegate to)[^.\n]*(?:AI|LLM|agent)/i,
    /compensation[^.\n]*not[^.\n]*(?:contingent|depend)/i,
    /consent/i, /withdraw/i, /pseudonymous labellerId/i,
    /never commit[^.\n]*personal/i,
    /practice cases/i, /burned/i,
    /screening/i, /eligibility/i,
  ]) assert.match(d, re, String(re));
  // Owner-only gates: sending, spending, method choice stay Tyson's.
  assert.match(d, /owner[^.\n]*(?:approves|decides)[^.\n]*before[^.\n]*sent/i);
  assert.match(d, /no spending[^.\n]*authori[sz]ed/i);
});

test("blindness workflow uses the A31 panel exactly as built", () => {
  const d = packet();
  for (const s of ["human-audit-labelling.js", "human-audit-ui.js",
    "packetHash", "coordinatorHash", "submissionHash",
    "supported", "contradicted", "uncertain"])
    assert.ok(d.includes(s), s);
  assert.match(d, /labellers and the adjudicator must not use (?:the|this) panel/i);
  assert.match(d, /coordinator record[^.\n]*never[^.\n]*sent to labellers or the adjudicator/i);
  assert.match(d, /only the (?:blind )?packet[^.\n]*template/i);
  assert.match(d, /provenance[^.\n]*(?:verbatim|leak)/i);
  assert.match(d, /kappa[^.\n]*pre-adjudication/i);
  assert.match(d, /n ?< ?20/);
  assert.match(d, /kappa (?:<|below) 0\.40/);
  assert.match(d, /adjudicator[^.\n]*only after[^.\n]*kappa/i);
  assert.match(d, /disagreement[^.\n]*only/i);
  assert.match(d, /Wilson 95%/);
  assert.match(d, /abstentions?[^.\n]*separate/i);
  assert.match(d, /seed[^.\n]*never[^.\n]*(?:share|sent|given)[^.\n]*labellers/i);
});

test("hash anchoring steps are ordered, hashes-only, and method is owner's", () => {
  const d = packet();
  assert.match(d, /A7[^.\n]*owner (?:method )?decision/i);
  assert.match(d, /hashes only/i);
  assert.match(d, /never anchor[^.\n]*(?:coordinator|packet) contents/i);
  assert.match(d, /unkeyed/i);
  assert.match(d, /submittedAt[^.\n]*caller-asserted/i);
  // Order: packet+coordinator anchored before packet sent; each
  // submission anchored on receipt before assess; assess record
  // anchored before adjudicator engaged; final record anchored.
  const steps = [
    /anchor[^.\n]*packetHash[^.\n]*coordinatorHash[^.\n]*before[^.\n]*(?:packet is sent|sending)/i,
    /anchor[^.\n]*submissionHash[^.\n]*on receipt[^.\n]*before[^.\n]*assess/i,
    /anchor[^.\n]*assess[^.\n]*before[^.\n]*adjudicator/i,
    /anchor[^.\n]*final[^.\n]*record/i,
  ];
  let last = -1;
  for (const re of steps) {
    const i = d.search(re);
    assert.ok(i > last, "anchoring step out of order: " + re);
    last = i;
  }
  for (const re of [/verify/i, /receipt/i, /sha256sum/])
    assert.match(d, re, String(re));
});

test("protocol and register point at B14 without unblocking B6/A7", () => {
  const proto = read("docs/independent-labelling-protocol.md");
  assert.match(proto, /independent-labelling-recruitment-anchoring-packet\.md/);
  assert.match(proto, /No labellers secured yet/);
  // A31 wired B13 into the Intelligence page; stale "not wired" must go.
  assert.doesNotMatch(proto, /not wired into any page/);
  assert.match(proto, /A31/);
  const reg = read("docs/architecture/MILESTONE-REGISTER.md");
  const b14 = reg.split("\n").find((l) => l.startsWith("| B14 |"));
  assert.ok(b14, "B14 register row");
  assert.match(b14, /IMPLEMENTED — UNVERIFIED/);
  assert.match(b14, /no labellers secured/i);
  assert.match(b14, /no deploy/i);
  const b6 = reg.split("\n").find((l) => l.startsWith("| B6 |"));
  assert.match(b6, /BLOCKED \(owner\)/);
  const a7 = reg.split("\n").find((l) => l.startsWith("| A7 |"));
  assert.match(a7, /BLOCKED \(owner decision\)/);
});
