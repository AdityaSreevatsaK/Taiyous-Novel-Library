# Taiyou's Novel Library

> **Ecosystem note (21 November 2026):** This repository remains the independent, working **Novel Library**. The optional [Taiyou Shared Core / Personal Hub](https://github.com/AdityaSreevatsaK/Taiyous-Shared-Core) is a separate private repo and is **not** a runtime dependency or a deployed replacement. See [AI-agent rules](AGENTS.md), [ecosystem architecture](docs/ECOSYSTEM_ARCHITECTURE.md), [integration contract](docs/ECOSYSTEM_INTEGRATION.md) and [agent handover](docs/SESSION_HANDOVER_PROMPT.md). The novel app source repository is currently **public**; the novel dataset is **private**. Check each sibling repository directly for its current visibility.

A responsive, installable EPUB reader and personal novel library for desktop and mobile. The **application shell is public**, but the novels and selected synchronised personal data live in a **private Hugging Face Dataset**. EPUBs saved for offline reading stay in the browser's IndexedDB.

**Production:** https://taiyous-novel-library.pages.dev  
**Source:** [GitHub repository](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library)  
**Private storage:** `AdityaSreevatsaK/Taiyous-Novels` (not included in this repository)


## Maintainers and AI agents: canonical documentation

**Start with [`AGENTS.md`](AGENTS.md)**, then use the documents below. They consolidate the implementation architecture, source/storage boundaries, owner-approved UI design, persistent production incidents, testing and operational policy. They are maintained references; verify live repository state before relying on dated status.

| Document | Purpose |
| --- | --- |
| [AI Agent Playbook](docs/AI_AGENT_PLAYBOOK.md) | End-to-end orientation, ownership, guardrails, implementation and reporting workflow |
| [UI/UX Behaviour Contract](docs/UX_BEHAVIOUR_CONTRACT.md) | Six primary destinations, Analytics inside Master Controls, themes, Home, tags, collections, ribbons, reader layout and regressions |
| [Architecture and Data Lifecycle](docs/ARCHITECTURE_AND_DATA_LIFECYCLE.md) | Code map, EPUB/Catalogue/IndexedDB/HF paths, authentication, sync and immutable identity |
| [Testing and Release Runbook](docs/TESTING_RELEASE_RUNBOOK.md) | Commands, verification matrix, exact automatic Cloudflare deployment and release gates |
| [Operations, Decisions and Backlog](docs/OPERATIONS_DECISIONS_AND_BACKLOG.md) | Recovery procedures, known incidents, decisions and current follow-up work |
| [Product Vision and Evolution](docs/PRODUCT_VISION_AND_EVOLUTION.md) | Historical design decisions and maintainer reading order |
| [Smart Reader validation](docs/SMART_READER_VALIDATION.md) | Experimental feature status, p95/p99 evidence and explicit merge gate |
| [Project State Snapshot](docs/PROJECT_STATE.md) | Dated implementation status, release evidence and explicit unverified gaps |
| [Comprehensive Repository Audit (20 November 2026)](docs/COMPREHENSIVE_REPOSITORY_AUDIT_2026-11-20.md) | Evidence-based security, performance and correctness findings, fixes, tests and remaining risks |
| [Session Handover Prompt](docs/SESSION_HANDOVER_PROMPT.md) | Copyable brief to initialise a fresh assistant session |

**Critical:** `PROJECT_HANDOVER.md` and `STAGING.md` describe retired deployment infrastructure and remain historical only. The current application is public Cloudflare Pages with a private Hugging Face **Dataset**, not an HF Space. New agents must verify the latest SHA, open PRs and workflow status, not assume this README is live telemetry.

## Development and release status

- **`master`** is the production source branch. Verified merges deploy **automatically** to Cloudflare after successful `master` Verify + CodeQL checks. The owner has granted standing approval for routine reviewed PR merges and releases (19 November 2026); see [AGENTS.md](AGENTS.md).
- Short-lived feature/fix branches may open pull requests against `master`. The former long-lived `dev` branch was merged and deleted.
- **[PR #110](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/110)** merged on 21 November 2026 (commit `d774b9121999c15d233b144e522fee5959305cd1`). It introduced bulk personal-state retrieval and revision-safe PATCH/conflict handling. See [Project State](docs/PROJECT_STATE.md) and [Architecture](docs/ARCHITECTURE_AND_DATA_LIFECYCLE.md).
- A package version or historical branch-archive tag is not a published product release. **Do not create a `v1.0` tag or GitHub Release without the owner's explicit approval and acceptance testing.**

## Features

- **Library:** responsive bookshelf, alphabetic browsing, global/advanced search, imported and personal tags, independent named collections, and a **Trying out** shelf. Large catalogue grids use 120-book pages; ordinary title-sorted unsearched views restore their logical page on Back/reload.
- **Novel details:** synopsis, 25-chapter pages, full chapter search and jump-to-chapter, progress, optional private-dataset covers, 1–10 ratings, comments and source metadata. Personal synopsis and tag edits require confirmation.
- **Reading:** EPUB.js vertical chapter scrolling, previous/next chapter controls, resume, eight themes (Sepia, Paper, Charcoal, Midnight, Ocean, Plum, Night and Sage) via a compact header selector, typography and reading-width controls. Five quoted-dialogue appearances (Colour + italic default), edition-aware resume and local in-book search. Font stacks use locally installed or system fonts without third-party font requests.
- **Files:** import EPUB or supported novel ZIP files; download EPUBs and original ZIPs where available.
- **Offline:** installable PWA, local bookshelf management and **Save all offline**. A downloaded EPUB can be removed with ordinary confirmation only after the hosted replacement is verified.
- **Private cloud:** Hugging Face OAuth for novel imports, covers, reading progress, personal reviews and collections. Personal tags and custom summaries use the same revision-safe private notes sync; reader settings remain device-local.

For complete behaviour, see [Capabilities and offline behaviour](docs/CAPABILITIES.md). A migration converted **89 existing novel folders** to human-readable names while preserving their IDs and personal sidecar paths. The live library can contain more novels than that historical migration count. See [migration compatibility sign-off](docs/READABLE_FOLDER_MIGRATION_SIGNOFF_2026-11-14.md).

## Storage, authentication and safety

| Location | Data |
| --- | --- |
| Private Hugging Face Dataset | `data/library.json` catalogue, `data/novels/<id> - <sanitised-title>/source.epub` (historical ID-only folders remain supported), optional ZIPs/covers, and `data/personal/` progress, reviews and collections |
| Browser IndexedDB | Cached EPUBs/covers, book metadata, progress and pending local edits |
| Browser localStorage | Device preferences and selected local UI state (verify each key in code) |
| GitHub / Cloudflare Pages | Source and public app shell; **no private novels or Hugging Face credentials** |

**Sign-in:** Online production visits automatically redirect to Hugging Face when the session check confirms HTTP 401, rather than showing a disconnected dashboard. Valid sessions reconnect; errors and explicit logout show a minimal retry/sign-in state. True offline reading and local preview remain available. Hugging Face OAuth establishes an encrypted, Secure, HttpOnly server-side session; the HF token is not exposed to React. A fine-grained token entered manually is an **in-memory legacy fallback**. Verify its current permissions and write behaviour in the implementation before changing or documenting it.

**Owner mode:** A fresh-passphrase selected-novel Master Controls popup supports protected editing and Undo completion without resetting reading position. Deleting an *entire novel* or named collection requires a fresh owner session, separate Owner passphrase and exact-title confirmation. Removing just a locally downloaded EPUB **does not** require Owner mode. Full deletion remains disabled without the Owner secret.

**Novel catalogue integrity:** The production code already guards imports with revision-checked commits and refuses unsafe catalogue overwrites. The web upload limit is about **70 MiB per file / 75 MiB per request**; use the separate Storage Controller for larger archives.

**Personal sync:** PR #110 implements one bulk GET for progress/reviews/collections, read-only recovery of legacy sidecars when `data/personal/state.json` is absent (real revision-checked edits materialise it atomically), revision-checked selective PATCH and explicit conflict resolution. The disposable private-HF and two-browser acceptance runs passed for the merged change. Interactive HF consent/PKCE redirect remains outside that isolated suite, but the owner reported successful Incognito Hugging Face sign-in and opening a private novel on 29 November 2026. Do not infer that all device-local preferences or metadata are synchronised. See [scale/mobile/recovery acceptance](docs/SCALE_MOBILE_RECOVERY_ACCEPTANCE_2026-11-29.md).

**Backups:** Browser storage can be cleared or evicted. Keep EPUB/ZIP backups separately. Offline storage from the historical `dev.taiyous-personal-library.pages.dev` hostname does not transfer automatically to the permanent URL.

## Development and automated tests

GitHub Actions uses Node.js 22.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run preview
```

The [Verify novel reader](.github/workflows/verify.yml) workflow runs TypeScript/build checks, cloud gateway tests, dependency audits and Chromium desktop/mobile/offline smoke tests. Monthly Dependabot updates cover npm packages and pinned GitHub Actions. The browser suites are in `scripts/browser_smoke.mjs`, `scripts/csp_browser_smoke.mjs` and `scripts/epub_security_smoke.mjs`. The last specifically checks that crafted EPUB scripts and event handlers cannot execute. Ordinary CI uses **synthetic EPUBs and simulated cloud data**; the dedicated protected disposable HF workflow uses isolated test credentials and a uniquely named test dataset, never the owner's production novels or credentials. Passing CI does not replace real OAuth/Hugging Face integration testing.

## Production deployment

1. Agents implement on feature branches, open and review PRs, and **merge routine changes without asking again** once the required PR checks pass, unless the owner explicitly opts out.
2. After a successful `master` push-based [Verify novel reader](.github/workflows/verify.yml) run, [Auto deploy verified master](.github/workflows/auto-deploy-verified-master.yml) checks the exact current commit and successful CodeQL result, then dispatches [Deploy Application](.github/workflows/deploy-standalone.yml) with **Publish** enabled.
3. The existing guarded deployment workflow independently rechecks TypeScript, tests, production audit, build privacy and offline reader, deploys the static PWA **and** private Cloudflare Pages Functions, and verifies publicly accessible OAuth client metadata and anonymous private-API rejection.
4. Check the **completed deployment job**, then verify OAuth sign-in, desktop/mobile reading and offline PWA startup at https://taiyous-novel-library.pages.dev. A green PR or merge alone is not proof of publishing.

A manual `master` deploy with Publish enabled remains available as a **recovery fallback**, not the normal release process. Destructive dataset changes, owner/auth/permission changes, public-data exposure, and version tags/releases still require separate explicit owner approval.

The workflow uses Cloudflare secrets `CF_ACCOUNT_ID` and `CF_API_TOKEN` plus variable `CF_PAGES_PROJECT` in the inherited GitHub environment `standalone-staging` (**despite that name, this workflow publishes production**). OAuth and Owner mode need `HF_OAUTH_SESSION_KEY` and `TAIYOU_OWNER_PASSPHRASE` as documented. The previous Hugging Face Spaces are historical app deployments; **do not delete the private Hugging Face Dataset**.

Further reading: [Cloudflare operations](docs/STANDALONE_PWA.md) · [OAuth and Owner mode](docs/ACCESS_GATEWAY.md) · [Production-readiness audit](docs/READINESS_AUDIT_2026-11.md).

Additional audit notes: [Evidence-based validation of the 17 November report](docs/AUDIT_VALIDATION_2026-11-17.md).

## Current release evidence and open gates

See [Project State](docs/PROJECT_STATE.md), [Changelog](CHANGELOG.md), [security contract](docs/ECOSYSTEM_SECURITY.md) and [remediation register #128](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/issues/128).

Smart Reader [#150](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/150) remains a draft on `feature/smart-reader-formatting`. Do not merge without explicit owner post-benchmark approval. Production supports quoted dialogue only. The isolated preview uses fictional/local EPUBs, no private API. Feature head `b92cad7c01c4d115e1c00dce48bdf656c6928302` passed Verify [47639793252](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47639793252) and CodeQL [47639793233](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47639793233), including Windows Chromium/Firefox, macOS WebKit and Linux Chromium. The later 7 December and 12 December performance jobs passed the existing budgets; the 12 December main browser smoke failed on an EPUB.js navigation error. Reconciled candidate fixes early cancellation and reruns all gates. See the dated validation log; do not treat previous results as current-head acceptance. See [Smart Reader validation](docs/SMART_READER_VALIDATION.md).

V1 remains authoritative; v2 production activation and physical domain migration remain outstanding. App orchestration, catalogue position and independent revision domains are incremental, not fully closed. Bookmarks/highlights, fractional changed-edition recovery, independent encrypted production backup, owner-device acceptance, real provider revocation, distributed rate limiting, session replay prevention, sensitive personal-write policy, legacy token removal, historical credential scanning and dashboard protection verification remain open.

The dedicated disposable HF workflow has executed real isolated acceptance. A green run with a skipped-secret step is not provider evidence. Owner reported real Incognito HF sign-in on 29 November; current account-side security settings and physical devices remain unverified. GitHub About description, topics and homepage are configured. Do not change visibility or permissions in documentation work.

## Hosting maintenance

See [Cloudflare Pages deployment retention](docs/PAGES_DEPLOYMENT_RETENTION.md) for safe dry-run inventory and reviewed deletion. Scheduled maintenance never deletes automatically.
