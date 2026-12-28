import { useEffect, useMemo, useRef, useState } from 'react';
import { billboardApi } from '@/features/billboard/billboardApi';
import { availabilityApi } from '@/features/availability/availabilityApi';
import { blocksToDayStatusMap, formatDateKey } from '@/features/availability/availabilityUtils';
import {
  formatBillboardType,
  formatListingMeta,
  formatListingMonthlyPrice,
} from '@/features/billboard/billboardFormatters';
import { apiErrorMessage } from '@/lib/apiClient';

const isAbortError = (err) =>
  err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED';

const toIsoDate = (date) => formatDateKey(date.getFullYear(), date.getMonth(), date.getDate());

const STATUS_STYLE = {
  booked: { background: '#fee2e2', color: '#991b1b', label: 'Booked' },
  hold: { background: '#fef3c7', color: '#92400e', label: 'Hold' },
  blocked: { background: '#e2e8f0', color: '#334155', label: 'Blocked' },
  free: { background: '#dcfce7', color: '#166534', label: 'Open' },
};

export default function BillboardDetailDrawer({
  open,
  listingId,
  initialSaved,
  saving = false,
  onClose,
  onToggleSave,
  onAddToPlan,
}) {
  const drawerRef = useRef(null);
  const triggerRef = useRef(null);
  const [detail, setDetail] = useState(null);
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [activePhoto, setActivePhoto] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    triggerRef.current = document.activeElement;
    const t = setTimeout(() => drawerRef.current?.focus(), 0);
    return () => {
      clearTimeout(t);
      triggerRef.current?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !listingId) return undefined;
    const controller = new AbortController();
    const today = new Date();
    const plus90 = new Date(today.getTime() + 90 * 24 * 60 * 60 * 1000);

    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [detailRes, availRes] = await Promise.all([
          billboardApi.getBillboard(listingId, { signal: controller.signal }),
          availabilityApi
            .getPublicAvailability(listingId, toIsoDate(today), toIsoDate(plus90), {
              signal: controller.signal,
            })
            .catch(() => []),
        ]);
        if (controller.signal.aborted) return;
        setDetail(detailRes);
        setActivePhoto(detailRes?.coverPhotoUrl || detailRes?.media?.[0]?.fileUrl || '');
        setBlocks(Array.isArray(availRes) ? availRes : []);
      } catch (err) {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setError(apiErrorMessage(err, 'Could not load billboard details.'));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [open, listingId, reloadTick]);

  const { statusMap } = useMemo(() => blocksToDayStatusMap(blocks), [blocks]);

  const previewDays = useMemo(() => {
    const start = new Date();
    return Array.from({ length: 28 }, (_, i) => {
      const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
      const key = toIsoDate(d);
      return {
        key,
        day: d.getDate(),
        status: statusMap[key] || 'free',
      };
    });
  }, [statusMap]);

  if (!open) return null;

  const isSaved = typeof initialSaved === 'boolean' ? initialSaved : Boolean(detail?.saved);
  const photos = (detail?.media || []).filter((m) => m?.fileUrl);

  return (
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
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
        aria-labelledby="billboard-detail-title"
        style={{
          width: '100%',
          maxWidth: 520,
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
          <h3 id="billboard-detail-title" style={{ margin: 0 }}>
            Billboard Details
          </h3>
          <button type="button" className="btn-ghost" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {loading && <p>Loading billboard details…</p>}

        {!loading && error && (
          <div role="alert" style={{ color: '#991b1b', marginBottom: 12 }}>
            {error}{' '}
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => setReloadTick((t) => t + 1)}
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && detail && (
          <div style={{ display: 'grid', gap: 16 }}>
            {activePhoto && (
              <div
                style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border)' }}
              >
                <img
                  src={activePhoto}
                  alt={detail.name}
                  style={{ width: '100%', height: 220, objectFit: 'cover', display: 'block' }}
                />
              </div>
            )}

            {photos.length > 1 && (
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
                {photos.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActivePhoto(m.fileUrl)}
                    style={{
                      padding: 0,
                      border:
                        activePhoto === m.fileUrl
                          ? '2px solid var(--indigo, #4f46e5)'
                          : '1px solid var(--border)',
                      borderRadius: 6,
                      overflow: 'hidden',
                      flexShrink: 0,
                      cursor: 'pointer',
                      background: 'none',
                    }}
                  >
                    <img
                      src={m.fileUrl}
                      alt={m.originalName || detail.name}
                      style={{ width: 64, height: 48, objectFit: 'cover', display: 'block' }}
                    />
                  </button>
                ))}
              </div>
            )}

            <div>
              <div style={{ fontSize: 18, fontWeight: 600 }}>{detail.name}</div>
              <div style={{ fontSize: 13, color: 'var(--ink-faint)', marginTop: 4 }}>
                {formatListingMeta(detail)}
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 8 }}>
                {formatListingMonthlyPrice(detail)}{' '}
                <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--ink-faint)' }}>
                  /month
                </span>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 10,
                fontSize: 13,
                padding: 12,
                borderRadius: 8,
                border: '1px solid var(--border)',
              }}
            >
              <div>
                <strong>Type:</strong> {formatBillboardType(detail.type, detail.typeOther) || '—'}
              </div>
              <div>
                <strong>Size:</strong>{' '}
                {detail.widthFt && detail.heightFt
                  ? `${detail.widthFt}×${detail.heightFt} ft`
                  : '—'}
              </div>
              <div>
                <strong>Ground Height:</strong>{' '}
                {detail.groundHeightFt ? `${detail.groundHeightFt} ft` : '—'}
              </div>
              <div>
                <strong>Facing:</strong> {detail.facing || '—'}
              </div>
              <div>
                <strong>Traffic:</strong> {detail.trafficTypeOther || detail.trafficType || '—'}
              </div>
              <div>
                <strong>Audience:</strong> {detail.audienceTypeOther || detail.audienceType || '—'}
              </div>
              <div>
                <strong>Footfall:</strong> {detail.footfall || '—'}
              </div>
              <div>
                <strong>Owner:</strong> {detail.owner?.companyName || 'Verified Media Owner'}
              </div>
            </div>

            {detail.pricingPackages?.length > 0 && (
              <div>
                <strong style={{ fontSize: 13 }}>Pricing Packages</strong>
                <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
                  {detail.pricingPackages.map((pkg) => (
                    <div
                      key={pkg.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 13,
                        padding: '6px 10px',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                      }}
                    >
                      <span>
                        {pkg.durationValue} {pkg.durationUnit}
                        {pkg.isBase ? ' (Base)' : ''}
                      </span>
                      <strong>₹{Number(pkg.rate).toLocaleString('en-IN')}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <strong style={{ fontSize: 13 }}>Availability (Next 28 Days)</strong>
              <div
                data-testid="availability-calendar"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(7, 1fr)',
                  gap: 4,
                  marginTop: 8,
                }}
              >
                {previewDays.map((d) => {
                  const st = STATUS_STYLE[d.status] || STATUS_STYLE.free;
                  return (
                    <div
                      key={d.key}
                      title={`${d.key}: ${st.label}`}
                      style={{
                        textAlign: 'center',
                        padding: '6px 0',
                        borderRadius: 4,
                        fontSize: 11.5,
                        background: st.background,
                        color: st.color,
                      }}
                    >
                      {d.day}
                    </div>
                  );
                })}
              </div>
              <div
                style={{
                  display: 'flex',
                  gap: 12,
                  fontSize: 11,
                  marginTop: 6,
                  color: 'var(--ink-faint)',
                }}
              >
                <span>Green: Open</span>
                <span>Yellow: Hold</span>
                <span>Red: Booked</span>
                <span>Gray: Blocked</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              <button
                type="button"
                className={isSaved ? 'btn-secondary' : 'btn-primary'}
                disabled={saving}
                onClick={() => onToggleSave?.(detail, isSaved)}
              >
                {isSaved ? 'Remove from Shortlist' : 'Save to Shortlist'}
              </button>
              <button type="button" className="btn-secondary" onClick={() => onAddToPlan?.(detail)}>
                + Plan
              </button>
              <button type="button" className="btn-ghost" disabled title="Coming in Phase 2">
                Request Quote (Coming soon)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
