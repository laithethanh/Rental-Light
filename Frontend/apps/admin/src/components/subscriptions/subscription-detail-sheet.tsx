import type {
  AdminSubscription,
  SubscriptionInvoice,
} from "@repo/types";
import {
  Button,
  DataTable,
  DateTimeText,
  EmptyState,
  ErrorState,
  KeyValueList,
  MoneyText,
  Sheet,
  Skeleton,
  StatusBadge,
  TableSkeleton,
  toast,
  type DataTableColumn,
  type KeyValueItem,
} from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, ReceiptText, Wallet } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { adminKeys } from "../../lib/query-keys";
import { subscriptionApi } from "../../lib/subscription-api";
import {
  isSubscriptionNotFoundError,
  SUBSCRIPTION_NOT_FOUND_MESSAGE,
} from "../../lib/subscription-mutations";
import { SubscriptionInvoiceKindBadge } from "../subscription-invoice-kind-badge";
import { EntityLink } from "./entity-link";
import { PeriodRange } from "./period-range";

const INVOICE_COLUMNS: DataTableColumn<SubscriptionInvoice>[] = [
  {
    key: "period",
    header: "Kỳ",
    cell: (invoice) => (
      <PeriodRange start={invoice.periodStart} end={invoice.periodEnd} />
    ),
  },
  {
    key: "kind",
    header: "Loại",
    width: "100px",
    cell: (invoice) => (
      <SubscriptionInvoiceKindBadge kind={invoice.kind} />
    ),
  },
  {
    key: "roomCount",
    header: "Số phòng",
    align: "right",
    width: "84px",
    cell: (invoice) => (
      <span className="text-sm text-muted-foreground tabular-nums">
        {invoice.roomCount}
      </span>
    ),
  },
  {
    key: "totalAmount",
    header: "Tổng tiền",
    align: "right",
    width: "124px",
    cell: (invoice) => <MoneyText value={invoice.totalAmount} />,
  },
  {
    key: "status",
    header: "Trạng thái",
    width: "148px",
    cell: (invoice) => (
      <StatusBadge domain="subscription_invoice" status={invoice.status} />
    ),
  },
  {
    key: "dueDate",
    header: "Hạn",
    width: "108px",
    cell: (invoice) => (
      <DateTimeText
        value={invoice.dueDate}
        mode="date"
        className="text-xs text-muted-foreground"
      />
    ),
  },
  {
    key: "paidAt",
    header: "Đã trả lúc",
    width: "132px",
    cell: (invoice) =>
      invoice.paidAt === null ? (
        <span className="text-xs text-muted-foreground">—</span>
      ) : (
        <DateTimeText
          value={invoice.paidAt}
          className="text-xs text-muted-foreground"
        />
      ),
  },
];

export interface SubscriptionDetailSheetProps {
  subscriptionId: number;
  preview?: AdminSubscription;
  canReviewHouses: boolean;
  canViewUsers: boolean;
  onClose: () => void;
}

export function SubscriptionDetailSheet({
  subscriptionId,
  preview,
  canReviewHouses,
  canViewUsers,
  onClose,
}: SubscriptionDetailSheetProps) {
  const query = useQuery({
    queryKey: adminKeys.subscription(subscriptionId),
    queryFn: () => subscriptionApi.getAdmin(subscriptionId),
    retry: false,
  });
  const handledNotFoundRef = useRef(false);

  useEffect(() => {
    if (!query.isError || !isSubscriptionNotFoundError(query.error)) return;
    if (handledNotFoundRef.current) return;

    handledNotFoundRef.current = true;
    toast.error(SUBSCRIPTION_NOT_FOUND_MESSAGE);
    onClose();
  }, [onClose, query.error, query.isError]);

  const subscription = query.data ?? preview;
  const invoices = query.data?.invoices ?? [];
  const detailError =
    query.isError && !isSubscriptionNotFoundError(query.error)
      ? query.error
      : null;
  const loadingInvoices = query.isPending;

  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      width="xl"
      className="sm:max-w-[960px]"
      title={
        <span className="flex min-w-0 items-center gap-2">
          <Wallet
            className="size-4 shrink-0 text-primary"
            strokeWidth={1.9}
            aria-hidden
          />
          <span className="truncate">Chi tiết phí quản lý</span>
        </span>
      }
      description={
        subscription === undefined
          ? "Tổng quan và hóa đơn phí quản lý của nhà."
          : `${subscription.house?.name ?? `Nhà #${subscription.houseId}`} · ${subscription.landlord?.fullName ?? `Chủ trọ #${subscription.landlordId}`}`
      }
      footer={
        <>
          {subscription !== undefined ? (
            <Link
              to={`/subscription-invoices?houseId=${subscription.houseId}`}
              onClick={onClose}
              className="mr-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Xem tất cả hóa đơn của nhà
              <ArrowUpRight
                className="size-4 shrink-0"
                strokeWidth={1.9}
                aria-hidden
              />
            </Link>
          ) : null}
          <Button variant="outline" size="md" onClick={onClose}>
            Đóng
          </Button>
        </>
      }
    >
      {detailError !== null ? (
        <ErrorState
          title="Không thể tải chi tiết phí quản lý"
          error={detailError}
          onRetry={() => void query.refetch()}
        />
      ) : subscription === undefined ? (
        <DetailSkeleton />
      ) : (
        <div className="space-y-5">
          <SubscriptionOverview
            subscription={subscription}
            canReviewHouses={canReviewHouses}
            canViewUsers={canViewUsers}
          />

          <section aria-label="Hóa đơn phí quản lý" className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground">Hóa đơn</h3>
              {query.data !== undefined ? (
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
                  {invoices.length}
                </span>
              ) : null}
            </div>

            {loadingInvoices ? (
              <TableSkeleton rows={4} columns={6} />
            ) : invoices.length === 0 ? (
              <EmptyState
                compact
                icon={
                  <ReceiptText
                    className="size-4"
                    strokeWidth={1.8}
                    aria-hidden
                  />
                }
                title="Chưa có hóa đơn nào"
                description="Hóa đơn phí quản lý của nhà sẽ xuất hiện ở đây theo từng kỳ."
              />
            ) : (
              <DataTable
                columns={INVOICE_COLUMNS}
                rows={invoices}
                rowKey={(invoice) => invoice.id}
                ariaLabel="Danh sách hóa đơn phí quản lý của nhà"
              />
            )}
          </section>
        </div>
      )}
    </Sheet>
  );
}

function SubscriptionOverview({
  subscription,
  canReviewHouses,
  canViewUsers,
}: {
  subscription: AdminSubscription;
  canReviewHouses: boolean;
  canViewUsers: boolean;
}) {
  const overviewItems: KeyValueItem[] = [
    {
      label: "Kỳ hiện tại",
      value: (
        <PeriodRange
          start={subscription.currentPeriodStart}
          end={subscription.currentPeriodEnd}
          className="text-sm text-foreground"
        />
      ),
    },
    {
      label: "Hạn thanh toán kỳ",
      value: <DateTimeText value={subscription.nextDueDate} mode="date" />,
    },
    {
      label: "Cảnh báo trước",
      value: `${subscription.warnDaysBefore} ngày`,
    },
    {
      label: "Ân hạn",
      value: `${subscription.graceDays} ngày`,
    },
    {
      label: "Khóa lúc",
      value:
        subscription.lockedAt === null ? null : (
          <DateTimeText value={subscription.lockedAt} />
        ),
    },
  ];

  return (
    <section
      aria-label="Tổng quan phí quản lý"
      className="rounded-2xl border border-border bg-muted/25 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge domain="subscription" status={subscription.status} />
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 font-medium text-foreground">
            {subscription.house?.name ?? "Nhà"}
            <EntityLink
              to={`/houses/${subscription.houseId}`}
              enabled={canReviewHouses}
              ariaLabel={`Xem nhà #${subscription.houseId}`}
            >
              #{subscription.houseId}
            </EntityLink>
          </span>
          <span aria-hidden>·</span>
          <span className="inline-flex items-center gap-1 font-medium text-foreground">
            {subscription.landlord?.fullName ?? "Chủ trọ"}
            <EntityLink
              to={`/users/${subscription.landlordId}`}
              enabled={canViewUsers}
              ariaLabel={`Xem chủ trọ #${subscription.landlordId}`}
            >
              #{subscription.landlordId}
            </EntityLink>
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <SummaryMetric label="Phí mỗi tháng">
          <MoneyText
            value={subscription.monthlyAmount}
            className="text-lg font-semibold tracking-tight text-foreground"
          />
        </SummaryMetric>
        <SummaryMetric label="Giá mỗi phòng">
          <MoneyText
            value={subscription.pricePerRoom}
            className="text-foreground"
          />
        </SummaryMetric>
        <SummaryMetric label="Số phòng">
          <span className="text-base font-semibold text-foreground tabular-nums">
            {subscription.roomCount}
          </span>
        </SummaryMetric>
      </div>

      <div className="mt-4 border-t border-border/70 pt-4">
        <KeyValueList
          items={overviewItems}
          columns={2}
          className="gap-y-3"
        />
      </div>
    </section>
  );
}

function SummaryMetric({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card px-3.5 py-3">
      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-5">
      <span className="sr-only">Đang tải chi tiết phí quản lý…</span>
      <div className="rounded-2xl border border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Skeleton rounded="full" className="h-5 w-24" />
          <Skeleton className="h-3 w-40" />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Skeleton rounded="lg" className="h-[68px] w-full" />
          <Skeleton rounded="lg" className="h-[68px] w-full" />
          <Skeleton rounded="lg" className="h-[68px] w-full" />
        </div>
        <Skeleton rounded="lg" className="mt-4 h-24 w-full" />
      </div>
      <div className="space-y-2.5">
        <Skeleton className="h-4 w-24" />
        <TableSkeleton rows={4} columns={6} />
      </div>
    </div>
  );
}
