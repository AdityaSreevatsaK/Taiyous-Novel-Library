# Testing and Release Runbook

Last reconciled: 21 November 2026. Confirm current workflow files and latest run conclusions before each release.

## Local development

CI uses Node.js 22. Install from the lockfile and use package.json scripts:

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run preview
```

Build performs TypeScript project compilation, Vite production bundling, icon generation and offline asset generation. Avoid casually rewriting the lockfile.

## Verification workflow

.github/workflows/verify.yml runs on PRs to master and pushes to master. Inspect the live workflow for exact steps. It currently includes TypeScript/Vitest, production build and privacy checks, OAuth metadata and fail-closed API checks, Pages Functions compilation, CSP/security headers, production dependency audit, Chromium desktop/mobile/offline smoke, simulated two-context sync/conflict checks, failed-chapter recovery and expired sign-in checks (`scripts/reader_recovery_browser.mjs`), resume, reconnect and reading-order checks (`scripts/reader_resume_browser.mjs`), CSP and hostile EPUB security checks, and public OAuth metadata diagnostics.

CodeQL is separate. A green Verify alone does not mean CodeQL passed.

The offline browser smoke waits for the observable service-worker controller with a bounded 12-second timeout, rather than relying on a one-shot controllerchange event. The subsequent offline reload and fresh offline launch remain mandatory; a missing controller still fails verification.

### Automated isolated OAuth browser acceptance (mock provider)

The normal Verify workflow executes `node scripts/isolated_oauth_browser_acceptance.mjs` against **shipping Cloudflare Pages Functions** running in a temporary local Wrangler Pages HTTPS environment. A narrowly pinned, short-lived self-signed certificate is trusted only by its isolated browser. The temporary test copy replaces only the public origin, private dataset identifier, Hugging Face token API base URL and authorisation redirect target, all verified by exact-string guards. The permanent application source, production Cloudflare environment and private novel Dataset are untouched.

Chromium follows the shipping `/api/oauth/login` redirect across browser origins to a **temporary certificate-pinned HTTPS mock consent provider** on loopback, in place of the real HF authorisation service. A separate loopback-only HTTP token/identity fixture validates one-time authorisation codes, PKCE S256 verifier/challenge matching and client/redirect identity, then simulates access token, whoami and private-dataset responses. Positive coverage checks the encrypted Secure/HttpOnly session and protected `action=session`, reload persistence, CSRF-resistant logout and sign-out. Negative coverage checks mismatched state, denied consent, invalid PKCE, missing scope, unrelated owner and inaccessible synthetic dataset. No production HF token, novel, or data migration is involved.

**Evidence boundary:** this is a genuine browser + Pages Functions protocol test with a *simulated HF provider*. It does **not** exercise the external Hugging Face live consent application, registration/CIMD acceptance, real authorisation-code exchange, or a credentialed production login. Those remain a separate owner-driven, non-destructive manual acceptance gate. Do not report a green simulated test as full provider-interactive OAuth acceptance.

## Personal-state integration acceptance

PR #110 merged on 21 November 2026. It added bulk personal-state retrieval and revision-safe PATCH. Coverage includes:
- Indexed state uses one bulk GET; legacy state uses revision-pinned inventory and bounded GET batches (ten paths maximum, two concurrent browser batches). No speculative per-ID waterfall.
- Non-destructive immutable-revision bootstrap from existing v1 sidecars.
- Preserve legacy records and complete paginated enumeration; reject incomplete batches and changed revisions before reconciliation. Exercise 61+ legacy records, indexed fast path, two-attempt failure budget and read-only recovery.
- Payload validation, selective PATCH, stale revision rejection and compare-and-set races.
- Two isolated authenticated browser contexts against shipping Pages Functions locally over HTTPS and a disposable private HF dataset.

Opt-in workflow: .github/workflows/verify-hf-disposable.yml. It requires a dedicated HF_DISPOSABLE_TEST_TOKEN permitted to create/delete disposable private datasets. Never substitute the production dataset token. The helper creates a unique dataset and deletes only that dataset. Inspect the workflow and scripts before execution; a green run is not evidence if the token was absent or the integration step skipped.

Evidence recorded for PR #110:
- [Verify/browser suite](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/44919301096)
- [CodeQL](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/44919301039)
- [Disposable private HF integration](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/44921602074)
- [Two-browser acceptance](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/44924684751)

The two-browser acceptance did not exercise Hugging Face interactive consent/PKCE redirect. It validates the authenticated-session boundary after two independent encrypted sessions were established. Keep this distinction explicit.

## Independent private backup and local recovery

The [private-data backup runbook](PRIVATE_DATA_BACKUP_AND_RECOVERY.md) covers a read-only, immutable-revision HF snapshot, byte-wise SHA-256 checks and a purely local restore drill. It contains no remote upload or deletion actions. The normal Verify workflow runs all standard-library backup/restore tests on synthetic EPUB/catalogue/personal-state fixtures, including corruption and unsafe ZIP inputs. **A green synthetic test does not prove an independently stored, restorable production backup exists.** Obtain and verify that separately before any destructive data operation.

## Scale, mobile and remaining manual acceptance

[Scale/mobile/recovery acceptance matrix](SCALE_MOBILE_RECOVERY_ACCEPTANCE_2026-11-29.md) records the 840-synthetic-record gateway tests (pagination, bounded concurrency, migration/index, 950-record fail-closed limit, CAS races), and a separate 320-book/24-cached-EPUB mobile Chromium offline cold-start and integrity test. Both run in normal Verify, with no production credentials or private files. The real HF login was accepted by the owner on 29 November using an Incognito session and an opened private novel. Physical-device mobile checks and actual independent production archive verification are **not** replaced by simulated CI.

## Release process

1. Work from a short-lived branch based on latest master.
2. Run relevant local tests and review the full diff.
3. Open a PR; require Verify and CodeQL success on the proposed change.
4. Routine verified merges/deployments are covered by standing owner authorisation. Merge only after required checks pass.
5. After merge, verify current master SHA and push-based Verify and CodeQL runs for that exact SHA.
6. Confirm auto-deploy-verified-master.yml dispatched the guarded deployment for the same SHA.
7. Confirm the final Deploy Application workflow completed successfully. Dispatch, build or merge alone is not deployment proof.
8. Where possible, inspect the public app and OAuth metadata. Record sign-in or real-device paths not manually exercised.

Never force-push, bypass checks or create one-shot release workflows. Do not publish a version tag/GitHub Release without explicit owner approval.

## Sync, storage and security change self-review

Before merging a PR touching private state, storage, recovery or security, record in its description:

- Data-loss and partial-failure paths; immutable identity, CAS and legacy-client invariants.
- Offline/reconnection and competing-edit behaviour, including what remains pending or conflicted.
- Migration and rollback compatibility, independent backup requirement and whether production data would be changed.
- Exact PR head SHA and required Verify/CodeQL results; after merge, record the separate master SHA, deployment job and manual acceptance status.
- Evidence gaps (physical devices, real provider, private backup) and any separate owner approval required.

This is a recorded self-review, not a substitute for required checks or an independent review when available.

## High-risk operation boundaries

Routine code/documentation PRs and verified deployments are pre-authorised. This does not authorise production HF dataset/catalogue/sidecar mutation or migration, bulk source EPUB/cover deletion, OAuth/Owner permission changes, publication of private data, release tags/GitHub Releases or sibling-repository changes. Obtain explicit approval, verify independent backup and test in non-production first.

## Manual acceptance matrix

| Area | Checks |
| --- | --- |
| Anonymous | Public shell loads; private APIs/data remain denied |
| Authenticated | Session and private catalogue load; no token in browser bundle/logs |
| Reader desktop/mobile | Correct chapter, theme, typography, controls, end marker and no clipping |
| Home | Current featured cover and latest-three reading shelf |
| Tags/collections | Add/remove semantics, alphabetical tags, nested membership and reload persistence |
| Offline | PWA cold start and cached EPUB after disconnect; do not remove only copy |
| Sync | Competing edits, explicit conflict resolution, offline reconnect and second-device recovery |
| OAuth | Automated mock-provider browser redirect/callback/state/PKCE/session/logout plus separate real Hugging Face consent, owner permission and protected catalogue login on a non-destructive manual path |

## Failure triage

- Type/build/test: fix root cause; never disable regression.
- Browser: inspect assertion, viewport, URL, console/network and artefacts; do not paper over real behaviour.
- OAuth metadata: check status, Content-Type, client ID, redirect URI, Pages routing and Cloudflare Access.
- CodeQL/dependency: inspect advisory and dependency path; keep gates fail-closed.
- Offline: distinguish service-worker shell cache from IndexedDB EPUB cache and remote API.
- Deploy: inspect exact SHA, final deploy job and public endpoint; failed/unknown deploy is not a release.
- HF inconsistency: stop writes, inspect immutable revision/tree, preserve copies and obtain approval before repair mutations.

See docs/ISOLATED_TWO_BROWSER_ACCEPTANCE.md and docs/HF_DISPOSABLE_INTEGRATION.md for provider test detail.

### Catalogue scale benchmark

Verify runs `scripts/large_library_benchmark.mjs` against the compiled application using independent synthetic IndexedDB fixtures of 500, 1,000 and 5,000 novels. It checks complete catalogue rendering, last-title search and canonical detail navigation, logs seed/render/search/navigation elapsed milliseconds and DOM count, and publishes JSON as `catalogue-scale-benchmark`. Measurements are CI-host observations, not physical mobile latency targets or authenticated HF performance. Route construction uses a per-catalogue index preserving legacy slug collisions; cached IDs and selected collection membership use sets. The historical full-grid baseline is superseded by bounded pagination below.

### Bounded catalogue rendering

Library grids render at most 120 matching novels per page. The existing full-catalogue search, sort, filters, direct links and total counts remain authoritative. Explicit Previous/Next and page selection controls are available above and below larger grids; changing the view/search/sort resets to page one, while background updates clamp the current page. Scale benchmarks now verify the exact first-page cap, total catalogue count, navigation to the final page and last-title search/detail navigation. Compare DOM count and latency against the previously recorded full-grid benchmark; these are synthetic CI measurements only.

### Conflict and offline acceptance hardening

Background reading retries skip unresolved conflicts and cannot acknowledge a record while an explicit comparison/confirmation is active. Explicit conflict resolution holds the refresh lock and verifies that the displayed local edit and conflict revision did not change during confirmation. Offline shell registration starts immediately; the worker still verifies complete shell installation. The scale smoke waits for verified first-load control before reloading and retains true offline cold-start/read assertions. The disposable runner reports v2 staging independently of the two-browser result but fails the overall gate if either fails. Diagnostics are synthetic-only and exclude credentials.

### Browser toolchain isolation

CI installs browser-only tools into a separate temporary npm project using `scripts/install_browser_test_tools.sh`. The application dependency tree remains the exact `npm ci` tree; only Playwright and Wrangler entry points are linked for existing acceptance scripts. This prevents an unrelated registry resolution of newer application Babel dependencies from replacing the verified lockfile tree. Browser and provider assertions remain mandatory.

Ordinary title-sorted, unsearched catalogue views retain their selected logical page in the current browser history entry. Back from a novel and reload restore that page when the route matches, clamped against the current catalogue. No search terms or novel data are added to history. Synthetic scale tests exercise the final page, detail navigation and Back. Pixel-level scroll restoration and non-default search/sort restoration are separate work.

### Allowlisted static feature previews

Deploy Design Preview supports only allowlisted static design/Smart Reader targets. Builds/tests run without publishing credentials; trusted publishing maps exact target names to non-production aliases. No private API, production session or private EPUB included. Smart Reader #150 is merged and opt-in; isolated preview and performance jobs remain useful for future changes. Inspect live branch conditions and run applicable functional, CFI, cross-browser and latency tests rather than assuming ordinary master CI covers branch-specific benchmarks. Preview success is not production approval.

## Security release and experimental performance gates

See [Project State](PROJECT_STATE.md) for exact master Verify, CodeQL, production publish and real disposable HF execution evidence. The public API probe (`scripts/public_api_security_probe.mjs`) uses no credentials, real novel IDs or valid mutation payloads. It checks anonymous denial, cache headers and public shell CSP after publishing. The deployment CLI is fixed and installed without publishing credentials; reject non-static preview artefacts. For Smart Reader, record p50/p95/p99, exact baseline/head, fixtures, raw samples and cross-platform matrix; [latest benchmark](SMART_READER_VALIDATION.md) does not clear the long mobile tail gate. A preview/benchmark pass is not owner merge approval.

## Cloudflare deployment retention

Use the [retention runbook](PAGES_DEPLOYMENT_RETENTION.md). The maintenance workflow is separate from deployment and uses a reviewed exact inventory fingerprint; only manual apply can delete, without force. Do not deploy or roll back during apply.

## GitHub Actions cost and storage

See [Actions housekeeping](ACTIONS_HOUSEKEEPING.md). Verify and CodeQL cancel superseded checks for the same PR only; master pushes retain exact-SHA gates. Synthetic catalogue measurements stay in logs and summaries, not duplicated ZIPs. Deployment handoffs, preview packages and specialised diagnostics retain seven days; validation-only deployment runs no longer upload an unused build. Keep independent deployment validation, private provider tests and security scans mandatory. Cloudflare deployment cleanup is separate.

### Incremental personal-state acceptance

Verify initial legacy batch coverage, same-revision single GET, changed-revision changed/new-file-only reads, removed-path complete inventory, missing blob-hint fallback, indexed conditional response, invalid/unauthenticated unchanged response rejection, failure drain before snapshot restart, and rapid focus/visibility no-refetch. Confirm no cache reuse across repository/session identity and no persistent remote snapshot or bootstrap write. Keep read/write CAS and failure-pause tests. Real owner request counts and latency are separate from synthetic evidence.

#175 executed real disposable integration and exact production publication; see [Project State](PROJECT_STATE.md) for evidence. For documentation-only PRs use the normal mandatory Verify/CodeQL flow; never claim an untriggered provider workflow ran. Keep [Actions housekeeping](ACTIONS_HOUSEKEEPING.md) status and private coordination current.

Manual Smart Reader static preview builds the dispatched master revision after #174; automatic preview publication remains restricted to successful allowlisted feature-PR verification. Cloudflare retention runs weekly or manually; workflow edits no longer start a second provider inventory. Verify merged-head execution before marking these changes active.
