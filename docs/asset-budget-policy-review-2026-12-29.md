# Asset-budget policy review — 2026-12-29

**Finding:** The 7,590,920-byte ceiling is a frozen, zero-headroom audit baseline for the total on-disk `site/` tree. It protects against silent growth of the shipped asset footprint. The A92 audit explicitly measures bytes on disk, uncompressed; it does not measure wire weight (gzip/Brotli), actual load time, hosting cost, or browser storage consumption.

This is therefore a **release-governance/audit number**, not a demonstrated user-facing performance or cost limit. The available A92 record does not supply a quantified rationale for why 7,590,920 bytes, rather than another threshold, is the correct ceiling.

Related controls are distinct:
- A45 pins uncompressed page totals and JS/CSS subtotals. These are page-weight proxies, not measured load-time results.
- A50 pins service-worker precache count/bytes. This is a direct offline-shell footprint constraint, but does not establish runtime cache success or total device storage behaviour.
- A90 binds precached content to the service-worker cache version, protecting against stale offline content after shipped bytes change.

The existence of A45/A50/A90 does not make the total-tree ceiling itself a load-time, offline-storage, or hosting-cost measurement.

## Decision status

- Do not raise or re-pin the 7,590,920-byte ceiling merely to clear CI.
- Do not trim solely to satisfy this number until the owner decides whether the static total-tree regression policy is itself worth retaining.
- If retained, document its purpose as a conservative shipped-footprint governance limit, and keep it separate from measured transfer-size, page-weight, offline-precache, and runtime performance metrics.
- If replaced, define a new evidence-backed policy in a separately approved change; do not silently weaken the current gate.
- No assets have been deleted, moved, minified, or trimmed for this review.

## Evidence reviewed

- `docs/asset-weight-audit-a92.md` at Step 2 candidate `601fba7c45770b5373631de7856a875027fa7e4a`: 156-file inventory; on-disk uncompressed bytes; zero-headroom total-tree ceiling; explicit statement that wire weight is not measured.
- The same A92 document directs page-weight review to A45 and reports the service-worker precache budget separately.
- F5 candidate `ee5645fa3d73c32fc8ee441c65ea455b884fc984` CI run 954: the current F5-only candidate exceeds the total-tree ceiling by 9,166 bytes; separate A45 page-weight, A50 precache, A90 cache-version and SHA256SUMS checks also fail. These failures are not evidence that the 7,590,920 threshold measures real load time or hosting cost.

**Conclusion:** 7,590,920 protects a measurable static on-disk footprint policy, but no quantified user-facing limit has been demonstrated for that exact number. The trim requirement is therefore under policy review, not automatically authorized.
