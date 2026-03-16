/**
 * Gateway API - 유저 관련 (main.ksmartpia.kr)
 */

import { gatewayClient, sscmClient } from './client';

export const gatewayApi = {
  /** userId로 단건 조회 (size 대신 사용) */
  getUserByUserId: (userId: string) =>
    gatewayClient.get('sis-api-op/user/list', { params: { userId } }),

  /** 참조자 선택 등 전체 목록 필요 시 (일부 백엔드는 size 미지원) */
  getUserList: (params?: Record<string, unknown>) =>
    gatewayClient.get('sis-api-op/user/list', { params: params ?? {} }),

  /** I006_IFD_004 - 유저 이메일 변경 (게이트웨이 미등록 → sscmClient 직접 호출) */
  updateUser: (userSid: number | string, data: Record<string, unknown>) =>
    sscmClient.put(`user/${userSid}/update`, data),

  /** I006_IFD_006 - 비밀번호 수정 (게이트웨이 미등록 → sscmClient 직접 호출) */
  updatePassword: (userSid: number | string, data: { userPassword: string }) =>
    sscmClient.put(`user/${userSid}/password-update`, data),

  /** I007_IFD_002 - 유저 추가 */
  addUser: (userSid: number | string, data: Record<string, unknown>) =>
    gatewayClient.post(`bo-sscm-service/user/${userSid}/add`, data),

  /** I007_IFD_003 - 유저 삭제 */
  deleteUser: (userSid: number | string) => gatewayClient.delete(`bo-sscm-service/user/${userSid}/delete`),

  /** I007_IFD_004 - 유저 수정 */
  patchUser: (userSid: number | string, data: Record<string, unknown>) =>
    gatewayClient.patch(`bo-sscm-service/user/${userSid}/update`, data),
};
