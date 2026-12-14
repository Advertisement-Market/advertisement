import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AdvertiserSettings } from './AdvertiserSettings';

const updateUserSpy = vi.fn();
const showToastSpy = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 42,
      firstName: 'Aarav',
      lastName: 'Mehta',
      email: 'founder@nimbusfoods.in',
      role: 'ADVERTISER',
    },
    updateUser: updateUserSpy,
  }),
}));

vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({
    showToast: showToastSpy,
  }),
}));

const getProfileMock = vi.fn();
const updateProfileMock = vi.fn();
vi.mock('@/features/advertiser/advertiserApi', () => ({
  advertiserApi: {
    getProfile: (...args) => getProfileMock(...args),
    updateProfile: (...args) => updateProfileMock(...args),
    getBusinessTypes: vi.fn(() => Promise.resolve([])),
    getIndustries: vi.fn(() => Promise.resolve([])),
  },
}));

const fetchPincodeMock = vi.fn();
vi.mock('@/features/auth/pincodeLookup', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchPincode: (...args) => fetchPincodeMock(...args),
  };
});

const SAMPLE_PROFILE = {
  userId: 42,
  accountEmail: 'founder@nimbusfoods.in',
  firstName: 'Aarav',
  lastName: 'Mehta',
  phone: '9876543210',
  role: 'ADVERTISER',
  authProvider: 'LOCAL',
  profileId: 15,
  companyName: 'Nimbus Foods Pvt. Ltd.',
  businessType: 'Corporate',
  website: 'https://nimbusfoods.in',
  gstNumber: '27AABCN1234F1Z5',
  panNumber: 'AABCN1234F',
  contactDesignation: 'Marketing Director',
  contactEmail: 'marketing@nimbusfoods.in',
  industries: ['FMCG', 'Retail'],
  address: {
    line1: 'Plot 42, Sector 18',
    line2: 'Vashi',
    landmark: 'Near Inorbit Mall',
    city: 'Navi Mumbai',
    state: 'Maharashtra',
    pincode: '400703',
  },
  updatedAt: '2026-12-07T14:30:00Z',
};

describe('AdvertiserSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getProfileMock.mockResolvedValue(SAMPLE_PROFILE);
    updateProfileMock.mockResolvedValue(SAMPLE_PROFILE);
    fetchPincodeMock.mockResolvedValue({ ok: false, city: '', state: '', areas: [] });
  });

  afterEach(() => {
    cleanup();
  });

  it('loads profile, populates fields with accountEmail disabled, and ignores aborted fetches', async () => {
    const abortErr = Object.assign(new Error('canceled'), {
      code: 'ERR_CANCELED',
      name: 'CanceledError',
    });
    getProfileMock.mockRejectedValueOnce(abortErr);

    const { rerender } = render(<AdvertiserSettings />);
    await waitFor(() => expect(getProfileMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();

    getProfileMock.mockResolvedValueOnce(SAMPLE_PROFILE);
    rerender(<AdvertiserSettings key="reload" />);

    const emailInput = await screen.findByLabelText(/Account Email/i);
    expect(emailInput.disabled).toBe(true);
    expect(emailInput.value).toBe('founder@nimbusfoods.in');
    expect(screen.getByLabelText(/First Name/i).value).toBe('Aarav');
    expect(screen.getByLabelText(/Company Name/i).value).toBe('Nimbus Foods Pvt. Ltd.');
    expect(screen.getByLabelText(/City/i).value).toBe('Navi Mumbai');
    expect(fetchPincodeMock).not.toHaveBeenCalled();
  });

  it('shows inline error card with Retry on load failure', async () => {
    getProfileMock.mockRejectedValueOnce(new Error('Server down'));
    render(<AdvertiserSettings />);

    expect(await screen.findByText(/Could not load your profile/i)).toBeDefined();
    getProfileMock.mockResolvedValueOnce(SAMPLE_PROFILE);
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    expect((await screen.findByLabelText(/First Name/i)).value).toBe('Aarav');
  });

  it('triggers pincode autofill only on 6-digit user input and ignores stale responses', async () => {
    let resolveFirst;
    let resolveSecond;
    fetchPincodeMock
      .mockImplementationOnce(
        () =>
          new Promise((r) => {
            resolveFirst = r;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((r) => {
            resolveSecond = r;
          }),
      );

    render(<AdvertiserSettings />);
    const pinInput = await screen.findByLabelText(/PIN Code/i);
    expect(fetchPincodeMock).not.toHaveBeenCalled();

    fireEvent.change(pinInput, { target: { value: '560001' } });
    fireEvent.change(pinInput, { target: { value: '110001' } });

    expect(fetchPincodeMock).toHaveBeenCalledTimes(2);

    // Resolve second first, then stale first
    resolveSecond({ ok: true, city: 'New Delhi', state: 'Delhi', areas: [] });
    await waitFor(() => expect(screen.getByLabelText(/City/i).value).toBe('New Delhi'));

    resolveFirst({ ok: true, city: 'Bengaluru', state: 'Karnataka', areas: [] });
    await waitFor(() => {
      expect(screen.getByLabelText(/^City$/i).value).toBe('New Delhi');
      expect(screen.getByLabelText(/^State$/i).value).toBe('Delhi');
    });
  });

  it('validates client-side, focuses first invalid field (incl. first industry checkbox), and keeps Save disabled on no-op edits', async () => {
    render(<AdvertiserSettings />);
    const firstNameInput = await screen.findByLabelText(/First Name/i);
    const saveBtn = screen.getByRole('button', { name: /Save Changes/i });
    expect(saveBtn.disabled).toBe(true);

    // No-op whitespace / casing edit keeps Save disabled
    fireEvent.change(firstNameInput, { target: { value: ' Aarav ' } });
    fireEvent.change(screen.getByLabelText(/GST Number/i), {
      target: { value: '27aabcn1234f1z5' },
    });
    expect(saveBtn.disabled).toBe(true);

    // Clear all industries -> focus first industry checkbox on submit
    fireEvent.click(screen.getByLabelText('FMCG'));
    fireEvent.click(screen.getByLabelText('Retail'));
    expect(saveBtn.disabled).toBe(false);

    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(screen.getByText(/Select at least one industry/i)).toBeDefined();
    });
    expect(document.activeElement.id).toBe('adv-industry-0');
    expect(updateProfileMock).not.toHaveBeenCalled();

    // Re-check FMCG and test invalid URL / GST / PAN / phone / pincode
    fireEvent.click(screen.getByLabelText('FMCG'));
    fireEvent.change(screen.getByLabelText(/Website/i), {
      target: { value: 'javascript:alert(1)' },
    });
    fireEvent.change(screen.getByLabelText(/GST Number/i), { target: { value: 'BADGST' } });
    fireEvent.change(screen.getByLabelText(/PAN Number/i), { target: { value: 'BADPAN' } });
    fireEvent.change(screen.getByLabelText(/Phone Number/i), { target: { value: '123' } });
    fireEvent.change(screen.getByLabelText(/PIN Code/i), { target: { value: '012345' } });

    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(screen.getByText(/Enter a valid 10-digit mobile number/i)).toBeDefined();
      expect(screen.getByText(/Enter a valid URL/i)).toBeDefined();
      expect(screen.getByText(/Enter a valid 15-character GSTIN/i)).toBeDefined();
      expect(screen.getByText(/Enter a valid PAN/i)).toBeDefined();
      expect(screen.getByText(/Enter a valid 6-digit PIN code/i)).toBeDefined();
    });
    expect(document.activeElement).toBe(screen.getByLabelText(/Phone Number/i));
    expect(updateProfileMock).not.toHaveBeenCalled();
  });

  it('saves profile, updates auth user, shows toast, and maps 400 industries[0], 409, and 500 errors', async () => {
    render(<AdvertiserSettings />);
    const firstNameInput = await screen.findByLabelText(/First Name/i);
    const saveBtn = screen.getByRole('button', { name: /Save Changes/i });

    // 400 with industries[0]
    updateProfileMock.mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          errorCode: 'VALIDATION_FAILED',
          fieldErrors: { 'industries[0]': 'Industry cannot be blank.' },
        },
      },
    });
    fireEvent.change(firstNameInput, { target: { value: 'Vikram' } });
    fireEvent.click(saveBtn);
    expect(await screen.findByText('Industry cannot be blank.')).toBeDefined();

    // 409 GST_ALREADY_EXISTS
    updateProfileMock.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          errorCode: 'GST_ALREADY_EXISTS',
          message: 'This GST number is already registered with another advertiser profile.',
        },
      },
    });
    fireEvent.click(saveBtn);
    expect(await screen.findByText(/This GST number is already registered/i)).toBeDefined();

    // 500 preserves form & dirty state
    updateProfileMock.mockRejectedValueOnce({
      response: { status: 500, data: { message: 'Server error' } },
    });
    fireEvent.click(saveBtn);
    await waitFor(() => expect(showToastSpy).toHaveBeenCalledWith('Server error', 'error'));
    expect(firstNameInput.value).toBe('Vikram');
    expect(saveBtn.disabled).toBe(false);

    // 200 success
    const updated = { ...SAMPLE_PROFILE, firstName: 'Vikram' };
    updateProfileMock.mockResolvedValueOnce(updated);
    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(updateUserSpy).toHaveBeenCalledWith({
        firstName: 'Vikram',
        lastName: 'Mehta',
        phone: '9876543210',
      });
      expect(showToastSpy).toHaveBeenCalledWith('Profile saved successfully!', 'success');
    });
    expect(saveBtn.disabled).toBe(true);
  });

  it('still calls updateUser and showToast if unmounted mid-save', async () => {
    let resolveSave;
    updateProfileMock.mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolveSave = r;
        }),
    );

    const { unmount } = render(<AdvertiserSettings />);
    const firstNameInput = await screen.findByLabelText(/First Name/i);
    fireEvent.change(firstNameInput, { target: { value: 'Rohan' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    unmount();
    resolveSave({ ...SAMPLE_PROFILE, firstName: 'Rohan' });

    await waitFor(() => {
      expect(updateUserSpy).toHaveBeenCalledWith({
        firstName: 'Rohan',
        lastName: 'Mehta',
        phone: '9876543210',
      });
      expect(showToastSpy).toHaveBeenCalledWith('Profile saved successfully!', 'success');
    });
  });
});
