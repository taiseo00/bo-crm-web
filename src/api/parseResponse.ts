/**
 * API 응답 파싱 유틸
 * Spring Page, { data }, { content }, 직접 배열/객체 등 다양한 형태 지원
 */

/** 배열 추출 - Spring Page, { data }, { content }, { items }, { list } 등 다양한 형태 지원 */
export function parseArray<T = unknown>(raw: unknown): T[] {
  if (!raw || typeof raw !== 'object') return [];
  if (Array.isArray(raw)) return raw as T[];
  const o = raw as Record<string, unknown>;
  const arr =
    Array.isArray(o.content) ? o.content :
    Array.isArray(o.data) ? o.data :
    Array.isArray(o.result) ? o.result :
    Array.isArray(o.items) ? o.items :
    Array.isArray(o.list) ? o.list :
    Array.isArray(o.meetings) ? o.meetings :
    (o.data && typeof o.data === 'object' && Array.isArray((o.data as Record<string, unknown>).content))
      ? ((o.data as Record<string, unknown>).content as unknown[])
      : (o.data && typeof o.data === 'object' && Array.isArray((o.data as Record<string, unknown>).meetings))
        ? ((o.data as Record<string, unknown>).meetings as unknown[])
        : [];
  return arr as T[];
}

/** 단일 객체 추출 (직접 객체, data, result, body) */
export function parseObject<T = unknown>(raw: unknown): T | null {
  if (raw === undefined || raw === null) return null;
  // JSON 문자열인 경우 파싱
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (o.data !== undefined && o.data !== null && typeof o.data === 'object' && !Array.isArray(o.data))
    return o.data as T;
  if (o.result !== undefined && o.result !== null && typeof o.result === 'object' && !Array.isArray(o.result))
    return o.result as T;
  if (o.body !== undefined && o.body !== null && typeof o.body === 'object' && !Array.isArray(o.body))
    return o.body as T;
  return raw as T;
}

/** 배열 또는 객체 (배열이면 첫 요소, 없으면 null) */
export function parseOne<T = unknown>(raw: unknown): T | null {
  const arr = parseArray(raw);
  if (arr.length > 0) return arr[0] as T;
  return parseObject<T>(raw);
}
