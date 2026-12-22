import { apiErrorMessage } from '@/lib/apiClient';
import { MAX_BUDGET_INR, normalizeBudgetInr } from './advertiserConstants';

export const DEFAULT_BUDGET_MIN_UNIT = 'lakh';
export const DEFAULT_BUDGET_MAX_UNIT = 'lakh';

export const SERVER_FIELD_TO_FORM_FIELD = {
  title: 'f_projectTitle',
  description: 'f_projectDesc',
  targetAudience: 'f_targetAudience',
  targetLocation: 'f_targetLocation',
  startDate: 'f_startDate',
  endDate: 'f_endDate',
  duration: 'f_duration',
  budgetMinValue: 'f_budgetMinValue',
  budgetMinUnit: 'f_budgetMinUnit',
  budgetMaxValue: 'f_budgetMaxValue',
  budgetMaxUnit: 'f_budgetMaxUnit',
  flexibleBudget: 'f_flexBudget',
  quotationsRequired: 'f_quoteCount',
  agencyPreferences: 'agencyPref',
};

export const FORM_FIELD_TO_STEP = {
  f_projectTitle: 1,
  f_projectDesc: 1,
  f_targetAudience: 1,
  f_targetLocation: 1,
  f_startDate: 1,
  f_endDate: 1,
  f_duration: 1,
  f_budgetMinValue: 2,
  f_budgetMinUnit: 2,
  f_budgetMaxValue: 2,
  f_budgetMaxUnit: 2,
  f_flexBudget: 2,
  f_quoteCount: 2,
  agencyPref: 2,
};

const blankToNull = (val) => {
  if (val === null || val === undefined) return null;
  const trimmed = String(val).trim();
  return trimmed === '' ? null : trimmed;
};

const numberOrNull = (val) => {
  const cleaned = blankToNull(val);
  if (cleaned === null) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
};

const dedupeTrimmed = (arr) => {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const cleaned = blankToNull(item);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }
  return out;
};

export function createEmptyCampaignForm() {
  return {
    initialData: {
      f_projectTitle: '',
      f_projectDesc: '',
      f_targetAudience: '',
      f_targetLocation: '',
      f_startDate: '',
      f_endDate: '',
      f_duration: '',
      f_budgetMinValue: '',
      f_budgetMinUnit: DEFAULT_BUDGET_MIN_UNIT,
      f_budgetMaxValue: '',
      f_budgetMaxUnit: DEFAULT_BUDGET_MAX_UNIT,
      f_flexBudget: 'no',
      f_quoteCount: '',
    },
    initialSelections: {
      agencyPref: [],
    },
  };
}

/**
 * Maps a CampaignBriefResponse into initialData + initialSelections for RegisterProvider.
 */
export function mapCampaignToFormData(brief) {
  if (!brief) return createEmptyCampaignForm();
  return {
    initialData: {
      f_projectTitle: brief.title || '',
      f_projectDesc: brief.description || '',
      f_targetAudience: brief.targetAudience || '',
      f_targetLocation: brief.targetLocation || '',
      f_startDate: brief.startDate || '',
      f_endDate: brief.endDate || '',
      f_duration: brief.duration || '',
      f_budgetMinValue:
        brief.budgetMinValue !== null && brief.budgetMinValue !== undefined
          ? String(brief.budgetMinValue)
          : '',
      f_budgetMinUnit: brief.budgetMinUnit || DEFAULT_BUDGET_MIN_UNIT,
      f_budgetMaxValue:
        brief.budgetMaxValue !== null && brief.budgetMaxValue !== undefined
          ? String(brief.budgetMaxValue)
          : '',
      f_budgetMaxUnit: brief.budgetMaxUnit || DEFAULT_BUDGET_MAX_UNIT,
      f_flexBudget: brief.flexibleBudget ? 'yes' : 'no',
      f_quoteCount: brief.quotationsRequired ? String(brief.quotationsRequired) : '',
    },
    initialSelections: {
      agencyPref: dedupeTrimmed(brief.agencyPreferences),
    },
  };
}

/**
 * Maps wizard form state into a CampaignBriefUpsertRequest payload.
 * Normalizes all blank optional fields to null so title-only drafts pass validation.
 */
export function mapFormDataToCampaignPayload(data = {}, selections = {}, options = {}) {
  const { submit = false, version } = options;

  const budgetMinValue = numberOrNull(data.f_budgetMinValue);
  const budgetMaxValue = numberOrNull(data.f_budgetMaxValue);

  const payload = {
    title: String(data.f_projectTitle ?? '').trim(),
    description: blankToNull(data.f_projectDesc),
    targetAudience: blankToNull(data.f_targetAudience),
    targetLocation: blankToNull(data.f_targetLocation),
    startDate: blankToNull(data.f_startDate),
    endDate: blankToNull(data.f_endDate),
    duration: blankToNull(data.f_duration),
    budgetMinValue,
    budgetMinUnit:
      budgetMinValue !== null
        ? blankToNull(data.f_budgetMinUnit) || DEFAULT_BUDGET_MIN_UNIT
        : null,
    budgetMaxValue,
    budgetMaxUnit:
      budgetMaxValue !== null
        ? blankToNull(data.f_budgetMaxUnit) || DEFAULT_BUDGET_MAX_UNIT
        : null,
    flexibleBudget: data.f_flexBudget === 'yes' || data.f_flexBudget === true,
    quotationsRequired: blankToNull(data.f_quoteCount),
    agencyPreferences: dedupeTrimmed(selections.agencyPref),
    submit: Boolean(submit),
  };

  if (version !== undefined && version !== null) {
    payload.version = version;
  }

  return payload;
}

/**
 * Computes field-level validation errors for a given step (1 or 2).
 * In draft mode (strict = false), only title is required, while any non-blank
 * optional fields are still validated for lengths, date order, and budget bounds.
 */
export function getCampaignFieldErrors(data = {}, selections = {}, { strict = true } = {}) {
  const errors = {};
  const str = (key) => String(data[key] ?? '').trim();

  const title = str('f_projectTitle');
  if (!title) {
    errors.f_projectTitle = 'Project title is required.';
  } else if (title.length > 200) {
    errors.f_projectTitle = 'Project title must be 200 characters or fewer.';
  }

  const desc = str('f_projectDesc');
  if (strict && !desc) {
    errors.f_projectDesc = 'Project description is required.';
  } else if (desc.length > 4000) {
    errors.f_projectDesc = 'Project description must be 4000 characters or fewer.';
  }

  const audience = str('f_targetAudience');
  if (strict && !audience) {
    errors.f_targetAudience = 'Target audience is required.';
  } else if (audience.length > 500) {
    errors.f_targetAudience = 'Target audience must be 500 characters or fewer.';
  }

  const location = str('f_targetLocation');
  if (strict && !location) {
    errors.f_targetLocation = 'Target location is required.';
  } else if (location.length > 500) {
    errors.f_targetLocation = 'Target location must be 500 characters or fewer.';
  }

  const startDate = str('f_startDate');
  const endDate = str('f_endDate');
  const duration = str('f_duration');

  if (strict && !startDate) errors.f_startDate = 'Start date is required.';
  if (strict && !endDate) errors.f_endDate = 'End date is required.';
  if (strict && !duration) errors.f_duration = 'Select a campaign duration.';

  if (startDate && endDate && endDate < startDate) {
    errors.f_endDate = 'End date must be on or after start date.';
  }

  const minRaw = str('f_budgetMinValue');
  const maxRaw = str('f_budgetMaxValue');
  const minUnit = str('f_budgetMinUnit') || DEFAULT_BUDGET_MIN_UNIT;
  const maxUnit = str('f_budgetMaxUnit') || DEFAULT_BUDGET_MAX_UNIT;

  if (strict && minRaw === '') errors.f_budgetMinValue = 'Minimum budget is required.';
  if (strict && maxRaw === '') errors.f_budgetMaxValue = 'Maximum budget is required.';

  const minInr = normalizeBudgetInr(minRaw, minUnit);
  const maxInr = normalizeBudgetInr(maxRaw, maxUnit);

  if (minRaw !== '' && (minInr === null || minInr > MAX_BUDGET_INR)) {
    errors.f_budgetMinValue = 'Enter a valid minimum budget within the supported range.';
  }
  if (maxRaw !== '' && (maxInr === null || maxInr > MAX_BUDGET_INR)) {
    errors.f_budgetMaxValue = 'Enter a valid maximum budget within the supported range.';
  }
  if (minInr !== null && maxInr !== null && maxInr < minInr) {
    errors.f_budgetMaxValue = 'Maximum budget must be greater than or equal to minimum budget.';
  }

  const quotes = str('f_quoteCount');
  if (strict && !quotes) {
    errors.f_quoteCount = 'Select number of quotations required.';
  }

  const prefs = dedupeTrimmed(selections.agencyPref);
  if (strict && prefs.length === 0) {
    errors.agencyPref = 'Select at least one agency preference.';
  }

  return errors;
}

export function getErrorsForStep(errors, step) {
  const out = {};
  for (const [key, msg] of Object.entries(errors)) {
    if (FORM_FIELD_TO_STEP[key] === step) {
      out[key] = msg;
    }
  }
  return out;
}

export function getFirstErrorStep(errors) {
  let first = null;
  for (const key of Object.keys(errors)) {
    const step = FORM_FIELD_TO_STEP[key];
    if (step && (first === null || step < first)) {
      first = step;
    }
  }
  return first;
}

/**
 * Validates one step for RegisterProvider navigation.
 */
export function validateCampaignStep(step, { data, selections, showToast }, options = {}) {
  const strict = options.strict ?? true;
  const allErrors = getCampaignFieldErrors(data, selections, { strict });
  const stepErrors = getErrorsForStep(allErrors, step);
  const firstMsg = Object.values(stepErrors)[0];
  if (firstMsg) {
    showToast?.(firstMsg, 'error');
    return false;
  }
  return true;
}

/**
 * Normalizes backend 400 ApiError fieldErrors into form field keys + first failing step.
 */
export function extractServerFieldErrors(err, fallback = 'Please review the highlighted fields.') {
  const data = err?.response?.data;
  const rawFieldErrors = data?.fieldErrors || data?.errors || {};
  const fieldErrors = {};

  if (rawFieldErrors && typeof rawFieldErrors === 'object' && !Array.isArray(rawFieldErrors)) {
    for (const [rawKey, rawMsg] of Object.entries(rawFieldErrors)) {
      const baseKey = rawKey.replace(/\[\d+\]$/, '');
      const formKey = SERVER_FIELD_TO_FORM_FIELD[baseKey] || baseKey;
      if (!fieldErrors[formKey]) {
        fieldErrors[formKey] = typeof rawMsg === 'string' ? rawMsg : String(rawMsg);
      }
    }
  } else if (Array.isArray(rawFieldErrors)) {
    for (const item of rawFieldErrors) {
      const rawKey = item?.field;
      const rawMsg = item?.message;
      if (!rawKey || !rawMsg) continue;
      const baseKey = rawKey.replace(/\[\d+\]$/, '');
      const formKey = SERVER_FIELD_TO_FORM_FIELD[baseKey] || baseKey;
      if (!fieldErrors[formKey]) {
        fieldErrors[formKey] = String(rawMsg);
      }
    }
  }

  return {
    fieldErrors,
    firstStep: getFirstErrorStep(fieldErrors),
    message: apiErrorMessage(err, fallback),
  };
}

/**
 * Produces a stable canonical snapshot of form values for dirty checking.
 */
export function serializeCampaignFormState(data = {}, selections = {}) {
  return JSON.stringify({
    title: String(data.f_projectTitle ?? '').trim(),
    desc: String(data.f_projectDesc ?? '').trim(),
    audience: String(data.f_targetAudience ?? '').trim(),
    location: String(data.f_targetLocation ?? '').trim(),
    startDate: String(data.f_startDate ?? '').trim(),
    endDate: String(data.f_endDate ?? '').trim(),
    duration: String(data.f_duration ?? '').trim(),
    minVal: String(data.f_budgetMinValue ?? '').trim(),
    minUnit: String(data.f_budgetMinUnit ?? DEFAULT_BUDGET_MIN_UNIT).trim(),
    maxVal: String(data.f_budgetMaxValue ?? '').trim(),
    maxUnit: String(data.f_budgetMaxUnit ?? DEFAULT_BUDGET_MAX_UNIT).trim(),
    flex: data.f_flexBudget === 'yes' || data.f_flexBudget === true ? 'yes' : 'no',
    quotes: String(data.f_quoteCount ?? '').trim(),
    prefs: [...dedupeTrimmed(selections.agencyPref)].sort(),
  });
}
