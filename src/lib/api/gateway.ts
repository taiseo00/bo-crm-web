/**
 * Gateway API - 유저 관련 (main.ksmartpia.kr)
 */

import { gatewayClient } from './index';

export const gatewayApi = {
  /** userId로 단건 조회 (size 대신 사용) */
  getUserByUserId: (userId: string) =>
    gatewayClient.get('sis-api-op/user/list', { params: { userId } }),

  /** 참조자 선택 등 전체 목록 필요 시 (일부 백엔드는 size 미지원) */
  getUserList: (params?: Record<string, unknown>) =>
    gatewayClient.get('sis-api-op/user/list', { params: params ?? {} }),

  /** I006_IFD_004 - 유저 이메일 연동 */
  updateUser: (userSid: number | string, data: Record<string, unknown>) =>
    gatewayClient.put(`sis-api-op/user/${userSid}/update`, data),

  /** I006_IFD_006 - 비밀번호 수정 */
  updatePassword: (userSid: number | string, data: { currentPassword?: string; newPassword?: string }) =>
    gatewayClient.put(`sis-api-op/user/${userSid}/password-update`, data),

  /** I007_IFD_002 - 유저 추가 */
  addUser: (userSid: number | string, data: Record<string, unknown>) =>
    gatewayClient.post(`sis-api-op/user/${userSid}/add`, data),

  /** I007_IFD_003 - 유저 삭제 */
  deleteUser: (userSid: number | string) => gatewayClient.delete(`sis-api-op/user/${userSid}/delete`),

  /** I007_IFD_004 - 유저 수정 */
  patchUser: (userSid: number | string, data: Record<string, unknown>) =>
    gatewayClient.patch(`sis-api-op/user/${userSid}/update`, data),
};
