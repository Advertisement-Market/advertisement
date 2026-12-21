import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { ROUTES, withQuery } from '@/lib/routes';
import { apiErrorMessage } from '@/lib/apiClient';
import { Reveal } from '@/components/ui/Reveal';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { useAuthModal } from '@/context/AuthModalContext';
import { useToast } from '@/context/ToastContext';
import { publicBillboardApi } from '@/features/billboard/publicBillboardApi';
import {
  formatBillboardType,
  formatListingMonthlyPrice,
  getListingVisualMeta,
} from '@/features/billboard/billboardFormatters';

const FEATURED_LIMIT = 4;

const isCancelled = (err) =>
  err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED';

function ListingArt({ bg }) {
  const common = {
    width: 38,
    height: 38,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'rgba(255,255,255,0.35)',
    strokeWidth: 1.2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  };
  const art = {
    city: (
      <svg {...common}>
        <rect x="3" y="9" width="5" height="12" />
        <rect x="9" y="5" width="6" height="16" />
        <rect x="17" y="11" width="4" height="10" />
        <line x1="1" y1="21" x2="23" y2="21" />
      </svg>
    ),
    led: (
      <svg {...common}>
        <line x1="9" y1="18" x2="15" y2="18" />
        <line x1="10" y1="22" x2="14" y2="22" />
        <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
      </svg>
    ),
    highway: (
      <svg {...common}>
        <path d="M3 17l3-10 3 5 3-8 3 8 3-5 3 10" />
        <line x1="3" y1="21" x2="21" y2="21" />
      </svg>
    ),
    metro: (
      <svg {...common}>
        <rect x="5" y="2" width="14" height="20" rx="2" />
        <path d="M12 18h.01M9 6h6M9 10h6M9 14h3" />
      </svg>
    ),
  };
  return art[bg] ?? null;
}

/** Cover photo when the owner uploaded one; falls back to the illustrated art if it is missing or fails to load. */
function ListingMedia({ listing, bg }) {
  const [failed, setFailed] = useState(false);
  if (listing.coverPhotoUrl && !failed) {
    return (
      <img
        className="lc-img-photo"
        src={listing.coverPhotoUrl}
        alt={listing.name}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <div className={cn('lc-img-bg', `bg-${bg}`)} data-testid="listing-art">
      <ListingArt bg={bg} />
    </div>
  );
}

function specsLine(listing) {
  const parts = [];
  if (listing.widthFt && listing.heightFt)
    parts.push(`${listing.widthFt} × ${listing.heightFt} ft`);
  const type = formatBillboardType(listing.type, listing.typeOther);
  if (type) parts.push(type);
  if (listing.footfall) parts.push(listing.footfall);
  return parts.join(' · ');
}

function cityLine(listing) {
  return [listing.city, listing.landmark].filter(Boolean).join(' · ');
}

function SkeletonCard() {
  return (
    <div className="listing-card is-skeleton" aria-hidden="true">
      <div className="lc-skel lc-skel-img" />
      <div className="lc-body">
        <div className="lc-skel lc-skel-line" style={{ width: '40%' }} />
        <div className="lc-skel lc-skel-line" style={{ width: '80%' }} />
        <div className="lc-skel lc-skel-line" style={{ width: '60%' }} />
      </div>
    </div>
  );
}

/**
 * HomePage "Featured This Week" (issue #96): live ACTIVE listings from
 * `GET /api/billboards/featured` — admin-featured first, then newest. Never falls back to
 * placeholder listings: loading shows skeletons, an empty result shows an honest empty state,
 * and a failure shows the error with a Retry button.
 */
export function Featured() {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { openRegister, openGate } = useAuthModal();
  const { showToast } = useToast();

  const [state, setState] = useState({ status: 'loading', listings: [], error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    publicBillboardApi
      .getFeatured({ limit: FEATURED_LIMIT }, { signal: controller.signal })
      .then((data) => {
        setState({ status: 'ready', listings: Array.isArray(data) ? data : [], error: null });
      })
      .catch((err) => {
        if (isCancelled(err)) return;
        setState({
          status: 'error',
          listings: [],
          error: apiErrorMessage(err, 'We couldn’t load featured billboards right now.'),
        });
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = () => {
    setState({ status: 'loading', listings: [], error: null });
    setAttempt((n) => n + 1);
  };

  const requestQuote = (e, listing) => {
    // The button sits inside the card link; don't also follow the card.
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      openRegister();
    } else if (user?.role === 'ADVERTISER') {
      navigate(
        withQuery(ROUTES.advertiserDashboard, { tab: 'browse-dash', listingId: listing.id }),
      );
    } else if (user?.role === 'OWNER' || user?.role === 'AGENCY') {
      showToast('Quotes are requested from an Advertiser account.');
    } else {
      // Signed in but no marketplace role yet: prompt to register as an advertiser.
      openGate();
    }
  };

  const listYourBillboard =
    user?.role === 'OWNER'
      ? { label: 'Add a new billboard', to: ROUTES.newBillboardListing }
      : { label: 'List your billboard', to: ROUTES.ownerRegister };

  return (
    <section className="featured-section">
      <div className="section-header-split">
        <div>
          <span className="section-eyebrow">Featured This Week</span>
          <h2
            className="section-heading"
            style={{ fontSize: 'clamp(26px,3.5vw,40px)', marginBottom: 0 }}
          >
            Top billboard spaces.
          </h2>
        </div>
        <Button variant="ghost" to={ROUTES.browse}>
          Browse all billboards
        </Button>
      </div>

      <div className="listings-grid" aria-busy={state.status === 'loading'}>
        {state.status === 'loading' &&
          Array.from({ length: FEATURED_LIMIT }, (_, i) => <SkeletonCard key={i} />)}

        {state.status === 'error' && (
          <div className="featured-state is-error" role="alert">
            <span>{state.error}</span>
            <button type="button" className="lc-btn" onClick={retry}>
              Retry
            </button>
          </div>
        )}

        {state.status === 'ready' && state.listings.length === 0 && (
          <div className="featured-state">
            <span>No billboards are live yet — new listings appear here once approved.</span>
            <Button variant="ghost" to={listYourBillboard.to}>
              {listYourBillboard.label}
            </Button>
          </div>
        )}

        {state.status === 'ready' &&
          state.listings.map((listing, i) => {
            const { bg, badges } = getListingVisualMeta(listing);
            return (
              <Reveal
                as={Link}
                to={withQuery(ROUTES.browse, { listingId: listing.id })}
                className="listing-card"
                index={i}
                key={listing.id}
              >
                <div className="lc-img">
                  <ListingMedia listing={listing} bg={bg} />
                  {badges.length > 0 && (
                    <div className="lc-badges">
                      {badges.map((badge) => (
                        <span className={cn('lc-badge', badge.cls)} key={badge.label}>
                          {badge.label}
                        </span>
                      ))}
                    </div>
                  )}
                  <span
                    className={cn('lc-status', listing.availableToday ? 'ls-avail' : 'ls-booked')}
                  >
                    {listing.availableToday ? 'Available' : 'Booked'}
                  </span>
                </div>
                <div className="lc-body">
                  <div className="lc-city">{cityLine(listing)}</div>
                  <div className="lc-name">{listing.name}</div>
                  <div className="lc-specs">{specsLine(listing)}</div>
                  <div className="lc-foot">
                    <div>
                      <div className="lc-price">{formatListingMonthlyPrice(listing)}</div>
                      <div className="lc-price-sub">per month</div>
                    </div>
                    <button
                      type="button"
                      className="lc-btn"
                      onClick={(e) => requestQuote(e, listing)}
                    >
                      Get Quote
                    </button>
                  </div>
                </div>
              </Reveal>
            );
          })}
      </div>
    </section>
  );
}
