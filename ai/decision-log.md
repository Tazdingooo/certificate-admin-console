# AI decision log

Material decisions made while building this submission, linked to the build
session `cursor-session-2026-11-28-build` (see `ai/session-index.csv`), the
verification evidence, and the relevant commits (by subject; SHAs are in
`git log --oneline`). Timezone: UTC.

Per §5, this log must trace at least: one AI suggestion accepted, one AI
suggestion rejected/corrected, and one scope/design tradeoff. No AI mistake was
fabricated — every item below corresponds to a real point in the session.

## 1. Accepted AI suggestion — decoupled export path (session
cursor-session-2026-11-28-build)

The AI proposed streaming the CSV export from a **dedicated read connection**
(WAL mode) with chunked writes plus explicit `setImmediate` yields, instead of
the simpler single-connection blocking export. Accepted because A6 requires the
certificate list to keep succeeding while a 100k-row export runs.

- Verification: `scripts/verify.js` A6 asserts a list request succeeds while
  the export runs, that two exports are byte-identical, and that CSV order
  matches list order; a manual full 100k export completed in ≈845 ms (limit
  60 s).
- Commit subject: `backend: data model, seed, API, and acceptance tooling`
  (routes/certificates.js export endpoint) and `scripts/` (generate-large.js,
  verify.js).

## 2. Corrected AI suggestion — idempotency fingerprint scope (session
cursor-session-2026-11-28-build)

The AI's initial draft computed the idempotency request fingerprint as
`sha256(courseId)` only. That is insufficient for A3, which requires rejecting
reuse of a key with a **different course or any different request payload**
(409, first result preserved). Corrected to fingerprint the entire normalized
request body minus the key itself:
`sha256(tenantId + canonicalJson(payload))`, where canonicalJson sorts keys
recursively so semantically identical payloads hash identically.

- Verification: `scripts/verify.js` A3 asserts same key + different course → 409
  and same key + different payload → 409, with no second operation executed and
  no new certificates. Manual curl smoke test confirmed 409.
- Commit subject: `backend: data model, seed, API, and acceptance tooling`
  (routes/certificates.js bulk-issue idempotency block).

## 3. Scope/design tradeoff — certificate uniqueness scope (session
cursor-session-2026-11-28-build)

Tradeoff: enforce one certificate ever per learner per course with a full
`UNIQUE(tenant_id, course_id, learner_id)` (so revoked certificates still
occupy the slot and a learner is never re-issued for the same course), versus a
partial index `WHERE status = 'active'` that would permit re-issue after
revocation.

Chose the full constraint because it is simplest, matches the A2/A4 wording
("at most one certificate", "duplicate cases are skipped"), and keeps app
eligibility logic and the DB constraint in perfect agreement — the transaction
rolls back on any unexpected duplicate rather than silently allowing a second
row. The assessment never requires re-issue after revocation, so the stricter
option is the safe default.

- Verification: `scripts/verify.js` A4 asserts skipped/already_certified and
  issued counts and that no learner has more than one cert per course; manual
  bulk-issue smoke test showed per-learner outcomes.
- Commit subject: `backend: data model, seed, API, and acceptance tooling`
  (server/db.js schema) and `scripts/verify.js` (A4).
