// Timezone helpers.
//
// All timestamps are stored in UTC (ISO-8601). Because every certificate
// belongs to exactly one tenant, and each tenant has a fixed IANA timezone,
// we derive the tenant-local calendar date / datetime from the stored UTC
// value. A5 depends on this: the same UTC instant renders on different local
// calendar days for tenants in different zones (and DST is handled by Intl).

const formatterCache = new Map();

function getFormatter(timeZone) {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    formatterCache.set(timeZone, fmt);
  }
  return fmt;
}

/**
 * Returns the tenant-local parts of a UTC instant.
 * @param {string|number|Date} utcInstant
 * @param {string} timeZone IANA timezone (e.g. "Australia/Sydney")
 * @returns {{ date: string, datetime: string }} date = "YYYY-MM-DD", datetime = "YYYY-MM-DD HH:mm"
 */
export function localParts(utcInstant, timeZone) {
  const date = utcInstant instanceof Date ? utcInstant : new Date(utcInstant);
  const parts = getFormatter(timeZone).formatToParts(date);
  const get = (type) => {
    const p = parts.find((x) => x.type === type);
    return p ? p.value : '';
  };
  let hour = get('hour');
  // Some ICU builds render midnight as "24"; normalize to "00".
  if (hour === '24') hour = '00';
  const dateStr = `${get('year')}-${get('month')}-${get('day')}`;
  return { date: dateStr, datetime: `${dateStr} ${hour}:${get('minute')}` };
}

/** Tenant-local calendar date only ("YYYY-MM-DD"). */
export function localDate(utcInstant, timeZone) {
  return localParts(utcInstant, timeZone).date;
}
