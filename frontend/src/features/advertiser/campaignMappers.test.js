import { describe, it, expect } from 'vitest';
import {
  createEmptyCampaignForm,
  extractServerFieldErrors,
  getCampaignFieldErrors,
  getFirstErrorStep,
  mapCampaignToFormData,
  mapFormDataToCampaignPayload,
  serializeCampaignFormState,
} from './campaignMappers';

describe('campaignMappers', () => {
  it('maps a title-only draft payload with all optional fields normalized to null', () => {
    const { initialData, initialSelections } = createEmptyCampaignForm();
    const payload = mapFormDataToCampaignPayload(
      { ...initialData, f_projectTitle: '  Summer Launch  ', f_startDate: '   ', f_duration: '' },
      initialSelections,
      { submit: false },
    );

    expect(payload).toEqual({
      title: 'Summer Launch',
      description: null,
      targetAudience: null,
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

  it('maps a full submit payload and includes version when provided', () => {
    const payload = mapFormDataToCampaignPayload(
      {
        f_projectTitle: 'Diwali Campaign',
        f_projectDesc: 'City-wide billboards',
        f_targetAudience: 'Families',
        f_targetLocation: 'Mumbai, Pune',
        f_startDate: '2026-11-01',
        f_endDate: '2026-11-30',
        f_duration: '1 month',
        f_budgetMinValue: '50',
        f_budgetMinUnit: 'thousand',
        f_budgetMaxValue: '2',
        f_budgetMaxUnit: 'lakh',
        f_flexBudget: 'yes',
        f_quoteCount: '5',
      },
      { agencyPref: ['verified', 'local', 'verified'] },
      { submit: true, version: 3 },
    );

    expect(payload).toEqual({
      title: 'Diwali Campaign',
      description: 'City-wide billboards',
      targetAudience: 'Families',
      targetLocation: 'Mumbai, Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      duration: '1 month',
      budgetMinValue: 50,
      budgetMinUnit: 'thousand',
      budgetMaxValue: 2,
      budgetMaxUnit: 'lakh',
      flexibleBudget: true,
      quotationsRequired: '5',
      agencyPreferences: ['verified', 'local'],
      submit: true,
      version: 3,
    });
  });

  it('round-trips a brief response through mapCampaignToFormData and back', () => {
    const brief = {
      id: 7,
      title: 'Transit Push',
      description: 'Bus shelters and metro wraps',
      targetAudience: 'Office commuters',
      targetLocation: 'Bengaluru',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      duration: '1 month',
      budgetMinValue: 1,
      budgetMinUnit: 'lakh',
      budgetMaxValue: 4,
      budgetMaxUnit: 'lakh',
      flexibleBudget: true,
      quotationsRequired: '10',
      agencyPreferences: ['national'],
      version: 5,
    };

    const { initialData, initialSelections } = mapCampaignToFormData(brief);
    const payload = mapFormDataToCampaignPayload(initialData, initialSelections, {
      submit: true,
      version: brief.version,
    });

    expect(payload.title).toBe('Transit Push');
    expect(payload.budgetMinValue).toBe(1);
    expect(payload.budgetMaxValue).toBe(4);
    expect(payload.flexibleBudget).toBe(true);
    expect(payload.quotationsRequired).toBe('10');
    expect(payload.agencyPreferences).toEqual(['national']);
    expect(payload.version).toBe(5);
  });

  it('validates non-blank optional fields even in draft mode', () => {
    const errors = getCampaignFieldErrors(
      {
        f_projectTitle: 'Valid Draft Title',
        f_startDate: '2026-12-10',
        f_endDate: '2026-12-01',
        f_budgetMinValue: '5',
        f_budgetMinUnit: 'lakh',
        f_budgetMaxValue: '1',
        f_budgetMaxUnit: 'lakh',
      },
      { agencyPref: [] },
      { strict: false },
    );

    expect(errors.f_projectTitle).toBeUndefined();
    expect(errors.f_projectDesc).toBeUndefined();
    expect(errors.f_endDate).toMatch(/on or after/i);
    expect(errors.f_budgetMaxValue).toMatch(/greater than or equal/i);
  });

  it('enforces required fields in strict submit mode', () => {
    const { initialData, initialSelections } = createEmptyCampaignForm();
    const errors = getCampaignFieldErrors(initialData, initialSelections, { strict: true });

    expect(errors.f_projectTitle).toBeTruthy();
    expect(errors.f_projectDesc).toBeTruthy();
    expect(errors.f_targetAudience).toBeTruthy();
    expect(errors.f_targetLocation).toBeTruthy();
    expect(errors.f_startDate).toBeTruthy();
    expect(errors.f_endDate).toBeTruthy();
    expect(errors.f_duration).toBeTruthy();
    expect(errors.f_budgetMinValue).toBeTruthy();
    expect(errors.f_budgetMaxValue).toBeTruthy();
    expect(errors.f_quoteCount).toBeTruthy();
    expect(errors.agencyPref).toBeTruthy();
  });

  it('maps server fieldErrors keys to form keys and finds first failing step', () => {
    const err = {
      response: {
        data: {
          message: 'Validation failed',
          fieldErrors: {
            'agencyPreferences[0]': 'Select valid agency preferences.',
            title: 'Title is too long.',
          },
        },
      },
    };

    const parsed = extractServerFieldErrors(err);
    expect(parsed.fieldErrors).toEqual({
      agencyPref: 'Select valid agency preferences.',
      f_projectTitle: 'Title is too long.',
    });
    expect(parsed.firstStep).toBe(1);
    expect(getFirstErrorStep({ agencyPref: 'Required' })).toBe(2);
  });

  it('serializes normalized state identically for no-op edits', () => {
    const a = serializeCampaignFormState(
      { f_projectTitle: 'Test', f_budgetMinUnit: 'lakh' },
      { agencyPref: ['local', 'verified'] },
    );
    const b = serializeCampaignFormState(
      { f_projectTitle: '  Test  ', f_budgetMinUnit: 'lakh' },
      { agencyPref: ['verified', 'local'] },
    );
    expect(a).toBe(b);
  });
});
