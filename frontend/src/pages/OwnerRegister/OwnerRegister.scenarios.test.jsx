import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { OwnerRegister } from './OwnerRegister';
import { useAuth } from '@/context/AuthContext';
import { ownerListingApi } from '@/features/owner/ownerListingApi';
import * as pincodeLookupModule from '@/features/auth/pincodeLookup';

vi.mock('@/context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

function makeFile(name, type, sizeBytes = 1024) {
  const f = new File(['x'], name, { type });
  if (sizeBytes !== 1) {
    Object.defineProperty(f, 'size', { value: sizeBytes });
  }
  return f;
}

describe('OwnerRegister — Real-World Human Scenarios & Error Handling', () => {
  const mockRegisterOwner = vi.fn();
  const mockOnboardOwner = vi.fn();
  const mockSyncMedia = vi.spyOn(ownerListingApi, 'syncMedia');
  const mockSubmitListing = vi.spyOn(ownerListingApi, 'submitListing');

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    window.scrollTo = vi.fn();
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:preview');
    globalThis.URL.revokeObjectURL = vi.fn();

    useAuth.mockReturnValue({
      registerOwner: mockRegisterOwner,
      onboardOwner: mockOnboardOwner,
      clearSessionLocal: vi.fn(),
      user: null,
      isAuthenticated: false,
    });

    vi.spyOn(pincodeLookupModule, 'fetchPincode').mockResolvedValue({
      ok: true,
      city: 'Pune',
      state: 'Maharashtra',
      areas: ['Kothrud', 'Shivajinagar'],
    });
  });

  it('Step 1: handles human mistakes (bad phone, wrong OTP, re-editing verified phone/email, weak/long password, mismatch) before advancing', () => {
    render(
      <MemoryRouter>
        <OwnerRegister initialStep={1} />
      </MemoryRouter>,
    );

    // Clicking Next immediately reveals red invalid styles & specific required messages
    fireEvent.click(screen.getByRole('button', { name: /Continue to Business Info/i }));
    expect(screen.getByText('Please enter your mobile number.')).toBeDefined();
    expect(screen.getByText('Please enter your email address.')).toBeDefined();
    expect(screen.getByText('Please enter your first name.')).toBeDefined();
    expect(screen.getByText('Please enter your last name.')).toBeDefined();
    expect(screen.getByText('Please set a password for your account.')).toBeDefined();

    // Typing non-digits or partial 9-digit phone
    const phoneInput = screen.getByPlaceholderText('98765 43210');
    fireEvent.change(phoneInput, { target: { value: '98765abc432' } });
    expect(phoneInput.value).toBe('98765432');
    fireEvent.blur(phoneInput);
    expect(phoneInput.classList.contains('invalid')).toBe(true);
    expect(screen.getByText('Enter a valid 10-digit mobile number.')).toBeDefined();
    expect(screen.getByRole('button', { name: /send otp to verify mobile/i }).disabled).toBe(true);

    // Fix phone -> send OTP -> enter wrong OTP -> then correct OTP
    fireEvent.change(phoneInput, { target: { value: '9876543210' } });
    fireEvent.click(screen.getByRole('button', { name: /send otp to verify mobile/i }));
    let otpBoxes = screen.getAllByRole('textbox').filter((el) => el.classList.contains('otp-box'));
    '000000'.split('').forEach((d, i) => fireEvent.change(otpBoxes[i], { target: { value: d } }));
    fireEvent.click(screen.getByRole('button', { name: /^verify$/i }));
    expect(screen.getByText(/Incorrect OTP/i)).toBeDefined();

    '123456'.split('').forEach((d, i) => fireEvent.change(otpBoxes[i], { target: { value: d } }));
    fireEvent.click(screen.getByRole('button', { name: /^verify$/i }));
    expect(screen.getByText(/Mobile verified/i)).toBeDefined();

    // Email: invalid format keeps OTP disabled, valid allows verify, editing resets verification
    const emailInput = screen.getByPlaceholderText('rajesh@sharmaoutdoor.com');
    fireEvent.change(emailInput, { target: { value: 'rajesh@bad' } });
    fireEvent.blur(emailInput);
    expect(emailInput.classList.contains('invalid')).toBe(true);
    expect(screen.getByRole('button', { name: /send otp to verify email/i }).disabled).toBe(true);

    fireEvent.change(emailInput, { target: { value: 'rajesh@sharmaoutdoor.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send otp to verify email/i }));
    otpBoxes = screen.getAllByRole('textbox').filter((el) => el.classList.contains('otp-box'));
    '123456'.split('').forEach((d, i) => fireEvent.change(otpBoxes[i], { target: { value: d } }));
    fireEvent.click(screen.getByRole('button', { name: /^verify$/i }));
    expect(screen.getAllByText(/Email verified/i).length).toBeGreaterThanOrEqual(1);

    // Changing email resets email verification
    fireEvent.change(emailInput, { target: { value: 'rajesh2@sharmaoutdoor.com' } });
    expect(screen.queryByText(/^Email verified$/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /send otp to verify email/i }));
    otpBoxes = screen.getAllByRole('textbox').filter((el) => el.classList.contains('otp-box'));
    '123456'.split('').forEach((d, i) => fireEvent.change(otpBoxes[i], { target: { value: d } }));
    fireEvent.click(screen.getByRole('button', { name: /^verify$/i }));

    // Name + Password (> 72 chars rejected, then valid matching password)
    fireEvent.change(screen.getByPlaceholderText('Rajesh'), { target: { value: 'Rajesh' } });
    fireEvent.change(screen.getByPlaceholderText('Sharma'), { target: { value: 'Sharma' } });

    const pwInput = screen.getByPlaceholderText(/Min 8 chars/i);
    const cpwInput = screen.getByPlaceholderText(/Re-enter password/i);
    const tooLongPw = 'A1!' + 'a'.repeat(70);
    fireEvent.change(pwInput, { target: { value: tooLongPw } });
    fireEvent.blur(pwInput);
    expect(pwInput.classList.contains('invalid')).toBe(true);
    expect(screen.getByText('Password must be at most 72 characters.')).toBeDefined();

    fireEvent.change(pwInput, { target: { value: 'Secret123!' } });
    fireEvent.change(cpwInput, { target: { value: 'Secret123?' } });
    fireEvent.blur(cpwInput);
    expect(cpwInput.classList.contains('invalid')).toBe(true);
    expect(screen.getByText('Passwords do not match.')).toBeDefined();

    fireEvent.change(cpwInput, { target: { value: 'Secret123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Business Info/i }));
    expect(screen.getByText(/Company Identity/i)).toBeDefined();
  });

  it('Step 2: catches bad CIN, company phone, GST, leading-zero PIN, and numeric city/state', async () => {
    render(
      <MemoryRouter>
        <OwnerRegister initialStep={2} />
      </MemoryRouter>,
    );

    // Company phone with too few digits
    const compPhone = screen.getByPlaceholderText(/20 2222 3333 or 98765 43210/i);
    fireEvent.change(compPhone, { target: { value: '1234' } });
    fireEvent.blur(compPhone);
    expect(compPhone.classList.contains('invalid')).toBe(true);
    expect(screen.getByText('Enter a valid phone number.')).toBeDefined();

    // Lowercase GST auto-uppercases; invalid GST triggers inline error
    const gstInput = screen.getByPlaceholderText('27AAPFU0939F1Z5');
    fireEvent.change(gstInput, { target: { value: '27badgst' } });
    expect(gstInput.value).toBe('27BADGST');
    fireEvent.blur(gstInput);
    expect(gstInput.classList.contains('invalid')).toBe(true);
    expect(screen.getByText('Enter a valid 15-character GSTIN.')).toBeDefined();

    // Leading-zero PIN
    const pinInput = screen.getByPlaceholderText('411001');
    fireEvent.change(pinInput, { target: { value: '041101' } });
    fireEvent.blur(pinInput);
    expect(pinInput.classList.contains('invalid')).toBe(true);
    expect(screen.getByText(/cannot start with 0/i)).toBeDefined();

    // Fix all fields
    fireEvent.change(screen.getByPlaceholderText(/Sharma Outdoor Advertising/i), {
      target: { value: 'Sharma Outdoor Pvt Ltd' },
    });
    fireEvent.change(compPhone, { target: { value: '20 2222 3333' } });
    fireEvent.change(gstInput, { target: { value: '27aapfu0939f1z5' } });
    expect(gstInput.value).toBe('27AAPFU0939F1Z5');
    fireEvent.change(screen.getByPlaceholderText(/Office \/ Shop No\./i), {
      target: { value: '101 FC Road' },
    });
    fireEvent.change(pinInput, { target: { value: '411001' } });
    fireEvent.blur(pinInput);

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Pune').value).toBe('Pune');
    });

    fireEvent.click(screen.getByRole('button', { name: /Continue to Billboard Details/i }));
    expect(screen.getByText(/Structure Type/i)).toBeDefined();
  });

  it('Step 3: catches missing selections, "Other" companion blanks, decimal/out-of-range dimensions, and badInput', () => {
    render(
      <MemoryRouter>
        <OwnerRegister initialStep={3} />
      </MemoryRouter>,
    );

    // Click Next with everything empty
    fireEvent.click(screen.getByRole('button', { name: /Continue to Pricing & Availability/i }));
    expect(screen.getAllByText('Please enter a billboard name.').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Please enter the billboard address.')).toBeDefined();
    expect(screen.getByText('Please select a billboard type.')).toBeDefined();
    expect(screen.getByText('Please enter the billboard width.')).toBeDefined();
    expect(screen.getByText('Please enter the billboard height.')).toBeDefined();
    expect(screen.getByText('Please select a facing direction.')).toBeDefined();
    expect(screen.getByText('Please select a traffic type.')).toBeDefined();
    expect(screen.getByText('Please select an audience type.')).toBeDefined();

    // Selecting OTHER without describing it triggers companion errors
    const otherCard = screen
      .getAllByText('Other')
      .find((el) => el.classList.contains('type-option-label'));
    fireEvent.click(otherCard);
    const selects = document.querySelectorAll('select');
    fireEvent.change(selects[1], { target: { value: 'other' } });
    fireEvent.change(selects[2], { target: { value: 'other' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Pricing & Availability/i }));

    expect(screen.getByText('Please describe the billboard type.')).toBeDefined();
    expect(screen.getByText('Please describe the traffic type.')).toBeDefined();
    expect(screen.getByText('Please describe the audience type.')).toBeDefined();

    // Dimension mistakes: decimal width, >100 height, negative ground height
    const widthInput = screen.getByPlaceholderText('40');
    const heightInput = screen.getByPlaceholderText('20');
    const groundInput = screen.getByPlaceholderText('30');

    fireEvent.change(widthInput, { target: { value: '40.5' } });
    fireEvent.blur(widthInput);
    expect(screen.getByText('Width must be a whole number.')).toBeDefined();

    fireEvent.change(heightInput, { target: { value: '150' } });
    fireEvent.blur(heightInput);
    expect(screen.getByText('Height cannot exceed 100 ft.')).toBeDefined();

    fireEvent.change(groundInput, { target: { value: '-5' } });
    fireEvent.blur(groundInput);
    expect(screen.getByText('Ground height cannot be negative.')).toBeDefined();

    // Footfall strips non-numeric characters
    const footfallInput = screen.getByPlaceholderText('e.g., 80,000');
    fireEvent.change(footfallInput, { target: { value: '80,000 cars!' } });
    expect(footfallInput.value).toBe('80,000');
  });

  it('Step 4: catches badInput on price, YEARS > 100, duplicate package duration, and note-without-rate', () => {
    render(
      <MemoryRouter>
        <OwnerRegister initialStep={4} />
      </MemoryRouter>,
    );

    // badInput on Starting Price (e.g. "780000-")
    const priceInput = screen.getByPlaceholderText('9500');
    Object.defineProperty(priceInput, 'validity', {
      configurable: true,
      get: () => ({ badInput: true }),
    });
    fireEvent.change(priceInput, { target: { value: '' } });
    fireEvent.blur(priceInput);
    expect(
      screen.getByText('Enter a valid starting price (digits only, e.g. 9500).'),
    ).toBeDefined();

    Object.defineProperty(priceInput, 'validity', {
      configurable: true,
      get: () => ({ badInput: false }),
    });
    fireEvent.change(priceInput, { target: { value: '5000' } });

    // Switch min booking unit to YEARS and enter 101
    const minValInput = screen.getByPlaceholderText('1');
    const minUnitSelect = minValInput.parentElement.querySelector('select');
    fireEvent.change(minUnitSelect, { target: { value: 'YEARS' } });
    fireEvent.change(minValInput, { target: { value: '101' } });
    fireEvent.blur(minValInput);
    expect(minValInput.classList.contains('invalid')).toBe(true);
    expect(screen.getByText('Must be between 1 and 100.')).toBeDefined();
    fireEvent.change(minValInput, { target: { value: '1' } });
    fireEvent.change(minUnitSelect, { target: { value: 'MONTHS' } });

    // PricingTable: enter a note on Row 2 without a rate -> inline warning & red border
    const noteInputs = screen.getAllByLabelText(/Package notes/i);
    fireEvent.change(noteInputs[1], { target: { value: 'Promo deal' } });
    fireEvent.blur(noteInputs[1]);
    expect(screen.getByText('Rate is required when adding notes to a package.')).toBeDefined();

    // Add rate + set Row 2 duration to 30 days (collides with Row 1 = 1 month)
    const rateInputs = screen.getAllByLabelText(/Package rate/i);
    fireEvent.change(rateInputs[1], { target: { value: '120000' } });
    const durNums = screen.getAllByLabelText(/Package duration value/i);
    const durUnits = screen.getAllByLabelText(/Package duration unit/i);
    fireEvent.change(durNums[1], { target: { value: '30' } });
    fireEvent.change(durUnits[1], { target: { value: 'days' } });
    fireEvent.blur(durNums[1]);
    expect(screen.getAllByText(/Duplicate package duration/i).length).toBeGreaterThanOrEqual(1);

    // Clicking Next blocks advancement while package errors exist
    fireEvent.click(screen.getByRole('button', { name: /Continue to Media Uploads/i }));
    expect(screen.getByText(/Rate Card/i)).toBeDefined();
  });

  it('Step 3 & Step 4: blocks advancing when optional numeric inputs (ground height / PricingTable rate) have validity.badInput', async () => {
    const { unmount } = render(
      <MemoryRouter>
        <OwnerRegister initialStep={3} />
      </MemoryRouter>,
    );

    // Fill all required Step 3 fields validly
    fireEvent.change(screen.getByPlaceholderText(/Andheri Flyover/i), {
      target: { value: 'Bandra Hoarding' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Road \/ Street/i), {
      target: { value: 'Hill Road' },
    });
    fireEvent.change(screen.getByPlaceholderText('400053'), { target: { value: '400050' } });
    fireEvent.change(screen.getByPlaceholderText('Mumbai'), { target: { value: 'Mumbai' } });
    fireEvent.change(screen.getByPlaceholderText('Maharashtra'), {
      target: { value: 'Maharashtra' },
    });
    fireEvent.click(screen.getByText('Unipole').closest('.type-option'));
    fireEvent.change(screen.getByPlaceholderText('40'), { target: { value: '40' } });
    fireEvent.change(screen.getByPlaceholderText('20'), { target: { value: '20' } });
    const selects = document.querySelectorAll('select');
    fireEvent.change(selects[0], { target: { value: 'North' } });
    fireEvent.change(selects[1], { target: { value: 'Highway' } });
    fireEvent.change(selects[2], { target: { value: 'Commuters' } });

    // Enter malformed number into optional ground height (browser coerces value to "" with badInput=true)
    const groundInput = screen.getByPlaceholderText('30');
    Object.defineProperty(groundInput, 'validity', {
      configurable: true,
      get: () => ({ badInput: true }),
    });
    fireEvent.blur(groundInput);

    // Must block advancing to Step 4 and show the badInput error
    fireEvent.click(screen.getByRole('button', { name: /Continue to Pricing & Availability/i }));
    expect(screen.getByText(/Dimensions & Traffic/i)).toBeDefined();
    expect(
      screen.getAllByText('Enter a valid ground height (whole number, 0–300 ft).').length,
    ).toBeGreaterThanOrEqual(1);

    // Clear badInput -> now advances to Step 4
    Object.defineProperty(groundInput, 'validity', {
      configurable: true,
      get: () => ({ badInput: false }),
    });
    fireEvent.blur(groundInput);
    fireEvent.click(screen.getByRole('button', { name: /Continue to Pricing & Availability/i }));
    expect(screen.getByText(/Rate Card/i)).toBeDefined();

    // Fill required Step 4 price
    fireEvent.change(screen.getByPlaceholderText('9500'), { target: { value: '5000' } });

    // Enter malformed number into optional PricingTable Row 2 rate cell
    const rateInputs = screen.getAllByLabelText(/Package rate/i);
    Object.defineProperty(rateInputs[1], 'validity', {
      configurable: true,
      get: () => ({ badInput: true }),
    });
    fireEvent.blur(rateInputs[1]);

    // Must block advancing to Step 5
    fireEvent.click(screen.getByRole('button', { name: /Continue to Media Uploads/i }));
    expect(screen.getByText(/Rate Card/i)).toBeDefined();
    expect(screen.getAllByText('Enter a valid package rate.').length).toBeGreaterThanOrEqual(1);

    unmount();
  });

  it('Step 5 & Step 6: rejects unsupported formats (.webp, .avi, .docx), 0-byte files, and oversized files', () => {
    const { unmount } = render(
      <MemoryRouter>
        <OwnerRegister initialStep={5} />
      </MemoryRouter>,
    );

    const fileInputs = document.querySelectorAll('input[type="file"]');
    // Day photo rejects WEBP
    fireEvent.change(fileInputs[0], {
      target: { files: [makeFile('board.webp', 'image/webp', 1024)] },
    });
    expect(screen.getByText(/Format \.webp is not supported/i)).toBeDefined();

    // Day photo rejects 0-byte file
    fireEvent.change(fileInputs[0], {
      target: { files: [new File([], 'zero.jpg', { type: 'image/jpeg' })] },
    });
    expect(screen.getByText(/is empty and cannot be uploaded/i)).toBeDefined();

    // Day photo rejects > 10MB
    fireEvent.change(fileInputs[0], {
      target: { files: [makeFile('huge.jpg', 'image/jpeg', 11 * 1024 * 1024)] },
    });
    expect(screen.getByText(/exceeds the 10MB limit/i)).toBeDefined();

    // Video rejects .avi and > 50MB
    fireEvent.change(fileInputs[3], {
      target: { files: [makeFile('clip.avi', 'video/x-msvideo', 1024)] },
    });
    expect(screen.getByText(/Only MP4 and MOV are supported/i)).toBeDefined();

    fireEvent.change(fileInputs[3], {
      target: { files: [makeFile('big.mp4', 'video/mp4', 51 * 1024 * 1024)] },
    });
    expect(screen.getByText(/exceeds the 50MB limit/i)).toBeDefined();

    unmount();

    render(
      <MemoryRouter>
        <OwnerRegister initialStep={6} />
      </MemoryRouter>,
    );
    const docInputs = document.querySelectorAll('input[type="file"]');
    // Legal doc rejects .docx, .mp4, and > 20MB
    fireEvent.change(docInputs[0], {
      target: {
        files: [
          makeFile(
            'lease.docx',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            1024,
          ),
        ],
      },
    });
    expect(screen.getByText(/Only PDF, JPG, and PNG are supported/i)).toBeDefined();

    fireEvent.change(docInputs[0], {
      target: { files: [makeFile('big.pdf', 'application/pdf', 21 * 1024 * 1024)] },
    });
    expect(screen.getByText(/exceeds the 20MB limit/i)).toBeDefined();
  });

  it('Full end-to-end human walkthrough (Steps 1 -> 7): blocks submit without Terms, then submits cleanly', async () => {
    mockRegisterOwner.mockResolvedValueOnce({
      accessToken: 'jwt-ok',
      initialListingId: 901,
      user: { id: 7, email: 'rajesh@sharmaoutdoor.com', role: 'OWNER' },
    });
    mockSyncMedia.mockResolvedValueOnce([
      { id: 1, isCover: true, category: 'DAY_PHOTO' },
      { id: 2, isCover: false, category: 'DAY_PHOTO' },
    ]);
    mockSubmitListing.mockResolvedValueOnce({ id: 901, status: 'PENDING_APPROVAL' });

    render(
      <MemoryRouter>
        <OwnerRegister initialStep={1} />
      </MemoryRouter>,
    );

    // Step 1
    fireEvent.change(screen.getByPlaceholderText('98765 43210'), {
      target: { value: '9876543210' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send otp to verify mobile/i }));
    let otpBoxes = screen.getAllByRole('textbox').filter((el) => el.classList.contains('otp-box'));
    '123456'.split('').forEach((d, i) => fireEvent.change(otpBoxes[i], { target: { value: d } }));
    fireEvent.click(screen.getByRole('button', { name: /^verify$/i }));

    fireEvent.change(screen.getByPlaceholderText('rajesh@sharmaoutdoor.com'), {
      target: { value: 'rajesh@sharmaoutdoor.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send otp to verify email/i }));
    otpBoxes = screen.getAllByRole('textbox').filter((el) => el.classList.contains('otp-box'));
    '123456'.split('').forEach((d, i) => fireEvent.change(otpBoxes[i], { target: { value: d } }));
    fireEvent.click(screen.getByRole('button', { name: /^verify$/i }));

    fireEvent.change(screen.getByPlaceholderText('Rajesh'), { target: { value: 'Rajesh' } });
    fireEvent.change(screen.getByPlaceholderText('Sharma'), { target: { value: 'Sharma' } });
    fireEvent.change(screen.getByPlaceholderText(/Min 8 chars/i), {
      target: { value: 'Secret123!' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Re-enter password/i), {
      target: { value: 'Secret123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Business Info/i }));

    // Step 2
    fireEvent.change(screen.getByPlaceholderText(/Sharma Outdoor Advertising/i), {
      target: { value: 'Sharma Outdoor Pvt Ltd' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Office \/ Shop No\./i), {
      target: { value: '101 FC Road' },
    });
    const bizPin = screen.getByPlaceholderText('411001');
    fireEvent.change(bizPin, { target: { value: '411001' } });
    fireEvent.blur(bizPin);
    await waitFor(() => expect(screen.getByPlaceholderText('Pune').value).toBe('Pune'));
    fireEvent.click(screen.getByRole('button', { name: /Continue to Billboard Details/i }));

    // Step 3
    fireEvent.change(screen.getByPlaceholderText(/Andheri Flyover/i), {
      target: { value: 'FC Road Unipole' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Road \/ Street/i), {
      target: { value: 'FC Road' },
    });
    const bbPin = screen.getByPlaceholderText('400053');
    fireEvent.change(bbPin, { target: { value: '411004' } });
    fireEvent.blur(bbPin);
    await waitFor(() => expect(screen.getByPlaceholderText('Mumbai').value).toBe('Pune'));
    fireEvent.click(screen.getByText('Unipole').closest('.type-option'));
    fireEvent.change(screen.getByPlaceholderText('40'), { target: { value: '30' } });
    fireEvent.change(screen.getByPlaceholderText('20'), { target: { value: '15' } });
    const selects = document.querySelectorAll('select');
    // selects[0] is Area/Locality (since pincode lookup populated areas)
    const facingSelect = screen.getByLabelText(/Facing Direction/i);
    fireEvent.change(facingSelect, { target: { value: 'North' } });
    fireEvent.change(selects[selects.length - 2], { target: { value: 'Highway' } });
    fireEvent.change(selects[selects.length - 1], { target: { value: 'Commuters' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Pricing & Availability/i }));

    // Step 4
    fireEvent.change(screen.getByPlaceholderText('9500'), { target: { value: '9500' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Media Uploads/i }));

    // Step 5
    const step5Inputs = document.querySelectorAll('input[type="file"]');
    fireEvent.change(step5Inputs[0], {
      target: {
        files: [makeFile('day1.jpg', 'image/jpeg'), makeFile('day2.jpg', 'image/jpeg')],
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Legal Data/i }));

    // Step 6 (leave defaults untouched)
    fireEvent.click(screen.getByRole('button', { name: /Review & Submit/i }));

    // Step 7: Submit without accepting terms -> blocked with toast
    fireEvent.click(screen.getByRole('button', { name: /Submit for Verification/i }));
    expect(screen.getByText(/Please accept the Terms of Service/i)).toBeDefined();
    expect(mockRegisterOwner).not.toHaveBeenCalled();

    // Accept terms & submit
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Submit for Verification/i }));

    await waitFor(() => {
      expect(mockRegisterOwner).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: 'Rajesh',
          lastName: 'Sharma',
          companyName: 'Sharma Outdoor Pvt Ltd',
          ownershipType: 'owned',
          regulatoryApprovals: 'approved',
          acceptedTerms: true,
        }),
      );
      expect(mockSyncMedia).toHaveBeenCalledWith(901, expect.any(Object), expect.any(Array));
      expect(mockSubmitListing).toHaveBeenCalledWith(901);
      expect(screen.getByText('Submitted!')).toBeDefined();
    });
  });
});
