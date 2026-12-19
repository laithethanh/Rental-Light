"use client";

import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type {
  ContactChangeConfirmInput,
  ContactChangeRequestInput,
  ContactVerifyConfirmInput,
  ContactVerifyRequestInput,
  UpdateProfileInput,
} from "@repo/api-client";
import { logoutAll } from "@/lib/auth-api";
import { listingApi, meApi, notificationApi, uploadApi } from "@/lib/api-domains";
import {
  accountQueryKeys,
  type FavoriteListData,
  type NotificationListData,
} from "./queries";

const patchNotifications = (
  queryClient: QueryClient,
  updater: (item: NotificationListData["pages"][number]["items"][number]) => boolean,
) => {
  queryClient.setQueriesData<NotificationListData>(
    { queryKey: ["notifications", "list"] },
    (current) => {
      if (current === undefined) {
        return current;
      }

      return {
        ...current,
        pages: current.pages.map((page) => ({
          ...page,
          items: page.items.map((item) =>
            updater(item)
              ? { ...item, isRead: true, readAt: item.readAt ?? new Date().toISOString() }
              : item,
          ),
        })),
      };
    },
  );
};

export function useRemoveFavorite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (listingId: number) => listingApi.unfavorite(listingId),
    onMutate: async (listingId) => {
      await queryClient.cancelQueries({ queryKey: accountQueryKeys.favorites });
      const previous = queryClient.getQueryData<FavoriteListData>(
        accountQueryKeys.favorites,
      );

      if (previous !== undefined) {
        queryClient.setQueryData<FavoriteListData>(accountQueryKeys.favorites, {
          listings: previous.listings.filter(
            (listing) => listing.id !== listingId,
          ),
        });
      }

      return { previous };
    },
    onError: (_error, _listingId, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(accountQueryKeys.favorites, context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: accountQueryKeys.favorites });
    },
  });
}

export function useAddFavorite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (listingId: number) => listingApi.favorite(listingId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: accountQueryKeys.favorites });
    },
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (notificationId: number) =>
      notificationApi.markRead(notificationId),
    onMutate: (notificationId) => {
      patchNotifications(queryClient, (item) => item.id === notificationId);
      queryClient.setQueryData<{ unreadCount: number }>(
        accountQueryKeys.unreadCount,
        (current) =>
          current === undefined
            ? current
            : { unreadCount: Math.max(0, current.unreadCount - 1) },
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: accountQueryKeys.unreadCount,
      });
      void queryClient.invalidateQueries({ queryKey: ["notifications", "list"] });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => notificationApi.markAllRead(),
    onMutate: () => {
      patchNotifications(queryClient, () => true);
      queryClient.setQueryData<{ unreadCount: number }>(
        accountQueryKeys.unreadCount,
        { unreadCount: 0 },
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: accountQueryKeys.unreadCount,
      });
      void queryClient.invalidateQueries({ queryKey: ["notifications", "list"] });
    },
  });
}

export function useUpdateProfile() {
  return useMutation({
    mutationFn: (input: UpdateProfileInput) => meApi.updateMe(input),
  });
}

export function useUploadAvatar() {
  return useMutation({
    mutationFn: async (file: File) => {
      const uploaded = await uploadApi.upload("avatar", file);

      return meApi.attachAvatar(uploaded.mediaId);
    },
  });
}

export function useDeleteAvatar() {
  return useMutation({
    mutationFn: () => meApi.deleteAvatar(),
  });
}

export function useRequestContactChange() {
  return useMutation({
    mutationFn: (input: ContactChangeRequestInput) =>
      meApi.requestContactChange(input),
  });
}

export function useConfirmContactChange() {
  return useMutation({
    mutationFn: (input: ContactChangeConfirmInput) =>
      meApi.confirmContactChange(input),
  });
}

export function useRequestContactVerify() {
  return useMutation({
    mutationFn: (input: ContactVerifyRequestInput) =>
      meApi.requestContactVerify(input),
  });
}

export function useConfirmContactVerify() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ContactVerifyConfirmInput) =>
      meApi.confirmContactVerify(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (sessionId: number) => meApi.revokeSession(sessionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: accountQueryKeys.sessions });
    },
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: (currentPassword: string) => meApi.deleteMe(currentPassword),
  });
}

export function useLogoutAll() {
  return useMutation({
    mutationFn: () => logoutAll(),
  });
}
