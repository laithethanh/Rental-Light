import type { BillDetail, UpdateBillInput } from "@repo/types";
import { useEffect, useState } from "react";
import { Button, Field, Modal, Textarea, TextField } from "@repo/ui";
import { useBillActions } from "../../hooks/use-bills";
import { isPositiveMoney } from "../../lib/money";

const AMOUNT_PATTERN = /^\d{1,13}(\.\d{1,2})?$/;

const amountValid = (value: string): boolean =>
  value.trim() === "" || AMOUNT_PATTERN.test(value.trim());

export interface BillEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bill: BillDetail["bill"];
  houseId: number;
}

export function BillEditDialog({
  open,
  onOpenChange,
  bill,
  houseId,
}: BillEditDialogProps) {
  const [otherAmount, setOtherAmount] = useState("");
  const [discountAmount, setDiscountAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [note, setNote] = useState("");

  const { updateBill } = useBillActions(houseId);

  useEffect(() => {
    if (!open) return;
    setOtherAmount(isPositiveMoney(bill.otherAmount) ? bill.otherAmount : "");
    setDiscountAmount(
      isPositiveMoney(bill.discountAmount) ? bill.discountAmount : "",
    );
    setDueDate(bill.dueDate.slice(0, 10));
    setNote(bill.note ?? "");
  }, [bill, open]);

  const valid = amountValid(otherAmount) && amountValid(discountAmount);

  const handleSubmit = () => {
    if (!valid) return;

    const input: UpdateBillInput = {
      otherAmount: otherAmount.trim() === "" ? "0" : otherAmount.trim(),
      discountAmount:
        discountAmount.trim() === "" ? "0" : discountAmount.trim(),
      note: note.trim() === "" ? null : note.trim(),
      ...(dueDate.trim() === "" ? {} : { dueDate: dueDate.trim() }),
    };

    updateBill.mutate(
      { billId: bill.id, input },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Sửa hóa đơn nháp"
      description={`${bill.billCode} · Phòng ${bill.roomNumber}. Chỉ hóa đơn nháp mới có thể chỉnh sửa.`}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button
            loading={updateBill.isPending}
            disabled={!valid}
            onClick={handleSubmit}
          >
            Lưu thay đổi
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field
            label="Mục khác"
            hint="Ghi đè khoản khác trên hóa đơn."
            error={
              amountValid(otherAmount)
                ? undefined
                : "Số tiền không hợp lệ."
            }
          >
            <TextField
              inputMode="decimal"
              placeholder="0"
              value={otherAmount}
              onChange={(event) => setOtherAmount(event.target.value)}
            />
          </Field>
          <Field
            label="Giảm trừ"
            hint="Khoản giảm trừ khỏi tổng hóa đơn."
            error={
              amountValid(discountAmount)
                ? undefined
                : "Số tiền không hợp lệ."
            }
          >
            <TextField
              inputMode="decimal"
              placeholder="0"
              value={discountAmount}
              onChange={(event) => setDiscountAmount(event.target.value)}
            />
          </Field>
        </div>

        <Field label="Hạn thanh toán">
          <TextField
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </Field>

        <Field label="Ghi chú" optional>
          <Textarea
            rows={3}
            maxLength={500}
            value={note}
            placeholder="Ghi chú hiển thị trên hóa đơn"
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      </div>
    </Modal>
  );
}
