import crypto from 'node:crypto';
import { once } from 'node:events';
import Database from 'better-sqlite3';
import express from 'express';
import { localParts } from './time.js';
import { nextSerials } from './serial.js';
import { actorMiddleware } from './tenant.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const SORT_COLUMNS = {
  learnerName: 'l.name',
  serial: 'c.serial',
  courseTitle: 'co.title',
  issuedDate: 'c.issued_local_date',
  status: 'c.status',
};

// Canonical JSON: object keys sorted recursively so semantically identical
// payloads hash identically regardless of key order (A3 must not false-positive).
function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function csvCell(value) {
  const s = value == null ? '' : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Shared filter/order builder used by BOTH the list and the export so the CSV
// always mirrors the on-screen search + sort exactly (Section 3 / A6).
function buildFilter({ tenantId, search, sort, dir }) {
  const where = ['c.tenant_id = @tenantId'];
  const params = { tenantId };
  const term = (search || '').trim();
  if (term) {
    where.push('(l.name LIKE @q OR c.serial LIKE @q)');
    params.q = `%${term}%`;
  }
  const column = SORT_COLUMNS[sort] || SORT_COLUMNS.issuedDate;
  const direction = String(dir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  // `c.rowid ASC` is the stable tiebreaker: rows with equal sort keys always
  // export in the same relative order across repeated exports (A6).
  const orderBy = `${column} ${direction}, c.rowid ASC`;
  return { whereSql: where.join(' AND '), params, orderBy };
}

function mapCertRow(row, timezone) {
  const local = localParts(row.issued_at, timezone);
  return {
    id: row.id,
    serial: row.serial,
    learnerName: row.learner_name,
    courseTitle: row.course_title,
    issuedAt: row.issued_at,
    issuedLocalDate: row.issued_local_date,
    issuedLocalDateTime: local.datetime,
    status: row.status,
    revokedAt: row.revoked_at || null,
  };
}

const CERT_SELECT = `
  SELECT c.id, c.serial, c.issued_at, c.issued_local_date, c.status, c.revoked_at,
         l.name AS learner_name, co.title AS course_title
    FROM certificates c
    JOIN learners l  ON l.id = c.learner_id
    JOIN courses  co ON co.id = c.course_id`;

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export function createApiRouter(db, dbPath) {
  const router = express.Router();
  router.use(actorMiddleware(db));

  router.get('/me', (req, res) => {
    res.json({ admin: req.actor, tenant: req.tenant });
  });

  router.get('/courses', (req, res) => {
    const rows = db
      .prepare('SELECT id, title FROM courses WHERE tenant_id = ? ORDER BY title ASC')
      .all(req.tenant.id);
    res.json({ courses: rows });
  });

  // --- Certificate list -----------------------------------------------------
  router.get('/certificates', (req, res) => {
    const { search = '', sort = 'issuedDate', dir = 'desc' } = req.query;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize, 10) || 20));

    const filter = buildFilter({ tenantId: req.tenant.id, search, sort, dir });
    const total = db
      .prepare(`SELECT COUNT(*) AS c FROM certificates c
                  JOIN learners l ON l.id = c.learner_id
                  JOIN courses co ON co.id = c.course_id
                 WHERE ${filter.whereSql}`)
      .get(filter.params).c;

    const rows = db
      .prepare(`${CERT_SELECT}
                 WHERE ${filter.whereSql}
                 ORDER BY ${filter.orderBy}
                 LIMIT @limit OFFSET @offset`)
      .all({ ...filter.params, limit: pageSize, offset: (page - 1) * pageSize });

    res.json({
      items: rows.map((r) => mapCertRow(r, req.tenant.timezone)),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      sort,
      dir: String(dir).toLowerCase() === 'asc' ? 'asc' : 'desc',
    });
  });

  // --- CSV export (streamed from a dedicated read connection) ---------------
  // NOTE: this route MUST be registered before "/certificates/:id".
  router.get('/certificates/export', async (req, res, next) => {
    const { search = '', sort = 'issuedDate', dir = 'desc' } = req.query;
    const filter = buildFilter({ tenantId: req.tenant.id, search, sort, dir });

    let readDb;
    try {
      readDb = new Database(dbPath);
      readDb.pragma('busy_timeout = 5000');
      const stmt = readDb.prepare(`${CERT_SELECT}
                                    WHERE ${filter.whereSql}
                                    ORDER BY ${filter.orderBy}`);
      const iterator = stmt.iterate(filter.params);

      let aborted = false;
      res.on('close', () => {
        aborted = true;
      });

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="certificates-${Date.now()}.csv"`
      );
      res.write('\uFEFF'); // BOM so spreadsheet apps read UTF-8 correctly
      res.write('Learner Name,Course Title,Serial Number,Issue Date\n');

      let buffer = '';
      let count = 0;
      for (const row of iterator) {
        if (aborted) break;
        const issueDate = localParts(row.issued_at, req.tenant.timezone).datetime;
        buffer += `${csvCell(row.learner_name)},${csvCell(row.course_title)},${csvCell(row.serial)},${csvCell(issueDate)}\n`;
        count += 1;
        if (count % 1000 === 0) {
          if (!res.write(buffer)) await once(res, 'drain');
          buffer = '';
          // Yield to the event loop so list requests are served mid-export (A6).
          await new Promise((resolve) => setImmediate(resolve));
        }
      }
      if (!aborted && buffer) res.write(buffer);
      if (!aborted) res.end();
    } catch (err) {
      next(err);
    } finally {
      if (readDb) readDb.close();
    }
  });

  // --- Certificate detail ---------------------------------------------------
  router.get('/certificates/:id', (req, res) => {
    const row = db
      .prepare(`${CERT_SELECT} WHERE c.id = @id AND c.tenant_id = @tenantId`)
      .get({ id: req.params.id, tenantId: req.tenant.id });

    if (!row) {
      // Non-revealing: cross-tenant ids are indistinguishable from missing ids.
      return res.status(404).json({ error: 'not_found' });
    }
    const audit = db
      .prepare(`SELECT action, actor_email, created_at
                  FROM audit_events
                 WHERE certificate_id = ?
                 ORDER BY created_at ASC, rowid ASC`)
      .all(row.id);
    return res.json({ ...mapCertRow(row, req.tenant.timezone), audit });
  });

  // --- Revoke ---------------------------------------------------------------
  router.post('/certificates/:id/revoke', (req, res) => {
    const cert = db
      .prepare('SELECT id FROM certificates WHERE id = ? AND tenant_id = ?')
      .get(req.params.id, req.tenant.id);
    if (!cert) return res.status(404).json({ error: 'not_found' });

    const nowIso = new Date().toISOString();
    let auditCreated = false;

    const run = db.transaction(() => {
      // Only flip + audit if currently active, so a repeat (or concurrent
      // duplicate) request is a no-op with no extra audit event (A7).
      const upd = db
        .prepare(`UPDATE certificates SET status = 'revoked', revoked_at = ?
                   WHERE id = ? AND tenant_id = ? AND status = 'active'`)
        .run(nowIso, req.params.id, req.tenant.id);
      if (upd.changes > 0) {
        db.prepare(`INSERT INTO audit_events
            (id, tenant_id, certificate_id, action, actor_email, created_at, detail)
            VALUES (?, ?, ?, 'revoked', ?, ?, NULL)`)
          .run(crypto.randomUUID(), req.tenant.id, req.params.id, req.actor.email, nowIso);
        auditCreated = true;
      }
    });
    run();

    const after = db
      .prepare('SELECT status, revoked_at FROM certificates WHERE id = ?')
      .get(req.params.id);
    return res.json({
      id: req.params.id,
      status: after.status,
      revokedAt: after.revoked_at || null,
      alreadyRevoked: !auditCreated,
      auditCreated,
    });
  });

  // --- Bulk issue (idempotent) ---------------------------------------------
  router.post('/certificates/bulk-issue', (req, res) => {
    const body = req.body || {};
    const { idempotencyKey, ...payload } = body;

    if (!idempotencyKey || typeof idempotencyKey !== 'string') {
      return res.status(400).json({ error: 'missing_idempotency_key' });
    }
    if (!payload.courseId) {
      return res.status(400).json({ error: 'missing_course' });
    }

    const tenant = req.tenant;
    // A3: fingerprint the ENTIRE request payload (minus the key itself), not
    // just the course, so reuse with any different payload is detected.
    const requestHash = sha256(`${tenant.id}|${canonicalJson(payload)}`);

    const existing = db
      .prepare(`SELECT request_hash, status_code, response_json
                  FROM idempotency_keys WHERE tenant_id = ? AND key = ?`)
      .get(tenant.id, idempotencyKey);

    if (existing) {
      if (existing.request_hash !== requestHash) {
        return res.status(409).json({
          error: 'idempotency_key_misuse',
          message: 'This idempotency key was already used with a different request payload.',
        });
      }
      // Same key + same payload -> replay the original logical operation (A2).
      return res.status(existing.status_code).json(JSON.parse(existing.response_json));
    }

    const course = db
      .prepare('SELECT id, title FROM courses WHERE id = ? AND tenant_id = ?')
      .get(payload.courseId, tenant.id);
    if (!course) {
      // Cross-tenant or unknown course: rejected, nothing written (A1).
      return res.status(404).json({ error: 'course_not_found' });
    }

    // Determine per-learner outcome up front (read-only).
    const enrollments = db
      .prepare(`SELECT e.learner_id, l.name AS learner_name, e.status,
                       EXISTS (SELECT 1 FROM certificates c
                                WHERE c.tenant_id = e.tenant_id
                                  AND c.course_id = e.course_id
                                  AND c.learner_id = e.learner_id) AS has_cert
                  FROM enrollments e
                  JOIN learners l ON l.id = e.learner_id
                 WHERE e.tenant_id = ? AND e.course_id = ?
                 ORDER BY l.name ASC, e.learner_id ASC`)
      .all(tenant.id, payload.courseId);

    const plan = enrollments.map((e) => {
      if (e.status !== 'completed') {
        return { e, outcome: 'skipped', reason: 'incomplete' };
      }
      if (e.has_cert) {
        return { e, outcome: 'skipped', reason: 'already_certified' };
      }
      return { e, outcome: 'issued', reason: null };
    });
    const eligible = plan.filter((p) => p.outcome === 'issued');

    const nowIso = new Date().toISOString();
    const nowLocalDate = localParts(nowIso, tenant.timezone).date;
    let responseBody;

    const execute = db.transaction(() => {
      const serials = nextSerials(db, tenant, eligible.length);
      const insCert = db.prepare(`INSERT INTO certificates
        (id, tenant_id, course_id, learner_id, serial, issued_at, issued_local_date, status, revoked_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'active', NULL)`);
      const insAudit = db.prepare(`INSERT INTO audit_events
        (id, tenant_id, certificate_id, action, actor_email, created_at, detail)
        VALUES (?, ?, ?, 'issued', ?, ?, NULL)`);

      eligible.forEach((p, i) => {
        const certId = crypto.randomUUID();
        insCert.run(certId, tenant.id, course.id, p.e.learner_id, serials[i], nowIso, nowLocalDate);
        insAudit.run(crypto.randomUUID(), tenant.id, certId, req.actor.email, nowIso);
        p.serial = serials[i];
      });

      const results = plan.map((p) => ({
        learnerId: p.e.learner_id,
        learnerName: p.e.learner_name,
        outcome: p.outcome,
        reason: p.reason,
        serial: p.serial || null,
      }));
      const summary = results.reduce(
        (acc, r) => {
          acc[r.outcome] += 1;
          return acc;
        },
        { issued: 0, skipped: 0, failed: 0 }
      );

      responseBody = {
        operationId: idempotencyKey,
        courseId: course.id,
        courseTitle: course.title,
        results,
        summary,
        createdAt: nowIso,
      };

      db.prepare(`INSERT INTO idempotency_keys
          (tenant_id, key, request_hash, status_code, response_json, created_at)
          VALUES (?, ?, ?, 200, ?, ?)`)
        .run(tenant.id, idempotencyKey, requestHash, JSON.stringify(responseBody), nowIso);
    });

    try {
      // The entire check -> execute -> store runs synchronously (no await), so
      // Node's single thread serialises concurrent callers with the same key.
      execute();
    } catch (err) {
      if (err.code && String(err.code).startsWith('SQLITE_CONSTRAINT')) {
        const replay = db
          .prepare('SELECT status_code, response_json FROM idempotency_keys WHERE tenant_id = ? AND key = ?')
          .get(tenant.id, idempotencyKey);
        if (replay) return res.status(replay.status_code).json(JSON.parse(replay.response_json));
      }
      throw err;
    }

    return res.status(200).json(responseBody);
  });

  return router;
}
