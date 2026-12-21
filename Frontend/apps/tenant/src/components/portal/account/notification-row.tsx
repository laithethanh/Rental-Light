"use client";

import { ChevronRight } from "lucide-react";
import type { NotificationItem } from "@repo/types";
import { formatRelativeTime } from "@/lib/format";
import { notificationHref } from "@/lib/notification-routes";
import { cn } from "@/lib/utils";
import { getNotificationTypeMeta } from "./notification-meta";

interface NotificationRowProps {
  notification: NotificationItem;
  onOpen: (notification: NotificationItem) => void;
}

export function NotificationRow({ notification, onOpen }: NotificationRowProps) {
  const meta = getNotificationTypeMeta(notification.type);
  const Icon = meta.icon;
  const unread = !notification.isRead;
  const hasDestination = notificationHref(notification) !== null;

  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(notification)}
        aria-label={`${unread ? "Chưa đọc. " : ""}${notification.title}${
          notification.message !== null ? `. ${notification.message}` : ""
        }`}
        className={cn(
          "flex w-full items-start gap-3 px-4 py-4 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5",
          unread && "bg-secondary/40",
        )}
      >
        <span
          className={cn(
            "inline-flex size-10 shrink-0 items-center justify-center rounded-xl",
            meta.chip,
          )}
        >
          <Icon className="size-5" aria-hidden />
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "text-sm",
                unread
                  ? "font-semibold text-foreground"
                  : "font-medium text-foreground/90",
              )}
            >
              {notification.title}
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                meta.tag,
              )}
            >
              {meta.label}
            </span>
            {unread && (
              <span
                className="size-2 rounded-full bg-primary"
                aria-hidden
              />
            )}
          </span>

          {notification.message !== null && notification.message !== "" && (
            <span className="mt-1 line-clamp-2 block text-xs text-muted-foreground">
              {notification.message}
            </span>
          )}

          <span className="mt-1.5 flex items-center gap-2 text-[11px] text-muted-foreground">
            {formatRelativeTime(notification.createdAt)}
            {unread && <span className="sr-only">Chưa đọc</span>}
          </span>
        </span>

        {hasDestination && (
          <ChevronRight
            className="mt-1 size-4 shrink-0 text-muted-foreground"
            aria-hidden
          />
        )}
      </button>
    </li>
  );
}
