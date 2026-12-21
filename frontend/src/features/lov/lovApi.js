import { api } from '@/lib/apiClient';

/**
 * Public list-of-values lookups (`GET /api/lov/**`, no sign-in required).
 * Each call accepts an optional axios config (e.g. `{ signal }` to cancel on unmount).
 */
export const lovApi = {
  /** @returns {Promise<Array<{ code: string, label: string }>>} */
  getBillboardTypes: (config = {}) =>
    api.get('/api/lov/billboard-types', config).then((r) => r.data),
};
