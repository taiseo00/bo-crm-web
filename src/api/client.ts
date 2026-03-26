/**
 * API 클라이언트
 * - Bearer 토큰 자동 첨부
 * - FormData 전송 시 Content-Type 자동 처리
 * - 401 시 로그인 페이지로 리다이렉트
 */

import axios from 'axios';
import { toast } from 'react-toastify';

// baseURL 끝에 / 보장 → baseURL + 'files/upload' = /api/files/upload (슬래시 누락 방지)
const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '/api/').replace(/\/?$/, '/');
const GATEWAY_BASE = (import.meta.env.VITE_GATEWAY_BASE_URL ?? '/gateway/').replace(/\/?$/, '/');
const SSCM_BASE = (import.meta.env.VITE_SSCM_BASE_URL ?? '/bo-sscm-service/').replace(/\/?$/, '/');

function createClient(baseURL: string) {
  const client = axios.create({
    baseURL,
    headers: { 'Content-Type': 'application/json' },
  });

  client.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    // FormData 전송 시 Content-Type 제거 → 브라우저가 multipart/form-data; boundary=... 자동 설정
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      config.headers['Content-Type'] = undefined as unknown as string;
    }
    if (import.meta.env.DEV) {
      const bodyLog = config.data != null
        ? (typeof config.data === 'object' && 'userPassword' in config.data
          ? { ...config.data, userPassword: '[REDACTED]' }
          : config.data)
        : undefined;
      console.log('[HTTP 요청]', config.method?.toUpperCase(), (config.baseURL ?? '') + (config.url ?? ''), config.params ?? '', bodyLog ?? '');
    }
    return config;
  });

  client.interceptors.response.use(
    (res) => {
      if (import.meta.env.DEV) {
        console.log('[HTTP 응답]', res.status, res.config.url ?? '', res.data === undefined ? '(data undefined)' : res.data);
      }
      return res;
    },
    (err) => {
      const status = err.response?.status;
      if (status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/cms/login';
        return Promise.reject(err);
      }
      if (status === 403) {
        const data = err.response?.data as { message?: string } | undefined;
        const url = String(err.config?.url ?? '');
        // 로그인 직후 users/sync 비활성(403)은 AppContext·LoginPage에서 메시지 통일
        if (!url.includes('users/sync')) {
          toast.error(data?.message ?? '권한이 없습니다.');
        }
      }
      return Promise.reject(err);
    }
  );

  return client;
}

export const apiClient = createClient(API_BASE);
export const gatewayClient = createClient(GATEWAY_BASE);
export const sscmClient = createClient(SSCM_BASE);
