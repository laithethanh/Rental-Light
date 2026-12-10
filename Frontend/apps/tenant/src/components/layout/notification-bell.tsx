"use client";

import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useSession } from "@/hooks/use-session";
import { notificationApi } from "@/lib/api-domains";
import { cn } from "@/lib/utils";

export function NotificationBell({ className }: { className?: string }) {
  const { status } = useSession();
  const { data } = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: () => notificationApi.unreadCount(),
    enabled: status === "authenticated",
    refetchInterval: 60_000,
  });

  const unread = data?.unreadCount ?? 0;

  return (
    <Link
      href="/tai-khoan/thong-bao"
      aria-label={
        unread > 0 ? `Thông báo, ${unread} chưa đọc` : "Thông báo"
      }
      className={cn(
        "relative inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <Bell className="size-4" aria-hidden />
      {unread > 0 && (
        <span className="absolute -right-1 -top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-4 text-destructive-foreground">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
