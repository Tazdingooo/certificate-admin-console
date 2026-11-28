# A4. Learner outcomes

**Requirement (assessment brief):** A course contains completed, incomplete, and already-certified learners. Certificates are issued only to eligible learners; incomplete and duplicate cases are skipped with reasons.

**Evidence captured:** 2026-11-28T09:19:51.018Z (server: real Express app at `http://127.0.0.1:58087` on a fresh seeded SQLite DB)

**Bulk issue (results summarised):**

```json
{
  "summary": {
    "issued": 4,
    "skipped": 26,
    "failed": 0
  },
  "breakdown": {
    "skipped/already_certified": 22,
    "issued": 4,
    "skipped/incomplete": 4
  },
  "sampleIssued": [
    {
      "learnerId": "learner-east-26",
      "learnerName": "Ethan Wright",
      "outcome": "issued",
      "reason": null,
      "serial": "EAST-0000023"
    },
    {
      "learnerId": "learner-east-23",
      "learnerName": "Isabella Costa",
      "outcome": "issued",
      "reason": null,
      "serial": "EAST-0000024"
    },
    {
      "learnerId": "learner-east-25",
      "learnerName": "Nora Haddad",
      "outcome": "issued",
      "reason": null,
      "serial": "EAST-0000025"
    },
    {
      "learnerId": "learner-east-24",
      "learnerName": "Wei Zhang",
      "outcome": "issued",
      "reason": null,
      "serial": "EAST-0000026"
    }
  ]
}
```

- ✅ PASS — Summary = 4 issued, 26 skipped ({"issued":4,"skipped":26,"failed":0})
- ✅ PASS — Already-certified skipped = 22 (got 22)
- ✅ PASS — Incomplete skipped = 4 (got 4)
- ✅ PASS — Issued = 4 (eligible only) (got 4)
- ✅ PASS — Issued rows carry serials
---

## Verdict: PASS ✅ (5/5 checks)
