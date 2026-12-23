import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/context/ToastProvider';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import { AdvertiserDashboard } from './AdvertiserDashboard';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      firstName: 'Aarav',
      lastName: 'Mehta',
      email: 'aarav@example.com',
      role: 'ADVERTISER',
    },
    logout: vi.fn(),
  }),
}));

vi.mock('@/features/advertiser/advertiserApi', () => ({
  advertiserApi: {
    getCampaignSummary: vi.fn(),
    getCampaigns: vi.fn(),
    getProfile: vi.fn(),
  },
}));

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

describe('AdvertiserDashboard — Overview Active Campaigns wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    advertiserApi.getCampaignSummary.mockResolvedValue({
      total: 4,
      attentionCount: 2,
      byStatus: { ACTIVE: 1, PENDING_REVIEW: 1, SCHEDULED: 1, DRAFT: 1 },
    });
    advertiserApi.getCampaigns.mockResolvedValue({
      content: [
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
          budgetMinAmount: 200000,
          budgetMaxAmount: 500000,
          flexibleBudget: true,
          quotationsRequired: '5',
          status: 'ACTIVE',
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders live campaign counts and rows from the backend', async () => {
    renderDashboard();

    expect(await screen.findByText('Monsoon Transit Live')).toBeTruthy();
    expect(screen.getByText('₹2L – ₹5L')).toBeTruthy();
    expect(screen.getByText('1 in review · 1 scheduled')).toBeTruthy();
    expect(advertiserApi.getCampaigns).toHaveBeenCalledWith(
      { page: 0, size: 5, sort: 'updatedAt,desc' },
      expect.any(Object),
    );
  });

  it('shows empty state with + New Campaign link when no campaigns exist', async () => {
    advertiserApi.getCampaignSummary.mockResolvedValueOnce({
      total: 0,
      attentionCount: 0,
      byStatus: {},
    });
    advertiserApi.getCampaigns.mockResolvedValueOnce({
      content: [],
      page: 0,
      size: 5,
      totalElements: 0,
      totalPages: 0,
    });

    renderDashboard();
    expect(await screen.findByText('No campaign briefs yet.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /\+ new campaign/i }));
    expect(await screen.findByText('New Campaign Wizard')).toBeTruthy();
  });

  it('shows error state and retries fetching campaigns', async () => {
    advertiserApi.getCampaigns
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({
        content: [
          {
            id: 202,
            title: 'Recovered Campaign',
            status: 'SCHEDULED',
            quotationsRequired: '3',
          },
        ],
        page: 0,
        size: 5,
        totalElements: 1,
        totalPages: 1,
      });

    renderDashboard();
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('Recovered Campaign')).toBeTruthy();
  });

  it('navigates to the campaigns tab when clicking a campaign row', async () => {
    renderDashboard();
    fireEvent.click(await screen.findByText('Monsoon Transit Live'));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Campaigns' })).toBeTruthy();
    });
  });
});
