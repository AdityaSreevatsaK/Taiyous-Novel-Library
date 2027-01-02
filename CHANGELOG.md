# Changelog

## Unreleased

- Reader: reload, browser Back and signing in again resume the saved position; a chapter link opened on purpose still opens that chapter. An inexact position is no longer saved while the exact one is being opened.
- Reader: Next and Previous reach files missing from the contents list, chapters that share a file, and files with the same name in different folders. Arrow keys and Escape work after clicking in the book, and the chapter picker takes and returns focus.
- Offline: reconnecting after an offline start keeps the reader open, also when the sign-in has expired or the server cannot be reached.
- Sync: the reading position is uploaded when you leave the reader or hide the page, as well as every minute. Completing a Trying out novel also synchronises its shelf.
- Sign-in: a Hugging Face timeout, rate limit or server error during renewal returns HTTP 503 and keeps the session; a refused renewal still returns 401.
- Library: Start reading and Save offline show progress, one EPUB download is shared, and leaving cancels a pending open. Importing a hosted novel stores its EPUB on the device. Sort and shelf search survive Back, and an unknown novel link says so.
- Reader: a chapter that fails to open now offers Try again and Back to chapter. Escape closes Contents and Appearance.
- Sign-in: an expired session shows a slim Sign in again notice without closing the reader or library; HTTP 403 is still reported as a permission problem.
- CI: upload the checked production build before installing browser test tooling, pin Wrangler in Verify, and check the exact `img-src` photo source.
- CI: move setup-node to v7.2.0 (Node 24 action runtime) with automatic package-manager caching off. The Cloudflare retention plan now reports the source, environment, stage, status and age of a deployment it stops on; it still fails closed.
- CI: the Cloudflare retention plan accepts an `idle` deployment only when Cloudflare explicitly marks it as skipped, and always keeps it. Later plan runs passed, but their logs show only totals, so the cause of the original stop remains a hypothesis.
- CI: update the CodeQL action to v4.39.7 (#183).
- Dependencies: 33 npm minor and patch updates, including `@huggingface/hub` 2.19.0 (#184).

## 20–21 December 2026 - verified delivery (not a tagged release)

- #172: consolidated agent onboarding, architecture, current state and coordination duty.
- #173: seven-day diagnostic/deployment retention, redundant upload removal and PR supersession. First live cleanup deleted 61 artefacts and 62 cancelled historical runs; final inventory verification failed on concurrent pagination. See [housekeeping](docs/ACTIONS_HOUSEKEEPING.md).
- #175: optimise personal refresh using a session-scoped validated snapshot, immutable revision checks and changed legacy file batches; stop failed batch workers before retry and coalesce rapid foreground events. No new persistent data or migration. Exact deployment and disposable HF verification passed; see [Project State](docs/PROJECT_STATE.md).
- #174: bounded inventory retry, deleted-ID absence checks and removal of redundant workflow-edit triggers; merged and live apply verified. See [housekeeping](docs/ACTIONS_HOUSEKEEPING.md).

## 20 December 2026 - merged and deployed changes (not a tagged release)

See [Project State](docs/PROJECT_STATE.md) for audited SHA and master deployment/provider evidence. Real owner sync and device acceptance remain unverified.

- #167–168: shared cloud controls, full tag visibility, grouped failures and verified same-revision acknowledgements.
- #169: bounded legacy writes, idempotent acknowledgement, linear validation and alphabetical Tags.
- #170: settle genuine gallery and matching text/actions together; late images cannot replace chosen slots during a Home visit.
- #171: pinned bounded legacy reads, two-attempt retry, complete coverage and distinct catalogue/personal-sync status. Updated browser regression to exercise new protocol.

## 7–19 December 2026 - delivered changes

- Enable existing sorting options on tag, author, collection and global-search result pages; apply the selected sort to the full filtered list before pagination.

- Direct Hugging Face sign-in on online production entry, replacing the disconnected dashboard; distinguish provider failure from HTTP 401, bound automatic redirect attempts, retain offline and local-preview behaviour, restore local routes on successful login.

- Fix personal data recovery when a valid legacy bulk GET is followed by a failed index bootstrap: reads never require a write. Pause automatic refresh after failures; explicit retry/new session resumes it. Add synthetic fresh-origin and bounded retry regression coverage.

- Compact shared theme selector on library, novel details and reader headers: current swatch/name, explicit two-step choice, focus restoration, outside dismissal and responsive palette grid. Preserve all eight IDs and device preferences. Browser regression coverage includes theme persistence and menu geometry.

- #161: production hostname migration to `taiyous-novel-library.pages.dev`, exact Pages identity, OAuth, gateway, preview and retention guards; verified publication 13 December.

- Reading-first split-screen novel details (701–1100px): synopsis, tags and comments before chapters, with bottom-aligned novel management; preserve phone and full-width desktop layouts. Add breakpoint geometry regression checks.

- Separate mobile import and return-to-top floating controls; add a theme-aware, referrer-free Back to Taiyou Hub link to library/details footers, leaving the immersive reader unchanged.

- Theme-aware glowing native scroll spine for the library, EPUB reader and nested controls; eight palettes, static gradient, standard browser fallback and system high-contrast behaviour. No reading-position or data changes. Added desktop/mobile browser regression assertions.

## 6 December 2026 - verified master delivery (not a tagged release)

Verified baseline, 6 December 2026: `3adc01687243f1fae5c8aa249602c7e9cd806d4e`. Master Verify [47667609137](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47667609137), CodeQL [47667609138](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47667609138), auto-deploy [47667908771](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47667908771) and Deploy Application [47667922947](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47667922947) all succeeded for this exact SHA. Actual publication, public OAuth metadata and anonymous private-API rejection probes passed. Disposable HF [47667609147](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47667609147) executed real private HF/two-browser acceptance successfully (blocked-gate step skipped). Real owner OAuth writes, provider logout revocation, physical mobile acceptance and independent production backup remain unverified.

- [#138](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/138): 5,000-member collections subject to byte limits; [#144](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/144): 25 chapters per details page.
- [#145](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/145): extracted deterministic collection edits; [#146](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/146): separate catalogue/cloud/notes/progress type contracts, no storage migration.
- [#147](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/147): 120-book catalogue pages, logical page restoration for ordinary title-sorted unsearched views on Back/reload.
- [#148](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/148): five quoted-dialogue appearances, Colour + italic default, eight theme-specific colours and source-CFI preservation.
- [#149](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/149): wait for authentication/catalogue bootstrap before opening hosted bookmarks.
- [#152](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/152): selected-novel protected editor, shared with Master Controls; fresh passphrase every opening.
- [#153](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/153): protected Undo completion without resetting cursor, consistent hero action typography/icons, remove routine saved captions.
- [#154](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/154): bounded JSON, logout credential-revocation request and cookie clearing, private-response isolation, atomic personal-index deletion, deployment credential isolation and live anonymous probes.

Static preview infrastructure [#151](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/151) was delivered; Smart Reader [#150](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/150) subsequently merged on 14 December as owner-approved opt-in. See [validation](docs/SMART_READER_VALIDATION.md).

## Historical candidate versions (retired Space-era records)

These entries describe historical candidates, not current Cloudflare production or published GitHub releases.

## v1.0.4 — Private Space cloud connection compatibility

- Replaced OAuth redirects that require direct `.hf.space` access with a fine-grained private-dataset token prompt.
- The dataset token exists in memory only. No persistent browser token storage, backend or Space secret.
- Retained the private Space, private dataset, existing reader, local progress, novel ZIP/EPUB imports, and cloud catalogue.
- Uploads still require live verification on Hugging Face; this change removes the known private-Space login redirect blocker.

## v1.0.3 — Hugging Face OAuth redirect fix

- Removed the `window.open('', '_blank')` blank-popup sign-in approach, which can return `null` inside embedded Spaces even while a blank tab appears.
- In embedded mode, provide a real top-level link to the Space instead of attempting OAuth inside an iframe.
- In standalone mode, use a same-tab `oauthLoginUrl()` redirect, keeping the OAuth PKCE verifier and callback on the same origin.
- Keep all existing reading features, storage keys and cloud upload APIs unchanged.
- README updated for **free prebuilt Static Spaces** by removing the paid `app_build_command`.


## v1.0.2 — Scoped XML parser security remediation (candidate)

- Confirmed v1.0.1 passed 20 unit tests and built successfully on Windows.
- Added `overrides.epubjs.@xmldom/xmldom = 0.8.15` to avoid the reported vulnerabilities in older XML parsers, without forcing a breaking EPUB.js upgrade.
- The override requires fresh install, test, build, production audit, and real-browser EPUB reading smoke checks on Windows before publication.
- No application logic, browser storage keys, novel data, chapter navigation, or cloud integration code changed.


## v1.0.1 — Fix Vite/Vitest build configuration (candidate)

- Fixed the reported TypeScript TS2769 build error caused by `vite.config.ts` importing `defineConfig` from `vitest/config` while different Vite versions were present.
- The production build uses `defineConfig` from `vite`; Vitest has its own `vitest.config.ts`.
- No changes to library data, reader behaviour, cloud upload code or browser storage keys.
- **Pending validation:** Full `npm test`, `npm run build`, `npm audit` and live Hugging Face OAuth/upload checks on Windows.


## v1.0.0 — Private hosted novel catalogue (candidate)

- Introduced an optional private Hugging Face Dataset as the common `data/` folder.
- Added cloud repository configuration and OAuth PKCE sign-in on the library dashboard.
- Added persistent remote upload for ZIPs and their extracted EPUBs with an indexed `data/library.json` catalogue.
- Added catalog refresh and on-demand download of hosted EPUBs to local IndexedDB.
- Preserved all v0.7.0 reader features, local books, tags, appearance and progress.
- Prevented misleading hosted-book deletion; actual remote deletion is deferred.
- Added detailed instructions and privacy guidance.

**Status:** Source implementation is complete, but full build and live cloud testing remain pending.

## v0.7.0
- Dedicated searchable novel chapter list and direct chapter jumping.
- Previous reading-space, styling, metadata, genres, personal tags and empty-placeholder fixes retained.

## Documentation maintenance

- 12 December: corrected ecosystem visibility guidance and exact-commit publication evidence.
- 20 December: reconciled current contracts, historical evidence and AI agent onboarding against deployed #171 baseline.
