/**
 * 대시보드 API - 인터페이스 정의서 I001
 */

import { apiClient } from './client';

export const dashboardApi = {
  /** I001_IFD_001 - 총 이슈 개수 조회 */
  getCounts: () => apiClient.get('issues/dashboard/counts'),

  /** I001_IFD_002 - 최근 이슈 조회 (4건) */
  getRecent: () => apiClient.get('issues/dashboard/recent'),

  /** I001_IFD_003 - 내가 제기한 이슈 조회 (1건) */
  getRaise: () => apiClient.get('issues/dashboard/raise'),

  /** I001_IFD_004 - 회의 안건 조회 (3건) */
  getMeeting: () => apiClient.get('issues/dashboard/meeting'),

  /** I001_IFD_005 - 내가 참조된 이슈 조회 (5건) */
  getMyIssue: () => apiClient.get('issues/dashboard/myissue'),

  /** I001_IFD_006 - 이슈 캘린더 내용 조회 (날짜 클릭 시 해당 일자 이슈 목록) */
  getCalendar: (date: string) => apiClient.get('issues/dashboard/calendar', { params: { date } }),

  /** I001_IFD_007 - 월별 이슈 개수 조회 [{ date, count }], yearMonth: yyyy-MM */
  getCalendarStats: (yearMonth: string) =>
    apiClient.get('issues/dashboard/calendar/stats', { params: { yearMonth } }),
};
