import type { CreateRefundTransferInput } from "@repo/api-client";
import type { TransferMethod } from "@repo/types";
import { Button, Modal, Textarea, TextField } from "@repo/ui";
import { Select } from "../ui/select";
import { useEffect, useState } from "react";
import { getActionErrorMessage } from "../../lib/errors";
import { createIdempotencyKey } from "../../lib/idempotency";
import { compareMoney, isMoneyInputValid } from "../../lib/money";
import { sanitizeMoneyInput, toMoneyInput } from "../../lib/property";
import { MoneyText } from "../ui/money-text";

export interface RefundTransferDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  depositCode: string;
  maxAmount: string;
  onSubmit: (
    input: CreateRefundTransferInput,
    idempotencyKey: string,
  ) => Promise<void>;
}

export function RefundTransferDialog({
  open,
  onOpenChange,
  depositCode,
  maxAmount,
  onSubmit,
}: RefundTransferDialogProps) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<TransferMethod>("bank_transfer");
  const [transferCode, setTransferCode] = useState("");
  const [receiverAccount, setReceiverAccount] = useState("");
  const [note, setNote] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const hasCapacity = compareMoney(maxAmount, 0) > 0;

  useEffect(() => {
    if (open) {
      setAmount(hasCapacity ? toMoneyInput(maxAmount) : "");
      setMethod("bank_transfer");
      setTransferCode("");
      setReceiverAccount("");
      setNote("");
      setError(undefined);
      setSubmitting(false);
      setIdempotencyKey(createIdempotencyKey());
    }
  }, [open, hasCapacity, maxAmount]);

  const handleSubmit = async () => {
    if (!isMoneyInputValid(amount)) {
      setError("Số tiền phải lớn hơn 0 và tối đa 2 chữ số thập phân.");
      return;
    }
    if (compareMoney(amount, maxAmount) > 0) {
      setError("Số tiền hoàn vượt quá phần cọc còn lại có thể hoàn.");
      return;
    }

    setSubmitting(true);
    setError(undefined);
    try {
      await onSubmit(
        {
          amount: amount.trim(),
          transferMethod: method,
          transferCode: transferCode.trim() === "" ? undefined : transferCode.trim(),
          receiverAccount:
            receiverAccount.trim() === "" ? undefined : receiverAccount.trim(),
          note: note.trim() === "" ? undefined : note.trim(),
        },
        idempotencyKey,
      );
      onOpenChange(false);
    } catch (submitError) {
      setError(
        getActionErrorMessage(
          submitError,
          "Không thể tạo lệnh hoàn cọc",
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
      title="Tạo lệnh hoàn cọc"
      description={`Cọc ${depositCode}. Lệnh hoàn sẽ ở trạng thái chờ cho đến khi bạn xác nhận đã chuyển tiền.`}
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
            disabled={!hasCapacity}
            onClick={() => void handleSubmit()}
          >
            Tạo lệnh hoàn
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/20 bg-primary/[0.04] px-3 py-2.5">
          <span className="text-sm text-muted-foreground">Có thể hoàn tối đa</span>
          <MoneyText value={maxAmount} tone="deposit" className="text-sm font-semibold" />
        </div>

        <TextField
          label="Số tiền hoàn"
          required
          value={amount}
          onChange={(event) => {
            setAmount(sanitizeMoneyInput(event.target.value));
            if (error !== undefined) setError(undefined);
          }}
          error={error}
          inputMode="decimal"
          placeholder="0"
          disabled={submitting || !hasCapacity}
          rightSlot={<span className="pr-2 text-xs text-muted-foreground">đ</span>}
        />

        <Select
          label="Hình thức hoàn"
          required
          value={method}
          onChange={(event) => setMethod(event.target.value as TransferMethod)}
          disabled={submitting}
        >
          <option value="bank_transfer">Chuyển khoản</option>
          <option value="cash">Tiền mặt</option>
        </Select>

        <TextField
          label="Mã giao dịch / chứng từ"
          optional
          value={transferCode}
          onChange={(event) => setTransferCode(event.target.value.slice(0, 100))}
          placeholder={method === "cash" ? "Ví dụ: PT-2026-001" : "Mã giao dịch ngân hàng"}
          maxLength={100}
          disabled={submitting}
          hint="Giúp đối chiếu với sao kê hoặc biên nhận. Có thể bổ sung sau."
        />

        <TextField
          label="Tài khoản nhận"
          optional
          value={receiverAccount}
          onChange={(event) => setReceiverAccount(event.target.value.slice(0, 100))}
          placeholder={method === "cash" ? "Tên người nhận tiền mặt" : "Số tài khoản / tên người nhận"}
          maxLength={100}
          disabled={submitting}
          hint="Dùng để đối chiếu khi chuyển khoản hoặc giao tiền mặt."
        />

        <Textarea
          label="Ghi chú"
          optional
          value={note}
          onChange={(event) => setNote(event.target.value.slice(0, 255))}
          placeholder="Thông tin thêm về lần hoàn cọc này."
          maxLength={255}
          disabled={submitting}
          className="min-h-20"
        />

        {!hasCapacity ? (
          <p className="text-xs font-medium text-status-red-fg">
            Cọc này không còn số tiền nào có thể hoàn. Hãy kiểm tra phần đã tịch thu
            hoặc các lệnh hoàn trước đó.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
