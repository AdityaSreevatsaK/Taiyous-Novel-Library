# Product Vision and Evolution

This is a historical decision record, not a live implementation inventory. Read [AGENTS.md](../AGENTS.md), the [UX contract](UX_BEHAVIOUR_CONTRACT.md), [architecture](ARCHITECTURE_AND_DATA_LIFECYCLE.md), [operations guide](OPERATIONS_DECISIONS_AND_BACKLOG.md), and [project state](PROJECT_STATE.md). The active remediation register is [issue #128](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/issues/128).

## Product intent

A personal, book-first EPUB library with dependable long-form reading, genuine cover artwork, deliberate offline storage, reversible personal organisation and private-by-data cloud access. Reliability and ownership take precedence over feature count. Retain the existing Sun identity, theme identifiers and desktop/mobile accessibility. Keep the novel, manga, anime and film products independent unless a separately scoped, tested integration is justified.

## Decisions worth preserving

| Decision | Rationale |
| --- | --- |
| Public Cloudflare Pages shell and private HF dataset, rather than HF Spaces hosting | Keep the application installable and private content behind server-side authorisation. |
| Stable novel IDs and compatible readable folder paths | Preserve identity and avoid breaking existing EPUB and personal-state references. |
| Six primary navigation destinations; Analytics within Master Controls | Keep browsing uncluttered without weakening protected operations. |
| Feature a genuinely loaded cover and show its matching metadata | Avoid misleading hero descriptions (PR #107). |
| Distinguish publication status from personal reading status | Story Complete does not mean personally Finished. |
| Explicit Add and Remove collection actions, and intentional offline saves | Preserve reversibility and avoid unexpected storage growth (PR #109). |
| Bulk personal state, selective revision-safe updates and explicit conflict handling | Avoid speculative per-book requests and silent cross-device overwrites (PR #110 and later remediation). |
| No forced shared progress schema, synthetic substitutes for real covers or unapproved bulk data operations | Protect product-specific semantics, content integrity and owner agency. |

## Historical lessons

- A missing catalogue does not imply an empty dataset. Preserve local originals and independently verified backups before recovery.
- Public OAuth client metadata must not be intercepted by a blanket access gate; private APIs must remain authenticated.
- Timestamps cannot replace provider revision checks. Preserve pending edits and resolve conflicts explicitly.
- Test real rendered EPUB iframe geometry, chapter-end markers and CFI restoration, not just outer CSS.
- Distinguish PR checks, master checks, completed deployment and real-device/provider acceptance.

## Maintainer reading order

Start with AGENTS.md and the README's canonical document table. Use the UX contract for UI decisions, architecture for data boundaries, the testing/release runbook for verification, and operations for incident recovery. Use the live issue register for prioritisation; do not revive outdated draft PRs from historical notes.

The original three-document draft dated 21 November 2026 is preserved at [commit a35b2dd1](https://github.com/AdityaSreevatsaK/Taiyous-Personal-Library/tree/a35b2dd1b19a47fa84086e24c96887b0c7781e51/docs). Its status/roadmap predates the merge of PR #110 and is superseded, not an active instruction. The design exploration branch is a separate preview, not a production replacement.
