import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { ROUTES } from '@/lib/routes';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { LogoMark } from '@/components/layout/Logo';
import { Toast } from '@/components/ui/Toast/Toast';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import { notificationApi } from '@/features/notification/notificationApi';
import { formatTimeAgo } from '@/features/notification/formatTimeAgo';
import { CAMPAIGN_STATUS_META, formatBudgetRange } from '@/features/advertiser/advertiserConstants';
import { apiErrorMessage } from '@/lib/apiClient';
import { AdvertiserSettings } from './AdvertiserSettings';
import CampaignsPage from './components/CampaignsPage';
import BrowseShortlistPage from './components/BrowseShortlistPage';
import {
  NAV,
  TITLES,
  ONBOARD_STEPS,
  QUOTES,
  CHART_MONTHS,
  CHART_IMPRESSIONS,
  CHART_SPEND,
} from './data';
import './AdvertiserDashboard.css';

const VALID_TABS = new Set([
  'overview',
  'campaigns',
  'mediaplan',
  'browse-dash',
  'quotes',
  'tenders',
  'analytics',
  'settings',
]);

function GuardedLink({ to, confirmLeave, onClick, children, ...props }) {
  return (
    <Link
      to={to}
      onClick={(e) => {
        if (confirmLeave && !confirmLeave()) {
          e.preventDefault();
          return;
        }
        onClick?.(e);
      }}
      {...props}
    >
      {children}
    </Link>
  );
}

const L = (n) => (n / 100000).toFixed(1);
const html = (s) => ({ __html: s });
const displayName = (user) =>
  [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Advertiser';
const initialsOf = (user) =>
  ((user?.firstName?.[0] || '') + (user?.lastName?.[0] || '')).toUpperCase() || 'A';

/* ── Sidebar ── */
function Sidebar({ active, onNav, confirmLeave, campaignBadgeCount }) {
  const { user } = useAuth();
  return (
    <aside className="sb">
      <div className="sb-logo">
        <GuardedLink to={ROUTES.home} confirmLeave={confirmLeave}>
          <LogoMark size={24} style={{ marginRight: 8 }} />
          <span className="logo-the">The</span>
          <span className="logo-ad">Ad</span>
          <span className="logo-bsk">Basket</span>
        </GuardedLink>
        <div className="sb-logo-role">Advertiser Portal</div>
      </div>
      <div className="sb-user">
        <div className="sb-avatar">{initialsOf(user)}</div>
        <div>
          <div className="sb-user-name">{displayName(user)}</div>
          <div className="sb-user-plan">Growth Plan · Free Trial</div>
        </div>
      </div>
      <nav className="sb-nav">
        {NAV.map((group) => (
          <div key={group.section}>
            <div className="sb-section">{group.section}</div>
            {group.items.map((it) => {
              const badge =
                it.page === 'campaigns'
                  ? campaignBadgeCount > 0
                    ? String(campaignBadgeCount)
                    : null
                  : it.badge;
              return (
                <button
                  key={it.page}
                  className={cn('sb-item', active === it.page && 'active')}
                  onClick={() => onNav(it.page)}
                >
                  {it.icon}
                  {it.label}
                  {badge && (
                    <span
                      className="sb-badge"
                      title={
                        it.page === 'campaigns' ? 'Pending review & live campaigns' : undefined
                      }
                      aria-label={
                        it.page === 'campaigns'
                          ? `${badge} pending review and live campaigns`
                          : undefined
                      }
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="sb-bottom">
        <GuardedLink
          to={ROUTES.home}
          confirmLeave={confirmLeave}
          className="sb-item"
          style={{ display: 'flex' }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
          Back to Home
        </GuardedLink>
      </div>
    </aside>
  );
}

/* ── Topbar with notifications ── */
function Topbar({ title, onNav, confirmLeave }) {
  const { showToast } = useToast();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState('');
  const ref = useRef(null);
  const profileRef = useRef(null);

  const loadNotifs = useCallback(async (signal) => {
    setNotifLoading(true);
    setNotifError('');
    try {
      const res = await notificationApi.getNotifications({ signal });
      if (signal?.aborted) return;
      const items = Array.isArray(res?.notifications) ? res.notifications : [];
      setNotifs(items);
      setUnreadCount(typeof res?.unreadCount === 'number' ? res.unreadCount : 0);
    } catch (err) {
      if (
        err?.name === 'CanceledError' ||
        err?.name === 'AbortError' ||
        err?.code === 'ERR_CANCELED' ||
        signal?.aborted
      ) {
        return;
      }
      setNotifError(apiErrorMessage(err, 'Could not load notifications.'));
    } finally {
      if (!signal?.aborted) setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        loadNotifs(controller.signal);
      }
    });
    return () => controller.abort();
  }, [loadNotifs]);

  const handleToggleNotifs = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) loadNotifs();
      return next;
    });
  };

  const handleLogout = () => {
    if (confirmLeave && !confirmLeave()) return;
    setMenuOpen(false);
    logout();
    showToast('You have been signed out.');
    navigate(ROUTES.home);
  };
  useEffect(() => {
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setMenuOpen(false);
      }
    };
    document.addEventListener('click', onDoc);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDoc);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleNotifClick = async (n) => {
    if (!n.isRead && n.read !== true) {
      try {
        await notificationApi.markAsRead(n.id);
        setNotifs((prev) =>
          prev.map((item) => (item.id === n.id ? { ...item, isRead: true, read: true } : item)),
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch (err) {
        showToast(apiErrorMessage(err, 'Could not mark notification as read.'), 'error');
      }
    }
    if (n.targetUrl) {
      setOpen(false);
      try {
        const parsed = new URL(n.targetUrl, window.location.origin);
        const tab = parsed.searchParams.get('tab');
        if (parsed.pathname === ROUTES.advertiserDashboard && tab && VALID_TABS.has(tab)) {
          onNav(tab);
        } else {
          navigate(n.targetUrl);
        }
      } catch {
        navigate(n.targetUrl);
      }
    }
  };

  const markAll = async () => {
    try {
      await notificationApi.markAllAsRead();
      setNotifs((prev) => prev.map((n) => ({ ...n, isRead: true, read: true })));
      setUnreadCount(0);
      showToast('All notifications marked as read.');
    } catch (err) {
      showToast(apiErrorMessage(err, 'Could not mark all notifications as read.'), 'error');
    }
  };

  return (
    <div className="topbar">
      <div className="topbar-title">{title}</div>
      <div className="topbar-right">
        <Link to={ROUTES.browse} className="btn-ghost btn-sm">
          Browse Billboards →
        </Link>
        <div style={{ position: 'relative' }} ref={ref}>
          <button
            className="notif-btn"
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount})` : 'Notifications'}
            onClick={handleToggleNotifs}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {unreadCount > 0 && <span className="notif-badge-dot" />}
          </button>
          <div className={cn('notif-dropdown', open && 'open')}>
            <div className="nd-header">
              <h4>Notifications{unreadCount > 0 ? ` (${unreadCount})` : ''}</h4>
              <button onClick={markAll} disabled={unreadCount === 0}>
                Mark all read
              </button>
            </div>
            {notifLoading && notifs.length === 0 && (
              <div style={{ padding: 16, fontSize: 13, color: 'var(--ink-faint)' }}>
                Loading notifications…
              </div>
            )}
            {!notifLoading && notifError && (
              <div role="alert" style={{ padding: 16, fontSize: 13, color: '#991b1b' }}>
                {notifError}
              </div>
            )}
            {!notifLoading && !notifError && notifs.length === 0 && (
              <div style={{ padding: 16, fontSize: 13, color: 'var(--ink-faint)' }}>
                You’re all caught up.
              </div>
            )}
            {notifs.map((n) => {
              const isUnread = n.read === false || n.isRead === false;
              const tone = (n.tone || 'indigo').toLowerCase();
              return (
                <div
                  key={n.id}
                  className={cn('nd-item', isUnread && 'unread')}
                  onClick={() => handleNotifClick(n)}
                >
                  <div className={cn('nd-dot', tone)} />
                  <div>
                    <div className="nd-text">
                      {n.title && <strong style={{ display: 'block' }}>{n.title}</strong>}
                      {n.message}
                    </div>
                    <div className="nd-time">{formatTimeAgo(n.createdAt)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="profile-wrap" ref={profileRef}>
          <button
            type="button"
            className="sb-avatar"
            style={{ cursor: 'pointer' }}
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Account menu"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            {initialsOf(user)}
          </button>
          <div className={cn('profile-menu', menuOpen && 'open')} role="menu">
            <button
              type="button"
              className="profile-menu-item"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onNav('settings');
              }}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              Profile
            </button>
            <button
              type="button"
              className="profile-menu-item"
              role="menuitem"
              onClick={handleLogout}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              Logout
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Bar chart ── */
function Chart({ maxH }) {
  const maxI = Math.max(...CHART_IMPRESSIONS);
  const maxS = Math.max(...CHART_SPEND);
  return (
    <div
      style={{ display: 'flex', gap: 8, alignItems: 'flex-end', height: maxH, marginBottom: 10 }}
    >
      {CHART_MONTHS.map((m, i) => (
        <div
          key={m}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: maxH }}>
            <div
              className="chart-bar indigo"
              style={{ height: (CHART_IMPRESSIONS[i] / maxI) * maxH, flex: 1 }}
              title={`${CHART_IMPRESSIONS[i]}Cr impressions`}
            />
            <div
              className="chart-bar teal"
              style={{ height: (CHART_SPEND[i] / maxS) * maxH * 0.75, flex: 1 }}
              title={`₹${CHART_SPEND[i]}L spend`}
            />
          </div>
          <div className="chart-bar-label">{m}</div>
        </div>
      ))}
    </div>
  );
}

const ChartLegend = () => (
  <div className="chart-legend">
    <div className="chart-legend-item">
      <div className="chart-legend-dot" style={{ background: 'var(--indigo)' }} />
      Impressions (Cr)
    </div>
    <div className="chart-legend-item">
      <div className="chart-legend-dot" style={{ background: 'var(--teal)' }} />
      Campaign Spend (₹L)
    </div>
  </div>
);

const isAbortError = (err) =>
  err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED';

/* ── Pages ── */
function Overview({ onNav, mediaPlan, campaignSummary, summaryLoading }) {
  const { showToast } = useToast();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [onboard, setOnboard] = useState(true);
  const [steps, setSteps] = useState(ONBOARD_STEPS);
  const [recentCampaigns, setRecentCampaigns] = useState([]);
  const [campaignsLoading, setCampaignsLoading] = useState(true);
  const [campaignsError, setCampaignsError] = useState('');
  const [campaignsReloadTick, setCampaignsReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const loadCampaigns = async () => {
      setCampaignsLoading(true);
      setCampaignsError('');
      try {
        const res = await advertiserApi.getCampaigns(
          { page: 0, size: 5, sort: 'updatedAt,desc' },
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        setRecentCampaigns(Array.isArray(res?.content) ? res.content : []);
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setCampaignsError(apiErrorMessage(err, 'Could not load campaigns.'));
      } finally {
        if (!controller.signal.aborted) setCampaignsLoading(false);
      }
    };
    loadCampaigns();
    return () => controller.abort();
  }, [campaignsReloadTick]);

  const byStatus = campaignSummary?.byStatus || {};
  const activeCount = Number(byStatus.ACTIVE ?? 0);
  const pendingCount = Number(byStatus.PENDING_REVIEW ?? 0);
  const scheduledCount = Number(byStatus.SCHEDULED ?? 0);
  const totalCount = Number(campaignSummary?.total ?? 0);
  const activeSub = summaryLoading
    ? 'Loading summary…'
    : pendingCount > 0 || scheduledCount > 0
      ? `${pendingCount} in review · ${scheduledCount} scheduled`
      : `${totalCount} total brief${totalCount === 1 ? '' : 's'}`;
  const done = steps.filter((s) => s.done).length;
  const stepClick = (i) => {
    setSteps((prev) => {
      if (prev[i].done) return prev;
      const next = prev.map((s, idx) => (idx === i ? { ...s, done: true } : s));
      if (next.filter((s) => s.done).length === 5)
        showToast("All steps complete! You're fully set up.");
      return next;
    });
    if (steps[i].goto) onNav(steps[i].goto);
  };
  const mpTotal = mediaPlan.reduce((s, i) => s + i.priceNum, 0);
  return (
    <div className="page active">
      {onboard && (
        <div className="onboard-card">
          <div className="onboard-header">
            <div>
              <h3>Welcome to The AdBasket, {user?.firstName || 'there'}!</h3>
              <p>Complete these steps to get your first campaign live.</p>
            </div>
            <button
              className="onboard-dismiss"
              onClick={() => {
                setOnboard(false);
                showToast('You can find setup tips in Settings anytime.');
              }}
            >
              Dismiss
            </button>
          </div>
          <div className="onboard-progress-bar">
            <div className="onboard-progress-fill" style={{ width: `${(done / 5) * 100}%` }} />
          </div>
          <div className="onboard-steps">
            {steps.map((s, i) => (
              <div
                key={s.label}
                className={cn('onboard-step', s.done && 'done')}
                onClick={() => stepClick(i)}
              >
                <div className="onboard-step-check">{s.done ? '✓' : ''}</div>
                {s.label}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="stats-row">
        {[
          [
            'blue',
            'var(--indigo)',
            <>
              <circle cx="12" cy="12" r="10" />
              <circle cx="12" cy="12" r="6" />
              <circle cx="12" cy="12" r="2" />
            </>,
            'Active Campaigns',
            summaryLoading ? '—' : String(activeCount),
            activeSub,
          ],
          [
            'teal',
            'var(--teal)',
            <>
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
              <polyline points="22,6 12,13 2,6" />
            </>,
            'Quotes Received',
            '14',
            <>
              <span className="sc-trend up">+5</span> this week
            </>,
          ],
          [
            'gold',
            'var(--gold-dark)',
            <>
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="9" y1="13" x2="15" y2="13" />
              <line x1="9" y1="17" x2="12" y2="17" />
            </>,
            'Active Tenders',
            '2',
            '8 total bids received',
          ],
          [
            'green',
            'var(--green)',
            <>
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </>,
            'Est. Monthly Reach',
            '4.2Cr',
            <>
              <span className="sc-trend up">↑18%</span> vs last month
            </>,
          ],
        ].map(([tone, stroke, icon, label, val, sub]) => (
          <div className={cn('stat-card', tone)} key={label}>
            <div className={cn('sc-icon', tone)}>
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke={stroke}
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {icon}
              </svg>
            </div>
            <div className="sc-label">{label}</div>
            <div className="sc-val">{val}</div>
            <div className="sc-sub">{sub}</div>
          </div>
        ))}
      </div>

      <div className="content-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="section-card">
            <div className="sc-header">
              <h3>Active Campaigns</h3>
              <button className="link" onClick={() => onNav('campaigns')}>
                View all →
              </button>
            </div>
            {campaignsLoading && (
              <div style={{ padding: 20, color: 'var(--ink-faint)' }} role="status">
                Loading campaigns…
              </div>
            )}
            {!campaignsLoading && campaignsError && (
              <div style={{ padding: 20 }} role="alert">
                <div style={{ color: '#991b1b', marginBottom: 8 }}>{campaignsError}</div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setCampaignsReloadTick((t) => t + 1)}
                >
                  Retry
                </button>
              </div>
            )}
            {!campaignsLoading && !campaignsError && recentCampaigns.length === 0 && (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-faint)' }}>
                <p style={{ marginBottom: 10 }}>No campaign briefs yet.</p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => navigate(ROUTES.newCampaignBrief)}
                >
                  + New Campaign
                </button>
              </div>
            )}
            {!campaignsLoading &&
              !campaignsError &&
              recentCampaigns.map((c) => {
                const meta = CAMPAIGN_STATUS_META[c.status] || {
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
                    onClick={() => onNav('campaigns')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onNav('campaigns');
                      }
                    }}
                  >
                    <div className="campaign-dot" style={{ background: meta.dot }} />
                    <div className="campaign-info">
                      <div className="campaign-name">{c.title}</div>
                      <div className="campaign-meta">
                        {scheduleText || 'Draft — details pending'}
                      </div>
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
          </div>
          <div className="section-card">
            <div className="sc-header">
              <h3>Impressions This Month</h3>
              <button className="link" onClick={() => onNav('analytics')}>
                Full report →
              </button>
            </div>
            <div className="chart-wrap">
              <Chart maxH={140} />
              <ChartLegend />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="section-card">
            <div className="sc-header">
              <h3>Recent Quotes</h3>
              <button className="link" onClick={() => onNav('quotes')}>
                View all →
              </button>
            </div>
            {QUOTES.slice(0, 2).map((q) => (
              <div className="quote-card" key={q.id}>
                <div
                  className="quote-avatar"
                  style={{ background: `linear-gradient(135deg,${q.color},#818CF8)` }}
                >
                  {q.init}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="quote-title">{q.title}</div>
                  <div className="quote-sub">{q.sub}</div>
                  <div className="quote-price">{q.price} / month</div>
                  <div className="quote-actions">
                    <button
                      className="btn-primary btn-sm"
                      onClick={() => showToast('Opening quote details…')}
                    >
                      Review
                    </button>
                    <button
                      className="btn-ghost btn-sm"
                      onClick={() => showToast('Quote declined.')}
                    >
                      Decline
                    </button>
                  </div>
                </div>
                <span className={cn('chip', q.id === 'q1' ? 'chip-new' : 'chip-pending')}>
                  {q.id === 'q1' ? 'New' : 'Expiring'}
                </span>
              </div>
            ))}
          </div>
          <div className="section-card">
            <div className="sc-header">
              <h3>Media Plan</h3>
              <button className="link" onClick={() => onNav('mediaplan')}>
                Open builder →
              </button>
            </div>
            <div>
              {mediaPlan.map((i) => (
                <div className="mp-item" style={{ padding: '12px 22px' }} key={i.id}>
                  <div
                    className="mp-item-icon"
                    style={{ background: i.color }}
                    dangerouslySetInnerHTML={html(i.icon)}
                  />
                  <div className="mp-item-info">
                    <div className="mp-item-name">{i.name}</div>
                    <div className="mp-item-meta">{i.meta}</div>
                  </div>
                  <div className="mp-item-price">{i.price}</div>
                </div>
              ))}
              <div className="mp-total">
                <div className="mp-total-row">
                  <span className="mp-total-label">Total / month</span>
                  <span className="mp-grand">₹{L(mpTotal)}L</span>
                </div>
                <button
                  className="btn-primary btn-sm"
                  style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}
                  onClick={() => onNav('mediaplan')}
                >
                  Open Full Builder →
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PageHeader({ title, sub, children }) {
  return (
    <div className="page-header">
      <div>
        <h2>{title}</h2>
        <p>{sub}</p>
      </div>
      {children}
    </div>
  );
}

function MediaPlan({ mediaPlan, removeFromMP }) {
  const { showToast } = useToast();
  const total = mediaPlan.reduce((s, i) => s + i.priceNum, 0);
  const cities = new Set(mediaPlan.map((i) => i.name.split('·')[1]?.trim()));
  const totalFoot = mediaPlan.reduce((s, i) => s + i.footfall, 0);
  return (
    <div className="page active">
      <PageHeader
        title="Media Plan Builder"
        sub="Combine multiple billboards into one unified campaign plan with total reach and cost."
      >
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn-ghost"
            disabled
            title="Coming in Phase 2"
          >
            Export PDF (Phase 2)
          </button>
          <Link to={ROUTES.browse} className="btn-primary">
            + Add Billboards
          </Link>
        </div>
      </PageHeader>
      <div
        style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 20, alignItems: 'start' }}
      >
        <div className="section-card">
          <div className="sc-header">
            <h3>Selected Billboards</h3>
            <span style={{ fontSize: 12.5, color: 'var(--ink-faint)' }}>
              {mediaPlan.length} billboard{mediaPlan.length !== 1 ? 's' : ''}
            </span>
          </div>
          {mediaPlan.length === 0 ? (
            <div className="mp-empty">
              <div className="mp-empty-text">
                Your media plan is empty. Browse billboards and click &quot;+ Plan&quot; to add them
                here.
              </div>
              <Link
                to={ROUTES.browse}
                className="btn-primary"
                style={{ display: 'inline-flex', marginTop: 16 }}
              >
                Browse Billboards →
              </Link>
            </div>
          ) : (
            <>
              <div className="media-plan-items">
                {mediaPlan.map((i) => (
                  <div className="mp-item" key={i.id}>
                    <div
                      className="mp-item-icon"
                      style={{ background: i.color }}
                      dangerouslySetInnerHTML={html(i.icon)}
                    />
                    <div className="mp-item-info">
                      <div className="mp-item-name">{i.name}</div>
                      <div className="mp-item-meta">{i.meta}</div>
                    </div>
                    <div className="mp-item-price">{i.price}/mo</div>
                    <button className="mp-remove" onClick={() => removeFromMP(i.id)} title="Remove">
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <div className="mp-total">
                <div className="mp-total-row">
                  <span className="mp-total-label">Subtotal</span>
                  <span className="mp-total-val">₹{L(total)}L/mo</span>
                </div>
                <div className="mp-total-row">
                  <span className="mp-total-label">3-month total</span>
                  <span className="mp-total-val">₹{L(total * 3)}L</span>
                </div>
                <div className="mp-total-row" style={{ marginTop: 8 }}>
                  <span
                    className="mp-total-label"
                    style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-rich)' }}
                  >
                    Monthly total
                  </span>
                  <span className="mp-grand">₹{L(total)}L</span>
                </div>
              </div>
            </>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="section-card" style={{ padding: 22 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: 1,
                color: 'var(--ink-faint)',
                marginBottom: 16,
              }}
            >
              Plan Summary
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                ['Billboards', mediaPlan.length],
                ['Cities covered', cities.size],
                ['Total daily footfall', totalFoot.toLocaleString('en-IN')],
                ['Est. monthly impressions', `${((totalFoot * 30) / 10000000).toFixed(1)}Cr`],
              ].map(([k, v]) => (
                <div
                  key={k}
                  style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}
                >
                  <span style={{ color: 'var(--ink-muted)', fontWeight: 300 }}>{k}</span>
                  <span style={{ fontWeight: 500 }}>{v}</span>
                </div>
              ))}
              <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 13, color: 'var(--ink-muted)', fontWeight: 300 }}>
                  Total / month
                </span>
                <span
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 22,
                    fontWeight: 600,
                    color: 'var(--indigo)',
                    letterSpacing: '-0.8px',
                  }}
                >
                  ₹{L(total)}L
                </span>
              </div>
            </div>
            <button
              className="btn-primary"
              style={{ width: '100%', justifyContent: 'center', marginTop: 18 }}
              disabled
              title="Coming in Phase 2"
            >
              Export as PDF (Phase 2)
            </button>
            <button
              className="btn-ghost"
              style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
              disabled
              title="Coming in Phase 2"
            >
              Share Plan Link (Phase 2)
            </button>
          </div>
          <div className="section-card" style={{ padding: 22 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: 1,
                color: 'var(--ink-faint)',
                marginBottom: 14,
              }}
            >
              Campaign Duration
            </div>
            <div className="form-group">
              <label>Start Date</label>
              <input type="date" className="form-control" defaultValue="2026-07-01" />
            </div>
            <div className="form-group">
              <label>Duration</label>
              <select className="form-control" defaultValue="3 Months">
                <option>1 Month</option>
                <option>3 Months</option>
                <option>6 Months</option>
                <option>12 Months</option>
              </select>
            </div>
            <button
              className="btn-primary"
              style={{ width: '100%', justifyContent: 'center' }}
              disabled
              title="Coming in Phase 2"
            >
              Request All Quotes (Phase 2)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Quotes() {
  const { showToast } = useToast();
  return (
    <div className="page active">
      <PageHeader
        title="Quotes & Proposals"
        sub="Manage all incoming quote responses from billboard owners."
      />
      <div className="section-card">
        <div className="sc-header">
          <h3>All Quotes (5)</h3>
          <select className="sort-select" style={{ fontSize: 12, padding: '6px 10px' }}>
            <option>All Status</option>
            <option>New</option>
            <option>Reviewed</option>
            <option>Accepted</option>
            <option>Declined</option>
          </select>
        </div>
        {QUOTES.map((q) => (
          <div className="quote-card" key={q.id}>
            <div
              className="quote-avatar"
              style={{
                background: `linear-gradient(135deg,${q.color},${q.color === 'var(--indigo)' ? '#818CF8' : `${q.color}88`})`,
              }}
            >
              {q.init}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="quote-title">{q.title}</div>
              <div className="quote-sub">{q.sub}</div>
              <div className="quote-price">{q.price} / month</div>
              <div className="quote-actions">
                <button
                  className="btn-primary btn-sm"
                  onClick={() => showToast('Opening full quote…')}
                >
                  View Quote
                </button>
                <button
                  className="btn-ghost btn-sm"
                  onClick={() => showToast('Negotiation request sent!')}
                >
                  Negotiate
                </button>
                <button className="btn-ghost btn-sm" onClick={() => showToast('Quote declined.')}>
                  Decline
                </button>
              </div>
            </div>
            <span className={cn('chip', q.statusClass)}>{q.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Tenders() {
  const { showToast } = useToast();
  const rows = [
    {
      name: 'Mumbai FMCG Summer Launch',
      meta: '₹8–12L/mo · 3 months · Static or LED · Posted 3 days ago',
      bids: 5,
    },
    {
      name: 'Pune Market Expansion — Q3',
      meta: '₹2–5L/mo · 6 months · Any format · Posted 1 week ago',
      bids: 3,
    },
  ];
  return (
    <div className="page active">
      <PageHeader
        title="My Tenders"
        sub="View tenders you've posted and manage incoming bids from billboard owners."
      >
        <Link to={ROUTES.home} className="btn-primary">
          + Post New Tender
        </Link>
      </PageHeader>
      <div className="section-card">
        <div className="sc-header">
          <h3>Active Tenders</h3>
        </div>
        {rows.map((t) => (
          <div className="tender-row" key={t.name}>
            <div className="tender-row-info">
              <div className="t-name">{t.name}</div>
              <div className="t-meta">{t.meta}</div>
            </div>
            <div className="tender-row-right">
              <div className="tender-bids">{t.bids}</div>
              <div className="tender-bids-label">bids received</div>
            </div>
            <button
              className="btn-primary btn-sm"
              onClick={() => showToast('Opening tender bids…')}
            >
              View Bids
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Analytics() {
  const { showToast } = useToast();
  const stats = [
    [
      'blue',
      'var(--indigo)',
      <>
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
      </>,
      'Total Impressions',
      '4.2Cr',
      <>
        <span className="sc-trend up">↑18%</span> vs last month
      </>,
    ],
    [
      'teal',
      'var(--teal)',
      <>
        <line x1="12" y1="1" x2="12" y2="23" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </>,
      'Total Spend',
      '₹8.4L',
      'across 3 campaigns',
    ],
    [
      'gold',
      'var(--gold-dark)',
      <>
        <line x1="18" y1="20" x2="18" y2="10" />
        <line x1="12" y1="20" x2="12" y2="4" />
        <line x1="6" y1="20" x2="6" y2="14" />
      </>,
      'Effective CPM',
      '₹14',
      'vs ₹62 on Google Display',
    ],
    [
      'green',
      'var(--green)',
      <>
        <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
        <polyline points="17 6 23 6 23 12" />
      </>,
      'Digital Equivalent',
      '₹26L',
      <>
        <span className="sc-trend up">₹17.6L saved</span>
      </>,
    ],
  ];
  return (
    <div className="page active">
      <PageHeader
        title="Analytics & ROI"
        sub="Campaign performance, estimated reach, and cost comparison against digital."
      >
        <button className="btn-ghost" onClick={() => showToast('Report exported!')}>
          Export Report
        </button>
      </PageHeader>
      <div className="stats-row">
        {stats.map(([tone, stroke, icon, label, val, sub]) => (
          <div className={cn('stat-card', tone)} key={label}>
            <div className={cn('sc-icon', tone)}>
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke={stroke}
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {icon}
              </svg>
            </div>
            <div className="sc-label">{label}</div>
            <div className="sc-val">{val}</div>
            <div className="sc-sub">{sub}</div>
          </div>
        ))}
      </div>
      <div className="section-card">
        <div className="sc-header">
          <h3>Monthly Impressions — Last 6 Months</h3>
        </div>
        <div className="chart-wrap" style={{ padding: '28px 24px' }}>
          <Chart maxH={200} />
          <div className="chart-legend">
            <div className="chart-legend-item">
              <div className="chart-legend-dot" style={{ background: 'var(--indigo)' }} />
              Impressions (Cr)
            </div>
            <div className="chart-legend-item">
              <div className="chart-legend-dot" style={{ background: 'var(--teal)' }} />
              Spend (₹L)
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════ */
export function AdvertiserDashboard() {
  const { showToast } = useToast();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const page = VALID_TABS.has(rawTab) ? rawTab : 'overview';

  const [settingsDirty, setSettingsDirty] = useState(false);
  const mediaPlanKey = user?.id ? `ab_advertiser_media_plan_${user.id}` : null;
  const [mediaPlanState, setMediaPlanState] = useState({ loadedKey: null, items: [] });
  const mediaPlan = mediaPlanState.loadedKey === mediaPlanKey ? mediaPlanState.items : [];
  const nextId = useRef(10);

  useEffect(() => {
    if (!mediaPlanKey) return undefined;
    let cancelled = false;
    let loaded = [];
    try {
      const raw = localStorage.getItem(mediaPlanKey);
      const parsed = raw ? JSON.parse(raw) : [];
      loaded = Array.isArray(parsed) ? parsed : [];
    } catch {
      loaded = [];
    }
    Promise.resolve().then(() => {
      if (!cancelled) {
        setMediaPlanState({ loadedKey: mediaPlanKey, items: loaded });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mediaPlanKey]);

  useEffect(() => {
    if (!mediaPlanKey || mediaPlanState.loadedKey !== mediaPlanKey) return;
    try {
      localStorage.setItem(mediaPlanKey, JSON.stringify(mediaPlanState.items));
    } catch {
      // Ignore storage quota/security errors
    }
  }, [mediaPlanKey, mediaPlanState]);

  useEffect(() => {
    if (!settingsDirty) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [settingsDirty]);

  const [campaignBadgeCount, setCampaignBadgeCount] = useState(0);
  const [campaignSummary, setCampaignSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const loadSummary = async () => {
      setSummaryLoading(true);
      try {
        const summary = await advertiserApi.getCampaignSummary?.({ signal: controller.signal });
        if (controller.signal.aborted) return;
        if (summary) {
          setCampaignSummary(summary);
          if (typeof summary.attentionCount === 'number') {
            setCampaignBadgeCount(summary.attentionCount);
          }
        }
      } catch {
        // Non-blocking overview summary load
      } finally {
        if (!controller.signal.aborted) setSummaryLoading(false);
      }
    };
    loadSummary();
    return () => controller.abort();
  }, []);

  const handleSummaryChange = useCallback((summary) => {
    if (summary) {
      setCampaignSummary(summary);
      if (typeof summary.attentionCount === 'number') {
        setCampaignBadgeCount(summary.attentionCount);
      }
    }
  }, []);

  const confirmLeaveIfDirty = useCallback(() => {
    if (!settingsDirty) return true;
    return window.confirm('You have unsaved profile changes. Leave without saving?');
  }, [settingsDirty]);

  const handleNav = useCallback(
    (nextTab) => {
      if (!VALID_TABS.has(nextTab) || nextTab === page) return;
      if (!confirmLeaveIfDirty()) return;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextTab === 'overview') {
            next.delete('tab');
          } else {
            next.set('tab', nextTab);
          }
          return next;
        },
        { replace: true },
      );
    },
    [page, confirmLeaveIfDirty, setSearchParams],
  );

  const addToMP = useCallback(
    (item) => {
      const targetId = item.listingId ?? item.id;
      if (
        mediaPlan.some(
          (m) =>
            (targetId != null && (m.listingId === targetId || m.id === targetId)) ||
            m.name === item.name,
        )
      ) {
        showToast('Already in your media plan!');
        return;
      }
      setMediaPlanState((prev) => ({
        loadedKey: mediaPlanKey ?? prev.loadedKey,
        items: [
          ...(prev.loadedKey === mediaPlanKey ? prev.items : []),
          {
            ...item,
            id: targetId ?? nextId.current++,
            listingId: targetId ?? null,
          },
        ],
      }));
      showToast('Added to Media Plan! Open the builder to review.');
    },
    [mediaPlan, mediaPlanKey, showToast],
  );

  const removeFromMP = useCallback(
    (id) => {
      setMediaPlanState((prev) => ({
        loadedKey: mediaPlanKey ?? prev.loadedKey,
        items: prev.items.filter((i) => i.id !== id),
      }));
      showToast('Removed from media plan.');
    },
    [mediaPlanKey, showToast],
  );

  const pages = useMemo(
    () => ({
      overview: (
        <Overview
          onNav={handleNav}
          mediaPlan={mediaPlan}
          campaignSummary={campaignSummary}
          summaryLoading={summaryLoading}
        />
      ),
      campaigns: <CampaignsPage PageHeader={PageHeader} onSummaryChange={handleSummaryChange} />,
      mediaplan: <MediaPlan mediaPlan={mediaPlan} removeFromMP={removeFromMP} />,
      'browse-dash': <BrowseShortlistPage PageHeader={PageHeader} addToMP={addToMP} />,
      quotes: <Quotes />,
      tenders: <Tenders />,
      analytics: <Analytics />,
      settings: <AdvertiserSettings onDirtyChange={setSettingsDirty} />,
    }),
    [
      mediaPlan,
      campaignSummary,
      summaryLoading,
      handleNav,
      addToMP,
      removeFromMP,
      handleSummaryChange,
    ],
  );

  return (
    <div className="advertiser-dashboard-page">
      <Sidebar
        active={page}
        onNav={handleNav}
        confirmLeave={confirmLeaveIfDirty}
        campaignBadgeCount={campaignBadgeCount}
      />
      <div className="main">
        <Topbar
          title={TITLES[page] || 'Dashboard'}
          onNav={handleNav}
          confirmLeave={confirmLeaveIfDirty}
        />
        {pages[page]}
      </div>
      <Toast />
    </div>
  );
}
