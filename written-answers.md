# Section 6 — Written Technical Answers

## IMPORTANT: NO AI ASSISTANCE

Per the assessment brief (§6), this section **must be completed by the
candidate alone, in your own words**. Do not use any AI tool for any part of
these answers, including drafting, outlining, summarizing, translating,
rephrasing, proofreading, or language polishing. The three question prompts
below are copied verbatim from the assessment brief; the answer sections are
blank for you to complete.

---

## Question 1

A service stores user names in `users.display_name`. A proposed release
introduces `users.full_name`, changes all application reads and writes to the
new column, and drops `display_name` in the same deployment. The service uses
rolling deployment, so old and new application instances run concurrently. The
release must also support rollback. Explain why this release can fail and
propose a safe sequence of database and application changes.

### Answer

Adding and dropping producible field in one deploy can break other components in a rolling deploy, since there can be components still on the old version, sending and expecting the old column, but the new component is already sending and handling the new column. DB can looking into an outdated schema, DTO or proto json serialization/deserialization can error. To done this gracefully, at least it has to be several seperate deployments:  
First, change the schema to add the new full_name column with NULL.  
Second, in the DTO and proto, add the new field full_name if needed, mark them as unproducible.  
If components have different deploy schedule, wait until the compatibility window pass  
Third, change the backend logic to write to display_name and full_name at the same time, once deployed, run a full backfill to populate the new field.  
Fourth, mark the full_name as producible, mark the display_name as deprecated.  
Wait until no more traffic on the full_name field, we can remove it eventually.



---

## Question 2

Certificate details are cached for 60 seconds. Request A misses the cache and
reads ACTIVE from the database. Before A writes to the cache, request B revokes
the certificate, commits the database transaction, and deletes the cache entry.
A then writes its stale ACTIVE value into the cache. A colleague proposes
reducing the cache TTL to five seconds. Explain why this does not fix the
problem. Redesign the read and revocation paths so that any read starting after
B returns success cannot receive the stale ACTIVE value.

### Answer

That's a common race condition, the first issue is "revoke" operation shouldn't simply delete the cache entry, "revoke" is a status that should be cached, deleting it can ambigious it with "not ever existed" state. On revocation, the cache should update the cache with "Revoke" state and a newer version. Then the writing with old version will see it and give up, it works like a positive lock. 

---

## Question 3

Service A has 50 request workers. Every request to its `/report` endpoint calls
Service B with a 100 ms timeout and up to three retries. Traffic to `/report`
remains at 1,000 requests per second. B's latency suddenly rises from 20 ms to
2 seconds, and unrelated endpoints on A soon stop responding. Explain the chain
of failure, including the effect of retries. Redesign `/report` so unrelated
endpoints on A remain available, and state what `/report` should return when B
is unhealthy.

### Answer

The latency raise of /report makes the request from service A to queue up, and the retry can make them pile up even worse. So if the requests share the thread pool with others, the other reqursts will not be able to get a thread to execute, that causes the chained failure. Usually we should have dedicated limited thread pool for the /report requests, and on service B have a circuit breaker to fail fast so the thread can be released.
