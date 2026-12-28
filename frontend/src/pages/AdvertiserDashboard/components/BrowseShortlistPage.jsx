import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import { billboardApi } from '@/features/billboard/billboardApi';
import {
  formatListingMeta,
  formatListingMonthlyPrice,
  getListingCardColor,
} from '@/features/billboard/billboardFormatters';
import { apiErrorMessage } from '@/lib/apiClient';
import { ROUTES } from '@/lib/routes';
import { useToast } from '@/context/ToastContext';
import BillboardDetailDrawer from './BillboardDetailDrawer';

const isAbortError = (err) =>
  err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED';

const normalizePlanItem = (b) => ({
  id: b.id,
  listingId: b.id,
  name: b.name,
  meta: formatListingMeta(b),
  price: formatListingMonthlyPrice(b),
  priceNum: Number(b.startPrice) || 0,
  coverPhotoUrl: b.coverPhotoUrl || null,
  footfall: b.footfall || 0,
  color: getListingCardColor(b),
});

export default function BrowseShortlistPage({ PageHeader, addToMP }) {
  const { showToast } = useToast();
  const [view, setView] = useState('shortlist');

  // Shortlist state
  const [savedItems, setSavedItems] = useState([]);
  const [savedCount, setSavedCount] = useState(0);
  const [savedPage, setSavedPage] = useState(0);
  const [savedTotalPages, setSavedTotalPages] = useState(0);
  const [savedLoading, setSavedLoading] = useState(true);
  const [savedError, setSavedError] = useState('');

  // Discover state
  const [cities, setCities] = useState([]);
  const [types, setTypes] = useState([]);
  const [filters, setFilters] = useState({
    q: '',
    city: '',
    type: '',
    minPrice: '',
    maxPrice: '',
    availableFrom: '',
    availableTo: '',
    sort: 'createdAt,desc',
  });
  const [discoverPage, setDiscoverPage] = useState(0);
  const [discoverData, setDiscoverData] = useState({ content: [], page: 0, totalPages: 0 });
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoverError, setDiscoverError] = useState('');
  const [filterError, setFilterError] = useState('');

  const [savingIds, setSavingIds] = useState(() => new Set());
  const [drawerListing, setDrawerListing] = useState(null);

  const loadShortlist = useCallback(async (pageIndex = 0, signal) => {
    setSavedLoading(true);
    setSavedError('');
    try {
      const res = await advertiserApi.getSavedBillboards({ page: pageIndex, size: 12 }, { signal });
      if (signal?.aborted) return;
      const list = Array.isArray(res?.content) ? res.content : [];
      setSavedItems(list);
      setSavedCount(typeof res?.totalElements === 'number' ? res.totalElements : list.length);
      setSavedPage(res?.page ?? pageIndex);
      setSavedTotalPages(res?.totalPages ?? 0);
    } catch (err) {
      if (!isAbortError(err) && !signal?.aborted) {
        setSavedError(apiErrorMessage(err, 'Could not load saved billboards.'));
      }
    } finally {
      if (!signal?.aborted) setSavedLoading(false);
    }
  }, []);

  const loadLookups = useCallback(async (signal) => {
    try {
      const [cityList, typeList] = await Promise.all([
        billboardApi.getCities({ signal }),
        billboardApi.getBillboardTypes({ signal }),
      ]);
      if (signal?.aborted) return;
      setCities(Array.isArray(cityList) ? cityList : []);
      setTypes(Array.isArray(typeList) ? typeList : []);
    } catch {
      // Non-blocking filter lookup failure
    }
  }, []);

  const loadDiscover = useCallback(
    async (pageIndex = 0, activeFilters = filters, signal) => {
      const min = activeFilters.minPrice !== '' ? Number(activeFilters.minPrice) : null;
      const max = activeFilters.maxPrice !== '' ? Number(activeFilters.maxPrice) : null;
      if ((min !== null && min < 0) || (max !== null && max < 0)) {
        setFilterError('Price values must be non-negative.');
        return;
      }
      if (min !== null && max !== null && min > max) {
        setFilterError('Min price cannot exceed max price.');
        return;
      }
      const hasFrom = Boolean(activeFilters.availableFrom);
      const hasTo = Boolean(activeFilters.availableTo);
      if (hasFrom !== hasTo) {
        setFilterError('Provide both start and end dates for availability filtering.');
        return;
      }
      if (hasFrom && activeFilters.availableFrom > activeFilters.availableTo) {
        setFilterError('Start date cannot be after end date.');
        return;
      }

      setFilterError('');
      setDiscoverLoading(true);
      setDiscoverError('');
      try {
        const res = await billboardApi.getBillboards(
          {
            ...activeFilters,
            page: pageIndex,
            size: 12,
          },
          { signal },
        );
        if (signal?.aborted) return;
        setDiscoverData({
          content: Array.isArray(res?.content) ? res.content : [],
          page: res?.page ?? pageIndex,
          totalPages: res?.totalPages ?? 0,
        });
        setDiscoverPage(res?.page ?? pageIndex);
      } catch (err) {
        if (!isAbortError(err) && !signal?.aborted) {
          setDiscoverError(apiErrorMessage(err, 'Could not load billboards.'));
        }
      } finally {
        if (!signal?.aborted) setDiscoverLoading(false);
      }
    },
    [filters],
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        loadShortlist(0, controller.signal);
      }
    });
    return () => controller.abort();
  }, [loadShortlist]);

  useEffect(() => {
    if (view !== 'discover') return undefined;
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        loadLookups(controller.signal);
        loadDiscover(discoverPage, filters, controller.signal);
      }
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const handleToggleSave = async (item, currentlySaved) => {
    const id = item?.id;
    if (!id || savingIds.has(id)) return;
    setSavingIds((prev) => new Set(prev).add(id));
    try {
      if (currentlySaved) {
        await advertiserApi.unsaveBillboard(id);
        setSavedItems((prev) => prev.filter((s) => s.id !== id));
        setSavedCount((prev) => Math.max(0, prev - 1));
        setDiscoverData((prev) => ({
          ...prev,
          content: prev.content.map((b) => (b.id === id ? { ...b, saved: false } : b)),
        }));
        setDrawerListing((prev) => (prev && prev.id === id ? { ...prev, saved: false } : prev));
        showToast('Removed from shortlist.', 'success');
      } else {
        const savedSummary = await advertiserApi.saveBillboard(id);
        setSavedItems((prev) =>
          prev.some((s) => s.id === id) ? prev : [{ ...savedSummary, saved: true }, ...prev],
        );
        setSavedCount((prev) => (savedItems.some((s) => s.id === id) ? prev : prev + 1));
        setDiscoverData((prev) => ({
          ...prev,
          content: prev.content.map((b) => (b.id === id ? { ...b, saved: true } : b)),
        }));
        setDrawerListing((prev) => (prev && prev.id === id ? { ...prev, saved: true } : prev));
        showToast('Saved to shortlist!', 'success');
      }
    } catch (err) {
      showToast(apiErrorMessage(err, 'Could not update shortlist.'), 'error');
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const renderRow = (b, isShortlistView) => {
    const isBusy = savingIds.has(b.id);
    const isSaved = isShortlistView ? true : Boolean(b.saved);
    return (
      <div className="saved-item" key={b.id}>
        {b.coverPhotoUrl ? (
          <img
            src={b.coverPhotoUrl}
            alt={b.name}
            className="saved-item-icon"
            style={{ objectFit: 'cover' }}
          />
        ) : (
          <div className="saved-item-icon" style={{ background: getListingCardColor(b) }} />
        )}
        <div className="saved-item-info">
          <div className="saved-item-name">{b.name}</div>
          <div className="saved-item-meta">{formatListingMeta(b)}</div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div className="saved-item-price">{formatListingMonthlyPrice(b)}</div>
          <div style={{ fontSize: 11, color: 'var(--ink-faint)', fontWeight: 300 }}>/month</div>
        </div>
        <div style={{ display: 'flex', gap: 6, marginLeft: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={() => setDrawerListing({ id: b.id, saved: isSaved })}
          >
            View
          </button>
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => addToMP(normalizePlanItem(b))}
          >
            + Plan
          </button>
          <button
            type="button"
            className={isSaved ? 'btn-secondary btn-sm' : 'btn-ghost btn-sm'}
            disabled={isBusy}
            onClick={() => handleToggleSave(b, isSaved)}
          >
            {isShortlistView ? 'Remove' : isSaved ? 'Saved' : 'Save'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="page active">
      <PageHeader title="Browse & Shortlist" sub="Your saved billboards and explore new inventory.">
        <Link to={ROUTES.browse} className="btn-primary">
          Open Full Browse →
        </Link>
      </PageHeader>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button
          type="button"
          className={view === 'shortlist' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
          onClick={() => setView('shortlist')}
        >
          Saved Shortlist ({savedCount})
        </button>
        <button
          type="button"
          className={view === 'discover' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
          onClick={() => setView('discover')}
        >
          Discover Billboards
        </button>
      </div>

      {view === 'shortlist' ? (
        <div className="section-card">
          <div className="sc-header">
            <h3>Saved Billboards</h3>
            <span style={{ fontSize: 12.5, color: 'var(--ink-faint)' }}>{savedCount} saved</span>
          </div>

          {savedLoading && (
            <div style={{ padding: 20, fontSize: 13, color: 'var(--ink-faint)' }}>
              Loading saved billboards…
            </div>
          )}

          {!savedLoading && savedError && (
            <div role="alert" style={{ padding: 20, color: '#991b1b', fontSize: 13 }}>
              {savedError}{' '}
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => loadShortlist(savedPage)}
              >
                Retry
              </button>
            </div>
          )}

          {!savedLoading && !savedError && savedItems.length === 0 && (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-faint)' }}>
              <p style={{ marginBottom: 12 }}>You haven’t shortlisted any billboards yet.</p>
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={() => setView('discover')}
              >
                Discover Billboards
              </button>
            </div>
          )}

          {!savedLoading && !savedError && savedItems.map((b) => renderRow(b, true))}

          {savedTotalPages > 1 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 16px',
                borderTop: '1px solid var(--border)',
                fontSize: 13,
              }}
            >
              <button
                type="button"
                className="btn-ghost btn-sm"
                disabled={savedPage <= 0 || savedLoading}
                onClick={() => loadShortlist(savedPage - 1)}
              >
                ← Previous
              </button>
              <span>
                Page {savedPage + 1} of {savedTotalPages}
              </span>
              <button
                type="button"
                className="btn-ghost btn-sm"
                disabled={savedPage + 1 >= savedTotalPages || savedLoading}
                onClick={() => loadShortlist(savedPage + 1)}
              >
                Next →
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="section-card">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadDiscover(0, filters);
            }}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 10,
              padding: 16,
              borderBottom: '1px solid var(--border)',
            }}
          >
            <input
              type="text"
              placeholder="Search name, city, area…"
              aria-label="Search billboards"
              value={filters.q}
              onChange={(e) => setFilters((p) => ({ ...p, q: e.target.value }))}
            />
            <select
              aria-label="Filter by city"
              value={filters.city}
              onChange={(e) => setFilters((p) => ({ ...p, city: e.target.value }))}
            >
              <option value="">All cities</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by type"
              value={filters.type}
              onChange={(e) => setFilters((p) => ({ ...p, type: e.target.value }))}
            >
              <option value="">All types</option>
              {types.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.label}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              placeholder="Min ₹/mo"
              aria-label="Min price"
              value={filters.minPrice}
              onChange={(e) => setFilters((p) => ({ ...p, minPrice: e.target.value }))}
            />
            <input
              type="number"
              min="0"
              placeholder="Max ₹/mo"
              aria-label="Max price"
              value={filters.maxPrice}
              onChange={(e) => setFilters((p) => ({ ...p, maxPrice: e.target.value }))}
            />
            <input
              type="date"
              aria-label="Available from"
              value={filters.availableFrom}
              onChange={(e) => setFilters((p) => ({ ...p, availableFrom: e.target.value }))}
            />
            <input
              type="date"
              aria-label="Available to"
              value={filters.availableTo}
              onChange={(e) => setFilters((p) => ({ ...p, availableTo: e.target.value }))}
            />
            <select
              aria-label="Sort billboards"
              value={filters.sort}
              onChange={(e) => setFilters((p) => ({ ...p, sort: e.target.value }))}
            >
              <option value="createdAt,desc">Newest</option>
              <option value="startPrice,asc">Price: Low to High</option>
              <option value="startPrice,desc">Price: High to Low</option>
              <option value="minBookingDays,asc">Shortest Min Booking</option>
            </select>
            <button type="submit" className="btn-primary btn-sm">
              Apply Filters
            </button>
          </form>

          {filterError && (
            <div role="alert" style={{ padding: '10px 16px', color: '#991b1b', fontSize: 13 }}>
              {filterError}
            </div>
          )}

          {discoverLoading && (
            <div style={{ padding: 20, fontSize: 13, color: 'var(--ink-faint)' }}>
              Searching active billboards…
            </div>
          )}

          {!discoverLoading && discoverError && (
            <div role="alert" style={{ padding: 20, color: '#991b1b', fontSize: 13 }}>
              {discoverError}{' '}
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => loadDiscover(discoverPage, filters)}
              >
                Retry
              </button>
            </div>
          )}

          {!discoverLoading && !discoverError && discoverData.content.length === 0 && (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-faint)' }}>
              No active billboards match your filters.
            </div>
          )}

          {!discoverLoading &&
            !discoverError &&
            discoverData.content.map((b) => renderRow(b, false))}

          {discoverData.totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 16px',
                borderTop: '1px solid var(--border)',
                fontSize: 13,
              }}
            >
              <button
                type="button"
                className="btn-ghost btn-sm"
                disabled={discoverPage <= 0 || discoverLoading}
                onClick={() => loadDiscover(discoverPage - 1, filters)}
              >
                ← Previous
              </button>
              <span>
                Page {discoverPage + 1} of {discoverData.totalPages}
              </span>
              <button
                type="button"
                className="btn-ghost btn-sm"
                disabled={discoverPage + 1 >= discoverData.totalPages || discoverLoading}
                onClick={() => loadDiscover(discoverPage + 1, filters)}
              >
                Next →
              </button>
            </div>
          )}
        </div>
      )}

      <BillboardDetailDrawer
        open={Boolean(drawerListing)}
        listingId={drawerListing?.id}
        initialSaved={Boolean(drawerListing?.saved)}
        saving={drawerListing ? savingIds.has(drawerListing.id) : false}
        onClose={() => setDrawerListing(null)}
        onToggleSave={handleToggleSave}
        onAddToPlan={(item) => addToMP(normalizePlanItem(item))}
      />
    </div>
  );
}
