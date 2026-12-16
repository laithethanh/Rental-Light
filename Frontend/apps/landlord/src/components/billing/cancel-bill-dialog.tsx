import type { BillDetail } from "@repo/types";
import { useState } from "react";
import { Button, Field, Modal, Textarea } from "@repo/ui";
import { useBillActions } from "../../hooks/use-bills";

export interface CancelBillDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bill: BillDetail["bill"];
  houseId: number;
}

export function CancelBillDialog({
  open,
  onOpenChange,
  bill,
  houseId,
}: CancelBillDialogProps) {
  const [reason, setReason] = useState("");
  const { cancelBill } = useBillActions(houseId);

  const handleSubmit = () => {
    cancelBill.mutate(
      {
        billId: bill.id,
        input: reason.trim() === "" ? {} : { reason: reason.trim() },
      },
      {
        onSuccess: () => {
          setReason("");
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!cancelBill.isPending) {
          if (!next) setReason("");
          onOpenChange(next);
        }
      }}
      title="Hủy hóa đơn"
      description={`${bill.billCode} · Phòng ${bill.roomNumber}`}
      size="md"
      closeOnBackdrop={!cancelBill.isPending}
      footer={
        <>
          <Button
            variant="outline"
            disabled={cancelBill.isPending}
            onClick={() => onOpenChange(false)}
          >
            Giữ lại
          </Button>
          <Button
            variant="destructive"
            loading={cancelBill.isPending}
            onClick={handleSubmit}
          >
            Hủy hóa đơn
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="rounded-xl border border-destructive/25 bg-destructive/[0.04] px-3.5 py-3 text-sm text-foreground">
          {bill.status === "draft"
            ? "Hóa đơn nháp sẽ bị hủy và không thể phát hành lại."
            : "Hóa đơn đã phát hành sẽ bị hủy. Các khoản đã thanh toán cần được hoàn trả theo quy trình riêng."}
        </div>
        <Field label="Lý do hủy" optional>
          <Textarea
            rows={3}
            maxLength={500}
            value={reason}
            placeholder="Ví dụ: tạo nhầm kỳ, điều chỉnh lại chỉ số..."
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
      </div>
    </Modal>
  );
}
