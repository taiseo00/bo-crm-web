/**
 * 이슈 상태 변경 시 대시보드 및 관련 데이터 즉시 갱신
 * - invalidateQueries: 비활성 쿼리도 stale 처리 (다른 페이지에서 돌아올 때 갱신)
 * - refetchQueries: 현재 화면에 보이는 쿼리 즉시 재요청 (staleTime 무시)
 */
import type { QueryClient } from '@tanstack/react-query';

/** 상태 변경 시 대시보드 및 관련 데이터 모두 즉시 갱신 */
export function invalidateOnStatusChange(queryClient: QueryClient, issueId?: string) {
  const keys = [['dashboard'], ['meetings', 'list'], ['issues', 'list'], ['complete', 'list']] as const;
  keys.forEach((key) => queryClient.invalidateQueries({ queryKey: key }));
  if (issueId) {
    queryClient.invalidateQueries({ queryKey: ['issue', 'detail', issueId] });
  }
  return Promise.all(keys.map((key) => queryClient.refetchQueries({ queryKey: key })));
}
