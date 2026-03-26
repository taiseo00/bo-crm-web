// 이슈 상태 타입
export type IssueStatus =
  | 'PENDING' // 이슈 제기
  | 'IN_PROGRESS' // 처리 중
  | 'MEETING' // 회의 예정
  | 'RESOLVED' // 완료됨
  | 'REOPENED' // 재오픈됨
  | 'AS_REQUEST' // AS 요청 (백엔드 21)
  | 'AS_COMPLETE'; // AS 완료 (백엔드 22)

// 이슈 상태 상수
export const IssueStatus = {
  PENDING: 'PENDING' as IssueStatus,
  IN_PROGRESS: 'IN_PROGRESS' as IssueStatus,
  MEETING: 'MEETING' as IssueStatus,
  RESOLVED: 'RESOLVED' as IssueStatus,
  REOPENED: 'REOPENED' as IssueStatus,
  AS_REQUEST: 'AS_REQUEST' as IssueStatus,
  AS_COMPLETE: 'AS_COMPLETE' as IssueStatus,
} as const;

/** 백엔드 statusCode: CREATED(0), PROCESSING(10), SCHEDULED(11), COMPLETED(20), AS_REQUEST(21), AS_COMPLETE(22) */
export const StatusCode = {
  CREATED: 0,
  PROCESSING: 10,
  SCHEDULED: 11,
  COMPLETED: 20,
  AS_REQUEST: 21,
  AS_COMPLETE: 22,
} as const;

/** 백엔드 상태 라벨 */
export const IssueStatusLabels: Record<IssueStatus, string> = {
  [IssueStatus.PENDING]: '이슈 제기',
  [IssueStatus.IN_PROGRESS]: '처리중',
  [IssueStatus.MEETING]: '회의 예정',
  [IssueStatus.RESOLVED]: '완료된 이슈',
  [IssueStatus.REOPENED]: '재오픈됨',
  [IssueStatus.AS_REQUEST]: 'AS 요청',
  [IssueStatus.AS_COMPLETE]: 'AS 완료',
};

/** statusCode → IssueStatus 매핑 (null/undefined/객체 등 비정상 값도 안전 처리) */
export function statusCodeToStatus(code: number | string | null | undefined): IssueStatus {
  if (code == null) return IssueStatus.PENDING;
  const n = typeof code === 'string' ? parseInt(code, 10) : typeof code === 'number' ? code : NaN;
  if (Number.isNaN(n)) return IssueStatus.PENDING;
  const map: Record<number, IssueStatus> = {
    [StatusCode.CREATED]: IssueStatus.PENDING,
    [StatusCode.PROCESSING]: IssueStatus.IN_PROGRESS,
    [StatusCode.SCHEDULED]: IssueStatus.MEETING,
    [StatusCode.COMPLETED]: IssueStatus.RESOLVED,
    [StatusCode.AS_REQUEST]: IssueStatus.AS_REQUEST,
    [StatusCode.AS_COMPLETE]: IssueStatus.AS_COMPLETE,
  };
  return map[n] ?? IssueStatus.PENDING;
}

/** IssueStatus → statusCode (API 요청 시 사용) */
export function statusToStatusCode(status: IssueStatus): number {
  const map: Record<IssueStatus, number> = {
    [IssueStatus.PENDING]: StatusCode.CREATED,
    [IssueStatus.IN_PROGRESS]: StatusCode.PROCESSING,
    [IssueStatus.MEETING]: StatusCode.SCHEDULED,
    [IssueStatus.RESOLVED]: StatusCode.COMPLETED,
    [IssueStatus.REOPENED]: StatusCode.CREATED,
    [IssueStatus.AS_REQUEST]: StatusCode.AS_REQUEST,
    [IssueStatus.AS_COMPLETE]: StatusCode.AS_COMPLETE,
  };
  return map[status] ?? StatusCode.CREATED;
}

/** IssueStatus → 한글 라벨 (백엔드 CREATED/PROCESSING/SCHEDULED/COMPLETED와 동일) */
export function getIssueStatusLabel(status: IssueStatus | string | number | null | undefined): string {
  if (status == null) return IssueStatusLabels[IssueStatus.PENDING];
  if (typeof status === 'string' && (status === 'reopened' || status === 'REOPENED')) return IssueStatusLabels[IssueStatus.REOPENED];
  const normalized = (typeof status === 'number' || (typeof status === 'string' && /^\d+$/.test(status)))
    ? statusCodeToStatus(status)
    : (status as IssueStatus);
  return IssueStatusLabels[normalized] ?? IssueStatusLabels[IssueStatus.PENDING];
}

// 우선순위 타입
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

// 우선순위 상수
export const Priority = {
  LOW: 'LOW' as Priority,
  MEDIUM: 'MEDIUM' as Priority,
  HIGH: 'HIGH' as Priority,
  URGENT: 'URGENT' as Priority
} as const;

// 직급 타입
export type Rank =
  | 'SAWON'      // 사원
  | 'JUIM'       // 주임
  | 'DAERI'      // 대리
  | 'GWAJANG'    // 과장
  | 'CHAJANG'    // 차장
  | 'BUJANG'     // 부장
  | 'SANGMU'     // 상무
  | 'ISA'        // 이사
  | 'SILJANG'    // 실장
  | 'DAEPIO';    // 대표

// 직급 상수
export const Rank = {
  SAWON: 'SAWON' as Rank,
  JUIM: 'JUIM' as Rank,
  DAERI: 'DAERI' as Rank,
  GWAJANG: 'GWAJANG' as Rank,
  CHAJANG: 'CHAJANG' as Rank,
  BUJANG: 'BUJANG' as Rank,
  SANGMU: 'SANGMU' as Rank,
  ISA: 'ISA' as Rank,
  SILJANG: 'SILJANG' as Rank,
  DAEPIO: 'DAEPIO' as Rank
} as const;

// 직급 한글명 매핑
export const RankLabel: Record<Rank, string> = {
  SAWON: '사원',
  JUIM: '주임',
  DAERI: '대리',
  GWAJANG: '과장',
  CHAJANG: '차장',
  BUJANG: '부장',
  SANGMU: '상무',
  ISA: '이사',
  SILJANG: '실장',
  DAEPIO: '대표'
};

// 직급 레벨 (높을수록 높은 직급)
export const RankLevel: Record<Rank, number> = {
  SAWON: 1,
  JUIM: 2,
  DAERI: 3,
  GWAJANG: 4,
  CHAJANG: 5,
  BUJANG: 6,
  SANGMU: 7,
  ISA: 8,
  SILJANG: 9,
  DAEPIO: 10
};

/** 로그인 결과 — 비활성 계정은 대시보드 진입 전 차단 */
export type LoginResult =
  | { ok: true }
  | { ok: false; reason: 'inactive' | 'invalid_credentials' };

// 사용자 권한 타입
export type UserRole = 'super_admin' | 'admin' | 'user' | 'guest';

// 사용자 타입
export interface User {
  id: string;
  username: string;
  name: string;
  email: string;
  department: string;
  role: UserRole;
  rank: Rank;
  roleDisplay?: string; // API role 그대로 표시용 (예: "최고 관리자", "작업자")
  position?: string; // API position 필드 (직급 표시용, sis-api-op/user/list)
  phoneNumber?: string; // API user update용
  userSid?: number; // API용 사용자 PK (gateway user update 등)
  linkedEmail?: string; // 연동된 사내 메일 (mailplug)
  /** bo-cms-op app_user.is_master (DB 기준, SSCM 역할과 별개) */
  isMaster?: boolean;
}

// 이슈 타입
export interface Issue {
  id: string;
  title: string;
  description: string;
  status: IssueStatus;
  priority: Priority;
  reporterId: string;
  reporterName: string;
  assigneeId?: string;
  assigneeName?: string;
  cc?: Array<{          // 참조 인원
    id: string;
    name: string;
  }>;
  readLevel: Rank;       // 열람 권한 (이 직급 이상만 볼 수 있음)
  createdAt: Date;
  updatedAt: Date;
  meetingDate?: Date;      // 주간 회의 예정일
  resolvedDate?: Date;     // 완료일
  internalizedDate?: Date; // 내재화 완료일
  reopened?: boolean;      // 재오픈 여부 (재오픈된 이슈는 true)
  category: string;
  /** 연관된 이슈 - API: { issueSid, title, description }[] | 기존: string[] (ID 목록) */
  relatedIssues?: string[] | Array<{ id: string; title: string; description?: string }>;
  attachments?: Array<{ // 첨부 파일
    id: string;
    name: string;
    size?: number; // 바이트 단위 (선택)
    type?: string; // MIME 타입 (선택)
    url?: string; // 파일 다운로드 URL
  }>;
}

// 회의 안건 타입
export interface MeetingAgenda {
  id: string;
  issueId: string;
  issueTitle: string;
  status: 'pending' | 'discussed' | 'resolved';
  meetingDate: Date;
  notes?: string;
}

// 내재화 검토 타입
export interface Internalization {
  id: string;
  issueId: string;
  issueTitle: string;
  reviewDate: Date;
  reviewerId: string;
  reviewerName: string;
  status: 'pending' | 'approved' | 'rejected';
  reason?: string;
}

// 완료된 이슈 보관 타입 (종료된 이슈 및 회의 안건의 이력 관리)
export interface ClosedTicket {
  id: string;
  issueId: string;
  issueTitle: string;
  issueDescription: string;
  finalStatus: IssueStatus; // 최종 상태 (RESOLVED)
  closedDate: Date; // 종료 일자
  closedReason?: string; // 종료 사유 (완료 방법)
  source: 'issue' | 'meeting'; // 출처: 이슈 목록에서 직접 종료 or 주간 회의 안건에서 종료
  // 원본 이슈 정보
  priority: Priority;
  reporterId: string;
  reporterName: string;
  assigneeId?: string;
  assigneeName?: string;
  cc?: Array<{
    id: string;
    name: string;
  }>;
  category: string;
  createdAt: Date; // 원본 이슈 생성일
  // 회의 안건 관련 정보 (source가 'meeting'인 경우)
  meetingAgendaId?: string;
  meetingDate?: Date;
}

// 로그인 폼 타입
export interface LoginForm {
  username: string;
  password: string;
}

// 이슈 생성 폼 타입
export interface CreateIssueForm {
  title: string;
  description: string;
  priority: Priority;
  category: string;
}

// 의견 타입
export interface Opinion {
  id: string;
  text: string;
  authorId: string;
  authorName: string;
  createdAt: Date;
  attachments?: Array<{
    id: string;
    name: string;
    size: number;
    type: string;
    url?: string;
  }>;
}

// 알림 타입
export type NotificationType = 
  | 'OPINION_ADDED'      // 의견이 추가됨
  | 'STATUS_CHANGED'     // 이슈 상태가 변경됨
  | 'TICKET_CREATED';    // 이슈가 생성됨

// 알림 인터페이스
export interface Notification {
  id: string;
  notificationSid?: number; // 백엔드 DB PK - 읽음 처리 API 호출 시 사용
  type: NotificationType;
  title: string;
  message: string;
  issueId?: string;
  issueSid?: number;
  issueTitle?: string;
  userId: string; // 알림을 받을 사용자 ID
  read: boolean;
  createdAt: Date;
}
