// Moved to the shared billboard feature module (also used by the HomePage); re-exported here so
// existing Owner Dashboard imports keep working.
export {
  escapeRegExp,
  formatListingMeta,
  formatListingMonthlyPrice,
} from '@/features/billboard/billboardFormatters';

/**
 * Extracts and returns up to `limit` most recent listings sorted deterministically by creation date.
 * Immutably sorts without modifying the incoming array.
 *
 * @param {Array} listings
 * @param {number} limit
 * @returns {Array}
 */
export function getRecentListings(listings = [], limit = 3) {
  if (!Array.isArray(listings) || limit <= 0) return [];

  return [...listings]
    .map((item, originalIndex) => ({ item, originalIndex }))
    .sort((a, b) => {
      const timeA = new Date(a.item?.createdAt || 0).getTime();
      const timeB = new Date(b.item?.createdAt || 0).getTime();
      const validA = Number.isNaN(timeA) ? 0 : timeA;
      const validB = Number.isNaN(timeB) ? 0 : timeB;

      if (validB !== validA) {
        return validB - validA;
      }

      // Numeric id tiebreaker if valid and distinct
      const idA = Number(a.item?.id);
      const idB = Number(b.item?.id);
      if (!Number.isNaN(idA) && !Number.isNaN(idB) && idB !== idA) {
        return idB - idA;
      }

      // Stable fallback to original index
      return a.originalIndex - b.originalIndex;
    })
    .slice(0, limit)
    .map((wrapper) => wrapper.item);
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

/**
 * Normalizes status string and maps to badge label, text, and CSS chip class.
 *
 * @param {string} status
 * @returns {{ label: string, text: string, className: string, bg: string, color: string }}
 */
export function getListingStatusBadge(status) {
  if (!status) {
    return {
      label: 'Unknown',
      text: 'Unknown',
      className: 'chip-neutral',
      bg: '#f1f5f9',
      color: '#475569',
    };
  }

  const norm = String(status).trim().toUpperCase();

  switch (norm) {
    case 'ACTIVE':
    case 'AVAILABLE':
      return {
        label: 'Available',
        text: 'Active',
        className: 'chip-available',
        bg: '#ccfbf1',
        color: '#0f766e',
      };
    case 'BOOKED':
      return {
        label: 'Booked',
        text: 'Booked',
        className: 'chip-booked',
        bg: '#ffe4e6',
        color: '#be123c',
      };
    case 'PENDING_APPROVAL':
    case 'PENDING_VERIFICATION':
    case 'UNDER_REVIEW':
      return {
        label: 'Under Review',
        text: 'Pending Review',
        className: 'chip-pending',
        bg: '#fef3c7',
        color: '#b45309',
      };
    case 'DRAFT':
      return {
        label: 'Draft',
        text: 'Draft',
        className: 'chip-draft',
        bg: '#f1f5f9',
        color: '#475569',
      };
    case 'SUSPENDED':
      return {
        label: 'Unavailable',
        text: 'Suspended',
        className: 'chip-declined',
        bg: '#ffe4e6',
        color: '#be123c',
      };
    case 'REJECTED':
      return {
        label: 'Unavailable',
        text: 'Rejected',
        className: 'chip-declined',
        bg: '#fee2e2',
        color: '#b91c1c',
      };
    default: {
      const label = norm
        .split('_')
        .map((w) => (w.length > 0 ? w.charAt(0) + w.slice(1).toLowerCase() : ''))
        .join(' ');
      return {
        label: label || 'Unknown',
        text: label || 'Unknown',
        className: 'chip-neutral',
        bg: '#f1f5f9',
        color: '#475569',
      };
    }
  }
}

/**
 * Maps a backend BillboardStatus to a three-stage lifecycle stepper model
 * (Draft -> Pending -> Active). A rejected or suspended listing turns the final
 * stage into an `error` node (Rejected / Suspended) instead of Active.
 *
 * Each returned step carries a `state` of 'done' | 'current' | 'upcoming' | 'error'
 * so the UI can pair every node with an icon AND a label (never colour alone).
 *
 * @param {string} status backend BillboardStatus (DRAFT, PENDING_APPROVAL, ACTIVE, REJECTED, SUSPENDED)
 * @returns {{
 *   steps: Array<{ key: string, label: string, state: 'done'|'current'|'upcoming'|'error' }>,
 *   status: string,
 *   error: null | 'rejected' | 'suspended',
 *   action: 'submit' | 'view' | 'resubmit' | 'contact' | 'manage',
 *   summary: string,
 * }}
 */
export function getListingLifecycle(status) {
  const norm = status ? String(status).trim().toUpperCase() : '';

  const isPending =
    norm === 'PENDING_APPROVAL' || norm === 'PENDING_VERIFICATION' || norm === 'UNDER_REVIEW';
  const isActive = norm === 'ACTIVE' || norm === 'AVAILABLE' || norm === 'BOOKED';
  const isRejected = norm === 'REJECTED';
  const isSuspended = norm === 'SUSPENDED';

  // Index of the stage the listing currently sits at: 0 = Draft, 1 = Pending, 2 = final.
  let current = 0;
  if (isPending) current = 1;
  else if (isActive || isRejected || isSuspended) current = 2;

  const error = isRejected ? 'rejected' : isSuspended ? 'suspended' : null;

  const base = [
    { key: 'draft', label: 'Draft' },
    { key: 'pending', label: 'Pending' },
    { key: 'active', label: 'Active' },
  ];

  const steps = base.map((s, i) => {
    let state;
    if (i < current) state = 'done';
    else if (i === current) state = 'current';
    else state = 'upcoming';

    let label = s.label;
    if (i === 2) {
      if (error === 'rejected') {
        state = 'error';
        label = 'Rejected';
      } else if (error === 'suspended') {
        state = 'error';
        label = 'Suspended';
      } else if (isActive) {
        state = 'done';
      }
    }
    return { key: s.key, label, state };
  });

  // Default to 'submit' so unknown statuses — which fall back to the Draft stage
  // for steps/summary above — get a consistent Draft action instead of 'manage'.
  let action = 'submit';
  if (isPending) action = 'view';
  else if (isActive) action = 'manage';
  else if (isRejected) action = 'resubmit';
  else if (isSuspended) action = 'contact';

  const summary = isPending
    ? 'Pending review'
    : isActive
      ? 'Active'
      : isRejected
        ? 'Rejected'
        : isSuspended
          ? 'Suspended'
          : 'Draft (not submitted)';

  return { steps, status: norm, error, action, summary };
}
