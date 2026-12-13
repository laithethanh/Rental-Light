"use client";

import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
} from "@tanstack/react-query";
import type {
  CursorPage,
  ListingCard,
  NotificationItem,
  NotificationType,
  SessionInfo,
} from "@repo/types";
import { listingApi, meApi, notificationApi } from "@/lib/api-domains";

export const NOTIFICATIONS_PAGE_SIZE = 20;

export interface NotificationFilter {
  isRead?: boolean;
  type?: NotificationType;
}

export const accountQueryKeys = {
  favorites: ["listing-favorites"] as const,
  sessions: ["me", "sessions"] as const,
  notifications: (filter: NotificationFilter) =>
    [
      "notifications",
      "list",
      filter.isRead === undefined ? "all" : String(filter.isRead),
      filter.type ?? "all",
    ] as const,
  unreadCount: ["notifications", "unread-count"] as const,
};

export type FavoriteListData = { listings: ListingCard[] };
export type SessionListData = { sessions: SessionInfo[] };
export type NotificationListData = InfiniteData<CursorPage<NotificationItem>>;

export function useFavorites() {
  return useQuery<FavoriteListData>({
    queryKey: accountQueryKeys.favorites,
    queryFn: () => listingApi.listFavorites(),
  });
}

export function useMySessions() {
  return useQuery<SessionListData>({
    queryKey: accountQueryKeys.sessions,
    queryFn: () => meApi.listSessions(),
  });
}

export function useNotifications(filter: NotificationFilter) {
  return useInfiniteQuery({
    queryKey: accountQueryKeys.notifications(filter),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      notificationApi.list({
        ...filter,
        limit: NOTIFICATIONS_PAGE_SIZE,
        cursor: pageParam ?? undefined,
      }),
    getNextPageParam: (lastPage: CursorPage<NotificationItem>) =>
      lastPage.nextCursor,
  });
}

export function useUnreadCount() {
  return useQuery<{ unreadCount: number }>({
    queryKey: accountQueryKeys.unreadCount,
    queryFn: () => notificationApi.unreadCount(),
    refetchInterval: 60_000,
  });
}
