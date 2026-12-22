import { describe, it, expect } from 'vitest';
import {
  createEmptyCampaignForm,
  deriveCampaignDuration,
  deriveCampaignDurationDays,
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

  it('maps a full submit payload and includes version when provided', () => {
    const payload = mapFormDataToCampaignPayload(
      {
        f_projectTitle: 'Diwali Campaign',
        f_projectDesc: 'City-wide billboards',
        f_trafficType: 'CITY_URBAN',
        f_targetAudience: 'COMMUTERS',
        f_coverageScope: 'CITY',
        f_targetCities: ['Mumbai', 'Pune'],
        f_targetAreaNote: 'Bandra',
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
      trafficType: 'CITY_URBAN',
      trafficTypeOther: null,
      audienceType: 'COMMUTERS',
      audienceTypeOther: null,
      targetAudience: null,
      coverageScope: 'CITY',
      targetStates: [],
      targetCities: ['Mumbai', 'Pune'],
      targetAreaNote: 'Bandra',
      targetLocation: null,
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
    expect(payload.audienceType).toBe('OTHER');
    expect(payload.audienceTypeOther).toBe('Office commuters');
    expect(payload.budgetMinValue).toBe(1);
    expect(payload.budgetMaxValue).toBe(4);
    expect(payload.flexibleBudget).toBe(true);
    expect(payload.quotationsRequired).toBe('10');
    expect(payload.agencyPreferences).toEqual(['national']);
    expect(payload.version).toBe(5);
  });

  it('maps structured LOV trafficType and audienceType separately', () => {
    const both = mapCampaignToFormData({
      trafficType: 'CITY_URBAN',
      trafficTypeOther: null,
      audienceType: 'COMMUTERS',
      audienceTypeOther: null,
    });
    expect(both.initialData.f_trafficType).toBe('CITY_URBAN');
    expect(both.initialData.f_trafficOther).toBe('');
    expect(both.initialData.f_targetAudience).toBe('COMMUTERS');
    expect(both.initialData.f_targetAudienceOther).toBe('');

    const combinedPayload = mapFormDataToCampaignPayload(both.initialData, both.initialSelections, {
      submit: true,
    });
    expect(combinedPayload.trafficType).toBe('CITY_URBAN');
    expect(combinedPayload.trafficTypeOther).toBeNull();
    expect(combinedPayload.audienceType).toBe('COMMUTERS');
    expect(combinedPayload.audienceTypeOther).toBeNull();

    const legacy = mapCampaignToFormData({ targetAudience: 'Luxury shoppers aged 30-50' });
    expect(legacy.initialData.f_trafficType).toBe('');
    expect(legacy.initialData.f_targetAudience).toBe('OTHER');
    expect(legacy.initialData.f_targetAudienceOther).toBe('Luxury shoppers aged 30-50');

    const custom = mapFormDataToCampaignPayload(
      {
        f_projectTitle: 'Custom Test',
        f_trafficType: 'OTHER',
        f_trafficOther: 'Airport Corridor',
        f_targetAudience: 'OTHER',
        f_targetAudienceOther: 'Business flyers',
      },
      { agencyPref: [] },
      { submit: true },
    );
    expect(custom.trafficType).toBe('OTHER');
    expect(custom.trafficTypeOther).toBe('Airport Corridor');
    expect(custom.audienceType).toBe('OTHER');
    expect(custom.audienceTypeOther).toBe('Business flyers');
  });

  it('requires trafficType and f_targetAudienceOther when other in strict mode', () => {
    const errors = getCampaignFieldErrors(
      {
        f_projectTitle: 'Valid Title',
        f_trafficType: '',
        f_targetAudience: 'other',
        f_targetAudienceOther: '   ',
      },
      { agencyPref: [] },
      { strict: true },
    );
    expect(errors.f_trafficType).toMatch(/preferred area type/i);
    expect(errors.f_targetAudienceOther).toMatch(/describe/i);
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
    expect(errors.f_trafficType).toBeTruthy();
    expect(errors.f_targetAudience).toBeTruthy();
    expect(errors.f_targetCities).toBeTruthy();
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

  it('auto-derives campaign duration buckets from start and end dates', () => {
    expect(deriveCampaignDurationDays('2026-11-01', '2026-11-30')).toBe(30);
    expect(deriveCampaignDuration('2026-11-01', '2026-11-05')).toBe('Less than 1 week');
    expect(deriveCampaignDuration('2026-11-01', '2026-11-10')).toBe('1–2 weeks');
    expect(deriveCampaignDuration('2026-11-01', '2026-11-30')).toBe('1 month');
    expect(deriveCampaignDuration('2026-11-01', '2027-01-15')).toBe('1–3 months');
    expect(deriveCampaignDuration('2026-11-01', '2027-04-01')).toBe('3–6 months');
    expect(deriveCampaignDuration('2026-11-01', '2027-10-01')).toBe('6–12 months');
    expect(deriveCampaignDuration('2026-11-01', '2028-02-01')).toBe('Ongoing / Long-term');
    expect(deriveCampaignDuration('2026-11-30', '2026-11-01')).toBe('');
  });

  it('derives f_duration on edit when brief.duration is missing but dates are valid', () => {
    const mapped = mapCampaignToFormData({
      title: 'Legacy Draft',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      duration: null,
    });
    expect(mapped.initialData.f_duration).toBe('1 month');
  });
});
