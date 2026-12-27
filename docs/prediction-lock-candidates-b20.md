# Prediction Lock Candidates B20 — toward the >=50 resolved gate, honest only

Status: **14 additional predictions locked** 2026-12-27T09:24:21.917Z via
`prediction-ledger.js` validation (`validateDraft` + `lockPrediction`),
hash-chained from the B16 head
(prev head `e3391af01fcc941fcea49cc81d58a61763e31e98f5ff925ac383b7e85fcf4241`, new head
`1d55806610ebb678d7768d9db8eba32cef2e5d7c942e3c20b51c276f366ed41b`). Combined Dec 26 (5) + B16 (13) + B20 (14) ledger
`verifyLedger` ok, 32 records, no errors/warnings. With the 4 prior
eligible predictions recorded elsewhere: **36 eligible locked,
resolved N=0**. That is progress toward the B19-draft >=50 *resolved*
4.5 gate, not attainment: 36 locked is not 50 resolved, gate50 still
needs >=50 executed resolutions beating locked comparators, and at
least 14 more locks (plus void buffer) must be added and resolved.
Nothing here scores, resolves, publishes or deploys. Rating remains
**3.8/5**. Record JSON stays in workspace
(`~/workspace/oddity-intelligence/prediction-ledger-b20-2026-12-27.json`),
not committed; this doc is the committed audit trail.

Provenance caveat: evidence passages below are exact search-index
excerpts retrieved 2026-12-27 (direct page fetch failed that day);
locators name the page section. Passage SHA-256 values hash the
excerpt as recorded, so any later page edit is detectable against
this record, but excerpt-level provenance is weaker than full-page
capture and is disclosed as such.

## Method / anti-farming / correlation caps

- Comparator is the strongest citable benchmark found (market price,
  model frequency, consensus/economist poll, official model/schedule),
  never a default 0.50. Every B20 probability sits *below* its
  comparator: the edge claim is that favourites/consensus are
  systematically a little overpriced at this horizon, and Brier vs
  comparator punishes us if wrong.
- No near-certain farming: all 14 comparators lie in [0.11, 0.80];
  none is >=0.90 or <=0.10 (B19 proposed cap). Rejected candidates
  below include Le Pen winning the presidency (~0.86 model).
- Domains (B20): culture x2, economy x1, money x2, politics x2, science x2, sports x4, technology x1.
  Resolution spread by deadline month: 2027-04 x4, 2027-05 x3, 2027-06 x7
  (all deadlines Apr-Jun 2027).
- Correlation caps, declared at lock time: macro cluster in B20 is
  US GDP + ECB + Bank of Canada = 3/14 (21%, inside the B19 proposed
  25% cluster cap for this tranche). Cumulatively the macro cluster
  is 11/36 (31%), still above the proposed 25% cap because B16 was
  macro-heavy; the remaining >=14 locks needed for gate50 must be
  non-macro to bring the resolved set under the cap (11/50 = 22% if
  all future locks are non-macro and none void). Sports is 4/14 in
  B20 and 7/36 cumulative (19%). Declared pairwise links: Alcaraz
  French Open with the B16 Alcaraz Australian Open lock (same
  athlete/form/injury factor); El Niño persistence with the Dec 26
  warmest-January lock (same climate factor); ECB/BoC/GDP share the
  global energy-shock factor flagged in B16/B18. 36 locked is not
  36 independent bets; gate reporting must say so, with raw N and
  cluster-adjusted effective N (B19 draft).
- Every lock: exact proposition, resolution test, source of truth,
  deadline, tie rule, pre-registered void rule, counter-search,
  comparator derivation, probability rationale, independence roots,
  and evidence passages with URL, retrievedAt, locator and SHA-256.

## Locked predictions

| # | Proposition | p | Comparator | Deadline (UTC) | Domain | Source of truth |
|---|---|---|---|---|---|---|
| 1 | Jean-Luc Mélenchon reaches the second round of the 2027 French presidential election | 0.56 | 0.62 | 2027-04-18T23:59:00Z | politics | French Constitutional Council / Ministry of the Interior official first-round results 2027 |
| 2 | Scottie Scheffler wins the 2027 Masters Tournament at Augusta National | 0.16 | 0.19 | 2027-04-12T04:00:00Z | sports | Augusta National / Masters official final leaderboard 2027 |
| 3 | US Q1 2027 real GDP advance estimate is at least 2.0% annualised | 0.58 | 0.64 | 2027-04-29T14:00:00Z | economy | BEA GDP advance estimate first quarter 2027 |
| 4 | ECB deposit facility rate is at or above 3.00% after the 29 April 2027 decision | 0.56 | 0.62 | 2027-04-29T13:00:00Z | money | ECB monetary policy decision 29 April 2027 |
| 5 | Conservatives win the most English council seats in the 6 May 2027 local elections | 0.52 | 0.58 | 2027-05-13T23:59:00Z | politics | Official English local election results 6 May 2027 (council declarations) |
| 6 | Italy wins the Eurovision Song Contest 2027 grand final | 0.09 | 0.11 | 2027-05-16T04:00:00Z | culture | EBU / Eurovision official grand final results 2027 |
| 7 | Arsenal win the 2026-27 Premier League title | 0.71 | 0.775 | 2027-05-31T23:59:00Z | sports | Premier League official final table 2026-27 |
| 8 | Star Wars: Starfighter grosses at least 100 million US dollars in North America over 28-30 May 2027 | 0.42 | 0.46 | 2027-06-02T23:59:00Z | culture | Box Office Mojo final weekend actuals, Star Wars: Starfighter opening weekend |
| 9 | Bank of Canada overnight rate target is above 2.75% after the 2 June 2027 announcement | 0.47 | 0.54 | 2027-06-02T15:00:00Z | money | Bank of Canada interest rate announcement 2 June 2027 |
| 10 | Carlos Alcaraz wins the 2027 French Open men's singles title | 0.47 | 0.55 | 2027-06-07T04:00:00Z | sports | Roland Garros official men's singles result 2027 |
| 11 | Apple first unveils smart glasses during the WWDC 2027 keynote | 0.6 | 0.68 | 2027-06-30T23:59:00Z | technology | Apple WWDC 2027 keynote / Apple Newsroom official announcement |
| 12 | El Niño conditions persist through the March-May 2027 season | 0.72 | 0.8 | 2027-06-20T23:59:00Z | science | NOAA Climate Prediction Center ENSO diagnostic discussion June 2027 |
| 13 | San Antonio Spurs win the 2027 NBA championship | 0.22 | 0.26 | 2027-06-22T04:00:00Z | sports | NBA official 2027 Finals result |
| 14 | NASA Artemis III launches on or before 30 June 2027 | 0.31 | 0.4 | 2027-06-30T23:59:00Z | science | NASA Artemis III launch confirmation / mission status |

## Per-lock detail

### pred-20261227-melenchon-france-runoff-2027

- Proposition: Jean-Luc Mélenchon reaches the second round of the 2027 French presidential election
- Probability 0.56 vs comparator 0.62
- Comparator derivation: Citizen of Nowhere model 25 Dec 2026 (49 polls, latest 17 Dec) gives Mélenchon 62% to reach the runoff; comparator 0.62 is that model frequency
- Probability rationale: Second in polls at 17.6-18.0% but Lisnard closing fast and four months of campaign drift remain; shaded below model
- Resolution test: Official first-round results (11 April 2027): Mélenchon is one of the two candidates qualified for the 25 April runoff true; any other pairing, or Mélenchon not standing, false
- Source of truth: French Constitutional Council / Ministry of the Interior official first-round results 2027; deadline 2027-04-18T23:59:00Z (America/Toronto)
- Tie rule: official qualification decides any exact vote tie for second place; qualified counts true, not qualified false
- Void rule: void only if the first round is postponed beyond 2027-04-25 or cancelled (pre-registered)
- Counter-search: Searched Lisnard momentum (15.2%, up 1.7, 2.8 points behind Mélenchon), Le Pen eligibility appeal and model disagreement (58-77% runoff) as counter-evidence
- Independence roots: citizenofnowhere.org, pollingforecast.com
- Record hash: `1ead3593d8b2bdc9f6a942bf98b466b6818ca81184149b320155ed51e343860f` (prev `e3391af01fcc941fcea49cc81d58a61763e31e98f5ff925ac383b7e85fcf4241`)
- Evidence:
  - "| Jean-Luc Mélenchon | <1% | 62% |" — Citizen of Nowhere France forecast, https://rankings.citizenofnowhere.org/elections/forecast/fr, retrievedAt 2026-12-27T09:22:00.000Z, locator: model table: wins / reaches the run-off columns, passageSha256 `1cea2853fb84969acdc96965b4450741cf9431b1038a5ae608d4d72ceaa9dbb8`
  - "David Lisnard, on 15.2%, is 2.8 points behind Jean-Luc Mélenchon in the race for second place." — Polling Forecast France, https://www.pollingforecast.com/fr, retrievedAt 2026-12-27T09:22:00.000Z, locator: Our take, 25 December, passageSha256 `7b4771ba40830dc62d51667103d669c90a6e0840d75ae2b5ce0cf39e085b233a`

### pred-20261227-scheffler-masters-2027

- Proposition: Scottie Scheffler wins the 2027 Masters Tournament at Augusta National
- Probability 0.16 vs comparator 0.19
- Comparator derivation: Kalshi Masters 2027 market priced Scheffler 19% (McIlroy 9%); comparator 0.19 is that market price
- Probability rationale: World No.1 and clear favourite, but margin-free sportsbook boards put him at 15.2% and a 90-player field four months out adds variance
- Resolution test: Official Masters champion after final round 11 April 2027 is Scottie Scheffler true (playoff win counts); any other champion, withdrawal or missed cut false
- Source of truth: Augusta National / Masters official final leaderboard 2027; deadline 2027-04-12T04:00:00Z (America/Toronto)
- Tie rule: no tie possible; playoff winner is champion and decides
- Void rule: void only if the tournament is cancelled before a champion is declared by 2027-04-18 (pre-registered)
- Counter-search: Searched margin-free bookmaker chance 15.2%, defending champion McIlroy at 9-9.9% and four-month injury/form variance as counter-evidence
- Independence roots: kalshi.com, sportsbettinginontario.ca
- Record hash: `9f66980ac408695704178711e30e3b88a5902ef0dded9975d0ff5bb6cc828d60` (prev `1ead3593d8b2bdc9f6a942bf98b466b6818ca81184149b320155ed51e343860f`)
- Evidence:
  - "Scottie Scheffler at 19%, ahead of Rory McIlroy at 9%." — Kalshi Masters 2027 odds, https://kalshi.com/golf/masters, retrievedAt 2026-12-27T09:22:00.000Z, locator: Who is favoured to win the Masters 2027, passageSha256 `25daf6821bd4e81a8336f384b28fd38916f03410b5b126c565062d1004540115`
  - "Once the margin is taken out, Scheffler’s chance works out to 15.2%, McIlroy’s to 9.9% and Rahm’s to 5.0%." — SportsBettingInOntario Masters odds, https://sportsbettinginontario.ca/sports/golf/masters-odds/, retrievedAt 2026-12-27T09:22:00.000Z, locator: opening paragraphs, 30 November 2026 prices, passageSha256 `6f5526d0a56ff02a34bf2c193caaeba092833321157455e67774d2df567e6333`

### pred-20261227-us-q1-gdp-advance-ge20

- Proposition: US Q1 2027 real GDP advance estimate is at least 2.0% annualised
- Probability 0.58 vs comparator 0.64
- Comparator derivation: CBO Dec 2026 Q1 projection 2.2%, Philadelphia Fed SPF path 2.1% in Q1, Kalshi implied median 2.3% in Q1; threshold 0.1-0.3pt below point forecasts gives comparator 0.64
- Probability rationale: Point forecasts cluster just above threshold, but advance prints miss by ~1pt often enough and Q4 momentum was fading; shaded below comparator
- Resolution test: BEA advance estimate 29 April 2027 real GDP annualised growth >=2.0% true; below false; advance vintage only, revisions ignored
- Source of truth: BEA GDP advance estimate first quarter 2027; deadline 2027-04-29T14:00:00Z (America/Toronto)
- Tie rule: exactly 2.0% counts true (at least)
- Void rule: void only if the advance estimate is not published by 2027-05-06 (pre-registered)
- Counter-search: Searched Q4 2026 nowcast slide, Fed tightening path into 2027 and advance-estimate revision size (Q3 revised up 0.9pt) as counter-evidence
- Independence roots: macroodds.com, yxinsights.com
- Record hash: `854cb3b6333e2ebaa093509be031799ca0f3c31816616f52ea0793357244464d` (prev `9f66980ac408695704178711e30e3b88a5902ef0dded9975d0ff5bb6cc828d60`)
- Evidence:
  - "| Philadelphia Fed SPF quarterly path | 2.1% in Q1, 2.2% in Q2 | quarterly, annualised | 16 Nov 2026 |" — MacroOdds GDP growth forecast 2027, https://macroodds.com/blog/gdp-growth-forecast-2027, retrievedAt 2026-12-27T09:22:00.000Z, locator: forecast comparison table, passageSha256 `664fcaffe4cef43876b44d52e6ccf6ae7727f43b2656c556aabff6d49252497f`
  - "The BEA has scheduled the advance estimate of first-quarter 2027 GDP for Thursday 29 April 2027, 29 days after the quarter ends." — YX Insights GDP release dates, https://www.yxinsights.com/p/gdp-release-dates-2027, retrievedAt 2026-12-27T09:22:00.000Z, locator: When is first-quarter 2027 GDP released, passageSha256 `06e34a71ba03eed218d8b90450ab4b4d7fc90311bb1ea9adfb954a080e60f884`

### pred-20261227-ecb-deposit-ge300-apr29

- Proposition: ECB deposit facility rate is at or above 3.00% after the 29 April 2027 decision
- Probability 0.56 vs comparator 0.62
- Comparator derivation: Markets priced about 60% for a March rise to 3.00% with ~23bp of hikes through June; ECB SMA median deposit rate 3.00% in April (P25 2.75); March-or-April comparator 0.62
- Probability rationale: Staff inflation 3.1% for 2027 supports one more hike, but the economist split is near even and February/March data can kill it; below comparator
- Resolution test: ECB monetary policy decision 29 April 2027 sets deposit facility rate >=3.00% true; below 3.00% false (a March rise that persists counts true)
- Source of truth: ECB monetary policy decision 29 April 2027; deadline 2027-04-29T13:00:00Z (America/Toronto)
- Tie rule: exactly 3.00% counts true (at or above)
- Void rule: void only if the 29 April 2027 decision is cancelled and not taken by 2027-05-06 (pre-registered)
- Counter-search: Searched 34 of 73 Reuters economists seeing December as last hike, new-president caution and energy pass-through fading as counter-evidence
- Independence roots: ceo.com.pl, rubefinance.com
- Record hash: `2a72b36cc06928ed808b50d2710cad640b2797ab8ba406ab83d2f5073952e5ae` (prev `854cb3b6333e2ebaa093509be031799ca0f3c31816616f52ea0793357244464d`)
- Evidence:
  - "The median forecast puts the ECB’s deposit rate at 2.75% in February and 3% in March, where it is expected to remain through July 2027." — CEO Magazine Poland citing ECB SMA, https://ceo.com.pl/en/ecb-deposit-rate-forecast-march-2027/, retrievedAt 2026-12-27T09:22:00.000Z, locator: opening paragraphs, passageSha256 `3395358fc69e882d75025fc58aee3a243fb0024f9fbcde8bd46b4e7dba29025b`
  - "roughly 23 basis points of further hikes through June 2027 — markets still lean toward one more quarter point, with forwards pricing a peak near 2.96% by July 2027 and about a 60% chance of a March rise." — RubeFinance ECB decision report, https://rubefinance.com/news/ecb-rate-decision-december-17-2026-deposit-rate-275-lagarde/, retrievedAt 2026-12-27T09:22:00.000Z, locator: market pricing paragraph, passageSha256 `97826039238f0c713907bd7716c3f4ce769cd67556b7a10048b46655a4e0713b`

### pred-20261227-uk-locals-conservatives-most-english-seats

- Proposition: Conservatives win the most English council seats in the 6 May 2027 local elections
- Probability 0.52 vs comparator 0.58
- Comparator derivation: Two ward-level models both put Conservatives first in England (1,697 vs Labour 1,627 PollingForecast; 1,948 vs Lib Dem 1,529 PollCheck) but margins disagree; comparator 0.58 from model agreement discounted for margin spread
- Probability rationale: Seat geography favours Conservatives in seats defended, but they trail badly in national polls and Reform splits their vote; near coin-flip
- Resolution test: Official results for the 215 English councils voting 6 May 2027: Conservative seats won strictly highest among parties true; any other party highest or exact tie false
- Source of truth: Official English local election results 6 May 2027 (council declarations); deadline 2027-05-13T23:59:00Z (America/Toronto)
- Tie rule: exact tie for most seats counts false (strictly highest required)
- Void rule: void only if the 6 May 2027 English local elections are postponed beyond 2027-05-31 or cancelled (pre-registered)
- Counter-search: Searched Labour national poll lead (29.5% vs Conservative 21.8%), Reform UK surge to 1,559 projected seats and five-month polling drift as counter-evidence
- Independence roots: pollingforecast.com, pollcheck.co.uk
- Record hash: `e98ceb402e0f7dbf5181d3cd55f7907d0673640c9f57d0cb9efeab19a7edd7b1` (prev `2a72b36cc06928ed808b50d2710cad640b2797ab8ba406ab83d2f5073952e5ae`)
- Evidence:
  - "The Conservatives would win the most council seats: 1,697 of 7,556" — Polling Forecast local elections 2027, https://www.pollingforecast.com/uk/locals, retrievedAt 2026-12-27T09:22:00.000Z, locator: headline projection, passageSha256 `b076efd35512bdaed8691aefa32e000bbde654b18715dfeeb175cf1fec4c9764`
  - "| Conservative | 1,948 | -112 | -239 | 1,331 to 2,449 |" — PollCheck local elections 2027, https://www.pollcheck.co.uk/locals-2027/, retrievedAt 2026-12-27T09:22:00.000Z, locator: England projected seats table, passageSha256 `abb68ec38dd1382a8f0732aa85089fc27943eec974c2b593359300ab0a73e4dd`

### pred-20261227-italy-eurovision-2027

- Proposition: Italy wins the Eurovision Song Contest 2027 grand final
- Probability 0.09 vs comparator 0.11
- Comparator derivation: Polymarket Eurovision Winner 2027 priced Italy 11% on 27 Dec 2026 (Israel 10%); comparator 0.11 is that market price
- Probability rationale: Favourite before songs are chosen is mostly base-rate reputation; thin market and unselected entries argue below price
- Resolution test: EBU official grand final result 15 May 2027 ranks Italy first true; any other winner, non-qualification or withdrawal false
- Source of truth: EBU / Eurovision official grand final results 2027; deadline 2027-05-16T04:00:00Z (America/Toronto)
- Tie rule: official EBU tiebreak decides any points tie; ranked first counts true
- Void rule: void only if the grand final is cancelled and no winner declared by 2027-05-31 (pre-registered)
- Counter-search: Searched thin trading ($28k), most songs unselected, Israel at 10% and Sweden/Canada at 7% as counter-evidence
- Independence roots: predictiontape.com, polymarket.com
- Record hash: `5f0ebed1bb02a7b97a268841419b80961ffb0435ccff706806a864df7a5160d8` (prev `e98ceb402e0f7dbf5181d3cd55f7907d0673640c9f57d0cb9efeab19a7edd7b1`)
- Evidence:
  - "Eurovision 2027 is set for Burgas, Bulgaria, with the final on Saturday, May 15, 2027, after Bulgaria’s Dara won in 2026 with “Bangaranga”." — PredictionTape Eurovision 2027 odds, https://predictiontape.com/markets/culture/eurovision/, retrievedAt 2026-12-27T09:22:00.000Z, locator: opening paragraph, passageSha256 `015cb5c143b0b4176c9b56124da6e070df2a6567a80aaf20c60f46b6e3110c47`
  - "Italy 11%, Israel 10%, Sweden 6%, Canada 6%, $27,720 Vol." — Polymarket Eurovision Winner 2027, https://polymarket.com/event/eurovision-winner-2027, retrievedAt 2026-12-27T09:22:00.000Z, locator: market header, passageSha256 `e0da8727854acc06d8f6163cfcd488d4ff139a7be806ea010fb32eb8bb041b7e`

### pred-20261227-arsenal-premier-league-2027

- Proposition: Arsenal win the 2026-27 Premier League title
- Probability 0.71 vs comparator 0.775
- Comparator derivation: Polymarket priced Arsenal 77.5% on 27 Dec 2026 and Opta supercomputer 77.4% on 21 Dec; comparator 0.775 is the market price, corroborated by model
- Probability rationale: Six clear after 16 matches with best defence, but more than half the season remains and one injury run erases the gap; below market
- Resolution test: Official final Premier League table after 30 May 2027: Arsenal champions true; any other champion false
- Source of truth: Premier League official final table 2026-27; deadline 2027-05-31T23:59:00Z (America/Toronto)
- Tie rule: official table tiebreakers decide any points tie; champions counts true
- Void rule: void only if the season is abandoned before a champion is declared (pre-registered)
- Counter-search: Searched 22 matches remaining, six-point lead fragility, Manchester City/Liverpool/Brighton chasing pack and injury variance as counter-evidence
- Independence roots: cryptoslate.com, europeangaming.eu
- Record hash: `a65e63cb17f84a1279703cc5d98c7d7842ebda73dc8ae487854c9c17448a41dd` (prev `5f0ebed1bb02a7b97a268841419b80961ffb0435ccff706806a864df7a5160d8`)
- Evidence:
  - "Arsenal leads at 77.5% reported probability on Polymarket." — CryptoSlate EPL 2027 Champion, https://cryptoslate.com/predictions/market/epl-2027-champion-2027/, retrievedAt 2026-12-27T09:22:00.000Z, locator: Odds Summary, passageSha256 `b3dfed255a5da88ae82e8ed76a87a6bc1efc9a30940a86e35fda636b40e9950b`
  - "Opta’s supercomputer gives Arsenal a 77.4% chance of the title, close to the 80% implied by their best price of 1/4." — European Gaming Premier League predictions, https://europeangaming.eu/portal/premier-league-predictions/, retrievedAt 2026-12-27T09:22:00.000Z, locator: opening summary, 21 December, passageSha256 `fefb8483d70b74e8dcbf55bf269bed8f063066d2b6d3897ec3e3326ad28f5940`

### pred-20261227-starfighter-opening-ge100m

- Proposition: Star Wars: Starfighter grosses at least 100 million US dollars in North America over 28-30 May 2027
- Probability 0.42 vs comparator 0.46
- Comparator derivation: LLM-ensemble average opening forecast $98.5M for Fri-Sun and independent forecast $100-125M for four days (implies roughly $85-105M three-day); threshold at forecast centre gives comparator 0.46
- Probability rationale: Record teaser interest and Memorial Day dating help, but recent Star Wars opens cluster near $98-103M over four days, not three; below comparator
- Resolution test: Box Office Mojo final actuals Friday-Sunday 28-30 May 2027 North America gross including Thursday previews >=$100M true; below false; if Mojo actuals absent by 2 June, The Numbers final weekend figure decides
- Source of truth: Box Office Mojo final weekend actuals, Star Wars: Starfighter opening weekend; deadline 2027-06-02T23:59:00Z (America/Toronto)
- Tie rule: exactly 100 million counts true (at least)
- Void rule: void only if the film does not open in wide North American release on 28 May 2027 (pre-registered)
- Counter-search: Searched franchise fatigue after Solo/Mandalorian soft opens, Zelda/Dragon/Spider-Verse competition and no tracking five months out as counter-evidence
- Independence roots: llmodds.com, next72h.com
- Record hash: `98ca77e92bfdcb2465beb0ed66d0c1dad2354a0c1f93cdb6eca9620c190f98a3` (prev `a65e63cb17f84a1279703cc5d98c7d7842ebda73dc8ae487854c9c17448a41dd`)
- Evidence:
  - "Record teaser interest and star power lift Starfighter above recent soft Star Wars opens, but franchise fatigue caps the Memorial Day weekend near about USD 105 million." — LLM Odds Starfighter opening weekend, https://llmodds.com/market/star-wars-starfighter-opening-weekend-gross-2027, retrievedAt 2026-12-27T09:22:00.000Z, locator: forecast summary, passageSha256 `15115896b9d628c97a0093fc88cd612edee561c339867ec89079af6e1e72546d`
  - "We expect a $100-125 million four-day opening in North America, about $580 million worldwide, and a 70% chance of passing $500 million." — Next72h Starfighter box office forecast, https://next72h.com/en/analysis/sw-starfighter-bo-star-wars-starfighter-box-office-forecast/, retrievedAt 2026-12-27T09:22:00.000Z, locator: opening forecast, 1 December 2026, passageSha256 `68b7c4fc521a6732352de6512ed2b7e4cd4d41f9c55c526a2f0996e5b7b6f14e`

### pred-20261227-boc-rate-above275-jun2

- Proposition: Bank of Canada overnight rate target is above 2.75% after the 2 June 2027 announcement
- Probability 0.47 vs comparator 0.54
- Comparator derivation: Reuters poll: 15 of 28 economists forecast at least one hike in H1 2027 (53.6%) and money markets saw one increase in June; comparator 0.54 is that consensus share
- Probability rationale: Inflation near 3% through 2027 supports a hike, but December hike was framed as leaving policy well positioned and pass-through may undershoot; below consensus
- Resolution test: BoC announcement 2 June 2027 sets overnight target above 2.75% true; at or below 2.75% false (an earlier 2027 hike that persists counts true)
- Source of truth: Bank of Canada interest rate announcement 2 June 2027; deadline 2027-06-02T15:00:00Z (America/Toronto)
- Tie rule: exactly 2.75% counts false (above required)
- Void rule: void only if the 2 June 2027 announcement is cancelled and not made by 2027-06-09 (pre-registered)
- Counter-search: Searched CIBC sidelines view, higher bar language after December hike and governor transition on 2 June as counter-evidence
- Independence roots: wtbx.com, cdhowe.org
- Record hash: `6ca53a46fbfcf06549b056c96308fe1e04079976ca2cd9c395a9df4ae3468a68` (prev `98ca77e92bfdcb2465beb0ed66d0c1dad2354a0c1f93cdb6eca9620c190f98a3`)
- Evidence:
  - "Money markets trimmed their bets for 2027 rate hikes after the announcement, with traders now seeing just one increase in June, instead of hikes in April and October." — Reuters via WTBX, Bank of Canada December decision, https://wtbx.com/2026/12/09/bank-of-canada-hikes-rates-says-it-is-well-placed-to-manage-risks/, retrievedAt 2026-12-27T09:22:00.000Z, locator: market reaction paragraph, passageSha256 `868f2802eb1f5239fd3a1a9301c7a21f09ac10d86e3adbb4ed28b3731dedf89c`
  - "Fifteen of 28 economists in a Reuters poll forecast last week at least one hike in the first six months of 2027." — Reuters via WTBX, Bank of Canada December decision, https://wtbx.com/2026/12/09/bank-of-canada-hikes-rates-says-it-is-well-placed-to-manage-risks/, retrievedAt 2026-12-27T09:22:00.000Z, locator: economist poll paragraph, passageSha256 `0107f744808bb0c95cacafcc1c787ca121f20a63e6e079e0ed7111d0c7ae68c7`

### pred-20261227-alcaraz-french-open-2027

- Proposition: Carlos Alcaraz wins the 2027 French Open men's singles title
- Probability 0.47 vs comparator 0.55
- Comparator derivation: Kalshi-linked market priced Alcaraz 55% on 26 Dec 2026 (Sinner 24%); comparator 0.55 is that market price, above margin-free bookmaker 47.3%
- Probability rationale: Two-time champion and favourite, but independent Elo modelling is far lower and Sinner fitness is the swing factor; well below market
- Resolution test: Official Roland Garros men's singles champion 6 June 2027 is Carlos Alcaraz true (walkover in final counts); any other champion, withdrawal or loss false
- Source of truth: Roland Garros official men's singles result 2027; deadline 2027-06-07T04:00:00Z (America/Toronto)
- Tie rule: no tie possible in knockout final; champion identity decides
- Void rule: void only if the tournament is cancelled before a champion is declared (pre-registered)
- Counter-search: Searched Elo model at 24.7-37.7% for Alcaraz, Sinner clay Elo lead and knee recovery, defending champion Zverev as counter-evidence
- Independence roots: predxy.com, myknowledgetips.com
- Record hash: `eb469d343d96b71957fda57ecad64b57c2cfc5a4aa23401a08b05ccc1baa7cf7` (prev `6ca53a46fbfcf06549b056c96308fe1e04079976ca2cd9c395a9df4ae3468a68`)
- Evidence:
  - "The market puts Ben Shelton at 2%. That is unchanged over 24 hours. Prices at the 2 venues range from 1% to 2%. Carlos Alcaraz leads this field of 30 at 55%." — PredXY French Open men's singles winner, https://predxy.com/q/french-open-men-s-singles-winner-french-open-men-s-singles-ben-shelton-wins, retrievedAt 2026-12-27T09:22:00.000Z, locator: market summary, 26 December 2026, passageSha256 `ff4f3ba035dbef1c438a2030420d9badffaba817a6b52cea3f903f91ae620d28`
  - "| Carlos Alcaraz | 8/11 | 57.9% | 47.3% | 24.7% | 41.0% | 37.7% | Short |" — MyKnowledgeTips French Open 2027 odds, https://myknowledgetips.com/tennis/french-open-2027-odds-predictions/, retrievedAt 2026-12-27T09:22:00.000Z, locator: men's singles winner table, 21 December 2026, passageSha256 `7f26a199aff00be708982a288317860dbf1296d4bc04d028db9a8bd81696d46b`

### pred-20261227-apple-glasses-wwdc-2027

- Proposition: Apple first unveils smart glasses during the WWDC 2027 keynote
- Probability 0.6 vs comparator 0.68
- Comparator derivation: WahooPredict market on WWDC 2027 keynote unveiling priced No at 32.0%, implying Yes 68%; comparator 0.68 is that market price
- Probability rationale: Gurman repeated June unveiling in December roadmap and hardware reportedly finished, but Siri readiness is the stated holdup; below market
- Resolution test: Apple WWDC 2027 keynote (expected June 2027) officially unveils Apple smart glasses during the keynote true; announcement before the keynote, no unveiling, or unveiling only after June 2027 false
- Source of truth: Apple WWDC 2027 keynote / Apple Newsroom official announcement; deadline 2027-06-30T23:59:00Z (America/Toronto)
- Tie rule: no tie possible; keynote unveiling identity and timing decide
- Void rule: void only if no WWDC 2027 keynote is held by 2027-06-30 (pre-registered)
- Counter-search: Searched software/Siri delays, medium-confidence rating, repeated date slips since 2025 and Apple confirming nothing as counter-evidence
- Independence roots: wahoopredict.com, ibuyready.com
- Record hash: `08f891aca9eb2eedb26eaf72972de0b165887ef194346c4929ae15f4f392fa40` (prev `eb469d343d96b71957fda57ecad64b57c2cfc5a4aa23401a08b05ccc1baa7cf7`)
- Evidence:
  - "This event resolves YES if Apple first officially unveils smart glasses during its WWDC 2027 keynote, held on or before July 31, 2027, 23:59 UTC." — WahooPredict Apple smart glasses WWDC 2027, https://wahoopredict.com/en/events/will-apple-first-unveil-its-smart-glasses-during-the-wwdc-2027-keynote, retrievedAt 2026-12-27T09:22:00.000Z, locator: market header, passageSha256 `b09946cfb3922bb8100a4d02b5a71d8d032c7d7a3f0dcd8113a0a416c8419023`
  - "A 2027 launch is rated high; the June announcement is medium, because Gurman himself says the software is running behind." — iBuyReady Apple smart glasses rumour tracker, https://www.ibuyready.com/rumours/apple-smart-glasses/, retrievedAt 2026-12-27T09:22:00.000Z, locator: Our read section, passageSha256 `5abd96a1d56084fbf4b94a016480ff57e6d0b5b6aedd3b060150264ed79d98dd`

### pred-20261227-elnino-persists-mar-may-2027

- Proposition: El Niño conditions persist through the March-May 2027 season
- Probability 0.72 vs comparator 0.8
- Comparator derivation: WMO Global Producing Centres assigned 80% chance El Niño remains March-May 2027 (90% Feb-Apr); comparator 0.80 is that official model probability
- Probability rationale: Record Pacific heat decays slowly, but NOAA path has neutral by late spring and spring forecasts bust often; below official odds
- Resolution test: NOAA CPC June 2027 ENSO diagnostic: March-May 2027 Oceanic Niño Index at or above +0.5C (El Niño) true; below +0.5C false; CPC seasonal classification decides if ONI vintage differs
- Source of truth: NOAA Climate Prediction Center ENSO diagnostic discussion June 2027; deadline 2027-06-20T23:59:00Z (America/Toronto)
- Tie rule: exactly +0.5C counts true (at or above El Niño threshold)
- Void rule: void only if NOAA CPC publishes no March-May 2027 ENSO assessment by 2027-06-30 (pre-registered)
- Counter-search: Searched NOAA neutral favoured May-July at 72%, spring predictability barrier and expected weakening through spring as counter-evidence
- Independence roots: myworldnews24.com, americanalmanac.com
- Record hash: `95816e6b25b91b559942b37bf394d964895e3774ad27952660b487e21455d694` (prev `08f891aca9eb2eedb26eaf72972de0b165887ef194346c4929ae15f4f392fa40`)
- Evidence:
  - "The WMO’s Global Producing Centres for Seasonal Prediction now assign near-100 percent certainty through March 2027, 90 percent for February to April, and 80 percent for March to May." — MyWorldNews24 WMO El Niño report, https://myworldnews24.com/super-el-nino-peak-may-last-into-2027/, retrievedAt 2026-12-27T09:22:00.000Z, locator: WMO odds section, 3 December briefing, passageSha256 `9e7afbade013223f4f8eaf230684500041048d3aed81973d7144c15895c1c93a`
  - "For May through July, NOAA puts the chance of neutral conditions at 72%." — American Almanac El Niño fading report, https://americanalmanac.com/fading-super-el-nino-may-clear-the-path-for-a-busier-2027-atlantic-hurricane-season/, retrievedAt 2026-12-27T09:22:00.000Z, locator: NOAA December outlook paragraph, passageSha256 `d80e4eabdd9225d6c2ed419c5849e2efc8bb485987101a133af4342205369561`

### pred-20261227-spurs-nba-champion-2027

- Proposition: San Antonio Spurs win the 2027 NBA championship
- Probability 0.22 vs comparator 0.26
- Comparator derivation: Kalshi 27% and Polymarket 26% on 26 Dec 2026, average 26%; comparator 0.26 is that cross-venue market average
- Probability rationale: Best record and scoring margin, but a favourite at one-in-four in December still faces four best-of-seven rounds; shaded below market
- Resolution test: Official 2027 NBA Finals champion is San Antonio Spurs true; any other champion false
- Source of truth: NBA official 2027 Finals result; deadline 2027-06-22T04:00:00Z (America/Toronto)
- Tie rule: no tie possible; Finals series winner decides
- Void rule: void only if the 2027 NBA Finals are cancelled before a champion is declared (pre-registered)
- Counter-search: Searched Boston at 14-15%, deep Western field, injury variance over two playoff months and defending champion Knicks as counter-evidence
- Independence roots: defirate.com, getoddy.com
- Record hash: `6f064c51aba155fbb840f0ca1d6c509e2210f8981d23ad941461231dba449e68` (prev `95816e6b25b91b559942b37bf394d964895e3774ad27952660b487e21455d694`)
- Evidence:
  - "Kalshi has San Antonio Spurs at 27% and Polymarket at 26%." — DeFi Rate NBA championship odds, https://defirate.com/odds/nba-championship/, retrievedAt 2026-12-27T09:22:00.000Z, locator: opening summary, feed updated 26 December 2026, passageSha256 `d81d9f2066adbeca59a687083557842e1e2729eabf2353136efca8e42394a952`
  - "San Antonio Spurs are the favorite, best price +252 at Kalshi." — GetOddy NBA championship odds, https://getoddy.com/futures/nba-championship-odds, retrievedAt 2026-12-27T09:22:00.000Z, locator: opening summary, 27 December 2026, passageSha256 `416a98ac38837cfd4630c1daa7274211ce582154ea498b0cfcd563cb5eed404d`

### pred-20261227-artemis-iii-launch-by-jun30-2027

- Proposition: NASA Artemis III launches on or before 30 June 2027
- Probability 0.31 vs comparator 0.4
- Comparator derivation: Official schedule anchor: Artemis III targeted no earlier than June / summer 2027; comparator 0.40 discounts that official target for the reported 90-day slip and unflown landers, not a 0.50 default
- Probability rationale: Hardware stacking is real, but three launches must align and both landers are unproven; launch by 30 June is the optimistic edge of summer
- Resolution test: NASA confirms Artemis III liftoff on or before 2027-06-30 true; no liftoff by that date, including postponement or cancellation, false
- Source of truth: NASA Artemis III launch confirmation / mission status; deadline 2027-06-30T23:59:00Z (America/Toronto)
- Tie rule: liftoff on 30 June 2027 counts true (on or before)
- Void rule: void only if NASA renames or re-scopes the mission before 2027-06-30 so Artemis III identity is ambiguous (pre-registered)
- Counter-search: Searched 90-days-behind internal memo, neither lander flown by December 2026, New Glenn explosion and summer best-case language as counter-evidence
- Independence roots: skyatnightmagazine.com, fairufy.com
- Record hash: `1d55806610ebb678d7768d9db8eba32cef2e5d7c942e3c20b51c276f366ed41b` (prev `6f064c51aba155fbb840f0ca1d6c509e2210f8981d23ad941461231dba449e68`)
- Evidence:
  - "NASA’s Artemis III mission, which is currently scheduled for launch no earlier than June." — Sky at Night Magazine Artemis III update, https://www.skyatnightmagazine.com/news/artemis-iii-december-2026-update, retrievedAt 2026-12-27T09:22:00.000Z, locator: opening paragraph, December 2026, passageSha256 `6e013ac9beb22667bebaf5f52e54fa8772e09d0e0255abddde33d5f7d4bcd284`
  - "in an internal memo dated 20 September 2026, NASA Administrator Jared Isaacman wrote that the mission was about 90 days behind schedule, mainly because of the lander supply chain, with summer 2027 as the best-case scenario." — Fairufy Artemis missions review, https://en.fairufy.com/2026/12/artemis-moon-missions.html, retrievedAt 2026-12-27T09:22:00.000Z, locator: status as of December 2026 section, passageSha256 `9e54dd646c1a6bc44866c8759c54328cfaac5f58cb1e7a022e021e7d414887fc`

## Blocked / rejected candidates (not locked)

- **Marine Le Pen wins French presidency (25 Apr runoff)** — models
  82-86% win: high-probability lock with unresolved eligibility
  appeal (4 March hearing); rejected as near-farming, replaced by
  the genuinely uncertain Mélenchon-runoff proposition.
- **NVIDIA Q1 FY28 revenue/guidance (May)** — viable consensus
  (~$147.3B) but repeats the B16 NVIDIA lock's company/AI-capex
  cluster; rejected on correlation cap, not quality.
- **Fed June 2027 decision** — comparators conflict irreconcilably
  (futures-implied 60% hike vs Polymarket 64% no change, different
  meeting-date conventions); no honest single comparator, blocked.
- **Cannes Palme d'Or / Tony Best Musical (May-Jun)** — no market or
  model comparator found (Tony figure was LLM-ensemble only);
  blocked on comparator quality.
- **Champions League / Stanley Cup / IPL winners (May-Jun)** —
  viable market comparators (Barcelona 22.5%, Carolina ~18%,
  RCB ~18%) but dropped to cap sports at 4/14; ready candidates
  for the next tranche if domain balance allows.
- **Artemis comparator note** — schedule-anchored, the weakest
  comparator in this tranche; flagged here so gate reporting can
  sensitivity-test excluding it.

## Schedule toward gate50

- Apr 2027 deadlines: 4 (Masters, France first round, ECB, US GDP).
- May 2027 deadlines: 3 (UK locals, Eurovision, Premier League).
- Jun 2027 deadlines: 7 (Starfighter opening actuals, BoC, French Open, El Niño assessment,
  NBA Finals, Apple WWDC, Artemis III).
- Cumulative eligible locked by end-Jun 2027 if all resolve on
  schedule: 36. Gate50 still requires >=14 further locks resolving
  after June (non-macro, per cap above) plus void buffer; earliest
  possible gate50 is therefore late 2027 at best, and only if
  resolutions beat comparators. B19 criteria remain DRAFT and
  owner-approval-gated; this tranche does not approve them.

## What this does and does not prove

Locking 14 more predictions proves only that the pipeline can
pre-register diversified, comparator-anchored propositions with
provenance at Apr-Jun horizons. It does not prove calibration,
edge over markets, or intelligence, and it does not move the
3.8/5 rating. Resolved N remains 0 until executed checks run
under the B18 procedure.
