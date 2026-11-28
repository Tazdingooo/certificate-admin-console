// Thin fetch wrapper. The actor is passed explicitly on every call and sent as
// the X-Actor header, which is how the backend resolves tenant + admin.

const BASE = '/api';

async function request(path, { actor, method = 'GET', body } = {}) {
  const headers = { 'X-Actor': actor };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : await res.text();

  if (!res.ok) {
    const message =
      (data && data.message) ||
      (data && data.error) ||
      `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  me: (actor) => request('/me', { actor }),
  courses: (actor) => request('/courses', { actor }),
  list: (actor, params) =>
    request('/certificates?' + new URLSearchParams(params), { actor }),
  detail: (actor, id) =>
    request('/certificates/' + encodeURIComponent(id), { actor }),
  revoke: (actor, id) =>
    request('/certificates/' + encodeURIComponent(id) + '/revoke', {
      actor,
      method: 'POST',
    }),
  bulkIssue: (actor, body) =>
    request('/certificates/bulk-issue', { actor, method: 'POST', body }),
};

// CSV download needs the X-Actor header, so we fetch it as a blob and trigger a
// client-side download rather than using a plain <a href>.
export async function downloadExport(actor, params) {
  const res = await fetch(
    BASE + '/certificates/export?' + new URLSearchParams(params),
    { headers: { 'X-Actor': actor } }
  );
  if (!res.ok) throw new Error(`Export failed (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `certificates-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
