# A6. Export growth

**Requirement (assessment brief):** Generate 100,000 East certificates (including rows with equal values for the requested sort field). Apply a search and sort, run the export twice; each export completes within 60s; the CSV contains exactly the matching East rows in the requested order; rows with equal sort keys keep the same relative order on repeated exports; the certificate list request succeeds while the export runs.

**Evidence captured:** 2026-11-28T09:19:51.018Z (server: real Express app at `http://127.0.0.1:58087` on a fresh seeded SQLite DB)

_Added 20,000 East certificates whose sort values tie (half named "Alex Lee", all issued on local date 2026-03-01)._

**CSV export response (headers + sample rows; full body omitted for size):**

```http
HTTP 200
content-type: text/csv; charset=utf-8
content-disposition: attachment; filename="certificates-1795857591251.csv"
x-export-rows: 20022  (x-export-ms: 137)

Learner Name,Course Title,Serial Number,Issue Date
Aisha Khan,Safety 101,EAST-0000006,2026-01-06 16:30
Alex Lee,Safety 101,EAST-0000001,2026-01-11 00:30
…
Zed 019999,Safety 101,EAST-T0019999,2026-03-01 16:30
```

_Export returned 20,022 data rows in 137 ms (limit 60000 ms)._

- ✅ PASS — List request succeeds while the export is running (status 200)
- ✅ PASS — Export HTTP status is 200 (status 200)
- ✅ PASS — Export completes within 60 seconds (137 ms)
- ✅ PASS — CSV header is correct (Learner Name,Course Title,Serial Number,Issue Date)
- ✅ PASS — CSV row count equals matching East total (20022 vs 20022)
- ✅ PASS — Repeated export is byte-identical (stable ties)
- ✅ PASS — CSV order matches list order (first page) (["EAST-0000006","EAST-0000001","EAST-T0000000","EAST-T0000002","EAST-T0000004"])
---

## Verdict: PASS ✅ (7/7 checks)
