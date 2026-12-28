import { api } from '@/lib/apiClient';

/**
 * TEMPORARY dev-only review console API (/api/dev/review/**).
 * Only imported by lazy-loaded DevReviewPage behind `import.meta.env.DEV`.
 */
export const devReviewApi = {
  listBillboards: (status, config) =>
    api
      .get('/api/dev/review/billboards', {
        ...config,
        params: status ? { status } : undefined,
      })
      .then((r) => r.data),
  updateBillboard: (id, payload) =>
    api.patch(`/api/dev/review/billboards/${id}`, payload).then((r) => r.data),
  listCampaigns: (status, config) =>
    api
      .get('/api/dev/review/campaigns', {
        ...config,
        params: status ? { status } : undefined,
      })
      .then((r) => r.data),
  updateCampaign: (id, payload) =>
    api.patch(`/api/dev/review/campaigns/${id}`, payload).then((r) => r.data),
};
