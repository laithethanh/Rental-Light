import { Button, Modal, Textarea, TextField } from "@repo/ui";
import { TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { getActionErrorMessage } from "../../lib/errors";
import { addMoney, compareMoney, isMoneyInputValid, maxMoney, subMoney, sumMoney } from "../../lib/money";
import { toMoneyInput, sanitizeMoneyInput } from "../../lib/property";
import { MoneyText } from "../ui/money-text";

export interface ForfeitDepositValues {
  forfeitedAmount: string;
  refundReason: string;
}

export interface ForfeitDepositDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  depositCode: string;
  amount: string;
  forfeitedAmount: string;
  transfers: ReadonlyArray<{ amount: string; status: string }>;
  onSubmit: (values: ForfeitDepositValues) => Promise<void>;
}

const MAX_REASON_LENGTH = 500;

export function ForfeitDepositDialog({
  open,
  onOpenChange,
  depositCode,
  amount,
  forfeitedAmount,
  transfers,
  onSubmit,
}: ForfeitDepositDialogProps) {
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);
  const [confirmError, setConfirmError] = useState<string | undefined>(undefined);
  const [confirmFull, setConfirmFull] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const committed = sumMoney(
    transfers
      .filter((transfer) => transfer.status === "pending" || transfer.status === "success")
      .map((transfer) => transfer.amount),
  );
  const maxForfeit = maxMoney(
    subMoney(subMoney(amount, committed), forfeitedAmount),
    "0",
  );
  const hasCapacity = compareMoney(maxForfeit, 0) > 0;

  useEffect(() => {
    if (open) {
      setValue(hasCapacity ? toMoneyInput(maxForfeit) : "");
      setReason("");
      setError(undefined);
      setReasonError(undefined);
      setConfirmError(undefined);
      setConfirmFull(false);
      setSubmitting(false);
    }
  }, [open, hasCapacity, maxForfeit]);

  const safeValue = isMoneyInputValid(value) ? value : "0";
  const expectedRefund = maxMoney(
    subMoney(subMoney(amount, committed), addMoney(forfeitedAmount, safeValue)),
    "0",
  );
  const forfeitsEverything =
    isMoneyInputValid(value) && compareMoney(expectedRefund, 0) === 0;

  const handleSubmit = async () => {
    if (!hasCapacity) return;

    if (!isMoneyInputValid(value)) {
      setError("Số tiền tịch thu phải lớn hơn 0 và tối đa 2 chữ số thập phân.");
      return;
    }
    if (compareMoney(value, maxForfeit) > 0) {
      setError("Số tiền tịch thu vượt quá phần còn lại của cọc.");
      return;
    }
    if (reason.trim().length === 0) {
      setReasonError("Vui lòng nhập lý do tịch thu.");
      return;
    }
    if (forfeitsEverything && !confirmFull) {
      setConfirmError("Vui lòng xác nhận trước khi tịch thu toàn bộ cọc.");
      return;
    }

    setSubmitting(true);
    setError(undefined);
    setReasonError(undefined);
    setConfirmError(undefined);
    try {
      await onSubmit({ forfeitedAmount: value.trim(), refundReason: reason.trim() });
      onOpenChange(false);
    } catch (submitError) {
      setError(
        getActionErrorMessage(
          submitError,
          "Không thể tịch thu tiền cọc",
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
      title="Tịch thu tiền cọc"
      description={`Cọc ${depositCode}. Thao tác này ghi nhận phần cọc không hoàn lại cho khách.`}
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
            variant="destructive"
            size="md"
            loading={submitting}
            disabled={!hasCapacity}
            onClick={() => void handleSubmit()}
          >
            Xác nhận tịch thu
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-status-yellow-fg/25 bg-status-yellow-bg/50 px-3 py-2.5">
          <TriangleAlert
            className="mt-0.5 size-4 shrink-0 text-status-yellow-fg"
            strokeWidth={2}
            aria-hidden
          />
          <p className="text-xs leading-relaxed text-status-yellow-fg">
            Hãy đối chiếu với biên bản hoặc thỏa thuận trước khi tịch thu. Lý do sẽ
            được lưu lại trong nhật ký hoạt động.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
            <p className="text-[11px] text-muted-foreground uppercase">Tổng cọc</p>
            <MoneyText value={amount} className="mt-0.5 block text-sm" />
          </div>
          <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
            <p className="text-[11px] text-muted-foreground uppercase">
              Đã hoàn / đang hoàn
            </p>
            <MoneyText value={committed} tone="neutral" className="mt-0.5 block text-sm" />
          </div>
          <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
            <p className="text-[11px] text-muted-foreground uppercase">
              Đã tịch thu
            </p>
            <MoneyText value={forfeitedAmount} tone="overdue" className="mt-0.5 block text-sm" />
          </div>
          <div className="rounded-lg border border-primary/20 bg-primary/[0.04] px-3 py-2">
            <p className="text-[11px] text-muted-foreground uppercase">
              Có thể tịch thu
            </p>
            <MoneyText value={maxForfeit} tone="deposit" className="mt-0.5 block text-sm font-semibold" />
          </div>
        </div>

        <TextField
          label="Số tiền tịch thu"
          required
          value={value}
          onChange={(event) => {
            setValue(sanitizeMoneyInput(event.target.value));
            setConfirmFull(false);
            setConfirmError(undefined);
            if (error !== undefined) setError(undefined);
          }}
          error={error}
          inputMode="decimal"
          placeholder="0"
          disabled={submitting || !hasCapacity}
          hint={
            hasCapacity
              ? `Tối đa ${maxForfeit} đ`
              : "Cọc này không còn phần nào có thể tịch thu."
          }
          rightSlot={<span className="pr-2 text-xs text-muted-foreground">đ</span>}
        />

        <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm">
          <span className="text-muted-foreground">Hoàn cho khách sau tịch thu</span>
          <MoneyText
            value={expectedRefund}
            tone={forfeitsEverything ? "overdue" : "received"}
            className="text-sm font-semibold"
          />
        </div>

        {forfeitsEverything && hasCapacity ? (
          <div className="rounded-xl border border-status-red-fg/30 bg-status-red-bg/40 px-3 py-2.5">
            <p className="text-xs font-medium text-status-red-fg">
              Bạn đang tịch thu toàn bộ phần cọc còn lại. Khách sẽ không được hoàn tiền.
            </p>
            <label className="mt-2 flex cursor-pointer items-start gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={confirmFull}
                onChange={(event) => {
                  setConfirmFull(event.target.checked);
                  if (event.target.checked) setConfirmError(undefined);
                }}
                disabled={submitting}
                className="mt-0.5 size-4 shrink-0 accent-destructive"
              />
              <span>
                Tôi xác nhận tịch thu toàn bộ cọc và hiểu khách không được hoàn lại số tiền này.
              </span>
            </label>
            {confirmError !== undefined ? (
              <p className="mt-1.5 text-xs font-medium text-status-red-fg" role="alert">
                {confirmError}
              </p>
            ) : null}
          </div>
        ) : null}

        <Textarea
          label="Lý do tịch thu"
          required
          value={reason}
          onChange={(event) => {
            setReason(event.target.value.slice(0, MAX_REASON_LENGTH));
            if (reasonError !== undefined) setReasonError(undefined);
          }}
          error={reasonError}
          placeholder="Ví dụ: Khách hủy thuê sau khi đã giữ phòng quá thời hạn thỏa thuận."
          maxLength={MAX_REASON_LENGTH}
          disabled={submitting}
        />
        <p className="-mt-2 text-right text-xs text-muted-foreground tabular-nums">
          {reason.length}/{MAX_REASON_LENGTH}
        </p>
      </div>
    </Modal>
  );
}
