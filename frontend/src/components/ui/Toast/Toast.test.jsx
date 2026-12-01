import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ToastProvider } from '@/context/ToastProvider';
import { useToast } from '@/context/ToastContext';
import { Toast } from './Toast';

describe('Toast', () => {
  it('renders null safely when mounted outside a ToastProvider', () => {
    const { container } = render(<Toast />);
    expect(container.firstChild).toBeNull();
  });

  it('renders visible toast message and optional className inside ToastProvider', () => {
    const Trigger = () => {
      const { showToast } = useToast();
      return (
        <button type="button" onClick={() => showToast('Saved cleanly!')}>
          Fire Toast
        </button>
      );
    };

    render(
      <ToastProvider>
        <Trigger />
        <Toast className="custom-toast" />
      </ToastProvider>,
    );

    const status = screen.getByRole('status');
    expect(status.classList.contains('toast')).toBe(true);
    expect(status.classList.contains('custom-toast')).toBe(true);
    expect(status.classList.contains('show')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Fire Toast' }));
    expect(status.classList.contains('show')).toBe(true);
    expect(status.textContent).toBe('Saved cleanly!');
  });
});
