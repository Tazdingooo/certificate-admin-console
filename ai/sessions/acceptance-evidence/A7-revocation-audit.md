# A7. Revocation audit

**Requirement (assessment brief):** Alice revokes a valid certificate, then repeats the request. The first request changes status and writes one revocation audit event; the repeat does not create duplicate audit events.

**Evidence captured:** 2026-11-28T09:19:51.018Z (server: real Express app at `http://127.0.0.1:58087` on a fresh seeded SQLite DB)

**First revoke request**

```http
POST /api/certificates/cert-east-safety-03/revoke HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: alice@east.test

```

Response:

```http
HTTP 200
connection: keep-alive
content-length: 129
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"81-6BqXA5FUdRzWxxvSLQMkRf7Srcc"
keep-alive: timeout=5
x-powered-by: Express

{"id":"cert-east-safety-03","status":"revoked","revokedAt":"2026-11-28T09:19:51.609Z","alreadyRevoked":false,"auditCreated":true}
```

- ✅ PASS — First revoke flips status to revoked ({"id":"cert-east-safety-03","status":"revoked","revokedAt":"2026-11-28T09:19:51.609Z","alreadyRevoked":false,"auditCreated":true})
- ✅ PASS — First revoke reports auditCreated=true
- ✅ PASS — Exactly one revocation audit event exists (count=1)
**Repeat revoke request**

```http
POST /api/certificates/cert-east-safety-03/revoke HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: alice@east.test

```

Response:

```http
HTTP 200
connection: keep-alive
content-length: 129
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"81-A1wTC3JwHlchuftXmKPebV7KDsU"
keep-alive: timeout=5
x-powered-by: Express

{"id":"cert-east-safety-03","status":"revoked","revokedAt":"2026-11-28T09:19:51.609Z","alreadyRevoked":true,"auditCreated":false}
```

- ✅ PASS — Repeat revoke reports auditCreated=false ({"id":"cert-east-safety-03","status":"revoked","revokedAt":"2026-11-28T09:19:51.609Z","alreadyRevoked":true,"auditCreated":false})
- ✅ PASS — Still exactly one revocation audit event (count=1)
**Audit trail:**

```json
[
  "issued",
  "revoked"
]
```

- ✅ PASS — Audit trail = [issued, revoked] (["issued","revoked"])
---

## Verdict: PASS ✅ (6/6 checks)
