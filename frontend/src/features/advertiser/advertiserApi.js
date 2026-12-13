import { api } from '@/lib/apiClient';

/**
 * REST API client for the advertiser's own profile (Advertiser Portal Settings tab).
 * All routes require ROLE_ADVERTISER.
 */
export const advertiserApi = {
  getProfile: (config) => api.get('/api/advertiser/profile', config).then((r) => r.data),
  updateProfile: (payload) => api.put('/api/advertiser/profile', payload).then((r) => r.data),
};
