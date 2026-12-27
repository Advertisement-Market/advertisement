import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/context/ToastProvider';
import { useAuth } from '@/context/AuthContext';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import { notificationApi } from '@/features/notification/notificationApi';
import { AdvertiserDashboard } from './AdvertiserDashboard';

vi.mock('@/context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/features/advertiser/advertiserApi', () => ({
  advertiserApi: {
    getDashboardSummary: vi.fn(),
    getCampaignSummary: vi.fn(),
    getCampaigns: vi.fn(),
    getProfile: vi.fn(),
    getSavedBillboards: vi.fn(),
  },
}));

vi.mock('@/features/notification/notificationApi', () => ({
  notificationApi: {
    getNotifications: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
  },
}));

const defaultUser = {
  id: 1,
  firstName: 'Aarav',
  lastName: 'Mehta',
  email: 'aarav@example.com',
  role: 'ADVERTISER',
};

const sampleSummary = {
  companyName: 'Nimbus Foods',
  profileCompleted: true,
  campaignCounts: {
    total: 4,
    draft: 1,
    pendingReview: 1,
    active: 1,
    scheduled: 1,
    completed: 0,
    cancelled: 0,
  },
  savedBillboardsCount: 2,
  activeMarketplaceBillboardsCount: 15,
  recentCampaigns: [
    {
      id: 101,
      title: 'Monsoon Transit Live',
      targetLocation: 'Mumbai',
      startDate: '2026-07-01',
      endDate: '2026-07-31',
      duration: '1 month',
      budgetMinValue: 2,
      budgetMinUnit: 'lakh',
      budgetMaxValue: 5,
      budgetMaxUnit: 'lakh',
      flexibleBudget: false,
      status: 'ACTIVE',
    },
  ],
  recentSavedBillboards: [
    {
      id: 14,
      name: 'BKC LED Screen',
      city: 'Mumbai',
      landmark: 'Jio Drive',
      type: 'LED_DIGITAL',
      widthFt: 40,
      heightFt: 20,
      startPrice: 500000,
      coverPhotoUrl: null,
      saved: true,
    },
  ],
};

function renderDashboard(initialEntry = '/advertisers/dashboard') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <ToastProvider>
        <Routes>
          <Route path="/advertisers/dashboard" element={<AdvertiserDashboard />} />
          <Route path="/advertisers/campaigns/new" element={<div>New Campaign Wizard</div>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('AdvertiserDashboard — Overview, Notifications, MediaPlan & Phase 2', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useAuth.mockReturnValue({ user: defaultUser, logout: vi.fn() });
    advertiserApi.getDashboardSummary.mockResolvedValue(sampleSummary);
    advertiserApi.getCampaignSummary.mockResolvedValue({
      total: 4,
      attentionCount: 2,
      byStatus: {},
    });
    advertiserApi.getCampaigns.mockResolvedValue({
      content: [],
      page: 0,
      totalElements: 0,
      totalPages: 0,
    });
    advertiserApi.getSavedBillboards.mockResolvedValue({
      content: [],
      page: 0,
      totalElements: 0,
      totalPages: 0,
    });
    notificationApi.getNotifications.mockResolvedValue({
      unreadCount: 1,
      notifications: [
        {
          id: 9,
          title: 'Welcome to The AdBasket!',
          message: 'Your campaign brief is ready.',
          tone: 'INDIGO',
          isRead: false,
          targetUrl: '/advertisers/dashboard?tab=campaigns',
          createdAt: new Date().toISOString(),
        },
      ],
    });
    notificationApi.markAsRead.mockResolvedValue();
    notificationApi.markAllAsRead.mockResolvedValue();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders live Overview KPIs, recent items, and zero legacy mock strings', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Monsoon Transit Live')).toBeTruthy();
      expect(screen.getByText('BKC LED Screen')).toBeTruthy();
    });
    expect(screen.getByText('Verified Inventory')).toBeTruthy();
    expect(screen.getByText('15')).toBeTruthy();
    expect(screen.queryByText('4.2Cr')).toBeNull();
  });

  it('shows error + Retry when dashboard summary fails', async () => {
    advertiserApi.getDashboardSummary
      .mockRejectedValueOnce(new Error('Server down'))
      .mockResolvedValueOnce(sampleSummary);

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    await waitFor(() => {
      expect(screen.getByText('Monsoon Transit Live')).toBeTruthy();
    });
  });

  it('persists onboarding dismissal and guards corrupt media plan storage', async () => {
    localStorage.setItem('ab_advertiser_media_plan_1', '{"not":"an array"}');
    renderDashboard();

    await waitFor(() => expect(screen.getByText('Monsoon Transit Live')).toBeTruthy());
    // Corrupt non-array storage falls back safely to empty plan (0 boards)
    expect(screen.getByText('Start adding boards')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(localStorage.getItem('ab_advertiser_onboard_dismissed_1')).toBe('true');
  });

  it('loads Topbar notifications, marks read, and navigates in-page via targetUrl', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /notifications \(1\)/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /notifications \(1\)/i }));
    await waitFor(() => expect(screen.getByText('Welcome to The AdBasket!')).toBeTruthy());

    fireEvent.click(screen.getByText('Welcome to The AdBasket!'));
    await waitFor(() => {
      expect(notificationApi.markAsRead).toHaveBeenCalledWith(9);
      expect(screen.getByRole('heading', { name: 'My Campaigns' })).toBeTruthy();
    });
  });

  it('handles ?tab=campaigns deep link, unknown tab fallback, and Phase 2 coming-soon tabs', async () => {
    const { unmount } = renderDashboard('/advertisers/dashboard?tab=unknown-tab');
    await waitFor(() => expect(screen.getByText('Verified Inventory')).toBeTruthy());
    unmount();

    renderDashboard('/advertisers/dashboard?tab=quotes');
    await waitFor(() => expect(screen.getByText('Coming in Phase 2')).toBeTruthy());
  });
});
