import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { AuthProvider } from './AuthProvider';
import { useAuth } from './AuthContext';
import { authStorage } from '@/lib/authStorage';

function Consumer() {
  const { user, updateUser } = useAuth();
  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ');
  return (
    <div>
      <span data-testid="name">{displayName}</span>
      <span data-testid="user-json">{JSON.stringify(user)}</span>
      <button
        type="button"
        onClick={() => updateUser({ firstName: 'Rohan', lastName: null, phone: '9988776655' })}
      >
        Update
      </button>
    </div>
  );
}

describe('AuthProvider updateUser', () => {
  beforeEach(() => {
    localStorage.clear();
    authStorage.setSession({
      accessToken: 'tok-123',
      user: {
        id: 42,
        email: 'founder@nimbusfoods.in',
        role: 'ADVERTISER',
        firstName: 'Aarav',
        lastName: 'Mehta',
        phone: '9876543210',
      },
    });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('updates state and ab_user while preserving id, role, email, and access token, and handles lastName null', () => {
    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );

    expect(screen.getByTestId('name').textContent).toBe('Aarav Mehta');

    fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(screen.getByTestId('name').textContent).toBe('Rohan');
    const stored = authStorage.getUser();
    expect(stored).toEqual({
      id: 42,
      email: 'founder@nimbusfoods.in',
      role: 'ADVERTISER',
      firstName: 'Rohan',
      lastName: null,
      phone: '9988776655',
    });
    expect(authStorage.getAccessToken()).toBe('tok-123');
  });
});
