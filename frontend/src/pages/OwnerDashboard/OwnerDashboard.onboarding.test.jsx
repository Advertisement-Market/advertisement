import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { OwnerDashboard } from './OwnerDashboard';
import { AuthContext } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastProvider';
import { ownerListingApi } from '@/features/owner/ownerListingApi';
import { ownerProfileApi } from '@/features/owner/ownerProfileApi';
import { notificationApi } from '@/features/notification/notificationApi';

/**
 * Issue #107: the Overview onboarding checklist is driven by the owner's real account state from
 * GET /api/owner/onboarding — per-step done flags, the "X of 5 done" count, deep-links, and auto-hide
 * once everything is complete.
 */

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.search}</div>;
}

function renderOverview() {
  return render(
    <AuthContext.Provider value={{ user: { id: 1, firstName: 'Ramesh', role: 'OWNER' } }}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/owners/dashboard']}>
          <Routes>
            <Route path="/owners/dashboard" element={<OwnerDashboard />} />
          </Routes>
          <LocationProbe />
        </MemoryRouter>
      </ToastProvider>
    </AuthContext.Provider>,
  );
}

const status = (over = {}) => ({
  accountRegistered: true,
  identityDocsUploaded: false,
  firstListingAdded: true,
  photosUploaded: false,
  availabilityConfigured: false,
  completedSteps: 2,
  totalSteps: 5,
  ...over,
});

const step = (label) => screen.getByText(label).closest('.onboard-step');

describe('OwnerDashboard — onboarding checklist (real account state)', () => {
  beforeEach(() => {
    vi.spyOn(ownerListingApi, 'getListings').mockResolvedValue([]);
    vi.spyOn(notificationApi, 'getNotifications').mockResolvedValue({
      notifications: [],
      unreadCount: 0,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('reflects per-step done state and the real progress count', async () => {
    vi.spyOn(ownerProfileApi, 'getOnboardingStatus').mockResolvedValue(status());
    renderOverview();

    await screen.findByText(/get you earning/i);
    expect(screen.getByText('2 of 5 done')).toBeDefined();

    // Completed steps are marked done and are not actionable.
    expect(step('Register account').classList.contains('done')).toBe(true);
    expect(step('Add first listing').classList.contains('done')).toBe(true);

    // Incomplete steps are not done and are actionable (deep-link).
    expect(step('Upload GST & PAN').classList.contains('done')).toBe(false);
    expect(step('Upload GST & PAN').classList.contains('actionable')).toBe(true);
    expect(step('Set availability calendar').classList.contains('done')).toBe(false);
  });

  it('deep-links an incomplete step to the relevant page', async () => {
    vi.spyOn(ownerProfileApi, 'getOnboardingStatus').mockResolvedValue(status());
    renderOverview();

    await screen.findByText(/get you earning/i);
    fireEvent.click(screen.getByText('Upload photos')); // nav → listings

    await waitFor(() => expect(screen.getByTestId('loc').textContent).toContain('tab=listings'));
  });

  it('auto-hides the card once every step is complete', async () => {
    vi.spyOn(ownerProfileApi, 'getOnboardingStatus').mockResolvedValue(
      status({
        identityDocsUploaded: true,
        photosUploaded: true,
        availabilityConfigured: true,
        completedSteps: 5,
      }),
    );
    renderOverview();

    await screen.findByText('Active Listings'); // Overview is rendered
    await waitFor(() => expect(ownerProfileApi.getOnboardingStatus).toHaveBeenCalled());
    expect(screen.queryByText(/get you earning/i)).toBeNull();
  });

  it('hides the card when dismissed', async () => {
    vi.spyOn(ownerProfileApi, 'getOnboardingStatus').mockResolvedValue(status());
    renderOverview();

    await screen.findByText(/get you earning/i);
    fireEvent.click(screen.getByText('Dismiss'));
    expect(screen.queryByText(/get you earning/i)).toBeNull();
  });
});
