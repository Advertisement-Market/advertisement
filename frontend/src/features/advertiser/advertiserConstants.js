export const BUSINESS_TYPES = [
  'Select business type',
  'Startup',
  'SME',
  'Corporate',
  'Manufacturer',
  'Retailer',
  'Service Provider',
  'Educational Institution',
  'NGO',
  'Government Organization',
  'Other',
].map((t, i) => (i === 0 ? { value: '', label: t } : t));

// Keep in sync with AdvertiserInputNormalizer.ALLOWED_INDUSTRIES in backend
export const INDUSTRIES = [
  'Electronics',
  'Healthcare',
  'Real Estate',
  'FMCG',
  'Education',
  'Fashion',
  'Agriculture',
  'Technology',
  'Other',
];

// Keep in sync with CampaignBriefConstants in backend
export const MAX_BUDGET_INR = 999999999999.99;

export const DURATIONS = [
  'Select duration',
  'Less than 1 week',
  '1–2 weeks',
  '1 month',
  '1–3 months',
  '3–6 months',
  '6–12 months',
  'Ongoing / Long-term',
].map((t, i) => (i === 0 ? { value: '', label: t } : t));

export const UNIT_OPTIONS = [
  { value: 'thousand', label: 'Thousand' },
  { value: 'lakh', label: 'Lakh' },
  { value: 'crore', label: 'Crore' },
];

export const QUOTE_CARDS = [
  { value: '3', label: '3 Agencies' },
  { value: '5', label: '5 Agencies' },
  { value: '10', label: '10 Agencies' },
  { value: '10+', label: 'More than 10' },
];

export const AGENCY_PREFS = [
  { value: 'verified', label: 'Verified Agencies Only' },
  { value: 'local', label: 'Local Agencies' },
  { value: 'national', label: 'National Agencies' },
  { value: 'international', label: 'International Agencies' },
  { value: 'open', label: 'Open to All' },
];

export const FLEX_OPTIONS = [
  { value: 'yes', label: 'Yes — open to adjusting based on proposals' },
  { value: 'no', label: 'No — fixed budget' },
];

// Keep in sync with backend com.theadbasket.backend.lov.TrafficType & AudienceType
export const TRAFFIC_TYPES = [
  { value: 'CITY_URBAN', label: 'City / Urban' },
  { value: 'HIGHWAY', label: 'Highway' },
  { value: 'COMMERCIAL_ZONE', label: 'Commercial Zone' },
  { value: 'RESIDENTIAL_AREA', label: 'Residential Area' },
  { value: 'INDUSTRIAL', label: 'Industrial' },
  { value: 'OTHER', label: 'Other' },
];

export const TRAFFIC_LABEL_MAP = Object.fromEntries(
  TRAFFIC_TYPES.map((opt) => [opt.value, opt.label]),
);

export const AUDIENCE_TYPES = [
  { value: 'IT_TECH_PROFESSIONALS', label: 'IT Crowd / Tech Professionals' },
  { value: 'COMMUTERS', label: 'Commuters' },
  { value: 'HIGHWAY_TRAVELERS', label: 'Highway Travelers' },
  { value: 'LOCAL_RESIDENTS', label: 'Local Residents' },
  { value: 'SHOPPERS', label: 'Shoppers' },
  { value: 'STUDENTS', label: 'Students' },
  { value: 'MIXED', label: 'Mixed' },
  { value: 'OTHER', label: 'Other' },
];

export const AUDIENCE_LABEL_MAP = Object.fromEntries(
  AUDIENCE_TYPES.map((opt) => [opt.value, opt.label]),
);

export const CAMPAIGN_STATUS_META = {
  DRAFT: { label: 'Draft', chip: 'chip-pending', dot: 'var(--ink-faint)' },
  PENDING_REVIEW: { label: 'Pending Review', chip: 'chip-new', dot: 'var(--indigo)' },
  SCHEDULED: { label: 'Scheduled', chip: 'chip-pending', dot: 'var(--gold)' },
  ACTIVE: { label: 'Live', chip: 'chip-success', dot: 'var(--green)' },
  COMPLETED: { label: 'Completed', chip: 'chip-success', dot: 'var(--ink-soft)' },
  CANCELLED: { label: 'Cancelled', chip: 'chip-pending', dot: '#b91c1c' },
};

// Keep in sync with CampaignStatus.isEditable() / isCancellable() in backend
export const EDITABLE_CAMPAIGN_STATUSES = new Set(['DRAFT', 'PENDING_REVIEW', 'SCHEDULED']);
export const CANCELLABLE_CAMPAIGN_STATUSES = new Set(['PENDING_REVIEW', 'SCHEDULED', 'ACTIVE']);

export const isCampaignEditable = (status) => EDITABLE_CAMPAIGN_STATUSES.has(status);
export const isCampaignCancellable = (status) => CANCELLABLE_CAMPAIGN_STATUSES.has(status);
export const isCampaignDraft = (status) => status === 'DRAFT';

const UNIT_MULTIPLIERS = {
  thousand: 1000,
  lakh: 100000,
  crore: 10000000,
};

const UNIT_SHORT_LABELS = {
  thousand: 'K',
  lakh: 'L',
  crore: 'Cr',
};

export function normalizeBudgetInr(value, unit) {
  if (value === '' || value === null || value === undefined) return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  const key = typeof unit === 'string' ? unit.trim().toLowerCase() : '';
  const multiplier = key ? UNIT_MULTIPLIERS[key] : 1;
  if (!multiplier) return null;
  return Number((num * multiplier).toFixed(2));
}

function formatBudgetPart(value, unit) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const key = typeof unit === 'string' ? unit.trim().toLowerCase() : '';
  const short = UNIT_SHORT_LABELS[key] || '';
  const display = Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, '');
  return `₹${display}${short}`;
}

export function formatBudgetRange(brief) {
  if (!brief) return '—';
  // Legacy rows with invalid units have null normalized amount; display '—' for clarity.
  const hasNormalized =
    brief.budgetMinAmount !== null &&
    brief.budgetMinAmount !== undefined &&
    brief.budgetMaxAmount !== null &&
    brief.budgetMaxAmount !== undefined;
  const minPart = formatBudgetPart(brief.budgetMinValue, brief.budgetMinUnit);
  const maxPart = formatBudgetPart(brief.budgetMaxValue, brief.budgetMaxUnit);
  if (!hasNormalized && !minPart && !maxPart) return '—';
  if (minPart && maxPart) return `${minPart} – ${maxPart}`;
  if (minPart) return `From ${minPart}`;
  if (maxPart) return `Up to ${maxPart}`;
  return '—';
}
