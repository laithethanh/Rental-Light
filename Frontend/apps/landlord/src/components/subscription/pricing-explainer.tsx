import type { LandlordSubscription } from "@repo/types";
import { formatMoney } from "@repo/formatters";
import { Calculator, ChevronDown } from "lucide-react";
import { cn } from "../../lib/cn";
import { formatCount } from "../../lib/format";

export interface PricingExplainerProps {
  subscriptions: readonly LandlordSubscription[];
  className?: string;
}

const uniqueJoin = (values: readonly number[]): string => {
  const unique = Array.from(new Set(values)).sort((left, right) => left - right);
  return unique.map((value) => formatCount(value)).join(", ");
};

export function PricingExplainer({
  subscriptions,
  className,
}: PricingExplainerProps) {
  if (subscriptions.length === 0) return null;

  const sample = subscriptions[0];
  const warnDays = uniqueJoin(
    subscriptions.map((subscription) => subscription.warnDaysBefore),
  );
  const graceDays = uniqueJoin(
    subscriptions.map((subscription) => subscription.graceDays),
  );

  return (
    <details className={cn("surface-panel group overflow-hidden", className)}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
            aria-hidden
          >
            <Calculator className="size-4" strokeWidth={1.9} />
          </span>
          <span className="text-sm font-semibold text-foreground">
            Cách tính phí quản lý
          </span>
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
          strokeWidth={1.9}
          aria-hidden
        />
      </summary>

      <div className="border-t border-border px-4 py-4 text-sm sm:px-5">
        <p className="font-medium text-foreground">
          Phí mỗi tháng = Số phòng đang quản lý × Đơn giá mỗi phòng
        </p>

        {sample !== undefined ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/25 px-3 py-2.5 text-xs">
            <span className="text-muted-foreground">Ví dụ:</span>
            <span className="font-medium text-foreground">
              {formatCount(sample.roomCount)} phòng
            </span>
            <span className="text-muted-foreground">×</span>
            <span className="font-medium text-foreground">
              {formatMoney(sample.pricePerRoom)}
            </span>
            <span className="text-muted-foreground">=</span>
            <span className="money font-semibold text-foreground">
              {formatMoney(sample.monthlyAmount)}
            </span>
          </div>
        ) : null}

        <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
          <li>
            • Hệ thống gửi cảnh báo sắp đến hạn trước{" "}
            <strong className="font-semibold text-foreground">
              {warnDays} ngày
            </strong>{" "}
            (warnDaysBefore).
          </li>
          <li>
            • Gói bị chuyển sang trạng thái khóa nếu quá hạn thêm{" "}
            <strong className="font-semibold text-foreground">
              {graceDays} ngày
            </strong>{" "}
            ân hạn (graceDays).
          </li>
          <li>
            • Mỗi hóa đơn gồm thành tiền trước VAT, VAT (nếu có) và tổng thanh
            toán theo dữ liệu do hệ thống cung cấp.
          </li>
        </ul>
      </div>
    </details>
  );
}
