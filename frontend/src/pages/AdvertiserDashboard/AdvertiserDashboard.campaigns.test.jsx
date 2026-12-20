import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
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
    <MemoryRouter>
      <ToastProvider>
        <CampaignsPage PageHeader={TestHeader} onSummaryChange={onSummaryChange} />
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

  it('allows saving a draft with title only', async () => {
    advertiserApi.createCampaign.mockResolvedValue({
      id: 99,
      title: 'Quick Draft',
      status: 'DRAFT',
      version: 0,
    });
    renderPage();
    await screen.findByText('Diwali Billboard Campaign');

    fireEvent.click(screen.getByRole('button', { name: /\+ new campaign/i }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/project title/i), {
      target: { value: 'Quick Draft' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: /save as draft/i }));
    await waitFor(() => {
      expect(advertiserApi.createCampaign).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Quick Draft', submit: false }),
      );
    });
  });

  it('warns when editing a SCHEDULED brief, sends version, and refreshes on 409 conflict', async () => {
    advertiserApi.updateCampaign.mockRejectedValueOnce({
      response: { status: 409, data: { message: 'Version conflict' } },
    });
    advertiserApi.getCampaign
      .mockResolvedValueOnce(SAMPLE_DETAIL)
      .mockResolvedValueOnce({ ...SAMPLE_DETAIL, version: 3 });

    renderPage();
    fireEvent.click(await screen.findByText('Diwali Billboard Campaign'));
    fireEvent.click(await screen.findByRole('button', { name: /edit brief/i }));

    expect(screen.getByText(/will send it back to/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(advertiserApi.updateCampaign).toHaveBeenCalledWith(
        12,
        expect.objectContaining({ version: 2 }),
      );
    });
    await waitFor(() => {
      expect(advertiserApi.getCampaign).toHaveBeenCalledTimes(2);
    });
  });
});
