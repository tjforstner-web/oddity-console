# ApexVoidX — five-minute core-loop demo

This walkthrough demonstrates the local **Claim → Evidence → Grade → Vault** workflow in the browser. It uses one claim that the operator has actually inspected and an owner-entered source passage. The app records those inputs; it does not fetch or authenticate the source, prove that the passage is accurate, or establish that the claim is true.

This is a local demonstration only. It does not publish anything, change the production site, change the frozen grading formula, or alter the frozen 3.8/5 benchmark. A grade is a probability estimate, not verified truth.

## 1. Start the local app (about 1 minute)

Use PowerShell from the repository root:

```powershell
npm ci
npm run dev
```

Open this address in a browser:

`http://127.0.0.1:8080/#oddity-scanner-drawer`

The included Node server serves files from `site/`; it does not require Python or a separate server package. Keep the terminal running while you use the app. The repository requires Node.js 22 or newer.

## 2. Prepare one real, inspectable claim (about 2 minutes)

In **Oddity Scanner**, choose **Claim check → Intelligence**.

Enter a single, testable proposition in the claim/search field. Use a claim that you can compare with a source you have actually opened. Then complete the claim fields:

- **Subject:** choose the closest subject category.
- **Source type:** select your assessment of the source. This is an operator-reported, unverified classification.
- **Source URL:** enter the public HTTP or HTTPS URL you inspected. Do not include embedded login credentials.
- **Exact passage inspected:** paste the relevant passage from that source. It must contain at least 20 characters.
- **Passage stance:** choose whether the passage supports, contradicts, or gives context for the claim.
- **Source inspection confirmation:** tick the box only after you have opened the source and copied the passage.
- **Source search query:** optional; enter the query you actually used if you searched for the source.
- **Independent corroborations:** leave this at **None — one source only** unless you have genuinely checked additional sources. This count is operator-asserted, not independently verified.
- **Extraordinary claim** and **risk flags:** choose only what your assessment supports.

The contradictory-source section is optional. Leave it unchecked unless you actually searched for evidence against the claim. When you mark that search as performed, enter the query you used. If you add a contradictory source, provide both its URL and exact passage; do not enter one without the other.

Do not use a made-up URL or passage, and do not confirm source inspection unless you performed it. The minimum-claim, URL, passage and confirmation checks are deliberate.

## 3. Run the claim check and inspect the result (about 1 minute)

Click **Run scan**.

Review the returned grade, checks, evidence state, and provenance limitations. The result explicitly distinguishes a saved Vault record from an unsaved grade:

- **Vault: SAVED to this browser.** The claim and its evidence record were committed to this browser's local Vault.
- **Vault: NOT SAVED.** No Vault record exists for that result. Do not describe it as filed or completed; resolve the storage problem and retry.

The source role, passage interpretation, inspection confirmation, search activity and corroboration count are owner-reported. ApexVoidX does not remotely authenticate the source or establish source independence.

## 4. Verify the Vault record (about 1 minute)

In the same browser profile, open:

`http://127.0.0.1:8080/intelligence/`

Find **Verdict Vault**. The new unresolved claim should appear there with its grade and evidence record. The Vault is local to this browser profile; it is not automatically synchronized to another browser or device.

Use **Export vault JSON** to make an owner-controlled backup when needed. Treat exported records as potentially sensitive. Do not clear browser storage as a reset method if the records matter.

## What this demo does and does not demonstrate

It demonstrates the local Scanner evidence-capture path, fixed grading, Vault persistence, and visible fail-closed messaging. It does not demonstrate factual correctness, external source authentication, independently verified corroboration, causal learning, held-out learning transfer, or autonomous self-improvement. Outcomes should be recorded only when reality resolves the claim; do not invent a resolution just to complete a demo.

The optional Advanced panels contain broader research and governance workflows. They are not required for this five-minute core path.

## Optional offline-shell check

The service worker caches a bounded set of same-origin static application files; it does not cache user records or external API responses. Open the homepage and Intelligence page while online at least once, allow the service worker to register, then use browser developer tools to switch the network to **Offline** and reload. The static app shell should reopen from the cache; external network features will not be available. Local records remain in the same browser profile.

This is a bounded app-shell check, not cross-profile recovery or synchronization. For a new profile/device, use the owner recovery/export workflow and follow its restore ordering and warnings.

## Developer test commands (not required for the five-minute demo)

Run these commands only from the repository root. `npm ci` installs the project's declared development dependencies, including Playwright:

```powershell
npm ci
npm test
```

To run the automated Chromium smoke test locally, install the browser after `npm ci`, then run:

```powershell
npx playwright install chromium
npm run test:browser
```

The browser installation downloads a separate Chromium browser and can be several hundred megabytes. Do not run `npx playwright install chromium` from an arbitrary folder such as your Windows user-home directory: it does not run the project tests or install this repository's dependencies. The GitHub Actions browser workflow runs the browser smoke in CI; a local browser installation is needed only when you specifically intend to run that browser test on your own machine.

Passing automated tests are evidence for the paths exercised, not proof of complete device compatibility, real-world learning transfer, or production deployment.
