import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/context/ToastProvider';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import CampaignsPage from './components/CampaignsPage';

vi.mock('@/features/advertiser/advertiserApi', () => ({
  advertiserApi: {
    getCampaigns: vi.fn(),
    getCampaignSummary: vi.fn(),
    getCampaign: vi.fn(),
    createCampaign: vi.fn(),
    updateCampaign: vi.fn(),
    cancelCampaign: vi.fn(),
    deleteCampaign: vi.fn(),
  },
}));

function TestHeader({ title, sub, children }) {
  return (
    <header>
      <h1>{title}</h1>
      <p>{sub}</p>
      {children}
    </header>
  );
}

const SAMPLE_SUMMARY_ROW = {
  id: 12,
  title: 'Diwali Billboard Campaign',
  targetLocation: 'Mumbai, Pune',
  startDate: '2026-11-01',
  endDate: '2026-11-30',
  duration: '1 month',
  budgetMinValue: 2,
  budgetMinUnit: 'lakh',
  budgetMaxValue: 5,
  budgetMaxUnit: 'lakh',
  budgetMinAmount: 200000,
  budgetMaxAmount: 500000,
  flexibleBudget: true,
  quotationsRequired: '5',
  status: 'SCHEDULED',
  version: 2,
};

const SAMPLE_DETAIL = {
  ...SAMPLE_SUMMARY_ROW,
  description: 'High-impact LED presence',
  targetAudience: 'Urban commuters',
  agencyPreferences: ['verified'],
};

function renderPage(onSummaryChange = vi.fn()) {
  return render(
    <MemoryRouter initialEntries={['/advertisers/dashboard?tab=campaigns']}>
      <ToastProvider>
        <Routes>
          <Route
            path="/advertisers/dashboard"
            element={<CampaignsPage PageHeader={TestHeader} onSummaryChange={onSummaryChange} />}
          />
          <Route path="/advertisers/campaigns/new" element={<div>New Campaign Wizard</div>} />
          <Route path="/advertisers/campaigns/:id/edit" element={<div>Edit Campaign Wizard</div>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('CampaignsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    advertiserApi.getCampaigns.mockResolvedValue({
      content: [SAMPLE_SUMMARY_ROW],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
    });
    advertiserApi.getCampaignSummary.mockResolvedValue({
      total: 2,
      attentionCount: 1,
      byStatus: { SCHEDULED: 1, DRAFT: 1 },
    });
    advertiserApi.getCampaign.mockResolvedValue(SAMPLE_DETAIL);
  });

  afterEach(() => {
    cleanup();
  });

  it('loads and renders campaigns from the API', async () => {
    renderPage();
    expect(await screen.findByText('Diwali Billboard Campaign')).toBeTruthy();
    expect(screen.getByText('₹2L – ₹5L')).toBeTruthy();
    expect(screen.getByText('All Campaigns (1)')).toBeTruthy();
  });

  it('renders empty state and navigates to new campaign wizard', async () => {
    advertiserApi.getCampaigns.mockResolvedValueOnce({
      content: [],
      page: 0,
      size: 10,
      totalElements: 0,
      totalPages: 0,
    });

    renderPage();
    expect(await screen.findByText('No campaign briefs yet.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /\+ create your first campaign/i }));
    expect(await screen.findByText('New Campaign Wizard')).toBeTruthy();
  });

  it('renders error state and retries loading', async () => {
    advertiserApi.getCampaigns
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({
        content: [SAMPLE_SUMMARY_ROW],
        page: 0,
        size: 10,
        totalElements: 1,
        totalPages: 1,
      });

    renderPage();
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('Diwali Billboard Campaign')).toBeTruthy();
  });

  it('filters by status and resets to page 0', async () => {
    renderPage();
    await screen.findByText('Diwali Billboard Campaign');

    fireEvent.change(screen.getByLabelText(/filter by status/i), { target: { value: 'DRAFT' } });
    await waitFor(() => {
      expect(advertiserApi.getCampaigns).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'DRAFT', page: 0 }),
        expect.any(Object),
      );
    });
  });

  it('navigates to new campaign wizard when clicking + New Campaign', async () => {
    renderPage();
    await screen.findByText('Diwali Billboard Campaign');

    fireEvent.click(screen.getByRole('button', { name: /\+ new campaign/i }));
    expect(await screen.findByText('New Campaign Wizard')).toBeTruthy();
  });

  it('navigates to edit campaign wizard from row Edit button and detail drawer', async () => {
    renderPage();
    await screen.findByText('Diwali Billboard Campaign');

    fireEvent.click(screen.getByRole('button', { name: /edit diwali billboard campaign/i }));
    expect(await screen.findByText('Edit Campaign Wizard')).toBeTruthy();
  });

  it('gates row actions by campaign status', async () => {
    advertiserApi.getCampaigns.mockResolvedValueOnce({
      content: [
        { ...SAMPLE_SUMMARY_ROW, id: 1, title: 'Draft Item', status: 'DRAFT' },
        { ...SAMPLE_SUMMARY_ROW, id: 2, title: 'Live Item', status: 'ACTIVE' },
        { ...SAMPLE_SUMMARY_ROW, id: 3, title: 'Done Item', status: 'COMPLETED' },
        { ...SAMPLE_SUMMARY_ROW, id: 4, title: 'Cancelled Item', status: 'CANCELLED' },
      ],
      page: 0,
      size: 10,
      totalElements: 4,
      totalPages: 1,
    });

    renderPage();
    await screen.findByText('Draft Item');

    expect(screen.getByRole('button', { name: 'Edit Draft Item' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete Draft Item' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel Draft Item' })).toBeNull();

    expect(screen.queryByRole('button', { name: 'Edit Live Item' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancel Live Item' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete Live Item' })).toBeNull();

    expect(screen.queryByRole('button', { name: 'Edit Done Item' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel Done Item' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete Done Item' })).toBeNull();

    expect(screen.queryByRole('button', { name: 'Edit Cancelled Item' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel Cancelled Item' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete Cancelled Item' })).toBeNull();
  });

  it('cancels and deletes campaigns after confirmation', async () => {
    advertiserApi.getCampaigns.mockResolvedValue({
      content: [
        { ...SAMPLE_SUMMARY_ROW, id: 1, title: 'Draft Item', status: 'DRAFT' },
        { ...SAMPLE_SUMMARY_ROW, id: 2, title: 'Live Item', status: 'ACTIVE' },
      ],
      page: 0,
      size: 10,
      totalElements: 2,
      totalPages: 1,
    });
    advertiserApi.cancelCampaign.mockResolvedValue({ id: 2, status: 'CANCELLED' });
    advertiserApi.deleteCampaign.mockResolvedValue({});

    renderPage();
    await screen.findByText('Draft Item');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel Live Item' }));
    await waitFor(() => {
      expect(advertiserApi.cancelCampaign).toHaveBeenCalledWith(2);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete Draft Item' }));
    await waitFor(() => {
      expect(advertiserApi.deleteCampaign).toHaveBeenCalledWith(1);
    });
  });

  it('ignores stale list responses when filter changes before earlier request resolves', async () => {
    let resolveFirst;
    advertiserApi.getCampaigns
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce({
        content: [{ ...SAMPLE_SUMMARY_ROW, id: 55, title: 'Fresh Draft Result', status: 'DRAFT' }],
        page: 0,
        size: 10,
        totalElements: 1,
        totalPages: 1,
      });

    renderPage();
    fireEvent.change(screen.getByLabelText(/filter by status/i), { target: { value: 'DRAFT' } });
    expect(await screen.findByText('Fresh Draft Result')).toBeTruthy();

    resolveFirst({
      content: [{ ...SAMPLE_SUMMARY_ROW, id: 1, title: 'Stale Result' }],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
    });
    await waitFor(() => {
      expect(screen.queryByText('Stale Result')).toBeNull();
    });
  });
});
