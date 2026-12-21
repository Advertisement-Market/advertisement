import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import { formatBudgetRange } from '@/features/advertiser/advertiserConstants';
import { apiErrorMessage } from '@/lib/apiClient';
import { useToast } from '@/context/ToastContext';
import CampaignFormModal from './CampaignFormModal';
import CampaignDetailDrawer from './CampaignDetailDrawer';

const STATUS_META = {
  DRAFT: { label: 'Draft', chip: 'chip-pending', dot: 'var(--ink-faint)' },
  PENDING_REVIEW: { label: 'Pending Review', chip: 'chip-new', dot: 'var(--indigo)' },
  SCHEDULED: { label: 'Scheduled', chip: 'chip-pending', dot: 'var(--gold)' },
  ACTIVE: { label: 'Live', chip: 'chip-success', dot: 'var(--green)' },
  COMPLETED: { label: 'Completed', chip: 'chip-success', dot: 'var(--ink-soft)' },
  CANCELLED: { label: 'Cancelled', chip: 'chip-pending', dot: '#b91c1c' },
};

const FILTER_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'PENDING_REVIEW', label: 'Pending Review' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'ACTIVE', label: 'Live' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const isAbortError = (err) =>
  err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED';

export default function CampaignsPage({ PageHeader, onSummaryChange }) {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState('createdAt,desc');
  const [reloadTick, setReloadTick] = useState(0);

  const [data, setData] = useState({
    content: [],
    page: 0,
    size: 10,
    totalElements: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState('create');
  const [editingBrief, setEditingBrief] = useState(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailBrief, setDetailBrief] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [acting, setActing] = useState(false);

  const listSeqRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const refreshSummary = useCallback(async () => {
    try {
      const summary = await advertiserApi.getCampaignSummary();
      onSummaryChange?.(summary);
    } catch {
      // Non-blocking badge refresh
    }
  }, [onSummaryChange]);

  useEffect(() => {
    const controller = new AbortController();
    const seq = ++listSeqRef.current;

    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await advertiserApi.getCampaigns(
          {
            status: statusFilter || undefined,
            q: debouncedQuery || undefined,
            page,
            size: 10,
            sort,
          },
          { signal: controller.signal },
        );
        if (seq !== listSeqRef.current) return;
        setData(res);
      } catch (err) {
        if (isAbortError(err) || seq !== listSeqRef.current) return;
        setError(apiErrorMessage(err, 'Could not load campaign briefs.'));
      } finally {
        if (seq === listSeqRef.current) setLoading(false);
      }
    };

    load();
    return () => controller.abort();
  }, [statusFilter, debouncedQuery, page, sort, reloadTick]);

  const reloadListAndSummary = useCallback(() => {
    setReloadTick((t) => t + 1);
    refreshSummary();
  }, [refreshSummary]);

  const openCreateModal = () => {
    setFormMode('create');
    setEditingBrief(null);
    setFormOpen(true);
  };

  const openDetail = async (summaryRow) => {
    setDrawerOpen(true);
    setDetailBrief(null);
    setDetailError('');
    setDetailLoading(true);
    try {
      const full = await advertiserApi.getCampaign(summaryRow.id);
      setDetailBrief(full);
    } catch (err) {
      setDetailError(apiErrorMessage(err, 'Could not load campaign details.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenEdit = (brief) => {
    setDrawerOpen(false);
    setFormMode('edit');
    setEditingBrief(brief);
    setFormOpen(true);
  };

  const handleFormSubmit = async (payload) => {
    if (formMode === 'edit' && editingBrief) {
      const updated = await advertiserApi.updateCampaign(editingBrief.id, payload);
      showToast(
        updated.status === 'PENDING_REVIEW'
          ? 'Campaign brief submitted for review.'
          : 'Draft campaign brief updated.',
      );
      setFormOpen(false);
      setEditingBrief(null);
      setDetailBrief(updated);
    } else {
      const created = await advertiserApi.createCampaign(payload);
      showToast(
        created.status === 'PENDING_REVIEW'
          ? 'Campaign brief submitted for review.'
          : 'Campaign brief saved as draft.',
      );
      setFormOpen(false);
      setPage(0);
    }
    reloadListAndSummary();
  };

  const handleConflictRefresh = async () => {
    reloadListAndSummary();
    if (editingBrief?.id) {
      try {
        const fresh = await advertiserApi.getCampaign(editingBrief.id);
        setEditingBrief(fresh);
      } catch {
        // Keep current form state if refresh fails
      }
    }
  };

  const handleSubmitDraft = async (brief) => {
    setActing(true);
    try {
      const updated = await advertiserApi.updateCampaign(brief.id, {
        title: brief.title,
        description: brief.description,
        targetAudience: brief.targetAudience,
        targetLocation: brief.targetLocation,
        startDate: brief.startDate,
        endDate: brief.endDate,
        duration: brief.duration,
        budgetMinValue: brief.budgetMinValue,
        budgetMinUnit: brief.budgetMinUnit,
        budgetMaxValue: brief.budgetMaxValue,
        budgetMaxUnit: brief.budgetMaxUnit,
        flexibleBudget: brief.flexibleBudget,
        quotationsRequired: brief.quotationsRequired,
        agencyPreferences: brief.agencyPreferences || [],
        submit: true,
        version: brief.version,
      });
      setDetailBrief(updated);
      showToast('Draft submitted for review.');
      reloadListAndSummary();
    } catch (err) {
      const serverMsg = apiErrorMessage(err);
      setDetailError(serverMsg);
      if (err?.response?.status === 400) {
        handleOpenEdit(brief);
      } else if (err?.response?.status === 409) {
        reloadListAndSummary();
      }
    } finally {
      setActing(false);
    }
  };

  const handleCancelCampaign = async (brief) => {
    if (!window.confirm('Cancel this campaign brief? Cancelled briefs are retained for audit.')) {
      return;
    }
    setActing(true);
    try {
      const updated = await advertiserApi.cancelCampaign(brief.id);
      setDetailBrief(updated);
      showToast('Campaign brief cancelled.');
      reloadListAndSummary();
    } catch (err) {
      setDetailError(apiErrorMessage(err));
      if (err?.response?.status === 409) reloadListAndSummary();
    } finally {
      setActing(false);
    }
  };

  const handleDeleteDraft = async (brief) => {
    if (!window.confirm('Delete this draft campaign brief permanently?')) return;
    setActing(true);
    try {
      await advertiserApi.deleteCampaign(brief.id);
      setDrawerOpen(false);
      setDetailBrief(null);
      showToast('Draft campaign brief deleted.');
      reloadListAndSummary();
    } catch (err) {
      setDetailError(apiErrorMessage(err));
      if (err?.response?.status === 409) reloadListAndSummary();
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="page active">
      <PageHeader title="My Campaigns" sub="Create, review, and manage your campaign briefs.">
        <button type="button" className="btn-primary" onClick={openCreateModal}>
          + New Campaign
        </button>
      </PageHeader>

      <div className="section-card">
        <div className="sc-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <h3>All Campaigns ({data.totalElements})</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="search"
              aria-label="Search campaigns"
              placeholder="Search title or location…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              style={{ fontSize: 12, padding: '6px 10px', minWidth: 200 }}
            />
            <select
              aria-label="Filter by status"
              className="sort-select"
              style={{ fontSize: 12, padding: '6px 10px' }}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
            >
              {FILTER_OPTIONS.map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort campaigns"
              className="sort-select"
              style={{ fontSize: 12, padding: '6px 10px' }}
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(0);
              }}
            >
              <option value="createdAt,desc">Newest first</option>
              <option value="updatedAt,desc">Recently updated</option>
              <option value="startDate,asc">Start date</option>
              <option value="budgetMaxAmount,desc">Highest budget</option>
            </select>
          </div>
        </div>

        {loading && (
          <div style={{ padding: 20, color: 'var(--ink-faint)' }} role="status">
            Loading campaigns…
          </div>
        )}

        {!loading && error && (
          <div style={{ padding: 20 }} role="alert">
            <div style={{ color: '#991b1b', marginBottom: 8 }}>{error}</div>
            <button type="button" className="btn-secondary" onClick={reloadListAndSummary}>
              Retry
            </button>
          </div>
        )}

        {!loading && !error && data.content.length === 0 && (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--ink-faint)' }}>
            <p style={{ marginBottom: 12 }}>
              {statusFilter || debouncedQuery
                ? 'No campaign briefs match your current filters.'
                : 'No campaign briefs yet.'}
            </p>
            {!statusFilter && !debouncedQuery && (
              <button type="button" className="btn-primary" onClick={openCreateModal}>
                + Create Your First Campaign
              </button>
            )}
          </div>
        )}

        {!loading &&
          !error &&
          data.content.map((c) => {
            const meta = STATUS_META[c.status] || {
              label: c.status,
              chip: 'chip-pending',
              dot: 'var(--ink-faint)',
            };
            const scheduleText = [
              c.startDate && c.endDate ? `${c.startDate} – ${c.endDate}` : null,
              c.duration,
              c.targetLocation,
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <div
                className="campaign-row"
                key={c.id}
                role="button"
                tabIndex={0}
                onClick={() => openDetail(c)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openDetail(c);
                  }
                }}
              >
                <div className="campaign-dot" style={{ background: meta.dot }} />
                <div className="campaign-info">
                  <div className="campaign-name">{c.title}</div>
                  <div className="campaign-meta">{scheduleText || 'Draft — details pending'}</div>
                </div>
                <div className="campaign-stats">
                  <div>
                    <div className="campaign-stat-val">{c.quotationsRequired || '—'}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-faint)' }}>quotes</div>
                  </div>
                  <div>
                    <div className="campaign-stat-val">{formatBudgetRange(c)}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-faint)' }}>
                      {c.flexibleBudget ? 'flexible budget' : 'budget'}
                    </div>
                  </div>
                  <span className={cn('chip', meta.chip)}>{meta.label}</span>
                </div>
              </div>
            );
          })}

        {!loading && !error && data.totalPages > 1 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 16px',
              borderTop: '1px solid var(--border, #e5e7eb)',
            }}
          >
            <button
              type="button"
              className="btn-secondary"
              disabled={page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              Previous
            </button>
            <span style={{ fontSize: 13 }}>
              Page {page + 1} of {data.totalPages}
            </span>
            <button
              type="button"
              className="btn-secondary"
              disabled={page + 1 >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        )}
      </div>

      <CampaignFormModal
        key={formOpen ? `${formMode}-${editingBrief?.id ?? 'new'}` : 'closed'}
        open={formOpen}
        mode={formMode}
        initialBrief={editingBrief}
        onClose={() => {
          setFormOpen(false);
          setEditingBrief(null);
        }}
        onSubmit={handleFormSubmit}
        onConflict={handleConflictRefresh}
      />

      <CampaignDetailDrawer
        open={drawerOpen}
        brief={detailBrief}
        loading={detailLoading}
        error={detailError}
        acting={acting}
        onClose={() => setDrawerOpen(false)}
        onEdit={handleOpenEdit}
        onSubmitDraft={handleSubmitDraft}
        onCancel={handleCancelCampaign}
        onDeleteDraft={handleDeleteDraft}
      />
    </div>
  );
}
