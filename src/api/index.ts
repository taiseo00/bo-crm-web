/**
 * API 모듈 통합 export
 * 인터페이스 정의서 v1.2 기반
 */

export { apiClient, gatewayClient } from './client';
export { dashboardApi } from './dashboard';
export { issuesApi } from './issues';
export { filesApi, type UploadForInlineResponse } from './files';
export { meetingsApi } from './meetings';
export { completeApi } from './complete';
export { gatewayApi } from './gateway';
export { cmsSyncUser, cmsFetchMe, cmsFetchMeSafe, type CmsUserMeResponse } from './cmsUsers';
export {
  cmsMasterPing,
  cmsMasterListUsers,
  cmsMasterSetUserMaster,
  cmsMasterSetUserActive,
  type AppUserListRow,
} from './cmsMaster';
export type {
  DashboardCounts,
  IssueRecentResponse,
  IssueListResponse,
  IssueDetailResponse,
  ResultResponse,
  PageResponse,
} from './types';
export { parseArray, parseObject, parseOne } from './parseResponse';
