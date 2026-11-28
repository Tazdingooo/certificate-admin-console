import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, downloadExport } from './api.js';

const ACTORS = [
  { email: 'alice@east.test', label: 'Alice · East' },
  { email: 'bob@west.test', label: 'Bob · West' },
];

const COLUMNS = [
  { key: 'learnerName', label: 'Learner' },
  { key: 'courseTitle', label: 'Course' },
  { key: 'serial', label: 'Serial' },
  { key: 'issuedDate', label: 'Issue Date (local)' },
  { key: 'status', label: 'Status' },
];

const PAGE_SIZE = 10;

function StatusPill({ status }) {
  return <span className={`pill pill-${status}`}>{status}</span>;
}

function OutcomePill({ outcome }) {
  return <span className={`pill pill-${outcome}`}>{outcome}</span>;
}

export default function App() {
  const [actor, setActor] = useState(ACTORS[0].email);
  const [me, setMe] = useState(null);
  const [courses, setCourses] = useState([]);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('issuedDate');
  const [dir, setDir] = useState('desc');
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [courseId, setCourseId] = useState('');
  const [issuing, setIssuing] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);
  const [bulkError, setBulkError] = useState(null);
  const pendingKey = useRef(null);

  const [exporting, setExporting] = useState(false);

  const [detailId, setDetailId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [revoking, setRevoking] = useState(false);

  // Debounce the search box into the actual query term.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Reset + reload identity/courses whenever the acting admin changes.
  useEffect(() => {
    let cancelled = false;
    setError(null);
    setPage(1);
    Promise.all([api.me(actor), api.courses(actor)])
      .then(([meRes, coursesRes]) => {
        if (cancelled) return;
        setMe(meRes);
        setCourses(coursesRes.courses);
        setCourseId(coursesRes.courses[0]?.id || '');
        setBulkResult(null);
        setBulkError(null);
        pendingKey.current = null;
        setDetailId(null);
        setDetail(null);
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [actor]);

  const loadList = useCallback(() => {
    setLoading(true);
    setError(null);
    api
      .list(actor, { search, sort, dir, page, pageSize: PAGE_SIZE })
      .then((res) => setData(res))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [actor, search, sort, dir, page]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  function handleSort(key) {
    if (sort === key) {
      setDir(dir === 'asc' ? 'desc' : 'asc');
    } else {
      setSort(key);
      setDir('asc');
    }
    setPage(1);
  }

  async function handleIssue() {
    if (!courseId || issuing) return;
    setIssuing(true);
    setBulkError(null);
    // Reuse the same idempotency key across retries of the same logical
    // operation so a flaky network can't double-issue (A2).
    if (!pendingKey.current) pendingKey.current = crypto.randomUUID();
    try {
      const res = await api.bulkIssue(actor, {
        courseId,
        idempotencyKey: pendingKey.current,
      });
      setBulkResult(res);
      pendingKey.current = null;
      loadList();
    } catch (e) {
      setBulkError(e.message);
    } finally {
      setIssuing(false);
    }
  }

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    setError(null);
    try {
      await downloadExport(actor, { search, sort, dir });
    } catch (e) {
      setError(e.message);
    } finally {
      setExporting(false);
    }
  }

  async function openDetail(id) {
    setDetailId(id);
    setDetail(null);
    setDetailLoading(true);
    setConfirmRevoke(false);
    try {
      setDetail(await api.detail(actor, id));
    } catch (e) {
      setError(e.message);
      setDetailId(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleRevoke() {
    if (!detail || revoking) return;
    setRevoking(true);
    setError(null);
    try {
      await api.revoke(actor, detail.id);
      setDetail(await api.detail(actor, detail.id));
      setConfirmRevoke(false);
      loadList();
    } catch (e) {
      setError(e.message);
    } finally {
      setRevoking(false);
    }
  }

  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const items = data?.items ?? [];

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>Certificate Admin Console</h1>
          <p className="subtitle">
            {me ? `${me.tenant.name} · ${me.tenant.timezone}` : 'Loading tenant…'}
          </p>
        </div>
        <div className="actor-switch" role="group" aria-label="Select actor">
          {ACTORS.map((a) => (
            <button
              key={a.email}
              className={actor === a.email ? 'actor active' : 'actor'}
              onClick={() => setActor(a.email)}
            >
              {a.label}
            </button>
          ))}
        </div>
      </header>

      {error && (
        <div className="banner banner-error">
          <span>{error}</span>
          <button className="link" onClick={loadList}>
            Retry
          </button>
        </div>
      )}

      <section className="card issue-card">
        <div className="issue-row">
          <div className="field">
            <label htmlFor="course">Bulk issue certificates</label>
            <select
              id="course"
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setBulkResult(null);
                setBulkError(null);
                pendingKey.current = null;
              }}
              disabled={issuing || courses.length === 0}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <button
            className="btn btn-primary"
            onClick={handleIssue}
            disabled={issuing || !courseId}
          >
            {issuing ? 'Issuing…' : 'Issue to eligible learners'}
          </button>
        </div>

        {bulkError && <div className="banner banner-error">{bulkError}</div>}

        {bulkResult && (
          <div className="bulk-result">
            <div className="summary">
              <span className="chip chip-issued">
                Issued {bulkResult.summary.issued}
              </span>
              <span className="chip chip-skipped">
                Skipped {bulkResult.summary.skipped}
              </span>
              <span className="chip chip-failed">
                Failed {bulkResult.summary.failed}
              </span>
              <span className="muted">Operation {bulkResult.operationId}</span>
            </div>
            <div className="results-scroll">
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>Learner</th>
                    <th>Outcome</th>
                    <th>Reason</th>
                    <th>Serial</th>
                  </tr>
                </thead>
                <tbody>
                  {bulkResult.results.map((r) => (
                    <tr key={r.learnerId}>
                      <td>{r.learnerName}</td>
                      <td>
                        <OutcomePill outcome={r.outcome} />
                      </td>
                      <td className="muted">{r.reason || '—'}</td>
                      <td className="mono">{r.serial || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <div className="toolbar">
          <input
            className="search"
            type="search"
            placeholder="Search by learner name or serial…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <div className="toolbar-actions">
            <button className="btn" onClick={loadList} disabled={loading}>
              Refresh
            </button>
            <button
              className="btn btn-secondary"
              onClick={handleExport}
              disabled={exporting}
            >
              {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="grid">
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key}>
                    <button className="sort-btn" onClick={() => handleSort(c.key)}>
                      {c.label}
                      {sort === c.key && (
                        <span className="sort-ind">
                          {dir === 'asc' ? '▲' : '▼'}
                        </span>
                      )}
                    </button>
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={COLUMNS.length + 1} className="state">
                    Loading…
                  </td>
                </tr>
              )}
              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={COLUMNS.length + 1} className="state">
                    No certificates found.
                  </td>
                </tr>
              )}
              {!loading &&
                items.map((it) => (
                  <tr key={it.id} onClick={() => openDetail(it.id)}>
                    <td>{it.learnerName}</td>
                    <td>{it.courseTitle}</td>
                    <td className="mono">{it.serial}</td>
                    <td>{it.issuedLocalDateTime}</td>
                    <td>
                      <StatusPill status={it.status} />
                    </td>
                    <td className="actions">
                      <button
                        className="link"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDetail(it.id);
                        }}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        <div className="pager">
          <span className="muted">
            {total} certificate{total === 1 ? '' : 's'}
          </span>
          <div className="pager-controls">
            <button
              className="btn"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
            >
              Previous
            </button>
            <span className="muted">
              Page {page} of {totalPages}
            </span>
            <button
              className="btn"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {detailId && (
        <div className="modal-overlay" onClick={() => setDetailId(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Certificate detail</h2>
              <button className="link" onClick={() => setDetailId(null)}>
                Close
              </button>
            </div>

            {detailLoading && <p className="state">Loading…</p>}

            {detail && (
              <>
                <dl className="detail-grid">
                  <dt>Serial number</dt>
                  <dd className="mono">{detail.serial}</dd>
                  <dt>Course</dt>
                  <dd>{detail.courseTitle}</dd>
                  <dt>Learner</dt>
                  <dd>{detail.learnerName}</dd>
                  <dt>Issued (tenant-local)</dt>
                  <dd>{detail.issuedLocalDateTime}</dd>
                  <dt>Status</dt>
                  <dd>
                    <StatusPill status={detail.status} />
                  </dd>
                </dl>

                <h3>Audit trail</h3>
                <ul className="audit">
                  {detail.audit.map((a, i) => (
                    <li key={i}>
                      <span className={`pill pill-${a.action}`}>{a.action}</span>
                      <span className="muted">
                        {a.actor_email} · {a.created_at}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="modal-actions">
                  {detail.status === 'active' ? (
                    confirmRevoke ? (
                      <div className="confirm">
                        <span>Revoke this certificate?</span>
                        <button
                          className="btn btn-danger"
                          onClick={handleRevoke}
                          disabled={revoking}
                        >
                          {revoking ? 'Revoking…' : 'Confirm revoke'}
                        </button>
                        <button
                          className="btn"
                          onClick={() => setConfirmRevoke(false)}
                          disabled={revoking}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        className="btn btn-danger"
                        onClick={() => setConfirmRevoke(true)}
                      >
                        Revoke certificate
                      </button>
                    )
                  ) : (
                    <span className="muted">This certificate is revoked.</span>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
