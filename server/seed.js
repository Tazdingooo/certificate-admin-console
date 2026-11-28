import crypto from 'node:crypto';
import { localDate } from './time.js';

// Deterministic demo dataset. Two tenants in different timezones, one admin
// each, both with a "Safety 101" course and a learner named "Alex Lee".
// Enrollments include completed, incomplete, and already-certified cases so the
// bulk-issue outcomes (issued / skipped:incomplete / skipped:already_certified)
// are all demonstrable out of the box. The Alex Lee certificates in each tenant
// share the A5 instant (2026-01-10T13:30:00Z) to exercise DST/local-date logic.

const NAME_POOL = [
  'Maria Garcia', 'John Smith', 'Priya Patel', 'Tom Chen', 'Aisha Khan',
  "Liam O'Brien", 'Sofia Rossi', 'Noah Kim', 'Emma Wilson', 'Rajesh Nair',
  'Olivia Brown', 'Diego Alvarez', 'Yuki Tanaka', 'Hannah Lee', 'Carlos Mendez',
  'Fatima Al-Sayed', 'Ben Clarke', 'Chloe Martin', 'Arjun Reddy', 'Grace Park',
  'Samuel Okafor', 'Isabella Costa', 'Wei Zhang', 'Nora Haddad', 'Ethan Wright',
  'Mia Novak', 'Omar Farouk', 'Lena Petrova', 'Jack Thompson', 'Ana Silva',
];

const A5_INSTANT = '2026-01-10T13:30:00Z';

const pad = (n, w = 2) => String(n).padStart(w, '0');

export const TENANTS = [
  { id: 'tenant-east', code: 'EAST', name: 'East Region', timezone: 'Australia/Sydney' },
  { id: 'tenant-west', code: 'WEST', name: 'West Region', timezone: 'Australia/Perth' },
];

export const ADMINS = [
  { id: 'admin-alice', email: 'alice@east.test', tenant_id: 'tenant-east' },
  { id: 'admin-bob', email: 'bob@west.test', tenant_id: 'tenant-west' },
];

export const COURSES = [
  { id: 'course-east-safety', tenant_id: 'tenant-east', title: 'Safety 101' },
  { id: 'course-east-fire', tenant_id: 'tenant-east', title: 'Fire Safety Drill' },
  { id: 'course-west-safety', tenant_id: 'tenant-west', title: 'Safety 101' },
];

function buildLearners() {
  const learners = [];
  for (let i = 1; i <= 30; i += 1) {
    learners.push({
      id: `learner-east-${pad(i)}`,
      tenant_id: 'tenant-east',
      name: i === 1 ? 'Alex Lee' : NAME_POOL[(i - 2) % NAME_POOL.length],
    });
  }
  for (let i = 1; i <= 16; i += 1) {
    learners.push({
      id: `learner-west-${pad(i)}`,
      tenant_id: 'tenant-west',
      name: i === 1 ? 'Alex Lee' : NAME_POOL[(i + 5) % NAME_POOL.length],
    });
  }
  return learners;
}

function buildEnrollments() {
  const enrollments = [];
  // East - Safety 101: 1..26 completed, 27..30 incomplete.
  for (let i = 1; i <= 30; i += 1) {
    enrollments.push({
      id: `enroll-east-safety-${pad(i)}`,
      tenant_id: 'tenant-east',
      course_id: 'course-east-safety',
      learner_id: `learner-east-${pad(i)}`,
      status: i <= 26 ? 'completed' : 'incomplete',
    });
  }
  // East - Fire Safety Drill: learners 1..5, 1..4 completed, 5 incomplete.
  for (let i = 1; i <= 5; i += 1) {
    enrollments.push({
      id: `enroll-east-fire-${pad(i)}`,
      tenant_id: 'tenant-east',
      course_id: 'course-east-fire',
      learner_id: `learner-east-${pad(i)}`,
      status: i <= 4 ? 'completed' : 'incomplete',
    });
  }
  // West - Safety 101: 1..13 completed, 14..16 incomplete.
  for (let i = 1; i <= 16; i += 1) {
    enrollments.push({
      id: `enroll-west-safety-${pad(i)}`,
      tenant_id: 'tenant-west',
      course_id: 'course-west-safety',
      learner_id: `learner-west-${pad(i)}`,
      status: i <= 13 ? 'completed' : 'incomplete',
    });
  }
  return enrollments;
}

// Pre-existing certificates. Learners 1..22 (East) and 1..10 (West) are already
// certified, which both seeds the list with data and makes the remaining
// completed learners the "eligible" set for bulk issue.
function buildSeedCertificates() {
  const certs = [];
  const tz = { east: 'Australia/Sydney', west: 'Australia/Perth' };

  for (let i = 1; i <= 22; i += 1) {
    const issuedAt =
      i === 1 ? A5_INSTANT : `2026-01-${pad(2 + ((i - 2) % 8))}T05:30:00Z`;
    certs.push({
      id: `cert-east-safety-${pad(i)}`,
      tenant_id: 'tenant-east',
      tenant_code: 'EAST',
      course_id: 'course-east-safety',
      learner_id: `learner-east-${pad(i)}`,
      serial: `EAST-${pad(i, 7)}`,
      issued_at: issuedAt,
      issued_local_date: localDate(issuedAt, tz.east),
      status: 'active',
    });
  }
  for (let i = 1; i <= 10; i += 1) {
    const issuedAt =
      i === 1 ? A5_INSTANT : `2026-01-${pad(2 + ((i - 2) % 6))}T09:15:00Z`;
    certs.push({
      id: `cert-west-safety-${pad(i)}`,
      tenant_id: 'tenant-west',
      tenant_code: 'WEST',
      course_id: 'course-west-safety',
      learner_id: `learner-west-${pad(i)}`,
      serial: `WEST-${pad(i, 7)}`,
      issued_at: issuedAt,
      issued_local_date: localDate(issuedAt, tz.west),
      status: 'active',
    });
  }
  return certs;
}

/** Insert the full demo dataset. Assumes empty tables. */
export function seed(db) {
  const learners = buildLearners();
  const enrollments = buildEnrollments();
  const certs = buildSeedCertificates();
  const adminEmailByTenant = new Map(ADMINS.map((a) => [a.tenant_id, a.email]));

  const run = db.transaction(() => {
    const insTenant = db.prepare('INSERT INTO tenants (id, code, name, timezone) VALUES (@id, @code, @name, @timezone)');
    for (const t of TENANTS) insTenant.run(t);

    const insAdmin = db.prepare('INSERT INTO admins (id, email, tenant_id) VALUES (@id, @email, @tenant_id)');
    for (const a of ADMINS) insAdmin.run(a);

    const insCourse = db.prepare('INSERT INTO courses (id, tenant_id, title) VALUES (@id, @tenant_id, @title)');
    for (const c of COURSES) insCourse.run(c);

    const insLearner = db.prepare('INSERT INTO learners (id, tenant_id, name) VALUES (@id, @tenant_id, @name)');
    for (const l of learners) insLearner.run(l);

    const insEnroll = db.prepare('INSERT INTO enrollments (id, tenant_id, course_id, learner_id, status) VALUES (@id, @tenant_id, @course_id, @learner_id, @status)');
    for (const e of enrollments) insEnroll.run(e);

    const insCert = db.prepare(`INSERT INTO certificates
      (id, tenant_id, course_id, learner_id, serial, issued_at, issued_local_date, status, revoked_at)
      VALUES (@id, @tenant_id, @course_id, @learner_id, @serial, @issued_at, @issued_local_date, @status, NULL)`);
    const insAudit = db.prepare(`INSERT INTO audit_events
      (id, tenant_id, certificate_id, action, actor_email, created_at, detail)
      VALUES (?, ?, ?, 'issued', ?, ?, NULL)`);
    for (const c of certs) {
      insCert.run(c);
      insAudit.run(
        crypto.randomUUID(),
        c.tenant_id,
        c.id,
        adminEmailByTenant.get(c.tenant_id),
        c.issued_at
      );
    }

    const insCounter = db.prepare('INSERT INTO counters (tenant_id, next_serial) VALUES (?, ?)');
    insCounter.run('tenant-east', 23); // 22 East certs used
    insCounter.run('tenant-west', 11); // 10 West certs used
  });

  run();
}

/** Seed only when the database is empty. Returns true if it seeded. */
export function seedIfEmpty(db) {
  const count = db.prepare('SELECT COUNT(*) AS c FROM tenants').get().c;
  if (count > 0) return false;
  seed(db);
  return true;
}

// CLI entry: `node server/seed.js`
if (import.meta.url === `file://${process.argv[1]}`) {
  const { openDatabase } = await import('./db.js');
  const dbPath = process.env.DB_PATH || 'data/app.db';
  const db = openDatabase(dbPath);
  const seeded = seedIfEmpty(db);
  const tenants = db.prepare('SELECT COUNT(*) AS c FROM tenants').get().c;
  console.log(
    seeded
      ? `Seeded demo data into ${dbPath}.`
      : `${dbPath} already contains data (${tenants} tenants); left unchanged.`
  );
  db.close();
}
