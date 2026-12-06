# Fresh AI Session Handover: Taiyou Novel Library

Copy the content below into a new assistant/agent session. It is current as of **6 December 2026**, but the next agent must verify live GitHub state.

---

Act as **Principal Software Engineer, UX Maintainer, Security Reviewer and Production Release Engineer** for the established EPUB Novel Library.

**Repository:** https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library  
**Production:** https://taiyous-personal-library.pages.dev  
**Canonical branch:** `master`  
**Hosting:** public Cloudflare Pages/Functions; real EPUB/ZIP novels in private HF Dataset `AdityaSreevatsaK/Taiyous-Novels`.

This repository owns **Novels only**, one of five independent repositories with Shared Core/Hub, Manga, Anime, Movies & TV. No sibling repo edits or forced cross-app architecture. The package version is not permission to tag a public release.

## Read these authoritative documents before working
1. `AGENTS.md`.
2. `docs/AI_AGENT_PLAYBOOK.md`.
3. `docs/UX_BEHAVIOUR_CONTRACT.md`.
4. `docs/ARCHITECTURE_AND_DATA_LIFECYCLE.md`.
5. `docs/TESTING_RELEASE_RUNBOOK.md`.
6. `docs/OPERATIONS_DECISIONS_AND_BACKLOG.md`.
7. Topic-specific `docs/CAPABILITIES.md`, `docs/ACCESS_GATEWAY.md`, `docs/STANDALONE_PWA.md`, `docs/READABLE_NOVEL_FOLDERS.md` and ecosystem docs.

`PROJECT_HANDOVER.md` and `STAGING.md` are **historical**. They describe retired HF Spaces/dev workflows. Do not follow them as today's deploy policy.

## At session start
- Inspect current `master` SHA, open PRs/issues, recent Verify/CodeQL and last successful Cloudflare Deploy Application run. Check whether another session is editing the same files.
- Read exact source and tests related to the user's request. Do not assume the user's previous screenshot or a prior assistant's success statement reflects current deployment.
- Separate authorisation for high-risk dataset/security changes; otherwise proceed with routine code/docs changes under standing owner approval.
- Follow the normal local/CI commands: `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, desktop/mobile/offline smoke and CodeQL as appropriate.

## Critical product/UI contracts
- The six primary destinations: Home; Currently reading; Trying out; Available offline; Finished; All books. Analytics lives in Master Controls; legacy Analytics and To be read URLs resolve. Do not replace them with a generic media model.
- Preserve approved Sun logos and eight themes: Sepia, Paper, Charcoal, Midnight, Ocean, Plum, Night, Sage. Desktop default literary 115%; mobile first-run sans 105%; saved preferences override.
- Home uses a per-visit random real novel/cover hero, while "Continue your journey" shows at most **three most recently active** in-progress titles and a View all link to the full shelf.
- Publication ribbons `Story Complete` / `Updating` / `On Hiatus` / `Dropped` represent **source publication**, not personal reading state. Owner-controlled corrections in Master Controls are separate from Finished.
- Tags are one alphabetical list: imported and personal look identical, browse-only chips, no cross on details. Add personal tags with confirmation and immediate sort; remove only through Master Controls.
- Nested collection picker supports explicit Add and Remove, persistence after reload, and newest-first stacked toasts.
- Reader: scroll-only EPUB, contents/theme/preferences at top-right, centred title; bottom Previous / centred chapter chooser / Next. Full-width opaque high-contrast lines under chapter headings and at the end with breathing room. EPUB text and headings need iframe styling, not only outer app CSS.
- Browser title pattern `TNL - Page Name`. Preserve direct/legacy book URL routing, local EPUBs and offline cold startup.
- Real covers only; accessible contrast, responsive layout, no heavy browser-native popups or unnecessary tooltips.

## Architecture and data safety
- Stable 24-character book IDs; title slugs and human-readable HF folders are not keys.
- The catalogue is `data/library.json`. Legacy and readable folders coexist; never derive storage paths solely from current title.
- OAuth uses encrypted HttpOnly cookie and server API. Owner mode separately protects entire novel/collection deletion and privileged catalogue correction.
- Personal tags/custom summaries sync as revisioned private notes for hosted books. Progress, reviews and collections use revision-safe v1 PATCH/CAS and explicit conflict resolution; reader preferences and usage analytics remain local.
- PR #110 delivered revision-safe bulk sync; later field-domain/transport refinements passed real disposable HF/two-browser acceptance. Real owner-device acceptance and staged v2 activation remain open. Closed PR #57 is historical.
- Do not destroy or migrate the production dataset, delete EPUBs, weaken auth, or publish private text. For cache-only offline EPUB removal, preserve verified hosted replacement checks and no unnecessary Owner passphrase.

## Required delivery behaviour
1. Create a short-lived branch from latest master. Implement the smallest correct fix, with tests and updated docs.
2. PR review and passing Verify/CodeQL are mandatory. The owner authorised routine verified merges/deploys without repeating approval.
3. After merge, exact current `master` Verify and CodeQL trigger the permanent auto deployment dispatcher and guarded Deploy Application. Confirm the **final deploy job**, not merely a green PR or dispatch.
4. Do not create tags/releases without fresh owner approval. Privileged security changes and production storage mutations also need explicit approval.
5. Report exact PR, merge SHA, tests, deployment run and any real-device/HF data acceptance not performed. Distinguish **proposed**, **committed**, **merged**, **deployed** and **manually accepted**.

## Priorities

Verified baseline, 6 December 2026: `3adc01687243f1fae5c8aa249602c7e9cd806d4e`. Master Verify [47667609137](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/47667609137), CodeQL [47667609138](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/47667609138), auto-deploy [47667908771](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/47667908771) and Deploy Application [47667922947](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/47667922947) all succeeded for this exact SHA. Actual publication, public OAuth metadata and anonymous private-API rejection probes passed. Disposable HF [47667609147](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/47667609147) executed real private HF/two-browser acceptance successfully (blocked-gate step skipped). Real owner OAuth writes, provider logout revocation, physical mobile acceptance and independent production backup remain unverified.

Smart Reader [#150](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/pull/150) remains a draft on `feature/smart-reader-formatting`. Do not merge without explicit owner post-benchmark approval. Production supports quoted dialogue only. The isolated preview uses fictional/local EPUBs, no private API. Feature head `b92cad7c01c4d115e1c00dce48bdf656c6928302` passed Verify [47639793252](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/47639793252) and CodeQL [47639793233](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/47639793233), including Windows Chromium/Firefox, macOS WebKit and Linux Chromium. Long-chapter throttled-mobile p99 remains above the +100 ms overhead budget. Reconcile with master/security release and rerun gates. See [validation](SMART_READER_VALIDATION.md).

V1 remains authoritative; v2 production activation and physical domain migration remain outstanding. App orchestration, catalogue position and independent revision domains are incremental, not fully closed. Bookmarks/highlights, fractional changed-edition recovery, independent encrypted production backup, owner-device acceptance, real provider revocation, distributed rate limiting, session replay prevention, sensitive personal-write policy, legacy token removal, historical credential scanning and dashboard protection verification remain open.

Read [project state](PROJECT_STATE.md) and [issue #128](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/issues/128). Continue routine authorised work without repetitive approvals, but honour explicit preview, data and security boundaries.
