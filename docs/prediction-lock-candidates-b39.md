# Prediction Lock Candidates B39 — Jan–Mar 2027 gate20 void buffer (Option A)

Status: **7 additional predictions locked** 2026-12-28T06:10:49.359Z via
`prediction-ledger.js` validation (`validateDraft` + `lockPrediction`),
hash-chained from the B32 head
(prev head `611892916263d38c2a8ed808d5d0d88ee56cc4b2e519353588e10eba0984b2c0`, new head
`9d99deccf09025dd0a0b02fa4e44c06977bbe2af8e66fa7902ad3e8dbf95d2d3`). Combined Dec 26 (5) + B16 (13) + B20 (14) + B22 (14) + B23 (8) + B32 (8) + B39 (7) ledger
`verifyLedger` ok, 69 records, no errors/warnings, 0 duplicate
ids/hashes/propositions. This tranche exists because B38 found
that under recommended Option A (seeds excluded + the 5
undocumented comparator-0.50 flagged records excluded) the
gate20 void buffer was only **1** (21 effective due on/before
2027-03-17, earliest 20th due 2027-03-15) and the gate50 buffer
**7**. All 7 B39 deadlines fall 1 Feb–17 Mar 2027, inside the
gate20 window, restoring both buffers (see arithmetic below).
73 eligible locked is not 73 resolved: gate20/gate50 still need
executed resolutions beating locked comparators, and resolved
N remains 0. Nothing here scores, resolves, publishes or deploys.
Rating remains **3.8/5**. Record JSON stays in workspace
(`~/workspace/oddity-intelligence/prediction-ledger-b39-2026-12-28.json`),
not committed; this doc is the committed audit trail. Same-model
locking is not independent verification.

Provenance caveat: evidence passages below are exact search-index
excerpts retrieved 2026-12-28; locators name the page section and
the price/model date inside the excerpt. Passage SHA-256 values
hash the excerpt as recorded, so any later page edit is detectable
against this record, but excerpt-level provenance is weaker than
full-page capture and is disclosed as such.

## Method / anti-farming / correlation caps

- Comparator is the strongest citable benchmark found (market price,
  model frequency, analyst consensus), never a default
  0.50. Every B39 probability sits meaningfully *below* its
  comparator (gaps 0.056–0.08): the edge claim is that
  favourites/consensus are systematically a little overpriced at
  this horizon, and Brier vs comparator punishes us if wrong.
  Where benchmarks disagreed (Ireland Six Nations bookmaker fair
  chance 25.8% vs simulation 41%), the comparator is their disclosed
  midpoint rather than the friendlier number; where five models
  bracketed Anaphylm (61–81%), the comparator is their median.
- No near-certain farming: all 7 comparators lie in [0.22, 0.77];
  none is >=0.90 or <=0.10 (B19 proposed cap).
- Domains (B39): business x1, culture x1, technology x1, science x1,
  sports x1, health x1, politics x1 — seven domains, zero macro.
  Resolution spread by deadline month: 2027-02 x2, 2027-03 x5
  (all deadlines on or before 17 Mar 2027, so every lock is
  gate20-window supply).
- Correlation caps, declared at lock time: macro cluster in B39 is
  0/7 — every buffer lock is non-macro. Cumulatively the macro
  cluster is 11/73 (15.1%), inside the B19 proposed 25% cap.
  Sports is 1/7 in B39 and 16/73 cumulative (21.9%), inside the
  25% cap at lock time; gate reporting must recompute shares on
  the resolved set, not the locked set. Declared pairwise/cluster
  links: Ireland Six Nations with the B16 France Six Nations lock
  (same tournament — strongly negatively linked, not independent);
  RAYE Record of the Year with the B16 ROSALÍA Album of the Year
  lock (same ceremony, overlapping voter pool); Gemini Neon with
  the B32 GPT Astra, B22 GPT-7/Claude 6 and B23 Gemini Krypton
  locks (AI-race factor); New Glenn with the B32 Starship January
  launch, B22 Starship refuelling-demo and Artemis III locks
  (shared launch-cadence factor); Anaphylm with the B32/B22/B23
  FDA locks (shared FDA-review factor); Microsoft revenue with
  the B32 Apple and B22/B23 big-tech revenue locks (big-tech
  earnings factor); Netherlands PRO with the B32 NSW and B16
  Estonia election locks only weakly (separate electorates, shared
  polling-model error factor). 73 locked is not 73
  independent bets; gate reporting must say so, with raw N and
  cluster-adjusted effective N (B19 draft).
- Every lock: exact proposition, resolution test, source of truth,
  deadline, tie rule, pre-registered void rule, counter-search,
  comparator derivation, probability rationale, independence roots,
  and evidence passages with URL, retrievedAt, locator and SHA-256.
- The B37 Option A decision remains Tyson's and unrecorded; this
  tranche assumes Option A accounting only to size the buffer and
  records no owner decision. S1/S3/S4 rules likewise remain an
  owner decision; nothing here backdates rules for them.

## Locked predictions

| # | Proposition | p | Comparator | Deadline (UTC) | Domain | Source of truth |
|---|---|---|---|---|---|---|
| 1 | Microsoft fiscal Q2 2027 reported revenue is at least 96.5 billion US dollars | 0.69 | 0.77 | 2027-02-01T23:59:00Z | business | Microsoft fiscal Q2 2027 earnings release (official results announcement) |
| 2 | WHERE IS MY HUSBAND! by RAYE wins Record of the Year at the 69th Grammy Awards on 7 February 2027 | 0.23 | 0.286 | 2027-02-08T23:59:00Z | culture | Recording Academy official 69th Grammy Awards results |
| 3 | Google publicly releases a Gemini Neon model version 4.1 or higher on or before 28 February 2027 | 0.25 | 0.31 | 2027-03-01T23:59:00Z | technology | Google DeepMind official model documentation and release announcements |
| 4 | Blue Origin launches a New Glenn rocket before 1 March 2027 | 0.16 | 0.22 | 2027-03-01T23:59:00Z | science | Blue Origin official launch record / FAA launch licensing record for the flight |
| 5 | Ireland wins the 2027 Six Nations Championship | 0.27 | 0.334 | 2027-03-14T23:59:00Z | sports | Six Nations official final championship table 2027 |
| 6 | FDA approves Anaphylm sublingual film for type I allergic reactions including anaphylaxis by 16 March 2027 | 0.63 | 0.7 | 2027-03-17T23:59:00Z | health | FDA approval announcement / Aquestive Therapeutics press release reporting FDA action on Anaphylm |
| 7 | PRO wins the most seats across all twelve Dutch Provincial Councils combined in the 17 March 2027 provincial elections | 0.67 | 0.74 | 2027-03-17T23:59:00Z | politics | Kiesraad / official Dutch provincial election results 2027 |

## Per-lock detail

### pred-20261228-microsoft-q2fy27-revenue-ge965-2027

- Proposition: Microsoft fiscal Q2 2027 reported revenue is at least 96.5 billion US dollars
- Probability 0.69 vs comparator 0.77
- Comparator derivation: Kalshi revenue markets price Microsoft fiscal Q2 2027 revenue above 96.5 billion USD at 76 to 78 percent in December 2026 reads; comparator 0.77 is the midpoint of that market range, not a 0.50 default
- Probability rationale: Consensus revenue 96.65B sits barely above the threshold inside 96.0-97.1B guidance, one provider consensus reads 98.6B against others at 96.4-96.7B, and capex above 50B with capacity delays is flagged; shaded below comparator
- Resolution test: Microsoft fiscal Q2 2027 earnings release reports total revenue at least 96.5 billion USD true; below false; first reported figure only
- Source of truth: Microsoft fiscal Q2 2027 earnings release (official results announcement); deadline 2027-02-01T23:59:00Z (America/Toronto)
- Tie rule: exactly 96.5 billion USD counts true (at least)
- Void rule: void only if fiscal Q2 2027 results are not reported by 2027-02-28 (pre-registered)
- Counter-search: Searched guidance range 96.0-97.1B straddling the threshold, the 98.6B outlier consensus, capex above 50B and 3P capacity delays as counter-evidence
- Independence roots: octagonai.co, stocknews.ai, research.thirdmoment.io
- Record hash: `bd1e6f384399bf5eb0c0a40c6254695e3d163d0ca8689ab1850e92a0ee25655d` (prev `611892916263d38c2a8ed808d5d0d88ee56cc4b2e519353588e10eba0984b2c0`)
- Evidence:
  - "Kalshi revenue markets price a 76 percent **probability** that revenue exceeds **$96.5** billion" — OctagonAI Microsoft Q2 2027 earnings timing, https://www.octagonai.co/markets/financials/earnings-kpis/when-will-microsoft-release-its-q2-2027-earnings/, retrievedAt 2026-12-28T06:10:00.000Z, locator: Kalshi market summary, December 2026, passageSha256 `5599fbc0fca2b090e00082ea8f03411bff2fab66259c03e8dff8374c56a364db`
  - "Revenue estimate $96.65B" — StockNews.AI Microsoft earnings date, https://stocknews.ai/earnings/msft, retrievedAt 2026-12-28T06:10:00.000Z, locator: FMP consensus estimate, data updated Dec 26 2026, passageSha256 `5a427ab08a7398fb0bd4a4f233e4f402a89cf75efd507466eb3678c65650070f`

### pred-20261228-raye-grammy-record-of-year-2027

- Proposition: WHERE IS MY HUSBAND! by RAYE wins Record of the Year at the 69th Grammy Awards on 7 February 2027
- Probability 0.23 vs comparator 0.286
- Comparator derivation: Polymarket Record of the Year market prices WHERE IS MY HUSBAND! by RAYE highest at 28.6% on 28 Dec 2026 03:00 UTC; comparator 0.286 is that market price
- Probability rationale: Kalshi reads lower at 25%, the Polymarket midpoint sits in a wide 25.1-39.4 cent book, and two rivals sit within six points; shaded below comparator
- Resolution test: Official Recording Academy 69th Grammy Awards result declares WHERE IS MY HUSBAND! Record of the Year winner true; any other winner false
- Source of truth: Recording Academy official 69th Grammy Awards results; deadline 2027-02-08T23:59:00Z (America/Toronto)
- Tie rule: a declared tie including WHERE IS MY HUSBAND! counts true; a tie without it counts false
- Void rule: void only if the 69th Grammy Awards ceremony is cancelled and no Record of the Year winner is declared by 2027-03-15 (pre-registered)
- Counter-search: Searched Kalshi at 25%, the wide bid-ask gap behind the 32.25% midpoint read, and Choosin' Texas at 26% and Man I Need at 22.5% as counter-evidence
- Independence roots: predictpedia.com, kalshi.com, predictionnews.blog
- Record hash: `e4e5bfb2065555fb8c6d0a5f25920fb15d194539ea49d9428a0f843bd6946a82` (prev `bd1e6f384399bf5eb0c0a40c6254695e3d163d0ca8689ab1850e92a0ee25655d`)
- Evidence:
  - "As of Dec 28, 2026, 3:00 AM UTC, the highest-priced outcome on Polymarket is WHERE IS MY HUSBAND! - RAYE at 28.6%." — PredictPedia Grammys 2027 Record of the Year, https://predictpedia.com/events/QzKhOg/grammys-2027-record-of-the-year-winner, retrievedAt 2026-12-28T06:10:00.000Z, locator: market snapshot Dec 28 2026 3:00 AM UTC, passageSha256 `fbd9c9ef0e015581034f88559b4dba6c226b3a19476a313c8828ee8429a70a81`
  - "WHERE IS MY HUSBAND! 25%, Berghain, 18%, Choosin' Texas, 17%, $23,103 vol" — Kalshi Grammys 2027 Record of the Year odds, https://kalshi.com/markets/kxgrammy/x/kxgrammy-roty69?referral=PREDICT60, retrievedAt 2026-12-28T06:10:00.000Z, locator: market header, crawled December 2026, passageSha256 `6b31ea4ec605cc8664a7a6142b98d9f6242129b4b39adabb9083fe8482c20dd6`

### pred-20261228-gemini-neon-41-by-feb28-2027

- Proposition: Google publicly releases a Gemini Neon model version 4.1 or higher on or before 28 February 2027
- Probability 0.25 vs comparator 0.31
- Comparator derivation: Polymarket next-Gemini-Neon ladder prices a 4.1-or-higher Neon release by 28 February 2027 at 31% in the late-December 2026 board read; comparator 0.31 is that market price
- Probability rationale: The sibling Carbon 4.1 leg prices only 19% by the same date, tier naming across Neon/Carbon/Argon is unsettled, and no second venue cross-checks the leg; shaded below comparator
- Resolution test: Google official model documentation or announcement shows a generally available Gemini Neon model at version 4.1 or higher on or before 28 February 2027 true; a lower version, limited preview only, or no release false
- Source of truth: Google DeepMind official model documentation and release announcements; deadline 2027-03-01T23:59:00Z (America/Toronto)
- Tie rule: release on 28 February 2027 counts true (on or before); no tie possible
- Void rule: void only if Google permanently discontinues the Neon tier naming before any qualifying release (pre-registered)
- Counter-search: Searched the Carbon 4.1 leg at 19% by 28 February, Argon at 5% by 31 January, and absence of a second-venue cross-check as counter-evidence
- Independence roots: polyguana.net, polymarketscan.org
- Record hash: `aff75dacabd33d80c653c319d0a9408f544fa58344ae286385b08bd626e21159` (prev `e4e5bfb2065555fb8c6d0a5f25920fb15d194539ea49d9428a0f843bd6946a82`)
- Evidence:
  - "- Gemini 4.1 Neon or later by Sun, Feb 28, 2027 Next Gemini model release date 31%" — Polyguana AI model release dates odds, https://www.polyguana.net/predictions/ai-models/release-dates, retrievedAt 2026-12-28T06:10:00.000Z, locator: 2027 board, read late December 2026, passageSha256 `e5ad857699fc71ded890ae97cbedda1060ffa00f0cc4b42cfee4e26b2807cee2`
  - "As of 2026-12-28 03:35 UTC, the Polymarket odds are Yes 19.0% and No 81.0%." — PolymarketScan Next Gemini Carbon 4.1+ by February 28 2027, https://polymarketscan.org/market/next-gemini-carbon-4pt1-released-by-february-28-2027, retrievedAt 2026-12-28T06:10:00.000Z, locator: sibling Carbon leg read 2026-12-28 03:35 UTC, passageSha256 `0e1f2035df8b0161542cac1cb7d63406ccf999f748b4dfaeea8aad5801b3fb9d`

### pred-20261228-new-glenn-launch-before-mar1-2027

- Proposition: Blue Origin launches a New Glenn rocket before 1 March 2027
- Probability 0.16 vs comparator 0.22
- Comparator derivation: Kalshi New Glenn ladder prices a launch before March 2027 at about 22% in December 2026 reads (19-25% across aggregators); comparator 0.22 is that market price
- Probability rationale: The sole pad was severely damaged in the May 2026 static-fire failure, FAA filings put the flight not earlier than 10 February, and the December repricing tick printed on zero volume; shaded below comparator
- Resolution test: A New Glenn rocket lifts off from the launch pad before 1 March 2027 true; static fire, rollout or announced date without liftoff false
- Source of truth: Blue Origin official launch record / FAA launch licensing record for the flight; deadline 2027-03-01T23:59:00Z (America/Toronto)
- Tie rule: liftoff on 28 February 2027 counts true (before 1 March); liftoff on 1 March counts false
- Void rule: void only if Blue Origin permanently cancels the New Glenn programme before any launch attempt (pre-registered)
- Counter-search: Searched pad reconstruction delays, FAA not-earlier-than 10 February filing, zero-volume repricing and the 2-3% before-February leg as counter-evidence
- Independence roots: octagonai.co, predictionhero.com, public.com
- Record hash: `beae05e8b1acb8a2a0c6a4503bcdab41c6ced74527f9971b3d0217f79f22ec4d` (prev `aff75dacabd33d80c653c319d0a9408f544fa58344ae286385b08bd626e21159`)
- Evidence:
  - "| Before Mar 2027 | 22.0% | 25.9% |" — OctagonAI when will New Glenn launch, https://www.octagonai.co/markets/science-and-technology/space/when-will-blue-origin-s-new-glenn-rocket-launch/, retrievedAt 2026-12-28T06:10:00.000Z, locator: market vs model table, December 2026, passageSha256 `f27eab47c90b524fb72629505f99037f866be423b694151fafe56f0112797ccf`
  - "Kalshi contracts price a New Glenn launch before February 2027 at roughly 2 percent, before March 2027 at roughly 22 percent" — OctagonAI when will New Glenn launch, https://www.octagonai.co/markets/science-and-technology/space/when-will-blue-origin-s-new-glenn-rocket-launch/, retrievedAt 2026-12-28T06:10:00.000Z, locator: market summary, December 2026, passageSha256 `d6069a91231f00aaa91745fd21e13ab8fd21c5fdcd05737afc589e48a1b68b9a`

### pred-20261228-ireland-six-nations-2027

- Proposition: Ireland wins the 2027 Six Nations Championship
- Probability 0.27 vs comparator 0.334
- Comparator derivation: Margin-removed bookmaker fair chance for Ireland is 25.8% (10 Dec 2026) while a World Rugby ratings simulation gives Ireland the title in 41% of 10,000 runs; comparator 0.334 is the disclosed midpoint of 0.258 and 0.41, not the friendlier number
- Probability rationale: France are bookmaker favourites at 39.4% fair chance and defending champions, a second simulation puts Ireland at 53% showing model spread, and Ireland must still beat France in Dublin on the final day; shaded below comparator
- Resolution test: Official Six Nations 2027 final championship table declares Ireland champions true; any other champion false
- Source of truth: Six Nations official final championship table 2027; deadline 2027-03-14T23:59:00Z (America/Toronto)
- Tie rule: a shared title including Ireland counts true; Ireland not among the champions counts false
- Void rule: void only if the 2027 Six Nations Championship is cancelled or no champion is declared by 2027-04-15 (pre-registered)
- Counter-search: Searched France 39.4% fair chance as favourites, England at 24.0%, and simulation disagreement (41% vs 53% for Ireland) as counter-evidence
- Independence roots: sportsbettinginontario.ca, rugbyworldrankings.org, podiumoracle.com
- Record hash: `495fbd35cefbe0beb4283d0c861f4f3ab0327cd2ccbb63b8d3513c2f0f9de1a3` (prev `beae05e8b1acb8a2a0c6a4503bcdab41c6ced74527f9971b3d0217f79f22ec4d`)
- Evidence:
  - "| Ireland | 25.8% | +250 | +250 | +240 | +250 |" — SportsBettingInOntario rugby betting, https://sportsbettinginontario.ca/sports/rugby/, retrievedAt 2026-12-28T06:10:00.000Z, locator: Six Nations 2027 fair-chance table, prices read 10 December 2026, passageSha256 `150b50c249cd9a6f5754c5d753c51254a0f58a04e990aec6240cd0ba2ea87a19`
  - "Ireland win the title in 41% of them, France in 34% and England in 19%." — RugbyWorldRankings Six Nations predictor 2027, https://rugbyworldrankings.org/six-nations-predictor/, retrievedAt 2026-12-28T06:10:00.000Z, locator: 10,000 simulations on World Rugby ratings of 21 December 2026, passageSha256 `4d74bde57ae2556829369ea2f340229e241026e0426365ae6942c07a0f4b2d69`

### pred-20261228-anaphylm-fda-approval-2027

- Proposition: FDA approves Anaphylm sublingual film for type I allergic reactions including anaphylaxis by 16 March 2027
- Probability 0.63 vs comparator 0.7
- Comparator derivation: Five probability-of-approval models bracket the 16 March 2027 PDUFA decision at 61%, 67%, 70%, 78% and 81%; comparator 0.70 is their median, not a 0.50 default
- Probability rationale: This is a resubmission after a January 2026 complete response letter on usability, citizen petitions are a named review risk, and one model splits approval-then-delay at 12% past the date; shaded below comparator
- Resolution test: FDA approval letter for Anaphylm sublingual film issued on or before 16 March 2027 true; complete response, refusal, or no action by then false
- Source of truth: FDA approval announcement / Aquestive Therapeutics press release reporting FDA action on Anaphylm; deadline 2027-03-17T23:59:00Z (America/Toronto)
- Tie rule: approval on 16 March 2027 counts true (by); no tie possible
- Void rule: void only if Aquestive withdraws the application before FDA action for reasons unrelated to efficacy or safety (pre-registered)
- Counter-search: Searched the January 2026 CRL on pouch usability, citizen-petition risk, and the 61% BioRadar model as counter-evidence
- Independence roots: bioradar.io, nextconsensus.com, ainvest.com, priorfieldresearch.com
- Record hash: `cbd6cf896f64420ebcd0372d000f8d25eb0c539b1a56e2e2a8ff414cc9187bf3` (prev `495fbd35cefbe0beb4283d0c861f4f3ab0327cd2ccbb63b8d3513c2f0f9de1a3`)
- Evidence:
  - "| **2027-03-16** | Anaphylm (dibutepinephrine) |  | NDA | 61% | – |" — BioRadar Aquestive Therapeutics PDUFA, https://bioradar.io/stock/AQST/, retrievedAt 2026-12-28T06:10:00.000Z, locator: upcoming FDA decisions table, crawled December 2026, passageSha256 `34e5b093bd4e49226dd04f3b227ceb081d1f1daaf80700ba0079bc112ff1e338`
  - "We say, 67%, Assumed base rate, 60%, The calendar alone, 70%" — NextConsensus Anaphylm FDA forecast, https://nextconsensus.com/forecast/ff-078/, retrievedAt 2026-12-28T06:10:00.000Z, locator: forecast registered December 8 2026, passageSha256 `f009646a99b08f2f8fc33387129c5532e7df7c3975325008479aa67cc8e8cb9f`

### pred-20261228-netherlands-pro-most-seats-2027

- Proposition: PRO wins the most seats across all twelve Dutch Provincial Councils combined in the 17 March 2027 provincial elections
- Probability 0.67 vs comparator 0.74
- Comparator derivation: Polymarket Netherlands provincial election winner market prices PRO at 74% on 28 Dec 2026; comparator 0.74 is that market price
- Probability rationale: No pollster polls the provincial vote itself, so models stand national Tweede Kamer polls in for it, turnout differs (58.6% in 2023), and in 2023 BBB won the Staten vote far above its national polls; shaded below comparator
- Resolution test: Final official Dutch provincial election results give PRO strictly more seats than any other single party across the twelve Provincial Councils combined true; any other party ahead, or a tie for most seats, false
- Source of truth: Kiesraad / official Dutch provincial election results 2027; deadline 2027-03-17T23:59:00Z (America/Toronto)
- Tie rule: a tie for most seats counts false (strictly most required)
- Void rule: void only if the Dutch provincial elections are postponed beyond 2027-03-31 or cancelled (pre-registered)
- Counter-search: Searched the no-provincial-polling assumption, lower and different Staten turnout, and the 2023 BBB polling miss as counter-evidence
- Independence roots: predictdesks.com, pollingforecast.com
- Record hash: `9d99deccf09025dd0a0b02fa4e44c06977bbe2af8e66fa7902ad3e8dbf95d2d3` (prev `cbd6cf896f64420ebcd0372d000f8d25eb0c539b1a56e2e2a8ff414cc9187bf3`)
- Evidence:
  - "On Polymarket, traders currently price PRO as the most likely outcome at 74% (as of 28 Dec 2026)." — PredictDesks Netherlands provincial election winner odds, https://predictdesks.com/markets/polymarket/netherlands-provincial-election-winner, retrievedAt 2026-12-28T06:10:00.000Z, locator: market read 28 Dec 2026, passageSha256 `6e120507d6527ae362cf9f3846db65b37e22c6b225d59d956a848dab46244554`
  - "no one polls the provincial elections, so our Tweede Kamer poll average stands in for the Staten vote" — Polling Forecast Eerste Kamer 2027 forecast, https://www.pollingforecast.com/nl/senate, retrievedAt 2026-12-28T06:10:00.000Z, locator: main assumption, December 2026, passageSha256 `539cda37ec5174a7344ed8b6420089be2dffd8591facb01383230b89bfd423e5`

## Blocked / rejected candidates (not locked)

- **Julianne Moore Best Actress (86–89%)** — comparator above the
  0.80 anti-farming band; rejected as farming.
- **2027 warmest year on record (96% model)** — near-certain and
  resolves after the window; rejected as farming.
- **Neutron first launch before March 2027 (3–11%)** — comparator
  too close to the <=0.10 floor to shade 0.04 below honestly;
  rejected. New Glenn before March (22%) locked instead.
- **Alphabet Q4 2026 revenue** — provider consensuses conflict
  irreconcilably (124.9B vs 142.3B for the same quarter), so no
  comparator could be anchored honestly; rejected. Microsoft
  (Kalshi-anchored) locked instead.
- **France / Odyssey / ROSALÍA variants** — already locked in B16;
  duplicate or same-proposition variants refused. Ireland Six
  Nations was locked despite the France link, declared above,
  because it is the only in-window sports proposition with two
  disagreeing citable benchmarks; gate reporting must treat the
  pair as one cluster, not two independent bets.
- **Ireland / Anaphylm comparator note** — a midpoint and a median
  of disagreeing models respectively, the weakest comparator
  forms in this tranche; flagged here so gate reporting can
  sensitivity-test excluding them.

## Gate arithmetic (B38 Option A baseline + B39)

Basis: B38 recommended scenario — seeds excluded, 5 flagged
undocumented-0.50 records excluded (fail-closed accounting while
the B37 decision is unrecorded). Effective supply is recomputed
from ledger deadlines on that basis and reproduces B38 exactly
before B39 (57 Jan–Jun, 21 due on/before 2027-03-17, earliest
20th due 2027-03-15, earliest 50th due 2027-06-23).

| Measure | Before B39 (B38 Option A) | After B39 |
|---|---|---|
| Eligible locked total | 66 | **73** |
| Effective supply due Jan–Jun 2027 | 57 | **64** |
| Effective supply due on/before 2027-03-17 | 21 | **28** |
| gate20 void buffer in that window | 1 | **8** |
| gate20 earliest possible 20th due | 2027-03-15 | **2027-03-13** |
| gate50 void buffer (Jan–Jun window) | 7 | **14** |
| gate50 earliest possible 50th due | 2027-06-23 | **2027-06-03** |

- Monthly effective due after B39: Jan 7, Feb 10, Mar 11, Apr 6,
  May 13, Jun 17 = 64. Up to 8 voids/ties among the 28 effective
  records due by 2027-03-17 can now be absorbed and still leave
  20 for gate20 in that window (was 1); up to 14 among the 64
  Jan–Jun records for gate50 (was 7). Earliest dates assume 0
  further voids/ties and are deadline arithmetic, not promises
  that checks will execute then.
- Resolved N remains 0. Locked is not resolved, resolved is not
  beating-comparator, and same-model locking is not independent
  verification. B19 criteria remain DRAFT and
  owner-approval-gated; this tranche does not approve them.
  Gate A remains CONDITIONAL FAIL and Gate B FAIL/BLOCKED;
  nothing here changes either.

## What this does and does not prove

Locking 7 more predictions proves only that the pipeline can
pre-register diversified, comparator-anchored, non-macro
propositions with provenance at Jan–Mar horizons, restoring the
gate20 void buffer B38 found thin under Option A (1 → 8) and
widening the gate50 buffer (7 → 14), with macro share 11/73 and
sports share 16/73. It does not prove calibration, edge over
markets, or intelligence, and it does not move the 3.8/5 rating.
Resolved N remains 0 until executed checks run under the B18
procedure.
