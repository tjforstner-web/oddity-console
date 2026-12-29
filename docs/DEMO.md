# ApexVoidX — six-minute local demo

This demo exercises the existing browser application and its owner-governed experience loop. It uses local browser storage and synthetic task outcomes only. It does not prove that a lesson improves real-world performance, does not modify the production site, and does not alter the frozen 3.8/5 benchmark.

## 1. Start the app (about 1 minute)

From the repository root in PowerShell:

```powershell
npm ci
npm run dev
```

Open http://127.0.0.1:8080/ in a private or dedicated browser profile. The included Node server serves only files under `site/`, blocks path traversal and symlinks outside the site root, and uses no Python or extra server dependency. Keep this local server running. The repository requires Node.js 22 or newer.

Open the Intelligence workspace at http://localhost:8080/intelligence/. The browser-local status panels should report that the APEXVOIDX Learning Kernel and native lesson governance are available. No AI provider or API key is required. When online, click **Import latest public CI run summaries** once to capture up to 20 completed public GitHub Actions run summaries; the import is read-only, sends no token, and is never automatic. This public summary is stored as an operational observation, not independent proof of correctness. The rest of the demo works without this optional network step. After the offline-shell PR passes its Chromium acceptance and is integrated, an optional offline check can be demonstrated by opening the Intelligence page once online, then disconnecting and reloading it. Until that branch is verified and released, do not rely on offline reopen in production.

## 2. Record two operational observations (about 1 minute)

In **Record a development or audit operation**, enter the first event:

- Operation type: **Bug scan**
- Observed task outcome: **Failed**
- Task reference: demo-scanner-failure-01
- Component: scanner-demo
- Tests passed / failed: 0 / 1
- Leave the source reference and lesson application fields blank.

Click **Record local operation**.

Repeat with:

- Observed task outcome: **Near-failure / recovered**
- Task reference: demo-scanner-failure-02
- Component: scanner-demo
- Tests passed / failed: 1 / 1

The two redacted operational observations should now appear in the lesson proposal source selector. Their content is local metadata; do not enter source code, claim text, private logs, secrets, URLs, or personal data.

## 3. Propose and evaluate a lesson (about 2 minutes)

In **APEXVOIDX native learning lifecycle**, select both scanner-demo observations and enter:

- Candidate lesson ID: demo-scanner-persistence-check
- Title: Verify Scanner persistence before retry
- Observed root cause: The save result was not verified before retry.
- Correction applied: Read back the durable record before retrying.
- Proposed prevention: Verify persistence integrity before retry.
- Tags: scanner-demo,storage,retry

Click **Save as proposed lesson**.

In the validation form, select the new lesson and paste this JSON:

```json
{
  "treatment": [
    {"caseId":"demo-treatment-01","success":true},
    {"caseId":"demo-treatment-02","success":true},
    {"caseId":"demo-treatment-03","success":true},
    {"caseId":"demo-treatment-04","success":true},
    {"caseId":"demo-treatment-05","success":true},
    {"caseId":"demo-treatment-06","success":true},
    {"caseId":"demo-treatment-07","success":true},
    {"caseId":"demo-treatment-08","success":true}
  ],
  "control": [
    {"caseId":"demo-control-01","success":true},
    {"caseId":"demo-control-02","success":true},
    {"caseId":"demo-control-03","success":true},
    {"caseId":"demo-control-04","success":true},
    {"caseId":"demo-control-05","success":false},
    {"caseId":"demo-control-06","success":false},
    {"caseId":"demo-control-07","success":false},
    {"caseId":"demo-control-08","success":false}
  ]
}
```

Click **Record validation attempt**. The app recomputes the raw outcomes and reports an internal comparison pass. The inputs are caller-supplied demonstration data, not independent held-out evidence; do not use this result to assert genuine effectiveness.

## 4. Approve, apply, correct, and retract (about 2 minutes)

Select the validated lesson in **Explicit owner approval**, tick the confirmation checkbox, and submit. Approval makes it eligible as advisory operational guidance; it is not permission to deploy or change production.

In the development/audit form, record a resolved task:

- Operation type: **Bug fix**
- Observed task outcome: **Completed successfully**
- Task reference: demo-scanner-fix-01
- Component: scanner-demo
- Validated lesson ID: demo-scanner-persistence-check
- Tick **I confirm that I applied this validated lesson to the recorded task**.

Submit. The application record should appear in native governance history.

In **Correct a recorded lesson application outcome**, select the application, choose **Failure** as the corrected outcome, enter reason: Demo correction: the task result was deliberately misclassified., tick the confirmation, and submit. The original success outcome remains in the audit history and the correction is appended separately.

Finally, in **Retract reusable guidance**, select the lesson, enter reason: Demo complete; withdraw the demonstration lesson., tick the confirmation, and submit. The lesson becomes **retracted** and disappears from guidance retrieval. Its proposal, validation, approval, application, and correction history remains preserved.

## 5. Run the verification suite

Stop the local server with Ctrl+C, then run:

```powershell
npm test
npx playwright install chromium
npm run test:browser
```

The Node suite covers the store, governance, recovery, scanner, and integration contracts. The Playwright smoke uses a disposable browser context and synthetic fixtures. Passing tests are evidence for the paths exercised, not proof of real-world learning transfer, complete device compatibility, or production deployment.

## Resetting the demo

Use a fresh private/dedicated browser profile for a clean run. Do not clear or overwrite an existing browser profile's ApexVoidX storage just to reset a demo; export any data that matters first. The demo does not need a production account, AI provider, API key, cloud service, or network-connected model.
