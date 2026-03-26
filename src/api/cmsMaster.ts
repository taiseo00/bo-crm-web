import { apiClient } from './client';

export async function cmsMasterPing(): Promise<{ status: string }> {
  const { data } = await apiClient.get<{ status: string }>('master/ping');
  return data;
}

export interface AppUserListRow {
  userSid: number;
  loginId: string;
  name: string;
  email: string;
  master: boolean;
  active: boolean;
  firstSeenAt: string | null;
  lastLoginAt: string | null;
  deletedAt: string | null;
}

export async function cmsMasterListUsers(): Promise<AppUserListRow[]> {
  const { data } = await apiClient.get<AppUserListRow[]>('master/users');
  return data;
}

export async function cmsMasterSetUserMaster(userSid: number, master: boolean): Promise<void> {
  await apiClient.patch(`master/users/${userSid}/master`, { master });
}

export async function cmsMasterSetUserActive(userSid: number, active: boolean): Promise<void> {
  await apiClient.patch(`master/users/${userSid}/active`, { active });
}
