import axios from 'axios';
import type { User } from '../types';

// CORS 회피: /gateway 프록시 사용 (vite.config.ts)
const LOGIN_URL = import.meta.env.VITE_LOGIN_URL ?? '/gateway/sis-api-op/user/login';

export interface LoginResponse {
  user: User;
  token?: string;
  accessToken?: string;
}

/**
 * 로그인 API
 * 엔드포인트: http://main.ksmartpia.kr:3001/gateway/sis-api-op/user/login
 * 요청: { id, password }
 */
export const loginApi = async (username: string, password: string): Promise<LoginResponse> => {
  try {
    const { data } = await axios.post<LoginResponse>(LOGIN_URL, { id: username, password }, {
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
