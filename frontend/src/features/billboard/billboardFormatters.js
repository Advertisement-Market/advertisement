import { DEFAULT_BILLBOARD_TYPES } from './billboardTypes';

/**
 * Shared, presentation-only formatters for billboard listings. Used by the Owner Dashboard and
 * the public HomePage showcase (and, later, /browse), so every screen formats price, type and
 * location the same way. Pure functions — no React, no API calls.
 */

/**
 * Escapes characters with special meaning in RegExp.
 *
 * @param {string} str
 * @returns {string}
 */
export function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Display label for a billboard type code (e.g. `LED_DIGITAL` → "LED Digital"). `OTHER` uses the
 * owner's free-text description when present. Unknown values are returned as-is.
 *
 * @param {string} codeOrLabel
 * @param {string} [typeOther]
 * @returns {string}
 */
export const formatBillboardType = (codeOrLabel, typeOther = '') => {
  if (!codeOrLabel) return '';
  const trimmed = String(codeOrLabel).trim();
  if (trimmed.toUpperCase() === 'OTHER') {
    return typeOther ? `Other (${typeOther})` : 'Other';
  }
  const match = DEFAULT_BILLBOARD_TYPES.find(
    (opt) => opt.code.toLowerCase() === trimmed.toLowerCase(),
  );
  if (match) return match.label;
  return trimmed;
};

/**
 * Formats location, dimensions, and billboard type metadata with word-boundary deduplication.
 * Prevents repeating city names when already present in the landmark/address across common
 * separators (whitespace, commas, hyphens, slashes).
 *
 * @param {Object} l Listing object
 * @returns {string}
 */
export function formatListingMeta(l) {
  if (!l) return '';

  const parts = [];
  const loc = (l.landmark || l.addressLine1 || '').trim();
  const city = (l.city || '').trim();

  if (loc) {
    parts.push(loc);
  }

  if (city) {
    const escapedCity = escapeRegExp(city);
    // Checks if city is bounded by start/end or common punctuation/whitespace: [ , / - ]
    const cityWordRegex = new RegExp(`(^|[\\s,/-])${escapedCity}($|[\\s,/-])`, 'i');
    if (!loc || !cityWordRegex.test(loc)) {
      parts.push(city);
    }
  }

  if (l.widthFt && l.heightFt) {
    parts.push(`${l.widthFt}×${l.heightFt} ft`);
  }

  const typeFormatted = formatBillboardType(l.type, l.typeOther);
  if (typeFormatted) {
    parts.push(typeFormatted);
  }

  return parts.join(' · ');
}

/**
 * Formats monthly pricing according to the strict priority hierarchy:
 * 1. Pre-formatted price string (listing.price) if present
 * 2. Base package rate (guarded: rate > 0 and durationDays > 0, normalized to 30 days)
 * 3. Monthly startPrice (stored directly as the monthly amount in database & DTOs)
 * 4. Fallback to "Price on request"
 *
 * Formats Lakhs and Crores with rounded values and stripped trailing .0.
 * Promotes 99.96L (which rounds to 100L) to 1Cr.
 *
 * @param {Object} listing
 * @returns {string}
 */
export function formatListingMonthlyPrice(listing) {
  if (!listing) return 'Price on request';

  if (listing.price) return listing.price;

  let rawMonthly = null;
  const basePkg = listing.pricingPackages?.find((p) => p?.isBase);

  if (
    basePkg &&
    basePkg.rate != null &&
    Number(basePkg.rate) > 0 &&
    basePkg.durationDays != null &&
    Number(basePkg.durationDays) > 0
  ) {
    rawMonthly = (Number(basePkg.rate) / Number(basePkg.durationDays)) * 30;
  } else if (listing.startPrice != null && Number(listing.startPrice) > 0) {
    rawMonthly = Number(listing.startPrice);
  }

  if (rawMonthly == null || rawMonthly <= 0 || Number.isNaN(rawMonthly)) {
    return 'Price on request';
  }

  const rounded = Math.round(rawMonthly);

  // 1 Crore = 10,000,000. Values >= 99,95,000 round to 1.00 Cr
  if (rounded >= 9995000) {
    const cr = parseFloat((rounded / 10000000).toFixed(2));
    return `₹${cr}Cr`;
  }
  // 1 Lakh = 100,000. Values >= 99,500 round to 1.0 Lakh
  if (rounded >= 99500) {
    const l = parseFloat((rounded / 100000).toFixed(1));
    return `₹${l}L`;
  }

  return `₹${rounded.toLocaleString('en-IN')}`;
}

const DIGITAL_TYPES = new Set(['LED_DIGITAL', 'DIGITAL_SCREEN']);

/**
 * Visual treatment for a public listing card on the HomePage: the background/art variant used
 * when there is no cover photo, and badges derived only from real listing data (no marketing
 * claims the data cannot back).
 *
 * @param {{ type?: string, trafficType?: string, featured?: boolean }} listing
 * @returns {{ bg: 'city'|'led'|'highway'|'metro', badges: Array<{ label: string, cls: string }> }}
 */
export function getListingVisualMeta(listing) {
  const type = String(listing?.type || '').toUpperCase();
  const traffic = String(listing?.trafficType || '').toUpperCase();

  let bg = 'city';
  if (DIGITAL_TYPES.has(type)) bg = 'led';
  else if (traffic === 'HIGHWAY' || type === 'UNIPOLE') bg = 'highway';
  else if (type === 'GANTRY') bg = 'metro';

  const badges = [];
  if (listing?.featured) badges.push({ label: 'Featured', cls: 'lb-premium' });
  if (DIGITAL_TYPES.has(type)) badges.push({ label: 'Digital', cls: 'lb-digital' });
  if (traffic === 'HIGHWAY') badges.push({ label: 'Highway', cls: 'lb-highway' });
  else if (traffic === 'COMMERCIAL_ZONE') badges.push({ label: 'Commercial', cls: 'lb-traffic' });

  return { bg, badges };
}

/**
 * Resolves gradient card background based on billboard type or existing color.
 *
 * @param {Object} listing
 * @returns {string}
 */
export function getListingCardColor(listing) {
  if (listing?.color) return listing.color;
  const type = (listing?.type || '').toLowerCase();
  if (type.includes('led') || type.includes('digital')) {
    return 'linear-gradient(135deg,#1e3a5f,#1d6fa4)';
  }
  if (type.includes('static')) {
    return 'linear-gradient(135deg,#1a3320,#2e5e32)';
  }
  return 'linear-gradient(135deg,#0c2340,#0a70c0)';
}
