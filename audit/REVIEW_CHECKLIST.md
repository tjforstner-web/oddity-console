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
- [ ] Tests: `node --test tests/*.test.js` → 636 pass, 0 fail, 6 todo
      (642 total), exit 0; log SHA-256 `c67d0c198f07043334f1e23666097131b8b2cc712a5667668c40558246c5b0e8`
      (log captured outside repo; re-run to reproduce, hash will differ by timing lines)
- [ ] `audit/invariants.json`: type=demonstrated → status=pass only;
      type=proposed → status=todo, never counted as pass
- [ ] `audit/evidence/absence-proof.json`: every network-capable API listed
      with why it is not an AI provider path
- [ ] Fixtures under `audit/fixtures/` are proposed data, not executable tests;
      test count unchanged at 636 pass
