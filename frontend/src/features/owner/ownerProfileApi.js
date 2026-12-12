import { api } from '@/lib/apiClient';

/**
 * REST API client for the owner's own profile and notification preferences
 * (Owner Portal Profile page). All routes require ROLE_OWNER.
 */
export const ownerProfileApi = {
  getProfile: () => api.get('/api/owner/profile').then((r) => r.data),
  getOnboardingStatus: () => api.get('/api/owner/onboarding').then((r) => r.data),
  updateProfile: (payload) => api.patch('/api/owner/profile', payload).then((r) => r.data),
  getNotificationPreferences: () =>
    api.get('/api/owner/notification-preferences').then((r) => r.data),
  updateNotificationPreferences: (payload) =>
    api.put('/api/owner/notification-preferences', payload).then((r) => r.data),
};
