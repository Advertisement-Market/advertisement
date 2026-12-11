import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { TYPE_OPTIONS as WIZARD_TYPE_OPTIONS, ListingStep3 } from './steps';
import { RegisterProvider } from '@/features/register';
import { TYPE_OPTIONS as REGISTER_TYPE_OPTIONS } from '../OwnerRegister/steps';
import { validate, NewBillboardListing, createSubmitHandler } from './NewBillboardListing';
import { FieldFormatError, MSG } from '@/lib/validators';
import { ownerListingApi } from '@/features/owner/ownerListingApi';
import { availabilityApi } from '@/features/availability/availabilityApi';
import { formatDateKey, addDays } from '@/features/availability/availabilityUtils';
import { ROUTES } from '@/lib/routes';

/**
 * Cross-stack canonical parity code list.
 * Mirrors backend enum constants in com.theadbasket.backend.lov.BillboardType,
 * verified on the backend by LovServiceTest.frontendCanonicalCodes_matchBillboardTypeEnumExactValueOf().
 * Keep these lists in exact synchronization.
 */
const BACKEND_CANONICAL_CODES = [
  'STATIC_HOARDING',
  'LED_DIGITAL',
  'UNIPOLE',
  'GANTRY',
  'BUS_SHELTER',
  'KIOSK',
  'DIGITAL_SCREEN',
  'OTHER',
];

describe('NewBillboardListing - Canonical Codes & Step 1 Validation', () => {
  describe('TYPE_OPTIONS Parity with Backend Enum', () => {
    it('ensures every option in wizard TYPE_OPTIONS has code and label', () => {
      expect(WIZARD_TYPE_OPTIONS.length).toBe(BACKEND_CANONICAL_CODES.length);
      WIZARD_TYPE_OPTIONS.forEach((opt) => {
        expect(opt.code).toBeDefined();
        expect(typeof opt.code).toBe('string');
        expect(opt.label).toBeDefined();
      });
      const wizardCodes = WIZARD_TYPE_OPTIONS.map((opt) => opt.code);
      expect(wizardCodes).toEqual(BACKEND_CANONICAL_CODES);
    });

    it('ensures OwnerRegister TYPE_OPTIONS matches wizard TYPE_OPTIONS canonical codes', () => {
      expect(REGISTER_TYPE_OPTIONS.length).toBe(BACKEND_CANONICAL_CODES.length);
      const registerCodes = REGISTER_TYPE_OPTIONS.map((opt) => opt.code);
      expect(registerCodes).toEqual(BACKEND_CANONICAL_CODES);
    });
  });

  describe('Wizard Step 1 Validation for Other Companion Text', () => {
    const validBaseData = {
      f_bbName: 'Prime Highway Billboard',
      f_bbAddr: '12 Express Way',
      f_bbCity: 'Mumbai',
      f_bbState: 'Maharashtra',
      f_bbPin: '400001',
      f_bbType: 'STATIC_HOARDING',
      f_bbWidth: '40',
      f_bbHeight: '20',
      f_facing: 'North',
      f_trafficType: 'Vehicular',
      f_audience: 'Commuters',
    };

    it('passes validation when all standard fields are present without Other', () => {
      const showToast = vi.fn();
      const isValid = validate(1, { data: validBaseData, showToast });
      expect(isValid).toBe(true);
      expect(showToast).not.toHaveBeenCalled();
    });

    it('blocks step 1 advance when f_bbType is OTHER but f_bbTypeOther is missing', () => {
      const showToast = vi.fn();
      const data = { ...validBaseData, f_bbType: 'OTHER', f_bbTypeOther: '' };
      const isValid = validate(1, { data, showToast });
      expect(isValid).toBe(false);
      expect(showToast).toHaveBeenCalledWith('Please describe the billboard type.', 'error');
    });

    it('blocks step 1 advance when f_bbTypeOther contains only zero-width or whitespace characters', () => {
      const showToast = vi.fn();
      const data = { ...validBaseData, f_bbType: 'OTHER', f_bbTypeOther: ' \u200B  ' };
      const isValid = validate(1, { data, showToast });
      expect(isValid).toBe(false);
      expect(showToast).toHaveBeenCalledWith('Please describe the billboard type.', 'error');
    });

    it('allows step 1 advance when f_bbType is OTHER and f_bbTypeOther is provided', () => {
      const showToast = vi.fn();
      const data = { ...validBaseData, f_bbType: 'OTHER', f_bbTypeOther: 'Skywalk Hoarding' };
      const isValid = validate(1, { data, showToast });
      expect(isValid).toBe(true);
      expect(showToast).not.toHaveBeenCalled();
    });

    it('blocks step 1 advance when f_trafficType is other but f_trafficOther is missing', () => {
      const showToast = vi.fn();
      const data = { ...validBaseData, f_trafficType: 'other', f_trafficOther: '   ' };
      const isValid = validate(1, { data, showToast });
      expect(isValid).toBe(false);
      expect(showToast).toHaveBeenCalledWith('Please describe the traffic type.', 'error');
    });

    it('allows step 1 advance when f_trafficType is other and f_trafficOther is provided', () => {
      const showToast = vi.fn();
      const data = { ...validBaseData, f_trafficType: 'other', f_trafficOther: 'Port Corridor' };
      const isValid = validate(1, { data, showToast });
      expect(isValid).toBe(true);
      expect(showToast).not.toHaveBeenCalled();
    });

    it('blocks step 1 advance when f_audience is other but f_audienceOther is missing', () => {
      const showToast = vi.fn();
      const data = { ...validBaseData, f_audience: 'other', f_audienceOther: '' };
      const isValid = validate(1, { data, showToast });
      expect(isValid).toBe(false);
      expect(showToast).toHaveBeenCalledWith('Please describe the audience type.', 'error');
    });

    it('allows step 1 advance when f_audience is other and f_audienceOther is provided', () => {
      const showToast = vi.fn();
      const data = { ...validBaseData, f_audience: 'other', f_audienceOther: 'Cruise passengers' };
      const isValid = validate(1, { data, showToast });
      expect(isValid).toBe(true);
      expect(showToast).not.toHaveBeenCalled();
    });

    it('validates 6-digit pincode starting with 1-9 and trims whitespace', () => {
      const showToast = vi.fn();
      // Blank fails with specific message
      expect(validate(1, { data: { ...validBaseData, f_bbPin: '' }, showToast })).toBe(false);
      expect(showToast).toHaveBeenCalledWith('Please enter the billboard pincode.', 'error');

      // Valid pincode with whitespace
      expect(validate(1, { data: { ...validBaseData, f_bbPin: ' 400001 ' }, showToast })).toBe(
        true,
      );

      // Starting with 0 fails
      expect(validate(1, { data: { ...validBaseData, f_bbPin: '012345' }, showToast })).toBe(false);
      expect(showToast).toHaveBeenCalledWith(
        'Please enter a valid 6-digit billboard pincode (cannot start with 0).',
        'error',
      );

      // 5 digits fails
      expect(validate(1, { data: { ...validBaseData, f_bbPin: '40000' }, showToast })).toBe(false);

      // Non-digits fail
      expect(validate(1, { data: { ...validBaseData, f_bbPin: '40000a' }, showToast })).toBe(false);
    });
  });

  describe('NewBillboardListing Component Lifecycle & Edit Mode', () => {
    afterEach(() => {
      cleanup();
      vi.restoreAllMocks();
    });

    it('redirects to dashboard when listing ID is not numeric', async () => {
      render(
        <MemoryRouter initialEntries={['/owners/listings/not-a-number/edit']}>
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
            <Route
              path="/owners/dashboard"
              element={<div data-testid="dashboard-page">Dashboard</div>}
            />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('dashboard-page')).toBeDefined();
      });
    });

    it('fetches listing and pre-fills form in edit mode', async () => {
      const mockListing = {
        id: 42,
        name: 'Bandra Reclamation Unipole',
        address: 'Bandra West',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050',
        type: 'UNIPOLE',
        widthFt: 40,
        heightFt: 20,
        facing: 'WEST',
        trafficType: 'VEHICULAR',
        audienceType: 'COMMUTERS',
        startPrice: 200000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
      };

      const getListingSpy = vi
        .spyOn(ownerListingApi, 'getListing')
        .mockResolvedValueOnce(mockListing);

      render(
        <MemoryRouter initialEntries={['/owners/listings/42/edit']}>
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
        expect(screen.getByDisplayValue('Bandra Reclamation Unipole')).toBeDefined();
      });

      expect(getListingSpy).toHaveBeenCalledWith(
        '42',
        expect.objectContaining({
          signal: expect.any(AbortSignal),
        }),
      );
    });

    it('displays inline error on blur when pincode starts with 0 (012345)', async () => {
      render(
        <MemoryRouter initialEntries={[ROUTES.newBillboardListing]}>
          <Routes>
            <Route path={ROUTES.newBillboardListing} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      const pinInput = screen.getByPlaceholderText('400053');
      fireEvent.change(pinInput, { target: { value: '012345' } });
      fireEvent.blur(pinInput);

      expect(pinInput.classList.contains('invalid')).toBe(true);
      expect(screen.getByText(MSG.pincode)).toBeDefined();
    });

    it('hydrates legacy "000000" pincode as empty string in edit mode', async () => {
      const legacyListing = {
        id: 77,
        name: 'Legacy Billboard',
        addressLine1: 'Old Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '000000',
        type: 'LED_DIGITAL',
        widthFt: 30,
        heightFt: 15,
        facing: 'NORTH',
        startPrice: 200000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce({
        data: legacyListing,
      });

      render(
        <MemoryRouter initialEntries={['/owners/listings/77/edit']}>
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      // Await proof that async data hydration completed by checking non-empty hydrated fields
      await waitFor(() => {
        expect(screen.getByDisplayValue('Legacy Billboard')).toBeDefined();
        expect(screen.getByDisplayValue('Old Road')).toBeDefined();
      });

      const pinInput = screen.getByPlaceholderText('400053');
      // Must be empty string, blanking out the legacy "000000" placeholder
      expect(pinInput.value).toBe('');
    });

    it('hydrates pricingPackages in edit mode and preserves existing custom packages without overwriting with defaults', async () => {
      const listingWithPackages = {
        id: 88,
        name: 'Custom Package Billboard',
        addressLine1: 'Bandra West',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050',
        type: 'LED_DIGITAL',
        widthFt: 40,
        heightFt: 20,
        facing: 'WEST',
        trafficType: 'SLOW_MOVING',
        audienceType: 'COMMUTERS',
        startPrice: 5000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
        pricingPackages: [
          {
            id: 101,
            durationValue: 1,
            durationUnit: 'MONTHS',
            rate: 150000,
            note: 'Custom Base',
            isBase: true,
          },
          {
            id: 102,
            durationValue: 6,
            durationUnit: 'MONTHS',
            rate: 800000,
            note: 'Custom Half-Year',
            isBase: false,
          },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce({
        data: listingWithPackages,
      });

      render(
        <MemoryRouter initialEntries={['/owners/listings/88/edit']}>
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Custom Package Billboard')).toBeDefined();
      });

      // Navigate to step 2 (Pricing & Availability)
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      await waitFor(() => {
        expect(screen.getByText('Rate Card')).toBeDefined();
      });

      const rateInputs = screen.getAllByLabelText(/Package rate/i);
      expect(rateInputs.length).toBe(2);
      expect(rateInputs[0].value).toBe('150000');
      expect(rateInputs[1].value).toBe('800000');

      const noteInputs = screen.getAllByLabelText(/Package notes/i);
      expect(noteInputs[0].value).toBe('Custom Base');
      expect(noteInputs[1].value).toBe('Custom Half-Year');
    });

    it('redirects to dashboard when getListing rejects with an error', async () => {
      vi.spyOn(ownerListingApi, 'getListing').mockRejectedValueOnce(new Error('Server error'));

      render(
        <MemoryRouter initialEntries={['/owners/listings/99/edit']}>
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
            <Route
              path="/owners/dashboard"
              element={<div data-testid="dashboard-page">Dashboard</div>}
            />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('dashboard-page')).toBeDefined();
      });
    });

    it('ignores aborted/canceled requests without redirecting to dashboard', async () => {
      const canceledError = new Error('Request canceled');
      canceledError.name = 'CanceledError';
      vi.spyOn(ownerListingApi, 'getListing').mockRejectedValueOnce(canceledError);

      render(
        <MemoryRouter initialEntries={['/owners/listings/99/edit']}>
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
            <Route
              path="/owners/dashboard"
              element={<div data-testid="dashboard-page">Dashboard</div>}
            />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('listing-loading')).toBeDefined();
      });

      // Dashboard should NOT be rendered
      expect(screen.queryByTestId('dashboard-page')).toBeNull();
    });

    it('falls back to mock listing in dev mode when getListing fails', async () => {
      vi.spyOn(ownerListingApi, 'getListing').mockRejectedValueOnce(new Error('Network error'));

      render(
        <MemoryRouter initialEntries={['/owners/listings/1/edit']}>
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
        expect(screen.getByDisplayValue('BKC LED Screen')).toBeDefined();
        expect(screen.getByDisplayValue('Plot C-59, G Block, Bandra Kurla Complex')).toBeDefined();
      });
    });

    it('pre-fills form immediately from location.state.listing', async () => {
      const stateListing = {
        id: 77,
        name: 'Worli Sea Link Digital',
        addressLine1: 'Worli Sea Face Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400018',
        type: 'LED_DIGITAL',
        widthFt: 50,
        heightFt: 25,
        facing: 'North',
        trafficType: 'Highway',
        audienceType: 'Commuters',
        startPrice: 750000,
        minBookingValue: 3,
        minBookingUnit: 'MONTHS',
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/77/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
        expect(screen.getByDisplayValue('Worli Sea Link Digital')).toBeDefined();
        expect(screen.getByDisplayValue('Worli Sea Face Road')).toBeDefined();
        expect(screen.getByDisplayValue('400018')).toBeDefined();
        expect(screen.getByDisplayValue('50')).toBeDefined();
        expect(screen.getByDisplayValue('25')).toBeDefined();
      });
    });

    it('displays acknowledgement success screen and Back to Dashboard button on submit', async () => {
      const stateListing = {
        id: 88,
        name: 'Juhu Tara Road Unipole',
        status: 'ACTIVE',
        addressLine1: 'Near Juhu Beach',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400049',
        type: 'UNIPOLE',
        widthFt: 30,
        heightFt: 15,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Shoppers',
        startPrice: 350000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
        media: [
          { id: 801, category: 'DAY_PHOTO', storageKey: 'k1', isCover: true, displayOrder: 1 },
          { id: 802, category: 'DAY_PHOTO', storageKey: 'k2', isCover: false, displayOrder: 2 },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      vi.spyOn(ownerListingApi, 'updateListing').mockResolvedValueOnce({ id: 88 });
      window.scrollTo = vi.fn();

      const { fireEvent } = await import('@testing-library/react');

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/88/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      // Step 1 -> Step 2
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      // Step 2 -> Step 3
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      // Step 3 -> Submit
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit billboard listing/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /submit billboard listing/i }));

      // Should display acknowledgement success screen without white screen
      await waitFor(() => {
        expect(screen.getByText('Billboard Updated!')).toBeDefined();
        expect(
          screen.getByText('Your billboard listing has been successfully updated.'),
        ).toBeDefined();
        expect(screen.getByText('Changes saved')).toBeDefined();
        expect(screen.getByText('Marketplace updated')).toBeDefined();
        const dashboardBtn = screen.getByRole('link', { name: /back to dashboard/i });
        expect(dashboardBtn).toBeDefined();
        expect(dashboardBtn.getAttribute('href')).toBe('/owners/dashboard?tab=listings');
      });
    });

    it('invokes submitListing on edit submit when listing status was REJECTED', async () => {
      const stateListing = {
        id: 90,
        name: 'Rejected Billboard To Fix',
        status: 'REJECTED',
        addressLine1: 'Near Metro Station',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400053',
        type: 'UNIPOLE',
        widthFt: 30,
        heightFt: 15,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Shoppers',
        startPrice: 350000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
        media: [
          { id: 901, category: 'DAY_PHOTO', storageKey: 'k1', isCover: true, displayOrder: 1 },
          { id: 902, category: 'DAY_PHOTO', storageKey: 'k2', isCover: false, displayOrder: 2 },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      vi.spyOn(ownerListingApi, 'updateListing').mockResolvedValueOnce({ id: 90, status: 'DRAFT' });
      const submitSpy = vi
        .spyOn(ownerListingApi, 'submitListing')
        .mockResolvedValueOnce({ id: 90, status: 'PENDING_APPROVAL' });
      window.scrollTo = vi.fn();

      const { fireEvent } = await import('@testing-library/react');

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/90/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      // Step 1 -> Step 2
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      // Step 2 -> Step 3
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      // Step 3 -> Submit
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit billboard listing/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /submit billboard listing/i }));

      await waitFor(() => {
        expect(ownerListingApi.updateListing).toHaveBeenCalledWith('90', expect.any(Object));
        expect(submitSpy).toHaveBeenCalledWith('90');
        expect(screen.getByText('Billboard Updated!')).toBeDefined();
        expect(
          screen.getByText(
            'Your billboard listing has been updated and submitted for verification. It will be live on the marketplace once verified.',
          ),
        ).toBeDefined();
      });
    });

    it('does not invoke submitListing on edit submit when listing status is DRAFT (preserves partial draft progress)', async () => {
      const stateListing = {
        id: 91,
        name: 'Draft Billboard Progress',
        status: 'DRAFT',
        addressLine1: 'Linking Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050',
        type: 'UNIPOLE',
        widthFt: 25,
        heightFt: 12,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Shoppers',
        startPrice: 250000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      vi.spyOn(ownerListingApi, 'updateListing').mockResolvedValueOnce({ id: 91, status: 'DRAFT' });
      const submitSpy = vi.spyOn(ownerListingApi, 'submitListing');
      window.scrollTo = vi.fn();

      const { fireEvent } = await import('@testing-library/react');

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/91/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      // Step 1 -> Step 2
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      // Step 2 -> Step 3
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      // Step 3 -> Submit
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /save draft changes/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /save draft changes/i }));

      await waitFor(() => {
        expect(ownerListingApi.updateListing).toHaveBeenCalledWith('91', expect.any(Object));
        expect(submitSpy).not.toHaveBeenCalled();
        expect(screen.getByText('Billboard Updated!')).toBeDefined();
        expect(
          screen.getByText('Your billboard listing has been successfully updated.'),
        ).toBeDefined();
      });
    });

    it('reloading into a DRAFT listing allows checking review submission to submit for review on save', async () => {
      const stateListing = {
        id: 94,
        name: 'Reloaded Draft Listing',
        status: 'DRAFT',
        addressLine1: 'Near Metro Station',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400053',
        type: 'UNIPOLE',
        widthFt: 30,
        heightFt: 15,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Commuters',
        startPrice: 85000,
        minBookingValue: 1,
        minBookingUnit: 'WEEKS',
        media: [
          { id: 101, category: 'DAY_PHOTO', storageKey: 'k1', isCover: true, displayOrder: 1 },
          { id: 102, category: 'DAY_PHOTO', storageKey: 'k2', isCover: false, displayOrder: 2 },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      vi.spyOn(ownerListingApi, 'updateListing').mockResolvedValueOnce({ id: 94, status: 'DRAFT' });
      vi.spyOn(ownerListingApi, 'submitListing').mockResolvedValueOnce({
        id: 94,
        status: 'PENDING_APPROVAL',
      });

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/94/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      // Step 1 -> Step 2
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      // Step 2 -> Step 3
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      // Step 3: verify DRAFT review submission toggle is present, check it, and submit
      await waitFor(() => {
        expect(screen.getByLabelText(/submit for review once saved/i)).toBeDefined();
      });
      const checkbox = screen.getByLabelText(/submit for review once saved/i);
      expect(checkbox.checked).toBe(false);
      fireEvent.click(checkbox);
      expect(checkbox.checked).toBe(true);

      const submitBtn = screen.getByRole('button', { name: /save & submit for review/i });
      expect(submitBtn).toBeDefined();
      expect(submitBtn.disabled).toBe(false);
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(ownerListingApi.updateListing).toHaveBeenCalledWith('94', expect.any(Object));
        expect(ownerListingApi.submitListing).toHaveBeenCalledWith('94');
        expect(screen.getByText('Billboard Updated!')).toBeDefined();
      });
    });

    it('editing a DRAFT listing with fewer than 2 day photos disables Save & Submit for Review and displays requirement notice', async () => {
      const stateListing = {
        id: 95,
        name: 'Incomplete Draft Billboard',
        status: 'DRAFT',
        addressLine1: 'Near Metro Station',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400053',
        type: 'UNIPOLE',
        widthFt: 30,
        heightFt: 15,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Commuters',
        startPrice: 85000,
        minBookingValue: 1,
        minBookingUnit: 'WEEKS',
        media: [],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/95/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      // Advance to Step 3
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      // Step 3: By default checkbox is unchecked, button is "Save Draft Changes ->" and ENABLED
      await waitFor(() => {
        expect(screen.getByLabelText(/submit for review once saved/i)).toBeDefined();
      });
      const saveDraftBtn = screen.getByRole('button', { name: /save draft changes/i });
      expect(saveDraftBtn.disabled).toBe(false);

      // Check "Submit for Review once saved"
      const checkbox = screen.getByLabelText(/submit for review once saved/i);
      fireEvent.click(checkbox);
      expect(checkbox.checked).toBe(true);

      // Verify requirement warning appears and button becomes disabled
      await waitFor(() => {
        expect(
          screen.getByText(/at least 2 daylight photos are required to submit for review/i),
        ).toBeDefined();
      });
      const submitBtn = screen.getByRole('button', { name: /save & submit for review/i });
      expect(submitBtn.disabled).toBe(true);

      // Uncheck box -> returns to enabled draft save
      fireEvent.click(checkbox);
      expect(checkbox.checked).toBe(false);
      expect(
        screen.queryByText(/at least 2 daylight photos are required to submit for review/i),
      ).toBeNull();
      expect(screen.getByRole('button', { name: /save draft changes/i }).disabled).toBe(false);
    });

    it('saves brand-new listing as draft and displays message when submitted without 2 day photos', async () => {
      const createSpy = vi.spyOn(ownerListingApi, 'createListing').mockResolvedValueOnce({
        id: 205,
        status: 'DRAFT',
      });
      const submitSpy = vi.spyOn(ownerListingApi, 'submitListing');

      render(
        <MemoryRouter initialEntries={['/owners/listings/new']}>
          <Routes>
            <Route path="/owners/listings/new" element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      // Step 1
      fireEvent.change(screen.getByPlaceholderText(/andheri flyover/i), {
        target: { value: 'Draft Test Billboard' },
      });
      fireEvent.change(screen.getByPlaceholderText(/road \/ street/i), {
        target: { value: 'MG Road' },
      });
      fireEvent.change(screen.getByPlaceholderText('400053'), {
        target: { value: '411001' },
      });
      fireEvent.change(screen.getByPlaceholderText('Mumbai'), {
        target: { value: 'Pune' },
      });
      fireEvent.change(screen.getByPlaceholderText('Maharashtra'), {
        target: { value: 'Maharashtra' },
      });
      fireEvent.click(screen.getByText('Unipole').closest('.type-option'));
      fireEvent.change(screen.getByPlaceholderText('40'), { target: { value: '30' } });
      fireEvent.change(screen.getByPlaceholderText('20'), { target: { value: '15' } });
      fireEvent.change(screen.getByLabelText(/facing direction/i), {
        target: { value: 'North' },
      });
      const selects = document.querySelectorAll('select');
      fireEvent.change(selects[1], { target: { value: 'Highway' } });
      fireEvent.change(selects[2], { target: { value: 'Commuters' } });
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      // Step 2
      await waitFor(() => {
        expect(screen.getByPlaceholderText('9500')).toBeDefined();
      });
      fireEvent.change(screen.getByPlaceholderText('9500'), { target: { value: '5000' } });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      // Step 3: Hint explains submitting without 2 day photos saves as draft
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit billboard listing/i })).toBeDefined();
      });
      expect(
        screen.getByText(/submitting without 2 daylight photos will save your listing as a draft/i),
      ).toBeDefined();

      // Clicking Submit without 2 day photos saves as DRAFT, shows message, and does not call submitListing
      const submitBtn = screen.getByRole('button', { name: /submit billboard listing/i });
      expect(submitBtn.disabled).toBe(false);
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(createSpy).toHaveBeenCalledTimes(1);
        expect(submitSpy).not.toHaveBeenCalled();
        expect(
          screen.getByText(
            'Saved as draft — at least 2 daylight photos are required for verification. Add photos later from My Listings to submit for review.',
          ),
        ).toBeDefined();
        expect(screen.getByText('Draft Saved!')).toBeDefined();
      });
    });

    it('supports explicit Save as Draft button without images on brand-new listing', async () => {
      const createSpy = vi.spyOn(ownerListingApi, 'createListing').mockResolvedValueOnce({
        id: 206,
        status: 'DRAFT',
      });
      const submitSpy = vi.spyOn(ownerListingApi, 'submitListing');

      render(
        <MemoryRouter initialEntries={['/owners/listings/new']}>
          <Routes>
            <Route path="/owners/listings/new" element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      // Step 1
      fireEvent.change(screen.getByPlaceholderText(/andheri flyover/i), {
        target: { value: 'Explicit Draft Billboard' },
      });
      fireEvent.change(screen.getByPlaceholderText(/road \/ street/i), {
        target: { value: 'MG Road' },
      });
      fireEvent.change(screen.getByPlaceholderText('400053'), {
        target: { value: '411001' },
      });
      fireEvent.change(screen.getByPlaceholderText('Mumbai'), {
        target: { value: 'Pune' },
      });
      fireEvent.change(screen.getByPlaceholderText('Maharashtra'), {
        target: { value: 'Maharashtra' },
      });
      fireEvent.click(screen.getByText('Unipole').closest('.type-option'));
      fireEvent.change(screen.getByPlaceholderText('40'), { target: { value: '30' } });
      fireEvent.change(screen.getByPlaceholderText('20'), { target: { value: '15' } });
      fireEvent.change(screen.getByLabelText(/facing direction/i), {
        target: { value: 'North' },
      });
      const selects = document.querySelectorAll('select');
      fireEvent.change(selects[1], { target: { value: 'Highway' } });
      fireEvent.change(selects[2], { target: { value: 'Commuters' } });
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      // Step 2
      await waitFor(() => {
        expect(screen.getByPlaceholderText('9500')).toBeDefined();
      });
      fireEvent.change(screen.getByPlaceholderText('9500'), { target: { value: '5000' } });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      // Step 3: Click Save as Draft
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /save as draft/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /save as draft/i }));

      await waitFor(() => {
        expect(createSpy).toHaveBeenCalledTimes(1);
        expect(submitSpy).not.toHaveBeenCalled();
        expect(screen.getByText('Draft Saved!')).toBeDefined();
      });
    });

    it('surfaces error banner and remains on Step 3 when submitListing fails after updating a draft', async () => {
      const stateListing = {
        id: 97,
        name: 'Draft Billboard Submit Fail',
        status: 'DRAFT',
        addressLine1: 'Near Metro Station',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400053',
        type: 'UNIPOLE',
        widthFt: 30,
        heightFt: 15,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Commuters',
        startPrice: 85000,
        minBookingValue: 1,
        minBookingUnit: 'WEEKS',
        media: [
          { id: 201, category: 'DAY_PHOTO', storageKey: 'k1', isCover: true, displayOrder: 1 },
          { id: 202, category: 'DAY_PHOTO', storageKey: 'k2', isCover: false, displayOrder: 2 },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      vi.spyOn(ownerListingApi, 'updateListing').mockResolvedValueOnce({ id: 97, status: 'DRAFT' });
      vi.spyOn(ownerListingApi, 'submitListing').mockRejectedValueOnce({
        response: {
          data: {
            message: 'Server verification rejected submit.',
            errorCode: 'INVALID_STATE',
          },
        },
      });

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/97/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      // Step 1 -> Step 2 -> Step 3
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      await waitFor(() => {
        expect(screen.getByLabelText(/submit for review once saved/i)).toBeDefined();
      });
      fireEvent.click(screen.getByLabelText(/submit for review once saved/i));

      const submitBtn = screen.getByRole('button', { name: /save & submit for review/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText(/changes saved, but submitting for review failed/i)).toBeDefined();
        // User remains on Step 3, success screen is not shown
        expect(screen.queryByText('Billboard Updated!')).toBeNull();
      });
    });

    it('surfaces error banner and remains on Step 3 when setCover fails during edit save', async () => {
      const stateListing = {
        id: 99,
        name: 'Cover Change Billboard',
        status: 'ACTIVE',
        addressLine1: 'MG Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400053',
        type: 'UNIPOLE',
        widthFt: 30,
        heightFt: 15,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Commuters',
        startPrice: 85000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
        media: [
          {
            id: 301,
            category: 'DAY_PHOTO',
            url: 'https://img.com/301',
            isCover: true,
            displayOrder: 1,
          },
          {
            id: 302,
            category: 'DAY_PHOTO',
            url: 'https://img.com/302',
            isCover: false,
            displayOrder: 2,
          },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      vi.spyOn(ownerListingApi, 'updateListing').mockResolvedValueOnce({ id: 99 });
      vi.spyOn(ownerListingApi, 'setCover').mockRejectedValueOnce({
        response: { data: { message: 'Failed to update cover' } },
      });

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/99/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      // Step 1 -> Step 2 -> Step 3
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      // Select 302 as cover
      await waitFor(() => {
        expect(screen.getByLabelText('Set as cover photo')).toBeDefined();
      });
      fireEvent.click(screen.getByLabelText('Set as cover photo'));

      // Submit
      const submitBtn = screen.getByRole('button', { name: /submit billboard listing/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText(/setting cover photo failed/i)).toBeDefined();
        expect(screen.queryByText('Billboard Updated!')).toBeNull();
      });
    });

    it('editing an ACTIVE listing displays live listing notice warning only when media changes are pending', async () => {
      const stateListing = {
        id: 96,
        name: 'Live Active Billboard',
        status: 'ACTIVE',
        addressLine1: 'Near Metro Station',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400053',
        type: 'UNIPOLE',
        widthFt: 30,
        heightFt: 15,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Commuters',
        startPrice: 85000,
        minBookingValue: 1,
        minBookingUnit: 'WEEKS',
        media: [
          { id: 301, category: 'DAY_PHOTO', storageKey: 'k1', isCover: true, displayOrder: 1 },
          { id: 302, category: 'DAY_PHOTO', storageKey: 'k2', isCover: false, displayOrder: 2 },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/96/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      // Advance to Step 3
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      // Step 3: verify WarningBanner for ACTIVE listing is NOT present initially (zero pending changes)
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit billboard listing/i })).toBeDefined();
      });
      expect(screen.queryByText(/Live Listing Notice:/i)).toBeNull();

      // Verify Reference Guide link is present and points to /reference_guide.pdf
      const refGuideLink = screen.getByRole('link', {
        name: /View Media Reference Guide \(PDF\)/i,
      });
      expect(refGuideLink.getAttribute('href')).toBe('/reference_guide.pdf');
      expect(refGuideLink.getAttribute('target')).toBe('_blank');

      // Stage a removal of an existing photo
      const removeButtons = screen.getAllByRole('button', { name: /remove photo/i });
      expect(removeButtons.length).toBeGreaterThan(0);
      fireEvent.click(removeButtons[0]);

      // Now pending changes exist -> WarningBanner appears!
      await waitFor(() => {
        expect(screen.getByText(/Live Listing Notice:/i)).toBeDefined();
        expect(
          screen.getByText(/unpublish this active billboard from the marketplace/i),
        ).toBeDefined();
      });
    });

    it('does not invoke submitListing on edit submit when listing status is ACTIVE', async () => {
      const stateListing = {
        id: 92,
        name: 'Active Billboard Edit',
        status: 'ACTIVE',
        addressLine1: 'Worli Sea Face',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400018',
        type: 'LED_DIGITAL',
        widthFt: 40,
        heightFt: 20,
        facing: 'North',
        trafficType: 'Highway',
        audienceType: 'Commuters',
        startPrice: 500000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
        media: [
          { id: 901, category: 'DAY_PHOTO', storageKey: 'k1', isCover: true, displayOrder: 1 },
          { id: 902, category: 'DAY_PHOTO', storageKey: 'k2', isCover: false, displayOrder: 2 },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      vi.spyOn(ownerListingApi, 'updateListing').mockResolvedValueOnce({
        id: 92,
        status: 'ACTIVE',
      });
      const submitSpy = vi.spyOn(ownerListingApi, 'submitListing');
      window.scrollTo = vi.fn();

      const { fireEvent } = await import('@testing-library/react');

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/92/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      // Step 1 -> Step 2
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      // Step 2 -> Step 3
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      // Step 3 -> Submit
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit billboard listing/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /submit billboard listing/i }));

      await waitFor(() => {
        expect(ownerListingApi.updateListing).toHaveBeenCalledWith('92', expect.any(Object));
        expect(submitSpy).not.toHaveBeenCalled();
        expect(screen.getByText('Billboard Updated!')).toBeDefined();
        expect(
          screen.getByText('Your billboard listing has been successfully updated.'),
        ).toBeDefined();
      });
    });

    it('surfaces distinct retry error when submitListing fails after updateListing succeeded on REJECTED listing', async () => {
      const stateListing = {
        id: 93,
        name: 'Rejected Billboard Submit Failure',
        status: 'REJECTED',
        addressLine1: 'Near Metro Station',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400053',
        type: 'UNIPOLE',
        widthFt: 30,
        heightFt: 15,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Shoppers',
        startPrice: 350000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
        media: [
          { id: 931, category: 'DAY_PHOTO', storageKey: 'k1', isCover: true, displayOrder: 1 },
          { id: 932, category: 'DAY_PHOTO', storageKey: 'k2', isCover: false, displayOrder: 2 },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      vi.spyOn(ownerListingApi, 'updateListing').mockResolvedValueOnce({ id: 93, status: 'DRAFT' });
      vi.spyOn(ownerListingApi, 'submitListing').mockRejectedValueOnce({
        response: {
          status: 400,
          data: { message: 'At least 2 day photos are required to submit a billboard listing' },
        },
      });
      window.scrollTo = vi.fn();

      const { fireEvent } = await import('@testing-library/react');

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/93/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      // Step 1 -> Step 2
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      // Step 2 -> Step 3
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      // Step 3 -> Submit
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit billboard listing/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /submit billboard listing/i }));

      await waitFor(() => {
        expect(ownerListingApi.updateListing).toHaveBeenCalledWith('93', expect.any(Object));
        expect(screen.getByText(/Changes saved, but submitting for review failed/i)).toBeDefined();
        expect(screen.getByText(/At least 2 day photos are required/i)).toBeDefined();
        // Success screen must NOT be displayed
        expect(screen.queryByText('Billboard Updated!')).toBeNull();
      });
    });

    it('propagates network errors on submit and does not display success screen', async () => {
      const stateListing = {
        id: 99,
        name: 'Andheri West Screen',
        addressLine1: 'SV Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400058',
        type: 'LED_DIGITAL',
        widthFt: 20,
        heightFt: 10,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Shoppers',
        startPrice: 200000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
        media: [
          { id: 991, category: 'DAY_PHOTO', storageKey: 'k1', isCover: true, displayOrder: 1 },
          { id: 992, category: 'DAY_PHOTO', storageKey: 'k2', isCover: false, displayOrder: 2 },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      const networkError = new Error('Network Error');
      vi.spyOn(ownerListingApi, 'updateListing').mockRejectedValueOnce(networkError);
      window.scrollTo = vi.fn();

      const { fireEvent } = await import('@testing-library/react');

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/99/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit billboard listing/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /submit billboard listing/i }));

      // Network error must NOT be swallowed: success screen should not render
      await waitFor(() => {
        expect(screen.queryByText('Billboard Updated!')).toBeNull();
      });
    });

    it('blocks wizard progression when f_bbGroundHeight is out of range (> 300)', async () => {
      const stateListing = {
        id: 99,
        name: 'Andheri West Screen',
        addressLine1: 'SV Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400058',
        type: 'LED_DIGITAL',
        widthFt: 20,
        heightFt: 10,
        groundHeightFt: 15,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Shoppers',
        startPrice: 200000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      window.scrollTo = vi.fn();
      const { fireEvent } = await import('@testing-library/react');

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/99/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      // Ground height input has standard type="number" with min=0, max=300
      const groundInput = screen.getByPlaceholderText('30');
      expect(groundInput.getAttribute('type')).toBe('number');
      expect(groundInput.getAttribute('min')).toBe('0');
      expect(groundInput.getAttribute('max')).toBe('300');
      expect(screen.getByText('Allowed range: 0–300 ft')).toBeDefined();

      // Type 350 into ground height input
      fireEvent.change(groundInput, { target: { value: '350' } });
      fireEvent.blur(groundInput);

      // Verify inline error appears
      expect(screen.getByText('Ground height cannot exceed 300 ft.')).toBeDefined();

      // Attempt to click Continue
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      // Wizard must be blocked on Step 1
      expect(screen.queryByRole('button', { name: /continue to media uploads/i })).toBeNull();
      expect(screen.getAllByText('Ground height cannot exceed 300 ft.').length).toBeGreaterThan(0);
    });

    it('allows wizard progression when f_bbGroundHeight has valid decimal formats (.5 and 15.)', async () => {
      const stateListing = {
        id: 99,
        name: 'Andheri West Screen',
        addressLine1: 'SV Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400058',
        type: 'LED_DIGITAL',
        widthFt: 20,
        heightFt: 10,
        groundHeightFt: 15,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Shoppers',
        startPrice: 200000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      window.scrollTo = vi.fn();
      const { fireEvent } = await import('@testing-library/react');

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/99/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      // Type .5 into ground height input
      const groundInput = screen.getByPlaceholderText('30');
      fireEvent.change(groundInput, { target: { value: '.5' } });
      fireEvent.blur(groundInput);

      // No error message
      expect(screen.queryByText(/Enter a value between/i)).toBeNull();
      expect(screen.queryByText(/Enter a valid number/i)).toBeNull();

      // Next test trailing dot decimal 15.
      fireEvent.change(groundInput, { target: { value: '15.' } });
      fireEvent.blur(groundInput);
      expect(screen.queryByText(/Enter a value between/i)).toBeNull();
      expect(screen.queryByText(/Enter a valid number/i)).toBeNull();
      expect(screen.queryByText('Enter a valid number.')).toBeNull();

      // Click Continue
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      // Successfully advances to Step 2
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
    });
  });

  describe('Submit error handling (FieldFormatError vs Generic TypeError)', () => {
    it('surfaces user-facing message when mapper throws FieldFormatError', async () => {
      const mockMapper = vi.fn().mockImplementation(() => {
        throw new FieldFormatError(
          'f_bbGroundHeight',
          'Invalid numeric value for groundHeightFt: "15abc"',
          'Ground height must be a valid number (e.g. 15 or 24.5).',
        );
      });

      const handler = createSubmitHandler({
        isEdit: true,
        id: '42',
        mapPayload: mockMapper,
        apiClient: { updateListing: vi.fn() },
      });

      await expect(handler({ data: { f_bbGroundHeight: '15abc' } })).rejects.toThrow(
        'Ground height must be a valid number (e.g. 15 or 24.5).',
      );
    });

    it('re-throws unhandled generic TypeError from mapper without mislabeling as ground height', async () => {
      const mockMapper = vi.fn().mockImplementation(() => {
        throw new TypeError('Cannot read properties of undefined (reading "foo")');
      });

      const handler = createSubmitHandler({
        isEdit: true,
        id: '42',
        mapPayload: mockMapper,
        apiClient: { updateListing: vi.fn() },
      });

      await expect(handler({ data: {} })).rejects.toThrow(TypeError);
      await expect(handler({ data: {} })).rejects.toThrow(
        'Cannot read properties of undefined (reading "foo")',
      );
    });

    it('surfaces normal fallback message when fetch/network throws generic TypeError on network failure', async () => {
      const mockApiClient = {
        updateListing: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
      };

      const handler = createSubmitHandler({
        isEdit: true,
        id: '42',
        mapPayload: vi.fn().mockReturnValue({ name: 'Valid Board' }),
        apiClient: mockApiClient,
        env: { DEV: false },
      });

      // Must surface the normal fallback message, NOT a ground-height error!
      await expect(handler({ data: {} })).rejects.toThrow('Failed to update billboard listing.');
    });

    it('propagates 401/403 auth errors instead of faking success (issue #43)', async () => {
      const authError = Object.assign(new Error('Unauthorized'), {
        response: { status: 401 },
      });
      const handler = createSubmitHandler({
        isEdit: false,
        mapPayload: vi.fn().mockReturnValue({ name: 'Valid Board' }),
        apiClient: { createListing: vi.fn().mockRejectedValue(authError) },
      });

      // Even in dev the handler must reject so the wizard never shows a false
      // SuccessScreen while the listing was never persisted.
      await expect(handler({ data: {} })).rejects.toThrow('Failed to create billboard listing.');
    });
  });

  describe('Step 2 Availability Calendar Persistence in Create and Edit Modes', () => {
    afterEach(() => {
      cleanup();
      vi.restoreAllMocks();
    });

    it('sends initial blockedRanges from Step 2 when creating a new listing', async () => {
      window.scrollTo = vi.fn();
      const createSpy = vi
        .spyOn(ownerListingApi, 'createListing')
        .mockResolvedValueOnce({ id: 501 });
      const syncMediaSpy = vi.spyOn(ownerListingApi, 'syncMedia').mockResolvedValueOnce({});
      const submitSpy = vi.spyOn(ownerListingApi, 'submitListing').mockResolvedValueOnce({});

      const now = new Date();
      // Navigate to next month so all days 5..7 are strictly in the future
      const nextMonth = now.getMonth() === 11 ? 0 : now.getMonth() + 1;
      const nextMonthYear = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
      const startDayKey = formatDateKey(nextMonthYear, nextMonth, 5);
      const endDayKey = formatDateKey(nextMonthYear, nextMonth, 7);

      render(
        <MemoryRouter initialEntries={[ROUTES.newBillboardListing]}>
          <Routes>
            <Route path={ROUTES.newBillboardListing} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      // Step 1 inputs
      fireEvent.change(screen.getByPlaceholderText(/Andheri Flyover/i), {
        target: { value: 'Marine Drive Hoarding' },
      });
      fireEvent.change(screen.getByPlaceholderText(/Road \/ Street \/ Highway name/i), {
        target: { value: 'Marine Drive' },
      });
      fireEvent.change(screen.getByPlaceholderText('Mumbai'), { target: { value: 'Mumbai' } });
      fireEvent.change(screen.getByPlaceholderText('Maharashtra'), {
        target: { value: 'Maharashtra' },
      });
      fireEvent.change(screen.getByPlaceholderText('400053'), { target: { value: '400020' } });
      fireEvent.click(screen.getByText('LED Digital').closest('.type-option'));
      fireEvent.change(screen.getByPlaceholderText('40'), { target: { value: '40' } });
      fireEvent.change(screen.getByPlaceholderText('20'), { target: { value: '20' } });

      const selects = screen.getAllByRole('combobox');
      fireEvent.change(selects[0], { target: { value: 'North' } });
      fireEvent.change(selects[1], { target: { value: 'Highway' } });
      fireEvent.change(selects[2], { target: { value: 'Commuters' } });

      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /next month/i })).toBeDefined();
      });

      // Enter starting rate
      fireEvent.change(screen.getByPlaceholderText('9500'), { target: { value: '9500' } });

      // Block 5th..7th of next month in AvailabilityCalendar
      fireEvent.click(screen.getByRole('button', { name: /next month/i }));
      fireEvent.click(document.querySelector(`[data-date="${startDayKey}"]`));
      fireEvent.click(document.querySelector(`[data-date="${endDayKey}"]`));
      expect(screen.getByText('3 days marked as blocked')).toBeDefined();

      // Advance to Step 3 and add 2 daylight photos
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit billboard listing/i })).toBeDefined();
      });

      const fileInputs = document.querySelectorAll('input[type="file"]');
      const f1 = new File(['img1'], 'day1.jpg', { type: 'image/jpeg' });
      const f2 = new File(['img2'], 'day2.jpg', { type: 'image/jpeg' });
      fireEvent.change(fileInputs[0], { target: { files: [f1, f2] } });

      fireEvent.click(screen.getByRole('button', { name: /submit billboard listing/i }));

      await waitFor(() => {
        expect(createSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'Marine Drive Hoarding',
            blockedRanges: [{ startDate: startDayKey, endDate: endDayKey }],
          }),
        );
      });
      expect(syncMediaSpy).toHaveBeenCalledTimes(1);
      expect(submitSpy).toHaveBeenCalledWith(501);
    });

    it('hydrates availability and syncs modified blocked dates in edit mode', async () => {
      window.scrollTo = vi.fn();
      const now = new Date();
      const firstOfMonth = formatDateKey(now.getFullYear(), now.getMonth(), 1);
      const nextMonth = now.getMonth() === 11 ? 0 : now.getMonth() + 1;
      const nextMonthYear = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
      const existingBlocked = formatDateKey(nextMonthYear, nextMonth, 10);
      const bookedDay = addDays(existingBlocked, 2);
      const newlyBlocked = addDays(existingBlocked, 4);

      const stateListing = {
        id: 88,
        name: 'Edit Calendar Unipole',
        status: 'ACTIVE',
        addressLine1: 'Worli Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400018',
        type: 'UNIPOLE',
        widthFt: 30,
        heightFt: 15,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Commuters',
        startPrice: 300000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
        media: [
          { id: 1, category: 'DAY_PHOTO', url: '/m/1.jpg' },
          { id: 2, category: 'DAY_PHOTO', url: '/m/2.jpg' },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      vi.spyOn(ownerListingApi, 'updateListing').mockResolvedValueOnce(stateListing);
      vi.spyOn(availabilityApi, 'getListingAvailability').mockResolvedValueOnce({
        blocks: [
          {
            id: 1,
            startDate: existingBlocked,
            endDate: existingBlocked,
            blockType: 'OWNER_BLOCKED',
          },
          { id: 2, startDate: bookedDay, endDate: bookedDay, blockType: 'CONFIRMED_BOOKING' },
        ],
        etag: '"edit-etag-1"',
        today: firstOfMonth,
      });
      const syncAvailSpy = vi
        .spyOn(availabilityApi, 'syncListingAvailability')
        .mockResolvedValueOnce({ blocks: [], etag: '"edit-etag-2"', today: firstOfMonth });

      render(
        <MemoryRouter
          initialEntries={[
            { pathname: '/owners/listings/88/edit', state: { listing: stateListing } },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /next month/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /next month/i }));

      await waitFor(() => {
        const preBlockedCell = document.querySelector(`[data-date="${existingBlocked}"]`);
        expect(preBlockedCell.classList.contains('blocked')).toBe(true);
      });
      expect(
        document.querySelector(`[data-date="${bookedDay}"]`).classList.contains('booked'),
      ).toBe(true);

      // Block one additional day (twice click for single day range)
      const newCell = document.querySelector(`[data-date="${newlyBlocked}"]`);
      fireEvent.click(newCell);
      fireEvent.click(newCell);

      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit billboard listing/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /submit billboard listing/i }));

      await waitFor(() => {
        expect(syncAvailSpy).toHaveBeenCalledWith(
          '88',
          [
            { startDate: existingBlocked, endDate: existingBlocked },
            { startDate: newlyBlocked, endDate: newlyBlocked },
          ],
          '"edit-etag-1"',
        );
      });
    });
  });

  describe('Minimum Booking Duration Validation (Issue #49 - MB-05, MB-06)', () => {
    it('rejects values greater than 1000 with specific upper-bound error in Step 2 validation', () => {
      const showToast = vi.fn();
      const result = validate(2, {
        data: { f_startPrice: '5000', f_minBookingValue: '1001', f_minBookingUnit: 'MONTHS' },
        showToast,
      });
      expect(result).toBe(false);
      expect(showToast).toHaveBeenCalledWith(
        'Minimum booking duration cannot exceed 1000.',
        'error',
      );
    });

    it('rejects decimal values with whole number error in Step 2 validation', () => {
      const showToast = vi.fn();
      const result = validate(2, {
        data: { f_startPrice: '5000', f_minBookingValue: '1.5', f_minBookingUnit: 'MONTHS' },
        showToast,
      });
      expect(result).toBe(false);
      expect(showToast).toHaveBeenCalledWith(
        'Minimum booking duration must be a whole number.',
        'error',
      );
    });

    it('rejects non-positive and zero values in Step 2 validation', () => {
      const showToast = vi.fn();
      const result = validate(2, {
        data: { f_startPrice: '5000', f_minBookingValue: '0', f_minBookingUnit: 'MONTHS' },
        showToast,
      });
      expect(result).toBe(false);
      expect(showToast).toHaveBeenCalledWith(
        'Please enter a valid minimum booking duration.',
        'error',
      );
    });

    it('accepts valid integer minimum booking duration within 1-1000', () => {
      const showToast = vi.fn();
      const result = validate(2, {
        data: { f_startPrice: '5000', f_minBookingValue: '1000', f_minBookingUnit: 'MONTHS' },
        showToast,
      });
      expect(result).toBe(true);
      expect(showToast).not.toHaveBeenCalled();
    });
  });

  describe('Chunked media sync in NewBillboardListing', () => {
    it('chunks large payloads across sequential syncMedia calls and surfaces partial-edit error on mid-sequence failure', async () => {
      window.scrollTo = vi.fn();
      const stateListing = {
        id: 95,
        name: 'Chunked Edit Billboard',
        status: 'ACTIVE',
        addressLine1: 'MG Road',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411001',
        type: 'UNIPOLE',
        widthFt: 30,
        heightFt: 15,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Commuters',
        startPrice: 5000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
        media: [
          { id: 10, category: 'DAY_PHOTO', isCover: true, fileUrl: 'a.jpg' },
          { id: 11, category: 'DAY_PHOTO', isCover: false, fileUrl: 'b.jpg' },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      const updateSpy = vi.spyOn(ownerListingApi, 'updateListing').mockResolvedValueOnce({});
      const syncMediaSpy = vi
        .spyOn(ownerListingApi, 'syncMedia')
        .mockResolvedValueOnce([{ id: 12 }])
        .mockRejectedValueOnce(new Error('Chunk 2 failed'));

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owner/listings/95/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path="/owner/listings/:id/edit" element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      // Navigate to Step 3 (Media Uploads)
      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit billboard listing/i })).toBeDefined();
      });

      const makeSizedFile = (name, type, sizeBytes) => {
        const f = new File(['x'], name, { type });
        Object.defineProperty(f, 'size', { value: sizeBytes });
        return f;
      };
      const fileInputs = document.querySelectorAll('input[type="file"]');
      fireEvent.change(fileInputs[0], {
        target: {
          files: [
            makeSizedFile('day1.jpg', 'image/jpeg', 9 * 1024 * 1024),
            makeSizedFile('day2.jpg', 'image/jpeg', 9 * 1024 * 1024),
          ],
        },
      });
      fireEvent.change(fileInputs[3], {
        target: {
          files: [makeSizedFile('tour.mp4', 'video/mp4', 35 * 1024 * 1024)],
        },
      });

      fireEvent.click(screen.getByRole('button', { name: /submit billboard listing/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledTimes(1);
        expect(syncMediaSpy).toHaveBeenCalledTimes(2);
        expect(
          screen.getByText(/Some changes were saved \(2 of 3 files uploaded\)/i),
        ).toBeDefined();
      });
    });

    it('blocks non-draft edit submit when staging a day photo for deletion drops surviving day photos below 2', async () => {
      const stateListing = {
        id: 210,
        name: 'Active Staged Delete Check',
        status: 'ACTIVE',
        addressLine1: 'Link Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400053',
        type: 'HOARDING',
        widthFt: 40,
        heightFt: 20,
        facing: 'North',
        trafficType: 'City / Urban',
        audienceType: 'Commuters',
        startPrice: 10000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
        media: [
          { id: 501, category: 'DAY_PHOTO', url: 'https://example.com/day1.jpg', isCover: true },
          { id: 502, category: 'DAY_PHOTO', url: 'https://example.com/day2.jpg', isCover: false },
        ],
      };

      vi.spyOn(ownerListingApi, 'getListing').mockResolvedValueOnce(stateListing);
      const updateSpy = vi.spyOn(ownerListingApi, 'updateListing');

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/owners/listings/210/edit',
              state: { listing: stateListing },
            },
          ]}
        >
          <Routes>
            <Route path={ROUTES.editBillboardListingPath} element={<NewBillboardListing />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Edit Billboard Listing')).toBeDefined();
      });

      fireEvent.click(screen.getByRole('button', { name: /continue to pricing & availability/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /continue to media uploads/i })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: /continue to media uploads/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit billboard listing/i })).toBeDefined();
      });

      // Stage 1 of the 2 existing day photos for deletion (leaving only 1 surviving day photo)
      const removeBtns = screen.getAllByRole('button', { name: /remove photo/i });
      fireEvent.click(removeBtns[0]);

      // Clicking Submit must be blocked before calling updateListing
      fireEvent.click(screen.getByRole('button', { name: /submit billboard listing/i }));
      await waitFor(() => {
        expect(
          screen.getByText(
            'At least 2 daylight photos are required to submit a billboard listing.',
          ),
        ).toBeDefined();
      });
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });
});
