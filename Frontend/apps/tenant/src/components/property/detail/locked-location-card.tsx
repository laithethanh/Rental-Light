"use client";

import { Lock, LogIn, MapPin } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { cn } from "@/lib/utils";

interface LockedLocationCardProps {
  area: string;
  className?: string;
}

export function LockedLocationCard({ area, className }: LockedLocationCardProps) {
  const { status } = useSession();
  const pathname = usePathname();
  const loginHref = `/login?next=${encodeURIComponent(pathname)}`;

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border border-dashed border-border bg-surface-sunken p-5",
        className,
      )}
    >
      <MapPin
        className="pointer-events-none absolute -right-4 -top-4 size-24 text-border/60"
        aria-hidden
      />
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-raised text-primary shadow-card">
          <Lock className="size-4.5" aria-hidden />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="font-semibold text-foreground">
            Vị trí chính xác được bảo mật
          </p>
          <p className="text-sm text-muted-foreground">
            {status === "authenticated"
              ? "Chủ trọ sẽ gửi địa chỉ và số điện thoại khi xác nhận lịch xem của bạn."
              : "Đăng nhập để xem địa chỉ và liên hệ chủ trọ. Khu vực hiển thị bên dưới."}
          </p>
          <p className="flex items-center gap-1.5 pt-1 text-sm font-medium text-foreground">
            <MapPin className="size-4 text-primary" aria-hidden />
            {area}
          </p>
          {status === "guest" && (
            <Button
              nativeButton={false}
              render={<Link href={loginHref} />}
              className="mt-2 h-9 px-3"
            >
              <LogIn className="size-4" aria-hidden />
              Đăng nhập để xem
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
