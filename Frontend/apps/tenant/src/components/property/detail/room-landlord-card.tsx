"use client";

import { Lock, LogIn, Phone, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/hooks/use-session";
import { cn } from "@/lib/utils";

interface RoomLandlordCardProps {
  landlordName: string;
  houseName: string;
  phone: string | null;
  locked: boolean;
  className?: string;
}

export function RoomLandlordCard({
  landlordName,
  houseName,
  phone,
  locked,
  className,
}: RoomLandlordCardProps) {
  const { status } = useSession();
  const pathname = usePathname();
  const loginHref = `/login?next=${encodeURIComponent(pathname)}`;
  const canShowPhone = phone !== null && !locked;

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-border bg-surface-raised p-4 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
          <UserRound className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {landlordName}
          </p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck
              className="size-3.5 shrink-0 text-status-green-fg"
              aria-hidden
            />
            <span className="truncate">Chủ trọ · {houseName}</span>
          </p>
        </div>
      </div>

      <div className="shrink-0">
        {canShowPhone ? (
          <a
            href={`tel:${phone}`}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Phone className="size-4" aria-hidden />
            Gọi {phone}
          </a>
        ) : status === "guest" ? (
          <Link
            href={loginHref}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogIn className="size-4" aria-hidden />
            Đăng nhập để xem SĐT
          </Link>
        ) : locked ? (
          <div className="flex items-start gap-2 rounded-lg bg-muted/60 px-2.5 py-2 text-xs text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Số điện thoại sẽ hiển thị khi chủ trọ xác nhận lịch xem.
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Chủ trọ chưa cập nhật số điện thoại.
          </p>
        )}
      </div>
    </div>
  );
}
