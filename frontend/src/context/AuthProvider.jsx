import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './AuthContext';
import { authStorage } from '@/lib/authStorage';
import { authApi } from '@/features/auth/authApi';
import { registerSessionRefreshedHandler, resetSessionExpiryGuard } from '@/lib/apiClient';
import { clearOwnerRegisterDraft } from '@/pages/OwnerRegister/ownerDraftStorage';
import { clearAdvertiserRegisterDraft } from '@/pages/AdvertiserRegister/advertiserDraftStorage';

/**
 * Holds the authenticated user and exposes login / register / onboarding / logout actions.
 * On success each action stores the session attributes + user and updates state; the session
 * is rehydrated from localStorage on load and kept synchronized with background token refreshes.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => authStorage.getUser());

  const applySession = useCallback((response) => {
    authStorage.setSession(response);
    resetSessionExpiryGuard();
    setUser(response.user);
    return response;
  }, []);

  const clearSessionLocal = useCallback(() => {
    authStorage.clear();
    clearOwnerRegisterDraft();
    clearAdvertiserRegisterDraft();
    setUser(null);
  }, []);

  /**
   * Merge updated identity fields (e.g. after a profile edit) into the cached user and persist
   * them, so the avatar/name and any `useAuth().user` consumers reflect the change without a
   * re-login. No-op when signed out.
   */
  const updateUser = useCallback((partial) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...partial };
      authStorage.setUser(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const unregisterRefresh = registerSessionRefreshedHandler((data) => {
      if (data?.user) {
        setUser(data.user);
      }
    });

    // Synchronize auth state (role promotion, login, logout) across open browser tabs so
    // background tabs pick up the promoted OWNER role immediately without a 15-min stale window.
    const onStorage = (event) => {
      if (event.key === 'ab_user' || event.key === null) {
        setUser(authStorage.getUser());
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      unregisterRefresh();
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const login = useCallback(
    (email, password) => authApi.login(email, password).then(applySession),
    [applySession],
  );
  const loginWithGoogle = useCallback(
    (idToken) => authApi.google(idToken).then(applySession),
    [applySession],
  );
  const registerBasic = useCallback(
    (payload) => authApi.register(payload).then(applySession),
    [applySession],
  );
  const registerAdvertiser = useCallback(
    (dto) => authApi.registerAdvertiser(dto).then(applySession),
    [applySession],
  );
  const registerOwner = useCallback(
    (dto) => authApi.registerOwner(dto).then(applySession),
    [applySession],
  );
  const onboardOwner = useCallback(
    (dto) => authApi.onboardOwner(dto).then(applySession),
    [applySession],
  );
  const registerAgency = useCallback(
    (dto) => authApi.registerAgency(dto).then(applySession),
    [applySession],
  );

  const logout = useCallback(() => {
    authApi.logout().catch(() => {});
    clearSessionLocal();
  }, [clearSessionLocal]);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: !!user,
      login,
      loginWithGoogle,
      registerBasic,
      registerAdvertiser,
      registerOwner,
      onboardOwner,
      registerAgency,
      updateUser,
      clearSessionLocal,
      logout,
    }),
    [
      user,
      login,
      loginWithGoogle,
      registerBasic,
      registerAdvertiser,
      registerOwner,
      onboardOwner,
      registerAgency,
      updateUser,
      clearSessionLocal,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
