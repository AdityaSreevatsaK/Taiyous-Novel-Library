# AI Agent Instructions: Taiyou's Novel Library

These rules apply only to this repository, the production EPUB/novel library. They do not authorise changes to Manga, Shared Core, Anime, Movies & TV, or Storage Controller repositories.

## Mandatory dynamic project-state preflight (EVERY substantial task)

Before implementation, investigation, review or documentation, establish live evidence. This file, old PRs, prior agent claims and dated status snapshots are not live telemetry.

1. Identify the exact repo, user scope and risk class. Read this file, README, Project State, Architecture, UX, Testing/Release, Operations and applicable topic contracts.
2. Establish live Git state: identity/visibility, default branch, remote master, current branch and HEAD. In local checkouts run `git status --short --branch`, `git remote -v`, `git fetch --prune`, `git rev-parse HEAD origin/master`, `git log --oneline -15`, and inspect staged/unstaged diffs. Preserve user changes. Connector-only sessions must inspect repository/ref/commit/PR data and explicitly state no local working tree was inspected.
3. Inspect recent commits and changed paths, open PRs/issues (including #128), branch heads and overlapping work; reuse appropriate active PRs. Confirm exact-SHA Verify, CodeQL, relevant provider integration, dispatcher and final Deploy Application job. Identify superseded or failed releases.
4. Trace actual source, imports/call sites, types, stored schemas, runtime configuration, dependencies, tests and workflows. Read package.json/lockfile and CI commands before changing them. Check actual behaviour; do not infer it from a filename, PR title or unrelated green test.
5. Classify each relevant capability as **Implemented**, **Partially implemented**, **Planned**, **Deprecated/historical**, or **Unknown/unverified**. Separately record candidate/merged/deployed state and evidence scope (synthetic, isolated real provider, owner-reported, physical-device). Staged code and previews are not active production functionality.
6. Resolve contradictions: current code/tests establish implementation, exact deployment/runtime evidence establishes live behaviour, approved UX/security contracts establish intent. Historical docs/conversations supply rationale, not current truth. Investigate gaps; never invent success.
7. Set acceptance criteria, implement a focused change from current master, review diff, run checks, and reconcile the relevant current docs in the same PR. Maintain Project State as the single dated status inventory and changelog as change history. Avoid repetitive status copies.

If GitHub, local runtime, secrets, private HF data, Cloudflare telemetry or owner devices cannot be accessed, state what was not inspected. Never claim a working-tree, production, backup or real-device check that did not occur. Continue routine approved work without repetitive approvals; stop only the specific unsafe action.

## Project identity and boundaries

- Repository: https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library
- Production origin: https://taiyous-novel-library.pages.dev (verified publication on 13 December 2026).
- Production source branch: master.
- App shell/source: public. Novel data: private HF Dataset AdityaSreevatsaK/Taiyous-Novels.
- Hosting: Cloudflare Pages + Pages Functions. HF Spaces are historical, not production hosting.
- This is a novel/EPUB product, not a manga-page reader or generic media app.
- Novel data, immutable IDs, EPUB/ZIP assets, progress, reviews, collections and offline copies are valuable user data.

## Product vision and durable requirements

Provide a polished, responsive, installable personal web-novel library with a real EPUB reading experience, reliable chapter/progress navigation, metadata and cover discovery, collections, personal ratings/reviews, offline reading and private cloud access.

Preserve these principles:
- Reading and publication status are different. A user's Finished state must never be inferred from Story Complete. On Hiatus, Updating or Dropped must not become Finished automatically.
- Stable 24-character novel IDs are identity. Human-readable folders/slugs are not identity; legacy ID-only folders remain supported.
- Local offline EPUBs, cloud EPUBs, public app-shell cache and private HF data are separate stores with separate deletion rules.
- Actions should be explicit and reversible where possible. Distinguish pending from confirmed persistence.
- Protect long-form reading, real covers, responsive layouts, accessibility, active theme IDs and user preferences.
- Online production startup redirects confirmed unauthenticated visitors directly to HF OAuth; no dummy library before sign-in. Preserve real offline reading, local test mode, callback failures and redirect-loop protection.
- Keep catalogue and personal-state loading efficient. Do not issue speculative per-novel requests when a bulk snapshot is available.

See docs/UX_BEHAVIOUR_CONTRACT.md for detailed UI rules.

## Architecture and stack

The app uses React 18, TypeScript, Vite, EPUB.js, JSZip, idb/IndexedDB, Hugging Face Hub APIs, Cloudflare Pages Functions and Vitest. CI uses Node.js 22. package.json and package-lock.json are authoritative for exact versions.

Main areas: src/App.tsx (orchestration); src/components/ (UI); src/lib/ (routing, catalogue/import, EPUB chapters, storage/offline, cloud, personal sync, collections, tags and status logic); functions/api/ (same-origin APIs); functions/_lib/ (server-side OAuth, validation, personal state); public/ (PWA assets); scripts/ and tests/ (build and regression harnesses); .github/workflows/ (verification, security, deployment and disposable integration).

The app shell is public. OAuth tokens and owner credentials remain server-side. HF dataset access is authenticated and server-enforced. Owner authorisation is separate from ordinary sign-in.

## Personal state and current feature boundaries

Read [architecture](docs/ARCHITECTURE_AND_DATA_LIFECYCLE.md), [Project State](docs/PROJECT_STATE.md) and [issue #128](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/issues/128). #110 established v1 CAS; #164, #167–169, #171 and #175 superseded original bootstrap, acknowledgement and request budgeting. Do not reintroduce automatic bootstrap writes, unbounded legacy scans, per-missing-ID requests, blind retries or timestamp-based conflict resolution. Keep pending records until confirmed; incomplete snapshots cannot imply deletion. V2 is staged, not production authority. Preserve #175's session-scoped validated snapshot, authenticated immutable-revision check, optional path/OID reuse and safe fallback; never use OIDs as write CAS revisions. Verify cold, unchanged and changed request counts, focus cooldown and failure drain before changing sync.

Smart Reader #150 is owner-approved experimental opt-in; quotes remain default. Preserve source CFI and local-only rules/settings/overrides. Run applicable performance/functional acceptance for changes; see [validation](docs/SMART_READER_VALIDATION.md). Real-book accuracy and physical-device performance remain separate.

## Data and security invariants

- Never expose HF tokens, OAuth refresh material, session keys, owner passphrases, private novel content or personal notes in frontend bundles, public files, logs, screenshots or fixtures.
- Never use production HF credentials for disposable tests. The test must create/delete only its uniquely named private dataset.
- Never delete/recreate production dataset, bulk-delete EPUBs, rewrite catalogue identities, or migrate/delete production records without separate explicit owner approval and a verified independent backup. See docs/PRIVATE_DATA_BACKUP_AND_RECOVERY.md for read-only pinned captures and strictly local restore drills.
- Do not weaken owner checks, OAuth state/PKCE, cookie flags, path allowlists, revision checks, upload validation, CSP or security gates.
- Preserve legacy folder and sidecar compatibility. Missing catalogue plus other data files is a recovery condition, not an empty library.
- Keep cloud personal records (including personal tags and custom summaries) distinct from device-local reader preferences. Inspect current state logic before promising sync scope.
- Cache-only offline EPUB removal is not whole-novel deletion. Verify hosted replacement before deleting the only local copy.
- Use synthetic records. Never put real private book data in public CI artefacts.

## Development and delivery

Typical commands, subject to package.json:
npm ci
npm run typecheck
npm test
npm run build
npm run preview

Use Node.js 22. Add focused regression tests. For UI/reader changes test desktop/mobile, all eight themes, deep links, offline cold start and EPUB iframe rendering as applicable. For sync changes test revisions, conflicts, offline recovery, request counts and disposable HF/two-browser workflow. For security changes inspect server-side enforcement.

Routine delivery:
1. Branch from latest master.
2. Make a focused change, update relevant docs, inspect full diff and run checks.
3. Open PR against master and review its diff and required checks.
4. Standing owner authorisation covers routine code/docs merges and verified Cloudflare deployments. Merge after required checks pass; do not ask again for routine approval.
5. Verify exact master SHA, Verify and CodeQL, auto-deploy dispatcher and final Deploy Application job. Check public endpoint where possible.
6. Report PR, SHA, checks actually run, deployment outcome and manual/real-provider gaps.

Never force-push master, bypass failing checks, weaken branch protections or create one-off deployment workflows. A failed deployment is not a release.

Standing authorisation excludes destructive production data operations, bulk asset migration/deletion, security/permission changes, private-data publication, release tags/GitHub Releases and sibling-repository changes. Obtain explicit approval for those.

## GitHub Actions housekeeping and zero-cost operation

On material CI changes and at handover, inspect live workflow definitions, triggers, active/pending runs, artefact expiry/size/consumers, cache keys/ref/access time and available quota evidence. Review required checks and dependency/deployment/rollback contracts before changing anything. Default retention: routine CI artefacts 1 day or no upload when logs/summary suffice; diagnostics and deployment handoffs 7 days; longer only with documented necessity. Keep current and previous successful deployment evidence, in-flight consumers, security checks, backup/restore and unique acceptance/audit records. Never mistake Actions storage for Cloudflare deployments, HF data or browser cache.

Cancel superseded PR checks only; preserve exact-master CI, CodeQL, independent deployment validation, preview security boundaries and disposable provider acceptance. No paid compute/storage, cache expansion, broad permissions or new credentials. Use [Actions housekeeping runbook](docs/ACTIONS_HOUSEKEEPING.md) for the reviewed repository-scoped cleanup; no speculative blanket run deletion or deletion of real data. Record dated before/after inventory, actual acknowledged removed IDs/counts/bytes and post-check results separately from expiry or billing changes. Preserve caches unless confirmed closed PR/absent branch and at least seven days unused, or the documented exact master CodeQL TRAP compatibility family with at least two newer distinct keys retained and seven-day creation/access grace. Recheck the full current inventory, evidence references and live branch scope before deleting; unknown caches remain untouched. Retry inconsistent read-only inventories, never ambiguous mutations. Record failures and remaining quota uncertainty; synchronise material changes privately through the standing coordination responsibility.

## Documentation maintenance

- Keep this file concise; link to topic-specific docs.
- Update architecture, UX, testing, operations or status docs in the same PR when implementation/decisions change.
- Date and identify historical evidence with PR/SHA. Do not phrase old plans as current truth.
- Avoid duplicated long descriptions. Maintain one canonical explanation and link elsewhere.
- Keep a current-state document with last-verified SHA/date and explicit implemented/partial/planned/deprecated/unverified labels.
- Never claim private data, OAuth, mobile hardware or production behaviour was tested unless evidence covers it.

## Standing coordination responsibility

When the owner has authorised a private central engineering coordination record, synchronise it after material changes to architecture, dependencies/contracts, implementation status, releases, blockers, security boundaries or priorities, and at substantive handover. Read the current central instructions and assigned project record first, confirm repository identity/visibility and access, and update only changed project facts with exact source PR/SHA, test/CI and deployment evidence, acceptance gaps and next action. Before task closure, reconcile live state again after merge/publication and report the private coordination PR/commit or explicit blocker; never label an open PR or queued deployment as complete. If access, a check or publication is blocked, record that fact and the pending action in the private handover. No runtime dependency, new credentials, automated cross-repository writes or expanded permissions are implied. Never copy private coordination links, credentials, private records or internal policies into public source, PRs, logs or artefacts.

## Documentation authority and release boundaries

Maintain [Project State](docs/PROJECT_STATE.md) with actual SHA, tests, deployment and outstanding acceptance. Keep historical evidence in Git and dated incident/validation logs; never leave a merged/deployed change described as an active candidate. Keep tool-specific entry instructions (CLAUDE.md, Copilot and CONTRIBUTING.md) aligned, not stale copies in every guide. Never replace security/release gates with old handovers.

Preserve protected owner operations and explicit completion override (completedAt=0); ordinary personal edits and privileged catalogue operations have different server boundaries. Inspect actual publish/probe and provider execution steps. Update snapshot, changelog and relevant contracts in each substantial PR; preserve dated historical evidence. Inspect GitHub About separately from README. Never invent account settings or private acceptance evidence.
