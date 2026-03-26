/**
 * bo-cms-op CMS 사용자 동기화·프로필 (JWT + app_user)
 */
import axios from 'axios';
import { apiClient } from './client';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '/api/').replace(/\/?$/, '/');

export interface CmsUserMeResponse {
  userSid: number;
  loginId: string;
  name: string;
  email: string;
  master: boolean;
  active: boolean;
  deletedAt?: string | null;
}

export async function cmsSyncUser(payload: {
  userSid?: number;
  loginId?: string;
  name?: string;
  email?: string;
  active?: boolean;
}): Promise<CmsUserMeResponse> {
  const { data } = await apiClient.post<CmsUserMeResponse>('users/sync', payload);
  return data;
}

export async function cmsFetchMe(): Promise<CmsUserMeResponse> {
  const { data } = await apiClient.get<CmsUserMeResponse>('users/me');
  return data;
}

/**
 * 401 시 전역 로그아웃을 하지 않고 응답만 구분 (마스터 전용 페이지 가드용).
 */
export async function cmsFetchMeSafe(): Promise<CmsUserMeResponse> {
  const token = localStorage.getItem('token');
  const res = await axios.get<CmsUserMeResponse>(`${API_BASE}users/me`, {
    headers: {
      Authorization: token ? `Bearer ${token}` : '',
      'Content-Type': 'application/json',
    },
    validateStatus: () => true,
  });
  if (res.status === 200 && res.data) {
    return res.data;
  }
  const err = new Error(`GET /users/me failed: ${res.status}`) as Error & { status?: number };
  err.status = res.status;
  throw err;
}
