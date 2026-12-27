import { Fragment } from 'react';

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

const IconCheck = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
    <polyline points="5 12.5 10 17.5 19 7" />
  </svg>
);

const IconBan = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
  </svg>
);

const IconPencil = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
    <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17z" />
    <path d="M13.5 6.5l3 3" />
  </svg>
);

const IconClock = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <polyline points="12 7.5 12 12 15 14" />
  </svg>
);

const IconBroadcast = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
    <circle cx="12" cy="12" r="2" />
    <path d="M16.2 7.8a6 6 0 0 1 0 8.4" />
    <path d="M7.8 16.2a6 6 0 0 1 0-8.4" />
    <path d="M19 5a9.8 9.8 0 0 1 0 14" />
    <path d="M5 19A9.8 9.8 0 0 1 5 5" />
  </svg>
);

const STAGE_ICON = {
  draft: <IconPencil />,
  pending: <IconClock />,
  live: <IconBroadcast />,
};

function getCampaignLifecycle(status) {
  switch (status) {
    case 'DRAFT':
      return {
        summary: 'Draft',
        steps: [
          { key: 'draft', label: 'Draft', state: 'current' },
          { key: 'pending', label: 'Review', state: 'upcoming' },
          { key: 'live', label: 'Active', state: 'upcoming' },
        ],
      };
    case 'PENDING_REVIEW':
      return {
        summary: 'Pending Review',
        steps: [
          { key: 'draft', label: 'Draft', state: 'done' },
          { key: 'pending', label: 'Review', state: 'current' },
          { key: 'live', label: 'Active', state: 'upcoming' },
        ],
      };
    case 'SCHEDULED':
      return {
        summary: 'Scheduled',
        steps: [
          { key: 'draft', label: 'Draft', state: 'done' },
          { key: 'pending', label: 'Review', state: 'done' },
          { key: 'live', label: 'Scheduled', state: 'current' },
        ],
      };
    case 'ACTIVE':
      return {
        summary: 'Active',
        steps: [
          { key: 'draft', label: 'Draft', state: 'done' },
          { key: 'pending', label: 'Review', state: 'done' },
          { key: 'live', label: 'Active', state: 'done' },
        ],
      };
    case 'COMPLETED':
      return {
        summary: 'Completed',
        steps: [
          { key: 'draft', label: 'Draft', state: 'done' },
          { key: 'pending', label: 'Review', state: 'done' },
          { key: 'live', label: 'Done', state: 'done' },
        ],
      };
    case 'CANCELLED':
      return {
        summary: 'Cancelled',
        steps: [
          { key: 'draft', label: 'Draft', state: 'done' },
          { key: 'pending', label: 'Review', state: 'done' },
          { key: 'live', label: 'Cancelled', state: 'error' },
        ],
      };
    default:
      return {
        summary: status || 'Unknown',
        steps: [
          { key: 'draft', label: 'Draft', state: 'upcoming' },
          { key: 'pending', label: 'Review', state: 'upcoming' },
          { key: 'live', label: 'Active', state: 'upcoming' },
        ],
      };
  }
}

export function CampaignStatusStepper({ status }) {
  const { steps, summary } = getCampaignLifecycle(status);

  return (
    <div className="lsx-stepper" role="img" aria-label={`Campaign status: ${summary}`}>
      {steps.map((s, i) => (
        <Fragment key={s.key}>
          {i > 0 && (
            <span
              className={`lsx-bar${steps[i - 1].state === 'done' ? ' done' : ''}`}
              aria-hidden="true"
            />
          )}
          <div
            className={`lsx-node${s.state !== 'upcoming' ? ' on' : ''}${
              s.state === 'error' ? ' err' : ''
            }`}
          >
            <span className={`lsx-dot ${s.state}`}>
              {s.state === 'done' ? (
                <IconCheck />
              ) : s.state === 'error' ? (
                <IconBan />
              ) : (
                STAGE_ICON[s.key]
              )}
            </span>
            <span className="lsx-label">{s.label}</span>
          </div>
        </Fragment>
      ))}
    </div>
  );
}
