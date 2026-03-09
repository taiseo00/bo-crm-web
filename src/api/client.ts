/**
 * 인터페이스 정의서 v1.2 기반 API 클라이언트
 * 모든 API에 Bearer 토큰 자동 첨부
 */

import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/';
const GATEWAY_BASE = import.meta.env.VITE_GATEWAY_BASE_URL ?? '/gateway/';

const createClient = (baseURL: string) => {
  const client = axios.create({
    baseURL,
    headers: { 'Content-Type': 'application/json' },
  });

  client.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    // FormData 전송 시 Content-Type 제거 → 브라우저가 boundary 포함 multipart로 설정
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    // HTTP 요청 내용 로깅
    console.log('[HTTP 요청]', {
      method: config.method?.toUpperCase(),
      baseURL: config.baseURL,
      url: config.url,
      params: config.params,
      data: config.data,
    });
    return config;
  });

  client.interceptors.response.use(
    (res) => {
      if (res.data === undefined && import.meta.env.DEV) {
        console.warn('[API 응답] data가 undefined:', { url: res.config?.url, status: res.status, headers: res.headers });
      }
      return res;
    },
    (err) => {
      if (err.response?.status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/cms/login';
      }
      return Promise.reject(err);
    }
  );

  return client;
};

/** /api → 192.168.20.51:8080 (이슈, 대시보드, 알림 등) */
export const apiClient = createClient(API_BASE);

/** /gateway → main.ksmartpia.kr (로그인, 유저 목록 등) */
export const gatewayClient = createClient(GATEWAY_BASE);
