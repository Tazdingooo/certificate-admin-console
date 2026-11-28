# AI interaction evidence — sessions

This directory must hold the original native exports of every AI session used
from planning through final documentation (user prompts, assistant responses,
tool calls, file edits, commands, errors, timestamps, model identifiers), per
§5 of the assessment brief.

## How to contribute a session export (Cursor)

1. In Cursor, open the AI panel / session history for this build conversation.
2. Export the full conversation natively (JSON, JSONL, Markdown, text, or HTML —
   whichever Cursor offers) and save it into this directory.
3. Add one row to `../session-index.csv`: session_id, tool, model, started_at,
   ended_at, export_file (relative path), purpose, related_commits.
4. Keep the export in git; do not redact substance — only credentials/private
   third-party data may be replaced with `[REDACTED: reason]`.

Do not substitute a curated prompt list or screenshots for the native export.
An empty `ai/sessions/` with an unfiled export makes the submission unreviewable.

## What belongs here (from this build)

- The planning/build session for the certificate admin console
  (Node/Express/SQLite + React, A1–A7), exported natively from Cursor.
