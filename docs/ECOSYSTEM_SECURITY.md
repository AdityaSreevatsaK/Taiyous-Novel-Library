# Novel Library Security Boundaries in a Multi-App Ecosystem

## Public vs private
The Novel Library source repository and Cloudflare app shell are currently PUBLIC. The uploaded HF dataset `AdityaSreevatsaK/Taiyous-Novels` is PRIVATE. Each sibling repository manages its own visibility. Source privacy alone is not a data access control, and private source does not imply a private deployed site.

## Protected data
Private novels (EPUB/ZIP), verified covers, personal progress/reviews/collections, HF OAuth sessions, Owner mode, local offline copies and cached metadata. Do not place any of these in Shared Core or parent Hub. Never embed private tokens or signed URLs in a static build or `VITE_*` variable.

## Authentication
Cloudflare Pages Functions implement same-origin OAuth/session and owner verification. Their Secure HttpOnly cookies do not work across different `pages.dev` app origins simply because both sites belong to the same person. No common SSO currently exists. Do not broad-scope cookies, weaken CSRF or expose session tokens to browsers for convenience.

## Owner/destructive operations
Server-verify owner rights for full-novel deletion. Require exact-title confirmation, validate cloud ownership, preserve a revision-safe backup and never delete the whole dataset. Offline-copy deletion remains separate from source deletion. Collection removal must not cascade to novels.

## Imports and external media
Reject dangerous EPUB/ZIP contents, path traversal, decompression bombs and malicious HTML/JS, and avoid public arbitrary fetch/proxy endpoints. Only user-authorised content; no paywall bypass or protected-site scraping. Covers must be genuine source media when represented as such.

## Operational risk
Existing `verify.yml` and verification-gated `deploy-standalone.yml` (automatic dispatcher plus manual recovery) check build, offline behaviour, CSP and production privacy. Preserve these checks. Development-dependency advisories are separately tracked; do not disable safeguards to hide issues.

## Incident response
Stop writes, isolate the affected deployment, revoke/rotate secrets, inspect public build artifacts and git history, restore private data from verified backup, notify owner of exact scope and document postmortem. Do not force-rewrite production history without consent.

## Future cross-media service
An aggregator would need independent authorisation, least-privilege scopes, consent, audit trail, encrypted transport and minimal previews; do not assume access to the Novel HF dataset gives permission to copy it to Manga/Anime/Movies storage.

## Public endpoint hardening (December 2026)
Private function responses carry no-store, nosniff, HSTS, deny framing, restrictive CSP and same-origin resource policy. Owner, metadata, delete, publication and personal JSON requests enforce streamed UTF-8 byte budgets even if Content-Length is absent. OAuth sign-out requests provider revocation for only the current sealed app credentials using the documented HF credential revocation API (https://huggingface.co/docs/hub/security-tokens), clears session/flow/owner cookies even on failure, and reports an unconfirmed remote revocation. The isolated provider/browser suite tests revocation without touching real credentials. Provider revocation may notify the owner by email. No account-wide token revocation, backup deletion or permission changes. Existing offline copies remain intentional. Distributed rate limiting, a server-side session registry, sensitive personal mutation policy and independent production backup remain separate work; do not claim these are solved by cookie clearing or UI gating.

Deployment hardening: both publishing workflows install a fixed Wrangler release outside the artifact directory before credentials are supplied; Cloudflare secrets are scoped to the actual publish step. The trusted preview publisher rejects symlinks, hidden/config/package files, executable Pages workers and functions in the static artifact. After a production publication, a credential-free probe checks the public shell and anonymous GET/POST requests to all private routes. It sends no real IDs or valid mutations and records status only. The fixed CLI version reduces drift but is not a fully pinned transitive toolchain. Cloudflare account-side rate limits and environment protection remain unverified.

Hosted deletion now removes the selected novel's progress/review records from the active v1 materialised index in the same revision-bound commit as catalogue and sidecar deletion. Missing legacy index does not trigger migration; unreadable/malformed index blocks deletion. No historical data is rewritten and the staged read-only v2 preview is not the active authority. Tests use synthetic records only. Existing orphaned records and stale-device resurrection need a separate recovery policy.

OAuth revocation uses manual redirect handling because the existing Workers compatibility date (2026-11-10) predates support for redirect:error. Only HTTP 202 is accepted; redirects are never followed. HTTP 202 acknowledges the provider request, not independent proof that a token existed or was invalidated. See https://developers.cloudflare.com/workers/configuration/compatibility-flags/#reject-redirects-in-fetch and https://huggingface.co/docs/hub/security-tokens.

Verified 6 December 2026: production commit `3adc01687243f1fae5c8aa249602c7e9cd806d4e`, [Deploy Application 47667922947](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47667922947), actual production publication and anonymous private-API denial probe passed. [Disposable HF 47667609147](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47667609147) executed real isolated HF/two-browser acceptance. These checks do not constitute exhaustive penetration testing or real owner logout, account security configuration, historical credential scan or production backup acceptance. See [Project State](PROJECT_STATE.md).
