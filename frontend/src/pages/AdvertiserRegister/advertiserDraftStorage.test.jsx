import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import { RegisterProvider } from '@/features/register';
import { Step1, Step3 } from './steps';
import {
  ADVERTISER_DRAFT_MAX_AGE_MS,
  ADVERTISER_DRAFT_TTL_MS,
  clearAdvertiserRegisterDraft,
  draftKeyFor,
  loadAdvertiserRegisterDraft,
  saveAdvertiserRegisterDraft,
} from './advertiserDraftStorage';

describe('advertiserDraftStorage', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
  });

  it('persists allowlisted fields, verified email/phone, and industries while excluding secrets', () => {
    saveAdvertiserRegisterDraft(
      {
        f_loginEmail: 'adv@example.com',
        f_verifiedLoginEmail: 'adv@example.com',
        f_password: 'Secret@123',
        f_confirmPassword: 'Secret@123',
        f_termsAccept: true,
        f_companyName: 'Nimbus Foods',
        f_phone: '9876543210',
        f_phoneVerified: true,
        f_verifiedPhone: '9876543210',
      },
      { industries: ['FMCG', 'Retail'] },
      null,
      () => 1000,
    );

    const raw = JSON.parse(sessionStorage.getItem(draftKeyFor(null)));
    expect(raw.fields.f_password).toBeUndefined();
    expect(raw.fields.f_confirmPassword).toBeUndefined();
    expect(raw.fields.f_termsAccept).toBeUndefined();
    expect(raw.fields.f_verifiedLoginEmail).toBe('adv@example.com');
    expect(raw.fields.f_phoneVerified).toBe(true);
    expect(raw.fields.f_verifiedPhone).toBe('9876543210');
    expect(raw.selections).toEqual({ industries: ['FMCG', 'Retail'] });

    const loaded = loadAdvertiserRegisterDraft(null, () => 1000 + ADVERTISER_DRAFT_TTL_MS - 1);
    expect(loaded.fields.f_companyName).toBe('Nimbus Foods');
    expect(loaded.selections.industries).toEqual(['FMCG', 'Retail']);
  });

  it('expires drafts after sliding TTL or hard max age', () => {
    saveAdvertiserRegisterDraft({ f_companyName: 'Nimbus' }, {}, null, () => 1000);
    expect(loadAdvertiserRegisterDraft(null, () => 1000 + ADVERTISER_DRAFT_TTL_MS + 1)).toBeNull();

    saveAdvertiserRegisterDraft({ f_companyName: 'Nimbus' }, {}, null, () => 1000);
    expect(
      loadAdvertiserRegisterDraft(null, () => 1000 + ADVERTISER_DRAFT_MAX_AGE_MS + 1),
    ).toBeNull();
  });

  it('clears all advertiser drafts on clearAdvertiserRegisterDraft', () => {
    saveAdvertiserRegisterDraft({ f_companyName: 'Anon' }, {}, null);
    saveAdvertiserRegisterDraft({ f_companyName: 'User' }, {}, 42);
    clearAdvertiserRegisterDraft();
    expect(loadAdvertiserRegisterDraft(null)).toBeNull();
    expect(loadAdvertiserRegisterDraft(42)).toBeNull();
  });

  it('keeps verified email and phone verified when restored from draft', () => {
    saveAdvertiserRegisterDraft(
      {
        f_loginEmail: 'adv@example.com',
        f_verifiedLoginEmail: 'adv@example.com',
        f_email: 'adv@example.com',
        f_phone: '9876543210',
        f_phoneVerified: true,
        f_verifiedPhone: '9876543210',
      },
      {},
      null,
    );

    const draft = loadAdvertiserRegisterDraft(null);
    render(
      <AuthContext.Provider value={{ user: null, isAuthenticated: false }}>
        <MemoryRouter>
          <RegisterProvider initialData={draft.fields} initialSelections={draft.selections}>
            <Step1 />
            <Step3 />
          </RegisterProvider>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(screen.getAllByText('Email verified')).toHaveLength(2);
    expect(screen.getByText('Mobile verified')).toBeDefined();
  });
});
