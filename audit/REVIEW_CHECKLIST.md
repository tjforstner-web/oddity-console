# Reviewer checklist — model provider boundary audit

Headline: no provider dependency; independence by absence; get contract
adopted before connecting a provider.

- [ ] `git diff --stat 143182ba2c70dff7b1faca760c494481e72a6136..HEAD` — audit/docs/tests only, no `site/` app code
- [ ] `git status --porcelain` — clean after commit
- [ ] `git branch --contains HEAD` — only `agent/model-provider-boundary-audit`
- [ ] Audit branch was pushed for review; this PR itself does not deploy,
      publish or modify `gh-pages`.
- [ ] The audit-only diff contains no shipped `site/` runtime changes and does
      not alter the frozen grader, calibration, Vault or benchmark code.
- [ ] Tests: `node --test tests/*.test.js` → 374 pass, 0 fail, 6 todo (rebased base 143182b)
      (380 total), exit 0; log SHA-256 `80678d49070f7ece0cb31aa80c0d9d84e41da6bfbd1ae94c38b596d0583835ba`
      (log committed at `audit/evidence/test-run.txt`; verify with `sha256sum audit/evidence/test-run.txt`)
- [ ] `audit/invariants.json`: type=demonstrated → status=pass only;
      type=proposed → status=todo, never counted as pass
- [ ] `audit/evidence/absence-proof.json`: every network-capable API listed
      with why it is not an AI provider path
- [ ] Fixtures under `audit/fixtures/` are proposed data, not executable tests;
      provider invariants updated for base egress (service-worker fetches and api.github.com CSP); 374 pass, 6 proposed adapter tests remain TODO
