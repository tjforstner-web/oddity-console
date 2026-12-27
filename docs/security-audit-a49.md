# A49 — Security audit: XSS sinks, secret leakage, CSP, external origins (2026-12-27)

Scope: `site/assets/*.js` (41 hand-written source files + 10 compiled
hashed bundles), extended to adjacent hand-written JS (`site/js/`,
`site/research/js/`, `site/sw.js`) for the sink inventory, plus CSP
metas/header and external subresources across `site/`. Baseline
`6f60d1d`, suite 752/752 before changes. Prior pins: A37 CSP
consistency, A38 HTML links, A40 Netlify header CSP, A41
JS-constructed URLs, A42 head-link guard — A49 does not duplicate
their exact-policy tables. Source only; compiled bundles never
hand-edited; frozen grader untouched; no deploy/publish; rating
stays 3.8/5. Same-model audit, not independent verification.

## Findings fixed

1. **Credentialed/disguised signal source URLs accepted**
   (`site/assets/intelligence.js`): `isHttpUrl` checked only
   `protocol === "https:"`, so `https://trusted.example@evil.example/`
   (host disguise) and URLs embedding a password passed, then
   persisted to local storage and signal exports. Now https +
   hostname + no userinfo/whitespace/backslash, matching
   core-schema `parseEvidenceUrl`. The form error text now says
   https (it previously said "http or https" while http was
   rejected).
2. **Native-browsing fetch credentials implicit**
   (`site/assets/native-browsing.js`): allowlisted API fetches used
   the default credentials mode. Now `credentials: "omit"`
   explicitly (with the existing `referrerPolicy: "no-referrer"`),
   so public APIs never receive cookies even if a same-origin
   source is ever allowlisted.
3. **Uncapped prediction-ledger import**
   (`site/assets/prediction-ledger-ui.js`): the one file import
   with no size check — a crafted oversize file was fully read and
   JSON-parsed before any validation. Now the same 5 MB cap as
   history/signals/vault imports, checked before `file.text()`;
   the input also resets after import so the same file can be
   re-chosen.
4. **Last hand-written `innerHTML` sink** (`site/js/counter.js`,
   adjacent to assets): values were internal constants/numbers, so
   not a live XSS, but rendering is now
   `createElement`/`textContent` only, eliminating the sink class
   from hand-written site JS.
5. **Sensitive query parameters survived canonicalization**
   (`site/assets/competitive-engine.js`,
   `site/assets/evidence-foundation.js`): CE stripped
   token/auth/password/secret/session/credential/api-key/signature
   but not jwt/otp/csrf/pwd/bearer/cookie/passphrase/private-key;
   EF stripped no sensitive names (userinfo was already dropped by
   host-only reconstruction). Both now strip the widened set, so
   canonical URLs persisted in records/graphs/exports do not carry
   secret parameter values. Meaningful params still distinguish
   sources.

## Clean as audited (pinned in tests/a49-security.test.js, 14 tests)

- No `innerHTML`/`outerHTML` assignment, `insertAdjacentHTML`,
  `document.write`, `eval`, `Function`, `srcdoc`,
  `dangerouslySetInnerHTML`, `setAttribute('on…')` or
  `document.cookie` in hand-written site JS. Compiled-bundle sink
  counts (innerHTML 3, dangerouslySetInnerHTML 16, `__html` 9) are
  React DOM internals + head-tag children memo, index bundle only;
  a rebuilt bundle fails the pin and must be re-audited.
- `setAttribute` names in source assets are literal and allowlisted
  (aria-*, href, rel, type); data-driven hrefs stay behind the A41
  validators; every `target=_blank` in HTML/JS carries
  `rel noopener`.
- Site HTML: no inline event handlers, `javascript:`/`data:`/
  `vbscript:` URLs, iframes, object/embed, `<base>`, or form
  actions (21 pages).
- CSP: exactly one meta per page; no `unsafe-inline`/`unsafe-eval`/
  `unsafe-hashes`/wildcard/`data:`/`blob:`/`http:` sources;
  `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`,
  `form-action 'none'` everywhere. Netlify header CSP has no
  `unsafe-*` and carries `frame-ancestors 'none'`; X-Frame-Options,
  X-Content-Type-Options, Referrer-Policy and Permissions-Policy
  present.
- External subresources: no external scripts; link/img hosts are
  only Google Fonts (SSR pages) and the self canonical origin.
  SVG/CSS contain no script, handlers, `@import` or external
  `url()`. Fetch origins remain the six allowlisted APIs (A41).
- Secret leakage: no secret-shaped strings (private-key blocks,
  cloud/GitHub/OpenAI-style/Slack/Google keys, JWTs, bearer
  literals, assigned secret literals, credentialed URLs) and no
  secret-shaped filenames anywhere under `site/`.
- Message channels: no window `message` listener in source JS; the
  one BroadcastChannel and the service-worker tick listener are
  same-origin, the tick gated on owner-enabled running state;
  `sw.js` messages open clients only and has no fetch/cache
  handling.

## Limits

- Static/regex inventory: a sink assembled by runtime string
  concatenation would evade it. CSP `script-src 'self'` with
  hash-pinned inline scripts is the runtime backstop.
- `site/research/js` `h()` helper uses generic `setAttribute` by
  design; its callers pass literals/seed data. It is inventoried
  for banned sinks, not attribute names.
- Compiled bundle internals are pinned by counts/context, not
  re-audited line by line; fixing anything inside them needs a
  rebuild from source outside this repo.
- Native-browsing redirects use `redirect: "follow"` with a
  final-URL allowlist check (manual mode cannot read cross-origin
  `Location`); intermediate hops are constrained by the
  intelligence page CSP `connect-src`, not by the fetch code alone.
- No live deploy, browser, physical-device or Netlify header
  observation — deploy is out of scope. Local-storage data remains
  same-origin readable by any script the CSP allows; that is the
  accepted static-site model, not a finding.
