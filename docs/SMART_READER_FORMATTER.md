# Smart Reader Formatter: experimental validation

## Research and design
- Direct speech identification without quotation marks is a distinct difficult task: https://aclanthology.org/2024.latechclfl-1.25/
- LitBank annotates direct speech (including dash conventions) separately from scare quotes and quoted titles: https://github.com/dbamman/litbank
- Quotation identification and speaker attribution are separate tasks: https://aclanthology.org/2023.acl-short.64/

Iteration 1: retain the existing quote-only baseline and introduce chapter-local structural rules.
Iteration 2: require multiple speaker labels, exclude status/metadata and actual HTML list items, treat ASCII dashes as dialogue only with attribution, and require contextual pairs instead of treating first-person narration as dialogue.
Iteration 3: evaluate conservative/balanced/aggressive evidence thresholds on original positive and negative fixtures. Evidence tiers are not calibrated probabilities. No numerical accuracy claim until independent labelled evaluation.
Iteration 4: test the actual reader and source-CFI round trips. Build a static, private-API-free preview for desktop and mobile. Open local EPUBs on the device; no network classifier or text storage.
Future: evaluate independent licensed/authorised dialogue annotations; establish precision, recall, span F1 and false-positive narrative rate separately by format. Compare with a small local classifier only if rules demonstrably miss meaningful speech. Whole-novel profiling and internal-thought inference are not implemented.

## Release gate
Feature branch only until preview build, full CI, CFI compatibility, desktop/mobile and representative reading samples pass. No private production OAuth in the preview. Default production detection remains Quotes only; smart mode is opt-in. Do not merge solely because unit tests are green. Physical device and real-book acceptance are distinct from CI; do not claim them without evidence. Keep public fixtures fictional and never upload private novel text.

Cross-platform acceptance matrix: Ubuntu Chromium, Windows Chromium, Windows Firefox and macOS WebKit, each using desktop/mobile viewport sizes and the real compiled isolated preview. The tests do not represent native iOS or Android hardware. The authored holdout logs block-level precision and recall by sensitivity, separately from exact-span tests; these metrics are synthetic only and cannot establish real-book accuracy.

## Performance optimisation
Default quote-only mode uses only the production quote parser and does not create inferred spans. Disabled mode skips decoration entirely. Structure/smart create only allowed evidence spans. Changing detection policy reconstructs the rendition from its original EPUB using the last canonical source CFI; other typography/theme changes do not reconstruct it. This trades a deliberate setting-change reload for lower steady-state chapter cost. Full reader navigation/resume and cross-platform tests must pass. Feature remains draft pending measured p95/p99 review and explicit owner merge approval.

Reproducible latency benchmark: scripts/dialogue_performance_benchmark.mjs compiles the exact pinned deployed baseline and current implementation with the same dependency lockfile, alternates order over 200 samples per mode/fixture, records raw samples plus p50/p95/p99 and span counts, tests 4x CPU throttling, and asserts quote-only output span count equals baseline. Use the GitHub CI dialogue-performance artifact and logs to assess budgets. These are component timings, not full navigation or physical mobile measurements; timings are a manual review gate, not an automatic production merge.

## Post-rename reconciliation and allocation reduction
The feature branch incorporates master `03e3c9d1d55f32582cef77f1723cc867b57054f7`, including the public API hardening, deployment identity corrections and current documentation. Reuse per-paragraph trimmed text, validity and attribution regex matches across classifier passes; preserve the previous chapter-wide context rules. Traverse the original and rendered trees in parallel instead of allocating one temporary pair per node. The original source clone and bidirectional CFI safety checks remain. Rerun the same interleaved benchmark and cross-platform matrix; previous measurements are historical, not evidence for this revision. Keep the draft and explicit owner merge gate. See [prior latency evidence](SMART_READER_VALIDATION.md).

## Repeatability and production quote-only isolation
The default quote-only renderer and rendition hook delegate to a byte-identical copy of the deployed production module from `03e3c9d1d55f32582cef77f1723cc867b57054f7`; its empty data attribute is supported by the reader's style selector. Quote markup and canonical CFI equivalence are regression-tested. The isolated experimental path retains contextual evidence and original-document CFI protection. The performance workflow now runs two independent 1,000-sample repetitions per device/fixture/mode (2,000 per configuration), comparing exact production, b92cad7c, 50043c3c, and the candidate in the same runner, with seven interleaved modes. Capture total, synchronous decorator, subsequent forced layout, separately measured classifier, paired deltas, raw samples, runner metadata and output parity. This is not a GC profiler or full-navigation latency test. Percentiles of different metrics must not be subtracted to estimate unmeasured phases. Evaluate both repeats separately; noisy tails are not grounds to cherry-pick or waive budgets. No performance outcome claimed before the new jobs finish; #150 remains draft.

The first expanded benchmark exceeded the mobile job timeout and produced multi-second tails in unchanged production. The revised harness uses fresh browser processes in bounded 100-sample batches, yields outside timed trials, preserves raw samples and partial checkpoints, and verifies final sample counts. No outlier deletion or forced GC. The preview test now verifies that reset inherits the global smart policy, then switches explicitly to quotes and asserts unchanged production markup. See [validation evidence](SMART_READER_VALIDATION.md).


## Reader lifecycle regression (14 December)
Cancelled pre-render EPUB.js instances defer Book.destroy() until their readiness/opening promises settle; cancelled effects cannot attach a new rendition. Existing renderer queue shutdown remains. Regression coverage captures full browser error stacks and rapid detection changes plus leave/reopen. Revalidate current head across all preview engines and existing latency budgets. No change to classifier or stored CFI schema. A malformed EPUB whose upstream opening never settles remains a distinct library lifecycle limitation.
