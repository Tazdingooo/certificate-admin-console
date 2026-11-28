import crypto from 'node:crypto';
import fs from 'node:fs';
import { openDatabase } from '../server/db.js';
import { localDate } from '../server/time.js';

// Generate a large East dataset in a SEPARATE database file so the default
// quick-start dataset (data/app.db) is never modified. Point the server at the
// generated file to exercise the A6 export-growth scenario:
//
//   node scripts/generate-large.js                 # -> data/large.db, 100k rows
//   DB_PATH=data/large.db PORT=3001 npm start
//
// Arguments: [dbPath] [rowCount]   (also honors DB_PATH / COUNT env vars)

const targetPath =
  process.argv[2] || process.env.DB_PATH || 'data/large.db';
const count = Number(process.argv[3] || process.env.COUNT || 100000);

for (const f of [targetPath, `${targetPath}-wal`, `${targetPath}-shm`]) {
  try {
    fs.rmSync(f);
  } catch {
    /* ignore */
  }
}

const EAST_TZ = 'Australia/Sydney';
const pad = (n, w) => String(n).padStart(w, '0');

console.log(`Generating ${count.toLocaleString()} East certificates into ${targetPath} ...`);
const started = Date.now();

const db = openDatabase(targetPath);

const insertBase = db.transaction(() => {
  db.prepare('INSERT INTO tenants (id, code, name, timezone) VALUES (?, ?, ?, ?)').run(
    'tenant-east', 'EAST', 'East Region', EAST_TZ
  );
  db.prepare('INSERT INTO tenants (id, code, name, timezone) VALUES (?, ?, ?, ?)').run(
    'tenant-west', 'WEST', 'West Region', 'Australia/Perth'
  );
  db.prepare('INSERT INTO admins (id, email, tenant_id) VALUES (?, ?, ?)').run(
    'admin-alice', 'alice@east.test', 'tenant-east'
  );
  db.prepare('INSERT INTO admins (id, email, tenant_id) VALUES (?, ?, ?)').run(
    'admin-bob', 'bob@west.test', 'tenant-west'
  );
  db.prepare('INSERT INTO courses (id, tenant_id, title) VALUES (?, ?, ?)').run(
    'course-east-safety', 'tenant-east', 'Safety 101'
  );
  db.prepare('INSERT INTO courses (id, tenant_id, title) VALUES (?, ?, ?)').run(
    'course-west-safety', 'tenant-west', 'Safety 101'
  );
});
insertBase();

const insLearner = db.prepare(
  'INSERT INTO learners (id, tenant_id, name) VALUES (?, ?, ?)'
);
const insCert = db.prepare(`INSERT INTO certificates
  (id, tenant_id, course_id, learner_id, serial, issued_at, issued_local_date, status, revoked_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, 'active', NULL)`);
const insAudit = db.prepare(`INSERT INTO audit_events
  (id, tenant_id, certificate_id, action, actor_email, created_at, detail)
  VALUES (?, ?, ?, 'issued', ?, ?, NULL)`);

// Tie-generating distribution:
//  * issue dates cycle over 28 distinct days -> many equal issued_local_date
//  * learner names repeat from a 2,000-name pool -> many equal learner names
//  * every 7th learner is "Alex Lee" -> a large, searchable tie group
const generate = db.transaction(() => {
  for (let i = 1; i <= count; i += 1) {
    const learnerId = `learner-east-${pad(i, 6)}`;
    const name = i % 7 === 0 ? 'Alex Lee' : `Learner ${pad(i % 2000, 6)}`;
    const day = 1 + (i % 28);
    const issuedAt = `2026-02-${pad(day, 2)}T05:30:00Z`;
    const localD = localDate(issuedAt, EAST_TZ);
    const serial = `EAST-${pad(i, 7)}`;
    const certId = `cert-east-${pad(i, 6)}`;

    insLearner.run(learnerId, 'tenant-east', name);
    insCert.run(certId, 'tenant-east', 'course-east-safety', learnerId, serial, issuedAt, localD);
    insAudit.run(crypto.randomUUID(), 'tenant-east', certId, 'alice@east.test', issuedAt);
  }
  db.prepare('INSERT INTO counters (tenant_id, next_serial) VALUES (?, ?)').run(
    'tenant-east', count + 1
  );
});
generate();

db.close();

console.log(
  `Done in ${((Date.now() - started) / 1000).toFixed(1)}s. ` +
    `Default dataset (data/app.db) was NOT modified.`
);
console.log(`To serve it:  DB_PATH=${targetPath} PORT=3001 npm start`);
