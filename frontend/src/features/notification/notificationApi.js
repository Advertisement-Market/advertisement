import { api } from '@/lib/apiClient';

/**
 * Shared API client for user notifications across all personas.
 */
export const notificationApi = {
  getNotifications: (config = {}) => api.get('/api/notifications', config).then((r) => r.data),
  markAsRead: (id) => api.patch(`/api/notifications/${id}/read`),
  markAllAsRead: () => api.post('/api/notifications/read-all'),
};
