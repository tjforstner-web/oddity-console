# Prediction Resolution Readiness Packet (B15)

Status: 9 eligible locked predictions, resolved **N=0**. Nothing in
this packet resolves, scores, or excludes any prediction. A scheduled
date without an executed check is never a completed resolution.
Rating remains 3.8/5; Brier is unscored until executed resolutions
exist. No selective exclusion: every due prediction is resolved,
voided/tied only under its locked rule, or reported unresolved-due
(blocking gate20/gate50).

## Locked predictions and resolution schedule

| # | Proposition (summary) | Resolution date | Source of truth |
|---|---|---|---|
| 1 | Canada Dec 2026 CPI ≤2.4% first release (p=0.55) | 2027-01-18 | Statistics Canada |
| 2 | Bank of Canada holds 2.75% (p=0.62) | 2027-01-27 | Bank of Canada |
| 3 | FOMC holds 4–4.25% (p=0.58) | 2027-01-27 | Federal Reserve |
| 4 | NFC champion wins Super Bowl LXI (p=0.56) | 2027-02-14 | NFL official result |
| 5 | Copernicus warmest January 2027 (p=0.82) | by 2027-03-31 | Copernicus Climate Change Service bulletin |
| 6–9 | Four prior eligible locked predictions (incl. forward seeds S1 BTC ≤$35,000 USD by 2027-02-28 check 2027-03-01; S3 MetaMask AI GA by 2027-03-17 check 2027-03-18; S4 MH370 wreckage by 2027-03-17 check 2027-03-18; UK warmest 2026 check 2027-01-05) | per locked record | per locked record sourceOfTruth |

Exact proposition text, tie/void rules, comparator and provenance
live in the locked ledger records — this packet never overrides them.

## Executed-check procedure (each resolution)

1. On/after the resolution date (earlier only with locked
   early-resolution evidence), fetch the source of truth directly.
2. Record: executed-check confirmation, check date, source,
   outcome 0/1 (or void/tie with exact locked-rule citation and
   condition evidence), and bind the resolution to the locked
   record hash. Duplicate overwrite is refused.
3. Resolutions are operator self-attested unless independently
   reproduced; say so. The ledger hash chain is unanchored until
   the owner chooses an anchoring method (A7).
4. Score only via the ledger: Brier/log-loss vs the comparator
   locked at prediction time, calibration buckets, voided/tied
   reported separately and never inflating N.
5. Report N, unresolved-due count, and void/tie share every time.
   Gate20 needs ≥20 resolved beating base-rate with no due record
   hidden; gate50/replication is the 4.5 evidence route (B8).

## Schedule

- 2027-01-05 UK warmest check; 2027-01-18 CPI; 2027-01-27 BoC+FOMC;
  2027-02-14 Super Bowl; 2027-03-01 S1; 2027-03-18 S3/S4;
  by 2027-03-31 Copernicus. Daily sweep for due records.
