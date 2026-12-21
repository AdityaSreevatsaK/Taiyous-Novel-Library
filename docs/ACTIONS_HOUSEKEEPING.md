# GitHub Actions housekeeping and cost control

Owner-authorised scope, 20 December 2026. Current source, provider metadata and required checks are authoritative. No paid storage/compute, additional credentials or changes to billing, repository visibility, branch protection, private HF data, Cloudflare deployment history or user caches.

## Inventory at review

At master `8ac8ec5ea328f88e70e5134a4ed9392044b41755`: seven tracked workflows, 1,968 enumerated runs (175 from retired workflow files), 109 unexpired artefacts, 15,794,351 bytes. Breakdown: 62 routine catalogue benchmarks (25,359 bytes), 20 deployment packages (9,727,933 bytes), six preview packages (2,939,532 bytes), 21 dialogue benchmarks (3,101,527 bytes). All explicit retention was 14 days. No current explicit Actions dependency caches. Cache inventory and repository retention settings were inaccessible through the connector; do not infer zero cache usage or zero account storage. This is a dated observation, not current telemetry.

## Current workflows and policy

| Workflow | Preserve / optimise |
| --- | --- |
| Verify novel reader | Mandatory existing checks; cancel older runs of the same PR; catalogue benchmark printed to logs and summary, no redundant artefact; specialised review images/latency evidence seven days |
| CodeQL | PR-only supersession; retain master and weekly scans and manual dispatch |
| Auto deploy verified master | Exact current master Verify + CodeQL gate; retain serial dispatcher |
| Deploy Application | Independent validation + privacy/offline and live checks; seven-day required handoff only for publish; validation-only no upload |
| Deploy Design Preview | Manual or verified allowlisted feature PR only; manual Smart Reader uses the dispatched master revision; seven-day required handoff; preserve credential separation |
| Verify Disposable Hugging Face Dataset | Trusted provider-sensitive changes/manual; no artefact, keep actual acceptance |
| Maintain Cloudflare Pages deployments | Separate Cloudflare policy; weekly plan logs/summary, manual seven-day sanitised report; no redundant workflow-edit push |
| Maintain GitHub Actions storage | No scheduled execution; scoped reviewed master publication and manual plan/apply; no application/provider secrets or artefact upload |

Routine uploads: prefer none or one day. Diagnostics/deployment: seven days. Longer retention requires documented need. Required artefact transfers must fail closed; optional screenshots may report upload failure without bypassing functional tests. Raw Smart Reader benchmark acceptance must be retained or independently summarised before expiry; logs, PRs and Git history are evidence, not a production data backup. Do not add caches without measured benefit and scoped keys.

## Safe cleanup

The reviewed master workflow runs a one-time scoped apply when its definition is introduced/changed; future agents may use manual dispatch (default plan, explicit apply). The script paginates metadata, rejects incomplete inventories, logs exact candidate IDs and byte totals before any deletion, checks tracked references and rechecks resource state. It deletes only recognised redundant benchmark artefacts beyond one day, recognised old diagnostics/preview/deployment packages beyond seven days (protect cited diagnostic runs, direct references, two newest successful packages of each deployment/preview kind and active consumers), and stale caches of confirmed closed PRs or independently verified absent branches. Preserve recent and unknown caches, and live-branch caches except the exact reviewed reconstructible CodeQL TRAP family described below. Historical run deletion is restricted to cancelled runs of two retired workflows with no jobs, artefacts or tracked evidence reference, after 14 days. Successful/failed executions, current workflows, security and recovery evidence remain. Unknown resources are preserved. Stop on ambiguous failure; report partial counts; no blind retry. No new background schedule or cross-repository Actions permission.

Confirm exact successful DELETE responses and fresh remaining inventory, not just a plan or green CI. Bytes removed are known compressed artefact/cache bytes, not billing-meter savings. GitHub storage accounting and account-wide quota can lag or remain inaccessible. If the workflow/API lacks access, report blockers and use native repository Actions UI/owner-approved scoped CLI; never ask for tokens in chat. Do not remove the only rollback asset, private media or historical release evidence to reach a numeric target.

The user's request to optimise does not authorise changes to Cloudflare retention, private datasets, paid settings, branch protections or unrelated repos. Review this policy after material workflow changes; keep exact PR/run evidence and privately synchronise material coordination changes.

## Observed first live cleanup (20 December 2026)

[Run 50608490627](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50608490627) acknowledged 61 artefact and 62 cancelled retired-run deletions, 6,854,479 known compressed bytes. Fresh artefact inventory: 49 artefacts, 9,431,137 bytes (initial 110, 16,285,616 bytes). 20 caches totalling 249,082,541 bytes were observed; none selected by the initial closed-PR rule. Final run inventory failed on concurrent pagination; do not report the job as green or the entire inventory as verified. #174 merged at `af6f434705ff75b2700cd2b2ac6ffaf1cb92441d` after renewed Verify and CodeQL passed; its second apply and post-check succeeded. No paid settings changed; account billing and cache savings remain unverified. See [Project State](PROJECT_STATE.md).

## 21 December follow-up inventory

Before the reconciled #174 apply, the repository API listed 1,933 runs and 44 unexpired artefacts totalling 9,443,288 bytes. Eight current workflow files (including housekeeping) remain purposeful. All five explicit upload sites use seven days; routine catalogue benchmark archives are no longer produced. No explicit dependency cache actions remain. Repository settings, direct cache API and branch-protection details were unavailable to the connector; the existing native housekeeping job inventories caches with its repository-only token. Do not change account settings or branch protection. The updated job retries inconsistent inventory reads only and verifies absence of acknowledged deleted IDs; never retry ambiguous deletes. No additional schedule, paid resource or token.

## Verified second cleanup (21 December 2026)

[Run 50870899919](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50870899919) passed, including fresh deleted-ID absence verification: 21 artefacts (17 routine benchmark archives, four superseded deployment packages), 1,949,945 known bytes removed; 45 artefacts / 9,934,983 bytes became 24 / 7,985,038 bytes. No historical runs or caches deleted in this pass; 21 live-branch caches / 263,465,838 bytes observed. Cumulative acknowledged deletions: 82 artefacts, 62 cancelled runs, 8,804,424 known bytes. No billing-meter claim. CodeQL [50870899738](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50870899738) logged automatic commit-specific JavaScript TRAP uploads; no explicit npm cache is configured.

## Narrow CodeQL cache policy

Match only the observed `codeql-trap-1-<semver>-javascript-<40-hex-commit>` family on master. Retain at least two newest distinct commit keys for each CLI/cache compatibility version, all caches used or created within seven days, and unknown/incomplete metadata. Re-evaluate against the complete fresh cache inventory immediately before deletion; never log arbitrary cache keys or touch security analysis results. Cache misses are reconstructible. Keep CodeQL's existing scan and cache behaviour; this avoids sacrificing useful PR reuse without evidence. No extra schedule, credential or dependency. Live application of this refined rule requires green CI and separate deletion evidence.
