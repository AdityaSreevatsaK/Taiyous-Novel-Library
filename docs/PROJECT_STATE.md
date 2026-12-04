# Project State Snapshot

**Verified baseline:** 2 December 2026  
**Repository:** AdityaSreevatsaK/Taiyous-Personal-Library  
**Default/production branch:** master  
**Audited base master SHA:** 818d022ade105c778edfd4a16a85530efe5d2c75  
**Production URL:** https://taiyous-personal-library.pages.dev

This is a dated evidence snapshot, not live telemetry. Future agents must repeat the dynamic preflight in AGENTS.md before relying on it.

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
| Browser OAuth redirect/PKCE/callback/session with an isolated mock HF provider | Implemented and deployed via PR #112 | [Master Verify](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/45124678716), [CodeQL](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/45124678529) and [deployment](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/45124935580) passed on befe35bf |
| Real Hugging Face hosted consent/PKCE token exchange E2E | Owner-reported pass | On 29 November 2026 the owner reported successful Incognito sign-in and opening a private novel; automated mock-provider browser tests remain separate |
| Physical mobile-device acceptance | Unverified | CI uses mobile-sized Chromium and synthetic offline assets, not the owner's physical device; see [acceptance matrix](SCALE_MOBILE_RECOVERY_ACCEPTANCE_2026-11-29.md) |
| Independent production dataset backup/restore drill | Unverified | Read-only HF capture, integrity manifest and local drill added with synthetic tests; an actual independent production backup still needs separate verification |
| Historical HF Spaces/staging deployment paths | Deprecated | Not current hosting/deployment instructions |
| Cross-device personal tags and custom summaries | Implemented and deployment workflow passed; physical-device production acceptance pending | Optional fields in revisioned private notes; legacy annotations preserved, device preferences remain local |

## PR #110 release evidence

PR #110 merged 21 November 2026 at 16:43 UTC. Its merge SHA is `d774b9121999c15d233b144e522fee5959305cd1`, a historical ancestor of the verified master SHA above. The recorded successful runs are:
- Verify/browser suite: https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/44919301096
- CodeQL: https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/44919301039
- Disposable private HF integration: https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/44921602074
- Two-browser Pages/HF acceptance: https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/44924684751

The two-browser test exercised real shipping Pages Functions locally over HTTPS, two separate encrypted HttpOnly sessions, a disposable private HF dataset, offline edits/reconnect, competing revisions, explicit conflict approval and second-browser recovery. It did not exercise interactive HF consent/PKCE. The test dataset was deleted.

## PR #117 baseline release evidence

At the 2 December 2026 preflight, master was `818d022ade105c778edfd4a16a85530efe5d2c75`. GitHub recorded successful [Verify](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/46719305553), [CodeQL](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/46719305308), [auto-deploy](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/46719822029) and [Deploy Application](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/46719853881) runs for that exact SHA. This is workflow evidence, not a credentialed production or physical-device acceptance test.

## Current priority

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

- [Verify](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/47298917448), [CodeQL](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/47298917355), [auto-deploy](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/47299295874), and [Deploy Application](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/47299313232) succeeded for this exact SHA. The actual deploy job and public OAuth metadata check completed.
- Real disposable HF and two-browser acceptance [47298727479](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/actions/runs/47298727479) executed successfully on predecessor `d0349df072a618651f94daceecae56ab2396c3a0`. The final npm dependency update does not have a matching disposable acceptance run in the inspected master history. Do not equate synthetic CI or predecessor acceptance with exact-SHA provider acceptance.
- PRs #120, #121, #138 and #139 are merged. The current branch review preserves the isolated design preview; its experimental app changes are not production-ready. The historical documentation draft is reconciled rather than reintroducing its stale status claims.
- Actual owner cloud-write/read-back, independent production backup/restore and the remaining [TNL remediation gates](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/issues/128) remain open. No private dataset was inspected or changed during this documentation reconciliation.
