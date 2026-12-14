/**
 * Reusable field validators. Each validator is a function `(value) => string|null`
 * that returns an error message when invalid, or `null` when valid. Format
 * validators pass on empty values so they compose with `required()` — i.e. a
 * field is only "required" if you add `required()`.
 */

export const MSG = {
  required: 'This field is required.',
  email: 'Enter a valid email address.',
  phone: 'Enter a valid 10-digit mobile number.',
  // Company phone (landline or mobile): exactly 10 digits, no spaces/+/separators.
  // Keep in sync with backend ValidationPatterns.PHONE_DIGITS_MESSAGE.
  telephone: 'Enter a valid 10-digit phone number.',
  number: 'Enter a valid number.',
  url: 'Enter a valid URL (https://…).',
  // Keep in sync with backend ValidationPatterns.PINCODE_MESSAGE
  pincode: 'Enter a valid 6-digit PIN code (cannot start with 0).',
  gst: 'Enter a valid 15-character GSTIN.',
  pan: 'Enter a valid PAN (e.g. AAAAA0000A).',
  integer: 'Must be a whole number.',
  companyReg: 'Enter a valid Company Registration / CIN number (7–21 alphanumeric characters).',
  city: 'Enter a valid city name (letters and spaces only).',
  state: 'Enter a valid state name (letters and spaces only).',
};

const isEmpty = (v) => v == null || String(v).trim() === '';

export const required =
  (msg = MSG.required) =>
  (v) =>
    isEmpty(v) ? msg : null;

export const email =
  (msg = MSG.email) =>
  (v) =>
    isEmpty(v) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim()) ? null : msg;

// Keep in sync with backend ValidationPatterns.PHONE
export const phone =
  (msg = MSG.phone) =>
  (v) =>
    isEmpty(v) || String(v).replace(/\D/g, '').length === 10 ? null : msg;

// Company phone: exactly 10 digits and nothing else (the national subscriber number;
// the "+91" country code is shown in the UI and not stored). Mirrors backend
// ValidationPatterns.PHONE_DIGITS_OPTIONAL so a value validates identically on both sides.
const TELEPHONE_RE = /^[0-9]{10}$/;
export const telephone =
  (msg = MSG.telephone) =>
  (v) =>
    isEmpty(v) || TELEPHONE_RE.test(String(v).trim()) ? null : msg;

export const number =
  (msg = MSG.number) =>
  (v) =>
    isEmpty(v) || !Number.isNaN(Number(v)) ? null : msg;

// Keep in sync with backend ValidationPatterns.WEBSITE_OPTIONAL
export const url =
  (msg = MSG.url) =>
  (v) =>
    isEmpty(v) || /^https?:\/\/[^\s"'<>]+\.[^\s"'<>]+$/i.test(String(v).trim()) ? null : msg;

// Matches a well-formed 6-digit Indian PIN code: a first digit of 1-9 followed by five digits (0-9).
// Keep in sync with backend ValidationPatterns.PINCODE.
const PINCODE_RE = /^[1-9]\d{5}$/;

export function isValidPincode(v) {
  if (v == null) return false;
  const str = String(v).trim();
  return PINCODE_RE.test(str);
}

export const pincode =
  (msg = MSG.pincode) =>
  (v) =>
    isEmpty(v) || isValidPincode(v) ? null : msg;

// Keep in sync with backend ValidationPatterns.GST_OPTIONAL
const GST_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export function isValidGst(v) {
  if (v == null) return false;
  return GST_RE.test(String(v).trim().toUpperCase());
}
export const gst =
  (msg = MSG.gst) =>
  (v) =>
    isEmpty(v) || isValidGst(v) ? null : msg;

const COMPANY_REG_RE = /^[A-Za-z0-9-]{7,21}$/;
export function isValidCompanyReg(v) {
  if (v == null) return false;
  return COMPANY_REG_RE.test(String(v).trim());
}
export const companyReg =
  (msg = MSG.companyReg) =>
  (v) =>
    isEmpty(v) || isValidCompanyReg(v) ? null : msg;

const CITY_STATE_RE = /^[A-Za-z\s.\-']{2,50}$/;
export function isValidCityOrState(v) {
  if (v == null) return false;
  return CITY_STATE_RE.test(String(v).trim());
}
export const city =
  (msg = MSG.city) =>
  (v) =>
    isEmpty(v) || isValidCityOrState(v) ? null : msg;

export const state =
  (msg = MSG.state) =>
  (v) =>
    isEmpty(v) || isValidCityOrState(v) ? null : msg;

// Keep in sync with backend ValidationPatterns.PAN_OPTIONAL
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const pan =
  (msg = MSG.pan) =>
  (v) =>
    isEmpty(v) || PAN_RE.test(String(v).trim().toUpperCase()) ? null : msg;

export const minLength = (n, msg) => (v) =>
  isEmpty(v) || String(v).length >= n ? null : msg || `Must be at least ${n} characters.`;

export const maxLength = (n, msg) => (v) =>
  isEmpty(v) || String(v).length <= n ? null : msg || `Must be at most ${n} characters.`;

export const range = (min, max, msg) => {
  const numMin = min != null ? Number(min) : Number.NEGATIVE_INFINITY;
  const numMax = max != null ? Number(max) : Number.POSITIVE_INFINITY;
  return (v) => {
    if (isEmpty(v)) return null;
    const n = Number(v);
    if (Number.isNaN(n)) return MSG.number;
    return n >= numMin && n <= numMax
      ? null
      : msg || `Enter a value between ${numMin} and ${numMax}.`;
  };
};

export const integer =
  (msg = MSG.integer) =>
  (v) => {
    if (isEmpty(v)) return null;
    const n = Number(v);
    return Number.isInteger(n) && !String(v).includes('.') ? null : msg;
  };

export class FieldFormatError extends TypeError {
  constructor(field, message, userMessage) {
    super(message);
    this.name = 'FieldFormatError';
    this.field = field;
    this.userMessage = userMessage || message;
  }
}

// Matches non-negative decimal numbers: 0, 15, 24.5, .5, 15.
// Rejects: 1e2, 0x1F, 15abc, -5
export const DECIMAL_RE = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

export const decimal =
  (msg = MSG.number) =>
  (v) => {
    if (isEmpty(v)) return null;
    const str = String(v).trim();
    // DECIMAL_RE matches the syntax; Number.isFinite guards against absurdly long digit strings overflowing to Infinity
    return DECIMAL_RE.test(str) && Number.isFinite(Number(str)) ? null : msg;
  };

export const decimalRange = (min, max, msg) => {
  const numMin = min != null ? Number(min) : Number.NEGATIVE_INFINITY;
  const numMax = max != null ? Number(max) : Number.POSITIVE_INFINITY;
  return (v) => {
    if (isEmpty(v)) return null;
    const str = String(v).trim();
    if (!DECIMAL_RE.test(str)) return MSG.number;
    const n = Number(str);
    return n >= numMin && n <= numMax
      ? null
      : msg || `Enter a value between ${numMin} and ${numMax}.`;
  };
};

export const maxDecimals =
  (n = 2, msg) =>
  (v) => {
    if (isEmpty(v)) return null;
    const str = String(v).trim();
    if (!DECIMAL_RE.test(str)) return MSG.number;
    const dotIdx = str.indexOf('.');
    if (dotIdx === -1) return null;
    const frac = str.slice(dotIdx + 1);
    return frac.length <= n ? null : msg || `Enter at most ${n} decimal places.`;
  };

/** Runs validators in order and returns the first error, or null. */
export function runValidators(value, validators = []) {
  for (const validate of validators) {
    const error = validate(value);
    if (error) return error;
  }
  return null;
}

/**
 * Default validators inferred from an input `type` (plus optional min/max for
 * numbers). Combine with `required()` for required fields.
 */
export function validatorsForType(type, { min, max } = {}) {
  switch (type) {
    case 'decimal':
      return min != null || max != null ? [decimalRange(min, max)] : [decimal()];
    case 'email':
      return [email()];
    case 'tel':
      return [phone()];
    case 'url':
      return [url()];
    case 'number':
      return min != null || max != null
        ? [range(min ?? Number.NEGATIVE_INFINITY, max ?? Number.POSITIVE_INFINITY)]
        : [number()];
    default:
      return [];
  }
}

// Exact LOV-code check, case-insensitive. Lowercase 'other' is what TRAFFIC/AUDIENCE
// option values use today; remove the tolerance if those are ever migrated.
export const isOther = (v) =>
  String(v ?? '')
    .trim()
    .toUpperCase() === 'OTHER';

// Unicode invisible code points (ZWSP, ZWNJ, ZWJ, Word Joiner, BOM)
const INVISIBLE_CODE_POINTS = new Set([
  0x200b, // ZERO WIDTH SPACE
  0x200c, // ZERO WIDTH NON-JOINER
  0x200d, // ZERO WIDTH JOINER
  0x2060, // WORD JOINER
  0xfeff, // ZERO WIDTH NO-BREAK SPACE / BOM
]);

const isWhitespaceOrInvisibleCode = (code) => {
  // Standard ASCII whitespace (\t, \n, \r, space) or NBSP (\u00A0 = 160)
  if (code <= 32 || code === 160) return true;
  if (INVISIBLE_CODE_POINTS.has(code)) return true;
  return false;
};

/**
 * Strips leading and trailing whitespace and invisible Unicode characters
 * (\u200B, \u200C, \u200D, \u2060, \uFEFF, NBSP).
 */
export function cleanText(v) {
  if (v == null) return '';
  const str = String(v);
  let start = 0;
  let end = str.length;
  while (start < end && isWhitespaceOrInvisibleCode(str.charCodeAt(start))) {
    start++;
  }
  while (end > start && isWhitespaceOrInvisibleCode(str.charCodeAt(end - 1))) {
    end--;
  }
  return str.slice(start, end);
}

/** Returns true if string is null, undefined, empty, or whitespace/invisible-only. */
export const isBlank = (v) => {
  if (v == null) return true;
  const str = String(v);
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (!isWhitespaceOrInvisibleCode(code)) return false;
  }
  return true;
};

/** Inverse of isBlank. */
export const isNotBlank = (v) => !isBlank(v);

const TAG_REGEX = /<\/?[a-zA-Z][^>]*>|<!--[\s\S]*?-->/g;
const TAG_START = /<+(?=[a-zA-Z/!])/g;
// Matches zero-width spaces, joiners/non-joiners, word joiner, BOM, and bidi override control characters.
// eslint-disable-next-line no-misleading-character-class -- \u200C (ZWNJ) and \u200D (ZWJ) are intentionally matched in sanitization
const INVISIBLE_OR_BIDI = /[\u200B\u200C\u200D\u2060\uFEFF\u202A-\u202E\u2066-\u2069]/g;
const MAX_RAW_LENGTH = 10_000;

/**
 * Strips HTML and XML tags from free-form text.
 * Truncates raw inputs exceeding 10,000 characters to prevent quadratic ReDoS regex scanning.
 * Neutralizes zero-width code points and bidi overrides before tag scanning to prevent evasion (e.g. <s\u200Bcript>).
 * Loops iteratively (up to 10 passes) to defeat nested tag evasion (e.g. <<script>script>).
 * Fails closed by disarming any unclosed tag markers (< followed by a tag start character [a-zA-Z/!]).
 */
export function stripHtmlTags(v) {
  if (v == null) return '';
  let str = String(v);
  if (str.length > MAX_RAW_LENGTH) {
    str = str.slice(0, MAX_RAW_LENGTH);
  }
  str = str.replace(INVISIBLE_OR_BIDI, '');
  for (let i = 0; i < 10; i++) {
    const next = str.replace(TAG_REGEX, '');
    if (next === str) break;
    str = next;
  }
  return str.replace(TAG_START, '');
}

/**
 * Combines HTML tag stripping, invisible Unicode stripping, and whitespace trimming.
 */
export function sanitizeText(v) {
  if (v == null) return '';
  return cleanText(stripHtmlTags(v));
}
