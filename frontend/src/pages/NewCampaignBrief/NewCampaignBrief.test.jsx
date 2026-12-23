import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import { NewCampaignBrief } from './NewCampaignBrief';

vi.mock('@/features/advertiser/advertiserApi', () => ({
  advertiserApi: {
    getCampaign: vi.fn(),
    createCampaign: vi.fn(),
    updateCampaign: vi.fn(),
    getCampaignMedia: vi.fn(() => Promise.resolve([])),
    uploadCampaignMedia: vi.fn(),
    deleteCampaignMedia: vi.fn(),
  },
}));

const SAMPLE_DRAFT = {
  id: 42,
  title: 'Monsoon Radio Push',
  description: '',
  targetAudience: '',
  targetLocation: '',
  startDate: null,
  endDate: null,
  duration: null,
  budgetMinValue: null,
  budgetMinUnit: null,
  budgetMaxValue: null,
  budgetMaxUnit: null,
  flexibleBudget: false,
  quotationsRequired: null,
  agencyPreferences: [],
  status: 'DRAFT',
  version: 1,
};

const SAMPLE_SCHEDULED = {
  id: 12,
  title: 'Diwali Billboard Campaign',
  description: 'High-impact LED presence across Mumbai',
  trafficType: 'CITY_URBAN',
  trafficTypeOther: null,
  audienceType: 'COMMUTERS',
  audienceTypeOther: null,
  targetAudience: 'Traffic: CITY_URBAN · Audience: COMMUTERS',
  coverageScope: 'CITY',
  targetStates: ['Maharashtra'],
  targetCities: ['Mumbai', 'Pune'],
  targetAreaNote: null,
  targetLocation: 'Mumbai, Pune',
  startDate: '2026-11-01',
  endDate: '2026-11-30',
  duration: '1 month',
  budgetMinValue: 2,
  budgetMinUnit: 'lakh',
  budgetMaxValue: 5,
  budgetMaxUnit: 'lakh',
  flexibleBudget: true,
  quotationsRequired: '5',
  agencyPreferences: ['verified'],
  status: 'SCHEDULED',
  version: 2,
};

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/advertisers/campaigns/new" element={<NewCampaignBrief />} />
        <Route path="/advertisers/campaigns/:id/edit" element={<NewCampaignBrief />} />
        <Route path="/advertisers/dashboard" element={<div>Dashboard Campaigns</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('NewCampaignBrief', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
  });

  it('saves a title-only draft with exact normalized payload', async () => {
    advertiserApi.createCampaign.mockResolvedValue({
      id: 99,
      title: 'Quick Draft',
      status: 'DRAFT',
      version: 0,
    });

    renderAt('/advertisers/campaigns/new');

    fireEvent.change(screen.getByLabelText(/project title/i), {
      target: { value: '  Quick Draft  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save as draft/i }));

    await waitFor(() => {
      expect(advertiserApi.createCampaign).toHaveBeenCalledWith({
        title: 'Quick Draft',
        description: null,
        trafficType: null,
        trafficTypeOther: null,
        audienceType: null,
        audienceTypeOther: null,
        targetAudience: null,
        coverageScope: 'CITY',
        targetStates: [],
        targetCities: [],
        targetAreaNote: null,
        targetLocation: null,
        startDate: null,
        endDate: null,
        duration: null,
        budgetMinValue: null,
        budgetMinUnit: null,
        budgetMaxValue: null,
        budgetMaxUnit: null,
        flexibleBudget: false,
        quotationsRequired: null,
        agencyPreferences: [],
        submit: false,
      });
    });

    expect(await screen.findByText(/draft/i, { selector: 'h1' })).toBeTruthy();
  });

  it('submits a full campaign across Step 1 and Step 2', async () => {
    advertiserApi.createCampaign.mockResolvedValue({
      id: 100,
      title: 'Metro Launch',
      status: 'PENDING_REVIEW',
      version: 0,
    });

    renderAt('/advertisers/campaigns/new');

    fireEvent.change(screen.getByLabelText(/project title/i), {
      target: { value: 'Metro Launch' },
    });
    fireEvent.change(screen.getByLabelText(/project description/i), {
      target: { value: 'Train wraps across key lines' },
    });
    fireEvent.change(screen.getByLabelText(/preferred area type/i), {
      target: { value: 'CITY_URBAN' },
    });
    fireEvent.change(screen.getByLabelText(/audience type/i), {
      target: { value: 'OTHER' },
    });
    fireEvent.change(screen.getByPlaceholderText('Describe'), {
      target: { value: 'Office commuters' },
    });
    fireEvent.click(screen.getByText('Select state(s)'));
    fireEvent.click(screen.getByText('Maharashtra'));
    fireEvent.change(screen.getByLabelText(/select city from state/i), {
      target: { value: 'Mumbai' },
    });
    expect(screen.getByRole('button', { name: 'Remove Mumbai' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/expected start date/i), {
      target: { value: '2026-11-01' },
    });
    fireEvent.change(screen.getByLabelText(/expected end date/i), {
      target: { value: '2026-11-30' },
    });
    const durationSelect = screen.getByLabelText(/project duration/i);
    expect(durationSelect.value).toBe('1 month');
    expect(durationSelect.disabled).toBe(true);
    expect(screen.getByText(/auto-filled from dates \(30 days\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /continue to budget/i }));

    fireEvent.change(screen.getByLabelText(/minimum budget$/i), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/maximum budget$/i), { target: { value: '5' } });
    expect(screen.getByText(/₹2,00,000 – ₹5,00,000/)).toBeTruthy();
    fireEvent.click(screen.getByText('5 Agencies'));
    fireEvent.click(screen.getByText('Verified Agencies Only'));
    fireEvent.click(screen.getByText('Open to All'));
    fireEvent.click(screen.getByRole('button', { name: /submit campaign/i }));

    await waitFor(() => {
      expect(advertiserApi.createCampaign).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Metro Launch',
          budgetMinValue: 2,
          budgetMaxValue: 5,
          quotationsRequired: '5',
          agencyPreferences: ['open'],
          submit: true,
        }),
      );
    });
  });

  it('hides Save as Draft and shows re-review notice when editing a SCHEDULED campaign', async () => {
    advertiserApi.getCampaign.mockResolvedValue(SAMPLE_SCHEDULED);
    renderAt('/advertisers/campaigns/12/edit');

    expect(await screen.findByDisplayValue('Diwali Billboard Campaign')).toBeTruthy();
    expect(screen.getByText(/will send it back to/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /save as draft/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /continue to budget/i }));
    expect(screen.getByRole('button', { name: /save changes/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /save as draft/i })).toBeNull();
  });

  it('blocks editing non-editable campaigns loaded directly by URL', async () => {
    advertiserApi.getCampaign.mockResolvedValue({ ...SAMPLE_SCHEDULED, status: 'ACTIVE' });
    renderAt('/advertisers/campaigns/12/edit');

    expect(await screen.findByText(/campaign cannot be edited/i)).toBeTruthy();
    expect(screen.getByText('Live')).toBeTruthy();
  });

  it('handles 409 CAMPAIGN_VERSION_CONFLICT with confirmed Reload Latest', async () => {
    advertiserApi.getCampaign.mockResolvedValueOnce(SAMPLE_SCHEDULED).mockResolvedValueOnce({
      ...SAMPLE_SCHEDULED,
      title: 'Server Updated Title',
      version: 3,
    });
    advertiserApi.updateCampaign
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: {
            errorCode: 'CAMPAIGN_VERSION_CONFLICT',
            message: 'Version conflict',
          },
        },
      })
      .mockResolvedValueOnce({
        ...SAMPLE_SCHEDULED,
        title: 'Server Updated Title',
        status: 'PENDING_REVIEW',
        version: 4,
      });

    renderAt('/advertisers/campaigns/12/edit');
    await screen.findByDisplayValue('Diwali Billboard Campaign');

    fireEvent.click(screen.getByRole('button', { name: /continue to budget/i }));
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByText(/updated in another session/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /reload latest/i }));

    expect(window.confirm).toHaveBeenCalled();
    await waitFor(() => {
      expect(advertiserApi.getCampaign).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole('button', { name: /reload latest/i })).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(advertiserApi.updateCampaign).toHaveBeenNthCalledWith(
        2,
        '12',
        expect.objectContaining({
          title: 'Server Updated Title',
          version: 3,
        }),
      );
    });
  });

  it('maps 400 server fieldErrors and jumps back to Step 1', async () => {
    advertiserApi.getCampaign.mockResolvedValue(SAMPLE_DRAFT);
    advertiserApi.updateCampaign.mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          message: 'Validation failed',
          fieldErrors: {
            title: 'Title violates policy.',
          },
        },
      },
    });

    renderAt('/advertisers/campaigns/42/edit');
    await screen.findByDisplayValue('Monsoon Radio Push');

    fireEvent.click(screen.getByRole('button', { name: /continue to budget/i }));
    fireEvent.click(screen.getByRole('button', { name: /save as draft/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Title violates policy.').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByDisplayValue('Monsoon Radio Push')).toBeTruthy();
  });

  it('prompts before discarding unsaved changes on Cancel', async () => {
    window.confirm.mockReturnValue(false);
    renderAt('/advertisers/campaigns/new');

    fireEvent.change(screen.getByLabelText(/project title/i), {
      target: { value: 'Unsaved Draft' },
    });
    fireEvent.click(screen.getByRole('link', { name: /cancel/i }));

    expect(window.confirm).toHaveBeenCalled();
    expect(screen.getByDisplayValue('Unsaved Draft')).toBeTruthy();
  });
});
