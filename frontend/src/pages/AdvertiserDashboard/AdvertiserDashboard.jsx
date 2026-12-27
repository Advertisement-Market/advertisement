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
import { apiErrorMessage } from '@/lib/apiClient';
import { AdvertiserSettings } from './AdvertiserSettings';
import CampaignsPage from './components/CampaignsPage';
import BrowseShortlistPage from './components/BrowseShortlistPage';
import OverviewPage from './components/OverviewPage';
import Phase2ComingSoon from './components/Phase2ComingSoon';
import { NAV } from './data';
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
const displayName = (user) =>
  [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Advertiser';
const initialsOf = (user) =>
  ((user?.firstName?.[0] || '') + (user?.lastName?.[0] || '')).toUpperCase() || 'A';

/* ── Sidebar ── */
function Sidebar({ active, onNav, confirmLeave, campaignBadgeCount, savedBadgeCount }) {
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
                  : it.page === 'browse-dash'
                    ? savedBadgeCount > 0
                      ? String(savedBadgeCount)
                      : null
                    : null;
              return (
                <button
                  key={it.page}
                  className={cn('sb-item', active === it.page && 'active')}
                  onClick={() => onNav(it.page)}
                >
                  {it.icon}
                  {it.label}
                  {it.soon && <span className="sb-badge-soon">Soon</span>}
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
  const total = mediaPlan.reduce((s, i) => s + (Number(i.priceNum) || 0), 0);
  const cities = new Set(mediaPlan.map((i) => i.name.split('·')[1]?.trim()));
  const totalFoot = mediaPlan.reduce((s, i) => s + i.footfall, 0);
  return (
    <div className="page active">
      <PageHeader
        title="Media Plan Builder"
        sub="Combine multiple billboards into one unified campaign plan with total reach and cost."
      >
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-ghost" disabled title="Coming in Phase 2">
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
                    {i.coverPhotoUrl ? (
                      <img
                        src={i.coverPhotoUrl}
                        alt={i.name}
                        className="mp-item-icon"
                        style={{ objectFit: 'cover' }}
                      />
                    ) : (
                      <div className="mp-item-icon" style={{ background: i.color }} />
                    )}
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
  const mediaPlan = useMemo(
    () => (mediaPlanState.loadedKey === mediaPlanKey ? mediaPlanState.items : []),
    [mediaPlanState, mediaPlanKey],
  );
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

  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');

  const loadDashboardSummary = useCallback(async (signal) => {
    setDashboardLoading(true);
    setDashboardError('');
    try {
      const summary = await advertiserApi.getDashboardSummary?.({ signal });
      if (signal?.aborted) return;
      if (summary) setDashboardSummary(summary);
    } catch (err) {
      if (
        err?.name === 'CanceledError' ||
        err?.name === 'AbortError' ||
        err?.code === 'ERR_CANCELED' ||
        signal?.aborted
      ) {
        return;
      }
      setDashboardError(apiErrorMessage(err, 'Could not load dashboard summary.'));
    } finally {
      if (!signal?.aborted) setDashboardLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) loadDashboardSummary(controller.signal);
    });
    return () => controller.abort();
  }, [loadDashboardSummary]);

  const handleSummaryChange = useCallback(() => {
    loadDashboardSummary();
  }, [loadDashboardSummary]);

  const campaignBadgeCount = dashboardSummary?.campaignCounts?.total ?? 0;
  const savedBadgeCount = dashboardSummary?.savedBillboardsCount ?? 0;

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
        <OverviewPage
          PageHeader={PageHeader}
          user={user}
          onNav={handleNav}
          mediaPlan={mediaPlan}
          dashboardSummary={dashboardSummary}
          dashboardLoading={dashboardLoading}
          dashboardError={dashboardError}
          onRetrySummary={() => loadDashboardSummary()}
          onAddToPlan={addToMP}
        />
      ),
      campaigns: <CampaignsPage PageHeader={PageHeader} onSummaryChange={handleSummaryChange} />,
      mediaplan: <MediaPlan mediaPlan={mediaPlan} removeFromMP={removeFromMP} />,
      'browse-dash': (
        <BrowseShortlistPage
          PageHeader={PageHeader}
          addToMP={addToMP}
          onShortlistChange={handleSummaryChange}
        />
      ),
      quotes: (
        <Phase2ComingSoon
          title="Quotes & Proposals"
          description="Compare, negotiate, and approve agency proposals directly inside your dashboard."
          onNav={handleNav}
        />
      ),
      tenders: (
        <Phase2ComingSoon
          title="My Tenders"
          description="Publish multi-city tenders and collect structured competitive bids from verified agencies."
          onNav={handleNav}
        />
      ),
      analytics: (
        <Phase2ComingSoon
          title="Analytics & ROI"
          description="Track impressions, reach, spend pacing, and campaign performance across cities."
          onNav={handleNav}
        />
      ),
      settings: <AdvertiserSettings onDirtyChange={setSettingsDirty} />,
    }),
    [
      mediaPlan,
      user,
      dashboardSummary,
      dashboardLoading,
      dashboardError,
      loadDashboardSummary,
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
        savedBadgeCount={savedBadgeCount}
      />
      <div className="main">
        <Topbar
          title={page === 'overview' ? 'Overview' : ''}
          onNav={handleNav}
          confirmLeave={confirmLeaveIfDirty}
        />
        {pages[page]}
      </div>
      <Toast />
    </div>
  );
}
