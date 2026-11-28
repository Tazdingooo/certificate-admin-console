# Acceptance evidence — A1 to A7

Captured: 2026-11-28T09:19:51.018Z (UTC)

Each scenario below was exercised with real HTTP requests against the real
Express app (fresh seeded SQLite database, ephemeral port). Per-scenario
transcripts show the literal request, literal response, DB state checks, and
a PASS/FAIL verdict against the assessment brief.

Regenerate: `node scripts/capture-evidence.js`  ·  run against a live demo app:
`./start.sh` then replay the requests with the shown `X-Actor` headers.

| Scenario | File | Result |
|----------|------|--------|
| A1 | `A1-*.md` | PASS ✅ |
| A2 | `A2-*.md` | PASS ✅ |
| A3 | `A3-*.md` | PASS ✅ |
| A4 | `A4-*.md` | PASS ✅ |
| A5 | `A5-*.md` | PASS ✅ |
| A6 | `A6-*.md` | PASS ✅ |
| A7 | `A7-*.md` | PASS ✅ |
