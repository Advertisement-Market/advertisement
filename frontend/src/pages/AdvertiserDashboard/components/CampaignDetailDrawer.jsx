import { useEffect, useRef, useState } from 'react';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import {
  AGENCY_PREFS,
  AUDIENCE_LABEL_MAP,
  COVERAGE_SCOPE_LABEL_MAP,
  TRAFFIC_LABEL_MAP,
  formatBudgetRange,
} from '@/features/advertiser/advertiserConstants';

const STATUS_LABELS = {
  DRAFT: 'Draft',
  PENDING_REVIEW: 'Pending Review',
  SCHEDULED: 'Scheduled',
  ACTIVE: 'Live',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const EDITABLE_STATUSES = new Set(['DRAFT', 'PENDING_REVIEW', 'SCHEDULED']);
const CANCELLABLE_STATUSES = new Set(['PENDING_REVIEW', 'SCHEDULED', 'ACTIVE']);

const PREF_LABEL_MAP = Object.fromEntries(AGENCY_PREFS.map((p) => [p.value, p.label]));

export default function CampaignDetailDrawer({
  open,
  brief,
  loading,
  error,
  onClose,
  onEdit,
  onSubmitDraft,
  onCancel,
  onDeleteDraft,
  acting,
}) {
  const drawerRef = useRef(null);
  const triggerRef = useRef(null);
  const [attachmentsState, setAttachmentsState] = useState({ briefId: null, items: [] });

  useEffect(() => {
    if (!open || !brief?.id) {
      return undefined;
    }
    const briefId = brief.id;
    const controller = new AbortController();
    advertiserApi
      .getCampaignMedia(briefId, { signal: controller.signal })
      .then((list) => {
        if (!controller.signal.aborted) {
          setAttachmentsState({ briefId, items: Array.isArray(list) ? list : [] });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAttachmentsState({ briefId, items: [] });
        }
      });
    return () => controller.abort();
  }, [open, brief?.id]);

  const attachmentsLoading = Boolean(open && brief?.id && attachmentsState.briefId !== brief.id);
  const attachments =
    open && brief?.id && attachmentsState.briefId === brief.id ? attachmentsState.items : [];

  useEffect(() => {
    if (!open) return;
    triggerRef.current = document.activeElement;
    const focusTimer = setTimeout(() => drawerRef.current?.focus(), 0);
    return () => {
      clearTimeout(focusTimer);
      triggerRef.current?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !acting) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, acting, onClose]);

  if (!open) return null;

  const canEdit = brief && EDITABLE_STATUSES.has(brief.status);
  const canCancel = brief && CANCELLABLE_STATUSES.has(brief.status);
  const isDraft = brief?.status === 'DRAFT';

  return (
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !acting) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.45)',
        display: 'flex',
        justifyContent: 'flex-end',
        zIndex: 990,
      }}
    >
      <div
        ref={drawerRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="campaign-detail-title"
        style={{
          width: '100%',
          maxWidth: 480,
          height: '100%',
          overflowY: 'auto',
          background: 'var(--surface, #fff)',
          padding: 24,
          boxShadow: '-4px 0 24px rgba(15, 23, 42, 0.12)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <h3 id="campaign-detail-title" style={{ margin: 0 }}>
            Campaign Brief Details
          </h3>
          <button
            type="button"
            className="btn-ghost"
            onClick={onClose}
            disabled={acting}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {loading && <p>Loading campaign brief…</p>}
        {error && (
          <div role="alert" style={{ color: '#991b1b', marginBottom: 12 }}>
            {error}
          </div>
        )}

        {brief && !loading && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div>
              <div style={{ fontSize: 18, fontWeight: 600 }}>{brief.title}</div>
              <div style={{ fontSize: 12, color: 'var(--ink-faint)', marginTop: 4 }}>
                Status: {STATUS_LABELS[brief.status] || brief.status}
              </div>
            </div>

            <div>
              <strong>Budget</strong>
              <div>
                {formatBudgetRange(brief)} {brief.flexibleBudget ? '(Flexible)' : ''}
              </div>
            </div>

            <div>
              <strong>Schedule</strong>
              <div>
                {brief.startDate || '—'} to {brief.endDate || '—'}
                {brief.duration ? ` · ${brief.duration}` : ''}
              </div>
            </div>

            <div>
              <strong>Location</strong>
              {brief.coverageScope ? (
                <div style={{ display: 'grid', gap: 2 }}>
                  <span>
                    {COVERAGE_SCOPE_LABEL_MAP[brief.coverageScope] || brief.coverageScope}
                  </span>
                  {brief.targetStates?.length > 0 && (
                    <span>States: {brief.targetStates.join(', ')}</span>
                  )}
                  {brief.targetCities?.length > 0 && (
                    <span>Cities: {brief.targetCities.join(', ')}</span>
                  )}
                  {brief.targetAreaNote && <span>Area: {brief.targetAreaNote}</span>}
                </div>
              ) : (
                <div>{brief.targetLocation || '—'}</div>
              )}
            </div>

            <div>
              <strong>Preferred Area Type</strong>
              <div>
                {brief.trafficType === 'OTHER'
                  ? brief.trafficTypeOther || 'Other'
                  : TRAFFIC_LABEL_MAP[brief.trafficType] || brief.trafficType || '—'}
              </div>
            </div>

            <div>
              <strong>Audience Type</strong>
              <div>
                {brief.audienceType === 'OTHER'
                  ? brief.audienceTypeOther || 'Other'
                  : AUDIENCE_LABEL_MAP[brief.audienceType] ||
                    brief.audienceType ||
                    brief.targetAudience ||
                    '—'}
              </div>
            </div>

            <div>
              <strong>Description</strong>
              <div style={{ whiteSpace: 'pre-wrap' }}>{brief.description || '—'}</div>
            </div>

            <div>
              <strong>Quotations Required</strong>
              <div>{brief.quotationsRequired || '—'}</div>
            </div>

            <div>
              <strong>Agency Preferences</strong>
              <div>
                {brief.agencyPreferences?.length
                  ? brief.agencyPreferences.map((p) => PREF_LABEL_MAP[p] || p).join(', ')
                  : '—'}
              </div>
            </div>

            <div>
              <strong>Attachments</strong>
              {attachmentsLoading ? (
                <div style={{ fontSize: 13, color: 'var(--ink-faint)' }}>Loading attachments…</div>
              ) : attachments.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--ink-faint)' }}>No attachments</div>
              ) : (
                <ul
                  style={{
                    listStyle: 'none',
                    padding: 0,
                    margin: '6px 0 0',
                    display: 'grid',
                    gap: 6,
                  }}
                >
                  {attachments.map((m) => (
                    <li
                      key={m.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 13,
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={m.originalName || m.category}
                      >
                        {m.originalName || m.category}
                      </span>
                      {m.isPrivate ? (
                        <button
                          type="button"
                          className="btn-ghost"
                          style={{ padding: '2px 8px', fontSize: 12 }}
                          onClick={() => advertiserApi.openPrivateMedia(m.url)}
                        >
                          View
                        </button>
                      ) : (
                        <a
                          href={m.url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-ghost"
                          style={{ padding: '2px 8px', fontSize: 12, textDecoration: 'none' }}
                        >
                          Open
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {canEdit && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={acting}
                  onClick={() => onEdit(brief)}
                >
                  Edit Brief
                </button>
              )}
              {isDraft && (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={acting}
                  onClick={() => onSubmitDraft(brief)}
                >
                  Submit Brief
                </button>
              )}
              {canCancel && (
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={acting}
                  onClick={() => onCancel(brief)}
                >
                  Cancel Campaign
                </button>
              )}
              {isDraft && (
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ color: '#b91c1c' }}
                  disabled={acting}
                  onClick={() => onDeleteDraft(brief)}
                >
                  Delete Draft
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
