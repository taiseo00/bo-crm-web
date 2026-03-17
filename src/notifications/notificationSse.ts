/**
 * SSE 알림 구독
 * 로그인 후 http://192.168.20.51:8080/api/notification/subscribe 구독
 * fetch + ReadableStream 사용 (Authorization 헤더 지원)
 * 연결 종료/오류 시 지수 백오프(최대 30초)로 자동 재연결
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/$/, '');
const SSE_URL = `${API_BASE}/notification/subscribe`;

const RECONNECT_BASE_DELAY_MS = 2_000;  // 초기 재연결 대기 시간
const RECONNECT_MAX_DELAY_MS  = 30_000; // 최대 재연결 대기 시간

export type NotificationSseCallback = (data: unknown) => void;

let abortController: AbortController | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

function clearReconnectTimer() {
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

async function connectSse(
  token: string,
  onMessage: NotificationSseCallback,
  attempt: number,
  isAborted: () => boolean,
): Promise<void> {
  if (isAborted()) return;

  try {
    const res = await fetch(SSE_URL, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'text/event-stream',
      },
      signal: abortController!.signal,
    });

    if (!res.ok) {
      const text = await res.text();
      console.error('[SSE] 구독 실패:', res.status, res.statusText, SSE_URL);
      console.error('[SSE] 응답:', text?.slice(0, 200));
      scheduleReconnect(token, onMessage, attempt, isAborted);
      return;
    }

    if (import.meta.env.DEV) {
      console.log('[SSE] 연결됨 (시도 횟수:', attempt + 1, ')');
    }

    const reader = res.body?.getReader();
    if (!reader) {
      scheduleReconnect(token, onMessage, attempt, isAborted);
      return;
    }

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

    // 스트림 정상 종료(서버 타임아웃 등) → 재연결
    if (!isAborted()) {
      if (import.meta.env.DEV) console.log('[SSE] 스트림 종료, 재연결 예정');
      scheduleReconnect(token, onMessage, 0, isAborted);
    }
  } catch (err: unknown) {
    if ((err as { name?: string }).name === 'AbortError') return;
    console.error('[SSE] 에러:', err);
    scheduleReconnect(token, onMessage, attempt, isAborted);
  }
}

function scheduleReconnect(
  token: string,
  onMessage: NotificationSseCallback,
  attempt: number,
  isAborted: () => boolean,
): void {
  if (isAborted()) return;

  // 지수 백오프: 2s → 4s → 8s → ... → 최대 30s
  const delay = Math.min(RECONNECT_BASE_DELAY_MS * 2 ** attempt, RECONNECT_MAX_DELAY_MS);
  if (import.meta.env.DEV) console.log(`[SSE] ${delay / 1000}초 후 재연결 시도 (attempt ${attempt + 1})`);

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectSse(token, onMessage, attempt + 1, isAborted);
  }, delay);
}

export function subscribeNotificationSse(token: string, onMessage: NotificationSseCallback): () => void {
  // 기존 연결 및 재연결 타이머 정리
  abortController?.abort();
  clearReconnectTimer();

  const cleanToken = token?.trim();
  if (!cleanToken) return () => {};

  abortController = new AbortController();
  let aborted = false;
  const isAborted = () => aborted;

  connectSse(cleanToken, onMessage, 0, isAborted);

  return () => {
    aborted = true;
    clearReconnectTimer();
    abortController?.abort();
    abortController = null;
  };
}

export function closeNotificationSse(): void {
  clearReconnectTimer();
  abortController?.abort();
  abortController = null;
}
