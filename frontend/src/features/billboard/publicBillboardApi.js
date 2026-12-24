import { api } from '@/lib/apiClient';

/**
 * Public billboard marketplace reads (`/api/billboards/**`, no sign-in required).
 * Each call accepts an optional axios config, e.g. `{ signal }` to cancel on unmount.
 */
export const publicBillboardApi = {
  /**
   * HomePage showcase: up to `limit` ACTIVE listings, admin-featured first, then newest.
   * @returns {Promise<Array<object>>} PublicShowcaseBillboardDto[]
   */
  getFeatured: ({ limit = 4 } = {}, config = {}) =>
    api.get('/api/billboards/featured', { params: { limit }, ...config }).then((r) => r.data),
};
