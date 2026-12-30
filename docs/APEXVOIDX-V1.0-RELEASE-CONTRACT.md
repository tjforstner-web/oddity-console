# APEXVOIDX v1.0 Release Contract

**Status:** Frozen for this release run  
**Release candidate:** `integration/native-store-preservation-2026-12-28`  
**Candidate commit at lock:** `525261664c65e237432efa28dc4a380a1db17338`  
**Pull request:** https://github.com/tjforstner-web/oddity-console/pull/6

## Purpose

APEXVOIDX is an independent, model-agnostic **Intelligence Efficiency Engine** that makes investigation and evidence workflows more traceable, reusable and efficient, with uncertainty visible and AI providers optional. The system is designed to reduce wasted work; this v1.0 release does not claim independently measured time/cost savings, user-efficiency improvements or real-world learning transfer.

## v1.0 Definition of Done

All items are binary and externally checkable:

1. **Core experience remains functional.** The existing static site, homepage Scanner workflow, Intelligence workspace and Native Store remain usable; browser acceptance completes the Scanner and Native Store workflows without uncaught page errors or unapproved external data submission.
2. **Native Store recovery is fail-safe.** Corrupt or unreadable records are never silently filtered or overwritten; original bytes, lock state and discoverable quarantine archives can be exported; recovery previews record counts and verification status; confirmation warns about older-backup omissions; reviewed restoration is explicit; starting empty is available only after the current preservation export has been downloaded and confirmed and requires a separate owner confirmation.
3. **Recovery preserves the existing v1 integrity format.** No hash-format migration or algorithm change is included in v1.0. Existing FNV-1a tags are explicitly treated as non-cryptographic integrity/tamper-evidence, not authenticity.
4. **Regression suite passes on supported Node versions.** CI completes `npm ci` and `npm test` successfully on Node 22, 24 and 26.
5. **Browser acceptance passes.** CI completes `npm run test:browser` in Chromium, including the 375px responsive and keyboard-only navigation, Scanner workflow, Native Store preservation/recovery, count warning and explicit Start empty checks.
6. **Specialist integrity checks pass.** CI verifies candidate specialist assets against `SOURCE-SHA256SUMS` and verifies the existing `gh-pages` specialist assets against the immutable production `SHA256SUMS`.
7. **Release candidate remains deployment-safe.** The candidate is reviewable and verified on its integration branch; `gh-pages`, frozen scoring/benchmark baselines and production are unchanged. No merge that could trigger Netlify production deployment occurs until the Netlify production branch is independently confirmed and owner release authorization is explicit.

A green test suite proves only the tested behavior. It does not prove real-world learning transfer, cryptographic authenticity, or general intelligence superiority.

## Must-have v1.0 components

- Existing static ApexVoidX / Oddity Console application and homepage Scanner.
- Existing Intelligence workspace and browser-local draft capture.
- Existing evidence, discovery, unknowns and specialist investigation components, retained without changing frozen scoring semantics.
- Native Store v1 with fail-closed load/save behavior, preservation export, quarantine and owner-confirmed recovery.
- Existing provider-independent ALK operational experience index, learning-governance ledger and experience bridge, within their documented current limits.
- Existing owner-controlled publication, promotion and production safeguards.
- Automated Node regression, Chromium browser acceptance and specialist asset-integrity workflows.

## Explicitly out of scope for v1.0

- Complete cross-specialist learning lifecycle or claims of fully autonomous/compounding intelligence.
- Independent authentication of caller-supplied outcomes, held-out validation, causal proof or demonstrated real-world learning transfer.
- Automatic private GitHub/CI ingestion or unattended development-task attestation.
- Connected AI-provider adapters, provider switching/removal acceptance or hardened same-origin isolation.
- New authentication/security product modules or claims that ApexVoidX solves all AI failure modes.
- New research missions, modules, product redesign, cosmetic polish or commercial/monetization experiments.
- Importing the separate `tjforstner-web/express-js-on-vercel` repository into v1.0. Its inspected contents are a generic Express/Vercel starter, not an ApexVoidX service implementation; preserve it separately unless a verified product dependency is established.
- Any Native Store hash migration, scoring/grader changes or frozen benchmark changes.
- Changes to `gh-pages`, production deployment, or transfer of publication/production authority.

Existing incomplete capabilities remain accurately labelled and documented; they are not silently promoted to v1.0 guarantees.

## Upgrade seams required in v1.0

- Retain existing versioned record and recovery-package formats (`v1`); do not introduce a new public API where none exists.
- Keep storage behind the existing Native Store adapter boundary.
- Keep provider access behind the existing permission-gated provider-context interface; providers remain optional and replaceable.
- Preserve specialist module boundaries, authoritative stores and source-linked references.
- Preserve explicit owner gates for lesson approval, publication, recovery and production actions.
- Record future changes as additive versions/migrations rather than silently rewriting historical records.

No new upgrade features are to be built in this release.

## Environment and verification commands

- Node.js 22, 24 and 26 in CI; repository `.nvmrc` selects the current local line.
- Locked browser-test dependency: Playwright 1.66.1.
- Install: `npm ci`
- Regression: `npm test`
- Browser dependency: `npx playwright install --with-deps chromium`
- Browser acceptance: `npm run test:browser`
- Candidate asset integrity: `sha256sum -c SOURCE-SHA256SUMS`
- Released asset integrity: specialist integrity workflow checks `gh-pages` against `SHA256SUMS`.

The repository is a static site and has no `build` script; a successful `npm run build` is not a v1.0 requirement.

## Hard constraints

- No new paid dependencies or services.
- No deletion, silent filtering, or destructive replacement of user records.
- No hash migration in v1.0.
- No changes to frozen scoring, grader or 3.8/5 benchmark.
- No changes to the existing production `gh-pages` branch.
- No production deployment or potentially deployment-triggering merge until Netlify's configured production branch is confirmed.
- No production, publication, or authority changes by implication.

## Release gate

The integration branch may be tested and documented. A merge to `main` is a separate release action because `netlify.toml` defines the publish directory but does not establish the connected Netlify site's production branch. That branch is held in Netlify's external control-plane settings and is not currently verified by the repository connection. Keep PR #6 open until this gate is resolved.


## Superseding hosting-status addendum — 2026-12-30

This addendum preserves the original frozen v1.0 contract and clarifies the external hosting facts that were unknown when the contract was written.

- Netlify project `apexvoidx` is connected to `tjforstner-web/oddity-console`.
- The owner-verified Netlify configuration shows production branch `main` and publish directory `site`.
- The initial Netlify production deploy is `main@ecbc6ef`, published December 30, 2026 at 12:46 PM ET.
- Netlify project visibility was **Private**. This deploy is not a public launch. Project visibility was not changed.
- The project was created on December 30, after PR #6 and PRs #29–#34 had already merged. Those earlier merges did not deploy to this Netlify project.
- GitHub Pages remains a separate deployment on `gh-pages` at `dc01353a5c617ae98ab4ba8ed78247e050fd2539`; it was not modified by the Netlify connection.
- PR #42 remains open and unmerged. The deployed `main@ecbc6ef` baseline is not the v1.0 closeout candidate.

Accordingly, the original paragraph above that says Netlify's production branch was not yet verified is historical and is superseded as of this addendum. The hosting branch gate is now verified. This does **not** itself approve merging PR #42, making the project public, changing `gh-pages`, altering frozen scoring or the 3.8/5 benchmark, or transferring production authority.
