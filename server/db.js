import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

// Schema is intentionally tenant-explicit: every domain row carries tenant_id
// so isolation is enforced at the query layer (A1) and a cross-tenant detail
// request simply matches zero rows.
//
// certificates carries two uniqueness guarantees:
//   * UNIQUE(tenant_id, serial)              -> serials are unique per tenant
//   * UNIQUE(tenant_id, course_id, learner_id) -> at most one certificate per
//     learner per course (A2/A4). Revoked certificates still occupy this slot,
//     so a learner is never re-issued for the same course.
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS tenants (
  id        TEXT PRIMARY KEY,
  code      TEXT NOT NULL UNIQUE,
  name      TEXT NOT NULL,
  timezone  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admins (
  id        TEXT PRIMARY KEY,
  email     TEXT NOT NULL UNIQUE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id)
);

CREATE TABLE IF NOT EXISTS courses (
  id        TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  title     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS learners (
  id        TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS enrollments (
  id         TEXT PRIMARY KEY,
  tenant_id  TEXT NOT NULL REFERENCES tenants(id),
  course_id  TEXT NOT NULL REFERENCES courses(id),
  learner_id TEXT NOT NULL REFERENCES learners(id),
  status     TEXT NOT NULL CHECK (status IN ('completed', 'incomplete')),
  UNIQUE (course_id, learner_id)
);

CREATE TABLE IF NOT EXISTS certificates (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL REFERENCES tenants(id),
  course_id         TEXT NOT NULL REFERENCES courses(id),
  learner_id        TEXT NOT NULL REFERENCES learners(id),
  serial            TEXT NOT NULL,
  issued_at         TEXT NOT NULL,            -- UTC ISO-8601
  issued_local_date TEXT NOT NULL,            -- tenant-local calendar date (sort/export)
  status            TEXT NOT NULL CHECK (status IN ('active', 'revoked')),
  revoked_at        TEXT,
  UNIQUE (tenant_id, serial),
  UNIQUE (tenant_id, course_id, learner_id)
);

CREATE TABLE IF NOT EXISTS audit_events (
  id             TEXT PRIMARY KEY,
  tenant_id      TEXT NOT NULL REFERENCES tenants(id),
  certificate_id TEXT NOT NULL REFERENCES certificates(id),
  action         TEXT NOT NULL CHECK (action IN ('issued', 'revoked')),
  actor_email    TEXT NOT NULL,
  created_at     TEXT NOT NULL,
  detail         TEXT
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  tenant_id     TEXT NOT NULL REFERENCES tenants(id),
  key           TEXT NOT NULL,
  request_hash  TEXT NOT NULL,
  status_code   INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  PRIMARY KEY (tenant_id, key)
);

CREATE TABLE IF NOT EXISTS counters (
  tenant_id   TEXT PRIMARY KEY REFERENCES tenants(id),
  next_serial INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cert_tenant_localdate ON certificates (tenant_id, issued_local_date);
CREATE INDEX IF NOT EXISTS idx_cert_tenant_serial    ON certificates (tenant_id, serial);
CREATE INDEX IF NOT EXISTS idx_cert_tenant_course    ON certificates (tenant_id, course_id, learner_id);
CREATE INDEX IF NOT EXISTS idx_cert_tenant_learner   ON certificates (tenant_id, learner_id);
CREATE INDEX IF NOT EXISTS idx_enroll_tenant_course  ON enrollments (tenant_id, course_id);
CREATE INDEX IF NOT EXISTS idx_audit_cert            ON audit_events (certificate_id);
`;

export function migrate(db) {
  db.exec(SCHEMA);
}

/**
 * Open (and migrate) a SQLite database.
 * WAL mode lets the CSV export read from a separate connection without
 * blocking normal reads/writes on the main connection (A6).
 */
export function openDatabase(filePath) {
  const dir = path.dirname(filePath);
  if (dir && dir !== '.' && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(filePath);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  migrate(db);
  return db;
}

export function isSeeded(db) {
  return db.prepare('SELECT COUNT(*) AS c FROM tenants').get().c > 0;
}

/** Remove all rows (used by verification to build a clean fixture). */
export function truncateAll(db) {
  const tables = [
    'audit_events',
    'idempotency_keys',
    'certificates',
    'enrollments',
    'counters',
    'learners',
    'courses',
    'admins',
    'tenants',
  ];
  const run = db.transaction(() => {
    for (const t of tables) db.prepare(`DELETE FROM ${t}`).run();
  });
  run();
}
