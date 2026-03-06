import { differenceInDays } from 'date-fns'
import type { TicketStatusType } from '../constants/ticket'

export function isOverdue(createdAt: Date, days: number = 14): boolean {
  return differenceInDays(new Date(), createdAt) >= days
}

export function isCompleted(status: TicketStatusType): boolean {
  return status === 'COMPLETED' || status === 'RESOLVED'
}

// 이슈 생성 후 경과 일수 계산
export function getDaysSinceCreation(createdAt: Date): number {
  return Math.floor((new Date().getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24))
}

// 주기적으로 이슈 상태를 확인하고 자동 전환하는 함수
export function checkAndAutoTransitionTickets(tickets: any[], updateStatus: (id: string, status: any) => void) {
  tickets.forEach(ticket => {
    // PROCESSING 상태이고 14일이 경과한 이슈를 회의 예정(SCHEDULED)으로 전환
    if ((ticket.status === 'PROCESSING' || ticket.status === 'IN_PROGRESS') && isOverdue(new Date(ticket.createdAt))) {
      console.log(`Auto-transitioning ticket ${ticket.id} to SCHEDULED`)
      updateStatus(ticket.id, 'SCHEDULED')
    }
  })
}

// 상태 전이 유효성 검증
export function validateStatusTransition(
  fromStatus: TicketStatusType,
  toStatus: TicketStatusType,
  comment?: string
): { valid: boolean; message?: string } {
  // 새로운 상태 전이 규칙 (백엔드 CREATED/PROCESSING/SCHEDULED/COMPLETED):
  // CREATED -> PROCESSING: 담당자 배정 시 자동 전환
  // PROCESSING -> SCHEDULED: 14일 경과 시 자동 전환
  // SCHEDULED -> COMPLETED: 회의에서 완료 시

  // 유효하지 않은 전이 차단
  const validTransitions: Record<TicketStatusType, TicketStatusType[]> = {
    CREATED: ['PROCESSING'],
    PROCESSING: ['SCHEDULED'],
    SCHEDULED: ['COMPLETED'],
    COMPLETED: [] // 완료 상태에서는 더 이상 변경 불가
  }

  if (!validTransitions[fromStatus]?.includes(toStatus)) {
    return {
      valid: false,
      message: '유효하지 않은 상태 전이입니다.'
    }
  }

  // 회의에서 완료할 때는 코멘트 필수
  if (fromStatus === 'SCHEDULED' && toStatus === 'COMPLETED') {
    if (!comment || comment.trim().length === 0) {
      return {
        valid: false,
        message: '회의에서 완료할 때는 완료 사유를 입력해야 합니다.'
      }
    }
  }

  return { valid: true }
}