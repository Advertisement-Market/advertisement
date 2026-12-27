/* eslint-disable react-refresh/only-export-components */
/* Data + inline icons for the advertiser dashboard (from templates/advertiser-dashboard.html). */

const I = (props) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  />
);

export const NAV = [
  {
    section: 'Main',
    items: [
      {
        page: 'overview',
        label: 'Overview',
        icon: (
          <I>
            <rect x="3" y="3" width="7" height="7" />
            <rect x="14" y="3" width="7" height="7" />
            <rect x="14" y="14" width="7" height="7" />
            <rect x="3" y="14" width="7" height="7" />
          </I>
        ),
      },
      {
        page: 'campaigns',
        label: 'Campaigns',
        icon: (
          <I>
            <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
          </I>
        ),
      },
      {
        page: 'mediaplan',
        label: 'Media Plan Builder',
        icon: (
          <I>
            <rect x="3" y="4" width="18" height="11" rx="2" />
            <path d="M12 15v5M8 20h8" />
          </I>
        ),
      },
      {
        page: 'browse-dash',
        label: 'Browse & Shortlist',
        icon: (
          <I>
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </I>
        ),
      },
    ],
  },
  {
    section: 'Manage',
    items: [
      {
        page: 'quotes',
        label: 'Quotes & Proposals',
        soon: true,
        icon: (
          <I>
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </I>
        ),
      },
      {
        page: 'tenders',
        label: 'My Tenders',
        soon: true,
        icon: (
          <I>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </I>
        ),
      },
      {
        page: 'analytics',
        label: 'Analytics & ROI',
        soon: true,
        icon: (
          <I>
            <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
            <polyline points="17 6 23 6 23 12" />
          </I>
        ),
      },
    ],
  },
  {
    section: 'Account',
    items: [
      {
        page: 'settings',
        label: 'Profile',
        icon: (
          <I>
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </I>
        ),
      },
    ],
  },
];

export const TITLES = {
  overview: 'Overview',
  campaigns: 'My Campaigns',
  mediaplan: 'Media Plan Builder',
  'browse-dash': 'Browse & Shortlist',
  quotes: 'Quotes & Proposals',
  tenders: 'My Tenders',
  analytics: 'Analytics & ROI',
  settings: 'User Profile',
};

export const NOTIF_PREFS = [
  ['New quote received', 'Email + App'],
  ['Tender bid received', 'Email + App'],
  ['Quote expiring soon', 'Email'],
  ['Campaign goes live', 'App only'],
  ['Weekly reach report', 'Email'],
];

