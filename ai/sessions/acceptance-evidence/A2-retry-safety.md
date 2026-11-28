# A2. Retry safety

**Requirement (assessment brief):** Alice sends the same bulk request with the same idempotency key sequentially and concurrently. One logical operation; each eligible learner receives at most one certificate; each actual issuance has exactly one audit event; all callers receive the outcome of the same logical operation, without additional certificates or audit events.

**Evidence captured:** 2026-11-28T09:19:51.018Z (server: real Express app at `http://127.0.0.1:58087` on a fresh seeded SQLite DB)

**First bulk issue (course-east-fire, key=evidence-a2-seq)**

```http
POST /api/certificates/bulk-issue HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: alice@east.test
Content-Type: application/json

{"courseId":"course-east-fire","idempotencyKey":"evidence-a2-seq"}
```

Response:

```http
HTTP 200
connection: keep-alive
content-length: 772
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"304-xH1C8MC7ttfPA9tTpUsSy9/HfA0"
keep-alive: timeout=5
x-powered-by: Express

{"operationId":"evidence-a2-seq","courseId":"course-east-fire","courseTitle":"Fire Safety Drill","results":[{"learnerId":"learner-east-01","learnerName":"Alex Lee","outcome":"issued","reason":null,"serial":"EAST-0000023"},{"learnerId":"learner-east-03","learnerName":"John Smith","outcome":"issued","reason":null,"serial":"EAST-0000024"},{"learnerId":"learner-east-02","learnerName":"Maria Garcia","outcome":"issued","reason":null,"serial":"EAST-0000025"},{"learnerId":"learner-east-04","learnerName":"Priya Patel","outcome":"issued","reason":null,"serial":"EAST-0000026"},{"learnerId":"learner-east-05","learnerName":"Tom Chen","outcome":"skipped","reason":"incomplete","serial":null}],"summary":{"issued":4,"skipped":1,"failed":0},"createdAt":"2026-11-28T09:19:51.075Z"}
```

- ✅ PASS — First issue summary = 4 issued, 1 skipped ({"issued":4,"skipped":1,"failed":0})
- ✅ PASS — Certificate count grew by exactly 4 (22 -> 26)
- ✅ PASS — Audit count grew by exactly 4 (22 -> 26)
**Sequential replay (same key + same payload)**

```http
POST /api/certificates/bulk-issue HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: alice@east.test
Content-Type: application/json

{"courseId":"course-east-fire","idempotencyKey":"evidence-a2-seq"}
```

Response:

```http
HTTP 200
connection: keep-alive
content-length: 772
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"304-xH1C8MC7ttfPA9tTpUsSy9/HfA0"
keep-alive: timeout=5
x-powered-by: Express

{"operationId":"evidence-a2-seq","courseId":"course-east-fire","courseTitle":"Fire Safety Drill","results":[{"learnerId":"learner-east-01","learnerName":"Alex Lee","outcome":"issued","reason":null,"serial":"EAST-0000023"},{"learnerId":"learner-east-03","learnerName":"John Smith","outcome":"issued","reason":null,"serial":"EAST-0000024"},{"learnerId":"learner-east-02","learnerName":"Maria Garcia","outcome":"issued","reason":null,"serial":"EAST-0000025"},{"learnerId":"learner-east-04","learnerName":"Priya Patel","outcome":"issued","reason":null,"serial":"EAST-0000026"},{"learnerId":"learner-east-05","learnerName":"Tom Chen","outcome":"skipped","reason":"incomplete","serial":null}],"summary":{"issued":4,"skipped":1,"failed":0},"createdAt":"2026-11-28T09:19:51.075Z"}
```

- ✅ PASS — Replay returns same summary ({"issued":4,"skipped":1,"failed":0})
- ✅ PASS — Replay returns same operationId
- ✅ PASS — Replay creates no new certificates (still 26)
- ✅ PASS — Replay creates no new audit events (still 26)
**Concurrent request #1 (course-east-safety, key=evidence-a2-conc)**

```http
POST /api/certificates/bulk-issue HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: alice@east.test
Content-Type: application/json

{"courseId":"course-east-safety","idempotencyKey":"evidence-a2-conc"}
```

Response:

```http
HTTP 200
connection: keep-alive
content-length: 3832
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"ef8-KWsREiM+bCIPGu57Js94y3cc9dI"
keep-alive: timeout=5
x-powered-by: Express

{"operationId":"evidence-a2-conc","courseId":"course-east-safety","courseTitle":"Safety 101","results":[{"learnerId":"learner-east-06","learnerName":"Aisha Khan","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-01","learnerName":"Alex Lee","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-20","learnerName":"Arjun Reddy","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-18","learnerName":"Ben Clarke","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-16","learnerName":"Carlos Mendez","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-19","learnerName":"Chloe Martin","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-13","learnerName":"Diego Alvarez","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-10","learnerName":"Emma Wilson","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-26","learnerName":"Ethan Wright","outcome":"issued","reason":null,"serial":"EAST-0000027"},{"learnerId":"learner-east-17","learnerName":"Fatima Al-Sayed","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-21","learnerName":"Grace Park","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-15","learnerName":"Hannah Lee","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-23","learnerName":"Isabella Costa","outcome":"issued","reason":null,"serial":"EAST-0000028"},{"learnerId":"learner-east-30","learnerName":"Jack Thompson","outcome":"skipped","reason":"incomplete","serial":null},{"learnerId":"learner-east-03","learnerName":"John Smith","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-29","learnerName":"Lena Petrova","outcome":"skipped","reason":"incomplete","serial":null},{"learnerId":"learner-east-07","learnerName":"Liam O'Brien","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-02","learnerName":"Maria Garcia","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-27","learnerName":"Mia Novak","outcome":"skipped","reason":"incomplete","serial":null},{"learnerId":"learner-east-09","learnerName":"Noah Kim","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-25","learnerName":"Nora Haddad","outcome":"issued","reason":null,"serial":"EAST-0000029"},{"learnerId":"learner-east-12","learnerName":"Olivia Brown","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-28","learnerName":"Omar Farouk","outcome":"skipped","reason":"incomplete","serial":null},{"learnerId":"learner-east-04","learnerName":"Priya Patel","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-11","learnerName":"Rajesh Nair","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-22","learnerName":"Samuel Okafor","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-08","learnerName":"Sofia Rossi","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-05","learnerName":"Tom Chen","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-24","learnerName":"Wei Zhang","outcome":"issued","reason":null,"serial":"EAST-0000030"},{"learnerId":"learner-east-14","learnerName":"Yuki Tanaka","outcome":"skipped","reason":"already_certified","serial":null}],"summary":{"issued":4,"skipped":26,"failed":0},"createdAt":"2026-11-28T09:19:51.079Z"}
```

**Concurrent request #2 (same key, fired simultaneously)**

```http
POST /api/certificates/bulk-issue HTTP/1.1
Host: 127.0.0.1:58087
X-Actor: alice@east.test
Content-Type: application/json

{"courseId":"course-east-safety","idempotencyKey":"evidence-a2-conc"}
```

Response:

```http
HTTP 200
connection: keep-alive
content-length: 3832
content-type: application/json; charset=utf-8
date: Sat, 28 Nov 2026 09:19:51 GMT
etag: W/"ef8-KWsREiM+bCIPGu57Js94y3cc9dI"
keep-alive: timeout=5
x-powered-by: Express

{"operationId":"evidence-a2-conc","courseId":"course-east-safety","courseTitle":"Safety 101","results":[{"learnerId":"learner-east-06","learnerName":"Aisha Khan","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-01","learnerName":"Alex Lee","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-20","learnerName":"Arjun Reddy","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-18","learnerName":"Ben Clarke","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-16","learnerName":"Carlos Mendez","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-19","learnerName":"Chloe Martin","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-13","learnerName":"Diego Alvarez","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-10","learnerName":"Emma Wilson","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-26","learnerName":"Ethan Wright","outcome":"issued","reason":null,"serial":"EAST-0000027"},{"learnerId":"learner-east-17","learnerName":"Fatima Al-Sayed","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-21","learnerName":"Grace Park","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-15","learnerName":"Hannah Lee","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-23","learnerName":"Isabella Costa","outcome":"issued","reason":null,"serial":"EAST-0000028"},{"learnerId":"learner-east-30","learnerName":"Jack Thompson","outcome":"skipped","reason":"incomplete","serial":null},{"learnerId":"learner-east-03","learnerName":"John Smith","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-29","learnerName":"Lena Petrova","outcome":"skipped","reason":"incomplete","serial":null},{"learnerId":"learner-east-07","learnerName":"Liam O'Brien","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-02","learnerName":"Maria Garcia","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-27","learnerName":"Mia Novak","outcome":"skipped","reason":"incomplete","serial":null},{"learnerId":"learner-east-09","learnerName":"Noah Kim","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-25","learnerName":"Nora Haddad","outcome":"issued","reason":null,"serial":"EAST-0000029"},{"learnerId":"learner-east-12","learnerName":"Olivia Brown","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-28","learnerName":"Omar Farouk","outcome":"skipped","reason":"incomplete","serial":null},{"learnerId":"learner-east-04","learnerName":"Priya Patel","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-11","learnerName":"Rajesh Nair","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-22","learnerName":"Samuel Okafor","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-08","learnerName":"Sofia Rossi","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-05","learnerName":"Tom Chen","outcome":"skipped","reason":"already_certified","serial":null},{"learnerId":"learner-east-24","learnerName":"Wei Zhang","outcome":"issued","reason":null,"serial":"EAST-0000030"},{"learnerId":"learner-east-14","learnerName":"Yuki Tanaka","outcome":"skipped","reason":"already_certified","serial":null}],"summary":{"issued":4,"skipped":26,"failed":0},"createdAt":"2026-11-28T09:19:51.079Z"}
```

- ✅ PASS — Concurrent callers see the same summary ({"issued":4,"skipped":26,"failed":0})
- ✅ PASS — Concurrent operation issued 4 (learners 23-26) ({"issued":4,"skipped":26,"failed":0})
- ✅ PASS — Concurrent duplicate created certificates only once (26 -> 30)
- ✅ PASS — No learner has more than one certificate for a course (dupes=0)
---

## Verdict: PASS ✅ (11/11 checks)
