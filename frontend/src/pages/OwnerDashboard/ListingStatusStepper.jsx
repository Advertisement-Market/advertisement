import { Fragment } from 'react';
import { getListingLifecycle } from './ownerDashboardUtils';

/**
 * Creative lifecycle status display for a billboard listing (issue #106).
 * Renders a Draft -> Pending -> Active progress stepper; a rejected or suspended
 * listing turns the final node red. Every node pairs an icon with a text label,
 * so status is never conveyed by colour alone, and the whole stepper exposes a
 * single accessible summary (e.g. "Listing status: Pending review").
 */

const IconCheck = () => (
  <svg
    viewBox="0 0 12 12"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polyline points="1.5,6 4.5,9 10.5,3" />
  </svg>
);

const IconX = () => (
  <svg
    viewBox="0 0 12 12"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <line x1="3.2" y1="3.2" x2="8.8" y2="8.8" />
    <line x1="8.8" y1="3.2" x2="3.2" y2="8.8" />
  </svg>
);

const IconDot = () => (
  <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
    <circle cx="6" cy="6" r="3" />
  </svg>
);

function nodeGlyph(state) {
  if (state === 'done') return <IconCheck />;
  if (state === 'error') return <IconX />;
  if (state === 'current') return <IconDot />;
  return null;
}

export function ListingStatusStepper({ status }) {
  const { steps, summary } = getListingLifecycle(status);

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
            <span className={`lsx-dot ${s.state}`}>{nodeGlyph(s.state)}</span>
            <span className="lsx-label">{s.label}</span>
          </div>
        </Fragment>
      ))}
    </div>
  );
}
