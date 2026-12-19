import type {
  CursorPage,
  EffectivePermission,
  MeResponse,
  NotificationItem,
  NotificationType,
  PublicUser,
  SendOtpResult,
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
  updateMe: (input: UpdateProfileInput) =>
    api.patch<{ user: PublicUser }>("/me", input),
  attachAvatar: (mediaId: number) =>
    api.put<{ user: PublicUser }>("/me/avatar", { mediaId }),
  deleteAvatar: () => api.delete<{ user: PublicUser }>("/me/avatar"),
  getPermissions: () =>
    api.get<{ permissions: EffectivePermission[] }>("/me/permissions"),
  listSessions: () => api.get<{ sessions: SessionInfo[] }>("/me/sessions"),
  revokeSession: (sessionId: number) =>
    api.delete<unknown>(`/me/sessions/${sessionId}`),
  requestContactChange: (input: ContactChangeRequestInput) =>
    api.post<SendOtpResult>("/me/contact/change/request-otp", input),
  confirmContactChange: (input: ContactChangeConfirmInput) =>
    api.post<{ user: PublicUser }>("/me/contact/change/confirm", input),
  requestContactVerify: (input: ContactVerifyRequestInput) =>
    api.post<SendOtpResult>("/me/contact/verify/request-otp", input),
  confirmContactVerify: (input: ContactVerifyConfirmInput) =>
    api.post<{ user: PublicUser }>("/me/contact/verify/confirm", input),
  deleteMe: (currentPassword: string) =>
    api.delete<unknown>("/me", { data: { currentPassword } }),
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
    unregisterDevice: (token: string) =>
      api.delete<null>(`/me/device-tokens/${encodeURIComponent(token)}`),
  };
};

export const fetchMyPermissions = async (
  api: ApiClient,
): Promise<EffectivePermission[]> => {
  const response = await api.get<{ permissions: EffectivePermission[] }>(
    "/me/permissions",
  );

  return response.permissions;
};

export type MeApi = ReturnType<typeof createMeApi>;
export type NotificationApi = ReturnType<typeof createNotificationApi>;
