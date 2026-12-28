# Release-run assumptions

- The active v1.0 release candidate is PR #6 on `integration/native-store-preservation-2026-12-28`; it is the branch containing the user's latest requested Native Store recovery and mobile acceptance work.
- At the release-contract lock, the candidate was `525261664c65e237432efa28dc4a380a1db17338`, 51 commits ahead of `main` and 0 behind. Subsequent documentation commits on this same branch are expected and must be re-tested.
- GitHub Actions check conclusions are accepted as actual remote command execution evidence. Commands have not been run locally in this session.
- The current production GitHub Pages branch is `gh-pages`, observed at `dc01353a5c617ae98ab4ba8ed78247e050fd2539` at baseline verification.
- `netlify.toml` sets `publish = "site"` but does not identify the connected Netlify site's production branch. The external Netlify setting is not accessible through the current repository connection; no assumption is made about whether merging `main` deploys.
- No merge, production deployment, `gh-pages` update, scoring change, benchmark change, data deletion or hash migration is authorized by this release run.
- The v1.0 scope is the bounded, existing application and recovery release contract in `docs/APEXVOIDX-V1.0-RELEASE-CONTRACT.md`, not completion of every future ApexVoidX learning ambition.

- The separate repository `tjforstner-web/express-js-on-vercel` was inspected because it had previously been identified as a second ApexVoidX site. At the time of this audit it had one `main` branch and one initial Vercel-generated commit; its tracked files are only a generic Express sample (home/about routes, sample fruit JSON endpoint, health check), package metadata and static assets. No ApexVoidX modules, evidence stores, product API or backend data were found. The existing Oddity Console README describes the actual product as a static GitHub Pages site with browser-local data; no dependency on the Express sample was found. Treat the sample as outside v1.0, preserve it untouched, and do not merge/delete it without new evidence of a real dependency.
