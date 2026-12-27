import { api } from '@/lib/apiClient';

/**
 * REST API client for the advertiser portal (Profile Settings & Campaign Briefs).
 * All routes require ROLE_ADVERTISER.
 */
export const advertiserApi = {
  getProfile: (config) => api.get('/api/advertiser/profile', config).then((r) => r.data),
  updateProfile: (payload) => api.put('/api/advertiser/profile', payload).then((r) => r.data),
  getMedia: (config) => api.get('/api/advertiser/profile/media', config).then((r) => r.data),
  uploadMedia: (category, file, uploadId) => {
    const formData = new FormData();
    formData.append('category', category);
    formData.append('file', file);
    if (uploadId) formData.append('uploadId', uploadId);
    return api
      .post('/api/advertiser/profile/media', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  deleteMedia: (mediaId) => api.delete(`/api/advertiser/profile/media/${mediaId}`),
  getBusinessTypes: (config) =>
    api.get('/api/lov/advertiser-business-types', config).then((r) => r.data),
  getIndustries: (config) => api.get('/api/lov/advertiser-industries', config).then((r) => r.data),
  getCoverageScopes: (config) => api.get('/api/lov/coverage-scopes', config).then((r) => r.data),

  getCampaigns: ({ status, q, page = 0, size = 10, sort = 'createdAt,desc' } = {}, config) =>
    api
      .get('/api/advertiser/campaigns', {
        ...config,
        params: {
          ...(status ? { status } : {}),
          ...(q ? { q } : {}),
          page,
          size,
          sort,
        },
      })
      .then((r) => r.data),
  getCampaignSummary: (config) =>
    api.get('/api/advertiser/campaigns/summary', config).then((r) => r.data),
  getDashboardSummary: (config) =>
    api.get('/api/advertiser/dashboard/summary', config).then((r) => r.data),
  getCampaign: (id, config) =>
    api.get(`/api/advertiser/campaigns/${id}`, config).then((r) => r.data),
  createCampaign: (payload) => api.post('/api/advertiser/campaigns', payload).then((r) => r.data),
  updateCampaign: (id, payload) =>
    api.put(`/api/advertiser/campaigns/${id}`, payload).then((r) => r.data),
  cancelCampaign: (id) => api.patch(`/api/advertiser/campaigns/${id}/cancel`).then((r) => r.data),
  deleteCampaign: (id) => api.delete(`/api/advertiser/campaigns/${id}`),

  getCampaignMedia: (campaignId, config) =>
    api.get(`/api/advertiser/campaigns/${campaignId}/media`, config).then((r) => r.data),
  uploadCampaignMedia: (campaignId, category, file, uploadId) => {
    const formData = new FormData();
    formData.append('category', category);
    formData.append('file', file);
    if (uploadId) formData.append('uploadId', uploadId);
    return api
      .post(`/api/advertiser/campaigns/${campaignId}/media`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  deleteCampaignMedia: (campaignId, mediaId) =>
    api.delete(`/api/advertiser/campaigns/${campaignId}/media/${mediaId}`),

  getSavedBillboards: ({ page = 0, size = 12 } = {}, config = {}) =>
    api
      .get('/api/advertiser/saved-billboards', {
        ...config,
        params: { page, size },
      })
      .then((r) => r.data),
  saveBillboard: (listingId) =>
    api.post(`/api/advertiser/saved-billboards/${listingId}`).then((r) => r.data),
  unsaveBillboard: (listingId) => api.delete(`/api/advertiser/saved-billboards/${listingId}`),

  /**
   * Fetches a private media/document URL via Axios (so Authorization: Bearer <jwt>
   * is attached) and opens the resulting blob in a new tab.
   * Pre-opens the blank tab synchronously so browser popup blockers allow it.
   */
  openPrivateMedia: async (url) => {
    const win = window.open('', '_blank');
    try {
      const res = await api.get(url, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(res.data);
      if (win) {
        win.opener = null;
        win.location = blobUrl;
      } else {
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (err) {
      if (win) win.close();
      throw err;
    }
  },
};
