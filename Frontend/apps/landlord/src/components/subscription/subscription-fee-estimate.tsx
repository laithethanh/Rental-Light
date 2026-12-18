import { formatMoney } from "@repo/formatters";
import { Calculator } from "lucide-react";
import { useSubscriptionPricing } from "../../hooks/use-subscription-pricing";
import { formatCount } from "../../lib/format";
import {
  estimateMonthlySubscription,
  formatVatPercent,
} from "../../lib/subscription";

export interface SubscriptionFeeEstimateProps {
  roomCount?: number;
  className?: string;
}

export function SubscriptionFeeEstimate({
  roomCount,
  className,
}: SubscriptionFeeEstimateProps) {
  const { pricing, isLoading, isError } = useSubscriptionPricing();
  const estimate =
    pricing !== undefined && roomCount !== undefined && roomCount > 0
      ? estimateMonthlySubscription(pricing, roomCount)
      : null;

  return (
    <section
      aria-label="Ước tính phí quản lý"
      className={
        className ??
        "rounded-xl border border-border bg-muted/25 px-3.5 py-3 text-xs"
      }
    >
      <div className="flex items-start gap-2.5">
        <span
          className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
          aria-hidden
        >
          <Calculator className="size-3.5" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-sm font-semibold text-foreground">
            Phí quản lý dự kiến
          </p>

          {isLoading ? (
            <p className="text-muted-foreground">Đang tải bảng giá...</p>
          ) : isError || pricing === undefined ? (
            <p className="leading-relaxed text-muted-foreground">
              Chưa thể tải bảng giá. Phí quản lý vẫn được hệ thống tính theo số
              phòng thực tế.
            </p>
          ) : (
            <>
              <p className="leading-relaxed text-muted-foreground">
                Đơn giá{" "}
                <strong className="font-semibold text-foreground">
                  {formatMoney(pricing.pricePerRoom, { unit: "phòng" })}
                </strong>{" "}
                · VAT{" "}
                <strong className="font-semibold text-foreground">
                  {formatVatPercent(pricing.vatPercent)}
                </strong>
              </p>

              {roomCount === undefined ? (
                <p className="leading-relaxed text-muted-foreground">
                  Phí quản lý chỉ bắt đầu tính khi nhà có ít nhất một phòng.
                </p>
              ) : roomCount <= 0 ? (
                <p className="leading-relaxed text-muted-foreground">
                  Chưa có phòng nên chưa phát sinh phí quản lý.
                </p>
              ) : estimate !== null ? (
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-muted-foreground">
                    <span>{formatCount(estimate.roomCount)} phòng</span>
                    <span>×</span>
                    <span>{formatMoney(pricing.pricePerRoom)}</span>
                    <span>=</span>
                    <span className="font-medium text-foreground">
                      {formatMoney(estimate.baseAmount)}
                    </span>
                  </div>
                  {estimate.vatAmount !== "0.00" ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                      <span>VAT {formatVatPercent(estimate.vatPercent)}</span>
                      <span className="font-medium text-foreground">
                        {formatMoney(estimate.vatAmount)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-1.5">
                    <span className="font-medium text-foreground">
                      Dự kiến mỗi tháng
                    </span>
                    <span className="money text-sm font-semibold text-foreground">
                      {formatMoney(estimate.totalAmount)}
                    </span>
                  </div>
                </div>
              ) : null}

              <p className="leading-relaxed text-muted-foreground">
                Tháng đầu tiên được tính theo số ngày còn lại của tháng; các kỳ
                sau tính đủ tháng theo số phòng thực tế.
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
