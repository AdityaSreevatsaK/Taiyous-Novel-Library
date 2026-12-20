# Project State Snapshot

**Verified baseline:** 6 December 2026  
**Repository:** AdityaSreevatsaK/Taiyous-Novel-Library  
**Default/production branch:** master  
**Audited base master SHA:** 3adc01687243f1fae5c8aa249602c7e9cd806d4e  
**Production URL:** https://taiyous-personal-library.pages.dev

This is a dated evidence snapshot, not live telemetry. Future agents must repeat the dynamic preflight in AGENTS.md before relying on it.

## Latest release evidence

Verified baseline, 6 December 2026: `3adc01687243f1fae5c8aa249602c7e9cd806d4e`. Master Verify [47667609137](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47667609137), CodeQL [47667609138](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47667609138), auto-deploy [47667908771](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47667908771) and Deploy Application [47667922947](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47667922947) all succeeded for this exact SHA. Actual publication, public OAuth metadata and anonymous private-API rejection probes passed. Disposable HF [47667609147](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47667609147) executed real private HF/two-browser acceptance successfully (blocked-gate step skipped). Real owner OAuth writes, provider logout revocation, physical mobile acceptance and independent production backup remain unverified.

- [#138](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/138): 5,000-member collections subject to byte limits; [#144](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/144): 25 chapters per details page.
- [#145](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/145): extracted deterministic collection edits; [#146](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/146): separate catalogue/cloud/notes/progress type contracts, no storage migration.
- [#147](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/147): 120-book catalogue pages, logical page restoration for ordinary title-sorted unsearched views on Back/reload.
- [#148](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/148): five quoted-dialogue appearances, Colour + italic default, eight theme-specific colours and source-CFI preservation.
- [#149](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/149): wait for authentication/catalogue bootstrap before opening hosted bookmarks.
- [#152](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/152): selected-novel protected editor, shared with Master Controls; fresh passphrase every opening.
- [#153](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/153): protected Undo completion without resetting cursor, consistent hero action typography/icons, remove routine saved captions.
- [#154](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/154): bounded JSON, logout credential-revocation request and cookie clearing, private-response isolation, atomic personal-index deletion, deployment credential isolation and live anonymous probes.

Smart Reader [#150](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/150) remains a draft on `feature/smart-reader-formatting`. Do not merge without explicit owner post-benchmark approval. Production supports quoted dialogue only. The isolated preview uses fictional/local EPUBs, no private API. Feature head `b92cad7c01c4d115e1c00dce48bdf656c6928302` passed Verify [47639793252](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47639793252) and CodeQL [47639793233](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47639793233), including Windows Chromium/Firefox, macOS WebKit and Linux Chromium. Long-chapter throttled-mobile p99 remains above the +100 ms overhead budget. Reconcile with master/security release and rerun gates. See [benchmark evidence](SMART_READER_VALIDATION.md).

## Pending visual refinement (9 December 2026)

Theme-aware native glowing scroll spine: CSS-only library and EPUB scrollbar styling, eight distinct palettes, standard-colour fallback and forced-colour handling. Desktop/mobile Chromium smoke assertions added. Deployment and physical-device visual acceptance remain unverified until the exact feature commit passes release gates. Preflight master `a74bb29cfe5844c87261d84c4b1e97028beb3ad7` passed Verify and CodeQL, but [deployment 47843810220](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47843810220) failed because the configured Pages project could not be found. No production URL or credentials changed by this refinement.

## Mobile controls and Hub navigation (12 December 2026 candidate)

Separated the mobile import and return-to-top buttons and added a shared footer link to the public Taiyou Hub. Browser regression assertions cover both floating controls at the bottom of Home, hit testing, safe placement and the exact destination on library/details without an immersive-reader link. Feature CI and physical-device acceptance remain pending for this candidate. Shared Core's README and 6 December status ledger document the Hub URL; a fresh direct endpoint probe was unavailable. Base master `31b6715cdb0fd85e6b674e459b70d2287d72027c` passed Verify and CodeQL but [deployment 48244934781](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/48244934781) failed; no publication claim.

## Status classification

| Capability | State | Evidence / qualification |
| --- | --- | --- |
| Public React/TypeScript/Vite app shell on Cloudflare Pages | Implemented | Current repo config and deployment workflow |
| Private HF novel catalogue/assets | Implemented | Runtime architecture; private dataset contents were not inspected during this documentation pass |
| EPUB reader, catalogue, import and metadata | Implemented | Current source, package scripts and existing test suites |
| PWA/offline shell and IndexedDB EPUB caching | Implemented | Build/Verify browser smoke; physical-device quota varies |
| OAuth gateway and separate Owner authorisation | Implemented | Current Pages Functions and gateway tests |
| Bulk progress/review/collection retrieval | Implemented | PR #110 merged to master |
| Non-destructive bootstrap to data/personal/state.json (later PATCHes update the sidecar and index) | Implemented | PR #110 code and isolated disposable HF acceptance |
| Revision-safe selective PATCH and conflict handling | Implemented | PR #110 code and two-browser disposable acceptance |
| Two isolated authenticated browser sessions against real Pages Functions + disposable HF | Implemented/tested | Run 44924684751; temporary dataset deleted |
| Browser OAuth redirect/PKCE/callback/session with an isolated mock HF provider | Implemented and deployed via PR #112 | [Master Verify](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/45124678716), [CodeQL](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/45124678529) and [deployment](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/45124935580) passed on befe35bf |
| Real Hugging Face hosted consent/PKCE token exchange E2E | Owner-reported pass | On 29 November 2026 the owner reported successful Incognito sign-in and opening a private novel; automated mock-provider browser tests remain separate |
| Physical mobile-device acceptance | Unverified | CI uses mobile-sized Chromium and synthetic offline assets, not the owner's physical device; see [acceptance matrix](SCALE_MOBILE_RECOVERY_ACCEPTANCE_2026-11-29.md) |
| Independent production dataset backup/restore drill | Unverified | Read-only HF capture, integrity manifest and local drill added with synthetic tests; an actual independent production backup still needs separate verification |
| Historical HF Spaces/staging deployment paths | Deprecated | Not current hosting/deployment instructions |
| Cross-device personal tags and custom summaries | Implemented and deployment workflow passed; physical-device production acceptance pending | Optional fields in revisioned private notes; legacy annotations preserved, device preferences remain local |

## PR #110 release evidence

PR #110 merged 21 November 2026 at 16:43 UTC. Its merge SHA is `d774b9121999c15d233b144e522fee5959305cd1`, a historical ancestor of the verified master SHA above. The recorded successful runs are:
- Verify/browser suite: https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/44919301096
- CodeQL: https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/44919301039
- Disposable private HF integration: https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/44921602074
- Two-browser Pages/HF acceptance: https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/44924684751

The two-browser test exercised real shipping Pages Functions locally over HTTPS, two separate encrypted HttpOnly sessions, a disposable private HF dataset, offline edits/reconnect, competing revisions, explicit conflict approval and second-browser recovery. It did not exercise interactive HF consent/PKCE. The test dataset was deleted.

## PR #117 baseline release evidence

At the 2 December 2026 preflight, master was `818d022ade105c778edfd4a16a85530efe5d2c75`. GitHub recorded successful [Verify](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/46719305553), [CodeQL](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/46719305308), [auto-deploy](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/46719822029) and [Deploy Application](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/46719853881) runs for that exact SHA. This is workflow evidence, not a credentialed production or physical-device acceptance test.

## Historical 2 December priority (superseded by latest evidence)

PR #112 and #113 have merged and deployed following Verify and CodeQL. On 29 November the owner reported real HF Incognito sign-in with private novel access. The remaining owner-dependent gates are a real physical-device mobile/offline check and an independently encrypted, verified production HF dataset backup. [Synthetic scale and recovery matrix](SCALE_MOBILE_RECOVERY_ACCEPTANCE_2026-11-29.md) describes the new CI tests and their limits.

## How to keep this file current

For each substantial documentation or implementation change:
1. Fetch current master SHA and inspect working-tree changes.
2. Inspect current code/tests and recent merged PRs/issues.
3. Inspect exact current Verify, CodeQL and deployment workflow conclusions.
4. Update classifications only with current evidence; use Unknown/unverified where evidence is unavailable.
5. Update the verified date/SHA and link the evidence. Never treat this snapshot as a substitute for live checks.

## 4 December 2026 release reconciliation

Verified base master: `942afddaad14caec1d17f7e463cbc6f5dd8bcdc2`.

- [Verify](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47298917448), [CodeQL](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47298917355), [auto-deploy](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47299295874), and [Deploy Application](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47299313232) succeeded for this exact SHA. The actual deploy job and public OAuth metadata check completed.
- Real disposable HF and two-browser acceptance [47298727479](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47298727479) executed successfully on predecessor `d0349df072a618651f94daceecae56ab2396c3a0`. The final npm dependency update does not have a matching disposable acceptance run in the inspected master history. Do not equate synthetic CI or predecessor acceptance with exact-SHA provider acceptance.
- PRs #120, #121, #138 and #139 are merged. The current branch review preserves the isolated design preview; its experimental app changes are not production-ready. The historical documentation draft is reconciled rather than reintroducing its stale status claims.
- Actual owner cloud-write/read-back, independent production backup/restore and the remaining [TNL remediation gates](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/issues/128) remain open. No private dataset was inspected or changed during this documentation reconciliation.

## Remaining acceptance and remediation

V1 remains authoritative; v2 production activation and physical domain migration remain outstanding. App orchestration, catalogue position and independent revision domains are incremental, not fully closed. Bookmarks/highlights, fractional changed-edition recovery, independent encrypted production backup, owner-device acceptance, real provider revocation, distributed rate limiting, session replay prevention, sensitive personal-write policy, legacy token removal, historical credential scanning and dashboard protection verification remain open. Use [issue #128](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/issues/128) as the live closure register. No private production dataset inspected or modified during this reconciliation.

## 12 December 2026 deployment evidence

At master `31b6715cdb0fd85e6b674e459b70d2287d72027c`, [Verify](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/48244587195) and [CodeQL](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/48244587200) passed. The [dispatcher](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/48244912369) completed but [publication](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/48244934781) failed at the Pages deployment step. Publication of the scroll spine is unverified.

Master `3fb3c9c3a03524816074f71cbc577df188095652` (#159) passed [Verify](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49010241178) and [CodeQL](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49010241228); [dispatcher](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49010479756) succeeded. [Deployment](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49010490832) was in progress at reconciliation; no live publication claim. Mobile overlap and Hub navigation are merged and tested, not physically accepted.

## Split-screen details candidate (12 December 2026)

Layout at 701–1100px: progress/details, synopsis, tags/comments, chapters, protected management last. Added browser geometry checks at six intermediate widths and a computed native scroll-spine assertion. Feature checks and physical-device acceptance pending. The [deployment of master 3fb3c9c](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49010490832) failed: Cloudflare reported the configured project `taiyous-personal-library` does not exist in the credentialed account. This blocks publication of the scrollbar and Hub return link. Neither the old nor proposed new public URL could be independently verified; no deployment target or OAuth settings changed by this candidate.


## Production hostname migration candidate (13 December 2026)

[Deployment 49012199246](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49012199246) attempt 2 failed after GitHub reconnection: old project HTTP 404, new project identity mismatch. Application validation passed. Candidate aligns deployment, OAuth, preview and retention with the owner-requested `taiyous-novel-library.pages.dev`; no live cutover claimed. Owner confirmed updating the GitHub environment variable on 13 December. Guarded source merge may precede credentialed preflight; exact target, branch, environment variable and encrypted settings metadata must pass before upload. Secret contents and real sign-in remain unverified. Existing private HF dataset is unchanged.


## 13 December 2026: production hostname and compact theme selector

Master `d16b058e24884978a8c673b53871413a7b90634a` published at https://taiyous-novel-library.pages.dev via [Deploy Application attempt 3](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49015779381): identity, encrypted settings, OAuth metadata and anonymous API rejection passed. Owner confirmed working application and deletion of 154 obsolete legacy deployments plus the legacy project. This supersedes earlier failed-publication notes; real physical-device acceptance remains separate. The compact theme selector candidate unifies all three headers without altering stored theme IDs or reader appearance preferences. New candidate CI/publication pending.


## 14 December 2026: personal-state loading incident

Owner screenshots on deployed master `9d320f0cf5f2f35e7f0b5aa609b0919331ad78bb` show successful catalogue and personal-bulk GETs followed by failed bootstrap POST (502), empty personal shelves/collections and repeated automatic refresh. Source review confirms successful legacy snapshot was discarded on bootstrap failure. Candidate removes browser bootstrap dependency, preserves CAS write boundary and pauses automatic refresh following failure. Actual underlying HF write rejection and completeness of production records remain unverified; no private dataset mutations or restore actions performed. Candidate CI, deploy and owner recovery acceptance pending.

First candidate CI [49271919917](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49271919917) failed the new browser assertion `Automatic refresh retried after failure`. Automatic online session rediscovery was recreating the OAuth session and resetting the pause via the refresh effect. Revision preserves session identity and removes unconditional pause reset; regression continues to dispatch focus, visibility and online events and additionally checks the warning remains. New CI pending.


## 14 December 2026: direct sign-in entry candidate

Owner requested Anime Library-style direct sign-in instead of the unauthenticated Novel Library dashboard. Production-only entry guard checks authenticated session, automatically initiates OAuth on HTTP 401 with per-tab loop guard, and shows a minimal recovery screen on failure/sign-out. Existing backend permission checks, private data, offline stores and local/synthetic preview remain unchanged. Candidate tests use synthetic responses at intercepted production origin; actual HF owner acceptance pending. Prior personal-state fix PR #164 merged; master deployment and actual data recovery still pending at candidate creation.

## Home gallery stability (20 December 2026 candidate)

The owner recording showed a provisional featured title followed by two different titles as image decodes completed. `EditorialHome` previously filtered the entire shortlist by loaded IDs on each render and took the first three, displacing visible jackets. The candidate settles a fixed visit shortlist once, reveals matching title/actions together, and bounds missing-image waiting to six seconds. No changes to catalogue, progress, private storage or OAuth. Unit regression coverage added; CI, publication and owner device acceptance pending. Base: `137cd77b3e948bf8afc051dbf8a873b49d245b34` (PR #169 merged).

## Bounded personal snapshot candidate (20 December 2026)
Base master `14281fee245b0ef8b74c16ec3ece0af924860081` (PR #170) Verify and CodeQL passed; deployment [50601372842](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50601372842) succeeded. PR #169 deployment [50600391540](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50600391540) and real isolated HF/two-browser acceptance [50600144630](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50600144630) succeeded. Owner reports bulk personal GET 502 before #170 publication. Candidate adds bounded legacy snapshot protocol, safe read diagnostics and complete-snapshot gating, with indexed fast path unchanged. CI and actual owner acceptance pending; no production data mutation or private telemetry access.
