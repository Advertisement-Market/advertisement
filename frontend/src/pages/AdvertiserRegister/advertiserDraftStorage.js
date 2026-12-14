/**
 * Explicit-allowlist sessionStorage draft persistence for the Advertiser Registration wizard.
 *
 * Security & privacy invariants:
 * - Uses a strict ALLOWLIST (never a denylist): secrets (`f_password`, `f_confirmPassword`),
 *   consent checkboxes (`f_termsAccept`), and non-serializable File objects are NEVER persisted.
 * - Identity-scoped keys (`ab_advertiser_register_draft:u:<userId>` or `:anon`) prevent cross-user
 *   PII leakage on shared browsers.
 * - 30-minute sliding TTL capped at 2 hours absolute age.
 * - Cleared on submit, cancel, logout, and session expiry.
 */

export const ADVERTISER_DRAFT_PREFIX = 'ab_advertiser_register_draft:';
export const ADVERTISER_DRAFT_TTL_MS = 30 * 60 * 1000;
export const ADVERTISER_DRAFT_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export const ADVERTISER_DRAFT_ALLOWLIST = Object.freeze([
  // Step 1 (non-secret login identity & email verification)
  'f_loginEmail',
  'f_verifiedLoginEmail',
  // Step 2 (business info)
  'f_companyName',
  'f_businessType',
  'f_website',
  // Step 3 (contact, OTP verification & address)
  'f_firstName',
  'f_desig',
  'f_email',
  'f_verifiedContactEmail',
  'f_phone',
  'f_phoneVerified',
  'f_verifiedPhone',
  'f_addressLine1',
  'f_addressLine2',
  'f_landmark',
  'f_pincode',
  'f_city',
  'f_state',
  // Step 4 (verification)
  'f_gst',
  'f_pan',
]);

export function draftKeyFor(userId) {
  return userId != null
    ? `${ADVERTISER_DRAFT_PREFIX}u:${userId}`
    : `${ADVERTISER_DRAFT_PREFIX}anon`;
}

function pickAllowlisted(data, { excludeLoginEmail = false } = {}) {
  const picked = {};
  if (!data || typeof data !== 'object') return picked;
  for (const key of ADVERTISER_DRAFT_ALLOWLIST) {
    if (excludeLoginEmail && (key === 'f_loginEmail' || key === 'f_verifiedLoginEmail')) continue;
    const val = data[key];
    if (val === undefined || val === null || val === '') continue;
    if (Array.isArray(val) && val.length === 0) continue;
    picked[key] = val;
  }
  return picked;
}

function pickSelections(selections) {
  const out = {};
  if (selections && Array.isArray(selections.industries) && selections.industries.length > 0) {
    out.industries = selections.industries.filter((v) => typeof v === 'string' && v.trim() !== '');
    if (out.industries.length === 0) delete out.industries;
  }
  return out;
}

function getStorage() {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/** Saves allowlisted wizard fields + industries with a 30-min sliding TTL capped at 2 hours. */
export function saveAdvertiserRegisterDraft(
  data,
  selections = {},
  userId = null,
  now = () => Date.now(),
) {
  const storage = getStorage();
  if (!storage) return;
  const fields = pickAllowlisted(data, { excludeLoginEmail: userId != null });
  const pickedSelections = pickSelections(selections);
  if (Object.keys(fields).length === 0 && Object.keys(pickedSelections).length === 0) return;

  const key = draftKeyFor(userId);
  const currentTs = now();
  let createdAt = currentTs;
  try {
    const existingRaw = storage.getItem(key);
    if (existingRaw) {
      const existing = JSON.parse(existingRaw);
      if (
        existing &&
        typeof existing.createdAt === 'number' &&
        currentTs < existing.createdAt + ADVERTISER_DRAFT_MAX_AGE_MS
      ) {
        createdAt = existing.createdAt;
      }
    }
  } catch {
    // Ignore parse errors and start fresh
  }

  const hardCap = createdAt + ADVERTISER_DRAFT_MAX_AGE_MS;
  const envelope = {
    createdAt,
    expiresAt: Math.min(currentTs + ADVERTISER_DRAFT_TTL_MS, hardCap),
    fields,
    selections: pickedSelections,
  };
  try {
    storage.setItem(key, JSON.stringify(envelope));
  } catch {
    // Ignore quota/storage errors
  }
}

/** Loads a non-expired draft for the given scope. Drops `f_loginEmail` when signed in. */
export function loadAdvertiserRegisterDraft(userId = null, now = () => Date.now()) {
  const storage = getStorage();
  if (!storage) return null;
  const key = draftKeyFor(userId);
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.expiresAt !== 'number') {
      storage.removeItem(key);
      return null;
    }
    const currentTs = now();
    const hardCap =
      typeof parsed.createdAt === 'number'
        ? parsed.createdAt + ADVERTISER_DRAFT_MAX_AGE_MS
        : parsed.expiresAt;
    if (currentTs >= parsed.expiresAt || currentTs >= hardCap) {
      storage.removeItem(key);
      return null;
    }
    const fields = pickAllowlisted(parsed.fields, { excludeLoginEmail: userId != null });
    const selections = pickSelections(parsed.selections);
    if (Object.keys(fields).length === 0 && Object.keys(selections).length === 0) {
      return null;
    }
    return { fields, selections };
  } catch {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
    return null;
  }
}

/** Migrates a non-expired `:anon` draft to the newly signed-in user's scope, dropping login email. */
export function migrateAnonAdvertiserDraftToUser(userId, now = () => Date.now()) {
  if (userId == null) return null;
  const storage = getStorage();
  if (!storage) return null;
  const anonKey = draftKeyFor(null);
  try {
    const raw = storage.getItem(anonKey);
    if (!raw) return null;
    storage.removeItem(anonKey);
    const parsed = JSON.parse(raw);
    const currentTs = now();
    const hardCap =
      typeof parsed?.createdAt === 'number'
        ? parsed.createdAt + ADVERTISER_DRAFT_MAX_AGE_MS
        : parsed?.expiresAt;
    if (
      !parsed ||
      typeof parsed.expiresAt !== 'number' ||
      currentTs >= parsed.expiresAt ||
      currentTs >= hardCap
    ) {
      return null;
    }
    const fields = pickAllowlisted(parsed.fields, { excludeLoginEmail: true });
    const selections = pickSelections(parsed.selections);
    if (Object.keys(fields).length === 0 && Object.keys(selections).length === 0) {
      return null;
    }
    const envelope = {
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : currentTs,
      expiresAt: parsed.expiresAt,
      fields,
      selections,
    };
    storage.setItem(draftKeyFor(userId), JSON.stringify(envelope));
    return { fields, selections };
  } catch {
    try {
      storage.removeItem(anonKey);
    } catch {
      // Ignore storage errors
    }
    return null;
  }
}

/** Discards only the `:anon` draft. */
export function clearAnonAdvertiserDraft() {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(draftKeyFor(null));
  } catch {
    // Ignore storage errors
  }
}

/** Wipes all advertiser registration drafts (`:anon` and `:u:*`) from sessionStorage. */
export function clearAdvertiserRegisterDraft() {
  const storage = getStorage();
  if (!storage) return;
  try {
    const keysToRemove = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && k.startsWith(ADVERTISER_DRAFT_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => storage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}
