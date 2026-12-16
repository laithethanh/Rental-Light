import type { Payment } from "@repo/types";
import { formatMoney } from "@repo/formatters";
import { Button, Modal, Textarea } from "@repo/ui";
import { useEffect, useState } from "react";
import { paymentTargetLabel } from "../../lib/payments";

export interface RejectPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: Payment | null;
  loading?: boolean;
  onReject: (rejectReason: string) => Promise<void>;
}

export function RejectPaymentDialog({
  open,
  onOpenChange,
  payment,
  loading = false,
  onReject,
}: RejectPaymentDialogProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const busy = loading || submitting;

  useEffect(() => {
    if (open) {
      setReason("");
      setError(null);
    }
  }, [open, payment?.id]);

  const handleSubmit = async () => {
    if (busy) return;
    const trimmed = reason.trim();
    if (trimmed === "") {
      setError("Vui lòng nhập lý do từ chối.");
      return;
    }

    setSubmitting(true);
    try {
      await onReject(trimmed);
      onOpenChange(false);
    } catch {
      // Parent mutation surfaces the error toast; keep the dialog open.
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
      closeOnBackdrop={!busy}
      title="Từ chối thanh toán"
      description="Người thuê sẽ thấy giao dịch ở trạng thái thất bại kèm lý do bên dưới."
      footer={
        <>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Hủy
          </Button>
          <Button
            variant="destructive"
            loading={busy}
            onClick={() => void handleSubmit()}
          >
            Từ chối
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {payment !== null ? (
          <dl className="space-y-1.5 rounded-xl bg-muted/40 px-3 py-2.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Mã giao dịch</dt>
              <dd className="font-medium text-foreground">
                {payment.paymentCode}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Người trả</dt>
              <dd className="text-right text-foreground">
                {payment.payer.fullName}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Đích</dt>
              <dd className="text-right text-foreground">
                {paymentTargetLabel(payment)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Số tiền</dt>
              <dd className="font-semibold text-foreground">
                {formatMoney(payment.amount)}
              </dd>
            </div>
          </dl>
        ) : null}

        <Textarea
          label="Lý do từ chối"
          required
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            if (error !== null) setError(null);
          }}
          placeholder="Ví dụ: Chưa nhận được tiền hoặc chứng từ không hợp lệ."
          maxLength={500}
          error={error ?? undefined}
          disabled={busy}
        />
      </div>
    </Modal>
  );
}
