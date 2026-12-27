# Prediction Resolution Readiness Packet (B15, updated B18)

Status: **22 eligible locked predictions, resolved N=0** (4 prior
eligible + 5 locked 2026-12-26 + 13 locked in B16 on 2026-12-27;
see `docs/prediction-lock-candidates-b16.md`). Nothing in this
packet resolves, scores, publishes, or excludes any prediction.
A scheduled date without an executed check is never a completed
resolution. Rating remains 3.8/5; Brier/log-loss are unscored
until executed resolutions exist. No selective exclusion: every
due prediction is resolved, voided/tied only under its locked
rule, or reported unresolved-due (blocking gate20/gate50).

Exact proposition text, probability, comparator, tie/void rules
and provenance live in the locked ledger records — this packet
never overrides them. Where this packet and a locked record
disagree, the locked record governs and the discrepancy is
reported, not silently resolved in either direction.

## Locked predictions and resolution schedule (Jan–Mar 2027)

Chronological by resolution/check date. Origin: **P** = prior
eligible (4), **D26** = locked 2026-12-26 (5), **B16** = locked
2026-12-27 (13). 4 + 5 + 13 = 22.

| # | Check date | Origin | Proposition (summary) | Source of truth |
|---|---|---|---|---|
| 1 | 2027-01-05 | P | UK warmest 2026 | per locked record sourceOfTruth |
| 2 | 2027-01-06 | B16 | Euro area Dec 2026 annual inflation flash estimate ≤3.6% (p=0.44 vs comparator 0.42) | Eurostat flash estimate |
| 3 | 2027-01-18 | D26 | Canada Dec 2026 CPI ≤2.4% first release (p=0.55) | Statistics Canada |
| 4 | 2027-01-20 | B16 | UK Dec 2026 CPI 12-month rate ≤3.5% first release (p=0.64 vs 0.72) | ONS CPI bulletin |
| 5 | 2027-01-22 | B16 | Bank of Japan holds policy rate around 1.5% (p=0.74 vs 0.80) | Bank of Japan statement |
| 6 | 2027-01-27 | D26 | Bank of Canada holds 2.75% (p=0.62) | Bank of Canada |
| 7 | 2027-01-27 | D26 | FOMC holds 4–4.25% (p=0.58) | Federal Reserve |
| 8 | 2027-01-28 | B16 | US Q4 2026 real GDP advance estimate ≥1.5% annualised (p=0.55 vs 0.62) | BEA advance estimate |
| 9 | 2027-01-30 | B16 | No candidate declared Nigeria president-elect from 16 Jan 2027 first ballot (p=0.54 vs 0.46) | INEC official declaration |
| 10 | 2027-01-31 | B16 | Carlos Alcaraz wins 2027 Australian Open men's singles (p=0.55 vs 0.60) | Australian Open official result |
| 11 | 2027-02-04 | B16 | Bank of England raises Bank Rate above 4% (p=0.66 vs 0.60) | Bank of England MPC summary |
| 12 | 2027-02-08 | B16 | ROSALÍA *LUX* wins Album of the Year, 69th Grammys 7 Feb (p=0.54 vs 0.48) | Recording Academy winners list |
| 13 | 2027-02-09 | B16 | Reserve Bank of Australia holds cash rate at 4.85% (p=0.72 vs 0.78) | RBA monetary policy decision |
| 14 | 2027-02-14 | D26 | NFC champion wins Super Bowl LXI (p=0.56) | NFL official result |
| 15 | 2027-03-01 | P | S1: BTC ≤$35,000 USD by 2027-02-28 (check 2027-03-01) | per locked record sourceOfTruth |
| 16 | 2027-03-13 | B16 | France wins 2027 Six Nations Championship (p=0.44 vs 0.40) | Six Nations final table |
| 17 | 2027-03-14 | B16 | Estonian Centre Party wins most votes, 7 Mar Riigikogu election (p=0.70 vs 0.66) | Estonia National Electoral Committee |
| 18 | 2027-03-15 | B16 | *The Odyssey* wins Best Picture, 99th Academy Awards 14 Mar (p=0.60 vs 0.54) | Academy official winners |
| 19 | 2027-03-15 | B16 | NVIDIA Q4 FY27 reported revenue exceeds $130.4B (p=0.66 vs 0.48) | NVIDIA earnings release / SEC filing |
| 20 | 2027-03-18 | P | S3: MetaMask AI GA by 2027-03-17 (check 2027-03-18) | per locked record sourceOfTruth |
| 21 | 2027-03-18 | P | S4: MH370 wreckage found by 2027-03-17 (check 2027-03-18) | per locked record sourceOfTruth |
| 22 | by 2027-03-31 | D26 | Copernicus warmest January 2027 (p=0.82) | Copernicus Climate Change Service bulletin |

Monthly counts: January 10, February 4, March 8 — total 22.
Cumulative due: 10 by 2027-01-31, 14 by 2027-02-14, 19 by
2027-03-15, 21 by 2027-03-18, 22 by 2027-03-31. The earliest
date a 20th resolution can exist is therefore the 2027-03-18
check (S3/S4), and only if at most one earlier record has
voided/tied and every due check has actually been executed.
Gate20 arithmetic: ≥20 *resolved* beating the locked
comparators on Brier/log-loss; with 22 locked the buffer is
exactly 2 voids/ties — a third void/tie makes gate20
unreachable from this set alone and must be reported as such,
not papered over by adding locks after outcomes are known.

## Correlation caveat — 22 locked is not 22 independent bets

Several locks share common factors, so outcomes will correlate
and the effective independent sample is smaller than 22:

- **UK inflation → Bank of England:** UK Dec CPI (20 Jan) and
  BoE raise (4 Feb) are directly linked; the CPI print is an
  input to the MPC decision.
- **Global energy/inflation factor:** Euro area inflation
  (6 Jan), Canada CPI (18 Jan), UK CPI (20 Jan) share energy
  base effects; BoJ (22 Jan), Bank of Canada (27 Jan), FOMC
  (27 Jan), BoE (4 Feb) and RBA (9 Feb) are five central-bank
  decisions reacting to overlapping global inflation/energy
  shocks. That is 8 of 22 in one macro cluster.
- **US macro:** FOMC (27 Jan), US GDP advance (28 Jan) and
  NVIDIA revenue (by 15 Mar) share US demand/conditions.
- **Awards sentiment:** Grammy Album of the Year (7 Feb) and
  Oscar Best Picture (14 Mar) are different electorates but
  both ride critical-consensus momentum.
- Genuinely idiosyncratic: Nigeria first ballot, Alcaraz,
  Super Bowl, Estonia, Six Nations, BTC seed, MetaMask seed,
  MH370 seed, UK warmest 2026, Copernicus warmest January
  (the last two share a warming trend but different windows).

Gate reporting must state this caveat every time: aggregate
Brier/log-loss over correlated locks is descriptive, its
uncertainty is wider than N=22 independent trials would
imply, and no independence or significance claim may be made
without a pre-registered method that accounts for the
clusters above. Beating the comparator on a correlated
cluster is weaker evidence than the same margin spread across
independent domains — say so in the report, do not bury it.

## No selective exclusion

- Every one of the 22 is accounted for in every report:
  resolved (0/1), voided/tied under its exact locked rule, or
  unresolved-due. Counts must sum to 22; a missing record is
  a defect, not an exclusion.
- Void/tie only where the pre-registered locked rule's
  condition is met, with the rule cited verbatim and condition
  evidence recorded. An inconvenient, embarrassing or
  comparator-losing outcome is never a void reason. Source
  temporarily unavailable is not a void unless the locked
  rule says so — it is unresolved-due until checked.
- Voided/tied records are reported separately, never count
  toward resolved N, and never inflate gate counts.
- Late checks are still executed and recorded as late; a due
  record is never dropped for being overdue. Unresolved-due
  count >0 blocks any gate20/gate50 claim.
- No post-hoc redefinition: proposition, threshold, vintage
  (flash/first-release/advance where locked), comparator and
  source of truth are exactly as locked. Later data revisions
  do not reopen a resolution taken on the locked vintage.
- New locks added later form their own cohort and are reported
  separately; they cannot backfill voids in this set to reach
  a gate after outcomes are known.

## Executed-check procedure (each resolution)

1. **Before the check:** verify the ledger hash chain
   (`verifyLedger`) and confirm the record being resolved is
   the locked record (hash match). A chain failure stops
   resolution work until reported — never resolve against a
   tampered or unverifiable ledger.
2. **Timing:** execute on/after the check date above, at the
   locked deadline where one is specified. Earlier only with
   locked early-resolution evidence (e.g. an outcome already
   mathematically settled under the locked test); record why.
3. **Fetch the source of truth directly** — the official
   release named in the locked record, not a summary of it.
   Record the evidence passage, URL, retrievedAt timestamp,
   locator, and SHA-256 of the passage, mirroring lock-time
   provenance.
4. **Record the resolution** bound to the locked record hash:
   executed-check confirmation, check date/time, checker
   identity, source, outcome 0/1 — or void/tie with exact
   locked-rule citation and condition evidence. Duplicate
   overwrite is refused; a corrected resolution is a new,
   explicitly superseding record, never a silent edit.
5. **Attestation honesty:** resolutions are operator
   self-attested unless independently reproduced; say which,
   every time. Same-model agreement is not corroboration.
   The ledger hash chain is unanchored until the owner
   chooses an anchoring method (A7) — resolutions inherit
   that limit and must disclose it.
6. **Score only via the ledger:** Brier/log-loss against the
   comparator locked at prediction time (never a comparator
   chosen after the outcome), calibration buckets, voided/
   tied reported separately and never inflating N.
7. **Report every time:** resolved N, unresolved-due count,
   void/tie count and share, the correlation caveat above,
   and cumulative due vs executed. Nothing auto-publishes;
   publication remains the owner's explicit decision.

## Schedule summary

- **January 2027 (10):** 01-05 UK warmest; 01-06 Euro
  inflation; 01-18 Canada CPI; 01-20 UK CPI; 01-22 BoJ;
  01-27 BoC + FOMC; 01-28 US GDP; 01-30 Nigeria; 01-31
  Alcaraz/Australian Open.
- **February 2027 (4):** 02-04 BoE; 02-08 Grammys deadline;
  02-09 RBA; 02-14 Super Bowl LXI.
- **March 2027 (8):** 03-01 S1 BTC; 03-13 Six Nations;
  03-14 Estonia deadline; 03-15 Oscars + NVIDIA deadlines;
  03-18 S3 MetaMask + S4 MH370; by 03-31 Copernicus.
- Daily sweep for due records from 2027-01-05; a sweep that
  finds a due record without an executed check reports it
  unresolved-due — the sweep itself resolves nothing.
