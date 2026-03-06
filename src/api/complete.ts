/**
 * 완료된 이슈 API - 인터페이스 정의서 I005
 */

import { apiClient } from './client';

export const completeApi = {
  /** I005_IFD_001 - 완료된 이슈 조회 */
  getList: (params?: { size?: number; page?: number }) =>
    apiClient.get('issues/complete', { params }),

  /** I005_IFD_003 - 이슈 재오픈 */
  reopen: (issueSid: number | string) => apiClient.patch(`issues/${issueSid}/reopen`),
};
