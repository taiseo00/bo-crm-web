/**
 * 이슈 API - 인터페이스 정의서 I002, I003
 */

import { apiClient } from './client';

export const issuesApi = {
  /** I002_IFD_001 - 모든 이슈 조회 */
  getList: () => apiClient.get('issues/list'),

  /** CMS 마스터 전용: 전체 이슈 (GET /api/issues/list/all) */
  getAllList: () => apiClient.get('issues/list/all'),

  /** I002_IFD_002 - 이슈 검색 */
  search: (keyword: string) => apiClient.get('issues/search', { params: { keyword } }),

  /** I003_IFD_001 - 이슈 상세 조회 (responseType: text로 raw 수신 후 파싱 - res.data undefined 회피) */
  getDetail: (issueSid: number | string) =>
    apiClient.get(`issues/${issueSid}`, { responseType: 'text' }).then((res) => {
      const raw = res.data;
      if (typeof raw === 'string' && raw.trim()) {
        try {
          return { ...res, data: JSON.parse(raw) };
        } catch {
          return res;
        }
      }
      return res;
    }),

  /** I003_IFD_002 - 이슈 수정 (multipart/form-data)
   * request: { title?, description?, category?, priority?, relatedIssueIds? }
   * files: 첨부 파일 (선택)
   */
  update: (
    issueSid: number | string,
    data: { title?: string; description?: string; category?: number; priority?: number; relatedIssueIds?: string[]; existingFileIds?: number[] },
    files?: File[]
  ) => {
    const formData = new FormData();
    const requestBlob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    formData.append('request', requestBlob, 'request.json');
    const validFiles = files?.filter((f) => f && f.size > 0) ?? [];
    validFiles.forEach((file) => formData.append('files', file, file.name));
    return apiClient.put(`issues/${issueSid}`, formData);
  },

  /** I003_IFD_003 - 회의 안건 등록 (첨언 선택) */
  setMeeting: (issueSid: number | string, data?: { advice?: string }) =>
    apiClient.patch(`issues/${issueSid}/meeting`, { advice: data?.advice ?? '' }),

  /** I003_IFD_004 - 이슈 삭제 */
  delete: (issueSid: number | string) => apiClient.delete(`issues/delete/${issueSid}`),

  /** I003_IFD_005 - 댓글 등록 POST /api/comments/{id}/add (multipart/form-data) */
  addComment: (issueSid: number | string, content: string, files?: File[]) => {
    const formData = new FormData();
    const requestBlob = new Blob([JSON.stringify({ content })], { type: 'application/json' });
    formData.append('request', requestBlob, 'request.json');
    const validFiles = files?.filter((f) => f && f.size > 0) ?? [];
    validFiles.forEach((file) => formData.append('files', file, file.name));
    return apiClient.post(`comments/${issueSid}/add`, formData);
  },

  /** I003_IFD_006 - 댓글 삭제 (commentSid로 삭제) */
  deleteComment: (commentSid: number | string) => apiClient.delete(`comments/${commentSid}`),

  /** I003_IFD_007 - 프로세스 진행 (이슈제기→처리중→완료) */
  /** statusCode: 0=CREATED, 10=PROCESSING, 11=SCHEDULED, 20=COMPLETED */
  transition: (issueSid: number | string, statusCode: number = 10) =>
    apiClient.patch(`issues/${issueSid}/transition`, { statusCode }),

  /** I003_IFD_008 - 프로세스 되돌리기 (처리중→이슈제기) */
  rollback: (issueSid: number | string) => apiClient.patch(`issues/${issueSid}/rollback`),

  /** I003_IFD_009 - 완료 처리 (처리중→완료) PATCH /api/issues/{id}/complete */
  complete: (issueSid: number | string, data?: { reason?: string }) =>
    apiClient.patch(`issues/${issueSid}/complete`, data ?? {}),

  /** AS 요청(21) → AS 완료(22) PATCH /api/issues/{id}/as-complete */
  completeAs: (issueSid: number | string) =>
    apiClient.patch(`issues/${issueSid}/as-complete`),

  /** I003_IFD_010 - 이슈 등록 (multipart/form-data)
   * request: { title, content, category, priority, referenceIds?, relatedIssueIds? }
   * files: 첨부 파일 (선택, 파일당 최대 10MB)
   * 응답: { sid, message }
   */
  register: (
    data: {
      title: string;
      content: string;
      category: number;
      priority: number;
      /** 생략 시 0(이슈 제기). AS 페이지 등에서 21(AS 요청) */
      statusCode?: number;
      referenceIds?: string[];
      relatedIssueIds?: string[];
    },
    files?: File[]
  ) => {
    const formData = new FormData();
    const requestBlob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    formData.append('request', requestBlob, 'request.json');
    const validFiles = files?.filter((f) => f && f.size > 0) ?? [];
    validFiles.forEach((file) => formData.append('files', file, file.name));
    return apiClient.post('issues/register', formData);
  },

  /** 비로그인 이슈 등록 (JWT 불필요) */
  registerGuest: (
    data: {
      title: string;
      content: string;
      category: number;
      priority: number;
      reporterName: string;
      reporterPhone?: string;
      reporterEmail?: string;
      statusCode?: number;
      referenceIds?: string[];
    },
    files?: File[]
  ) => {
    const formData = new FormData();
    const requestBlob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    formData.append('request', requestBlob, 'request.json');
    const validFiles = files?.filter((f) => f && f.size > 0) ?? [];
    validFiles.forEach((file) => formData.append('files', file, file.name));
    return apiClient.post('issues/register/guest', formData);
  },

  /** I003_IFD_013 - 카테고리 조회 */
  getCategories: () => apiClient.get('issues/categories'),
};
