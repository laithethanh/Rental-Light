import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { NotificationType } from "@repo/types";
import { toast } from "@repo/ui";
import { useSession } from "@repo/ui/vite";
import { useCallback } from "react";
import { notificationApi } from "../lib/account-api";
import { getErrorMessage } from "../lib/errors";
import { queryKeys } from "../lib/query-keys";

const POLL_INTERVAL_MS = 60_000;
const PAGE_SIZE = 20;

const isDocumentVisible = (): boolean =>
  typeof document === "undefined" || document.visibilityState === "visible";

export function useUnreadNotificationCount() {
  const session = useSession();
  const userId = session.user?.id ?? null;
  const enabled = session.status === "authenticated" && userId !== null;

  const query = useQuery({
    queryKey: queryKeys.notificationsUnread(userId),
    queryFn: () => notificationApi.unreadCount(),
    enabled,
    staleTime: 30_000,
    refetchInterval: () => (isDocumentVisible() ? POLL_INTERVAL_MS : false),
  });

  return {
    ...query,
    unreadCount: query.data?.unreadCount ?? 0,
  };
}

export function useRecentNotifications(limit = 6, enabled = true) {
  const session = useSession();
  const userId = session.user?.id ?? null;
  const canLoad = enabled && session.status === "authenticated" && userId !== null;

  const query = useQuery({
    queryKey: queryKeys.notificationsRecent(userId, limit),
    queryFn: () => notificationApi.list({ limit }),
    enabled: canLoad,
    staleTime: 30_000,
  });

  return {
    ...query,
    items: query.data?.items ?? [],
  };
}

export interface NotificationFeedFilter {
  isRead?: boolean;
  type?: NotificationType;
}

export function useNotificationFeed(filter: NotificationFeedFilter) {
  const session = useSession();
  const userId = session.user?.id ?? null;
  const enabled = session.status === "authenticated" && userId !== null;

  const query = useInfiniteQuery({
    queryKey: queryKeys.notificationsFeed(userId, {
      isRead: filter.isRead ?? "all",
      type: filter.type ?? "all",
    }),
    queryFn: ({ pageParam }) =>
      notificationApi.list({
        cursor: pageParam,
        limit: PAGE_SIZE,
        isRead: filter.isRead,
        type: filter.type,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled,
    staleTime: 15_000,
  });

  return {
    ...query,
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
  };
}

export function useNotificationMutations() {
  const queryClient = useQueryClient();
  const session = useSession();
  const userId = session.user?.id ?? null;

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.notifications(userId),
    });
  }, [queryClient, userId]);

  const markRead = useMutation({
    mutationFn: (notificationId: number) =>
      notificationApi.markRead(notificationId),
    onSuccess: invalidate,
    onError: (error) => {
      invalidate();
      toast.error(
        getErrorMessage(
          error,
          "Không thể đánh dấu thông báo là đã đọc. Vui lòng thử lại.",
          "Không thể đánh dấu thông báo là đã đọc vì thông báo vừa được thay đổi ở nơi khác. Danh sách thông báo đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  const markAllRead = useMutation({
    mutationFn: () => notificationApi.markAllRead(),
    onSuccess: () => {
      toast.success("Đã đánh dấu tất cả thông báo là đã đọc.");
      invalidate();
    },
    onError: (error) => {
      invalidate();
      toast.error(
        getErrorMessage(
          error,
          "Không thể đánh dấu tất cả thông báo là đã đọc. Vui lòng thử lại.",
          "Không thể đánh dấu tất cả thông báo là đã đọc vì thông báo vừa được thay đổi ở nơi khác. Danh sách thông báo đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  return { markRead, markAllRead };
}
