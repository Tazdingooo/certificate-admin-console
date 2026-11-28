// Per-tenant serial generation. Serials look like "EAST-0000123" and are
// unique per tenant (enforced by UNIQUE(tenant_id, serial)). The counter row
// is advanced inside the caller's transaction so a rolled-back issuance never
// consumes serial numbers.

export function nextSerials(db, tenant, count) {
  if (count <= 0) return [];
  const row = db
    .prepare('SELECT next_serial FROM counters WHERE tenant_id = ?')
    .get(tenant.id);
  const start = row ? row.next_serial : 1;
  const serials = new Array(count);
  for (let i = 0; i < count; i += 1) {
    serials[i] = `${tenant.code}-${String(start + i).padStart(7, '0')}`;
  }
  db.prepare(
    `INSERT INTO counters (tenant_id, next_serial) VALUES (?, ?)
     ON CONFLICT (tenant_id) DO UPDATE SET next_serial = excluded.next_serial`
  ).run(tenant.id, start + count);
  return serials;
}

/** Advance the counter so future serials start at/after `nextValue`. */
export function setCounterAtLeast(db, tenantId, nextValue) {
  const row = db
    .prepare('SELECT next_serial FROM counters WHERE tenant_id = ?')
    .get(tenantId);
  if (!row || row.next_serial < nextValue) {
    db.prepare(
      `INSERT INTO counters (tenant_id, next_serial) VALUES (?, ?)
       ON CONFLICT (tenant_id) DO UPDATE SET next_serial = excluded.next_serial`
    ).run(tenantId, nextValue);
  }
}
