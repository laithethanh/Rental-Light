"use client";

import dayjs from "dayjs";
import {
  CalendarClock,
  ChevronDown,
  Clock3,
  ReceiptText,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatMoney, formatStatusLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  useActiveRentalRequests,
  useAwaitingPayments,
  useMyBills,
  useOpenMaintenance,
} from "./queries";
import { BlockError, RowsSkeleton, SectionShell } from "./ui";

type ActionTone = "danger" | "warning" | "info";

interface ActionItem {
  key: string;
  tone: ActionTone;
  icon: LucideIcon;
  title: string;
  description?: string;
  href: string;
  cta: string;
}

const TONE_CLASS: Record<ActionTone, string> = {
  danger: "bg-status-red-bg text-status-red-fg",
  warning: "bg-status-yellow-bg text-status-yellow-fg",
  info: "bg-status-indigo-bg text-status-indigo-fg",
};

const TONE_ORDER: Record<ActionTone, number> = {
  danger: 0,
  warning: 1,
  info: 2,
};

const MAX_VISIBLE = 4;

export function TodayActions() {
  const bills = useMyBills();
  const maintenance = useOpenMaintenance();
  const rentals = useActiveRentalRequests();
  const payments = useAwaitingPayments();
  const [expanded, setExpanded] = useState(false);

  const now = dayjs();
  const items: ActionItem[] = [];

  for (const bill of bills.data ?? []) {
    if (bill.status === "paid" || bill.status === "canceled" || bill.status === "draft") {
      continue;
    }

    const due = dayjs(bill.dueDate);
    const daysLeft = due.startOf("day").diff(now.startOf("day"), "day");

    if (bill.status === "overdue" || daysLeft < 0) {
      items.push({
        key: `bill-${bill.id}`,
        tone: "danger",
        icon: ReceiptText,
        title: `Hóa đơn tháng ${bill.month}/${bill.year} quá hạn`,
        description: `${formatMoney(bill.totalAmount)} · trễ ${Math.abs(daysLeft)} ngày`,
        href: `/tai-khoan/hoa-don/${bill.id}`,
        cta: "Thanh toán",
      });
    } else if (daysLeft <= 3) {
      items.push({
        key: `bill-${bill.id}`,
        tone: "warning",
        icon: ReceiptText,
        title: `Hóa đơn tháng ${bill.month}/${bill.year} sắp đến hạn`,
        description: `${formatMoney(bill.totalAmount)} · ${
          daysLeft === 0 ? "đến hạn hôm nay" : `còn ${daysLeft} ngày`
        }`,
        href: `/tai-khoan/hoa-don/${bill.id}`,
        cta: "Thanh toán",
      });
    }
  }

  for (const request of maintenance.data ?? []) {
    items.push({
      key: `maintenance-${request.id}`,
      tone: "info",
      icon: Wrench,
      title: request.title,
      description: `Sự cố · ${formatStatusLabel("maintenance", request.status)}`,
      href: "/tai-khoan/su-co",
      cta: "Xem",
    });
  }

  for (const rental of rentals.data ?? []) {
    if (rental.status !== "confirmed") {
      continue;
    }

    const at = dayjs(rental.appointmentDate);
    const isToday = at.isValid() && at.isSame(now, "day");
    const isPast = at.isValid() && at.isBefore(now, "day");
    const when = at.isValid() ? at.format("HH:mm · DD/MM") : "Sắp tới";

    items.push({
      key: `rental-${rental.id}`,
      tone: "info",
      icon: CalendarClock,
      title: isToday
        ? "Lịch xem phòng hôm nay"
        : isPast
          ? "Lịch xem phòng đã qua"
          : "Lịch xem phòng sắp tới",
      description: `${rental.room.house.name} · Phòng ${rental.room.roomNumber} · ${when}`,
      href: "/tai-khoan/yeu-cau-thue",
      cta: "Xem",
    });
  }

  for (const payment of payments.data ?? []) {
    items.push({
      key: `payment-${payment.id}`,
      tone: "info",
      icon: Clock3,
      title: "Thanh toán đang chờ xác nhận",
      description: formatMoney(payment.amount),
      href: "/tai-khoan/hoa-don",
      cta: "Xem",
    });
  }

  items.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone]);

  const visible = expanded ? items : items.slice(0, MAX_VISIBLE);
  const remaining = items.length - MAX_VISIBLE;
  const isLoading =
    bills.isLoading ||
    maintenance.isLoading ||
    rentals.isLoading ||
    payments.isLoading;
  const failedSources = [
    bills.isError ? "hóa đơn" : null,
    maintenance.isError ? "sự cố" : null,
    rentals.isError ? "lịch xem và yêu cầu thuê" : null,
    payments.isError ? "thanh toán" : null,
  ].filter((label): label is string => label !== null);
  const hasError = failedSources.length > 0;
  const errorMessage = `Không tải được ${failedSources.join(", ")}.`;

  const retryAll = () => {
    if (bills.isError) void bills.refetch();
    if (maintenance.isError) void maintenance.refetch();
    if (rentals.isError) void rentals.refetch();
    if (payments.isError) void payments.refetch();
  };

  return (
    <SectionShell
      id="today"
      title="Cần làm hôm nay"
      action={
        items.length > 0 ? (
          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-foreground">
            {items.length} việc
          </span>
        ) : undefined
      }
    >
      {visible.length === 0 && isLoading ? (
        <RowsSkeleton rows={3} />
      ) : visible.length === 0 && hasError ? (
        <BlockError message={errorMessage} onRetry={retryAll} />
      ) : visible.length === 0 ? (
        <div className="flex items-center gap-3 px-4 py-5 sm:px-5">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-status-green-bg text-status-green-fg">
            <Clock3 className="size-4" aria-hidden />
          </span>
          <p className="text-sm text-muted-foreground">
            Mọi thứ đang ổn. Không có việc nào cần xử lý ngay.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border/60">
          {visible.map((item) => {
            const Icon = item.icon;

            return (
              <li
                key={item.key}
                className="flex items-start gap-3 px-4 py-3.5 sm:px-5"
              >
                <span
                  className={cn(
                    "mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl",
                    TONE_CLASS[item.tone],
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">
                    {item.title}
                  </p>
                  {item.description !== undefined && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.description}
                    </p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  nativeButton={false}
                  render={<Link href={item.href} />}
                  className="shrink-0 text-primary hover:text-primary"
                >
                  {item.cta}
                </Button>
              </li>
            );
          })}
          {remaining > 0 && (
            <li className="px-4 py-2.5 sm:px-5">
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
                className="inline-flex items-center gap-1 rounded-sm text-xs font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {expanded ? "Thu gọn" : `Xem tất cả (${remaining})`}
                <ChevronDown
                  className={cn(
                    "size-3.5 transition-transform duration-200",
                    expanded && "rotate-180",
                  )}
                  aria-hidden
                />
              </button>
            </li>
          )}
        </ul>
      )}
    </SectionShell>
  );
}
