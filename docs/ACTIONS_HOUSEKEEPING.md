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
| Deploy Design Preview | Manual or verified allowlisted feature PR only; manual Smart Reader uses the dispatch SHA on master after branch retirement; seven-day required handoff; preserve credential separation |
| Verify Disposable Hugging Face Dataset | Trusted provider-sensitive changes/manual; no artefact, keep actual acceptance |
| Maintain Cloudflare Pages deployments | Separate Cloudflare policy; scheduled plan logs/summary, manual seven-day sanitised report; no redundant workflow-edit push inventory |
| Maintain GitHub Actions storage | No scheduled execution; scoped reviewed master publication and manual plan/apply; no application/provider secrets or artefact upload |

Routine uploads: prefer none or one day. Diagnostics/deployment: seven days. Longer retention requires documented need. Required artefact transfers must fail closed; optional screenshots may report upload failure without bypassing functional tests. Raw Smart Reader benchmark acceptance must be retained or independently summarised before expiry; logs, PRs and Git history are evidence, not a production data backup. Do not add caches without measured benefit and scoped keys.

## Safe cleanup

The reviewed master workflow runs a one-time scoped apply when its definition is introduced/changed; future agents may use manual dispatch (default plan, explicit apply). The script paginates metadata, rejects incomplete inventories, logs exact candidate IDs and byte totals before any deletion, checks tracked references and rechecks resource state. It deletes only recognised redundant benchmark artefacts beyond one day, recognised old diagnostics/preview/deployment packages beyond seven days (protect cited diagnostic runs, direct references, two newest successful packages of each deployment/preview kind and active consumers), and stale caches of confirmed closed PRs or independently verified absent branches. Retain recent, live-branch and unclassified caches. Historical run deletion is restricted to cancelled runs of two retired workflows with no jobs, artefacts or tracked evidence reference, after 14 days. Successful/failed executions, current workflows, security and recovery evidence remain. Unknown resources are preserved. Stop on ambiguous failure; report partial counts; no blind retry. No new background schedule or cross-repository Actions permission.

Confirm exact successful DELETE responses and fresh remaining inventory, not just a plan or green CI. Bytes removed are known compressed artefact/cache bytes, not billing-meter savings. GitHub storage accounting and account-wide quota can lag or remain inaccessible. If the workflow/API lacks access, report blockers and use native repository Actions UI/owner-approved scoped CLI; never ask for tokens in chat. Do not remove the only rollback asset, private media or historical release evidence to reach a numeric target.

The user's request to optimise does not authorise changes to Cloudflare retention, private datasets, paid settings, branch protections or unrelated repos. Review this policy after material workflow changes; keep exact PR/run evidence and privately synchronise material coordination changes.

### Trigger correction after #173

The workflow-edit push triggered an obsolete Smart Reader branch checkout and a simultaneous Cloudflare inventory that safely stopped on an in-flight/unknown deployment. Remove those two redundant push triggers, keep manual/scheduled/verified-feature paths and synthetic tests. No Cloudflare deletion occurred. The retired Smart Reader feature branch is not needed for a manual static preview of merged master.

### First live cleanup (20 December)

[Run 50608490627](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/actions/runs/50608490627) confirmed 61 artefact DELETEs and 62 cancelled-run DELETEs, removing 6,854,479 known bytes from its initial 110-artefact, 1,975-run inventory. It found 20 caches (249,082,541 bytes), none selected by the initial closed-PR rule. The final run inventory changed during pagination due to concurrent Actions activity; the job therefore failed its post-check even though DELETEs were acknowledged. An independent subsequent artefact list returned 49 artefacts (9,431,137 bytes). The follow-up adds bounded read-only inventory retries and exact removed-ID absence verification, not retries of mutations. It also checks stale cache references against the live branch inventory without logging cache keys. Billing state and repository-level retention settings remain unverified; no paid settings changed.
