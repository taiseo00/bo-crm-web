/**
 * 파일 API - FileController
 * @see com.ksmartpia.bocmsop.controller.FileController
 *
 * - POST /api/files/upload - 인라인 이미지 단독 업로드 (본문 삽입용)
 * - GET /api/files/view/{fileSid} - 본문 이미지 렌더링 (<img src> 사용)
 * - GET /api/files/download/{fileSid} - 첨부파일 다운로드
 * - DELETE /api/files/{fileSid} - 첨부파일 삭제
 */

import { apiClient } from './client';

export interface UploadForInlineResponse {
  fileSid: number;
  originName: string;
  /** 본문 이미지 삽입용 URL (baseUrl + /api/files/view/{fileSid}) */
  fileUrl: string;
}

export const filesApi = {
  /**
   * POST /api/files/upload - 인라인 이미지 단독 업로드
   * @RequestPart("file") MultipartFile
   * @returns fileUrl: baseUrl + /api/files/view/{fileSid} (본문 <img src>에 사용)
   */
  uploadForInline: async (file: File): Promise<UploadForInlineResponse> => {
    const formData = new FormData();
    formData.append('file', file, file.name);
    const res = await apiClient.post<UploadForInlineResponse>('files/upload', formData, {
      headers: { 'Content-Type': undefined as unknown as string },
    });
    const data = res.data as UploadForInlineResponse | undefined;
    return {
      fileSid: data?.fileSid ?? 0,
      originName: data?.originName ?? file.name,
      fileUrl: data?.fileUrl ?? '',
    };
  },

  /**
   * GET /api/files/view/{fileSid} - 본문 이미지 렌더링
   * 업로드 응답의 fileUrl을 그대로 <img src>에 사용하면 됨
   */
  getViewUrl: (fileSid: number | string): string => {
    const base = apiClient.defaults.baseURL ?? '/api/';
    const basePath = base.endsWith('/') ? base.slice(0, -1) : base.replace(/\/?$/, '');
    return `${basePath}/files/view/${fileSid}`;
  },

  /**
   * GET /api/files/download/{fileSid} - 첨부파일 다운로드
   * Content-Disposition: attachment
   */
  downloadFile: async (fileSid: number | string, filename: string): Promise<void> => {
    const res = await apiClient.get(`files/download/${fileSid}`, { responseType: 'blob' });
    const blob = res.data as Blob;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },

  /**
   * DELETE /api/files/{fileSid} - 첨부파일 삭제
   */
  deleteFile: (fileSid: number | string) => apiClient.delete(`files/${fileSid}`),
};
