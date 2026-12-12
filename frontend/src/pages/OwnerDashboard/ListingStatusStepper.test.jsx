import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { ListingStatusStepper } from './ListingStatusStepper';

/**
 * Issue #106: the lifecycle stepper must reflect the real backend state, pair every
 * node with an icon + label (never colour alone), and expose one accessible summary.
 */

afterEach(cleanup);

const dotOf = (label) => screen.getByText(label).closest('.lsx-node').querySelector('.lsx-dot');

describe('ListingStatusStepper', () => {
  it('renders the three lifecycle stages with labels', () => {
    render(<ListingStatusStepper status="DRAFT" />);
    expect(screen.getByText('Draft')).toBeDefined();
    expect(screen.getByText('Pending')).toBeDefined();
    expect(screen.getByText('Active')).toBeDefined();
  });

  it('exposes a single accessible status summary', () => {
    render(<ListingStatusStepper status="PENDING_APPROVAL" />);
    expect(screen.getByRole('img', { name: 'Listing status: Pending review' })).toBeDefined();
  });

  it('marks the current stage and leaves later stages upcoming (DRAFT)', () => {
    render(<ListingStatusStepper status="DRAFT" />);
    expect(dotOf('Draft').classList.contains('current')).toBe(true);
    expect(dotOf('Pending').classList.contains('upcoming')).toBe(true);
    expect(dotOf('Active').classList.contains('upcoming')).toBe(true);
  });

  it('turns the final node into an error labelled Rejected', () => {
    render(<ListingStatusStepper status="REJECTED" />);
    expect(
      screen.getByText('Draft').closest('.lsx-node').querySelector('.lsx-dot.done'),
    ).toBeTruthy();
    const finalNode = screen.getByText('Rejected').closest('.lsx-node');
    expect(within(finalNode).getByText('Rejected')).toBeDefined();
    expect(finalNode.querySelector('.lsx-dot').classList.contains('error')).toBe(true);
    expect(finalNode.classList.contains('err')).toBe(true);
    // Status is not colour alone — the error node carries a visible X glyph.
    expect(finalNode.querySelector('.lsx-dot svg')).toBeTruthy();
    expect(screen.queryByText('Active')).toBeNull();
  });

  it('shows all stages done for an active listing', () => {
    render(<ListingStatusStepper status="ACTIVE" />);
    ['Draft', 'Pending', 'Active'].forEach((label) => {
      expect(dotOf(label).classList.contains('done')).toBe(true);
    });
  });

  it('gives every node a stage icon (never colour alone)', () => {
    render(<ListingStatusStepper status="DRAFT" />);
    // Current and upcoming nodes carry their own glyph, not an empty circle.
    ['Draft', 'Pending', 'Active'].forEach((label) => {
      expect(dotOf(label).querySelector('svg')).toBeTruthy();
    });
  });

  it('uses a ban glyph (not a cross) for a suspended listing', () => {
    render(<ListingStatusStepper status="SUSPENDED" />);
    const finalNode = screen.getByText('Suspended').closest('.lsx-node');
    expect(finalNode.querySelector('.lsx-dot.error svg')).toBeTruthy();
    // A ban sign is a circle + slash; a cross has no circle.
    expect(finalNode.querySelector('.lsx-dot svg circle')).toBeTruthy();
  });
});
