import { Fragment } from 'react';
import { getListingLifecycle } from './ownerDashboardUtils';

/**
 * Creative lifecycle status display for a billboard listing (issue #106).
 * Renders a Draft -> Pending -> Active progress stepper; a rejected or suspended
 * listing turns the final node red. Every node pairs a stage-specific icon with a
 * text label, so status is never conveyed by colour alone, and the whole stepper
 * exposes a single accessible summary (e.g. "Listing status: Pending review").
 *
 * Icons: a completed stage shows a check; otherwise each stage shows its own glyph
 * (Draft = pencil, Pending = clock, Active = broadcast). The final node turns into a
 * cross (rejected) or a ban sign (suspended).
 */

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

const IconCross = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true">
    <line x1="7" y1="7" x2="17" y2="17" />
    <line x1="17" y1="7" x2="7" y2="17" />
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
  active: <IconBroadcast />,
};

function nodeGlyph(step, error) {
  if (step.state === 'done') return <IconCheck />;
  if (step.state === 'error') return error === 'suspended' ? <IconBan /> : <IconCross />;
  return STAGE_ICON[step.key] ?? null;
}

export function ListingStatusStepper({ status }) {
  const { steps, summary, error } = getListingLifecycle(status);

  return (
    <div className="lsx-stepper" role="img" aria-label={`Listing status: ${summary}`}>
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
            <span className={`lsx-dot ${s.state}`}>{nodeGlyph(s, error)}</span>
            <span className="lsx-label">{s.label}</span>
          </div>
        </Fragment>
      ))}
    </div>
  );
}
