import type { Payment } from "@repo/types";
import { formatMoney } from "@repo/formatters";
import { Button, Modal, Textarea, TextField } from "@repo/ui";
import { Select } from "../ui/select";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useCashPayment, useContractOpenBills } from "../../hooks/use-payments";
import { billRemaining } from "../../lib/billing";
import { createIdempotencyKey } from "../../lib/idempotency";
import {
  compareMoney,
  isMoneyInputValid,
  subMoney,
} from "../../lib/money";

export interface CashPaymentBill {
  id: number;
  billCode: string;
  remaining: string;
  roomNumber?: string | null;
  tenantName?: string | null;
}

export interface CashPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  houseId: number;
  bill?: CashPaymentBill | null;
  contract?: {
    contractId: number;
    tenantName?: string | null;
    roomNumber?: string | null;
  } | null;
  onSuccess?: (payment: Payment) => void;
}

const sanitizeAmountInput = (value: string): string => {
  const cleaned = value.replace(/,/g, ".").replace(/[^\d.]/g, "");
  const [integerPart = "", ...fractionParts] = cleaned.split(".");
  const integer = integerPart.slice(0, 15);
  const fraction = fractionParts.join("").slice(0, 2);
  if (integer === "" && fraction === "") return "";
  if (fraction === "") return cleaned.includes(".") ? `${integer}.` : integer;
  return `${integer}.${fraction}`;
};

export function CashPaymentDialog({
  open,
  onOpenChange,
  houseId,
  bill = null,
  contract = null,
  onSuccess,
}: CashPaymentDialogProps) {
  const mutation = useCashPayment(houseId);
  const contractId = contract?.contractId ?? null;
  const openBillsQuery = useContractOpenBills(
    houseId,
    contractId,
    open && bill === null,
  );

  const [selectedBillId, setSelectedBillId] = useState<number | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);
  const [error, setError] = useState<string | null>(null);

  const contractBill =
    openBillsQuery.data?.find((item) => item.id === selectedBillId) ?? null;

  const target: CashPaymentBill | null =
    bill ??
    (contractBill === null
      ? null
      : {
          id: contractBill.id,
          billCode: contractBill.billCode,
          remaining: billRemaining(
            contractBill.totalAmount,
            contractBill.paidAmount,
          ),
          roomNumber: contractBill.roomNumber,
          tenantName: contractBill.tenantFullName,
        });

  const targetId = target?.id ?? null;

  useEffect(() => {
    if (!open) return;
    setSelectedBillId(null);
    setAmount(bill?.remaining ?? "");
    setNote("");
    setError(null);
    setIdempotencyKey(createIdempotencyKey());
  }, [open, bill?.id, bill?.remaining]);

  useEffect(() => {
    if (!open || targetId === null) return;
    setAmount(target?.remaining ?? "");
    setError(null);
    setIdempotencyKey(createIdempotencyKey());
    // Only re-initialise when the chosen bill changes or the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, targetId]);

  useEffect(() => {
    if (bill !== null) return;
    const first = openBillsQuery.data?.[0];
    if (selectedBillId === null && first !== undefined) {
      setSelectedBillId(first.id);
    }
  }, [bill, openBillsQuery.data, selectedBillId]);

  const handleAmountChange = (value: string) => {
    setAmount(sanitizeAmountInput(value));
    setError(null);
    setIdempotencyKey(createIdempotencyKey());
  };

  const handleNoteChange = (value: string) => {
    setNote(value);
    setIdempotencyKey(createIdempotencyKey());
  };

  const busy = mutation.isPending;

  const handleSubmit = async () => {
    if (busy) return;

    if (target === null) {
      setError("Vui lòng chọn hóa đơn cần thu tiền.");
      return;
    }
    if (!isMoneyInputValid(amount)) {
      setError("Số tiền không hợp lệ.");
      return;
    }
    if (compareMoney(amount, target.remaining) > 0) {
      setError(
        `Số tiền vượt quá số còn lại (${formatMoney(target.remaining)}).`,
      );
      return;
    }
    if (compareMoney(amount, 0) <= 0) {
      setError("Số tiền phải lớn hơn 0.");
      return;
    }

    try {
      const payment = await mutation.mutateAsync({
        billId: target.id,
        input: {
          amount,
          ...(note.trim() === "" ? {} : { note: note.trim() }),
        },
        idempotencyKey,
      });
      onSuccess?.(payment);
      onOpenChange(false);
    } catch {
      // Error toast handled by the mutation hook.
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
      closeOnBackdrop={!busy}
      title="Ghi nhận thu tiền mặt"
      description="Tạo giao dịch thanh toán tiền mặt cho hóa đơn của người thuê."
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
            loading={busy}
            disabled={target === null}
            onClick={() => void handleSubmit()}
          >
            Xác nhận thu tiền
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {bill === null ? (
          <div>
            {openBillsQuery.isLoading ? (
              <div className="flex items-center gap-2 rounded-xl border border-border px-3 py-3 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Đang tải hóa đơn...
              </div>
            ) : openBillsQuery.data !== undefined &&
              openBillsQuery.data.length > 0 ? (
              <Select
                label="Hóa đơn cần thu"
                required
                value={selectedBillId ?? ""}
                onChange={(event) => {
                  const parsed = Number(event.target.value);
                  setSelectedBillId(Number.isFinite(parsed) ? parsed : null);
                }}
                disabled={busy}
              >
                <option value="" disabled>
                  Chọn hóa đơn
                </option>
                {openBillsQuery.data.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.billCode} · còn{" "}
                    {formatMoney(
                      billRemaining(item.totalAmount, item.paidAmount),
                    )}
                  </option>
                ))}
              </Select>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
                Hợp đồng này không còn hóa đơn chưa thanh toán.
              </p>
            )}
          </div>
        ) : null}

        {target !== null ? (
          <dl className="space-y-1.5 rounded-xl bg-muted/40 px-3 py-2.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Hóa đơn</dt>
              <dd className="font-medium text-foreground">{target.billCode}</dd>
            </div>
            {target.tenantName !== undefined &&
            target.tenantName !== null ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Người thuê</dt>
                <dd className="text-right text-foreground">
                  {target.tenantName}
                </dd>
              </div>
            ) : null}
            {target.roomNumber !== undefined &&
            target.roomNumber !== null ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Phòng</dt>
                <dd className="text-foreground">{target.roomNumber}</dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3 border-t border-border pt-1.5">
              <dt className="text-muted-foreground">Còn phải thu</dt>
              <dd className="font-semibold text-finance-outstanding">
                {formatMoney(target.remaining)}
              </dd>
            </div>
          </dl>
        ) : null}

        <TextField
          label="Số tiền thu"
          required
          inputMode="decimal"
          value={amount}
          onChange={(event) => handleAmountChange(event.target.value)}
          disabled={busy || target === null}
          error={error ?? undefined}
          hint={
            target !== null
              ? `Tối đa ${formatMoney(target.remaining)}`
              : "Chọn hóa đơn để nhập số tiền."
          }
          action={
            target !== null ? (
              <button
                type="button"
                className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
                disabled={busy}
                onClick={() => handleAmountChange(target.remaining)}
              >
                Thu đủ
              </button>
            ) : null
          }
          rightSlot={
            <span className="pr-2 text-xs text-muted-foreground">đ</span>
          }
        />

        <Textarea
          label="Ghi chú"
          optional
          value={note}
          onChange={(event) => handleNoteChange(event.target.value)}
          placeholder="Ví dụ: Người thuê nộp tiền mặt tại nhà."
          maxLength={255}
          disabled={busy}
        />

        {target !== null &&
        compareMoney(amount, 0) > 0 &&
        compareMoney(amount, target.remaining) <= 0 ? (
          <p className="text-xs text-muted-foreground">
            Còn lại sau khi thu:{" "}
            <span className="font-medium text-foreground">
              {formatMoney(subMoney(target.remaining, amount))}
            </span>
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
