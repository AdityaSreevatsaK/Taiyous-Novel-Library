# Architecture and Data Lifecycle

Last reconciled: 21 November 2026. Current code and tests are authoritative for schemas and behaviour.

## System topology

```text
Browser (desktop/mobile)
  ├─ Public Cloudflare Pages app shell
  │   ├─ React 18 + TypeScript + Vite
  │   ├─ EPUB.js reader and application UI
  │   ├─ IndexedDB: cached EPUBs, covers, local book data and pending state
  │   ├─ localStorage: device preferences and other local state (verify per key)
  │   └─ Service worker: app shell/offline navigation
  └─ Same-origin Cloudflare Pages Functions (/api/*)
      ├─ OAuth/session endpoints: Hugging Face OAuth, state and PKCE
      ├─ Library API: private dataset operations and personal state
      └─ Owner API: separately authorised privileged operations
             │
             ▼
       Private HF Dataset: AdityaSreevatsaK/Taiyous-Novels
         ├─ data/library.json (canonical novel catalogue)
         ├─ data/novels/<24-char-id> - <safe-title>/ (readable folders)
         ├─ legacy ID-only novel folders (still supported)
         └─ data/personal/
             ├─ progress/<id>.json and reviews/<id>.json
             ├─ collections.json
             └─ state.json (materialised bulk index)
```

The app shell is public; novel assets and personal documents are private. Frontend bundles must not contain HF tokens, OAuth secrets, session encryption keys or Owner credentials.

## Technology

Exact versions are in package.json and package-lock.json. Current stack includes React 18, TypeScript 5.9, Vite 6, EPUB.js, JSZip, idb, Hugging Face Hub client, Lucide icons, Vitest 5, Cloudflare Pages Functions and Wrangler in CI. CI uses Node.js 22 and Ubuntu runners. Check the lockfile before dependency changes.

## Code map

| Path | Responsibility |
| --- | --- |
| src/App.tsx | App orchestration, navigation, cloud/session state and actions |
| src/types.ts | Domain and reader preference types |
| src/components/ | Dashboard, Home, details, EPUB reader, Master Controls, dialogs |
| src/lib/ | Routing, catalogue/import, chapters, IndexedDB/offline, cloud, personal sync, collections, tags and status logic |
| src/lib/collection-edits.ts | Deterministic collection creation, membership and rename transformations; App retains validation, persistence and cloud orchestration |
| functions/api/ | Same-origin server endpoints |
| functions/_lib/ | OAuth, session, catalogue and personal-state server logic |
| public/ | Static assets, PWA manifest/service-worker inputs, branding |
| scripts/ | Build helpers and browser/provider acceptance harnesses |
| tests/ and src/**/*.test.ts | Unit, gateway, migration and regression tests |
| .github/workflows/ | Verify, CodeQL, guarded deploy and disposable-provider workflows |

Inspect current imports/call sites before assuming a module still owns a behaviour.

## LibraryBook domain contracts

The browser's existing flat LibraryBook record is a compatibility view composed from catalogue metadata, cloud availability, personal notes and reading progress interfaces in src/types.ts. Field names, optionality and stored JSON stay unchanged. This is an initial type-level boundary, not a migration or a claim that IndexedDB stores or cloud DTOs have been physically separated. Subsequent changes should narrow function inputs to the domain actually used, with explicit compatibility tests before changing persistence.

## Data lifecycle

1. Catalogue metadata is read from private data/library.json; stable 24-character ID is identity.
2. Novel assets use readable folders where available. Legacy ID-only paths remain supported; never derive paths from title alone.
3. EPUBs/covers may be cached in browser IndexedDB. This differs from service-worker cache of the public app shell.
4. Pages Functions enforce authenticated access to private HF. OAuth token remains server-side in an encrypted Secure HttpOnly session.
5. Owner mode is separate privileged authorisation for sensitive whole-novel/collection operations.
6. Progress, reviews and collections use personal-state API. Device-local preferences and personal metadata have separate persistence rules; inspect current state layer before promising synchronisation.

## Personal state after PR #110

Personal tags and custom synopsis overrides extend the existing version-1 review record with optional fields. Older cached clients' omitted fields are preserved by the CAS gateway. On first sync, legacy device-only tags are merged without truncation; different non-empty summaries or over-limit tag unions require an explicit conflict decision. No catalogue or EPUB migration is required.

Merged to master on 21 November 2026 (d774b9121999c15d233b144e522fee5959305cd1):
- GET /api/library?action=personal-bulk returns a validated compact index of existing progress, reviews and collections in one request.
- If the index is absent, GET enumerates legacy v1 sidecars at an immutable HF revision and returns the validated snapshot without a write. The browser never requires a bootstrap POST to read it. A real revision-checked PATCH materialises the index and updates the affected sidecar atomically. Existing sidecars are retained, but are not immutable historical backups. Keep an independently restorable backup for recovery. Failed automatic refreshes pause until explicit retry or a new login/page session; automatic OAuth rediscovery on reconnect preserves the pause and warning. Transient GETs have three attempts per cycle.
- Selective PATCH updates a document and aggregate index with a revision-bound parent commit. Stale competing updates are rejected with conflict information for explicit resolution.
- Normal refresh avoids per-novel probes for absent records. Individual reads remain for deliberate reconciliation paths.
- Client wall-clock timestamps are not concurrency authority. A fresh checked remote revision takes priority over stale local timestamps while genuinely concurrent edits remain resolvable.

The isolated integration used a disposable private dataset and two authenticated browser contexts against shipping Pages Functions running locally over HTTPS. It covered offline edits, reconnect, competing revisions, explicit approval and recovery. It did not run interactive Hugging Face consent/PKCE redirect.

## Security and recovery

- Validate server inputs and dataset paths; reject malformed documents before writes.
- Pin provider reads to immutable revisions for migration/CAS.
- Enumerate every page before treating a tree listing as complete.
- Missing catalogue plus existing data files is a recovery condition, not an empty library.
- Never delete legacy sidecars during index materialisation.
- Never log tokens, session values, private text or personal data.
- Use dedicated disposable credentials and uniquely named test datasets. Never point destructive tests at production.
- For production data migration/deletion: secure an independent backup, obtain explicit owner approval and prove rollback before mutation.

### Version-1 personal-state capacity guard

The v1 materialised index remains bounded at 950 records and 8 MiB. At the record ceiling, a new record is rejected before any HF commit (HTTP 413), while an existing record can still be updated using its revision. This prevents a successful write from creating an index the next read would reject. Local pending changes must be retained. The guard does not implement the planned sharded state or increase the recovery ceiling.

### V2 sharded-state codec (staged, not active)

`functions/_lib/personal-v2-codec.ts` defines a deterministic, non-writing manifest/shard representation for validated existing v1 snapshots. It preserves opaque legacy revisions and JSON fields, bounds individual shards by 500 records and 1 MiB UTF-8, and verifies complete inventory, per-shard SHA-256, counts, paths and duplicate records before returning state. Tests cover 500, 1,000 and 5,000 books, byte-driven partitioning and corrupt/missing shards. This is a codec foundation, not a deployed migration or a replacement of the v1 gateway. Provider-pinned enumeration, bounded network/storage budgets, field-level CAS, collection representation, migration/recovery integration and disposable-provider acceptance remain required. No production writes are enabled by this change.

### Independent review revision domains (historical foundation)

The v1 gateway preserves an omitted shelf status, as it already does omitted tags and summaries; explicit null still clears the shelf. The non-writing review-domain CAS helper in `functions/_lib/personal-review-domains.ts` derives distinct content revisions for ratings, comments, tags, summaries and shelf state, preserves absent optional legacy fields, and validates atomic disjoint/conflicting/idempotent edits. At the time of this foundation, provider CAS and client integration remained outstanding. Later PRs #127/#130 and #141 activated v1 field-domain PATCH transport; v2 activation remains separate.

### Revision-pinned v2 verification endpoint

The authenticated `personal-v2-preview` GET route can inspect an explicitly staged v2 manifest and individual descriptor-verified shards. Each request reads at most one manifest and one shard at the current immutable private dataset SHA; if the supplied revision is no longer current it returns 409 and requires a restart. The route rejects unknown paths, public datasets, incomplete or corrupt descriptors, and over-limit streamed content. Missing v2 state returns 404; there is no automatic bootstrap, fallback, deletion, or write. V1 remains authoritative and no application client consumes the preview yet. Synthetic gateway tests reconstruct 5,000 progress records over bounded requests. This does not establish live migration or disposable HF acceptance.

### Disposable v2 recovery and staging

`scripts/personal-v2-recovery.ts` runs outside the Cloudflare Worker request budget. It enumerates every pinned personal-state tree page, reads sidecars at bounded concurrency (8), hashes original UTF-8 bytes, validates complete records, and rejects any disagreement with an existing v1 index. It refuses unknown personal-state files or existing v2 paths. A 64 MiB aggregate safety budget is explicit; larger states must use a streaming/batched recovery implementation. The only writer is restricted to randomly named disposable test datasets and uses a single parent-CAS additive commit followed by exact read-back. The opt-in disposable integration now exercises this after existing browser tests; a trusted master push changing these recovery files also invokes that workflow. A missing test secret is a blocked gate, not acceptance. No production activation or deletion is implemented here.

### Selective v2 CAS (disposable only)

`personal-v2-write.ts` validates a manifest, reads only the selected domain/hash bucket (up to 16 shards and 8 MiB), checks whole-record or independent review-domain revisions, and emits the affected shards, original sidecar and revised manifest for one atomic provider commit. Unrelated descriptors remain unchanged; unreferenced old bucket pages are not deleted. `scripts/personal-v2-disposable-write.ts` checks the staged dataset SHA, verifies the original sidecar revision, commits the update and reads back all written bytes. A small existing v1 aggregate is maintained in the same transaction; a large index without v1 is not forced to create one. The adapter is restricted to disposable datasets and is not exposed to production. Tests cover 5,000 books/10,000 records, selective reads, disjoint fields, stale revisions, new records and corruption. Production activation, v2 browser consumption, and larger skewed-bucket handling remain outstanding.

## Current implementation boundaries (6 December)

`src/lib/collection-edits.ts` owns deterministic collection mutations; `src/lib/catalogue-page.ts` owns bounded pagination and history-state validation. `NovelMasterDialog.tsx` and `NovelMasterEditor.tsx` share per-record protected UI; privileged catalogue operations and ordinary revisioned personal writes remain distinct server contracts. `src/lib/progress-admin.ts` and reading-status implement explicit completedAt=0 reversal; preserve position and revision. `src/lib/dialogue.ts` and dialogue-rendering implement balanced quotation recognition and reversible source/rendered CFI mapping. `functions/_lib/request-body.ts` bounds streamed JSON; logout revocation uses manual redirect handling. Hosted delete uses a single revision-bound commit including v1 index removal. See [security](ECOSYSTEM_SECURITY.md) and [UX](UX_BEHAVIOUR_CONTRACT.md).

The older staged review-domain section is historical: field-level v1 PATCH is now active (PR #127/#130 and #141); v2 remains staged/read-only preview for production, with disposable-only writes. Type separation (#146) does not imply physical IndexedDB migration. See [project state](PROJECT_STATE.md).

### 20 December 2026: personal sync incident candidate
Bulk refresh uses the already loaded snapshot sequentially for personal record reconciliation to avoid simultaneous index CAS writes from one refresh. No new per-novel reads or blind write retries. Group failure counts by safe reason (allowlisted HF code/phase/status or fixed validation category), retaining pending records and the existing retry pause. The production cause of the owner's missing Second Chance tag and reading-progress failures is not yet verified; one confirmed visibility defect was the combined 50-tag display cap. Remove that cap without changing persisted tag limits. Shared cloud settings on novel details and dashboard. Candidate CI pending; no production personal-data access.

A successfully adopted private record can acknowledge an unchanged cloud revision (e.g. an earlier write was committed but acknowledgement was interrupted). The completed-refresh merge must not reinstate a pending flag solely because the local edit timestamp equals or exceeds the confirmed remote timestamp. Only a verified revision with an explicit cleared flag qualifies; actual newer local edits and unconfirmed records remain pending. Regression tests cover both domains and concurrent edits.

### Bounded legacy personal writes (20 December 2026)
New clients send `selectiveLegacy: true`. A pinned absent index permits only a target sidecar CAS, with a pinned directory capacity check for creation, not a full scan or partial index materialisation. An existing index always requires an atomic sidecar+index commit. A concurrent index creation changes the parent and forces re-evaluation; malformed existing indexes still fail closed. Exact already-confirmed content avoids another commit. Individual GET and ambiguous-write confirmation read only the requested record when no index exists. Legacy bulk GET remains a complete validated snapshot; old clients retain existing bootstrap compatibility. This addresses a concrete request-amplification defect and reduces a plausible Cloudflare free-tier subrequest exhaustion failure, not a verified live account root cause. CI and private-session acceptance pending.

### Bounded legacy snapshot reads (20 December 2026 candidate)
Indexed personal state retains its one-request fast path. The bounded-v1 GET protocol returns only an immutable inventory when the index is absent, then reads at most ten allowlisted existing paths per invocation (two browser batches concurrently). Each batch checks the current private dataset revision; changed revision restarts the snapshot once. Validate exact inventory coverage, revisions and aggregate limits before reconciliation. No bootstrap writes or per-novel speculative reads. Legacy full GET/POST remains for old clients; malformed indexes fail closed. Safe stage/reason codes expose neither paths nor contents.
