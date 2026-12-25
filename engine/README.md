# Standalone FC Coach engine (migration candidate)

This is the deterministic, local-only port of the current FC Coach server's validation, timestamp pairing, duplicate detection, result resolution, correction history, tactic assignment, opponent statistics, and coaching state logic. It uses the original analytical core. No hosted database or AI API is required for these deterministic operations. Image interpretation, coaching discussion and verification still happen in ChatGPT.

This candidate does **not** automatically write to Dropbox, and must not be used as a second live writer. Run `npm test` for a synthetic import, deduplication, pre-match opponent correction, coaching focus and export test.

## Proposed private skill workflow (not yet enabled)

- Use authorised Dropbox connector tools to list the established backup folder. Select the newest complete schema-version-1 snapshot. Retrieve the actual file content (not a summary or truncated text) to a temporary directory. Validate the latest revision, unique record IDs, and complete payloads. Stop on ambiguous or conflicting versions.
- Ask ChatGPT to extract and verify the user's original PS5 screenshots, retaining exact EXIF timestamps and SHA-256 where actually accessible. Images are never stored in the database. Use the same tool action argument shapes as the original Site, then run `node cli.mjs INPUT_SNAPSHOT REQUEST_JSON OUTPUT_SNAPSHOT RESULT_JSON` locally; inputs and outputs must be distinct private temporary files. Actions support `get_state`, `get_context`, `list_matches`, `get_opponents`, `export_data`, `set_profile`, `import_screenshots`, `set_tactics`, `pair_pending`, `correct_match`, `resolve_match`, `save_focus`, and `review_focus`.
- Verify the result and re-list the source folder immediately before publishing a mutation. If the source changed, stop and rebase against the latest snapshot; do not overwrite or discard records. Only one mutation workflow may run at a time. Use append-only timestamped backup names and never overwrite a previous file. A successful new snapshot should be duplicated to the dedicated read-only dashboard app folder; verify both copies and report any failure. Do not write a snapshot for read-only actions or duplicate/unchanged imports.
- Test the new workflow against a copy, including a real backup read, user-approved test import, and verified upload. Keep the existing Site, live database, backup instructions and schedule operating until the user confirms the new workflow is authoritative. Disable old writes only after the new workflow passes and the latest live data has been migrated. Do not delete the live Site or backups.

No private match data belongs in source control.
