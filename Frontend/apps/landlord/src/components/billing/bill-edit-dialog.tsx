import type { BillDetail, UpdateBillInput } from "@repo/types";
import { useEffect, useState } from "react";
import { Button, DateField, Field, Modal, MoneyInput, Textarea } from "@repo/ui";
import { Info } from "lucide-react";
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
        <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden />
          <p>
            Dialog này chỉ sửa được Mục khác, Giảm trừ, Hạn thanh toán và Ghi
            chú. Hạng mục, số lượng, đơn giá và chỉ số điện/nước không thể sửa;
            nếu cần thay đổi các khoản đó, hãy hủy hóa đơn nháp và tạo lại.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <MoneyInput
            label="Mục khác"
            hint="Ghi đè khoản khác trên hóa đơn."
            value={otherAmount}
            onValueChange={setOtherAmount}
            error={amountValid(otherAmount) ? undefined : "Số tiền không hợp lệ."}
            placeholder="0"
            currencySymbol="đ"
          />
          <MoneyInput
            label="Giảm trừ"
            hint="Khoản giảm trừ khỏi tổng hóa đơn."
            value={discountAmount}
            onValueChange={setDiscountAmount}
            error={
              amountValid(discountAmount) ? undefined : "Số tiền không hợp lệ."
            }
            placeholder="0"
            currencySymbol="đ"
          />
        </div>

        <DateField
          label="Hạn thanh toán"
          value={dueDate}
          onChange={setDueDate}
        />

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
