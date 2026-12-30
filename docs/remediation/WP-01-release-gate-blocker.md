# WP-01 — Release gate verification

**Finding:** AVX-03  
**Status:** BLOCKED — RULESET NOT VERIFIED.  
**Baseline:** main 4c48b184315cb4ec7e65391bbd6368bd4ff16e3a; gh-pages dc01353a5c617ae98ab4ba8ed78247e050fd2539.  
**Verification date:** 2026-12-30.  
**Verification owner:** Repository/site owner supplies admin evidence; ApexVoidX remediation agent independently checks it and implements the detector after evidence is available.

## Evidence obtained

- GitHub API branch metadata for main returned `protected: false`; required status-check enforcement was not active.
- GitHub API branch metadata for gh-pages returned `protected: false`; required status-check enforcement was not active.
- GitHub repository rulesets collection returned an empty array (`[]`).
- The baseline commit's 5 GitHub Actions checks passed: Node.js 22, Node.js 24, Node.js 26, specialist asset hash manifest (ACI), and Chromium browser acceptance.
- Current PR builds show Netlify header/redirect processing checks, but those checks only process repository rules for a deploy preview/build. They do not prove that production deployment is restricted to protected main.
- The owner-provided Netlify screen previously showed main@4c48b18 published. This identifies a production artifact, not the complete branch/deploy-context policy.
- No authenticated Netlify site configuration or production deploy-context settings are available to this agent. The connected GitHub toolset does not provide repository-ruleset write access. No setting was changed.

## Required enforcement before WP-01 can pass

For both main and gh-pages: require a PR, at least one owner approval, all five named CI checks, conversation resolution, no force-push, no deletion, and no administrator bypass.

For Netlify: confirm the production branch is main and production publishing cannot occur from unprotected branches or deploy contexts.

## CI detector status

**Not implemented.** An in-repository config-file check would not prove enforcement. The detector must query the actual GitHub ruleset/branch-protection state and must not pass when administration read is unavailable. Netlify production deploy-context verification also needs authenticated settings evidence; no credentials or new secrets are being introduced for this task.

After owner-supplied evidence is received, the remediation agent will:
1. Independently compare actual ruleset JSON against every required policy element for both branches.
2. Verify Netlify production branch and deploy-context policy from authenticated settings evidence.
3. Implement a detector with a negative test for the current unprotected state and a positive test for the verified protected configuration, if the workflow can securely read those settings.
4. Run the detector on a protected PR head and verify the pass result before WP-01 is marked PASS.

## Owner action required

Owner: repository/site owner. Configure GitHub Settings → Rules → Rulesets for main and gh-pages with the complete policy above. Then provide ruleset JSON or screenshots showing the complete rules. In Netlify → Site configuration → Build & deploy → Continuous deployment / Branches, confirm production branch main and disable production publishing from unprotected contexts; provide redacted configuration evidence.

No merge to main or gh-pages is permitted until WP-01 is independently verified. All WP-02–WP-12 branches remain preparation-only draft PRs.

---

**Pull request discipline:** Draft only. This records the actual gate blocker; it does not fake a detector or a protected state. AI-authored; requires substantive human owner review.