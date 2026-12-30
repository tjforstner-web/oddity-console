# ApexVoidX Information Integrity & Product Alignment Pass

**Date:** 2026-12-30  
**Scope:** Information accuracy, maturity claims, historical-content separation, and deployment documentation. This pass does not redesign the UI or change product behavior, grading, data formats, or the release benchmark.

## Verified baseline

- Netlify project `apexvoidx` is connected to `tjforstner-web/oddity-console`.
- Netlify production branch: `main`; publish directory: `site`; first deploy: `main@ecbc6ef`, 2026-12-30 12:46 PM ET.
- Netlify project visibility: **Private** at verification. This is not a public launch.
- GitHub Pages remains a separate deployment on `gh-pages`; no mirror/update was made.
- The v1.0 closeout candidate PR #42 remains separate and unmerged.
- Frozen grader and 3.8/5 internal benchmark were not changed.

## Findings and edits

1. **Domain identity and historical records.** The homepage positioned ApexVoidX as domain-independent, but substantial legacy token-story and wallet-disclosure material appeared inline with the current product. The historical material is retained, grouped in a clearly labelled expandable archive, and described as history rather than current platform scope.
2. **Stale source records.** The repository-published status log contains 14 entries ending November 29, 2026. The published Intelligence Signals file currently contains three entries dated December 12, 2026. The homepage and Intelligence workspace now identify these as dated, manually maintained snapshots, not live feeds.
3. **Learning coverage.** The previous “compounding reliability” and “every operation” description overstated integration coverage. The page now distinguishes selected automatic event projections from manual owner-reported development capture, incomplete external/CI and specialist lifecycle coverage, and the limitations of caller-supplied comparisons.
4. **Experimental architectures.** Descriptions of ACS, ODI, IME, PEL, Universal Runtime and ApexVoice now distinguish prototypes, coordination concepts, synthetic mechanism tests, unconnected provider adapters, and unverified real-world performance. None is represented as a proven autonomous or universal capability.
5. **Deployment documentation.** README and the integration/release records now distinguish Netlify `main`/ `site/` from the independent GitHub Pages `gh-pages` mirror. The Netlify Private visibility and initial deployed commit are recorded. The original frozen release contract is preserved with a dated superseding addendum.

## Explicitly unchanged

- No grader, scoring formula, benchmark, Native Store v1 schema/hash format, learning data, or user records.
- No source data was deleted or rewritten to manufacture freshness.
- No new AI provider, paid service, API, network dependency or automatic intelligence claim.
- No change to `gh-pages`.
- No Netlify project-visibility change; the project remains Private.
- No merge of PR #42 and no visual redesign.

## Remaining controls

- To make the Netlify production deploy accessible to unauthenticated visitors, the owner must separately change project visibility from Private to Public in Netlify.
- Before publishing a canonical public URL, align canonical/social metadata with the chosen public address and decide whether GitHub Pages remains a separate public archive or is retired.
- Freshen the status log and Intelligence Signals only when new source records are actually reviewed and approved; timestamps must describe source recency, not imply automated monitoring.
- Independent learning transfer, real-world calibration, and measured efficiency/ROI remain unverified and require independent held-out evidence.

6. **Netlify route compatibility.** Seven generated archive/portfolio routes still contained the GitHub Pages subpath `/oddity-console/`. Netlify serves the contents of `site/` at the domain root, so these references were rewritten to root-relative URLs in the Netlify source branch. The homepage's full-archive links now point to the directory routes. The separate `gh-pages` mirror was not changed.
