import Decimal from "decimal.js";
import { BarChart3, Info } from "lucide-react";
import { EmptyState } from "@repo/ui";
import type { RevenuePoint } from "../../lib/dashboard";
import { formatCount, formatVnd } from "../../lib/format";
import { cn } from "../../lib/cn";
import { LoadingBlock } from "../ui/states";

export interface RevenueChartProps {
  revenue: RevenuePoint[];
  loading: boolean;
  failedHouses: number;
  incompleteHouses: number;
}

const barHeight = (point: RevenuePoint, max: Decimal): number => {
  if (max.lessThanOrEqualTo(0)) return 0;
  const amount = new Decimal(point.amount);
  if (amount.lessThanOrEqualTo(0)) return 0;
  return Math.max(4, amount.div(max).times(100).toNumber());
};

export function RevenueChart({
  revenue,
  loading,
  failedHouses,
  incompleteHouses,
}: RevenueChartProps) {
  const total = revenue.reduce(
    (sum, point) => sum.plus(new Decimal(point.amount)),
    new Decimal(0),
  );
  const billCount = revenue.reduce((sum, point) => sum + point.billCount, 0);
  const max = revenue.reduce(
    (current, point) => (new Decimal(point.amount).greaterThan(current) ? new Decimal(point.amount) : current),
    new Decimal(0),
  );
  const hasRevenue = max.greaterThan(0);
  const currentKey = revenue[revenue.length - 1]?.key;

  return (
    <section className="surface-panel overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-foreground">
              Doanh thu 6 tháng
            </h2>
            <BarChart3
              className="size-4 text-muted-foreground"
              strokeWidth={1.8}
              aria-hidden
            />
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Từ hóa đơn đã thanh toán
          </p>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold text-finance-received tabular-nums">
            {formatVnd(total.toFixed(2))}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {formatCount(billCount)} hóa đơn
          </p>
        </div>
      </div>

      <div className="px-4 py-4 sm:px-5">
        {loading ? (
          <LoadingBlock rows={2} label="Đang tổng hợp doanh thu..." />
        ) : !hasRevenue ? (
          <EmptyState
            compact
            icon={<BarChart3 className="size-4" aria-hidden />}
            title={
              failedHouses > 0 || incompleteHouses > 0
                ? "Chưa đủ dữ liệu doanh thu"
                : "Chưa có doanh thu trong 6 tháng"
            }
            description={
              failedHouses > 0
                ? `${failedHouses} nhà chưa tải được hóa đơn. Thử làm mới để xem lại.`
                : incompleteHouses > 0
                  ? `${incompleteHouses} nhà có hơn 100 hóa đơn đã thu nên số liệu có thể chưa đầy đủ.`
                  : "Doanh thu sẽ xuất hiện khi hóa đơn được ghi nhận thanh toán."
            }
          />
        ) : (
          <>
            <div className="relative">
              <div
                className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between"
                aria-hidden
              >
                {Array.from({ length: 4 }, (_, index) => (
                  <span key={index} className="border-t border-border/60" />
                ))}
              </div>

              <div className="relative flex h-40 items-end gap-1.5 sm:gap-2.5">
                {revenue.map((point) => {
                  const height = barHeight(point, max);
                  const isCurrent = point.key === currentKey;
                  const label = `${point.fullLabel}: ${formatVnd(point.amount)} · ${formatCount(point.billCount)} hóa đơn`;

                  return (
                    <div
                      key={point.key}
                      className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                    >
                      <span className="sr-only">{label}</span>
                      <div
                        className="group flex w-full max-w-10 flex-1 items-end"
                        title={label}
                        aria-label={label}
                        role="img"
                      >
                        <span
                          className={cn(
                            "w-full rounded-t-md transition-all duration-500 ease-out",
                            isCurrent
                              ? "bg-gradient-to-t from-primary to-primary/65 shadow-[0_0_18px_-6px_var(--primary)]"
                              : "bg-finance-received/25 group-hover:bg-finance-received/45",
                          )}
                          style={{ height: `${height}%` }}
                        />
                      </div>
                      <span
                        className={cn(
                          "text-[10px] font-medium whitespace-nowrap",
                          isCurrent
                            ? "text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {point.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} aria-hidden />
              <span>
                Cột đậm là tháng hiện tại. Số liệu lấy theo ngày thanh toán của
                hóa đơn, không phải ngày phát hành.
                {failedHouses > 0
                  ? ` ${failedHouses} nhà chưa tải được nên có thể thiếu.`
                  : ""}
                {incompleteHouses > 0
                  ? ` ${incompleteHouses} nhà có hơn 100 hóa đơn đã thu; biểu đồ chỉ tính 100 hóa đơn gần nhất.`
                  : ""}
              </span>
            </p>
          </>
        )}
      </div>
    </section>
  );
}
