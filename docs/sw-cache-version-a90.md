# A90 — Service-worker cache-version bump for A87 site bytes

Status: IMPLEMENTED on branch `milestone/a90-sw-cache-version`, NOT
deployed/published. Rating 3.8/5 frozen; Gate A CONDITIONAL FAIL,
Gate B FAIL/BLOCKED unchanged. Frozen grader untouched.

## Problem

A87 changed six `site/` files (`site/intelligence/index.html`,
`site/domains/index.html`, `site/domains/crypto/index.html`,
`site/research/index.html`, `site/updates.html`,
`site/css/styles.css`) without bumping `CACHE_VERSION` in
`site/sw.js` (was `a57-v1`).

The worker is network-first for same-origin GETs, so online
visitors always got fresh bytes. But `intelligence/` is in the
precache list, so the offline fallback could serve the pre-A87
intelligence shell indefinitely, and with no version change the
activate step would never purge the `a57-v1` shell/runtime caches.
The other five A87 files are not precached; they are runtime-cached
on visit and could likewise serve stale bytes offline.

Precache check: `site/css/styles.css`, `site/updates.html`,
`research/`, `domains/`, `domains/crypto/` are NOT precached;
`intelligence/` IS (55 precache entries total). Existing drift
checks (A50 precache-vs-referenced-assets test, release-audit
`sw-precache`) pin the precache *list*, not precached *contents* —
nothing failed when precached bytes changed under a stale version.

## Fix

- `site/sw.js`: `CACHE_VERSION` `a57-v1` → `a90-v1` (existing
  naming pattern). Activate already deletes every older
  `apexvoidx-*` cache; update lifecycle is A55-pinned.
- Exact-version pins updated in place (never weakened):
  `tests/a50-offline-recovery.test.js`,
  `tests/a52-home-sw.test.js`,
  `tests/a54-home-sw-data-precache.test.js`,
  `tests/a55-sw-update-lifecycle.test.js`.
  `tests/a48-seo-deploy-prep.test.js` pins the historical
  `a57-v1` statement in the morning deploy-prep doc; that doc is
  integrator-owned and the statement was true when written, so it
  is left unchanged.
- New regression pin `tests/a90-sw-cache-version.test.js`: SHA-256
  manifest hash over every precached file's bytes, tied to the
  version string. Any future edit to a precached `site/` file —
  including the two precached data JSON files — fails the suite
  until `CACHE_VERSION` is bumped and the pin updated in the same
  change. Deterministic, no network; includes a mutation
  self-check proving the hash covers the bytes.

## Limits

- No browser run for A90 (no browser download); the bump relies on
  the A54/A55 browser-verified update lifecycle plus unit pins.
  Real-browser/physical verification of the a90-v1 purge remains
  UNVERIFIED until a deploy-time check.
- Data-file edits under `site/data/` that are precached now also
  force a version bump + pin update. That is intentional (offline
  fallback bytes changed), but it is one extra step in any future
  data refresh that touches those files.
- Undo: delete the worktree/branch; nothing deployed.
