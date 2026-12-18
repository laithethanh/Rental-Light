import type { LandlordSubscription } from "@repo/types";
import { formatDate, formatDateTime, formatMoney } from "@repo/formatters";
import { Button, EmptyState, Sheet, Skeleton } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { ReceiptText } from "lucide-react";
import { cn } from "../../lib/cn";
import { formatCount, remainingDaysLabel } from "../../lib/format";
import { queryKeys } from "../../lib/query-keys";
import {
  formatSubscriptionPeriod,
  sortInvoicesForDisplay,
} from "../../lib/subscription";
import { subscriptionApi } from "../../lib/subscription-api";
import { ErrorBlock } from "../ui/states";
import { InvoiceCard } from "./invoice-card";
import { PaymentRedirectNotice } from "./payment-redirect-notice";
import { SubscriptionStatusBadge } from "./subscription-status-badge";

const SUMMARY_STATUS_NOTE: Partial<
  Record<LandlordSubscription["status"], string>
> = {
  locked:
    "Cấu hình nhà, phòng, dịch vụ, ảnh và tạo hợp đồng mới đang tạm chặn cho đến khi hóa đơn còn nợ được thanh toán. Bạn vẫn xem, sửa và thanh toán hóa đơn bình thường.",
  canceled:
    "Gói quản lý đã bị hủy. Vui lòng liên hệ bộ phận hỗ trợ nếu bạn cần tiếp tục quản lý nhà.",
};

export interface InvoiceListSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  houseId: number;
  houseName?: string;
  fallbackSubscription?: LandlordSubscription;
}

export function InvoiceListSheet({
  open,
  onOpenChange,
  houseId,
  houseName,
  fallbackSubscription,
}: InvoiceListSheetProps) {
  const query = useQuery({
    queryKey: queryKeys.houseSubscription(houseId),
    queryFn: () => subscriptionApi.getMine(houseId),
    enabled: open,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    placeholderData: fallbackSubscription,
  });

  const subscription = query.data;
  const invoices =
    subscription === undefined
      ? []
      : sortInvoicesForDisplay(subscription.invoices ?? []);
  const hasPending = invoices.some((invoice) => invoice.status === "pending");
  const unpaidCount = invoices.filter(
    (invoice) => invoice.status === "pending" || invoice.status === "overdue",
  ).length;

  const title = houseName ?? `Nhà #${houseId}`;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="xl"
      className="sm:max-w-[560px]"
      title={
        <span className="flex min-w-0 items-center gap-2">
          <ReceiptText
            className="size-4 shrink-0 text-primary"
            strokeWidth={1.9}
            aria-hidden
          />
          <span className="truncate">Hóa đơn gói quản lý</span>
        </span>
      }
      description={`Chi tiết phí quản lý của ${title}`}
      footer={
        <Button variant="outline" size="md" onClick={() => onOpenChange(false)}>
          Đóng
        </Button>
      }
    >
      {query.isError ? (
        <ErrorBlock
          compact
          error={query.error}
          title="Không thể tải hóa đơn"
          onRetry={() => {
            void query.refetch();
          }}
          retrying={query.isFetching}
        />
      ) : query.isLoading || subscription === undefined ? (
        <InvoiceSheetSkeleton />
      ) : (
        <div className="space-y-4">
          <SubscriptionSummaryCard subscription={subscription} />

          {SUMMARY_STATUS_NOTE[subscription.status] !== undefined ? (
            <p
              className={cn(
                "rounded-xl border px-3 py-2.5 text-xs leading-relaxed",
                subscription.status === "locked"
                  ? "border-status-red-fg/30 bg-status-red-bg/40 text-status-red-fg"
                  : "border-border bg-muted/40 text-muted-foreground",
              )}
            >
              {SUMMARY_STATUS_NOTE[subscription.status]}
            </p>
          ) : null}

          {hasPending ? (
            <PaymentRedirectNotice
              variant="pending"
              onRecheck={() => {
                void query.refetch();
              }}
              checking={query.isFetching}
            />
          ) : null}

          <div>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Danh sách hóa đơn ({formatCount(invoices.length)})
              </h3>
              {unpaidCount > 0 ? (
                <span className="text-[11px] text-muted-foreground">
                  {formatCount(unpaidCount)} hóa đơn cần thanh toán hiển thị trước
                </span>
              ) : null}
            </div>

            {invoices.length === 0 ? (
              <EmptyState
                compact
                icon={
                  <ReceiptText className="size-4" strokeWidth={1.8} aria-hidden />
                }
                title="Chưa có hóa đơn nào cho nhà này."
                description="Hóa đơn gói quản lý sẽ xuất hiện tại đây khi đến kỳ thanh toán."
              />
            ) : (
              <div className="space-y-3">
                {invoices.map((invoice) => (
                  <InvoiceCard
                    key={invoice.id}
                    invoice={invoice}
                    houseId={houseId}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}

function SubscriptionSummaryCard({
  subscription,
}: {
  subscription: LandlordSubscription;
}) {
  const relativeDue = remainingDaysLabel(subscription.nextDueDate);

  return (
    <section
      aria-label="Tóm tắt gói quản lý"
      className="rounded-2xl border border-border bg-muted/25 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Phí mỗi tháng
          </p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-foreground tabular-nums">
            {formatMoney(subscription.monthlyAmount)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatCount(subscription.roomCount)} phòng ×{" "}
            {formatMoney(subscription.pricePerRoom, { unit: "phòng" })}
          </p>
        </div>
        <SubscriptionStatusBadge status={subscription.status} />
      </div>

      <dl className="mt-4 grid gap-2.5 text-xs sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card px-3 py-2.5">
          <dt className="text-[11px] text-muted-foreground">Kỳ hiện tại</dt>
          <dd className="mt-0.5 text-sm font-medium text-foreground">
            {formatSubscriptionPeriod(
              subscription.currentPeriodStart,
              subscription.currentPeriodEnd,
            )}
          </dd>
        </div>
        <div className="rounded-xl border border-border bg-card px-3 py-2.5">
          <dt className="text-[11px] text-muted-foreground">
            Hạn thanh toán kế tiếp
          </dt>
          <dd className="mt-0.5 text-sm font-medium text-foreground">
            {formatDate(subscription.nextDueDate)}
            {relativeDue !== null && subscription.status !== "canceled" ? (
              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                ({relativeDue})
              </span>
            ) : null}
          </dd>
        </div>
        {subscription.lockedAt !== null ? (
          <div className="rounded-xl border border-status-red-fg/25 bg-status-red-bg/30 px-3 py-2.5 text-status-red-fg sm:col-span-2">
            <dt className="text-[11px] opacity-80">Thời điểm khóa</dt>
            <dd className="mt-0.5 text-sm font-medium">
              {formatDateTime(subscription.lockedAt)}
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}

function InvoiceSheetSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-4">
      <span className="sr-only">Đang tải hóa đơn...</span>
      <div className="rounded-2xl border border-border p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-3 w-40" />
          </div>
          <Skeleton rounded="full" className="h-5 w-20" />
        </div>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          <Skeleton rounded="lg" className="h-14 w-full" />
          <Skeleton rounded="lg" className="h-14 w-full" />
        </div>
      </div>
      <div className="space-y-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="rounded-2xl border border-border p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-4 w-36" />
              </div>
              <Skeleton rounded="full" className="h-5 w-20" />
            </div>
            <Skeleton className="mt-4 h-3 w-full" />
            <Skeleton className="mt-2 h-3 w-4/5" />
            <Skeleton className="mt-4 h-7 w-32" />
          </div>
        ))}
      </div>
    </div>
  );
}
