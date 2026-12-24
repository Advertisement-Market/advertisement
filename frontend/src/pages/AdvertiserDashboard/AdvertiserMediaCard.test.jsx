import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '@/context/ToastProvider';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import { AdvertiserMediaCard } from './AdvertiserMediaCard';

vi.mock('@/features/advertiser/advertiserApi', () => ({
  advertiserApi: {
    getMedia: vi.fn(),
    uploadMedia: vi.fn(),
    deleteMedia: vi.fn(),
    openPrivateMedia: vi.fn(),
  },
}));

function renderCard() {
  return render(
    <ToastProvider>
      <AdvertiserMediaCard />
    </ToastProvider>,
  );
}

describe('AdvertiserMediaCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('loads and renders existing logo and company profile', async () => {
    advertiserApi.getMedia.mockResolvedValueOnce([
      {
        id: 1,
        category: 'LOGO',
        originalName: 'brand.png',
        fileSizeBytes: 20480,
        isPrivate: false,
        url: '/api/media/advertisers/1/brand.jpg',
      },
      {
        id: 2,
        category: 'COMPANY_PROFILE',
        originalName: 'deck.pdf',
        fileSizeBytes: 1048576,
        isPrivate: true,
        url: '/api/advertiser/profile/media/2/raw',
      },
    ]);

    renderCard();
    expect(await screen.findByText(/brand\.png/)).toBeTruthy();
    expect(screen.getByText(/deck\.pdf/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    expect(advertiserApi.openPrivateMedia).toHaveBeenCalledWith(
      '/api/advertiser/profile/media/2/raw',
    );
  });

  it('enforces PNG/JPG accept on logo and PDF/JPG/PNG on company profile', async () => {
    advertiserApi.getMedia.mockResolvedValueOnce([]);
    renderCard();
    await screen.findByText(/PNG, JPG · Max 10MB/);

    expect(screen.getByLabelText('Upload brand logo').getAttribute('accept')).toBe(
      'image/png,image/jpeg',
    );
    expect(screen.getByLabelText('Upload company profile').getAttribute('accept')).toBe(
      '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
    );
    expect(
      screen.getByLabelText('Upload company registration certificate').getAttribute('accept'),
    ).toBe('.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png');
    expect(screen.getByLabelText('Upload MSME certificate').getAttribute('accept')).toBe(
      '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
    );
  });

  it('uploads and removes a brand logo', async () => {
    advertiserApi.getMedia.mockResolvedValueOnce([]);
    advertiserApi.uploadMedia.mockResolvedValueOnce({
      id: 9,
      category: 'LOGO',
      originalName: 'new-logo.png',
      fileSizeBytes: 4096,
      isPrivate: false,
      url: '/api/media/advertisers/1/new-logo.jpg',
    });
    advertiserApi.deleteMedia.mockResolvedValueOnce({});

    renderCard();
    await screen.findByText(/PNG, JPG · Max 10MB/);

    const file = new File(['abc'], 'new-logo.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Upload brand logo'), { target: { files: [file] } });

    await waitFor(() => {
      expect(advertiserApi.uploadMedia).toHaveBeenCalledWith('LOGO', file);
    });
    expect(await screen.findByText(/new-logo\.png/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => {
      expect(advertiserApi.deleteMedia).toHaveBeenCalledWith(9);
    });
  });
});
