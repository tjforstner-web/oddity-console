# Reviewer checklist — model provider boundary audit

Headline: no provider dependency; independence by absence; get contract
adopted before connecting a provider.

- [ ] `git diff --stat 094f6fa8ddafbd64c90aee7d6380102adf7625ce..HEAD` — audit/docs/tests only, no `site/` app code
- [ ] `git status --porcelain` — clean after commit
- [ ] `git branch --contains HEAD` — only `agent/model-provider-boundary-audit`
- [ ] Nothing pushed/merged/deployed: `git branch -vv` shows no upstream;
      no merge commit; production `main`/`gh-pages` untouched
- [ ] PR #33 untouched: no commits/files from this branch reference or modify it
- [ ] Protected logic untouched: diff name list contains no Scanner, Evidence
      Foundation, calibration, Vault, grader, or benchmark files
- [ ] Tests: `node --test tests/*.test.js` → 374 pass, 0 fail, 6 todo (rebased base 143182b)
      (380 total), exit 0; log SHA-256 `ee1c61287fe5c4635658f7b19ccf33cdb5f72febf5303c079e0ae0165dff3fe2`
      (log committed at `audit/evidence/test-run.txt`; verify with `sha256sum audit/evidence/test-run.txt`)
- [ ] `audit/invariants.json`: type=demonstrated → status=pass only;
      type=proposed → status=todo, never counted as pass
- [ ] `audit/evidence/absence-proof.json`: every network-capable API listed
      with why it is not an AI provider path
- [ ] Fixtures under `audit/fixtures/` are proposed data, not executable tests;
      provider invariants updated for new base egress (sw.js fetch, api.github.com CSP, name-based secret scan); 374 pass
