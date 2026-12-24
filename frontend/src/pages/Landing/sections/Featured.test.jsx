import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import { AuthModalContext } from '@/context/AuthModalContext';
import { ToastContext } from '@/context/ToastContext';
import { publicBillboardApi } from '@/features/billboard/publicBillboardApi';
import { Featured } from './Featured';

vi.mock('@/features/billboard/publicBillboardApi', () => ({
  publicBillboardApi: { getFeatured: vi.fn() },
}));

beforeAll(() => {
  // jsdom has no IntersectionObserver; the Reveal wrapper only needs a no-op.
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => publicBillboardApi.getFeatured.mockReset());
afterEach(cleanup);

const BKC = {
  id: 14,
  name: 'Bandra-Kurla Complex LED',
  city: 'Mumbai',
  state: 'Maharashtra',
  landmark: 'Near Jio World Drive',
  type: 'LED_DIGITAL',
  typeOther: null,
  trafficType: 'COMMERCIAL_ZONE',
  widthFt: 40,
  heightFt: 25,
  footfall: '1,20,000/day',
  startPrice: 580000,
  minBookingValue: 1,
  minBookingUnit: 'MONTHS',
  minBookingDays: 30,
  coverPhotoUrl: '/api/media/billboards/14/day.jpg',
  pricingPackages: [],
  availableToday: true,
  featured: true,
  createdAt: '2026-12-01T09:15:00Z',
};

const HIGHWAY = {
  ...BKC,
  id: 15,
  name: 'NH-48 Wakad Unipole',
  city: 'Pune',
  landmark: null,
  type: 'UNIPOLE',
  trafficType: 'HIGHWAY',
  footfall: null,
  startPrice: 140000,
  coverPhotoUrl: null,
  availableToday: false,
  featured: false,
};

function LocationProbe() {
  const { pathname, search } = useLocation();
  return <div data-testid="location">{pathname + search}</div>;
}

function renderFeatured({ user = null } = {}) {
  const modal = { openLogin: vi.fn(), openRegister: vi.fn(), openGate: vi.fn() };
  const toast = { showToast: vi.fn() };
  const utils = render(
    <AuthContext.Provider value={{ user, isAuthenticated: !!user }}>
      <AuthModalContext.Provider value={modal}>
        <ToastContext.Provider value={toast}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route path="/" element={<Featured />} />
              <Route path="*" element={<LocationProbe />} />
            </Routes>
          </MemoryRouter>
        </ToastContext.Provider>
      </AuthModalContext.Provider>
    </AuthContext.Provider>,
  );
  return { ...utils, modal, toast };
}

const cards = (container) => [...container.querySelectorAll('.listing-card:not(.is-skeleton)')];

describe('Featured — data loading', () => {
  it('requests 4 listings with an abort signal and shows skeletons while loading', async () => {
    let resolve;
    publicBillboardApi.getFeatured.mockReturnValue(new Promise((r) => (resolve = r)));
    const { container } = renderFeatured();

    expect(container.querySelectorAll('.listing-card.is-skeleton')).toHaveLength(4);
    expect(container.querySelector('.listings-grid').getAttribute('aria-busy')).toBe('true');
    const [params, config] = publicBillboardApi.getFeatured.mock.calls[0];
    expect(params).toEqual({ limit: 4 });
    expect(config.signal).toBeInstanceOf(AbortSignal);

    resolve([BKC]);
    await waitFor(() => expect(cards(container)).toHaveLength(1));
    expect(container.querySelectorAll('.is-skeleton')).toHaveLength(0);
  });

  it('renders live listing data: name, location, specs, price, availability and badges', async () => {
    publicBillboardApi.getFeatured.mockResolvedValue([BKC, HIGHWAY]);
    const { container } = renderFeatured();
    await waitFor(() => expect(cards(container)).toHaveLength(2));

    const [bkc, highway] = cards(container);
    expect(bkc.querySelector('.lc-name').textContent).toBe('Bandra-Kurla Complex LED');
    expect(bkc.querySelector('.lc-city').textContent).toBe('Mumbai · Near Jio World Drive');
    expect(bkc.querySelector('.lc-specs').textContent).toBe(
      '40 × 25 ft · LED Digital · 1,20,000/day',
    );
    expect(bkc.querySelector('.lc-price').textContent).toBe('₹5.8L');
    expect(bkc.querySelector('.lc-status').textContent).toBe('Available');
    expect(bkc.querySelector('.lc-status').className).toContain('ls-avail');
    expect([...bkc.querySelectorAll('.lc-badge')].map((b) => b.textContent)).toEqual([
      'Featured',
      'Digital',
      'Commercial',
    ]);

    expect(highway.querySelector('.lc-city').textContent).toBe('Pune');
    expect(highway.querySelector('.lc-specs').textContent).toBe('40 × 25 ft · Unipole');
    expect(highway.querySelector('.lc-status').textContent).toBe('Booked');
    expect(highway.querySelector('.lc-status').className).toContain('ls-booked');
    expect([...highway.querySelectorAll('.lc-badge')].map((b) => b.textContent)).toEqual([
      'Highway',
    ]);
  });

  it('links each card to /browse for that listing', async () => {
    publicBillboardApi.getFeatured.mockResolvedValue([BKC]);
    const { container } = renderFeatured();
    await waitFor(() => expect(cards(container)).toHaveLength(1));

    expect(cards(container)[0].getAttribute('href')).toBe('/browse?listingId=14');
    expect(screen.getByRole('link', { name: 'Browse all billboards' }).getAttribute('href')).toBe(
      '/browse',
    );
  });
});

describe('Featured — media', () => {
  it('shows the cover photo, falling back to the illustration if it fails to load', async () => {
    publicBillboardApi.getFeatured.mockResolvedValue([BKC]);
    const { container } = renderFeatured();
    await waitFor(() => expect(cards(container)).toHaveLength(1));

    const img = screen.getByAltText('Bandra-Kurla Complex LED');
    expect(img.getAttribute('src')).toBe('/api/media/billboards/14/day.jpg');
    expect(screen.queryByTestId('listing-art')).toBeNull();

    fireEvent.error(img);
    expect(screen.queryByAltText('Bandra-Kurla Complex LED')).toBeNull();
    expect(screen.getByTestId('listing-art').className).toContain('bg-led');
  });

  it('uses the illustration when the listing has no cover photo', async () => {
    publicBillboardApi.getFeatured.mockResolvedValue([HIGHWAY]);
    const { container } = renderFeatured();
    await waitFor(() => expect(cards(container)).toHaveLength(1));

    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByTestId('listing-art').className).toContain('bg-highway');
  });
});

describe('Featured — empty and error states (no placeholder listings)', () => {
  it('shows an honest empty state with a listing CTA for visitors', async () => {
    publicBillboardApi.getFeatured.mockResolvedValue([]);
    const { container } = renderFeatured();

    await waitFor(() => expect(screen.getByText(/No billboards are live yet/)).toBeTruthy());
    expect(cards(container)).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'List your billboard' }).getAttribute('href')).toBe(
      '/owners/register',
    );
  });

  it('points a signed-in owner at the new-listing form instead of registration', async () => {
    publicBillboardApi.getFeatured.mockResolvedValue([]);
    renderFeatured({ user: { id: 1, firstName: 'Vikram', role: 'OWNER' } });

    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Add a new billboard' }).getAttribute('href')).toBe(
        '/owners/listings/new',
      ),
    );
  });

  it('shows the error with a Retry that refetches', async () => {
    publicBillboardApi.getFeatured
      .mockRejectedValueOnce({ response: { data: { message: 'Service temporarily unavailable' } } })
      .mockResolvedValueOnce([BKC]);
    const { container } = renderFeatured();

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Service temporarily unavailable'),
    );
    expect(cards(container)).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(cards(container)).toHaveLength(1));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(publicBillboardApi.getFeatured).toHaveBeenCalledTimes(2);
  });

  it('ignores a cancelled request instead of showing an error', async () => {
    // Shape of the error axios rejects with when the request's AbortSignal fires.
    const cancelled = Object.assign(new Error('canceled'), {
      name: 'CanceledError',
      code: 'ERR_CANCELED',
    });
    publicBillboardApi.getFeatured.mockRejectedValueOnce(cancelled);
    const { container } = renderFeatured();

    await waitFor(() => expect(publicBillboardApi.getFeatured).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(container.querySelectorAll('.is-skeleton')).toHaveLength(4);
  });
});

describe('Featured — Get Quote is role-aware', () => {
  async function clickGetQuote(user) {
    publicBillboardApi.getFeatured.mockResolvedValue([BKC]);
    const result = renderFeatured({ user });
    await waitFor(() => expect(cards(result.container)).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Get Quote' }));
    return result;
  }

  it('asks an anonymous visitor to register (and does not follow the card link)', async () => {
    const { modal } = await clickGetQuote(null);
    expect(modal.openRegister).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('location')).toBeNull();
  });

  it('takes an advertiser to their dashboard browse tab for this listing', async () => {
    await clickGetQuote({ id: 2, firstName: 'Rohan', role: 'ADVERTISER' });
    expect(screen.getByTestId('location').textContent).toBe(
      '/advertisers/dashboard?tab=browse-dash&listingId=14',
    );
  });

  it('tells an owner that quotes come from an advertiser account', async () => {
    const { toast, modal } = await clickGetQuote({ id: 1, firstName: 'Vikram', role: 'OWNER' });
    expect(toast.showToast).toHaveBeenCalledWith(
      'Quotes are requested from an Advertiser account.',
    );
    expect(modal.openRegister).not.toHaveBeenCalled();
  });

  it('prompts a signed-in user without a role to register as an advertiser', async () => {
    const { modal } = await clickGetQuote({ id: 3, firstName: 'Meera', role: 'MEMBER' });
    expect(modal.openGate).toHaveBeenCalledTimes(1);
  });
});
