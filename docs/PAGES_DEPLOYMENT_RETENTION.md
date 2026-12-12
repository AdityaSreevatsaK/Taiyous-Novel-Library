# Cloudflare Pages deployment retention

Owner-approved policy, 7 December 2026. The screenshot showed 144 deployments. Cloudflare retains the 100 most recent and current production, plus younger versions under its 30-day policy. Historical deployment URLs and rollback capability disappear permanently when deleted.

The **Maintain Cloudflare Pages deployments** workflow uses the existing protected `standalone-staging` environment, `CF_ACCOUNT_ID`, `CF_API_TOKEN`, and `CF_PAGES_PROJECT`. Only the renamed repository's master branch and exact Pages project `taiyous-personal-library` are allowed. No Hugging Face access or app data changes. Cloudflare Pages Write permission is required for deletion; do not broaden permissions automatically.

## Procedure

1. Open Actions > Maintain Cloudflare Pages deployments > Run workflow (master). Leave mode **plan**. A weekly scheduled run and the initial master push also generate plans only.
2. Review the run summary and sanitised `pages-retention-report` artefact. Active production is the provider's canonical deployment, not the newest timestamp. Keep five additional successful production rollback targets, project latest, latest per branch/environment, every aliased deployment, and latest successful Smart Reader preview. The conservative floor can exceed seven, particularly retired branch aliases; no force deletion. In-flight/unknown states, incomplete pagination, missing canonical deployment and inconsistent snapshots abort.
3. For actual deletion, pause deployments and avoid all manual rollbacks while applying, including external Cloudflare Git builds. Run the workflow manually with mode **apply**, the exact reviewed fingerprint, and the paused checkbox. A changed inventory aborts; obtain a fresh plan. Never bypass safeguards to reach a numerical target.
4. Check the deletion audit and fresh remaining inventory. The script rechecks provider pointers and candidate aliases immediately before each non-force DELETE. It stops at the first failure, saves successful deletions, and never retries an ambiguous write. An external concurrent rollback remains a race: the operator must pause deployments/rollbacks. If partial, run a new plan, not an old apply. Resume normal deployment after verification.

Scheduled maintenance is read-only, not unattended deletion. The first live run tests actual provider schema and credential access; passing synthetic tests alone does not prove it. The report includes only deployment identity/status/branch/alias/date and decisions; never publish raw provider configuration, secrets or tokens. Public app hostname and private storage remain unchanged.

Sources: [Cloudflare deployment retention](https://developers.cloudflare.com/pages/platform/limits/#deployments), [deletion API](https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/delete/), [preview restrictions](https://developers.cloudflare.com/pages/configuration/preview-deployments/), [rollback and bulk-deletion precautions](https://developers.cloudflare.com/pages/platform/known-issues/#delete-a-project-with-a-high-number-of-deployments).
