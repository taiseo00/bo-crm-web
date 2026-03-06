import { differenceInDays } from 'date-fns'

export function isOverdue(createdAt: Date, days: number = 14): boolean {
  return differenceInDays(new Date(), createdAt) >= days
}

// 이슈 생성 후 경과 일수 계산
export function getDaysSinceCreation(createdAt: Date): number {
  return Math.floor((new Date().getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24))
}