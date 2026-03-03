/**
 * 인터페이스 정의서 기반 응답 타입
 */

export interface DashboardCounts {
  inProgressCount: number;
  myCount: number;
  totalCount: number;
  completedCount: number;
  meetingCount: number;
}

export interface IssueRecentResponse {
  issueSid: number;
  userId: string;
  title: string;
  statusCode: string;
  createdAt: string;
}

/** 내가 참조된 이슈 응답 (GET /api/issues/dashboard/myissue) */
export interface MyIssueResponse {
  issueSid: number;
  title: string;
  createdAt: string;
  statusCode: number;
}

/** 캘린더 월별 통계 (GET /api/issues/dashboard/calendar/stats) */
export interface CalendarStatsItem {
  date: string;
  count: number;
}

/** 캘린더 일자별 이슈 목록 (GET /api/issues/dashboard/calendar?date=yyyy-MM-dd) */
export interface CalendarIssueItem {
  issueSid: number;
  title: string;
  createdAt: string;
  description: string;
  statusCode: number;
}

/** 내가 제기한 이슈 응답 (GET /api/issues/dashboard/raise, 1건) */
export interface RaiseResponse {
  issueSid: number;
  title: string;
  statusCode: number;
  createdAt: string;
}

export interface IssueListResponse {
  issueSid: number;
  title: string;
  shortDescription: string;
  statusCode: string;
  priority: number;
  userId: string;
  referenceIds: string[];
  createdAt: string;
  reopen: boolean;
}

export interface IssueDetailResponse {
  issueSid: number;
  title: string;
  description: string;
  statusCode: string;
  category: number;
  priority: number;
  userId: string;
  referenceIds: string[];
  createdAt: string;
  updatedAt: string;
  comments: unknown[];
}

export interface ResultResponse {
  issueSid?: number;
  comment?: number;
  message: string;
}

export interface PageResponse<T> {
  content: T[];
  pageable: unknown;
  totalPages: number;
  totalElements: number;
  size: number;
  number: number;
}
