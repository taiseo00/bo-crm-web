import { apiClient } from './client';

export const notificationApi = {
  markAsRead: (notificationSid: number) =>
    apiClient.patch(`notification/${notificationSid}/read`),

  markAllAsRead: () =>
    apiClient.patch('notification/read-all'),
};
