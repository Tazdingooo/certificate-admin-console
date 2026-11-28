# Certificate Admin Console

Internal admin console for a multi-tenant training platform. Tenant admins review
course completions, issue/revoke certificates with full audit trails, and export
certificate data to CSV — with strict tenant isolation, idempotent bulk issuance,
and tenant-local date handling (including DST).

Built for the Ocean AI Labs Beijing technical interview assessment.
Stack: Node + Express + SQLite (`better-sqlite3`, file-based WAL) + React/Vite.

```
start.sh                              # one command: install → seed → build → start
server/                                 # Express API + schema + seed
  index.js           # entrypoint (PORT, DB_PATH)
  app.js             # app factory (+ static React build + SPA fallback)
  certificates.js    # routes: me, courses, list, detail, revoke, bulk-issue, export
  db.js              # schema (WAL), openDatabase, seedIfEmpty
  seed.js            # demo data (East/West, alice@east.test, bob@west.test)
  time.js            # tenant-local date/datetime from UTC via Intl IANA tz
  serial.js          # per-tenant serial sequence (EAST-0000001 …)
  tenant.js          # X-Actor actor middleware
scripts/
  generate-large.js  # 100k East certificates → data/large.db (leaves app.db alone)
  verify.js          # boots app on ephemeral port + asserts A1–A7
client/                      # React app (Vite)
AGENTS.md                    # conventions for anyone/AI touching this repo
ai/                          # AI interaction evidence (Section 5)
written-answers.md           # Section 6 (candidate completes without AI)
```

## Quick start (one documented command)

```bash
cd /Users/sijieliu/work/certificate-admin-console
./start.sh
# defaults: data/app.db, PORT=3000
# open http://localhost:3000
```

`./start.sh` runs `npm install` (deps from `package.json`), `npm run seed`
(idempotent; only seeds if the database is empty), `npm run build`, then
`npm start`. You can override `PORT` and `DB_PATH`:

```bash
PORT=4000 DB_PATH=data/app.db ./start.sh
```

## Demo actors (no login UI; identify via `X-Actor` header)

| Actor | Header `X-Actor` | Tenant | Timezone | Bound to |
|-------|------------------|--------|----------|----------|
| Alice | `alice@east.test` | East Region | Australia/Sydney | East only |
| Bob   | `bob@west.test`   | West Region | Australia/Perth | West only |

In the UI use the actor switch at top-right. With `curl`:

```bash
curl -s -H 'X-Actor: alice@east.test' http://localhost:3000/api/me
```

## Product scope (§3) & acceptance scenarios (§4)

Core workflows are all wired: certificate list (search learner name OR serial,
paginate, sort, loading/empty/error states), bulk issue with per-learner
outcomes (`issued` / `skipped:incomplete` / `skipped:already_certified`),
certificate detail with revocation confirmation + audit trail, and CSV export
that mirrors the current search + sort.

Below is how each acceptance scenario is engineered, followed by exact
reproduction steps.

### Data model (all tenant-scoped)
`tenants` / `admins` / `courses` / `learners` / `enrollments` / `certificates`
/ `audit_events` / `idempotency_keys` / `counters`. Serials are unique per
tenant (`EAST-0000001` …). `certificates` carries
`UNIQUE(tenant_id, course_id, learner_id)` — one certificate ever per learner
per course (revoked certs still occupy the slot, so no re-issue), which is the
source-of-truth defense-in-depth for A2/A4. `issued_local_date` is precomputed
from UTC + the tenant IANA timezone at insert time so sorting/export never
depend on the DB knowing timezones.

### A1 — Tenant isolation
Every query is `WHERE tenant_id = <actor's tenant>`. A cross-tenant detail
request returns 404 (indistinguishable from missing). Cross-tenant bulk-issue
is rejected with zero certificates and zero audit events.

### A2 — Retry safety
Bulk-issue uses an `idempotency_key`. The check → execute → store critical
section runs **synchronously with no `await`** (`better-sqlite3` is synchronous
and Node is single-threaded), so concurrent/sequential callers with the same key
serialize naturally: one logical operation, at most one certificate per learner,
exactly one audit event per issuance, and all callers replay the same stored
result.

### A3 — Key misuse
The idempotency key fingerprint is `sha256(tenantId + canonicalJson(payload))`
over the **entire request body minus the key itself** (canonical JSON with
sorted keys). Reusing a key with a different course or any different payload
returns **409**, does not execute, and does not overwrite the first result.

### A4 — Learner outcomes
Only `completed` learners without an existing certificate are issued. Incomplete
→ `skipped/incomplete`; already certified → `skipped/already_certified`.

### A5 — DST and tenant-local date
Same UTC instant (`2026-01-10T13:30:00Z`) renders differently per tenant:
- East (Sydney): `2026-01-11 00:30`
- West (Perth): `2026-01-10 21:30`

Sorting and CSV order use the tenant-local calendar date (with `rowid` as a
stable tiebreak so equal sort keys keep the same relative order).

### A6 — Export growth (100,000 rows)
`npm run gen:100k` generates 100k East certificates into `data/large.db` (the
default `data/app.db` quick-start dataset is **not** touched). The export
endpoint streams from a **dedicated read connection** (WAL mode) with
chunked writes + event-loop yields, so the certificate list keeps responding
while an export runs. Repeated exports are byte-identical (stable ties).
Measured: full 100k export ≈ 0.85 s (limit 60 s).

### A7 — Revocation audit
First revoke flips `active → revoked`, sets `revoked_at`, and writes exactly one
`revoked` audit event. A repeat request is a no-op that writes no duplicate
event and returns the same result.

## API (all routes require `X-Actor`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/me` | Resolved actor + tenant |
| GET | `/api/courses` | Actor's tenant courses |
| GET | `/api/certificates?search&sort&dir&page&pageSize` | List (search learner name OR serial) |
| GET | `/api/certificates/:id` | Detail + audit trail (404 cross-tenant) |
| POST | `/api/certificates/:id/revoke` | Revoke (idempotent) |
| POST | `/api/certificates/bulk-issue` | `{ courseId, idempotencyKey }` |
| GET | `/api/certificates/export?search&sort&dir` | Streamed CSV, mirrors list search+sort |

`sort` whitelist: `learnerName`, `serial`, `courseTitle`, `issuedDate`, `status`.

CSV columns: `Learner Name,Course Title,Serial Number,Issue Date` (tenant-local
`YYYY-MM-DD HH:mm`).

## Reproducing A1–A7

### Automated (recommended)

```bash
npm run verify
# Boots the real app against a throwaway DB on an ephemeral port,
# asserts A1–A7, prints pass/fail, cleans up.
```

Expected: `45 passed, 0 failed`.

### Manual (UI)

1. `./start.sh` → `http://localhost:3000`.
2. Switch actor to Alice (East) / Bob (West) via top-right buttons.
3. **Isolation**: Bob's list shows only `WEST-…` serials (10); Alice's list shows
   only `EAST-…`. Clicking Bob's "View" on an `EAST-…` serial (direct URL) gives
   404.
4. **Bulk issue + outcomes**: Alice → Fire Safety Drill → "Issue to eligible
   learners" → table shows `issued`/`skipped` per learner with reasons. Clicking
   the same button again replays the identical result (no new certs).
5. **Key misuse**: reuse Alice's in-flight idempotency key with a different
   course → 409.
6. **DST**: open Alex Lee's certificate in East (`… 2026-01-11 00:30`) and West
   (`… 2026-01-10 21:30`).
7. **Export**: click "Export CSV" — download matches the current search/sort;
   re-exporting yields byte-identical output.
8. **Revoke**: open a certificate detail → "Revoke certificate" → confirm →
   status flips to Revoked with one `revoked` audit event; repeating adds no
   second event.

### Manual (`curl`) — Alice bulk issue idempotency (A2/A3)

```bash
curl -s -H 'X-Actor: alice@east.test' -H 'Content-Type: application/json' \
  -d '{"courseId":"course-east-safety","idempotencyKey":"demo-1"}' \
  http://localhost:3000/api/certificates/bulk-issue | jq .summary
# same key again -> identical summary, no new certs
# same key + course-east-fire -> 409
```

## Generating 100,000 rows (A6)

```bash
npm run gen:100k            # -> data/large.db (default app.db untouched)
DB_PATH=data/large.db PORT=3001 npm start   # serve the large dataset
```

Then hit `GET /api/certificates/export` with an actor header and confirm it
completes well under 60 seconds while list requests keep succeeding.

## Verification

```bash
npm run verify      # A1–A7 acceptance assertions (temp DB, ephemeral port)
npm run evidence    # real-request transcripts for A1-A7 -> ai/sessions/acceptance-evidence/
npm run build       # frontend production build
npm run seed        # (re)seed demo data; idempotent
npm start           # server only
```

The acceptance-evidence pack (`ai/sessions/acceptance-evidence/`) was generated
by `npm run evidence` against the real running app. It contains one raw
request/response transcript per scenario (A1–A7), DB state checks, and a
PASS/FAIL verdict against the brief — all scenarios currently PASS.

## Known defects / unfinished work

- No production authentication (out of scope per §2); actor identified by header only.
- No written answers yet: `written-answers.md` (Section 6) must be completed by the
  candidate **without AI assistance** — see the placeholder file for the three
  questions.
- UI uses hand-written CSS (no component library), favoring correctness over polish
  per the assessment priority.
- `data/` (SQLite files) and `dist/` are gitignored; rebuild/regenerate after clone.

## Project structure

```
start.sh
package.json
vite.config.js
.gitignore
AGENTS.md
written-answers.md
server/            index.js app.js certificates.js db.js seed.js time.js serial.js tenant.js
scripts/           generate-large.js verify.js
client/            index.html src/{main.jsx,App.jsx,api.js,styles.css}
ai/                sessions/ session-index.csv decision-log.md completeness-declaration.md
data/              (gitignored) runtime SQLite databases
dist/              (gitignored) built frontend
```

## AI interaction evidence (Section 5)

All AI sessions used from planning through documentation are kept in `ai/`
(`sessions/`, `session-index.csv`, `decision-log.md`, `completeness-declaration.md`),
along with `AGENTS.md` and a completeness declaration. `AGENTS.md` and similar
files are committed to git. Section 6 (`written-answers.md`) was completed by
the candidate without AI. See `ai/completeness-declaration.md` for the full
tool inventory and export limitations.
