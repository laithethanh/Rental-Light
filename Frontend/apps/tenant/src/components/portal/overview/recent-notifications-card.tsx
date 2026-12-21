"use client";

import type { NotificationItem } from "@repo/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bell } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/providers/toast-provider";
import { notificationApi } from "@/lib/api-domains";
import { getActionErrorMessage } from "@/lib/errors";
import { formatRelativeTime } from "@/lib/format";
import { notificationHref } from "@/lib/notification-routes";
import { cn } from "@/lib/utils";
import { useRecentNotifications, useUnreadCount } from "./queries";
import { BlockError, QuietMessage, RowsSkeleton, SectionShell } from "./ui";

const seeAllClass =
  "inline-flex items-center gap-1 rounded-sm text-xs font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function RecentNotificationsCard() {
  const notifications = useRecentNotifications();
  const unread = useUnreadCount();
  const router = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const markRead = useMutation({
    mutationFn: (notificationId: number) => notificationApi.markRead(notificationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (error) => {
      toast({
        title: "Không thể đánh dấu thông báo đã đọc",
        description: getActionErrorMessage(
          error,
          "Không thể đánh dấu thông báo đã đọc",
          "thông báo",
        ),
        variant: "error",
      });
    },
  });

  const items = notifications.data ?? [];
  const unreadCount = unread.data?.unreadCount ?? 0;

  const handleOpen = (item: NotificationItem) => {
    if (!item.isRead) {
      markRead.mutate(item.id);
    }

    const href = notificationHref(item);

    if (href !== null) {
      router.push(href);
    }
  };

  return (
    <SectionShell
      id="recent-notifications"
      title="Thông báo"
      action={
        <div className="flex items-center gap-3">
          {unreadCount > 0 && (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold leading-5 text-primary-foreground">
              {unreadCount > 9 ? "9+" : unreadCount}
              <span className="sr-only"> thông báo chưa đọc</span>
            </span>
          )}
          <Link href="/tai-khoan/thong-bao" className={seeAllClass}>
            Xem tất cả
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      }
    >
      {notifications.isLoading ? (
        <RowsSkeleton rows={4} />
      ) : notifications.isError ? (
        <BlockError
          message="Không tải được thông báo."
          onRetry={() => void notifications.refetch()}
        />
      ) : items.length === 0 ? (
        <QuietMessage icon={<Bell className="size-4" aria-hidden />}>
          Chưa có thông báo nào.
        </QuietMessage>
      ) : (
        <ul className="divide-y divide-border/60">
          {items.map((item) => {
            const isUnread = !item.isRead;

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleOpen(item)}
                  className={cn(
                    "flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5",
                    isUnread && "bg-secondary/40",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      isUnread ? "bg-primary" : "bg-transparent",
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block text-sm",
                        isUnread
                          ? "font-semibold text-foreground"
                          : "font-medium text-foreground/90",
                      )}
                    >
                      {item.title}
                    </span>
                    {item.message !== null && item.message !== "" && (
                      <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
                        {item.message}
                      </span>
                    )}
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </SectionShell>
  );
}
