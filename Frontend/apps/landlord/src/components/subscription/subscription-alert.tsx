import type { LandlordSubscription } from "@repo/types";
import { Button } from "@repo/ui";
import { AlertTriangle, CheckCircle2, Lock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { cn } from "../../lib/cn";
import { daysUntilDate } from "../../lib/format";

export interface SubscriptionAlertProps {
  subscriptions: readonly LandlordSubscription[];
  houses?: readonly { id: number; name: string }[];
  showActiveNote?: boolean;
  className?: string;
  onAction?: (houseId: number | null) => void;
}

const listHouseNames = (
  subscriptions: readonly LandlordSubscription[],
  houses: readonly { id: number; name: string }[] | undefined,
): string => {
  const nameById = new Map(
    (houses ?? []).map((house) => [house.id, house.name] as const),
  );
  const names = subscriptions.map(
    (subscription) =>
      nameById.get(subscription.houseId) ?? `Nhà #${subscription.houseId}`,
  );
  const listed = names.slice(0, 2).join(", ");
  const extra = names.length > 2 ? ` và ${names.length - 2} nhà khác` : "";
  return `${listed}${extra}`;
};

export function SubscriptionAlert({
  subscriptions,
  houses,
  showActiveNote = false,
  className,
  onAction,
}: SubscriptionAlertProps) {
  const navigate = useNavigate();

  const locked = subscriptions.filter(
    (subscription) => subscription.status === "locked",
  );
  const warning = subscriptions.filter(
    (subscription) => subscription.status === "warning",
  );

  if (locked.length === 0 && warning.length === 0) {
    if (!showActiveNote) return null;
    return (
      <p
        role="status"
        className={cn(
          "flex items-center gap-2 text-xs font-medium text-finance-received",
          className,
        )}
      >
        <CheckCircle2 className="size-4 shrink-0" strokeWidth={2} aria-hidden />
        Tất cả nhà đang hoạt động bình thường.
      </p>
    );
  }

  const goToSubscription = (houseId: number | null) => {
    if (onAction !== undefined) {
      onAction(houseId);
      return;
    }
    navigate(
      houseId === null ? "/subscription" : `/subscription?houseId=${houseId}`,
    );
  };

  const warningDays = warning
    .map((subscription) => daysUntilDate(subscription.nextDueDate))
    .filter((days): days is number => days !== null && days >= 0);
  const minWarningDays =
    warningDays.length > 0 ? Math.min(...warningDays) : null;
  const warningTitle =
    minWarningDays === null
      ? "Phí quản lý sắp đến hạn"
      : minWarningDays === 0
        ? "Phí quản lý đến hạn hôm nay"
        : `Phí quản lý sắp đến hạn trong ${minWarningDays} ngày`;

  return (
    <div className={cn("space-y-3", className)}>
      {locked.length > 0 ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-status-red-fg/25 bg-status-red-bg/45 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
        >
          <div className="flex items-start gap-3">
            <span
              className="grid size-9 shrink-0 place-items-center rounded-xl bg-status-red-bg text-status-red-fg"
              aria-hidden
            >
              <Lock className="size-[18px]" strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-status-red-fg">
                Có nhà đang bị khóa do chưa thanh toán phí quản lý
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-status-red-fg/90">
                {listHouseNames(locked, houses)}. Cấu hình nhà, phòng, dịch vụ,
                ảnh và tạo hợp đồng mới đang tạm chặn; hóa đơn, thanh toán và
                hợp đồng hiện có vẫn xử lý bình thường.
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => goToSubscription(locked[0]?.houseId ?? null)}
            className="shrink-0 bg-status-red-fg text-status-red-bg hover:bg-status-red-fg/90"
          >
            Thanh toán ngay
          </Button>
        </div>
      ) : null}

      {warning.length > 0 ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-status-yellow-fg/25 bg-status-yellow-bg/45 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
        >
          <div className="flex items-start gap-3">
            <span
              className="grid size-9 shrink-0 place-items-center rounded-xl bg-status-yellow-bg text-status-yellow-fg"
              aria-hidden
            >
              <AlertTriangle className="size-[18px]" strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-status-yellow-fg">
                {warningTitle}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-status-yellow-fg/90">
                {listHouseNames(warning, houses)}. Vui lòng thanh toán trước hạn
                để tránh bị tạm khóa cấu hình nhà và tạo hợp đồng mới.
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => goToSubscription(warning[0]?.houseId ?? null)}
            className="shrink-0 bg-status-yellow-fg text-status-yellow-bg hover:bg-status-yellow-fg/90"
          >
            Xem chi tiết
          </Button>
        </div>
      ) : null}
    </div>
  );
}
