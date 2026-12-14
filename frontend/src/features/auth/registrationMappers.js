/**
 * Maps the register-wizard state ({ data: { f_* fields }, selections: { multi-selects } })
 * into the backend registration DTOs. Field names mirror the frontend wizard fields.
 */

import { isOther, sanitizeText, DECIMAL_RE, FieldFormatError } from '@/lib/validators';
import { dayStatusMapToRanges, isValidDateKey } from '@/features/availability/availabilityUtils';
import { buildDefaultPackages, toDays } from '@/features/auth/pricingPackageDefaults';

function extractBlockedRanges(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    const map = {};
    for (const d of raw) {
      if (isValidDateKey(d)) map[d] = 'blocked';
    }
    return dayStatusMapToRanges(map);
  }
  if (typeof raw === 'object') {
    return dayStatusMapToRanges(raw);
  }
  return [];
}

const trimOrNull = (v) => {
  const s = v == null ? '' : sanitizeText(v);
  return s === '' ? null : s;
};

// Normalizes a company phone to its digits only: the "+91" country code is shown in the
// UI and never stored, so any spaces, separators or stray characters are stripped before
// submission, leaving the national subscriber number (backend expects exactly 10 digits —
// ValidationPatterns.PHONE_DIGITS_OPTIONAL). Returns null when empty. Exported for tests.
export const phoneOrNull = (v) => {
  const s = trimOrNull(v);
  if (s == null) return null;
  const digits = s.replace(/\D/g, '');
  return digits === '' ? null : digits;
};

const toNumber = (v) => {
  if (v == null || String(v).trim() === '') return null;
  const n = parseFloat(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};

const toInt = (v) => {
  if (v == null || String(v).trim() === '') return null;
  const n = parseInt(String(v).replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : null;
};

export function toPlainDecimalString(v) {
  if (v == null || v === '') return '';
  const num = Number(v);
  if (Number.isNaN(num)) return String(v);
  // Format up to 2 decimal places (matching NUMERIC(8,2)) and strip trailing zeroes
  const fixed = num.toFixed(2);
  return fixed.replace(/\.?0+$/, '') || '0';
}

const toDecimalOrNull = (v, fieldName) => {
  if (v == null || String(v).trim() === '') return null;
  const str = String(v).trim();
  if (!DECIMAL_RE.test(str)) {
    throw new FieldFormatError(
      fieldName,
      `Invalid numeric value for ${fieldName}: "${v}"`,
      'Ground height must be a valid number (e.g. 15 or 24.5).',
    );
  }
  const n = Number(str);
  // Guard against absurdly large digit strings evaluating to Infinity
  if (!Number.isFinite(n)) {
    throw new FieldFormatError(
      fieldName,
      `Overflow numeric value for ${fieldName}: "${v}"`,
      'Ground height is too large. Enter a value between 0 and 300.',
    );
  }
  return n;
};

const splitTags = (v) =>
  v == null
    ? []
    : String(v)
        .split(/[,\n]/)
        .map((t) => t.trim())
        .filter(Boolean);

function collectPortfolio(d) {
  const prefix = 'f_pf_title_';
  return Object.keys(d)
    .filter((k) => k.startsWith(prefix))
    .map((k) => {
      const idx = k.slice(prefix.length);
      const title = trimOrNull(d[k]);
      return title ? { title, meta: trimOrNull(d[`f_pf_meta_${idx}`]) } : null;
    })
    .filter(Boolean);
}

export function mapAdvertiser(d, s) {
  const hasProject = Boolean(d.f_projectTitle && String(d.f_projectTitle).trim());
  return {
    accountEmail: d.f_loginEmail,
    password: d.f_password,
    companyName: d.f_companyName,
    businessType: d.f_businessType,
    website: trimOrNull(d.f_website),
    gstNumber: trimOrNull(d.f_gst),
    panNumber: trimOrNull(d.f_pan),
    industries: s.industries ?? [],
    firstName: d.f_firstName,
    lastName: trimOrNull(d.f_lastName),
    contactDesignation: d.f_desig,
    contactEmail: d.f_email,
    contactPhone: d.f_phone,
    addressLine1: d.f_addressLine1,
    addressLine2: trimOrNull(d.f_addressLine2),
    landmark: trimOrNull(d.f_landmark),
    city: d.f_city,
    state: d.f_state,
    pincode: d.f_pincode,
    project: hasProject
      ? {
          title: d.f_projectTitle,
          description: d.f_projectDesc,
          targetAudience: d.f_targetAudience,
          targetLocation: d.f_targetLocation,
          startDate: d.f_startDate,
          endDate: d.f_endDate,
          duration: d.f_duration,
          budgetMinValue: toNumber(d.f_budgetMinValue),
          budgetMinUnit: trimOrNull(d.f_budgetMinUnit),
          budgetMaxValue: toNumber(d.f_budgetMaxValue),
          budgetMaxUnit: trimOrNull(d.f_budgetMaxUnit),
          flexibleBudget: d.f_flexBudget === 'yes',
          quotationsRequired: d.f_quoteCount,
          agencyPreferences: s.agencyPref ?? [],
        }
      : null,
    acceptedTerms: !!d.f_termsAccept,
  };
}

export const parseMinBooking = (val) => {
  if (!val) return { minBookingValue: 1, minBookingUnit: 'MONTHS' };
  const str = String(val).toLowerCase().trim();
  if (str.includes('day')) {
    const num = parseInt(str.replace(/\D/g, ''), 10) || 15;
    return { minBookingValue: num, minBookingUnit: 'DAYS' };
  }
  if (str.includes('week')) {
    const num = parseInt(str.replace(/\D/g, ''), 10) || 1;
    return { minBookingValue: num, minBookingUnit: 'WEEKS' };
  }
  if (str.includes('year')) {
    const num = parseInt(str.replace(/\D/g, ''), 10) || 1;
    return { minBookingValue: num, minBookingUnit: 'YEARS' };
  }
  const num = parseInt(str.replace(/\D/g, ''), 10) || 1;
  return { minBookingValue: num, minBookingUnit: 'MONTHS' };
};

export const resolveBookingDuration = (d) => {
  if (d.f_minBookingValue != null && d.f_minBookingValue !== '') {
    const rawUnit = String(d.f_minBookingUnit || 'MONTHS').toUpperCase();
    const unit = ['DAYS', 'WEEKS', 'MONTHS', 'YEARS'].includes(rawUnit) ? rawUnit : 'MONTHS';
    return {
      minBookingValue: Math.max(1, Math.round(Number(d.f_minBookingValue)) || 1),
      minBookingUnit: unit,
    };
  }
  return parseMinBooking(d.f_minBooking);
};

export function serializePricingPackages(rawPackages, startPrice, minVal = 1, minUnit = 'months') {
  if (!Array.isArray(rawPackages) || rawPackages.length === 0) {
    const val = parseInt(minVal, 10) || 1;
    const rawUnit = (minUnit || 'months').toUpperCase();
    const durationUnit = ['DAYS', 'WEEKS', 'MONTHS', 'YEARS'].includes(rawUnit)
      ? rawUnit
      : 'MONTHS';
    return [
      {
        durationValue: val,
        durationUnit,
        rate: null,
        note: null,
        isBase: true,
      },
    ];
  }

  // Filter: Keep base package ALWAYS. For non-base packages, only serialize if configured (rate or note non-empty)
  const configured = rawPackages.filter(
    (p) =>
      p.isBase ||
      (p.rate != null && String(p.rate).trim() !== '') ||
      (p.note && String(p.note).trim() !== ''),
  );

  const seenDays = new Set();
  return configured.map((p) => {
    const isBase = Boolean(p.isBase);
    const durationValue = parseInt(p.num != null ? p.num : p.durationValue, 10) || 1;
    const rawUnit = (p.unit || p.durationUnit || 'months').toUpperCase();
    const durationUnit = ['DAYS', 'WEEKS', 'MONTHS', 'YEARS'].includes(rawUnit)
      ? rawUnit
      : 'MONTHS';
    const durationDays = toDays(durationValue, durationUnit);

    if (seenDays.has(durationDays)) {
      throw new FieldFormatError(
        'f_pricingPackages',
        `Duplicate package duration of ${durationDays} days.`,
        `Duplicate package duration: ${durationValue} ${durationUnit.toLowerCase()} conflicts with another tier.`,
      );
    }
    seenDays.add(durationDays);

    let rate = null;
    const rawRate = p.rate != null ? String(p.rate).trim() : '';
    if (rawRate !== '') {
      const parsedRate = parseFloat(rawRate.replace(/,/g, ''));
      if (Number.isFinite(parsedRate) && parsedRate > 0) {
        rate = Number(parsedRate.toFixed(2));
      } else {
        throw new FieldFormatError(
          'f_pricingPackages',
          `Invalid rate for package: "${rawRate}"`,
          'Package rate must be a positive number.',
        );
      }
    } else if (!isBase) {
      throw new FieldFormatError(
        'f_pricingPackages',
        `Rate is required for non-base package (${durationValue} ${durationUnit})`,
        `Rate is required for promotional package (${durationValue} ${durationUnit.toLowerCase()}).`,
      );
    }

    return {
      durationValue,
      durationUnit,
      rate,
      note: p.note && String(p.note).trim() ? String(p.note).trim().slice(0, 150) : null,
      isBase,
    };
  });
}

export function mapOwner(d) {
  const { minBookingValue, minBookingUnit } = resolveBookingDuration(d);
  const isTypeOther = isOther(d.f_bbType);
  const isTrafficOther = isOther(d.f_trafficType);
  const isAudienceOther = isOther(d.f_audience);
  const blockedRanges = extractBlockedRanges(d.f_blockedDates);

  return {
    firstName: d.f_firstName,
    lastName: d.f_lastName,
    accountEmail: d.f_email,
    phone: d.f_phone,
    password: d.f_password,
    companyName: d.f_companyName,
    companyPhone: phoneOrNull(d.f_companyPhone),
    companyRegNumber: trimOrNull(d.f_companyReg),
    gstNumber: trimOrNull(d.f_gst),
    addressLine1: d.f_bizAddr1,
    addressLine2: trimOrNull(d.f_bizAddr2),
    landmark: null,
    city: d.f_bizCity,
    state: d.f_bizState,
    pincode: d.f_bizPin,
    tradeLicenseNo: trimOrNull(d.f_licenseNo),
    ownershipType: trimOrNull(d.f_ownership),
    regulatoryApprovals: trimOrNull(d.f_approval),
    billboard: {
      name: d.f_bbName,
      addressLine1: d.f_bbAddr,
      addressLine2: trimOrNull(d.f_bbArea ?? d.f_bbAddr2),
      landmark: trimOrNull(d.f_bbLandmark),
      city: d.f_bbCity,
      state: d.f_bbState,
      pincode: d.f_bbPin,
      type: isTypeOther ? 'OTHER' : d.f_bbType,
      typeOther: isTypeOther ? trimOrNull(d.f_bbTypeOther) : null,
      widthFt: toNumber(d.f_bbWidth),
      heightFt: toNumber(d.f_bbHeight),
      groundHeightFt: toDecimalOrNull(d.f_bbGroundHeight, 'f_bbGroundHeight'),
      facing: d.f_facing,
      trafficType: isTrafficOther ? 'OTHER' : d.f_trafficType,
      trafficTypeOther: isTrafficOther ? trimOrNull(d.f_trafficOther) : null,
      audienceType: isAudienceOther ? 'OTHER' : d.f_audience,
      audienceTypeOther: isAudienceOther ? trimOrNull(d.f_audienceOther) : null,
      footfall: trimOrNull(d.f_footfall),
      startPrice: toNumber(d.f_startPrice),
      minBookingValue,
      minBookingUnit,
      discountNote: trimOrNull(d.f_discountNote),
      pricingPackages: serializePricingPackages(
        d.f_pricingPackages,
        d.f_startPrice,
        minBookingValue,
        minBookingUnit,
      ),
      ...(blockedRanges.length > 0 ? { blockedRanges } : {}),
    },
    acceptedTerms: !!d.f_termsAccept,
  };
}

/**
 * Maps wizard state to the authenticated owner onboarding DTO (`POST /api/onboarding/owner`).
 * Strictly omits `accountEmail` and `password` — identity comes from the JWT principal.
 */
export function mapOwnerOnboarding(d) {
  const full = mapOwner(d);
  const { accountEmail: _omittedEmail, password: _omittedPassword, ...onboardingPayload } = full;
  return onboardingPayload;
}
export function mapAgency(d, s) {
  return {
    accountEmail: d.f_loginEmail,
    password: d.f_password,
    agencyName: d.f_agencyName,
    agencyType: d.f_agencyType,
    yearEstablished: toInt(d.f_yearEst),
    yearsExperience: d.f_yearsExp,
    tagline: trimOrNull(d.f_tagline),
    about: trimOrNull(d.f_about),
    website: trimOrNull(d.f_website),
    contactNo: trimOrNull(d.f_contactNo),
    linkedinUrl: trimOrNull(d.f_linkedin),
    addressLine1: d.f_addressLine1,
    addressLine2: trimOrNull(d.f_addressLine2),
    landmark: trimOrNull(d.f_landmark),
    city: d.f_city,
    state: d.f_state,
    pincode: d.f_pincode,
    firstName: d.f_firstName,
    lastName: d.f_lastName,
    contactDesignation: d.f_desig,
    contactEmail: d.f_email,
    contactPhone: d.f_phone,
    services: s.services ?? [],
    industries: s.industries ?? [],
    expertiseTags: splitTags(d.f_expertiseTags),
    languages: splitTags(d.f_languages),
    campaignsCompleted: d.f_campaigns,
    pricingModel: d.f_pricingModel,
    geoCoverage: d.f_geoCoverage,
    minTenderBudget: trimOrNull(d.f_tenderBudget),
    coverageCities: trimOrNull(d.f_cities),
    regNumber: trimOrNull(d.f_regNum),
    gstNumber: trimOrNull(d.f_gst),
    panNumber: trimOrNull(d.f_pan),
    keyClients: trimOrNull(d.f_client),
    portfolio: collectPortfolio(d),
    acceptedTerms: !!d.f_termsAccept,
  };
}

export function mapBillboardListing(d) {
  const { minBookingValue, minBookingUnit } = resolveBookingDuration(d);
  const isTypeOther = isOther(d.f_bbType);
  const isTrafficOther = isOther(d.f_trafficType);
  const isAudienceOther = isOther(d.f_audience);
  const blockedRanges = extractBlockedRanges(d.f_blockedDates);

  return {
    name: trimOrNull(d.f_bbName),
    addressLine1: trimOrNull(d.f_bbAddr),
    addressLine2: trimOrNull(d.f_bbArea ?? d.f_bbAddr2),
    landmark: trimOrNull(d.f_bbLandmark),
    city: trimOrNull(d.f_bbCity),
    state: trimOrNull(d.f_bbState),
    pincode: trimOrNull(d.f_bbPin),
    type: isTypeOther ? 'OTHER' : trimOrNull(d.f_bbType),
    typeOther: isTypeOther ? trimOrNull(d.f_bbTypeOther) : null,
    widthFt: toNumber(d.f_bbWidth),
    heightFt: toNumber(d.f_bbHeight),
    groundHeightFt: toDecimalOrNull(d.f_bbGroundHeight, 'f_bbGroundHeight'),
    facing: d.f_facing,
    trafficType: isTrafficOther ? 'OTHER' : d.f_trafficType,
    trafficTypeOther: isTrafficOther ? trimOrNull(d.f_trafficOther) : null,
    audienceType: isAudienceOther ? 'OTHER' : d.f_audience,
    audienceTypeOther: isAudienceOther ? trimOrNull(d.f_audienceOther) : null,
    footfall: trimOrNull(d.f_footfall),
    startPrice: toNumber(d.f_startPrice),
    minBookingValue,
    minBookingUnit,
    discountNote: trimOrNull(d.f_discountNote),
    pricingPackages: serializePricingPackages(
      d.f_pricingPackages,
      d.f_startPrice,
      minBookingValue,
      minBookingUnit,
    ),
    ...(blockedRanges.length > 0 ? { blockedRanges } : {}),
  };
}

export const FACING_OPTIONS = [
  'North',
  'North-East',
  'East',
  'South-East',
  'South',
  'South-West',
  'West',
  'North-West',
];

export const TRAFFIC_OPTIONS = [
  { code: 'CITY_URBAN', label: 'City / Urban' },
  { code: 'HIGHWAY', label: 'Highway' },
  { code: 'COMMERCIAL_ZONE', label: 'Commercial Zone' },
  { code: 'RESIDENTIAL_AREA', label: 'Residential Area' },
  { code: 'INDUSTRIAL', label: 'Industrial' },
  { code: 'OTHER', label: 'Other', value: 'other' },
];

export const AUDIENCE_OPTIONS = [
  { code: 'IT_TECH_PROFESSIONALS', label: 'IT Crowd / Tech Professionals' },
  { code: 'COMMUTERS', label: 'Commuters' },
  { code: 'HIGHWAY_TRAVELERS', label: 'Highway Travelers' },
  { code: 'LOCAL_RESIDENTS', label: 'Local Residents' },
  { code: 'SHOPPERS', label: 'Shoppers' },
  { code: 'STUDENTS', label: 'Students' },
  { code: 'MIXED', label: 'Mixed' },
  { code: 'OTHER', label: 'Other', value: 'other' },
];

export function resolveFacingOption(val) {
  if (!val) return '';
  const normalized = String(val)
    .toUpperCase()
    .replace(/[^A-Z]/g, '_');
  const found = FACING_OPTIONS.find(
    (opt) => opt.toUpperCase().replace(/[^A-Z]/g, '_') === normalized,
  );
  return found || String(val);
}

export function formatFacingCode(val) {
  if (!val) return null;
  return String(val)
    .toUpperCase()
    .replace(/[^A-Z]/g, '_');
}

export function resolveTrafficOption(val) {
  if (!val) return '';
  if (isOther(val)) return 'other';
  const str = String(val).trim();
  const normalized = str.toUpperCase().replace(/[^A-Z]/g, '_');
  const found = TRAFFIC_OPTIONS.find(
    (o) => o.code === normalized || o.label.toUpperCase().replace(/[^A-Z]/g, '_') === normalized,
  );
  return found ? found.label : str;
}

export function formatTrafficCode(val) {
  if (!val) return null;
  if (isOther(val)) return 'OTHER';
  const str = String(val).trim();
  const normalized = str.toUpperCase().replace(/[^A-Z]/g, '_');
  const found = TRAFFIC_OPTIONS.find(
    (o) => o.code === normalized || o.label.toUpperCase().replace(/[^A-Z]/g, '_') === normalized,
  );
  return found ? found.code : normalized;
}

export function resolveAudienceOption(val) {
  if (!val) return '';
  if (isOther(val)) return 'other';
  const str = String(val).trim();
  const normalized = str.toUpperCase().replace(/[^A-Z]/g, '_');
  const found = AUDIENCE_OPTIONS.find(
    (o) => o.code === normalized || o.label.toUpperCase().replace(/[^A-Z]/g, '_') === normalized,
  );
  return found ? found.label : str;
}

export function formatAudienceCode(val) {
  if (!val) return null;
  if (isOther(val)) return 'OTHER';
  const str = String(val).trim();
  const normalized = str.toUpperCase().replace(/[^A-Z]/g, '_');
  const found = AUDIENCE_OPTIONS.find(
    (o) => o.code === normalized || o.label.toUpperCase().replace(/[^A-Z]/g, '_') === normalized,
  );
  return found ? found.code : normalized;
}

/**
 * Maps a backend BillboardListingDto into the wizard's f_* form fields.
 * Supports DTO fields as well as fallback property names (address, f_*) for resilience.
 */
export function mapListingToFormData(dto) {
  if (!dto) return {};

  const facing = resolveFacingOption(dto.facing ?? dto.f_facing);
  const trafficType = resolveTrafficOption(dto.trafficType ?? dto.f_trafficType);
  const audienceType = resolveAudienceOption(dto.audienceType ?? dto.f_audience);

  const rawPin = String(dto.pincode ?? dto.f_bbPin ?? '').trim();
  const f_bbPin = rawPin === '000000' ? '' : rawPin;

  return {
    status: dto.status ?? '',
    f_bbName: dto.name ?? dto.f_bbName ?? '',
    f_bbAddr: dto.addressLine1 ?? dto.address ?? dto.f_bbAddr ?? '',
    f_bbAddr2: dto.addressLine2 ?? dto.f_bbAddr2 ?? '',
    f_bbLandmark: dto.landmark ?? dto.f_bbLandmark ?? '',
    f_bbCity: dto.city ?? dto.f_bbCity ?? '',
    f_bbState: dto.state ?? dto.f_bbState ?? '',
    f_bbPin,
    f_bbType: dto.type ?? dto.f_bbType ?? '',
    f_bbTypeOther: dto.typeOther ?? dto.f_bbTypeOther ?? '',
    f_bbWidth:
      dto.widthFt != null
        ? String(dto.widthFt)
        : dto.f_bbWidth != null && dto.f_bbWidth !== ''
          ? String(dto.f_bbWidth)
          : '',
    f_bbHeight:
      dto.heightFt != null
        ? String(dto.heightFt)
        : dto.f_bbHeight != null && dto.f_bbHeight !== ''
          ? String(dto.f_bbHeight)
          : '',
    f_bbGroundHeight: toPlainDecimalString(dto.groundHeightFt),
    f_facing: facing,
    f_trafficType: trafficType,
    f_trafficOther: dto.trafficTypeOther ?? dto.f_trafficOther ?? '',
    f_audience: audienceType,
    f_audienceOther: dto.audienceTypeOther ?? dto.f_audienceOther ?? '',
    f_footfall: dto.footfall ?? dto.f_footfall ?? '',
    f_startPrice:
      dto.startPrice != null
        ? String(dto.startPrice)
        : dto.f_startPrice != null && dto.f_startPrice !== ''
          ? String(dto.f_startPrice)
          : '',
    f_minBookingValue:
      dto.minBookingValue != null
        ? dto.minBookingValue
        : dto.f_minBookingValue != null
          ? dto.f_minBookingValue
          : 1,
    f_minBookingUnit: dto.minBookingUnit || dto.f_minBookingUnit || 'MONTHS',
    f_discountNote: dto.discountNote ?? dto.f_discountNote ?? '',
    media: (dto.media ?? []).map((m) => ({
      ...m,
      url: m.url || m.fileUrl || (m.storageKey ? `/api/media/${m.storageKey}` : null),
    })),
    f_dayPhotos: [],
    f_nightPhotos: [],
    f_surroundingPhotos: [],
    f_video: [],
    f_existingDayPhotos: (dto.media ?? [])
      .filter((m) => m.category === 'DAY_PHOTO')
      .map((m) => ({
        ...m,
        url: m.url || m.fileUrl || (m.storageKey ? `/api/media/${m.storageKey}` : null),
      })),
    f_existingNightPhotos: (dto.media ?? [])
      .filter((m) => m.category === 'NIGHT_PHOTO')
      .map((m) => ({
        ...m,
        url: m.url || m.fileUrl || (m.storageKey ? `/api/media/${m.storageKey}` : null),
      })),
    f_existingSurroundingPhotos: (dto.media ?? [])
      .filter((m) => m.category === 'SURROUNDING_PHOTO')
      .map((m) => ({
        ...m,
        url: m.url || m.fileUrl || (m.storageKey ? `/api/media/${m.storageKey}` : null),
      })),
    f_existingVideo: (dto.media ?? [])
      .filter((m) => m.category === 'VIDEO')
      .map((m) => ({
        ...m,
        url: m.url || m.fileUrl || (m.storageKey ? `/api/media/${m.storageKey}` : null),
      })),
    f_pricingPackages:
      Array.isArray(dto.pricingPackages) && dto.pricingPackages.length > 0
        ? dto.pricingPackages.map((p) => ({
            id: p.id,
            num: String(p.durationValue),
            unit: (p.durationUnit || 'months').toLowerCase(),
            rate: p.rate != null ? String(p.rate) : '',
            note: p.note || '',
            isBase: p.isBase,
          }))
        : buildDefaultPackages(
            dto.startPrice,
            dto.minBookingValue || 1,
            dto.minBookingUnit || 'months',
          ),
    f_stagedDeleteIds: [],
  };
}

/**
 * Maps wizard f_* form fields into a BillboardListingUpdateRequest (PATCH payload).
 * Trims all strings before transmission and sends "" for blanked optional fields
 * so the backend explicitly clears them.
 */
export function mapFormDataToPatchPayload(d) {
  const { minBookingValue, minBookingUnit } = resolveBookingDuration(d);
  const isTypeOther = isOther(d.f_bbType);
  const isTrafficOther = isOther(d.f_trafficType);
  const isAudienceOther = isOther(d.f_audience);

  // sanitizeText strips HTML tags, invisible Unicode code points, and trims whitespace
  const trimToString = (v) => (v == null ? '' : sanitizeText(v));

  const payload = {
    name: trimToString(d.f_bbName),
    addressLine1: trimToString(d.f_bbAddr),
    // Optional fields: '' = clear, null = untouched
    addressLine2: trimToString(d.f_bbAddr2),
    landmark: trimToString(d.f_bbLandmark),
    city: trimToString(d.f_bbCity),
    state: trimToString(d.f_bbState),
    pincode: trimToString(d.f_bbPin),
    type: isTypeOther ? 'OTHER' : trimToString(d.f_bbType),
    typeOther: isTypeOther ? trimToString(d.f_bbTypeOther) : null,
    widthFt: toNumber(d.f_bbWidth),
    heightFt: toNumber(d.f_bbHeight),
    facing: formatFacingCode(d.f_facing),
    trafficType: isTrafficOther ? 'OTHER' : formatTrafficCode(d.f_trafficType),
    trafficTypeOther: isTrafficOther ? trimToString(d.f_trafficOther) : null,
    audienceType: isAudienceOther ? 'OTHER' : formatAudienceCode(d.f_audience),
    audienceTypeOther: isAudienceOther ? trimToString(d.f_audienceOther) : null,
    // Optional fields: '' = clear, null = untouched
    footfall: trimToString(d.f_footfall),
    startPrice: toNumber(d.f_startPrice),
    minBookingValue,
    minBookingUnit,
    discountNote: trimToString(d.f_discountNote),
  };

  if (d.f_bbGroundHeight !== undefined) {
    const raw = d.f_bbGroundHeight;
    const str = raw == null ? '' : String(raw).trim();

    if (str === '') {
      payload.groundHeightFt = null;
      payload.clearGroundHeight = true;
    } else {
      payload.groundHeightFt = toDecimalOrNull(raw, 'f_bbGroundHeight');
      payload.clearGroundHeight = false;
    }
  }

  if (d.f_pricingPackages !== undefined) {
    payload.pricingPackages = serializePricingPackages(
      d.f_pricingPackages,
      d.f_startPrice,
      minBookingValue,
      minBookingUnit,
    );
  }

  return payload;
}
