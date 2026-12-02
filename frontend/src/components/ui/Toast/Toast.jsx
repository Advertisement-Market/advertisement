import { useContext } from 'react';
import { cn } from '@/lib/cn';
import { ToastContext } from '@/context/ToastContext';

/**
 * Renders the global toast element. Placed inside the page scope so it inherits
 * the page's `.toast` styling. Visibility is driven by ToastProvider state, and
 * renders nothing when mounted outside a ToastProvider (e.g. isolated tests).
 *
 * @param {object} [props]
 * @param {string} [props.className]
 */
export function Toast({ className } = {}) {
  const ctx = useContext(ToastContext);
  if (!ctx) return null;
  const { message, visible } = ctx;
  return (
    <div className={cn('toast', visible && 'show', className)} role="status" aria-live="polite">
      {message}
    </div>
  );
}
