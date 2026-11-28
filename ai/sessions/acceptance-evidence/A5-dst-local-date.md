# A5. DST and tenant-local date

**Requirement (assessment brief):** An East certificate has UTC timestamp 2026-01-10T13:30:00Z; a West certificate has the same timestamp. East displays 2026-01-11 00:30; West displays 2026-01-10 21:30. List sorting and CSV use the tenant-local calendar date.

**Evidence captured:** 2026-11-28T09:19:51.018Z (server: real Express app at `http://127.0.0.1:58087` on a fresh seeded SQLite DB)

**Alice reads an East certificate issued at 2026-01-10T13:30:00Z**

```http
GET /api/certificates/cert-east-safety-01 HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: alice@east.test

```

Response:

```http
HTTP 200
connection: keep-alive
content-length: 343
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"157-FU7I9j0L676Ar/6yF1XiVPJIoaM"
keep-alive: timeout=5
x-powered-by: Express

{"id":"cert-east-safety-01","serial":"EAST-0000001","learnerName":"Alex Lee","courseTitle":"Safety 101","issuedAt":"2026-01-10T13:30:00Z","issuedLocalDate":"2026-01-11","issuedLocalDateTime":"2026-01-11 00:30","status":"active","revokedAt":null,"audit":[{"action":"issued","actor_email":"alice@east.test","created_at":"2026-01-10T13:30:00Z"}]}
```

- ✅ PASS — East issuedAt is the shared UTC instant (2026-01-10T13:30:00Z)
- ✅ PASS — East displays 2026-01-11 00:30 (2026-01-11 00:30)
- ✅ PASS — East local calendar date = 2026-01-11 (2026-01-11)
**Bob reads a West certificate with the same UTC timestamp**

```http
GET /api/certificates/cert-west-safety-01 HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: bob@west.test

```

Response:

```http
HTTP 200
connection: keep-alive
content-length: 341
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"155-dCR5LRn3q0n6y2hdEuzuDLRZdpg"
keep-alive: timeout=5
x-powered-by: Express

{"id":"cert-west-safety-01","serial":"WEST-0000001","learnerName":"Alex Lee","courseTitle":"Safety 101","issuedAt":"2026-01-10T13:30:00Z","issuedLocalDate":"2026-01-10","issuedLocalDateTime":"2026-01-10 21:30","status":"active","revokedAt":null,"audit":[{"action":"issued","actor_email":"bob@west.test","created_at":"2026-01-10T13:30:00Z"}]}
```

- ✅ PASS — West issuedAt is the shared UTC instant (2026-01-10T13:30:00Z)
- ✅ PASS — West displays 2026-01-10 21:30 (2026-01-10 21:30)
- ✅ PASS — West local calendar date = 2026-01-10 (2026-01-10)
---

## Verdict: PASS ✅ (6/6 checks)
