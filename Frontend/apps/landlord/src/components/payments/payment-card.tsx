import type { Payment } from "@repo/types";
import { formatDateTime } from "@repo/formatters";
import { Button } from "@repo/ui";
import { ChevronRight, Paperclip, ReceiptText } from "lucide-react";
import { PAYMENT_TONE, paymentTargetLabel } from "../../lib/payments";
import { MoneyText } from "../ui/money-text";
import { PaymentMethodBadge, PaymentStatusBadge } from "./payment-badges";
import { PaymentProof } from "./payment-proof";

export interface PaymentCardProps {
  payment: Payment;
  onOpen: (payment: Payment) => void;
  onConfirm?: (payment: Payment) => void;
  onReject?: (payment: Payment) => void;
  confirmLoading?: boolean;
}

export function PaymentCard({
  payment,
  onOpen,
  onConfirm,
  onReject,
  confirmLoading = false,
}: PaymentCardProps) {
  const awaiting = payment.status === "awaiting_confirmation";

  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-colors hover:border-border/80">
      <button
        type="button"
        onClick={() => onOpen(payment)}
        className="block w-full px-4 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-foreground">
                {payment.paymentCode}
              </span>
              <PaymentStatusBadge status={payment.status} />
              {payment.proofImageMediaId !== null ? (
                <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground">
                  <Paperclip className="size-3" aria-hidden />
                  Chứng từ
                </span>
              ) : null}
            </div>
            <p className="mt-1 truncate text-sm text-muted-foreground">
              {payment.payer.fullName}
              {payment.room !== null ? ` · Phòng ${payment.room.roomNumber}` : ""}
            </p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
              <ReceiptText className="size-3.5 shrink-0" aria-hidden />
              {paymentTargetLabel(payment)}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <MoneyText
              value={payment.amount}
              tone={PAYMENT_TONE[payment.status]}
              className="block text-base font-semibold"
            />
            <span className="mt-0.5 block text-[11px] text-muted-foreground">
              {payment.paidAt !== null
                ? formatDateTime(payment.paidAt)
                : formatDateTime(payment.createdAt)}
            </span>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <PaymentMethodBadge method={payment.method} />
          <span className="inline-flex items-center gap-0.5 text-xs font-medium text-primary">
            Chi tiết
            <ChevronRight className="size-3.5" aria-hidden />
          </span>
        </div>
      </button>

      {awaiting && (onConfirm !== undefined || onReject !== undefined) ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-4 py-2.5">
          {payment.proofImageMediaId !== null ||
          (payment.proofImageUrl !== null &&
            payment.proofImageUrl.trim() !== "") ? (
            <PaymentProof
              payment={payment}
              compact
              thumbClassName="size-11"
            />
          ) : (
            <span className="text-xs text-muted-foreground">
              Chờ bạn kiểm tra
            </span>
          )}
          <div className="flex items-center gap-2">
            {onReject !== undefined ? (
              <Button
                variant="outline"
                size="sm"
                className="text-destructive"
                onClick={() => onReject(payment)}
                disabled={confirmLoading}
              >
                Từ chối
              </Button>
            ) : null}
            {onConfirm !== undefined ? (
              <Button
                size="sm"
                loading={confirmLoading}
                onClick={() => onConfirm(payment)}
              >
                Xác nhận
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </article>
  );
}
