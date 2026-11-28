# A1. Tenant isolation

**Requirement (assessment brief):** Bob attempting to access East data or East-scoped operations through list/detail/bulk-issue/export sees only West data; cross-tenant detail returns 404 / non-revealing; cross-tenant bulk issue is rejected and creates no certificates or audit events.

**Evidence captured:** 2026-11-28T09:19:51.018Z (server: real Express app at `http://127.0.0.1:58087` on a fresh seeded SQLite DB)

**Bob requests an East certificate detail**

```http
GET /api/certificates/cert-east-safety-01 HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: bob@west.test

```

Response:

```http
HTTP 404
connection: keep-alive
content-length: 21
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"15-IapEsyUJs++crm3elUM5fZoGyC4"
keep-alive: timeout=5
x-powered-by: Express

{"error":"not_found"}
```

- ✅ PASS — Cross-tenant detail returns 404 (got 404)
- ✅ PASS — Response is non-revealing ({"error":"not_found"})
**Bob lists certificates (truncated to summary):**

```json
{
  "total": 10,
  "sampleSerials": [
    "WEST-0000001",
    "WEST-0000007",
    "WEST-0000006"
  ]
}
```

- ✅ PASS — Bob list contains only West rows (total=10)
- ✅ PASS — Bob list total equals West seed count (10) (got 10)
**Bob attempts a cross-tenant bulk issue on an East course**

```http
POST /api/certificates/bulk-issue HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: bob@west.test
Content-Type: application/json

{"courseId":"course-east-safety","idempotencyKey":"evidence-cross-1"}
```

Response:

```http
HTTP 404
connection: keep-alive
content-length: 28
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"1c-zBJCrccl6V1i3pZnGeF6qasyWvU"
keep-alive: timeout=5
x-powered-by: Express

{"error":"course_not_found"}
```

- ✅ PASS — Cross-tenant bulk issue rejected (404) (got 404)
- ✅ PASS — No East certificates created (22 -> 22)
- ✅ PASS — No East audit events created (22 -> 22)
**Alice (East) lists her certificates (summary):**

```json
{
  "total": 22,
  "firstSerial": "EAST-0000001"
}
```

- ✅ PASS — Alice sees her own East data (total=22)
---

## Verdict: PASS ✅ (8/8 checks)
