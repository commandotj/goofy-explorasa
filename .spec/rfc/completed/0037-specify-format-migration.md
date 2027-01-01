# RFC 0037: Migrate .spec to specify 4-digit format

**Status:** Implemented

## Summary

Bring `.spec/` into the format the `specify` CLI reads: 4-digit RFC ids, an English `**Status:**` line in every RFC, ROADMAP rows that link to RFC files, and one TASK_TRACKING checkbox line per RFC. After this, `specify validate`, `advance`, `archive`, and `sync-check` work on this repo.

## Problem

`specify init` reports no RFCs here: it finds ids only from ROADMAP links, and ROADMAP has none. The RFC files used 3-digit names, a table row for status, Chinese status words, and body checkboxes. `specify` rejects all four, so RFC status changes are hand-edited and drift between ROADMAP, TASK_TRACKING, and the RFC header.

## Goals

- Rename the 36 RFC files from `NNN-` to `NNNN-` (done with `git mv`; history is kept).
- Give each RFC a `**Status:** <word>` line, mapped from today's status. Draft covers not started. Approved covers in progress, and also RFC-019 (P1 delivered, P2 open). Implemented covers delivered. Pending covers deferred (RFC-030).
- Remove the duplicate `状态` table row from each RFC so status lives in one place.
- Replace body checkboxes in the 15 active RFCs with `✅` and `⬜` list items. Content and checked state stay.
- Rewrite ROADMAP rows so the RFC column links to the file and the status column uses the English status word. Keep phase, title, and notes columns.
- Add one TASK_TRACKING line per RFC in the form `- [x] … RFC NNNN …`, with archived RFCs checked. Keep the existing per-RFC sections.
- Fix the 3 stale RFC-035 paths in `docs/superpowers/plans/2026-08-08-rfc-035-icon-assets.md` (done).

## Non-goals

- Rewriting prose references such as `RFC-036` in RFC bodies, code comments, and tests. They stay as display labels.
- Changing any RFC's scope, design, or acceptance text.
- Changing which RFCs are active, completed, or deferred.
- Moving checkbox progress into TASK_TRACKING.

## Design

- Mapping by ROADMAP symbol: ⏳ to Draft, 🔨 to Approved, ✅ to Implemented, ⏸️ to Pending. The original Chinese note stays in the ROADMAP notes column.
- Files already under `completed/` get Implemented, including the P0-only RFCs 013, 014, and 023. ROADMAP notes keep the "P1 open" caveat.
- RFC 0030 stays in `rfc/` with Pending. Archiving it to `pending/` is a separate decision.
- The migration is a one-off script run from the scratchpad, not committed. Each step is checked with `specify validate` per file, then `specify sync-check` for the whole tree.
- The row `deliver` appended to the end of ROADMAP is moved into the main table during the rewrite.
- `AGENTS.md` names `.cursor/skills/explorasa-rfc-*`, which are not on disk. It needs a one-line note that RFC ids are now 4 digits. That edit is part of this RFC.

## Acceptance

- `specify init` lists all 36 existing ids and returns next id 0038.
- `specify validate` passes on every RFC file.
- `specify sync-check` passes with no errors.
- ROADMAP status words and RFC `**Status:**` lines agree for every id.
- No RFC body contains `- [ ]` or `- [x]`.
- `git diff` shows renames for all 36 files, and no change to any RFC section other than the header and the checkbox lines.
