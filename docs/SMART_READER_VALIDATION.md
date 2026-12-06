# Smart Reader Formatter: validation and release gate

Smart Reader [#150](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/pull/150) remains a draft on `feature/smart-reader-formatting`. Do not merge without explicit owner post-benchmark approval. Production supports quoted dialogue only. The isolated preview uses fictional/local EPUBs, no private API. Feature head `b92cad7c01c4d115e1c00dce48bdf656c6928302` passed Verify [47639793252](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47639793252) and CodeQL [47639793233](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/47639793233), including Windows Chromium/Firefox, macOS WebKit and Linux Chromium. Long-chapter throttled-mobile p99 remains above the +100 ms overhead budget. Reconcile with master/security release and rerun gates.

[Isolated preview](https://smart-reader-preview.taiyous-personal-library.pages.dev/) supports fictional/local EPUBs only; verify deployed source SHA before claiming it matches the measured head. Baseline `c3ca6d1ace4fa58a0a9feba8fb2e4f471463834e`. Optimised quotes-only bypasses contextual classification; off bypasses decoration; smart uses selected evidence. Detection policy changes reload at canonical source CFI. No ML or external content requests.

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
