# Project State Snapshot

**Evidence reconciled:** 20 December 2026.  
**Repository:** AdityaSreevatsaK/Taiyous-Novel-Library (public source; private HF Dataset).  
**Production:** https://taiyous-novel-library.pages.dev; Cloudflare Pages + Functions; `master`.  
**Audited deployed base master:** `b04bcb3fb0ec7f38223bc4739753becc6d25fa0a` ([#171](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/171)).

This is dated evidence, not live telemetry. Follow [AGENTS.md](../AGENTS.md) before substantial tasks. Historical snapshots remain in [Git at the audited baseline](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/blob/b04bcb3fb0ec7f38223bc4739753becc6d25fa0a/docs/PROJECT_STATE.md).

## Release evidence

| Gate | Exact baseline result |
| --- | --- |
| Master Verify | Passed [50605582013](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50605582013) |
| CodeQL | Passed [50605582015](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50605582015) |
| Real disposable HF / two-browser integration | Passed [50605582144](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50605582144); execution step succeeded, blocked-secret gate skipped |
| Automatic dispatcher | Passed [50605856400](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50605856400) |
| Deploy Application | Passed [50605872440](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50605872440); publication, public OAuth metadata and anonymous private API rejection succeeded |
| Owner production acceptance | Pending for #171; not implied by isolated integration |

Owner screenshots on 20 December showed successful catalogue retrieval (778 ms) and three failing bulk GETs (~9 seconds combined), before #171 publication. Actual dataset state mode and precise 502 cause remain unverified. No production data inspected or modified by this documentation review; no local checkout, secret values, Cloudflare dashboard or physical device inspected.

## Current implementation inventory

| Capability | Classification | Boundary |
| --- | --- | --- |
| Public shell, private catalogue/assets, EPUB/ZIP import/read/export | Implemented | Stable 24-char IDs, readable and legacy paths; same-origin private gateway |
| Offline PWA and EPUB/cover cache | Implemented | Synthetic cold launch and mobile Chromium; quota/eviction and physical-device acceptance separate |
| Six destinations, Home, reading desk, details, collections, search, sort | Implemented | 120-book catalogue pages, 25-chapter details, #166 scoped sort, #170 stable gallery |
| Eight themes, selector, responsive details, scroll spine, Hub footer | Implemented | #157/#159/#160/#163; no sibling runtime dependency |
| Reading vs publication status, protected Undo completion/reset | Implemented | #152/#153; separate Owner and ordinary personal CAS boundaries |
| OAuth and Owner | Implemented | #165 direct sign-in on confirmed 401; mock protocol test; 29 Nov owner-reported login; real revocation/expiry open |
| V1 personal state | Implemented | #110 foundation, #164 read-only recovery, #167 diagnostics, #168 acknowledgement, #169 bounded writes, #171 bounded reads |
| Tags, summary, rating/notes, collections/progress | Implemented | Hosted cross-device sync with explicit conflicts; preferences/usage local; current owner read-back pending |
| Smart Reader | Implemented, experimental opt-in | #150 released 14 Dec; quotes default; local rules; real-novel accuracy and physical latency unverified |
| In-book search and edition-aware progress | Implemented with limits | #124/#126 search (100 results), #131 fingerprint/previous CFI/chapter fallback; fractional recovery not implemented |
| 5,000-book scale / large collections | Partially implemented | Bounded catalogue rendering; 5,000-member collections subject to byte cap; synthetic evidence |
| V2 sharded personal state | Partially implemented | Codec, preview, recovery and disposable selective CAS; v1 active; no production migration |
| Domain separation / App orchestration | Partially implemented | #145/#146 type/collection extraction; flat stored view and large App remain |
| Independent backup/restore | Partially implemented | Read-only capture, manifest, synthetic local drill; real encrypted production archive and restore unverified |
| Bookmarks/highlights, reader pagination, fractional edition recovery | Planned | Distinguish from current list pagination |
| Manual-token path | Implemented, legacy | In-memory fallback; retire only after OAuth recovery/expiry/revocation acceptance |
| HF Spaces, old Pages hostname, former dev/staging deployment | Deprecated | New origin published 13 Dec; local storage is origin-scoped |
| Current owner refresh, missing tag read-back, Home stability | Unknown/unverified | #169–171 deployed; real account/device acceptance outstanding |

## Recent decisions and evidence

| PR | Outcome |
| --- | --- |
| #150 | Owner-approved opt-in, `c40263fc`; [validation](SMART_READER_VALIDATION.md) |
| #161 | New Pages identity, OAuth/secret-type preflight; 13 Dec publication [49015779381](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49015779381) attempt 3; legacy project retirement owner-reported |
| #164–165 | No required bootstrap writes; pause failed auto-refresh; direct HF entry |
| #166–168 | Scoped sorting, transient warning dismissal, complete tags, shared cloud control, grouped safe failures and confirmed same-revision acknowledgement |
| #169 | Target-sidecar CAS, no redundant writes, linear validation, alphabetical tags; deployed [50600391540](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50600391540), isolated acceptance [50600144630](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50600144630) |
| #170 | Settle hero/title/actions once per visit; deployed [50601372842](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50601372842) |
| #171 | Bounded legacy inventory/reads, complete coverage, two attempts and clearer status; baseline evidence above |

## Roadmap and open gates

1. **P0: actual production sync acceptance.** Confirm bounded protocol, refresh duration, pending positions, cross-device tags/notes/collections and read-back. Check safe stage/reason if failure persists; no local reset or unsupported attribution of 502.
2. **P0: data recoverability.** Independently encrypted immutable HF capture and verified local restore; separate approval for destructive operations.
3. **P1: real devices.** Current-origin mobile/offline/reader performance, Home stability, real OAuth expiry/revocation/recovery and owner writes.
4. **P1: scale/maintainability.** V2 activation decision with migration/rollback plan, capacity handling, App extraction, domain isolation and stale-device recovery; preserve CAS and backwards compatibility.
5. **P2: reader depth.** Durable bookmarks/highlights, optional reader pagination, fractional changed-edition recovery, improved long-book search and measured local Smart Reader accuracy.
6. **Security follow-up:** distributed rate limiting, session replay prevention, sensitive personal-write policy, legacy-token retirement, historical credential scan and dashboard protections; see [security contract](ECOSYSTEM_SECURITY.md).

Use live [issue #128](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/issues/128) for finding-level closure. Keep open until acceptance criteria pass.

## Maintenance

Update audited SHA/date, exact workflow evidence, classifications and gaps after substantial changes. Rationale: [Product Vision](PRODUCT_VISION_AND_EVOLUTION.md); procedures: [Operations](OPERATIONS_DECISIONS_AND_BACKLOG.md); protocol: [Architecture](ARCHITECTURE_AND_DATA_LIFECYCLE.md); intended behaviour: [UX](UX_BEHAVIOUR_CONTRACT.md). Preserve history in Git. Never claim a later documentation commit is deployed until its own gates pass.

## Incremental refresh candidate (20 December 2026)

Owner recording after #171 showed repeated successful `action=personal-bulk` requests. Current source uses bounded legacy batches and a five-second foreground trigger. Candidate adds authenticated unchanged-revision checks, optional current-tree Git blob hints, session-only complete snapshot reuse, stop/drain on batch failure, and a 60-second post-completion foreground cooldown. Initial page load remains bounded, not a data migration. CI, isolated provider compatibility and owner Network/latency acceptance are pending. No private account data or telemetry inspected or changed. Existing #174 housekeeping work is independent.
