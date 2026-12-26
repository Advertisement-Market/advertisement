import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/context/ToastProvider';
import { Toast } from '@/components/ui/Toast/Toast';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import { billboardApi } from '@/features/billboard/billboardApi';
import { availabilityApi } from '@/features/availability/availabilityApi';
import BrowseShortlistPage from './components/BrowseShortlistPage';

vi.mock('@/features/advertiser/advertiserApi', () => ({
  advertiserApi: {
    getSavedBillboards: vi.fn(),
    saveBillboard: vi.fn(),
    unsaveBillboard: vi.fn(),
  },
}));

vi.mock('@/features/billboard/billboardApi', () => ({
  billboardApi: {
    getBillboards: vi.fn(),
    getBillboard: vi.fn(),
    getCities: vi.fn(),
    getBillboardTypes: vi.fn(),
  },
}));

vi.mock('@/features/availability/availabilityApi', () => ({
  availabilityApi: {
    getPublicAvailability: vi.fn(),
  },
}));

const PageHeader = ({ title, sub, children }) => (
  <div>
    <h1>{title}</h1>
    <p>{sub}</p>
    {children}
  </div>
);

const sampleBillboard = {
  id: 14,
  name: 'BKC LED Screen',
  city: 'Mumbai',
  landmark: 'Jio World Drive',
  type: 'LED_DIGITAL',
  widthFt: 40,
  heightFt: 20,
  startPrice: 500000,
  coverPhotoUrl: null,
  saved: false,
};

function renderPage(addToMP = vi.fn()) {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <BrowseShortlistPage PageHeader={PageHeader} addToMP={addToMP} />
        <Toast />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('BrowseShortlistPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    billboardApi.getCities.mockResolvedValue(['Mumbai', 'Pune']);
    billboardApi.getBillboardTypes.mockResolvedValue([
      { code: 'LED_DIGITAL', label: 'LED Digital' },
    ]);
    availabilityApi.getPublicAvailability.mockResolvedValue([]);
  });

  it('shows empty state with Discover CTA and loads discover filters', async () => {
    advertiserApi.getSavedBillboards.mockResolvedValue({
      content: [],
      page: 0,
      totalElements: 0,
      totalPages: 0,
    });
    billboardApi.getBillboards.mockResolvedValue({
      content: [sampleBillboard],
      page: 0,
      totalElements: 1,
      totalPages: 1,
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/haven’t shortlisted any billboards yet/i)).toBeTruthy();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /discover billboards/i })[0]);

    await waitFor(() => {
      expect(screen.getByText('BKC LED Screen')).toBeTruthy();
    });
    expect(billboardApi.getCities).toHaveBeenCalledTimes(1);
    expect(billboardApi.getBillboards).toHaveBeenCalledTimes(1);
  });

  it('shows error state with Retry on shortlist fetch failure', async () => {
    advertiserApi.getSavedBillboards
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({
        content: [{ ...sampleBillboard, saved: true }],
        page: 0,
        totalElements: 1,
        totalPages: 1,
      });

    renderPage();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText('BKC LED Screen')).toBeTruthy();
    });
  });

  it('validates inverted price range before calling API and syncs save/remove', async () => {
    advertiserApi.getSavedBillboards.mockResolvedValue({
      content: [],
      page: 0,
      totalElements: 0,
      totalPages: 0,
    });
    billboardApi.getBillboards.mockResolvedValue({
      content: [sampleBillboard],
      page: 0,
      totalElements: 1,
      totalPages: 1,
    });
    advertiserApi.saveBillboard.mockResolvedValue({ ...sampleBillboard, saved: true });
    advertiserApi.unsaveBillboard.mockResolvedValue();

    renderPage();
    await waitFor(() => expect(advertiserApi.getSavedBillboards).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getAllByRole('button', { name: /discover billboards/i })[0]);
    await waitFor(() => expect(screen.getByText('BKC LED Screen')).toBeTruthy());

    // Inverted price range
    fireEvent.change(screen.getByLabelText(/min price/i), { target: { value: '500000' } });
    fireEvent.change(screen.getByLabelText(/max price/i), { target: { value: '100000' } });
    fireEvent.click(screen.getByRole('button', { name: /apply filters/i }));
    await waitFor(() => {
      expect(screen.getByText(/min price cannot exceed max price/i)).toBeTruthy();
    });
    expect(billboardApi.getBillboards).toHaveBeenCalledTimes(1);

    // Save from Discover -> count increments to 1
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /saved shortlist \(1\)/i })).toBeTruthy();
    });

    // Switch to Shortlist and remove -> count back to 0
    fireEvent.click(screen.getByRole('button', { name: /saved shortlist \(1\)/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /remove/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /remove/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /saved shortlist \(0\)/i })).toBeTruthy();
    });
  });

  it('opens BillboardDetailDrawer with specs, availability calendar, and + Plan', async () => {
    const addToMP = vi.fn();
    advertiserApi.getSavedBillboards.mockResolvedValue({
      content: [{ ...sampleBillboard, saved: true }],
      page: 0,
      totalElements: 1,
      totalPages: 1,
    });
    billboardApi.getBillboard.mockResolvedValue({
      ...sampleBillboard,
      saved: true,
      groundHeightFt: 18,
      facing: 'NORTH',
      owner: { companyName: 'Skyline Media' },
      pricingPackages: [
        { id: 1, durationValue: 1, durationUnit: 'MONTHS', rate: 500000, isBase: true },
      ],
      media: [],
    });

    renderPage(addToMP);
    await waitFor(() => expect(screen.getByText('BKC LED Screen')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /^view$/i }));

    await waitFor(() => {
      expect(screen.getByText('Skyline Media')).toBeTruthy();
      expect(screen.getByTestId('availability-calendar')).toBeTruthy();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /\+ plan/i })[0]);
    expect(addToMP).toHaveBeenCalledWith(
      expect.objectContaining({ id: 14, listingId: 14, name: 'BKC LED Screen' }),
    );
  });
});
