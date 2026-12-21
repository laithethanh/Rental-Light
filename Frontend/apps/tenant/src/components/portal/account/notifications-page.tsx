"use client";

import { Bell, CheckCheck, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { NotificationItem, NotificationType } from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { EmptyState } from "@/components/data/empty-state";
import { LoadMore } from "@/components/data/load-more";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { Alert } from "@/components/feedback/alert";
import { PageHeader } from "@/components/layout/page-header";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useSession } from "@/hooks/use-session";
import { notificationHref } from "@/lib/notification-routes";
import { getActionErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from "./mutations";
import { NOTIFICATION_TYPE_OPTIONS } from "./notification-meta";
import { NotificationRow } from "./notification-row";
import { useNotifications, useUnreadCount } from "./queries";

type ReadFilter = "all" | "unread";

const READ_OPTIONS: { value: ReadFilter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "unread", label: "Chưa đọc" },
];

export function NotificationsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useSession();
  const [readFilter, setReadFilter] = useState<ReadFilter>("all");
  const [typeFilter, setTypeFilter] = useState<NotificationType | "">("");

  const hasEmail = user?.email !== null && user?.email !== "";
  const unverifiedLabels = [
    user !== null && user.phoneVerifiedAt === null ? "số điện thoại" : null,
    user !== null && hasEmail && user.emailVerifiedAt === null ? "email" : null,
  ].filter((label): label is string => label !== null);

  const filter = {
    isRead: readFilter === "unread" ? false : undefined,
    type: typeFilter === "" ? undefined : typeFilter,
  };

  const notifications = useNotifications(filter);
  const unread = useUnreadCount();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  const items = useMemo(
    () =>
      notifications.data?.pages.flatMap((page) => page.items) ??
      ([] as NotificationItem[]),
    [notifications.data],
  );

  const unreadCount = unread.data?.unreadCount ?? 0;

  const handleOpen = (item: NotificationItem) => {
    if (!item.isRead) {
      markRead.mutate(item.id, {
        onError: (error) => {
          toast({
            title: "Không thể đánh dấu đã đọc",
            description: getActionErrorMessage(
              error,
              "Không thể đánh dấu thông báo đã đọc",
              "thông báo",
            ),
            variant: "error",
          });
        },
      });
    }

    const href = notificationHref(item);

    if (href !== null) {
      router.push(href);
    }
  };

  const handleMarkAll = async () => {
    try {
      await markAll.mutateAsync();
      toast({
        title: "Đã đọc tất cả thông báo",
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Không thể đánh dấu tất cả đã đọc",
        description: getActionErrorMessage(
          error,
          "Không thể đánh dấu tất cả thông báo đã đọc",
          "thông báo",
        ),
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Thông báo"
        description="Cập nhật mới nhất về hóa đơn, hợp đồng và yêu cầu của bạn."
        actions={
          <Button
            variant="outline"
            size="lg"
            className="h-9 gap-1.5"
            disabled={unreadCount === 0 || markAll.isPending}
            onClick={() => {
              void handleMarkAll();
            }}
          >
            <CheckCheck className="size-4" aria-hidden />
            Đọc tất cả
          </Button>
        }
      />

      {unverifiedLabels.length > 0 && (
        <Alert variant="warning" title="Hoàn tất xác minh thông tin liên hệ">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              {unverifiedLabels.join(" và ")} của bạn chưa được xác minh. Xác minh
              ngay để bảo vệ tài khoản và có thể thay đổi thông tin liên hệ khi
              cần.
            </p>
            <Button
              type="button"
              size="sm"
              className="h-8 shrink-0"
              onClick={() => router.push("/tai-khoan/cai-dat#ho-so")}
            >
              Xác minh ngay
            </Button>
          </div>
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Lọc thông báo theo trạng thái đọc"
          className="inline-flex rounded-lg border border-border bg-surface-raised p-0.5"
        >
          {READ_OPTIONS.map((option) => {
            const active = readFilter === option.value;

            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setReadFilter(option.value)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {option.label}
                {option.value === "unread" && unreadCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="notification-type" className="sr-only">
            Lọc theo loại thông báo
          </label>
          <Select
            id="notification-type"
            value={typeFilter}
            onValueChange={(value) =>
              setTypeFilter(value as NotificationType | "")
            }
            size="sm"
            options={[
              { value: "", label: "Tất cả loại" },
              ...NOTIFICATION_TYPE_OPTIONS,
            ]}
          />
        </div>
      </div>

      {notifications.isPending ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 4 }).map((_, index) => (
            <SkeletonCard key={index} variant="row" />
          ))}
        </div>
      ) : notifications.isError ? (
        <Alert variant="destructive" title="Không tải được thông báo">
          <p>{getApiErrorMessage(notifications.error)}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              void notifications.refetch();
            }}
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Thử lại
          </Button>
        </Alert>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="size-6" aria-hidden />}
          title={
            readFilter === "unread"
              ? "Bạn đã đọc hết thông báo"
              : "Bạn chưa có thông báo"
          }
          description={
            readFilter === "unread"
              ? "Khi có thông báo mới, chúng sẽ xuất hiện ở đây."
              : "Các cập nhật về hóa đơn, hợp đồng và yêu cầu sẽ được gửi tới đây."
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card">
            <ul className="divide-y divide-border/60">
              {items.map((item) => (
                <NotificationRow
                  key={item.id}
                  notification={item}
                  onOpen={handleOpen}
                />
              ))}
            </ul>
          </div>

          <LoadMore
            hasMore={notifications.hasNextPage}
            loading={notifications.isFetchingNextPage}
            onLoadMore={() => {
              void notifications.fetchNextPage();
            }}
            endLabel="Bạn đã xem hết thông báo."
          />
        </div>
      )}
    </div>
  );
}
