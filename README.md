# Oddity Console

Oddity Console is the public record for ApexVoidX. The static site source is `site/`; GitHub Pages serves the root of the `gh-pages` branch. The current published site is mirrored from `site/`, with no build step.

## Homepage scanner

The homepage at `site/index.html` contains the Oddity Scanner drawer. Its critical path loads only the grader, evidence foundation, atomic store, Vault/learning, scanner, navigation, and service-worker registration; ACI, HODE, and other advanced engines stay off the homepage. `site/assets/console.js` implements five modes: X high-profile search, X recent-post search, local copycat phrase comparison, local status-log lookup, and claim check. Scan history and telemetry are browser-local; history can be exported, imported, and cleared from the drawer.

The two X modes create public X search links; they do not scrape X, fetch posts, or access private data. Copycat comparison checks wording only against the bundled `site/data/status-log.json` records. Claim check remains a frozen deterministic 2–98 heuristic based on the operator's selected subject, source tier, corroboration count, extraordinariness, and warning flags. It now requires at least one HTTPS source URL and exact passage, and can record a second supporting or contradictory passage. Source roles, stances, and origin groups are operator-supplied; ApexVoidX does not fetch those URLs or independently verify the text. Independence roots and evidence state are recomputed, and a supporting passage is not called supported until a valid counter-search is separately recorded. The source and passage are preserved beside the frozen grade in the Vault. These tools do not verify tokens or contracts. **$STILLCOMP has not launched and no contract exists.**

The old `/scanner/` URL redirects to the integrated homepage. Its previous standalone scanner scripts are no longer part of the site.

## Oddity Intelligence (Beta)

The dedicated `site/intelligence/` page displays Signals, Narratives, and Watchlist entries loaded from `site/data/intelligence-signals.json`. `site/assets/intelligence.js` validates and renders the JSON using text nodes; `site/assets/intelligence.css` extends the existing console styles. Entries are research observations, not verified claims or financial advice.

Use the Intelligence page's Add Signal form to capture a topic, observation, source URL, strength, category, and tags. New records default to Draft / unpublished and are stored in this browser's localStorage. Promote to Published is also a local change. Export JSON to review and replace `site/data/intelligence-signals.json` when ready to publish; importing JSON merges records into the local collection. GitHub Pages cannot write back to repository files from a visitor's browser.

## Site files

| Path | Purpose |
|---|---|
| `site/index.html` | Homepage, hero, scanner drawer, and navigation |
| `site/assets/console.css` | Homepage and scanner styles |
| `site/assets/console.js` | Navigation, scanner modes, telemetry, and history |
| `site/data/status-log.json` | Searchable public status-log records |
| `site/intelligence/` | Oddity Intelligence (Beta) page |
| `site/data/intelligence-signals.json` | JSON-backed Signals, Narratives, and Watchlist entries |
| `site/assets/intelligence.js`, `site/assets/intelligence.css` | Intelligence data rendering and page styles |
| `site/scanner/index.html` | Redirect to the homepage scanner |
| `site/media/` | ApexVoidX marks and hero art |
| `site/log/`, `site/story/`, `site/disclosure/`, `site/faq/`, `site/projects/` | Static site sections |
| `site/` | Complete static publish artifact |

## Two-minute demo

1. Start the local preview as shown below and open `http://localhost:8080/`.
2. Open **Oddity Scanner**. Keep **Claim check → Intelligence** selected, paste `A new battery chemistry doubles verified cycle life in independent testing.`, choose the subject and the source/corroboration assumptions, then run the scan. The result shows the heuristic grade and its check contributions; the verdict is saved to this browser's local Vault and scan history.
3. Follow **Open Oddity Intelligence** to the Intelligence page. The Verdict Vault shows the saved record. In **Add Signal**, enter a topic, observation, and source URL, then choose **Save as Draft**. Confirm it appears under Draft Signals. Drafts remain in this browser until exported; they are not published to the website.

This demo exercises local grading and persistence, not live evidence research. The scanner does not visit the supplied source URL or independently check the claim. Use **Status-log lookup** to search the bundled project records, or either X mode to open an X-hosted public search.

## Preview and checks

From the repository root:

```sh
python3 -m http.server 8080 --directory site
```

Open <http://localhost:8080/>. The scanner loads its status data from the relative path `data/status-log.json`.

Run the complete automated suite with `node --test tests/*.test.js`. Run the story-counter check with `node scripts/test-counter.mjs`. Check scanner JavaScript syntax with `node --check site/assets/console.js` and validate the status data with `python3 -m json.tool site/data/status-log.json`. The scanner interaction regressions run the shipped `console.js` against a minimal DOM VM and verify claim grading, local Vault/history persistence across restart, invalid-profile rejection, and local status-log lookup.

## Publishing

`site/` is the canonical source. To update the current GitHub Pages deployment, mirror its contents to the root of `gh-pages` and confirm the Pages build-and-deployment Actions run succeeds. Keep the two trees in sync; the repository-root `index.html` is not the Pages entry point.

Never publish private keys, recovery phrases, or full user wallet addresses. Do not promise token prices or returns. Meme coins have no utility, and buyers may lose their entire purchase.
