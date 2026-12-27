"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const doc = fs.readFileSync(path.join(root,
  "docs/replication-preregistration-b19.md"), "utf8");
const register = fs.readFileSync(path.join(root,
  "docs/architecture/MILESTONE-REGISTER.md"), "utf8");

test("B19 draft status pinned: not approved, cannot move rating", () => {
  assert.match(doc, /DRAFT — NOT APPROVED/);
  assert.match(doc, /Owner approval is required before any/);
  assert.match(doc, /before results exist/);
  assert.match(doc, /\*\*cannot move the rating\*\*/);
  assert.match(doc, /Rating remains \*\*3\.8\/5\*\*/);
  assert.match(doc, /B8[\s\S]{0,80}remains NOT STARTED/);
  assert.match(doc, /not evidence itself/);
  // No approval/achievement claim anywhere in the draft
  assert.ok(!/owner[- ]approved/i.test(doc.replace(/NOT APPROVED/g, "")));
  assert.ok(!/4\.5\/5 (is )?(achieved|earned|awarded)/i.test(doc));
  assert.ok(!/rating (is|moves to|raised to) 4/i.test(doc));
});

test("B19 non-compensatory gates G1-G7 all present", () => {
  assert.match(doc, /non-compensatory/);
  assert.match(doc, /Gates do not compensate/);
  for (const g of ["G1", "G2", "G3", "G4", "G5", "G6", "G7"]) {
    assert.ok(doc.includes(`| ${g} |`), g);
  }
  assert.match(doc, /4\.0 earned first/);
  assert.match(doc, /auditor\/reproduction reviewer can reject/);
  assert.match(doc, /same-model\s+agreement is not independent corroboration/);
});

test("B19 replication cohort distinct from first cohort", () => {
  assert.match(doc, /Disjoint cases/);
  assert.match(doc, /zero overlap of claim IDs/);
  assert.match(doc, /burned practice set/);
  assert.match(doc, /Later intake window/);
  assert.match(doc, /Same frozen system/);
  assert.match(doc, /target 60 included, minimum\s+48/);
  assert.match(doc, /labels sealed before any arm output/);
  assert.match(doc, /beats both frozen fixed and sham/);
  assert.match(doc, /multiplicity-corrected/);
});

test("B19 >=50 resolved + fixed calibration buckets", () => {
  assert.match(doc, /≥50 \*\*resolved\*\* locked predictions/);
  assert.match(doc, /Brier score \*\*and\*\* log-loss/);
  for (const b of ["[0.02–0.20)", "[0.20–0.40)", "[0.40–0.60)",
                   "[0.60–0.80)", "[0.80–0.98]"]) {
    assert.ok(doc.includes(b), b);
  }
  assert.match(doc, /expected calibration error ≤ 0\.10/);
  assert.match(doc, /empty buckets shown as empty/);
  assert.match(doc, /unresolved-due record blocks the gate/);
});

test("B19 kappa bar and independent reproduction", () => {
  assert.match(doc, /kappa ≥ 0\.60/);
  assert.match(doc, /pre-adjudication/);
  assert.match(doc, /kappa < 0\.40 caps/);
  assert.match(doc, /Same-model\s+reviewers never count/);
  assert.match(doc, /No labellers are secured yet/);
  assert.match(doc, /external reviewer \(not the implementer, not a same-model agent\)/);
  assert.match(doc, /Vault\/learning logic \(governed, not shared/);
});

test("B19 anti-farming and correlation controls", () => {
  assert.match(doc, /Cluster cap/);
  assert.match(doc, /exceed 25% of the\s+resolved N/);
  assert.match(doc, /declared at lock time, not after outcomes/);
  assert.match(doc, /One event, one count/);
  assert.match(doc, /effective N/);
  assert.match(doc, /Near-certain farming/);
  assert.match(doc, /never a default\s+0\.50 comparator/);
});

test("B19 stopping rules: fixed-N, no peeking, failure is a result", () => {
  assert.match(doc, /Fixed-N, no optional stopping/);
  assert.match(doc, /no\s+interim Brier\/kappa\/arm peeking/);
  assert.match(doc, /mathematically\s+unreachable/);
  assert.match(doc, /Blind extension only/);
  assert.match(doc, /Failure is a result/);
  assert.match(doc, /changed\s+bar requires fresh data/);
});

test("B19 references existing docs instead of duplicating them", () => {
  for (const p of ["docs/prediction-resolution-readiness.md",
                   "docs/independent-labelling-protocol.md",
                   "docs/avx-m45-baseline-and-evidence.md"]) {
    assert.ok(doc.includes(p), p);
    assert.ok(fs.existsSync(path.join(root, p)), p);
  }
  assert.match(doc, /Owner decisions required/);
});

test("B19 register row: draft, B8 still NOT STARTED, rating frozen", () => {
  const b19 = register.split("\n").find(l => l.startsWith("| B19 |"));
  assert.ok(b19, "B19 row exists");
  assert.match(b19, /DRAFT/);
  assert.match(b19, /owner approval/i);
  const b8 = register.split("\n").find(l => l.startsWith("| B8 |"));
  assert.ok(b8 && b8.includes("NOT STARTED"), "B8 unchanged");
  assert.match(register, /Rating frozen \*\*3\.8\/5\*\*/);
});
