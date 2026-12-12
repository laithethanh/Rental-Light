import type {
  CursorPage,
  FavoriteRoom,
  MeResponse,
  NotificationItem,
  NotificationType,
  PublicUser,
  SessionInfo,
} from "@repo/types";
import type { ApiClient } from "./client";

export interface UpdateProfileInput {
  fullName: string;
}

export interface ContactChangeRequestInput {
  channel: "sms" | "email";
  target: string;
  currentPassword: string;
}

export interface ContactChangeConfirmInput {
  channel: "sms" | "email";
  target: string;
  otpCode: string;
}

export interface ContactVerifyRequestInput {
  channel: "sms" | "email";
  target?: string;
  currentPassword?: string;
}

export interface ContactVerifyConfirmInput {
  channel: "sms" | "email";
  target?: string;
  otpCode: string;
}

export interface NotificationListQuery {
  cursor?: string;
  limit?: number;
  isRead?: boolean;
  type?: NotificationType;
}

export const createMeApi = (api: ApiClient) => ({
  getMe: () => api.get<MeResponse>("/me"),
  updateMe: (input: UpdateProfileInput) => api.patch<PublicUser>("/me", input),
  attachAvatar: (mediaId: number) => api.put<PublicUser>("/me/avatar", { mediaId }),
  deleteAvatar: () => api.delete<PublicUser>("/me/avatar"),
  getPermissions: () => api.get<unknown>("/me/permissions"),
  listSessions: () => api.get<{ sessions: SessionInfo[] }>("/me/sessions"),
  revokeSession: (sessionId: number) =>
    api.delete<unknown>(`/me/sessions/${sessionId}`),
  requestContactChange: (input: ContactChangeRequestInput) =>
    api.post<unknown>("/me/contact/change/request-otp", input),
  confirmContactChange: (input: ContactChangeConfirmInput) =>
    api.post<PublicUser>("/me/contact/change/confirm", input),
  requestContactVerify: (input: ContactVerifyRequestInput) =>
    api.post<unknown>("/me/contact/verify/request-otp", input),
  confirmContactVerify: (input: ContactVerifyConfirmInput) =>
    api.post<PublicUser>("/me/contact/verify/confirm", input),
  deleteMe: (currentPassword: string) =>
    api.delete<unknown>("/me", { data: { currentPassword } }),
});

export const createFavoriteApi = (api: ApiClient) => ({
  list: () => api.get<{ rooms: FavoriteRoom[] }>("/me/favorites"),
  add: (roomId: number) =>
    api.post<{ roomId: number; favorited: true }>(`/me/favorites/${roomId}`),
  remove: (roomId: number) => api.delete<void>(`/me/favorites/${roomId}`),
});

export const createNotificationApi = (api: ApiClient) => {
  const toParams = (query: NotificationListQuery) => ({
    ...query,
    ...(query.isRead === undefined ? {} : { isRead: String(query.isRead) }),
  });

  return {
    list: (query: NotificationListQuery = {}) =>
      api.get<CursorPage<NotificationItem>>("/me/notifications", {
        params: toParams(query),
      }),
    unreadCount: () =>
      api.get<{ unreadCount: number }>("/me/notifications/unread-count"),
    markRead: (notificationId: number) =>
      api.post<NotificationItem>(`/me/notifications/${notificationId}/read`),
    markAllRead: () =>
      api.post<{ updated: number }>("/me/notifications/read-all"),
    registerDevice: (token: string, platform: string) =>
      api.post<unknown>("/me/device-tokens", { token, platform }),
  };
};

export type MeApi = ReturnType<typeof createMeApi>;
export type FavoriteApi = ReturnType<typeof createFavoriteApi>;
export type NotificationApi = ReturnType<typeof createNotificationApi>;
