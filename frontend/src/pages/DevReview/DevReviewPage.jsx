import { useCallback, useEffect, useState } from 'react';
import { devReviewApi } from '@/features/dev/devReviewApi';
import { apiErrorMessage } from '@/lib/apiClient';
import { useToast } from '@/context/ToastContext';
import { Toast } from '@/components/ui/Toast/Toast';

const BILLBOARD_STATUSES = ['ALL', 'PENDING_APPROVAL', 'DRAFT', 'ACTIVE', 'REJECTED', 'SUSPENDED'];
const CAMPAIGN_STATUSES = [
  'ALL',
  'PENDING_REVIEW',
  'DRAFT',
  'SCHEDULED',
  'ACTIVE',
  'COMPLETED',
  'CANCELLED',
];

const isAbortError = (err) =>
  err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED';

export default function DevReviewPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('billboards');
  const [bbFilter, setBbFilter] = useState('ALL');
  const [cmpFilter, setCmpFilter] = useState('ALL');
  const [billboards, setBillboards] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyKey, setBusyKey] = useState('');

  const loadBillboards = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const data = await devReviewApi.listBillboards(bbFilter === 'ALL' ? undefined : bbFilter, {
          signal,
        });
        if (!signal?.aborted) setBillboards(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!isAbortError(err) && !signal?.aborted) {
          setError(
            apiErrorMessage(
              err,
              'Could not load billboards. Ensure backend runs with dev profile and DEV_REVIEW_ENABLED=true.',
            ),
          );
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [bbFilter],
  );

  const loadCampaigns = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const data = await devReviewApi.listCampaigns(cmpFilter === 'ALL' ? undefined : cmpFilter, {
          signal,
        });
        if (!signal?.aborted) setCampaigns(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!isAbortError(err) && !signal?.aborted) {
          setError(
            apiErrorMessage(
              err,
              'Could not load campaigns. Ensure backend runs with dev profile and DEV_REVIEW_ENABLED=true.',
            ),
          );
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [cmpFilter],
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      if (tab === 'billboards') {
        loadBillboards(controller.signal);
      } else {
        loadCampaigns(controller.signal);
      }
    });
    return () => controller.abort();
  }, [tab, loadBillboards, loadCampaigns]);

  const updateBillboard = async (id, payload, label) => {
    setBusyKey(`bb-${id}`);
    try {
      const updated = await devReviewApi.updateBillboard(id, payload);
      setBillboards((prev) => prev.map((b) => (b.id === id ? updated : b)));
      showToast(label || `Billboard #${id} updated to ${updated.status}.`, 'success');
    } catch (err) {
      showToast(apiErrorMessage(err, 'Could not update billboard status.'), 'error');
    } finally {
      setBusyKey('');
    }
  };

  const handleRejectOrSuspend = (id, status) => {
    const label = status === 'REJECTED' ? 'rejection' : 'suspension';
    const reason = window.prompt(`Enter ${label} reason for billboard #${id}:`);
    if (!reason || !reason.trim()) {
      showToast(`A ${label} reason is required.`, 'error');
      return;
    }
    updateBillboard(id, { status, reason: reason.trim() });
  };

  const updateCampaign = async (id, status) => {
    setBusyKey(`cmp-${id}`);
    try {
      const updated = await devReviewApi.updateCampaign(id, { status });
      setCampaigns((prev) => prev.map((c) => (c.id === id ? updated : c)));
      showToast(`Campaign #${id} updated to ${updated.status}.`, 'success');
    } catch (err) {
      showToast(apiErrorMessage(err, 'Could not update campaign status.'), 'error');
    } finally {
      setBusyKey('');
    }
  };

  return (
    <div style={{ maxWidth: 1080, margin: '0 auto', padding: '24px 20px' }}>
      <div
        role="alert"
        style={{
          background: '#fef3c7',
          border: '1px solid #f59e0b',
          color: '#92400e',
          padding: '10px 14px',
          borderRadius: 8,
          fontSize: 13,
          fontWeight: 600,
          marginBottom: 20,
        }}
      >
        DEV ONLY — Temporary Review Shortcut. Active only when backend runs with{' '}
        <code>spring.profiles.active=dev</code> and <code>DEV_REVIEW_ENABLED=true</code>.
      </div>

      <h1 style={{ margin: '0 0 16px', fontSize: 22 }}>Dev Review Console</h1>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button
          type="button"
          className={tab === 'billboards' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
          onClick={() => setTab('billboards')}
        >
          Billboards
        </button>
        <button
          type="button"
          className={tab === 'campaigns' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
          onClick={() => setTab('campaigns')}
        >
          Advertiser Campaigns
        </button>
      </div>

      {error && (
        <div role="alert" style={{ color: '#991b1b', marginBottom: 12, fontSize: 13 }}>
          {error}{' '}
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => (tab === 'billboards' ? loadBillboards() : loadCampaigns())}
          >
            Retry
          </button>
        </div>
      )}

      {tab === 'billboards' ? (
        <div>
          <div style={{ marginBottom: 12 }}>
            <label htmlFor="dev-bb-filter" style={{ marginRight: 8, fontSize: 13 }}>
              Status:
            </label>
            <select
              id="dev-bb-filter"
              value={bbFilter}
              onChange={(e) => setBbFilter(e.target.value)}
            >
              {BILLBOARD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          {loading ? (
            <p>Loading billboards…</p>
          ) : billboards.length === 0 ? (
            <p style={{ color: 'var(--ink-faint)' }}>No billboards found.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                    <th style={{ padding: 8 }}>ID</th>
                    <th style={{ padding: 8 }}>Name</th>
                    <th style={{ padding: 8 }}>City</th>
                    <th style={{ padding: 8 }}>Status</th>
                    <th style={{ padding: 8 }}>Featured</th>
                    <th style={{ padding: 8 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {billboards.map((b) => {
                    const busy = busyKey === `bb-${b.id}`;
                    return (
                      <tr key={b.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: 8 }}>{b.id}</td>
                        <td style={{ padding: 8 }}>{b.name}</td>
                        <td style={{ padding: 8 }}>{b.city || '—'}</td>
                        <td style={{ padding: 8 }}>{b.status}</td>
                        <td style={{ padding: 8 }}>
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            disabled={busy || b.status !== 'ACTIVE'}
                            onClick={() =>
                              updateBillboard(
                                b.id,
                                { featured: !b.featured },
                                `Billboard #${b.id} featured=${!b.featured}.`,
                              )
                            }
                          >
                            {b.featured ? 'Unfeature' : 'Feature'}
                          </button>
                        </td>
                        <td style={{ padding: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            disabled={busy}
                            onClick={() => updateBillboard(b.id, { status: 'ACTIVE' })}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            disabled={busy}
                            onClick={() => handleRejectOrSuspend(b.id, 'REJECTED')}
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            disabled={busy}
                            onClick={() => handleRejectOrSuspend(b.id, 'SUSPENDED')}
                          >
                            Suspend
                          </button>
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            disabled={busy}
                            onClick={() => updateBillboard(b.id, { status: 'DRAFT' })}
                          >
                            Draft
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div>
          <div style={{ marginBottom: 12 }}>
            <label htmlFor="dev-cmp-filter" style={{ marginRight: 8, fontSize: 13 }}>
              Status:
            </label>
            <select
              id="dev-cmp-filter"
              value={cmpFilter}
              onChange={(e) => setCmpFilter(e.target.value)}
            >
              {CAMPAIGN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          {loading ? (
            <p>Loading campaigns…</p>
          ) : campaigns.length === 0 ? (
            <p style={{ color: 'var(--ink-faint)' }}>No campaigns found.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                    <th style={{ padding: 8 }}>ID</th>
                    <th style={{ padding: 8 }}>Title</th>
                    <th style={{ padding: 8 }}>Status</th>
                    <th style={{ padding: 8 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((c) => {
                    const busy = busyKey === `cmp-${c.id}`;
                    return (
                      <tr key={c.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: 8 }}>{c.id}</td>
                        <td style={{ padding: 8 }}>{c.title}</td>
                        <td style={{ padding: 8 }}>{c.status}</td>
                        <td style={{ padding: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            disabled={busy}
                            onClick={() => updateCampaign(c.id, 'ACTIVE')}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            disabled={busy}
                            onClick={() => updateCampaign(c.id, 'SCHEDULED')}
                          >
                            Schedule
                          </button>
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            disabled={busy}
                            onClick={() => updateCampaign(c.id, 'COMPLETED')}
                          >
                            Complete
                          </button>
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            disabled={busy}
                            onClick={() => updateCampaign(c.id, 'CANCELLED')}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            disabled={busy}
                            onClick={() => updateCampaign(c.id, 'DRAFT')}
                          >
                            Draft
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      <Toast />
    </div>
  );
}
