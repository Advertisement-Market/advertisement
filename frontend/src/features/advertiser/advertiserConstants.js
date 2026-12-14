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
