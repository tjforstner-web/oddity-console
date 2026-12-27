# Prediction Lock Candidates B23 — void buffer, honest only

Status: **8 additional predictions locked** 2026-12-27T09:52:12.623Z via
`prediction-ledger.js` validation (`validateDraft` + `lockPrediction`),
hash-chained from the B22 head
(prev head `3a393530648968216f6c6ef4e54da9b13905eaeb65916609228e925bbaa24b07`, new head
`19cbf15b4ca6bd70db88914c32e6b7f69d16b40adf26d5004436ff857e6189f1`). Combined Dec 26 (5) + B16 (13) + B20 (14) + B22 (14) + B23 (8) ledger
`verifyLedger` ok, 54 records, no errors/warnings. With the 4 prior
eligible predictions recorded elsewhere: **58 eligible locked,
resolved N=0**. This is the void buffer B22 advised: 58 locked can
absorb up to 8 voids and still leave 50 for gate50, but 58 locked
is not 58 resolved, gate50 still needs >=50 executed resolutions
beating locked comparators, and voids beyond 8 reopen the
shortfall. Nothing here scores, resolves, publishes or deploys.
Rating remains **3.8/5**. Record JSON stays in workspace
(`~/workspace/oddity-intelligence/prediction-ledger-b23-2026-12-27.json`),
not committed; this doc is the committed audit trail.

Provenance caveat: evidence passages below are exact search-index
excerpts retrieved 2026-12-27; locators name the page section.
Passage SHA-256 values hash the excerpt as recorded, so any later
page edit is detectable against this record, but excerpt-level
provenance is weaker than full-page capture and is disclosed as
such.

## Method / anti-farming / correlation caps

- Comparator is the strongest citable benchmark found (market price,
  model frequency, consensus), never a default
  0.50. Every B23 probability sits *below* its comparator: the edge
  claim is that favourites/consensus are systematically a little
  overpriced at this horizon, and Brier vs comparator punishes us
  if wrong. Ready candidates noted in B22 were re-verified against
  current prices on 2026-12-27, not reused stale: Sabalenka had
  moved 20% to 16% on Kalshi, Scheffler's fair price is 11.3%
  (raw +450), U.S.S. Valor still 13/2; the NBA draft #1 candidate
  was dropped because it resolves 8 July 2027, outside the Apr-Jun
  window, and would delay the buffer.
- No near-certain farming: all 8 comparators lie in [0.11, 0.80];
  none is >=0.90 or <=0.10 (B19 proposed cap).
- Domains (B23): business x1, culture x1, health x1, politics x1,
  sports x3, technology x1. Resolution spread by
  deadline month: 2027-04 x1, 2027-05 x4, 2027-06 x3 (all
  deadlines Apr-Jun 2027, so the buffer does not delay gate50).
- Correlation caps, declared at lock time: macro cluster in B23 is
  0/8 — every buffer lock is non-macro, as B22 required.
  Cumulatively the macro cluster is 11/58 (19.0%), inside the B19
  proposed 25% cap, and stays inside even if all 8 buffer locks
  void (11/50 = 22%). Sports is 3/8 in B23 and 13/58 cumulative
  (22.4%), inside the 25% cap at lock time; if voids fell entirely
  on non-sports locks the resolved sports share could reach
  13/50 = 26%, so gate reporting must recompute shares on the
  resolved set, not the locked set. Declared pairwise/cluster
  links: ozekibart with the B22 AXS-12 and obexelimab locks
  (shared FDA-review factor and BioRadar PoA model source);
  Scheffler PGA with the B20 Scheffler Masters lock (same golfer,
  spring majors); Sabalenka French Open with the B20 Alcaraz
  French Open lock (same tournament fortnight); Plaid Welsh seats
  with the B20 Conservatives English seats lock (same 6 May local
  elections, shared polling factor); Meta revenue with the B22
  Alphabet and Amazon revenue locks (big-tech earnings and
  click-revenue factor); Spider-Verse opening with the B22 Zelda
  and B20 Starfighter opening locks (same box-office factor);
  Gemini Krypton with the B22 GPT-7 and Claude 6 locks (AI-race
  factor). 58 locked is not 58 independent bets; gate reporting
  must say so, with raw N and cluster-adjusted effective N (B19
  draft).
- Every lock: exact proposition, resolution test, source of truth,
  deadline, tie rule, pre-registered void rule, counter-search,
  comparator derivation, probability rationale, independence roots,
  and evidence passages with URL, retrievedAt, locator and SHA-256.

## Locked predictions

| # | Proposition | p | Comparator | Deadline (UTC) | Domain | Source of truth |
|---|---|---|---|---|---|---|
| 1 | FDA approves ozekibart for unresectable or metastatic conventional chondrosarcoma by 21 April 2027 | 0.53 | 0.61 | 2027-04-21T23:59:00Z | health | FDA approval announcement / Inhibrx press release reporting FDA action on ozekibart |
| 2 | U.S.S. Valor wins the 2027 Kentucky Derby on 1 May 2027 | 0.11 | 0.133 | 2027-05-02T23:59:00Z | sports | Churchill Downs official Kentucky Derby 2027 result |
| 3 | Meta Platforms Q1 2027 reported revenue is at least 68.55 billion US dollars | 0.57 | 0.65 | 2027-05-07T23:59:00Z | business | Meta Platforms Q1 2027 earnings release (official results announcement) |
| 4 | Plaid Cymru wins more Welsh council seats than any other single party in the 6 May 2027 local elections | 0.55 | 0.62 | 2027-05-13T23:59:00Z | politics | Official Welsh local election results 2027 (22 councils) |
| 5 | Scottie Scheffler wins the 2027 PGA Championship | 0.1 | 0.113 | 2027-05-24T23:59:00Z | sports | PGA of America official 2027 PGA Championship result |
| 6 | Aryna Sabalenka wins the 2027 French Open women's singles title | 0.14 | 0.16 | 2027-06-06T23:59:00Z | sports | FFT / Roland Garros official 2027 women's singles result |
| 7 | Spider-Man: Beyond the Spider-Verse grosses more than 120.7 million US dollars in North America over 18-20 June 2027 | 0.51 | 0.57 | 2027-06-23T23:59:00Z | culture | Box Office Mojo final weekend actuals, Spider-Man: Beyond the Spider-Verse opening weekend |
| 8 | A qualifying Google Gemini Krypton model debuts on the Arena text leaderboard with a score of at least 1540 on or before 30 June 2027 | 0.47 | 0.54 | 2027-06-30T23:59:00Z | technology | Arena.AI text leaderboard overall no-style-control (arena.ai/leaderboard/text/overall-no-style-control) |

## Per-lock detail

### pred-20261227-ozekibart-fda-approval-2027

- Proposition: FDA approves ozekibart for unresectable or metastatic conventional chondrosarcoma by 21 April 2027
- Probability 0.53 vs comparator 0.61
- Comparator derivation: BioRadar calibrated probability-of-approval model gives ozekibart 61% at its 14 April 2027 PDUFA date; comparator 0.61 is that model frequency, between NextConsensus at 55% and Priorfield at 66%
- Probability rationale: Form 483 observations at both contract manufacturers and a liver-toxicity death in the trial are disclosed CRL risks the base-rate model only partly prices; shaded below comparator
- Resolution test: FDA approval letter for ozekibart in conventional chondrosarcoma issued on or before 21 April 2027 true; complete response, refusal, or no action by then false
- Source of truth: FDA approval announcement / Inhibrx press release reporting FDA action on ozekibart; deadline 2027-04-21T23:59:00Z (America/Toronto)
- Tie rule: approval on 21 April 2027 counts true (by); no tie possible
- Void rule: void only if Inhibrx withdraws the application before FDA action for reasons unrelated to efficacy or safety (pre-registered)
- Counter-search: Searched Form 483 manufacturing observations, liver side effect death and partial trial halt, and NextConsensus 55% forecast as counter-evidence
- Independence roots: bioradar.io, priorfieldresearch.com, nextconsensus.com
- Record hash: `1a27e53e831a65fe72db9326551a29e8a3a4e2039d4248fa6757c5107badc2b1` (prev `3a393530648968216f6c6ef4e54da9b13905eaeb65916609228e925bbaa24b07`)
- Evidence:
  - "| **2027-04-14** | ozekibart | unresectable or metastatic conventional chondrosarcoma | BLA | 61% | **±47%** by May 21 |" — BioRadar Inhibrx Biosciences, https://bioradar.io/stock/INBX/, retrievedAt 2026-12-27T09:50:00.000Z, locator: upcoming FDA decisions table, passageSha256 `b6325ffe5627a070092b428a5c3de80f70839db917ae4452f25f1b4ba8bbae06`
  - "Against that stand a liver side effect that caused one death early in the trial and problems FDA inspectors recorded at both outside companies that make the medicine" — Priorfield Research ozekibart FDA decision, https://priorfieldresearch.com/fda/ozekibart-chondrosarcoma.html, retrievedAt 2026-12-27T09:50:00.000Z, locator: summary, 11 December 2026, passageSha256 `96d1672496e264c3b93bb1a1c675adb4073a409cf1f138eaa7738891581c1f2f`
  - "We say, 55%, Base rate, 65%, The calendar alone, 63%" — NextConsensus ozekibart forecast, https://nextconsensus.com/forecast/ff-082/, retrievedAt 2026-12-27T09:50:00.000Z, locator: forecast summary, registered 25 December 2026, passageSha256 `8248fa66601e36827b89270872dd76d31475bc0df3111c186653c0ddf9234e3d`

### pred-20261227-uss-valor-kentucky-derby-2027

- Proposition: U.S.S. Valor wins the 2027 Kentucky Derby on 1 May 2027
- Probability 0.11 vs comparator 0.133
- Comparator derivation: Sportsbook futures price U.S.S. Valor at 13/2 on 23 Dec 2026, raw implied probability 2/15 = 0.133; comparator 0.133 is that market price before overround removal, re-verified 27 Dec 2026 rather than reusing the B22 note
- Probability rationale: He has only 10 Derby points, has not raced since 3 October, and the All Others field was the overall Future Wager favourite; shaded below comparator
- Resolution test: Official 153rd Kentucky Derby result 1 May 2027 declares U.S.S. Valor the winner true; any other winner, or U.S.S. Valor not starting, false
- Source of truth: Churchill Downs official Kentucky Derby 2027 result; deadline 2027-05-02T23:59:00Z (America/Toronto)
- Tie rule: official placing decides any dead heat; declared sole or joint winner counts true, otherwise false
- Void rule: void only if the race is cancelled and not run by 2027-05-31 (pre-registered)
- Counter-search: Searched 10-point leaderboard position behind Hughes on 40, no race since October, and All Others 9/5 Future Wager favourite as counter-evidence
- Independence roots: usracing.com, inthemoneypodcast.com
- Record hash: `73a7451dcb2f08adc694ab94895dc1668389aa8b4b86703466266d01112334ae` (prev `1a27e53e831a65fe72db9326551a29e8a3a4e2039d4248fa6757c5107badc2b1`)
- Evidence:
  - "| -- | U.S.S. ValorTBA · C. McGaughey III | 13/2 |" — US Racing 2027 Kentucky Derby odds, https://usracing.com/kentucky-derby/odds, retrievedAt 2026-12-27T09:50:00.000Z, locator: future odds table, last updated 12/23/2026, passageSha256 `39989afd6a9ecefe3e088f6377a628c1f5d69d862137f8988343d5a287d45853`
  - "U.S.S. Valor. He was the shortest-priced individual horse at 7/1 when Pool 2 of the Kentucky Derby Future Wager closed Nov. 29, with Hughes next at 10/1. The “All Others” option was the overall favorite at 9/5." — In The Money 2027 Kentucky Derby top 10, https://inthemoneypodcast.com/2027-kentucky-derby-top-10-contenders/, retrievedAt 2026-12-27T09:50:00.000Z, locator: Derby FAQ, December 2026, passageSha256 `1802f9b0ca920ad9020cdd8125b3eca57bf4154b84db898b15f129e5d5b3432f`

### pred-20261227-meta-q1-revenue-ge6855-2027

- Proposition: Meta Platforms Q1 2027 reported revenue is at least 68.55 billion US dollars
- Probability 0.57 vs comparator 0.65
- Comparator derivation: Finviz analyst consensus Q1 2027 revenue estimate is 68.55B USD (36 analysts) and Meta revenue beat consensus in all 8 of the last 8 reported quarters in that table; threshold at consensus plus beat skew gives comparator 0.65
- Probability rationale: Beat skew is real but consensus already embeds about 22% 2027 growth and click-revenue headwinds are flagged for H1 2027; below comparator
- Resolution test: Meta Q1 2027 earnings release reports total revenue at least 68.55 billion USD true; below false; first reported figure only
- Source of truth: Meta Platforms Q1 2027 earnings release (official results announcement); deadline 2027-05-07T23:59:00Z (America/Toronto)
- Tie rule: exactly 68.55 billion USD counts true (at least)
- Void rule: void only if Q1 2027 results are not reported by 2027-05-31 (pre-registered)
- Counter-search: Searched click-revenue peak warnings for Meta and Google by mid-2027, EPS misses versus consensus, and capex pressure as counter-evidence
- Independence roots: finviz.com, tikr.com
- Record hash: `da4b7c585c80233c10518b066fadf544cfa2ac7333fa4506522e4bb09288b363` (prev `73a7451dcb2f08adc694ab94895dc1668389aa8b4b86703466266d01112334ae`)
- Evidence:
  - "| Estimate | 47.00B | 41.34B | 44.82B | 49.51B | 58.46B | 55.56B | 60.22B | 63.34B | 75.07B | 68.55B | 74.10B | 78.61B |" — Finviz Meta earnings, https://finviz.com/stock?t=META&ta=1&p=d&ty=ea&b=1, retrievedAt 2026-12-27T09:50:00.000Z, locator: revenue performance and forecast table, passageSha256 `ea9efed778df433e48533659c37bd941b3941af6dbabec029629f691d7edf614`
  - "Emad Mostaque said on the Moonshots podcast that Meta’s and Google’s revenue from the click-through web will peak and start falling in the first half of 2027." — TIKR Meta and Google click revenue opinion, https://www.tikr.com/blog/opinion-meta-and-google-click-revenue-tops-out-and-goes-down-by-mid-2027-per-emad-mostaque-heres-what-estimates-say, retrievedAt 2026-12-27T09:50:00.000Z, locator: summary, December 2026, passageSha256 `7e96f36d37928310222cb72807d5714ab263bd67c8ebf90c509268fbdfe9456c`

### pred-20261227-plaid-most-welsh-seats-2027

- Proposition: Plaid Cymru wins more Welsh council seats than any other single party in the 6 May 2027 local elections
- Probability 0.55 vs comparator 0.62
- Comparator derivation: Two seat models put Plaid Cymru first among parties in Wales (PollCheck 318 seats vs Labour 291; Polling Forecast 306 vs next party about 124); both models agreeing on first place with one close margin gives comparator 0.62, not a 0.50 default
- Probability rationale: PollCheck margin over Labour is only 27 seats with overlapping likely ranges, and Senedd polling may not transfer to local voting; shaded below comparator
- Resolution test: Official 6 May 2027 Welsh council results give Plaid Cymru strictly more seats than every other single party true; independents and others aggregate excluded from the comparison; any party matching or exceeding Plaid false
- Source of truth: Official Welsh local election results 2027 (22 councils); deadline 2027-05-13T23:59:00Z (America/Toronto)
- Tie rule: exact tie for most party seats counts false (proposition requires strictly more)
- Void rule: void only if the Welsh local elections are postponed beyond 2027-05-31 or cancelled (pre-registered)
- Counter-search: Searched PollCheck likely ranges overlapping Labour (255-318 vs 210-310), independents projected ahead in aggregate, and local-pattern caveats as counter-evidence
- Independence roots: pollingforecast.com, pollcheck.co.uk
- Record hash: `db9821f45bd854572155335711845ad0e5751bfa3094b59f8e33b3fb06ed5721` (prev `da4b7c585c80233c10518b066fadf544cfa2ac7333fa4506522e4bb09288b363`)
- Evidence:
  - "## Plaid Cymru would win the most council seats in Wales: 306 of 1,234" — Polling Forecast Welsh council elections 2027, https://www.pollingforecast.com/uk/locals/wales, retrievedAt 2026-12-27T09:50:00.000Z, locator: headline projection, December 2026, passageSha256 `a794e5bbe36989649a6e484d416b038a89be6e4823f66efdf33cd372f5401965`
  - "| Plaid Cymru | 318 | +116 | +66 | 255 to 318 |" — PollCheck local elections 2027, https://www.pollcheck.co.uk/locals-2027/, retrievedAt 2026-12-27T09:50:00.000Z, locator: Wales projected seats table, polling to 24 December 2026, passageSha256 `e49b41cf111d62b0b80beaf1e419ee4bbb7460b9bf8c1888355ef09e838bc828`

### pred-20261227-scheffler-pga-championship-2027

- Proposition: Scottie Scheffler wins the 2027 PGA Championship
- Probability 0.1 vs comparator 0.113
- Comparator derivation: Margin-removed fair price for Scheffler is 11.3% on 26 Dec 2026 (best book price +450, raw implied 18.2%); comparator 0.113 is that fair market probability, re-verified 27 Dec 2026 rather than reusing the B22 note
- Probability rationale: Scheffler won no major in 2026 and a 150/1 outsider won the 2026 edition; single-tournament golf variance is high, shaded below comparator
- Resolution test: Official PGA Championship result 23 May 2027 declares Scottie Scheffler champion true; any other champion false
- Source of truth: PGA of America official 2027 PGA Championship result; deadline 2027-05-24T23:59:00Z (America/Toronto)
- Tie rule: no tie possible; playoff winner is champion
- Void rule: void only if the tournament is cancelled or no champion is declared by 2027-06-15 (pre-registered)
- Counter-search: Searched Scheffler major-less 2026 season, Aaron Rai 150/1 win in 2026, and McIlroy second-favourite pricing as counter-evidence
- Independence roots: birdieapi.com, pgatour.com
- Record hash: `d9207f82e9a45b97b0df35d9e942cc6cd6cb119df2adc21670e49814b15f7a3a` (prev `db9821f45bd854572155335711845ad0e5751bfa3094b59f8e33b3fb06ed5721`)
- Evidence:
  - "| Scottie Scheffler | 11.3% | +450 | 18.2% | +450 | +450 |" — BirdieAPI golf major winner odds, https://birdieapi.com/odds, retrievedAt 2026-12-27T09:50:00.000Z, locator: PGA Championship 2027 table, lines as of Dec 26 2026, passageSha256 `c873bb3fc62f0b1a4564d615a2ae6530da6a361803dd15adb52a77ac1df7a7b5`
  - "Scottie Scheffler didn't win a major for the first time since 2023." — PGA Tour Scheffler No. 1 report, https://pgatour-uat.pgatour.com/article/news/latest/2026/12/22/scottie-scheffler-is-no-1-and-it-is-a-long-road-to-the-top-for-everyone-else, retrievedAt 2026-12-27T09:50:00.000Z, locator: season summary, 22 December 2026, passageSha256 `18e79866379410011a29e50b137180b67106b1f1691e8c653ab35e2c89d71606`

### pred-20261227-sabalenka-french-open-2027

- Proposition: Aryna Sabalenka wins the 2027 French Open women's singles title
- Probability 0.14 vs comparator 0.16
- Comparator derivation: Kalshi French Open women's singles market prices Sabalenka at 16% on 27 Dec 2026, down from 20% earlier in December; comparator 0.16 is that current market price, re-verified rather than reusing the stale B22 20% note
- Probability rationale: Sabalenka has never won in Paris, lost the 2026 quarter-final, and defending champion Andreeva plus Swiatek and Rybakina crowd the top of the market; below comparator
- Resolution test: Official Roland Garros 2027 women's singles final result declares Aryna Sabalenka champion true; any other champion, or Sabalenka not playing, false
- Source of truth: FFT / Roland Garros official 2027 women's singles result; deadline 2027-06-06T23:59:00Z (America/Toronto)
- Tie rule: no tie possible; final winner is champion
- Void rule: void only if the tournament is cancelled or no champion is declared by 2027-06-20 (pre-registered)
- Counter-search: Searched Sabalenka best Paris result runner-up 2025, 2026 quarter-final loss to Shnaider, and Andreeva defending champion as counter-evidence
- Independence roots: predictionsmarket.com, tennisbettingodds.co.uk
- Record hash: `e51b55faba5c0d251b304e7981f8007351157dae987ec8412922ecfea0a3150d` (prev `d9207f82e9a45b97b0df35d9e942cc6cd6cb119df2adc21670e49814b15f7a3a`)
- Evidence:
  - "| Aryna Sabalenka | 16¢ | 16% | −4¢ | 100 contracts | 4¢16¢ / 20¢ |" — PredictionsMarket French Open women's singles winner, https://predictionsmarket.com/markets/sports/french-open-womens-singles-winner, retrievedAt 2026-12-27T09:50:00.000Z, locator: Kalshi prices as of Dec 27 2026 7:00 AM UTC, passageSha256 `f098f639474cd87e2c3daa5589b0d6ee0bcd3dce265a0f906fa68ae9ddf8ea58`
  - "Sabalenka’s best here is the 2025 final, which she lost to Gauff, and she lost in the 2026 quarter-finals to Diana Shnaider, so 14/5 asks a lot of a player whose best Paris result is a runner-up finish." — Tennis Betting Odds Roland Garros 2027, https://tennisbettingodds.co.uk/roland-garros-2027-odds/, retrievedAt 2026-12-27T09:50:00.000Z, locator: women's market analysis, November 2026 prices, passageSha256 `10f28609abd73092b74a9347495e065bdf677b2c04cf931afe2695c637402488`

### pred-20261227-spiderverse-opening-gt1207-2027

- Proposition: Spider-Man: Beyond the Spider-Verse grosses more than 120.7 million US dollars in North America over 18-20 June 2027
- Probability 0.51 vs comparator 0.57
- Comparator derivation: Compiled early analytics estimates put the opening at 125 million USD against the 120.7 million USD Across the Spider-Verse bar; point estimate above the bar gives comparator 0.57. Weakest comparator in this tranche, flagged for sensitivity testing
- Probability rationale: No ticket sales or tracking exist yet, the film has slipped before, and How to Train Your Dragon 2 plus Shrek 5 crowd the calendar; below comparator
- Resolution test: Box Office Mojo final actuals for 18-20 June 2027 North America gross including previews exceed 120.7 million USD true; at or below, or no wide opening that weekend, false
- Source of truth: Box Office Mojo final weekend actuals, Spider-Man: Beyond the Spider-Verse opening weekend; deadline 2027-06-23T23:59:00Z (America/Toronto)
- Tie rule: exactly 120.7 million USD counts false (proposition requires more than)
- Void rule: void only if the release is cancelled outright with no opening by 2027-07-31 (pre-registered); a date move alone resolves false
- Counter-search: Searched absence of tracking or ticket sales, repeated release-date delays, and crowded June 2027 calendar as counter-evidence
- Independence roots: johnshaw258244.substack.com, agentbazaar.tech
- Record hash: `d22372b8bdb2fed45dc73da3e82584297c3507743a2f6e593af3c78573dcb5b2` (prev `e51b55faba5c0d251b304e7981f8007351157dae987ec8412922ecfea0a3150d`)
- Evidence:
  - "4. Spider-Man: Beyond The Spiderverse (SONY) - 6/18: $125/155/380-460M" — Inside The Film Industry early 2027 estimates, https://johnshaw258244.substack.com/p/inside-the-film-industry-a55, retrievedAt 2026-12-27T09:50:00.000Z, locator: top projected films of 2027 list, passageSha256 `3d2066dd86aac5185af59b21d127e6c451ad05e75518bbd818ddfb8ef78b66e3`
  - "As of December 23, 2026 we had found no ticket sales or tracking for the film." — AgentBazaar Spider-Verse trailer views answer, https://agentbazaar.tech/answers/2284/v4, retrievedAt 2026-12-27T09:50:00.000Z, locator: counter-evidence note, 23 December 2026, passageSha256 `65eaf0a8f7f39a55124c162e5e461b9ddadd241963451055a7ab9e79a1d5e300`

### pred-20261227-gemini-krypton-arena-1540-2027

- Proposition: A qualifying Google Gemini Krypton model debuts on the Arena text leaderboard with a score of at least 1540 on or before 30 June 2027
- Probability 0.47 vs comparator 0.54
- Comparator derivation: Polymarket Gemini Krypton debut market prices the 1540 score leg at 54% on 27 Dec 2026; comparator 0.54 is that market price
- Probability rationale: Krypton is an unconfirmed internal checkpoint codename, the qualifying-identity rule is strict, and the 1560 leg prices at only 22%; shaded below comparator
- Resolution test: Arena text leaderboard (style control off) shows a qualifying Krypton model first appearing on or before 30 June 2027 with displayed score at least 1540 at 12:00 PM ET the following calendar date true; lower score, no qualifying appearance, or unconfirmed identity false
- Source of truth: Arena.AI text leaderboard overall no-style-control (arena.ai/leaderboard/text/overall-no-style-control); deadline 2027-06-30T23:59:00Z (America/Toronto)
- Tie rule: displayed score of exactly 1540 counts true (at least)
- Void rule: void only if the Arena leaderboard is permanently discontinued before any qualifying model appears (pre-registered)
- Counter-search: Searched unconfirmed codename reporting, strict same-model confirmation rule, and thin liquidity with 5% spread as counter-evidence
- Independence roots: predxy.com, decrypt.co
- Record hash: `19cbf15b4ca6bd70db88914c32e6b7f69d16b40adf26d5004436ff857e6189f1` (prev `d22372b8bdb2fed45dc73da3e82584297c3507743a2f6e593af3c78573dcb5b2`)
- Evidence:
  - "**On Polymarket, Yes trades at 54%.** Bid and ask are 5% apart." — Predxy Gemini Krypton 1540 market, https://predxy.com/m/01a1c819-ac51-7578-be29-29c7a8de053a, retrievedAt 2026-12-27T09:50:00.000Z, locator: market snapshot, price checked Dec 27 2026 07:21 UTC, passageSha256 `a54461be64df17b0975bd851d4f5077c3051490c0ed364c4df8848f0d9e4c474`
  - "On November 9, 2026, OfficeChai reported that Google was internally testing a Gemini 4 checkpoint codenamed "Krypton," described by testers as an upgrade on Gemini 4 Carbon (https://officechai.com/ai/gemini-4-krypton/)." — Decrypt Gemini Krypton Text Arena debut, http://decrypt.co/predict/gemini-krypton-text-arena-debut--pt5nl, retrievedAt 2026-12-27T09:50:00.000Z, locator: resolution rules summary, passageSha256 `f35c2330c25d27ab9099f6cbd0a75808280f3dd0f235bf9cbde4d06d41360a27`

## Blocked / rejected candidates (not locked)

- **Tyran Stokes NBA draft #1 (Jun-Jul)** — market comparator
  re-verified at 61% Polymarket / 58% Kalshi on 27 Dec 2026, but
  the draft resolves 8 July 2027, outside the Apr-Jun window;
  dropped so the buffer does not delay gate50, and to cap sports
  at 3/8.
- **The Odyssey Best Picture / Conservatives most English seats /
  Artemis III launch by 30 June** — already locked in B20;
  duplicate propositions refused by the ledger check.
- **SNP wins most Scottish council seats (6 May)** — projection
  407 seats vs Labour 263: near-certain, rejected again as
  farming; Plaid Cymru most Welsh party seats locked instead.
- **2027 hottest year on record** — Kalshi 83% and resolves
  January 2028; near-farming and outside the window.
- **Blue Moon HLS LEO demo launch by 30 June** — schedule-anchored
  comparator only (NET June 2027, tentative), weaker than the
  market-priced candidates locked; not used.
- **Spider-Verse comparator note** — early-analytics estimate, the
  weakest comparator in this tranche; flagged here so gate
  reporting can sensitivity-test excluding it.

## Schedule toward gate50

- Apr 2027 deadlines: 1 (ozekibart FDA).
- May 2027 deadlines: 4 (Kentucky Derby, Meta Q1 revenue, Plaid
  Welsh seats, PGA Championship).
- Jun 2027 deadlines: 3 (French Open women, Spider-Verse opening,
  Gemini Krypton Arena debut).
- Cumulative eligible locked: 58. Gate50 still requires >=50
  executed resolutions beating comparators; the buffer absorbs up
  to 8 voids before the count shortfall reopens. Earliest possible
  gate50 is therefore after 30 June 2027 at best, and only if
  resolutions beat comparators. B19 criteria
  remain DRAFT and owner-approval-gated; this tranche does not
  approve them.

## What this does and does not prove

Locking 8 more predictions proves only that the pipeline can
pre-register diversified, comparator-anchored, non-macro
propositions with provenance at Apr-Jun horizons, bringing the
eligible lock count to 58, the macro share to 11/58 and the sports
share to 13/58. It does not prove calibration, edge over markets,
or intelligence, and it does not move the 3.8/5 rating. Resolved N
remains 0 until executed checks run under the B18 procedure.
