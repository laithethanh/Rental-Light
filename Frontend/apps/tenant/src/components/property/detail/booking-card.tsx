"use client";

import {
  CalendarClock,
  CreditCard,
  Landmark,
  Lock,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  BookingSheet,
  type BookingIntent,
  type BookingRoom,
} from "@/components/property/detail/booking-sheet";
import { PriceTag } from "@/components/property/price-tag";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { formatMoney } from "@/lib/format";
import { getRoomStatusMeta } from "@/lib/room-status";
import { cn } from "@/lib/utils";

interface BookingPanelProps {
  room: BookingRoom;
  houseId: number;
  houseName: string;
  locked: boolean;
  allowDirectPayment?: boolean;
  allowPlatformPayment?: boolean;
  className?: string;
}

export function BookingPanel({
  room,
  houseId,
  houseName,
  locked,
  allowDirectPayment,
  allowPlatformPayment,
  className,
}: BookingPanelProps) {
  const { status } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [intent, setIntent] = useState<BookingIntent>("view");

  const statusMeta = getRoomStatusMeta(room.status);
  const available = statusMeta.available;
  const depositAvailable = available && allowDirectPayment !== false;
  const loading = status === "loading";

  const handleStart = (nextIntent: BookingIntent) => {
    if (loading) {
      return;
    }

    if (status === "guest") {
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    setIntent(nextIntent);
    setOpen(true);
  };

  const sheet = (
    <BookingSheet
      open={open}
      onOpenChange={setOpen}
      room={room}
      houseId={houseId}
      houseName={houseName}
      intent={intent}
      onIntentChange={setIntent}
      available={available}
      depositAllowed={allowDirectPayment !== false}
    />
  );

  return (
    <>
      <aside className={cn("hidden lg:block", className)}>
        <div className="sticky top-24 rounded-2xl border border-border bg-surface-raised p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PriceTag amount={room.priceRoom} size="lg" />
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-semibold",
                statusMeta.className,
              )}
            >
              {statusMeta.label}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Cọc giữ phòng{" "}
            <span className="font-semibold text-foreground">
              {formatMoney(room.depositAmount)}
            </span>
          </p>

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
              className="h-11 w-full"
              onClick={() => handleStart("view")}
              disabled={loading}
            >
              <CalendarClock className="size-4" aria-hidden />
              Đặt lịch xem phòng
            </Button>
            <Button
              variant="outline"
              className="h-11 w-full"
              onClick={() => handleStart("deposit")}
              disabled={loading || !depositAvailable}
              title={
                !available
                  ? "Phòng hiện không còn trống để đặt cọc."
                  : !depositAvailable
                    ? "Chủ trọ chưa mở đặt cọc trực tuyến."
                    : undefined
              }
            >
              <Wallet className="size-4" aria-hidden />
              Đặt cọc giữ phòng
            </Button>
          </div>

          {!available && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-status-yellow-bg p-2.5 text-xs text-status-yellow-fg">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Phòng hiện không còn trống nên chưa thể đặt cọc. Bạn vẫn có thể
              đặt lịch xem hoặc chọn phòng khác.
            </p>
          )}

          {available && !depositAvailable && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-muted/60 p-2.5 text-xs text-muted-foreground">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Chủ trọ chưa mở đặt cọc trực tuyến. Bạn có thể đặt lịch xem trước
              hoặc liên hệ chủ trọ.
            </p>
          )}

          <ul className="mt-4 space-y-2 border-t border-border pt-4 text-sm text-muted-foreground">
            <li className="flex items-center gap-2">
              <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
              Không mất phí khi đặt lịch xem
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck
                className="size-4 shrink-0 text-status-green-fg"
                aria-hidden
              />
              Chủ trọ và thông tin phòng được xác minh
            </li>
          </ul>

          {locked && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-muted/60 p-2.5 text-xs text-muted-foreground">
              <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Địa chỉ chính xác được mở sau khi chủ trọ xác nhận lịch xem.
            </p>
          )}
        </div>
      </aside>

      <div
        className="fixed inset-x-0 bottom-0 z-header border-t border-border bg-background/95 px-4 pt-3 shadow-pop backdrop-blur lg:hidden"
        style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-[1280px] items-center gap-3">
          <div className="min-w-0 flex-1">
            <PriceTag amount={room.priceRoom} size="md" />
            <p className="truncate text-xs text-muted-foreground">
              Cọc {formatMoney(room.depositAmount)} · {statusMeta.label}
            </p>
          </div>
          <Button
            className="h-11 shrink-0 px-4"
            onClick={() => handleStart("view")}
            disabled={loading}
          >
            <CalendarClock className="size-4" aria-hidden />
            Đặt lịch xem
          </Button>
        </div>
      </div>

      {sheet}
    </>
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
