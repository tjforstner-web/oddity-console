# ApexVoidX release changelog

Append-only record of release-direction and release-candidate changes. Application behavior is described in the release contract and verified by CI; this file does not itself declare a release.

- 2026-12-28 | LOCK | Froze v1.0 around ApexVoidX as a model-agnostic Intelligence Efficiency Engine; established binary acceptance criteria and explicitly excluded full autonomous-learning claims, cryptographic migration, benchmark changes and deployment.
- 2026-12-28 | DOCUMENT | Added `ASSUMPTIONS.md`, `TECH_DEBT.md`, and `BACKLOG_v1.1.md`; documented that Native Store v1 FNV-1a does not cover all mutable record fields and parked full-record integrity migration for v1.1.
- 2026-12-28 | ALIGN | Updated repository README positioning to match the frozen Intelligence Efficiency Engine purpose and explicit ApexVoidX ownership of canonical operational memory.
- 2026-12-28 | VERIFY | Latest candidate commit `0ef4ed4bcf1cedb546601978f73c5b2679910cb3`: Node 22/24/26 regression (274 passed, 0 failed per version), Chromium acceptance and specialist asset-integrity checks all succeeded. This verification predates the README-only update; its final commit will receive the path-applicable CI check.
- 2026-12-28 | HOLD | PR #6 remains open and unmerged; Netlify production-branch configuration is not visible through repository access. Production `gh-pages` and frozen evaluation baselines remain unchanged.

- 2026-12-28 | VERIFY | Candidate `d77cb0562af4eb8b521e0822189981e88683e77a`: Node 22, 24 and 26 each completed with 274 passed / 0 failed; Chromium browser acceptance and the candidate/source plus unchanged production `gh-pages` specialist integrity checks all completed successfully. Browser acceptance reported no page runtime errors or unexpected external requests and uploaded the 375px review screenshots.
- 2026-12-28 | REVIEW | Updated PR #6 to the ApexVoidX v1.0 release-candidate review with the frozen contract, current verification evidence, known limitations and explicit Netlify production-branch hold. PR remains open and unmerged.

- 2026-12-28 | SCOPE AUDIT | Inspected `tjforstner-web/express-js-on-vercel`: one initial commit and a generic Vercel Express demo only; no ApexVoidX business logic or backend dependency found. Explicitly excluded this sample repo from v1.0 and preserved it untouched rather than introducing an unneeded second deployment surface.
