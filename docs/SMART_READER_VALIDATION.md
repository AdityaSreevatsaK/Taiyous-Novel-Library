# Smart Reader Formatter: validation and release gate

Smart Reader [#150](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/150) merged on 14 December 2026 at `c40263fcc5cdff8285ae923454f32b61ef8393d6` with explicit owner approval. Quotation-only remains the default; disabled, structural and smart contextual detection are opt-in, with local per-novel overrides. Local rules only, no external AI service. Representative real-novel accuracy and physical-device latency remain unverified. Entries below are dated historical benchmark iterations, not current release blockers.

[Intended isolated preview](https://smart-reader-preview.taiyous-novel-library.pages.dev/) supports fictional/local EPUBs only; verify deployed source SHA before claiming it matches the measured head. Baseline `c3ca6d1ace4fa58a0a9feba8fb2e4f471463834e`. Optimised quotes-only bypasses contextual classification; off bypasses decoration; smart uses selected evidence. Detection policy changes reload at canonical source CFI. No ML or external content requests.

## p50 / p95 / p99 (ms)

200 interleaved samples per mode, 8 synthetic device/fixture configurations, 4,800 measured samples. Formatter plus forced layout only, excluding full navigation, download and EPUB parsing. Mobile is Chromium 4x CPU throttle, not physical hardware.

| Device / fixture (words) | Baseline | Optimised quotes | Optimised smart (balanced) |
| --- | --- | --- | --- |
| Desktop short (359) | 0.5 / 0.8 / 1.1 | 0.5 / 0.8 / 1.5 | 0.7 / 1.1 / 4.9 |
| Desktop representative (1769) | 1.4 / 2.1 / 3.2 | 1.4 / 2.2 / 3.1 | 2.0 / 3.0 / 6.0 |
| Desktop long (7050) | 4.0 / 9.7 / 23.2 | 4.0 / 11.6 / 35.9 | 6.1 / 13.2 / 25.9 |
| Desktop unquoted (1721) | 0.6 / 1.0 / 1.5 | 0.6 / 1.0 / 1.5 | 1.7 / 3.4 / 10.3 |
| Mobile short (359) | 1.9 / 2.7 / 3.5 | 2.0 / 2.7 / 7.9 | 2.6 / 3.5 / 6.2 |
| Mobile representative (1769) | 5.1 / 6.2 / 35.4 | 5.1 / 6.1 / 40.8 | 7.6 / 8.9 / 18.1 |
| Mobile long (7050) | 17.0 / 28.2 / 74.0 | 17.0 / 24.5 / 66.2 | 25.8 / 40.8 / 198.9 |
| Mobile unquoted (1721) | 2.5 / 3.1 / 6.0 | 2.5 / 3.3 / 4.8 | 7.0 / 9.1 / 15.2 |

Quotes span counts exactly match baseline. Smart long-mobile p99 overhead +124.9 ms exceeds +100 ms budget; p95 +12.6 ms. Long mobile classifier p99 47.7 ms (baseline 4.6 ms). Tails noisy; earlier fixtures/runners differ. Raw samples published in Verify dialogue-performance artefact. Keep draft; profile tail stalls, repeat benchmarks, reconcile master, rerun preview/navigation and obtain explicit owner approval. Real-novel precision/recall and physical-device performance remain unverified.

## 7 December: follow-up profiling plan
The 50043c3c run [47686409425](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47686409425) passed full functional CI and CodeQL, but desktop long smart p99 87.8 ms versus 28.9 ms baseline (+58.9), and simulated mobile long quote-only p99 191.8 versus 89.4 (+102.4) exceeded the respective +50/+100 ms overhead budgets. Smart mobile long p99 61.1 versus 89.4 improved in that run, not proof of a consistent improvement. Preview run 47686828424 published exact 50043c3c. The next candidate restores the byte-identical production quotation decorator/hook and profiles seven modes across two independent 1,000-sample repetitions per configuration. Keep the owner approval gate. The new benchmark is pending; no real-device or root-cause claim.

## 7 December: first expanded run and correction
[Verify 47695968207](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47695968207) at bdff8bee: core verification and CodeQL passed, all four preview matrix jobs timed out at the same incorrect assertion (resetting the novel override inherits global smart, not quotes); desktop repetitions completed; mobile repetitions cancelled at the 90-minute job limit after short/representative fixtures. No release clearance.

Representative desktop total p95/p99 (ms): repeat 1 production 2.2/27.5, quote candidate 2.2/22.6, smart candidate 3.0/34.6; repeat 2 production 2.3/22.9, quote candidate 2.2/23.0, smart candidate 2.9/33.8. Long desktop total p99 production 6297.9 and 6450.1 ms versus smart 6582.9 and 6599.6 ms; corresponding smart classifier p99 only 2.0 and 2.4 ms. Multi-second stalls in unchanged production and experimental paths indicate the continuous stress harness is not reliable for release assessment. This is not proof of a specific GC root cause. Partial mobile representative results: production 8.6/43.4 and 13.9/50.0; quote candidate 7.2/47.6 and 13.9/53.3; smart candidate 11.9/57.0 and 26.4/83.1. Long mobile results absent.

Correct preview assertions to verify inherited smart mode and explicitly select global quotes before checking production markup. Split each 1,000-sample fixture into ten fresh Chromium processes of 100 samples, yield between interleaved rounds, retain all raw observations and aggregate exact sample counts. Save partial results after each batch and publish on failure where possible; incomplete reports are not acceptance. No forced GC or discarded outliers. Repeat all four device/repetition jobs, then inspect p95/p99 and per-batch consistency. Keep draft pending explicit owner approval.

## 12 December review of completed 7 December benchmark

Exact feature head `f021de1a627d6259e3cc3a649e579ecd6fcd25a1`, [Verify 47760921403](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47760921403): all four browser matrix jobs and four independent performance jobs passed, with 1,000 samples per mode/fixture/repeat. Read the DIALOGUE_PROFILE log summaries; raw artefacts remain available in that run. Values below are total decorator plus forced layout p95/p99 (ms), not full chapter navigation.

| Device / repeat / fixture | Production | Candidate quotes | Candidate smart | Smart p99 overhead |
| --- | --- | --- | --- | --- |
| Desktop 1 representative | 3.0/5.1 | 3.0/4.1 | 4.4/6.5 | +1.4 |
| Desktop 2 representative | 1.9/2.8 | 1.9/2.9 | 2.7/4.1 | +1.3 |
| Desktop 1 long | 11.7/18.0 | 11.7/15.9 | 14.7/20.1 | +2.1 |
| Desktop 2 long | 8.4/13.6 | 7.4/13.4 | 11.2/17.8 | +4.2 |
| Simulated mobile 1 representative | 10.4/18.3 | 9.6/18.2 | 13.2/22.2 | +3.9 |
| Simulated mobile 2 representative | 13.1/19.2 | 8.3/18.0 | 9.7/20.2 | +1.0 |
| Simulated mobile 1 long | 38.0/52.1 | 36.9/50.6 | 52.7/63.0 | +10.9 |
| Simulated mobile 2 long | 33.7/40.4 | 31.5/42.0 | 41.6/50.7 | +10.3 |

All 16 device/repeat/fixture summaries for both candidate modes were within the previously stated +50 ms desktop / +100 ms simulated-mobile p99 overhead budgets. Long mobile paired-delta p99 was 38.9 and 30.1 ms. The previously reported multi-second stalls were not reproduced by the revised harness; this does not prove a GC root cause. No new classifier optimisation is justified by these results alone. Reconciled feature with master `3fb3c9c3a03524816074f71cbc577df188095652` (scroll spine, footer/Hub and deployment retention); rerun all gates for the new head. Enforce the existing p99 budgets in CI after preserving all raw samples. Keep draft; representative real-novel accuracy, physical device latency, exact preview publication and explicit owner approval remain distinct requirements.


## 14 December: rebase/reconciliation and cancellation fix

Previous head `4ece0ba5d4a740e9509537f644db13ebed63e8bb`: [Verify 49010804170](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49010804170) passed all four performance and four cross-browser preview jobs; main browser smoke failed with `Cannot read properties of undefined (reading 'navigation')`. CodeQL passed. This is consistent with EPUB.js clearing Book.loading during cleanup while its pending loadNavigation callback still resolves loading.navigation. The log only contained the message, not a stack, so the exact failing callback is not proven. The candidate waits for both ready and opened, defers destruction of a cancelled pre-render Book until opening settles, and avoids restarting fallback display after cancellation. Browser tests retain error stacks, exercise rapid policy switching and leave/reopen. No classifier or budget changes. Reconciled with master `2568ce65d399e8cb61dc0012712421447bc56fe3` using the verified GitHub merge tree (includes personal-state recovery, theme selector, new origin and direct sign-in). New CI and exact-head preview pending. The old preview was decommissioned; the existing master preview workflow targets the new project and static-only alias. Quote-only remains default, smart opt-in; no private dataset changes. Physical device and representative real-book accuracy remain unverified; explicit owner approval still required.


### Preview test correction, 14 December
Head `c7aa42f61af2da2a7c7d318cccb7fb8f9a1f6512`, Verify [49277368835](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49277368835): main verify and CodeQL passed. Linux Chromium and Windows Chromium/Firefox preview jobs failed on the new leave/reopen test because the still-open preferences shade intercepted the novel-details button. Close the actual preferences panel via its accessible close button and assert the shade is detached before navigation. Preserve rapid mode changes, reopen checks, content checks and uncaught error assertions; no forced click, timeout inflation or production UI change. Remaining previous-head jobs were not yet complete when inspected. Fresh exact-head CI and preview remain required.

## 14 December: owner-approved release

#150 merged at `c40263fcc5cdff8285ae923454f32b61ef8393d6`. Merge record identifies approved feature head `787c5726`, Verify [49278101945](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49278101945), CodeQL [49278102129](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49278102129) and preview [49288787806](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/49288787806). Quotes default; structure/smart experimental opt-in and local. Earlier failed benchmark/preview entries remain historical. Independent real-novel accuracy and physical-device latency still require acceptance. Re-run functional, CFI and applicable performance gates for changes; branch-specific jobs are not guaranteed on ordinary master pushes. No external model or text upload.
