import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import { ToastContext } from '@/context/ToastContext';
import { ROUTES } from '@/lib/routes';

vi.mock('@/pages/AdvertiserDashboard/AdvertiserDashboard', () => ({
  AdvertiserDashboard: () => <div data-testid="advertiser-dashboard">Advertiser Dashboard</div>,
}));
vi.mock('@/pages/AdvertiserHome/AdvertiserHome', () => ({
  AdvertiserHome: () => <div data-testid="advertiser-home">Advertiser Home</div>,
}));
vi.mock('@/pages/OwnerDashboard/OwnerDashboard', () => ({
  OwnerDashboard: () => <div data-testid="owner-dashboard">Owner Dashboard</div>,
}));

import { AppRoutes } from './AppRoutes';

function renderRoute(user) {
  const showToast = vi.fn();
  render(
    <AuthContext.Provider value={{ user, isAuthenticated: !!user }}>
      <ToastContext.Provider value={{ showToast, message: '', visible: false }}>
        <MemoryRouter initialEntries={[ROUTES.advertiserDashboard]}>
          <AppRoutes />
        </MemoryRouter>
      </ToastContext.Provider>
    </AuthContext.Provider>,
  );
  return { showToast };
}

describe('AppRoutes AdvertiserDashboard protection', () => {
  afterEach(() => cleanup());

  it('redirects unauthenticated users to AdvertiserHome', () => {
    const { showToast } = renderRoute(null);
    expect(screen.queryByTestId('advertiser-dashboard')).toBeNull();
    expect(screen.getByTestId('advertiser-home')).toBeDefined();
    expect(showToast).toHaveBeenCalled();
  });

  it('redirects non-ADVERTISER users away from AdvertiserDashboard', () => {
    renderRoute({ id: 9, firstName: 'Owen', role: 'OWNER' });
    expect(screen.queryByTestId('advertiser-dashboard')).toBeNull();
    expect(screen.getByTestId('owner-dashboard')).toBeDefined();
  });

  it('renders AdvertiserDashboard for ADVERTISER users', () => {
    renderRoute({ id: 42, firstName: 'Aarav', role: 'ADVERTISER' });
    expect(screen.getByTestId('advertiser-dashboard')).toBeDefined();
  });
});
