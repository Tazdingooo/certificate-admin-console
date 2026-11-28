// Actor resolution. There is no login UI; the caller identifies the admin via
// the `X-Actor` header (their email). We resolve that to a tenant and attach
// it to the request. Unknown/missing actors get 401. Every downstream handler
// uses req.tenant.id, which is what enforces tenant isolation (A1).

export function actorMiddleware(db) {
  const stmt = db.prepare(
    `SELECT a.id AS admin_id, a.email AS admin_email,
            t.id AS tenant_id, t.code AS tenant_code,
            t.name AS tenant_name, t.timezone AS tenant_timezone
       FROM admins a
       JOIN tenants t ON t.id = a.tenant_id
      WHERE a.email = ?`
  );

  return function resolveActor(req, res, next) {
    const email = req.get('X-Actor');
    if (!email) {
      return res.status(401).json({
        error: 'missing_actor',
        message: 'Provide an X-Actor header (e.g. alice@east.test).',
      });
    }
    const row = stmt.get(email);
    if (!row) {
      return res.status(401).json({
        error: 'unknown_actor',
        message: `No admin is registered for "${email}".`,
      });
    }
    req.actor = { id: row.admin_id, email: row.admin_email };
    req.tenant = {
      id: row.tenant_id,
      code: row.tenant_code,
      name: row.tenant_name,
      timezone: row.tenant_timezone,
    };
    return next();
  };
}
