"use client";

import {
  ArrowLeft,
  CalendarClock,
  CreditCard,
  ImageIcon,
  ReceiptText,
  RefreshCw,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { Payment } from "@repo/types";
import { getApiErrorMessage, toApiError } from "@repo/api-client";
import { getActionErrorMessage } from "@/lib/errors";
import { Money } from "@/components/data/money";
import { StatusBadge } from "@/components/data/status-badge";
import { EmptyState } from "@/components/data/empty-state";
import { Alert } from "@/components/feedback/alert";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers/toast-provider";
import { useCancelPayment } from "./mutations";
import { methodLabel } from "./labels";
import { usePaymentDetail, usePaymentReceipt } from "./queries";
import { formatDateTime } from "@/lib/format";

function DetailSkeleton() {
  return (
    <div aria-hidden className="space-y-5">
      <div className="space-y-3 pb-2">
        <div className="h-4 w-40 animate-pulse rounded bg-muted" />
        <div className="h-8 w-64 animate-pulse rounded bg-muted" />
      </div>
      <div className="h-32 animate-pulse rounded-2xl border border-border bg-surface-raised" />
      <div className="h-56 animate-pulse rounded-2xl border border-border bg-surface-raised" />
    </div>
  );
}

export function PaymentDetailPage({ paymentId }: { paymentId: number }) {
  const validId = Number.isFinite(paymentId) ? paymentId : null;
  const query = usePaymentDetail(validId);
  const [showReceipt, setShowReceipt] = useState(false);
  const receiptQuery = usePaymentReceipt(validId, showReceipt);
  const cancelPayment = useCancelPayment();
  const { toast } = useToast();
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (query.isPending) {
    return <DetailSkeleton />;
  }

  if (query.isError) {
    const status = toApiError(query.error).status;

    if (status === 404) {
      return (
        <EmptyState
          icon={<ReceiptText className="size-6" aria-hidden />}
          title="Không tìm thấy giao dịch"
          description="Giao dịch này không tồn tại hoặc bạn không có quyền xem."
          action={
            <Button
              nativeButton={false}
              render={<Link href="/tai-khoan/hoa-don" />}
              className="gap-1.5"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Về danh sách hóa đơn
            </Button>
          }
        />
      );
    }

    return (
      <Alert variant="destructive" title="Không tải được giao dịch">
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
    );
  }

  const payment = query.data;
  const relatedHref =
    payment.billId !== null
      ? `/tai-khoan/hoa-don/${payment.billId}`
      : payment.depositId !== null
        ? "/tai-khoan/coc"
        : null;
  const targetBill = payment.bill;
  const targetDeposit = payment.deposit;
  const canCancel =
    payment.status === "pending" || payment.status === "awaiting_confirmation";
  const canShowReceipt =
    payment.status === "success" || payment.status === "refunded";

  const handleCancel = async () => {
    try {
      await cancelPayment.mutateAsync(payment.id);
      toast({
        title: "Đã huỷ giao dịch",
        description: "Giao dịch không còn chờ xác nhận. Bạn có thể tạo lại.",
        variant: "success",
      });
      setConfirmCancel(false);
      void query.refetch();
    } catch (error) {
      toast({
        title: "Không thể huỷ giao dịch",
        description: getActionErrorMessage(
          error,
          "Không thể huỷ giao dịch",
          "giao dịch",
        ),
        variant: "error",
      });
    }
  };

  const breadcrumbItems = [
    targetBill !== null
      ? { label: "Hóa đơn", href: "/tai-khoan/hoa-don" }
      : { label: "Tiền cọc", href: "/tai-khoan/coc" },
    { label: payment.paymentCode },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={<Breadcrumb items={breadcrumbItems} />}
        title={`Thanh toán ${payment.paymentCode}`}
        description={
          targetBill !== null
            ? `Hóa đơn ${targetBill.billCode}`
            : targetDeposit !== null
              ? `Khoản cọc ${targetDeposit.depositCode}`
              : "Giao dịch thanh toán"
        }
        actions={<StatusBadge domain="payment" status={payment.status} withDot />}
      />

      <section className="rounded-2xl border border-border bg-surface-raised p-4 shadow-card sm:p-5">
        <p className="text-sm text-muted-foreground">Số tiền</p>
        <Money
          value={payment.amount}
          className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl"
        />
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <CreditCard className="size-4" aria-hidden />
            {methodLabel(payment.method)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarClock className="size-4" aria-hidden />
            {formatDateTime(payment.createdAt)}
          </span>
        </p>
      </section>

      <StatusNotice payment={payment} />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-surface-raised shadow-card">
          <div className="border-b border-border/70 px-4 py-3.5">
            <h2 className="text-h3 font-bold text-foreground">Chi tiết giao dịch</h2>
          </div>
          <dl className="space-y-2.5 px-4 py-4 text-sm">
            <InfoRow label="Mã giao dịch" value={payment.paymentCode} />
            <InfoRow label="Trạng thái">
              <StatusBadge domain="payment" status={payment.status} />
            </InfoRow>
            <InfoRow label="Nội dung chuyển khoản">
              {payment.transferContent ?? "—"}
            </InfoRow>
            <InfoRow
              label="Phòng"
              value={
                payment.room !== null
                  ? `${payment.room.roomNumber}${
                      payment.room.house !== null
                        ? ` · ${payment.room.house.name}`
                        : ""
                    }`
                  : "—"
              }
            />
            <InfoRow
              label="Thời điểm tạo"
              value={formatDateTime(payment.createdAt)}
            />
            <InfoRow
              label="Đã thanh toán lúc"
              value={formatDateTime(payment.paidAt)}
            />
            <InfoRow
              label="Xác nhận lúc"
              value={formatDateTime(payment.confirmedAt)}
            />
            {relatedHref !== null && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <dt className="text-muted-foreground">Liên quan</dt>
                <dd>
                  <Link
                    href={relatedHref}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {targetBill !== null
                      ? `Hóa đơn ${targetBill.billCode}`
                      : targetDeposit !== null
                        ? `Khoản cọc ${targetDeposit.depositCode}`
                        : "Xem chi tiết"}
                  </Link>
                </dd>
              </div>
            )}
          </dl>

          <div className="flex flex-wrap gap-2 border-t border-border/70 px-4 py-3.5">
            {canShowReceipt && (
              <Button
                variant="outline"
                size="lg"
                className="h-9"
                onClick={() => setShowReceipt((value) => !value)}
              >
                <ReceiptText className="size-4" aria-hidden />
                {showReceipt ? "Ẩn biên nhận" : "Xem biên nhận"}
              </Button>
            )}
            {canCancel && (
              <Button
                variant="destructive"
                size="lg"
                className="h-9"
                onClick={() => setConfirmCancel(true)}
              >
                <XCircle className="size-4" aria-hidden />
                Huỷ giao dịch
              </Button>
            )}
          </div>
        </section>

        <div className="space-y-4">
          <ProofSection payment={payment} />
          {showReceipt && (
            <ReceiptSection
              loading={receiptQuery.isPending}
              error={receiptQuery.isError}
              errorMessage={getApiErrorMessage(
                receiptQuery.error,
                "Không tải được biên nhận thanh toán. Vui lòng thử lại.",
              )}
              receipt={receiptQuery.data}
              onRetry={() => {
                void receiptQuery.refetch();
              }}
            />
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmCancel(false);
          }
        }}
        title="Huỷ giao dịch thanh toán?"
        description="Giao dịch sẽ không còn chờ chủ trọ xác nhận. Chỉ huỷ khi bạn chưa chuyển khoản hoặc đã chuyển nhầm."
        confirmLabel="Huỷ giao dịch"
        cancelLabel="Giữ lại"
        destructive
        loading={cancelPayment.isPending}
        onConfirm={() => {
          void handleCancel();
        }}
      />
    </div>
  );
}

function StatusNotice({ payment }: { payment: Payment }) {
  if (payment.status === "awaiting_confirmation") {
    return (
      <Alert variant="info" title="Đã báo chuyển khoản, chờ chủ nhà xác nhận">
        Chủ trọ sẽ kiểm tra chứng từ và xác nhận giao dịch trong thời gian sớm
        nhất. Bạn không cần thanh toán lại.
      </Alert>
    );
  }

  if (payment.status === "pending") {
    return (
      <Alert variant="warning" title="Giao dịch chưa hoàn tất">
        Giao dịch đang chờ xử lý. Nếu bạn chưa chuyển khoản, hãy hoàn tất hoặc
        huỷ giao dịch này.
      </Alert>
    );
  }

  if (payment.status === "failed") {
    return (
      <Alert variant="destructive" title="Giao dịch không được chấp nhận">
        {payment.rejectReason ?? "Chủ trọ đã từ chối giao dịch này."}
      </Alert>
    );
  }

  if (payment.status === "success") {
    return (
      <Alert variant="success" title="Thanh toán thành công">
        Giao dịch đã được xác nhận. Bạn có thể xem lại biên nhận bên dưới.
      </Alert>
    );
  }

  return null;
}

function ProofSection({ payment }: { payment: Payment }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5">
        <h2 className="text-h3 font-bold text-foreground">Ảnh chứng từ</h2>
        <ImageIcon className="size-4 text-muted-foreground" aria-hidden />
      </div>
      {payment.proofImageUrl === null ? (
        <p className="px-4 py-4 text-sm text-muted-foreground">
          Không có ảnh chứng từ cho giao dịch này.
        </p>
      ) : (
        <div className="p-4">
          <a
            href={payment.proofImageUrl}
            target="_blank"
            rel="noreferrer"
            className="block overflow-hidden rounded-xl border border-border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={payment.proofImageUrl}
              alt="Ảnh chứng từ chuyển khoản"
              className="max-h-80 w-full object-contain"
            />
          </a>
        </div>
      )}
    </section>
  );
}

function ReceiptSection({
  loading,
  error,
  errorMessage,
  receipt,
  onRetry,
}: {
  loading: boolean;
  error: boolean;
  errorMessage: string;
  receipt: ReturnType<typeof usePaymentReceipt>["data"];
  onRetry: () => void;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5">
        <h2 className="text-h3 font-bold text-foreground">Biên nhận</h2>
        <ReceiptText className="size-4 text-muted-foreground" aria-hidden />
      </div>

      {loading ? (
        <div className="space-y-2 px-4 py-4" aria-hidden>
          <div className="h-3.5 w-2/3 animate-pulse rounded bg-muted" />
          <div className="h-3.5 w-1/2 animate-pulse rounded bg-muted" />
          <div className="h-3.5 w-3/4 animate-pulse rounded bg-muted" />
        </div>
      ) : error ? (
        <div className="px-4 py-4 text-sm text-muted-foreground">
          <p>{errorMessage}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
            <RefreshCw className="size-3.5" aria-hidden />
            Thử lại
          </Button>
        </div>
      ) : receipt === undefined ? (
        <p className="px-4 py-4 text-sm text-muted-foreground">
          Chưa có biên nhận.
        </p>
      ) : (
        <dl className="space-y-2.5 px-4 py-4 text-sm">
          <InfoRow label="Mã giao dịch" value={receipt.paymentCode} />
          <InfoRow label="Số tiền">
            <Money value={receipt.amount} className="font-semibold" />
          </InfoRow>
          <InfoRow label="Phương thức" value={methodLabel(receipt.method)} />
          <InfoRow
            label="Người trả"
            value={receipt.payer.fullName}
          />
          <InfoRow label="Phòng" value={receipt.room?.roomNumber ?? "—"} />
          <InfoRow
            label="Thanh toán lúc"
            value={formatDateTime(receipt.paidAt ?? receipt.confirmedAt)}
          />
          {receipt.allocations.length > 0 && (
            <div className="space-y-1.5 border-t border-border/70 pt-2.5">
              <p className="text-xs font-medium text-muted-foreground">
                Phân bổ
              </p>
              {receipt.allocations.map((allocation) => (
                <div
                  key={allocation.id}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="text-muted-foreground">
                    {allocation.billCode}
                  </span>
                  <Money value={allocation.amount} className="font-medium" />
                </div>
              ))}
            </div>
          )}
        </dl>
      )}
    </section>
  );
}

function InfoRow({
  label,
  value,
  children,
}: {
  label: string;
  value?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-foreground">
        {children ?? value ?? "—"}
      </dd>
    </div>
  );
}
