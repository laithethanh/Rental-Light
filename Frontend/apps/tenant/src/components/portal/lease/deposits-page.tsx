"use client";

import { Clock, Inbox, MapPin, RefreshCw, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  DEPOSIT_STATUSES,
  type Deposit,
  type DepositStatus,
} from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { getActionErrorMessage } from "@/lib/errors";
import { EmptyState } from "@/components/data/empty-state";
import { LoadMore } from "@/components/data/load-more";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { StatusBadge } from "@/components/data/status-badge";
import { Alert } from "@/components/feedback/alert";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { PageHeader } from "@/components/layout/page-header";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { useCancelDeposit } from "@/components/portal/lease/mutations";
import { useDeposits } from "@/components/portal/lease/queries";
import { StatusFilter } from "@/components/portal/lease/status-filter";
import { DepositCountdown } from "@/components/portal/lease/countdown";
import { DepositDetailDialog } from "@/components/portal/lease/deposit-detail-dialog";
import { DepositPaymentDialog } from "@/components/portal/lease/deposit-payment-dialog";
import {
  formatDateTime,
  formatMoney,
  getStatusMeta,
  isPastMoment,
} from "@/lib/format";

const STATUS_OPTIONS = [
  { value: "", label: "Tất cả trạng thái" },
  ...DEPOSIT_STATUSES.map((status) => ({
    value: status,
    label: getStatusMeta("deposit", status).label,
  })),
];

const toStatus = (value: string): DepositStatus | undefined =>
  value === ""
    ? undefined
    : (DEPOSIT_STATUSES as readonly string[]).includes(value)
      ? (value as DepositStatus)
      : undefined;

export function DepositsPage() {
  const [statusValue, setStatusValue] = useState("");
  const status = toStatus(statusValue);
  const query = useDeposits(status);
  const { toast } = useToast();
  const cancelDeposit = useCancelDeposit();
  const [detailId, setDetailId] = useState<number | null>(null);
  const [paymentId, setPaymentId] = useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Deposit | null>(null);

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  );

  const confirmCancel = async () => {
    if (cancelTarget === null) {
      return;
    }

    try {
      await cancelDeposit.mutateAsync(cancelTarget.id);
      toast({
        title: "Đã huỷ khoản cọc",
        description: "Khoản cọc không còn giữ phòng cho bạn nữa.",
        variant: "success",
      });
      setCancelTarget(null);
      setDetailId(null);
    } catch (error) {
      toast({
        title: "Không thể huỷ khoản cọc",
        description: getActionErrorMessage(
          error,
          "Không thể huỷ khoản cọc",
          "khoản cọc",
        ),
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tiền cọc"
        description="Quản lý các khoản cọc giữ phòng và trạng thái thanh toán của bạn."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {query.data === undefined
            ? "Đang tải…"
            : `Đã hiển thị ${items.length} khoản cọc${query.hasNextPage ? " · còn nữa, bấm “Tải thêm” bên dưới" : ""}`}
        </p>
        <StatusFilter
          id="deposit-status"
          label="Lọc khoản cọc theo trạng thái"
          value={statusValue}
          options={STATUS_OPTIONS}
          onChange={setStatusValue}
        />
      </div>

      {query.isPending ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 3 }).map((_, index) => (
            <SkeletonCard key={index} variant="row" />
          ))}
        </div>
      ) : query.isError ? (
        <Alert variant="destructive" title="Không tải được khoản cọc">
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
          icon={<Inbox className="size-6" aria-hidden />}
          title="Bạn chưa có khoản cọc nào"
          description="Khi bạn đặt cọc giữ phòng, khoản cọc sẽ xuất hiện tại đây để theo dõi."
          action={
            <Button nativeButton={false} render={<Link href="/tin-dang" />}>
              Tìm phòng ngay
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <ul className="space-y-3">
            {items.map((deposit) => (
              <DepositCard
                key={deposit.id}
                deposit={deposit}
                onOpen={() => setDetailId(deposit.id)}
                onPay={() => setPaymentId(deposit.id)}
                onCancel={() => setCancelTarget(deposit)}
              />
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

      {detailId !== null && (
        <DepositDetailDialog
          depositId={detailId}
          onClose={() => setDetailId(null)}
          onPay={(deposit) => {
            setDetailId(null);
            setPaymentId(deposit.id);
          }}
          onRequestCancel={(deposit) => {
            setDetailId(null);
            setCancelTarget(deposit);
          }}
        />
      )}

      {paymentId !== null && (
        <DepositPaymentDialog
          depositId={paymentId}
          onClose={() => setPaymentId(null)}
          onSubmitted={() => {
            void query.refetch();
          }}
        />
      )}

      <ConfirmDialog
        open={cancelTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCancelTarget(null);
          }
        }}
        title="Huỷ khoản cọc?"
        description="Phòng sẽ không còn được giữ cho bạn và chủ trọ có thể cho người khác thuê. Thao tác không thể hoàn tác."
        confirmLabel="Huỷ cọc"
        cancelLabel="Giữ lại"
        destructive
        loading={cancelDeposit.isPending}
        onConfirm={() => {
          void confirmCancel();
        }}
      />
    </div>
  );
}

function DepositCard({
  deposit,
  onOpen,
  onPay,
  onCancel,
}: {
  deposit: Deposit;
  onOpen: () => void;
  onPay: () => void;
  onCancel: () => void;
}) {
  const isPending = deposit.status === "pending";
  const expired = isPastMoment(deposit.expiredAt);
  const displayStatus = isPending && expired ? "expired" : deposit.status;
  const activePayment = isPending && !expired ? deposit.activePayment : null;
  const awaitingConfirmation = activePayment !== null;

  return (
    <li>
      <article className="rounded-2xl border border-border bg-surface-raised p-4 shadow-card transition-shadow hover:shadow-pop sm:p-5">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <Wallet className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-foreground">
                Phòng {deposit.room.roomNumber} — {deposit.room.house.name}
              </h2>
              {awaitingConfirmation ? (
                <StatusBadge
                  domain="payment"
                  status="awaiting_confirmation"
                  withDot
                />
              ) : (
                <StatusBadge domain="deposit" status={displayStatus} />
              )}
            </div>
            {awaitingConfirmation && (
              <p className="mt-1 text-xs font-medium text-status-indigo-fg">
                Đã báo thanh toán – chờ xác nhận
              </p>
            )}
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {deposit.room.house.address}
            </p>

            <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs text-muted-foreground">Tiền cọc</p>
                <p className="text-lg font-extrabold tracking-tight text-foreground">
                  {formatMoney(deposit.amount)}
                </p>
              </div>
              {awaitingConfirmation ? (
                <span className="text-xs text-muted-foreground">
                  Chờ chủ trọ xác nhận thanh toán
                </span>
              ) : isPending && !expired ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-status-yellow-bg px-2.5 py-1 text-xs font-semibold text-status-yellow-fg">
                  <Clock className="size-3.5" aria-hidden />
                  <DepositCountdown expiredAt={deposit.expiredAt} />
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">
                  Tạo lúc {formatDateTime(deposit.createdAt)}
                </span>
              )}
            </div>

            <p className="mt-2 text-xs text-muted-foreground">
              Mã cọc <span className="font-medium">{deposit.depositCode}</span>
              {activePayment !== null && (
                <>
                  {" "}
                  · Giao dịch{" "}
                  <span className="font-medium">{activePayment.paymentCode}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          {awaitingConfirmation ? (
            <Button size="lg" className="h-9" onClick={onOpen}>
              Xem trạng thái
            </Button>
          ) : (
            <>
              <Button variant="outline" size="lg" className="h-9" onClick={onOpen}>
                Xem chi tiết
              </Button>
              {isPending && !expired && deposit.allowDirectPayment && (
                <Button size="lg" className="h-9" onClick={onPay}>
                  Thanh toán cọc
                </Button>
              )}
              {isPending && (
                <Button
                  variant="destructive"
                  size="lg"
                  className="h-9"
                  onClick={onCancel}
                >
                  Huỷ cọc
                </Button>
              )}
            </>
          )}
        </div>
      </article>
    </li>
  );
}
