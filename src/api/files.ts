/**
 * 파일 API - FileController
 * GET /api/files/download/{fileSid}, DELETE /api/files/{fileSid}
 */

import { apiClient } from './client';

export const filesApi = {
  /** GET /api/files/download/{fileSid} - 첨부파일 다운로드 */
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

  /** DELETE /api/files/{fileSid} - 첨부파일 삭제 */
  deleteFile: (fileSid: number | string) => apiClient.delete(`files/${fileSid}`),
};
