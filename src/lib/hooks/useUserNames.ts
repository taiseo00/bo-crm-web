/**
 * userId로 개별 조회 후 userName 매핑
 * 이슈 작성자명, 참조자명 표시용
 */
import { useCallback, useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { gatewayApi, parseArray, parseObject } from '../api/api';

type UserItem = { userSid?: number; userId?: string; userName?: string };

function parseUserFromResponse(data: unknown): UserItem | null {
  if (!data || typeof data !== 'object') return null;
  const arr = parseArray<UserItem>(data);
  const raw = arr[0] ?? parseObject<UserItem>(data) ?? (data as UserItem);
  if (!raw || typeof raw !== 'object') return null;
  const u = raw as UserItem;
  return u.userId != null || u.userSid != null ? u : null;
}

export function useUserNames(userIds: (string | number)[] = []) {
  const uniqueIds = useMemo(() => {
    const set = new Set<string>();
    userIds.forEach((id) => {
      if (id != null && id !== '') set.add(String(id));
    });
    return Array.from(set);
  }, [userIds]);

  const results = useQueries({
    queries: uniqueIds.map((userId) => ({
      queryKey: ['gateway', 'user', userId],
      queryFn: async () => {
        const res = await gatewayApi.getUserByUserId(userId);
        return parseUserFromResponse(res.data);
      },
      staleTime: 5 * 60 * 1000,
      enabled: !!userId,
    })),
  });

  const userMap = useMemo(() => {
    const map = new Map<string, string>();
    results.forEach((r, i) => {
      const u = r.data;
      const id = uniqueIds[i];
      if (u?.userName && id) {
        map.set(String(id), String(u.userName));
        if (u.userId) map.set(String(u.userId), String(u.userName));
        if (u.userSid != null) map.set(String(u.userSid), String(u.userName));
      }
    });
    return map;
  }, [results, uniqueIds]);

  const getUserName = useCallback(
    (id: string | number): string => {
      if (id === '' || id === null || id === undefined) return '';
      return userMap.get(String(id)) ?? String(id);
    },
    [userMap]
  );

  const userList = useMemo(
    () =>
      results
        .map((r, i) => ({ data: r.data, id: uniqueIds[i] }))
        .filter((x) => x.data)
        .map((x) => x.data as UserItem),
    [results, uniqueIds]
  );

  return { getUserName, userMap, userList };
}
