# Project State Snapshot

**Evidence reconciled:** 2 January 2027.\
**Repository:** AdityaSreevatsaK/Taiyous-Novel-Library (public source; private HF Dataset).  
**Production:** https://taiyous-novel-library.pages.dev; Cloudflare Pages + Functions; `master`.  
**Audited deployed base master:** `31a44362cc8116c7ae1230f6745b435cb66e28ed` ([#184](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/184)).

This is dated evidence, not live telemetry. Follow [AGENTS.md](../AGENTS.md) before substantial tasks. Older snapshots remain in [Git history](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/blob/b04bcb3fb0ec7f38223bc4739753becc6d25fa0a/docs/PROJECT_STATE.md).

## Release evidence

| Gate | Result |
| --- | --- |
| Master Verify | Passed [53288193620](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/53288193620) on `31a44362`; the reader preview and dialogue latency jobs and the optional screenshot step were skipped |
| CodeQL | Passed [53288193783](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/53288193783) on `31a44362` |
| Real disposable HF / two-browser integration | Passed [53288193856](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/53288193856) on `31a44362`; execution step succeeded, blocked-secret gate skipped |
| Automatic dispatcher | Passed [53288603374](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/53288603374) on `31a44362` |
| Deploy Application | Passed [53288614344](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/53288614344) on `31a44362`; the offline reload check, Cloudflare publication, public OAuth metadata check and anonymous private API rejection steps succeeded |
| Live site, read-only check | On 2 January 2027, after the `31a44362` deployment, the home page returned 200 and anonymous `/api/library` returned 401 |
| Code and secret scanning | No open alerts on 23 December 2026; not rechecked for #183–#186 |
| Owner production acceptance | Pending, including #175, #178 and #185; not implied by CI or isolated integration |

Owner screenshots on 20 December showed successful catalogue retrieval (778 ms) and three failing bulk GETs (~9 seconds combined), before #171 publication. After #171, the owner reported repeated successful bulk requests. #175 addresses repeated reads and foreground overhead; the original 502 cause, current owner dataset mode and actual request/latency reduction remain unverified. The 2 January 2027 update used repository contents, GitHub results and the read-only live check above. Real sign-in, a physical phone, two-device sync on real devices, and encrypted backup and restore were not tested.

## Current implementation inventory

| Capability | Classification | Boundary |
| --- | --- | --- |
| Public shell, private catalogue/assets, EPUB/ZIP import/read/export | Implemented | Stable 24-char IDs, readable and legacy paths; same-origin private gateway |
| Offline PWA and EPUB/cover cache | Implemented | Synthetic cold launch and mobile Chromium; quota/eviction and physical-device acceptance separate |
| Six destinations, Home, reading desk, details, collections, search, sort | Implemented | 120-book catalogue pages, 25-chapter details, #166 scoped sort, #170 stable gallery |
| Eight themes, selector, responsive details, scroll spine, Hub footer | Implemented | #157/#159/#160/#163; no sibling runtime dependency |
| Reading vs publication status, protected Undo completion/reset | Implemented | #152/#153; separate Owner and ordinary personal CAS boundaries |
| OAuth and Owner | Implemented | #165 direct sign-in on confirmed 401; #178 expired sign-in notice that keeps the reader and library open; #185 keeps the session when renewal fails for a temporary reason (HTTP 503); mock protocol and synthetic browser tests; 29 Nov owner-reported login; real revocation/expiry open |
| V1 personal state | Implemented | #110 foundation, #164 read-only recovery, #167 diagnostics, #168 acknowledgement, #169 bounded writes, #171 bounded reads, #175 incremental revision/OID reuse; deployed and isolated real-HF verified |
| Tags, summary, rating/notes, collections/progress | Implemented | Hosted cross-device sync with explicit conflicts; preferences/usage local; current owner read-back pending |
| Smart Reader | Implemented, experimental opt-in | #150 released 14 Dec; quotes default; local rules; real-novel accuracy and physical latency unverified |
| Reader error recovery and Escape handling | Implemented | #178: Try again / Back to chapter on a failed chapter, Escape closes reader panels; synthetic browser test, real-device acceptance pending |
| Saved reading place, reading order and reconnect | Implemented | #185: reload, Back and sign-in resume the saved position; Next/Previous follow the EPUB reading order; reconnecting keeps the reader open; position uploads on leaving or hiding the page; synthetic browser test, real-device acceptance pending |
| In-book search and edition-aware progress | Implemented with limits | #124/#126 search (100 results), #131 fingerprint/previous CFI/chapter fallback; fractional recovery not implemented |
| 5,000-book scale / large collections | Partially implemented | Bounded catalogue rendering; 5,000-member collections subject to byte cap; synthetic evidence |
| V2 sharded personal state | Partially implemented | Codec, preview, recovery and disposable selective CAS; v1 active; no production migration |
| Domain separation / App orchestration | Partially implemented | #145/#146 type/collection extraction; flat stored view and large App remain |
| Independent backup/restore | Partially implemented | Read-only capture, manifest, synthetic local drill; real encrypted production archive and restore unverified |
| Bookmarks/highlights, reader pagination, fractional edition recovery | Planned | Distinguish from current list pagination |
| Manual-token path | Implemented, legacy | In-memory fallback; retire only after OAuth recovery/expiry/revocation acceptance |
| HF Spaces, old Pages hostname, former dev/staging deployment | Deprecated | New origin published 13 Dec; local storage is origin-scoped |
| Weekly Cloudflare deployment retention plan | Implemented | #179 diagnostics, #180 provider-skipped handling; scheduled pass [52285196377](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/52285196377) on 28 December 2026 |
| Current owner refresh, missing tag read-back, Home stability | Unknown/unverified | #169–171, #175, #178 and #185 deployed; real account/device acceptance outstanding |

## Recent decisions and evidence

| PR | Outcome |
| --- | --- |
| #150 | Owner-approved opt-in, `c40263fc`; [validation](SMART_READER_VALIDATION.md) |
| #161 | New Pages identity, OAuth/secret-type preflight; 13 Dec publication [49015779381](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49015779381) attempt 3; legacy project retirement owner-reported |
| #164–165 | No required bootstrap writes; pause failed auto-refresh; direct HF entry |
| #166–168 | Scoped sorting, transient warning dismissal, complete tags, shared cloud control, grouped safe failures and confirmed same-revision acknowledgement |
| #169 | Target-sidecar CAS, no redundant writes, linear validation, alphabetical tags; deployed [50600391540](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50600391540), isolated acceptance [50600144630](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50600144630) |
| #170 | Settle hero/title/actions once per visit; deployed [50601372842](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50601372842) |
| #171 | Bounded legacy inventory/reads, complete coverage, two attempts and clearer status; historical baseline |
| #172 | Canonical docs, dynamic preflight and private coordination duty merged at `8ac8ec5e` |
| #173 | Actions storage policy merged/deployed; 61 artefacts and 62 cancelled runs deleted, 6,854,479 known bytes; final run inventory check failed on concurrent pagination |
| #174 | Housekeeping retry/cache verification and redundant trigger fixes merged at `af6f4347`; Verify [50870181895](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50870181895) and CodeQL [50870181865](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50870181865) passed; live apply [50870899919](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50870899919) deleted 21 artefacts, 1,949,945 known bytes, and verified their absence; no caches or runs deleted |
| #175 | Revision-aware incremental reads, failure drain, 60-second foreground cooldown; at `606a238f`, Verify [50660370839](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50660370839), CodeQL [50660370842](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50660370842), disposable HF [50660370862](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50660370862) and deploy [50660760082](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50660760082) passed; owner acceptance pending |
| #176 | Documentation reconciliation for #175, merged at `bf8cf8ba` |
| #178 | Reader error recovery, Escape, expired sign-in notice, checked build uploaded before browser tooling and pinned test tooling; at `3c7075c9`, Verify [51134986396](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51134986396), CodeQL [51134986576](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51134986576), disposable HF [51134986571](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51134986571) and deploy [51135756793](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51135756793) passed |
| #179 | setup-node v7 and sanitised retention stop details; at `2edd35c5`, Verify [51141334336](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51141334336), CodeQL [51141334392](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51141334392), disposable HF [51141334331](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51141334331) and deploy [51141996967](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51141996967) passed |
| #180 | Retention keeps `idle` deployments that Cloudflare marks as skipped; at `0dd28161`, Verify [51145911724](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51145911724), CodeQL [51145911651](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51145911651) and deploy [51146571147](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51146571147) passed |
| #181 | Housekeeping documentation; at `d01abcea`, Verify [51261545349](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51261545349), CodeQL [51261544996](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51261544996) and deploy [51262108381](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51262108381) passed |
| #182 | Release evidence update for #181, merged at `15a9f0d2` |
| #185 | Saved reading place, reading order, offline reconnect, sign-in renewal and library fixes; no stored format or dependency change; merged 2 January 2027 at `028e7bda`; Verify [53280571992](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/53280571992), CodeQL [53280572034](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/53280572034), disposable HF [53280572059](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/53280572059) and deploy [53280969011](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/53280969011) passed; owner acceptance pending |
| #186 | Release evidence update for #185, merged at `05fa01ec` |
| #183 | Dependabot: CodeQL action 4.39.5 to 4.39.7; at `bbe164ce`, Verify [53286323258](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/53286323258), CodeQL [53286323315](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/53286323315) and deploy [53286733648](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/53286733648) passed |
| #184 | Dependabot: 33 npm minor and patch updates, including `@huggingface/hub` 2.19.0; no application source change; merged at `31a44362`; gates above |

## Roadmap and open gates

1. **P0: actual production sync acceptance.** Confirm incremental revision protocol, cold vs warm request counts, refresh duration, pending positions, cross-device tags/notes/collections and read-back. Check safe stage/reason if failure persists; no local reset or unsupported attribution of 502.
2. **P0: data recoverability.** Independently encrypted immutable HF capture and verified local restore; separate approval for destructive operations.
3. **P1: real devices.** Current-origin mobile/offline/reader performance, Home stability, real OAuth expiry/revocation/recovery and owner writes.
4. **P1: scale/maintainability.** V2 activation decision with migration/rollback plan, capacity handling, App extraction, domain isolation and stale-device recovery; preserve CAS and backwards compatibility.
5. **P2: reader depth.** Durable bookmarks/highlights, optional reader pagination, fractional changed-edition recovery, improved long-book search and measured local Smart Reader accuracy.
6. **Housekeeping follow-up: complete.** #174 merged and its live apply and fresh inventory were verified on 21 December; no cache was eligible for deletion. #177 (extra CodeQL cache cleanup) was closed without merging because it duplicated GitHub's documented default removal of caches unused for more than seven days; this repository's own cache setting was not checked. See [Actions housekeeping](ACTIONS_HOUSEKEEPING.md). No claim of cache savings or account billing verification.
7. **Security follow-up:** distributed rate limiting, session replay prevention, sensitive personal-write policy, legacy-token retirement, historical credential scan and dashboard protections; see [security contract](ECOSYSTEM_SECURITY.md).
8. **Deployment retention: complete.** Scheduled run [50780885298](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50780885298) (`606a238f`) and manual run [51142717058](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51142717058) (`2edd35c5`) failed on an unsettled deployment. After #180, manual plan-only run [51147283324](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/51147283324) on `0dd28161` passed: 79 deployments, 59 protected, 20 candidates, none deleted. The next weekly run, [52285196377](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/52285196377) on 28 December 2026 (`15a9f0d2`), passed. See [retention](PAGES_DEPLOYMENT_RETENTION.md).

Use live [issue #128](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/issues/128) for finding-level closure. Keep open until acceptance criteria pass.

## Maintenance

Update audited SHA/date, exact workflow evidence, classifications and gaps after substantial changes. Rationale: [Product Vision](PRODUCT_VISION_AND_EVOLUTION.md); procedures: [Operations](OPERATIONS_DECISIONS_AND_BACKLOG.md); protocol: [Architecture](ARCHITECTURE_AND_DATA_LIFECYCLE.md); intended behaviour: [UX](UX_BEHAVIOUR_CONTRACT.md). Preserve history in Git. Never claim a later documentation commit is deployed until its own gates pass.
