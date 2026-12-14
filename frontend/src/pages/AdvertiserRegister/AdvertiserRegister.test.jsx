import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import { RegisterProvider } from '@/features/register';
import { Step1, Step3 } from './steps';
import { validate as validateAdvertiser } from './AdvertiserRegister';
import { mapAdvertiser } from '@/features/auth/registrationMappers';
import { MSG } from '@/lib/validators';

describe('AdvertiserRegister Pincode Validation', () => {
  const baseData = {
    f_firstName: 'Rohan',
    f_desig: 'Head of Growth',
    f_email: 'rohan@example.com',
    f_phone: '9876543210',
    f_addressLine1: '12 MG Road',
    f_city: 'Bengaluru',
    f_state: 'Karnataka',
  };

  it('fails Step 3 if pincode is blank', () => {
    const showToast = vi.fn();
    const result = validateAdvertiser(3, {
      data: { ...baseData, f_pincode: '' },
      selections: {},
      showToast,
    });
    expect(result).toBe(false);
    expect(showToast).toHaveBeenCalledWith('Please enter your pincode.', 'error');
  });

  it('fails Step 3 if pincode starts with 0', () => {
    const showToast = vi.fn();
    const result = validateAdvertiser(3, {
      data: { ...baseData, f_pincode: '012345' },
      selections: {},
      showToast,
    });
    expect(result).toBe(false);
    expect(showToast).toHaveBeenCalledWith(
      'Please enter a valid 6-digit PIN code (cannot start with 0).',
      'error',
    );
  });

  it('passes Step 3 if pincode is a valid 6-digit number starting with 1-9', () => {
    const showToast = vi.fn();
    const result = validateAdvertiser(3, {
      data: { ...baseData, f_pincode: '560001' },
      selections: {},
      showToast,
    });
    expect(result).toBe(true);
  });

  it('displays inline error on blur when f_pincode starts with 0', () => {
    render(
      <AuthContext.Provider value={{ user: null, isAuthenticated: false }}>
        <MemoryRouter>
          <RegisterProvider initialData={{ f_pincode: '' }}>
            <Step3 />
          </RegisterProvider>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    const pinInput = screen.getByPlaceholderText('400001');
    fireEvent.change(pinInput, { target: { value: '012345' } });
    fireEvent.blur(pinInput);

    expect(pinInput.classList.contains('invalid')).toBe(true);
    expect(screen.getByText(MSG.pincode)).toBeDefined();
  });

  it('verifies login email OTP in Step 1 and reuses verification in Step 3 when same email is used', () => {
    render(
      <AuthContext.Provider value={{ user: null, isAuthenticated: false }}>
        <MemoryRouter>
          <RegisterProvider initialData={{ f_loginEmail: 'adv@example.com' }}>
            <Step1 />
            <Step3 />
          </RegisterProvider>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    const sendButtons = screen.getAllByRole('button', { name: /Send OTP to verify email/i });
    expect(sendButtons).toHaveLength(2);

    // Verify Step 1 login email with 123456
    fireEvent.click(sendButtons[0]);
    const digitInputs = screen.getAllByLabelText(/OTP digit/i);
    '123456'.split('').forEach((d, idx) => {
      fireEvent.change(digitInputs[idx], { target: { value: d } });
    });
    fireEvent.click(screen.getByRole('button', { name: /^Verify$/i }));

    // Use same email in Step 3 -> automatically shows Email verified without re-verifying
    fireEvent.click(screen.getByRole('button', { name: /Use same email as Login Setup/i }));
    expect(screen.getAllByText('Email verified')).toHaveLength(2);
  });

  it('requires mobile OTP in Step 3 wizard flow and omits project in mapAdvertiser when skipped', () => {
    const showToast = vi.fn();
    const res = validateAdvertiser(3, {
      data: {
        ...baseData,
        f_pincode: '560001',
        f_loginEmail: 'rohan@example.com',
        f_verifiedLoginEmail: 'rohan@example.com',
        f_phoneVerified: false,
      },
      selections: {},
      showToast,
    });
    expect(res).toBe(false);
    expect(showToast).toHaveBeenCalledWith(
      'Please verify your mobile number with OTP before continuing.',
      'error',
    );

    const mapped = mapAdvertiser(
      { ...baseData, f_pincode: '560001', f_loginEmail: 'rohan@example.com', f_termsAccept: true },
      { industries: ['FMCG'] },
    );
    expect(mapped.project).toBeNull();
  });
});
