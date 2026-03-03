import axios from 'axios';
import type { User } from '../types';

// CORS 회피: /gateway → proxy-server → 백엔드
const LOGIN_URL = import.meta.env.VITE_LOGIN_URL ?? '/gateway/sis-api-op/user/login';

/** 실제 백엔드 응답 형식 */
export interface LoginResponse {
  grantType?: string;
  accessToken: string;
  refreshToken?: string;
  userName: string;
}

/**
 * 로그인 API
 * 엔드포인트: http://main.ksmartpia.kr:3001/gateway/sis-api-op/user/login
 * 요청: { id, password }
 * 응답: { accessToken, refreshToken, userName }
 */
export const loginApi = async (username: string, password: string): Promise<LoginResponse> => {
  try {
    const body = { id: username, password };
    console.log('[HTTP 요청]', { method: 'POST', url: LOGIN_URL, data: body });
    const { data } = await axios.post<LoginResponse>(LOGIN_URL, body, {
      headers: { 'Content-Type': 'application/json' },
    });
    return data;
  } catch (err: unknown) {
    const axiosErr = err as { response?: { status: number; data?: unknown; headers?: unknown } };
    console.error('[로그인 API 에러]', {
      status: axiosErr.response?.status,
      data: axiosErr.response?.data,
      headers: axiosErr.response?.headers,
    });
    throw err;
  }
};
