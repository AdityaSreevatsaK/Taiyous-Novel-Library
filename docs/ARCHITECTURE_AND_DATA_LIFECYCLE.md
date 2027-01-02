# Architecture and Data Lifecycle

Last reconciled: 21 December 2026 against the audited base in [Project State](PROJECT_STATE.md). Current code and tests are authoritative for schemas and behaviour.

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

## Active personal-state protocol (v1)

#110 established revision-safe personal state. #164, #167–169, #171 and #175 supersede original bootstrap/refresh behaviour. Validated v1 sidecars and, when present, `data/personal/state.json` remain authoritative. Index limit 8 MiB; legacy snapshot ceiling 950 records; collection document limit 640 KiB, 500 collections, 5,000 members per collection. Check actual constants before changing.

### Read path

- OAuth-gated GET `/api/library?action=personal-bulk&mode=bounded-v1` verifies private dataset revision and pinned index. Valid index: one request. Unreadable/malformed index fails closed, not a reason for legacy fallback.
- Absent index: enumerate actual existing allowlisted paths at immutable revision (follow tree pagination); return inventory/revision/batch size. Client reads at most ten paths per request, two concurrent browser batches, with no speculative missing-ID probes.
- A completed authenticated snapshot is retained in page memory only, scoped to the exact repository and session. A later GET supplies its known immutable revision; an exact match returns a small unchanged response after live private-dataset validation, with no tree/index/body downloads. A changed legacy revision enumerates the complete current tree with optional Git blob OIDs. Reuse only exact path/OID matches from the prior validated snapshot; fetch changed/new/missing-hint records in existing bounded batches. Removed paths are absent only after full current inventory validation. Missing provider hints safely fall back to normal reads. The OID is a read optimisation, never the content SHA-256 CAS token. No extra persistent private-data copy or bootstrap write.
- Each batch checks current dataset revision; 409 revision race restarts complete snapshot once. Already-started workers drain and stop scheduling on failure before any restart. Validate exact keys, revisions, count, aggregate bytes and complete coverage before reconciliation. Partial data never implies deletion. At most two transient attempts per read.
- Old clients retain historical unbounded GET/POST compatibility. New clients never require bootstrap POST for reads; legacy full scan can exceed Worker budgets.

### Write path

- `action=personal` GET reads validated record at current immutable revision. PATCH uses observed content revision and parent commit CAS. New clients send `selectiveLegacy: true`: absent index permits target-only sidecar update, with inventory capacity check on creation. Existing index requires atomic sidecar/index update; never materialise a partial index.
- Review field-domain revisions merge disjoint rating, comments, tags, summary and shelf edits. Same-field conflicts need explicit choice; unknown baseline/new record/older client uses conservative whole-document CAS.
- Confirm ambiguous writes by fresh pinned read-back. Exact identical content avoids duplicate commit; #168 preserves verified same-revision acknowledgements while retaining newer local edits. Wall-clock timestamps are not overwrite authority.
- Catalogue loads independently; reconcile complete personal snapshot sequentially to avoid self-induced CAS contention. Preserve local pending edits/conflicts until confirmed. Failure pauses auto-refresh even across automatic OAuth rediscovery; explicit refresh/new session may retry. Distinguish catalogue success from personal-state failure. Allowlisted read stage/reason and write phase/status diagnostics must not reveal private values, paths or credentials.

### Scope

Progress/CFI, completion, rating/comments, Trying state, personal tags, synopsis overrides and collections sync for hosted books; preferences (including dialogue overrides), usage and explicit offline downloads stay local. Preserve old omitted review fields and immutable IDs. Sidecars, index and browser metadata are not independent backups. See [Project State](PROJECT_STATE.md) for exact evidence; isolated real HF/two-browser acceptance does not prove owner production account or interactive consent.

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

## Current implementation boundaries

V1 field-level PATCH active; v2 staged/read-only preview in production with disposable-only writes. Type separation (#146) is not physical storage migration. See [Operations](OPERATIONS_DECISIONS_AND_BACKLOG.md) and [Project State](PROJECT_STATE.md) for incident and release evidence. Historical notes remain in Git.

Foreground automatic refresh is throttled to 60 seconds from completion; manual refresh and reconnect remain available, and failure pause is retained. Pending reading positions upload every 60 seconds, on leaving the reader and when the page is hidden. Cold page loads still need a complete first snapshot. Real disposable HF acceptance confirmed blob OIDs and conditional reads on the #175 release; actual owner request counts and latency remain unverified. See [Project State](PROJECT_STATE.md).
