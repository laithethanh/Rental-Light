import type {
  House,
  LandlordKycStatus,
  LandlordSubscription,
} from "@repo/types";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  HandCoins,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";
import type { DashboardAggregate } from "../../lib/dashboard";
import { formatCount, formatVnd } from "../../lib/format";
import { SubscriptionAlert } from "../subscription/subscription-alert";

type AlertTone = "danger" | "warning" | "info";

interface DashboardAlert {
  id: string;
  title: string;
  description: string;
  to: string;
  action: string;
  icon: LucideIcon;
  tone: AlertTone;
}

const TONE_STYLE: Record<
  AlertTone,
  { card: string; icon: string; action: string }
> = {
  danger: {
    card: "border-status-red-fg/20 bg-status-red-bg/40",
    icon: "bg-status-red-bg text-status-red-fg",
    action: "text-status-red-fg",
  },
  warning: {
    card: "border-status-yellow-fg/25 bg-status-yellow-bg/40",
    icon: "bg-status-yellow-bg text-status-yellow-fg",
    action: "text-status-yellow-fg",
  },
  info: {
    card: "border-status-indigo-fg/20 bg-status-indigo-bg/40",
    icon: "bg-status-indigo-bg text-status-indigo-fg",
    action: "text-status-indigo-fg",
  },
};

const KYC_COPY: Record<
  Exclude<LandlordKycStatus, "approved">,
  { title: string; description: string; tone: AlertTone }
> = {
  pending: {
    title: "Hồ sơ chủ trọ đang chờ duyệt",
    description: "Bạn có thể xem dữ liệu nhưng một số thao tác sẽ bị giới hạn.",
    tone: "info",
  },
  rejected: {
    title: "Hồ sơ chủ trọ bị từ chối",
    description: "Cập nhật lại giấy tờ để tiếp tục sử dụng đầy đủ tính năng.",
    tone: "danger",
  },
  suspended: {
    title: "Hồ sơ chủ trọ đang bị tạm khóa",
    description: "Liên hệ bộ phận hỗ trợ để được hướng dẫn mở lại tài khoản.",
    tone: "danger",
  },
};

export interface DashboardAlertsProps {
  aggregate: DashboardAggregate;
  houses: readonly House[];
  kycStatus: LandlordKycStatus | null;
  subscriptions: LandlordSubscription[];
  selectedHouseId: number | null;
}

export function DashboardAlerts({
  aggregate,
  houses,
  kycStatus,
  subscriptions,
  selectedHouseId,
}: DashboardAlertsProps) {
  const alerts: DashboardAlert[] = [];

  if (kycStatus !== null && kycStatus !== "approved") {
    const copy = KYC_COPY[kycStatus];
    alerts.push({
      id: "kyc",
      title: copy.title,
      description: copy.description,
      to: "/profile",
      action: "Xem hồ sơ",
      icon: kycStatus === "pending" ? BadgeCheck : ShieldAlert,
      tone: copy.tone,
    });
  }

  if (aggregate.overdueReceivables.total !== "0.00") {
    alerts.push({
      id: "overdue-receivables",
      title: "Có công nợ quá hạn",
      description: `${formatVnd(aggregate.overdueReceivables.total)} đã quá hạn thanh toán.`,
      to:
        selectedHouseId === null
          ? "/houses"
          : `/houses/${selectedHouseId}/receivables`,
      action: "Xem công nợ",
      icon: AlertTriangle,
      tone: "danger",
    });
  }

  if (aggregate.expiringDeposits.count > 0) {
    alerts.push({
      id: "expiring-deposits",
      title: `${formatCount(aggregate.expiringDeposits.count)} cọc sắp hết hạn`,
      description: "Trong 48 giờ tới. Kiểm tra và xử lý để không mất phòng.",
      to:
        selectedHouseId === null
          ? "/houses"
          : aggregate.expiringDeposits.firstHouseId === null
            ? `/houses/${selectedHouseId}/deposits`
            : `/houses/${aggregate.expiringDeposits.firstHouseId}/deposits`,
      action: "Xem tiền cọc",
      icon: HandCoins,
      tone: "warning",
    });
  }

  const hasSubscriptionAlert = subscriptions.some(
    (subscription) =>
      subscription.status === "locked" || subscription.status === "warning",
  );

  if (alerts.length === 0 && !hasSubscriptionAlert) return null;

  return (
    <section aria-label="Cảnh báo cần chú ý" className="space-y-3">
      {hasSubscriptionAlert ? (
        <SubscriptionAlert subscriptions={subscriptions} houses={houses} />
      ) : null}

      {alerts.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {alerts.map((alert) => {
            const tone = TONE_STYLE[alert.tone];
            const Icon = alert.icon;

            return (
              <Link
                key={alert.id}
                to={alert.to}
                className={cn(
                  "group flex items-start gap-3 rounded-2xl border p-3.5 transition-colors outline-none hover:brightness-[0.98] focus-visible:ring-2 focus-visible:ring-ring",
                  tone.card,
                )}
              >
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-[17px]",
                    tone.icon,
                  )}
                  aria-hidden
                >
                  <Icon strokeWidth={1.9} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">
                    {alert.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                    {alert.description}
                  </span>
                  <span
                    className={cn(
                      "mt-2 inline-flex items-center gap-1 text-[11px] font-semibold",
                      tone.action,
                    )}
                  >
                    {alert.action}
                    <ArrowRight
                      className="size-3 transition-transform group-hover:translate-x-0.5"
                      strokeWidth={2}
                      aria-hidden
                    />
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
