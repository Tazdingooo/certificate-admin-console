import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, truncateAll } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';

// Acceptance verification for A1-A7. Boots the real Express app against a
// throwaway SQLite file on an ephemeral port and exercises the HTTP surface.
// Run with: npm run verify

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cac-verify-'));
const dbPath = path.join(tmpDir, 'verify.db');

const db = openDatabase(dbPath);
truncateAll(db);
seed(db);

const app = createApp({ db, dbPath });
const server = app.listen(0);
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, detail) {
  if (cond) {
    passed += 1;
    console.log(`  \u2713 ${name}`);
  } else {
    failed += 1;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  \u2717 ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function eq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  check(name, ok, ok ? '' : `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

async function http(actor, method, urlPath, body) {
  const headers = { 'X-Actor': actor };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + urlPath, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get('content-type') || '';
  const payload = ct.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, body: payload };
}

async function exportCsv(actor, query) {
  const res = await fetch(`${base}/api/certificates/export?${new URLSearchParams(query)}`, {
    headers: { 'X-Actor': actor },
  });
  return { status: res.status, text: await res.text() };
}

const countCerts = (tenant) =>
  db.prepare('SELECT COUNT(*) AS c FROM certificates WHERE tenant_id = ?').get(tenant).c;
const countAudit = (tenant) =>
  db.prepare('SELECT COUNT(*) AS c FROM audit_events WHERE tenant_id = ?').get(tenant).c;
const countAuditAction = (certId, action) =>
  db
    .prepare('SELECT COUNT(*) AS c FROM audit_events WHERE certificate_id = ? AND action = ?')
    .get(certId, action).c;

const ALICE = 'alice@east.test';
const BOB = 'bob@west.test';

function reset() {
  truncateAll(db);
  seed(db);
}

async function run() {
  // --------------------------------------------------------------------- A1
  console.log('\nA1. Tenant isolation');
  reset();
  {
    const eastDetail = await http(BOB, 'GET', '/api/certificates/cert-east-safety-01');
    eq('Bob cannot read an East certificate detail (404)', eastDetail.status, 404);

    const list = await http(BOB, 'GET', '/api/certificates?pageSize=100');
    eq('Bob list returns only West rows', list.body.total, 10);
    check(
      'Bob list rows all belong to West',
      list.body.items.every((i) => i.serial.startsWith('WEST-'))
    );

    const certsBefore = countCerts('tenant-east');
    const auditBefore = countAudit('tenant-east');
    const cross = await http(BOB, 'POST', '/api/certificates/bulk-issue', {
      courseId: 'course-east-safety',
      idempotencyKey: 'cross-1',
    });
    eq('Bob bulk-issue on East course is rejected (404)', cross.status, 404);
    eq('No East certificates created by cross-tenant bulk', countCerts('tenant-east'), certsBefore);
    eq('No East audit events created by cross-tenant bulk', countAudit('tenant-east'), auditBefore);

    const ok = await http(ALICE, 'GET', '/api/certificates/cert-east-safety-01');
    eq('Alice can read her own certificate (200)', ok.status, 200);
  }

  // --------------------------------------------------------------------- A2
  console.log('\nA2. Retry safety (sequential + concurrent)');
  reset();
  {
    const before = countCerts('tenant-east');
    const auditBefore = countAudit('tenant-east');

    const r1 = await http(ALICE, 'POST', '/api/certificates/bulk-issue', {
      courseId: 'course-east-fire',
      idempotencyKey: 'a2-seq',
    });
    eq('First issue: 4 issued, 1 skipped', r1.body.summary, { issued: 4, skipped: 1, failed: 0 });
    eq('Certs grew by exactly 4', countCerts('tenant-east'), before + 4);
    eq('Audit grew by exactly 4', countAudit('tenant-east'), auditBefore + 4);

    const r2 = await http(ALICE, 'POST', '/api/certificates/bulk-issue', {
      courseId: 'course-east-fire',
      idempotencyKey: 'a2-seq',
    });
    eq('Replay returns same summary', r2.body.summary, r1.body.summary);
    eq('Replay returns same operationId', r2.body.operationId, r1.body.operationId);
    eq('Replay creates no new certs', countCerts('tenant-east'), before + 4);
    eq('Replay creates no new audit', countAudit('tenant-east'), auditBefore + 4);

    // Concurrent: two identical requests fired at once.
    const beforeC = countCerts('tenant-east');
    const [c1, c2] = await Promise.all([
      http(ALICE, 'POST', '/api/certificates/bulk-issue', {
        courseId: 'course-east-safety',
        idempotencyKey: 'a2-conc',
      }),
      http(ALICE, 'POST', '/api/certificates/bulk-issue', {
        courseId: 'course-east-safety',
        idempotencyKey: 'a2-conc',
      }),
    ]);
    eq('Concurrent callers see the same summary', c1.body.summary, c2.body.summary);
    eq('Concurrent operation issues 4 (learners 23-26)', c1.body.summary.issued, 4);
    eq('Concurrent duplicate creates certs only once', countCerts('tenant-east'), beforeC + 4);

    const dup = db
      .prepare(`SELECT COUNT(*) AS c FROM (
                  SELECT course_id, learner_id, COUNT(*) n
                    FROM certificates
                   WHERE tenant_id = 'tenant-east'
                   GROUP BY course_id, learner_id
                  HAVING n > 1)`)
      .get().c;
    eq('No learner has more than one cert for a course', dup, 0);
  }

  // --------------------------------------------------------------------- A3
  console.log('\nA3. Idempotency key misuse');
  reset();
  {
    const first = await http(ALICE, 'POST', '/api/certificates/bulk-issue', {
      courseId: 'course-east-fire',
      idempotencyKey: 'reuse',
    });
    eq('Initial op succeeds', first.status, 200);
    const certsAfterFirst = countCerts('tenant-east');

    const diffCourse = await http(ALICE, 'POST', '/api/certificates/bulk-issue', {
      courseId: 'course-east-safety',
      idempotencyKey: 'reuse',
    });
    eq('Same key + different course -> 409', diffCourse.status, 409);

    const diffPayload = await http(ALICE, 'POST', '/api/certificates/bulk-issue', {
      courseId: 'course-east-fire',
      idempotencyKey: 'reuse',
      extraField: 'changed',
    });
    eq('Same key + different payload -> 409', diffPayload.status, 409);

    eq('No second operation executed', countCerts('tenant-east'), certsAfterFirst);
  }

  // --------------------------------------------------------------------- A4
  console.log('\nA4. Learner outcomes');
  reset();
  {
    const r = await http(ALICE, 'POST', '/api/certificates/bulk-issue', {
      courseId: 'course-east-safety',
      idempotencyKey: 'a4',
    });
    eq('Summary: 4 issued, 26 skipped', r.body.summary, { issued: 4, skipped: 26, failed: 0 });
    const reasons = r.body.results.reduce((acc, x) => {
      const k = x.outcome + (x.reason ? `/${x.reason}` : '');
      acc[k] = (acc[k] || 0) + 1;
      return acc;
    }, {});
    eq('Already-certified skip count', reasons['skipped/already_certified'], 22);
    eq('Incomplete skip count', reasons['skipped/incomplete'], 4);
    eq('Issued count', reasons.issued, 4);
    check(
      'Issued learners are only the previously-uncertified completed ones',
      r.body.results
        .filter((x) => x.outcome === 'issued')
        .every((x) => x.serial && x.serial.startsWith('EAST-'))
    );
  }

  // --------------------------------------------------------------------- A5
  console.log('\nA5. DST and tenant-local date');
  reset();
  {
    const east = await http(ALICE, 'GET', '/api/certificates/cert-east-safety-01');
    eq('East local date', east.body.issuedLocalDate, '2026-01-11');
    eq('East local datetime', east.body.issuedLocalDateTime, '2026-01-11 00:30');
    const west = await http(BOB, 'GET', '/api/certificates/cert-west-safety-01');
    eq('West local date', west.body.issuedLocalDate, '2026-01-10');
    eq('West local datetime', west.body.issuedLocalDateTime, '2026-01-10 21:30');
  }

  // --------------------------------------------------------------------- A6
  console.log('\nA6. Export growth (ties, stability, non-blocking)');
  reset();
  {
    // Add rows that create ties on learner name and issue date.
    const N = 20000;
    const insLearner = db.prepare('INSERT INTO learners (id, tenant_id, name) VALUES (?, ?, ?)');
    const insCert = db.prepare(`INSERT INTO certificates
      (id, tenant_id, course_id, learner_id, serial, issued_at, issued_local_date, status, revoked_at)
      VALUES (?, 'tenant-east', 'course-east-safety', ?, ?, '2026-03-01T05:30:00Z', '2026-03-01', 'active', NULL)`);
    const fill = db.transaction(() => {
      for (let i = 0; i < N; i += 1) {
        const lid = `learner-tie-${String(i).padStart(6, '0')}`;
        const name = i % 2 === 0 ? 'Alex Lee' : `Zed ${String(i).padStart(6, '0')}`;
        insLearner.run(lid, 'tenant-east', name);
        insCert.run(`cert-tie-${String(i).padStart(6, '0')}`, lid, `EAST-T${String(i).padStart(7, '0')}`);
      }
    });
    fill();

    const query = { search: '', sort: 'learnerName', dir: 'asc' };
    const listTotal = (await http(ALICE, 'GET', `/api/certificates?${new URLSearchParams({ ...query, pageSize: 1 })}`)).body.total;

    // Fire the export and a list request concurrently; both must succeed.
    const exportPromise = exportCsv(ALICE, query);
    const listDuring = await http(ALICE, 'GET', `/api/certificates?${new URLSearchParams({ ...query, pageSize: 5 })}`);
    const firstExport = await exportPromise;

    eq('List request succeeds while export runs', listDuring.status, 200);
    eq('Export succeeds', firstExport.status, 200);

    const secondExport = await exportCsv(ALICE, query);
    eq('Repeated export is byte-identical (stable ties)', secondExport.text === firstExport.text, true);

    const lines = firstExport.text.replace(/^\uFEFF/, '').trimEnd().split('\n');
    const header = lines[0];
    const dataRows = lines.length - 1;
    eq('CSV header', header, 'Learner Name,Course Title,Serial Number,Issue Date');
    eq('CSV row count equals matching total', dataRows, listTotal);

    const dataCells = lines.slice(1);
    const names = dataCells.map((l) => l.split(',')[0].replace(/^"|"$/g, ''));
    const isAscending = names.every((n, i) => i === 0 || names[i - 1].localeCompare(n) <= 0);
    check('CSV learner names are in ascending order', isAscending);
    check('CSV contains the "Alex Lee" tie group', names.filter((n) => n === 'Alex Lee').length > 0);

    // Verify CSV order matches the list API order for the first page.
    const listPage = (await http(ALICE, 'GET', `/api/certificates?${new URLSearchParams({ ...query, pageSize: 5 })}`)).body.items;
    const csvFirstFive = lines.slice(1, 6).map((l) => l.split(',')[2]); // serial column
    eq(
      'CSV order matches list order',
      csvFirstFive,
      listPage.map((i) => i.serial)
    );
  }

  // --------------------------------------------------------------------- A7
  console.log('\nA7. Revocation audit');
  reset();
  {
    const certId = 'cert-east-safety-03';
    const first = await http(ALICE, 'POST', `/api/certificates/${certId}/revoke`);
    eq('First revoke flips status', first.body.status, 'revoked');
    eq('First revoke reports audit created', first.body.auditCreated, true);
    eq('Exactly one revocation audit event', countAuditAction(certId, 'revoked'), 1);

    const second = await http(ALICE, 'POST', `/api/certificates/${certId}/revoke`);
    eq('Repeat revoke is a no-op', second.body.auditCreated, false);
    eq('Still exactly one revocation audit event', countAuditAction(certId, 'revoked'), 1);

    const detail = await http(ALICE, 'GET', `/api/certificates/${certId}`);
    eq('Audit trail has issuance + single revocation', detail.body.audit.map((a) => a.action), [
      'issued',
      'revoked',
    ]);
  }
}

try {
  await run();
} catch (err) {
  console.error('\nVerification crashed:', err);
  failed += 1;
} finally {
  server.close();
  db.close();
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

console.log(`\n========================================`);
console.log(`  ${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.log('  Failures:');
  for (const f of failures) console.log(`   - ${f}`);
}
console.log(`========================================`);
process.exit(failed === 0 ? 0 : 1);
