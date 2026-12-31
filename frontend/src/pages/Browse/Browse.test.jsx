import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import { AuthModalContext } from '@/context/AuthModalContext';
import { ToastContext } from '@/context/ToastContext';
import { Browse } from './Browse';
import { BILLBOARDS } from './browseData';

vi.mock('@/features/auth/AuthModal', () => ({ AuthModal: () => null }));
vi.mock('@/components/ui/Toast', () => ({ Toast: () => null }));

afterEach(cleanup);

const renderBrowse = () =>
  render(
    <AuthContext.Provider value={{ isAuthenticated: false, user: null, logout: vi.fn() }}>
      <AuthModalContext.Provider value={{ openLogin: vi.fn(), openRegister: vi.fn() }}>
        <ToastContext.Provider value={{ showToast: vi.fn() }}>
          <MemoryRouter>
            <Browse />
          </MemoryRouter>
        </ToastContext.Provider>
      </AuthModalContext.Provider>
    </AuthContext.Provider>,
  );

const cards = (container) => container.querySelectorAll('.listing-card');
const bookedCards = (container) => container.querySelectorAll('.card-status.cs-booked');

describe('Browse availability filter', () => {
  it('shows available and booked billboards while the checkbox is unticked', () => {
    const { container } = renderBrowse();

    expect(screen.getByRole('checkbox', { name: 'Availability' }).checked).toBe(false);
    expect(cards(container)).toHaveLength(BILLBOARDS.length);
    expect(bookedCards(container).length).toBeGreaterThan(0);
  });

  it('shows only available billboards when ticked, and all of them again when unticked', () => {
    const { container } = renderBrowse();
    const checkbox = screen.getByRole('checkbox', { name: 'Availability' });

    fireEvent.click(checkbox);
    expect(cards(container)).toHaveLength(BILLBOARDS.filter((b) => b.available).length);
    expect(bookedCards(container)).toHaveLength(0);

    fireEvent.click(checkbox);
    expect(cards(container)).toHaveLength(BILLBOARDS.length);
  });

  it('is cleared by Reset all', () => {
    renderBrowse();
    const checkbox = screen.getByRole('checkbox', { name: 'Availability' });

    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: 'Reset all' }));

    expect(checkbox.checked).toBe(false);
  });
});

describe('Browse filter panel', () => {
  it('collapses and expands, keeping the filters that were set', () => {
    const { container } = renderBrowse();
    const panel = container.querySelector('#browse-filters');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Availability' }));
    const filteredCount = cards(container).length;

    const toggle = screen.getByRole('button', { name: 'Collapse filters' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(toggle);

    expect(panel.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(cards(container)).toHaveLength(filteredCount);

    fireEvent.click(screen.getByRole('button', { name: 'Expand filters' }));
    expect(panel.hidden).toBe(false);
    expect(screen.getByRole('checkbox', { name: 'Availability' }).checked).toBe(true);
  });
});

describe('Browse monthly budget', () => {
  // The Budget dropdown and the filter panel each render a min and a max input.
  const inputs = (label) => screen.getAllByRole('textbox', { name: label });

  it.each([
    ['-500', '500'],
    ['-', ''],
    ['1e5', '15'],
    ['1,00,000', '100000'],
    ['2500.75', '2500'],
  ])('turns %s into "%s" in every budget input', (typed, expected) => {
    renderBrowse();

    ['Minimum monthly budget', 'Maximum monthly budget'].forEach((label) => {
      expect(inputs(label)).toHaveLength(2);
      inputs(label).forEach((_, i) => {
        fireEvent.change(inputs(label)[i], { target: { value: '9' } });
        fireEvent.change(inputs(label)[i], { target: { value: typed } });
        inputs(label).forEach((input) => expect(input.value).toBe(expected));
      });
    });
  });

  it('still filters by the amounts entered', () => {
    const { container } = renderBrowse();

    fireEvent.change(inputs('Minimum monthly budget')[0], { target: { value: '200000' } });
    fireEvent.change(inputs('Maximum monthly budget')[0], { target: { value: '400000' } });

    const expected = BILLBOARDS.filter((b) => b.priceNum >= 200000 && b.priceNum <= 400000);
    expect(expected.length).toBeGreaterThan(0);
    expect(cards(container)).toHaveLength(expected.length);
  });
});
