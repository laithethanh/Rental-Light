import { Button, Modal } from "@repo/ui";
import { Info } from "lucide-react";
import { useEffect, useState } from "react";
import { getActionErrorMessage } from "../../lib/errors";
import { createIdempotencyKey } from "../../lib/idempotency";
import { MoneyText } from "../ui/money-text";

export interface DepositCashPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  depositCode: string;
  amount: string;
  tenantName: string;
  roomNumber: string;
  onSubmit: (idempotencyKey: string) => Promise<void>;
}

export function DepositCashPaymentDialog({
  open,
  onOpenChange,
  depositCode,
  amount,
  tenantName,
  roomNumber,
  onSubmit,
}: DepositCashPaymentDialogProps) {
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setIdempotencyKey(createIdempotencyKey());
      setError(undefined);
      setSubmitting(false);
    }
  }, [open]);

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(undefined);
    try {
      await onSubmit(idempotencyKey);
      onOpenChange(false);
    } catch (submitError) {
      setError(
        getActionErrorMessage(
          submitError,
          "Không thể ghi nhận tiền mặt cho cọc",
          "khoản cọc hoặc giao dịch liên quan",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!submitting) onOpenChange(next);
      }}
      closeOnBackdrop={!submitting}
      size="lg"
      title="Ghi nhận tiền mặt cho cọc?"
      description={`Cọc ${depositCode} của ${tenantName} · Phòng ${roomNumber}.`}
      footer={
        <>
          <Button
            variant="outline"
            size="md"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Hủy
          </Button>
          <Button
            size="md"
            loading={submitting}
            onClick={() => void handleSubmit()}
          >
            Xác nhận đã nhận tiền
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/[0.04] px-3.5 py-3">
          <span className="text-sm text-muted-foreground">Số tiền ghi nhận</span>
          <MoneyText
            value={amount}
            tone="deposit"
            className="text-base font-semibold"
          />
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-status-yellow-fg/25 bg-status-yellow-bg/50 px-3.5 py-3 text-status-yellow-fg">
          <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden />
          <div className="space-y-1 text-xs leading-relaxed">
            <p className="font-semibold">
              Chỉ xác nhận sau khi bạn đã nhận đủ tiền mặt từ khách.
            </p>
            <p className="opacity-90">
              Hệ thống ghi nhận toàn bộ tiền cọc và chuyển cọc sang trạng thái
              Đang giữ. Không thể ghi nhận một phần.
            </p>
          </div>
        </div>

        {error !== undefined ? (
          <p className="text-xs font-medium text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
