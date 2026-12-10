"use client";

import {
  Building2,
  CalendarClock,
  CreditCard,
  Landmark,
  Lock,
  LogIn,
  Phone,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

interface LandlordContactCardProps {
  houseName: string;
  landlordName: string;
  phone: string | null;
  locked: boolean;
  availableCount: number;
  totalRooms: number;
  minPrice: string;
  viewRoomId?: number;
  allowDirectPayment?: boolean;
  allowPlatformPayment?: boolean;
  className?: string;
}

export function LandlordContactCard({
  houseName,
  landlordName,
  phone,
  locked,
  availableCount,
  totalRooms,
  minPrice,
  viewRoomId,
  allowDirectPayment,
  allowPlatformPayment,
  className,
}: LandlordContactCardProps) {
  const { status } = useSession();
  const pathname = usePathname();
  const loginHref = `/login?next=${encodeURIComponent(pathname)}`;
  const hasAvailable = availableCount > 0;

  return (
    <aside className={cn("lg:sticky lg:top-24", className)}>
      <div className="rounded-2xl border border-border bg-surface-raised p-5 shadow-card">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex size-10 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
            <UserRound className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {landlordName}
            </p>
            <p className="text-xs text-muted-foreground">Chủ trọ · {houseName}</p>
          </div>
        </div>

        <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-border pt-4">
          <div>
            <p className="text-xs text-muted-foreground">
              {totalRooms > 0 ? "Giá từ" : "Giá thuê"}
            </p>
            <p className="text-xl font-extrabold text-[var(--accent-price)]">
              {totalRooms > 0
                ? formatMoney(minPrice, { unit: "tháng" })
                : "Đang cập nhật"}
            </p>
          </div>
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-semibold",
              hasAvailable
                ? "bg-status-green-bg text-status-green-fg"
                : "bg-status-gray-bg text-status-gray-fg",
            )}
          >
            {hasAvailable ? `${availableCount} phòng trống` : "Hết phòng"}
          </span>
        </div>

        {(allowDirectPayment === true || allowPlatformPayment === true) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {allowPlatformPayment === true && (
              <PaymentChip icon={CreditCard} label="Thanh toán qua sàn" />
            )}
            {allowDirectPayment === true && (
              <PaymentChip icon={Landmark} label="Trả trực tiếp" />
            )}
          </div>
        )}

        <div className="mt-4 space-y-2">
          <Button
            nativeButton={false}
            render={<Link href="#phong" />}
            className="h-11 w-full"
          >
            <Building2 className="size-4" aria-hidden />
            {hasAvailable
              ? "Xem phòng còn trống"
              : `Xem ${totalRooms} phòng`}
          </Button>

          {viewRoomId !== undefined && (
            <Button
              nativeButton={false}
              render={<Link href={`/phong/${viewRoomId}`} />}
              variant="outline"
              className="h-11 w-full"
            >
              <CalendarClock className="size-4" aria-hidden />
              Đặt lịch xem
            </Button>
          )}

          {phone !== null && !locked ? (
            <a
              href={`tel:${phone}`}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Phone className="size-4" aria-hidden />
              Gọi {phone}
            </a>
          ) : status === "guest" ? (
            <Link
              href={loginHref}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogIn className="size-4" aria-hidden />
              Đăng nhập để xem SĐT
            </Link>
          ) : (
            <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-2.5 text-xs text-muted-foreground">
              <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Số điện thoại sẽ hiển thị khi chủ trọ xác nhận lịch xem.
            </div>
          )}
        </div>

        <p className="mt-4 flex items-start gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
          <ShieldCheck
            className="mt-0.5 size-4 shrink-0 text-status-green-fg"
            aria-hidden
          />
          Thông tin chủ trọ và phòng được xác minh trước khi đăng.
        </p>
      </div>
    </aside>
  );
}

function PaymentChip({
  icon: Icon,
  label,
}: {
  icon: typeof CreditCard;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  );
}
