import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { ROUTES } from '@/lib/routes';
import { CAMPAIGN_STATUS_META, formatBudgetRange } from '@/features/advertiser/advertiserConstants';
import {
  formatListingMeta,
  formatListingMonthlyPrice,
  getListingCardColor,
} from '@/features/billboard/billboardFormatters';

const formatLakh = (num) => `₹${(num / 100000).toFixed(1)}L`;

export default function OverviewPage({
  PageHeader,
  user,
  onNav,
  mediaPlan = [],
  dashboardSummary,
  dashboardLoading,
  dashboardError,
  onRetrySummary,
  onAddToPlan,
}) {
  const dismissKey = user?.id ? `ab_advertiser_onboard_dismissed_${user.id}` : null;
  const [dismissState, setDismissState] = useState({ key: null, dismissed: false });

  useEffect(() => {
    if (!dismissKey) return undefined;
    let cancelled = false;
    let val = false;
    try {
      val = localStorage.getItem(dismissKey) === 'true';
    } catch {
      val = false;
    }
    Promise.resolve().then(() => {
      if (!cancelled) {
        setDismissState({ key: dismissKey, dismissed: val });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [dismissKey]);

  const onboardDismissed = dismissState.key === dismissKey && dismissState.dismissed;

  const handleDismissOnboard = () => {
    if (!dismissKey) return;
    setDismissState({ key: dismissKey, dismissed: true });
    try {
      localStorage.setItem(dismissKey, 'true');
    } catch {
      // Ignore storage errors
    }
  };

  const counts = dashboardSummary?.campaignCounts || {
    total: 0,
    draft: 0,
    pendingReview: 0,
    active: 0,
    scheduled: 0,
    completed: 0,
    cancelled: 0,
  };
  const savedCount = dashboardSummary?.savedBillboardsCount ?? 0;
  const activeInventory = dashboardSummary?.activeMarketplaceBillboardsCount ?? 0;
  const recentCampaigns = dashboardSummary?.recentCampaigns || [];
  const recentSaved = dashboardSummary?.recentSavedBillboards || [];
  const mediaPlanTotal = mediaPlan.reduce((acc, item) => acc + (Number(item?.priceNum) || 0), 0);

  const steps = [
    { label: 'Create your account', done: true, tab: null },
    {
      label: 'Complete business profile',
      done: Boolean(dashboardSummary?.profileCompleted),
      tab: 'settings',
    },
    { label: 'Submit a campaign brief', done: counts.total > 0, tab: 'campaigns' },
    { label: 'Shortlist a billboard', done: savedCount > 0, tab: 'browse-dash' },
    { label: 'Build a media plan', done: mediaPlan.length > 0, tab: 'mediaplan' },
  ];
  const doneSteps = steps.filter((s) => s.done).length;

  const firstName = user?.firstName || 'Advertiser';

  return (
    <div className="page active">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        sub="Manage your campaign briefs, shortlisted billboards, and media plan."
      >
        <Link to={ROUTES.newCampaignBrief} className="btn-primary">
          + New Campaign Brief
        </Link>
      </PageHeader>

      {dashboardError && !dashboardLoading && (
        <div
          role="alert"
          className="section-card"
          style={{
            padding: 18,
            marginBottom: 20,
            color: '#991b1b',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <span>{dashboardError}</span>
          <button type="button" className="btn-secondary btn-sm" onClick={onRetrySummary}>
            Retry
          </button>
        </div>
      )}

      {!onboardDismissed && doneSteps < steps.length && (
        <div className="onboard-card">
          <div className="onboard-header">
            <div>
              <h3>Getting started · {doneSteps}/5 complete</h3>
              <p>Complete these quick steps to launch your first outdoor campaign.</p>
            </div>
            <button type="button" className="onboard-dismiss" onClick={handleDismissOnboard}>
              Dismiss
            </button>
          </div>
          <div className="onboard-progress-bar">
            <div
              className="onboard-progress-fill"
              style={{ width: `${(doneSteps / steps.length) * 100}%` }}
            />
          </div>
          <div className="onboard-steps">
            {steps.map((s) => (
              <div
                key={s.label}
                className={cn('onboard-step', s.done && 'done')}
                onClick={() => s.tab && onNav(s.tab)}
                style={{ cursor: s.tab ? 'pointer' : 'default' }}
              >
                <div className="onboard-step-check">{s.done ? '✓' : ''}</div>
                {s.label}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="stats-row">
        <button
          type="button"
          className="stat-card blue adv-kpi-clickable"
          onClick={() => onNav('campaigns')}
        >
          <div className="sc-icon blue">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--indigo)"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <circle cx="12" cy="12" r="6" />
              <circle cx="12" cy="12" r="2" />
            </svg>
          </div>
          <div className="sc-label">Campaign Briefs</div>
          <div className="sc-val">{dashboardLoading ? '—' : String(counts.total)}</div>
          <div className="sc-sub">
            {counts.active} live · {counts.pendingReview} in review · {counts.scheduled} scheduled
          </div>
        </button>

        <button
          type="button"
          className="stat-card teal adv-kpi-clickable"
          onClick={() => onNav('browse-dash')}
        >
          <div className="sc-icon teal">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--teal)"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <div className="sc-label">Shortlisted Spaces</div>
          <div className="sc-val">{dashboardLoading ? '—' : String(savedCount)}</div>
          <div className="sc-sub">Active billboards saved</div>
        </button>

        <button
          type="button"
          className="stat-card gold adv-kpi-clickable"
          onClick={() => onNav('mediaplan')}
        >
          <div className="sc-icon gold">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--gold-dark)"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="4" width="18" height="11" rx="2" />
              <path d="M12 15v5M8 20h8" />
            </svg>
          </div>
          <div className="sc-label">Media Plan Boards</div>
          <div className="sc-val">{String(mediaPlan.length)}</div>
          <div className="sc-sub">
            {mediaPlan.length > 0 ? `${formatLakh(mediaPlanTotal)}/mo est.` : 'Start adding boards'}
          </div>
        </button>

        <button
          type="button"
          className="stat-card green adv-kpi-clickable"
          onClick={() => onNav('browse-dash')}
        >
          <div className="sc-icon green">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--green)"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          </div>
          <div className="sc-label">Verified Inventory</div>
          <div className="sc-val">{dashboardLoading ? '—' : String(activeInventory)}</div>
          <div className="sc-sub">Active across marketplace</div>
        </button>
      </div>

      <div className="content-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="section-card">
            <div className="sc-header">
              <h3>Recent Campaign Briefs</h3>
              <button type="button" className="btn-ghost btn-sm" onClick={() => onNav('campaigns')}>
                View all →
              </button>
            </div>

            {dashboardLoading ? (
              <div style={{ padding: 20, fontSize: 13, color: 'var(--ink-faint)' }}>
                Loading campaign briefs…
              </div>
            ) : recentCampaigns.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-faint)' }}>
                <p style={{ marginBottom: 12 }}>No campaign briefs yet.</p>
                <Link to={ROUTES.newCampaignBrief} className="btn-primary btn-sm">
                  + New Campaign Brief
                </Link>
              </div>
            ) : (
              recentCampaigns.map((c) => {
                const meta = CAMPAIGN_STATUS_META[c.status] || {
                  label: c.status,
                  chip: 'chip-neutral',
                };
                return (
                  <div
                    key={c.id}
                    className="saved-item"
                    style={{ cursor: 'pointer' }}
                    onClick={() => onNav('campaigns')}
                  >
                    <div className="saved-item-info">
                      <div className="saved-item-name">{c.title}</div>
                      <div className="saved-item-meta">
                        {c.targetLocation || 'Location TBD'} · {formatBudgetRange(c)}
                      </div>
                    </div>
                    <span className={cn('chip', meta.chip)}>{meta.label}</span>
                  </div>
                );
              })
            )}
          </div>

          <div className="adv-phase2-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>Coming in Phase 2</h3>
              <span className="adv-badge-soon">Roadmap</span>
            </div>
            <p style={{ fontSize: 13, color: 'var(--ink-muted)', margin: 0 }}>
              Agency Quotes &amp; Proposals, Public Tenders, and Reach / ROI Analytics will unlock
              here in Phase 2 once live booking workflows launch.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="section-card">
            <div className="sc-header">
              <h3>Shortlisted Billboards</h3>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => onNav('browse-dash')}
              >
                Browse all →
              </button>
            </div>
            {dashboardLoading ? (
              <div style={{ padding: 20, fontSize: 13, color: 'var(--ink-faint)' }}>
                Loading shortlist…
              </div>
            ) : recentSaved.length === 0 ? (
              <div style={{ padding: 20, fontSize: 13, color: 'var(--ink-faint)' }}>
                No billboards shortlisted yet.{' '}
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => onNav('browse-dash')}
                >
                  Discover Billboards
                </button>
              </div>
            ) : (
              recentSaved.map((b) => (
                <div className="saved-item" key={b.id}>
                  {b.coverPhotoUrl ? (
                    <img
                      src={b.coverPhotoUrl}
                      alt={b.name}
                      className="saved-item-icon"
                      style={{ objectFit: 'cover' }}
                    />
                  ) : (
                    <div
                      className="saved-item-icon"
                      style={{ background: getListingCardColor(b) }}
                    />
                  )}
                  <div className="saved-item-info">
                    <div className="saved-item-name">{b.name}</div>
                    <div className="saved-item-meta">{formatListingMeta(b)}</div>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() =>
                      onAddToPlan?.({
                        id: b.id,
                        listingId: b.id,
                        name: b.name,
                        meta: formatListingMeta(b),
                        price: formatListingMonthlyPrice(b),
                        priceNum: Number(b.startPrice) || 0,
                        coverPhotoUrl: b.coverPhotoUrl || null,
                        footfall: b.footfall || 0,
                        color: getListingCardColor(b),
                      })
                    }
                  >
                    + Plan
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="section-card" style={{ padding: 20 }}>
            <div className="sc-header" style={{ padding: 0, marginBottom: 12, border: 'none' }}>
              <h3 style={{ margin: 0 }}>Media Plan Summary</h3>
              <button type="button" className="btn-ghost btn-sm" onClick={() => onNav('mediaplan')}>
                Open →
              </button>
            </div>
            {mediaPlan.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--ink-faint)' }}>
                Your media plan is empty. Add spaces from Browse &amp; Shortlist.
              </div>
            ) : (
              <div style={{ fontSize: 13 }}>
                <div style={{ marginBottom: 6 }}>
                  <strong>{mediaPlan.length}</strong> billboard{mediaPlan.length !== 1 ? 's' : ''}{' '}
                  selected
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--indigo)' }}>
                  {formatLakh(mediaPlanTotal)}
                  <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--ink-faint)' }}>
                    {' '}
                    /month est.
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
