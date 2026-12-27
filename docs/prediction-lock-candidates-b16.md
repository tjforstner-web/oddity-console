# Prediction Lock Candidates B16 — acceleration to gate20, honest only

Status: **13 additional predictions locked** 2026-12-27T09:03:54.822Z via
`prediction-ledger.js` validation (`validateDraft` + `lockPrediction`),
hash-chained from the head of `prediction-ledger-2026-12-26.json`
(prev head `f8b44e4e748b1c7be18aeddaa76906017e78419f16acebc823727d2ac67f9695`, new head
`e3391af01fcc941fcea49cc81d58a61763e31e98f5ff925ac383b7e85fcf4241`). Combined 5+13 ledger
`verifyLedger` ok, 18 records, no errors/warnings. With the 4 prior
eligible predictions recorded elsewhere: **22 eligible locked,
resolved N=0**. That clears the >=20 *locked* count needed for gate20
to be reachable on Jan–Mar 2027 resolutions alone (buffer of 2 for
voids), but gate20 itself still requires >=20 *resolved* beating the
locked comparator — nothing here scores, resolves, publishes or
deploys. Rating remains **3.8/5**. Cohort counts only (45/60) were
not inspected for content. Record JSON stays in workspace
(`~/workspace/oddity-intelligence/prediction-ledger-b16-2026-12-27.json`),
not committed; this doc is the committed audit trail.

## Method / anti-farming rules applied

- Comparator is the strongest citable benchmark found (market price,
  model frequency, consensus/bank forecast, official nowcasts), never
  a default 0.50 and never the weakest base rate. Where our
  probability is *below* the comparator (UK CPI, BoJ, GDP, Alcaraz,
  RBA) that is deliberate: the edge claim is the direction of the
  disagreement, and Brier vs comparator punishes us if wrong.
- No near-certain farming: candidates priced >0.90 (Bukele win,
  Aigner election, Nuevas Ideas most seats) were rejected as locks
  even though they would inflate N (see Blocked/rejected).
- Every lock: exact proposition, resolution test, source of truth,
  deadline, tie rule, pre-registered void rule, counter-search,
  comparator derivation, probability rationale, and evidence passages
  with URL, retrievedAt, locator and SHA-256 of passage (in the
  workspace ledger record; passages/URLs reproduced below).
- Domains: money x5, politics x2, culture x2, sports x2, economy x1,
  technology x1. Resolution spread: 6 Jan – 15 Mar 2027.
- Correlation caveat: UK CPI (20 Jan) and BoE (4 Feb) are linked;
  euro inflation and BoJ/BoE/RBA share a global energy-shock factor.
  22 locked is not 22 independent bets; gate reporting must say so.

## Locked predictions

| # | Proposition | p | Comparator | Deadline (UTC) | Source of truth |
|---|---|---|---|---|---|
| 1 | Euro area December 2026 annual inflation flash estimate is at or below 3.6% | 0.44 | 0.42 | 2027-01-06T12:00:00Z | Eurostat euro area annual inflation flash estimate December 2026 |
| 2 | No candidate is declared Nigeria president-elect from the 16 January 2027 first ballot | 0.54 | 0.46 | 2027-01-30T23:59:00Z | INEC official declaration for 16 January 2027 presidential election |
| 3 | UK December 2026 CPI 12-month rate is at or below 3.5% in first release | 0.64 | 0.72 | 2027-01-20T08:00:00Z | ONS Consumer price inflation UK December 2026 bulletin |
| 4 | Bank of Japan holds policy rate at around 1.5% on 22 January 2027 | 0.74 | 0.8 | 2027-01-22T06:00:00Z | Bank of Japan statement on monetary policy 22 January 2027 |
| 5 | US Q4 2026 real GDP advance estimate is at least 1.5% annualised | 0.55 | 0.62 | 2027-01-28T14:00:00Z | BEA GDP advance estimate fourth quarter 2026 |
| 6 | Carlos Alcaraz wins the 2027 Australian Open men's singles title | 0.55 | 0.6 | 2027-01-31T12:00:00Z | Australian Open official men's singles result 2027 |
| 7 | Bank of England raises Bank Rate above 4% on 4 February 2027 | 0.66 | 0.6 | 2027-02-04T13:00:00Z | Bank of England MPC summary 4 February 2027 |
| 8 | ROSALÍA LUX wins Album of the Year at the 69th Grammy Awards on 7 February 2027 | 0.54 | 0.48 | 2027-02-08T05:00:00Z | Recording Academy 69th Grammy Awards official winners list |
| 9 | Reserve Bank of Australia holds cash rate target at 4.85% on 9 February 2027 | 0.72 | 0.78 | 2027-02-09T04:30:00Z | Reserve Bank of Australia monetary policy decision 9 February 2027 |
| 10 | NVIDIA Q4 FY27 reported revenue exceeds 130.4 billion US dollars | 0.66 | 0.48 | 2027-03-15T23:59:00Z | NVIDIA Q4 FY27 earnings release filed with SEC |
| 11 | Estonian Centre Party wins the most votes in the 7 March 2027 Riigikogu election | 0.7 | 0.66 | 2027-03-14T23:59:00Z | Estonia National Electoral Committee official 2027 Riigikogu results |
| 12 | France wins the 2027 Six Nations Championship | 0.44 | 0.4 | 2027-03-13T23:00:00Z | Six Nations official final championship table 2027 |
| 13 | The Odyssey wins Best Picture at the 99th Academy Awards on 14 March 2027 | 0.6 | 0.54 | 2027-03-15T04:00:00Z | Academy of Motion Picture Arts and Sciences official 99th Oscars winners |

## Per-lock detail

### pred-20261227-euro-dec-inflation-le36

- Proposition: Euro area December 2026 annual inflation flash estimate is at or below 3.6%
- Probability 0.44 vs comparator 0.42
- Comparator derivation: Reuters poll Q4 2026 average 3.8% with Oct 4.0 and Nov 3.7 implies Dec near 3.7; threshold 0.1 below implied point gives comparator 0.42, not a 0.50 default
- Probability rationale: Nov fell 0.3 to 3.7, core eased to 2.4, France/Spain/Germany national rates fell; December m/m at or below +0.1% suffices, partly offset by adverse energy base effect
- Resolution test: Eurostat 6 Jan 2027 flash estimate headline annual rate <=3.6% true; above 3.6% false; flash vintage only, later revision ignored
- Source of truth: Eurostat euro area annual inflation flash estimate December 2026; deadline 2027-01-06T12:00:00Z (America/Toronto)
- Tie rule: exactly 3.6% counts true (at or below)
- Void rule: void only if flash estimate is not published by 2027-01-13 (pre-registered)
- Counter-search: Searched energy base effect (Dec 2025 energy -0.8% m/m), ECB staff peak 3.9% in Q1 2027 and Reuters Q4 average 3.8% as counter-evidence
- Independence roots: admiralmarkets.com, ec.europa.eu
- Record hash: `6285a97d58159f0e1dda5498330bb6aae7eeb88389788b3db19bb551a1a0bfd2` (prev `f8b44e4e748b1c7be18aeddaa76906017e78419f16acebc823727d2ac67f9695`)
- Evidence:
  - "Eurostat publishes its first estimate of eurozone inflation for December 2026 on Wednesday 6 January 2027 at 11:00 CET. The starting point is 3.7% for November, down from 4.0% in October" — Admirals citing Eurostat, https://admiralmarkets.com/analytics/traders-blog/eurozone-inflation-december-2026-flash-preview, retrievedAt 2026-12-27T09:03:00.000Z, locator: opening paragraph, passageSha256 `eac39c3b1bbf7344b7a9771fd7e6e3e77ca8b8aff424025483a1c8eba35e1748`
  - "Energy prices fell 0.8% on the month in December 2025. That leaves a low base for the annual comparison." — Admirals citing Eurostat, https://admiralmarkets.com/analytics/traders-blog/eurozone-inflation-december-2026-flash-preview, retrievedAt 2026-12-27T09:03:00.000Z, locator: Energy base effect section, passageSha256 `b318977fa661af9e7f7c04a07dd130eec93009d0f29549fa6b1623f31e056223`

### pred-20261227-nigeria-no-first-round-winner

- Proposition: No candidate is declared Nigeria president-elect from the 16 January 2027 first ballot
- Probability 0.54 vs comparator 0.46
- Comparator derivation: NimdieX 20,000-simulation forecast 22 Dec 2026: second round in 46% of simulations; comparator 0.46 is that model frequency
- Probability rationale: Central forecast has no candidate meeting 25-of-37 spread test (Obi 19, Tinubu 23, Atiku 21) and three-way split near 34/32/31; raised above model for its stated favourite overconfidence, capped by poll disagreement and Atiku legal uncertainty
- Resolution test: INEC declaration by 2027-01-30: a president-elect declared on first-ballot votes (most votes plus 25% spread test) resolves false; a declared second round, inconclusive first ballot, or no first-ballot winner declaration resolves true; a later runoff winner does not change this
- Source of truth: INEC official declaration for 16 January 2027 presidential election; deadline 2027-01-30T23:59:00Z (America/Toronto)
- Tie rule: no tie rule applies; first-ballot declaration test above is deterministic
- Void rule: void only if the 16 January 2027 election is postponed beyond 2027-01-30 or cancelled (pre-registered)
- Counter-search: Searched 774 Elections poll (Tinubu 40.3% modelled, spread in 28 of 37 units) and incumbency advantage as counter-evidence; SBM unweighted sample disagrees on leader
- Independence roots: nimdiex.com
- Record hash: `a942aa75f389936f6655dbcda91216c8b962ade4deaca216cc37c3a3d2d9e283` (prev `6285a97d58159f0e1dda5498330bb6aae7eeb88389788b3db19bb551a1a0bfd2`)
- Evidence:
  - "None reaches the applied threshold of 25, so the central forecast calls for a second round even though Obi leads nationally. Across simulated elections, a second round occurs in 46%." — NimdieX election forecast, https://www.nimdiex.com/reports/nigeria-2027-presidential-election-forecast-december-2026-5/pdf/, retrievedAt 2026-12-27T09:03:00.000Z, locator: first-round test section, passageSha256 `08e093db1fa810872f67e4f58fab6d822c4c0a679196a3cc8e86931fbefe6110`
  - "Nigeria’s first-round rule requires the candidate with the most votes also to receive at least a quarter of the vote in two-thirds of the states and the Federal Capital Territory." — NimdieX election forecast, https://www.nimdiex.com/reports/nigeria-2027-presidential-election-forecast-december-2026-5/pdf/, retrievedAt 2026-12-27T09:03:00.000Z, locator: first-round test section, passageSha256 `8c0eb9f114f731c94738b700ba2c3fab3e867054ddf760309da79f31ae6d783a`

### pred-20261227-uk-dec-cpi-le35

- Proposition: UK December 2026 CPI 12-month rate is at or below 3.5% in first release
- Probability 0.64 vs comparator 0.72
- Comparator derivation: ING 16 Dec 2026 point forecast around 3.2% for December; a point 0.3 below threshold with typical 0.2-0.3 forecast error gives comparator 0.72 for at-or-below 3.5
- Probability rationale: December 2025 monthly rise +0.4% drops out, petrol falling into December, November undershot consensus; held below comparator for sticky services at 3.7% and air-fare volatility
- Resolution test: ONS 20 Jan 2027 bulletin CPI 12-month rate for December 2026 <=3.5% true; above false; first-release vintage only
- Source of truth: ONS Consumer price inflation UK December 2026 bulletin; deadline 2027-01-20T08:00:00Z (America/Toronto)
- Tie rule: exactly 3.5% counts true (at or below)
- Void rule: void only if bulletin is not published by 2027-01-27 (pre-registered)
- Counter-search: Searched services inflation sticky at 3.7%, food rising to 1.5%, air-fare seasonal swing and BoE peak near 4% as counter-evidence
- Independence roots: ons.gov.uk, admiralmarkets.com
- Record hash: `5469bc8a54f9febf46267af46fde570688f25eba5323c1ed8244d2c03204597e` (prev `a942aa75f389936f6655dbcda91216c8b962ade4deaca216cc37c3a3d2d9e283`)
- Evidence:
  - "The Consumer Prices Index (CPI) rose by 3.6% in the 12 months to November 2026, unchanged from the previous month." — ONS, https://www.ons.gov.uk/economy/inflationandpriceindices/bulletins/consumerpriceinflation/november2026/pdf, retrievedAt 2026-12-27T09:03:00.000Z, locator: Main points, passageSha256 `db5f36bba83e6e073c00f7835b98a70432b7ad085d91af6401ca7d5a2ef6b0a0`
  - "ING on 16 December 2026 expected a dip to around 3.2%, followed by a rise to around 4% in January." — Admirals citing ING, https://admiralmarkets.com/analytics/traders-blog/uk-inflation-20-january-2027, retrievedAt 2026-12-27T09:03:00.000Z, locator: opening paragraphs, passageSha256 `90a143f3bd9ca3a5ef65086e39e3726281cba5fba8654db30d18febbfca071a5`

### pred-20261227-boj-hold-jan22

- Proposition: Bank of Japan holds policy rate at around 1.5% on 22 January 2027
- Probability 0.74 vs comparator 0.8
- Comparator derivation: Named-bank consensus collected to 25 Dec 2026 (Goldman, Daiwa, ING, Deutsche) expects January hold and March 1.75%, market priced about 60% for March; January-hold comparator 0.80
- Probability rationale: Just hiked 18 Dec, two dissenters wanted more time, rise/hold alternation since June, weak consumption and Q3 GDP shrink; below comparator because yen and Tokyo inflation could force consecutive move
- Resolution test: BoJ 22 Jan 2027 statement guideline remains around 1.5% true; any raise or cut false
- Source of truth: Bank of Japan statement on monetary policy 22 January 2027; deadline 2027-01-22T06:00:00Z (America/Toronto)
- Tie rule: no tie possible; unchanged guideline true, changed false
- Void rule: void only if meeting is cancelled and not held by 2027-01-29 (pre-registered)
- Counter-search: Searched Tokyo core inflation 3.1%, weak yen near 162, Ueda every-meeting guidance and upside inflation risks as counter-evidence
- Independence roots: admiralmarkets.com, boj.or.jp
- Record hash: `ee78bd77a46a871aef18579ec6272a59a565154a6657489ed9b2322ac035868e` (prev `5469bc8a54f9febf46267af46fde570688f25eba5323c1ed8244d2c03204597e`)
- Evidence:
  - "Most forecasters named in this article expect it to stay there in January and look to March for 1.75%." — Admirals BoJ preview, https://admiralmarkets.com/analytics/traders-blog/boj-rate-decision-january-2027-preview, retrievedAt 2026-12-27T09:03:00.000Z, locator: opening paragraph, passageSha256 `098ca9b9f0a8a031803e22d53b516485b2e5474ce5dec550222748e3522fd558`
  - "Since June 2026 the board has alternated between a rise and a hold. January would be a hold if that rhythm continued." — Admirals BoJ preview, https://admiralmarkets.com/analytics/traders-blog/boj-rate-decision-january-2027-preview, retrievedAt 2026-12-27T09:03:00.000Z, locator: BoJ decisions in 2026, passageSha256 `20a7bb1c1a8ddcfcf193006dd36424448357c45c016c62ced5bd981814a562b4`

### pred-20261227-us-q4-gdp-advance-ge15

- Proposition: US Q4 2026 real GDP advance estimate is at least 1.5% annualised
- Probability 0.55 vs comparator 0.62
- Comparator derivation: Two Fed nowcasts: Atlanta GDPNow 0.8% (23 Dec) and St. Louis index 3.3% (18 Dec), mean 2.05%; threshold 0.55 below mean with nowcast dispersion gives comparator 0.62
- Probability rationale: GDPNow is historically far more accurate (0.6pt average miss vs 1.8 for St. Louis) so weight shifts toward 0.8, but December data still incomplete and Q3 grew strongly; net 0.55
- Resolution test: BEA advance estimate 28 Jan 2027 real GDP annualised growth >=1.5% true; below false; advance vintage only, revisions ignored
- Source of truth: BEA GDP advance estimate fourth quarter 2026; deadline 2027-01-28T14:00:00Z (America/Toronto)
- Tie rule: exactly 1.5% counts true (at least)
- Void rule: void only if advance estimate is not published by 2027-02-04 (pre-registered)
- Counter-search: Searched GDPNow slide 3.1% to 0.8% during December, weaker consumer spending and inventories, and payrolls -6,000 in November as counter-evidence
- Independence roots: economyfacts.us, atlantafed.org
- Record hash: `6a52bb981b80ec92e108d4d3ed5a385aff37ffe5fb19bae9b527b1aec39680ac` (prev `ee78bd77a46a871aef18579ec6272a59a565154a6657489ed9b2322ac035868e`)
- Evidence:
  - "The Atlanta Fed's GDPNow model estimates that real GDP is growing at a 0.8% annual rate in Q4 2026, as of December 23, 2026, down from 1.5% on December 17. The St. Louis Fed's Economic News Index puts growth at 3.3% (December 18). The Bureau of Economic Analysis publishes its advance estimate for Q4 2026 on Thursday, January 28, 2027." — Economy Facts citing Atlanta/St. Louis Fed, https://economyfacts.us/nowcast/gdp, retrievedAt 2026-12-27T09:03:00.000Z, locator: opening paragraph, passageSha256 `dac3328ff70ddfaa5ca9d7a0d2f2a3870ef68dcde5c14124fef1f6fe977dd543`
  - "Over the last 20 quarters (Q4 2021 to Q3 2026), GDPNow's last estimate before the release differed from the BEA's advance estimate by 0.6 percentage points on average, and came within one point 16 times out of 19. The St. Louis Fed's index missed by 1.8 points on average over the same quarters." — Economy Facts, https://economyfacts.us/nowcast/gdp, retrievedAt 2026-12-27T09:03:00.000Z, locator: How close GDPNow came, passageSha256 `a3770e8144e0af1a248564cc1d535084bb93c7d6462de66730128c9a7d6cee32`

### pred-20261227-alcaraz-australian-open-2027

- Proposition: Carlos Alcaraz wins the 2027 Australian Open men's singles title
- Probability 0.55 vs comparator 0.6
- Comparator derivation: Kalshi prediction market 2 Dec 2026 priced Alcaraz 60% after Sinner withdrawal; comparator 0.60 is that market price
- Probability rationale: Defending champion, ATP Finals winner, Sinner out; shaded below market for pre-draw pricing, injury/withdrawal risk over seven rounds and Zverev form
- Resolution test: Official Australian Open men's singles champion on 31 Jan 2027 is Carlos Alcaraz true (walkover in final counts); any other champion, withdrawal or loss false
- Source of truth: Australian Open official men's singles result 2027; deadline 2027-01-31T12:00:00Z (America/Toronto)
- Tie rule: no tie possible in knockout final; champion identity decides
- Void rule: void only if tournament is cancelled before a champion is declared (pre-registered)
- Counter-search: Searched Zverev year-end No.1 with two 2026 majors, ratings models near 39-60% for Alcaraz, and seven-match best-of-five variance as counter-evidence
- Independence roots: depositbd.com, kalshi.com
- Record hash: `8b4536d6127465ec02f923b252aabbe473ae3a724567a79043de061c17d2356a` (prev `6a52bb981b80ec92e108d4d3ed5a385aff37ffe5fb19bae9b527b1aec39680ac`)
- Evidence:
  - "Carlos Alcaraz is the clear favourite to win the 2027 Australian Open men's title, as of 7 December 2026, after Jannik Sinner was ruled out following knee surgery. The Kalshi prediction market gave Alcaraz a 60% chance on 2 December, with Alexander Zverev second on 16%." — DepositBD citing Kalshi/Covers, https://depositbd.com/en/blog/australian-open-2027-odds, retrievedAt 2026-12-27T09:03:00.000Z, locator: opening paragraph, passageSha256 `22a18c16ce403e37f5370c466992846386e53305d11bfccd174a29a9fe50e9a7`
  - "The main draw runs from Sunday 17 January to Sunday 31 January 2027 at Melbourne Park, with qualifying from 11 January." — DepositBD, https://depositbd.com/en/blog/australian-open-2027-odds, retrievedAt 2026-12-27T09:03:00.000Z, locator: Key takeaways, passageSha256 `3de22b1ec951549b424797a587307a9e3a652ad908103ae3bf09f5b210912b75`

### pred-20261227-boe-raise-feb4

- Proposition: Bank of England raises Bank Rate above 4% on 4 February 2027
- Probability 0.66 vs comparator 0.6
- Comparator derivation: Interest-rate futures after 17 Dec 2026 decision implied about 60% chance of February rise to 4.25%; comparator 0.60 is that market price
- Probability rationale: December vote 5-4 with four already wanting 4.25%, January energy cap up about 26%, inflation expected to peak near 4%, named banks expected February rise; only one vote needs to switch
- Resolution test: BoE MPC announcement 4 Feb 2027 Bank Rate above 4.00% true; held at 4.00% or cut false
- Source of truth: Bank of England MPC summary 4 February 2027; deadline 2027-02-04T13:00:00Z (America/Toronto)
- Tie rule: no tie possible; above 4.00% true, at or below false
- Void rule: void only if announcement is cancelled and not made by 2027-02-11 (pre-registered)
- Counter-search: Searched November CPI below BoE expectation, energy prices falling since November, limited second-round evidence cited by December majority as counter-evidence
- Independence roots: ukdailyreport.co.uk, bankofengland.co.uk
- Record hash: `4e0dace84499a70e6c36c1b88d22a37fc52ff523f6c40c7e7b4aa78ec37e01f2` (prev `8b4536d6127465ec02f923b252aabbe473ae3a724567a79043de061c17d2356a`)
- Evidence:
  - "In December it held Bank Rate at 4%, but only by five votes to four, and it said another rise “as soon as February is possible”." — UK Daily Report, https://ukdailyreport.co.uk/bank-of-england-interest-rate-dates-2027/, retrievedAt 2026-12-27T09:03:00.000Z, locator: opening paragraphs, passageSha256 `39f9b6b329e18e083e7a15abf47a88d25a1945e7a0d9f1d5cf6aab706aeb1e7e`
  - "After the December decision, interest rate futures implied about a 60% chance of a rise to 4.25% in February, with a second rise priced in around mid-2027." — UK Daily Report, https://ukdailyreport.co.uk/bank-of-england-interest-rate-dates-2027/, retrievedAt 2026-12-27T09:03:00.000Z, locator: Will interest rates go up in 2027, passageSha256 `4a5036fd67ea3425775af6a03f050e6339fe04590ebc89ccba92610071791a82`

### pred-20261227-rosalia-grammy-album-2027

- Proposition: ROSALÍA LUX wins Album of the Year at the 69th Grammy Awards on 7 February 2027
- Probability 0.54 vs comparator 0.48
- Comparator derivation: Polymarket Album of the Year price 48c on 15 Dec 2026 snapshot; comparator 0.48 is that market price
- Probability rationale: Gold Derby expert odds 58.8% and bookmakers near evens sit above thin prediction market; nine nominations; averaged toward market for drift and vote-split risk
- Resolution test: Recording Academy official Album of the Year winner announced 7 Feb 2027 is LUX (Complete Works) by ROSALÍA true (joint win counts); any other winner false
- Source of truth: Recording Academy 69th Grammy Awards official winners list; deadline 2027-02-08T05:00:00Z (America/Toronto)
- Tie rule: joint Album of the Year win including LUX counts true
- Void rule: void only if ceremony is cancelled and no winner declared by 2027-02-28 (pre-registered)
- Counter-search: Searched market drift 52.5c to 48c in December, RAYE most nominations with 11, Rolling Stone pick Olivia Rodrigo as counter-evidence
- Independence roots: polymarkettrader.com, lockgroove.net
- Record hash: `9c1957afe2a603ae8316d0fd8726b7fec73b7a49daaf61df8e5cd362b2567b75` (prev `4e0dace84499a70e6c36c1b88d22a37fc52ff523f6c40c7e7b4aa78ec37e01f2`)
- Evidence:
  - "Rosalía's Lux is the Album of the Year price leader at 48¢, ahead of Olivia Rodrigo's you seem pretty sad for a girl so in love at 26¢" — Polymarket Trader snapshot 15 Dec 2026, https://polymarkettrader.com/events/grammys-2027/, retrievedAt 2026-12-27T09:03:00.000Z, locator: answer first, passageSha256 `cca2e05ccd8f53cc1f637fa917fbba5098d809cac0d3230006fe3565e3c1264d`
  - "Gold Derby's odds: ROSALÍA 58.8%, Olivia Rodrigo 22.6%, RAYE 9.2% and Olivia Dean 6.7%." — Lockgroove citing Gold Derby, https://lockgroove.net/grammys-2027/, retrievedAt 2026-12-27T09:03:00.000Z, locator: Album of the Year predictions, passageSha256 `2554328a10d5cd69dfdee407cc3fd0bac1239b723da0f7ff37ac91cb3b530953`

### pred-20261227-rba-hold-feb9

- Proposition: Reserve Bank of Australia holds cash rate target at 4.85% on 9 February 2027
- Probability 0.72 vs comparator 0.78
- Comparator derivation: December minutes: market pricing implied no further increases as central expectation and almost 50bp of cuts over 2027; February-hold comparator 0.78 from that pricing stance
- Probability rationale: Unanimous December hold after five 2026 rises, policy judged restrictive above neutral, labour easing; below comparator because inflation persistence leaves a live hike tail if December-quarter CPI is strong
- Resolution test: RBA monetary policy decision 9 Feb 2027 cash rate target unchanged at 4.85% true; any raise or cut false
- Source of truth: Reserve Bank of Australia monetary policy decision 9 February 2027; deadline 2027-02-09T04:30:00Z (America/Toronto)
- Tie rule: no tie possible; unchanged true, changed false
- Void rule: void only if meeting is cancelled and not held by 2027-02-16 (pre-registered)
- Counter-search: Searched inflation above 3% until late 2027 in staff forecasts, stronger inflation/wages outcomes, December-quarter CPI on 27 Jan as hike trigger as counter-evidence
- Independence roots: spn.capital, rba.gov.au
- Record hash: `49a542dd75c893f069bf1930512759de7301f24bbf4159b636ae43a2ce78490a` (prev `9c1957afe2a603ae8316d0fd8726b7fec73b7a49daaf61df8e5cd362b2567b75`)
- Evidence:
  - "The Reserve Bank of Australia’s December minutes show a unanimous hold at 4.85% after five rises in 2026, with policy judged restrictive." — SPN Capital citing RBA minutes, https://spn.capital/news/rba-december-2026-minutes-hold-at-485, retrievedAt 2026-12-27T09:03:00.000Z, locator: opening line, passageSha256 `2078c6a705dd242755360af0bd30d77b1b5a0b761dc2edcd9ba71590b17dc665`
  - "By the December meeting, market pricing implied no further increases as the central expectation and almost 50 basis points of cuts over 2027, although options pricing still allowed for further rises." — SPN Capital citing RBA minutes, https://spn.capital/news/rba-december-2026-minutes-hold-at-485, retrievedAt 2026-12-27T09:03:00.000Z, locator: Markets moved section, passageSha256 `ef7f3a31c6359818bb726176f77d5ab1628528a01608ce5a7d38ada551db560e`
  - "The Board’s next meeting is scheduled for 8 and 9 February 2027." — SPN Capital citing RBA, https://spn.capital/news/rba-december-2026-minutes-hold-at-485, retrievedAt 2026-12-27T09:03:00.000Z, locator: What the minutes leave open, passageSha256 `e963173bf53c57a097666518c720a3447354690e9f8ece0f143e1f9311def723`

### pred-20261227-nvidia-q4-revenue-beat-consensus

- Proposition: NVIDIA Q4 FY27 reported revenue exceeds 130.4 billion US dollars
- Probability 0.66 vs comparator 0.48
- Comparator derivation: Analyst consensus mean $130.4B as of 24 Dec 2026, only 0.3% above $130.0B guide midpoint; consensus mean of a right-skewed beat distribution sits above its median, so beat-the-mean comparator 0.48
- Probability rationale: Beat own sales midpoint in 37 of 40 guided quarters, median beat +4.8% last 8, last 6 beats +3.9% to +7.3% vs consensus implying +0.3%; shaded well below base rate for scale, margin pressure and investigation risk
- Resolution test: NVIDIA Q4 FY27 results release/SEC filing reported total revenue above $130.4B true; at or below false; first reported figure, later restatement ignored
- Source of truth: NVIDIA Q4 FY27 earnings release filed with SEC; deadline 2027-03-15T23:59:00Z (America/Toronto)
- Tie rule: exactly 130.4 billion counts false (exceeds required)
- Void rule: void only if Q4 FY27 results are not reported by 2027-03-15 (pre-registered)
- Counter-search: Searched gross margin guide down to 71-72%, federal investigations and control weaknesses in delayed 10-Q, no China data-center revenue assumed, worst quarter slide as counter-evidence
- Independence roots: tickzen.app, sec.gov
- Record hash: `784327d43c4e60312b8d181654547302b0c3ed1a7b70f5b4fa0ec8bcbcb6a49e` (prev `49a542dd75c893f069bf1930512759de7301f24bbf4159b636ae43a2ce78490a`)
- Evidence:
  - "Beat its own sales forecast in 37 of the 40 guided quarters we can check. For Q4 FY27 analysts expect $130.4B, only 0.3% above its $130.0B guide." — Tickzen, https://tickzen.app/stocks/nvda/earnings, retrievedAt 2026-12-27T09:03:00.000Z, locator: Key Takeaways, passageSha256 `94a549460b78259c7c2f4115aead89613b69de27587fbd8d2147012b061fa86f`
  - "Analysts sit +0.3% vs NVDA’s own guide midpoint; its typical beat is +4.8%." — Tickzen, https://tickzen.app/stocks/nvda/earnings, retrievedAt 2026-12-27T09:03:00.000Z, locator: Q4 FY27 preview, passageSha256 `1470d12bcfb6f9cdc126dace7d8ac7e62456262b7ab5e08e4fdf24a1ec4c71a6`

### pred-20261227-estonia-centre-most-votes

- Proposition: Estonian Centre Party wins the most votes in the 7 March 2027 Riigikogu election
- Probability 0.7 vs comparator 0.66
- Comparator derivation: Majorline 20,000-simulation model estimate 20 Dec 2026 gives Centre Party 66 in 100 chance of most votes; comparator 0.66 is that model frequency
- Probability rationale: Centre led every December pollster column (26.0-28.0%), rising three straight months, roughly 6-7 points clear; small upward adjustment for trend persistence, capped for campaign length
- Resolution test: National Electoral Committee official final results: Centre Party national vote total strictly highest true; any other party highest or exact tie for highest false
- Source of truth: Estonia National Electoral Committee official 2027 Riigikogu results; deadline 2027-03-14T23:59:00Z (America/Toronto)
- Tie rule: exact tie for most votes counts false (strictly highest required)
- Void rule: void only if election is postponed beyond 2027-03-31 or cancelled (pre-registered)
- Counter-search: Searched Isamaa led polls first nine months of 2026, Centre support concentrated among other-nationality voters, campaign volatility over 70 days as counter-evidence
- Independence roots: majorline.eu
- Record hash: `d5948dbb05451695f85b7d05637d284c5add764b3b5a01a82204b8142db250e5` (prev `784327d43c4e60312b8d181654547302b0c3ed1a7b70f5b4fa0ec8bcbcb6a49e`)
- Evidence:
  - "Centre Party is the likeliest to win the most votes. No party is near a majority of 51 seats on its own, so the next government will be a coalition. Estimate of 20 December 2026, 77 days before the vote." — Majorline Estonia forecast, https://majorline.eu/en/estonia.html, retrievedAt 2026-12-27T09:03:00.000Z, locator: headline summary, passageSha256 `0d3fb6f853be1d90de9d9a38fa7670189f75336da3cb9bbdc0016f2c32f2bef0`
  - "ESTONIA · RIIGIKOGU ELECTION · 7 MARCH 2027" — Majorline Estonia forecast, https://majorline.eu/en/estonia.html, retrievedAt 2026-12-27T09:03:00.000Z, locator: page header, passageSha256 `539e67fede10ea93137eb0d4771e335345b8e945292fce51bee034f66476925c`

### pred-20261227-france-six-nations-2027

- Proposition: France wins the 2027 Six Nations Championship
- Probability 0.44 vs comparator 0.4
- Comparator derivation: William Hill and Paddy Power outright prices 20 Dec 2026 gave France 38% to 41% after margin removal; comparator 0.40 is midpoint of margin-free range
- Probability rationale: Champions 2025 and 2026, added Nations Championship in November, three home games; small upward adjustment for repeat-title strength, capped by two hardest fixtures away
- Resolution test: Official final 2027 Six Nations table after 13 Mar 2027: France champion (sole or joint) true; any other champion false
- Source of truth: Six Nations official final championship table 2027; deadline 2027-03-13T23:00:00Z (America/Toronto)
- Tie rule: joint championship including France counts true; table tiebreakers applied first
- Void rule: void only if championship is cancelled before a champion is declared (pre-registered)
- Counter-search: Searched France away to England and Ireland including final day in Dublin, Ireland and England each near 24-27%, 2026 title won only on last kick as counter-evidence
- Independence roots: blogarama.com
- Record hash: `a06514c243cd46b0d7f006268b3d36807ab21b0f937bdb15455958a327c4606c` (prev `d5948dbb05451695f85b7d05637d284c5add764b3b5a01a82204b8142db250e5`)
- Evidence:
  - "France are the champions after winning in 2025 and 2026, and they are the bookmakers’ favourites again: on 20 December 2026, William Hill and Paddy Power prices gave them a 38% to 41% chance once the bookmaker’s margin is taken out." — Ultragambler Six Nations guide, https://www.blogarama.com/gambling-and-games-blogs/1419757-ultragambler-blog/83935378-six-nations-2027-fixtures-odds-free-sweepstake-draw, retrievedAt 2026-12-27T09:03:00.000Z, locator: quick answer, passageSha256 `393082d81fc50342276db9cda2be99849d88d540d2ae412e9e9cfb773a4e6f61`
  - "The 2027 Six Nations runs from Friday 5 February to Saturday 13 March 2027." — Ultragambler Six Nations guide, https://www.blogarama.com/gambling-and-games-blogs/1419757-ultragambler-blog/83935378-six-nations-2027-fixtures-odds-free-sweepstake-draw, retrievedAt 2026-12-27T09:03:00.000Z, locator: quick answer, passageSha256 `c293d38b2838ca2acf58ee7adca351f4aa00335edc899d8dc5e083b6ab678f2d`

### pred-20261227-odyssey-best-picture-2027

- Proposition: The Odyssey wins Best Picture at the 99th Academy Awards on 14 March 2027
- Probability 0.6 vs comparator 0.54
- Comparator derivation: Polymarket Best Picture price 54% on 26 Dec 2026 (Kalshi 52-53c); comparator 0.54 is the Polymarket price
- Probability rationale: Record 19 Critics Choice nominations, led Golden Globes field and Academy shortlists, rival is a documentary with slim Best Picture precedent and fewer guild paths; critics prizes do not vote at Oscars
- Resolution test: Academy official Best Picture winner 14 Mar 2027 is The Odyssey true (joint win counts); not nominated or any other winner false
- Source of truth: Academy of Motion Picture Arts and Sciences official 99th Oscars winners; deadline 2027-03-15T04:00:00Z (America/Toronto)
- Tie rule: joint Best Picture win including The Odyssey counts true
- Void rule: void only if ceremony is cancelled and no winner declared by 2027-03-31 (pre-registered)
- Counter-search: Searched documentary rival leading critics prizes and briefly market favourite 14 Dec, no back-to-back Best Picture director since David Lean, nominations not yet announced as counter-evidence
- Independence roots: predictionnews.blog
- Record hash: `e3391af01fcc941fcea49cc81d58a61763e31e98f5ff925ac383b7e85fcf4241` (prev `a06514c243cd46b0d7f006268b3d36807ab21b0f937bdb15455958a327c4606c`)
- Evidence:
  - "As of 11:13 p.m. ET on December 26, 2026, The Odyssey is at 54% on Polymarket and 52 to 53 cents on Kalshi. You Can See Everything is at 35.7% and 35 to 36 cents." — Prediction News Oscars odds, http://predictionnews.blog/oscars-2027-best-picture-odds/, retrievedAt 2026-12-27T09:03:00.000Z, locator: opening paragraphs, passageSha256 `e1ae20f7be5c0764a698a46c5e5b9c5c262b896df995af2b249cf712c679039b`
  - "March 14: 99th Academy Awards, 7 p.m. ET on ABC" — Prediction News Oscars odds, http://predictionnews.blog/oscars-2027-best-picture-odds/, retrievedAt 2026-12-27T09:03:00.000Z, locator: key dates, passageSha256 `e7f868fa83979f91f5d140f38b527c998d9289e258eb1972286eb96512e0bb30`

## Blocked / rejected candidates (not locked)

- **El Salvador Bukele win / Nuevas Ideas most seats (28 Feb)** —
  polls 88.8% decided, market 95.8%: near-certain farming, rejected.
  A vote-share threshold (>75%) was considered but raw vs decided
  poll bases conflict (55.1% raw vs 84-93.7% decided), so no honest
  comparator derivation; blocked on provenance quality.
- **Germany Aigner elected president (30 Jan)** — backing parties hold
  roughly 880/1260 electors; win probability >0.90, farming if
  comparator were seat share (seat share is not a win probability).
  Rejected.
- **ECB hold 4 Feb** — viable (deposit 2.75% after 17 Dec hike,
  Reuters 38/73 expect 3.00% by end-March) but dropped to cap
  central-bank concentration; ready to lock later if a slot frees.
- **Starship Flight 17 first Florida launch by Feb** — date TBD,
  licence/wet-dress-rehearsal status unverified; provenance
  incomplete, blocked.
- **US December CPI (13 Jan) / Canada December jobs (8 Jan)** —
  viable official releases, dropped for domain concentration
  (already 5 money + existing Canada CPI/BoC/Fed); ready candidates.
- **NOAA Jan-Mar Northeast above-normal temperature** — CPC outlook
  >60% is tercile-based and verification publishes in April, outside
  the Jan-Mar resolution window; blocked on resolution timing.

## What this does and does not prove

Locking 13 more predictions proves only that the pipeline can
pre-register diversified, comparator-anchored propositions with
provenance. It does not prove calibration, edge over markets, or
intelligence. Gate20 remains: >=20 executed resolutions beating the
locked comparators on Brier/log-loss, voided/tied reported separately
and never inflating N, no due record hidden. Earliest possible
gate20 date if every lock resolves on schedule and none voids:
mid-March 2027 (22 eligible, last deadline 15 Mar). Rating 3.8/5
unchanged until executed resolutions exist.
