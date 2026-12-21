import { formatMoney } from "@repo/formatters";
import { Calculator, ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { cn } from "../../lib/cn";
import { getErrorMessage } from "../../lib/errors";
import { useSubscriptionPricing } from "../../hooks/use-subscription-pricing";
import { formatVatPercent } from "../../lib/subscription";

export interface PricingExplainerProps {
  className?: string;
}

export function PricingExplainer({ className }: PricingExplainerProps) {
  const { pricing, isLoading, isFetching, isError, error, refetch } =
    useSubscriptionPricing();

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
          Phí mỗi tháng = Số phòng đang quản lý × Đơn giá mỗi phòng + VAT (nếu
          có)
        </p>

        {isLoading ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Đang tải bảng giá...
          </p>
        ) : isError || pricing === undefined ? (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span
              title={getErrorMessage(
                error,
                "Chưa thể tải bảng giá. Vui lòng thử lại sau.",
              )}
            >
              Chưa thể tải bảng giá. Vui lòng thử lại sau.
            </span>
            <button
              type="button"
              onClick={refetch}
              disabled={isFetching}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline disabled:opacity-60"
            >
              {isFetching ? (
                <Loader2 className="size-3.5 animate-spin" strokeWidth={1.9} aria-hidden />
              ) : (
                <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
              )}
              Thử lại
            </button>
          </p>
        ) : (
          <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-muted/25 px-3 py-2.5">
              <dt className="text-muted-foreground">Đơn giá mỗi phòng</dt>
              <dd className="mt-0.5 font-semibold text-foreground">
                {formatMoney(pricing.pricePerRoom, { unit: "phòng" })}
              </dd>
            </div>
            <div className="rounded-xl border border-border bg-muted/25 px-3 py-2.5">
              <dt className="text-muted-foreground">VAT</dt>
              <dd className="mt-0.5 font-semibold text-foreground">
                {formatVatPercent(pricing.vatPercent)}
              </dd>
            </div>
            <div className="rounded-xl border border-border bg-muted/25 px-3 py-2.5">
              <dt className="text-muted-foreground">
                Cảnh báo trước khi đến hạn
              </dt>
              <dd className="mt-0.5 font-semibold text-foreground">
                {pricing.warnDaysBefore} ngày
              </dd>
            </div>
            <div className="rounded-xl border border-border bg-muted/25 px-3 py-2.5">
              <dt className="text-muted-foreground">
                Ân hạn trước khi tạm khóa
              </dt>
              <dd className="mt-0.5 font-semibold text-foreground">
                {pricing.graceDays} ngày
              </dd>
            </div>
          </dl>
        )}

        <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
          <li>
            • Tháng đầu tiên được tính theo số ngày còn lại của tháng; các kỳ
            tiếp theo tính đủ tháng.
          </li>
          <li>
            • Hệ thống gửi cảnh báo sắp đến hạn trước thời hạn trên. Gói chuyển
            sang trạng thái khóa nếu quá hạn thêm số ngày ân hạn.
          </li>
          <li>
            • Khi gói bị khóa, bạn vẫn xem dữ liệu, chăm sóc hóa đơn, thanh
            toán, hợp đồng và yêu cầu hiện có; chỉ tạm dừng cấu hình nhà, phòng,
            dịch vụ, ảnh và tạo hợp đồng mới.
          </li>
        </ul>
      </div>
    </details>
  );
}
