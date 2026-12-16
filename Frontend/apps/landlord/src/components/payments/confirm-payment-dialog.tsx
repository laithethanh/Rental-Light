import type { Payment } from "@repo/types";
import { formatMoney } from "@repo/formatters";
import { ConfirmDialog } from "@repo/ui";
import { paymentTargetLabel } from "../../lib/payments";

export interface ConfirmPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: Payment | null;
  loading?: boolean;
  onConfirm: () => Promise<void>;
}

export function ConfirmPaymentDialog({
  open,
  onOpenChange,
  payment,
  loading = false,
  onConfirm,
}: ConfirmPaymentDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Xác nhận thanh toán?"
      description="Sau khi xác nhận, hóa đơn hoặc tiền cọc sẽ được cập nhật theo số tiền giao dịch."
      confirmLabel="Xác nhận thanh toán"
      loading={loading}
      onConfirm={onConfirm}
    >
      {payment !== null ? (
        <dl className="space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">Mã giao dịch</dt>
            <dd className="font-medium text-foreground">
              {payment.paymentCode}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">Người trả</dt>
            <dd className="text-right font-medium text-foreground">
              {payment.payer.fullName}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">Đích thanh toán</dt>
            <dd className="text-right font-medium text-foreground">
              {paymentTargetLabel(payment)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-border pt-2">
            <dt className="text-muted-foreground">Số tiền</dt>
            <dd className="text-base font-semibold text-finance-received">
              {formatMoney(payment.amount)}
            </dd>
          </div>
          {payment.allocations.length > 0 ? (
            <div className="border-t border-border pt-2">
              <p className="mb-1 text-xs font-medium text-muted-foreground">
                Phân bổ
              </p>
              <ul className="space-y-1">
                {payment.allocations.map((allocation) => (
                  <li
                    key={`${allocation.billId}-${allocation.id}`}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-muted-foreground">
                      {allocation.billCode}
                    </span>
                    <span className="tabular-nums text-foreground">
                      {formatMoney(allocation.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </dl>
      ) : null}
    </ConfirmDialog>
  );
}
