import { Button, IconButton } from "@repo/ui";
import type { NotificationItem } from "@repo/types";
import {
  ArrowRight,
  Bell,
  BellOff,
  CheckCheck,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  useNotificationMutations,
  useRecentNotifications,
  useUnreadNotificationCount,
} from "../../hooks/use-notifications";
import { useHouseContext } from "../../lib/house-context";
import { getErrorMessage } from "../../lib/errors";
import { resolveNotificationHref } from "../../lib/notifications";
import { NotificationRow } from "../notifications/notification-row";
import { useDropdown } from "./use-dropdown";

export function NotificationsMenu() {
  const navigate = useNavigate();
  const { selectedHouseId } = useHouseContext();
  const { open, toggle, close, containerRef } = useDropdown<HTMLDivElement>();
  const unread = useUnreadNotificationCount();
  const recent = useRecentNotifications(6, open);
  const { markRead, markAllRead } = useNotificationMutations();

  const unreadCount = unread.unreadCount;

  const handleSelect = (item: NotificationItem) => {
    if (!item.isRead) {
      markRead.mutate(item.id);
    }
    close();
    navigate(resolveNotificationHref(item, selectedHouseId));
  };

  return (
    <div ref={containerRef} className="relative">
      <IconButton
        label={
          unreadCount > 0
            ? `Thông báo, ${unreadCount} chưa đọc`
            : "Thông báo"
        }
        variant="outline"
        size="md"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative bg-card"
        icon={
          <>
            <Bell className="size-[18px]" strokeWidth={1.9} aria-hidden />
            {unreadCount > 0 ? (
              <span className="absolute -top-1 -right-1 inline-flex min-w-4 items-center justify-center rounded-full bg-finance-outstanding px-1 py-0.5 text-[9px] leading-none font-bold text-white ring-2 ring-card tabular-nums">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            ) : null}
          </>
        }
      />

      {open ? (
        <div
          role="dialog"
          aria-label="Thông báo"
          className="fixed inset-x-3 top-[calc(var(--topbar-height)+0.5rem)] z-50 overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-pop animate-console-scale-in sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-[380px]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                Thông báo
                {unreadCount > 0 ? (
                  <span className="rounded-full bg-finance-outstanding/10 px-1.5 py-0.5 text-[10px] font-bold text-finance-outstanding tabular-nums">
                    {unreadCount}
                  </span>
                ) : null}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {unreadCount > 0
                  ? `${unreadCount} thông báo chưa đọc`
                  : "Bạn đã xem hết thông báo"}
              </p>
            </div>

            <Button
              variant="ghost"
              size="sm"
              className="shrink-0 text-[11px]"
              disabled={unreadCount === 0 || markAllRead.isPending}
              onClick={() => markAllRead.mutate()}
              leftIcon={
                markAllRead.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <CheckCheck className="size-3.5" strokeWidth={1.9} aria-hidden />
                )
              }
            >
              Đọc tất cả
            </Button>
          </div>

          <div className="max-h-[min(60vh,420px)] overflow-y-auto p-1.5">
            {recent.isPending ? (
              <div className="space-y-1 p-1" role="status" aria-busy="true">
                {Array.from({ length: 3 }, (_, index) => (
                  <div
                    key={index}
                    className="flex items-start gap-3 rounded-xl px-2 py-2.5"
                  >
                    <span className="size-8 animate-pulse rounded-xl bg-muted" />
                    <span className="min-w-0 flex-1 space-y-2">
                      <span className="block h-3.5 w-3/4 animate-pulse rounded bg-muted" />
                      <span className="block h-3 w-full animate-pulse rounded bg-muted" />
                    </span>
                  </div>
                ))}
              </div>
            ) : recent.isError ? (
              <div className="flex flex-col items-center px-4 py-6 text-center">
                <span className="grid size-10 place-items-center rounded-full bg-destructive/10 text-destructive">
                  <BellOff className="size-4" strokeWidth={1.9} aria-hidden />
                </span>
                <p className="mt-2 text-sm font-semibold text-foreground">
                  Không thể tải thông báo
                </p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  {getErrorMessage(
                    recent.error,
                    "Không thể tải thông báo. Vui lòng kiểm tra kết nối và thử lại.",
                  )}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  loading={recent.isFetching}
                  onClick={() => recent.refetch()}
                  leftIcon={
                    recent.isFetching ? undefined : (
                      <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
                    )
                  }
                >
                  Thử lại
                </Button>
              </div>
            ) : recent.items.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-8 text-center">
                <span className="grid size-11 place-items-center rounded-2xl bg-muted text-muted-foreground">
                  <BellOff className="size-5" strokeWidth={1.8} aria-hidden />
                </span>
                <p className="mt-2.5 text-sm font-semibold text-foreground">
                  Chưa có thông báo
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                  Cập nhật về hóa đơn, cọc và yêu cầu thuê sẽ xuất hiện tại đây.
                </p>
              </div>
            ) : (
              <div className="space-y-0.5">
                {recent.items.map((item) => (
                  <NotificationRow
                    key={item.id}
                    item={item}
                    onSelect={handleSelect}
                    compact
                  />
                ))}
              </div>
            )}
          </div>

          <Link
            to="/notifications"
            onClick={close}
            className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/[0.04]"
          >
            Xem tất cả thông báo
            <ArrowRight className="size-3.5" strokeWidth={2} aria-hidden />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
