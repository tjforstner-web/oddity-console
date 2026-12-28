# Prediction Lock Candidates B32 — Jan–Mar 2027 gate20 void buffer

Status: **8 additional predictions locked** 2026-12-28T05:34:20.835Z via
`prediction-ledger.js` validation (`validateDraft` + `lockPrediction`),
hash-chained from the B23 head
(prev head `19cbf15b4ca6bd70db88914c32e6b7f69d16b40adf26d5004436ff857e6189f1`, new head
`611892916263d38c2a8ed808d5d0d88ee56cc4b2e519353588e10eba0984b2c0`). Combined Dec 26 (5) + B16 (13) + B20 (14) + B22 (14) + B23 (8) + B32 (8) ledger
`verifyLedger` ok, 62 records, no errors/warnings, 0 duplicate
ids/hashes/propositions (also confirmed by `tools/ledger-inventory.js`
over all six tranche files: one chain, resolved N=0). This tranche
exists because B31 corrected the gate arithmetic: eligible supply
due Jan–Jun 2027 was 57, not 58, and gate20 allowed **0** voids
before 2027-03-18. All 8 B32 deadlines fall 31 Jan–17 Mar 2027,
before that date, restoring a gate20 void buffer (see corrected
gate arithmetic below). 66 eligible locked is not 66 resolved:
gate20/gate50 still need executed resolutions beating locked
comparators. Nothing here scores, resolves, publishes or deploys.
Rating remains **3.8/5**. Record JSON stays in workspace
(`~/workspace/oddity-intelligence/prediction-ledger-b32-2026-12-28.json`),
not committed; this doc is the committed audit trail.

Provenance caveat: evidence passages below are exact search-index
excerpts retrieved 2026-12-28; locators name the page section and
the price/model date inside the excerpt. Passage SHA-256 values
hash the excerpt as recorded, so any later page edit is detectable
against this record, but excerpt-level provenance is weaker than
full-page capture and is disclosed as such.

## Method / anti-farming / correlation caps

- Comparator is the strongest citable benchmark found (market price,
  model frequency, analyst consensus), never a default
  0.50. Every B32 probability sits meaningfully *below* its
  comparator (gaps 0.04–0.09): the edge claim is that
  favourites/consensus are systematically a little overpriced at
  this horizon, and Brier vs comparator punishes us if wrong.
  Where two benchmarks disagreed (infigratinib PoA 65% vs 82%;
  NSW majority 63% vs 44%), the comparator is their disclosed
  midpoint rather than the friendlier number.
- No near-certain farming: all 8 comparators lie in [0.19, 0.785];
  none is >=0.90 or <=0.10 (B19 proposed cap).
- Domains (B32): sports x2, technology x1, science x1, business x1,
  health x1, culture x1, politics x1 — seven domains, zero macro.
  Resolution spread by deadline month: 2027-01 x1, 2027-02 x5,
  2027-03 x2 (all deadlines on or before 17 Mar 2027, so every
  lock is gate20-window supply).
- Correlation caps, declared at lock time: macro cluster in B32 is
  0/8 — every buffer lock is non-macro. Cumulatively the macro
  cluster is 11/66 (16.7%), inside the B19 proposed 25% cap.
  Sports is 2/8 in B32 and 15/66 cumulative (22.7%), inside the
  25% cap at lock time; gate reporting must recompute shares on
  the resolved set, not the locked set. Declared pairwise/cluster
  links: Rybakina Australian Open with the B16 Alcaraz Australian
  Open lock (same tournament fortnight) and the B23 Sabalenka
  French Open lock (same women's field); 49ers Super Bowl with
  the Dec 26 NFC-wins-Super-Bowl lock (49ers are NFC — strongly
  positively linked, not independent); Nolan Best Director with
  the B16 Odyssey Best Picture lock (same film, same ceremony);
  GPT Astra with the B22 GPT-7 and Claude 6 locks (AI-race
  factor); Starship January launch with the B22 Starship
  refuelling-demo and Artemis III locks (shared SpaceX cadence
  factor); infigratinib with the B22/B23 FDA locks (shared
  FDA-review factor); Apple revenue with the B22/B23 big-tech
  revenue locks (big-tech earnings factor). 66 locked is not 66
  independent bets; gate reporting must say so, with raw N and
  cluster-adjusted effective N (B19 draft).
- Every lock: exact proposition, resolution test, source of truth,
  deadline, tie rule, pre-registered void rule, counter-search,
  comparator derivation, probability rationale, independence roots,
  and evidence passages with URL, retrievedAt, locator and SHA-256.
- S1/S3/S4 comparator/tie/void rules remain an owner decision
  (B31); nothing here backdates or transcribes rules for them.

## Locked predictions

| # | Proposition | p | Comparator | Deadline (UTC) | Domain | Source of truth |
|---|---|---|---|---|---|---|
| 1 | Elena Rybakina wins the 2027 Australian Open women's singles title | 0.15 | 0.19 | 2027-01-31T23:59:00Z | sports | Australian Open / WTA official 2027 women's singles result |
| 2 | OpenAI publicly releases a GPT Astra model version 6.4 or higher on or before 31 January 2027 | 0.35 | 0.42 | 2027-02-01T23:59:00Z | technology | OpenAI official model documentation and release announcements |
| 3 | SpaceX launches a Starship vehicle on or before 31 January 2027 | 0.17 | 0.22 | 2027-02-01T23:59:00Z | science | SpaceX official launch record / FAA launch licensing record for the flight |
| 4 | Apple fiscal Q1 2027 reported revenue is at least 156.6 billion US dollars | 0.52 | 0.6 | 2027-02-07T23:59:00Z | business | Apple fiscal Q1 2027 earnings release (official results announcement) |
| 5 | FDA approves oral infigratinib for children with achondroplasia by 11 February 2027 | 0.65 | 0.74 | 2027-02-11T23:59:00Z | health | FDA approval announcement / BridgeBio press release reporting FDA action on infigratinib |
| 6 | The San Francisco 49ers win Super Bowl LXI on 14 February 2027 | 0.23 | 0.28 | 2027-02-15T23:59:00Z | sports | NFL official Super Bowl LXI result |
| 7 | Christopher Nolan wins Best Director at the 99th Academy Awards on 14 March 2027 | 0.7 | 0.785 | 2027-03-15T23:59:00Z | culture | Academy of Motion Picture Arts and Sciences official 99th Academy Awards results |
| 8 | Labor wins at least 47 of 93 seats in the 13 March 2027 New South Wales Legislative Assembly election | 0.46 | 0.54 | 2027-03-17T23:59:00Z | politics | NSW Electoral Commission official 2027 state election results |

## Per-lock detail

### pred-20261228-rybakina-australian-open-2027

- Proposition: Elena Rybakina wins the 2027 Australian Open women's singles title
- Probability 0.15 vs comparator 0.19
- Comparator derivation: Kalshi Australian Open women's singles market prices Elena Rybakina favourite at 19% (Sabalenka 18%, Andreeva 16%) in the latest crawl before locking; comparator 0.19 is that market price
- Probability rationale: Sportsbooks make Sabalenka, not Rybakina, favourite (+250, 28.6% implied on 27 Dec) and a simulation model puts Rybakina at 15%; three players sit within a few points, so shaded below the Kalshi comparator
- Resolution test: Official Australian Open 2027 women's singles final result declares Elena Rybakina champion true; any other champion, or Rybakina not playing, false
- Source of truth: Australian Open / WTA official 2027 women's singles result; deadline 2027-01-31T23:59:00Z (America/Toronto)
- Tie rule: no tie possible; final winner is champion
- Void rule: void only if the tournament is cancelled or no champion is declared by 2027-02-15 (pre-registered)
- Counter-search: Searched bookmaker boards making Sabalenka favourite, Tennis Gauge simulation putting Andreeva first at 23% and Rybakina at 15%, and Sabalenka four straight Melbourne finals as counter-evidence
- Independence roots: kalshi.com, tennisgauge.com, theoddsboard.com
- Record hash: `e322e22d154fc59d81a06c0b401fac4f920d00b5b05a45e2ae8f2889cafc9f72` (prev `19cbf15b4ca6bd70db88914c32e6b7f69d16b40adf26d5004436ff857e6189f1`)
- Evidence:
  - "| Elena Rybakina | 19% | −1 |" — Kalshi Australian Open 2027 odds, https://kalshi.com/tennis/australian-open, retrievedAt 2026-12-28T05:34:00.000Z, locator: 2027 Australian Open Women's Singles odds table, latest crawl before 28 Dec 2026, passageSha256 `cac30f055df3e470bbe87dbccb780b73ab1fa3ac5d11cd15cd79e37f34bfb82e`
  - "Mirra Andreeva leads the women's forecast at 23%, with Coco Gauff next (18%)." — Tennis Gauge Australian Open 2027 predictions, https://tennisgauge.com/australian-open-2027/, retrievedAt 2026-12-28T05:34:00.000Z, locator: women's forecast summary, updated Dec 27 2026, passageSha256 `6d509337c38f4eb06d63e81b1b6b15bdd6a51d2939df38f1090fae1ac76b5380`

### pred-20261228-gpt-astra-64-by-jan31-2027

- Proposition: OpenAI publicly releases a GPT Astra model version 6.4 or higher on or before 31 January 2027
- Probability 0.35 vs comparator 0.42
- Comparator derivation: Polymarket GPT Astra 6.4+ ladder prices release by 31 January 2027 at 42.0% (mid, read 23 Dec 2026 21:11 UTC); comparator 0.42 is that market price
- Probability rationale: The leg fell from 53.5% to 42.0% in a day, the four OpenAI tier ladders disagree about which tier moves next, and no second venue prices it; shaded below comparator
- Resolution test: OpenAI official model documentation or announcement shows a generally available GPT Astra model at version 6.4 or higher on or before 31 January 2027 true; a lower version, limited preview only, or no release false
- Source of truth: OpenAI official model documentation and release announcements; deadline 2027-02-01T23:59:00Z (America/Toronto)
- Tie rule: release on 31 January 2027 counts true (on or before); no tie possible
- Void rule: void only if OpenAI permanently discontinues the Astra tier naming before any qualifying release (pre-registered)
- Counter-search: Searched the 53.5% to 42.0% one-day fall, disagreement across the four tier ladders, and absence of a Kalshi cross-check as counter-evidence
- Independence roots: odsage.com, pryanik.io
- Record hash: `b0f2a6676caa14fdc0b03396929a6f46e0ba7c928f09ffa703102edcf6124e7d` (prev `e322e22d154fc59d81a06c0b401fac4f920d00b5b05a45e2ae8f2889cafc9f72`)
- Evidence:
  - "GPT Astra 6.4+, three legs: by 31 January 42.0%, $11,200, 2.0-point spread." — Odsage GPT-6.4 release odds 2027, https://odsage.com/blog/gpt-6-4-release-odds, retrievedAt 2026-12-28T05:34:00.000Z, locator: Gamma API board read 23 December 2026 21:11 UTC, passageSha256 `8359e51450a05bce4b43025602178f8fe3554ffcf63f49856d4109d22a0b96f1`
  - "Astra by 31 January: 53.5% to 42.0%, down 11.5 points, with a low of 40.5%." — Odsage GPT-6.4 release odds 2027, https://odsage.com/blog/gpt-6-4-release-odds, retrievedAt 2026-12-28T05:34:00.000Z, locator: 24-hour price history to 23 December 2026, passageSha256 `7e49a95cb9f450c6a64081718842e21cc5ed5638e72e680de93d0eb2defcb5ae`

### pred-20261228-starship-launch-by-jan31-2027

- Proposition: SpaceX launches a Starship vehicle on or before 31 January 2027
- Probability 0.17 vs comparator 0.22
- Comparator derivation: Kalshi Starship-before-1-February market prices another launch at 22% in the latest read before locking (24% when the comparison panel voted); comparator 0.22 is that market price
- Probability rationale: Flight 16 flew only on 21 December, the next flight may be a first Florida launch still needing separate FAA approval, its booster still needed engines and a January static fire, and no date is SpaceX-confirmed; shaded below comparator
- Resolution test: A Starship vehicle lifts off from any pad on or before 31 January 2027 true; static fire, rollout or announced date without liftoff false
- Source of truth: SpaceX official launch record / FAA launch licensing record for the flight; deadline 2027-02-01T23:59:00Z (America/Toronto)
- Tie rule: liftoff on 31 January 2027 counts true (on or before); no tie possible
- Void rule: void only if SpaceX permanently grounds the Starship programme before any January launch attempt (pre-registered)
- Counter-search: Searched unconfirmed 27 January Florida date, missing FAA Florida approval, booster engine install and static fire still pending, and early-to-mid-February estimates as counter-evidence
- Independence roots: turingstats.com, cosmicherald.com, tikr.com
- Record hash: `e94aea68e10c9b78e68bfec15ac7c85ffc27f2be7b89a07a42617a818f8d59c9` (prev `b0f2a6676caa14fdc0b03396929a6f46e0ba7c928f09ffa703102edcf6124e7d`)
- Evidence:
  - "Kalshi when AIs voted / 24% yes / Now 22%" — TuringStats Starship before Feb 1 2027, https://turingstats.com/ai-vs-markets/will-spacex-launch-another-starship-before-feb-1-2027-f6fa00, retrievedAt 2026-12-28T05:34:00.000Z, locator: market snapshot, closes Feb 1 2027, passageSha256 `90e4bba2cf517ec1c24d9b1a3d5846b7c24bba4a2bf8dfce30d9af1c56f55c0b`
  - "A date of Jan. 27, 2027, has surfaced for that flight, but SpaceX has not confirmed it." — Cosmic Herald Starship double catch report, https://cosmicherald.com/article/starship-ship-43-double-catch-reuse-test-florida-next-december-2026, retrievedAt 2026-12-28T05:34:00.000Z, locator: next launch section, 26 December 2026, passageSha256 `119bd5b9c33c0369101d99e312e3798b7c3e7b5fcf1cdc190f3476aacfb7bb03`

### pred-20261228-apple-q1fy27-revenue-ge1566-2027

- Proposition: Apple fiscal Q1 2027 reported revenue is at least 156.6 billion US dollars
- Probability 0.52 vs comparator 0.6
- Comparator derivation: Analyst consensus fiscal Q1 2027 revenue estimate is 156.6B USD (23 analysts, low 155.1B high 158.1B, 24 Dec 2026) inside Apple guidance of 7-10% growth; threshold at consensus plus the usual beat skew gives comparator 0.60
- Probability rationale: Consensus already sits near the top half of the 153.8-158.1B guidance range, supply constraints and memory costs are flagged, and provider estimates scatter from 156.2B to 159.6B; below comparator
- Resolution test: Apple fiscal Q1 2027 earnings release reports total net sales at least 156.6 billion USD true; below false; first reported figure only
- Source of truth: Apple fiscal Q1 2027 earnings release (official results announcement); deadline 2027-02-07T23:59:00Z (America/Toronto)
- Tie rule: exactly 156.6 billion USD counts true (at least)
- Void rule: void only if fiscal Q1 2027 results are not reported by 2027-02-28 (pre-registered)
- Counter-search: Searched supply-constraint and component-cost warnings, gross-margin guidance 140bp below the September quarter, and the 156.2B to 159.6B spread of provider estimates as counter-evidence
- Independence roots: tickzen.app, megacapmacro.com, octagonai.co
- Record hash: `115680c38e2c2b15347423fe6b58197519ea5d1034af5a87ab1066c0b651a67d` (prev `e94aea68e10c9b78e68bfec15ac7c85ffc27f2be7b89a07a42617a818f8d59c9`)
- Evidence:
  - "Sales estimate / $156.6B +8.9% vs a year ago ($143.76B) / Low $155.1B 23 analysts High $158.1B" — Tickzen Apple earnings estimates, https://tickzen.app/stocks/aapl/earnings, retrievedAt 2026-12-28T05:34:00.000Z, locator: analyst averages, Dec 24 2026, passageSha256 `91b49c989b996ba663cb72ac1f14a477c9e9aea3c6f900a08e75294ffed1d55a`
  - "Apple guided Q1 FY2027 revenue growth of 7 to 10 percent, translating to roughly **$153.8** billion to **$158.1** billion" — OctagonAI Apple revenue Q1 2027, https://www.octagonai.co/markets/financials/kpi-metrics/apple-revenue-in-q1-2027/, retrievedAt 2026-12-28T05:34:00.000Z, locator: guidance summary, December 2026, passageSha256 `69cde6ad8ede34c26b5f21df769f1bfac52aaa0f858dbbe22475f404bbaf2bc4`

### pred-20261228-infigratinib-fda-approval-2027

- Proposition: FDA approves oral infigratinib for children with achondroplasia by 11 February 2027
- Probability 0.65 vs comparator 0.74
- Comparator derivation: Two probability-of-approval models bracket the 4 February 2027 PDUFA decision: BiopharmaWatch 65% and Priorfield Research 82%; comparator 0.74 is their midpoint, not a 0.50 default
- Probability rationale: The filing rests on one 114-child trial, what FDA found in review including at contract manufacturers is not public, and phosphate, bone and eye questions in growing children are named CRL routes; shaded below comparator
- Resolution test: FDA approval letter for oral infigratinib in children with achondroplasia issued on or before 11 February 2027 true; complete response, refusal, or no action by then false
- Source of truth: FDA approval announcement / BridgeBio press release reporting FDA action on infigratinib; deadline 2027-02-11T23:59:00Z (America/Toronto)
- Tie rule: approval on 11 February 2027 counts true (by); no tie possible
- Void rule: void only if BridgeBio withdraws the application before FDA action for reasons unrelated to efficacy or safety (pre-registered)
- Counter-search: Searched single-trial basis, non-public FDA manufacturing findings, and Priorfield lower-estimate triggers (factory problem, more data on bone, phosphate or eyes, advisory panel, date postponement) as counter-evidence
- Independence roots: biopharmawatch.com, priorfieldresearch.com, novapharmanews.com
- Record hash: `17e5a8a3a56fc2567d8585ad1c734518156d6e10fe1ff4011a9c7d34eff704bb` (prev `115680c38e2c2b15347423fe6b58197519ea5d1034af5a87ab1066c0b651a67d`)
- Evidence:
  - "| 2027-02-04 | BridgeBio (BBIO) | infigratinib (oral) | achondroplasia in children | NDA | 65% |" — BiopharmaWatch FDA calendar Q1 2027, https://www.biopharmawatch.com/blog/fda-calendar-q1-2027-key-pdufa-dates-upcoming-approvals, retrievedAt 2026-12-28T05:34:00.000Z, locator: PDUFA table, read December 14 2026, passageSha256 `9eac50f07695c1feb23235124f2d41b4d35215dd6eeb8a67401e062bc4258bd3`
  - "Our probability of approval / 82%" — Priorfield Research infigratinib FDA decision, https://priorfieldresearch.com/fda/infigratinib-achondroplasia-children.html, retrievedAt 2026-12-28T05:34:00.000Z, locator: forecast summary, written 11 December 2026, passageSha256 `b6a30616793425099a5455d36cddf5818cc505474c85ac23684b284a42acb907`

### pred-20261228-49ers-super-bowl-lxi-2027

- Proposition: The San Francisco 49ers win Super Bowl LXI on 14 February 2027
- Probability 0.23 vs comparator 0.28
- Comparator derivation: Polymarket and Kalshi both price San Francisco at about 28% to win Super Bowl LXI on the evening of 27 Dec 2026, ahead of Buffalo at 19-21%; comparator 0.28 is that two-venue market price
- Probability rationale: Margin-removed bookmaker consensus on 24 Dec was lower at 25.4%, the 49ers had just lost 20-9 in Kansas City, and three playoff wins still stand between price and title; shaded below comparator
- Resolution test: Official Super Bowl LXI result 14 February 2027 declares the San Francisco 49ers champions true; any other champion, or elimination before the game, false
- Source of truth: NFL official Super Bowl LXI result; deadline 2027-02-15T23:59:00Z (America/Toronto)
- Tie rule: no tie possible; the declared champion decides
- Void rule: void only if Super Bowl LXI is cancelled and not played by 2027-03-15 (pre-registered)
- Counter-search: Searched 25.4% margin-removed bookmaker consensus, the 20-9 loss in Kansas City on 27 Dec, and Buffalo at 19-21% as counter-evidence
- Independence roots: predictiontape.com, sportsbettinginontario.ca
- Record hash: `4842e1cd9531084438b0cace280324028b1a3bcbc906ae32098d02aa887feeb2` (prev `17e5a8a3a56fc2567d8585ad1c734518156d6e10fe1ff4011a9c7d34eff704bb`)
- Evidence:
  - "The San Francisco 49ers are favourites to win Super Bowl LXI, at about 28% on Polymarket and Kalshi on the evening of December 27, 2026" — PredictionTape Super Bowl odds 2027, https://predictiontape.com/markets/sports/super-bowl/, retrievedAt 2026-12-28T05:34:00.000Z, locator: live odds summary, updated 2026-12-28T01:09:16+00:00, passageSha256 `2d3a21360f486251683fdde3326e8e98a066c70053f00622e6b56e600ffa973c`
  - "the San Francisco 49ers are the favourite to win Super Bowl LXI, a 25.4% chance with the books' margins stripped out, ahead of the Buffalo Bills (15.1%)" — SportsBettingInOntario Super Bowl odds 2027, https://sportsbettinginontario.ca/sports/football/super-bowl-odds/, retrievedAt 2026-12-28T05:34:00.000Z, locator: 14-book comparison, prices taken 24 December 2026, passageSha256 `81f17fd6dd4bf54df786d006e1ac6b964c6330721e01e8ad743c5191eaf6969a`

### pred-20261228-nolan-best-director-oscars-2027

- Proposition: Christopher Nolan wins Best Director at the 99th Academy Awards on 14 March 2027
- Probability 0.7 vs comparator 0.785
- Comparator derivation: Polymarket Best Director market prices Christopher Nolan at 78.5% on 28 Dec 2026 (Kalshi 75%); comparator 0.785 is that market price
- Probability rationale: Nominations are not announced until 21 January 2027, the price jumped 10.5 points in a week on thin category volume, and pre-nomination favourites carry slate risk the market may underprice; shaded below comparator
- Resolution test: Official 99th Academy Awards result declares Christopher Nolan Best Director winner true; any other winner, or no nomination, false
- Source of truth: Academy of Motion Picture Arts and Sciences official 99th Academy Awards results; deadline 2027-03-15T23:59:00Z (America/Toronto)
- Tie rule: a declared tie including Nolan counts true; a tie without him counts false
- Void rule: void only if the 99th Academy Awards ceremony is cancelled and no Best Director winner is declared by 2027-04-15 (pre-registered)
- Counter-search: Searched nominations still unannounced until 21 January, the 10.5-point weekly jump, and Fielder/Oppenheim at 13% as counter-evidence
- Independence roots: predictionmarketsbest.com, kalshi.com
- Record hash: `25e60b4e41d183d5fd87999c540d463728a5b6b52447f2c014e8e378e9ff6723` (prev `4842e1cd9531084438b0cace280324028b1a3bcbc906ae32098d02aa887feeb2`)
- Evidence:
  - "| Christopher Nolan | **78.5%** | +10.5 | $60K |" — PredictionMarketsBest Oscars odds 2027, https://predictionmarketsbest.com/data/oscars-odds/, retrievedAt 2026-12-28T05:34:00.000Z, locator: Best Director Polymarket table, updated 2026-12-28T03:52:17.768046Z, passageSha256 `f4fb57dc52445c341888b70ec68c5f6b7c7dcabd3c7001f26785b811e7727b12`
  - "Kalshi traders give Christopher Nolan (The Odyssey) a 75% chance of winning Best Director, ahead of Nathan Fielder & Lance Oppenheim at 16% and Andrew Haigh at 4%." — Kalshi Oscars predictions 2027, https://kalshi.com/culture/oscar-predictions, retrievedAt 2026-12-28T05:34:00.000Z, locator: Best Director FAQ, crawled December 2026, passageSha256 `8ba749342ff25158f40465c83bdd72215d1ab80e37f1c428ffac35a829a835d6`

### pred-20261228-nsw-labor-majority-2027

- Proposition: Labor wins at least 47 of 93 seats in the 13 March 2027 New South Wales Legislative Assembly election
- Probability 0.46 vs comparator 0.54
- Comparator derivation: Two seat models disagree on a Labor majority: Sondagio simulations give a majority in 63% of runs (48 seats average), Polling Forecast gives no majority in 56% of runs (45 seats projected); comparator 0.54 is the midpoint of 0.63 and 0.44
- Probability rationale: Polls are from 9 December, three months out, One Nation at about 24% makes preference flows unusually uncertain, and the closer model projects Labor two seats short; shaded below comparator
- Resolution test: Final official NSW Electoral Commission seat count for the 13 March 2027 Legislative Assembly election gives Labor at least 47 of 93 seats true; 46 or fewer false
- Source of truth: NSW Electoral Commission official 2027 state election results; deadline 2027-03-17T23:59:00Z (America/Toronto)
- Tie rule: exactly 47 seats counts true (at least)
- Void rule: void only if the New South Wales state election is postponed beyond 2027-03-31 or cancelled (pre-registered)
- Counter-search: Searched Polling Forecast 45-seat projection with 56% no-majority, One Nation polling ahead of the Coalition on first preferences, and the Victoria polling-miss caveat as counter-evidence
- Independence roots: sondagio.com, pollingforecast.com
- Record hash: `611892916263d38c2a8ed808d5d0d88ee56cc4b2e519353588e10eba0984b2c0` (prev `25e60b4e41d183d5fd87999c540d463728a5b6b52447f2c014e8e378e9ff6723`)
- Evidence:
  - "Labor wins 48 seats on average and a majority in 63% of the simulated counts." — Sondagio New South Wales election 2027 polls, https://sondagio.com/en/nsw-election-2027/, retrievedAt 2026-12-28T05:34:00.000Z, locator: seat forecast, 4,000 simulations, polls to 6 December 2026, passageSha256 `dadbe559e27e8fc2050dff5709588ce28146e2b338de2daf854e5b3e4e22bd6d`
  - "Labor would be the largest party with 45 seats, 2 short of a majority" — Polling Forecast NSW state election 2027 nowcast, https://www.pollingforecast.com/au/nsw, retrievedAt 2026-12-28T05:34:00.000Z, locator: headline projection, newest poll 9 December 2026, passageSha256 `3ba9fe3c3a9c2998affe2e2dea7d7bb396bd8273713d5bec8f1e58077d961b0d`

## Blocked / rejected candidates (not locked)

- **Claude 6 by 31 March 2027 (22-23%) / Gemini Krypton by
  31 March (64%)** — market legs resolve 31 March, after the
  17 March gate20-window cutoff; interpolating a 17 March price
  would not be comparator-anchored, so neither was locked.
- **Ulixacaltamide FDA approval 29 January (PoA 85%)** —
  comparator above the 0.80 anti-farming band; rejected as
  farming. Infigratinib (65%/82% models) locked instead.
- **Labor wins most NSW seats (95-97% model)** — near-certain,
  rejected as farming; the majority threshold (63% vs 44%
  models) locked instead.
- **France / Ireland Six Nations, ROSALÍA Grammy Album, Odyssey
  Best Picture** — already locked in B16; duplicate or
  same-proposition variants refused. Ireland Six Nations was
  also rejected to cap sports at 2/8 and avoid a third lock on
  one tournament.
- **Artemis II launch** — already flown April 2026; not a future
  proposition. Starship January launch locked as the science
  candidate instead.
- **NSW / infigratinib comparator note** — both comparators are
  midpoints of two disagreeing models, the weakest comparator
  form in this tranche; flagged here so gate reporting can
  sensitivity-test excluding them.

> **B35 correction (2026-12-28):** the monthly Feb 9 / Mar 10 below
> mixes bases (S1 due 2027-02-28 bucketed by its 2027-03-01 check
> month); consistent deadline-month is Feb 10 / Mar 9. The
> seed-inclusive gate20 earliest 20th due is 2027-02-28
> (checkable 2027-03-01), not 2027-03-13 — that is the
> scorable-only date. Buffers/partition unchanged. See
> `docs/gate-b-calendar-b35.md`. Historical text preserved below.

## Corrected gate arithmetic (B31 baseline + B32)

Eligible = hash-bound records whose source marks them eligible:
62 prediction-ledger records (54 + 8 B32) + S1/S3/S4 + Mission003
(due 2028). `UK-warmest-2026` remains excluded
(`brierEligible:false`, B31).

| Measure | Before B32 (B31) | After B32 |
|---|---|---|
| Eligible locked total | 58 | **66** |
| Eligible supply due Jan–Jun 2027 | 57 | **65** |
| Supply due on/before 2027-03-17 | 20 | **28** |
| gate20 void buffer in that window | 0 | **8** |
| gate20 earliest possible 20th due | 2027-03-17 (check 2027-03-18) | **2027-03-13** |
| gate50 void buffer (Jan–Jun window) | 7 | **15** |
| gate50 earliest possible 50th due | 2027-06-23 | **2027-06-02** |

- Monthly eligible due after B32: Jan 10, Feb 9, Mar 10, Apr 6,
  May 13, Jun 17 = 65. Cumulative due reaches 19 by 2027-02-15
  and 20 by 2027-03-13 (0 voids assumed for the earliest date;
  up to 8 voids/ties among the 28 due by 2027-03-17 can now be
  absorbed and still leave 20 for gate20 in that window).
- gate50 earliest 50th due moves to 2027-06-02 (42 pre-B32 due
  by then + 8 B32), 0 voids assumed; buffer within the window
  is 65 − 50 = 15.
- Resolved N remains 0. Locked is not resolved, resolved is not
  beating-comparator, and same-model locking is not independent
  verification. B19 criteria remain DRAFT and
  owner-approval-gated; this tranche does not approve them.
  Gate A remains CONDITIONAL FAIL and Gate B FAIL/BLOCKED;
  nothing here changes either.

## What this does and does not prove

Locking 8 more predictions proves only that the pipeline can
pre-register diversified, comparator-anchored, non-macro
propositions with provenance at Jan–Mar horizons, restoring the
gate20 void buffer B31 found missing (0 → 8) and widening the
gate50 buffer (7 → 15), with macro share 11/66 and sports share
15/66. It does not prove calibration, edge over markets, or
intelligence, and it does not move the 3.8/5 rating. Resolved N
remains 0 until executed checks run under the B18 procedure.
