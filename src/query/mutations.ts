import { useMutation, useQueryClient } from '@tanstack/react-query'

// API 호출 시뮬레이션 - 실제로는 axios나 fetch 사용
const apiCall = async (url: string, options?: RequestInit) => {
  // 실제 구현에서는 여기에 HTTP 요청 로직 추가
  console.log('API Call:', url, options)
  return Promise.resolve({ success: true })
}

// 이슈 담당자/참조자 배정 mutation
export const useAssignTicket = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      ticketId,
      assigneeId,
      assigneeName,
      cc
    }: {
      ticketId: string;
      assigneeId?: string;
      assigneeName?: string;
      cc?: Array<{ id: string; name: string }>
    }) => {
      const response = await apiCall(`/api/tickets/${ticketId}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assigneeId, assigneeName, cc })
      })

      return response
    },
    onSuccess: (_, { ticketId }) => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] })
      queryClient.invalidateQueries({ queryKey: ['ticket', ticketId] })
    },
    onError: (error) => {
      console.error('Assignment failed:', error)
    },
  })
}
