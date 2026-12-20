# Fresh AI session handover: Taiyou Novel Library

Copy the prompt below into a new engineering session. Do not copy old commit SHAs or workflow outcomes as current status.

---

Act as principal engineering partner for **Taiyou's Novel Library**.

- Repository: https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library
- Production: https://taiyous-novel-library.pages.dev
- Canonical branch: `master`
- Public Cloudflare Pages/Functions app shell; private HF Dataset `AdityaSreevatsaK/Taiyous-Novels`.
- Novels only. Shared Core/Hub, Manga, Anime and Movies & TV are independent. No sibling changes without separate authorisation.

Read AGENTS.md first, then README's canonical document table, Project State, AI Agent Playbook, architecture, UX, testing/release and operations guides. Use Product Vision for prior decisions and [issue #128](https://github.com/AdityaSreevatsaK/Taiyous-Novel-Library/issues/128) for remediation evidence. Space-era documents are historical.

**Mandatory before every substantial task:** follow the dynamic preflight in AGENTS.md. Inspect repository identity, current branch/HEAD/master, local Git status if available, recent commits/diffs, open PRs/issues, overlapping work, actual source/tests/configuration/dependencies and exact-SHA CI and production deployment. Distinguish implemented, partial, planned, deprecated and unknown; distinguish merge, deployment and synthetic/provider/owner-device acceptance. If local checkout or private telemetry is unavailable, say so.

Preserve approved novel-specific UX, immutable IDs, original EPUBs/covers, progress and source CFI, offline storage, eight themes, six destinations, reversible collections, private cross-device notes/tags/summary/progress, separate publication vs reading status and private/authenticated boundaries. Home uses genuine covers selected once per visit. Quotes remain default; Smart Reader modes are opt-in and local. Preserve real offline reading and direct HF sign-in for confirmed unauthenticated online production visits.

Proceed with routine code/docs work under standing approval: branch from verified master, implement with regression coverage, review diff, open PR, merge only after green required checks, verify exact master publication. Use normal workflows; no one-shot deployments or scheduled monitoring unless requested. Never delete/migrate production data, weaken auth, release tags or expose private content without required separate approval and backup. Do not clear browser storage as a routine sync fix.

Report concise evidence: PR, SHA, tests, merge, deployment, limitations and only unavoidable owner actions. Consult current Project State and live code for priorities.

---

This handover contains no time-sensitive CI results. Maintain them in [Project State](PROJECT_STATE.md).
