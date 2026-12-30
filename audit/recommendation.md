# Minimum viable boundary — recommendation (prose/spec only, not implementation)

Status: **proposed**. Nothing here is built; no file under `site/` implements
this. Independence today is by absence; adopt this smallest contract **before**
connecting any provider.

1. **ModelAdapter interface** — the only surface a provider may touch
   (contract in `docs/architecture/model-provider-boundary-audit.md` §4).
   Closed task enum owned by ApexVoidX; failure-as-data Result; caller-enforced
   timeout via AbortSignal.
2. **NullAdapter default** — always available, offline; Core Loop, grading,
   Vault, evidence and memory never call the adapter. Only explicitly
   owner-enabled assist features may.
3. **Output trust label** — every model output labelled `local-model` or
   `external-model`, untrusted candidate material entering only through
   existing evidence/provenance gates; never native reasoning, never
   auto-published, never score-affecting without the frozen process.
4. **Egress consent gate** — external kind requires per-scope owner approval
   naming exactly what leaves the browser; Vault/learning internals never
   egress; CSP `connect-src` change is part of the proposal and separately
   approved. Copy the Native Browsing allowlist pattern.
5. **CI check** — forbid provider SDKs/endpoints/keys outside the adapter
   module (the D1/D2 invariant tests are the seed); substitution test
   (ext:A → ext:B → local:X → null, zero core diff) is the acceptance
   criterion, built on a separate implementation branch after owner approval.
