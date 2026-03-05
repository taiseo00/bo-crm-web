/**
 * SSE 알림 구독
 * 로그인 후 http://192.168.20.51:8080/api/notification/subscribe 구독
 * fetch + ReadableStream 사용 (Authorization 헤더 지원)
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/$/, '');
const SSE_URL = `${API_BASE}/notification/subscribe`;

export type NotificationSseCallback = (data: unknown) => void;

let abortController: AbortController | null = null;

export function subscribeNotificationSse(token: string, onMessage: NotificationSseCallback): () => void {
  if (abortController) {
    abortController.abort();
  }

  const cleanToken = token?.trim();
  if (!cleanToken) return () => {};

  abortController = new AbortController();
  const url = SSE_URL;

  fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${cleanToken}`,
      Accept: 'text/event-stream',
    },
    signal: abortController.signal,
  })
    .then(async (res) => {
      if (!res.ok) {
        const text = await res.text();
        console.error('[SSE] 구독 실패:', res.status, res.statusText, url);
        console.error('[SSE] 응답:', text?.slice(0, 200));
        return;
      }
      if (import.meta.env.DEV) {
        console.log('[SSE] 연결됨:', url);
      }
      const reader = res.body?.getReader();
      if (!reader) return;

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        let data = '';
        for (const line of lines) {
          if (line.startsWith('data:')) {
            data += (data ? '\n' : '') + line.slice(5).trim();
          } else if (line === '' && data) {
            try {
              onMessage(JSON.parse(data));
            } catch {
              onMessage(data);
            }
            data = '';
          }
        }
      }
    })
    .catch((err) => {
      if (err.name !== 'AbortError') {
        console.error('[SSE] 에러:', err);
      }
    });

  return () => {
    abortController?.abort();
    abortController = null;
  };
}

export function closeNotificationSse(): void {
  abortController?.abort();
  abortController = null;
}
