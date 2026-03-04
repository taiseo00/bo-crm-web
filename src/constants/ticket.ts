/** 백엔드 상태와 매핑: CREATED(0), PROCESSING(10), SCHEDULED(11), COMPLETED(20) */
export const TicketStatus = {
  CREATED: 'CREATED',           // 0 - 이슈 제기
  PROCESSING: 'PROCESSING',     // 10 - 처리중
  SCHEDULED: 'SCHEDULED',       // 11 - 회의 예정
  COMPLETED: 'COMPLETED',       // 20 - 완료된 이슈
  // 하위 호환용 별칭
  ISSUE_RAISED: 'CREATED' as const,
  IN_PROGRESS: 'PROCESSING' as const,
  MEETING_SCHEDULED: 'SCHEDULED' as const,
  RESOLVED: 'COMPLETED' as const,
} as const

export type TicketStatusType = typeof TicketStatus[keyof typeof TicketStatus]

export type TicketStatusCategory = 'PROGRESS' | 'PENDING' | 'CLOSED';

export const TICKET_STATUS_CATEGORIES: Record<TicketStatusCategory, TicketStatusType[]> = {
  PROGRESS: [TicketStatus.CREATED as TicketStatusType, TicketStatus.PROCESSING as TicketStatusType],
  PENDING: [TicketStatus.SCHEDULED as TicketStatusType],
  CLOSED: [TicketStatus.COMPLETED as TicketStatusType],
};

export function getStatusCategory(status: TicketStatusType): TicketStatusCategory {
  for (const [category, statuses] of Object.entries(TICKET_STATUS_CATEGORIES)) {
    if (statuses.includes(status)) {
      return category as TicketStatusCategory;
    }
  }
  throw new Error(`Unknown status: ${status}`);
}

export function isTerminalState(status: TicketStatusType | string): boolean {
  // TicketStatus.COMPLETED 또는 IssueStatus.RESOLVED
  return status === TicketStatus.COMPLETED || status === 'RESOLVED' || TICKET_STATUS_CATEGORIES.CLOSED.includes(status as TicketStatusType);
}

// 한국어 라벨 (백엔드와 동일)
export const TICKET_STATUS_LABELS: Record<TicketStatusType, string> = {
  [TicketStatus.CREATED]: '이슈 제기',
  [TicketStatus.PROCESSING]: '처리중',
  [TicketStatus.SCHEDULED]: '회의 예정',
  [TicketStatus.COMPLETED]: '완료된 이슈',
};

// 상태 변경 시 코멘트가 필요한 경우 (회의에서 완료할 때)
export const REQUIRES_COMMENT_ON_CLOSE: TicketStatusType[] = [
  TicketStatus.SCHEDULED as TicketStatusType,
];