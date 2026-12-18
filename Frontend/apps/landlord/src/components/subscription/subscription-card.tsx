import type { LandlordSubscription, SubscriptionStatus } from "@repo/types";
import { formatDate, formatDateTime, formatMoney } from "@repo/formatters";
import { Button } from "@repo/ui";
import {
  Building2,
  Clock,
  CreditCard,
  Info,
  Lock,
  ReceiptText,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";
import { formatCount, remainingDaysLabel } from "../../lib/format";
import {
  formatSubscriptionPeriod,
  isUnpaidInvoice,
} from "../../lib/subscription";
import { SubscriptionStatusBadge } from "./subscription-status-badge";

interface StatusVisual {
  stripe: string;
  dueBox: string;
  dueText: string;
  dueRelative: string;
}

const STATUS_VISUAL: Record<SubscriptionStatus, StatusVisual> = {
  active: {
    stripe: "bg-[var(--finance-received)]",
    dueBox: "border-border bg-muted/25",
    dueText: "text-foreground",
    dueRelative: "text-muted-foreground",
  },
  warning: {
    stripe: "bg-[var(--finance-outstanding)]",
    dueBox: "border-status-yellow-fg/30 bg-status-yellow-bg/40",
    dueText: "text-status-yellow-fg",
    dueRelative: "text-status-yellow-fg",
  },
  locked: {
    stripe: "bg-[var(--finance-overdue)]",
    dueBox: "border-status-red-fg/30 bg-status-red-bg/40",
    dueText: "text-status-red-fg",
    dueRelative: "text-finance-overdue",
  },
  canceled: {
    stripe: "bg-muted-foreground/40",
    dueBox: "border-border bg-muted/25",
    dueText: "text-muted-foreground",
    dueRelative: "text-muted-foreground",
  },
};

export interface SubscriptionCardProps {
  subscription: LandlordSubscription;
  house?: { id: number; name: string };
  highlighted?: boolean;
  onOpenInvoices: (houseId: number) => void;
  onPayNow?: (houseId: number) => void;
}

export function SubscriptionCard({
  subscription,
  house,
  highlighted = false,
  onOpenInvoices,
  onPayNow,
}: SubscriptionCardProps) {
  const visual = STATUS_VISUAL[subscription.status];
  const unpaid = (subscription.invoices ?? []).filter(isUnpaidInvoice);
  const invoicesKnown = subscription.invoices !== undefined;
  const relativeDue = remainingDaysLabel(subscription.nextDueDate);
  const showPayAction =
    unpaid.length > 0 ||
    subscription.status === "warning" ||
    subscription.status === "locked";
  const payNow = onPayNow ?? onOpenInvoices;
  const houseName = house?.name ?? `Nhà #${subscription.houseId}`;
  const payLabel =
    subscription.status === "locked"
      ? "Thanh toán hóa đơn đang nợ"
      : "Thanh toán ngay";

  return (
    <section
      id={`subscription-house-${subscription.houseId}`}
      data-house-id={subscription.houseId}
      className={cn(
        "surface-panel relative scroll-mt-[calc(var(--topbar-height)+1rem)] overflow-hidden p-4 pl-5 transition-shadow sm:p-5 sm:pl-6",
        highlighted && "ring-2 ring-primary/60 ring-offset-2 ring-offset-background",
      )}
    >
      <span
        className={cn("absolute inset-y-0 left-0 w-1", visual.stripe)}
        aria-hidden
      />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            to={`/houses/${subscription.houseId}`}
            className="group inline-flex max-w-full items-center gap-2 rounded-md text-base font-semibold text-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Building2
              className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
              strokeWidth={1.9}
              aria-hidden
            />
            <span className="truncate">{houseName}</span>
          </Link>
          <p className="mt-1 text-xs text-muted-foreground">
            Gói quản lý tính theo số phòng đang quản lý
          </p>
        </div>
        <SubscriptionStatusBadge status={subscription.status} />
      </div>

      <div className="mt-4">
        <p className="text-xs font-medium text-muted-foreground">
          Phí mỗi tháng
        </p>
        <p className="metric-value mt-0.5">
          {formatMoney(subscription.monthlyAmount)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {formatCount(subscription.roomCount)} phòng ×{" "}
          {formatMoney(subscription.pricePerRoom, { unit: "phòng" })}
        </p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-muted/25 px-3 py-2.5">
          <p className="text-[11px] font-medium text-muted-foreground">
            Kỳ hiện tại
          </p>
          <p className="mt-0.5 text-sm font-medium text-foreground">
            {formatSubscriptionPeriod(
              subscription.currentPeriodStart,
              subscription.currentPeriodEnd,
            )}
          </p>
        </div>
        <div className={cn("rounded-xl border px-3 py-2.5", visual.dueBox)}>
          <p className="text-[11px] font-medium text-muted-foreground">
            Hạn thanh toán kế tiếp
          </p>
          <p className={cn("mt-0.5 text-sm font-semibold", visual.dueText)}>
            {formatDate(subscription.nextDueDate)}
          </p>
          {relativeDue !== null && subscription.status !== "canceled" ? (
            <p
              className={cn(
                "mt-0.5 text-xs font-semibold",
                visual.dueRelative,
              )}
            >
              {relativeDue}
            </p>
          ) : null}
        </div>
      </div>

      {subscription.status === "locked" ? (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-status-red-fg/30 bg-status-red-bg/40 px-3.5 py-3 text-status-red-fg">
          <Lock className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden />
          <div className="min-w-0 text-xs leading-relaxed">
            <p className="font-semibold">
              Gói quản lý đang bị khóa
              {subscription.lockedAt !== null
                ? ` từ ${formatDateTime(subscription.lockedAt)}`
                : ""}
            </p>
            <p className="mt-0.5 opacity-90">
              Cấu hình nhà, phòng, dịch vụ, ảnh và tạo hợp đồng mới đang tạm
              chặn cho đến khi phí quản lý còn nợ được thanh toán. Hóa đơn,
              thanh toán và hợp đồng hiện có vẫn xử lý bình thường.
            </p>
          </div>
        </div>
      ) : null}

      {subscription.status === "warning" ? (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-status-yellow-fg/30 bg-status-yellow-bg/40 px-3.5 py-3 text-status-yellow-fg">
          <Clock className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden />
          <div className="min-w-0 text-xs leading-relaxed">
            <p className="font-semibold">
              Sắp đến hạn thanh toán
              {relativeDue !== null ? ` (${relativeDue})` : ""}
            </p>
            <p className="mt-0.5 opacity-90">
              Thanh toán trước ngày {formatDate(subscription.nextDueDate)} để
              tránh bị tạm khóa cấu hình nhà và tạo hợp đồng mới.
            </p>
          </div>
        </div>
      ) : null}

      {subscription.status === "canceled" ? (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-3.5 py-3 text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden />
          <p className="min-w-0 text-xs leading-relaxed">
            Gói quản lý của nhà này đã bị hủy. Vui lòng liên hệ bộ phận hỗ trợ
            nếu bạn cần tiếp tục quản lý nhà.
          </p>
        </div>
      ) : null}

      <div className="mt-4 flex flex-col gap-3 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          {invoicesKnown
            ? unpaid.length > 0
              ? `${formatCount(unpaid.length)} hóa đơn chưa thanh toán`
              : "Không có hóa đơn nào còn nợ"
            : "Xem chi tiết để tải danh sách hóa đơn"}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenInvoices(subscription.houseId)}
            leftIcon={
              <ReceiptText className="size-4" strokeWidth={1.9} aria-hidden />
            }
          >
            Xem lịch sử hóa đơn
          </Button>
          {showPayAction ? (
            <Button
              size="sm"
              onClick={() => payNow(subscription.houseId)}
              leftIcon={
                <CreditCard className="size-4" strokeWidth={1.9} aria-hidden />
              }
            >
              {payLabel}
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
