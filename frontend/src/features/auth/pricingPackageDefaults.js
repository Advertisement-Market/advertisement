export const MAX_PRICING_PACKAGES = 10;

export const MAX_DURATION_BY_UNIT = Object.freeze({
  DAYS: 1000,
  WEEKS: 1000,
  MONTHS: 1000,
  YEARS: 100,
});

export function maxDurationForUnit(unit) {
  const key = String(unit || 'MONTHS').toUpperCase();
  return MAX_DURATION_BY_UNIT[key] ?? 1000;
}

const MAX_PACKAGE_RATE = 999999999999.99;
const DECIMAL_RE = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

/**
 * Validates wizard pricing packages against backend PricingPackageService / PricingPackageRequest rules.
 * Returns per-row field error info (`errorsByRowId`) and the first overall error message (`firstError`).
 */
export function validatePricingPackages(packages) {
  const errorsByRowId = {};
  if (!Array.isArray(packages) || packages.length === 0) {
    return { errorsByRowId, firstError: null };
  }

  let firstError = null;
  const setRowError = (id, fieldKey, message) => {
    if (!errorsByRowId[id]) errorsByRowId[id] = {};
    if (!errorsByRowId[id][fieldKey]) errorsByRowId[id][fieldKey] = message;
    if (!firstError) firstError = message;
  };

  if (packages.length > MAX_PRICING_PACKAGES) {
    firstError = `Cannot specify more than ${MAX_PRICING_PACKAGES} pricing packages.`;
  }

  const seenDays = new Map();

  for (const pkg of packages) {
    const id = pkg?.id;
    const isBase = Boolean(pkg?.isBase);
    const rawRate = pkg?.rate != null ? String(pkg.rate).trim() : '';
    const rawNote = pkg?.note != null ? String(pkg.note).trim() : '';
    const isConfigured = isBase || rawRate !== '' || rawNote !== '';

    const rawNum = pkg?.num != null ? String(pkg.num).trim() : String(pkg?.durationValue ?? '').trim();
    const numVal = Number(rawNum);
    const rawUnit = String(pkg?.unit || pkg?.durationUnit || 'months').toUpperCase();
    const maxForUnit = maxDurationForUnit(rawUnit);

    let validDuration = true;
    if (!rawNum || !/^\d+$/.test(rawNum) || !Number.isInteger(numVal) || numVal < 1) {
      validDuration = false;
      setRowError(id, 'num', 'Duration must be a whole number of at least 1.');
    } else if (numVal > maxForUnit) {
      validDuration = false;
      setRowError(
        id,
        'num',
        `Duration cannot exceed ${maxForUnit} ${rawUnit.toLowerCase()}.`,
      );
    }

    if (!isConfigured) continue;

    if (validDuration) {
      const days = toDays(numVal, rawUnit);
      if (seenDays.has(days)) {
        const msg = `Duplicate package duration (${numVal} ${rawUnit.toLowerCase()}).`;
        setRowError(id, 'num', msg);
        setRowError(seenDays.get(days), 'num', msg);
      } else {
        seenDays.set(days, id);
      }
    }

    if (rawRate !== '') {
      const cleanRate = rawRate.replace(/,/g, '');
      const parsedRate = Number(cleanRate);
      if (!DECIMAL_RE.test(cleanRate) || !Number.isFinite(parsedRate) || parsedRate <= 0) {
        setRowError(id, 'rate', 'Package rate must be a positive number.');
      } else if (parsedRate > MAX_PACKAGE_RATE) {
        setRowError(id, 'rate', 'Package rate exceeds the maximum allowed limit.');
      } else {
        const dotIdx = cleanRate.indexOf('.');
        if (dotIdx !== -1 && cleanRate.slice(dotIdx + 1).length > 2) {
          setRowError(id, 'rate', 'Package rate can have at most 2 decimal places.');
        }
      }
    } else if (!isBase) {
      setRowError(id, 'rate', 'Rate is required when adding notes to a package.');
    }

    if (rawNote.length > 150) {
      setRowError(id, 'note', 'Package note must be at most 150 characters.');
    }
  }

  return { errorsByRowId, firstError };
}

export const CANDIDATE_TIERS = [
  {
    durationValue: 1,
    durationUnit: 'months',
    durationDays: 30,
    discount: 0.05,
    note: '5% off — 1 Month',
  },
  {
    durationValue: 3,
    durationUnit: 'months',
    durationDays: 90,
    discount: 0.1,
    note: '10% off — Popular',
  },
  {
    durationValue: 6,
    durationUnit: 'months',
    durationDays: 180,
    discount: 0.2,
    note: '20% off — Best value',
  },
  {
    durationValue: 1,
    durationUnit: 'years',
    durationDays: 365,
    discount: 0.3,
    note: '30% off — Long-term',
  },
  {
    durationValue: 2,
    durationUnit: 'years',
    durationDays: 730,
    discount: 0.35,
    note: '35% off — 2 Years',
  },
  {
    durationValue: 3,
    durationUnit: 'years',
    durationDays: 1095,
    discount: 0.4,
    note: '40% off — 3 Years',
  },
];

export function toDays(val, unit) {
  const v = Number(val) || 0;
  const u = (unit || '').toUpperCase();
  switch (u) {
    case 'DAYS':
      return v * 1;
    case 'WEEKS':
      return v * 7;
    case 'MONTHS':
      return v * 30;
    case 'YEARS':
      return v * 365;
    default:
      return v * 30;
  }
}

/**
 * Builds deterministic default pricing package tiers for a billboard.
 *
 * Returns 3 package tiers by default:
 * 1. Base tier: Set from the owner's minimum booking duration with rate: ''
 *    (auto-calculated by backend / UI from daily starting price * base duration days).
 * 2. Second tier: Blank promotional tier with default duration of 1 month and rate: ''.
 * 3. Third tier: Blank promotional tier with default duration of 1 month and rate: ''.
 *
 * Promotional tiers are blank by default without arbitrary autofilled discounts (like 10% or 30%).
 * The owner can enter custom durations and rates if they wish, or leave them blank.
 * Blank promotional tiers are safely omitted when serializing to the backend.
 * Additional packages can be added as needed.
 */
export function buildDefaultPackages(startPrice, minVal = 1, minUnit = 'months') {
  const normUnit = (minUnit || 'months').toLowerCase();
  const val = Number(minVal) || 1;
  const baseDays = toDays(val, normUnit);

  const baseTier = {
    id: 1,
    num: String(val),
    unit: normUnit,
    durationValue: val,
    durationUnit: normUnit,
    durationDays: baseDays,
    rate: '',
    note: '',
    notePlaceholder: 'Standard',
    isBase: true,
    isCustomRate: false,
  };

  const promoCandidates = CANDIDATE_TIERS.filter((c) => c.durationDays > baseDays);
  const fallbackYearsBase = Math.max(1, Math.floor(baseDays / 365)) + 1;
  const tier1Spec = promoCandidates[0] || {
    durationValue: fallbackYearsBase,
    durationUnit: 'years',
    durationDays: fallbackYearsBase * 365,
  };
  const tier2Spec = promoCandidates[1] || {
    durationValue: tier1Spec.durationValue + 1,
    durationUnit: 'years',
    durationDays: (tier1Spec.durationValue + 1) * 365,
  };

  const promoTier1 = {
    id: 2,
    num: String(tier1Spec.durationValue),
    unit: tier1Spec.durationUnit,
    durationValue: tier1Spec.durationValue,
    durationUnit: tier1Spec.durationUnit,
    durationDays: tier1Spec.durationDays,
    rate: '',
    note: '',
    notePlaceholder: '30% off',
    isBase: false,
    isCustomRate: false,
  };

  const promoTier2 = {
    id: 3,
    num: String(tier2Spec.durationValue),
    unit: tier2Spec.durationUnit,
    durationValue: tier2Spec.durationValue,
    durationUnit: tier2Spec.durationUnit,
    durationDays: tier2Spec.durationDays,
    rate: '',
    note: '',
    notePlaceholder: 'Best value',
    isBase: false,
    isCustomRate: false,
  };

  return [baseTier, promoTier1, promoTier2];
}
