"use client";

import { Dialog } from "@base-ui/react/dialog";
import {
  CalendarClock,
  ChevronRight,
  Clock,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

export type BookingIntent = "view" | "deposit";

export interface BookingRoom {
  id: number;
  roomNumber: string;
  priceRoom: string;
  depositAmount: string;
  status: string;
}

interface BookingSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  room: BookingRoom;
  houseId?: number;
  houseName: string;
  intent: BookingIntent;
  onIntentChange: (intent: BookingIntent) => void;
  available: boolean;
}

export function BookingSheet({
  open,
  onOpenChange,
  room,
  houseId,
  houseName,
  intent,
  onIntentChange,
  available,
}: BookingSheetProps) {
  const params = new URLSearchParams({
    roomId: String(room.id),
    intent,
  });

  if (houseId !== undefined) {
    params.set("houseId", String(houseId));
  }

  const href =
    intent === "deposit"
      ? `/tai-khoan/coc?${params.toString()}`
      : `/tai-khoan/yeu-cau-thue?${params.toString()}`;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-dialog bg-surface-overlay backdrop-blur-sm" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-dialog max-h-[90dvh] overflow-y-auto rounded-t-2xl border border-border bg-surface-raised p-5 shadow-pop outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-h3 font-bold text-foreground">
                Đặt lịch & giữ phòng
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                Chọn cách bạn muốn tiếp tục với phòng này.
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Đóng"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>

          <div className="mb-4 rounded-xl border border-border bg-surface-sunken p-3.5">
            <p className="text-sm font-semibold text-foreground">
              Phòng {room.roomNumber} · {houseName}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {formatMoney(room.priceRoom, { unit: "tháng" })} · Cọc{" "}
              {formatMoney(room.depositAmount)}
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label="Hình thức đặt phòng"
            className="space-y-2"
          >
            <IntentOption
              selected={intent === "view"}
              onSelect={() => onIntentChange("view")}
              icon={CalendarClock}
              title="Xem phòng trước"
              description="Miễn phí. Bạn chọn thời gian xem ở bước tiếp theo."
              badge="Miễn phí"
            />
            <IntentOption
              selected={intent === "deposit"}
              onSelect={() => {
                if (available) {
                  onIntentChange("deposit");
                }
              }}
              icon={Wallet}
              title="Đặt cọc giữ phòng"
              description={
                available
                  ? "Giữ phòng theo chính sách của chủ trọ. Hoàn cọc nếu không ký hợp đồng."
                  : "Phòng hiện không còn trống để đặt cọc."
              }
              disabled={!available}
            />
          </div>

          <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-status-green-fg" aria-hidden />
            Bạn chưa bị trừ tiền ở bước này. Mọi khoản thanh toán đều được xác
            nhận minh bạch.
          </p>

          <div className="mt-5 flex flex-col gap-2">
            <Button
              nativeButton={false}
              render={<Link href={href} />}
              className="h-11 w-full justify-between px-4"
            >
              <span>
                {intent === "deposit" ? "Tiếp tục đặt cọc" : "Tiếp tục đặt lịch"}
              </span>
              <ChevronRight className="size-4" aria-hidden />
            </Button>
            <Dialog.Close className="inline-flex h-10 w-full items-center justify-center rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Để sau
            </Dialog.Close>
          </div>

          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="size-3.5" aria-hidden />
            Phản hồi trung bình trong 2 giờ
          </p>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface IntentOptionProps {
  selected: boolean;
  onSelect: () => void;
  icon: typeof CalendarClock;
  title: string;
  description: string;
  badge?: string;
  disabled?: boolean;
}

function IntentOption({
  selected,
  onSelect,
  icon: Icon,
  title,
  description,
  badge,
  disabled = false,
}: IntentOptionProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected
          ? "border-primary bg-primary/5 ring-1 ring-primary"
          : "border-border bg-surface-raised hover:border-primary/40 hover:bg-muted",
        disabled && "cursor-not-allowed opacity-60 hover:border-border hover:bg-surface-raised",
      )}
    >
      <span
        className={cn(
          "mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg",
          selected
            ? "bg-primary text-primary-foreground"
            : "bg-secondary text-secondary-foreground",
        )}
      >
        <Icon className="size-4.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="text-sm font-semibold text-foreground">{title}</span>
          {badge !== undefined && (
            <span className="rounded-full bg-status-green-bg px-2 py-0.5 text-[11px] font-semibold text-status-green-fg">
              {badge}
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
          {description}
        </span>
      </span>
    </button>
  );
}
