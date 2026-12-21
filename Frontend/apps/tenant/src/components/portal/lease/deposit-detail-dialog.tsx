"use client";

import { Dialog } from "@base-ui/react/dialog";
import {
  Clock,
  RefreshCw,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import type { DepositDetail, DepositStatus } from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { InfoRow } from "@/components/data/info-row";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { StatusBadge } from "@/components/data/status-badge";
import { Alert } from "@/components/feedback/alert";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime, formatMoney, isPastMoment } from "@/lib/format";
import { BankTransferInfo } from "./bank-transfer-info";
import { DepositCountdown } from "./countdown";
import { useDepositDetail } from "./queries";

const isActivePaymentStatus = (status: string): boolean =>
  status === "awaiting_confirmation" || status === "pending";

const TRANSFER_METHOD_LABELS: Record<string, string> = {
  cash: "Tiền mặt",
  bank_transfer: "Chuyển khoản",
};

const transferMethodLabel = (method: string): string =>
  TRANSFER_METHOD_LABELS[method] ?? method;

const statusNotice = (
  status: DepositStatus,
): { variant: "success" | "info" | "warning" | "destructive"; title: string; body: string } | null => {
  switch (status) {
    case "held":
      return {
        variant: "success",
        title: "Đã xác nhận giữ phòng",
        body: "Chủ trọ đã nhận được tiền cọc. Phòng đang được giữ cho bạn để tiến tới ký hợp đồng.",
      };
    case "converted":
      return {
        variant: "success",
        title: "Đã chuyển thành hợp đồng",
        body: "Khoản cọc này đã được chuyển sang hợp đồng thuê đang hiệu lực.",
      };
    case "refunded":
      return {
        variant: "success",
        title: "Đã hoàn cọc",
        body: "Chủ trọ đã hoàn lại khoản cọc theo thoả thuận.",
      };
    case "forfeited":
      return {
        variant: "destructive",
        title: "Đã mất cọc",
        body: "Khoản cọc đã bị tịch thu theo thoả thuận với chủ trọ.",
      };
    case "expired":
      return {
        variant: "warning",
        title: "Đã hết hạn giữ phòng",
        body: "Bạn chưa thanh toán trong thời hạn giữ phòng nên khoản cọc đã hết hiệu lực.",
      };
    case "canceled":
      return {
        variant: "info",
        title: "Khoản cọc đã bị huỷ",
        body: "Bạn có thể đặt cọc lại nếu phòng vẫn còn trống.",
      };
    default:
      return null;
  }
};

interface DepositDetailDialogProps {
  depositId: number;
  onClose: () => void;
  onPay: (deposit: DepositDetail) => void;
  onRequestCancel: (deposit: DepositDetail) => void;
}

export function DepositDetailDialog({
  depositId,
  onClose,
  onPay,
  onRequestCancel,
}: DepositDetailDialogProps) {
  const query = useDepositDetail(depositId);
  const deposit = query.data;

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-dialog bg-surface-overlay backdrop-blur-sm" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-dialog max-h-[92dvh] overflow-y-auto rounded-t-2xl border border-border bg-surface-raised p-5 shadow-pop outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[88dvh] sm:w-[32rem] sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-h3 font-bold text-foreground">
                Chi tiết cọc
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                {deposit === undefined
                  ? "Đang tải thông tin khoản cọc…"
                  : `Mã cọc ${deposit.depositCode}`}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Đóng"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>

          {query.isPending ? (
            <div className="space-y-3" aria-hidden>
              <SkeletonCard variant="row" />
              <SkeletonCard variant="row" />
            </div>
          ) : query.isError ? (
            <Alert variant="destructive" title="Không tải được khoản cọc">
              <p>
                {getApiErrorMessage(
                  query.error,
                  "Không tải được thông tin khoản cọc. Vui lòng thử lại.",
                )}
              </p>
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
          ) : deposit === undefined ? (
            <Alert variant="info" title="Không tìm thấy khoản cọc">
              Khoản cọc này không tồn tại hoặc bạn không có quyền xem.
            </Alert>
          ) : (
            <DepositDetailContent
              deposit={deposit}
              onPay={onPay}
              onRequestCancel={onRequestCancel}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DepositDetailContent({
  deposit,
  onPay,
  onRequestCancel,
}: {
  deposit: DepositDetail;
  onPay: (deposit: DepositDetail) => void;
  onRequestCancel: (deposit: DepositDetail) => void;
}) {
  const isPending = deposit.status === "pending";
  const isExpired = isPastMoment(deposit.expiredAt);
  const displayStatus: DepositStatus =
    isPending && isExpired ? "expired" : deposit.status;
  const activePayment =
    deposit.payments.find((payment) => isActivePaymentStatus(payment.status)) ??
    null;
  const canPay =
    isPending &&
    !isExpired &&
    deposit.allowDirectPayment &&
    deposit.paymentInstruction !== null &&
    activePayment === null;
  const notice = statusNotice(displayStatus);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-sunken px-3.5 py-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Phòng</p>
          <p className="text-sm font-bold text-foreground">
            {deposit.room.roomNumber} · {deposit.room.house.name}
          </p>
        </div>
        <StatusBadge domain="deposit" status={displayStatus} withDot />
      </div>

      <div className="rounded-xl border border-border p-3.5">
        <div className="flex items-end justify-between gap-3 border-b border-border/60 pb-2.5">
          <span className="text-sm text-muted-foreground">Tiền cọc</span>
          <span className="text-xl font-extrabold tracking-tight text-foreground">
            {formatMoney(deposit.amount)}
          </span>
        </div>
        <InfoRow label="Mã cọc" value={deposit.depositCode} />
        <InfoRow label="Ngày tạo" value={formatDateTime(deposit.createdAt)} />
        <InfoRow
          label="Hạn giữ phòng"
          value={
            isPending && !isExpired ? (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5 text-status-yellow-fg" aria-hidden />
                <DepositCountdown expiredAt={deposit.expiredAt} />
              </span>
            ) : (
              formatDateTime(deposit.expiredAt)
            )
          }
        />
        {deposit.refundedAt !== null && (
          <InfoRow label="Ngày hoàn cọc" value={formatDate(deposit.refundedAt)} />
        )}
        {deposit.refundAmount !== "0.00" && (
          <InfoRow label="Đã hoàn" value={formatMoney(deposit.refundAmount)} />
        )}
        {deposit.forfeitedAmount !== "0.00" && (
          <InfoRow
            label="Tịch thu"
            value={
              <span className="text-status-red-fg">
                {formatMoney(deposit.forfeitedAmount)}
              </span>
            }
          />
        )}
      </div>

      {notice !== null && (
        <Alert variant={notice.variant} title={notice.title}>
          {notice.body}
        </Alert>
      )}

      {deposit.refundReason !== null && deposit.refundReason.trim() !== "" && (
        <div className="rounded-xl bg-muted/60 p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Ghi chú hoàn cọc
          </p>
          <p className="mt-1 text-sm text-foreground">{deposit.refundReason}</p>
        </div>
      )}

      {activePayment !== null && (
        <Alert variant="info" title="Đang chờ chủ trọ xác nhận">
          <p>
            Bạn đã báo thanh toán {formatMoney(activePayment.amount)} cho khoản cọc
            này (giao dịch{" "}
            <span className="font-semibold">{activePayment.paymentCode}</span>).
            Vui lòng chờ chủ trọ kiểm tra và xác nhận.
          </p>
          <p className="mt-2">
            <Link
              href={`/tai-khoan/thanh-toan/${activePayment.id}`}
              className="font-semibold underline underline-offset-4"
            >
              Xem trạng thái giao dịch
            </Link>
          </p>
        </Alert>
      )}

      {deposit.contractId !== null && (
        <Link
          href={`/tai-khoan/hop-dong/${deposit.contractId}`}
          className="inline-flex w-full items-center justify-center rounded-xl border border-border bg-surface-raised px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-muted"
        >
          Xem hợp đồng liên quan
        </Link>
      )}

      {isPending && deposit.paymentInstruction !== null && activePayment === null && (
        <BankTransferInfo instruction={deposit.paymentInstruction} />
      )}

      {isPending && deposit.paymentInstruction === null && activePayment === null && (
        deposit.allowDirectPayment ? (
          <Alert variant="warning" title="Chưa có thông tin nhận tiền">
            Chủ trọ chưa cấu hình tài khoản nhận cọc. Vui lòng liên hệ chủ trọ để
            được hướng dẫn thanh toán.
          </Alert>
        ) : (
          <Alert variant="warning" title="Chủ trọ đang tắt thanh toán trực tiếp">
            Toà nhà này hiện chưa nhận thanh toán cọc qua hệ thống. Vui lòng liên
            hệ chủ trọ để được hướng dẫn.
          </Alert>
        )
      )}

      {deposit.refundTransfers.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Hoàn cọc
          </p>
          <ul className="divide-y divide-border/60 rounded-xl border border-border">
            {deposit.refundTransfers.map((transfer) => (
              <li key={transfer.id} className="space-y-1 px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold tabular-nums text-foreground">
                      {formatMoney(transfer.amount)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {transferMethodLabel(transfer.transferMethod)} ·{" "}
                      {formatDateTime(transfer.createdAt)}
                    </p>
                  </div>
                  <StatusBadge
                    domain="refund_transfer"
                    status={transfer.status}
                  />
                </div>
                {transfer.confirmedAt !== null && (
                  <p className="text-xs text-muted-foreground">
                    Xác nhận lúc {formatDateTime(transfer.confirmedAt)}
                  </p>
                )}
                {transfer.transferCode !== null &&
                  transfer.transferCode.trim() !== "" && (
                    <p className="text-xs text-muted-foreground">
                      Mã giao dịch: {transfer.transferCode}
                    </p>
                  )}
                {transfer.receiverAccount !== null &&
                  transfer.receiverAccount.trim() !== "" && (
                    <p className="break-words text-xs text-muted-foreground">
                      Tài khoản nhận: {transfer.receiverAccount}
                    </p>
                  )}
                {transfer.note !== null && transfer.note.trim() !== "" && (
                  <p className="break-words text-xs text-foreground">
                    Ghi chú: {transfer.note}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {deposit.payments.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Thanh toán liên quan
          </p>
          <ul className="divide-y divide-border/60 rounded-xl border border-border">
            {deposit.payments.map((payment) => (
              <li
                key={payment.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <Link
                    href={`/tai-khoan/thanh-toan/${payment.id}`}
                    className="truncate text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {payment.paymentCode}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(payment.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums text-foreground">
                    {formatMoney(payment.amount)}
                  </span>
                  <StatusBadge domain="payment" status={payment.status} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(canPay || isPending) && (
        <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
          {canPay && (
            <Button
              className="h-11 w-full sm:flex-1"
              onClick={() => onPay(deposit)}
            >
              <Wallet className="size-4" aria-hidden />
              Thanh toán cọc
            </Button>
          )}
          <Button
            variant="destructive"
            className="h-11 w-full sm:w-auto"
            onClick={() => onRequestCancel(deposit)}
          >
            Huỷ cọc
          </Button>
        </div>
      )}

      {isPending && isExpired && (
        <p className="text-center text-xs text-destructive">
          Khoản cọc đã quá hạn thanh toán nên không thể thanh toán tiếp.
        </p>
      )}
    </div>
  );
}
