import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * Behaviour tests for the Owner Profile tab wired to the live profile + notification preference
 * APIs: loading persisted data into the form, saving via PATCH (and refreshing the cached user),
 * and optimistic notification-preference toggles via PUT.
 */

vi.mock('@/features/notification/notificationApi', () => ({
  notificationApi: {
    getNotifications: vi.fn(() => Promise.resolve({ notifications: [], unreadCount: 0 })),
    markAsRead: vi.fn(() => Promise.resolve()),
    markAllAsRead: vi.fn(() => Promise.resolve()),
  },
}));

// Keep the dashboard's listing fetch offline.
vi.mock('@/features/owner/ownerListingApi', () => ({
  ownerListingApi: {
    getListings: vi.fn(() => Promise.resolve([])),
  },
}));

const getProfile = vi.fn();
const updateProfile = vi.fn();
const getNotificationPreferences = vi.fn();
const updateNotificationPreferences = vi.fn();
vi.mock('@/features/owner/ownerProfileApi', () => ({
  ownerProfileApi: {
    getProfile: (...a) => getProfile(...a),
    updateProfile: (...a) => updateProfile(...a),
    getNotificationPreferences: (...a) => getNotificationPreferences(...a),
    updateNotificationPreferences: (...a) => updateNotificationPreferences(...a),
    // Overview mounts first and fetches onboarding status; keep it inert for profile-tab tests.
    getOnboardingStatus: () => Promise.resolve(null),
  },
}));

const updateUserSpy = vi.fn();
const testUser = {
  id: 7,
  firstName: 'Nisha',
  lastName: 'Rao',
  email: 'nisha.rao@example.com',
  phone: '+91 90000 11111',
  role: 'OWNER',
  emailVerified: true,
};
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: testUser,
    isAuthenticated: true,
    logout: vi.fn(),
    updateUser: updateUserSpy,
  }),
}));

import { ToastProvider } from '@/context/ToastProvider';
import { OwnerDashboard } from './OwnerDashboard';

const PROFILE = {
  firstName: 'Nisha',
  lastName: 'Rao',
  email: 'nisha.rao@example.com',
  phone: '+91 90000 11111',
  companyName: 'Apex Media Ltd',
  companyPhone: '+91 22 24567890',
  gstNumber: '27AAPFU0939F1Z5',
  companyRegNumber: 'U74999MH2020PTC000001',
  addressLine1: 'Plot 10, BKC',
  addressLine2: null,
  landmark: null,
  city: 'Mumbai',
  state: 'Maharashtra',
  pincode: '400051',
};

const PREFS = {
  newQuoteRequests: true,
  tenderBoardMatches: true,
  paymentConfirmations: false,
  weeklyDigest: false,
};

function renderProfileTab() {
  render(
    <MemoryRouter>
      <ToastProvider>
        <OwnerDashboard />
      </ToastProvider>
    </MemoryRouter>,
  );
  // Open the avatar menu and go to the Profile tab.
  fireEvent.click(screen.getByLabelText('Account menu'));
  const menu = document.querySelector('.profile-menu');
  fireEvent.click(within(menu).getByText('Profile'));
}

const prefCheckbox = (label) => screen.getByText(label).querySelector('input[type="checkbox"]');

const PREF_LABELS = {
  newQuoteRequests: 'New quote requests',
  tenderBoardMatches: 'Tender board matches',
  paymentConfirmations: 'Payment confirmations',
  weeklyDigest: 'Weekly digest',
};

/**
 * Waits until the persisted PREFS (from the mocked GET) have replaced the component's DEFAULT
 * preferences. The defaults differ from PREFS only in paymentConfirmations (true by default), so a
 * wait on any single other checkbox is already satisfied before the GET resolves — on a slow CI
 * runner the test would then assert against (or toggle from) the defaults. Checking every box in one
 * waitFor only passes once the persisted set is actually applied.
 */
async function waitForPersistedPrefs() {
  await waitFor(() => {
    expect(getNotificationPreferences).toHaveBeenCalledTimes(1);
    for (const [key, label] of Object.entries(PREF_LABELS)) {
      expect(prefCheckbox(label).checked).toBe(PREFS[key]);
    }
  });
}

describe('OwnerDashboard — Profile tab API wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getProfile.mockResolvedValue(PROFILE);
    updateProfile.mockImplementation((payload) =>
      Promise.resolve({
        ...PROFILE,
        ...payload,
        email: PROFILE.email,
        gstNumber: PROFILE.gstNumber,
      }),
    );
    getNotificationPreferences.mockResolvedValue(PREFS);
    updateNotificationPreferences.mockImplementation((payload) => Promise.resolve(payload));
  });

  it('loads the persisted profile into the form fields', async () => {
    renderProfileTab();
    await waitFor(() => expect(screen.getByDisplayValue('Apex Media Ltd')).toBeDefined());
    expect(screen.getByDisplayValue('27AAPFU0939F1Z5')).toBeDefined();
    expect(screen.getByDisplayValue('Mumbai')).toBeDefined();
  });

  it('marks email and GST as read-only', async () => {
    renderProfileTab();
    await waitFor(() => expect(screen.getByDisplayValue('Apex Media Ltd')).toBeDefined());
    expect(screen.getByDisplayValue('nisha.rao@example.com')).toHaveProperty('readOnly', true);
    expect(screen.getByDisplayValue('27AAPFU0939F1Z5')).toHaveProperty('readOnly', true);
  });

  it('saves edited fields via PATCH and refreshes the cached user', async () => {
    renderProfileTab();
    await waitFor(() => expect(screen.getByDisplayValue('Apex Media Ltd')).toBeDefined());

    fireEvent.change(screen.getByPlaceholderText('Add your business name'), {
      target: { value: 'Apex Outdoor Advertising' },
    });
    fireEvent.change(screen.getByPlaceholderText('Add your city'), {
      target: { value: 'Pune' },
    });
    fireEvent.click(screen.getByText('Save Changes'));

    await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1));
    expect(updateProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: 'Nisha',
        companyName: 'Apex Outdoor Advertising',
        city: 'Pune',
      }),
    );
    // email/gst are never part of the update payload.
    const payload = updateProfile.mock.calls[0][0];
    expect(payload).not.toHaveProperty('email');
    expect(payload).not.toHaveProperty('gstNumber');

    await waitFor(() =>
      expect(updateUserSpy).toHaveBeenCalledWith(
        expect.objectContaining({ firstName: 'Nisha', lastName: 'Rao' }),
      ),
    );
    expect(screen.getByText('Profile saved successfully!')).toBeDefined();
  });

  it('surfaces an error toast when the profile save fails', async () => {
    updateProfile.mockRejectedValueOnce({ response: { data: { message: 'City is required.' } } });
    renderProfileTab();
    await waitFor(() => expect(screen.getByDisplayValue('Apex Media Ltd')).toBeDefined());

    fireEvent.click(screen.getByText('Save Changes'));

    await waitFor(() => expect(screen.getByText('City is required.')).toBeDefined());
    expect(updateUserSpy).not.toHaveBeenCalled();
  });

  it('reflects persisted notification preferences', async () => {
    renderProfileTab();
    // The default (pre-load) state has paymentConfirmations: true; it must flip to the persisted false.
    await waitForPersistedPrefs();
    expect(prefCheckbox('New quote requests').checked).toBe(true);
    expect(prefCheckbox('Payment confirmations').checked).toBe(false);
    expect(prefCheckbox('Weekly digest').checked).toBe(false);
  });

  it('persists a notification toggle via PUT with the full preference set', async () => {
    renderProfileTab();
    await waitFor(() => expect(prefCheckbox('Weekly digest').checked).toBe(false));

    fireEvent.click(prefCheckbox('Weekly digest'));

    expect(prefCheckbox('Weekly digest').checked).toBe(true); // optimistic
    await waitFor(() => expect(updateNotificationPreferences).toHaveBeenCalledTimes(1));
    expect(updateNotificationPreferences).toHaveBeenCalledWith({
      newQuoteRequests: true,
      tenderBoardMatches: true,
      paymentConfirmations: false,
      weeklyDigest: true,
    });
  });

  it('rolls back an optimistic toggle when the PUT fails', async () => {
    updateNotificationPreferences.mockRejectedValueOnce({
      response: { data: { message: 'Failed to save.' } },
    });
    renderProfileTab();
    await waitFor(() => expect(prefCheckbox('Weekly digest').checked).toBe(false));

    fireEvent.click(prefCheckbox('Weekly digest'));
    expect(prefCheckbox('Weekly digest').checked).toBe(true); // optimistic on

    await waitFor(() => expect(prefCheckbox('Weekly digest').checked).toBe(false)); // rolled back
    expect(screen.getByText('Failed to save.')).toBeDefined();
  });

  it('ignores a superseded toggle response that resolves out of order', async () => {
    // Hold both PUTs open so we control their resolution order.
    const deferreds = [];
    updateNotificationPreferences.mockImplementation(
      (payload) => new Promise((resolve) => deferreds.push({ resolve, payload })),
    );
    renderProfileTab();
    await waitFor(() => expect(prefCheckbox('Weekly digest').checked).toBe(false));

    // Two toggles on different keys → two concurrent PUTs (seq 1, then seq 2). Await the re-render
    // after each click so the second toggle reads the updated state (matching discrete user events),
    // instead of relying on React flush timing between two synchronous clicks.
    fireEvent.click(prefCheckbox('Weekly digest')); // seq 1: weeklyDigest -> true
    await waitFor(() => expect(prefCheckbox('Weekly digest').checked).toBe(true));
    expect(deferreds).toHaveLength(1);

    fireEvent.click(prefCheckbox('Payment confirmations')); // seq 2: paymentConfirmations -> true
    await waitFor(() => expect(prefCheckbox('Payment confirmations').checked).toBe(true));
    expect(deferreds).toHaveLength(2);
    // seq 1's payload carries the newer weeklyDigest:true but the older paymentConfirmations:false.
    expect(deferreds[0].payload).toMatchObject({ weeklyDigest: true, paymentConfirmations: false });
    expect(deferreds[1].payload).toMatchObject({ weeklyDigest: true, paymentConfirmations: true });

    // Resolve the LATEST request first; its server state is applied.
    await act(async () => {
      deferreds[1].resolve(deferreds[1].payload);
    });
    expect(prefCheckbox('Payment confirmations').checked).toBe(true);
    expect(prefCheckbox('Weekly digest').checked).toBe(true);

    // Now resolve the STALE first request. Its payload has paymentConfirmations:false, so if it were
    // applied it would clobber the newer toggle — the seq guard must drop it. Flush its continuation
    // with act() so any erroneous state update would have landed before we assert.
    await act(async () => {
      deferreds[0].resolve(deferreds[0].payload);
    });
    expect(prefCheckbox('Weekly digest').checked).toBe(true);
    expect(prefCheckbox('Payment confirmations').checked).toBe(true);
  });
});
