# A3. Idempotency key misuse

**Requirement (assessment brief):** Alice reuses the same idempotency key with a different course or request payload. Return 409; do not execute a second operation or overwrite the first result.

**Evidence captured:** 2026-11-28T09:19:51.018Z (server: real Express app at `http://127.0.0.1:58087` on a fresh seeded SQLite DB)

**Initial operation (course-east-fire, key=evidence-a3)**

```http
POST /api/certificates/bulk-issue HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: alice@east.test
Content-Type: application/json

{"courseId":"course-east-fire","idempotencyKey":"evidence-a3"}
```

Response:

```http
HTTP 200
connection: keep-alive
content-length: 768
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"300-JAMF557lO5z6S6Y3G2y/1BfkrF4"
keep-alive: timeout=5
x-powered-by: Express

{"operationId":"evidence-a3","courseId":"course-east-fire","courseTitle":"Fire Safety Drill","results":[{"learnerId":"learner-east-01","learnerName":"Alex Lee","outcome":"issued","reason":null,"serial":"EAST-0000023"},{"learnerId":"learner-east-03","learnerName":"John Smith","outcome":"issued","reason":null,"serial":"EAST-0000024"},{"learnerId":"learner-east-02","learnerName":"Maria Garcia","outcome":"issued","reason":null,"serial":"EAST-0000025"},{"learnerId":"learner-east-04","learnerName":"Priya Patel","outcome":"issued","reason":null,"serial":"EAST-0000026"},{"learnerId":"learner-east-05","learnerName":"Tom Chen","outcome":"skipped","reason":"incomplete","serial":null}],"summary":{"issued":4,"skipped":1,"failed":0},"createdAt":"2026-11-28T09:19:51.084Z"}
```

- ✅ PASS — Initial operation succeeds (200) (got 200)
**Reuse same key with a DIFFERENT course**

```http
POST /api/certificates/bulk-issue HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: alice@east.test
Content-Type: application/json

{"courseId":"course-east-safety","idempotencyKey":"evidence-a3"}
```

Response:

```http
HTTP 409
connection: keep-alive
content-length: 118
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"76-w3+rxBi17a8LAFI2p9cEcyi+Zbk"
keep-alive: timeout=5
x-powered-by: Express

{"error":"idempotency_key_misuse","message":"This idempotency key was already used with a different request payload."}
```

- ✅ PASS — Same key + different course -> 409 (got 409)
**Reuse same key with a DIFFERENT payload (extra field)**

```http
POST /api/certificates/bulk-issue HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: alice@east.test
Content-Type: application/json

{"courseId":"course-east-fire","idempotencyKey":"evidence-a3","extraField":"changed"}
```

Response:

```http
HTTP 409
connection: keep-alive
content-length: 118
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"76-w3+rxBi17a8LAFI2p9cEcyi+Zbk"
keep-alive: timeout=5
x-powered-by: Express

{"error":"idempotency_key_misuse","message":"This idempotency key was already used with a different request payload."}
```

- ✅ PASS — Same key + different payload -> 409 (got 409)
- ✅ PASS — No second operation executed (cert count unchanged) (still 26)
---

## Verdict: PASS ✅ (4/4 checks)
