/**
 * 회의 안건 API - 인터페이스 정의서 I004
 */

import { apiClient } from './client';

export const meetingsApi = {
  /** I004_IFD_001 - 회의 완료 처리 */
  complete: (issueSid: number | string) => apiClient.patch(`issues/${issueSid}/complete`),

  /** I004_IFD_002 - 회의 안건 조회 */
  getList: () => apiClient.get('issues/meetings'),
};
