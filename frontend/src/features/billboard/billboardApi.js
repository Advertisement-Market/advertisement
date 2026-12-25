import { api } from '@/lib/apiClient';

/**
 * Public marketplace billboard discovery and detail APIs (`/api/billboards/**`).
 * Accepts optional Axios config (e.g. `{ signal }`) for request cancellation.
 */
export const billboardApi = {
  getBillboards: (params = {}, config = {}) =>
    api
      .get('/api/billboards', {
        ...config,
        params: Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined),
        ),
      })
      .then((r) => r.data),
  getBillboard: (id, config = {}) =>
    api.get(`/api/billboards/${id}`, config).then((r) => r.data),
  getCities: (config = {}) => api.get('/api/billboards/cities', config).then((r) => r.data),
  getBillboardTypes: (config = {}) =>
    api.get('/api/lov/billboard-types', config).then((r) => r.data),
  getTrafficTypes: (config = {}) =>
    api.get('/api/lov/traffic-types', config).then((r) => r.data),
};
