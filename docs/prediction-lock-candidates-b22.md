# Prediction Lock Candidates B22 — gate50 lock count reached, honest only

Status: **14 additional predictions locked** 2026-12-27T09:45:50.385Z via
`prediction-ledger.js` validation (`validateDraft` + `lockPrediction`),
hash-chained from the B20 head
(prev head `1d55806610ebb678d7768d9db8eba32cef2e5d7c942e3c20b51c276f366ed41b`, new head
`3a393530648968216f6c6ef4e54da9b13905eaeb65916609228e925bbaa24b07`). Combined Dec 26 (5) + B16 (13) + B20 (14) + B22 (14) ledger
`verifyLedger` ok, 46 records, no errors/warnings. With the 4 prior
eligible predictions recorded elsewhere: **50 eligible locked,
resolved N=0**. That reaches the B19-draft >=50 lock *count*, not
the gate: 50 locked is not 50 resolved, gate50 still needs >=50
executed resolutions beating locked comparators, and any void
reopens a shortfall, so a void buffer of further locks is still
advisable. Nothing here scores, resolves, publishes or deploys.
Rating remains **3.8/5**. Record JSON stays in workspace
(`~/workspace/oddity-intelligence/prediction-ledger-b22-2026-12-27.json`),
not committed; this doc is the committed audit trail.

Provenance caveat: evidence passages below are exact search-index
excerpts retrieved 2026-12-27; locators name the page section.
Passage SHA-256 values hash the excerpt as recorded, so any later
page edit is detectable against this record, but excerpt-level
provenance is weaker than full-page capture and is disclosed as
such.

## Method / anti-farming / correlation caps

- Comparator is the strongest citable benchmark found (market price,
  model frequency, consensus, official schedule), never a default
  0.50. Every B22 probability sits *below* its comparator: the edge
  claim is that favourites/consensus are systematically a little
  overpriced at this horizon, and Brier vs comparator punishes us
  if wrong.
- No near-certain farming: all 14 comparators lie in [0.11, 0.80];
  none is >=0.90 or <=0.10 (B19 proposed cap). Rejected candidates
  below include Finland SDP most seats (86-93% model) and SNP most
  Scottish council seats.
- Domains (B22): business x1, culture x2, health x2, politics x2,
  science x1, sports x3, technology x3. Resolution spread by
  deadline month: 2027-04 x1, 2027-05 x6, 2027-06 x7 (all
  deadlines Apr-Jun 2027).
- Correlation caps, declared at lock time: macro cluster in B22 is
  0/14 — every new lock is non-macro, as B20 required. Cumulatively
  the macro cluster is 11/50 (22%), now inside the B19 proposed
  25% cap *if* all 50 resolve and none void; a single macro void
  is fine, but non-macro voids push the share back up (11/49 =
  22.4%, 11/44 = 25%), so void buffer locks must also be
  non-macro. Sports is 3/14 in B22 and 10/50 cumulative (20%).
  Declared pairwise/cluster links: Lisnard win with the B20
  Mélenchon-runoff lock (same French election, negatively linked);
  Israel Eurovision top-5 with the B20 Italy-win lock (same
  contest); GPT-7 + Claude 6 + Alphabet revenue share an AI-race /
  AI-capex factor, and Alphabet + Amazon share a big-tech earnings
  factor; AXS-12 + obexelimab share an FDA-review factor and a
  single PoA model source (BioRadar); Starship refuelling with the
  B20 Artemis III lock (same HLS programme); Zelda opening with the
  B20 Starfighter opening lock (same box-office factor). 50 locked
  is not 50 independent bets; gate reporting must say so, with raw
  N and cluster-adjusted effective N (B19 draft).
- Every lock: exact proposition, resolution test, source of truth,
  deadline, tie rule, pre-registered void rule, counter-search,
  comparator derivation, probability rationale, independence roots,
  and evidence passages with URL, retrievedAt, locator and SHA-256.

## Locked predictions

| # | Proposition | p | Comparator | Deadline (UTC) | Domain | Source of truth |
|---|---|---|---|---|---|---|
| 1 | Finland Social Democrats win at least 50 of 200 Eduskunta seats in the 18 April 2027 parliamentary election | 0.46 | 0.52 | 2027-04-25T23:59:00Z | politics | Finnish Ministry of Justice official parliamentary election results 2027 |
| 2 | The Legend of Zelda grosses at least 100 million US dollars in North America over 30 April-2 May 2027 | 0.48 | 0.56 | 2027-05-05T23:59:00Z | culture | Box Office Mojo final weekend actuals, The Legend of Zelda opening weekend |
| 3 | FDA approves Axsome AXS-12 for cataplexy in narcolepsy by 8 May 2027 | 0.58 | 0.66 | 2027-05-08T23:59:00Z | health | FDA approval announcement / Axsome press release reporting FDA action on AXS-12 |
| 4 | Alphabet Q1 2027 reported revenue is at least 140.38 billion US dollars | 0.49 | 0.56 | 2027-05-07T23:59:00Z | technology | Alphabet Q1 2027 earnings release (official results announcement) |
| 5 | Amazon Q1 2027 reported net sales are at least 210.56 billion US dollars | 0.54 | 0.62 | 2027-05-07T23:59:00Z | business | Amazon Q1 2027 earnings release (official results announcement) |
| 6 | David Lisnard wins the 2027 French presidential election | 0.22 | 0.288 | 2027-05-09T23:59:00Z | politics | French Constitutional Council official presidential election results 2027 |
| 7 | Israel finishes in the top 5 of the Eurovision Song Contest 2027 grand final | 0.6 | 0.685 | 2027-05-16T04:00:00Z | culture | EBU / Eurovision official grand final results 2027 |
| 8 | Punjab Kings win the 2027 Indian Premier League title | 0.13 | 0.153 | 2027-06-14T23:59:00Z | sports | IPL / BCCI official 2027 final result |
| 9 | FDA approves Zenas obexelimab for IgG4-related disease by 3 June 2027 | 0.56 | 0.64 | 2027-06-03T23:59:00Z | health | FDA approval announcement / Zenas BioPharma press release reporting FDA action on obexelimab |
| 10 | Barcelona win the 2026-27 UEFA Champions League | 0.19 | 0.225 | 2027-06-06T04:00:00Z | sports | UEFA official Champions League 2026-27 final result |
| 11 | Carolina Hurricanes win the 2027 Stanley Cup | 0.15 | 0.185 | 2027-06-30T04:00:00Z | sports | NHL official 2027 Stanley Cup Final result |
| 12 | OpenAI publicly releases a GPT-7-or-higher model on or before 30 June 2027 | 0.56 | 0.665 | 2027-06-30T23:59:00Z | technology | OpenAI official announcement / model documentation |
| 13 | Anthropic publicly releases Claude 6 on or before 30 June 2027 | 0.62 | 0.715 | 2027-06-30T23:59:00Z | technology | Anthropic official announcement / model documentation |
| 14 | SpaceX completes a ship-to-ship Starship propellant transfer demonstration in orbit on or before 30 June 2027 | 0.52 | 0.62 | 2027-06-30T23:59:00Z | science | SpaceX / NASA official mission confirmation of orbital propellant transfer |

## Per-lock detail

### pred-20261227-finland-sdp-50-seats-2027

- Proposition: Finland Social Democrats win at least 50 of 200 Eduskunta seats in the 18 April 2027 parliamentary election
- Probability 0.46 vs comparator 0.52
- Comparator derivation: Two seat models put SDP median at 50-51 seats (Citizen of Nowhere median 50, 80% range 43-57; Majorline median 51); threshold at the model median gives comparator 0.52, not a 0.50 default
- Probability rationale: Lead is 6-7 points but SDP support already slipped from 25.4% and Finnish leaders commonly fade into spring; shaded below comparator
- Resolution test: Official 18 April 2027 results give SDP 50 or more seats true; 49 or fewer false
- Source of truth: Finnish Ministry of Justice official parliamentary election results 2027; deadline 2027-04-25T23:59:00Z (America/Toronto)
- Tie rule: exactly 50 seats counts true (at least); no other tie possible
- Void rule: void only if the election is postponed beyond 2027-04-25 or cancelled (pre-registered)
- Counter-search: Searched SDP support slipping from 25.4% in March 2026, leader-fades-as-election-nears pattern, and model seat ranges 43-57 as counter-evidence
- Independence roots: majorline.eu, rankings.citizenofnowhere.org
- Record hash: `b3f29c891627b40e66fe459eb27e91f90686b413244fcc47d56b889b69265182` (prev `1d55806610ebb678d7768d9db8eba32cef2e5d7c942e3c20b51c276f366ed41b`)
- Evidence:
  - "Social Democrats (SDP) 50 (43–57)" — Citizen of Nowhere Finland forecast, https://rankings.citizenofnowhere.org/elections/forecast/fi/seats, retrievedAt 2026-12-27T09:44:00.000Z, locator: parties, 10,000 simulated elections, passageSha256 `e67146a9b8d8c9021be30b4df755238b30806ebad6234d8f219a7ca9a8af424e`
  - "Social Democrats (SDP)median 51 seats" — Majorline Finland election 2027, https://majorline.eu/en/finland.html, retrievedAt 2026-12-27T09:44:00.000Z, locator: most-seats simulation table, 20 December 2026, passageSha256 `46401a29bb95d1834f270b00d974a40328709012dda3b318cca977a898492eb3`

### pred-20261227-zelda-opening-ge100m-2027

- Proposition: The Legend of Zelda grosses at least 100 million US dollars in North America over 30 April-2 May 2027
- Probability 0.48 vs comparator 0.56
- Comparator derivation: Compiled early analytics estimates put the opening at 85-125M USD (midpoint 105M); threshold 5M below that midpoint gives comparator 0.56
- Probability rationale: Nintendo financing and Mario precedent help, but no tracking exists yet and original-IP game adaptations miss often; below comparator
- Resolution test: Box Office Mojo final actuals for 30 April-2 May 2027 North America gross including previews is at least 100 million USD true; below, or no wide opening that weekend, false
- Source of truth: Box Office Mojo final weekend actuals, The Legend of Zelda opening weekend; deadline 2027-05-05T23:59:00Z (America/Toronto)
- Tie rule: exactly 100 million USD counts true (at least)
- Void rule: void only if the release is cancelled outright with no opening by 2027-06-30 (pre-registered); a date move alone resolves false
- Counter-search: Searched absence of pre-release tracking until late March, game-adaptation variance, and the 85M low end of early estimates as counter-evidence
- Independence roots: johnshaw258244.substack.com, llmodds.com
- Record hash: `e192f4634eaa23212990b0971458b5a2d4a6dcf1ed27a0eb96092668d1c2c84a` (prev `b3f29c891627b40e66fe459eb27e91f90686b413244fcc47d56b889b69265182`)
- Evidence:
  - "2. The Legend Of Zelda (SONY/Columbia/Nintendo) - 4/30: $85-125 (3)/275-400M" — Inside The Film Industry early 2027 estimates, https://johnshaw258244.substack.com/p/inside-the-film-industry-a55, retrievedAt 2026-12-27T09:44:00.000Z, locator: top projected films of 2027 list, passageSha256 `9b864058bf09bbe404074edea1a3a40b163dcd4fb9301cb6004dca60cf89743e`
  - "No box office tracking exists yet. As of December 2026, BoxOfficeWatch had published no opening forecast and said tracking usually appears 4-6 weeks before release, so around late March 2027." — LLM Odds Zelda opening question, https://llmodds.com/market/legend-of-zelda-movie-opening-weekend-bracket-2027, retrievedAt 2026-12-27T09:44:00.000Z, locator: counter-evidence note, December 2026, passageSha256 `8bd42d7356e8ff2bcfd0ff09e7e3845d5b5682e234ad6846b096bee78d0b27f0`

### pred-20261227-axs12-fda-approval-2027

- Proposition: FDA approves Axsome AXS-12 for cataplexy in narcolepsy by 8 May 2027
- Probability 0.58 vs comparator 0.66
- Comparator derivation: BioRadar calibrated probability-of-approval model gives AXS-12 66% at its 1 May 2027 PDUFA date; comparator 0.66 is that model frequency
- Probability rationale: Base-rate PoA models overstate single-asset NDA outcomes and the options market prices a large binary move; shaded below comparator
- Resolution test: FDA approval letter for AXS-12 cataplexy indication issued on or before 8 May 2027 true; complete response, refusal, or no action by then false
- Source of truth: FDA approval announcement / Axsome press release reporting FDA action on AXS-12; deadline 2027-05-08T23:59:00Z (America/Toronto)
- Tie rule: approval on 8 May 2027 counts true (by); no tie possible
- Void rule: void only if Axsome withdraws the application before FDA action for reasons unrelated to efficacy or safety (pre-registered)
- Counter-search: Searched BioRadar PoA method limits, options-implied 27% move signalling binary risk, and PDUFA extension precedents as counter-evidence
- Independence roots: bioradar.io, biopharmawatch.substack.com
- Record hash: `b6a0c315f68d9e7800ae6d72aebe1a364a38b940c2aa02a2464c5881e1d11a7c` (prev `e192f4634eaa23212990b0971458b5a2d4a6dcf1ed27a0eb96092668d1c2c84a`)
- Evidence:
  - "| **2027-05-01** | AXS-12 | cataplexy in narcolepsy | NDA | 66% | **±27%** by May 21 |" — BioRadar Axsome Therapeutics, https://bioradar.io/stock/AXSM/, retrievedAt 2026-12-27T09:44:00.000Z, locator: upcoming FDA decisions table, passageSha256 `55ba616a367d564d44bd0cd255a717710454b8bc8ed7cc0a5d33392249f14b37`
  - "PoA = estimated probability of approval: base rates calibrated against BioRadar's verified FDA outcomes, adjusted for application type, modality, therapy area, cash runway and problems the FDA has raised with the application, as the company has disclosed them." — BioRadar Axsome Therapeutics, https://bioradar.io/stock/AXSM/, retrievedAt 2026-12-27T09:44:00.000Z, locator: PoA method note, passageSha256 `ad6118c78c697accfffdab67714413086cf991fcf35a5d88a931ccefa1e6ee19`

### pred-20261227-alphabet-q1-revenue-ge14038-2027

- Proposition: Alphabet Q1 2027 reported revenue is at least 140.38 billion US dollars
- Probability 0.49 vs comparator 0.56
- Comparator derivation: Analyst consensus for Q1 FY2027 revenue is 140.38B USD; threshold set exactly at consensus with a modest historical beat skew gives comparator 0.56, not a 0.50 default
- Probability rationale: Consensus already embeds 27% growth and click-revenue headwinds are flagged for H1 2027; shaded below comparator
- Resolution test: Alphabet Q1 2027 earnings release reports total revenue at least 140.38 billion USD true; below false; first reported figure only
- Source of truth: Alphabet Q1 2027 earnings release (official results announcement); deadline 2027-05-07T23:59:00Z (America/Toronto)
- Tie rule: exactly 140.38 billion USD counts true (at least)
- Void rule: void only if Q1 2027 results are not reported by 2027-05-31 (pre-registered)
- Counter-search: Searched click-revenue peak warnings for Meta and Google by mid-2027, Q3 2026 EPS miss versus consensus, and capex pressure as counter-evidence
- Independence roots: en.arincen.com, portevo.pl
- Record hash: `9f30ed20922f96d71908194f03283be6bd3e1f4cabc4f469563bcb1d2428d8e6` (prev `b6a0c315f68d9e7800ae6d72aebe1a364a38b940c2aa02a2464c5881e1d11a7c`)
- Evidence:
  - "| Q1 FY2027 | — | 3.33 | — | — | -34.84% | 140.38B | — | — | +27.74% | — |" — Arincen Alphabet earnings estimates, https://en.arincen.com/instruments/GOOGL/earnings, retrievedAt 2026-12-27T09:44:00.000Z, locator: EPS and revenue against estimates table, passageSha256 `53c821d5dc324f6d7ef68d49e13aba4a5ab7da884245114154529894141d9dcc`
  - "Wall Street's consensus still has Meta's revenue up 22% in 2027 and Alphabet's up 28%, and most of Alphabet's growth now comes from Google Cloud." — TIKR Meta and Google click revenue opinion, https://www.tikr.com/blog/opinion-meta-and-google-click-revenue-tops-out-and-goes-down-by-mid-2027-per-emad-mostaque-heres-what-estimates-say, retrievedAt 2026-12-27T09:44:00.000Z, locator: consensus growth summary, December 2026, passageSha256 `9f95b78a326a71dcac072ea9a1439906928afecfab7dc91027880d11448ce106`

### pred-20261227-amazon-q1-revenue-ge21056-2027

- Proposition: Amazon Q1 2027 reported net sales are at least 210.56 billion US dollars
- Probability 0.54 vs comparator 0.62
- Comparator derivation: Finviz analyst consensus Q1 2027 revenue estimate is 210.56B USD (36 analysts) and Amazon revenue beat consensus in 7 of the last 8 reported quarters in that table; threshold at consensus plus beat skew gives comparator 0.62
- Probability rationale: Beat skew is real but Q3 2026 already missed and consensus has been revised up repeatedly; below comparator
- Resolution test: Amazon Q1 2027 earnings release reports net sales at least 210.56 billion USD true; below false; first reported figure only
- Source of truth: Amazon Q1 2027 earnings release (official results announcement); deadline 2027-05-07T23:59:00Z (America/Toronto)
- Tie rule: exactly 210.56 billion USD counts true (at least)
- Void rule: void only if Q1 2027 results are not reported by 2027-05-31 (pre-registered)
- Counter-search: Searched Q3 2026 revenue miss (-0.14% surprise), EPS miss versus consensus, and consumer-spending sensitivity as counter-evidence
- Independence roots: finviz.com, cascend.com
- Record hash: `10aaa2460c8c45e9aac1aa96ab04a7ed088e2bbcf309a4f22f38a5c452097ed4` (prev `9f30ed20922f96d71908194f03283be6bd3e1f4cabc4f469563bcb1d2428d8e6`)
- Evidence:
  - "| Estimate | 187.34B | 155.15B | 162.43B | 177.91B | 211.45B | 177.28B | 197.03B | 202.22B | 245.19B | 210.56B | 231.05B | 238.48B |" — Finviz Amazon earnings, https://finviz.com/stock?t=AMZN&ta=0&p=d&ty=ea, retrievedAt 2026-12-27T09:44:00.000Z, locator: revenue performance and forecast table, passageSha256 `36cc6671c3767f7a9f464df5a5c94074a802f27ed4b1bd4d7d86f1212c212a5c`
  - "| Surprise | 454.62M   0.24% | 518.99M   0.33% | 5.28B   3.25% | 2.26B   1.27% | 1.93B   0.91% | 4.24B   2.39% | 3.57B   1.81% | -278.40M   -0.14% | — | — | — |" — Finviz Amazon earnings, https://finviz.com/stock?t=AMZN&ta=0&p=d&ty=ea, retrievedAt 2026-12-27T09:44:00.000Z, locator: revenue surprise row, passageSha256 `992d0289e36ed8edaaa8ae7d1ed8969e83e4d59e42d2e8e533d2d0345daa581e`

### pred-20261227-lisnard-wins-france-2027

- Proposition: David Lisnard wins the 2027 French presidential election
- Probability 0.22 vs comparator 0.288
- Comparator derivation: Prediction-market aggregate (Kalshi/Polymarket) prices Lisnard elected at 28.8% on 27 Dec 2026; comparator 0.288 is that market price, above poll-model 13-16%
- Probability rationale: Markets have chased a fast December surge; poll models at 13-16% and a 50-50 runoff average argue for shading well below market
- Resolution test: Official second-round results (2 May 2027) declare David Lisnard elected president true; any other winner, or Lisnard not reaching the runoff, false
- Source of truth: French Constitutional Council official presidential election results 2027; deadline 2027-05-09T23:59:00Z (America/Toronto)
- Tie rule: official declaration decides any exact vote tie; declared elected counts true, otherwise false
- Void rule: void only if the election is postponed beyond 2027-05-31 or cancelled (pre-registered)
- Counter-search: Searched poll-based models giving Lisnard only 13-16% to win, Le Pen eligibility appeal, and runoff polls averaging 50-50 as counter-evidence
- Independence roots: nijinn.io, pollingforecast.com
- Record hash: `606ec1920481b843fe1caa4ac4dd729d9e8979ec5106cc95344cbf668c11b05a` (prev `10aaa2460c8c45e9aac1aa96ab04a7ed088e2bbcf309a4f22f38a5c452097ed4`)
- Evidence:
  - "A 28.8% chance of being elected" — Nijinn David Lisnard 2027 chances, https://nijinn.io/frenchpresidential2027/candidates/david-lisnard/, retrievedAt 2026-12-27T09:44:00.000Z, locator: headline probability, 27 December 2026, passageSha256 `c7d3b187eebcea471f99f7e6887df586fdca000b3600bee1aa0a3c6e4d40117c`
  - "He wins 13% of our simulated elections. Le Pen wins 86%. Nobody else reaches 1%." — Polling Forecast Lisnard runoff analysis, https://www.pollingforecast.com/fr/news/1809/lisnard-could-win-the-elysee-if-he-reaches-the-run-off, retrievedAt 2026-12-27T09:44:00.000Z, locator: forecast summary, 21 December 2026, passageSha256 `726fb87ecd73aa54280a13d2894a0c759c48be675f673c519738a8ccfffe7c87`

### pred-20261227-israel-eurovision-top5-2027

- Proposition: Israel finishes in the top 5 of the Eurovision Song Contest 2027 grand final
- Probability 0.6 vs comparator 0.685
- Comparator derivation: Polymarket Eurovision 2027 top-5 market prices Israel at 68.5% on 27 Dec 2026; comparator 0.685 is that market price
- Probability rationale: Songs are almost entirely unchosen and the market is thin; favourite-country prices this early systematically overstate; below comparator
- Resolution test: Official grand final results 15 May 2027 place Israel 1st-5th true; 6th or lower, non-qualification, or non-participation false
- Source of truth: EBU / Eurovision official grand final results 2027; deadline 2027-05-16T04:00:00Z (America/Toronto)
- Tie rule: official placing decides any points tie; placed 5th or better counts true
- Void rule: void only if the grand final is cancelled and not held by 2027-05-31 (pre-registered)
- Counter-search: Searched thin market volume, only 1 of 36 songs chosen, and win-market prices implying Israel second favourite at 10% as counter-evidence
- Independence roots: doxa.pro, eurovisioncentral.com
- Record hash: `b7eb8ed8188e36135630de13991d8e724db0a5c38187c99eef9ee15cecb9dfb9` (prev `606ec1920481b843fe1caa4ac4dd729d9e8979ec5106cc95344cbf668c11b05a`)
- Evidence:
  - "As of Sun, 27 Dec 2026 06:07:29 UTC, Polymarket traders price Israel (68.5%), Italy (56.5%), Ukraine (47.0%)." — DOXA Eurovision 2027 Top 5, https://doxa.pro/events/eurovision-2027-top-5, retrievedAt 2026-12-27T09:44:00.000Z, locator: current odds summary, passageSha256 `e47be36d0d03f85b4259d9539fd944fd1585712b60c0c97cb3852403a7f5d2de`
  - "Current favourite: **Italy** at 11.0% win probability." — EurovisionCentral Eurovision 2027 odds, https://eurovisioncentral.com/odds, retrievedAt 2026-12-27T09:44:00.000Z, locator: winner odds summary, 27 Dec 2026, passageSha256 `e70b9402d84fe9192d3224c376b6e0571f1d2dcf895461ad8e8adc381439a6ea`

### pred-20261227-punjab-ipl-2027

- Proposition: Punjab Kings win the 2027 Indian Premier League title
- Probability 0.13 vs comparator 0.153
- Comparator derivation: Kalshi 2027 IPL champion market prices Punjab Kings at 15.3% fair (margin removed), the market favourite; comparator 0.153 is that market price
- Probability rationale: Simulation models rank RCB and Mumbai ahead and the Kalshi price is stale; shaded below comparator
- Resolution test: Official IPL 2027 final result declares Punjab Kings champion true; any other champion false
- Source of truth: IPL / BCCI official 2027 final result; deadline 2027-06-14T23:59:00Z (America/Toronto)
- Tie rule: no tie possible; final winner (including super-over decider) is champion
- Void rule: void only if the 2027 season is cancelled or no champion is declared by 2027-06-30 (pre-registered)
- Counter-search: Searched simulation models favouring RCB (14-22.5%) and Mumbai Indians (21%) over Punjab, and stale Kalshi pricing 24 days old, as counter-evidence
- Independence roots: thepredictionmarkets.com, cricmind.ai
- Record hash: `2751a9570c5e45a9d07f980d1a4adb0b75e00d6e747663935dfaf24bf3fd71cf` (prev `b7eb8ed8188e36135630de13991d8e724db0a5c38187c99eef9ee15cecb9dfb9`)
- Evidence:
  - "Punjab Kings 15.3% Gujarat Titans 14.3% Royal Challengers Bengaluru 13.3% Rajasthan Royals 11.4% Kolkata Knight Riders 10.5% 5 others 35.2%" — The Prediction Markets 2027 IPL Champion, https://thepredictionmarkets.com/odds/2027-ipl-champion, retrievedAt 2026-12-27T09:44:00.000Z, locator: market summary, passageSha256 `f469b5241c09d1e6708c17a546d4b4611a3414991ff6cde9205f82f0e0172a89`
  - "The CricMind Oracle makes Royal Challengers Bengaluru favourites at 22%, ahead of Gujarat Titans (19%) and Sunrisers Hyderabad (11%), across 20,000 simulated seasons." — CricMind IPL 2027 forecast, https://www.cricmind.ai/forecasts/ipl-2027, retrievedAt 2026-12-27T09:44:00.000Z, locator: oracle forecast summary, 26 Dec 2026, passageSha256 `d884e38f46bb7c5304c07598b2c9af9c2ec927d75b057a71d288aab0fe9fcb91`

### pred-20261227-obexelimab-fda-approval-2027

- Proposition: FDA approves Zenas obexelimab for IgG4-related disease by 3 June 2027
- Probability 0.56 vs comparator 0.64
- Comparator derivation: BioRadar calibrated probability-of-approval model gives obexelimab 64% at its 27 May 2027 PDUFA date; comparator 0.64 is that model frequency
- Probability rationale: Single-model PoA with no second independent estimate and first-in-indication review risk; shaded below comparator
- Resolution test: FDA approval for obexelimab in IgG4-RD issued on or before 3 June 2027 true; complete response, refusal, or no action by then false
- Source of truth: FDA approval announcement / Zenas BioPharma press release reporting FDA action on obexelimab; deadline 2027-06-03T23:59:00Z (America/Toronto)
- Tie rule: approval on 3 June 2027 counts true (by); no tie possible
- Void rule: void only if Zenas withdraws the application before FDA action for reasons unrelated to efficacy or safety (pre-registered)
- Counter-search: Searched first-in-indication BLA risk, BioRadar base-rate method limits, and PDUFA extension precedents as counter-evidence
- Independence roots: bioradar.io
- Record hash: `b102e3aa11e1893edd11cabf1849ec31601c997f349727e8505bc04f6f348b6f` (prev `2751a9570c5e45a9d07f980d1a4adb0b75e00d6e747663935dfaf24bf3fd71cf`)
- Evidence:
  - "| **2027-05-27** | obexelimab | IgG4-RD | BLA | 64% |" — BioRadar Zenas BioPharma, https://bioradar.io/stock/ZBIO/, retrievedAt 2026-12-27T09:44:00.000Z, locator: upcoming FDA decisions table, passageSha256 `3ddd7c8c52cb77a1fc0c5e55d329046fb01bd7956eec8ae5ba49efbb1986b34a`
  - "FDA set a May 27, 2027 PDUFA date for obexelimab in IgG4-RD and the EMA validated its MAA." — BioRadar Zenas BioPharma, https://bioradar.io/stock/ZBIO/, retrievedAt 2026-12-27T09:44:00.000Z, locator: regulatory timeline note, passageSha256 `2a2affa3b2a1254338221611524ef90bd9e09a5094dd8bac4ce6bfe14326a320`

### pred-20261227-barcelona-ucl-2027

- Proposition: Barcelona win the 2026-27 UEFA Champions League
- Probability 0.19 vs comparator 0.225
- Comparator derivation: Polymarket 2027 Champion market prices Barcelona at 22.5% (85.8M USD traded); comparator 0.225 is that market price
- Probability rationale: A projection model rates Barcelona 17.49% and Real Madrid lead the league phase; shaded below market
- Resolution test: Official Champions League final result 5 June 2027 declares Barcelona champion true; any other champion false
- Source of truth: UEFA official Champions League 2026-27 final result; deadline 2027-06-06T04:00:00Z (America/Toronto)
- Tie rule: no tie possible; final winner including penalties is champion
- Void rule: void only if the competition is cancelled or no champion is declared by 2027-06-20 (pre-registered)
- Counter-search: Searched Real Madrid top of league phase, projection model rating Barcelona 17.49%, and knockout-draw variance as counter-evidence
- Independence roots: predictionmarketsbest.com, tntsports.co.uk
- Record hash: `98b2343b12986116af73fd6da736e325104b26abe5faa059902ab28e66852d94` (prev `b102e3aa11e1893edd11cabf1849ec31601c997f349727e8505bc04f6f348b6f`)
- Evidence:
  - "On Polymarket right now: Barcelona 22.5%, Real Madrid 19.5%, Paris Saint-Germain 14.5%." — Prediction Markets Best Champions League odds, https://predictionmarketsbest.com/data/champions-league-odds/, retrievedAt 2026-12-27T09:44:00.000Z, locator: who is favourite summary, 27 Dec 2026, passageSha256 `9880d0774bcacda5b0db682a4fe9adf530bd7057d233bff565958b4bbb8a549a`
  - "Barcelona are rated a 22.2% chance at the best price available and 17.49% by the projection." — TNT Sports Champions League outright odds, https://www.tntsports.co.uk/betting/tips/champions-league-outright-winner-odds/, retrievedAt 2026-12-27T09:44:00.000Z, locator: odds summary, 9 December 2026, passageSha256 `75e54cbf18a8f8b83644688f91cf4ffcb5a9a6b5069ab44c6c81c7ce3f9a66ac`

### pred-20261227-carolina-stanley-cup-2027

- Proposition: Carolina Hurricanes win the 2027 Stanley Cup
- Probability 0.15 vs comparator 0.185
- Comparator derivation: Polymarket NHL 2027 Champion market prices Carolina at 18.5%; comparator 0.185 is that market price, below simulation models at 20.1-41%
- Probability rationale: Repeat titles are rare and the market already sits below every simulation; four playoff rounds of variance remain, shaded further
- Resolution test: Official NHL 2027 Stanley Cup Final result declares Carolina Hurricanes champion true; any other champion false
- Source of truth: NHL official 2027 Stanley Cup Final result; deadline 2027-06-30T04:00:00Z (America/Toronto)
- Tie rule: no tie possible; series winner is champion
- Void rule: void only if the playoffs are cancelled or the Final is postponed beyond 2027-06-30 with no champion by then (pre-registered)
- Counter-search: Searched simulation disagreement (20.1% to 41%), defending-champion repeat base rates, and Edmonton points lead as counter-evidence
- Independence roots: predictionmarketsbest.com, squawka.com
- Record hash: `c4aea7614fdf1ba8e0019a40386c5d44c33400e26b3549d070a75f91f8b6d7a9` (prev `98b2343b12986116af73fd6da736e325104b26abe5faa059902ab28e66852d94`)
- Evidence:
  - "On Polymarket right now: Carolina Hurricanes 18.5%, Edmonton Oilers 11.5%, Colorado Avalanche 10.5%." — Prediction Markets Best Stanley Cup odds, https://predictionmarketsbest.com/data/stanley-cup-odds/, retrievedAt 2026-12-27T09:44:00.000Z, locator: who is favourite summary, 27 Dec 2026, passageSha256 `985de779d860417ae19fbc5cef6893568139dcf4ec36d53f57db4576719aaf7a`
  - "The Squawka Signal model makes the **Carolina Hurricanes** the 20.1% favorites for the 2026-27 Stanley Cup." — Squawka US NHL Stanley Cup odds, https://www.squawka.com/us/outright-markets/nhl-stanley-cup-odds/, retrievedAt 2026-12-27T09:44:00.000Z, locator: signal model summary, 26 December 2026, passageSha256 `b3478570cd90fb9cf1bed1a6aa14d871dd38a0b125d13daa16eca147cac75ac4`

### pred-20261227-gpt7-release-by-jun30-2027

- Proposition: OpenAI publicly releases a GPT-7-or-higher model on or before 30 June 2027
- Probability 0.56 vs comparator 0.665
- Comparator derivation: Polymarket GPT-7 released by 30 June 2027 market prices Yes at 66.5% on 27 Dec 2026; comparator 0.665 is that market price
- Probability rationale: GPT-6.3 shipped 11 Dec 2026 and gap analysis points to H2 2027 for a whole-number jump; shaded below market
- Resolution test: OpenAI official announcement makes a general-purpose model with version designation 7 or higher publicly accessible on or before 30 June 2027 true; closed beta only, or no such release, false
- Source of truth: OpenAI official announcement / model documentation; deadline 2027-06-30T23:59:00Z (America/Toronto)
- Tie rule: public release on 30 June 2027 counts true (on or before)
- Void rule: void only if OpenAI renames its versioning so no version designation is published for any 2027 flagship release (pre-registered)
- Counter-search: Searched no official GPT-7 announcement, whole-number gap analysis pointing to H2 2027, and Kalshi before-June price near 53-57% as counter-evidence
- Independence roots: polymarketscan.org, trustloud.com
- Record hash: `bfd590f38189f665c59e2be507b304616305721c81b9616255b9f849ab63f972` (prev `c4aea7614fdf1ba8e0019a40386c5d44c33400e26b3549d070a75f91f8b6d7a9`)
- Evidence:
  - "Current Polymarket odds are Yes 66.5% and No 33.5%, implying a 66.5% market probability that the outcome resolves Yes." — PolymarketScan GPT-7 released by June 30 2027, https://polymarketscan.org/market/0xc74a0eaa447deb82e196595bcdc9de428515121e03155c1169cde6daeac1e7c1, retrievedAt 2026-12-27T09:44:00.000Z, locator: market summary, 27 Dec 2026, passageSha256 `23d3d915db84d095a3b974f8bf5522ca8993528542c739d94494015e32007a82`
  - "**TL;DR:** **There is no official GPT-7 release date.** As of December 12, 2026, OpenAI hasn't announced, named or priced a model called GPT-7." — TrustLoud GPT-7 release date tracker, https://trustloud.com/gpt-7-release-date/, retrievedAt 2026-12-27T09:44:00.000Z, locator: summary, 12 December 2026, passageSha256 `2f4493069687f936eb7d190cedba79dc7e6534351fa7bb5bc963a5a07a6500e9`

### pred-20261227-claude6-release-by-jun30-2027

- Proposition: Anthropic publicly releases Claude 6 on or before 30 June 2027
- Probability 0.62 vs comparator 0.715
- Comparator derivation: Polymarket Claude 6 by 30 June 2027 market prices 71.5% on 26 Dec 2026; comparator 0.715 is that market price
- Probability rationale: Pretraining was delayed and a safety pause was reported in November; release timing slips are the base rate, shaded below market
- Resolution test: Anthropic official announcement makes a Claude 6 (or higher whole-number) model publicly accessible on or before 30 June 2027 true; closed beta only, or no such release, false
- Source of truth: Anthropic official announcement / model documentation; deadline 2027-06-30T23:59:00Z (America/Toronto)
- Tie rule: public release on 30 June 2027 counts true (on or before)
- Void rule: void only if Anthropic renames its versioning so no whole-number designation is published for any 2027 flagship release (pre-registered)
- Counter-search: Searched delayed pretraining to January 2027, safety-pause reporting, and March 2027 market price falling to 22% as counter-evidence
- Independence roots: cryptoslate.com, whatisagenticai.net
- Record hash: `d63e4eb71ac0148e379f2a67d52fc982e6d04a4d440f9c5197506d25ed9c7f44` (prev `bfd590f38189f665c59e2be507b304616305721c81b9616255b9f849ab63f972`)
- Evidence:
  - "December 31, 2027 **95%**    June 30, 2027 **71.5%**    March 31, 2027 **22%**    December 31, 2026 **0.9%**" — CryptoSlate Claude 6 market, https://cryptoslate.com/predictions/market/when-will-anthropic-release-claude-6/, retrievedAt 2026-12-27T09:44:00.000Z, locator: market summary, synced 26 Dec 2026, passageSha256 `9263a07efb6369f64f0abbefbdacd54113e208de9afb687bb8fdf9f91f4fbca0`
  - "Anthropic says it delayed pretraining of its next model from November 2026 to January 2027, and that it could wait longer." — WhatIsAgenticAI Claude 6 release date, https://whatisagenticai.net/blog/claude-6-release-date/, retrievedAt 2026-12-27T09:44:00.000Z, locator: summary, 26 December 2026, passageSha256 `ff3a1e43305fe7ec5c3c4818a6ac1a41c00e164883f5230b5d5d399190459e1d`

### pred-20261227-starship-refueling-demo-by-jun30-2027

- Proposition: SpaceX completes a ship-to-ship Starship propellant transfer demonstration in orbit on or before 30 June 2027
- Probability 0.52 vs comparator 0.62
- Comparator derivation: Official schedule anchor: NASA October 2026 chart places the propellant transfer demo in Q1 2027 and SpaceX targets early 2027; deadline at end of Q2 gives a full quarter of buffer, discounted for slip history to comparator 0.62, not a 0.50 default
- Probability rationale: This milestone has slipped every year since 2025 and needs two ships plus weekly cadence that does not yet exist; below comparator. Weakest comparator in this tranche, flagged for sensitivity testing
- Resolution test: SpaceX or NASA confirms two Starships docked or connected in orbit and transferred propellant on or before 30 June 2027 true; attempt without confirmed transfer, or no attempt, false
- Source of truth: SpaceX / NASA official mission confirmation of orbital propellant transfer; deadline 2027-06-30T23:59:00Z (America/Toronto)
- Tie rule: confirmed transfer on 30 June 2027 counts true (on or before)
- Void rule: void only if NASA cancels the Starship HLS propellant-transfer milestone outright before 2027-06-30 (pre-registered)
- Counter-search: Searched repeated schedule slips since 2025, later-in-2027 reporting, and weekly-flight cadence not yet demonstrated as counter-evidence
- Independence roots: newspaceeconomy.ca, flyiss.com
- Record hash: `3a393530648968216f6c6ef4e54da9b13905eaeb65916609228e925bbaa24b07` (prev `d63e4eb71ac0148e379f2a67d52fc982e6d04a4d440f9c5197506d25ed9c7f44`)
- Evidence:
  - "Shotwell identified early 2027 as the target period for both upper-stage reflight and an orbital refueling attempt." — New Space Economy Starship 2027 targets, https://newspaceeconomy.ca/2026/10/21/spacex-targets-weekly-starship-launches-in-2027-and-early-orbital-refueling-tests/, retrievedAt 2026-12-27T09:44:00.000Z, locator: orbital propellant transfer section, October 2026, passageSha256 `46b8cc92143a2e5bfb259168fa18e9141519279c41a6da1b5a53d3d36bec89c2`
  - "As of 24 December 2026, no ship-to-ship transfer has flown." — FlyISS Starship refueling, https://flyiss.com/news/starship-orbital-refueling-explained, retrievedAt 2026-12-27T09:44:00.000Z, locator: status note, 24 December 2026, passageSha256 `57b736cbdb797599e780d07cb0a1adfb3362d173b48d0690bef023c354345a30`

## Blocked / rejected candidates (not locked)

- **Finland SDP wins most seats (18 Apr)** — models 86-93%:
  near-certain farming; replaced by the genuinely uncertain
  SDP >=50 seats threshold at the model median.
- **SNP wins most Scottish council seats (6 May)** — projection
  452 of 1,223, next party 213: near-certain, rejected as farming.
- **Marine Le Pen wins French presidency** — models 82-86%:
  rejected again as near-farming; Lisnard-win at market 28.8%
  locked instead.
- **Kentucky Derby / PGA Championship / French Open women / NBA
  draft #1 (May-Jun)** — viable market comparators (U.S.S. Valor
  13/2, Scheffler +450, Sabalenka 20%, Tyran Stokes 61%) but
  dropped to cap sports at 3/14; ready candidates for a void-buffer
  tranche if domain balance allows.
- **F1 2027 title / Atlantic hurricane season / Microsoft FY27
  revenue** — resolve after June 2027; outside the Apr-Jun window.
- **Cannes Palme d'Or / Tony Best Musical (May-Jun)** — still no
  market or model comparator (LLM-ensemble only); blocked on
  comparator quality, as in B20.
- **Starship comparator note** — schedule-anchored, the weakest
  comparator in this tranche; flagged here so gate reporting can
  sensitivity-test excluding it.

## Schedule toward gate50

- Apr 2027 deadlines: 1 (Finland seats).
- May 2027 deadlines: 6 (Zelda opening actuals, AXS-12 FDA,
  Alphabet and Amazon Q1 revenue, Lisnard/France runoff, Israel
  Eurovision top-5).
- Jun 2027 deadlines: 7 (obexelimab FDA, Champions League final,
  IPL champion, Stanley Cup, GPT-7, Claude 6, Starship refuelling).
- Cumulative eligible locked: 50. Gate50 still requires >=50
  executed resolutions beating comparators with no net voids;
  earliest possible gate50 is therefore after 30 June 2027 at
  best, and only if resolutions beat comparators. B19 criteria
  remain DRAFT and owner-approval-gated; this tranche does not
  approve them.

## What this does and does not prove

Locking 14 more predictions proves only that the pipeline can
pre-register diversified, comparator-anchored, non-macro
propositions with provenance at Apr-Jun horizons, bringing the
eligible lock count to 50 and the macro share to 11/50. It does
not prove calibration, edge over markets, or intelligence, and it
does not move the 3.8/5 rating. Resolved N remains 0 until
executed checks run under the B18 procedure.
