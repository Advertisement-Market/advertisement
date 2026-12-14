import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/context/ToastProvider';
import { AdvertiserDashboard } from './AdvertiserDashboard';

const logoutSpy = vi.fn();
const navigateSpy = vi.fn();

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useNavigate: () => navigateSpy };
});

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 42,
      firstName: 'Aarav',
      lastName: 'Mehta',
      email: 'founder@nimbusfoods.in',
      role: 'ADVERTISER',
    },
    logout: logoutSpy,
    updateUser: vi.fn(),
  }),
}));

vi.mock('@/features/advertiser/advertiserApi', () => ({
  advertiserApi: {
    getProfile: vi.fn(() =>
      Promise.resolve({
        userId: 42,
        accountEmail: 'founder@nimbusfoods.in',
        firstName: 'Aarav',
        lastName: 'Mehta',
        phone: '9876543210',
        companyName: 'Nimbus Foods',
        businessType: 'Corporate',
        website: '',
        gstNumber: '',
        panNumber: '',
        contactDesignation: 'Director',
        contactEmail: 'contact@nimbusfoods.in',
        industries: ['FMCG'],
        address: {
          line1: 'Plot 42',
          line2: '',
          landmark: '',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
        },
      }),
    ),
    updateProfile: vi.fn(),
    getBusinessTypes: vi.fn(() => Promise.resolve([])),
    getIndustries: vi.fn(() => Promise.resolve([])),
  },
}));

describe('AdvertiserDashboard navigation and dirty guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('opens settings via ?tab=settings and Topbar Profile menu, and handles Logout', async () => {
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/advertisers/dashboard?tab=settings']}>
          <AdvertiserDashboard />
        </MemoryRouter>
      </ToastProvider>,
    );

    expect(await screen.findByLabelText(/Account Email/i)).toBeDefined();

    // Open account menu and click Logout
    fireEvent.click(screen.getByRole('button', { name: /Account menu/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Logout/i }));
    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy).toHaveBeenCalled();
  });

  it('guards tab switch, Back to Home, Logout, and beforeunload when settings are dirty', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/advertisers/dashboard?tab=settings']}>
          <AdvertiserDashboard />
        </MemoryRouter>
      </ToastProvider>,
    );

    const firstNameInput = await screen.findByLabelText(/First Name/i);
    fireEvent.change(firstNameInput, { target: { value: 'Rohan' } });

    // beforeunload should call preventDefault when dirty
    const unloadEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unloadEvent);
    expect(unloadEvent.defaultPrevented).toBe(true);

    // Tab switch blocked when confirm returns false
    fireEvent.click(screen.getByRole('button', { name: /Overview/i }));
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText(/First Name/i)).toBeDefined();

    // Back to Home blocked when confirm returns false
    const backLink = screen.getByRole('link', { name: /Back to Home/i });
    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    backLink.dispatchEvent(clickEvent);
    expect(confirmSpy).toHaveBeenCalledTimes(2);
    expect(clickEvent.defaultPrevented).toBe(true);

    // Logout blocked when confirm returns false
    fireEvent.click(screen.getByRole('button', { name: /Account menu/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Logout/i }));
    expect(confirmSpy).toHaveBeenCalledTimes(3);
    expect(logoutSpy).not.toHaveBeenCalled();

    // Allow navigation when confirm returns true
    confirmSpy.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: /Overview/i }));
    await waitFor(() => expect(screen.queryByLabelText(/Account Email/i)).toBeNull());
  });
});
