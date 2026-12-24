import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import { AuthModalContext } from '@/context/AuthModalContext';
import { DEFAULT_BILLBOARD_TYPES } from '@/features/billboard/billboardTypes';
import { lovApi } from '@/features/lov/lovApi';
import { Hero } from './Hero';
import { budgetToPriceRange, buildBillboardTypeOptions } from './searchOptions';

vi.mock('@/features/lov/lovApi', () => ({
  lovApi: { getBillboardTypes: vi.fn() },
}));

// jsdom has no IntersectionObserver; the hero stat counters only need a no-op.
beforeAll(() => {
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  lovApi.getBillboardTypes.mockReset();
});

afterEach(cleanup);

/** Renders the current URL so a test can assert where the search navigated. */
function BrowseProbe() {
  const { pathname, search } = useLocation();
  return <div data-testid="browse-url">{pathname + search}</div>;
}

function renderHero() {
  const utils = render(
    <AuthContext.Provider value={{ user: null, isAuthenticated: false }}>
      <AuthModalContext.Provider value={{ openLogin: vi.fn(), openRegister: vi.fn() }}>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<Hero />} />
            <Route path="/browse" element={<BrowseProbe />} />
          </Routes>
        </MemoryRouter>
      </AuthModalContext.Provider>
    </AuthContext.Provider>,
  );
  const typeSelect = () => utils.container.querySelector('select[name="searchType"]');
  const optionValues = () => [...typeSelect().options].map((o) => o.value);
  return { ...utils, typeSelect, optionValues };
}

const href = (el) => el.getAttribute('href');

describe('Hero billboard type dropdown', () => {
  it('uses canonical codes from GET /api/lov/billboard-types', async () => {
    lovApi.getBillboardTypes.mockResolvedValue([
      { code: 'STATIC_HOARDING', label: 'Static Hoarding' },
      { code: 'KIOSK', label: 'Kiosk' },
      { code: 'DIGITAL_SCREEN', label: 'Digital Screen' },
    ]);
    const { optionValues } = renderHero();

    await waitFor(() =>
      expect(optionValues()).toEqual(['', 'STATIC_HOARDING', 'KIOSK', 'DIGITAL_SCREEN']),
    );
    expect(lovApi.getBillboardTypes).toHaveBeenCalledTimes(1);
  });

  it('falls back to the shared default types when the lookup fails', async () => {
    lovApi.getBillboardTypes.mockRejectedValue(new Error('Network Error'));
    const { optionValues } = renderHero();

    await waitFor(() => expect(lovApi.getBillboardTypes).toHaveBeenCalled());
    expect(optionValues()).toEqual(['', ...DEFAULT_BILLBOARD_TYPES.map((t) => t.code)]);
  });

  it('never offers the non-existent "Building Wrap" format', async () => {
    lovApi.getBillboardTypes.mockResolvedValue(DEFAULT_BILLBOARD_TYPES);
    const { typeSelect } = renderHero();

    await waitFor(() => expect(lovApi.getBillboardTypes).toHaveBeenCalled());
    const labels = [...typeSelect().options].map((o) => o.textContent);
    expect(labels).not.toContain('Building Wrap');
    expect(labels).toContain('Kiosk');
    expect(labels).toContain('Digital Screen');
  });
});

describe('Hero billboard search navigation', () => {
  it('sends city, canonical type and numeric price bounds to /browse', async () => {
    lovApi.getBillboardTypes.mockResolvedValue(DEFAULT_BILLBOARD_TYPES);
    const { container } = renderHero();
    await waitFor(() => expect(lovApi.getBillboardTypes).toHaveBeenCalled());

    fireEvent.change(screen.getByPlaceholderText('Mumbai, Delhi, Bengaluru…'), {
      target: { value: 'Pune' },
    });
    fireEvent.change(container.querySelector('select[name="searchType"]'), {
      target: { value: 'LED_DIGITAL' },
    });
    fireEvent.change(container.querySelector('select[name="searchBudget"]'), {
      target: { value: '50000-200000' },
    });
    fireEvent.click(container.querySelector('.search-btn'));

    expect(screen.getByTestId('browse-url').textContent).toBe(
      '/browse?city=Pune&type=LED_DIGITAL&minPrice=50000&maxPrice=200000',
    );
  });

  it('omits empty filters entirely', async () => {
    lovApi.getBillboardTypes.mockResolvedValue(DEFAULT_BILLBOARD_TYPES);
    const { container } = renderHero();
    await waitFor(() => expect(lovApi.getBillboardTypes).toHaveBeenCalled());

    fireEvent.click(container.querySelector('.search-btn'));

    expect(screen.getByTestId('browse-url').textContent).toBe('/browse');
  });
});

describe('Hero quick pills', () => {
  it('emit valid backend params and drop the non-existent Premium tier', async () => {
    lovApi.getBillboardTypes.mockResolvedValue(DEFAULT_BILLBOARD_TYPES);
    renderHero();
    await waitFor(() => expect(lovApi.getBillboardTypes).toHaveBeenCalled());

    expect(href(screen.getByRole('link', { name: 'LED Digital' }))).toBe(
      '/browse?type=LED_DIGITAL',
    );
    expect(href(screen.getByRole('link', { name: 'Highway' }))).toBe('/browse?trafficType=HIGHWAY');
    expect(href(screen.getByRole('link', { name: 'Unipole' }))).toBe('/browse?type=UNIPOLE');
    expect(screen.queryByRole('link', { name: 'Premium' })).toBeNull();
    const allHrefs = screen.getAllByRole('link').map(href);
    expect(allHrefs.some((h) => h?.includes('tier='))).toBe(false);
  });
});

describe('budgetToPriceRange', () => {
  it.each([
    ['', {}],
    [undefined, {}],
    ['0-50000', { maxPrice: '50000' }],
    ['50000-200000', { minPrice: '50000', maxPrice: '200000' }],
    ['5000000-', { minPrice: '5000000' }],
  ])('parses %j', (value, expected) => {
    expect(budgetToPriceRange(value)).toEqual(expected);
  });
});

describe('buildBillboardTypeOptions', () => {
  it('prepends "All formats" and gives unknown codes a fallback icon', () => {
    const options = buildBillboardTypeOptions([{ code: 'NEW_FORMAT', label: 'New Format' }]);
    expect(options.map((o) => o.value)).toEqual(['', 'NEW_FORMAT']);
    expect(options[1].label).toBe('New Format');
    expect(options[1].icon).toBeTruthy();
  });
});
