"use client";

import { Receipt, RefreshCw, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  PAYMENT_STATUSES,
  type Payment,
  type PaymentStatus,
} from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { EmptyState } from "@/components/data/empty-state";
import { LoadMore } from "@/components/data/load-more";
import { Money } from "@/components/data/money";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { StatusBadge } from "@/components/data/status-badge";
import { Alert } from "@/components/feedback/alert";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { formatDateTime, getStatusMeta } from "@/lib/format";
import { methodLabel } from "./labels";
import { useMyPayments } from "./queries";

const STATUS_OPTIONS = [
  { value: "", label: "Tất cả trạng thái" },
  ...PAYMENT_STATUSES.map((status) => ({
    value: status,
    label: getStatusMeta("payment", status).label,
  })),
];

const toStatus = (value: string): PaymentStatus | undefined =>
  value === ""
    ? undefined
    : (PAYMENT_STATUSES as readonly string[]).includes(value)
      ? (value as PaymentStatus)
      : undefined;

const targetLabel = (payment: Payment): string => {
  if (payment.targetType === "deposit") {
    return payment.deposit !== null
      ? `Cọc ${payment.deposit.depositCode}`
      : "Tiền cọc";
  }

  if (payment.allocations.length > 1) {
    return `${payment.allocations.length} hóa đơn`;
  }

  return payment.bill !== null ? `Hóa đơn ${payment.bill.billCode}` : "Hóa đơn";
};

export function PaymentsPage() {
  const [statusValue, setStatusValue] = useState("");
  const status = toStatus(statusValue);
  const query = useMyPayments(status);

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Lịch sử thanh toán"
        description="Theo dõi tất cả giao dịch bạn đã báo thanh toán và trạng thái xác nhận từ chủ trọ."
        actions={
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/tai-khoan/hoa-don" />}
          >
            <Receipt className="size-4" aria-hidden />
            Xem hóa đơn
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {query.data === undefined
            ? "Đang tải…"
            : `${items.length}${query.hasNextPage ? "+" : ""} giao dịch`}
        </p>
        <label htmlFor="payment-status" className="sr-only">
          Lọc giao dịch theo trạng thái
        </label>
        <select
          id="payment-status"
          value={statusValue}
          onChange={(event) => setStatusValue(event.target.value)}
          className="h-9 rounded-lg border border-border bg-surface-raised px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {query.isPending ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 3 }).map((_, index) => (
            <SkeletonCard key={index} variant="row" />
          ))}
        </div>
      ) : query.isError ? (
        <Alert variant="destructive" title="Không tải được lịch sử thanh toán">
          <p>{getApiErrorMessage(query.error)}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              void query.refetch();
            }}
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Thử lại
          </Button>
        </Alert>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Wallet className="size-6" aria-hidden />}
          title="Chưa có giao dịch nào"
          description="Khi bạn báo thanh toán hóa đơn hoặc tiền cọc, giao dịch sẽ xuất hiện tại đây để theo dõi trạng thái."
          action={
            <Button nativeButton={false} render={<Link href="/tai-khoan/hoa-don" />}>
              Xem hóa đơn
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <ul className="space-y-3">
            {items.map((payment) => (
              <li key={payment.id}>
                <Link
                  href={`/tai-khoan/thanh-toan/${payment.id}`}
                  className="block rounded-2xl border border-border bg-surface-raised p-4 shadow-card transition-shadow hover:shadow-pop sm:p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Money
                          value={payment.amount}
                          className="text-base font-extrabold text-foreground"
                        />
                        <StatusBadge domain="payment" status={payment.status} withDot />
                      </div>
                      <p className="mt-1 text-sm font-medium text-foreground">
                        {targetLabel(payment)}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {methodLabel(payment.method)} ·{" "}
                        {formatDateTime(payment.createdAt)} · {payment.paymentCode}
                      </p>
                      {payment.room !== null && (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Phòng {payment.room.roomNumber}
                          {payment.room.house !== null
                            ? ` · ${payment.room.house.name}`
                            : ""}
                        </p>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          <LoadMore
            hasMore={query.hasNextPage}
            loading={query.isFetchingNextPage}
            onLoadMore={() => {
              void query.fetchNextPage();
            }}
          />
        </div>
      )}
    </div>
  );
}
