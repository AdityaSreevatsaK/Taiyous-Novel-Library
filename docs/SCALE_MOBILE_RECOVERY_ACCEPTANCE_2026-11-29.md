# November 2026: Scale, Mobile and Recovery Acceptance

**Evidence boundary:** Automated checks use synthetic data and emulated Chromium, never production novels or private HF credentials. The manual real-provider sign-in was reported successful by the owner on 29 November 2026 after an Incognito Hugging Face sign-in and opening a private novel. This is user acceptance evidence, not automated live-provider testing.

## Automated stress and failure coverage

- `tests/personal-scale-gateway.test.ts` tests the shipping Cloudflare Pages personal-state gateway with **420 synthetic book IDs and 840 progress/review documents**. The first migration must enumerate all paginated sidecars with at most eight simultaneous pinned reads, preserve originals byte-for-byte and then use a single indexed read on subsequent requests.
- The same suite checks revision-safe selective PATCH on the large index, stale writes with skewed client clocks, two competing simultaneous writers, unchanged unrelated records, fail-closed behaviour above the **950-document** migration limit and refusal of corrupt/oversized indexes.
- `scripts/large_library_offline_acceptance.mjs` seeds **320 invented local books and 24 invented offline EPUBs** in an isolated 390px Chromium context against the built app, performs a bulk metadata update, checks that pending edits and cached assets survive, then opens a cached synthetic EPUB after an offline service-worker cold launch.
- The existing `scripts/browser_smoke.mjs`, `scripts/browser_sync_smoke.mjs` and isolated HF browser tests remain the sources for broader desktop/mobile, real chapter navigation and two-device conflict protocol coverage.
- These are bounded **scale and integrity regression tests**, not a production latency benchmark. A real production dataset, Hugging Face quota/rate limits and physical iOS/Android storage behaviour were not involved.

## Manual owner acceptance, still required

### Private production backup

The repository's [read-only backup runbook](PRIVATE_DATA_BACKUP_AND_RECOVERY.md) provides `capture-hf`, full SHA-256 verification and a temporary local restore drill. It needs a **dataset-scoped read-only HF token** and a separately encrypted destination outside GitHub, neither of which is supplied to this engineering session. A disposable test token must never be used for the production dataset.

On the owner's trusted computer, execute the commands in that runbook with an existing private encrypted directory. Retain the printed archive checksum separately, verify and restore-drill the archive, and securely keep an independent copy. Do not post the token, novel titles, ZIP or manifest in chat or CI. The gate remains **UNVERIFIED** until a real capture and local drill succeed.

### Physical mobile device

On a real Android Chrome or iPhone Safari device:

1. Open the production URL, sign in and confirm a private novel opens on the phone.
2. Save a chosen novel explicitly for offline reading and verify it appears under **Available offline**.
3. Install/add the PWA to the home screen if supported. Turn on aeroplane mode and disable Wi-Fi, then cold-launch the installed PWA or a new browser tab, open the cached novel, navigate chapters and confirm the reading position. Do **not** clear browser storage to test this.
4. Reconnect and verify the position survives a reload. On another signed-in device check the supported progress/review sync. Only deliberately create conflicting edits if you are happy to resolve them in the app.
5. Report the operating system/browser and any failures without sharing private text, credentials or session cookies.

**Do not mark physical-device acceptance complete based only on CI's phone-sized Chromium viewport.** Storage eviction, OS installation and network transitions differ on actual devices.

## Current operational gates

| Gate | Status / proof |
| --- | --- |
| Live Hugging Face sign-in and private novel access | **Owner-reported pass, 29 November 2026** |
| Automated scale and offline suite | **Pending CI results at authoring time; validate latest exact commit in GitHub Actions** |
| Independent encrypted production backup and successful local restore drill | **Unverified, manual secure capture needed** |
| Real mobile PWA and offline reading | **Unverified, owner-device test needed** |
| Cross-device preferences beyond progress, reviews and collections | Out of scope unless separately requested |

Recovery rule: never initialise an empty production dataset or delete private files after a missing catalogue/failed test. Retain offline copies and investigate pinned revisions. No live data mutation is authorised by this matrix.
