import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import { AuthModalContext } from '@/context/AuthModalContext';
import { ToastContext } from '@/context/ToastContext';
import { ROUTES } from '@/lib/routes';
import { Portals } from './Portals';
import { Hero } from './Hero';
import { CtaDark } from './CtaDark';
import { MarketplaceSplit } from './MarketplaceSplit';

// jsdom has no IntersectionObserver; the scroll-reveal/counter hooks only need
// a no-op observer to mount.
beforeAll(() => {
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(cleanup);

const href = (el) => el.getAttribute('href');

const OWNER = { id: 1, firstName: 'Vikram', lastName: 'Kumar', role: 'OWNER' };
const ADVERTISER = { id: 2, firstName: 'Rohan', lastName: 'Kapoor', role: 'ADVERTISER' };
// Signed in, but without a marketplace role yet (no dashboard).
const MEMBER = { id: 3, firstName: 'Meera', lastName: null, role: 'MEMBER' };

function renderWith(ui, user = null) {
  const modal = { openLogin: vi.fn(), openRegister: vi.fn(), openGate: vi.fn() };
  render(
    <AuthContext.Provider value={{ user, isAuthenticated: !!user }}>
      <AuthModalContext.Provider value={modal}>
        <ToastContext.Provider value={{ showToast: vi.fn() }}>
          <MemoryRouter>{ui}</MemoryRouter>
        </ToastContext.Provider>
      </AuthModalContext.Provider>
    </AuthContext.Provider>,
  );
  return modal;
}

describe('Portals — owner card CTA', () => {
  it('sends anonymous visitors to owner registration', () => {
    renderWith(<Portals />);
    expect(href(screen.getByRole('link', { name: 'List your billboard' }))).toBe(
      ROUTES.ownerRegister,
    );
    expect(screen.queryByRole('link', { name: 'Add a new billboard' })).toBeNull();
  });

  it('sends a signed-in owner straight to the new-listing form, not the wizard', () => {
    renderWith(<Portals />, OWNER);
    expect(href(screen.getByRole('link', { name: 'Add a new billboard' }))).toBe(
      ROUTES.newBillboardListing,
    );
    expect(screen.queryByRole('link', { name: 'List your billboard' })).toBeNull();
  });

  it('leaves the owner CTA unchanged for non-owner roles', () => {
    renderWith(<Portals />, ADVERTISER);
    expect(href(screen.getByRole('link', { name: 'List your billboard' }))).toBe(
      ROUTES.ownerRegister,
    );
  });

  it('states the real 20-listing cap instead of "unlimited"', () => {
    renderWith(<Portals />);
    expect(screen.getByText('List up to 20 billboards with photos & video')).toBeTruthy();
    expect(screen.queryByText(/unlimited billboards/i)).toBeNull();
  });
});

describe('Hero — sign-in line', () => {
  it('prompts anonymous visitors to sign in', () => {
    const modal = renderWith(<Hero />);
    const link = screen.getByText('Sign in to your dashboard');
    link.click();
    expect(modal.openLogin).toHaveBeenCalledTimes(1);
  });

  it('links a signed-in user with a role to their dashboard', () => {
    renderWith(<Hero />, OWNER);
    expect(screen.getByText(/Signed in as Vikram/)).toBeTruthy();
    expect(href(screen.getByRole('link', { name: /Go to your dashboard/ }))).toBe(
      ROUTES.ownerDashboard,
    );
    expect(screen.queryByText('Sign in to your dashboard')).toBeNull();
  });

  it('sends a signed-in user without a dashboard to browse instead', () => {
    renderWith(<Hero />, MEMBER);
    expect(href(screen.getByRole('link', { name: /Browse billboards →/ }))).toBe(ROUTES.browse);
    expect(screen.queryByText('Sign in to your dashboard')).toBeNull();
  });
});

describe('CtaDark — account button', () => {
  it('offers account creation to anonymous visitors', () => {
    const modal = renderWith(<CtaDark />);
    screen.getByRole('button', { name: 'Create Free Account' }).click();
    expect(modal.openRegister).toHaveBeenCalledTimes(1);
  });

  it('shows Open Dashboard instead for a signed-in user with a role', () => {
    renderWith(<CtaDark />, ADVERTISER);
    expect(href(screen.getByRole('link', { name: 'Open Dashboard' }))).toBe(
      ROUTES.advertiserDashboard,
    );
    expect(screen.queryByRole('button', { name: 'Create Free Account' })).toBeNull();
  });

  it('never offers to create a second account to a signed-in user', () => {
    renderWith(<CtaDark />, MEMBER);
    expect(screen.queryByRole('button', { name: 'Create Free Account' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Open Dashboard' })).toBeNull();
  });
});

describe('MarketplaceSplit — Bid as Owner', () => {
  const bidAsOwner = () => screen.getByRole('link', { name: 'Bid as Owner' });

  it('routes anonymous visitors to the owner marketing page', () => {
    renderWith(<MarketplaceSplit />);
    expect(href(bidAsOwner())).toBe(ROUTES.owners);
  });

  it('routes a signed-in owner to their dashboard', () => {
    renderWith(<MarketplaceSplit />, OWNER);
    expect(href(bidAsOwner())).toBe(ROUTES.ownerDashboard);
  });
});
